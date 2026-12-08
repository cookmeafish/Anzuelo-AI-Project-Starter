#!/usr/bin/env node
// Screenshots for the GUI review loop (gui-review-loop skill; Stop hook REQ: gui-review-loop). No dependencies.
//
// Web pages, local HTML files and dev servers, in Playwright's BUNDLED Chromium over the DevTools protocol:
//   node tools/screenshot.mjs --url http://127.0.0.1:{port}/ --launch "python app.py --port {port}" [options]
//   node tools/screenshot.mjs --file outputs/report.html [options]
//   --launch "<cmd>"           start a throwaway instance first ({port} = a free port); stopped afterwards
//   --sizes 1400x900,390x844   viewports (default: desktop + phone)
//   --themes light,dark        prefers-color-scheme (default: both)
//   --full                     whole page height, not just the viewport
//   --steps flow.json          interactions: [{"click":"#go"},{"type":"#q","text":"hi"},{"wait":500},{"eval":"js"},{"shot":"after-search"}]
//                              keys: {"press":"Tab","shift":false,"times":2,"gap":80} (Tab, Enter, Escape, Space,
//                              arrows, Home, End, PageUp, PageDown, Backspace, Delete), as real key events
//                              checks: {"expect":"#total","text":"3 items"} (or count / value / visible), {"eval":"js","equals":v};
//                              a mismatch prints "FAIL ... expected X, got Y" and the run exits 4 (tools/gui-expect.mjs)
//   --approve                  make this round's shots the approved ones (.cache/gui-review/approved/). Each shot is
//                              compared with its approved one; with --pages, a changed page it does not name is a
//                              WARN (it changed although untouched). --no-compare skips it (tools/gui-compare.mjs)
//   --no-a11y                  skip the accessibility scan (on by default: low contrast, unlabeled inputs, images with
//                              no alt text, nameless buttons and links, as WARN lines; tools/gui-a11y.mjs)
//   --crawl                    try every visible control once (fresh load each), at the first size and theme; dead,
//                              erroring or blanking ones print "FAIL crawl" and the run exits 5; destructive ones
//                              (delete, send, pay, sign out, mail links) are listed, never clicked (tools/gui-crawl.mjs)
//   --flows [docs/checks/flows] every saved flow in the folder, one run each (named after the file). A flow file is a
//                              steps list, or {"page": "<url or file>", "steps": [...]}; without "page" it runs on
//                              --url / --file. --pages a,b runs only the flows named a.json, b.json (the pages touched)
//   --name home                file name prefix (default: page)
//   --settle 700               ms to wait before each shot (default 700)
//   --wait 20000               ms to wait for a launched app (default 20000; 3000 with --window)
// Desktop apps (Windows only): capture a window by its title.
//   node tools/screenshot.mjs --window "My App" [--launch "python gui.py"]
// Output: .cache/gui-review/<timestamp>/<name>-<w>x<h>-<theme>.png. Prints "SCREENSHOT: <path>" per image, "WARN ..."
// per measurable problem (sideways scroll, console errors, broken images, blank page), then a "GUI-SHOT:" summary.
// Then Read every screenshot: the Stop hook checks that you looked at them.
// SAFETY: never drives the installed Chrome or Edge (automating them can trigger failed Windows sign-ins that lock the
// account). Uses Playwright's bundled Chromium (headless shell), a throwaway profile and no OS password store.
// If that browser is missing: npx playwright install chromium-headless-shell
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const has = k => args.includes(k);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const warns = [], shots = [], expectFails = [], crawlFails = [];
const warn = m => { warns.push(m); console.log('WARN ' + m); };

const round = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.join(ROOT, '.cache', 'gui-review', round);
// (rounds older than 14 days go, the newest 10 always stay: no leaks that slow the computer. Lesson (2026-11-12): a
// project kept 106 rounds, 7,623 files)
{ const base = path.dirname(outDir); let all = []; try { all = fs.readdirSync(base).sort().reverse(); } catch { }
  for (const r of all.slice(10)) { try { if (Date.now() - fs.statSync(path.join(base, r)).mtimeMs > 14 * 864e5) fs.rmSync(path.join(base, r), { recursive: true, force: true }); } catch { } } }
fs.mkdirSync(outDir, { recursive: true });
const PAGE = (opt('--name', 'page')).replace(/[^\w.-]+/g, '-'), name = PAGE;

