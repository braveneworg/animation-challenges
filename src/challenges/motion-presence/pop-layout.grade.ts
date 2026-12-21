import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { linearRun } from '@/sandbox/linear-run';
import { syncedFrames } from '@/sandbox/synced-frames';

/** Both animations take 18 frames, 0.3 seconds. */
const SAMPLE_FRAMES = 28;
const START_EPSILON_MS = 34;
const DURATION_EPSILON_MS = 8;

/** Grades `motion-presence/pop-layout` from the place of every row in every frame, while Beta leaves. */
export async function grade(ctx: GradeContext): Promise<void> {
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const [alpha, beta, gamma, delta] = ctx.queryAll('.todo');
  const button = beta?.querySelector('.remove') ?? null;
  if (!alpha || !beta || !gamma || !delta || button === null) {
    throw new Error('the grader needs four `.todo` rows with a `.remove` button each — keep the class names');
  }
  await frames.play(2);
  const [alphaBefore, betaBefore, gammaBefore, deltaBefore] = [alpha, beta, gamma, delta].map((el) =>
    el.getBoundingClientRect(),
  );
  if (!alphaBefore || !betaBefore || !gammaBefore || !deltaBefore) return;
  const step = gammaBefore.top - betaBefore.top;

  const fade: number[] = [];
  const gammaWay: number[] = [];
  const deltaWay: number[] = [];
  let betaDrift = 0;
  let alphaDrift = 0;
  let sidewaysDrift = 0;
  await ctx.click(button);
  await frames.play(SAMPLE_FRAMES, () => {
    if (beta.isConnected) {
      fade.push(1 - pxNumber(ctx.computed(beta, 'opacity')));
      const { top, left, width, height } = beta.getBoundingClientRect();
      const changes = [
        top - betaBefore.top,
        left - betaBefore.left,
        width - betaBefore.width,
        height - betaBefore.height,
      ];
      betaDrift = Math.max(betaDrift, ...changes.map(Math.abs));
    } else {
      fade.push(1);
    }
    alphaDrift = Math.max(alphaDrift, Math.abs(alpha.getBoundingClientRect().top - alphaBefore.top));
    sidewaysDrift = Math.max(sidewaysDrift, Math.abs(gamma.getBoundingClientRect().left - gammaBefore.left));
    gammaWay.push((gammaBefore.top - gamma.getBoundingClientRect().top) / step);
    deltaWay.push((deltaBefore.top - delta.getBoundingClientRect().top) / step);
  });

  for (const { what, run, hint } of [
    {
      what: 'Beta fades out',
      run: linearRun(fade),
      hint: 'Leave `exit` and `transition` as they are in the starter.',
    },
    ...[gammaWay, deltaWay].map((way, index) => ({
      what: `While Beta fades, ${index === 0 ? 'Gamma' : 'Delta'} slides up into the space`,
      run: linearRun(way),
      hint: 'It takes both: `mode="popLayout"` on `<AnimatePresence>`, and `layout` on every row.',
    })),
  ]) {
    ctx.expect(
      run !== null && Math.abs(run.durationMs - 300) <= DURATION_EPSILON_MS && run.startMs <= START_EPSILON_MS,
      {
        message: `${what} over 0.3 seconds, at an even pace, from the start`,
        hint,
        actual:
          run === null
            ? 'a jump, no change, or an uneven pace'
            : `${run.durationMs.toFixed(0)}ms, from ${run.startMs.toFixed(0)}ms on`,
        expected: '300ms, from 0ms on',
      },
    );
  }
  ctx.expect(betaDrift <= 1, {
    message: 'Beta fades out where it was, at its old size',
    hint: 'Let Beta animate only its opacity, and leave the stylesheet as it is.',
    actual: `off by up to ${betaDrift.toFixed(1)}px`,
    expected: '0px',
  });
  ctx.expect(alphaDrift <= 0.5 && sidewaysDrift <= 0.5, {
    message: 'Alpha does not move, and nothing moves sideways',
    hint: 'Let `layout` work out what has to move.',
  });
  ctx.expect(!beta.isConnected && ctx.queryAll('.todo').length === 3, {
    message: 'After that, Beta is removed from the page, and three rows are left',
    hint: 'Let `AnimatePresence` remove the row when its exit is over.',
    actual: `${ctx.queryAll('.todo').length} rows`,
    expected: '3 rows',
  });
}
