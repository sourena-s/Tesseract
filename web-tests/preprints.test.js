/*
 * Preprints of the papers in your library, looked for in the background (OpenAlex, Europe PMC, arXiv): found, kept with
 * the paper, opened from its three-dot window; a similar paper by others is not taken for it; not asked
 * again. And an open paper's institutions: once each, also after its full record came. Long names stay on the screen.
 * Run: node web-tests/preprints.test.js
 */
'use strict';
const { openApp, filters } = require('./harness');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const json = (o) => ({ status: 200, body: JSON.stringify(o) });
const ppr = (title, last, doi) => ({ source: 'PPR', title, doi, pubYear: '2024', authorList: { author: [{ lastName: last, firstName: 'Ann' }] }, bookOrReportDetails: { publisher: 'bioRxiv' } });
(async () => {
  const app = await openApp({ stayHome: true, preprints: true, http: {
    'works/doi:10.5555/merged': json({ doi: 'https://doi.org/10.5555/merged', locations: [{ landing_page_url: 'https://doi.org/10.5555/merged' }, { landing_page_url: 'https://arxiv.org/abs/2401.00001v2' }] }),
    'works/doi:10.5555/inst': json({ doi: 'x', locations: [], authorships: [{ author: { display_name: 'Ann Smith', orcid: 'https://orcid.org/0000-0001-0000-0001' } }, { author: { display_name: 'Mo Mid' } }, { author: { display_name: 'Lee Last', orcid: 'https://orcid.org/0000-0001-0000-0009' } }] }),
    'pub.orcid.org/v3.0/0000-0001-0000-0009': json({ 'affiliation-group': [{ summaries: [{ 'employment-summary': { organization: { name: 'Night University' }, 'start-date': { year: { value: '2020' } }, 'end-date': null } }] }] }),
    'works/doi:': json({ doi: 'x', locations: [], authorships: [{ author: { display_name: 'Sattar Khoshkhoo', orcid: 'https://orcid.org/0000-0001-2345-6789' } }] }),
    'europepmc': json({ resultList: { result: [ppr('Slow waves clear amyloid from the ageing cortex in mice.', 'Smith', '10.1101/2024.01.01.111111'), ppr('Tau spreads along connected neurons in the human brain', 'Stranger', '10.1101/2024.02.02.222222')] } }),
    'export.arxiv.org': { status: 200, body: '<feed xmlns="http://www.w3.org/2005/Atom"></feed>' }
  } });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms);
  await page.evaluate(() => {
    const S = TESS.store;
    S.insert({ type: 'article', title: 'Slow waves clear amyloid from the ageing mouse cortex', authors: ['Smith, Ann'], year: 2025, journal: 'Brain', doi: '10.5555/slow', tags: ['Sleep'] });
    S.insert({ type: 'article', title: 'Tau spreads along connected neurons in the human brain', authors: ['Jones, Bo'], year: 2025, journal: 'Neuron', doi: '10.5555/tau', tags: ['Sleep'] });
    S.insert({ type: 'article', title: 'Deep learning reads sleep stages from the wrist', authors: ['Lee, Cy'], year: 2025, journal: 'Nature', doi: '10.5555/merged', tags: ['Sleep'] });
  });
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await page.click('.view-folders .feed-boxes');
  const links = () => page.evaluate(() => { const o = {}; TESS.store.all({}).forEach((r) => { const x = TESS.store.get(r.id); o[x.doi] = x.preprint; }); return o; });
  // (the look a minute later, now)
  await page.evaluate(() => TESS.views.scanPreprints()); await wait(2500);
  const l = await links();
  ok(l['10.5555/slow'] === '10.1101/2024.01.01.111111', 'found at Europe PMC, its title reworded: ' + JSON.stringify(l));
  ok(l['10.5555/tau'] === '', 'the same title by someone else: not taken for it');
  ok(/^10\.48550\/arxiv\.2401\.00001$/i.test(l['10.5555/merged']), 'an arXiv copy known to OpenAlex: its link');
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  // its button: in the paper's three-dot window only, in both libraries
  const inWin = async (v, t, f) => { const c = page.locator(v + ' .pcard', { hasText: t }).first(); await c.locator(':scope > .pcard-dots').click(); await wait(200); const out = await f(c.locator('.pcard-toolwin .pcard-pre'), c); await page.mouse.click(200, 5); await wait(150); return out; };
  const L = '.view-folders', look = (b) => b.evaluate((x) => (x.matches('.is-have') ? 'have' : x.matches('.is-none') ? 'none' : x.matches('.is-busy') ? 'busy' : 'ask') + ' ' + x.textContent);
  ok(await page.$$eval(L + ' .pcard', (n) => n.length >= 3 && n.every((c) => !c.querySelector('.pcard-title button') && ![...c.querySelectorAll('.pcard-pre')].some((b) => b.offsetWidth))), 'nothing of it on the paper itself');
  const order = await inWin(L, 'Slow waves', async (b, c) => [await look(b), await c.evaluate((x) => [...x.querySelectorAll('.pcard-toolwin button')].filter((y) => y.offsetWidth).sort((p, q) => p.getBoundingClientRect().left - q.getBoundingClientRect().left).map((y) => ((y.className.match(/pcard-(edit|pdf|pre|link)/) || [])[1] || y.className) + y.offsetWidth + 'x' + y.offsetHeight).join())]);
  ok(order.join(' | ') === 'have Pre | pcard-share-chip tool-share40x30,edit40x30,pdf40x30,pre40x30,link40x30', 'found: full purple, after the PDF, as large as the others: ' + order.join(' | '));
  await page.locator(L + ' .pcard', { hasText: 'Slow waves' }).first().locator(':scope > .pcard-dots').click(); await page.locator(L + ' .pcard-toolwin .pcard-pre').click(); await wait(200);
  ok(await page.evaluate(() => /10\.1101/.test((window.Android.__calls.filter((c) => c[0] === 'openUrl').pop() || [])[1])) && !(await page.$('.pcard.is-open')) && !(await page.$('.tools-open')), 'a tap opens the preprint, and the window folds');
  const n0 = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length);
  await page.evaluate(() => TESS.views.scanPreprints()); await wait(800);
  ok(await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length) === n0, 'nothing asked again');

  // ---- none found: said; not looked for yet: looks now, its window open
  ok(await inWin(L, 'Tau spreads', look) === 'none Pre', 'none found: struck through');
  await page.evaluate(() => { const S = TESS.store, M = (t, d, a) => S.insert({ type: 'article', title: t, authors: [a], year: 2025, journal: 'Brain', doi: d, tags: ['Sleep'] });
    M('Slow waves clear amyloid from the ageing cortex of mice', '10.5555/slow2', 'Smith, Ann'); M('Owls hear the quiet of the evening', '10.5555/owl', 'Owl, O'); S.insert({ type: 'preprint', title: 'A preprint itself here', authors: ['X, Y'], year: 2025, journal: 'bioRxiv', doi: '10.1101/2025.05.05.555555', tags: ['Sleep'] }); });
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  ok(await inWin(L, 'cortex of mice', look) === 'ask Pre' && await inWin(L, 'A preprint itself', (b) => b.count()) === 0, 'not looked for yet: Find; a preprint itself: no button');
  const kinds = await page.evaluate(() => ['10.1101/2024.01.01.111111', '10.1101/123456', '10.64898/2026.01.01.123456', '10.1101/gr.278.1', '10.1101/gad.350.2', '10.5555/x'].map((doi) => TESS.records.isPreprint({ type: 'article', title: 'x', journal: '', doi })));
  ok(kinds.join() === 'true,true,true,false,false,false', 'bioRxiv by both its prefixes; Genome Research and Genes & Development are journals: ' + kinds);
  const find = (v, t) => inWin(v, t, async (b) => { await b.click(); const a = await look(b); await wait(1500); return a + ' > ' + (await b.isVisible() ? await look(b) : 'folded'); });
  const got = await find(L, 'cortex of mice'); ok(/^(busy|have) Pre > have Pre$/.test(got), 'found, the window open: ' + got);
  ok((await links())['10.5555/slow2'] === '10.1101/2024.01.01.111111', 'and kept with the paper');
  const not = await find(L, 'quiet of the evening'); ok(/> none Pre$/.test(not) && !(await page.$('.view-folders .pcard.is-open')), 'none: said, the papers stay shut: ' + not);
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  ok(await inWin(L, 'quiet of the evening', look) === 'none Pre', 'still said at the next look');

  // ---- the institution once, the first and last author both at it
  await page.evaluate(() => {
    const f = TESS.store.addFollow({ kind: 'author', label: 'Sattar Khoshkhoo', oa: 'filter=author.id:A1', keywords: [] });
    TESS.store.setReadsAll(f, true);
    const at = (n, c) => ({ author: { display_name: n }, institutions: [{ display_name: 'Broad Institute' }], is_corresponding: !!c });
    const w = { id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1101/2025.01.09.632180', display_name: 'Activating Ras-MAPK pathway variants', type: 'preprint', publication_year: 2026, publication_date: '2026-12-01',
      authorships: [at('Sattar Khoshkhoo'), at('Mingyun Bae'), at('Christopher Walsh', true)], primary_location: { source: { display_name: 'bioRxiv', type: 'repository' } } };
    window.Android.__feedRows = [{ follow: f, key: 'doi:10.1101/2025.01.09.632180', kind: 'openalex', date: '2026-12-01', raw: JSON.stringify(w) }];
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=feed]'); await wait(2000);
  await page.locator('.view-feed .pcard .pcard-meta').first().click(); await wait(1500);
  ok(await page.$$eval('.view-feed .orcid-mark', (n) => n.length) >= 1, 'its record came (the ORCID mark)');
  const aff = await page.$$eval('.view-feed .pv-affil', (n) => n.map((x) => x.textContent));
  ok(aff.length === 1 && aff[0] === '1 Broad Institute', 'the institution once: ' + aff.join(' | '));

  // ---- a paper of your library: its first author's institution stays when the record comes; the last author's, which the paper lacks, by ORCID
  await page.evaluate(() => TESS.store.insert(TESS.model.normalizeRef({ type: 'article', title: 'Where owls work', authors: ['Smith, Ann', 'Mid, Mo', 'Last, Lee'], year: 2025, journal: 'Brain', doi: '10.5555/inst', tags: ['Sleep'], affil: { first: 'Day College', corr: '', corrAt: -1 } })));
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  await page.locator('.view-folders .pcard', { hasText: 'Where owls work' }).first().locator('.pcard-title').click(); await wait(1800);
  const own = await page.$$eval('.view-folders .pcard.is-open .pv-affil', (n) => n.map((x) => x.textContent));
  ok(own.join(' | ') === '1 Day College | 2 Night University (now, by ORCID)', 'both institutions: ' + own.join(' | '));
  ok(await page.$eval('.view-folders .pcard.is-open .pv-authors', (n) => /Smith1/.test(n.textContent) && /Last2/.test(n.textContent) && !/Mid\d/.test(n.textContent)), 'numbered at the first and last author');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/affil.png' });
  await page.locator('.view-folders .pcard.is-open .pcard-title').click(); await page.click('.tab[data-root=feed]'); await wait(500);

  // ---- the Public library: a button in the three-dot window, not on a preprint
  await page.evaluate(() => { window.__noPreprintScan = true; });
  await page.evaluate(() => {
    const f = TESS.store.follows()[0].id, w = (n, t, a) => ({ id: 'https://openalex.org/W2' + n, doi: 'https://doi.org/10.7777/n' + n, display_name: t, type: 'article', publication_year: 2025, publication_date: '2025-12-01', authorships: [{ author: { display_name: a } }], primary_location: { source: { display_name: 'Neuron', type: 'journal' } } });
    window.Android.__feedRows = window.Android.__feedRows.concat([w(1, 'Slow waves clear amyloid from the ageing cortex in old mice', 'Ann Smith'), w(2, 'Bats hear the quiet of the morning', 'Bo Bat'), w(3, 'Moths fly toward the light of lamps', 'Mo Moth')].map((x, i) => ({ follow: f, key: 'doi:10.7777/n' + (i + 1), kind: 'openalex', date: '2026-12-0' + (i + 2), raw: JSON.stringify(x) })));
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=folders]'); await page.click('.tab[data-root=feed]'); await wait(1500);
  const P = '.view-feed';
  ok(await inWin(P, 'Ras-MAPK', async (b, c) => await b.count() === 0 && await c.locator('.pcard-toolwin .pcard-edit').isVisible()), 'a preprint: no such button');
  const g1 = await find(P, 'ageing cortex in old mice'), g2 = await find(P, 'Bats hear'); ok(/> have Pre$/.test(g1) && /> none Pre$/.test(g2), 'looked for in the Public library: ' + g1 + ' | ' + g2);
  await page.click('.tab[data-root=folders]'); await page.click('.tab[data-root=feed]'); await wait(800);
  ok(await inWin(P, 'ageing cortex in old mice', look) === 'have Pre' && await inWin(P, 'Bats hear', look) === 'none Pre', 'both kept');
  // the rest of the papers on its screen, in the background
  ok(await inWin(P, 'Moths fly', look) === 'ask Pre', 'not looked for yet');
  await wait(5000); await page.evaluate(() => { window.__noPreprintScan = false; TESS.views.scanPreprints(); }); await wait(2500); await page.evaluate(() => TESS.views.scanPreprints()); await wait(2500);
  ok(!(await page.$('.toast')) && await inWin(P, 'Moths fly', look) === 'none Pre', 'then looked for by itself');

  // ---- names longer than the screen
  await page.evaluate(() => { const T = ['Genome-wide association study of late-onset neurodegenerative disease', 'Glymphaticclearanceandparavascularcerebrospinalfluidtransportofamyloid'];
    TESS.store.insert({ title: 'Long names', authors: ['A B'], year: 2025, tags: T }); TESS.store.setConcepts([{ name: 'Genomics and related fields of human disease research', words: ['Genomics and related fields of human disease research'].concat(T) }]); });
  await page.click('.tab[data-root=folders]'); await wait(500); await filters(page, '.view-folders'); await page.fill('.view-folders .drawer-find .search-input', 'genom'); await wait(900);
  const out = await page.evaluate(() => [...document.querySelectorAll('.view-folders .label-chip, .view-folders .ltag')].filter((e) => { const r = e.getBoundingClientRect(), p = e.closest('.kw-page'); const pr = p && p.getBoundingClientRect(); if (!r.width || (pr && (pr.left > 200 || pr.right < 60))) return false; return r.right > (p ? e.closest('.drawer-panel').getBoundingClientRect().right : innerWidth); }).map((e) => e.textContent));
  ok(out.length === 0 && await page.$('.view-folders .chip-tree .label-chip'), 'no chip or keyword past the screen: ' + out.join());
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('preprints: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
