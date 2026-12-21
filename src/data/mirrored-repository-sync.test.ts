import { describe, expect, it } from 'vitest';

import { LocalProgressRepository } from '@/data/local-repository';
import { MirroredProgressRepository } from '@/data/mirrored-repository';
import { initialProgressRecord } from '@/data/progress-transitions';
import type { Attempt, Note, Profile, ProgressRecord } from '@/data/records';
import { MemoryStorage } from '@/data/storage';
import {
  makeFixture,
  makeRendezvous,
  NOW,
  readDirtyNotes,
  readDirtyProgress,
  T_NEW,
  T_OLD,
} from '@/test/mirrored-repository-fixture';

describe('sync', () => {
  it('reports disabled when there is no remote', async () => {
    const storage = new MemoryStorage();
    const local = new LocalProgressRepository(storage, { now: NOW });
    const mirrored = new MirroredProgressRepository({ local, remote: null, storage });
    expect(await mirrored.sync()).toEqual({ status: 'disabled', pushed: 0, pulled: 0, errors: [] });
  });

  it('reports offline and touches nothing local when the pull fails', async () => {
    const { mirrored, local, remote } = makeFixture();
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    remote.failPulls = true;
    const result = await mirrored.sync();
    expect(result.status).toBe('offline');
    expect(result.errors).toHaveLength(1);
    expect(await local.listProgress()).toEqual([initialProgressRecord('a/b', T_OLD)]);
  });

  it('counts pushed data records only — the unconditional profile push is not a data sync', async () => {
    // sync() always mirrors the local profile up regardless of whether anything else needed
    // syncing; that housekeeping push must not inflate `pushed`, which Plan 05 will surface as
    // "N items synced." One dirty progress record pushed successfully should read as pushed: 1.
    const { mirrored, remote, storage } = makeFixture();
    remote.failUpserts = true;
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    expect(readDirtyProgress(storage)).toEqual(['a/b']);
    remote.failUpserts = false;

    const result = await mirrored.sync();

    expect(result.status).toBe('synced');
    expect(remote.profile).not.toBeNull(); // the profile really was pushed...
    expect(result.pushed).toBe(1); // ...but doesn't count toward `pushed`.
  });

  it('pushes dirty records, pulls newer remote records, and unions attempts', async () => {
    const { mirrored, local, remote, storage } = makeFixture();
    // Local write that never reached the server:
    remote.failUpserts = true;
    const dirtyRecord = { ...initialProgressRecord('a/b', T_OLD), attempts: 2 };
    await mirrored.upsertProgress(dirtyRecord);
    await mirrored.flush();
    remote.failUpserts = false;
    // Remote knows a record and an attempt local has never seen:
    const remoteOnly: ProgressRecord = { ...initialProgressRecord('c/d', T_NEW), status: 'attempted', attempts: 1 };
    remote.progress.set('c/d', remoteOnly);
    const remoteAttempt: Attempt = {
      id: 'ra-1',
      challengeId: 'c/d',
      createdAt: T_NEW,
      passed: false,
      failures: [],
      durationMs: 9,
    };
    remote.attempts.set('ra-1', remoteAttempt);
    // Local attempt the server has never seen:
    const localAttempt: Attempt = {
      id: 'la-1',
      challengeId: 'a/b',
      createdAt: T_OLD,
      passed: false,
      failures: [],
      durationMs: 5,
    };
    await mirrored.addAttempt(localAttempt);
    await mirrored.flush();
    remote.attempts.delete('la-1');

    const result = await mirrored.sync();

    expect(result.status).toBe('synced');
    expect(remote.progress.get('a/b')).toEqual(dirtyRecord);
    expect(await local.listProgress()).toContainEqual(remoteOnly);
    expect(remote.attempts.get('la-1')).toEqual(localAttempt);
    expect(await local.listAttempts('c/d')).toEqual([remoteAttempt]);
    expect(readDirtyProgress(storage)).toEqual([]);
    expect(remote.profile).not.toBeNull();
  });

  it('pushes dirty notes, pulls a remote-only note, and lets the newest updatedAt win', async () => {
    const { mirrored, local, remote, storage } = makeFixture();
    // Local note that never reached the server:
    remote.failUpserts = true;
    const dirtyNote: Note = { id: 'a/b', challengeId: 'a/b', body: 'local draft, never synced', updatedAt: T_OLD };
    await mirrored.saveNote(dirtyNote);
    await mirrored.flush();
    remote.failUpserts = false;

    // Remote knows a note local has never seen:
    const remoteOnlyNote: Note = { id: 'c/d', challengeId: 'c/d', body: 'remote only', updatedAt: T_NEW };
    remote.notes.set('c/d', remoteOnlyNote);

    // Both sides know 'e/f'; the mirror write below lands the stale local copy on the
    // server, then the server independently receives a newer edit from elsewhere —
    // reconcile must prefer that newer remote copy over the (not dirty) stale local one.
    const localStaleNote: Note = { id: 'e/f', challengeId: 'e/f', body: 'stale local', updatedAt: T_OLD };
    await mirrored.saveNote(localStaleNote);
    await mirrored.flush();
    const remoteFreshNote: Note = { id: 'e/f', challengeId: 'e/f', body: 'fresh remote', updatedAt: T_NEW };
    remote.notes.set('e/f', remoteFreshNote);

    const result = await mirrored.sync();

    expect(result.status).toBe('synced');
    expect(remote.notes.get('a/b')).toEqual(dirtyNote);
    expect(await local.getNote('c/d')).toEqual(remoteOnlyNote);
    expect(await local.getNote('e/f')).toEqual(remoteFreshNote);
    expect(readDirtyNotes(storage)).toEqual([]);
  });

  it('keeps exactly the failed pushes dirty on a partial failure mid-sync', async () => {
    const { mirrored, remote, storage } = makeFixture();
    remote.failUpserts = true;
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.upsertProgress(initialProgressRecord('c/d', T_OLD));
    await mirrored.flush();
    expect(readDirtyProgress(storage).sort()).toEqual(['a/b', 'c/d']);
    // The server accepts exactly one write, then fails again:
    let allowed = 1;
    remote.failUpserts = false;
    const realUpsert = remote.upsertProgress.bind(remote);
    remote.upsertProgress = (rec: ProgressRecord): Promise<ProgressRecord> => {
      if (allowed === 0) return Promise.reject(new Error('server died mid-sync'));
      allowed -= 1;
      return realUpsert(rec);
    };

    const result = await mirrored.sync();

    expect(result.status).toBe('partial');
    expect(result.errors).toHaveLength(1);
    expect(readDirtyProgress(storage)).toHaveLength(1);
    expect(result.pushed).toBeGreaterThanOrEqual(1);
  });

  it('marks dirty a push failure for a record that was never dirty-tracked to begin with', async () => {
    // Reconcile can decide to push a record purely because local is timestamp-newer than
    // remote, with no prior dirty mark at all (e.g. seeded directly rather than through a
    // mirrored write). If THAT push fails during sync, the record must come out of this
    // sync dirty — finalization can't rely on "it was already in the dirty set," because
    // it wasn't.
    const { mirrored, local, remote, storage } = makeFixture();
    const remoteRecord = initialProgressRecord('a/b', T_OLD);
    remote.progress.set('a/b', remoteRecord);
    const newerLocalRecord = { ...remoteRecord, attempts: 1, updatedAt: T_NEW };
    await local.upsertProgress(newerLocalRecord); // bypasses the mirror: never dirty-tracked
    expect(readDirtyProgress(storage)).toEqual([]);

    remote.failUpserts = true;
    const result = await mirrored.sync();

    expect(result.status).toBe('partial');
    expect(readDirtyProgress(storage)).toEqual(['a/b']);
  });

  it('recovers on the next sync after the server returns', async () => {
    const { mirrored, remote, storage } = makeFixture();
    remote.failUpserts = true;
    remote.failPulls = true;
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    expect((await mirrored.sync()).status).toBe('offline');
    remote.failUpserts = false;
    remote.failPulls = false;
    expect((await mirrored.sync()).status).toBe('synced');
    expect(remote.progress.get('a/b')).toEqual(initialProgressRecord('a/b', T_OLD));
    expect(readDirtyProgress(storage)).toEqual([]);
  });
});

