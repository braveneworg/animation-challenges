// Pictographs shown in colour by default (✨), or made so by a variation selector (♻️), and shortcodes (:bug:).
const GITMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|:[a-z][a-z0-9_+-]*:/u;

/** Plain Conventional Commits. Unlike some sibling repositories, this one does not use gitmoji. */
export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'header-no-emoji': ({ header }) => [!GITMOJI.test(header ?? ''), 'header must not contain an emoji'],
      },
    },
  ],
  rules: {
    'header-no-emoji': [2, 'always'],
    // Subjects here often open with a proper name, such as CodeMirror or JSON Server.
    'subject-case': [0],
  },
};
