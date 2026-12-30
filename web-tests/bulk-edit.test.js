/*
 * Several papers of the Personal library chosen, and their keywords, Concepts and stars changed together (with Undo).
 * Run: node web-tests/bulk-edit.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
const SHOTS = process.env.SHOTS;

(async () => {
  const app = await openApp({ stayHome: true });
  const page = app.page, V = '.view-folders';
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    window.__ids = S.importRefs([
      M.normalizeRef({ type: 'article', title: 'Owl sight', doi: '10.4444/owl', authors: ['Alba, Tyto'], year: 2024, abstract: 'Rods. '.repeat(60), tags: ['Vision', 'Sleep'] }),
      M.normalizeRef({ type: 'article', title: 'Bat hearing', doi: '10.4444/bat', year: 2023, tags: ['Hearing', 'Sleep'] }),
      M.normalizeRef({ type: 'article', title: 'Mole touch', doi: '10.4444/mole', year: 2022, tags: ['Touch'] })]).ids;
    S.setConcepts([{ name: 'Senses', words: ['Vision', 'Touch'] }, { name: 'Night', words: ['Moon'] }]);
    S.setMeta('private_flat', '1');
  });
  await page.reload().catch(() => {}); // (the views read private_flat when made)
  await page.waitForSelector(V);
  if (!(await page.evaluate(() => TESS.store.stats().count))) {   // the mock's database starts empty after a reload
    await page.evaluate(() => {
      const S = TESS.store, M = TESS.model;
      window.__ids = S.importRefs([
        M.normalizeRef({ type: 'article', title: 'Owl sight', doi: '10.4444/owl', authors: ['Alba, Tyto'], year: 2024, abstract: 'Rods. '.repeat(60), tags: ['Vision', 'Sleep'] }),
        M.normalizeRef({ type: 'article', title: 'Bat hearing', doi: '10.4444/bat', year: 2023, tags: ['Hearing', 'Sleep'] }),
        M.normalizeRef({ type: 'article', title: 'Mole touch', doi: '10.4444/mole', year: 2022, tags: ['Touch'] })]).ids;
      S.setConcepts([{ name: 'Senses', words: ['Vision', 'Touch'] }, { name: 'Night', words: ['Moon'] }]);
    });
    await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(700);
    await page.click(V + ' .feed-boxes'); await wait(300);
  }
  const choose = async () => { await page.click(V + ' .ribbon-menu'); await wait(300); await page.locator('.sheet .action', { hasText: 'Choose several papers' }).click(); await wait(500); };
  const tags = (i) => page.evaluate((k) => TESS.store.get(window.__ids[k]).tags.join(','), i);
  const stars = (i) => page.evaluate((k) => TESS.store.get(window.__ids[k]).priority, i);
  const chip = (n) => page.locator('.bulk-edit .label-chip[data-name="' + n + '"]');
  const card = (t) => page.locator(V + ' .pcard', { hasText: t }).first();
  if (SHOTS) await page.screenshot({ path: SHOTS + '/bulk-list.png' });

  await choose(); await wait();
  ok(/Tap papers/.test(await page.textContent('.pick-bar')) && await page.isDisabled('.pick-edit') && await page.isDisabled('.pick-delete'), 'choosing starts with none');
  await card('Owl').locator('.pcard-title').click(); await card('Bat').locator('.pcard-title').click(); await wait();
  ok(/2 selected/.test(await page.textContent('.pick-bar')), 'two chosen: ' + await page.textContent('.pick-bar'));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/bulk-bar.png' });
  const fits = await page.$eval('.pick-bar', (b) => b.scrollWidth <= b.clientWidth + 1);
  ok(fits, 'the bar fits the phone');
  await page.click('.pick-edit'); await wait();
  ok(await chip('Sleep').getAttribute('aria-pressed') === 'true' && await chip('Hearing').getAttribute('aria-pressed') === 'mixed' && await chip('Touch').getAttribute('aria-pressed') === 'false', 'on, on some, off');
  ok(/1\/2/.test(await chip('Senses').textContent()), 'a Concept by its keywords: ' + await chip('Senses').textContent());
  ok(await page.isDisabled('.bulk-save'), 'nothing to apply yet');
  // off for all; on for all; a new keyword; a Concept; a new Concept; stars
  await chip('Sleep').click(); await chip('Hearing').click(); await chip('Night').click();
  await page.fill('.bulk-find', 'field work'); await page.click('.bulk-add-word');
  await page.fill('.bulk-find', 'flyers'); await page.click('.bulk-add-concept');
  await page.click('.bulk-stars .edit-star:nth-child(2)');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/bulk-sheet.png' });
  await page.click('.bulk-save'); await wait(500);
  ok(await tags(0) === 'Vision,Hearing,Field work,Flyers,Night' || (await tags(0)).split(',').sort().join() === 'Field work,Flyers,Hearing,Night,Vision', 'the first: ' + await tags(0));
  ok((await tags(1)).split(',').sort().join() === 'Field work,Flyers,Hearing,Night', 'the second: ' + await tags(1));
  ok(await tags(2) === 'Touch' && await stars(2) === 0, 'the one not chosen stays');
  ok(await stars(0) === 2 && await stars(1) === 2, 'two stars on both');
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join('+')).join('|')) === 'Senses:Vision+Touch|Night:Moon+Night|Flyers:Flyers', 'the Concepts: ' + await page.evaluate(() => JSON.stringify(TESS.store.concepts())));
  ok(!(await page.$('.pick-bar')), 'choosing is over');
  await page.click('.toast button'); await wait(400);
  ok(await tags(0) === 'Vision,Sleep' && await tags(1) === 'Hearing,Sleep' && await stars(0) === 0, 'Undo: ' + await tags(0) + ' / ' + await tags(1));
  ok(await page.evaluate(() => TESS.store.concepts().length) === 2, 'the new Concept goes too');

  // a Concept off: all its keywords go; all papers chosen at once; holding a paper starts too
  await card('Mole').click({ button: 'right' }); await wait(100);
  await page.click('.pick-all'); ok(/3 selected/.test(await page.textContent('.pick-bar')), 'all shown chosen');
  await page.click('.pick-edit'); await wait();
  await chip('Senses').click(); await chip('Senses').click();
  await page.click('.bulk-stars .edit-star:nth-child(1)'); await page.click('.bulk-save'); await wait(400);
  ok(await tags(0) === 'Sleep' && await tags(2) === '' && await stars(2) === 1, 'a Concept taken off: ' + await tags(0) + ' / ' + await tags(2));

  // in the boxes: the folded rows are chosen too
  while (!(await page.$(V + ' .shelf-cite'))) { await page.click(V + ' .feed-boxes'); await wait(300); }
  await choose(); await page.locator(V + ' .shelf-cite', { hasText: 'Alba' }).first().click(); await wait();
  ok(/1 selected/.test(await page.textContent('.pick-bar')) && await page.$(V + ' .shelf-cite.is-picked'), 'a folded row chosen');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/bulk-boxes.png' });
  await page.click('.pick-bar .icon-btn'); await wait();

  // ---- the paper's page: the type of the paper boxes; the abstract's lines closer
  await page.evaluate(() => window.__openDetailForTest(window.__ids[0])); await wait(500);
  const fonts = await page.evaluate(() => ['.d-title', '.d-source', '.d-abstract p'].map((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontFamily : ''; }));
  ok(fonts.every((f) => !/STIX/.test(f)), 'the paper\u2019s page in the app\u2019s own type: ' + fonts);
  const lh = await page.$eval('.d-abstract p', (e) => parseFloat(getComputedStyle(e).lineHeight) / parseFloat(getComputedStyle(e).fontSize));
  ok(lh < 1.4, 'closer lines: ' + lh);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/detail.png' });
  ok(!app.errors.length, 'no errors: ' + app.errors.join('; '));
  await app.browser.close();
  console.log('bulk-edit: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
