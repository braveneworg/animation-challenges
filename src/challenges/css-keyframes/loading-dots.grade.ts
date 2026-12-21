import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.05;
const PEAK_OPACITY = 1.0;
const TROUGH_OPACITY = 0.5;
const EXPECTED_DOT_COUNT = 3;
const SORTED_DELAYS_MS = [-600, -300, 0];

function findFadeAnimation(ctx: GradeContext, dot: Element): Animation | null {
  return (
    ctx.animations(dot).find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'fade') ??
    null
  );
}

/**
 * Grades `css-keyframes/loading-dots`: three dots share one `@keyframes fade` (linear, 900ms,
 * infinite), phase-shifted by negative `animation-delay` values of 0ms, -300ms, -600ms so they are
 * never in unison. Never settled — the animation is infinite.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const dots = ctx.queryAll('.dot');
  if (dots.length !== EXPECTED_DOT_COUNT) {
    throw new Error(
      `the grader needs exactly ${EXPECTED_DOT_COUNT} \`.dot\` elements from the starter markup — found ${dots.length}`,
    );
  }

  const animations = dots.map((dot) => findFadeAnimation(ctx, dot));
  ctx.expect(
    animations.every((animation) => animation !== null),
    {
      message: 'All three dots are playing a `fade` animation',
      hint: 'Keep `animation: fade 900ms linear infinite;` on every `.dot`.',
      actual: `${animations.filter((animation) => animation !== null).length} of ${EXPECTED_DOT_COUNT} found`,
      expected: `${EXPECTED_DOT_COUNT} CSS animations named \`fade\``,
    },
  );

  ctx.expect(
    animations.every((animation) => animation !== null && ctx.timingOf(animation).duration === 900),
    {
      message: 'Every dot runs one 900ms cycle',
      hint: 'Keep `900ms` in the `animation` shorthand on every dot.',
    },
  );
  ctx.expect(
    dots.every((dot) => ctx.computed(dot, 'animation-timing-function') === 'linear'),
    {
      message: 'Every dot eases linearly, so its opacity at any phase is exactly predictable',
      hint: 'Keep `linear` in the `animation` shorthand on every dot.',
    },
  );

  const delays = animations.map((animation) => {
    if (animation === null) return Number.NaN;
    const { delay } = ctx.timingOf(animation);
    return typeof delay === 'number' ? delay : Number.NaN;
  });
  const sortedDelays = [...delays].sort((a, b) => a - b);
  const delaysMatch = sortedDelays.every((delay, index) => delay === SORTED_DELAYS_MS[index]);
  ctx.expect(delaysMatch, {
    message: 'The three `animation-delay` values are exactly 0ms, -300ms, and -600ms (in some order)',
    hint: 'Target the 2nd and 3rd dots with `:nth-child()` and give them NEGATIVE delays: `-300ms`, `-600ms`.',
    actual: `[${sortedDelays.join(', ')}]`,
    expected: `[${SORTED_DELAYS_MS.join(', ')}]`,
  });

  ctx.expect(
    animations.every((animation) => animation !== null && ctx.timingOf(animation).iterations === Infinity),
    {
      message: 'Every dot loops forever',
      hint: 'Keep `infinite` in the `animation` shorthand on every dot.',
    },
  );

  await ctx.time.seek(450);
  const opacities = dots.map((dot) => pxNumber(ctx.computed(dot, 'opacity')));
  const atPeak = opacities.filter((opacity) => Math.abs(opacity - PEAK_OPACITY) <= OPACITY_EPSILON).length;
  const atTrough = opacities.filter((opacity) => Math.abs(opacity - TROUGH_OPACITY) <= OPACITY_EPSILON).length;

  ctx.expect(atPeak === 1, {
    message: 'At 450ms, exactly one dot is at its peak (opacity 1.0) — the delay-0 dot',
    hint: 'If every dot reads the same opacity here, they share the same `animation-delay`.',
    actual: `${atPeak} of ${EXPECTED_DOT_COUNT} dots near opacity 1.0 — readings: [${opacities.join(', ')}]`,
    expected: '1',
  });
  ctx.expect(atTrough === 2, {
    message: 'At 450ms, the other two dots are both at opacity ≈0.5 — a third of a cycle apart from the peak',
    hint: 'At this instant the -300ms and -600ms dots are five-sixths and one-sixth of the way through their cycles, equally far from the peak.',
    actual: `${atTrough} of ${EXPECTED_DOT_COUNT} dots near opacity 0.5 — readings: [${opacities.join(', ')}]`,
    expected: '2',
  });
}
