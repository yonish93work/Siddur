// The quick-access buttons on the home screen: always eight, two rows of four.
// Six are fixed. The other two places are "לימוד" and "מעגל החיים", unless the time brings something more needed:
// a seasonal button takes the place of לימוד first, then of מעגל החיים. When more than two seasonal buttons apply,
// the order below decides (what cannot wait comes first).
//
// d = the halachic day being shown (it begins at sunset). part = 'night' (from sunset to dawn: the night that
// opens d) or 'day'. A night thing (lighting, counting, Havdalah, the moon) is shown on the night itself, and during
// the day before it ("tonight").
import { HDate } from '@hebcal/core';
import { dayInfo } from './calendar.js';

export const FIXED = ['birkat', 'shaar', 'derech', 'shma'];
export const FLEX = ['limud', 'chaim'];
export const LAST = ['compass', 'chok']; // chok: חק לישראל of today (it took the place of 'כל התפילות', now the tab of that name)

// [key, condition], in order of need.
const SEASONAL = [
  // Chanukah lights: on the nights of Chanukah, and on the day before such a night (Friday: lit before Shabbat).
  ['candles', ({ tonight }) => !!tonight.chanukah],
  // Megillat Esther: read on the night and on the day of Purim (Shushan Purim in walled cities).
  ['megillah', ({ info }) => !!info.megillah],
  // Eicha: on Tisha B'Av.
  ['eicha', ({ info }) => info.fast === 'av'],
  // Havdalah: on the night after Shabbat or Yom Tov, when that night is not itself holy (Yom Tov after Shabbat:
  // Havdalah is in the Kiddush, no phone). Also the night after a Tisha B'Av that was put off to Sunday, when
  // Havdalah over wine is said after the fast.
  ['havdalah', ({ tonight, eve }) => !tonight.holy && (tonight.afterShabbat || tonight.afterYomTov || (eve.fast === 'av' && eve.weekday === 0))],
  // Kiddush Levana: on the nights it may be said. Before the Omer: on Motzaei Shabbat (the usual night
  // for it) both may apply with Havdalah, and the Omer count is anyway in the pages of Arvit.
  ['levana', ({ tonight }) => !!tonight.levana && !tonight.holy],
  // Counting the Omer: on its nights (not on Shabbat or Yom Tov, when there is no phone).
  ['omer', ({ tonight }) => !!tonight.omer && !tonight.holy],
  // Ashmorot: the mornings of Selichot.
  ['ashmorot', ({ info }) => !!info.ashmorot && !info.holy],
  // Shir HaShirim: read on Friday, before Shabbat (Yemenite custom), so in the daytime of Friday.
  ['shir', ({ info, part }) => info.erevShabbat && part === 'day' && !info.holy],
];

// All the seasonal buttons that apply, in order of need (for the tests); quickTiles keeps the first two.
export function seasonalTiles(d, part, opts) {
  const info = dayInfo(d, opts);
  const tonight = part === 'night' ? info : dayInfo(new HDate(d.abs() + 1), opts);
  const eve = dayInfo(new HDate(tonight.d.abs() - 1), opts); // the day that ends when tonight begins
  return SEASONAL.filter(([, when]) => when({ info, tonight, eve, part })).map(([key]) => key);
}

export function quickTiles(d, part, opts) {
  const seasonal = seasonalTiles(d, part, opts).slice(0, FLEX.length);
  // The first seasonal button replaces לימוד, the second מעגל החיים. Seasonal buttons come first in the grid, where
  // they are seen; לימוד and מעגל החיים sit before the compass.
  return [...seasonal, ...FIXED, ...FLEX.slice(seasonal.length), ...LAST];
}
