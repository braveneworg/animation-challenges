import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const MID_FLIGHT_EPSILON_PX = 2;
const SETTLE_EPSILON_PX = 1;
const PIXELS_PER_MS = 0.4;
const MID_FLIGHT_MS = 150;

const RUNNERS = [
  { distance: 80, duration: 200 },
  { distance: 160, duration: 400 },
  { distance: 320, duration: 800 },
] as const;

/**
 * Grades `easing-timing/distance-duration`: each runner's transition duration must equal its
 * distance divided by the reference 0.4px/ms rate, so all three read the same position at any given
 * moment (checked at 150ms) despite traveling different total distances. The starter's shared 400ms
 * duration happens to be exactly right for the 160px runner (160 / 0.4 = 400), which is why only two
 * of the three runners fail the duration and mid-flight checks — that is expected, not a bug here.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const go = ctx.query('.go');
  const runners = ctx.queryAll('.runner');
  if (go === null || runners.length !== RUNNERS.length) {
    throw new Error(
      `the grader needs the \`.go\` button and exactly ${RUNNERS.length} \`.runner\` elements from the starter markup — keep the class names`,
    );
  }

  await ctx.click(go);

  runners.forEach((runner, index) => {
    const spec = RUNNERS[index];
    if (spec === undefined) return;
    const transition = cssTransitionOn(ctx.animations(runner), ['transform']);
    const rawDuration = transition === null ? null : ctx.timingOf(transition).duration;
    const durationMs = typeof rawDuration === 'number' ? rawDuration : null;
    ctx.expect(durationMs === spec.duration, {
      message: `The ${spec.distance}px runner transitions over exactly ${spec.duration}ms`,
      hint: `Duration comes from distance ÷ 0.4px/ms: ${spec.distance}px ÷ 0.4 = ${spec.duration}ms. Set it as \`transitionDuration\` before adding \`.moving\`.`,
      actual: durationMs === null ? 'no transform transition' : `${durationMs}ms`,
      expected: `${spec.duration}ms`,
    });
  });

  await ctx.time.seek(MID_FLIGHT_MS);
  const target = PIXELS_PER_MS * MID_FLIGHT_MS;
  runners.forEach((runner, index) => {
    const spec = RUNNERS[index];
    if (spec === undefined) return;
    ctx.expectClose(ctx.matrix(runner).e, target, MID_FLIGHT_EPSILON_PX, {
      message: `At ${MID_FLIGHT_MS}ms, the ${spec.distance}px runner has covered the same ground as the others — constant perceived velocity`,
      hint: 'Every runner should move at the same 0.4px/ms rate; a shared hard-coded duration makes the short hop crawl and the long leap teleport.',
    });
  });

  await ctx.time.settle();
  runners.forEach((runner, index) => {
    const spec = RUNNERS[index];
    if (spec === undefined) return;
    ctx.expectClose(ctx.matrix(runner).e, spec.distance, SETTLE_EPSILON_PX, {
      message: `The ${spec.distance}px runner settles at its full distance`,
      hint: `\`.moving\` should move this runner \`translateX(${spec.distance}px)\`.`,
    });
  });
}
