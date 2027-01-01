/*
 * The screen stays put: a toggle or an edit does not move what is on it; a box typed in moves it only as far as the
 * keyboard needs, and back; the person's own scrolling is never undone. The two sliders beside the chips, the split's
 * line and its least height, the chips' colours by how many papers they have; a Concept's window scrolls its names, not its buttons; the Tree's + keyword hangs
 * under its + Concept; names in white and grey only.
 * Run: node web-tests/steady.test.js
 */
'use strict';
const { filters, openApp } = require('./harness');
let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
(async () => {
  const app = await openApp({ stayHome: true, viewport: { width: 390, height: 760 } });
  const page = app.page, wait = (ms) => page.waitForTimeout(ms);
  await page.setViewportSize({ width: 390, height: 760 });
  const keyboard = (on) => page.setViewportSize({ width: 390, height: on ? 440 : 760 });
  await page.evaluate(() => {
    const S = TESS.store, c = [];
    for (let i = 0; i < 30; i++) c.push({ name: 'Theme ' + i, words: ['Theme ' + i, 'Topic ' + i, 'Sub ' + i] });
    c.unshift({ name: 'Sleep', words: ['Sleep'].concat(Array.from({ length: 45 }, (x, i) => 'Part ' + i)) });
    for (let i = 0; i < 20; i++) S.insert({ title: 'Paper ' + i, authors: ['Smith, Ann'], year: 2024, journal: 'Brain', tags: ['Topic ' + i, 'Sleep'] });
    S.setConcepts(c);
    window.__top = (q, t) => { const e = [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length && (!t || x.textContent.trim().startsWith(t)))[0]; return e ? Math.round(e.getBoundingClientRect().top) : null; };
    // the place of a name in each frame: a flash away and back counts too
    window.__watch = (q, t) => { const out = window.__seen = [], id = window.__wid = Math.random(); (function f() { if (window.__wid !== id) return; const y = window.__top(q, t); if (out[out.length - 1] !== y) out.push(y); requestAnimationFrame(f); })(); };
  });
  const N = '.view-library .tree-name';
  const top = (t) => page.evaluate(([q, t]) => window.__top(q, t), [N, t]);
  const during = async (t, fn) => { await page.evaluate(([q, t]) => window.__watch(q, t), [N, t]); await wait(50); await fn(); await wait(1300); return page.evaluate(() => { window.__wid = 0; return window.__seen; }); };
  const bring = (t, y) => page.evaluate(([q, t, y]) => { const e = [...document.querySelectorAll(q)].filter((x) => x.textContent.trim().startsWith(t))[0]; e.closest('.view-body').scrollTop += e.getBoundingClientRect().top - y; }, [N, t, y]);

  // ---- the filters: open, everything in its place and steady while the topics change
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  const F = '.view-folders ';
  await filters(page, '.view-folders');
  const place = () => page.evaluate(() => { const b = (q) => document.querySelector('.view-folders ' + q).getBoundingClientRect(), c = b('.kw-page1 .label-chip'), l = b('.time-span'), p = b('.drawer-panel'), f = b('.drawer-foot');
    return { ok: l.width > innerWidth * .9 && l.height < 50 && Math.abs(l.top - b('.ribbon').bottom) < 2 && b('.topic-tab').bottom <= c.top && c.left < p.left + 20 && b('.kw-pages').bottom <= f.top + 1 && Math.round(f.bottom) === innerHeight && p.right < innerWidth - 20, at: [l.top, l.bottom, b('.chip-all').left, b('.star-pick').left, f.top].map(Math.round).join() }; });
  const p0 = await place(); ok(p0.ok, 'the timeline right under the search bar; in the filters the topics, the chips from the left edge, the stars at the foot: ' + JSON.stringify(p0));
  for (const t of ['Journals', 'Keywords']) { await page.click(F + '.topic-tab[data-topic=' + t + ']'); await wait(500); ok((await place()).at === p0.at, t + ': nothing around the chips moves'); }
  await page.setViewportSize({ width: 390, height: 420 }); await wait(300); ok((await place()).ok, 'a low screen: all of it still there, nothing overlaps: ' + JSON.stringify(await place()));
  await page.setViewportSize({ width: 390, height: 760 }); await wait(300);
  const onNow = () => page.$$eval('.view-folders .kw-page1 .label-chip.is-on', (n) => n.length);
  await page.click(F + '.chip-all'); await wait(400); ok(await onNow() > 20 && await page.getAttribute(F + '.chip-all', 'data-icon') === 'close', 'all: every chip on, then it is a cross: ' + await onNow());
  await page.click(F + '.chip-all'); await wait(400); ok(await onNow() === 0 && await page.getAttribute(F + '.chip-all', 'data-icon') === 'check-all', 'the cross: every chip off');
  await filters(page, '.view-folders', false);
  // slid with a finger; the arrow keys go the way the words stand
  const at = () => page.textContent(F + '.time-span .lib-span-knob-word'), sl = await page.locator(F + '.time-span').boundingBox();
  await page.mouse.move(sl.x + sl.width - 8, sl.y + 18); await page.mouse.down(); await page.mouse.move(sl.x + 8, sl.y + 18, { steps: 8 }); await page.mouse.up(); await wait(300);
  ok(await at() === '1 wk', 'the timeline slid to its left end: ' + await at());
  await page.focus(F + '.time-span .lib-span-input'); await page.keyboard.press('ArrowRight'); await wait(200); ok(await at() === '1 mo', 'arrow right: the next one: ' + await at());
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); await wait(300); ok(await at() === 'All', 'and on to All');
  await filters(page, '.view-folders');

  // ---- the chips' colours: the more papers, the brighter (night); alike for as many
  const heat = await page.evaluate(() => { const lum = (t) => { const e = [...document.querySelectorAll('.view-folders .label-chip')].filter((x) => x.textContent === t)[0]; const m = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number); return Math.round(m[0] * .3 + m[1] * .59 + m[2] * .11); }; return [lum('Sleep'), lum('Theme 3'), lum('Theme 4')]; });
  const seenOn = await page.$$eval('.view-folders .kw-page1 .label-chip[style*="--heat"]', (n) => n.map((c) => { const s = getComputedStyle(c), L = (t) => { const l = t.match(/\d+/g).slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; }, a = L(s.backgroundColor), b = L(s.color); return [c.textContent, s.backgroundColor, (Math.max(a, b) + .05) / (Math.min(a, b) + .05)]; }));
  ok(seenOn.some((x) => x[0] === 'Sleep' && x[1] === 'rgb(253, 231, 37)') && seenOn.some((x) => x[1] === 'rgb(68, 1, 84)'), 'viridis: the most papers yellow, the fewest dark purple');
  ok(seenOn.every((x) => x[2] >= 4.4), 'every name reads well on its colour (contrast at least ' + Math.min(...seenOn.map((x) => x[2])).toFixed(1) + ')');
  ok(heat[0] > heat[1] + 25 && heat[1] === heat[2], 'Sleep (20 papers) brighter than Theme 3 and Theme 4 (1 each): ' + heat);

  // ---- the most papers first, No concept last
  const names = await page.$$eval(F + '.kw-page1 .label-chip', (n) => n.map((c) => c.textContent)), papers = names.map((n) => n === 'Sleep' ? 20 : /^Theme (1?\d)$/.test(n) ? 1 : 0);
  ok(names[0] === 'Sleep' && papers.every((x, i) => !i || papers[i - 1] >= x), 'the chips with the most papers first: ' + names.slice(0, 4).join());

  // ---- names in white and grey
  const inks = await page.$$eval(F + '.label-chip', (n) => [...new Set(n.map((c) => getComputedStyle(c).color))]);
  ok(inks.every((c) => { const m = c.match(/\d+/g).map(Number); return Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) <= 14; }), 'no colour in the chips\u2019 names: ' + inks.join(' '));

  // ---- a Concept's window: its buttons stay as its names scroll
  const chip = await page.locator(F + '.label-chip.is-concept', { hasText: /^Sleep$/ }).first().boundingBox();
  await page.mouse.move(chip.x + 10, chip.y + 8); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(400);
  const tools = () => page.$$eval('.concept-window .cw-tool, .concept-window .tree-tool', (n) => n.filter((x) => x.offsetWidth).map((x) => Math.round(x.getBoundingClientRect().top)).join());
  for (const edit of [false, true]) {
    if (edit) { await page.click('.concept-window .tree-tool-edit'); await wait(400); await page.$eval('.concept-window .cw-body', (x) => { x.scrollTop = 0; }); }
    const t0 = await tools(), y = await page.$eval('.concept-window .cw-body', (x) => { x.scrollTop = 200; return x.scrollTop; }); await wait(100);
    ok(y > 100 && t0.split(',').length >= (edit ? 5 : 2) && await tools() === t0, 'the window scrolled' + (edit ? ', editing' : '') + ': its buttons stay: ' + y + ' ' + t0);
  }
  await page.click('.concept-window .cw-close'); await wait(300);

  // ---- the Tree
  await filters(page, '.view-folders', false);
  await page.click('.tab[data-root=library]'); await page.click('.search-tabs [data-sub=tree]');
  await wait(250); await bring('Theme 12', 450); await wait(1500);
  ok(await top('Theme 12') === 450, 'scrolled right after it opened: it stays there: ' + await top('Theme 12'));
  let s = await during('Theme 12', () => page.click('.view-library .tree-tool-edit'));
  ok(s.join() === '450', 'edit mode on, scrolled down: nothing moves: ' + s.join());
  s = await during('Theme 12', () => page.locator(N, { hasText: /^Theme 12$/ }).click()); ok(s.join() === '450', 'a name chosen: nothing moves: ' + s.join());
  await page.evaluate(() => { [...document.querySelectorAll('.view-library .tree-name')].filter((x) => x.textContent === 'Theme 12')[0].closest('.tree-line').nextElementSibling.querySelector('button').click(); });
  await keyboard(true); await wait(1200);
  const box = await page.locator('.view-library .org-chip-edit').boundingBox();
  ok(box.y > 60 && box.y + box.height < 440 && box.y > 300, 'typing: the box just above the keyboard, not in the middle: ' + Math.round(box.y));
  s = await during('Theme 12', async () => { await page.keyboard.type('Fresh'); await page.keyboard.press('Enter'); }); ok(s.length === 1, 'typed and added: nothing moves: ' + s.join());
  await page.click('.view-library .org-kw-no'); await keyboard(false); await wait(1300);
  ok(await top('Theme 12') === 450, 'done: back where it was: ' + await top('Theme 12'));
  s = await during('Theme 12', () => page.click('.view-library .tree-tool-edit')); ok(Math.abs(s[s.length - 1] - 450) <= 1, 'edit mode off: nothing moves: ' + s.join());
  await page.evaluate(() => { document.querySelector('.view-library .tree-name').closest('.view-body').scrollTop = 0; }); await wait(300);
  await page.click('.view-library .tree-tool-edit'); await wait(400);
  const two = await page.$$eval('.view-library .tree-line', (n) => n.slice(0, 2).map((l) => l.getAttribute('aria-level') + ' ' + l.textContent.trim() + ' ' + Math.round(l.querySelector('button').getBoundingClientRect().left)));
  ok(/^1 Concept/.test(two[0]) && /^2 keyword/.test(two[1]) && +two[1].split(' ').pop() > +two[0].split(' ').pop(), '+ keyword a branch of + Concept: ' + two.join(' | '));
  const third = await page.$eval('.view-library .tree-line:nth-child(n + 3)', (l) => ({ text: l.textContent.trim(), buttons: l.querySelectorAll('button').length, chip: l.querySelectorAll('.label-chip, .tree-add').length }));
  ok(third.text === 'alias' && !third.buttons && !third.chip, 'under it the word alias: no chip, nothing to tap: ' + JSON.stringify(third));

  // ---- an open paper: the square in its corner stays there as the paper scrolls, and closes it to its title
  await page.evaluate(() => { const S = TESS.store; S.all({}).forEach((x) => { const r = S.get(x.id); r.abstract = Array(60).fill('Sleep keeps the brain clean and the days in order.').join(' '); S.update(r.id, r); }); });
  await page.click('.tab[data-root=folders]'); await wait(500); await page.click(F + '.feed-boxes'); await wait(500);
  await page.locator(F + '.pcard .pcard-meta').first().click(); await wait(500);
  const shut = () => page.$eval(F + '.pcard.is-open .pcard-shut', (x) => { const b = x.getBoundingClientRect(); return Math.round(b.top) + ' ' + Math.round(b.right); }), ys = [];
  for (const y of [260, 380, 500]) { await page.$eval(F + '.view-body', (b, y) => { b.scrollTop = y; }, y); await wait(80); ys.push(await shut()); }
  ok(new Set(ys).size === 1 && parseInt(ys[0], 10) > 60 && parseInt(ys[0], 10) < 130, 'at one place of the screen: ' + ys.join(' | '));
  await page.click(F + '.pcard.is-open .pcard-shut'); await wait(450);
  const re = () => page.evaluate(() => { const b = document.querySelector('.view-folders .pcard-reopen'); if (!b) return null; const r = b.getBoundingClientRect(), c = b.closest('.pcard').getBoundingClientRect(); return { right: Math.round(r.right), top: Math.round(r.top - c.top), down: getComputedStyle(b.querySelector('.icon')).transform, seen: +getComputedStyle(b).opacity }; });
  const sq = await re();
  ok(sq && String(sq.right) === ys[0].split(' ')[1] && sq.top === 7 && /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(sq.down) && sq.seen === 1, 'closed: the square in the title\u2019s corner, as far right as before, its arrow down: ' + JSON.stringify(sq));
  const after = await page.evaluate(() => { const c = document.querySelector('.view-folders .pcard'), b = c.getBoundingClientRect(), v = c.closest('.view-body').getBoundingClientRect(); return { open: c.classList.contains('is-open'), title: b.top >= v.top - 1 && b.top < v.top + 60 }; });
  ok(!after.open && after.title, 'closed, its title in sight: ' + JSON.stringify(after));
  await page.click(F + '.pcard-reopen'); await wait(450);
  ok(await page.$eval(F + '.pcard', (c) => c.classList.contains('is-open') && !c.querySelector('.pcard-reopen')), 'a tap on it opens the paper again');
  await page.click(F + '.pcard.is-open .pcard-shut'); await wait(2400);
  ok(await re() === null && !(await page.$(F + '.pcard.is-open')), 'left alone, it is gone after a moment');
  ok(app.errors.length === 0, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();
  console.log('steady: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
