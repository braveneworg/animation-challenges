import { afterEach, expect, test } from 'vitest';

import { logViewTransitions, snapshotAnimations } from '@/sandbox/view-transition-log';

let restore = (): void => undefined;
afterEach(() => {
  restore();
  document.body.replaceChildren();
});

test('records every transition, still runs it, and calls back before the page is changed', async () => {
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
  transition.skipTransition();
  await transition.ready.catch(() => undefined);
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
