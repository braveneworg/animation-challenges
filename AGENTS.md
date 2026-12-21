# AGENTS.md

Governance for anyone — human or agent — contributing to this repository.
`CLAUDE.md` defers here for everything that is not Claude-specific. `README.md`
covers install and day-to-day usage; this file covers the rules that gate a merge.
`GLOSSARY.md` defines the terms, and `docs/adr/` holds decisions that are hard to undo.

## Workflow

- Work in a git worktree branched off `main`; never commit directly to `main`.
  Remove the worktree after its branch merges.
- **Run `pnpm install` in every new worktree.** It creates `.husky/_`. Without that folder
  git runs no hooks there, and says nothing about it.
- The git hooks do the checking. Never bypass them.
  - `pre-commit` refuses commits to `main`, scans for secrets if `gitleaks` is installed,
    formats and lints the staged files, and runs the type check if a TypeScript file is
    among them. It runs no tests.
  - `commit-msg` checks the message with commitlint.
  - `pre-push` refuses pushes to `main` and runs `pnpm verify`: types, type-aware lint, the
    banned comments, the Prettier check, all Vitest projects (including the catalog gate),
    and the script tests.
- TDD is the default: write the failing test, watch it fail, then implement. Every
  feature and bug fix ships with tests.
- **Mutation-check culture:** a test that guards key behaviour must be shown to fail
  when that behaviour breaks — break it once, capture the red run, restore. A test
  that cannot fail is a defect.
- Commits are Conventional Commits, atomic, without gitmoji. Lines in the body have at most
  100 characters. No AI attribution and no `Co-authored-by` lines.

## Toolchain absolutes (mechanically enforced — when a rule fires, change the code)

- **No `any`.** `typescript/no-explicit-any` is an error.
- **No lint-disable comments in any spelling** — `oxlint-disable`, `eslint-disable`.
  Enforced by `pnpm lint:no-disable` (`scripts/check-no-disable.mjs`), which scans every extension
  oxlint lints (`.ts .tsx .css .js .mjs .cjs .mts .cts .jsx .html`). `.md` is
  deliberately excluded, which is why this file can quote the markers.
- **No new `.oxlintrc.json` `overrides` that switch a rule off.** No script checks this, so
  look for it in review. There are two, for `src/runner/loop-guard.test.ts` and for
  `PaneSplitter.tsx`, each for a single rule.
- **No `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`.** They suppress the type system
  exactly as a disable comment suppresses the linter, and the same gate
  (`pnpm lint:no-disable`) bans them; the `.md` exemption above covers quoting them in
  documentation. If type-level testing (expect-type style) is ever adopted, this ban
  is the decision to revisit — record the exception here, do not silently carve it
  out.
- **No unsafe type assertions.** `typescript/no-unsafe-type-assertion` is on: no
  `as X` on values you don't control. Narrow `unknown` with `in`/`typeof` checks —
  `src/challenges/registry.ts` is the exemplar.
- **`exactOptionalPropertyTypes` is on.** Every optional property is declared
  `prop?: T | undefined`.
- **No `await` inside `for`/`while`** — `no-await-in-loop` is an error repo-wide.
  Sequential awaits use `forEachStep` from `src/sandbox/sequence.ts` (re-exported by
  `src/sandbox/grader-utils.ts`).
- **`vitest/no-conditional-expect`:** never `if (cond) { expect(...) }` — use a
  throwing, type-narrowing assertion helper instead.
- **`typescript/no-floating-promises`:** handle every promise; `node:test` `test()`
  calls take a `void` prefix.
- **No `baseUrl` in any tsconfig** (TypeScript 7 removed it); the `@/*` alias comes
  from `paths` alone.
- **Tailwind is v4, CSS-first.** Tokens live in `src/index.css` under `@theme`. No
  `tailwind.config.js` exists and none may be created.
- **Prettier settles style** (printWidth 120, single quotes, trailing commas,
  semicolons, import sorting). Repo-root markdown is formatted; `docs/superpowers/`
  is Prettier-ignored on purpose — approved specs and plans stay byte-stable; never
  reformat them.

## Size

- **Modules stay under 250 lines,** aiming for 200. The count includes tests. Documents may
  have 500. No script checks this, so look at it before you commit.

## Dependencies

- The package manager is pnpm 11.21.0 via corepack, exclusively. Never `npm install`
  or `yarn`.
