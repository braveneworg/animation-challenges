import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber, withoutComments } from '@/sandbox/grader-utils';

/** The way out is 120 frames, 2 seconds. */
const FRAMES_OUT = 124;
const FRAMES_BACK = 36;
const END_EPSILON_PX = 0.5;
/** On the way back, one frame of the knob's movement is worth 0.021. */
const OPACITY_EPSILON = 0.025;

const opacityAt = (x: number): number => 1 - 0.8 * (x / 200);

/**
 * Grades `motion-react-basics/motion-values`. In every frame, the lamp has to match the knob. The way
 * back matters most: an opacity that is animated on its own matches on the way out, and only there.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const knob = ctx.query('.slider-knob');
  const glow = ctx.query('.glow');
  const nudge = ctx.query('.nudge');
  if (knob === null || glow === null || nudge === null) {
    throw new Error('the grader needs `.slider-knob`, `.glow` and `.nudge` — keep the class names');
  }
  const expectMatch = async (when: string, frames: number, end: number): Promise<void> => {
    let worst = { x: 0, opacity: 1, difference: 0 };
    await forEachStep(frames, async () => {
      await ctx.time.stepFrames(1);
      const x = ctx.matrix(knob).e;
      const opacity = pxNumber(ctx.computed(glow, 'opacity'));
      const difference = Math.abs(opacity - opacityAt(x));
      if (difference > worst.difference) worst = { x, opacity, difference };
    });
    ctx.expect(worst.difference <= OPACITY_EPSILON, {
      message: `${when}, the lamp matches the knob in every frame`,
      hint: 'Derive one from the other: `const opacity = useTransform(x, [0, TRACK], [1, 0.2]);`',
      actual: `opacity ${worst.opacity.toFixed(2)} with the knob at ${worst.x.toFixed(0)}px`,
      expected: `opacity ${opacityAt(worst.x).toFixed(2)} there`,
    });
    ctx.expectClose(ctx.matrix(knob).e, end, END_EPSILON_PX, {
      message: `${when}, the knob ends at ${end}px`,
      hint: 'Leave the two calls to `animate(x, …)` as they are.',
    });
    ctx.expectClose(pxNumber(ctx.computed(glow, 'opacity')), opacityAt(end), 0.01, {
      message: `${when}, the lamp ends at an opacity of ${opacityAt(end)}`,
      hint: 'Pass the motion value to the lamp: `style={{ opacity }}`.',
    });
  };

  await expectMatch('On the way out', FRAMES_OUT, 200);
  await ctx.click(nudge);
  await expectMatch('On the way back', FRAMES_BACK, 40);

  const code = withoutComments(ctx.source('App.tsx'));
  ctx.expect(/\buseTransform\s*[(<]/.test(code) && !/\buse(?:State|Reducer)\b/.test(code), {
    message: 'The opacity comes from `useTransform`, and the component keeps no React state',
    hint: 'A motion value reaches the page without a render. Pass the one from `useTransform` to `style` directly.',
  });
}
