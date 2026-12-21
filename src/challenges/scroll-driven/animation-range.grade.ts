import type { GradeContext } from '@/sandbox/grade-context';
import { layoutBox, pxNumber, viewScrollOffset } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.05;
const POSITION_EPSILON_PX = 1;

/**
 * Grades `scroll-driven/animation-range` by where the reveal happens, not by the text of the
 * property: `cover 0% cover 40%` is the same range written differently. Never uses `seek` or
 * `settle`, because a view timeline is driven by scrolling.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.card');
  if (!(card instanceof HTMLElement)) {
    throw new Error('the grader needs the `.card` element from the starter markup — keep the class name');
  }

  const timeline = ctx.computed(card, 'animation-timeline');
  ctx.expect(timeline.startsWith('view('), {
    message: 'The reveal runs on a `view()` timeline',
    hint: 'Keep `animation-timeline: view();` after the `animation` shorthand.',
    actual: timeline,
    expected: 'view()',
  });

  const rangeEnd = ctx.computed(card, 'animation-range-end');
  ctx.expect(rangeEnd !== 'normal', {
    message: 'The reveal is shortened with `animation-range`',
    hint: 'Leave the keyframes alone, and add `animation-range: entry 0% cover 40%;` after `animation-timeline`.',
    actual: rangeEnd,
    expected: 'cover 40%',
  });

  const viewportHeight = ctx.root.ownerDocument.documentElement.clientHeight;
  const opacityAt = async (progress: number): Promise<number> => {
    await ctx.scrollTo(viewScrollOffset(layoutBox(card), viewportHeight, progress));
    return pxNumber(ctx.computed(card, 'opacity'));
  };

  ctx.expectClose(await opacityAt(0.2), 0.5, OPACITY_EPSILON, {
    message: 'At 20% of the trip the card is about half revealed',
    hint: 'The range starts at `entry 0%` and ends at `cover 40%`, so 20% is its middle.',
  });
  ctx.expectClose(await opacityAt(0.42), 1, OPACITY_EPSILON, {
    message: 'Just past 40% of the trip the card is fully opaque',
    hint: 'End the range at `cover 40%`: `animation-range: entry 0% cover 40%;`, after `animation-timeline`.',
  });
  ctx.expectClose(ctx.matrix(card).f, 0, POSITION_EPSILON_PX, {
    message: 'Just past 40% of the trip the card is in place',
    hint: 'The last keyframe is `transform: translateY(0)`.',
  });
  ctx.expectClose(await opacityAt(0.8), 1, OPACITY_EPSILON, {
    message: 'The card stays fully opaque for the rest of the trip',
    hint: 'Keep the `both` fill mode, which holds the last keyframe after the range ends.',
  });
}
