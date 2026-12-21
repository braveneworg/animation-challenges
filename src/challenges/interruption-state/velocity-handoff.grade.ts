import { countFrameRequests } from '@/sandbox/frame-requests';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep } from '@/sandbox/grader-utils';
import type { PressedPointer } from '@/sandbox/pointer';
import { dragSideways, type DragLeg } from '@/sandbox/sideways-drag';

const STIFFNESS = 80;
const DAMPING = 10;
const DT = 1 / 60;
const REST_FRAMES = 130;
const EPSILON_PX = 4;

/** The places of the ticket in the frames after a release, by the same steps as the spring in the starter. */
function springPlaces(from: number, startVelocity: number): readonly number[] {
  let x = from;
  let velocity = startVelocity;
  return Array.from({ length: REST_FRAMES }, () => {
    velocity += (-STIFFNESS * x - DAMPING * velocity) * DT;
    x += velocity * DT;
    return x;
  });
}

interface Throw {
  name: string;
  legs: readonly DragLeg[];
  /** Of the ticket on release, in pixels per second: 60 times the pixels per frame. */
  velocity: number;
  hint: string;
}
const THROWS: readonly Throw[] = [
  {
    name: 'Thrown to the right at 1200px per second, and released at 120px',
    legs: [{ pxPerFrame: 20, frames: 6 }],
    velocity: 1200,
    hint: 'Set `velocity` to the speed of the ticket on release, in pixels per second. That is 1000 times the pixels per millisecond.',
  },
  {
    name: 'Pulled to 150px and thrown back towards home at 900px per second',
    legs: [
      { pxPerFrame: 5, frames: 30 },
      { pxPerFrame: -15, frames: 8 },
    ],
    velocity: -900,
    hint: 'A movement to the left has a negative velocity. Measure only the last 100ms, not the whole drag.',
  },
  {
    name: 'Thrown to the left at 600px per second',
    legs: [{ pxPerFrame: -10, frames: 10 }],
    velocity: -600,
    hint: 'A movement to the left has a negative velocity.',
  },
  {
    name: 'Held still for 250ms before the release',
    legs: [
      { pxPerFrame: 20, frames: 6 },
      { pxPerFrame: 0, frames: 15 },
    ],
    velocity: 0,
    hint: 'A pointer at rest sends no events. Compare the time of the release with that of the last movement.',
  },
];

interface Catch extends Throw {
  /** From the throw to the catch. */
  afterFrames: number;
  holdFrames: number;
}
const CATCHES: readonly Catch[] = [
  {
    name: 'Caught on its way home and held still for 250ms',
    legs: [{ pxPerFrame: 20, frames: 6 }],
    afterFrames: 16,
    holdFrames: 15,
    velocity: 0,
    hint: 'Set `velocity` on every release, also to 0. Otherwise the spring goes on with the velocity it had before the catch.',
  },
  {
    name: 'Caught just after a throw, and released at once without moving',
    legs: [
      { pxPerFrame: 5, frames: 30 },
      { pxPerFrame: -15, frames: 5 },
    ],
    afterFrames: 3,
    holdFrames: 2,
    velocity: 0,
    hint: 'Forget the old positions in `pointerdown`. They belong to the drag before.',
  },
];

/**
 * Grades `interruption-state/velocity-handoff`: after each release, the ticket has to move like the
 * spring in the starter when that begins with the velocity of the pointer.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const ticket = ctx.query('.ticket');
  if (ticket === null) throw new Error('the grader needs the `.ticket` element — keep the class name');
  const place = (): number => ctx.matrix(ticket).e;
  const step = (): Promise<void> => ctx.time.stepFrames(1);

  const release = async (pointer: PressedPointer, { name, velocity, hint }: Omit<Throw, 'legs'>): Promise<void> => {
    const offset = place();
    const requests = countFrameRequests(window);
    pointer.release();
    const places: number[] = [];
    await forEachStep(REST_FRAMES, async () => {
      await step();
      places.push(place());
    });
    const before = requests.count();
    await ctx.time.stepFrames(5);
    const afterwards = requests.count() - before;
    requests.stop();

    // A loop that takes its start time from its first frame is one frame late.
    const expected = springPlaces(offset, velocity);
    const [miss = 0, lateMiss = 0] = [expected, [offset, ...expected]].map((spring) =>
      Math.max(...places.map((value, index) => Math.abs(value - (spring[index] ?? Number.NaN)))),
    );
    ctx.expect(Math.min(miss, lateMiss) <= EPSILON_PX, {
      message: `${name}, the ticket moves like a spring that starts with ${velocity === 0 ? 'no velocity' : 'this velocity'}`,
      hint,
      actual: `up to ${Math.min(miss, lateMiss).toFixed(0)}px away from it`,
      expected: `at most ${EPSILON_PX}px`,
    });
    if (velocity === 1200) {
      const glide = Math.max(...places) - offset;
      ctx.expectClose(glide, 27, 4, { message: `${name}, it glides about 27px further before it turns`, hint });
    }
    ctx.expect(place() === 0 && afterwards === 0, {
      message: `${name}, it comes to rest at exactly 0, and the frame loop stops`,
      hint: 'Leave the end of `springHome` as it is in the starter.',
      actual: `${place().toFixed(2)}px, ${afterwards} frame requests in 5 frames`,
      expected: '0px, no frame requests',
    });
  };
  await THROWS.reduce(
    (previous, thrown) => previous.then(async () => release(await dragSideways(ticket, thrown.legs, step), thrown)),
    Promise.resolve(),
  );

  const catchAndRelease = async ({ legs, afterFrames, holdFrames, ...expected }: Catch): Promise<void> => {
    (await dragSideways(ticket, legs, step)).release();
    await ctx.time.stepFrames(afterFrames);
    await release(await dragSideways(ticket, [{ pxPerFrame: 0, frames: holdFrames }], step), expected);
  };
  await CATCHES.reduce((previous, caught) => previous.then(() => catchAndRelease(caught)), Promise.resolve());

  const first = await dragSideways(ticket, [{ pxPerFrame: 10, frames: 10 }], step);
  first.release();
  await ctx.time.stepFrames(6);
  const caught = place();
  let largestLag = 0;
  await dragSideways(
    ticket,
    [
      { pxPerFrame: 0, frames: 4 },
      { pxPerFrame: 2, frames: 10 },
    ],
    step,
    (distance) => {
      largestLag = Math.max(largestLag, Math.abs(place() - caught - distance));
    },
  );
  ctx.expect(caught > 1 && largestLag <= 2.1, {
    message: 'Caught on its way, the ticket stays under the pointer',
    hint: 'Leave `cancelAnimationFrame(frameId)` in `pointerdown`.',
    actual: `up to ${largestLag.toFixed(0)}px away from it`,
    expected: 'at most 2px',
  });
}
