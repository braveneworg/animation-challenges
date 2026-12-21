import type { GradeContext } from '@/sandbox/grade-context';
import { pressPointer } from '@/sandbox/pointer';
import { syncedFrames } from '@/sandbox/synced-frames';

const REST_FRAMES = 90;
const REST_EPSILON_PX = 0.5;
/** motion hands a pointer position over in the next frame, so the tray may be one move behind. */
const FOLLOW_FRAMES = 2;

const STIFFNESS = 300;
const DAMPING = 30;
/**
 * How far a spring with a mass of 1 is from its target after `seconds`. It starts `offset` away from
 * the target, with a speed of `velocity` in pixels per second.
 */
function springOffset(offset: number, velocity: number, seconds: number): number {
  const decay = DAMPING / 2;
  const frequency = Math.sqrt(STIFFNESS - decay ** 2);
  const swing = (velocity + decay * offset) / frequency;
  return Math.exp(-decay * seconds) * (offset * Math.cos(frequency * seconds) + swing * Math.sin(frequency * seconds));
}

interface Pan {
  name: string;
  pxPerFrame: number;
  frames: number;
  rest: number;
  why: string;
}
/**
 * The speed in pixels per second is 60 times the pixels per frame, and it counts for 0.2 seconds, so
 * the drift is 12 times the pixels per frame. The first two pans come to rest a cell further than
 * their distance alone would take them. The third is too short to leave its cell.
 */
const PANS: readonly Pan[] = [
  {
    name: 'a slow pan 38px to the left',
    pxPerFrame: -1,
    frames: 38,
    rest: -80,
    why: '-38 - 12 = -50 is nearer to -80 than to 0',
  },
  {
    name: 'a flick 50px to the left',
    pxPerFrame: -10,
    frames: 5,
    rest: -240,
    why: '-80 - 50 - 120 = -250 is nearest to -240',
  },
  {
    name: 'a slow pan 16px to the right',
    pxPerFrame: 1,
    frames: 16,
    rest: -240,
    why: '-240 + 16 + 12 = -212 is still nearest to -240',
  },
  {
    name: 'a flick to the left, past the last cell',
    pxPerFrame: -30,
    frames: 8,
    rest: -480,
    why: 'the last cell is at -480',
  },
  {
    name: 'a flick to the right, past the first cell',
    pxPerFrame: 40,
    frames: 12,
    rest: 0,
    why: 'the first cell is at 0',
  },
];

/**
 * Grades the measurable part of `motion-gestures/pan-momentum`: where the tray rests after five pans
 * of known distance and speed. How the glide feels is for the rubric.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const tray = ctx.query('.tray');
  if (tray === null) throw new Error('the grader needs the `.tray` element — keep the className');
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const position = (): number => ctx.matrix(tray).e;

  const play = async (index: number): Promise<void> => {
    const pan = PANS[index];
    if (pan === undefined) return;
    const start = position();
    const pointer = pressPointer(tray);
    let step = 1;
    let largestLag = 0;
    pointer.moveTo(pan.pxPerFrame, 0);
    await frames.play(pan.frames, () => {
      // motion ignores the first three pixels, to tell a pan from a press.
      if (Math.abs(step * pan.pxPerFrame) > 5) {
        largestLag = Math.max(largestLag, Math.abs(start + step * pan.pxPerFrame - position()));
      }
      if (step < pan.frames) step += 1;
      pointer.moveTo(step * pan.pxPerFrame, 0);
    });
    const allowedLag = Math.abs(pan.pxPerFrame) * FOLLOW_FRAMES + REST_EPSILON_PX;
    ctx.expect(largestLag <= allowedLag, {
      message: `During ${pan.name}, the tray follows the pointer`,
      hint: 'Leave `onPanStart` and `onPan` as they are in the starter.',
      actual: `${largestLag.toFixed(0)}px away from it`,
      expected: `at most ${allowedLag.toFixed(0)}px`,
    });

    const released = position();
    pointer.release();
    let frame = 0;
    let largestMiss = 0;
    await frames.play(REST_FRAMES, () => {
      frame += 1;
      // The glide may start two frames late, and with any speed between 0 and that of the pointer.
      const allowed = [0, pan.pxPerFrame * 60].flatMap((velocity) =>
        [0, 1, 2].map((late) => pan.rest + springOffset(released - pan.rest, velocity, Math.max(0, frame - late) / 60)),
      );
      const miss = Math.max(Math.min(...allowed) - position(), position() - Math.max(...allowed));
      largestMiss = Math.max(largestMiss, miss);
    });
    const allowedMiss = Math.abs(pan.rest - released) * 0.03 + allowedLag;
    ctx.expect(largestMiss <= allowedMiss, {
      message: `After ${pan.name}, the tray glides from where it was released, with a spring`,
      hint: "Use `animate(x, target, { type: 'spring', stiffness: 300, damping: 30 })`, not a duration and not `x.set(target)`.",
      actual: `up to ${largestMiss.toFixed(0)}px away from where that spring would be`,
      expected: `at most ${allowedMiss.toFixed(0)}px`,
    });
    ctx.expectClose(position(), pan.rest, REST_EPSILON_PX, {
      message: `After ${pan.name}, it rests at ${pan.rest}px, because ${pan.why}`,
      hint: 'Take `x.get() + info.velocity.x * 0.2`, round it to a multiple of `CELL`, and keep it between `MIN_X` and 0.',
    });
  };
  await frames.play(1);
  await PANS.reduce((previous, _, index) => previous.then(() => play(index)), Promise.resolve());
}
