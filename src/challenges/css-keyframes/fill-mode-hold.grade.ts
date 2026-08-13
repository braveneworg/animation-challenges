import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;

/**
 * Grades `css-keyframes/fill-mode-hold`: the entrance runs 500ms, delayed 200ms, with
 * `animation-fill-mode: both` — the `from` frame is held during the delay, and the `to` frame is
 * held forever after. The starter has no fill mode, so the card flashes visible and then snaps back
 * to its (invisible) static styles once the animation ends.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.card');
  if (card === null) {
    throw new Error('the grader needs the `.card` element from the starter markup — keep the class name');
  }

  const animation =
    ctx
      .animations(card)
      .find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'entrance') ?? null;
  ctx.expect(animation !== null, {
    message: 'The card is playing the `entrance` animation',
    hint: 'Bind the keyframes with the shorthand: `animation: entrance 500ms ease-out 200ms both;` on `.card`.',
    actual: ctx.animations(card).length === 0 ? 'no animations on .card' : 'animations with other names only',
    expected: 'a CSS animation named `entrance`',
  });
  if (animation === null) return;

  const timing = ctx.timingOf(animation);
  ctx.expect(timing.duration === 500, {
    message: 'The entrance runs for 500ms',
    hint: 'Set the duration in the shorthand: `animation: entrance 500ms …`.',
    actual: timing.duration,
    expected: 500,
  });
  ctx.expect(timing.delay === 200, {
    message: 'The entrance is delayed by 200ms',
    hint: 'Set the delay in the shorthand: `animation: entrance 500ms ease-out 200ms …`.',
    actual: timing.delay,
    expected: 200,
  });
  const fill = timing.fill ?? 'none';
  ctx.expect(fill === 'both', {
    message: 'The fill mode is `both` — holding both the pre-entrance and the resting frame',
    hint: 'Add `animation-fill-mode: both` — or fold it into the shorthand: `animation: entrance 500ms ease-out 200ms both;`.',
    actual: fill,
    expected: 'both',
  });

  await ctx.time.seek(100);
  ctx.expectClose(pxNumber(ctx.computed(card, 'opacity')), 0, OPACITY_EPSILON, {
    message: 'During the delay, the card is invisible — the pre-entrance frame, held in place',
    hint: 'A `backwards`-capable fill mode (part of `both`) applies the `from` keyframe during the delay.',
  });
  ctx.expectClose(ctx.matrix(card).f, 24, POSITION_EPSILON_PX, {
    message: 'During the delay, the card is still offset down 24px',
    hint: 'The `from` keyframe is `transform: translateY(24px)`.',
  });

  await ctx.time.settle();
  ctx.expectClose(pxNumber(ctx.computed(card, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'After the animation, the card stays fully visible — the entrance holds instead of un-happening',
    hint: 'Without `forwards` (part of `both`), the card falls back to its static styles — invisible — the instant the animation ends.',
  });
  ctx.expectClose(ctx.matrix(card).f, 0, POSITION_EPSILON_PX, {
    message: 'After the animation, the card stays at rest',
    hint: 'The `to` keyframe is `transform: translateY(0)`, held in place by the fill mode.',
  });
}
