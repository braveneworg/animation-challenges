/**
 * Shared helpers for challenge graders (`src/challenges/<category>/<slug>.grade.ts`).
 *
 * They live in `src/sandbox/`, not in a category directory, because the challenge-registry glob
 * (every top-level `.ts` file under a category folder, minus grade/test files) would try to
 * validate any module it finds there as a challenge definition and fail the registry.
 *
 * `forEachStep` is re-exported from `@/sandbox/sequence` (Plan 02's shared recursive stepper — the
 * lint config errors on `await` inside loop syntax) so graders import every helper from one place.
 * Frame-sampling graders call it with `ctx.time.stepFrames(1)` inside the action; recursion depth
 * equals the step count, which stays in the low hundreds.
 */
export { forEachStep } from '@/sandbox/sequence';

/**
 * `Number.parseFloat` for computed style strings (`'400px'` → 400, `'0.6'` → 0.6). Unparsable
 * input becomes `NaN`, which fails any `expectClose` it reaches — a bad read surfaces as a hinted
 * failing assertion, never an opaque grader throw.
 */
export function pxNumber(value: string): number {
  return Number.parseFloat(value);
}

export type NumericFunction = (...args: readonly number[]) => number;

/**
 * Narrows an unknown module export (`ctx.moduleExports['lerp']`) to a callable numeric function
 * without a type assertion. Returns `null` when the export is not a function; a call whose result
 * is not a number returns `NaN`, so a wrong-shaped implementation fails numerically instead of
 * throwing mid-grade.
 */
export function numericFunction(value: unknown): NumericFunction | null {
  if (typeof value !== 'function') return null;
  return (...args: readonly number[]): number => {
    const result: unknown = Reflect.apply(value, undefined, [...args]);
    return typeof result === 'number' ? result : Number.NaN;
  };
}

export type UnknownFunction = (...args: readonly unknown[]) => unknown;

/** Like `numericFunction`, for exports that take or return objects and functions. The caller narrows the result. */
export function callableFunction(value: unknown): UnknownFunction | null {
  if (typeof value !== 'function') return null;
  return (...args) => Reflect.apply(value, undefined, [...args]);
}

/** Reads a numeric field from an unknown value. Anything else becomes `NaN`, which fails every `expectClose`. */
export function numberField(value: unknown, key: string): number {
  if (typeof value !== 'object' || value === null) return Number.NaN;
  const field: unknown = Reflect.get(value, key);
  return typeof field === 'number' ? field : Number.NaN;
}

/**
 * Finds the first running CSS Transition among `animations` (pass `ctx.animations(el)` directly)
 * whose `transitionProperty` is one of `properties` — a single name like `['transform']`, or a
 * family like `['transform', 'translate', 'scale', 'rotate']`. Returns `null` when nothing
 * matches, which every call site turns into a hinted failing assertion rather than a throw.
 *
 * Only a `CSSTransition` exposes `transitionProperty` (a `CSSAnimation` or plain `Animation` does
 * not), so `instanceof` alone is enough to pick the real transitions out of everything else
 * `getAnimations()` returns. The parameter is `readonly unknown[]`, not `readonly Animation[]`:
 * that keeps the narrowing here the same `instanceof`-on-`unknown` idiom graders use everywhere
 * else, and it is what lets this helper unit-test without a real browser's `Animation`/
 * `CSSTransition` globals.
 */
export function cssTransitionOn(animations: readonly unknown[], properties: readonly string[]): Animation | null {
  return (
    animations.find(
      (candidate): candidate is CSSTransition =>
        candidate instanceof CSSTransition && properties.includes(candidate.transitionProperty),
    ) ?? null
  );
}

/**
 * The animations created from JavaScript with `element.animate()`: everything `getAnimations()`
 * returns that is neither a CSS animation nor a CSS transition. Both of those are subclasses of
 * `Animation`, so there is no positive test for "scripted".
 */
export function scriptedAnimations<Candidate>(animations: readonly Candidate[]): readonly Candidate[] {
  return animations.filter(
    (candidate) => !(candidate instanceof CSSAnimation) && !(candidate instanceof CSSTransition),
  );
}

/** An element's untransformed place in the document, in pixels. */
export interface LayoutBox {
  top: number;
  height: number;
}

/** Reads the untransformed box: `getBoundingClientRect` would include the very transform a grader is measuring. */
export function layoutBox(el: HTMLElement): LayoutBox {
  const topOf = (node: Element | null): number =>
    node instanceof HTMLElement ? node.offsetTop + topOf(node.offsetParent) : 0;
  return { top: topOf(el), height: el.offsetHeight };
}

/**
 * The scroll offset at which `subject` is `progress` of the way through a `view()` timeline, over
 * the default `cover` range: 0 as its leading edge enters at the bottom, 1 as its trailing edge
 * leaves at the top.
 */
export function viewScrollOffset(subject: LayoutBox, viewportHeight: number, progress: number): number {
  return subject.top - viewportHeight + progress * (viewportHeight + subject.height);
}

/** Source text without its comments, for graders that look for a call or a prop in it. */
export function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*/g, '');
}
