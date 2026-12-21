import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction } from '@/sandbox/grader-utils';

const EPSILON = 1e-9;
const NO_CLAMP = { clamp: false };
const CLAMP_HINT =
  'Clamp the progress with `Math.min(Math.max(progress, 0), 1)`, before you scale it to the output range.';
const CASES = [
  { args: [5, 0, 10, 0, 100], expected: 50, message: 'the middle of one range is the middle of the other' },
  { args: [300, 200, 600, 40, 0], expected: 30, message: 'ranges do not have to start at 0' },
  { args: [2, 0, 10, 100, 0], expected: 80, message: 'the output range can run backwards' },
  { args: [2, 10, 0, 0, 100], expected: 80, message: 'the input range can run backwards' },
  { args: [15, 0, 10, 0, 100], expected: 100, message: 'a value above the range gives the end' },
  { args: [-5, 0, 10, 0, 100], expected: 0, message: 'a value below the range gives the start' },
  { args: [15, 0, 10, 100, 0], expected: 0, message: 'clamping also works when the output runs backwards' },
  { args: [15, 10, 0, 0, 100], expected: 0, message: 'clamping also works when the input runs backwards' },
  { args: [15, 0, 10, 0, 100, { clamp: true }], expected: 100, message: 'clamping can be asked for' },
  { args: [15, 0, 10, 0, 100, {}], expected: 100, message: 'clamping is on when the options do not mention it' },
] as const;
const UNCLAMPED_CASES = [
  { args: [15, 0, 10, 0, 100, NO_CLAMP], expected: 150, message: 'without clamping, the result goes past the end' },
  { args: [-5, 0, 10, 0, 100, NO_CLAMP], expected: -50, message: 'without clamping, the result goes past the start' },
] as const;
const EMPTY_CASES = [
  { args: [3, 5, 5, 20, 40], expected: 20, message: 'an empty input range gives `outMin`' },
  { args: [5, 5, 5, 20, 40, NO_CLAMP], expected: 20, message: 'an empty input range gives `outMin`, also unclamped' },
] as const;

/** Grades `easing-math/remap-clamp` with a table of calls. */
export async function grade(ctx: GradeContext): Promise<void> {
  const remap = callableFunction(ctx.moduleExports['remap']);
  ctx.expect(remap !== null, {
    message: '`remap` is exported as a function from index.ts',
    hint: 'Keep the starter export: `export function remap(value, inMin, inMax, outMin, outMax, options)`.',
  });
  if (remap === null) return;

  const check = (
    { args, expected, message }: { args: readonly unknown[]; expected: number; message: string },
    hint: string,
  ): void => {
    const actual = remap(...args);
    const call = `remap(${args.map((arg) => JSON.stringify(arg)).join(', ')})`;
    ctx.expect(typeof actual === 'number' && Math.abs(actual - expected) <= EPSILON, {
      message: `\`${call}\` is ${expected}: ${message}`,
      hint,
      actual: String(actual),
      expected,
    });
  };
  for (const testCase of CASES) check(testCase, CLAMP_HINT);
  for (const testCase of UNCLAMPED_CASES) check(testCase, 'Skip the clamp when `options.clamp` is `false`.');
  for (const testCase of EMPTY_CASES) check(testCase, 'Return early: `if (inMin === inMax) return outMin;`.');
}
