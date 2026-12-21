import { countFrameRequests } from '@/sandbox/frame-requests';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { dragSideways, type DragLeg } from '@/sandbox/sideways-drag';

const EXIT_PX = 400;
const EXIT_MS = 300;
const HOME_FRAMES = 60;
const START_EPSILON_MS = 34;
const TIME_EPSILON_MS = 10;

interface Drag {
  name: string;
  legs: readonly DragLeg[];
  why: string;
}
/** One pixel per frame is 0.06px per millisecond. */
const HOME_DRAGS: readonly Drag[] = [
  {
    name: 'a slow drag of 111px to the right',
    legs: [{ pxPerFrame: 3, frames: 37 }],
    why: 'It is less than 120px, at 0.18px per millisecond.',
  },
  {
    name: 'a drag of 84px at 0.42px per millisecond',
    legs: [{ pxPerFrame: 7, frames: 12 }],
    why: 'It is less than 120px, and slower than 0.5px per millisecond.',
  },
  {
    name: 'a fast flick to the left',
    legs: [{ pxPerFrame: -20, frames: 9 }],
    why: 'Only a movement to the right dismisses the ticket. Do not use `Math.abs` for the speed or the distance.',
  },
  {
    name: 'a fast drag of 100px, and a rest of 250ms before the release',
    legs: [
      { pxPerFrame: 20, frames: 5 },
      { pxPerFrame: 0, frames: 15 },
    ],
    why: 'A pointer at rest sends no events, so a speed that was stored in `pointermove` is out of date.',
  },
];
const DISMISS_DRAGS: readonly Drag[] = [
  {
    name: 'a slow drag of 129px to the right',
    legs: [{ pxPerFrame: 3, frames: 43 }],
    why: 'More than 120px is enough, however slow it was.',
  },
  {
    name: 'a slow start and then a flick, to 104px at 0.72px per millisecond',
    legs: [
      { pxPerFrame: 1, frames: 20 },
      { pxPerFrame: 12, frames: 7 },
    ],
    why: 'Work out the speed when the ticket is released, in pixels per millisecond, and only from the last 100ms.',
  },
];

