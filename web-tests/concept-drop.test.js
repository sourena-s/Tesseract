/*
 * Search logic, Keywords: a Concept's list in place, and the screen staying where it is.
 * - The list shows the Concept's own keywords; your others come once three letters are typed in its box (found by
 *   name or alias, with each key). A keyword typed there that is not yours yet becomes one when the Concept is saved.
 * - Opening and closing a list, saving it, adding a keyword in place (also when the keyboard leaves afterwards) and
 *   typing in a find box do not move the screen.
 * Run: node web-tests/concept-drop.test.js   (needs Playwright)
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
    const refs = [M.normalizeRef({ type: 'article', title: 'Plaques', doi: '10.4444/c1', tags: ['Alzheimer disease', 'Tau', 'Sleep', 'Microglia', 'MRI'] })];
    for (let i = 0; i < 120; i++) refs.push(M.normalizeRef({ type: 'article', title: 'Paper ' + i, doi: '10.4444/k' + i, tags: ['Keyword number ' + i] }));
    S.importRefs(refs);
    S.addAliases('Alzheimer disease', ['Senile dementia']);
    const cs = [{ name: 'Dementia', words: ['Alzheimer disease', 'Tau'] }];
    for (let j = 0; j < 12; j++) cs.push({ name: 'Group ' + j, words: ['Keyword number ' + j] });
    S.setConcepts(cs);
  });
  await page.click('.tab[data-root=library]'); await wait(300);
  await page.evaluate(() => { const b = document.querySelector('.search-tabs [data-sub=concepts]'); if (!b.classList.contains('is-on')) b.click(); }); await wait(500);

  const drop = '.view-library .org-concept-drop';
  const chipC = (t) => page.locator('.view-library .concept-cloud > .concept-chip', { hasText: new RegExp('^\\d+\\s*' + t + '$') });
  const shown = () => page.$$eval(drop + ' .concept-drop-row', (n) => n.filter((r) => !r.hidden).map((r) => r.querySelector('.concept-drop-word').textContent + (r.querySelector('input').checked ? '*' : '')));
  const hint = () => page.$eval(drop + ' .concept-drop-hint', (p) => p.hidden ? '' : p.textContent);
  const box = drop + ' .concept-drop-add input';
  // in the page: where the screen is, and where an element is on it
  await page.evaluate(() => {
    window.__sc = () => { for (let x = document.querySelector('.view-library .org-form'); x && x.nodeType === 1; x = x.parentNode) { if (/(auto|scroll)/.test(getComputedStyle(x).overflowY)) return x; } return document.scrollingElement; };
    window.__y = (sel, text) => { const el = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.replace(/^\d+\s*/, '') === text); return el ? Math.round(el.getBoundingClientRect().top) : null; };
    window.__bring = (sel, text, y) => { const el = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.replace(/^\d+\s*/, '') === text); window.__sc().scrollTop += el.getBoundingClientRect().top - y; };
  });
  const y = (sel, text) => page.evaluate(([s, t]) => window.__y(s, t), [sel, text]);
  const bring = (sel, text, at) => page.evaluate(([s, t, a]) => window.__bring(s, t, a), [sel, text, at]);
  const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 3;

  // ---- the list: the Concept's own keywords; the others from three letters on
  await chipC('Dementia').click(); await wait(300);
  ok((await shown()).join('|') === 'Alzheimer disease*|Tau*', 'opened: only its own keywords, ticked: ' + (await shown()));
  ok(await hint() === '', 'no line about how to find the others');
  ok(await page.evaluate(() => !document.activeElement || document.activeElement.tagName !== 'INPUT'), 'no box takes the focus (an existing Concept)');
  await page.fill(box, 'sl'); await wait(120);
  ok((await shown()).length === 2, 'two letters: nothing more yet');
  await page.type(box, 'e'); await wait(120);
  ok((await shown()).join('|') === 'Alzheimer disease*|Tau*|Sleep', 'three letters: the keyword that has them: ' + (await shown()));
  ok(await hint() === '', 'the line goes when something is found');
  await page.fill(box, 'keyword number 11'); await wait(120);
  ok((await shown()).slice(2).sort().join('|') === 'Keyword number 11|Keyword number 110|Keyword number 111|Keyword number 112|Keyword number 113|Keyword number 114|Keyword number 115|Keyword number 116|Keyword number 117|Keyword number 118|Keyword number 119',
    'with each key, those that still have it: ' + (await shown()).slice(2).length);
  ok(await page.evaluate(() => { const l = document.querySelector('.org-concept-drop .concept-drop-list'), r = [...l.querySelectorAll('.concept-drop-row')].find((x) => !x.hidden && !x.querySelector('input').checked);
    const a = l.getBoundingClientRect(), b = r.getBoundingClientRect(); return b.top >= a.top - 1 && b.bottom <= a.bottom + 1; }), 'and the list moves to the first of them');
  // a keyword ticked stays; unticked again, it stays too (to tick it again)
  await page.fill(box, 'micro'); await wait(120);
  await page.locator(drop + ' .concept-drop-row:not([hidden])', { hasText: 'Microglia' }).locator('input').check(); await wait(100);
  await page.fill(box, ''); await wait(120);
  ok((await shown()).join('|') === 'Alzheimer disease*|Tau*|Microglia*', 'the box emptied: the others away, what was ticked stays: ' + (await shown()));
  await page.locator(drop + ' .concept-drop-row', { hasText: 'Tau' }).locator('input').uncheck(); await wait(100);
  await page.fill(box, 'xyzq'); await wait(120);
  ok((await shown()).join('|') === 'Alzheimer disease*|Tau|Microglia*', 'one of its own unticked: still listed: ' + (await shown()));
  ok(/No other keyword has that/.test(await hint()), 'nothing found: said, with what the tick does: ' + (await hint()));
  // an alias finds its keyword; typed and ticked, it is the keyword that is taken (not a new one)
  await page.fill(box, 'senile dem'); await wait(120);
  ok((await shown()).indexOf('Alzheimer disease*') >= 0 && (await shown()).length === 3 && await hint() === '', 'part of an alias: its keyword (here already ticked), no line');
  await page.fill(box, 'senile dementia'); await page.click(drop + ' .concept-drop-add .org-kw-ok'); await wait(150);
  ok((await shown()).join('|') === 'Alzheimer disease*|Tau|Microglia*', 'the tick on an alias: no new row, its keyword stays ticked: ' + (await shown()));
  // a keyword that is not yours yet: a row of its own, ticked; one of your keywords only once the Concept is saved
  await page.fill(box, 'synapse loss'); await page.keyboard.press('Enter'); await wait(150);
  ok((await shown()).indexOf('Synapse loss*') >= 0, 'a new keyword typed: ticked in the list, with a capital: ' + (await shown()));
  ok(!(await page.evaluate(() => TESS.store.tagCounts().some((t) => t.tag === 'Synapse loss'))), 'not among your keywords before the Concept is saved');
  await page.locator(drop + ' button', { hasText: 'Cancel' }).click(); await wait(250);
  ok(!(await page.evaluate(() => TESS.store.tagCounts().some((t) => t.tag === 'Synapse loss'))) && await page.evaluate(() => TESS.store.concepts()[0].words.join('|')) === 'Alzheimer disease|Tau', 'Cancel: nothing kept');
  await chipC('Dementia').click(); await wait(300);
  await page.fill(box, 'synapse loss'); await page.keyboard.press('Enter'); await wait(150);
  await page.locator(drop + ' .btn-primary').click(); await wait(400);
  const after = await page.evaluate(() => ({ words: TESS.store.concepts().filter((c) => c.name === 'Dementia')[0].words, kw: TESS.store.tagCounts().filter((t) => t.tag === 'Synapse loss').map((t) => t.count) }));
  ok(after.words.indexOf('Synapse loss') >= 0 && after.kw.join() === '0', 'saved: in the Concept, and one of your keywords (no paper has it yet): ' + JSON.stringify(after));
  ok(await page.locator('.view-library .org-cloud > .label-chip', { hasText: /^Synapse loss$/ }).count() === 1, 'and among the keyword chips');
  ok(!(await page.evaluate(() => TESS.store.tagCounts().some((t) => /senile/i.test(t.tag)))), 'the alias did not become a keyword');

  // ---- a new Concept: named in place, then straight to the box that finds its keywords
  await page.click('.view-library .org-new-concept'); await wait(200);
  await page.fill('.view-library .org-new-concept-box input', 'Rest'); await page.keyboard.press('Enter'); await wait(300);
  ok((await shown()).length === 0 && await page.evaluate((b) => document.activeElement === document.querySelector(b), box), 'a new Concept: an empty list, and its box has the focus');
  await page.keyboard.type('slee'); await wait(150);
  await page.locator(drop + ' .concept-drop-row:not([hidden])', { hasText: 'Sleep' }).locator('input').check();
  await page.locator(drop + ' .btn-primary').click(); await wait(400);
  ok(await page.evaluate(() => TESS.store.concepts().some((c) => c.name === 'Rest' && c.words.join() === 'Sleep')), 'made with the keyword found');

  // ---- the screen stays where it is
  // a list opened under its chip: it comes into sight from below (the screen moves no more than that, and the chip
  // stays in sight); closed again (by the chip, by Cancel, by Save): nothing moves
  const top = await page.evaluate(() => Math.round(window.__sc().getBoundingClientRect().top));
  const inSight = (sel) => page.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= t - 1 && r.bottom <= innerHeight + 1; }, [sel, top]);
  await bring('.concept-chip', 'Group 9', 330); await wait(150);
  let y0 = await y('.concept-chip', 'Group 9');
  await chipC('Group 9').click(); await wait(700);
  const y1 = await y('.concept-chip', 'Group 9');
  ok(y1 <= y0 && y1 >= top && await inSight(drop + ' .btn-primary'), 'a Concept opened: its list in sight, its chip too (' + y0 + ' -> ' + y1 + ')');
  y0 = y1;
  await chipC('Group 9').click(); await wait(700);
  ok(near(await y('.concept-chip', 'Group 9'), y0) && !(await page.$(drop)), 'closed by its chip: the same place');
  await chipC('Group 9').click(); await wait(300);
  await page.evaluate(() => [...document.querySelectorAll('.org-concept-drop button')].find((b) => b.textContent === 'Cancel').click()); await wait(700);
  ok(near(await y('.concept-chip', 'Group 9'), y0), 'Cancel: the same place (' + (await y('.concept-chip', 'Group 9')) + ')');
  await chipC('Group 9').click(); await wait(300);
  await page.evaluate(() => document.querySelector('.org-concept-drop .btn-primary').click()); await wait(700);
  ok(near(await y('.concept-chip', 'Group 9'), y0), 'Save: the same place (' + (await y('.concept-chip', 'Group 9')) + ')');
  // another Concept opened while one above is open (that one closes): the chip tapped does not jump away; the
  // screen moves only to bring its list into sight
  await bring('.concept-chip', 'Group 2', 260); await wait(150);
  await chipC('Group 2').click(); await wait(500);
  y0 = await y('.concept-chip', 'Group 11');
  await chipC('Group 11').click(); await wait(700);
  const y2 = await y('.concept-chip', 'Group 11');
  ok(y2 <= y0 && y2 >= top && await inSight(drop + ' .btn-primary'), 'a second Concept opened below an open one: its chip stays in sight, its list too (' + y0 + ' -> ' + y2 + ')');
  await chipC('Group 11').click(); await wait(400);

  // a new keyword typed in place at the end of the page, with the keyboard up (the window shorter while typing):
  // Enter, the keyboard leaves, and the place stays where it was
  const tall = page.viewportSize();
  await bring('.org-new-kw', null, 420); await wait(150);
  await page.click('.view-library .org-new-kw'); await wait(200);
  await page.setViewportSize({ width: tall.width, height: tall.height - 320 }); await wait(900);
  await page.keyboard.type('Fresh keyword');
  y0 = await y('.org-new-kw-box', null);
  ok(y0 !== null && y0 > 100 && y0 < tall.height - 320 - 60, 'the box being typed in is in sight above the keyboard (' + y0 + ')');
  await page.keyboard.press('Enter'); await wait(150);
  await page.setViewportSize(tall); await wait(900);
  ok(near(await y('.org-new-kw', null), y0), 'a keyword added in place: the screen stays, also once the keyboard is gone (' + y0 + ' -> ' + (await y('.org-new-kw', null)) + ')');
  ok(await page.locator('.view-library .org-cloud > .label-chip', { hasText: /^Fresh keyword$/ }).count() === 1, 'and the keyword is there');
  // scrolling back up takes the blank stretch at the end away
  const blank = () => page.evaluate(() => { const p = document.querySelector('.view-library .org-form > .hold-pad'); return p ? p.offsetHeight : 0; });
  const b0 = await blank();
  await page.mouse.move(200, 400); await page.mouse.wheel(0, -600); await wait(400);
  ok((await blank()) === 0, 'scrolled back up: no blank stretch left at the end (' + b0 + ' -> ' + (await blank()) + ')');
  // the cross: the same
  await bring('.org-new-kw', null, 420); await wait(150);
  await page.click('.view-library .org-new-kw'); await wait(200);
  await page.setViewportSize({ width: tall.width, height: tall.height - 320 }); await wait(900);
  y0 = await y('.org-new-kw-box', null);
  await page.evaluate(() => document.querySelector('.view-library .org-new-kw-box .org-kw-no').click()); await wait(150);
  await page.setViewportSize(tall); await wait(900);
  // (the box gives way to the smaller + chip, which may wrap up onto the row before: one chip row at most)
  ok(Math.abs((await y('.org-new-kw', null)) - y0) <= 30, 'the cross: the same place, or the row before (' + y0 + ' -> ' + (await y('.org-new-kw', null)) + ')');

  // typing in the keywords' find box far down the page: the box stays although the chips below it go
  await page.mouse.move(200, 400); await page.mouse.wheel(0, -4000); await wait(400);
  const findK = page.locator('.view-library .org-find-input').nth(1);
  await page.evaluate(() => { const el = document.querySelectorAll('.view-library .org-find-input')[1]; window.__sc().scrollTop += el.getBoundingClientRect().top - 300; }); await wait(200);
  const fy = () => page.evaluate(() => Math.round(document.querySelectorAll('.view-library .org-find-input')[1].getBoundingClientRect().top));
  y0 = await fy();
  await findK.pressSequentially('sleep'); await wait(600);
  ok(near(await fy(), y0), 'typing in the find box: it stays where it is while the chips under it go (' + y0 + ' -> ' + (await fy()) + ')');

  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('concept-drop: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
