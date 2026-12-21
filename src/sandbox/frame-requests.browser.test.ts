import { expect, test } from 'vitest';

import { countFrameRequests } from '@/sandbox/frame-requests';

test('counts requests, still runs the callbacks, and stops when told to', async () => {
  const counter = countFrameRequests(window);
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(counter.count()).toBe(1);
  counter.stop();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(counter.count()).toBe(1);
});
