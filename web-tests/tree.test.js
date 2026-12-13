/*
 * Search logic, Tree (an experiment): Concepts, their keywords and their aliases as a tree joined by solid lines, the
 * name of each level written upwards over it; the keywords in no Concept at the end. A + at each level: a box that
 * stays after each one added (a Concept, an alias, a keyword for no Concept); a Concept's + keyword opens its list of
 * keywords, as on Keywords. A name held starts changing: bins show after the names (a bin strikes its name through;
 * what is struck through is deleted together, once confirmed) and a name tapped is renamed. Concepts are chips.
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
  const T = '.view-library .kw-tree ';
  // each line: how deep it is (the lines of the levels above pass by), then what it holds
  const lines = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + Array.from(l.children).map((x) => x.textContent.trim()).filter(Boolean).join(' ')));
  let t = await lines();
  ok(t.join('\n') === ['0 Dementia', '1 Tau', '2 MAPT', '2 alias', '1 keyword', '0 Rest', '1 Sleep alias', '1 keyword',
    '0 In no Concept', '1 Owls alias', '1 keyword', '0 Concept'].join('\n'), 'Concepts, their keywords, their aliases, as a tree:\n' + t.join('\n'));
  // the names of the four levels over them, written upwards, all standing on one line
  const head = await page.$$eval(T + '.tree-head-cell', (n) => n.map((c) => { const s = c.firstChild, r = s.getBoundingClientRect(); return { t: s.textContent, mode: getComputedStyle(s).writingMode, bottom: Math.round(r.bottom), tall: r.height > r.width, x: Math.round(c.getBoundingClientRect().left) }; }));
  ok(head.map((x) => x.t).join('|') === 'Search logic|Concepts|Keywords|Aliases', 'the four levels are named: ' + head.map((x) => x.t).join('|'));
  ok(head.every((x) => /vertical/.test(x.mode) && x.tall) && head.every((x) => x.bottom === head[0].bottom), 'written upwards, all four on one bottom line: ' + JSON.stringify(head));
  const geo = await page.evaluate((sel) => {
    const rows = Array.from(document.querySelectorAll(sel + '.tree-line')).map((l) => l.getBoundingClientRect());
    const cells = Array.from(document.querySelectorAll(sel + '.tree-cell'));
    const kw = document.querySelectorAll(sel + '.tree-line')[1];
    return { text: document.querySelector(sel).textContent,
      gaps: rows.slice(1).filter((r, i) => Math.abs(r.top - rows[i].bottom) > 0.5).length,
      solid: cells.every((c) => getComputedStyle(c, '::before').borderLeftStyle === 'solid'),
      full: cells.every((c) => Math.abs(c.getBoundingClientRect().height - c.parentNode.getBoundingClientRect().height) < 0.5),
      before: getComputedStyle(document.querySelector(sel + '.tree-concept'), '::before').content,
      heads: Array.from(document.querySelectorAll(sel + '.tree-head-cell')).map((c) => Math.round(c.getBoundingClientRect().left)),
      conceptAt: Math.round(document.querySelector(sel + '.tree-line .tree-name').getBoundingClientRect().left),
      kwAt: Math.round(kw.querySelector('.tree-name').getBoundingClientRect().left),
      bins: document.querySelectorAll(sel + '.tree-del').length,
      chip: ['.tree-concept', '.tree-kw', '.tree-alias'].map((c) => { const st = getComputedStyle(document.querySelector(sel + c)); return st.borderTopStyle + ' ' + st.borderTopWidth + ' ' + st.color; }) };
  }, T);
  ok(!/[\u2500-\u257f@]/.test(geo.text) && !/-{2}/.test(geo.text) && (geo.before === 'none' || geo.before === 'normal'), 'no @, no dashes, no drawn characters: ' + geo.before);
  ok(geo.solid && geo.full && geo.gaps === 0, 'solid lines, one piece from line to line: ' + JSON.stringify([geo.solid, geo.full, geo.gaps]));
  ok(Math.abs(geo.conceptAt - geo.heads[1]) <= 2 && geo.kwAt === geo.heads[2], 'each level under its name (a chip a little clear of its line): ' + JSON.stringify([geo.heads, geo.conceptAt, geo.kwAt]));
  ok(geo.bins === 0 && await page.isHidden('.view-library .tree-marks'), 'no bins until a name is held');
  ok(/^solid 1px rgb\(255, 255, 255\)$/.test(geo.chip[0]) && /^none 0px/.test(geo.chip[1]) && /^none 0px/.test(geo.chip[2]), 'a Concept is a chip with a white name; keywords and aliases are plain: ' + geo.chip.join(' | '));
  const typeIn = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Enter'); await wait(350); };
  const box = T + '.tree-add-box input';
  // an alias for Tau (the first +): the box stays for the next one, a line further down
  await page.locator(T + '.tree-add').first().click(); await wait(200);
  ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), box), 'a + becomes a box, ready to type in');
  await typeIn('Tubulin associated unit');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit', 'an alias added in place');
  t = await lines();
  ok(t[3] === '2 Tubulin associated unit' && await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && b.value === '' && b.closest('.tree-line') === document.querySelectorAll('.view-library .kw-tree .tree-line')[4]; }, box),
    'the box stays, empty, one line down, still typed in');
  await typeIn('Tau protein');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit|Tau protein' && await page.isVisible(box), 'a second one in the same go');
  await page.keyboard.press('Escape'); await wait(250);
  ok(!(await page.$(box)) && (await lines())[5] === '2 alias', 'Esc puts the box away: the + is back');
  // + keyword under Dementia: its list of keywords, as under its chip on Keywords
  await page.locator(T + '.tree-add', { hasText: 'keyword' }).first().click(); await wait(300);
  const drop = T + '.tree-drop.org-concept-drop ';
  const shown = () => page.$$eval(drop + '.concept-drop-row', (n) => n.filter((r) => !r.hidden).map((r) => (r.querySelector('input').checked ? '+' : '-') + r.querySelector('.concept-drop-word').textContent));
  ok((await shown()).join('|') === '+Tau' && !(await page.$(drop + '.org-drop-delete')), 'the list opens with the keywords it has, ticked: ' + (await shown()).join('|'));
  await page.fill(drop + '.concept-drop-add input', 'ow'); await wait(150);
  const two = (await shown()).join('|');
  await page.fill(drop + '.concept-drop-add input', 'owl'); await wait(150);
  ok(two === '+Tau' && (await shown()).join('|') === '+Tau|-Owls', 'your other keywords come with the third letter: ' + (await shown()).join('|'));
  await page.locator(drop + '.concept-drop-row', { hasText: 'Owls' }).locator('input').check();
  await page.fill(drop + '.concept-drop-add input', 'amyloid plaques'); await page.keyboard.press('Enter'); await wait(200);
  ok((await shown()).join('|') === '+Tau|+Owls|+Amyloid plaques', 'a new one typed is ticked too: ' + (await shown()).join('|'));
  await page.locator(drop + '.org-drop-buttons .btn-primary').click(); await wait(450);
  const st = await page.evaluate(() => ({ c: TESS.store.concepts()[0].words.join('|'), k: TESS.store.tagCounts().map((x) => x.tag) }));
  ok(st.c === 'Tau|Owls|Amyloid plaques' && st.k.indexOf('Amyloid plaques') >= 0 && !(await page.$(drop)), 'saved: yours and a new one that becomes yours: ' + st.c);
  ok((await lines()).indexOf('0 In no Concept') < 0, 'no keyword left outside a Concept: that branch goes');
  // a new Concept (the last +): it starts with a keyword of its own name; several in one go
  await page.locator(T + '.tree-add').last().click(); await wait(200);
  await typeIn('imaging'); await typeIn('genetics'); await typeIn('IMAGING');
  const cs = await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).slice(2).join('|'));
  ok(cs === 'Imaging:Imaging|Genetics:Genetics' && await page.inputValue(box) === 'IMAGING', 'two new Concepts in one go; a name taken stays in the box: ' + cs);
  await page.click(T + '.tree-add-box .org-kw-no'); await wait(250);
  t = await lines();
  ok(!(await page.$(box)) && t.indexOf('0 Imaging') >= 0 && t[t.length - 1] === '0 Concept', 'the cross puts the box away; the + is last again');
  // the red bins: struck through first, nothing deleted yet
  const named = (name) => page.locator(T + '.tree-name', { hasText: new RegExp('^' + name + '$') }).first();
  const del = (name) => page.locator(T + '.tree-line', { has: page.locator('.tree-name', { hasText: new RegExp('^' + name + '$') }) }).first().locator('.tree-del').click();
  const hold = async (name) => { await named(name).dispatchEvent('contextmenu'); await wait(250); };
  const binsOk = () => page.evaluate((sel) => { const b = Array.from(document.querySelectorAll(sel + '.tree-del')); return b.length === document.querySelectorAll(sel + '.tree-name:not(.tree-none)').length && b.every((x) => x.previousElementSibling && x.previousElementSibling.classList.contains('tree-name') && x.getBoundingClientRect().left >= x.previousElementSibling.getBoundingClientRect().right - 0.5); }, T);
  // a tap on a name does nothing by itself
  await named('MAPT').click(); await wait(200);
  ok(!(await page.$(T + '.tree-rename-box')) && !(await page.$(T + '.tree-del')), 'a name tapped: nothing, until one is held');
  // a real hold (the finger stays down): changing starts with that name struck through, and the lift does not count as a tap
  const pt = await named('MAPT').boundingBox();
  await page.mouse.move(pt.x + 5, pt.y + 5); await page.mouse.down(); await wait(650);
  const heldNow = await page.$$eval(T + '.tree-name.is-marked', (n) => n.map((x) => x.textContent).join('|'));
  await page.mouse.up(); await wait(300);
  ok(heldNow === 'MAPT' && !(await page.$(T + '.tree-rename-box')) && await page.isVisible('.view-library .tree-marks'), 'held: changing starts, that name struck through (not renamed by the lift): ' + heldNow);
  const struck = () => page.$$eval(T + '.tree-name.is-marked', (n) => n.map((x) => x.textContent + (/line-through/.test(getComputedStyle(x).textDecorationLine) ? '' : '?')));
  ok(await binsOk(), 'now a bin for every Concept, keyword and alias, after its name');
  await del('Rest'); await wait(200); await del('Owls'); await wait(200);
  ok((await struck()).join('|') === 'Owls|MAPT|Rest' || (await struck()).sort().join('|') === 'MAPT|Owls|Rest', 'struck through: ' + (await struck()).join('|'));
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').indexOf('MAPT') >= 0 && TESS.store.concepts().length === 4) && (await page.textContent('.view-library .tree-marks-go')) === 'Delete 3', 'nothing deleted yet; one button for all three');
  await del('Rest'); await wait(200);
  ok((await struck()).length === 2 && (await page.textContent('.view-library .tree-marks-go')) === 'Delete 2', 'the bin again: kept after all');
  await del('Rest'); await wait(200);
  await page.click('.view-library .tree-marks-go'); await wait(300);
  const said = await page.textContent('.dialog');
  ok(/1 Concept \(Rest\)/.test(said) && /Owls from Dementia/.test(said) && /1 alias \(MAPT\)/.test(said), 'one question for all of it: ' + said);
  await page.click('.dialog .btn-danger'); await wait(500);
  const s2 = await page.evaluate(() => ({ a: TESS.store.aliasesOf('Tau').join('|'), c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|'), k: TESS.store.tagCounts().map((x) => x.tag).sort().join('|') }));
  ok(s2.a === 'Tubulin associated unit|Tau protein' && s2.c === 'Dementia:Tau,Amyloid plaques|Imaging:Imaging|Genetics:Genetics', 'deleted together: the alias, the Concept, the keyword out of its Concept: ' + JSON.stringify(s2));
  ok(/Owls/.test(s2.k) && /Sleep/.test(s2.k), 'the keywords themselves stay: ' + s2.k);
  t = await lines();
  const none = t.indexOf('0 In no Concept');
  ok(none > 0 && t.slice(none).filter((x) => /^1 (Owls|Sleep) alias$/.test(x)).length === 2 && await page.isHidden('.view-library .tree-marks') && !(await page.$(T + '.tree-del')), 'and are in no Concept now; changing is over, the bins gone:\n' + t.slice(none).join('\n'));
  // a keyword in no Concept: deleted for good, also from its papers; a Concept left with no keyword goes too
  await hold('Owls');
  await page.locator(T + '.tree-line', { has: page.locator('.tree-kw', { hasText: /^Genetics$/ }) }).locator('.tree-del').click(); await wait(200);
  await page.click('.view-library .tree-marks-go'); await wait(300);
  const said2 = await page.textContent('.dialog');
  ok(/also from its papers/.test(said2) && /Genetics has no keyword left and goes too/.test(said2), 'told what goes: ' + said2);
  await page.click('.dialog .btn-danger'); await wait(500);
  const s3 = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name).join('|'), k: TESS.store.tagCounts().map((x) => x.tag).sort().join('|'), p: TESS.store.all({})[0].tags.join('|') }));
  ok(s3.c === 'Dementia|Imaging' && !/Owls/.test(s3.k) && /Genetics/.test(s3.k) && s3.p === 'Tau|Sleep', 'done: ' + JSON.stringify(s3));
  // a keyword with no alias: its + alias is after it, on its line; with the first alias the box moves to a leaf under it
  t = await lines();
  ok(t.indexOf('1 Sleep alias') >= 0 && t[t.indexOf('1 Sleep alias') + 1].charAt(0) !== '2', 'no alias yet: + alias after the keyword, no leaf for it');
  await page.locator(T + '.tree-line', { has: page.locator('.tree-kw', { hasText: /^Sleep$/ }) }).locator('.tree-add').click(); await wait(200);
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && !!b.closest('.tree-line').querySelector('.tree-kw'); }, box), 'its box opens on the keyword\u2019s line');
  await typeIn('Slumber');
  t = await lines();
  const at = t.indexOf('1 Sleep');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').join('|')) === 'Slumber' && at >= 0 && t[at + 1] === '2 Slumber' && t[at + 2].charAt(0) === '2' && await page.evaluate((s) => document.activeElement === document.querySelector(s), box),
    'the first alias under it, the box a leaf after it, still typed in:\n' + t.slice(at, at + 3).join('\n'));
  await page.keyboard.press('Escape'); await wait(250);
  ok((await lines())[at + 2] === '2 alias', 'put away: + alias is the last leaf now');
  // while changing, a name tapped is renamed: a keyword everywhere (its papers, its Concepts, its aliases)
  await hold('Sleep');
  await del('Sleep'); await wait(200);   // (held: struck through; its bin: kept again)
  ok(!(await struck()).length && await binsOk(), 'changing, nothing struck through');
  const rbox = T + '.tree-rename-box input';
  await named('Tau').click(); await wait(250);
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && b.value === 'Tau'; }, rbox), 'a name tapped: a box with the name, to change it');
  await page.fill(rbox, 'tau tangles'); await page.keyboard.press('Enter'); await wait(400);
  const r1 = await page.evaluate(() => ({ c: TESS.store.concepts()[0].words.join('|'), p: TESS.store.all({})[0].tags.join('|'), a: TESS.store.aliasesOf('Tau tangles').join('|'), k: TESS.store.tagCounts().map((x) => x.tag).join('|') }));
  ok(r1.c === 'Tau tangles|Amyloid plaques' && r1.p === 'Tau tangles|Sleep' && r1.a === 'Tubulin associated unit|Tau protein' && !/(^|\|)Tau(\||$)/.test(r1.k) && !(await page.$(rbox)), 'a keyword renamed, with its papers, its Concept and its aliases: ' + JSON.stringify(r1));
  // a name another keyword has: not renamed, the box stays
  await named('Sleep').click(); await wait(250);
  await page.fill(rbox, 'imaging'); await page.keyboard.press('Enter'); await wait(300);
  ok(await page.isVisible(rbox) && /Sleep/.test(await page.evaluate(() => TESS.store.tagCounts().map((x) => x.tag).join('|'))), 'a name taken: not renamed, the box stays');
  await page.keyboard.press('Escape'); await wait(250);
  ok(!(await page.$(rbox)) && await named('Sleep').isVisible(), 'Esc: the name as it was');
  // a Concept (its name becomes a keyword too) and an alias
  await named('Dementia').click(); await wait(250);
  await page.fill(rbox, 'neurodegeneration'); await page.keyboard.press('Enter'); await wait(400);
  await named('Slumber').click(); await wait(250);
  await page.fill(rbox, 'Nap'); await page.click(T + '.tree-rename-box .org-kw-ok'); await wait(400);
  const r2 = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|'), a: TESS.store.aliasesOf('Sleep').join('|'), k: TESS.store.tagCounts().map((x) => x.tag).join('|') }));
  ok(r2.c === 'Neurodegeneration:Tau tangles,Amyloid plaques|Imaging:Imaging' && r2.a === 'Nap' && /Neurodegeneration/.test(r2.k), 'a Concept and an alias renamed: ' + JSON.stringify(r2));
  // Done: changing ends, nothing struck through, nothing deleted
  await del('Sleep'); await wait(200);
  await page.click('.view-library .tree-marks-keep'); await wait(250);
  ok(!(await struck()).length && await page.isHidden('.view-library .tree-marks') && !(await page.$(T + '.tree-del')) && /Sleep/.test(await page.evaluate(() => TESS.store.tagCounts().map((x) => x.tag).join('|'))), 'Done: the bins go, nothing struck through, nothing deleted');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  // back on Keywords: what the tree made is there
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Neurodegeneration|Imaging', 'the Keywords subtab shows the same Concepts');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
