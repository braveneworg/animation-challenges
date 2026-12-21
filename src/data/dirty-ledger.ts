import { z } from 'zod';

import { readEnvelope, writeEnvelope } from '@/data/envelope';
import { parseWith } from '@/data/records';
import { STORAGE_KEYS, type KeyValueStorage } from '@/data/storage';

interface DirtyState {
  progress: string[];
  notes: string[];
}

export type DirtyKind = keyof DirtyState;

/** What one sync pushed, and what it failed to push, of one kind of record. */
export interface PushOutcome {
  pushed: readonly string[];
  failed: readonly string[];
}

const dirtyStateSchema = z.strictObject({ progress: z.array(z.string()), notes: z.array(z.string()) });

function emptyDirty(): DirtyState {
  return { progress: [], notes: [] };
}

function withDirtyKind(dirty: DirtyState, kind: DirtyKind, ids: string[]): DirtyState {
  return kind === 'progress' ? { progress: ids, notes: dirty.notes } : { progress: dirty.progress, notes: ids };
}

/** `current` minus `pushed` (successfully synced this round), union `failed` (still dirty). */
function mergeDirtyIds(current: readonly string[], { pushed, failed }: PushOutcome): string[] {
  const survivors = current.filter((id) => !pushed.includes(id));
  const merged = [...survivors];
  for (const id of failed) {
    if (!merged.includes(id)) {
      merged.push(id);
    }
  }
  return merged;
}

/** Remembers, in storage, which records still have to reach the server. */
export class DirtyLedger {
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  read(): DirtyState {
    return (
      readEnvelope(this.storage.getItem(STORAGE_KEYS.dirty), (input) =>
        parseWith<DirtyState>(dirtyStateSchema, input),
      ) ?? emptyDirty()
    );
  }

  /**
   * Called only from `mirror()`'s fire-and-forget settle handlers, which have no caller to
   * report a rejection to — a storage failure here must degrade silently (best-effort mirror
   * bookkeeping, spec §3.4), never reject the chain and surface as an unhandled rejection.
   */
  mark(kind: DirtyKind, id: string): void {
    try {
      const dirty = this.read();
      if (!dirty[kind].includes(id)) {
        this.write(withDirtyKind(dirty, kind, [...dirty[kind], id]));
      }
    } catch {
      // See docstring: swallow, don't propagate into the fire-and-forget mirror chain.
    }
  }

  /** See `mark`'s docstring — same fire-and-forget rationale. */
  clear(kind: DirtyKind, id: string): void {
    try {
      const dirty = this.read();
      if (dirty[kind].includes(id)) {
        this.write(
          withDirtyKind(
            dirty,
            kind,
            dirty[kind].filter((existing) => existing !== id),
          ),
        );
      }
    } catch {
      // See docstring: swallow, don't propagate into the fire-and-forget mirror chain.
    }
  }

  /**
   * Merges a sync's outcome into whatever dirty state exists RIGHT NOW, instead of
   * blindly overwriting it with the outcome computed from that sync's start-of-run
   * snapshot. A write can land WHILE the sync is still in flight (its own mirror attempt
   * failing after the sync already captured the dirty state and its local snapshots) — that
   * concurrent mark must survive finalization: the binding rule (spec §7.2) is "a failure
   * marks the record dirty," full stop, not "unless a sync happens to be running."
   *
   * final = (dirty state read right now) MINUS (ids THIS sync successfully pushed)
   *         UNION (ids that failed THIS sync's push)
   *
   * Known residual (accepted, not fixed here): a record this sync itself pushed
   * successfully AND that a concurrent write re-marks dirty between that push and this
   * finalization step still loses that later mark — the MINUS step above can't distinguish
   * "still dirty from before my push" from "dirty again already, for a different reason"
   * without per-write generation tracking. That is a larger design change, deferred.
   *
   * Guarded like `mark`/`clear`: this write is unconditional on every `sync()` call,
   * and in production the local store and this ledger's `storage` are frequently the
   * SAME backing store (see `createAppRepository`) — so a real quota-exceeded error can hit this
   * write too, not just the per-item pull writes. `sync()` must never throw regardless.
   */
  settle(outcome: Readonly<Record<DirtyKind, PushOutcome>>): void {
    try {
      const current = this.read();
      this.write({
        progress: mergeDirtyIds(current.progress, outcome.progress),
        notes: mergeDirtyIds(current.notes, outcome.notes),
      });
    } catch {
      // Dirty bookkeeping is best-effort (spec §3.4): a storage failure here degrades
      // silently rather than rejecting sync()'s promise.
    }
  }

  private write(dirty: DirtyState): void {
    this.storage.setItem(STORAGE_KEYS.dirty, writeEnvelope(dirty));
  }
}
