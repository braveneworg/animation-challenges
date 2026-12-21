import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun, type LinearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

const FIRST = 'Pack your bags';
const SECOND = 'Catch the train';
/** Both halves together are 30 frames, half a second, plus the handover. */
const SAMPLE_FRAMES = 42;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;
/** motion tells React that the panel has gone, React renders the next one, and that starts on the next frame. */
const HANDOVER_MS = 68;

/** Grades `motion-presence/wait-crossfade` by counting the panels, and reading their opacity, in every frame. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const next = ctx.query('.next');
  if (next === null) throw new Error('the grader needs the `.next` button — keep the className');
  await frames.play(SAMPLE_FRAMES);

  const swap = async (when: string, oldText: string, newText: string): Promise<void> => {
    const opacities: Record<string, number[]> = { [oldText]: [], [newText]: [] };
    let mostPanels = 0;
    await ctx.click(next);
    await frames.play(SAMPLE_FRAMES, () => {
      const panels = ctx.queryAll('.panel');
      mostPanels = Math.max(mostPanels, panels.length);
      for (const [text, samples] of Object.entries(opacities)) {
        const panel = panels.find((el) => el.textContent.includes(text));
        samples.push(panel === undefined ? 0 : pxNumber(ctx.computed(panel, 'opacity')));
      }
    });
    const out = linearRun((opacities[oldText] ?? []).map((opacity) => 1 - opacity));
    const into = linearRun(opacities[newText] ?? []);
    const expectFade = (who: string, run: LinearRun | null): void => {
      ctx.expect(run !== null && Math.abs(run.durationMs - 250) <= DURATION_EPSILON_MS, {
        message: `${when}, the ${who} over 0.25 seconds, at an even pace`,
        hint: 'Leave the panel, its `key` and its transition as they are in the starter.',
        actual: run === null ? 'no even fade' : `${run.durationMs.toFixed(0)}ms`,
        expected: '250ms',
      });
    };
    expectFade('old panel fades out', out);
    ctx.expect((out?.startMs ?? Number.NaN) <= START_EPSILON_MS, {
      message: `${when}, the old panel starts to fade out at once`,
      hint: 'No delay is needed.',
    });
    ctx.expect(mostPanels === 1, {
      message: `${when}, there are never two panels on the page`,
      hint: 'Add `mode="wait"` to `<AnimatePresence>`.',
      actual: `${mostPanels} panels at the same time`,
      expected: '1 at a time',
    });
    expectFade('new panel fades in', into);
    const pause = (into?.startMs ?? Number.NaN) - (out?.startMs ?? Number.NaN) - (out?.durationMs ?? Number.NaN);
    ctx.expect(pause >= -DURATION_EPSILON_MS && pause <= HANDOVER_MS, {
      message: `${when}, the new panel starts right after the old one has gone`,
      hint: 'Let `mode="wait"` arrange the order, without a delay of your own.',
      actual: `${pause.toFixed(0)}ms later`,
      expected: `0 to ${HANDOVER_MS}ms later`,
    });
  };
  await swap('On the first press', FIRST, SECOND);
  await swap('On the second press', SECOND, FIRST);
}
