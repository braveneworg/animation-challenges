import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, forEachStep, layoutBox, pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;
const MAX_POLLS = 20;
const RISE_PX = 24;
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;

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

  ctx.expectClose(ctx.matrix(card).f, RISE_PX, POSITION_EPSILON_PX, {
    message: 'Before it is revealed, the card waits 24px below its place',
    hint: 'Keep `transform: translateY(24px)` in the `.reveal` rule.',
  });
  ctx.expect(/new\s+IntersectionObserver\b/.test(ctx.source('index.ts').replaceAll(COMMENTS, '')), {
    message: 'An `IntersectionObserver` decides when to reveal it',
    hint: 'Create one in index.ts with `new IntersectionObserver(callback, { threshold: 0.2 })`.',
  });

  const viewportHeight = ctx.root.ownerDocument.documentElement.clientHeight;
  const box = layoutBox(card);
  /** Scrolls until `share` of the card, as it is drawn while waiting, is on screen. */
  const showShare = (share: number): Promise<void> =>
    ctx.scrollTo(box.top + RISE_PX - viewportHeight + share * box.height);

  await forEachStep(3, () => showShare(0.1));
  ctx.expect(!isRevealed(), {
    message: 'With a tenth of the card on screen, it is not revealed yet',
    hint: 'Pass `{ threshold: 0.2 }` as the second argument of the observer.',
  });
  await forEachStep(MAX_POLLS, async () => {
    await showShare(0.3);
    return !isRevealed();
  });
  ctx.expect(isRevealed(), {
    message: 'With more than a fifth of the card on screen, it gets the `visible` class',
    hint: 'Call `observer.observe(card)`, use a threshold of 0.2, and add the class to `entry.target` when `entry.isIntersecting` is true.',
    actual: 'the class was never added',
    expected: 'the class appears shortly after',
  });

  for (const property of ['opacity', 'transform']) {
    const transition = cssTransitionOn(ctx.animations(card), [property]);
    const duration = transition === null ? undefined : ctx.timingOf(transition).duration;
    ctx.expect(duration === 500, {
      message: `The reveal has a 500ms transition on \`${property}\``,
      hint: 'Keep both transitions from the starter stylesheet.',
      actual: duration ?? 'no transition',
      expected: 500,
    });
  }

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
