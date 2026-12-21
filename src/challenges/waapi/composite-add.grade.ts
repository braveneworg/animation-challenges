import type { GradeContext } from '@/sandbox/grade-context';
import { scriptedAnimations } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 0.5;
const ROTATION_EPSILON = 0.02;
const SIN_8_DEGREES = Math.sin((8 * Math.PI) / 180);

/** Grades `waapi/composite-add`. Both animations loop forever, so nothing here waits for them to settle. */
export async function grade(ctx: GradeContext): Promise<void> {
  const buoy = ctx.query('.buoy');
  if (buoy === null) {
    throw new Error('the grader needs the `.buoy` element from the starter markup — keep the class name');
  }

  const animations = scriptedAnimations(ctx.animations(buoy));
  const loops = animations.filter((animation) => {
    const { duration, iterations } = ctx.timingOf(animation);
    return (
      duration === 1000 && iterations === Infinity && ctx.keyframesOf(animation).every((frame) => 'transform' in frame)
    );
  });
  ctx.expect(animations.length === 2 && loops.length === 2, {
    message: 'Two separate animations write `transform`, each 1000ms and endless',
    hint: 'Keep both `animate()` calls from the starter, and do not merge them into one.',
    actual: `${animations.length} scripted animation(s), ${loops.length} of them as described`,
    expected: '2',
  });

  const composites = animations.map((animation) =>
    animation.effect instanceof KeyframeEffect ? animation.effect.composite : 'none',
  );
  // `getAnimations()` lists them in the order they are applied, so the last one is on top.
  ctx.expect(composites.at(-1) === 'add', {
    message: 'The one on top adds to what is underneath it',
    hint: "Add `composite: 'add'` to the options of the animation created last, which is the tilt.",
    actual: composites.join(', '),
    expected: "'add' in last place",
  });

  await ctx.time.seek(500);
  const matrix = ctx.matrix(buoy);
  ctx.expectClose(matrix.f, -16, POSITION_EPSILON_PX, {
    message: 'Half-way through a cycle the buoy is 16px up',
    hint: 'If this is 0, the tilt is still replacing the bob. The animation created last is the one that needs `add`.',
  });
  ctx.expectClose(matrix.b, SIN_8_DEGREES, ROTATION_EPSILON, {
    message: 'At the same moment it is tilted 8°',
    hint: 'Keep `rotate(8deg)` as the middle keyframe of the tilt.',
  });
}
