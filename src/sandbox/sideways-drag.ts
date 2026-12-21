import { pressPointer, type PressedPointer } from '@/sandbox/pointer';
import { forEachStep } from '@/sandbox/sequence';

/** One part of a drag, at a constant speed. A speed of 0 holds the pointer still, without any event. */
export interface DragLeg {
  pxPerFrame: number;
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
  const speeds = legs.flatMap(({ pxPerFrame, frames }) => Array.from({ length: frames }, () => pxPerFrame));
  let distance = 0;
  await forEachStep(speeds.length, async (index) => {
    await step();
    onFrame?.(distance);
    const speed = speeds[index] ?? 0;
    if (speed === 0) return;
    distance += speed;
    pointer.moveTo(distance, 0);
  });
  return pointer;
}
