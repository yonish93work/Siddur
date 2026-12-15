// The Tichlal (תכלאל, נוסח בלדי) as a siddur in the app: the pages of the site מן חקנא (minhagane.com, with the
// builder's written permission), shown like תפילת שלמה (app/book.js). The book is the site's parts joined in order
// (tools/tichlal/book.mjs -> data/tichlal); what is said on which day: whole parts here, and the boxes on the page
// found from the printed instructions (tools/tichlal/days.mjs -> data/tichlal/days.json). A first draft, not yet
// checked by a Baladi rav.
// Everything of it is in this folder, data/tichlal and tools/tichlal; the app knows it through app/siddurim.js and
// one import line in main.js.
import { bookSiddur, WHEN, range } from '../book.js';

// The parts of each prayer, in order: [part (its path on the site), said today? (info, prayer)]
const always = () => true;
const PRAYERS = {
  shacharit: [
    ['shachrit/1', always], ['shachrit/2', i => !!i.ayt], ['shachrit/3', always], ['shachrit/4', always],
    ['shachrit/5', always], ['shachrit/6', always], ['shachrit/7', always], ['shachrit/8', always],
    // Hallel: half on Rosh Chodesh and in Chol HaMoed Pesach, whole on Chanukah and in Chol HaMoed Sukkot
    ['roshchodesh/4', i => !!(i.roshChodesh || i.cholHamoed === 'pesach') && !i.chanukah],
    ['chanuka/8', i => !!(i.chanukah || i.cholHamoed === 'sukkot')],
    ['shachrit/9', WHEN.tachanun],
    ['shachrit/10', WHEN.torah],
    ['shachrit/11', always],
    ['roshchodesh/5', i => !!i.roshChodesh],
    ['shachrit/12', always], ['shachrit/13', always],
  ],
  mincha: [['mincha/1', always], ['mincha/2', always], ['mincha/3', always], ['mincha/4', always], ['mincha/5', always], ['mincha/6', always]],
  arvit: [
    ['arvit/1', i => !!i.roshChodesh],
    ['arvit/2', always], ['arvit/3', always], ['arvit/4', always], ['arvit/5', always],
    ['arvit/6', i => !!i.afterShabbat],
    ['arvit/7', always], ['arvit/8', always],
    ['arvit/9', i => !!i.omer],
    ['motze/4', i => !!(i.afterShabbat || i.afterYomTov)],
  ],
};

function plan(prayer, info, list, { endOf }) {
  const segments = [];
  for (const [path, said] of PRAYERS[prayer]) {
    const k = list.findIndex(e => e.path === path);
    if (k < 0 || !said(info, prayer)) continue;
    segments.push({ title: list[k].title, why: '', pages: range(list[k].page, endOf(k)) });
  }
  return segments;
}

bookSiddur({
  id: 'tichlal',
  dir: 'tichlal',
  name: 'תכלאל',
  nusach: 'נוסח בלדי',
  family: 'תימן',
  sub: 'נוסח בלדי · מתוך אתר מן חקנא',
  credit: 'דפי התכלאל מאתר "מן חקנא" (minhagane.com), באישור בונה האתר. ההתאמה ליום (מה שמסומן ומה שמוסתר) היא טיוטה, ועדיין לא נבדקה בידי בקיא במנהג בלדי.',
  plan,
  tiles: {
    birkat: 'mikbatz/4', shaar: 'mikbatz/5', derech: 'mikbatz/1', shma: 'arvit/11', havdalah: 'motze/4', candles: 'chanuka/10',
    omer: 'arvit/9', levana: 'arvit/10', ashmorot: 'ashmurot/1', megillah: 'ester/1', eicha: 'av/1',
  },
  groups: { chaim: 'ברכות ותפילות', limud: 'אשמורות' },
});
