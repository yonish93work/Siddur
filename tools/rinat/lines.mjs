// Prints the lines of pages of סידור רינת ישראל: y, x, font size and text.  Run: node tools/rinat/lines.mjs <from> [to]
import { readFileSync } from 'node:fs';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';

export const doc = mupdf.Document.openDocument(readFileSync(new URL('../../source/rinat-israel.pdf', import.meta.url)), 'application/pdf');
export function lines(n) {
  const out = [];
  doc.loadPage(n - 1).toStructuredText('preserve-whitespace').walk({
    beginLine(bbox) { out.push({ bbox, chars: [] }); },
    onChar(c, origin, font, size) { out.at(-1).chars.push({ c, size, font: font.getName() }); },
  });
  return out.filter(l => l.chars.some(c => c.c.trim())).map(l => ({
    y0: Math.round(l.bbox[1]), y1: Math.round(l.bbox[3]), x0: Math.round(l.bbox[0]), x1: Math.round(l.bbox[2]),
    // (the size of its letters: a stray point at the start of a line is sometimes set in another size)
    size: Math.round(Math.max(...(l.chars.some(c => /\p{L}/u.test(c.c)) ? l.chars.filter(c => /\p{L}/u.test(c.c)) : l.chars).map(c => c.size)) * 10) / 10, font: l.chars[0].font,
    text: l.chars.map(c => c.c).join('').replace(/\s+/g, ' ').trim(),
  }));
}
if (process.argv[1]?.endsWith('lines.mjs')) {
  const [a, z = a] = process.argv.slice(2).map(Number);
  for (let n = a; n <= z; n++) {
    console.log(`=== page ${n}`);
    for (const l of lines(n)) console.log(`${String(l.y0).padStart(4)}-${String(l.y1).padEnd(4)} ${String(l.x0).padStart(3)}-${String(l.x1).padEnd(3)} ${String(l.size).padEnd(5)} ${l.font.slice(0, 14).padEnd(14)} ${l.text.slice(0, 70)}`);
  }
}
