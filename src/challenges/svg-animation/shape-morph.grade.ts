import type { GradeContext } from '@/sandbox/grade-context';

const ROUND_MS = 1200;
const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
const EPSILON = 0.2;

const CIRCLE =
  'M 60 12 C 86.5 12, 108 33.5, 108 60 C 108 86.5, 86.5 108, 60 108 C 33.5 108, 12 86.5, 12 60 C 12 33.5, 33.5 12, 60 12 Z';
const STAR = 'M 60 4 Q 60 60, 116 60 Q 60 60, 60 116 Q 60 60, 4 60 Q 60 60, 60 4 Z';
const OUTLINE_EPSILON = 0.6;

const pointsAlong = (path: SVGPathElement, count: number): readonly DOMPoint[] => {
  const length = path.getTotalLength();
  return Array.from({ length: count }, (_, index) => path.getPointAtLength((length * index) / count));
};

/** How far the outline of `path` strays from that of the reference, at most, in units of the drawing. */
function outlineMiss(path: SVGPathElement, reference: string): number {
  const ideal = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  ideal.setAttribute('d', reference);
  const [idealPoints, points] = [pointsAlong(ideal, 600), pointsAlong(path, 600)];
  const strays = (from: readonly DOMPoint[], to: readonly DOMPoint[]): number =>
    Math.max(
      ...from
        .filter((_, index) => index % 10 === 0)
        .map(({ x, y }) => Math.min(...to.map((point) => Math.hypot(point.x - x, point.y - y)))),
    );
  return Math.max(strays(points, idealPoints), strays(idealPoints, points));
}

/**
 * Grades the measurable part of `svg-animation/shape-morph`: both shapes, and whether every number
 * between them is animated. Whether the morph looks good is for the rubric.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const shape = ctx.query('.shape');
  if (!(shape instanceof SVGPathElement)) throw new Error('the grader needs the `.shape` path — keep the class name');
  const [animation] = ctx.animations(shape);
  const { duration, iterations, direction } = animation === undefined ? {} : ctx.timingOf(animation);
  ctx.expect(duration === ROUND_MS && iterations === Infinity && direction === 'alternate', {
    message: 'The morph takes 1200ms, and goes back and forth without end',
    hint: 'Keep `animation: morph 1200ms ease-in-out infinite alternate`.',
    actual:
      animation === undefined
        ? 'no animation'
        : `${String(duration)}ms, ${String(iterations)} times, ${String(direction)}`,
    expected: '1200ms, Infinity times, alternate',
  });
  if (animation === undefined) return;

  const shapeAt = async (ms: number, reference?: string) => {
    const d = await ctx.styleAt(shape, 'd', ms);
    return {
      commands: d
        .replaceAll(NUMBER, '')
        .replaceAll(/[^a-z]/gi, '')
        .replace(/^path/, ''),
      numbers: (d.match(NUMBER) ?? []).map(Number),
      miss: reference === undefined ? 0 : outlineMiss(shape, reference),
    };
  };

  const circle = await shapeAt(0, CIRCLE);
  ctx.expect(circle.miss <= OUTLINE_EPSILON, {
    message: 'At the start of a round, the shape is the circle',
    hint: 'Leave the `from` keyframe as it is.',
    actual: `up to ${circle.miss.toFixed(1)} away from its outline`,
    expected: `at most ${OUTLINE_EPSILON}`,
  });
  const star = await shapeAt(ROUND_MS, STAR);
  ctx.expect(star.miss <= OUTLINE_EPSILON, {
    message: 'After 1200ms, the shape is the star: four points, with sides that curve in',
    hint: 'The points of the star stay at (60, 4), (116, 60), (60, 116) and (4, 60). Each new control point lies two thirds of the way to the old one.',
    actual: `up to ${star.miss.toFixed(1)} away from its outline`,
    expected: `at most ${OUTLINE_EPSILON}`,
  });
  ctx.expect(circle.commands === star.commands, {
    message: 'Both paths have the same commands in the same order',
    hint: 'Write every curve of the star with `C`. It needs two control points instead of one.',
    actual: star.commands,
    expected: circle.commands,
  });

  const middle = await shapeAt(ROUND_MS / 2);
  const isInMiddle =
    middle.numbers.length === circle.numbers.length &&
    middle.numbers.every(
      (value, index) =>
        Math.abs(value - ((circle.numbers[index] ?? Number.NaN) + (star.numbers[index] ?? Number.NaN)) / 2) <= EPSILON,
    );
  ctx.expect(isInMiddle, {
    message: 'Halfway through, every number is in the middle between the two shapes',
    hint: 'If the commands differ, the browser switches from one shape to the other instead.',
    actual: isInMiddle ? 'in the middle' : 'one of the two shapes, or something else',
    expected: 'in the middle',
  });

  // Halfway, the four outermost points are at 8 and 112. If the points are paired differently, they are not.
  const { x, y, width, height } = shape.getBBox();
  ctx.expect(
    [x - 8, y - 8, width - 104, height - 104].every((miss) => Math.abs(miss) <= 1),
    {
      message: 'Halfway through, all four points are on a straight way out: nothing twists',
      hint: 'Start the star at the top, at (60, 4), and go round clockwise, as the circle does.',
      actual: `a shape of ${width.toFixed(0)} by ${height.toFixed(0)}`,
      expected: 'a shape of 104 by 104',
    },
  );
}
