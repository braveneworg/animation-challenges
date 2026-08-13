import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

function durationOf(ctx: GradeContext, transition: Animation | null): number | null {
  if (transition === null) return null;
  const { duration } = ctx.timingOf(transition);
  return typeof duration === 'number' ? duration : null;
}

/**
 * Grades `easing-timing/asymmetric-ease`, following `easing-timing/overshoot-bezier`'s pattern of
 * locating the running `CSSTransition` with `cssTransitionOn` and reading its computed
 * `transition-timing-function` rather than the authored value. A full round trip (hover, settle,
 * unhover) proves the two directions are independently timed: entering runs 250ms with a
 * fast-then-settle curve, leaving runs 450ms with a slow-then-accelerate curve.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const rail = ctx.query('.rail');
  const menu = ctx.query('.menu');
  if (rail === null || menu === null) {
    throw new Error('the grader needs the `.rail` and `.menu` elements from the starter markup — keep the class names');
  }

  await ctx.hover(rail);

  const entering = cssTransitionOn(ctx.animations(menu), ['transform']);
  ctx.expect(entering !== null, {
    message: 'Hovering starts a transition on the menu',
    hint: 'The hover rule needs its own `transition: transform 250ms cubic-bezier(0.16, 1, 0.3, 1);`.',
    actual: ctx.animations(menu).length === 0 ? 'no animations after hover' : 'animations on other properties only',
    expected: 'a CSS transition on transform',
  });

  const enterDuration = durationOf(ctx, entering);
  ctx.expect(enterDuration === 250, {
    message: 'Entering runs over exactly 250ms — the fast, settle-in direction',
    hint: 'Declare `transition: transform 250ms cubic-bezier(0.16, 1, 0.3, 1);` on `.rail:hover .menu`.',
    actual: enterDuration === null ? 'no entering transition' : `${enterDuration}ms`,
    expected: '250ms',
  });

  const enterEasing = ctx.computed(menu, 'transition-timing-function');
  ctx.expect(enterEasing === 'cubic-bezier(0.16, 1, 0.3, 1)', {
    message: 'Entering uses the fast-then-settle curve',
    hint: 'The hover rule’s easing is `cubic-bezier(0.16, 1, 0.3, 1)` — front-loaded velocity, soft landing.',
    actual: enterEasing,
    expected: 'cubic-bezier(0.16, 1, 0.3, 1)',
  });

  await ctx.time.settle();
  await ctx.unhover(rail);

  const leaving = cssTransitionOn(ctx.animations(menu), ['transform']);
  ctx.expect(leaving !== null, {
    message: 'Leaving hover starts a NEW transition',
    hint: 'The resting `.menu` rule needs its own `transition: transform 450ms cubic-bezier(0.7, 0, 0.84, 0);` so the browser has something to retarget into.',
    actual: leaving === null ? 'no transition after unhover' : 'found',
    expected: 'a CSS transition on transform',
  });

  const leaveDuration = durationOf(ctx, leaving);
  ctx.expect(leaveDuration === 450, {
    message: 'Leaving runs over exactly 450ms — the slow, exit direction',
    hint: 'Declare `transition: transform 450ms cubic-bezier(0.7, 0, 0.84, 0);` on the resting `.menu` rule.',
    actual: leaveDuration === null ? 'no leaving transition' : `${leaveDuration}ms`,
    expected: '450ms',
  });

  const leaveEasing = ctx.computed(menu, 'transition-timing-function');
  ctx.expect(leaveEasing === 'cubic-bezier(0.7, 0, 0.84, 0)', {
    message: 'Leaving uses the slow-then-accelerate curve',
    hint: 'The resting rule’s easing is `cubic-bezier(0.7, 0, 0.84, 0)` — a lingering start, fast exit.',
    actual: leaveEasing,
    expected: 'cubic-bezier(0.7, 0, 0.84, 0)',
  });
}
