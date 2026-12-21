import type { GradeContext } from '@/sandbox/grade-context';
import { linearRun } from '@/sandbox/linear-run';
import { pressPointer } from '@/sandbox/pointer';
import { syncedFrames } from '@/sandbox/synced-frames';

const REST = 1;
const HOVERED = 1.06;
const PRESSED = 0.94;
/** A change is 9 frames, 0.15 seconds. */
const SAMPLE_FRAMES = 16;
/** Three frames: a solution may go through React state first. */
const START_EPSILON_MS = 51;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-gestures/hover-tap` through the whole life of a press: over, down, up and away. */
export async function grade(ctx: GradeContext): Promise<void> {
  const chip = ctx.query('.chip');
  if (chip === null) throw new Error('the grader needs the `.chip` button — keep the className');
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  /** The size, or NaN if the button is stretched in one direction only. */
  const scale = (): number => {
    const { a, d } = ctx.matrix(chip);
    return Math.abs(a - d) <= 0.001 ? a : Number.NaN;
  };
  const expectChange = async (when: string, from: number, to: number, hint: string): Promise<void> => {
    const progress: number[] = [];
    await frames.play(SAMPLE_FRAMES, () => {
      progress.push((scale() - from) / (to - from));
    });
    ctx.expectClose(scale(), to, 0.002, { message: `${when}, the button goes to ${to} times its size`, hint });
    const run = linearRun(progress);
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 150) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `${when}, the change takes 150ms, at an even pace`,
        hint: "Add `transition={{ duration: 0.15, ease: 'linear' }}`. Without it, motion uses a spring for `scale`.",
        actual: run === null ? 'no even change' : `${run.durationMs.toFixed(0)}ms, from ${run.startMs.toFixed(0)}ms on`,
        expected: '150ms, from 0ms on',
      },
    );
  };

  await frames.play(1);
  ctx.expectClose(scale(), REST, 0.001, {
    message: 'Untouched, the button has its normal size',
    hint: 'Do not scale it with `initial`, `animate` or CSS.',
  });
  await ctx.hover(chip);
  await expectChange('When the pointer comes over it', REST, HOVERED, 'Add `whileHover={{ scale: 1.06 }}`.');
  const pointer = pressPointer(chip);
  await expectChange('When it is pressed', HOVERED, PRESSED, 'Add `whileTap={{ scale: 0.94 }}`.');
  pointer.release();
  const BACK = 'Let motion undo the gesture. Do not set the size yourself in `onTap` or `onHoverEnd`.';
  await expectChange('When it is released', PRESSED, HOVERED, BACK);
  await ctx.unhover(chip);
  await expectChange('When the pointer leaves', HOVERED, REST, BACK);
}
