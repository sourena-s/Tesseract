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
  const at = await page.$$eval('.view-folders .pcard:has(.pcard-title > .badge-preprint)', (n) => n.map((c) => { const b = c.querySelector('.pcard-title > .badge-preprint').getBoundingClientRect(), r = c.getBoundingClientRect(); return Math.round(b.top - r.top) + ',' + Math.round(r.right - b.right) + ',' + Math.round(b.width) + 'x' + Math.round(b.height); }));
  ok(at.length === 2 && at.every((x) => x === '6,6,20x20'), 'the mark: a small square in the top right corner: ' + at.join(' '));
  const opened = () => page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'openUrl').length), o0 = await opened();
  const tap = async (m) => { await m.click(); await wait(300); await m.click(); }, one = page.locator('.badge-preprint.is-link').first();
  await one.click(); await wait(350);
  ok(await one.evaluate((m) => m.offsetWidth > 60 && m.getAttribute('data-word') === 'Preprint') && await opened() === o0, 'a tap: it opens out to say Preprint, no more');
  await wait(3600); ok(await one.evaluate((m) => m.offsetWidth) === 20, 'and folds again by itself');
  await tap(one); await wait(200);
  ok(await page.evaluate(() => /arxiv|10\.1101/i.test((window.Android.__calls.filter((c) => c[0] === 'openUrl').pop() || [])[1])) && !(await page.$('.pcard.is-open')), 'opened out, a tap opens the preprint, not the paper');
  const n0 = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length);
  await page.evaluate(() => TESS.views.scanPreprints()); await wait(800);
  ok(await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet' && /europepmc|export\.arxiv/.test(c[2])).length) === n0, 'nothing asked again');

  // ---- its button: found none, said in the mark's place; one not looked for yet has Find preprint, which looks now
  const mark = (t) => page.locator('.view-folders .pcard', { hasText: t }).first().locator('.badge-findpre');
  ok(await mark('Tau spreads').getAttribute('data-word') === 'No preprint', 'none found: said');
  await page.evaluate(() => { const S = TESS.store, M = (t, d, a) => S.insert({ type: 'article', title: t, authors: [a], year: 2025, journal: 'Brain', doi: d, tags: ['Sleep'] });
    M('Slow waves clear amyloid from the ageing cortex of mice', '10.5555/slow2', 'Smith, Ann'); M('Owls hear the quiet of the evening', '10.5555/owl', 'Owl, O'); S.insert({ type: 'preprint', title: 'A preprint itself here', authors: ['X, Y'], year: 2025, journal: 'bioRxiv', doi: '10.1101/2025.05.05.555555', tags: ['Sleep'] }); });
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  ok(await mark('cortex of mice').getAttribute('data-word') === 'Find preprint' && await mark('A preprint itself').count() === 0 && await page.locator('.view-folders .pcard', { hasText: 'A preprint itself' }).first().locator('.badge-preprint.is-link').count() === 1, 'not looked for yet: Find preprint; a preprint has the mark itself');
  const kinds = await page.evaluate(() => ['10.1101/2024.01.01.111111', '10.1101/123456', '10.64898/2026.01.01.123456', '10.1101/gr.278.1', '10.1101/gad.350.2', '10.5555/x'].map((doi) => TESS.records.isPreprint({ type: 'article', title: 'x', journal: '', doi })));
  ok(kinds.join() === 'true,true,true,false,false,false', 'bioRxiv by both its prefixes; Genome Research and Genes & Development are journals: ' + kinds);
  const spot = await mark('cortex of mice').evaluate((m) => { const b = m.getBoundingClientRect(), r = m.closest('.pcard').getBoundingClientRect(); return Math.round(b.top - r.top) + ',' + Math.round(r.right - b.right) + ',' + Math.round(b.width) + 'x' + Math.round(b.height); });
  ok(spot === at[0], 'in the same corner: ' + spot + ' / ' + at[0]);
  await tap(mark('cortex of mice')); await tap(mark('quiet of the evening')); await wait(2000);
  ok(await page.locator('.view-folders .pcard', { hasText: 'cortex of mice' }).first().locator('.badge-preprint.is-link').count() === 1 && await mark('cortex of mice').count() === 0, 'found: the mark that opens it');
  ok((await links())['10.5555/slow2'] === '10.1101/2024.01.01.111111', 'and kept with the paper');
  ok(await mark('quiet of the evening').getAttribute('data-word') === 'No preprint' && !(await page.$('.view-folders .pcard.is-open')), 'none: said, the papers stay shut');
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  ok(await mark('quiet of the evening').getAttribute('data-word') === 'No preprint', 'still said at the next look');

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

  // ---- the Public library: a button in the three-dot window, not on a preprint
  await page.evaluate(() => { window.__noPreprintScan = true; });
  await page.evaluate(() => {
    const f = TESS.store.follows()[0].id, w = (n, t, a) => ({ id: 'https://openalex.org/W2' + n, doi: 'https://doi.org/10.7777/n' + n, display_name: t, type: 'article', publication_year: 2025, publication_date: '2025-12-01', authorships: [{ author: { display_name: a } }], primary_location: { source: { display_name: 'Neuron', type: 'journal' } } });
    window.Android.__feedRows = window.Android.__feedRows.concat([w(1, 'Slow waves clear amyloid from the ageing cortex in old mice', 'Ann Smith'), w(2, 'Bats hear the quiet of the morning', 'Bo Bat'), w(3, 'Moths fly toward the light of lamps', 'Mo Moth')].map((x, i) => ({ follow: f, key: 'doi:10.7777/n' + (i + 1), kind: 'openalex', date: '2026-12-0' + (i + 2), raw: JSON.stringify(x) })));
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=folders]'); await page.click('.tab[data-root=feed]'); await wait(1500);
  const pub = (t) => page.locator('.view-feed .pcard', { hasText: t }).first();
  await pub('Ras-MAPK').locator(':scope > .pcard-dots').click(); await wait(200);
  ok(await pub('Ras-MAPK').locator('.pcard-toolwin .pcard-read, .pcard-toolwin .pcard-edit').count() > 0 && await pub('Ras-MAPK').locator('.pcard-pre').count() === 0, 'a preprint: no such button');
  await page.mouse.click(200, 5); await wait(150);
  for (const t of ['ageing cortex in old mice', 'Bats hear']) {
    ok(!(await pub(t).locator('.badge-findpre').count()), 'nothing in the corner yet: ' + t);
    await pub(t).locator(':scope > .pcard-dots').click(); await wait(200);
    const sizes = await pub(t).evaluate((c) => [...c.querySelectorAll('.pcard-toolwin button')].filter((b) => b.offsetWidth).map((b) => b.offsetWidth + 'x' + b.offsetHeight));
    ok(new Set(sizes).size === 1 && sizes.length >= 4, 'its box as the others: ' + sizes);
    await pub(t).locator('.pcard-pre').click(); ok(await pub(t).locator('.badge-findpre.is-busy .pdf-bar').count() === 1 || await pub(t).locator('.badge-findpre, .badge-preprint').count() === 1, 'the search shows in the corner'); await wait(1500); await page.mouse.click(200, 5); await wait(150);
  }
  ok(await pub('ageing cortex in old mice').locator('.badge-preprint.is-link').count() === 1, 'found: the purple mark');
  ok(await pub('Bats hear').locator('.badge-findpre').getAttribute('data-word') === 'No preprint', 'none: said in its place');
  await page.click('.tab[data-root=folders]'); await page.click('.tab[data-root=feed]'); await wait(800);
  ok(await pub('ageing cortex in old mice').locator('.badge-preprint.is-link').count() === 1 && await pub('Bats hear').locator('.badge-findpre').count() === 1, 'both kept');

  // the rest of the papers on its screen, in the background: nothing shown while it looks
  ok(!(await pub('Moths fly').locator('.badge-findpre').count()), 'not looked for yet');
  await page.evaluate(() => { window.__noPreprintScan = false; TESS.views.scanPreprints(); }); await wait(2500);
  if (!(await pub('Moths fly').locator('.badge-findpre').count())) { await page.evaluate(() => TESS.views.scanPreprints()); await wait(2500); }
  ok(await pub('Moths fly').locator('.badge-findpre').getAttribute('data-word') === 'No preprint' && !(await page.$('.toast')), 'then looked for by itself');

  // ---- names longer than the screen
  await page.evaluate(() => { const T = ['Genome-wide association study of late-onset neurodegenerative disease', 'Glymphaticclearanceandparavascularcerebrospinalfluidtransportofamyloid'];
    TESS.store.insert({ title: 'Long names', authors: ['A B'], year: 2025, tags: T }); TESS.store.setConcepts([{ name: 'Genomics and related fields of human disease research', words: ['Genomics and related fields of human disease research'].concat(T) }]); });
  await page.click('.tab[data-root=folders]'); await wait(500); await page.fill('.view-folders .search-input', 'genom'); await wait(900);
  const out = await page.evaluate(() => [...document.querySelectorAll('.view-folders .label-chip, .view-folders .ltag')].filter((e) => { const r = e.getBoundingClientRect(), p = e.closest('.kw-page'); const pr = p && p.getBoundingClientRect(); if (!r.width || (pr && (pr.left > 5 || pr.right < 5))) return false; return r.right > innerWidth; }).map((e) => e.textContent));
  ok(out.length === 0 && await page.$('.view-folders .chip-tree .label-chip'), 'no chip or keyword past the screen: ' + out.join());
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('preprints: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
