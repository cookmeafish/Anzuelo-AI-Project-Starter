---
status: proposed
---
# Plan: a smaller engine AGENTS.md, every rule kept

**For the owner to decide**, together with the 42-line draft question
([[2026-11-05-engine-v2-agents-draft]]). Nothing here has been done.

**Goal:** every project loads the engine's AGENTS.md (14,971 bytes today) at every session and every helper's start.
Make it about 10 KB, so a project with its own notes fits the 25 KB loaded budget (`alwaysLoadedMaxBytes`, the
engine's own number), without dropping or weakening any rule.

**What must not change:**
- Every hard rule keeps its number, its bold principle and every dated owner principle in it, in the loaded file.
- The three owner rules under the draft question stay word for word until the owner decides: install vetting and
  autonomy (Step 0, item 5) and the acknowledged line (rule 3).
- Every `docs/checks/user-requirements.md` row still finds its rule in the loaded file (`rules-split.mjs --check`).
- The audit's rule sweeps, `docs/checks/rule-enforcement.md` and the v2 self-test's line ceiling still pass.

## Where the bytes are (2026-12-20)
| Part | Bytes | Owner rule under the draft question? |
|---|---|---|
| Hard rule 3 (upset and standing rules) | 1,553 | yes (the acknowledged line) |
| Step 0, item 5 (unclear requests, autonomy, installs) | 1,435 | yes (autonomy, install vetting) |
| How the engine works | 1,102 | no (the session-start note says the same for Claude Code) |
| Hard rule 16 (only what makes it better) | 1,065 | no |
| Hard rule 4 (accuracy) | 1,033 | no |
| Hard rule 9 (GUI screenshot loop, user journey) | 901 | no |
| Enforcement, whatever the agent | 836 | no |
| Hard rule 7 (plain writing) | 810 | no |
| Hard rule 6 (outward actions) | 748 | no |
| Hard rule 8 (the whole request) | 702 | no |
| Hard rule 12 (leave the project current) | 628 | no |
| Hard rule 14 (principles, not examples) | 574 | no |
| Hard rule 18 (only improvements) | 544 | no |
| Everything else | about 3,040 | no |

## Tasks
- [ ] 1. **Keep the principle, move the how-to.** For each rule not under the draft question, the loaded text keeps
  the bold principle, its dated owner lines and any "never"; the procedure detail (which file, which command, the
  lesson's story) moves to the doc that rule already names (rule-enforcement, writing-standards, better-or-worse,
  security, the runbooks). Expected saving: about 3.5 KB. Check: the requirement rows' `--check` gives 0 lost, and
  each moved sentence is found word for word in its new place.
- [ ] 2. **One copy of the engine's how-it-works.** In Claude Code, the session-start note already gives the
  reminder/guard/check summary; AGENTS.md keeps one line and points to the doc for other agents. Saving: about 0.9 KB.
- [ ] 3. **Enforcement in two lines.** Claude Code and Codex wire their hooks themselves; the loaded text keeps the
  "any other agent: `begin`, then `check`" duty and the `.anzuelo/engine/` path note; the rest moves to
  `docs/checks/rule-enforcement.md`. Saving: about 0.5 KB.
- [ ] 4. **Owner review.** The diff goes to the owner rule by rule, old and new side by side, before it ships.
  Nothing from task 1 to 3 is released without the owner's OK. The three draft-question rules change only if the
  owner says so.
- [ ] 5. **Proof.** Audit PASS, the rule sweeps and the v2 self-test pass, `rules-split.mjs --check` 0 lost on the
  starter and on scratch copies of every project, then the release chains once at release time.

**Expected result:** about 10 KB (a third smaller). A project's own notes then get about 15 KB of the 25 KB budget.

**Until then:** a project over the budget because of the engine's share sets `alwaysLoadedMaxBytes` to its measured
total, rounded up to the next KB, with a dated reason in its DECISIONS ("engine rules hold owner rules the owner hasn't
chosen to reword").

## Related
- [[2026-11-05-engine-v2-agents-draft]]: the 42-line draft, the owner's open question.
- `tools/rules-split.mjs` and the audit sweep "always-loaded files stay small".
