// The control crawl for tools/screenshot.mjs --crawl: every visible button, link, menu item, tab, checkbox and input is
// tried once, from a fresh load of the page, and judged by what happened. Destructive controls (delete, send, pay,
// sign out, mail links...) are listed and never clicked. No dependencies.
// Results: works (navigates, changes the page, sends a request, takes text), dead (nothing happened), error (it threw),
// blank (it left an empty page), skipped (destructive).

// (English and Spanish words for actions that lose data, reach other people, spend money or end the session)
const DESTRUCTIVE = /\b(delete|remove|erase|destroy|discard|wipe|clear all|reset|send|submit|post|publish|share|invite|pay|buy|purchase|checkout|check out|order|subscribe|unsubscribe|cancel (?:subscription|account|order)|sign ?out|log ?out|deactivate|close account|borrar|eliminar|quitar|descartar|enviar|publicar|compartir|pagar|comprar|pedido|suscribir|cerrar sesi[oó]n|salir)\b/i;

export function isDestructive(c) {
  if (/^(mailto|tel|sms):/i.test(c.href || '')) return true;
  if (c.type === 'submit' && !c.text) return true;
  return DESTRUCTIVE.test(`${c.text || ''} ${c.label || ''}`);
}

// In the page: mark and list the visible controls (the marks let each be found again after a reload).
export const listExpr = `(() => {
  const sel = 'a[href], button, summary, select, textarea, input:not([type=hidden]), [role=button], [role=link], [role=menuitem], [role=tab], [role=checkbox], [role=switch]';
  const seen = new Set(), out = [];
  for (const e of document.querySelectorAll(sel)) {
    if (seen.has(e) || e.disabled) continue; seen.add(e);
    const r = e.getBoundingClientRect(); if (!r.width && !r.height) continue;
    const i = out.length; e.setAttribute('data-crawl', String(i));
    const text = (e.getAttribute('aria-label') || e.innerText || e.value || e.title || e.placeholder || e.name || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
    out.push({ i, tag: e.tagName.toLowerCase(), type: (e.type || '').toLowerCase(), role: e.getAttribute('role') || '', text, href: e.getAttribute('href') || '' });
  }
  return out; })()`;

// In the page: the state compared before and after (address, a fingerprint of the content, whether it is blank).
export const stateExpr = `(() => { const t = document.body ? document.body.innerText : '', h = document.body ? document.body.innerHTML : '';
  let x = 0; for (let k = 0; k < h.length; k++) x = (x * 31 + h.charCodeAt(k)) | 0;
  return { url: location.href, sig: h.length + ':' + x, blank: !t.trim() && !document.querySelector('img, svg, canvas, video') }; })()`;

// In the page: use control i once (the list's own index, after a fresh load lists the page again).
export const actExpr = i => `(() => { const e = document.querySelector('[data-crawl="${Number(i)}"]'); if (!e) return { found: false };
  e.scrollIntoView({ block: 'center' }); const tag = e.tagName.toLowerCase(), type = (e.type || '').toLowerCase();
  if ((tag === 'input' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'range', 'color'].includes(type)) || tag === 'textarea') {
    e.focus(); e.value = type === 'number' ? '3' : type === 'email' ? 'sample@example.com' : 'sample';
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    return { found: true, accepted: e.value !== '' }; }
  if (tag === 'select') { if (e.options.length > 1) e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); return { found: true, accepted: true }; }
  e.click(); return { found: true }; })()`;

// What happened: before and after states, the errors and the requests seen in between.
export function classify(c, before, after, errors = [], requests = 0, act = {}) {
  if (isDestructive(c)) return { result: 'skipped', why: 'destructive: listed, not clicked' };
  if (act.found === false) return { result: 'dead', why: 'it disappeared before it could be used' };
  if (errors.length) return { result: 'error', why: String(errors[0]).slice(0, 200) };
  if (after.blank && !before.blank) return { result: 'blank', why: 'the page went blank' };
  if (before.url !== after.url) return { result: 'works', why: 'navigates' };
  if (before.sig !== after.sig) return { result: 'works', why: 'changes the page' };
  if (requests) return { result: 'works', why: 'sends a request' };
  if (act.accepted) return { result: 'works', why: 'takes input' };
  return { result: 'dead', why: 'nothing happened' };
}
