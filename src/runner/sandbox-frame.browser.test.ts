import { afterEach, expect, test } from 'vitest';

import { SandboxFrame } from '@/runner/sandbox-frame';
import { frameDocument, payloadFor, waitForNextMounted } from '@/test/sandbox-frame-fixture';

let frame: SandboxFrame | null = null;

afterEach(() => {
  frame?.destroy();
  frame = null;
});

const DOM_FIXTURE = {
  'index.html': '<div class="fx-card">card</div>',
  'styles.css': '.fx-card { width: 100px; }',
  'index.ts': [
    "import { tag } from './helper';",
    "import { version } from 'react';",
    "console.log('fixture-log', tag, version.slice(0, 2));",
    "const card = document.querySelector('.fx-card');",
    "if (card) card.setAttribute('data-tagged', tag);",
    '',
  ].join('\n'),
  'helper.ts': "export const tag = 'ok';\n",
};

test('mounts a dom submission: html injected, css applied, entry ran through the blob graph and import map', async () => {
  frame = await SandboxFrame.create();
  const consoleTexts: string[] = [];
  frame.onMessage((message) => {
    if (message.type === 'console') consoleTexts.push(message.text);
  });
  await frame.mount(payloadFor(DOM_FIXTURE, 'dom'));
  const doc = frameDocument();
  // A plain null check, not `instanceof HTMLElement`: `card` belongs to the iframe's own realm,
  // whose `HTMLElement` constructor is distinct from this top-level test window's (spec §6.7's
  // same-origin access does not merge globals) — `instanceof` against the wrong realm's
  // constructor is always false even for a genuine element, per the precedent already set by
  // `sandbox-entry.browser.test.ts`, which null-checks rather than `instanceof`-checks.
  const card = doc.querySelector('.fx-card');
  if (card === null) throw new Error('fixture card missing');
  expect(card.getAttribute('data-tagged')).toBe('ok');
  expect(getComputedStyle(card).width).toBe('100px');
  expect(consoleTexts.some((text) => text.includes('fixture-log ok 19'))).toBe(true);
});

test('mounts a react submission through App.tsx', async () => {
  frame = await SandboxFrame.create();
  await frame.mount(
    payloadFor(
      {
        'App.tsx': 'export default function App() {\n  return <p className="from-react">rendered</p>;\n}\n',
      },
      'react',
    ),
  );
  const doc = frameDocument();
  expect(doc.querySelector('#stage .from-react')?.textContent).toBe('rendered');
});

test('a throwing entry rejects the mount with the error message', async () => {
  frame = await SandboxFrame.create();
  await expect(frame.mount(payloadFor({ 'index.ts': "throw new Error('mount boom');\n" }, 'module'))).rejects.toThrow(
    /mount boom/,
  );
});

test('replay remounts the last payload', async () => {
  const current = await SandboxFrame.create();
  frame = current;
  const consoleTexts: string[] = [];
  const mountedCount = { value: 0 };
  current.onMessage((message) => {
    if (message.type === 'console') consoleTexts.push(message.text);
    if (message.type === 'mounted') mountedCount.value += 1;
  });
  await current.mount(payloadFor(DOM_FIXTURE, 'dom'));
  const remounted = waitForNextMounted(current);
  current.replay();
  await remounted;
  expect(mountedCount.value).toBe(2);
  expect(consoleTexts.filter((text) => text.includes('fixture-log')).length).toBe(2);
});

test('setEnvironment resizes the frame and forces reduced motion before mount', async () => {
  frame = await SandboxFrame.create({
    environment: { forcedReducedMotion: true, clock: 'virtual', viewport: { width: 512, height: 384 } },
  });
  const consoleTexts: string[] = [];
  frame.onMessage((message) => {
    if (message.type === 'console') consoleTexts.push(message.text);
  });
  await frame.mount(
    payloadFor(
      { 'index.ts': "console.log('rm', window.matchMedia('(prefers-reduced-motion: reduce)').matches);\n" },
      'module',
    ),
  );
  const iframe = Array.from(document.querySelectorAll('iframe')).at(-1);
  expect(iframe?.style.width).toBe('512px');
  expect(consoleTexts.some((text) => text.includes('rm true'))).toBe(true);
});

test('a frame that never handshakes is torn down, retried once, then rejected', async () => {
  await expect(SandboxFrame.create({ sandboxUrl: '/no-such-sandbox.html', readyTimeoutMs: 700 })).rejects.toThrow(
    /ready/,
  );
  expect(document.querySelectorAll('iframe').length).toBe(0);
}, 15_000);
