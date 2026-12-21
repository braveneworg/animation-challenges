import type { GradeContext } from '@/sandbox/grade-context';
import { pressPointer, type PressedPointer } from '@/sandbox/pointer';
import { syncedFrames } from '@/sandbox/synced-frames';

const LIMIT_PX = 100;
const DRAG_FRAMES = 10;
const REST_FRAMES = 90;
const FOLLOW_EPSILON_PX = 1;
const REST_EPSILON_PX = 1;

/**
 * Grades `motion-gestures/drag-constraints` with three drags: beyond the right limit, back between the
 * limits, and beyond the left limit. Every drag also moves down, which the puck
 * has to ignore, and a last one goes straight down.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const puck = ctx.query('.puck');
  if (puck === null) throw new Error('the grader needs the `.puck` element — keep the className');
  const frames = syncedFrames(ctx.time, () => ctx.animations());
  const position = (): number => ctx.matrix(puck).e;
  let largestDrift = 0;

  /** Presses the puck and pulls it by `dx`, evenly over ten frames. */
  const pull = async (dx: number): Promise<PressedPointer> => {
    const pointer = pressPointer(puck);
    let frame = 0;
    pointer.moveTo(dx / DRAG_FRAMES, 0);
    await frames.play(DRAG_FRAMES, () => {
      frame += 1;
      largestDrift = Math.max(largestDrift, Math.abs(ctx.matrix(puck).f));
      const step = Math.min(frame + 1, DRAG_FRAMES);
      pointer.moveTo((dx * step) / DRAG_FRAMES, step * 3);
    });
    await frames.play(2);
    largestDrift = Math.max(largestDrift, Math.abs(ctx.matrix(puck).f));
    return pointer;
  };
  const drop = async (pointer: PressedPointer): Promise<void> => {
    pointer.release();
    await frames.play(REST_FRAMES);
  };

  await frames.play(1);
  const ELASTIC = 'Set `dragConstraints={{ left: -100, right: 100 }}` and `dragElastic={0.2}`.';
  const right = await pull(200);
  ctx.expectClose(position(), 120, FOLLOW_EPSILON_PX, {
    message: 'Pulled 200px to the right, the puck is at 120px: a fifth of the way beyond the limit',
    hint: ELASTIC,
  });
  await drop(right);
  ctx.expectClose(position(), LIMIT_PX, REST_EPSILON_PX, {
    message: 'Released there, it springs back to the limit at 100px',
    hint: 'Set `dragConstraints={{ left: -100, right: 100 }}`.',
  });

  const inside = await pull(-140);
  ctx.expectClose(position(), -40, FOLLOW_EPSILON_PX, {
    message: 'Between the limits, it follows the pointer exactly',
    hint: 'Keep `drag="x"`. The constraints are distances from where the puck started, not from where it is.',
  });
  await drop(inside);
  ctx.expectClose(position(), -40, REST_EPSILON_PX, {
    message: 'Released between the limits, it stays where it is',
    hint: 'Add `dragMomentum={false}`, so that it does not slide on.',
  });

  const left = await pull(-160);
  ctx.expectClose(position(), -120, FOLLOW_EPSILON_PX, {
    message: 'Pulled 100px beyond the left limit, it is at -120px',
    hint: ELASTIC,
  });
  await drop(left);
  ctx.expectClose(position(), -LIMIT_PX, REST_EPSILON_PX, {
    message: 'Released there, it springs back to the limit at -100px',
    hint: 'Set `left: -100` in `dragConstraints`.',
  });
  const down = pressPointer(puck);
  let fallen = 0;
  await frames.play(DRAG_FRAMES, () => {
    fallen += 8;
    down.moveTo(0, fallen);
    largestDrift = Math.max(largestDrift, Math.abs(ctx.matrix(puck).f));
  });
  await frames.play(2);
  largestDrift = Math.max(largestDrift, Math.abs(ctx.matrix(puck).f));
  await drop(down);
  ctx.expect(largestDrift <= 0.1, {
    message: 'It never moves up or down',
    hint: 'Use `drag="x"`, not `drag` alone or `dragDirectionLock`.',
    actual: `${largestDrift.toFixed(1)}px`,
    expected: '0px',
  });
}
