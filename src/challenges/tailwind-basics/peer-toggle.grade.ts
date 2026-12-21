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

  const expectSlide = (action: string): void => {
    const transition = cssTransitionOn(ctx.animations(knob), TRANSFORM_FAMILY);
    const duration = transition === null ? undefined : ctx.timingOf(transition).duration;
    ctx.expect(duration === 200, {
      message: `${action} the box starts a 200ms slide`,
      hint: 'Add `peer` to the checkbox, and `transition-transform duration-200 peer-checked:translate-x-6` to the knob. Only the last class goes behind `peer-checked:`.',
      actual: duration ?? 'no transition on the knob',
      expected: 200,
    });
  };

  await ctx.click(checkbox);
  expectSlide('Checking');
  await ctx.time.settle();
  ctx.expectClose(travel(), TRAVEL_PX, POSITION_EPSILON_PX, {
    message: 'When checked, the knob rests 24px to the right',
    hint: 'One spacing step is 4px, so 24px is `peer-checked:translate-x-6`.',
  });

  await ctx.click(checkbox);
  expectSlide('Unchecking');
  await ctx.time.settle();
  ctx.expectClose(travel(), 0, POSITION_EPSILON_PX, {
    message: 'When unchecked again, the knob returns to where it started',
    hint: 'Only the `peer-checked:` class may move the knob, so that unchecking undoes it.',
  });
}
