import { countAttributeWrites } from '@/sandbox/attribute-writes';
import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';

const EXACT_EPSILON = 0.01;
const FRAME_MS = 1000 / 60;

const sledAt = (ms: number): number => 240 * (1 - (1 - Math.min(ms / 500, 1)) ** 3);
const shadeAt = (ms: number): number => 1 - 0.75 * Math.min(ms / 320, 1);

/**
 * Grades `raf-tweening/mini-tween` at 100, 250 and 300ms, just short of the sled's end at 483ms, and
 * at 533ms, when both tweens are over. A `tween` that takes its start time from its first frame runs
 * one frame behind one that takes it from the call, so the checks on the way accept both.
 *
 * The shade's 320ms fall between two frames, so an unclamped tween visibly misses its end value. Two
 * tweens with different numbers run at once, so a `tween` with the sled's values written into it does
 * not pass.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const sled = ctx.query('.sled');
  const shade = ctx.query('.shade');
  if (sled === null || shade === null) {
    throw new Error('the grader needs the `.sled` and `.shade` elements from the starter — keep both class names');
  }
  const classWrites = countAttributeWrites(sled, 'class');

  const expectOnCurve = (frame: number): void => {
    const [earlier, now] = [(frame - 1) * FRAME_MS, frame * FRAME_MS];
    const x = ctx.matrix(sled).e;
    ctx.expect(x >= sledAt(earlier) - EXACT_EPSILON && x <= sledAt(now) + EXACT_EPSILON, {
      message: `After ${now.toFixed(0)}ms the sled is at ${sledAt(now).toFixed(0)}px`,
      hint: 'Pass progress through `ease` before using it: `from + (to - from) * ease(progress)`.',
      actual: `${x.toFixed(1)}px`,
      expected: `${sledAt(now).toFixed(1)}px`,
    });
    const opacity = pxNumber(ctx.computed(shade, 'opacity'));
    ctx.expect(opacity <= shadeAt(earlier) + EXACT_EPSILON && opacity >= shadeAt(now) - EXACT_EPSILON, {
      message: `After ${now.toFixed(0)}ms the shade has faded to ${shadeAt(now).toFixed(2)}`,
      hint: 'Work out every value from `from`, `to`, `duration` and `ease`. Do not write one tween’s numbers into the function.',
      actual: opacity.toFixed(2),
      expected: shadeAt(now).toFixed(2),
    });
  };
  await ctx.time.stepFrames(6);
  expectOnCurve(6);
  await ctx.time.stepFrames(9);
  expectOnCurve(15);
  await ctx.time.stepFrames(3);
  expectOnCurve(18);
  await ctx.time.stepFrames(11);
  ctx.expect(!sled.classList.contains('done'), {
    message: 'After 483ms, one frame before the end, `onComplete` has not run yet',
    hint: 'Call it only when progress has reached 1.',
    actual: 'the sled already has the class `done`',
    expected: 'no class `done` yet',
  });

  await ctx.time.stepFrames(3);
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
