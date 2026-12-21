import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, forEachStep, layoutBox, pxNumber, viewScrollOffset } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;
const MAX_POLLS = 20;

/**
 * Grades `scroll-driven/observer-reveal`. The browser reports intersections on its own schedule, a
 * frame or two after the scroll, so this polls on real frames (`scrollTo` waits for two) and stops
 * as soon as the class appears.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.reveal');
  if (!(card instanceof HTMLElement)) {
    throw new Error('the grader needs the `.reveal` element from the starter markup — keep the class name');
  }
  const opacity = (): number => pxNumber(ctx.computed(card, 'opacity'));
  const isRevealed = (): boolean => card.classList.contains('visible');

  await ctx.scrollTo(0);
  await ctx.scrollTo(0);
  ctx.expect(!isRevealed() && opacity() < OPACITY_EPSILON, {
    message: 'Before you scroll, the card is hidden and has no `visible` class',
    hint: 'Remove `visible` from the HTML. In the observer, check `entry.isIntersecting`: the callback also runs once at the start.',
    actual: `${isRevealed() ? 'has' : 'does not have'} the class, opacity ${opacity()}`,
    expected: 'does not have the class, opacity 0',
  });

  const viewportHeight = ctx.root.ownerDocument.documentElement.clientHeight;
  const centred = viewScrollOffset(layoutBox(card), viewportHeight, 0.5);
  await forEachStep(MAX_POLLS, async () => {
    await ctx.scrollTo(centred);
    return !isRevealed();
  });
  ctx.expect(isRevealed(), {
    message: 'Scrolling the card into view adds the `visible` class',
    hint: 'Call `observer.observe(card)`, and add the class to `entry.target` when `entry.isIntersecting` is true.',
    actual: 'the class was never added',
    expected: 'the class appears shortly after the card does',
  });

  const fade = cssTransitionOn(ctx.animations(card), ['opacity']);
  const duration = fade === null ? undefined : ctx.timingOf(fade).duration;
  ctx.expect(duration === 500, {
    message: 'The card fades in over 500ms',
    hint: 'Keep the transition from the starter stylesheet.',
    actual: duration ?? 'no opacity transition',
    expected: 500,
  });

  await ctx.time.settle();
  ctx.expectClose(opacity(), 1, OPACITY_EPSILON, {
    message: 'The card ends fully opaque',
    hint: 'The `.reveal.visible` rule sets `opacity: 1`.',
  });
  ctx.expectClose(ctx.matrix(card).f, 0, POSITION_EPSILON_PX, {
    message: 'The card has risen into place',
    hint: 'The `.reveal.visible` rule sets `transform: translateY(0)`.',
  });

  await forEachStep(3, () => ctx.scrollTo(0));
  ctx.expect(isRevealed(), {
    message: 'The card stays revealed after you scroll away',
    hint: 'Only add the class, never remove it, and call `observer.unobserve(entry.target)` once it is added.',
  });
}
