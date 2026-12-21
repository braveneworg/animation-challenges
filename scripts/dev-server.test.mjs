import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import viteConfig from '../vite.config.ts';
import vitestConfig from '../vitest.config.ts';

const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// Sibling challenge apps default to 5173 and 3001, and all of them can run at once.
void test('the app always serves on its own port, and fails instead of moving when it is taken', () => {
  assert.equal(viteConfig.server?.port, 5174);
  assert.equal(viteConfig.server?.strictPort, true);
});

void test('pnpm preview may still move to a free port', () => {
  assert.equal(viteConfig.preview?.strictPort, false);
});

void test('test runs may still move to a free port, so that several can run at once', () => {
  assert.equal(vitestConfig.server?.strictPort, false);
});

void test('pnpm dev is configured to run the app and the progress server, and to stop both if either exits', () => {
  assert.match(scripts.dev, /^concurrently .*--kill-others\b/);
  assert.match(scripts.dev, /"vite"/);
  assert.match(scripts.dev, /"pnpm server"/);
});
