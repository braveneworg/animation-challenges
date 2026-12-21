/**
 * Runs `action` over `items` one at a time, in call order, via a `.reduce`-built promise
 * chain — not a `for`/`while` loop with an `await` in its body (`no-await-in-loop` is an
 * error in this repo's perf category). Sequencing matters: the data layer
 * read-modify-writes a storage key that holds an entire collection (e.g. `STORAGE_KEYS.progress`
 * backs every progress record), so concurrent writes issued via `Promise.all` could race.
 */
export function sequentialForEach<T>(items: readonly T[], action: (item: T) => Promise<void>): Promise<void> {
  return items.reduce<Promise<void>>((chain, item) => chain.then(() => action(item)), Promise.resolve());
}
