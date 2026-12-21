import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const REVEAL_PROPERTIES = ['opacity', 'transform', 'translate'];
const OFFSET_PX = 8;
const POSITION_EPSILON_PX = 0.5;
const OPACITY_EPSILON = 0.02;

/**
 * Grades `tailwind-basics/group-hover-reveal`. Only ever hovers the card, never the arrow: that is
 * the whole difference between the starter and a right answer. Movement is read from the element's
 * box because Tailwind v4 emits the individual `translate` property, not `transform`.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.card');
  const arrow = ctx.query('.arrow');
  if (card === null || arrow === null) {
    throw new Error('the grader needs the `.card` and `.arrow` elements from the starter — keep both class names');
  }

  const opacity = (): number => pxNumber(ctx.computed(arrow, 'opacity'));
  // Tailwind compiles after the markup appears, so on load the element transitions INTO its resting look.
  await ctx.time.settle();
  const restingTop = arrow.getBoundingClientRect().top;
  ctx.expectClose(opacity(), 0, OPACITY_EPSILON, {
    message: 'At rest the arrow is invisible',
    hint: 'Keep `opacity-0` on the arrow: it is the resting state.',
  });

  await ctx.hover(card);

  const transition = cssTransitionOn(ctx.animations(arrow), REVEAL_PROPERTIES);
  ctx.expect(transition !== null, {
    message: 'Hovering the card starts a transition on the arrow',
    hint: 'Put `group` on the card, and use `group-hover:` instead of `hover:` on the arrow.',
    actual: 'the arrow did not react to the card being hovered',
    expected: 'a transition on opacity and translate',
  });
  if (transition === null) return;

  const duration = ctx.timingOf(transition).duration;
  ctx.expect(duration === 300, {
    message: 'The reveal takes 300ms',
    hint: 'Keep `transition duration-300` on the arrow.',
    actual: duration,
    expected: 300,
  });

  await ctx.time.seek(150);
  const midOpacity = opacity();
  ctx.expect(midOpacity > 0.05 && midOpacity < 0.95, {
    message: 'Halfway through, the arrow is partly visible',
    hint: 'Without `transition` on the arrow the reveal happens in a single step.',
    actual: midOpacity,
    expected: 'between 0 and 1',
  });

  await ctx.time.settle();
  ctx.expectClose(opacity(), 1, OPACITY_EPSILON, {
    message: 'While the card is hovered, the arrow is fully visible',
    hint: 'Add `group-hover:opacity-100` to the arrow.',
  });
  ctx.expectClose(restingTop - arrow.getBoundingClientRect().top, OFFSET_PX, POSITION_EPSILON_PX, {
    message: 'The arrow slides up 8px into place',
    hint: 'Rest at `translate-y-2` (8px down) and add `group-hover:translate-y-0`.',
  });
}
