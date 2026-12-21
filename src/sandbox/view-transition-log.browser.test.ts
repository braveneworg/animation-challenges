import { afterEach, expect, test } from 'vitest';

import { logViewTransitions, snapshotAnimations } from '@/sandbox/view-transition-log';

let restore = (): void => undefined;
afterEach(() => {
  restore();
  document.body.replaceChildren();
});

const skip = async (transition: ViewTransition): Promise<void> => {
  transition.skipTransition();
  await transition.ready.catch(() => undefined);
};

test('records every transition, still runs it, and calls back before the update', async () => {
  document.body.textContent = 'before';
  const seen: (string | null)[] = [];
  const log = logViewTransitions(() => seen.push(document.body.textContent));
  restore = log.restore;

  const transition = document.startViewTransition(() => {
    document.body.textContent = 'after';
  });
  await transition.updateCallbackDone;

  expect(seen).toEqual(['before']);
  expect(log.started).toEqual([transition]);
  expect(document.body.textContent).toBe('after');
  await skip(transition);
});

test('sees a change that was made outside the update function, even right after the call', async () => {
  document.body.textContent = 'before';
  const seen: (string | null)[] = [];
  ({ restore } = logViewTransitions(() => seen.push(document.body.textContent)));
  const transition = document.startViewTransition();
  document.body.textContent = 'too early';
  await transition.updateCallbackDone;
  expect(seen).toEqual(['too early']);
  await skip(transition);
});

test('accepts an object with an update function, and waits for its promise', async () => {
  ({ restore } = logViewTransitions());
  const transition = document.startViewTransition({
    update: async () => {
      await Promise.resolve();
      document.body.textContent = 'after';
    },
  });
  await transition.updateCallbackDone;
  expect(document.body.textContent).toBe('after');
  await skip(transition);
});

test('finds the animations of the snapshots, and no others', async () => {
  const box = document.createElement('div');
  document.body.append(box);
  const other = box.animate({ opacity: [0, 1] }, 1000);
  const transition = document.startViewTransition(() => {
    box.textContent = 'changed';
  });
  await transition.ready;
  const animations = snapshotAnimations(document.getAnimations());
  expect(animations.length).toBeGreaterThan(0);
  expect(animations).not.toContain(other);
  transition.skipTransition();
  await transition.finished;
});

test('restore uncovers the native method again', async () => {
  const isCovered = (): boolean => Object.hasOwn(document, 'startViewTransition');
  const log = logViewTransitions();
  expect(isCovered()).toBe(true);
  log.restore();
  expect(isCovered()).toBe(false);

  const transition = document.startViewTransition(() => undefined);
  transition.skipTransition();
  await transition.ready.catch(() => undefined);
  expect(log.started).toEqual([]);
});
