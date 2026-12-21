import { afterEach, expect, test } from 'vitest';

import { SandboxFrame } from '@/runner/sandbox-frame';
import { payloadFor } from '@/test/sandbox-frame-fixture';

let frame: SandboxFrame | null = null;

afterEach(() => {
  frame?.destroy();
  frame = null;
});

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function firstError(current: SandboxFrame): { read: () => string | null } {
  let message: string | null = null;
  current.onMessage((received) => {
    if (received.type === 'error') message ??= received.message;
  });
  return { read: () => message };
}

const SKIPPED_TRANSITION = [
  'document.startViewTransition(() => undefined).ready.then(() => undefined);',
  'document.startViewTransition(() => undefined);', // skips the first one
].join('\n');

test('a skipped view transition is not reported as an error', async () => {
  frame = await SandboxFrame.create();
  const error = firstError(frame);
  await frame.mount(payloadFor({ 'index.ts': SKIPPED_TRANSITION }, 'module'));
  await wait(300);
  expect(error.read()).toBeNull();
});

test.each([
  {
    name: 'an error in the update function of a view transition',
    code: "document.startViewTransition(() => { throw new Error('update boom'); });",
    expected: /update boom/,
  },
  {
    name: 'a view transition name that is used twice',
    code: [
      "for (const name of ['a', 'b']) {",
      "  const el = document.createElement('p');",
      '  el.textContent = name;',
      "  el.style.viewTransitionName = 'twin';",
      '  document.body.append(el);',
      '}',
      'document.startViewTransition(() => undefined);',
    ].join('\n'),
    expected: /twin|duplicate|invalid state/i,
  },
  {
    name: 'an update function that was aborted itself',
    code: "document.startViewTransition(() => Promise.reject(new DOMException('fetch aborted', 'AbortError')));",
    expected: /fetch aborted/,
  },
  {
    name: 'a call without the document',
    code: 'const start = document.startViewTransition;\nstart(() => undefined);',
    expected: /illegal invocation/i,
  },
  {
    name: 'another aborted operation',
    code: "void Promise.reject(new DOMException('fetch aborted', 'AbortError'));",
    expected: /fetch aborted/,
  },
])('$name is still reported', async ({ code, expected }) => {
  frame = await SandboxFrame.create();
  const error = firstError(frame);
  await Promise.allSettled([frame.mount(payloadFor({ 'index.ts': code }, 'module'))]);
  await expect.poll(error.read).toMatch(expected);
});
