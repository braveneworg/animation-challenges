import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction, numberField } from '@/sandbox/grader-utils';

const RELATIVE_EPSILON = 1e-9;
const DT = 1 / 240;
const CASES = [
  { duration: 0.5, bounce: 0.25 },
  { duration: 1, bounce: 0 },
  { duration: 0.3, bounce: 0.8 },
  { duration: 0.8, bounce: 0.4, mass: 3 },
] as const;

interface Spring {
  stiffness: number;
  damping: number;
}

/** Steps the spring from 0 to 1, and reports where it is after `seconds` and how far it ever got. */
function play({ stiffness, damping }: Spring, mass: number, seconds: number): { end: number; peak: number } {
  let position = 0;
  let velocity = 0;
  let peak = 0;
  for (let step = 0; step < Math.round(seconds / DT); step += 1) {
    velocity += ((-stiffness * (position - 1) - damping * velocity) / mass) * DT;
    position += velocity * DT;
    peak = Math.max(peak, position);
  }
  return { end: position, peak };
}

/** Grades `spring-physics/duration-bounce`: the numbers first, and then the spring they describe. */
export async function grade(ctx: GradeContext): Promise<void> {
  const exported = callableFunction(ctx.moduleExports['springFromDurationBounce']);
  ctx.expect(exported !== null, {
    message: '`springFromDurationBounce` is exported as a function from index.ts',
    hint: 'Keep the starter export: `export function springFromDurationBounce({ duration, bounce, mass })`.',
  });
  if (exported === null) return;
  const springFor = (options: { duration: number; bounce: number; mass?: number }): Spring => {
    const result = exported({ ...options });
    return { stiffness: numberField(result, 'stiffness'), damping: numberField(result, 'damping') };
  };
  const expectNumber = (actual: number, expected: number, message: string, hint: string): void => {
    ctx.expectClose(actual, expected, Math.max(1, expected) * RELATIVE_EPSILON, { message, hint });
  };

  for (const options of CASES) {
    const mass = 'mass' in options ? options.mass : 1;
    const name = `duration ${options.duration}, bounce ${options.bounce}${mass === 1 ? '' : `, mass ${mass}`}`;
    const stiffness = ((2 * Math.PI) / options.duration) ** 2 * mass;
    const actual = springFor(options);
    expectNumber(
      actual.stiffness,
      stiffness,
      `For ${name}, the stiffness is right`,
      'Stiffness is `(2 * Math.PI / duration) ** 2 * mass`, and `mass` defaults to 1.',
    );
    expectNumber(
      actual.damping,
      (1 - options.bounce) * 2 * Math.sqrt(stiffness * mass),
      `For ${name}, the damping is right`,
      'Damping is `(1 - bounce) * 2 * Math.sqrt(stiffness * mass)`.',
    );
  }

  const calm = play(springFor({ duration: 0.5, bounce: 0 }), 1, 3);
  const lively = play(springFor({ duration: 0.5, bounce: 0.5 }), 1, 3);
  ctx.expect(calm.peak <= 1.001 && lively.peak > 1.1, {
    message: 'Played back, a bounce of 0 does not overshoot and a bounce of 0.5 does',
    hint: 'More bounce means less damping: multiply by `1 - bounce`, not by `bounce`.',
    actual: `highest points ${calm.peak.toFixed(2)} and ${lively.peak.toFixed(2)}`,
    expected: '1.00 and about 1.16',
  });
  const atDuration = play(springFor({ duration: 0.5, bounce: 0.25 }), 1, 0.5).end;
  ctx.expectClose(atDuration, 1, 0.05, {
    message: 'Played back, a spring with little bounce has all but arrived after its duration',
    hint: 'The duration is in seconds, and one full swing is `2 * Math.PI` radians.',
  });
}
