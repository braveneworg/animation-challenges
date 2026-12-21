import type { GradeContext } from '@/sandbox/grade-context';
import { pressPointer, type PressedPointer } from '@/sandbox/pointer';
import { syncedFrames } from '@/sandbox/synced-frames';

const DRAG_FRAMES = 10;
const REST_FRAMES = 60;
const EPSILON_PX = 1;

/** Grades `motion-gestures/drag-handle`: a drag on the text, and two on the title bar. */
export async function grade(ctx: GradeContext): Promise<void> {
  const card = ctx.query('.window');
  const bar = ctx.query('.titlebar');
  const content = ctx.query('.content');
  if (card === null || bar === null || content === null) {
    throw new Error('the grader needs `.window`, `.titlebar` and `.content` — keep the class names');
  }
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const pull = async (el: Element, dx: number, dy: number): Promise<PressedPointer> => {
    const pointer = pressPointer(el);
    let step = 1;
    pointer.moveTo(dx / DRAG_FRAMES, dy / DRAG_FRAMES);
    await frames.play(DRAG_FRAMES, () => {
      step = Math.min(step + 1, DRAG_FRAMES);
      pointer.moveTo((dx * step) / DRAG_FRAMES, (dy * step) / DRAG_FRAMES);
    });
    await frames.play(2);
    return pointer;
  };
  const expectAt = (message: string, x: number, y: number, hint: string): void => {
    const { e, f } = ctx.matrix(card);
    ctx.expect(Math.abs(e - x) <= EPSILON_PX && Math.abs(f - y) <= EPSILON_PX, {
      message,
      hint,
      actual: `${e.toFixed(0)}px across, ${f.toFixed(0)}px down`,
      expected: `${x}px across, ${y}px down`,
    });
  };

  await frames.play(1);
  const onContent = await pull(content, 80, 40);
  expectAt('Dragging the text does not move the window', 0, 0, 'Add `dragListener={false}` to the window.');
  onContent.release();
  await frames.play(REST_FRAMES);

  const START =
    'Connect the controls to the window with `dragControls={controls}`, and call `controls.start(event)` in `onPointerDown` on the title bar.';
  const first = await pull(bar, 80, 40);
  expectAt('Dragging the title bar moves the window with the pointer', 80, 40, START);
  first.release();
  await frames.play(REST_FRAMES);
  expectAt('Released, the window stays there', 80, 40, 'Keep `dragMomentum={false}` from the starter.');

  const second = await pull(bar, -100, 20);
  second.release();
  await frames.play(REST_FRAMES);
  expectAt('A second drag carries on from there', -20, 60, START);
}
