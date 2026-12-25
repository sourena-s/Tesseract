/*
 * Search logic, Tree (an experiment, the second subtab): + Concept first, then Concepts, their keywords (with how many
 * papers have each, and the other Concepts a keyword is in) and their aliases as a tree joined by solid lines, the
 * levels named over it in a stair. A tap on a branch folds it (remembered); a find box keeps what has the
 * letters typed. The toolbox on the left: the pencil (edit mode; a name held turns it on too, with that name chosen),
 * Add, Rename and Delete for what is chosen, the levels and help. The move icon after a keyword or an alias: at its own
 * level only, a green Move here right under each place it can go; every change can be undone from the message after it; Back stops a move,
 * then ends edit mode.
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
  ok((await page.$$eval('.view-library .search-tabs button', (n) => n.map((b) => b.textContent))).join('|') === 'Keywords|Tree|Authors|Journals|Simple', 'Tree is the second subtab (Simple, frozen here, last)');
  ok(await page.textContent('.view-library .search-tabs .is-on') === 'Keywords', 'Keywords is still where the tab opens');
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(500);
  const T = '.view-library .kw-tree ';
  const TB = '.view-library .tree-toolbox ';
  // each line: how deep it is, then what it holds (the name, its paper count, the other Concepts it is in)
  // (out of edit mode without its first three, the names of the levels)
  const lines = () => page.$$eval(T + '.tree-line', (n) => (n[0] && n[0].querySelector('.tree-level') ? n.slice(3) : n).map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + Array.from(l.children).filter((x) => !x.classList.contains('tree-cell') && !x.classList.contains('tree-twist') && !(x.classList.contains('is-paren') && !l.querySelector('.tree-kw'))).map((x) => x.classList.contains('is-paren') ? x.textContent.replace(/[()]/g, '').replace(/^0$/, '') : x.textContent.trim()).filter(Boolean).join(' ')));
  // out of edit mode: how many papers, small, in brackets, after every Concept, keyword and alias
  const parens = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => { const nm = l.querySelector('.tree-name'), c = l.querySelector('.tree-count.is-paren'); return nm ? nm.textContent + (c ? c.textContent : '') : ''; }).filter(Boolean));
  let t = await lines();
  ok(t.join('|') === '0 Dementia|1 Tau 2|2 MAPT|1 Sleep 1|0 Rest|1 Sleep 1|0 In no Concept|1 Owls 1', 'the tree, with paper counts (no + Concept outside edit mode): ' + t.join(' / '));
  ok(await page.$$eval(T + '.tree-line', (n) => n.slice(3).every((l) => l.getBoundingClientRect().height <= 18.5)), 'the lines close together (18px)');
  ok(await page.$$eval(T + '.tree-line', (n) => n.slice(0, 3).every((l) => l.getBoundingClientRect().height >= 38)), 'the first three, which name the levels, far apart for a finger');
  ok((await parens()).join('|') === 'Dementia(2)|Tau(2)|MAPT|Sleep(1)|Rest(1)|Sleep(1)|In no Concept|Owls(1)' && await page.$eval(T + '.tree-count.is-paren', (c) => getComputedStyle(c).fontSize) === '10.5px', 'paper counts in brackets, small, none for 0: ' + (await parens()).join('|'));
  ok(!(await page.$(T + '.tree-twist')) && !(await page.$(T + '.tree-also')) && await page.$$eval(T + '.tree-cell:not(.is-blank)', (n) => n.every((c) => { const a = c.getBoundingClientRect(), l = c.parentNode.getBoundingClientRect(); return Math.abs(a.height - l.height) < 0.5; })), 'no arrows, no "also in": lines joined from line to line');
  const geo = await page.evaluate((sel) => {
    const c = Array.from(document.querySelectorAll(sel + '.tree-line')).slice(0, 3), root = document.querySelector(sel + '.tree-head-name');
    const tb = document.querySelector('.view-library .tree-toolbox'), k = document.querySelector(sel);
    return { levels: c.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + l.textContent.trim() + (l.querySelector('.tree-add') ? ' chip' : '') + (l.querySelector('.tree-add .icon, .tree-add svg') ? ' plus' : '')).join('|'),
      root: root.textContent + ' ' + getComputedStyle(root).writingMode + ' ' + (root.getBoundingClientRect().bottom <= c[0].getBoundingClientRect().top + 1), heads: document.querySelectorAll(sel + '.tree-head button').length,
      concept: getComputedStyle(document.querySelector(sel + '.tree-concept')).color + ' ' + getComputedStyle(document.querySelector(sel + '.tree-concept')).fontWeight,
      kws: Array.from(document.querySelectorAll(sel + '.tree-kw')).map((x) => getComputedStyle(x).color),
      sticky: getComputedStyle(tb).position === 'sticky' && tb.getBoundingClientRect().right <= k.getBoundingClientRect().left,
      edit: !!document.querySelector('.view-library .tree-edit-tools[hidden]'), bin: !!document.querySelector('.view-library .ribbon .tree-sel-tools'), acts: document.querySelectorAll(sel + '.tree-act').length,
      tools: Array.from(document.querySelectorAll('.view-library .tree-toolbox .tree-tool')).filter((b) => b.offsetParent).map((b) => b.querySelector('.tree-tool-name').textContent).join('|'),
      all: Array.from(document.querySelectorAll('.view-library .tree-toolbox .tree-tool')).map((b) => b.querySelector('.tree-tool-name').textContent).join('|') };
  }, T);
  ok(geo.levels === '0 Concept chip|1 keyword chip|2 alias', 'the first branches name the levels, the chips as in edit mode but no plus: ' + geo.levels);
  ok(geo.root === 'My topics horizontal-tb true' && geo.heads === 1, 'one name over the main stem, written across: ' + geo.root);
  ok(geo.concept === 'rgb(255, 255, 255) 700' && geo.kws.every((x) => x === 'rgb(198, 199, 207)'), 'Concepts white and bold, keywords light grey');
  ok(geo.sticky && geo.edit && !geo.bin && geo.acts === 0, 'a sticky toolbox; its edit tools hidden; no bin beside the search box, no icons on the lines');
  ok(geo.tools === 'Edit' && geo.all === 'Edit|Rename|Merge|Delete', 'the toolbox: Edit, then (in edit mode) Rename, Merge, Delete, each named under its icon; no Move, levels or help: ' + geo.all);
  // ---- folding: the arrow before a branch; remembered when the subtab is left and opened again
  const twistOf = (cls, name) => page.locator(T + '.tree-' + cls, { hasText: new RegExp('^' + name + '(\\d+)?$') }).first();   // (a tap on the name folds it)
  await twistOf('kw', 'Tau').click(); await wait(200);
  ok((await lines()).indexOf('2 MAPT') < 0 && (await lines()).indexOf('1 Tau1 2') >= 0, 'the arrow folds its aliases (with a count)');
  await twistOf('concept', 'Rest').click(); await wait(200);
  ok((await lines()).indexOf('0 Rest1') >= 0, 'and a Concept');
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(300);
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(400);
  ok(await page.$$eval(T + '.tree-name.is-folded', (n) => n.length) === 2, 'folded still after leaving the subtab');
  await twistOf('kw', 'Tau').click(); await wait(150); await twistOf('concept', 'Rest').click(); await wait(150);
  const n0 = (await lines()).length;
  ok(n0 === 8, 'all open again');
  // a level's name folds that level everywhere
  await page.click(T + '.tree-level >> nth=0'); await wait(200);
  ok((await lines()).join('|') === '0 Dementia2|0 Rest1|0 In no Concept1', 'the Concepts name: every Concept folded');
  await page.click(T + '.tree-level >> nth=0'); await wait(200);
  ok((await lines()).length === n0, 'again: all open');
  await page.click(T + '.tree-head-name'); await wait(200);
  ok((await lines()).length === 3, 'My topics: all folded'); await page.click(T + '.tree-head-name'); await wait(200);
  ok((await lines()).length === n0, 'again: all open');
  // ---- find: what has the letters (in a name or an alias), with what it hangs under
  await page.fill('.view-library .tree-find input', 'mapt'); await wait(200);
  ok((await lines()).join('|') === '0 Dementia|1 Tau 2|2 MAPT', 'find: an alias, with its keyword and Concept: ' + (await lines()).join(' / '));
  await page.fill('.view-library .tree-find input', 'rest'); await wait(200);
  ok((await lines()).join('|') === '0 Rest|1 Sleep 1', 'find: a Concept, with all it holds: ' + (await lines()).join(' / '));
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
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.view-library .tree-tool-edit')).color) === 'rgb(255, 212, 0)', 'the pencil bright yellow in edit mode');
  ok((await lines())[0] === '0 Concept' && (await lines())[1] === '1 keyword', 'edit mode: + Concept first, + keyword a branch of it');
  ok(await page.getAttribute(TB + '.tree-tool-edit', 'aria-pressed') === 'true' && await page.isVisible(TB + '.tree-tool-rename') && !(await page.$(TB + '.tree-tool-move')), 'the pencil on, the edit tools show (no Move: it is after each name)');
  t = await lines();
  ok(t[2] === '2 alias' && t.lastIndexOf('2 alias') === t.indexOf('1 Owls 1') + 1 && t.lastIndexOf('1 keyword') === t.indexOf('0 In no Concept') + 1 && t.filter((x) => /alias|keyword/.test(x)).length === 4, '+ alias only under the chosen keyword, + keyword for no Concept first under it: ' + t.join(' / '));
  ok(!(await page.isDisabled(TB + '.tree-tool-rename')) && !(await page.isDisabled(TB + '.tree-tool-delete')), 'one chosen: Rename, Move, Delete');
  await named('alias', 'MAPT').click(); await wait(200);
  ok((await picked()).join('|') === 'MAPT|Owls' && await page.isDisabled(TB + '.tree-tool-rename') && !(await page.$(TB + '.tree-tool-add')), 'two chosen: no Rename (and no Add tool: a chosen name shows its own + chip)');
  await named('alias', 'MAPT').click(); await wait(200);
  // ---- Add: + alias under the chosen keyword (its own + chip); the box stays, the focus never lost
  await page.locator(T + '.tree-add', { hasText: 'alias' }).click(); await wait(250);
  const box = T + '.tree-add-box input';
  ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), box), 'Add: a box under the chosen keyword');
  await page.evaluate((s) => { const b = document.querySelector(s); b.dataset.same = '1'; window.__blurs = 0; b.addEventListener('blur', () => window.__blurs++); }, box);
  for (const a of ['Strigiformes', 'Night birds']) { await page.keyboard.type(a); await page.keyboard.press('Enter'); await wait(300); }
  ok(await page.evaluate(() => TESS.store.aliasesOf('Owls').join('|')) === 'Night birds|Strigiformes' && await page.evaluate((s) => { const b = document.querySelector(s); return b && b.dataset.same === '1' && document.activeElement === b && window.__blurs === 0; }, box), 'two aliases in one go, the same box, the focus never lost');
  await page.keyboard.press('Escape'); await wait(200);
  // ---- Rename (one chosen), with Undo
  await page.click(TB + '.tree-tool-rename'); await wait(250);
  const rbox = T + '.tree-rename-box input';
  ok(await page.evaluate((s) => { const b = document.querySelector(s); const r = b.getBoundingClientRect(); return b.type === 'text' && r.right <= window.innerWidth && r.width <= 170.5; }, rbox), 'the rename box: one short line, within the screen');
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
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Night birds|Strigiformes|Owls' && !(await page.$(rbox)), 'merged: Owls and its aliases are aliases of Tau: ' + await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')));
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|') + '/' + TESS.store.aliasesOf('Owls').join('|')) === 'MAPT/Night birds|Strigiformes', 'Undo: as before');
  // ---- moving: the move icon after a keyword or an alias; at its own level only, a green Move here right under each place
  const moves = () => page.$$eval(T + '.tree-move-here', (n) => n.map((x) => { let p = x.closest('.tree-line').previousElementSibling; while (p && !p.querySelector('.tree-name')) p = p.previousElementSibling; return x.textContent + '@' + (p ? Array.from(p.querySelectorAll('.tree-name')).map((y) => y.textContent).join('') : ''); }));
  const moverOf = (cls, name) => page.locator(T + '.tree-line', { has: page.locator('.tree-' + cls, { hasText: new RegExp('^' + name + '$') }) }).first().locator('.tree-mov');
  ok(await page.$$eval(T + '.tree-line', (n) => n.every((l) => { const nm = l.querySelector('.tree-name'), mv = l.querySelector('.tree-mov'); if (!nm) return true; if (nm.classList.contains('tree-none')) return !mv; return !!mv && mv.getBoundingClientRect().left >= nm.getBoundingClientRect().right - 0.5; })), 'a move icon after every Concept, keyword and alias');
  await moverOf('kw', 'Owls').click(); await wait(250);
  ok((await moves()).join('|') === 'Move Owls here@Dementia|Move Owls here@Tau|Move Owls here@Sleep|Move Owls here@Rest|Move Owls here@Sleep|In no Concept@Sleep', 'Owls: (In no Concept itself a dashed + chip: a Concept of its own), under each Concept, or under each keyword (an alias): ' + (await moves()).join('|'));
  ok(await page.$$eval(T + '.tree-move-here', (n) => n.every((x) => getComputedStyle(x).borderTopStyle === 'dashed' && getComputedStyle(x).borderTopColor === 'rgb(34, 164, 71)')), 'green and dashed');
  await moverOf('kw', 'Owls').click(); await wait(200);
  ok(!(await page.$(T + '.tree-move-here')), 'its icon again: not moving');
  await moverOf('kw', 'Owls').click(); await wait(250);
  await page.locator(T + '.tree-move-here', { hasText: 'Move Owls here' }).nth(3).click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[1].words.join('|')) === 'Owls|Sleep' && !(await page.$(T + '.tree-move-here')), 'moved into Rest (first there, where it went), no question');
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[1].words.join('|')) === 'Sleep', 'Undo: out of Rest again');
  // a level down: Owls an alias of Tau (its papers get Tau)
  await moverOf('kw', 'Owls').click(); await wait(250);
  await page.locator(T + '.tree-move-here').nth(1).click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|') + '/' + TESS.store.tagCounts().map((t) => t.tag).filter((t) => t !== 'Owls').length) === 'Owls|MAPT|Night birds|Strigiformes/4' && !(await page.evaluate(() => TESS.store.tagCounts().some((t) => t.tag === 'Owls'))), 'Owls down: an alias of Tau, its papers have Tau');
  await page.click('.toast-action'); await wait(400);
  // a level up: Tau a Concept of its own, its alias MAPT its keyword
  await moverOf('kw', 'Tau').click(); await wait(250);
  await page.locator(T + '.tree-new-concept').click(); await wait(400);
  ok(await page.evaluate(() => JSON.stringify(TESS.store.concepts().map((c) => c.name + ':' + c.words.join(','))) + '/' + TESS.store.aliasesOf('Tau').length) === '["Tau:Tau,MAPT","Dementia:Sleep","Rest:Sleep"]/0', 'Tau up: a Concept, MAPT its keyword, out of Dementia');
  await page.click('.toast-action'); await wait(400);
  // a Concept down: Rest a keyword in Dementia, its keywords merged into it as aliases
  await moverOf('concept', 'Rest').click(); await wait(250);
  await page.locator(T + '.tree-move-here').first().click(); await wait(400);
  ok(await page.evaluate(() => JSON.stringify(TESS.store.concepts().map((c) => c.name + ':' + c.words.join(','))) + '/' + TESS.store.aliasesOf('Rest').join(',')) === '["Dementia:Tau,Rest"]/Sleep', 'Rest down: a keyword of Dementia, Sleep merged into it (an alias; Dementia\'s Sleep too, as in a merge)');
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|')) === 'Dementia:Tau,Sleep|Rest:Sleep', 'Undo: as before');
  // an alias: to another keyword
  await moverOf('alias', 'MAPT').click(); await wait(250);
  ok((await moves()).join('|') === 'Move MAPT here@Dementia|Move MAPT here@Sleep|Move MAPT here@Rest|Move MAPT here@Sleep|In no Concept@Sleep|Move MAPT here@Sleep|Move MAPT here@Owls', 'MAPT: a Concept, a keyword (in a Concept or none), or under the other keywords: ' + (await moves()).join('|'));
  await page.locator(T + '.tree-move-here').nth(1).click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').join('|') + '/' + TESS.store.aliasesOf('Tau').length) === 'MAPT/0', 'MAPT an alias of Sleep');
  await page.click('.toast-action'); await wait(400);
  // a keyword out of its Concept
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Night', words: ['Owls'] }])));
  await page.click(TB + '.tree-tool-edit'); await wait(150); await page.click(TB + '.tree-tool-edit'); await wait(200);   // (drawn again)
  await moverOf('kw', 'Tau').click(); await wait(250);
  ok((await moves()).join('|') === 'Move Tau here@Sleep|Move Tau here@Rest|Move Tau here@Sleep|Move Tau here@Night|Move Tau here@Owls|In no Concept@Strigiformes|Move Tau here@Strigiformes', 'Tau: a Concept, other Concepts, In no Concept, or under a keyword: ' + (await moves()).join('|'));
  await page.locator(T + '.tree-move-here').last().click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.join('|')) === 'Sleep' && (await lines()).indexOf('1 Tau 2') > (await lines()).indexOf('0 In no Concept'), 'Tau in no Concept now');
  await page.click('.toast-action'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts()[0].words.join('|')) === 'Tau|Sleep', 'Undo: back in Dementia');
  // ---- Back: stops moving, then ends edit mode
  await named('kw', 'Owls').click(); await wait(150);
  await moverOf('kw', 'Owls').click(); await wait(200);
  await page.evaluate(() => TESS.views.back()); await wait(250);
  ok(!(await page.$(T + '.tree-move-here')) && (await picked()).join('|') === 'Owls', 'Back: the move stops, Owls still chosen');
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
  // ---- Merge: two or more of one level; which name stays, or a new one
  const choose = async (cls, n) => { await page.locator(T + '.tree-' + cls, { hasText: new RegExp('^' + n + '$') }).first().click(); await wait(150); };
  await page.click(TB + '.tree-tool-edit'); await wait(150); await page.click(TB + '.tree-tool-edit'); await wait(200);   // (nothing chosen)
  ok(await page.isDisabled(TB + '.tree-tool-merge'), 'Merge: off with nothing chosen');
  await choose('kw', 'Owls'); await choose('alias', 'MAPT');
  ok(await page.isDisabled(TB + '.tree-tool-merge'), 'off for a keyword and an alias (two levels)');
  await choose('alias', 'MAPT'); await choose('kw', 'Bats');
  ok(!(await page.isDisabled(TB + '.tree-tool-merge')), 'on for two keywords');
  await page.click(TB + '.tree-tool-merge'); await wait(300);
  ok((await page.$$eval('.dialog .tree-merge-pick span', (n) => n.map((x) => x.textContent))).join('|') === 'Owls|Bats' && await page.isVisible('.dialog .tree-merge-new'), 'asked which stays, or a new name');
  await page.locator('.dialog .tree-merge-pick', { hasText: 'Bats' }).locator('input').check();
  await page.click('.dialog .btn-primary'); await wait(400);
  ok(await page.evaluate(() => !TESS.store.tagCounts().some((x) => x.tag === 'Owls') && TESS.store.aliasesOf('Bats').join('|') === 'Night birds|Strigiformes|Owls' && TESS.store.concepts().filter((c) => c.name === 'Night')[0].words.join('|') === 'Bats'),
    'Owls into Bats: Owls and its aliases are aliases of Bats, Night has Bats: ' + await page.evaluate(() => TESS.store.aliasesOf('Bats').join('|')));
  await page.click('.toast-action'); await wait(500);
  ok(await page.evaluate(() => TESS.store.tagCounts().some((x) => x.tag === 'Owls') && TESS.store.aliasesOf('Bats').length === 0), 'Undo: as before');
  // a new name: Concepts
  await choose('concept', 'Rest'); await choose('concept', 'Night');
  await page.click(TB + '.tree-tool-merge'); await wait(300);
  await page.fill('.dialog .tree-merge-new', 'calm');
  await page.click('.dialog .btn-primary'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|')) === 'Dementia:Tau,Sleep|Calm:Sleep,Owls', 'Rest and Night: one Concept, named Calm, with all their keywords: ' + await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|')));
  await page.click('.toast-action'); await wait(500);
  ok(await page.evaluate(() => TESS.store.concepts().map((c) => c.name).join('|')) === 'Dementia|Rest|Night', 'Undo: Rest and Night again');
  await page.click(TB + '.tree-tool-edit'); await wait(200);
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
  await wait(1500);
  const sc2 = await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop);   // (edit mode on: + Concept above, the name held kept in place)
  await page.click(TB + '.tree-tool-rename'); await wait(250);
  await page.evaluate(() => { document.querySelector('[data-test-scroller]').scrollTop += 90; }); await wait(100);   // (as the keyboard would)
  await page.keyboard.press('Escape'); await wait(900);
  ok(sc === 120 && sc2 >= 120 && await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop) === sc2, 'the box gone: back where it was');
  await page.click(TB + '.tree-tool-edit'); await wait(200);
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Dementia|Rest|Night', 'the Keywords subtab shows the same Concepts');
  // a keyword spelled as its Concept is the Concept itself: no leaf of its own name (deleting it took the Concept along)
  await page.evaluate(() => TESS.store.setConcepts(TESS.store.concepts().concat([{ name: 'Owls', words: ['Owls', 'Tau'] }])));
  await page.click('.tab[data-root=folders]'); await wait(200); await page.click('.tab[data-root=library]'); await wait(300);
  await page.click('.view-library .search-tabs [data-sub=tree]'); await wait(400);
  const ow = await page.$$eval(T + '.tree-line', (n) => n.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + l.textContent.replace(/\s*\(\d+\)/g, '').replace(/\d+$/, '')));
  const at = ow.indexOf('0 Owls');
  ok(at >= 0 && ow[at + 1] === '1 Tau' && ow.slice(at + 1).every((x) => x !== '1 Owls'), 'the Concept Owls: no leaf named Owls under it: ' + ow.join(' / '));
  // ---- + keyword under a chosen Concept: a thin box in place (no list to tick); the new keyword first in the Concept
  if (!(await page.$(T + '.tree-move'))) { await page.click(TB + '.tree-tool-edit'); await wait(250); }
  await page.locator(T + '.tree-concept', { hasText: /^Dementia$/ }).first().click(); await wait(250);
  await page.locator(T + '.tree-add', { hasText: /^keyword$/ }).nth(1).click(); await wait(300);   // (the first: + keyword in no Concept, at the top)
  ok(await page.$$eval(T + '.tree-add-box input', (n) => n.length === 1 && n[0].type === 'text') && !(await page.$(T + 'input[type=checkbox]')) && !(await page.$(T + '.tree-drop')), '+ keyword: one thin box, no list to tick');
  await page.keyboard.type('Plaque'); await page.keyboard.press('Enter'); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().filter((c) => c.name === 'Dementia')[0].words[0]) === 'Plaque', 'the new keyword first in Dementia');
  await page.keyboard.press('Escape'); await wait(200);
  await page.click(TB + '.tree-tool-edit'); await wait(250);
  // ---- leaving the tab and coming back: the subtab it was left on (kept while the app runs)
  await page.click('.tab[data-root=folders]'); await wait(400);
  await page.click('.tab[data-root=library]'); await wait(600);
  ok(await page.$eval('.view-library .search-tabs .is-on', (b) => b.getAttribute('data-sub')) === 'tree' && await page.isVisible(T + '.tree-line'), 'back to Search logic: still on Tree');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
