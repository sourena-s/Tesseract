/*
 * Suggestions. What you do with papers is noted on the device (opened, PDF, link, saved with stars, swiped out of scope,
 * edited), kept in the backup (and so in the copy on your account), and a screen suggests from it: what brings little,
 * what has been quiet, keywords to add, words of papers put away, authors to read, papers kept but not read. It only
 * suggests: nothing changes without a tap and a confirmation. Noting can be switched off, and what was noted cleared.
 * Run: node web-tests/suggestions.test.js   (Playwright)
 */
'use strict';
const { openApp, MEMBER } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));

async function noting() {
  const app = await openApp(Object.assign({ stayHome: true }, MEMBER));
  const page = app.page;
  await page.evaluate(() => { TESS.store.addFollow(TESS.online.authorFollow({ id: 'A1', name: 'Athene Noctua' }, [])); });
  await page.click('.tab[data-root=network]'); await wait(1200);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  await page.evaluate(() => {
    const row = (n, t) => ({ follow: 1, key: 'doi:10.1234/w' + n, kind: 'openalex', date: '2026-12-0' + n, raw: JSON.stringify({ id: 'https://openalex.org/W' + n, doi: 'https://doi.org/10.1234/w' + n,
      display_name: t, publication_year: 2026, publication_date: '2026-12-0' + n, type: 'article', authorships: [{ author: { id: 'A1', display_name: 'Athene Noctua' } }],
      primary_location: { source: { display_name: 'Neuron' }, landing_page_url: 'https://example.org/w' + n } }) });
    window.Android.__feedRows = [row(1, 'First paper on owls'), row(2, 'Second paper on owls'), row(3, 'Third paper on owls')];
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=feed]'); await wait(1500);
  const card = (t, v) => page.locator((v || '.view-feed') + ' .pcard', { hasText: t }).first();
  const use = (doi) => page.evaluate((d) => TESS.store.usageRows().find((r) => r.key === 'doi:' + d) || null, doi);
  async function swipe(t, dx) {
    const b = await card(t).locator('.pcard-head').boundingBox();
    const x = b.x + (dx > 0 ? 20 : b.width - 20), y = b.y + 20;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x + dx * i / 12, y);
    await page.mouse.up(); await wait(450);
  }
  ok((await page.evaluate(() => TESS.store.usageRows().length)) === 0, 'nothing noted at first');
  const w = await card('First paper').evaluate((n) => Math.max(48, n.clientWidth * 0.16));
  await swipe('First paper', w * 2 + 6);
  let u = await use('10.1234/w1');
  ok(u && u.saved > 0 && u.stars === 2 && !u.low, 'swiped right with two stars: saved, two stars: ' + JSON.stringify(u && [u.saved > 0, u.stars]));
  ok(u && u.follows.join() === 'r:athene noctua' && u.title === 'First paper on owls' && /Noctua/.test(u.authors.join()), 'with what brought it, its title and authors: ' + JSON.stringify(u && [u.follows, u.authors]));
  await swipe('Second paper', -160);
  u = await use('10.1234/w2');
  ok(u && u.low > 0 && !u.saved, 'swiped left: out of scope');
  await card('Third paper').locator('.pcard-title').click(); await wait(500);
  u = await use('10.1234/w3');
  ok(u && u.opens === 1 && !u.saved && !u.low, 'opened: counted once');
  await card('Third paper').locator('.pcard-title').click(); await wait(400);
  await card('Third paper').locator(':scope > .pcard-dots').click(); await wait(200);
  await card('Third paper').locator('.pcard-toolwin .pcard-link').click(); await wait(300);
  u = await use('10.1234/w3');
  ok(u && u.links === 1, 'its link followed: counted');
  // the Personal library: opened, edited, starred
  await page.click('.tab[data-root=folders]'); await wait(800);
  if (await page.$('.view-folders .feed-boxes[aria-pressed=true]')) { await page.click('.view-folders .feed-boxes'); await wait(500); }
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(500);
  u = await use('10.1234/w1');
  ok(u && u.opens === 1, 'opened in the Personal library: counted');
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(400);
  await card('First paper', '.view-folders').locator(':scope > .pcard-dots').click(); await wait(200);
  await card('First paper', '.view-folders').locator('.pcard-edit').click(); await wait(500);
  await page.locator('.edit-star').nth(2).click(); await wait(100);
  await page.locator('button', { hasText: 'Save changes' }).click(); await wait(500);
  u = await use('10.1234/w1');
  ok(u && u.edits === 1 && u.stars === 3, 'edited, three stars: ' + JSON.stringify(u && [u.edits, u.stars]));

  // kept in the backup (which is what goes to your account), and brought back from it
  const back = await page.evaluate(() => { const t = TESS.store.fullBackup(), d = JSON.parse(t); window.__back = t; return { cols: d.usage && d.usage.cols, n: d.usage ? d.usage.rows.length : 0 }; });
  ok(back.n === 3 && back.cols[0] === 'key', 'the backup carries the notes: ' + back.n);
  const again = await page.evaluate(() => { const S = TESS.store; S.clearUsage(); const none = S.usageRows().length; S.restoreFull(window.__back, []); return [none, S.usageRows().length, S.usageRows().find((r) => r.key === 'doi:10.1234/w1').stars]; });
  ok(again[0] === 0 && again[1] === 3 && again[2] === 3, 'cleared, then back from the backup: ' + again);
  const merged = await page.evaluate(() => { const S = TESS.store;
    // another device's copy: more opens of one paper, an older mark for another
    const d = JSON.parse(window.__back), at = d.usage.cols.indexOf('opens'), k = d.usage.cols.indexOf('key');
    d.usage.rows.forEach((r) => { if (r[k] === 'doi:10.1234/w3') r[at] = 5; });
    S.mergeUsage(d.usage);
    return S.usageRows().find((r) => r.key === 'doi:10.1234/w3').opens; });
  ok(merged === 5, 'another device\u2019s copy: the larger count is kept');

  // switched off in the settings: nothing more is noted; cleared after a question
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  await page.locator('.sheet .action', { hasText: /^Export and settings/ }).click(); await wait(500);
  await page.locator('.tool', { hasText: 'Noting what you do is on' }).click(); await wait(300);
  ok(await page.locator('.tool', { hasText: 'Noting what you do is off' }).count() === 1, 'the settings: noting switched off');
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(500);
  ok((await use('10.1234/w1')).opens === 1, 'off: an open is not counted');
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  await page.locator('.sheet .action', { hasText: /^Export and settings/ }).click(); await wait(500);
  await page.locator('.tool', { hasText: 'Clear what was noted' }).click(); await wait(300);
  ok(/Clear what was noted\?/.test(await page.textContent('.overlay-dialog')) && (await page.evaluate(() => TESS.store.usageRows().length)) === 3, 'Clear asks first');
  await page.locator('.overlay-dialog button', { hasText: 'Clear' }).click(); await wait(300);
  ok((await page.evaluate(() => TESS.store.usageRows().length)) === 0, 'confirmed: cleared');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

async function suggesting() {
  const app = await openApp({ stayHome: true });
  const page = app.page;
  const open = async () => { await page.click('.view-folders .ribbon-menu'); await wait(300); await page.locator('.sheet .action', { hasText: 'Suggestions' }).click(); await wait(500); };
  const vis = '.view:not(.is-hidden) ';
  await page.click('.tab[data-root=folders]'); await wait(600);
  await open();
  ok(/Suggestions about your search logic come after about 30 papers kept or put away\. So far: 0\./.test(await page.textContent(vis + '.suggestions')), 'too little noted yet: it says so');
  ok(/only suggestions: nothing changes unless you tap one and confirm/.test(await page.textContent(vis + '.suggestions')), 'and that it only suggests');
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await page.evaluate(() => {
    const S = TESS.store, now = Date.now(), d = 86400000;
    S.addFollow({ kind: 'journal', label: 'Nature', oa: 'filter=primary_location.source.id:S1', keywords: ['sleep'] });
    S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A2', keywords: [] });
    S.addFollow({ kind: 'journal', label: 'Old Journal', oa: 'filter=primary_location.source.id:S2', keywords: [] });
    S.insert({ type: 'article', title: 'Starred but unread', doi: '10.9/q1', journal: 'Brain', year: 2025, authors: ['Otus, Scops'], tags: [] });
    const cols = ['key', 'title', 'journal', 'authors', 'via', 'opens', 'pdfs', 'links', 'edits', 'saved', 'stars', 'low', 'removed', 'first', 'last'], rows = [];
    const add = (key, title, authors, via, o) => rows.push(['doi:10.9/' + key, title, 'J', authors.join('\n'), via ? JSON.stringify(via) : '', o.opens || 0, o.pdfs || 0, 0, 0, o.saved || 0, o.stars || 0, o.low || 0, 0, o.first || now - 5 * d, o.last || now - d]);
    const nat = { f: ['r:nature'], k: ['sleep'] }, alba = { f: ['r:tyto alba'], k: [] }, old = { f: ['r:old journal'], k: [] };
    add('n0', 'Sleep and glymphatic clearance in owls', ['Alba, Tyto'], nat, { saved: now - 3 * d, opens: 1, pdfs: 1 });
    for (let i = 1; i <= 9; i++) add('n' + i, 'Zebrafish sleep screen ' + i, ['Danio, Rerio'], nat, { low: now - 2 * d });
    for (let i = 0; i < 7; i++) add('a' + i, 'Glymphatic clearance at rest ' + i, ['Alba, Tyto', 'Strix, Bubo'], alba, { saved: now - 2 * d, opens: 1, pdfs: 1 });
    add('a7', 'Unrelated owl pellet', ['Alba, Tyto'], alba, { low: now - 2 * d });
    add('o0', 'An old finding', ['Senex, A'], old, { saved: now - 150 * d, opens: 1, first: now - 200 * d, last: now - 150 * d });
    add('o1', 'Another old finding', ['Senex, A'], old, { saved: now - 160 * d, opens: 1, first: now - 200 * d, last: now - 160 * d });
    add('o2', 'An old miss', ['Senex, A'], old, { low: now - 190 * d, first: now - 200 * d, last: now - 190 * d });
    for (let i = 0; i < 5; i++) add('f' + i, 'Filler kept ' + i, ['Nemo' + i + ', A'], null, { saved: now - 4 * d, opens: 1, pdfs: 1 });
    for (let i = 5; i < 10; i++) add('f' + i, 'Filler away ' + i, ['Nemo' + i + ', A'], null, { low: now - 4 * d });
    add('q1', 'Starred but unread', ['Otus, Scops'], null, { saved: now - 2 * d, stars: 3 });
    S.mergeUsage({ v: 1, cols: cols, rows: rows });
  });
  await open();
  const text = async () => (await page.textContent(vis + '.suggestions')).replace(/\s+/g, ' ');
  const sec = (title) => page.evaluate((t) => {
    const hs = [...document.querySelectorAll('.view:not(.is-hidden) .suggestions .form-section')], hd = hs.find((x) => x.textContent === t);
    if (!hd) return null;
    let n = hd.nextElementSibling; while (n && !n.classList.contains('tool-group')) n = n.nextElementSibling;
    return n ? [...n.querySelectorAll('.tool')].map((x) => x.querySelector('.tool-label').textContent + ' :: ' + x.querySelector('.tool-hint').textContent) : [];
  }, title);
  ok(/32 papers noted/.test(await text()) && /16 kept, 16 put away, 13 with the PDF read/.test(await text()), 'the summary: ' + (await text()).slice(0, 90));
  let s = await sec('Bring little');
  ok(s && s.some((x) => /^Nature :: Kept 1 of 10\./.test(x)) && s.some((x) => /^Sleep :: Kept 1 of 10\./.test(x)), 'what brings little: the journal and its keyword, with the counts: ' + JSON.stringify(s));
  ok(s && !s.some((x) => /Tyto|Old Journal/.test(x)), 'and only those');
  s = await sec('Quiet for three months');
  ok(s && s.length === 1 && /^Old Journal :: Last kept /.test(s[0]) && /\(3 papers\)/.test(s[0]), 'quiet: ' + JSON.stringify(s));
  s = await sec('Keywords to add');
  ok(s && s.some((x) => /^Glymphatic clearance :: In 8 papers you kept, 0 you put away\. Tap to add\./.test(x)), 'keywords to add: ' + JSON.stringify(s));
  ok(s && !s.some((x) => /^Sleep ::|^Glymphatic ::|^Clearance ::/.test(x)), 'not a keyword you have, nor the single words of a pair');
  s = await sec('Often in papers you put away');
  ok(s && s.some((x) => /Zebrafish/.test(x) && /9 put away, 0 kept/.test(x)), 'words of the papers put away: ' + JSON.stringify(s));
  s = await sec('Authors to read');
  ok(s && s.length === 1 && /^Bubo Strix :: In 7 papers you kept/.test(s[0]), 'authors to read (not one you read already): ' + JSON.stringify(s));
  s = await sec('Kept, not read yet');
  ok(s && s.length === 1 && /^Starred but unread :: \u2605\u2605\u2605 PDF not read yet\./.test(s[0]), 'kept, not read: ' + JSON.stringify(s));
  s = await sec('Working well');
  ok(s && s.some((x) => /^Tyto Alba :: Kept 7 of 8\./.test(x)), 'working well: ' + JSON.stringify(s));
  await page.screenshot({ path: '/tmp/suggestions.png', fullPage: false });

  // a keyword to add: asked first; Not now leaves everything as it was
  const tags = () => page.evaluate(() => TESS.store.tagCounts().map((t) => t.tag).join('|'));
  const row = (t) => page.locator(vis + '.suggestions .tool', { hasText: t }).first();
  await row('Glymphatic clearance').click(); await wait(300);
  ok(/Add \u201cGlymphatic clearance\u201d to your keywords\?/.test(await page.textContent('.overlay-dialog')) && !/Glymphatic/.test(await tags()), 'a keyword tapped: asked first, nothing added yet');
  await page.locator('.overlay-dialog button', { hasText: 'Not now' }).click(); await wait(300);
  ok(!/Glymphatic/.test(await tags()), 'Not now: nothing added');
  await row('Glymphatic clearance').click(); await wait(300);
  await page.locator('.overlay-dialog button', { hasText: /^Add$/ }).click(); await wait(400);
  ok(/Glymphatic clearance/.test(await tags()), 'Add: among your keywords');
  ok(!((await sec('Keywords to add')) || []).some((x) => /^Glymphatic clearance ::/.test(x)), 'and no longer suggested');
  // what brings little: its own menu, and Stop reading asks again
  const reads = () => page.evaluate(() => TESS.store.follows().map((f) => f.label).join('|'));
  await row('Nature').click(); await wait(400);
  ok(/Stop reading/.test(await page.textContent('.sheet')) && /Change keywords/.test(await page.textContent('.sheet')) && /Nature/.test(await reads()), 'a journal tapped: its menu (keywords, stop reading); still read');
  await page.locator('.sheet .action', { hasText: 'Stop reading' }).click(); await wait(400);
  ok(/Stop reading\?/.test(await page.textContent('.overlay-dialog')) && /Nature/.test(await reads()), 'Stop reading asks first');
  await page.locator('.overlay-dialog button', { hasText: 'Stop reading' }).click(); await wait(1300);
  ok(!/Nature/.test(await reads()), 'confirmed: no longer read');
  ok(!(await sec('Bring little')), 'and the list follows (its keyword went with it)');
  // the order of the libraries is not touched by any of this
  await page.evaluate(() => TESS.views.back()); await wait(300);
  // a paper kept but not read: tapped, it opens
  await open();
  await row('Starred but unread').click(); await wait(500);
  ok(/Starred but unread/.test(await page.textContent(vis + '.detail')), 'a paper kept but not read: tapped, its page');
  await page.evaluate(() => TESS.views.back()); await wait(300); await page.evaluate(() => TESS.views.back()); await wait(300);
  // the Simple version: no Suggestions in the menu (the notes go on being kept)
  await page.evaluate(() => TESS.views.setMode('simple')); await wait(600);
  await page.click('.tab[data-root=folders]'); await wait(500);
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  ok(await page.locator('.sheet .action', { hasText: 'Suggestions' }).count() === 0 && await page.locator('.sheet .action', { hasText: 'Export and settings' }).count() === 1, 'Simple: no Suggestions in the menu');
  await page.keyboard.press('Escape'); await wait(200);
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

(async () => {
  await noting();
  await suggesting();
  console.log('suggestions: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
