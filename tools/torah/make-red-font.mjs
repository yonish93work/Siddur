// Makes "Keter YG" with the stop te'amim (טעמים מעמידים) drawn in red: app/torah/fonts/KeterYG-Red.ttf.
// The red is part of the glyph of the te'am (an OpenType colour table, COLR/CPAL), so only the te'am is red, and
// the nikud under or over the same letter keeps its place and its colour. Nothing else in the font changes.
// Run: node tools/torah/make-red-font.mjs                       (Keter YG → app/torah/fonts/KeterYG-Red.ttf)
//      node tools/torah/make-red-font.mjs <font> <out>         (any TrueType / OpenType / WOFF font)
//      node tools/torah/make-red-font.mjs <font> <out> 059C,059E 17130c   (other marks, another colour)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../../app/torah/fonts/', import.meta.url));
// The te'amim that are always a stop in the text of "מן חקנא" (checked over all the portions by verify.mjs).
// Geresh (U+059C) is a stop only on some words: those are coloured by the page instead.
export const RED = [0x0591, 0x0592, 0x0593, 0x0594, 0x0595, 0x0597, 0x059B, 0x059E, 0x05A0, 0x05A1];
// A fifth argument "hide=05D1" makes those letters fully transparent (a helper font that draws only its marks).
const [, , , , marksArg, colorArg, hideArg] = process.argv;
const HIDE = hideArg?.startsWith('hide=') ? hideArg.slice(5).split(',').map(h => parseInt(h, 16)) : [];
const MARKS = marksArg ? marksArg.split(',').map(h => parseInt(h, 16)) : RED;
const hex = colorArg ?? 'd0021b'; // #d0021b, the red of the site
const COLOR = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));

const [inPath = join(DIR, 'KeterYG-Medium.ttf'), outPath = join(DIR, 'KeterYG-Red.ttf')] = process.argv.slice(2);
// a WOFF font is unpacked to a plain one first
function sfnt(b) {
  if (b.toString('latin1', 0, 4) !== 'wOFF') return b;
  const n = b.readUInt16BE(12), flavor = b.readUInt32BE(4), dir = [];
  for (let i = 0; i < n; i++) { const o = 44 + i * 20; dir.push({ tag: b.toString('latin1', o, o + 4), off: b.readUInt32BE(o + 4), comp: b.readUInt32BE(o + 8), orig: b.readUInt32BE(o + 12) }); }
  const head = Buffer.alloc(12 + n * 16); head.writeUInt32BE(flavor, 0); head.writeUInt16BE(n, 4);
  let off = head.length; const parts = [head];
  dir.forEach((t, i) => {
    const raw = b.subarray(t.off, t.off + t.comp), data = t.comp < t.orig ? inflateSync(raw) : Buffer.from(raw);
    head.write(t.tag, 12 + i * 16, 'latin1'); head.writeUInt32BE(off, 12 + i * 16 + 8); head.writeUInt32BE(data.length, 12 + i * 16 + 12);
    const pad = Buffer.alloc((4 - (data.length % 4)) % 4); parts.push(data, pad); off += data.length + pad.length;
  });
  return Buffer.concat(parts);
}
const src = sfnt(readFileSync(inPath));
const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
const tag = o => String.fromCharCode(src[o], src[o + 1], src[o + 2], src[o + 3]);
const n = dv.getUint16(4);
const tables = [];
for (let i = 0; i < n; i++) { const o = 12 + i * 16; tables.push({ tag: tag(o), data: src.subarray(dv.getUint32(o + 8), dv.getUint32(o + 8) + dv.getUint32(o + 12)) }); }
if (tables.some(t => t.tag === 'COLR')) throw new Error('the font already has colours');

