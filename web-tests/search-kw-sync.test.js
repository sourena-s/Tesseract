/*
 * The libraries' search box: the Concepts and keywords that match what is typed, from three letters on, under it; one
 * tapped filters the papers by it. And another device's changes: a newer copy on the account is brought in while the
 * app is on screen (not only at its start).
 * Run: node web-tests/search-kw-sync.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
async function until(fn, ms) { const end = Date.now() + (ms || 15000); while (Date.now() < end) { if (await fn()) return true; await wait(300); } return false; }

// as the server: the membership check
const NET = `window.__netFn = { status: function (b, net) { var m = net.members[net.session.user];
  return [200, { email: net.session.email, member: { name: m.name, route: m.route, affiliation: null, pmids: m.pmids }, terms: { version: '2026-12-09', accepted: true } }]; } };`;

(async () => {
  const app = await openApp({ stayHome: true, cloudScript: NET, cloud: { code: '123456', members: { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [], domain: 'uu.nl', messages_on: true } },
    follows: [], session: { email: 'a.muller@uu.nl', user: 'u-ann' } } });
  const page = app.page;
  await page.click('.tab[data-root=network]'); await wait(1500);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  await page.evaluate(() => {
    const M = TESS.model;
    TESS.store.importRefs([
      M.normalizeRef({ type: 'article', title: 'Microglia prune synapses', doi: '10.5555/s.1', tags: ['Microglia'] }),
      M.normalizeRef({ type: 'article', title: 'Astrocytes in sleep', doi: '10.5555/s.2', tags: ['Astrocytes', 'Sleep'] }),
      M.normalizeRef({ type: 'article', title: 'Owl retina', doi: '10.5555/s.3', tags: ['Retina'] })]);
    TESS.store.setConcepts([{ name: 'Glia', words: ['Microglia', 'Astrocytes'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  await page.click('.tab[data-root=folders]'); await wait(600);
  const row = '.view-folders .search-kw-row';
  if (await page.$('.view-folders .boxes-host')) { await page.click('.view-folders .feed-boxes'); await wait(500); }   // the papers one by one

  // ---- an open paper: 1 the first author, 2 the corresponding one, their institutions under the names
  await page.evaluate(() => TESS.store.importRefs([TESS.model.normalizeRef({ type: 'article', title: 'Owls hear in stereo', doi: '10.5555/af.1',
    authors: ['Strix, Bubo', 'Alba, Tyto', 'Otus, Asio'], affil: { first: 'Leiden University', corr: 'Erasmus MC', corrAt: 2 } })]));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  await page.fill('.view-folders .search-input', 'stereo'); await wait(700);
  await page.locator('.view-folders .pcard', { hasText: 'Owls hear in stereo' }).locator('.pcard-title').click(); await wait(600);
  const au = await page.evaluate(() => { const c = document.querySelector('.view-folders .pcard.is-open'); return c ? { line: c.querySelector('.pv-authors').textContent, aff: [...c.querySelectorAll('.pv-affil')].map((p) => p.textContent), col: getComputedStyle(c.querySelector('.pv-sup')).color } : null; });
  ok(au && /Bubo Strix1/.test(au.line) && /Asio Otus2/.test(au.line), 'the first author marked 1, the corresponding author 2: ' + (au && au.line));
  ok(au && au.aff.join('|') === '1 Leiden University|2 Erasmus MC', 'their institutions under the names: ' + (au && au.aff.join('|')));
  ok(au && /243, 182, 63/.test(au.col), 'the marks in colour');
  await page.fill('.view-folders .search-input', ''); await wait(500);

  // ---- the chips open: the first page shows the matches itself, each Concept with its keywords' tree, and the row waits
  if (!(await page.$('.view-folders .fold-handle.is-open'))) { await page.click('.view-folders .fold-btn'); await wait(500); }
  await page.fill('.view-folders .search-input', 'gli'); await wait(600);
  const tree = await page.evaluate(() => { const b = document.querySelector('.view-folders .kw-page1 .chip-tree-box'); return b ? b.querySelector('.is-concept').textContent + ':' + [...b.querySelectorAll('.chip-tree .label-chip')].map((c) => c.textContent).join(',') : ''; });
  ok(tree === 'Glia:Microglia,Astrocytes' && !(await page.isVisible(row)), 'three letters, chips open: the Concept with its keywords\u2019 tree, no row: ' + tree);
  const plain = await page.$$eval('.view-folders .kw-page1 .label-cloud:not(.is-found) .label-chip', (n) => n.map((c) => c.textContent));
  ok(plain.join() === '', 'the keywords that match are in the tree, not again: ' + plain.join());
  await page.locator('.view-folders .chip-tree .label-chip', { hasText: 'Astrocytes' }).click(); await wait(600);
  const after = await page.$$eval('.view-folders .pcard .pcard-title', (n) => n.filter((t) => t.offsetWidth).map((t) => t.textContent));
  ok(await page.inputValue('.view-folders .search-input') === '' && after.length === 1 && /Astrocytes in sleep/.test(after[0]), 'a keyword of the tree tapped: the search empty, its papers: ' + after.join(' | '));
  await page.fill('.view-folders .search-input', ''); await wait(400);
  const off = await page.$$eval('.view-folders .kw-page1 .label-chip.is-on', (n) => n.map((c) => c.textContent));
  for (const t of off) await page.locator('.view-folders .kw-page1 .label-chip.is-on', { hasText: t }).first().click();
  await wait(400);
  // no search: the Concepts first (dashed), then the keywords in none of them, then the rest
  const order = await page.evaluate(() => [...document.querySelectorAll('.view-folders .kw-page1 .label-chip, .view-folders .kw-page1 .words-break')].map((c) => c.classList.contains('words-break') ? '|' : c.textContent + (getComputedStyle(c).borderTopStyle === 'dashed' ? '*' : '')).join(','));
  ok(order === 'Glia*,Retina,Sleep,|,Astrocytes,Microglia' || order === 'Glia*,Sleep,Retina,|,Astrocytes,Microglia' || /^Glia\*,[A-Za-z]+,[A-Za-z]+,\|,[A-Za-z]+,[A-Za-z]+$/.test(order) && /\|,(Astrocytes,Microglia|Microglia,Astrocytes)$/.test(order), 'Concepts, then keywords in none, then the rest: ' + order);
  // a keyword spelled exactly as a Concept is merged into it: one chip, never a leaf of its own tree
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Sleep', words: ['Sleep', 'Astrocytes'] }])));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  const sleeps = await page.$$eval('.view-folders .kw-page1 .label-chip', (n) => n.filter((c) => c.textContent === 'Sleep').map((c) => c.classList.contains('is-concept')));
  ok(sleeps.join() === 'true', 'the keyword Sleep and the Concept Sleep: one chip, the Concept: ' + sleeps.join());
  await page.fill('.view-folders .search-input', 'slee'); await wait(600);
  const leaves = await page.evaluate(() => [...document.querySelectorAll('.view-folders .chip-tree-box')].map((b) => b.querySelector('.is-concept').textContent + ':' + [...b.querySelectorAll('.chip-tree .label-chip')].map((c) => c.textContent).join(',')).join(' '));
  ok(leaves === 'Sleep:Astrocytes', 'its tree has no leaf of its own name: ' + leaves);
  await page.fill('.view-folders .search-input', ''); await wait(400);
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().filter((c) => c.name !== 'Sleep')));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  // folded: the matches show in a row under the search
  await page.click('.view-folders .fold-btn'); await wait(500);

  // ---- the search box
  await page.fill('.view-folders .search-input', 'gl'); await wait(500);
  ok(!(await page.isVisible(row)), 'two letters: no chips yet');
  await page.fill('.view-folders .search-input', 'gli'); await wait(500);
  ok(await page.isVisible(row) && await page.locator(row + ' .concept-chip', { hasText: 'Glia' }).count() === 1, 'three letters: the Concept that matches');
  await page.fill('.view-folders .search-input', 'micro'); await wait(500);
  const chips = await page.$$eval(row + ' .label-chip', (n) => n.map((c) => c.textContent));
  ok(chips.join() === 'Microglia', 'the keyword that matches, as it is typed: ' + chips.join());
  await page.locator(row + ' .label-chip', { hasText: 'Microglia' }).click(); await wait(500);
  ok(await page.inputValue('.view-folders .search-input') === '' && !(await page.isVisible(row)), 'tapped: the search box empty, the chips gone');
  const titles = await page.$$eval('.view-folders .pcard .pcard-title', (n) => n.filter((t) => t.offsetWidth).map((t) => t.textContent));
  ok(titles.length === 1 && /Microglia prune/.test(titles[0]), 'and the papers with that keyword: ' + titles.join(' | '));

  // ---- another device's changes, brought in while the app is on screen
  ok(await until(() => page.evaluate(() => !!(window.Android.__net.backups && window.Android.__net.backups['u-ann'])), 30000), 'this device saved its copy to the account');
  await page.evaluate(() => {
    // the other device's copy: this library and one more paper (as text, unpacked)
    const net = window.Android.__net;
    const j = JSON.parse(TESS.store.backupWithoutNotes(TESS.store.fullBackup()));
    j.refs.push(TESS.model.normalizeRef({ type: 'article', title: 'Added on the phone', doi: '10.5555/phone.1', tags: ['Retina'] }));
    net.backup = net.backups['u-ann'] = { data: JSON.stringify(j), encoding: 'json', papers: j.refs.length, at: new Date(Date.now() + 1000).toISOString() };
  });
  // back on screen (as when the laptop's tab is looked at again): it asks the account at once
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok(await until(() => page.evaluate(() => TESS.store.all({}).some((r) => r.doi === '10.5555/phone.1')), 12000), 'the paper added on the other device is here');
  ok(await page.evaluate(() => TESS.store.all({}).length) === 5, 'and nothing was removed');

  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  console.log('search-kw-sync: ' + passed + ' passed, ' + failed + ' failed');
  await app.browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
