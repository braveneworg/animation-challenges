import type { GradeContext } from '@/sandbox/grade-context';

const FROZEN_FRAME_COUNT = 5;
const PAUSE_AT_MS = 500;

function findSpinAnimation(ctx: GradeContext, spinner: Element): Animation | null {
  return (
    ctx
      .animations(spinner)
      .find((candidate) => candidate instanceof CSSAnimation && candidate.animationName === 'spin') ?? null
  );
}

function currentTimeMs(animation: Animation | null): number | null {
  if (animation === null) return null;
  const { currentTime } = animation;
  return typeof currentTime === 'number' ? currentTime : null;
}

/**
 * Grades `css-keyframes/pause-resume`: clicking "Pause" should freeze the SAME `spin` animation in
 * place via `animation-play-state`, not destroy and recreate it. The starter "pauses" by setting
 * `style.animation = 'none'`, which cancels the animation outright — resuming then creates a brand
 * new one, restarting from 0deg.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const toggle = ctx.query('.toggle');
  const spinner = ctx.query('.spinner');
  if (toggle === null || spinner === null) {
    throw new Error(
      'the grader needs the `.toggle` button and `.spinner` element from the starter markup — keep the class names',
    );
  }

  const initial = findSpinAnimation(ctx, spinner);
  ctx.expect(initial !== null && initial.playState === 'running', {
    message: 'The spinner starts running one `spin` animation',
    hint: 'Keep `animation: spin 2000ms linear infinite;` on `.spinner`.',
    actual: initial === null ? 'no spin animation found' : `playState: ${initial.playState}`,
    expected: 'a running CSS animation named `spin`',
  });
  const initialTiming = initial === null ? null : ctx.timingOf(initial);
  ctx.expect(initialTiming !== null && initialTiming.duration === 2000 && initialTiming.iterations === Infinity, {
    message: 'It runs a 2000ms cycle, looping forever',
    hint: 'Keep `2000ms … infinite` in the `animation` shorthand.',
    actual:
      initialTiming === null
        ? 'no spin animation found'
        : `duration ${String(initialTiming.duration)}ms, iterations ${String(initialTiming.iterations)}`,
    expected: 'duration 2000ms, iterations Infinity',
  });

  // Move off 0deg first: a restart is only distinguishable from a resume if the pause is not at zero.
  if (initial !== null) initial.currentTime = PAUSE_AT_MS;
  await ctx.click(toggle);

  ctx.expect(ctx.animations(spinner).length === 1 && findSpinAnimation(ctx, spinner) === initial, {
    message: 'Clicking "Pause" keeps the SAME animation alive — it is not destroyed',
    hint: "`style.animation = 'none'` cancels the animation outright. Toggle a class instead: `.spinner.paused { animation-play-state: paused; }`.",
    actual:
      ctx.animations(spinner).length === 1
        ? 'one animation (compare it with the original: a replacement does not count)'
        : `${ctx.animations(spinner).length} animations on .spinner after pausing`,
    expected: 'the original animation, and only that one',
  });

  const paused = findSpinAnimation(ctx, spinner);
  ctx.expect(paused !== null && paused.playState === 'paused', {
    message: 'The animation reports `playState: "paused"`',
    hint: 'Set `animation-play-state: paused` on the paused state — not `animation: none`.',
    actual: paused === null ? 'no spin animation found' : `playState: ${paused.playState}`,
    expected: 'playState: paused',
  });

  const before = currentTimeMs(paused);
  await ctx.time.stepFrames(FROZEN_FRAME_COUNT);
  const after = currentTimeMs(findSpinAnimation(ctx, spinner));
  ctx.expect(before !== null && after !== null && before === after, {
    message: 'While paused, the current time does not move — no jump when frames pass',
    hint: 'A genuinely paused animation freezes `currentTime`; a destroyed-and-recreated one would report a fresh value instead.',
    actual: `before: ${String(before)}, after ${FROZEN_FRAME_COUNT} frames: ${String(after)}`,
    expected: 'the same value before and after',
  });

  await ctx.click(toggle);

  const resumed = findSpinAnimation(ctx, spinner);
  ctx.expect(resumed !== null && resumed === initial && resumed.playState === 'running', {
    message: 'Clicking "Resume" continues the same animation — `playState` goes back to `running`',
    hint: 'Toggling the `.paused` class off should be the only thing that changes.',
    actual:
      resumed === null
        ? 'no spin animation found'
        : `playState: ${resumed.playState}, ${resumed === initial ? 'the original animation' : 'a new animation'}`,
    expected: 'playState: running, the original animation',
  });

  const resumedAt = currentTimeMs(resumed);
  ctx.expect(after !== null && resumedAt !== null && resumedAt >= after, {
    message: 'It continues from where it was paused, not from the start',
    hint: 'Do not reset `currentTime` or rebuild the animation when resuming. Removing the paused state is enough.',
    actual: `${String(resumedAt)}ms after resuming`,
    expected: `${String(after)}ms or later`,
  });
}
