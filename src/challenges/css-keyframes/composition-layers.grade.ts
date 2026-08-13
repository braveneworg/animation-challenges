import type { GradeContext } from '@/sandbox/grade-context';

const TRANSLATE_EPSILON_PX = 0.5;
const ROTATION_EPSILON = 0.02;
const SIN_6_DEGREES = Math.sin((6 * Math.PI) / 180);

/**
 * Grades `css-keyframes/composition-layers`: `bob` (translate) and `sway` (rotate) run at once on
 * `transform`, with `animation-composition: replace, add` so `sway` layers on top of `bob` instead of
 * overwriting it. The starter leaves composition at its default (`replace`), so `sway` — listed
 * later, higher priority — clobbers `bob`'s translation entirely. Never settled — both loop forever.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const leaf = ctx.query('.leaf');
  if (leaf === null) {
    throw new Error('the grader needs the `.leaf` element from the starter markup — keep the class name');
  }

  const animations = ctx.animations(leaf);
  const bob =
    animations.find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'bob') ?? null;
  const sway =
    animations.find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'sway') ?? null;
  ctx.expect(bob !== null && sway !== null, {
    message: 'Both `bob` and `sway` are running on the leaf',
    hint: 'Keep `animation: bob 800ms linear infinite, sway 800ms linear infinite;` on `.leaf`.',
    actual: `found: ${animations
      .map((animation) => (animation instanceof CSSAnimation ? animation.animationName : 'unnamed'))
      .join(', ')}`,
    expected: 'CSS animations named `bob` and `sway`',
  });

  const layerAnimations = [bob, sway];
  ctx.expect(
    layerAnimations.every((animation) => animation !== null && ctx.timingOf(animation).duration === 800),
    {
      message: 'Both `bob` and `sway` run one 800ms cycle',
      hint: 'Keep `800ms` in the `animation` shorthand for both animations.',
    },
  );
  ctx.expect(
    layerAnimations.every((animation) => animation !== null && ctx.timingOf(animation).iterations === Infinity),
    {
      message: 'Both `bob` and `sway` loop forever',
      hint: 'Keep `infinite` in the `animation` shorthand for both animations.',
    },
  );
  ctx.expect(ctx.computed(leaf, 'animation-timing-function') === 'linear, linear', {
    message: 'Both `bob` and `sway` ease linearly',
    hint: 'Keep `linear` in the `animation` shorthand for both animations.',
    actual: ctx.computed(leaf, 'animation-timing-function'),
    expected: 'linear, linear',
  });

  const composition = ctx.computed(leaf, 'animation-composition');
  ctx.expect(composition === 'replace, add', {
    message: '`animation-composition` is `replace, add` — `sway` layers on top of `bob` instead of replacing it',
    hint: '`animation-composition` takes one value per animation, in the same order as `animation-name`: `replace, add`.',
    actual: composition,
    expected: 'replace, add',
  });

  await ctx.time.seek(400);
  const matrix = ctx.matrix(leaf);
  ctx.expectClose(matrix.f, -12, TRANSLATE_EPSILON_PX, {
    message: "At the cycle midpoint, `bob`'s translation is still visibly present",
    hint: 'With the default `replace` composition, the later-listed `sway` overwrites `bob`’s translation entirely.',
  });
  ctx.expectClose(matrix.b, SIN_6_DEGREES, ROTATION_EPSILON, {
    message: "At the same instant, `sway`'s rotation is also visibly present",
    hint: 'The rotation shows up in the transform matrix regardless of composition — this checks the translation was not also lost.',
  });
}
