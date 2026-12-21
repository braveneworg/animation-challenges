import { describe, expect, test } from 'vitest';

import { linearRun } from '@/sandbox/linear-run';

const FRAME_MS = 1000 / 60;
const samples = (count: number, progressAt: (ms: number) => number): readonly number[] =>
  Array.from({ length: count }, (_, index) => Math.min(Math.max(progressAt((index + 1) * FRAME_MS), 0), 1));

describe('linearRun', () => {
  test('finds the start and the duration, also when neither falls on a frame', () => {
    const run = linearRun(samples(60, (ms) => (ms - 210) / 390));
    expect(run?.startMs).toBeCloseTo(210, 5);
    expect(run?.durationMs).toBeCloseTo(390, 5);
  });

  test('counts the first sample as one frame after the start of the recording', () => {
    expect(linearRun(samples(40, (ms) => ms / 300))?.startMs).toBeCloseTo(0, 5);
  });

  test('is null for an eased run', () => {
    expect(linearRun(samples(60, (ms) => (Math.min(ms, 400) / 400) ** 2))).toBeNull();
  });

  test('is null when the end is not reached or nothing moves', () => {
    expect(linearRun(samples(10, (ms) => ms / 400))).toBeNull();
    expect(linearRun(samples(30, () => 0))).toBeNull();
    expect(linearRun([])).toBeNull();
  });

  test('is null when the values turn back after the end', () => {
    expect(linearRun(samples(60, (ms) => (ms < 500 ? ms / 300 : 0)))).toBeNull();
  });

  test('a jump is a run of at most one frame', () => {
    expect(linearRun(samples(30, (ms) => (ms > 200 ? 1 : 0)))?.durationMs).toBeLessThanOrEqual(FRAME_MS + 0.001);
    expect(linearRun(samples(30, () => 1))?.durationMs).toBeLessThanOrEqual(FRAME_MS + 0.001);
  });

  test('is null when a reading is not a number', () => {
    expect(linearRun([0, Number.NaN, 0.5, 1])).toBeNull();
  });
});
