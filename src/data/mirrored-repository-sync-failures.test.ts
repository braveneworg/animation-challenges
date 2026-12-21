import { describe, expect, it } from 'vitest';

import { LocalProgressRepository } from '@/data/local-repository';
import { MirroredProgressRepository } from '@/data/mirrored-repository';
import { initialProgressRecord } from '@/data/progress-transitions';
import type { Attempt, Note } from '@/data/records';
import { MemoryStorage } from '@/data/storage';
import { FakeRemoteStore, FakeStorage, NOW, T_NEW } from '@/test/mirrored-repository-fixture';

describe('sync() never throws on a local storage failure', () => {
  it('degrades to partial (not a rejection) when writing a pulled progress record locally fails', async () => {
    // localStorage.setItem realistically throws QuotaExceededError; a pull-side local write
    // (remote -> local) hitting that must not take the whole sync() down with it.
    const localStorage = new FakeStorage();
    const local = new LocalProgressRepository(localStorage, { now: NOW });
    await local.getProfile(); // materialize the default profile before writes start failing
    const remote = new FakeRemoteStore();
    const remoteOnly = initialProgressRecord('c/d', T_NEW);
    remote.progress.set('c/d', remoteOnly);
    const mirrored = new MirroredProgressRepository({ local, remote, storage: new MemoryStorage() });

    localStorage.failSetItem = true;
    const result = await mirrored.sync();

    expect(result.status).toBe('partial');
    expect(result.errors.some((message) => message.includes('c/d'))).toBe(true);
    expect(result.pulled).toBe(0);
    // The write never landed (storage still throwing) — confirmed via a non-failing reader
    // path: listProgress() only reads, so it works even mid-quota-exceeded.
    expect(await local.listProgress()).toEqual([]);
  });

  it('degrades to partial when writing a pulled note locally fails', async () => {
    const localStorage = new FakeStorage();
    const local = new LocalProgressRepository(localStorage, { now: NOW });
    await local.getProfile();
    const remote = new FakeRemoteStore();
    const remoteOnlyNote: Note = { id: 'c/d', challengeId: 'c/d', body: 'remote only', updatedAt: T_NEW };
    remote.notes.set('c/d', remoteOnlyNote);
    const mirrored = new MirroredProgressRepository({ local, remote, storage: new MemoryStorage() });

    localStorage.failSetItem = true;
    const result = await mirrored.sync();

    expect(result.status).toBe('partial');
    expect(result.errors.some((message) => message.includes('c/d'))).toBe(true);
    expect(await local.listNotes()).toEqual([]);
  });

  it('degrades to partial when writing a pulled attempt locally fails, without discarding earlier progress', async () => {
    const localStorage = new FakeStorage();
    const local = new LocalProgressRepository(localStorage, { now: NOW });
    await local.getProfile();
    const remote = new FakeRemoteStore();
    const remoteOnlyProgress = initialProgressRecord('c/d', T_NEW);
    remote.progress.set('c/d', remoteOnlyProgress);
    const remoteAttempt: Attempt = {
      id: 'ra-1',
      challengeId: 'c/d',
      createdAt: T_NEW,
      passed: false,
      failures: [],
      durationMs: 9,
    };
    remote.attempts.set('ra-1', remoteAttempt);
    const mirrored = new MirroredProgressRepository({ local, remote, storage: new MemoryStorage() });

    // Progress records write successfully; only the attempts collection key fails, proving a
    // single item's failure doesn't discard the sync's other, already-completed local writes.
    localStorage.failSetItemForKeyIncluding = 'attempts';

    const result = await mirrored.sync();

    expect(result.status).toBe('partial');
    expect(result.errors.some((message) => message.includes('ra-1'))).toBe(true);
    expect(await local.listProgress()).toContainEqual(remoteOnlyProgress);
    expect(await local.listAttempts('c/d')).toEqual([]);
  });

  it('finalizing dirty bookkeeping through a failing storage still resolves sync() without throwing', async () => {
    // DirtyLedger.settle's write is unconditional on every sync() call, and in production `local`
    // and the mirror's own dirty-tracking `storage` are frequently the SAME backing storage
    // (see createAppRepository) — so a real quota-exceeded error hits this write too, not just
    // the two call sites above. Guarding it is still "dirty bookkeeping degrading silently."
    const local = new LocalProgressRepository(new MemoryStorage(), { now: NOW });
    const remote = new FakeRemoteStore();
    remote.profile = await local.getProfile();
    const dirtyStorage = new FakeStorage();
    dirtyStorage.failSetItem = true;
    const mirrored = new MirroredProgressRepository({ local, remote, storage: dirtyStorage });

    await expect(mirrored.sync()).resolves.toEqual(
      expect.objectContaining({ status: expect.stringMatching(/^(synced|partial)$/) }),
    );
  });
});
