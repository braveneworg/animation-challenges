import { afterEach, expect, test } from 'vitest';

import { syncedFrames, type SyncedFrames } from '@/sandbox/synced-frames';
import { installTimeController, type InstalledTimeController } from '@/sandbox/time-controller';

const FRAME_MS = 1000 / 60;
let installed: InstalledTimeController | null = null;

afterEach(() => {
  installed?.uninstall();
  installed = null;
  document.body.replaceChildren();
});

function start(): SyncedFrames {
  installed = installTimeController(window, 'virtual');
  return syncedFrames(installed.controller, () => document.getAnimations());
}
function box(): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}
const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity);
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

test('moves an animation by exactly one frame per frame, however long it really takes', async () => {
  const frames = start();
  const el = box();
  el.animate({ opacity: [0, 1] }, { duration: 1000, fill: 'both' });
  await wait(60);
  const seen: number[] = [];
  await frames.play(15, async () => {
    if (seen.length === 5) await wait(60);
    seen.push(opacityOf(el));
  });
  expect(seen[0]).toBeCloseTo(FRAME_MS / 1000, 4);
  expect(seen[14]).toBeCloseTo((15 * FRAME_MS) / 1000, 4);
});

test('an animation started from a frame begins at 0 in that frame', async () => {
  const frames = start();
  const el = box();
  let count = 0;
  requestAnimationFrame(function tick() {
    count += 1;
    if (count === 6) el.animate({ opacity: [0, 1] }, { duration: 1000, fill: 'both' });
    requestAnimationFrame(tick);
  });
  const seen: number[] = [];
  await frames.play(12, () => {
    seen.push(opacityOf(el));
  });
  const first = seen.indexOf(0);
  expect(first).toBeGreaterThan(0);
  expect(seen[first + 1]).toBeCloseTo(FRAME_MS / 1000, 4);
});

test('finishes an animation on time, and lets the code that waits for it run in the same frame', async () => {
  const frames = start();
  const el = box();
  const animation = el.animate({ opacity: [0, 1] }, { duration: 100, fill: 'forwards' });
  const log: string[] = [];
  animation.addEventListener('finish', () => log.push('event'));
  void animation.finished.then(() => log.push('promise'));
  await frames.play(5);
  expect(log).toEqual([]);
  await frames.play(1);
  expect(log).toHaveLength(2);
  expect(animation.playState).toBe('finished');
  expect(opacityOf(el)).toBe(1);
});

test('respects a pause, a changed speed and running backwards', async () => {
  const frames = start();
  const el = box();
  const animation = el.animate({ opacity: [0, 1] }, { duration: 1000, fill: 'both' });
  await frames.play(6);
  animation.pause();
  await frames.play(6);
  expect(opacityOf(el)).toBeCloseTo((6 * FRAME_MS) / 1000, 4);
  animation.play();
  animation.playbackRate = 2;
  await frames.play(6);
  expect(opacityOf(el)).toBeCloseTo((18 * FRAME_MS) / 1000, 4);
  animation.playbackRate = -1;
  await frames.play(3);
  expect(opacityOf(el)).toBeCloseTo((15 * FRAME_MS) / 1000, 4);
  await frames.play(20);
  expect(animation.playState).toBe('finished');
  expect(opacityOf(el)).toBe(0);
});

test('leaves cancelled animations cancelled, and endless ones running', async () => {
  const frames = start();
  const [cancelled, endless] = [box(), box()];
  const gone = cancelled.animate({ opacity: [0, 0.5] }, { duration: 1000, fill: 'both' });
  endless.animate({ opacity: [0, 1] }, { duration: 100, iterations: Infinity });
  await frames.play(2);
  gone.cancel();
  await frames.play(7);
  expect(gone.playState).toBe('idle');
  expect(opacityOf(endless)).toBeCloseTo((9 * FRAME_MS) / 100 - 1, 3);
});
