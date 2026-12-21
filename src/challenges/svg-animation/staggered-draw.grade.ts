import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';

const DRAW_MS = 600;
const STEP_MS = 200;
const EPSILON = 1;
const NAMES = ['first', 'second', 'third'] as const;

/** Grades `svg-animation/staggered-draw` from how much of every stroke is drawn, every 100ms. */
export async function grade(ctx: GradeContext): Promise<void> {
  const strokes = [1, 2, 3].map((number) => ctx.query(`.stroke-${number}`)).filter((stroke) => stroke !== null);
  if (strokes.length !== 3)
    throw new Error('the grader needs the paths `.stroke-1` to `.stroke-3` — keep the class names');
  const animations = strokes.map((stroke) => ctx.animations(stroke)[0]);

  for (const [index, name] of NAMES.entries()) {
    const animation = animations[index];
    const { duration, delay } = animation === undefined ? {} : ctx.timingOf(animation);
    ctx.expect(duration === DRAW_MS && delay === index * STEP_MS, {
      message: `The ${name} stroke starts after ${index * STEP_MS}ms and takes 600ms`,
      hint:
        index === 0
          ? 'Leave the rule for `.stroke` as it is.'
          : `Set \`animation-delay: ${index * STEP_MS}ms\` on \`.stroke-${index + 1}\`, below the rule for \`.stroke\`.`,
      actual: animation === undefined ? 'no animation' : `${String(duration)}ms after ${String(delay)}ms`,
      expected: `600ms after ${index * STEP_MS}ms`,
    });
  }

  const worst = [0, 0, 0];
  await forEachStep(10, async (step) => {
    const ms = step * 100 + 50;
    await ctx.time.seek(ms);
    for (const [index, stroke] of strokes.entries()) {
      const progress = Math.min(Math.max((ms - index * STEP_MS) / DRAW_MS, 0), 1);
      const offset = pxNumber(ctx.computed(stroke, 'stroke-dashoffset'));
      const isWholeDash =
        pxNumber(ctx.computed(stroke, 'stroke-dasharray')) === 100 && stroke.getAttribute('pathLength') === '100';
      const miss = isWholeDash ? Math.abs(offset - 100 * (1 - progress)) : Number.POSITIVE_INFINITY;
      worst[index] = Math.max(worst[index] ?? 0, miss);
    }
  });
  for (const [index, name] of NAMES.entries()) {
    ctx.expect((worst[index] ?? Number.NaN) <= EPSILON, {
      message: `The ${name} stroke is hidden before it starts, and is then drawn at an even speed`,
      hint: 'Keep `pathLength="100"`, `stroke-dasharray: 100`, `linear`, and the fill mode `both`, which hides a stroke during its delay.',
      actual: `off by up to ${(worst[index] ?? Number.NaN).toFixed(0)} of 100`,
      expected: `at most ${EPSILON}`,
    });
  }

  await ctx.time.settle();
  ctx.expect(
    strokes.every((stroke) => Math.abs(pxNumber(ctx.computed(stroke, 'stroke-dashoffset'))) <= EPSILON),
    {
      message: 'At the end, all three strokes stay drawn',
      hint: 'Keep the fill mode `both` in the animation.',
    },
  );
  const names = new Set(
    animations.map((animation) => (animation instanceof CSSAnimation ? animation.animationName : 'none')),
  );
  ctx.expect(names.size === 1 && !names.has('none'), {
    message: 'All three strokes use the same `@keyframes`',
    hint: 'Only the delay differs. Leave `animation: draw …` on `.stroke`.',
    actual: [...names].join(', '),
    expected: 'draw',
  });
}
