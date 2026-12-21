import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction, numberField } from '@/sandbox/grader-utils';

const EPSILON = 1e-6;
const TIMES = [0, 0.05, 0.1, 0.25, 0.5, 1.5] as const;

interface SpringOptions {
  from: number;
  to: number;
  stiffness: number;
  damping: number;
  mass: number;
}

/** Written as a phase shift instead of a cosine and a sine: the same curve by a different route. */
function reference(t: number, { from, to, stiffness, damping, mass }: SpringOptions): number {
  const decayRate = damping / (2 * mass);
  const swingRate = Math.sqrt(stiffness / mass - decayRate ** 2);
  const phase = Math.atan2(decayRate, swingRate);
  return to - (to - from) * ((Math.exp(-decayRate * t) * Math.cos(swingRate * t - phase)) / Math.cos(phase));
}

const SPRINGS: readonly { options: SpringOptions; name: string; hint: string }[] = [
  {
    options: { from: 0, to: 100, stiffness: 170, damping: 14, mass: 1 },
    name: 'a spring from 0 to 100',
    hint: 'Multiply the decay by `Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t)`.',
  },
  {
    options: { from: 60, to: -20, stiffness: 300, damping: 8, mass: 1 },
    name: 'a bouncier spring from 60 down to -20',
    hint: 'Use `to - (to - from) * …`, so that any two ends work.',
  },
  {
    options: { from: 0, to: 1, stiffness: 120, damping: 12, mass: 2.5 },
    name: 'a spring with a mass of 2.5',
    hint: 'Mass belongs in both numbers: `omega0 = Math.sqrt(stiffness / mass)` and `zeta = damping / (2 * Math.sqrt(stiffness * mass))`.',
  },
];

/** Grades `spring-physics/analytic-spring` against a reference at six moments of three springs. */
export async function grade(ctx: GradeContext): Promise<void> {
  const exported = callableFunction(ctx.moduleExports['springPosition']);
  ctx.expect(exported !== null, {
    message: '`springPosition` is exported as a function from index.ts',
    hint: 'Keep the starter export: `export function springPosition(t: number, options: SpringOptions): number`.',
  });
  if (exported === null) return;
  const positionAt = (t: number, options: SpringOptions): number =>
    numberField({ value: exported(t, options) }, 'value');

  for (const { options, name, hint } of SPRINGS) {
    const wrongAt = TIMES.find((t) => !(Math.abs(positionAt(t, options) - reference(t, options)) <= EPSILON));
    ctx.expect(wrongAt === undefined, {
      message: `For ${name}, the position follows the formula`,
      hint,
      actual: wrongAt === undefined ? undefined : `${positionAt(wrongAt, options).toFixed(4)} after ${wrongAt}s`,
      expected: wrongAt === undefined ? undefined : reference(wrongAt, options).toFixed(4),
    });
    ctx.expect(positionAt(0, options) === options.from, {
      message: `For ${name}, the position at 0 is exactly ${options.from}`,
      hint: 'At `t` = 0 the decay is 1, the cosine is 1 and the sine is 0, so only `to - (to - from)` is left.',
      actual: positionAt(0, options),
      expected: options.from,
    });
    ctx.expectClose(positionAt(30, options), options.to, EPSILON, {
      message: `For ${name}, the position after 30 seconds is ${options.to}`,
      hint: 'The exponent has to be negative: `Math.exp(-zeta * omega0 * t)`.',
    });
  }

  const [bouncy] = SPRINGS;
  if (bouncy === undefined) return;
  const peak = Math.max(...Array.from({ length: 100 }, (_, index) => positionAt(index / 100, bouncy.options)));
  ctx.expect(peak > 113, {
    message: 'The spring from 0 to 100 overshoots its target, to above 113',
    hint: 'Without the swing, the position only creeps up to the target. The cosine is what takes it past.',
    actual: `a highest point of ${peak.toFixed(1)}`,
    expected: 'above 113',
  });
}
