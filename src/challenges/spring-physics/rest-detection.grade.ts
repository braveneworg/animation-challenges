import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction } from '@/sandbox/grader-utils';

const DT = 1 / 60;
const MAX_STEPS = 10_000;
const LIMITS = { restDelta: 0.5, restSpeed: 0.25 };
const FINE_LIMITS = { restDelta: 0.001, restSpeed: 0.001 };

interface SpringState {
  position: number;
  velocity: number;
}
interface SpringConfig {
  target: number;
  stiffness: number;
  damping: number;
  mass: number;
}

function referenceSteps(start: SpringState, config: SpringConfig, limits: typeof LIMITS): number {
  let { position, velocity } = start;
  let steps = 0;
  while (
    steps < MAX_STEPS &&
    !(Math.abs(position - config.target) < limits.restDelta && Math.abs(velocity) < limits.restSpeed)
  ) {
    const force = -config.stiffness * (position - config.target) - config.damping * velocity;
    velocity += (force / config.mass) * DT;
    position += velocity * DT;
    steps += 1;
  }
  return steps;
}

const REST_CASES = [
  { state: { position: 99.9, velocity: 0.1 }, expected: true, message: 'Close and slow is at rest' },
  { state: { position: 100, velocity: 8 }, expected: false, message: 'Passing through the target at speed is not' },
  { state: { position: 100, velocity: -8 }, expected: false, message: 'Neither is passing through it backwards' },
  { state: { position: 112, velocity: 0 }, expected: false, message: 'Turning round far from the target is not' },
  { state: { position: 88, velocity: 0 }, expected: false, message: 'Nor on the near side of the target' },
  { state: { position: 100.5, velocity: 0 }, expected: false, message: 'A distance exactly on the limit is not' },
  { state: { position: 100, velocity: 0.25 }, expected: false, message: 'A speed exactly on the limit is not' },
] as const;
const REST_HINT =
  'Both have to be true: `Math.abs(state.position - target) < restDelta && Math.abs(state.velocity) < restSpeed`.';

const SPRINGS = [
  { config: { target: 1, stiffness: 170, damping: 26, mass: 1 }, name: 'a calm spring' },
  { config: { target: 1, stiffness: 170, damping: 10, mass: 1 }, name: 'a bouncy spring' },
  { config: { target: -40, stiffness: 90, damping: 9, mass: 2 }, name: 'a heavy spring that moves down to -40' },
] as const;

/** Grades `spring-physics/rest-detection`. States are frozen, so writing to one throws. */
export async function grade(ctx: GradeContext): Promise<void> {
  const isAtRest = callableFunction(ctx.moduleExports['isAtRest']);
  const settleSteps = callableFunction(ctx.moduleExports['settleSteps']);
  ctx.expect(isAtRest !== null && settleSteps !== null, {
    message: '`isAtRest` and `settleSteps` are exported as functions from index.ts',
    hint: 'Keep both starter exports, with the same parameters.',
  });
  if (isAtRest === null || settleSteps === null) return;

  for (const { state, expected, message } of REST_CASES) {
    const actual = isAtRest(Object.freeze({ ...state }), 100, LIMITS);
    ctx.expect(actual === expected, { message, hint: REST_HINT, actual: String(actual), expected: String(expected) });
  }

  const start = Object.freeze({ position: 0, velocity: 0 });
  for (const { config, name } of SPRINGS) {
    const expected = referenceSteps(start, config, FINE_LIMITS);
    const actual = settleSteps(start, config, FINE_LIMITS);
    ctx.expect(actual === expected, {
      message: `\`settleSteps\` counts ${expected} steps for ${name}`,
      hint: 'Before each step, ask `isAtRest`. If it is not, replace the state with `springStep(state, config)` and add 1.',
      actual: String(actual),
      expected,
    });
  }
  const [calm] = SPRINGS;
  const alreadyThere = settleSteps(Object.freeze({ position: 1, velocity: 0 }), calm.config, FINE_LIMITS);
  ctx.expect(alreadyThere === 0, {
    message: '`settleSteps` is 0 for a spring that is already at rest',
    hint: 'Check before you step, with a `while` loop. A `do … while` always takes one step.',
    actual: String(alreadyThere),
    expected: 0,
  });
  const endless = settleSteps(start, { ...calm.config, damping: 0 }, FINE_LIMITS);
  ctx.expect(endless === MAX_STEPS, {
    message: '`settleSteps` gives up after 10000 steps when there is no damping',
    hint: 'Add the limit to the loop: `while (steps < MAX_STEPS && …)`.',
    actual: String(endless),
    expected: MAX_STEPS,
  });
}
