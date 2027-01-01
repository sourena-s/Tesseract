/*
 * How the chips switched on combine (the button beside the view switch, one setting for both libraries): OR, a paper
 * with any of them (the start); AND, a paper with each (a Concept: at least one of its keywords switched on).
 * Run: node web-tests/chip-logic.test.js
 */
'use strict';
const { filters, openApp } = require('./harness');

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
  await page.evaluate(() => { TESS.store.setMeta('private_flat', '1'); TESS.store.setMeta('public_boxes', ''); });
  const titles = (v) => page.$$eval(v + ' .view-body .pcard-title', (n) => n.map((x) => x.textContent.trim()).sort().join('|'));
  const pageTo = (v) => page.evaluate((v) => { const p = document.querySelector(v + ' .kw-pages, ' + v + ' .feed-pages'); p.style.scrollBehavior = 'auto'; p.scrollLeft = 0; }, v);
  const tapChip = async (v, k) => { await page.locator(v + (v === '.view-folders' ? ' .kw-page1' : ' .feed-pages > :nth-child(1)') + ' .label-chip', { hasText: new RegExp('^' + k + '$') }).first().evaluate((c) => c.click()); await wait(500); };
  for (const v of ['.view-folders', '.view-feed']) {
    if (v === '.view-feed') { await page.click('.tab[data-root=feed]'); await wait(1500); await page.click('.tab[data-root=folders]'); await wait(400); }
    await page.click('.tab[data-root=' + (v === '.view-folders' ? 'folders' : 'feed') + ']'); await wait(900);
    if (v === '.view-folders') { await page.click('.tab[data-root=library]'); await wait(); await page.click('.tab[data-root=folders]'); await wait(800); }
    await pageTo(v); await wait(600);
    if (v === '.view-folders' && await page.$(v + ' .view-body .shelf-box')) { await page.click(v + ' .feed-boxes'); await wait(600); }
    const L = v + ' .chip-logic-btn';
    await filters(page, v);
    ok(await page.isVisible(L) && await page.getAttribute(L, 'data-icon') === (v === '.view-folders' ? 'logic-or' : 'logic-and'), v + ': the logic button in the filters');
    await tapChip(v, 'Dementia'); await tapChip(v, 'Eyes');
    if (v === '.view-folders') {
      const or = await titles(v);
      ok(or === 'Amyloid and sleep|Tau alone|Tau and vision|Vision alone', 'OR: any of them: ' + or);
      await page.click(L); await wait(500);
      ok(await page.getAttribute(L, 'data-icon') === 'logic-and' && await page.evaluate(() => TESS.store.getMeta('chips_and', '')) === '1', 'AND: its icon, kept');
    }
    const and = await titles(v);
    const want = v === '.view-folders' ? 'Tau and vision' : 'Tau and vision together';
    ok(and === want, v + ' AND: one keyword of each Concept: ' + and);
    if (v === '.view-folders') {
      await page.click(L); await wait(500);
      ok((await titles(v)).split('|').length === 4, 'OR again: all four');
      await page.click(L); await wait(500);
      await tapChip(v, 'Dementia'); await tapChip(v, 'Eyes');
    }
    await filters(page, v, false);
  }
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('chip-logic: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