- Every dependency is pinned exactly — no `^`, no `~`.
- pnpm enforces `minimumReleaseAge`, so a freshly published version may be
  uninstallable. Before pinning, check `pnpm view <pkg> time --json` and pick the
  newest version at least a few days old. If `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`
  fires, step back to the newest passing version and pin that. **Never** keep a
  generated `pnpm-workspace.yaml` and never add `minimumReleaseAgeExclude` — both
  silently disable the supply-chain gate.

## Tests

The file name routes the test — there is no other switch:

| Pattern                                         | Project           | Environment                     |
| ----------------------------------------------- | ----------------- | ------------------------------- |
| `src/**/*.test.{ts,tsx}`, `server/**/*.test.ts` | `unit`            | Node                            |
| `src/**/*.browser.test.{ts,tsx}`                | `browser`         | Real Chromium (Playwright)      |
| `src/**/*.catalog.test.{ts,tsx}`                | `catalog`         | Real Chromium, 60s/test ceiling |
| `scripts/*.test.mjs`                            | — (`node --test`) | Node                            |

- A test file outside those globs does not run. If you add one, wire it into
  `pnpm verify` **and** prove it can fail before trusting it.
- `vitest.config.ts` merges `vite.config.ts` — add Vite settings in `vite.config.ts`
  only; they reach tests automatically.
- The `browser` project loads `src/test/setup.browser.ts`, which registers a global
  `afterEach(cleanup)` for React Testing Library — browser tests must NOT add their
  own. The `unit` and `catalog` projects do not load it.
- Never write the number of challenges into a test, or "only challenge X exists". Take it
  from `challengeRegistry.challenges.length`.
- `src/challenges/catalog-integrity.test.ts` requires every category and every series to have
  exactly its planned size, 123 challenges in all. To add one, change these in the same commit:
  - `plannedCount` in `src/challenges/categories.ts`, and `plannedMembers` in `series.ts` if it
    joins a series
  - the planned total in `taxonomy.test.ts` and `integrity.test.ts` (both in
    `src/challenges/`), and in `src/features/progress/dashboard-selectors.test.ts`
  - the totals in `README.md`

## Challenge authoring

The full authoring manual is the **"Contract for later plans"** section of
`docs/superpowers/plans/2026-08-10-03-vertical-slice.md` — per-pattern grader
exemplars, epsilon tables, timing rules. Patterns added at scale — instrumentation,
API-wrapping, presence proofs, FLIP geometry, and the sanctioned raw escapes — live
in the **"Contract for later plans"** of
`docs/superpowers/plans/2026-08-10-06-content.md`. Read both before authoring. The
load-bearing rules:

- One module per challenge: `src/challenges/<category>/<slug>.ts` exporting
  `export const challenge: Challenge`. Its grader lives beside it as
  `<slug>.grade.ts`, exporting
  `export async function grade(ctx: GradeContext): Promise<void>`. The registry and
  the sandbox collect both automatically — there is no wiring step.
- `gradeMode` `auto`/`hybrid` ⇔ a grader file exists; `rubric` ⇔ no grader file.
  `pnpm test:catalog` fails on any mismatch.
- **Goals are grader inputs, not prose.** Every goal must be literally true of the
  reference solution; every auto-checkable goal maps to at least one assertion; a
  number stated in a goal is the number the grader asserts. Perceptual-only goals
  belong in `rubric`, never as unassertable auto goals.
- The catalog gate is the merge bar: starter and solution both transpile; the
  solution passes its grader with zero failing assertions, no throw, no timeout; the
  starter fails. A `rubric` challenge has no grader, so only the first part applies. Content merges only when `pnpm test:catalog`
  is green.
- Starters must genuinely fail — and the best starters partially work, so the failing
  assertions teach exactly the missing concept.
- Every assertion's `hint` is mandatory teaching material: name the property,
  utility, or API that fixes the failure.
- Never string-compare a computed `transform` — use `ctx.matrix(el)` and component
  epsilons. Never depend on `setTimeout`/`setInterval` for graded animation — the
  virtual clock does not patch timers.
- `ctx.time.stepFrames` moves only `requestAnimationFrame`, `performance.now()` and `Date.now()`. CSS
  animations, transitions and `element.animate()` go on in real time. For code that uses
  both, as motion does, step them together with `syncedFrames` from
  `src/sandbox/synced-frames.ts`.
- Try wrong and unusual answers before you call a grader done. It has to reject a
  plausible wrong solution for each goal, and accept a right one that is written in
  another way.
- Never place helper modules inside category directories (the registry glob would
  validate them as challenges). Shared grader helpers go in
  `src/sandbox/`: `grader-utils.ts` for small ones, and a module of its own, with tests,
  for anything larger.
