/*
 * The chip windows at the top of the Personal library: the list up and down only (sideways: the next topic), the cross held in place
 * while the chips scroll, chips 5px apart side by side and row to row, compact with no letter touching the border, the same size on and off, and
 * the label no bolder when on. Run: node web-tests/chip-windows.test.js
 */
'use strict';
const { openApp, filters } = require('./harness');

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
  await filters(page, '.view-folders');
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
  ok(await page.$eval(inner, (p) => getComputedStyle(p).touchAction) === 'pan-x pan-y', 'the chips scroll up and down; sideways the finger takes the topics');
  const side = await page.$eval(inner, async (p) => { p.scrollLeft = 20; await new Promise((r) => setTimeout(r, 50)); return p.scrollLeft; });
  ok(side === 0, 'the list itself never sideways (' + side + ')');
  ok(await page.$eval(page1, (p) => getComputedStyle(p).overflowY) === 'hidden' && await page.$eval(inner, (p) => p.offsetWidth === p.clientWidth && getComputedStyle(p).scrollbarWidth === 'none'), 'no scroll bars');
  ok(await page.$eval(inner, async (p) => { p.style.maxHeight = '30px'; p.scrollTop = 40; await new Promise((r) => setTimeout(r, 100)); const y = p.scrollTop; p.style.maxHeight = ''; p.scrollTop = 0; return y; }) > 0, 'the chips scroll');
  ok(!(await page.isVisible(page1 + ' .kw-head')), 'nothing hovers over the chips');
  // every topic: the tools in the same place
  const look = () => page.evaluate(() => { const r = (q) => document.querySelector('.view-folders ' + q).getBoundingClientRect(); return [r('.chip-all').right, r('.kw-pages').top, r('.kw-pages').bottom].map(Math.round).join(); });
  const seen = [];
  for (const t of ['Journals', 'Authors', 'Keywords']) { await page.click('.view-folders .topic-tab[data-topic=' + t + ']'); await wait(500); seen.push(await look()); }
  ok(seen.every((x) => x === seen[0]), 'every topic: the chips and All / None in the same place (' + seen.join(' | ') + ')');
  // the drawer: over the papers from the left, closed by its button, the dark part, a drag to the left, Esc and Back
  const isOpen = () => page.evaluate(() => document.querySelector('.view-folders .drawer').classList.contains('is-on') + '/' + document.querySelector('.view-folders .drawer-btn').getAttribute('aria-expanded') + '/' + document.querySelector('.view-folders .view-body').inert);
  const edge = () => page.$eval('.view-folders .drawer-panel', (p) => { const r = p.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(innerHeight - r.bottom)]; });
  const e = await edge(), vw = page.viewportSize().width;
  ok(await isOpen() === 'true/true/true' && e[0] === 0 && e[1] < vw - 30 && e[2] === 0 && e[3] === 0, 'open: the whole height at the left, the papers waiting beside it: ' + e);
  await page.mouse.click(vw - 10, 300); await wait(400); ok(await isOpen() === 'false/false/false' && (await edge())[1] <= 0, 'a tap beside it: closed');
  const ways = { 'its own button': () => page.click('.view-folders .drawer-shut'), 'Show papers': () => page.click('.view-folders .drawer-show'), 'Esc': () => page.keyboard.press('Escape'), 'Back': () => page.evaluate(() => TESS.views.back()),
    'its edge drawn to the left': async () => { await page.mouse.move(e[1] + 8, 400); await page.mouse.down(); await page.mouse.move(e[1] - 60, 400, { steps: 4 }); await page.mouse.move(e[1] - 200, 400, { steps: 4 }); await page.mouse.up(); } };
  for (const k of Object.keys(ways)) { await page.click('.view-folders .drawer-btn'); await wait(350); const was = await isOpen(); await ways[k](); await wait(400); ok(was === 'true/true/true' && await isOpen() === 'false/false/false' && await page.isVisible('.view-folders .ribbon-menu'), 'closed by ' + k); }
  await page.click('.view-folders .drawer-btn'); await wait(350);
  await page.mouse.move(e[1] + 8, 400); await page.mouse.down(); await page.mouse.move(e[1] - 30, 400, { steps: 12 }); await wait(200); await page.mouse.up(); await wait(400);
  ok(await isOpen() === 'true/true/true' && (await edge())[0] === 0, 'drawn back a little only: it stays');
  // what is on: a count on the button and a row under the search, each taken off there
  await page.click('.view-folders .chip-all'); await wait(400);
  if (await page.getAttribute('.view-folders .chip-all', 'data-icon') === 'check-all') { await page.click('.view-folders .chip-all'); await wait(400); }
  await page.click('.view-folders .chip-all'); await wait(400);
  await page.locator('.view-folders .kw-page1 .label-chip').first().click(); await wait(400);
  await page.click('.view-folders .drawer-show'); await wait(400);
  const tokens = () => page.$$eval('.view-folders .filter-token', (n) => n.filter((x) => x.offsetWidth).map((x) => x.textContent).join());
  const first = await page.textContent('.view-folders .kw-page1 .label-chip');
  ok(await tokens() === first && await page.textContent('.view-folders .drawer-count') === '1', 'one chip on: named under the search, 1 on the button: ' + await tokens());
  await page.click('.view-folders .filter-token'); await wait(400);
  ok(await tokens() === '' && !(await page.isVisible('.view-folders .drawer-count')) && !(await page.$('.view-folders .kw-page1 .label-chip.is-on')), 'tapped there: off');
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('chip-windows: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
