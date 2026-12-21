import type { GradeContext } from '@/sandbox/grade-context';
import { logViewTransitions } from '@/sandbox/view-transition-log';

/** Grades `view-transitions/reduced-fallback` in three situations: normal, reduced motion, and a browser without the API. */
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

  await ctx.setReducedMotion(false);
  const normal = logViewTransitions();
  try {
    await ctx.click(button());
    ctx.expect(normal.started.length === 1, {
      message: 'Normally, a press starts exactly one view transition',
      hint: 'Call `document.startViewTransition(update)` when it exists and the user has not asked for less motion.',
      actual: normal.started.length,
      expected: 1,
    });
    await normal.started[0]?.finished;
    expectScene(
      'After a normal press',
      'Night',
      'Call `update` exactly once: either directly, or through the transition.',
    );
  } finally {
    normal.restore();
  }

  await ctx.setReducedMotion(true);
  const reduced = logViewTransitions();
  try {
    await ctx.click(button());
    ctx.expect(reduced.started.length === 0, {
      message: 'With reduced motion, no view transition is started',
      hint: "Check `matchMedia('(prefers-reduced-motion: reduce)').matches` in `swapWithTransition`, and call `update()` directly.",
      actual: reduced.started.length,
      expected: 0,
    });
    await reduced.started[0]?.finished;
    expectScene(
      'With reduced motion, after one press',
      'Night',
      'Call `update()` even without a transition, and only once.',
    );
  } finally {
    reduced.restore();
  }

  await ctx.setReducedMotion(false);
  const native = Object.getOwnPropertyDescriptor(Document.prototype, 'startViewTransition');
  if (native === undefined) throw new Error('the grader needs a browser with view transitions, such as Chrome');
  const errors: string[] = [];
  const onError = (event: ErrorEvent): void => {
    event.preventDefault();
    errors.push(event.message);
  };
  window.addEventListener('error', onError);
  Reflect.deleteProperty(Document.prototype, 'startViewTransition');
  try {
    await ctx.click(button());
    ctx.expect(errors.length === 0, {
      message: 'In a browser without view transitions, a press causes no error',
      hint: "Check `'startViewTransition' in document` before you call the method.",
      actual: errors.join(', '),
      expected: 'no error',
    });
    expectScene(
      'In a browser without view transitions, after one press',
      'Night',
      'Call `update()` directly if the method is missing.',
    );
  } finally {
    Object.defineProperty(Document.prototype, 'startViewTransition', native);
    window.removeEventListener('error', onError);
  }
}