/** Grades `raf-tweening/drag-dismiss` with six drags of known distance and speed, and two that catch the ticket. */
export async function grade(ctx: GradeContext): Promise<void> {
  const ticket = (): Element => {
    const el = ctx.query('.ticket');
    if (el === null) throw new Error('the grader needs the `.ticket` element — keep the class name');
    return el;
  };
  const place = (): number => ctx.matrix(ticket()).e;
  const isHidden = (): boolean => ctx.computed(ticket(), 'display') === 'none';
  let browserAnimations = 0;
  const step = async (): Promise<void> => {
    await ctx.time.stepFrames(1);
    browserAnimations = Math.max(browserAnimations, ctx.animations().length);
  };
  const sample = async (count: number): Promise<readonly number[]> => {
    const places: number[] = [];
    await forEachStep(count, async () => {
      await step();
      places.push(isHidden() ? Number.POSITIVE_INFINITY : place());
    });
    return places;
  };

  const goesHome = async ({ name, legs, why }: Drag): Promise<void> => {
    const pointer = await dragSideways(ticket(), legs, step);
    const released = place();
    const requests = countFrameRequests(window);
    pointer.release();
    const places = [released, ...(await sample(HOME_FRAMES))];
    const before = requests.count();
    await ctx.time.stepFrames(5);
    const afterwards = requests.count() - before;
    requests.stop();
    const isDismissed = ticket().classList.contains('dismissed') || isHidden();
    ctx.expect(!isDismissed && Math.abs(place()) <= 0.01, {
      message: `After ${name}, the ticket goes home, and rests at exactly 0 within a second`,
      hint: `${why} At the end, set the position to exactly 0.`,
      actual: isDismissed ? 'it was dismissed' : `it is at ${place().toFixed(2)}px`,
      expected: '0px',
    });
    const largestStep = Math.max(...places.slice(1).map((value, index) => Math.abs(value - (places[index] ?? value))));
    ctx.expect(largestStep <= Math.abs(released) * 0.5, {
      message: `After ${name}, it glides, and does not jump`,
      hint: 'Bring `x` a little closer to 0 in every frame, for example with `x *= Math.exp(-12 * seconds)`.',
      actual: `${largestStep.toFixed(0)}px in one frame`,
      expected: `at most half of the ${Math.abs(released).toFixed(0)}px`,
    });
    ctx.expect(afterwards === 0, {
      message: 'When the ticket is home, the frame loop stops',
      hint: 'Ask for another frame only while the ticket is more than half a pixel away from 0.',
      actual: `${afterwards} requests in 5 frames`,
      expected: 0,
    });
  };
  await HOME_DRAGS.reduce((previous, drag) => previous.then(() => goesHome(drag)), Promise.resolve());

  const first = await dragSideways(ticket(), [{ pxPerFrame: 3, frames: 35 }], step);
  first.release();
  await sample(3);
  const caught = place();
  let largestLag = 0;
  const second = await dragSideways(
    ticket(),
    [
      { pxPerFrame: 0, frames: 4 },
      { pxPerFrame: -2, frames: 10 },
      // To 118px from the press, but more than 120px from home.
      { pxPerFrame: 3, frames: 46 },
    ],
    step,
    (distance) => {
      largestLag = Math.max(largestLag, Math.abs(place() - caught - distance));
    },
  );
  ctx.expect(caught > 3 && largestLag <= 3.1, {
    message: 'Caught on its way home, the ticket stays under the pointer',
    hint: 'Call `cancelAnimationFrame` in `pointerdown`, with the id of the frame that is waiting.',
    actual: caught > 3 ? `up to ${largestLag.toFixed(0)}px away from it` : 'it was home at once',
    expected: 'at most 3px',
  });
  const carriedTo = place();
  second.release();
  await sample(HOME_FRAMES);
  ctx.expect(ticket().classList.contains('dismissed'), {
    message: 'Caught on its way home, and slowly carried more than 120px from home, the ticket is dismissed',
    hint: 'Compare 120 with `x`, the place of the ticket, and not with the distance since the press.',
    actual: `released at ${carriedTo.toFixed(0)}px, it went home`,
    expected: 'dismissed',
  });

  await ctx.setReducedMotion(false);
  const flick = await dragSideways(ticket(), [{ pxPerFrame: -20, frames: 9 }], step);
  flick.release();
  await sample(3);
  const tap = await dragSideways(ticket(), [{ pxPerFrame: 0, frames: 2 }], step);
  tap.release();
  await sample(HOME_FRAMES);
  ctx.expect(!ticket().classList.contains('dismissed') && !isHidden(), {
    message: 'Tapped on its way home from the left, without moving the pointer, the ticket still goes home',
    hint: 'Forget the old positions in `pointerdown`. The way home is not a movement of the pointer.',
    actual: 'it was dismissed',
    expected: 'it goes home',
  });

  const isDismissedAfter = async ({ name, legs, why }: Drag): Promise<void> => {
    // A new page for every drag, because the ticket is gone after each of them.
    await ctx.setReducedMotion(false);
    const pointer = await dragSideways(ticket(), legs, step);
    const from = place();
    pointer.release();
    const places = await sample(30);
    const run = linearRun(places.map((value) => (Math.min(value, EXIT_PX) - from) / (EXIT_PX - from)));
    ctx.expect(
      run !== null && Math.abs(run.durationMs - EXIT_MS) <= TIME_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `After ${name}, the ticket flies on to 400px in 300ms, at an even pace`,
        hint: `${why} The way out is a tween from \`x\` to 400. Add the class only at its end.`,
        actual:
          run === null
            ? `it is ${isHidden() ? 'hidden too soon' : `at ${place().toFixed(0)}px after 500ms`}, or moved unevenly`
            : `${run.durationMs.toFixed(0)}ms`,
        expected: '300ms',
      },
    );
    ctx.expect(ticket().classList.contains('dismissed'), {
      message: `After ${name}, it has the class \`dismissed\` in the end`,
      hint: "When the tween is over, call `ticket.classList.add('dismissed')`.",
    });
  };
  await DISMISS_DRAGS.reduce((previous, drag) => previous.then(() => isDismissedAfter(drag)), Promise.resolve());

  ctx.expect(browserAnimations === 0, {
    message: '`requestAnimationFrame` moves the ticket, not a CSS transition or animation',
    hint: 'Set the transform yourself in every frame, as `moveTo` does.',
    actual: `${browserAnimations} CSS animation(s) or transition(s)`,
    expected: 'none',
  });
}
