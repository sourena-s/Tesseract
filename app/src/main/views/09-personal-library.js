  // =====================================================================
  // Personal library: all labels on top (tap to switch on or off), the papers below, narrowed to the labels switched on
  // =====================================================================

  // publication-date windows of the slider: days, tick, and how it reads in a sentence (0: any time)
  /** The time slider of both libraries, at the left of the chips. onSet(i) */
  /**
   * The topic pages (Concepts, Keywords, Journals, Authors) as high as the page shown, so a page with few chips leaves
   * no empty band above the papers. While they are swiped, the height goes between those of the two pages in view, so
   * the papers under them follow the finger. A page whose chips change (drawn again) is measured again.
   */
  /**
   * Boxes drawn a few at a time into host (the first ones at once, the rest between frames), so a swipe right after
   * stays smooth. A later call for the same key, or cancelPaced(key), stops one still drawing.
   */
  var pacedSeq = {};
  function paced(key, host, makers) {
    var seq = pacedSeq[key] = (pacedSeq[key] || 0) + 1, i = 0;
    function some(n) {
      var stop = Math.min(makers.length, i + n);
      for (; i < stop; i++) { var node = makers[i](); if (node) host.appendChild(node); }
    }
    some(3);
    (function next() {
      if (i >= makers.length) return;
      (root.requestAnimationFrame || root.setTimeout)(function () {
        if (pacedSeq[key] !== seq || !host.isConnected) return;
        some(2); next();
      });
    })();
  }
  function cancelPaced(key) { pacedSeq[key] = (pacedSeq[key] || 0) + 1; }

  /**
   * The strip of topic pages (Keywords, Journals, Authors) side by side, one shown at a time: swiped to the left or the
   * right. It follows the finger by the browser's own scrolling; let go, it goes on to the next page (a sixth of the way
   * is enough, or a flick) or back. pages.slideTo(i): to that page (a dot tapped), as quick; pages.onSettle(cb): cb once it stands still on another page (the papers below follow then, not
   * while it moves).
   */
  function fitPages(pages) {
    var settled = [], lastShown = 0, timer = 0, frame = 0, touching = false, startAt = 0, trail = [];
    function placeOf(i) { return pages.children[i].offsetLeft - pages.children[0].offsetLeft; }
    function shown() { return Math.max(0, Math.min(pages.children.length - 1, Math.round(pages.scrollLeft / (pages.clientWidth || 1)))); }
    function settle() {
      root.clearTimeout(timer);
      if (touching || frame || !pages.children.length || !pages.clientWidth || shown() === lastShown) return;
      lastShown = shown();
      settled.forEach(function (cb) { cb(); });
    }
    function soon() { root.clearTimeout(timer); timer = root.setTimeout(settle, 110); }
    pages.onSettle = function (cb) { settled.push(cb); };
    pages.slideTo = function (i) {
      if (!pages.children.length) return;
      var to = placeOf(Math.max(0, Math.min(pages.children.length - 1, i))), from = pages.scrollLeft, t0 = 0;
      root.cancelAnimationFrame(frame); frame = 0;
      if (Math.abs(from - to) < 1) return;
      if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) { pages.scrollLeft = to; return; }
      pages.style.scrollSnapType = 'none';   // (else it snaps back at every step; and no scrolling of its own meanwhile)
      pages.style.overflowX = 'hidden';
      frame = root.requestAnimationFrame(function step(now) {
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / 220);
        pages.scrollLeft = from + (to - from) * (1 - Math.pow(1 - k, 3));
        if (k < 1) { frame = root.requestAnimationFrame(step); return; }
        free(); soon();
      });
    };
    function free() { root.cancelAnimationFrame(frame); frame = 0; pages.style.scrollSnapType = ''; pages.style.overflowX = ''; }
    pages.addEventListener('scroll', soon, { passive: true });
    pages.addEventListener('scrollend', settle);
    function note(e) { trail.push([e.timeStamp, e.touches[0].clientX]); if (trail.length > 6) trail.shift(); }
    pages.addEventListener('touchstart', function (e) {
      touching = true;
      if (frame) { var i = shown(); free(); startAt = i; } else startAt = shown();   // (the finger takes over)
      trail = []; note(e);
    }, { passive: true });
    pages.addEventListener('touchmove', note, { passive: true });
    pages.addEventListener('touchend', function (e) {
      touching = !!(e.touches && e.touches.length);
      if (touching) return;
      var w = pages.clientWidth || 1, gone = pages.scrollLeft - startAt * w;
      if (Math.abs(gone) < 2) { soon(); return; }   // (a tap, or the chips scrolled up or down)
      // how fast the finger went at the end (px in a millisecond), the way the pages go
      var a = trail.filter(function (t) { return e.timeStamp - t[0] < 120; })[0], b = trail[trail.length - 1];
      var v = a && b && b[0] > a[0] ? (a[1] - b[1]) / (b[0] - a[0]) : 0;
      var on = Math.abs(v) > 0.25 ? (v * gone > 0) : Math.abs(gone) > w / 6;
      pages.slideTo(startAt + (on ? (gone > 0 ? 1 : -1) : 0));
    }, { passive: true });
    pages.addEventListener('touchcancel', function () { touching = false; soon(); }, { passive: true });
    // turned round, or the window made wider: still on its page
    if (root.ResizeObserver) {
      var wide = 0, watch = new root.ResizeObserver(function () {
        if (!pages.isConnected) { watch.disconnect(); return; }   // drawn anew: let go of the old pages
        var w = pages.clientWidth;
        if (w && wide && w !== wide && !touching && pages.children[lastShown]) pages.scrollLeft = placeOf(lastShown);
        if (w) wide = w;
      });
      watch.observe(pages);
    }
  }

  /**
   * Where the chips meet the papers: a faint line with an arrow in its middle that opens the chips (pointing down) or
   * folds them away (pointing up). Lit when filters are on while folded.
   */
  /**
   * At the right of a filter page's name: paint('on') a cross (its chips are on; a tap switches them off), paint('off')
   * a round arrow (a tap brings them back), paint('') hidden.
   */
  function filterBox(onTap) {
    var b = h('button.filter-box', { type: 'button', role: 'checkbox', onclick: onTap });
    // the cross shows from the start (dim while none of the page's chips is on); the restore arrow once they were switched off
    b.paint = function (state, title) {
      b.hidden = false;
      D.clear(b);
      b.appendChild(icon(state === 'off' ? 'restore' : 'close', 16));
      b.classList.toggle('is-on', state === 'on');
      b.classList.toggle('is-idle', !state);
      b.setAttribute('aria-checked', state === 'on' ? 'true' : 'false');
      b.setAttribute('aria-label', title + (state === 'on' ? ': switch its chips off' : state === 'off' ? ': switch the same chips on again' : ': no chips on'));
    };
    return b;
  }
  // the chip window's height: a third of the tallest the screen has been this way round, not of what the keyboard
  // leaves (the keyboard used to shrink it, and the split moved each time it came and went)
  var tallest = 0, wideAs = 0;
  function chipsHeight() {
    var w = root.innerWidth, hh = root.innerHeight;
    if (Math.abs(w - wideAs) > 40) { wideAs = w; tallest = 0; }   // turned round: measured again
    if (hh > tallest) {
      tallest = hh;
      root.document.documentElement.style.setProperty('--chips-h', Math.max(44, Math.round((tallest - 150) / 3 - 40)) + 'px');
    }
  }
  root.addEventListener('resize', chipsHeight);
  chipsHeight();

  /**
   * The split bar between the chips and the papers: folded up (papers only), anywhere in between, or all the way
   * down (chips only). A grip at each end is dragged with the thumb to put the split anywhere (over the sliders beside
   * the chips too): let go near the top it
   * folds, near the bottom the chips alone. A tap on a grip (or on an empty place among the chips) has two places only:
   * just under the last chip (no empty space), and the bottom of the screen; each tap goes to the other one.
   * The knob goes faint a few seconds after it was last touched. names: the topics (Keywords, Journals, Authors), on
   * swiped between; pager: a dot for each above the chips (tapped, or the arrow keys: that one). sizes(panel, view, key, setSplit): the chips' box it sizes, its screen, the
   * setting that keeps the height, and how to open, fold or go all the way down.
   */
  function foldHandle(onTap, names, onPick) {
    var place = 0;   // 0 folded up, 1 in between, 2 all the way down
    // the knob: thick, on the right, for the thumb
    // two knobs, one at each end of the line (the same: either thumb); the stars in the middle
    function makeKnob(side) {
      return h('button.split-knob.is-' + side, { type: 'button', 'aria-label': 'Drag to move the split' },
        h('span.split-knob-grip', { 'aria-hidden': 'true' }, h('span'), h('span'), h('span'), h('span'), h('span'), h('span')));
    }
    var knob = makeKnob('right'), knobL = makeKnob('left'), knobs = [knob, knobL];
    // on the line, in its middle and always at the same place: the stars (put there by the Personal library) and how the
    // papers are shown (put there by both libraries)
    var alls = h('div.split-alls');
    // beside the search and AND / OR (put there by both libraries): every chip on (two ticks), or, with any on, all off (a
    // cross). It presses the shown page's own All / None; no chips there: it keeps its place, faint
    var allOf = null, chipAll = D.iconButton('check-all', 'Every chip on', guard(function () { var b = allOf && allOf(); if (b) b.click(); }), 'chip-all');
    function paintAll() {
      var b = allOf && allOf(), off = !!b && b.textContent !== 'All', want = off ? 'close' : 'check-all', says = off ? 'Every chip off' : 'Every chip on';
      if (chipAll.getAttribute('data-icon') !== want) { chipAll.setAttribute('data-icon', want); D.clear(chipAll); chipAll.appendChild(icon(want)); }
      chipAll.disabled = !b;
      chipAll.setAttribute('aria-label', says); chipAll.title = says;
    }
    var sz = null, drag = null, faintT = 0;
    function wake() {
      knobs.forEach(function (k) { k.classList.remove('is-faint'); });
      root.clearTimeout(faintT);
      faintT = root.setTimeout(function () { if (!drag) knobs.forEach(function (k) { k.classList.add('is-faint'); }); }, 3000);
    }
    function stored() { var v = sz ? parseInt(S.getMeta(sz.key, ''), 10) : NaN; return v > 0 ? v : null; }
    /** The height the time slider needs for all its words (larger letters: more): its own always, and the least a tap leaves. */
    function least() {
      var need = 0;   // (at least 190: its words well apart for a finger)
      Array.prototype.forEach.call(sz.panel.querySelectorAll('.lib-span'), function (sp) {
        var sum = 36;
        Array.prototype.forEach.call(sp.querySelectorAll('.lib-span-tick'), function (t) { sum += t.offsetHeight + 3; });
        if (sp.offsetHeight) need = Math.max(need, sum, 190);
      });
      if (need) sz.view.style.setProperty('--rails', need + 'px');
      return need || parseInt(sz.view.style.getPropertyValue('--rails'), 10) || 206;
    }
    function show(px) {
      if (!sz || ride) return;   // (moving: laid out when it is put down)
      var on = px !== null && place === 1 && sz.panel.parentNode === sz.view;
      sz.view.classList.toggle('split-free', on);
      if (on) sz.view.style.setProperty('--split-px', Math.round(px) + 'px'); else sz.view.style.removeProperty('--split-px');
    }
    /** The height that just holds the chips of the page shown (papers keep some room when there are many); null: none. */
    function fit() {
      var p = sz.panel.getBoundingClientRect(), low = 0;
      Array.prototype.forEach.call(sz.panel.querySelectorAll('.label-chip, .kw-hint, .kw-all, .feed-net-graph'), function (c) {
        var r = c.getBoundingClientRect();
        if (!r.width || !r.height || r.left >= p.right - 2 || r.right <= p.left + 2) return;   // (another page's, beside this one)
        var y = r.bottom - p.top;
        for (var n = c.parentElement; n && n !== sz.panel.parentNode; n = n.parentElement) y += n.scrollTop || 0;
        if (y > low) low = y;
      });
      return low ? Math.max(least(), Math.min(Math.ceil(low) + 6, ride.max - 150)) : null;
    }
    /**
     * A tap: right under the chips, or, when a tap put it there, the bottom of the screen. Which one it is at is
     * remembered (not measured: the chips change with the search and the time), until it is dragged elsewhere. Two taps
     * within a third of a second count as one: some phones send a second one for the same touch.
     */
    var lastTap = 0;
    function fitted(set) {
      if (set === undefined) return S.getMeta(sz.key + '_fit', '') === '1';
      if (fitted() !== set) S.setMeta(sz.key + '_fit', set ? '1' : '');
      return set;
    }
    /**
     * While the split moves nothing is laid out anew: the chips lie still at their full height, and the line with the
     * papers under it slides over them like a sheet (transforms only, once a frame). Put down, it is laid out as usual.
     * lift(): the sheet picked up where it is; at(y): moved to y (0: the top); land(y, to): slid there and put down
     * (to: 0 folded, 1 in between, 2 the bottom).
     */
    var ride = null;
    function lift() {
      if (ride) drop();
      if (sz.panel.parentNode !== sz.view) return null;
      var from = place === 0 ? 0 : sz.panel.getBoundingClientRect().height, view = sz.view;
      view.classList.add('is-split-drag');   // (no slow opening of its own)
      if (place !== 1) guard(sz.setSplit)(true, false);
      var body = view.querySelector('.view-body'), strip = view.querySelector('.pull-refresh'), scroll = body.scrollTop;
      var v = view.getBoundingClientRect(), n = node.getBoundingClientRect(), top = sz.panel.getBoundingClientRect().top - v.top;
      var gap = body.getBoundingClientRect().top - n.bottom, max = Math.max(0, v.height - top - n.height - 6);
      show(max);
      ride = { y: from, max: max, body: body, scroll: scroll, parts: [node, body].concat(strip ? [strip] : []), frame: 0, timer: 0, to: 1 };
      view.style.setProperty('--ride-top', top + 'px');
      view.style.setProperty('--ride-max', max + 'px');
      view.style.setProperty('--ride-body', (top + n.height + gap) + 'px');
      view.style.setProperty('--ride-strip', (top + n.height) + 'px');
      view.classList.add('is-riding');
      body.scrollTop = scroll;
      slide();
      return ride;
    }
    function slide() {
      ride.frame = 0;
      ride.parts.forEach(function (x) { x.style.transform = 'translate3d(0,' + ride.y + 'px,0)'; });
    }
    function at(y) {
      ride.y = Math.max(0, Math.min(ride.max, y));
      if (!ride.frame) ride.frame = root.requestAnimationFrame(function () { if (ride) slide(); });
    }
    function land(y, to) {
      var far = Math.abs(y - ride.y) > 2 && !(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
      ride.to = to;
      if (!far) { ride.y = y; drop(); return; }
      void node.offsetHeight;   // (from where it is now)
      sz.view.classList.add('is-landing');
      at(y);
      ride.timer = root.setTimeout(guard(drop), 230);
    }
    function drop() {
      var r = ride;
      if (!r) return;
      root.clearTimeout(r.timer); root.cancelAnimationFrame(r.frame);
      ride = null;
      sz.view.classList.remove('is-riding', 'is-landing');
      r.parts.forEach(function (x) { x.style.transform = ''; });
      show(r.to === 1 ? r.y : stored());
      if (r.to !== 1) guard(sz.setSplit)(r.to === 2, r.to === 2);
      r.body.scrollTop = r.scroll;
      sz.view.classList.remove('is-split-drag');
    }
    function tapped() {
      if (!sz || Date.now() - lastTap < 350) return;
      lastTap = Date.now();
      wake();
      if (ride) drop();
      var foot = place === 1 && fitted();
      if (!lift()) return;
      if (foot) { land(ride.max, 2); return; }
      fitted(true);
      var px = fit();
      if (px === null) px = Math.min(stored() || least(), ride.max);   // no chips on this page: in between
      else S.setMeta(sz.key, String(px));
      land(px, 1);
    }
    function down(e) {
      if (e.button || !sz) return;
      // (the search box still being typed in: its keyboard goes, the whole screen is there for the split)
      var a = doc.activeElement;
      if (a && a.classList && a.classList.contains('search-input')) a.blur();
      wake();
      if (ride) drop();
      drag = { y: e.clientY, id: e.pointerId, start: 0, moved: false, el: e.currentTarget };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      e.preventDefault();
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id || e.currentTarget !== drag.el) return;
      if (!drag.moved) {
        if (Math.abs(e.clientY - drag.y) < 9) return;   // a thumb's tap is never quite still
        if (!lift()) { drag = null; return; }
        drag.moved = true; drag.start = ride.y;
        drag.y += e.clientY > drag.y ? 9 : -9;   // (no jump as it lets go of the spot)
        drag.el.classList.add('is-dragging');
      }
      // it goes wherever the finger does, over the sliders too
      if (ride) at(drag.start + e.clientY - drag.y);
    }
    function end(e) {
      if (!drag || (e && (e.pointerId !== drag.id || e.currentTarget !== drag.el))) return;
      var d = drag; drag = null;
      d.el.classList.remove('is-dragging');
      wake();
      if (!d.moved) { if (e && e.type === 'pointerup') tapped(); return; }
      if (!ride) return;
      lastTap = Date.now();
      fitted(false);
      if (ride.y < 40) { land(0, 0); return; }                          // near the top (less than a row of chips): folded
      if (ride.y > ride.max - 48) { land(ride.max, 2); return; }        // near the bottom: the chips alone
      S.setMeta(sz.key, String(Math.round(ride.y)));
      land(Math.round(ride.y), 1);
    }
    knobs.forEach(function (k) {
      k.addEventListener('pointerdown', down);
      k.addEventListener('pointermove', move);
      k.addEventListener('pointerup', end);
      k.addEventListener('pointercancel', end);
      k.addEventListener('click', function (e) { e.preventDefault(); if (!e.detail && sz) tapped(); });   // (Enter or Space; a finger's tap is in end)
    });
    // the topics (Keywords, Journals, Authors): swiped between; a dot for each says which one shows
    var pager = names ? h('div.lib-pager', { role: 'group', 'aria-label': 'Topic' }, names.map(function (n, i) {
      return h('button.topic-dot', { type: 'button', 'aria-label': n, title: n, onclick: guard(function () { onPick(i); }) });
    })) : null;
    if (pager) pager.addEventListener('keydown', function (e) {
      var go = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, at = Array.prototype.indexOf.call(pager.children, e.target), to = pager.children[at + go];
      if (go && to) { e.preventDefault(); to.focus(); onPick(at + go); }
    });
    // (no middle button: the knob is tapped to open or fold, and dragged to put the split anywhere)
    var node = names ? h('div.fold-handle.has-topics', knobL, h('span.split-dots', { 'aria-hidden': 'true' }), alls, h('span.split-dots', { 'aria-hidden': 'true' }), knob) : h('div.fold-handle', h('span.fold-line'), knobL, knob);
    // the whole line is the grip (all dots), but for the buttons on it
    node.addEventListener('pointerdown', function (e) { if (names && !e.target.closest('button')) down(e); });
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
    wake();
    return { node: node, toggle: tapped, label: function (t) {
        if (pager) names.forEach(function (n, i) { var d = pager.children[i]; d.classList.toggle('is-on', n === t); d.setAttribute('aria-pressed', n === t ? 'true' : 'false'); });
        paintAll();
      },
      alls: alls, chipAll: chipAll, allFrom: function (fn) { allOf = fn; },   // fn(): the shown page's own All / None
      pager: pager,
      sizes: function (panel, view, key, setSplit) { sz = { panel: panel, view: view, key: key, setSplit: setSplit }; show(stored()); },
      paint: function (open, active, full) {
        var was = place;
        place = !open ? 0 : full ? 2 : 1;
        node.classList.toggle('is-open', !!open);
        node.classList.toggle('is-full', !!(open && full));
        node.classList.toggle('is-snapped', place !== 1);
        paintAll();
        node.classList.toggle('has-filter', !!active && !open);
        knobs.forEach(function (k) {
          k.classList.toggle('is-edge', place !== 1);
          k.setAttribute('aria-expanded', open ? 'true' : 'false');
          k.setAttribute('aria-label', 'Split: tap to fit the chips, tap again for the bottom, or drag');
        });
        if (!drag) show(stored());
        // once laid out: the sliders' least height (larger letters: more)
        if (sz && open) root.requestAnimationFrame(guard(least));
        if (was !== place) wake();
      } };
  }

  /**
   * A Concept's tree in a small window over the chips (nothing under it moves): a close button in its corner, and a
   * tap outside closes it too; timed: it goes by itself after three seconds unless touched. fill(box) draws its
   * content, again on refresh().
   */
  /**
   * One keyword in a Concept's window: a branch to its chip, and under it a branch to each of its aliases (the other
   * spellings that count as it; text only, they go on and off with it).
   */
  /**
   * Singular only: a plural is no keyword of its own here (the searches of the databases find plurals by themselves).
   * baseOf: a word's singular, as the search logic makes it (Genes, Gene: gene; Studies, Study: study).
   */
  function baseOf(w) {
    var f = TESS.logic.keyForms(w)[0] || U.fold(w);
    return f.replace(/(\w{3,})ies$/, '$1y');
  }
  /** items grouped by their singular: one shown for each (the singular itself when there, else the shortest). */
  function bySingular(items, nameOf) {
    var at = {}, out = [];
    items.forEach(function (it) {
      var b = baseOf(nameOf(it));
      if (!at[b]) { at[b] = { rep: it, all: [] }; out.push(at[b]); }
      var g = at[b];
      g.all.push(it);
      var n = nameOf(it), r = nameOf(g.rep);
      if (TESS.logic.keyForms(n)[0] === n.toLowerCase() && TESS.logic.keyForms(r)[0] !== r.toLowerCase() || n.length < r.length) g.rep = it;
    });
    return out;
  }
  /** How many papers, small in brackets after a name (count: (kind 'keyword' | 'alias', name) -> a number, or none). */
  function paperNote(count, kind, name) {
    var n = count ? count(kind, name) : null;
    return !n ? null : h('span.cw-count', { title: n + (n === 1 ? ' paper' : ' papers') }, '(' + n + ')');
  }
  function treeLeaf(box, last, chipEl, name, count) {
    box.appendChild(h('div.chip-tree-line' + (last ? '.is-end' : ''), h('span.chip-tree-cell', { 'aria-hidden': 'true' }), chipEl, paperNote(count, 'keyword', name)));
    // its aliases, singular only (none that is only its own plural)
    var own = baseOf(name);
    var al = bySingular(S.aliasesOf(name).filter(function (a) { return U.fold(a) !== U.fold(name) && baseOf(a) !== own; }), function (a) { return a; })
      .map(function (g) { return g.rep; });
    al.forEach(function (a, j) {
      box.appendChild(h('div.chip-tree-line.is-alias' + (j === al.length - 1 ? '.is-end' : ''),
        h('span.chip-tree-cell.is-pass' + (last ? '.is-gone' : ''), { 'aria-hidden': 'true' }), h('span.chip-tree-cell', { 'aria-hidden': 'true' }),
        h('span.cw-alias', a), paperNote(count, 'alias', a)));
    });
  }
  /** The click that ends a hold, swallowed (the chip may have been drawn anew under the finger meanwhile). */
  function swallowClick() {
    var doc = root.document, until = Date.now() + 1500;
    function eat(e) { doc.removeEventListener('click', eat, true); if (Date.now() < until) { e.stopPropagation(); e.preventDefault(); } }
    // (a new tap starts with a pointerdown: then nothing is swallowed)
    function fresh() { doc.removeEventListener('click', eat, true); doc.removeEventListener('pointerdown', fresh, true); }
    root.setTimeout(function () { doc.addEventListener('click', eat, true); doc.addEventListener('pointerdown', fresh, true); }, 0);
    root.setTimeout(fresh, 1500);
  }
  var openWin = null;
  function conceptWindowOpen() { return openWin; }
  function closeConceptWindow() {
    var w = openWin;
    if (!w) return;
    openWin = null;
    root.clearTimeout(w.timer);
    root.document.removeEventListener('pointerdown', w.outside, true);
    root.removeEventListener('resize', w.sized);
    if (w.node.parentNode) w.node.parentNode.removeChild(w.node);
    if (w.editing) {
      // edited: the Keywords tab's Back as it was, and the library drawn again with the changes
      treeBack = w.back;
      if (w.opts && w.opts.changed) { try { w.opts.changed(); } catch (e) { /* drawn next time */ } }
    }
    if (w.watch) w.watch.disconnect();
    if (w.mark) w.mark();   // (the chip back to its own colour)
  }
  /**
   * opts: { none: the No concept window, changed(newKey): called after an edit (the library draws again) }.
   * fill(box, w) draws the tree (not while editing: then the Tree of the Keywords tab is there).
   */
  function conceptWindow(anchor, title, fill, timed, key, opts) {
    closeConceptWindow();
    opts = opts || {};
    var doc = root.document;
    var box = h('div.cw-body.label-cloud');
    // no title (the chip it hangs from is its title): the window right under it, the tree's stem from its top edge;
    // on the right small boxed buttons: close, and edit. Edit: the Tree of the Keywords tab itself, for this Concept
    // only, in edit mode, with all its tools (add, rename, merge, delete, move, undo) in that column
    var stem = h('span.cw-stem', { 'aria-hidden': 'true' });
    function tool(cls, ic, label, fn) {
      var b = h('button.cw-tool.' + cls, { type: 'button', 'aria-label': label, title: label }, icon(ic, 12));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', guard(fn));
      return b;
    }
    var w = { node: null, timer: null, outside: null, key: key, watch: null, editing: false, name: title, opts: opts, back: null };
    // the tree in it: the Keywords tab's Tree itself, for this Concept only (its name on top), in view mode as in edit
    // mode (its pencil, or a name held, for edit mode: then only its + chips and boxes come)
    var mine = null;   // its Tree's Back (in edit mode, the Keywords tab's Back goes to it)
    function onEditing(on) {
      if (openWin !== w || on === w.editing) return;
      w.editing = on;
      if (on) { root.clearTimeout(w.timer); w.back = treeBack; treeBack = mine; node.classList.add('is-editing'); place(); return; }
      // edit mode off: the window stays (only its close button or a tap outside closes it), with the changes
      treeBack = w.back;
      node.classList.remove('is-editing');
      if (opts.changed) { try { opts.changed(); } catch (e) { /* drawn next time */ } }
      if (openWin === w) place();
    }
    function drawTree() {
      var back = treeBack;
      openKeywordTree(box, { only: opts.none ? ONLY_NONE : w.name, onPick: opts.pick, isOn: opts.picked, onEditing: onEditing });
      mine = treeBack; treeBack = back;
    }
    var tools = h('div.cw-tools', tool('cw-close', 'close', 'Close', closeConceptWindow));
    // the window further left than its chip (no room under it): the stem turns right with a rounded corner, and up
    // again to the top edge right under the chip (inside the window, a little room at its top for it)
    var NS = 'http://www.w3.org/2000/svg';
    var bendSvg = doc.createElementNS(NS, 'svg'), bendPath = doc.createElementNS(NS, 'path');
    bendSvg.setAttribute('class', 'cw-bend'); bendSvg.setAttribute('aria-hidden', 'true');
    bendSvg.appendChild(bendPath);
    var node = h('div.concept-window', { role: 'dialog', 'aria-label': 'Keywords of ' + title, style: '--c:' + labelColour(title) }, stem, bendSvg, tools, box);
    w.node = node;
    var r = anchor.getBoundingClientRect();
    /** Where the tree's first vertical line runs, from the window's inner left edge (its middle, half a pixel in). */
    function stemX() {
      var cell = Array.prototype.filter.call(box.querySelectorAll('.chip-tree-cell, .tree-cell'), function (c) {
        return root.getComputedStyle(c, '::before').display !== 'none' && c.getBoundingClientRect().width;   // (a line drawn: not a blank)
      })[0];
      if (!cell) return 7.5;
      var nb = node.getBoundingClientRect(), cb = cell.getBoundingClientRect();
      var cs = root.getComputedStyle(cell, '::before');
      var off = parseFloat(cs.left) || 0, bw = parseFloat(cs.borderLeftWidth) || parseFloat(cs.width) || 1;
      if (cs.left === 'auto' || isNaN(parseFloat(cs.left))) off = cb.width / 2;
      lineLook = { colour: cs.borderLeftColor || cs.backgroundColor, width: bw };
      return Math.round((cb.left - nb.left - B0 + off) * 2) / 2 + bw / 2;
    }
    var lineLook = null;   // the tree's own line (its colour and width): the stem and its bend drawn the same
    /** Whether the chip is the first in its row (nothing to its left on the same line): the window then hangs straight under it. */
    function firstInRow() {
      var a = anchor && anchor.parentNode;
      if (!a) return true;
      return !Array.prototype.some.call(a.querySelectorAll('.label-chip'), function (c) {
        if (c === anchor) return false;
        var b = c.getBoundingClientRect();
        return b.width && Math.abs(b.top - r.top) < 4 && b.right <= r.left + 1;
      });
    }
    var B0 = 2;
    function place() {
      var vw = root.innerWidth, vh = root.innerHeight;
      node.style.maxWidth = (vw - 16) + 'px';    // as wide as its tree needs (at most the screen)
      node.style.minWidth = ''; node.style.minHeight = '';   // (just as large as its tree: edit mode may make it larger)
      var width = Math.ceil(node.getBoundingClientRect().width) + 1;   // (rounded up: half a pixel less wraps a name)
      // under the chip, further left only to fit (never for the first chip in a row: it stays straight under it)
      var first = firstInRow();
      if (first) node.style.maxWidth = Math.max(160, vw - r.left - 8) + 'px';
      var left = first ? r.left : Math.max(8, Math.min(r.left, vw - width - 8));
      // and its left edge always within the screen's left third
      left = Math.min(left, Math.floor(vw / 3));
      if (first && left < r.left - 2) { first = false; node.style.maxWidth = (vw - 16) + 'px'; }
      node.style.maxWidth = Math.max(160, vw - left - 8) + 'px';   // (never past the screen's right edge)
      // wide enough that the bend reaches under its chip clear of the buttons (on the right)

      var top = r.bottom + 1;
      var bend = false;   // (no line to the chip: the Concept's name heads its tree)
      node.classList.toggle('has-bend', bend);
      node.style.left = left + 'px';
      // the stem's place: where the tree's own first line runs (measured, so the two always meet)
      var B = 2, STEM = 0;
      stem.style.display = 'none';
      if (lineLook) { stem.style.borderLeftColor = lineLook.colour; stem.style.borderLeftWidth = lineLook.width + 'px'; bendPath.style.stroke = lineLook.colour; bendPath.style.strokeWidth = String(lineLook.width); }
      if (bend) {
        var R = 0, TOP = 18, MID = 9;   // sharp corners; the room at the top
        var ax = r.left + Math.min(14, r.width / 2) - left - B;   // under the chip, in the window
        var X = Math.max(STEM + 2 * R + 2, Math.min(ax, node.clientWidth - 50));   // (never under the buttons)
        bendSvg.setAttribute('width', String(node.clientWidth)); bendSvg.setAttribute('height', String(TOP));
        bendPath.setAttribute('d', 'M' + STEM + ' ' + TOP + ' V' + MID + ' H' + X + ' V0');
      }
      // (too low on the screen for its buttons, or the keyboard is up: as much higher as they need)
      var need = w.editing ? 194 : 92;
      if (vh - top - 8 < need) top = Math.max(8, vh - 8 - need);
      node.style.left = left + 'px';
      node.style.top = top + 'px';
      node.style.maxHeight = (vh - top - 8) + 'px';
    }
    // the chip it hangs from stays as it is; every other chip shows its text only while the window shows (the chip
    // found again when the chips are drawn anew)
    function mark() {
      doc.body.classList.toggle('cw-open', openWin === w);
      if (!w.key) return;
      Array.prototype.forEach.call(doc.querySelectorAll('.label-chip.is-concept'), function (c) {
        var on = openWin === w && c.getAttribute('data-key') === w.key;
        if (c.classList.contains('is-linked') !== on) c.classList.toggle('is-linked', on);
      });
    }
    w.mark = mark;
    w.refresh = function () {
      if (w.editing) { place(); mark(); return; }   // (editing: the Tree draws itself)
      D.clear(box);
      if (opts.pick) drawTree(); else fill(box, w);
      place(); mark();
    };
    // a tap outside closes it, except while editing (then only its close button or the edit button does)
    w.sized = function () { if (openWin === w) place(); };
    root.addEventListener('resize', w.sized);
    w.outside = function (e) { if (!node.contains(e.target) && !w.editing && !(e.target.closest && e.target.closest('.dialog, .sheet, .toast'))) closeConceptWindow(); };
    doc.body.appendChild(node);
    openWin = w;
    w.refresh();
    if (root.MutationObserver && key) {
      w.watch = new root.MutationObserver(function () { mark(); });
      w.watch.observe(doc.getElementById('views') || doc.body, { childList: true, subtree: true });
    }
    root.setTimeout(function () { if (openWin === w) doc.addEventListener('pointerdown', w.outside, true); }, 0);
    if (timed) {
      w.timer = root.setTimeout(function () { if (openWin === w && !w.editing) closeConceptWindow(); }, 3000);
      node.addEventListener('pointerdown', function () { root.clearTimeout(w.timer); });
    }
    return w;
  }

  /** Wired to a chip window: a tap or a hold on an empty place in it sends the split all the way down, then all the way up. */
  function emptyTapSplits(box, onEmpty) {
    var hold = null, held = false;
    function empty(t) { return !(t.closest && t.closest('button, a, input, textarea, select, label, [role=button], .chip-tree-line, .lib-span')); }
    box.addEventListener('pointerdown', function (e) {
      held = false;
      if (e.button || !empty(e.target)) return;
      var x = e.clientX, y = e.clientY;
      root.clearTimeout(hold);
      hold = root.setTimeout(function () { held = true; guard(onEmpty)(); }, 550);
      box.addEventListener('pointermove', function mv(m) { if (Math.abs(m.clientX - x) + Math.abs(m.clientY - y) > 10) { root.clearTimeout(hold); box.removeEventListener('pointermove', mv); } });
    });
    function stop() { root.clearTimeout(hold); }
    box.addEventListener('pointerup', stop);
    box.addEventListener('pointercancel', stop);
    box.addEventListener('click', function (e) { if (held) { held = false; return; } if (empty(e.target)) guard(onEmpty)(); });
  }

  function spanSlider(at, onSet) {
    return timeMark(stepSlider(SPANS.map(function (x) { return [x[1], x[0] ? 'Published in the ' + x[2] : 'Published any time', x[2]]; }), at, onSet, 'Published within', 'left'));
  }
  function timeMark(sl) { sl.node.classList.add('time-span'); return sl; }
  /**
   * A slider of steps, standing beside the chips: items [[word, its label, its value text]] from top to bottom, on a
   * faint line; the knob, a pill, slides over them and takes in the word it is on. onSet(i) when slid or tapped.
   */
  function stepSlider(items, at, onSet, ariaLabel, side) {
    var last = Math.max(1, items.length - 1), now = at;
    // (for the keyboard and screen readers; the finger and the mouse are followed below)
    var input = h('input.lib-span-input', { type: 'range', min: '0', max: String(items.length - 1), step: '1', 'aria-label': ariaLabel, 'aria-orientation': 'vertical' });
    function place(i) { var f = i / last * 100; return 'top:' + f + '%;transform:translate(-50%,-' + f + '%)'; }
    var knobWord = h('span.lib-span-knob-word');
    var knob = h('span.lib-span-knob', { 'aria-hidden': 'true' }, knobWord);
    var ticks = h('div.lib-span-ticks', items.map(function (x, i) {
      return h('button.lib-span-tick', { type: 'button', tabindex: '-1', style: place(i), 'aria-label': x[1] || x[0], onclick: guard(function () { choose(i); }) }, x[0]);
    }), knob);
    var node = h('div.lib-span.is-' + side, h('div.lib-span-line', { 'aria-hidden': 'true' }), ticks, input);
    function choose(i) { if (i !== now) onSet(i); }
    input.addEventListener('input', function () { onSet(Number(input.value)); });
    // down the slider is on (a range by itself goes the other way)
    input.addEventListener('keydown', guard(function (e) {
      var d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); choose(Math.max(0, Math.min(items.length - 1, now + d)));
    }));
    var finger = null;
    function follow(e) {
      // the word nearest to the finger
      var best = now, far = Infinity;
      Array.prototype.forEach.call(ticks.querySelectorAll('.lib-span-tick'), function (t, i) {
        var b = t.getBoundingClientRect(), d = Math.abs((b.top + b.bottom) / 2 - e.clientY);
        if (d < far) { far = d; best = i; }
      });
      choose(best);
    }
    node.addEventListener('pointerdown', guard(function (e) {
      if (e.button) return;
      finger = e.pointerId;
      try { node.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      follow(e);
    }));
    node.addEventListener('pointermove', guard(function (e) { if (finger === e.pointerId) follow(e); }));
    ['pointerup', 'pointercancel'].forEach(function (ev) { node.addEventListener(ev, function () { finger = null; }); });
    function paint(i) {
      now = i;
      input.value = String(i);
      input.setAttribute('aria-valuetext', items[i][2] || items[i][0]);
      knobWord.textContent = items[i][0];
      // (the turned pill is longer than its word: moved so its word lies exactly on the one under it)
      var f = i / last;
      knob.setAttribute('style', side === 'right' ? 'top:calc(' + f * 100 + '% + ' + (f * 14 - 7) + 'px);transform:translate(-50%,-' + f * 100 + '%)' : place(i));
      Array.prototype.forEach.call(ticks.querySelectorAll('.lib-span-tick'), function (b, j) { b.classList.toggle('is-on', j === i); });
    }
    paint(at);
    return { node: node, paint: paint };
  }

  // top to bottom: the last week, then ever further back, then all
  var SPANS = [[7, '1 wk', 'last week'], [31, '1 mo', 'last month'], [183, '6 mo', 'last 6 months'],
    [366, '1 y', 'last year'], [731, '2 y', 'last 2 years'], [0, 'All', 'any time']];
  var SPAN_ALL = SPANS.length - 1;
  /** The place on the slider of a span in days (0: all). */
  function spanAt(days) { for (var i = 0; i < SPANS.length; i++) if (SPANS[i][0] === days) return i; return SPAN_ALL; }

  function buildFolders() {
    var BOX = 8;            // papers shown in a shelf box before "Show all"
    var PAGE = 60;          // papers per page in a flat list (search results)
    // the chips switched on (folded keys), all on one page, the one that filters: a paper stays if it has one of them.
    // Every chip starts off and nothing is filtered
    var path = [];
    var hist = [[]], hi = 0;  // the choices made, for the phone's back button
    // the timeline starts at all, every visit: every paper shows
    var span = SPAN_ALL;
    // as in the Public library: the arrow between the chips and the papers opens and folds the filters; X takes them off
    var filterOpen = S.getMeta('library_filter_open', '1') !== '0';
    var splitFull = false;   // the split all the way down: the chips alone
    function setSplit(open, full) {
      filterOpen = open; splitFull = open && full;
      S.setMeta('library_filter_open', filterOpen ? '1' : '0'); paintFilter();
    }
    var fold = foldHandle(function () {
      // a tap: folded up opens to the middle; the middle folds up; all the way down comes back to the middle
      setSplit(!filterOpen || splitFull, false);
    }, ['Keywords', 'Journals', 'Authors'], guard(function (i) {
      // a topic's dot: that page's chips slide in, as with a swipe, and the shelves follow
      if (i === libPage) return;
      var to = kwPages.children[i].offsetLeft - kwPages.children[0].offsetLeft;
      if (kwPages.clientWidth) { kwPages.slideTo(i); return; }   // the scroll does the rest
      libPage = i; paintPager(); kwPages.scrollLeft = to; render(true);   // the filters folded away: the papers alone
    }));
    // on the split bar, at its left: one button; tapped, it goes all papers, then only one star, only two, only three,
    // and back (another member's library: their stars are not shared, so it hides)
    var starsOnly = 0;   // all papers at first
    var starPick = h('button.star-pick', { type: 'button', onclick: guard(function () {
      starsOnly = (starsOnly + 1) % 4; paintStars(); paintFilter(); render(); body.scrollTop = 0;
    }) });
    function paintStars() {
      // (the three stars and the word never move: the stars fill, and All is faint while there are fewer)
      D.clear(starPick);
      for (var i = 1; i <= 3; i++) starPick.appendChild(h('span.star-dot', { 'class': i <= starsOnly ? 'is-on' : '' }, i <= starsOnly ? '\u2605' : '\u2606'));
      starPick.appendChild(h('span.star-all', 'All'));
      starPick.classList.toggle('is-on', starsOnly > 0);
      starPick.setAttribute('aria-label', starsOnly ? 'Only papers with ' + plural(starsOnly, 'star') + '; tap for ' + (starsOnly === 3 ? 'all papers' : plural(starsOnly + 1, 'star')) : 'All papers; tap for papers with one star');
    }
    paintStars();
    fold.alls.insertBefore(starPick, fold.alls.firstChild);   // on the line, before the view
    // whose library this is (yours, or someone's shared with you) is chosen in the three-stripe menu: My library.
    // Someone else's: the search box names them
    var mineHere = !(visit && S === visit.store);
    var shown = 0, flatIds = [];
    var folderQuery = '';
    // on the split line, three views in turn: the papers in boxes (the start, compact by author and date), one by one
    // newest published first, one by one newest added first
    var boxView = S.getMeta('private_flat', '') === '';
    var byAddedView = S.getMeta('private_flat', '') === '2';
    var boxBtn = D.iconButton('groups', 'Show the papers one by one, newest published first', guard(function () {
      if (boxView) { boxView = false; byAddedView = false; } else if (!byAddedView) byAddedView = true; else { boxView = true; byAddedView = false; }
      S.setMeta('private_flat', boxView ? '' : byAddedView ? '2' : '1'); paintBoxBtn(); render(); body.scrollTop = 0;
    }), 'feed-boxes');
    function paintBoxBtn() {
      viewIcon(boxBtn, boxView ? true : byAddedView ? 'added' : 'published');
      boxBtn.setAttribute('aria-pressed', boxView ? 'true' : 'false');
      boxBtn.setAttribute('aria-label', boxView ? 'Show the papers one by one, newest published first'
        : byAddedView ? 'Show the papers in boxes' : 'Show the papers one by one, newest added first');
    }
    paintBoxBtn();
    // the Concepts and keywords that match what is typed: one tapped filters the papers by it
    var logicBtn = logicButton(function () { render(); body.scrollTop = 0; });
    var kwRow = kwMatchRow(function (kind, name) {
      top.set(''); folderQuery = ''; kwRow.update('');
      go([kind === 'c' ? 'c:' + U.fold(name) : kwKey(name)]);
    });
    var top = ribbon(mineHere ? 'Search library' : 'Search ' + firstName(visit.name) + '\u2019s library', function (q) {
      if (ask.input(q)) { kwRow.update(''); if (folderQuery) { folderQuery = ''; render(); } return; }   // /api first: a question to the AI
      folderQuery = q; kwRow.update(q); render(); body.scrollTop = 0;
    }, function () {
      openMainMenu();
    }, 'Menu', [logicBtn, fold.chipAll]);
    fold.alls.appendChild(boxBtn);   // on the split line, after the stars
    // a search that starts with /api: the AI is asked which of the papers shown here fit
    function askItem(r) { return { key: r.id, id: r.id, pdf: r.pdf, find: !!(r.doi || r.pmid || r.pmcid || r.url) }; }
    var askOf = {
      where: function () { return 'your library' + (path.length || SPANS[span][0] || starsOnly ? ', as filtered now' : ''); },
      scope: function () {
        return OWN.rowsFor(scopeIds).map(askItem);
      },
      load: function (p) { var r = OWN.get(p.id); if (r && r.pdf) p.size = r.pdfSize; return r; },
      keep: function (p, file, size) {
        var r = OWN.get(p.id);
        if (!r) { bridge.deleteFile(file); return false; }
        var old = OWN.setPdf(p.id, file, M.pdfDisplayName(r), size || 0);
        if (old) bridge.deleteFile(old);
        return true;
      },
      changed: function () { render(); body.scrollTop = 0; }
    };
    var ask = askBox(askOf);
    askOnEnter(top, ask);
    // three pages side by side, swiped between: Concepts and keywords (one page: the Concepts first), Journals, then the
    // authors you read or follow. Each page's name switches all its chips off or on. The time strip sits under them.
    var cloudC = h('div.label-cloud', { role: 'group', 'aria-label': 'Concepts' });
    var cloudK = h('div.label-cloud', { role: 'group', 'aria-label': 'Keywords' });
    var cloudJ = h('div.label-cloud', { role: 'group', 'aria-label': 'Journals' });
    var cloudA = h('div.label-cloud', { role: 'group', 'aria-label': 'Authors you read or follow' });
    var PAGES = [['k', 'Keywords', [cloudC, cloudK]], ['j:', 'Journals', [cloudJ]], ['a:', 'Authors', [cloudA]]];
    // prefix 'k': a Concept or a keyword (the first page); '': a keyword only; 'c:', 'j:', 'a:': a Concept, journal, author
    function onPage(k, prefix) { return prefix === 'k' ? k.indexOf('c:') === 0 || !/^[cja]:/.test(k) : prefix ? k.indexOf(prefix) === 0 : !/^[cja]:/.test(k); }
    // a keyword's key: its folded name, set apart when it happens to start like a Concept, journal or author key (A:B testing)
    function kwKey(t) { var k = U.fold(t); return /^[cja]:/.test(k) ? '\u0001' + k : k; }
    // each page: its name, and at its right a small square: a cross while chips of the page are on (tapped: they go
    // off, the square empty); tapped again, the same chips come back, unless a chip was tapped in between
    var heads = PAGES.map(function (pg) {
      var box = filterBox(guard(function () {
        if (path.length) { headMemo = path.slice(); go([]); }
        else if (headMemo) { var back = headMemo; headMemo = null; go(back); }
      }));
      // All: every chip of the page on; then None: every chip off (also when only some were on)
      var allBtn = h('button.filter-all', { type: 'button', onclick: guard(function () {
        var i = PAGES.indexOf(pg);
        headMemo = null;
        if (activePage() === i && path.length) { go([]); return; }
        var keys = [];
        pg[2].forEach(function (cl) { Array.prototype.forEach.call(cl.querySelectorAll('.label-chip[data-key]'), function (c) { var k = c.getAttribute('data-key'); if (keys.indexOf(k) < 0) keys.push(k); }); });
        if (keys.length) go(keys);
      }) }, 'All');
      allBtn.paint = function (on) { allBtn.textContent = on ? 'None' : 'All'; allBtn.setAttribute('aria-label', on ? 'Every chip of ' + pg[1] + ' off' : 'Every chip of ' + pg[1] + ' on'); };
      allBtn.paint(false);
      var head = h('div.filter-head.is-toggle.kw-head.has-all', allBtn);
      head.box = box;   // (kept for its state; not shown)
      head.allBtn = allBtn;
      return head;
    });
    var kwPages = h('div.kw-pages', PAGES.map(function (pg, i) {
      return holdHead(h('div.kw-page' + (i ? '.kw-page' + (i + 1) : '.kw-page1'), h('div.filter-sec.is-open', heads[i], h('div.filter-body', pg[2]))));
    }));
    fitPages(kwPages);
    var libPage = 0, pageTimer = null;   // the page shown, which also decides the shelves: Concepts and keywords to begin with
    function paintPager() {
      fold.allFrom(function () { return heads[libPage].allBtn; });
      fold.label(PAGES[libPage][1]);
      muteRow();
    }
    kwPages.addEventListener('scroll', function () {
      var w = kwPages.clientWidth || 1, i = Math.round(kwPages.scrollLeft / w);
      if (i !== libPage && i >= 0 && i < PAGES.length) { libPage = i; paintPager(); }
    }, { passive: true });
    // once the strip has stopped: the shelves follow the page (the chips above stay as they are, so nothing flashes)
    var shelvesFor = 0;
    kwPages.onSettle(guard(function () { if (libPage !== shelvesFor) render(true); }));
    var pagedOnce = false;
    // how recent on top, then the page dots and the chips
    var slider = spanSlider(span, function (i) { setSpan(i); });
    var labelsBox = h('div.labels-top.filter-panel.lib-top',
      h('div.labels-inner', fold.pager, h('div.feed-filters', h('div.filter-secs', kwPages))), slider.node);
    // a tap or a hold on an empty place among the chips: the split all the way down, then all the way up
    emptyTapSplits(labelsBox, function () { if (!chipsAway) fold.toggle(); });
    var body = h('div.view-body.paper-list', { role: 'list' });
    // + adds papers here, where they land (hidden while choosing papers and in someone else's library)
    // (papers are added from the three-stripe menu: Add papers)
    var el = h('section.view.view-folders', top.node, kwRow.node, ask.node, labelsBox, fold.node, body);
    fold.sizes(labelsBox, el, 'library_split_px', setSplit);
    var remark = picksFirst(body, function () {
      var p = {};
      path.forEach(function (k) {
        if (k.indexOf('c:') === 0) conceptWords(k.slice(2)).forEach(function (w) { p[U.fold(w)] = 1; });
        else if (!/^[ja]:/.test(k)) p[k.replace(/^\u0001/, '')] = 1;
      });
      return p;
    });
    // held papers are chosen to be deleted together (not dragged onto a label); leaving, papers swiped left are removed
    var view = { el: el, body: body, canMove: false, onHide: guard(removeDoomed), bulkEdit: mineHere, askAbout: mineHere ? function (ids) { openAskPapers(askOf, OWN.rowsFor(ids.map(Number)).map(askItem)); } : null, allIds: function () { return shownIds; } };
    var scopeIds = [], shownIds = [];   // the papers the chips, the stars and the time leave; and those of them now shown
    // a note being written: the chips fold away (for now; the setting stays)
    // (folds the chips away; gives back what brings them back as they were, or null)
    view.foldFilters = function () { if (!filterOpen) return null; var was = splitFull; filterOpen = false; paintFilter(); return function () { filterOpen = true; splitFull = was; paintFilter(); }; };
    // for the tour: what is chosen now, and the screen arranged for a step. reload: S is another library (the tour's
    // examples, or yours again), so everything starts as that library's settings say; clear: nothing chosen or searched
    view.peek = function () { return { path: path.join('|'), page: libPage, span: span, open: filterOpen, boxes: boxView, added: byAddedView, q: folderQuery }; };
    view.arrange = function (o) {
      o = o || {};
      if (o.reload) {
        filterOpen = S.getMeta('library_filter_open', '1') !== '0';
        boxView = S.getMeta('private_flat', '') === '';
        byAddedView = S.getMeta('private_flat', '') === '2';
        openShelves = {}; ixMemo = null; ixKey = ''; pagedOnce = false;
        o.clear = true; o.page = 0;
      }
      if (o.clear || simple()) { path = []; hist = [[]]; hi = 0; headMemo = null; span = SPAN_ALL; slider.paint(span); }   // (Simple: no chips, no timeline)
      if (o.clear) { folderQuery = ''; top.set(''); ask.clear(); }
      else if (simple()) ask.clear();
      if (typeof o.open === 'boolean') filterOpen = o.open;
      if (typeof o.boxes === 'boolean') { boxView = o.boxes; if (o.boxes) byAddedView = false; }
      paintBoxBtn();
      render(); body.scrollTop = 0;
      if (typeof o.page === 'number' && kwPages.children[o.page]) { libPage = o.page; kwPages.scrollLeft = kwPages.children[o.page].offsetLeft; paintPager(); render(); }
    };
    // swiping the shelves sideways goes to the next (or previous) topic page, and the shelves follow
    function paintFilter() {
      var on = path.length > 0 || SPANS[span][0] > 0 || starsOnly > 0;
      if (!filterOpen) splitFull = false;
      var open = filterOpen || chipsAway;   // (in the left column of a wide screen: always open)
      fold.paint(open, on, splitFull && !chipsAway);
      labelsBox.classList.toggle('is-open', open);
      el.classList.toggle('has-filter-open', open && !chipsAway);
      el.classList.toggle('split-full', open && splitFull && !chipsAway);
      labelsBox.setAttribute('aria-hidden', open ? 'false' : 'true');
      if ('inert' in labelsBox) labelsBox.inert = !open;
      muteRow();
    }
    // the matches under the search wait while the first page shows them itself (Concepts with their trees, then keywords)
    function muteRow() { kwRow.node.classList.toggle('is-muted', (filterOpen || chipsAway) && libPage === 0); }
    // a wide screen: the chips and their sliders go to the left column, the papers fill this one
    var chipsAway = false, chipBar = null, chipQuery = '';
    view.chipParts = {
      away: function (col) {
        chipsAway = true;
        col.appendChild(h('p.chipcol-title', mineHere ? 'Personal library' : firstName(visit.name) + '\u2019s library'));
        // a search box of its own above the chips (Concepts and keywords); the papers keep theirs on the right
        if (!chipBar) chipBar = ribbon('Search Concepts and keywords', function (t) { chipQuery = t; render(); }, null);
        col.appendChild(chipBar.node); col.appendChild(fold.node); col.appendChild(labelsBox);
        paintFilter();
      },
      home: function () {
        chipsAway = false;
        el.insertBefore(labelsBox, body); el.insertBefore(fold.node, body);
        el.insertBefore(kwRow.node, el.firstChild); el.insertBefore(top.node, el.firstChild);
        paintFilter();
      }
    };
    var observer = null;

    function setSpan(i) {
      slider.paint(i);
      if (i === span) return;
      span = i;
      render(); body.scrollTop = 0;
    }
    function since() {
      var days = SPANS[span][0];
      if (!days) return '';
      var d = new Date(Date.now() - days * 86400000);
      return d.toISOString().slice(0, 10);
    }

    /** Choose these keywords: kept in the history, so the back button steps through it. */
    function go(next) {
      next = withLeaves(next, path);
      hist = hist.slice(0, hi + 1);
      hist.push(next.slice());
      hi = hist.length - 1;
      path = next.slice();
      render(); body.scrollTop = 0;
    }
    function step(d) {
      if (hi + d < 0 || hi + d >= hist.length) return;
      hi += d; path = hist[hi].slice();
      render(); body.scrollTop = 0;
    }
    function pageOf(k) { for (var i = 0; i < PAGES.length; i++) if (onPage(k, PAGES[i][0])) return i; return -1; }
    /** The page whose chips filter (-1: none). */
    function activePage() { return path.length ? pageOf(path[0]) : -1; }
    // a Concept switched on brings all its keywords (its tree's leaves) on; each can then be switched off and on alone,
    // and the Concept stands for the leaves on (and a keyword spelled as it). cmap: the Concepts by key (buildIndex).
    var cmap = {};
    var NONE = 'c:\u0002none';   // the keywords in no Concept, as one more Concept, last
    function leavesOf(k) {
      if (k.indexOf('c:') !== 0) return null;
      if (!cmap[k]) S.concepts().forEach(function (c) { if ('c:' + U.fold(c.name) === k) cmap[k] = { key: k, name: c.name, words: c.words.map(kwKey), labels: c.words.slice(), same: kwKey(c.name) }; });
      return cmap[k] || null;
    }
    /** next, with the leaves of each Concept just switched on (not on in before) switched on too. */
    function withLeaves(next, before) {
      var out = next.slice();
      next.forEach(function (k) {
        var c = before.indexOf(k) < 0 && leavesOf(k);
        if (c) c.words.forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); });
      });
      return out;
    }
    /** A keyword on only as a leaf of a Concept that is on (it makes no box or filter of its own). */
    function absorbed(k) { return k.indexOf('c:') !== 0 && path.some(function (c) { var x = leavesOf(c); return x && x.words.indexOf(k) >= 0; }); }
    /** Whether a paper has a chip; a Concept on: one of its leaves that are on, or the keyword spelled as it. */
    function hasKey(p, k) {
      var c = path.indexOf(k) >= 0 && leavesOf(k);
      if (!c) return !!p.keys[k];
      return !!(p.keys[c.same] || c.words.some(function (w) { return path.indexOf(w) >= 0 && p.keys[w]; }));
    }
    /** A paper stays if it has one of the chips switched on (or none is). */
    // (AND: every chip on, a Concept by one of its keywords on; a keyword on only as a Concept's leaf is not a chip of its own)
    function keeps(p) {
      if (!path.length) return true;
      if (chipsAnd()) return path.filter(function (k) { return !absorbed(k); }).every(function (k) { return hasKey(p, k); });
      return path.some(function (k) { return hasKey(p, k); });
    }
    // one page filters at a time: the chips of every other page show off. headMemo: the chips switched off by a page's
    // square, to bring back
    var headMemo = null;
    function isOn(k, i) { return activePage() === i && path.indexOf(k) >= 0; }
    /** A chip tapped: on or off; on a page other than the one that filters, that filter goes and this chip alone is on. */
    function toggleKey(key) {
      headMemo = null;
      if (activePage() !== pageOf(key)) { go([key]); return; }
      var c = leavesOf(key);
      // a Concept off: its leaves go with it (on again: all of them again)
      if (path.indexOf(key) >= 0) go(path.filter(function (k) { return k !== key && !(c && c.words.indexOf(k) >= 0); }));
      else go(path.concat([key]));
    }
    /** A chip tapped among the matches of the search: the search box empties and that chip alone is on. */
    function fromSearch(key) {
      top.set(''); folderQuery = ''; kwRow.update('');
      headMemo = null;
      go([key]);
    }
    /** Only the papers with this keyword (a keyword tapped on a paper's page). */
    view.showTag = function (t) {
      headMemo = null;
      go([kwKey(t)]);
    };

    /** What holding a keyword offers: put it in a Concept, or take it out of one. */
    function chipMenu(name, key) {
      var cs = S.concepts();
      var items = cs.map(function (c, i) {
        var has = c.words.some(function (w) { return kwKey(w) === key; });
        return { icon: 'shelf', label: (has ? 'In Concept ' : 'Add to Concept ') + c.name, hint: has ? 'Tap to take it out' : c.words.slice(0, 4).join(', '),
          action: guard(function () {
            var list = S.concepts();
            var w = list[i].words.filter(function (x) { return kwKey(x) !== key; });
            if (!has) w.push(name);
            if (!w.length) { D.toast('A Concept needs at least one keyword'); return; }
            list[i] = { name: list[i].name, words: w };
            S.setConcepts(list);
            D.toast(has ? name + ' taken out of ' + c.name : name + ' added to ' + c.name);
          }) };
      });
      if (!cs.length) items.push({ icon: 'plus', label: 'New Concept', hint: 'No Concepts yet', action: guard(function () { editConcept(null, null, name); }) });
      D.actionSheet(name, items);
    }

    // holding a keyword opens its menu (Concepts); a tap chooses it. No dragging.
    var CHIP_HOLD_MS = 450;
    function chip(name, key, isOn, kind, tap, onTap) {
      var c = h('button.label-chip', { type: 'button', 'class': (isOn ? 'is-on' : '') + (kind === 'concept' ? ' is-concept' : ''), 'aria-pressed': isOn ? 'true' : 'false',
        'data-key': key, style: '--c:' + labelColour(name) }, name);
      cloudOf[key] = 1;
      if (kind === 'found' || (kind && tap)) { c.addEventListener('click', guard(function () { fromSearch(key); })); return c; }
      if (kind) { c.addEventListener('click', guard(function () { toggleKey(key); })); return c; }
      var timer = null, from = null, held = false;
      function stop() { if (timer) { root.clearTimeout(timer); timer = null; } }
      c.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        held = false; from = [e.clientX, e.clientY];
        stop();
        timer = root.setTimeout(guard(function () {
          timer = null; held = true;
          if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (er) { /* none */ } }
          chipMenu(name, key);   // (its aliases are in its Concept's window already)
        }), CHIP_HOLD_MS);
      });
      c.addEventListener('pointermove', function (e) { if (from && (Math.abs(e.clientX - from[0]) > 8 || Math.abs(e.clientY - from[1]) > 8)) stop(); });
      c.addEventListener('pointerup', stop);
      c.addEventListener('pointercancel', stop);
      c.addEventListener('pointerleave', stop);
      c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      c.addEventListener('click', guard(function () {
        if (held) { held = false; return; }   // the click that ends a hold
        if (onTap) onTap(key); else toggleKey(key);
      }));
      return c;
    }
    /**
     * A Concept's chip: a tap switches it (and all its keywords) on or off; a hold shows its tree in a window until it
     * is closed. Thick when on; thick and dashed when only some of its
     * keywords are on.
     */
    function conceptChip(c) {
      var part = partOf(c);
      var el = h('button.label-chip.is-concept', { type: 'button', 'class': (isOn(c.key, 0) ? 'is-on' : '') + (part ? ' is-part' : ''),
        'aria-pressed': isOn(c.key, 0) ? 'true' : 'false', 'data-key': c.key, style: '--c:' + labelColour(c.name) }, c.name);
      cloudOf[c.key] = 1;
      var timer = null, from = null, held = false;
      function stop() { if (timer) { root.clearTimeout(timer); timer = null; } }
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        held = false; from = [e.clientX, e.clientY]; stop();
        timer = root.setTimeout(guard(function () {
          timer = null; held = true;
          if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (er) { /* none */ } }
          // held: its tree in a window under it (on or off as it was); no keywords under it: switched as by a tap
          if (!showTree(c.key, el, false)) { swallowClick(); toggleKey(c.key); closeConceptWindow(); }
        }), CHIP_HOLD_MS);
      });
      el.addEventListener('pointermove', function (e) { if (from && (Math.abs(e.clientX - from[0]) > 8 || Math.abs(e.clientY - from[1]) > 8)) stop(); });
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointercancel', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      el.addEventListener('click', guard(function () {
        if (held) { held = false; return; }
        toggleKey(c.key);   // (its window only when held)
        closeConceptWindow();
      }));
      return el;
    }
    /** Some, not all, of a Concept's keywords on. */
    function partOf(c) {
      var x = leavesOf(c.key);
      if (!x || !isOn(c.key, 0)) return false;
      var ws = leafGroups(x).map(function (g) { return g.rep; });
      return ws.some(function (w) { return !isOn(w, 0); }) && ws.some(function (w) { return isOn(w, 0); });
    }
    function cloudHas(w) { return !labelsFor || labelsFor.names[w] !== undefined; }
    /** The window with a Concept's tree: its keywords, each tapped on or off. */
    function chipByKey(scope, key) {
      var all = scope.querySelectorAll('.label-chip.is-concept');
      for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-key') === key) return all[i];
      return null;
    }
    /** Its window; false (and nothing shown) when it has no keywords under it. */
    function showTree(key, anchor, timed) {
      var x = leavesOf(key);
      // a Concept with no keywords under it: its window all the same, the tree of one (to add keywords to it); No concept
      // with none: no window
      var concept = key !== NONE && key.indexOf('c:') === 0 && S.concepts().some(function (c) { return 'c:' + U.fold(c.name) === key; });
      if (!x && concept) x = { name: S.concepts().filter(function (c) { return 'c:' + U.fold(c.name) === key; })[0].name, words: [] };
      if (!x || (!concept && !leafGroups(x, true).length)) return false;
      conceptWindow(anchor, x.name || (labelsFor && labelsFor.names[key]) || key.slice(2), function (box, w) {
        // (a keyword spelled as the Concept is the Concept itself: no branch of its own)
        // singular only: a plural goes on and off with its singular, without a branch of its own
        var cx = leavesOf(w.key) || x;
        var gs = leafGroups(cx, true);
        if (!gs.length) { box.appendChild(h('p.kw-hint', 'No keywords here.')); return; }
        gs.forEach(function (g, i) {
          var nm = nameOfLeaf(cx, g.rep);
          var c = chip(nm, g.rep, isOn(g.rep, 0), null, false, function () { tapLeaf(w.key, g.all); });
          // (how many papers in your library: a keyword by the papers that have it (or its plural), an alias by the papers
          // that say it)
          treeLeaf(box, i === gs.length - 1, c, nm, function (kind, n) {
            return kind === 'keyword' ? S.paperCount(g.all.map(function (k) { return nameOfLeaf(cx, k); })) : S.paperCount([n], [n]);
          });
        });
      }, timed, key, { none: key === NONE, changed: function () { labelsFor = null; cmap = {}; render(true); },
        // (the window's tree: a keyword tapped goes on or off, by its singular; the Concept's name, the Concept)
        pick: function (info) {
          if (info.kind === 'concept') { toggleKey(key); var w = conceptWindowOpen(); if (w) w.refresh(); return; }
          var g = groupOf(info.word);
          if (g) tapLeaf(key, g.all);
        },
        picked: function (info) {
          if (info.kind === 'concept') return isOn(key, 0);
          var g = groupOf(info.word);
          return !!g && isOn(g.rep, 0);
        } });
      function groupOf(word) {
        var cx = leavesOf(key) || x, b = baseOf(word);
        return leafGroups(cx, true).filter(function (g) { return g.all.some(function (k) { return baseOf(nameOfLeaf(cx, k)) === b; }); })[0];
      }
      return true;
    }
    /** A keyword tapped in a Concept's window: on or off; the Concept on while one of its keywords is. */
    function nameOfLeaf(x, k) { return (labelsFor && labelsFor.names[k]) || (x.labels && x.labels[x.words.indexOf(k)]) || k; }
    /** A Concept's keywords on these papers, by their singular (its own name left out: that is the Concept). */
    function leafGroups(x, all) {
      var ws = x.words.filter(function (w) { return (all || cloudHas(w)) && w !== x.same && baseOf(nameOfLeaf(x, w)) !== baseOf(x.name || ''); });
      return bySingular(ws, function (w) { return nameOfLeaf(x, w); });
    }
    function tapLeaf(ckey, leaves) {
      var x = leavesOf(ckey);
      var on = isOn(leaves[0], 0);
      var next = path.filter(function (k) { return leaves.indexOf(k) < 0 && k !== ckey && onPage(k, 'k'); });
      if (!on) next = next.concat(leaves);
      if (x && x.words.some(function (w) { return next.indexOf(w) >= 0; })) next.push(ckey);
      hist = hist.slice(0, hi + 1); hist.push(next.slice()); hi = hist.length - 1;
      path = next;
      render();
      var w = conceptWindowOpen();
      if (w) w.refresh();
    }

    // what each paper carries: its keywords (folded), and as c:, j: and a: its Concepts (any of their keywords), its
    // journal, and the authors you read or follow who wrote it
    function readAuthors() {
      var seen = {}, out = [];
      S.follows().filter(function (f) { return f.kind === 'author'; }).map(function (f) { return f.label; }).concat(followedNames).forEach(function (n) {
        var k = 'a:' + U.fold(displayName(n));
        if (!seen[k]) { seen[k] = 1; out.push({ key: k, name: displayName(n), id: O.authorKey(n) }); }
      });
      return out;
    }
    // the index is the same until the library, the search, the time, the Concepts or whom you read change: kept, so a
    // tap on a chip or the view button does not work it out again for every paper
    var ixMemo = null, ixKey = '';
    function indexOf(list) {
      var cs = S.concepts();
      var who = readAuthors();
      var sig = list.length + '|' + JSON.stringify(cs) + '|' + who.map(function (a) { return a.key; }).join(',');
      if (ixMemo && ixMemo.list === list && ixKey === sig) return ixMemo.ix;
      var ix = buildIndex(list, cs, who);
      ixMemo = { list: list, ix: ix }; ixKey = sig;
      return ix;
    }
    function buildIndex(list, concepts, who) {
      var names = {};
      var cs = concepts.map(function (c) { return { key: 'c:' + U.fold(c.name), name: c.name, words: c.words.map(kwKey), labels: c.words.slice(), same: kwKey(c.name) }; });
      cs.forEach(function (c) { names[c.key] = c.name; });
      who.forEach(function (a) { names[a.key] = a.name; });
      // which of the people you read an author name is: worked out once per name (the same names recur across papers)
      var families = {};
      who.forEach(function (a) { families[a.id.family] = 1; });
      var whoOf = {};
      function readersIn(n) {
        if (whoOf[n] !== undefined) return whoOf[n];
        var flipped = n.indexOf(',') > 0 ? n.split(',')[1].trim() + ' ' + n.split(',')[0].trim() : n;
        var k1 = O.authorKey(n), k2 = flipped === n ? k1 : O.authorKey(flipped), hit = [];
        // no one you read has either family name (or the whole name, for a literal one): no need to compare each
        if (families[k1.family] || families[k2.family] || families[k1.full] || families[k2.full]) {
          who.forEach(function (a) { if (O.sameKey(a.id, k1) || O.sameKey(a.id, k2)) hit.push(a.key); });
        }
        return (whoOf[n] = hit);
      }
      var journalOf = {};
      // the keywords in no Concept (nor spelled as one) gather under a Concept of their own: No concept
      var inAnyC = {}, free = {}, freeKeys = [];
      cs.forEach(function (c) { inAnyC[c.same] = 1; c.words.forEach(function (w) { inAnyC[w] = 1; }); });
      names[NONE] = 'No concept';
      var out = list.map(function (p) {
        var keys = {};
        p.tags.forEach(function (t) { var k = kwKey(t); keys[k] = 1; if (!names[k]) names[k] = t; });
        cs.forEach(function (c) { if (keys[c.same] || c.words.some(function (w) { return keys[w]; })) keys[c.key] = 1; });
        Object.keys(keys).forEach(function (k) {
          if (inAnyC[k] || !onPage(k, '')) return;
          keys[NONE] = 1;
          if (!free[k]) { free[k] = 1; freeKeys.push(k); }
        });
        if (p.journal) {
          var j = journalOf[p.journal] || (journalOf[p.journal] = M.cleanJournal(p.journal));
          var jk = 'j:' + U.fold(j); keys[jk] = 1; if (!names[jk]) names[jk] = shortJournal(j);
        }
        if (who.length) (p.authors || []).forEach(function (n) { readersIn(n).forEach(function (k) { keys[k] = 1; }); });
        return { id: p.id, keys: keys, date: p.date, priority: p.priority || 0 };
      });
      cmap = {};
      cs.forEach(function (c) { cmap[c.key] = c; });
      freeKeys.sort(function (a, b) { return U.fold(names[a]).localeCompare(U.fold(names[b])); });
      cmap[NONE] = { key: NONE, name: 'No concept', words: freeKeys, labels: freeKeys.map(function (k) { return names[k]; }), same: '\u0000' };
      return { list: out, names: names, concepts: cs, authors: who };
    }

    /** The filters, page by page; a chip that is on is solid, one switched off outlined. Concepts: the same chips, dashed. */
    // the chips stay as they are when the papers' index is the same and every chip switched on has one: only their
    // on and off change (rebuilding thousands of chips took a third of a second on a big library)
    var labelsFor = null, labelsQ = null, labelsOpen = null, cloudOf = {};
    /**
     * The first page: Concepts (dashed) first, then the keywords in none of them, then the rest. While the search has
     * three letters or more: the Concepts that match (by name or by one of their keywords), each with the tree of its
     * keywords under it, then the keywords that match (by name or alias).
     */
    // (a keyword on as a leaf of another Concept that is on does not open this one: only one on alone does)
    function openSig() { return ''; }
    function drawWords(ix, counts, byCount, q) {
      var names = ix.names;
      var inConcept = {}, same = {};
      ix.concepts.forEach(function (c) { same[c.same] = 1; c.words.forEach(function (w) { inConcept[w] = 1; }); });
      // a keyword spelled exactly as a Concept: merged into it (the Concept's chip stands for both, never a leaf)
      var kws = Object.keys(counts).filter(function (k) { return onPage(k, '') && !same[k]; }).sort(byCount);
      // (the Concepts on most papers first, as their colours; as many: in the order they were made)
      function mostFirst(a, b) { return (counts[b.key] || 0) - (counts[a.key] || 0); }
      cloudK.classList.toggle('is-grid', !!q);
      cloudC.classList.toggle('is-grid', !!q);
      cloudC.classList.toggle('is-found', !!q);
      if (!q) {
        // the Concepts only, each one chip (its tree in a window when tapped or held), then No concept: the keywords in
        // none of them
        ix.concepts.slice().sort(mostFirst).forEach(function (c) { cloudC.appendChild(conceptChip(c)); });
        var none = cmap[NONE];
        if (none && none.words.length) cloudC.appendChild(conceptChip(none));
        if (!ix.concepts.length && !(none && none.words.length)) cloudC.appendChild(h('p.kw-hint', 'No keywords here.'));
        return;
      }
      // (every keyword of the library, not only those of the papers the search finds: a tap empties the search)
      var all = {}, order = [];
      S.tagCounts().forEach(function (t) { var k = kwKey(t.tag); if (!all[k] && !same[k]) { all[k] = t.tag; order.push(k); } });
      function hit(name) { return U.fold(name).indexOf(q) >= 0 || S.aliasesOf(name).some(function (a) { return U.fold(a).indexOf(q) >= 0; }); }
      var shown = {};
      ix.concepts.slice().sort(mostFirst).forEach(function (c) {
        if (U.fold(c.name).indexOf(q) < 0 && !c.labels.some(hit)) return;
        var words = c.words.filter(function (k) { return all[k]; });
        var tree = h('div.chip-tree', { role: 'group', 'aria-label': 'Keywords of ' + c.name });
        words.forEach(function (k, i) {
          shown[k] = 1;
          tree.appendChild(h('div.chip-tree-line' + (i === words.length - 1 ? '.is-end' : ''), h('span.chip-tree-cell', { 'aria-hidden': 'true' }),
            chip(all[k], k, isOn(k, 0), 'found')));
        });
        cloudC.appendChild(h('div.chip-tree-box', chip(c.name, c.key, isOn(c.key, 0), 'concept', true), tree));
      });
      order.forEach(function (k) { if (!shown[k] && !/^[cja]:/.test(k) && hit(all[k])) cloudK.appendChild(chip(all[k], k, isOn(k, 0), 'found')); });
      if (!cloudC.firstChild && !cloudK.firstChild) cloudK.appendChild(h('p.kw-hint', 'No Concept or keyword has these letters.'));
      root.setTimeout(function () { gridChips(cloudC); gridChips(cloudK); }, 0);
    }
    function drawLabels(ix, inside) {
      var names = ix.names;
      // one state for every topic: a cross while chips are on (on any topic), the round arrow while they can come back
      var headState = path.length ? 'on' : headMemo ? 'off' : '';
      PAGES.forEach(function (pg, i) { heads[i].classList.toggle('has-on', !!path.length); heads[i].box.paint(headState, pg[1]); heads[i].allBtn.paint(activePage() === i && !!path.length); });
      // the chips drawn anew: All / None to a free spot again
      var q = U.fold((chipsAway ? chipQuery : folderQuery) || '').trim();   // (side by side: the chips' own search box)
      if (q.length < 3) q = '';
      if (labelsFor === ix && labelsQ === q && labelsOpen === openSig(ix) && path.every(function (k) { return cloudOf[k]; })) {
        [cloudC, cloudK, cloudJ, cloudA].forEach(function (cl, i) {
          Array.prototype.forEach.call(cl.querySelectorAll('.label-chip[data-key]'), function (c) {
            var k = c.getAttribute('data-key');
            var on = isOn(k, [0, 0, 1, 2][i]);
            if (c.classList.contains('is-on') !== on) { c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }
            if (k.indexOf('c:') === 0) { var cx = leavesOf(k); c.classList.toggle('is-part', !!cx && partOf(cx)); }
          });
        });
        paintPager(); paintFilter();
        return;
      }
      labelsFor = ix; labelsQ = q; labelsOpen = openSig(ix); cloudOf = {};
      [cloudC, cloudK, cloudJ, cloudA].forEach(D.clear);
      // every chip of the papers in view stays, chosen or not (as in the Public library), in a steady order:
      // how many of these papers carry it (and those chosen, even at none)
      var counts = {};
      ix.list.forEach(function (p) { Object.keys(p.keys).forEach(function (k) { counts[k] = (counts[k] || 0) + 1; }); });
      path.forEach(function (k) { if (!counts[k]) counts[k] = 0; });
      function byCount(a, b) { return counts[b] - counts[a] || String(names[a]).localeCompare(String(names[b])); }
      drawWords(ix, counts, byCount, q);
      // Journals, then the authors you read or follow: those these papers have, most papers first
      Object.keys(counts).filter(function (k) { return k.indexOf('j:') === 0; }).sort(byCount)
        .forEach(function (k) { cloudJ.appendChild(chip(names[k] || k.slice(2), k, isOn(k, 1), 'plain')); });
      if (!cloudJ.firstChild) cloudJ.appendChild(h('p.kw-hint', 'No journal on these papers.'));
      Object.keys(counts).filter(function (k) { return k.indexOf('a:') === 0; }).sort(byCount)
        .forEach(function (k) { cloudA.appendChild(chip(names[k] || k.slice(2), k, isOn(k, 2), 'plain')); });
      if (!cloudA.firstChild) cloudA.appendChild(h('p.kw-hint', ix.authors.length ? 'None of the authors you read or follow wrote these papers.' : 'You do not read or follow any author yet. Find them with the search in Search logic.'));
      // opened where it was left
      if (!pagedOnce && S.stats().count) {
        pagedOnce = true;
        root.setTimeout(guard(function () { kwPages.scrollLeft = kwPages.children[libPage].offsetLeft - kwPages.children[0].offsetLeft; }), 0);
      }
      // each chip's colour: how many of the papers have it (No concept stays grey)
      function n(k) { return counts[k]; }
      heatChips([cloudC, cloudK], n, function (k) { return k === NONE; }); heatChips([cloudJ], n); heatChips([cloudA], n);
      paintPager();
      paintFilter();
      labelsBox.hidden = !S.stats().count;
      fold.node.hidden = labelsBox.hidden;
    }

    /** A shelf: a large coloured box around its papers, the first few shown, then all on request. Loose papers: no box. */
    /** "Noctua et al. (2025)": the first author's family name, et al. when there are more, and the year. */
    function shortCite(r) {
      var a = (r.authors && r.authors.length ? r.authors : r.editors || []);
      var who = a.length ? M.nameParts(a[0]).family : (r.title || 'Untitled');
      return who + (a.length > 1 ? ' et al.' : '') + (r.year ? ' (' + r.year + ')' : '');
    }
    var openShelves = {};   // the shelves opened during this visit (all start folded)
    function shelfBox(name, key, ids, loose, uncategorised) {
      var list = h('div.shelf-papers');
      var count = 0;
      var first = loose ? PAGE : BOX;
      function more(n) {
        var rows = S.rowsFor(ids.slice(count, count + n));
        rows.forEach(function (r) {
          list.insertBefore(privateCard(r, loose ? null : name), tail);
        });
        count += rows.length;
        tail.style.display = count >= ids.length ? 'none' : '';
        tail.textContent = loose ? 'Show more' : 'Show all';
      }
      // Show all: 60 now, then 60 more each time the end comes into view (a box of hundreds is not drawn at once)
      var allObs = null;
      var tail = h('button.btn.btn-quiet.btn-small.shelf-all', { type: 'button', onclick: guard(function () {
        if (loose || !root.IntersectionObserver) { more(loose ? PAGE : ids.length - count); return; }
        more(60);
        if (!allObs && count < ids.length) {
          allObs = new root.IntersectionObserver(function (es) {
            if (!es.some(function (e) { return e.isIntersecting; })) return;
            if (count >= ids.length || !tail.isConnected) { allObs.disconnect(); return; }
            guard(function () { more(60); })();
          }, { rootMargin: '600px 0px' });
          allObs.observe(tail);
        }
      }) });
      list.appendChild(tail);
      if (loose) { more(first); return h('div.shelf-loose', list); }
      // a shelf starts folded: its name, how many papers, and an arrow; tapped, it opens (and its papers are drawn)
      var open = !!openShelves[key];
      var head = h('button.shelf-head', { type: 'button', 'aria-expanded': open ? 'true' : 'false',
        onclick: guard(function () { open = !open; openShelves[key] = open; paint(); }) },
        h('span.shelf-name', { 'class': uncategorised ? '' : isConceptName(name) ? 'is-cname' : 'is-wname' }, name), h('span.shelf-count', String(ids.length)), h('span.shelf-arrow', icon('down', 16)));
      if (!uncategorised && onPage(key, '')) head.__shelf = { dropTag: name };   // papers dropped on a keyword shelf get that keyword
      // folded, each paper as a row under the name: first author et al. (year); tap one to open it
      var CITES = 8, allCites = false;   // folded: the first rows, and the rest on request (the box stays folded)
      var cites = h('div.shelf-cites', { role: 'list' });
      function drawCites() {
        D.clear(cites);
        S.rowsFor(ids.slice(0, allCites ? ids.length : CITES)).forEach(function (r) {
          var chosen = picking(view) && pick.ids[r.id];
          // the journal too, unless the boxes are the journals (then only in Uncategorized)
          var jn = (PAGES[libPage][0] !== 'j:' || uncategorised) && r.journal ? shortJournal(M.cleanJournal(r.journal)) : '';   // in journal boxes the box names it, but not in Uncategorized
          cites.appendChild(h('button.shelf-cite', { type: 'button', role: 'listitem', 'data-ref': String(r.id), 'class': chosen ? 'is-picked' : '', title: r.title || '',
            onclick: guard(function () { if (picking(view)) togglePick(r.id, name); else openDetail(r.id); }) },
            shortCite(r), jn ? h('i.shelf-cite-journal', ' ' + jn) : null));
        });
        if (!allCites && ids.length > CITES) cites.appendChild(h('button.shelf-cite.is-more', { type: 'button', onclick: guard(function () { allCites = true; drawCites(); }) },
          'and ' + plural(ids.length - CITES, 'more paper')));
      }
      var box = h('section.shelf-box', { style: '--c:' + (uncategorised ? '#8a8b93' : labelColour(name)), 'class': uncategorised ? 'is-uncategorised' : '' }, head, cites, list);
      function paint() {
        box.classList.toggle('is-open', open);
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
        head.setAttribute('aria-label', (open ? 'Fold ' : 'Open ') + name + ', ' + plural(ids.length, 'paper'));
        list.hidden = !open;
        cites.hidden = open;
        if (open && !count) more(first);
        if (!open && !cites.firstChild) drawCites();
      }
      paint();
      return box;
    }

    // another member's library, open: swiped right, a paper comes to your own library (as
    // from the Public library); left does nothing
    var visiting = !!(visit && S === visit.store);
    var visitCtx = {
      swipe: true, saveWords: true, noLeft: true, rightHint: 'Keep going to add to your library',
      off: function () { return picking(view); },
      isLow: function () { return false; },
      add: function (r, card) {
        var id = copyToMine(r.id);
        if (id === null) return;
        markCopied(card);
      }
    };
    // a Personal library paper: tap to open, hold to choose several (to delete them); swiped right, its panel (note,
    // send, share); swiped left, marked to be removed when you leave the library
    var swipeCtx = visiting ? visitCtx : {
      swipe: true, panel: true, leftWord: 'Remove from library',
      off: function () { return picking(view); },
      isLow: function () { return false; },
      isDoomed: function (r) { return !!doomed[r.id]; },
      undoom: function (r, card) { delete doomed[r.id]; markDoomed(card, false); },
      left: function (r, card) {
        var until = heldUntil(r);
        if (until) { D.toast(heldText(until)); return; }
        doomed[r.id] = true; markDoomed(card, true);
      }
    };
    function privateCard(r, shelf) {
      var card = paperCard(r);
      // its preprint, among its tools: after the PDF, before the link
      var pre = preprintTool(card, r, S === OWN ? r.id : null, null), acts = card.querySelector('.pcard-acts');
      if (pre && acts) acts.insertBefore(pre, acts.querySelector('.pcard-link'));
      // where else it is kept (Zenodo, the NIMH Data Archive ...): purple chips under that line
      var repos = repoChips(r), head = card.querySelector('.pcard-head');
      if (repos && head) head.insertBefore(repos, card.querySelector('.pcard-tags'));
      swipeable(card, r, swipeCtx);
      if (!visiting && doomed[r.id]) markDoomed(card, true);
      root.requestAnimationFrame(function () { placeCorner(card); });
      // their paper that is in your library already: green, as a Public library paper you have
      if (visiting) { var mineId = mineOf(r.id); if (mineId !== null) markCopied(card); }
      return choosable(card, r.id, view, function () { togglePreview(card, r.id); }, shelf);
    }

    function flatPage() {
      var rows = S.rowsFor(flatIds.slice(shown, shown + PAGE));
      var res = ask.hits(), why = {};
      if (res) res.list.forEach(function (x) { why[x.key] = x.why; });
      rows.forEach(function (r) { body.insertBefore(askWhy(privateCard(r, null), why[r.id]), more); });
      shown += rows.length;
      more.hidden = shown >= flatIds.length;
    }
    var more = h('button.btn.btn-quiet.btn-block.pcard-more', { type: 'button', onclick: guard(function () { flatPage(); }) }, 'Show more');

    var drawnFor = null;   // the library's generation when the shelves were last drawn
    var lastIndex = null;  // the last search of the library, kept for a change of topic page
    /** shelvesOnly: the papers below alone, the chips kept (only the topic page changed). */
    function render(shelvesOnly) {
      try { renderNow(shelvesOnly === true); } finally { drawnFor = S.generation ? S.generation() : null; shelvesFor = libPage; }
    }
    function renderNow(shelvesOnly) {
      if (observer) { observer.disconnect(); observer = null; }
      D.clear(body);
      shown = 0; scopeIds = []; shownIds = [];
      if (!S.stats().count) {
        labelsBox.hidden = true;
        fold.node.hidden = true;
        body.appendChild(h('div.empty.bookcase-empty', h('h2.empty-title', 'Your library is empty'),
          h('p.empty-text', simple() ? 'Add papers with Import (links, DOIs, PDFs or a file), or find them in Search.'
            : 'Add papers with Import (links, DOIs, PDFs or a file), or find them with the search in Search logic. Their keywords appear here; tap one to see only its papers.'),
          h('button.btn.btn-primary.empty-import', { type: 'button', onclick: guard(openImportPapers) }, 'Import papers'),
          h('div.keeper',
            h('p.empty-text', 'Reinstalled Tesseract? Bring back your papers, keywords, notes and what you read.'),
            hasDataFolder() ? h('button.btn.btn-outline', { type: 'button', onclick: guard(restoreFromFolder) }, 'From ' + folderName()) : null,
            h('button.btn.btn-outline', { type: 'button', onclick: guard(function () { bridge.pickRestore(); }) }, 'From a file'),
            h('button.btn.btn-outline', { type: 'button', onclick: guard(restoreFromAccount) }, 'From your Tesseract account'))));
        return;
      }
      // every paper the search finds, at any time: the chips stand for these; the timeline chooses among them. Only
      // the topic page changed (nothing in the library): the last search again, not asked anew
      var gen = S.generation ? S.generation() : null, res, ix;
      if (shelvesOnly && lastIndex && lastIndex.q === folderQuery && lastIndex.gen === gen && gen !== null) { res = lastIndex.res; ix = lastIndex.ix; }
      else { res = S.tagIndex({ q: folderQuery, since: '' }); ix = indexOf(res.list); lastIndex = { q: folderQuery, gen: gen, res: res, ix: ix }; }
      // keywords chosen stay while they exist in the library, even when this search or time has none of them
      var exist = {};
      S.tagCounts().forEach(function (t) { var k = kwKey(t.tag); exist[k] = 1; if (!ix.names[k]) ix.names[k] = t.tag; });
      ix.concepts.forEach(function (c) { exist[c.key] = 1; });
      if (cmap[NONE] && cmap[NONE].words.length) exist[NONE] = 1;
      path = path.filter(function (k) { return exist[k] || /^[ja]:/.test(k); });
      var from = since();
      var inTime = ix.list.filter(function (p) { return (!from || (p.date && p.date >= from)) && (!starsOnly || p.priority === starsOnly); });
      // a paper stays if it has one of the chips switched on
      var inside = inTime.filter(keeps);
      if (!shelvesOnly) drawLabels(ix, inside);
      scopeIds = inside.map(function (p) { return p.id; });
      ask.refresh();
      // what the AI chose, best first (the chips and the time still narrow it)
      var chosenByAi = ask.hits();
      if (chosenByAi) {
        var byId = {};
        inside.forEach(function (p) { byId[p.id] = p; });
        inside = chosenByAi.list.map(function (x) { return byId[x.key]; }).filter(Boolean);
        body.appendChild(askNote(chosenByAi));
        if (!inside.length) return;
      }
      shownIds = inside.map(function (p) { return p.id; });
      if (!inside.length) {
        body.appendChild(h('p.case-status.search-note', folderQuery ? 'Nothing matches \u201c' + folderQuery + '\u201d' + (path.length || SPANS[span][0] ? ' here.' : ', not even in the abstracts.')
          : starsOnly ? 'No paper with ' + plural(starsOnly, 'star') + (path.length || SPANS[span][0] ? ' among these.' : '.')
          : SPANS[span][0] && !path.length ? 'No paper published in the ' + SPANS[span][2] + '.' : 'No paper with the chips switched on' + (SPANS[span][0] ? ' in this time.' : '.')));
        return;
      }
      if (res.inAbstract) body.appendChild(h('p.case-status.search-note', 'Found in the abstracts'));
      // searching: one list, as found; one by one: newest published first, or newest added (the list's own order)
      if (folderQuery || chosenByAi || !boxView || simple()) {   // (the Simple version: always one by one)
        flatIds = inside.map(function (p) { return p.id; });
        if (!folderQuery && !chosenByAi && !(byAddedView && !simple())) {
          var at = {}, when = {};
          inside.forEach(function (p, i) { at[p.id] = i; when[p.id] = String(p.date || ''); });
          flatIds.sort(function (a, b) { return when[b].localeCompare(when[a]) || at[a] - at[b]; });
        }
        body.appendChild(more);
        flatPage();
        if (root.IntersectionObserver) {
          observer = new root.IntersectionObserver(function (entries) { entries.forEach(function (e) { if (e.isIntersecting && !more.hidden) flatPage(); }); }, { root: body, rootMargin: '600px 0px' });
          observer.observe(more);
        }
        return;
      }
      // the shelves, by the page shown (Concepts, Keywords, Journals or Authors), then Uncategorized
      var order = {};
      inside.forEach(function (p, i) { order[p.id] = i; });
      // in each box: by publication date, newest first (unknown dates last), so the rows shown folded are the most recent
      var dateOf = {};
      inside.forEach(function (p) { dateOf[p.id] = String(p.date || ''); });
      function byAdded(ids) { return ids.slice().sort(function (a, b) { return dateOf[b].localeCompare(dateOf[a]) || order[a] - order[b]; }); }
      var skip = {};
      var prefix = PAGES[libPage][0];
      // the chips chosen are left out of the boxes (the boxes show what else these papers have); a journal is not: a
      // paper has one, so its papers would all be Uncategorized
      path.forEach(function (k) { if (prefix !== 'j:' || !onPage(k, 'j:')) skip[k] = 1; });
      // chips chosen on the page shown (Concepts, keywords, journals or authors): the boxes are those chosen (a paper
      // with two of them is in both), not the other chips these papers have
      var chosenOnPage = path.filter(function (k) { return onPage(k, prefix) && !absorbed(k); });
      var picks;
      if (prefix === 'k' && !chosenOnPage.length) {
        // Concepts and keywords, none chosen: a box per Concept (in their order), then the keywords that together cover
        // most of the papers in no Concept
        var csets = {};
        inside.forEach(function (p) { ix.concepts.forEach(function (c) { if (p.keys[c.key] && !skip[c.key]) (csets[c.key] = csets[c.key] || []).push(p.id); }); });
        picks = ix.concepts.filter(function (c) { return csets[c.key]; }).map(function (c) { return { key: c.key, name: c.name, ids: csets[c.key] }; });
        var inC = {};
        picks.forEach(function (pk) { pk.ids.forEach(function (id) { inC[id] = 1; }); });
        var others = inside.filter(function (p) { return !inC[p.id]; }).map(function (p) { var k = {}; Object.keys(p.keys).forEach(function (x) { if (onPage(x, '')) k[x] = 1; }); return { id: p.id, keys: k }; });
        if (others.length) picks = picks.concat(G.cover(others, ix.names, skip, 10));
      } else if (prefix === '' && !chosenOnPage.length) {
        // keywords: the ones that together cover most of these papers
        var kwOnly = inside.map(function (p) { var k = {}; Object.keys(p.keys).forEach(function (x) { if (onPage(x, '')) k[x] = 1; }); return { id: p.id, keys: k }; });
        picks = G.cover(kwOnly, ix.names, skip, 10);
      } else {
        var sets = {};
        inside.forEach(function (p) {
          if (chosenOnPage.length) { chosenOnPage.forEach(function (k) { if (hasKey(p, k)) (sets[k] = sets[k] || []).push(p.id); }); return; }
          Object.keys(p.keys).forEach(function (k) { if (onPage(k, prefix) && !skip[k]) (sets[k] = sets[k] || []).push(p.id); });
        });
        // chosen: in the order they were chosen; else Concepts in their own order, the rest by how many papers
        var keys = chosenOnPage.length ? chosenOnPage.filter(function (k) { return sets[k]; }) : prefix === 'c:' ? ix.concepts.map(function (c) { return c.key; }).filter(function (k) { return sets[k]; })
          : Object.keys(sets).sort(function (a, b) { return sets[b].length - sets[a].length || String(ix.names[a]).localeCompare(String(ix.names[b])); });
        picks = keys.map(function (k) { return { key: k, name: ix.names[k] || k.slice(2), ids: sets[k] }; });
      }
      var covered = {}, host = h('div.boxes-host'), makers = [];
      body.appendChild(host);
      picks.forEach(function (pk) {
        pk.ids.forEach(function (id) { covered[id] = 1; });
        makers.push(function () { return shelfBox(pk.name, pk.key, byAdded(pk.ids.filter(function (id) { return order[id] !== undefined; })), false); });
      });
      var loose = byAdded(inside.filter(function (p) { return !covered[p.id]; }).map(function (p) { return p.id; }));
      // nothing else to sort them by: the box is named by the chip chosen on this page, not Uncategorized
      var chosenHere = path.filter(function (k) { return onPage(k, prefix); });
      if (loose.length && !picks.length && chosenHere.length === 1) makers.push(function () { return shelfBox(ix.names[chosenHere[0]] || chosenHere[0].slice(2), chosenHere[0], loose, false); });
      else if (loose.length) makers.push(function () { return shelfBox('Uncategorized', prefix + '\u0000none', loose, false, true); });
      paced('folders', host, makers);
    }

    // a preprint and its journal version, both here: one paper, the journal version with the preprint's link
    var joinedAt = -1;
    view.onShow = guard(function () {
      var n = S.stats().count;
      if (n !== joinedAt && TESS.records) {
        var joined = S.joinVersions(TESS.records.isPreprint, TESS.records.versionKey);
        joinedAt = S.stats().count;
        if (joined) { refreshLibrary(false); D.toast(joined === 1 ? 'A preprint was joined to its journal version' : joined + ' preprints were joined to their journal versions'); }
      }
      // nothing changed since the shelves were drawn (only another tab was visited): they stay as they are
      if (drawnFor !== null && S.generation && drawnFor === S.generation()) return;
      render();
    });
    view.render = render;
    view.onReselect = function () { body.scrollTop = 0; };
    view.onBack = function () {
      if (picking(view)) { endPick(); return true; }
      if (!ask.node.hidden) { top.set(''); ask.input(''); return true; }
      if (hi > 0) { step(-1); return true; }
      if (path.length) { go([]); return true; }
      return false;
    };
    return view;
  }

