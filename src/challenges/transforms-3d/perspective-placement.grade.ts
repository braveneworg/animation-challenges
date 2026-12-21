import type { GradeContext } from '@/sandbox/grade-context';

const ROTATION_EPSILON = 0.02;
const SHARED_M34_EPSILON = 0.0001;
const LOCAL_M34_EPSILON = 0.00005;
const EXPECTED_ROTATION = new DOMMatrix('rotateY(30deg)');
const COS_30 = Math.cos((30 * Math.PI) / 180);
// `perspective(600px) rotateY(30deg)` composes the two matrices, so the projective term is not the
// perspective matrix's own `-1/600` in isolation — it is scaled by the following rotation's cosine.
// Measured directly against `new DOMMatrix('perspective(600px) rotateY(30deg)')` rather than assumed.
const LOCAL_M34 = -COS_30 / 600;

/**
 * Grades `transforms-3d/perspective-placement`. `perspective` as a property on a parent never
 * appears in a child's own computed transform matrix (the browser applies it one level up, at
 * render time) — so a shared-scene card's `m34` reads 0 even though the card visibly recedes.
 * `perspective()` as a function IS part of the transform, so a local-scene card's `m34` bakes in
 * `-cos(30deg)/600 ≈ -0.001443` — the perspective matrix's own `-1/600` term scaled by the composed
 * rotation, not `-1/600` in isolation. Never string-compare the computed `transform`; read both
 * scenes through `ctx.matrix`.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const sceneShared = ctx.query('.scene-shared');
  const sharedCards = ctx.queryAll('.scene-shared .card');
  const localCards = ctx.queryAll('.scene-local .card');
  if (sceneShared === null || sharedCards.length < 2 || localCards.length < 2) {
    throw new Error(
      'the grader needs `.scene-shared` and `.scene-local`, each holding two `.card` elements — keep the class names and structure',
    );
  }

  const perspective = ctx.computed(sceneShared, 'perspective');
  ctx.expect(perspective === '600px', {
    message: 'The shared scene supplies perspective on the PARENT',
    hint: 'Put `perspective: 600px` on `.scene-shared` — one shared vanishing point for both cards inside it.',
    actual: perspective,
    expected: '600px',
  });

  for (const card of [...sharedCards, ...localCards]) {
    ctx.expectClose(ctx.matrix(card).m13, EXPECTED_ROTATION.m13, ROTATION_EPSILON, {
      message: 'Every card turns the same way: +30° around Y',
      hint: 'Keep `rotateY(30deg)` on both scenes, with a positive angle.',
    });
  }

  for (const card of sharedCards) {
    const matrix = ctx.matrix(card);
    ctx.expect(Math.abs(matrix.m34) < SHARED_M34_EPSILON, {
      message: 'A shared-scene card carries no perspective in its OWN matrix — perspective lives on the parent',
      hint: 'Leave `.scene-shared .card` at `transform: rotateY(30deg)` only — do not add `perspective()` to the card itself.',
      actual: `m34 ${matrix.m34}`,
      expected: 'm34 ≈ 0',
    });
    ctx.expectClose(matrix.m11, COS_30, ROTATION_EPSILON, {
      message: 'A shared-scene card is still rotated 30° around Y',
      hint: 'Keep `rotateY(30deg)` on `.scene-shared .card`.',
    });
  }

  for (const card of localCards) {
    const matrix = ctx.matrix(card);
    ctx.expectClose(matrix.m34, LOCAL_M34, LOCAL_M34_EPSILON, {
      message: 'A local-scene card carries its OWN perspective, baked into its matrix',
      hint: 'Use `transform: perspective(600px) rotateY(30deg);` on `.scene-local .card` — the function goes IN the transform.',
    });
    ctx.expectClose(matrix.m11, COS_30, ROTATION_EPSILON, {
      message: 'A local-scene card is still rotated 30° around Y',
      hint: 'Keep `rotateY(30deg)` after `perspective(600px)` in the transform.',
    });
  }
}
