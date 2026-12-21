import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const RISE_PX = 16;
const STEP_MS = 100;
/** The last item arrives after 36 frames, 0.6 seconds. */
const SAMPLE_FRAMES = 46;
/** Two frames: React mounts first, and motion starts on the first frame it gets. */
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 8;

/** Grades `motion-orchestration/stagger-reveal` from the position and opacity of every item in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const items = ctx.queryAll('.item').map((el) => ({ el, rise: [] as number[], fade: [] as number[] }));
  if (items.length !== 4) throw new Error('the grader needs the four `.item` elements — keep the className');
  await frames.play(SAMPLE_FRAMES, () => {
    for (const { el, rise, fade } of items) {
      rise.push(1 - ctx.matrix(el).f / RISE_PX);
      fade.push(pxNumber(ctx.computed(el, 'opacity')));
    }
  });

  for (const { what, runs } of [
    { what: 'rises 16px', runs: items.map(({ rise }) => linearRun(rise)) },
    { what: 'fades in', runs: items.map(({ fade }) => linearRun(fade)) },
  ]) {
    const durations = runs.map((run) => run?.durationMs ?? Number.NaN);
    ctx.expect(
      durations.every((ms) => Math.abs(ms - 300) <= TIME_EPSILON_MS),
      {
        message: `Every item ${what} at an even pace over 300ms`,
        hint: "Move `transition={{ duration: 0.3, ease: 'linear' }}` into the `shown` variant of the item.",
        actual: durations.map((ms) => (Number.isNaN(ms) ? 'no even movement' : `${ms.toFixed(0)}ms`)).join(', '),
        expected: '300ms each',
      },
    );
    const starts = runs.map((run) => run?.startMs ?? Number.NaN);
    const [first = Number.NaN] = starts;
    const gaps = starts.slice(1).map((start, index) => start - (starts[index] ?? Number.NaN));
    ctx.expect(Math.abs(first) <= START_EPSILON_MS && gaps.every((gap) => Math.abs(gap - STEP_MS) <= TIME_EPSILON_MS), {
      message: `The first item ${what} at once, and each of the others 100ms after the one before it`,
      hint: 'Add `transition: { delayChildren: stagger(0.1) }` to the `shown` variant of the list.',
      actual: starts.map((start) => (Number.isNaN(start) ? '?' : `${start.toFixed(0)}ms`)).join(', '),
      expected: '0ms, 100ms, 200ms, 300ms',
    });
  }

  const code = withoutComments(ctx.source('App.tsx'));
  const itemTag = /<(?:motion|m)\.li\b[\s\S]*?>\s*\{/.exec(code)?.[0] ?? '';
  // Only a `delay` key counts: a constant may have that name.
  ctx.expect(!/[{,]\s*delay\s*[:,}]/.test(code) && !/\b(?:initial|animate)=/.test(itemTag), {
    message: 'The list decides: the items have no `initial`, `animate` or `delay` of their own',
    hint: 'Give the items only `variants`. `initial="hidden"` and `animate="shown"` belong to the list.',
  });
}
