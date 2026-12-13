/*
 * Search logic, Keywords: a keyword tapped opens a list under it (a hold starts choosing). Above a line, the Concepts
 * it is in, ticked; your other Concepts only once three letters are typed in its box (by name). Below, its aliases and
 * a box that adds one. Nothing changes until Save. The tick and cross beside a box: a green tick and a red cross, no
 * filled square.
 * Run: node web-tests/kw-drop.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await openApp({ stayHome: true });
  const page = app.page;
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    S.importRefs([M.normalizeRef({ type: 'article', title: 'Plaques', doi: '10.4444/q1', tags: ['Owls', 'Tau', 'Sleep', 'Microglia'] })]);
    S.setConcepts([{ name: 'Dementia', words: ['Tau'] }, { name: 'Rest', words: ['Sleep'] }, { name: 'Glia cells', words: ['Microglia'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  await page.evaluate(() => { const b = document.querySelector('.search-tabs [data-sub=concepts]'); if (!b.classList.contains('is-on')) b.click(); }); await wait(500);
  const kw = (t) => page.locator('.view-library .org-cloud > .label-chip', { hasText: new RegExp('^' + t + '$') });
  const drop = '.view-library .org-kw-drop';
  const shown = () => page.$$eval(drop + ' .concept-drop-row', (n) => n.filter((r) => !r.hidden).map((r) => r.querySelector('.concept-drop-word').textContent + (r.querySelector('input').checked ? '*' : '')));

  const order = await page.$$eval('.view-library .org-cloud > *', (n) => n.map((e) => e.classList.contains('org-kw-sep') ? '|' : e.classList.contains('label-add') ? '' : e.textContent).filter(Boolean).join(' '));
  ok(/^(Tau|Sleep|Microglia)( (Tau|Sleep|Microglia)){2} \| Owls$/.test(order), 'keywords in a Concept above a line, the others below: ' + order);
  await kw('Tau').click(); await wait(300);
  ok(await page.isVisible(drop) && !(await page.isVisible('.view-library .org-sel-tools')), 'a tap: its list under it, no choosing');
  ok(await page.$eval(drop, (d) => d.previousElementSibling && d.previousElementSibling.textContent === 'Tau'), 'right under its chip');
  ok(!(await page.$(drop + ' .concept-drop-n')) && !(await page.$(drop + ' .concept-drop-hint:not([hidden])')), 'no numbers and no hints in a keyword\u2019s list');
  ok((await shown()).join('|') === 'Dementia*', 'the Concept it is in, ticked; no others yet: ' + (await shown()));
  const find = drop + ' .kw-drop-find';
  await page.fill(find, 're'); await wait(120);
  ok((await shown()).join('|') === 'Dementia*', 'two letters: not yet');
  await page.fill(find, 'res'); await wait(120);
  ok((await shown()).join('|') === 'Dementia*|Rest', 'three letters: the Concepts named so: ' + (await shown()));
  await page.fill(find, 'sle'); await wait(120);
  ok((await shown()).join('|') === 'Dementia*', 'by name only, not by the keywords in a Concept: ' + (await shown()));
  await page.fill(find, 'rest'); await wait(120);
  await page.locator(drop + ' .concept-drop-row', { hasText: 'Rest' }).locator('input').check();
  await page.locator(drop + ' .concept-drop-row', { hasText: 'Dementia' }).locator('input').uncheck();
  // the box for a new alias adds only aliases
  await page.fill(drop + ' input[placeholder="New alias"]', 'MAPT protein'); await page.click(drop + ' .org-kw-ok'); await wait(150);
  ok(/MAPT protein/.test(await page.textContent(drop + ' .org-alias-list')), 'a new alias, in the list');
  const before = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join(' '), a: TESS.store.aliasesOf('Tau').join(',') }));
  ok(before.c === 'Dementia:Tau Rest:Sleep Glia cells:Microglia' && before.a === '', 'nothing changed before Save');
  // the tick and cross: no filled square (the shade shows only under the finger or pointer)
  await page.mouse.move(5, 5); await wait(200);
  const look = await page.$eval(drop + ' .org-kw-ok', (b) => { const cs = getComputedStyle(b); return { bg: cs.backgroundColor, color: cs.color, radius: cs.borderRadius }; });
  ok(/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg) && /^rgb\(34, 164, 71\)/.test(look.color), 'the tick: green, on nothing: ' + JSON.stringify(look));
  const lookNo = await page.$eval(drop + ' .org-kw-no', (b) => getComputedStyle(b).backgroundColor);
  ok(/rgba\(0, 0, 0, 0\)|transparent/.test(lookNo), 'the cross: red, on nothing');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator(drop + ' .btn-primary').click(); await wait(400);
  const after = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join(' '), a: TESS.store.aliasesOf('Tau').join(',') }));
  ok(after.c === 'Rest:Sleep,Tau Glia cells:Microglia', 'Save: in Rest, out of Dementia (left with nothing, it goes): ' + after.c);
  ok(after.a === 'MAPT protein', 'and the alias kept: ' + after.a);
  ok(!(await page.$(drop)), 'the list closes');
  // a hold starts choosing
  await kw('Sleep').dispatchEvent('contextmenu'); await wait(250);
  ok(await page.isVisible('.view-library .org-sel-tools') && await kw('Sleep').evaluate((c) => c.classList.contains('is-on')), 'a hold: choosing, with it chosen');
  await kw('Tau').click(); await wait(200);
  ok(await kw('Tau').evaluate((c) => c.classList.contains('is-on')) && !(await page.$(drop)), 'then a tap chooses another (no list)');

  // a hold on a phone: the timer fires (the chips are drawn again), then the phone's long press and the lift reach the
  // new chip under the finger: still chosen, once
  await page.evaluate(() => { const el = [...document.querySelectorAll('.view-library .org-cloud > .label-chip')].find((c) => c.textContent === 'Tau'); if (el.classList.contains('is-on')) el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
  await wait(1000);
  await page.evaluate(() => [...document.querySelectorAll('.view-library .org-sel-tools .org-sel-tool')].length);
  const sel = () => page.$$eval('.view-library .org-cloud > .label-chip.is-on', (n) => n.map((c) => c.textContent).join('|'));
  const before2 = await sel();
  const pt = await kw('Owls').boundingBox();
  await page.mouse.move(pt.x + 5, pt.y + 5); await page.mouse.down({ button: 'left' }); await wait(650);
  await page.evaluate(() => { const el = [...document.querySelectorAll('.view-library .org-cloud > .label-chip')].find((c) => c.textContent === 'Owls'); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
  await page.mouse.up(); await wait(300);
  const after2 = await sel();
  ok(after2.split('|').indexOf('Owls') >= 0 && after2.split('|').length === before2.split('|').filter(Boolean).length + 1, 'a long press on a phone: chosen once, not taken back (' + before2 + ' -> ' + after2 + ')');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('kw-drop: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
