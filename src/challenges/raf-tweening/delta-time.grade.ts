import type { GradeContext } from '@/sandbox/grade-context';

const POSITION_EPSILON_PX = 4;
const HALF_SECOND_FRAMES = 30;

/**
 * Grades `raf-tweening/delta-time`. 30 frames are 500ms, so 60px at 120px per second. The virtual
 * clock always runs at 60 frames per second, where a loop that moves 2px per frame looks right. So
 * the second half-second is played at 30: every frame the loop asks for arrives one frame later,
 * with a timestamp to match. The last such frame falls one tick before the reading, which is worth
 * 2px of the tolerance.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const glider = ctx.query('.glider');
  if (glider === null) {
    throw new Error('the grader needs the `.glider` element from the starter markup — keep the class name');
  }

  await ctx.time.stepFrames(HALF_SECOND_FRAMES);
  const afterFirst = ctx.matrix(glider).e;
  ctx.expectClose(afterFirst, 60, POSITION_EPSILON_PX, {
    message: 'After half a second at 60 frames per second, the glider has gone 60px',
    hint: 'Move by `120 * seconds`, where `seconds` is `(now - last) / 1000`.',
  });

  const requestAtFullRate = window.requestAnimationFrame;
  window.requestAnimationFrame = (callback) =>
    requestAtFullRate(() => {
      requestAtFullRate(callback);
    });
  try {
    await ctx.time.stepFrames(HALF_SECOND_FRAMES);
  } finally {
    window.requestAnimationFrame = requestAtFullRate;
  }
  ctx.expectClose(ctx.matrix(glider).e - afterFirst, 60, POSITION_EPSILON_PX, {
    message: 'In half a second at 30 frames per second, it goes just as far',
    hint: 'Measure the time since the last frame in every frame. Any fixed step per frame is slower when there are fewer frames.',
  });

  ctx.expect(ctx.animations(glider).length === 0, {
    message: 'The glider is moved by a frame loop, not by an animation',
    hint: 'Keep the `requestAnimationFrame` loop from the starter.',
    actual: `${ctx.animations(glider).length} animation(s)`,
    expected: 'none',
  });
}
