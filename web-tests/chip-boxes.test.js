/*
 * Several chips chosen on one page (keywords, Concepts): with boxes on, the boxes are the chips chosen, a paper with
 * two of them in both, and no Uncategorized; in both libraries. Run: node web-tests/chip-boxes.test.js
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
    S.setConcepts([{ name: 'Dementia', words: ['Tau', 'Amyloid'] }, { name: 'Eyes', words: ['Vision'] }, { name: 'Sleep', words: ['Melatonin'] }, { name: 'Proteins', words: ['Tau'] }]);
    S.insert({ type: 'article', title: 'Tau alone', doi: '10.1/a', journal: 'Brain', year: 2025, authors: ['Alba, T'], tags: ['Tau'] });
    S.insert({ type: 'article', title: 'Vision alone', doi: '10.1/b', journal: 'Brain', year: 2024, authors: ['Strix, B'], tags: ['Vision'] });
    S.insert({ type: 'article', title: 'Tau and vision', doi: '10.1/c', journal: 'Brain', year: 2023, authors: ['Noctua, A'], tags: ['Tau', 'Vision'] });
    S.insert({ type: 'article', title: 'Amyloid and sleep', doi: '10.1/d', journal: 'Brain', year: 2022, authors: ['Otus, S'], tags: ['Amyloid', 'Melatonin'] });
    S.addFollow({ kind: 'author', label: 'Athene Noctua', oa: 'filter=author.id:A1', keywords: ['Tau', 'Vision', 'Amyloid', 'Melatonin'] });
    const work = (id, title) => JSON.stringify({ id: 'https://openalex.org/' + id, doi: 'https://doi.org/10.1234/' + id, display_name: title, publication_year: 2026, publication_date: '2026-12-08', type: 'article', authorships: [{ author: { id: 'A1', display_name: 'Athene Noctua' }, author_position: 'first' }], primary_location: { source: { display_name: 'Brain' } } });
    const f = S.follows()[0].id;
    window.Android.__feedRows = [['W1', 'Tau in the cortex'], ['W2', 'Vision in owls'], ['W3', 'Tau and vision together'], ['W4', 'Amyloid and melatonin']]
      .map(([id, t]) => ({ follow: f, key: 'doi:10.1234/' + id, kind: 'openalex', date: '2026-12-08', raw: work(id, t) }));
    window.Android.checkFeed(true);
  });
  const pageTo = (v, i) => page.evaluate(([v, i]) => { const p = document.querySelector(v + ' .kw-pages, ' + v + ' .feed-pages'); p.style.scrollBehavior = 'auto'; p.scrollLeft = p.children[i].offsetLeft - p.children[0].offsetLeft; p.dispatchEvent(new Event('scroll')); }, [v, i]);
  const names = (v) => page.$$eval(v + ' .view-body .shelf-box .shelf-name', (n) => n.map((x) => x.textContent));
  const counts = (v) => page.$$eval(v + ' .view-body .shelf-box .shelf-count', (n) => n.map((x) => x.textContent));
  // Personal library, boxes on
  await page.click('.tab[data-root=library]'); await wait(); await page.click('.tab[data-root=folders]'); await wait(800);
  if (!(await page.$('.view-folders .view-body .shelf-box'))) { await page.click('.view-folders .feed-boxes, .view-folders [aria-label*="boxes"]'); await wait(600); }
  await pageTo('.view-folders', 0); await wait(700);
  // a Concept on: its tree, every leaf on; a leaf switched off narrows the Concept to the leaves still on
  const tap = async (k) => { await page.locator('.view-folders .kw-page1 .label-chip', { hasText: new RegExp('^' + k + '$') }).first().evaluate((c) => c.click()); await wait(500); };
  await tap('Dementia');
  ok(!(await page.$('.concept-window')), 'a Concept tapped on: no window');
  const hold = async (sel, name) => { const l = page.locator(sel, { hasText: new RegExp('^' + name + '$') }).first(); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await page.mouse.move(b.x + 8, b.y + 6); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(400); };
  await hold('.view-folders .kw-page1 .label-chip', 'Dementia');
  const leaves = await page.$$eval('.concept-window .tree-kw', (n) => n.map((c) => c.textContent + (c.classList.contains('is-picked') ? '+' : '')).sort());
  ok(leaves.join() === 'Amyloid+,Tau+', 'Dementia on: its tree in a window, its leaves on: ' + leaves.join());
  ok(await page.$eval('.concept-window', (t) => t.getAttribute('aria-label')) === 'Keywords of Dementia' && !(await page.$('.view-folders .kw-page1 .chip-tree-box')), 'only its window (not Proteins, which shares Tau); nothing opens among the chips');
  ok(await page.evaluate(() => { const w = document.querySelector('.concept-window'), a = w.getBoundingClientRect(), b = w.querySelector('.cw-body').getBoundingClientRect(), t = w.querySelector('.cw-tools').getBoundingClientRect(); return Math.abs(a.right - w.clientLeft - b.right) < 1 && t.right <= b.right - 8; }), 'its list goes to the window\u2019s edge: the scrollbar there, right of the buttons');
  await page.locator('.concept-window .tree-kw', { hasText: /^Amyloid$/ }).evaluate((c) => c.click()); await wait(500);
  ok(await page.$eval('.view-folders .kw-page1 .label-chip.is-concept[data-key="c:dementia"]', (c) => c.classList.contains('is-part')), 'some of its keywords off: Dementia dashed');
  await tap('Eyes');
  let b = await names('.view-folders');
  ok(JSON.stringify(b) === '["Dementia","Eyes"]' && JSON.stringify(await counts('.view-folders')) === '["2","2"]', 'Personal, Dementia with Tau only and Eyes: their two boxes, the paper with both in each (' + b + ' ' + await counts('.view-folders') + ')');
  await tap('Dementia'); await tap('Eyes');
  ok(!(await page.$('.view-folders .kw-page1 .label-chip.is-on')), 'off again: the leaves with them');
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(200);
  await pageTo('.view-folders', 0); await wait(700);
  for (const k of ['Dementia', 'Eyes']) { await page.locator('.view-folders .kw-page1 .label-chip', { hasText: new RegExp('^' + k) }).first().evaluate((c) => c.click()); await wait(500); }
  b = await names('.view-folders');
  ok(JSON.stringify(b) === '["Dementia","Eyes"]', 'Personal, Concepts Dementia and Eyes: their two boxes, no Uncategorized (' + b + ')');
  // Public library, boxes on
  await page.click('.tab[data-root=feed]'); await wait(1500);
  // seen once (leaving marks this update's new papers seen): no longer grouped in the New box
  await page.click('.tab[data-root=folders]'); await wait(400); await page.click('.tab[data-root=feed]'); await wait(800);
  if (!(await page.$('.view-feed .view-body .shelf-box'))) { await page.click('.view-feed .feed-boxes'); await wait(600); }
  await pageTo('.view-feed', 0); await wait(700);
  const ftap = async (k) => { await page.locator('.view-feed .feed-pages > :nth-child(1) .label-chip', { hasText: new RegExp('^' + k + '$') }).first().evaluate((c) => c.click()); await wait(500); };
  await ftap('Dementia'); await wait(800);
  if (!(await page.$('.view-feed .fold-handle.is-open'))) { await splitTap(page, '.view-feed'); await wait(500); }   // (the chips in sight to hold one)
  await hold('.view-feed .feed-pages > :nth-child(1) .label-chip', 'Dementia');
  ok((await page.$$eval('.concept-window .tree-kw', (n) => n.map((c) => c.textContent + (c.classList.contains('is-picked') ? '+' : '')).sort())).join() === 'Amyloid+,Tau+', 'Public, Dementia on: its tree in a window, its leaves on');
  await page.locator('.concept-window .tree-kw', { hasText: /^Amyloid$/ }).evaluate((c) => c.click()); await wait(500); await ftap('Eyes');
  b = await names('.view-feed');
  ok(JSON.stringify(b) === '["Dementia","Eyes"]', 'Public, Dementia with Tau only and Eyes: their two boxes (' + b + ')');
  await ftap('Dementia'); await ftap('Eyes');
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(200);
  await pageTo('.view-feed', 0); await wait(700);
  for (const k of ['Dementia', 'Eyes']) { await page.locator('.view-feed .feed-pages > :nth-child(1) .label-chip', { hasText: new RegExp('^' + k) }).first().evaluate((c) => c.click()); await wait(500); }
  b = await names('.view-feed');
  ok(JSON.stringify(b) === '["Dementia","Eyes"]', 'Public, Concepts Dementia and Eyes: their two boxes, no Uncategorized (' + b + ')');
  const at = (v) => page.getAttribute(v + ' .topic-dot.is-on', 'aria-label');
  const tapTopic = (v, name) => page.click(v + ' .topic-dot[aria-label=' + name + ']');
  ok(!(await page.$('.lib-span.is-right')) && (await page.$$('.view-feed .topic-dot')).length === 3, 'the topics: no slider, a dot for each');
  if (!(await page.$('.view-feed .fold-handle.is-open'))) { await dragFold(page, '.view-feed', 1); await wait(600); }
  await tapTopic('.view-feed', 'Journals'); await wait(900);
  ok(await at('.view-feed') === 'Journals' && (await names('.view-feed')).join() === 'Brain', 'the Journals dot: its chips, and the boxes by journal');
  // the chips are swiped to the next topic and back (the browser's own scrolling, which snaps to a page): the chips stay,
  // not drawn again; up and down they scroll as ever
  const cdp = await page.context().newCDPSession(page);
  async function flick(v, dx, slow) {
    const b = await page.locator(v + ' .kw-pages').boundingBox(), x = b.x + b.width / 2, y = b.y + Math.min(20, b.height / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 5, y }] }); await page.waitForTimeout(slow || 16); }
    if (slow) await page.waitForTimeout(200);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  for (const v of ['.view-folders', '.view-feed']) {
    await page.click(v === '.view-feed' ? '.tab[data-root=feed]' : '.tab[data-root=folders]'); await wait(900);
    if (!(await page.$(v + ' .fold-handle.is-open'))) { await dragFold(page, v, 1); await wait(600); }
    ok(await page.$$eval(v + ' .fold-handle .split-knob', (n) => n.map((k) => k.classList.contains('is-left') ? 'L' : 'R').join('')) === 'LR', v + ': a knob at each end of the line');
    await tapTopic(v, 'Keywords'); await wait(600);
    const chip = await page.$(v + ' .kw-pages .label-chip'), still = () => page.$eval(v + ' .kw-pages', (p) => Math.abs(p.scrollLeft / p.clientWidth % 1) < .01);
    await flick(v, -150); await wait(900);
    ok(await at(v) === 'Journals' && await still(), v + ': swiped to the left: Journals (' + await at(v) + ')');
    await flick(v, -150); await wait(900); ok(await at(v) === 'Authors' && await still(), v + ': again: Authors');
    await flick(v, -150); await wait(900); ok(await at(v) === 'Authors', v + ': the last one stays');
    await flick(v, 150); await wait(900); await flick(v, 150); await wait(900);
    ok(await at(v) === 'Keywords' && await still() && await chip.evaluate((c) => c.isConnected), v + ': back to the right: Keywords, the chips not drawn again');
    await flick(v, -30, 60); await wait(500); ok(await at(v) === 'Keywords' && await still(), v + ': hardly moved: back to Keywords');
    await flick(v, -90, 60); await wait(450); ok(await at(v) === 'Journals' && await still(), v + ': slowly, a quarter of the way: on to Journals');
    await flick(v, 90, 60); await wait(600);
    await tapTopic(v, 'Journals'); await wait(330);
    ok(await at(v) === 'Journals' && await still(), v + ': a dot tapped: there in a third of a second');
    await wait(400);
  }
  // your own reading logic (Search logic): each author with the quill, each journal with the open book
  await page.evaluate(() => { TESS.store.addFollow({ kind: 'journal', label: 'Brain', oa: 'filter=primary_location.source.id:S1', keywords: [] }); });
  await page.click('.tab[data-root=library]'); await wait(500);
  await page.click('.search-tabs [data-sub=authors]'); await wait(600);   // tab 3 opens on Keywords
  ok(await page.$$eval('.view:not(.is-hidden) .logic-name', (n) => n.length > 0 && n.every((x) => x.querySelector('.logic-kind svg'))), 'Reading authors: the quill before each');
  await page.click('.search-tabs [data-sub=journals]'); await wait(600);
  ok(await page.$$eval('.view:not(.is-hidden) .logic-name', (n) => n.length > 0 && n.every((x) => x.querySelector('.logic-kind svg'))), 'Reading journals: the book before each');
  // ---- the Personal library's view switch: boxes, then newest published first, then newest added first, then boxes
  {
    await page.click('.tab[data-root=folders]'); await wait(500);
    await page.evaluate(() => { TESS.store.setMeta('private_flat', ''); });
    const B = '.view-folders .feed-boxes';
    const seen = [];
    for (let k = 0; k < 4; k++) { seen.push(await page.getAttribute(B, 'data-icon') + ':' + await page.evaluate(() => TESS.store.getMeta('private_flat', ''))); if (k < 3) { await page.click(B); await wait(400); } }
    ok(seen.join('|') === 'groups:|chrono-pub:1|chrono-added:2|groups:', 'three views in turn, each its own icon: ' + seen.join('|'));
  }
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('chip-boxes: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
