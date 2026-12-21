import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, scriptedAnimations } from '@/sandbox/grader-utils';

const FROZEN_FRAME_COUNT = 5;
/** Far less than the orbit's head start, and far more than the few frames a click takes. */
const MAX_GAP_MS = 1000;
const RATE_STEPS = [
  { button: 'reverse', rate: -1, message: 'Reverse makes it run backwards' },
  { button: 'speed', rate: -2, message: 'Double speed keeps the direction: after Reverse the rate is -2' },
  { button: 'speed', rate: -2, message: 'Pressing Double speed again does not make it faster still' },
  { button: 'reverse', rate: 2, message: 'Pressing Reverse again turns it forwards, still at double speed' },
  { button: 'speed', rate: 2, message: 'Double speed keeps the direction when running forwards too' },
] as const;

/**
 * Grades `waapi/playback-control`. Every button has to act on the animation that was already
 * running. The orbit never ends, so nothing here waits for it to settle.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const dot = ctx.query('.orbit');
  const pause = ctx.query('.pause');
  const reverse = ctx.query('.reverse');
  const speed = ctx.query('.speed');
  if (dot === null || pause === null || reverse === null || speed === null) {
    throw new Error('the grader needs `.orbit` and the three buttons from the starter markup — keep the class names');
  }

  const [orbit] = scriptedAnimations(ctx.animations(dot));
  ctx.expect(orbit !== undefined && orbit.playState === 'running', {
    message: 'The dot starts out orbiting',
    hint: 'Keep the `animate()` call from the starter.',
    actual: orbit?.playState ?? 'no scripted animation on the dot',
    expected: 'running',
  });
  if (orbit === undefined) return;

  // `pause()` and `play()` take effect on the next frame; `ready` resolves once they have.
  const press = async (button: Element): Promise<void> => {
    await ctx.click(button);
    await orbit.ready;
  };

  const timeOf = (): number => (typeof orbit.currentTime === 'number' ? orbit.currentTime : Number.NaN);
  /** Whether the clock carried on from `earlier`, allowing for the frames that passed since. */
  const carriesOnFrom = (earlier: number): boolean => Math.abs(timeOf() - earlier) < MAX_GAP_MS;

  const beforePause = timeOf();
  await press(pause);
  const frozenAt = timeOf();
  await ctx.time.stepFrames(FROZEN_FRAME_COUNT);
  ctx.expect(orbit.playState === 'paused' && timeOf() === frozenAt && carriesOnFrom(beforePause), {
    message: 'Pause freezes the animation where it is',
    hint: 'Call `orbit.pause()` when it is not already paused, and leave `currentTime` alone.',
    actual: `${orbit.playState}, moved from ${beforePause.toFixed(0)}ms to ${timeOf().toFixed(0)}ms`,
    expected: 'paused, at the same moment',
  });

  await press(pause);
  ctx.expect(orbit.playState === 'running' && carriesOnFrom(frozenAt), {
    message: 'Pressing Pause again resumes it from the same spot',
    hint: "Check `orbit.playState === 'paused'`, and call `orbit.play()` in that case.",
    actual: `${orbit.playState}, moved from ${frozenAt.toFixed(0)}ms to ${timeOf().toFixed(0)}ms`,
    expected: 'running, from the same moment',
  });

  await forEachStep(RATE_STEPS.length, async (index) => {
    const step = RATE_STEPS[index];
    if (step === undefined) return;
    await press(step.button === 'reverse' ? reverse : speed);
    ctx.expect(orbit.playbackRate === step.rate && orbit.playState === 'running', {
      message: step.message,
      hint:
        step.button === 'reverse'
          ? 'Call `orbit.reverse()`. It flips the direction and keeps the speed.'
          : 'Keep the direction and set the speed: `2 * Math.sign(orbit.playbackRate)`.',
      actual: `playbackRate ${orbit.playbackRate}, ${orbit.playState}`,
      expected: `playbackRate ${step.rate}, running`,
    });
  });

  const running = scriptedAnimations(ctx.animations(dot));
  ctx.expect(running.length === 1 && running[0] === orbit, {
    message: 'It is still the one original animation',
    hint: 'Do not call `animate()` in the handlers. Everything you need is on `orbit`.',
    actual: `${running.length} scripted animation(s)`,
    expected: 'only the original',
  });
}
