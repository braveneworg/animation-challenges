import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const TRANSFORM_FAMILY = ['transform', 'translate'];
const TRAVEL_PX = 24;
const POSITION_EPSILON_PX = 0.5;
const SCRIPTED = 'script, [onclick], [onchange], [oninput]';

/** Grades `tailwind-basics/peer-toggle`: the checkbox alone has to drive the knob, in both directions. */
export async function grade(ctx: GradeContext): Promise<void> {
  const checkbox = ctx.query('input[type="checkbox"]');
  const knob = ctx.query('.knob');
  if (checkbox === null || knob === null) {
    throw new Error('the grader needs the checkbox and the `.knob` element from the starter — keep both');
  }

  ctx.expect(ctx.queryAll(SCRIPTED).length === 0, {
    message: 'The switch uses no JavaScript',
    hint: 'Remove any script or inline handler. `peer-checked:` can read the checkbox by itself.',
  });

  // Tailwind compiles after the markup appears, so on load the element transitions INTO its resting look.
  await ctx.time.settle();
  const restingLeft = knob.getBoundingClientRect().left;
  const travel = (): number => knob.getBoundingClientRect().left - restingLeft;

  await ctx.click(checkbox);

  const transition = cssTransitionOn(ctx.animations(knob), TRANSFORM_FAMILY);
  ctx.expect(transition !== null, {
    message: 'Checking the box starts a transition on the knob',
    hint: 'Add `peer` to the checkbox, and `transition-transform peer-checked:translate-x-6` to the knob.',
    actual: `the knob is ${travel().toFixed(1)}px from where it started, with no transition running`,
    expected: 'a transition on translate',
  });
  if (transition === null) return;

  const duration = ctx.timingOf(transition).duration;
  ctx.expect(duration === 200, {
    message: 'The slide takes 200ms',
    hint: 'Add `duration-200` to the knob.',
    actual: duration,
    expected: 200,
  });

  await ctx.time.settle();
  ctx.expectClose(travel(), TRAVEL_PX, POSITION_EPSILON_PX, {
    message: 'When checked, the knob rests 24px to the right',
    hint: 'One spacing step is 4px, so 24px is `peer-checked:translate-x-6`.',
  });

  await ctx.click(checkbox);
  await ctx.time.settle();
  ctx.expectClose(travel(), 0, POSITION_EPSILON_PX, {
    message: 'When unchecked again, the knob returns to where it started',
    hint: 'Only the `peer-checked:` class may move the knob, so that unchecking undoes it.',
  });
}
