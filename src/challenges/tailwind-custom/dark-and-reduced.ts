import type { Challenge } from '@/challenges/types';

const GLOW_THEME = [
  '@theme {',
  '  --animate-glow: glow 1400ms ease-in-out infinite;',
  '',
  '  @keyframes glow {',
  '    0%,',
  '    100% {',
  '      box-shadow: 0 0 0 0 currentColor;',
  '    }',
  '',
  '    50% {',
  '      box-shadow: 0 0 14px 6px currentColor;',
  '    }',
  '  }',
  '}',
  '',
];

const markupWith = (pulseClasses: string): string =>
  [
    '<div class="scene grid size-40 place-items-center">',
    '  <span',
    `    class="pulse ${pulseClasses}"`,
    '    role="img"',
    '    aria-label="Online"',
    '  ></span>',
    '</div>',
    '',
  ].join('\n');

export const challenge: Challenge = {
  id: 'tailwind-custom/dark-and-reduced',
  title: 'A status dot for dark mode and reduced motion',
  categoryId: 'tailwind-custom',
  difficulty: 'advanced',
  tech: ['tailwind', 'css'],
  runtime: 'dom',
  estimatedMinutes: 18,
  tags: ['tailwind', 'dark-mode', 'custom-variant', 'motion-reduce'],
  brief: [
    'The status dot glows sky blue. It ignores two things people can choose: a dark theme and reduced',
    'motion.',
    '',
    '- In dark mode, make the dot and its glow amber. The dark theme here is switched on by a `dark` class',
    '  on an ancestor, **not** by the system setting, so redefine the `dark` variant with `@custom-variant`.',
    '- With reduced motion, stop the glow and show a still ring instead, so the dot keeps its emphasis.',
    '',
    'To see dark mode, add `dark` to the `scene` element and press Run.',
  ].join('\n'),
  goals: [
    'By default the dot and its glow are sky blue, and the glow repeats forever.',
    'Adding the `dark` class to the scene turns the dot and its glow amber, and it keeps glowing.',
    'With reduced motion the glow stops and a still ring takes its place, in light and dark alike.',
  ],
  starter: {
    'index.html': markupWith('size-6 animate-glow rounded-full bg-sky-500 text-sky-500'),
    'theme.css': ['/* Make `dark:` follow a `dark` class on an ancestor. */', '', ...GLOW_THEME].join('\n'),
  },
  solution: {
    'index.html': markupWith(
      'size-6 animate-glow rounded-full bg-sky-500 text-sky-500 motion-reduce:animate-none motion-reduce:ring-4 dark:bg-amber-400 dark:text-amber-400',
    ),
    'theme.css': ['@custom-variant dark (&:where(.dark, .dark *));', '', ...GLOW_THEME].join('\n'),
  },
  explanation: [
    '### Why this works',
    '',
    'By default `dark:` follows the `prefers-color-scheme` media query. `@custom-variant` replaces that',
    'with a selector: match when this element, or any ancestor, has the `dark` class. `:where()` adds no',
    'specificity, so a `dark:` utility is no harder to override than any other.',
    '',
    '### One animation, two colours',
    '',
    'The keyframes never name a colour. They use `currentColor`, which each element resolves from its own',
    '`color`. Changing `text-sky-500` to `text-amber-400` recolours the glow without a second set of',
    'keyframes. The ring needs no colour either, because `ring-4` also falls back to `currentColor`.',
    '',
    '### The pitfall',
    '',
    '`motion-reduce:animate-none` alone would leave a plain dot and lose the emphasis the glow gave it.',
    'Pairing it with a ring replaces the motion with something still. Because colour and motion are',
    'handled by separate variants, all four combinations work without writing any of them out.',
  ].join('\n'),
  gradeMode: 'auto',
  hints: [
    'Treat the two preferences separately: one set of classes for colour, another for motion.',
    'In the stylesheet: `@custom-variant dark (&:where(.dark, .dark *));`. The glow uses `currentColor`, so `dark:` needs to change the text colour as well as the background.',
    'Add `dark:bg-amber-400 dark:text-amber-400 motion-reduce:animate-none motion-reduce:ring-4` to the dot.',
  ],
  relatedIds: ['tailwind-custom/theme-pulse', 'tailwind-basics/motion-safe-variants'],
};
