// The portion of the week: the one read this Shabbat (on a weekday, the coming Shabbat, which is also the reading of
// Monday and Thursday), as named in the list of readings. A week whose Shabbat is a festival gives the next portion.
import { HDate, Sedra, Locale } from '@hebcal/core';

const ALIAS = { 'בא': 'כי אני הכבדתי (בא)', 'מצורע': 'זאת תהיה', 'שלח': 'שלח לך' };
const loose = s => s.replace(/[וי״"'\s]/g, '');
export function thisWeek(list, il, date = new Date()) {
  let d = new HDate(date);
  for (let k = 0; k < 4; k++, d = new HDate(d.abs() + 7)) {
    const r = new Sedra(d.getFullYear(), il).lookup(d);
    if (r.chag) continue;
    const names = r.parsha.map(p => Locale.gettext(p, 'he-x-NoNikud'));
    const want = names.length > 1 ? loose(names.join('-')) : loose(ALIAS[names[0]] ?? names[0]);
    const hit = list.find(p => loose(p.name) === want);
    if (hit) return hit;
  }
  return null;
}
