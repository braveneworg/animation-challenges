import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 2;
const STILL_EPSILON_PX = 0.5;
const OPACITY_EPSILON = 0.02;
const LAYERS = [
  { selector: '.layer-back', name: 'far hills', risePx: 20 },
  { selector: '.layer-front', name: 'near hills', risePx: 60 },
] as const;

/**
 * Grades the measurable half of `accessibility/calm-parallax`; the rubric covers how it looks. The
 * scroll-driven version is never settled. The calm version runs on the ordinary clock, so it is.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const layerOf = (selector: string): Element => {
    const el = ctx.query(selector);
    if (el === null) {
      throw new Error(`the grader needs the \`${selector}\` element from the starter markup — keep the class name`);
    }
    return el;
  };
  const scrollHalfway = (): Promise<void> => {
    const root = ctx.root.ownerDocument.documentElement;
    return ctx.scrollTo((root.scrollHeight - root.clientHeight) / 2);
  };
  /** Where the layer is drawn inside its hero. The page itself scrolls, so the viewport is no reference. */
  const drawnTop = (selector: string): number =>
    layerOf(selector).getBoundingClientRect().top - layerOf('.hero').getBoundingClientRect().top;

  await ctx.setReducedMotion(false);
  await scrollHalfway();
  for (const { selector, name, risePx } of LAYERS) {
    ctx.expectClose(ctx.matrix(layerOf(selector)).f, -risePx, POSITION_EPSILON_PX, {
      message: `With no preference set, the ${name} have risen ${risePx}px half-way down the page`,
      hint: 'Leave the default rules alone. Put the calm version inside the media query.',
    });
  }

  await ctx.setReducedMotion(true);
  await ctx.scrollTo(0);
  const hasLeftScrollTimeline = LAYERS.every(({ selector }) =>
    ctx.animations(layerOf(selector)).every(({ timeline }) => timeline instanceof DocumentTimeline),
  );
  ctx.expect(hasLeftScrollTimeline, {
    message: 'With reduced motion, neither layer is driven by scrolling',
    hint: 'Inside `@media (prefers-reduced-motion: reduce)`, use the `animation` shorthand. It resets `animation-timeline`.',
  });
  // A scroll-driven animation cannot be moved to a time, so there is nothing more to measure.
  if (!hasLeftScrollTimeline) return;
  await ctx.time.seek(0);
  for (const { selector, name } of LAYERS) {
    const layer = layerOf(selector);
    const fade = ctx
      .animations(layer)
      .find((animation) => ctx.keyframesOf(animation).some((frame) => 'opacity' in frame));
    const timing = fade === undefined ? undefined : ctx.timingOf(fade);
    ctx.expect(timing?.duration === 400 && timing.iterations === 1, {
      message: `With reduced motion, the ${name} get one 400ms fade`,
      hint: 'Inside `@media (prefers-reduced-motion: reduce)`, give both layers `animation: fade-in 400ms ease-out both;`.',
      actual:
        timing === undefined ? 'no opacity animation' : `${String(timing.duration)}ms, ${timing.iterations} time(s)`,
      expected: '400ms, once',
    });
    ctx.expectClose(pxNumber(ctx.computed(layer, 'opacity')), 0, OPACITY_EPSILON, {
      message: `With reduced motion, the ${name} start transparent`,
      hint: 'Start the fade at `opacity: 0`.',
    });
  }

  await ctx.time.settle();
  const restingTops = LAYERS.map(({ selector }) => drawnTop(selector));
  await scrollHalfway();
  LAYERS.forEach(({ selector, name }, index) => {
    ctx.expectClose(drawnTop(selector), restingTops[index] ?? Number.NaN, STILL_EPSILON_PX, {
      message: `With reduced motion, scrolling does not move the ${name}`,
      hint: 'Use the `animation` shorthand in the media query. It resets `animation-timeline`, which takes the layer off the scroll timeline.',
    });
    ctx.expectClose(pxNumber(ctx.computed(layerOf(selector), 'opacity')), 1, OPACITY_EPSILON, {
      message: `With reduced motion, the ${name} end fully opaque`,
      hint: 'End the fade at the layer’s own opacity.',
    });
  });
}
