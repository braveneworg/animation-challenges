import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const MID_ROTATE_MIN = 0.5;
const MID_ROTATE_MAX = 7.5;
const ROTATE_PATTERN = /(-?[\d.]+)deg/;

/**
 * Grades `transforms-3d/individual-transforms`. `translate`, `scale`, and `rotate` are read as their
 * own computed CSS properties — never through `ctx.matrix`, because the whole point is that they are
 * independent of the `transform` shorthand. `rotate`'s computed value is a bare angle string
 * (`'8deg'`), parsed with a regex rather than any transform-string comparison.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const badge = ctx.query('.badge');
  if (badge === null) {
    throw new Error('the grader needs the `.badge` element from the starter markup — keep the class name');
  }

  ctx.expect(ctx.computed(badge, 'translate') === '0px 12px', {
    message: 'The badge is positioned with the individual `translate` property',
    hint: 'Move the position out of the `transform` shorthand: `translate: 0 12px;`.',
    actual: ctx.computed(badge, 'translate'),
    expected: '0px 12px',
  });

  ctx.expect(ctx.computed(badge, 'scale') === '1.1', {
    message: 'The badge is sized with the individual `scale` property',
    hint: 'Move the sizing out of the `transform` shorthand: `scale: 1.1;`.',
    actual: ctx.computed(badge, 'scale'),
    expected: '1.1',
  });

  await ctx.hover(badge);

  const transition = cssTransitionOn(ctx.animations(badge), ['rotate']);
  ctx.expect(transition !== null, {
    message: 'Hovering starts a transition on the `rotate` property specifically',
    hint: 'Transition `rotate`, not `transform`: `transition: rotate 300ms ease;`, and add only `rotate: 8deg;` in `:hover`.',
    actual: ctx.animations(badge).length === 0 ? 'no animations after hover' : 'animations on other properties only',
    expected: 'a CSS transition on rotate',
  });
  const duration = transition === null ? undefined : ctx.timingOf(transition).duration;
  ctx.expect(duration === 300, {
    message: 'The rotation takes 300ms',
    hint: 'Give the `rotate` transition a duration of 300ms: `transition: rotate 300ms ease;`.',
    actual: duration ?? 'no rotate transition',
    expected: 300,
  });

  await ctx.time.seek(150);
  const midRotateMatch = ROTATE_PATTERN.exec(ctx.computed(badge, 'rotate'));
  const midRotateDigits = midRotateMatch?.[1];
  const midRotate = midRotateDigits === undefined ? Number.NaN : Number.parseFloat(midRotateDigits);
  ctx.expect(midRotate > MID_ROTATE_MIN && midRotate < MID_ROTATE_MAX, {
    message: 'Half-way through, the rotation is mid-flight',
    hint: 'If this reads 0 or 8, `rotate` is not actually transitioning — double-check the transition property name.',
    actual: `${ctx.computed(badge, 'rotate')} at 150ms`,
    expected: `strictly between ${MID_ROTATE_MIN}deg and ${MID_ROTATE_MAX}deg`,
  });
  ctx.expect(ctx.computed(badge, 'translate') === '0px 12px', {
    message: 'Mid-rotation, `translate` is untouched — the other channels never re-declare',
    hint: 'Only `rotate` should change on hover; `translate` and `scale` should not appear in the `:hover` rule at all.',
    actual: ctx.computed(badge, 'translate'),
    expected: '0px 12px, unchanged',
  });

  await ctx.time.settle();
  ctx.expect(ctx.computed(badge, 'rotate') === '8deg', {
    message: 'The hover state ends at exactly 8° of rotation',
    hint: 'The hover rule is `rotate: 8deg;`.',
    actual: ctx.computed(badge, 'rotate'),
    expected: '8deg',
  });
}
