import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** The last dot is done after 36 frames, 0.6 seconds. */
const SAMPLE_FRAMES = 50;
const RISE_PX = 24;
/** Two frames: motion starts its animations on the first frame it gets, not at the call. */
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 8;

/** Grades `motion-core/stagger-nodes` from the dots' positions and opacities in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const dots = ctx.queryAll('.dot').map((el) => ({ el, rise: [] as number[], fade: [] as number[] }));
  if (dots.length !== 4) throw new Error('the grader needs the four `.dot` elements from the starter markup');
  await frames.play(SAMPLE_FRAMES, () => {
    for (const { el, rise, fade } of dots) {
      const opacity = pxNumber(ctx.computed(el, 'opacity'));
      const offset = ctx.matrix(el).f;
      // On the virtual clock, motion moves a waiting element to its starting point only when its turn comes.
      rise.push(opacity === 0 && offset === 0 ? 0 : 1 - offset / RISE_PX);
      fade.push(opacity);
    }
  });

  const kinds = [
    { what: 'rises 24px', runs: dots.map(({ rise }) => linearRun(rise)) },
    { what: 'fades in', runs: dots.map(({ fade }) => linearRun(fade)) },
  ];
  for (const { what, runs } of kinds) {
    const durations = runs.map((run) => run?.durationMs ?? Number.NaN);
    ctx.expect(
      durations.every((ms) => Math.abs(ms - 300) <= TIME_EPSILON_MS),
      {
        message: `Every dot ${what} at an even pace over 300ms`,
        hint: "Keep the values and the options `{ duration: 0.3, ease: 'linear' }` from the starter.",
        actual: durations.map((ms) => (Number.isNaN(ms) ? 'no even movement' : `${ms.toFixed(0)}ms`)).join(', '),
        expected: '300ms each',
      },
    );
    const starts = runs.map((run) => run?.startMs ?? Number.NaN);
    const [first = Number.NaN] = starts;
    ctx.expect(
      first <= START_EPSILON_MS && starts.every((ms, index) => Math.abs(ms - first - index * 100) <= TIME_EPSILON_MS),
      {
        message: `Each dot ${what} 100ms after the one before it`,
        hint: 'Add `delay: stagger(0.1)` to the options. motion counts in seconds.',
        actual: starts.map((ms) => (Number.isNaN(ms) ? 'never' : `${ms.toFixed(0)}ms`)).join(', '),
        expected: 'starting at 0ms, 100ms, 200ms, 300ms',
      },
    );
  }

  ctx.expect(/\bstagger\s*\(/.test(withoutComments(ctx.source('index.ts'))), {
    message: 'The delays come from `stagger()`',
    hint: "Import it next to `animate`: `import { animate, stagger } from 'motion';`",
  });
}
