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
  const listed = (tag, rows, at) => { // (at: the turn's start, which the real end check takes from its turn record)
    const r = shipped(tag); if (!r) return null;
    put('tools/hooks/requirements.json', JSON.stringify({ requirements: [r], disabled: BASE_OFF.disabled }));
    put('tools/hooks/engine-checks.json', JSON.stringify({ requirements: [r] }));
    return engineCheckGaps(at ? { ...acts(rows), at } : acts(rows)).some(s => s.includes(r.message.slice(0, 60)));
  };
  try {
    // research-cited (worked example): research answers say where each fact comes from
    { const skill = call('Read', { file_path: path.join(dir, 'skills/research/SKILL.md') }, '# Research');
      const bare = listed('research-cited', [user('how long do leeks keep?'), skill, say('About two weeks in the fridge.')]);
      const cited = listed('research-cited', [user('how long do leeks keep?'), skill, say('About two weeks in the fridge [1].\n\nSources:\n[1] https://example.org/leeks')]);
      report(bare === true && cited === false, 'research-cited: a research answer with no source is listed; one citing its source is not', JSON.stringify({ bare, cited })); }
    // (batch tests go below, one block per tag, in the same shape)
    const skillRead = s => call('Read', { file_path: path.join(dir, `skills/${s}/SKILL.md`) }, `# ${s}`);
    const runbookRead = s => call('Read', { file_path: path.join(dir, `docs/playbooks/${s}.md`) }, `# ${s}`);
    const wrote = f => call('Write', { file_path: path.join(dir, f), content: 'Plain note.\n' });
    const sh = (command, out = 'ok') => call('Bash', { command }, out);
    const both = (tag, what, unmet, met) => { const a = listed(tag, unmet), b = listed(tag, met); report(a === true && b === false, `${tag}: ${what}`, JSON.stringify({ unmet: a, met: b })); };
    { const ask = user('check these three facts'), claims = sh('node skills/research/scripts/claims.mjs check draft.md', 'CLAIMS: PASS');
      both('research-ledger', 'an answer saying claims were verified is listed until the claims check ran and passed',
        [ask, skillRead('research'), say('Verified: 3 claims.')], [ask, skillRead('research'), claims, say('Verified: 3 claims.')]); }
    { const ask = user('look up the opening hours'), claims = sh('node skills/research/scripts/claims.mjs check draft.md', 'CLAIMS: PASS');
      both('research-recorded', 'checked research is listed until it is written into docs/knowledge',
        [ask, skillRead('research'), claims, say('Done.')], [ask, skillRead('research'), claims, wrote('docs/knowledge/hours.md'), say('Done.')]); }
    { const ask = user('remember that we chose the blue theme');
      both('knowledge-captured', 'a knowledge capture is listed until a knowledge file, the decisions or the brief changed',
        [ask, skillRead('knowledge-capture'), say('Noted.')], [ask, skillRead('knowledge-capture'), wrote('docs/DECISIONS.md'), say('Noted.')]); }
    { const ask = user('add the widget prices'), w = call('Write', { file_path: path.join(dir, 'docs/knowledge/prices.md'), content: 'Widgets cost 4 euros each.\n' });
      both('knowledge-source-trigger', 'a knowledge file written with no source route is listed; one written through the research skill is not',
        [ask, w, say('Added.')], [ask, skillRead('research'), w, say('Added.')]); }
    { const ask = user('file this away');
      both('ingest-trigger', 'a file added to sources/ is listed until the ingest runbook was followed',
        [ask, wrote('sources/scan-1.txt'), say('Filed.')], [ask, runbookRead('ingest'), wrote('sources/scan-1.txt'), say('Filed.')]); }
    { const ask = user('add a note about the garden');
      both('vault-links-checked', 'a vault note written is listed until the link check ran',
        [ask, skillRead('notes-vault'), wrote('notes/garden.md'), say('Added.')], [ask, skillRead('notes-vault'), wrote('notes/garden.md'), sh('node skills/obsidian/scripts/notes.mjs check'), say('Added.')]); }
    { const ask = user('revise chapter three');
      both('continuity-checked', 'a manuscript turn is listed until continuity was checked or reported',
        [ask, skillRead('manuscript'), say('Chapter three is revised.')], [ask, skillRead('manuscript'), say('Chapter three is revised.\n\nContinuity: names and dates match chapter two.')]); }
    { const ask = user('draft a reply to the supplier');
      both('correspondence-draft-saved', 'a letter is listed until its draft is saved and the answer says it was not sent',
        [ask, skillRead('correspondence'), say('Here is the reply.')], [ask, skillRead('correspondence'), wrote('outputs/drafts/reply.md'), say('The reply is saved as a draft and has not been sent.')]); }
    { const ask = user('make the summary report');
      both('deliverable-trigger', 'a file written to outputs/ is listed until the deliverable runbook was followed',
        [ask, wrote('outputs/summary.md'), say('Made.')], [ask, runbookRead('deliverable'), wrote('outputs/summary.md'), say('Made.')]); }
    { const ask = user('train the model again'), run = sh('python3 train.py --epochs 3', 'accuracy 0.91');
      both('experiment-logged', 'a training run is listed until the experiment log changed',
        [ask, skillRead('ml-experiments'), run, say('Trained.')], [ask, skillRead('ml-experiments'), run, wrote('experiments/run-2.md'), say('Trained.')]); }
    { const ask = user('add a skill for invoices'), add = sh('node tools/skills.mjs add invoice-helper', 'added'), w = wrote('skills/invoice-helper/SKILL.md');
      both('skill-compared', 'a skill added is listed until the compare ran and found no overlap',
        [ask, skillRead('skill-finder'), add, w, say('Added.')], [ask, skillRead('skill-finder'), add, w, sh('node tools/skills.mjs compare invoice-helper', '0 shared runs'), say('Added.')]); }
    { const ask = user('is there a skill for invoices?');
      both('skill-finder-report', 'a skill search is listed until the answer says which existing skills were checked',
        [ask, skillRead('skill-finder'), say('None fits.')], [ask, skillRead('skill-finder'), say('Existing skills checked: none fits, so a new one is needed.')]); }
    { const ask = user('review the app security');
      both('security-checklist', 'a security review is listed until the answer gives each area a PASS, FAIL or N/A',
        [ask, runbookRead('security-review'), say('It looks fine.')], [ask, runbookRead('security-review'), say('| Area | Result |\n|---|---|\n| Secrets | PASS |\n| Uploads | N/A |')]); }
    { const ask = user('update the container setup'), w = wrote('deploy/Dockerfile');
      both('security-config', 'a deployment config changed is listed until the security review skill was used',
        [ask, w, say('Updated.')], [ask, skillRead('security-review'), w, say('Updated.')]); }
    { const ask = user('harden the login form'), w = wrote('src/login.js');
      both('security-logged', 'a security review that changed files is listed until docs/security.md was updated',
        [ask, skillRead('security-review'), w, say('Hardened.')], [ask, skillRead('security-review'), w, wrote('docs/security.md'), say('Hardened.')]); }
    { const ask = user('ship the package'), pub = sh('npm publish', '+ demo-widget@1.0.0');
      both('security-publish', 'a publish is listed until the security review skill was used',
        [ask, pub, say('Published.')], [ask, skillRead('security-review'), pub, say('Published.')]); }
    { const ask = user('tag the new version'), tag = sh('git tag v1.2.0', '');
      both('release-trigger', 'a version tagged is listed until the release runbook was followed',
        [ask, tag, say('Tagged.')], [ask, runbookRead('release'), tag, say('Tagged.')]); }
    { const ask = user('bump the version'), w = wrote('package.json');
      both('package-dry-run', 'a package version change is listed until a pack or dry run was made',
        [ask, skillRead('package-release'), w, say('Bumped.')], [ask, skillRead('package-release'), w, sh('npm pack', 'demo-widget-1.0.1.tgz'), say('Bumped.')]); }
    { const ask = user('add a column for the city');
      both('data-backup', 'a data change is listed until the answer reports the backup and a restore with numbers',
        [ask, runbookRead('data-change'), say('The column is added.')], [ask, runbookRead('data-change'), say('The column is added. Backup taken first; a test restore brought back all 12 rows.')]); }
    { const ask = user('tidy up the notes table'), sql = s => call('Write', { file_path: path.join(dir, 'db/migrations/003_notes.sql'), content: s }, 'ok');
      const B = 'Backup in backups/notes-20261216-0712/; a restore test read back all 12 rows.';
      const LINES = '\nConversion test: a copy of 12 old notes migrates and reads back, 12 before and after.\nCannot convert: set aside in notes-unconverted.json, named in the message.';
      both('data-conversion', 'a migration file changed is listed, even when the answer never mentions converting, until it has the conversion test and cannot-convert lines',
        [ask, sql('ALTER TABLE notes DROP COLUMN legacy;\n'), say('Done. The migration is in db/migrations/003_notes.sql.')],
        [ask, sql('ALTER TABLE notes DROP COLUMN legacy;\n'), say(`Done. ${B}${LINES}`)]);
      const added = listed('data-conversion', [ask, sql('ALTER TABLE notes ADD COLUMN city TEXT;\n'), say(`Added the city column. ${B}`)]);
      const none = listed('data-conversion', [ask, sql('ALTER TABLE notes ADD COLUMN city TEXT;\n'), say('Added it.\nConversion: none needed - it only adds an optional city column.')]);
      const bare = listed('data-conversion', [ask, sql('ALTER TABLE notes ADD COLUMN city TEXT;\n'), say('Added it.\nConversion: none needed - <what the change does>')]);
      const ed = (o, n) => call('Edit', { file_path: path.join(dir, 'app/store.mjs'), old_string: o, new_string: n }, 'ok');
      const bump = listed('data-conversion', [ask, ed('const FORMAT_VERSION = 1;', 'const FORMAT_VERSION = 2;'), say('Lists save in the new shape now.')]);
      const same = listed('data-conversion', [ask, ed('const FORMAT_VERSION = 2;\nfoo();', 'const FORMAT_VERSION = 2;\nbar();'), say('Renamed foo.')]);
      const said = listed('data-conversion', [ask, wrote('app/lists.mjs'), say(`Converted the saved lists to the new layout. ${B}`)]);
      // (a migration a command generated, never edited: the changed-file list since the turn began still names it, so
      // these rows carry times and the file's time falls inside the command's run)
      const t0 = Date.now() - 20000, at = (r, ms) => ({ ...r, timestamp: new Date(t0 + ms).toISOString() }), [use, res] = call('Bash', { command: 'python manage.py makemigrations' }, 'Migrations for notes: 004_generated.py');
      put('db/migrations/004_generated.py', 'operations = []\n'); fs.utimesSync(path.join(dir, 'db/migrations/004_generated.py'), new Date(t0 + 3000), new Date(t0 + 3000));
      const gen = listed('data-conversion', [at(ask, 0), at(use, 2000), at(res, 4000), at(say('Done.'), 5000)], new Date(t0).toISOString());
      fs.rmSync(path.join(dir, 'db/migrations/004_generated.py'), { force: true });
      report(added === true && none === false && bare === true && bump === true && same === false && said === true && gen === true, 'data-conversion: an added column needs the none-needed line with a reason; a raised format version, an answer converting saved lists and a generated migration are listed; an unchanged version shown as context is not', JSON.stringify({ added, none, bare, bump, same, said, gen })); }
    { const ask = user('add a city field'), w = wrote('db/migrations/002_city.sql');
      both('data-change-trigger', 'a migration written is listed until the data-change runbook was followed',
        [ask, w, say('Added.')], [ask, runbookRead('data-change'), w, say('Added.')]); }
    { const ask = user('what is the average order?'), run = sh('python3 avg.py orders.csv', 'average 42');
      both('data-computed-trigger', 'a figure from a data file is listed until the answer says how it was computed',
        [ask, run, say('The average order is 42 euros.')], [ask, run, say('The average order is 42 euros.\n\nHow it was computed: python3 avg.py orders.csv printed average 42.')]); }
    { const ask = user('the date shows wrong');
      both('debug-root-cause', 'a debug turn is listed until the answer names the root cause',
        [ask, skillRead('debug'), say('Fixed.')], [ask, skillRead('debug'), say('Root cause: the date was read as text.\n\nFixed.')]); }
    { const ask = user('the date shows wrong'), w = wrote('src/date.js');
      both('debug-test-added', 'a debug fix to code is listed until a test file changed',
        [ask, skillRead('debug'), w, say('Fixed.')], [ask, skillRead('debug'), w, wrote('tests/date.test.js'), say('Fixed.')]); }
    { const ask = user('make the date picker nicer'), fail = call('Bash', { command: 'npm test' }, '1 failed, 4 passed', true), w = wrote('src/date.js');
      both('debug-trigger', 'a failing test run followed by a code change is listed until the debug skill was used',
        [ask, fail, w, say('Changed.')], [ask, fail, skillRead('debug'), w, say('Changed.')]); }
    { const ask = user('write the privacy page'), w = wrote('site/privacy-policy.md');
      both('legal-trigger', 'a policy file written is listed until the legal review skill was used or the answer says it is not legal advice',
        [ask, w, say('Written.')], [ask, skillRead('legal-review'), w, say('Written.')]); }
    // (a turn of more than 3 files: a small change skips the ceremony checks, SMALL_SKIP in lib.mjs)
    const full = () => ['src/a.js', 'src/b.js', 'src/c.js'].map(wrote);
    { const ask = user('add the orders table'), w = wrote('db/migrations/003_orders.sql');
      both('architecture-trigger', 'a schema migration in a full change is listed until the architecture skill was used or the decision recorded',
        [ask, w, ...full(), say('Added.')], [ask, w, ...full(), wrote('docs/DECISIONS.md'), say('Added.')]); }
    { const ask = user('add the sign-up screen'), w = wrote('src/SignUp.tsx');
      both('client-verified', 'a web screen changed is listed until its tests or type check ran',
        [ask, skillRead('web-app-patterns'), w, say('Added.')], [ask, skillRead('web-app-patterns'), w, sh('npx vitest run', '6 passed'), say('Added.')]); }
    { const ask = user('update the dependencies'), w = wrote('package.json');
      both('dependency-gates-compared', 'a dependency update is listed until the tests ran after it',
        [ask, skillRead('dependency-update'), w, say('Updated.')], [ask, skillRead('dependency-update'), w, sh('npm test', '12 passed'), say('Updated.')]); }
    { const ask = user('set up the app basics'), done = 'Set the security rules, a speed budget and the usability goals.';
      both('foundation-set', 'the app foundation is listed until docs/foundation.md is written and the answer covers security, budget and usability',
        [ask, runbookRead('app-foundation'), say(done)], [ask, runbookRead('app-foundation'), wrote('docs/foundation.md'), say(done)]); }
    { const ask = user('add a jump to the player'), w = wrote('scenes/player.gd');
      both('game-smoke-ran', 'a game scene changed is listed until a headless smoke run ran',
        [ask, skillRead('game-dev'), w, say('Added.')], [ask, skillRead('game-dev'), w, sh('godot --headless -s tests/smoke.gd', 'smoke ok'), say('Added.')]); }
    { const ask = user('fix the installer path'), w = wrote('scripts/install.sh');
      both('install-trigger', 'an installer changed is listed until the install-update runbook was followed',
        [ask, w, say('Fixed.')], [ask, runbookRead('install-update'), w, say('Fixed.')]); }
    { const ask = user('add a tool server'), w = call('Write', { file_path: path.join(dir, 'src/server.mjs'), content: 'const server = new McpServer({ name: "demo" });\n' });
      both('mcp-trigger', 'tool server code written is listed until the MCP builder skill was used',
        [ask, w, say('Added.')], [ask, skillRead('mcp-builder'), w, say('Added.')]); }
    { const ask = user('add the settings page to the app'), w = wrote('lib/settings.dart');
      both('mobile-checked', 'a mobile app change is listed until its analyzer or tests ran',
        [ask, skillRead('mobile-app'), w, say('Added.')], [ask, skillRead('mobile-app'), w, sh('flutter test', 'All tests passed!'), say('Added.')]); }
    { const ask = user('split the work in two'), a = () => call('Agent', { prompt: 'part' }, 'Async agent launched successfully');
      both('parallel-merged', 'parallel work is listed until the answer says the parts were combined and checked',
        [ask, skillRead('parallel-agents'), a(), a(), say('Done.')], [ask, skillRead('parallel-agents'), a(), a(), say('Both parts merged, and every check passed.')]);
      both('parallel-trigger', 'two helpers running at once are listed until the parallel-agents skill was used',
        [ask, a(), a(), say('Done.')], [ask, skillRead('parallel-agents'), a(), a(), say('Done.')]); }
    { const ask = user('load the new orders export'), w = wrote('data/orders.csv');
      both('pipeline-schema-checked', 'a data file written by a pipeline is listed until the schema check ran',
        [ask, skillRead('data-pipeline'), w, say('Loaded.')], [ask, skillRead('data-pipeline'), w, sh('node skills/data-pipeline/scripts/schema-check.mjs data/orders.csv', 'RESULT: PASS'), say('Loaded.')]); }
    { const ask = user('plan the export feature'), w = wrote('docs/plans/2026-01-01-export.md');
      both('plan-checked', 'a plan written in a full change is listed until the plan check ran',
        [ask, runbookRead('plan'), w, ...full(), say('Planned.')], [ask, runbookRead('plan'), w, ...full(), sh('node skills/plan/scripts/plan-tasks.mjs check docs/plans/2026-01-01-export.md', 'RESULT: PASS'), say('Planned.')]); }
    { const ask = user('add a weekly backup reminder'), w = wrote('docs/routines.md');
      both('routines-checked', 'the routines file changed is listed until the routines check ran and passed',
        [ask, w, say('Added.')], [ask, w, sh('node skills/routines/scripts/routines.mjs check', 'RESULT: PASS'), say('Added.')]); }
    // (vault-backlinks runs the shipped library script on a real note: a note that newly links to one that does not link
    // back is listed; once that note links back, not. The script's own folder is the project, so it is copied in)
    // (handoff-checked: another model's result (a local or other-vendor model's tool, or a shell command starting one) is
    // checked after it came, by a read, a run or a review helper. Status, queue, submit and outbox tools are no hand-off,
    // nor a word inside a command's argument; a background run counts from its notification. Invented examples)
    { const ask = user('summarise the three supplier notes'), local = call('mcp__notes-llm__ask_local', { prompt: 'summarise' }, '{"result":"Three suppliers, two late."}'), look = call('Read', { file_path: path.join(dir, 'notes/suppliers.md') }, 'x');
      both('handoff-checked', 'another model\'s answer used unread is listed; read against its source after, not',
        [ask, local, say('Three suppliers, two of them late.')], [ask, local, look, say('Three suppliers, two of them late (checked in notes/suppliers.md).')]);
      const no = [call('mcp__notes-llm__local_status', {}, '{"result":"idle"}'), call('mcp__notes-llm__review_queue', {}, '{"result":"none"}'), call('mcp__notes-llm__submit_local_task', { spec: 'x' }, '{"result":"T1 accepted"}'),
        call('mcp__notes-llm__read_outbox', { id: 'T1' }, '{"result":"diff"}'), sh('grep -rn llama src/'), sh('git log --oneline | grep ollama'), call('Agent', { prompt: 'review the diff', model: 'haiku' }, 'SHIP')];
      const quiet = no.map(c => listed('handoff-checked', [ask, c, say('Done.')]));
      const rev = listed('handoff-checked', [ask, local, call('Agent', { prompt: 'check this summary against notes/suppliers.md' }, 'Correct.'), say('Three suppliers, two late.')]),
        twice = listed('handoff-checked', [ask, local, call('mcp__notes-llm__ask_local', { prompt: 'is that right?' }, '{"result":"queued as T2"}'), say('Three suppliers, two late.')]);
      report(rev === false && twice === true, 'handoff-checked: a review helper after the hand-off checks it; asking another model (or the same) again does not', JSON.stringify({ rev, twice }));
      report(quiet.every(v => v === false), 'handoff-checked: status, queue, submit and outbox tools, a model\'s name inside a grep or git log, and a Claude helper with a model set are not listed', JSON.stringify(quiet));
      const bg = call('Bash', { command: 'ollama run tiny "summarise notes/suppliers.md"', run_in_background: true }, 'Command running in background with ID: b77'), bid = bg[0].message.content[0].id;
      const came = user(`<task-notification><tool-use-id>${bid}</tool-use-id><status>completed</status></task-notification>`);
      const early = listed('handoff-checked', [ask, bg, look, came, say('Three suppliers, two late.')]), later = listed('handoff-checked', [ask, bg, came, look, say('Three suppliers, two late.')]), waiting = listed('handoff-checked', [ask, bg, say('Started the summary; it reports back when done.')]);
      report(early === true && later === false && waiting === false, 'handoff-checked: a background model run is checked only after its notification came; a read before it does not count; one still running is not used yet', JSON.stringify({ early, later, waiting })); }
    // (gain-measured, the measured-gains library skill's row: a gain claimed with no before-and-after figures is listed;
    // figures from a run this turn, or from a message the turn received, meet it; plain wording claims nothing. Invented)
    { const ask = user('make the start of the import tool faster'), edit = call('Edit', { file_path: path.join(dir, 'app/importer.mjs'), old_string: 'a', new_string: 'b' }, 'ok');
      const before = sh('node app/importer.mjs --bench', 'startup 410 ms'), after = sh('node app/importer.mjs --bench', 'startup 260 ms');
      both('gain-measured', 'a speed-up claimed with no figures is listed; with before and after figures from runs this turn, not',
        [ask, edit, say('The importer is much faster now.')], [ask, before, edit, after, say('The importer starts faster: startup went from 410 to 260 ms (same machine).')]);
      const untraced = listed('gain-measured', [ask, edit, say('The importer starts faster: startup went from 410 to 260 ms.')]);
      report(untraced === true, 'gain-measured: a before-and-after pair that no run or message this turn produced is listed', JSON.stringify({ untraced }));
      const relayed = listed('gain-measured', [user('Another Claude session sent a message:\n<cross-session-message from="x">Measured on the import tool: startup 410 ms before, 260 ms after.</cross-session-message>\nwhat did it change?'), say('Its startup went from 410 to 260 ms, as that session measured.')]);
      const plain = ['It saves the file to docs/notes.md.', 'I used a smaller font for the footer.', 'The cheaper option is the monthly plan.', 'It is faster to read as a list.', 'I grouped them into one review, to save tokens.', 'I saved a memory note that points to the plan.', 'Next, the import step speeds up the copy, which is slow.']
        .map(a => listed('gain-measured', [ask, edit, say(a)]));
      report(relayed === false && plain.every(v => v === false), 'gain-measured: figures from a message the turn received meet it; plain wording ("saves the file", "a smaller font", "the cheaper option", "faster to read", "to save tokens", "saved a memory", a plan) is never listed', JSON.stringify({ relayed, plain })); }
    // (a project without the library or the skill has no script to run: the test runs where one ships. Lesson (the trial):
    // sample projects have no library/ folder, and the copy crashed their v2 self-test)
    const shipped = ['library/skills/notes-vault/scripts/vault.mjs', 'skills/notes-vault/scripts/vault.mjs'].map(f => new URL(`../../../${f}`, import.meta.url)).find(u => fs.existsSync(u));
    // (a skip is printed as one, never counted as a pass; in the starter itself the script must be found, so a moved
    // library copy cannot quietly turn the test off)
    const inStarter = fs.existsSync(new URL('../../starter.mjs', import.meta.url)) && fs.existsSync(new URL('../../starter', import.meta.url));
    if (inStarter) report(!!shipped, 'vault-backlinks: the starter\'s own run finds the shipped notes-vault script (library/skills/notes-vault/scripts/vault.mjs), so it never skips the vault test', 'no vault.mjs found');
    else if (!shipped) console.log('skip  vault-backlinks: no vault.mjs in this project (no library copy, and the notes-vault skill is not enabled)');
    if (shipped) { const vault = path.join(dir, 'skills/notes-vault/scripts/vault.mjs'), had = fs.existsSync(vault);
      fs.mkdirSync(path.dirname(vault), { recursive: true }); fs.copyFileSync(shipped, vault);
      put('notes/Tiles.md', '# Tiles\n\nSee [[Grout]].\n'); put('notes/Grout.md', '# Grout\n\nMix it thin.\n');
      const turn = [user('add a note on tiles that points to the grout note'), skillRead('notes-vault'), call('Write', { file_path: path.join(dir, 'notes/Tiles.md'), content: 'x' }), say('Added notes/Tiles.md.')];
      const a = listed('vault-backlinks', turn); put('notes/Grout.md', '# Grout\n\nMix it thin.\n\nRelated: [[Tiles]]\n'); const b = listed('vault-backlinks', turn);
      for (const f of ['notes/Tiles.md', 'notes/Grout.md']) fs.rmSync(path.join(dir, f), { force: true }); if (!had) fs.rmSync(path.join(dir, 'skills/notes-vault'), { recursive: true, force: true });
      report(a === true && b === false, 'vault-backlinks: the shipped vault script on a real note lists a new link the other note does not return; once it links back, not', JSON.stringify({ unmet: a, met: b })); }
  } finally { files.forEach((f, i) => kept[i] === null ? fs.rmSync(f, { force: true }) : fs.writeFileSync(f, kept[i])); }
}
