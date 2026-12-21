import type { RuntimeKind } from '@/challenges/types';
import { prepareSubmission } from '@/runner/pipeline';
import type { MountPayload } from '@/runner/protocol';
import type { SandboxFrame } from '@/runner/sandbox-frame';

export function payloadFor(files: Readonly<Record<string, string>>, runtime: RuntimeKind): MountPayload {
  const prepared = prepareSubmission(files, runtime);
  if (!prepared.ok) throw new Error(prepared.diagnostics.map((d) => d.message).join('; '));
  const { submission } = prepared;
  return {
    challengeId: 'test/fixture',
    runtime,
    wantsTailwind: false,
    modules: submission.modules,
    cssFiles: submission.cssFiles,
    htmlFile: submission.htmlFile,
    entryPath: submission.entryPath,
    sources: submission.sources,
  };
}

export function frameDocument(): Document {
  // The frame is same-origin by design (spec §6.7), so tests may reach inside it. SandboxFrame owns
  // exactly one iframe per instance and afterEach destroys it, so the last iframe is the live one.
  const iframe = Array.from(document.querySelectorAll('iframe')).at(-1);
  const doc = iframe?.contentDocument;
  if (!doc) throw new Error('sandbox frame document unreachable');
  return doc;
}

export function waitForNextMounted(target: SandboxFrame): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('replay never remounted')), 10_000);
    const unsubscribe = target.onMessage((message) => {
      if (message.type === 'mounted') {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      }
    });
  });
}
