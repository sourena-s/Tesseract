/*
 * A profile's Scan network: on someone's profile (and your own) a button scans their network on OpenAlex (found by
 * their ORCID, else by name): their papers and co-authors drawn as the Reading network's graph, to scan further from.
 * Your own deep scan is left as it was. Run: node web-tests/profile-scan.test.js
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }

const au = (id, name, inst) => ({ author: { id: 'https://openalex.org/' + id, display_name: name }, institutions: inst ? [{ display_name: inst }] : [] });
const works = (list) => ({ status: 200, body: JSON.stringify({ meta: { count: list.length, next_cursor: null }, results: list }) });
const w = (id, year, authors) => ({ id: 'https://openalex.org/' + id, publication_year: year, authorships: authors });
const http = {
  'authors/orcid:0000-0002-1825-0097': { status: 200, body: JSON.stringify({ id: 'https://openalex.org/A50', display_name: 'Bob Barnowl' }) },
  'filter=author.id:A50,': works([
    w('W1', 2024, [au('A50', 'Bob Barnowl', 'Leiden University'), au('A51', 'Tyto Alba', 'Uppsala University'), au('A52', 'Surnia Ulula', 'ETH Zurich')]),
    w('W2', 2023, [au('A50', 'Bob Barnowl', 'Leiden University'), au('A51', 'Tyto Alba', 'Uppsala University')])]),
  'filter=author.id:A51,': works([w('W3', 2024, [au('A51', 'Tyto Alba', 'Uppsala University'), au('A53', 'Ninox Boobook', 'Monash University')])]),
  'search=Ann': { status: 200, body: JSON.stringify({ results: [{ id: 'https://openalex.org/A60', display_name: 'Ann Muller' }] }) },
  'filter=author.id:A60,': works([w('W9', 2024, [au('A60', 'Ann Muller', 'Erasmus MC'), au('A61', 'Athene Noctua', 'Erasmus MC')])]),
  'filter=author.id:': works([]),
};
const ME = `window.__netFn = { status: function (b, net) { return [200, { email: net.session.email, member: net.members[net.session.user], terms: { version: '2026-12-09', accepted: true } }]; } };`;

(async () => {
  const app = await openApp({ stayHome: true, http, cloudScript: ME, cloud: { code: '123456', session: { email: 'a.muller@erasmusmc.nl', user: 'u-ann' },
    members: { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [111], messages_on: true }, 'u-bob': { name: 'Bob Barnowl', route: 'author', pmids: [], messages_on: true, orcid: '0000-0002-1825-0097' } },
    follows: [] } });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  const vis = '.view:not(.is-hidden) ';
  // your own deep scan, kept: it stays as it was
  await page.evaluate(() => TESS.store.setMeta('reading_net_state', ''));
  await page.click('.tab[data-root=network]'); await wait(1500); await page.keyboard.press('Escape'); await wait(300);
  await page.evaluate(() => TESS.people.openMember({ id: 'u-bob', name: 'Bob Barnowl', orcid: '0000-0002-1825-0097' })); await wait(900);
  const btn = page.locator(vis + '.profile-scan');
  ok(await btn.count() === 1, 'a Scan network button on their profile');
  ok(/Scan their network/.test(await btn.textContent()), 'it says Scan their network');
  await btn.click();
  await page.waitForSelector(vis + '.reading-sum', { timeout: 15000 }); await wait(500);
  ok(/Network of Bob Barnowl/.test(await page.textContent(vis + '.bar-title')), 'the screen is their network');
  const sum = await page.textContent(vis + '.reading-sum');
  ok(/Deep scan of 1 author \(OpenAlex\): 2 papers/.test(sum), 'scanned from them (' + sum + ')');
  const calls = await page.evaluate(() => window.Android.__calls.filter((c) => c[0] === 'httpGet').map((c) => c[2]).join('\n'));
  ok(/authors\/orcid:0000-0002-1825-0097/.test(calls), 'found by their ORCID');
  ok(await page.locator(vis + '.rg-seg').count() === 0, 'no switch to your library');
  ok(await page.locator(vis + '.rg-deep').count() === 1 && /Scan further/.test(await page.textContent(vis + '.rg-deep')), 'Scan further offered');
  ok(!/Keywords you may be missing/.test(await page.textContent(vis.trim())), 'nothing about your library');
  ok(await page.locator(vis + '.reading-graph svg, ' + vis + '.reading-graph canvas').count() > 0, 'the graph drawn');
  // your own Reading network: no deep scan kept from theirs
  await page.evaluate(() => TESS.views.back()); await wait(500);
  ok(!/"scan"/.test(await page.evaluate(() => TESS.store.getMeta('reading_net_state', '') || '')), 'their scan not kept as yours');
  // your own profile: Scan your network, found by name (no ORCID)
  await page.evaluate(() => TESS.people.openMember({ id: 'u-ann', name: 'Ann Muller' })); await wait(900);
  const mine = page.locator(vis + '.profile-scan');
  ok(await mine.count() === 1 && /Scan your network/.test(await mine.textContent()), 'Scan your network on your profile');
  await mine.click();
  await page.waitForSelector(vis + '.reading-sum', { timeout: 15000 }); await wait(500);
  ok(/1 paper/.test(await page.textContent(vis + '.reading-sum')), 'your network scanned by name');
  await app.browser.close();
  console.log('profile-scan: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
