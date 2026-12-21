import type { Challenge } from '@/challenges/types';

const KEYFRAMES = [
  '@keyframes pop-in {',
  '  from {',
  '    opacity: 0;',
  '    transform: scale(0.8);',
  '  }',
  '',
  '  to {',
  '    opacity: 1;',
  '    transform: scale(1);',
  '  }',
  '}',
  '',
];

const markupWith = (extraClass: string): string =>
  [
    '<div class="flex items-center gap-6">',
    `  <div class="toast${extraClass} rounded-lg bg-slate-900 px-4 py-3 text-white" role="status">Saved</div>`,
    `  <span class="badge${extraClass} rounded-full bg-rose-500 px-3 py-1 text-white">3 new</span>`,
    '</div>',
    '',
  ].join('\n');

export const challenge: Challenge = {
  id: 'tailwind-custom/enter-exit-utility',
  title: 'One entrance, many elements, with @utility',
  categoryId: 'tailwind-custom',
  difficulty: 'advanced',
  tech: ['tailwind', 'css'],
  runtime: 'dom',
  estimatedMinutes: 15,
  tags: ['tailwind', 'utility', 'reuse', 'keyframes'],
  brief: [
    'A toast and a badge pop in with the same animation, because someone pasted the same declaration',
    'into two rules. The next component will need a third copy, and one day the copies will disagree.',
    '',
    'Define the entrance once, as a custom utility named `pop-in`, using `@utility`. Then put the class',
    'on both elements and delete the copies.',
  ].join('\n'),
  goals: [
    'The entrance is defined once, as `@utility pop-in`.',
    'The toast and the badge both carry the `pop-in` class.',
    'Both play the `pop-in` keyframes for 400ms and stay fully visible afterwards.',
  ],
  starter: {
    'styles.css': [
      ...KEYFRAMES,
      '.toast {',
      '  animation: pop-in 400ms ease-out both;',
      '}',
      '',
      '.badge {',
      '  animation: pop-in 400ms ease-out both;',
      '}',
      '',
    ].join('\n'),
    'index.html': markupWith(''),
  },
  solution: {
    'styles.css': [...KEYFRAMES, '@utility pop-in {', '  animation: pop-in 400ms ease-out both;', '}', ''].join('\n'),
    'index.html': markupWith(' pop-in'),
  },
  explanation: [
    '### Why this works',
    '',
    '`@utility` registers a class with Tailwind itself. It lands in the utilities layer beside the',
    'built-in classes, is generated only when something uses it, and works with every variant. You can now',
    'write `hover:pop-in`, `md:pop-in` or `motion-safe:pop-in` without defining anything more.',
    '',
    '### Why not a plain `.pop-in` class?',
    '',
    'A plain class would remove the duplication, but Tailwind would not know it exists. Variants are',
    'only generated for utilities it knows about, so `motion-safe:pop-in` would silently do nothing.',
    '',
    '### `@utility` or an `--animate-*` token?',
    '',
    'When the entrance is a single `animation` value, the token from `tailwind-custom/theme-pulse` is',
    'shorter. Choose `@utility` when the effect needs more than one declaration, for example an',
    '`animation` together with a `transform-origin`. The matching exit is a second utility built the same',
    'way. `tailwind-custom/data-attribute-tokens` pairs an entrance with an exit.',
  ].join('\n'),
  gradeMode: 'auto',
  hints: [
    'Tailwind v4 lets you add your own utility class from CSS. It takes a name and a block of declarations.',
    'The shape is `@utility name { … }`, at the top level of the stylesheet. Then use `name` as a class.',
    'Write `@utility pop-in { animation: pop-in 400ms ease-out both; }`, delete the two old rules, and add `pop-in` to both elements.',
  ],
  relatedIds: ['tailwind-custom/arbitrary-delays'],
};
