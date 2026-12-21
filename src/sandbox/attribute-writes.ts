export interface AttributeWriteCounter {
  /** Writes since counting began, including any made in the current task. */
  count(): number;
  stop(): void;
}

/**
 * Counts writes to one attribute of `el`: `'style'` for inline styles, `'class'` for class changes.
 *
 * A mutation record waits in the observer only until the current task's microtasks run, and is then
 * handed to the callback. A grader that steps frames is on both sides of that, so both are counted.
 */
export function countAttributeWrites(el: Element, attribute: string): AttributeWriteCounter {
  let delivered = 0;
  const observer = new MutationObserver((records) => {
    delivered += records.length;
  });
  observer.observe(el, { attributeFilter: [attribute] });
  return {
    count(): number {
      delivered += observer.takeRecords().length;
      return delivered;
    },
    stop(): void {
      observer.disconnect();
    },
  };
}
