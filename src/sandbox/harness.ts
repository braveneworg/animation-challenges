import {
  DEFAULT_ENVIRONMENT,
  parseHostMessage,
  PROTOCOL_VERSION,
  type FrameMessage,
  type HostMessage,
  type MountPayload,
  type SandboxEnvironment,
} from '@/runner/protocol';
import { safeString } from '@/runner/safe-string';
import { gradeMounted } from '@/sandbox/grade-mounted';
import { installLoopGuard } from '@/sandbox/loop-guard-runtime';
import { createMountedStage } from '@/sandbox/mounted-stage';
import { trackSkippedTransitions } from '@/sandbox/skipped-transitions';
import { trackTimers } from '@/sandbox/tracked-timers';

type ErrorScope = Extract<FrameMessage, { type: 'error' }>['scope'];

function stackOf(error: unknown): string | null {
  return error instanceof Error && typeof error.stack === 'string' ? error.stack : null;
}

/** The frame side of spec §6.3. Boots once per document (main.ts calls it); state resets per mount. */
export function startHarness(win: Window & typeof globalThis): void {
  const doc = win.document;
  const stage = doc.getElementById('stage');
  if (!(stage instanceof HTMLElement)) throw new Error('sandbox.html must contain <div id="stage">');

  const post = (message: FrameMessage): void => {
    win.parent.postMessage(message, win.origin);
  };

  const postError = (scope: ErrorScope, message: string, stack: string | null = null): void => {
    post({ v: PROTOCOL_VERSION, type: 'error', scope, message, stack });
  };

  // Natives captured before any clock install; the virtual clock patches rAF and now(), never
  // timers. `nativeSetTimeout` is the grade watchdog's timer (a virtual clock must never be able to
  // starve it) and `nativePerformanceNow` timestamps a report's `durationMs`.
  const nativeSetTimeout = win.setTimeout.bind(win);
  const nativePerformanceNow = win.performance.now.bind(win.performance);

  const loopGuard = installLoopGuard(win);
  const timers = trackTimers(win);
  const isSkippedTransition = trackSkippedTransitions(win);

  let environment: SandboxEnvironment = DEFAULT_ENVIRONMENT;
  // Guards the timer-sweep hazard (spec §6.7): TimeController's `stepFrames`/`settle` pacing runs
  // its macrotasks through the tracked timers above, so `resetStage()` (in `mounted-stage.ts`)
  // clearing every tracked timer id would cancel a LIVE grade's pending pacing timer out from under
  // it. The host protocol drives mount -> grade sequentially and never sends `mount`/`reset`/`replay` while a
  // grade is outstanding, so this should never trip; it exists as a defensive backstop in case a
  // future host bug (or a malformed/duplicated message) violates that invariant. `handle` never
  // serializes message processing (each arrival is dispatched via `void handle(message)`), so
  // without this flag such a message would run concurrently with `grade` instead of queuing.
  //
  // Set synchronously at the top of the 'grade' case, before `grade`'s first internal `await` —
  // combined with cross-window `postMessage` delivering same-source messages in FIFO order, this
  // guarantees that if a 'grade' message is sent before a 'mount'/'reset'/'replay'/'grade' message,
  // the flag is already `true` by the time the frame processes the later one, however long the
  // first grade's own async work takes. Every guarded branch below posts a loud protocol-scoped
  // error instead of a silent drop, so an illegal call fails fast on the host side rather than
  // hanging to a timeout (mount/replay) or vanishing without a trace (reset/a second grade).
  let gradeInFlight = false;

  // Console forwarding (spec §6.3): original behaviour intact, every level mirrored to the host.
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    const original = win.console[level].bind(win.console);
    win.console[level] = (...args: unknown[]): void => {
      original(...args);
      post({ v: PROTOCOL_VERSION, type: 'console', level, text: args.map(safeString).join(' ') });
    };
  }

  const mounted = createMountedStage({
    win,
    doc,
    stage,
    loopGuard,
    timers,
    environment: () => environment,
    onRenderError: (error) => postError('mount', safeString(error), stackOf(error)),
  });
  const postMounted = ({ challengeId }: MountPayload): void => {
    post({ v: PROTOCOL_VERSION, type: 'mounted', challengeId });
  };
  const mount = async (payload: MountPayload): Promise<void> => {
    await mounted.mount(payload);
    postMounted(payload);
  };

  const replay = async (): Promise<void> => {
    const payload = mounted.lastPayload();
    if (payload !== null) await mount(payload);
  };

  const grade = async (challengeId: string, timeoutMs: number): Promise<void> => {
    const payload = mounted.lastPayload();
    if (mounted.installedTime() === null || payload === null) {
      postError('grade', 'grade requested before mount');
      return;
    }
    const report = await gradeMounted(
      {
        win,
        doc,
        stage,
        mounted,
        environment: () => environment,
        setEnvironment: (next) => {
          environment = next;
        },
        onRemounted: postMounted,
        nativeSetTimeout,
        nativePerformanceNow,
      },
      payload,
      { challengeId, timeoutMs },
    );
    post({ v: PROTOCOL_VERSION, type: 'graded', report });
  };

  const handle = async (message: HostMessage): Promise<void> => {
    try {
      switch (message.type) {
        case 'setEnvironment':
          environment = message.environment;
          break;
        case 'mount':
          // See `gradeInFlight`'s declaration: the protocol never sends `mount` during a live
          // grade, but ignoring it here (rather than sweeping the grade's pacing timers via
          // `resetStage()`) turns a protocol violation into a loud host-side mount timeout instead
          // of a corrupted, hanging grade. Posting a `scope: 'mount'` error (rather than dropping
          // it silently) makes `SandboxFrame.mount()`'s existing scope-filtered listener reject
          // immediately instead of hanging to its own 15s timeout.
          if (gradeInFlight) {
            postError('mount', 'grade in progress; mount ignored');
            break;
          }
          await mount(message.mount);
          break;
        case 'grade':
          // Reentrancy guard: a SECOND 'grade' message arriving while one is already outstanding is
          // also a host-side protocol violation (this frame's protocol drives one grade at a time).
          // Rejecting it via `scope: 'protocol'` — never `scope: 'grade'` — matters: `SandboxFrame`'s
          // `grade()` listener settles on ANY `scope: 'grade'` error regardless of `challengeId`, so
          // that scope would incorrectly settle the FIRST (still-running) grade's pending promise
          // instead of surfacing the second call's rejection. `scope: 'protocol'` reaches no such
          // listener, so it cannot corrupt the in-flight run; it exists purely as host-side
          // visibility for a call pattern that should never happen.
          if (gradeInFlight) {
            postError('protocol', 'a grade is already in progress; concurrent grade request ignored');
            break;
          }
          gradeInFlight = true;
          try {
            await grade(message.challengeId, message.timeoutMs);
          } finally {
            gradeInFlight = false;
          }
          break;
        case 'reset':
          // Same guard as 'mount' above — `resetStage()` is exactly the timer sweep the comment on
          // `gradeInFlight` warns about. `reset()` is fire-and-forget on the host (no correlated
          // promise to settle), so `scope: 'protocol'` — the same scope already used for an
          // unrecognised message below — just gives the host a feedback path if it is listening.
          if (gradeInFlight) {
            postError('protocol', 'grade in progress; reset ignored');
            break;
          }
          mounted.clear();
          break;
        case 'replay':
          // Same guard — `replay` re-enters `mount()`, which itself starts with `resetStage()`.
          // Also fire-and-forget on the host, so `scope: 'protocol'` for the same reason as 'reset'.
          if (gradeInFlight) {
            postError('protocol', 'grade in progress; replay ignored');
            break;
          }
          await replay();
          break;
      }
    } catch (error) {
      postError(message.type === 'grade' ? 'grade' : 'mount', safeString(error), stackOf(error));
    }
  };

  win.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== win.parent) return;
    const message = parseHostMessage(event.data);
    if (message === null) {
      postError('protocol', 'unrecognised host message');
      return;
    }
    void handle(message);
  });

  win.addEventListener('error', (event: ErrorEvent) => {
    postError('mount', event.message);
  });
  win.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    if (!isSkippedTransition(event.reason)) postError('mount', safeString(event.reason));
  });

  post({ v: PROTOCOL_VERSION, type: 'ready' });
}
