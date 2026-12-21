import { countAttributeWrites } from '@/sandbox/attribute-writes';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const TARGET_PX = 240;
const SLIDE_FRAMES = 30;
const DISTANCE_EPSILON_PX = 0.5;
const PACE_FRAMES = 9;

/**
 * Grades `raf-tweening/cancel-restart` frame by frame. A second loop shows up twice: as a jump
 * backwards, and as more than one style write in a frame.
 *
 * A slide is 30 frames. Its pace is measured between two frames on the way, because a submission may
 * or may not move in the frame right after a press. The last slide gets 35 frames, well past its end.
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

  /** Presses Launch, and checks that the next slide takes 500ms from wherever the puck is. */
  const expectFreshSlide = async (press: string, hint: string): Promise<void> => {
    const from = position();
    const perFrame = (TARGET_PX - from) / SLIDE_FRAMES;
    await ctx.click(launch);
    await play(1);
    const firstStep = position() - from;
    ctx.expect(firstStep >= -DISTANCE_EPSILON_PX && firstStep <= perFrame + DISTANCE_EPSILON_PX, {
      message: `After ${press}, the puck sets off from where it is`,
      hint,
      actual: `moved ${firstStep.toFixed(1)}px in the first frame`,
      expected: `at most ${perFrame.toFixed(1)}px`,
    });
    const atFirstFrame = position();
    await play(PACE_FRAMES);
    ctx.expectClose(position() - atFirstFrame, perFrame * PACE_FRAMES, DISTANCE_EPSILON_PX, {
      message: `After ${press}, it covers the rest of the way at an even pace in 500ms`,
      hint,
    });
  };

  await expectFreshSlide('the first press', 'Keep the 500ms slide at an even pace from the starter.');
  await expectFreshSlide(
    'a second press on the way',
    'Start again from the current position, with a full 500ms: `from + (TARGET - from) * progress`.',
  );

  await ctx.click(launch);
  await ctx.click(launch);
  await play(35);
  ctx.expect(largestStepBack <= DISTANCE_EPSILON_PX, {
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
  ctx.expect(writes.count() === writesAtEnd && Math.abs(position() - TARGET_PX) <= DISTANCE_EPSILON_PX, {
    message: 'The puck stops at 240px, and so does the loop',
    hint: 'Clamp progress at 1, and ask for another frame only while it is below 1.',
    actual: `at ${position().toFixed(1)}px`,
    expected: '240px, with no more writes',
  });
  writes.stop();
}
