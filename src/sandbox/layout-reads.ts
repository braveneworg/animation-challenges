/** Members that make the browser bring layout up to date before it can answer. */
const LAYOUT_GETTERS: readonly (readonly [object, readonly string[]])[] = [
  [HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop', 'offsetParent', 'innerText']],
  [
    Element.prototype,
    [
      'clientWidth',
      'clientHeight',
      'clientLeft',
      'clientTop',
      'scrollWidth',
      'scrollHeight',
      'scrollLeft',
      'scrollTop',
    ],
  ],
];
const LAYOUT_METHODS = ['getBoundingClientRect', 'getClientRects'] as const;

export interface LayoutReadTracker {
  /** Layout reads made since tracking began. */
  count(): number;
  /** Runs `measure` without counting what it reads. Graders take their own measurements through this. */
  untracked<Result>(measure: () => Result): Result;
  /** Puts the native members back. Call it in a `finally`: the patch affects the whole document. */
  restore(): void;
}

/**
 * Counts how often layout is read, by wrapping the DOM members that force it. For graders that have
 * to prove an animation does NOT measure the page in every frame.
 *
 * `onRead` runs at every counted read, just before it, and receives the element that is measured. It
 * is for graders that care about the order of reads and writes, or about what is read.
 *
 * Every `getComputedStyle` call counts, whatever is read from it. Some properties force layout and
 * the rest force styles to be worked out, and a frame loop can do without either.
 */
export function trackLayoutReads(onRead?: (target: unknown) => void): LayoutReadTracker {
  let reads = 0;
  let isPaused = false;
  const restores: (() => void)[] = [];

  const wrap = (owner: object, name: string, kind: 'get' | 'value'): void => {
    const native = Object.getOwnPropertyDescriptor(owner, name);
    const original: unknown = native?.[kind];
    if (native === undefined || typeof original !== 'function') {
      throw new Error(`cannot track layout reads: "${name}" is not the native member this expects`);
    }
    Object.defineProperty(owner, name, {
      ...native,
      [kind](this: unknown, ...args: unknown[]): unknown {
        if (!isPaused) {
          reads += 1;
          onRead?.(name === 'getComputedStyle' ? args[0] : this);
        }
        return Reflect.apply(original, this, args);
      },
    });
    restores.push(() => Object.defineProperty(owner, name, native));
  };

  for (const [owner, names] of LAYOUT_GETTERS) for (const name of names) wrap(owner, name, 'get');
  for (const name of LAYOUT_METHODS) wrap(Element.prototype, name, 'value');
  wrap(window, 'getComputedStyle', 'value');

  return {
    count: () => reads,
    untracked<Result>(measure: () => Result): Result {
      isPaused = true;
      try {
        return measure();
      } finally {
        isPaused = false;
      }
    },
    restore(): void {
      for (const restore of restores.splice(0)) restore();
    },
  };
}
