// The pages of a prayer in reading order, from its segments: [{ n, seg, chazara, also? }].
// When one part ends on the page where the next part starts (the psalm of Friday ends on p. 90, where הושיענו
// begins), that page is shown once: the entry keeps the first part and lists the next one in "also", so jumping to
// the next part lands on that page. A page met again later (after other pages in between) is shown again.
export function entriesOf(segments) {
  const entries = [];
  segments.forEach((s, k) => s.pages.forEach(n => {
    const prev = entries.at(-1);
    if (prev && prev.n === n && prev.chazara === !!s.chazara) { (prev.also ??= []).push(k); return; }
    entries.push({ n, seg: k, chazara: !!s.chazara });
  }));
  return entries;
}

// Where part k begins in the entries.
export const startOf = (entries, k) => entries.findIndex(e => e.seg === k || e.also?.includes(k));
