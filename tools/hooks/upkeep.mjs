import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG, abs, config, exists, list, read, readJSON, today, walkStat } from './settings.mjs';
import { STATE, rulesText, writeState } from './state.mjs';
import { CORE_SKILLS, noteMeta, playbooks, routableSkills } from './sync.mjs';
import { FIT_FILE, fitProblems } from './fit.mjs';
import { staleWhy as sharedStaleWhy } from './knowledge.mjs';

import { usage, recordRunbookUse } from './usage.mjs'; // (the counts and their writer: usage.mjs)
export { usage, recordRunbookUse };

export const CORE_RUNBOOKS = ['project', 'plan', 'status-lines', 'trigger-words', 'engine'];
// REQ: skill-prune. Runbooks and skills nobody uses are reviewed: keep (with a reason), merge, or retire. Each one's
// clock starts when the hooks first see it, restarts on every use, and "keep: YYYY-MM-DD - <reason>" restarts it too.
export function curateDue(cfg = config(), record = false) {
  const u = usage(), now = Date.now(), due = [];
  const items = [...playbooks().filter(p => !p.name.startsWith('_') && !CORE_RUNBOOKS.includes(p.name)), ...routableSkills(cfg)]
    .filter(p => !CORE_SKILLS.includes(p.name));
  let changed = false;
  for (const p of items) {
    const e = u[p.name] ||= { uses: 0 };
    if (!e.seen) { e.seen = today(); changed = true; }
    const keep = /^(\d{4}-\d\d-\d\d)/.exec(p.fm?.keep || '')?.[1];
    const last = [e.last, e.seen, keep].filter(Boolean).sort().pop();
    const days = Math.floor((now - Date.parse(last)) / 86400_000);
    if (days >= cfg.pruneAfterDays) due.push({ name: p.name, file: p.file, days, uses: e.uses });
  }
  if (record && changed) writeState('runbook-usage.json', u);
  return due;
}

export function hardenDue(pbs, use, cfg, extra = new Set()) {
  // the engine's own runbooks are hardened in the starter, not in each project (Lesson: project.md came due after setup)
  return pbs.filter(pb => !pb.name.startsWith('_') && !(CORE_RUNBOOKS.includes(pb.name) && !exists('.starter-template')) && !pb.fm.hardened && !/^never/i.test(pb.fm.harden || '') &&
    ((use[pb.name]?.uses || 0) + (extra.has(pb.name) ? 1 : 0)) >= cfg.promoteAfterUses &&
    // used in at least two sessions (older records without sessions count as such). Lesson: reviewers found skills
    // hardened during the one session that made them, before any second real use
    (!use[pb.name]?.sessions || use[pb.name].sessions.length >= 2));
}

// ---------- freshness ----------
export function staleKnowledge(cfg = config()) {
  const out = [], now = Date.now();
  const walk = d => {
    for (const n of list(d)) {
      const p = `${d}/${n}`;
      let s; try { s = walkStat(p); } catch { continue; }
      if (s.isDirectory()) { walk(p); continue; }
      if (!/\.md$/i.test(n) || /^(README|SOURCES)\.md$/i.test(n)) continue;
      const why = sharedStaleWhy(noteMeta(p), now, cfg.volatileMaxAgeDays);
      if (why) out.push({ file: p, why });
    }
  };
  for (const d of cfg.knowledgeDirs) walk(d.replace(/\/+$/, ''));
  return out;
}

