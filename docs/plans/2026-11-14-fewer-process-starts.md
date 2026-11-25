---
status: paused - its cause (Windows kernel leak from process starts) doesn't occur on Linux; slab 428->430 MB across today's two-chain runs; reopen if the owner returns to Windows or hook speed misses budget. Stop hook on real project turns on Linux (2026-11-24, 131 stops in 5 projects, the host's own timing): median 128 ms, p90 392 ms, against the 1000 ms budget (hookBudgetMs), so the speed parts need no reopening
---
# Plan: fewer process starts (leak 1b)

**Goal:** the release chain and everyday hooks start as few programs as they can, so the kernel pool stops growing
with each chain.

**Why:** on this machine every start of a program from outside System32 (node.exe, git.exe) leaves one File object
and one D2d allocation in the kernel that only a restart frees (measured 2026-11-14, tools/starter/STATUS.md 1b).
A chain started about 40,000 counted programs; the pool held 6.2M File objects (2.37 GB nonpaged) two days after
boot. Which kernel component keeps them (the anti-cheat driver or Defender's scan) is the user's to test; this plan
cuts what is ours.

**Confidence:** 8/10. Risk: running hooks in the test process instead of a child changes what the tests prove, so a
few tests keep the real entry path.

**How to resume:** `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-11-14-fewer-process-starts.md`.

## Context
Counted with a `--require` preload that logs every child process (scratch count-spawns.cjs), per suite, one pass:

| Suite | node processes | spawn calls | top commands |
|---|---|---|---|
| v2 selftest | 414 | 1,889 | git show 629, git log 245, node (test copies) 208 |
| v2-sweep | 18,610 | 26,071 | node --check 13,811, node (test copies) 3,794, git log 1,377, git check-ignore 1,350 |
| old suite | 8,349 | 12,319 | node --check 4,339, node (test copies) 3,012, git check-ignore 1,349 |

Hooks per event in a fresh project (engine in .anzuelo/): session 2 git, prompt 0, pretool 0, posttool 0, stop 0.

## Checks for this project
- `node tools/hooks/v2/selftest.mjs` (ALL PASS), `node tools/hooks/selfcheck.mjs` (ALL PASS), `node tools/audit.mjs`.

## Task 1: the audit's syntax check in one process
**Files:** tools/audit.mjs
- [x] "tools compile" parses every script in one child (vm.SourceTextModule for modules, vm.Script for .cjs), never
      one `node --check` per file (122 starts per audit, about 18,000 per chain). It catches the same errors.
- [x] Test: the audit fails on a broken module and a broken .cjs, passes on clean ones, and starts no `node --check`
      (selfcheck, audit-compile: the old code started 143 for one audit; 1735/1735 with the fix).

## Task 2: a process budget per hook event, enforced
**Files:** tools/hooks/v2/selftest.mjs
- [x] A test counts the programs each hook event starts (descendants too) and fails over budget: pretool and posttool
      0, prompt 1 (its detached turn-start snapshot), session 2, stop 4 (selfcheck, process-budget). Measured in a
      starter copy: session 1 git, prompt 1 node, pretool/posttool 0, stop 4 git (ls-files, status, log, ls-tree).
- [x] Stop down from 5 git calls to 3 in a git repository: one status read gives tracked and unchanged (was ls-files
      plus status), git's log only after a commit this turn (`.git/logs/HEAD` time), HEAD's file list read once a Stop
      (end.mjs had three readers). The third is the name sync's read of committed files. The test runs in a real
      repository and waits for the prompt's detached snapshot (its starts were counted under the next event).
      Budgets: session 3, prompt 4, pretool/posttool 0, stop 3; the old Stop code fails it with 5.
- [x] The turn-start snapshot's 3 git calls (diff, ls-files, hash-object) are 2: one status read lists the changed
      and untracked files. Not 1: the snapshot needs each file's working-tree hash as git makes it, and with line-ending
      conversion on (autocrlf) only git's own hash-object matches the later reads. Prompt budget 3; the old code fails
      with 4 (the test now starts the turn with an uncommitted file, as real turns have).
- [ ] Session start's 3 git calls (ls-files -oi, check-ignore --stdin, config core.hooksPath): core.hooksPath stays
      git's own answer (a direct read misses the system config, includes and worktree config: Oversight, 2026-11-14;
      tried and reverted). Left: merge the two ignored-file reads, if both are needed at every session start.

## Task 3: the suites start fewer programs
**Files:** tools/starter/v2-sweep.mjs, tools/hooks/selfcheck.mjs, tools/hooks/v2/selftest.mjs
- [ ] Recount after Task 1, then cut the largest remaining source: hooks run in-process per test file where the
      test does not need a real start, with a few tests that keep the real entry path (a node start per hook).
- [ ] git calls repeated with the same arguments in one process are cached (check-ignore, rev-parse, ls-files).
- [ ] Design (2026-11-15, for oversight's OK before building): the old suite's scenarios all reach the hooks through one
      function, run() in tools/hooks/selfcheck.mjs, which starts a node process per hook call; the v2 sweep reuses it.
      Together about 40k of a release's ~60k starts. Replace it with a worker thread per call: a worker has its own
      module instances and env and starts no program (no kernel File/D2d record). Needed: a small runner that gives the
      hook its input, captures its output and exit code through shared memory so run() stays synchronous, and sets the
      project root by ANZUELO_ROOT (a worker cannot change the working folder). A tagged set of scenarios keeps the
      real node start, so the host's entry path stays tested. Proof: per-step pool-tag counts over 2+ chains, the
      suites' pass counts unchanged, and the worker and real-start results equal on a sample of 50 scenarios.

## Task 5: the Stop's health check in a large project (opened 2026-11-24, on Linux; the reason this plan's speed part reopens)
Measured: the slowest Stop on real Linux turns took 4,597 ms (budget 1,000), all of the top ones in one project with
18,738 tracked files. Timed with the engine's own step timing (no state written): the end check took 270 ms; the health
check (v2/lib.mjs healthGaps, a full `tools/audit.mjs`) took 3,606 ms. The turn's own calls had changed structure
files (a plan, a check under docs/checks/), so the audit ran as designed; its cost is the whole audit over a large
project for a small change. (First read as "set off by another session's writes": wrong, checked with the turn's own
changed files, 2026-11-24.)
- [x] (done 2026-11-25: audit.mjs AUDIT_CHANGED scopes publish safety, writing and knowledge scans to the changed files and times hooks only when a hook file changed; the audit reads each folder once; full output identical on 18,338 files) The health check runs only the audit sweeps the changed files can affect (a plan touches the plan and link sweeps,
      a check file the checks sweeps), not all 34. Test: a turn that changed only a plan runs no file-walking sweep.
- [x] (done 2026-11-25: healthGaps keeps passAt and reuses it when the last structural change, by file time or edit call, came before it; v2 test fails on the old code) A passing audit is reused while no structure file changed since it ran (its time and the files' mtimes kept in
      state), so a run of small turns pays for it once. Test: two Stops after one structural change run the audit once.
- [x] (done 2026-11-25 on a scratch project with 18,338 tracked files, the real one being 24 GB: full audit 3,112 -> 2,900 ms, the Stop's scoped audit 988 ms, a reused one 0) Re-time on the same turn: the Stop under the 1,000 ms budget.

## Task 4: proof
- [ ] Recount per suite. Expected: total starts per chain down by at least two thirds.
- [x] Multi-chain soak (2026-11-14, release 4015384, frozen copy, 60 s settle after each step; a read-only analysis of
      the holds ran during run 1, about 10 node processes): D2d added per step, before / runs 1, 2, 3:
      v2 4,047 / 3,892, 3,558, 7,312; old suite 25,182 / 17,707, 18,558, 18,392; v2-sweep 52,755 / 22,485, 22,570,
      24,989; trial 18,915 / 12,867, 13,170, 14,015; audit 317 / 72, 497, 83. Per run 101k before, 57k to 65k now
      (about 40% fewer), steady across runs: each start still leaves one record, so the pool grows in proportion to
      starts, not flat. Left: the suites' own node starts per hook call (Task 3).
