import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, scriptedAnimations } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 1;
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;

/**
 * Grades `waapi/finished-chaining`. The fade must not exist until the slide is over, which rules
 * out a `delay`. A timer would look the same from outside, so that one constraint reads the source.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const parcel = ctx.query('.parcel');
  if (parcel === null) {
    throw new Error('the grader needs the `.parcel` element from the starter markup — keep the class name');
  }
  const animating = (property: string): Animation | undefined =>
    scriptedAnimations(ctx.animations(parcel)).find((animation) =>
      ctx.keyframesOf(animation).some((frame) => property in frame),
    );
  const opacity = (): number => pxNumber(ctx.computed(parcel, 'opacity'));

  const slide = animating('transform');
  const slideDuration = slide === undefined ? undefined : ctx.timingOf(slide).duration;
  ctx.expect(slideDuration === 500, {
    message: 'The parcel slides for 500ms',
    hint: 'Keep the first `animate()` call from the starter.',
    actual: slideDuration ?? 'no scripted animation on `transform`',
    expected: 500,
  });
  ctx.expect(animating('opacity') === undefined, {
    message: 'While the parcel slides, the fade does not exist yet',
    hint: 'Create the fade inside `slide.finished.then(() => { … })`.',
    actual: 'the fade was created at the same time as the slide',
    expected: 'only the slide',
  });

  await ctx.time.seek(250);
  ctx.expectClose(opacity(), 1, OPACITY_EPSILON, {
    message: 'Half-way along the belt the parcel is still fully opaque',
    hint: 'The fade has to wait for the slide to finish.',
  });

  await ctx.time.settle();
  await ctx.time.stepFrames(2);
  const fade = animating('opacity');
  const fadeTiming = fade === undefined ? undefined : ctx.timingOf(fade);
  ctx.expect(fadeTiming?.duration === 400 && fadeTiming.delay === 0, {
    message: 'Once the slide has finished, a 400ms fade starts with no delay',
    hint: 'Call `parcel.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: 400, … })` in the callback.',
    actual: fadeTiming === undefined ? 'no fade' : `duration ${String(fadeTiming.duration)}, delay ${fadeTiming.delay}`,
    expected: 'duration 400, delay 0',
  });
  const firstOpacity = fade === undefined ? undefined : ctx.keyframesOf(fade)[0]?.['opacity'];
  // Leaving the first keyframe out is fine too: it is then filled in from the parcel's own style.
  const startsOpaque = fade !== undefined && Number(firstOpacity ?? 1) === 1;
  ctx.expect(startsOpaque, {
    message: 'The fade starts from full opacity, so the parcel does not flicker',
    hint: 'The first keyframe of the fade is `opacity: 1`.',
  });
  ctx.expect(!/\bset(?:Timeout|Interval)\b/.test(ctx.source('index.ts').replaceAll(COMMENTS, '')), {
    message: 'The sequence does not use a timer',
    hint: 'A timer only guesses when the slide ends. `slide.finished` knows.',
  });

  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(parcel).e, 200, POSITION_EPSILON_PX, {
    message: 'The parcel ends 200px to the right',
    hint: "Keep `fill: 'forwards'` on the slide, so the parcel stays put while it fades.",
  });
  ctx.expectClose(opacity(), 0.4, OPACITY_EPSILON, {
    message: 'The parcel ends at 0.4 opacity',
    hint: "End the fade at `opacity: 0.4`, with `fill: 'forwards'`.",
  });
}
