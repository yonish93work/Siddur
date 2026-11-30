// Passages printed in the siddur that belong only to some days, outside the additions of the Amida (those are in
// highlights.js). On a day they are not said, the reader hides them (setting "מה שלא אומרים היום").
// Also printed instructions the app already follows by itself (which page to go to, which days to skip a psalm):
// they are hidden on every day.
// page '@n' = PDF page n; boxes [left, top, right, bottom] in PDF points. Measured from the text positions of the
// 2026 PDF on 2026-11-30; the page numbers in the comments are the printed ones.
import { occasionPsalms } from './prayers.js';

const W = (top, bottom) => [62, top, 533, bottom]; // the full width, with the frames of boxed passages
const ayt = i => !!i.ayt;
const never = () => false;

export const CONDITIONAL = [
  // ---- the Ten Days of Repentance
  // "(בעשי"ת לעילא לעילא מכל)" in each Kaddish: in the margin or inside the line
  ...[['@29', [[300, 312, 467, 337]]], ['@46', [[22, 372, 69, 457]]], ['@73', [[527, 665, 575, 749]]],
    ['@85', [[70, 642, 170, 666], [425, 683, 525, 707]]], ['@91', [[527, 332, 575, 417]]], ['@95', [[527, 349, 575, 434]]],
    ['@101', [[70, 396, 118, 421], [376, 434, 525, 459]]], ['@112', [[264, 316, 381, 339]]], ['@115', [[527, 368, 575, 453]]],
    ['@120', [[22, 678, 69, 763]]], ['@136', [[312, 369, 492, 394]]], ['@144', [[70, 125, 211, 150], [482.5, 167, 525, 192]]],
    ['@150', [[22, 317, 69, 401]]], ['@160', [[22, 521, 69, 605]]], ['@163', [[326, 379, 491, 404]]],
    ['@165', [[70, 197, 111, 219], [393, 235, 525, 258]]], ['@167', [[262, 477, 378.8, 499]]],
  ].map(([page, rects]) => ({ page, rects, when: ayt, what: 'לעילא לעילא מכל' })),
  { page: '@33', rects: [[70, 394, 526, 421]], when: ayt, what: 'יהוה הוא האלהים (p. 35)' },
  { page: '@34', rects: [W(226, 800)], when: ayt, what: 'the piyyut שופט כל הארץ (p. 36)' },
  { page: '@45', rects: [W(522, 775)], when: ayt, what: 'שיר המעלות ממעמקים (p. 46)' },
  { page: '@69', rects: [W(44, 278)], when: ayt, what: 'the end of אבינו מלכנו (p. 68)' },

  // ---- other days
  { page: '@35', rects: [W(722, 800)], when: i => !!i.cholHamoed, what: 'Chol Hamoed in ברוך שאמר (p. 37)' },
  { page: '@116', rects: [W(770, 801)], when: i => !!i.fast && i.fast !== 'av', what: '"on a public fast say the Akeida" (p. 105)' },
  { page: '@100', rects: [W(460, 542)], when: i => occasionPsalms(i).length > 0, what: 'psalm of the occasion: instruction (p. 90)' },
  { page: '@160', rects: [W(196, 256)], when: i => !!i.megillah, what: 'Purim night: instruction (p. 148)' },
  { page: '@160', rects: [[20, 256, 533, 800]], when: i => !!(i.afterShabbat || i.megillah), what: 'Motzaei Shabbat: Kaddish, שובה, ויהי נועם (p. 148)' },
  // Birkat Hamazon, על הניסים (pp. 209-210)
  { page: '@225', rects: [W(550, 616)], when: i => !!(i.chanukah || i.purim), what: 'על הניסים: instruction' },
  { page: '@225', rects: [W(617, 795)], when: i => !!i.chanukah, what: 'על הניסים for Chanukah' },
  { page: '@226', rects: [W(70, 264)], when: i => !!i.chanukah, what: 'על הניסים for Chanukah, end' },
  { page: '@226', rects: [W(266, 516)], when: i => !!i.purim, what: 'על הניסים for Purim' },

  // ---- instructions the app follows by itself: hidden on every day
  { page: '@67', rects: [W(680, 805)], when: never, what: 'which page comes next on which day (p. 66)' },
  { page: '@69', rects: [W(386, 497), W(503, 541)], when: never, what: 'the list of days without Tachanun, and "Mon/Thu: p. 72" (p. 68)' },
  { page: '@92', rects: [[64, 500, 531, 521]], when: never, what: '"on a day without Tachanun skip this psalm" (p. 82)' },
  { page: '@96', rects: [[64, 70, 531, 90]], when: never, what: '"on a day without Tachanun skip this psalm" (p. 86)' },
];

// For one day: the boxes to hide, and the boxes said today that must stay in view (an addition in the margin is not
// covered as a side note). idx turns '@n' into the PDF page number; pages = the PDF pages being shown.
export function dayBoxes(info, idx, pages) {
  const hide = new Map(), keep = new Map();
  const add = (map, n, rects) => map.set(n, [...(map.get(n) ?? []), ...rects]);
  for (const c of CONDITIONAL) {
    const n = idx.first(c.page);
    if (!pages.has(n)) continue;
    add(c.when(info) ? keep : hide, n, c.rects);
  }
  return { hide, keep };
}
