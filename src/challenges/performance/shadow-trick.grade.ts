import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const PSEUDO_ELEMENTS = ['::after', '::before'] as const;
const OPACITY_EPSILON = 0.02;
const SIZE_EPSILON_PX = 2;
const PAINTED_PROPERTIES = ['box-shadow', 'filter'] as const;

/** The largest blur radius in a computed `box-shadow`, whose lengths come as `x y blur spread`. */
function blurOf(shadow: string): number {
  const lengths = [...shadow.matchAll(/(-?[\d.]+)px/g)].map(([, px]) => pxNumber(px ?? ''));
  return Math.max(0, ...lengths.filter((_, index) => index % 4 === 2));
}

/**
 * Grades `performance/shadow-trick`. Uses `getComputedStyle` directly, because `ctx.computed` does
 * not take a pseudo-element. Either pseudo-element is accepted.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.float');
  if (card === null) {
    throw new Error('the grader needs the `.float` element from the starter markup — keep the class name');
  }

  const ownShadow = (): string => ctx.computed(card, 'box-shadow');
  const restingShadow = ownShadow();
  const pseudo = PSEUDO_ELEMENTS.find((name) => {
    const style = getComputedStyle(card, name);
    return style.content !== 'none' && blurOf(style.boxShadow) > blurOf(restingShadow);
  });
  ctx.expect(pseudo !== undefined, {
    message: 'A pseudo-element holds the deep shadow',
    hint: "Add `.float::after` with `content: ''`, `position: absolute`, `inset: 0` and `box-shadow: 0 24px 48px …`.",
    actual: 'no pseudo-element with a softer shadow than the card’s own',
    expected: '`::after` with the 48px shadow',
  });
  const box = getComputedStyle(card, pseudo ?? '::after');
  const isCardSized =
    Math.abs(pxNumber(box.width) - card.clientWidth) <= SIZE_EPSILON_PX &&
    Math.abs(pxNumber(box.height) - card.clientHeight) <= SIZE_EPSILON_PX;
  ctx.expect(isCardSized && box.position === 'absolute', {
    message: 'The pseudo-element lies exactly over the card',
    hint: 'Give it `position: absolute; inset: 0;`. The card already has `position: relative`.',
    actual: `${box.position}, ${box.width} by ${box.height}`,
    expected: `absolute, ${card.clientWidth}px by ${card.clientHeight}px`,
  });
  const deepShadow = (): string => (pseudo === undefined ? '' : getComputedStyle(card, pseudo).boxShadow);
  const restingDeepShadow = deepShadow();
  const pseudoOpacity = (): number =>
    pseudo === undefined ? Number.NaN : pxNumber(getComputedStyle(card, pseudo).opacity);
  ctx.expectClose(pseudoOpacity(), 0, OPACITY_EPSILON, {
    message: 'At rest the deep shadow is invisible',
    hint: 'Start the pseudo-element at `opacity: 0`.',
  });

  await ctx.hover(card);
  const fade = cssTransitionOn(
    ctx.animations(card).filter(({ effect }) => effect instanceof KeyframeEffect && effect.pseudoElement === pseudo),
    ['opacity'],
  );
  const timing = fade === null ? undefined : ctx.timingOf(fade);
  ctx.expect(timing?.duration === 300 && timing.delay === 0, {
    message: 'Hovering starts a 300ms opacity transition on the pseudo-element',
    hint: 'Put `transition: opacity 300ms` on the pseudo-element itself, and `opacity: 1` in `.float:hover::after`.',
    actual:
      timing === undefined
        ? 'no opacity transition on the pseudo-element'
        : `${String(timing.duration)}ms after ${timing.delay}ms`,
    expected: '300ms, at once',
  });
  const repainted = PAINTED_PROPERTIES.filter((property) => cssTransitionOn(ctx.animations(card), [property]) !== null);
  ctx.expect(repainted.length === 0, {
    message: 'No shadow or filter is being animated',
    hint: 'Only `opacity` should have a transition. Everything else is painted once.',
    actual: `a transition on ${repainted.join(', ')}`,
    expected: 'none',
  });

  await ctx.time.seek(150);
  const shadowMidway = ownShadow();
  await ctx.time.settle();
  ctx.expect(shadowMidway === restingShadow && ownShadow() === restingShadow, {
    message: 'The card’s own shadow never changes',
    hint: 'Remove `box-shadow` from the `.float:hover` rule, and its transition from `.float`.',
    actual: `${shadowMidway} at 150ms, ${ownShadow()} at the end`,
    expected: restingShadow,
  });
  ctx.expect(deepShadow() === restingDeepShadow, {
    message: 'The deep shadow itself does not change either, only its opacity',
    hint: 'Give the pseudo-element its final `box-shadow` from the start.',
    actual: deepShadow(),
    expected: restingDeepShadow,
  });
  ctx.expectClose(pseudoOpacity(), 1, OPACITY_EPSILON, {
    message: 'While the card is hovered, the deep shadow is fully visible',
    hint: '`.float:hover::after { opacity: 1; }`',
  });
}
