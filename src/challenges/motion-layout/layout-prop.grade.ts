import type { GradeContext } from '@/sandbox/grade-context';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const NARROW_PX = 160;
const WIDE_PX = 320;
/** A resize is 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 26;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-layout/layout-prop` from what the pill looks like, and how wide it is laid out, in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const grow = ctx.query('.grow');
  const pill = ctx.query('.pill');
  if (grow === null || !(pill instanceof HTMLElement)) {
    throw new Error('the grader needs the `.grow` button and the `.pill` element — keep the class names');
  }
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  await frames.play(1);
  const before = pill.getBoundingClientRect();
  ctx.expectClose(before.width, NARROW_PX, 0.5, {
    message: 'At first the pill is 160px wide',
    hint: 'Leave the stylesheet as it is.',
  });

  const resize = async (when: string, from: number, to: number): Promise<void> => {
    const progress: number[] = [];
    const laidOut = new Set<number>();
    let largestShift = 0;
    await ctx.click(grow);
    await frames.play(SAMPLE_FRAMES, () => {
      const { left, height, width } = pill.getBoundingClientRect();
      progress.push((width - from) / (to - from));
      laidOut.add(pill.offsetWidth);
      largestShift = Math.max(largestShift, Math.abs(left - before.left), Math.abs(height - before.height));
    });
    const run = linearRun(progress);
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `${when} from ${from}px to ${to}px takes 0.3 seconds, at an even pace`,
        hint: "Add `layout` to the pill, and `transition={{ layout: { duration: 0.3, ease: 'linear' } }}`.",
        actual: run === null ? 'a jump, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
        expected: '300ms',
      },
    );
    ctx.expectClose(pill.getBoundingClientRect().width, to, 0.5, {
      message: `Afterwards the pill is ${to}px wide`,
      hint: 'Leave the stylesheet as it is, and let the button switch the class.',
    });
    ctx.expect(laidOut.size === 1 && laidOut.has(to), {
      message: `${when}, the CSS width changes in a single step`,
      hint: 'Do not animate `width`, with motion or with a CSS transition. The `layout` prop does it with a transform.',
      actual: `${laidOut.size} different widths`,
      expected: `${to}px from the first frame on`,
    });
    ctx.expect(largestShift <= 0.5, {
      message: `${when}, the left edge and the height stay the same`,
      hint: 'Animate nothing but the layout.',
      actual: `off by up to ${largestShift.toFixed(1)}px`,
      expected: '0px',
    });
  };
  await resize('Growing', NARROW_PX, WIDE_PX);
  await resize('Shrinking', WIDE_PX, NARROW_PX);
}
