import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';
import { trackLayoutReads } from '@/sandbox/layout-reads';

const BAR_COUNT = 6;
const FULL_LENGTH = 240;
const LENGTH_EPSILON_PX = 2;
/** 66 frames are 1100ms, past the last bar's 300ms delay and its 600ms sweep. */
const SAMPLE_FRAMES = 66;

/** The bar's length after `ms`: a linear 600ms sweep that starts `index * 60`ms in. */
function expectedLength(index: number, ms: number): number {
  return FULL_LENGTH * Math.min(Math.max((ms - index * 60) / 600, 0), 1);
}

/**
 * Grades `performance/layout-thrash`. The point is something that must NOT happen: the frame loop
 * must not read layout. The grader counts reads while the bars sweep, and takes its own
 * measurements untracked. Sample `i` is taken `(i + 1)` frames in.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const bars = ctx.queryAll('.bar');
  if (bars.length !== BAR_COUNT) {
    throw new Error(`the grader needs the ${BAR_COUNT} \`.bar\` elements from the starter markup — keep all of them`);
  }

  const samples: { lengths: number[]; widths: string[] }[] = [];
  const layout = trackLayoutReads();
  try {
    await forEachStep(SAMPLE_FRAMES, async () => {
      await ctx.time.stepFrames(1);
      samples.push({
        lengths: layout.untracked(() => bars.map((bar) => bar.getBoundingClientRect().width)),
        widths: bars.map((bar) => ctx.computed(bar, 'width')),
      });
    });
  } finally {
    layout.restore();
  }

  const lengthAt = (index: number, ms: number): number =>
    samples[Math.round(ms / ctx.time.frameMs) - 1]?.lengths[index] ?? Number.NaN;

  ctx.expectClose(lengthAt(0, 300), expectedLength(0, 300), LENGTH_EPSILON_PX, {
    message: 'At 300ms the first bar is half-way through its sweep',
    hint: 'Keep the progress calculation: clamp `elapsed / 600` between 0 and 1.',
  });
  ctx.expectClose(lengthAt(5, 300), 0, LENGTH_EPSILON_PX, {
    message: 'At 300ms the last bar is only about to start',
    hint: 'Each bar starts `index * 60` milliseconds after the first.',
  });
  ctx.expectClose(lengthAt(5, 600), expectedLength(5, 600), LENGTH_EPSILON_PX, {
    message: 'At 600ms the last bar is half-way through its own sweep',
    hint: 'Each bar starts `index * 60` milliseconds after the first, and takes 600ms.',
  });
  const finalLengths = samples.at(-1)?.lengths ?? [];
  ctx.expect(
    finalLengths.every((length) => Math.abs(length - FULL_LENGTH) <= LENGTH_EPSILON_PX),
    {
      message: 'Every bar ends at its full 240px',
      hint: 'The sweep ends at `scaleX(1)`, on a bar that is `width: 240px` in the CSS.',
      actual: finalLengths.map((length) => length.toFixed(0)).join(', '),
      expected: '240 for each bar',
    },
  );

  const widths = new Set(samples.flatMap((sample) => sample.widths));
  ctx.expect(widths.size === 1, {
    message: 'The computed `width` never changes while the bars sweep',
    hint: 'Set `width: 240px` in the CSS, and animate `transform: scaleX(…)` instead of `style.width`.',
    actual: `${widths.size} different widths`,
    expected: 'one width, for every bar in every frame',
  });
  ctx.expect(layout.count() <= BAR_COUNT, {
    message: 'Layout is read at most once per bar in total, not once per frame',
    hint: 'Do not measure inside the loop. The full length is a constant you already know.',
    actual: `${layout.count()} layout reads in ${SAMPLE_FRAMES} frames`,
    expected: `at most ${BAR_COUNT}`,
  });
}