function freePort() {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
}
function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else { try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { } } }
}

function findChromium() {
  const own = process.env.STARTER_CHROMIUM ?? process.env.KS_CHROMIUM; // KS_: the old name, still read for one release
  if (own && fs.existsSync(own)) return own;
  const bases = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'), path.join(os.homedir(), '.cache', 'ms-playwright')].filter(Boolean);
  const exes = [
    ['chromium_headless_shell-', ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell']],
    ['chromium-', ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']]
  ];
  for (const base of bases) {
    let dirs = []; try { dirs = fs.readdirSync(base); } catch { continue; }
    for (const [prefix, rels] of exes) {
      for (const d of dirs.filter(d => d.startsWith(prefix)).sort().reverse()) {
        for (const r of rels) { const p = path.join(base, d, r); if (fs.existsSync(p)) return p; }
      }
    }
  }
  return null;
}

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.wait = new Map(); this.handlers = []; }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => res();
      this.ws.onerror = e => rej(new Error('DevTools connection failed: ' + (e.message || e.type)));
      this.ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id && this.wait.has(m.id)) { const { res, rej } = this.wait.get(m.id); this.wait.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
        else if (m.method) for (const h of this.handlers) h(m);
      };
    });
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.wait.set(id, { res, rej })); }
  once(method, ms = 15000) {
    return new Promise(res => {
      const t = setTimeout(() => { this.handlers = this.handlers.filter(x => x !== h); res(null); }, ms);
      const h = m => { if (m.method === method) { clearTimeout(t); this.handlers = this.handlers.filter(x => x !== h); res(m.params); } };
      this.handlers.push(h);
    });
  }
}

