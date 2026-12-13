/*
 * Search logic, Tree (an experiment, the second subtab): + Concept first, then Concepts, their keywords and their
 * aliases as a tree joined by solid lines, the levels named over it in a stair (Categories, Concepts, Keywords,
 * Aliases). A name held is chosen (a grey chip): then a pen, arrows and a bin after every name, + keyword and + alias
 * as the last leaves, and a bin beside the search box for all that are chosen. The arrows: every place it can go
 * becomes "Move ... here". Not choosing: no + keyword or + alias, and a tap folds a branch; a level's name folds or
 * opens that level everywhere. A box being typed in stays in the page while the tree is drawn again.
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
  ok((await page.$$eval('.view-library .search-tabs button', (n) => n.map((b) => b.textContent))).join('|') === 'Keywords|Tree|Authors|Journals', 'Tree is the second subtab');
  ok(await page.textContent('.view-library .search-tabs .is-on') === 'Keywords', 'Keywords is still where the tab opens');
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(500);
  const T = '.view-library .kw-tree ';
  const TOOLS = '.view-library .ribbon .tree-sel-tools';
  const lines = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + Array.from(l.children).map((x) => x.textContent.trim()).filter(Boolean).join(' ')));
  const cellsOf = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => Array.from(l.querySelectorAll('.tree-cell')).map((c) => c.className.replace(/.*is-/, '')).join(',')));
  let t = await lines();
  ok(t.join('|') === '0 Concept|0 Dementia|1 Tau|2 MAPT|0 Rest|1 Sleep|0 In no Concept|1 Owls', 'not choosing: no + keyword or + alias: ' + t.join(' / '));
  ok((await cellsOf()).join('|') === 'tee|tee|bar,end|bar,blank,end|tee|bar,end|end|blank,end', 'the lines end at the last of each branch: ' + (await cellsOf()).join(' | '));
  // the level names: a stair, twice as far apart as before, each in the type of what it names; the first line goes up to Categories
  const head = await page.evaluate((sel) => {
    const c = Array.from(document.querySelectorAll(sel + '.tree-head-cell'));
    const r = c.map((x) => x.firstChild.getBoundingClientRect());
    const s = c.map((x) => getComputedStyle(x.firstChild));
    const up = getComputedStyle(c[0], '::after'), first = document.querySelector(sel + '.tree-line .tree-cell').getBoundingClientRect();
    const kw = Array.from(document.querySelectorAll(sel + '.tree-kw')).map((k) => getComputedStyle(k).color);
    return { t: c.map((x) => x.textContent).join('|'), lefts: c.map((x) => Math.round(x.getBoundingClientRect().left)), bottoms: r.map((x) => Math.round(x.bottom)),
      tags: c.map((x) => x.tagName).join(','), concepts: s[1].color + ' ' + s[1].fontWeight, keywords: s[2].color, aliases: s[3].fontStyle,
      up: up.borderLeftStyle, upTop: Math.round(c[0].getBoundingClientRect().bottom - 2 - r[0].bottom), upEnd: Math.round(c[0].getBoundingClientRect().bottom - 2 + parseFloat(up.height) - first.top), kw };
  }, T);
  ok(head.t === 'Categories|Concepts|Keywords|Aliases' && head.tags === 'BUTTON,BUTTON,BUTTON,BUTTON', 'the four levels named, each a button: ' + head.t);
  ok(head.lefts.slice(1).every((x, i) => x - head.lefts[i] === 48), 'the levels 48px apart: ' + head.lefts);
  ok(head.bottoms.slice(1).every((x, i) => x - head.bottoms[i] === 16), 'a stair: each name a step lower: ' + head.bottoms);
  ok(head.concepts === 'rgb(255, 255, 255) 700' && head.aliases === 'italic', 'Concepts white and bold, Aliases italic');
  ok(head.kw.length === 3 && head.kw.every((c) => c === head.keywords), 'every keyword in the blue of the Keywords name: ' + head.kw.join(' ') + ' / ' + head.keywords);
  ok(head.up === 'solid' && head.upTop >= 0 && head.upTop <= 3 && Math.abs(head.upEnd) <= 1, 'the first line goes on up to just under Categories: ' + head.upTop + ' ' + head.upEnd);
  const named = (name) => page.locator(T + '.tree-name', { hasText: new RegExp('^' + name + '(\\d+)?$') }).first();
  const lineOf = (name) => page.locator(T + '.tree-line', { has: page.locator('.tree-name', { hasText: new RegExp('^' + name + '$') }) }).first();
  const hold = async (name) => { await named(name).dispatchEvent('contextmenu'); await wait(250); };
  const picked = () => page.$$eval(T + '.tree-name.is-chosen', (n) => n.map((x) => x.textContent));
  const typeIn = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Enter'); await wait(350); };
  const box = T + '.tree-add-box input';
  // ---- choosing: a real hold (the finger stays down) chooses, the lift is not a tap
  const pt = await named('MAPT').boundingBox();
  await page.mouse.move(pt.x + 5, pt.y + 5); await page.mouse.down(); await wait(650); await page.mouse.up(); await wait(300);
  ok((await picked()).join('|') === 'MAPT' && await page.isVisible(TOOLS + ' .tree-sel-delete'), 'held: chosen (a grey chip), a bin beside the search box');
  t = await lines();
  ok(t.join('|') === '0 Concept|0 Dementia|1 Tau|2 MAPT|2 alias|1 keyword|0 Rest|1 Sleep|2 alias|1 keyword|0 In no Concept|1 Owls|2 alias|1 keyword', 'choosing: + alias the last leaf (the first when none), + keyword after the keywords: ' + t.join(' / '));
  ok(await page.$$eval(T + '.tree-line', (n) => n.every((l) => !(l.querySelector('.tree-add') && l.querySelector('.tree-name')))), 'no + on the line of a name');
  ok(await page.$$eval(T + '.tree-acts', (n) => n.length === 6 && n.every((a) => a.querySelectorAll('.tree-act').length === 3 && a.children[0].classList.contains('tree-ren') && a.children[1].classList.contains('tree-mov') && a.children[2].classList.contains('tree-del'))), 'after every name: a pen, arrows, a bin');
  // + alias: the box stays for the next one, the same box, never losing the focus (the keyboard stays up)
  await page.locator(T + '.tree-add', { hasText: 'alias' }).first().click(); await wait(200);
  await page.evaluate((s) => { const b = document.querySelector(s); b.dataset.same = '1'; window.__blurs = 0; b.addEventListener('blur', () => window.__blurs++); }, box);
  await typeIn('Tubulin associated unit'); await typeIn('Tau protein');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit|Tau protein', 'two aliases in one go');
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return !!b && b.dataset.same === '1' && document.activeElement === b && window.__blurs === 0 && b.closest('.tree-line').previousElementSibling.textContent.indexOf('Tau protein') >= 0; }, box),
    'the same box, one line further down each time, the focus never lost');
  await page.keyboard.press('Escape'); await wait(250);
  ok(!(await page.$(box)), 'Esc puts it away');
  // ---- moving: the arrows; every place it can go says so, nothing else is offered meanwhile
  const moves = () => page.$$eval(T + '.tree-move-here', (n) => n.map((x) => x.closest('.tree-line').previousElementSibling ? x.textContent : x.textContent));
  await lineOf('Owls').locator('.tree-mov').click(); await wait(250);
  ok((await moves()).length === 2 && (await moves()).every((x) => x === 'Move Owls here') && !(await page.$(T + '.tree-add')), 'Owls: Move here under each Concept, no + anywhere: ' + (await moves()).join('|'));
  await lineOf('Owls').locator('.tree-mov').click(); await wait(250);
  ok(!(await moves()).length && await page.$$eval(T + '.tree-add', (n) => n.length) > 0, 'the arrows again: not moving');
  await lineOf('Owls').locator('.tree-mov').click(); await wait(250);
  await page.locator(T + '.tree-move-here').first().click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.join('|')) === 'Tau|Owls' && (await lines()).indexOf('0 In no Concept') < 0, 'moved into Dementia');
  // an alias: to any other keyword
  await lineOf('MAPT').locator('.tree-mov').click(); await wait(250);
  const mm = await page.$$eval(T + '.tree-move-here', (n) => n.map((x) => { let l = x.closest('.tree-line'); while (l && !l.querySelector('.tree-kw')) l = l.previousElementSibling; return l.querySelector('.tree-kw').textContent; }));
  ok(mm.join('|') === 'Owls|Sleep', 'MAPT: Move here under the other keywords: ' + mm.join('|'));
  await page.locator(T + '.tree-move-here').last().click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').join('|') + '/' + TESS.store.aliasesOf('Tau').join('|')) === 'MAPT/Tubulin associated unit|Tau protein', 'MAPT an alias of Sleep now');
  // a keyword out of its Concept (In no Concept shows as a place); not the last one of a Concept
  await lineOf('Sleep').locator('.tree-mov').click(); await wait(250);
  await page.locator(T + '.tree-move-here').last().click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[1].words.join('|')) === 'Sleep', 'the last keyword of a Concept stays');
  await lineOf('Sleep').locator('.tree-mov').click(); await wait(250);
  await lineOf('Owls').locator('.tree-mov').click(); await wait(250);
  t = await lines();
  ok(t.indexOf('0 In no Concept') >= 0 && t[t.length - 1] === '1 Move Owls here', 'In no Concept shows, to move it there: ' + t.slice(-2).join(' / '));
  await page.locator(T + '.tree-move-here').last().click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.join('|')) === 'Tau' && (await lines()).indexOf('1 Owls') > 0, 'out of Dementia, in no Concept again');
  // a Concept: first in the list
  await lineOf('Rest').locator('.tree-mov').click(); await wait(250);
  ok((await lines())[0] === '0 Move Rest here', 'a Concept: to the top');
  await page.locator(T + '.tree-move-here').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name).join('|')) === 'Rest|Dementia', 'Rest first now');
  // ---- the pen: rename in place
  const rbox = T + '.tree-rename-box input';
  await lineOf('Tau').locator('.tree-ren').click(); await wait(250);
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && b.value === 'Tau'; }, rbox), 'the pen: a box with the name');
  await page.fill(rbox, 'tau tangles'); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[1].words.join('|') + '/' + TESS.store.all({})[0].tags.join('|')) === 'Tau tangles/Tau tangles|Sleep|Owls', 'a keyword renamed, in its Concept and its papers');
  // ---- deleting: all that are chosen, beside the search box
  await named('Owls').click(); await wait(200);
  ok((await picked()).sort().join('|') === 'MAPT|Owls', 'a tap chooses more');
  await page.click(TOOLS + ' .tree-sel-delete'); await wait(300);
  const said = await page.textContent('.dialog');
  ok(/also from its papers/.test(said) && /1 alias \(MAPT\)/.test(said), 'one question: ' + said);
  await page.click('.dialog .btn-danger'); await wait(500);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').length === 0 && !TESS.store.tagCounts().some((x) => x.tag === 'Owls')) && await page.isHidden(TOOLS) && !(await page.$(T + '.tree-act')), 'deleted; nothing chosen, the tools gone');
  // ---- folding, not choosing
  const n0 = (await lines()).length;
  await named('Dementia').click(); await wait(250);
  t = await lines();
  ok(t.indexOf('0 Dementia1') >= 0 && t.length === n0 - 3, 'a Concept tapped: folded, with a count: ' + t.join(' / '));
  // a level's name: every one of that level, the folded ones too
  await page.click(T + '.tree-head-cell.is-concepts'); await wait(250);
  t = await lines();
  ok(t.join('|') === '0 Concept|0 Rest1|0 Dementia1', 'Concepts: every Concept folded: ' + t.join(' / '));
  await page.click(T + '.tree-head-cell.is-concepts'); await wait(250);
  ok((await lines()).length === n0 && !(await page.$(T + '.is-folded')), 'again: every one open (the one folded by itself too)');
  await page.click(T + '.tree-head-cell.is-concepts'); await wait(250);
  await page.click(T + '.tree-head-cell.is-keywords'); await wait(250);
  t = await lines();
  ok(t.indexOf('1 Tau tangles2') >= 0 && t.indexOf('0 Dementia') >= 0 && t.indexOf('0 Rest') >= 0, 'Keywords with the Concepts folded: the Concepts open, down to the keywords: ' + t.join(' / '));
  await page.click(T + '.tree-head-cell.is-keywords'); await wait(250);
  ok((await lines()).length === n0, 'Keywords again: their aliases open');
  await page.click(T + '.tree-head-cell.is-root'); await wait(250);
  ok((await lines()).join('|') === '0 Concept|0 Rest1|0 Dementia1', 'Categories: everything folded');
  await page.click(T + '.tree-head-cell.is-aliases'); await wait(250);
  ok((await lines()).length === n0, 'Aliases: everything open, down to the aliases');
  // ---- typing: back where it was when the box goes
  await wait(1500);
  const sc = await page.evaluate((sel) => {
    document.querySelector('.view-library .tree-form').style.paddingBottom = '1600px';
    let x = document.querySelector(sel).parentNode;
    while (x && x !== document.body && !/(auto|scroll)/.test(getComputedStyle(x).overflowY)) x = x.parentNode;
    x.setAttribute('data-test-scroller', '1');
    x.scrollTop = 120;
    return x.scrollTop;
  }, T);
  await hold('Sleep');
  await lineOf('Dementia').locator('.tree-ren').click(); await wait(250);
  await page.evaluate(() => { document.querySelector('[data-test-scroller]').scrollTop += 90; }); await wait(100);   // (as the keyboard would)
  await page.keyboard.press('Escape'); await wait(900);
  ok(sc === 120 && await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop) === 120, 'the box gone: back where it was');
  await named('Sleep').click(); await wait(200);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Rest|Dementia', 'the Keywords subtab shows the same Concepts');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
