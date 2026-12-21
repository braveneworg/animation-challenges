import { afterEach, expect, test } from 'vitest';

import { pressPointer } from '@/sandbox/pointer';

let listeners = new AbortController();

afterEach(() => {
  listeners.abort();
  listeners = new AbortController();
  document.body.replaceChildren();
});

function box(): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = 'position: absolute; left: 100px; top: 50px; width: 80px; height: 40px;';
  document.body.append(el);
  return el;
}
function record(target: EventTarget): PointerEvent[] {
  const seen: PointerEvent[] = [];
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    target.addEventListener(
      type,
      (event) => {
        if (event instanceof PointerEvent) seen.push(event);
      },
      { signal: listeners.signal },
    );
  }
  return seen;
}

test('presses the middle of the element, and moves relative to that point', () => {
  const el = box();
  const seen = record(el);
  const pointer = pressPointer(el);
  pointer.moveTo(30, -10);
  pointer.moveTo(-5, 0);
  pointer.release();
  expect(seen.map(({ type, clientX, clientY, buttons }) => [type, clientX, clientY, buttons])).toEqual([
    ['pointerdown', 140, 70, 1],
    ['pointermove', 170, 60, 1],
    ['pointermove', 135, 70, 1],
    ['pointerup', 135, 70, 0],
  ]);
});

test('keeps its starting point when the element moves along', () => {
  const el = box();
  const seen = record(el);
  const pointer = pressPointer(el);
  el.style.left = '300px';
  pointer.moveTo(10, 0);
  expect(seen.at(-1)?.clientX).toBe(150);
});

test('sends events that bubble to the window, from the primary pointer', () => {
  const seen = record(window);
  pressPointer(box()).release();
  expect(seen.map(({ type }) => type)).toEqual(['pointerdown', 'pointerup']);
  expect(seen.every(({ isPrimary, button }) => isPrimary && button === 0)).toBe(true);
});

test('stamps its events with the time of the page, which graders may have replaced', () => {
  const seen = record(window);
  const original = Object.getOwnPropertyDescriptor(performance, 'now');
  Object.defineProperty(performance, 'now', { configurable: true, value: () => 1234 });
  try {
    pressPointer(box()).release();
  } finally {
    if (original === undefined) Reflect.deleteProperty(performance, 'now');
    else Object.defineProperty(performance, 'now', original);
  }
  expect(seen.map(({ timeStamp }) => timeStamp)).toEqual([1234, 1234]);
});
