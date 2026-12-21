import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';
import { linearRun, type LinearRun } from '@/sandbox/linear-run';

/** Three moves of 18 frames, and a few more for the changeovers. */
const SAMPLE_FRAMES = 70;
/** Between two moves, the awaiting function has to wake up and motion has to start: up to three frames. */
const HANDOVER_MS = 51;
const DURATION_EPSILON_MS = 8;
const MOVES = [
  { name: 'slides 120px to the right', line: "await animate('.runner', { x: 120 }, STEP);" },
  { name: 'grows to 1.2 times its size', line: "await animate('.runner', { scale: 1.2 }, STEP);" },
  { name: 'turns 90 degrees', line: "await animate('.runner', { rotate: 90 }, STEP);" },
] as const;

/** Grades `motion-react-basics/use-animate-sequence`: each move has to begin when the last one ends. */
export async function grade(ctx: GradeContext): Promise<void> {
  const [play, otherPlay] = ctx.queryAll('.play');
  const [runner, otherRunner] = ctx.queryAll('.runner');
  if (!play || !otherPlay || !runner || !otherRunner) {
    throw new Error('the grader needs two lanes, each with a `.play` button and a `.runner` — keep the class names');
  }
  /** How far each of the three moves has come, from 0 to 1. */
  const progressOf = (el: Element): readonly [number, number, number] => {
    const { a, b, e } = ctx.matrix(el);
    return [e / 120, (Math.hypot(a, b) - 1) / 0.2, Math.atan2(b, a) / (Math.PI / 2)];
  };
  const isUntouched = (el: Element): boolean => progressOf(el).every((progress) => Math.abs(progress) <= 0.001);

  await ctx.time.stepFrames(1);
  await ctx.click(play);
  const samples: (readonly [number, number, number])[] = [];
  let otherStayed = true;
  await forEachStep(SAMPLE_FRAMES, async () => {
    await ctx.time.stepFrames(1);
    samples.push(progressOf(runner));
    otherStayed &&= isUntouched(otherRunner);
  });

  let previousEnd = 0;
  for (const [index, { name, line }] of MOVES.entries()) {
    const run: LinearRun | null = linearRun(samples.map((sample) => sample[index] ?? Number.NaN));
    ctx.expect(run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS, {
      message: `The runner ${name} at an even pace over 300ms`,
      hint: `Give this move a line of its own: \`${line}\``,
      actual: run === null ? 'no even movement from start to end' : `${run.durationMs.toFixed(0)}ms`,
      expected: '300ms',
    });
    const start = run?.startMs ?? Number.NaN;
    // One millisecond early is a rounding matter. Anything more is an overlap.
    ctx.expect(start >= previousEnd - 1 && start <= previousEnd + HANDOVER_MS, {
      message: index === 0 ? `It ${name} as soon as Play is pressed` : `It ${name} only when the move before is done`,
      hint: 'Put `await` in front of every call to `animate()`, so that the next line waits.',
      actual: `from ${start.toFixed(0)}ms on`,
      expected: `from ${previousEnd.toFixed(0)}ms on`,
    });
    previousEnd = start + (run?.durationMs ?? Number.NaN);
  }

  ctx.expect(otherStayed, {
    message: 'The other lane does not move',
    hint: 'Use the `animate` that `useAnimate` returns, and keep `ref={scope}` on the lane.',
  });
  await ctx.click(otherPlay);
  await ctx.time.stepFrames(9);
  ctx.expect((progressOf(otherRunner)[0] ?? 0) > 0.2, {
    message: 'Its own Play button moves it',
    hint: 'Each lane needs its own scope: call `useAnimate` inside `Lane`.',
  });
}
