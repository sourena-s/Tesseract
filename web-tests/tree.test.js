/*
 * Search logic, Tree (an experiment): + Concept first, then Concepts, their keywords and their aliases as a tree
 * joined by solid lines, the name of each level written upwards over it; the keywords in no Concept at the end. A + at
 * each level: a box that stays after each one added; a Concept's + keyword opens its list of keywords, as on Keywords.
 * A name held is chosen (a grey chip): a pen and a bin show after every name, a tap chooses more, the bin beside the
 * search box deletes all that are chosen. Not choosing, a tap folds a branch. Concepts: white and bold, no chip.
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
  const TOOLS = '.view-library .ribbon .tree-sel-tools';
  // each line: how deep it is (the lines of the levels above pass by), then what it holds
  const lines = () => page.$$eval(T + '.tree-line', (n) => n.map((l) => (l.querySelectorAll('.tree-cell').length - 1) + ' ' + Array.from(l.children).map((x) => x.textContent.trim()).filter(Boolean).join(' ')));
  let t = await lines();
  ok(t.join('\n') === ['0 Concept', '0 Dementia', '1 Tau', '2 MAPT', '2 alias', '1 keyword', '0 Rest', '1 Sleep alias', '1 keyword',
    '0 In no Concept', '1 Owls alias', '1 keyword'].join('\n'), '+ Concept first, then Concepts, keywords, aliases:\n' + t.join('\n'));
  ok(await page.$$eval(T + '.tree-line', (n) => { const i = n.findIndex((l) => /In no Concept/.test(l.textContent)); return n.slice(i + 1).every((l) => l.querySelector('.tree-cell').classList.contains('is-blank')) && n[i].querySelector('.tree-cell').classList.contains('is-end'); }),
    'the line of the top level ends at the last branch');
  // the names of the four levels over them, written upwards, all standing on one line
  const head = await page.$$eval(T + '.tree-head-cell', (n) => n.map((c) => { const s = c.firstChild, r = s.getBoundingClientRect(); return { t: s.textContent, mode: getComputedStyle(s).writingMode, bottom: Math.round(r.bottom), tall: r.height > r.width }; }));
  ok(head.map((x) => x.t).join('|') === 'Categories|Concepts|Keywords|Aliases', 'the four levels are named: ' + head.map((x) => x.t).join('|'));
  ok(head.every((x) => /vertical/.test(x.mode) && x.tall) && head.slice(1).every((x, i) => x.bottom - head[i].bottom === 16), 'written upwards, each a step lower than the one before (a stair): ' + JSON.stringify(head));
  const geo = await page.evaluate((sel) => {
    const rows = Array.from(document.querySelectorAll(sel + '.tree-line')).map((l) => l.getBoundingClientRect());
    const cells = Array.from(document.querySelectorAll(sel + '.tree-cell:not(.is-blank)'));
    const kw = Array.from(document.querySelectorAll(sel + '.tree-line')).find((l) => l.querySelector('.tree-kw'));
    const cs = getComputedStyle(document.querySelector(sel + '.tree-concept'));
    return { text: document.querySelector(sel).textContent,
      gaps: rows.slice(1).filter((r, i) => Math.abs(r.top - rows[i].bottom) > 0.5).length,
      solid: cells.every((c) => getComputedStyle(c, '::before').borderLeftStyle === 'solid'),
      full: cells.every((c) => Math.abs(c.getBoundingClientRect().height - c.parentNode.getBoundingClientRect().height) < 0.5),
      heads: Array.from(document.querySelectorAll(sel + '.tree-head-cell')).map((c) => Math.round(c.getBoundingClientRect().left)),
      conceptAt: Math.round(document.querySelector(sel + '.tree-concept').getBoundingClientRect().left),
      kwAt: Math.round(kw.querySelector('.tree-name').getBoundingClientRect().left),
      concept: [cs.color, cs.fontWeight, cs.borderTopColor, cs.backgroundColor].join(' / ') };
  }, T);
  ok(!/[\u2500-\u257f@]/.test(geo.text) && !/-{2}/.test(geo.text), 'no @, no dashes, no drawn characters');
  ok(geo.solid && geo.full && geo.gaps === 0, 'solid lines, one piece from line to line: ' + JSON.stringify([geo.solid, geo.full, geo.gaps]));
  ok(geo.conceptAt === geo.heads[1] && geo.kwAt === geo.heads[2], 'each level under its name: ' + JSON.stringify([geo.heads, geo.conceptAt, geo.kwAt]));
  ok(geo.concept === 'rgb(255, 255, 255) / 700 / rgba(0, 0, 0, 0) / rgba(0, 0, 0, 0)', 'a Concept: white and bold, no chip: ' + geo.concept);
  ok(!(await page.$(T + '.tree-act')) && await page.isHidden(TOOLS), 'no pens or bins, nothing beside the search box, until a name is held');
  const typeIn = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Enter'); await wait(350); };
  const box = T + '.tree-add-box input';
  // an alias for Tau: the box stays for the next one, a line further down
  await page.locator(T + '.tree-add', { hasText: 'alias' }).first().click(); await wait(200);
  ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), box), 'a + becomes a box, ready to type in');
  await typeIn('Tubulin associated unit');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit', 'an alias added in place');
  t = await lines();
  ok(t[4] === '2 Tubulin associated unit' && await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && b.value === '' && b.closest('.tree-line') === document.querySelectorAll('.view-library .kw-tree .tree-line')[5]; }, box),
    'the box stays, empty, one line down, still typed in');
  await typeIn('Tau protein');
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').join('|')) === 'MAPT|Tubulin associated unit|Tau protein' && await page.isVisible(box), 'a second one in the same go');
  await page.keyboard.press('Escape'); await wait(250);
  ok(!(await page.$(box)) && (await lines())[6] === '2 alias', 'Esc puts the box away: the + is back');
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
  // new Concepts (the first +): each starts with a keyword of its own name; several in one go
  await page.locator(T + '.tree-add').first().click(); await wait(200);
  await typeIn('imaging'); await typeIn('genetics'); await typeIn('IMAGING');
  const cs = await page.evaluate(() => TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).slice(2).join('|'));
  ok(cs === 'Imaging:Imaging|Genetics:Genetics' && await page.inputValue(box) === 'IMAGING', 'two new Concepts in one go; a name taken stays in the box: ' + cs);
  await page.click(T + '.tree-add-box .org-kw-no'); await wait(250);
  t = await lines();
  ok(!(await page.$(box)) && t.indexOf('0 Imaging') >= 0 && t[0] === '0 Concept', 'the cross puts the box away; the + is first again');

  // ---- choosing
  const named = (name) => page.locator(T + '.tree-name', { hasText: new RegExp('^' + name + '(\\d+)?$') }).first();
  const lineOf = (name) => page.locator(T + '.tree-line', { has: page.locator('.tree-name', { hasText: new RegExp('^' + name + '$') }) }).first();
  const hold = async (name) => { await named(name).dispatchEvent('contextmenu'); await wait(250); };
  const picked = () => page.$$eval(T + '.tree-name.is-chosen', (n) => n.map((x) => x.textContent));
  const actsOk = () => page.evaluate((sel) => { const a = Array.from(document.querySelectorAll(sel + '.tree-acts')); return a.length === document.querySelectorAll(sel + '.tree-name:not(.tree-none)').length && a.every((x) => x.previousElementSibling && x.previousElementSibling.classList.contains('tree-name') && x.querySelector('.tree-ren') && x.querySelector('.tree-del') && x.querySelector('.tree-ren').getBoundingClientRect().left < x.querySelector('.tree-del').getBoundingClientRect().left); }, T);
  // a real hold (the finger stays down): chosen, a grey chip; not deleted or struck, and the lift is not a tap
  const pt = await named('MAPT').boundingBox();
  await page.mouse.move(pt.x + 5, pt.y + 5); await page.mouse.down(); await wait(650);
  const heldNow = (await picked()).join('|');
  await page.mouse.up(); await wait(300);
  const chip = await named('MAPT').evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderTopColor, s.textDecorationLine].join(' / '); });
  ok(heldNow === 'MAPT' && (await picked()).join('|') === 'MAPT' && !/line-through/.test(chip) && !/rgba\(0, 0, 0, 0\) \/ rgba\(0, 0, 0, 0\)/.test(chip), 'held: chosen, a grey chip round it, nothing struck: ' + heldNow + ' ' + chip);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Tau').indexOf('MAPT') >= 0), 'nothing deleted by a hold');
  ok(await actsOk(), 'a pen and a bin after every name, the pen first');
  ok(await page.isVisible(TOOLS + ' .tree-sel-delete'), 'a bin beside the search box');
  // taps choose more, or let one go
  await named('Rest').click(); await wait(200); await named('Owls').click(); await wait(200);
  ok((await picked()).sort().join('|') === 'MAPT|Owls|Rest', 'a tap chooses more: ' + (await picked()).join('|'));
  await named('Rest').click(); await wait(200);
  ok((await picked()).sort().join('|') === 'MAPT|Owls' && !(await page.$(T + '.tree-rename-box')), 'a tap again lets it go (no renaming by a tap)');
  await named('Rest').click(); await wait(200);
  await page.click(TOOLS + ' .tree-sel-delete'); await wait(300);
  const said = await page.textContent('.dialog');
  ok(/1 Concept \(Rest\)/.test(said) && /Owls from Dementia/.test(said) && /1 alias \(MAPT\)/.test(said), 'one question for all that are chosen: ' + said);
  await page.click('.dialog .btn-danger'); await wait(500);
  const s2 = await page.evaluate(() => ({ a: TESS.store.aliasesOf('Tau').join('|'), c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|'), k: TESS.store.tagCounts().map((x) => x.tag).sort().join('|') }));
  ok(s2.a === 'Tubulin associated unit|Tau protein' && s2.c === 'Dementia:Tau,Amyloid plaques|Imaging:Imaging|Genetics:Genetics', 'deleted together: the alias, the Concept, the keyword out of its Concept: ' + JSON.stringify(s2));
  ok(/Owls/.test(s2.k) && /Sleep/.test(s2.k), 'the keywords themselves stay: ' + s2.k);
  t = await lines();
  const none = t.indexOf('0 In no Concept');
  ok(none > 0 && t.slice(none).filter((x) => /^1 (Owls|Sleep) alias$/.test(x)).length === 2 && await page.isHidden(TOOLS) && !(await page.$(T + '.tree-act')), 'they are in no Concept now; nothing chosen, the pens and bins gone:\n' + t.slice(none).join('\n'));
  // a keyword in no Concept: deleted for good, also from its papers; a Concept left with no keyword goes too
  await hold('Owls');
  await page.locator(T + '.tree-kw', { hasText: /^Genetics$/ }).click(); await wait(200);
  await page.click(TOOLS + ' .tree-sel-delete'); await wait(300);
  const said2 = await page.textContent('.dialog');
  ok(/also from its papers/.test(said2) && /Genetics has no keyword left and goes too/.test(said2), 'told what goes: ' + said2);
  await page.click('.dialog .btn-danger'); await wait(500);
  const s3 = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name).join('|'), k: TESS.store.tagCounts().map((x) => x.tag).sort().join('|'), p: TESS.store.all({})[0].tags.join('|') }));
  ok(s3.c === 'Dementia|Imaging' && !/Owls/.test(s3.k) && /Genetics/.test(s3.k) && s3.p === 'Tau|Sleep', 'done: ' + JSON.stringify(s3));
  // the pen: a box in place to rename (a keyword everywhere: its papers, its Concepts, its aliases)
  await hold('Sleep');
  const rbox = T + '.tree-rename-box input';
  await lineOf('Tau').locator('.tree-ren').click(); await wait(250);
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return !!b && document.activeElement === b && b.value === 'Tau'; }, rbox), 'the pen: a box with the name, to change it');
  await page.fill(rbox, 'tau tangles'); await page.keyboard.press('Enter'); await wait(400);
  const r1 = await page.evaluate(() => ({ c: TESS.store.concepts()[0].words.join('|'), p: TESS.store.all({})[0].tags.join('|'), a: TESS.store.aliasesOf('Tau tangles').join('|'), k: TESS.store.tagCounts().map((x) => x.tag).join('|') }));
  ok(r1.c === 'Tau tangles|Amyloid plaques' && r1.p === 'Tau tangles|Sleep' && r1.a === 'Tubulin associated unit|Tau protein' && !/(^|\|)Tau(\||$)/.test(r1.k) && !(await page.$(rbox)), 'a keyword renamed, with its papers, its Concept and its aliases: ' + JSON.stringify(r1));
  ok((await picked()).join('|') === 'Sleep', 'still choosing, Sleep still chosen');
  // a name another keyword has: not renamed, the box stays
  await lineOf('Sleep').locator('.tree-ren').click(); await wait(250);
  await page.fill(rbox, 'imaging'); await page.keyboard.press('Enter'); await wait(300);
  ok(await page.isVisible(rbox) && /Sleep/.test(await page.evaluate(() => TESS.store.tagCounts().map((x) => x.tag).join('|'))), 'a name taken: not renamed, the box stays');
  await page.keyboard.press('Escape'); await wait(250);
  ok(!(await page.$(rbox)) && await named('Sleep').isVisible(), 'Esc: the name as it was');
  // a Concept (its name becomes a keyword too) and an alias
  await lineOf('Dementia').locator('.tree-ren').click(); await wait(250);
  await page.fill(rbox, 'neurodegeneration'); await page.keyboard.press('Enter'); await wait(400);
  await lineOf('Sleep').locator('.tree-add').click(); await wait(200);   // (Sleep has no alias now: + alias on its line)
  await typeIn('Slumber'); await page.keyboard.press('Escape'); await wait(250);
  await lineOf('Slumber').locator('.tree-ren').click(); await wait(250);
  await page.fill(rbox, 'Nap'); await page.click(T + '.tree-rename-box .org-kw-ok'); await wait(400);
  const r2 = await page.evaluate(() => ({ c: TESS.store.concepts().map((c) => c.name + ':' + c.words.join(',')).join('|'), a: TESS.store.aliasesOf('Sleep').join('|'), k: TESS.store.tagCounts().map((x) => x.tag).join('|') }));
  ok(r2.c === 'Neurodegeneration:Tau tangles,Amyloid plaques|Imaging:Imaging' && r2.a === 'Nap' && /Neurodegeneration/.test(r2.k), 'a Concept and an alias renamed: ' + JSON.stringify(r2));
  // a name's own bin: that one only, the others stay chosen
  await lineOf('Nap').locator('.tree-del').click(); await wait(300);
  ok(/1 alias \(Nap\)/.test(await page.textContent('.dialog')) && !/Sleep/.test(await page.textContent('.dialog')), 'its own bin: a question for it alone');
  await page.click('.dialog .btn-danger'); await wait(400);
  ok(await page.evaluate(() => TESS.store.aliasesOf('Sleep').length === 0) && (await picked()).join('|') === 'Sleep', 'that one deleted, Sleep still chosen');
  // the last one let go: choosing ends
  await named('Sleep').click(); await wait(250);
  ok(!(await picked()).length && await page.isHidden(TOOLS) && !(await page.$(T + '.tree-act')), 'nothing chosen: the pens and bins go');
  // ---- folding (not choosing): a tap on a branch folds what hangs under it
  const n0 = (await lines()).length;
  await named('Neurodegeneration').click(); await wait(250);
  t = await lines();
  ok(t.indexOf('0 Neurodegeneration2') >= 0 && t[t.indexOf('0 Neurodegeneration2') + 1] === '0 Imaging', 'a Concept tapped: folded, with how many keywords: ' + t.join(' / '));
  await named('Neurodegeneration').click(); await wait(250);
  ok((await lines()).length === n0, 'tapped again: open');
  await named('Tau tangles').click(); await wait(250);
  t = await lines();
  ok(t.length === n0 - 3 && t.indexOf('1 Tau tangles2') >= 0 && t[t.indexOf('1 Tau tangles2') + 1] === '1 Amyloid plaques alias', 'a keyword with aliases folds them: ' + t.join(' / '));
  await named('Tau tangles').click(); await wait(250);
  await named('Imaging').click(); await wait(250);   // (in no Concept: Sleep)
  await page.locator(T + '.tree-none').click(); await wait(250);
  t = await lines();
  ok(t[t.length - 1] === '0 In no Concept3' && t.indexOf('0 Imaging1') >= 0, 'In no Concept folds too: ' + t.slice(-3).join(' / '));
  await page.locator(T + '.tree-none').click(); await wait(250); await named('Imaging').click(); await wait(250);
  ok((await lines()).length === n0, 'all open again');
  // the level names: in the type of what they name; a tap folds that level all through the tree
  const heads = await page.$$eval(T + '.tree-head-cell', (n) => n.map((c) => { const s = getComputedStyle(c.firstChild); return c.tagName + ' ' + s.color + ' ' + s.fontWeight + ' ' + s.fontStyle; }));
  ok(/^BUTTON .* 700 normal$/.test(heads[1]) && /rgb\(255, 255, 255\)/.test(heads[1]) && heads[2] !== heads[1] && /^BUTTON .* 400 normal$/.test(heads[2]) && /^SPAN .* italic$/.test(heads[3]), 'Concepts white and bold, Keywords in blue, Aliases grey italic: ' + heads.join(' | '));
  await page.click(T + '.tree-head-cell.is-concepts'); await wait(250);
  t = await lines();
  ok(t.join('|') === '0 Concept|0 Neurodegeneration2|0 Imaging1|0 In no Concept3', 'Concepts tapped: every Concept folded: ' + t.join(' / '));
  await page.click(T + '.tree-head-cell.is-concepts'); await wait(250);
  ok((await lines()).length === n0, 'tapped again: all open');
  await page.click(T + '.tree-head-cell.is-keywords'); await wait(250);
  t = await lines();
  ok(t.length === n0 - 3 && t.indexOf('1 Tau tangles2') >= 0 && t.indexOf('0 Neurodegeneration') >= 0, 'Keywords tapped: every keyword\u2019s aliases folded, the Concepts open');
  await page.click(T + '.tree-head-cell.is-root'); await wait(250);
  t = await lines();
  ok(t.length === 4, 'Categories tapped: everything folded: ' + t.join(' / '));
  await page.click(T + '.tree-head-cell.is-root'); await wait(250);
  ok((await lines()).length === n0, 'and all open again');
  // ---- typing: the screen goes back to where it was when the box was opened
  await wait(1500);   // (the screen is no longer being kept from the last drawing)
  const sc = await page.evaluate((sel) => {
    document.querySelector('.view-library .tree-form').style.paddingBottom = '1600px';
    let x = document.querySelector(sel).parentNode;
    while (x && x !== document.body && !/(auto|scroll)/.test(getComputedStyle(x).overflowY)) x = x.parentNode;
    x.setAttribute('data-test-scroller', '1');
    x.scrollTop = 120;
    return x.scrollTop;
  }, T);
  await hold('Sleep');
  await lineOf('Imaging').locator('.tree-ren').click(); await wait(250);
  await page.evaluate(() => { document.querySelector('[data-test-scroller]').scrollTop += 90; }); await wait(100);   // (as the keyboard would)
  await page.keyboard.press('Escape'); await wait(900);
  ok(sc === 120 && await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop) === 120, 'the box gone: back where it was');
  await named('Sleep').click(); await wait(200);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  // back on Keywords: what the tree made is there
  await page.click('.view-library .search-tabs [data-sub=concepts]'); await wait(500);
  ok((await page.$$eval('.view-library .concept-cloud .concept-name', (n) => n.map((c) => c.textContent))).join('|') === 'Neurodegeneration|Imaging', 'the Keywords subtab shows the same Concepts');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('tree: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
