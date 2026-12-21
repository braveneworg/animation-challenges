import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun, type LinearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const SHIFT_PX = 24;
const STEP_MS = 120;
/** Either direction takes 44 frames, 0.74 seconds, plus a few for the handovers. */
const SAMPLE_FRAMES = 58;
const TIME_EPSILON_MS = 8;
/** Motion waits for a promise, and starts the next animation on the frame after that. */
const HANDOVER_MS = 51;

const startOf = (run: LinearRun | null | undefined): number => run?.startMs ?? Number.NaN;
const endOf = (run: LinearRun | null | undefined): number => startOf(run) + (run?.durationMs ?? Number.NaN);

/**
 * Grades the measurable part of `motion-orchestration/exit-reverse`: order, rhythm and timing in both
 * directions. Whether it feels like the same movement backwards is for the rubric.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const toggle = ctx.query('.toggle');
  const stage = ctx.query('.stage');
  const steps = ctx.queryAll('.step');
  if (toggle === null || stage === null || steps.length !== 3) {
    throw new Error('the grader needs `.toggle`, `.stage` and three `.step` elements — keep the class names');
  }
  /** Progress from hidden (0) to shown (1). An element that was removed counts as hidden. */
  const opacityOf = (el: Element): number => (el.isConnected ? pxNumber(ctx.computed(el, 'opacity')) : 0);
  const placeOf = (el: Element): number => (el.isConnected ? 1 + ctx.matrix(el).e / SHIFT_PX : 0);
  const record = async (progressOf: (shown: number) => number) => {
    const panel: number[] = [];
    const fades: number[][] = steps.map(() => []);
    const slides: number[][] = steps.map(() => []);
    await frames.play(SAMPLE_FRAMES, () => {
      panel.push(progressOf(opacityOf(stage)));
      for (const [index, step] of steps.entries()) {
        fades[index]?.push(progressOf(opacityOf(step)));
        slides[index]?.push(progressOf(placeOf(step)));
      }
    });
    return {
      panel: linearRun(panel),
      fades: fades.map((progress) => linearRun(progress)),
      slides: slides.map((progress) => linearRun(progress)),
    };
  };
  const expectRhythm = (when: string, runs: readonly (LinearRun | null)[], order: string, hint: string): void => {
    const starts = runs.map(startOf);
    ctx.expect(
      runs.every((run) => run !== null && Math.abs(run.durationMs - 300) <= TIME_EPSILON_MS) &&
        starts.every(
          (start, index) => index === 0 || Math.abs(start - (starts[index - 1] ?? 0) - STEP_MS) <= TIME_EPSILON_MS,
        ),
      {
        message: `${when} ${order}, 120ms apart, at an even pace over 300ms`,
        hint,
        actual: runs
          .map((run) =>
            run === null ? 'no even movement' : `${startOf(run).toFixed(0)} to ${endOf(run).toFixed(0)}ms`,
          )
          .join(', '),
        expected: '300ms each, and each 120ms after the last',
      },
    );
  };

  const entrance = await record((shown) => shown);
  const KEEP = 'Leave the `shown` variants as they are in the starter.';
  expectRhythm('On opening, the steps fade in', entrance.fades, 'from the first to the last', KEEP);
  expectRhythm('On opening, the steps slide in', entrance.slides, 'from the first to the last', KEEP);
  ctx.expect(
    startOf(entrance.panel) <= HANDOVER_MS &&
      Math.abs((entrance.panel?.durationMs ?? Number.NaN) - 200) <= TIME_EPSILON_MS,
    {
      message: 'On opening, the panel fades in at once, at an even pace over 200ms',
      hint: KEEP,
      actual: entrance.panel === null ? 'no even fade' : `${entrance.panel.durationMs.toFixed(0)}ms`,
      expected: '200ms',
    },
  );
  const wait = startOf(entrance.fades[0]) - endOf(entrance.panel);
  ctx.expect(wait >= -1 && wait <= HANDOVER_MS, {
    message: 'On opening, the first step starts when the panel is there',
    hint: KEEP,
    actual: `panel there at ${endOf(entrance.panel).toFixed(0)}ms, step from ${startOf(entrance.fades[0]).toFixed(0)}ms on`,
    expected: 'the step begins where the panel ends',
  });

  await ctx.click(toggle);
  const exit = await record((shown) => 1 - shown);
  const FROM_LAST = "In the panel's `hidden` transition, add `delayChildren: stagger(0.12, { from: 'last' })`.";
  expectRhythm('On closing, the steps fade out', exit.fades.toReversed(), 'from the last to the first', FROM_LAST);
  expectRhythm('On closing, the steps slide back', exit.slides.toReversed(), 'from the last to the first', FROM_LAST);
  ctx.expect(startOf(exit.fades[2]) <= HANDOVER_MS, {
    message: 'On closing, the last step starts at once',
    hint: 'No `startDelay` is needed for the exit.',
    actual: `from ${startOf(exit.fades[2]).toFixed(0)}ms on`,
    expected: 'from 0ms on',
  });

  const stepsGone = endOf(exit.fades[0]);
  const panelStart = startOf(exit.panel);
  ctx.expect(panelStart >= stepsGone - 1 && panelStart <= stepsGone + HANDOVER_MS, {
    message: 'The panel starts to fade when the last remaining step has gone',
    hint: "In the panel's `hidden` transition, add `when: 'afterChildren'`.",
    actual: `steps gone at ${stepsGone.toFixed(0)}ms, panel from ${panelStart.toFixed(0)}ms on`,
    expected: 'the panel begins where the steps end',
  });
  ctx.expect(exit.panel !== null && Math.abs(exit.panel.durationMs - 200) <= TIME_EPSILON_MS, {
    message: 'The panel fades out at an even pace over 200ms',
    hint: "Keep `duration: 0.2, ease: 'linear'` in the panel's `hidden` transition.",
    actual: exit.panel === null ? 'no even fade' : `${exit.panel.durationMs.toFixed(0)}ms`,
    expected: '200ms',
  });
  ctx.expect(ctx.query('.stage') === null, {
    message: 'In the end the panel is removed from the page',
    hint: 'Keep `<AnimatePresence>` around the condition, and `exit="hidden"` on the panel.',
    actual: 'still on the page',
    expected: 'removed',
  });
}
