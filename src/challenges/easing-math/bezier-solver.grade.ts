import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction, numericFunction } from '@/sandbox/grader-utils';

const EPSILON = 1e-4;
/**
 * In the middle of `(1, 0, 0, 1)` the curve is vertical, so a tiny error in `x` is a large one in the
 * result. Good solvers differ by up to about 0.01 there.
 */
const MIDDLE_EPSILON = 0.02;
const TIMES = [0.1, 0.25, 0.4, 0.47, 0.6, 0.7, 0.85, 0.97] as const;

const curve = (first: number, second: number, t: number): number =>
  3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t ** 2 * second + t ** 3;

/** The slow and certain way: 60 halvings leave an interval smaller than a double can resolve. */
function reference([x1, y1, x2, y2]: readonly [number, number, number, number], time: number): number {
  let low = 0;
  let high = 1;
  for (let round = 0; round < 60; round += 1) {
    const middle = (low + high) / 2;
    if (curve(x1, x2, middle) < time) low = middle;
    else high = middle;
  }
  return curve(y1, y2, (low + high) / 2);
}

const CURVES = [
  {
    points: [0.42, 0, 0.58, 1],
    name: '`ease-in-out`',
    hint: 'Find the `t` where `x(t)` equals the time, and return `y(t)`. Passing time straight in is right only in the middle.',
  },
  {
    points: [0.25, 0.1, 0.25, 1],
    name: '`ease`',
    hint: 'Use `x1` and `x2` to solve for `t`, and `y1` and `y2` for the result.',
  },
  {
    points: [0.25, 0.25, 0.75, 0.75],
    name: 'a straight line',
    hint: 'With both control points on the diagonal, the output equals the input.',
  },
  {
    points: [1, 0, 0, 1],
    name: 'the very steep `(1, 0, 0, 1)`',
    hint: 'The slope of `x` is almost 0 in the middle, so Newton’s guess lands far outside and needs many rounds to return. Fall back to halving the interval.',
  },
  {
    points: [0, 1, 1, 0],
    name: '`(0, 1, 1, 0)`, which is steep at both ends',
    hint: 'The slope of `x` is 0 at both ends. Fall back to halving the interval when Newton’s guess leaves it.',
  },
  {
    points: [0.34, 1.56, 0.64, 1],
    name: 'an overshooting curve',
    hint: 'Do not clamp the result. Only `x` has to stay between 0 and 1.',
  },
] as const;

/** Grades `easing-math/bezier-solver` against a solver of its own, at eight points on six curves. */
export async function grade(ctx: GradeContext): Promise<void> {
  const cubicBezier = callableFunction(ctx.moduleExports['cubicBezier']);
  ctx.expect(cubicBezier !== null, {
    message: '`cubicBezier` is exported as a function from index.ts',
    hint: 'Keep the starter export: `export function cubicBezier(x1, y1, x2, y2)`, returning `(time) => number`.',
  });
  if (cubicBezier === null) return;

  for (const { points, name, hint } of CURVES) {
    const ease = numericFunction(cubicBezier(...points));
    ctx.expect(ease !== null, {
      message: `\`cubicBezier(${points.join(', ')})\` returns a function`,
      hint: 'Return `(time) => …` from `cubicBezier`.',
    });
    if (ease === null) return;

    const wrongAt = TIMES.find((time) => !(Math.abs(ease(time) - reference(points, time)) <= EPSILON));
    ctx.expect(wrongAt === undefined, {
      message: `It matches ${name} all the way`,
      hint,
      actual: wrongAt === undefined ? undefined : `${ease(wrongAt).toFixed(4)} at ${wrongAt}`,
      expected: wrongAt === undefined ? undefined : reference(points, wrongAt).toFixed(4),
    });
    ctx.expectClose(ease(0.5), reference(points, 0.5), MIDDLE_EPSILON, {
      message: `For ${name}, the middle has a sensible value too`,
      hint: 'Where the slope of `x` is 0, Newton’s guess is `Infinity` or `NaN`. Check each guess before you use it.',
    });
    ctx.expect(ease(0) === 0 && ease(1) === 1, {
      message: `For ${name}, the ends are exactly 0 and 1`,
      hint: 'Return early for a time of 0 or 1. An approximation is not good enough there.',
      actual: `${ease(0)} and ${ease(1)}`,
      expected: '0 and 1',
    });
  }
}
