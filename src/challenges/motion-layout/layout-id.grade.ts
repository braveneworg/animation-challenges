import type { GradeContext } from '@/sandbox/grade-context';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** A change is 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 26;
/** React has to render before motion can measure. */
const START_EPSILON_MS = 51;
const DURATION_EPSILON_MS = 8;
const EPSILON_PX = 0.5;

interface Box {
  x: number;
  y: number;
  width: number;
}

const HINT = "Give both avatars `layoutId={member.id}` and `transition={{ duration: 0.3, ease: 'linear' }}`.";

/** Grades `motion-layout/layout-id` from the box of the avatar in every frame, there and back, for each of the three. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const find = (selector: string, index = 0): Element => {
    const el = ctx.queryAll(selector)[index];
    if (el === undefined) {
      throw new Error(`the grader needs \`${selector}\` — keep the class names, and what the buttons do`);
    }
    return el;
  };
  const boxOf = (el: Element): Box => {
    const { left, top, width } = el.getBoundingClientRect();
    return { x: left, y: top, width };
  };
  await frames.play(2);
  if (ctx.queryAll('.thumb').length !== 3) throw new Error('the grader needs the three `.thumb` avatars — keep them');
  const places = ctx.queryAll('.thumb').map(boxOf);

  /** Presses, and compares every frame with the way from the old box to the new one. */
  const morph = async (when: string, pressed: Element, from: Box, target: () => Element): Promise<void> => {
    const boxes: Box[] = [];
    let largestDrift = 0;
    await ctx.click(pressed);
    await frames.play(SAMPLE_FRAMES, () => {
      boxes.push(boxOf(target()));
      ctx.queryAll('.thumb').forEach((thumb, index) => {
        const place = places[index];
        if (thumb === target() || place === undefined) return;
        largestDrift = Math.max(largestDrift, Math.abs(boxOf(thumb).x - place.x), Math.abs(boxOf(thumb).y - place.y));
      });
    });
    const end = boxes.at(-1) ?? from;
    const runs = (['x', 'y', 'width'] as const)
      .filter((key) => Math.abs(end[key] - from[key]) > 10)
      .map((key) => linearRun(boxes.map((box) => (box[key] - from[key]) / (end[key] - from[key]))));
    const isRight = runs.every(
      (run) => run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
    );
    const [first = from] = boxes;
    ctx.expect(isRight && runs.length > 0, {
      message: `${when}, the avatar changes its place and its size over 0.3 seconds, at an even pace`,
      hint: HINT,
      actual: `after one frame it is ${first.width.toFixed(0)}px wide, ${runs.map((run) => (run === null ? 'uneven or a jump' : `${run.durationMs.toFixed(0)}ms`)).join(', ')}`,
      expected: `from ${from.width.toFixed(0)}px to ${end.width.toFixed(0)}px, 300ms`,
    });
    ctx.expect(largestDrift <= EPSILON_PX, {
      message: `${when}, the other small avatars do not move`,
      hint: 'Every member of the crew needs an id of their own. Use `member.id`, not the same text for all.',
      actual: `off by up to ${largestDrift.toFixed(0)}px`,
      expected: '0px',
    });
  };

  const visit = async (index: number): Promise<void> => {
    const place = places[index];
    if (place === undefined) return;
    await morph(`When avatar ${index + 1} is pressed`, find('.thumb', index), place, () => find('.hero'));
    const hero = boxOf(find('.hero'));
    ctx.expectClose(hero.width, 160, EPSILON_PX, {
      message: `In the profile, avatar ${index + 1} is 160px wide`,
      hint: 'Leave the stylesheet as it is.',
    });
    await morph(`On the way back to avatar ${index + 1}`, find('.back'), hero, () => find('.thumb', index));
    const isHome = Math.abs(boxOf(find('.thumb', index)).x - place.x) <= EPSILON_PX;
    ctx.expect(isHome && Math.abs(boxOf(find('.thumb', index)).width - 64) <= EPSILON_PX, {
      message: `After that, avatar ${index + 1} is back in its place, and 64px wide`,
      hint: 'Leave the stylesheet as it is.',
    });
  };
  await [1, 0, 2].reduce((previous, index) => previous.then(() => visit(index)), Promise.resolve());

  await ctx.click(find('.thumb', 1));
  await frames.play(10);
  const halfway = boxOf(find('.hero'));
  await ctx.click(find('.back'));
  const boxes: Box[] = [halfway];
  await frames.play(SAMPLE_FRAMES, () => {
    boxes.push(boxOf(find('.thumb', 1)));
  });
  const largestStep = Math.max(
    ...boxes.slice(1).map((box, index) => Math.abs(box.width - (boxes[index]?.width ?? box.width))),
  );
  ctx.expect(halfway.width > 70 && halfway.width < 154 && largestStep <= 12, {
    message: 'Pressed halfway, Back lets the avatar shrink from where it is, without a jump',
    hint: HINT,
    actual: `${halfway.width.toFixed(0)}px wide when Back was pressed, then a step of ${largestStep.toFixed(0)}px in one frame`,
    expected: 'about 5px per frame',
  });
}
