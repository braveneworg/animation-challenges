export interface TrackedTimers {
  /** Cancels every timer that is still pending. */
  clearAll(): void;
}

/**
 * Timer LIFECYCLE tracking — not time virtualization; determinism still comes entirely from
 * TimeController (T8 deliberately never patches setTimeout/setInterval). User code may schedule
 * a real timer that outlives its own mount; without this, a stray timer from payload A firing
 * after payload B has been mounted would throw and post a `scope: 'mount'` error misattributed
 * to whichever payload happens to be live when it fires. Install it AFTER `installLoopGuard`
 * (whose own perpetual reset `setInterval` call has then already run through the untouched native,
 * so it is never tracked/cleared here) and before any user code can run (a mount only happens in
 * response to a 'mount' message, which cannot arrive before `ready` is posted at the end of
 * `startHarness`). `clearTimeout` and `clearInterval` are spec-interchangeable — both cancel either
 * kind of pending timer — so one native clear call retires any tracked id regardless of which
 * scheduling call created it.
 */
export function trackTimers(win: Window & typeof globalThis): TrackedTimers {
  const nativeTimerSetTimeout = win.setTimeout.bind(win);
  const nativeTimerSetInterval = win.setInterval.bind(win);
  const nativeTimerClearTimeout = win.clearTimeout.bind(win);
  const nativeTimerClearInterval = win.clearInterval.bind(win);
  const trackedTimerIds = new Set<number>();
  win.setTimeout = (handler, timeout, ...args) => {
    const id = nativeTimerSetTimeout(handler, timeout, ...args);
    trackedTimerIds.add(id);
    return id;
  };
  win.setInterval = (handler, timeout, ...args) => {
    const id = nativeTimerSetInterval(handler, timeout, ...args);
    trackedTimerIds.add(id);
    return id;
  };
  win.clearTimeout = (id) => {
    if (id !== undefined) trackedTimerIds.delete(id);
    nativeTimerClearTimeout(id);
  };
  win.clearInterval = (id) => {
    if (id !== undefined) trackedTimerIds.delete(id);
    nativeTimerClearInterval(id);
  };

  return {
    clearAll(): void {
      for (const id of trackedTimerIds) nativeTimerClearTimeout(id);
      trackedTimerIds.clear();
    },
  };
}
