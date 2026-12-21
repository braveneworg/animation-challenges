import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const HIDDEN_SCALE = 0.8;
/** Either direction is 24 frames, 0.4 seconds. */
const SAMPLE_FRAMES = 34;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-presence/exit-fade` by hiding and showing the card, and following it frame by frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const toggle = ctx.query('.toggle');
  if (toggle === null) throw new Error('the grader needs the `.toggle` button — keep the className');

  /** Follows the card for one change. `progressOf` turns "how much of it is there" into progress. */
  const follow = async (progressOf: (presence: number) => number) => {
    const fade: number[] = [];
    const size: number[] = [];
    await frames.play(SAMPLE_FRAMES, () => {
      const card = ctx.query('.card');
      fade.push(progressOf(card === null ? 0 : pxNumber(ctx.computed(card, 'opacity'))));
      size.push(progressOf(card === null ? 0 : (ctx.matrix(card).a - HIDDEN_SCALE) / (1 - HIDDEN_SCALE)));
    });
    return [
      { what: 'opacity', run: linearRun(fade) },
      { what: 'size', run: linearRun(size) },
    ];
  };
  const expectRuns = (when: string, runs: Awaited<ReturnType<typeof follow>>, hint: string): void => {
    for (const { what, run } of runs) {
      ctx.expect(
        run !== null && Math.abs(run.durationMs - 400) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
        {
          message: `${when}, the ${what} of the card changes over 0.4 seconds, at an even pace`,
          hint,
          actual: run === null ? 'a jump, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
          expected: '400ms',
        },
      );
    }
  };

  await frames.play(SAMPLE_FRAMES);

  await ctx.click(toggle);
  await frames.play(1);
  ctx.expect(ctx.query('.card') !== null, {
    message: 'Right after it is hidden, the card is still on the page',
    hint: 'Wrap the condition in `<AnimatePresence>`, and give the card an `exit` prop. It takes both.',
    actual: 'already removed',
    expected: 'on its way out',
  });
  const exit = await follow((presence) => 1 - presence);
  for (const { what, run } of exit) {
    const isOnTime =
      run !== null && Math.abs(run.durationMs - 400) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS;
    ctx.expect(isOnTime, {
      message: `When it is hidden, the ${what} of the card changes at once, over 0.4 seconds, at an even pace`,
      hint: 'Add `exit={{ opacity: 0, scale: 0.8 }}` to the card.',
      actual:
        run === null
          ? 'a jump, no change, or an uneven pace'
          : `${run.durationMs.toFixed(0)}ms, from ${run.startMs.toFixed(0)}ms on`,
      expected: '400ms, from 0ms on',
    });
  }
  ctx.expect(ctx.query('.card') === null, {
    message: 'After that, the card is removed from the page',
    hint: 'Let `AnimatePresence` remove it. Do not keep it on the page with `opacity: 0`.',
    actual: 'still on the page',
    expected: 'removed',
  });

  await ctx.click(toggle);
  const ENTRANCE = 'Leave `initial`, `animate` and `transition` as they are in the starter.';
  expectRuns('When it is shown again', await follow((presence) => presence), ENTRANCE);
}
