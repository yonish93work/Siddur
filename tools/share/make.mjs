// Makes app/share.jpg (the picture WhatsApp shows with a link) from tools/share/share.html, with Edge or Chrome in
// headless mode. Run: node tools/share/make.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import * as mupdf from '../render-check/node_modules/mupdf/dist/mupdf.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
if (!browser) throw new Error('Edge or Chrome is needed');
const png = join(here, 'share.png');
execFileSync(browser, ['--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
  '--allow-file-access-from-files', '--virtual-time-budget=3000', `--screenshot=${png}`, pathToFileURL(join(here, 'share.html')).href], { stdio: 'ignore' });
const jpg = new mupdf.Image(readFileSync(png)).toPixmap().asJPEG(88);
writeFileSync(new URL('../../app/share.jpg', import.meta.url), jpg);
rmSync(png);
console.log('app/share.jpg', jpg.length, 'bytes');
