import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const STEP_MS = 120;
const ITEM_COUNT = 3;
const OPACITY_EPSILON = 0.02;

/** Grades `tailwind-custom/arbitrary-delays`: one shared class has to give each item its own delay. */
export async function grade(ctx: GradeContext): Promise<void> {
  const items = ctx.queryAll('.item');
  if (items.length !== ITEM_COUNT) {
    throw new Error('the grader needs the three `.item` elements from the starter — keep all of them');
  }

  ctx.expect(new Set(items.map((item) => item.className)).size === 1, {
    message: 'All three items carry exactly the same classes',
    hint: 'Let the class read `var(--i)`. Then it can be the same on every item.',
  });

  const entrances = items.map((item) =>
    ctx
      .animations(item)
      .find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'fade-rise'),
  );
  ctx.expect(ctx.hasKeyframesRule('fade-rise') && entrances.every((entrance) => entrance !== undefined), {
    message: 'Every item plays the `fade-rise` entrance',
    hint: 'Keep `animate-fade-rise` on each item, and its token in the theme.',
  });

  items.forEach((_item, index) => {
    const entrance = entrances[index];
    const delay = entrance === undefined ? undefined : ctx.timingOf(entrance).delay;
    ctx.expect(delay === index * STEP_MS, {
      message: `Item ${index + 1} starts after ${index * STEP_MS}ms`,
      hint: 'Add `[animation-delay:calc(var(--i)*120ms)]` to every item, and keep the inline `--i` values.',
      actual: delay,
      expected: index * STEP_MS,
    });
  });

  const last = items[ITEM_COUNT - 1];
  if (last instanceof HTMLElement) {
    last.style.setProperty('--i', '1');
    const delay = pxNumber(ctx.computed(last, 'animation-delay')) * 1000;
    ctx.expect(delay === STEP_MS, {
      message: 'The delay follows `--i`: set the last item to 1, and its delay becomes 120ms',
      hint: 'Compute the delay from `var(--i)` instead of writing the number for each item.',
      actual: delay,
      expected: STEP_MS,
    });
  }

  await ctx.time.settle();
  items.forEach((item, index) => {
    ctx.expectClose(pxNumber(ctx.computed(item, 'opacity')), 1, OPACITY_EPSILON, {
      message: `Item ${index + 1} ends fully visible`,
      hint: 'Keep the `both` fill mode and the final `opacity: 1` in the theme.',
    });
  });
}
