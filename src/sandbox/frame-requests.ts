export interface FrameRequestCounter {
  count(): number;
  stop(): void;
}

/**
 * Counts calls to `requestAnimationFrame`, for graders that have to prove no frame loop is running.
 * A loop asks for its next frame in every frame, so stepping a few frames shows it.
 */
export function countFrameRequests(win: Window & typeof globalThis): FrameRequestCounter {
  const requestFrame = win.requestAnimationFrame.bind(win);
  let requests = 0;
  win.requestAnimationFrame = (callback) => {
    requests += 1;
    return requestFrame(callback);
  };
  return {
    count: () => requests,
    stop(): void {
      win.requestAnimationFrame = requestFrame;
    },
  };
}
