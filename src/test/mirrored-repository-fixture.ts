import { CURRENT_SCHEMA_VERSION } from '@/data/envelope';
import { LocalProgressRepository } from '@/data/local-repository';
import { MirroredProgressRepository } from '@/data/mirrored-repository';
import type { Attempt, Note, Profile, ProgressRecord } from '@/data/records';
import type { SyncableProgressStore } from '@/data/repository';
import { MemoryStorage, STORAGE_KEYS, type KeyValueStorage } from '@/data/storage';

export const T_OLD = '2026-08-01T10:00:00.000Z';
export const T_NEW = '2026-08-02T10:00:00.000Z';
export const NOW = (): string => '2026-08-03T00:00:00.000Z';

/** In-memory remote with per-method failure switches. */
export class FakeRemoteStore implements SyncableProgressStore {
  progress = new Map<string, ProgressRecord>();
  attempts = new Map<string, Attempt>();
  notes = new Map<string, Note>();
  profile: Profile | null = null;
  failUpserts = false;
  failPulls = false;
  upsertCalls = 0;
  readCalls = 0;

  private guard(kind: 'pull' | 'upsert'): void {
    if (kind === 'pull' && this.failPulls) throw new Error('remote pull unavailable');
    if (kind === 'upsert' && this.failUpserts) throw new Error('remote write unavailable');
  }

  listProgress(): Promise<ProgressRecord[]> {
    this.readCalls += 1;
    this.guard('pull');
    return Promise.resolve([...this.progress.values()]);
  }

  upsertProgress(rec: ProgressRecord): Promise<ProgressRecord> {
    this.upsertCalls += 1;
    this.guard('upsert');
    this.progress.set(rec.id, rec);
    return Promise.resolve(rec);
  }

  listAttempts(challengeId: string): Promise<Attempt[]> {
    this.readCalls += 1;
    this.guard('pull');
    return Promise.resolve([...this.attempts.values()].filter((attempt) => attempt.challengeId === challengeId));
  }

  addAttempt(a: Attempt): Promise<Attempt> {
    this.guard('upsert');
    this.attempts.set(a.id, a);
    return Promise.resolve(a);
  }

  listAllAttempts(): Promise<Attempt[]> {
    this.readCalls += 1;
    this.guard('pull');
    return Promise.resolve([...this.attempts.values()]);
  }

  getNote(challengeId: string): Promise<Note | null> {
    this.readCalls += 1;
    this.guard('pull');
    return Promise.resolve(this.notes.get(challengeId) ?? null);
  }

  saveNote(n: Note): Promise<Note> {
    this.guard('upsert');
    this.notes.set(n.id, n);
    return Promise.resolve(n);
  }

  listNotes(): Promise<Note[]> {
    this.readCalls += 1;
    this.guard('pull');
    return Promise.resolve([...this.notes.values()]);
  }

  clearAll(): Promise<void> {
    this.guard('upsert');
    this.progress.clear();
    this.attempts.clear();
    this.notes.clear();
    return Promise.resolve();
  }

  getProfile(): Promise<Profile> {
    this.readCalls += 1;
    this.guard('pull');
    if (this.profile === null) throw new Error('no remote profile');
    return Promise.resolve(this.profile);
  }

  putProfile(profile: Profile): Promise<Profile> {
    this.guard('upsert');
    this.profile = profile;
    return Promise.resolve(profile);
  }
}

/** A KeyValueStorage whose `setItem` can be switched on to throw on demand — pins realistic
 * `localStorage.setItem` QuotaExceededError behavior without touching real browser storage. */
export class FakeStorage implements KeyValueStorage {
  private readonly store = new Map<string, string>();
  failSetItem = false;
  /** When set, only `setItem` calls whose key includes this substring throw. */
  failSetItemForKeyIncluding: string | null = null;

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    const shouldFail =
      this.failSetItem || (this.failSetItemForKeyIncluding !== null && key.includes(this.failSetItemForKeyIncluding));
    if (shouldFail) {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  keys(): readonly string[] {
    return [...this.store.keys()];
  }
}

export interface Fixture {
  storage: MemoryStorage;
  local: LocalProgressRepository;
  remote: FakeRemoteStore;
  mirrored: MirroredProgressRepository;
}

export function makeFixture(): Fixture {
  const storage = new MemoryStorage();
  const local = new LocalProgressRepository(storage, { now: NOW });
  const remote = new FakeRemoteStore();
  const mirrored = new MirroredProgressRepository({ local, remote, storage });
  return { storage, local, remote, mirrored };
}

export function readDirtyProgress(storage: KeyValueStorage): string[] {
  const raw = storage.getItem(STORAGE_KEYS.dirty);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'schemaVersion' in parsed &&
    parsed.schemaVersion === CURRENT_SCHEMA_VERSION &&
    'data' in parsed &&
    typeof parsed.data === 'object' &&
    parsed.data !== null &&
    'progress' in parsed.data &&
    Array.isArray(parsed.data.progress)
  ) {
    return parsed.data.progress.filter((entry): entry is string => typeof entry === 'string');
  }
  return [];
}

/** Same shape as `readDirtyProgress`, reading the `notes` field of the dirty envelope instead. */
export function readDirtyNotes(storage: KeyValueStorage): string[] {
  const raw = storage.getItem(STORAGE_KEYS.dirty);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'schemaVersion' in parsed &&
    parsed.schemaVersion === CURRENT_SCHEMA_VERSION &&
    'data' in parsed &&
    typeof parsed.data === 'object' &&
    parsed.data !== null &&
    'notes' in parsed.data &&
    Array.isArray(parsed.data.notes)
  ) {
    return parsed.data.notes.filter((entry): entry is string => typeof entry === 'string');
  }
  return [];
}

/** Resolves once `signal()` is called, and lets the caller pause an in-flight async op until `release()` runs. */
export function makeRendezvous(): {
  signal: () => void;
  reached: Promise<void>;
  release: () => void;
  gate: Promise<void>;
} {
  let signal: (() => void) | undefined;
  let release: (() => void) | undefined;
  const reached = new Promise<void>((resolve) => {
    signal = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  if (signal === undefined || release === undefined) {
    throw new Error('Promise executors must run synchronously');
  }
  return { signal, reached, release, gate };
}
