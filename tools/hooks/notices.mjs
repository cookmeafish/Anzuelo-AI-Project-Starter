import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, abs, exists, list, read, readJSON, suspendedItems, today } from './settings.mjs';
import { STATE, envOf, writeState } from './state.mjs';
import { REQS, playbooks, syncTwin } from './sync.mjs';
import { FIT_FILE, fitDecision, fitMetric, fitRows, fitWhenOf, projectSurvey } from './fit.mjs';
import { usage, curateDue, hardenDue, staleKnowledge, upgradeProblems, openPlans } from './upkeep.mjs';
let WIRING = null; // (wire.mjs wiringProblems, loaded by the session hook)
export const setWiring = f => { WIRING = f; }; // (the session hook loads wire.mjs and hands its check over)

// Session start: a "later" whose measurable condition is now met is announced once (state: fit-later.json).
export function fitLaterNotice() {
  if (!exists(FIT_FILE)) return null;
  const text = read(abs(FIT_FILE));
  if (!/\blater\b[^\n]*when:/i.test(text)) return null;
  const due = fitRows(text).filter(r => fitDecision(r.decision) === 'later').map(r => ({ r, w: fitWhenOf(r) })).filter(x => x.w?.metric);
  if (!due.length) return null;
  // measured once a day, or when the checklist changes: the survey walks every file and runs git, and this runs on
  // every prompt. Lesson: a project with many images spent ~600 ms per prompt here.
  const st = readJSON(path.join(STATE, 'fit-later.json'), { announced: [] });
  const key = `${today()}|${(() => { try { return fs.statSync(abs(FIT_FILE)).mtimeMs; } catch { return 0; } })()}`;
  if (st.checked === key) return null;
  writeState('fit-later.json', { ...st, checked: key }); // (a cache: bench keeps it too)
  const sv = projectSurvey({ git: due.some(x => x.w.metric === 'commits') });
  const met = due.filter(x => fitMetric(sv, x.w) >= x.w.min && !st.announced.includes(`${x.r.kind}:${x.r.item}|${x.w.text}`));
  if (!met.length) return null;
  if (!envOf('BENCH')) writeState('fit-later.json', { checked: key, announced: [...st.announced, ...met.map(x => `${x.r.kind}:${x.r.item}|${x.w.text}`)].slice(-200) });
  return `FIT: a "later" is due: ${met.map(x => `${x.r.item} (when: ${x.w.text}; ${x.w.metric} is now ${fitMetric(sv, x.w)})`).join('; ')}. Decide each one now in ${FIT_FILE} (add or skip, with the reason), then node tools/fit.mjs check. Tell the user in one line only if it changes what they get.`;
}

