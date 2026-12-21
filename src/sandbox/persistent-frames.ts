/** Something that calls back once, on its next frame: a virtual clock, or the browser. */
export interface FrameSource {
  request(callback: FrameRequestCallback): unknown;
}

export interface PersistentFrames {
  request(callback: FrameRequestCallback): number;
  cancel(handle: number): void;
  /** Hands every pending and future frame to `source`, or to the browser when it is `null`. */
  driveWith(source: FrameSource | null): void;
}

const framesByWindow = new WeakMap<Window, PersistentFrames>();

/**
 * Animation frames for code that outlives a mount. An animation library is loaded once per document,
 * keeps the `requestAnimationFrame` it finds then, and remembers that it is waiting for a frame. If
 * that frame were dropped with the clock of one mount, it would wait forever and never animate again.
 * So its pending frames move to the next clock.
 *
 * A submission's own frames must NOT come here. They end with their mount, or the previous
 * submission would go on running against the next one's page.
 *
 * Call it first while `requestAnimationFrame` is still the browser's own.
 */
export function persistentFramesFor(win: Window & typeof globalThis): PersistentFrames {
  const existing = framesByWindow.get(win);
  if (existing !== undefined) return existing;

  const browser: FrameSource = { request: win.requestAnimationFrame.bind(win) };
  const pending = new Map<number, FrameRequestCallback>();
  let source = browser;
  let nextHandle = 1;

  const schedule = (handle: number): void => {
    const scheduledOn = source;
    source.request((now) => {
      // A frame that was handed over may still fire on the source it left.
      if (scheduledOn !== source) return;
      const callback = pending.get(handle);
      pending.delete(handle);
      callback?.(now);
    });
  };

  const frames: PersistentFrames = {
    request(callback): number {
      const handle = nextHandle;
      nextHandle += 1;
      pending.set(handle, callback);
      schedule(handle);
      return handle;
    },
    cancel(handle): void {
      pending.delete(handle);
    },
    driveWith(next): void {
      source = next ?? browser;
      for (const handle of pending.keys()) schedule(handle);
    },
  };
  framesByWindow.set(win, frames);
  return frames;
}
