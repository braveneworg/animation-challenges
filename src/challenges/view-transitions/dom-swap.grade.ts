import type { GradeContext } from '@/sandbox/grade-context';
import { logViewTransitions, snapshotAnimations } from '@/sandbox/view-transition-log';

/**
 * Grades `view-transitions/dom-swap` with two presses. It records the calls of
 * `document.startViewTransition`, and what the panel shows at the moment of each call. The fade
 * itself runs in real time, so the grader waits for the promises of the transition.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.swap');
  const scene = (): string => ctx.query('.panel')?.textContent.trim() ?? 'no panel';
  if (button === null || ctx.query('.panel') === null) {
    throw new Error('the grader needs the `.swap` button and the `.panel` — keep the class names');
  }
  ctx.expect(scene() === 'Day', {
    message: 'At first the panel shows Day',
    hint: 'Leave the HTML as it is.',
    actual: scene(),
    expected: 'Day',
  });

  const scenesAtStart: string[] = [];
  const log = logViewTransitions(() => scenesAtStart.push(scene()));
  const press = async (when: string, from: string, to: string): Promise<boolean> => {
    const already = log.started.length;
    await ctx.click(button);
    const count = log.started.length - already;
    const transition = log.started.at(-1);
    ctx.expect(count === 1, {
      message: `${when} starts exactly one view transition`,
      hint: 'Call `document.startViewTransition(…)` in the click handler, once.',
      actual: count,
      expected: 1,
    });
    if (count !== 1 || transition === undefined) return false;
    ctx.expect(scenesAtStart.at(-1) === from, {
      message: `${when}: the panel still shows ${from} when the transition starts`,
      hint: 'Call `swapScene()` inside the function that you pass to `startViewTransition`, and not before.',
      actual: scenesAtStart.at(-1),
      expected: from,
    });
    const isRunning = await transition.ready.then(
      () => true,
      () => false,
    );
    ctx.expect(isRunning && snapshotAnimations(ctx.animations()).length > 0, {
      message: `${when}: the browser fades from the old picture to the new page`,
      hint: 'Do not skip the transition. If the code is right, keep this browser tab in front while it is checked.',
    });
    await transition.finished;
    ctx.expect(scene() === to, {
      message: `${when}: afterwards the panel shows ${to}`,
      hint: 'The function has to call `swapScene()`. The browser only animates what you change.',
      actual: scene(),
      expected: to,
    });
    return true;
  };
  try {
    if (await press('The first press', 'Day', 'Night')) await press('The second press', 'Night', 'Day');
  } finally {
    log.restore();
  }
}
