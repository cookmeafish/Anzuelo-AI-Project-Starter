# The user's requirements → where each is enforced (keep this complete)

Every standing instruction or complaint from the user goes here as a principle in your own words (never a paste of
their message, examples or private details), with the date, the rule it became, and the REQ tag that enforces it. A
judgment-only row gets the tag `doc` and says why it can't be checked. `node tools/audit.mjs` FAILS if a tag listed
here is missing from the hooks. Add rows with the project-rule skill.

The rows below are the starter's own design requirements. A project keeps them and adds its own below.

| # | Date | What was asked (the principle) | Rule / doc | REQ tag |
|---|---|---|---|---|
| 1 | 2026-10-17 | Work that has no procedure yet leaves behind a runbook, a skill and a check, automatically | 2 | runbook-exists, runbook-complete, skill-valid |
| 2 | 2026-10-17 | Standing instructions are enforced by the project itself, so the user never has to repeat them | 3, Enforcement | rule-request, runbook-read |
| 3 | 2026-10-17 | Robust across situations: interruptions, compaction, mid-turn messages, crashes, repeated misses | Engine | crash-visible, stop-reblock, queued-messages, compaction-summary, unresolved-carryover |
| 4 | 2026-10-17 | Visual work is screenshotted, reviewed and fixed in a loop until a full round finds nothing | 9 | gui-review-loop, gui-review-report, gui-warnings |
| 5 | 2026-10-17 | A setup prompt builds the project, then removes itself only once checks prove everything is in place | SETUP-PROMPT.md | setup-gate |
| 6 | 2026-10-17 | Everything the user reads is direct, accurate, free of filler, well formatted, without em dashes | 7 | plain-writing |
| 7 | 2026-10-17 | Works with any AI agent, not one vendor's | Enforcement | agent-neutral |
| 8 | 2026-10-17 | One directory tells every agent which runbook or skill handles which situation | 2 | directory-current |
| 9 | 2026-10-17 | Nothing in git credits an AI agent; the work is solely the user's | 10 | no-ai-attribution |
| 10 | 2026-10-17 | A project carries only the packs it needs; knowledge projects get no app machinery | packs | pack-purity |
| 11 | 2026-10-17 | Apps start secure, fast and easy to use from the first line | app pack | foundation-set |
| 12 | 2026-10-17 | Files are organized in folders that make sense; the app still starts from the root | 13 | root-tidy |
| 13 | 2026-10-17 | Docs and code capture principles, never the user's literal examples or personal details | 14 | no-verbatim-examples |
| 14 | 2026-10-17 | Reuse an existing skill before writing a new one | 2 | skill-reuse |
| 15 | 2026-10-17 | Setup asks the user first, then gives the project everything that fits its answers; leaving something out needs the user's reason | SETUP-PROMPT.md | setup-interview, setup-complete |
| 16 | 2026-10-17 | A project with a visual interface gets the whole GUI kit: runbook, review loop, screenshot tool and design skill | 9 | gui-pack |
| 17 | 2026-10-17 | Every project is secure by default, not only apps | 15 | security-report, no-secrets |
| 18 | 2026-10-17 | Skills improve from their own misses, and skills nobody uses are reviewed and retired | 2 | skill-learn, skill-prune |
| 19 | 2026-10-17 | Nothing is added unless it makes the project better; the gain and the cost are weighed first | 16 | worth-it |
| 20 | 2026-10-17 | Every name is a variable, defined in one place, so it can be changed easily | 17 | name-var |
| 21 | 2026-10-18 | Setting up or upgrading a project never makes it worse or slower for no reason, and still gives it everything that fits | 16 | upgrade-review, worth-it, setup-complete |
| 22 | 2026-10-18 | Research uses several independent sources, screens out sponsored and biased ones, weighs them together into one verdict, and never states a made-up fact, whether it comes from the web or the project's own files | 4 | research-verified, answer-traced, research-ledger |
| 23 | 2026-10-18 | A skill, runbook or check that keeps frustrating the user is removed automatically: only improvements, never degradation | 18 | friction-suspend |
| 24 | 2026-10-18 | The checks keep the agent honest and make it finish the work, but never stall it in a loop or block progress | 18 | stop-reblock, upgrade-review |
| 25 | 2026-10-18 | Everything in the starter can be used in projects that are sold: only licenses that allow commercial use | 16 | worth-it |
| 26 | 2026-10-18 | Notes are linked to what they relate to, so Obsidian's graph shows the project's relationships; the starter itself is mapped too | 12 | note-linked |
| 27 | 2026-10-18 | The project remembers how it solved earlier requests and starts from that | 2 | recall-hint |
| 28 | 2026-10-18 | The agent can run without asking questions when the user wants that | 5 | setup-interview |
| 29 | 2026-10-18 | .gitignore is checked before every push, in this starter and in every project made from it | 15 | gitignore-ready |
| 30 | 2026-10-18 | Setup, adopting and upgrading explain every choice in plain words (what it does, what you will notice), and always offer to let the AI decide | SETUP-PROMPT.md | setup-interview, setup-complete |
| 31 | 2026-10-18 | Setup reads the project (documents, code, data, earlier AI instructions) to understand it before asking anything | SETUP-PROMPT.md | setup-interview |
| 32 | 2026-10-19 | When the user is upset, the miss is fixed and the project learns from it in the place that stops it happening again; lessons about the engine reach every project | 3 | upset-learned, friction-suspend |
| 33 | 2026-10-19 | Names are variables and app code is modular, so a project can grow and be renamed without rewrites | 17, app pack | name-var, modular-code |
| 34 | 2026-10-28 | When the user is upset, everything wrong is listed before fixing; upset again in a session means patching has failed, so the whole problem gets a plan, a rule for the behavior, and a test over the real data, not only the case the user showed | 3 | upset-learned |
| 35 | 2026-10-29 | The user always sees "acknowledged" when they sound upset, frustrated or mad, or write in capitals, also in a question or a message typed while the agent works, naming the runbook that will find the root cause and what fixed means; that runbook is followed to the end of its checklist and the outcome verified, and every runbook the agent runs is shown; only a false alarm skips it | 3 | upset-acknowledged |
| 36 | 2026-10-29 | The engine never overrides or disables a status line but its own: any other one (the project's, the user's, one another app installed) shows first and unchanged; the engine's line shows only while a turn is in progress (self-test status-bar) | 7 | hooks-tested |
| 37 | 2026-10-29 | The user sees only what needs them or what <!--name:STARTER_NAME-->Anzuelo<!--/name--> is doing (acknowledged, running or improving a named runbook), never what is implied (on duty, files intact) or the agent's own chores (an upgrade, a plan, a runbook to harden): those go to the agent, which acts on them without asking | 7 | prompt-visible |
| 38 | 2026-10-29 | An upset user's example is one case of their point: the agent writes the general point with every case it covers and the root cause of the miss before fixing, and fixes every case | 3 | upset-acknowledged |
| 39 | 2026-10-29 | A push never carries the engine's private files (its state, caches and notes, backups, the private word list, this machine's settings), checked on every file on disk, not samples; the user shares one only on purpose | 15 | gitignore-ready |
| 40 | 2026-11-05 | The engine reminds before the work and checks once after it; during the work it only refuses what is unsafe (cannot be undone, leaks, breaks a protection the user set), helpers are never gated, and no check asks for done/skipped lines | 18 | quiet-work |
| 41 | 2026-11-05 | The end check has the agent go over every item of the runbook it worked from, the ones no script can check included, once at the end of a work turn, so the whole checklist gets done without any stop during the work | 18 | quiet-work |
| 42 | 2026-11-07 | The engine is only a short reminder at the start, quiet work but for safety, and one end check that makes sure: it blocks again with only what is still missing, at most 3 times per request, the last telling the user plainly what is not done. A project's rules are checked as markers on its runbooks' "Done when" items or as tests, never as checks the end check does not run | 3, 18 | quiet-work |
| 43 | 2026-11-07 | Every hook is named by its kind, so the user can tell what may stop the work: Reminder before it, Guard during it (refuses one unsafe action, the only kind that stops anything), Check after it | 18, HOW-TO-USE.md | quiet-work |
| 44 | 2026-11-07 | The user reads each answer once: the agent checks its draft before answering, and after a block adds only a short note on what changed | 7 | quiet-work |
| 45 | 2026-11-07 | An established project gets surgery, not replacement: the engine lists and keeps its own hooks, runbooks, skills and rules (theirs win where they overlap) and proposes each improvement; small ones it decides, big ones (changing their hooks, rules, workflow, code or layout, or removing anything) the user decides: ok, no or explore | 16 | setup-gate |
| 46 | 2026-11-07 | Checks are offered, not forced: each optional check stays off until the user turns it on at setup or in the upgrade that adds it, after the agent analyzes the project and recommends for or against it with why; one that is on runs every time without exception | 18 | setup-interview |
| 47 | 2026-11-08 | Engine upgrades and new engines go smoothly: nothing the user saw working before (a line, a guard, a reminder) quietly disappears. Each one is kept, dropped with a recorded reason, or listed as open, and a test fails when one has none | 16 | engine-parity, engine-change |
| 48 | 2026-11-08 | The starter installs itself: a clone of it made in a new project's folder becomes that project, and the starter moves to its own copy beside it that the project upgrades from, so the user never needs to know the layout | 16 | self-install |
| 49 | 2026-11-08 | A question typed while the agent works is answered in a line before its next command, never left behind a long run: runs over about a minute go in the background, the agent is reminded once more if it carries on, the turn cannot end with the question unanswered, and the line the user sees says only what is true | 8 | late-answered, queued-messages |
| 50 | 2026-11-12 | Nothing the user asks, in any message, and nothing the agent promises is dropped: each is done, declined with a reason, or handed back to the user | rule 8 | the work log (tools/hooks/v2/worklog.mjs): the end check names what is still open, the reminder shows it; v2 selftest worklog tests |
| 51 | 2026-11-15 | A new feature is designed from how people will really use it before it is built: several independent agents, one angle each (first-time, returning with saved data, what can go wrong, and for a new mode or flow also touch, keyboard and power use), merge into one journey list, and a fresh agent walks the built app against every item before it is called done | rule 9 | user-journey |
| 52 | 2026-11-15 | Proof that a feature works is run the way the user will use it (their active mode's language and data, their provider), not on the developer's defaults, and its results are judged for quality as the user would get them, not only counted as passing | rule 4, rule 9 | device-proof, user-journey |
| 53 | 2026-11-15 | Routine local, reversible steps are never parked on the user: committing the project's work locally and upgrading the engine need no extra OK; outward steps still do, and a tool call the host refuses is never worked around | rule 6 | engine.md "Done when" (a reply to an upgrade notice after the upgrade ran); v2 selftest replay |
| 54 | 2026-12-08 | A fix goes to the root cause and fixes the source, not only the case shown, proven by a test that failed before the fix and passes after | rule 4 | debug skill "Done when": the root cause stated with its evidence, a test that failed before the fix (judgment: the source rather than the one case) |
| 55 | 2026-12-08 | The engine, its tests and its releases leave nothing behind that slows the computer: every temp folder, copy, cache and log they make is capped or removed, and a leak check around each release fails a rise past its budget | rule 16 | the release chains' leak check (tools/starter/leaks.mjs --compare, budget per count) and the v2 tests named 'leaks:' (screenshot rounds and upgrade backups capped; release logs and temp folders pruned; trial rounds pruned) |
| 56 | 2026-12-09 | A project is safe to publish by design: the user's own items, quotes and private details live in the private half, never in tracked files; the commit check refuses them, the audit and the public copy list what to check, and an upgrade offers a move list, moving files one by one with the user's OK | rule 14 | publish-safe (tools/starter/publish-safe-test.mjs; the commit check in .githooks; the audit's publish sweep; tools/public-copy.mjs) |
