import type { GradeContext } from '@/sandbox/grade-context';
import { syncedFrames } from '@/sandbox/synced-frames';

const PX_PER_FRAME = 2;
const TARGET_PX = 240;
const PACE_FRAMES = 10;
/** A button may take effect in the frame after the press or in the one after that. */
const REACTION_FRAMES = 2;
const DISTANCE_EPSILON_PX = 0.5;

/**
 * Grades `motion-core/animate-controls`. 240px in 2 seconds are 2px per frame. The pace is measured
 * between two frames, a moment after each press, so it does not matter in which frame a press takes
 * effect. The frames in between are checked for jumps.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const puck = ctx.query('.puck');
  const [pause, play, speed, complete] = ['.pause', '.play', '.speed', '.complete'].map((name) => ctx.query(name));
  if (puck === null || !pause || !play || !speed || !complete) {
    throw new Error('the grader needs `.puck` and the four buttons from the starter — keep the class names');
  }
  const clock = syncedFrames(ctx.time, () => ctx.animations());
  /** Where the puck was last seen. A jump during a press counts, because it is measured from here. */
  let seenAt = ctx.matrix(puck).e;
  const distanceOver = async (frames: number): Promise<number> => {
    const before = seenAt;
    await clock.play(frames);
    seenAt = ctx.matrix(puck).e;
    return seenAt - before;
  };
  const expectPace = async (when: string, pxPerFrame: number, hint: string): Promise<void> => {
    const reaction = await distanceOver(REACTION_FRAMES);
    const limit = Math.max(pxPerFrame, PX_PER_FRAME) * REACTION_FRAMES + DISTANCE_EPSILON_PX;
    ctx.expect(reaction >= -DISTANCE_EPSILON_PX && reaction <= limit, {
      message: `${when}, the puck does not jump`,
      hint,
      actual: `${reaction.toFixed(1)}px in the first ${REACTION_FRAMES} frames`,
      expected: `at most ${limit.toFixed(1)}px`,
    });
    ctx.expectClose(await distanceOver(PACE_FRAMES), pxPerFrame * PACE_FRAMES, DISTANCE_EPSILON_PX, {
      message: `${when}, it moves at ${pxPerFrame * 60}px per second`,
      hint,
    });
  };

  await expectPace('At the start', PX_PER_FRAME, "Keep the `transform` and `{ duration: 2, ease: 'linear' }`.");
  await ctx.click(pause);
  await expectPace('After Pause', 0, 'Keep what `animate()` returns in `controls`, and call `controls.pause()`.');
  await ctx.click(play);
  await expectPace('After Play', PX_PER_FRAME, 'Call `controls.play()`. It carries on from where the puck stopped.');
  await ctx.click(speed);
  await expectPace('After Double speed', PX_PER_FRAME * 2, 'Set the property: `controls.speed = 2`.');

  await ctx.click(pause);
  await expectPace('After Pause at double speed', 0, 'Call `controls.pause()`, whatever the speed is.');
  await ctx.click(play);
  await expectPace(
    'After Play at double speed',
    PX_PER_FRAME * 2,
    'Animate `transform`, as in the starter. With `x`, motion 13 jumps ahead here.',
  );

  await ctx.click(complete);
  await clock.play(1);
  ctx.expectClose(ctx.matrix(puck).e, TARGET_PX, DISTANCE_EPSILON_PX, {
    message: 'After Finish, the puck is at 240px at once',
    hint: 'Call `controls.complete()`. `stop()` would leave the puck where it is.',
  });
  await clock.play(PACE_FRAMES);
  ctx.expectClose(ctx.matrix(puck).e, TARGET_PX, DISTANCE_EPSILON_PX, {
    message: 'And it stays there',
    hint: 'Call only `controls.complete()`, and no `play()` after it.',
  });
}
