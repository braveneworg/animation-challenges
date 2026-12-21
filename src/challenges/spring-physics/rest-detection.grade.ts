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
  { state: { position: 99.6, velocity: 0 }, expected: true, message: 'Close and not moving is at rest' },
  { state: { position: 100, velocity: 8 }, expected: false, message: 'Passing through the target at speed is not' },
  { state: { position: 100, velocity: -8 }, expected: false, message: 'Neither is passing through it backwards' },
  { state: { position: 112, velocity: 0 }, expected: false, message: 'Turning round far from the target is not' },
  { state: { position: 88, velocity: 0 }, expected: false, message: 'Nor on the near side of the target' },
  { state: { position: 100.5, velocity: 0 }, expected: false, message: 'A distance exactly on the limit is not' },
  { state: { position: 100, velocity: 0.25 }, expected: false, message: 'A speed exactly on the limit is not' },
] as const;
const REST_HINT =
  'Both have to be true: `Math.abs(state.position - target) < restDelta && Math.abs(state.velocity) < restSpeed`.';

const REST_START = { position: 0, velocity: 0 };
const SPRINGS = [
  {
    start: REST_START,
    config: { target: 1, stiffness: 170, damping: 26, mass: 1 },
    limits: FINE_LIMITS,
    name: 'a calm spring',
  },
  {
    start: REST_START,
    config: { target: 1, stiffness: 170, damping: 10, mass: 1 },
    limits: FINE_LIMITS,
    name: 'a bouncy spring',
  },
  {
    start: { position: 60, velocity: 900 },
    config: { target: -40, stiffness: 90, damping: 9, mass: 2 },
    limits: LIMITS,
    name: 'a heavy spring that is already moving, with wider limits',
  },
] as const;

/** Grades `spring-physics/rest-detection`. Every call gets a fresh state, which is compared afterwards. */
export async function grade(ctx: GradeContext): Promise<void> {
  const isAtRest = callableFunction(ctx.moduleExports['isAtRest']);
  const settleSteps = callableFunction(ctx.moduleExports['settleSteps']);
  ctx.expect(isAtRest !== null && settleSteps !== null, {
    message: '`isAtRest` and `settleSteps` are exported as functions from index.ts',
    hint: 'Keep both starter exports, with the same parameters.',
  });
  if (isAtRest === null || settleSteps === null) return;

  let isUnchanged = true;
  const callWith = (state: SpringState, call: (given: SpringState) => unknown): unknown => {
    const given = { ...state };
    const result = call(given);
    if (given.position !== state.position || given.velocity !== state.velocity) isUnchanged = false;
    return result;
  };
  for (const { state, expected, message } of REST_CASES) {
    const actual = callWith(state, (given) => isAtRest(given, 100, LIMITS));
    ctx.expect(actual === expected, { message, hint: REST_HINT, actual: String(actual), expected: String(expected) });
  }

  for (const { start, config, limits, name } of SPRINGS) {
    const expected = referenceSteps(start, config, limits);
    const actual = callWith(start, (given) => settleSteps(given, config, limits));
    ctx.expect(actual === expected, {
      message: `\`settleSteps\` counts ${expected} steps for ${name}`,
      hint: 'Before each step, ask `isAtRest`. If it is not, replace the state with `springStep(state, config)` and add 1.',
      actual: String(actual),
      expected,
    });
  }
  const [calm] = SPRINGS;
  const alreadyThere = settleSteps({ position: 1, velocity: 0 }, calm.config, FINE_LIMITS);
  ctx.expect(alreadyThere === 0, {
    message: '`settleSteps` is 0 for a spring that is already at rest',
    hint: 'Check before you step, with a `while` loop. A `do … while` always takes one step.',
    actual: String(alreadyThere),
    expected: 0,
  });
  const endless = settleSteps({ ...REST_START }, { ...calm.config, damping: 0 }, FINE_LIMITS);
  ctx.expect(endless === MAX_STEPS, {
    message: '`settleSteps` gives up after 10000 steps when there is no damping',
    hint: 'Add the limit to the loop: `while (steps < MAX_STEPS && …)`.',
    actual: String(endless),
    expected: MAX_STEPS,
  });
  ctx.expect(isUnchanged, {
    message: 'Neither function changes the state it is given',
    hint: '`springStep` returns a new object. Keep it in a variable of your own: `let state = start;`.',
    actual: 'the state had other values after the call',
    expected: 'the same values as before',
  });
}
