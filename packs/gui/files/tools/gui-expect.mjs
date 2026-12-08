// Expect steps for saved GUI flows (tools/screenshot.mjs --steps / --flows). A flow fails on a wrong result, not only
// on a missing element. No dependencies.
//   {"expect": "<selector>", "text": "..."}     the first match's trimmed text
//   {"expect": "<selector>", "count": 3}        how many elements match
//   {"expect": "<selector>", "value": "..."}    the first match's value (inputs)
//   {"expect": "<selector>", "visible": true}   whether the first match is shown
//   {"eval": "<js>", "equals": <value>}         a script's result, compared as JSON
// expectExpr(step) is the expression run in the page; judge(step, result) gives null when it matches, else the message
// "expected X, got Y".

const KINDS = ['text', 'count', 'value', 'visible'];
const kindOf = s => KINDS.find(k => k in s);

export function expectExpr(s) {
  if (s.eval !== undefined && 'equals' in s) return `(() => { try { return { got: (${s.eval}) }; } catch (e) { return { threw: String(e && e.message || e) }; } })()`;
  const q = JSON.stringify(String(s.expect)), k = kindOf(s);
  return `(() => { const all = document.querySelectorAll(${q}), e = all[0];
    if (${JSON.stringify(k)} === 'count') return { got: all.length };
    if (!e) return { missing: true };
    if (${JSON.stringify(k)} === 'text') return { got: String(e.textContent || '').trim() };
    if (${JSON.stringify(k)} === 'value') return { got: e.value };
    return { got: !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length) }; })()`;
}

const show = v => JSON.stringify(v);
export function judge(s, r) {
  r = r || {};
  if (s.eval !== undefined && 'equals' in s) return r.threw ? `expect eval threw: ${r.threw}` : show(r.got) === show(s.equals) ? null : `expected ${show(s.equals)}, got ${show(r.got)}`;
  const k = kindOf(s);
  if (!k) return `expect ${s.expect}: say what to check (text, count, value or visible)`;
  if (r.missing) return `expect ${k} ${show(s[k])}: no element matches ${s.expect}`;
  return show(r.got) === show(s[k]) ? null : `${s.expect}: expected ${k} ${show(s[k])}, got ${show(r.got)}`;
}
