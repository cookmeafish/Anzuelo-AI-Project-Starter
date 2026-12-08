// A built-in accessibility scan for tools/screenshot.mjs (each page, each theme): text contrast by the WCAG 2 formula,
// inputs with no label, images with no alt text, buttons and links with no name. No dependencies: the page sends the
// raw colors and labels (scanExpr), and findings() judges them. It catches the common, measurable failures only;
// keyboard order and what a screen reader says still need a person (frontend-design skill, section E).
// (Built in rather than axe-core: no new dependency to download and vet for the cases that matter most. Plan
// gui-testing-gaps, Task 4)

export const scanExpr = `(() => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return (r.width || r.height) && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = e => { let n = e.tagName.toLowerCase(); if (e.id) return n + '#' + e.id; if (e.getAttribute('src')) return n + '[src="' + e.getAttribute('src').slice(0, 60) + '"]'; if (e.className && typeof e.className === 'string') return n + '.' + e.className.trim().split(/\\s+/)[0]; return n; };
  const bgOf = e => { for (let x = e; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (b && !/rgba\\(.*,\\s*0\\)$|transparent/.test(b)) return b; } return 'rgb(255, 255, 255)'; };
  const texts = [], seen = new Set();
  const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT); let t;
  while ((t = w.nextNode()) && texts.length < 300) { const e = t.parentElement, s = t.textContent.trim(); if (!e || !s || seen.has(e) || !vis(e) || /^(script|style|noscript)$/i.test(e.tagName)) continue; seen.add(e);
    const cs = getComputedStyle(e); texts.push({ text: s.slice(0, 60), fg: cs.color, bg: bgOf(e), size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) || 400 }); }
  const labelled = e => e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || e.closest('label') || (e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]'));
  const unlabeled = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea')].filter(e => vis(e) && !labelled(e)).map(name);
  const noAlt = [...document.querySelectorAll('img')].filter(e => vis(e) && !e.hasAttribute('alt') && e.getAttribute('role') !== 'presentation').map(name);
  const noName = [...document.querySelectorAll('button, a[href], [role=button], [role=link]')].filter(e => vis(e) && !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title && !e.querySelector('img[alt]:not([alt=""])')).map(name);
  return { texts, unlabeled, noAlt, noName }; })()`;

const rgb = s => { const m = String(s).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
const lum = ({ r, g, b }) => { const l = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b); };
// (a transparent background reads as white; a partly transparent color is blended onto its background)
const solid = (c, under) => c.a >= 1 ? c : { r: c.r * c.a + under.r * (1 - c.a), g: c.g * c.a + under.g * (1 - c.a), b: c.b * c.a + under.b * (1 - c.a), a: 1 };
export function contrast(fg, bg) {
  const white = { r: 255, g: 255, b: 255, a: 1 }, b = solid(rgb(bg) || white, white), f = solid(rgb(fg) || { r: 0, g: 0, b: 0, a: 1 }, b);
  const [x, y] = [lum(f), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}

export function findings(raw = {}) {
  const out = [];
  for (const t of raw.texts || []) { const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700), need = large ? 3 : 4.5, r = contrast(t.fg, t.bg);
    if (r < need) out.push(`low contrast: "${t.text}" is ${r.toFixed(1)}:1, needs ${need}:1 (${t.fg} on ${t.bg})`); }
  for (const e of raw.unlabeled || []) out.push(`no label: ${e} has no label a screen reader can read (a <label>, aria-label or title)`);
  for (const e of raw.noAlt || []) out.push(`no alt text: ${e} (alt="" if it is decoration)`);
  for (const e of raw.noName || []) out.push(`no name: ${e} has no text, aria-label or title, so it is announced as nothing`);
  return out;
}
