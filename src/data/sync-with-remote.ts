import type { DirtyLedger } from '@/data/dirty-ledger';
import { reconcileByUpdatedAt, unionById } from '@/data/reconcile';
import type { Attempt, Note, ProgressRecord } from '@/data/records';
import type { SyncableProgressStore } from '@/data/repository';
import { sequentialForEach } from '@/lib/sequential-for-each';

export type SyncStatus = 'synced' | 'partial' | 'offline' | 'disabled' | 'cancelled';

export interface SyncResult {
  status: SyncStatus;
  pushed: number;
  pulled: number;
  errors: string[];
}

interface Transfer {
  done: string[];
  failed: string[];
  errors: string[];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Writes `items` one by one, until cancelled. A failed one is reported and does not stop the rest. */
async function transfer<T extends { id: string }>(
  label: string,
  items: readonly T[],
  isCurrent: () => boolean,
  write: (item: T) => Promise<unknown>,
): Promise<Transfer> {
  const result: Transfer = { done: [], failed: [], errors: [] };
  await sequentialForEach(items, async (item) => {
    if (!isCurrent()) return;
    try {
      await write(item);
      result.done.push(item.id);
    } catch (error) {
      result.failed.push(item.id);
      result.errors.push(`${label} ${item.id}: ${errorMessage(error)}`);
    }
  });
  return result;
}

/**
 * One full sync of `local` with `remote`. Never rejects because of a failed write on either side.
 * As soon as `isCurrent` says no, it writes nothing more and reports 'cancelled'.
 */
export async function syncWithRemote(
  local: SyncableProgressStore,
  remote: SyncableProgressStore,
  ledger: DirtyLedger,
  isCurrent: () => boolean,
): Promise<SyncResult> {
  let remoteProgress: ProgressRecord[];
  let remoteAttempts: Attempt[];
  let remoteNotes: Note[];
  try {
    remoteProgress = await remote.listProgress();
    remoteAttempts = await remote.listAllAttempts();
    remoteNotes = await remote.listNotes();
  } catch (error) {
    // Server unreachable or serving garbage: change nothing, stay fully functional
    // on localStorage, retry from scratch on the next sync().
    return { status: 'offline', pushed: 0, pulled: 0, errors: [errorMessage(error)] };
  }

  if (!isCurrent()) return { status: 'cancelled', pushed: 0, pulled: 0, errors: [] };

  const dirty = ledger.read();

  const progressPlan = reconcileByUpdatedAt(await local.listProgress(), remoteProgress, new Set(dirty.progress));
  const progressPull = await transfer('progress pull', progressPlan.toWriteLocal, isCurrent, (record) =>
    local.upsertProgress(record),
  );
  const progressPush = await transfer('progress', progressPlan.toPush, isCurrent, (record) =>
    remote.upsertProgress(record),
  );

  const notesPlan = reconcileByUpdatedAt(await local.listNotes(), remoteNotes, new Set(dirty.notes));
  const notesPull = await transfer('note pull', notesPlan.toWriteLocal, isCurrent, (note) => local.saveNote(note));
  const notesPush = await transfer('note', notesPlan.toPush, isCurrent, (note) => remote.saveNote(note));

  const attemptsPlan = unionById(await local.listAllAttempts(), remoteAttempts);
  const attemptsPull = await transfer('attempt pull', attemptsPlan.toWriteLocal, isCurrent, (attempt) =>
    local.addAttempt(attempt),
  );
  const attemptsPush = await transfer('attempt', attemptsPlan.toPush, isCurrent, (attempt) =>
    remote.addAttempt(attempt),
  );

  const pulls = [progressPull, notesPull, attemptsPull];
  const pushes = [progressPush, notesPush, attemptsPush];
  const errors = [progressPull, progressPush, notesPull, notesPush, attemptsPull, attemptsPush].flatMap(
    (step) => step.errors,
  );

  const count = (steps: readonly Transfer[]): number => steps.reduce((total, step) => total + step.done.length, 0);
  const [pushed, pulled] = [count(pushes), count(pulls)];
  if (!isCurrent()) return { status: 'cancelled', pushed, pulled, errors };

  // Profile: local is authoritative for the single implicit user; mirror it up. This is
  // unconditional housekeeping, not a data sync outcome, so it does NOT add to `pushed` —
  // the plan's contract doesn't pin `pushed`'s semantics explicitly, so this follows the
  // simplest correct reading: `pushed` counts the reconciled progress/notes/attempts this
  // sync actually pushed, not every remote write sync() happens to make.
  try {
    await remote.putProfile(await local.getProfile());
  } catch (error) {
    errors.push(`profile: ${errorMessage(error)}`);
  }

  if (!isCurrent()) return { status: 'cancelled', pushed, pulled, errors };
  ledger.settle({
    progress: { pushed: progressPush.done, failed: progressPush.failed },
    notes: { pushed: notesPush.done, failed: notesPush.failed },
  });

  return { status: errors.length === 0 ? 'synced' : 'partial', pushed, pulled, errors };
}
