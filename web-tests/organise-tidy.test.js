/*
 * Organise: typing a keyword for a Concept narrows the unticked keywords as you type (the ticked stay), and a new one
 * comes just after the last ticked. Clear takes the changes away for this visit; the app's own suggestions are
 * worked out again next visit (nothing is kept). The Public library shows no banner for its new papers.
 * Run: node web-tests/organise-tidy.test.js   (needs Playwright)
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
    const S = TESS.store, M = TESS.model;
    S.importRefs([
      M.normalizeRef({ type: 'article', title: 'Paper one', doi: '10.4444/a1', tags: ['Neuron', 'Neurons', 'Glia', 'Astrocyte'] }),
      M.normalizeRef({ type: 'article', title: 'Paper two', doi: '10.4444/a2', tags: ['Tau', 'Amyloid', 'Microglia'] })]);
    S.setConcepts([{ name: 'Cells', words: ['Glia'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  await page.evaluate(() => { const b = document.querySelector('.search-tabs [data-sub=concepts]'); if (!b.classList.contains('is-on')) b.click(); }); await wait(400);
  // a Concept opened: its own keywords; the others come once three letters are typed
  await page.locator('.view-library .concept-chip', { hasText: 'Cells' }).click(); await wait(250);
  const visible = () => page.$$eval('.org-concept-drop .concept-drop-row', (n) => n.filter((r) => !r.hidden).map((r) => r.querySelector('.concept-drop-word').textContent + (r.querySelector('input').checked ? '*' : '')));
  let v = await visible();
  ok(v.join() === 'Glia*', 'opened: only the Concept\u2019s own keywords: ' + v);
  await page.fill('.org-concept-drop .org-chip-edit', 'gl'); await page.dispatchEvent('.org-concept-drop .org-chip-edit', 'input'); await wait(100);
  v = await visible();
  ok(v.join() === 'Glia*', 'two letters: not yet: ' + v);
  await page.type('.org-concept-drop .org-chip-edit', 'i'); await wait(100);
  v = await visible();
  ok(v[0] === 'Glia*' && v.indexOf('Microglia') >= 0 && v.indexOf('Tau') < 0, 'three letters: the ticked stay, and the others that have them: ' + v);
  await page.type('.org-concept-drop .org-chip-edit', 'ax'); await wait(100);
  v = await visible();
  ok(v.join() === 'Glia*', 'with each key: ' + v);
  await page.fill('.org-concept-drop .org-chip-edit', 'Oligodendrocyte'); await page.keyboard.press('Enter'); await wait(150);
  const rows = await page.$$eval('.org-concept-drop .concept-drop-row', (n) => n.map((r) => r.querySelector('.concept-drop-word').textContent + (r.querySelector('input').checked ? '*' : '') + (r.hidden ? '(hidden)' : '')));
  ok(rows[0] === 'Glia*' && rows[1] === 'Oligodendrocyte*', 'a new keyword comes just after the last ticked: ' + rows.slice(0, 3));
  ok((await visible()).join() === 'Glia*,Oligodendrocyte*', 'entered: the box empty again, the others away again: ' + (await visible()));
  await page.locator('.org-concept-drop button', { hasText: 'Cancel' }).click(); await wait(200);
  // the app's own suggestions: worked out each time; Clear takes them away for good, Show them again brings them back
  const n0 = await page.$$eval('.view-library .org-ai-chips .org-change', (n) => n.length);
  ok(n0 >= 1, 'the app\u2019s own suggestions (Neuron + Neurons): ' + n0);
  await page.click('.view-library .org-clear'); await wait(250);
  ok(!(await page.$$eval('.view-library .org-ai-chips .org-change', (n) => n.length)), 'Clear: none left');
  await page.click('.tab[data-root=folders]'); await wait(300); await page.click('.tab[data-root=library]'); await wait(500);
  ok((await page.$$eval('.view-library .org-ai-chips .org-change', (n) => n.length)) === n0, 'next visit: worked out again (nothing kept)');
  ok(await page.evaluate(() => !TESS.store.getMeta('organise_cleared', '')), 'nothing stored');
  // the Public library: no banner for new papers
  await page.click('.tab[data-root=feed]'); await wait(800);
  ok(!(await page.$('.view-feed .new-banner')), 'no new-papers banner');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('organise-tidy: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
