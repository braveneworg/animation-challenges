import { describe, expect, it } from 'vitest';

import { HttpProgressRepository } from '@/data/http-repository';
import { HttpRepositoryError, type FetchLike } from '@/data/json-client';
import type { Attempt, Note, ProgressRecord } from '@/data/records';

const T0 = '2026-08-01T10:00:00.000Z';

const record: ProgressRecord = {
  id: 'css-transitions/hover-lift',
  challengeId: 'css-transitions/hover-lift',
  status: 'attempted',
  solveQuality: null,
  attempts: 1,
  hintsRevealed: 0,
  lastAttemptAt: T0,
  updatedAt: T0,
};

/** As JSON Server stores it: under an id that it made up. */
const wireRecord = { ...record, id: 'XuCX1MNtBRs' };
const QUERY = '?challengeId=css-transitions%2Fhover-lift';

interface RecordedCall {
  url: string;
  method: string;
  body: string | null;
}

interface FakeResponse {
  status: number;
  jsonBody: unknown;
}

function makeFakeFetch(queue: FakeResponse[]): { fetchFn: FetchLike; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchFn: FetchLike = (input, init) => {
    calls.push({ url: input, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : null });
    const next = queue.shift();
    if (next === undefined) {
      return Promise.reject(new Error('fake fetch queue exhausted'));
    }
    return Promise.resolve(new Response(JSON.stringify(next.jsonBody), { status: next.status }));
  };
  return { fetchFn, calls };
}

async function expectHttpError(promise: Promise<unknown>): Promise<HttpRepositoryError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpRepositoryError) {
      return error;
    }
    throw new Error(`expected HttpRepositoryError, got ${String(error)}`, { cause: error });
  }
  throw new Error('expected the promise to reject');
}

