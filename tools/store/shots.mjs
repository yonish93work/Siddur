// Store pictures: phone screenshots (1080×1920) of the local app, and pages rendered from HTML
// (the feature graphic). Uses the Chrome installed on this computer, in headless mode.
// Run the local server first (npm start), then: node tools/store/shots.mjs [name...]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = join(import.meta.dirname, '..', '..', 'store', 'screenshots');
const APP = 'http://localhost:8080/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A fixed clock (the time of the picture), so the app shows that day.
const clock = iso => `(() => { const off = ${Date.parse(iso)} - Date.now(); const R = Date;
  globalThis.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } };
})();`;
const seed = settings => `try { if (!localStorage.getItem('seeded')) { localStorage.setItem('settings', ${JSON.stringify(JSON.stringify(settings))}); localStorage.setItem('seeded', '1'); } } catch {}`;

const BASE = { siddur: 'shlomo', siddurChosen: true, installHidden: true, il: true };

// Each picture: when (Israel time), the settings, the address, and what to do before taking it.
// ר״ח טבת and the 6th day of חנוכה (2026-12-10): the prayer has יעלה ויבוא and על הניסים marked.
const DAY = '2026-12-10T07:20:00+02:00';
const nav = n => `[...document.querySelectorAll('#nav button')].find(b => b.textContent.includes('${n}')).click()`;
export const SHOTS = [
  { name: '1-home', at: DAY, url: APP + '?sky=day', steps: [] },
  { name: '2-prayer', at: DAY, url: APP + '?sky=day', steps: [
    `document.querySelector('.nowcard').click()`, 3000,
    `document.getElementById('r-menu').click()`,
    `[...document.querySelectorAll('#r-panel .item')].find(b => b.textContent.startsWith('עמידה')).click()`, 1500,
    ...Array(7).fill([`document.getElementById('r-next').click()`, 1200]).flat()] },
  // The week of ויגש, so the reading opens on it.
  { name: '3-torah', at: '2026-12-16T10:00:00+02:00', url: APP + '?sky=day', steps: [nav('תורה'), 6000, 'scrollTo(0, 500)', 1500] },
  { name: '4-calendar', at: DAY, url: APP + '?sky=day', steps: [nav('לוח'), 2500] },
  { name: '5-quick', at: DAY, url: APP + '?sky=day', steps: [`document.querySelector('.nowcard').scrollIntoView({ block: 'start' }); scrollBy(0, -20)`, 1200] },
  { name: '6-contents', at: DAY, url: APP + '?sky=day', steps: [nav('תוכן'), 2500] },
];

async function cdp(ws) {
  let id = 0; const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
  return (method, params = {}) => new Promise((res, rej) => { const n = ++id; wait.set(n, m => m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)); ws.send(JSON.stringify({ id: n, method, params })); });
}

export async function run(list, { width = 405, height = 720, scale = 8 / 3, out = OUT } = {}) {
  mkdirSync(out, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), 'shots-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--lang=he-IL', 'about:blank']);
  try {
    let target;
    for (let i = 0; i < 50 && !target; i++) { await sleep(200); target = await fetch('http://127.0.0.1:9333/json/list').then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => null); }
    for (const shot of list) {
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise(r => { ws.onopen = r; });
      const send = await cdp(ws);
      await send('Page.enable'); await send('Runtime.enable');
      await send('Emulation.setDeviceMetricsOverride', { width: shot.width ?? width, height: shot.height ?? height, deviceScaleFactor: shot.scale ?? scale, mobile: !shot.desktop });
      await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Jerusalem' }).catch(() => {});
      await send('Emulation.setGeolocationOverride', { latitude: 31.778, longitude: 35.235, accuracy: 20 });
      // A fresh start for each picture: no stored settings, no cached app.
      await send('Storage.clearDataForOrigin', { origin: 'http://localhost:8080', storageTypes: 'all' });
      if (shot.transparent) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      const scripts = [];
      if (shot.at) scripts.push((await send('Page.addScriptToEvaluateOnNewDocument', { source: clock(shot.at) })).identifier);
      if (shot.url.startsWith(APP)) scripts.push((await send('Page.addScriptToEvaluateOnNewDocument', { source: seed({ ...BASE, ...shot.settings }) })).identifier);
      await send('Page.navigate', { url: shot.url });
      await sleep(shot.load ?? 2500);
      for (const step of shot.steps ?? []) {
        if (typeof step === 'number') { await sleep(step); continue; }
        if (step.startsWith('SHOT:')) { // an extra picture in the middle of the steps
          const { data } = await send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(out, step.slice(5) + '.png'), Buffer.from(data, 'base64'));
          continue;
        }
        const r = await send('Runtime.evaluate', { expression: step, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) console.log(shot.name, 'step failed:', r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        else if (r.result?.value !== undefined) console.log(shot.name, '→', JSON.stringify(r.result.value).slice(0, 300));
        await sleep(900);
      }
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, shot.name + '.png'), Buffer.from(data, 'base64'));
      console.log('saved', shot.name);
      for (const identifier of scripts) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      ws.close();
    }
  } finally { chrome.kill(); }
}

if (process.argv[1] === import.meta.filename) {
  const want = process.argv.slice(2);
  await run(want.length ? SHOTS.filter(s => want.includes(s.name)) : SHOTS);
}
