/*
 * Search logic, Tree (an experiment, the second subtab): + Concept first, then Concepts, their keywords (with how many
 * papers have each, and the other Concepts a keyword is in) and their aliases as a tree joined by solid lines, the
 * levels named over it in a stair. An arrow before a branch folds it (remembered); a find box keeps what has the
 * letters typed. The toolbox on the left: the pencil (edit mode; a name held turns it on too, with that name chosen),
 * Add, Rename, Move and Delete for what is chosen, the levels and help. Moving: a bar over the screen, the places it
 * can go outlined green (its level) or red (another, asked first); every change can be undone from the message after
 * it; Back stops a move, then ends edit mode.
 * Run: node web-tests/tree.test.js   (needs Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await openApp({ stayHome: true, allMessages: true });
  const page = app.page;
  await page.evaluate(() => {
    const S = TESS.store, M = TESS.model;
    S.importRefs([M.normalizeRef({ type: 'article', title: 'Plaques', doi: '10.4444/t1', tags: ['Tau', 'Sleep', 'Owls'] }),
      M.normalizeRef({ type: 'article', title: 'Tangles', doi: '10.4444/t2', tags: ['Tau'] })]);
    S.addAliases('Tau', ['MAPT']);
    S.setConcepts([{ name: 'Dementia', words: ['Tau', 'Sleep'] }, { name: 'Rest', words: ['Sleep'] }]);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  ok((await page.$$eval('.view-library .search-tabs button', (n) => n.map((b) => b.textContent))).join('|') === 'Keywords|Tree|Authors|Journals', 'Tree is the second subtab');
  ok(await page.textContent('.view-library .search-tabs .is-on') === 'Keywords', 'Keywords is still where the tab opens');
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(500);
  const T = '.view-library .kw-tree ';
  const TB = '.view-library .tree-toolbox ';
  // each line: how deep it is, then what it holds (the name, its paper count, the other Concepts it is in)
  const lines = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + Array.from(l.children).filter((x) => !x.classList.contains('tree-cell') && !x.classList.contains('tree-twist')).map((x) => x.textContent.trim()).filter(Boolean).join(' ')));
  let t = await lines();
  ok(t.join('|') === '0 Concept|0 Dementia|1 Tau 2|2 MAPT|1 Sleep 1 also in Rest|0 Rest|1 Sleep 1 also in Dementia|0 In no Concept|1 Owls 1', 'the tree: paper counts, the other Concept a keyword is in: ' + t.join(' / '));
  ok(await page.$$eval(T + '.tree-line', (n) => n.every((l) => l.getBoundingClientRect().height <= 22.5)), 'the lines close together (22px)');
  const geo = await page.evaluate((sel) => {
    const c = Array.from(document.querySelectorAll(sel + '.tree-head-cell'));
    const tb = document.querySelector('.view-library .tree-toolbox'), k = document.querySelector(sel);
    return { lefts: c.map((x) => Math.round(x.getBoundingClientRect().left)), bottoms: c.map((x) => Math.round(x.firstChild.getBoundingClientRect().bottom)),
      concept: getComputedStyle(document.querySelector(sel + '.tree-concept')).color + ' ' + getComputedStyle(document.querySelector(sel + '.tree-concept')).fontWeight,
      kws: Array.from(document.querySelectorAll(sel + '.tree-kw')).map((x) => getComputedStyle(x).color), kwHead: getComputedStyle(c[2].firstChild).color,
      sticky: getComputedStyle(tb).position === 'sticky' && tb.getBoundingClientRect().right <= k.getBoundingClientRect().left,
      edit: !!document.querySelector('.view-library .tree-edit-tools[hidden]'), bin: !!document.querySelector('.view-library .ribbon .tree-sel-tools'), acts: document.querySelectorAll(sel + '.tree-act').length,
      lead: !!document.querySelector('.view-library .tree-lead[hidden]') };
  }, T);
  ok(geo.lefts.slice(1).every((x, i) => x - geo.lefts[i] === 30) && geo.bottoms.slice(1).every((x, i) => x - geo.bottoms[i] === 16), 'the level names: 30px apart, a stair');
  ok(geo.concept === 'rgb(255, 255, 255) 700' && geo.kws.every((x) => x === geo.kwHead), 'Concepts white and bold, keywords the blue of their level name');
  ok(geo.sticky && geo.edit && !geo.bin && geo.acts === 0, 'a sticky toolbox; its edit tools hidden; no bin beside the search box, no icons on the lines');
  ok(geo.lead, 'the help text hidden');
  await page.click(TB + '.tree-tool-help'); await wait(150);
  ok(await page.isVisible('.view-library .tree-lead'), 'help: the text shows');
  await page.click(TB + '.tree-tool-help'); await wait(150);
  // ---- folding: the arrow before a branch; remembered when the subtab is left and opened again
  const twistOf = (cls, name) => page.locator(T + '.tree-line', { has: page.locator('.tree-' + cls, { hasText: new RegExp('^' + name + '(\\d+)?$') }) }).first().locator('.tree-twist');
  await twistOf('kw', 'Tau').click(); await wait(200);
  ok((await lines()).indexOf('2 MAPT') < 0 && (await lines()).indexOf('1 Tau1 2') >= 0, 'the arrow folds its aliases (with a count)');
  await twistOf('concept', 'Rest').click(); await wait(200);
  ok((await lines()).indexOf('1 Sleep 1 also in Dementia') < 0, 'and a Concept');
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(300);
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(400);
  ok(await page.$$eval(T + '.tree-twist.is-shut', (n) => n.length) === 2, 'folded still after leaving the subtab');
  await twistOf('kw', 'Tau').click(); await wait(150); await twistOf('concept', 'Rest').click(); await wait(150);
  const n0 = (await lines()).length;
  ok(n0 === 9, 'all open again');
  // the levels tool, in turn
  await page.click(TB + '.tree-tool-depth'); await wait(200);
  ok((await lines()).join('|') === '0 Concept|0 Dementia2|0 Rest1|0 In no Concept1' && await page.textContent(TB + '.tree-tool-level') === 'C', 'levels: down to the Concepts');
  await page.click(TB + '.tree-tool-depth'); await wait(200); await page.click(TB + '.tree-tool-depth'); await wait(200);
  ok((await lines()).length === n0, 'then all open');
  // ---- find: what has the letters (in a name or an alias), with what it hangs under
  await page.fill('.view-library .tree-find input', 'mapt'); await wait(200);
  ok((await lines()).join('|') === '0 Concept|0 Dementia|1 Tau 2|2 MAPT', 'find: an alias, with its keyword and Concept: ' + (await lines()).join(' / '));
  await page.fill('.view-library .tree-find input', 'rest'); await wait(200);
  ok((await lines()).join('|') === '0 Concept|0 Rest|1 Sleep 1 also in Dementia', 'find: a Concept, with all it holds: ' + (await lines()).join(' / '));
  await page.fill('.view-library .tree-find input', 'zzz'); await wait(200);
  ok(await page.isVisible('.view-library .org-find-none'), 'find: nothing has it, so it says');
  await page.click('.view-library .tree-find .org-find-clear'); await wait(200);
  ok((await lines()).length === n0, 'cleared: all of it');
  // ---- edit mode: a real hold chooses, and the name stays under the finger
  const named = (cls, name) => page.locator(T + '.tree-' + cls, { hasText: new RegExp('^' + name + '(\\d+)?$') }).first();
  const picked = () => page.$$eval(T + '.tree-name.is-chosen', (n) => n.map((x) => x.textContent));
  const y0 = (await named('kw', 'Owls').boundingBox()).y;
  const pt = await named('kw', 'Owls').boundingBox();
  await page.mouse.move(pt.x + 5, pt.y + 5); await page.mouse.down(); await wait(650); await page.mouse.up(); await wait(300);
  ok((await picked()).join('|') === 'Owls' && Math.abs((await named('kw', 'Owls').boundingBox()).y - y0) < 1, 'held: edit mode, chosen, the name where it was');
  ok(await page.getAttribute(TB + '.tree-tool-edit', 'aria-pressed') === 'true' && await page.isVisible(TB + '.tree-tool-move'), 'the pencil on, the edit tools show');
  t = await lines();
  ok(t.indexOf('2 alias') === t.indexOf('1 Owls 1') + 1 && t.filter((x) => /alias|keyword/.test(x)).length === 2, '+ alias only under the chosen keyword (and + keyword for no Concept): ' + t.join(' / '));
  ok(!(await page.isDisabled(TB + '.tree-tool-rename')) && !(await page.isDisabled(TB + '.tree-tool-delete')), 'one chosen: Rename, Move, Delete');
  await named('alias', 'MAPT').click(); await wait(200);
  ok((await picked()).join('|') === 'MAPT|Owls' && await page.isDisabled(TB + '.tree-tool-rename') && await page.isDisabled(TB + '.tree-tool-add'), 'two chosen: no Rename, no Add');
  await named('alias', 'MAPT').click(); await wait(200);
  // ---- Add: + alias under the chosen keyword; the box stays, the focus never lost
  await page.click(TB + '.tree-tool-add'); await wait(250);
  const box = T + '.tree-add-box input';
  ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), box), 'Add: a box under the chosen keyword');
  await page.evaluate((s) => { const b = document.querySelector(s); b.dataset.same = '1'; window.__blurs = 0; b.addEventListener('blur', () => window.__blurs++); }, box);
  for (const a of ['Strigiformes', 'Night birds']) { await page.keyboard.type(a); await page.keyboard.press('Enter'); await wait(300); }
  ok(await page.evaluate(() => TESS.store.aliasesOf('Owls').join('|')) === 'Strigiformes|Night birds' && await page.evaluate((s) => { const b = document.querySelector(s); return b && b.dataset.same === '1' && document.activeElement === b && window.__blurs === 0; }, box), 'two aliases in one go, the same box, the focus never lost');
  await page.keyboard.press('Escape'); await wait(200);
  // ---- Rename (one chosen), with Undo
  await page.click(TB + '.tree-tool-rename'); await wait(250);
  const rbox = T + '.tree-rename-box input';
  ok(await page.inputValue(rbox) === 'Owls', 'Rename: a box with the name');
  await page.fill(rbox, 'night owls'); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => TESS.store.all({}).some((r) => r.tags.indexOf('Night owls') >= 0)) && (await picked()).join('|') === 'Night owls', 'renamed, in its papers; still chosen');
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.all({}).some((r) => r.tags.indexOf('Owls') >= 0) && TESS.store.aliasesOf('Owls').length === 2), 'Undo: Owls again, its aliases too');
  // renamed to another keyword's name: merged, once asked
  ok(!(await picked()).length && await page.getAttribute(TB + '.tree-tool-edit', 'aria-pressed') === 'true', 'after Undo: nothing chosen, still in edit mode');
  await named('kw', 'Owls').click(); await wait(150);
  await page.click(TB + '.tree-tool-rename'); await wait(250);
  await page.fill(rbox, 'tau'); await page.keyboard.press('Enter'); await wait(300);
  ok(/Merge Owls into Tau/.test(await page.textContent('.dialog')), 'a name taken: merge, asked');
  await page.click('.dialog .btn-primary'); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Strigiformes|Night birds|Owls' && !(await page.$(rbox)), 'merged: Owls and its aliases are aliases of Tau: ' + await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')));
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|') + '/' + TESS.store.aliasesOf('Owls').join('|')) === 'MAPT/Strigiformes|Night birds', 'Undo: as before');
  // ---- moving: the bar over the screen; the places outlined; nothing moves on the page
  await named('kw', 'Owls').click(); await wait(150); await named('alias', 'MAPT').click(); await wait(150);
  ok((await picked()).sort().join('|') === 'MAPT|Owls', 'Owls and MAPT chosen');
  const before = await page.$$eval(T + '.tree-line', (n) => n.map((l) => Math.round(l.getBoundingClientRect().top)).join(','));
  await page.click(TB + '.tree-tool-move'); await wait(300);
  const after = await page.$$eval(T + '.tree-line', (n) => n.map((l) => Math.round(l.getBoundingClientRect().top)).join(','));
  ok(before === after, 'moving starts: no line moves');
  ok(/Moving Owls, MAPT|Moving MAPT, Owls/.test(await page.textContent('.view-library .tree-moving')) && await page.evaluate(() => getComputedStyle(document.querySelector('.view-library .tree-moving')).position) === 'fixed', 'a bar over the screen says what moves');
  const tg = await page.$$eval(T + '.tree-name', (n) => n.map((x) => x.textContent + ':' + (x.classList.contains('is-same') ? 'g' : x.classList.contains('is-level') ? 'r' : x.classList.contains('is-off') ? '-' : x.classList.contains('is-moving') ? 'm' : '?')).join(' '));
  ok(tg === 'Dementia:r Tau:- MAPT:m Sleep:r Rest:r Sleep:r In no Concept:- Owls:m Strigiformes:- Night birds:-', 'the places both can go, red (a level changes for one of them); not In no Concept (Owls is there): ' + tg);
  // one only: the alias, to another keyword (green), straight away
  await page.click('.view-library .tree-moving-cancel'); await wait(200);
  await named('kw', 'Owls').click(); await wait(150);
  await page.click(TB + '.tree-tool-move'); await wait(250);
  ok(await page.$$eval(T + '.tree-name.is-target.is-same', (n) => n.map((x) => x.textContent).join('|')) === 'Sleep|Sleep|Owls', 'MAPT alone: green on the other keywords');
  await named('kw', 'Sleep').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').join('|')) === 'MAPT' && !(await page.isVisible('.view-library .tree-moving')), 'moved, no question; the bar gone');
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT', 'Undo: back under Tau');
  // to another level: asked; a Concept down a level, its @ in the search logic follows
  await page.evaluate(() => { TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Night', words: ['Owls'] }])); TESS.store.setJournalGroups(['@Night, Sleep']); });
  await page.click(TB + '.tree-tool-edit'); await wait(150); await page.click(TB + '.tree-tool-edit'); await wait(200);   // (drawn again)
  await named('concept', 'Night').click(); await wait(200);
  ok((await picked()).join('|') === 'Night', 'the Concept Night chosen');
  await page.click(TB + '.tree-tool-move'); await wait(250);
  await named('concept', 'Rest').click(); await wait(300);
  ok(/The Concept Night becomes a keyword in Rest/.test(await page.textContent('.dialog')), 'another level: asked, saying what happens');
  await page.click('.dialog .btn-primary'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|') + '/' + TESS.store.aliasesOf('Night').join('|') + '/' + TESS.store.journalGroups().groups.join(';')) === 'Dementia:Tau,Sleep|Rest:Sleep,Night/Strigiformes|Night birds|Owls/Night, Sleep',
    'Night a keyword in Rest, Owls and its aliases its aliases; @Night in the search logic is Night now: ' + await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|') + '/' + TESS.store.aliasesOf('Night').join('|')));
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name).join('|') + '/' + TESS.store.journalGroups().groups.join(';')) === 'Dementia|Rest|Night/@Night, Sleep', 'Undo: the Concept and the logic as they were');
  // up a level: + Concept's line is the place
  await named('alias', 'MAPT').click(); await wait(150);
  await page.click(TB + '.tree-tool-move'); await wait(250);
  await page.click(T + '.tree-move-here.is-level'); await wait(300);
  ok(/MAPT becomes a Concept/.test(await page.textContent('.dialog')), 'up as a Concept: asked');
  await page.click('.dialog .btn-primary'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().some((c) => c.name === 'MAPT') && TESS.store.aliasesOf('Tau').length === 0), 'MAPT a Concept now');
  await page.click('.toast-action'); await wait(400);
  // ---- Back: stops moving, then ends edit mode
  await named('kw', 'Owls').click(); await wait(150);
  await page.click(TB + '.tree-tool-move'); await wait(200);
  await page.evaluate(() => TESS.views.back()); await wait(250);
  ok(!(await page.isVisible('.view-library .tree-moving')) && (await picked()).join('|') === 'Owls', 'Back: the move stops, Owls still chosen');
  await page.evaluate(() => TESS.views.back()); await wait(250);
  ok(await page.getAttribute(TB + '.tree-tool-edit', 'aria-pressed') === 'false' && !(await picked()).length && await page.isVisible('.view-library .kw-tree'), 'Back again: edit mode ends, still on the Tree');
  // ---- Delete, with Undo
  await page.click(TB + '.tree-tool-edit'); await wait(200);
  await named('kw', 'Owls').click(); await wait(150); await named('alias', 'MAPT').click(); await wait(150);
  await page.click(TB + '.tree-tool-delete'); await wait(300);
  const said = await page.textContent('.dialog');
  ok(/Owls from Night/.test(said) && /Night has no keyword left and goes too/.test(said) && /1 alias \(MAPT\)/.test(said), 'Delete: one question: ' + said);
  await page.click('.dialog .btn-danger'); await wait(400);
  ok(await page.evaluate(() => !TESS.store.concepts().some((c) => c.name === 'Night') && !TESS.store.aliasesOf('Tau').length), 'deleted');
  await page.click('.toast-action'); await wait(500);
  ok(await page.evaluate(() => TESS.store.concepts().some((c) => c.name === 'Night') && TESS.store.aliasesOf('Tau').join('|') === 'MAPT'), 'Undo: Night and MAPT back');
  // a keyword in no Concept: gone from its papers too; Undo puts it back on them
  await page.evaluate(() => TESS.store.addTag('Bats')); await page.evaluate(() => { const r = TESS.store.all({})[0]; r.tags = r.tags.concat(['Bats']); TESS.store.update(r.id, r); });
  await page.click(TB + '.tree-tool-edit'); await wait(150); await page.click(TB + '.tree-tool-edit'); await wait(200);
  await named('kw', 'Bats').click(); await wait(150);
  await page.click(TB + '.tree-tool-delete'); await wait(300);
  await page.click('.dialog .btn-danger'); await wait(400);
  const gone = await page.evaluate(() => TESS.store.all({}).some((r) => r.tags.indexOf('Bats') >= 0));
  await page.click('.toast-action'); await wait(500);
  ok(!gone && await page.evaluate(() => TESS.store.all({}).some((r) => r.tags.indexOf('Bats') >= 0)), 'a keyword deleted from its papers, and back on them after Undo');
  // ---- typing: back where it was when the box goes
  await page.click(TB + '.tree-tool-edit'); await wait(1500);
  const sc = await page.evaluate((sel) => {
    document.querySelector('.view-library .tree-form').style.paddingBottom = '1600px';
    let x = document.querySelector(sel).parentNode;
    while (x && x !== document.body && !/(auto|scroll)/.test(getComputedStyle(x).overflowY)) x = x.parentNode;
    x.setAttribute('data-test-scroller', '1');
    x.scrollTop = 120;
    return x.scrollTop;
  }, T);
  await named('kw', 'Sleep').dispatchEvent('contextmenu'); await wait(250);
  await page.click(TB + '.tree-tool-rename'); await wait(250);
  await page.evaluate(() => { document.querySelector('[data-test-scroller]').scrollTop += 90; }); await wait(100);   // (as the keyboard would)
  await page.keyboard.press('Escape'); await wait(900);
  ok(sc === 120 && await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop) === 120, 'the box gone: back where it was');
  await page.click(TB + '.tree-tool-edit'); await wait(200);
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Dementia|Rest|Night', 'the Keywords subtab shows the same Concepts');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
