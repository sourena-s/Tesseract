/*
 * Search logic, Tree (an experiment): Concepts, their keywords and their aliases as a tree; the keywords in no Concept
 * at the end; a + at each level adds one in place (a Concept, a keyword for that Concept, an alias for that keyword).
 * Run: node web-tests/tree.test.js   (needs Playwright)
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
    S.importRefs([M.normalizeRef({ type: 'article', title: 'Plaques', doi: '10.4444/t1', tags: ['Tau', 'Sleep', 'Owls'] })]);
    S.addAliases('Tau', ['MAPT']);
    S.setConcepts([{ name: 'Dementia', words: ['Tau'] }, { name: 'Rest', words: ['Sleep'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  ok((await page.$$eval('.view-library .search-tabs button', (n) => n.map((b) => b.textContent))).join('|') === 'Keywords|Authors|Journals|Tree', 'a fourth subtab: Tree');
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(500);
  const lines = () => page.$$eval('.view-library .kw-tree .tree-line', (n) => n.map((l) => l.textContent));
  const B = '\u251c\u2500\u2500 ', L = '\u2514\u2500\u2500 ', I = '\u2502   ';
  let t = await lines();
  ok(t.join('\n') === ['Search logic', B + 'Dementia', I + B + 'Tau', I + I + B + 'MAPT', I + I + L + 'alias', I + L + 'keyword',
    B + 'Rest', I + B + 'Sleep', I + I + L + 'alias', I + L + 'keyword',
    B + 'In no Concept', I + B + 'Owls', I + I + L + 'alias', I + L + 'keyword', L + 'Concept'].join('\n'), 'Concepts, their keywords, their aliases, as a tree:\n' + t.join('\n'));
  const add = async (n, text) => { await page.locator('.view-library .kw-tree .tree-add').nth(n).click(); await wait(150); await page.keyboard.type(text); await page.keyboard.press('Enter'); await wait(350); };
  // an alias for Tau (the first +)
  await add(0, 'Tubulin associated unit');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit', 'an alias added in place');
  ok((await lines()).indexOf(I + I + B + 'Tubulin associated unit') === 4, 'and drawn under its keyword');
  // a keyword for Dementia: one of yours comes in; a new one becomes a keyword of yours
  await add(1, 'owls');
  await add(2, 'amyloid plaques');
  const st = await page.evaluate(() => ({ c: TESS.store.concepts()[0].words.join('|'), k: TESS.store.tagCounts().map((x) => x.tag) }));
  ok(st.c === 'Tau|Owls|Amyloid plaques' && st.k.indexOf('Amyloid plaques') >= 0, 'keywords added to the Concept (yours, and a new one that becomes yours): ' + st.c);
  ok((await lines()).indexOf(B + 'In no Concept') < 0, 'no keyword left outside a Concept: that branch goes');
  await page.locator('.view-library .kw-tree .tree-add').nth(3).click(); await wait(150); await page.keyboard.type('TAU'); await page.keyboard.press('Enter'); await wait(300);
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.length) === 3 && await page.isVisible('.view-library .kw-tree .tree-add-box input'), 'one it has already: not twice, the box stays');
  await page.keyboard.press('Escape'); await wait(200);
  // a new Concept (the last +): it starts with a keyword of its own name
  await page.locator('.view-library .kw-tree .tree-add').last().click(); await wait(150); await page.keyboard.type('imaging'); await page.keyboard.press('Enter'); await wait(350);
  const c3 = await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).pop());
  ok(c3 === 'Imaging:Imaging', 'a new Concept, with a keyword of its own name: ' + c3);
  t = await lines();
  ok(t.indexOf(B + 'Imaging') >= 0 && t[t.length - 1] === L + 'Concept', 'drawn as the last Concept, the + after it');
  // the cross leaves a box without adding
  await page.locator('.view-library .kw-tree .tree-add').first().click(); await wait(150); await page.keyboard.type('Zzz');
  await page.click('.view-library .kw-tree .tree-add-box .org-kw-no'); await wait(250);
  ok(!(await page.evaluate(() => TESS.store.aliasesOf('Tau').some((a) => /zzz/i.test(a)))) && !(await page.$('.view-library .kw-tree .tree-add-box')), 'the cross: nothing added, the + back');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  // back on Keywords: what the tree made is there
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Dementia|Rest|Imaging', 'the Keywords subtab shows the same Concepts');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
