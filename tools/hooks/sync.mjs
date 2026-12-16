// The generated files: skill mirrors, DIRECTORY.md, the name markers, the engine checks list and the twin rules
// file, with the runbook and skill readers they need (moved whole from hooks-main.mjs: engine-v2-only 1b, S1).
// It imports neither hooks-main.mjs nor hooks.mjs.
import { menuOf } from './menu.mjs';
import { frontmatter, splitList } from './fit.mjs';
import { NAME_DOCS, namesIn, stampNames as sharedStamp } from './names.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PROJECT, ENGINE, LOCAL, split, where } from './paths.mjs';
import { nameFiles } from './setupinfo.mjs';
import { STATE, absw, rel, writeState } from './state.mjs';
import { ROOT, read, readJSON, abs, exists, list, walkStat, esc, config, re } from './settings.mjs';
import { BASE_REQUIREMENTS } from './base-checks.mjs';
import { wiredAgents } from './agents.mjs';
import { GENERATED_WRITES, flushEngineWrites } from './enginewrites.mjs';

// The project's checks file (requirements.json), where the layout keeps it.
export const REQS = () => where('tools/hooks/requirements.json');
// A note's frontmatter fields and first heading, cached by mtime and size in tools/hooks/state/note-meta.json, so the
// hooks stat a knowledge base instead of reading it. Lesson: 3000 notes were read whole at every prompt and stop.
export let NOTE_META = null, noteMetaDirty = false;
export function noteMeta(p) {
  if (!NOTE_META) { NOTE_META = readJSON(path.join(STATE, 'note-meta.json'), {}); process.on('exit', () => { if (noteMetaDirty) try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(path.join(STATE, 'note-meta.json'), JSON.stringify(NOTE_META)); } catch { } }); }
  let s; try { s = fs.statSync(abs(p)); } catch { return {}; }
  const c = NOTE_META[p];
  if (c && c.m === s.mtimeMs && c.s === s.size) return c;
  const text = read(abs(p)), fm = frontmatter(text) || {};
  const e = { m: s.mtimeMs, s: s.size, topic: fm.topic || '', checked: fm.checked || '', next_check: fm.next_check || '', volatile: fm.volatile || '', heading: firstHeading(text) };
  NOTE_META[p] = e; noteMetaDirty = true;
  return e;
}
// A runbook's or skill's triggers, minus the ones the project took out with "triggers_removed:" (upgrades keep both).
// Lesson: an adopted project narrowed the knowledge pack's "make me a" and "import this", and every upgrade put them back.
export const triggersOf = fm => { const off = new Set(splitList(fm?.triggers_removed)); return splitList(fm?.triggers).filter(t => !off.has(t)); };
// ---------- project content ----------
// The runbooks and routable skills are read several times per hook run; each is rebuilt only when a file in its
// folder changed (name, size or time), so an edit in the same process is still seen. Lesson: the prompt hook read
// every runbook and skill three times per prompt.
export const folderKey = (dir, file = f => f) => { try { return list(dir).map(n => { const p = abs(`${dir}/${file(n)}`); try { const s = fs.statSync(p); return `${n}:${s.size}:${s.mtimeMs}`; } catch { return n; } }).join('|'); } catch { return ''; } };
export const memo = (id, key, build) => { const c = memo.c ||= new Map(); const k = key(); const hit = c.get(id); if (hit && hit.k === k) return hit.v; const v = build(); c.set(id, { k, v }); return v; };
export function playbooks() { return memo('playbooks', () => folderKey('docs/playbooks'), () => playbooksRead()); }
export function playbooksRead(dir = 'docs/playbooks') {
  const out = [];
  const own = dir === 'docs/playbooks';
  for (const f of list(dir)) {
    if (!f.endsWith('.md') || f === '_TEMPLATE.md') continue;
    const file = `${dir}/${f}`;
    const text = read(abs(file));
    const fm = frontmatter(text) || {};
    let triggerRe = null;
    try { if (fm.trigger_regex) triggerRe = re(fm.trigger_regex); } catch {}
    const name = fm.name || f.replace(/\.md$/, '');
    // Every runbook has a skill: skills/<name>/ (generated) unless "skill:" points at a hand-written one.
    // (a starter runbook has none)
    const skillName = name.startsWith('_') || !own ? '' : (/(?:^|\/)skills\/([^/]+)\//.exec((fm.skill || '').replace(/\\/g, '/'))?.[1] || name);
    out.push({ file, name, fm, text, triggers: triggersOf(fm), triggerRe, skillName });
  }
  return out;
}

// Hand-written skills that no runbook owns (core skills like debug, enabled library skills) route by their own
// "triggers:" frontmatter, exactly like runbooks, and need a check of their own ("when": {"skillUsed": "<name>"}).
export function routableSkills(cfg = config()) {
  const dir = cfg.skillsDir;
  return memo(`skills:${dir}`, () => `${folderKey(dir, n => `${n}/SKILL.md`)}#${folderKey('docs/playbooks')}`, () => routableSkillsRead(dir));
}
export const routableSkillsRead = (skillsDir) => {
  const cfg = { skillsDir };
  const owned = new Set(playbooks().map(pb => pb.skillName));
  const out = [];
  for (const n of list(cfg.skillsDir)) {
    const file = `${cfg.skillsDir}/${n}/SKILL.md`;
    if (!exists(file) || owned.has(n)) continue;
    const text = read(abs(file));
    if (/^generated:\s*true/m.test(text)) continue;
    const fm = frontmatter(text) || {};
    if (fm.runbook) continue; // part of a runbook's procedure ("runbook: docs/playbooks/x.md"): routed and checked through it
    // a skill's "trigger_regex:" routes it the same as a runbook's. Lesson: skills could set one and it was never read.
    let triggerRe = null;
    try { if (fm.trigger_regex) triggerRe = re(fm.trigger_regex); } catch { }
    out.push({ name: n, file, fm, text, triggers: triggersOf(fm), triggerRe, skillName: n });
  }
  return out;
}
// (menu codes: tools/hooks/menu.mjs, shared with engine v2; moved whole 2026-11-10)
export const menu = () => menuOf(ROOT);
// ---------- shared checks ----------
// The rules inline in the root AGENTS.md, for Codex (engine in .anzuelo/): a marked block refreshed from the rules the
// engine loads (the local copy, else the engine's), the project's own text outside it never touched. A file holding
// only the block is made per machine and kept out of git, like CLAUDE.local.md; once the project writes its own text
// there, it is the project's file and the ignore line goes. Review of the move, 2026-12-13: a pointer to the rules
// depended on the model choosing to open it.
export const RULES_BLOCK = /<!-- anzuelo:rules[^\n]*-->\r?\n[\s\S]*?<!-- \/anzuelo:rules -->\r?\n?/;
const RULES_IGNORE = '/AGENTS.md', IGNORE_MARK = '# The project engine and its wiring (made on each machine, never committed)'; // (wire.mjs GITIGNORE_MARK; a test pins them equal)
// (the block's markers: 'none', 'one' (a start, then its end) or 'broken' (a start without its end, out of order, or
// more than one). Broken: nothing is written or stripped, since the match would span the project's own text. Review, 2026-12-13)
// (a start line that lost its "-->" is broken too: RULES_BLOCK wouldn't match it, and sync would add a second block)
export const rulesMarks = t => { const s = (t.match(/<!-- anzuelo:rules/g) || []).length, ok = (t.match(/<!-- anzuelo:rules[^\n]*-->/g) || []).length, e = (t.match(/<!-- \/anzuelo:rules -->/g) || []).length;
  return !s && !e ? 'none' : s === 1 && ok === 1 && e === 1 && t.indexOf('<!-- anzuelo:rules') < t.indexOf('<!-- /anzuelo:rules -->') ? 'one' : 'broken'; };
function syncRulesBlock() {
  try {
    if (!wiredAgents(config().wireAgents).includes('codex')) return true; // (Codex installed or named: agents.mjs)
    const f = path.join(PROJECT, 'AGENTS.md'), had = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null, rules = read(where('AGENTS.md'));
    if (!rules) return true;
    if (had !== null && rulesMarks(had) === 'broken') return false; // (the audit names it; the file is left as it is)
    // (the project's own AGENTS.md, without the block, gets it only on the project's yes (codexRules, asked at install or
    // upgrade); a no leaves the file alone. Oversight, 2026-12-13: an adopted project's tracked rules files are never
    // changed unasked)
    const choice = config().codexRules;
    if (choice === false || (had !== null && had.trim() && rulesMarks(had) === 'none' && choice !== true)) return true;
    const block = `<!-- anzuelo:rules: made by the engine from its rules on each sync; write outside this block -->\n${rules.replace(/\s*$/, '\n')}<!-- /anzuelo:rules -->\n`;
    const next = had === null ? block : RULES_BLOCK.test(had) ? had.replace(RULES_BLOCK, () => block) : `${had.replace(/\s*$/, '\n\n')}${block}`;
    if (next !== had) fs.writeFileSync(f, next);
    rulesIgnored(!next.replace(RULES_BLOCK, '').trim());
    return true;
  } catch { return false; }
}
// The ignore line for a block-only AGENTS.md, right under the engine's mark in .gitignore or git's exclude file
// (wherever the wiring put its block), added or taken out. No git process: the exclude file is found from .git.
export function rulesIgnored(on, root = PROJECT) {
  const gitDir = (() => { const g = path.join(root, '.git'); try { if (fs.statSync(g).isDirectory()) return g; const d = path.resolve(root, /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(g, 'utf8'))[1].trim()); try { return path.resolve(d, fs.readFileSync(path.join(d, 'commondir'), 'utf8').trim()); } catch { return d; } } catch { return null; } })();
  for (const g of [path.join(root, '.gitignore'), ...(gitDir ? [path.join(gitDir, 'info', 'exclude')] : [])]) {
    let t; try { t = fs.readFileSync(g, 'utf8'); } catch { continue; }
    const i = t.indexOf(IGNORE_MARK); if (i < 0) continue;
    const eol = t.indexOf('\n', i) + 1 || t.length, has = t.slice(eol).split(/\r?\n/)[0] === RULES_IGNORE;
    if (on && !has) fs.writeFileSync(g, `${t.slice(0, eol)}${eol === t.length && !t.endsWith('\n') ? '\n' : ''}${RULES_IGNORE}\n${t.slice(eol)}`);
    if (!on && has) fs.writeFileSync(g, t.slice(0, eol) + t.slice(eol).replace(/^[^\n]*\n?/, ''));
  }
}
export function syncTwin() {
  // (with the engine in .anzuelo/engine there is no twin: CLAUDE.local.md imports the rules, and a project's own
  // CLAUDE.md is its own. Codex reads only the root AGENTS.md and follows no import: the rules go there inline, below)
  if (split) return syncRulesBlock();
  // CLAUDE.md (Claude Code) and AGENTS.md (Codex and other agents) are twins: the newer one wins.
  // Only files that both declare the twin contract are synced. Lesson-in-advance: an adopted folder may have its own,
  // different CLAUDE.md and AGENTS.md, and an automatic "newer wins" copy would destroy one of them.
  const a = abs('CLAUDE.md'), b = abs('AGENTS.md');
  const twin = t => /are twins|keep the two identical/i.test(t); // the twin note at the top of both files
  try {
    if (!fs.existsSync(a)) return true;
    const ta = read(a);
    if (!fs.existsSync(b)) { if (twin(ta)) fs.copyFileSync(a, b); return true; }
    const tb = read(b);
    if (ta === tb) return true;
    if (!twin(ta) && !twin(tb)) return true;   // not managed (adopted folder before bootstrap): leave both alone
    if (!twin(ta) || !twin(tb)) return false;  // half-merged: a person has to finish it
    if (fs.statSync(a).mtimeMs >= fs.statSync(b).mtimeMs) fs.writeFileSync(b, ta); else fs.writeFileSync(a, tb);
    return read(a) === read(b);
  } catch { return false; }
}
// A runbook used promoteAfterUses times gets its skill hardened once: repeated steps become scripts, pitfalls are added,
// and "Done when" items become checks. Marked "hardened: YYYY-MM-DD" (or "harden: never - <reason>") in the runbook.
// The engine's own skills and runbooks: upgraded from the starter, never pruned.
export const CORE_SKILLS = ['project-bootstrap', 'project-rule', 'runbook-create', 'skill-harden', 'skill-curate', 'project-sweeps',
  'session-handoff', 'security-review', 'plan', 'debug', 'parallel-agents', 'research', 'skill-finder', 'obsidian', 'learn-from-upset', 'efficiency-review', 'goal-loop'];
