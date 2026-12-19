/*
 * The Public library: a paper brought in by a search logic of more than one word shows that logic (AND, OR, the words
 * it lacks faint); with a mouse, two buttons on each paper do what a swipe right and a swipe left do.
 * Run: node web-tests/feed-logic.test.js
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const APP = path.join(__dirname, '..', 'docs', 'app');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const today = new Date().toISOString().slice(0, 10);
function work(n, title, position) {
  return { id: 'https://openalex.org/W' + n, doi: 'https://doi.org/10.4242/w' + n, display_name: title, publication_year: 2026, publication_date: today, type: 'article',
    authorships: [{ author: { id: 'https://openalex.org/A9', display_name: 'Ada Lovelace' }, author_position: position }], primary_location: { source: { display_name: 'Brain' } },
    abstract_inverted_index: { An: [0], abstract: [1] } };
}
// OpenAlex answers the same three papers whatever is asked (its own search is looser than the reading logic)
const WORKS = [work(1, 'Sleep spindles in ageing', 'first'), work(2, 'Tau spread in the cortex', 'first'), work(3, 'Sleep and memory', 'middle')];

(async () => {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/app\/?/, '/');
    if (p === '/' || p === '') p = '/index.html';
    const file = path.join(APP, p);
    if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  const base = 'http://127.0.0.1:' + server.address().port + '/app/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const context = await browser.newContext({ viewport: { width: 420, height: 860 } });
  await context.addInitScript(() => { window.__noTourOffer = true; });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'api.openalex.org' && u.pathname === '/works') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: WORKS }) });
    return route.fulfill({ status: 503, body: 'offline in the test' });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForSelector('.view-folders', { timeout: 20000 });
  await page.waitForTimeout(3000);   // the check a moment after opening (nothing is read yet)

  async function check() { await page.evaluate(() => window.Android.checkFeed(true)); await page.waitForTimeout(1500); }
  await page.evaluate(() => { TESS.store.addFollow({ kind: 'author', label: 'Ada Lovelace', oa: 'filter=author.id:A9', keywords: ['Sleep, Memory', 'Tau'] }); });
  await check();
  await page.click('.tab[data-root=feed]'); await page.waitForTimeout(1500);
  const logicOf = (title) => page.evaluate((t) => {
    const c = Array.from(document.querySelectorAll('.view-feed .pcard')).filter((x) => x.querySelector('.pcard-title').textContent === t)[0];
    const m = c && c.querySelector('.src-matched.is-logic');
    return m ? Array.from(m.children).map((n) => (n.classList.contains('is-unmet') ? '~' : '') + n.textContent.trim()).join(' ') : (c ? 'plain:' + (c.querySelector('.src-matched') || { textContent: '' }).textContent : 'no card');
  }, title);
  const a = await logicOf('Sleep and memory'), b = await logicOf('Tau spread in the cortex');
  ok(a === '( Sleep AND Memory ) OR ~Tau' || a === 'Sleep AND Memory', 'its logic, AND and OR, the word it lacks faint: ' + a);
  ok(b === 'plain:Tau', 'the other paper, by one word alone (no logic to show): its keyword: ' + b);
  // ---- with a mouse: the two buttons
  const card = (t) => page.locator('.view-feed .pcard', { has: page.locator('.pcard-title', { hasText: t }) }).first();
  ok(await card('Tau spread in the cortex').locator('.pcard-swipe-btn').count() === 2 && await card('Tau spread in the cortex').locator('.pcard-swipe-btn.is-right').isVisible(), 'two buttons on a paper, with a mouse');
  await card('Tau spread in the cortex').locator('.pcard-swipe-btn.is-right').click(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => TESS.store.all().some((p) => /Tau spread/.test(p.title))), 'the right one: saved to the Personal library, as a swipe right');
  await card('Sleep and memory').locator('.pcard-swipe-btn.is-left').click(); await page.waitForTimeout(800);
  ok(await card('Sleep and memory').evaluate((c) => c.classList.contains('is-low')), 'the left one: out of scope, as a swipe left');
  // a phone (no mouse): no buttons
  const phone = await browser.newContext({ viewport: { width: 420, height: 860 }, hasTouch: true, isMobile: true });
  await phone.addInitScript(() => { window.__noTourOffer = true; });
  await phone.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.fulfill({ status: 503, body: 'offline' }));
  const pp = await phone.newPage(); await pp.goto(base); await pp.waitForSelector('.view-folders', { timeout: 20000 });
  await pp.evaluate(() => { TESS.store.insert({ title: 'On a phone', authors: ['A B'], year: 2024, tags: ['Sleep'] }); });
  await pp.click('.tab[data-root=feed]'); await pp.waitForTimeout(300); await pp.click('.tab[data-root=folders]'); await pp.waitForTimeout(800);
  ok(await pp.$$eval('.pcard-swipe-btn', (n) => n.filter((b) => b.offsetWidth).length) === 0, 'a phone: no buttons (swipes)');
  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await browser.close(); server.close();
  console.log('feed-logic: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
