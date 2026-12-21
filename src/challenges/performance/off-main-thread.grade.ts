import { countFrameRequests } from '@/sandbox/frame-requests';
import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const ROW_COUNT = 30;
const PERIOD_MS = 1200;
const STEP_MS = 40;
const OPACITY_EPSILON = 0.02;
const FRAME_METADATA = new Set(['offset', 'computedOffset', 'easing', 'composite']);

/**
 * Grades `performance/off-main-thread`. "No frame loop" is checked by its effect: a loop has to
 * write inline styles, and CSS animations never do. The pulse is endless, so nothing here waits for
 * it to settle.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const rows = ctx.queryAll('.row');
  if (rows.length !== ROW_COUNT) {
    throw new Error(`the grader needs the ${ROW_COUNT} \`.row\` elements from the starter markup — keep all of them`);
  }

  const frameRequests = countFrameRequests(window);
  await ctx.time.stepFrames(10);
  frameRequests.stop();

  const pulses = rows.map((row) => {
    const [only, ...others] = ctx.animations(row);
    return only instanceof CSSAnimation && others.length === 0 ? only : undefined;
  });
  const matching = pulses.filter((pulse) => {
    if (pulse === undefined) return false;
    const { duration, iterations } = ctx.timingOf(pulse);
    return duration === PERIOD_MS && iterations === Infinity;
  }).length;
  ctx.expect(matching === ROW_COUNT, {
    message: 'Every row runs one endless 1200ms CSS animation, and nothing else',
    hint: 'Put `animation: pulse 1200ms ease-in-out infinite;` on `.row`.',
    actual: `${matching} of ${ROW_COUNT} rows`,
    expected: `${ROW_COUNT} of ${ROW_COUNT} rows`,
  });

  const animated = new Set(
    pulses
      .flatMap((pulse) => (pulse === undefined ? [] : ctx.keyframesOf(pulse)))
      .flatMap((frame) => Object.keys(frame))
      .filter((key) => !FRAME_METADATA.has(key)),
  );
  ctx.expect(animated.size === 1 && animated.has('opacity'), {
    message: 'The animation touches only `opacity`',
    hint: 'One keyframe is enough: `@keyframes pulse { 50% { opacity: 0.4; } }`.',
    actual: [...animated].join(', ') || 'no keyframes',
    expected: 'opacity',
  });

  const delays = pulses.map((pulse) => (pulse === undefined ? Number.NaN : (ctx.timingOf(pulse).delay ?? Number.NaN)));
  const positions = rows.map((row) => pxNumber(ctx.computed(row, '--i')));
  const isStepped = (values: readonly number[], step: number): boolean =>
    values.slice(1).every((value, index) => Math.abs(value - (values[index] ?? Number.NaN) - step) < 0.01);
  ctx.expect(isStepped(delays, STEP_MS), {
    message: 'Each row starts 40ms after the one above it',
    hint: 'Use `animation-delay: calc(var(--i, 0) * 40ms);` on `.row`.',
    actual: `${delays.slice(0, 4).join('ms, ')}ms, …`,
    expected: '40ms more on every row',
  });
  ctx.expect(isStepped(positions, 1), {
    message: 'Each row has its position in `--i`',
    hint: "In index.ts, call `row.style.setProperty('--i', String(index))` on every row.",
    actual: `${positions.slice(0, 4).join(', ')}, …`,
    expected: 'one more on every row',
  });

  const written = rows.filter((row) => row instanceof HTMLElement && row.style.opacity !== '').length;
  ctx.expect(written === 0 && frameRequests.count() === 0, {
    message: 'The frame loop is gone, and the script never writes `opacity`',
    hint: 'Delete the loop. All that index.ts still has to set is `--i`.',
    actual: `${written} row(s) with an inline opacity, ${frameRequests.count()} frame request(s) in 10 frames`,
    expected: 'none of either',
  });

  const [first] = rows;
  const [firstDelay = Number.NaN] = delays;
  if (first === undefined || Number.isNaN(firstDelay)) return;
  // The start of a round, in the animation's own time. A negative delay starts it part-way through,
  // and an animation has no effect before its time 0, so use the first round that starts after that.
  const roundStart = ((firstDelay % PERIOD_MS) + PERIOD_MS) % PERIOD_MS;
  const opacityAt = async (ms: number): Promise<number> => {
    await ctx.time.seek(roundStart + ms);
    return pxNumber(ctx.computed(first, 'opacity'));
  };
  // Just short of the end: at exactly 1200ms the next round has begun.
  const opacities = [await opacityAt(0), await opacityAt(PERIOD_MS / 2), await opacityAt(PERIOD_MS - 1)];
  const expected = [1, 0.4, 1];
  ctx.expect(
    opacities.every((opacity, index) => Math.abs(opacity - (expected[index] ?? 0)) <= OPACITY_EPSILON),
    {
      message: 'Each pulse goes from full opacity down to 0.4 half-way, and back',
      hint: 'One keyframe is enough: `50% { opacity: 0.4; }`. The browser fills in both ends.',
      actual: opacities.map((opacity) => opacity.toFixed(2)).join(', '),
      expected: expected.join(', '),
    },
  );
}
