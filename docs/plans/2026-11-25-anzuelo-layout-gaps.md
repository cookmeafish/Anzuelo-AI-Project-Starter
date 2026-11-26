---
status: open
---
# Plan: the .anzuelo layout, finished in every tool

**Goal:** a project that installs the engine into `.anzuelo/engine` gets every tool working as in a plain project: packs
and library found, git hooks seen as on, pack files and records in `.anzuelo/local`, setup able to pass without editing
the owner's files.

**Why:** a project's first install with this layout (2026-11-25, engine 036ca52) reported the gaps below. Its setup audit
could not pass, and it worked around three of them by hand.

**Confidence:** 7/10. Risk: several tools each resolve paths their own way; the fix is to route them through paths.mjs
(where / whereWrite), and one shared test project in the .anzuelo layout must cover each.

**How to resume:** `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-11-25-anzuelo-layout-gaps.md`.

## Context
- The .anzuelo layout: engine in `.anzuelo/engine` (a git clone of the starter), the project's engine files in
  `.anzuelo/local`, paths resolved by tools/hooks/paths.mjs (where, whereWrite, kind). The trial sample "adopted project
  with the engine in .anzuelo/engine" (tools/trial.mjs) is the place to test each item.
- Done already: `starter.mjs install --dry-run` writes nothing (8f6f223).

## Task 1: packs and library found from the engine
**Files:** tools/packs.mjs, tools/skills.mjs, tools/starter.mjs (link), tools/survey.mjs
- [x] (2026-11-26: starterSources() adds the installed engine right after the project; findPack and findLibrary find it with no link; v2 case in a linked .anzuelo app fails on the old code. The link no longer needs to accept the engine folder) starterSources() looks in `.anzuelo/engine` first; `starter.mjs link` accepts the engine folder; no hand-written
      tools/starter.local.json is needed. Test: in the trial's .anzuelo sample, `packs.mjs list` and `skills.mjs list`
      show the engine's packs and library.
- [x] (2026-11-26: SURVEY_SKIP has .anzuelo; v2 case fails on the old code) survey.mjs counts only the project's own files, never `.anzuelo/`. Test: the sample's survey count excludes it.

## Task 2: git hooks and pack files in the layout
**Files:** tools/fit.mjs, tools/packs.mjs
- [x] fit.mjs gitHooksOn() accepts `.anzuelo/engine/.githooks` (any hooks path the engine's wire.mjs sets). Test: the
      sample reads as on. (2026-11-26: v2 case in an app whose .anzuelo/engine links to the engine: on for the engine's
      hooks, off for another path; fails on the old code)
- [x] (2026-11-26, decided by oversight under the owner's rules, owner may override: in the .anzuelo layout, an established project adopting the engine, a pack's content folders (inbox, outputs, sources, docs/knowledge, docs/specs, docs/releases) are made on first use, never empty at install; a plain project made from the starter keeps its scaffolding, and existing projects keep their folders. v2 case fails on the old code) A pack's records and data folders (docs/knowledge, sources, inbox, outputs, docs/specs, docs/releases) go where
      paths.mjs kind() puts them: the project's content stays in the project, the engine's records in .anzuelo/local.
      Decide per folder with the plan's owner; test the result in the sample.

## Task 3: publish safety and setup
**Files:** tools/hooks/hooks-main.mjs (PERSONAL), tools/hooks/setup.mjs, tools/hooks/names.mjs, the menu reader
- [x] The personal-path pattern skips matches inside a URL (a web path like https://maps.example.gov/portal/home/webmap/ is no home folder).
      Test: a URL with /home/ in its path passes; a real /home/<user>/ path in a doc still flags. (201bca6, first, as
      it blocked a project's setup audit; file:// still flags; the test fails on the old code)
- [x] names() and menu() read docs/names.json and docs/MENU.md through where(), so `.anzuelo/local` copies count. (2026-11-26: namesIn and menuOf fall back to .anzuelo/local/docs when the root has none; v2 case fails on the old code)
- [x] setup.mjs does not flag packs/ and library/ as leftovers when they resolve to the engine's own folders. (2026-11-26: with .anzuelo/engine present, no leftover item and no starter link/keep/remove item; v2 case in a linked .anzuelo app fails on the old code)
- [x] last-session.json is written when setup runs in a helper (sub-agent) too. (2026-11-26: `hooks.mjs begin`, the setup check's own advice, records it as a session start does; v2 case fails on the old code)

## Task 4: proof
- [ ] (2026-11-26: the trial's .anzuelo sample now proves Tasks 1-3 in a real install, one check that fails on the old engine; trial 169/169, v2 480/480, old suite 1744/1744, audit PASS. Left: the two-chain run, after the owner decides on e50aee9) The trial's .anzuelo sample covers each item above; v2 selftest, old suite and trial pass; release.

## Related
- [Engine outside the project](2026-11-07-engine-outside-the-project.md)
