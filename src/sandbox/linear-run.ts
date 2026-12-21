const FRAME_MS = 1000 / 60;
const EVENNESS_EPSILON = 0.03;

export interface LinearRun {
  /** Time from the start of the recording until the value begins to change. */
  readonly startMs: number;
  readonly durationMs: number;
}

/** The point, counted in frames, where the samples first reach `level`, interpolated between two of them. */
function crossingFrame(progress: readonly number[], level: number): number | null {
  const index = progress.findIndex((value) => value >= level);
  const after = progress[index];
  const before = progress[index - 1] ?? 0;
  if (after === undefined || after === before) return null;
  return index - 1 + (level - before) / (after - before);
}

/**
 * Works out when an evenly paced animation ran, from its progress in consecutive frames (0 before it,
 * 1 after it). The first sample is one frame after the recording began.
 *
 * It fits a line through the points at a quarter and three quarters, so start and duration are exact
 * even when they fall between two frames. Returns null when the samples do not follow that line all
 * the way from 0 to 1: an eased run, one that is cut off, or one that turns back.
 */
export function linearRun(progress: readonly number[]): LinearRun | null {
  const quarter = crossingFrame(progress, 0.25);
  const threeQuarters = crossingFrame(progress, 0.75);
  if (quarter === null || threeQuarters === null) return null;

  const frames = (threeQuarters - quarter) * 2;
  const start = quarter - frames / 4;
  const isEven = progress.every((value, index) => {
    const expected = Math.min(Math.max((index - start) / frames, 0), 1);
    return Math.abs(value - expected) <= EVENNESS_EPSILON;
  });
  const hasArrived = (progress.at(-1) ?? 0) >= 1 - EVENNESS_EPSILON;
  return isEven && hasArrived ? { startMs: (start + 1) * FRAME_MS, durationMs: frames * FRAME_MS } : null;
}
