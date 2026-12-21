import { useCallback, useEffect, useRef } from 'react';

import type { ChallengeFiles, RuntimeKind } from '@/challenges/types';
import { TranspilerClient } from '@/runner/transpiler-client';
import type { PrepareResult } from '@/runner/types';

export type Prepare = (files: ChallengeFiles, runtime: RuntimeKind) => Promise<PrepareResult>;

/** Starts the transpiler on first use, and disposes of it with the component. */
export function useTranspiler(): Prepare {
  // One transpiler session per workspace (Plan 02: "keep one per session for Run/preview").
  const transpilerRef = useRef<TranspilerClient | null>(null);
  const prepare = useCallback((toPrepare: ChallengeFiles, runtime: RuntimeKind): Promise<PrepareResult> => {
    transpilerRef.current ??= new TranspilerClient();
    return transpilerRef.current.prepare(toPrepare, runtime);
  }, []);
  useEffect(
    () => (): void => {
      transpilerRef.current?.dispose();
      transpilerRef.current = null;
    },
    [],
  );

  return prepare;
}
