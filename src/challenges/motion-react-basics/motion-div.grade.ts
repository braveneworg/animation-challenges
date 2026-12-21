import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const RISE_PX = 16;
/** The entrance is 30 frames, half a second. */
const SAMPLE_FRAMES = 40;
/** Two frames: motion starts its animations on the first frame it gets, not at the mount. */
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-react-basics/motion-div`: the state before the first frame, and every frame after it. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const card = ctx.query('.card');
  if (card === null) throw new Error('the grader needs the `.card` element — keep the className on the `motion.div`');
  const offset = (): number => ctx.matrix(card).f;
  const opacity = (): number => pxNumber(ctx.computed(card, 'opacity'));

  ctx.expectClose(offset(), RISE_PX, 0.1, {
    message: 'Before the first frame, the card is 16px below its place',
    hint: 'Use a `motion.div` with `initial={{ opacity: 0, y: 16 }}`.',
  });
  ctx.expectClose(opacity(), 0, 0.01, {
    message: 'Before the first frame, the card is transparent',
    hint: 'Put `opacity: 0` into `initial`, next to `y`.',
  });

  const rise: number[] = [];
  const fade: number[] = [];
  await frames.play(SAMPLE_FRAMES, () => {
    rise.push(1 - offset() / RISE_PX);
    fade.push(opacity());
  });
  for (const { what, samples } of [
    { what: 'rises', samples: rise },
    { what: 'fades in', samples: fade },
  ]) {
    const run = linearRun(samples);
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 500) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `The card ${what} at an even pace over 500ms, from the start`,
        hint: "Set `transition={{ duration: 0.5, ease: 'linear' }}`. motion counts in seconds.",
        actual:
          run === null
            ? 'no even movement from start to end'
            : `${run.durationMs.toFixed(0)}ms, from ${run.startMs.toFixed(0)}ms on`,
        expected: '500ms, from 0ms on',
      },
    );
  }
  ctx.expectClose(offset(), 0, 0.1, {
    message: 'The card ends in its place',
    hint: 'Animate to `y: 0`.',
  });
  ctx.expectClose(opacity(), 1, 0.01, {
    message: 'The card ends fully opaque',
    hint: 'Animate to `opacity: 1`.',
  });
}
