import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, scriptedAnimations } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;

/** Grades `waapi/animate-basics`: one `element.animate()` call with the right keyframes and options. */
export async function grade(ctx: GradeContext): Promise<void> {
  const note = ctx.query('.note');
  if (note === null) {
    throw new Error('the grader needs the `.note` element from the starter markup — keep the class name');
  }

  const [entrance] = scriptedAnimations(ctx.animations(note));
  ctx.expect(entrance !== undefined, {
    message: 'The note is animated with `element.animate()`',
    hint: 'Call `note.animate(keyframes, options)` in index.ts.',
    actual: ctx.animations(note).length === 0 ? 'no animation on the note' : 'only an animation declared in CSS',
    expected: 'an animation created in JavaScript',
  });
  if (entrance === undefined) return;

  const timing = ctx.timingOf(entrance);
  ctx.expect(timing.duration === 600, {
    message: 'The entrance lasts 600ms',
    hint: 'Pass `duration: 600` in the options. It is a number, without a unit.',
    actual: timing.duration,
    expected: 600,
  });
  ctx.expect(timing.easing === 'ease-out', {
    message: 'The entrance uses `ease-out` easing',
    hint: "Pass `easing: 'ease-out'` in the options. The default is `linear`.",
    actual: timing.easing,
    expected: 'ease-out',
  });
  ctx.expect(timing.fill === 'forwards' || timing.fill === 'both', {
    message: 'The fill holds the end state',
    hint: "Pass `fill: 'forwards'` in the options.",
    actual: timing.fill,
    expected: "'forwards' or 'both'",
  });

  await ctx.time.seek(0);
  ctx.expectClose(pxNumber(ctx.computed(note, 'opacity')), 0, OPACITY_EPSILON, {
    message: 'The note starts fully transparent',
    hint: 'Put `opacity: 0` in the first keyframe.',
  });
  ctx.expectClose(ctx.matrix(note).f, 16, POSITION_EPSILON_PX, {
    message: 'The note starts 16px below its place',
    hint: "Put `transform: 'translateY(16px)'` in the first keyframe.",
  });

  await ctx.time.settle();
  ctx.expectClose(pxNumber(ctx.computed(note, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'The note ends fully opaque',
    hint: 'Put `opacity: 1` in the last keyframe.',
  });
  ctx.expectClose(ctx.matrix(note).f, 0, POSITION_EPSILON_PX, {
    message: 'The note ends in its place',
    hint: "Put `transform: 'translateY(0)'` in the last keyframe.",
  });
}
