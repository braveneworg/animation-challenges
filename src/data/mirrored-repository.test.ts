import { describe, expect, it } from 'vitest';

import { LocalProgressRepository } from '@/data/local-repository';
import { MirroredProgressRepository } from '@/data/mirrored-repository';
import { initialProgressRecord } from '@/data/progress-transitions';
import type { Note } from '@/data/records';
import { MemoryStorage } from '@/data/storage';
import {
  FakeRemoteStore,
  FakeStorage,
  makeFixture,
  NOW,
  readDirtyNotes,
  readDirtyProgress,
  T_NEW,
  T_OLD,
} from '@/test/mirrored-repository-fixture';

/**
 * `src/**` type-checks under tsconfig.app.json (browser lib, no `@types/node` in `types`), but
 * the `unit` vitest project this file belongs to actually executes under Node (vitest.config.ts:
 * `environment: 'node'`) — real `process.on('unhandledRejection', ...)` is exactly what's needed
 * to pin the fix below. Declared locally rather than widening the app tsconfig's `types`.
 */
declare const process: {
  on: (event: 'unhandledRejection', listener: (reason: unknown) => void) => void;
  off: (event: 'unhandledRejection', listener: (reason: unknown) => void) => void;
};

describe('reads', () => {
  it('never touch the remote', async () => {
    const { mirrored, remote } = makeFixture();
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    await mirrored.listProgress();
    await mirrored.listAttempts('a/b');
    await mirrored.getNote('a/b');
    await mirrored.getProfile();
    expect(remote.readCalls).toBe(0);
  });
});

describe('writes', () => {
  it('land locally and mirror to the remote', async () => {
    const { mirrored, local, remote } = makeFixture();
    const record = initialProgressRecord('a/b', T_OLD);
    await mirrored.upsertProgress(record);
    await mirrored.flush();
    expect(await local.listProgress()).toEqual([record]);
    expect(remote.progress.get('a/b')).toEqual(record);
  });

  it('succeed locally and mark dirty when the mirror fails — no throw', async () => {
    const { mirrored, local, remote, storage } = makeFixture();
    remote.failUpserts = true;
    const record = initialProgressRecord('a/b', T_OLD);
    const result = await mirrored.upsertProgress(record);
    await mirrored.flush();
    expect(result).toEqual(record);
    expect(await local.listProgress()).toEqual([record]);
    expect(readDirtyProgress(storage)).toEqual(['a/b']);
  });

  it('clear the dirty mark on the next successful mirror write of that record', async () => {
    const { mirrored, remote, storage } = makeFixture();
    remote.failUpserts = true;
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    expect(readDirtyProgress(storage)).toEqual(['a/b']);
    remote.failUpserts = false;
    await mirrored.upsertProgress({ ...initialProgressRecord('a/b', T_OLD), attempts: 1, updatedAt: T_NEW });
    await mirrored.flush();
    expect(readDirtyProgress(storage)).toEqual([]);
  });

  it('succeed locally and mark the note dirty when the mirror fails — no throw', async () => {
    const { mirrored, local, remote, storage } = makeFixture();
    remote.failUpserts = true;
    const note: Note = { id: 'a/b', challengeId: 'a/b', body: 'local draft', updatedAt: T_OLD };
    const result = await mirrored.saveNote(note);
    await mirrored.flush();
    expect(result).toEqual(note);
    expect(await local.getNote('a/b')).toEqual(note);
    expect(readDirtyNotes(storage)).toEqual(['a/b']);
  });

  it('clear the note dirty mark on the next successful mirror write of that note', async () => {
    const { mirrored, remote, storage } = makeFixture();
    remote.failUpserts = true;
    const note: Note = { id: 'a/b', challengeId: 'a/b', body: 'local draft', updatedAt: T_OLD };
    await mirrored.saveNote(note);
    await mirrored.flush();
    expect(readDirtyNotes(storage)).toEqual(['a/b']);
    remote.failUpserts = false;
    await mirrored.saveNote({ ...note, body: 'final draft', updatedAt: T_NEW });
    await mirrored.flush();
    expect(readDirtyNotes(storage)).toEqual([]);
  });
});

describe('mirror() settle handlers never produce an unhandled rejection', () => {
  it('a storage failure while marking a failed mirror write dirty is swallowed, and the caller promise still resolves', async () => {
    const dirtyStorage = new FakeStorage();
    dirtyStorage.failSetItem = true; // DirtyLedger.mark's write will throw every time
    const local = new LocalProgressRepository(new MemoryStorage(), { now: NOW });
    const remote = new FakeRemoteStore();
    remote.failUpserts = true; // forces mirror()'s error branch, which calls DirtyLedger.mark
    const mirrored = new MirroredProgressRepository({ local, remote, storage: dirtyStorage });

    const rejections: unknown[] = [];
    const onUnhandledRejection = (reason: unknown): void => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      const saved = await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
      await mirrored.flush();
      // Give any already-scheduled unhandledRejection event a turn to fire before asserting.
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saved).toEqual(initialProgressRecord('a/b', T_OLD));
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
    expect(rejections).toEqual([]);
  });

  it('a storage failure while clearing a dirty mark on mirror success is swallowed, with no unhandled rejection', async () => {
    const dirtyStorage = new FakeStorage();
    const local = new LocalProgressRepository(new MemoryStorage(), { now: NOW });
    const remote = new FakeRemoteStore();
    const mirrored = new MirroredProgressRepository({ local, remote, storage: dirtyStorage });

    // Mark 'a/b' dirty first (mirror failure), then let the storage start failing before a
    // second, successful mirror write tries to clear that mark.
    remote.failUpserts = true;
    await mirrored.upsertProgress(initialProgressRecord('a/b', T_OLD));
    await mirrored.flush();
    expect(readDirtyProgress(dirtyStorage)).toEqual(['a/b']);

    remote.failUpserts = false;
    dirtyStorage.failSetItem = true;

    const rejections: unknown[] = [];
    const onUnhandledRejection = (reason: unknown): void => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      const saved = await mirrored.upsertProgress({
        ...initialProgressRecord('a/b', T_OLD),
        attempts: 1,
        updatedAt: T_NEW,
      });
      await mirrored.flush();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saved.attempts).toBe(1);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
    expect(rejections).toEqual([]);
  });
});
