export interface ViewTransitionLog {
  /** Every transition the page has started since the log began, in order. */
  readonly started: readonly ViewTransition[];
  /** Puts the native method back. Call it in a `finally`. */
  readonly restore: () => void;
}

/**
 * Records calls of `document.startViewTransition`, and lets them through to the browser.
 *
 * `onUpdate` is called when the browser has taken its picture of the old page, just before the update
 * function of the submission. If the page has already changed by then, the change was made outside
 * that function, and the picture shows it too. Looking at the page any earlier would miss that,
 * because the picture is taken some time after the call.
 */
export function logViewTransitions(onUpdate?: () => void): ViewTransitionLog {
  if (!('startViewTransition' in document)) {
    throw new Error('the grader needs a browser with view transitions, such as Chrome');
  }
  const native = document.startViewTransition.bind(document);
  const started: ViewTransition[] = [];
  document.startViewTransition = (...[options]: Parameters<typeof native>) => {
    const update = typeof options === 'function' ? options : options?.update;
    const recorded: ViewTransitionUpdateCallback = () => {
      onUpdate?.();
      return update?.();
    };
    const transition = native(typeof options === 'object' ? { ...options, update: recorded } : recorded);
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
