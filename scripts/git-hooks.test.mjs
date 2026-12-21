import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import lintStagedConfig from '../lint-staged.config.mjs';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const { scripts } = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
const GIT = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
const SHA = 'a'.repeat(40);
const NO_SHA = '0'.repeat(40);

/** git exports GIT_* to hooks, and `pnpm verify` runs inside one: inherited, they would aim these tests at the real repo. */
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

/**
 * A throwaway repository on `branch`, with stub commands that record their arguments and exit with
 * the given status. PATH holds only the stubs and git, so a command left out is absent.
 */
function withRepo({ branch, stubs }, run) {
  const dir = mkdtempSync(join(tmpdir(), 'git-hooks-'));
  const bin = join(dir, 'bin');
  const log = join(dir, 'calls.log');
  mkdirSync(bin);
  for (const [name, status] of Object.entries(stubs)) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "${name} $*" >> "${log}"\nexit ${status}\n`);
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nexec "${GIT}" "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  const env = { ...CLEAN_ENV, PATH: bin };
  try {
    execFileSync(GIT, ['init', '--quiet', `--initial-branch=${branch}`], { cwd: dir, env });
    run((hook, { args = [], input = '' } = {}) => {
      const result = spawnSync('/bin/sh', ['-e', join(REPO_ROOT, '.husky', hook), ...args], {
        cwd: dir,
        env,
        input,
        encoding: 'utf8',
      });
      const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
      return { status: result.status, stderr: result.stderr, calls };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PASSING = { pnpm: 0, gitleaks: 0 };
const pushLine = ({ local = SHA, remoteBranch }) => `refs/heads/x ${local} refs/heads/${remoteBranch} ${NO_SHA}\n`;

void test('pre-commit refuses a commit on main before running any check', () => {
  withRepo({ branch: 'main', stubs: PASSING }, (runHook) => {
    const { status, stderr, calls } = runHook('pre-commit');
    assert.equal(status, 1);
    assert.match(stderr, /main/);
    assert.deepEqual(calls, []);
  });
});

void test('pre-commit scans for secrets, then checks staged files, on a feature branch', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const { status, calls } = runHook('pre-commit');
    assert.equal(status, 0);
    assert.deepEqual(calls, ['gitleaks protect --staged --redact --no-banner', 'pnpm exec lint-staged']);
  });
});

void test('pre-commit stops when the secret scan finds something', () => {
  withRepo({ branch: 'feat/x', stubs: { pnpm: 0, gitleaks: 1 } }, (runHook) => {
    const { status, calls } = runHook('pre-commit');
    assert.notEqual(status, 0);
    assert.equal(calls.length, 1);
  });
});

void test('pre-commit warns and still checks staged files when gitleaks is not installed', () => {
  withRepo({ branch: 'feat/x', stubs: { pnpm: 0 } }, (runHook) => {
    const { status, stderr, calls } = runHook('pre-commit');
    assert.equal(status, 0);
    assert.match(stderr, /gitleaks/);
    assert.deepEqual(calls, ['pnpm exec lint-staged']);
  });
});

void test('pre-commit fails when a staged-file check fails', () => {
  withRepo({ branch: 'feat/x', stubs: { pnpm: 1, gitleaks: 0 } }, (runHook) => {
    const { status, calls } = runHook('pre-commit');
    assert.notEqual(status, 0);
    assert.equal(calls.length, 2);
  });
});

void test('pre-push refuses to update main from any local branch, without running the gate', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const { status, stderr, calls } = runHook('pre-push', { input: pushLine({ remoteBranch: 'main' }) });
    assert.equal(status, 1);
    assert.match(stderr, /main/);
    assert.deepEqual(calls, []);
  });
});

void test('pre-push refuses to delete main', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const { status, stderr } = runHook('pre-push', { input: pushLine({ local: NO_SHA, remoteBranch: 'main' }) });
    assert.equal(status, 1);
    assert.match(stderr, /main/);
  });
});

void test('pre-push refuses main when it is not the first ref pushed', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const input = pushLine({ remoteBranch: 'feat/x' }) + pushLine({ remoteBranch: 'main' });
    const { status, calls } = runHook('pre-push', { input });
    assert.equal(status, 1);
    assert.deepEqual(calls, []);
  });
});

void test('pre-push runs the full gate for a feature branch', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const { status, calls } = runHook('pre-push', { input: pushLine({ remoteBranch: 'feat/main' }) });
    assert.equal(status, 0);
    assert.deepEqual(calls, ['pnpm verify']);
  });
});

void test('pre-push fails when the gate fails', () => {
  withRepo({ branch: 'feat/x', stubs: { pnpm: 1 } }, (runHook) => {
    const { status, calls } = runHook('pre-push', { input: pushLine({ remoteBranch: 'feat/x' }) });
    assert.notEqual(status, 0);
    assert.deepEqual(calls, ['pnpm verify']);
  });
});

void test('pre-push skips the gate when the push only deletes a feature branch', () => {
  withRepo({ branch: 'feat/x', stubs: PASSING }, (runHook) => {
    const { status, calls } = runHook('pre-push', { input: pushLine({ local: NO_SHA, remoteBranch: 'feat/x' }) });
    assert.equal(status, 0);
    assert.deepEqual(calls, []);
  });
});

/** Runs the real commit-msg hook, and so the real commitlint config, over `message`. */
function lintMessage(message) {
  const dir = mkdtempSync(join(tmpdir(), 'commit-msg-'));
  const file = join(dir, 'COMMIT_EDITMSG');
  writeFileSync(file, message);
  try {
    return spawnSync('sh', ['-e', '.husky/commit-msg', file], { cwd: REPO_ROOT, env: CLEAN_ENV, encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

void test('commit-msg accepts a plain Conventional Commit longer than 50 characters', () => {
  const result = lintMessage('feat(challenges): tailwind utilities and custom v4 animation batch\n');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

void test('commit-msg rejects a message with no type', () => {
  const result = lintMessage('add some challenges\n');
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /type-empty/);
});

void test('commit-msg accepts a subject that starts with a proper name', () => {
  const result = lintMessage('feat(workspace): CodeMirror 6 editor with diagnostics\n');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

void test('commit-msg accepts symbols and scoped colons that are not gitmoji', () => {
  const result = lintMessage('docs: note the token ↔ utility pairing for Motion™ at 12:30:00\n');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const gitmoji of ['✨', '♻️', '⚡', ':sparkles:', ':white_check_mark:']) {
  void test(`commit-msg rejects the gitmoji ${gitmoji}`, () => {
    const result = lintMessage(`feat: ${gitmoji} add some challenges\n`);
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /header-no-emoji/);
  });
}

void test('staged TypeScript is type-checked as a project, linted, and formatted', () => {
  const [typecheck, ...perFile] = lintStagedConfig['*.{ts,tsx}'];
  // A string here would have the staged file names appended, and tsc would then ignore tsconfig.json.
  assert.equal(typeof typecheck, 'function');
  assert.equal(typecheck(['a.ts']), 'pnpm typecheck');
  assert.deepEqual(perFile, ['oxlint --type-aware', 'prettier --write']);
});

void test('staged scripts are linted and formatted, and other text files formatted', () => {
  assert.deepEqual(lintStagedConfig['*.{js,mjs}'], ['oxlint --type-aware', 'prettier --write']);
  assert.equal(lintStagedConfig['*.{css,html,json,md}'], 'prettier --write');
});

void test('the pre-push gate covers every check, and installing dependencies installs the hooks', () => {
  assert.deepEqual(scripts.verify.split(' && '), [
    'pnpm typecheck',
    'pnpm lint',
    'pnpm lint:no-disable',
    'pnpm format:check',
    'pnpm test',
    'pnpm test:catalog',
    'pnpm test:scripts',
  ]);
  assert.equal(scripts.prepare, 'husky');
});
