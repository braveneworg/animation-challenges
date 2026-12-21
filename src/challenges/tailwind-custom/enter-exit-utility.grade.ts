import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

/**
 * Grades `tailwind-custom/enter-exit-utility`. The starter already looks right, so this reads the
 * source: how the entrance is written is the exercise. Comments are removed first, so that a
 * mention of `@utility` in one does not count.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const targets = ['.toast', '.badge'].map((selector) => ({ selector, el: ctx.query(selector) }));

  const css = ctx.source('styles.css').replaceAll(CSS_COMMENT, '');
  ctx.expect(/@utility\s+pop-in\s*\{/.test(css), {
    message: 'The entrance is defined as `@utility pop-in`',
    hint: 'Write `@utility pop-in { animation: pop-in 400ms ease-out both; }` at the top level of the stylesheet.',
  });
  const definitions = css.match(/\banimation(?:-name)?\s*:/g)?.length ?? 0;
  ctx.expect(definitions === 1, {
    message: 'The entrance is written once',
    hint: 'Delete the `animation` declarations in `.toast` and `.badge`. The utility replaces both.',
    actual: `${definitions} animation declaration(s)`,
    expected: 1,
  });

  for (const { selector, el } of targets) {
    if (el === null) {
      throw new Error(`the grader needs the \`${selector}\` element from the starter — keep the class name`);
    }
    ctx.expect(el.classList.contains('pop-in'), {
      message: `\`${selector}\` carries the \`pop-in\` class`,
      hint: 'A utility only applies where its class is used. Add `pop-in` in the markup.',
    });
    const entrance = ctx
      .animations(el)
      .find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'pop-in');
    const duration = entrance === undefined ? undefined : ctx.timingOf(entrance).duration;
    ctx.expect(duration === 400, {
      message: `\`${selector}\` plays the \`pop-in\` keyframes for 400ms`,
      hint: 'The utility needs `animation: pop-in 400ms ease-out both`, and the element needs the class.',
      actual: duration ?? 'no `pop-in` animation',
      expected: 400,
    });
  }

  await ctx.time.settle();
  for (const { selector, el } of targets) {
    if (el === null) continue;
    ctx.expectClose(pxNumber(ctx.computed(el, 'opacity')), 1, OPACITY_EPSILON, {
      message: `\`${selector}\` stays fully visible after the entrance`,
      hint: 'The last keyframe is `opacity: 1`.',
    });
  }
}
