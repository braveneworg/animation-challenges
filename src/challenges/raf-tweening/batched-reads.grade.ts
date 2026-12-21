import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';
import { trackLayoutReads } from '@/sandbox/layout-reads';

const TALLEST_PX = 160;
const GROWTH_FRAMES = 18;
const HEIGHT_EPSILON_PX = 0.5;
const PROGRESS_CHECKS = [
  { frame: 1, when: 'Right after the press, the cards are still drawn at their old heights' },
  { frame: 5, when: 'After 83ms, each card has covered just over a quarter of the difference' },
  { frame: 9, when: 'Half-way, at 150ms, each card has covered half of the difference' },
  { frame: 14, when: 'After 233ms, each card has covered just over three quarters of it' },
] as const;

/**
 * Grades `raf-tweening/batched-reads`. The order of reads and writes is observed directly: a style
 * write leaves a mutation record at once, so each layout read can check whether one came before it.
 *
 * The 300ms growth is 18 frames. A submission that takes its start time from the first frame runs
 * one frame behind one that takes it from the press, so each check accepts both.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.equalize');
  const columns = ctx.query('.columns');
  const cards = ctx.queryAll('.card').filter((card) => card instanceof HTMLElement);
  if (button === null || columns === null || cards.length !== 8) {
    throw new Error('the grader needs `.equalize`, `.columns` and the eight `.card` elements from the starter');
  }
  const before = cards.map((card) => ({ height: card.offsetHeight, width: card.offsetWidth }));

  await ctx.time.stepFrames(1);
  let hasWritten = false;
  let lateReads = 0;
  const readsPerCard = new Map<unknown, number>(cards.map((card) => [card, 0]));
  const writes = new MutationObserver(() => {
    hasWritten = true;
  });
  writes.observe(columns, { attributeFilter: ['style', 'class'], subtree: true });
  const layout = trackLayoutReads((target) => {
    if (writes.takeRecords().length > 0) hasWritten = true;
    if (hasWritten) lateReads += 1;
    const reads = readsPerCard.get(target);
    if (reads !== undefined) readsPerCard.set(target, reads + 1);
  });

  /** Every card has to be drawn at a height between `from` and `to` of its way to the tallest. */
  const expectDrawn = (message: string, [from, to]: readonly [number, number], hint: string): void => {
    const drawn = layout.untracked(() => cards.map((card) => card.getBoundingClientRect().height));
    const heightAt = (index: number, progress: number): number => {
      const start = before[index]?.height ?? Number.NaN;
      return start + (TALLEST_PX - start) * progress;
    };
    const isInPlace = drawn.every(
      (height, index) =>
        height >= heightAt(index, from) - HEIGHT_EPSILON_PX && height <= heightAt(index, to) + HEIGHT_EPSILON_PX,
    );
    ctx.expect(isInPlace, {
      message,
      hint,
      actual: drawn.map((height) => height.toFixed(0)).join(', '),
      expected: drawn.map((_, index) => heightAt(index, to).toFixed(0)).join(', '),
    });
  };
  const layoutProblem = (): string | undefined =>
    layout.untracked(() => {
      const wrong = cards.find(
        (card, index) => card.offsetHeight !== TALLEST_PX || card.offsetWidth !== before[index]?.width,
      );
      return wrong && `a card of ${wrong.offsetWidth} × ${wrong.offsetHeight}px`;
    });

  const layoutProblems: string[] = [];
  try {
    await ctx.click(button);
    await forEachStep(GROWTH_FRAMES + 1, async (index) => {
      await ctx.time.stepFrames(1);
      const problem = layoutProblem();
      if (problem !== undefined) layoutProblems.push(problem);
      const check = PROGRESS_CHECKS.find(({ frame }) => frame === index + 1);
      if (check === undefined) return;
      expectDrawn(
        check.when,
        [(check.frame - 1) / GROWTH_FRAMES, check.frame / GROWTH_FRAMES],
        'Keep the `grow` function from the starter, and pass it `oldHeight / tallest`.',
      );
    });
    expectDrawn(
      'After 300ms every card is 160px tall',
      [1, 1],
      'Set every card to the height of the tallest, and let the transform end at `scaleY(1)`.',
    );
  } finally {
    layout.restore();
    writes.disconnect();
  }

  ctx.expect(layoutProblems.length === 0, {
    message: 'From the first frame on, the real size of every card is final: 32px wide and 160px tall',
    hint: 'Write the final `height` once, before the animation, and animate only `transform`.',
    actual: layoutProblems[0] ?? 'final',
    expected: 'final in every frame',
  });
  const reads = [...readsPerCard.values()];
  ctx.expect(
    reads.every((count) => count === 1),
    {
      message: 'One press measures every card, and each of them once',
      hint: 'Collect the heights in one array with `card.offsetHeight`, and find the tallest from that array.',
      actual: `${reads.join(', ')} measurement(s) per card`,
      expected: '1 for each card',
    },
  );
  ctx.expect(lateReads === 0, {
    message: 'Nothing is measured after the first style has been written',
    hint: 'Use two passes over the cards: one that only reads, then one that only writes.',
    actual: `${lateReads} layout read(s) after a write`,
    expected: 0,
  });
  ctx.expect(ctx.animations().length === 0, {
    message: 'The growth comes from the `requestAnimationFrame` loop',
    hint: 'Keep the `grow` function from the starter. No CSS transition is needed.',
    actual: `${ctx.animations().length} animation(s)`,
    expected: 'none',
  });
}
