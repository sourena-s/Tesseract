/*
 * A paper saved from the Public library takes along the keywords that brought it there: a keyword in one of your
 * Concepts as that Concept (its name, which joins the Concept), any other keyword as itself.
 * Run: node web-tests/carry-words.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await openApp({ stayHome: true });
  const page = app.page;
  await page.evaluate(() => {
    const S = TESS.store;
    S.insert({ type: 'article', title: 'Old one', doi: '10.4444/old', tags: ['Microglia'] });
    S.setConcepts([{ name: 'Glia', words: ['Microglia', 'Astrocytes'] }]);
    const fid = S.addFollow({ kind: 'journal', label: 'Nature', oa: 'filter=primary_location.source.id:S1' });
    S.setFollowKeywords(fid, ['Microglia, Tau']);
    const oa = JSON.stringify({ id: 'https://openalex.org/W9', doi: 'https://doi.org/10.1234/w9', display_name: 'Microglia drive tau spreading', publication_year: 2026, publication_date: '2026-12-08', type: 'article',
      authorships: [{ author: { id: 'A1', display_name: 'Athene Noctua' }, author_position: 'first' }], primary_location: { source: { display_name: 'Nature' } }, abstract_inverted_index: { Microglia: [0], and: [1], tau: [2] } });
    window.Android.dbExec('INSERT INTO feed (follow_id, key, kind, raw, pubdate, found, state) VALUES (?, ?, ?, ?, ?, ?, ?)', JSON.stringify([fid, 'doi:10.1234/w9', 'openalex', oa, '2026-12-08', Date.now(), 1]));
  });
  await page.click('.tab[data-root=feed]'); await wait(1000);
  const card = page.locator('.view-feed .pcard', { hasText: 'Microglia drive' }).first();
  await card.scrollIntoViewIfNeeded();
  const b = await card.locator('.pcard-head').boundingBox();
  await page.mouse.move(b.x + 40, b.y + 15); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(b.x + 40 + i * 20, b.y + 15); await wait(16); }
  await page.mouse.up(); await wait(600);
  const r = await page.evaluate(() => TESS.store.all({}).find((x) => x.doi === '10.1234/w9'));
  ok(!!r, 'saved by a swipe');
  ok(r && r.tags.indexOf('Glia') >= 0 && r.tags.indexOf('Microglia') < 0, 'a keyword of a Concept: the Concept: ' + (r && r.tags));
  ok(r && r.tags.indexOf('Tau') >= 0, 'any other keyword as itself');
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.indexOf('Glia') >= 0), 'the Concept\u2019s name joins it');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('carry-words: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