describe('HttpProgressRepository', () => {
  it('lists progress under the challenge ids, whatever ids the server uses', async () => {
    const { fetchFn, calls } = makeFakeFetch([{ status: 200, jsonBody: [wireRecord] }]);
    const repo = new HttpProgressRepository('http://localhost:3001/', fetchFn);
    expect(await repo.listProgress()).toEqual([record]);
    expect(calls[0]?.url).toBe('http://localhost:3001/progress');
  });

  it('throws HttpRepositoryError on a malformed record', async () => {
    const { fetchFn } = makeFakeFetch([{ status: 200, jsonBody: [{ ...wireRecord, status: 'nonsense' }] }]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    const error = await expectHttpError(repo.listProgress());
    expect(error.message).toContain('status');
  });

  it('takes the newest record when the server has several for one challenge', async () => {
    const newer = { ...wireRecord, id: 'other', status: 'solved', updatedAt: '2026-08-02T10:00:00.000Z' };
    const { fetchFn } = makeFakeFetch([{ status: 200, jsonBody: [wireRecord, newer, { ...wireRecord, id: 'third' }] }]);
    const progress = await new HttpProgressRepository('http://localhost:3001', fetchFn).listProgress();
    expect(progress).toEqual([{ ...newer, id: record.id }]);
  });

  it('throws HttpRepositoryError with the status on a non-ok response', async () => {
    const { fetchFn } = makeFakeFetch([{ status: 500, jsonBody: { error: 'boom' } }]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    const error = await expectHttpError(repo.listProgress());
    expect(error.status).toBe(500);
  });

  it('replaces every record that the server has for the challenge', async () => {
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [wireRecord, { ...wireRecord, id: 'other' }] },
      { status: 200, jsonBody: wireRecord },
      { status: 200, jsonBody: wireRecord },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.upsertProgress(record)).toEqual(record);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET http://localhost:3001/progress${QUERY}`,
      'PUT http://localhost:3001/progress/XuCX1MNtBRs',
      'PUT http://localhost:3001/progress/other',
    ]);
    expect(calls[1]?.body).toBe(JSON.stringify(record));
  });

  it('adds a record when the server has none for the challenge', async () => {
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [] },
      { status: 201, jsonBody: wireRecord },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.upsertProgress(record)).toEqual(record);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET http://localhost:3001/progress${QUERY}`,
      'POST http://localhost:3001/progress',
    ]);
  });

  it('still saves after an earlier save of the same challenge failed', async () => {
    const { fetchFn } = makeFakeFetch([
      { status: 500, jsonBody: {} },
      { status: 200, jsonBody: [] },
      { status: 201, jsonBody: wireRecord },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    const [first, second] = await Promise.allSettled([repo.upsertProgress(record), repo.upsertProgress(record)]);
    expect([first.status, second.status]).toEqual(['rejected', 'fulfilled']);
  });

  it('filters attempts by challengeId via query string', async () => {
    const attempt: Attempt = {
      id: 'id-1',
      challengeId: 'a/b',
      createdAt: T0,
      passed: true,
      failures: [],
      durationMs: 5,
    };
    const { fetchFn, calls } = makeFakeFetch([{ status: 200, jsonBody: [attempt] }]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.listAttempts('a/b')).toEqual([attempt]);
    expect(calls[0]?.url).toBe('http://localhost:3001/attempts?challengeId=a%2Fb');
  });

  it('adds attempts via POST, with their own id in a field that the server keeps', async () => {
    const attempt: Attempt = {
      id: 'id-1',
      challengeId: 'a/b',
      createdAt: T0,
      passed: false,
      failures: [],
      durationMs: 5,
    };
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [] },
      { status: 201, jsonBody: attempt },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.addAttempt(attempt)).toEqual(attempt);
    expect(calls[1]?.method).toBe('POST');
    expect(calls[1]?.url).toBe('http://localhost:3001/attempts');
    expect(calls[1]?.body).toContain('"attemptId":"id-1"');
  });

  it('sends only the last of several saves that wait for the same challenge', async () => {
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [wireRecord] },
      { status: 200, jsonBody: wireRecord },
      { status: 200, jsonBody: [wireRecord] },
      { status: 200, jsonBody: wireRecord },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    const running = repo.upsertProgress({ ...record, attempts: 1 });
    await Promise.resolve(); // the first one has started
    await Promise.all([running, ...[2, 3, 4].map((attempts) => repo.upsertProgress({ ...record, attempts }))]);
    const bodies = calls.filter(({ method }) => method === 'PUT').map(({ body }) => body);
    expect(bodies).toEqual([JSON.stringify({ ...record, attempts: 1 }), JSON.stringify({ ...record, attempts: 4 })]);
  });

  it('lists an attempt once under its own id, and one without such an id under that of the server', async () => {
    const attempt = { challengeId: 'a/b', createdAt: T0, passed: true, failures: [], durationMs: 5 };
    const sent = { ...attempt, id: 'server-1', attemptId: 'id-1' };
    const { fetchFn } = makeFakeFetch([
      { status: 200, jsonBody: [sent, { ...sent, id: 'server-2' }, { ...attempt, id: 'sample' }] },
    ]);
    const attempts = await new HttpProgressRepository('http://localhost:3001', fetchFn).listAllAttempts();
    expect(attempts).toEqual([
      { ...attempt, id: 'id-1' },
      { ...attempt, id: 'sample' },
    ]);
  });

  it('returns null for a missing note, and an existing one under its challenge id', async () => {
    const note: Note = { id: 'a/b', challengeId: 'a/b', body: 'text', updatedAt: T0 };
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [] },
      { status: 200, jsonBody: [{ ...note, id: 'server-1' }] },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.getNote('a/b')).toBeNull();
    expect(await repo.getNote('a/b')).toEqual(note);
    expect(calls[0]?.url).toBe('http://localhost:3001/notes?challengeId=a%2Fb');
  });

  it('reads and writes the singular profile resource', async () => {
    const profile = { id: 'local', displayName: 'Local user', createdAt: T0 };
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: profile },
      { status: 200, jsonBody: profile },
    ]);
    const repo = new HttpProgressRepository('http://localhost:3001', fetchFn);
    expect(await repo.getProfile()).toEqual(profile);
    expect(await repo.putProfile(profile)).toEqual(profile);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'GET http://localhost:3001/profile',
      'PUT http://localhost:3001/profile',
    ]);
  });

  it('clearAll deletes every progress record, attempt and note by its id on the server', async () => {
    const { fetchFn, calls } = makeFakeFetch([
      { status: 200, jsonBody: [wireRecord] },
      { status: 200, jsonBody: {} },
      { status: 200, jsonBody: [{ id: 'a 1' }, { id: 'a2' }] },
      { status: 200, jsonBody: {} },
      { status: 200, jsonBody: {} },
      { status: 200, jsonBody: [] },
    ]);
    await new HttpProgressRepository('http://api', fetchFn).clearAll();
    expect(calls.filter(({ method }) => method === 'DELETE').map(({ url }) => url)).toEqual([
      'http://api/progress/XuCX1MNtBRs',
      'http://api/attempts/a%201',
      'http://api/attempts/a2',
    ]);
  });

  it('clearAll takes a 404 for a record that is already gone, and rejects on any other failure', async () => {
    const gone = makeFakeFetch([
      { status: 200, jsonBody: [wireRecord] },
      { status: 404, jsonBody: {} },
      { status: 200, jsonBody: [] },
      { status: 200, jsonBody: [] },
    ]);
    await new HttpProgressRepository('http://api', gone.fetchFn).clearAll();
    expect(gone.calls).toHaveLength(4);

    const broken = makeFakeFetch([
      { status: 200, jsonBody: [wireRecord] },
      { status: 500, jsonBody: {} },
    ]);
    const error = await expectHttpError(new HttpProgressRepository('http://api', broken.fetchFn).clearAll());
    expect(error.status).toBe(500);
  });

  it('gives up on a server that does not answer', async () => {
    const silentFetch: FetchLike = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('timed out')));
      });
    const repo = new HttpProgressRepository('http://api', silentFetch, { timeoutMs: 5 });
    await expect(repo.listProgress()).rejects.toThrow('timed out');
  });
});
