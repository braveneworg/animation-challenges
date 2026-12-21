import { linkModuleGraph } from '@/runner/module-graph';
import type { MountPayload, SandboxEnvironment } from '@/runner/protocol';
import {
  applyForcedMediaToStyles,
  enableSimulatedHover,
  onStylesChanged,
  patchMatchMedia,
} from '@/sandbox/environment';
import { loadGrader } from '@/sandbox/grader-registry';
import { librariesOf, loadLibraries } from '@/sandbox/libraries';
import type { installLoopGuard } from '@/sandbox/loop-guard-runtime';
import { toExportsRecord } from '@/sandbox/module-exports';
import { mountReactComponent, type MountedRoot } from '@/sandbox/react-mount';
import { loadTailwind, waitForTailwind } from '@/sandbox/tailwind-loader';
import { installTimeController, type InstalledTimeController } from '@/sandbox/time-controller';
import type { TrackedTimers } from '@/sandbox/tracked-timers';

export interface MountedStageDeps {
  win: Window & typeof globalThis;
  doc: Document;
  stage: HTMLElement;
  loopGuard: ReturnType<typeof installLoopGuard>;
  timers: TrackedTimers;
  /** Read per use: it can change between two mounts, and while one is running. */
  environment: () => SandboxEnvironment;
  /** A React submission threw while rendering, possibly long after `mount` resolved. */
  onRenderError: (error: unknown) => void;
}

/** The submission on the stage, with everything that has to be undone before the next one. */
export interface MountedStage {
  /** Resolves when the submission is at rest. Rejects if it cannot be linked or throws. */
  mount(payload: MountPayload): Promise<void>;
  /** Takes the submission away and forgets it. */
  clear(): void;
  lastPayload(): MountPayload | null;
  /** Null between mounts. */
  installedTime(): InstalledTimeController | null;
  moduleExports(): Readonly<Record<string, unknown>>;
}

