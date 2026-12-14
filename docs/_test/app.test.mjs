import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, startServer, loadSiteRelease } from './helpers.mjs';

const FALLBACK = 'https://github.com/selimerdinc/scryno/releases/latest';
const PAGE = '/';

test('pickRelease scryno', () => {
  const { pickRelease } = loadSiteRelease();
  const r = pickRelease({ name: 'Scryno 1.0.12', tag_name: 'build-12', assets: [
    { name: 'scryno.rb', browser_download_url: 'https://x/c.rb' },
    { name: 'Scryno-1.0.12-arm64.dmg', browser_download_url: 'https://x/d.dmg' }] }, '.dmg');
  assert.deepEqual({ ...r }, { version: '1.0.12', url: 'https://x/d.dmg' });
});

test('pickRelease redpather', () => {
  const { pickRelease } = loadSiteRelease();
  const r = pickRelease({ name: 'v1.3.3', tag_name: 'v1.3.3', assets: [
    { name: 'RedPather-v1.3.3-macOS.zip', browser_download_url: 'https://x/r.zip' }] }, '.zip');
  assert.deepEqual({ ...r }, { version: '1.3.3', url: 'https://x/r.zip' });
});

test('pickRelease uzantı yoksa null', () => {
  const { pickRelease } = loadSiteRelease();
  assert.equal(pickRelease({ name: 'Scryno 1.0.12', assets: [{ name: 'scryno.rb', browser_download_url: 'u' }] }, '.dmg'), null);
  assert.equal(pickRelease({}, '.dmg'), null);
});

let server, browser;
before(async () => { server = await startServer(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function open(route, init) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', route);
  if (init) await page.addInitScript(init);
  await page.goto(server.url + PAGE);
  return { page, errors };
}

test('api başarılı', async () => {
  const { page, errors } = await open((r) => r.fulfill({ json: { name: 'Scryno 1.0.99', tag_name: 'build-99',
    assets: [{ name: 'Scryno-1.0.99-arm64.dmg', browser_download_url: 'https://x/d.dmg' }] } }));
  await page.waitForFunction(() => document.querySelector('[data-version]').textContent === '1.0.99');
  assert.equal(await page.getAttribute('[data-download]', 'href'), 'https://x/d.dmg');
  assert.deepEqual(errors, []);
  await page.close();
});

test('api hatasında yedek kalır', async () => {
  let called = false;
  const { page, errors } = await open((r) => { called = true; return r.fulfill({ status: 403, json: { message: 'rate limit' } }); });
  await page.waitForLoadState('networkidle');
  assert.ok(called, 'API çağrılmadı');
  assert.equal(await page.getAttribute('[data-download]', 'href'), FALLBACK);
  assert.equal(await page.textContent('[data-version]'), '1.0.12');
  assert.deepEqual(errors, []);
  await page.close();
});

test('pano yoksa ipucu', async () => {
  const { page, errors } = await open((r) => r.abort(), () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  });
  await page.click('[data-copy]');
  await page.waitForFunction(() => document.querySelector('[data-copy]').textContent.includes('Seçip kopyalayın'));
  assert.deepEqual(errors, []);
  await page.close();
});

test('pano varsa kopyalanır', async () => {
  const { page } = await open((r) => r.abort(), () => {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true });
  });
  await page.click('[data-copy]');
  await page.waitForFunction(() => document.querySelector('[data-copy]').textContent.includes('Kopyalandı'));
  assert.equal(await page.evaluate(() => window.__copied), 'brew tap selimerdinc/scryno https://github.com/selimerdinc/scryno && brew install --cask scryno');
  await page.close();
});
