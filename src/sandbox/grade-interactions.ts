import { enableSimulatedHover, SIMULATED_HOVER_CLASS } from '@/sandbox/environment';
import { forEachStep } from '@/sandbox/sequence';

/** The part of a `GradeContext` that acts like a user. */
export interface GradeInteractions {
  /** Simulated: toggles the `.__ac-hover` marker (selectors were rewritten at mount) + pointer/mouse events. */
  hover(el: Element): Promise<void>;
  unhover(el: Element): Promise<void>;
  click(el: Element): Promise<void>;
  focus(el: Element): Promise<void>;
  /** Points are relative to the element's box at drag start; dispatches pointerdown/move.../up. */
  pointerDrag(el: Element, path: readonly { x: number; y: number }[]): Promise<void>;
  scrollTo(y: number): Promise<void>;
}

export interface GradeInteractionsDeps {
  doc: Document;
  nativeNextFrame: () => Promise<void>;
}

export function buildGradeInteractions(deps: GradeInteractionsDeps): GradeInteractions {
  const forceReflow = (el: Element): void => {
    void el.getBoundingClientRect().width;
  };

  const pointerInit = (point: { x: number; y: number }, buttons: number): PointerEventInit => ({
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: 1,
    isPrimary: true,
    clientX: point.x,
    clientY: point.y,
    buttons,
  });

  return {
    async hover(el: Element): Promise<void> {
      forceReflow(el);
      el.classList.add(SIMULATED_HOVER_CLASS);
      el.dispatchEvent(new PointerEvent('pointerover', pointerInit({ x: 0, y: 0 }, 0)));
      el.dispatchEvent(new PointerEvent('pointerenter', { ...pointerInit({ x: 0, y: 0 }, 0), bubbles: false }));
      el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      el.dispatchEvent(new MouseEvent('mouseenter'));
      forceReflow(el);
      await deps.nativeNextFrame();
      // For a `wantsTailwind` challenge, adding the marker class is itself a DOM mutation that
      // @tailwindcss/browser's own MutationObserver reacts to: it re-scans for utility candidates
      // and regenerates its compiled <style>, which silently reverts the in-place `:hover` ->
      // `:is(:hover, .__ac-hover)` rewrite on every Tailwind-generated hover rule (`enableSimulatedHover`
      // is idempotent, so re-running it here is a no-op for non-Tailwind challenges whose rewrite
      // never gets touched).
      enableSimulatedHover(deps.doc);
    },

    async unhover(el: Element): Promise<void> {
      el.classList.remove(SIMULATED_HOVER_CLASS);
      el.dispatchEvent(new PointerEvent('pointerout', pointerInit({ x: 0, y: 0 }, 0)));
      el.dispatchEvent(new PointerEvent('pointerleave', { ...pointerInit({ x: 0, y: 0 }, 0), bubbles: false }));
      el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      el.dispatchEvent(new MouseEvent('mouseleave'));
      forceReflow(el);
      await deps.nativeNextFrame();
      // Same Tailwind recompile hazard as `hover` above, triggered by removing the marker class.
      enableSimulatedHover(deps.doc);
    },

    async click(el: Element): Promise<void> {
      el.dispatchEvent(new PointerEvent('pointerdown', pointerInit({ x: 0, y: 0 }, 1)));
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new PointerEvent('pointerup', pointerInit({ x: 0, y: 0 }, 0)));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      await deps.nativeNextFrame();
    },

    async focus(el: Element): Promise<void> {
      if (el instanceof HTMLElement || el instanceof SVGElement) el.focus();
      await deps.nativeNextFrame();
    },

    async pointerDrag(el: Element, path: readonly { x: number; y: number }[]): Promise<void> {
      const first = path[0];
      if (first === undefined) throw new Error('pointerDrag needs at least one point');
      const rect = el.getBoundingClientRect();
      const absolute = path.map((point) => ({ x: rect.left + point.x, y: rect.top + point.y }));
      const start = absolute[0] ?? { x: rect.left, y: rect.top };
      el.dispatchEvent(new PointerEvent('pointerdown', pointerInit(start, 1)));
      const movePoints = absolute.slice(1);
      await forEachStep(movePoints.length, async (i) => {
        const point = movePoints[i];
        if (point === undefined) return;
        el.dispatchEvent(new PointerEvent('pointermove', pointerInit(point, 1)));
        await deps.nativeNextFrame();
      });
      const last = absolute[absolute.length - 1] ?? start;
      el.dispatchEvent(new PointerEvent('pointerup', pointerInit(last, 0)));
      await deps.nativeNextFrame();
    },

    async scrollTo(y: number): Promise<void> {
      const scroller = deps.doc.scrollingElement;
      if (scroller !== null) scroller.scrollTop = y;
      await deps.nativeNextFrame();
      await deps.nativeNextFrame();
    },
  };
}
