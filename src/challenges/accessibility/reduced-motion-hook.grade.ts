import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber } from '@/sandbox/grader-utils';

/** 90 frames are 1.5s, well past the spring's settling time. */
const SAMPLE_FRAMES = 90;
const OFFSET_PX = -24;
const POSITION_EPSILON_PX = 0.5;
const OPACITY_EPSILON = 0.05;

interface Entrance {
  /** How far from its place the card gets, in any direction. */
  furthest: number;
  offsets: readonly number[];
  startOpacity: number;
  endOpacity: number;
}

/** Grades `accessibility/reduced-motion-hook` under both answers. Forcing one remounts the app. */
export async function grade(ctx: GradeContext): Promise<void> {
  const watchEntrance = async (): Promise<Entrance> => {
    const card = ctx.query('.card');
    if (card === null) {
      throw new Error('the grader needs the `.card` element from App.tsx — keep the class name');
    }
    const opacity = (): number => pxNumber(ctx.computed(card, 'opacity'));
    const startOpacity = opacity();
    // The first entry is taken before any frame: it is the `initial` state.
    const offsets = [ctx.matrix(card).e];
    let furthest = Math.hypot(ctx.matrix(card).e, ctx.matrix(card).f);
    await forEachStep(SAMPLE_FRAMES, async () => {
      await ctx.time.stepFrames(1);
      const { e, f } = ctx.matrix(card);
      offsets.push(e);
      furthest = Math.max(furthest, Math.hypot(e, f));
    });
    await ctx.time.settle();
    return { furthest, offsets, startOpacity, endOpacity: opacity() };
  };

  await ctx.setReducedMotion(false);
  const lively = await watchEntrance();
  ctx.expectClose(lively.offsets[0] ?? Number.NaN, OFFSET_PX, POSITION_EPSILON_PX, {
    message: 'With no preference set, the card starts 24px to the left',
    hint: 'The hook must return `false` when the query does not match.',
  });
  ctx.expectClose(lively.offsets.at(-1) ?? Number.NaN, 0, POSITION_EPSILON_PX, {
    message: 'With no preference set, the card slides into place',
    hint: 'Leave App.tsx as it is. Only the hook needs work.',
  });
  ctx.expectClose(lively.endOpacity, 1, OPACITY_EPSILON, {
    message: 'With no preference set, the card ends fully opaque',
    hint: 'Leave App.tsx as it is. Only the hook needs work.',
  });

  await ctx.setReducedMotion(true);
  const calm = await watchEntrance();
  ctx.expect(calm.furthest <= POSITION_EPSILON_PX, {
    message: 'With reduced motion, the card never moves',
    hint: 'The hook has to be right on the first render. A value set later, in an effect, is too late for `initial`.',
    actual: `up to ${calm.furthest.toFixed(1)}px from its place`,
    expected: '0px in every frame',
  });
  ctx.expectClose(calm.startOpacity, 0, OPACITY_EPSILON, {
    message: 'With reduced motion, the card still starts transparent',
    hint: 'Keep the fade in App.tsx. Reduced motion should replace the slide, not remove the entrance.',
  });
  ctx.expectClose(calm.endOpacity, 1, OPACITY_EPSILON, {
    message: 'With reduced motion, the card still fades in to fully opaque',
    hint: 'Keep the fade in App.tsx. Reduced motion should replace the slide, not remove the entrance.',
  });
}
