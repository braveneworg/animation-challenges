/**
 * Remembers where the keyboard focus of the page has been, for code that hands it to a hidden frame.
 * An `HTMLElement.focus()` inside such a frame takes it away from the page.
 */
export interface FocusReturn {
  /** Gives the focus back to the last place that still exists. Remove the hidden frame first. */
  restore(): void;
  stop(): void;
}

export function trackFocus(win: Window): FocusReturn {
  const doc = win.document;
  const visited: (Element | null)[] = [];
  const remember = (): void => {
    visited.push(doc.activeElement);
  };
  remember();
  doc.addEventListener('focusin', remember);
  // Moving into a frame, such as the preview, is no `focusin` on this page.
  win.addEventListener('blur', remember);
  return {
    restore: () => {
      const last = visited.findLast((element) => element?.isConnected);
      if (last instanceof HTMLElement) last.focus({ preventScroll: true });
    },
    stop: () => {
      doc.removeEventListener('focusin', remember);
      win.removeEventListener('blur', remember);
    },
  };
}
