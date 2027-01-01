  // =====================================================================
  // The filters of a library, in a drawer at the left
  // =====================================================================

  var openDrawer = null;      // the drawer open now over the papers (the back button closes it)
  // a wide screen: the drawer is docked in the left column; its button shows or puts away that column (kept on this device)
  var leftShut = false;

  /**
   * What a library is filtered by, apart from its papers: a panel that comes in from the left over them (a phone or a
   * tablet), or stands docked beside them (a wide screen, see placeChips). In it: a search of its own, how recent, the
   * topics (Keywords, Journals, Authors) as tabs, its tools, the chips, and at its foot the stars,
   * Clear and how many papers are left.
   * o: names (the topics), onPick(i) a tab tapped, onFind(text) typed in its search, tools [buttons before All / None],
   * time (the slider of how recent), chips (the box of chips), foot [buttons at its foot's left], clear() every filter off.
   * Gives: btn, the button for the left end of the library's top bar; node, for the library's screen; tokens, the row
   * under the search that names what is on (a tap takes it off).
   */
  function filterDrawer(o) {
    var on = false, docked = false, left = 0;   // (left: how many papers pass)
    var count = h('span.drawer-count', { hidden: true, 'aria-hidden': 'true' });
    var btn = D.iconButton('sidebar', 'Filters', guard(function () {
      if (wide) { toggleLeft(); return; }
      set(!on);
    }), 'drawer-btn');
    btn.appendChild(count);
    var shut = D.iconButton('sidebar', 'Close the filters', guard(function () { set(false); }), 'drawer-shut');
    var find = ribbon('Find a keyword', o.onFind, null);
    find.node.classList.add('drawer-find');
    find.node.insertBefore(shut, find.node.firstChild);
    // the topics: tabs, the chips of each swiped between as well
    var tabs = h('div.drawer-tabs', { role: 'tablist', 'aria-label': 'Topic' }, o.names.map(function (n, i) {
      return h('button.topic-tab', { type: 'button', role: 'tab', 'data-topic': n, onclick: guard(function () { o.onPick(i); }) }, n);
    }));
    tabs.addEventListener('keydown', function (e) {
      var go = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, i = Array.prototype.indexOf.call(tabs.children, e.target) + go, to = tabs.children[i];
      if (go && to) { e.preventDefault(); to.focus(); o.onPick(i); }
    });
    // every chip on (two ticks), or, with any on, all off (a cross). It presses the shown page's own All / None
    var allOf = null, chipAll = D.iconButton('check-all', 'Every chip on', guard(function () { var b = allOf && allOf(); if (b) b.click(); }), 'chip-all');
    function paintAll() {
      var b = allOf && allOf(), off = !!b && b.textContent !== 'All', want = off ? 'close' : 'check-all', says = off ? 'Every chip off' : 'Every chip on';
      if (chipAll.getAttribute('data-icon') !== want) { chipAll.setAttribute('data-icon', want); D.clear(chipAll); chipAll.appendChild(icon(want)); }
      chipAll.disabled = !b;
      chipAll.setAttribute('aria-label', says);
    }
    var clear = h('button.drawer-clear', { type: 'button', onclick: guard(function () { o.clear(); }) }, 'Clear');
    var show = h('button.drawer-show', { type: 'button', onclick: guard(function () { if (!docked) set(false); }) });
    var grip = h('div.drawer-grip', { 'aria-hidden': 'true' }, h('span'));
    var panel = h('aside.drawer-panel', { 'aria-label': 'Filters' }, find.node, o.time,
      h('div.drawer-bar', tabs, h('div.drawer-tools', o.tools, chipAll)), o.chips,
      h('div.drawer-foot', o.foot || null, clear, show), grip);
    var scrim = h('div.drawer-scrim', { 'aria-hidden': 'true' });
    var node = h('div.drawer', scrim, panel);
    var tokens = h('div.filter-tokens', { hidden: true, role: 'group', 'aria-label': 'Filters that are on' });
    o.chips.classList.add('is-open');

    function paint() {
      show.textContent = (docked ? '' : 'Show ') + plural(left, 'paper');
      var shown = docked ? !leftShut && leftName === 'chips' : on;
      node.classList.toggle('is-on', on);
      panel.classList.toggle('is-docked', docked);
      panel.setAttribute('role', docked ? 'region' : 'dialog');
      if ('inert' in panel) panel.inert = !docked && !on;
      btn.setAttribute('aria-expanded', shown ? 'true' : 'false');
      btn.classList.toggle('is-on', shown);
      tokens.classList.toggle('is-away', docked && shown);   // (the chips themselves are in view)
    }
    function set(want) {
      want = !!want && !docked;
      if (want === on) return;
      on = want;
      var a = doc.activeElement;
      if (a && a.classList && a.classList.contains('search-input')) a.blur();   // (its keyboard goes)
      panel.style.transform = ''; scrim.style.opacity = '';
      closeConceptWindow();
      if (on) { if (openDrawer && openDrawer !== api) openDrawer.set(false); openDrawer = api; }
      else if (openDrawer === api) openDrawer = null;
      paint();
      // the rest of the screen waits under it
      Array.prototype.forEach.call(node.parentNode ? node.parentNode.children : [], function (x) { if (x !== node && 'inert' in x) x.inert = on; });
      if (tabbar && 'inert' in tabbar) tabbar.inert = on;
      if (on) { historyStep(); shut.focus({ preventScroll: true }); } else { historyOwe(); btn.focus({ preventScroll: true }); }
    }
    // drawn back with a finger: by the dark part beside it, by its grip, or by its foot; a tap on the dark part closes it
    var drag = null;
    function down(e) {
      if (e.button || !on || (e.target.closest && e.target.closest('button'))) return;
      drag = { x: e.clientX, id: e.pointerId, dx: 0, at: e.timeStamp, el: e.currentTarget, moved: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) { drag.moved = true; node.classList.add('is-dragged'); }
      drag.dx = Math.min(0, dx);
      panel.style.transform = 'translate3d(' + drag.dx + 'px,0,0)';
      scrim.style.opacity = String(Math.max(0, 1 + drag.dx / (panel.offsetWidth || 1)));
    }
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      node.classList.remove('is-dragged');
      var fast = d.dx / Math.max(1, e.timeStamp - d.at) < -0.35;
      if (e.type !== 'pointercancel' && (d.moved ? d.dx < -panel.offsetWidth / 4 || fast : d.el === scrim || d.el === grip)) { set(false); return; }
      panel.style.transform = ''; scrim.style.opacity = '';
    }
    [scrim, grip, panel.querySelector('.drawer-foot')].forEach(function (x) {
      x.addEventListener('pointerdown', down); x.addEventListener('pointermove', move);
      x.addEventListener('pointerup', up); x.addEventListener('pointercancel', up);
    });

    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !on || e.defaultPrevented || D.hasOverlay() || openWin) return;
      e.preventDefault(); e.stopPropagation(); set(false);
    });

    var api = {
      btn: btn, node: node, tokens: tokens, panel: panel,
      isOpen: function () { return on; },
      set: set,
      dock: function (col) { set(false); docked = true; col.appendChild(panel); paint(); },
      undock: function () { docked = false; node.appendChild(panel); paint(); },
      paint: paint,
      /** The topic shown. */
      label: function (t) {
        Array.prototype.forEach.call(tabs.children, function (b) {
          var is = b.getAttribute('data-topic') === t;
          b.classList.toggle('is-on', is); b.setAttribute('aria-selected', is ? 'true' : 'false'); b.tabIndex = is ? 0 : -1;
        });
        var says = 'Find ' + ({ Keywords: 'a keyword', Journals: 'a journal', Authors: 'an author' }[t] || 'a chip');
        find.input.placeholder = says; find.input.setAttribute('aria-label', says);
        paintAll();
      },
      allFrom: function (fn) { allOf = fn; },   // fn(): the shown page's own All / None
      /** What is on: [{ text, label, off() }] (time: not counted on the button, the Public library starts with one), and how many papers are left. */
      state: function (list, n0) {
        D.clear(tokens);
        list.forEach(function (t) {
          tokens.appendChild(h('button.filter-token', { type: 'button', 'aria-label': (t.label || t.text) + ': take this filter off', onclick: guard(t.off) }, h('span.filter-token-text', t.text), icon('close', 11)));
        });
        if (list.length > 1) tokens.appendChild(h('button.filter-token.is-clear', { type: 'button', onclick: guard(function () { o.clear(); }) }, 'Clear'));
        tokens.hidden = !list.length;
        var n = list.reduce(function (s, t) { return s + (t.time ? 0 : t.n || 1); }, 0);
        count.hidden = !n; count.textContent = n > 99 ? '99+' : String(n);
        btn.setAttribute('aria-label', 'Filters' + (n ? ', ' + n + ' on' : ''));
        clear.disabled = !list.length;
        if (n0 !== undefined) api.count(n0);
      },
      count: function (n) { left = n; show.textContent = (docked ? '' : 'Show ') + plural(n, 'paper'); },
      clearFind: function () { find.set(''); }
    };
    filterDrawers.push(api);
    paint();
    return api;
  }
  var filterDrawers = [];
  /** A wide screen: the left column with the chips shown, or (shown already) put away, the papers over the whole width. */
  function toggleLeft() {
    if (leftShut || leftName !== 'chips') { setLeftShut(false); if (leftName !== 'chips') pinLeft('chips'); } else setLeftShut(true);
  }
  function setLeftShut(shut) {
    leftShut = !!shut;
    OWN.setMeta('left_shut', leftShut ? '1' : '');
    paintLeft();
  }
  function paintLeft() {
    doc.body.classList.toggle('is-left-shut', wide && leftShut);
    filterDrawers.forEach(function (d) { d.paint(); });
  }