async function webShots(target, steps = [], name = PAGE) {
  const exe = findChromium();
  if (!exe) {
    console.log('ERROR no bundled Chromium found. Install it once with: npx playwright install chromium-headless-shell');
    console.log('       (never point this tool at the installed Chrome or Edge: automating it can lock the Windows account)');
    process.exit(2);
  }
  if (/\\(Google|Microsoft)\\(Chrome|Edge)\\Application\\/i.test(exe)) { console.log('ERROR refusing to drive installed Chrome/Edge: ' + exe); process.exit(2); }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-shot-'));
  const browser = spawn(exe, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--password-store=basic', '--use-mock-keychain', '--disable-sync', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-features=Translate,MediaRouter,OptimizationHints', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let errText = ''; browser.stderr.on('data', d => { if (errText.length < 20000) errText += d; });
  const blockedFile = path.join(ROOT, '.cache', 'gui-review', 'blocked-on-owner.txt');
  try {
    let port = null;
    for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0]; } catch { } }
    // (Ubuntu 23.10 and later: AppArmor blocks the unprivileged user namespaces Chromium's sandbox needs, and it cannot
    // start. One plain line with the fix, which changes the system and so needs the owner's OK; a marker tells the end
    // check to ask for an honest line, not new screenshots each turn. Oversight, 2026-11-23: two projects stuck on it)
    if (!port && process.platform === 'linux' && (/No usable sandbox|setuid sandbox|Failed to move to new namespace|user namespace/i.test(errText) || (() => { try { return fs.readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim() === '1'; } catch { return false; } })())) {
      const prof = `abi <abi/4.0>,\ninclude <tunables/global>\nprofile anzuelo-chromium "${exe}" flags=(unconfined) {\n  userns,\n}\n`;
      const fix = `printf '${prof.replace(/\n/g, '\\n')}' | sudo tee /etc/apparmor.d/anzuelo-chromium >/dev/null && sudo apparmor_parser -r /etc/apparmor.d/anzuelo-chromium`;
      const line = `BLOCKED-ON-OWNER: Chromium can't start here: Ubuntu's AppArmor blocks the user namespaces its sandbox needs. The fix allows only this Chromium (it changes the system, so it needs the owner's OK): ${fix}`;
      try { fs.mkdirSync(path.dirname(blockedFile), { recursive: true }); fs.writeFileSync(blockedFile, line + '\n'); } catch { }
      console.log(line); killTree(browser); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { } process.exit(3);
    }
    if (!port) throw new Error(`Chromium did not start (no DevToolsActivePort)${errText.trim() ? `: ${errText.trim().split('\n').pop().slice(0, 200)}` : ''}`);
    try { fs.rmSync(blockedFile, { force: true }); } catch { }
    const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const c = new CDP(tab.webSocketDebuggerUrl);
    await c.open();
    const consoleErrors = []; let requests = 0;
    c.handlers.push(m => {
      if (m.method === 'Network.requestWillBeSent') requests++;
      if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails?.exception?.description?.split('\n')[0] || m.params.exceptionDetails?.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') consoleErrors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`.trim());
    });
    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', ...(has('--crawl') ? ['Network.enable'] : [])].map(x => c.send(x)));
    const sizes = opt('--sizes', '1400x900,390x844').split(',').map(s => s.trim().split('x').map(Number));
    const themes = opt('--themes', 'light,dark').split(',').map(s => s.trim());
    const settle = Number(opt('--settle', '700'));

    const capture = async (label, w, h, theme) => {
      const m = await c.send('Runtime.evaluate', { returnByValue: true, expression:
        `({sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight,
           broken: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src).slice(0, 3),
           text: (document.body && document.body.innerText || '').trim().length})` });
      const v = m.result.value || {};
      const tag = `${label} ${w}x${h} ${theme}`;
      if (v.sw > w + 1 || v.iw > w + 1) warn(`sideways scroll at ${tag}: content ${Math.max(v.sw, v.iw)}px wide in a ${w}px viewport`);
      if (v.broken?.length) warn(`broken image(s) at ${tag}: ${v.broken.join(', ')}`);
      if (!v.text) warn(`blank page (no visible text) at ${tag}`);
      let clip;
      if (has('--full')) { const H = Math.min(v.sh || h, 8000); await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: H, deviceScaleFactor: 1, mobile: w < 600 }); clip = undefined; }
      const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: has('--full'), ...(clip ? { clip } : {}) });
      if (has('--full')) await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      const file = path.join(outDir, `${label}-${w}x${h}-${theme}.png`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      shots.push(file);
      // (before and after: compared with the last approved shot; a changed page --pages does not name is a WARN. tools/gui-compare.mjs)
      if (!has('--no-compare')) { let P = null; try { P = await import('./gui-compare.mjs'); } catch { }
        if (P) { const pages = opt('--pages', ''), touched = !pages || pages.split(',').some(p => label === p.trim() || label.startsWith(`${p.trim()}-`));
          const r = P.checkApproved(path.join(ROOT, '.cache', 'gui-review', 'approved'), `${label}-${w}x${h}-${theme}`, Buffer.from(data, 'base64'), { touched, approve: has('--approve') });
          if (r.warn) warn(r.warn); else if (r.status === 'changed') console.log(`CHANGED since approved: ${label} ${w}x${h} ${theme} (--approve once it is right)`); } }
      console.log('SCREENSHOT: ' + path.relative(ROOT, file).split(path.sep).join('/'));
    };

    for (const [w, h] of sizes) {
      for (const theme of themes) {
        await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
        await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
        const loaded = c.once('Page.loadEventFired');
        const nav = await c.send('Page.navigate', { url: target });
        if (nav.errorText) { warn(`could not load ${target}: ${nav.errorText}`); continue; }
        await loaded; await sleep(settle);
        await capture(name, w, h, theme);
        // (the accessibility scan, at the first size in each theme: contrast differs by theme. tools/gui-a11y.mjs)
        if (!has('--no-a11y') && w === sizes[0][0] && h === sizes[0][1]) { let A = null; try { A = await import('./gui-a11y.mjs'); } catch { }
          if (A) { const raw = (await c.send('Runtime.evaluate', { returnByValue: true, expression: A.scanExpr }))?.result?.value; for (const f of A.findings(raw).slice(0, 15)) warn(`a11y (${name}, ${theme}): ${f}`); } }
        for (const s of steps) {
          const q = JSON.stringify(s.click || s.type || '');
          if (s.click) { const r = await c.send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const e = document.querySelector(${q}); if (!e) return false; e.scrollIntoView({block:'center'}); e.click(); return true; })()` }); if (!r.result.value) warn(`step click: no element ${s.click}`); }
          if (s.type) { const r = await c.send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const e = document.querySelector(${q}); if (!e) return false; e.focus(); e.value = ${JSON.stringify(s.text || '')}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); return true; })()` }); if (!r.result.value) warn(`step type: no element ${s.type}`); }
          // (a press step: real key events, for keyboard flows. tools/gui-expect.mjs)
          if (s.press) { const { keyEvents } = await import('./gui-expect.mjs'); let evs = []; try { evs = keyEvents(s); } catch (e) { expectFails.push(e.message); console.log(`FAIL ${name}: ${e.message}`); }
            for (let k = 0; k < evs.length; k++) { await c.send('Input.dispatchKeyEvent', evs[k]); if (k % 2) await sleep(s.gap ?? 80); } await sleep(s.wait || 200); if (s.shot) await capture(`${name}-${String(s.shot).replace(/[^\w.-]+/g, '-')}`, w, h, theme); continue; }
          // (an expect step fails the flow on a wrong result, naming what it wanted and got: tools/gui-expect.mjs)
          // (loaded on first use: a copy of this tool without gui-expect.mjs still takes screenshots)
          if (s.expect !== undefined || 'equals' in s) { const { expectExpr, judge } = await import('./gui-expect.mjs'); const r = await c.send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expectExpr(s) }), bad = judge(s, r.result?.value);
            if (bad) { expectFails.push(bad); console.log(`FAIL ${name} ${w}x${h} ${theme}: ${bad}`); } await sleep(s.wait || 0); continue; }
          if (s.eval) { const r = await c.send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: s.eval }); if (r.exceptionDetails) warn(`step eval threw: ${r.exceptionDetails.exception?.description?.split('\n')[0]}`); else if (r.result.value !== undefined) console.log(`EVAL ${JSON.stringify(r.result.value).slice(0, 300)}`); }
          await sleep(s.wait || 300);
          if (s.shot) await capture(`${name}-${String(s.shot).replace(/[^\w.-]+/g, '-')}`, w, h, theme);
        }
        // --crawl: every safe control, once each from a fresh load, at the first size and theme (tools/gui-crawl.mjs)
        if (has('--crawl') && w === sizes[0][0] && h === sizes[0][1] && theme === themes[0]) {
          const G = await import('./gui-crawl.mjs'), ev = async e => (await c.send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: e }))?.result?.value;
          const fresh = async () => { const l = c.once('Page.loadEventFired'); await c.send('Page.navigate', { url: target }); await l; await sleep(settle); };
          await fresh(); const ctls = (await ev(G.listExpr)) || [], res = { works: 0, dead: 0, error: 0, blank: 0, skipped: 0 };
          for (const ctl of ctls.slice(0, 200)) {
            if (G.isDestructive(ctl)) { res.skipped++; console.log(`CRAWL skipped (destructive) ${ctl.tag} "${ctl.text}"`); continue; }
            await fresh(); await ev(G.listExpr); const before = await ev(G.stateExpr), e0 = consoleErrors.length, r0 = requests;
            const act = (await ev(G.actExpr(ctl.i))) || {}; await sleep(500);
            // (a click that navigates can end the page mid-read: read again once it has loaded)
            const after = (await ev(G.stateExpr)) || (await sleep(1000), await ev(G.stateExpr)) || { url: '(navigated)', sig: '', blank: false };
            const v = G.classify(ctl, before, after, consoleErrors.slice(e0), requests - r0, act); res[v.result]++;
            if (v.result !== 'works') { crawlFails.push(`${name}: ${v.result} ${ctl.tag} "${ctl.text}"`); console.log(`FAIL crawl ${name}: ${v.result}: ${ctl.tag} "${ctl.text}": ${v.why}`); }
          }
          console.log(`CRAWL: ${ctls.length} control(s) on ${name}: ${res.works} work, ${res.dead} dead, ${res.error} with errors, ${res.blank} blank the page, ${res.skipped} skipped as destructive`);
        }
      }
    }
    for (const e of [...new Set(consoleErrors)].slice(0, 10)) warn(`console error: ${String(e).slice(0, 300)}`);
    c.ws.close();
  } finally {
    killTree(browser);
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
  }
}

