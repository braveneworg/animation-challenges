import type { GradeContext } from '@/sandbox/grade-context';
import { scriptedAnimations } from '@/sandbox/grader-utils';

const DOCKED_PX = 120;
const NUDGED_PX = 30;
const POSITION_EPSILON_PX = 1;

/** Grades `waapi/commit-styles`: the starter looks identical, so what matters is what is left behind. */
export async function grade(ctx: GradeContext): Promise<void> {
  const dock = ctx.query('.dock');
  const panel = ctx.query('.docker');
  if (dock === null || !(panel instanceof HTMLElement)) {
    throw new Error('the grader needs the `.dock` button and `.docker` panel from the starter — keep the class names');
  }

  await ctx.click(dock);
  const [slide] = scriptedAnimations(ctx.animations(panel));
  const duration = slide === undefined ? undefined : ctx.timingOf(slide).duration;
  ctx.expect(duration === 500, {
    message: 'Pressing the button starts a 500ms slide',
    hint: 'Keep the `animate()` call from the starter.',
    actual: duration ?? 'no scripted animation on the panel',
    expected: 500,
  });

  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(panel).e, 0, POSITION_EPSILON_PX, {
    message: 'The slide starts from the panel’s own place',
    hint: 'Keep `translateX(0)` as the first keyframe.',
  });

  // Read again before any more frames run: a late hand-over would show here as a jump.
  await ctx.time.settle();
  ctx.expectClose(ctx.matrix(panel).e, DOCKED_PX, POSITION_EPSILON_PX, {
    message: 'The panel does not jump back when the slide ends',
    hint: 'Commit and cancel in the same callback, in that order, so there is no frame in between.',
  });
  await ctx.time.stepFrames(2);

  const leftOver = ctx.animations(panel).length;
  ctx.expect(leftOver === 0, {
    message: 'When the slide is done, no animation is left on the panel',
    hint: "`fill: 'forwards'` keeps the animation in force. After `finished`, call `commitStyles()` and then `cancel()`.",
    actual: `${leftOver} animation(s) still on the panel`,
    expected: 0,
  });
  ctx.expectClose(ctx.matrix(panel).e, DOCKED_PX, POSITION_EPSILON_PX, {
    message: 'The panel is still 120px to the right',
    hint: 'Call `commitStyles()` before `cancel()`. The other way round there is nothing left to save.',
  });
  ctx.expect(/transform|translate/.test(panel.getAttribute('style') ?? ''), {
    message: "Its position is held by the panel's own inline style",
    hint: '`commitStyles()` writes the animated values into the `style` attribute.',
    actual: panel.getAttribute('style') ?? 'no style attribute',
    expected: 'a transform in the style attribute',
  });

  panel.style.transform = `translateX(${NUDGED_PX}px)`;
  ctx.expectClose(ctx.matrix(panel).e, NUDGED_PX, POSITION_EPSILON_PX, {
    message: 'Setting `style.transform` moves the panel again',
    hint: "A leftover animation outranks the element's own styles. Cancel it once its values are committed.",
  });
}
