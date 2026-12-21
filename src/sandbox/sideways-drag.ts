import { pressPointer, type PressedPointer } from '@/sandbox/pointer';
import { forEachStep } from '@/sandbox/sequence';

/** One part of a drag, at a constant speed. Without any speed the pointer is still, and sends no event. */
export interface DragLeg {
  pxPerFrame: number;
  /** For an element that must ignore vertical movement: how far the pointer also moves down. */
  downPerFrame?: number;
  frames: number;
}

/**
 * Presses `el` and drags it sideways, one move per frame. `step` has to play one frame.
 *
 * After every frame, `onFrame` gets the distance the pointer had moved before that frame, so that
 * the grader can check whether the element follows. The pointer stays down. The last move and a
 * `release()` straight after it happen at the same time, as they can in a real browser.
 */
export async function dragSideways(
  el: Element,
  legs: readonly DragLeg[],
  step: () => Promise<void>,
  onFrame?: (distance: number) => void,
): Promise<PressedPointer> {
  const pointer = pressPointer(el);
  const moves = legs.flatMap((leg) => Array.from({ length: leg.frames }, () => leg));
  let distance = 0;
  let down = 0;
  await forEachStep(moves.length, async (index) => {
    await step();
    onFrame?.(distance);
    const { pxPerFrame = 0, downPerFrame = 0 } = moves[index] ?? {};
    if (pxPerFrame === 0 && downPerFrame === 0) return;
    distance += pxPerFrame;
    down += downPerFrame;
    pointer.moveTo(distance, down);
  });
  return pointer;
}
