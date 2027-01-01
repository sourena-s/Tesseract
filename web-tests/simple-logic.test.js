/*
 * Two search logics, both bringing papers. Advanced's: Keywords, Tree, Authors, Journals. Simple's: one subtab, Simple,
 * with its own authors (all their papers; a switch: only as first, last or corresponding author), its own journals and
 * their keywords (any one will do). Each is changed in its own version and shown frozen in the other, marked (Advanced)
 * or (Simple). Read in the search results adds to the logic of the version in use.
 * Also: an author tapped in the Public library's network filters only while the network shows.
 * Run: node web-tests/simple-logic.test.js   (needs Playwright)
 */
'use strict';
const { openApp, MEMBER, openGraph, filters } = require('./harness');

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
const names = (page) => page.$$eval(vis + '.reading-body .logic-row .logic-name', (r) => r.map((x) => x.textContent.trim()).join('|'));
const frozen = (page) => page.evaluate(() => { const b = document.querySelector('.view-library .reading-body'); return b.classList.contains('is-frozen-pane') && getComputedStyle(b.querySelector('.reading-view')).pointerEvents === 'none'; });

async function twoLogics() {
  const app = await openApp({ stayHome: true, http });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => {
    const S = TESS.store;
    S.addFollow({ kind: 'author', label: 'Athene Noctua', oa: 'filter=author.id:A9', keywords: ['Owls, Vision'] });
    S.addFollow({ kind: 'journal', label: 'Brain', oa: 'filter=primary_location.source.id:S9', keywords: ['Memory'] });
    TESS.views.setMode('simple');
  });
  await page.click('.tab[data-root=library]'); await wait(500);
  ok(await page.$$eval(vis + '.search-tabs button', (b) => b.map((x) => x.textContent).join('|')) === 'Simple|Keywords|Tree|Authors|Journals', 'Simple: its subtab, then the Advanced ones');
  ok(await page.$$eval(vis + '.search-tabs button.is-frozen', (b) => b.length) === 4, 'the Advanced ones greyed');
  // Read in the search results: into the Simple logic, at once
  await page.fill(vis + '.search-input', 'tau'); await page.waitForSelector(vis + '.read-btn', { timeout: 8000 }); await wait(800);
  const reads = page.locator(vis + '.read-btn');
  await reads.nth(1).click(); await wait(400);
  await reads.nth(0).click(); await wait(400);
  ok(!(await page.$('.sheet')) && await page.evaluate(() => { const S = TESS.store, a = S.follows().find((x) => x.label === 'Tau Strix'), j = S.follows().find((x) => x.label === 'Tau Journal');
    return a && j && S.isSimple(a.id) && S.isSimple(j.id) && S.readsAll(a.id) && !S.followOptions(j.id).global; }), 'Read: an author and a journal in the Simple logic');
  ok(await reads.nth(0).textContent() === 'Reading' && await reads.nth(1).textContent() === 'Reading', 'both say Reading');
  await reads.nth(0).click(); await wait(400);
  ok(await page.evaluate(() => !TESS.store.follows().some((x) => x.label === 'Tau Journal')), 'Reading tapped: no longer');
  await page.click('#toasts .toast-action'); await wait(400);
  ok(await page.evaluate(() => { const j = TESS.store.follows().find((x) => x.label === 'Tau Journal'); return j && TESS.store.isSimple(j.id); }), 'Undo: back in the Simple logic');
  // the Simple subtab: its authors and journals, the keywords, the switch, the x
  await page.fill(vis + '.search-input', ''); await wait(300);
  await page.click(vis + '.search-tabs [data-sub=simple]'); await wait(500);
  ok(await names(page) === 'Tau Strix|Tau Journal' && !(await frozen(page)), 'Simple: its author and journal (not Advanced\u2019s), not frozen');
  await page.fill(vis + '.simple-kw-input', 'Hippocampus, Owls'); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => { const S = TESS.store, j = S.follows().find((x) => x.label === 'Tau Journal');
    return S.simpleKeywords().join('/') === 'Hippocampus/Owls' && j.keywords.join('/') === 'Hippocampus/Owls' && S.journalGroups().groups.length === 0; }), 'keywords: the Simple journals\u2019 own (each an OR), not Advanced\u2019s');
  await page.locator(vis + '.simple-kw', { hasText: 'Owls' }).locator('.simple-kw-x').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.follows().find((x) => x.label === 'Tau Journal').keywords.join('/')) === 'Hippocampus', 'x: removed from the journals too');
  await page.locator(vis + '.simple-row', { hasText: 'Tau Strix' }).locator('.logic-switch').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.follows().find((x) => x.label === 'Tau Strix').senior), 'the switch: only as first, last or corresponding author');
  await page.locator(vis + '.simple-row', { hasText: 'Tau Strix' }).locator('.simple-remove').click(); await wait(400);
  ok(await names(page) === 'Tau Journal', 'x: no longer read');
  await page.click('#toasts .toast-action'); await wait(500);
  ok(await page.evaluate(() => { const f = TESS.store.follows().find((x) => x.label === 'Tau Strix'); return f && f.senior && TESS.store.isSimple(f.id) && TESS.store.readsAll(f.id); }), 'Undo: back, as it was');
  // the Advanced subtabs: Advanced's logic only, frozen
  await page.click(vis + '.search-tabs [data-sub=authors]'); await wait(500);
  ok(/Athene Noctua/.test(await names(page)) && !/Tau Strix/.test(await names(page)), 'Authors (Advanced): Advanced\u2019s authors only');
  ok(await frozen(page) && (await page.textContent(vis + '.frozen-note')) === 'Only available in advanced mode', 'frozen, with a note');
  await page.click(vis + '.search-tabs [data-sub=journals]'); await wait(500);
  ok(await names(page) === 'Brain' && await frozen(page), 'Journals (Advanced): frozen');
  await page.click(vis + '.search-tabs [data-sub=concepts]'); await wait(600);
  ok(await frozen(page), 'Keywords (Advanced): frozen');
  // Advanced: its own subtabs open, Simple's frozen; Read there goes into Advanced's logic
  await page.evaluate(() => TESS.views.setMode('advanced')); await wait(500);
  await page.fill(vis + '.search-input', ''); await wait(300);
  ok(await page.$$eval(vis + '.search-tabs button', (b) => b.map((x) => x.textContent).join('|')) === 'Keywords|Tree|Authors|Journals|Simple', 'Advanced: its subtabs, then Simple');
  await page.click(vis + '.search-tabs [data-sub=simple]'); await wait(500);
  ok(!(await frozen(page)) && !(await page.isVisible(vis + '.frozen-note')) && await names(page) === 'Tau Strix|Tau Journal', 'Simple, in Advanced: last, and can be changed');
  await page.locator(vis + '.simple-row', { hasText: 'Tau Strix' }).locator('.logic-switch').click(); await wait(400);
  ok(await page.evaluate(() => !TESS.store.follows().find((x) => x.label === 'Tau Strix').senior), 'its switch works in Advanced');
  // the master switch: off, only the Advanced search is used (Simple's authors and journals put aside, greyed)
  ok(await page.textContent(vis + '.simple-master .switch-text') === 'Also include records retrieved by simple search', 'the switch reads: Also include records retrieved by simple search');
  await page.click(vis + '.simple-master .logic-switch'); await wait(500);
  ok(await page.evaluate(() => { const S = TESS.store; return !S.simpleOn() && S.follows().map((f) => f.label).join('|') === 'Athene Noctua|Brain' && S.simpleParked().length === 2; }), 'switched off: only Advanced\u2019s authors and journals are read');
  ok(await names(page) === 'Tau Strix|Tau Journal' && await page.evaluate(() => getComputedStyle(document.querySelector('.simple-inner')).pointerEvents === 'none'), 'Simple\u2019s shown greyed');
  await page.click(vis + '.simple-master .logic-switch'); await wait(500);
  ok(await page.evaluate(() => { const S = TESS.store, j = S.follows().find((x) => x.label === 'Tau Journal'), a = S.follows().find((x) => x.label === 'Tau Strix');
    return S.simpleOn() && j && a && S.isSimple(j.id) && S.isSimple(a.id) && S.readsAll(a.id) && j.keywords.join('/') === 'Hippocampus'; }), 'on again: read as before');
  await page.click(vis + '.search-tabs [data-sub=authors]'); await wait(500);
  ok(!(await frozen(page)) && !/Tau Strix/.test(await names(page)), 'Authors: Advanced\u2019s, not frozen');
  await page.fill(vis + '.search-input', 'tau'); await page.waitForSelector(vis + '.read-btn'); await wait(800);
  await page.locator(vis + '.read-btn').nth(1).click(); await wait(400);
  ok(!(await page.$('.sheet')) && /change it under Simple/.test(await page.textContent('#toasts')), 'Read on an author of the Simple search: said where to change it');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  // a backup keeps which logic each belongs to
  const back = await page.evaluate(() => JSON.parse(TESS.store.fullBackup()));
  ok(back.follows.filter((f) => f.simple).map((f) => f.label).sort().join('|') === 'Tau Journal|Tau Strix' && back.meta.simple_keywords === '["Hippocampus"]', 'a backup keeps the Simple logic');
  await app.browser.close();
}

