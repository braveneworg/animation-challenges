import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 1;
const NO_SNAP_EPSILON_PX = 2;
const MID_FLIGHT_MIN_PX = 40;
const MID_FLIGHT_MAX_PX = 200;

function durationOf(ctx: GradeContext, animation: Animation | null): number | null {
  if (animation === null) return null;
  const { duration } = ctx.timingOf(animation);
  return typeof duration === 'number' ? duration : null;
}

/**
 * Grades `css-transitions/mid-flight-reverse`. Mirrors `interruption-state/reversible-hover`'s
 * two-phase shape (a full round trip, then a mid-flight interruption), adapted for asymmetric
 * durations: opening is a 600ms transition, closing is 300ms. The "no snap" proof is mechanical: the
 * freshly retargeted return transition, scrubbed to ITS time zero, must read the exact position the
 * drawer was interrupted at. The starter uses a `@keyframes` animation instead of a transition, which
 * cannot retarget at all — it is dropped outright the instant hover ends.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const cabinet = ctx.query('.cabinet');
  const drawer = ctx.query('.drawer');
  if (cabinet === null || drawer === null) {
    throw new Error(
      'the grader needs the `.cabinet` and `.drawer` elements from the starter markup — keep the class names',
    );
  }

  // Phase 1: a full round trip confirms the transition (not animation) and its open duration.
  await ctx.hover(cabinet);
  const opening = cssTransitionOn(ctx.animations(drawer), ['transform']);
  ctx.expect(opening !== null, {
    message: 'Hovering starts a CSS transition on `transform` (not a `@keyframes` animation)',
    hint: '`@keyframes` animations do not retarget on interruption — this needs to be a `transition`.',
    actual:
      ctx.animations(drawer).length === 0
        ? 'no animations after hover'
        : 'animations on other properties, or a CSSAnimation, only',
    expected: 'a CSS transition on transform',
  });
  const openingDuration = durationOf(ctx, opening);
  ctx.expect(openingDuration === 600, {
    message: 'Opening runs over exactly 600ms',
    hint: 'Declare `transition: transform 600ms ease-out;` on `.cabinet:hover .drawer`.',
    actual: openingDuration === null ? 'no opening transition' : `${openingDuration}ms`,
    expected: '600ms',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(drawer).e, 240, POSITION_EPSILON_PX, {
    message: 'A full, uninterrupted hover opens the drawer 240px',
    hint: 'The hover rule is `transform: translateX(240px)`.',
  });

  await ctx.unhover(cabinet);
  const fullClose = cssTransitionOn(ctx.animations(drawer), ['transform']);
  const fullCloseDuration = durationOf(ctx, fullClose);
  ctx.expect(fullCloseDuration === 300, {
    message: 'A full, uninterrupted close runs over exactly 300ms — a different duration than the open',
    hint: 'Declare `transition: transform 300ms ease-in;` on the resting `.drawer` rule.',
    actual: fullCloseDuration === null ? 'no closing transition' : `${fullCloseDuration}ms`,
    expected: '300ms',
  });
  await ctx.time.settle();

  // Phase 2: interrupt the opening mid-flight.
  await ctx.hover(cabinet);
  await ctx.time.seek(300);
  const midX = ctx.matrix(drawer).e;
  ctx.expect(midX > MID_FLIGHT_MIN_PX && midX < MID_FLIGHT_MAX_PX, {
    message: 'Mid-flight (300ms of the 600ms open), the drawer is part-way out',
    hint: 'Keep the 600ms `ease-out` opening timing from the starter’s intent.',
    actual: `${midX}px at 300ms`,
    expected: `strictly between ${MID_FLIGHT_MIN_PX}px and ${MID_FLIGHT_MAX_PX}px`,
  });

  await ctx.unhover(cabinet);
  const reversal = cssTransitionOn(ctx.animations(drawer), ['transform']);
  ctx.expect(reversal !== null, {
    message: 'Interrupting mid-flight starts a NEW return transition',
    hint: 'With `transition` declared on the resting `.drawer` rule, the browser retargets automatically — no JS needed.',
    actual: reversal === null ? 'no transition after the mid-flight unhover — the drawer likely snapped' : 'found',
    expected: 'a retargeted CSS transition',
  });
  // Not asserted === 300 here: an interrupted transition is reversed with a "reversing shortening
  // factor" (CSS Transitions §Starting of transitions) — its declared duration is proportionally
  // shortened by how far the interrupted transition had progressed, so this one genuinely runs
  // shorter than the full 300ms. The uninterrupted round trip above is where 300ms is checked exactly.
  const reversalDuration = durationOf(ctx, reversal);
  ctx.expect(reversalDuration !== null && reversalDuration > 0 && reversalDuration <= 300, {
    message: 'The return is a bounded, positive-duration transition — never longer than the full 300ms close',
    hint: 'Declare `transition: transform 300ms ease-in;` on the resting `.drawer` rule so the browser has something to retarget into.',
    actual: reversalDuration === null ? 'no return transition' : `${reversalDuration}ms`,
    expected: '> 0ms and ≤ 300ms',
  });

  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(drawer).e, midX, NO_SNAP_EPSILON_PX, {
    message: 'The return starts from exactly where the drawer was interrupted — no snap to either end',
    hint: 'CSS retargets transitions from the CURRENT computed value; if this reads 0, the return was never a transition at all — the `@keyframes` animation was simply discarded when hover ended.',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(drawer).e, 0, POSITION_EPSILON_PX, {
    message: 'After the interrupted reversal, the drawer settles fully closed',
    hint: 'No cleanup required — the retargeted transition finishes at the resting state (`translateX(0)`) on its own.',
  });
}
