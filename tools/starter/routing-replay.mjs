// Routing replay (plan engine-v2-only, Task 3): how today's runbook routing and the planned menu compare on real turns.
// Read-only. For each watched project (tools/starter/watch.local.json, or --project <path>) it reads the session
// transcripts (~/.claude/projects/<folder>/*.jsonl): each request the user typed, the runbooks that turn opened (a Read
// of docs/playbooks/<name>.md or skills/<name>/SKILL.md), and whether it was work (an edit or a write, or 15+ tool calls).
// It prints counts and runbook names only, never request text, so its output can be kept. --sample <kind> <n> prints n
// cases of one kind (differ, asked) WITH their text, to the terminal only, for judging by hand; never save it.
//
//   node tools/starter/routing-replay.mjs [--project <path> | --watch <watch.local.json>] [--json] [--sample differ|asked <n>]
//
// "Today": v2's route() (a forced route) else the closest-words hint. "Menu": the 3 runbooks closest by name, summary
// and trigger phrases (triggers rank, never force). "Asked": a work turn that opened no runbook, not a question and
// not a short reply: the planned end check would ask it once to open one or say why none fits.
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), STARTER = path.resolve(HERE, '..', '..');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const sampleKind = arg('--sample'), sampleN = Number(process.argv[process.argv.indexOf('--sample') + 2]) || 10;

