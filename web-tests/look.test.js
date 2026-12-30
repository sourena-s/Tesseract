/*
 * The look, phone and desktop (the web version): nothing cut, covered or out of line. On a computer a menu dims the whole
 * window and sits in its middle, a drop-down hangs from its button, the two columns' search boxes line up; Concepts have
 * colours of their own; the subtabs fit a small phone; a Concept's window shows its names on one line, without a branch
 * from nowhere.
 * Run: node web-tests/look.test.js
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
  const errors = [];
  async function open(opts, seedColours) {
    const context = await browser.newContext(opts);
    await context.addInitScript(() => { window.__noTourOffer = true; window.__noModeAsk = true; });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.fulfill({ status: 503, body: 'offline in the test' }));
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForSelector('.view-folders', { timeout: 20000 });
    await page.waitForTimeout(800);
    await page.evaluate((seed) => {
      const S = TESS.store;
      if (seed) S.setMeta('label_colours', JSON.stringify(seed));
      [['Sleep', 'Amyloid'], ['Tau', 'GWAS'], ['MRI', 'Whole genome sequencing'], ['Microglia', 'Polygenic risk']].forEach((t, i) =>
        S.insert({ title: 'Paper ' + i, authors: ['Ann Smith'], year: 2024, journal: 'Nature', tags: t }));
      S.setConcepts([{ name: 'Dementia', words: ['Dementia', 'Amyloid', 'Tau'] }, { name: 'Sleep', words: ['Sleep'] },
        { name: 'Genomics', words: ['Genomics', 'GWAS', 'Polygenic risk', 'Whole genome sequencing'] }, { name: 'Imaging', words: ['Imaging', 'MRI'] }, { name: 'Glia', words: ['Glia', 'Microglia'] }]);
    }, seedColours || null);
    if (seedColours) { await page.reload(); await page.waitForSelector('.view-folders'); await page.waitForTimeout(1200); }
    await page.locator('.tab[data-root=feed]:visible').first().click(); await page.waitForTimeout(400);
    await page.locator('.tab[data-root=folders]:visible').first().click(); await page.waitForTimeout(900);
    return { context, page };
  }
  const box = (page, sel) => page.locator(sel).first().boundingBox();

  // ---- a computer
  let { context, page } = await open({ viewport: { width: 1440, height: 900 } });
  const left = await box(page, '.chipcol .ribbon-search'), right = await box(page, '.view-folders .ribbon-search');
  ok(Math.abs(left.y - right.y) < 1 && Math.abs(left.height - right.height) < 1, 'the two search boxes on one line: ' + left.y + ', ' + right.y);
  const col = await box(page, '.chipcol');
  ok(Math.abs((left.x - col.x) - (col.x + col.width - left.x - left.width)) < 2, 'the left one with the same room on both sides');
  const paper = await box(page, '.view-folders');
  ok(paper.width > col.width * 1.2 && Math.abs(paper.x - col.width) < 2, 'the papers on the wider side: ' + col.width + ' / ' + paper.width);
  const star = await box(page, '.chipcol .star-pick'), chip = await box(page, '.chipcol .label-chip');
  ok(chip.y >= star.y + star.height, 'the first chips clear of the stars button');
  await page.locator('.view-folders .ribbon-menu').click(); await page.waitForTimeout(400);
  const over = await box(page, '.overlay-sheet'), sheet = await box(page, '.sheet');
  ok(over.x === 0 && over.width === 1440, 'the menu dims the whole window: ' + over.x + ', ' + over.width);
  ok(Math.abs(sheet.x + sheet.width / 2 - 720) < 2 && Math.abs(sheet.y + sheet.height / 2 - 450) < 12 && !(await page.isVisible('.sheet-grip')), 'and sits in its middle, no handle');
  await page.locator('#overlays button', { hasText: 'Libraries' }).first().click(); await page.waitForTimeout(500);
  const drop = await box(page, '.dropdown'), menu = await box(page, '.view-folders .ribbon-menu');
  ok(Math.abs(drop.x + drop.width - menu.x - menu.width) < 10 && drop.y >= menu.y + menu.height - 2, 'a drop-down hangs from its button');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.tab.is-on[data-root=folders]:visible').hover();
  ok(await page.locator('.tab.is-on[data-root=folders]:visible').evaluate((t) => getComputedStyle(t).color) === 'rgb(243, 182, 63)', 'the open tab stays amber under the mouse');
  await context.close();

  // ---- a phone; two Concepts were given one colour long ago
  ({ context, page } = await open({ viewport: { width: 340, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { dementia: 0, sleep: 1, genomics: 0, imaging: 1, glia: 2 }));
  const colours = await page.$$eval('.view-folders .label-chip.is-concept', (n) => n.map((c) => c.textContent + ':' + c.style.getPropertyValue('--c')));
  const cs = colours.map((x) => x.split(':')[1]);
  ok(cs.length >= 5 && new Set(cs).size === cs.length, 'every Concept a colour of its own: ' + colours.join(' '));
  ok(colours.indexOf('Dementia:#17b8a0') >= 0 && colours.indexOf('Sleep:#f5b52a') >= 0, 'the first of each keeps the colour it had');
  // a Concept's window: names on one line, the Concept's name at its left edge
  const g = await page.locator('.view-folders .label-chip.is-concept', { hasText: /^Genomics$/ }).first().boundingBox();
  await page.mouse.move(g.x + 10, g.y + 8); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(500);
  const names = await page.$$eval('.concept-window .tree-name', (n) => n.map((x) => x.textContent + ':' + Math.round(x.getBoundingClientRect().height)));
  ok(names.length === 4 && names.every((x) => +x.split(':')[1] <= 20), 'every name on one line: ' + names.join(' '));
  ok(await page.$eval('.concept-window .tree-concept', (x) => x.getBoundingClientRect().left - x.closest('.concept-window').getBoundingClientRect().left) < 16, 'no branch before the Concept');
  await page.click('.concept-window .cw-close'); await page.waitForTimeout(200);
  // searching: a keyword under its Concept is not cut in two
  await page.fill('.view-folders .search-input', 'geno'); await page.waitForTimeout(800);
  const cut = await page.$$eval('.view-folders .chip-tree .label-chip', (n) => n.filter((c) => c.textContent.indexOf(' ') < 0 && c.getBoundingClientRect().height > 26).map((c) => c.textContent));
  ok(cut.length === 0, 'no word cut in two: ' + cut.join());
  await page.fill('.view-folders .search-input', '');
  // the subtabs fit
  await page.click('.tab[data-root=library]'); await page.waitForTimeout(600);
  const tabs = await page.$$eval('.view-library .search-tabs button', (n) => n.map((b) => b.textContent + ':' + (b.scrollWidth > b.clientWidth)));
  ok(tabs.length === 5 && tabs.every((t) => /:false$/.test(t)), 'the five subtabs fit a small phone: ' + tabs.join(' '));
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing wider than the screen');
  const four = await page.$$eval('.view-library .org-bar-tools .org-tool', (n) => n.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), b.scrollWidth > b.clientWidth + 1]; }));
  ok(four.length === 4 && four.every((t) => t[0] === four[0][0] && t[1] <= 34 && !t[2]), 'the four tools in one narrow row: ' + JSON.stringify(four));
  // keywords light grey, Concepts white
  const ink = (sel, t) => page.locator(sel, { hasText: t }).first().evaluate((c) => getComputedStyle(c).color);
  ok(await ink('.view-library .org-cloud .label-chip', /^GWAS$/) === 'rgb(198, 199, 207)' && await ink('.view-library .concept-chip', /Genomics$/) === 'rgb(255, 255, 255)', 'a keyword light grey, a Concept white');
  await page.click('.tab[data-root=folders]'); await page.waitForTimeout(500);
  await page.click('.view-folders .feed-boxes'); await page.waitForTimeout(500);
  ok(await ink('.view-folders .pcard-tags .ltag', /^Amyloid$/) !== await ink('.view-folders .pcard-tags .ltag', /^Tau$/), 'on the papers each keyword in a colour of its own');
  const tints = await page.$$eval('.view-folders .pcard-tags .ltag', (n) => n.map((c) => [getComputedStyle(c).color, getComputedStyle(c, '::before').backgroundColor]));
  ok(tints.length >= 8 && tints.every((t) => t[0] === t[1]) && new Set(tints.map((t) => t[0])).size === new Set(await page.$$eval('.view-folders .pcard-tags .ltag', (n) => n.map((c) => c.textContent))).size, 'the word and its dot alike, a Concept too, no two names the same: ' + tints.map((t) => t[0]).join(' '));
  // two keywords of one paper given one colour long ago: told apart at the next start, the Concept keeping its own
  await page.evaluate(() => { const m = JSON.parse(TESS.store.getMeta('label_colours', '{}')); ['amyloid', 'tau', 'gwas'].forEach((k) => { m[k] = m.sleep; }); TESS.store.setMeta('label_colours', JSON.stringify(m)); });
  const sleepWas = await page.evaluate(() => JSON.parse(TESS.store.getMeta('label_colours', '{}')).sleep);
  await page.reload(); await page.waitForSelector('.view-folders'); await page.waitForTimeout(1500);
  const lm = await page.evaluate(() => JSON.parse(TESS.store.getMeta('label_colours', '{}')));
  ok(lm.sleep === sleepWas && lm.amyloid !== lm.sleep && lm.tau !== lm.gwas, 'keywords on one paper in different colours: ' + JSON.stringify(lm));
  // a tap on a grip: right under the last chip; again: the bottom of the screen; again: back under the chips
  const split = () => page.evaluate(() => { const v = document.querySelector('.view-folders'), p = v.querySelector('.labels-top').getBoundingClientRect(); const b = Math.max.apply(null, [...v.querySelectorAll('.kw-page1 .label-chip')].map((c) => c.getBoundingClientRect().bottom)); const least = parseInt(v.style.getPropertyValue('--rails'), 10); return { over: p.height <= least + 1 ? Math.round(p.bottom - b) : 0, gap: Math.round(p.bottom - b), full: v.classList.contains('split-full') }; });
  const grip = page.locator('.view-folders .split-knob.is-right');
  await grip.click(); await page.waitForTimeout(400); let sp = await split();
  ok(!sp.full && sp.gap >= 0 && sp.gap <= Math.max(14, sp.over), 'a tap on a grip: no more room under the chips than the sliders need: ' + JSON.stringify(sp));
  await grip.click(); await page.waitForTimeout(400); ok((await split()).full, 'again: the bottom of the screen');
  await grip.click(); await page.waitForTimeout(400); sp = await split(); ok(!sp.full && sp.gap <= Math.max(14, sp.over), 'again: back under the chips');
  // the Public library: the last month first, then what was chosen
  const at = () => page.$eval('.view-feed .time-span .lib-span-knob-word', (k) => k.textContent);
  await page.click('.tab[data-root=feed]'); await page.waitForTimeout(400); ok(await at() === '1 mo', 'the Public library starts at the last month');
  await page.locator('.view-feed .time-span .lib-span-input').evaluate((i) => { i.value = '3'; i.dispatchEvent(new Event('input')); });
  await page.click('.tab[data-root=folders]'); await page.waitForTimeout(300); await page.click('.tab[data-root=feed]'); await page.waitForTimeout(300);
  ok(await at() === '1 y', 'and keeps what was chosen');
  await context.close();

  // ---- a tablet: the head as wide as what is under it
  ({ context, page } = await open({ viewport: { width: 820, height: 1100 }, hasTouch: true, isMobile: true }));
  await page.click('.tab[data-root=library]'); await page.waitForTimeout(700);
  const seg = await box(page, '.view-library .search-tabs'), tools = await box(page, '.view-library .org-find');
  ok(Math.abs((seg.x + seg.width / 2) - (tools.x + tools.width / 2)) < 3, 'a tablet: subtabs and what is under them share a middle');
  await context.close();

  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await browser.close(); server.close();
  console.log('look: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
