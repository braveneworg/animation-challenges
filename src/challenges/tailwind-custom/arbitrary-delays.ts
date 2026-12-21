import type { Challenge } from '@/challenges/types';

const THEME_CSS = [
  '@theme {',
  '  --animate-fade-rise: fade-rise 500ms ease-out both;',
  '',
  '  @keyframes fade-rise {',
  '    from {',
  '      opacity: 0;',
  '      transform: translateY(12px);',
  '    }',
  '',
  '    to {',
  '      opacity: 1;',
  '      transform: translateY(0);',
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const listWith = (itemClasses: string): string =>
  [
    '<ul class="w-64 space-y-2">',
    `  <li class="${itemClasses}" style="--i: 0">Design</li>`,
    `  <li class="${itemClasses}" style="--i: 1">Build</li>`,
    `  <li class="${itemClasses}" style="--i: 2">Ship</li>`,
    '</ul>',
    '',
  ].join('\n');

const ITEM_CLASSES = 'item animate-fade-rise rounded-md bg-white p-3 shadow';

export const challenge: Challenge = {
  id: 'tailwind-custom/arbitrary-delays',
  title: 'Per-item delay from a CSS variable',
  categoryId: 'tailwind-custom',
  difficulty: 'intermediate',
  tech: ['tailwind', 'css'],
  runtime: 'dom',
  estimatedMinutes: 10,
  tags: ['tailwind', 'arbitrary-values', 'css-variables', 'animation-delay'],
  brief: [
    'All three items rise in together. They would read better one after another.',
    '',
    'Each item already carries its position in an inline variable, `--i`. Add **one** arbitrary-property',
    'class, the same on every item, that turns `--i` into a delay of 120ms per step. The stylesheet does',
    'not need to change.',
  ].join('\n'),
  goals: [
    'Every item plays the `fade-rise` entrance.',
    'The items start 0ms, 120ms and 240ms in: 120ms for each step of `--i`.',
    'All three items carry exactly the same classes; only the inline `--i` differs.',
    'Every item ends fully visible.',
  ],
  starter: { 'index.html': listWith(ITEM_CLASSES), 'theme.css': THEME_CSS },
  solution: {
    'index.html': listWith(`${ITEM_CLASSES} [animation-delay:calc(var(--i)*120ms)]`),
    'theme.css': THEME_CSS,
  },
  explanation: [
    '### Why this works',
    '',
    'Square brackets let a class hold any CSS declaration. `[animation-delay:calc(var(--i)*120ms)]`',
    'compiles to exactly that declaration, once. The browser works out `var(--i)` separately on each',
    'element, so one rule gives three different delays.',
    '',
    '### The pitfall',
    '',
    'Building the class from data, such as `` `[animation-delay:${i * 120}ms]` ``, breaks in a normal build.',
    'Tailwind finds classes by reading your source as text, so it never sees one that only exists at run',
    'time. (This sandbox runs Tailwind in the browser, where it does work, which hides the problem.) Pass',
    'the *value* through a variable and keep the *class* constant.',
    '',
    '### Why `both` matters here',
    '',
    'During its delay an animation has not started, so without a backwards fill the later items would',
    'show at full opacity and then blink out when their turn came. The `both` in the theme token holds',
    'the first keyframe through the delay.',
    '',
    'A class name cannot contain a space, which is why the `calc()` is written without any. Tailwind puts',
    'spaces back around the operators when it generates the CSS.',
  ].join('\n'),
  gradeMode: 'auto',
  hints: [
    'The items differ only by `--i`. You need one declaration that reads it.',
    'An arbitrary property is written `[property:value]`. The property here is `animation-delay`.',
    'Add `[animation-delay:calc(var(--i)*120ms)]` to each `<li>`.',
  ],
  relatedIds: ['tailwind-custom/theme-pulse'],
};
