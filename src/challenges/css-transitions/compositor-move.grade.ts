import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 1;
const SCALE_EPSILON = 0.02;
const MID_FLIGHT_MIN_PX = 20;
const MID_FLIGHT_MAX_PX = 180;

function durationOf(ctx: GradeContext, animation: Animation | null): number | null {
  if (animation === null) return null;
  const { duration } = ctx.timingOf(animation);
  return typeof duration === 'number' ? duration : null;
}

/**
 * Grades `css-transitions/compositor-move`: hovering the box should move it 200px and grow it 1.25x
 * horizontally, driven entirely by `transform` — never `left` or `width`, which the starter animates
 * directly (both trigger layout on every frame).
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const box = ctx.query('.box');
  if (box === null) {
    throw new Error('the grader needs the `.box` element from the starter markup — keep the class name');
  }

  const restingLeft = ctx.computed(box, 'left');
  const restingEdge = box.getBoundingClientRect().left;

  await ctx.hover(box);

  const transitions = ctx.animations(box);
  const transformTransition = cssTransitionOn(transitions, ['transform']);
  ctx.expect(transformTransition !== null, {
    message: 'Hovering starts a real transition on `transform`',
    hint: 'Declare `transition: transform 300ms …` on the resting `.box` rule, and change only `transform` inside `.box:hover`.',
    actual:
      transitions
        .map((animation) =>
          animation instanceof CSSTransition ? animation.transitionProperty : 'non-transition animation',
        )
        .join(', ') || 'no animations at all',
    expected: 'a CSS transition on `transform`',
  });

  const duration = durationOf(ctx, transformTransition);
  ctx.expect(duration === 300, {
    message: 'The transition runs over exactly 300ms',
    hint: 'Give the transform transition a duration of 300ms: `transition: transform 300ms ease-out;`.',
    actual: duration === null ? 'no transform transition' : `${duration}ms`,
    expected: '300ms',
  });

  await ctx.time.seek(150);
  const midE = ctx.matrix(box).e;
  ctx.expect(midE > MID_FLIGHT_MIN_PX && midE < MID_FLIGHT_MAX_PX, {
    message: 'Half-way through, the box has visibly started moving right',
    hint: 'A transition animates BETWEEN states; if the box teleports, `transition` is missing from the resting rule.',
    actual: `translateX(${midE}px) at 150ms`,
    expected: `strictly between ${MID_FLIGHT_MIN_PX}px and ${MID_FLIGHT_MAX_PX}px`,
  });

  ctx.expect(ctx.computed(box, 'left') === restingLeft, {
    message: 'Computed `left` never changes — the move comes from `transform` alone',
    hint: 'Remove `left` from both the resting and hover rules; drive the move with `transform: translateX(200px)`.',
    actual: `left: ${ctx.computed(box, 'left')} (was ${restingLeft} before hover)`,
    expected: `left: ${restingLeft}, unchanged`,
  });

  ctx.expect(pxNumber(ctx.computed(box, 'width')) === 160, {
    message: 'Computed `width` never changes — the growth comes from `transform: scaleX()` alone',
    hint: 'Remove `width` from the `:hover` rule; drive the growth with `transform: scaleX(1.25)`.',
    actual: ctx.computed(box, 'width'),
    expected: '160px',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(box).e, 200, POSITION_EPSILON_PX, {
    message: 'The hover state ends 200px to the right',
    hint: 'Use `transform: translateX(200px) …` in `.box:hover`.',
  });
  ctx.expectClose(ctx.matrix(box).a, 1.25, SCALE_EPSILON, {
    message: 'The hover state ends 1.25x wider',
    hint: 'Use `transform: … scaleX(1.25)` in `.box:hover`.',
  });
  ctx.expectClose(ctx.matrix(box).d, 1, SCALE_EPSILON, {
    message: 'The box does not grow taller',
    hint: 'Use `scaleX(1.25)`, not `scale(1.25)`.',
  });
  ctx.expectClose(box.getBoundingClientRect().left - restingEdge, 200, POSITION_EPSILON_PX, {
    message: "The box's left edge travels exactly 200px",
    hint: 'A scale grows from the centre by default, which pulls the left edge back. Set `transform-origin: left`.',
  });
}
