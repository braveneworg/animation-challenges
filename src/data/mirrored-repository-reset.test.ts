import { describe, expect, it } from 'vitest';

import { LocalProgressRepository } from '@/data/local-repository';
import { MirroredProgressRepository } from '@/data/mirrored-repository';
import { initialProgressRecord } from '@/data/progress-transitions';
import type { Attempt, Note, ProgressRecord } from '@/data/records';
import { MemoryStorage } from '@/data/storage';
import { makeFixture, makeRendezvous, NOW, readDirtyProgress, T_OLD } from '@/test/mirrored-repository-fixture';

const record: ProgressRecord = { ...initialProgressRecord('a/b', T_OLD), attempts: 1 };
const attempt: Attempt = {
  id: 'at-1',
  challengeId: 'a/b',
  createdAt: T_OLD,
  passed: false,
  failures: [],
  durationMs: 5,
};
const note: Note = { id: 'a/b', challengeId: 'a/b', body: 'mine', updatedAt: T_OLD };

describe('reset', () => {
  it('deletes both copies, so that the next sync brings nothing back', async () => {
    const { mirrored, local, remote } = makeFixture();
    await mirrored.upsertProgress(record);
    await mirrored.addAttempt(attempt);
    await mirrored.saveNote(note);

    expect(await mirrored.reset()).toBe('cleared');
    const result = await mirrored.sync();

    expect(result.pulled).toBe(0);
    expect(await local.listProgress()).toEqual([]);
    expect(await local.listAllAttempts()).toEqual([]);
    expect(await local.listNotes()).toEqual([]);
    expect([remote.progress.size, remote.attempts.size, remote.notes.size]).toEqual([0, 0, 0]);
  });

  it('still clears this browser when the server fails, and reports the copy that is left', async () => {
    const { mirrored, local, remote, storage } = makeFixture();
    remote.failUpserts = true;
    await mirrored.upsertProgress(record);

    expect(await mirrored.reset()).toBe('server-copy-kept');

    expect(await local.listProgress()).toEqual([]);
    expect(readDirtyProgress(storage)).toEqual([]);
  });

  it('clears this browser when no server is configured', async () => {
    const storage = new MemoryStorage();
    const local = new LocalProgressRepository(storage, { now: NOW });
    const mirrored = new MirroredProgressRepository({ local, remote: null, storage });
    await mirrored.upsertProgress(record);

    expect(await mirrored.reset()).toBe('cleared');
    expect(await local.listProgress()).toEqual([]);
  });

  it('waits for a running sync, which could otherwise write back what it has already read', async () => {
    const { mirrored, local, remote } = makeFixture();
    remote.progress.set('a/b', record);
    const rendezvous = makeRendezvous();
    const listNotes = remote.listNotes.bind(remote);
    remote.listNotes = async (): Promise<Note[]> => {
      rendezvous.signal();
      await rendezvous.gate;
      return listNotes();
    };

    const syncing = mirrored.sync();
    await rendezvous.reached;
    const resetting = mirrored.reset();
    rendezvous.release();
    await Promise.all([syncing, resetting]);

    expect(await local.listProgress()).toEqual([]);
    expect(remote.progress.size).toBe(0);
  });
});
