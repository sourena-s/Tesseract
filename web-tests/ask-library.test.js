/*
 * Asking the AI for papers: a search in either library that starts with : or \ . Titles and abstracts, or full texts: then
 * it says first how many PDFs are looked for online, fetches those, and attaches all PDFs. Only Enter or the button asks.
 * Run: node web-tests/ask-library.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
const SHOTS = process.env.SHOTS;

const HTTP = {
  'api.crossref.org/works/10.4444/bat': { status: 200, body: JSON.stringify({ message: { link: [{ URL: 'https://pub.example/bat.pdf', 'content-type': 'application/pdf' }] } }) },
  'api.crossref.org/works/10.5555/feedfox': { status: 200, body: JSON.stringify({ message: { link: [{ URL: 'https://pub.example/fox.pdf', 'content-type': 'application/pdf' }] } }) }
};

(async () => {
  const app = await openApp({ stayHome: true, http: HTTP });
  const page = app.page;
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    const ids = S.importRefs([
      M.normalizeRef({ type: 'article', title: 'Owl sight', doi: '10.4444/owl', authors: ['Alba, Tyto'], year: 2024, abstract: 'We used two-photon imaging.', tags: ['Vision'], notes: 'my secret note' }),
      M.normalizeRef({ type: 'article', title: 'Bat hearing', doi: '10.4444/bat', year: 2023, abstract: 'Electrodes.', tags: ['Hearing'] }),
      M.normalizeRef({ type: 'article', title: 'Mole touch', year: 2022, abstract: 'Whiskers.', tags: ['Touch'] })]).ids;
    window.__ids = ids;
    window.__sent = [];
    // answers with every paper whose part of the request has one of these words
    window.__pick = /two-photon/;
    window.Android.__ai = (url, body, named) => {
      window.__sent.push({ url, body, named: named || null });
      const req = JSON.parse(body), text = JSON.stringify(req);
      let out = [];
      if (named) { let n = 0; req.contents[0].parts.forEach((p) => { if (p.inlineData) { n++; out.push({ n, why: 'It says so in the methods' }); } }); }
      else text.split(/Paper (?=\d+\\nTitle)/).slice(1).forEach((t) => { if (window.__pick.test(t)) out.push({ n: parseInt(t, 10), why: 'Uses two-photon imaging' }); });
      return { status: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ papers: out }) }] } }] }) };
    };
    S.setMeta('folder_asked', '1');
  });
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=folders]'); await wait(700);
  const V = '.view-folders', input = V + ' .ribbon .search-input';
  const titles = (v) => page.$$eval((v || V) + ' .view-body .pcard .pcard-title', (n) => n.map((x) => x.textContent));

  // ---- not set up
  await page.fill(input, '/api which use two-photon imaging'); await wait(400);
  ok(/needs an AI service/.test(await page.textContent(V + ' .ask-box')), 'no AI service: it says so');
  await page.fill(input, ''); await wait(400);
  ok(await page.isHidden(V + ' .ask-box'), 'the box goes with the question');

  // ---- titles and abstracts
  await page.evaluate(() => window.Android.secretSet('gemini_key', 'K'));
  await page.type(input, '/api which use two-photon imaging'); await wait(500);
  ok(await page.isVisible(V + ' .ask-mode') && /3 papers in your library/.test(await page.textContent(V + ' .ask-box')), 'the box: how many papers are searched');
  ok((await page.evaluate(() => window.__sent.length)) === 0, 'nothing is sent while typing');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/ask-abstract.png' });
  await page.press(input, 'Enter'); await page.waitForSelector(V + ' .ask-note', { timeout: 5000 });
  ok((await titles()).join('|') === 'Owl sight', 'the papers the AI chose: ' + await titles());
  ok(/1 of 3 papers for .which use two-photon imaging., chosen by Google Gemini/.test(await page.textContent(V + ' .ask-note')), 'how many: ' + await page.textContent(V + ' .ask-note'));
  ok(/Uses two-photon/.test(await page.textContent(V + ' .ask-why')), 'why it was chosen');
  const sent = await page.evaluate(() => window.__sent[0].body);
  ok(/Request: which use two-photon/.test(sent) && /Electrodes/.test(sent) && !/secret note/.test(sent), 'sent: the request, titles and abstracts, never notes');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/ask-answer.png' });
  await page.fill(input, 'Bat'); await wait(500);
  ok(await page.isHidden(V + ' .ask-box') && (await titles()).join('|') === 'Bat hearing', 'an ordinary search again');

  // ---- the chips narrow what is asked
  await page.fill(input, ''); await wait(400);
  await page.fill(input, '/API two-photon'); await wait(400);
  ok(await page.isVisible(V + ' .ask-box'), '/API does the same');
  const box = async (t) => { await page.fill(input, t); await wait(250); return page.isVisible(V + ' .ask-box'); };
  ok(await box('/') && await box('/ap') && await box('/api') && await page.isDisabled(V + ' .ask-go'), 'while the command is typed: the box, nothing to ask yet');
  await page.press(input, 'Enter'); await wait(200);
  ok(await page.$(V + ' .ask-run') === null, 'Enter on the command alone asks nothing');
  ok(!(await box('/apiary')) && !(await box(':owl')) && !(await box('\\owl')), 'other words, : and \\ are an ordinary search');
  await page.fill(input, '/api two-photon'); await wait(400);

  // ---- full texts: said in advance, fetched, attached
  await page.evaluate(() => { TESS.store.setPdf(window.__ids[0], 'owl.pdf', 'Owl', 1000); window.Android.__files && 0; window.Android.__pdfUrls = ['https://pub.example/bat.pdf', 'https://pub.example/fox.pdf']; window.__sent = []; });
  await page.evaluate(() => { const o = window.Android.aiPostFiles; window.Android.aiPostFiles = function (id, url, key, body, files) { window.__attached = JSON.parse(files);
    const r = window.Android.__ai(url, body, JSON.parse(files)); setTimeout(() => window.Android.__push({ type: 'http', id, status: r.status, body: r.body }), 30); }; });
  await page.click(V + ' .ask-mode button:nth-child(2)'); await wait(200);
  const plan = await page.textContent(V + ' .ask-box');
  ok(/1 has its PDF/.test(plan) && /1 PDF will be looked for online/.test(plan) && /1 without a PDF or a link/.test(plan), 'the plan before anything is fetched: ' + plan);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/ask-full.png' });
  await page.click(V + ' .ask-go'); await page.waitForSelector('.overlay-dialog');
  ok(/Look for 1 PDF online/.test(await page.textContent('.overlay-dialog')), 'asked first, with the number');
  ok(!(await page.evaluate(() => window.Android.__calls.some((c) => c[0] === 'downloadPdf'))), 'nothing fetched before the answer');
  await page.click('.overlay-dialog .btn-primary'); await page.waitForSelector(V + ' .ask-note', { timeout: 8000 });
  ok(await page.evaluate(() => !!TESS.store.get(window.__ids[1]).pdf), 'the PDF fetched is kept with its paper');
  ok(await page.evaluate(() => Object.keys(window.__attached).length === 2), 'every PDF is attached');
  ok(/1 of 1 PDF found online/.test(await page.textContent(V + ' .ask-note')) && /1 paper judged by the abstract only/.test(await page.textContent(V + ' .ask-note')), 'what was found and what was not: ' + await page.textContent(V + ' .ask-note'));
  ok((await titles()).length === 2, 'the papers chosen from their PDFs');

  // ---- Public library: a PDF found brings its paper to the Personal library
  await page.fill(input, ''); await wait(300);
  await page.evaluate(() => {
    const S = TESS.store, today = new Date().toISOString().slice(0, 10);
    const f = S.addFollow({ kind: 'author', label: 'Fox, Ann', oa: 'filter=author.id:A1', epmc: '', keywords: [] });
    S.setFollowOption && S.setFollowOption(f, 'all', true);
    const raw = (n, t, doi, abs) => JSON.stringify({ id: 'https://openalex.org/' + n, display_name: t, doi: 'https://doi.org/' + doi, publication_date: today, publication_year: 2026, type: 'article', authorships: [{ author: { display_name: 'Ann Fox', id: 'https://openalex.org/A1' } }], abstract_inverted_index: abs });
    window.Android.__feedRows = [
      { key: 'doi:10.5555/feedfox', kind: 'openalex', raw: raw('W1', 'Fox smell with imaging', '10.5555/feedfox', { 'two-photon': [0], imaging: [1] }), date: today },
      { key: 'doi:10.5555/feedelk', kind: 'openalex', raw: raw('W2', 'Elk gait by video', '10.5555/feedelk', { Video: [0], only: [1] }), date: today }];
    window.Android.checkFeed(true);
  });
  await wait(400);
  await page.click('.tab[data-root=feed]'); await wait(900);
  const F = '.view-feed', fin = F + ' .ribbon .search-input';
  await page.evaluate(() => TESS.store.setMeta('ask_full', ''));
  await page.fill(fin, '/api two-photon'); await wait(500);
  await page.press(fin, 'Enter'); await page.waitForSelector(F + ' .ask-note', { timeout: 5000 });
  ok((await titles(F)).join('|') === 'Fox smell with imaging', 'Public library: ' + await titles(F));
  const n0 = await page.evaluate(() => TESS.store.stats().count);
  await page.click(F + ' .ask-mode button:nth-child(2)'); await wait(200);
  ok(/2 PDFs will be looked for online first \(a paper found is added to your Personal library/.test(await page.textContent(F + ' .ask-box')), 'it says the papers are added: ' + await page.textContent(F + ' .ask-box'));
  await page.click(F + ' .ask-go'); await page.waitForSelector('.overlay-dialog'); await page.click('.overlay-dialog .btn-primary');
  await page.waitForFunction(() => /found online/.test((document.querySelector('.view-feed .ask-note') || {}).textContent || ''), null, { timeout: 8000 });
  const kept = await page.evaluate(() => TESS.store.all({}).filter((r) => /10.5555/.test(r.doi)).map((r) => r.title + ':' + !!r.pdf).join('|'));
  ok(await page.evaluate(() => TESS.store.stats().count) === n0 + 1 && kept === 'Fox smell with imaging:true', 'the one with a free PDF is in the Personal library, the other is not: ' + kept);
  await page.fill(fin, ''); await wait(500);
  ok((await titles(F)).length === 2, 'all papers again');

  // ---- stopped, and Simple
  await page.evaluate(() => { TESS.store.setMeta('ask_full', ''); window.Android.__aiDelay = 1500; });
  await page.fill(fin, '/api two-photon'); await wait(400); await page.press(fin, 'Enter'); await wait(150);
  await page.click(F + ' .ask-stop'); await wait(1800);
  ok(!(await page.$(F + ' .ask-note')) && await page.isVisible(F + ' .ask-go'), 'stopped: no answer comes after');
  ok(!app.errors.length, 'no errors: ' + app.errors.join('; '));
  await app.browser.close();
  console.log('ask-library: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
