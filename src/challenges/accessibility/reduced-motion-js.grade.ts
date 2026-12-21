import { countFrameRequests } from '@/sandbox/frame-requests';
import type { GradeContext } from '@/sandbox/grade-context';
import { forEachStep, pxNumber, scriptedAnimations } from '@/sandbox/grader-utils';

const SAMPLE_FRAMES = 40;
const BOB_PX = 12;
const STILL_EPSILON_PX = 0.5;
const MIN_VISIBLE_OPACITY = 0.1;

/**
 * Grades `accessibility/reduced-motion-js` under both answers. Forcing one remounts the submission,
 * so elements are looked up again each time. The pulse is endless, so nothing waits for it to settle.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const elements = (): { ball: Element; halo: Element } => {
    const ball = ctx.query('.ball');
    const halo = ctx.query('.halo');
    if (ball === null || halo === null) {
      throw new Error('the grader needs the `.ball` and `.halo` elements from the starter — keep both class names');
    }
    return { ball, halo };
  };
  /** The furthest the ball gets from its place, in either direction. */
  const watchBall = async (ball: Element): Promise<{ up: number; down: number }> => {
    // Read from the box, so that any way of moving it counts.
    const topOf = (): number => ball.getBoundingClientRect().top;
    const restingTop = topOf();
    const offsets: number[] = [];
    await forEachStep(SAMPLE_FRAMES, async () => {
      await ctx.time.stepFrames(1);
      offsets.push(topOf() - restingTop);
    });
    return { up: -Math.min(...offsets), down: Math.max(...offsets) };
  };

  await ctx.setReducedMotion(false);
  const lively = elements();
  const bob = await watchBall(lively.ball);
  ctx.expect(bob.down > BOB_PX - 1, {
    message: 'With no preference set, the ball bobs',
    hint: 'Start the loop with `requestAnimationFrame(bob)` when the query does not match.',
    actual: `moved ${bob.down.toFixed(1)}px down`,
    expected: 'about 12px',
  });
  const pulses = scriptedAnimations(ctx.animations(lively.halo));
  const [pulse] = pulses;
  ctx.expect(pulses.length === 1 && pulse !== undefined && ctx.timingOf(pulse).iterations === Infinity, {
    message: 'With no preference set, the halo runs its endless pulse',
    hint: 'Call `pulse()` when the query does not match.',
    actual: `${pulses.length} scripted animation(s)`,
    expected: 'one, endless',
  });

  await ctx.setReducedMotion(true);
  const calm = elements();
  const frameRequests = countFrameRequests(window);
  const drift = await watchBall(calm.ball);
  frameRequests.stop();
  ctx.expect(drift.up <= STILL_EPSILON_PX && drift.down <= STILL_EPSILON_PX, {
    message: 'With reduced motion, the ball does not move',
    hint: 'Do not start the frame loop when `matchMedia("(prefers-reduced-motion: reduce)").matches` is true.',
    actual: `moved ${Math.max(drift.up, drift.down).toFixed(1)}px`,
    expected: '0px',
  });
  ctx.expect(frameRequests.count() === 0, {
    message: 'With reduced motion, no frame loop is running',
    hint: 'Do not start the loop at all. One that runs and changes nothing still costs battery.',
    actual: `${frameRequests.count()} frame request(s) in ${SAMPLE_FRAMES} frames`,
    expected: 0,
  });
  ctx.expect(ctx.animations(calm.halo).length === 0, {
    message: 'With reduced motion, the halo has no animation',
    hint: 'Do not call `pulse()` either. The same check can guard both.',
    actual: `${ctx.animations(calm.halo).length} animation(s)`,
    expected: 0,
  });
  for (const [name, el] of Object.entries(calm)) {
    const isVisible = el.getClientRects().length > 0 && ctx.computed(el, 'visibility') === 'visible';
    ctx.expect(isVisible && pxNumber(ctx.computed(el, 'opacity')) > MIN_VISIBLE_OPACITY, {
      message: `With reduced motion, the ${name} is still visible`,
      hint: 'Stop the motion, not the picture. The resting look is already in the CSS.',
    });
  }
}
