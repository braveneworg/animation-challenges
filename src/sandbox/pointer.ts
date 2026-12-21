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
  /** Like a real mouse, it sends every pointer event together with its mouse event. */
  const send = (type: 'down' | 'move' | 'up'): void => {
    const init: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: point.x,
      clientY: point.y,
      buttons: type === 'up' ? 0 : 1,
    };
    const button = type === 'move' ? -1 : 0;
    const pointer = { pointerId: 1, isPrimary: true, pointerType: 'mouse', button };
    const events = [new PointerEvent(`pointer${type}`, { ...init, ...pointer }), new MouseEvent(`mouse${type}`, init)];
    for (const event of events) {
      // The browser would stamp the real time, but a submission may compare it with the stepped clock.
      Object.defineProperty(event, 'timeStamp', { value: performance.now() });
      el.dispatchEvent(event);
    }
  };

  send('down');
  return {
    moveTo(dx, dy): void {
      point = { x: start.x + dx, y: start.y + dy };
      send('move');
    },
    release(): void {
      send('up');
    },
  };
}
