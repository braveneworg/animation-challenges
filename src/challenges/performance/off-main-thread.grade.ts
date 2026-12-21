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

  await ctx.time.stepFrames(10);

  const pulses = rows.map((row) => ctx.animations(row).find((animation) => animation instanceof CSSAnimation));
  const matching = pulses.filter((pulse) => {
    if (pulse === undefined) return false;
    const { duration, iterations } = ctx.timingOf(pulse);
    return duration === PERIOD_MS && iterations === Infinity;
  }).length;
  ctx.expect(matching === ROW_COUNT, {
    message: 'Every row runs an endless 1200ms CSS animation',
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

  const lateRows = pulses.filter(
    (pulse, index) => pulse === undefined || ctx.timingOf(pulse).delay !== index * STEP_MS,
  ).length;
  ctx.expect(lateRows === 0, {
    message: 'Each row starts 40ms after the one above it',
    hint: 'Set `--i` on each row in index.ts, and use `animation-delay: calc(var(--i, 0) * 40ms);`.',
    actual: `${lateRows} row(s) with a different delay`,
    expected: '0ms, 40ms, 80ms, and so on',
  });

  const written = rows.filter((row) => /opacity|transform/.test(row.getAttribute('style') ?? '')).length;
  ctx.expect(written === 0, {
    message: 'The script never writes `opacity` on a row',
    hint: 'Delete the frame loop. All that index.ts still has to set is `--i`.',
    actual: `${written} row(s) with an inline opacity or transform`,
    expected: 'none',
  });

  const [first] = rows;
  if (first === undefined) return;
  await ctx.time.seek(PERIOD_MS / 2);
  ctx.expectClose(pxNumber(ctx.computed(first, 'opacity')), 0.4, OPACITY_EPSILON, {
    message: 'Half-way through its pulse, the first row is at 0.4 opacity',
    hint: 'Put `opacity: 0.4` at 50% in the keyframes.',
  });
}
