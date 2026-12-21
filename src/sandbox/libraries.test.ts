import { expect, test } from 'vitest';

import { librariesOf } from '@/sandbox/libraries';

const at = (specifier: string): { specifier: string; start: number; end: number } => ({ specifier, start: 0, end: 0 });

test('lists each package once and leaves out the files of the submission', () => {
  const modules = [{ imports: [at('react'), at('./use-thing')] }, { imports: [at('react'), at('motion/react')] }];
  expect(librariesOf(modules)).toEqual(['react', 'motion/react']);
});
