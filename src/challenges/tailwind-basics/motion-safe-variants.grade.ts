import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
/** The sine of the smallest angle that counts as having turned, a quarter of the way into a lap. */
const MIN_TURN = 0.1;

function spinnerOf(ctx: GradeContext): Element {
  const spinner = ctx.query('.spinner');
  if (spinner === null) {
    throw new Error('the grader needs the `.spinner` element from the starter — keep the class name');
  }
  return spinner;
}

/**
 * Grades `tailwind-basics/motion-safe-variants` in both states of the preference. Forcing it
 * remounts the submission, so the spinner is looked up again each time. The spin never ends, so
 * nothing here waits for it to settle.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  await ctx.setReducedMotion(false);
  const spinner = spinnerOf(ctx);
  const [spin] = ctx.animations(spinner);
  ctx.expect(spin !== undefined && ctx.timingOf(spin).iterations === Infinity, {
    message: 'With no motion preference, the spinner turns endlessly',
    hint: 'Use `motion-safe:animate-spin`, which applies whenever motion is welcome.',
    actual: spin === undefined ? 'no animation' : `${String(ctx.timingOf(spin).iterations)} iteration(s)`,
    expected: 'an endless animation',
  });
  ctx.expectClose(pxNumber(ctx.computed(spinner, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'With no motion preference, the spinner is at full opacity',
    hint: 'Dim it only behind `motion-reduce:`.',
  });

  if (spin !== undefined) {
    await ctx.time.seek(Number(ctx.timingOf(spin).duration) / 4);
    ctx.expect(Math.abs(ctx.matrix(spinner).b) > MIN_TURN, {
      message: 'The animation is a turn, not a pulse or a bounce',
      hint: 'Use `animate-spin`.',
    });
  }

  await ctx.setReducedMotion(true);
  const stillSpinner = spinnerOf(ctx);
  const running = ctx.animations(stillSpinner).length;
  ctx.expect(running === 0, {
    message: 'With reduced motion, the spinner does not animate',
    hint: 'A plain `animate-spin` ignores the preference. Write `motion-safe:animate-spin` instead.',
    actual: `${running} running animation(s)`,
    expected: 'none',
  });
  ctx.expect(stillSpinner.getClientRects().length > 0, {
    message: 'With reduced motion, the spinner is still on the page',
    hint: 'Do not hide it. The still version has to keep saying that something is loading.',
    actual: 'the spinner is not displayed',
    expected: 'a still spinner',
  });
  ctx.expectClose(pxNumber(ctx.computed(stillSpinner, 'opacity')), 0.6, OPACITY_EPSILON, {
    message: 'With reduced motion, the spinner is dimmed to 60% opacity',
    hint: 'Add `motion-reduce:opacity-60`.',
  });
}
