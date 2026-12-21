import type { PreparedModule } from '@/runner/types';
import { persistentFramesFor } from '@/sandbox/persistent-frames';

/** The packages that `modules` import by name, each once. */
export function librariesOf(modules: readonly Pick<PreparedModule, 'imports'>[]): readonly string[] {
  const specifiers = modules.flatMap(({ imports }) => imports.map(({ specifier }) => specifier));
  return [...new Set(specifiers)].filter((specifier) => !specifier.startsWith('.'));
}

/**
 * Loads a submission's libraries before the submission itself, and before a virtual clock is
 * installed, so that they pick up frame functions that outlive the mount (see `persistentFramesFor`).
 */
export async function loadLibraries(
  win: Window & typeof globalThis,
  specifiers: readonly string[],
  load: (specifier: string) => Promise<unknown>,
): Promise<void> {
  const frames = persistentFramesFor(win);
  const requestFrame = win.requestAnimationFrame.bind(win);
  const cancelFrame = win.cancelAnimationFrame.bind(win);
  win.requestAnimationFrame = (callback) => frames.request(callback);
  win.cancelAnimationFrame = (handle) => {
    frames.cancel(handle);
  };
  try {
    for (const namespace of await Promise.all(specifiers.map(load))) forgetReducedMotion(namespace);
  } finally {
    win.requestAnimationFrame = requestFrame;
    win.cancelAnimationFrame = cancelFrame;
  }
}

/**
 * motion asks for `prefers-reduced-motion` once per document and keeps the answer. Clearing its
 * "already asked" flag makes it ask again, so that `useReducedMotion` and `MotionConfig` follow the
 * preference a grader forces.
 */
function forgetReducedMotion(namespace: unknown): void {
  if (typeof namespace !== 'object' || namespace === null || !('hasReducedMotionListener' in namespace)) return;
  const flag = namespace.hasReducedMotionListener;
  if (typeof flag === 'object' && flag !== null && 'current' in flag) flag.current = false;
}
