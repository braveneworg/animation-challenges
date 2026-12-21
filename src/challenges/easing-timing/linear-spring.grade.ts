import { springOffset } from '@/sandbox/damped-spring';
import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, forEachStep } from '@/sandbox/grader-utils';

const DISTANCE_PX = 200;
const DURATION_MS = 800;
const FEWEST_STOPS = 14;
/** Straight lines between 17 stops are up to 8px away from the curve. */
const EPSILON_PX = 12;
/** The spring behind the formula in the brief: it swings at 12.29 per second, and decays at 7. */
const SPRING = { stiffness: 7 ** 2 + 12.29 ** 2, damping: 14 };

/**
 * Grades the measurable part of `easing-timing/linear-spring`: the easing, and the place of the card
 * every 25ms, next to that of the real spring. Whether it feels right is for the rubric.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.launch');
  const card = ctx.query('.card');
  if (button === null || card === null) {
    throw new Error('the grader needs the `.launch` button and the `.card` — keep the class names');
  }
  await ctx.click(button);
  const transition = cssTransitionOn(ctx.animations(card), ['transform', 'translate']);
  ctx.expect(transition !== null, {
    message: 'Launch starts a transition of the card',
    hint: 'Keep `transition: transform 800ms …` on `.card`, and change only the easing.',
  });
  if (transition === null) return;

  const { duration, easing = '' } = transition.effect?.getTiming() ?? {};
  ctx.expect(duration === DURATION_MS, {
    message: 'The transition takes 800ms',
    hint: 'The stops describe a spring of 0.8 seconds, so the duration has to be the same.',
    actual: `${String(duration)}ms`,
    expected: '800ms',
  });
  const stops = easing.startsWith('linear(') ? easing.split(',').length : 0;
  ctx.expect(stops >= FEWEST_STOPS, {
    message: 'The easing is a `linear()` with at least 14 stops',
    hint: 'Work out the formula from the brief every 0.05 seconds, and list the results: `linear(0, …, 1)`.',
    actual: stops === 0 ? easing : `${stops} stops`,
    expected: 'linear(…) with 14 stops or more',
  });

  const place = (): number => {
    const translate = ctx.computed(card, 'translate');
    return ctx.matrix(card).e + (translate === 'none' ? 0 : Number.parseFloat(translate));
  };
  let farthest = 0;
  let largestMiss = 0;
  let lowestAfterPeak = Number.POSITIVE_INFINITY;
  await forEachStep(DURATION_MS / 25, async (step) => {
    await ctx.time.seek(step * 25);
    const spring = DISTANCE_PX + springOffset(SPRING, { offset: -DISTANCE_PX, velocity: 0 }, (step * 25) / 1000);
    largestMiss = Math.max(largestMiss, Math.abs(place() - spring));
    if (place() > farthest) {
      farthest = place();
      lowestAfterPeak = Number.POSITIVE_INFINITY;
    }
    lowestAfterPeak = Math.min(lowestAfterPeak, place());
  });
  ctx.expect(largestMiss <= EPSILON_PX, {
    message: 'At any moment, the card is where the spring in the brief would be',
    hint: 'The steps in time have to be equal: 0, 0.05, 0.1, and so on up to 0.8. That makes 17 stops. A loop that adds 0.05 each time can miss the last one.',
    actual: `up to ${largestMiss.toFixed(0)}px away`,
    expected: `at most ${EPSILON_PX}px`,
  });
  ctx.expect(Math.abs(farthest - 233) <= 4 && lowestAfterPeak < DISTANCE_PX - 2, {
    message: 'The card shoots about 33px past its place, and comes back a little too far',
    hint: 'The highest stop is about 1.17, and some of the later ones are below 1.',
    actual: `${(farthest - DISTANCE_PX).toFixed(0)}px past it, then back to ${lowestAfterPeak.toFixed(0)}px`,
    expected: 'about 33px past it, then back to about 194px',
  });

  await ctx.time.seek(DURATION_MS - 0.01);
  const last = place();
  await ctx.time.settle();
  ctx.expect(Math.abs(last - DISTANCE_PX) <= 0.5 && Math.abs(place() - DISTANCE_PX) <= 0.5, {
    message: 'The card comes to rest at 200px, without a jerk at the end',
    hint: 'The last stop has to be exactly 1.',
    actual: `${last.toFixed(1)}px just before the end, then ${place().toFixed(1)}px`,
    expected: '200px both times',
  });
}
