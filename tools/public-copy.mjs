#!/usr/bin/env node
// A public copy of this project: its tracked files without the private half, after the publish check finds nothing.
// Read-only for the project; writes only the new folder. It never pushes, and the copy carries no git history.
//   node tools/public-copy.mjs <new folder outside the project>
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { publishCheck } from './hooks/publish.mjs';

const dest = process.argv[2];
if (!dest) { console.log('usage: node tools/public-copy.mjs <new folder outside the project>'); process.exit(2); }
const root = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim() || process.cwd();
const to = path.resolve(dest);
if (to === root || to.startsWith(root + path.sep)) { console.log('public copy: the folder must be outside the project.'); process.exit(2); }
if (fs.existsSync(to) && fs.readdirSync(to).length) { console.log('public copy: the folder must be new or empty.'); process.exit(2); }
const r = publishCheck({ root });
if (r.hits.length) { console.log(`public copy: not made. Fix or move each of these first:\n${r.text}`); process.exit(1); }
const files = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).stdout.split('\0').filter(f => f && !/^private\//.test(f));
for (const f of files) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(to, f)); }
console.log(`public copy: ${files.length} file(s) copied to the new folder. It carries no git history; review it before publishing.`);
