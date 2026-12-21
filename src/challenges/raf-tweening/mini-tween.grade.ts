import { countAttributeWrites } from '@/sandbox/attribute-writes';
import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const POSITION_EPSILON_PX = 3;
const EXACT_EPSILON = 0.01;
const OPACITY_EPSILON = 0.03;

/**
 * Grades `raf-tweening/mini-tween`. 15 frames are 250ms, half of the sled's tween, where
 * `easeOutCubic` is at 0.875. 32 frames are 533ms, two whole frames past the end. The shade's 320ms
 * fall between two frames, so an unclamped tween visibly misses its end value. Two tweens with
 * different numbers run at once, so a `tween` with the sled's values written into it does not pass.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const sled = ctx.query('.sled');
  const shade = ctx.query('.shade');
  if (sled === null || shade === null) {
    throw new Error('the grader needs the `.sled` and `.shade` elements from the starter — keep both class names');
  }
  const classWrites = countAttributeWrites(sled, 'class');

  await ctx.time.stepFrames(15);
  ctx.expectClose(ctx.matrix(sled).e, 210, POSITION_EPSILON_PX, {
    message: 'After 250ms the sled is at 210px, well past half-way',
    hint: 'Pass progress through `ease` before using it: `from + (to - from) * ease(progress)`.',
  });
  ctx.expectClose(pxNumber(ctx.computed(shade, 'opacity')), 0.414, OPACITY_EPSILON, {
    message: 'After 250ms the shade has faded to 0.41',
    hint: 'Work out every value from `from`, `to`, `duration` and `ease`. Do not write one tween’s numbers into the function.',
  });
  ctx.expect(!sled.classList.contains('done'), {
    message: 'Half-way, `onComplete` has not run yet',
    hint: 'Call it only when progress has reached 1.',
  });

  await ctx.time.stepFrames(17);
  ctx.expectClose(ctx.matrix(sled).e, 240, EXACT_EPSILON, {
    message: 'The sled ends at exactly 240px',
    hint: 'Clamp progress with `Math.min(…, 1)`. Few frames fall exactly on the end.',
  });
  ctx.expectClose(pxNumber(ctx.computed(shade, 'opacity')), 0.25, EXACT_EPSILON, {
    message: 'The shade ends at exactly 0.25',
    hint: 'Clamp progress with `Math.min(…, 1)`. Few frames fall exactly on the end.',
  });
  ctx.expect(sled.classList.contains('done'), {
    message: 'When the slide is over, the sled has the class `done`',
    hint: 'When progress is 1, call `onComplete?.()` instead of asking for another frame.',
  });

  const styleWrites = [sled, shade].map((el) => countAttributeWrites(el, 'style'));
  await ctx.time.stepFrames(10);
  const lateWrites = styleWrites.reduce((total, writes) => total + writes.count(), 0);
  ctx.expect(lateWrites === 0 && Math.abs(ctx.matrix(sled).e - 240) <= EXACT_EPSILON, {
    message: 'Once a tween is over, it stops updating',
    hint: 'Ask for another frame only `if (progress < 1)`.',
    actual: `${lateWrites} update(s) in the next 10 frames, sled at ${ctx.matrix(sled).e.toFixed(0)}px`,
    expected: 'no updates, sled at 240px',
  });
  const completions = classWrites.count();
  ctx.expect(completions === 1, {
    message: '`onComplete` runs exactly once',
    hint: 'Call it in the same place where the loop ends, and nowhere else.',
    actual: `the class was set ${completions} time(s)`,
    expected: 1,
  });
  for (const writes of [classWrites, ...styleWrites]) writes.stop();
}
