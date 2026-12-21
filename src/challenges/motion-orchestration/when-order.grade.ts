import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun, type LinearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** Opening takes 42 frames and closing 36, plus a few for the handovers. */
const SAMPLE_FRAMES = 54;
const FADE_MS = 300;
const DURATION_EPSILON_MS = 17;
/** Motion waits for a promise, and starts the next animation on the frame after that. */
const HANDOVER_MS = 51;

const endOf = (run: LinearRun | null): number => (run === null ? Number.NaN : run.startMs + run.durationMs);
const describe = (run: LinearRun | null): string =>
  run === null ? 'no even fade' : `${run.startMs.toFixed(0)} to ${endOf(run).toFixed(0)}ms`;

/** Grades `motion-orchestration/when-order` by opening and closing the sheet, frame by frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const toggle = ctx.query('.toggle');
  const sheet = ctx.query('.sheet');
  const [firstLine, secondLine] = ctx.queryAll('.line');
  if (toggle === null || sheet === null || !firstLine || !secondLine) {
    throw new Error('the grader needs `.toggle`, `.sheet` and two `.line` elements — keep the class names');
  }
  const elements = [sheet, firstLine, secondLine];
  const record = async (progressOf: (opacity: number) => number): Promise<readonly (LinearRun | null)[]> => {
    const samples: number[][] = elements.map(() => []);
    await ctx.click(toggle);
    await frames.play(SAMPLE_FRAMES, () => {
      for (const [index, el] of elements.entries()) {
        samples[index]?.push(progressOf(pxNumber(ctx.computed(el, 'opacity'))));
      }
    });
    return samples.map((progress) => linearRun(progress));
  };
  const expectFades = (when: string, runs: readonly (LinearRun | null)[]): void => {
    ctx.expect(
      runs.every((run) => run !== null && Math.abs(run.durationMs - FADE_MS) <= DURATION_EPSILON_MS),
      {
        message: `${when}, the sheet and both lines fade at an even pace over 300ms`,
        hint: 'Keep `duration: 0.3` and `linear` in every transition, and add only `when`.',
        actual: runs.map((run) => (run === null ? 'no even fade' : `${run.durationMs.toFixed(0)}ms`)).join(', '),
        expected: '300ms each',
      },
    );
  };
  const isBetween = (value: number, from: number, to: number): boolean => value >= from && value <= to;

  await frames.play(1);
  ctx.expect(
    elements.every((el) => pxNumber(ctx.computed(el, 'opacity')) <= 0.01),
    {
      message: 'At first the sheet and its lines are hidden',
      hint: 'Keep `initial="hidden"` on the sheet, and `opacity: 0` in both `hidden` variants.',
    },
  );

  const opening = await record((opacity) => opacity);
  const [openSheet = null, openFirst = null, openSecond = null] = opening;
  expectFades('On opening', opening);
  ctx.expect(isBetween(openSheet?.startMs ?? Number.NaN, 0, HANDOVER_MS), {
    message: 'On opening, the sheet starts at once',
    hint: "In `shown`, the sheet goes first: `when: 'beforeChildren'`.",
    actual: describe(openSheet),
    expected: '0 to 300ms',
  });
  ctx.expect(isBetween(openFirst?.startMs ?? Number.NaN, endOf(openSheet) - 1, endOf(openSheet) + HANDOVER_MS), {
    message: 'The first line starts when the sheet is fully there',
    hint: "Add `when: 'beforeChildren'` to the sheet's transition in `shown`.",
    actual: `sheet ${describe(openSheet)}, line ${describe(openFirst)}`,
    expected: 'the line begins where the sheet ends',
  });
  const gap = (openSecond?.startMs ?? Number.NaN) - (openFirst?.startMs ?? Number.NaN);
  ctx.expect(Math.abs(gap - 100) <= DURATION_EPSILON_MS, {
    message: 'The second line starts 100ms after the first',
    hint: 'Keep `delayChildren: stagger(0.1)` in `shown`.',
    actual: `${gap.toFixed(0)}ms`,
    expected: '100ms',
  });

  const closing = await record((opacity) => 1 - opacity);
  const [closeSheet = null, closeFirst = null, closeSecond = null] = closing;
  expectFades('On closing', closing);
  ctx.expect(
    [closeFirst, closeSecond].every((run) => isBetween(run?.startMs ?? Number.NaN, 0, HANDOVER_MS)),
    {
      message: 'On closing, both lines start to fade at once',
      hint: "In `hidden`, the children go first: `when: 'afterChildren'`.",
      actual: `${describe(closeFirst)}, ${describe(closeSecond)}`,
      expected: '0 to 300ms each',
    },
  );
  const linesGone = Math.max(endOf(closeFirst), endOf(closeSecond));
  ctx.expect(isBetween(closeSheet?.startMs ?? Number.NaN, linesGone - 1, linesGone + HANDOVER_MS), {
    message: 'The sheet starts to fade when both lines are gone',
    hint: "Add `when: 'afterChildren'` to the sheet's transition in `hidden`.",
    actual: `lines gone at ${linesGone.toFixed(0)}ms, sheet ${describe(closeSheet)}`,
    expected: 'the sheet begins where the lines end',
  });
}