describe('sync finalization races', () => {
  it('preserves a dirty mark set by a concurrent write while a sync is still in flight', async () => {
    const { mirrored, remote, storage } = makeFixture();
    // Gate the LAST remote call sync() makes (the profile push) so every other stage —
    // both pulls, and the progress/notes/attempts plans and their pushes — has already run
    // to completion using a snapshot taken before the concurrent write below ever happens.
    const rendezvous = makeRendezvous();
    const originalPutProfile = remote.putProfile.bind(remote);
    remote.putProfile = (profile: Profile): Promise<Profile> => {
      rendezvous.signal();
      return rendezvous.gate.then(() => originalPutProfile(profile));
    };

    const syncPromise = mirrored.sync();
    await rendezvous.reached; // sync() is now suspended exactly at the gated profile push.

    // A write lands WHILE sync is in flight, for a record sync's already-computed plans
    // never saw. Its mirror fails, so it must be marked dirty — and that mark must survive
    // sync()'s finalization, per the binding rule "a failure marks the record dirty."
    remote.failUpserts = true;
    await mirrored.upsertProgress(initialProgressRecord('x/y', T_OLD));
    await mirrored.flush();
    remote.failUpserts = false;

    rendezvous.release();
    const result = await syncPromise;

    expect(result.status).toBe('synced');
    expect(readDirtyProgress(storage)).toEqual(['x/y']);

    // Recovery is just the next sync() call — the surviving mark gets pushed and cleared.
    const secondResult = await mirrored.sync();
    expect(secondResult.status).toBe('synced');
    expect(remote.progress.get('x/y')).toEqual(initialProgressRecord('x/y', T_OLD));
    expect(readDirtyProgress(storage)).toEqual([]);
  });
});