export function createMountedStage(deps: MountedStageDeps): MountedStage {
  const { win, doc, stage, loopGuard, timers, environment, onRenderError } = deps;
  let lastMount: MountPayload | null = null;
  let installedTime: InstalledTimeController | null = null;
  let restoreMatchMedia: (() => void) | null = null;
  let stopWatchingStyles: (() => void) | null = null;
  let blobUrls: string[] = [];
  let reactRoot: MountedRoot | null = null;
  let moduleExports: Readonly<Record<string, unknown>> = {};

  const resetStage = (): void => {
    reactRoot?.unmount();
    reactRoot = null;
    stage.replaceChildren();
    for (const styleEl of Array.from(doc.querySelectorAll('style[data-sandbox-style]'))) styleEl.remove();
    for (const url of blobUrls) URL.revokeObjectURL(url);
    blobUrls = [];
    moduleExports = {};
    // Cancel every real timer the PREVIOUS payload left running, so it can never fire (and throw,
    // or otherwise touch state) against whatever payload is mounted next. Safe against the live
    // TimeController's own pacing: that controller's `nativeSetTimeout`-based macrotask helper is
    // captured fresh on each `installTimeController` call inside `mount()`, which always runs
    // AFTER this `resetStage()` — so there is nothing of the upcoming mount's to clear yet, and the
    // PRIOR mount's pacing is already abandoned (nothing still awaits it) by the time we get here.
    timers.clearAll();
    loopGuard.reset();
    restoreMatchMedia?.();
    restoreMatchMedia = null;
    stopWatchingStyles?.();
    stopWatchingStyles = null;
    installedTime?.uninstall();
    installedTime = null;
  };

  const injectStyles = (payload: MountPayload): void => {
    for (const file of payload.cssFiles) {
      const styleEl = doc.createElement('style');
      if (payload.wantsTailwind) styleEl.setAttribute('type', 'text/tailwindcss');
      styleEl.setAttribute('data-sandbox-style', '');
      styleEl.textContent = file.source;
      doc.head.append(styleEl);
    }
  };

  // Both callees are idempotent, so this may re-run after a Tailwind recompile regenerates the
  // JIT's output sheet (which wipes earlier CSSOM edits to it).
  const applyEnvironmentToStyles = (): void => {
    const { forcedReducedMotion } = environment();
    if (forcedReducedMotion !== null) applyForcedMediaToStyles(doc, forcedReducedMotion);
    enableSimulatedHover(doc);
  };

  const mount = async (payload: MountPayload): Promise<void> => {
    resetStage();
    lastMount = payload;
    // A grading frame loads its grader first. Animations start as soon as the submission mounts, and a
    // grader that is still downloading would begin reading them late. (`loadGrader` is cached.)
    if (environment().clock === 'virtual') await loadGrader(payload.challengeId);
    // Libraries load before the clock is installed: they outlive this mount, and the clock does not.
    await loadLibraries(win, librariesOf(payload.modules), (specifier) => import(/* @vite-ignore */ specifier));
    // Fake clock installed BEFORE user code executes (spec §6.1).
    const { clock, forcedReducedMotion } = environment();
    const time = installTimeController(win, clock);
    installedTime = time;
    if (forcedReducedMotion !== null) restoreMatchMedia = patchMatchMedia(win, forcedReducedMotion);
    stopWatchingStyles?.(); // two mounts can overlap while a library loads
    stopWatchingStyles = onStylesChanged(doc, applyEnvironmentToStyles);
    if (payload.wantsTailwind) await loadTailwind(doc);
    injectStyles(payload);
    // Only the dom runtime mounts an html fragment; react owns the stage via createRoot (which
    // expects an empty container), and module renders nothing.
    if (payload.runtime === 'dom' && payload.htmlFile !== null) stage.innerHTML = payload.htmlFile.source;
    // The compile wait runs AFTER injection so the pass it proves covers THIS payload's classes;
    // the media flip and hover rewrite run after that so they see the JIT-generated rules
    // (motion-safe:/motion-reduce:/hover: variants), not only the hand-written ones.
    if (payload.wantsTailwind) await waitForTailwind(doc, time.nativeNextFrame);
    applyEnvironmentToStyles();
    if (payload.entryPath !== null) {
      const linked = linkModuleGraph(
        { modules: payload.modules, entryPath: payload.entryPath, cssPaths: payload.cssFiles.map((file) => file.path) },
        (code) => {
          const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
          blobUrls.push(url);
          return url;
        },
      );
      if (!linked.ok) throw new Error(linked.reason);
      const namespace: unknown = await import(/* @vite-ignore */ linked.entryUrl);
      if (payload.runtime === 'module') {
        moduleExports = toExportsRecord(namespace);
      } else if (payload.runtime === 'react') {
        const componentExport =
          typeof namespace === 'object' && namespace !== null && 'default' in namespace ? namespace.default : undefined;
        reactRoot = mountReactComponent(stage, componentExport, onRenderError);
      }
    }
    if (payload.entryPath !== null) {
      if (payload.wantsTailwind) {
        // The entry module (a React render, DOM-building script) may add classes the earlier pass
        // never saw; the recompile regenerates the JIT output sheet, so wait for it before
        // re-applying the style rewrites below.
        await waitForTailwind(doc, time.nativeNextFrame);
      }
      // Unconditional on runtime, not just Tailwind: the entry module may also inject its OWN
      // <style> element at runtime (a non-Tailwind challenge building its markup/CSS in script),
      // which the initial pre-entry rewrite above never saw. Both callees are idempotent, so
      // re-running here is always safe even when Tailwind never recompiled.
      applyEnvironmentToStyles();
    }
    // Two native frames so initial styles commit and transitions triggered by mount settle into rest.
    await time.nativeNextFrame();
    await time.nativeNextFrame();
  };

  return {
    mount,
    clear(): void {
      resetStage();
      lastMount = null;
    },
    lastPayload: () => lastMount,
    installedTime: () => installedTime,
    moduleExports: () => moduleExports,
  };
}
