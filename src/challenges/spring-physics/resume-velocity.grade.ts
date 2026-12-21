import type { GradeContext } from '@/sandbox/grade-context';
import { callableFunction, numberField } from '@/sandbox/grader-utils';

const DT = 1 / 60;
const EPSILON = 1e-9;
const REST_EPSILON = 0.01;
const CONFIG = { from: 0, target: 100, stiffness: 170, damping: 14, mass: 1 };

interface SpringState {
  position: number;
  velocity: number;
}

/** One step of the starter's integrator, from a known state. */
function nextState({ position, velocity }: SpringState, target: number): SpringState {
  const force = -CONFIG.stiffness * (position - target) - CONFIG.damping * velocity;
  const nextVelocity = velocity + (force / CONFIG.mass) * DT;
  return { position: position + nextVelocity * DT, velocity: nextVelocity };
}

/**
 * Grades `spring-physics/resume-velocity`. Each retarget is judged by the one step after it, which
 * must be exactly the step that follows from the state just before.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const spring = callableFunction(ctx.moduleExports['createSpring'])?.({ ...CONFIG });
  const method = (name: string): ((argument: number) => unknown) | null => {
    const candidate: unknown = typeof spring === 'object' && spring !== null ? Reflect.get(spring, name) : undefined;
    return typeof candidate === 'function' ? (argument) => Reflect.apply(candidate, spring, [argument]) : null;
  };
  const step = method('step');
  const retarget = method('retarget');
  ctx.expect(step !== null && retarget !== null, {
    message: '`createSpring` is exported, and returns an object with `step` and `retarget`',
    hint: 'Keep the starter export: `export function createSpring(config): Spring`.',
  });
  if (step === null || retarget === null) return;

  let state: SpringState = { position: CONFIG.from, velocity: 0 };
  const advance = (steps: number): void => {
    for (let index = 0; index < steps; index += 1) {
      const result = step(DT);
      state = { position: numberField(result, 'position'), velocity: numberField(result, 'velocity') };
    }
  };
  const expectSmoothRetarget = (when: string, target: number): void => {
    const before = state;
    const expected = nextState(before, target);
    retarget(target);
    advance(1);
    ctx.expectClose(state.velocity, expected.velocity, EPSILON, {
      message: `${when}, the velocity carries on from ${before.velocity.toFixed(0)}`,
      hint: 'Do not touch `velocity` in `retarget`. The new target changes the force, and the force changes the velocity.',
    });
    ctx.expectClose(state.position, expected.position, EPSILON, {
      message: `${when}, the position carries on from ${before.position.toFixed(1)}`,
      hint: 'Do not touch `position` in `retarget` either. Only the target changes.',
    });
  };

  advance(8);
  const expectedStart = Array.from({ length: 8 }).reduce<SpringState>(
    (previous) => nextState(previous, CONFIG.target),
    { position: CONFIG.from, velocity: 0 },
  );
  ctx.expectClose(state.position, expectedStart.position, EPSILON, {
    message: 'Before any retargeting, the spring moves as it did in the starter',
    hint: 'Leave `step` as it is.',
  });

  const beforeTurn = state.position;
  expectSmoothRetarget('Retargeted to 0 on the way to 100', 0);
  ctx.expect(state.position > beforeTurn, {
    message: 'It keeps moving forwards for a moment before it turns round',
    hint: 'A moving spring needs time to brake. If it turns at once, its velocity was lost.',
    actual: `from ${beforeTurn.toFixed(2)} to ${state.position.toFixed(2)}`,
    expected: `more than ${beforeTurn.toFixed(2)}`,
  });
  advance(12);
  expectSmoothRetarget('Retargeted to 250 on the way back', 250);
  advance(5);
  expectSmoothRetarget('Retargeted to -30 straight after', -30);

  advance(900);
  ctx.expect(Math.abs(state.position + 30) <= REST_EPSILON && Math.abs(state.velocity) <= REST_EPSILON, {
    message: 'In the end it comes to rest at the last target, -30',
    hint: '`step` has to use the new target: assign it to `goal`.',
    actual: `position ${state.position.toFixed(2)}, velocity ${state.velocity.toFixed(2)}`,
    expected: 'position -30, velocity 0',
  });
}
