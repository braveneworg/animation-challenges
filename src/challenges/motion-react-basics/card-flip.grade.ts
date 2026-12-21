import type { GradeContext } from '@/sandbox/grade-context';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** A turn is 36 frames, 0.6 seconds. */
const SAMPLE_FRAMES = 46;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;
/** An even turn is 5 degrees per frame. */
const LARGEST_STEP = 11;

/** Grades `motion-react-basics/card-flip` from the angle of the card in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const scene = ctx.query('.scene');
  const card = ctx.query('.card');
  if (scene === null || card === null) {
    throw new Error('the grader needs the `.scene` button and the `.card` — keep the class names');
  }
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  let isUpright = true;
  let usesCss = false;
  /** The angle in degrees: 0 is the front, 180 the back, and more than that is a turn the other way round. */
  const angle = (): number => {
    const { m11, m13, m22 } = ctx.matrix(card);
    isUpright &&= Math.abs(m22 - 1) <= 0.001;
    const degrees = ((Math.atan2(-m13, m11) * 180) / Math.PI + 360) % 360;
    return degrees > 359.9 ? 0 : degrees;
  };
  const sample = async (count: number): Promise<readonly number[]> => {
    const angles: number[] = [];
    await frames.play(count, () => {
      angles.push(angle());
      usesCss ||= ctx.animations(card).some((animation) => animation instanceof CSSTransition);
    });
    return angles;
  };
  const KEEP = 'Let `animate={{ rotateY: isFlipped ? 180 : 0 }}` do all of the turning.';

  const atLoad = await sample(10);
  ctx.expect(
    atLoad.every((value) => value <= 0.5),
    { message: 'When the page loads, the front is up and nothing moves', hint: 'Add `initial={false}` to the card.' },
  );
  const turn = async (when: string, from: number, to: number): Promise<void> => {
    await ctx.click(scene);
    const angles = await sample(SAMPLE_FRAMES);
    const run = linearRun(angles.map((value) => (value - from) / (to - from)));
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 600) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `${when} turns the card from ${from} to ${to} degrees over 0.6 seconds, at an even pace`,
        hint: "Use a `motion.span` with `animate={{ rotateY: isFlipped ? 180 : 0 }}` and `transition={{ duration: 0.6, ease: 'linear' }}`.",
        actual: run === null ? 'a jump, no turn, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
        expected: '600ms',
      },
    );
  };
  await turn('The first click', 0, 180);
  await turn('The second click', 180, 0);

  await ctx.click(scene);
  const there = await sample(16);
  await ctx.click(scene);
  const back = await sample(SAMPLE_FRAMES);
  const angles = [...there, ...back];
  const largest = Math.max(...angles.slice(1).map((value, index) => Math.abs(value - (angles[index] ?? value))));
  ctx.expect(largest <= LARGEST_STEP && (back.at(-1) ?? Number.NaN) <= 0.5 && Math.max(...there) >= 45, {
    message: 'A click in the middle of a turn makes the card go back from where it is',
    hint: KEEP,
    actual: `a step of ${largest.toFixed(0)} degrees in a frame, and ${(back.at(-1) ?? Number.NaN).toFixed(0)} degrees at the end`,
    expected: 'about 5 degrees per frame, and 0 at the end',
  });
  ctx.expect(isUpright, {
    message: 'The card turns around its vertical axis only',
    hint: 'Animate `rotateY`, not `rotate`.',
  });

  ctx.expect(!usesCss, {
    message: 'Motion does the turning, not a CSS transition',
    hint: 'Turn the card into a `motion.span`, and remove any CSS `transition` from it.',
  });

  const faces = ctx.queryAll('.face');
  ctx.expect(
    ctx.computed(card, 'transform-style') === 'preserve-3d' &&
      faces.length === 2 &&
      faces.every((face) => ctx.computed(face, 'backface-visibility') === 'hidden'),
    { message: 'The faces still hide their reverse side, in 3D', hint: 'Leave the stylesheet as it is.' },
  );
}
