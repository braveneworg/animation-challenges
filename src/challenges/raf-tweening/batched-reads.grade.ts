import type { GradeContext } from '@/sandbox/grade-context';
import { trackLayoutReads } from '@/sandbox/layout-reads';

const TALLEST_PX = 160;
const HEIGHT_EPSILON_PX = 1;
/** One frame of the shortest card's growth is just over 6px. */
const GROWTH_EPSILON_PX = 8;

/**
 * Grades `raf-tweening/batched-reads`. The order of reads and writes is observed directly: a style
 * write leaves a mutation record at once, so each layout read can check whether one came before it.
 * 9 frames are 150ms, half of the growth, and 21 are 350ms, past its end.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.equalize');
  const columns = ctx.query('.columns');
  const cards = ctx.queryAll('.card').filter((card) => card instanceof HTMLElement);
  if (button === null || columns === null || cards.length !== 8) {
    throw new Error('the grader needs `.equalize`, `.columns` and the eight `.card` elements from the starter');
  }
  const before = cards.map((card) => card.offsetHeight);

  await ctx.time.stepFrames(1);
  let hasWritten = false;
  let lateReads = 0;
  const writes = new MutationObserver(() => {
    hasWritten = true;
  });
  writes.observe(columns, { attributeFilter: ['style', 'class'], subtree: true });
  const layout = trackLayoutReads(() => {
    if (writes.takeRecords().length > 0) hasWritten = true;
    if (hasWritten) lateReads += 1;
  });
  const drawnHeights = (): readonly number[] =>
    layout.untracked(() => cards.map((card) => card.getBoundingClientRect().height));
  const expectDrawn = (when: string, expected: readonly number[], epsilon: number, hint: string): void => {
    const drawn = drawnHeights();
    ctx.expect(
      drawn.every((height, index) => Math.abs(height - (expected[index] ?? Number.NaN)) <= epsilon),
      {
        message: when,
        hint,
        actual: drawn.map((height) => height.toFixed(0)).join(', '),
        expected: expected.map((height) => height.toFixed(0)).join(', '),
      },
    );
  };

  try {
    await ctx.click(button);
    await ctx.time.stepFrames(1);
    expectDrawn(
      'Right after the press, the cards are still drawn at their old heights',
      before,
      GROWTH_EPSILON_PX,
      'Start each card at `scaleY(oldHeight / tallest)`.',
    );
    await ctx.time.stepFrames(8);
    expectDrawn(
      'Half-way, at 150ms, each card has covered half of the difference',
      before.map((height) => (height + TALLEST_PX) / 2),
      GROWTH_EPSILON_PX,
      'Keep the `grow` function from the starter, and pass it `oldHeight / tallest`.',
    );
    const layoutHeights = new Set(layout.untracked(() => cards.map((card) => card.offsetHeight)));
    ctx.expect(layoutHeights.size === 1 && layoutHeights.has(TALLEST_PX), {
      message: 'While they grow, the real height of every card is already 160px',
      hint: 'Write the final `height` once, before the animation, and animate only `transform`.',
      actual: [...layoutHeights].join(', '),
      expected: TALLEST_PX,
    });
    await ctx.time.stepFrames(12);
    expectDrawn(
      'After 300ms every card is 160px tall',
      before.map(() => TALLEST_PX),
      HEIGHT_EPSILON_PX,
      'Set every card to the height of the tallest, and let the transform end at `scaleY(1)`.',
    );
  } finally {
    layout.restore();
    writes.disconnect();
  }

  ctx.expect(layout.count() <= cards.length, {
    message: 'One press measures each card at most once',
    hint: 'Collect the heights in one array, and find the tallest from that array instead of measuring again.',
    actual: `${layout.count()} layout reads`,
    expected: `at most ${cards.length}`,
  });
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
