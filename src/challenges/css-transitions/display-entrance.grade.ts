import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;
const MID_OPACITY_MIN = 0.05;
const MID_OPACITY_MAX = 0.95;

/**
 * Grades `css-transitions/display-entrance`: revealing the toast from `display: none` should fade and
 * rise it in over 400ms via `@starting-style` + `transition-behavior: allow-discrete`. The starter
 * declares an `opacity` transition that never runs, because a `display: none` element has no
 * rendered "before" frame to transition from without `@starting-style`.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const show = ctx.query('.show');
  const toast = ctx.query('.toast');
  if (show === null || toast === null) {
    throw new Error(
      'the grader needs the `.show` button and `.toast` element from the starter markup — keep the class names',
    );
  }

  ctx.expect(ctx.computed(toast, 'display') === 'none', {
    message: 'Before showing, the toast is `display: none`',
    hint: 'Keep the resting `.toast` rule at `display: none`.',
    actual: ctx.computed(toast, 'display'),
    expected: 'none',
  });

  await ctx.click(show);

  const transitionBehavior = ctx.computed(toast, 'transition-behavior');
  ctx.expect(transitionBehavior.includes('allow-discrete'), {
    message: '`display` participates in the transition — `transition-behavior` includes `allow-discrete`',
    hint: 'Add `display 400ms allow-discrete` to the `transition` list (or a separate `transition-behavior: allow-discrete;`).',
    actual: transitionBehavior,
    expected: 'a value containing "allow-discrete"',
  });

  const opacityTransition = cssTransitionOn(ctx.animations(toast), ['opacity']);
  ctx.expect(opacityTransition !== null, {
    message: 'Showing the toast starts a real, running transition on `opacity`',
    hint: 'A `display: none` element has no rendered frame to transition from — supply one with `@starting-style { .toast.visible { opacity: 0; … } }`.',
    actual: ctx.animations(toast).length === 0 ? 'no animations on .toast' : 'animations on other properties only',
    expected: 'a CSS transition on opacity',
  });

  await ctx.time.seek(200);
  const midOpacity = pxNumber(ctx.computed(toast, 'opacity'));
  ctx.expect(midOpacity > MID_OPACITY_MIN && midOpacity < MID_OPACITY_MAX, {
    message: 'Half-way through, the toast is partially faded in',
    hint: 'Without `@starting-style`, the toast jumps straight to fully opaque instead of animating through this range.',
    actual: `${midOpacity} at 200ms`,
    expected: `strictly between ${MID_OPACITY_MIN} and ${MID_OPACITY_MAX}`,
  });

  await ctx.time.settle();
  ctx.expectClose(pxNumber(ctx.computed(toast, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'The toast settles fully opaque',
    hint: '`.toast.visible` should end at `opacity: 1`.',
  });
  ctx.expectClose(ctx.matrix(toast).f, 0, POSITION_EPSILON_PX, {
    message: 'The toast settles at its resting position',
    hint: '`.toast.visible` should end at `transform: translateY(0)`.',
  });
}
