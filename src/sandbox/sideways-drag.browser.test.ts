import { afterEach, expect, test } from 'vitest';

import { dragSideways } from '@/sandbox/sideways-drag';

afterEach(() => {
  document.body.replaceChildren();
});

test('moves once per frame, holds still without events, and leaves the pointer down', async () => {
  const el = document.createElement('div');
  el.style.cssText = 'position: absolute; left: 0; width: 20px; height: 20px;';
  document.body.append(el);
  const seen: string[] = [];
  el.addEventListener('pointermove', (event) => seen.push(`move ${event.clientX}`));
  el.addEventListener('pointerup', () => seen.push('up'));

  const pointer = await dragSideways(
    el,
    [
      { pxPerFrame: 5, frames: 2 },
      { pxPerFrame: 0, frames: 2 },
      { pxPerFrame: -3, frames: 1 },
    ],
    () => {
      seen.push('frame');
      return Promise.resolve();
    },
    (distance) => seen.push(`at ${distance}`),
  );
  expect(seen).toEqual(
    [
      'frame',
      'at 0',
      'move 15',
      'frame',
      'at 5',
      'move 20',
      'frame',
      'at 10',
      'frame',
      'at 10',
      'frame',
      'at 10',
    ].concat('move 17'),
  );
  pointer.release();
  expect(seen.at(-1)).toBe('up');
});
