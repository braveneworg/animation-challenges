import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const DURATION_MS = 500;
const EPSILON = 0.6;
/** How far `ease-in-out` has come after a quarter of the time. */
const QUARTER_PROGRESS = 0.129;

/** Grades `svg-animation/animate-d` from the box around the wave, which follows the animated `d`. */
export async function grade(ctx: GradeContext): Promise<void> {
  const scene = ctx.query('.scene');
  const wave = ctx.query('.wave');
  if (scene === null || !(wave instanceof SVGPathElement)) {
    throw new Error('the grader needs the `.scene` drawing with the `.wave` path — keep the class names');
  }
  const box = (): DOMRect => wave.getBBox();
  const fullHeight = box().height;
  ctx.expect(fullHeight > 10, {
    message: 'At first there is a wave',
    hint: 'Leave the path in the HTML as it is, and change its shape only on hover.',
    actual: `${fullHeight.toFixed(1)} high`,
    expected: 'about 17 high',
  });

  const expectTransition = async (when: string): Promise<void> => {
    const transition = cssTransitionOn(ctx.animations(wave), ['d']);
    ctx.expect(transition !== null, {
      message: `${when}, a transition of \`d\` starts`,
      hint: 'Set `transition: d 500ms ease-in-out` on `.wave`, and give the new `d` the same commands: one `M` and two `C`.',
      actual: 'the shape changes at once, or not at all',
      expected: 'a transition',
    });
    if (transition === null) return;
    const { duration, delay } = transition.effect?.getTiming() ?? {};
    ctx.expect(duration === DURATION_MS && delay === 0, {
      message: `${when}, it takes 500ms`,
      hint: 'Use `transition: d 500ms ease-in-out`.',
      actual: `${String(duration)}ms after ${String(delay)}ms`,
      expected: '500ms after 0ms',
    });
    const from = when === 'On hover' ? fullHeight : 0;
    await ctx.time.seek(DURATION_MS / 4);
    ctx.expectClose(box().height, Math.abs(from - fullHeight * QUARTER_PROGRESS), EPSILON, {
      message: `${when}, it starts slowly, with \`ease-in-out\``,
      hint: 'Use `transition: d 500ms ease-in-out`.',
    });
    await ctx.time.seek(DURATION_MS / 2);
    ctx.expectClose(box().height, fullHeight / 2, EPSILON, {
      message: `${when}, the wave is half as high after half the time`,
      hint: 'Every number of the path has to be animated. That takes the same commands in both shapes.',
    });
  };

  await ctx.hover(scene);
  await expectTransition('On hover');
  await ctx.time.settle();
  const { x, y, width, height } = box();
  ctx.expect(
    height <= EPSILON && Math.abs(y - 40) <= EPSILON && Math.abs(x) <= EPSILON && Math.abs(width - 240) <= EPSILON,
    {
      message: 'On hover, the wave ends as a level line at a height of 40, from 0 to 240',
      hint: 'Use the path of the wave, with 40 as the second number of every point.',
      actual: `${height.toFixed(1)} high, at ${y.toFixed(1)}, from ${x.toFixed(0)} to ${(x + width).toFixed(0)}`,
      expected: '0 high, at 40, from 0 to 240',
    },
  );

  await ctx.unhover(scene);
  await expectTransition('When the pointer leaves');
  await ctx.time.settle();
  ctx.expectClose(box().height, fullHeight, EPSILON, {
    message: 'When the pointer has left, the wave is back',
    hint: 'Put the level line into the `:hover` rule only.',
  });
}
