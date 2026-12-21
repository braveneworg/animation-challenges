import type { GradeContext } from '@/sandbox/grade-context';

const SCALE_EPSILON = 0.02;

/**
 * Grades `scroll-driven/scroll-fallback` twice: as it is, and again with `CSS.supports` answering no,
 * which is how the script sees an older browser. The stylesheet cannot be fooled that way, so the
 * second pass reads what the script does and not what is drawn. Never uses `seek` or `settle`,
 * because the timeline is driven by scrolling.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const findBar = (): Element => {
    const found = ctx.query('.progress');
    if (found === null) {
      throw new Error('the grader needs the `.progress` element from the starter markup — keep the class name');
    }
    return found;
  };
  const bar = findBar();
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

  const isGuarded = ctx
    .cssRules()
    .some((rule) => rule instanceof CSSSupportsRule && rule.conditionText.includes('animation-timeline'));
  ctx.expect(isGuarded, {
    message: 'The stylesheet asks the same question, with `@supports`',
    hint: 'Without `@supports (animation-timeline: scroll())`, an older browser keeps the `animation` and drops the timeline, and the bar is stuck at full width.',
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

  const nativeSupports = CSS.supports;
  CSS.supports = (...args: readonly string[]): boolean =>
    !args.join(':').includes('animation-timeline') && Reflect.apply(nativeSupports, CSS, args) === true;
  try {
    delete root.dataset['scrollDriver'];
    await ctx.setReducedMotion(false); // Mounts the submission again, so the detection runs again.
    await ctx.scrollTo(0);
    await ctx.scrollTo(maxScroll / 2);
    ctx.expect(root.dataset['scrollDriver'] === 'fallback', {
      message: 'When `CSS.supports` says no, `data-scroll-driver` is `fallback`',
      hint: 'Use the answer from `CSS.supports` instead of a fixed value.',
      actual: root.dataset['scrollDriver'] ?? 'not set',
      expected: 'fallback',
    });
    ctx.expectClose(scaleSetByScript(findBar()), 0.5, SCALE_EPSILON, {
      message: 'When `CSS.supports` says no, the scroll listener drives the bar',
      hint: 'Keep `updateBar` from the starter, and install it as a scroll listener in the fallback case.',
    });
  } finally {
    CSS.supports = nativeSupports;
  }
}

/** The scale in the bar's inline style, or `NaN` when the script has not set one. */
function scaleSetByScript(bar: Element): number {
  const transform = bar instanceof HTMLElement ? bar.style.transform : '';
  return transform === '' ? Number.NaN : new DOMMatrix(transform).a;
}
