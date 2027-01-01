/*
 * Activity notes. What you do with papers is noted on the device (opened, PDF, link, saved with stars, swiped out of
 * scope, edited) and only kept: in this device's backup file and, apart from the library copy, on your account (once a
 * day, small, encrypted by the server). Nothing in the app shows or uses them: no menu, hint or order. They can be
 * switched off, and cleared (on the account too). The screen that could suggest from them is put away (reached here
 * through TESS.views.openSuggestions only): from 200 papers on, and a tap and a confirmation before anything changes.
 * Run: node web-tests/suggestions.test.js   (Playwright)
 */
'use strict';
const { openApp, MEMBER } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));

const NET = "window.__netFn = Object.assign(window.__netFn || {}, { status: function (b, net) { window.__net = net; return [200, { email: net.session.email, member: net.members[net.session.user], terms: { version: '2026-12-14', accepted: true } }]; } });";
const unpacked = (page, what) => page.evaluate(async (w) => {
  const b = w === 'notes' ? window.__net.notes : window.__net.backup;
  if (!b) return null;
  if (b.encoding !== 'gzip+base64') return b.data;
  const bin = atob(b.data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}, what);
async function until(page, fn, arg, ms) {
  for (let t = 0; t < (ms || 20000); t += 500) { if (await page.evaluate(fn, arg)) return true; await wait(500); }
  return false;
}

async function noting() {
  const app = await openApp({ stayHome: true, cloudScript: NET, cloud: JSON.parse(JSON.stringify(MEMBER.cloud)) });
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
  // a new paper, and an AI service offers keywords for it: all of them are noted, with which were added and which turned down
  await page.evaluate(() => { const T = TESS.tagger;
    T.configured = () => true; T.settings = () => ({ auto: true });
    T.suggest = (ref, cb) => setTimeout(() => cb(null, ['Owls', 'Night vision', 'Retina', 'Zebrafish'], ['Owls']), 50); });
  await page.click('.tab[data-root=feed]'); await wait(900);
  await swipe('Third paper', 160);
  await page.locator('.toast-action', { hasText: 'Review' }).click({ timeout: 8000 }); await wait(700);
  u = await use('10.1234/w3');
  ok(u && u.offered.join('|') === 'Owls|Night vision|Retina|Zebrafish' && !u.added.length && !u.declined.length, 'keywords offered for a new paper: all noted: ' + JSON.stringify(u && u.offered));
  await page.locator('.sheet .sugg-chip', { hasText: 'Zebrafish' }).click(); await wait(100);
  if (await page.locator('.sheet .sugg-chip.is-on', { hasText: 'Zebrafish' }).count()) { await page.locator('.sheet .sugg-chip', { hasText: 'Zebrafish' }).click(); await wait(100); }
  const onNow = await page.$$eval('.sheet .sugg-chip.is-on', (c) => c.map((x) => x.textContent));
  await page.locator('.sheet button', { hasText: /^Add \d+ keywords?$/ }).click(); await wait(500);
  u = await use('10.1234/w3');
  ok(u && u.added.join('|') === onNow.join('|') && u.declined.join('|') === 'Zebrafish' && u.offered.length === 4, 'added and turned down: ' + JSON.stringify(u && [u.added, u.declined]));
  // chosen again later: the latest choice counts
  await page.evaluate(() => TESS.store.track('keywords', { doi: '10.1234/w3', title: 'Third paper on owls' }, { via: { a: ['Zebrafish'], x: ['Retina'] } }));
  u = await use('10.1234/w3');
  ok(u && u.added.indexOf('Zebrafish') >= 0 && u.declined.join('|') === 'Retina' && u.added.indexOf('Retina') < 0, 'the latest choice counts: ' + JSON.stringify(u && [u.added, u.declined]));
  await page.evaluate(() => { TESS.tagger.settings = () => ({ auto: false }); });
  while (await page.$('.overlay-dialog, .sheet')) { await page.keyboard.press('Escape'); await wait(250); }
  await page.evaluate(() => { while (document.querySelector('.view:not(.is-hidden) .detail')) TESS.views.back(); }); await wait(300);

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

  // kept in this device's backup file (last in its text), and brought back from it
  const back = await page.evaluate(() => { const S = TESS.store, t = S.fullBackup(), d = JSON.parse(t); window.__back = t;
    const bare = S.backupWithoutNotes(t), b = JSON.parse(bare);
    return { cols: d.usage && d.usage.cols, n: d.usage ? d.usage.rows.length : 0, last: Object.keys(d).pop(), bare: b.usage === undefined && b.refs.length === d.refs.length && JSON.stringify(b.meta) === JSON.stringify(d.meta) }; });
  ok(back.n === 3 && back.cols[0] === 'key' && back.last === 'usage', 'the backup file carries the notes, last: ' + back.n);
  ok(back.bare, 'and the same text without them is the library alone');

  const again = await page.evaluate(() => { const S = TESS.store; S.clearUsage(); const none = S.usageRows().length; S.restoreFull(window.__back, []); return [none, S.usageRows().length, S.usageRows().find((r) => r.key === 'doi:10.1234/w1').stars]; });
  ok(again[0] === 0 && again[1] === 3 && again[2] === 3, 'cleared, then back from the backup: ' + again);
  const merged = await page.evaluate(() => { const S = TESS.store;
    // another device's copy: more opens of one paper, an older mark for another
    const d = JSON.parse(window.__back), at = d.usage.cols.indexOf('opens'), k = d.usage.cols.indexOf('key');
    d.usage.rows.forEach((r) => { if (r[k] === 'doi:10.1234/w3') r[at] = 5; });
    S.mergeUsage(d.usage);
    return S.usageRows().find((r) => r.key === 'doi:10.1234/w3').opens; });
  ok(merged === 5, 'another device\u2019s copy: the larger count is kept');

  // on the account: the library copy has no notes; the notes go apart, by themselves, once a day
  await page.evaluate(() => TESS.views.keepNow(true));
  ok(await until(page, () => !!(window.__net && window.__net.notes && window.__net.backup)), 'the library copy and the notes are on the account');
  const lib = JSON.parse(await unpacked(page, 'backup')), nts = JSON.parse(await unpacked(page, 'notes'));
  ok(lib.usage === undefined && lib.refs.length === 2, 'the library copy carries no notes');
  ok(nts.rows.length === 3 && nts.cols[0] === 'key' && (await page.evaluate(() => window.__net.notes.papers)) === 3, 'the notes are kept apart: ' + nts.rows.length);
  const calls = () => page.evaluate(() => window.__net.noteCalls || 0);
  const first = await calls();
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(4500);
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(4500);
  ok(await calls() === first && (await use('10.1234/w1')).opens === 2, 'another open the same day: noted here, not sent again');
  await page.evaluate(() => TESS.store.setMeta('usage_sync_at', String(Date.now() - 25 * 3600000)));
  ok(await until(page, (n) => (window.__net.noteCalls || 0) > n, first, 15000), 'a day later: sent again');
  ok(JSON.parse(await unpacked(page, 'notes')).rows.some((r) => r[0] === 'doi:10.1234/w1' && r[5] === 2), 'with what was noted since');

  // the account's settings (the menu, Account): the activity notes switched off; cleared after a question
  const account = async () => { await page.click('.view-folders .ribbon-menu'); await wait(300); await page.locator('.sheet .action', { hasText: /^Account/ }).click(); await wait(1000); };
  const closeAll = async () => { while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(250); } await page.click('.tab[data-root=folders]'); await wait(500); };
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  ok(/activity notes/.test(await page.locator('.sheet .action', { hasText: /^Account/ }).textContent()), 'the menu\u2019s Account names them');
  await page.locator('.sheet .action', { hasText: /^Export and settings/ }).click(); await wait(500);
  ok(await page.locator('.tool', { hasText: 'Activity notes' }).count() === 0, 'signed in: not under Export and settings');
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await account();
  const sw = page.locator('.overlay-dialog .notes-switch');
  ok(await sw.getAttribute('aria-checked') === 'true' && /Activity notes/.test(await sw.textContent()), 'Account: the activity notes switch, on');
  ok(/Your data will only be used to suggest new keywords and search logic tailored to your scientific interests\./.test(await page.textContent('.overlay-dialog .security-notes')), 'and what the data is for');
  await sw.click(); await wait(400);
  ok(await page.locator('.overlay-dialog .notes-switch').getAttribute('aria-checked') === 'false' && !(await page.evaluate(() => TESS.store.usageOn())), 'switched off');
  ok(JSON.parse(await page.evaluate(() => TESS.store.fullBackup())).meta.usage_off === '1', 'off goes with the account\u2019s copy to the other devices');
  await closeAll();
  await card('First paper', '.view-folders').locator('.pcard-title').click(); await wait(500);
  ok((await use('10.1234/w1')).opens === 2, 'off: an open is not counted');
  await account();
  await page.click('.overlay-dialog .notes-clear'); await wait(400);
  const ask = page.locator('.overlay-dialog').last();
  ok(/Clear activity notes\?/.test(await ask.textContent()) && /here and on your account/.test(await ask.textContent()) &&
    (await page.evaluate(() => TESS.store.usageRows().length)) === 3, 'Clear asks first');
  await ask.locator('button', { hasText: /^Clear$/ }).click(); await wait(400);
  ok((await page.evaluate(() => TESS.store.usageRows().length)) === 0, 'confirmed: cleared here');
  ok(await page.locator('.overlay-dialog .notes-clear').count() === 0, 'nothing left to clear');
  ok(await until(page, () => window.__net.notes === null, null, 15000), 'and on the account');
  ok(JSON.parse(await page.evaluate(() => TESS.store.fullBackup())).usage === undefined, 'and out of the backup file');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

// another device of the same member: the account's notes are joined with its own, and both are sent
async function secondDevice() {
  const cols = ['key', 'title', 'journal', 'authors', 'via', 'opens', 'pdfs', 'links', 'edits', 'saved', 'stars', 'low', 'removed', 'first', 'last'];
  const cloud = JSON.parse(JSON.stringify(MEMBER.cloud));
  cloud.notes = { data: JSON.stringify({ v: 1, cols: cols, rows: [['doi:10.5/far', 'Noted on the other phone', 'J', 'Alba, T', '', 4, 1, 0, 0, 1765000000000, 2, 0, 0, 1765000000000, 1765000000000]] }), encoding: 'json', papers: 1 };
  const app = await openApp({ stayHome: true, cloudScript: NET, cloud: cloud });
  const page = app.page;
  await page.evaluate(() => { const S = TESS.store;
    S.insert({ type: 'article', title: 'Read here', doi: '10.5/here', journal: 'Brain', year: 2025, authors: ['Otus, Scops'], tags: [] });
    S.track('open', S.all({})[0]); });
  await page.click('.tab[data-root=network]'); await wait(1200);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  await page.evaluate(() => TESS.views.keepNow(true));
  ok(await until(page, () => (window.__net && window.__net.noteCalls || 0) > 0), 'a second device: its notes go to the account');
  const here = await page.evaluate(() => TESS.store.usageRows().map((r) => r.key + ':' + r.opens).sort().join(' '));
  ok(here === 'doi:10.5/far:4 doi:10.5/here:1', 'after the account\u2019s were joined with its own: ' + here);
  ok(JSON.parse(await unpacked(page, 'notes')).rows.length === 2, 'both are on the account');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

async function suggesting() {
  const app = await openApp({ stayHome: true });
  const page = app.page;
  // put away: no menu leads to it, in either version (the tests open it by its function)
  const open = async () => { await page.evaluate(() => TESS.views.openSuggestions()); await wait(500); };
  const vis = '.view:not(.is-hidden) ';
  await page.click('.tab[data-root=folders]'); await wait(600);
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  ok(await page.locator('.sheet .action', { hasText: 'Suggestions' }).count() === 0 && await page.locator('.sheet .action', { hasText: 'Export and settings' }).count() === 1, 'no Suggestions in the menu');
  await page.keyboard.press('Escape'); await wait(300);
  // without an account: the switch is under Export and settings
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  await page.locator('.sheet .action', { hasText: /^Export and settings/ }).click(); await wait(500);
  ok(/Your data will only be used to suggest new keywords and search logic tailored to your scientific interests\./.test(await page.locator('.tool', { hasText: 'Activity notes are on' }).textContent()), 'no account: the switch says what the data is for');
  await page.locator('.tool', { hasText: 'Activity notes are on' }).click(); await wait(300);
  ok(await page.locator('.tool', { hasText: 'Activity notes are off' }).count() === 1 && !(await page.evaluate(() => TESS.store.usageOn())), 'no account: switched off under Export and settings');
  await page.locator('.tool', { hasText: 'Activity notes are off' }).click(); await wait(300);
  ok(await page.evaluate(() => TESS.store.usageOn()), 'and on again');
  await page.evaluate(() => TESS.views.back()); await wait(300);
  await open();
  ok(/Suggestions about your search logic come after about 200 papers kept or put away\. So far: 0\./.test(await page.textContent(vis + '.suggestions')), 'the threshold: 200 papers');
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
    for (let i = 0; i < 90; i++) add('f' + i, 'Filler paper ' + i, ['Nemo' + i + ', A'], null, { saved: now - 4 * d, opens: 1, pdfs: 1 });
    for (let i = 90; i < 180; i++) add('f' + i, 'Filler paper ' + i, ['Nemo' + i + ', A'], null, { low: now - 4 * d });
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
  ok(/202 papers noted/.test(await text()) && /101 kept, 101 put away, 98 with the PDF read/.test(await text()), 'the summary: ' + (await text()).slice(0, 90));
  // one paper short of the threshold: nothing about the logic yet
  ok(await page.evaluate(() => { const S = TESS.store, rows = S.usageRows(); return rows.length; }) === 202, 'two hundred and two noted');
  let s = await sec('Bring little');
  ok(s && s.some((x) => /^Nature :: Kept 1 of 10\./.test(x)) && s.some((x) => /^Sleep :: Kept 1 of 10\./.test(x)), 'what brings little: the journal and its keyword, with the counts: ' + JSON.stringify(s));
  ok(s && !s.some((x) => /Tyto|Old Journal/.test(x)), 'and only those');
  s = await sec('Quiet for three months');
  ok(s && s.length === 1 && /^Old Journal :: Last kept /.test(s[0]) && /\(3 papers\)/.test(s[0]), 'quiet: ' + JSON.stringify(s));
  s = await sec('Keywords to add');
  ok(s && s.some((x) => /^Glymphatic clearance :: In 8 papers you kept, 0 you put away\. Tap to add\./.test(x)), 'keywords to add: ' + JSON.stringify(s));
  ok(s && !s.some((x) => /Filler|Paper/.test(x)), 'not a word as common in what was put away');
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
  // nothing in the app speaks of any of it: no screen holds a word of the suggestions
  await page.click('.tab[data-root=feed]'); await wait(700);
  const seen = [];
  for (const t of ['feed', 'folders', 'library']) { await page.click('.tab[data-root=' + t + ']'); await wait(500); seen.push(await page.textContent('.view:not(.is-hidden)')); }
  ok(!/Keywords to add|Bring little|Kept, not read|papers noted/i.test(seen.join(' ')), 'no hint of them on the libraries or the search logic');
  // the Simple version: the same
  await page.evaluate(() => TESS.views.setMode('simple')); await wait(600);
  await page.click('.tab[data-root=folders]'); await wait(500);
  await page.click('.view-folders .ribbon-menu'); await wait(300);
  ok(await page.locator('.sheet .action', { hasText: 'Suggestions' }).count() === 0 && await page.locator('.sheet .action', { hasText: 'Export and settings' }).count() === 1, 'Simple: no Suggestions in the menu either');
  await page.keyboard.press('Escape'); await wait(200);
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

(async () => {
  await noting();
  await secondDevice();
  await suggesting();
  console.log('suggestions: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
