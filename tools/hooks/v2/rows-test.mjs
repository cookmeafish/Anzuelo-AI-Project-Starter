// v2 tests of the engine's own check rows (tools/hooks/engine-checks.json), one per tag, run by the v2 self-test
// (selftest.mjs calls rowTests). Each test takes the row as shipped, so a row removed or broken fails its test (the
// bite proof, plan engine-v2-only 1d-3), puts it alone in the test project, and checks both sides: a turn that meets
// its "when" and not its "require" is listed at the end check, and one that meets "require" is not.
// The test's name starts with the tag: the audit counts a requirement as tested by v2 when its tag is named here or in
// selftest.mjs.
import fs from 'node:fs';
import path from 'node:path';

const ROWS = new URL('../engine-checks.json', import.meta.url);
const shipped = tag => { try { return JSON.parse(fs.readFileSync(ROWS, 'utf8')).requirements.find(r => r.tag === tag) || null; } catch { return null; } };

// t: { report, acts, user, call, say, dir, put, BASE_OFF } from selftest.mjs
export async function rowTests(t) {
  const { engineCheckGaps } = await import('./lib.mjs');
  const { report, acts, user, call, say, dir, put, BASE_OFF } = t;
  const files = ['tools/hooks/requirements.json', 'tools/hooks/engine-checks.json'].map(f => path.join(dir, f));
  const kept = files.map(f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
  // listed(tag, rows): is the shipped row's message among the end check's lines for this turn? null when the row is gone
  const listed = (tag, rows) => {
    const r = shipped(tag); if (!r) return null;
    put('tools/hooks/requirements.json', JSON.stringify({ requirements: [r], disabled: BASE_OFF.disabled }));
    put('tools/hooks/engine-checks.json', JSON.stringify({ requirements: [r] }));
    return engineCheckGaps(acts(rows)).some(s => s.includes(r.message.slice(0, 60)));
  };
  try {
    // research-cited (worked example): research answers say where each fact comes from
    { const skill = call('Read', { file_path: path.join(dir, 'skills/research/SKILL.md') }, '# Research');
      const bare = listed('research-cited', [user('how long do leeks keep?'), skill, say('About two weeks in the fridge.')]);
      const cited = listed('research-cited', [user('how long do leeks keep?'), skill, say('About two weeks in the fridge [1].\n\nSources:\n[1] https://example.org/leeks')]);
      report(bare === true && cited === false, 'research-cited: a research answer with no source is listed; one citing its source is not', JSON.stringify({ bare, cited })); }
    // (batch tests go below, one block per tag, in the same shape)
  } finally { files.forEach((f, i) => kept[i] === null ? fs.rmSync(f, { force: true }) : fs.writeFileSync(f, kept[i])); }
}
