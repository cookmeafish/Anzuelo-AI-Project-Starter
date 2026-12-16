# Inventory: where the engine matches the user's words

Plan engine-v2-only, Task 3 step (a), 2026-12-16. Drafted by a helper agent reading the code; spot-checked by the
session against the code (rows 19, 57 and the skill route match the lines cited). Line numbers are as of commit
c1054198a. Not yet decided per row: step (c) keeps each FORCE row that guards harm hard to undo, with its reason, and
turns the rest into hints.

Repository: the app worktree. Read-only inventory; every file:line below was read. Paths are under tools/hooks/ unless they begin with docs/, packs/, skills/, library/ or tools/starter/. 'Words' means the user's message (the prompt, relayed requests, mid-turn messages), not tool input, file text or the agent's answer, except where a decision depends on the user's words.

How to read the effect column (traced to what the match feeds):
- FORCE-REFUSE: the PreToolUse guard blocks a tool call (here the user's words usually ALLOW the call; no match = refused).
- FORCE-REQUIRE: the end check holds the turn until something is done (end.mjs list, v2/lib.mjs gaps).
- ROUTE: picks a runbook; end.mjs chosen()/missing() then holds the turn to its Done-when list (end.mjs:120-123, 183-).
- HINT: only text in the reminder (start.mjs).


## A. Guard (v2/guard.mjs, refuses tool calls). A match in the user's message lets the call through; no match refuses it.

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 1 | tools/hooks/v2/guard.mjs:165,230-236; defaults.json:87 | OUTWARD_MCP + cfg.outwardOk (MCP tools) | request holds send/sent/post it/publish/push/ship it/deploy/release/submit/reply now/open|create a PR or issue/comment on/merge it/go ahead/do it/approve(d) | FORCE-REFUSE | yes: an MCP tool that sends, posts, deletes or creates outside the project (outward, irreversible) |
| 2 | tools/hooks/v2/guard.mjs:487-494; defaults.json:87; shell.mjs:30 | outward-gate for shell (outwardCommand + outwardOk + pushOkEarlier) | same outwardOk words as above, or an earlier session OK for a push (row below) | FORCE-REFUSE | yes: push, gh PR/issue, mail; outward action |
| 3 | tools/hooks/v2/guard.mjs:605-629 (regexes 610,614,615,616) | askedPushEarlier | any earlier typed message in the session: 'push' near the branch name; 'permission/allowed/ok ... push'; 'push ... whenever/any time'; a bare yes/ok/go ahead/do it after the agent asked about a push | FORCE-REFUSE | yes: lifts the push refusals (outward, rewrites a shared branch) |
| 4 | tools/hooks/v2/guard.mjs:429-433 | git-safety, push to protected branch | branch name (main/master, defaults.json:57) appears in the request | FORCE-REFUSE | yes: push to a shared protected branch |
| 5 | tools/hooks/v2/guard.mjs:416-420 | git-safety, destructive git | request holds force|reset|rewrite|delete|drop|clean|filter|squash|rebase | FORCE-REFUSE | yes: history rewrite, reset --hard, branch -D destroy work |
| 6 | tools/hooks/v2/guard.mjs:422-425 | git-safety, skipping git hooks | request holds no-verify / skip|bypass hooks / without hooks / hooksPath / husky | FORCE-REFUSE | yes: skipping the secrets, AI-credit and .gitignore commit checks can put secrets into history |
| 7 | tools/hooks/v2/guard.mjs:162,316,449 | SECRET_ASKED | request names a .env file, environment file/variables, key file or secrets file | FORCE-REFUSE | yes: reading a secrets file puts secrets into the conversation (privacy) |
| 8 | tools/hooks/v2/guard.mjs:460-462 | approval-gate | request holds approve(s/d)|looks good|lgtm|ship it|commit it/this/them|go ahead|that's good|perfect (only when config approvalPaths is non-empty; default [] in defaults.json:68) | FORCE-REFUSE | no: a local commit of taste-driven files is reversible |
| 9 | tools/hooks/v2/guard.mjs:194-207,360,593; defaults.json:85 | asksToChange (CHANGE_ASK 194, NEW_COPY 196) + cfg.overwriteWords | change/edit/fix/rewrite... verb plus the file name, path or chapter number; or overwrite|in place|edit it|replace the file; a 'new version / copy' phrase cancels it (only for noOverwrite files, default [] in defaults.json:32) | FORCE-REFUSE | yes: overwriting or deleting a delivered output (data loss) |
| 10 | tools/hooks/v2/guard.mjs:573,581-593; defaults.json:88 | protect-originals / no-overwrite deletes (deleteWords, OLD_ONES 581, FILE_DELETE 584) | request holds delete|remove|clean up|get rid of|trash|erase; 'old/previous/draft/duplicate files'; 'delete the ... file(s)' | FORCE-REFUSE | yes: deleting or moving originals and delivered outputs |
| 11 | tools/hooks/v2/guard.mjs:244-253,572 | APPROVE + approvedList/listedAll | typed 'do it', 'go ahead', yes/yep/ok/proceed/approved/sure/si/hazlo/dale, paired with a list the user pasted or the agent's last message that names the paths | FORCE-REFUSE | yes: the typed OK is what lets a listed delete or rename of originals through |
| 12 | tools/hooks/v2/guard.mjs:296-314; people.mjs:17-26 | scope-separate (peopleFor/peopleIn) | a person's name or words (from profiles/<name>) in the request or earlier prompts decides whose folder may be touched | FORCE-REFUSE | yes: mixes one person's data into another's (other people; only in projects with profiles/) |
| 13 | tools/hooks/v2/guard.mjs:301; defaults.json:79 | scope-separate rule exemption (cfg.ruleRequest) | 'don't reference/mention ... in the project', 'update the project', 'from now on', 'going forward', 'remember to/that I prefer...' lets a write into a person's folder through when no person is named | FORCE-REFUSE | yes: the exemption opens other people's folders to writes |
| 14 | tools/hooks/v2/guard.mjs:280; wakeups.mjs:22 | wakeup-left (WAKE_ASK) | request holds /loop, remind me, wake me, every N min/hours, on a schedule, cron, recuerdame (es) | FORCE-REFUSE | no: a wakeup in a headless run only makes the run hang until the limit |
| 15 | tools/hooks/v2/guard.mjs:504; near.mjs:109 | setup-interview / setup-complete (AUTONOMY_WORDS 'decide') | you decide / don't ask me / without my input / no me preguntes ... mean the agent may decide the setup answers itself | FORCE-REFUSE | no: refuses an install step during setup until answers are recorded; installs are local and reversible |

## B. Start hook / reminder (v2/start.mjs and the helpers it calls).

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 16 | tools/hooks/v2/start.mjs:67-94; caps.mjs:16-41; praise.mjs:12-14 | upset / upsetIn (capsUpset, TROUBLE) | complaint phrases (you forgot/missed/ignored, i told you, why did you, still broken, again!!, wtf, frustrated, 'you keep ...ing', 'you let ... !' , 'should never happen again'), Spanish forms, capitals plus a sign of trouble; whitelisted words (config ignoreWords) removed | HINT | no: adds the line 'This sounds upset: open learn-from-upset' (start.mjs:154,156,181,195) |
| 17 | tools/hooks/v2/start.mjs:321,328,337 -> v2/end.mjs:274 (reviewGaps 266) | upsetIn sets turn.upset | same upset match, saved in the turn record | FORCE-REQUIRE | no: the end check asks for one fresh reviewer helper before the answer (only on a turn that changed files); a fix-quality step |
| 18 | tools/hooks/v2/start.mjs:99-116 | rulesFor | 2+ rare 5-letter word stems shared between the request (under 300 chars) and a standing preference in AGENTS.md | HINT | no |
| 19 | tools/hooks/v2/start.mjs:127-139; requirements.json hint fields (tags at lines 216,292,334,836,1078,1442,1517,1588 and 4 more: release-trigger, install-trigger, a11y-checked, mcp-trigger, data-computed-trigger) | forcedBy (requirement 'hint' regexes, 'forces') | 13 requirement hint regexes (sign-in, passwords, auth, .env, deploy, release it, go live, migrations, files uploaded, new service, site is down, privacy policy ...) on the unquoted request; skipped when the message only asks | HINT | no: it prints 'Must follow / Likely fits <runbook>'; the actual hold comes from the action-based 'when' (file changed, command run), not from the words |
| 20 | tools/hooks/v2/start.mjs:144-150; v2/lib.mjs:155-169 | skillRoute + skillBooks triggers | a skill's triggers:/trigger_regex: phrase in the first sentence (one-word triggers only as the opening word or label); skills: 9 in skills/, 28 in library/skills, 2 in packs | HINT | no: prints 'Skill: open <file>'. A skill's Done-when is held only if the agent opens it (end.mjs skillMissing), never by the words |
| 21 | tools/hooks/v2/start.mjs:154,386; pause.mjs:4 | PAUSE_ASK in the reminder | good|safe|clean pausing/stopping point, ok to restart/reboot/shut down, pause/stop/halt here|now|for now, I'll restart my computer, Spanish forms | HINT | no: replaces the reminder with PAUSE_HINT and shows a visible 'paused' line |
| 22 | tools/hooks/v2/late.mjs:10-28 (ASK 10, ORDER 16, TAG 15, INSTRUCTS 21); defaults.json:53; start.mjs:155-158,237 | asksOnly in the reminder | message ends in ?, or opens with what/why/how/which/who/should/is/can/do you...; no instruction verb (add/fix/make...) and no changeWords | HINT | no: adds QUESTION lines (Q_FIRST/Q_NOW) and drops the 'Must follow' lines |
| 23 | tools/hooks/v2/start.mjs:191; labels.mjs:124 (isSpanish); v2/end.mjs:679,783 | isSpanish | 3+ Spanish function words and more than twice the English ones | HINT | no: LANGUAGE line at the start, Spanish label hint when a hold is sent |
| 24 | tools/hooks/v2/start.mjs:201-206,250; near.mjs:9-14,28-46,48-54; defaults.json:84 | isTaskRequest / taskVerbs / closestRunbook | task verbs (make/create/fix/research/deploy/...), Spanish task verbs, minus opinion questions and a wh-question; words shared with runbook names/summaries/triggers | HINT | no: 'Closest runbook' line and the 'Also checked at the end' preview |
| 25 | tools/hooks/v2/start.mjs:214; praise.mjs:17-31; defaults.json:54 | isPraise | great job, well done, nailed it, love it, keep doing this, that's it!, perfect, Spanish praise; not in questions or after 'if' | HINT | no: 'Praise:' line; the end check never holds for praise (v2/lines.mjs shows it only) |
| 26 | tools/hooks/v2/start.mjs:217; trace.mjs:255 (116 dormant in v2: lib.mjs:1966 promptWords:false) | NUMBERS_ASK | how much/many, total, revenue, sales, profit, average, per week, growth, percent, numbers, figures, stats, metrics | HINT | no: 'Figures:' line only |
| 27 | tools/hooks/v2/start.mjs:221; near.mjs:109 | AUTONOMY_WORDS in the reminder | you decide, I trust you, without my input, don't ask me, no more questions, keep going until done, go go go, no me preguntes | HINT | no: 'Autonomy:' line asking the agent to record the choice |
| 28 | tools/hooks/v2/start.mjs:230; near.mjs:121 | EXAMPLE_CLASS in the reminder | 'or something else', 'there might be other ...', 'others like it', 'any other X like' | HINT | no: 'Examples:' line |
| 29 | tools/hooks/v2/start.mjs:235; near.mjs:128-133 | multiPart | 3+ list items, or 2+ of: and also / also / and then / as well as / ademas / tambien | HINT | no: 'Shared steps:' line |
| 30 | tools/hooks/v2/start.mjs:243; menu.mjs:19-45 | expandMenuOf / menuLines | menu codes like A2 B4 (leading run, several at once) and --flags from docs/MENU.md | HINT | no: 'MENU CODE ...' lines, and one question for an unknown code (the route of a leading code is a separate ROUTE row) |
| 31 | tools/hooks/v2/start.mjs:246; history.mjs:19-45 | recallLine | key-word overlap (2+ content words, half of the request) with an earlier finished request in history.jsonl | HINT | no: 'RECALL:' line |
| 32 | tools/hooks/v2/start.mjs:248; v2/lib.mjs:746-750; people.mjs:17 | scopeLine (peopleIn) | a person's name words from profiles/<name> in the request | HINT | no: 'Scope:' line (the guard row above is what refuses) |
| 33 | tools/hooks/v2/start.mjs:264 | ruleNote regex | from now on, going forward, make it a rule, new rule, always, never, remember to, de ahora en adelante, siempre, nunca (project runbook only, unquoted) | HINT | no: adds 'RULE REQUEST' text to the runbook line |
| 34 | tools/hooks/v2/start.mjs:360; fit.mjs:414-440 | fitDueByRequest | trigger words of library skills a project's fit-checklist deferred or skipped | HINT | no: 'FIT:' line |
| 35 | tools/hooks/v2/midturn.mjs:36-51; hooks-main.mjs:1627 | missingImages | '[Image #N]' tokens in a typed message that carries fewer pictures | HINT | no: tells the agent where the saved pictures are |
| 36 | tools/hooks/v2/start.mjs:46,119,167-176; relay.mjs:5-30,49-72 | relay wrappers and relayRequestText | 'Another Claude session sent a message', <cross-session-message>, hand-back, task verbs / 'can you' / 'please' sentences inside a relayed message | ROUTE | no: decides which sentences of a relayed message route to a runbook (and suppresses user-only lines); a routed runbook is then held (see ROUTE rows) |

## C. Routing (v2/lib.mjs route(); the routed runbook's Done-when list is held by end.mjs missing()).

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 37 | tools/hooks/v2/lib.mjs:189-191 | menu code at the start | message starts with a code like B4 | ROUTE | no: routed runbook's Done-when items are held |
| 38 | tools/hooks/v2/lib.mjs:193-195 | engine upgrade regex | starter.mjs update|upgrade, 'engine upgrade', upgrade/update the engine|starter, upgrade to <commit>, actualiza el motor | ROUTE | no: the engine runbook is held; outward steps are guarded separately |
| 39 | tools/hooks/v2/lib.mjs:197-203 | runbook-edit regex (editEn, editEs) | 'fix|change|update|edit ... the <name> playbook|runbook'; Spanish forms | ROUTE | no |
| 40 | tools/hooks/v2/lib.mjs:204-210 | starter named | the project's STARTER_NAME (docs/names.json) appears as a whole word | ROUTE | no |
| 41 | tools/hooks/v2/lib.mjs:211; relay.mjs:5-16 | toOtherSession (RELAY, PEER, ALSO_WORK) | 'tell/ask/message the other session|terminal|agent', 'pass this on', 'to the other session' | ROUTE | no: SUPPRESSES routing (no runbook hold) for a message that only relays |
| 42 | tools/hooks/v2/lib.mjs:143,212-227 | runbook triggers: phrases (runbooks()) | a front-matter 'triggers:' phrase found as whole words in the request (opening phrase scores highest) | ROUTE | no: see per-file rows below; routed runbook is held by end.mjs:120-123 chosen(), missing() 183- |
| 43 | tools/hooks/v2/lib.mjs:132,147,223-226 | runbook trigger_regex: | front-matter 'trigger_regex:' regex tried on the request as typed (scored like a phrase of its length) | ROUTE | no |
| 44 | tools/hooks/v2/lib.mjs:228,247-259; labels.mjs:124 | Spanish routeEnglish | ~40 Spanish words (arregla->fix, crea->make, de ahora en adelante->from now on ...) mapped to English before matching | ROUTE | no |
| 45 | tools/hooks/v2/lib.mjs:238; near.mjs:60 | askOnly + MAKE_REQUEST | a one-word trigger in a message with '?' and no make/write/fix/add verb is not routed | ROUTE | no: suppresses a route |
| 46 | tools/hooks/v2/lib.mjs:175-186,231-240; caps.mjs:23-35 | standing-rule words (RULE_CUE 175, ALWAYS_DO 175, STANDING_WHERE 176, STANDING 176, STANDING_ES 179, MAKE_SURE 183-185, 'never happen again', capitals NEVER/ALWAYS, ASIDE filter, ignoreWords.rule) | 'every new X must/has/links...', 'always|never <verb>', 'never X again', 'from now on', 'make sure every ...', 'use X on every page', Spanish forms | ROUTE | no: routes to project.md as 'standing rule'; its Done-when items held |

## C2. Runbook trigger mechanism, per location (instances of the two mechanism rows above; counted separately).

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 47 | docs/playbooks/engine.md:4, project.md:4, plan.md:4 (+trigger_regex project.md:5, plan.md:5), summarize.md:4, trigger-words.md:4, revise-text.md:4 (+trigger_regex :5), status-lines.md:4; template _TEMPLATE.md:4-5 | front matter in docs/playbooks (7 runbooks with triggers:, 3 with trigger_regex:) | phrases such as 'upgrade the engine', 'make a plan', 'summarize this', 'whitelist the word', 'proofread this', 'turn off the icons' | ROUTE | no |
| 48 | tools/starter/runbooks/field-report.md, improvement-loop.md, project-watch.md (triggers: line 4/5) | starter-only runbooks (3, read only when .starter-template exists: lib.mjs:134) | their triggers: phrases | ROUTE | no |
| 49 | packs/app/files/docs/playbooks/{bugfix,data-change,feature,qa,release,security-review}.md, packs/gui/files/docs/playbooks/gui.md, packs/knowledge/files/docs/playbooks/{deliverable,ingest}.md (+ others: 17 files with triggers:, 9 with trigger_regex:) | pack runbooks, installed into docs/playbooks when the pack is enabled | their triggers: phrases and regexes | ROUTE | no: release.md and security-review.md routes hold release/security steps, but the steps are checked, not performed outward |
| 50 | skills/*/SKILL.md (9 with triggers:), library/skills/*/SKILL.md (28), packs/*/files/skills (2); none use trigger_regex | skill triggers (skillBooks, lib.mjs:155-169) | their triggers: phrases | HINT | no: counted in the skillRoute row above |

## D. End check (v2/end.mjs, v2/lib.mjs gaps, shared modules): user words decide whether a hold is asked.

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 51 | tools/hooks/v2/end.mjs:17; planreq.mjs:54-55 | plan-open 'goOn' / continues | the plan, resume, continue, keep going, carry on, next step, sigue, continua; or key words shared with an open plan's title/tasks | FORCE-REQUIRE | no: asks to resume, tick or close an untouched open plan |
| 52 | tools/hooks/v2/end.mjs:181-182,187,257 | relayed() question detector | message has ?, research, look up, find out, compare, according to, or opens with what/which/who/when/where/how/is there/tell me | FORCE-REQUIRE | no: a typed question routed to an evidence runbook is held to opening it and its evidence items; non-questions are not |
| 53 | tools/hooks/v2/end.mjs:211-212 | DEFAULT_RX (defaultStateGaps) | by default, default, on launch/startup/open, when I first open, first screen, selected at start | FORCE-REQUIRE | no: a 'done' claim about a default/start state needs proof from a fresh and an existing profile |
| 54 | tools/hooks/v2/end.mjs:213 | journeyGaps exemption | fix|bug|broken|typo|crash|regression in the user's words exempts the user-journey item | FORCE-REQUIRE | no: exempts a check (skipping the match only keeps a documentation step) |
| 55 | tools/hooks/v2/end.mjs:230-233 | goesOn in unroutedGaps | again, continue, keep going, go on, carry on, resume, same as before, otra vez, sigue (or an empty/interrupted message) | FORCE-REQUIRE | no: decides whether an earlier opened runbook counts; the hold is 'No runbook was opened' |
| 56 | tools/hooks/v2/end.mjs:361-372; v2/late.mjs:22-28 | questionFileGaps (asksOnly parts, DECIDE) | every typed message only asks (?, question opener, no instruction verb); 'what should we do' with autonomy auto exempts | FORCE-REQUIRE | no: a question turn that changed files is asked to undo them or quote 'Asked for:' (edits are reversible) |
| 57 | tools/hooks/v2/end.mjs:393,687; pause.mjs:4 | pausedTurn (PAUSE_ASK) | good pausing point, ok to restart, pause/stop here|now, I'll restart my computer, Spanish forms in any typed message of the turn | RELEASE (lifts all end holds; outside the 4 classes) | no for skipping the match. NOTE: a false match drops every end hold, including securityGaps/testGaps (the 'hard' list); the guard still runs |
| 58 | tools/hooks/v2/end.mjs:455 | ruleGaps asks-outright regex | make|add|create|set it/this/that a rule, new rule, from now on, going forward (on the project runbook, unquoted) | FORCE-REQUIRE | no: asks to record and enforce the rule or say 'Rule: none' |
| 59 | tools/hooks/v2/end.mjs:491,512 | upsetGaps ruleAsk and engine regexes | ruleAsk: update the project to, from now on, going forward, make it a rule, always|never <verb>, must always; engine: anzuelo, the engine, the starter, stop/end/pretool/prompt hooks, end check | FORCE-REQUIRE | no: only reshape an Issue-line hold (ruleAsk waives verdict/root-cause items; engine adds a starter-feedback step); the trigger itself is the agent's Issue line |
| 60 | tools/hooks/v2/end.mjs:725; v2/late.mjs:10-16,29-49; midturn.mjs:14 | unansweredLate (ASK/ORDER/TAG/YES) | a message typed mid-turn that ends in ? or opens with a question word, not an order or 'ok?' tag; answered if a later text shares a quarter of its key words or starts yes/no | FORCE-REQUIRE | no: 'Answer the user's message typed at HH:MM'; dropped after round 1 |
| 61 | tools/hooks/v2/end.mjs:731; wakeups.mjs:69-75 | wakeGaps(heard) WAKE_ASK | /loop, remind me, wake me, every N min, schedule, cron | FORCE-REQUIRE | no: headless run must cancel its pending wakeup |
| 62 | tools/hooks/v2/worklog.mjs:13-21,26-27,36; end.mjs:739-748 (H(logOpen)) | work log asksIn (CHAT 13, PAUSE_S 14, ASK 20) | lines/sentences that start with also/then/please/can you/fix/add/make/update... or are list items or questions; excludes thanks/yes/go on and pause words | FORCE-REQUIRE | no: 'Still open: <ask>' until a later text names it; in the 'hard' set (held to round 3) but nothing irreversible |
| 63 | tools/hooks/v2/lib.mjs:118-122,576-589,1224; base-checks.mjs:92,97,101; packs/knowledge/files/docs/playbooks/deliverable.md:52 | prompt conditions in Done-when and checks: '(prompt: re)', '(when prompt: re)', promptMatches/promptNotMatches | per instance: redo-changes (base-checks.mjs:97: redo, try again, double check, verify it, rerun it) with workTurn; deliverable.md:52 '(when prompt: we decided|let's go with|final decision...)' -> item 'choice logged in DECISIONS.md' | FORCE-REQUIRE | no: redo-changes asks 'what changed'; deliverable item asks for a decisions entry |
| 64 | tools/hooks/v2/lib.mjs:1318,1521-1529; base-checks.mjs:92,101 | prompt-only checks (decision-logged 92, praise-captured 101) | decided/let's go with/I'm going with; keep doing this / more like this | NONE (inert) | no: promptOnly() checks never hold (lib.mjs:1529); their words only appear in the check list |
| 65 | tools/hooks/engine-checks.json:587,610,650,775 (+ requirements.json same lines) | engine checks conditioned on user words: release-ready, release-rollback, qa-incident, version-bump | release-ready/rollback: 'prepare|cut|ship|publish a release' beside the release runbook opened; qa-incident: 'QA missed/slipped/didn't you test'; version-bump: promptNotMatches refactor|rename|typo|comments|lint exempts | FORCE-REQUIRE | no: docs, notes and version-bump steps, not outward |
| 66 | tools/hooks/engine-checks.json:334,836,1078,1442,1517,1588 | engine checks whose only user-word branch is dropped: security-publish, data-change-trigger, ingest-trigger, architecture-trigger, incident-trigger, legal-trigger | words such as 'go live', 'migrate the database', 'I uploaded files', 'new service', 'site is down', 'privacy policy' | NONE (inert) | no: prompt-only branches are filtered out (lib.mjs:1521-1527), the file or tool branches still hold |
| 67 | tools/hooks/v2/lib.mjs:1262; base-checks.mjs:28 | PROBLEM_WORDS in ranFailing | bug, broken, crash, error, exception, fail, doesn't work, wrong, regression, fix, make the tests pass; Spanish falla/roto/arregla | FORCE-REQUIRE | no: a failing run needs a fix or explanation |
| 68 | tools/hooks/v2/lib.mjs:1888 | fixGaps 'keyed' quoted example | a quoted value in the user's message (6-80 chars with a space and a digit/dot) | FORCE-REQUIRE | no: a fix keyed on the user's example is held |
| 69 | tools/hooks/v2/lib.mjs:1660; count.mjs:6-24 | countGaps | '<N|two|a few|several> sweeps/options/ideas/examples/drafts/questions...' | FORCE-REQUIRE | no: the answer must deliver and state that count |
| 70 | tools/hooks/v2/lib.mjs:1658; grant.mjs:14-28 | grantProblems (user's quoted decision) | the user's own words must quote the 'Who may do what' grant to a non-owner for a destructive action | FORCE-REQUIRE | yes: a staff delete or other sensitive permission written without the user's own decision (security) |
| 71 | tools/hooks/v2/lib.mjs:491-501 | questionGaps | don't|do not|never ask me, no me preguntes | FORCE-REQUIRE | no: asks the agent to decide instead of questioning |
| 72 | tools/hooks/v2/lib.mjs:507-536,1418-1420; v2/verbatim.mjs:1-107 | quoteGaps / verbatimGaps | a run of 6 words, or a name, from the user's own message copied into a changed file or a rule/runbook | FORCE-REQUIRE | unclear: protects the user's words and private names from entering shared files (rule 14); reversible until committed or shared, and the commit check refuses it in tracked files |
| 73 | tools/hooks/v2/lib.mjs:751-770 | scopeGaps (peopleFor) | a person named in the request vs which person's folder changed | FORCE-REQUIRE | yes: another person's data changed (after the fact; the guard row is the main stop) |
| 74 | tools/hooks/v2/lib.mjs:1693-1700; near.mjs:121 | scopeGeneralGaps (EXAMPLE_CLASS) | or something else / there might be others / others like it | FORCE-REQUIRE | no: asks for a 'Scope:' line |

## E. Legacy (old engine) code that still has user-word regexes but is not called by the v2 prompt/stop path.

| # | file:line | name | what words it matches | effect | harm if skipped is hard to undo? |
|---|---|---|---|---|---|
| 75 | tools/hooks/hooks-main.mjs:1043-1052,1163,1167,1302-1329,1508-1560,1931; defaults.json:78,81-83 | isUpset (complaint/letdown/frustration), isRuleRequest, isRequirement (requirementWords), promptHints, decidedLines | old complaint/frustration/requirement word lists | unclear (dormant) | no: entry.mjs:12 sends prompt and stop to v2 (events.mjs:33); only trigger-cases.mjs (a test harness) and old checks call them |

## Counts (main rows only; the 4 'C2' per-location rows are instances of rows already counted)

Main rows: 71; C2 instance rows: 4.

Per effect:
- FORCE-REQUIRE: 22
- HINT: 19
- FORCE-REFUSE: 15
- ROUTE: 11
- NONE (inert): 2
- RELEASE (lifts all end holds; outside the 4 classes): 1
- unclear (dormant): 1

Per 'hard to undo' answer:
- no: 56
- yes: 14
- unclear: 1

## Sites I was unsure about

1. Row 57 (pausedTurn, end.mjs:393,687): it is a word match that RELEASES every end hold, not a hold. A false match would also drop the "hard" items (securityGaps, testGaps, claimGaps, externalStop). Filed as its own class. The guard still runs.
2. Row 72 (quoteGaps/verbatimGaps): the harm is privacy of the user's words and names in shared files. It is reversible until committed or shared, and the commit check (not read in full) also refuses it. Marked "unclear".
3. Rows 36 and 41 (relay wrappers, toOtherSession): they decide which text counts as the user's request. They can suppress a route, so they work as a negative route.
4. Row 19 (forcedBy hints): `forcedBy` reads tools/hooks/requirements.json plus BASE_REQUIREMENTS only (start.mjs:128-131). In an installed project the 13 hint entries live in the engine's engine-checks.json. I did not trace how an installed project merges the two, so whether the hints appear there is unclear. They are HINT either way.
5. Row 62 (work log asksIn): FORCE-REQUIRE, in the "hard" set (end.mjs:748 H(logOpen)), held until round 3. Nothing irreversible, but it is the one user-word match that holds the longest.
6. Rows 63-66 (prompt conditions): effect depends on the instance. promptOnly checks are inert (lib.mjs:1318,1529). With a non-prompt key beside (workTurn, playbookUsed, filesChanged) the words narrow the check and it holds. A `(when prompt:)` item is read from the runbook text by doneWhen (lib.mjs:118-122). Only one such item exists in the repo (deliverable.md:52).
7. Rows 1-13 assume config defaults (defaults.json). `noOverwrite`, `protectedOriginals`, `approvalPaths` and `deleteOk` all default to [], so rows 8-10 and 13 only act in a project that sets them. A project's tools/hooks/config.json can also replace `outwardOk`, `deleteWords` and `overwriteWords`. The project's own config.json overrides were not read.
8. Row 75 (hooks-main.mjs legacy): dormant for the prompt and stop events (entry.mjs:12, events.mjs:33); posttool, pretool and session events still load hooks-main.mjs, but I found no user-word regex called from them besides the guard and midturn rows above.
9. Not counted as sites (they filter, they do not decide by words): userWords/HOOK_MARK/HOOK_LINE (near.mjs:63-84), ownWords (lib.mjs:1416), unquoted (caps.mjs:7), the LATE wrapper regex (midturn.mjs:14), the triggers log (start.mjs:351, reads the reminder's own text), friction.mjs (reads the agent's Issue lines), upsetGaps' trigger (the agent's Issue line, end.mjs:476-482).

## Short summary of the pattern

- FORCE-REFUSE (15): all in the guard, all "the user's words allow it". 12 of 15 guard rows guard outward, destructive, secret or other-people harm. The other 3 (approval-gate, wakeup-left, setup gate) are not hard to undo.
- FORCE-REQUIRE (22): almost all about answer quality or records (questions, counts, scope lines, decisions, work-log items). Only grantProblems (row 70) and scopeGaps (row 73) touch security or other people; quoteGaps is unclear.
- ROUTE (11 mechanism rows + 4 per-location rows): every route ends in end.mjs `chosen()` holding the runbook's Done-when items; no routed runbook item is itself an outward or irreversible guard (those are in guard.mjs).
- HINT (19): reminder text only. Of these only forcedBy names a skill as "Must follow", but its hold still comes from action-based `when` keys.
