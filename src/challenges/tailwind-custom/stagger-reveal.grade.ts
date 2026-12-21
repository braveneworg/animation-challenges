import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';

const DURATION_MS = 300;
const STEP_MS = 100;
const RISE_PX = 16;
const EPSILON = 0.03;
const TIMES_MS = [0, 60, 150, 240, 330, 420, 510, 590];

/**
 * Grades `tailwind-custom/stagger-reveal` by comparing every item with where it should be, at eight
 * moments. This covers delay, duration, easing, and what an item looks like before its turn.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const items = ctx.queryAll('.item');
  if (items.length !== 4) throw new Error('the grader needs the four `.item` elements — keep all of them');

  ctx.expect(new Set(items.map((item) => item.className)).size === 1, {
    message: 'All four items have the same classes',
    hint: 'Let the class read `var(--index)`. Then it can be the same on every item.',
  });
  const entrances = items.map((item) => ctx.animations(item)[0]);
  entrances.forEach((entrance, index) => {
    const { duration, delay = Number.NaN } = entrance === undefined ? {} : ctx.timingOf(entrance);
    ctx.expect(duration === DURATION_MS && Math.abs(delay - index * STEP_MS) <= 1, {
      message: `Item ${index + 1} starts after ${index * STEP_MS}ms, and takes 300ms`,
      hint: 'Add `[animation-delay:calc(var(--index)*100ms)]` to every item, and keep `animate-reveal`.',
      actual: entrance === undefined ? 'no animation' : `after ${String(delay)}ms, for ${String(duration)}ms`,
      expected: `after ${index * STEP_MS}ms, for 300ms`,
    });
  });

  const moments: { ms: number; opacities: readonly number[]; tops: readonly number[] }[] = [];
  const tops = (): readonly number[] => items.map((item) => item.getBoundingClientRect().top);
  await forEachStep(TIMES_MS.length, async (step) => {
    const ms = TIMES_MS[step] ?? 0;
    await ctx.time.seek(ms);
    moments.push({ ms, opacities: items.map((item) => pxNumber(ctx.computed(item, 'opacity'))), tops: tops() });
  });
  await ctx.time.settle();
  const places = tops();

  const problems: { waiting: string[]; moving: string[] } = { waiting: [], moving: [] };
  for (const { ms, opacities, tops: topsThen } of moments) {
    items.forEach((_item, index) => {
      const local = (ms - index * STEP_MS) / DURATION_MS;
      const progress = Math.min(Math.max(local, 0), 1);
      const opacity = opacities[index] ?? Number.NaN;
      const lift = (topsThen[index] ?? Number.NaN) - (places[index] ?? Number.NaN);
      const isRight =
        Math.abs(opacity - progress) <= EPSILON && Math.abs(lift - RISE_PX * (1 - progress)) <= RISE_PX * EPSILON;
      const found = `item ${index + 1} at ${ms}ms: opacity ${opacity.toFixed(2)}, ${lift.toFixed(1)}px below its place`;
      if (local < 0 && opacity > EPSILON) problems.waiting.push(found);
      if (local >= 0 && !isRight) problems.moving.push(found);
    });
  }
  ctx.expect(problems.waiting.length === 0, {
    message: 'An item that is still waiting cannot be seen',
    hint: 'Give the animation the fill mode `both` in `theme.css`: `reveal 300ms linear both`.',
    actual: problems.waiting[0] ?? 'invisible',
    expected: 'opacity 0 before its turn',
  });
  ctx.expect(problems.moving.length === 0, {
    message: 'From its start, each item fades in and rises 16px, at an even pace',
    hint: 'Leave the keyframes, the 300ms and `linear` as they are in the starter.',
    actual: problems.moving[0] ?? 'as expected',
    expected: 'from opacity 0 and 16px below, evenly over 300ms',
  });

  ctx.expect(
    items.every((item) => pxNumber(ctx.computed(item, 'opacity')) === 1 && ctx.matrix(item).f === 0),
    {
      message: 'In the end, every item is fully visible and in its place',
      hint: 'Do not add a `to` keyframe that hides or moves the item.',
    },
  );

  const [first] = items;
  if (first instanceof HTMLElement) {
    first.style.setProperty('--index', '2');
    ctx.expect(ctx.computed(first, 'animation-delay') === '0.2s', {
      message: 'The delay follows `--index`: set it to 2 on the first item, and the delay becomes 200ms',
      hint: 'Work out the delay from `var(--index)` instead of writing a number for each item.',
      actual: ctx.computed(first, 'animation-delay'),
      expected: '0.2s',
    });
  }
}
