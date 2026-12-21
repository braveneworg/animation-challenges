import { JsonClient, type FetchLike, type JsonClientOptions } from '@/data/json-client';
import { safeParseProfile, type Attempt, type Note, type Profile, type ProgressRecord } from '@/data/records';
import type { SyncableProgressStore } from '@/data/repository';
import {
  acceptAnything,
  parseStoredIds,
  parseWireAttempts,
  parseWireNotes,
  parseWireProgress,
} from '@/data/wire-records';
import { sequentialForEach } from '@/lib/sequential-for-each';

type KeyedCollection = '/progress' | '/notes';

function ofChallenge(collection: string, challengeId: string): string {
  return `${collection}?challengeId=${encodeURIComponent(challengeId)}`;
}

function storedAt(collection: string, storedId: string): string {
  return `${collection}/${encodeURIComponent(storedId)}`;
}

/** The copy on JSON Server. See wire-records.ts for how its ids relate to those of the app. */
export class HttpProgressRepository implements SyncableProgressStore {
  private readonly client: JsonClient;
  private readonly lastTurns = new Map<string, Promise<void>>();
  private readonly newestSaves = new Map<string, ProgressRecord | Note>();

  constructor(baseUrl: string, fetchFn: FetchLike, options: JsonClientOptions = {}) {
    this.client = new JsonClient(baseUrl, fetchFn, options);
  }

  listProgress(): Promise<ProgressRecord[]> {
    return this.client.get('/progress', parseWireProgress);
  }

  async upsertProgress(rec: ProgressRecord): Promise<ProgressRecord> {
    await this.saveForChallenge('/progress', rec);
    return rec;
  }

  listAttempts(challengeId: string): Promise<Attempt[]> {
    return this.client.get(ofChallenge('/attempts', challengeId), parseWireAttempts);
  }

  listAllAttempts(): Promise<Attempt[]> {
    return this.client.get('/attempts', parseWireAttempts);
  }

  async addAttempt(a: Attempt): Promise<Attempt> {
    const path = `/attempts?attemptId=${encodeURIComponent(a.id)}`;
    await this.inTurn(path, async () => {
      // A sync can send an attempt that is already on its way.
      const storedIds = await this.client.get(path, parseStoredIds);
      if (storedIds.length === 0) {
        await this.client.send('POST', '/attempts', { ...a, attemptId: a.id }, acceptAnything);
      }
    });
    return a;
  }

  async getNote(challengeId: string): Promise<Note | null> {
    const [note] = await this.client.get(ofChallenge('/notes', challengeId), parseWireNotes);
    return note ?? null;
  }

  async saveNote(n: Note): Promise<Note> {
    await this.saveForChallenge('/notes', n);
    return n;
  }

  listNotes(): Promise<Note[]> {
    return this.client.get('/notes', parseWireNotes);
  }

  getProfile(): Promise<Profile> {
    return this.client.get('/profile', safeParseProfile);
  }

  putProfile(profile: Profile): Promise<Profile> {
    return this.client.send('PUT', '/profile', profile, safeParseProfile);
  }

  /** The profile stays: there is always one, and the next sync replaces it. */
  clearAll(): Promise<void> {
    return sequentialForEach(['/progress', '/attempts', '/notes'], async (collection) => {
      const storedIds = await this.client.get(collection, parseStoredIds);
      await sequentialForEach(storedIds, (storedId) => this.client.delete(storedAt(collection, storedId)));
    });
  }

  /** Replaces what is stored for the challenge, or adds it. A newer save takes the place of a waiting one. */
  private saveForChallenge(collection: KeyedCollection, item: ProgressRecord | Note): Promise<void> {
    const path = ofChallenge(collection, item.challengeId);
    this.newestSaves.set(path, item);
    return this.inTurn(path, async () => {
      if (this.newestSaves.get(path) !== item) return;
      const storedIds = await this.client.get(path, parseStoredIds);
      if (storedIds.length === 0) {
        await this.client.send('POST', collection, item, acceptAnything);
        return;
      }
      // All of them, should there be several, so that no older one can win later.
      await sequentialForEach(storedIds, async (storedId) => {
        await this.client.send('PUT', storedAt(collection, storedId), item, acceptAnything);
      });
    });
  }

  /** One at a time for each path: two in a row would otherwise both find nothing, and both add a record. */
  private inTurn(path: string, run: () => Promise<void>): Promise<void> {
    const turn = (this.lastTurns.get(path) ?? Promise.resolve()).then(run, run);
    this.lastTurns.set(path, turn);
    return turn;
  }
}
