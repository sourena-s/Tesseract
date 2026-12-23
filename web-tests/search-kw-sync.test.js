/*
 * The libraries' search box: the Concepts and keywords that match what is typed, from three letters on, under it; one
 * tapped filters the papers by it. And another device's changes: a newer copy on the account is brought in while the
 * app is on screen (not only at its start).
 * Run: node web-tests/search-kw-sync.test.js   (Playwright)
 */
'use strict';
const { openApp, dragFold, splitTap } = require('./harness');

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
    TESS.store.setConcepts([{ name: 'Glia', words: ['Glia', 'Microglia', 'Astrocytes'] }]);   // (its own name among its keywords, as the Tree makes them)
    TESS.store.addAliases('Sleep', ['Slumber', 'Slumbers', 'Sleeps']);   // (plurals: not shown, singular only)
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
  // the first author corresponding: only 1, one line; someone else at the same institution: 1 too, the line once
  await page.evaluate(() => TESS.store.importRefs([
    TESS.model.normalizeRef({ type: 'article', title: 'Owls nest alone', doi: '10.5555/af.2', authors: ['Strix, Bubo', 'Alba, Tyto'], affil: { first: 'Leiden University', corr: 'Leiden University', corrAt: 0 } }),
    TESS.model.normalizeRef({ type: 'article', title: 'Owls nest together', doi: '10.5555/af.3', authors: ['Strix, Bubo', 'Alba, Tyto'], affil: { first: 'Leiden University', corr: 'Leiden University', corrAt: 1 } })]));
  for (const [t, want] of [['alone', 'Bubo Strix1, Tyto Alba'], ['together', 'Bubo Strix1, Tyto Alba1']]) {
    await page.fill('.view-folders .search-input', 'nest ' + t); await wait(700);
    await page.locator('.view-folders .pcard', { hasText: 'Owls nest ' + t }).locator('.pcard-title').click(); await wait(600);
    const r = await page.evaluate(() => { const c = document.querySelector('.view-folders .pcard.is-open'); return c ? c.querySelector('.pv-authors').textContent + ' | ' + [...c.querySelectorAll('.pv-affil')].map((p) => p.textContent).join('|') : ''; });
    ok(r === want + ' | 1 Leiden University', 'one number per institution, each line once (' + t + '): ' + r);
    await page.locator('.view-folders .pcard.is-open .pcard-title').click(); await wait(400);
  }
  await page.fill('.view-folders .search-input', ''); await wait(500);

  // ---- the chips open: the first page shows the matches itself, each Concept with its keywords' tree, and the row waits
  if (!(await page.$('.view-folders .fold-handle.is-open'))) { await splitTap(page, '.view-folders'); await wait(500); }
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
  // no search: the Concepts first (dashed), then only the keywords in none of them (the others in their trees)
  const order = await page.evaluate(() => [...document.querySelectorAll('.view-folders .kw-page1 .label-chip, .view-folders .kw-page1 .words-break')].map((c) => c.classList.contains('words-break') ? '|' : c.textContent + (getComputedStyle(c).borderTopStyle === 'dashed' ? '*' : '')).join(','));
  ok(order === 'Glia,No concept', 'the Concepts only, then No concept (no keywords of their own section): ' + order);
  // No concept held: its keywords in a window until closed; a Concept tapped: its window for three seconds
  const nc = page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^No concept$/ });
  const nb = await nc.boundingBox();
  await page.mouse.move(nb.x + 10, nb.y + 6); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(300);
  const win = await page.$$eval('.concept-window .tree-kw', (n) => n.map((c) => c.textContent).sort().join());
  const als = await page.$$eval('.concept-window .tree-alias', (n) => n.map((c) => c.textContent).join());
  ok(win === 'Retina,Sleep' && await nc.evaluate((c) => !c.classList.contains('is-on') && c.classList.contains('is-linked')), 'No concept held: not switched on, lighter, its keywords in a window: ' + win);
  const gap = await page.evaluate(() => { const c = [...document.querySelectorAll('.view-folders .label-chip.is-concept')].find((x) => x.textContent === 'No concept'); return Math.round(document.querySelector('.concept-window').getBoundingClientRect().top - c.getBoundingClientRect().bottom); });
  ok(gap === 1 && !(await page.$('.cw-link')), 'the window right under the chip, no line: ' + gap);
  ok(als === 'Slumber', 'a keyword\u2019s aliases on branches under it, singular only: ' + als);
  // the window: the Tree itself (as in edit mode): no chips, no line to the chip above
  ok(!(await page.$('.concept-window .label-chip')) && !(await page.$('.concept-window .cw-bend path[d]')) && !!(await page.$('.concept-window .kw-tree')), 'the Tree itself: names, no chips, no line to the chip');
  await wait(3500);
  ok(!!(await page.$('.concept-window')), 'held: it stays');
  await page.click('.concept-window .cw-close'); await wait(300);
  ok(!(await page.$('.concept-window')) && !(await page.$('.label-chip.is-linked')), 'its close button: gone, the chip its own colour again');
  const gb = await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Glia$/ }).boundingBox();
  await page.mouse.move(gb.x + 8, gb.y + 5); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(300);
  const gl = await page.$$eval('.concept-window .tree-kw', (n) => n.map((c) => c.textContent).sort().join());
  ok(gl === 'Astrocytes,Microglia', 'Glia held: no branch spelled Glia: ' + gl);
  // edit: the Keywords tab's Tree for Glia, in edit mode, its tools in the window; a keyword chosen, deleted (out of
  // the Concept); the window stays through a tap outside and the Tree's pencil off; its close button: the window goes
  await page.click('.concept-window .tree-tool-edit'); await wait(400);
  const tools = await page.$$eval('.concept-window .tree-tool', (n) => n.filter((b) => b.offsetWidth).map((b) => b.getAttribute('aria-label')).join());
  ok(tools === 'Edit mode,Rename,Merge,Delete' && !!(await page.$('.concept-window .tree-mov')), 'edit: the Tree\u2019s tools and its move icons: ' + tools);
  await page.locator('.concept-window .tree-name', { hasText: /^Astrocytes$/ }).click(); await wait(200);
  await page.click('.concept-window .tree-tool-delete'); await wait(400);
  if (await page.$('.dialog .btn-danger')) { await page.click('.dialog .btn-danger'); await wait(400); }
  await page.mouse.click(30, 700); await wait(300);
  const left = await page.evaluate(() => TESS.store.concepts().filter((c) => c.name === 'Glia')[0].words.join());
  ok(left === 'Glia,Microglia' && !!(await page.$('.concept-window.is-editing')), 'Astrocytes out of Glia, the window kept through a tap outside: ' + left);
  await page.click('.concept-window .tree-tool-edit'); await wait(400);
  ok(!!(await page.$('.concept-window')) && !(await page.$('.concept-window.is-editing')) && !(await page.$('.concept-window .tree-mov')), 'the Tree\u2019s pencil off: the window stays, its tree in view again');
  await page.click('.concept-window .cw-close'); await wait(300);
  ok(!(await page.$('.concept-window')), 'its close button: the window goes');
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().map((c) => c.name === 'Glia' ? { name: 'Glia', words: ['Glia', 'Microglia', 'Astrocytes'] } : c)));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  // a Concept with nothing under it, held: its window all the same (a tree of one, to add keywords to it); not switched on
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Empty', words: ['Empty'] }])));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  const eb = await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Empty$/ }).boundingBox();
  if (eb) { await page.mouse.move(eb.x + 8, eb.y + 5); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(400); }
  ok(eb && (await page.$$eval('.concept-window .tree-concept', (n) => n.map((x) => x.textContent).join())) === 'Empty' && !(await page.$('.concept-window .tree-kw')) && !(await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Empty$/ }).evaluate((c) => c.classList.contains('is-on'))), 'nothing under it, held: its window, the tree of one; not switched on');
  await page.click('.concept-window .cw-close'); await wait(300);
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().filter((c) => c.name !== 'Empty')));
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Glia$/ }).click(); await wait(400);
  ok(!(await page.$('.concept-window')) && await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Glia$/ }).evaluate((c) => c.classList.contains('is-on')), 'a Concept tapped: on, no window (only a hold shows it)');
  await page.locator('.view-folders .kw-page1 .label-chip', { hasText: /^Glia$/ }).click(); await wait(400);
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(300);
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
  if (await page.$('.view-folders .fold-handle.is-open')) { await splitTap(page, '.view-folders'); await wait(500); }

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
  ok(await page.evaluate(() => TESS.store.all({}).length) === 7, 'and nothing was removed');

  // ---- the split bar: three places; a tap or hold on an empty place among the chips; bright yellow up or down
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  const st = () => page.evaluate(() => { const v = document.querySelector('.view-folders'), f = v.querySelector('.fold-handle'), b = f.querySelector('.split-knob');
    return (!f.classList.contains('is-open') ? 'up' : v.classList.contains('split-full') ? 'down' : 'middle') + (b.classList.contains('is-edge') ? '*' : ''); });
  if ((await st()).indexOf('up') !== 0) { await splitTap(page, '.view-folders'); await wait(400); }
  ok(await st() === 'up*', 'folded up: the button bright yellow');
  await dragFold(page, '.view-folders', 1); await wait(500);
  ok(await st() === 'middle', 'dragged down: the middle, the button as before');
  const hMid = await page.$eval('.view-folders .kw-pages', (p) => p.getBoundingClientRect().height);
  await page.setViewportSize({ width: 412, height: 520 }); await wait(400);   // a keyboard
  const hKb = await page.$eval('.view-folders .kw-pages', (p) => p.getBoundingClientRect().height);
  await page.setViewportSize({ width: 412, height: 860 }); await wait(400);
  ok(Math.abs(hMid - hKb) < 1, 'the keyboard coming: the split stays where it is (' + hMid + ', ' + hKb + ')');
  // anywhere in between, no snapping: where the knob is let go
  const chipsH = () => page.$eval('.view-folders .labels-top', (p) => Math.round(p.getBoundingClientRect().height));
  const h1 = await chipsH();
  await dragFold(page, '.view-folders', 1, 70); await wait(400);
  const h2 = await chipsH();
  ok(await st() === 'middle' && Math.abs(h2 - h1 - 61) <= 6, 'the knob dragged 70px down: the chips as much taller, less the first 9px (a tap is never quite still) (' + h1 + ', ' + h2 + ')');
  await dragFold(page, '.view-folders', -1, 33); await wait(400);
  const h3 = await chipsH();
  ok(Math.abs(h2 - h3 - 24) <= 6, 'and 33px up: as much shorter (' + h3 + ')');
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(600);
  ok(Math.abs((await chipsH()) - h3) <= 2, 'the split kept, coming back');
  await wait(3300);
  ok(await page.$eval('.view-folders .split-knob', (k) => k.classList.contains('is-faint') && getComputedStyle(k).opacity < 0.7), 'the knob faint after a few seconds');
  const kb = await page.$eval('.view-folders .split-knob', (k) => { const r = k.getBoundingClientRect(); return [r.width, r.height]; });
  ok(kb[0] >= 24 && kb[1] >= 28, 'a grip: slim, but big enough for a thumb (' + kb + ')');
  await dragFold(page, '.view-folders', 1, 2000); await wait(500);
  ok(await st() === 'down*' && !(await page.isVisible('.view-folders .view-body')), 'dragged down again: the chips alone, the button bright yellow');
  await dragFold(page, '.view-folders', -1, 200); await wait(500);
  ok(await st() === 'middle', 'dragged up: in between again');
  await dragFold(page, '.view-folders', -1, 2000); await wait(500);
  ok(await st() === 'up*', 'dragged to the top: folded');
  await splitTap(page, '.view-folders'); await wait(500);
  ok(await st() === 'middle', 'a tap: open again');
  const emptyTap = async () => { const ib = await page.locator('.view-folders .labels-inner').boundingBox(); await page.mouse.click(ib.x + ib.width - 4, ib.y + ib.height - 4); await wait(500); };
  // two places only, one tap each: under the chips, the bottom (never folded up by a tap)
  const grip = async () => { await page.click('.view-folders .split-knob.is-right'); await wait(450); };
  await emptyTap(); ok(await st() === 'middle', 'dragged before: a tap on an empty place puts it under the chips');
  await emptyTap(); ok(await st() === 'down*', 'again: all the way down');
  await emptyTap(); ok(await st() === 'middle', 'again: back under the chips');
  const went = [];
  for (let i = 0; i < 6; i++) { await grip(); went.push(await st()); }
  ok(went.join() === 'down*,middle,down*,middle,down*,middle', 'the grip tapped six times: down and under the chips in turn: ' + went);
  await page.evaluate(() => { const k = document.querySelector('.view-folders .split-knob.is-right'); k.click(); k.click(); }); await wait(450);
  ok(await st() === 'down*', 'two clicks for one touch count once');
  await grip();
  // the topic: a slider above the timeline (no button beside the search box)
  ok(!(await page.$('.view-folders .topic-btn')) && !!(await page.$('.view-folders .lib-span.is-right .lib-span-tick:text-is("Journals")')), 'the topic slider at the right of the chips, no topic button');

  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  console.log('search-kw-sync: ' + passed + ' passed, ' + failed + ' failed');
  await app.browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
