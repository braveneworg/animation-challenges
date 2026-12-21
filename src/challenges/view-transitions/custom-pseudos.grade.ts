import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';
import { logViewTransitions, snapshotAnimations } from '@/sandbox/view-transition-log';

const DURATION_MS = 600;
const RISE_PX = 40;
const EPSILON = 0.02;
/** Time, and the progress of `ease-in-out` at that time. */
const SAMPLES = [
  [0, 0],
  [150, 0.129],
  [300, 0.5],
  [450, 0.871],
  [599.9, 1],
] as const;

/**
 * Grades `view-transitions/custom-pseudos`. The layers are pseudo-elements of `<html>`. Once the
 * transition is ready, their animations can be set to any time, and their styles can be read.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.swap');
  if (button === null) throw new Error('the grader needs the `.swap` button — keep the className');
  const scene = (): string => ctx.query('.panel')?.textContent.trim() ?? 'no panel';
  const layer = (name: 'old' | 'new') => {
    const style = getComputedStyle(document.documentElement, `::view-transition-${name}(root)`);
    const matrix = new DOMMatrix(style.transform === 'none' ? '' : style.transform);
    const [x = 0, y = 0] = style.translate === 'none' ? [] : style.translate.split(' ').map(pxNumber);
    const isUpright =
      [matrix.a, matrix.d].every((value) => value === 1) &&
      [matrix.b, matrix.c].every((value) => value === 0) &&
      [style.scale, style.rotate].every((value) => value === 'none');
    return { opacity: pxNumber(style.opacity), x: matrix.e + x, y: matrix.f + y, isUpright };
  };

  const log = logViewTransitions();
  try {
    await ctx.click(button);
    const [transition] = log.started;
    const isRunning =
      transition !== undefined &&
      (await transition.ready.then(
        () => true,
        () => false,
      ));
    ctx.expect(isRunning, {
      message: 'A press of Swap starts a view transition',
      hint: 'Leave `index.ts` as it is. If the code is right, keep this browser tab in front while it is checked.',
    });
    if (!isRunning) return;

    const longest = Math.max(
      ...snapshotAnimations(ctx.animations()).map((animation) => Number(ctx.timingOf(animation).endTime)),
    );
    ctx.expect(longest === DURATION_MS, {
      message: 'The transition takes 600ms',
      hint: 'Give both layers an `animation` of `600ms`, without a delay.',
      actual: `${longest}ms`,
      expected: '600ms',
    });

    const misses = { fadeOut: 0, fadeIn: 0, rise: 0 };
    let isOldStill = true;
    let isNewStraight = true;
    await forEachStep(SAMPLES.length, async (index) => {
      const [ms, progress] = SAMPLES[index] ?? [0, 0];
      await ctx.time.seek(ms);
      const [before, after] = [layer('old'), layer('new')];
      misses.fadeOut = Math.max(misses.fadeOut, Math.abs(before.opacity - (1 - progress)));
      misses.fadeIn = Math.max(misses.fadeIn, Math.abs(after.opacity - progress));
      misses.rise = Math.max(misses.rise, Math.abs(after.y / RISE_PX - (1 - progress)));
      isOldStill &&= before.x === 0 && before.y === 0 && before.isUpright;
      isNewStraight &&= after.x === 0 && after.isUpright;
    });
    const percent = (miss: number): string => `off by up to ${(miss * 100).toFixed(0)}%`;
    ctx.expect(misses.fadeOut <= EPSILON, {
      message: 'The old page fades out over 600ms, with `ease-in-out`',
      hint: '`::view-transition-old(root)` needs `animation: leave 600ms ease-in-out both`, with keyframes that go to `opacity: 0`.',
      actual: percent(misses.fadeOut),
      expected: 'opacity 1, 0.5 and 0 at 0, 300 and 600ms',
    });
    ctx.expect(misses.fadeIn <= EPSILON, {
      message: 'The new page fades in over 600ms, with `ease-in-out`',
      hint: '`::view-transition-new(root)` needs `animation: arrive 600ms ease-in-out both`, with keyframes that come from `opacity: 0`.',
      actual: percent(misses.fadeIn),
      expected: 'opacity 0, 0.5 and 1 at 0, 300 and 600ms',
    });
    ctx.expect(misses.rise <= EPSILON && isNewStraight, {
      message: 'The new page rises 40px, straight up to its place',
      hint: 'Add `transform: translateY(40px)` to the `from` keyframe of the new page.',
      actual: percent(misses.rise),
      expected: '40, 20 and 0px below its place at 0, 300 and 600ms',
    });
    ctx.expect(isOldStill, {
      message: 'The old page does not move',
      hint: 'Animate only `opacity` in the keyframes of the old page.',
    });

    await ctx.time.settle();
    await transition?.finished;
    ctx.expect(scene() === 'Night', {
      message: 'Afterwards the panel shows Night',
      hint: 'Leave `index.ts` as it is.',
      actual: scene(),
      expected: 'Night',
    });
  } finally {
    log.restore();
  }
}
