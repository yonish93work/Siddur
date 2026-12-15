// וזאת הברכה (511): which words each recording reads, and when.
// The recordings on the site are divided otherwise than its text: file 1 reads only the first half of the first aliyah,
// file 2 the other half, and so on, and the site's own timings press the whole text into them, so the word being read
// ran ahead of the chazan. Here each recording is laid, by its sound, on those of the other chazanim (אמיר צברי's
// timings are right), and what comes out is written to data/torah/511: the timings ("words") and the pieces of recordings
// that make up each aliyah ("clips": [file, first word, last word, from, to], tenths of a second, to = -1: to its end).
// הרב זכריה יצחק stops after each verse (by the sound, it is not the text: probably the targum), so something else is
// allowed between verses. Recordings on which the comparisons do not agree get no timings: no marker rather than a wrong one.
//
// Run: node tools/torah/times.mjs <folder with the recordings as 511-<file>-<chazan, _ for none>.pcm>
// (raw 16-bit mono at 16 kHz; they were made with decodeAudioData in a browser, since no decoder is installed here).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const DIR = fileURLToPath(new URL('../../data/torah/511/', import.meta.url)), PCM = process.argv[2];
const SR = 16000, HOP = 800, WIN = 1024; // a frame every 50 ms
// ---- the sound: 12 cepstral values and their change, for the frames that are not silence
const NM = 26, NC = 13; const mel = f => 1127 * Math.log(1 + f / 700), imel = m => 700 * (Math.exp(m / 1127) - 1);
const fb = (() => { const a = mel(100), b = mel(6000), p = Array.from({ length: NM + 2 }, (_, i) => imel(a + (b - a) * i / (NM + 1)) / SR * WIN); return Array.from({ length: NM }, (_, m) => { const r = []; for (let k = Math.ceil(p[m]); k < p[m + 2]; k++) r.push([k, k < p[m + 1] ? (k - p[m]) / (p[m + 1] - p[m]) : (p[m + 2] - k) / (p[m + 2] - p[m + 1])]); return r; }); })();
const win = Float64Array.from({ length: WIN }, (_, i) => .54 - .46 * Math.cos(2 * Math.PI * i / WIN));
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), x = i + k, y = x + l / 2, tr = re[y] * c - im[y] * s, ti = re[y] * s + im[y] * c; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; } } }
const cache = {};
function feats(name) { if (cache[name]) return cache[name];
  const b = readFileSync(`${PCM}/${name}.pcm`), x = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), n = Math.max(0, Math.floor((x.length - WIN) / HOP)), M = [], E = new Float64Array(n);
  for (let t = 0; t < n; t++) { const re = new Float64Array(WIN), im = new Float64Array(WIN); let e = 0; for (let i = 0; i < WIN; i++) { const v = x[t * HOP + i] / 32768, u = t * HOP + i ? v - .97 * x[t * HOP + i - 1] / 32768 : v; e += v * v; re[i] = u * win[i]; } E[t] = 10 * Math.log10(e / WIN + 1e-10); fft(re, im); const lm = fb.map(f => Math.log(f.reduce((s, [k, w]) => s + w * (re[k] ** 2 + im[k] ** 2), 0) + 1e-8)); M.push(Array.from({ length: NC - 1 }, (_, c) => lm.reduce((s, v, m) => s + v * Math.cos(Math.PI * (c + 1) * (m + .5) / NM), 0))); }
  const so = [...E].sort((a, b) => a - b), lo = so[Math.floor(n * .05)], hi = so[Math.floor(n * .9)], th = Math.max(lo + 6, hi - 28); const keep = []; for (let t = 0; t < n; t++) if (E[t] > th) keep.push(t);
  const mu = M[0].map((_, c) => keep.reduce((s, t) => s + M[t][c], 0) / keep.length), sd = M[0].map((_, c) => Math.sqrt(keep.reduce((s, t) => s + (M[t][c] - mu[c]) ** 2, 0) / keep.length) + 1e-6);
  const D = 24, F = new Float32Array(keep.length * D); const N = M.map(r => r.map((v, c) => (v - mu[c]) / sd[c]));
  keep.forEach((t, i) => { const p = N[Math.max(0, t - 2)], q = N[Math.min(n - 1, t + 2)]; let s = 0; for (let c = 0; c < 12; c++) { const a = N[t][c], d = (q[c] - p[c]) * .6; F[i * D + c] = a; F[i * D + 12 + c] = d; s += a * a + d * d; } s = Math.sqrt(s) || 1; for (let c = 0; c < D; c++) F[i * D + c] /= s; });
  return cache[name] = { F, D, keep: Float64Array.from(keep, t => (t + .5) * HOP / SR), n: keep.length, dur: x.length / SR };
}
// ---- laying one recording on another
// rec laid on words w0..w1 of ref, whole; between verses (and at the end) the recording may hold something else (filler)
function fit(ref, rec, w0, w1, ends, { pen = .12, fill = .62, tail = true } = {}) {
  const D = ref.D, idx = []; for (let i = 0; i < ref.n; i++) { if (ref.W[i] < w0 || ref.W[i] >= w1 + 1) continue; const w = Math.floor(ref.W[i]); if (idx.length) { const p = Math.floor(ref.W[idx.at(-1)]); if (p !== w && ends.has(p)) idx.push(-1 - p); } idx.push(i); } if (tail) idx.push(-1 - w1);
  const m = idx.length, n = rec.n, V = idx.map(i => i < 0), INF = 1e9; let prev = new Float64Array(m).fill(INF), cur = new Float64Array(m); const bp = new Uint8Array(n * m);
  for (let i = 0; i < n; i++) { const R = rec.F.subarray(i * D, i * D + D); for (let j = 0; j < m; j++) { let c = fill; if (!V[j]) { let d = 0; const q = idx[j] * D; for (let k = 0; k < D; k++) d += R[k] * ref.F[q + k]; c = 1 - d; }
      if (!i) { cur[j] = j < 3 ? c + j * pen : INF; continue; }
      let b = prev[j] + (V[j] ? 0 : pen), f = 1; const t = (v, g) => { if (v < b) { b = v; f = g; } }; if (j) t(prev[j - 1], 0); if (j > 1) t(prev[j - 2] + (V[j - 1] ? 0 : pen * .8), 2); if (j > 2) t(prev[j - 3] + pen * 1.6, 3); cur[j] = b + c; bp[i * m + j] = f; }
    [prev, cur] = [cur, prev]; }
  let j = m - 1; for (let k = m - 4; k < m; k++) if (prev[k] < prev[j]) j = k; const cost = prev[j] / n, at = new Int32Array(n); for (let i = n - 1; i >= 0; i--) { at[i] = j; const f = bp[i * m + j]; if (i) { if (f === 0) j--; else if (f === 2) j -= 2; else if (f === 3) j -= 3; } }
  const t = new Map(); let filled = 0, sm = 0; for (let i = 0; i < n; i++) { if (V[at[i]]) { filled++; continue; } const R = i * D, q = idx[at[i]] * D; let d = 0; for (let k = 0; k < D; k++) d += rec.F[R + k] * ref.F[q + k]; sm += 1 - d; const w = Math.floor(ref.W[idx[at[i]]]); if (!t.has(w)) t.set(w, [rec.keep[i], rec.keep[i]]); t.get(w)[1] = rec.keep[i]; }
  return { t, cost, match: sm / (n - filled), filled: filled / n };
}
// ---- the portion
const load = f => JSON.parse(readFileSync(`${DIR}${f}.json`, 'utf8')), save = (f, j) => writeFileSync(`${DIR}${f}.json`, JSON.stringify(j));
const texts = ['1', '2', '3', '4', '5', 's1', 's2', 's3', 's4', 's5', 's6', 's7'], J = {}, at = {};
for (const set of [texts.slice(0, 5), texts.slice(5)]) { let b = 0; for (const f of set) { J[f] = load(f); const n = J[f].lines.flatMap(l => l[2].flat()).length; at[f] = [b, b + n - 1]; b += n; } }
const ends = new Set(texts.slice(0, 5).flatMap(f => J[f].lines.flatMap(l => l[2].flat()).flatMap((w, i) => (Array.isArray(w) && w[1] & 2 ? [at[f][0] + i] : []))));
// what each recording reads, in words of the whole portion
const COMMON = { 1: [0, 38], 2: [39, 77], 3: [78, 145], s4: [146, 248], s5: [249, 291] };
const READS = {
  '': { ...COMMON, s6: [292, 335], s7: [336, 511] },
  a: { ...COMMON, s6: [292, 425], s7: [426, 511] },
  ss: { ...COMMON, s6: [292, 343], s7: [344, 511] },
  zy: { 1: [0, 38], 2: [39, 77], 3: [78, 145], 5: [268, 291], s3: [146, 199], s4: [200, 248], s5: [249, 291], s6: [292, 335], s7: [336, 511] },
};
const TIMED = { zy: ['1', '2', '3', '5'] }; // the others of his: the comparisons do not agree
const GOES_ON = ['s7-', 's7-a']; // after the portion these recordings read something else
function rebuild(parts) { // a reference from [features, [[word, from, to], ...]]
  const D = 24, out = []; for (const [x, t] of parts) { let k = 0; for (let i = 0; i < x.n; i++) { const s = x.keep[i]; while (k + 1 < t.length && t[k + 1][1] <= s) k++; const [w, u, v] = t[k]; if (s < u || s > v + .2) continue; out.push([x, i, w + Math.min(.999, (s - u) / Math.max(.1, v - u + .05))]); } }
  const F = new Float32Array(out.length * D); out.forEach(([x, i], o) => F.set(x.F.subarray(i * D, i * D + D), o * D)); return { F, D, n: out.length, W: Float64Array.from(out, o => o[2]) };
}
const name = (f, c) => `511-${f}-${c || '_'}`;
const az = rebuild(texts.slice(0, 5).map(f => { const t = J[f].words.az, x = feats(name(f, 'az')), l = []; for (let i = 0; i < t.length / 2; i++) if (t[i * 2] >= 0) l.push([at[f][0] + i, t[i * 2] / 10, 0]); l.forEach((w, i) => { w[2] = l[i + 1]?.[1] ?? x.dur; }); return [x, l]; }));
const refs = { az };
for (const c of ['', 'a', 'ss']) refs[c] = rebuild(Object.entries(READS[c]).map(([f, r]) => { const x = feats(name(f, c)); return [x, [...fit(az, x, ...r, ends).t].sort((p, q) => p[0] - q[0]).map(([w, [u, v]]) => [w, u, v])]; }));
// the start of each word: the middle of what the comparisons with the other chazanim give
const start = {};
for (const c in READS) for (const f in READS[c]) {
  const x = feats(name(f, c)), [a, b] = READS[c][f], T = Object.keys(refs).filter(r => r !== c).map(r => fit(refs[r], x, a, b, ends).t), s = [], off = [];
  for (let w = a; w <= b; w++) { const v = T.map(t => t.get(w)?.[0]).filter(v => v !== undefined).sort((p, q) => p - q); s.push(v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null); if (v.length) off.push(Math.min(...v.filter((_, i) => i !== v.length >> 1).map(q => Math.abs(q - s.at(-1))))); }
  for (let i = 1, m = s[0]; i < s.length; i++) { if (s[i] !== null && s[i] < m) s[i] = m; m = s[i] ?? m; }
  off.sort((p, q) => p - q); start[`${f}-${c}`] = { s, end: T.map(t => t.get(b)?.[1] ?? 0).sort((p, q) => p - q)[1] };
  console.log(name(f, c), 'words', a, '-', b, '| the comparisons differ by', off[off.length >> 1].toFixed(2), 's, for nine words in ten under', off[Math.floor(off.length * .9)].toFixed(2));
}
// ---- each aliyah: the pieces that read it, and the timings
const info = JSON.parse(readFileSync(`${DIR}info.json`, 'utf8'));
for (const f of texts) {
  const [a, b] = at[f], j = J[f]; j.clips = {}; const keep = { az: j.words.az }; j.words = f.startsWith('s') || !keep.az ? {} : keep;
  for (const c in READS) {
    const clips = [], t = new Array((b - a + 1) * 2).fill(-1); let w = a;
    while (w <= b) {
      const g = Object.keys(READS[c]).find(g => READS[c][g][0] <= w && w <= READS[c][g][1] && (w === READS[c][g][0] || !TIMED[c] || TIMED[c].includes(g))); if (!g) break;
      const [p, q] = READS[c][g], z = Math.min(q, b), S = start[`${g}-${c}`], known = !TIMED[c] || TIMED[c].includes(g);
      if (z < q && !known) break; // where to stop is not known
      const tenth = v => Math.round(v * 10);
      clips.push([g, w - a, z - a, w === p ? 0 : tenth(S.s[w - p] - .1), z < q ? tenth(S.s[z + 1 - p] - .1) : GOES_ON.includes(`${g}-${c}`) ? tenth(S.end + .6) : -1]);
      if (known) for (let i = w; i <= z; i++) if (S.s[i - p] !== null) { t[(i - a) * 2] = tenth(S.s[i - p]); t[(i - a) * 2 + 1] = tenth(S.s[i + 1 - p] ?? (i === q ? S.end : S.s[i - p])); }
      w = z + 1;
    }
    const p = (f.startsWith('s') ? info.shami : info.parts).find(p => p.n === f.replace('s', ''));
    p.audio = p.audio.filter(x => x !== c); if (w > b) { p.audio.push(c); j.clips[c] = clips; if (t.some(v => v >= 0)) j.words[c] = t; } else console.log(`${f}: no recording of ${c || "ר' יהודה דהרי"} for all of it`);
    p.audio.sort(); p.timed = Object.keys(j.words);
  }
  save(f, j); console.log(f, JSON.stringify(j.clips));
}
writeFileSync(`${DIR}info.json`, JSON.stringify(info));
