import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

/** The body of `@utility pop-in { … }`, with nested blocks, and the stylesheet without it. */
function splitUtility(css: string): { body: string; rest: string } | null {
  const opening = /@utility\s+pop-in\s*\{/.exec(css);
  if (opening === null) return null;
  const start = opening.index + opening[0].length;
  let depth = 1;
  let end = start;
  while (end < css.length && depth > 0) {
    if (css[end] === '{') depth += 1;
    if (css[end] === '}') depth -= 1;
    end += 1;
  }
  return { body: css.slice(start, end - 1), rest: css.slice(0, opening.index) + css.slice(end) };
}

/**
 * Grades `tailwind-custom/enter-exit-utility`. The starter already looks right, so this reads the
 * source: how the entrance is written is the exercise. Comments are removed first, so that a
 * mention of `@utility` in one does not count.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const targets = ['.toast', '.badge'].map((selector) => {
    const el = ctx.query(selector);
    if (el === null) {
      throw new Error(`the grader needs the \`${selector}\` element from the starter — keep the class name`);
    }
    return { selector, el };
  });

  const css = ctx.source('styles.css').replaceAll(CSS_COMMENT, '');
  const utility = splitUtility(css);
  ctx.expect(utility !== null && /\banimation(?:-name)?\s*:|@apply\b[^;]*\banimate-/.test(utility.body), {
    message: 'The entrance is defined inside `@utility pop-in`',
    hint: 'Write `@utility pop-in { animation: pop-in 400ms ease-out both; }` at the top level of the stylesheet.',
    actual: utility === null ? 'no `@utility pop-in`' : 'the utility sets no animation',
    expected: 'a utility that sets the animation',
  });
  ctx.expect(!/\banimation(?:-name)?\s*:/.test(utility?.rest ?? css), {
    message: 'The entrance is not written anywhere else',
    hint: 'Delete the `animation` declarations in `.toast` and `.badge`. The utility replaces both.',
  });

  for (const { selector, el } of targets) {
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
    ctx.expectClose(pxNumber(ctx.computed(el, 'opacity')), 1, OPACITY_EPSILON, {
      message: `\`${selector}\` stays fully visible after the entrance`,
      hint: 'The last keyframe is `opacity: 1`.',
    });
  }
}
