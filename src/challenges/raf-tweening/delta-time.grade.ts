import type { GradeContext } from '@/sandbox/grade-context';

const HALF_SECOND_FRAMES = 30;
const HALF_SECOND_PX = 60;
/** One frame's movement is 2px. A loop with a fixed time step may be one such step off. */
const DISTANCE_EPSILON_PX = 2.5;
/** Two frames at 120px per second. */
const FIRST_FRAMES_PX = 4;

/**
 * Grades `raf-tweening/delta-time`. The clock has already run for half a second when Launch is
 * pressed, so a first delta that is measured from 0 shows up as a jump of 60px.
 *
 * Distances are measured between two frames, which makes it irrelevant whether the glider already
 * moved in its first one. The virtual clock always runs at 60 frames per second, where a loop that
 * moves 2px per frame looks right. So the second half-second is played at 30: every frame the loop
 * asks for arrives one frame later, with a timestamp to match. One frame is stepped before that
 * measurement, so that it begins and ends on a frame in which the loop runs.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const launch = ctx.query('.launch');
  const glider = ctx.query('.glider');
  if (launch === null || glider === null) {
    throw new Error('the grader needs `.launch` and `.glider` from the starter markup — keep both class names');
  }
  const distanceOver = async (frames: number): Promise<number> => {
    const before = ctx.matrix(glider).e;
    await ctx.time.stepFrames(frames);
    return ctx.matrix(glider).e - before;
  };

  const beforeLaunch = await distanceOver(HALF_SECOND_FRAMES);
  ctx.expect(beforeLaunch === 0, {
    message: 'The glider waits for Launch',
    hint: 'Ask for the first frame in the click handler, as in the starter.',
    actual: `moved ${beforeLaunch.toFixed(0)}px`,
    expected: '0px',
  });
  await ctx.click(launch);
  const firstMove = await distanceOver(2);
  ctx.expect(firstMove >= 0 && firstMove <= FIRST_FRAMES_PX + 0.1, {
    message: 'It sets off without a jump',
    hint: 'In the first frame there is no previous timestamp yet. Record this one, and move by 0.',
    actual: `${firstMove.toFixed(0)}px in the first two frames`,
    expected: `at most ${FIRST_FRAMES_PX}px`,
  });
  ctx.expectClose(await distanceOver(HALF_SECOND_FRAMES), HALF_SECOND_PX, DISTANCE_EPSILON_PX, {
    message: 'In half a second at 60 frames per second, the glider goes 60px',
    hint: 'Move by `120 * seconds`, where `seconds` is `(now - last) / 1000`.',
  });

  const requestAtFullRate = window.requestAnimationFrame;
  window.requestAnimationFrame = (callback) =>
    requestAtFullRate(() => {
      requestAtFullRate(callback);
    });
  try {
    await ctx.time.stepFrames(1);
    ctx.expectClose(await distanceOver(HALF_SECOND_FRAMES), HALF_SECOND_PX, DISTANCE_EPSILON_PX, {
      message: 'In half a second at 30 frames per second, it goes just as far',
      hint: 'Measure the time since the last frame in every frame. Any fixed step per frame is slower when there are fewer frames.',
    });
  } finally {
    window.requestAnimationFrame = requestAtFullRate;
  }

  ctx.expect(ctx.animations(glider).length === 0, {
    message: 'The glider is moved by a frame loop, not by an animation',
    hint: 'Keep the `requestAnimationFrame` loop from the starter.',
    actual: `${ctx.animations(glider).length} animation(s)`,
    expected: 'none',
  });
}
