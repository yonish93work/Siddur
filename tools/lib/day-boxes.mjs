// Finds the passages of a siddur page that are said only on some days, from the instructions printed before them
// ("בעשרת ימי תשובה מוסיפים:", "בקיץ:", "בחנוכה מוסיפים:"...). Used for the Tichlal (tools/tichlal/days.mjs) and
// רינת ישראל (tools/rinat/days.mjs), whose pages are set alike: the instruction in small letters, the addition
// after it in letters smaller than the prayer itself.
//
// lines: [{ y0, y1, x0, x1, size, text }] of a page. The result: [{ next: true if on the following page, r, when, what }]

// Lines into rows (lines that share their height), each row with its runs of instruction words joined.
export function rowsOf(ls, SMALL) {
  const rows = [];
  for (const l of [...ls].sort((a, b) => a.y0 - b.y0)) {
    const mid = (l.y0 + l.y1) / 2;
    const row = rows.find(r => mid > r.y0 && mid < r.y1);
    if (row) { row.lines.push(l); row.y0 = Math.min(row.y0, l.y0); row.y1 = Math.max(row.y1, l.y1); } else rows.push({ y0: l.y0, y1: l.y1, lines: [l] });
  }
  for (const r of rows) {
    r.lines.sort((a, b) => b.x1 - a.x1);
    r.runs = [];
    for (const l of r.lines) {
      const last = r.runs.at(-1);
      if (l.size <= SMALL && last?.small && last.x0 - l.x1 < 16) { last.text += ` ${l.text}`; last.x0 = l.x0; } else r.runs.push({ small: l.size <= SMALL, text: l.text, x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1 });
    }
  }
  return rows.sort((a, b) => a.y0 - b.y0);
}
// An instruction's words, without the brackets and stops around it (some come out of the PDF turned around).
export const clean = t => t.replace(/[()]/g, '').replace(/^[\u0591-\u05C7.:,\s]+/, '').replace(/[.:,\s]+$/, '').trim();

