# Overseer setup: journey walk and judge (2026-12-14)

Plan: [2026-12-14-overseer-setup](../../../docs/plans/2026-12-14-overseer-setup.md), Task 6. Both reviewers were fresh
agents that had not seen the code or the plan. The walk ran on a copy of the starter with `--dry-run`, so no tmux or
Claude session was launched.

## Journey walk (first-time user, 2 projects: one existing, one new and empty)

| Step | Result | Fix |
|---|---|---|
| README entry, guide | PASS | |
| `new-project.mjs`, then `packs.mjs install overseer` | PASS | |
| `add` | FAIL: wrote despite `--dry-run`; took a missing folder and a folder already listed; kept relative paths | `add` checks all three, stores absolute paths, honours `--dry-run`, and prints the `new-project.mjs` command for a folder without the starter |
| `start --dry-run` | PASS with a caveat: "started X" wording; wrote session ids | `--dry-run` writes nothing and says "would start" |
| `reopen` after a dry run | FAIL: would resume made-up ids | fixed by the item above |
| `list`, `stop`, `checkin`, `check.mjs` | PASS; `checkin` exited 0 with no overseer | `checkin` exits 1 then |
| Project sessions find the coordinator | FAIL: prompts said "the coordinator's SHARED-FACTS.md" with no path | the first prompt names the coordinator folder, its files and the window's approval file; `--add-dir` to the coordinator |
| Docs agree | FAIL: `add NAME FOLDER PROMPT` vs `add NAME FOLDER`; "ListAgents" unexplained; step 3 didn't say where to run | `[PROMPT]` optional in both; status by `list` and `peek`; "In ~/overseer" |

## Judge: "is this what a user would want?"

First verdict: NOT YET. Failures, and what was done:

1. `stop` and `checkin` typed text and Enter into a session even while it showed a permission prompt, where Enter picks
   the highlighted answer: an approval the user never gave. Fixed: both read the screen first and skip a session
   waiting on a prompt, saying so; a test with a prompt on screen failed before the fix (3 checks) and passes after.
2. The fresh queue and shared facts held "(example)" items that the first check-in would report as real. Fixed: they
   ship as "(none)", the format sits in a comment, and `check.mjs` lists any "(example)" item left in.
3. The status tools named in the prompts may not exist in every Claude Code. Fixed: `sessions.mjs list` and a new
   read-only `peek` are the main way; other tools only "if your Claude Code has them".
4. A phrase in approvals/README.md assumed a button from one particular setup. Removed.
5. The hourly check-in listed Working on every hour and ran at full rate when all was idle. Fixed: Working on only when
   its order changed; every 3 hours after 2 idle check-ins, hourly again once a session works.
6. Step 3 of the guide was hard to read. Rewritten.

Good, per the judge: restarts are clean (ids under a lock, panes by id, only its own windows); no approval can come from
a file; short, plain writing with costs up front.

Tests: tools/starter/overseer-sessions-test.mjs (31 checks) and overseer-check-test.mjs, both run by the v2 self-test.
