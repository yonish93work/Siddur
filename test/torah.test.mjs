// The Torah readings: the timings of every recording fit the text, and the pieces of recordings cover each aliyah.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const DIR = new URL('../data/torah/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, DIR), 'utf8'));
const files = readdirSync(DIR).filter(d => /^\d+$/.test(d)).flatMap(d => readdirSync(new URL(`${d}/`, DIR)).filter(f => /^s?\d+\.json$/.test(f)).map(f => `${d}/${f}`));

test('timings: a pair for every word, never going back within a recording', () => {
  for (const f of files) {
    const j = read(f), n = j.lines.flatMap(l => l[2].flat()).length;
    for (const [c, t] of Object.entries(j.words ?? {})) {
      assert.equal(t.length, n * 2, `${f} ${c}: ${t.length / 2} timings for ${n} words`);
      for (const [, a, b] of j.clips?.[c] ?? [['', 0, n - 1]]) {
        let last = -1;
        for (let i = a; i <= b; i++) if (t[i * 2] >= 0) { assert.ok(t[i * 2] >= last, `${f} ${c}: word ${i} before the one before it`); last = t[i * 2]; }
      }
    }
  }
});

test('pieces of recordings: every word of the aliyah once, in order, and read between the start and the end of its piece', () => {
  for (const f of files) {
    const j = read(f), n = j.lines.flatMap(l => l[2].flat()).length;
    for (const [c, clips] of Object.entries(j.clips ?? {})) {
      let next = 0;
      for (const [file, a, b, from, to] of clips) {
        assert.match(file, /^s?\d+$/); assert.equal(a, next, `${f} ${c}`); assert.ok(b >= a); next = b + 1;
        for (let i = a; i <= b; i++) { const s = j.words[c]?.[i * 2] ?? -1; if (s >= 0) assert.ok(s >= from && (to < 0 || s < to), `${f} ${c}: word ${i} outside its piece`); }
      }
      assert.equal(next, n, `${f} ${c}: the pieces cover ${next} of ${n} words`);
    }
  }
});

test('every reading in the list has a number and a folder of its own, with its own name', () => {
  const list = read('index.json');
  assert.equal(new Set(list.map(p => p.id)).size, list.length);
  for (const p of list.filter(p => p.ready)) assert.equal(read(`${p.id}/info.json`).name, p.name);
});
