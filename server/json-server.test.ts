import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createAppRepository } from '@/data/app-repository';
import { HttpProgressRepository } from '@/data/http-repository';
import type { MirroredProgressRepository } from '@/data/mirrored-repository';
import { initialProgressRecord } from '@/data/progress-transitions';
import type { Attempt, Note, ProgressRecord } from '@/data/records';
import { MemoryStorage } from '@/data/storage';

import { buildSeedDatabase, DEMO_CHALLENGE_ID } from './seed-core.ts';

// The real, pinned JSON Server and not a fake: a fake that kept the ids it was sent once hid that
// the real one replaces them, and that no sync after the first saved record could succeed.

const T0 = '2026-08-01T10:00:00.000Z';
const T1 = '2026-08-01T11:00:00.000Z';
const CHALLENGE_ID = 'css-transitions/hover-lift';

const progress: ProgressRecord = initialProgressRecord(CHALLENGE_ID, T0);
const note: Note = { id: CHALLENGE_ID, challengeId: CHALLENGE_ID, body: 'ease-out', updatedAt: T0 };
const attempt: Attempt = {
  id: 'attempt-1',
  challengeId: CHALLENGE_ID,
  createdAt: T0,
  passed: false,
  failures: [{ message: 'no lift' }],
  durationMs: 900,
};

const databaseSchema = z.object({
  progress: z.array(z.looseObject({ status: z.string() })),
  attempts: z.array(z.unknown()),
  notes: z.array(z.unknown()),
});

let folder: string;
let databaseFile: string;
let server: ChildProcess;
let apiBaseUrl: string;

async function findFreePort(): Promise<number> {
  const probe = createServer().listen(0);
  await once(probe, 'listening');
  const address = probe.address();
  probe.close();
  await once(probe, 'close');
  if (address === null || typeof address === 'string') throw new Error('the probe has no port');
  return address.port;
}

async function startServer(database: unknown): Promise<void> {
  folder = await mkdtemp(join(tmpdir(), 'json-server-test-'));
  databaseFile = join(folder, 'db.json');
  await writeFile(databaseFile, JSON.stringify(database));
  const port = await findFreePort();
  // Production mode, as in `pnpm server`: otherwise JSON Server watches the file, and now and then reads
  // it back in the middle of its own writes, which loses a record.
  server = spawn(process.execPath, ['node_modules/json-server/lib/bin.js', databaseFile, '--port', String(port)], {
    env: { NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (server.stdout === null) throw new Error('JSON Server has no output to wait for');
  const listening = once(server.stdout, 'data').then(() => true);
  const exited = once(server, 'exit').then(() => false);
  if (!(await Promise.race([listening, exited]))) throw new Error('JSON Server did not start');
  apiBaseUrl = `http://localhost:${port}`;
}

async function stopServer(): Promise<void> {
  if (server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  await rm(folder, { recursive: true });
}

/** Each one has a storage of its own, like a separate browser. */
function openBrowser(): MirroredProgressRepository {
  return createAppRepository({ apiBaseUrl, storage: new MemoryStorage(), now: () => T0 });
}

async function readDatabase(): Promise<z.infer<typeof databaseSchema>> {
  return databaseSchema.parse(JSON.parse(await readFile(databaseFile, 'utf8')));
}

describe('the app with a real JSON Server', () => {
  beforeEach(() => startServer(buildSeedDatabase({ demo: false, seed: 42 })));
  afterEach(stopServer);

  it('syncs what was saved, and has nothing left to do the second time', async () => {
    const browser = openBrowser();
    await browser.upsertProgress(progress);
    await browser.saveNote(note);
    await browser.addAttempt(attempt);

    expect(await browser.sync()).toEqual({ status: 'synced', pushed: 0, pulled: 0, errors: [] });
    expect(await browser.sync()).toEqual({ status: 'synced', pushed: 0, pulled: 0, errors: [] });
    const database = await readDatabase();
    expect([database.progress, database.notes, database.attempts].map((items) => items.length)).toEqual([1, 1, 1]);
  });

  it('gives another browser exactly the same records', async () => {
    const first = openBrowser();
    await first.upsertProgress(progress);
    await first.saveNote(note);
    await first.addAttempt(attempt);
    await first.flush();

    const second = openBrowser();
    expect((await second.sync()).pulled).toBe(3);

    expect(await second.listProgress()).toEqual([progress]);
    expect(await second.getNote(CHALLENGE_ID)).toEqual(note);
    expect(await second.listAttempts(CHALLENGE_ID)).toEqual([attempt]);
  });

  it('keeps one record with the last state when a challenge is saved twice in a row', async () => {
    const browser = openBrowser();
    await browser.upsertProgress(progress);
    await browser.upsertProgress({ ...progress, status: 'attempted', updatedAt: T1 });
    await browser.flush();

    expect((await readDatabase()).progress.map(({ status }) => status)).toEqual(['attempted']);
  });

  it('stores an attempt once, also when it is sent twice at the same time', async () => {
    const repo = new HttpProgressRepository(apiBaseUrl, fetch);
    await Promise.all([repo.addAttempt(attempt), repo.addAttempt(attempt)]);

    expect((await readDatabase()).attempts).toHaveLength(1);
  });

  it('deletes everything on a reset, and nothing comes back', async () => {
    const browser = openBrowser();
    await browser.upsertProgress(progress);
    await browser.saveNote(note);
    await browser.addAttempt(attempt);

    expect(await browser.reset()).toBe('cleared');

    expect(await readDatabase()).toMatchObject({ progress: [], attempts: [], notes: [] });
    expect((await browser.sync()).pulled).toBe(0);
  });
});

describe('the app with the demo database', () => {
  beforeEach(() => startServer(buildSeedDatabase({ demo: true, seed: 42 })));
  afterEach(stopServer);

  it('reads the sample progress and attempts, and updates that record instead of adding one', async () => {
    const browser = openBrowser();
    expect((await browser.sync()).status).toBe('synced');
    expect(await browser.listAttempts(DEMO_CHALLENGE_ID)).toHaveLength(4);

    await browser.upsertProgress({ ...progress, status: 'solved', solveQuality: 'clean', updatedAt: T1 });
    await browser.flush();

    expect((await readDatabase()).progress.map(({ status }) => status)).toEqual(['solved']);
  });
});
