import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const REVEAL_PROPERTIES = ['opacity', 'transform', 'translate'];
const OFFSET_PX = 8;
const POSITION_EPSILON_PX = 0.5;
const OPACITY_EPSILON = 0.02;

/** Grades `tailwind-basics/data-state-disclosure`: the attribute flips in the starter too, but nothing follows it. */
export async function grade(ctx: GradeContext): Promise<void> {
  const trigger = ctx.query('.trigger');
  const panel = ctx.query('.panel');
  if (trigger === null || panel === null) {
    throw new Error('the grader needs the `.trigger` and `.panel` elements from the starter — keep both class names');
  }

  const opacity = (): number => pxNumber(ctx.computed(panel, 'opacity'));
  const expectState = (expected: string): boolean =>
    ctx.expect(panel.getAttribute('data-state') === expected, {
      message: `Clicking the trigger sets \`data-state\` to "${expected}"`,
      hint: 'The script already does this. Restore `index.ts` with Reset if you changed it.',
      actual: String(panel.getAttribute('data-state')),
      expected,
    });

  // Tailwind compiles after the markup appears, so on load the element transitions INTO its resting look.
  await ctx.time.settle();
  const closedTop = panel.getBoundingClientRect().top;
  ctx.expectClose(opacity(), 0, OPACITY_EPSILON, {
    message: 'While closed, the panel is transparent',
    hint: 'Keep `opacity-0` as the base class: it describes the closed look.',
  });

  await ctx.click(trigger);
  expectState('open');

  const transition = cssTransitionOn(ctx.animations(panel), REVEAL_PROPERTIES);
  ctx.expect(transition !== null, {
    message: 'Opening starts a transition on the panel',
    hint: 'Add `transition duration-300 data-[state=open]:opacity-100 data-[state=open]:translate-y-0` to the panel.',
    actual: 'the attribute changed but the panel did not react',
    expected: 'a transition on opacity and translate',
  });
  if (transition === null) return;

  const duration = ctx.timingOf(transition).duration;
  ctx.expect(duration === 300, {
    message: 'The change takes 300ms',
    hint: 'Add `duration-300` to the panel.',
    actual: duration,
    expected: 300,
  });

  await ctx.time.settle();
  ctx.expectClose(opacity(), 1, OPACITY_EPSILON, {
    message: 'While open, the panel is fully visible',
    hint: 'Add `data-[state=open]:opacity-100`.',
  });
  ctx.expectClose(panel.getBoundingClientRect().top - closedTop, OFFSET_PX, POSITION_EPSILON_PX, {
    message: 'Opening slides the panel down 8px into place',
    hint: 'Rest at `-translate-y-2` (8px up) and add `data-[state=open]:translate-y-0`.',
  });

  await ctx.click(trigger);
  expectState('closed');
  ctx.expect(cssTransitionOn(ctx.animations(panel), REVEAL_PROPERTIES) !== null, {
    message: 'Closing is animated too',
    hint: 'Put `transition` on the panel itself, not behind `data-[state=open]:`, so it applies in both directions.',
  });
  await ctx.time.settle();
  ctx.expectClose(opacity(), 0, OPACITY_EPSILON, {
    message: 'Once closed, the panel is transparent again',
    hint: 'Only the `data-[state=open]:` classes may make it visible.',
  });
}
