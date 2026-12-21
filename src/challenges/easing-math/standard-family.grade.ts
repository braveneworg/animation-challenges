import type { GradeContext } from '@/sandbox/grade-context';
import { numericFunction } from '@/sandbox/grader-utils';

const EPSILON = 1e-9;
const SAMPLES = [0.1, 0.25, 0.5, 0.75, 0.9] as const;

/** "Out" is "in" turned round, and "in-out" is both at half size, so one power describes a whole row. */
const easeIn = (power: number, t: number): number => t ** power;
const easeOut = (power: number, t: number): number => 1 - easeIn(power, 1 - t);
const easeInOut = (power: number, t: number): number =>
  t < 0.5 ? easeIn(power, 2 * t) / 2 : (1 + easeOut(power, 2 * t - 1)) / 2;

const FAMILY = [
  { name: 'easeInQuad', reference: (t: number) => easeIn(2, t), formula: 't ** 2' },
  { name: 'easeOutQuad', reference: (t: number) => easeOut(2, t), formula: '1 - (1 - t) ** 2' },
  {
    name: 'easeInOutQuad',
    reference: (t: number) => easeInOut(2, t),
    formula: 't < 0.5 ? 2 * t ** 2 : 1 - 2 * (1 - t) ** 2',
  },
  { name: 'easeInCubic', reference: (t: number) => easeIn(3, t), formula: 't ** 3' },
  { name: 'easeOutCubic', reference: (t: number) => easeOut(3, t), formula: '1 - (1 - t) ** 3' },
  {
    name: 'easeInOutCubic',
    reference: (t: number) => easeInOut(3, t),
    formula: 't < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3',
  },
] as const;

/** Grades `easing-math/standard-family`: every function at five points along the way, and at both ends. */
export async function grade(ctx: GradeContext): Promise<void> {
  for (const { name, reference, formula } of FAMILY) {
    const ease = numericFunction(ctx.moduleExports[name]);
    ctx.expect(ease !== null, {
      message: `\`${name}\` is exported as a function from index.ts`,
      hint: `Keep the starter export: \`export const ${name} = (t: number): number => …\`.`,
    });
    if (ease === null) continue;

    const wrongAt = SAMPLES.find((t) => !(Math.abs(ease(t) - reference(t)) <= EPSILON));
    ctx.expect(wrongAt === undefined, {
      message: `\`${name}\` follows its curve all the way`,
      hint: `The formula is \`${formula}\`.`,
      actual: wrongAt === undefined ? undefined : `${name}(${wrongAt}) is ${ease(wrongAt)}`,
      expected: wrongAt === undefined ? undefined : reference(wrongAt),
    });
    ctx.expect(Math.abs(ease(0)) <= EPSILON && Math.abs(ease(1) - 1) <= EPSILON, {
      message: `\`${name}\` starts at 0 and ends at 1`,
      hint: 'An easing changes the way from 0 to 1, never the two ends.',
      actual: `${ease(0)} and ${ease(1)}`,
      expected: '0 and 1',
    });
  }
}
