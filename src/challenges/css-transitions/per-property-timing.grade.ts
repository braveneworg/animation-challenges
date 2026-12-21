import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 0.5;
const MID_MOVE_MIN = -11;
const MID_MOVE_MAX = -1;

function timingOfSafe(
  ctx: GradeContext,
  animation: Animation | null,
): { duration: number | null; delay: number | null } {
  if (animation === null) return { duration: null, delay: null };
  const { duration, delay } = ctx.timingOf(animation);
  return {
    duration: typeof duration === 'number' ? duration : null,
    delay: typeof delay === 'number' ? delay : null,
  };
}

/**
 * Grades `css-transitions/per-property-timing`: from ONE `transition` list, `transform` runs 400ms
 * with no delay and `background-color` runs 200ms delayed by 400ms — the color change waits for the
 * move to finish. The starter's `transition: all 400ms` puts both properties on the same schedule.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const chip = ctx.query('.chip');
  if (chip === null) {
    throw new Error('the grader needs the `.chip` element from the starter markup — keep the class name');
  }

  const restingColor = ctx.computed(chip, 'background-color');

  await ctx.hover(chip);

  const animations = ctx.animations(chip);
  const transformTransition = cssTransitionOn(animations, ['transform']);
  const colorTransition = cssTransitionOn(animations, ['background-color']);

  const transformTiming = timingOfSafe(ctx, transformTransition);
  ctx.expect(transformTransition !== null && transformTiming.duration === 400 && transformTiming.delay === 0, {
    message: 'The `transform` transition runs 400ms with no delay',
    hint: 'The transform entry needs no delay: `transform 400ms` in the `transition` list.',
    actual:
      transformTransition === null
        ? 'no transform transition'
        : `duration ${String(transformTiming.duration)}ms, delay ${String(transformTiming.delay)}ms`,
    expected: 'duration 400ms, delay 0ms',
  });

  const colorTiming = timingOfSafe(ctx, colorTransition);
  ctx.expect(colorTransition !== null && colorTiming.duration === 200 && colorTiming.delay === 400, {
    message: 'The `background-color` transition runs 200ms, delayed by 400ms',
    hint: 'The color entry needs both a duration and a delay: `background-color 200ms 400ms` (duration then delay).',
    actual:
      colorTransition === null
        ? 'no background-color transition'
        : `duration ${String(colorTiming.duration)}ms, delay ${String(colorTiming.delay)}ms`,
    expected: 'duration 200ms, delay 400ms',
  });

  const transitionProperty = ctx.computed(chip, 'transition-property');
  const transitionPropertyList = transitionProperty.split(',').map((part) => part.trim());
  ctx.expect(!transitionPropertyList.includes('all'), {
    message: 'Both schedules come from ONE `transition` list naming the properties — never `all`',
    hint: 'Replace `transition: all 400ms;` with `transition: transform 400ms, background-color 200ms 400ms;`.',
    actual: transitionProperty,
    expected: 'a list naming `transform` and `background-color`, without `all`',
  });

  await ctx.time.seek(200);
  const midF = ctx.matrix(chip).f;
  ctx.expect(midF > MID_MOVE_MIN && midF < MID_MOVE_MAX, {
    message: 'At 200ms the chip is mid-move (halfway through the 400ms rise)',
    hint: '`transform` should already be animating by 200ms — its transition starts with no delay.',
    actual: `translateY(${midF}px) at 200ms`,
    expected: `strictly between ${MID_MOVE_MIN}px and ${MID_MOVE_MAX}px`,
  });
  ctx.expect(ctx.computed(chip, 'background-color') === restingColor, {
    message: 'At 200ms the background color has not started changing yet — it is still waiting out its delay',
    hint: 'The color entry needs a 400ms delay so it waits for the move to finish: `background-color 200ms 400ms`.',
    actual: ctx.computed(chip, 'background-color'),
    expected: `unchanged: ${restingColor}`,
  });

  await ctx.time.seek(500);
  ctx.expectClose(ctx.matrix(chip).f, -12, POSITION_EPSILON_PX, {
    message: 'By 500ms the move has finished — the chip is lifted the full 12px',
    hint: 'The transform transition finishes at 400ms; give it a duration of exactly 400ms.',
  });
  const midColor = ctx.computed(chip, 'background-color');

  await ctx.time.settle();
  const endColor = ctx.computed(chip, 'background-color');
  ctx.expect(midColor !== restingColor && midColor !== endColor, {
    message: 'By 500ms the color fade is mid-change — under way, but not finished',
    hint: 'At 500ms the color transition (400ms delay + 200ms duration = finishes at 600ms) is only halfway through its own 200ms.',
    actual: midColor,
    expected: `something between the resting color (${restingColor}) and the hover color (${endColor})`,
  });
}
