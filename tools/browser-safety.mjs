// Does a file drive the installed Chrome or Edge? Code: a launch at the installed browser (executablePath, channel
// "chrome" or "msedge", CHROME_BIN, chrome.exe or msedge.exe outside a bundled chrome-win folder, a system browser path,
// the real profile's User Data folder, --no-sandbox). JSON is data: only a setting key that launches it counts, never
// text that mentions a browser. Playwright's own bundled Chromium (chromium.launch() with none of these) is allowed.
// Oversight, 2026-12-13: a course bank's text was flagged; a script launching the installed Chrome must stay flagged.
const CODE = new RegExp([
  /executablePath\s*[:=]/, /channel\s*:\s*['"](chrome|msedge)['"]/, /CHROME_BIN/, /(?<!chrome-win(64)?[\\/])\b(chrome|msedge)\.exe/,
  /\/usr\/bin\/(google-chrome|chromium|microsoft-edge)/, /\/Applications\/(Google Chrome|Microsoft Edge|Chromium)\.app/,
  /(Google|Microsoft)[\\/]+(Chrome|Edge)[\\/]+User Data/, /--no-sandbox/,
].map(r => r.source).join('|'), 'i');
const JSON_KEYS = /"(executablePath|CHROME_BIN)"\s*:|"channel"\s*:\s*"(chrome|msedge)"|"--no-sandbox"|"--user-data-dir=[^"]*(Chrome|Edge)[\\/]+User Data/i;

export const drivesInstalledBrowser = (file, text) => (/\.json$/i.test(file) ? JSON_KEYS : CODE).test(String(text || ''));
