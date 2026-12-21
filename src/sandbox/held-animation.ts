export interface HeldAnimation {
  /** Moves the animation on by `ms` of its own clock, at its own speed, and finishes it at the end. */
  advance(ms: number): Promise<void>;
}

/** Ends the animation, and waits until everything that listens for the end has been told. */
async function finishAndNotify(animation: Animation, finish: () => void): Promise<void> {
  const ended = new Promise<void>((resolve) => {
    for (const type of ['finish', 'cancel']) animation.addEventListener(type, () => resolve(), { once: true });
  });
  finish();
  await ended;
}

/**
 * Stops a browser animation from following real time, so that a grader can move it frame by frame.
 *
 * It is held with a playback rate of 0. Pausing it would be simpler, but then a pause made by the
 * submission could not be told apart. The submission must not notice the 0 either, so the animation
 * object gets its own `playbackRate`, which reports and accepts the real speed, and its own versions
 * of the methods that depend on it.
 *
 * It starts from its first moment, or from its last if it runs backwards, whatever real time has
 * passed since it was created. So a `currentTime` that a submission sets before it is held is lost.
 */
export function holdAnimation(animation: Animation): HeldAnimation {
  const native = Animation.prototype;
  const setNativeRate = (value: number): void => {
    Reflect.set(native, 'playbackRate', value, animation);
  };
  const endTime = (): number => Number(animation.effect?.getComputedTiming().endTime);

  let rate = animation.playbackRate;
  let isHeld = false;
  const hold = (): void => {
    isHeld = animation.playState === 'running';
    if (isHeld) setNativeRate(0);
  };
  /** Runs a native operation at the real speed, and holds the animation again if it is still running. */
  const atRealSpeed = (operation: () => void): void => {
    setNativeRate(rate);
    operation();
    rate = Reflect.get(native, 'playbackRate', animation);
    hold();
  };

  const replaceMethod = (name: string, method: (...args: readonly number[]) => void): void => {
    Object.defineProperty(animation, name, { configurable: true, value: method });
  };
  replaceMethod('play', () => atRealSpeed(() => native.play.call(animation)));
  replaceMethod('finish', () => atRealSpeed(() => native.finish.call(animation)));
  replaceMethod('reverse', () => {
    atRealSpeed(() => {
      native.reverse.call(animation);
      setNativeRate(-rate); // reverse() alone changes the rate only when the browser gets round to it.
    });
  });
  replaceMethod('updatePlaybackRate', (value = 1) => atRealSpeed(() => setNativeRate(value)));
  Object.defineProperty(animation, 'playbackRate', {
    configurable: true,
    get: () => rate,
    set: (value: number) => atRealSpeed(() => setNativeRate(value)),
  });

  if (animation.playState !== 'paused') {
    animation.currentTime = rate < 0 && Number.isFinite(endTime()) ? endTime() : 0;
  }
  hold();

  return {
    async advance(ms): Promise<void> {
      if (!isHeld || animation.playState !== 'running') return;
      const next = Number(animation.currentTime) + ms * rate;
      if (rate === 0) return;
      if (rate > 0 ? next < endTime() : next > 0) {
        animation.currentTime = next;
        return;
      }
      await finishAndNotify(animation, () => animation.finish());
    },
  };
}
