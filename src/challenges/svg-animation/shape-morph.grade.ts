import type { GradeContext } from '@/sandbox/grade-context';

const ROUND_MS = 1200;
const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
const EPSILON = 0.2;

/** Points of the drawing that tell the two shapes apart, for all four sides. The star passes between a side and a core. */
const TIPS = [
  [60, 6],
  [114, 60],
  [60, 114],
  [6, 60],
] as const;
const SIDES = [
  [77, 43],
  [77, 77],
  [43, 77],
  [43, 43],
] as const;
const CORES = [
  [70, 50],
  [70, 70],
  [50, 70],
  [50, 50],
] as const;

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

  const isFilled = ([x, y]: readonly [number, number]): boolean => shape.isPointInFill(new DOMPoint(x, y));
  const shapeAt = async (ms: number) => {
    const d = await ctx.styleAt(shape, 'd', ms);
    return {
      commands: d
        .replaceAll(NUMBER, '')
        .replaceAll(/[^a-z]/gi, '')
        .replace(/^path/, ''),
      numbers: (d.match(NUMBER) ?? []).map(Number),
      tips: TIPS.filter(isFilled).length,
      sides: SIDES.filter(isFilled).length,
      cores: CORES.filter(isFilled).length,
    };
  };

  const circle = await shapeAt(0);
  ctx.expect(circle.tips === 0 && circle.sides === 4 && circle.cores === 4, {
    message: 'At the start of a round, the shape is the circle',
    hint: 'Leave the `from` keyframe as it is.',
  });
  const star = await shapeAt(ROUND_MS);
  ctx.expect(star.tips === 4 && star.sides === 0 && star.cores === 4, {
    message: 'After 1200ms, the shape is the star: four points, with sides that curve in',
    hint: 'The points of the star stay at (60, 4), (116, 60), (60, 116) and (4, 60). Only the control points are new.',
    actual: `${star.tips} of 4 points, ${4 - star.sides} of 4 sides curved in, ${star.cores} of 4 parts of the middle`,
    expected: '4 of 4 each',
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
