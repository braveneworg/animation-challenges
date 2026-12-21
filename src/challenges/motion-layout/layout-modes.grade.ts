import type { GradeContext } from '@/sandbox/grade-context';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const NARROW_PX = 160;
const WIDE_PX = 260;
const SHIFT_PX = 80;
/** A change is 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 26;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;
const SNAP_EPSILON = 0.01;

const CARDS = [
  { selector: '.mode-position', name: 'The first card', slides: true, grows: false, mode: 'layout="position"' },
  { selector: '.mode-size', name: 'The second card', slides: false, grows: true, mode: 'layout="size"' },
  { selector: '.mode-true', name: 'The third card', slides: true, grows: true, mode: 'layout' },
] as const;

/** Grades `motion-layout/layout-modes` from the top edge and the width of every card in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const toggle = ctx.query('.toggle');
  if (toggle === null) throw new Error('the grader needs the `.toggle` button — keep the className');
  const cards = CARDS.map((card) => {
    const el = ctx.query(card.selector);
    if (el === null) throw new Error(`the grader needs the \`${card.selector}\` card — keep the className`);
    return { ...card, el, top: el.getBoundingClientRect().top };
  });
  await frames.play(1);

  const change = async (when: string, progressOf: (openness: number) => number): Promise<void> => {
    const samples = cards.map(() => ({ slide: [] as number[], growth: [] as number[] }));
    await ctx.click(toggle);
    await frames.play(SAMPLE_FRAMES, () => {
      for (const [index, { el, top }] of cards.entries()) {
        const rect = el.getBoundingClientRect();
        samples[index]?.slide.push(progressOf((rect.top - top) / SHIFT_PX));
        samples[index]?.growth.push(progressOf((rect.width - NARROW_PX) / (WIDE_PX - NARROW_PX)));
      }
    });
    for (const [index, { name, slides, grows, mode }] of cards.entries()) {
      const { slide = [], growth = [] } = samples[index] ?? {};
      for (const { what, isAnimated, progress } of [
        { what: 'position', isAnimated: slides, progress: slide },
        { what: 'width', isAnimated: grows, progress: growth },
      ]) {
        const run = linearRun(progress);
        const isSnapped = progress.every((value) => Math.abs(value - 1) <= SNAP_EPSILON);
        const isRunning =
          run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS;
        ctx.expect(isAnimated ? isRunning : isSnapped, {
          message: isAnimated
            ? `${name} ${when}: its ${what} changes over 0.3 seconds, at an even pace`
            : `${name} ${when}: its ${what} changes at once`,
          hint: `This card needs \`${mode}\`, and \`transition={MOVE}\`.`,
          actual: isSnapped ? 'a jump' : run === null ? 'an uneven change' : `${run.durationMs.toFixed(0)}ms`,
          expected: isAnimated ? '300ms' : 'the new value from the first frame on',
        });
      }
    }
  };
  await change('on the way there', (openness) => openness);
  await change('on the way back', (openness) => 1 - openness);
}
