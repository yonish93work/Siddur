// Prints the lines of Tichlal pages (book pages, see book.mjs): y, font size and the text in Hebrew letters.
// The pages use the old Hebrew fonts of תפילת שלמה: each letter an ASCII character, words stored reversed.
// Run: node tools/tichlal/lines.mjs <from> [to]
import { readBook } from './book.mjs';

const ASCII = '`abcdefghijklmnopqrstuvwxyz', HEB = 'אבגדהוזחטיךכלםמןנסעףפץצקרשת';
// The pointed font has some letters of its own (with dagesh, shin/sin dots and the like).
const EXTRA = { A: 'ב', B: 'ג', C: 'ד', D: 'ה', E: 'ו', F: 'ו', G: 'ז', I: 'י', J: 'ך', K: 'ך', L: 'כ', M: 'ל', N: 'ל', O: 'מ', P: 'נ', R: 'פ', S: 'פ', T: 'צ', U: 'ש', V: 'ק', W: 'ש', X: 'ש', Y: 'ת', Z: 'ת', '¥': '', H: 'ט' };
export const toHeb = s => [...s].map(c => (ASCII.includes(c) ? HEB[ASCII.indexOf(c)] : c in EXTRA ? EXTRA[c] : /[\s"'.,:;()*\-0-9]/.test(c) ? c : '')).join('');

export function lines(page) {
  const out = [];
  page.toStructuredText('preserve-whitespace').walk({
    beginLine(bbox) { out.push({ bbox, chars: [] }); },
    onChar(c, origin, font, size, quad) { out.at(-1).chars.push({ c, x: origin[0], size, font: font.getName() }); },
  });
  return out.filter(l => l.chars.some(c => c.c.trim())).map(l => {
    const size = Math.max(...l.chars.map(c => c.size));
    // the words come right to left as stored: reverse each word's letters
    const raw = l.chars.map(c => c.c).join('');
    const text = raw.split(/(\s+)/).map(w => [...toHeb(w)].reverse().join('')).reverse().join('').replace(/\s+/g, ' ').trim();
    return { y0: Math.round(l.bbox[1]), y1: Math.round(l.bbox[3]), x0: Math.round(l.bbox[0]), x1: Math.round(l.bbox[2]), size: Math.round(size * 10) / 10, text };
  });
}

if (process.argv[1]?.endsWith('lines.mjs')) {
  const { pages, contents } = readBook();
  const [a, z = a] = process.argv.slice(2).map(Number);
  for (let n = a; n <= z; n++) {
    const part = contents.filter(c => c.page <= n).at(-1);
    console.log(`=== page ${n} (${part.title}, ${part.path})`);
    for (const l of lines(pages[n - 1].page)) console.log(`${String(l.y0).padStart(4)}-${String(l.y1).padEnd(4)} ${String(l.x0).padStart(3)}-${String(l.x1).padEnd(3)} ${String(l.size).padEnd(5)} ${l.text}`);
  }
}
