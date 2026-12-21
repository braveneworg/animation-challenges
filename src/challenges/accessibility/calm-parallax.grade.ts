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
  /**
   * Where the layer is drawn inside its hero, and how large. The page itself scrolls, so the
   * viewport is no reference.
   */
  const drawnBox = (selector: string): readonly number[] => {
    const box = layerOf(selector).getBoundingClientRect();
    const hero = layerOf('.hero').getBoundingClientRect();
    return [box.left - hero.left, box.top - hero.top, box.width, box.height];
  };

  await ctx.setReducedMotion(false);
  await ctx.scrollTo(0);
  const topsBefore = LAYERS.map(({ selector }) => ctx.matrix(layerOf(selector)).f);
  await scrollHalfway();
  LAYERS.forEach(({ selector, name, risePx }, index) => {
    const risen = (topsBefore[index] ?? Number.NaN) - ctx.matrix(layerOf(selector)).f;
    ctx.expectClose(risen, risePx, POSITION_EPSILON_PX, {
      message: `With no preference set, the ${name} rise ${risePx}px on the way to the middle of the page`,
      hint: 'Leave the default rules alone. Put the calm version inside the media query.',
    });
  });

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
  const boxesAtStart = LAYERS.map(({ selector }) => drawnBox(selector));
  for (const { selector, name } of LAYERS) {
    const layer = layerOf(selector);
    const fade = ctx
      .animations(layer)
      .find((animation) => ctx.keyframesOf(animation).some((frame) => 'opacity' in frame));
    const timing = fade === undefined ? undefined : ctx.timingOf(fade);
    ctx.expect(ctx.animations(layer).length === 1 && timing?.duration === 400 && timing.iterations === 1, {
      message: `With reduced motion, the ${name} get one 400ms fade and no other animation`,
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

  await ctx.time.seek(200);
  const boxesMidway = LAYERS.map(({ selector }) => drawnBox(selector));
  await ctx.time.settle();
  await scrollHalfway();
  LAYERS.forEach(({ selector, name }, index) => {
    const start = boxesAtStart[index] ?? [];
    const isStill = [boxesMidway[index] ?? [], drawnBox(selector)].every((box) =>
      box.every((value, side) => Math.abs(value - (start[side] ?? Number.NaN)) <= STILL_EPSILON_PX),
    );
    ctx.expect(isStill, {
      message: `With reduced motion, the ${name} stay where they are, while they fade in and while you scroll`,
      hint: 'Change only `opacity` in the fade. The `animation` shorthand also takes the layer off the scroll timeline.',
    });
    ctx.expectClose(pxNumber(ctx.computed(layerOf(selector), 'opacity')), 1, OPACITY_EPSILON, {
      message: `With reduced motion, the ${name} end fully opaque`,
      hint: 'End the fade at the layer’s own opacity.',
    });
  });
}
