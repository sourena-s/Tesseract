/*
 * The Public library at the next visit. A paper saved during this visit has its green line with the pen and Share; from
 * the next visit on, the line alone: the paper's tools are behind its three dots, like any other paper's. A saved paper
 * swiped left (out of scope, and out of your Personal library): no green line and no Share at the next visit.
 * Run: node web-tests/next-visit.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
const ME = `window.__netFn = { status: function (b, net) { return [200, { email: net.session.email, member: net.members[net.session.user], terms: { version: '2026-12-09', accepted: true } }]; } };`;

(async () => {
  const app = await openApp({ stayHome: true, cloudScript: ME, cloud: { code: '123456', session: { email: 'a.muller@erasmusmc.nl', user: 'u-ann' },
    members: { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [111], domain: 'erasmusmc.nl', messages_on: true } } } });
  const page = app.page;
  await page.evaluate(() => { TESS.store.addFollow(TESS.online.authorFollow({ id: 'A1', name: 'Athene Noctua' }, [])); });
  await page.click('.tab[data-root=network]'); await wait(1200);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  await page.evaluate(() => {
    const row = (n, t) => ({ follow: 1, key: 'doi:10.1234/w' + n, kind: 'openalex', date: '2026-12-0' + n, raw: JSON.stringify({ id: 'https://openalex.org/W' + n, doi: 'https://doi.org/10.1234/w' + n,
      display_name: t, publication_year: 2026, publication_date: '2026-12-0' + n, type: 'article', authorships: [{ author: { id: 'A1', display_name: 'Athene Noctua' } }],
      primary_location: { source: { display_name: 'Neuron' } } }) });
    window.Android.__feedRows = [row(1, 'First paper on owls'), row(2, 'Second paper on owls'), row(3, 'Third paper on owls'), row(4, 'Fourth paper on owls')];
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=feed]'); await wait(1500);
  const card = (t) => page.locator('.view-feed .pcard', { hasText: t }).first();
  const ref = (doi) => page.evaluate((d) => TESS.store.all({}).find((r) => r.doi === d) || null, doi);
  async function swipe(t, dx) {
    const b = await card(t).locator('.pcard-head').boundingBox();
    const x = b.x + (dx > 0 ? 20 : b.width - 20), y = b.y + 20;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + dx * i / 10, y);
    await page.mouse.up(); await wait(450);
  }
  const icons = (t) => card(t).evaluate((c) => [...c.querySelectorAll('.copied-share, .panel-edit, .pcard-share-chip')].filter((n) => n.offsetWidth).length);

  // ---- this visit: saved, with the pen and Share on the green line (clear of the dots)
  await swipe('First paper', 160);
  ok(await card('First paper').locator('.pcard-toolwin .tool-share').isVisible() && await card('First paper').locator('.pcard-copied .panel-edit').count() === 0 && await card('First paper').locator('.pcard-copied .copied-share').count() === 0,
    'saved now: no pen on its green line; its three dots open by themselves, with Share');
  const gap = await card('First paper').evaluate((c) => c.querySelector('.pcard-toolwin .pcard-acts').getBoundingClientRect().left - c.querySelector('.tool-share').getBoundingClientRect().right);
  ok(gap >= -1, 'Share at the left of the tools: ' + gap);
  await page.mouse.click(200, 40); await wait(250);
  await swipe('Second paper', -160);                                  // out of scope
  await swipe('Third paper', 160); await swipe('Third paper', -160);  // saved, then out of scope (it leaves the Personal library)
  ok(await ref('10.1234/w1') && await ref('10.1234/w3'), 'both saved');

  // ---- the next visit
  await page.click('.tab[data-root=folders]'); await wait(700); await page.click('.tab[data-root=feed]'); await wait(1300);
  ok(!(await ref('10.1234/w3')), 'the one swiped left is out of the Personal library');
  ok(/Moved to Personal library/.test(await page.textContent('.view-feed .moved-part') || ''), 'the saved one: in the Moved to Personal library group');
  if (!(await card('First paper').isVisible())) { await page.locator('.view-feed .moved-part .shelf-head, .view-feed .moved-part .box-head, .view-feed .moved-part button').first().click(); await wait(500); }
  ok(await card('First paper').isVisible(), 'opened');
  ok(await card('First paper').evaluate((c) => c.classList.contains('is-copied')) && /Copied to your Personal library/.test(await card('First paper').textContent()), 'green, with its line');
  ok(await icons('First paper') === 0, 'no Share, no pen on the line');
  ok(await card('First paper').locator(':scope > .pcard-dots').isVisible(), 'just the three dots');
  await card('First paper').locator(':scope > .pcard-dots').click(); await wait(200);
  ok(await card('First paper').locator('.pcard-toolwin .pcard-edit').isVisible() && await card('First paper').locator('.pcard-toolwin .pcard-link').isVisible(), 'which have the pen, the PDF and the link');
  await page.mouse.click(200, 40); await wait(250);
  // swiped right again: the panel (note, send, share), and closed, the line as it was
  await swipe('First paper', 160);
  ok(await card('First paper').locator('.pcard-panel').count() === 1, 'swiped right: its panel, to send or share');
  ok(!(await card('First paper').locator(':scope > .pcard-dots').isVisible()), 'no dots over the panel');
  await card('First paper').locator('.panel-done').click(); await wait(400);
  ok(await card('First paper').locator('.pcard-panel').count() === 0 && await icons('First paper') === 0 && await card('First paper').locator(':scope > .pcard-dots').isVisible(), 'closed: the line alone again, and the dots');

  // out of scope
  if (!(await card('Second paper').isVisible())) { await page.locator('.view-feed .low-part .shelf-head, .view-feed .low-part .box-head, .view-feed .low-part button').first().click(); await wait(500); }
  ok(await card('Second paper').isVisible() && await card('Third paper').isVisible(), 'the out-of-scope papers, opened');
  ok(await icons('Third paper') === 0 && !/Copied to your Personal library/.test(await card('Third paper').textContent()), 'saved then swiped left: no Share, no green line (it is no longer in your Personal library)');
  ok(!(await card('Third paper').evaluate((c) => c.classList.contains('is-copied'))), 'not green');
  ok(await icons('Second paper') === 0 && await card('Second paper').locator(':scope > .pcard-dots').isVisible() && await card('Third paper').locator(':scope > .pcard-dots').isVisible(), 'each with just the three dots');
  await page.screenshot({ path: '/tmp/next-visit.png' });
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  console.log('next-visit: ' + passed + ' passed, ' + failed + ' failed');
  await app.browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