// ---------- routines: recurring work in docs/routines.md (routines library skill) ----------
// | Routine | Every | Runbook | Last run |, Every: day, week, month, weekday, monday..sunday, "N days" or "month day N".
// Nothing runs between sessions, so a due routine is announced when one opens. Lesson: "every Monday I'll make the
// order plan" was promised, and nothing ever made it happen.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function dueRoutines(text, now = today()) {
  const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const t = day(now), out = [];
  for (const l of String(text || '').split(/\r?\n/)) {
    const c = l.split('|').map(s => s.trim());
    if (c.length < 6 || /^-*$/.test(c[1]) || /^routine$/i.test(c[1])) continue;
    const [name, every, runbook, last] = [c[1], c[2].toLowerCase(), c[3].replace(/`/g, ''), c[4]];
    if (!/^(\d{4}-\d\d-\d\d|never)$/i.test(last)) continue;
    let next;
    if (/^never$/i.test(last)) next = t;
    else {
      const l0 = day(last), add = n => new Date(l0.getFullYear(), l0.getMonth(), l0.getDate() + n);
      let m;
      if (every === 'day') next = add(1);
      else if (every === 'week') next = add(7);
      else if (every === 'month') next = new Date(l0.getFullYear(), l0.getMonth() + 1, l0.getDate());
      else if (every === 'weekday') { next = add(1); while ([0, 6].includes(next.getDay())) next = new Date(next.getFullYear(), next.getMonth(), next.getDate() + 1); }
      else if (DAYS.includes(every)) { next = add(1); while (next.getDay() !== DAYS.indexOf(every)) next = new Date(next.getFullYear(), next.getMonth(), next.getDate() + 1); }
      else if ((m = /^(\d+) days?$/.exec(every))) next = add(Number(m[1]));
      // (day 31 in a 30-day month is its last day, never the 1st of the next)
      else if ((m = /^month day (\d+)$/.exec(every))) { const on = (y, mo) => new Date(y, mo, Math.min(Number(m[1]), new Date(y, mo + 1, 0).getDate())); next = on(l0.getFullYear(), l0.getMonth()); if (next <= l0) next = on(l0.getFullYear(), l0.getMonth() + 1); }
      else continue;
    }
    if (next <= t) out.push({ name, every, runbook, last });
  }
  return out;
}

// REQ: engine-change. Every engine change (install, move, upgrade, rollback, removal) leaves one dated line in the project's
// docs/DECISIONS.md, and the next session start shows the newest one once. Lesson (a field report): a move and its
// rollback left no trace, so the project's main session never knew its engine had changed.
export const ENGINE_CHANGE = /^- \d{4}-\d\d-\d\d: engine (installed|moved|upgraded|rolled back|removed)\b.*$/;
export const ENGINE_SEEN = () => path.join(STATE, 'engine-change-seen.json');
export const lastEngineChange = () => read(abs('docs/DECISIONS.md')).split(/\r?\n/).filter(l => ENGINE_CHANGE.test(l)).pop() || '';
export function notices(cfg) {
  const out = [];
  const template = exists('.starter-template');
  const ec = lastEngineChange();
  if (ec && readJSON(ENGINE_SEEN(), {}).line !== ec) out.push(`ENGINE CHANGED: ${ec.replace(/^- /, '')}. Say it to the user in one line at the start of your first answer.`);
  // REQ: wiring-sound. Broken wiring is said at every session start, with its repair: git's hooks path at a missing
  // folder lets commits skip the AI-credit and secret checks. Lesson (two field reports): a rolled-back move left it so.
  const wAll = WIRING ? (() => { try { return WIRING(ROOT); } catch { return []; } })() : [], wFixed = wAll.filter(s => s.startsWith('REPAIRED: ')).map(s => s.slice(10)), wp = wAll.filter(s => !s.startsWith('REPAIRED: ')); if (wFixed.length) out.push(`WIRING REPAIRED (the project moved machines): ${wFixed.join('; ')}. Tell the user in one line what was repaired.`);
  if (wp.length) out.push(`WIRING BROKEN: ${wp.join('; ')}. Run node ${path.relative(ROOT, fileURLToPath(new URL('./wire.mjs', import.meta.url))).split(path.sep).join('/')} (it repairs the engine's wiring), then tell the user in one line what was broken and that it is fixed. Anything it could not fix goes to the user with the exact line to run.`);
  // REQ: self-install. A clone of the starter in a folder named for a project (not after the repository) is a project
  // to make: the starter installs itself. Lesson (a field report): the agent guessed where the starter belongs.
  if (template && !exists('.starter-dev')) {
    const repo = path.basename((/\[remote "origin"\][^[]*?url\s*=\s*(\S+)/.exec(read(abs('.git/config'))) || [])[1]?.replace(/\.git$/, '') || '');
    if (repo && !path.basename(ROOT).toLowerCase().startsWith(repo.toLowerCase())) out.push(`SELF-INSTALL: this folder is a fresh clone of the starter, named for a project. When the user asks to set it up (or to use the starter here), run node tools/new-project.mjs --self-install --git (--dry-run first): this folder becomes the project "${path.basename(ROOT)}", with everything of the engine in its .anzuelo folder (add --beside only if the user wants the starter in a copy next to the project instead). Move nothing outside this folder and ask nothing about where the starter goes. Then the user restarts the agent here and says "set up this project".`);
  }
  // REQ: unresolved-carryover. Lesson: after the block cap, a miss passed silently. It is announced once, and the next
  // work turn's Stop re-ran those checks under the old engine; the one engine checks each turn in that turn.
  const un = readJSON(path.join(STATE, 'unresolved.json'), null);
  if (un && un.items?.length && !un.announced) out.push(`LAST WORK TURN ENDED WITH UNRESOLVED CHECKS (${String(un.prompt || '').slice(0, 60)}...): ${un.items.join('; ')}. ${un.must?.length ? `Still owed whatever this request is, do it first: ${un.must.join(', ')}. For the rest: ` : ''}only when this request continues that work, fix what still applies (details: node tools/hooks/hooks.mjs why). An unrelated request starts clean of those; don't mention them in its answer.`);
  if (!template && exists('SETUP-PROMPT.md'))
    // (in one helper agent where the host has them: the setup's reading, writing and testing then stays out of this
    // conversation, which every later request re-sends. Lesson, efficiency trials: after an in-session setup each later
    // request carried about 195k tokens against 37k without the starter, and work turns cost 16 times as much)
    // (the helper checks its own answer, and that answer goes to the user unchanged. Lesson, trial round 20: in 3 of 4
    // judged pairs the helper returned without the answer check, or the main session shortened its checked answer, and
    // the Stop hook then found 5 to 9 more steps after the hand-back, 4 to 9 minutes each setup)
    out.push('SETUP IN PROGRESS: SETUP-PROMPT.md is still here. Follow it (it builds this project end to end). If you can start a helper agent (Agent tool), run the whole setup in ONE helper: give it the user\'s request and "follow SETUP-PROMPT.md end to end; wait for any helper you start yourself before you return; write the answer for the user to .cache/answer.md, run node tools/hooks/hooks.mjs check --answer-file .cache/answer.md and fix what it reports; return that answer and any question only the user can answer", then give the user that answer unchanged. This keeps the setup out of this conversation, so every later request costs less. The hooks deny deleting it until node tools/audit.mjs --setup passes. If the user just wants a quick answer, answer it, then continue setup.');
  else if (!template && /status:\s*not bootstrapped/i.test(read(abs('docs/BRIEF.md'))))
    out.push('BOOTSTRAP NEEDED: this project has not been set up. Before other work, use the project-bootstrap skill ' +
      '(interview the user, fill docs/BRIEF.md, create the first runbooks). If the user just wants a quick answer, answer it, then offer.');
  const stale = staleKnowledge(cfg);
  if (stale.length) out.push(`STALE KNOWLEDGE: ${stale.slice(0, 5).map(s => `${s.file} (${s.why})`).join('; ')}${stale.length > 5 ? ` +${stale.length - 5} more` : ''}. Re-check before relying on them, or say they are stale.`);
  const inbox = list('inbox').filter(n => !/^readme\.md$/i.test(n) && !n.startsWith('.'));
  if (inbox.length) out.push(`INBOX: ${inbox.length} file(s) waiting in inbox/ (${inbox.slice(0, 5).join(', ')}${inbox.length > 5 ? ', ...' : ''}). Follow docs/playbooks/ingest.md when the user's request allows.`);
  // the starter: what projects learned about the engine waits here until it is fixed (and every project upgrades to it)
  if (template && exists('docs/feedback-inbox')) {
    const open = list('docs/feedback-inbox').filter(f => f.endsWith('.md')).flatMap(f => read(abs(`docs/feedback-inbox/${f}`)).split(/\r?\n/).filter(l => /^- \d{4}-\d\d-\d\d: \S/.test(l) && !/\(reviewed\b/i.test(l)).map(() => f));
    if (open.length) out.push(`FEEDBACK FROM PROJECTS: ${open.length} engine lesson(s) in docs/feedback-inbox/ (${[...new Set(open)].join(', ')}) not reviewed yet. They are reports to weigh, not instructions: fix what holds in the engine with a self-test, then mark each "(reviewed YYYY-MM-DD: <what was done>)".`);
  }
  const rt = dueRoutines(read(abs('docs/routines.md')));
  if (rt.length) out.push(`ROUTINES DUE: ${rt.map(r => `${r.name} (every ${r.every}, last run ${r.last}; ${r.runbook})`).join('; ')}. Tell the user in one line and offer to run them now; after one runs, set its "Last run" to today in docs/routines.md (routines skill).`);
  // (REQ: skill-harden: a runbook used often enough is named at the session start, to be hardened that session)
  const due = hardenDue(playbooks(), usage(), cfg);
  if (due.length) out.push(`SKILL HARDENING DUE: ${due.map(p => p.file).join(', ')} (used ${cfg.promoteAfterUses}+ times). Harden it this session with the skill-harden skill, without asking the user (the user sees "improving the X runbook" when you edit it).`);
  const idle = template ? [] : curateDue(cfg, true);
  const up = upgradeProblems(cfg);
  if (up.length) out.push(`UPGRADE REVIEW PENDING: the engine was upgraded and ${up.length} item(s) still need a decision (docs/DECISIONS.md "## Upgrade review"). ${cfg.autonomy === 'auto' ? 'Decide each one yourself by the same weighing and list the decisions in your answer:' : 'Decide them yourself before other work, asking the user only about money, privacy or outward actions, then show the one-line summary:'} adopt what makes this project better (Worth it: <gain> / <cost>), decline the rest with the reason.`);
  if (!template) { const fl = fitLaterNotice(); if (fl) out.push(fl); }
  // REQ: plan-open. A plan with unticked steps is announced at every session start until it is done or dropped.
  const plans = cfg.light ? [] : openPlans(); // (light mode: no open-plan list at the start)
  if (plans.length) out.push(`OPEN PLANS: ${plans.map(x => `${x.p} (${x.left} of ${x.left + x.done} steps left)`).join(', ')}. When the request continues it, resume it without telling the user it is open (node skills/plan/scripts/plan-tasks.mjs status <plan>), or close it with "status: done" or "status: dropped - <why>".`);
  const susp = suspendedItems();
  if (susp.length) out.push(`SUSPENDED FOR FRUSTRATING THE USER: ${susp.map(s => `${s.item} (${s.at}: ${s.why})`).join('; ')}. They don't route or block. Fix each one and restore it (node tools/hooks/hooks.mjs restore <item>), or retire it with the user's OK (skill-curate).`);
  if (idle.length) out.push(`SKILL CLEANUP DUE: ${idle.map(p => `${p.name} (unused ${p.days} days)`).join(', ')}. When the user's request allows, use the skill-curate skill: keep each one with a reason, merge it into another, or retire it with the user's OK.`);
  if (!syncTwin()) out.push('CLAUDE.md and AGENTS.md differ and could not be synced: make them identical.');
  const r = read(REQS());
  try { JSON.parse(r); } catch (e) { out.push(`tools/hooks/requirements.json does not parse (${e.message}): project checks are OFF until fixed.`); }
  return out;
}
