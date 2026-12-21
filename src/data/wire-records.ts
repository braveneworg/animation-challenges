import { z } from 'zod';

import {
  attemptSchema,
  noteShape,
  parseWith,
  progressRecordShape,
  type Attempt,
  type Note,
  type ParseResult,
  type ProgressRecord,
} from '@/data/records';

/**
 * JSON Server gives every new record an id of its own and ignores the one it is sent. On the wire,
 * `id` therefore only says where a record is stored. What it is about is in `challengeId`, and for
 * an attempt in `attemptId`.
 */
const wireAttemptSchema = attemptSchema.extend({ attemptId: z.string().min(1).optional() });

/** All that is needed to replace or delete a record, so that a malformed one can be deleted too. */
const storedIdsSchema = z.array(z.looseObject({ id: z.string() }));

function mapParsed<T, U>(result: ParseResult<T>, map: (data: T) => U): ParseResult<U> {
  return result.success ? { success: true, data: map(result.data) } : result;
}

/** One record per challenge. Two browsers can both add one; the newest counts then. */
function newestPerChallenge<T extends { challengeId: string; updatedAt: string }>(items: readonly T[]): T[] {
  const newest = new Map<string, T>();
  for (const item of items) {
    const other = newest.get(item.challengeId);
    if (other === undefined || Date.parse(item.updatedAt) > Date.parse(other.updatedAt)) {
      newest.set(item.challengeId, item);
    }
  }
  return [...newest.values()];
}

export function parseWireProgress(input: unknown): ParseResult<ProgressRecord[]> {
  return mapParsed(parseWith(z.array(z.strictObject(progressRecordShape)), input), (items) =>
    newestPerChallenge(items).map((item) => ({ ...item, id: item.challengeId })),
  );
}

export function parseWireNotes(input: unknown): ParseResult<Note[]> {
  return mapParsed(parseWith(z.array(z.strictObject(noteShape)), input), (items) =>
    newestPerChallenge(items).map((item) => ({ ...item, id: item.challengeId })),
  );
}

/** An attempt that the app did not send, such as the sample ones, has no `attemptId`: its id has to do. */
export function parseWireAttempts(input: unknown): ParseResult<Attempt[]> {
  return mapParsed(parseWith(z.array(wireAttemptSchema), input), (items) => {
    const attempts = items.map(({ attemptId, ...item }) => ({ ...item, id: attemptId ?? item.id }));
    return [...new Map(attempts.map((attempt) => [attempt.id, attempt])).values()];
  });
}

export function parseStoredIds(input: unknown): ParseResult<string[]> {
  return mapParsed(parseWith(storedIdsSchema, input), (items) => items.map(({ id }) => id));
}

/** For answers whose content does not matter. */
export function acceptAnything(input: unknown): ParseResult<unknown> {
  return { success: true, data: input };
}
