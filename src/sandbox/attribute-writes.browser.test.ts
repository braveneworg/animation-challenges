import { afterEach, expect, test } from 'vitest';

import { countAttributeWrites, type AttributeWriteCounter } from '@/sandbox/attribute-writes';

let counter: AttributeWriteCounter | null = null;

afterEach(() => {
  counter?.stop();
  counter = null;
  document.body.replaceChildren();
});

function box(): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}

test('counts writes at once, and still counts them after the observer has been notified', async () => {
  const el = box();
  counter = countAttributeWrites(el, 'style');
  el.style.opacity = '0.5';
  expect(counter.count()).toBe(1);
  el.style.opacity = '0.6';
  await Promise.resolve();
  await Promise.resolve();
  el.style.opacity = '0.7';
  expect(counter.count()).toBe(3);
});

test('ignores other attributes', () => {
  const el = box();
  counter = countAttributeWrites(el, 'class');
  el.style.opacity = '0.5';
  el.classList.add('done');
  expect(counter.count()).toBe(1);
});

test('stop ends the counting', async () => {
  const el = box();
  counter = countAttributeWrites(el, 'style');
  counter.stop();
  el.style.opacity = '0.5';
  await Promise.resolve();
  expect(counter.count()).toBe(0);
});
