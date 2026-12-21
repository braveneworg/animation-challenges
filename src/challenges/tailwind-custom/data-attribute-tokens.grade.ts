import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const ENTER_MS = 300;
const EXIT_MS = 250;
const OPACITY_EPSILON = 0.02;
const SCALE_EPSILON = 0.02;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

/** Grades `tailwind-custom/data-attribute-tokens`: open, close, and catch the panel while it is still leaving. */
export async function grade(ctx: GradeContext): Promise<void> {
  const trigger = ctx.query('.trigger');
  const panel = ctx.query('.panel');
  if (trigger === null || !(panel instanceof HTMLElement)) {
    throw new Error('the grader needs the `.trigger` and `.panel` elements from the starter — keep both class names');
  }

  const state = (): string => String(panel.getAttribute('data-state'));
  const animationNamed = (name: string): Animation | undefined =>
    ctx.animations(panel).find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === name);

  ctx.expect(/--animate-pop-exit\s*:/.test(ctx.source('theme.css').replaceAll(CSS_COMMENT, '')), {
    message: 'The theme defines an `--animate-pop-exit` token',
    hint: 'Add `--animate-pop-exit: pop-exit 250ms ease-in both;` inside `@theme`, next to the enter token.',
  });

  await ctx.click(trigger);
  const enter = animationNamed('pop-enter');
  const enterDuration = enter === undefined ? undefined : ctx.timingOf(enter).duration;
  ctx.expect(state() === 'open' && enterDuration === ENTER_MS, {
    message: 'Opening plays `pop-enter` for 300ms',
    hint: 'Keep `data-[state=open]:animate-pop-enter` on the panel, and its token in the theme.',
    actual: enterDuration ?? 'no `pop-enter` animation',
    expected: ENTER_MS,
  });
  await ctx.time.settle();

  await ctx.click(trigger);
  const exit = animationNamed('pop-exit');
  ctx.expect(state() === 'closing' && exit !== undefined, {
    message: 'Closing plays `pop-exit` while `data-state` is "closing"',
    hint: 'Add an `--animate-pop-exit` token with its keyframes, and `data-[state=closing]:animate-pop-exit` on the panel.',
    actual: `data-state is "${state()}", ${exit === undefined ? 'with no `pop-exit` animation' : 'and `pop-exit` is running'}`,
    expected: 'data-state is "closing", and `pop-exit` is running',
  });
  if (exit === undefined) return;

  const exitDuration = ctx.timingOf(exit).duration;
  ctx.expect(exitDuration === EXIT_MS, {
    message: 'The exit takes 250ms',
    hint: 'The duration is part of the token: `pop-exit 250ms ease-in both`.',
    actual: exitDuration,
    expected: EXIT_MS,
  });

  // Just short of the end: at the end itself the script hides the panel and there is nothing to read.
  await ctx.time.seek(EXIT_MS - 1);
  ctx.expectClose(pxNumber(ctx.computed(panel, 'opacity')), 0, OPACITY_EPSILON, {
    message: 'The exit fades the panel out completely',
    hint: 'End the `pop-exit` keyframes at `opacity: 0`.',
  });
  ctx.expectClose(panel.getBoundingClientRect().width / panel.offsetWidth, 0.9, SCALE_EPSILON, {
    message: 'The exit shrinks the panel to 90%',
    hint: 'End the `pop-exit` keyframes at `transform: scale(0.9)`.',
  });

  await ctx.time.settle();
  ctx.expect(state() === 'closed' && ctx.computed(panel, 'display') === 'none', {
    message: 'After the exit, `data-state` is "closed" and the panel is hidden',
    hint: 'The exit must end for the script to continue, so `pop-exit` cannot be `infinite`. Keep `data-[state=closed]:hidden`.',
    actual: `data-state is "${state()}", display is "${ctx.computed(panel, 'display')}"`,
    expected: 'data-state is "closed", display is "none"',
  });
}
