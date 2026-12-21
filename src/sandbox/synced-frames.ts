import { holdAnimation, type HeldAnimation } from '@/sandbox/held-animation';
import { forEachStep } from '@/sandbox/sequence';
import type { TimeController } from '@/sandbox/time-controller';

const FRAME_MS = 1000 / 60;

/**
 * Runs `action`. Every start time that is given to an animation meanwhile becomes "now".
 *
 * motion takes the start time from `performance.now()`, which is the stepped clock here. That one starts
 * at 0 with every mount, while the timeline of the document has moved on. The animation would seem to
 * be over before it was held.
 */
async function withStartTimesAsNow(action: () => Promise<void>): Promise<void> {
  const native = Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime');
  if (native === undefined) throw new Error('this browser has no `Animation.startTime`');
  Object.defineProperty(Animation.prototype, 'startTime', {
    ...native,
    set(this: Animation, value: CSSNumberish | null) {
      const isOnDocument = this.timeline === document.timeline;
      native.set?.call(this, value !== null && isOnDocument ? document.timeline.currentTime : value);
    },
  });
  try {
    await action();
  } finally {
    Object.defineProperty(Animation.prototype, 'startTime', native);
  }
}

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
        await withStartTimesAsNow(() => time.stepFrames(1));
        await Promise.all(running.map((animation) => animation.advance(FRAME_MS)));
        holdNew();
        await onFrame?.();
      }),
  };
}
