import { holdAnimation, type HeldAnimation } from '@/sandbox/held-animation';
import { forEachStep } from '@/sandbox/sequence';
import type { TimeController } from '@/sandbox/time-controller';

const FRAME_MS = 1000 / 60;

export interface SyncedFrames {
  /** Runs `count` frames. `onFrame` is called after each one, and awaited. */
  play(count: number, onFrame?: () => void | Promise<void>): Promise<void>;
}

/**
 * Steps frames like `TimeController.stepFrames`, and moves the document's animations by the same time.
 *
 * `stepFrames` on its own drives only `requestAnimationFrame`. CSS and WAAPI animations keep running
 * in real time. That is fine for code that uses one of the two, but motion uses both in a single
 * call: the browser animates `opacity`, and a frame loop animates `x`. Only a shared clock shows
 * whether they run together.
 */
export function syncedFrames(time: TimeController, animations: () => readonly Animation[]): SyncedFrames {
  const held = new Map<Animation, HeldAnimation>();
  const holdNew = (): void => {
    for (const animation of animations()) {
      if (animation.timeline === document.timeline && !held.has(animation)) {
        held.set(animation, holdAnimation(animation));
      }
    }
  };

  return {
    play: (count, onFrame) =>
      forEachStep(count, async () => {
        holdNew();
        const running = [...held.values()];
        await time.stepFrames(1);
        await Promise.all(running.map((animation) => animation.advance(FRAME_MS)));
        holdNew();
        await onFrame?.();
      }),
  };
}
