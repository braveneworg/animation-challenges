import { countFrameRequests } from '@/sandbox/frame-requests';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';

const RISE_PX = 16;
const STEP_MS = 100;
/** The last item arrives after 36 frames, 0.6 seconds. */
const SAMPLE_FRAMES = 44;
/** A loop that takes its start time from its first frame is one frame late. */
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 8;

/** Grades `raf-tweening/stagger-reveal` from the position and opacity of every item in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const items = ctx.queryAll('.item').map((el) => ({ el, rise: [] as number[], fade: [] as number[] }));
  if (items.length !== 4) throw new Error('the grader needs the four `.item` elements — keep all of them');
  const requests = countFrameRequests(window);
  let browserAnimations = 0;
  await forEachStep(SAMPLE_FRAMES, async () => {
    await ctx.time.stepFrames(1);
    browserAnimations = Math.max(browserAnimations, ctx.animations().length);
    for (const { el, rise, fade } of items) {
      rise.push(1 - ctx.matrix(el).f / RISE_PX);
      fade.push(pxNumber(ctx.computed(el, 'opacity')));
    }
  });
  const whileMoving = requests.count();
  await ctx.time.stepFrames(10);
  const afterwards = requests.count() - whileMoving;
  requests.stop();

  ctx.expect(browserAnimations === 0, {
    message: '`requestAnimationFrame` does all the work',
    hint: 'Remove any CSS `transition` or `animation`, and set the styles in `frame`.',
    actual: `${browserAnimations} CSS animation(s) or transition(s)`,
    expected: 'none',
  });
  for (const { what, runs } of [
    { what: 'rises 16px', runs: items.map(({ rise }) => linearRun(rise)) },
    { what: 'fades in', runs: items.map(({ fade }) => linearRun(fade)) },
  ]) {
    const durations = runs.map((run) => run?.durationMs ?? Number.NaN);
    ctx.expect(
      durations.every((ms) => Math.abs(ms - 300) <= TIME_EPSILON_MS),
      {
        message: `Every item ${what} at an even pace over 300ms, and holds still before and after`,
        hint: 'Keep the progress of each item between 0 and 1: `Math.min(Math.max(progress, 0), 1)`.',
        actual: durations.map((ms) => (Number.isNaN(ms) ? 'not even, or never done' : `${ms.toFixed(0)}ms`)).join(', '),
        expected: '300ms each',
      },
    );
    const starts = runs.map((run) => run?.startMs ?? Number.NaN);
    const [first = Number.NaN] = starts;
    const gaps = starts.slice(1).map((start, index) => start - (starts[index] ?? Number.NaN));
    ctx.expect(Math.abs(first) <= START_EPSILON_MS && gaps.every((gap) => Math.abs(gap - STEP_MS) <= TIME_EPSILON_MS), {
      message: `The first item ${what} at once, and each of the others 100ms after the one before it`,
      hint: 'Subtract `index * STAGGER` from the time that has passed, separately for each item.',
      actual: starts.map((start) => (Number.isNaN(start) ? '?' : `${start.toFixed(0)}ms`)).join(', '),
      expected: '0ms, 100ms, 200ms, 300ms',
    });
  }

  ctx.expect(whileMoving <= SAMPLE_FRAMES + 1, {
    message: 'A single frame loop moves all items',
    hint: 'Call `requestAnimationFrame` once per frame, after the loop over the items.',
    actual: `${whileMoving} requests in ${SAMPLE_FRAMES} frames`,
    expected: 'at most one per frame',
  });
  ctx.expect(afterwards === 0, {
    message: 'When the last item has arrived, the loop stops',
    hint: 'Ask for another frame only while `elapsed < (items.length - 1) * STAGGER + DURATION`.',
    actual: `${afterwards} requests in the next 10 frames`,
    expected: 0,
  });
}
