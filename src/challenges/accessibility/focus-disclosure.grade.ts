import type { GradeContext } from '@/sandbox/grade-context';

const describe = (el: Element | null): string => {
  if (el === null || el.tagName === 'BODY') return 'nothing (the page itself)';
  return `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim()}"`;
};

/**
 * Grades `accessibility/focus-disclosure` without waiting for the animation when it opens: focus
 * has to move at once. Escape is dispatched where the keyboard would send it, on the element that
 * has focus, so a listener on the menu, the document or the window all work.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const button = ctx.query('.menu-button');
  const menu = ctx.query('.menu');
  const firstItem = ctx.query('.menu-item');
  if (button === null || menu === null || firstItem === null) {
    throw new Error(
      'the grader needs `.menu-button`, `.menu` and `.menu-item` from the starter — keep the class names',
    );
  }
  const doc = ctx.root.ownerDocument;
  const isShown = (): boolean => menu.getClientRects().length > 0 && ctx.computed(menu, 'visibility') === 'visible';
  const expectState = (when: string, isOpen: boolean): void => {
    ctx.expect(isShown() === isOpen, {
      message: `${when}, the menu is ${isOpen ? 'shown' : 'hidden'}`,
      hint: 'Set `menu.hidden` together with `aria-expanded`, in one function.',
      actual: isShown() ? 'shown' : 'hidden',
      expected: isOpen ? 'shown' : 'hidden',
    });
    ctx.expect(button.getAttribute('aria-expanded') === String(isOpen), {
      message: `${when}, the button has \`aria-expanded="${isOpen}"\``,
      hint: "Call `button.setAttribute('aria-expanded', String(isOpen))` whenever the menu opens or closes, and once at the start.",
      actual: button.getAttribute('aria-expanded') ?? 'no aria-expanded',
      expected: String(isOpen),
    });
  };
  const expectFocus = (when: string, target: Element, hint: string): void => {
    ctx.expect(doc.activeElement === target, {
      message: `${when}, focus is on ${target === button ? 'the button' : 'the first link'}`,
      hint,
      actual: describe(doc.activeElement),
      expected: describe(target),
    });
  };
  const CLOSE_HINT = 'Call `button.focus()` when the menu closes, however it was closed.';

  expectState('Before anything is pressed', false);

  await ctx.click(button);
  expectState('After opening', true);
  expectFocus(
    'As soon as the menu opens',
    firstItem,
    'Focus the first `.menu-item` right after showing the menu. Do not wait for the animation to end.',
  );
  const [entrance] = ctx.animations(menu);
  const duration = entrance === undefined ? undefined : ctx.timingOf(entrance).duration;
  ctx.expect(duration === 250, {
    message: 'The 250ms opening animation is still running at that point',
    hint: 'Keep the `menu-in` animation from the starter stylesheet.',
    actual: duration ?? 'no animation on the menu',
    expected: 250,
  });

  const pressEscape = async (): Promise<void> => {
    const init = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };
    for (const type of ['keydown', 'keyup']) {
      (doc.activeElement ?? menu).dispatchEvent(new KeyboardEvent(type, init));
    }
    await ctx.time.stepFrames(1);
    await ctx.time.settle();
  };
  await pressEscape();
  expectState('After Escape on the first link', false);
  expectFocus('After Escape on the first link', button, CLOSE_HINT);

  await ctx.click(button);
  await ctx.focus(button);
  await pressEscape();
  expectState('After Escape with focus back on the button', false);

  await ctx.click(button);
  await ctx.click(button);
  await ctx.time.settle();
  expectState('After pressing the button to close it', false);
  expectFocus('After pressing the button to close it', button, CLOSE_HINT);
}
