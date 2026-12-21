import type { GradeContext } from '@/sandbox/grade-context';

const SAME_STEP_EPSILON_PX = 0.5;

/**
 * Grades `easing-timing/typewriter-steps`. Quantization is proven by seeking twice inside the same
 * 100ms step (750ms and 790ms — step 7 of `steps(16, end)`'s sixteen 100ms steps) and once into the
 * next step (850ms, step 8): the first pair must read an identical width, the third strictly more.
 * The starter's `linear` timing grows the width continuously, so the first pair already differs.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const caption = ctx.query('.caption');
  if (caption === null) {
    throw new Error('the grader needs the `.caption` element from the starter markup — keep the class name');
  }

  const timingFunction = ctx.computed(caption, 'animation-timing-function');
  ctx.expect(timingFunction.startsWith('steps(16'), {
    message: 'The reveal uses a 16-step `steps()` timing function',
    hint: 'Replace `linear` with `steps(16, end)` on the `.caption` animation — 16 discrete jumps, one per character.',
    actual: timingFunction,
    expected: 'a value starting with "steps(16"',
  });

  const animation = ctx.animations(caption)[0] ?? null;
  const rawDuration = animation === null ? null : ctx.timingOf(animation).duration;
  const duration = typeof rawDuration === 'number' ? rawDuration : null;
  ctx.expect(duration === 1600, {
    message: 'The reveal runs over exactly 1600ms',
    hint: 'Keep the animation duration at 1600ms — only the timing function changes.',
    actual: duration === null ? 'no animation on .caption' : `${duration}ms`,
    expected: '1600ms',
  });

  await ctx.time.seek(750);
  const widthAt750 = caption.getBoundingClientRect().width;
  await ctx.time.seek(790);
  const widthAt790 = caption.getBoundingClientRect().width;
  ctx.expect(Math.abs(widthAt750 - widthAt790) < SAME_STEP_EPSILON_PX, {
    message: '750ms and 790ms sit inside the same 100ms step — the width should not have moved',
    hint: '`steps(16, end)` holds the width for the whole 100ms of each step; `linear` grows it continuously instead, so these two samples would differ.',
    actual: `${widthAt750.toFixed(2)}px at 750ms, ${widthAt790.toFixed(2)}px at 790ms`,
    expected: 'equal widths (within 0.5px)',
  });

  await ctx.time.seek(850);
  const widthAt850 = caption.getBoundingClientRect().width;

  await ctx.time.settle();
  const fullWidth = caption.getBoundingClientRect().width;
  const halfCharPx = fullWidth / 32;
  ctx.expect(widthAt850 > widthAt790 + halfCharPx, {
    message: '850ms sits one step later — the width has grown by at least half a character',
    hint: 'Each step should reveal exactly one more character; if 850ms reads the same as 790ms, the timing function is still not quantized to steps(16, end).',
    actual: `${widthAt850.toFixed(2)}px at 850ms vs ${widthAt790.toFixed(2)}px at 790ms (one char ≈ ${(fullWidth / 16).toFixed(2)}px)`,
    expected: `at least ${(widthAt790 + halfCharPx).toFixed(2)}px`,
  });
}
