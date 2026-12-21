import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber, withoutComments } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const SHIFT_PX = 20;
/** A change is 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 28;
/** Three frames: React renders first, and motion starts on the first frame after that. */
const START_EPSILON_MS = 51;
const DURATION_EPSILON_MS = 8;
const ROW_HINT =
  "Give each row `variants={{ hidden: { opacity: 0, x: -20 }, shown: { opacity: 1, x: 0 } }}`, with `duration: 0.3, ease: 'linear'` in both.";

/** Grades `motion-react-basics/variant-tree` by showing and hiding the panel, frame by frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const flip = ctx.query('.flip');
  const rows = ctx.queryAll('.row').map((el) => ({ el, slide: [] as number[], fade: [] as number[] }));
  if (flip === null || rows.length !== 3) {
    throw new Error('the grader needs `.flip` and the three `.row` elements — keep the class names');
  }
  let usesCss = false;
  const slideOf = (el: Element): number => 1 + ctx.matrix(el).e / SHIFT_PX;
  const fadeOf = (el: Element): number => pxNumber(ctx.computed(el, 'opacity'));

  await frames.play(1);
  ctx.expect(
    rows.every(({ el }) => Math.abs(slideOf(el)) <= 0.01 && fadeOf(el) <= 0.01),
    {
      message: 'While hidden, every row is transparent and 20px to the left',
      hint: ROW_HINT,
      actual: rows.map(({ el }) => `${ctx.matrix(el).e.toFixed(0)}px at opacity ${fadeOf(el).toFixed(1)}`).join(', '),
      expected: '-20px at opacity 0 for each',
    },
  );

  const expectChange = async (when: string, progressOf: (shown: number) => number): Promise<void> => {
    for (const row of rows) {
      row.slide = [];
      row.fade = [];
    }
    await ctx.click(flip);
    await frames.play(SAMPLE_FRAMES, () => {
      for (const { el, slide, fade } of rows) {
        usesCss ||= ctx.animations(el).some((animation) => animation instanceof CSSTransition);
        slide.push(progressOf(slideOf(el)));
        fade.push(progressOf(fadeOf(el)));
      }
    });
    for (const { what, runs } of [
      { what: 'moves', runs: rows.map(({ slide }) => linearRun(slide)) },
      { what: 'fades', runs: rows.map(({ fade }) => linearRun(fade)) },
    ]) {
      ctx.expect(
        runs.every(
          (run) =>
            run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
        ),
        {
          message: `${when}, every row ${what} at an even pace over 300ms, all at the same time`,
          hint: ROW_HINT,
          actual: runs
            .map((run) =>
              run === null ? 'no even change' : `${run.durationMs.toFixed(0)}ms from ${run.startMs.toFixed(0)}ms on`,
            )
            .join(', '),
          expected: '300ms from the press on',
        },
      );
    }
  };
  await expectChange('When the panel is shown', (shown) => shown);
  await expectChange('When it is hidden again', (shown) => 1 - shown);

  ctx.expect(!usesCss, {
    message: 'The rows are moved by motion, not by a CSS transition',
    hint: 'Turn each `li` into a `motion.li` with `variants={rowVariants}`.',
  });
  const animateProps = withoutComments(ctx.source('App.tsx')).match(/\banimate\s*=/g)?.length ?? 0;
  ctx.expect(animateProps === 1, {
    message: 'Only the panel has an `animate` prop',
    hint: 'Remove `animate` and `initial` from the rows. The name of the variant reaches them through the panel.',
    actual: `${animateProps} \`animate\` prop(s)`,
    expected: 1,
  });
}
