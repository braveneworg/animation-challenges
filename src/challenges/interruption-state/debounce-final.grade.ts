import type { GradeContext } from '@/sandbox/grade-context';
import { scriptedAnimations } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 1;

/**
 * Grades `interruption-state/debounce-final`. The virtual clock runs no animation frame between
 * presses, so a burst of presses really is "in one frame". Calls to `animate()` are counted by
 * wrapping it on the indicator: a slide that is started and cancelled at once leaves no other trace.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const indicator = ctx.query('.indicator');
  const [day, week, month] = ['.seg-a', '.seg-b', '.seg-c'].map((selector) => ctx.query(selector));
  if (indicator === null || !day || !week || !month) {
    throw new Error(
      'the grader needs `.indicator`, `.seg-a`, `.seg-b` and `.seg-c` from the starter — keep the class names',
    );
  }
  await ctx.time.stepFrames(1);

  const nativeAnimate = indicator.animate.bind(indicator);
  let started = 0;
  indicator.animate = (...args) => {
    started += 1;
    return nativeAnimate(...args);
  };
  const slides = (): readonly Animation[] => scriptedAnimations(ctx.animations(indicator));

  await ctx.click(day);
  await ctx.click(week);
  await ctx.click(month);
  await ctx.time.stepFrames(1);
  ctx.expect(started === 1, {
    message: 'Three presses in one frame start one slide',
    hint: 'In the click handler, only record the target and call `requestAnimationFrame(apply)`, once per frame.',
    actual: `${started} slide(s) started`,
    expected: 1,
  });
  const [slide] = slides();
  const duration = slide === undefined ? undefined : ctx.timingOf(slide).duration;
  ctx.expect(duration === 250, {
    message: 'The slide takes 250ms',
    hint: 'Call `indicator.animate(…, { duration: 250, … })` in the scheduled frame.',
    actual: duration ?? 'no slide on the indicator',
    expected: 250,
  });
  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(indicator).e, 176, POSITION_EPSILON_PX, {
    message: 'It ends on the segment pressed last, 176px along',
    hint: "Overwrite the target on every press, also when a frame is already scheduled. Keep `fill: 'forwards'`.",
  });

  // This burst ends on the lowest segment, the first one on the highest.
  await ctx.click(week);
  await ctx.click(day);
  await ctx.time.stepFrames(1);
  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(indicator).e, 176, POSITION_EPSILON_PX, {
    message: 'The next slide starts from where the last one ended',
    hint: 'Read `getComputedStyle(indicator).transform` before you cancel the old slide. Afterwards it is gone.',
  });
  await ctx.time.seek(250);
  ctx.expectClose(ctx.matrix(indicator).e, 0, POSITION_EPSILON_PX, {
    message: 'After pressing Week and then Day in one frame, it ends on Day, at 0',
    hint: 'The last press counts, whichever segment it is: `target = index * SEGMENT_WIDTH`.',
  });
  await ctx.time.seek(100);
  const interruptedAt = ctx.matrix(indicator).e;
  await ctx.click(week);
  ctx.expectClose(ctx.matrix(indicator).e, interruptedAt, POSITION_EPSILON_PX, {
    message: 'Until the next frame, the press does not move the indicator',
    hint: 'Read the position and cancel the old slide in the scheduled frame, not in the click handler.',
  });
  await ctx.time.stepFrames(1);
  ctx.expect(started === 3 && slides().length === 1, {
    message: 'A press during a slide replaces it: there is one animation, not two',
    hint: 'Keep the current slide in a variable, and `cancel()` it before starting the next. Clear the scheduled flag in every frame.',
    actual: `${slides().length} animation(s), ${started} started in total`,
    expected: '1 animation, 3 started in total',
  });
  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(indicator).e, interruptedAt, POSITION_EPSILON_PX, {
    message: 'The new slide starts from where the indicator was',
    hint: 'Read `getComputedStyle(indicator).transform` before you cancel, and use it as the first keyframe.',
  });
  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(indicator).e, 88, POSITION_EPSILON_PX, {
    message: 'And it ends on the newly pressed segment, 88px along',
    hint: 'The last keyframe is the recorded target.',
  });
}
