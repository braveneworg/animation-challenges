import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const ROTATION_EPSILON = 0.02;

/**
 * Grades `transforms-3d/fold-out`. The rotation itself (rotateX(-90deg) → rotateX(0)) is correct in
 * both the starter and the solution — the whole lesson is `transform-origin`, so this grader checks
 * that as a computed property first, isolating exactly the property the starter gets wrong. Rotation
 * is still read through `ctx.matrix`'s `m22` component (cos θ for rotateX), never a transform string.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const flap = ctx.query('.flap');
  const unfold = ctx.query('.unfold');
  if (flap === null || unfold === null) {
    throw new Error('the grader needs `.flap` and `.unfold` from the starter markup — keep the class names');
  }

  ctx.expect(ctx.computed(flap, 'transform-origin') === '80px 0px', {
    message: 'The flap hinges from its TOP edge, not its center',
    hint: 'Give `.flap` a `transform-origin: top;` — for a 160px-wide flap that computes to `80px 0px`.',
    actual: ctx.computed(flap, 'transform-origin'),
    expected: '80px 0px',
  });

  ctx.expectClose(ctx.matrix(flap).m22, 0, ROTATION_EPSILON, {
    message: 'Before unfolding, the flap is folded flat (rotateX(-90deg))',
    hint: 'Keep the starter’s `transform: rotateX(-90deg);` on `.flap`.',
  });

  await ctx.click(unfold);

  const transition = cssTransitionOn(ctx.animations(flap), ['transform']);
  ctx.expect(transition !== null, {
    message: 'Clicking "Unfold" starts a transition on `transform`',
    hint: 'Give `.flap` a `transition: transform 500ms ease-out;`, and let `.flap.open` set `transform: rotateX(0deg);`.',
    actual:
      ctx.animations(flap).length === 0 ? 'no animations after clicking unfold' : 'animations on other properties only',
    expected: 'a CSS transition on transform',
  });

  const duration = transition === null ? null : ctx.timingOf(transition).duration;
  const durationMs = typeof duration === 'number' ? duration : null;
  ctx.expect(durationMs === 500, {
    message: 'The unfold takes exactly 500ms',
    hint: 'Give the transition a duration of 500ms.',
    actual: durationMs === null ? 'no transition' : `${durationMs}ms`,
    expected: '500ms',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(flap).m22, 1, ROTATION_EPSILON, {
    message: 'The flap ends fully open (rotateX(0deg))',
    hint: '`.flap.open` should set `transform: rotateX(0deg);`.',
  });
}
