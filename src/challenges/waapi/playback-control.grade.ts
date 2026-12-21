import type { GradeContext } from '@/sandbox/grade-context';
import { scriptedAnimations } from '@/sandbox/grader-utils';

const FROZEN_FRAME_COUNT = 5;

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

  await press(pause);
  const frozenAt = orbit.currentTime;
  await ctx.time.stepFrames(FROZEN_FRAME_COUNT);
  ctx.expect(orbit.playState === 'paused' && orbit.currentTime === frozenAt, {
    message: 'Pause freezes the animation in place',
    hint: 'Call `orbit.pause()` when it is not already paused.',
    actual: orbit.playState,
    expected: 'paused',
  });

  await press(pause);
  ctx.expect(orbit.playState === 'running', {
    message: 'Pressing Pause again resumes it',
    hint: "Check `orbit.playState === 'paused'`, and call `orbit.play()` in that case.",
    actual: orbit.playState,
    expected: 'running',
  });

  await press(reverse);
  ctx.expect(orbit.playbackRate === -1 && orbit.playState === 'running', {
    message: 'Reverse makes it run backwards',
    hint: 'Call `orbit.reverse()`.',
    actual: `playbackRate ${orbit.playbackRate}, ${orbit.playState}`,
    expected: 'playbackRate -1, running',
  });

  await press(speed);
  ctx.expect(orbit.playbackRate === -2, {
    message: 'Double speed keeps the direction: after Reverse the rate is -2',
    hint: 'Assigning `2` drops the minus sign. Use `2 * Math.sign(orbit.playbackRate)`.',
    actual: orbit.playbackRate,
    expected: -2,
  });

  const running = scriptedAnimations(ctx.animations(dot));
  ctx.expect(running.length === 1 && running[0] === orbit, {
    message: 'It is still the one original animation',
    hint: 'Do not call `animate()` in the handlers. Everything you need is on `orbit`.',
    actual: `${running.length} scripted animation(s)`,
    expected: 'only the original',
  });
}