// ---- the glyph of each te'am, from the cmap (format 4, Unicode BMP)
function glyphOf(cp) {
  const cmap = tables.find(t => t.tag === 'cmap').data, c = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  for (let i = 0; i < c.getUint16(2); i++) {
    const pid = c.getUint16(4 + i * 8), eid = c.getUint16(6 + i * 8), off = c.getUint32(8 + i * 8);
    if (pid !== 3 || eid !== 1 || c.getUint16(off) !== 4) continue;
    const segX2 = c.getUint16(off + 6), ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = c.getUint16(ends + s * 2), start = c.getUint16(starts + s * 2);
      if (cp < start || cp > end) continue;
      const delta = c.getInt16(deltas + s * 2), ro = c.getUint16(ranges + s * 2);
      if (!ro) return (cp + delta) & 0xffff;
      const g = c.getUint16(ranges + s * 2 + ro + (cp - start) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
  }
  return 0;
}
const marks = [...new Set(MARKS.map(glyphOf).filter(Boolean))];
if (marks.length !== MARKS.length) console.warn(`note: the font has ${marks.length} of the ${MARKS.length} marks`);
// each coloured glyph with its colour: 0 = the colour given, 1 = transparent (the hidden letters)
const colours = new Map([...marks.map(g => [g, 0]), ...HIDE.map(glyphOf).filter(Boolean).map(g => [g, 1])]);
const glyphs = [...colours.keys()].sort((a, b) => a - b);

// ---- COLR version 0: each red glyph is drawn as itself, in colour 0 of the palette
const colr = Buffer.alloc(14 + glyphs.length * 6 + glyphs.length * 4);
colr.writeUInt16BE(0, 0); colr.writeUInt16BE(glyphs.length, 2); colr.writeUInt32BE(14, 4);
colr.writeUInt32BE(14 + glyphs.length * 6, 8); colr.writeUInt16BE(glyphs.length, 12);
glyphs.forEach((g, k) => {
  colr.writeUInt16BE(g, 14 + k * 6); colr.writeUInt16BE(k, 16 + k * 6); colr.writeUInt16BE(1, 18 + k * 6);
  const l = 14 + glyphs.length * 6 + k * 4; colr.writeUInt16BE(g, l); colr.writeUInt16BE(colours.get(g), l + 2);
});
// ---- CPAL version 0: one palette of two colours (stored blue, green, red, alpha): the colour, and transparent
const cpal = Buffer.alloc(14 + 8);
cpal.writeUInt16BE(0, 0); cpal.writeUInt16BE(2, 2); cpal.writeUInt16BE(1, 4); cpal.writeUInt16BE(2, 6); cpal.writeUInt32BE(14, 8); cpal.writeUInt16BE(0, 12);
cpal[14] = COLOR[2]; cpal[15] = COLOR[1]; cpal[16] = COLOR[0]; cpal[17] = 0xff; // cpal[18..21] = 0: transparent

// ---- write the font again with the two new tables (sorted by tag, 4-byte aligned, with checksums)
tables.push({ tag: 'COLR', data: colr }, { tag: 'CPAL', data: cpal });
tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));
const sum = b => { let s = 0; const p = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
const N = tables.length, head = Buffer.alloc(12 + N * 16);
head.writeUInt32BE(dv.getUint32(0), 0); head.writeUInt16BE(N, 4);
let es = 0; while (2 ** (es + 1) <= N) es++;
head.writeUInt16BE(2 ** es * 16, 6); head.writeUInt16BE(es, 8); head.writeUInt16BE(N * 16 - 2 ** es * 16, 10);
let off = head.length; const parts = [head];
tables.forEach((t, i) => {
  let data = Buffer.from(t.data);
  if (t.tag === 'head') { data = Buffer.from(data); data.writeUInt32BE(0, 8); t.data = data; } // checkSumAdjustment, set below
  const o = 12 + i * 16;
  head.write(t.tag, o, 'latin1'); head.writeUInt32BE(sum(data), o + 4); head.writeUInt32BE(off, o + 8); head.writeUInt32BE(data.length, o + 12);
  const pad = Buffer.alloc((4 - (data.length % 4)) % 4);
  parts.push(data, pad); off += data.length + pad.length;
});
const out = Buffer.concat(parts);
const headAt = out.readUInt32BE(12 + tables.findIndex(t => t.tag === 'head') * 16 + 8);
out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, headAt + 8);
writeFileSync(outPath, out);
console.log(`${outPath.split(/[\\/]/).pop()}: ${marks.length} marks coloured${HIDE.length ? `, ${HIDE.length} letters hidden` : ''}`);
