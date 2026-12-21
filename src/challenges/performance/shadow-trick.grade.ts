import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const PSEUDO_ELEMENTS = ['::after', '::before'] as const;
const OPACITY_EPSILON = 0.02;

/**
 * Grades `performance/shadow-trick`. Uses `getComputedStyle` directly, because `ctx.computed` does
 * not take a pseudo-element. Either pseudo-element is accepted.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.float');
  if (card === null) {
    throw new Error('the grader needs the `.float` element from the starter markup — keep the class name');
  }

  const pseudo = PSEUDO_ELEMENTS.find((name) => {
    const style = getComputedStyle(card, name);
    return style.content !== 'none' && style.boxShadow !== 'none';
  });
  ctx.expect(pseudo !== undefined, {
    message: 'A pseudo-element holds a shadow of its own',
    hint: "Add `.float::after` with `content: ''`, `position: absolute`, `inset: 0` and the deep `box-shadow`.",
    actual: 'no pseudo-element with a box-shadow',
    expected: '`::after` with a box-shadow',
  });
  const pseudoOpacity = (): number =>
    pseudo === undefined ? Number.NaN : pxNumber(getComputedStyle(card, pseudo).opacity);
  const ownShadow = (): string => ctx.computed(card, 'box-shadow');

  const restingShadow = ownShadow();
  ctx.expectClose(pseudoOpacity(), 0, OPACITY_EPSILON, {
    message: 'At rest the deep shadow is invisible',
    hint: 'Start the pseudo-element at `opacity: 0`.',
  });

  await ctx.hover(card);
  const fade = cssTransitionOn(
    ctx.animations(card).filter(({ effect }) => effect instanceof KeyframeEffect && effect.pseudoElement === pseudo),
    ['opacity'],
  );
  const duration = fade === null ? undefined : ctx.timingOf(fade).duration;
  ctx.expect(duration === 300, {
    message: 'Hovering starts a 300ms opacity transition on the pseudo-element',
    hint: 'Put `transition: opacity 300ms` on the pseudo-element itself, and `opacity: 1` in `.float:hover::after`.',
    actual: duration ?? 'no opacity transition on the pseudo-element',
    expected: 300,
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
  ctx.expectClose(pseudoOpacity(), 1, OPACITY_EPSILON, {
    message: 'While the card is hovered, the deep shadow is fully visible',
    hint: '`.float:hover::after { opacity: 1; }`',
  });
}
