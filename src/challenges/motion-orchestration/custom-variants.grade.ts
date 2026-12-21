import type { GradeContext } from '@/sandbox/grade-context';
import { withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const SCORES = [40, 90, 60, 100, 75] as const;
/** The tallest bar takes 30 frames, half a second. */
const SAMPLE_FRAMES = 40;
const DURATION_EPSILON_MS = 8;
/** Two frames: React mounts first, and motion starts on the first frame it gets. */
const START_EPSILON_MS = 34;

/** Grades `motion-orchestration/custom-variants` from the height of every bar in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const bars = ctx.queryAll('.bar');
  if (bars.length !== SCORES.length) throw new Error('the grader needs the five `.bar` elements — keep the className');
  const scaleOf = (el: Element | undefined): number => (el === undefined ? Number.NaN : ctx.matrix(el).d);

  ctx.expect(
    bars.every((bar) => Math.abs(scaleOf(bar)) <= 0.001),
    {
      message: 'At first every bar is empty',
      hint: 'Keep `initial="empty"` on the chart and `scaleY: 0` in that variant.',
      actual: bars.map((bar) => scaleOf(bar).toFixed(2)).join(', '),
      expected: '0 for each',
    },
  );
  const samples: number[][] = SCORES.map(() => []);
  await frames.play(SAMPLE_FRAMES, () => {
    for (const [index, score] of SCORES.entries()) samples[index]?.push(scaleOf(bars[index]) / (score / 100));
  });

  const heights = bars.map((bar) => scaleOf(bar));
  ctx.expect(
    heights.every((height, index) => Math.abs(height - (SCORES[index] ?? Number.NaN) / 100) <= 0.001),
    {
      message: 'Every bar ends at the height of its own score',
      hint: 'Make `filled` a function of the score, with `scaleY: score / 100`, and give each bar `custom={score}`.',
      actual: heights.map((height) => height.toFixed(2)).join(', '),
      expected: SCORES.map((score) => (score / 100).toFixed(2)).join(', '),
    },
  );
  const runs = samples.map((progress) => linearRun(progress));
  const durations = runs.map((run) => run?.durationMs ?? Number.NaN);
  ctx.expect(
    durations.every((ms, index) => Math.abs(ms - (SCORES[index] ?? Number.NaN) * 5) <= DURATION_EPSILON_MS),
    {
      message: 'They all grow at the same, even pace: the higher the score, the longer it takes',
      hint: "Return the transition from the variant as well: `transition: { duration: score / 200, ease: 'linear' }`.",
      actual: durations.map((ms) => (Number.isNaN(ms) ? 'no even growth' : `${ms.toFixed(0)}ms`)).join(', '),
      expected: SCORES.map((score) => `${score * 5}ms`).join(', '),
    },
  );
  const starts = runs.map((run) => run?.startMs ?? Number.NaN);
  ctx.expect(
    starts.every((ms) => ms <= START_EPSILON_MS),
    {
      message: 'All bars start together',
      hint: 'No delay is needed. Only the height and the duration depend on the score.',
      actual: starts.map((ms) => `${ms.toFixed(0)}ms`).join(', '),
      expected: '0ms each',
    },
  );
  ctx.expect(/\bcustom\s*=/.test(withoutComments(ctx.source('App.tsx'))), {
    message: 'The bars tell the variant their score with `custom`',
    hint: 'Add `custom={score}` to each bar.',
  });
}
