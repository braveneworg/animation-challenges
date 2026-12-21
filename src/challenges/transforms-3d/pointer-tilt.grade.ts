import type { GradeContext } from '@/sandbox/grade-context';

const COMPONENT_EPSILON = 0.02;
const WRONG_ORDER_EPSILON = 0.01;
const PERSPECTIVE_EPSILON = 0.0001;
const CARD_CENTRE = { x: 100, y: 60 };
const NEAR_CORNER = { x: 180, y: 108 };
const ROTATE_X_DEG = -8;
const ROTATE_Y_DEG = 8;
const MATRIX_COMPONENT_KEYS = ['m11', 'm12', 'm13', 'm21', 'm22', 'm23', 'm31', 'm32', 'm33'] as const;

/**
 * Grades `transforms-3d/pointer-tilt`. The drag starts at the card's centre, where the tilt is zero,
 * and moves to the corner: that delivers a `pointermove` to solutions that bind nothing else, and
 * leaves the card untilted when a handler measures it. The pointer parks near the card's
 * bottom-right corner (200×120px card, point (180, 108)): expected rotateX(-8deg)
 * rotateY(8deg), X composed before Y. Both reference matrices are built with `new DOMMatrix(string)`
 * — the same parser `ctx.matrix` uses — so no trig component is hand-derived here; matrices are
 * compared purely by component, never as transform strings.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.tilt-card');
  if (card === null) {
    throw new Error('the grader needs the `.tilt-card` element from the starter markup — keep the class name');
  }

  await ctx.pointerDrag(card, [CARD_CENTRE, NEAR_CORNER]);

  const actual = ctx.matrix(card);
  const correctOrder = new DOMMatrix(`perspective(600px) rotateX(${ROTATE_X_DEG}deg) rotateY(${ROTATE_Y_DEG}deg)`);
  const wrongOrder = new DOMMatrix(`perspective(600px) rotateY(${ROTATE_Y_DEG}deg) rotateX(${ROTATE_X_DEG}deg)`);

  for (const key of MATRIX_COMPONENT_KEYS) {
    ctx.expectClose(actual[key], correctOrder[key], COMPONENT_EPSILON, {
      message: `Matrix component ${key} matches perspective(600px) rotateX(${ROTATE_X_DEG}deg) rotateY(${ROTATE_Y_DEG}deg)`,
      hint: 'Track both axes — vertical pointer position drives `rotateX`, horizontal drives `rotateY` — and write X before Y in the transform.',
    });
  }

  ctx.expectClose(actual.m34, correctOrder.m34, PERSPECTIVE_EPSILON, {
    message: 'The card has its own 600px perspective',
    hint: 'Start the transform with `perspective(600px)`. Without it the rotations are drawn flat.',
  });

  ctx.expect(Math.abs(actual.m12 - wrongOrder.m12) > WRONG_ORDER_EPSILON, {
    message: 'The matrix order matters: rotateX-then-rotateY is measurably different from rotateY-then-rotateX',
    hint: 'Matrix multiplication is not commutative — write `transform: perspective(600px) rotateX(ax) rotateY(ay)`, X before Y, not the other way round.',
    actual: `m12 ${actual.m12.toFixed(4)} (wrong-order reference ${wrongOrder.m12.toFixed(4)})`,
    expected: `farther than ${WRONG_ORDER_EPSILON} from ${wrongOrder.m12.toFixed(4)}`,
  });
}
