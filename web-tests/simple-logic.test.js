/*
 * The Simple version's search logic (Search: Authors and Journals). Each author or journal read is an OR of its own:
 * an author brings all their papers (a switch: only as first, last or corresponding author), a journal the papers that
 * mention any of the keywords under Journals. Read in the search results adds at once; Reading, or the x, stops (with
 * Undo). What was made in the Advanced version is shown greyed out and frozen. All of it is the same logic in Advanced.
 * Also: an author tapped in the Public library's network filters only while the network shows.
 * Run: node web-tests/simple-logic.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }

const work = (i) => ({ id: 'https://openalex.org/W' + i, doi: 'https://doi.org/10.5555/found.' + i, display_name: 'Tau paper number ' + i, type: 'article', publication_year: 2023,
  authorships: [{ author: { display_name: 'Bubo Strix' }, author_position: 'first' }], primary_location: { source: { display_name: 'Neuron' } } });
const http = {
  'api.openalex.org/works': { status: 200, body: JSON.stringify({ meta: { count: 2 }, results: [work(1), work(2)] }) },
  'api.openalex.org/authors': { status: 200, body: JSON.stringify({ results: [{ id: 'https://openalex.org/A1', display_name: 'Tau Strix', works_count: 12, last_known_institutions: [{ display_name: 'Leiden University' }], topics: [] }] }) },
  'api.openalex.org/sources': { status: 200, body: JSON.stringify({ results: [{ id: 'https://openalex.org/S1', display_name: 'Tau Journal', works_count: 100, host_organization_name: 'Elsevier' }] }) }
};
const vis = '.view-library ';
const rows = (page) => page.$$eval(vis + '.reading-body .logic-row', (r) => r.map((x) => (x.classList.contains('is-frozen') ? '~' : '') + x.querySelector('.logic-name').textContent.trim()).join('|'));

async function simpleLogic() {
  const app = await openApp({ stayHome: true, http });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => {
    const S = TESS.store;
    S.addFollow({ kind: 'author', label: 'Athene Noctua', oa: 'filter=author.id:A9', keywords: ['Owls, Vision'] });
    const t = S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A8', keywords: [] }); S.setReadsAll(t, true);
    S.addFollow({ kind: 'journal', label: 'Brain', oa: 'filter=primary_location.source.id:S9', keywords: ['Memory'] });
    S.setJournalGroups(['Owls', 'Sleep, Memory']);
    TESS.views.setMode('simple');
  });
  await page.click('.tab[data-root=library]'); await wait(500);
  ok(await page.$$eval(vis + '.search-tabs button', (b) => b.map((x) => x.textContent).join('|')) === 'Authors|Journals', 'Search: Authors and Journals under the search');
  await page.click(vis + '.search-tabs [data-sub=authors]'); await wait(500);
  ok(await rows(page) === '~Athene Noctua|Tyto Alba', 'Authors: one made in Advanced (keywords of its own) frozen, one with all papers not: ' + await rows(page));
  ok(/Greyed out: made in the Advanced version/.test(await page.textContent(vis + '.simple-frozen-note')), 'a note says why');
  ok(await page.$$eval(vis + '.logic-row.is-frozen button', (b) => b.length) === 0, 'the frozen row has nothing to tap');
  ok(/Owls/.test(await page.textContent(vis + '.logic-row.is-frozen')), 'and shows what it reads');
  // the switch: only as first, last or corresponding author
  await page.locator(vis + '.simple-row', { hasText: 'Tyto Alba' }).locator('.logic-switch').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.follows().find((f) => f.label === 'Tyto Alba').oa === 'filter=author.id:A8;senior'), 'first, last or corresponding author: switched on');
  ok(await page.getAttribute(vis + '.simple-row .logic-switch', 'aria-checked') === 'true', 'and shown on');
  // the x: no longer, with Undo (the switch kept)
  await page.locator(vis + '.simple-row', { hasText: 'Tyto Alba' }).locator('.simple-remove').click(); await wait(400);
  ok(await rows(page) === '~Athene Noctua' && /No longer reading Tyto Alba/.test(await page.textContent('#toasts')), 'x: no longer read');
  await page.click('#toasts .toast-action'); await wait(500);
  ok(await page.evaluate(() => { const f = TESS.store.follows().find((x) => x.label === 'Tyto Alba'); return f && TESS.store.readsAll(f.id) && f.senior; }), 'Undo: read again, all papers, the switch as it was');
  // Journals: frozen journal, keywords (plain ones removable, groups frozen), add
  await page.click(vis + '.search-tabs [data-sub=journals]'); await wait(500);
  ok(await rows(page) === '~Brain', 'Journals: one made in Advanced, frozen');
  const chips = await page.$$eval(vis + '.simple-kw', (c) => c.map((x) => (x.classList.contains('is-frozen') ? '~' : '') + x.textContent.trim()).join('|'));
  ok(/^Owls\|~Sleep\s*and\s*Memory$/.test(chips), 'the keywords: Owls removable, Sleep and Memory frozen: ' + chips);
  await page.fill(vis + '.simple-kw-input', 'Hippocampus, Owls'); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => TESS.store.journalGroups().groups.join('/')) === 'Owls/Sleep, Memory/Hippocampus', 'a keyword added as a new OR (one already there is not added twice)');
  await page.locator(vis + '.simple-kw', { hasText: 'Owls' }).locator('.simple-kw-x').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.journalGroups().groups.join('/')) === 'Sleep, Memory/Hippocampus', 'x: removed');
  await page.click('#toasts .toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.journalGroups().groups.indexOf('Owls') >= 0), 'Undo: back');
  // Read in the search results: at once, no sheet
  await page.fill(vis + '.search-input', 'tau'); await page.waitForSelector(vis + '.read-btn', { timeout: 8000 }); await wait(800);
  const reads = page.locator(vis + '.read-btn');
  ok(await reads.count() === 2, 'Read beside the journal and the author');
  await reads.nth(1).click(); await wait(500);
  ok(!(await page.$('.sheet')) && await page.evaluate(() => { const f = TESS.store.follows().find((x) => x.label === 'Tau Strix'); return f && TESS.store.readsAll(f.id) && !f.keywords.length && !f.senior; }), 'an author: read at once, all their papers');
  ok(/All new papers by Tau Strix/.test(await page.textContent('#toasts')) && await reads.nth(1).textContent() === 'Reading', 'said, and the button says Reading');
  await reads.nth(0).click(); await wait(500);
  ok(!(await page.$('.sheet')) && await page.evaluate(() => { const f = TESS.store.follows().find((x) => x.label === 'Tau Journal'); return f && !f.keywords.length && TESS.store.followOptions(f.id).global; }), 'a journal: read at once, with the keywords');
  ok(await reads.nth(0).textContent() === 'Reading', 'Reading');
  await reads.nth(0).click(); await wait(500);
  ok(await page.evaluate(() => !TESS.store.follows().some((x) => x.label === 'Tau Journal')) && await reads.nth(0).textContent() === 'Read', 'Reading tapped: no longer');
  await page.click('#toasts .toast-action'); await wait(500);
  ok(await page.evaluate(() => TESS.store.follows().some((x) => x.label === 'Tau Journal')) && await reads.nth(0).textContent() === 'Reading', 'Undo: read again');
  // one made in Advanced is not changed from Simple
  await page.evaluate(() => { const S = TESS.store, f = S.follows().find((x) => x.label === 'Tau Strix'); S.setFollow(f.id, f.oa, ['Tangles']); S.setReadsAll(f.id, false); });
  await reads.nth(1).click(); await wait(400);
  ok(/Made in the Advanced version/.test(await page.textContent('#toasts')) && await page.evaluate(() => TESS.store.follows().some((x) => x.label === 'Tau Strix')), 'one with keywords of its own: not stopped from Simple, said');
  // carried over to Advanced: the same logic
  await page.evaluate(() => { const S = TESS.store, f = S.follows().find((x) => x.label === 'Tau Strix'); S.setFollow(f.id, f.oa, []); S.setReadsAll(f.id, true); TESS.views.setMode('advanced'); });
  await page.fill(vis + '.search-input', ''); await wait(300);
  await page.click(vis + '.search-tabs [data-sub=authors]'); await wait(600);
  const tau = page.locator(vis + '.logic-row', { hasText: 'Tau Strix' });
  ok(await tau.count() === 1 && await tau.locator('.logic-tick', { hasText: 'Read all papers' }).getAttribute('aria-checked') === 'true', 'Advanced: the author, Read all papers ticked');
  await page.click(vis + '.search-tabs [data-sub=journals]'); await wait(600);
  ok(await page.locator(vis + '.logic-row', { hasText: 'Tau Journal' }).locator('.logic-tick', { hasText: 'Include global keywords' }).getAttribute('aria-checked') === 'true', 'the journal, with the global keywords');
  ok(/Hippocampus/.test(await page.textContent(vis + '.logic-global')) && /Owls/.test(await page.textContent(vis + '.logic-global')), 'which are the keywords added in Simple');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

// an author tapped in the Public library's network: only while the network shows (it once stayed, unseen)
async function networkPick() {
  const app = await openApp({ stayHome: true });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model, A = window.Android;
    S.importRefs([['Alba, Tyto', 'Strix, Bubo'], ['Strix, Bubo', 'Noctua, Athene'], ['Alba, Tyto', 'Noctua, Athene']]
      .map((a, i) => M.normalizeRef({ type: 'article', title: 'Owls ' + i, doi: '10.2/o' + i, year: 2024, authors: a, tags: ['Owls'] })));
    const fid = S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A2', keywords: [] }); S.setReadsAll(fid, true);
    const add = (n, title, who) => A.dbExec('INSERT INTO feed (follow_id, key, kind, raw, pubdate, found, state) VALUES (?, ?, ?, ?, ?, ?, 1)', JSON.stringify([fid, 'doi:10.3/p' + n, 'openalex',
      JSON.stringify({ id: 'https://openalex.org/WP' + n, doi: 'https://doi.org/10.3/p' + n, display_name: title, type: 'article', publication_year: 2026, publication_date: '2026-12-10',
        authorships: who.map((x, i) => ({ author: { id: 'AX' + n + i, display_name: x }, author_position: i ? 'last' : 'first' })), primary_location: { source: { display_name: 'Nature' } } }), '2026-12-10', Date.now() - n]));
    add(1, 'Strix writes about owls', ['Bubo Strix', 'Someone Else']);
    add(2, 'A paper by nobody here', ['Someone Else']);
    add(3, 'A third paper', ['Other Person']);
  });
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  await page.locator('.action', { hasText: 'Reading network' }).click(); await wait(900);
  await page.click('.rg-use'); await wait(300);
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await page.click('.tab[data-root=feed]'); await wait(900);
  const n = () => page.$$eval('.view-feed .view-body .pcard', (x) => x.length);
  await page.click('.view-feed .feed-net-btn'); await wait(600);
  await page.locator('.view-feed .feed-net-node.has-papers').first().click(); await wait(500);
  ok(await n() === 1, 'an author tapped in the network: only their papers');
  await page.click('.view-feed .fold-btn'); await wait(500);
  ok(await n() === 3, 'the network folded away: every paper again');
  await page.click('.view-feed .fold-btn'); await wait(500);
  ok(!(await page.$('.view-feed .feed-net-node.is-on')), 'opened again: no author tapped');
  await page.locator('.view-feed .feed-net-node.has-papers').first().click(); await wait(500);
  await page.click('.tab[data-root=folders]'); await wait(400); await page.click('.tab[data-root=feed]'); await wait(900);
  ok(await n() === 3, 'left and come back: every paper');
  await page.locator('.view-feed .feed-net-node.has-papers').first().click(); await wait(500);
  await page.evaluate(() => { const v = document.querySelector('.view-feed'); void v; });
  ok(await n() === 1, 'tapped again');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

(async () => {
  await simpleLogic();
  await networkPick();
  console.log('simple-logic: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
