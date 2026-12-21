import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const DURATION_MS = 600;
const EPSILON = 0.02;

/**
 * Grades `tailwind-basics/card-flip` from the compiled styles. For a turn around the vertical axis,
 * `m11` of the matrix is the cosine of the angle: 1 is the front, 0 is edge-on, and -1 is the back.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const [scene, card, front, back] = ['.scene', '.card', '.front', '.back'].map((selector) => {
    const el = ctx.query(selector);
    if (el === null) throw new Error(`the grader needs the \`${selector}\` element — keep the class name`);
    return el;
  });
  if (!scene || !card || !front || !back) return;
  const expectStyle = (el: Element, name: string, property: string, expected: string, hint: string): void => {
    const actual = ctx.computed(el, property);
    ctx.expect(actual === expected, { message: `${name} has \`${property}: ${expected}\``, hint, actual, expected });
  };

  expectStyle(scene, 'The scene', 'perspective', '800px', 'Add `perspective-[800px]` to the scene.');
  expectStyle(card, 'The card', 'transform-style', 'preserve-3d', 'Add `transform-3d` to the card.');
  expectStyle(front, 'The front face', 'backface-visibility', 'hidden', 'Add `backface-hidden` to both faces.');
  expectStyle(back, 'The back face', 'backface-visibility', 'hidden', 'Add `backface-hidden` to both faces.');
  const backMatrix = ctx.matrix(back);
  ctx.expect(Math.abs(backMatrix.m11 + 1) <= EPSILON && Math.abs(backMatrix.m22 - 1) <= EPSILON, {
    message: 'The back face is turned by 180 degrees from the start',
    hint: 'Add `rotate-y-180` to the back face.',
    actual: ctx.computed(back, 'transform'),
    expected: 'rotateY(180deg)',
  });
  ctx.expect(
    [card, front].every((el) => Math.abs(ctx.matrix(el).m11 - 1) <= EPSILON),
    {
      message: 'At rest, the card shows its front',
      hint: 'The turn of the card belongs to the `group-hover:` variant, and only the back face is turned from the start.',
    },
  );

  const expectTurn = async (when: string, to: number, hint: string): Promise<void> => {
    const transition = cssTransitionOn(ctx.animations(card), ['transform']);
    const { duration, delay } = transition === null ? {} : ctx.timingOf(transition);
    ctx.expect(duration === DURATION_MS && delay === 0, {
      message: `${when}, the card turns over 600ms`,
      hint: 'Add `transition-transform duration-600` to the card, next to `group-hover:rotate-y-180`.',
      actual: transition === null ? 'no transition of `transform`' : `${String(duration)}ms after ${String(delay)}ms`,
      expected: '600ms after 0ms',
    });
    await ctx.time.seek(DURATION_MS / 4);
    const { m11, m22 } = ctx.matrix(card);
    ctx.expect(Math.abs(m11) < 0.99 && Math.abs(m22 - 1) <= EPSILON, {
      message: `${when}, the card is on its way after a quarter of the time, and stays upright`,
      hint: 'Turn the card with `rotate-y-180`. `rotate-180` would turn it upside down.',
    });
    await ctx.time.settle();
    const end = ctx.matrix(card);
    ctx.expect(Math.abs(end.m11 - to) <= EPSILON && Math.abs(end.m22 - 1) <= EPSILON, {
      message: `${when}, the card ends with its ${to === 1 ? 'front' : 'back'} to the viewer`,
      hint,
      actual: ctx.computed(card, 'transform'),
      expected: to === 1 ? 'no rotation' : 'rotateY(180deg)',
    });
  };
  await ctx.hover(scene);
  await expectTurn('On hover', -1, 'Add `group-hover:rotate-y-180` to the card.');
  await ctx.unhover(scene);
  await expectTurn('When the pointer leaves', 1, 'Turn the card only with the `group-hover:` variant.');

  ctx.expect(!/<style|\sstyle\s*=/i.test(ctx.source('index.html')), {
    message: 'The flip works with utility classes alone',
    hint: 'Replace the `<style>` element or the `style` attribute with utilities.',
  });
}
