import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 2;
const SAMPLED_SHARES = [0, 0.25, 0.5, 1] as const;
const FRAME_METADATA = new Set(['offset', 'computedOffset', 'easing', 'composite']);
const LAYERS = [
  { selector: '.layer-back', name: 'far hills', risePx: 40 },
  { selector: '.layer-front', name: 'near hills', risePx: 120 },
] as const;

/**
 * Grades the measurable half of `scroll-driven/parallax-layers`; the rubric covers how it feels.
 * Never uses `seek` or `settle`, because a scroll timeline is driven by scrolling.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const layers = LAYERS.map(({ selector, name, risePx }) => {
    const el = ctx.query(selector);
    if (el === null) {
      throw new Error(`the grader needs the \`${selector}\` element from the starter markup — keep the class name`);
    }
    return { el, name, risePx };
  });
  const root = ctx.root.ownerDocument.documentElement;
  const maxScroll = root.scrollHeight - root.clientHeight;

  await ctx.scrollTo(0);
  const restingTops = layers.map(({ el }) => ctx.computed(el, 'top'));

  for (const { el, name } of layers) {
    const timeline = ctx.computed(el, 'animation-timeline');
    ctx.expect(timeline.startsWith('scroll('), {
      message: `The ${name} run on a \`scroll()\` timeline`,
      hint: 'Add `animation-timeline: scroll(root);` after the `animation` shorthand, which would reset it.',
      actual: timeline,
      expected: 'scroll(root)',
    });

    const animated = new Set(
      ctx
        .animations(el)
        .flatMap((animation) => ctx.keyframesOf(animation).flatMap((frame) => Object.keys(frame)))
        .filter((key) => !FRAME_METADATA.has(key)),
    );
    ctx.expect(animated.size === 1 && animated.has('transform'), {
      message: `The keyframes of the ${name} animate \`transform\` and nothing else`,
      hint: 'Move the layers with `transform: translateY(…)`. Animating `top` brings the layout work back.',
      actual: [...animated].join(', ') || 'no keyframes',
      expected: 'transform',
    });
  }

  await forEachStep(SAMPLED_SHARES.length, async (step) => {
    const share = SAMPLED_SHARES[step];
    if (share === undefined) return;
    await ctx.scrollTo(maxScroll * share);
    layers.forEach(({ el, name, risePx }, index) => {
      ctx.expectClose(-ctx.matrix(el).f, risePx * share, POSITION_EPSILON_PX, {
        message: `${share * 100}% of the way down the page, the ${name} have risen ${risePx * share}px`,
        hint: `Rise ${risePx}px over the full page, with \`linear\` timing. If they never move, use \`scroll(root)\`: the hero is a scroll container too.`,
      });
      ctx.expect(ctx.computed(el, 'top') === restingTops[index], {
        message: `${share * 100}% of the way down the page, the \`top\` of the ${name} has not changed`,
        hint: 'Remove the scroll listener from index.ts.',
        actual: ctx.computed(el, 'top'),
        expected: restingTops[index],
      });
    });
  });
}
