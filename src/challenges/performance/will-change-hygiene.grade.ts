import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 0.5;

/** Grades `performance/will-change-hygiene`: when the hint is present matters as much as the lift. */
export async function grade(ctx: GradeContext): Promise<void> {
  const zone = ctx.query('.zone');
  const card = ctx.query('.boost');
  if (zone === null || card === null) {
    throw new Error('the grader needs the `.zone` and `.boost` elements from the starter — keep both class names');
  }
  const expectHint = (expected: string, message: string, hint: string): void => {
    const actual = ctx.computed(card, 'will-change');
    ctx.expect(actual === expected, { message, hint, actual, expected });
  };

  expectHint('auto', 'At rest the card has no hint', 'Remove `will-change` from the `.boost` rule.');

  await ctx.hover(zone);
  expectHint(
    'transform',
    'With the pointer in the zone but not on the card, the hint is there',
    'Set it from the zone: `.zone:hover .boost { will-change: transform; }`.',
  );

  const top = async (): Promise<number> => {
    await ctx.time.settle();
    return card.getBoundingClientRect().top;
  };
  const topInZone = await top();

  await ctx.hover(card);
  const lift = cssTransitionOn(ctx.animations(card), ['transform', 'translate']);
  const duration = lift === null ? undefined : ctx.timingOf(lift).duration;
  ctx.expect(duration === 300, {
    message: 'Hovering the card starts a 300ms lift',
    hint: 'Keep the transition and the `.boost:hover` rule from the starter.',
    actual: duration ?? 'no transition on the card',
    expected: 300,
  });
  const liftedTop = await top();
  ctx.expectClose(topInZone - liftedTop, 8, POSITION_EPSILON_PX, {
    message: 'Only hovering the card lifts it, by 8px. Entering the zone does not',
    hint: 'Keep the lift in `.boost:hover`. The zone’s hover sets nothing but `will-change`.',
  });
  expectHint(
    'transform',
    'While the card is lifted, the hint is still there',
    'The zone is still hovered at this point, so `.zone:hover .boost` covers it.',
  );

  await ctx.unhover(card);
  await ctx.unhover(zone);
  ctx.expectClose((await top()) - liftedTop, 8, POSITION_EPSILON_PX, {
    message: 'The card comes back down when the pointer leaves',
    hint: 'Keep `transform: translateY(-8px)` in the `.boost:hover` rule.',
  });
  expectHint(
    'auto',
    'Once the pointer has left, the hint is gone',
    'Only the zone’s hover may set `will-change`. If a script sets it, clear it when the pointer leaves.',
  );
}