// an author tapped in the Public library's network: only while the network shows (it once stayed, unseen)
async function networkPick() {
  const app = await openApp(Object.assign({ stayHome: true }, MEMBER));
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
  await openGraph(page);
  await page.click('.rg-use'); await wait(300);
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await page.click('.tab[data-root=feed]'); await wait(900);
  const n = () => page.$$eval('.view-feed .view-body .pcard', (x) => x.length);
  await filters(page, '.view-feed');
  await page.click('.view-feed .feed-net-btn'); await wait(600);
  await page.locator('.view-feed .feed-net-node.has-papers').first().click(); await wait(500);
  ok(await n() === 1, 'an author tapped in the network: only their papers');
  await filters(page, '.view-feed', false);
  ok(await n() === 1 && await page.textContent('.view-feed .filter-token') === 'Bubo Strix', 'the filters closed: still that author, named under the search');
  await page.locator('.view-feed .filter-token').first().click(); await wait(500);
  ok(await n() === 3 && !(await page.$('.view-feed .feed-net-node.is-on')), 'tapped there: every paper again');
  await filters(page, '.view-feed');
  await page.locator('.view-feed .feed-net-node.has-papers').first().click(); await wait(500);
  await filters(page, '.view-feed', false);
  await page.click('.tab[data-root=folders]'); await wait(400); await page.click('.tab[data-root=feed]'); await wait(900);
  ok(await n() === 3, 'left and come back: every paper');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

(async () => {
  await twoLogics();
  await networkPick();
  console.log('simple-logic: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
