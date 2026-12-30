/*
 * The published version of a preprint: looked for when the preprint is opened, edited or added; found, you are asked;
 * yes: the preprint is merged into it (your keywords, note and stars kept) and its PDF fetched; no: not asked again.
 * Run: node web-tests/published.test.js
 */
'use strict';
const { openApp } = require('./harness');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const json = (o) => ({ status: 200, body: JSON.stringify(o) });
const csl = (doi, title, family) => json({ type: 'article-journal', title, DOI: doi, 'container-title': 'Nature Neuroscience', author: [{ family, given: 'Ann' }], issued: { 'date-parts': [[2025, 3]] }, volume: '28', page: '1-9' });
const med = (title, last, doi) => ({ source: 'MED', id: '99', title, doi, pubYear: '2025', authorList: { author: [{ lastName: last, firstName: 'Ann' }] }, journalInfo: { journal: { title: 'Nature Neuroscience' } } });
(async () => {
  const http = {};
  const T = { slow: 'Slow waves clear amyloid from the ageing cortex', owl: 'Owls hear the quiet of the evening forest', tau: 'Tau spreads along connected neurons', bee: 'Bees remember the colour of flowers', moth: 'Moths steer by the light of the moon' };
  Object.keys(T).forEach((k) => { http['doi.org/10.5555/' + k] = csl('10.5555/' + k, T[k], 'Smith'); });
  Object.assign(http, {
    'api.biorxiv.org/details/biorxiv/10.1101/2024.01.01.111111': json({ collection: [{ published: '10.5555/slow', version: '1', server: 'biorxiv' }] }),
    'api.biorxiv.org/details/biorxiv/10.1101/2024.01.01.222222': json({ collection: [{ published: '10.5555/owl', version: '1', server: 'biorxiv' }] }),
    'api.biorxiv.org/details/biorxiv/10.1101/2024.01.01.333333': json({ collection: [{ published: '10.5555/bee', version: '1', server: 'biorxiv' }] }),
    'api.biorxiv.org/details/biorxiv/10.1101/2024.01.01.444444': json({ collection: [{ published: '10.5555/moth', version: '1', server: 'biorxiv' }] }),
    'api.crossref.org/works/10.5555/slow': json({ message: { link: [{ URL: 'https://nature.example/slow.pdf', 'content-type': 'application/pdf', 'intended-application': 'similarity-checking' }] } }),
    // (a reply with the same title, someone else's paper, then the paper itself)
    'europepmc': json({ resultList: { result: [med('Reply to: Tau spreads along connected neurons', 'Smith', '10.5555/reply'), med('Tau spreads along connected neurons', 'Stranger', '10.5555/other'), med('Tau spreads along connected neurons.', 'Smith', '10.5555/tau')] } })
  });
  const app = await openApp({ stayHome: true, http });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms);
  page.setDefaultTimeout(5000);
  const add = (o) => page.evaluate((x) => { const id = TESS.store.insert(TESS.model.normalizeRef(Object.assign({ type: 'preprint', authors: ['Smith, Ann'], year: 2024, journal: 'bioRxiv', abstract: 'Words.' }, x)), { priority: x.stars || 0 }); if (x.pdf) TESS.store.setPdf(id, 'pre.pdf', 'pre.pdf', 5); return id; }, o);
  const slow = await add({ title: T.slow, doi: '10.1101/2024.01.01.111111', tags: ['Sleep'], notes: 'Read this', stars: 2, pdf: true });
  const owl = await add({ title: T.owl, doi: '10.1101/2024.01.01.222222', tags: ['Birds'], notes: 'Mine on the preprint', stars: 3, pdf: true });
  const tau = await add({ title: T.tau, doi: '', url: 'https://example.org/tau', tags: ['Tau'] });
  const none = await add({ title: 'Nobody ever published these quiet findings', doi: '10.1101/2024.01.01.999999', tags: ['Tau'] });
  const get = (id) => page.evaluate((i) => TESS.store.get(i), id);
  const again = async () => { await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(400); };
  const dialog = async () => { try { await page.waitForSelector('.published-ask', { timeout: 4000 }); return (await page.textContent('.dialog')); } catch (e) { return ''; } };
  const button = (t) => page.click('.dialog-buttons button:has-text("' + t + '")');
  const V = '.view-folders', card = (t) => page.locator(V + ' .pcard', { hasText: t }).first();
  const calls = (n, re) => page.evaluate(([a, b]) => window.Android.__calls.filter((c) => c[0] === a && new RegExp(b).test(JSON.stringify(c))).length, [n, re]);
  await page.evaluate(() => { TESS.store.setMeta('folder_asked', '1'); window.Android.__pdfUrls = ['https://nature.example/slow.pdf']; });
  await again(); await page.click(V + ' .feed-boxes'); await wait(300);

  // ---- its abstract opened: asked; merged, everything of yours kept; its PDF fetched, the preprint's until then
  await card(T.slow).locator('.pcard-title').click();
  let d = await dialog();
  ok(/Published version found/.test(d) && /Nature Neuroscience/.test(d) && /2025/.test(d) && /Download and merge/.test(d) && /keywords, notes and stars are kept/.test(d), 'opened: asked: ' + d);
  if (process.env.SHOT) await wait(400);
  await page.screenshot({ path: process.env.SHOT || '/dev/null', type: 'png' }).catch(() => {});
  await button('Download and merge'); await wait(900);
  let r = await get(slow);
  ok(r && r.doi === '10.5555/slow' && r.type === 'article' && r.journal === 'Nature Neuroscience' && r.volume === '28' && Number(r.year) === 2025, 'the published details: ' + JSON.stringify(r));
  ok(r.preprint === '10.1101/2024.01.01.111111' && r.tags.join() === 'Sleep' && r.notes === 'Read this' && r.priority === 2 && r.abstract === 'Words.', 'keywords, note, stars, abstract kept; the preprint noted');
  const dl = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'downloadPdf').pop());
  ok(dl && dl[2][0] === 'https://nature.example/slow.pdf' && !dl[2].some((u) => /biorxiv|arxiv/.test(u)), 'the published PDF is fetched, no preprint copy: ' + JSON.stringify(dl));
  ok(/^dl/.test((await get(slow)).pdf) && await calls('deleteFile', 'pre.pdf') === 1, 'it replaces the preprint\'s PDF');

  // ---- no: kept, and not asked again; a button on it still gets it
  await again();
  await card(T.owl).locator('.pcard-title').click(); d = await dialog(); ok(d, 'the second one: asked');
  await button('Keep the preprint'); await wait(300);
  ok((await get(owl)).doi === '10.1101/2024.01.01.222222', 'kept as it is');
  await again(); if (!(await card(T.owl).evaluate((c) => c.classList.contains('is-open')))) await card(T.owl).locator('.pcard-title').click(); await wait(1500);
  ok(!(await page.$('.published-ask')), 'not asked again');
  ok(await card(T.owl).locator('.pv-get-published').count() === 1, 'its button is there');
  await card(T.owl).locator('.pv-get-published').click(); d = await dialog(); ok(/Owls hear/.test(d), 'the button asks: ' + d);
  // its published version already in the library: the preprint joins it
  const other = await page.evaluate((t) => TESS.store.insert({ type: 'article', title: t + ', twice', authors: ['Smith, Ann'], year: 2025, journal: 'Nature Neuroscience', doi: '10.5555/OWL', tags: ['Night', 'birds'], notes: 'Mine on the paper' }, { priority: 1, pdf: 'own.pdf', pdfName: 'own.pdf', pdfSize: 7 }), T.owl);
  await page.evaluate((i) => TESS.store.setMeta('public_shares', JSON.stringify({ 'doi:10.1101/2024.01.01.222222': Date.now() })), owl);
  const day0 = (await get(owl)).added;
  await button('Download and merge'); await wait(700);
  r = await get(other);
  ok(r && !(await get(owl)) && r.tags.slice().sort().join() === 'Birds,Night' || r.tags.slice().sort().join() === 'Night,birds', 'joined to the one in the library, keywords of both: ' + JSON.stringify(r && r.tags));
  ok(/Mine on the paper/.test(r.notes) && /Mine on the preprint/.test(r.notes) && r.priority === 3 && r.added === day0, 'both notes, the higher stars, the earlier day added: ' + JSON.stringify([r.notes, r.priority]));
  ok(r.pdf === 'own.pdf' && await calls('deleteFile', 'pre.pdf') === 2, 'its own PDF stays, the preprint\'s goes');
  ok(await page.evaluate(() => { const o = JSON.parse(TESS.store.getMeta('public_shares')); return Object.keys(o).some((k) => /10.5555.owl/i.test(k)); }), 'shared publicly: still so');

  // ---- the edit form of one with no DOI: found by title and author; what was typed is kept
  await again(); await card(T.tau).locator(':scope > .pcard-dots').click(); await wait(200); await card(T.tau).locator('.pcard-edit').first().click();
  d = await dialog(); ok(/Tau spreads/.test(d), 'the edit form: found by its title: ' + d);
  await button('Download and merge'); await wait(900);
  r = await get(tau);
  ok(r.doi === '10.5555/tau' && r.tags.join() === 'Tau', 'the right paper, not the reply nor the stranger\'s: ' + r.doi);
  ok(/Edit reference/.test(await page.evaluate(() => [...document.querySelectorAll('.view:not(.is-hidden) .bar-title')].map((n) => n.textContent).join())), 'the form shows it');
  await page.evaluate(() => TESS.views.back()); await wait(400);

  // ---- the published one kept without a DOI: known by its title and first author
  const nd = await page.evaluate((t) => { const S = TESS.store, P = (o) => S.insert(TESS.model.normalizeRef(o), {});
    const a = P({ type: 'preprint', title: 'Fish sleep near the reef at night', authors: ['Smith, Ann'], year: 2024, journal: 'bioRxiv', doi: '10.1101/2024.01.01.555555', tags: ['Fish'], affil: { first: 'Sea College', corr: '', corrAt: -1 } });
    const b = P({ type: 'article', title: 'Fish sleep near the reef at night', authors: ['Smith, Ann'], year: 2025, tags: ['Reef'] });
    const c = P({ type: 'article', title: 'Fish sleep near the reef at night', authors: ['Other, Bo'], year: 2025 });
    const out = S.intoPublished(a, TESS.model.normalizeRef({ type: 'article', title: 'Fish sleep near the reef at night', authors: ['Smith, Ann'], year: 2025, journal: 'Brain', doi: '10.5555/fish' }));
    const r = S.get(b); return { out: out.id === b, gone: !S.get(a), other: !!S.get(c), doi: r.doi, tags: r.tags.slice().sort().join(), at: r.affil && r.affil.first }; });
  ok(nd.out && nd.gone && nd.other && nd.doi === '10.5555/fish' && nd.tags === 'Fish,Reef' && nd.at === 'Sea College', 'joined without a DOI: ' + JSON.stringify(nd));

  // ---- none found: nothing said, and not looked for again the same day
  await page.evaluate((i) => window.__openDetailForTest(i), none); await wait(1800);
  ok(!(await page.$('.published-ask')), 'none: nothing asked');
  const n0 = await calls('httpGet', 'title.search|europepmc');
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await page.evaluate((i) => window.__openDetailForTest(i), none); await wait(1200);
  ok(await calls('httpGet', 'title.search|europepmc') === n0, 'not looked for again');
  await page.evaluate(() => TESS.views.back()); await wait(300);

  // ---- added: asked at once
  await page.evaluate((t) => window.Android.__push({ type: 'text', name: 'bee.bib', text: '@article{bee, title={' + t + '}, author={Smith, Ann}, year={2024}, doi={10.1101/2024.01.01.333333}, journal={bioRxiv}}' }), T.bee);
  d = await dialog(); ok(/Bees remember/.test(d), 'added: asked: ' + d);
  await button('Download and merge'); await wait(700);
  ok(await page.evaluate((t) => { const x = TESS.store.list({ q: 'Bees remember' }).rows; return x.length === 1 && TESS.store.get(x[0].id).doi === '10.5555/bee'; }, T.bee), 'and merged');
  // ---- in the Public library, in the Simple version: opened there, asked; yes: added, as the published one
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await page.evaluate(() => { TESS.views.setMode('simple'); });
  await page.evaluate((t) => {
    const f = TESS.store.addFollow({ kind: 'author', label: 'Ann Smith', oa: 'filter=author.id:A1', keywords: [] });
    TESS.store.setReadsAll(f, true);
    const w = { id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1101/2024.01.01.444444', display_name: t, type: 'preprint', publication_year: 2024, publication_date: '2024-01-01', authorships: [{ author: { display_name: 'Ann Smith' }, institutions: [] }], primary_location: { source: { display_name: 'bioRxiv', type: 'repository' } } };
    window.Android.__feedRows = [{ follow: f, key: 'doi:10.1101/2024.01.01.444444', kind: 'openalex', date: '2024-01-01', raw: JSON.stringify(w) }];
    window.Android.checkFeed(true);
  }, T.moth);
  await page.click('.tab[data-root=feed]'); await wait(1500);
  await page.locator('.view-feed .pcard', { hasText: 'Moths steer' }).first().locator('.pcard-title').click(); d = await dialog();
  ok(/Moths steer/.test(d) && /added to your Personal library/.test(d) && !/eyword/.test(d), 'in the Public library: asked: ' + d);
  await button('Download and merge'); await wait(900);
  ok(await page.evaluate(() => { const x = TESS.store.list({ q: 'Moths steer' }).rows; return x.length === 1 && TESS.store.get(x[0].id).doi === '10.5555/moth'; }), 'added as the published one, once');
  ok(!(await page.$('.published-ask')), 'and not asked twice');
  ok(!app.errors.length, 'no errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('published: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
