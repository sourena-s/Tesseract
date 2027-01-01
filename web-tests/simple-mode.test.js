/*
 * Simple or Advanced: asked on the very first start (one of the two must be tapped; the tour's offer waits), kept on
 * the device, switched in the three-stripe menu (with Undo). The Simple version: papers searched online and added to
 * the Personal library (one by one: no chips, timeline, boxes or keywords), papers from your network in the Public
 * library, following, messages and sharing in My network; no search logic, AI, reading network or other people's
 * libraries. Nothing is deleted by switching: Advanced shows it all again. An install from before stays Advanced.
 * Run: node web-tests/simple-mode.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }

function work(i, title) {
  return { id: 'https://openalex.org/W' + i, doi: 'https://doi.org/10.5555/found.' + i, display_name: title || 'Tau paper number ' + i, type: 'article', publication_year: 2023,
    authorships: [{ author: { display_name: 'Bubo Strix' }, author_position: 'first' }], primary_location: { source: { display_name: 'Neuron' } } };
}
const http = {
  'api.openalex.org/works': { status: 200, body: JSON.stringify({ meta: { count: 3 }, results: [work(1), work(2), work(3)] }) },
  'api.openalex.org/authors': { status: 200, body: JSON.stringify({ results: [{ id: 'https://openalex.org/A1', display_name: 'Tau Strix', works_count: 12, last_known_institutions: [{ display_name: 'Leiden University' }], topics: [] }] }) },
  'api.openalex.org/sources': { status: 200, body: JSON.stringify({ results: [{ id: 'https://openalex.org/S1', display_name: 'Tau Journal', works_count: 100 }] }) }
};
const ME = `window.__netFn = { status: function (b, net) { window.__net = net; return [200, { email: net.session.email, member: net.members[net.session.user], terms: { version: '2026-12-09', accepted: true } }]; } };`;
const vis = '.view:not(.is-hidden) ';
const shown = (page, sel) => page.$$eval(sel, (n) => n.filter((x) => x.getBoundingClientRect().width > 0 && x.getBoundingClientRect().height > 0).length);
const tabs = (page) => page.$$eval('.tab .tab-label', (l) => l.map((x) => x.textContent).join('|'));
const menu = async (page, root) => {
  await page.click('.view-' + root + ' .ribbon-menu'); await page.waitForTimeout(400);
  return page.$$eval('.sheet .action-label', (l) => l.map((x) => x.textContent).join('|'));
};

// ---- the very first start: the question, then the Simple version's screens, then switching in the menu
async function firstStart() {
  const app = await openApp({ stayHome: true, firstRun: true, tour: true, http });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.waitForSelector('.mode-ask', { timeout: 10000 });
  const asked = await page.textContent('.mode-ask');
  ok(/Simple or Advanced\?/.test(asked) && await page.$$eval('.mode-ask .mode-choice', (n) => n.map((b) => b.getAttribute('data-mode')).join('|')) === 'simple|advanced', 'the first start asks: Simple or Advanced');
  ok(/switch at any time in the menu/.test(asked) && await shown(page, '.mode-ask .dialog-buttons .btn') === 0, 'it says where to switch, and has no Cancel');
  ok(await page.evaluate(() => TESS.views.mode()) === 'advanced' && await tabs(page) === 'Personal library|Public library|Search logic|My network', 'Advanced behind it until one is tapped');
  await page.keyboard.press('Escape'); await wait(300);
  const backed = await page.evaluate(() => window.__tessBack()); await wait(300);
  await page.mouse.click(10, 10); await wait(300);
  ok(await page.$('.mode-ask'), 'Esc, Back and a tap beside it leave it open: one of the two is tapped');
  ok(backed === false, 'the phone\u2019s Back leaves the app there (asked again at the next start)');
  await wait(5200);
  ok(await page.$$eval('.overlay-dialog', (n) => n.length) === 1, 'the tour\u2019s offer waits for the answer');
  await page.click('.mode-choice[data-mode=simple]'); await wait(700);
  ok(!(await page.$('.mode-ask')) && await page.evaluate(() => TESS.views.mode() === 'simple' && document.body.classList.contains('is-simple') && TESS.store.getMeta('app_mode', '') === 'simple'), 'Simple chosen: kept on the device');
  ok(await tabs(page) === 'Personal library|Public library|Search|My network', 'the third tab is Search: ' + await tabs(page));
  await page.waitForSelector('.overlay-dialog', { timeout: 15000 });
  ok(/Welcome to Tesseract/.test(await page.textContent('.overlay-dialog')), 'then the tour is offered');
  await page.click('.overlay-dialog .btn-quiet'); await wait(400);
  ok(/find them in Search\./.test(await page.textContent('.view-folders .empty')) && !/keywords/i.test(await page.textContent('.view-folders .empty-text')), 'an empty library: add or search, no word of keywords');

  // ---- the Personal library: the papers one by one, no chips, timeline, boxes or keywords
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    S.importRefs([M.normalizeRef({ type: 'article', title: 'Owl sight in low light', doi: '10.7777/owl', journal: 'Brain', year: 2024, authors: ['Alba, Tyto', 'Strix, Bubo'], tags: ['Owls', 'Vision'], abstract: 'Owls see well.', url: 'https://academic.oup.com/brain/1' }),
      M.normalizeRef({ type: 'article', title: 'Night flight of barn owls', doi: '10.7777/owl2', journal: 'Nature', year: 2023, authors: ['Noctua, Athene'], tags: ['Flight'] })]);
    S.setConcepts([{ name: 'Birds', words: ['Owls', 'Flight'] }]);
    S.setMeta('private_flat', '');   // (boxes were the view in Advanced)
  });
  await page.click('.tab[data-root=feed]'); await wait(500);
  ok(/Read authors and journals in Search/.test(await page.textContent('.view-feed .empty-text')) && !/Search logic/.test(await page.textContent('.view-feed .empty-text')), 'an empty Public library: papers come from your network');
  ok(await shown(page, '.view-feed .labels-top, .view-feed .drawer-btn, .view-feed .filter-tokens, .view-feed .feed-boxes, .view-feed .feed-net-btn') === 0, 'the Public library: no filters, no view buttons');
  await page.click('.tab[data-root=folders]'); await wait(900);
  ok(await shown(page, '.view-folders .labels-top, .view-folders .drawer-btn, .view-folders .filter-tokens, .view-folders .feed-boxes') === 0, 'the Personal library: no chips, no timeline, no boxes button');
  ok(await shown(page, '.view-folders .pcard') === 2 && await shown(page, '.view-folders .shelf-box') === 0, 'its papers one by one');
  const first = page.locator('.view-folders .pcard', { hasText: 'Owl sight' }).first();
  ok(await first.evaluate((c) => [...c.querySelectorAll('.pcard-tags > .ltag')].every((k) => getComputedStyle(k).display === 'none')), 'a paper\u2019s keywords are not shown');
  ok(await first.locator(':scope > .pcard-dots').isVisible() && !(await first.locator('.pcard-link').isVisible()), 'its tools behind the corner\u2019s dots');
  await first.locator(':scope > .pcard-dots').click(); await wait(150);
  ok(await first.locator('.pcard-toolwin .pcard-link').isVisible() && await first.locator('.pcard-toolwin .pcard-edit').isVisible(), 'tapped: its link and its pen');
  await page.mouse.click(200, 40); await wait(200);
  await first.click(); await wait(700);
  ok(/Owls see well/.test(await first.textContent()) && await first.locator(':scope > .pcard-dots').isVisible(), 'tapped: its abstract, the three dots kept');
  await first.locator(':scope > .pcard-dots').click(); await wait(300);
  ok(await first.locator('.pcard-toolwin .pcard-pdf').isVisible(), 'the dots tapped: Find PDF in its tools');
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(300);
  await first.locator('.pcard-title').click(); await wait(500);
  // the pen: the record, without AI, Concepts or keywords; what the paper has is kept
  await page.evaluate(() => { window.__asked = []; window.Android.__ai = (u, b) => { window.__asked.push(b); return { status: 200, body: '{}' }; }; window.Android.secretSet('gemini_key', 'K'); });
  await first.locator(':scope > .pcard-dots').click(); await wait(150);
  await first.locator('.pcard-edit').click(); await wait(800);
  const labels = await page.$$eval(vis + '.field-label', (l) => l.map((x) => x.textContent).join('|'));
  ok(/^Title\|Kind\|Authors/.test(labels) && !/Concepts|Keywords/.test(labels), 'the form: no Concepts, no keywords: ' + labels.slice(0, 40));
  ok(!(await page.$(vis + '.edit-ai')) && await page.evaluate(() => window.__asked.length) === 0, 'and no AI is asked');
  await page.fill(vis + '.form textarea', 'Owl sight in dim light'); await page.click(vis + '.footer-bar .btn'); await wait(600);
  ok(await page.evaluate(() => { const r = TESS.store.all({}).find((x) => x.doi === '10.7777/owl'); return r.title === 'Owl sight in dim light' && r.tags.join(',') === 'Owls,Vision'; }), 'saved: the title changed, its keywords kept');

  // ---- the menu
  const m = await menu(page, 'folders');
  ok(m === 'Add papers|Choose several papers|Export and settings|Advanced version|Tour|Terms and privacy', 'the menu: ' + m);
  await page.keyboard.press('Escape'); await wait(300);

  // ---- Search: papers, authors and journals online, with Read; two subtabs (Authors, Journals); no Follow this search
  await page.click('.tab[data-root=library]'); await wait(600);
  ok(await page.$$eval('.view-library .search-tabs button', (b) => b.map((x) => x.textContent).join('|')) === 'Simple|Keywords|Tree|Authors|Journals' && await page.isVisible('.view-library .search-hint'), 'Search: the search, with Simple and the Advanced subtabs');
  ok(/Tap a paper to add it to your Personal library/.test(await page.textContent('.view-library .search-hint-text')), 'it says what a tap does');
  await page.fill('.view-library .search-input', 'tau'); await page.waitForSelector('.view-library .online-list .row', { timeout: 8000 }); await wait(600);
  const found = await page.textContent('.view-library .search-online');
  ok(/Published authors/.test(found) && /Read one to get all their new papers/.test(found), 'authors found, to read or open');
  ok(/Journals/.test(found), 'journals found');
  ok(await shown(page, '.view-library .read-btn') === 2 && await shown(page, '.view-library .follow-btn') === 0, 'Read for each, no Follow this search');
  await page.locator('.view-library .online-list .row').first().click(); await wait(400);
  ok(/Add and download the PDF/.test(await page.textContent('.sheet')) && /Add without PDF/.test(await page.textContent('.sheet')), 'a paper tapped: add it');
  await page.locator('.sheet .action', { hasText: 'Add without PDF' }).click(); await wait(800);
  ok(await page.evaluate(() => TESS.store.all({}).length) === 3, 'added to the Personal library');
  ok(await page.isVisible(vis + '.d-title') && !(await page.$(vis + '.d-tools')) && !(await page.$(vis + '.d-tags')), 'its page: no AI summary, citations or keywords');
  ok(await page.isVisible(vis + '.pdf-box') && await page.isVisible(vis + '.d-note'), 'its PDF and your note are');
  await page.evaluate(() => TESS.views.back()); await wait(400);

  // ---- switched in the menu, with Undo; nothing deleted
  await page.click('.tab[data-root=folders]'); await wait(500);
  await menu(page, 'folders');
  await page.locator('.sheet .action', { hasText: 'Advanced version' }).click(); await wait(1000);
  ok(await page.evaluate(() => TESS.views.mode() === 'advanced' && !document.body.classList.contains('is-simple') && TESS.store.getMeta('app_mode', '') === 'advanced'), 'the menu: Advanced');
  ok(await tabs(page) === 'Personal library|Public library|Search logic|My network', 'the tab is Search logic again');
  ok(/Advanced version/.test(await page.textContent('#toasts')) && await page.$('#toasts .toast-action'), 'said, with Undo');
  ok(await shown(page, '.view-folders .drawer-btn') === 1 && await shown(page, '.view-folders .feed-boxes') === 1, 'the chips, the timeline and the boxes button are back');
  ok(await shown(page, '.view-folders .shelf-box') > 0, 'and the boxes, as they were set');
  ok(await page.evaluate(() => TESS.store.concepts().length === 1 && TESS.store.tagCounts().length === 4), 'the keywords and the Concept (with its own keyword) were kept');
  const adv = await menu(page, 'folders');
  ok(/^Add papers\|Choose several papers\|Libraries\|AI services\|Export and settings\|.*Simple version\|Tour\|Terms and privacy$/.test(adv), 'its menu: ' + adv);
  await page.keyboard.press('Escape'); await wait(300);
  await page.click('.tab[data-root=library]'); await wait(700);
  ok(await shown(page, '.view-library .search-tabs button') === 5, 'Search logic: its four subtabs and Simple');
  await page.click('.tab[data-root=folders]'); await wait(500);
  await menu(page, 'folders');
  await page.locator('.sheet .action', { hasText: 'Simple version' }).click(); await wait(900);
  ok(/Simple version\. Nothing was deleted\./.test(await page.textContent('#toasts')), 'to Simple: said that nothing was deleted');
  ok(await page.evaluate(() => TESS.views.mode()) === 'simple' && await shown(page, '.view-folders .shelf-box') === 0 && await shown(page, '.view-folders .pcard') === 3, 'Simple again: one by one');
  await page.click('#toasts .toast-action'); await wait(900);
  ok(await page.evaluate(() => TESS.views.mode()) === 'advanced' && await tabs(page) === 'Personal library|Public library|Search logic|My network', 'Undo: Advanced');
  // switched on another tab: you stay on it
  await page.click('.tab[data-root=library]'); await wait(700);
  ok(await page.$eval('.view-library .search-tabs .is-on', (b) => b.textContent) === 'Keywords' && await page.isVisible('.view-library .reading-body'), 'Search logic opens on Keywords');
  await menu(page, 'library');
  await page.locator('.sheet .action', { hasText: 'Simple version' }).click(); await wait(900);
  ok(await page.isVisible('.view-library') && await shown(page, '.view-library .search-tabs button') === 5 && !(await page.isVisible('.view-library .reading-body')),
    'switched on the Search tab: still there, the search');
  await page.waitForSelector('.view-library .online-list .row', { timeout: 8000 });
  ok(await page.inputValue('.view-library .search-input') === 'tau' && await shown(page, '.view-library .follow-btn') === 0, 'what was searched for is found again, the Simple way');
  ok(await page.$eval('.tab.is-on .tab-label', (l) => l.textContent) === 'Search', 'its tab is on');
  await menu(page, 'library');
  await page.locator('.sheet .action', { hasText: 'Advanced version' }).click(); await wait(900);
  ok(await page.isVisible('.view-library') && await shown(page, '.view-library .search-tabs button') === 5, 'and back: the subtabs again');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

// ---- Advanced chosen on the first start; an install used before is not asked
async function advancedAndOld() {
  const app = await openApp({ stayHome: true, firstRun: true });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.waitForSelector('.mode-ask', { timeout: 10000 });
  await page.click('.mode-choice[data-mode=advanced]'); await wait(600);
  ok(!(await page.$('.mode-ask')) && await page.evaluate(() => TESS.views.mode() === 'advanced' && TESS.store.getMeta('app_mode', '') === 'advanced'), 'Advanced chosen: everything, as before');
  await page.evaluate(() => TESS.views.askMode()); await wait(400);
  ok(!(await page.$('.mode-ask')), 'asked once only');
  await app.browser.close();

  const old = await openApp({ stayHome: true });
  const p2 = old.page;
  await p2.evaluate(() => { TESS.store.insert({ type: 'article', title: 'A paper from before', doi: '10.1/b', year: 2020, tags: ['Old'] }); window.__noModeAsk = false; TESS.views.askMode(); });
  await p2.waitForTimeout(600);
  ok(!(await p2.$('.mode-ask')) && await p2.evaluate(() => TESS.views.mode() === 'advanced' && TESS.store.getMeta('app_mode', '') === 'advanced'), 'an install with papers: not asked, Advanced as it was');
  ok(!old.errors.length, 'no page errors: ' + old.errors.join(' | '));
  await old.browser.close();
}

// ---- the network in the Simple version: following, messages, sharing; nothing of the reading logic
async function network() {
  const now = new Date().toISOString();
  const app = await openApp({ stayHome: true, cloudScript: ME, cloud: { code: '123456', session: { email: 'a.muller@erasmusmc.nl', user: 'u-ann' },
    members: { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [111], messages_on: true }, 'u-bob': { name: 'Bob Barnowl', route: 'author', pmids: [], messages_on: true } },
    follows: [['u-ann', 'u-bob', now, true]],
    shares: [{ id: 7, sharer: 'u-bob', doi: '10.9999/shared.1', title: 'A paper Bob shared about owls at night', journal: 'Nature', year: 2026, published: '2026-11-20', note: 'Worth a read', at: now }] } });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => {
    const S = TESS.store;
    S.insert({ type: 'article', title: 'Mine', doi: '10.1/mine', year: 2024, tags: ['Owls'] });
    S.addFollow({ kind: 'author', label: 'Tyto Alba', oa: 'filter=author.id:A2', keywords: [] });
    TESS.views.setMode('simple');
  });
  await page.click('.tab[data-root=network]'); await wait(1800);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  ok(await page.$$eval('.view-network .net-tabs button', (b) => b.map((x) => x.textContent.replace(/\d+$/, '')).join('|')) === 'Profile|Shared|Messages|People|Graph', 'My network: Profile, Shared, Messages, People');
  // the Graph subtab (the reading network): frozen in the Simple version, with the note
  await page.click('.view-network .net-tabs [data-section=graph]'); await wait(700);
  ok(/Only available in advanced mode/.test(await page.textContent('.view-network .net-pane .frozen-note')) &&
    await page.$eval('.view-network .net-graph', (g) => g.classList.contains('is-frozen-pane') && getComputedStyle(g).pointerEvents === 'none'), 'Graph: frozen, Only available in advanced mode');
  await page.click('.view-network .net-tabs [data-section=profile]'); await wait(900);
  const prof = await page.textContent('.view-network .profile');
  ok(!/Reading logic/.test(prof) && /Personal library is private/.test(prof) && /Tesseract network is/.test(prof), 'your profile: the library and network switches, not the reading logic\u2019s');
  ok(!(await page.$('.view-network .profile-scan')), 'no Scan your network');
  // someone else: Follow and Message, no Read, no logic to save
  await page.evaluate(() => TESS.people.openMember({ id: 'u-bob', name: 'Bob Barnowl' })); await wait(1200);
  const acts = await page.$$eval(vis + '.profile-actions .btn', (l) => l.map((x) => x.textContent).join('|'));
  ok(acts === 'Following|Message', 'their profile: ' + acts);
  ok(!/Read:/.test(await page.textContent(vis + '.profile')) && !(await page.$(vis + '.profile-scan')) && !(await page.$(vis + '.profile-logic')), 'no Read, no scan, no reading logic');
  await page.locator(vis + '.profile-actions .btn', { hasText: 'Message' }).click(); await wait(900);
  await page.locator(vis + '.bar button[aria-label=More]').click(); await wait(400);
  ok(!/reading logic/i.test(await page.textContent('.sheet')) && /Delete this conversation/.test(await page.textContent('.sheet')), 'a conversation\u2019s menu: no Send my reading logic');
  await page.keyboard.press('Escape'); await wait(300);
  await page.evaluate(() => TESS.views.back()); await wait(300); await page.evaluate(() => TESS.views.back()); await wait(400);
  // My network's own search: people and shares, not what you read
  await page.fill('.view-network .search-input', 'tyto'); await wait(700);
  ok(!/Author you read/.test(await page.textContent('.view-network .local-results')) && /Nothing in your network or shares matches/.test(await page.textContent('.view-network .local-results')), 'its search: nothing of what you read');
  await page.fill('.view-network .search-input', ''); await wait(400);
  // what they shared comes to the Public library, said by whom
  await page.click('.tab[data-root=feed]'); await wait(2500);
  const pub = page.locator('.view-feed .pcard', { hasText: 'A paper Bob shared' }).first();
  ok(await pub.count() === 1 && /Bob Barnowl/.test(await pub.locator('.pcard-tags').textContent()), 'the Public library: the paper Bob shared, and who shared it');
  ok(await shown(page, '.view-feed .labels-top, .view-feed .drawer-btn, .view-feed .filter-tokens') === 0, 'no filters over it');
  // the share box: your note, send, share, other apps; not who opens your whole library
  await page.click('.tab[data-root=folders]'); await wait(700);
  await page.evaluate(() => { const r = TESS.store.all({})[0]; TESS.views.back(); void r; });
  const mine = page.locator('.view-folders .pcard', { hasText: 'Mine' }).first();
  const b = await mine.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 14 }; });
  await page.mouse.move(b.x, b.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + 16 * i, b.y);
  await page.mouse.up(); await wait(600);
  await mine.locator('.pcard-share-chip').click(); await wait(600);
  const sheet = await page.textContent('.sheet');
  ok(/Send privately/.test(sheet) && /Share publicly/.test(sheet) && /Other apps/.test(sheet) && !/Your whole Personal library/.test(sheet), 'the share box: send, share, other apps');
  await page.keyboard.press('Escape'); await wait(300);
  // a reading logic shared before (in Advanced): its switch still shows in Simple, to switch it off
  await page.evaluate(() => { const m = window.__net.members['u-ann']; m.logic_open = true; m.logic_share = 'everyone'; });
  await page.click('.tab[data-root=network]'); await wait(1500);
  ok(/Reading logic is open to everyone/.test(await page.textContent('.view-network .profile')), 'a reading logic still shared: its switch shows, to switch it off');
  await page.click('.view-network .logic-toggle:not(.library-toggle)'); await wait(900);
  ok(await page.evaluate(() => window.__net.members['u-ann'].logic_open) === false && !/Reading logic/.test(await page.textContent('.view-network .profile')), 'switched off: gone from the Simple profile');
  // switched while My network shows: its profile is drawn again at once
  await menu(page, 'network');
  await page.locator('.sheet .action', { hasText: 'Advanced version' }).click(); await wait(1500);
  ok(await page.isVisible('.view-network') && /Reading logic is private/.test(await page.textContent('.view-network .profile')) && await page.$('.view-network .profile-scan'), 'Advanced, on My network: the reading logic\u2019s switch and the scan are on the profile');
  ok(await page.evaluate(() => TESS.store.follows().length) === 1, 'what you read was kept all along');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

// ---- the Simple version's tour: only what it has
async function tour() {
  const app = await openApp({ stayHome: true });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms || 400);
  await page.evaluate(() => TESS.views.setMode('simple'));
  await menu(page, 'folders');
  await page.locator('.sheet .action', { hasText: 'Tour' }).click();
  await page.waitForSelector('.tour-card', { timeout: 15000 }); await wait(900);
  const steps = [], texts = [];
  let targets = 0;
  for (let i = 0; i < 30; i++) {
    steps.push(await page.getAttribute('.tour-card', 'aria-label'));
    texts.push(await page.textContent('.tour-body'));
    if (await page.$eval('.tour-ring', (r) => !r.hidden && r.getBoundingClientRect().width > 0)) targets++;
    const last = /Done/.test(await page.textContent('.tour-next'));
    await page.click('.tour-next'); await wait(800);
    if (last) break;
  }
  ok(steps.join('|') === 'Personal library|Search|A paper box|Menu|Public library|A new paper|Search|My network|Account|Help', 'its steps: ' + steps.join('|'));
  ok(targets === steps.length, 'each points at something that is there');
  ok(!/Concept|search logic|AI services|reading network|Libraries/i.test(texts.slice(0, -1).join(' ')), 'no word of what Simple does not have');
  ok(/Advanced version/.test(texts[3]) && /Advanced version/.test(texts[texts.length - 1]), 'the menu\u2019s step and the last one say where Advanced is');
  ok(!(await page.$('.tour-card')) && await page.evaluate(() => TESS.views.mode()) === 'simple', 'ended: still Simple');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
}

(async () => {
  await firstStart();
  await advancedAndOld();
  await network();
  await tour();
  console.log('simple-mode: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
