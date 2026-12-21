import type { GradeContext } from '@/sandbox/grade-context';

const LABELS = { idle: 'Submit', loading: 'Sending…', success: 'Sent' };

/**
 * Grades `interruption-state/state-machine` by trying every move that is not allowed, in every
 * state, as well as the two that are. The spinner is endless, so nothing settles while it runs.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.button');
  const label = ctx.query('.button-label');
  const spinner = ctx.query('.button-spinner');
  const finish = ctx.query('.finish');
  if (button === null || label === null || spinner === null || finish === null) {
    throw new Error(
      'the grader needs `.button`, `.button-label`, `.button-spinner` and `.finish` from the starter — keep the class names',
    );
  }
  const expectState = (expected: keyof typeof LABELS, message: string, hint: string): void => {
    const actual = button.getAttribute('data-state') ?? 'no data-state';
    ctx.expect(actual === expected, { message, hint, actual, expected });
    const text = label.textContent.trim();
    ctx.expect(text === LABELS[expected], {
      message: `${message}, and the label says "${LABELS[expected]}"`,
      hint: 'Change the label in `render`, together with the attribute, and only after the move turned out to be allowed.',
      actual: text,
      expected: LABELS[expected],
    });
  };
  const cssAnimation = (el: Element): CSSAnimation | undefined =>
    ctx.animations(el).find((animation) => animation instanceof CSSAnimation);
  const IGNORE_HINT = 'Look the move up in a table, and return early when the current state has no such move.';

  expectState('idle', 'The button starts out `idle`', 'Keep `data-state="idle"` in the markup.');
  await ctx.click(finish);
  expectState('idle', 'A reply while `idle` is ignored', IGNORE_HINT);

  await ctx.click(button);
  expectState(
    'loading',
    'Pressing Submit while `idle` starts `loading`',
    "Allow this move: `idle: { submit: 'loading' }`.",
  );
  const spin = cssAnimation(spinner);
  ctx.expect(spin !== undefined && ctx.timingOf(spin).iterations === Infinity, {
    message: 'While `loading`, the spinner turns without end',
    hint: 'Keep the `spin` rule from the starter stylesheet. It applies when `data-state` is `loading`.',
    actual: spin === undefined ? 'no animation on the spinner' : `${ctx.timingOf(spin).iterations} iteration(s)`,
    expected: 'an endless animation',
  });

  await ctx.click(button);
  expectState('loading', 'Pressing Submit while `loading` is ignored', IGNORE_HINT);
  ctx.expect(spin !== undefined && cssAnimation(spinner) === spin, {
    message: 'The ignored press does not restart the spinner',
    hint: 'Return before touching the attribute, so that nothing changes on the page.',
  });

  await ctx.click(finish);
  expectState(
    'success',
    'A reply while `loading` leads to `success`',
    "Allow this move: `loading: { reply: 'success' }`.",
  );
  const pop = cssAnimation(button);
  const popTiming = pop === undefined ? undefined : ctx.timingOf(pop);
  ctx.expect(popTiming?.duration === 400 && popTiming.iterations === 1, {
    message: 'On `success` the button pops once, over 400ms',
    hint: 'Keep the `pop` rule from the starter stylesheet. It applies when `data-state` is `success`.',
    actual: popTiming === undefined ? 'no animation on the button' : `${String(popTiming.duration)}ms`,
    expected: '400ms, once',
  });
  ctx.expect(cssAnimation(spinner) === undefined, {
    message: 'On `success` the spinner has stopped',
    hint: 'Use a single `data-state` value, so that the `loading` rule stops applying.',
  });

  await ctx.time.settle();
  await ctx.click(finish);
  expectState('success', 'A second reply changes nothing', IGNORE_HINT);
  await ctx.click(button);
  expectState(
    'success',
    'Pressing Submit after `success` changes nothing',
    '`success` is final: give it no moves at all.',
  );
  ctx.expect(cssAnimation(button) === undefined, {
    message: 'The ignored presses do not play the pop again',
    hint: 'Return before touching the attribute, so that nothing changes on the page.',
  });
}
