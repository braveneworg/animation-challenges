import { forEachStep } from '@/sandbox/sequence';
import type { TimeController } from '@/sandbox/time-controller';

const FRAME_MS = 1000 / 60;

export interface SyncedFrames {
  /** Runs `count` frames. `onFrame` is called after each one, and awaited. */
  play(count: number, onFrame?: () => void | Promise<void>): Promise<void>;
}

/** Ends the animation, and waits until everything that listens for the end has been told. */
async function finish(animation: Animation): Promise<void> {
  const ended = new Promise<void>((resolve) => {
    for (const type of ['finish', 'cancel']) animation.addEventListener(type, () => resolve(), { once: true });
  });
  animation.finish();
  await ended;
}

/**
 * Steps frames like `TimeController.stepFrames`, and moves the document's animations by the same time.
 *
 * `stepFrames` on its own drives only `requestAnimationFrame`. CSS and WAAPI animations keep running
 * in real time. That is fine for code that uses one of the two, but motion uses both in a single
 * call: the browser animates `opacity`, and a frame loop animates `x`. Only a shared clock shows
 * whether they run together.
 *
 * An animation is held by giving it a playback rate of 0 and remembering its own. It still counts as
 * running, so a pause made by the submission stays visible, and a rate that the submission sets later
 * is picked up in the next frame.
 */
export function syncedFrames(time: TimeController, animations: () => readonly Animation[]): SyncedFrames {
  const rates = new Map<Animation, number>();

  const adopt = (): void => {
    for (const animation of animations()) {
      if (animation.timeline !== document.timeline) continue;
      const isNew = !rates.has(animation);
      if (isNew && animation.playState !== 'paused') animation.currentTime = 0;
      if (animation.playbackRate === 0 || animation.playState === 'finished') continue;
      rates.set(animation, animation.playbackRate);
      animation.playbackRate = 0;
    }
  };

  const advance = async (animation: Animation, rate: number): Promise<void> => {
    if (animation.playState !== 'running') return;
    const next = Number(animation.currentTime) + FRAME_MS * rate;
    const end = Number(animation.effect?.getComputedTiming().endTime);
    if (rate > 0 ? next < end : next > 0) {
      animation.currentTime = next;
      return;
    }
    animation.playbackRate = rate;
    await finish(animation);
  };

  return {
    play: (count, onFrame) =>
      forEachStep(count, async () => {
        adopt();
        const running = [...rates];
        await time.stepFrames(1);
        await Promise.all(running.map(([animation, rate]) => advance(animation, rate)));
        adopt();
        await onFrame?.();
      }),
  };
}
