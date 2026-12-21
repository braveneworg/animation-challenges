import type { GradeContext } from '@/sandbox/grade-context';

interface Dot {
  scene: Element;
  pulse: Element;
}

function dotOf(ctx: GradeContext): Dot {
  const scene = ctx.query('.scene');
  const pulse = ctx.query('.pulse');
  if (scene === null || pulse === null) {
    throw new Error('the grader needs the `.scene` and `.pulse` elements from the starter — keep both class names');
  }
  return { scene, pulse };
}

/** Which family the dot's fill belongs to. Drawn to a pixel, because Tailwind's colours compute to `oklch()`. */
function fillOf(ctx: GradeContext, el: Element): 'blue' | 'amber' | 'neither' {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d');
  if (canvas === null) throw new Error('this browser cannot draw to an offscreen canvas');
  canvas.fillStyle = ctx.computed(el, 'background-color');
  canvas.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = canvas.getImageData(0, 0, 1, 1).data;
  if (blue > green && green > red) return 'blue';
  if (red > green && green > blue) return 'amber';
  return 'neither';
}

function isGlowing(ctx: GradeContext, el: Element): boolean {
  return ctx.animations(el).some((animation) => ctx.timingOf(animation).iterations === Infinity);
}

/**
 * Grades `tailwind-custom/dark-and-reduced` across the preferences. Dark mode is switched by class,
 * as the brief asks, since a page cannot force `prefers-color-scheme` on itself. Forcing reduced
 * motion remounts the submission, so elements are looked up again and the scene starts light. The
 * glow never ends, so nothing here waits for it to settle.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const setDark = async (scene: Element, dark: boolean): Promise<void> => {
    scene.classList.toggle('dark', dark);
    await ctx.time.stepFrames(1);
  };
  const expectFill = (pulse: Element, expected: 'blue' | 'amber', message: string, hint: string): void => {
    const actual = fillOf(ctx, pulse);
    ctx.expect(actual === expected, { message, hint, actual, expected });
  };

  await ctx.setReducedMotion(false);
  const moving = dotOf(ctx);
  await setDark(moving.scene, false);
  expectFill(moving.pulse, 'blue', 'By default the dot is sky blue', 'Keep `bg-sky-500` as the base colour.');
  ctx.expect(isGlowing(ctx, moving.pulse), {
    message: 'By default the glow repeats forever',
    hint: 'Keep `animate-glow` on the dot.',
  });

  await setDark(moving.scene, true);
  expectFill(
    moving.pulse,
    'amber',
    'With the `dark` class on the scene, the dot is amber',
    'Add `dark:bg-amber-400`, and `@custom-variant dark (&:where(.dark, .dark *));` so that `dark:` follows the class.',
  );
  ctx.expect(isGlowing(ctx, moving.pulse), {
    message: 'In dark mode the dot keeps glowing',
    hint: 'Change only colours behind `dark:`. The animation is the same in both themes.',
  });

  await ctx.setReducedMotion(true);
  const still = dotOf(ctx);
  const expectStillRing = (theme: string): void => {
    ctx.expect(ctx.animations(still.pulse).length === 0, {
      message: `With reduced motion, nothing animates in ${theme} mode`,
      hint: 'Add `motion-reduce:animate-none` to the dot.',
      actual: `${ctx.animations(still.pulse).length} running animation(s)`,
      expected: 'none',
    });
    ctx.expect(hasVisibleRing(ctx.computed(still.pulse, 'box-shadow')), {
      message: `With reduced motion, a still ring replaces the glow in ${theme} mode`,
      hint: 'Add `motion-reduce:ring-4`, so the dot keeps its emphasis without moving.',
      actual: ctx.computed(still.pulse, 'box-shadow'),
      expected: 'a box-shadow with a spread',
    });
  };
  await setDark(still.scene, false);
  expectStillRing('light');
  await setDark(still.scene, true);
  expectStillRing('dark');
}

/** Tailwind composes `box-shadow` from several layers and leaves unused ones at zero size, so "not none" proves nothing. */
function hasVisibleRing(boxShadow: string): boolean {
  return [...boxShadow.matchAll(/(-?[\d.]+)px/g)].some((match) => Number(match[1]) > 0);
}
