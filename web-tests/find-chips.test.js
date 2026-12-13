/*
 * Search logic, Keywords: the Concepts first, then the keywords, each under a box that finds among them. As you type,
 * the chips with those letters stay: a keyword by its name or an alias, a Concept by its name only (not by the
 * keywords in it). Chosen chips stay; the box cleared, all are back.
 * Run: node web-tests/find-chips.test.js   (needs Playwright)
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
    S.importRefs([
      M.normalizeRef({ type: 'article', title: 'Plaques one', doi: '10.4444/p1', tags: ['Alzheimer\u2019s disease', 'Tau'] }),
      M.normalizeRef({ type: 'article', title: 'Sleep two', doi: '10.4444/p2', tags: ['Sleep', 'Microglia'] }),
      M.normalizeRef({ type: 'article', title: 'Scans three', doi: '10.4444/p3', tags: ['MRI', 'Epilepsy'] })]);
    S.addAliases('Alzheimer\u2019s disease', ['AD', 'Senile dementia']);
    S.addAliases('MRI', ['Magnetic resonance imaging']);
    S.setConcepts([{ name: 'Dementia', words: ['Alzheimer\u2019s disease', 'Tau'] }, { name: 'Rest', words: ['Sleep'] }, { name: 'Imaging', words: ['MRI'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  await page.evaluate(() => { const b = document.querySelector('.search-tabs [data-sub=concepts]'); if (!b.classList.contains('is-on')) b.click(); }); await wait(500);

  const form = '.view-library .org-form';
  // the order on the screen: Concepts, its box, its chips; Your keywords, its box, its chips
  const order = await page.$$eval(form + ' > *', (els) => els.map((e) => e.tagName === 'H2' ? 'h:' + e.textContent : e.className.split(' ').filter((c) => /^(org-find|org-concepts|org-cloud)$/.test(c)).join('')).filter((x) => x));
  ok(order.join(' > ').indexOf('h:Concepts > org-find > org-concepts > h:Your keywords > org-find > org-cloud') === 0, 'Concepts above the keywords, a box over each: ' + order.join(' > '));
  const boxC = page.locator(form + ' .org-find-input').nth(0), boxK = page.locator(form + ' .org-find-input').nth(1);
  const kws = () => page.$$eval(form + ' .org-cloud > .label-chip:not(.label-add)', (n) => n.filter((c) => !c.hidden).map((c) => c.textContent));
  const cons = () => page.$$eval(form + ' .concept-cloud > .concept-chip', (n) => n.filter((c) => !c.hidden).map((c) => c.querySelector('.concept-name').textContent));
  const all = (await kws()).length;
  ok(all === 6 && (await cons()).length === 3, 'nothing typed: every chip (' + all + ' keywords, ' + (await cons()).length + ' Concepts)');
  ok(await page.locator(form + ' .org-cloud .label-chip').first().isVisible(), 'and they show');

  // keywords: part of the name, as it is typed
  await boxK.fill('gli'); await wait(150);
  ok((await kws()).join('|') === 'Microglia', 'part of a name: ' + (await kws()));
  ok(!(await page.locator(form + ' .org-cloud > .label-chip', { hasText: /^Tau$/ }).isVisible()), 'the others are away, not only marked');
  ok(await page.isVisible(form + ' .org-cloud .org-new-kw'), 'New keyword stays');
  await boxK.fill('SLEEP'); await wait(150);
  ok((await kws()).join('|') === 'Sleep', 'capitals do not matter: ' + (await kws()));
  // an alias finds its keyword
  await boxK.fill('senile'); await wait(150);
  ok((await kws()).join('|') === 'Alzheimer\u2019s disease', 'an alias finds its keyword: ' + (await kws()));
  await boxK.fill('resonance imag'); await wait(150);
  ok((await kws()).join('|') === 'MRI', 'two parts of an alias: ' + (await kws()));
  await boxK.fill('ad'); await wait(150);
  ok((await kws()).indexOf('Alzheimer\u2019s disease') >= 0 && (await kws()).indexOf('Sleep') < 0, 'a short alias (AD) too: ' + (await kws()));
  // nothing has it: a line says so
  await boxK.fill('zzz'); await wait(150);
  ok((await kws()).length === 0 && /No keyword or alias has that/.test(await page.textContent(form + ' .org-find-none:not([hidden])')), 'nothing found: said in a line');
  ok((await cons()).length === 3, 'the Concepts are not touched by the keywords box');
  // a chosen keyword stays whatever is typed, and the box keeps what was typed when the chips are drawn again
  await boxK.fill('tau'); await wait(150);
  await page.locator(form + ' .org-cloud > .label-chip', { hasText: /^Tau$/ }).dispatchEvent('contextmenu'); await wait(250);
  ok((await kws()).join('|') === 'Tau' && await boxK.inputValue() === 'tau', 'a chip held: the chips drawn again, still only what was found');
  await boxK.fill('sleep'); await wait(150);
  ok((await kws()).sort().join('|') === 'Sleep|Tau', 'the chosen keyword stays beside what is found: ' + (await kws()));
  await page.locator(form + ' .org-cloud > .label-chip.is-on').click(); await wait(250);
  ok((await kws()).join('|') === 'Sleep', 'no longer chosen: away again');
  // the cross empties the box: all are back
  await page.click(form + ' .org-find >> nth=1 >> .org-find-clear'); await wait(200);
  ok((await kws()).length === all && await boxK.inputValue() === '', 'the cross: every keyword back');
  ok(await page.locator(form + ' .org-find >> nth=1 >> .org-find-clear').isHidden(), 'and the cross goes');

  // Concepts: by name only; a keyword in one, or that keyword's alias, does not find it
  await boxC.fill('imag'); await wait(150);
  ok((await cons()).join('|') === 'Imaging', 'a Concept by part of its name: ' + (await cons()));
  await boxC.fill('DEMEN'); await wait(150);
  ok((await cons()).join('|') === 'Dementia', 'capitals do not matter: ' + (await cons()));
  await boxC.fill('tau'); await wait(150);
  ok((await cons()).length === 0, 'not by a keyword in it: ' + (await cons()));
  await boxC.fill('senile'); await wait(150);
  ok((await cons()).length === 0, 'nor by an alias of a keyword in it: ' + (await cons()));
  await boxC.fill('e'); await wait(150);
  ok((await cons()).sort().join('|') === 'Dementia|Rest', 'one letter: the names that have it (' + (await cons()) + ')');
  ok((await kws()).length === all, 'the keywords are not touched by the Concepts box');
  ok(await page.isVisible(form + ' .concept-cloud .org-new-concept'), 'New Concept stays');
  await boxC.fill('qqq'); await wait(150);
  ok((await cons()).length === 0 && /No Concept has that/.test(await page.textContent(form + ' .org-find-none:not([hidden])')), 'no Concept found: said in a line');
  await boxC.press('Escape'); await wait(200);
  ok((await cons()).length === 3 && await boxC.inputValue() === '', 'Esc empties the box: every Concept back');
  // a Concept opened below stays while its list is open
  await page.locator(form + ' .concept-cloud > .concept-chip', { hasText: 'Rest' }).click(); await wait(300);
  await boxC.fill('imag'); await wait(150);
  ok((await cons()).sort().join('|') === 'Imaging|Rest', 'the Concept whose keywords are open stays: ' + (await cons()));

  if (process.env.SHOT) { await boxK.fill('a'); await wait(200); await page.screenshot({ path: process.env.SHOT, fullPage: false }); }
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('find-chips: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
