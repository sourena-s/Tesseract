/*
 * Paper boxes: the pen at the bottom right, as high as a keyword (the last row of keywords is no taller than the
 * others), with a link icon to the paper's page at its publisher (not PubMed or a DOI page) beside it. In the Public
 * library, a PDF button finds the free PDF and opens it to read, the paper staying where it is, and the same link; an
 * author you read is in yellow in the citation (after the first author when not first), a journal you read too.
 * Run: node web-tests/paper-links.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TITLE = 'Divergent somatic mutation patterns among human cerebellar neuron types';
const PDF = 'https://www.cell.com/action/showPdf?pii=S0896-6273(26)00512-3';
const NEURON = { id: 'https://openalex.org/W4414671868', doi: 'https://doi.org/10.1016/j.neuron.2026.07.022', display_name: TITLE, type: 'article',
  publication_year: 2026, publication_date: '2026-08-01', authorships: [{ author: { id: 'https://openalex.org/A9', display_name: 'Ann Keller' }, author_position: 'first' }, { author: { id: 'https://openalex.org/A1', display_name: 'Tyto Alba' }, author_position: 'middle' }, { author: { id: 'https://openalex.org/A3', display_name: 'Bo Ng' }, author_position: 'last' }],
  ids: { openalex: 'https://openalex.org/W4414671868', doi: 'https://doi.org/10.1016/j.neuron.2026.07.022', pmid: 'https://pubmed.ncbi.nlm.nih.gov/42575091' },
  open_access: { is_oa: true }, best_oa_location: { pdf_url: PDF },
  primary_location: { landing_page_url: 'https://www.cell.com/neuron/fulltext/S0896-6273(26)00512-3', version: 'publishedVersion',
    source: { display_name: 'Neuron', type: 'journal', host_organization_name: 'Cell Press' } } };

(async () => {
  const app = await openApp({ stayHome: true });
  const page = app.page;
  await page.evaluate(([n, pdf]) => {
    const S = TESS.store, M = TESS.model;
    S.importRefs([M.normalizeRef({ type: 'article', title: 'Plaques and tangles in the ageing brain: a longitudinal study of two cohorts', authors: ['Keller, Ann'], year: 2025, journal: 'Brain', doi: '10.4444/t1', url: 'https://academic.oup.com/brain/article/1', tags: ['Tau', 'Sleep', 'Owls', 'Amyloid', 'Dementia', 'Neuroinflammation', 'Microglia'] }),
      M.normalizeRef({ type: 'article', title: 'Only a DOI', authors: ['Ng, A'], year: 2024, journal: 'Cell', doi: '10.4444/t2', url: 'https://pubmed.ncbi.nlm.nih.gov/123/', tags: ['Tau'] }),
      M.normalizeRef({ type: 'article', title: 'Only a PMID', authors: ['Li, B'], year: 2023, journal: 'Glia', pmid: '456', tags: ['Tau'] })]);
    S.setMeta('folder_asked', '1');
    window.Android.__pdfUrls = [pdf];
    const f = S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A1', keywords: [] });
    S.setReadsAll(f, true);
    window.Android.__feedRows = [{ follow: f, key: 'doi:10.1016/j.neuron.2026.07.022', kind: 'openalex', date: n.publication_date, raw: JSON.stringify(n) }];
    window.Android.checkFeed(true);
  }, [NEURON, PDF]);
  // ---- the Personal library
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(800);
  await page.locator('.view-folders .shelf-head', { hasText: 'Tau' }).first().click(); await wait(800);
  const card = (t) => page.locator('.view-folders .pcard', { hasText: t }).first();
  const rows = await card('Plaques and tangles').evaluate((c) => {
    const tags = c.querySelector('.pcard-tags'), kws = [...tags.querySelectorAll(':scope > .ltag')].filter((k) => k.getBoundingClientRect().height > 0), acts = tags.querySelector('.pcard-acts');
    const tops = [...new Set(kws.map((k) => Math.round(k.getBoundingClientRect().top)))].sort((a, b) => a - b);
    const lastKw = kws[kws.length - 1].getBoundingClientRect(), a = acts.getBoundingClientRect(), pen = acts.querySelector('.pcard-edit').getBoundingClientRect(), box = c.querySelector('.pcard-head').getBoundingClientRect();
    return { gaps: tops.slice(1).map((t, i) => t - tops[i]), rowsH: Math.round(tags.getBoundingClientRect().height), kwH: Math.round(lastKw.height), actsH: Math.round(a.height),
      sameRow: Math.abs(a.top - lastKw.top) < 1, right: Math.round(box.right - pen.right) };
  });
  ok(rows.actsH === rows.kwH && rows.sameRow, 'the pen and link on the last row, as high as a keyword: ' + JSON.stringify(rows));
  ok(rows.gaps.length === 1 && rows.rowsH === rows.gaps[0] + rows.kwH, 'the last row no taller than the one above: ' + JSON.stringify(rows));
  ok(rows.right <= 16, 'the pen at the bottom right: ' + rows.right);
  const calls = () => page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'openUrl' || c[0] === 'downloadPdf' || c[0] === 'openPdf').map((c) => c[0] + ' ' + (Array.isArray(c[2]) ? c[2].join(',') : c[1])));
  await card('Plaques and tangles').locator('.pcard-link').click(); await wait(200);
  ok((await calls()).pop() === 'openUrl https://academic.oup.com/brain/article/1', 'the link: the publisher\u2019s page');
  ok(!(await card('Plaques and tangles').evaluate((c) => c.classList.contains('is-open'))), 'and the paper did not open');
  await card('Only a DOI').locator('.pcard-link').click(); await wait(200);
  ok((await calls()).pop() === 'openUrl https://doi.org/10.4444/t2', 'a PubMed address only: its DOI (which leads to the publisher)');
  ok(!(await card('Only a PMID').locator('.pcard-link').count()), 'only a PMID: no link');
  // ---- the Public library
  await page.click('.tab[data-root=feed]'); await wait(2500);
  const pub = page.locator('.view-feed .pcard', { hasText: TITLE }).first();
  ok(await pub.locator('.pcard-acts .pcard-read').isVisible() && await pub.locator('.pcard-acts .pcard-link').isVisible(), 'a Public library paper: PDF and link at the bottom right');
  // the citation: the author you read in yellow, after the first author; no line naming who brought it in
  const cite = await pub.evaluate((c) => ({ meta: c.querySelector('.pcard-meta').textContent, hit: [...c.querySelectorAll('.pcard-meta .cite-hit')].map((x) => x.textContent + ':' + getComputedStyle(x).color).join('|'), src: c.querySelector('.pcard-tags').textContent }));
  ok(/^Keller, Alba et al\. \(2026\) Neuron/.test(cite.meta) && cite.hit === 'Alba:rgb(255, 212, 0)', 'the citation: Keller, Alba (yellow) et al.: ' + JSON.stringify(cite));
  ok(!/Tyto Alba|wrote this|published this/.test(cite.src), 'no line naming the author you read: ' + cite.src);
  const n0 = await page.evaluate(() => TESS.store.all({}).length);
  await pub.locator('.pcard-link').click(); await wait(200);
  ok((await calls()).pop() === 'openUrl https://www.cell.com/neuron/fulltext/S0896-6273(26)00512-3', 'its link: the page at Cell, not the DOI or PubMed');
  await pub.locator('.pcard-read').click(); await wait(1500);
  const c = await calls();
  ok(c.some((x) => x === 'downloadPdf ' + PDF) && /^openPdf dl/.test(c[c.length - 1]), 'PDF: found, fetched and opened: ' + c.slice(-2).join(' | '));
  ok(await page.evaluate(() => TESS.store.all({}).length) === n0 && !(await pub.evaluate((x) => x.classList.contains('is-copied'))), 'and the paper is not in your Personal library');
  ok(await pub.locator('.pcard-read').textContent() === 'PDF', 'the button as it was');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('paper-links: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
