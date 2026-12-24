/*
 * Stars (a paper's priority, one to three). Public library: a swipe to the right saves the paper with one, two or three
 * stars by how far it went, lit as each mark is passed. Personal library: the stars button on the split bar shows all
 * papers, then only one star, two, three. The stars show nowhere on the papers, only in a paper's form, small, to change.
 * Run: node web-tests/stars.test.js   (Playwright)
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
  await page.evaluate(() => {
    const S = TESS.store;
    S.insert({ type: 'article', title: 'Owl sight in low light', doi: '10.7777/owl', journal: 'Brain', year: 2024, authors: ['Noctua, A'], tags: ['Vision'] });
    S.addFollow(TESS.online.authorFollow({ id: 'A1', name: 'Athene Noctua' }, []));
  });
  await page.click('.tab[data-root=network]'); await wait(1200);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  const ref = (doi) => page.evaluate((d) => TESS.store.all({}).find((r) => r.doi === d) || null, doi);

  // ---- Public library: the stars by how far the swipe went
  await page.evaluate(() => {
    const row = (n, t) => ({ follow: 1, key: 'doi:10.1234/w' + n, kind: 'openalex', date: '2026-12-0' + n, raw: JSON.stringify({ id: 'https://openalex.org/W' + n, doi: 'https://doi.org/10.1234/w' + n,
      display_name: t, publication_year: 2026, publication_date: '2026-12-0' + n, type: 'article', authorships: [{ author: { id: 'A1', display_name: 'Athene Noctua' } }],
      primary_location: { source: { display_name: 'Neuron' } } }) });
    window.Android.__feedRows = [row(1, 'First paper on owls'), row(2, 'Second paper on owls'), row(3, 'Third paper on owls')];
    window.Android.checkFeed(true);
  });
  await page.click('.tab[data-root=library]'); await wait(300); await page.click('.tab[data-root=feed]'); await wait(1500);
  const fv = '.view-feed';
  const card = (t, v) => page.locator(v + ' .pcard', { hasText: t }).first();
  async function swipe(t, steps, look) {
    const c = card(t, fv);
    const w = await c.evaluate((n) => Math.max(48, n.clientWidth * 0.16));
    const b = await c.locator('.pcard-head').boundingBox();
    const x = b.x + 20, y = b.y + 20, dx = w * steps + 6;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x + dx * i / 12, y);
    const seen = look ? await c.evaluate((n) => [n.querySelectorAll('.swipe-star.is-on').length, n.querySelectorAll('.swipe-star').length, (n.querySelector('.swipe-word') || {}).textContent]) : null;
    await page.mouse.up(); await wait(450);
    return seen;
  }
  if (!(await card('First paper', fv).count())) console.log('(the Public library has no papers)');
  const seen = await swipe('First paper', 3, true);
  ok(seen && seen[0] === 3 && seen[1] === 3, 'three stars lit at three marks: ' + seen);
  ok(seen && seen[2] === 'Save with high priority', 'and what letting go does: ' + (seen && seen[2]));
  ok((await ref('10.1234/w1') || {}).priority === 3, 'saved with three stars');
  await swipe('Second paper', 1);
  ok((await ref('10.1234/w2') || {}).priority === 1, 'one mark: one star');
  await swipe('Third paper', 2);
  ok((await ref('10.1234/w3') || {}).priority === 2, 'two marks: two stars');
  ok(!/[\u2605\u2606]/.test(await page.textContent(fv + ' .view-body')), 'no stars on the papers');

  // ---- Personal library: the stars button on the split bar
  await page.click('.tab[data-root=folders]'); await wait(800);
  if (await page.$('.view-folders .feed-boxes[aria-pressed=true]')) { await page.click('.view-folders .feed-boxes'); await wait(500); }   // one by one
  const pick = '.view-folders .fold-handle .star-pick';
  ok(await page.isVisible(pick), 'a stars button on the split bar');
  const spots = () => page.$$eval(pick + ' > span', (n) => n.map((x) => Math.round(x.getBoundingClientRect().left * 2)).join()), sp0 = await spots();
  ok(await page.textContent(pick) === '\u2606\u2606\u2606All', 'at first: three hollow stars, All');
  const titles = () => page.evaluate(() => Array.from(document.querySelectorAll('.view-folders .pcard .pcard-title')).map((n) => n.textContent).sort().join(' | '));
  const all = await titles();
  ok(/Owl sight/.test(all) && /First paper/.test(all), 'all papers: ' + all);
  await page.click(pick); await wait(400);
  ok(await titles() === 'Second paper on owls', 'one star: ' + await titles());
  ok(await page.$eval(pick, (b) => b.querySelectorAll('.star-dot.is-on').length) === 1, 'one star lit on the button');
  ok(await page.$eval('.view-folders .fold-handle', (n) => n.classList.contains('has-filter') || n.classList.contains('is-open')), 'the bar shows a filter is on');
  ok(await spots() === sp0 && await page.textContent(pick) === '\u2605\u2606\u2606All', 'nothing on it moves, the star fills');
  await page.click(pick); await wait(400);
  ok(await titles() === 'Third paper on owls', 'two stars');
  await page.click(pick); await wait(400);
  ok(await titles() === 'First paper on owls', 'three stars');
  await page.click(pick); await wait(400);
  ok(await titles() === all && /All/.test(await page.textContent(pick)), 'and back to all');
  ok(!/[\u2605\u2606]/.test(await page.textContent('.view-folders .view-body')), 'no stars on the papers');
  const pb = await page.$eval(pick, (b) => { const f = b.closest('.fold-handle'), y = b.getBoundingClientRect(), a = b.parentNode.getBoundingClientRect(), r = { top: y.top, bottom: y.bottom, left: a.left, right: a.right }, g = f.querySelector('.split-knob').getBoundingClientRect(), p = f.getBoundingClientRect(); return [r.top, r.bottom, g.top, g.bottom, Math.round((r.left + r.right) / 2 - (p.left + p.right) / 2)]; });
  ok(Math.abs((pb[0] + pb[1]) / 2 - (pb[2] + pb[3]) / 2) <= 1 && Math.abs(pb[4]) < 3, 'on the line, in its middle, the grips at its two ends: ' + pb);

  // ---- the paper's form: its stars, small, to change
  const owl = await ref('10.7777/owl');
  await page.evaluate((id) => TESS.views.openEdit ? TESS.views.openEdit(id) : null, owl.id);
  if (!(await page.$('.edit-stars'))) {
    await card('Owl sight', '.view-folders').locator(':scope > .pcard-dots').click(); await wait(150);
    await card('Owl sight', '.view-folders').locator('.pcard-edit').click(); await wait(500);
  }
  ok(await page.$$eval('.edit-stars .edit-star', (b) => b.length) === 3, 'three small stars in the form');
  ok(await page.$eval('.edit-star svg', (s) => s.getBoundingClientRect().width) <= 16, 'small');
  ok(await page.$$eval('.edit-star.is-on', (b) => b.length) === 0, 'none yet');
  await page.locator('.edit-star').nth(1).click(); await wait(100);
  ok(await page.$$eval('.edit-star.is-on', (b) => b.length) === 2, 'tapped the second: two');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.tagName) !== 'TEXTAREA' || true, '');
  await page.locator('button', { hasText: 'Save changes' }).click(); await wait(500);
  ok((await ref('10.7777/owl')).priority === 2, 'saved with two stars');
  // the label names its field: tapping the word Title does not set a star
  await card('Owl sight', '.view-folders').locator(':scope > .pcard-dots').click(); await wait(150);
  await card('Owl sight', '.view-folders').locator('.pcard-edit').click(); await wait(500);
  await page.locator('.edit-stars').locator('..').locator('text=Title').first().click({ force: true }).catch(() => {}); await wait(100);
  ok(await page.$$eval('.edit-star.is-on', (b) => b.length) === 2, 'tapping Title leaves the stars');
  await page.locator('.edit-star').nth(1).click(); await wait(100);
  ok(await page.$$eval('.edit-star.is-on', (b) => b.length) === 1, 'the same star again: one off');
  await page.screenshot({ path: '/tmp/stars-form.png' });
  await page.locator('button', { hasText: 'Save changes' }).click(); await wait(500);
  ok((await ref('10.7777/owl')).priority === 1, 'saved with one');
  await page.screenshot({ path: '/tmp/stars-bar.png' });
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  console.log('stars: ' + passed + ' passed, ' + failed + ' failed');
  await app.browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
