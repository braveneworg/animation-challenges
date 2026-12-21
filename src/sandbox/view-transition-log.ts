export interface ViewTransitionLog {
  /** Every transition the page has started since the log began, in order. */
  readonly started: readonly ViewTransition[];
  /** Puts the native method back. Call it in a `finally`. */
  readonly restore: () => void;
}

/**
 * Records calls of `document.startViewTransition`, and lets them through to the browser.
 *
 * `onStart` is called just before each one. The page has not been changed at that moment, so a
 * grader can tell a change made inside the update callback from one made too early.
 */
export function logViewTransitions(onStart?: () => void): ViewTransitionLog {
  const native = document.startViewTransition.bind(document);
  const started: ViewTransition[] = [];
  document.startViewTransition = (...args: Parameters<typeof native>) => {
    onStart?.();
    const transition = native(...args);
    started.push(transition);
    return transition;
  };
  return {
    started,
    // The native method is on the prototype, so removing the property uncovers it again.
    restore: () => void Reflect.deleteProperty(document, 'startViewTransition'),
  };
}

/** The animations that the browser runs on the `::view-transition-*` pseudo-elements. */
export function snapshotAnimations(animations: readonly Animation[]): readonly Animation[] {
  return animations.filter(
    ({ effect }) => effect instanceof KeyframeEffect && effect.pseudoElement?.startsWith('::view-transition') === true,
  );
}
