/*
 * Papers chosen in either library, and a question to the AI about them (the question mark in the choosing bar): it says
 * first how many PDFs are looked for online, fetches those, attaches all, and answers with the papers' numbers.
 * Run: node web-tests/ask-papers.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
const SHOTS = process.env.SHOTS;
const link = (u) => ({ status: 200, body: JSON.stringify({ message: { link: [{ URL: u, 'content-type': 'application/pdf' }] } }) });

(async () => {
  const app = await openApp({ stayHome: true, http: { 'api.crossref.org/works/10.4444/bat': link('https://pub.example/bat.pdf'), 'api.crossref.org/works/10.5555/feedfox': link('https://pub.example/fox.pdf') } });
  const page = app.page;
  page.setDefaultTimeout(6000);
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    window.__ids = S.importRefs([
      M.normalizeRef({ type: 'article', title: 'Owl genomes', doi: '10.4444/owl', authors: ['Alba, Tyto'], year: 2024, abstract: 'Long reads.', tags: ['DNA sequencing'], notes: 'my secret note' }),
      M.normalizeRef({ type: 'article', title: 'Bat genomes', doi: '10.4444/bat', year: 2023, abstract: 'Short reads.', tags: ['DNA sequencing'] }),
      M.normalizeRef({ type: 'article', title: 'Mole genomes', year: 2022, abstract: 'Old reads.', tags: ['DNA sequencing'] }),
      M.normalizeRef({ type: 'article', title: 'Elk gait', year: 2021, abstract: 'Video.', tags: ['Gait'] })]).ids;
    window.Android.__addFile('owl.pdf'); S.setPdf(window.__ids[0], 'owl.pdf', 'Owl', 1000);
    S.setMeta('folder_asked', '1');
    window.Android.__pdfUrls = ['https://pub.example/bat.pdf', 'https://pub.example/fox.pdf'];
    window.__sent = [];
    window.__answer = 'All three were sequenced [1, 2].\n- Owl: **long** reads [1]\n- Bat: short reads [2]\n- Nothing on [9].';
    window.Android.__ai = (url, body) => { window.__sent.push({ url, body }); return { status: window.__fail || 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: window.__answer }] } }] }) }; };
    window.Android.aiPostFiles = function (id, url, key, body, files) { window.__sent.push({ url, body, files: JSON.parse(files) });
      setTimeout(() => window.Android.__push({ type: 'http', id, status: window.__fail || 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: window.__answer }] } }] }) }), window.__slow || 30); };
  });
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await page.click('.view-folders .feed-boxes'); await wait(500);
  const V = '.view-folders', card = (v, t) => page.locator(v + ' .pcard', { hasText: t }).first();
  const hold = (v, t) => card(v, t).locator('.pcard-title').click({ button: 'right' });   // (a computer's way to hold)
  const text = (s) => page.textContent(s), sent = () => page.evaluate(() => window.__sent.length);
  const closeSheet = async () => { await page.evaluate(() => TESS.views.back()); await wait(300); };

  // ---- none chosen: no question mark; chosen: in the bar over the search box
  ok(!(await page.$('.pick-ask')), 'nothing chosen: no question mark');
  await hold(V, 'Owl genomes'); await card(V, 'Bat genomes').locator('.pcard-title').click(); await card(V, 'Mole genomes').locator('.pcard-title').click();
  ok(await page.isVisible(V + ' .pick-ask') && /3 selected/.test(await text(V + ' .pick-count')), 'three chosen: the question mark is there');
  const fits = await page.$eval(V + ' .pick-bar', (b) => b.scrollWidth <= b.clientWidth && [...b.querySelectorAll('button')].filter((x) => x.offsetWidth).every((x) => x.offsetWidth >= 40 && x.getBoundingClientRect().right <= innerWidth));
  ok(fits, 'the bar fits the phone');
  if (SHOTS) { await wait(300); await page.screenshot({ path: SHOTS + '/askp-bar.png' }); }
  await page.click(V + ' .pick-ask'); await wait(400);
  ok(/AI services/.test(await page.evaluate(() => [...document.querySelectorAll('.view:not(.is-hidden) .bar-title')].map((n) => n.textContent).join())) && !(await page.$('.askp')), 'no AI service: its settings');
  await closeSheet();
  await page.evaluate(() => window.Android.secretSet('gemini_key', 'K'));
  if (!(await page.isVisible(V + ' .pick-ask'))) { await hold(V, 'Owl genomes'); await card(V, 'Bat genomes').locator('.pcard-title').click(); await card(V, 'Mole genomes').locator('.pcard-title').click(); }

  // ---- said in advance, then fetched, attached and answered
  await page.click(V + ' .pick-ask'); await page.waitForSelector('.askp');
  const plan = await text('.askp-plan');
  ok(/1 has its PDF/.test(plan) && /1 PDF will be looked for online first/.test(plan) && /1 without a PDF/.test(plan), 'the plan: ' + plan);
  ok(await page.isDisabled('.askp-go') && /Fetch 1 PDF and ask Google Gemini/.test(await text('.askp-go')), 'the button says so, and waits for a question');
  await page.fill('.askp-input', 'Which sequencing did each use?');
  ok(await sent() === 0 && !(await page.evaluate(() => window.Android.__calls.some((c) => c[0] === 'downloadPdf'))), 'nothing fetched or sent before the button');
  if (SHOTS) { await wait(300); await page.screenshot({ path: SHOTS + '/askp-ask.png' }); }
  await page.click('.askp-go'); await page.waitForSelector('.askp-a');
  const one = await page.evaluate(() => window.__sent);
  ok(one.length === 1 && Object.values(one[0].files).sort().join().replace(/dl\w+/, 'dl') === 'dl.pdf,owl.pdf', 'one request, both PDFs attached: ' + JSON.stringify(one.map((x) => x.files)));
  ok(/Which sequencing did each use/.test(one[0].body) && /Old reads/.test(one[0].body) && !/Elk/.test(one[0].body) && !/secret note/.test(one[0].body) && !/responseMimeType/.test(one[0].body), 'the question, the third by its abstract; not the others, nor notes');
  ok(await page.evaluate(() => !!TESS.store.get(window.__ids[1]).pdf), 'the PDF fetched is kept with its paper');
  const a = await text('.askp-a');
  ok(/All three were sequenced 12\./.test(a) && /long reads 1/.test(a) && !/\*\*/.test(a) && /\[9\]/.test(a) && await page.$$eval('.askp-cite', (n) => n.length) === 4, 'the answer, its numbers as buttons, one that is no paper left as it is: ' + a);
  ok(/Answered by Google Gemini from 3 papers; 1 of 1 PDF found online; 1 paper read by the abstract only/.test(await text('.askp-note')), 'what it was made from: ' + await text('.askp-note'));
  await page.locator('.askp-cite').nth(3).click();
  ok(/Bat genomes/.test(await text('.askp-paper.is-on')), 'a number points to its paper');
  if (SHOTS) { await wait(400); await page.screenshot({ path: SHOTS + '/askp-answer.png' }); }
  await page.locator('.askp-paper', { hasText: 'Owl genomes' }).click();
  ok(await page.evaluate(() => window.Android.__calls.some((c) => c[0] === 'openPdf' && c[1] === 'owl.pdf')) && await page.isVisible('.askp'), 'a paper opens its PDF, the answer stays');

  // ---- another question knows the first; closed while it reads: the answer is not lost
  await page.evaluate(() => { window.__slow = 900; window.__answer = 'The owl [1].'; });
  await page.fill('.askp-input', 'And the longest?'); await page.click('.askp-go'); await wait(200);
  await closeSheet();
  ok(!(await page.$('.askp')) && await page.isVisible(V + ' .pick-ask'), 'closed: the papers stay chosen');
  await wait(1100);
  const two = await page.evaluate(() => window.__sent[1].body);
  ok(/Asked before/.test(two) && /All three were sequenced/.test(two), 'the question before goes with it');
  ok(/The answer about your 3 papers is here/.test(await text('.toast')), 'it says the answer came');
  await page.click(V + ' .pick-ask'); await page.waitForSelector('.askp-a');
  ok(await page.$$eval('.askp-a', (n) => n.length) === 2, 'opened again: both answers');

  // ---- stopped; failed: said, the question kept
  await page.fill('.askp-input', 'Stop me'); await page.click('.askp-go'); await wait(150); await page.click('.askp-stop'); await wait(1100);
  ok(await page.$$eval('.askp-a', (n) => n.length) === 2 && await page.inputValue('.askp-input') === 'Stop me', 'stopped: no answer after, the question is still there');
  await page.evaluate(() => { window.__slow = 30; window.__fail = 401; });
  await page.click('.askp-go'); await page.waitForSelector('.overlay-dialog');
  ok(/No answer/.test(await text('.overlay-dialog')), 'it fails: said');
  await closeSheet(); await page.evaluate(() => { window.__fail = 0; });
  ok(await page.inputValue('.askp-input') === 'Stop me', 'the question kept');
  await closeSheet(); await page.evaluate(() => TESS.views.back()); await wait(200);

  // ---- the papers an /api search found, chosen and asked about
  await page.evaluate(() => { window.__sent = []; window.__answer = JSON.stringify({ papers: [{ n: 1, why: 'Sequenced' }, { n: 2, why: 'Sequenced too' }] }); });
  const inp = V + ' .ribbon .search-input';
  await page.fill(inp, '/api DNA sequencing'); await wait(400); await page.press(inp, 'Enter'); await page.waitForSelector(V + ' .ask-note');
  await page.locator(V + ' .pcard .pcard-title').nth(0).click({ button: 'right' }); await page.locator(V + ' .pcard .pcard-title').nth(1).click();
  await page.evaluate(() => { window.__sent = []; window.__answer = 'Both [1, 2].'; });
  await page.click(V + ' .pick-ask'); await page.waitForSelector('.askp');
  await page.fill('.askp-input', 'What did they sequence?'); await page.click('.askp-go'); await page.waitForSelector('.askp-a');
  ok(/Ask about 2 papers/.test(await text('.sheet')) && /Both 12/.test(await text('.askp-a')) && await sent() === 1, 'from an /api shortlist: asked about the two chosen');
  await closeSheet();
  ok(await page.$$eval(V + ' .pcard', (n) => n.length) === 2 && await page.isVisible(V + ' .ask-note'), 'the shortlist is still there');
  await page.evaluate(() => TESS.views.back()); await page.fill(inp, ''); await wait(400);

  // ---- too many for one request: read in groups, one answer made of them, the numbers going on
  const many = await page.evaluate(() => new Promise((res) => {
    window.__sent = []; window.__answer = 'Part [17].';
    const list = Array.from({ length: 18 }, (_, i) => ({ key: i, n: i + 1, title: 'Paper no ' + (i + 1), pdf: 'f' + i + '.pdf', size: 1000 }));
    TESS.tagger.askPapers('Q?', list, { full: true }, (err, ans) => res({ err, text: ans && ans.text, n: window.__sent.map((x) => x.files ? Object.keys(x.files).length : 'text'), second: window.__sent[1].body, last: window.__sent[2].body }));
  }));
  ok(!many.err && many.n.join() === '15,3,text' && /Paper 16\b/.test(many.second) && !/Paper 1\\n/.test(many.second) && /Group 2/.test(many.last), 'two groups, then one answer: ' + many.n);

  // ---- the Public library: chosen there too; a PDF found brings its paper to the Personal library
  await page.evaluate(() => {
    const S = TESS.store, today = new Date().toISOString().slice(0, 10);
    const f = S.addFollow({ kind: 'author', label: 'Fox, Ann', oa: 'filter=author.id:A1', epmc: '', keywords: [] });
    S.setReadsAll(f, true);
    const raw = (n, t, doi) => JSON.stringify({ id: 'https://openalex.org/' + n, display_name: t, doi: 'https://doi.org/' + doi, publication_date: today, publication_year: 2026, type: 'article', authorships: [{ author: { display_name: 'Ann Fox', id: 'https://openalex.org/A1' } }], abstract_inverted_index: { Reads: [0] } });
    window.Android.__feedRows = [['W1', 'Fox genomes', '10.5555/feedfox'], ['W2', 'Hen genomes', '10.5555/feedhen'], ['W3', 'Cow genomes', '10.5555/feedcow']].map((x) => ({ key: 'doi:' + x[2], kind: 'openalex', raw: raw(...x), date: today }));
    window.Android.checkFeed(true); window.__sent = []; window.__answer = 'Fox [1] and hen [2].';
  });
  await wait(400); await page.click('.tab[data-root=feed]'); await wait(900);
  const F = '.view-feed', shown = () => page.evaluate(() => TESS.store.stats().count), n0 = await shown();
  await hold(F, 'Fox genomes'); await wait(100); await card(F, 'Hen genomes').locator('.pcard-title').click(); await wait(100);
  ok(await page.$$eval(F + ' .pcard.is-picked', (n) => n.length) === 2 && !(await page.$(F + ' .pcard.is-open')) && !(await page.$(F + ' .pick-delete')) && !(await page.$(F + ' .pick-edit')), 'two chosen, with the question mark alone');
  if (SHOTS) { await wait(300); await page.screenshot({ path: SHOTS + '/askp-public.png' }); }
  await page.click(F + ' .pick-ask'); await page.waitForSelector('.askp');
  ok(/2 PDFs will be looked for online first \(a paper found is added to your Personal library/.test(await text('.askp-plan')), 'it says the papers are added: ' + await text('.askp-plan'));
  await page.fill('.askp-input', 'Which?'); await page.click('.askp-go'); await page.waitForSelector('.askp-a');
  ok(await shown() === n0 + 1 && await page.evaluate(() => TESS.store.all({}).some((r) => r.title === 'Fox genomes' && TESS.store.get(r.id).pdf)), 'the one with a free PDF is in the Personal library with it');
  ok(!/be looked for/.test(await text('.askp-plan')), 'the other is not looked for again: ' + await text('.askp-plan'));
  await closeSheet(); await page.evaluate(() => TESS.views.back()); await wait(200);
  ok(!(await page.$(F + ' .pick-bar')) && await page.$$eval(F + ' .pcard.is-picked', (n) => n.length) === 0, 'back: choosing ends');
  await card(F, 'Cow genomes').locator('.pcard-title').click(); await wait(400);
  ok(await page.$$eval(F + ' .pcard.is-open', (n) => n.length) === 1, 'a tap opens a paper as before');

  // ---- Simple: no question mark, and nothing to choose in the Public library
  await page.evaluate(() => TESS.views.setMode('simple')); await wait(500);
  await page.click('.tab[data-root=folders]'); await wait(400); await hold(V, 'Owl genomes'); await wait(100);
  ok(await page.isVisible(V + ' .pick-bar') && !(await page.$('.pick-ask')), 'Simple: no question mark');
  await page.evaluate(() => TESS.views.back());
  await page.click('.tab[data-root=feed]'); await wait(500); await hold(F, 'Cow genomes'); await wait(100);
  ok(!(await page.$(F + ' .pick-bar')), 'Simple: nothing chosen in the Public library');
  ok(!app.errors.length, 'no errors: ' + app.errors.join('; '));
  await app.browser.close();
  console.log('ask-papers: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 700), e.stack.split('\n').filter((l) => /ask-papers/.test(l))[0]); process.exit(1); });
