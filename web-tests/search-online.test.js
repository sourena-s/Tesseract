/*
 * Search logic, online: what is typed goes to OpenAlex as OpenAlex takes it (NOT for a minus word, years as a filter),
 * more papers on request, a DOI names one paper, "too fast" is asked again and is not "used up", the last searches are
 * kept, and the email the lookups carry is set in Export and settings.
 * Run: node web-tests/search-online.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function work(i, title) {
  return { id: 'https://openalex.org/W' + i, doi: 'https://doi.org/10.5555/found.' + i, display_name: title || 'Tau paper number ' + i, type: 'article', publication_year: 2023,
    authorships: [{ author: { display_name: 'Bubo Strix' }, author_position: 'first' }], primary_location: { source: { display_name: 'Neuron' } } };
}
function range(a, b) { const out = []; for (let i = a; i <= b; i++) out.push(work(i)); return out; }
const PAGE1 = { status: 200, body: JSON.stringify({ meta: { count: 31 }, results: range(1, 25) }) };

(async () => {
  // the first key found in an address answers it
  const http = {
    'works/doi:10.5555/one.1': { status: 200, body: JSON.stringify(work(99, 'A paper named by its DOI')) },
    '&page=2': { status: 200, body: JSON.stringify({ meta: { count: 31 }, results: range(26, 31) }) },
    'api.openalex.org/works': PAGE1,
    'api.openalex.org/authors': { status: 200, body: JSON.stringify({ results: [] }) },
    'api.openalex.org/sources': { status: 200, body: JSON.stringify({ results: [] }) },
    'europepmc/webservices/rest/search': { status: 200, body: JSON.stringify({ resultList: { result: [
      { id: '1', source: 'MED', pmid: '4242', doi: '10.5555/epmc.1', title: 'Glia seen from Europe PMC.', pubYear: '2024', authorList: { author: [{ lastName: 'Poe', initials: 'E' }] },
        journalInfo: { journal: { title: 'Brain' } } }] } }) }
  };
  const app = await openApp({ http });
  const page = app.page;
  const asked = () => page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet').map((c) => c[2]));
  const type = async (q) => { await page.fill('.view-library .search-input', q); };
  const rows = () => page.locator('.view-library .online-list .row').count();
  const status = () => page.textContent('.view-library .online-papers .online-status');

  // nothing typed: what the box takes
  ok(await page.locator('.view-library .search-tips li').count() === 5 && /Search online/.test(await page.textContent('.view-library .search-hint')), 'nothing typed: the five ways to narrow a search');

  // a minus word and years
  await type('tau -mice year:2019-2023');
  await page.waitForSelector('.view-library .online-list .row', { timeout: 6000 });
  let urls = await asked();
  const sent = decodeURIComponent(urls.filter((u) => /api\.openalex\.org\/works\?/.test(u)).pop() || '');
  ok(/search=\(tau\) NOT mice/.test(sent), 'a minus word goes as NOT: ' + sent);
  ok(/filter=[^&]*publication_year:2019-2023/.test(sent), 'the years go as a filter');
  ok(!urls.some((u) => /openalex\.org\/(authors|sources)/.test(u)), 'a search with filters asks for papers only (no author or journal lookups)');
  ok(await rows() === 25 && /The 25 that fit best/.test(await status()), 'the first 25 of 31: ' + await status());
  ok((await page.textContent('.view-library .section-count')).trim() === '31', 'how many there are, beside Papers');
  ok(/Follow this search/.test(await page.textContent('.view-library .online-papers-head .follow-btn')), 'the search can be followed, said in words');
  ok(!(await page.$('.view-library .fab')), 'no add button over what was found');
  // more, on request
  ok(await page.isVisible('.view-library .online-more'), 'Show more is offered');
  await page.click('.view-library .online-more');
  await page.waitForFunction(() => document.querySelectorAll('.view-library .online-list .row').length === 31, null, { timeout: 6000 });
  ok(/&page=2/.test((await asked()).pop()), 'the next page is asked for');
  ok(!(await page.isVisible('.view-library .online-more')) && (await status()).trim() === '' && await page.textContent('.view-library .online-papers-head .section-count') === '31', 'all 31 shown, nothing more to fetch: the count beside Papers, no second line: ' + await status());

  // a DOI on its own names one paper (OpenAlex's own record of it, which costs nothing)
  await type('https://doi.org/10.5555/one.1');
  await page.waitForFunction(() => /A paper named by its DOI/.test((document.querySelector('.view-library .online-list') || {}).textContent || ''), null, { timeout: 6000 });
  ok(await rows() === 1 && /Found by its DOI, from OpenAlex/.test(await status()), 'a DOI: that paper, and where it came from: ' + await status());
  ok((await asked()).some((u) => /works\/doi:10\.5555\/one\.1\?/.test(u)), 'asked for by its DOI, not searched');
  ok(!(await page.$('.view-library .online-papers-head .follow-btn')), 'one paper is not a search to follow');

  // "too fast" (HTTP 429 with a reason that is not the allowance): asked again a moment later, and nothing is said
  await page.evaluate(() => { window.Android.__http['api.openalex.org/works'] = { status: 429, body: JSON.stringify({ reason: 'requests_per_second', perSecondLimit: 10 }) }; });
  await type('synapse loss');
  await wait(1100);   // the pause before searching, and the refusal
  await page.evaluate((good) => { window.Android.__http['api.openalex.org/works'] = good; }, PAGE1);
  await page.waitForSelector('.view-library .online-list .row', { timeout: 8000 });
  ok(await rows() === 25, 'refused for being too fast, asked again: the papers came');
  ok(!/allowance|Europe PMC/.test(await status()), 'and no word of an allowance: ' + await status());

  // the allowance used up, in OpenAlex's own words: said, with the way out, and Europe PMC answers meanwhile
  await page.evaluate(() => { window.Android.__http['api.openalex.org/works'] = { status: 429, body: JSON.stringify({ reason: 'daily_budget' }) }; });
  await type('glia in europe');
  await page.waitForFunction(() => /Europe PMC/.test((document.querySelector('.view-library .online-papers .online-status') || {}).textContent || ''), null, { timeout: 8000 });
  ok(await rows() === 1 && /1 paper from Europe PMC\. OpenAlex.s free allowance is used up for today/.test(await status()), 'the allowance used up: said once, with the papers another service found: ' + await status());
  ok(/Add a key/.test(await page.textContent('.view-library .online-papers .online-status .btn')), 'and the key offered');
  await page.evaluate((good) => { window.Android.__http['api.openalex.org/works'] = good; }, PAGE1);

  // the last searches, when the box is empty
  await type('');
  await page.waitForSelector('.view-library .search-recent-chip', { timeout: 4000 });
  const recent = await page.$$eval('.view-library .search-recent-chip', (n) => n.map((c) => c.textContent));
  ok(recent[0] === 'glia in europe' && recent.indexOf('tau -mice year:2019-2023') > 0, 'the last searches, newest first: ' + recent.join(' | '));
  await page.locator('.view-library .search-recent-chip', { hasText: 'synapse loss' }).click();
  ok(await page.inputValue('.view-library .search-input') === 'synapse loss', 'one tapped: searched again');
  await page.waitForSelector('.view-library .online-list .row', { timeout: 6000 });
  await type('');

  // Export and settings: the email for Unpaywall (and OpenAlex) can be set, and is checked
  await page.click('.view-library .ribbon-menu'); await wait(300);
  await page.locator('.sheet .action', { hasText: 'Export and settings' }).click(); await wait(400);
  ok(await page.locator('.tools .tool-group').count() >= 4, 'settings in groups');
  await page.locator('.tools .tool', { hasText: 'Free PDFs' }).click(); await wait(300);
  await page.fill('.sheet input[type=email]', 'not an address');
  await page.locator('.sheet .btn-primary').click(); await wait(200);
  ok(/does not look right/.test(await page.textContent('.sheet')), 'an address that is not one is refused');
  await page.fill('.sheet input[type=email]', 'me@example.org');
  await page.locator('.sheet .btn-primary').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.getMeta('unpaywall_email', '')) === 'me@example.org', 'the email is kept');
  ok(/Unpaywall, as me@example\.org/.test(await page.locator('.tools .tool', { hasText: 'Free PDFs' }).textContent()), 'and shown on its row');
  ok(/mailto=me%40example\.org/.test(await page.evaluate(() => TESS.online.oaUrl('works/W1'))), 'OpenAlex lookups carry it');

  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  console.log('search-online: ' + passed + ' passed, ' + failed + ' failed');
  await app.browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
