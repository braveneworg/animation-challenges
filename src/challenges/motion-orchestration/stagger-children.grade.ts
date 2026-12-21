import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const RISE_PX = 24;
const FIRST_START_MS = 200;
const STEP_MS = 120;
/** The last tile is done after 52 frames, 0.86 seconds. */
const SAMPLE_FRAMES = 64;
/** Two frames: React mounts first, and motion starts on the first frame it gets. */
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 8;

/** Grades `motion-orchestration/stagger-children` from every tile's position and opacity in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const tiles = ctx.queryAll('.tile').map((el) => ({ el, rise: [] as number[], fade: [] as number[] }));
  if (tiles.length !== 4) throw new Error('the grader needs the four `.tile` elements — keep the className');
  await frames.play(SAMPLE_FRAMES, () => {
    for (const { el, rise, fade } of tiles) {
      rise.push(1 - ctx.matrix(el).f / RISE_PX);
      fade.push(pxNumber(ctx.computed(el, 'opacity')));
    }
  });

  for (const { what, runs } of [
    { what: 'rises 24px', runs: tiles.map(({ rise }) => linearRun(rise)) },
    { what: 'fades in', runs: tiles.map(({ fade }) => linearRun(fade)) },
  ]) {
    const durations = runs.map((run) => run?.durationMs ?? Number.NaN);
    ctx.expect(
      durations.every((ms) => Math.abs(ms - 300) <= TIME_EPSILON_MS),
      {
        message: `Every tile ${what} at an even pace over 300ms`,
        hint: "Leave the tiles' own variants as they are in the starter.",
        actual: durations.map((ms) => (Number.isNaN(ms) ? 'no even movement' : `${ms.toFixed(0)}ms`)).join(', '),
        expected: '300ms each',
      },
    );
    const starts = runs.map((run) => run?.startMs ?? Number.NaN);
    const [first = Number.NaN] = starts;
    ctx.expect(first >= FIRST_START_MS - TIME_EPSILON_MS && first <= FIRST_START_MS + START_EPSILON_MS, {
      message: `The first tile ${what} from 200ms on`,
      hint: 'Hold all tiles back with `startDelay`: `stagger(0.12, { startDelay: 0.2 })`.',
      actual: `from ${first.toFixed(0)}ms on`,
      expected: 'from 200ms on',
    });
    const gaps = starts.slice(1).map((start, index) => start - (starts[index] ?? Number.NaN));
    ctx.expect(
      gaps.every((gap) => Math.abs(gap - STEP_MS) <= TIME_EPSILON_MS),
      {
        message: `Each of the others ${what} 120ms after the one before it`,
        hint: "Add `transition: { delayChildren: stagger(0.12, …) }` to the parent's `shown` variant.",
        actual: gaps.map((gap) => `${gap.toFixed(0)}ms`).join(', '),
        expected: '120ms each time',
      },
    );
  }

  ctx.expect(!/\bdelay\s*:/.test(withoutComments(ctx.source('App.tsx'))), {
    message: 'No tile has a `delay` of its own',
    hint: 'Let the parent work out the delays, with `delayChildren` in its `shown` variant.',
  });
}
