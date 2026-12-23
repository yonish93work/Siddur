// The part that brings new versions to the phones (app/sw.js), run here with a pretend cache and a pretend website.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import vm from 'node:vm';

const source = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
const mark = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const store = new Map(); // the phone: cache name -> Map(key -> text)
const caches = {
  keys: async () => [...store.keys()],
  delete: async k => store.delete(k),
  open: async k => {
    if (!store.has(k)) store.set(k, new Map());
    const m = store.get(k);
    return { match: async key => (m.has(key) ? new Response(m.get(key)) : undefined), put: async (key, res) => { m.set(key, await res.text()); } };
  },
};
// files: what the new version should have; site: what the website really gives.
function install(version, files, site) {
  const on = {}, asked = [];
  const self = { addEventListener: (n, f) => { on[n] = f; }, registration: { scope: 'https://x.test/Siddur/' }, clients: {}, skipWaiting() {} };
  const fetch = async key => { const f = key.split('?')[0]; asked.push(f); return new Response(site[f], { status: f in site ? 200 : 404 }); };
  const list = Object.entries(files).map(([f, text]) => [f, mark(text)]);
  vm.runInNewContext(source.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list)), { self, caches, fetch, crypto: webcrypto, URL, Map, Uint8Array, Error, location: { origin: 'https://x.test' } });
  let done; on.install({ waitUntil: p => { done = p; } });
  return { done, asked };
}

test('a new version: only the right files are kept, and an old file from the website stops it until the next try', async () => {
  const v1 = { 'app.js': 'app 1', 'style.css': 'style 1', 'siddur.pdf': 'the pdf' }, v2 = { ...v1, 'app.js': 'app 2', 'style.css': 'style 2' };
  await install('one', v1, v1).done;
  await assert.rejects(install('two', v2, { ...v2, 'app.js': 'app 1' }).done, /not the new file yet/); // the website still gives the old app.js
  const again = install('two', v2, v2);
  await again.done;
  assert.equal(store.get('siddur-two').get(`app.js?v=${mark('app 2')}`), 'app 2');
  assert.ok(!again.asked.includes('siddur.pdf')); // unchanged: copied, not downloaded again
});

test('a wrong file kept by an earlier version is not copied on', async () => {
  const v3 = { 'app.js': 'app 3', 'style.css': 'style 2' };
  store.clear(); store.set('siddur-two', new Map([[`style.css?v=${mark('style 2')}`, 'style 1']]));
  await install('three', v3, v3).done;
  assert.equal(store.get('siddur-three').get(`style.css?v=${mark('style 2')}`), 'style 2');
});
