// חק לישראל: every portion has its seven days and plain markup, and every day of five years finds its portion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HDate, Sedra, Locale } from '@hebcal/core';
import { chokToday, DAYS } from '../app/chok/index.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/chok/${f}`, import.meta.url), 'utf8'));
const { list } = read('index.json');

test('54 portions, each with ראשון to שישי and ליל שישי, and only the markup the screen knows', () => {
  assert.equal(list.length, 54);
  for (const p of list) {
    const book = read(`${p.id}.json`);
    const slots = book.days.map(d => DAYS.findIndex(n => d.name.endsWith(n)));
    assert.deepEqual(slots, [0, 1, 2, 3, 4, 5, 6], p.name);
    for (const d of book.days) for (const part of d.parts) {
      assert.ok(part.html.length > 20, `${d.name} ${part.title}: empty`);
      assert.doesNotMatch(part.html, /<(?!\/?(b|br|big|span)\b)|style=|<script|on\w+=/i, `${d.name} ${part.title}`);
    }
  }
});

test('every day of five years: the portion of the coming Shabbat (the first of two joined), and the right day', () => {
  for (const il of [true, false]) {
    for (let t = Date.UTC(2026, 0, 1, 9); t < Date.UTC(2031, 0, 1); t += 864e5) {
      const date = new Date(t), { id, slot } = chokToday(list, il, date);
      const day = date.getDay();
      assert.equal(slot, day === 6 ? 0 : day === 5 ? 6 : day, date.toISOString());
      // The portion is the one read on the coming Shabbat (or after a festival Shabbat, the next one read).
      let d = new HDate(day === 6 ? new Date(t + 864e5) : date), r;
      for (let k = 0; k < 4; k++, d = new HDate(d.abs() + 7)) { r = new Sedra(d.getFullYear(), il).lookup(d); if (!r.chag) break; }
      assert.equal(list.find(p => p.id === id).name, Locale.gettext(r.parsha[0], 'he-x-NoNikud'), date.toISOString());
    }
  }
});

test('the targum: no words stuck together (the spaces lost in the source were put back, tools/chok/targum.mjs)', () => {
  let words = 0;
  for (const p of list) for (const d of read(`${p.id}.json`).days) for (const part of d.parts) for (const m of part.html.matchAll(/<span class="tg">([^<]*)<\/span>/g)) {
    for (const w of m[1].split(/\s+/)) {
      words++;
      assert.doesNotMatch(w.replace(/[^א-ת]/g, ''), /[םןךףץ][א-ת]/, `${p.name} ${d.name}: "${w}"`); // a final letter ends a word
    }
    assert.doesNotMatch(m[1], /פפפ|ססס/, `${p.name} ${d.name}: a section mark`);
  }
  assert.ok(words > 100000, words);
  // The verse the owner found (Genesis 48:7, ויחי, Tuesday).
  const v = read('12.json').days[2].parts[0].html.normalize('NFC'); // the same order of vowel marks on both sides
  for (const w of ['עָלַי רָחֵל', 'בְּעוֹד כְּרוּבָא', 'וּקְבָרִתַּהּ תַּמָּן', 'בֵּית לָחֶם']) assert.ok(v.includes(w.normalize('NFC')), w);
});

test('the verses between the parts (app/chok/between.js): every part of the book has its kind, in the right order', async () => {
  const { kindOf, between } = await import('../app/chok/between.js');
  for (const p of list) for (const d of read(`${p.id}.json`).days) {
    const titles = d.parts.map(x => x.title);
    // the Torah first (on the Fridays of נצבים, וילך, האזינו and וזאת הברכה the book has no Torah: the Mishnah first)
    assert.ok(kindOf(titles[0]) === 'torah' || (d.name.endsWith('יום שישי') && kindOf(titles[0]) === 'mishna'), `${p.name} ${d.name}`);
    for (const t of titles) if (/^(נביאים|הפטרת|כתובים|משנה|גמרא)/.test(t)) assert.ok(kindOf(t), t);
    assert.match(between(titles, 0)[0].label, /^פתיחה ל(תורה|משנה)$/);
  }
  const day = ['תורה', 'נביאים · מלכים א · פרק ב', 'כתובים · משלי · פרק יא', 'משנה יבמות פרק יב', 'גמרא יבמות', 'זוהר', 'הלכה פסוקה', 'מוסר'];
  assert.deepEqual(between(day, 2).map(v => v.label), ['חתימה לנביאים', 'פתיחה לכתובים']);
  assert.match(between(day, 2)[1].text, /^אַשְׁרֵי אָדָם/); // משלי
  assert.match(between(['תורה', 'נביאים', 'כתובים · תהילים · פרק ה'], 2)[1].text, /^לְכוּ נְרַנְּנָה/); // תהלים
  assert.deepEqual(between(day, 4).map(v => v.label), ['חתימה למשנה', 'פתיחה לגמרא והלכה']);
  assert.deepEqual(between(day, 5), []); // after the Gemara: nothing
});
