import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const SCALE_EPSILON = 0.02;
const OPACITY_EPSILON = 0.05;

/**
 * Grades `css-keyframes/pulse-loop`: a `@keyframes pulse` heartbeat, 1200ms, `ease-in-out`, looping
 * forever, peaking at `scale(1.25)` / 0.6 opacity at the cycle midpoint. Never settled — the
 * animation is infinite (`tailwind-custom/theme-pulse`'s infinite-animation pattern).
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const dot = ctx.query('.dot');
  if (dot === null) {
    throw new Error('the grader needs the `.dot` element from the starter markup — keep the class name');
  }

  ctx.expect(ctx.hasKeyframesRule('pulse'), {
    message: 'A `@keyframes` rule named `pulse` exists',
    hint: 'Declare `@keyframes pulse { from { … } 50% { … } to { … } }` in styles.css.',
  });

  const animation =
    ctx.animations(dot).find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'pulse') ??
    null;
  ctx.expect(animation !== null, {
    message: 'The dot is playing the `pulse` animation',
    hint: 'Bind the keyframes with the shorthand: `animation: pulse 1200ms ease-in-out infinite;` on `.dot`.',
    actual: ctx.animations(dot).length === 0 ? 'no animations on .dot' : 'animations with other names only',
    expected: 'a CSS animation named `pulse`',
  });
  if (animation === null) return;

  const timing = ctx.timingOf(animation);
  ctx.expect(timing.duration === 1200, {
    message: 'One pulse cycle lasts 1200ms',
    hint: 'Set the duration in the shorthand: `animation: pulse 1200ms …`.',
    actual: timing.duration,
    expected: 1200,
  });
  ctx.expect(timing.iterations === Infinity, {
    message: 'The pulse repeats forever',
    hint: 'End the shorthand with `infinite`.',
    actual: timing.iterations,
    expected: 'Infinity',
  });
  ctx.expect(ctx.computed(dot, 'animation-timing-function') === 'ease-in-out', {
    message: 'The pulse eases in and out',
    hint: 'Put `ease-in-out` in the shorthand between the duration and `infinite`.',
    actual: ctx.computed(dot, 'animation-timing-function'),
    expected: 'ease-in-out',
  });

  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(dot).a, 1, SCALE_EPSILON, {
    message: 'At the start of the cycle the dot is at normal size',
    hint: 'The `from` (0%) keyframe is `transform: scale(1)`.',
  });
  ctx.expectClose(pxNumber(ctx.computed(dot, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'At the start of the cycle the dot is fully opaque',
    hint: 'The `from` (0%) keyframe is `opacity: 1`.',
  });

  await ctx.time.seek(600);
  ctx.expectClose(ctx.matrix(dot).a, 1.25, SCALE_EPSILON, {
    message: 'At the cycle midpoint the dot reaches scale(1.25)',
    hint: 'The 50% keyframe is `transform: scale(1.25)`.',
  });
  ctx.expectClose(pxNumber(ctx.computed(dot, 'opacity')), 0.6, OPACITY_EPSILON, {
    message: 'At the cycle midpoint the dot fades to 0.6 opacity',
    hint: 'Put `opacity: 0.6` in the 50% keyframe alongside the scale.',
  });

  // 1200ms exactly is already the next cycle's `from` frame, so stop just short of it.
  await ctx.time.seek(1199);
  ctx.expectClose(ctx.matrix(dot).a, 1, SCALE_EPSILON, {
    message: 'At the end of the cycle the dot is back to normal size',
    hint: 'The `to` (100%) keyframe is `transform: scale(1)`, matching the `from` frame so the loop has no seam.',
  });
  ctx.expectClose(pxNumber(ctx.computed(dot, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'At the end of the cycle the dot is fully opaque again',
    hint: 'The `to` (100%) keyframe is `opacity: 1`.',
  });
}
