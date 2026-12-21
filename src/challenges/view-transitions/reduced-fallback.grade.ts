import type { GradeContext } from '@/sandbox/grade-context';
import { logViewTransitions } from '@/sandbox/view-transition-log';

/**
 * Grades `view-transitions/reduced-fallback` in four situations: normal, a setting
 * that changes while the page is open, reduced motion from the start, and a browser without the method.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const scene = (): string => ctx.query('.panel')?.textContent.trim() ?? 'no panel';
  const button = (): Element => {
    const found = ctx.query('.swap');
    if (found === null) throw new Error('the grader needs the `.swap` button — keep the class name');
    return found;
  };
  const expectScene = (when: string, expected: string, hint: string): void => {
    ctx.expect(scene() === expected, {
      message: `${when}, the panel shows ${expected}`,
      hint,
      actual: scene(),
      expected,
    });
  };

  /** Presses once, and checks whether that starts a transition, and that it changes the scene once. */
  const press = async (when: string, from: string, to: string, transitions: 0 | 1, hint: string): Promise<void> => {
    const before: string[] = [];
    const log = logViewTransitions(() => before.push(scene()));
    try {
      await ctx.click(button());
      ctx.expect(log.started.length === transitions, {
        message: `${when}, a press starts ${transitions === 1 ? 'exactly one' : 'no'} view transition`,
        hint,
        actual: log.started.length,
        expected: transitions,
      });
      const [transition] = log.started;
      await transition?.updateCallbackDone.catch(() => undefined);
      if (transitions === 1 && transition !== undefined) {
        ctx.expect(before[0] === from, {
          message: `${when}, the scene changes inside the view transition`,
          hint: 'Pass `update` to `startViewTransition`, and do not call it yourself as well.',
          actual: `the panel already shows ${before[0] ?? 'nothing'} before the update`,
          expected: from,
        });
      }
      expectScene(
        `${when}, after the press`,
        to,
        'Call `update` exactly once: either directly, or through the transition.',
      );
      await transition?.finished;
    } finally {
      log.restore();
    }
  };

  await ctx.setReducedMotion(false);
  await press(
    'Normally',
    'Day',
    'Night',
    1,
    'Call `document.startViewTransition(update)` when it exists and the user has not asked for less motion.',
  );

  // The user changes the setting while the page is open. Every answer about it turns round, without a new page.
  const matches = Object.getOwnPropertyDescriptor(MediaQueryList.prototype, 'matches');
  if (matches === undefined) throw new Error('the grader could not simulate a change of the setting');
  Object.defineProperty(MediaQueryList.prototype, 'matches', {
    configurable: true,
    get(this: MediaQueryList) {
      return matches.get?.call(this) !== true;
    },
  });
  try {
    await press(
      'When the setting changes to reduced motion',
      'Night',
      'Day',
      0,
      'Read `matches` inside `swapWithTransition`, so that you ask at every click.',
    );
  } finally {
    Object.defineProperty(MediaQueryList.prototype, 'matches', matches);
  }

  await ctx.setReducedMotion(true);
  await press(
    'With reduced motion from the start',
    'Day',
    'Night',
    0,
    "Check `matchMedia('(prefers-reduced-motion: reduce)').matches`, and call `update()` directly.",
  );

  const native = Object.getOwnPropertyDescriptor(Document.prototype, 'startViewTransition');
  if (native === undefined) return;
  const errors: string[] = [];
  const onError = (event: ErrorEvent): void => {
    event.preventDefault();
    errors.push(event.message);
  };
  window.addEventListener('error', onError);
  Reflect.deleteProperty(Document.prototype, 'startViewTransition');
  try {
    // The page is loaded again without the method, so a check that is made only once counts too.
    await ctx.setReducedMotion(false);
    await ctx.click(button());
    ctx.expect(errors.length === 0, {
      message: 'In a browser without view transitions, a press causes no error',
      hint: "Check `'startViewTransition' in document` before you call the method.",
      actual: errors.join(', '),
      expected: 'no error',
    });
    expectScene(
      'In a browser without view transitions, after a press',
      'Night',
      'Call `update()` directly if the method is missing.',
    );
  } finally {
    Object.defineProperty(Document.prototype, 'startViewTransition', native);
    window.removeEventListener('error', onError);
  }
}
