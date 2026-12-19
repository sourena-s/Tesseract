/*
 * The logic editor for authors and journals: chips as in the Keywords subtab; tapped, into the line being built,
 * joined by "and", or by "or" between ( and ); held, a Concept's keywords or a keyword's aliases open under it. A small
 * find box narrows the chips. Also: a paper swiped left keeps its height and shows only its title and the red line;
 * a paper closed by a tap brings its title to where the finger left the screen.
 * Run: node web-tests/logic-build.test.js   (needs Playwright)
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
    const l = [];
    for (let i = 0; i < 12; i++) l.push(M.normalizeRef({ type: 'article', title: 'Filler paper number ' + i, doi: '10.4444/f' + i, tags: ['Sleep'], abstract: ('Long abstract text that goes on. ').repeat(40) }));
    l.push(M.normalizeRef({ type: 'article', title: 'Tau and microglia', doi: '10.4444/t', tags: ['Tau', 'Amyloid', 'Microglia'], authors: ['Noctua, A'], journal: 'Brain' }));
    S.importRefs(l);
    S.addAliases('Tau', ['MAPT']);
    S.setConcepts([{ name: 'Glia', words: ['Microglia', 'Astrocytes'] }]);
  });
  await page.evaluate(() => TESS.views.editJournalGroups());
  await page.waitForSelector('.sheet .kw-editor', { timeout: 5000 });
  const kw = (t) => page.locator('.sheet .kw-pick-cloud > .label-chip', { hasText: new RegExp('^' + t + '$') });
  const line = () => page.textContent('.sheet .kw-build-line');
  ok(await page.$('.sheet .kw-pick-cloud .label-chip') && await page.$('.sheet .kw-pick-concepts .concept-chip .concept-count'), 'chips as in the Keywords subtab, Concepts with their counts');
  await page.click('.sheet .kw-paren >> text="("'); await kw('Tau').click(); await kw('Amyloid').click();
  await page.click('.sheet .kw-paren >> text=")"');
  await kw('Microglia').click();
  ok(/^\(\s*Tau\s*or\s*Amyloid\s*\)\s*and\s*Microglia$/.test((await line()).replace(/\s+/g, ' ').trim()), 'or inside brackets, and between: ' + await line());
  // held: a Concept's keywords, a keyword's aliases
  await page.locator('.sheet .kw-pick-concepts .concept-chip', { hasText: 'Glia' }).dispatchEvent('contextmenu'); await wait(150);
  ok(/Keywords of Glia\s*Microglia\s*Astrocytes/.test(await page.textContent('.sheet .kw-pick-row')), 'a Concept held: its keywords under it');
  await kw('Tau').dispatchEvent('contextmenu'); await wait(150);
  ok(/Aliases of Tau\s*MAPT/.test(await page.textContent('.sheet .kw-pick-row')), 'a keyword held: its aliases');
  // the find box narrows the chips
  await page.fill('.sheet .kw-find', 'amy'); await page.dispatchEvent('.sheet .kw-find', 'input'); await wait(100);
  const nar = (await page.$$eval('.sheet .kw-pick-cloud > .label-chip', (n) => n.map((c) => c.textContent))).join();
  ok(nar === 'Amyloid', 'the small box narrows the chips: ' + nar);
  await page.fill('.sheet .kw-find', ''); await page.dispatchEvent('.sheet .kw-find', 'input');
  await page.click('.sheet .kw-build-add'); await wait(150);
  ok(/Tau\s*or\s*Amyloid/.test(await page.textContent('.sheet .kw-groups')), 'added as a line');
  ok(await page.$eval('.sheet .sheet-buttons .btn-primary', (b) => b.classList.contains('btn-small')), 'small buttons');
  await page.click('.sheet .sheet-buttons .btn-primary'); await wait(300);
  const saved = await page.evaluate(() => TESS.store.journalGroups().groups);
  ok(saved[0] === '(Tau | Amyloid), Microglia', 'saved: ' + saved);
  const m = await page.evaluate(() => { const r = TESS.logic.compile(['(Tau | Amyloid), Microglia'], []); return [r.matches('Amyloid and microglia'), r.matches('Tau alone')]; });
  ok(m[0] && !m[1], 'matched as written');

  // a paper swiped left: the same height, only its title and the red line
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(700);
  if (!(await page.isVisible('.view-folders .pcard'))) { await page.click('.view-folders .feed-boxes'); await wait(600); }
  // All above the cross: every chip of the page on, tapped again: off
  // (on the first page, Concepts: another Concept so there are two chips)
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Rest', words: ['Sleep'] }])));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(700);
  // (tapped as the other tests tap the square beside it)
  const tapAll = () => page.evaluate(() => document.querySelector('.view-folders .kw-page .filter-all').click());
  const grip = page.locator('.view-folders .split-knob:visible').first();
  if ((await grip.getAttribute('aria-expanded')) !== 'true') { await grip.click(); await wait(400); }
  await tapAll(); await wait(400);
  const onAll = await page.$$eval('.view-folders .kw-page:nth-child(1) .label-chip', (n) => n.map((c) => c.classList.contains('is-on')));
  ok(onAll.length >= 2 && onAll.every(Boolean), 'All: every chip of the page on: ' + onAll);
  ok(await page.$eval('.view-folders .kw-page .filter-all', (b) => b.textContent) === 'None', 'then it says None');
  await tapAll(); await wait(400);
  ok((await page.$$eval('.view-folders .kw-page:nth-child(1) .label-chip.is-on', (n) => n.length)) === 0, 'again (None): off');
  const card = page.locator('.view-folders .pcard', { hasText: 'Tau and microglia' }).first();
  await card.scrollIntoViewIfNeeded();
  const h0 = (await card.boundingBox()).height;
  const b = await card.locator('.pcard-head').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 15); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(b.x + b.width / 2 - i * 20, b.y + 15); await wait(16); }
  await page.mouse.up(); await wait(400);
  const h1 = (await card.boundingBox()).height;
  ok(Math.abs(h1 - h0) < 2, 'swiped left: the same height: ' + h0 + ' / ' + h1);
  ok(!(await card.locator('.pcard-tags').isVisible()) && /will be deleted/.test(await card.textContent()), 'its keywords gone, the red line there');
  await card.locator('.pcard-head').click(); await wait(300);
  ok(await card.locator('.pcard-tags').isVisible(), 'tapped: as it was');

  // a long abstract closed by a tap low on it: the title comes to the finger
  const f = page.locator('.view-folders .pcard', { hasText: 'Filler paper number 9' }).first();
  await f.scrollIntoViewIfNeeded();
  await f.locator('.pcard-title').click(); await wait(500);
  await f.evaluate((c) => { const sc = c.closest('.view-body'); sc.scrollTop += c.querySelector('.pcard-title').getBoundingClientRect().top - sc.getBoundingClientRect().top - 20; }); await wait(200);
  // (a tap on the paper's head closes it: here on its source line, under the title)
  const meta = await f.locator('.pcard-head .pcard-meta, .pcard-head .pcard-tags').first().boundingBox();
  const y = meta.y + meta.height / 2;
  await page.mouse.click(meta.x + 30, y); await wait(500);
  const t = await f.locator('.pcard-title').boundingBox();
  ok(Math.abs(t.y + t.height / 2 - y) < 30, 'closed: its title where the finger left (' + Math.round(t.y + t.height / 2) + ' / ' + Math.round(y) + ')');
  // swiped right on an open paper: the abstract closes, its title where the finger left
  const f2 = page.locator('.view-folders .pcard', { hasText: 'Filler paper number 10' }).first();
  await f2.scrollIntoViewIfNeeded();
  await f2.locator('.pcard-title').click(); await wait(500);
  // scrolled so its title is near the top (there is room to bring it down to the finger)
  await f2.evaluate((c) => { const sc = c.closest('.view-body'); sc.scrollTop += c.querySelector('.pcard-title').getBoundingClientRect().top - sc.getBoundingClientRect().top - 20; }); await wait(200);
  const fb = await f2.locator('.pcard-fold').boundingBox();
  const y2 = Math.min(fb.y + fb.height - 30, 400);   // (within what the list can scroll back)
  await page.mouse.move(fb.x + 40, y2); await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(fb.x + 20 + i * 25, y2); await wait(16); }
  await page.mouse.up();
  await wait(500);
  const t2 = await f2.locator('.pcard-title').boundingBox();
  ok(!(await f2.evaluate((c) => c.classList.contains('is-open'))) && Math.abs(t2.y + t2.height / 2 - y2) < 30, 'swiped right: closed, its title where the finger left (' + Math.round(t2.y + t2.height / 2) + ' / ' + Math.round(y2) + ')');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('logic-build: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
