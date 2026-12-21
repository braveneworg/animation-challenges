import type { GradeContext } from '@/sandbox/grade-context';
import { numericFunction } from '@/sandbox/grader-utils';

const EPSILON = 1e-9;

/**
 * Grades `easing-math/damp`. The value alone would allow a lucky approximation, so the grader also
 * checks the property that matters: how the time is sliced makes no difference.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const damp = numericFunction(ctx.moduleExports['damp']);
  ctx.expect(damp !== null, {
    message: '`damp` is exported as a function from index.ts',
    hint: 'Keep the starter export: `export function damp(a: number, b: number, lambda: number, dt: number): number`.',
  });
  if (damp === null) return;

  const FORMULA_HINT = 'Shrink the distance that is left: `b + (a - b) * Math.exp(-lambda * dt)`.';
  ctx.expectClose(damp(0, 100, 4, 0.25), 100 * (1 - Math.exp(-1)), EPSILON, {
    message: '`damp(0, 100, 4, 0.25)` is about 63.21',
    hint: FORMULA_HINT,
  });
  ctx.expectClose(damp(80, -20, 2, 0.5), -20 + 100 * Math.exp(-1), EPSILON, {
    message: '`damp(80, -20, 2, 0.5)`, on the way down, is about 16.79',
    hint: 'Use `a - b` as the distance, with its sign. No special case is needed for either direction.',
  });
  ctx.expectClose(damp(damp(0, 100, 3, 0.1), 100, 3, 0.1), damp(0, 100, 3, 0.2), EPSILON, {
    message: 'Two steps of 0.1 seconds end in the same place as one step of 0.2',
    hint: 'A straight line cannot do this. An exponential can, because its factors multiply.',
  });
  const [oneLong, manyShort] = [
    damp(0, 100, 5, 1),
    Array.from({ length: 120 }).reduce<number>((x) => damp(x, 100, 5, 1 / 120), 0),
  ];
  ctx.expectClose(manyShort, oneLong, EPSILON * 100, {
    message: 'So do 120 short frames and a single one of a whole second',
    hint: FORMULA_HINT,
  });
  ctx.expectClose(damp(30, 100, 4, 0), 30, EPSILON, {
    message: 'When no time has passed, nothing changes',
    hint: '`Math.exp(0)` is 1, so the whole distance is left. Make sure the result starts from `a` in that case.',
  });
  const late = damp(0, 100, 5, 10);
  ctx.expect(late <= 100 && late > 99.999, {
    message: 'After a very long step, the value has arrived and not gone past',
    hint: FORMULA_HINT,
    actual: late,
    expected: 'just about 100, and not more',
  });
}
