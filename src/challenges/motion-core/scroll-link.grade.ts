import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const SCALE_EPSILON = 0.01;
/** motion reads the scroll position in its own frame loop, so a change arrives with the next frame. */
const FRAMES_TO_FOLLOW = 3;
const WAITING_FRAMES = 60;
const STOPS = [
  { progress: 0.25, where: 'A quarter of the way down' },
  { progress: 0.5, where: 'Half-way down' },
  { progress: 1, where: 'At the bottom' },
  { progress: 0.5, where: 'Back up at the middle' },
  { progress: 0, where: 'Back at the top' },
] as const;

/**
 * Grades `motion-core/scroll-link` at real scroll positions. The clock runs at every stop as well,
 * because a bar that follows the clock would give itself away there.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const meter = ctx.query('.meter');
  const scroller = ctx.root.ownerDocument.scrollingElement;
  if (meter === null) throw new Error('the grader needs the `.meter` element from the starter — keep the class name');
  const range = scroller === null ? 0 : scroller.scrollHeight - scroller.clientHeight;
  ctx.expect(range >= 1000, {
    message: 'The page has room to scroll',
    hint: 'Keep the tall `.page` element from the starter.',
    actual: `${range}px`,
    expected: 'at least 1000px',
  });
  if (range < 1000) return;

  const FOLLOW_HINT = 'Pass the animation to `scroll()`: `scroll(animate(…))`. Keep `scaleX: [0, 1]` and `linear`.';
  await ctx.scrollTo(0);
  await ctx.time.stepFrames(WAITING_FRAMES);
  ctx.expectClose(ctx.matrix(meter).a, 0, SCALE_EPSILON, {
    message: 'At the top the bar is empty, also after a second of waiting',
    hint: FOLLOW_HINT,
  });

  await forEachStep(STOPS.length, async (index) => {
    const stop = STOPS[index];
    if (stop === undefined) return;
    await ctx.scrollTo(range * stop.progress);
    await ctx.time.stepFrames(FRAMES_TO_FOLLOW);
    ctx.expectClose(ctx.matrix(meter).a, stop.progress, SCALE_EPSILON, {
      message: `${stop.where}, the bar is ${stop.progress * 100}% full`,
      hint: FOLLOW_HINT,
    });
    await ctx.time.stepFrames(WAITING_FRAMES / 2);
    ctx.expectClose(ctx.matrix(meter).a, stop.progress, SCALE_EPSILON, {
      message: `${stop.where}, the bar stays there until you scroll on`,
      hint: 'Time must not move the bar at all. Do not call `play()` on the animation.',
    });
  });
}
