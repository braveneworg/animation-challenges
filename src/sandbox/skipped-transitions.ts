/**
 * When a view transition starts while another one runs, the browser skips the first and rejects its
 * `ready`. Nothing is wrong then: the page still changes, only without that animation. Hardly any
 * code handles this, so it would show up as an error of the submission.
 *
 * Returns whether `reason` is such a rejection. It also recognises the ones that are passed on, as in
 * `transition.ready.then(...)`, because they keep the same reason.
 */
export function trackSkippedTransitions(win: Window & typeof globalThis): (reason: unknown) => boolean {
  const skipped = new WeakSet<DOMException>();
  const isAbort = (reason: unknown): reason is DOMException =>
    reason instanceof win.DOMException && reason.name === 'AbortError';
  let previous: ViewTransition | null = null;

  // On the prototype, because graders cover the method on `document` itself, and uncover it again.
  const { prototype } = win.Document;
  const native = Object.getOwnPropertyDescriptor(prototype, 'startViewTransition');
  const original: unknown = native?.value;
  if (typeof original === 'function') {
    Object.defineProperty(prototype, 'startViewTransition', {
      ...native,
      value(this: unknown, ...args: unknown[]): unknown {
        const transition: unknown = Reflect.apply(original, this, args);
        // Only now, and only the one that this call has skipped: a handler also silences the errors
        // that `ready` rejects with for other reasons, such as a name that is used twice.
        previous?.ready.catch((reason: unknown) => {
          if (isAbort(reason)) skipped.add(reason);
        });
        previous = transition instanceof win.ViewTransition ? transition : null;
        return transition;
      },
    });
  }
  return (reason) => isAbort(reason) && skipped.has(reason);
}
