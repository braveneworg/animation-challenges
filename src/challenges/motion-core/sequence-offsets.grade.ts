import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** The sequence is 36 frames long, 0.6 seconds. */
const SAMPLE_FRAMES = 50;
const RISE_PX = 40;
/** Two frames: motion starts its animations on the first frame it gets, not at the call. */
const TIME_EPSILON_MS = 34;
const CARDS = [
  { selector: '.one', name: 'first', startMs: 0, hint: 'The first segment needs no `at`.' },
  { selector: '.two', name: 'second', startMs: 200, hint: "Give the second segment the option `at: '-0.2'`." },
  { selector: '.three', name: 'third', startMs: 200, hint: "Give the third segment the option `at: '<'`." },
] as const;

/** Grades `motion-core/sequence-offsets` from the cards' positions and opacities in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const cards = CARDS.map((card) => {
    const el = ctx.query(card.selector);
    if (el === null) throw new Error('the grader needs `.one`, `.two` and `.three` — keep the class names');
    return { ...card, el, rise: [] as number[], fade: [] as number[] };
  });
  await frames.play(SAMPLE_FRAMES, () => {
    for (const { el, rise, fade } of cards) {
      const opacity = pxNumber(ctx.computed(el, 'opacity'));
      const offset = ctx.matrix(el).f;
      // While it waits, motion hides the element but does not move it to its starting point yet.
      rise.push(opacity === 0 && offset === 0 ? 0 : 1 - offset / RISE_PX);
      fade.push(opacity);
    }
  });

  for (const { name, startMs, hint, rise, fade } of cards) {
    const runs = [
      { what: 'rises 40px', run: linearRun(rise) },
      { what: 'fades in', run: linearRun(fade) },
    ];
    for (const { what, run } of runs) {
      ctx.expect(run !== null && Math.abs(run.durationMs - 400) <= TIME_EPSILON_MS, {
        message: `The ${name} card ${what} at an even pace over 400ms`,
        hint: "Keep the values and the options `{ duration: 0.4, ease: 'linear' }` from the starter.",
        actual: run === null ? 'no even movement from start to end' : `${run.durationMs.toFixed(0)}ms`,
        expected: '400ms',
      });
      ctx.expect(run !== null && Math.abs(run.startMs - startMs) <= TIME_EPSILON_MS, {
        message: `The ${name} card ${what} from ${startMs}ms on`,
        hint,
        actual: run === null ? 'no even movement from start to end' : `from ${run.startMs.toFixed(0)}ms on`,
        expected: `from ${startMs}ms on`,
      });
    }
  }

  const calls = ctx.source('index.ts').match(/\banimate\s*\(/g)?.length ?? 0;
  ctx.expect(calls === 1, {
    message: 'All of it is one call to `animate()`',
    hint: 'Pass a single array that holds the three segments: `animate([[…], […], […]])`.',
    actual: `${calls} call(s)`,
    expected: 1,
  });
}
