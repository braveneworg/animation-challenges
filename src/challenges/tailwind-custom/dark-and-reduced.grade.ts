import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

/** Green over red. Amber is about 0.73, and orange is about half that. */
const MIN_AMBER_GREEN = 0.58;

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

/** Paints a colour to one pixel and reads it back, because Tailwind's colours compute to `oklch()`. */
function rgbaOf(color: string): readonly number[] {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d');
  if (canvas === null) throw new Error('this browser cannot draw to an offscreen canvas');
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  return [...canvas.getImageData(0, 0, 1, 1).data];
}

function familyOf(color: string): 'blue' | 'amber' | 'neither' {
  const [red = 0, green = 0, blue = 0] = rgbaOf(color);
  if (blue > green && green > red) return 'blue';
  if (red > green && green > blue && green / red > MIN_AMBER_GREEN) return 'amber';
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
    // Lets a colour transition finish. The endless glow does not hold this up.
    await ctx.time.settle();
  };
  const expectFill = (pulse: Element, expected: 'blue' | 'amber', message: string, hint: string): void => {
    const fill = familyOf(ctx.computed(pulse, 'background-color'));
    const glow = familyOf(ctx.computed(pulse, 'color'));
    ctx.expect(fill === expected && glow === expected, {
      message,
      hint,
      actual: `dot ${fill}, glow ${glow}`,
      expected: `dot ${expected}, glow ${expected}`,
    });
  };

  // Tailwind recompiles the first time it meets the `dark` class, which would undo the forced motion
  // preference. Meeting it now means the remount below applies the preference to the final sheet.
  await setDark(dotOf(ctx).scene, true);
  await ctx.setReducedMotion(false);
  const moving = dotOf(ctx);
  await setDark(moving.scene, false);
  expectFill(
    moving.pulse,
    'blue',
    'By default the dot and its glow are sky blue',
    'Keep `bg-sky-500 text-sky-500` as the base colours.',
  );
  ctx.expect(isGlowing(ctx, moving.pulse), {
    message: 'By default the glow repeats forever',
    hint: 'Keep `animate-glow` on the dot.',
  });

  await setDark(moving.scene, true);
  expectFill(
    moving.pulse,
    'amber',
    'With the `dark` class on the scene, the dot and its glow are amber',
    'Add `dark:bg-amber-400 dark:text-amber-400`, and `@custom-variant dark (&:where(.dark, .dark *));` so that `dark:` follows the class.',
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
    ctx.expect(hasVisibleRing(ctx, still.pulse), {
      message: `With reduced motion, a still ring replaces the glow in ${theme} mode`,
      hint: 'Add `motion-reduce:ring-4`, so the dot keeps its emphasis without moving.',
      actual: ctx.computed(still.pulse, 'box-shadow'),
      expected: 'a ring or an outline',
    });
  };
  await setDark(still.scene, false);
  expectStillRing('light');
  await setDark(still.scene, true);
  expectStillRing('dark');
}

/**
 * A ring is a shadow with spread, or an outline. Tailwind composes `box-shadow` from several layers
 * and leaves the unused ones transparent and zero-sized, so "not none" proves nothing.
 */
function hasVisibleRing(ctx: GradeContext, el: Element): boolean {
  const isVisible = (color: string): boolean => (rgbaOf(color)[3] ?? 0) > 0;
  const outlined =
    ctx.computed(el, 'outline-style') !== 'none' &&
    pxNumber(ctx.computed(el, 'outline-width')) > 0 &&
    isVisible(ctx.computed(el, 'outline-color'));
  const layers = ctx.computed(el, 'box-shadow').split(/,(?![^(]*\))/);
  return (
    outlined ||
    layers.some((layer) => {
      const [, , , spread = 0] = [...layer.matchAll(/(-?[\d.]+)px/g)].map((match) => Number(match[1]));
      return spread > 0 && isVisible(layer.replaceAll(/-?[\d.]+px|inset/g, '').trim());
    })
  );
}
