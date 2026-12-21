import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const DURATION_MS = 800;
const LENGTH_PX = 28;
const THICKNESS_PX = 12;
const EPSILON_PX = 1;
const SAMPLES = [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1] as const;

/** Grades `svg-animation/offset-path` by comparing the comet with the dashed curve, at seven moments. */
export async function grade(ctx: GradeContext): Promise<void> {
  const sky = ctx.query('.sky');
  const comet = ctx.query('.comet');
  const trail = ctx.query('.trail');
  if (sky === null || comet === null || !(trail instanceof SVGPathElement)) {
    throw new Error('the grader needs `.sky`, `.comet` and the `.trail` path — keep the class names');
  }
  const curve = trail
    .getAttribute('d')
    ?.match(/-?\d+(?:\.\d+)?/g)
    ?.join(' ');
  ctx.expect(curve === '20 100 120 -20 220 100', {
    message: 'The dashed curve is the one from the starter',
    hint: 'Leave the HTML as it is: `M 20 100 Q 120 -20 220 100`.',
    actual: trail.getAttribute('d'),
    expected: 'M 20 100 Q 120 -20 220 100',
  });
  const [animation] = ctx.animations(comet);
  ctx.expect(animation !== undefined && ctx.timingOf(animation).duration === DURATION_MS, {
    message: 'An animation of 800ms moves the comet',
    hint: 'Keep `animation: fly 800ms linear both` on `.comet`.',
    actual: animation === undefined ? 'no animation' : `${String(ctx.timingOf(animation).duration)}ms`,
    expected: '800ms',
  });
  if (animation === undefined) return;

  const origin = sky.getBoundingClientRect();
  const length = trail.getTotalLength();
  const placeOf = () => {
    const { left, top, width, height } = comet.getBoundingClientRect();
    return { x: left + width / 2 - origin.left, y: top + height / 2 - origin.top, width, height };
  };
  // The outline of the comet is the same when it flies backwards, so that is checked by the property.
  const isForwards = /^auto(?: 0deg)?$/.test(ctx.computed(comet, 'offset-rotate'));
  let farthest = 0;
  let worstTurn = 0;
  await forEachStep(SAMPLES.length, async (index) => {
    const progress = SAMPLES[index] ?? 0;
    // Just before the end, the animation is still running. The end itself is checked below.
    await ctx.time.seek(Math.min(progress * DURATION_MS, DURATION_MS - 0.01));
    const target = trail.getPointAtLength(progress * length);
    const [before, after] = [-1, 1].map((step) =>
      trail.getPointAtLength(Math.min(Math.max(progress * length + step, 0), length)),
    );
    const { x, y, width, height } = placeOf();
    farthest = Math.max(farthest, Math.hypot(x - target.x, y - target.y));
    if (before === undefined || after === undefined) return;
    // A box that is turned by some angle needs this much room. The curve gives the angle.
    const run = Math.hypot(after.x - before.x, after.y - before.y);
    const [cos, sin] = [Math.abs(after.x - before.x) / run, Math.abs(after.y - before.y) / run];
    worstTurn = Math.max(
      worstTurn,
      Math.abs(width - (LENGTH_PX * cos + THICKNESS_PX * sin)),
      Math.abs(height - (LENGTH_PX * sin + THICKNESS_PX * cos)),
    );
  });
  ctx.expect(farthest <= EPSILON_PX, {
    message: 'The center of the comet follows the dashed curve at an even speed',
    hint: "Set `offset-path: path('M 20 100 Q 120 -20 220 100')`, and animate `offset-distance` from 0% to 100%, with no `transform`.",
    actual: `up to ${farthest.toFixed(1)}px away from it`,
    expected: `at most ${EPSILON_PX}px`,
  });
  ctx.expect(worstTurn <= EPSILON_PX && isForwards, {
    message: 'The comet points in the direction of the curve',
    hint: 'Leave `offset-rotate` at its default, `auto`.',
    actual: isForwards ? `its outline is up to ${worstTurn.toFixed(1)}px off` : 'it does not fly with its nose first',
    expected: 'the outline of a comet turned along the curve',
  });

  await ctx.time.settle();
  const end = trail.getPointAtLength(length);
  const { x, y } = placeOf();
  ctx.expect(Math.hypot(x - end.x, y - end.y) <= EPSILON_PX, {
    message: 'At the end, the comet stays at the right end of the curve',
    hint: 'Keep the fill mode `both` in the animation.',
    actual: `${x.toFixed(0)}, ${y.toFixed(0)}`,
    expected: `${end.x.toFixed(0)}, ${end.y.toFixed(0)}`,
  });
}
