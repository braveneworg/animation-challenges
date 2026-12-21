import type { MountPayload, SandboxEnvironment } from '@/runner/protocol';
import { runWithTimeout } from '@/runner/run-with-timeout';
import type { GradeRunReport } from '@/runner/types';
import { AssertionLog } from '@/sandbox/assertion-log';
import { buildGradeContext } from '@/sandbox/grade-context';
import { loadGrader } from '@/sandbox/grader-registry';
import type { MountedStage } from '@/sandbox/mounted-stage';

export interface GradeMountedDeps {
  win: Window & typeof globalThis;
  doc: Document;
  stage: HTMLElement;
  mounted: MountedStage;
  environment: () => SandboxEnvironment;
  setEnvironment: (environment: SandboxEnvironment) => void;
  /** A grader can mount the submission again, for example with reduced motion. */
  onRemounted: (payload: MountPayload) => void;
  nativeSetTimeout: Window['setTimeout'];
  nativePerformanceNow: () => number;
}

interface GradeRequest {
  challengeId: string;
  timeoutMs: number;
}

/** Runs the grader of `challengeId` against the mounted `payload`, for at most `timeoutMs`. */
export async function gradeMounted(
  deps: GradeMountedDeps,
  payload: MountPayload,
  { challengeId, timeoutMs }: GradeRequest,
): Promise<GradeRunReport> {
  const { win, doc, stage, mounted, environment, setEnvironment, onRemounted } = deps;
  const { nativeSetTimeout, nativePerformanceNow } = deps;
  const startedAt = nativePerformanceNow();
  const log = new AssertionLog();
  const ctx = buildGradeContext({
    win,
    doc,
    stage,
    // Read per call: setReducedMotion remounts, which installs a fresh controller.
    time: () => {
      const current = mounted.installedTime();
      if (current === null) throw new Error('no time controller — the frame is between mounts');
      return current.controller;
    },
    nativeNextFrame: () => {
      const current = mounted.installedTime();
      if (current === null) throw new Error('no time controller — the frame is between mounts');
      return current.nativeNextFrame();
    },
    moduleExports: () => mounted.moduleExports(),
    sources: payload.sources,
    log,
    environment,
    remount: async (nextEnvironment) => {
      setEnvironment(nextEnvironment);
      await mounted.mount(payload);
      onRemounted(payload);
    },
  });
  const grader = await loadGrader(challengeId);
  const outcome =
    grader === null
      ? {
          threw: {
            message: `no grader is registered for "${challengeId}" — expected src/challenges/${challengeId}.grade.ts`,
            stack: null,
          },
          timedOut: false,
        }
      : await runWithTimeout(grader(ctx), timeoutMs, nativeSetTimeout);
  const assertions = log.records;
  return {
    challengeId,
    passed:
      assertions.length > 0 && assertions.every((record) => record.ok) && outcome.threw === null && !outcome.timedOut,
    assertions,
    threw: outcome.threw,
    timedOut: outcome.timedOut,
    durationMs: nativePerformanceNow() - startedAt,
  };
}
