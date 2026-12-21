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

function nextMacrotask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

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

  it('stops a running sync, which could otherwise write back what it has already read', async () => {
    const { mirrored, local, remote } = makeFixture();
    remote.progress.set('a/b', record);
    const { signal, reached, release, gate } = makeRendezvous();
    const listNotes = remote.listNotes.bind(remote);
    remote.listNotes = async (): Promise<Note[]> => {
      signal();
      await gate;
      return listNotes();
    };

    const syncing = mirrored.sync();
    await reached;
    const waiting = mirrored.sync(); // asked for before the reset, so it is out of date as well
    const resetting = mirrored.reset();
    release();

    expect((await syncing).status).toBe('cancelled');
    expect((await waiting).status).toBe('cancelled');
    expect(await resetting).toBe('cleared');
    expect(await local.listProgress()).toEqual([]);
    expect(remote.progress.size).toBe(0);
  });

  it('clears this browser at once, also while the server does not answer', async () => {
    const { mirrored, local, remote } = makeFixture();
    await local.upsertProgress(record);
    remote.listProgress = () => new Promise<ProgressRecord[]>(() => undefined);
    void mirrored.sync();

    void mirrored.reset();
    await nextMacrotask();

    expect(await local.listProgress()).toEqual([]);
  });

  it('deletes a write from before the reset that reaches the server late', async () => {
    const { mirrored, remote } = makeFixture();
    const { signal, reached, release, gate } = makeRendezvous();
    const upsert = remote.upsertProgress.bind(remote);
    remote.upsertProgress = async (rec): Promise<ProgressRecord> => {
      signal();
      await gate;
      return upsert(rec);
    };
    await mirrored.upsertProgress(record);
    await reached;

    const resetting = mirrored.reset();
    await nextMacrotask(); // long enough for a reset that does not wait to be over
    release();
    await resetting;
    await mirrored.flush();

    expect(remote.progress.size).toBe(0);
  });

  it('holds back a sync that starts while the server is still deleting', async () => {
    const { mirrored, local, remote } = makeFixture();
    remote.progress.set('a/b', record);
    const { signal, reached, release, gate } = makeRendezvous();
    const clearAll = remote.clearAll.bind(remote);
    remote.clearAll = async (): Promise<void> => {
      signal();
      await gate;
      return clearAll();
    };

    const resetting = mirrored.reset();
    await reached;
    const syncing = mirrored.sync();
    await nextMacrotask();
    release();
    await Promise.all([resetting, syncing]);

    expect(await local.listProgress()).toEqual([]);
  });

  it('keeps what is recorded while the server is still deleting', async () => {
    const { mirrored, local, remote } = makeFixture();
    const { signal, reached, release, gate } = makeRendezvous();
    const clearAll = remote.clearAll.bind(remote);
    remote.clearAll = async (): Promise<void> => {
      signal();
      await gate;
      return clearAll();
    };

    const resetting = mirrored.reset();
    await reached;
    await mirrored.upsertProgress(record);
    release();
    await resetting;
    await mirrored.sync();

    expect(await local.listProgress()).toEqual([record]);
    expect(remote.progress.get('a/b')).toEqual(record);
  });
});
