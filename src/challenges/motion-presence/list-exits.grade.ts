import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const SLIDE_PX = 40;
/** A row takes 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 28;
const FRAMES_BETWEEN_REMOVALS = 6;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

interface Track {
  el: Element;
  fade: number[];
  slide: number[];
}

/** Grades `motion-presence/list-exits`: one row leaves, one is added, and then two leave shortly after each other. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const add = ctx.query('.add');
  if (add === null) throw new Error('the grader needs the `.add` button — keep the className');
  const labels = (): string[] => ctx.queryAll('.todo .label').map((el) => el.textContent.trim());
  const rowOf = (label: string): Element => {
    const row = ctx.queryAll('.todo').find((el) => el.querySelector('.label')?.textContent.trim() === label);
    if (row === undefined) throw new Error(`the grader needs a \`.todo\` row with the \`.label\` "${label}"`);
    return row;
  };
  const remove = async (label: string): Promise<void> => {
    const button = rowOf(label).querySelector('.remove');
    if (button === null) throw new Error('the grader needs a `.remove` button in every row — keep the className');
    await ctx.click(button);
  };
  const track = (label: string): Track => ({ el: rowOf(label), fade: [], slide: [] });
  /** Presence runs from 0 (gone) to 1 (there). A row that was removed from the page counts as gone. */
  const sample = async (count: number, tracks: readonly Track[]): Promise<void> => {
    await frames.play(count, () => {
      for (const { el, fade, slide } of tracks) {
        fade.push(el.isConnected ? pxNumber(ctx.computed(el, 'opacity')) : 0);
        slide.push(el.isConnected ? 1 + ctx.matrix(el).e / SLIDE_PX : 0);
      }
    });
  };
  const EXIT =
    'Wrap the rows in `<AnimatePresence>`, and give each `exit={{ opacity: 0, x: -40 }}` and `key={todo.id}`.';
  const expectMove = (what: string, samples: readonly number[], toPresence: 0 | 1, hint: string): void => {
    const run = linearRun(samples.map((presence) => (toPresence === 1 ? presence : 1 - presence)));
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `${what} over 0.3 seconds, at an even pace`,
        hint,
        actual: run === null ? 'a jump, no change, or an uneven pace' : `${run.durationMs.toFixed(0)}ms`,
        expected: '300ms',
      },
    );
  };
  const expectRows = (when: string, expected: readonly string[], hint: string): void => {
    ctx.expect(labels().join(', ') === expected.join(', '), {
      message: `${when}, the list shows ${expected.join(', ')}`,
      hint,
      actual: labels().join(', '),
      expected: expected.join(', '),
    });
  };

  await frames.play(SAMPLE_FRAMES);
  const beta = track('Beta');
  const others = [track('Alpha'), track('Gamma')];
  await remove('Beta');
  await sample(1, [beta, ...others]);
  expectRows('Right after Remove is pressed on Beta', ['Alpha', 'Beta', 'Gamma'], EXIT);
  await sample(SAMPLE_FRAMES, [beta, ...others]);
  expectMove('Beta fades out', beta.fade, 0, EXIT);
  expectMove('Beta slides 40px to the left', beta.slide, 0, EXIT);
  ctx.expect(
    others.every(({ fade, slide }) => [...fade, ...slide].every((presence) => Math.abs(presence - 1) <= 0.01)),
    {
      message: 'Meanwhile Alpha and Gamma stay visible and do not slide',
      hint: 'Use `key={todo.id}`. With the index as the key, motion mistakes one row for another.',
    },
  );
  expectRows('After the exit', ['Alpha', 'Gamma'], 'Let `AnimatePresence` remove the row when its exit is over.');

  await ctx.click(add);
  const added = track('Task 4');
  await sample(SAMPLE_FRAMES, [added]);
  const ENTRANCE = 'Leave `initial`, `animate` and `transition` as they are in the starter.';
  expectMove('An added row fades in', added.fade, 1, ENTRANCE);
  expectMove('An added row slides in', added.slide, 1, ENTRANCE);

  const alpha = track('Alpha');
  const gamma = track('Gamma');
  await remove('Alpha');
  await sample(FRAMES_BETWEEN_REMOVALS, [alpha]);
  await remove('Gamma');
  await sample(SAMPLE_FRAMES, [alpha, gamma]);
  expectMove('Alpha fades out, although Gamma is removed meanwhile,', alpha.fade, 0, EXIT);
  expectMove('Gamma, removed 0.1 seconds later, fades out', gamma.fade, 0, EXIT);
  expectRows('After both exits', ['Task 4'], 'Let `AnimatePresence` remove the rows when their exits are over.');
}
