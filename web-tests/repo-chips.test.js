/*
 * A paper and its copies kept at repositories (OpenAlex lists a dataset at Zenodo and a record at the NIMH Data
 * Archive as works of their own, under the paper's title): one box, the paper's, with a purple chip for each
 * repository under the preprint's. In the Public library, in Search online and, once added, in the Personal library.
 * The three records are as OpenAlex gave them for "Divergent somatic mutation patterns among human cerebellar neuron types".
 * Run: node web-tests/repo-chips.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TITLE = 'Divergent somatic mutation patterns among human cerebellar neuron types';
const authors = (names) => names.map((n, i) => ({ author: { id: 'https://openalex.org/A' + (i + 1), display_name: n }, author_position: i ? 'middle' : 'first' }));
const NEURON = { id: 'https://openalex.org/W4414671868', doi: 'https://doi.org/10.1016/j.neuron.2026.07.022', display_name: TITLE, type: 'article',
  publication_year: 2026, publication_date: '2026-08-01', authorships: authors(['Tyto Alba', 'Bubo Strix']),
  ids: { openalex: 'https://openalex.org/W4414671868', doi: 'https://doi.org/10.1016/j.neuron.2026.07.022', pmid: 'https://pubmed.ncbi.nlm.nih.gov/42575091' },
  primary_location: { landing_page_url: 'https://doi.org/10.1016/j.neuron.2026.07.022', version: 'publishedVersion',
    source: { display_name: 'Neuron', type: 'journal', host_organization_name: 'Cell Press' } } };
const ZENODO = { id: 'https://openalex.org/W7163655236', doi: 'https://doi.org/10.5281/zenodo.20559104', display_name: TITLE, type: 'dataset',
  publication_year: 2026, publication_date: '2026-06-05', authorships: authors(['Strix Varia']),
  ids: { openalex: 'https://openalex.org/W7163655236', doi: 'https://doi.org/10.5281/zenodo.20559104' },
  primary_location: { landing_page_url: 'https://doi.org/10.5281/zenodo.20559104', version: null,
    source: { display_name: 'Zenodo (CERN European Organization for Nuclear Research)', type: 'repository', host_organization_name: 'European Organization for Nuclear Research' } } };
const NIMH = { id: 'https://openalex.org/W7168394187', doi: 'https://doi.org/10.15154/09cz-kc07', display_name: TITLE, type: 'other',
  publication_year: 2026, publication_date: '2026-06-08', authorships: [],
  ids: { openalex: 'https://openalex.org/W7168394187', doi: 'https://doi.org/10.15154/09cz-kc07' },
  primary_location: { landing_page_url: 'https://doi.org/10.15154/09cz-kc07', version: null,
    source: { display_name: 'NIH NIMH Data Archive Repository', type: 'repository', host_organization_name: null } } };
// a preprint server is not a repository copy: it stays a version of its own
const OTHER = { id: 'https://openalex.org/W7133236774', doi: 'https://doi.org/10.64898/2026.02.27.708647', display_name: 'Somatic mutation in human cerebellum illustrates neuron type-specific patterns of age-related mutation',
  type: 'preprint', publication_year: 2026, publication_date: '2026-03-02', authorships: authors(['Tyto Alba']),
  primary_location: { landing_page_url: 'https://doi.org/10.64898/2026.02.27.708647', source: { display_name: 'bioRxiv (Cold Spring Harbor Laboratory)', type: 'repository' } } };

(async () => {
  const http = { 'api.openalex.org/works': { status: 200, body: JSON.stringify({ meta: { count: 4 }, results: [ZENODO, NEURON, NIMH, OTHER] }) } };
  const app = await openApp({ http, stayHome: true });
  const page = app.page;

  // ---- the Public library
  await page.evaluate(([n, z, m, o]) => {
    const S = TESS.store;
    const f = S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A1', keywords: [] });
    S.setReadsAll(f, true);
    window.Android.__feedRows = [z, n, m, o].map((w) => ({ follow: f, key: 'doi:' + w.doi.replace('https://doi.org/', ''), kind: 'openalex', date: w.publication_date, raw: JSON.stringify(w) }));
    window.Android.checkFeed(true);
  }, [NEURON, ZENODO, NIMH, OTHER]);
  await page.click('.tab[data-root=feed]'); await wait(2500);
  const cards = () => page.$$eval('.view-feed .view-body .pcard', (n) => n.map((c) => ({ title: c.querySelector('.pcard-title').textContent, journal: (c.querySelector('.pcard-meta i') || {}).textContent || '',
    repos: [...c.querySelectorAll('.repo-chips .badge-repo')].map((b) => b.textContent) })));
  let cs = await cards();
  const same = cs.filter((c) => c.title === TITLE);
  ok(same.length === 1, 'the paper and its two repository records: one box (' + same.length + ')');
  ok(same[0] && /Neuron/.test(same[0].journal), 'the journal paper\u2019s box: ' + (same[0] && same[0].journal));
  ok(same[0] && same[0].repos.slice().sort().join('|') === 'NIH NIMH Data Archive|Zenodo', 'a purple chip for each repository, by its short name: ' + (same[0] && same[0].repos));
  ok(cs.some((c) => /^Somatic mutation in human cerebellum/.test(c.title) && !c.repos.length), 'a preprint server\u2019s paper of another title: a box of its own, no chips');
  const box = page.locator('.view-feed .pcard', { hasText: TITLE });
  ok(await box.locator('.repo-chips').evaluate((el) => el.previousElementSibling && el.previousElementSibling.classList.contains('pcard-meta')), 'the chips are on a line under the journal line');
  ok(await box.locator('.badge-repo').first().evaluate((b) => getComputedStyle(b).color) === await page.evaluate(() => { const s = document.createElement('span'); s.className = 'badge-preprint'; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; }),
    'purple, as the preprint\u2019s chip');
  // a chip opens the repository's page, not the paper
  await box.locator('.badge-repo', { hasText: 'Zenodo' }).click(); await wait(300);
  const opened = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'openUrl').map((c) => c[1]));
  ok(opened.pop() === 'https://doi.org/10.5281/zenodo.20559104', 'a chip opens the repository\u2019s page');
  ok(!(await box.evaluate((c) => c.classList.contains('is-open'))), 'and does not open the paper');

  // ---- Search online: the same, in the list of papers found
  await page.click('.tab[data-root=library]'); await wait(400);
  await page.fill('.view-library .search-input', 'cerebellar neuron somatic mutation');
  await page.waitForSelector('.view-library .online-list .row', { timeout: 6000 }); await wait(300);
  const rows = await page.$$eval('.view-library .online-list .row', (n) => n.map((r) => ({ title: r.querySelector('.row-title').textContent, repos: [...r.querySelectorAll('.badge-repo')].map((b) => b.textContent) })));
  ok(rows.length === 2 && rows.filter((r) => r.title === TITLE).length === 1, 'Search online: one row for the paper (' + rows.length + ' rows)');
  ok((rows.find((r) => r.title === TITLE) || {}).repos.join('|') === 'Zenodo|NIH NIMH Data Archive', 'with its repository chips: ' + JSON.stringify(rows));

  // ---- added to the Personal library: the chips are kept with it
  await page.evaluate(([n]) => {
    const r = TESS.online.feedRef({ kind: 'openalex', raw: JSON.stringify(n) });
    r.repos = ['Zenodo|https://doi.org/10.5281/zenodo.20559104', 'NIH NIMH Data Archive|https://doi.org/10.15154/09cz-kc07'];
    TESS.store.importRefs([r]);
  }, [NEURON]);
  const kept = await page.evaluate((t) => { const S = TESS.store; const id = S.all({}).filter((r) => r.title === t)[0].id; return S.get(id).repos; }, TITLE);
  ok(Array.isArray(kept) && kept.length === 2 && /^Zenodo\|https:\/\/doi\.org\/10\.5281/.test(kept[0]), 'stored with the paper: ' + JSON.stringify(kept));
  // the same paper again, from another copy: the repositories are joined, once each
  await page.evaluate(([n]) => {
    const r = TESS.online.feedRef({ kind: 'openalex', raw: JSON.stringify(n) });
    r.repos = ['Zenodo|https://doi.org/10.5281/zenodo.99', 'Dryad|https://doi.org/10.5061/dryad.1'];
    TESS.store.importRefs([r]);
  }, [NEURON]);
  const kept2 = await page.evaluate((t) => { const S = TESS.store; const id = S.all({}).filter((r) => r.title === t)[0].id; return S.get(id).repos.map((x) => x.split('|')[0]); }, TITLE);
  ok(kept2.join('|') === 'Zenodo|NIH NIMH Data Archive|Dryad', 'another copy: a new repository added, one already there once: ' + kept2);
  await page.click('.tab[data-root=folders]'); await wait(600);
  await page.evaluate(() => { const b = document.querySelector('.view-folders .view-body'); if (b) b.scrollTop = 0; });
  if (!(await page.$('.view-folders .pcard'))) { await page.locator('.view-folders .view-body', { hasText: 'Uncategorized' }).getByText('Uncategorized').first().click(); await wait(500); }
  const mine = page.locator('.view-folders .pcard', { hasText: TITLE }).first();
  await mine.waitFor({ timeout: 5000 }).catch(() => {});
  
  ok((await mine.locator('.badge-repo').allTextContents()).join('|') === 'Zenodo|NIH NIMH Data Archive|Dryad', 'the Personal library\u2019s box shows them too');

  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('repo-chips: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
