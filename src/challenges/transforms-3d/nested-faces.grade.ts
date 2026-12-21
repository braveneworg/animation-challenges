import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const ROTATION_EPSILON = 0.02;
const TRANSLATE_Z_EPSILON = 0.5;
const EXPECTED_ROTATION = new DOMMatrix('rotateY(35deg)');

/**
 * Grades `transforms-3d/nested-faces`. `transform-style: preserve-3d` on `.stack` never shows up in
 * any element's own computed `transform` (it changes compositing, not the matrix), so this grader
 * reads it directly as a computed property, and checks the geometry it protects — each layer's own
 * `translateZ` and the stack's hover rotation — through `ctx.matrix` component reads.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const scene = ctx.query('.scene');
  const stack = ctx.query('.stack');
  const near = ctx.query('.near');
  const far = ctx.query('.far');
  if (scene === null || stack === null || near === null || far === null) {
    throw new Error(
      'the grader needs `.scene`, `.stack`, `.near`, and `.far` from the starter markup — keep the class names',
    );
  }

  ctx.expect(ctx.computed(stack, 'transform-style') === 'preserve-3d', {
    message: 'The stack preserves 3D for its children',
    hint: 'Without `transform-style: preserve-3d` on `.stack`, the children flatten into the parent’s plane when it rotates.',
    actual: ctx.computed(stack, 'transform-style'),
    expected: 'preserve-3d',
  });

  ctx.expect(ctx.computed(scene, 'perspective') === '800px', {
    message: 'The outer scene supplies the perspective',
    hint: 'Put `perspective: 800px` on `.scene`.',
    actual: ctx.computed(scene, 'perspective'),
    expected: '800px',
  });

  ctx.expectClose(ctx.matrix(near).m43, 24, TRANSLATE_Z_EPSILON, {
    message: 'The near layer sits 24px toward the viewer',
    hint: 'Give `.near` a `transform: translateZ(24px);`.',
  });
  ctx.expectClose(ctx.matrix(far).m43, -24, TRANSLATE_Z_EPSILON, {
    message: 'The far layer sits 24px away from the viewer',
    hint: 'Give `.far` a `transform: translateZ(-24px);`.',
  });

  await ctx.hover(scene);

  const transition = cssTransitionOn(ctx.animations(stack), ['transform']);
  ctx.expect(transition !== null, {
    message: 'Hovering the scene starts a transition on the stack',
    hint: 'Give `.stack` a `transition: transform 600ms ease;`, and add `.scene:hover .stack { transform: rotateY(35deg); }`.',
    actual: ctx.animations(stack).length === 0 ? 'no animations after hover' : 'animations on other properties only',
    expected: 'a CSS transition on transform',
  });
  const duration = transition === null ? null : ctx.timingOf(transition).duration;
  const durationMs = typeof duration === 'number' ? duration : null;
  ctx.expect(durationMs === 600, {
    message: 'The rotation takes exactly 600ms',
    hint: 'Give `.stack` a `transition: transform 600ms ease;`.',
    actual: durationMs === null ? 'no transition' : `${durationMs}ms`,
    expected: '600ms',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(stack).m13, EXPECTED_ROTATION.m13, ROTATION_EPSILON, {
    message: 'The rotation is around the Y axis, turning the right-hand side away',
    hint: 'Use `rotateY(35deg)`. A plain `rotate(35deg)` turns the stack in its own plane.',
  });
  ctx.expectClose(ctx.matrix(stack).m11, EXPECTED_ROTATION.m11, ROTATION_EPSILON, {
    message: 'Hovering the scene rotates the stack 35° around Y',
    hint: 'The hover rule is `transform: rotateY(35deg)`.',
  });
}
