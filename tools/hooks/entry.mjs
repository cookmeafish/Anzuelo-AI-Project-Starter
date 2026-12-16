// The hook event entry: reads the event from stdin and dispatches it. Under engine v2, prompt and stop run straight
// from events.mjs (no hooks-main.mjs), and pretool from pretool.mjs (no hooks-main.mjs either: about 13 ms of every tool
// call, plan 1c-5); every other event loads hooks-main.mjs's runEvent with ANZUELO_DISPATCH set, so hooks-main's own
// command block stays skipped and the event runs once. (plan engine-v2-only, 1c-3)
import fs from 'node:fs';
import { startEvent, isV2Event, v2Event } from './events.mjs';

const cmd = process.argv[2] || '';
let data = {};
try { data = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { }
try {
  if (isV2Event(cmd)) await v2Event(cmd, data, startEvent(cmd, data));
  else if (cmd === 'pretool') await (await import('./pretool.mjs')).runPretool(data);
  else {
    globalThis.ANZUELO_DISPATCH = true;
    const H = await import('./hooks-main.mjs');
    await H.runEvent(cmd, data);
  }
} catch (e) {
  process.stderr.write(`[hooks entry ${cmd}] error: ${e && e.stack || e}\n`);
  // (a stop that crashed never ran the rules: block once, visibly, instead of letting the turn end unchecked)
  if (cmd === 'stop' && !data.stop_hook_active)
    process.stdout.write(JSON.stringify({ decision: 'block', reason: `tools/hooks/entry.mjs ${cmd} CRASHED (${e && e.message}): no rule was checked. Fix the hook, run node tools/hooks/selfcheck.mjs, then finish.` }));
  // (every other event exits 1, as an unhandled load error did before this entry: the agent host shows the hook's error
  // to the user. Lesson (review, 2026-12-14): exit 0 here hid a broken engine body, which then checked nothing)
  else process.exit(1);
}
process.exit(0);