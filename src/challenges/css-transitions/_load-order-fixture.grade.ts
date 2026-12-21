import type { GradeContext } from '@/sandbox/grade-context';

const wasStageEmptyOnLoad = document.querySelector('.t-box') === null;

/**
 * TEST FIXTURE, not a challenge grader (see `_timeout-fixture.grade.ts`). Records whether this
 * module was loaded before the submission it grades was mounted.
 */
export function grade(ctx: GradeContext): void {
  ctx.expect(wasStageEmptyOnLoad, { message: 'the grader loaded before the submission mounted', hint: 'fixture' });
}
