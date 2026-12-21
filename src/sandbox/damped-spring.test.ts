import { expect, test } from 'vitest';

import { springOffset } from '@/sandbox/damped-spring';

const SPRING = { stiffness: 300, damping: 30 };

test('starts at the given offset, with the given velocity', () => {
  const start = { offset: -80, velocity: 500 };
  expect(springOffset(SPRING, start, 0)).toBe(-80);
  const step = 1e-6;
  expect((springOffset(SPRING, start, step) - springOffset(SPRING, start, 0)) / step).toBeCloseTo(500, 1);
});

test('obeys the law of the spring: acceleration is -stiffness * offset - damping * velocity', () => {
  const at = (seconds: number): number => springOffset(SPRING, { offset: 100, velocity: -40 }, seconds);
  const [time, step] = [0.12, 1e-4];
  const velocity = (at(time + step) - at(time - step)) / (2 * step);
  const acceleration = (at(time + step) - 2 * at(time) + at(time - step)) / step ** 2;
  expect(acceleration).toBeCloseTo(-SPRING.stiffness * at(time) - SPRING.damping * velocity, 1);
});

test('comes to rest on the target', () => {
  expect(springOffset(SPRING, { offset: 200, velocity: 0 }, 2)).toBeCloseTo(0, 6);
});

test('refuses a spring that does not swing, for which the formula does not hold', () => {
  expect(() => springOffset({ stiffness: 100, damping: 20 }, { offset: 1, velocity: 0 }, 1)).toThrow(/underdamped/);
});
