import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const REVEAL_PROPERTIES = [['opacity'], ['translate', 'transform']] as const;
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
  const expectTransitions = (action: string): void => {
    for (const properties of REVEAL_PROPERTIES) {
      const transition = cssTransitionOn(ctx.animations(panel), properties);
      const duration = transition === null ? undefined : ctx.timingOf(transition).duration;
      ctx.expect(duration === 300, {
        message: `${action} starts a 300ms transition on the panel's \`${properties[0]}\``,
        hint: 'Put `transition duration-300` on the panel itself, not behind a variant, and add `data-[state=open]:opacity-100 data-[state=open]:translate-y-0`.',
        actual: duration ?? 'no transition',
        expected: 300,
      });
    }
  };

  await ctx.time.settle();
  const closedTop = panel.getBoundingClientRect().top;
  ctx.expectClose(opacity(), 0, OPACITY_EPSILON, {
    message: 'While closed, the panel is transparent',
    hint: 'Keep `opacity-0` as the base class: it describes the closed look.',
  });

  await ctx.click(trigger);
  expectState('open');

  expectTransitions('Opening');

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
  expectTransitions('Closing');
  await ctx.time.settle();
  ctx.expectClose(opacity(), 0, OPACITY_EPSILON, {
    message: 'Once closed, the panel is transparent again',
    hint: 'Only the `data-[state=open]:` classes may make it visible.',
  });
}
