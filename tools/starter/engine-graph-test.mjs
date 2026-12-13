// Tests for tools/engine-graph.mjs importClosure (built-ins only). Run: node tools/starter/engine-graph-test.mjs
// Each test prints "PASS <name>" or "FAIL <name> -> <detail>"; the run exits 1 when any fails.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let failed = 0;
const report = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -> ${detail}`}`); if (!ok) failed++; };

let G = null;
try { G = await import(pathToFileURL(path.join(here, '..', 'engine-graph.mjs')).href); } catch (e) { report(false, 'the module loads', e.message); }

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-graph-test-'));
const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
try {
  put('tools/hooks/hooks.mjs', "import fs from 'node:fs';\nimport { a } from './a.mjs';\nawait import('./lazy.mjs');\nexport const x = 1;\n");
  put('tools/hooks/a.mjs', "import { b } from '../b.mjs'; // a comment naming './nothere.mjs' is not an import\nexport { c } from './c.mjs';\nexport const a = 1;\n");
  put('tools/b.mjs', "import { a } from './hooks/a.mjs';\nimport x from 'some-package';\nimport { gone } from './missing.mjs';\nexport const b = 2;\n");
  put('tools/hooks/c.mjs', "export const c = 3;\n");
  put('tools/hooks/lazy.mjs', "const m = await import(\"./v2/deep.mjs\");\nexport const lazy = m;\n");
  put('tools/hooks/v2/deep.mjs', "import { c } from '../c.mjs';\nexport const deep = c;\n");
  put('tools/hooks/unused.mjs', "export const unused = 0;\n");
  put('tools/starter/only.mjs', "import { a } from '../hooks/a.mjs';\n");
  put('tools/audit.mjs', "import { b } from './b.mjs';\nimport { s } from './starter/only.mjs';\n");

  if (G) {
    const want = ['tools/b.mjs', 'tools/hooks/a.mjs', 'tools/hooks/c.mjs', 'tools/hooks/hooks.mjs', 'tools/hooks/lazy.mjs', 'tools/hooks/v2/deep.mjs'];
    let got = null, err = '';
    try { got = G.importClosure(root, ['tools/hooks/hooks.mjs']); } catch (e) { err = e.message; }
    report(Array.isArray(got) && JSON.stringify(got) === JSON.stringify(want), 'follows static, re-export and dynamic imports, across folders, through a cycle, sorted, with the entry included', err || JSON.stringify(got));
    report(Array.isArray(got) && !got.includes('tools/missing.mjs') && !got.some(f => f.includes('nothere')) && !got.some(f => f.includes('some-package')),
      'skips a missing file, a package import and a path named only in a comment', JSON.stringify(got));
    report(Array.isArray(got) && !got.includes('tools/hooks/unused.mjs'), 'leaves out a module no import reaches', JSON.stringify(got));

    let two = null; try { two = G.importClosure(root, ['tools/hooks/hooks.mjs', 'tools/audit.mjs'], { keep: f => !f.startsWith('tools/starter/') }); } catch (e) { two = e.message; }
    report(Array.isArray(two) && two.includes('tools/audit.mjs') && two.includes('tools/b.mjs') && !two.includes('tools/starter/only.mjs') && two.length === 7,
      'takes several entries, and "keep" drops a file and everything reached only through it', JSON.stringify(two));

    let none = null; try { none = G.importClosure(root, ['tools/does-not-exist.mjs']); } catch (e) { none = e.message; }
    report(Array.isArray(none) && none.length === 0, 'an entry that does not exist gives an empty list, never a throw', JSON.stringify(none));

    const win = G.importClosure(root, ['tools\\hooks\\hooks.mjs']);
    report(Array.isArray(win) && win.every(f => !f.includes('\\')) && win.length === want.length, 'paths are posix (forward slashes), entries given either way', JSON.stringify(win));

    // (review of 091eb97c, 2026-12-13: a path above the root, an entry spelled ./x and a backtick import)
    const outside = path.join(path.dirname(root), `outside-${path.basename(root)}.mjs`);
    fs.writeFileSync(outside, 'export const o = 1;\n');
    try {
      put('tools/up.mjs', `import { o } from '../../outside-${path.basename(root)}.mjs';\nexport const up = 1;\n`);
      let up = null; try { up = G.importClosure(root, ['tools/up.mjs']); } catch (e) { up = e.message; }
      report(Array.isArray(up) && JSON.stringify(up) === JSON.stringify(['tools/up.mjs']), 'an import that climbs above the root is never listed, even when the file exists there', JSON.stringify(up));
    } finally { fs.rmSync(outside, { force: true }); }

    let dot = null; try { dot = G.importClosure(root, ['./tools/hooks/hooks.mjs', 'tools/hooks/../hooks/hooks.mjs']); } catch (e) { dot = e.message; }
    report(Array.isArray(dot) && JSON.stringify(dot) === JSON.stringify(want), 'entries are normalized: ./x and a/../x name the same file once', JSON.stringify(dot));

    put('tools/tick.mjs', 'const t = await import(`./ticked.mjs`);\nconst v = await import(`./${t}.mjs`);\nexport const tick = t;\n');
    put('tools/ticked.mjs', 'export const ticked = 1;\n');
    let tick = null; try { tick = G.importClosure(root, ['tools/tick.mjs']); } catch (e) { tick = e.message; }
    report(Array.isArray(tick) && JSON.stringify(tick) === JSON.stringify(['tools/tick.mjs', 'tools/ticked.mjs']), 'a backtick import with a plain path is followed; one with ${...} in it is not', JSON.stringify(tick));
  }
} finally { fs.rmSync(root, { recursive: true, force: true }); }

console.log(failed ? `engine-graph-test: FAIL (${failed} failed)` : 'engine-graph-test: ALL PASS');
process.exit(failed ? 1 : 0);
