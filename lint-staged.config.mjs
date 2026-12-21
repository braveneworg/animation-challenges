/**
 * lint-staged appends the staged file names to each command. Given file names, `tsc` ignores
 * tsconfig.json, so the type check is a function entry, which runs without them.
 */
export default {
  '*.{ts,tsx}': [() => 'pnpm typecheck', 'oxlint --type-aware', 'prettier --write'],
  '*.{js,mjs}': ['oxlint --type-aware', 'prettier --write'],
  '*.{css,html,json,md}': 'prettier --write',
};
