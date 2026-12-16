// The engine upgrade's helpers: the closing report, the changelog since the last upgrade, breaking notes, the review
// block, the bench reading, the probe that the engine runs in a project, the engine-change line, what fits but is
// missing, and the test-file globs (moved whole from hooks-main.mjs: engine-v2-only 1b, S2).
// It imports neither hooks-main.mjs nor hooks.mjs.
import './hidewin.mjs'; // child processes start hidden (no console windows)
import { FIT_FILE, findLibrary } from './fit.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolver } from './paths.mjs';
import { setupInterview, packsFor } from './setupinfo.mjs';
import { CONFIG, today, read, readJSON, abs, exists, esc, config } from './settings.mjs';

// ---------- upgrade review: an upgrade offers what is new and fits, and nothing goes in unweighed ----------
// What fits but is missing after an upgrade: packs the setup answers call for, and library skills for those packs that
// were never enabled or declined. Lesson: upgrades refreshed the engine but never offered what had been added since.
export function fitGaps(cfg = config()) {
  const f = setupInterview(), packs = readJSON(CONFIG(), {}).packs || [], gaps = [];
  for (const p of packsFor(f).filter(p => !packs.includes(p))) gaps.push(`pack: ${p}`);
  const lib = findLibrary(), decided = read(abs('docs/DECISIONS.md')) + read(abs(FIT_FILE)); // the fit checklist decides skills too
  if (lib) for (const e of readJSON(path.join(lib.dir, 'catalog.json'), { skills: [] }).skills)
    if ((e.for === 'any' || packs.includes(e.for)) && !exists(`${cfg.skillsDir}/${e.name}/SKILL.md`) && !new RegExp(`\\b${esc(e.name)}\\b`).test(decided)) gaps.push(`skill: ${e.name}`);
  return gaps;
}
// Several "bench" outputs ("prompt 333 ms, pretool 70 ms, stop 415 ms"): each hook's fastest time, what the hook itself
// costs (a busy machine only ever adds to it). It reads the text, so an older engine's bench output works too.
// Lesson (a field report): an upgrade timed once right after its audit, and every upgrade read 87 to 131 ms slower at Stop
export function fastestBench(outputs) {
  const out = {};
  for (const t of outputs) for (const m of String(t || '').matchAll(/\b(prompt|pretool|stop) (\d+) ms/g)) out[m[1]] = Math.min(out[m[1]] ?? Infinity, +m[2]);
  return out;
}
export const engineLogFile = dir => { const e = path.join(dir, '.anzuelo', 'engine'); return fs.existsSync(e) ? resolver({ ENGINE: e, PROJECT: dir, LOCAL: path.join(dir, '.anzuelo', 'local') }).whereWrite('docs/DECISIONS.md') : path.join(dir, 'docs', 'DECISIONS.md'); }; // (the record's place, .anzuelo/local in a project)
export function noteEngineChange(dir, text) {
  const f = engineLogFile(dir);
  // (the same line on the same day is written once. Lesson (a field report): three refused upgrades wrote three
  // identical rolled-back lines)
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '# Decisions\n', line = `- ${today()}: engine ${text}`; if (t.split(/\r?\n/).includes(line)) return; fs.writeFileSync(f, `${t}${t.endsWith('\n') ? '' : '\n'}${line}\n`); } catch { }
}
// The engine runs in a project: its own prompt and Stop hooks, on a sample request, with the engine its config picks.
// Returns the errors seen (none when it runs). The probe's session leaves no state behind. Lesson (two projects): an
// upgrade reported success and a full self-test passed while the default engine could not load there.
export const probeEngine = dir => {
  const sid = `upgradeprobe${process.pid}`, env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(STARTER|ANZUELO)_ENGINE$|^ANZUELO_ROOT$/.test(k)) delete env[k];
  const errs = [];
  for (const cmd of ['prompt', 'stop']) {
    const r = spawnSync(process.execPath, [path.join(dir, 'tools/hooks/hooks.mjs'), cmd], { cwd: dir, encoding: 'utf8', timeout: 60_000, env,
      input: JSON.stringify({ session_id: sid, prompt: 'what does this project do?', stop_hook_active: true }) });
    const bad = /\[hooks (v2 )?\w+\] error[^\n]*|CRASHED[^"\n]*/.exec(`${r.stderr || ''}\n${r.stdout || ''}`);
    if (r.error || bad) errs.push(`${cmd}: ${(r.error?.message || bad[0]).slice(0, 200)}`);
  }
  // (and the wiring: git's hooks path and the agents' hook commands point at files that exist)
  const w = spawnSync(process.execPath, [path.join(dir, 'tools/hooks/wire.mjs'), '--check'], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
  if (w.status === 1) errs.push(...(w.stdout || '').split(/\r?\n/).filter(l => l.startsWith('broken')).map(l => `wiring: ${l.replace(/^broken\s+/, '')}`));
  try { for (const f of fs.readdirSync(path.join(dir, 'tools/hooks/state'))) if (f.includes(sid)) fs.rmSync(path.join(dir, 'tools/hooks/state', f), { recursive: true, force: true }); } catch { }
  return errs;
};
// Test files anywhere: a change to one asks for the app's test gate even when no code folder changed. Lesson, trial
// round 14: a node:test file under tools/ made vitest fail, so npm test and npm publish broke, and nothing asked for a run.
export const TEST_GLOBS = ['**/*.test.*', '**/*.spec.*', '**/test/**', '**/tests/**', '**/__tests__/**', '**/*_test.*', '**/test_*.*', 'vitest.config.*', 'jest.config.*', 'pytest.ini', 'conftest.py'];
// The decisions file with an upgrade's review block added. A review with nothing to decide (only the self-tests line,
// passed) replaces the last review in place when that one was also only the self-tests line; anything else is added.
// Lesson: a project's DECISIONS.md, which the user reads, held 9 review blocks in a row that each said only "self-tests
// passed".
// A project whose config still chose the old engine ("engine": "v1") is told once, at its upgrade, that the option is
// gone: projects no one can search for learn it this way (engine-v2-only 1e-1, 2026-12-16). Both upgrade paths use it.
export const ENGINE_RETIRED = 'engine-retired: the old engine option is gone; this project now runs the one engine (its engine v1 setting is ignored)'; // (no ": " inside: the review parser splits on it)
export const choseOldEngine = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).engine === 'v1'; } catch { return false; } };
export const SELF_ONLY_REVIEW = /\n## Upgrade review \(\d{4}-\d\d-\d\d\)[^\n]*\n<!--[^\n]*-->\n- self-tests: [^\n]*: passed [^\n]*\n?$/;
// (the replaced review's engine commits stay named in the new heading, the last 6, so the record of which engines were
// reviewed survives. Lesson (a field report): a second same-day upgrade rewrote the first one's heading, and its commit
// was left only in git history)
export function withReviewBlock(text, block, onlySelfTests) {
  const cur = String(text || '');
  if (!(onlySelfTests && SELF_ONLY_REVIEW.test(cur))) return cur + block;
  const old = cur.match(SELF_ONLY_REVIEW)[0].match(/## Upgrade review \((\d{4}-\d\d-\d\d)\)( to ([0-9a-f]{7,}))?(?: \(earlier: ([^)\n]*)\))?/);
  const earlier = [...(old?.[3] ? [`${old[3]} ${old[1]}`] : []), ...(old?.[4] ? old[4].split(', ') : [])].slice(0, 6);
  return cur.replace(SELF_ONLY_REVIEW, earlier.length ? block.replace(/^(\n## Upgrade review [^\n]*)/, `$1 (earlier: ${earlier.join(', ')})`) : block);
}
// The upgrade's closing report: what changed in the starter first, as plain lines marked as no decision, then the items
// to decide, next to the summary line that counts them. Lesson (a field report): changelog entries, bulleted like the
// items and printed after them, read as more items under "1 item to decide".
export function upgradeReport({ open = [], news = [], last = '', today = '', revTo = '', stLine = '' }) {
  const out = [];
  if (news.length) out.push(`\nWhat changed in the starter since ${last || 'this project was made'} (tools/starter/STARTER-CHANGELOG.md; for reading, nothing to decide):\n` +
    news.map(e => `  changelog: ${e.split('\n')[0].replace(/^-\s+/, '')}`).join('\n'));
  out.push(open.length ? `\nUPGRADE REVIEW: ${open.length} item(s) to decide with the user, in docs/DECISIONS.md "## Upgrade review (${today})${revTo}":\n` + open.map(i => `  - ${i}`).join('\n')
    : `\nUPGRADE REVIEW: nothing to decide (the self-tests ran here and passed: ${stLine.replace(/^selfcheck:\s*/, '')}).`);
  return out.join('\n');
}
// What the starter's changelog (newText) says that its copy at the project's last upgrade (oldText) did not say yet:
// the entries that are new or grew, and each "**Breaking for project hooks:**" note in them that the old copy lacked.
// With no old copy (the starter has no git history, or the project's engine matches no commit), the entries dated on
// or after `since` (the last upgrade review's date). Lesson: entries were picked by date alone, and an entry dated the
// day before the project's last review (a re-check written later) was skipped, with its breaking notes.
export function changelogSince(newText, oldText = null, since = '') {
  const entries = t => String(t || '').replace(/\r\n/g, '\n').split(/\n(?=- \d{4}-\d\d-\d\d\b)/).filter(e => /^- \d{4}-\d\d-\d\d/.test(e)).map(e => e.replace(/\s+$/, ''));
  const notes = es => es.flatMap(e => [...e.matchAll(/\*\*Breaking for project hooks:\*\*\s*([\s\S]*?)(?=\n\s*- |$)/g)].map(m => m[1].replace(/\s+/g, ' ').trim())).filter(Boolean);
  const flat = e => e.replace(/\s+/g, ' ');
  const oldEntries = oldText == null ? null : new Set(entries(oldText).map(flat));
  const fresh = entries(newText).filter(e => oldEntries ? !oldEntries.has(flat(e)) : e.slice(2, 12) >= since);
  const oldNotes = new Set(oldText == null ? [] : notes(entries(oldText)));
  return { entries: fresh, breaking: [...new Set(notes(fresh))].filter(n => !oldNotes.has(n)) };
}
// The upgrade review's "breaking:" items from those notes: review items only when the project has hooks of its own
// ("externalHooks"), and not one an earlier review listed already; without own hooks they are only shown. No ": "
// inside an item, since the review's parser ends the item at the first one.
export function breakingItems(notes, externalHooks, decided = '') {
  const its = [...new Set(notes)].map(b => `breaking: ${String(b).replace(/: /g, ', ').slice(0, 300)}`);
  if (![].concat(externalHooks || []).filter(Boolean).length) return { items: [], shown: its };
  return { items: its.filter(it => !decided.includes(`- ${it.slice(0, 60)}`)), shown: [] };
}
