import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { dragSideways, type DragLeg } from '@/sandbox/sideways-drag';
import { syncedFrames } from '@/sandbox/synced-frames';

const EXIT_PX = 400;
const EXIT_MS = 300;
const HOME_FRAMES = 90;
/** React has to render the exit before motion can start it. */
const START_EPSILON_MS = 51;
const TIME_EPSILON_MS = 10;

interface Drag {
  name: string;
  legs: readonly DragLeg[];
  why: string;
}
/** One pixel per frame is 60px per second. */
const HOME_DRAGS: readonly Drag[] = [
  {
    name: 'a slow drag of 111px to the right and 37px down',
    legs: [{ pxPerFrame: 3, downPerFrame: 1, frames: 37 }],
    why: 'It is less than 120px, at 180px per second.',
  },
  {
    name: 'a drag of 84px at 420px per second',
    legs: [{ pxPerFrame: 7, frames: 12 }],
    why: 'It is less than 120px, and slower than 500px per second.',
  },
  {
    name: 'a fast flick to the left',
    legs: [{ pxPerFrame: -20, frames: 9 }],
    why: 'Only a movement to the right dismisses the ticket, so do not use `Math.abs`.',
  },
  {
    name: 'a fast drag of 100px, and a rest of 250ms before the release',
    legs: [
      { pxPerFrame: 20, frames: 5 },
      { pxPerFrame: 0, frames: 15 },
    ],
    why: 'Read `info.velocity.x` in `onDragEnd`. It is 0 after a rest.',
  },
];
const DISMISS_DRAGS: readonly Drag[] = [
  {
    name: 'a slow drag of 129px to the right',
    legs: [{ pxPerFrame: 3, frames: 43 }],
    why: 'More than 120px is enough, however slow it was: `info.offset.x > 120`.',
  },
  {
    name: 'a slow start and then a flick, to 104px at 720px per second',
    legs: [
      { pxPerFrame: 1, frames: 20 },
      { pxPerFrame: 12, frames: 7 },
    ],
    why: '`info.velocity.x` is in pixels per second: `info.velocity.x > 500`.',
  },
];

/** Grades `motion-gestures/drag-dismiss` with six drags of known distance and speed. */
export async function grade(ctx: GradeContext): Promise<void> {
  const ticket = (): Element => {
    const el = ctx.query('.ticket');
    if (el === null) throw new Error('the grader needs the `.ticket` element — keep the className');
    return el;
  };
  const place = (): number => ctx.matrix(ticket()).e;

  /** Drags, checks on the way that the ticket follows, and lets go. Returns where that was. */
  const throwTicket = async (frames: ReturnType<typeof syncedFrames>, { name, legs }: Drag): Promise<number> => {
    let largestLag = 0;
    const largestSpeed = Math.max(...legs.map(({ pxPerFrame }) => Math.abs(pxPerFrame)));
    const pointer = await dragSideways(
      ticket(),
      legs,
      () => frames.play(1),
      (distance) => {
        // motion ignores the first three pixels, to tell a drag from a press.
        if (Math.abs(distance) > 5) largestLag = Math.max(largestLag, Math.abs(place() - distance));
      },
    );
    ctx.expect(largestLag <= largestSpeed + 1 && Math.abs(ctx.matrix(ticket()).f) <= 0.1, {
      message: `During ${name}, the ticket follows the pointer, and only sideways`,
      hint: 'Keep `drag="x"` and `dragSnapToOrigin`, without `dragConstraints` or `dragElastic`.',
      actual: `up to ${largestLag.toFixed(0)}px away from it`,
      expected: `at most ${largestSpeed + 1}px`,
    });
    const released = place();
    pointer.release();
    return released;
  };

  const freshPage = async (): Promise<ReturnType<typeof syncedFrames>> => {
    await ctx.setReducedMotion(false);
    const frames = syncedFrames(ctx.time, () => ctx.animations());
    await frames.play(2);
    return frames;
  };

  let home = syncedFrames(ctx.time, () => ctx.animations());
  await home.play(2);
  const goesHome = async (drag: Drag): Promise<void> => {
    const released = await throwTicket(home, drag);
    let last = released;
    let largestStep = 0;
    await home.play(HOME_FRAMES, () => {
      if (ctx.query('.ticket') === null) return;
      largestStep = Math.max(largestStep, Math.abs(place() - last));
      last = place();
    });
    const isGone = ctx.query('.ticket') === null;
    ctx.expect(!isGone && Math.abs(place()) <= 0.5 && largestStep <= Math.abs(released) * 0.5, {
      message: `After ${drag.name}, the ticket glides home and stays in the page`,
      hint: `${drag.why} Leave the way home to \`dragSnapToOrigin\`.`,
      actual: isGone ? 'it was dismissed' : `it is at ${last.toFixed(1)}px, with a step of ${largestStep.toFixed(0)}px`,
      expected: '0px',
    });
    // The next drag needs a ticket, also after a wrong dismissal.
    if (isGone) home = await freshPage();
  };
  await HOME_DRAGS.reduce((previous, drag) => previous.then(() => goesHome(drag)), Promise.resolve());

  const isDismissedAfter = async (drag: Drag): Promise<void> => {
    // A new page for every drag, because the ticket is gone after each of them.
    const frames = await freshPage();
    const from = await throwTicket(frames, drag);
    const flight: number[] = [];
    const fade: number[] = [];
    await frames.play(36, () => {
      const el = ctx.query('.ticket');
      flight.push(el === null ? 1 : (ctx.matrix(el).e - from) / (EXIT_PX - from));
      fade.push(el === null ? 1 : 1 - pxNumber(ctx.computed(el, 'opacity')));
    });
    const isRight = [flight, fade]
      .map(linearRun)
      .every(
        (run) =>
          run !== null && Math.abs(run.durationMs - EXIT_MS) <= TIME_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      );
    ctx.expect(isRight, {
      message: `After ${drag.name}, the ticket flies on to 400px and fades out, in 0.3 seconds at an even pace`,
      hint: `${drag.why} The way out is \`exit={{ x: 400, opacity: 0, transition: { duration: 0.3, ease: 'linear' } }}\`, inside \`AnimatePresence\`.`,
      actual: `after 0.6 seconds: ${ctx.query('.ticket') === null ? 'gone, but not evenly in 0.3 seconds' : `at ${place().toFixed(0)}px`}`,
      expected: 'x from there to 400, opacity from 1 to 0',
    });
    ctx.expect(ctx.query('.ticket') === null, {
      message: `After ${drag.name}, the ticket is no longer in the page`,
      hint: 'Render it only while it is not dismissed: `{!isDismissed && <motion.div …>}`.',
    });
  };
  await DISMISS_DRAGS.reduce((previous, drag) => previous.then(() => isDismissedAfter(drag)), Promise.resolve());
}