// ---- child: one project (ANZUELO_ROOT set), prints one JSON line of counts, or the sample to stderr
if (process.env.ROUTING_REPLAY_CHILD) {
  const ROOT = process.env.ANZUELO_ROOT, ownEngine = fs.existsSync(path.join(ROOT, '.anzuelo', 'engine')) ? path.join(ROOT, '.anzuelo', 'engine') : ROOT;
  const projLib = await import(path.join(ownEngine, 'tools/hooks/v2/lib.mjs')), lib = await import(path.join(STARTER, 'tools/hooks/v2/lib.mjs'));
  const { closestRunbook, coreRunbook } = await import(path.join(STARTER, 'tools/hooks/near.mjs'));
  const books = projLib.runbooks(), names = new Set(books.map(b => b.name));
  const summaryOf = b => (/^summary:\s*(.+)$/m.exec(b.front || '') || [])[1] || '';
  const stem = s => (String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z]{4,}/g) || []).map(w => (w.length >= 5 ? w.replace(/s$/, '') : w).slice(0, 5));
  const STOP = new Set(['this', 'that', 'with', 'from', 'have', 'what', 'when', 'your', 'about', 'there', 'their', 'would', 'could', 'should', 'which', 'these', 'those', 'make', 'into', 'also', 'just', 'like', 'want', 'need', 'pleas', 'thank', 'other', 'every', 'some', 'them', 'then', 'than', 'will', 'were', 'been', 'does', 'doing', 'done', 'only']);
  const docs = books.map(b => ({ b, have: new Set(stem(`${b.name.replace(/-/g, ' ')} ${summaryOf(b)} ${(b.triggers || []).join(' ')}`).filter(w => !STOP.has(w))) }));
  const df = new Map(); for (const d of docs) for (const w of d.have) df.set(w, (df.get(w) || 0) + 1);
  const menu = p => { const want = new Set(stem(p).filter(w => !STOP.has(w)));
    return docs.map(d => ({ name: d.b.name, s: [...want].filter(w => d.have.has(w)).reduce((a, w) => a + Math.log(1 + docs.length / df.get(w)), 0) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.name); };

  // the turns: a prompt the user typed (or queued) starts one; the tool calls after it belong to it
  const folder = path.join(os.homedir(), '.claude', 'projects', ROOT.replace(/[^A-Za-z0-9]/g, '-'));
  const turns = [];
  let files = []; try { files = fs.readdirSync(folder).filter(f => f.endsWith('.jsonl')).map(f => path.join(folder, f)); } catch { }
  const human = x => x.type === 'user' && !x.isMeta && !x.isSidechain && typeof x.message?.content === 'string'
    && (x.promptSource ? /^(typed|queued)$/.test(x.promptSource) : !/^\s*</.test(x.message.content) && !/^This session is being continued/.test(x.message.content));
  // (read line by line: one session's transcript can pass the longest string node allows)
  const linesOf = function* (f) { const fd = fs.openSync(f, 'r'), buf = Buffer.alloc(1 << 20); let rest = Buffer.alloc(0), n;
    try { while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) { let chunk = Buffer.concat([rest, buf.subarray(0, n)]), i;
      while ((i = chunk.indexOf(10)) >= 0) { yield chunk.subarray(0, i).toString('utf8'); chunk = chunk.subarray(i + 1); } rest = Buffer.from(chunk); }
      if (rest.length) yield rest.toString('utf8'); } finally { fs.closeSync(fd); } };
  for (const f of files) {
    let cur = null;
    for (const line of linesOf(f)) {
      if (line.length > 5e6) continue; // (a huge line is a tool result or a pasted blob, never a request)
      let x; try { x = JSON.parse(line); } catch { continue; }
      if (human(x)) { cur = { prompt: x.message.content, opened: new Set(), tools: 0, edits: 0, file: f }; turns.push(cur); continue; }
      if (!cur || x.type !== 'assistant' || x.isSidechain || !Array.isArray(x.message?.content)) continue;
      for (const c of x.message.content) {
        if (c.type !== 'tool_use') continue;
        cur.tools++; if (/^(Edit|Write|NotebookEdit|MultiEdit)$/.test(c.name)) cur.edits++;
        const where = String(c.input?.file_path || c.input?.command || '');
        for (const m of where.matchAll(/docs\/playbooks\/([\w-]+)\.md|skills\/([\w-]+)\/SKILL\.md/g)) { const n = m[1] || m[2]; if (names.has(n)) cur.opened.add(n); }
      }
    }
  }
  const startMod = await import(path.join(STARTER, 'tools/hooks/v2/start.mjs')), { upsetIn } = startMod;
  // (the engine's own menu when it has one (Task 3, step b), so the replay measures the shipped ranking; else the copy above)
  const shipped = typeof startMod.menuFor === 'function' && !process.env.ROUTING_REPLAY_OWN_MENU ? p => startMod.menuFor(p, books).map(x => path.basename(x.file, '.md')) : null;
  const c = { turns: turns.length, work: 0, openedAny: 0, todayForced: 0, todayHint: 0, todayOpened: 0, menuOpened: 0, forcedNotOpened: 0, forcedNotInMenu: 0, asked: 0, askedAfterFilters: 0, questions: 0, short: 0 };
  // (forced: its own front matter says "force: true", or the starter's copy does, which the project gets on upgrade)
  const FORCE = /^force:\s*true\s*$/m, forcedIn = r => FORCE.test(r.front || '') || (() => { try { return FORCE.test(fs.readFileSync(path.join(STARTER, 'docs/playbooks', `${r.name}.md`), 'utf8')); } catch { return false; } })();
  const samples = { differ: [], asked: [], filtered: [], forcedOut: [] }; // (forcedOut: forced routes not on the menu, Task 3 step c)
  // (the planned end check's filters: a resume or "continue" message, a question in any form, an upset message (its own
  // skill handles it), and a turn that follows one in the same session which already opened a runbook (the same job))
  const RESUME = /^\s*(resumed|restarted|you are resuming|continue|keep going|go on|carry on)\b|continue where you left off/i;
  const ASKS = /\?\s*$|^\s*(how|what|why|whats|what's|is|are|was|were|did|does|do|where|when|which|who)\b(?!\s+(?:you|we)\s+(?:please\s+)?(?:make|add|build|fix|create|write|do|change|set))/i;
  const FOLLOW = /^\s*(yes|yeah|yep|no|nope|ok|okay|also|and|but|same|do the same|now)\b/i;
  let session = null, sessionOpened = false;
  for (const t of turns) {
    if (t.file !== session) { session = t.file; sessionOpened = false; }
    const p = t.prompt, opened = [...t.opened].filter(n => n !== '_fallback');
    // (today: every trigger forced, as before Task 3 step c; the menu: a trigger match without "force: true" leads it, as start.mjs does)
    let forced = null, lead = null; try { const r = lib.route(p, books); forced = r?.name || null; lead = r?.trigger && !forcedIn(r) ? r.name : null; } catch { }
    let near = null; if (!forced) try { const fl = closestRunbook(p, books.map(b => ({ name: b.name, file: b.file, triggers: b.triggers, fm: { summary: summaryOf(b) } })), coreRunbook)?.file; near = fl ? path.basename(fl, '.md') : null; } catch { }
    const m0 = shipped ? shipped(p) : menu(p), m = !shipped ? m0 : forced && !lead ? [forced] : lead ? [lead, ...m0.filter(n => n !== lead)].slice(0, 3) : m0, today = forced || near, work = t.edits > 0 || t.tools >= 15;
    const question = /\?\s*$/.test(p.trim()), short = p.trim().split(/\s+/).length <= 3;
    if (forced) c.todayForced++; else if (near) c.todayHint++;
    if (question) c.questions++; if (short) c.short++;
    if (work) c.work++;
    if (opened.length) {
      c.openedAny++;
      const tRight = !!today && opened.includes(today), mRight = m.some(n => opened.includes(n));
      if (tRight) c.todayOpened++; if (mRight) c.menuOpened++;
      if (forced && !opened.includes(forced)) c.forcedNotOpened++;
      if (tRight !== mRight) samples.differ.push({ p, today: forced ? `forced ${forced}` : `hint ${near}`, menu: m, opened });
    }
    if (forced && !m.includes(forced)) { c.forcedNotInMenu++; samples.forcedOut.push({ p, forced, menu: m, opened }); }
    if (work && !opened.length && !question && !short) { c.asked++; samples.asked.push({ p, today: forced || near, menu: m, opened });
      if (!RESUME.test(p) && !ASKS.test(p.trim()) && !upsetIn(p) && !(sessionOpened && FOLLOW.test(p))) { c.askedAfterFilters++; samples.filtered.push({ p, today: forced || near, menu: m, opened }); } }
    if (opened.length) sessionOpened = true;
  }
  console.log(JSON.stringify(c));
  if (sampleKind && samples[sampleKind]) for (const s of samples[sampleKind].slice(0, sampleN)) console.error(JSON.stringify({ ...s, p: s.p.replace(/\s+/g, ' ').slice(0, 300) }));
  process.exit(0);
}

// ---- parent: every watched project, one child each (each project's own engine lists its runbooks)
const watch = arg('--watch') || path.join(STARTER, 'tools/starter/watch.local.json'); // (--watch: the list from another checkout; git ignores it)
const projects = arg('--project') ? [arg('--project')] : (() => { try { return JSON.parse(fs.readFileSync(watch, 'utf8')).projects.map(p => p.path); } catch { return []; } })();
if (!projects.length) { console.error('no projects: pass --project <path>, or list them in tools/starter/watch.local.json'); process.exit(1); }
const total = {}, rows = [];
projects.forEach((p, i) => {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], { env: { ...process.env, ROUTING_REPLAY_CHILD: '1', ANZUELO_ROOT: p }, encoding: 'utf8', timeout: 300000, stdio: ['ignore', 'pipe', sampleKind ? 'inherit' : 'pipe'] });
  let c = null; try { c = JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { }
  rows.push({ project: i + 1, ...(c || { error: true }) });
  if (c) for (const [k, v] of Object.entries(c)) total[k] = (total[k] || 0) + v;
});
const pct = (a, b) => b ? `${Math.round(100 * a / b)}%` : 'n/a';
if (process.argv.includes('--json')) console.log(JSON.stringify({ rows, total }));
else {
  for (const r of rows) console.log(`project ${r.project}: ${JSON.stringify(r).replace(/^\{"project":\d+,?/, '{')}`);
  console.log(`\nall: ${total.turns} turns, ${total.openedAny} opened a runbook, ${total.work} were work.`);
  console.log(`opened-share: today ${pct(total.todayOpened, total.openedAny)} (${total.todayOpened}), menu ${pct(total.menuOpened, total.openedAny)} (${total.menuOpened}) of turns that opened one`);
  console.log(`forced: ${total.todayForced}; not what the turn opened: ${total.forcedNotOpened}; not in the menu: ${total.forcedNotInMenu}`);
  console.log(`asked "open one or say why none": ${total.asked} of ${total.work} work turns (${pct(total.asked, total.work)}); after the filters (resume, questions, upset, follow-ups in a session that opened one): ${total.askedAfterFilters} (${pct(total.askedAfterFilters, total.work)})`);
}
