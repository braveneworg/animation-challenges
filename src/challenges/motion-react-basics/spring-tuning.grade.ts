import { springOffset } from '@/sandbox/damped-spring';
import type { GradeContext } from '@/sandbox/grade-context';
import { withoutComments } from '@/sandbox/grader-utils';
import { syncedFrames } from '@/sandbox/synced-frames';

const DISTANCE_PX = 200;
const SPRING = { stiffness: 305, damping: 21 };
/** Both springs are at rest after about 0.7 seconds, 42 frames. */
const SAMPLE_FRAMES = 80;
const EPSILON_PX = 4;
/** motion calculates the spring exactly, so the upper ball is held to its values. */
const UPPER_EPSILON_PX = 1;

/**
 * Grades the measurable part of `motion-react-basics/spring-tuning`: how far the two balls are apart
 * in every frame, there and back. Whether they feel alike is for the rubric.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const toggle = ctx.query('.toggle');
  const physical = ctx.query('.physical');
  const perceptual = ctx.query('.perceptual');
  if (toggle === null || physical === null || perceptual === null) {
    throw new Error('the grader needs `.toggle`, `.physical` and `.perceptual` — keep the class names');
  }
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const place = (el: Element): number => ctx.matrix(el).e;
  await frames.play(2);

  const race = async (when: string, from: number, to: number): Promise<void> => {
    const direction = Math.sign(to - from);
    let largestGap = 0;
    let largestMiss = 0;
    let frame = 0;
    const past = { physical: 0, perceptual: 0 };
    await ctx.click(toggle);
    await frames.play(SAMPLE_FRAMES, () => {
      frame += 1;
      const [upper, lower] = [place(physical), place(perceptual)];
      largestGap = Math.max(largestGap, Math.abs(upper - lower));
      past.physical = Math.max(past.physical, (upper - to) * direction);
      past.perceptual = Math.max(past.perceptual, (lower - to) * direction);
      // motion starts within the first two frames.
      const misses = [0, 1, 2].map((late) => {
        const seconds = Math.max(0, frame - late) / 60;
        return Math.abs(upper - to - springOffset(SPRING, { offset: from - to, velocity: 0 }, seconds));
      });
      largestMiss = Math.max(largestMiss, Math.min(...misses));
    });
    ctx.expect(largestMiss <= UPPER_EPSILON_PX, {
      message: `${when}, the upper ball moves with a stiffness of 305, a damping of 21 and a mass of 1`,
      hint: 'Leave `PHYSICAL` as it is in the starter.',
      actual: `up to ${largestMiss.toFixed(1)}px away from that spring`,
      expected: `at most ${UPPER_EPSILON_PX}px`,
    });
    ctx.expect(largestGap <= EPSILON_PX, {
      message: `${when}, the lower ball moves like the same spring`,
      hint: 'Use the formulas from the brief. ω is √305, about 17.46.',
      actual: `up to ${largestGap.toFixed(0)}px apart`,
      expected: `at most ${EPSILON_PX}px`,
    });
    ctx.expect(past.perceptual > 5 && past.physical > 5, {
      message: `${when}, both balls shoot past their place`,
      hint: '`bounce` has to be above 0.',
      actual: `${past.physical.toFixed(0)}px and ${past.perceptual.toFixed(0)}px`,
      expected: 'about 19px',
    });
    ctx.expect(
      [physical, perceptual].every((el) => Math.abs(place(el) - to) <= 0.5),
      {
        message: `${when}, both balls come to rest exactly on their place`,
        hint: 'Leave `animate={{ x }}` on both balls.',
        actual: `${place(physical).toFixed(1)}px and ${place(perceptual).toFixed(1)}px`,
        expected: `${to}px`,
      },
    );
  };
  await race('On the way there', 0, DISTANCE_PX);
  await race('On the way back', DISTANCE_PX, 0);

  // A spring with physical values keeps its speed when it is interrupted. One with a `visualDuration`
  // starts from rest again. So this shows which of them the lower ball is, whatever the source says.
  let largestGap = 0;
  await ctx.click(toggle);
  await frames.play(6);
  await ctx.click(toggle);
  await frames.play(SAMPLE_FRAMES, () => {
    largestGap = Math.max(largestGap, Math.abs(place(physical) - place(perceptual)));
  });
  const code = withoutComments(ctx.source('App.tsx'));
  ctx.expect(/\bvisualDuration\b/.test(code) && /\bbounce\b/.test(code) && largestGap >= 15, {
    message: 'The lower ball is described with `visualDuration` and `bounce`, and motion uses them',
    hint: "Write `{ type: 'spring', visualDuration: …, bounce: … }`. With a `stiffness`, `damping` or `mass` next to them, motion ignores both.",
  });
}
