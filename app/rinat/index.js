// סידור רינת ישראל, נוסח ספרד (הוצאת מורשת; with the owner's written permission), as another siddur in the app,
// shown like תפילת שלמה (app/book.js): the original pages by the contents of the siddur (data/rinat/contents.json,
// tools/rinat/contents.mjs), its notes covered (data/rinat/days.json, tools/rinat/days.mjs), and what is said on
// which day marked or hidden (a first draft, to be checked by someone versed in nusach Sefard).
// Everything of it is in this folder, data/rinat, tools/rinat and source/rinat-israel.pdf; the app knows it through
// app/siddurim.js and one import line in main.js.
import { bookSiddur, WHEN } from '../book.js';

// The prayers of the weekday: the whole gate, from its first page to the next gate.
const PRAYER = { shacharit: ['ברכות השחר', 'הפרשת תרומות'], mincha: ['אשרי', 'שיר המעלות'], arvit: ['שיר המעלות', 'קריאת שמע שעל המיטה'] };
// Whole pages left out on the days they are not said ([from, to, left out when]). Parts of a page are hidden by
// the boxes of data/rinat/days.json. A first draft, by the instructions printed in the siddur.
const avinu = i => !!(i.ayt || i.fast); // אבינו מלכנו: the Ten Days and the fasts (p. 86)
const DROP = {
  shacharit: [
    [84, 85, i => !!i.noTachanun],                                      // תחנון
    [86, 86, i => !!i.noTachanun && !avinu(i)],                         // נפילת אפיים, and אבינו מלכנו at its foot
    [87, 88, i => !avinu(i)],                                           // אבינו מלכנו
    [89, 92, i => ![1, 4].includes(i.weekday) || !!i.noTachanun],       // the supplications of Monday and Thursday
    [95, 99, i => !WHEN.torah(i)],                                      // the Torah reading
    [106, 106, i => !WHEN.torah(i)],                                    // returning the Torah scroll
  ],
  mincha: [
    [181, 182, i => !!i.noTachanunMincha],
    [183, 183, i => !!i.noTachanunMincha && !avinu(i)],
    [184, 185, i => !avinu(i)],
  ],
};
function plan(prayer, info, list, { sections }) {
  const at = t => list.findIndex(e => e.title.includes(t));
  const [a, b] = PRAYER[prayer];
  const from = list[prayer === 'mincha' ? list.findIndex(e => e.gate.includes('מנחה')) : at(a)].page;
  const out = sections(list, from, list[at(b)].page - 1);
  const drop = (DROP[prayer] ?? []).filter(([, , when]) => info && when(info));
  for (const s of out) s.pages = s.pages.filter(n => !drop.some(([x, y]) => n >= x && n <= y));
  return out.filter(s => s.pages.length);
}

bookSiddur({
  id: 'rinat',
  dir: 'rinat',
  name: 'רינת ישראל',
  nusach: 'נוסח ספרד',
  family: 'ספרד',
  sub: 'נוסח ספרד · הוצאת מורשת',
  credit: 'סידור רינת ישראל, נוסח ספרד, באישור הוצאת מורשת. ההתאמה ליום תיבדק עם בקיא בנוסח.',
  plan,
  // quick access: the parts of this siddur, by their titles in its contents
  tiles: { birkat: 'ברכת המזון', shaar: 'מעין שלוש', derech: 'תפילת הדרך', shma: 'קריאת שמע שעל המיטה', havdalah: 'הבדלה', omer: 'ספירת העומר', levana: 'קידוש לבנה', candles: 'הדלקת נרות חנוכה', shir: 'שיר השירים' },
});
