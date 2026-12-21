# CLAUDE.md

Read [`AGENTS.md`](AGENTS.md) first — every binding rule for this repository
(workflow, toolchain absolutes, dependency pinning, test routing, challenge
authoring, commit conventions) lives there and is not repeated here. This file holds
only what is Claude-specific.

## Where the project documents live

- Design spec: `docs/superpowers/specs/2026-08-09-animation-challenges-design.md`.
- Implementation plans: `docs/superpowers/plans/` — numbered execution waves. From
  Plan 02 on, each has a **"Contract for later plans"** section; later work builds against
  that section, not against memory of the plan body.
- `docs/superpowers/` is Prettier-ignored: approved specs and plans are byte-stable
  artifacts. Never reformat or casually edit them. The two sections named below are the
  exception.

## Plan-then-execute workflow

- Work with several tasks starts with a written plan in `docs/superpowers/plans/`, which is
  then carried out task by task.
- Ledger conventions while executing a plan:
  - A defect found in the plan's own text is fixed and recorded in the plan's
    **"Corrections applied during execution"** section.
  - An out-of-scope finding goes under **"Carried forward to later plans"**, naming
    the owning plan. Items assigned to a plan there are binding scope for it.
- Task headings in plans are `## Task N: <title>` — tooling extracts them
  mechanically. Never deviate from that shape, and never put such a heading inside a
  code fence.

Everything else is `AGENTS.md`.
