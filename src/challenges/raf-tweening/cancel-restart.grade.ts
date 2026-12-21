import { countAttributeWrites } from '@/sandbox/attribute-writes';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const TARGET_PX = 240;
/** One frame of the first slide is 8px, and a submission may or may not move in the frame after a press. */
const POSITION_EPSILON_PX = 9;
const REST_EPSILON_PX = 0.5;

/**
 * Grades `raf-tweening/cancel-restart` frame by frame. A second loop shows up twice: as a jump
 * backwards, and as more than one style write in a frame. 9 frames are 150ms and 15 are 250ms. The
 * last slide gets 35 frames, 583ms, which is well past its 500ms.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const launch = ctx.query('.launch');
  const puck = ctx.query('.puck');
  if (launch === null || puck === null) {
    throw new Error('the grader needs the `.launch` and `.puck` elements from the starter — keep both class names');
  }
  const position = (): number => ctx.matrix(puck).e;

  // The very first step also flushes frames requested at load. Taking it now keeps it out of the counts.
  await ctx.time.stepFrames(1);
  const writes = countAttributeWrites(puck, 'style');
  let previous = 0;
  let largestStepBack = 0;
  let mostWrites = 0;
  const play = (frames: number): Promise<void> =>
    forEachStep(frames, async () => {
      const writesBefore = writes.count();
      await ctx.time.stepFrames(1);
      mostWrites = Math.max(mostWrites, writes.count() - writesBefore);
      largestStepBack = Math.max(largestStepBack, previous - position());
      previous = position();
    });

  await ctx.click(launch);
  await play(9);
  ctx.expectClose(position(), 72, POSITION_EPSILON_PX, {
    message: '150ms after the press, the puck is at 72px',
    hint: 'Keep the straight 500ms slide from the starter.',
  });

  const interruptedAt = position();
  await ctx.click(launch);
  await play(15);
  ctx.expectClose(position(), (interruptedAt + TARGET_PX) / 2, POSITION_EPSILON_PX, {
    message: '250ms after a second press, the puck is half-way between where it was and 240px',
    hint: 'Start again from the current position, with a full 500ms: `from + (TARGET - from) * progress`.',
  });

  await ctx.click(launch);
  await ctx.click(launch);
  await play(35);
  ctx.expect(largestStepBack <= REST_EPSILON_PX, {
    message: 'The puck never moves backwards, however often you press',
    hint: 'Keep the current `x` outside `slide()`, and use it as the starting point of the next slide.',
    actual: `jumped back ${largestStepBack.toFixed(0)}px`,
    expected: 'no jump',
  });
  ctx.expect(mostWrites <= 1, {
    message: 'Only one loop writes the position',
    hint: 'Call `cancelAnimationFrame(frameId)` before starting, and update `frameId` in every frame.',
    actual: `${mostWrites} style writes in one frame`,
    expected: 'at most 1',
  });

  const writesAtEnd = writes.count();
  await ctx.time.stepFrames(5);
  ctx.expect(writes.count() === writesAtEnd && Math.abs(position() - TARGET_PX) <= REST_EPSILON_PX, {
    message: 'The puck stops at 240px, and so does the loop',
    hint: 'Clamp progress at 1, and ask for another frame only while it is below 1.',
    actual: `at ${position().toFixed(1)}px`,
    expected: '240px, with no more writes',
  });
  writes.stop();
}
