import { expect, test } from 'vitest';

import { challenge as reducedMotionHook } from '@/challenges/accessibility/reduced-motion-hook';
import { challenge as reducedMotionJs } from '@/challenges/accessibility/reduced-motion-js';
import type { Challenge } from '@/challenges/types';
import { runGrade } from '@/runner/run-grade';
import type { GradeRunReport } from '@/runner/types';

// Both graders mount the submission twice, first without and then with reduced motion. Each test is
// a correct answer that passes only if nothing leaks from one mount into the next.
async function gradeEdited(
  challenge: Challenge,
  file: string,
  edits: readonly (readonly [string, string])[],
): Promise<GradeRunReport> {
  const source = edits.reduce((text, [before, after]) => {
    if (!text.includes(before)) throw new Error(`the solution no longer contains: ${before}`);
    return text.replace(before, after);
  }, challenge.solution[file] ?? '');
  return runGrade({ challenge, files: { ...challenge.solution, [file]: source } });
}
const failures = (report: GradeRunReport): readonly string[] =>
  report.assertions.filter(({ ok }) => !ok).map(({ message }) => message);
const LIVE_BALL = ['if (ball) ball.style', "document.querySelector<HTMLElement>('.ball')!.style"] as const;

test('a loop that awaits its frames does not run on into the next mount', async () => {
  const report = await gradeEdited(reducedMotionJs, 'index.ts', [
    LIVE_BALL,
    ['  requestAnimationFrame(bob);\n}', '}'],
    [
      '  requestAnimationFrame(bob);\n',
      '  void (async () => { for (;;) bob(await new Promise(requestAnimationFrame)); })();\n',
    ],
  ]);
  expect(failures(report)).toEqual([]);
  expect(report.passed).toBe(true);
}, 30_000);

test('a loop started from a timer does not run on into the next mount', async () => {
  const report = await gradeEdited(reducedMotionJs, 'index.ts', [
    LIVE_BALL,
    ['  requestAnimationFrame(bob);\n}', '  setTimeout(() => requestAnimationFrame(bob), 0);\n}'],
  ]);
  expect(failures(report)).toEqual([]);
  expect(report.passed).toBe(true);
}, 30_000);

test('motion still animates after a remount that interrupted an endless animation', async () => {
  const report = await gradeEdited(reducedMotionJs, 'index.ts', [
    ['const BOB_PX', "import { animate } from 'motion';\nconst BOB_PX"],
    [
      '  requestAnimationFrame(bob);\n  pulse();',
      '  if (ball) animate(ball, { y: [0, 12, 0] }, { duration: 0.6, repeat: Infinity });\n  pulse();',
    ],
  ]);
  expect(failures(report)).toEqual([]);
  expect(report.passed).toBe(true);
}, 30_000);

test("motion's own useReducedMotion follows the forced preference", async () => {
  const report = await runGrade({
    challenge: reducedMotionHook,
    files: {
      ...reducedMotionHook.solution,
      'use-prefers-reduced-motion.ts': "export { useReducedMotion as usePrefersReducedMotion } from 'motion/react';\n",
    },
  });
  expect(failures(report)).toEqual([]);
  expect(report.passed).toBe(true);
}, 30_000);