// opts: { SMALL, BIG: the size of the prayer's own text, DAYS: [[pattern, when or fn(text), what]], SUB (the lines of
//         יעלה ויבוא), col: [left, right] of the text column, gap: the largest gap inside a passage, nextRows(),
//         stop: a line that ends a passage (a title), seps: upright lines between columns [[x, y0, y1]] }
export function findBlocks(rows, opts) {
  const { SMALL, BIG, DAYS, SUB = [], col: [L, R], gap = 16, H } = opts;
  const mid = (L + R) / 2;
  const isDay = x => x.small && DAYS.some(([re]) => re.test(clean(x.text)));
  // The size of a row's prayer text, in a column: leaving out a large first word (a drop cap, "וּבְכֵן.") and the
  // small name of God beside יהו.
  const bodySize = (row, col) => {
    const ls = row.lines.filter(l => l.x1 > col[0] && l.x0 < col[1] && !/^יאהדונהי/.test(l.text) && l.text.trim());
    const caps = ls.filter(l => l.size >= BIG && l.x1 - l.x0 < 120 && ls.length > 1 && ls.some(o => o !== l && o.size < l.size - 4));
    const rest = ls.filter(l => !caps.includes(l));
    return rest.length ? Math.max(...rest.map(l => l.size)) : 0;
  };
  const inCol = (row, col) => row.lines.some(l => l.x1 > col[0] + 2 && l.x0 < col[1] - 2 && l.text.trim());
  const out = [];
  const box = (r, when, what, next = false) => out.push({ next, r: r.map(v => Math.round(v)), when, what });
  rows.forEach((row, k) => {
    for (const run of row.runs) {
      if (!run.small) continue;
      const text = clean(run.text);
      const day = DAYS.find(([re]) => re.test(text));
      if (!day) continue;
      // A word said instead of another inside a line of the prayer ("(בעשי"ת: כהם)" in עלינו): not a passage of its own.
      if (!opts.seps?.length && row.lines.filter(l => l.size >= BIG).reduce((a, l) => a + l.x1 - l.x0, 0) > 100) continue;
      // An instruction about the Torah reading (the reading itself is in its own part): only its own lines.
      const onlyWords = /ספר תורה/.test(text);
      // Its column: a half when another day stands beside it on the same line (summer and winter, Chanukah and Purim).
      // Or, where the siddur draws a line between them (opts.seps: [[x, y0, y1]]), between those lines.
      const pair = row.runs.find(x => x !== run && isDay(x));
      const c = (run.x0 + run.x1) / 2;
      const seps = (opts.seps ?? []).filter(([x, a, b]) => a < row.y1 + 30 && b > row.y0 - 6 && x > L + 10 && x < R - 10);
      const sepEnd = seps.length ? Math.max(...seps.map(x => x[2])) : null;
      const col = seps.length ? [Math.max(L, ...seps.filter(x => x[0] < c).map(x => x[0] - 1.5)), Math.min(R, ...seps.filter(x => x[0] > c).map(x => x[0] + 1.5))] // (with the line itself)
        : !pair ? [L, R] : run.x0 > pair.x0 ? [mid - 10, R] : [L, mid + 8];
      let y1 = row.y1, j = k + 1;
      // the lines after it, while they are the smaller text of an addition
      for (; j < rows.length; j++) {
        const r = rows[j];
        if (!inCol(r, col)) continue;
        if (r.y0 - y1 > gap || (sepEnd !== null && r.y0 > sepEnd + 2)) break;
        if (opts.stop && r.lines.some(l => opts.stop.test(clean(l.text)))) break; // the title of the next blessing
        if (r.runs.some(x => isDay(x) && x.x1 > col[0] && x.x0 < col[1])) break;
        // (side by side, the words under the label belong to it whatever their size: "בקיץ: מוריד הטל")
        if ((bodySize(r, col) >= BIG && !((pair || seps.length) && j === k + 1)) || (onlyWords && !r.lines.some(l => l.size <= SMALL))) break;
        y1 = r.y1;
      }
      const cont = j >= rows.length && y1 > H - 40;
      const blockText = rows.slice(k, j).flatMap(r => r.lines.filter(l => l.x1 > col[0] && l.x0 < col[1]).map(l => l.text)).join(' ');
      const when = typeof day[1] === 'function' ? day[1](blockText) : day[1];
      const y0 = row.y0 - 3;
      // יעלה ויבוא: the line of each day inside it
      const subs = [];
      if (when === 'yaale') {
        for (const r of rows.slice(k + 1, j)) for (const x of r.runs) {
          const s = x.small && SUB.find(([re]) => re.test(clean(x.text)));
          if (s) subs.push({ y0: r.y0 - 2, s, k: rows.indexOf(r) });
        }
        subs.forEach((s, m) => {
          let end = rows[s.k].y1;
          for (const r of rows.slice(s.k + 1, j)) { if ((subs[m + 1] && r.y0 >= subs[m + 1].y0) || r.lines.some(l => l.x0 < L + 36 && l.size > SMALL)) break; end = r.y1; }
          s.y1 = end + 2;
        });
      }
      if (!subs.length) box([col[0], y0, col[1], y1 + 3], when, day[2]);
      else {
        let from = y0;
        for (const s of subs) { if (s.y0 > from + 4) box([col[0], from, col[1], s.y0], when, day[2]); box([col[0], s.y0, col[1], s.y1], s.s[1], s.s[2]); from = s.y1; }
        box([col[0], from, col[1], y1 + 3], when, day[2]);
      }
      // An addition that goes on over the page: its smaller lines at the top of the next page.
      const nrows = cont && opts.nextRows?.();
      if (nrows) {
        let e = null;
        for (const r of nrows) {
          if (e !== null && r.y0 - e > gap) break;
          if (bodySize(r, col) >= BIG || r.lines.every(l => l.size <= SMALL + 3)) break;
          e = r.y1;
          if (r.runs.some(x => x.small && /^וממשיך/.test(clean(x.text)))) break;
        }
        if (e !== null) box([col[0], Math.max(0, nrows[0].y0 - 6), col[1], e + 3], when, day[2], true);
      }
    }
  });
  return out;
}
