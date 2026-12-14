// Does a file drive the installed Chrome or Edge? Code: a launch at the installed browser (executablePath, channel
// "chrome" or "msedge", CHROME_BIN, the real profile's User Data folder, --no-sandbox; and chrome.exe or msedge.exe outside
// a bundled chrome-win folder, or a system browser path, in a file that starts a process or a browser). JSON is data: only
// a setting key that launches it counts, never text that mentions a browser. Playwright's own bundled Chromium
// (chromium.launch() with none of these) is allowed.
// Oversight, 2026-12-13: a course bank's text was flagged; a script launching the installed Chrome must stay flagged.
// A browser's path or program name is only a name until something runs it: in a shell, batch or PowerShell script it is a
// command, so it counts there; in JS, TS or Python it counts only when the file also starts a process or a browser.
// Lesson (2026-12-14, an upgrade round): a test listing system browser paths that a job checker must refuse failed the
// audit, though nothing in it launched anything.
const LAUNCH_SETTINGS = [/executablePath\s*[:=]/, /channel\s*:\s*['"](chrome|msedge)['"]/, /CHROME_BIN/,
  /(Google|Microsoft)[\\/]+(Chrome|Edge)[\\/]+User Data/, /--no-sandbox/];
const BROWSER_NAMES = [/(?<!chrome-win(64)?[\\/])\b(chrome|msedge)\.exe/, /\/usr\/bin\/(google-chrome|chromium|microsoft-edge)/,
  /\/Applications\/(Google Chrome|Microsoft Edge|Chromium)\.app/];
const any = rs => new RegExp(rs.map(r => r.source).join('|'), 'i');
const SETTINGS = any(LAUNCH_SETTINGS), NAMES = any(BROWSER_NAMES);
// starting a process or a browser: Node's child_process calls, a browser library's launch, Python's subprocess, os.system,
// os.startfile or the exec family, Selenium's webdriver
const STARTS = /\b(spawn|spawnSync|exec|execSync|execFile|execFileSync|execa|fork)\s*\(|\.launch(Persistent\w*)?\s*\(|\bsubprocess\b|\bPopen\b|\bos\.(system|startfile|exec\w*|spawn\w*)\b|\bwebdriver\b/;
const SHELL = /\.(sh|bash|zsh|bat|cmd|ps1)$/i;
const JSON_KEYS = /"(executablePath|CHROME_BIN)"\s*:|"channel"\s*:\s*"(chrome|msedge)"|"--no-sandbox"|"--user-data-dir=[^"]*(Chrome|Edge)[\\/]+User Data/i;

export const drivesInstalledBrowser = (file, text) => {
  const t = String(text || '');
  if (/\.json$/i.test(file)) return JSON_KEYS.test(t);
  return SETTINGS.test(t) || (NAMES.test(t) && (SHELL.test(file) || STARTS.test(t)));
};
