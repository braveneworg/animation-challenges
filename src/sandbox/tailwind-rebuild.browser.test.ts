import { afterEach, expect, test } from 'vitest';

import { SandboxFrame } from '@/runner/sandbox-frame';
import { SIMULATED_HOVER_CLASS } from '@/sandbox/environment';
import { frameDocument, payloadFor } from '@/test/sandbox-frame-fixture';

let frame: SandboxFrame | null = null;

afterEach(() => {
  frame?.destroy();
  frame = null;
});

test('forced reduced motion and simulated hover survive a Tailwind rebuild after the mount', async () => {
  const current = await SandboxFrame.create({
    environment: { forcedReducedMotion: true, clock: 'virtual', viewport: { width: 800, height: 600 } },
  });
  frame = current;
  const files = {
    'index.html': `<div id="box" class="motion-reduce:opacity-0 hover:pt-3 ${SIMULATED_HOVER_CLASS}"></div>`,
  };
  await current.mount({ ...payloadFor(files, 'dom'), wantsTailwind: true });
  const box = frameDocument().querySelector('#box');
  if (box === null) throw new Error('fixture missing');
  expect(getComputedStyle(box)).toMatchObject({ opacity: '0', paddingTop: '12px' });

  box.classList.add('mt-[123px]'); // new to Tailwind, so it writes its stylesheet again
  await expect.poll(() => getComputedStyle(box).marginTop).toBe('123px');

  expect(getComputedStyle(box)).toMatchObject({ opacity: '0', paddingTop: '12px' });
}, 20_000);

test('hover is simulated for a style element whose text changes after the mount', async () => {
  frame = await SandboxFrame.create();
  await frame.mount(payloadFor({ 'styles.css': '.box { color: red }' }, 'dom'));
  const doc = frameDocument();
  const style = doc.querySelector('style[data-sandbox-style]');
  const text = style?.firstChild;
  if (!text) throw new Error('fixture missing');
  text.nodeValue = '.box:hover { color: blue }';
  await expect
    .poll(() => Array.from(doc.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText)))
    .toContain(`.box:is(:hover, .${SIMULATED_HOVER_CLASS}) { color: blue; }`);
});
