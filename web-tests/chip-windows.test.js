/*
 * The chip windows at the top of the Personal library: up and down only (no sideways give), the cross held in place
 * while the chips scroll, chips 5px apart side by side and row to row, compact with no letter touching the border, the same size on and off, and
 * the label no bolder when on. Run: node web-tests/chip-windows.test.js
 */
'use strict';
const { openApp, dragFold, splitTap } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }

(async () => {
  const app = await openApp({ stayHome: true });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => {
    const S = TESS.store;
    for (let i = 0; i < 30; i++) S.insert({ type: 'article', title: 'Paper ' + i, doi: '10.1/' + i, journal: 'Brain', year: 2025, authors: ['Alba, Tyto'], tags: ['Sleep ' + (i % 13), 'Free keyword ' + (i % 11)] });
    S.setConcepts(Array.from({ length: 24 }, (_, i) => ({ name: (i % 2 ? '\u00c9tude jygq ' : '\u00c5ngstr\u00f6m Qpy ') + i, words: ['Sleep ' + (i % 13)] })));
  });
  await page.click('.tab[data-root=library]'); await wait(); await page.click('.tab[data-root=folders]'); await wait(900);
  const sel = '.view-folders .kw-page1 .label-chip.is-concept';   // the Concepts (on: their tree in a window over the chips; nothing moves)
  const box = () => page.$$eval(sel, (n) => n.slice(0, 2).map((x) => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: getComputedStyle(x).fontWeight }; }));
  await page.locator(sel).nth(0).evaluate((c) => c.scrollIntoView({ block: 'center' })); await wait(200);   // (below the Concepts: in sight first)
  const off = await box();
  await page.locator(sel).nth(0).evaluate((c) => c.click()); await wait(); await page.locator(sel).nth(1).evaluate((c) => c.click()); await wait();
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(200);   // the window away
  const on = await box();
  ok(Math.abs(on[1].l - on[0].r - 2.5) < 0.6, 'two chips switched on: 2.5px apart side by side (' + on[0].r + ', ' + on[1].l + ')');
  const rows = await page.$$eval(sel, (n) => { const r = n.map((x) => x.getBoundingClientRect()); const next = r.find((b) => b.top > r[0].bottom); return [r[0].bottom, next ? next.top : null, r[0].height]; });
  ok(rows[1] !== null && Math.abs(rows[1] - rows[0] - 2.5) < 0.6, 'rows 2.5px apart (' + rows + ')');
  ok(rows[2] <= 22.5, 'compact chips (' + rows[2] + 'px high)');
  const clear = await page.$$eval(sel, (n) => n.slice(0, 2).map((x) => { const b = x.getBoundingClientRect(), w = parseFloat(getComputedStyle(x).borderTopWidth), g = document.createRange(); g.selectNodeContents(x.firstChild); const t = g.getBoundingClientRect(); return Math.min(t.top - b.top - w, b.bottom - w - t.bottom); }));
  ok(clear.every((c) => c >= 0.9), 'no letter touches the border when on (' + clear + ')');
  ok(JSON.stringify(off.map((x) => [x.l, x.r, x.t, x.b])) === JSON.stringify(on.map((x) => [x.l, x.r, x.t, x.b])), 'a chip keeps its size and place when switched on ' + JSON.stringify(off) + JSON.stringify(on));
  ok(on[0].w === off[0].w, 'the label no bolder when on (' + off[0].w + ' -> ' + on[0].w + ')');
  const page1 = '.view-folders .kw-page1';
  const inner = page1 + ' .filter-body';
  ok(await page.$eval(inner, (p) => getComputedStyle(p).touchAction) === 'pan-y', 'the chips move up and down only');
  const side = await page.$eval(inner, async (p) => { p.scrollLeft = 20; await new Promise((r) => setTimeout(r, 50)); return p.scrollLeft; });
  ok(side === 0, 'never sideways (' + side + ')');
  ok(await page.$eval(page1, (p) => getComputedStyle(p).overflowY) === 'hidden' && await page.$eval(inner, (p) => p.offsetWidth === p.clientWidth && getComputedStyle(p).scrollbarWidth === 'none'), 'no scroll bars');
  const cross = await page.$eval(page1, async (p) => { const b = p.querySelector('.filter-body'), h = p.querySelector('.kw-head'), a = h.getBoundingClientRect().top; b.scrollTop = 40; await new Promise((r) => setTimeout(r, 100)); return [b.scrollTop, a, h.getBoundingClientRect().top]; });
  ok(cross[0] > 0 && Math.abs(cross[1] - cross[2]) < 0.6, 'the cross stays put while the chips scroll (' + cross + ')');
  // every topic: the split in the same place, the cross the same and in the same place
  const look = () => page.evaluate(() => { const vis = [...document.querySelectorAll('.view-folders .kw-page')].find((p) => { const r = p.getBoundingClientRect(); return r.left >= 0 && r.left < 50; }); const c = vis.querySelector('.filter-all').getBoundingClientRect(); return [Math.round(c.right), Math.round(document.querySelector('.view-folders .fold-handle').getBoundingClientRect().top)].join(); });
  const seen = [];
  for (const t of ['Journals', 'Authors', 'Keywords']) { await page.locator('.view-folders .fold-handle .lib-span-tick', { hasText: t }).click({ force: true }); await wait(500); seen.push(await look()); }
  ok(seen.every((x) => Math.abs(parseInt(x, 10) - parseInt(seen[0], 10)) <= 6 && x.split(',')[1] === seen[0].split(',')[1]), 'every topic: the split fixed, All / None at the same right edge (it moves up or down to a free spot) (' + seen + ')');
  // the toggle: a tap folds the open chips, and opens them again; no grip lines
  ok(!(await page.$('.view-folders .fold-grip-bar')), 'no grip lines');
  await splitTap(page, '.view-folders'); await wait(500);
  ok(await page.getAttribute('.view-folders .split-knob', 'aria-expanded') === 'false', 'open: dragged up, folded');
  await splitTap(page, '.view-folders'); await wait(500);
  ok(await page.getAttribute('.view-folders .split-knob', 'aria-expanded') === 'true', 'folded: dragged down, open');
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('chip-windows: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
