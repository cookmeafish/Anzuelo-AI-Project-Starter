// Engine v2 start hook (UserPromptSubmit): the reminder. At most 10 plain lines: the runbook that fits and its
// "Done when" list, which the end hook checks. Nothing about the engine itself.
import fs from 'node:fs';
import path from 'node:path';
import { tail, route, skillBooks, saveTurn, loadTurn, isSpanish, ROOT, at, quoteCheckOn, projectConfig, checkOff, snapshotLater, notesMark, runbooks, routeEnglish, engineChecks, doneWhen, ALWAYS, SMALL_SKIP, scopeLine } from './lib.mjs';
import { ES_EN, isTaskRequest, userWords, AUTONOMY_WORDS, ownEnds, EXAMPLE_CLASS, multiPart } from '../near.mjs';
import { isPraise, withoutIgnored } from '../praise.mjs';
import { NUMBERS_ASK } from '../trace.mjs';
import { openPlansOf } from '../planreq.mjs';
import { expandMenuOf, menuLines } from '../menu.mjs';
import { recallLine } from '../history.mjs';

// REQ: check-preview. What the end check will also ask for if the work changes files, beyond the runbook's own list: the
// engine checks that name this runbook or skill and apply once files change, and the project's own always.md items that
// apply when a file changes. One line, last, so the line cap drops it first; each named by the check's own tag or item
// text, never a list of its own. A hint only. (Oversight, 2026-11-10: "the start hook lists what must be done if X
// happens". Lesson (the old suite under v2): the agent first heard of these checks when the end check held the turn)
export function alsoChecked(names = [], { unrouted = false } = {}) {
  const files = c => JSON.stringify(c || {}).includes('"filesChanged"');
  // (no runbook routed: the end check's leave-a-runbook ask, said ahead, and that a runbook the project's own hooks name
  // counts as one followed when they route. Lesson (the old suite under v2): the old preview named runbook-exists)
  const ext = [].concat(projectConfig().externalHooks || []).length > 0;
  const rbx = unrouted && !checkOff('runbook-exists') ? [`runbook-exists: met once it follows a runbook${ext ? ", such as one the project's own hooks name" : ''}, leaves one, or says why none fits`] : [];
  const mine = engineChecks().filter(r => files(r.when) && [r.when?.playbookUsed, r.when?.playbookRouted, r.when?.skillUsed].some(n => n && names.includes(n))).map(r => r.tag.replace(/-/g, ' '));
  let own = []; try { own = doneWhen(fs.readFileSync(at(ALWAYS), 'utf8')).filter(it => it.kind && (it.whens || []).some(w => w.kind === 'file')).map(it => it.text); } catch { }
  // (plan-required applies to any task: named as the old engine named it, with the project's own new-file limit)
  const plan = checkOff('plan-required') ? [] : [`plan required (a plan in docs/plans/ first) if it adds ${Number(projectConfig().planNewFiles) || 5}+ new files`];
  // (an item is cut at about 60 characters only when the line would run long; a short line is left whole. Lesson (the
  // old suite under v2): one item was cut mid-sentence with room to spare)
  const cut = s => s.length <= 60 ? s : s.slice(0, s.lastIndexOf(' ', 57)) + '...';
  const whole = [...new Set([...rbx, ...mine, ...own, ...plan])], fits = whole.slice(0, 4).join('; ').length <= 300;
  const all = fits ? whole : [...new Set(whole.map(cut))];
  return all.length ? `Also checked at the end if files change: ${all.slice(0, 4).join('; ')}${all.length > 4 ? `; +${all.length - 4} more` : ''}.` : '';
}
// (REQ: small-change, said before the work so a small fix never starts a feature's ceremony: when the "Also checked"
// line names a step a small fix skips, a line of its own follows, while the reminder has room. Lesson (the old suite
// under v2): the old engine said it; v2 skipped the steps unannounced)
export function smallLine(also) {
  const names = [...String(also || '').matchAll(/(?:^|: |; )([a-z][a-z -]+?)(?=:|;|\.$| if | \()/g)].map(m => m[1].trim().replace(/ /g, '-'));
  if (!names.some(t => SMALL_SKIP.test(t))) return '';
  const pc = projectConfig();
  return `Small fix: if the change stays within ${pc.smallFiles ?? 3} files and ${pc.smallLines ?? 40} edited lines, the record steps are skipped; tests still apply.`;
}
import { toOtherSession, RELAY_START, HANDBACK, relayedBody, relayRouteText, relayRequestText } from '../relay.mjs';
// (the host's notice that a peer went idle or held a message: no request of anyone's)
const NOTICE = /^\s*\[Cross-session (idle|delivery) notice\]/;
import { asksOnly } from './late.mjs';
import { PAUSE_ASK, PAUSE_HINT } from '../pause.mjs';
import { capsUpset, unquoted } from '../caps.mjs';
import { BASE_REQUIREMENTS } from '../base-checks.mjs';
import { frictionHint } from './friction.mjs';
import { esLabelList } from '../labels.mjs';
import { fitDueByRequest } from '../fit.mjs';
import { resting } from '../tally.mjs';
import * as WORKLOG from './worklog.mjs'; const LOG = () => WORKLOG;

// REQ: question-answered (as it arrives). A message that only asks is answered first, in plain words; one typed while a
// turn runs is answered in the very next message and starts no work of its own. Lesson (a study of 117 real questions):
// runbook hints on "why"/"is it" questions sent agents into fix work, and questions typed mid-turn went unanswered.
const Q_NOW = 'QUESTION (typed while you work): answer it in your very next message, plainly and first, then carry on. Never defer it ("I\'ll answer once ..."), and start no other work for it unless it asks for work.';
const Q_FIRST = 'QUESTION: answer it directly, first, in plain words. A runbook or skill named below is where the answer may be, not steps to run, unless the user asks for the work.';

export const MAX_LINES = 10;
// (an upset message: capitals with a sign of trouble (caps.mjs, shared with the old engine), or the usual frustration
// words. Lesson (routing sample): complaints used no trigger phrase, so they reached no runbook. Lesson (two projects'
// trigger logs): capitals alone are emphasis, "GO ALL OUT" is eager; "it NEEDS TO BE CLEAR" with "still" is upset)
export const upset = p => { const s = String(p); return capsUpset(s)
  // (a complaint about what was done: "you made a new note without linking it". Lesson (trial v38): it got no notice)
  || /\byou (made|wrote|added|created|built|saved|left|put|did)\b[^.?!]{0,80}\bwithout\b/i.test(s)
  // (a repeated miss: "you keep making X", "why does it keep ...", "wrong again!!". Lesson (trial v41): a complaint with
  // "!!" got only the generic reminder)
  || /(?<!\b(?:can|could|would|will|should|to|please|and|if|let|make) )\b(you|u) keep(s)? (on )?\w+ing\b|\bwhy (do|does|did) (you|it) keep\b|\bagain\s*!!/i.test(s)
  // ("it keeps ...ing" only when the message is no plain request to fix something: there "it" is the thing to fix.
  // Lesson (the old suite under v2): "please fix the garden shed door, it keeps coming loose" was read as upset)
  || (/(?<!\b(?:can|could|would|will|should|to|please|and|if|let|make) )\bit keeps? (on )?\w+ing\b/i.test(s) && !/^\s*(?:please\s+)?(?:fix|repair|mend|adjust|tighten|can you|could you|would you)\b/i.test(s))
  // (what was let through, and "that should never happen again". Lesson (trial v42): "you let any user delete ...! that
  // should never happen again" got no notice and no runbook)
  || /\byou (let|allowed) (any|anyone|anybody|everyone|everybody|every|all|the|a|other|staff|users?)\b[^.?!]{0,80}!|\b(that|this|it) (should|must|can) never happen again\b/i.test(s)
  || /\b(wtf|ugh|again\?!|why (did|would) you|you (forgot|missed|ignored|broke)|i (already )?told you|not what i asked|frustrat\w*|annoy\w*|(you|u|you're|ur|youre) (are )?not (following|listening)|i don'?t think you (understand|get it)|(is )?still (broken|wrong)|do you (ever|even) (think|read|check|look|listen|test|consider|care))\b/i.test(s)
  // (the Spanish forms. Lesson (trial v37): "otra vez pusiste texto en inglés" got no upset notice under v2)
  || /(?<!\p{L})(otra vez|de nuevo) (pusiste|hiciste|olvidaste|dejaste|metiste|usaste|escribiste|rompiste)|(?<!\p{L})(te (lo )?dije|(se te )?olvid(aste|ó)|por qu[eé] (lo )?hiciste|no me (escuchas|haces caso)|sigue (roto|mal|fallando))(?!\p{L})/iu.test(s); };
const has = f => fs.existsSync(at(f));
// (a word only mentioned ("the word ugh", a word in quotes) or on the user's ignore list, config "ignoreWords": {"upset":
// [...]}, is no complaint. Lesson (end-to-end run): a request to whitelist a word was itself read as upset)
const ignored = () => { try { return [].concat(JSON.parse(fs.readFileSync(at('tools/hooks/config.json'), 'utf8')).ignoreWords?.upset || []).map(String).filter(Boolean); } catch { return []; } };
export const upsetIn = p => {
  // (a long message: only its start and end are the user's words, the rest is pasted material, as the old engine.
  // Lesson (the old suite under v2): complaint words in the middle of a pasted log read as an upset user)
  const own = ownEnds(p).replace(/(["'`“‘])[^"'`”’\n]{1,40}["'`”’]/g, ' ').replace(/\b(?:the |that |this )?words?\s+\S+/gi, ' ');
  // (whitelisted words come out with letter bounds that know accents (praise.mjs), and capitals count with them in, as
  // the old engine: the user, "if the whitelisted word comes up and the user does all caps then it should trigger
  // regardless". Oversight review, 2026-12-13: ASCII \b never took out an accented word, and the capitals lost theirs)
  return capsUpset(own) || upset(withoutIgnored(own, 'upset', { ignoreWords: { upset: ignored() } }));
};
// The project's own standing rules (AGENTS.md, "The user's standing preferences") that share a word with the request,
// at most two. Lesson (trials v30, v37): agents built against a rule the project already had for the area they touched
// (who may delete, who manages accounts); the rule was in the rules file, not in front of them at that moment.
const STOP = new Set(['about', 'after', 'again', 'their', 'there', 'these', 'thing', 'which', 'would', 'could', 'should', 'please', 'every', 'other', 'where', 'while', 'project', 'always', 'never', 'until', 'because', 'stays', 'without']);
export function rulesFor(prompt) {
  let text = ''; try { text = fs.readFileSync(at('AGENTS.md'), 'utf8'); } catch { return []; }
  const sec = /^##\s+The user's standing preferences\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/im.exec(text)?.[1] || '';
  const stem = w => w.toLowerCase().slice(0, 5);
  // (a short request only: a long one shares words with most rules. Lesson (replay): on long requests and relayed
  // messages a rule line showed on nearly every turn)
  if (String(prompt).length > 300 || relayedRx.test(String(prompt))) return [];
  const words = new Set((String(prompt).match(/\p{L}{5,}/gu) || []).map(w => w.toLowerCase()).filter(w => !STOP.has(w)).map(stem));
  if (!words.size) return [];
  const rules = sec.split(/\r?\n/).filter(l => /^\s*-\s+\S/.test(l) && !/^\s*-\s+\(none/i.test(l));
  const stemsOf = l => new Set((l.match(/\p{L}{5,}/gu) || []).filter(w => !STOP.has(w.toLowerCase())).map(stem));
  // (a word counts only when it is this rule's own, in no other rule: the project's main nouns are in many)
  const seen = new Map(); for (const l of rules) for (const s of stemsOf(l)) seen.set(s, (seen.get(s) || 0) + 1);
  return rules
    // (two words in common, not one: one common word, like the project's main noun, matched 16 of 38 real requests)
    .filter(l => [...stemsOf(l)].filter(s => words.has(s) && seen.get(s) === 1).length >= 2)
    .slice(0, 2).map(l => l.replace(/^\s*-\s+/, '').trim()).map(l => l.length > 200 ? l.slice(0, l.lastIndexOf(' ', 197)) + '...' : l);
}
// (a message relayed from another session, a helper or a task notice is not the user's: it is never upset and sets no
// rule. Lesson (a peer session, live): a status report quoting a capital "NEVER" got "This sounds upset")
const relayedRx = /^\s*Another Claude session sent a message|<(cross-session-message|agent-message|task-notification)\b/;
// (a check is held on what the turn does when every way it can apply needs an action: a file changed, its content, a
// command run or failed. One that can apply on the request's or answer's words alone is only likely to fit. Oversight
// (2026-11-10), per the 2026-11-07 decision: "Must" only for checks an action sets off)
const ACTION = new Set(['filesChanged', 'changedContentMatches', 'toolRan', 'ranFailing', 'toolCount']);
const acted = w => !!w && typeof w === 'object' && (Object.keys(w).some(k => ACTION.has(k)) || (Array.isArray(w.anyOf) && w.anyOf.length > 0 && w.anyOf.every(acted)) || (Array.isArray(w.allOf) && w.allOf.some(acted)));
// The skills and runbooks a check makes mandatory on what the request says (a requirement with "forces" and a "hint"
// pattern, built-in or the project's own, minus the ones switched off), each once, with the words that set it off.
function forcedBy(p) {
  let j = {}; try { j = JSON.parse(fs.readFileSync(at('tools/hooks/requirements.json'), 'utf8')); } catch { }
  const file = Array.isArray(j.requirements) ? j.requirements : [], off = new Set([...file.map(r => r && r.tag), ...(j.disabled || []).map(d => d && d.tag)]);
  const out = new Map(), text = unquoted(p), cfg = projectConfig();
  for (const q of [...BASE_REQUIREMENTS.filter(b => !off.has(b.tag)), ...file]) {
    if (!q || q.enabled === false || !q.forces || !q.hint || out.has(q.forces) || checkOff(q.tag)) continue;
    let hit = null; try { hit = new RegExp(q.hint, 'i').exec(text); } catch { }
    if (!hit) continue;
    const f = has(`${cfg.skillsDir || 'skills'}/${q.forces}/SKILL.md`) ? `${cfg.skillsDir || 'skills'}/${q.forces}/SKILL.md` : `docs/playbooks/${q.forces}.md`;
    if (has(f)) out.set(q.forces, { name: q.forces, file: f, word: hit[0].trim(), acted: acted(q.when) });
  }
  return [...out.values()];
}
// The menu (plan engine-v2-only, Task 3): the 3 runbooks closest to the request by name, summary and trigger phrases
// (which rank, never force), each shared word weighted by how few runbooks have it. The agent picks one, or none.
const MSTOP = new Set('this that with from have what when your about there their would could should which these those make into also just like want need pleas thank other every some them then than will were been does doing done only'.split(' '));
const mstem = s => (String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z]{4,}/g) || []).map(w => ES_EN[w] || w).map(w => (w.length >= 5 ? w.replace(/s$/, '') : w).slice(0, 5)).filter(w => !MSTOP.has(w)); // (Spanish words in English, and 2 shared words at least, as the guess was)
export const menuFor = (prompt, books = runbooks()) => { const docs = books.filter(b => !b.name.startsWith('_')).map(b => ({ b, have: new Set(mstem(`${b.name.replace(/-/g, ' ')} ${(/^summary:\s*(.+)$/m.exec(b.front || '') || [])[1] || ''} ${(b.triggers || []).join(' ')}`)) })), df = new Map();
  for (const d of docs) for (const w of d.have) df.set(w, (df.get(w) || 0) + 1); const want = [...new Set(mstem(prompt))];
  return docs.map(d => ({ file: d.b.file, name: d.b.name, n: want.filter(w => d.have.has(w)).length, s: want.filter(w => d.have.has(w)).reduce((a, w) => a + Math.log(1 + docs.length / df.get(w)), 0) })).filter(x => x.n >= 2).sort((a, b) => b.s - a.s).slice(0, 3); };
// The skill a request names by its own trigger phrase, the reminder's and the setup check's (setup.mjs). Not on a
// one-word trigger, unless it is the request's first word as the skill's name or a label ("note: ..."); only in the first
// sentence; on the user's own words only. Lessons (replays): one-word and later-sentence matches were noise ("compare",
// "find out"); a relayed status named the parallel-agents skill; "investiga ..." opens with "research".
export function skillRoute(prompt) {
  const sk = route(String(userWords(prompt)).trim().split(/(?<=[.?!])\s+|\n/)[0] || '', skillBooks());
  if (!sk) return null;
  const first = (String(prompt).trim().toLowerCase().match(/^[^\s]+/) || [''])[0], firstWord = first.replace(/[^\p{L}\p{N}-]+$/u, '');
  const opens = (t, name) => !!t && ((/:$/.test(t) && first === t) || ([firstWord, routeEnglish(firstWord)].includes(name) && [name, firstWord].includes(t)));
  return /\s/.test(sk.matched || '') || opens(String(sk.trigger || sk.matched || ''), sk.name) ? sk : null;
}
export function reminder(prompt, { midTurn = false, scheduled = false } = {}) {
  const raw = String(prompt || '');
  // (REQ: pause-stops: a request to pause, stop or restart wraps up now, whatever else the message says)
  if (!relayedRx.test(raw) && PAUSE_ASK.test(raw)) return { book: null, text: [PAUSE_HINT, upsetIn(raw) && has('skills/learn-from-upset/SKILL.md') ? 'This sounds upset: open skills/learn-from-upset/SKILL.md and follow it.' : ''].filter(Boolean).join('\n') };
  const asking = !relayedRx.test(raw) && asksOnly(raw.replace(/<pasted_content\b[\s\S]*?(<\/pasted_content[^>]*>|\/>)/gi, ' '), projectConfig().changeWords);
  if (asking && midTurn) return { book: null, text: [Q_NOW, upsetIn(raw) && has('skills/learn-from-upset/SKILL.md') ? 'This sounds upset: open skills/learn-from-upset/SKILL.md and follow it.' : ''].filter(Boolean).join('\n') };
  const r = remind(prompt, scheduled), cont = /^\s*This session is being continued from a previous conversation/.test(raw) ? 'File changes: Edit/Write only; never sed, heredoc or shell redirection on source files.' : ''; // (a compacted session lost the session-start note: the file-edit rule comes back once with the summary. Oversight's replay, 2026-11-15: three refused shell edits in three minutes right after a compaction)
  return asking || cont ? { ...r, text: [cont, asking ? Q_FIRST : '', r.text].filter(Boolean).join('\n') } : r;
}
function remind(prompt, scheduled = false) {
  const raw = String(prompt || '');
  // REQ: relay-preview. A message relayed from another session or agent routes on the sentences that ask for work (what
  // it quotes, runs or reports as done left out: relay.mjs, shared with the old engine), never on its wrapper; a helper's
  // hand-back, a peer's idle or delivery notice and a message that only reports get no reminder. Lesson (the old suite
  // under v2): the wrapper's own words ("cross-session message") routed to the field-report runbook, and small talk
  // got the generic line.
  if (RELAY_START.test(raw) || NOTICE.test(raw)) {
    // (the host sends both wrappers, the sentence then the tag: each is peeled)
    const peel = s => { const b = relayedBody(s); return b && RELAY_START.test(b) ? peel(b) : b; };
    const body = HANDBACK.test(raw) ? '' : peel(raw);
    const ask = body ? relayRequestText(relayRouteText(body), projectConfig()) : '';
    if (!ask) return { book: null, text: '' };
    // (its "from now on" or "always" sets no rule of the user's, so it does not route to the rules runbook: the work does.
    // As the old engine. Lesson (the old suite under v2): "from now on always tune my zorbel weekly" went to project.md)
    prompt = ask.replace(/\b(from now on|going forward|from here on|de ahora en adelante|a partir de ahora)\b,?\s*/gi, ' ').replace(/^(\s*)(always|never|siempre|nunca)\s+/i, '$1').trim() || ask;
  }
  // (pasted text is not the user's words: it never routes and is never upset. Lesson (the old engine): words inside a
  // pasted text set off the complaint handling)
  prompt = String(prompt || '').replace(/<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content(?:\s[^>]*)?>|<pasted_content\b[^>]*\/>/gi, ' ');
  // (upset and a fitting runbook: both are named, so the fix still follows its runbook)
  const sore = !relayedRx.test(raw) && upsetIn(prompt) && has('skills/learn-from-upset/SKILL.md') ? 'This sounds upset: open skills/learn-from-upset/SKILL.md and follow it.' : '';
  // (routed on the user's own words: the hooks' own output pasted back, and messages relayed into it, never route. As the
  // old engine. Lesson (the old suite under v2): a pasted block's "make a plan" step routed to the plan runbook)
  // (a trigger phrase or pattern forces its runbook only with "force: true" in its front matter (a user's "always use X",
  // project-rule); else it leads the menu. The exact routes (a menu code, an engine upgrade, a runbook edit, the starter
  // named, a standing rule) still force. Plan engine-v2-only, Task 3 step c, oversight 2026-12-16: replayed, 1 force was
  // wrong and 4 needless against 2 that helped, which leading the menu keeps)
  const hit = route(userWords(prompt) || prompt, undefined, { noRule: scheduled }), forces = h => h && (!h.trigger || /^force:\s*true\s*$/m.test(h.front || '') || (h.name === 'project' && !scheduled && !relayedRx.test(raw) && /\b(from now on|going forward|from here on|make (it|this|that) a rule|new rule|always|never|remember to|de ahora en adelante|a partir de ahora|desde ahora|siempre|nunca)\b/i.test(String(userWords(prompt)).replace(/^\s*>.*$/gm, ' ').replace(/"[^"\n]*"|“[^”\n]*”/g, ' ')))); // (the rules runbook still forces on rule words, rule 3)
  const book = forces(hit) ? hit : hit ? route(userWords(prompt) || prompt, runbooks().map(b => ({ ...b, triggers: [], triggerRe: null })), { noRule: scheduled }) : null, lead = book ? null : hit; // (an unforced trigger set aside: a standing rule said in the same request still routes)
  const quoteOn = quoteCheckOn();
  // (a Spanish request: the whole answer in Spanish, labels too. Lesson (trial v37): a runbook item quoted an English
  // label, and it went into a Spanish answer twice, the second time in the reply to a complaint about English text)
  // (and the files the answer points them to. Lesson (trial v45): a Spanish answer sent the user to a spec and release
  // notes written in English)
  // (with the labels every answer may use, in Spanish; the end check names the rest when it holds a turn)
  const es = isSpanish(prompt) ? `LANGUAGE: the user writes in Spanish: write the whole answer in Spanish, including any label a runbook quotes in English, and any file you point them to. The checks accept these labels: ${esLabelList('')}.` : '';
  // (with no runbook routed, a skill whose own trigger phrase fits is named: skillRoute)
  const sk = book || lead ? null : skillRoute(prompt);
  const skill = sk && !(sore && sk.name === 'learn-from-upset') ? `Skill: open ${sk.file} and follow it.` : '';
  if (sore && !book) return { book: null, text: [sore + (quoteOn ? ' Write any lesson in general terms, not in the user\'s own words.' : ''), skill, es].filter(Boolean).join('\n') };
  // (no trigger fits: the agent picks the runbook, and the end check holds the turn to the one it opened. Lesson
  // (routing sample): plain requests used no trigger phrase; growing trigger lists forever is the old engine's path)
  // (a task with no trigger and no skill: the runbook sharing the most content words with it is named in the same line,
  // a hint only, as the old engine's closest runbook. Lesson (the old suite under v2): different wording for a known job
  // got only the generic line, and its own runbook went unopened)
  const taskVerbs = (() => { try { return new RegExp(projectConfig().taskVerbs || '(?!)', 'i'); } catch { return /(?!)/; } })();
  // (the menu replaced that guess, 2026-12-16, Task 3: replayed on real sessions, the runbook opened was on the menu in 47%
  // of turns against 30% for the one guess; each path is where the layout keeps it, as the guess's. Oversight's review, 2026-11-15)
  const menu = book ? [] : lead ? [lead, ...menuFor(prompt).filter(m => m.file !== lead.file)].slice(0, 3) : !skill && isTaskRequest(prompt, taskVerbs, toOtherSession(prompt)) ? menuFor(prompt).filter((m, i, a) => !projectConfig().light || a[0].s >= 4) : []; // (light mode: only a clear lead, as the guess was)
  const pick = menu.length ? `Runbooks that may fit: ${menu.map(m => path.relative(ROOT, at(m.file)).replace(/\\/g, '/')).join(', ')}. Open the one that fits this job and follow it; if none does, pick another in DIRECTORY.md or say in one line why none fits.`
    : has('DIRECTORY.md') ? 'If this is real work, pick the runbook in DIRECTORY.md that fits and open it.' : '';
  // REQ: praise-captured (at the request, a hint only). Praise in the user's own words (praise.mjs, shared with the old
  // engine) names what to do with it; the end check never holds a turn for praise on its own. Oversight (2026-11-10):
  // "detection from the user's words is a reminder hint only". Lesson (the old suite under v2): v2 said nothing on praise,
  // so what the user liked was never written down to repeat.
  // (REQ: friction-reported, tools/hooks/v2/friction.mjs: a check the user's complaints keep naming is offered to them to
  // turn off, once; nothing is turned off silently)
  const friction = relayedRx.test(raw) ? '' : frictionHint(ROOT);
  const praise = !sore && !relayedRx.test(raw) && isPraise(userWords(prompt), projectConfig()) ? 'Praise: the user liked something. If it should repeat, write what exactly worked into the runbook or skill it came from (a "What works" line); "keep doing this" is a standing rule (project-rule).' : '';
  // REQ: answer-traced (at the request, a hint only). A request about numbers is told up front where its figures must
  // come from; the end check judges the figures the answer states, whatever was asked. Oversight decision 2026-11-10.
  const figures = !relayedRx.test(raw) && NUMBERS_ASK.test(String(userWords(prompt))) ? 'Figures: every figure in the answer comes from something read or run this turn; mark any other "(estimate)" or "(not verified)".' : '';
  // REQ: autonomy-recorded (at the request, a hint only). The user handing the work over ("without my input", "no me
  // preguntes") is told to record it and decide from then on, as the old engine. Lesson (the old suite under v2): v2 said
  // nothing, and the agent kept asking
  const autonomy = !relayedRx.test(raw) && projectConfig().autonomy !== 'auto' && AUTONOMY_WORDS.test(String(userWords(prompt)))
    ? `Autonomy: the user wants the work done without their input. Set "autonomy": "auto" in tools/hooks/config.json and record it in docs/DECISIONS.md (date, the choice, why), then decide instead of asking and record each choice as "Assumed: <choice> - <why> - <cost if wrong>". Outward actions, third-party installs and anything irreversible still need an OK.` : '';
  // REQ: event-hint (at the request, a hint only). A check that makes a skill or runbook mandatory when something happens
  // (a trigger with "forces", like sign-in or payment code and the security review) says so as soon as the request shows
  // it is coming, so the work follows it from the start, as the old engine. Not for a request that only asks, nor a
  // relayed one, nor for words inside quotes. Lesson (the old suite under v2): v2 named it only at the end
  // REQ: scope-general (at the request). Items named as cases of a wider point ("or something else", "there might be
  // others") are told the work covers every case, as the old engine; the end check holds a work turn to a Scope line.
  // Not beside the upset line, which leads to the same. Lesson (the old suite under v2): v2 said nothing
  const examples = !sore && !relayedRx.test(raw) && EXAMPLE_CLASS.test(unquoted(String(userWords(prompt))))
    ? 'Examples: the items named are cases of a wider point. Change every case, not only the ones named, and say which in a line "Scope: <the point in general terms> - <every case it covers, and how many you checked>".' : '';
  // REQ: shared-steps (at the request, rule 8). A request with several tasks (3+ list items, or 2+ "and also") is told to
  // do the steps they share once, as the old engine (multiPart, shared in near.mjs). Lesson (the old suite under v2): v2
  // said nothing, and shared reads, builds and test runs were done once per task
  const shared = !relayedRx.test(raw) && multiPart(String(userWords(prompt)))
    ? 'Shared steps: this request has several tasks. List each one\'s steps, merge the ones they share (the same read, build, test run or helper, or a task another one already does), and do each once, in one order. Repeat a step only where the user asked for it.' : '';
  const must = relayedRx.test(raw) || asksOnly(String(userWords(prompt)), projectConfig().changeWords) ? [] : forcedBy(String(userWords(prompt)));
  const mustLines = must.filter(m => m.name !== book?.name).map(m => m.acted ? `Must follow: ${m.name} (the request mentions "${m.word.slice(0, 40)}"): open ${m.file} now and follow it from the start; the end check holds it once the work does what it covers.`
    : `Likely fits: ${m.name} (the request mentions "${m.word.slice(0, 40)}"): open ${m.file} if the work turns out to need it.`);
  // (menu codes, several at once too, each said in full, and an unknown one asked about, as the old engine did; never in
  // a relayed message, where a code is the other session's text. Lesson (the old suite under v2): only the first code
  // routed, and an unknown one was guessed at)
  const menuL = relayedRx.test(raw) ? [] : menuLines(expandMenuOf(String(userWords(prompt)), { root: ROOT }));
  // (REQ: recall-hint: a request much like an earlier finished one starts from how that was done, the shared
  // tools/hooks/history.mjs; never for a relayed message, which is no request of the user's)
  const recall = relayedRx.test(raw) ? '' : recallLine(at('tools/hooks/state/history.jsonl'), String(userWords(prompt)));
  if (recall) menuL.push(recall);
  const scope = relayedRx.test(raw) ? '' : scopeLine(userWords(prompt));
  if (scope) menuL.push(scope);
  if (!book) { const al = isTaskRequest(prompt, taskVerbs, toOtherSession(prompt)) ? alsoChecked(sk && skill ? [sk.name] : [], { unrouted: !(sk && skill) }) : '';
    return { book: null, text: [...menuL, ...mustLines, friction, skill, praise, figures, autonomy, examples, shared, pick, es, ...rulesFor(prompt).map(r => `The project's own rule here: ${r}`), al, smallLine(al)].filter(Boolean).slice(0, MAX_LINES).join('\n'), menu: menu.map(m => m.file) }; }
  const own = rulesFor(prompt).map(r => `The project's own rule here: ${r}`);
  // (a message relayed from another session may only report: its runbook is for when it asks for work. Lesson (project
  // report): a note that a fix had landed got the bugfix runbook and its list, though it asked for nothing)
  // (said in the runbook line itself: a line of its own was most of the reminders' growth on peer messages)
  // (a turn likely to write a lesson down, upset or a rule, lesson or runbook request, is told to write it in general
  // terms, in the runbook line itself: no extra line, and nothing on other turns. The end check catches a slip
  // (quoteGaps). On only with the quote check, quoteCheckOn)
  const lesson = quoteOn && (sore || ['project', 'learn-from-upset', 'runbook-create', 'project-rule'].includes(book.name)) ? ' Write any lesson in general terms, not in the user\'s own words.' : '';
  // (REQ: rule-request: a standing rule routed to the project runbook hears, in the same line, the skill that records it
  // and to test only its new check, as the old engine's hint said. Not on a complaint (the upset line leads there), nor
  // in a relayed message. Lesson (the old suite under v2): the hint was gone, and agents ran the whole self-test for one
  // new check)
  const ruleNote = book.name === 'project' && !sore && !scheduled && !relayedRx.test(raw) && (book.matched === 'standing rule' || /\b(from now on|going forward|from here on|make (it|this|that) a rule|new rule|always|never|remember to|de ahora en adelante|a partir de ahora|desde ahora|siempre|nunca)\b/i.test(String(userWords(prompt)).replace(/^\s*>.*$/gm, ' ').replace(/"[^"\n]*"|“[^”\n]*”/g, ' ')))
    ? ' RULE REQUEST: record it with the project-rule skill, and run the new check\'s own scenarios (node tools/hooks/selfcheck.mjs --tags <tag>, not the whole self-test).' : '';
  const restL = (r => r.length ? `Resting (their holds were mostly false alarms, so the end check no longer holds them; still worth a look): ${r.slice(0, 3).map(k => `"${k}..."`).join(', ')}.` : '')(resting(at('tools/hooks/state/check-tally.json'))); // (the false-alarm tally, tally.mjs: what rests is said, never hidden)
  const lines = [...menuL, ...(restL ? [restL] : []), ...(sore ? [sore] : []), ...(friction ? [friction] : []), ...mustLines, ...(es ? [es] : []), ...(praise ? [praise] : []), ...(figures ? [figures] : []), ...(autonomy ? [autonomy] : []), ...(examples ? [examples] : []), ...(shared ? [shared] : []), ...own, `Runbook${relayedRx.test(raw) ? ', only if this message asks for work here' : ''}: open ${book.file} and follow it.${lesson}${ruleNote}`];
  if (book.items.length) {
    // (and how to hold the answer until it passes, in the same line. Lesson (the user, 2026-11-07): an answer sent back
    // by the end check reached the user twice; the first version must already be the final one)
    lines.push('Done when (before answering, check your draft: node tools/hooks/hooks.mjs check --answer-file <draft>):');
    for (const it of book.items) lines.push(`${it.n}. ${it.text.length > 140 ? it.text.slice(0, it.text.lastIndexOf(' ', 137)) + '...' : it.text}`);
  }
  // (what the end check also asks if files change: only when it fits under the cap, so it never pushes an item out)
  const also = alsoChecked([book.name]);
  // (when it has no line of its own left, it goes at the end of the last line: the cap holds, and the agent still hears
  // what will be checked. Lesson (the check-preview guard under v2): a long runbook list pushed it out, and round 1 then
  // held the project's own check on the runbook being fixed, unannounced)
  if (also && lines.length < MAX_LINES) lines.push(also);
  // (more items than fit: the runbook has the rest)
  const out = lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES - 1), `(${lines.length - MAX_LINES + 1} more in ${book.file})`] : lines;
  if (also && !out.includes(also)) out[out.length - 1] += ` ${also}`;
  const sm = smallLine(also);
  if (sm) { if (out.length < MAX_LINES) out.push(sm); else out[out.length - 1] += ` ${sm}`; }
  const text = out.join('\n');
  return { book, text };
}

const DIGEST = '[rules] route→open runbook · no runbook→create one · always/never→enforced rule · facts labeled+sourced+dated · ' +
  'questions get answers, not edits · originals/outputs protected · GUI change→screenshot loop · end with Finished + paths';
// The live notes file to the archive, under a dated heading (the archive kept to its last 512 KB); skipped while another
// session's turn is open in the folder (its record changed in the last 2 hours and not ended).
const rotateNotes = sid => { try {
  const nf = at('.cache/turn-notes.md'), body = fs.readFileSync(nf, 'utf8'); if (!body.trim()) return;
  const st = at('tools/hooks/state'), me = `v2-turn.${String(sid || 'x').replace(/[^\w-]/g, '').slice(0, 64)}.json`;
  if (fs.readdirSync(st).some(n => { if (!/^v2-turn\./.test(n) || n === me) return false; try { const p = path.join(st, n); return Date.now() - fs.statSync(p).mtimeMs < 2 * 3600_000 && !JSON.parse(fs.readFileSync(p, 'utf8')).ended; } catch { return false; } })) return;
  const af = at('.cache/turn-notes-archive.md'); let old = ''; try { old = fs.readFileSync(af, 'utf8'); } catch { }
  const all = `${old}## ${new Date().toISOString().slice(0, 16)}\n${body.replace(/\n*$/, '\n')}`; fs.writeFileSync(af, all.length > 512 << 10 ? all.slice(-(512 << 10)).replace(/^[^\n]*\n/, '') : all); fs.writeFileSync(nf, '');
} catch { } };
export function onPrompt(data) {
  // (a host notice, like a background job ending, is not a request: the turn keeps its runbook and gets no reminder.
  // Lesson (live): a job's notice mid-turn cleared the routed runbook, and the end check held the turn to another one)
  // (so is a helper's report back: the words of its report route nowhere. Lesson (live): a review helper's report
  // routed to the project runbook, and the end check asked for its rule-request items)
  if (/^\s*(<(task-notification|system-reminder)\b|\[SYSTEM NOTIFICATION)/i.test(String(data.prompt || '')) || /<agent-message\b[^>]*>\s*\[Subagent hand-back\]/.test(String(data.prompt || ''))) return null;
  // (so is the summary that resumes a session after its context ran out: the work goes on under the turn it continues,
  // and the words it recaps route nowhere. Lesson (the old suite under v2): a resumed summary got a fresh reminder)
  if (/^\s*This session is being continued from a previous conversation\b/i.test(String(data.prompt || ''))) return null;
  // (a message that arrives while a turn runs joins that turn: it gets its reminder, and the turn keeps its start and
  // its runbook. A turn ends when its Stop passes; one left open over 12 hours, as after a crash, does not hold.
  // Lesson (live): a mid-turn message moved the turn's start, and the end check lost the work done before it)
  const prev = loadTurn(data.session_id);
  // (REQ: self-sent-prompt: a wakeup or job of this session firing mid-turn joins the open turn, keeping its start, and
  // sets off no rule request (fired, below))
  // (after a Stop that went idle waiting on helpers, a typed prompt is a new turn; the helpers' notices are not. Lesson
  // (a project, 2026-11-12): one turn swallowed six hours of requests, its old runbook and upset flag with them)
  const open = !!(prev.at && !prev.ended && Date.now() - Date.parse(prev.at) < 12 * 3600_000 && !(prev.waited && !/^\s*<(task-notification|system-reminder)\b/.test(String(data.prompt || ''))));
  const p0 = String(data.prompt || '').trim(), fired = !!p0 && !!data.transcript_path && fs.existsSync(String(data.transcript_path)) && tail(String(data.transcript_path), 8 << 20).split('\n').some(l => /"name":"(CronCreate|ScheduleWakeup)"/.test(l) && (() => { try { return JSON.parse(l).message.content.some(b => b?.type === 'tool_use' && String(b.input?.prompt || '').trim() === p0); } catch { return false; } })());
  const { book, text, menu } = reminder(data.prompt || '', { midTurn: open, scheduled: fired }); // (a prompt a schedule of this session fires is a standing instruction already in force: no rule request. Oversight, 2026-11-23: a recurring prompt holding "never name X" routed as one)
  // (an upset message from the user, not a relay, marks the turn: its end check asks for a fresh reviewer)
  const sore = upsetIn(data.prompt || '') && !relayedRx.test(String(data.prompt || '')) ? { upset: true } : {};
  // (REQ: queued-messages: a request typed mid-turn that fits another runbook adds it, and its "Done when" is checked
  // too. Lesson (2026-11-08): v2 kept only the first runbook, and a typed request's own checks were dropped)
  const also = prev.runbook && book?.file && book.file !== prev.runbook && !(prev.also || []).includes(book.file) ? [...(prev.also || []), book.file] : prev.also;
  // (the session's transcript is kept with the turn, so the self-check run from the agent's shell can read it: REQ
  // check-preview, hooks.mjs v2Cli)
  const tx = data.transcript_path ? { transcript: String(data.transcript_path) } : {};
  if (open) saveTurn(data.session_id, { ...prev, runbook: prev.runbook || book?.file || null, ...(also ? { also } : {}), ...sore, ...tx });
  // (a new turn notes its uncommitted files' contents in the background, so the end check can tell a file it only
  // touched from one it changed)
  // (and the plans open when it began: REQ plan-open, planreq.mjs; and the notes file's size then, so only what the turn
  // adds to it is its own: notesOf)
  // (and the earlier turns' notes move to the archive first, so the live file is this turn's alone and an Edit of it never
  // shows old lines again; not while a peer's turn is open in the folder. Plan quiet-screen, Task 2)
  else { const at0 = new Date().toISOString(); let openPlans = []; rotateNotes(data.session_id);
    try { openPlans = openPlansOf(fs.readdirSync(at('docs/plans')), p => { try { return fs.readFileSync(at(p), 'utf8'); } catch { return ''; } }).map(x => x.p); } catch { }
    saveTurn(data.session_id, { at: at0, runbook: book?.file || null, ...(menu?.length ? { menu } : {}), ...notesMark(), ...sore, ...tx, ...(openPlans.length ? { openPlans } : {}) }); snapshotLater(data.session_id, at0); }
  // (REQ: prompt-digest: a session whose start did not give the rules (no session-start record for it) hears a one-line
  // digest once, with its first reminder. Lesson (the old suite under v2): the old engine said it; v2 never did)
  const sid = String(data.session_id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  // (no session id, as for an agent with no hooks: every prompt; a made-up id with no readable transcript writes no state)
  let digest = '';
  // (a readable transcript, as hooks.mjs judges it: an empty, blank or folder path is none: V2_NO_STATE)
  const real = sid && !process.env.V2_NO_STATE && data.transcript_path && fs.existsSync(String(data.transcript_path));
  if (text && projectConfig().promptDigest !== false && !(sid && (fs.existsSync(at(`tools/hooks/state/checklist.${sid}.json`)) || fs.existsSync(at(`tools/hooks/state/digest.${sid}.json`))))) {
    digest = DIGEST; if (real) try { fs.mkdirSync(at('tools/hooks/state'), { recursive: true }); fs.writeFileSync(at(`tools/hooks/state/digest.${sid}.json`), '{}'); } catch { } }
  // (REQ: trigger-words: each message the upset, rule or praise handling fired on goes to the trigger log
  // (tools/hooks/state/triggers.jsonl, git ignores it), so a word that keeps firing for nothing can be whitelisted. Not a
  // relayed message, a timing run, or a made-up session id with no readable transcript. Lesson (the old suite under v2):
  // v2 kept no log, so the trigger-words runbook had nothing to compare)
  const kinds = [['upset', /This sounds upset: open skills\/learn-from-upset/], ['rule', /RULE REQUEST:/], ['praise', /^Praise: the user liked/m]].filter(([, rx]) => rx.test(text || '')).map(([k]) => k);
  if (kinds.length && (!sid || real) && !process.env.STARTER_BENCH && !process.env.KS_BENCH && !relayedRx.test(String(data.prompt || ''))) try {
    const f = at('tools/hooks/state/triggers.jsonl'), rows = (() => { try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean); } catch { return []; } })();
    rows.push(JSON.stringify({ at: new Date().toISOString(), kinds, text: String(userWords(data.prompt || '')).replace(/\s+/g, ' ').slice(0, 500), ...(sid ? { sid } : {}) }));
    fs.mkdirSync(at('tools/hooks/state'), { recursive: true }); fs.writeFileSync(f, rows.slice(-500).join('\n') + '\n'); } catch { }
  // (REQ: fit-checklist, at the request: a library skill the checklist left for later or skipped, whose triggers this
  // request matches, is decided again now: the request is the evidence the row waited for. Not for a relayed message.
  // The shared tools/hooks/fit.mjs. Lesson (the old suite under v2): v2 said nothing, and a question a deferred skill was
  // for was answered without it)
  const fits = !relayedRx.test(String(data.prompt || '')) ? (() => { try { return fitDueByRequest(String(userWords(data.prompt || ''))); } catch { return []; } })() : [];
  const fit = fits.map(d => `FIT: this request is what the ${d.item} library skill is for (matched: ${d.hits.join(', ')}), and docs/fit-checklist.md decided it "${d.decision}". Decide it again now: enable it (node tools/skills.mjs enable ${d.item}) and use it, or update its row with why it still does not help.`).join('\n');
  // (the work log: this message's asks join it; what earlier messages asked and is still open is shown, only when any)
  // (a prompt a schedule this session set fires (CronCreate, ScheduleWakeup, /loop) is a standing instruction, not a new
  // ask each round. Oversight, 2026-11-12: each round of a recurring manager prompt became an open ask)
  const scheduled = !!real && fired;
  let stillOpen = ''; if (sid && (real || process.env.V2_LOG_TEST)) try { const now = new Date().toISOString(), W = LOG();
    const logged = W.update(sid, { msgs: scheduled ? [] : [{ text: data.prompt || '', at: now }] }).filter(i => i.at < now), day = new Date().toLocaleDateString('sv'), sf = at(`tools/hooks/state/v2-shown.${String(sid).replace(/[^\w-]/g, '').slice(0, 64)}`), seen = (() => { try { return fs.readFileSync(sf, 'utf8').trim(); } catch { return ''; } })(), left = W.daily(logged,seen, day);
    if (seen !== day && left.length > W.daily(logged,day, day).length && !process.env.V2_NO_STATE) try { fs.mkdirSync(path.dirname(sf), { recursive: true }); fs.writeFileSync(sf, day); } catch { } // (an item from an earlier day shows once a day, at the first prompt that has one. Plan quiet-screen, Task 4c)
    if (left.length) stillOpen = `Still open from earlier in this session (do these too, or say they are declined or wait on the user):\n${W.openLines(left)}`;
    // (and on a new turn, the project's queue: its next open item, one line)
    const q = !open ? W.queueOpen(f => { try { return fs.readFileSync(at(f), 'utf8'); } catch { return ''; } })[0] : null;
    if (q) stillOpen = [stillOpen, `Next in the project's queue (${q.file}): ${q.text.slice(0, 160)}`].filter(Boolean).join('\n'); } catch { }
  // (REQ: unresolved-carryover: the steps the last turn's cap left undone, named once; end.mjs checks them again)
  if (sid && real) try { const cf = at(`tools/hooks/state/v2-carry.${sid}.json`), c = JSON.parse(fs.readFileSync(cf, 'utf8'));
    if (!c.named && c.items?.length) { stillOpen = [stillOpen, `The last request's checks ran out before these were confirmed; they are checked again at this request's end: ${c.items.slice(0, 3).join('; ')}`].filter(Boolean).join('\n'); fs.writeFileSync(cf, JSON.stringify({ ...c, named: true })); } } catch { }
  // (last: what the reminder leads with, a question to answer or the runbook to open, stays first)
  const hf = sid && at(`tools/hooks/state/v2-hygiene.${sid}`), hy = hf ? (() => { try { return fs.readFileSync(hf, 'utf8'); } catch { return ''; } })() : '', hygiene = /1[^!]*1/.test(hy) && !hy.includes('!') && !/File changes: Edit\/Write only/.test(text || '') ? 'File changes: Edit/Write only; never sed, heredoc or shell redirection on source files.' : ''; if (hygiene) try { fs.appendFileSync(hf, '!'); } catch { } // (after a second shell-edit refusal in the session, once. Plan quiet-screen, Task 4b: three refused shell edits in three minutes)
  const all = [text, hygiene, stillOpen, fit, digest].filter(Boolean).join('\n').split('\n').slice(0, projectConfig().light ? 3 : Infinity).join('\n'); // (light mode: at most 3 lines. Oversight, 2026-11-13)
  // (once a day, at the first prompt of the day, one line for the user sums up the day before: misses the end check caught and the agent fixed, unsafe actions the guard blocked; only when there were any, hidden with the status-lines "daily" kind. Plan quiet-screen, Task 4b: show value, not activity)
  let daily = ''; const df = at('tools/hooks/state/v2-daily-shown'), tf = at('tools/hooks/state/v2-tally.jsonl'), today = new Date().toLocaleDateString('sv');
  if (real || process.env.V2_LOG_TEST || sid) try { if ((fs.existsSync(df) ? fs.readFileSync(df, 'utf8').trim() : '') !== today && fs.existsSync(tf) && !process.env.V2_NO_STATE) {
    const yday = new Date(Date.now() - 864e5).toLocaleDateString('sv'), rows = fs.readFileSync(tf, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return {}; } }), n = k => rows.filter(r => r.d === yday && r.k === k).length, c = n('c'), b = n('b');
    const rd = f => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8')); } catch { return {}; } }, ul = rd('tools/hooks/config.json').userLines ?? true, off = ul === false || [].concat(ul?.hide || []).map(String).includes('daily'); // (as lines.mjs visible(), read here only when a summary is due: importing lines.mjs put the prompt hook over its speed budget)
    if (c + b && !off) daily = (`⚓ ${rd('docs/names.json').STARTER_NAME || 'Project checks'} 📊 yesterday: caught ${c} miss${c === 1 ? '' : 'es'}, blocked ${b} unsafe action${b === 1 ? '' : 's'}`);
    fs.writeFileSync(df, today); fs.writeFileSync(tf, rows.filter(r => r.d >= yday).map(r => JSON.stringify(r)).join('\n') + (rows.some(r => r.d >= yday) ? '\n' : '')); } } catch { }
  const pr = String(data.prompt || ''), pz = PAUSE_ASK.test(pr) && !relayedRx.test(pr) ? (() => { const rd = f => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8')); } catch { return {}; } }, ul = rd('tools/hooks/config.json').userLines ?? true; return ul === false || [].concat(ul?.hide || []).map(String).includes('pause') ? '' : `⚓ ${rd('docs/names.json').STARTER_NAME || 'Project checks'} ⏸️ paused: nothing new starts, and what is still open stays on the list`; })() : ''; daily = [pz, daily].filter(Boolean).join('\n'); /* (a pause the user typed, shown once, as v1. Plan migrate-every-behavior) */ return all || daily ? { ...(daily ? { systemMessage: daily } : {}), ...(all ? { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: all } } : {}) } : null;
}
