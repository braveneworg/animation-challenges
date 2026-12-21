import { afterEach, expect, test } from 'vitest';

import { SandboxFrame } from '@/runner/sandbox-frame';
import { frameDocument, payloadFor, waitForNextMounted } from '@/test/sandbox-frame-fixture';

let frame: SandboxFrame | null = null;

afterEach(() => {
  frame?.destroy();
  frame = null;
});

// --- Reviewer-flagged behaviours (not in the plan's literal six tests; added to pin them) ---

// Behaviour 1: every mount injects FRESH <style> elements from the submission's source text.
// `applyForcedMediaToStyles` flips a live CSSMediaRule's `mediaText` to 'all'/'not all', which
// erases the `prefers-reduced-motion` condition text it detects by — a rule already flipped once
// can never be flipped back. Only re-injecting the ORIGINAL source into a brand-new <style> gives
// the next mount's flip a rule that still carries the condition. This test forces reduced motion
// on, mounts (observing the "reduce" branch), then changes the environment to off and replays,
// requiring the "no-preference" branch to take effect — impossible without fresh styles per mount.
const REDUCED_MOTION_FIXTURE = {
  'index.html': '<div class="fx-motion">motion</div>',
  'styles.css': [
    '.fx-motion { color: rgb(255, 0, 0); }',
    '@media (prefers-reduced-motion: reduce) { .fx-motion { color: rgb(0, 0, 255); } }',
  ].join('\n'),
};

test('setEnvironment change + replay re-flips a reduced-motion media rule via fresh style injection', async () => {
  const current = await SandboxFrame.create({
    environment: { forcedReducedMotion: true, clock: 'virtual', viewport: { width: 800, height: 600 } },
  });
  frame = current;
  await current.mount(payloadFor(REDUCED_MOTION_FIXTURE, 'dom'));
  const doc = frameDocument();
  // Plain null checks, not `instanceof HTMLElement` — see the comment on the dom-submission test
  // in `sandbox-frame.browser.test.ts`: these elements belong to the iframe's own realm, not this window's.
  const before = doc.querySelector('.fx-motion');
  if (before === null) throw new Error('fixture missing before replay');
  expect(getComputedStyle(before).color).toBe('rgb(0, 0, 255)');

  current.setEnvironment({ forcedReducedMotion: false, clock: 'virtual', viewport: { width: 800, height: 600 } });
  const remounted = waitForNextMounted(current);
  current.replay();
  await remounted;
  const after = doc.querySelector('.fx-motion');
  if (after === null) throw new Error('fixture missing after replay');
  expect(getComputedStyle(after).color).toBe('rgb(255, 0, 0)');
});

// Behaviour 2a: a React component whose render throws must surface a visible `error` FrameMessage
// over the protocol and reject the mount — never a silent, blank `mounted` stage. The error
// boundary's `onError` fires synchronously during the mount, well before the harness's own
// `mounted` post two native frames later, so the host sees `error` first and rejects.
test('a react component that throws during render surfaces a protocol error, not a silent mount', async () => {
  frame = await SandboxFrame.create();
  await expect(
    frame.mount(
      payloadFor({ 'App.tsx': "export default function App() {\n  throw new Error('render boom');\n}\n" }, 'react'),
    ),
  ).rejects.toThrow(/render boom/);
});

// Behaviour 2b: a rejected (non-function-component) default export must also surface a visible
// protocol error rather than mounting a blank stage.
test('a react default export that is a class component rejects the mount with a visible error', async () => {
  frame = await SandboxFrame.create();
  await expect(
    frame.mount(
      payloadFor(
        {
          'App.tsx': [
            "import { Component } from 'react';",
            'export default class App extends Component {',
            '  render() {',
            '    return null;',
            '  }',
            '}',
            '',
          ].join('\n'),
        },
        'react',
      ),
    ),
  ).rejects.toThrow(/App\.tsx/);
});

// Reviewer-flagged (final-review fix wave, item 1): the post-entry `applyEnvironmentToStyles()`
// rerun used to be gated on `wantsTailwind`, so a non-Tailwind entry that injects its own <style>
// at runtime (rather than through the submission's cssFiles, which the PRE-entry pass already
// covers) never got the hover-selector rewrite. This fixture is deliberately `wantsTailwind: false`
// (via `payloadFor`) and injects its <style> from INSIDE the entry script, after mount's first
// `applyEnvironmentToStyles()` call has already run — only a post-entry rerun can catch it.
const RUNTIME_INJECTED_STYLE_FIXTURE = {
  'index.html': '<div id="rt-app"></div>',
  'index.ts': [
    "const style = document.createElement('style');",
    "style.textContent = '.rt-hover:hover { color: rgb(0, 128, 0); }';",
    'document.head.append(style);',
    '',
  ].join('\n'),
};

// Duck-typed narrowing (`in` + `typeof`), not `instanceof CSSStyleRule` — the rule was constructed
// inside the iframe's own realm, and cross-realm `instanceof` against the TOP window's global
// constructor is always false even for a genuine CSSStyleRule (same cross-realm hazard as this
// file's other null-checks-instead-of-`instanceof` calls).
function hasSelectorText(rule: CSSRule): rule is CSSRule & { selectorText: string } {
  return 'selectorText' in rule && typeof rule.selectorText === 'string';
}

test('a non-Tailwind entry that injects its own <style> at runtime still gets the hover-selector rewrite', async () => {
  frame = await SandboxFrame.create();
  await frame.mount(payloadFor(RUNTIME_INJECTED_STYLE_FIXTURE, 'dom'));
  const doc = frameDocument();
  const rule = Array.from(doc.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find((candidate) => hasSelectorText(candidate) && candidate.selectorText.includes('rt-hover'));
  if (!rule || !hasSelectorText(rule))
    throw new Error("the entry-injected .rt-hover rule was not found in the frame's stylesheets");
  expect(rule.selectorText).toBe('.rt-hover:is(:hover, .__ac-hover)');
});

// Reviewer-flagged: T8 deliberately never virtualizes setTimeout/setInterval, so a payload's user
// code may schedule a real timer that outlives its own mount. Without lifecycle cleanup, payload
// A's stray timer firing after payload B has been mounted would throw and post a `scope: 'mount'`
// error misattributed to B — a healthy mount silently poisoned by a completely unrelated payload.
test('a stray real timer from a previous mount does not misattribute an error to a later mount', async () => {
  frame = await SandboxFrame.create();
  const errors: string[] = [];
  frame.onMessage((message) => {
    if (message.type === 'error') errors.push(message.message);
  });
  await frame.mount(
    payloadFor({ 'index.ts': "setTimeout(() => { throw new Error('stray timer boom'); }, 500);\n" }, 'module'),
  );
  // B's `mount()` only resolves once B's own 'mounted' message arrives, which is strictly AFTER
  // B's `resetStage()` ran (it is the first statement in `mount()`) — so by the time this await
  // resolves, A's stray timer has already been cancelled (fixed) or is still ticking toward its
  // own 500ms deadline, started back when A was mounted (buggy).
  await frame.mount(payloadFor({ 'index.ts': "console.log('b-mounted');\n" }, 'module'));
  // Real wall-clock wait comfortably past A's original 500ms deadline.
  await new Promise<void>((resolve) => setTimeout(resolve, 700));
  expect(errors).toHaveLength(0);
  expect(frame.isAlive).toBe(true);
});
