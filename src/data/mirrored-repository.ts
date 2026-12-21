import { DirtyLedger, type DirtyKind } from '@/data/dirty-ledger';
import type { Attempt, Note, Profile, ProgressRecord } from '@/data/records';
import type { ProgressRepository, SyncableProgressStore } from '@/data/repository';
import type { KeyValueStorage } from '@/data/storage';
import { syncWithRemote, type SyncResult } from '@/data/sync-with-remote';

export interface MirroredRepositoryOptions {
  local: SyncableProgressStore;
  remote: SyncableProgressStore | null;
  storage: KeyValueStorage;
}

/** `server-copy-kept`: the server did not delete everything, and a later sync can bring the rest back. */
export type ResetResult = 'cleared' | 'server-copy-kept';

/**
 * localStorage is the read source of truth; HTTP is a durable mirror (spec §7.2).
 * Mirror failures degrade silently to local-only (spec §3.4) and recover via sync().
 */
export class MirroredProgressRepository implements ProgressRepository {
  private readonly local: SyncableProgressStore;
  private readonly remote: SyncableProgressStore | null;
  private readonly ledger: DirtyLedger;
  private readonly inFlight = new Set<Promise<void>>();
  private generation = 0;
  private resetCount = 0;
  /** The last sync or reset that was asked for. */
  private lastTurn: Promise<unknown> = Promise.resolve();

  constructor(options: MirroredRepositoryOptions) {
    this.local = options.local;
    this.remote = options.remote;
    this.ledger = new DirtyLedger(options.storage);
  }

  // Reads: local only. The server is never on a read path.
  listProgress(): Promise<ProgressRecord[]> {
    return this.local.listProgress();
  }

  listAttempts(challengeId: string): Promise<Attempt[]> {
    return this.local.listAttempts(challengeId);
  }

  getNote(challengeId: string): Promise<Note | null> {
    return this.local.getNote(challengeId);
  }

  getProfile(): Promise<Profile> {
    return this.local.getProfile();
  }

  // Writes: local first, then a fire-and-forget mirror write that can never reject the caller.
  async upsertProgress(rec: ProgressRecord): Promise<ProgressRecord> {
    const saved = await this.local.upsertProgress(rec);
    this.mirror('progress', rec.id, (remote) => remote.upsertProgress(rec));
    return saved;
  }

  async addAttempt(a: Attempt): Promise<Attempt> {
    const saved = await this.local.addAttempt(a);
    // Attempts are append-only; sync()'s union re-derives any missed push, so no dirty mark.
    this.mirror(null, null, (remote) => remote.addAttempt(a));
    return saved;
  }

  async saveNote(n: Note): Promise<Note> {
    const saved = await this.local.saveNote(n);
    this.mirror('notes', n.id, (remote) => remote.saveNote(n));
    return saved;
  }

  /** Awaits every in-flight mirror write — the deterministic seam for tests and unload. */
  async flush(): Promise<void> {
    await Promise.allSettled([...this.inFlight]);
  }

  async sync(): Promise<SyncResult> {
    const { remote } = this;
    if (remote === null) {
      return { status: 'disabled', pushed: 0, pulled: 0, errors: [] };
    }
    // Taken now and not when its turn comes: a sync from before a reset is out of date.
    const { generation } = this;
    return this.inTurn(async () => {
      await this.flush();
      return syncWithRemote(this.local, remote, this.ledger, () => this.generation === generation);
    });
  }

  /** Stops every sync that was asked for so far, before its next write. */
  cancelSync(): void {
    this.generation += 1;
  }

  /**
   * Deletes all progress, attempts and notes: here at once, and then on the server. The deletion is
   * not kept for later if the server fails: by then the app might be connected to another server,
   * whose data nobody asked to delete.
   */
  async reset(): Promise<ResetResult> {
    this.cancelSync();
    this.resetCount += 1;
    await this.local.clearAll();
    return this.inTurn(async () => {
      // A write that is still on its way would otherwise arrive after the deletion.
      await this.flush();
      try {
        await this.remote?.clearAll();
        return 'cleared';
      } catch {
        return 'server-copy-kept';
      }
    });
  }

  /** One at a time, so that no sync reads the server while a reset deletes there. */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const turn = this.lastTurn.then(run);
    this.lastTurn = turn.catch(() => undefined);
    return turn;
  }

  private mirror(
    kind: DirtyKind | null,
    id: string | null,
    op: (remote: SyncableProgressStore) => Promise<unknown>,
  ): void {
    const { remote, resetCount } = this;
    if (remote === null) {
      return;
    }
    // `Promise.resolve().then(...)` (rather than calling `op(remote)` directly) makes sure a
    // *synchronous* throw from `op` degrades exactly like a rejected promise — no mirror error
    // of any shape may ever escape this fire-and-forget path.
    const task = Promise.resolve()
      .then(() => op(remote))
      .then(
        () => {
          if (kind !== null && id !== null) {
            this.ledger.clear(kind, id);
          }
          return undefined;
        },
        () => {
          // After a reset there is nothing left to send.
          if (kind !== null && id !== null && resetCount === this.resetCount) {
            this.ledger.mark(kind, id);
          }
          return undefined;
        },
      );
    this.inFlight.add(task);
    void task.finally(() => {
      this.inFlight.delete(task);
    });
  }
}
