import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';

const DURATION_MS = 300;
const EPSILON_PX = 1;
/** Every 20ms, from 20 to 280. */
const TIMES_MS = Array.from({ length: 14 }, (_, index) => (index + 1) * 20);

/**
 * Grades `performance/flip-reorder` with three presses, the last one in the middle of a glide. The rows
 * are watched where they can be seen, so transitions and `element.animate()` both work.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.promote');
  const list = ctx.query('.list');
  const rows = ctx.queryAll('.row');
  if (!(button instanceof HTMLElement) || list === null || rows.length !== 4) {
    throw new Error('the grader needs the `.promote` button and the `.list` with its four rows — keep the class names');
  }
  const names = (): readonly string[] => ctx.queryAll('.row').map((row) => row.textContent);
  const seenAt = (): readonly number[] => rows.map((row) => row.getBoundingClientRect().top);
  const leftsOf = (): readonly number[] => rows.map((row) => row.getBoundingClientRect().left);
  const lefts = leftsOf();
  const listed = (values: readonly number[]): string => values.map((value) => value.toFixed(0)).join(', ');
  const farthest = (left: readonly number[], right: readonly number[]): number =>
    Math.max(...left.map((value, index) => Math.abs(value - (right[index] ?? Number.NaN))));
  const firstRowTop = Math.min(...seenAt()) - list.getBoundingClientRect().top;
  /** Where the rows would be without any transform. */
  const placedAt = (): readonly number[] => {
    // `offsetTop` counts from the list or from the page, so only the differences are used.
    const offsets = rows.map((row) => (row instanceof HTMLElement ? row.offsetTop : Number.NaN));
    const top = list.getBoundingClientRect().top + firstRowTop - Math.min(...offsets);
    return offsets.map((offset) => top + offset);
  };

  const press = async (when: string, isInterrupting: boolean): Promise<readonly number[]> => {
    const order = names();
    const before = seenAt();
    // Not `ctx.click`: that waits for a real frame, and so hides a glide that starts one frame too early.
    button.click();
    await ctx.time.stepFrames(1);
    const placed = placedAt();
    const expectedOrder = [order.at(-1), ...order.slice(0, -1)].join(', ');
    ctx.expect(names().join(', ') === expectedOrder, {
      message: `${when} moves the last row to the top, in the HTML as well`,
      hint: 'Keep `parent.prepend(last)`.',
      actual: names().join(', '),
      expected: expectedOrder,
    });
    // Somebody may wait for the frame after the next before the glide starts.
    await ctx.time.stepFrames(1);
    const glides = rows.map((row) => ctx.animations(row));
    await ctx.time.seek(0);
    ctx.expect(farthest(seenAt(), before) <= EPSILON_PX && farthest(leftsOf(), lefts) <= EPSILON_PX, {
      message: isInterrupting
        ? `${when} goes on from where the rows are, without a jump`
        : `Straight after ${when.toLowerCase()}, every row can still be seen where it was`,
      hint: isInterrupting
        ? 'Measure the old places first. Then set `transition` and `transform` to `none`, and measure the new ones.'
        : 'Invert: give each row `translateY(old top - new top)`, and let the browser see that before the glide starts.',
      actual: listed(seenAt()),
      expected: listed(before),
    });
    const isRightKind = glides.every((animations) => {
      // An older one may still be running below it.
      const glide = animations.at(-1);
      if (glide === undefined) return false;
      const { duration, delay } = ctx.timingOf(glide);
      const properties = animations
        .flatMap((animation) => ctx.keyframesOf(animation).flatMap((keyframe) => Object.keys(keyframe)))
        .filter((name) => !['offset', 'computedOffset', 'easing', 'composite'].includes(name));
      return (
        duration === DURATION_MS && delay === 0 && properties.every((name) => ['transform', 'translate'].includes(name))
      );
    });
    ctx.expect(isRightKind, {
      message: `${when} lets every row glide for 300ms, and animates only its transform`,
      hint: "Play: set `transition` to `'transform 300ms ease-out'`, and then `transform` to `'none'`.",
      actual: glides
        .map((animations) => animations.at(-1))
        .map((glide) => (glide === undefined ? 'no animation' : `${String(ctx.timingOf(glide).duration)}ms`))
        .join(', '),
      expected: '300ms each',
    });
    let previous = seenAt();
    let isGliding = true;
    await forEachStep(TIMES_MS.length, async (step) => {
      await ctx.time.seek(TIMES_MS[step] ?? 0);
      const now = seenAt();
      isGliding &&= now.every((top, index) => {
        const [from = 0, to = 0, last = 0] = [before[index], placed[index], previous[index]];
        const direction = Math.sign(to - from);
        return Math.abs(to - from) <= EPSILON_PX || ((top - last) * direction > 0 && (to - top) * direction > 0);
      });
      previous = now;
    });
    ctx.expect(isGliding, {
      message: `${when} moves every row steadily towards its new place`,
      hint: 'Measure each row. They do not have the same height, so they do not move by the same distance.',
      actual: `after 280ms: ${listed(previous)}`,
      expected: `on the way to ${listed(placed)}`,
    });
    return placed;
  };
  const rest = async (when: string, placed: readonly number[]): Promise<void> => {
    await ctx.time.settle();
    const isClean = rows.every((row) => ctx.matrix(row).isIdentity && ctx.computed(row, 'translate') === 'none');
    ctx.expect(farthest(seenAt(), placed) <= 0.1 && farthest(placedAt(), placed) <= 0.1 && isClean, {
      message: `After ${when}, every row is in its place without any transform`,
      hint: "The glide has to end at `transform: 'none'`.",
      actual: listed(seenAt()),
      expected: listed(placed),
    });
  };

  await ctx.time.stepFrames(1);
  await rest('the first press', await press('The first press', false));
  await press('The second press', false);
  await ctx.time.seek(120);
  await rest('the third press', await press('A press in the middle of a glide', true));
}
