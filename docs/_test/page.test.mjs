import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, startServer } from './helpers.mjs';

const SITE = 'https://scryno.selimerdinc.com';
let server, browser;
before(async () => { server = await startServer(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function open(opts = {}, path = '/') {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['127.0.0.1', 'api.github.com'].includes(u.hostname) && u.protocol !== 'data:') external.push(r.url());
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 503, body: '' }));
  await page.goto(server.url + path);
  await page.waitForLoadState('networkidle');
  return { ctx, page, errors, external };
}

test('içerik', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await page.title(), 'Scryno — Android ve iPhone yansıtma | Ücretsiz');
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('#ozellikler .card').count(), 6);
  assert.equal(await page.locator('#nasil ol > li').count(), 3);
  const kurulum = (await page.textContent('#kurulum')).toLowerCase();
  assert.ok(kurulum.includes('brew install --cask scryno'));
  assert.ok(kurulum.includes('brew tap selimerdinc/scryno https://github.com/selimerdinc/scryno'));
  assert.ok(kurulum.includes('sağ tıklayıp'));
  assert.ok((await page.textContent('.hero')).includes('macOS 14+ · Apple Silicon'));
  assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), `${SITE}/assets/og-image.png`);
  assert.equal(await page.getAttribute('link[rel=canonical]', 'href'), `${SITE}/`);
  assert.equal(await page.getAttribute('html', 'lang'), 'tr');
  assert.ok(await page.locator('meta[name=description]').getAttribute('content'));
  for (const id of ['ozellikler', 'nasil', 'kurulum', 'sss']) assert.equal(await page.locator(`#${id}`).count(), 1, id);
  // Tüm iç bağlantılar ve görseller çözülüyor
  const broken = await page.evaluate(async () => {
    const urls = [...document.querySelectorAll('img[src], link[rel~=icon][href], link[rel=stylesheet], link[rel=manifest], script[src]')]
      .map((e) => e.src || e.href).filter((u) => u.startsWith(location.origin));
    const out = [];
    for (const u of urls) if (!(await fetch(u)).ok) out.push(u);
    return out;
  });
  assert.deepEqual(broken, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mobilde taşma yok', async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 } });
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(w <= 390, `scrollWidth ${w}`);
  // overflow-x:hidden taşmayı gizler; görünür öğelerin sağ kenarı da ekranda kalmalı
  const out = await page.evaluate(() => [...document.querySelectorAll('body *')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.right > window.innerWidth + 0.5 && !el.closest('.cmd code, pre'); })
    .map((el) => `${el.tagName}.${el.className}`));
  assert.deepEqual(out, []);
  await ctx.close();
});

test('azaltılmış hareket', async () => {
  const { ctx, page } = await open({ reducedMotion: 'reduce' });
  const animated = await page.evaluate(() => [...document.querySelectorAll('.hero, .hero *')]
    .filter((el) => getComputedStyle(el).animationName !== 'none').map((el) => el.className));
  assert.deepEqual(animated, []);
  await ctx.close();
});

test('dış istek yok', async () => {
  const { ctx, external } = await open();
  assert.deepEqual(external, []);
  await ctx.close();
});

test('js kapalı', async () => {
  const { ctx, page } = await open({ javaScriptEnabled: false });
  assert.equal(await page.getAttribute('[data-download]', 'href'), 'https://github.com/selimerdinc/scryno/releases/latest');
  assert.ok((await page.locator('#sss details').count()) >= 4);
  assert.ok(await page.locator('#ozellikler').isVisible());
  // Kurulum sekmeleri JS'siz çalışır: DMG sekmesine tıklayınca DMG içeriği görünür
  await page.click('label[for="kur-dmg"]');
  assert.ok(await page.locator('#panel-dmg').isVisible());
  assert.ok(!(await page.locator('#panel-brew').isVisible()));
  await ctx.close();
});

test('404', async () => {
  const { ctx, page } = await open({}, '/olmayan-sayfa');
  assert.equal(await page.title(), 'Sayfa bulunamadı | Scryno');
  assert.equal(await page.getAttribute('a[href="/"]', 'href'), '/');
  assert.equal(await page.getAttribute('meta[name=robots]', 'content'), 'noindex');
  await ctx.close();
});
