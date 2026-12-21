import type { GradeContext } from '@/sandbox/grade-context';

const SCALE_EPSILON = 0.02;

/**
 * Grades `scroll-driven/scroll-fallback` in a browser that supports scroll timelines, so only the
 * native branch can be exercised. Never uses `seek` or `settle`, because the timeline is driven by
 * scrolling.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const bar = ctx.query('.progress');
  if (bar === null) {
    throw new Error('the grader needs the `.progress` element from the starter markup — keep the class name');
  }
  const root = ctx.root.ownerDocument.documentElement;

  ctx.expect(root.dataset['scrollDriver'] === 'native', {
    message: 'This browser supports scroll timelines, and `data-scroll-driver` says so',
    hint: "Set `document.documentElement.dataset.scrollDriver` from `CSS.supports('animation-timeline: scroll()')`.",
    actual: root.dataset['scrollDriver'] ?? 'not set',
    expected: 'native',
  });
  const timeline = ctx.computed(bar, 'animation-timeline');
  ctx.expect(timeline.startsWith('scroll('), {
    message: 'The bar runs on a `scroll()` timeline',
    hint: 'Inside `@supports (animation-timeline: scroll()) { … }`, add `animation-timeline: scroll(root);` after the `animation` shorthand.',
    actual: timeline,
    expected: 'scroll(root)',
  });

  const maxScroll = root.scrollHeight - root.clientHeight;
  const drawnAt = async (progress: number): Promise<number> => {
    await ctx.scrollTo(maxScroll * progress);
    return ctx.matrix(bar).a;
  };
  ctx.expectClose(await drawnAt(0), 0, SCALE_EPSILON, {
    message: 'At the top of the page the bar is empty',
    hint: 'The first keyframe is `transform: scaleX(0)`.',
  });
  ctx.expectClose(await drawnAt(0.5), 0.5, SCALE_EPSILON, {
    message: 'Half-way down the bar is half full',
    hint: 'Use `linear` timing, so the bar matches the scroll position.',
  });
  ctx.expectClose(await drawnAt(1), 1, SCALE_EPSILON, {
    message: 'At the bottom the bar is full',
    hint: 'The last keyframe is `transform: scaleX(1)`.',
  });

  const inlineStyle = bar.getAttribute('style') ?? '';
  ctx.expect(inlineStyle === '', {
    message: 'The script leaves the bar alone when the browser can drive it',
    hint: 'Install the scroll listener, and make the first `updateBar()` call, only in the fallback case.',
    actual: inlineStyle,
    expected: 'no inline style',
  });
}
