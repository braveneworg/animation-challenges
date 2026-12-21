import type { DirtyLedger } from '@/data/dirty-ledger';
import { reconcileByUpdatedAt, unionById } from '@/data/reconcile';
import type { Attempt, Note, ProgressRecord } from '@/data/records';
import type { SyncableProgressStore } from '@/data/repository';

export type SyncStatus = 'synced' | 'partial' | 'offline' | 'disabled';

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

/**
 * Runs `action` over `items` one at a time, in call order, via a `.reduce`-built promise
 * chain — not a `for`/`while` loop with an `await` in its body (`no-await-in-loop` is an
 * error in this repo's perf category). Sequencing matters here: several of these steps
 * read-modify-write a storage key that holds an entire collection (e.g. `STORAGE_KEYS.progress`
 * backs every progress record), so concurrent writes issued via `Promise.all` could race.
 */
function sequentialForEach<T>(items: readonly T[], action: (item: T) => Promise<void>): Promise<void> {
  return items.reduce<Promise<void>>((chain, item) => chain.then(() => action(item)), Promise.resolve());
}

/** Writes `items` one by one. A failed one is reported and does not stop the rest. */
async function transfer<T extends { id: string }>(
  label: string,
  items: readonly T[],
  write: (item: T) => Promise<unknown>,
): Promise<Transfer> {
  const result: Transfer = { done: [], failed: [], errors: [] };
  await sequentialForEach(items, async (item) => {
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

/** One full sync of `local` with `remote`. Never rejects because of a failed write on either side. */
export async function syncWithRemote(
  local: SyncableProgressStore,
  remote: SyncableProgressStore,
  ledger: DirtyLedger,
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

  const dirty = ledger.read();

  const progressPlan = reconcileByUpdatedAt(await local.listProgress(), remoteProgress, new Set(dirty.progress));
  const progressPull = await transfer('progress pull', progressPlan.toWriteLocal, (record) =>
    local.upsertProgress(record),
  );
  const progressPush = await transfer('progress', progressPlan.toPush, (record) => remote.upsertProgress(record));

  const notesPlan = reconcileByUpdatedAt(await local.listNotes(), remoteNotes, new Set(dirty.notes));
  const notesPull = await transfer('note pull', notesPlan.toWriteLocal, (note) => local.saveNote(note));
  const notesPush = await transfer('note', notesPlan.toPush, (note) => remote.saveNote(note));

  const attemptsPlan = unionById(await local.listAllAttempts(), remoteAttempts);
  const attemptsPull = await transfer('attempt pull', attemptsPlan.toWriteLocal, (attempt) =>
    local.addAttempt(attempt),
  );
  const attemptsPush = await transfer('attempt', attemptsPlan.toPush, (attempt) => remote.addAttempt(attempt));

  const pulls = [progressPull, notesPull, attemptsPull];
  const pushes = [progressPush, notesPush, attemptsPush];
  const errors = [progressPull, progressPush, notesPull, notesPush, attemptsPull, attemptsPush].flatMap(
    (step) => step.errors,
  );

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

  ledger.settle({
    progress: { pushed: progressPush.done, failed: progressPush.failed },
    notes: { pushed: notesPush.done, failed: notesPush.failed },
  });

  const count = (steps: readonly Transfer[]): number => steps.reduce((total, step) => total + step.done.length, 0);
  return { status: errors.length === 0 ? 'synced' : 'partial', pushed: count(pushes), pulled: count(pulls), errors };
}
