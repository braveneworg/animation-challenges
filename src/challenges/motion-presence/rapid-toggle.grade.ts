import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const HIDDEN_SCALE = 0.8;
/** Either direction is 24 frames, 0.4 seconds. */
const FULL_FRAMES = 34;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;
/** A full fade changes the opacity by 0.042 per frame. Twice that, and a little, is not a jump. */
const LARGEST_STEP = 0.1;

/** Grades `motion-presence/rapid-toggle` by pressing the button again before the last change is over. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const toggle = ctx.query('.toggle');
  const card = ctx.query('.card');
  if (toggle === null || card === null) {
    throw new Error('the grader needs the `.toggle` button and the `.card` — keep the class names');
  }
  let mostCards = 0;
  /** What was seen of the card in every frame: 0 is hidden, or removed, and 1 is fully shown. */
  const watch = async (count: number, el: Element) => {
    const fade: number[] = [];
    const size: number[] = [];
    await frames.play(count, () => {
      mostCards = Math.max(mostCards, ctx.queryAll('.card').length);
      fade.push(el.isConnected ? pxNumber(ctx.computed(el, 'opacity')) : 0);
      size.push(el.isConnected ? (ctx.matrix(el).a - HIDDEN_SCALE) / (1 - HIDDEN_SCALE) : 0);
    });
    return { fade, size };
  };
  const largestStep = (values: readonly number[]): number =>
    Math.max(...values.slice(1).map((value, index) => Math.abs(value - (values[index] ?? value))));
  const ONE_STATE = 'Keep one boolean, toggle it with every press, and let `<AnimatePresence>` handle the exit.';

  await watch(FULL_FRAMES, card);
  await ctx.click(toggle);
  const leaving = await watch(12, card);
  ctx.expect((leaving.fade.at(-1) ?? 0) > 0.3 && (leaving.fade.at(-1) ?? 1) < 0.7, {
    message: 'Halfway through the exit, the card is half faded',
    hint: "Fade it to `opacity: 0` with `{ duration: 0.4, ease: 'linear' }`.",
    actual: (leaving.fade.at(-1) ?? Number.NaN).toFixed(2),
    expected: 'about 0.5',
  });

  await ctx.click(toggle);
  const returning = await watch(FULL_FRAMES, card);
  ctx.expect(card.isConnected && (returning.fade.at(-1) ?? 0) >= 0.99 && (returning.size.at(-1) ?? 0) >= 0.99, {
    message: 'Shown again on its way out, the same card comes back completely',
    hint: ONE_STATE,
    actual: card.isConnected ? `opacity ${(returning.fade.at(-1) ?? Number.NaN).toFixed(2)}` : 'the card was removed',
    expected: 'opacity 1, at full size',
  });
  const turn = Math.max(
    largestStep([...leaving.fade, ...returning.fade]),
    largestStep([...leaving.size, ...returning.size]),
  );
  ctx.expect(turn <= LARGEST_STEP, {
    message: 'It turns around from where it is, without a jump',
    hint: 'Do not give the card a new `key`, and do not set its opacity back yourself.',
    actual: `a step of ${(turn * 100).toFixed(0)}% within a frame`,
    expected: 'about 4% per frame',
  });

  await ctx.click(toggle);
  const first = await watch(10, card);
  await ctx.click(toggle);
  const second = await watch(5, card);
  await ctx.click(toggle);
  const last = await watch(FULL_FRAMES, card);
  const steps = [first, second, last];
  ctx.expect(
    Math.max(largestStep(steps.flatMap(({ fade }) => fade)), largestStep(steps.flatMap(({ size }) => size))) <=
      LARGEST_STEP && !card.isConnected,
    {
      message: 'Hidden again on its way back in, the card turns around once more and is removed in the end',
      hint: ONE_STATE,
      actual: card.isConnected ? 'still on the page' : 'removed, but with a jump on the way',
      expected: 'no jump, and removed',
    },
  );

  await ctx.click(toggle);
  const shownAgain = ctx.query('.card');
  if (shownAgain !== null) {
    const entrance = await watch(FULL_FRAMES, shownAgain);
    await ctx.click(toggle);
    const exit = await watch(FULL_FRAMES, shownAgain);
    for (const { what, run } of [
      { what: 'Shown again, the card fades in', run: linearRun(entrance.fade) },
      { what: 'Shown again, the card grows', run: linearRun(entrance.size) },
      { what: 'Hidden without interruption, the card fades out', run: linearRun(exit.fade.map((value) => 1 - value)) },
      { what: 'Hidden without interruption, the card shrinks', run: linearRun(exit.size.map((value) => 1 - value)) },
    ]) {
      ctx.expect(
        run !== null && Math.abs(run.durationMs - 400) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
        {
          message: `${what} at once, over 0.4 seconds, at an even pace`,
          hint: "Use `scale: 0.8` and `opacity: 0` for both ends, and `{ duration: 0.4, ease: 'linear' }`.",
          actual: run === null ? 'a jump, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
          expected: '400ms',
        },
      );
    }
  }
  ctx.expect(ctx.query('.card') === null, {
    message: 'After the exit, the card is removed from the page',
    hint: ONE_STATE,
  });

  await forEachStep(5, async () => {
    await ctx.click(toggle);
    await frames.play(3, () => {
      mostCards = Math.max(mostCards, ctx.queryAll('.card').length);
    });
  });
  await frames.play(FULL_FRAMES);
  const final = ctx.query('.card');
  ctx.expect(final !== null && pxNumber(ctx.computed(final, 'opacity')) >= 0.99, {
    message: 'After five quick presses, starting from hidden, the card is shown',
    hint: ONE_STATE,
    actual: final === null ? 'no card' : `opacity ${ctx.computed(final, 'opacity')}`,
    expected: 'opacity 1',
  });
  ctx.expect(mostCards === 1, {
    message: 'There is never a second card',
    hint: 'Keep the card in one place in the tree, without a changing `key`.',
    actual: `${mostCards} at the same time`,
    expected: '1',
  });
}
