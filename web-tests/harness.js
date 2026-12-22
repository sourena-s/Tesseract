/* Shared Playwright set-up: opens the app's real index.html from disk (as the WebView does) with the mock bridge injected. */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const INDEX = 'file://' + path.join(ROOT, 'app', 'src', 'main', 'assets', 'www', 'index.html');

async function openApp(options) {
  options = options || {};
  const browser = options.browser || await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: options.width || 390, height: options.height || 844 },
    deviceScaleFactor: options.scale || 2, isMobile: true, hasTouch: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  // sql.js declares initSqlJs with `var`; init scripts run in their own scope, so publish it explicitly
  await page.addInitScript({ content: fs.readFileSync(path.join(ROOT, 'node_modules', 'sql.js', 'dist', 'sql-asm.js'), 'utf8') + '\n;window.initSqlJs = initSqlJs;' });
  await page.addInitScript({ path: path.join(__dirname, 'mock-bridge.js') });
  await page.addInitScript(opts => {
    window.__noTourOffer = !opts.tour;   // the first-start tour offer only where a test asks for it
    window.__noModeAsk = !opts.firstRun;   // Simple or Advanced, asked on the first start: only where a test asks for it
    window.__feedAnyTime = opts.feedAnyTime;   // the Public library starts at the last month; most tests' papers are older
    window.__noPreprintScan = !opts.preprints; window.__preprintPace = 60;   // the background search for preprints: only where a test asks for it
    window.TESS_ALL_MESSAGES = opts.allMessages;   // tests read the messages the app keeps hidden for now
    window.__tessBridgePromise = initSqlJs().then(SQL => { window.Android = createMockBridge(SQL, opts); });
  }, { night: options.night !== false, http: options.http || {}, cloud: options.cloud || null, tour: !!options.tour, preprints: !!options.preprints, feedAnyTime: options.feedAnyTime !== false, firstRun: !!options.firstRun, allMessages: options.allMessages !== false });
  if (options.cloudScript) await page.addInitScript({ content: options.cloudScript });
  await page.goto(INDEX);
  await page.waitForSelector('.view-folders', { timeout: 15000 });   // the app opens on the Personal library
  if (!options.stayHome) {
    await goSearch(page, 'library');   // most tests start from Search, Papers
    await page.waitForSelector('.view-library:not(.is-hidden)', { timeout: 15000 });
  }
  return { browser, context, page, errors };
}

function fixture(name) { return fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'); }

/** Simulate the native side delivering an event (a shared file, a picked PDF, ...). */
async function push(page, ev) { await page.evaluate(e => window.Android.__push(e), ev); }

/** Paper search ('library', the Search tab) or author search ('people', at the top of My network). */
async function goSearch(page, mode) {
  const root = mode === 'people' ? 'network' : 'library';
  await page.click('.tab[data-root=' + root + ']');
  await page.waitForSelector('.view-' + root + ':not(.is-hidden)', { timeout: 5000 });
  // Search opens on its first subtab (Reading authors): tapping it again goes back to the search itself
  if (root === 'library') {
    const on = page.locator('.view-library .search-tabs button.is-on');
    if (await on.count()) await on.first().click();
  }
}

module.exports = { goSearch, openApp, fixture, push, ROOT };

/**
 * Pull the Public library's papers down with a finger, as on a phone, to search for new papers (touch events through
 * the browser's own touch input). Returns once the finger is lifted.
 */
async function pullToRefresh(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await page.evaluate(() => { const b = document.querySelector('.view-feed .view-body'); b.scrollTop = 0; });
  const box = await page.$eval('.view-feed .view-body', (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 30 }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  for (let i = 1; i <= 15; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x, y: box.y + i * 14 }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
module.exports.pullToRefresh = pullToRefresh;

/** Drags the split knob of view v (e.g. '.view-folders') up (dir -1) or down (dir 1) by px (160 unless given): the split
 * goes where the finger lets go (near the top it folds, near the bottom the chips alone). */
async function dragFold(page, v, dir, px) {
  const b = await page.$eval(v + ' .fold-handle .split-knob', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const d = dir * (px || 160);
  await page.mouse.move(b.x, b.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y + d / 4, { steps: 3 }); await page.mouse.move(b.x, b.y + d, { steps: 8 });
  await page.mouse.up();
}
module.exports.dragFold = dragFold;

/** A member signed in to the network (for openApp: Object.assign({ ... }, MEMBER)), and the way to My network's Graph subtab. */
const MEMBER = {
  cloudScript: "window.__netFn = Object.assign(window.__netFn || {}, { status: function (b, net) { return [200, { email: net.session.email, member: net.members[net.session.user], terms: { version: '2026-12-09', accepted: true } }]; } });",
  cloud: { code: '123456', session: { email: 'a.muller@erasmusmc.nl', user: 'u-ann' },
    members: { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [111], domain: 'erasmusmc.nl', messages_on: true } } }
};
module.exports.MEMBER = MEMBER;
async function openGraph(page) {
  await page.click('.tab[data-root=network]'); await page.waitForTimeout(1200);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  await page.click('.view-network .net-tabs [data-section=graph]'); await page.waitForTimeout(900);
}
module.exports.openGraph = openGraph;
/** Folds view v's chips away, or (folded) opens them in between: by dragging a grip (a tap on a grip does nothing). */
async function splitTap(page, v) {
  const open = await page.$eval(v + ' .fold-handle', (f) => f.classList.contains('is-open'));
  await dragFold(page, v, open ? -1 : 1, open ? 900 : 140);
  await page.waitForTimeout(150);
}
module.exports.splitTap = splitTap;
