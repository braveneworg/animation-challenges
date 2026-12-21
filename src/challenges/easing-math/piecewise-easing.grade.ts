import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction, numericFunction, type NumericFunction } from '@/sandbox/grader-utils';

const EPSILON = 1e-9;
const NEXT_TO_JOIN = 1e-6;
const easeInQuad = (t: number): number => t ** 2;
const easeOutQuad = (t: number): number => 1 - (1 - t) ** 2;

/** Grades `easing-math/piecewise-easing` with the brief's example and a three-part curve of uneven lengths. */
export async function grade(ctx: GradeContext): Promise<void> {
  const piecewise = callableFunction(ctx.moduleExports['piecewise']);
  const build = (segments: readonly { until: number; ease: (t: number) => number }[]): NumericFunction | null =>
    numericFunction(piecewise?.(segments));
  const two = build([
    { until: 0.4, ease: easeOutQuad },
    { until: 1, ease: easeInQuad },
  ]);
  ctx.expect(two !== null, {
    message: '`piecewise` is exported, and returns an easing function',
    hint: 'Keep the starter export: `export function piecewise(segments: Segment[]): Easing`, returning `(t) => …`.',
  });
  if (two === null) return;

  const LOCAL_HINT = 'Give the easing its local progress, `(t - start) / (end - start)`, not `t` itself.';
  const SCALE_HINT = 'Scale the result to the segment: `start + (end - start) * segment.ease(local)`.';
  ctx.expectClose(two(0.2), 0.3, EPSILON, {
    message: 'Half-way through the first segment, at 0.2, the example gives 0.3',
    hint: SCALE_HINT,
  });
  ctx.expectClose(two(0.7), 0.55, EPSILON, {
    message: 'Half-way through the second segment, at 0.7, the example gives 0.55',
    hint: LOCAL_HINT,
  });
  ctx.expectClose(two(0.4), 0.4, EPSILON, {
    message: 'Where the segments meet, at 0.4, the example gives 0.4',
    hint: SCALE_HINT,
  });
  const jump = Math.abs(two(0.4 + NEXT_TO_JOIN) - two(0.4 - NEXT_TO_JOIN));
  ctx.expect(jump < 1e-4, {
    message: 'There is no jump between the segments',
    hint: 'A segment starts where the one before it ended: `segments[index - 1]?.until ?? 0`.',
    actual: `a jump of ${jump.toFixed(3)}`,
    expected: 'less than 0.0001',
  });
  ctx.expect(Math.abs(two(0)) <= EPSILON && Math.abs(two(1) - 1) <= EPSILON, {
    message: 'The result starts at 0 and ends at 1',
    hint: SCALE_HINT,
    actual: `${two(0)} and ${two(1)}`,
    expected: '0 and 1',
  });

  const three = build([
    { until: 0.2, ease: easeInQuad },
    { until: 0.5, ease: (t) => t },
    { until: 1, ease: easeOutQuad },
  ]);
  const readings = [0.1, 0.35, 0.75].map((t) => three?.(t) ?? Number.NaN);
  const expected = [0.05, 0.35, 0.875];
  ctx.expect(
    readings.every((value, index) => Math.abs(value - (expected[index] ?? 0)) <= EPSILON),
    {
      message: 'Three segments of different lengths work too',
      hint: 'Find the segment with `segments.findIndex(({ until }) => t <= until)`, so that the number of segments does not matter.',
      actual: readings.join(', '),
      expected: expected.join(', '),
    },
  );
  const single = build([{ until: 1, ease: easeInQuad }]);
  ctx.expectClose(single?.(0.5) ?? Number.NaN, 0.25, EPSILON, {
    message: 'A single segment is the same as its easing',
    hint: 'The first segment starts at 0, because there is none before it.',
  });
}
