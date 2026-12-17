// All the pictures for the app's page in Google Play, into store/:
//   screenshots/*.png   phone screenshots, 1080×1920 (the local app must be running: npm start)
//   feature-graphic.png 1024×500, from tools/store/feature.html
//   icon-512.png        512×512, the app icon saved as a 32-bit PNG (with an alpha channel), as Play asks
// Run: node tools/store/make.mjs            (everything)
//      node tools/store/make.mjs pictures   (only the feature graphic and the icon)
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { run, SHOTS } from './shots.mjs';

const STORE = join(import.meta.dirname, '..', '..', 'store');
const page = f => pathToFileURL(join(import.meta.dirname, f)).href;

if (process.argv[2] !== 'pictures') await run(SHOTS);
await run([
  { name: 'feature-graphic', url: page('feature.html'), width: 1024, height: 500, scale: 1, desktop: true, load: 2500 },
], { out: STORE });

// An RGB picture (8 bits, colour type 2) as RGBA: the same pixels, fully opaque.
function withAlpha(png) {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  if (png[24] !== 8 || png[25] !== 2) throw new Error('expected an 8-bit RGB png');
  const parts = [];
  for (let at = 8; at < png.length;) {
    const len = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = w * 3, out = Buffer.alloc(h * (w * 4 + 1));
  let prev = Buffer.alloc(row);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], line = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let i = 0; i < row; i++) {
      const a = i >= 3 ? line[i - 3] : 0, b = prev[i], c = i >= 3 ? prev[i - 3] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) line.copy(out, y * (w * 4 + 1) + 1 + x * 4, x * 3, x * 3 + 3), out[y * (w * 4 + 1) + 1 + x * 4 + 3] = 255;
    prev = line;
  }
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([png.subarray(0, 8), chunk('IHDR', head), chunk('IDAT', deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
writeFileSync(join(STORE, 'icon-512.png'), withAlpha(readFileSync(join(import.meta.dirname, '..', '..', 'app', 'icons', 'icon-512.png'))));
console.log('saved icon-512');
