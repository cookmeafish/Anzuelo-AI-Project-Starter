// REQ: worth-it, shared by both engines. An addition must make the project better: a new skill, pack or dependency comes with its gain and its cost, weighed. Lesson: "it fits" alone let additions in that made the project noisier or slower than before.
// x: { changed: [rel], runs: [{ cmd, error }], uses: [{ name, input }], toolsKnown, text: the answer and this turn's messages (in English) plus the turn notes }; cfg: { skillsDir }; io: { list(rel): names, read(rel): text, born(rel): made this turn, rel(path): project-relative, notesFile }. Returns [{ tag: 'worth-it', msg }].
import { WORTH_IT } from './labels.mjs';

const INSTALL = /^(?:sudo\s+)?(?:(?:node\s+)?\S*?packs\.mjs\s+install\b|(?:node\s+)?\S*?skills\.mjs\s+(?:enable|add)\b|npm\s+(?:i|install)\s+(?:-[DSE]\s+|--save(?:-dev)?\s+)?(?!-)[^\s;&|]|pnpm\s+add\s|yarn\s+add\s|pip3?\s+install\s+(?!-r\b|-e\b)[^\s;&|]|cargo\s+add\s|go\s+get\s|(?:flutter|dart)\s+pub\s+add\s|uv\s+add\s|poetry\s+add\s|bundle\s+add\s|gem\s+install\s|composer\s+require\s|dotnet\s+add\s+\S*\s*package\s)/, installs = cmd => String(cmd).replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""').split(/\s*(?:&&|\|\||[;|\n]|\$\(|[()`])\s*/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => INSTALL.test(s)).map(s => s.slice(0, 60)); export { installs }; // (the installs a command runs: each step, split at ; && || | and subshells with quoted text left out, that starts with one. Text audit Task 3, 2026-12-09: an install word in a commit message made a whole command line, up to 258 characters, an "addition")
export function worthGaps(x, cfg, io) {
  const newSkills = io.list(cfg.skillsDir).filter(n => { const f = `${cfg.skillsDir}/${n}/SKILL.md`; return x.changed.includes(f) && io.born(f) && !/^generated:\s*true/m.test(io.read(f)); });
  const elsewhere = c => /\bmktemp\b/.test(c) || [...String(c).matchAll(/(?:^|[;&|(]\s*)cd\s+("[^"]+"|'[^']+'|[^\s;&|)]+)/g)].some(m => { const d = m[1].replace(/^["']|["']$/g, ''); return /^\$|^~/.test(d) || /^\.\.(\/|$)/.test(io.rel(d)) || /^([A-Za-z]:|\/)/.test(io.rel(d)); }), added = x.runs.filter(r => !r.error && !elsewhere(r.cmd)).flatMap(r => installs(r.cmd)).filter((c, i, a) => a.indexOf(c) === i); // (one line per install, the install itself, not the whole command; a command in a scratch folder (mktemp, a cd to a variable or outside the project) adds nothing to the project. Oversight, 2026-11-26: a test installing a pack in a temp folder was held three times)
  // a dependency typed straight into a manifest counts too (Lesson: editing Cargo.toml or pubspec.yaml skipped the weighing)
  const DEP_LINE = { 'package.json': /^\s*"[@\w./-]+"\s*:\s*"[\^~>=<]?\d/, 'requirements.txt': /^\s*[A-Za-z][\w.-]*\s*([=<>~!]=?|$)/, 'Cargo.toml': /^\s*[\w-]+\s*=\s*("[\^~>=]?\d|\{)/,
    'pubspec.yaml': /^\s+[\w-]+:\s*["']?[\^~>=]?\d/, 'pyproject.toml': /^\s*"[A-Za-z][\w.-]*\s*([=<>~!]=|>|<)/, 'go.mod': /^\s*(require\s+)?[\w.-]+\/[\w./-]+\s+v\d/, 'Gemfile': /^\s*gem\s+["']/ };
  if (x.toolsKnown) for (const u of x.uses.filter(u => /^(Write|Edit|MultiEdit)$/.test(u.name))) {
    const f = io.rel(u.input.file_path || ''), rx = DEP_LINE[f.split('/').pop()];
    if (!rx) continue;
    const newText = [u.input.content, u.input.new_string, ...(u.input.edits || []).map(e => e.new_string)].filter(Boolean).join('\n');
    const oldText = [u.input.old_string, ...(u.input.edits || []).map(e => e.old_string)].filter(Boolean).join('\n');
    const deps = f.split('/').pop() !== 'package.json' ? null : (() => { try { const j = JSON.parse(io.read(f) || '{}'); return new Set(['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap(k => Object.keys(j[k] || {}))); } catch { return null; } })(); // (package.json: only a dependency the old text did not name, never a version, script or metadata line. Lesson: an adopted app's hold, 2026-11-15)
    const fresh = newText.split(/\r?\n/).filter(l => rx.test(l) && !oldText.includes(l.trim()) && (!deps || (k => deps.has(k) && !oldText.includes(`"${k}"`))(/"([^"]+)"/.exec(l)[1])));
    // an edit adds what its new text has beyond its old; a whole-file write counts only for a manifest made this turn
    if (fresh.length && (u.input.content == null || io.born(f))) added.push(`${f}: ${fresh[0].trim().slice(0, 40)}`);
  }
  // the weighing may sit in any message of this turn (Lesson: every re-block demanded it again). A plain sentence with the gain and the cost counts as much as the "Worth it: <gain> / <cost>" marker. Lesson: setup answers carried stiff "Worth it: ... / cost: ..." lines in place of a sentence that said the same.
  if ((newSkills.length || added.length) && !WORTH_IT.test(x.text))
    return [{ tag: 'worth-it', msg: `You added ${[...newSkills.map(n => `the ${n} skill`), ...added].slice(0, 4).join(', ')}. Say why it makes this project better and what it costs ` +
      `(noise, upkeep, speed, conflicts, risk, and whether its license lets a project that uses it be sold): "Worth it: <gain> / <cost>" in ${io.notesFile}, or a plain sentence in the answer. If the cost is bigger, undo it and say why (hard rule 16).` }];
  return [];
}
