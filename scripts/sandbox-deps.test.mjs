import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import vitestConfig from '../vitest.config.ts';

const sandboxHtml = readFileSync(new URL('../sandbox.html', import.meta.url), 'utf8');

/** The bare specifiers user code may import, as declared by the sandbox import map. */
function importMapSpecifiers(html) {
  const match = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(match, 'sandbox.html has no import map');
  return Object.keys(JSON.parse(match[1]).imports);
}

void test('Vitest pre-bundles every import-map specifier and the Tailwind JIT', () => {
  const included = vitestConfig.optimizeDeps?.include ?? [];
  const loadedLazily = [...importMapSpecifiers(sandboxHtml), '@tailwindcss/browser'];

  const missing = loadedLazily.filter((specifier) => !included.includes(specifier));

  assert.deepEqual(missing, []);
});
