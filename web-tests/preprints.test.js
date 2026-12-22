/*
 * Preprints of the papers in your library, looked for in the background (OpenAlex, Europe PMC, arXiv): found, kept with
 * the paper, its purple mark in the title's top right corner; a similar paper by others is not taken for it; not asked
 * again. And an open paper's institutions: once each, also after its full record came. Long names stay on the screen.
 * Run: node web-tests/preprints.test.js
 */
'use strict';
const { openApp } = require('./harness');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const json = (o) => ({ status: 200, body: JSON.stringify(o) });
const ppr = (title, last, doi) => ({ source: 'PPR', title, doi, pubYear: '2024', authorList: { author: [{ lastName: last, firstName: 'Ann' }] }, bookOrReportDetails: { publisher: 'bioRxiv' } });
(async () => {
  const app = await openApp({ stayHome: true, preprints: true, http: {
    'works/doi:10.5555/merged': json({ doi: 'https://doi.org/10.5555/merged', locations: [{ landing_page_url: 'https://doi.org/10.5555/merged' }, { landing_page_url: 'https://arxiv.org/abs/2401.00001v2' }] }),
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
  const at = await page.$$eval('.view-folders .pcard.has-preprint', (n) => n.map((c) => { const b = c.querySelector('.pcard-title > .badge-preprint').getBoundingClientRect(), r = c.getBoundingClientRect(); return Math.round(b.top - r.top) + ',' + Math.round(r.right - b.right); }));
  ok(at.length === 2 && at.every((x) => x.split(',')[0] === x.split(',')[1]), 'the mark as far from the top edge as from the right: ' + at.join(' '));
  await page.locator('.badge-preprint.is-link').first().click(); await wait(200);
  ok(await page.evaluate(() => /arxiv|10\.1101/i.test((window.Android.__calls.filter((c) => c[0] === 'openUrl').pop() || [])[1])) && !(await page.$('.pcard.is-open')), 'a tap opens the preprint, not the paper');
  const n0 = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length);
  await page.evaluate(() => TESS.views.scanPreprints()); await wait(800);
  ok(await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length) === n0, 'nothing asked again');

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

  // ---- names longer than the screen
  await page.evaluate(() => { const T = ['Genome-wide association study of late-onset neurodegenerative disease', 'Glymphaticclearanceandparavascularcerebrospinalfluidtransportofamyloid'];
    TESS.store.insert({ title: 'Long names', authors: ['A B'], year: 2025, tags: T }); TESS.store.setConcepts([{ name: 'Genomics and related fields of human disease research', words: ['Genomics and related fields of human disease research'].concat(T) }]); });
  await page.click('.tab[data-root=folders]'); await wait(500); await page.fill('.view-folders .search-input', 'genom'); await wait(900);
  const out = await page.evaluate(() => [...document.querySelectorAll('.view-folders .label-chip, .view-folders .ltag')].filter((e) => { const r = e.getBoundingClientRect(), p = e.closest('.kw-page'); const pr = p && p.getBoundingClientRect(); if (!r.width || (pr && (pr.left > 5 || pr.right < 5))) return false; return r.right > innerWidth; }).map((e) => e.textContent));
  ok(out.length === 0 && await page.$('.view-folders .chip-tree .label-chip'), 'no chip or keyword past the screen: ' + out.join());
  const edges = await page.$$eval('.view-folders .label-chip:not(.is-on)', (n) => [...new Set(n.map((c) => getComputedStyle(c).borderTopColor))]);
  ok(edges.length <= 1, 'one colour for every chip\u2019s edge: ' + edges.join(' '));
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('preprints: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
