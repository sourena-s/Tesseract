/* Tesseract - screens and flows. */
(function (root) {
  'use strict';
  var TESS = root.TESS;
  var U = TESS.util, M = TESS.model, P = TESS.parsers, X = TESS.exporters, S = TESS.store, L = TESS.lookup, T = TESS.tagger, O = TESS.online, N = TESS.notices, D = TESS.dom, G = TESS.organise;
  var h = D.h, icon = D.icon;
  // your own library. S is this, except while another member's shared library is open: then S is theirs (read only),
  // so the Personal library's screens draw it exactly as they would draw yours (see startVisit)
  var OWN = S;
  // the tour's own example library, in memory (see startDemo): while the tour runs S is that store, so every screen
  // draws the examples and nothing of yours is touched; your library is not kept and the phone's events wait meanwhile
  var demo = null;             // { store, doomed, asked }
  var doc = root.document;
  var bridge = null;

  // =====================================================================
  // Navigation: a stack of full-screen views. The library is always at the bottom.
  // =====================================================================

  var stack = [];
  var roots = {}, rootName = 'folders', tabbar = null;

  // ---- the two versions of the app (kept on this device, meta app_mode; chosen on the first start, switched in the
  // three-stripe menu). Advanced: everything. Simple: search papers, keep them in the Personal library, and send or
  // share them on the network; the rest (keywords and Concepts, the search logic, AI, the reading network, other
  // people's libraries) is put away, never deleted: it is all there again in Advanced.
  var simpleMode = false;
  function simple() { return simpleMode; }

  function top() { return stack[stack.length - 1]; }

  /** The top-level places. Only shown while no other screen is open. */
  function syncTabs() {
    if (!tabbar) return;
    if (TESS.people && TESS.people.syncFound) TESS.people.syncFound();
    var show = stack.length === 1;
    doc.body.classList[show ? 'add' : 'remove']('has-tabs');
    var btns = tabbar.querySelectorAll('.tab');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-root') === rootName;
      btns[i].classList[on ? 'add' : 'remove']('is-on');
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (leftBar) {
      var lb = leftBar.querySelectorAll('.tab');
      for (var k = 0; k < lb.length; k++) {
        var lon = wide && lb[k].getAttribute('data-root') === leftName;
        lb[k].classList[lon ? 'add' : 'remove']('is-on');
        lb[k].setAttribute('aria-selected', lon ? 'true' : 'false');
      }
    }
    var counts = { feed: OWN.feedUnseen() + (TESS.people ? TESS.people.sharedUnseen() : 0), network: TESS.people ? TESS.people.badge() : 0 };
    var badges = doc.querySelectorAll('.tabbar .tab-badge');
    for (var j = 0; j < badges.length; j++) {
      var n = counts[badges[j].getAttribute('data-for')] || 0;
      badges[j].textContent = n > 99 ? '99+' : String(n);
      badges[j].hidden = !n;
    }
  }

  // ---- a wide desktop (a computer's browser, not a phone or tablet): two columns, each with the four tabs under it.
  // The left column holds one tab (the Personal library at first); the right one the rest as on a phone (its tab and
  // the screens opened from it). At first the right column shows the Public library, or what was on screen when the
  // window became wide if that was neither library. A tab chosen in one column that the other shows: the two swap.
  var wide = false, leftName = 'folders', leftBar = null;
  function wideScreen() {
    if (!WEB || !root.matchMedia) return false;
    var nav = root.navigator || {};
    var tablet = nav.maxTouchPoints > 1 && /iPad|Macintosh|Android|Tablet|Mobile/i.test(nav.userAgent || '');
    return !tablet && root.matchMedia('(min-width: 1180px) and (hover: hover) and (pointer: fine)').matches;
  }
  function pinned() { return wide ? roots[leftName] : null; }
  function pinLeft(name) {
    var old = pinned();
    leftName = name;
    var v = roots[name];
    if (old && old !== v) { old.el.classList.remove('is-pinned'); if (old !== stack[0]) { old.el.classList.add('is-hidden'); if (old.onHide) old.onHide(); } }
    if (!v.el.parentNode) doc.getElementById('views').insertBefore(v.el, doc.getElementById('views').firstChild);
    v.el.classList.add('is-pinned');
    v.el.classList.remove('is-hidden');
    if (v.onEnter && old !== v) v.onEnter();
    if (v.onShow) v.onShow();
    syncTabs();
  }
  /** A tab chosen under the left column. */
  function showLeft(name) {
    if (!roots[name]) return;
    if (name === leftName) { if (roots[name].onReselect) roots[name].onReselect(); return; }
    if (name === rootName) {
      // the right column shows it: the two swap (the right column's own screens close)
      var was = leftName;
      while (stack.length > 1) pop();
      roots[name].el.classList.remove('is-pinned');
      roots[was].el.classList.remove('is-pinned');
      leftName = '';
      showRoot(was, true);
      pinLeft(name);
      return;
    }
    pinLeft(name);
  }
  function syncWide() {
    var w = wideScreen();
    if (w === wide || !roots.feed) return;
    wide = w;
    doc.body.classList.toggle('is-wide', wide);
    if (wide) {
      // the right column: the Public library, or what is on screen when it is neither library (its screens stay open)
      var cur = rootName, onTop = stack.length > 1;
      var right = onTop || (cur !== 'folders' && cur !== 'feed') ? cur : 'feed';
      var left = right === 'folders' ? 'feed' : 'folders';
      if (right !== cur) showRoot(right, true);
      leftName = '';
      pinLeft(left);
      if (!leftBar) leftBar = buildTabbar(true);
      leftBar.hidden = false;
    } else {
      var v = roots[leftName];
      if (v) { v.el.classList.remove('is-pinned'); if (v !== stack[0]) { v.el.classList.add('is-hidden'); if (v.onHide) v.onHide(); } }
      if (leftBar) leftBar.hidden = true;
    }
    syncTabs();
  }

  function showRoot(name, keepLeft) {
    // (a wide screen: a tab the left column shows, chosen on the right: the two swap)
    if (wide && !keepLeft && name === leftName) {
      var was = rootName;
      while (stack.length > 1) pop();
      roots[name].el.classList.remove('is-pinned');
      leftName = '';
      showRoot(name, true);
      pinLeft(was);
      return;
    }
    endPick();
    while (stack.length > 1) pop();
    var next = roots[name];
    if (!next) return;
    var cur = stack[0];
    if (cur !== next) {
      if (cur.onHide) cur.onHide();
      cur.scroll = cur.body ? cur.body.scrollTop : 0;
      if (cur !== pinned()) cur.el.classList.add('is-hidden');
      if (!next.el.parentNode) doc.getElementById('views').appendChild(next.el);
      next.el.classList.remove('is-hidden');
      stack[0] = next;
      rootName = name;
      if (next.onEnter) next.onEnter();   // Search and My network open on their first subtab
      if (next.onShow) next.onShow();
      if (next.body) next.body.scrollTop = next.scroll || 0;
      historyTab(name);
    } else if (next.onReselect) {
      next.onReselect();
    }
    syncTabs();
  }

  function buildTabbar(left) {
    function tab(name, ic, label) {
      return h('button.tab', { type: 'button', role: 'tab', 'data-root': name, onclick: guard(function () { if (left) showLeft(name); else showRoot(name); }) },
        h('span.tab-icon', icon(ic, 22), name === 'feed' || name === 'network' ? h('span.tab-badge', { hidden: true, 'data-for': name }) : null), h('span.tab-label', label));
    }
    // the Simple version: the third tab only searches (no search logic under it)
    var bar = h(left ? 'nav.tabbar.tabbar-left' : 'nav.tabbar', { role: 'tablist', 'aria-label': left ? 'Left column' : null }, tab('folders', 'shelf', 'Personal library'), tab('feed', 'hall', 'Public library'),
      simpleMode ? tab('library', 'search', 'Search') : tab('library', 'searchlogic', 'Search logic'), roots.network ? tab('network', 'network', 'My network') : null);
    if (left) {
      if (leftBar && leftBar.parentNode) leftBar.parentNode.replaceChild(bar, leftBar); else doc.getElementById('app').appendChild(bar);
      leftBar = bar;
      return bar;
    }
    // (drawn again when the version changes: in the same place; the left column's too)
    if (leftBar) buildTabbar(true);
    if (tabbar && tabbar.parentNode) tabbar.parentNode.replaceChild(bar, tabbar);
    else doc.getElementById('app').appendChild(bar);
    tabbar = bar;
  }

  function push(view) {
    if (tourOn) { D.toast('Not during the tour'); return; }   // the tour stays on the four tabs
    endPick();
    var cur = top();
    if (cur) {
      cur.scroll = cur.body ? cur.body.scrollTop : 0;
      if (cur !== pinned()) cur.el.classList.add('is-hidden');
    }
    stack.push(view);
    doc.getElementById('views').appendChild(view.el);
    if (view.onShow) view.onShow();
    syncTabs();
    historyStep();
  }

  function pop() {
    if (stack.length <= 1) return false;
    historyOwe();
    var gone = stack.pop();
    if (gone.el.parentNode) gone.el.parentNode.removeChild(gone.el);
    if (gone.onClose) gone.onClose();
    var cur = top();
    cur.el.classList.remove('is-hidden');
    if (cur.onShow) cur.onShow();
    if (cur.body) cur.body.scrollTop = cur.scroll || 0;
    syncTabs();
    return true;
  }

  /** Android back button. Returns false when there is nothing left to close (the app then exits). */
  function back() {
    if (modeAsking) return false;   // the first start's question (Simple or Advanced?): Back leaves the app, and it is asked again
    if (tourOn) { tourOn.end(); return true; }   // back ends the tour
    if (D.closeTopOverlay()) return true;
    if (pick) { endPick(); return true; }
    var cur = top();
    if (cur && cur.onBack && cur.onBack()) return true;
    if (stack.length === 1 && rootName !== 'folders') { showRoot('folders'); return true; }
    return pop();
  }

  function frame(title, actions, bodyContent, footer) {
    var body = h('div.view-body', bodyContent);
    var el = h('section.view',
      h('header.bar', D.iconButton('back', 'Back', back), h('h1.bar-title', title), actions),
      body, footer ? h('div.footer-bar', footer) : null);
    return { el: el, body: body };
  }

  /**
   * The top of each tab: a search box for that tab's records and, on the right, the menu (three stripes).
   * onSearch(text) runs a moment after typing stops. Returns { node, input, set(text) }.
   */
  function ribbon(placeholder, onSearch, onMenu, menuLabel, extras) {
    var input = h('input.search-input', { type: 'search', placeholder: placeholder, 'aria-label': placeholder, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search' });
    var timer = null;
    var clear = D.iconButton('close', 'Clear search', guard(function () { input.value = ''; clear.hidden = true; onSearch(''); input.focus(); }), 'search-clear');
    clear.hidden = true;
    input.addEventListener('input', function () {
      clear.hidden = !input.value;
      root.clearTimeout(timer);
      timer = root.setTimeout(guard(function () { onSearch(input.value.trim()); }), 220);
    });
    var node = h('header.bar.ribbon', h('div.search.ribbon-search', icon('search', 20), input, clear),
      extras || null, helpButton(),
      onMenu ? D.iconButton('menu', menuLabel || 'Menu', guard(onMenu), 'ribbon-menu') : null);
    return { node: node, input: input, set: function (t) { input.value = t; clear.hidden = !t; } };
  }

  /**
   * Under a library's search box: the Concepts and keywords whose names (or a keyword's aliases) hold what is typed,
   * from three letters on, as it is typed. A chip tapped: onPick('c' or 'k', its name). Advanced only (Simple has no
   * keywords or Concepts to show).
   */
  function kwMatchRow(onPick) {
    var row = h('div.search-kw-row', { hidden: true, role: 'group', 'aria-label': 'Concepts and keywords that match' });
    function update(q) {
      D.clear(row);
      var f = U.fold(q || '').trim();
      if (f.length < 3 || simple()) { row.hidden = true; return; }
      var cs = S.concepts().filter(function (c) { return c && U.fold(c.name).indexOf(f) >= 0; }).slice(0, 6);
      var seen = {}, ks = [];
      S.tagCounts().forEach(function (t) {
        var name = t.tag, hit = U.fold(name).indexOf(f) >= 0 || S.aliasesOf(name).some(function (a) { return U.fold(a).indexOf(f) >= 0; });
        if (hit && !seen[U.fold(name)]) { seen[U.fold(name)] = 1; ks.push(name); }
      });
      ks = ks.slice(0, 10);
      if (!cs.length && !ks.length) { row.hidden = true; return; }
      cs.forEach(function (c) {
        row.appendChild(h('button.label-chip.concept-chip.search-kw-chip', { type: 'button', style: '--c:' + labelColour(c.name), 'aria-label': 'Show the papers in the Concept ' + c.name,
          onclick: guard(function () { onPick('c', c.name); }) }, h('span.concept-name', c.name)));
      });
      ks.forEach(function (k) {
        row.appendChild(h('button.label-chip.search-kw-chip', { type: 'button', style: '--c:' + labelColour(k), 'aria-label': 'Show the papers with the keyword ' + k,
          onclick: guard(function () { onPick('k', k); }) }, k));
      });
      row.hidden = false;
    }
    return { node: row, update: update };
  }

  function guard(fn) {
    return function () {
      try { return fn.apply(this, arguments); } catch (e) { reportError(e); }
    };
  }

  function reportError(e) {
    var msg = (e && e.message) ? e.message : String(e);
    D.toast('Something went wrong: ' + msg);
    if (root.console) root.console.error(e);
  }

