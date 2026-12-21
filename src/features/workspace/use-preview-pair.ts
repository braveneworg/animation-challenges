import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Challenge } from '@/challenges/types';
import { previewEnvironment } from '@/features/workspace/preview-environment';
import { usePreviewFrame, type PreviewFrameApi } from '@/features/workspace/use-preview-frame';
import type { Prepare } from '@/features/workspace/use-transpiler';
import { toMountPayload, type MountPayload } from '@/runner/protocol';
import { useSettingsStore } from '@/stores';

export interface PreviewPairApi {
  yours: PreviewFrameApi;
  target: PreviewFrameApi;
  mountYours: (payload: MountPayload) => void;
  clearYoursConsole: () => void;
  /** The target costs a second frame, so it starts only when somebody asks for it. */
  enableTarget: () => void;
  recreatePreviews: () => void;
}

interface PreviewPairOptions {
  challenge: Challenge;
  prepare: Prepare;
  isDesktop: boolean;
}

/** The learner's preview, and next to it the target: the reference solution, executed. */
export function usePreviewPair({ challenge, prepare, isDesktop }: PreviewPairOptions): PreviewPairApi {
  const reducedMotionPreview = useSettingsStore((state) => state.settings.reducedMotionPreview);
  const environment = useMemo(() => previewEnvironment(reducedMotionPreview), [reducedMotionPreview]);
  const yours = usePreviewFrame({ environment, enabled: true });
  const [targetEnabled, setTargetEnabled] = useState(false);
  const target = usePreviewFrame({ environment, enabled: targetEnabled });
  // The hook returns a fresh object every render; effects and callbacks must depend on the STABLE
  // pieces (the useCallback-wrapped functions and primitive status), never on the whole object —
  // depending on `target` itself would re-fire the mount effect every render.
  //
  // PreviewFrameApi's mount/recreate/clearConsole members are method-shorthand (Task 9's shipped
  // contract, not ours to edit), so destructuring them — `const { mount } = yours` — trips
  // oxlint's type-aware `typescript/unbound-method`. Latest-ref wrappers call through the api
  // object (`ref.current.mount(...)`), which keeps the unbound-method rule happy (a real method
  // call, not a bare reference) while still giving mountYours/recreateYours a stable identity for
  // dependency arrays, exactly like the destructured originals would have had.
  const yoursRef = useRef(yours);
  yoursRef.current = yours;
  const targetRef = useRef(target);
  targetRef.current = target;
  const mountYours = useCallback((payload: MountPayload): void => yoursRef.current.mount(payload), []);
  const recreateYours = useCallback((): void => yoursRef.current.recreate(), []);
  const clearYoursConsole = useCallback((): void => yoursRef.current.clearConsole(), []);
  const mountTarget = useCallback((payload: MountPayload): void => targetRef.current.mount(payload), []);
  const recreateTarget = useCallback((): void => targetRef.current.recreate(), []);
  const targetStatus = target.status;
  const targetEnabledRef = useRef(targetEnabled);
  targetEnabledRef.current = targetEnabled;

  // Crossing the desktop/mobile breakpoint swaps the entire pane tree (the `isDesktop` branch in
  // `WorkspaceLayout`): React unmounts the old output container divs and mounts new ones, destroying
  // the iframes attached to them out from under usePreviewFrame, whose mount effect only re-runs
  // on [enabled, environment, generation] — container identity isn't one of its signals, so
  // `status` keeps reading 'ready' against a frame that is no longer attached to anything. Bumping
  // the hook's own recreate generation on every isDesktop flip (skipping the first mount) re-runs
  // that effect against the freshly mounted container and re-mounts the last payload automatically
  // (the hook's existing remembered-payload behavior) — the same recovery a manual "Recreate
  // preview" click performs.
  const isDesktopMountedRef = useRef(false);
  useEffect(() => {
    if (!isDesktopMountedRef.current) {
      isDesktopMountedRef.current = true;
      return;
    }
    recreateYours();
    if (targetEnabledRef.current) recreateTarget();
  }, [isDesktop, recreateTarget, recreateYours]);

  // Target preview mounts lazily, on first request, from the reference solution (spec §4:
  // "the target preview is the reference solution, executed").
  useEffect(() => {
    if (!targetEnabled || targetStatus !== 'ready') return;
    void prepare(challenge.solution, challenge.runtime)
      .then((result) => {
        // promise/always-return: an explicit return keeps this callback returning a value on
        // every path, matching the pattern already used in use-preview-frame.ts and use-submit.ts.
        if (result.ok) mountTarget(toMountPayload(challenge, result.submission));
        return undefined;
      })
      .catch((error: unknown) => console.error('target preview failed', error));
  }, [challenge, mountTarget, prepare, targetEnabled, targetStatus]);

  const enableTarget = useCallback((): void => setTargetEnabled(true), []);

  const recreatePreviews = useCallback((): void => {
    recreateYours();
    if (targetEnabled) recreateTarget();
  }, [recreateTarget, recreateYours, targetEnabled]);

  return { yours, target, mountYours, clearYoursConsole, enableTarget, recreatePreviews };
}
