import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { useProgressRepository } from '@/app/repository-provider';
import type { Challenge } from '@/challenges/types';
import { recordClear } from '@/data/operations';
import { invalidateChallengeData } from '@/data/queries';
import { EditorPane } from '@/features/workspace/EditorPane';
import { OutputPane, type OutputTab, type PreviewView } from '@/features/workspace/OutputPane';
import { PromptPane } from '@/features/workspace/PromptPane';
import { useDraftFiles } from '@/features/workspace/use-draft-files';
import { usePreviewPair } from '@/features/workspace/use-preview-pair';
import { useSubmit } from '@/features/workspace/use-submit';
import { useTranspiler } from '@/features/workspace/use-transpiler';
import { WorkspaceLayout } from '@/features/workspace/WorkspaceLayout';
import { useMediaQuery } from '@/lib/use-media-query';
import { toMountPayload } from '@/runner/protocol';
import type { TranspileDiagnostic } from '@/runner/types';
import { useWorkspaceStore } from '@/stores';

export function WorkspacePage({ challenge }: { challenge: Challenge }): React.JSX.Element {
  return <WorkspaceScreen key={challenge.id} challenge={challenge} />;
}

function WorkspaceScreen({ challenge }: { challenge: Challenge }): React.JSX.Element {
  const repo = useProgressRepository();
  const queryClient = useQueryClient();
  const isDesktop = useMediaQuery('(min-width: 48rem)');
  const setDraftFile = useWorkspaceStore((state) => state.setDraftFile);
  const resetChallengeState = useWorkspaceStore((state) => state.resetChallengeState);
  const lastRunResult = useWorkspaceStore((state) => state.lastRunResult);
  const setLastRunResult = useWorkspaceStore((state) => state.setLastRunResult);

  // lastRunResult is store-global (Plan 04), but the Results panel it feeds is per-challenge.
  // WorkspaceScreen remounts on challenge change (`key={challenge.id}` below), so this mount
  // effect clears any outcome left behind by a previously viewed challenge — otherwise the
  // Zustand value survives SPA navigation and gets displayed as if it belonged to this challenge.
  useEffect(() => {
    setLastRunResult(null);
  }, [challenge.id, setLastRunResult]);

  const { files, activePath, getFiles, changeFile, selectFile, flush, restoreStarter } = useDraftFiles(challenge);
  const prepare = useTranspiler();
  const { yours, target, mountYours, clearYoursConsole, enableTarget, recreatePreviews } = usePreviewPair({
    challenge,
    prepare,
    isDesktop,
  });

  const [activeOutputTab, setActiveOutputTab] = useState<OutputTab>('preview');
  const [previewView, setPreviewView] = useState<PreviewView>('yours');
  const [runDiagnostics, setRunDiagnostics] = useState<readonly TranspileDiagnostic[]>([]);

  const submitApi = useSubmit({ challenge, getFiles, prepare });

  const handleRun = useCallback((): void => {
    flush();
    void prepare(getFiles(), challenge.runtime)
      .then((result) => {
        // promise/always-return: every path returns explicitly, matching the pattern already used
        // in use-preview-frame.ts and use-submit.ts (a behavior-neutral restructure of the brief's
        // literal early-return guard).
        if (!result.ok) {
          setRunDiagnostics(result.diagnostics);
          return undefined;
        }
        setRunDiagnostics([]);
        mountYours(toMountPayload(challenge, result.submission));
        setActiveOutputTab('preview');
        return undefined;
      })
      .catch((error: unknown) => console.error('run failed', error));
  }, [challenge, flush, getFiles, mountYours, prepare]);

  const handleSubmit = useCallback((): void => {
    flush();
    if (challenge.gradeMode === 'rubric') {
      // Rubric-only: nothing to grade — mount the preview and open the self-check.
      handleRun();
      enableTarget();
      setActiveOutputTab('results');
      return;
    }
    submitApi.submit();
    setActiveOutputTab('results');
  }, [challenge.gradeMode, enableTarget, flush, handleRun, submitApi]);

  const handleReset = useCallback((): void => {
    restoreStarter();
    for (const [path, contents] of Object.entries(challenge.starter)) {
      setDraftFile(challenge.id, path, contents);
    }
  }, [challenge, restoreStarter, setDraftFile]);

  const { discard } = submitApi;
  const handleClear = useCallback((): void => {
    restoreStarter();
    discard();
    setRunDiagnostics([]);
    resetChallengeState(challenge.id);
    setLastRunResult(null);
    void recordClear(repo, challenge.id)
      .then(() => invalidateChallengeData(queryClient, challenge.id))
      .catch((error: unknown) => console.error('failed to record clear', error));
  }, [challenge.id, discard, queryClient, repo, resetChallengeState, restoreStarter, setLastRunResult]);

  const handlePreviewViewChange = useCallback(
    (view: PreviewView): void => {
      setPreviewView(view);
      if (view !== 'yours') enableTarget();
    },
    [enableTarget],
  );

  const diagnostics = submitApi.diagnostics.length > 0 ? submitApi.diagnostics : runDiagnostics;

  const promptPane = <PromptPane challenge={challenge} />;
  const editorPane = (
    <EditorPane
      challenge={challenge}
      files={files}
      activePath={activePath}
      onSelectFile={selectFile}
      onFileChange={changeFile}
      diagnostics={diagnostics}
      running={submitApi.running}
      onRun={handleRun}
      onSubmit={handleSubmit}
      onReset={handleReset}
      onClear={handleClear}
      submitLabel={challenge.gradeMode === 'rubric' ? 'Self-assess' : 'Submit'}
    />
  );
  const outputPane = (
    <OutputPane
      activeTab={activeOutputTab}
      onTabChange={setActiveOutputTab}
      previewView={previewView}
      onPreviewViewChange={handlePreviewViewChange}
      yoursContainerRef={yours.containerRef}
      targetContainerRef={target.containerRef}
      yoursStatus={yours.status}
      targetStatus={target.status}
      onRecreatePreviews={recreatePreviews}
      consoleLines={yours.consoleLines}
      onClearConsole={clearYoursConsole}
      results={{
        challenge,
        report: submitApi.report,
        summary: lastRunResult,
        awaitingRubric: submitApi.awaitingRubric,
        onConfirmRubric: submitApi.confirmRubric,
        onRecordRubricFail: submitApi.recordRubricFail,
      }}
    />
  );

  return (
    <section aria-label={`Workspace: ${challenge.title}`} className="h-full min-h-0">
      <WorkspaceLayout isDesktop={isDesktop} brief={promptPane} editor={editorPane} output={outputPane} />
      {/* jsx-a11y/prefer-tag-over-role: <output> carries an implicit "status" role, so the
          explicit role attribute this brief originally wrote on a <p> is replaced by the native
          element rather than disabled — same announcement text, same aria-live behavior. */}
      <output aria-live="polite" className="sr-only">
        {submitApi.announcement}
      </output>
    </section>
  );
}
