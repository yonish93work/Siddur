// Builds the finished app into dist/ (the folder that is uploaded to the internet).  Run: npm run build
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const at = (...p) => join(ROOT, ...p);
const sha = b => createHash('sha256').update(b).digest('hex');

// The page table and the crops must belong to this very PDF.
const pdfSha = sha(readFileSync(at('source', 'siddur.pdf')));
const pages = JSON.parse(readFileSync(at('data', 'pages.json'), 'utf8'));
if (pages.sha256 !== pdfSha) throw new Error('source/siddur.pdf changed: run "npm run pages" and "npm run crops" first');
if (JSON.parse(readFileSync(at('data', 'crops.json'), 'utf8')).length !== pages.pdfPages) throw new Error('data/crops.json does not match: run "npm run crops"');

rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'vendor'), { recursive: true });
for (const f of ["index.html", "privacy.html", "style.css", "manifest.webmanifest", "share.jpg", "icons", "art"]) cpSync(at('app', f), join(DIST, f), { recursive: true });
mkdirSync(join(DIST, "fonts"), { recursive: true });
for (const w of [400, 700, 900]) cpSync(at("node_modules", "@fontsource", "frank-ruhl-libre", "files", `frank-ruhl-libre-hebrew-${w}-normal.woff2`), join(DIST, "fonts", `frank-ruhl-libre-hebrew-${w}-normal.woff2`));
cpSync(at("node_modules", "@fontsource", "frank-ruhl-libre", "LICENSE"), join(DIST, "fonts", "LICENSE.txt"));
// Heebo for the buttons and small text: the Hebrew letters, and the Latin file for the digits.
for (const s of ['hebrew', 'latin']) for (const w of [400, 500, 600, 700]) cpSync(at("node_modules", "@fontsource", "heebo", "files", `heebo-${s}-${w}-normal.woff2`), join(DIST, "fonts", `heebo-${s}-${w}-normal.woff2`));
cpSync(at("node_modules", "@fontsource", "heebo", "LICENSE"), join(DIST, "fonts", "LICENSE-heebo.txt"));
cpSync(at('source', 'siddur.pdf'), join(DIST, 'siddur.pdf'));
// The Torah-reading fonts (Culmus: Keter YG and Stam Sefarad, GPL with the font exception).
cpSync(at('app', 'torah', 'fonts'), join(DIST, 'fonts', 'torah'), { recursive: true });
cpSync(at('app', 'chok', 'fonts'), join(DIST, 'fonts', 'chok'), { recursive: true });
// The Torah-reading data (app/torah), copied from data/torah.
if (existsSync(at('data', 'torah'))) cpSync(at('data', 'torah'), join(DIST, 'torah'), { recursive: true });
// חק לישראל (app/chok), copied from data/chok (tools/chok/import.mjs); saved on the phone only when read.
if (existsSync(at('data', 'chok'))) cpSync(at('data', 'chok'), join(DIST, 'chok'), { recursive: true });
// סידור רינת ישראל (app/rinat): the siddur and its contents. Set aside for now (see the import in app/main.js).
const RINAT = false;
if (RINAT && existsSync(at('source', 'rinat-israel.pdf'))) { cpSync(at('source', 'rinat-israel.pdf'), join(DIST, 'rinat-israel.pdf')); cpSync(at('data', 'rinat'), join(DIST, 'rinat'), { recursive: true }); }
// The library of "מן חקנא" (app/library), copied from data/library.
if (existsSync(at('data', 'library'))) cpSync(at('data', 'library'), join(DIST, 'library'), { recursive: true });
// The Tichlal (app/tichlal): its contents, page frames and the boxes of the day; its pages are those of the library.
for (const f of ['contents', 'book', 'crops', 'days']) if (existsSync(at('data', 'tichlal', `${f}.json`))) { mkdirSync(join(DIST, 'tichlal'), { recursive: true }); cpSync(at('data', 'tichlal', `${f}.json`), join(DIST, 'tichlal', `${f}.json`)); }
// The "legacy" build of PDF.js also runs on older phones.
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) cpSync(at('node_modules', 'pdfjs-dist', 'legacy', 'build', f), join(DIST, 'vendor', f));
cpSync(at('node_modules', 'pdfjs-dist', 'standard_fonts'), join(DIST, 'vendor', 'standard_fonts'), { recursive: true });

const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const listing = () => walk(DIST).filter(p => !relative(DIST, p).replaceAll('\\', '/').match(/^(torah|library|chok)\//)).map(p => [relative(DIST, p).replaceAll('\\', '/'), sha(readFileSync(p)).slice(0, 12)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

const js = await build({
  entryPoints: [at('app', 'main.js')], bundle: true, minify: true, format: 'esm', target: ['es2020', 'safari15'], write: false,
  loader: { '.json': 'json' }, define: { __VERSION__: '"@@VERSION@@"' }, legalComments: 'linked', outfile: 'app.js',
});
const code = js.outputFiles.find(f => f.path.endsWith('app.js')).text;
for (const f of js.outputFiles) if (f.path.endsWith('.txt')) writeFileSync(join(DIST, 'app.js.LEGAL.txt'), f.text);
const swSource = readFileSync(at('app', 'sw.js'), 'utf8');
const version = sha(JSON.stringify(listing()) + code + swSource).slice(0, 8);
writeFileSync(join(DIST, 'app.js'), code.replaceAll('@@VERSION@@', version));
writeFileSync(join(DIST, 'sw.js'), swSource.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(listing())));
writeFileSync(join(DIST, '.nojekyll'), ''); // GitHub Pages: serve the files exactly as they are

const total = walk(DIST).reduce((a, p) => a + statSync(p).size, 0);
console.log(`dist/ ready: version ${version}, ${(total / 1e6).toFixed(1)}MB`);
