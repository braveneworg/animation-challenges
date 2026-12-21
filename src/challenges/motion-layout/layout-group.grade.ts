import type { GradeContext } from '@/sandbox/grade-context';
import { withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const GAP_PX = 12;
/** The cards move for 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 26;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-layout/layout-group` from the place of both cards in every frame, while the first opens and closes. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const [first, second] = ctx.queryAll('.acc');
  const [head, secondHead] = ctx.queryAll('.head');
  if (!first || !second || !head || !secondHead) {
    throw new Error('the grader needs two `.acc` cards with a `.head` button each — keep the class names');
  }
  await frames.play(1);

  const press = async (when: string, direction: string): Promise<number> => {
    const heightBefore = first.getBoundingClientRect().height;
    const heights: number[] = [];
    const tops: number[] = [];
    const gaps: number[] = [];
    const secondHeight = second.getBoundingClientRect().height;
    let secondChange = 0;
    const topBefore = second.getBoundingClientRect().top;
    await ctx.click(head);
    await frames.play(SAMPLE_FRAMES, () => {
      const upper = first.getBoundingClientRect();
      const lower = second.getBoundingClientRect();
      heights.push(upper.height);
      tops.push(lower.top);
      gaps.push(lower.top - upper.bottom);
      secondChange = Math.max(secondChange, Math.abs(lower.height - secondHeight));
    });
    const change = first.getBoundingClientRect().height - heightBefore;
    for (const { what, samples, from, hint } of [
      {
        what: 'the first card changes its height',
        samples: heights,
        from: heightBefore,
        hint: 'Leave `layout` and `transition={SLIDE}` on the cards.',
      },
      {
        what: `the second card slides ${direction}`,
        samples: tops,
        from: topBefore,
        hint: 'Wrap both cards in `<LayoutGroup>`, so that the second is measured when the first one changes.',
      },
    ]) {
      const run = change === 0 ? null : linearRun(samples.map((value) => (value - from) / change));
      ctx.expect(
        run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
        {
          message: `${when}, ${what} over 0.3 seconds, at an even pace`,
          hint,
          actual: run === null ? 'a jump, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
          expected: '300ms',
        },
      );
    }
    const worst = Math.max(...gaps.map((gap) => Math.abs(gap - GAP_PX)));
    ctx.expect(worst <= 0.5, {
      message: `${when}, the gap between the cards stays 12px`,
      hint: 'Both cards need the same transition, and have to be in the same `<LayoutGroup>`.',
      actual: `off by up to ${worst.toFixed(1)}px`,
      expected: '12px in every frame',
    });
    ctx.expect(secondChange <= 0.5, {
      message: `${when}, the second card keeps its height`,
      hint: 'Leave `isOpen` inside `Card`, so that each card has its own.',
    });
    return change;
  };

  const opened = await press('On opening', 'down');
  ctx.expect(opened > 0, {
    message: 'Opening the first card makes it taller',
    hint: 'Keep the text that is shown when `isOpen` is true.',
  });
  const closed = await press('On closing', 'up');
  ctx.expect(Math.abs(opened + closed) <= 0.5, {
    message: 'Closing it brings back its first height',
    hint: 'Let the button switch `isOpen` back.',
  });

  const closedHeights = [first, second].map((card) => card.getBoundingClientRect().height);
  await ctx.click(secondHead);
  await frames.play(SAMPLE_FRAMES);
  const [firstGrowth = 0, secondGrowth = 0] = [first, second].map(
    (card, index) => card.getBoundingClientRect().height - (closedHeights[index] ?? 0),
  );
  ctx.expect(Math.abs(firstGrowth) <= 0.5 && secondGrowth > 1, {
    message: 'Pressing the second header opens only the second card',
    hint: 'Leave `isOpen` inside `Card`, so that each card has its own.',
  });

  const code = withoutComments(ctx.source('App.tsx'));
  ctx.expect(/<(?:\w+\.)?LayoutGroup\b/.test(code), {
    message: 'A `LayoutGroup` connects the cards',
    hint: "Import `LayoutGroup` from `'motion/react'` and wrap it around both cards.",
  });
}
