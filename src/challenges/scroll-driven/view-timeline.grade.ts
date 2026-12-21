import type { GradeContext } from '@/sandbox/grade-context';
import { layoutBox, pxNumber, viewScrollOffset } from '@/sandbox/grader-utils';

const OPACITY_EPSILON = 0.05;
const SCALE_EPSILON = 0.01;

/**
 * Grades `scroll-driven/view-timeline` at three points of the picture's trip across the screen.
 * Never uses `seek` or `settle`: a view timeline's time is a percentage, driven by scrolling.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const frame = ctx.query('.frame');
  if (!(frame instanceof HTMLElement)) {
    throw new Error('the grader needs the `.frame` element from the starter markup — keep the class name');
  }

  const timeline = ctx.computed(frame, 'animation-timeline');
  ctx.expect(timeline.startsWith('view('), {
    message: 'The animation runs on a `view()` timeline',
    hint: 'Add `animation-timeline: view();` after the `animation` shorthand, which would reset it.',
    actual: timeline,
    expected: 'view()',
  });

  const viewportHeight = ctx.root.ownerDocument.documentElement.clientHeight;
  const scrollToProgress = (progress: number): Promise<void> =>
    ctx.scrollTo(viewScrollOffset(layoutBox(frame), viewportHeight, progress));
  const expectLook = (where: string, opacity: number, scale: number, hint: string): void => {
    ctx.expectClose(pxNumber(ctx.computed(frame, 'opacity')), opacity, OPACITY_EPSILON, {
      message: `${where}, the picture is at ${opacity} opacity`,
      hint,
    });
    ctx.expectClose(frame.getBoundingClientRect().width / frame.offsetWidth, scale, SCALE_EPSILON, {
      message: `${where}, the picture is at ${scale * 100}% size`,
      hint,
    });
  };

  await scrollToProgress(0.1);
  expectLook('A tenth of the way in', 0.2, 0.92, 'Start at `opacity: 0; transform: scale(0.9)`, with `linear` timing.');
  await scrollToProgress(0.5);
  expectLook('In the middle of the screen', 1, 1, 'Reach `opacity: 1; transform: scale(1)` at 50%, not at the end.');
  await scrollToProgress(0.9);
  expectLook('A tenth from the end', 0.2, 0.92, 'Go back to `opacity: 0; transform: scale(0.9)` at 100%.');
}
