/*
 * The suggestions under the tree of Keywords: worked out again when the tree is changed (what is unticked stays so);
 * UK / US for the keywords chosen in the tree. Clear takes the changes away for this visit; the app's own suggestions are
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
  // the suggestions are at the bottom, under the tree
  ok(await page.evaluate(() => { const t = document.querySelector('.view-library .kw-tree'), s = document.querySelector('.view-library .org-suggestions'); return t.getBoundingClientRect().bottom <= s.getBoundingClientRect().top && /Suggestions/.test(s.textContent); }), 'the suggestions under the tree');
  // a change in the tree: the app's own suggestions worked out again; what was unticked stays unticked
  const sugs = () => page.$$eval('.view-library .org-ai-chips .org-change', (n) => n.map((w) => (w.querySelector('input').checked ? '[x] ' : '[ ] ') + w.textContent));
  const T = '.view-library .kw-tree ', TB = '.view-library .tree-toolbox ';
  const kw = (t) => page.locator(T + '.tree-kw', { hasText: new RegExp('^' + t + '$') }).first();
  await page.locator('.view-library .org-change', { hasText: 'Neuron + Neurons' }).locator('input').uncheck(); await wait(150);
  await page.click(TB + '.tree-tool-edit'); await wait(200);
  await page.locator(T + '.tree-add', { hasText: /^keyword$/ }).first().click(); await wait(200);
  await page.keyboard.type('Tumor'); await page.keyboard.press('Enter'); await wait(900);
  let v = await sugs();
  ok(v.some((x) => /^\[ \] Neuron \+ Neurons/.test(x)), 'unticked before the tree was changed, unticked still: ' + v.join(' | '));
  await page.keyboard.press('Escape'); await wait(200);
  await kw('Neurons').click(); await wait(150);
  await page.click(TB + '.tree-tool-delete'); await wait(300); await page.click('.dialog .btn-danger'); await wait(900);
  v = await sugs();
  ok(!v.some((x) => /Neurons/.test(x)), 'deleted in the tree: its suggestion goes: ' + v.join(' | '));
  await page.click('.toast-action'); await wait(900);
  ok((await sugs()).some((x) => /Neuron \+ Neurons/.test(x)), 'Undo: it is back');
  await page.locator('.view-library .org-change', { hasText: 'Neuron + Neurons' }).locator('input').uncheck(); await wait(150);
  // UK / US: for the keywords chosen in the tree, as changes to apply
  await page.click('.view-library .org-tool[aria-label="UK / US"]'); await wait(200);
  ok(/Choose keywords in the tree first/.test(await page.evaluate(() => document.body.textContent)), 'UK / US with nothing chosen: says what to do');
  await kw('Tumor').click(); await wait(150);
  await page.click('.view-library .org-tool[aria-label="UK / US"]'); await wait(300);
  await page.locator('.sheet .action', { hasText: 'British' }).click(); await wait(300);
  ok((await sugs()).some((x) => /^\[x\] Tumor \u2192 tumour/i.test(x)), 'British spelling for the one chosen: ' + (await sugs()).join(' | '));
  await page.click('.view-library .org-inline-apply button'); await wait(300);
  await page.click('.overlay-dialog .dialog-buttons .btn-primary'); await wait(800);
  ok(await page.evaluate(() => TESS.store.tagCounts().some((t) => /^tumour$/i.test(t.tag))) && await kw('[Tt]umour').count() === 1, 'applied: in the tree at once');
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
