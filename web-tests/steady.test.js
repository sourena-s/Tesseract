/*
 * The screen stays put: a toggle or an edit does not move what is on it; a box typed in moves it only as far as the
 * keyboard needs, and back; the person's own scrolling is never undone. The two sliders beside the chips, the split's
 * line and its least height, the chips' colours by how many papers they have; a Concept's window scrolls its names, not its buttons; the Tree's + keyword hangs
 * under its + Concept; names in white and grey only.
 * Run: node web-tests/steady.test.js
 */
'use strict';
const { openApp } = require('./harness');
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

  // ---- the split at the bottom
  await page.click('.tab[data-root=feed]'); await page.click('.tab[data-root=folders]'); await wait(500);
  const F = '.view-folders ', grip = async () => { await page.click(F + '.split-knob.is-right'); await wait(450); };
  for (let i = 0; i < 3 && !(await page.$('.view-folders.split-full')); i++) await grip();
  const seen = () => page.evaluate(() => { const v = document.querySelector('.view-folders'), g = (q) => { const e = v.querySelector(q); return e.offsetHeight > 0 && !e.closest('.labels-top:not(.is-open)') ? 1 : 0; }; return [g('.lib-span.is-left'), g('.topic-dot'), g('.star-pick'), g('.split-knob')].join(''); });
  ok(await seen() === '1111', 'at the bottom: the chips with the time slider, the dots and the grips, as they were: ' + await seen());
  await grip();
  ok(await seen() === '1111', 'up again: all there');

  // ---- the sliders beside the chips; the grips at the ends of the line; never so low that the sliders' words touch
  const place = await page.evaluate(() => { const v = document.querySelector('.view-folders'), b = (q) => v.querySelector(q).getBoundingClientRect(), c = b('.kw-page1 .label-chip'), l = b('.lib-span.is-left'), h = b('.fold-handle'), k = b('.split-knob.is-left'), m = b('.split-knob.is-right');
    return l.right <= c.left && l.left < 20 && b('.kw-pages').right > innerWidth - 20 && b('.topic-dot').bottom <= c.top && k.left < 5 && m.right > innerWidth - 5 && Math.abs((k.top + k.bottom) / 2 - (h.top + h.bottom) / 2) < 2; });
  ok(place, 'how recent at the left, the dots above the chips, which go to the right edge, a grip at each end of the line');
  const drag = async (y) => { const k = await page.locator(F + '.split-knob.is-right').boundingBox(); await page.mouse.move(k.x + 16, k.y + 18); await page.mouse.down(); await page.mouse.move(k.x + 16, (k.y + y) / 2, { steps: 5 }); await page.mouse.move(k.x + 16, y, { steps: 5 }); await page.mouse.up(); await wait(400); };
  const gaps = () => page.evaluate(() => [...document.querySelectorAll('.view-folders .lib-span')].map((s) => { const b = [...s.querySelectorAll('.lib-span-tick:not(.is-on), .lib-span-knob')].map((x) => x.getBoundingClientRect()).sort((x, y) => x.top - y.top); return Math.min.apply(null, b.slice(1).map((r, i) => r.top - b[i].bottom)); }));
  await drag(400); await drag(130);
  const g = await gaps(), low = await page.$eval(F + '.labels-top', (x) => x.offsetHeight);
  ok(low > 60 && low < 110 && g.every((x) => x >= 0), 'pushed up: it goes over the sliders, their words as far apart as ever: ' + low + ', ' + g.map(Math.round));
  // while it is dragged nothing is laid out anew: the line under the finger, the chips and papers still, both as they were
  const kb = await page.locator(F + '.split-knob.is-right').boundingBox(), rides = [];
  await page.mouse.move(kb.x + 16, kb.y + 18); await page.mouse.down(); await page.mouse.move(kb.x + 16, kb.y + 30);
  for (const dy of [60, 120, 200, 260, 140]) { await page.mouse.move(kb.x + 16, kb.y + 30 + dy); await wait(60);
    rides.push(await page.evaluate(() => { const q = (s) => document.querySelector('.view-folders ' + s), f = q('.fold-handle').getBoundingClientRect(), b = q('.view-body').getBoundingClientRect(); return [Math.round(f.top), Math.round(b.top - f.bottom), q('.labels-top').offsetHeight, q('.view-body').offsetHeight]; })); }
  ok(rides.map((r) => r[0] - rides[0][0]).join() === '0,60,140,200,80', 'the line keeps under the finger: ' + rides.map((r) => r[0]).join());
  ok(rides.every((r) => r.slice(1).join() === rides[0].slice(1).join()), 'no new layout as it goes: ' + rides.map((r) => r.slice(1).join('/')).join(' '));
  await page.mouse.up(); await wait(400);
  ok(await page.evaluate((y) => { const v = document.querySelector('.view-folders'); return !/is-riding|is-split-drag|is-landing/.test(v.className) && Math.abs(v.querySelector('.fold-handle').getBoundingClientRect().top - y) <= 1; }, rides[4][0]), 'let go: it stays there');
  await drag(50); ok(await seen() === '0011', 'further up: chips and sliders gone, the line stays: ' + await seen());
  await drag(420); ok(await seen() === '1111', 'pulled down: all back');
  // the split's line: its two buttons at one place wherever it is, the rest of it dots, all of it the grip
  const lineAt = () => page.evaluate(() => { const f = document.querySelector('.view-folders .fold-handle'), b = f.getBoundingClientRect(), v = f.closest('.view').getBoundingClientRect(), on = (q) => f.querySelector(q).offsetHeight ? 1 : 0;
    return { alls: on('.star-pick') + '' + on('.feed-boxes'), at: [...f.querySelectorAll('.split-alls > button')].map((x) => Math.round(x.getBoundingClientRect().left)).join(), dots: (() => { const d = [...f.querySelectorAll('.split-dots')].map((x) => x.getBoundingClientRect()), a = f.querySelector('.split-alls').getBoundingClientRect(); return d.length === 2 && d[0].left < 15 && Math.abs(d[0].right - a.left) < 1 && Math.abs(d[1].left - a.right) < 1 && innerWidth - d[1].right < 15; })(), snapped: f.classList.contains('is-snapped'), inside: b.top >= v.top && b.bottom <= v.bottom, spans: [...f.closest('.view').querySelectorAll('.lib-span')].map((x) => x.offsetHeight).join() }; });
  const lineDrag = async (y) => { const b = await page.locator(F + '.fold-handle').boundingBox(); await page.mouse.move(90, b.y + 12); await page.mouse.down(); await page.mouse.move(90, (b.y + y) / 2, { steps: 5 }); await page.mouse.move(90, y, { steps: 5 }); await page.mouse.up(); await wait(450); };
  const same = await page.$$eval(F + '.split-alls > button', (n) => n.map((b) => b.offsetWidth + 'x' + b.offsetHeight).join());
  ok(same === '72x20,72x20', 'the two buttons of one size: ' + same);
  const mid = await lineAt(); ok(mid.alls === '11' && mid.dots && !mid.snapped, 'in between: the stars and the view, dots up to them: ' + JSON.stringify(mid));
  const y0 = await page.$eval(F + '.fold-handle', (x) => x.getBoundingClientRect().top); await lineDrag(330); ok(Math.abs(await page.$eval(F + '.fold-handle', (x) => x.getBoundingClientRect().top) - y0) > 40, 'in between too the line itself is dragged');
  await drag(740); const foot = await lineAt(); ok(foot.alls === '11' && foot.at === mid.at && foot.dots && foot.snapped && foot.inside, 'at the bottom: the same two at the same place, the line on the screen: ' + JSON.stringify(foot));
  ok(foot.spans === mid.spans, 'the sliders keep their height: ' + mid.spans + ' / ' + foot.spans);
  await lineDrag(48); const head = await lineAt(); ok(head.alls === '11' && head.at === mid.at && head.dots && head.snapped && head.inside, 'dragged to the top: the same: ' + JSON.stringify(head));
  await lineDrag(420); ok((await lineAt()).at === mid.at, 'and down again');
  // (the screen gets lower after the split was put low: an address bar, a keyboard)
  await drag(600); await page.setViewportSize({ width: 390, height: 560 }); await wait(400); ok((await lineAt()).inside, 'a lower screen: the line is still on it');
  await page.setViewportSize({ width: 390, height: 760 }); await wait(400); await drag(420);
  const onNow = () => page.$$eval('.view-folders .kw-page1 .label-chip.is-on', (n) => n.length);
  await page.click(F + '.chip-all'); await wait(400); ok(await onNow() > 20 && await page.getAttribute(F + '.ribbon .chip-all', 'data-icon') === 'close', 'beside the search, all: every chip on, then it is a cross: ' + await onNow());
  await page.click(F + '.chip-all'); await wait(400); ok(await onNow() === 0 && await page.getAttribute(F + '.ribbon .chip-all', 'data-icon') === 'check-all', 'the cross: every chip off');
  // slid with a finger; the arrow keys go the way the words stand
  const at = () => page.textContent(F + '.lib-span.is-left .lib-span-knob-word'), sl = await page.locator(F + '.lib-span.is-left').boundingBox();
  await page.mouse.move(sl.x + 20, sl.y + sl.height - 8); await page.mouse.down(); await page.mouse.move(sl.x + 20, sl.y + 8, { steps: 8 }); await page.mouse.up(); await wait(300);
  ok(await at() === '1 wk', 'the timeline slid to its top: ' + await at());
  await page.focus(F + '.lib-span.is-left .lib-span-input'); await page.keyboard.press('ArrowDown'); await wait(200); ok(await at() === '1 mo', 'arrow down: the next one below: ' + await at());
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown'); await wait(300); ok(await at() === 'All', 'and on to All');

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
  await page.click('.tab[data-root=folders]'); await wait(500); await drag(50); await page.click(F + '.feed-boxes'); await wait(500);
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