// ---------- generated files: skills for runbooks, skill mirrors, the directory ----------
export const GEN_START = '<!-- generated:start', GEN_END = '<!-- generated:end -->';
// A mirror file still carrying the exact time sync stamped on it, newer than its source and the engine, is what this
// engine wrote from that source: no need to read both again. Anything that touched it since (a hand edit, a stale
// copy) changed its time, so it is read and rewritten. Lesson: with every skill on, the Stop hook re-read hundreds of
// mirror files each turn (~400 ms); a first try that trusted "newer than the source" left a stale mirror in place.
export let ENGINE_MTIME = 0, MIRROR_STAMPS = null, STAMPS_DIRTY = false;
export const stamps = () => (MIRROR_STAMPS ||= readJSON(path.join(STATE, 'mirror-stamps.json'), {}));
export const mirrorFresh = (src, dst) => {
  try {
    ENGINE_MTIME ||= fs.statSync(fileURLToPath(import.meta.url)).mtimeMs;
    const st = stamps()[dst];
    // the source must have the very time it had when stamped: a restore can bring back an older time
    // (Lesson: after a rollback the restored skill's mirror kept the newer engine's copy)
    // ...and its size: a restore can also bring back other content under the stamped time (seen once in a trial)
    const s = fs.statSync(abs(src));
    return !!st && st.t === fs.statSync(abs(dst)).mtimeMs && st.s === s.mtimeMs && st.z === s.size && (st.e ?? st.t) >= ENGINE_MTIME;
  } catch { return false; }
};
// (the engine's own time goes into the stamp; a mirror found current keeps its file time. Lesson: re-stamping touched
// every mirror file after a fresh clone, which looked like the turn's work to other tools watching file times)
export const stampMirror = (dst, src) => { try { ENGINE_MTIME ||= fs.statSync(fileURLToPath(import.meta.url)).mtimeMs; const s = fs.statSync(abs(src)); stamps()[dst] = { t: fs.statSync(abs(dst)).mtimeMs, s: s.mtimeMs, z: s.size, e: ENGINE_MTIME }; STAMPS_DIRTY = true; } catch { } };
export const saveStamps = () => { if (STAMPS_DIRTY) { writeState('mirror-stamps.json', MIRROR_STAMPS); STAMPS_DIRTY = false; } };
export const writeIfChanged = (p, text) => { if (read(abs(p)) === text) return false; fs.mkdirSync(path.dirname(absw(p)), { recursive: true }); fs.writeFileSync(absw(p), text); GENERATED_WRITES.add(p); return true; };
export const firstHeading = text => (/^#\s+(.+)$/m.exec(text || '') || [, ''])[1].replace(/^Playbook:\s*/i, '').trim();
export const doneWhen = text => (/^##\s+Done when[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im.exec(text || '') || [, ''])[1].trim();
// The skill for a runbook: an entry point any skill-capable agent can trigger; the runbook stays the procedure.
export function generatedSkill(pb) {
  const trig = pb.triggers.slice(0, 14).join(', ');
  let desc = `${(pb.fm.summary || firstHeading(pb.text)).replace(/\.$/, '')}. Use when this runbook's situation comes up (docs/playbooks/${pb.name}.md)${trig ? `, e.g. the user says: ${trig}` : ''}.`;
  if (desc.length > 1000) desc = desc.slice(0, 997) + '...';
  const old = read(abs(`skills/${pb.skillName}/SKILL.md`));
  const extra = old.includes(GEN_END) ? old.slice(old.indexOf(GEN_END) + GEN_END.length) : '\n\n<!-- Skill-only material goes below: notes for scripts/ and assets/ in this folder. Hardening moves repeatable steps into scripts/. -->\n';
  return `---\nname: ${pb.skillName}\ndescription: ${desc.replace(/\n/g, ' ')}\nrunbook: docs/playbooks/${pb.name}.md\ngenerated: true\n---\n` +
    `${GEN_START} from docs/playbooks/${pb.name}.md by tools/hooks/hooks.mjs: edit the runbook, not this block -->\n` +
    `# ${firstHeading(pb.text) || pb.name}\n\nOpen \`docs/playbooks/${pb.name}.md\` and follow every step in order. It is the procedure, and the hooks check its "Done when" list.\n` +
    (doneWhen(pb.text) ? `\n## Done when\n${doneWhen(pb.text)}\n` : '') + `${GEN_END}${extra.startsWith('\n') ? '' : '\n'}${extra}`;
}
// A mirror's Markdown with each relative link re-pointed from the mirror's folder to the same target, so it resolves
// from both places. Links into the skill's own folder stay as they are (the mirror has those files too); code is left
// alone. Lesson: a mirror at another depth (.agents/skills/plan/) kept skills/plan/'s "../../docs/plans/README.md",
// which pointed one folder short there.
export function mirrorText(text, srcDir, mirrorDir, skillDir = srcDir) {
  const fix = t => {
    if (!t || /^([a-z][a-z0-9+.-]*:|#|\/|\\|<|\{)/i.test(t)) return t;
    const i = t.search(/[?#]/), file = i < 0 ? t : t.slice(0, i), rest = i < 0 ? '' : t.slice(i);
    let target; try { target = path.posix.normalize(path.posix.join(srcDir, decodeURI(file))); } catch { return t; }
    if (target === skillDir || target.startsWith(skillDir + '/') || target.startsWith('..')) return t;
    const rel = path.posix.relative(mirrorDir, target) || '.';
    return (file.endsWith('/') && !rel.endsWith('/') ? rel + '/' : rel).replace(/ /g, '%20') + rest;
  };
  return String(text).split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part, i) => i % 2 ? part
    : part.replace(/(\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g, (m, a, t, b) => a + fix(t) + b)
      .replace(/^(\s*\[[^\]]+\]:\s+)(\S+)/gm, (m, a, t) => a + fix(t))).join('');
}
export function syncSkills(cfg = config()) {
  const changed = [];
  for (const pb of playbooks()) {
    if (!pb.skillName || pb.fm.skill) continue; // hand-written skill named in the runbook
    const p = `${cfg.skillsDir}/${pb.skillName}/SKILL.md`;
    const old = read(abs(p));
    if (old && !/^generated:\s*true/m.test(old)) continue; // a hand-written skill already uses this name
    if (writeIfChanged(p, generatedSkill(pb))) changed.push(p);
  }
  // a generated skill whose runbook is gone, or now names a skill of its own, is removed (it would route twice)
  const own = new Set(playbooks().filter(pb => pb.skillName && !pb.fm.skill).map(pb => pb.skillName));
  for (const n of list(cfg.skillsDir)) if (!own.has(n) && /^generated:\s*true/m.test(read(abs(`${cfg.skillsDir}/${n}/SKILL.md`)))) { fs.rmSync(absw(`${cfg.skillsDir}/${n}`), { recursive: true, force: true }); changed.push(`${cfg.skillsDir}/${n}/SKILL.md`); }
  // mirrors: exact copies where an agent discovers skills natively; each mirrored folder carries a marker
  const names = list(cfg.skillsDir).filter(n => exists(`${cfg.skillsDir}/${n}/SKILL.md`));
  for (const m of cfg.skillMirrors) {
    for (const n of names) {
      // (a folder there without the copy marker is the project's own skill, never overwritten. Oversight, 2026-11-13)
      if (exists(`${m}/${n}`) && !exists(`${m}/${n}/.mirror`)) continue;
      const copy = d => { for (const f of list(`${cfg.skillsDir}/${n}${d}`)) { const src = `${cfg.skillsDir}/${n}${d}/${f}`; if (fs.statSync(abs(src)).isDirectory()) copy(`${d}/${f}`);
        else if (mirrorFresh(src, `${m}/${n}${d}/${f}`)) continue;
        else {
          const dst = `${m}/${n}${d}/${f}`;
          writeIfChanged(dst, /\.md$/i.test(f) ? mirrorText(read(abs(src)), `${cfg.skillsDir}/${n}${d}`, `${m}/${n}${d}`, `${cfg.skillsDir}/${n}`) : read(abs(src)));
          // written or confirmed current: stamp it, so the next turn skips it (mirrors are outside change detection)
          stampMirror(dst, src);
        } } };
      copy('');
      writeIfChanged(`${m}/${n}/.mirror`, `generated copy of ${cfg.skillsDir}/${n}/ - edit that folder, not this one\n`);
      // Lesson: files removed from a skill stayed in its mirror, so agents kept loading a script or reference that was gone.
      const prune = d => { for (const f of list(`${m}/${n}${d}`)) { const p = `${m}/${n}${d}/${f}`, src = `${cfg.skillsDir}/${n}${d}/${f}`; if (!d && f === '.mirror') continue;
        let s; try { s = walkStat(p); } catch { continue; }
        if (!exists(src) || fs.statSync(abs(src)).isDirectory() !== s.isDirectory()) fs.rmSync(absw(p), { recursive: true, force: true }); else if (s.isDirectory()) prune(`${d}/${f}`); } };
      prune('');
    }
    for (const n of list(m)) if (!names.includes(n) && exists(`${m}/${n}/.mirror`)) fs.rmSync(absw(`${m}/${n}`), { recursive: true, force: true });
  }
  if (split) excludeCopies(PROJECT, cfg.skillMirrors.flatMap(m => list(m).filter(n => exists(`${m}/${n}/.mirror`)).map(n => `/${m}/${n}/`)));
  saveStamps();
  return changed;
}
// With the engine in .anzuelo/engine, git's local exclude file lists each engine skill copy on its own (never the skill
// folders whole), in one marked block kept current: the project's own skills there stay visible to git.
export const COPIES_MARK = '# The engine\'s skill copies (made on each machine; the project\'s own skills stay in git)', COPIES_END = '# end of the engine\'s skill copies';
export const gitExcludeFile = dir => { const g = path.join(dir, '.git'); try { if (fs.statSync(g).isDirectory()) return path.join(g, 'info', 'exclude');
  const gd = path.resolve(dir, /gitdir:\s*(.+)/.exec(fs.readFileSync(g, 'utf8'))[1].trim()), cd = path.join(gd, 'commondir');
  return path.join(fs.existsSync(cd) ? path.resolve(gd, fs.readFileSync(cd, 'utf8').trim()) : gd, 'info', 'exclude'); } catch { return null; } };
export function excludeCopies(dir, lines) {
  const f = gitExcludeFile(dir); if (!f) return; let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch { }
  const block = lines.length ? `${COPIES_MARK}\n${[...new Set(lines)].sort().join('\n')}\n${COPIES_END}\n` : '', rx = new RegExp(`${esc(COPIES_MARK)}\\r?\\n[\\s\\S]*?${esc(COPIES_END)}\\r?\\n?`);
  const next = rx.test(t) ? t.replace(rx, block) : block ? `${t}${t && !t.endsWith('\n') ? '\n' : ''}${t ? '\n' : ''}${block}` : t;
  if (next !== t) try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, next); } catch { }
}
export function directoryBlock(cfg = config()) {
  const pbs = playbooks().filter(pb => !pb.name.startsWith('_'));
  const { reqs } = loadRequirements();
  const { codes } = menu();
  const cell = s => String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  const checksFor = pb => [...reqs.filter(q => q && q.enabled !== false && ([q.when?.playbookUsed, q.when?.playbookRouted].includes(pb.name) || q.forces === pb.name)).map(q => q.tag),
    ...splitList((pb.fm.checks || '').replace(/^core:?/i, '').replace(/^none.*$/i, ''))];
  // One short line per runbook and skill, with its link: the full description and triggers live in the file itself.
  // Lesson: rows carrying whole descriptions and trigger lists pushed this always-read file past the loaded budget.
  const short = (s, n = 64) => { const t = cell(s).split(/(?<=[.!?])\s/)[0].replace(/\.$/, ''); return t.length > n ? t.slice(0, t.lastIndexOf(' ', n - 3) > 20 ? t.lastIndexOf(' ', n - 3) : n - 3) + '...' : t; };
  const lines = [`${GEN_START}: rebuilt by tools/hooks/hooks.mjs from runbook, skill, check and knowledge files. Edit those, not this block -->`,
    '## 1. When this happens or is asked → use this', 'Open the runbook; its triggers and steps are in the file.', '', '| Runbook | When | Checks | Menu |', '|---|---|---|---|'];
  for (const pb of pbs) {
    const menuCode = Object.entries(codes).filter(([, r]) => r.playbook === `${pb.name}.md`).map(([c]) => c).join(', ');
    // (the skill link stays: it is how the runbook's skill joins the notes graph)
    lines.push(`| [${pb.name}](docs/playbooks/${pb.name}.md)${pb.skillName && exists(`${cfg.skillsDir}/${pb.skillName}/SKILL.md`) ? ` ([skill](${cfg.skillsDir}/${pb.skillName}/SKILL.md))` : ''} | ${short(pb.fm.summary || firstHeading(pb.text))} | ${cell(checksFor(pb).join(', ')) || '(none)'} | ${menuCode} |`);
  }
  lines.push('| [_fallback](docs/playbooks/_fallback.md) | Anything else: do it, then create a runbook (runbook-create) | runbook-exists | |');
  lines.push('', '## 2. Skills', 'Skills marked "own route" are matched directly by what the request says (the prompt hook prints `SKILL:`); the',
    'others are the skill side of a runbook in §1. What each does and when: its SKILL.md.', '', '| Skill | What it does | Route | Checks |', '|---|---|---|---|');
  const own = new Map(routableSkills(cfg).map(s => [s.name, s]));
  for (const n of list(cfg.skillsDir).filter(n => exists(`${cfg.skillsDir}/${n}/SKILL.md`)).sort()) {
    const fm = frontmatter(read(abs(`${cfg.skillsDir}/${n}/SKILL.md`))) || {};
    const s = own.get(n);
    const rb = fm.runbook || `docs/playbooks/${n}.md`;
    if (!s && fm.generated === 'true') continue; // a runbook's generated skill: its row is in §1
    const how = s ? 'own route' : `via [${rb.split('/').pop()}](${rb})`;
    const checks = s ? [...reqs.filter(q => q && q.enabled !== false && (q.when?.skillUsed === n || q.forces === n)).map(q => q.tag), ...splitList((fm.checks || '').replace(/^core:?/i, '').replace(/^none.*$/i, ''))] : [];
    lines.push(`| [${n}](${cfg.skillsDir}/${n}/SKILL.md) | ${short(fm.description, 70)} | ${how} | ${s ? cell(checks.join(', ')) || '(none)' : 'see §1'} |`);
  }
  lines.push('', '## 3. Checks and standards', '| File | What it is |', '|---|---|');
  for (const f of list('docs/checks').filter(f => f.endsWith('.md')).sort()) lines.push(`| [${f}](docs/checks/${f}) | ${cell(firstHeading(read(abs(`docs/checks/${f}`))))} |`);
  const know = [];
  const walk = d => { for (const n of list(d)) { const p = `${d}/${n}`; try { if (walkStat(p).isDirectory()) walk(p); else if (/\.md$/i.test(n) && !/^(README|SOURCES)\.md$/i.test(n)) know.push(p); } catch { } } };
  walk('docs/knowledge');
  // the project's own knowledge folders (an existing vault): one row each, so a big vault doesn't flood the map
  const ownDirs = cfg.knowledgeDirs.map(d => d.replace(/\/+$/, '')).filter(d => d !== 'docs/knowledge' && exists(d));
  if (exists('docs/knowledge') || ownDirs.length) {
    lines.push('', '## 4. Knowledge', '| File | Topic | Checked |', '|---|---|---|');
    if (!know.length && !ownDirs.length) lines.push('| (none yet) | | |');
    // up to knowledgeRows notes get a row each; more are one row per folder, so a big knowledge base neither floods this
    // always-read map nor makes every hook read thousands of files. Lesson: 3000 notes made the Stop hook take 4 s.
    if (know.length <= cfg.knowledgeRows) for (const p of know.sort()) { const fm = noteMeta(p); lines.push(`| [${p.replace(/^docs\/knowledge\//, '')}](${p}) | ${cell(fm.topic || fm.heading)} | ${cell(fm.checked)} |`); }
    else {
      const by = new Map();
      for (const p of know) { const top = p.replace(/^docs\/knowledge\//, '').split('/'); const k = top.length > 1 ? `docs/knowledge/${top[0]}` : 'docs/knowledge'; by.set(k, (by.get(k) || 0) + 1); }
      for (const [d, n] of [...by].sort()) lines.push(`| [${d.replace(/^docs\/knowledge\/?/, '') || '(top level)'}/](${d}/) | ${n} notes | |`);
    }
    for (const d of ownDirs) {
      const mine = []; const w = p0 => { for (const n of list(p0)) { const p = `${p0}/${n}`; try { if (walkStat(p).isDirectory()) w(p); else if (/\.md$/i.test(n)) mine.push(p); } catch { } } }; w(d);
      lines.push(`| [${d}/](${d.split('/').map(encodeURIComponent).join('/')}/) | the project's own notes (${mine.length} files) | |`);
    }
  }
  // The starter itself: every pack and library file it can add, linked, so its whole map shows in Obsidian's graph.
  if (exists('.starter-template')) {
    const mds = d => { const out = []; const w = p => { for (const n of list(p)) { const q = `${p}/${n}`; try { if (walkStat(q).isDirectory()) w(q); else if (n.endsWith('.md')) out.push(q); } catch { } } }; w(d); return out.sort(); };
    const link = p => `[${p.split('/').slice(-2).join('/')}](${p})`;
    lines.push('', '## 5. What this starter can add (packs and library skills)', '| Pack or skill | Files |', '|---|---|');
    for (const p of list('packs').filter(p => exists(`packs/${p}/pack.json`)).sort()) lines.push(`| ${p} pack | ${mds(`packs/${p}/files`).map(link).join(', ')} |`);
    for (const s of list('library/skills').sort()) lines.push(`| ${s} (library) | ${mds(`library/skills/${s}`).map(link).join(', ')} |`);
  }
  lines.push(GEN_END);
  return lines.join('\n');
}
export function syncDirectory(cfg = config()) {
  const text = read(abs('DIRECTORY.md'));
  if (!text) return false;
  const s = text.indexOf(GEN_START), e = text.indexOf(GEN_END);
  if (s < 0 || e < 0) return false;
  return writeIfChanged('DIRECTORY.md', text.slice(0, s) + directoryBlock(cfg) + text.slice(e + GEN_END.length));
}
// ---------- names: every name the user may change is written once, in docs/names.json ----------
// Docs show a name inside a marker, <!--name:KEY-->value<!--/name-->, which sync refills from the file. Code reads the
// file. Renaming is then one edit to docs/names.json plus a sync. Keys starting with "_" are notes, not names.
// (the name check, shared with v2 and the audit: tools/hooks/names.mjs, moved whole 2026-11-10)
export const names = () => namesIn(ROOT);
export const stampNames = (text, nm = names()) => sharedStamp(text, nm);
// Refill every marker when docs/names.json changed since the last fill (the stamp keeps this off the hot path).
export function syncNames(cfg = config(), { force = false } = {}) {
  const nm = names(), key = JSON.stringify(nm), stampFile = path.join(STATE, 'names.json');
  if (!force && readJSON(stampFile, {}).names === key) return [];
  const changed = [];
  // (an engine file read from .anzuelo/engine keeps its markers as shipped: refilling one would copy it into local, and
  // the local copy would no longer get the engine's updates)
  const engines = p => split && !path.relative(ENGINE, abs(p)).startsWith('..');
  // (nor any file of the project itself: in that layout only the engine's own local copies are refilled. Lesson (a
  // review of a large app, 2026-11-13): an app's own tracked docs and pages holding a marker would have been rewritten)
  const projects = p => split && path.relative(LOCAL, abs(p)).startsWith('..');
  for (const p of nameFiles(cfg)) { if (engines(p) || projects(p)) continue; const t = read(abs(p)); if (NAME_DOCS.test(p) && t.includes('<!--name:') && writeIfChanged(p, stampNames(t, nm))) changed.push(p); }
  writeState('names.json', { names: key });
  return changed;
}
export function syncAll(cfg = config()) {
  try { syncSkills(cfg); syncDirectory(cfg); syncNames(cfg); syncEngineChecks(); syncTwin(); flushEngineWrites(); return true; } catch (e) { process.stderr.write(`[hooks sync] ${e.message}\n`); return false; }
}
// The core skills' checks as the starter ships them (tools/hooks/engine-checks.json, an engine file). An upgrade compares
// a project's entry with the copy it got last time: unchanged since then means refresh it; different means the project
// edited it, so it is kept. Written only in the starter itself, from its requirements.json.
export const ENGINE_CHECKS = 'tools/hooks/engine-checks.json';
export const isEngineCheck = r => !!r && !r.pack && !r.skill && (r.engine === true || CORE_SKILLS.includes(r.when?.skillUsed) || r.when?.playbookUsed === 'plan' || CORE_SKILLS.includes(r.forces)); // ("engine": true ships a rule's check tied to no skill, such as handoff-checked)
// Every check the starter ships, keyed by tag: the core skills' checks, each pack's (tagged "pack", as packs.mjs install
// adds them) and each library skill's (tagged "skill", as skills.mjs enable adds them). Read from the starter's own files.
// Lesson: upgrades merged only the core checks, so a project's installed packs and enabled library skills never got
// their new checks: the live hooks skipped them while the self-tests (which load the starter's checks) ran them.
export function shippedChecks(root = ROOT) {
  const rj = p => { try { return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')); } catch { return null; } };
  const out = [...((rj('tools/hooks/requirements.json') || {}).requirements || []).filter(isEngineCheck)];
  let packs = []; try { packs = fs.readdirSync(path.join(root, 'packs')).sort(); } catch { }
  for (const p of packs) for (const q of (rj(`packs/${p}/pack.json`) || {}).requirements || []) out.push({ ...q, pack: p });
  for (const e of (rj('library/catalog.json') || {}).skills || []) for (const q of e.requirements || []) out.push({ ...q, skill: e.name });
  const seen = new Set();
  return out.filter(r => r && r.tag && !seen.has(r.tag) && seen.add(r.tag));
}
// A check's fingerprint for the upgrade's comparison. What a project sets on purpose is not an edit: switching it off,
// the app pack's code folders and version file (packs.mjs configure app), and the pack / skill labels older releases
// didn't write. Lesson: older pack checks without the "pack" label all looked edited, and were kept as "custom".
export function checkKey(r) {
  const c = JSON.parse(JSON.stringify(r || {})); for (const k of ['enabled', 'custom', 'pack', 'skill']) delete c[k];
  if (c.codeGlobs && c.when) delete c.when.filesChanged; if (c.tag === 'version-bump' && c.require) delete c.require.filesChanged;
  const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
  return createHash('sha1').update(JSON.stringify(canon(c))).digest('hex').slice(0, 12);
}
// Every version of each check the starter has ever shipped, by fingerprint (an engine file, grown by sync in the
// starter). A project entry equal to any earlier shipped version was never edited, even without the last copy.
// Lesson: projects from before engine-checks.json existed had no base to compare with, so every older check that
// differed from the newest one counted as a local edit.
export const ENGINE_CHECKS_HISTORY = 'tools/hooks/engine-checks-history.json';
export function syncEngineChecks() {
  if (!exists('.starter-template')) return;
  const own = readJSON(REQS(), null);
  if (!own || !Array.isArray(own.requirements)) return;
  const now = shippedChecks();
  writeIfChanged(ENGINE_CHECKS, JSON.stringify({ _comment: 'Generated by tools/hooks/hooks.mjs sync in the starter: every check as shipped (core skills, packs with "pack", library skills with "skill"). Upgrades compare a project\'s entries with this copy (a 3-way merge), so local edits are kept. Do not edit.', requirements: now }, null, 2) + '\n');
  const hist = readJSON(abs(ENGINE_CHECKS_HISTORY), {}), seen = hist.versions || {};
  for (const r of now) { const k = checkKey(r); if (!(seen[r.tag] ||= []).includes(k)) seen[r.tag].push(k); }
  const sorted = Object.fromEntries(Object.keys(seen).sort().map(t => [t, seen[t]]));
  writeIfChanged(ENGINE_CHECKS_HISTORY, JSON.stringify({ _comment: 'Generated by tools/hooks/hooks.mjs sync in the starter: the fingerprint (checkKey) of every version of every check ever shipped. Upgrades treat a project entry matching one as unedited. Do not edit.', versions: sorted }, null, 2) + '\n');
}
export function loadRequirements() {
  const raw = read(REQS());
  let j;
  try { j = JSON.parse(raw || '{}'); } catch (e) { return { reqs: [...BASE_REQUIREMENTS], error: e.message, disabled: [] }; }
  const file = Array.isArray(j.requirements) ? j.requirements : [];
  const disabled = (Array.isArray(j.disabled) ? j.disabled : []).filter(d => d && d.tag && d.reason);
  const off = new Set([...file.map(r => r && r.tag), ...disabled.map(d => d.tag)]);
  return { reqs: withKnowledgeDirs([...BASE_REQUIREMENTS.filter(b => !off.has(b.tag)), ...file]), fileReqs: file, error: null, disabled };
}
// The checks name docs/knowledge; each extra knowledge folder (config knowledgeDirs) is added next to it: a glob gets a
// twin for each folder, and a pattern that names the folder matches any of them.
export const knowledgeRe = (cfg = config()) => `(?:${cfg.knowledgeDirs.map(d => esc(d.replace(/\/+$/, '')) + '/').join('|')})`;
export function withKnowledgeDirs(reqs) {
  const cfg = config(), extra = cfg.knowledgeDirs.map(d => d.replace(/\/+$/, '')).filter(d => d !== 'docs/knowledge');
  if (!extra.length) return reqs;
  const PATTERN = /^(answerMatches|answerNotMatches|promptMatches|promptNotMatches|resultMatches|pattern)$/;
  const fix = (v, k) => Array.isArray(v) ? v.flatMap(s => typeof s === 'string' && s.startsWith('docs/knowledge/') ? [s, ...extra.map(d => d + s.slice('docs/knowledge'.length))] : [fix(s, k)])
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, fix(vv, kk)]))
    : typeof v === 'string' && PATTERN.test(k || '') ? v.replace(/docs\\?\/knowledge\\?\//g, knowledgeRe(cfg)) : v;
  return reqs.map(r => r && typeof r === 'object' ? { ...r, when: fix(r.when), require: fix(r.require) } : r);
}
