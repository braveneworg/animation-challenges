import type { GradeContext } from '@/sandbox/grade-context';
import { scriptedAnimations } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 1;
/** The clock runs in real time between a `seek` and the press that follows, so allow for a few frames. */
const RESUME_EPSILON_PX = 4;

/**
 * Grades `interruption-state/cancel-resume`. "No jump" is checked at the source: the new flight is
 * moved to its own time 0, which shows where it starts from.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const go = ctx.query('.go');
  const recall = ctx.query('.recall');
  const shuttle = ctx.query('.shuttle');
  if (go === null || recall === null || shuttle === null) {
    throw new Error('the grader needs `.go`, `.recall` and `.shuttle` from the starter — keep the class names');
  }
  const position = (): number => ctx.matrix(shuttle).e;
  const expectOneFlight = (when: string, duration: number): void => {
    const flights = scriptedAnimations(ctx.animations(shuttle));
    const durations = flights.map((flight) => String(ctx.timingOf(flight).duration));
    ctx.expect(durations.length === 1 && durations[0] === String(duration), {
      message: `${when}, one ${duration}ms flight is left on the shuttle`,
      hint: 'Call `flight?.cancel()` before starting the next flight, and keep the new one in `flight`.',
      actual: durations.length === 0 ? 'no flight' : durations.map((ms) => `${ms}ms`).join(' and '),
      expected: `one, ${duration}ms`,
    });
  };
  const expectStart = async (when: string, expected: number): Promise<void> => {
    await ctx.time.seek(0);
    ctx.expectClose(position(), expected, RESUME_EPSILON_PX, {
      message: `${when}, the new flight starts from where the shuttle was, ${expected}px along`,
      hint: 'Read `new DOMMatrix(getComputedStyle(shuttle).transform).e` before you cancel, and start from that.',
    });
  };

  await ctx.click(go);
  expectOneFlight('After Go', 1000);
  await ctx.time.seek(500);
  ctx.expectClose(position(), 160, POSITION_EPSILON_PX, {
    message: 'Half-way through the flight, the shuttle is at 160px',
    hint: 'Fly from 0 to 320px in 1000ms with linear easing, which is the default for `animate()`.',
  });

  await ctx.click(recall);
  expectOneFlight('After Recall interrupts it', 400);
  await expectStart('After Recall interrupts it', 160);
  await ctx.time.seek(200);
  ctx.expectClose(position(), 80, POSITION_EPSILON_PX * 2, {
    message: 'Half-way back, the shuttle is at 80px',
    hint: 'Recall flies to 0 in 400ms with linear easing.',
  });

  await ctx.click(go);
  expectOneFlight('After Go interrupts the return', 1000);
  await expectStart('After Go interrupts the return', 80);
  await ctx.time.settle();
  ctx.expectClose(position(), 320, POSITION_EPSILON_PX, {
    message: 'Go still ends at 320px',
    hint: "The last keyframe is the target, held by `fill: 'forwards'`.",
  });

  await ctx.click(recall);
  await ctx.time.settle();
  ctx.expectClose(position(), 0, POSITION_EPSILON_PX, {
    message: 'Recall still ends at 0',
    hint: 'The last keyframe of the return flight is `translateX(0px)`.',
  });
}
