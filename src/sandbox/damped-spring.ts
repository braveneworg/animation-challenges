export interface Spring {
  stiffness: number;
  damping: number;
}

/**
 * How far a spring with a mass of 1 is from its target after `seconds`. It starts `offset` away from
 * the target, with a speed of `velocity` per second.
 *
 * This is the exact solution for an underdamped spring, one that shoots past its target, so graders
 * can compare a movement with it at any moment. Throws for a spring with more damping than that.
 */
export function springOffset(
  { stiffness, damping }: Spring,
  { offset, velocity }: { offset: number; velocity: number },
  seconds: number,
): number {
  const decay = damping / 2;
  if (decay ** 2 >= stiffness) throw new Error('springOffset needs an underdamped spring');
  const frequency = Math.sqrt(stiffness - decay ** 2);
  const swing = (velocity + decay * offset) / frequency;
  return Math.exp(-decay * seconds) * (offset * Math.cos(frequency * seconds) + swing * Math.sin(frequency * seconds));
}
