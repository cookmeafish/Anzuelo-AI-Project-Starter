// Before and after, for tools/screenshot.mjs: each shot is compared with the last approved shot of the same page, size
// and theme in .cache/gui-review/approved/. The first shot of each becomes the baseline. A page that changed although
// the turn did not touch it is reported (--pages names the touched ones); --approve makes the new pictures the
// baseline. No dependencies: PNGs are read with node's zlib. (Plan gui-testing-gaps, Task 5)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// (8-bit grey, grey+alpha, RGB, RGBA and palette PNGs, not interlaced: what browsers and screenshot tools write)
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let p = 8, width = 0, height = 0, depth = 0, type = 0, inter = 0, pal = null, trns = null; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { width = d.readUInt32BE(0); height = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (kind === 'PLTE') pal = d; else if (kind === 'tRNS') trns = d; else if (kind === 'IDAT') idat.push(d); else if (kind === 'IEND') break;
    p += 12 + len; }
  if (depth !== 8 || inter) throw new Error(`unsupported PNG (bit depth ${depth}${inter ? ', interlaced' : ''})`);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], stride = width * ch, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) { const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) { const a = x >= ch ? px[row + x - ch] : 0, b = y ? px[row - stride + x] : 0, c = x >= ch && y ? px[row - stride + x - ch] : 0, v = raw[src + x];
      const pr = () => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
      px[row + x] = (v + [0, a, b, (a + b) >> 1, f === 4 ? pr() : 0][f]) & 255; } }
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) { const s = i * ch, o = i * 4;
    if (type === 6) px.copy(data, o, s, s + 4); else if (type === 2) { px.copy(data, o, s, s + 3); data[o + 3] = 255; }
    else if (type === 3) { const k = px[s]; pal.copy(data, o, k * 3, k * 3 + 3); data[o + 3] = trns && k < trns.length ? trns[k] : 255; }
    else { data.fill(px[s], o, o + 3); data[o + 3] = type === 4 ? px[s + 1] : 255; } }
  return { width, height, data };
}

// (RGBA in, a PNG out: for tests and fixtures)
export function encodePng(width, height, rgba) {
  const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const chunk = (k, d) => { const l = Buffer.alloc(4), t = Buffer.from(k, 'latin1'), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(Buffer.concat([t, d]))); return Buffer.concat([l, t, d, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(width, 0); ih.writeUInt32BE(height, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height); for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// The share of pixels that differ by more than a small tolerance (anti-aliasing and font smoothing stay quiet).
export function difference(a, b) {
  if (a.width !== b.width || a.height !== b.height) return { size: true, share: 1 };
  let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) > 24 || Math.abs(a.data[i + 1] - b.data[i + 1]) > 24 || Math.abs(a.data[i + 2] - b.data[i + 2]) > 24) n++;
  return { size: false, share: n / (a.width * a.height) };
}

// key: <page>-<w>x<h>-<theme>. Returns { status: new | same | changed | unreadable, warn? }.
export function checkApproved(dir, key, png, { touched = false, approve = false, limit = 0.002 } = {}) {
  const f = path.join(dir, `${key}.png`);
  if (approve || !fs.existsSync(f)) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, png); return { status: approve ? 'approved' : 'new' }; }
  let d; try { d = difference(decodePng(fs.readFileSync(f)), decodePng(png)); } catch (e) { return { status: 'unreadable', warn: `could not compare ${key} with its approved shot: ${e.message}` }; }
  if (!d.size && d.share <= limit) return { status: 'same' };
  const what = d.size ? 'its size changed' : `${(d.share * 100).toFixed(1)}% of its pixels changed`;
  return { status: 'changed', ...(touched ? {} : { warn: `${key} changed since it was approved (${what}), although this turn did not name it as touched: check it, then --approve if the change is right` }) };
}
