import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn, pxNumber } from '@/sandbox/grader-utils';

const DURATION_MS = 400;
const MIDPOINT_MS = 200;
const RISE_PX = 12;
const OPACITY_EPSILON = 0.02;
const POSITION_EPSILON_PX = 0.5;
const MID_OPACITY_MIN = 0.05;
const MID_OPACITY_MAX = 0.95;

/**
 * Grades `css-transitions/display-entrance` in both directions, because each needs a different fix.
 * The entrance needs `@starting-style`; the exit needs `display` in the transition with
 * `allow-discrete`, or the toast is gone before any of the fade can be seen. The behaviour is
 * checked, not the property text: `allow-discrete` makes no difference to the entrance.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const toggle = ctx.query('.toggle');
  const toast = ctx.query('.toast');
  if (toggle === null || toast === null) {
    throw new Error(
      'the grader needs the `.toggle` button and `.toast` element from the starter markup — keep the class names',
    );
  }

  const display = (): string => ctx.computed(toast, 'display');
  const expectFade = (direction: string, hint: string): void => {
    const fade = cssTransitionOn(ctx.animations(toast), ['opacity']);
    const duration = fade === null ? undefined : ctx.timingOf(fade).duration;
    ctx.expect(duration === DURATION_MS, {
      message: `${direction} the toast starts a 400ms transition on \`opacity\``,
      hint,
      actual: duration ?? 'no opacity transition',
      expected: DURATION_MS,
    });
  };
  const expectHalfFaded = (message: string, hint: string): void => {
    const opacity = pxNumber(ctx.computed(toast, 'opacity'));
    ctx.expect(display() !== 'none' && opacity > MID_OPACITY_MIN && opacity < MID_OPACITY_MAX, {
      message,
      hint,
      actual: `display ${display()}, opacity ${opacity}`,
      expected: `rendered, with opacity between ${MID_OPACITY_MIN} and ${MID_OPACITY_MAX}`,
    });
  };

  ctx.expect(display() === 'none', {
    message: 'At rest the toast is `display: none`',
    hint: 'Keep the resting `.toast` rule at `display: none`.',
    actual: display(),
    expected: 'none',
  });

  await ctx.click(toggle);
  expectFade('Showing', 'Give the entrance a before-frame: `@starting-style { .toast.visible { opacity: 0; … } }`.');
  await ctx.time.seek(0);
  ctx.expectClose(ctx.matrix(toast).f, RISE_PX, POSITION_EPSILON_PX, {
    message: 'The entrance starts 12px below the resting position',
    hint: 'Put `transform: translateY(12px)` in `@starting-style`, and add `transform 400ms` to the transition.',
  });
  await ctx.time.seek(MIDPOINT_MS);
  expectHalfFaded(
    'Half-way in, the toast is partially visible',
    'Without `@starting-style` the toast jumps straight to fully opaque.',
  );

  await ctx.time.settle();
  ctx.expectClose(pxNumber(ctx.computed(toast, 'opacity')), 1, OPACITY_EPSILON, {
    message: 'The toast settles fully opaque',
    hint: '`.toast.visible` should end at `opacity: 1`.',
  });
  ctx.expectClose(ctx.matrix(toast).f, 0, POSITION_EPSILON_PX, {
    message: 'The toast settles at its resting position',
    hint: '`.toast.visible` should end at `transform: translateY(0)`.',
  });

  await ctx.click(toggle);
  expectFade(
    'Hiding',
    'The toast is removed before it can fade. Add `display 400ms allow-discrete` to the transition.',
  );
  await ctx.time.seek(MIDPOINT_MS);
  expectHalfFaded(
    'Half-way out, the toast is still rendered and partially visible',
    'Give `display` the same 400ms as the fade, with `allow-discrete`, so it stays until the end.',
  );

  await ctx.time.settle();
  ctx.expect(display() === 'none', {
    message: 'Once the exit has finished, the toast is `display: none` again',
    hint: 'Only `.toast.visible` should set `display: block`.',
    actual: display(),
    expected: 'none',
  });
}
