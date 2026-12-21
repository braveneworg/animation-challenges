import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** The sequence is 36 frames long, 0.6 seconds. */
const SAMPLE_FRAMES = 50;
const RISE_PX = 40;
/** Two frames: motion starts its animations on the first frame it gets, not at the call. */
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 8;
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
  /** Total duration and delay of every animation that motion has handed to the browser. */
  const timings = new Set<string>();
  await frames.play(SAMPLE_FRAMES, () => {
    for (const { el, rise, fade } of cards) {
      for (const animation of ctx.animations(el)) {
        const { delay, duration } = ctx.timingOf(animation);
        timings.add(`${String(duration)}ms with a delay of ${String(delay)}ms`);
      }
      const opacity = pxNumber(ctx.computed(el, 'opacity'));
      const offset = ctx.matrix(el).f;
      // On the virtual clock, motion moves a waiting element to its starting point only when its turn comes.
      rise.push(opacity === 0 && offset === 0 ? 0 : 1 - offset / RISE_PX);
      fade.push(opacity);
    }
  });

  // `y` and `opacity` run on different engines, which may start a frame apart. Each is compared with its own kind.
  const originOf = (samples: readonly number[] = []): number => linearRun(samples)?.startMs ?? Number.NaN;
  const origins = { rise: originOf(cards[0]?.rise), fade: originOf(cards[0]?.fade) };
  const isOnTime = (actual: number, expected: number, origin: number): boolean =>
    expected === 0 ? actual <= START_EPSILON_MS : Math.abs(actual - origin - expected) <= TIME_EPSILON_MS;
  for (const { name, startMs, hint, rise, fade } of cards) {
    const runs = [
      { what: 'rises 40px', run: linearRun(rise), origin: origins.rise },
      { what: 'fades in', run: linearRun(fade), origin: origins.fade },
    ];
    for (const { what, run, origin } of runs) {
      ctx.expect(run !== null && Math.abs(run.durationMs - 400) <= TIME_EPSILON_MS, {
        message: `The ${name} card ${what} at an even pace over 400ms`,
        hint: "Keep the values and the options `{ duration: 0.4, ease: 'linear' }` from the starter.",
        actual: run === null ? 'no even movement from start to end' : `${run.durationMs.toFixed(0)}ms`,
        expected: '400ms',
      });
      ctx.expect(run !== null && isOnTime(run.startMs, startMs, origin), {
        message: `The ${name} card ${what} from ${startMs}ms on`,
        hint,
        actual: run === null ? 'no even movement from start to end' : `from ${run.startMs.toFixed(0)}ms on`,
        expected: `from ${startMs}ms on`,
      });
    }
  }

  ctx.expect(timings.size === 1, {
    message: 'The three cards share one timeline',
    hint: 'Let the sequence do the timing: three segments in one array, with `at` and without `delay`.',
    actual: [...timings].join(' and '),
    expected: 'one timing for all',
  });
  const calls = withoutComments(ctx.source('index.ts')).match(/\banimate\s*\(/g)?.length ?? 0;
  ctx.expect(calls === 1, {
    message: 'All of it is one call to `animate()`',
    hint: 'Pass a single array that holds the three segments: `animate([[…], […], […]])`.',
    actual: `${calls} call(s)`,
    expected: 1,
  });
}
