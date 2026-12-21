import { afterEach, expect, test } from 'vitest';

import { trackLayoutReads, type LayoutReadTracker } from '@/sandbox/layout-reads';

let tracker: LayoutReadTracker | null = null;

afterEach(() => {
  tracker?.restore();
  tracker = null;
});

test('counts reads of layout properties and of layout methods', () => {
  tracker = trackLayoutReads();
  const el = document.body;
  void el.offsetWidth;
  void el.clientHeight;
  void el.scrollHeight;
  el.getBoundingClientRect();
  expect(tracker.count()).toBe(4);
});

test('still returns the real measurements', () => {
  const expected = document.body.offsetWidth;
  tracker = trackLayoutReads();
  expect(document.body.offsetWidth).toBe(expected);
  expect(document.body.getBoundingClientRect().width).toBe(expected);
});

test('calls onRead for each counted read, before the value is read', () => {
  const seen: number[] = [];
  const active = trackLayoutReads(() => seen.push(active.count()));
  tracker = active;
  void document.body.offsetWidth;
  active.untracked(() => document.body.offsetWidth);
  void document.body.offsetWidth;
  expect(seen).toEqual([1, 2]);
});

test('tells the callback which element is measured', () => {
  const seen: unknown[] = [];
  tracker = trackLayoutReads((target) => {
    seen.push(target);
  });
  void document.body.offsetWidth;
  document.documentElement.getBoundingClientRect();
  getComputedStyle(document.body);
  expect(seen).toEqual([document.body, document.documentElement, document.body]);
});

test('does not count reads made inside untracked, even when the callback throws', () => {
  const active = trackLayoutReads();
  tracker = active;
  expect(active.untracked(() => document.body.offsetWidth)).toBeGreaterThan(0);
  expect(() =>
    active.untracked(() => {
      throw new Error('measuring failed');
    }),
  ).toThrow('measuring failed');
  expect(active.count()).toBe(0);
  void document.body.offsetWidth;
  expect(active.count()).toBe(1);
});

test('restore puts the native members back', () => {
  const nativeRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect');
  const nativeWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  trackLayoutReads().restore();
  expect(Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect')).toEqual(nativeRect);
  expect(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')).toEqual(nativeWidth);
});