// Contact sheets: the round's shots in a captioned grid, up to 8 per sheet (_sheet-1.png, ...), in the same bundled
// Chromium. One sheet is read instead of eight images; a single shot is opened full size only to check a detail.
// Lesson, efficiency trials: 228 screenshot reads in one round of 12 projects, about 10 million characters of context.
async function contactSheets(files) {
  const exe = findChromium();
  if (!exe || files.length < 3) return [];
  const out = [];
  for (let i = 0; i < files.length; i += 8) {
    const group = files.slice(i, i + 8), n = out.length + 1;
    // (a wide shot takes half the row, a phone-width one a quarter, so text stays readable at the sheet's scale)
    const wide = f => { const m = /-(\d+)x\d+-[^-]+\.png$/.exec(path.basename(f)); return !m || Number(m[1]) >= 700; };
    const cells = group.map(f => `<figure class="${wide(f) ? 'w' : 'p'}"><img src="${pathToFileURL(f).href}"><figcaption>${path.basename(f)}</figcaption></figure>`).join('');
    const html = path.join(outDir, `_sheet-${n}.html`);
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:13px sans-serif;background:#888}main{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:6px;align-items:start}` +
      `figure{margin:0;background:#fff;padding:3px}.w{grid-column:span 2}img{width:100%;display:block}figcaption{padding-top:3px;word-break:break-all}</style><main>${cells}</main>`);
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-sheet-'));
    const browser = spawn(exe, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--password-store=basic',
      '--use-mock-keychain', '--disable-sync', '--disable-extensions', '--allow-file-access-from-files', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
    try {
      let port = null;
      for (let k = 0; k < 100 && !port; k++) { await sleep(100); try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0]; } catch { } }
      if (!port) break;
      const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
      const c = new CDP(tab.webSocketDebuggerUrl);
      await c.open(); await c.send('Page.enable');
      await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
      const loaded = c.once('Page.loadEventFired');
      await c.send('Page.navigate', { url: pathToFileURL(html).href }); await loaded; await sleep(400);
      const h = (await c.send('Runtime.evaluate', { returnByValue: true, expression: 'Math.ceil(document.querySelector("main").getBoundingClientRect().height)' })).result.value || 1000;
      await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: Math.min(h, 4000), deviceScaleFactor: 1, mobile: false });
      const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      const file = path.join(outDir, `_sheet-${n}.png`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      out.push(file);
      c.ws.close();
    } catch (e) { warn(`contact sheet ${n} failed: ${e.message}`); } finally { killTree(browser); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { } try { fs.rmSync(html, { force: true }); } catch { } }
  }
  return out;
}
function windowShot(title) {
  if (process.platform !== 'win32') { console.log('ERROR --window capture is Windows-only here; use --url for web UIs'); process.exit(2); }
  const file = path.join(outDir, `${name}-window.png`);
  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class KsWin {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  public struct RECT { public int L, T, R, B; }
}
"@
[KsWin]::SetProcessDPIAware() | Out-Null
$p = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like ('*' + $env:STARTER_TITLE + '*') } | Select-Object -First 1
if (-not $p) { Write-Output 'NOWINDOW'; exit 3 }
$h = $p.MainWindowHandle
if ([KsWin]::IsIconic($h)) { [KsWin]::ShowWindow($h, 9) | Out-Null; Start-Sleep -Milliseconds 400 }
$r = New-Object KsWin+RECT; [KsWin]::GetWindowRect($h, [ref]$r) | Out-Null
$w = $r.R - $r.L; $hh = $r.B - $r.T
$bmp = New-Object System.Drawing.Bitmap $w, $hh
$g = [System.Drawing.Graphics]::FromImage($bmp); $dc = $g.GetHdc()
[KsWin]::PrintWindow($h, $dc, 2) | Out-Null
$g.ReleaseHdc($dc); $g.Dispose()
$bmp.Save($env:STARTER_OUT, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
Write-Output ("OK " + $p.MainWindowTitle + " " + $w + "x" + $hh)
`;
  const psFile = path.join(os.tmpdir(), `starter-winshot-${process.pid}.ps1`);
  fs.writeFileSync(psFile, ps);
  let out = '';
  for (let i = 0; i < 20; i++) {
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psFile], { encoding: 'utf8', windowsHide: true, env: { ...process.env, STARTER_TITLE: title, STARTER_OUT: file } });
    out = (r.stdout || '') + (r.stderr || '');
    if (/^OK /m.test(out)) break;
    if (!/NOWINDOW/.test(out)) break;
    spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},500)'], { windowsHide: true });
  }
  try { fs.unlinkSync(psFile); } catch { }
  if (!/^OK /m.test(out)) { warn(`no window titled like "${title}" could be captured: ${out.trim().slice(0, 300)}`); return; }
  console.log(out.trim().split(/\r?\n/).pop().replace(/^OK/, 'WINDOW'));
  shots.push(file);
  console.log('SCREENSHOT: ' + path.relative(ROOT, file).split(path.sep).join('/'));
}

async function waitForUrl(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const r = await fetch(url); if (r.status < 500) return true; } catch { } await sleep(300); }
  return false;
}

let app = null;
try {
  const port = await freePort();
  const sub = s => s && s.replaceAll('{port}', String(port));
  const launch = sub(opt('--launch'));
  if (launch) {
    // a throwaway instance on a free port, never the user's running one
    app = spawn(launch, { shell: true, cwd: ROOT, stdio: 'ignore', detached: process.platform !== 'win32' }); // window shown on purpose: the app being screenshotted
    console.log(`LAUNCHED ${launch} (pid ${app.pid})`);
  }
  if (opt('--window')) {
    if (launch) await sleep(Number(opt('--wait', '3000')));
    windowShot(opt('--window'));
  } else {
    const target = opt('--file') ? pathToFileURL(path.resolve(opt('--file'))).href : sub(opt('--url'));
    if (!target && !has('--flows')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 25).join('\n')); process.exit(1); }
    if (launch && /^https?:/.test(target) && !(await waitForUrl(target, Number(opt('--wait', '20000'))))) warn(`${target} did not answer within the wait time`);
    // Saved flows (docs/checks/flows/<page>.json): the review loop reruns every flow of the pages it touched, so a fix to
    // one screen can't quietly break a click path saved earlier. Lesson: a flow checked once was never run again.
    if (has('--flows')) {
      const dir = path.resolve(ROOT, opt('--flows', 'docs/checks/flows'));
      const only = opt('--pages') ? opt('--pages').split(',').map(x => x.trim().replace(/\.json$/, '')) : null;
      const flows = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(f => f.endsWith('.json') && (!only || only.includes(f.slice(0, -5))));
      if (!flows.length) warn(`no saved flows in ${path.relative(ROOT, dir) || dir}${only ? ` for ${only.join(', ')}` : ''}`);
      for (const f of flows) {
        let flow; try { flow = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { warn(`flow ${f} is not valid JSON: ${e.message}`); continue; }
        const steps = Array.isArray(flow) ? flow : flow.steps || [];
        const page = !Array.isArray(flow) && flow.page ? (/^https?:/.test(sub(flow.page)) ? sub(flow.page) : pathToFileURL(path.resolve(ROOT, flow.page)).href) : target;
        if (!page) { warn(`flow ${f} has no "page" and no --url / --file was given`); continue; }
        console.log(`FLOW: ${f}`);
        await webShots(page, steps, f.slice(0, -5).replace(/[^\w.-]+/g, '-'));
      }
    } else await webShots(target, opt('--steps') ? JSON.parse(fs.readFileSync(path.resolve(opt('--steps')), 'utf8')) : []);
  }
} catch (e) {
  warn(`screenshot run failed: ${e.message}`);
} finally {
  killTree(app);
}
const sheets = has('--no-sheet') ? [] : await contactSheets(shots).catch(() => []);
for (const s of sheets) console.log('SHEET: ' + path.relative(ROOT, s).split(path.sep).join('/'));
console.log(`GUI-SHOT: ${shots.length} screenshot(s), ${warns.length} warning(s)${expectFails.length ? `, ${expectFails.length} failed expectation(s)` : ''}${sheets.length ? `, ${sheets.length} contact sheet(s)` : ''} in ${path.relative(ROOT, outDir).split(path.sep).join('/')}`);
console.log(!shots.length ? '' : sheets.length
  ? 'NEXT: Read the contact sheet(s) above (each shows up to 8 screenshots, captioned), open a single screenshot full size only to check a detail, list what is wrong (docs/checks/visual-review.md), fix, and run this again until a full round finds nothing.'
  : 'NEXT: Read every screenshot above, list what is wrong (docs/checks/visual-review.md), fix, and run this again until a full round finds nothing.');
process.exit(expectFails.length ? 4 : crawlFails.length ? 5 : shots.length ? 0 : 1); // (4: a flow's expectation failed; 5: the crawl found a dead, erroring or blanking control)
