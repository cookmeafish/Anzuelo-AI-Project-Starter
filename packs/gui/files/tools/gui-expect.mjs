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

// A press step: {"press": "<key>", "shift": bool, "times": n, "gap": ms} becomes real key events (DevTools
// Input.dispatchKeyEvent), so keyboard flows are tested as a user types them.
const KEYS = { Tab: 9, Enter: 13, Escape: 27, Space: 32, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8, Delete: 46 };
export function keyEvents(s) {
  const key = s.press === 'Space' ? ' ' : s.press, code = KEYS[s.press];
  if (code === undefined) throw new Error(`press: unknown key "${s.press}" (known: ${Object.keys(KEYS).filter(k => k !== ' ').join(', ')})`);
  const base = { key, code: s.press === 'Space' || key === ' ' ? 'Space' : s.press, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: s.shift ? 8 : 0 };
  const out = []; for (let i = 0; i < Math.max(1, Number(s.times) || 1); i++) out.push(key === ' ' || key === 'Enter' ? { type: 'keyDown', ...base, text: key === ' ' ? ' ' : '\r' } : { type: 'rawKeyDown', ...base }, { type: 'keyUp', ...base }); // (a key that types text goes down as keyDown with its text; the rest as rawKeyDown)
  return out;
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
