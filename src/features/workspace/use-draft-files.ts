import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Challenge } from '@/challenges/types';
import { DRAFT_SAVE_DEBOUNCE_MS, mergedDraftFiles } from '@/features/workspace/draft-files';
import { debounce } from '@/lib/debounce';
import { useWorkspaceStore } from '@/stores';

export interface DraftFilesApi {
  files: Record<string, string>;
  activePath: string;
  /** The freshest copy, also before React has rendered it. */
  getFiles: () => Record<string, string>;
  changeFile: (path: string, contents: string) => void;
  selectFile: (path: string) => void;
  /** Writes a waiting change to the store now. */
  flush: () => void;
  /** Drops a waiting change and shows the starter again. The store is left to the caller. */
  restoreStarter: () => void;
}

/** The files in the editor: what they are, which one is open, and saving them as drafts. */
export function useDraftFiles(challenge: Challenge): DraftFilesApi {
  const storedState = useWorkspaceStore((state) => state.byChallenge[challenge.id]);
  const setDraftFile = useWorkspaceStore((state) => state.setDraftFile);
  const setActiveFile = useWorkspaceStore((state) => state.setActiveFile);

  // Working files: starter ∪ persisted drafts. The ref is the always-fresh copy Run/Submit read;
  // the state drives rendering. Store persistence is debounced (§6.6 autosave backstop).
  const [files, setFiles] = useState<Record<string, string>>(() =>
    mergedDraftFiles(challenge.starter, storedState?.draftFiles),
  );
  const filesRef = useRef(files);
  const persistDraft = useMemo(
    () =>
      debounce((path: string, contents: string) => {
        setDraftFile(challenge.id, path, contents);
      }, DRAFT_SAVE_DEBOUNCE_MS),
    [challenge.id, setDraftFile],
  );
  useEffect(() => (): void => persistDraft.flush(), [persistDraft]);

  const filePaths = useMemo(() => Object.keys(challenge.starter), [challenge.starter]);
  const storedActive = storedState?.activeFilePath ?? null;
  const activePath = storedActive !== null && filePaths.includes(storedActive) ? storedActive : (filePaths[0] ?? '');

  const changeFile = useCallback(
    (path: string, contents: string): void => {
      filesRef.current = { ...filesRef.current, [path]: contents };
      setFiles(filesRef.current);
      persistDraft(path, contents);
    },
    [persistDraft],
  );

  const selectFile = useCallback(
    (path: string): void => {
      persistDraft.flush();
      setActiveFile(challenge.id, path);
    },
    [challenge.id, persistDraft, setActiveFile],
  );

  const getFiles = useCallback((): Record<string, string> => filesRef.current, []);
  const flush = useCallback((): void => persistDraft.flush(), [persistDraft]);
  const restoreStarter = useCallback((): void => {
    persistDraft.cancel();
    filesRef.current = { ...challenge.starter };
    setFiles(filesRef.current);
  }, [challenge.starter, persistDraft]);

  return { files, activePath, getFiles, changeFile, selectFile, flush, restoreStarter };
}
