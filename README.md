# Animation Challenges

A practice app of 123 code challenges covering CSS animation, Tailwind,
[motion](https://motion.dev), and JS/TS animation techniques. You edit code in the
browser; your solution runs in a sandboxed iframe; a grader inspects real animation
state — computed styles, Web Animations API introspection, a virtual-clock
`requestAnimationFrame` — and reports per-goal results with teaching hints. Progress
lives in `localStorage`, with an optional JSON Server mirror.

The app is offline by construction: no CDN, no runtime network dependency. React,
ReactDOM, and motion are pre-bundled at build time and served from the app itself,
including inside the sandbox.

## Prerequisites

- **Node.js 24.18.0** — pinned in `.nvmrc` (`nvm use` / `fnm use` picks it up).
- **pnpm 11.21.0 via corepack** — run `corepack enable` once; the `packageManager`
  field in `package.json` selects the exact pnpm version.
- **Playwright's Chromium** — a one-time install per clone, see below.

## Install

```bash
git clone https://github.com/braveneworg/animation-challenges.git
cd animation-challenges
corepack enable
pnpm install
pnpm exec playwright install chromium
```

`pnpm install` also sets up the git hooks. Run it in every new worktree as well: without
it, that worktree has no hooks, and git runs none without telling you.

The Chromium install is not optional: the `browser` and `catalog` test projects run in
real Chromium, and nothing installs the browser automatically — `pnpm verify` fails
without it. There is deliberately no `postinstall` hook for this; it would tax every
install to fix a once-per-clone problem.

## Running the app

```bash
pnpm dev
```

This starts two things: the app at <http://localhost:5174>, and a local
[JSON Server](https://github.com/typicode/json-server) at `http://localhost:3002`. Both
ports are fixed, because the sibling challenge apps use the usual ones. If a port is
taken, the command fails instead of moving, since saved progress belongs to the address.
If one of the two stops, the other stops as well.

- Everything is saved in the browser first, in `localStorage`. Progress, attempts, notes and
  the profile are also copied to the JSON Server, into `server/db.json`. Settings and code
  drafts stay in the browser.
- To run the app alone, use `pnpm exec vite`. It stays fully usable without the server.
- Settings → **API base URL** says where the copy goes. Clear the field to turn it off.
- Every change is sent to the server at once. When the app starts, and when the browser comes
  back online, the two are compared in both directions: what the server missed is sent, and
  what only the server has is added to the browser.

> **Note:** JSON Server listens on every network interface, and version 1.0.0-beta.15
> ignores its `--host` option. While `pnpm dev` or `pnpm server` runs, others on your
> network can read and change your saved progress.

The server does not notice changes that something else makes to `server/db.json`, and
overwrites them. Stop it before you edit that file or seed the database.

Seeding the mirror database:

```bash
pnpm seed        # overwrite server/db.json: deterministic profile, empty progress
pnpm seed --demo # additionally: four failed sample attempts and one 'attempted'
                 # record for css-transitions/hover-lift — never a pre-solved challenge
```

## Building and deploying

```bash
pnpm build   # tsc -b, then Vite builds both entries (app + sandbox) into dist/
pnpm preview # serve the production build locally
```

**The built app must be served over http(s) — never opened from `file://`.** The
sandbox links your code into blob-URL modules; under `file://` those get an opaque
origin and every bare import fails with `Failed to fetch dynamically imported module`.
`pnpm preview` is the quickest way to run a build. It has an address of its own, so the browser
keeps separate progress for it.

Any static file host works. Two routing requirements: unknown paths must fall back to
`/index.html` (so SPA deep links like `/challenges/css-transitions/hover-lift`
resolve), and `/sandbox.html` must be served as a real file, not swallowed by that
fallback.

Grading is developed and verified against Chromium; Chrome-family browsers are the
reference environment.

## Scripts

| Script                 | What it does                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`             | The app at `http://localhost:5174` and the progress server at `http://localhost:3002`, together.                   |
| `pnpm build`           | Type-check (`tsc -b`), then a production build of both entries into `dist/`.                                       |
| `pnpm preview`         | Serve `dist/` locally over http.                                                                                   |
| `pnpm server`          | Seed `server/db.json` if missing, then serve the JSON Server mirror at `http://localhost:3002` (CORS on).          |
| `pnpm seed`            | Regenerate `server/db.json` deterministically; `--demo` adds sample failed attempts.                               |
| `pnpm typecheck`       | `tsc -b` across all project references.                                                                            |
| `pnpm lint`            | oxlint with type-aware rules.                                                                                      |
| `pnpm lint:fix`        | Same, applying safe fixes.                                                                                         |
| `pnpm lint:no-disable` | Fails on any `oxlint-disable`, `eslint-disable`, `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck` in linted code. |
| `pnpm format`          | Prettier, write mode.                                                                                              |
| `pnpm format:check`    | Prettier, check mode.                                                                                              |
| `pnpm test`            | Vitest `unit` + `browser` projects.                                                                                |
| `pnpm test:unit`       | Node-environment tests only.                                                                                       |
| `pnpm test:browser`    | Real-Chromium tests only.                                                                                          |
| `pnpm test:catalog`    | The content gate: every challenge transpiles; with a grader, every solution passes and every starter fails.        |
| `pnpm test:scripts`    | `node --test` over `scripts/*.test.mjs`.                                                                           |
| `pnpm verify`          | The whole gate: typecheck, lint, no-disable check, format check, all Vitest projects, script tests.                |
| `pnpm prepare`         | Sets up the git hooks. `pnpm install` runs it for you.                                                             |

## Testing

The test file name IS the environment switch:

| Pattern                                         | Vitest project    | Environment                     |
| ----------------------------------------------- | ----------------- | ------------------------------- |
| `src/**/*.test.{ts,tsx}`, `server/**/*.test.ts` | `unit`            | Node                            |
| `src/**/*.browser.test.{ts,tsx}`                | `browser`         | Real Chromium (Playwright)      |
| `src/**/*.catalog.test.{ts,tsx}`                | `catalog`         | Real Chromium, 60s/test ceiling |
| `scripts/*.test.mjs`                            | — (`node --test`) | Node                            |

`pnpm test` runs `unit` + `browser`. The `catalog` project is excluded from it and runs
via `pnpm test:catalog` (and inside `pnpm verify`): for every challenge in the registry
it proves that the starter and solution transpile. For every challenge with a grader, it also
proves that the reference solution passes with zero failing assertions, and that the starter
genuinely fails. That takes about a minute and a half on a fast laptop.

Every push runs `pnpm verify` first — see [`AGENTS.md`](AGENTS.md) for the full
contribution rules.

## Project structure

```
index.html        the app entry
sandbox.html      second Vite entry: the sandboxed execution frame
src/
  app/            providers, router, layout, theme, repository + sync wiring
  features/       one directory per screen: catalog/ workspace/ progress/ settings/
  components/ui/  shadcn-style primitives
  challenges/     the content: categories, schema, registry, one typed module per
                  challenge (<category>/<slug>.ts) + its grader (<slug>.grade.ts)
  runner/         host side: transpile worker, module graph, iframe protocol, run-grade
  sandbox/        frame side: harness, virtual clock, GradeContext, vendor modules
  data/           records, repositories (local / http / mirrored), queries, storage
  stores/         zustand stores (workspace, settings)
  lib/            small utilities
  test/           browser-test setup and harnesses
server/           JSON Server seed scripts (db.json is generated, not committed)
scripts/          repo gate scripts (banned comments, hooks, ports)
.husky/           git hooks
docs/superpowers/ design spec and implementation plans
```

## The challenge catalog

- **123 challenges across 22 categories** — from CSS transitions and keyframes
  through Tailwind, WAAPI, rAF tweening, spring physics, scroll-driven animation,
  motion, SVG, view transitions, performance, and accessibility. The size of each
  category is fixed in `src/challenges/categories.ts`, and a test checks it.
- **Six cross-category series** — the same effect implemented in different stacks
  (for example `bounce-in` in CSS keyframes, WAAPI, and motion) so techniques can be
  compared directly.
- **Tiered grading** — each challenge declares its `gradeMode`:
  - `auto` — programmatic assertions check every goal.
  - `rubric` — you self-assess a structured checklist beside the live target; used
    where the requirement is perceptual.
  - `hybrid` — assertions check what is machine-checkable and a rubric covers the
    rest; a pass requires both.

  Every result shows which mode graded it, so "solved" never overclaims.

- **Difficulty tiers** — `novice`, `intermediate`, `advanced`, `expert`.

Progress semantics worth knowing:

- Hints and the solution spoiler never gate anything. Viewing the solution before your
  first passing submit marks the solve "assisted" rather than "clean" — a badge, not a
  lock. Revealing hints never downgrades a solve.
- The grader timeout is configurable in Settings (1000–30000 ms); a
  challenge's own `graderTimeoutMs` always wins over the setting.
- **Reset progress** (Settings) deletes progress, attempts, notes, and profile in this
  browser, and progress, attempts, and notes on the JSON Server that is set there. Your
  settings and code drafts survive it. If the server does not answer, only the browser is
  cleared, and the page says so: start the server and reset once more. Another browser that
  has the same progress keeps it, and sends it back to the server at its next start.

## Editor notes

- **Tab moves focus out of the editor.** That is deliberate keyboard-accessibility
  behaviour, not a bug. Indent with `Mod-]` / `Mod-[` (Cmd on macOS, Ctrl elsewhere) or
  the toolbar.
- On mobile, a symbol toolbar above the keyboard provides `{ } ( ) : ; => %` and an
  indent key.

## Adding a challenge

Drop `src/challenges/<category>/<slug>.ts` (exporting a `challenge` object) plus a
`<slug>.grade.ts` grader for `auto`/`hybrid` challenges — the registry, catalog,
routes, and progress tracking pick it up with **zero UI changes**. Then make
`pnpm test:catalog` pass: it mechanically rejects a challenge whose goals contradict
its solution.

The integrity suite pins the catalog to the planned counts in
`src/challenges/categories.ts` (and `series.ts`) — adding or removing a challenge fails the
suite **by design**. [`AGENTS.md`](AGENTS.md) lists the numbers that have to change with it.

The binding authoring rules — goals are grader inputs, starters must genuinely fail,
timing determinism — live in [`AGENTS.md`](AGENTS.md).

## License

MIT — see [`LICENSE`](LICENSE).
