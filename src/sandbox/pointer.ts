export interface PressedPointer {
  /** Moves to a point given as the distance from where the press began. */
  moveTo(dx: number, dy: number): void;
  release(): void;
}

/**
 * Presses the primary pointer in the middle of `el` and leaves it down.
 *
 * Unlike `GradeContext.pointerDrag`, it lets the grader decide what happens between two moves. motion
 * needs that: it reads the pointer in its frame loop, so nothing moves until a frame has been
 * stepped, and it works out the speed of a gesture from the time between those frames.
 */
export function pressPointer(el: Element): PressedPointer {
  const { left, top, width, height } = el.getBoundingClientRect();
  const start = { x: left + width / 2, y: top + height / 2 };
  let point = start;
  const send = (type: string, buttons: number): void => {
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        isPrimary: true,
        clientX: point.x,
        clientY: point.y,
        buttons,
      }),
    );
  };

  send('pointerdown', 1);
  return {
    moveTo(dx, dy): void {
      point = { x: start.x + dx, y: start.y + dy };
      send('pointermove', 1);
    },
    release(): void {
      send('pointerup', 0);
    },
  };
}