// tools/new-project.mjs --upgrade writes "## Upgrade review (date)" into docs/DECISIONS.md, one "- kind: item: ?" line
// for each thing to decide. Each "?" becomes "adopted - Worth it: <gain> / <cost>", "fixed - <how>" or "declined - <why>".
export function upgradeReview() {
  const text = read(abs('docs/DECISIONS.md'));
  const all = [...text.matchAll(/^## Upgrade review \((\d{4}-\d\d-\d\d)\)[^\n]*\n((?:(?!## )[^\n]*\n?)*)/gm)];
  const m = all[all.length - 1];
  if (!m) return null;
  // (the same reading as v2's upgradeGaps: an item whose own text holds ": " is read up to its decision. 2026-12-20)
  const items = String(m[2]).split('\n').map(l => l.match(/^- ([a-z-]+): (.+?): ((?:\?|(?:adopted|fixed|declined|later|passed|decided)\b).*|)$/i) || l.match(/^- ([a-z-]+): (.+?): (.*)$/)).filter(Boolean).map(([, kind, item, decision]) => ({ kind, item: item.trim(), decision: decision.trim() }));
  return { date: m[1], items };
}
// REQ: upgrade-review. Every item has a decision with its reason; an adopted item is really in; self-tests passed.
export function upgradeProblems(cfg = config()) {
  const r = upgradeReview(), probs = [];
  if (!r) return probs;
  const own = readJSON(CONFIG(), {}), claude = rulesText();
  for (const { kind, item, decision } of r.items) {
    const at = `"- ${kind}: ${item}"`;
    if (kind === 'self-tests' && /^\?|^$/.test(decision)) { probs.push(`${at}: run node tools/hooks/v2/selftest.mjs until it passes (never the whole selfcheck.mjs in a project: the release ran it), then write "passed"`); continue; }
    // the new candidates are decided in the fit checklist, by the AI, with the reasons there (REQ: fit-checklist)
    if (kind === 'fit') {
      // the prompt hook asks on every prompt: the full check (a survey and two git runs) is reused while the checklist,
      // config and brief are unchanged, and redone daily (the audit always runs it in full)
      // Lesson: after an upgrade the prompt hook went from 86 to 136 ms, nearly all of it this check
      const mt = p => { try { return fs.statSync(abs(p)).mtimeMs; } catch { return 0; } };
      const key = [FIT_FILE, 'tools/hooks/config.json', 'docs/BRIEF.md'].map(mt).join('|') + '|' + today();
      const cached = readJSON(path.join(STATE, 'fit-check.json'), {});
      const fp = /^\?|^$/.test(decision) ? [] : cached.key === key ? cached.probs || [] : fitProblems(cfg);
      if (!/^\?|^$/.test(decision) && cached.key !== key) writeState('fit-check.json', { key, probs: fp.slice(0, 3) });
      if (/^\?|^$/.test(decision)) probs.push(`${at}: decide the new rows in ${FIT_FILE} until node tools/fit.mjs check passes, then write "decided"`);
      else if (fp.length) probs.push(`${at}: node tools/fit.mjs check still fails (${fp.length} problem(s), first: ${fp[0]})`);
      continue;
    }
    if (/^\?|^$/.test(decision)) { probs.push(`${at}: decide it${config().autonomy === 'auto' ? '' : ' with the user'} ("adopted - Worth it: <gain> / <cost>", "fixed - <how>" or "declined - <why>")`); continue; }
    // the run record is machine state (not in git): a fresh clone or copy has none, and the decided line, written when
    // the tests passed, stands. A record here that says they fail since then still counts.
    // Lesson: a clone's first work turn was held until someone re-ran self-tests that had passed at the upgrade.
    if (kind === 'self-tests') { const st = readJSON(path.join(STATE, 'selftest.json'), null); if (st && (!st.passed || (st.at || '') < r.date) && !/^passed\b/i.test(decision)) probs.push(`${at}: run node tools/hooks/v2/selftest.mjs until it passes`); else if (st && !st.passed && (st.at || '') >= r.date) probs.push(`${at}: the self-tests fail here now: run node tools/hooks/v2/selftest.mjs and fix them`); continue; }
    if (/^declined\b/i.test(decision)) { if (decision.replace(/^declined\W*/i, '').length < 8) probs.push(`${at}: say why it was declined`); continue; }
    if (/^fixed\b/i.test(decision)) { if (decision.replace(/^fixed\W*/i, '').length < 8) probs.push(`${at}: say how it was fixed`); continue; }
    // "later - when: <condition>" defers an item to a named moment, as fit rows may (Lesson: a project's "later - when:
    // next GUI change" was rejected here though the fit checklist takes it)
    if (/^later\b/i.test(decision)) { if (!/^later\W+when\s*:\s*\S.{3,}/i.test(decision)) probs.push(`${at}: "later" needs "later - when: <the moment it is decided>"`); continue; }
    if (!/^adopted\b/i.test(decision)) { probs.push(`${at}: the decision must start with adopted, fixed, declined or "later - when: <moment>"`); continue; }
    if (!/worth it\s*:\s*\S[^/]*\/\s*\S/i.test(decision)) probs.push(`${at}: adopted needs "Worth it: <gain> / <cost>"`);
    if (kind === 'pack' && !(own.packs || []).includes(item)) probs.push(`${at}: adopted but not installed (node tools/packs.mjs install ${item})`);
    if (kind === 'skill' && !exists(`${cfg.skillsDir}/${item}/SKILL.md`)) probs.push(`${at}: adopted but not enabled (node tools/skills.mjs enable ${item})`);
    if (kind === 'merge' && exists(item.split(' ')[0])) probs.push(`${at}: adopted but ${item.split(' ')[0]} is still here: move what is special about it into the skill's "## Project lessons", then node tools/skills.mjs retire ${path.basename(item.split(' ')[0], '.md')}`);
    if (kind === 'rule' && !claude.includes(item)) probs.push(`${at}: adopted but CLAUDE.md has no rule "${item}" (project-rule skill)`);
  }
  return probs;
}

// ---------- plans: bigger additions have a checklist that outlives the session (REQ: plan-required, plan-open) ----------
// A plan in docs/plans/ is open while it has unticked boxes and no "status: done" or "status: dropped - <why>" line.
// Plans are plain markdown in the repository, so the next session, or another agent, picks up where this one stopped.
export function openPlans() {
  return list('docs/plans').filter(n => /\.md$/i.test(n) && !/^readme\.md$/i.test(n)).map(n => {
    const p = `docs/plans/${n}`, t = read(abs(p));
    return { p, left: (t.match(/^\s*[-*] \[ \]/gm) || []).length, done: (t.match(/^\s*[-*] \[[xX]\]/gm) || []).length, closed: /^status:\s*(done|dropped)/im.test(t) };
  }).filter(x => x.left && !x.closed);
}
