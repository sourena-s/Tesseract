/* Made by tools/build_views.py from app/src/main/views/*.js: edit those files, not this one. */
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
    if (wide || chipsOf) placeChips();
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

  // ---- a wide desktop (a computer's browser, not a phone or tablet): two columns. The left one holds the chips of
  // the library shown on the right (its Concepts, keywords, journals and authors, the whole height: no split), or
  // Search logic, or My network, with those three tabs under it. The right one holds the Personal or the Public
  // library (their papers only) with those two tabs under it, and the screens opened over them.
  var wide = false, leftName = 'chips', leftBar = null, chipCol = null, chipsOf = null;
  var LEFT_TABS = { chips: 1, library: 1, network: 1 };
  function wideScreen() {
    if (!WEB || !root.matchMedia) return false;
    var nav = root.navigator || {};
    var tablet = nav.maxTouchPoints > 1 && /iPad|Macintosh|Android|Tablet|Mobile/i.test(nav.userAgent || '');
    return !tablet && root.matchMedia('(min-width: 1180px) and (hover: hover) and (pointer: fine)').matches;
  }
  function pinned() { return wide && roots[leftName] ? roots[leftName] : null; }
  /** The chips of the library on the right go to the left column (and back home when the window narrows). */
  function placeChips() {
    var want = wide && !simpleMode ? stack[0] : null;
    if (want && !want.chipParts) want = null;
    if (chipsOf && chipsOf !== want) { chipsOf.chipParts.home(); chipsOf = null; }
    if (want && chipsOf !== want) {
      if (!chipCol) { chipCol = h('section.view.chipcol', { 'aria-label': 'Chips' }); }
      if (!chipCol.parentNode) doc.getElementById('views').insertBefore(chipCol, doc.getElementById('views').firstChild);
      D.clear(chipCol);
      want.chipParts.away(chipCol);
      chipsOf = want;
    }
    if (chipCol) {
      var on = wide && leftName === 'chips' && !!chipsOf;
      chipCol.classList.toggle('is-pinned', on);
      chipCol.classList.toggle('is-hidden', !on);
    }
  }
  function pinLeft(name) {
    var old = pinned();
    leftName = name;
    var v = roots[name] || null;
    if (old && old !== v) { old.el.classList.remove('is-pinned'); if (old !== stack[0]) { old.el.classList.add('is-hidden'); if (old.onHide) old.onHide(); } }
    if (v) {
      if (!v.el.parentNode) doc.getElementById('views').insertBefore(v.el, doc.getElementById('views').firstChild);
      v.el.classList.add('is-pinned');
      v.el.classList.remove('is-hidden');
      if (v.onEnter && old !== v) v.onEnter();
      if (v.onShow) v.onShow();
    }
    placeChips();
    syncTabs();
  }
  /** A tab chosen under the left column. */
  function showLeft(name) {
    if (name !== 'chips' && !roots[name]) return;
    if (name === leftName) { if (roots[name] && roots[name].onReselect) roots[name].onReselect(); return; }
    pinLeft(name);
    historyTab(roots[name] ? name : rootName);   // the address names the tab chosen
  }
  function firstLeft() { return simpleMode ? 'library' : 'chips'; }
  function syncWide() {
    var w = wideScreen();
    if (w === wide || !roots.feed) return;
    wide = w;
    doc.body.classList.toggle('is-wide', wide);
    if (wide) {
      // the right column: the library on screen (the Personal one when Search logic or My network was): that one goes left
      var cur = rootName, onTop = stack.length > 1;
      var left = LEFT_TABS[cur] && roots[cur] ? cur : firstLeft();
      leftName = '';
      if (!onTop && LEFT_TABS[cur]) showRoot('folders', true);
      pinLeft(left);
      if (!leftBar) leftBar = buildTabbar(true);
      leftBar.hidden = false;
    } else {
      var v = roots[leftName];
      if (v) { v.el.classList.remove('is-pinned'); if (v !== stack[0]) { v.el.classList.add('is-hidden'); if (v.onHide) v.onHide(); } }
      placeChips();
      if (leftBar) leftBar.hidden = true;
    }
    syncTabs();
  }

  function showRoot(name, keepLeft) {
    // (a wide screen: Search logic and My network open in the left column)
    if (wide && !keepLeft && LEFT_TABS[name]) { showLeft(name); return; }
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
    } else {
      if (next.onReselect) next.onReselect();
      if (wide) historyTab(name);   // (side by side the address may name the left column's tab)
    }
    syncTabs();
  }

  function buildTabbar(left) {
    function tab(name, ic, label) {
      return h('button.tab', { type: 'button', role: 'tab', 'data-root': name, onclick: guard(function () { if (left) showLeft(name); else showRoot(name); }) },
        h('span.tab-icon', icon(ic, 22), name === 'feed' || name === 'network' ? h('span.tab-badge', { hidden: true, 'data-for': name }) : null), h('span.tab-label', label));
    }
    // the Simple version: the third tab only searches (no search logic under it)
    if (left) {
      var lbar = h('nav.tabbar.tabbar-left', { role: 'tablist', 'aria-label': 'Left column' }, simpleMode ? null : tab('chips', 'tag', 'Keywords'),
        simpleMode ? tab('library', 'search', 'Search') : tab('library', 'searchlogic', 'Search logic'), roots.network ? tab('network', 'network', 'My network') : null);
      if (leftBar && leftBar.parentNode) leftBar.parentNode.replaceChild(lbar, leftBar); else doc.getElementById('app').appendChild(lbar);
      leftBar = lbar;
      if (wide && simpleMode && leftName === 'chips') pinLeft('library');
      else if (wide) placeChips();
      return lbar;
    }
    var bar = h('nav.tabbar', { role: 'tablist' }, tab('folders', 'shelf', 'Personal library'), tab('feed', 'hall', 'Public library'),
      simpleMode ? tab('library', 'search', 'Search') : tab('library', 'searchlogic', 'Search logic'), roots.network ? tab('network', 'network', 'My network') : null);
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

  // =====================================================================
  // Shared pieces
  // =====================================================================

  // a paper's priority: one to three stars (0 none). Set by a swipe in the Public library or in a paper's form; filtered
  // by the stars button on the Personal library's split bar; not drawn on the papers themselves
  var PRIORITY = ['No priority', 'Low priority', 'Medium priority', 'High priority'];

  function displayName(name) {
    var p = M.nameParts(name);
    if (p.literal) return p.family;
    var suffix = /\s+((?:jr|sr|ii|iii|iv|2nd|3rd)\.?)$/i.exec(p.given);
    var given = suffix ? p.given.slice(0, suffix.index) : p.given;
    return given + ' ' + p.family + (suffix ? ' ' + suffix[1] : '');
  }

  /** A chip window (a topic page): its chips scroll up and down only, never sideways. */
  function holdHead(page) {
    root.setTimeout(function () {
      var inner = page.querySelector('.filter-body') || page;
      inner.addEventListener('scroll', function () { if (inner.scrollLeft) inner.scrollLeft = 0; }, { passive: true });
    }, 0);
    return page;
  }

  function prettyPages(p) { return String(p || '').replace(/^(\w+)-(\w+)$/, '$1\u2013$2'); }

  /** The source line with the typography journals use: title in italics, volume in bold. */
  function sourceNode(r, cls, withYear) {
    var el = h(cls);
    var container = (r.journalAbbr && r.journal && r.journal.length > 44) ? r.journalAbbr : (r.journal || r.journalAbbr || '');
    var loc = '';
    if (r.issue) loc += '(' + r.issue + ')';
    if (r.pages) loc += (r.volume || r.issue ? ':' : '') + prettyPages(r.pages);
    if (r.type === 'book' || r.type === 'thesis' || r.type === 'report') {
      var pub = [r.publisher, r.place].filter(function (x) { return x; }).join(', ');
      el.appendChild(doc.createTextNode(pub || container));
    } else {
      if (r.type === 'chapter' && container) el.appendChild(doc.createTextNode('In '));
      if (container) el.appendChild(h('em', container));
      if (r.volume) { el.appendChild(doc.createTextNode(container ? ' ' : '')); el.appendChild(h('strong', r.volume)); }
      if (loc) el.appendChild(doc.createTextNode((container && !r.volume ? ' ' : '') + loc));
      if (!container && !r.volume && !loc && r.publisher) el.appendChild(doc.createTextNode(r.publisher));
    }
    if (withYear && r.year) el.appendChild(doc.createTextNode((el.firstChild ? ' ' : '') + '(' + r.year + ')'));
    return el;
  }

  function rowNode(r, onclick) {
    var names = r.authors.length ? r.authors : r.editors;
    return h('button.row', { type: 'button', role: 'listitem', onclick: onclick },
      h('span.row-year', r.year ? String(r.year) : 'n.d.'),
      h('span.row-main',
        h('span.row-title', r.title || 'Untitled'),
        names.length ? h('span.row-authors', M.authorsLine(names, 3)) : null,
        sourceNode(r, 'span.row-source', false), repoChips(r)),
      h('span.row-flags', noticeBadge(r), r.pdf ? h('span.badge-pdf', 'PDF') : null));
  }

  /**
   * Where else a paper is kept (a dataset at Zenodo, a record at the NIMH Data Archive): a purple chip each, under the
   * preprint's, each opening the repository's page. null when there is none.
   */
  function repoChips(r, cls) {
    var links = M.repoLinks ? M.repoLinks(r) : [];
    if (!links.length) return null;
    return h((cls || 'span') + '.repo-chips', { role: 'group', 'aria-label': 'Also kept at' }, links.map(function (l) {
      return h('button.badge-preprint.badge-repo.is-link', { type: 'button', title: l.url, 'aria-label': 'Open it at ' + l.name,
        onclick: guard(function (e) { e.stopPropagation(); e.preventDefault(); bridge.openUrl(l.url); }) }, l.name);
    }));
  }

  function noticeBadge(r) {
    var n = N.headline(r.notices);
    if (!n || n.type === 'published') return null;
    return h('span.badge-notice', { 'class': n.severe ? 'is-severe' : '' }, n.label);
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  /** Ask every source for new papers now; reason says, in the Public library, what brought them. */
  var tesseractSpinner = D.tesseractSpinner;

  function feedNow(reason) {
    if (demo) return;
    S.setMeta('feed_reason', reason || '');
    // only what changed is asked for: a changed author or journal starts afresh (not checked yet), the others wait for
    // their own time (one request instead of one per author and journal you read)
    checkFeed(false);
  }
  // the phone's check for new papers, and its schedule: yours, so never asked for while the tour shows its examples
  function checkFeed(now) { if (!demo) bridge.checkFeed(now); }
  function scheduleFeed(on) { if (!demo) bridge.scheduleFeed(on); }

  // ---------------------------------------------------------------- the tour
  // Steps through the four tabs on an example library of its own (old scientists, with keywords, Concepts and a
  // reading logic), never on yours: a green arrow points at each part and a card says what it does. Where something
  // is swiped, switched or typed, the tour asks you to try it there: only that part can be touched, the rest waits.
  // A bar on the card shows how far along it is. Ended at any step (End, Esc, back); taken again with ? at the top
  // right (once finished: from the three-stripe menus). Offered once, on the first start, with a box to not ask again.
  //
  // A step: tab; sel, what the arrow points at (n: the first n of them, as one); title (read out, not shown); text
  // (the owner's words: not to be changed); simple: the step is in the Simple version's tour too, in these words (true:
  // the same words); note, said under it; tryIt, what to try there, and watch(), whose answer
  // changes once it was tried; far: the card at the bottom, away from a part that grows when tried; prep(), the screen
  // made ready for the step.
  function tourLib(o) { if (roots.folders && roots.folders.arrange) roots.folders.arrange(o); }
  function tourSub(name) { if (roots.library && roots.library.showSub) roots.library.showSub(name); }
  function tourCount(sel) { return String(doc.querySelectorAll(sel).length); }
  var TOUR = [
    { tab: 'folders', sel: '.tab[data-root=folders]', title: 'Personal library',
      text: 'Tab 1: the papers you have saved, with their abstracts and the keywords, notes and PDFs you have added to each.',
      simple: 'Tab 1: the papers you have saved, with their abstracts and the notes and PDFs you have added to each.',
      note: 'The papers, keywords and authors in this tour are examples. Your own library is not changed, and it comes back when the tour ends.',
      simpleNote: 'The papers and authors in this tour are examples. Your own library is not changed, and it comes back when the tour ends.',
      prep: function () { tourLib({ clear: true, open: true, boxes: false }); } },
    { tab: 'folders', sel: '.view-folders .ribbon-search', title: 'Search',
      text: 'Search your saved papers by title, author, journal, keyword or note.',
      simple: 'Search your saved papers by title, author, journal or note.',
      tryIt: 'Try it: type Einstein.',
      watch: function () { return roots.folders.peek().q; },
      prep: function () { tourLib({ clear: true, boxes: false }); } },
    { tab: 'folders', sel: '.view-folders .feed-boxes', title: 'Toggle view',
      text: 'Show papers in compact boxes by keyword or topic, or one by one: newest published first, or newest added to your library first.',
      note: 'The tour starts sorted by publication date.',
      tryIt: 'Try it: tap this button to change the view.',
      watch: function () { var p = roots.folders.peek(); return String(p.boxes) + String(p.added); },
      prep: function () { tourLib({ clear: true }); } },
    { tab: 'folders', sel: '.view-folders .kw-pages', title: 'Topics',
      text: 'Create keywords to sort and find papers faster. "Concepts" are meta-keywords that group several keywords; for example, the Concept "Neurodegeneration" can include Alzheimer\u2019s, Parkinson\u2019s and ALS. Tap a keyword to toggle. Swipe the chips to the left for other topics: journals, then authors (or tap a dot above them). The brighter a chip, the more papers have it.',
      tryIt: 'Try it: tap Neurodegeneration, then swipe sideways here to see the keywords.',
      watch: function () { var p = roots.folders.peek(); return p.path + '/' + p.page; },
      prep: function () { tourLib({ clear: true, open: true, page: 0 }); } },
    { tab: 'folders', sel: '.view-folders .time-span', title: 'Timeline slider',
      text: 'At the left of the chips. Filters papers by how recently they were published.',
      tryIt: 'Try it: slide to 1 mo, then back to All.',
      watch: function () { return String(roots.folders.peek().span); },
      prep: function () { tourLib({ clear: true, open: true }); } },
    { tab: 'folders', sel: '.view-folders .fold-handle', title: 'Screen split',
      text: 'Tap the dots on the line to fit the split to the chips, and again for the bottom of the screen. Drag them to put it anywhere else, or up to fold the chips away. On the line: papers by stars, and how they are shown. Beside the search: every chip on, or all off.',
      tryIt: 'Try it now.',
      watch: function () { return String(roots.folders.peek().open); },
      prep: function () { tourLib({ clear: true, open: true }); } },
    { tab: 'folders', sel: '.view-folders .view-body .pcard', title: 'A paper box', far: true,
      text: 'Tap to read a paper\u2019s abstract, and find/read the PDF if it could be found. Swipe right for its Share button: the share box has your note, Send privately, Share publicly and Other apps, and who can open your whole Personal library. The pen edits the paper. Swipe left to remove it from your library: it turns red, and a tap keeps it. Hold to choose several papers and remove them together.',
      simple: 'Tap to read a paper\u2019s abstract, and find/read the PDF if it could be found. Swipe right for its Share button: the share box has your note, Send privately, Share publicly and Other apps. The pen edits the paper. Swipe left to remove it from your library: it turns red, and a tap keeps it. Hold to choose several papers and remove them together.',
      tryIt: 'Try it on this paper: tap it to open it, and again to close it. Swipe it right and tap Share, then close the share box. Swipe it left, then tap it to keep it.',
      watch: function () { return tourCount('.view-folders .pcard.is-open') + tourCount('.view-folders .pcard .pcard-share-chip') + tourCount('.sheet .pcard-panel') + tourCount('.view-folders .pcard.is-doomed'); },
      prep: function () { tourLib({ clear: true, open: false, boxes: false }); } },
    { tab: 'folders', sel: '.view-folders .ribbon-menu', title: 'Menu',
      text: 'The same menu on every tab: Add papers (a file, links or DOIs, a folder of PDFs, a backup, a pasted citation), Libraries (yours and those shared with you), AI services, Export and settings (backups, the OpenAlex key, the theme), your account and this tour.',
      simple: 'The same menu on every tab: Add papers (a file, links or DOIs, a folder of PDFs, a backup, a pasted citation), Export and settings (backups, the OpenAlex key, the theme), your account, this tour, and the Advanced version, which has everything else.',
      prep: function () { tourLib({ clear: true, open: true, boxes: false }); } },
    { tab: 'feed', sel: '.tab[data-root=feed]', title: 'Public library',
      text: 'Tab 2: new papers appear here based on the keywords, authors and journals you read in your own search logic, checked twice a day. If you have joined the Tesseract network (off by default), papers shared by people you follow come here too. Each paper says what brought it: an author wrote it, a journal published it, and the keywords or Concepts it matched. At the bottom: papers you moved to your Personal library, then corrections and notices (a withdrawal in red), then papers out of scope.',
      simple: 'Tab 2: papers from your network come here. If you have joined the Tesseract network (off by default), these are the papers shared by people you follow, and the papers sent to you. At the bottom: papers you moved to your Personal library, then corrections and notices (a withdrawal in red), then papers out of scope.',
      prep: function () { if (roots.feed.reload) roots.feed.reload(); } },
    { tab: 'feed', sel: '.view-feed .view-body .pcard', n: 2, title: 'A new paper', far: true,
      text: 'Swipe right to save the paper to your personal library (it turns green), then tap Share to share it. Swipe left to remove a paper that is out of scope (it turns red; a tap keeps it).',
      simple: true,
      tryIt: 'Try it: swipe the first paper right, and the second one left.',
      watch: function () { return tourCount('.view-feed .pcard.is-copied') + tourCount('.view-feed .pcard.is-low') + tourCount('.view-feed .pcard.has-panel'); } },
    { tab: 'library', sel: '.tab[data-root=library]', title: 'Search',
      text: 'Tab 3: the search box finds papers, people on the network, authors and journals online (OpenAlex, which covers PubMed, Crossref, arXiv and more, with Europe PMC as a fallback). Below it, three subtabs set up your search logic: Keywords, Authors and Journals.',
      simple: 'Tab 3: the search box finds papers, authors, journals and people on the network online (OpenAlex, which covers PubMed, Crossref, arXiv and more, with Europe PMC as a fallback). Tap a paper to add it to your Personal library, with its PDF if a free copy is found. Tap Read beside an author for all their new papers, or beside a journal for its new papers with your keywords: they come to your Public library. Authors and Journals, under the search, list them.',
      prep: function () { tourSub('search'); } },
    { tab: 'library', sel: '.view-library .search-tabs [data-sub=concepts]', title: 'Keywords',
      text: 'Your keywords and Concepts. Hold one to choose it (then tap others): Delete, Merge and Rename appear beside the search box. UK / US respells chosen keywords, and Organise asks AI for proposals. The + chips add a new keyword or a new Concept in place. A Concept (dashed, with its number of keywords) groups several keywords under one name: tap it to see and change them. Changes wait below, grouped, until you Apply them.',
      prep: function () { tourSub('concepts'); } },
    { tab: 'library', sel: '.view-library .search-tabs [data-sub=authors]', title: 'Authors',
      text: 'Add authors whose papers you want to keep track of. We call them "Reading" authors, to distinguish from "Following" authors (more on that below). You can either opt to receive all the new papers from an author who you "Read", or only those with certain keywords or concepts. These papers go to your Public library (tab 2). You can also turn on notifications for some authors (a bell after the name).\n\nNote: "Reading" authors are different to "Following" authors: You can "Read" any researcher with a scholarly publication. This action remains private and they will not be notified; in fact most reading authors do not even have a Tesseract account! In contrast, you can only "Follow" a scholar who has installed this app and activated their Tesseract network (deactivated by default). "Following" someone will notify them, and the goal is to connect, receive publicly shared papers in each other\u2019s feed, and to send/receive messages and papers privately.',
      prep: function () { tourSub('authors'); } },
    { tab: 'library', sel: '.view-library .reading-row', title: 'A Reading author', demoOnly: true,
      text: 'Example: Albert Einstein is a "Reading" author here. Only his new papers with the keywords Relativity or Quantum theory come to your Public library.',
      tryIt: 'Try it: tap his name to turn notifications on, and tap it again to turn them off.',
      watch: function () { var r = doc.querySelector('.view-library .reading-row'); return r ? r.textContent + r.querySelectorAll('.is-on').length : ''; },
      prep: function () { tourSub('authors'); } },
    { tab: 'library', sel: '.view-library .search-tabs [data-sub=journals]', title: 'Journals',
      text: 'Add important journals or preprint servers whose papers you want to follow and make the app automatically search for certain keywords or Concepts of interest to find new publications for you. These results will also go to your Public library.',
      prep: function () { tourSub('journals'); } },
    { tab: 'library', sel: '.view-library .reading-row', title: 'A Reading journal', demoOnly: true,
      text: 'Example: from the journal Annalen der Physik, only the papers that match the Concept Physics come to your Public library. Tap a Concept in a line like this to see its keywords right below it, take one out or add others.',
      prep: function () { tourSub('journals'); } },
    { tab: 'network', sel: '.view-network .net-toggle, .tab[data-root=network]', title: 'My network',
      text: 'Joining the Tesseract network is fully optional and off by default; this switch turns it on/off. You can follow other researchers, send/receive papers and short private messages, or share papers with your "Followers". Above it, two more switches share your reading logic and your Personal library with your followers or with everyone. The ? after each switch says what it does.', simple: 'Joining the Tesseract network is fully optional and off by default; this switch turns it on/off. You can follow other researchers, send/receive papers and short private messages, or share papers with your "Followers". The ? after each switch says what it does.' },
    { tab: 'network', sel: '.view-network .ribbon-menu', title: 'Account', text: 'Account settings and security.', simple: true },
    { tab: 'folders', sel: '.view-folders .ribbon-menu', title: 'Help', text: 'Take this tour again at any time from the menu.',
      simple: 'Take this tour again at any time from the menu. The menu also has the Advanced version: keywords and Concepts, a search logic that brings you new papers, AI and the reading network.',
      prep: function () { tourLib({ clear: true, open: true, boxes: false }); } }
  ];

  // ---- the tour's example library: in memory, made anew for each tour, gone when it ends
  /** Papers of old scientists, dated in the last days, months and years (so the timeline has something to choose
   *  among), with keywords and Concepts; the authors and journals read, with their keywords; and new papers in the
   *  Public library, each brought in by one of those. mb: the store's own database, for the feed's rows. */
  function seedDemo(store, mb) {
    var now = Date.now();
    function ago(days) { return new Date(now - days * 86400000).toISOString().slice(0, 10); }
    function names(list) { return list.map(function (n) { return M.normalizeName(n, true); }); }
    function paper(days, authors, title, journal, tags, abstract) {
      var d = ago(days);
      return M.normalizeRef({ type: 'article', title: title, authors: names(authors), journal: journal, date: d, year: Number(d.slice(0, 4)), tags: tags, abstract: abstract });
    }
    var AZ = 'Alzheimer\u2019s', PK = 'Parkinson\u2019s';
    store.setMeta('private_flat', '1');           // one by one, by publication date
    store.setMeta('library_filter_open', '1');    // the topics open
    store.importRefs([
      paper(2, ['Albert Einstein'], 'On the electrodynamics of moving bodies', 'Annalen der Physik', ['Relativity', 'Electromagnetism'],
        'An example for the tour. Special relativity: the laws of physics are the same for all observers in uniform motion, and the speed of light is the same for all of them.'),
      paper(5, ['Isaac Newton'], 'A new theory about light and colours', 'Philosophical Transactions', ['Optics'],
        'An example for the tour. Experiments with a prism show that white light is a mixture of rays of different colours, each bent by a different amount.'),
      paper(20, ['Alois Alzheimer'], 'On a peculiar disease of the cerebral cortex', 'Allgemeine Zeitschrift f\u00fcr Psychiatrie', [AZ],
        'An example for the tour. The case of a woman with memory loss and disorientation, and the plaques and tangles found in her brain: the first description of Alzheimer\u2019s disease.'),
      paper(45, ['Galileo Galilei'], 'The starry messenger', '', ['Astronomy'],
        'An example for the tour. Observations with a new telescope: mountains on the Moon, many stars never seen before, and four moons going around Jupiter.'),
      paper(70, ['James Parkinson'], 'An essay on the shaking palsy', '', [PK],
        'An example for the tour. Six cases of a slowly progressing illness with tremor at rest, a bent posture and a hurried gait: the first description of Parkinson\u2019s disease.'),
      paper(120, ['Jean-Martin Charcot', 'Alix Joffroy'], 'Two cases of progressive muscular atrophy with lesions of the grey matter and of the anterolateral tracts of the spinal cord', 'Archives de Physiologie Normale et Pathologique', ['ALS'],
        'An example for the tour. Muscle wasting and spasticity traced to the loss of motor neurons in the spinal cord: the first description of amyotrophic lateral sclerosis (ALS).'),
      paper(150, ['Marie Curie'], 'Rays emitted by compounds of uranium and of thorium', 'Comptes Rendus', ['Radioactivity'],
        'An example for the tour. Thorium gives off rays as uranium does, and two uranium minerals are more active than uranium itself: a sign of an unknown element. Radioactivity is a property of the atom.'),
      paper(240, ['Charles Darwin', 'Alfred Russel Wallace'], 'On the tendency of species to form varieties', 'Journal of the Proceedings of the Linnean Society', ['Evolution'],
        'An example for the tour. Varieties and species arise by natural selection: evolution by the survival of those best fitted to their surroundings.'),
      paper(330, ['Gregor Mendel'], 'Experiments on plant hybridization', 'Verhandlungen des naturforschenden Vereines in Br\u00fcnn', ['Genetics'],
        'An example for the tour. Crosses of pea plants show that traits are inherited as separate units, in fixed ratios: the beginning of genetics.'),
      paper(500, ['Albert Einstein'], 'The foundation of the general theory of relativity', 'Annalen der Physik', ['Relativity', 'Gravitation'],
        'An example for the tour. General relativity: gravitation is the curvature of space and time by matter and energy.'),
      paper(900, ['James Clerk Maxwell'], 'A dynamical theory of the electromagnetic field', 'Philosophical Transactions', ['Electromagnetism', 'Optics'],
        'An example for the tour. Electricity and magnetism in one set of equations, with light as an electromagnetic wave.'),
      paper(1100, ['Isaac Newton'], 'Mathematical principles of natural philosophy', '', ['Gravitation'],
        'An example for the tour. The three laws of motion and the law of universal gravitation, which together explain the orbits of the planets.')
    ]);
    store.setConcepts([
      { name: 'Neurodegeneration', words: [AZ, PK, 'ALS'] },
      { name: 'Physics', words: ['Relativity', 'Gravitation', 'Optics', 'Electromagnetism', 'Quantum theory', 'Radioactivity'] },
      { name: 'Life sciences', words: ['Evolution', 'Genetics'] }
    ]);
    // the reading logic: authors (privately read) and journals, each with its keywords
    function read(kind, label, keywords, all) {
      var id = store.addFollow({ kind: kind, label: label, oa: '', keywords: keywords });
      if (all) store.setReadsAll(id, true);
      return id;
    }
    var einstein = read('author', 'Albert Einstein', ['Relativity', 'Quantum theory']);
    var alzheimer = read('author', 'Alois Alzheimer', ['@Neurodegeneration']);
    var galileo = read('author', 'Galileo Galilei', ['Astronomy']);
    var newton = read('author', 'Isaac Newton', [], true);
    var curie = read('author', 'Marie Curie', ['Radioactivity']);
    var annalen = read('journal', 'Annalen der Physik', ['@Physics']);
    var transactions = read('journal', 'Philosophical Transactions', ['Optics', 'Gravitation']);
    // new papers in the Public library, as the check for new papers stores them
    var n = 0;
    function fresh(days, via, authors, title, journal, abstract) {
      var d = ago(days);
      var raw = JSON.stringify({ display_name: title, type: 'article', publication_date: d, publication_year: Number(d.slice(0, 4)),
        authorships: authors.map(function (a) { return { author: { display_name: a } }; }), primary_location: { source: { display_name: journal } }, abstract: abstract });
      n++;
      via.forEach(function (id) {
        mb.dbExec('INSERT INTO feed (follow_id, key, kind, raw, pubdate, found, state) VALUES (?, ?, ?, ?, ?, ?, 0)', JSON.stringify([id, 'tour:' + n, 'openalex', raw, d, now - n]));
      });
    }
    fresh(1, [einstein], ['Albert Einstein', 'Boris Podolsky', 'Nathan Rosen'], 'Can quantum-mechanical description of physical reality be considered complete?', 'Physical Review',
      'An example for the tour. A thought experiment with two particles far apart, to ask whether quantum theory says all there is to say about them.');
    fresh(2, [galileo], ['Galileo Galilei'], 'Dialogue concerning the two chief world systems', '',
      'An example for the tour. Three friends talk for four days about astronomy: does the Earth go around the Sun, or the Sun around the Earth?');
    fresh(3, [curie], ['Pierre Curie', 'Marie Curie'], 'On a new radioactive substance contained in pitchblende', 'Comptes Rendus',
      'An example for the tour. A substance far more active than uranium is separated from pitchblende; its radioactivity points to a new element, named polonium.');
    fresh(5, [newton, transactions], ['Isaac Newton'], 'An account of a new catadioptrical telescope', 'Philosophical Transactions',
      'An example for the tour. A telescope that gathers light with a mirror instead of a lens, so its images have no coloured edges: optics put to use.');
    fresh(8, [annalen], ['Max Planck'], 'On the law of the energy distribution in the normal spectrum', 'Annalen der Physik',
      'An example for the tour. The light of a hot body is explained by energy that comes in small packets: the beginning of quantum theory.');
    fresh(12, [einstein, annalen], ['Albert Einstein'], 'Does the inertia of a body depend upon its energy content?', 'Annalen der Physik',
      'An example for the tour. From special relativity: the mass of a body is a measure of the energy it holds.');
    fresh(20, [alzheimer], ['Alois Alzheimer'], 'On certain peculiar diseases of old age', 'Zeitschrift f\u00fcr die gesamte Neurologie und Psychiatrie',
      'An example for the tour. More cases of dementia with plaques in the brain, and how they differ: Alzheimer\u2019s disease described further.');
  }

  /** Every screen drawn again from S (the example library, or yours again). */
  function redrawForStore() {
    labelMap = null;
    if (labelSave) { root.clearTimeout(labelSave); labelSave = null; }
    followedNames = [];
    if (roots.folders && roots.folders.arrange) roots.folders.arrange({ reload: true });
    if (roots.feed && roots.feed.reload) roots.feed.reload();
    if (roots.library && roots.library.isReading && roots.library.refresh) roots.library.refresh();
    refreshLibrary(true);
    syncTabs();
  }
  /** The example library made and shown: done(true), or done(false) when it could not be made (the tour then only shows). */
  function startDemo(done) {
    withSql(guard(function (err, SQL) {
      if (err || demo) { done(!!demo); return; }
      var store;
      try {
        var mb = memoryBridge(new SQL.Database());
        store = TESS.makeStore();
        store.init(mb);
        seedDemo(store, mb);
      } catch (e) { done(false); return; }
      // papers of yours swiped left wait as they are; S is the examples until the tour ends
      demo = { store: store, doomed: doomed, asked: TESS.cloud && TESS.cloud.lastId ? TESS.cloud.lastId() : 0 };
      doomed = {};
      S = store;
      doc.body.classList.add('is-demo');
      redrawForStore();
      done(true);
    }));
  }
  /** Your own library again, as it was; what the phone reported meanwhile is handled now. */
  function endDemo() {
    if (!demo) return;
    doomed = demo.doomed;
    demo = null;
    S = OWN;
    doc.body.classList.remove('is-demo');
    redrawForStore();
    var waiting = visitEvents.splice(0);
    if (waiting.length) handleEvents(waiting);
  }

  var tourOn = null;
  // what would open over the tour on its own (a welcome) waits until the tour has ended
  var afterTourList = [];
  function afterTour(fn) { if (tourOn) afterTourList.push(fn); else fn(); }
  // the tour is in the three-stripe menu on every tab (no ? in the top bars: it took room from the search box)
  function helpButton() { return null; }
  // the tour finished (the box on its last step): the menu offers it again
  function tourDone() { return OWN.getMeta('tour_done', '') === '1'; }
  /** The tour as a menu item (people.js puts it in the account menu too). */
  function tourItem() { return { icon: 'help', label: 'Tour', hint: tourDone() ? 'Take the tour again' : 'The four tabs, with an example library', action: guard(startTour) }; }
  function paintTourDone() { doc.body.classList.toggle('tour-done', tourDone()); }
  /**
   * The menu, the same on every tab: your library (import, organise, libraries), AI and settings, the network (profile,
   * invites, account), then help. While someone else's library is open: the way back first, and nothing that would change it.
   */
  function openMainMenu() {
    var P = TESS.people, sep = { sep: true }, visiting = visit && S === visit.store;
    var items = [];
    if (visiting) items.push({ icon: 'back', label: 'Back to my library', hint: 'Leave ' + visit.name + '\u2019s library', action: guard(function () { endVisit(); }) }, sep);
    if (!visiting) items.push(
      { icon: 'import', label: 'Add papers', hint: 'A file, links or DOIs, PDFs, a backup', action: guard(openAddSheet) },
      { icon: 'check-all', label: 'Choose several papers', hint: simple() ? 'Stars or delete, all at once' : rootName === 'feed' ? 'Ask the AI about them' : 'Ask the AI, or change keywords, Concepts and stars', action: guard(chooseSeveral) });
    // the Simple version: adding papers, the settings, your account, the tour and the way to Advanced; no other
    // people's libraries, AI or reading network
    if (simple()) items.push(sep, { icon: 'settings', label: 'Export and settings', hint: 'Back up, save folder, OpenAlex key, theme', action: guard(openTools) }, sep);
    else {
      // Libraries: yours, and those of people you follow that are open to you
      items.push({ icon: 'person', label: 'Libraries', hint: 'Yours and those shared with you', action: guard(function () { openLibraries(); }) }, sep);
      if (!visiting) items.push(
        { icon: 'sparkle', label: 'AI services', hint: T.configured() ? T.picked().map(function (p) { return p.name; }).join(', ') : 'Not set up', action: guard(openTagSetup) },
        { icon: 'settings', label: 'Export and settings', hint: 'Back up, save folder, OpenAlex key, theme', action: guard(openTools) }, sep);
    }
    if (P && P.menuItems) items = items.concat(P.menuItems(), [sep]);
    if (!visiting) items.push(modeItem());
    items.push(tourItem());
    if (P && P.termsItem) items.push(P.termsItem());
    D.actionSheet('Menu', items);
  }

  // ---------------------------------------------------------------- Simple or Advanced
  // Asked once, on the first start; switched at any time in the menu. See simple() in the navigation.
  var MODE_TEXT = {
    simple: ['Simple', 'Search papers, keep them in your Personal library, and send or share them on your network.'],
    advanced: ['Advanced', 'Everything: keywords and Concepts, a search logic that brings you new papers, AI and the reading network.']
  };
  /** The version kept on this device, before anything is drawn. */
  function loadMode() {
    simpleMode = OWN.getMeta('app_mode', '') === 'simple';
    doc.body.classList.toggle('is-simple', simpleMode);
  }
  /** Used before the two versions existed (or a version was chosen): it stays Advanced, as it was, and nothing is asked. */
  function usedBefore() {
    try {
      return OWN.stats().count > 0 || OWN.follows().length > 0 || OWN.concepts().length > 0 ||
        ['tour_asked', 'tour_done', 'people_member', 'terms_accepted', 'datafolder_asked', 'recent_searches'].some(function (k) { return !!OWN.getMeta(k, ''); });
    } catch (e) { return true; }
  }
  /**
   * The version changed (the menu, or the first start's question): the tabs and every screen drawn for it, on the tab
   * you are on. Nothing is deleted either way. keepOpen: what is open over the tabs stays (the first start: a paper
   * shared to the app may be on its way in).
   */
  function setMode(mode, quiet, keepOpen) {
    var to = mode === 'simple';
    if (tourOn || demo) { D.toast('Not during the tour'); return; }
    OWN.setMeta('app_mode', to ? 'simple' : 'advanced');
    if (to === simpleMode) return;
    if (!keepOpen) { while (stack.length > 1) pop(); }   // (someone else's library open: back to yours)
    if (panelCard) closePanel(panelCard);
    endPick();
    simpleMode = to;
    doc.body.classList.toggle('is-simple', simpleMode);
    buildTabbar();
    if (roots.library && roots.library.modeChanged) roots.library.modeChanged();
    if (roots.folders && roots.folders.arrange) roots.folders.arrange({ reload: true });
    if (roots.feed && roots.feed.reload) roots.feed.reload();
    // My network draws itself each time it is shown; shown now, it is drawn again (a member's: a join being typed stays)
    if (rootName === 'network' && roots.network && roots.network.onShow && TESS.people && TESS.people.canShare && TESS.people.canShare()) roots.network.onShow();
    refreshLibrary(true);
    syncTabs();
    if (!quiet) D.toast(to ? 'Simple version. Nothing was deleted.' : 'Advanced version', 'Undo', guard(function () { setMode(to ? 'advanced' : 'simple', true); }));
  }
  /** In the menu: the other version, one tap away. */
  function modeItem() {
    return simple()
      ? { icon: 'mode', label: 'Advanced version', hint: 'Keywords, search logic, AI and more', action: guard(function () { setMode('advanced'); }) }
      : { icon: 'mode', label: 'Simple version', hint: 'Only search, your library and sharing', action: guard(function () { setMode('simple'); }) };
  }
  /**
   * The first start (nothing in the library, nothing chosen yet): Simple or Advanced? One of them must be tapped. An
   * install from before the question stays Advanced. The tour's offer waits for the answer (see offerTour).
   */
  var modeAsking = false;
  function askMode() {
    // (tests: no question unless one asks for it; a test that only switches the tour's offer off gets neither)
    var off = root.__noModeAsk !== undefined ? !!root.__noModeAsk : !!root.__noTourOffer;
    if (OWN.getMeta('app_mode', '') || off || modeAsking) return;
    if (usedBefore()) { OWN.setMeta('app_mode', 'advanced'); return; }
    var entry = null;
    modeAsking = true;
    function choice(mode) {
      return h('button.mode-choice', { type: 'button', 'data-mode': mode, onclick: guard(function () {
        modeAsking = false;
        entry.locked = false; entry.close();
        setMode(mode, true, true);
      }) }, h('span.mode-choice-name', MODE_TEXT[mode][0]), h('span.mode-choice-text', MODE_TEXT[mode][1]));
    }
    entry = D.dialog({ title: 'Simple or Advanced?', cancel: false,
      body: [h('p', 'Which version of Tesseract would you like to use?'),
        h('div.mode-choices', choice('simple'), choice('advanced')),
        h('p.mode-note', 'You can switch at any time in the menu (the three stripes at the top right).')] });
    entry.locked = true;   // one of the two is tapped: Back and a tap beside the box leave it open
    entry.el.classList.add('mode-ask');
  }
  /** Offered once on the first start (not during another question): take the tour? A box: do not ask again. */
  function offerTour(tries) {
    if (root.__noTourOffer || OWN.getMeta('tour_asked', '') === '1' || tourOn) return;
    tries = tries || 0;
    // (while Simple or Advanced is asked: after it, however long that takes)
    if (modeAsking) { root.setTimeout(guard(function () { offerTour(tries); }), 1500); return; }
    if (D.overlayCount() || stack.length > 1) { if (tries < 20) root.setTimeout(guard(function () { offerTour(tries + 1); }), 3000); return; }
    var box = h('input', { type: 'checkbox', checked: 'checked' });
    box.checked = true;
    D.dialog({ title: 'Welcome to Tesseract',
      body: [h('p', 'This is a short tour. You can take it again at any time from the menu (the three stripes at the top right).'),
        h('label.tour-ask', box, h('span', 'Do not ask again'))],
      confirm: 'Take the tour', cancel: 'Not now',
      onConfirm: guard(function () { OWN.setMeta('tour_asked', '1'); startTour(); }),
      onClose: guard(function () { if (box.checked) OWN.setMeta('tour_asked', '1'); }) });
  }
  function startTour() {
    if (tourOn || visit) { if (visit && !tourOn) D.toast('Go back to your own library first'); return; }
    while (D.overlayCount()) { if (!D.closeTopOverlay(true)) break; }
    while (stack.length > 1) pop();
    if (panelCard) closePanel(panelCard);
    endPick();
    if (rootName !== 'folders') showRoot('folders');   // while S is still your library: what leaving a tab does is done for yours
    var stopped = false;
    tourOn = { end: function () { stopped = true; tourOn = null; } };   // until the examples are ready
    startDemo(function (made) {
      if (stopped) { endDemo(); afterTourList.splice(0).forEach(function (fn) { guard(fn)(); }); return; }
      tourOn = null;
      runTour(made);
    });
  }
  function runTour(live) {
    // the Simple version: only the steps about what it has, in its own words (st.simple: the words, or true: the same)
    var plain = simple();
    var steps = TOUR.filter(function (st) { return roots[st.tab] && (live || !st.demoOnly) && (!plain || st.simple); });
    var i = 0;
    var was = null, tried = false, tryLine = null, lastAt = '';
    // around the part the arrow points at: four panes that take every touch, and a fifth over the part itself unless
    // the step asks to try it. The ring's shadow dims what is behind them.
    var panes = [0, 1, 2, 3, 4].map(function () { return h('div.tour-pane'); });
    var ring = h('div.tour-ring'), arrow = h('div.tour-arrow', { 'aria-hidden': 'true' });
    var fill = h('span.tour-progress-fill');
    var bar = h('div.tour-progress', { role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(steps.length) }, fill);
    var content = h('div.tour-content');
    var card = h('div.tour-card', { role: 'dialog', 'aria-live': 'polite' }, bar, content);
    arrow.innerHTML = '<svg viewBox="0 0 28 18" width="28" height="18"><path d="M14 3 L25 15 H3 Z" fill="#39e27a" stroke="#39e27a" stroke-width="4" stroke-linejoin="round"/></svg>';
    var layer = h('div.tour', panes, ring, arrow, card);
    doc.body.appendChild(layer);
    doc.body.classList.add('has-tour');
    function seen(n) { var r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !n.closest('.is-hidden'); }
    function parts(st) { return Array.prototype.filter.call(doc.querySelectorAll(st.sel), seen).slice(0, st.n || 1); }
    /** The part's place on the screen (several parts: the box around them), or null when it is not there. */
    function placeOf(st) {
      var els = parts(st);
      if (!els.length) return null;
      var a = els[0].getBoundingClientRect(), r = { left: a.left, top: a.top, right: a.right, bottom: a.bottom };
      els.slice(1).forEach(function (el) {
        var b = el.getBoundingClientRect();
        r.left = Math.min(r.left, b.left); r.top = Math.min(r.top, b.top); r.right = Math.max(r.right, b.right); r.bottom = Math.max(r.bottom, b.bottom);
      });
      return r;
    }
    function tidy() {
      while (D.overlayCount()) { if (!D.closeTopOverlay(true)) break; }
      if (panelCard) closePanel(panelCard);
      endPick();
      if (doc.activeElement && doc.activeElement.blur && /^(INPUT|TEXTAREA)$/.test(doc.activeElement.tagName)) doc.activeElement.blur();
    }
    function end() {
      if (!tourOn) return;
      tourOn = null;
      root.clearInterval(timer);
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      doc.body.classList.remove('has-tour');
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('scroll', onScroll, true);
      root.removeEventListener('resize', place);
      tidy();
      if (rootName !== 'folders') showRoot('folders');   // while S is still the examples: leaving a tab marks theirs, not yours
      endDemo();
      afterTourList.splice(0).forEach(function (fn) { guard(fn)(); });
    }
    function go(d) { i += d; if (i < 0) i = 0; if (i >= steps.length) { end(); return; } show(); }
    function show() {
      var st = steps[i];
      tidy();
      if (rootName !== st.tab) showRoot(st.tab);
      if (st.prep) st.prep();
      was = null; tried = false;
      drawCard();
      root.setTimeout(guard(function () {
        if (!tourOn || steps[i] !== st) return;
        var el = parts(st)[0];
        if (el) {
          var r0 = el.getBoundingClientRect();
          if (r0.top < 60 || r0.bottom > root.innerHeight - 80) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { el.scrollIntoView(); } }
        }
        place();
        if (live && st.watch) was = st.watch();
      }), 260);
    }
    /** The card's words for this step: the bar, the text, what to try, and on the last step the box. */
    function drawCard() {
      var st = steps[i], n = steps.length;
      bar.setAttribute('aria-valuenow', String(i + 1));
      bar.setAttribute('aria-label', 'Step ' + (i + 1) + ' of ' + n);
      fill.style.width = ((i + 1) / n * 100).toFixed(2) + '%';
      D.clear(content);
      card.setAttribute('aria-label', st.title);
      var words = h('div.tour-body', (plain && typeof st.simple === 'string' ? st.simple : st.text).split('\n\n').map(function (t) { return h('p.tour-text', t); }));
      if (live && st.note) words.appendChild(h('p.tour-note', (plain && st.simpleNote) || st.note));
      content.appendChild(words);
      tryLine = null;
      if (live && st.tryIt) {
        tryLine = h('p.tour-try', h('span.tour-try-mark', icon('check', 12)), h('span', st.tryIt));
        content.appendChild(tryLine);
      }
      if (i === n - 1) {
        var doneBox = h('input', { type: 'checkbox' });
        doneBox.checked = tourDone();
        doneBox.addEventListener('change', guard(function () { OWN.setMeta('tour_done', doneBox.checked ? '1' : ''); paintTourDone(); place(); }));
        content.appendChild(h('label.tour-ask.tour-done-ask', doneBox, h('span', 'I have finished the tour', h('small', 'The ? then moves into the three-stripe menu.'))));
      }
      content.appendChild(h('div.tour-buttons',
        h('button.btn.btn-quiet.tour-end', { type: 'button', onclick: guard(end) }, 'End tour'),
        i > 0 ? h('button.btn.btn-outline.tour-back', { type: 'button', onclick: guard(function () { go(-1); }) }, 'Back') : null,
        h('button.btn.btn-primary.tour-next', { type: 'button', onclick: guard(function () { go(1); }) }, i === n - 1 ? 'Done' : 'Next')));
      place();
    }
    function put(node, x, y, w, hgt) {
      node.style.left = Math.round(x) + 'px'; node.style.top = Math.round(y) + 'px';
      node.style.width = Math.max(0, Math.round(w)) + 'px'; node.style.height = Math.max(0, Math.round(hgt)) + 'px';
    }
    /** The ring, the arrow, the panes and the card, where the part is now. */
    function place() {
      if (!tourOn) return;
      var st = steps[i], r = placeOf(st);
      var W = root.innerWidth, H = root.innerHeight, pad = 5;
      ring.hidden = arrow.hidden = !r;
      layer.classList.toggle('is-plain', !r);
      lastAt = r ? [r.left, r.top, r.right, r.bottom, W, H].map(Math.round).join(',') : 'none,' + W + ',' + H;
      if (!r) {
        put(panes[0], 0, 0, W, H);
        [1, 2, 3, 4].forEach(function (k) { put(panes[k], 0, 0, 0, 0); });
        card.style.top = Math.max(12, (H - card.offsetHeight) / 2) + 'px';
        return;
      }
      var x0 = Math.max(4, r.left - pad), y0 = Math.max(4, r.top - pad), x1 = Math.min(W - 4, r.right + pad), y1 = Math.min(H - 4, r.bottom + pad);
      put(ring, x0, y0, x1 - x0, y1 - y0);
      put(panes[0], 0, 0, W, y0); put(panes[1], 0, y1, W, H - y1); put(panes[2], 0, y0, x0, y1 - y0); put(panes[3], x1, y0, W - x1, y1 - y0);
      if (live && st.tryIt) put(panes[4], 0, 0, 0, 0); else put(panes[4], x0, y0, x1 - x0, y1 - y0);
      // the card on the side with more room; the arrow between it and the part, pointing at it
      var cx = Math.min(W - 24, Math.max(24, (x0 + x1) / 2));
      var below = (y0 + y1) / 2 < H / 2;
      arrow.style.left = (cx - 14) + 'px';
      arrow.classList.toggle('is-down', !below);
      var ch = card.offsetHeight;
      if (below) {
        var at = Math.min(y1 + 4, H - ch - 40);
        arrow.style.top = at + 'px';
        card.style.top = (st.far ? Math.max(at + 24, H - ch - 12) : Math.min(at + 24, H - ch - 12)) + 'px';
      } else {
        var ab = Math.max(y0 - 24, ch + 36);
        arrow.style.top = ab + 'px';
        card.style.top = Math.max(12, ab - ch - 4) + 'px';
      }
    }
    // a few times a second: was it tried (the line on the card says so), and has the part moved or grown
    var timer = root.setInterval(guard(function () {
      if (!tourOn) return;
      var st = steps[i];
      if (tryLine && !tried && was !== null && st.watch && st.watch() !== was) { tried = true; tryLine.classList.add('is-done'); }
      var r = placeOf(st), W = root.innerWidth, H = root.innerHeight;
      var at = r ? [r.left, r.top, r.right, r.bottom, W, H].map(Math.round).join(',') : 'none,' + W + ',' + H;
      if (at !== lastAt) place();
    }), 250);
    var scrollWait = 0;
    function onScroll() {
      if (scrollWait) return;
      scrollWait = root.requestAnimationFrame(function () { scrollWait = 0; place(); });
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); return; }
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;   // typing, as a step asks
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
    }
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('scroll', onScroll, true);
    root.addEventListener('resize', place);
    tourOn = { end: end };
    show();
  }

  // ---------------------------------------------------------------- choosing several papers
  // Hold a paper (in Paper search or on a shelf) to start choosing; then each tap adds or removes a paper, and the bar
  // on top deletes the chosen ones together. Back, the close button, or leaving the view stops choosing.

  var pick = null;   // { view, ids: { id: true }, n, label }
  var HOLD_MS = 480;

  function picking(view) { return !!pick && pick.view === view; }

  var DRAG_HOLD_MS = 260;
  var drag = null;

  /**
   * Makes a paper's node choosable: hold to start choosing (with it), tap while choosing to add or remove it.
   * While choosing, hold a chosen book (or keep holding after it was chosen) and drag to carry every chosen paper to another shelf.
   */
  /** Text selected on the page (to copy): a tap that ends a selection does not open or close a paper. */
  function textChosen() { var sel = root.getSelection && root.getSelection(); return !!(sel && String(sel).trim()); }
  function selecting(node, view) { return node.classList.contains('is-open') && !picking(view); }
  function choosable(node, id, view, open, shelf) {
    var timer = null, dragTimer = null, from = null, held = false, armed = false, moved = false;
    node.setAttribute(view.pickAttr || 'data-ref', String(id));
    if (picking(view) && pick.ids[id]) node.classList.add('is-picked');
    function cancel() { if (timer) { root.clearTimeout(timer); timer = null; } }
    function cancelArm() { if (dragTimer) { root.clearTimeout(dragTimer); dragTimer = null; } }
    function buzz() { if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (err) { /* no vibration */ } } }
    node.addEventListener('pointerdown', function (e) {
      held = false; armed = false; moved = false;
      if (e.inPreview) { from = null; cancel(); cancelArm(); return; }   // in the open paper's text: not a hold
      from = [e.clientX, e.clientY];
      cancel(); cancelArm();
      // an open paper: holding selects its text to copy (the phone's own selection), it does not choose the paper
      if (selecting(node, view)) return;
      if (picking(view)) {
        if (view.canMove && pick.ids[id]) dragTimer = root.setTimeout(guard(function () { dragTimer = null; armed = true; buzz(); }), DRAG_HOLD_MS);
        return;
      }
      timer = root.setTimeout(guard(function () {
        timer = null;
        held = true;
        buzz();
        startPick(view, id, shelf);
        if (view.canMove) armed = true;   // still holding: moving now carries the paper
      }), HOLD_MS);
    });
    node.addEventListener('pointermove', function (e) {
      var far = from && (Math.abs(e.clientX - from[0]) > 8 || Math.abs(e.clientY - from[1]) > 8);
      if (!far) return;
      if (armed && !drag && picking(view)) { moved = true; beginDrag(view, node, e); return; }
      cancel(); cancelArm();
    });
    // a held, armed book must not scroll the shelf under the finger
    node.addEventListener('touchmove', function (e) { if ((armed || drag) && e.cancelable) e.preventDefault(); }, { passive: false });
    function release() { cancel(); cancelArm(); armed = false; }
    node.addEventListener('pointerup', release);
    node.addEventListener('pointercancel', function () { release(); });
    node.addEventListener('pointerleave', function () { cancel(); cancelArm(); });
    // a computer has no long press: a right-click starts choosing, or chooses one more
    node.addEventListener('contextmenu', guard(function (e) {
      if (selecting(node, view)) return;
      e.preventDefault();
      if (held) return;   // a touch screen's long press also sends this
      cancel(); cancelArm();
      if (picking(view)) togglePick(id, shelf); else startPick(view, id, shelf);
    }));
    node.addEventListener('click', guard(function () {
      if (held) { held = false; return; }   // the click that ends the hold
      if (textChosen()) return;             // text was selected to copy: the paper stays as it is
      if (node.swipedAt && Date.now() - node.swipedAt < 500) return;   // the click that ends a swipe
      if (moved) { moved = false; return; } // the click that ends a drag
      if (picking(view)) { togglePick(id, shelf); return; }
      open();
    }));
    return node;
  }

  /** The shelf under a point and whether the chosen papers may be dropped on it. */
  function shelfAt(view, x, y) {
    var el = root.document.elementFromPoint(x, y);
    var node = el && el.closest ? el.closest('.shelf, .shelf-head') : null;
    if (!node || !view.el.contains(node) || !node.__shelf) return null;
    return node;
  }

  function dropTagOf(node) {
    var sh = node && node.__shelf;
    return sh && sh.dropTag !== undefined ? sh.dropTag : null;
  }

  function beginDrag(view, node, e) {
    var title = node.getAttribute('title') || '';
    var ghost = h('div.drag-ghost', h('span.drag-ghost-title', pick.n > 1 ? pick.n + ' papers' : title || '1 paper'));
    root.document.body.appendChild(ghost);
    view.el.classList.add('is-dragging');
    drag = { view: view, ghost: ghost, over: null, x: e.clientX, y: e.clientY, pid: e.pointerId, node: node, scroller: null };
    try { node.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
    function mark(x, y) {
      var n = shelfAt(view, x, y);
      var tag = dropTagOf(n);
      var from = pick.from, ok = false;
      if (n && tag !== null) {
        // dropping onto the shelf every chosen paper already stands on does nothing
        ok = Object.keys(pick.ids).some(function (id) {
          if (tag === '') return !!from[id];
          var r = S.get(Number(id));
          return !!r && !(r.tags || []).some(function (t) { return U.fold(t) === U.fold(tag); });   // only where it changes something
        });
      }
      if (drag.over && drag.over !== n) drag.over.classList.remove('is-drop');
      drag.over = ok ? n : null;
      if (ok) n.classList.add('is-drop');
      ghost.classList.toggle('is-over', ok);
    }
    function place() { ghost.style.transform = 'translate(' + Math.round(drag.x + 10) + 'px,' + Math.round(drag.y - 28) + 'px)'; }
    function onMove(ev) { drag.x = ev.clientX; drag.y = ev.clientY; place(); mark(drag.x, drag.y); }
    function finish(ev, drop) {
      root.document.removeEventListener('pointermove', onMove, true);
      root.document.removeEventListener('pointerup', onUp, true);
      root.document.removeEventListener('pointercancel', onCancel, true);
      root.clearInterval(drag.scroller);
      var d = drag, target = d.over;
      drag = null;
      view.el.classList.remove('is-dragging');
      if (target) target.classList.remove('is-drop');
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      try { node.releasePointerCapture(d.pid); } catch (err) { /* already released */ }
      if (drop && target) dropPicked(view, dropTagOf(target));
    }
    function onUp(ev) { finish(ev, true); }
    function onCancel(ev) { finish(ev, false); }
    root.document.addEventListener('pointermove', onMove, true);
    root.document.addEventListener('pointerup', onUp, true);
    root.document.addEventListener('pointercancel', onCancel, true);
    // the bookcase scrolls up and down while a paper is carried near its top or bottom
    drag.scroller = root.setInterval(function () {
      var r = view.body.getBoundingClientRect(), edge = 70, step = 0;
      if (drag.y < r.top + edge) step = -Math.ceil((r.top + edge - drag.y) / 5);
      else if (drag.y > r.bottom - edge) step = Math.ceil((drag.y - (r.bottom - edge)) / 5);
      if (step) { view.body.scrollTop += step; mark(drag.x, drag.y); }
    }, 16);
    place();
    mark(drag.x, drag.y);
  }

  /** From the menu: choosing started in the library shown (else the Personal library), none chosen yet (a paper held does the same). */
  function chooseSeveral() {
    if (rootName === 'feed' && mayAsk() && roots.feed) { if (!picking(roots.feed)) startPick(roots.feed, null); return; }
    if (rootName !== 'folders') showRoot('folders');
    var v = roots.folders;
    if (v && !picking(v)) startPick(v, null);
  }
  /** Puts the chosen papers on a shelf (a tag), taking them off the shelf each was chosen on; '' only takes them off. Can be undone. */
  function dropPicked(view, tag) {
    var ids = Object.keys(pick.ids).map(Number), from = pick.from, before = {}, changed = 0;
    ids.forEach(function (id) {
      var ref = S.get(id);
      if (!ref) return;
      var old = (ref.tags || []).slice();
      var tags = tag === '' ? old.filter(function (t) { return !from[id] || U.fold(t) !== U.fold(from[id]); }) : G.move(old, from[id], tag);
      if (tags.join('\n') === old.join('\n')) return;
      before[id] = old;
      ref.tags = tags;
      S.update(id, ref);
      changed++;
    });
    endPick();
    refreshLibrary(false);
    if (roots.folders && roots.folders.render) roots.folders.render();
    var what = tag === '' ? 'taken off their shelf' : 'moved to \u201c' + tag + '\u201d';
    if (!changed) { D.toast('Nothing to move'); return; }
    D.toast(plural(changed, 'paper') + ' ' + what, 'Undo', guard(function () {
      Object.keys(before).forEach(function (id) { var r = S.get(Number(id)); if (r) { r.tags = before[id]; S.update(Number(id), r); } });
      refreshLibrary(false);
      if (roots.folders && roots.folders.render) roots.folders.render();
    }));
  }

  function startPick(view, id, from) {
    if (pick) endPick();
    var label = h('span.pick-count');
    pick = { view: view, ids: {}, from: {}, n: 0, label: label };
    var all = view.allIds ? D.iconButton('check-all', 'Choose all papers shown', guard(function () {
      view.allIds().forEach(function (x) { setPicked(x, true); });
      showCount();
    }), 'pick-all') : null;
    pick.bar = h('div.pick-bar', { role: 'toolbar', 'aria-label': 'Chosen papers' },
      D.iconButton('close', 'Stop choosing', guard(endPick)),
      label, all,
      // two chosen, a preprint and a paper that is not: joined as one
      pick.join = h('button.btn.btn-quiet.pick-join', { type: 'button', hidden: true, 'aria-label': 'Join', title: 'Join', onclick: guard(joinPicked) }, icon('merge', 20), h('span', 'Join')),
      // keywords, Concepts and stars of all of them (your own library only)
      pick.edit = view.bulkEdit ? h('button.btn.btn-quiet.pick-edit', { type: 'button', 'aria-label': simple() ? 'Stars of the chosen papers' : 'Keywords, Concepts and stars of the chosen papers', onclick: guard(function () {
        openBulkEdit(Object.keys(pick.ids).map(Number), endPick);
      }) }, icon(simple() ? 'star' : 'tag', 20), h('span', 'Edit')) : null,
      // a question to the AI about them, answered from their full texts
      pick.ask = view.askAbout && mayAsk() ? D.iconButton('help', 'Ask the AI about the chosen papers', guard(function () { view.askAbout(Object.keys(pick.ids)); }), 'pick-ask') : null,
      pick.del = view.noDelete ? null : h('button.btn.btn-quiet.pick-delete', { type: 'button', 'aria-label': 'Delete the chosen papers', title: 'Delete', onclick: guard(deletePicked) }, icon('trash', 20), h('span', 'Delete')));
    view.el.appendChild(pick.bar);
    view.el.classList.add('is-picking');
    if (view.canMove && S.getMeta('drag_hint', '') !== '1') { S.setMeta('drag_hint', '1'); D.toast('Drag a chosen paper onto a label, or tap Edit to change its keywords.'); }
    // (id null: started from the button on the split line, none chosen yet)
    if (id !== null) { pick.from[id] = from; setPicked(id, true); }
    showCount();
  }

  function setPicked(id, on) {
    if (!pick || !!pick.ids[id] === on) return;
    if (on) { pick.ids[id] = true; pick.n++; } else { delete pick.ids[id]; pick.n--; }
    var nodes = pick.view.el.querySelectorAll('[' + (pick.view.pickAttr || 'data-ref') + '="' + String(id).replace(/["\\]/g, '\\$&') + '"]');   // a paper can stand on several shelves
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('is-picked', on);
  }

  function togglePick(id, from) {
    if (!pick.ids[id]) pick.from[id] = from;
    setPicked(id, !pick.ids[id]);
    if (!pick.n) { endPick(); return; }
    showCount();
  }

  function showCount() {
    pick.label.textContent = pick.n ? pick.n + ' selected' : 'Tap papers';
    [pick.edit, pick.ask, pick.del].forEach(function (b) { if (b) b.disabled = !pick.n; });
    if (pick.join) pick.join.hidden = !joinPair();
  }
  /** The two chosen papers when one is a preprint and the other is not (the preprint second), else null. */
  function joinPair() {
    if (!pick || pick.n !== 2 || demo || pick.view.noDelete) return null;
    var refs = Object.keys(pick.ids).map(function (id) { return S.get(Number(id)); });
    if (!refs[0] || !refs[1]) return null;
    var a = S.isPreprint(refs[0]), b = S.isPreprint(refs[1]);
    if (a === b) return null;
    return a ? [refs[1], refs[0]] : refs;
  }
  function joinPicked() {
    var pair = joinPair();
    if (!pair) return;
    D.dialog({ title: 'Join these two?', confirm: 'Join', cancel: 'Cancel',
      body: 'The preprint joins the journal version: one paper, with the keywords, notes and PDF of both.',
      onConfirm: guard(function () {
        var kept = S.joinTwo(pair[0].id, pair[1].id);
        if (kept !== null) carryShared(pair[1], S.get(kept));
        endPick();
        refreshLibrary(false);
        if (roots.folders && roots.folders.render) roots.folders.render();
        D.toast(kept !== null ? 'Joined as one paper' : 'These two could not be joined');
      }) });
  }

  function endPick() {
    if (!pick) return;
    var p = pick;
    pick = null;
    if (p.bar.parentNode) p.bar.parentNode.removeChild(p.bar);
    p.view.el.classList.remove('is-picking');
    var nodes = p.view.el.querySelectorAll('.is-picked');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove('is-picked');
  }

  /** Share (publicly, to your followers) and Send privately (to one person, in your messages), each with a short note if you like. */
  // where people get Tesseract: the Android app (the newest release) and the web version
  var GET_ANDROID = 'https://github.com/sourena-s/Tesseract/releases/latest';
  var GET_WEB = 'https://sourena-s.github.io/Tesseract/app/';
  /** A paper as a message for any app (WhatsApp, email...): who shares it, the paper and its link, and how to join. */
  /**
   * The text sent with a paper to another app: who shared it (your first name), the paper's full reference and link,
   * what Tesseract is, and where to get it.
   */
  function shareMessage(r) {
    var name = TESS.people && TESS.people.myName ? TESS.people.myName() : '';
    var first = String(name || '').trim().split(/\s+/)[0] || '';
    var url = M.bestUrl(r), cite = M.formatCitation ? M.formatCitation(r) : (r.title || 'Untitled');
    return [(first || 'Someone') + ' shared this publication with you from their personal Tesseract library:', '',
      url || null, url ? '' : null,
      cite, '',
      '---', '',
      'Tesseract is an open-source scientific literature organiser designed to help you collect, organise, and keep track of research publications.', '',
      'Configure it to automatically scan the literature regularly and find publications highly relevant to your research. You can also share publications with your team more easily.', '',
      '- Android app: ' + GET_ANDROID, '',
      '- Web app (for iPhone and desktop): ' + GET_WEB].filter(function (x) { return x !== null; }).join('\n');
  }
  // ---------------------------------------------------------------- shared publicly: kept a week
  // A paper you share publicly stays in your Personal library for a week after (your followers may ask about it): it
  // cannot be removed until then. Kept on this phone as { paper key: when shared }.
  var SHARE_HOLD_MS = 7 * 86400000;
  function shareKey(r) { return r && r.doi ? 'doi:' + String(r.doi).toLowerCase() : r && r.pmid ? 'pmid:' + r.pmid : ''; }
  function publicShares() { try { var o = JSON.parse(S.getMeta('public_shares', '{}')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function noteShared(r) {
    var k = shareKey(r);
    if (!k) return;
    var o = publicShares(), now = Date.now();
    Object.keys(o).forEach(function (x) { if (now - o[x] > SHARE_HOLD_MS) delete o[x]; });   // past their week: forgotten
    o[k] = now;
    S.setMeta('public_shares', JSON.stringify(o));
  }
  // ---- a paper removed from your Personal library goes to low priority in the Public library (when it comes there)
  // Kept on this phone as { doi:..., pmid:..., t:title: when }.
  function refKeys(r) {
    var out = [];
    if (r && r.doi) out.push('doi:' + String(U.cleanDoi(r.doi) || r.doi).toLowerCase());
    if (r && r.pmid) out.push('pmid:' + r.pmid);
    if (r && r.title && String(r.title).length >= 12) out.push('t:' + U.titleKey(r.title));
    return out;
  }
  var removedMemo = null;
  function removedLow() {
    var raw = S.getMeta('public_low_refs', '{}');
    if (removedMemo && removedMemo.raw === raw) return removedMemo.o;
    var o;
    try { o = JSON.parse(raw); if (!o || typeof o !== 'object') o = {}; } catch (e) { o = {}; }
    removedMemo = { raw: raw, o: o };
    return o;
  }
  /** Papers about to leave the Personal library: marked low priority for the Public library. */
  function lowerInPublic(refs) {
    var o = JSON.parse(JSON.stringify(removedLow())), now = Date.now();
    refs.forEach(function (r) { refKeys(r).forEach(function (k) { o[k] = now; }); track('remove', r); });
    var keys = Object.keys(o);
    if (keys.length > 6000) keys.sort(function (a, b) { return o[a] - o[b]; }).slice(0, keys.length - 6000).forEach(function (k) { delete o[k]; });
    S.setMeta('public_low_refs', JSON.stringify(o));
  }
  function wasRemoved(r) { var o = removedLow(); return refKeys(r).some(function (k) { return !!o[k]; }); }
  function forgetRemoved(r) {
    var o = JSON.parse(JSON.stringify(removedLow())), ch = false;
    refKeys(r).forEach(function (k) { if (o[k]) { delete o[k]; ch = true; } });
    if (ch) S.setMeta('public_low_refs', JSON.stringify(o));
  }
  /** Until when a paper is held (shared publicly in the last week): a Date, or null when it can be removed. */
  function heldUntil(r) {
    var at = publicShares()[shareKey(r)];
    return at && Date.now() - at < SHARE_HOLD_MS ? new Date(at + SHARE_HOLD_MS) : null;
  }
  /** A preprint merged into its published version: shared publicly, the paper it is now counts as shared too. */
  function carryShared(was, now) {
    var o = publicShares(), a = was && shareKey(was), b = now && shareKey(now);
    if (!a || !b || a === b || !o[a] || o[b] >= o[a]) return;
    o = JSON.parse(JSON.stringify(o));
    o[b] = o[a];
    S.setMeta('public_shares', JSON.stringify(o));
  }
  function heldText(until) { return 'You shared it publicly: it stays in your library until ' + until.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + '.'; }
  /** Share publicly, and remember it (the paper is then kept a week). */
  function sharePublicly(refs, note) { TESS.people.askShare(refs, note, function (r) { noteShared(r); }); }

  /** Sharing and sending go through the (optional) network: when not a member yet, say so and offer the way there. */
  function needNetwork(publicly) {
    if (demo) { D.toast('Sending and sharing are off during the tour'); return true; }
    if (TESS.people && TESS.people.canShare()) return false;
    D.dialog({ title: publicly ? 'Share needs the network' : 'Sending needs the network',
      body: 'Sharing and sending papers go through the Tesseract network, which is optional. Join it in My network with your email address; then these work.',
      confirm: 'Open My network', cancel: 'Not now', onConfirm: guard(function () { endPick(); showRoot('network'); }) });
    return true;
  }

  function deletePicked() {
    if (!pick || !pick.n) return;
    var ids = Object.keys(pick.ids).map(Number);
    // papers shared publicly in the last week stay
    var held = ids.filter(function (id) { return heldUntil(S.get(id)); });
    if (held.length) {
      ids = ids.filter(function (id) { return held.indexOf(id) < 0; });
      D.toast(held.length === 1 && !ids.length ? heldText(heldUntil(S.get(held[0]))) : plural(held.length, 'paper') + ' you shared publicly this week ' + (held.length === 1 ? 'stays' : 'stay') + ' in your library.');
      if (!ids.length) return;
    }
    var pdfs = ids.filter(function (id) { var r = S.get(id); return r && r.pdf; }).length;
    var what = ids.length === 1 ? 'this reference' : 'these ' + ids.length + ' references';
    D.dialog({
      title: 'Delete ' + plural(ids.length, 'reference') + '?', danger: true, confirm: 'Delete',
      body: 'Tesseract removes ' + what + (pdfs ? ' and ' + (pdfs === 1 ? 'its PDF' : plural(pdfs, 'PDF')) : '') + ' from this phone. This cannot be undone.',
      onConfirm: guard(function () {
        lowerInPublic(ids.map(function (id) { return S.get(id); }).filter(Boolean));
        ids.forEach(function (id) {
          var file = S.remove(id);
          if (file) bridge.deleteFile(file);
        });
        endPick();
        refreshLibrary(false);
        if (roots.folders && roots.folders.render) roots.folders.render();
        syncTabs();
        D.toast(plural(ids.length, 'reference') + ' deleted');
      })
    });
  }


  /**
   * The screen moves only as far as needed for el to be seen above the phone's keyboard, and not at all when it is:
   * at once, and again when the keyboard has come up (the page shrinks for it). ok(): still wanted?
   */
  function nudgeInSight(el, ok) {
    function show() {
      if (!inPage(el) || !ok()) return;
      var sc = scrollerOf(el), page = sc === doc.scrollingElement, box = page ? null : sc.getBoundingClientRect(), vv = root.visualViewport;
      var end = vv ? vv.offsetTop + vv.height : root.innerHeight;
      var top = page ? 0 : Math.max(0, box.top), bottom = page ? end : Math.min(end, box.bottom), b = el.getBoundingClientRect(), by = 0;
      if (b.height + 20 > bottom - top) by = b.top - 8 - top;        // taller than the room: its top
      else if (b.bottom + 12 > bottom) by = b.bottom + 12 - bottom;
      else if (b.top - 8 < top) by = b.top - 8 - top;
      if (Math.abs(by) < 1) return;
      try { sc.scrollBy({ top: by, behavior: 'smooth' }); } catch (e) { sc.scrollTop += by; }
    }
    root.setTimeout(show, 60);
    root.setTimeout(show, 380);   // after the keyboard has come up
    if (root.visualViewport) {
      var once = function () { root.visualViewport.removeEventListener('resize', once); root.setTimeout(show, 60); };
      root.visualViewport.addEventListener('resize', once);
      root.setTimeout(function () { root.visualViewport.removeEventListener('resize', once); }, 1500);
    }
  }
  /**
   * A box being typed in, or a list just opened, stays in sight above the keyboard. Only while it is there to see: a box
   * put away since, or one the person has left for another, no longer moves the screen.
   */
  function keepAboveKeyboard(el) {
    endHold(scrollerOf(el));   // the screen follows this box now, not the place it was kept at
    nudgeInSight(el, function () { return !isTextBox(el) || doc.activeElement === el; });
  }
  function inPage(el) { return !!el && (el.isConnected === undefined ? doc.documentElement.contains(el) : el.isConnected); }
  /** The box that scrolls up and down around an element (the view's body); the page itself when there is none. */
  function scrollerOf(el) {
    for (var x = el && el.parentNode; x && x.nodeType === 1 && x !== doc.body && x !== doc.documentElement; x = x.parentNode) {
      var o = root.getComputedStyle(x).overflowY;
      if (o === 'auto' || o === 'scroll') return x;
    }
    return doc.scrollingElement || doc.documentElement;
  }
  /** The text box being typed in, if any. */
  function typingIn() {
    var a = doc.activeElement;
    return a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|file|color|hidden)$/.test(a.type))) ? a : null;
  }
  /**
   * The screen stays where it is while fn changes the page under it (a list closed, chips drawn again, a box put
   * away), and while the keyboard goes away afterwards: the same place, not wherever the shorter page or the taller
   * window would leave it. When the page has become too short for that place (a list closed near the end, the
   * keyboard gone at the bottom), a blank stretch is kept at the end of the form for as long as the person stays that
   * far down: it shrinks as they scroll back up. Their own scrolling ends the hold, and so does a text box that takes
   * the focus in fn (the screen then follows that box). A hold inside a hold changes nothing: the outer one keeps.
   * opts.anchor: an element that stays at the same height on the screen if it is still there afterwards (the chip
   *   tapped, when something above it opened or closed);
   * opts.top: an element that must not end above the top of the scrolling box (the chip a closed list hung under);
   * opts.want: the place to keep (where the screen was before, say, a box was typed in), not where it is now.
   */
  function holdPlace(el, fn, opts) {
    if (!inPage(el)) return fn();
    var sc = scrollerOf(el), was = sc.tessHold;
    if (was && was.busy) return fn();
    var typed = typingIn(), padHost = (el.closest && el.closest('.org-form')) || null;
    // a hold still at work (the keyboard leaving, say) gives its place; one that has done its work, or that the screen
    // has since left, does not
    var live = was && (Date.now() <= was.until || Math.abs(sc.scrollTop - was.want) <= 1);
    var hold = { want: opts && typeof opts.want === 'number' ? opts.want : live ? was.want : sc.scrollTop, busy: true, until: Date.now() + 1300, offs: [] };
    // where an element is in the page (not on the screen): the same however far the page is scrolled
    function placeOf(x) { return x.getBoundingClientRect().top - (sc === doc.scrollingElement ? 0 : sc.getBoundingClientRect().top) + sc.scrollTop; }
    var anchor = opts && opts.anchor && inPage(opts.anchor) ? opts.anchor : null, at = anchor ? placeOf(anchor) : 0;
    endHold(sc);
    sc.tessHold = hold;
    try { fn(); } finally { hold.busy = false; }
    if (sc.tessHold !== hold) return;                       // ended inside fn (a box took over)
    var now = typingIn();
    if (now && now !== typed) { endHold(sc); return; }
    if (anchor && inPage(anchor)) hold.want = Math.max(0, hold.want + placeOf(anchor) - at);
    var top = opts && opts.top && inPage(opts.top) ? opts.top : null;
    if (top && placeOf(top) - 8 < hold.want) hold.want = Math.max(0, placeOf(top) - 8);
    function keep() {
      if (sc.tessHold !== hold) return;
      if (!inPage(padHost || sc) || Date.now() > hold.until) { endHold(sc); return; }
      var max = sc.scrollHeight - sc.clientHeight;
      if (hold.want > max + 0.5 && padHost) {
        var pad = padHost.querySelector(':scope > .hold-pad') || padHost.appendChild(h('div.hold-pad', { 'aria-hidden': 'true' }));
        pad.style.height = Math.ceil((pad.offsetHeight || 0) + hold.want - max) + 'px';
        watchPad(sc, pad);
      }
      if (Math.abs(sc.scrollTop - hold.want) > 0.5) sc.scrollTop = hold.want;
    }
    keep();
    if (root.requestAnimationFrame) root.requestAnimationFrame(keep);
    [120, 350, 700, 1100].forEach(function (ms) { root.setTimeout(keep, ms); });
    function resized() { hold.sized = Date.now(); hold.until = Math.max(hold.until, Date.now() + 400); keep(); root.setTimeout(keep, 80); }
    function letGo() { endHold(sc); }
    if (root.visualViewport) { root.visualViewport.addEventListener('resize', resized); hold.offs.push(function () { root.visualViewport.removeEventListener('resize', resized); }); }
    root.addEventListener('resize', resized); hold.offs.push(function () { root.removeEventListener('resize', resized); });
    // moved by anything but this (a flick still rolling, the scroll bar, a key): the person's, so it is let go. (Not when
    // the page became too short for the place, or the window has just changed its size: the keyboard)
    function moved() {
      if (sc.tessHold !== hold || Date.now() - (hold.sized || 0) < 350) return;
      if (Math.abs(sc.scrollTop - hold.want) > 2 && sc.scrollHeight - sc.clientHeight >= hold.want) letGo();
    }
    sc.addEventListener('scroll', moved, { passive: true }); hold.offs.push(function () { sc.removeEventListener('scroll', moved); });
    ['wheel', 'touchmove'].forEach(function (ev) { sc.addEventListener(ev, letGo, { passive: true }); hold.offs.push(function () { sc.removeEventListener(ev, letGo); }); });
    root.setTimeout(function () { if (sc.tessHold === hold) endHold(sc); }, 2400);
  }
  /**
   * Every text box: kept in sight above the keyboard while it is typed in, and when the keyboard goes (no text box has
   * the focus any more) the screen goes back to where it was before the typing began, unless the person scrolled
   * meanwhile (then it stays where they left it) or the box was in a window that has closed.
   */
  var editAt = null;   // { sc, top, moved }
  /** A text box hidden by the keyboard (or under the edge of its scrolling box): brought into sight; one in sight stays put. */
  function keepInSight(el) { nudgeInSight(el, function () { return doc.activeElement === el; }); }
  function isTextBox(a) { return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|file|color|hidden)$/.test(a.type))); }
  doc.addEventListener('focusin', function (e) {
    var el = e.target;
    if (!isTextBox(el)) return;
    var sc = scrollerOf(el);
    if (!editAt || editAt.sc !== sc) editAt = { sc: sc, top: sc.scrollTop, moved: false };
    editAt.since = Date.now();
    editAt.el = el;
    // (the screen being held in place just now, a list opening with its box, say: the hold keeps it)
    if (!sc.tessHold) keepInSight(el);
  }, true);
  // the screen moved by the person (or by the page, once the keyboard has settled): it stays where it is then
  ['touchmove', 'wheel'].forEach(function (ev) { doc.addEventListener(ev, function () { if (editAt) editAt.moved = true; }, { passive: true, capture: true }); });
  doc.addEventListener('scroll', function (e) {
    if (!editAt || Date.now() - editAt.since < 1200) return;
    var t = e.target === doc ? doc.scrollingElement : e.target;
    if (t === editAt.sc) editAt.moved = true;
  }, true);
  if (root.visualViewport) root.visualViewport.addEventListener('resize', function () { if (editAt && !editAt.moved) editAt.since = Date.now(); });
  doc.addEventListener('focusout', function () {
    root.setTimeout(function () {
      if (typingIn()) return;
      var s = editAt;
      editAt = null;
      // (a box put away with its list or window: the code that closed it keeps the screen's place)
      if (!s || s.moved || !inPage(s.sc) || !inPage(s.el) || s.sc.tessHold) return;
      if (Math.abs(s.sc.scrollTop - s.top) < 4) return;
      var inside = s.sc.firstElementChild;
      if (inside) holdPlace(inside, function () {}, { want: s.top });
    }, 140);
  }, true);

  function endHold(sc) {
    var hold = sc && sc.tessHold;
    if (!hold) return;
    sc.tessHold = null;
    hold.offs.forEach(function (off) { off(); });
  }
  /** The blank stretch at the end goes as the person scrolls back up: never more of it than where they are needs. */
  function watchPad(sc, pad) {
    if (pad.watched) return;
    pad.watched = true;
    function trim() {
      if (!inPage(pad)) { sc.removeEventListener('scroll', trim); return; }
      if (sc.tessHold) return;                               // still being kept in place
      var hgt = pad.offsetHeight, need = Math.ceil(sc.scrollTop - (sc.scrollHeight - sc.clientHeight - hgt));
      if (need >= hgt) return;
      if (need <= 0) { sc.removeEventListener('scroll', trim); pad.parentNode.removeChild(pad); }
      else pad.style.height = need + 'px';
    }
    sc.addEventListener('scroll', trim, { passive: true });
  }
  // =====================================================================
  // Search (online): papers, people on the network, authors and journals; and, on its subtabs, the Search logic
  // =====================================================================

  var lib = { q: '' };

  function buildLibrary() {
    var searchTimer = null;
    lib.input = h('input.search-input', {
      type: 'search', placeholder: 'Search online', 'aria-label': 'Search papers, people, authors and journals online',
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
      oninput: function () {
        // typing always shows what was found, whichever subtab was open
        if (lib.view && lib.view.showSub && lib.view.isReading) lib.view.showSub('search');
        root.clearTimeout(searchTimer);
        searchTimer = root.setTimeout(guard(function () {
          lib.q = lib.input.value;
          lib.clear.hidden = !lib.q;
          findSoon();
        }), 140);
      },
      onkeydown: function (e) { if (e.key === 'Enter') { lib.q = lib.input.value; lib.clear.hidden = !lib.q; guard(findSoon)(0); } }
    });
    lib.clear = D.iconButton('close', 'Clear search', guard(function () { setQuery(''); lib.input.focus(); }), 'search-clear');
    lib.clear.hidden = true;
    // everything here is online: people on the network, journals and published authors (with Read), then papers.
    // Your own papers are searched in the Personal library.
    lib.found = h('div.author-results.online-found');
    lib.papers = h('div.online-papers');
    lib.online = h('div.search-online', { hidden: true }, lib.found, lib.papers);
    // nothing typed: what can be searched for, the ways to narrow it, and the last searches
    lib.recent = h('div.search-recent');
    // what the search box takes, each with what it does (a line of code alone told nobody)
    function tip(code, what) { return h('li', h('span.search-tip-key', h('code', code)), h('span.search-tip-what', what)); }
    lib.hintText = h('p.search-hint-text');
    lib.hint = h('div.search-hint',
      h('h2.search-hint-title', 'Search online'),
      lib.hintText,
      h('ul.search-tips',
        tip('"exact phrase"', 'These words, together'),
        tip('-word', 'Papers without it'),
        tip('year:2020-2024', 'Published in those years'),
        tip('title:word', 'In the title'),
        tip('author:name', 'By that author')),
      h('p.search-tips-more', 'A DOI, a PubMed ID or a link to a paper finds that paper.'),
      lib.recent);
    lib.body = h('div.view-body', lib.online, lib.hint);
    // the reading logic: the authors and the journals you read, each with its keywords, on subtabs of their own
    var readHost = h('div', { role: 'list' });
    var readLead = h('p.note-line.reading-lead');
    var orgHost = h('div.org-inline', { hidden: true });
    var readView = h('div.reading-view', readLead, readHost);
    // the other version's logic: shown, frozen (it still brings papers), with this note above it
    var frozenNote = h('p.note-line.frozen-note', { hidden: true });
    var readBody = h('div.view-body.reading-body', { hidden: true }, frozenNote, readView, orgHost);
    var sub = 'search';
    var seg = h('div.segment.search-tabs', { role: 'tablist' });
    function drawSeg() {
      D.clear(seg);
      lib.hintText.textContent = simple() ? 'Papers, authors, journals and people on the network. Tap a paper to add it to your Personal library; tap Read beside an author or a journal for their new papers.'
        : 'Papers, authors, journals and people on the network. Your own papers are in the Personal library.';
      // the search box above is for searching; the subtabs are the Search logic: the keywords and Concepts it is written
      // with, the authors and the journals you read (tapped again: back to the search). Two searches, both bringing
      // papers: Advanced's (Keywords, Tree, Authors, Journals) and Simple's (its subtab; a switch turns it off). In the
      // Simple version Advanced's subtabs are frozen; in Advanced, Simple's subtab comes last and can be changed
      // (the reading network, the graph of the authors you read, is My network's last subtab: Graph)
      var adv = [['concepts', 'Keywords'], ['tree', 'Tree'], ['authors', 'Authors'], ['journals', 'Journals']];
      (simple() ? [['simple', 'Simple']].concat(adv.map(function (t) { return [t[0], t[1], true]; })) : adv.concat([['simple', 'Simple']])).forEach(function (t) {
        seg.appendChild(h('button', { type: 'button', role: 'tab', 'data-sub': t[0], 'class': (sub === t[0] ? 'is-on' : '') + (t[2] ? ' is-frozen' : ''), 'aria-selected': sub === t[0] ? 'true' : 'false',
          onclick: guard(function () { showSub(sub === t[0] ? 'search' : t[0]); }) }, t[1]));
      });
    }
    var bar = h('div.bar.ribbon', h('div.search.ribbon-search', icon('search', 20), lib.input, lib.clear), helpButton(),
      D.iconButton('menu', 'Menu', guard(function () {
        openMainMenu();
      }), 'ribbon-menu'));
    // the + that adds papers: away while results are shown (it would lie over them)
    // each subtab's scroll, kept while the app runs (the tab opens again on the subtab it was left on, where it was)
    var subScroll = {}, entered = false;
    function paneOf(x) { return x === 'search' ? lib.body : readBody; }
    function keepScroll() { if (sub) subScroll[sub] = paneOf(sub).scrollTop; }
    function backToScroll() {
      var y = subScroll[sub] || 0, pane = paneOf(sub);
      pane.scrollTop = y;
      root.requestAnimationFrame(function () { pane.scrollTop = y; });   // (once drawn)
    }
    function showSub(name) {
      if (name === 'reading') name = 'authors';
      if (name !== sub) keepScroll();
      if (name !== 'concepts') Array.prototype.forEach.call(doc.querySelectorAll('.org-sel-tools'), function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
      sub = name;
      drawSeg();
      var reading = sub !== 'search';
      lib.body.hidden = reading;
      readBody.hidden = !reading;
      lib.view.isReading = reading;
      if (reading) lib.view.refresh(); else drawRecent();
      backToScroll();
    }
    var el = h('section.view.view-library',
      h('header.lib-head', bar, seg),
      lib.body, readBody);
    drawSeg();
    lib.view = {
      el: el, body: lib.body,
      showSub: showSub,
      // back to this tab: the subtab it was left on, drawn afresh, where it was (a new start: its first subtab)
      onEnter: function () { var first = !entered; entered = true; showSub(first ? (simple() ? 'search' : 'concepts') : sub); },
      onHide: function () { keepScroll(); },
      // Simple or Advanced was switched: the subtabs come or go, and what was found is asked for again
      modeChanged: function () { showSub('search'); entered = false; subScroll = {}; lib.lastFind = ''; if (onlineQuery()) findSoon(0); },
      refresh: function () {
        D.clear(readHost);
        // the other version's logic: frozen (nothing in it can be tapped), with a note
        var frozen = simple() && sub !== 'simple';
        readBody.classList.toggle('is-frozen-pane', frozen);
        frozenNote.hidden = !frozen;
        frozenNote.textContent = 'Only available in advanced mode';
        if (sub === 'simple') {
          readView.hidden = false; orgHost.hidden = true; D.clear(orgHost);
          readLead.textContent = 'Authors whose new papers all come to your Public library, and journals whose new papers come when they mention one of the keywords below. Find more with the search above and tap Read.';
          TESS.people.simplePane(readHost);
          return;
        }
        // Keywords and Concepts: made, merged and renamed here (by hand or with AI), drawn afresh on each visit
        var concepts = sub === 'concepts';
        readView.hidden = concepts; orgHost.hidden = !concepts;
        if (concepts) { openOrganise(orgHost); return; }
        D.clear(orgHost);
        // Tree (an experiment): Concepts, their keywords and their aliases as a tree, each level added to in place
        if (sub === 'tree') { readView.hidden = true; orgHost.hidden = false; openKeywordTree(orgHost); return; }
        Array.prototype.forEach.call(doc.querySelectorAll('.org-sel-tools'), function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
        readLead.textContent = sub === 'journals'
          ? 'The journals whose new papers come to your Public library, and the keywords they must have. Find more with the search above.'
          : 'The authors whose new papers come to your Public library (nobody is told), and the keywords they must have. Find more with the search above.';
        TESS.people.readingPane(readHost, sub === 'journals' ? 'journal' : 'author', demo ? S : null);
      },
      onBack: function () {
        // the Tree: Back stops a move, puts a box away, ends edit mode first
        if (sub === 'tree' && treeBack && treeBack()) return true;
        if (sub !== 'search') { showSub('search'); return true; }
        if (lib.q) { setQuery(''); return true; }
        return false;
      }
    };
    return lib.view;
  }

  // ---- the last searches (on this device only, not in the backups): tapped, searched again
  var RECENT_MAX = 8;
  function recentSearches() {
    try { var l = JSON.parse(OWN.getMeta('recent_searches', '[]')); return Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string' && x; }) : []; } catch (e) { return []; }
  }
  function keepSearch(q) {
    q = String(q || '').replace(/\s+/g, ' ').trim();
    if (q.length < 3 || demo) return;
    var l = recentSearches().filter(function (x) { return U.fold(x) !== U.fold(q); });
    l.unshift(q);
    OWN.setMeta('recent_searches', JSON.stringify(l.slice(0, RECENT_MAX)));
  }
  function drawRecent() {
    if (!lib.recent) return;
    D.clear(lib.recent);
    var l = demo ? [] : recentSearches();
    if (!l.length) return;
    lib.recent.appendChild(h('div.search-recent-head', h('span', 'Recent searches'),
      h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(function () { OWN.setMeta('recent_searches', '[]'); drawRecent(); }) }, 'Clear')));
    lib.recent.appendChild(h('div.chip-wrap.flush', l.map(function (q) {
      return h('button.chip.search-recent-chip', { type: 'button', onclick: guard(function () { setQuery(q); }) }, q);
    })));
  }

  /** Search online as you type (after a pause): people, journals and authors with Read, then the papers found. */
  function findSoon(ms) {
    root.clearTimeout(lib.findTimer);
    var q = onlineQuery();
    lib.online.hidden = !q;
    lib.hint.hidden = !!q;
    if (!q) { lib.findSeq = (lib.findSeq || 0) + 1; D.clear(lib.found); D.clear(lib.papers); lib.lastFind = ''; drawRecent(); return; }
    if (q === lib.lastFind) return;
    lib.findTimer = root.setTimeout(guard(function () {
      if (onlineQuery() !== q) return;
      lib.lastFind = q;
      // a DOI or an ID names one paper, and a search with filters or many words is for papers: no people or journals
      // are looked for then (each lookup is a request to OpenAlex, and counts)
      var who = whoToFind(q);
      if (TESS.people && TESS.people.findOnline && (who.authors || who.journals)) TESS.people.findOnline(q, [], lib.found, who);
      else D.clear(lib.found);
      onlinePapers(q, lib.papers);
    }), ms === undefined ? 700 : ms);
  }

  /** Whether what is typed could be a person's name or a journal's: short, plain words (no filters, no numbers). */
  function whoToFind(q) {
    if (O.oneId(q) || /(^|\s)-\S|"|\b(?:year|title|author|keyword|tag):|\b(?:AND|OR|NOT)\b|[()]/.test(q)) return { authors: false, journals: false };
    var words = q.split(/\s+/).filter(Boolean);
    return { authors: words.length <= 4 && !/\d/.test(q), journals: words.length <= 8 };
  }

  function setQuery(q) {
    lib.q = q;
    lib.input.value = q;
    lib.clear.hidden = !q;
    findSoon(0);
  }

  /** The Search tab, searching online for q. */
  function searchOnline(q) {
    showRoot('library');
    if (lib.view.showSub) lib.view.showSub('search');
    setQuery(q);
  }

  /**
   * The lists of your own papers are drawn by the Personal library; the Search tab searches online only. Kept for the
   * many places that say "the library changed" (it once redrew a list here, read from the database at every call).
   */
  function refreshLibrary() { /* nothing to draw here */ }

  /** What is typed, when it is worth searching for: three characters of words, a filter with a word, or an identifier. */
  function onlineQuery() {
    var q = lib.q.replace(/\s+/g, ' ').trim();
    if (q.length < 3) return '';
    if (O.oneId(q)) return q;
    return O.parseOnline(q).empty ? '' : q;
  }

  // =====================================================================
  // Online search
  // =====================================================================

  /** Papers found online for q, into host: a Follow for the search, then each paper (tap to add), 25 at a time. */
  function onlinePapers(q, host) {
    var seq = lib.findSeq = (lib.findSeq || 0) + 1;
    D.clear(host);
    var list = h('div.online-list', { role: 'list' });
    var status = h('div.online-status');
    var count = h('span.section-count');
    var one = !!O.oneId(q);
    // following a search: its plain words (a DOI names one paper; filters are for searching now)
    var words = one ? '' : O.parseOnline(q).plain;
    var follow = words && !simple() ? followButton(function (kw) { return O.searchFollow(words, kw); }, tagSuggestions()) : null;
    var more = h('button.btn.btn-outline.btn-block.online-more', { type: 'button', hidden: true }, 'Show more');
    host.appendChild(h('div.online-papers-head', h('h2.section-title', 'Papers', count), follow));
    host.appendChild(status);
    host.appendChild(list);
    host.appendChild(more);
    var page = 1, shown = 0;
    function busy(text) { D.clear(status); status.appendChild(h('div.spinner.spinner-small', { 'aria-hidden': 'true' })); status.appendChild(h('span', text)); }
    function say(text, button) { D.clear(status); status.appendChild(h('p', text)); if (button) status.appendChild(button); }
    function row(r) {
      var node = rowNode({ id: 0, title: r.title, authors: r.authors, editors: r.editors, year: r.year, journal: r.journal, journalAbbr: r.journalAbbr,
        volume: r.volume, issue: r.issue, pages: r.pages, publisher: r.publisher, type: r.type, repos: r.repos, starred: false, pdf: '' }, guard(function () { chooseOnline(r); }));
      var flags = node.querySelector('.row-flags');
      if (r._inLibrary !== null) flags.appendChild(h('span.badge-have', 'Have'));
      else if (r._free) flags.appendChild(h('span.badge-free', 'Free'));
      return node;
    }
    function load() {
      O.search(q, guard(function (res) {
        if (seq !== lib.findSeq) return;
        more.disabled = false; more.textContent = 'Show more';
        if (res.failed >= 2) {
          // nothing answered: said once, here, with a way to try again
          if (page > 1) { page--; D.toast('The next papers could not be fetched. Try again.'); return; }
          say('The search services could not be reached. Check the internet connection.',
            h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(function () { busy('Searching papers\u2026'); load(); }) }, 'Try again'));
          return;
        }
        var why = res.failed && res.why ? ' ' + O.trouble(res.why) : '';
        var key = res.why === 'budget' && !O.hasKey() ? h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(function () { openOpenAlexKey(); }) }, 'Add a key') : null;
        if (!res.results.length && page === 1) {
          say(res.exact ? 'No paper was found for that identifier.' : 'No papers were found for \u201c' + q + '\u201d.' + why, key);
          return;
        }
        res.results.forEach(function (r) {
          if (list.firstChild) list.appendChild(h('div.list-divider'));
          list.appendChild(row(r));
        });
        shown += res.results.length;
        more.hidden = !res.more;
        if (page === 1) keepSearch(q);
        count.textContent = res.exact || res.failed ? '' : res.total.toLocaleString('en');
        if (res.exact) say('Found by its ' + (O.oneId(q).doi ? 'DOI' : 'ID') + ', from ' + res.source + '.');
        else if (res.failed) say(plural(shown, 'paper') + ' from ' + res.source + '.' + why, key);
        else if (res.total > shown) say('The ' + shown + ' that fit best.');
        else D.clear(status);   // (all of them: their number is beside Papers already)
      }), { page: page });
    }
    more.addEventListener('click', guard(function () { page++; more.disabled = true; more.textContent = 'Searching\u2026'; load(); }));
    busy('Searching papers\u2026');
    load();
  }

  function chooseOnline(r) {
    if (r._inLibrary !== null) { openDetail(r._inLibrary); return; }
    var url = M.bestUrl(r);
    function add(withPdf) {
      var res = S.importRefs([r]);
      r._inLibrary = res.ids[0];
      openDetail(res.ids[0]);
      D.toast('Added to your library');
      if (withPdf) getPdf(res.ids[0], r._pdf);
      else autoSuggest(res.ids[0]);
    }
    D.actionSheet(r.title, [
      { icon: 'file', label: 'Add and download the PDF', hint: 'Publisher\u2019s free copy first, then PubMed Central, then preprints', action: guard(function () { add(true); }) },
      { icon: 'plus', label: 'Add without PDF', action: guard(function () { add(false); }) },
      url ? { icon: 'open', label: 'Open the article page', action: guard(function () { bridge.openUrl(url); }) } : null,
      { icon: 'share', label: 'Share', hint: 'Privately, publicly or to another app', action: guard(function () {
        // a note or a public share keeps the paper in your library first
        var x = { ref: r };
        openShareSheet(null, x, { add: function () { var res = S.importRefs([r]); x.have = res && res.ids ? res.ids[0] : null; } });
      }) }
    ]);
  }

  /** Keywords for a follow: only papers mentioning any of them come through. suggestions are offered as chips. */
  /**
   * A keyword group: its words joined by "and" (all must appear); a Concept (@name) stays that Concept, as a dashed chip
   * with its count, standing for any one of its keywords. paren: in brackets (when it is joined to other groups by "or"
   * and has more than one word). concepts: whose Concepts, else yours.
   */
  function groupNode(g, paren, concepts, expand) {
    var words = String(g).split(',').map(function (w) { return w.trim(); }).filter(Boolean);
    var wrap = paren === undefined ? words.length > 1 : paren && words.length > 1;
    var box = h('span.kw-group', wrap ? h('span.kw-brace', '(') : null);
    function term(w) {
      if (w.charAt(0) === '@') {
        var tag = conceptTag(w.slice(1), 'span.kw-chip.kw-concept', concepts);
        if (expand && !tag.classList.contains('is-missing')) expandable(tag, w.slice(1));
        return tag;
      }
      return h('span.kw-chip', { style: '--c:' + labelColour(w) }, w);
    }
    words.forEach(function (w, i) {
      if (i) box.appendChild(h('span.kw-and', 'and'));
      // a part in parentheses: any one of its terms
      var ts = TESS.logic.orTerms(w);
      if (ts.length > 1 || ts[0] !== w) {
        box.appendChild(h('span.kw-brace', '('));
        ts.forEach(function (t, k) { if (k) box.appendChild(h('span.kw-or', 'or')); box.appendChild(term(t)); });
        box.appendChild(h('span.kw-brace', ')'));
      } else box.appendChild(term(w));
    });
    if (wrap) box.appendChild(h('span.kw-brace', ')'));
    return box;
  }
  /** Keyword groups joined by "or": brackets only around a group of several words, and only when there are several groups. */
  function groupsLine(groups, concepts, expand) {
    var box = h('span.kw-groups-inline');
    groups.forEach(function (g, i) { if (i) box.appendChild(h('span.kw-or', 'or')); box.appendChild(groupNode(g, groups.length > 1, concepts, expand)); });
    return box;
  }

  // ---- a Concept chip in a logic line, tapped: its keywords open in the rows below (the rest moves down), each to switch
  // in or out of the Concept, and a + chip that opens your other keywords with ticks, in place. Saved a moment after the
  // last change (each change of a Concept starts afresh the authors and journals that use it), and when it closes.
  var openConcept = null;   // { chip, panel, flush }
  function closeConceptPanel() {
    if (!openConcept) return;
    var o = openConcept; openConcept = null;
    o.flush();
    if (o.panel.parentNode) o.panel.parentNode.removeChild(o.panel);
    o.chip.classList.remove('is-expanded'); o.chip.setAttribute('aria-expanded', 'false');
  }
  function expandable(chip, name) {
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    chip.setAttribute('aria-expanded', 'false');
    function toggle(e) {
      e.stopPropagation(); e.preventDefault();   // the row it sits in does not open
      var same = openConcept && openConcept.chip === chip;
      closeConceptPanel();
      if (!same) conceptPanel(chip, name);
    }
    chip.addEventListener('click', guard(toggle));
    chip.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') guard(toggle)(e); });
  }
  function conceptPanel(chip, name) {
    var c = S.concepts().filter(function (x) { return TESS.logic.canonWords(x.name).join(' ') === TESS.logic.canonWords(name).join(' '); })[0];
    if (!c) return;
    var words = c.words.slice(), shown = c.words.slice(), timer = null, dirty = false;
    function has(w) { return words.some(function (x) { return U.fold(x) === U.fold(w); }); }
    function save() {
      timer = null;
      if (!dirty) return;
      dirty = false;
      var list = S.concepts().map(function (x) { return U.fold(x.name) === U.fold(c.name) ? { name: x.name, words: words.slice() } : x; });
      S.setConcepts(list);
      // every chip of this Concept shows its new count
      Array.prototype.forEach.call(doc.querySelectorAll('.is-concept'), function (el) {
        var n = el.querySelector('.concept-n');
        if (n && el.lastChild && U.fold(el.lastChild.textContent || '') === U.fold(c.name)) n.textContent = String(words.length);
      });
    }
    function changed() { dirty = true; if (timer) root.clearTimeout(timer); timer = root.setTimeout(guard(save), 1500); }
    function set(w, on) {
      if (on && !has(w)) words.push(w);
      if (!on) {
        if (words.length === 1 && has(w)) { D.toast('A Concept keeps at least one keyword'); return false; }
        words = words.filter(function (x) { return U.fold(x) !== U.fold(w); });
      }
      if (!shown.some(function (x) { return U.fold(x) === U.fold(w); })) shown.push(w);
      changed();
      return true;
    }
    var chips = h('div.label-cloud.org-cloud.concept-words');
    var drop = null;
    function draw() {
      D.clear(chips);
      shown.forEach(function (w) {
        var on = has(w);
        var k = h('button.label-chip', { type: 'button', 'class': on ? 'is-on' : 'is-out', 'aria-pressed': on ? 'true' : 'false', style: '--c:' + labelColour(w),
          title: on ? 'In ' + c.name + ': tap to take it out' : 'Not in ' + c.name + ': tap to put it back',
          onclick: guard(function () { if (set(w, !has(w))) draw(); }) }, w);
        chips.appendChild(k);
      });
      chips.appendChild(h('button.label-chip.label-add.concept-add-kw', { type: 'button', 'aria-expanded': drop ? 'true' : 'false', onclick: guard(toggleDrop) }, icon('plus', 14), 'Add keyword'));
    }
    // your other keywords, ticked or not, in place under the chips
    function toggleDrop() {
      if (drop) { drop.parentNode.removeChild(drop); drop = null; draw(); return; }
      var rows = h('div.concept-drop-list', { role: 'group', 'aria-label': 'Keywords to add to ' + c.name });
      S.tagCounts().forEach(function (t) {
        var w = t.tag;
        if (shown.some(function (x) { return U.fold(x) === U.fold(w); }) && has(w)) return;
        if (U.fold(w) === U.fold(c.name)) return;   // (its own name is the Concept itself, never one of its keywords)
        var box = h('input', { type: 'checkbox' });
        box.checked = has(w);
        box.addEventListener('change', guard(function () { if (!set(w, box.checked)) box.checked = has(w); draw(); }));
        rows.appendChild(h('label.concept-drop-row', box, h('span.ltag', { style: '--c:' + labelColour(w) }, w), h('span.concept-drop-n', String(t.count))));
      });
      if (!rows.children.length) rows.appendChild(h('p.note-line.flush', 'Every keyword you have is in this Concept.'));
      drop = h('div.concept-drop', rows);
      panel.appendChild(drop);
      draw();
      keepAboveKeyboard(drop);
    }
    var panel = h('div.concept-panel', { role: 'region', 'aria-label': c.name + ': its keywords' },
      h('p.concept-panel-head', 'Keywords in ', h('b', c.name), ': tap to take one out or put it back'), chips);
    draw();
    // under the line it sits in: the row's button (a logic row), else the group's row or line
    var anchor = chip.closest('button.person-row') || chip.closest('.kw-group-row') || chip.closest('.kw-line') || chip.parentNode;
    anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    chip.classList.add('is-expanded'); chip.setAttribute('aria-expanded', 'true');
    openConcept = { chip: chip, panel: panel, flush: function () { if (timer) { root.clearTimeout(timer); } save(); } };
  }

  /**
   * Keyword groups for a journal: each group is words separated by commas that must all appear in the title or
   * abstract; a paper comes through when it matches any one group. opts: { title, groups, confirm, note, onSave(groups, on),
   * toggle: { label, on } } (toggle: the switch of the groups for all journals).
   */
  /** Keyword groups to edit: the groups shown as {a \u2229 b} \u222a {c}, each removable, and a box with + to add one. */
  function groupEditor(initial, emptyText, onChange) {
    var groups = (initial || []).slice();
    var list = h('div.kw-groups');
    function draw() {
      D.clear(list);
      if (!groups.length) list.appendChild(h('p.note-line', emptyText || 'No keywords: every new paper comes through.'));
      groups.forEach(function (g, i) {
        if (i) list.appendChild(h('p.kw-or', 'or'));
        list.appendChild(h('div.kw-group-row', groupNode(g, groups.length > 1),
          D.iconButton('close', 'Remove ' + g, guard(function () { groups.splice(i, 1); draw(); }), 'kw-remove')));
      });
      if (onChange) onChange(groups.length);
      paintAll();
    }
    // (all): every keyword, or every Concept, as a group of its own, so any one of them lets a paper through (union,
    // not intersection); tapped again, those groups go
    var cs = S.concepts();
    // (a keyword spelled as a Concept is that Concept: it comes with the Concepts' All)
    var allKw = S.tagCounts().map(function (t) { return t.tag; }).filter(function (t) { return !cs.some(function (c) { return U.fold(c.name) === U.fold(t); }); });
    var allCs = cs.map(function (c) { return '@' + c.name; });
    function has(w) { return groups.some(function (g) { return U.fold(g) === U.fold(w); }); }
    function allOn(l) { return l.length > 0 && l.every(has); }
    function toggleAll(l) {
      if (allOn(l)) groups = groups.filter(function (g) { return !l.some(function (w) { return U.fold(w) === U.fold(g); }); });
      else l.forEach(function (w) { if (!has(w)) groups.push(w); });
      draw();
    }
    // a plain yellow word: All (adds each as a group of its own), then None (takes them away)
    var kwAllBtn = allKw.length ? h('button.kw-all', { type: 'button', onclick: function () { toggleAll(allKw); } }) : null;
    var csAllBtn = allCs.length ? h('button.kw-all', { type: 'button', onclick: function () { toggleAll(allCs); } }) : null;
    function paintAll() {
      [[kwAllBtn, allKw], [csAllBtn, allCs]].forEach(function (x) {
        if (!x[0]) return;
        var on = allOn(x[1]);
        x[0].classList.toggle('is-on', on);
        x[0].textContent = on ? 'None' : 'All';
        x[0].setAttribute('aria-label', on ? 'None of them' : 'All of them, any one');
      });
    }
    /** A line typed with commas (Tau, Glia), as before: added as it is; a Concept by its name becomes @name. */
    function add(text) {
      var g = String(text).split(',').map(function (w) { return w.replace(/\s+/g, ' ').trim(); }).filter(function (w) { return w.length > 1; }).map(function (w) {
        var bare = w.charAt(0) === '@' ? w.slice(1) : w;
        var c = cs.filter(function (x) { return U.fold(x.name) === U.fold(bare); })[0];
        return c ? '@' + c.name : w;
      }).join(', ');
      if (g && !groups.some(function (x) { return U.fold(x) === U.fold(g); })) { groups.push(g); draw(); }
    }

    // ---- the line being built: chips tapped are joined by "and"; between ( and ) by "or"
    var parts = [], open = false;
    var build = h('div.kw-build');
    function lineNow() {
      return parts.filter(function (p) { return p.length; }).map(function (p) { return p.length > 1 ? '(' + p.join(' | ') + ')' : p[0]; }).join(', ');
    }
    function drawBuild() {
      D.clear(build);
      var line = lineNow();
      var shown = line ? groupNode(line, false) : null;
      build.appendChild(h('div.kw-build-line', shown || h('span.kw-build-empty', open ? '' : 'Tap keywords and Concepts'),
        open ? h('span.kw-brace.is-open', parts.length && parts[parts.length - 1].length ? '\u2026)' : '(') : null));
      openBtn.disabled = open; closeBtn.disabled = !open;
      backBtn.disabled = !parts.length; addBtn.disabled = !line;
    }
    function term(t) {
      var last = parts[parts.length - 1];
      if (open && last) { if (!last.some(function (x) { return U.fold(x) === U.fold(t); })) last.push(t); }
      else if (!parts.some(function (p) { return p.length === 1 && U.fold(p[0]) === U.fold(t); })) parts.push([t]);
      drawBuild();
    }
    var openBtn = h('button.kw-paren', { type: 'button', 'aria-label': 'Open brackets: any one of the next' }, '(');
    var closeBtn = h('button.kw-paren', { type: 'button', 'aria-label': 'Close brackets' }, ')');
    var backBtn = D.iconButton('back', 'Take the last one back', null, 'kw-back');
    var addBtn = h('button.btn.btn-small.btn-primary.kw-build-add', { type: 'button' }, 'Add');
    openBtn.addEventListener('click', function () { if (open) return; open = true; parts.push([]); drawBuild(); });
    closeBtn.addEventListener('click', function () { if (!open) return; open = false; if (parts.length && !parts[parts.length - 1].length) parts.pop(); drawBuild(); });
    backBtn.addEventListener('click', function () {
      var last = parts[parts.length - 1];
      if (!last) return;
      if (last.length) last.pop();
      if (!last.length) { parts.pop(); if (open) open = false; }
      drawBuild();
    });
    function commit() {
      var line = lineNow();
      if (line && !groups.some(function (x) { return U.fold(x) === U.fold(line); })) { groups.push(line); draw(); }
      parts = []; open = false; drawBuild();
    }
    addBtn.addEventListener('click', guard(commit));

    // ---- the chips: as in the Keywords subtab (no editing here); tapped: into the line; held: a Concept's keywords
    // or a keyword's aliases open under it (tap one of them to put it in the line)
    var kwCloud = h('div.label-cloud.org-cloud.kw-pick-cloud'), csCloud = h('div.label-cloud.concept-cloud.kw-pick-concepts');
    var openRow = null;
    function holdTap(chip, onHold, onTap) {
      var timer = null, held = false;
      chip.addEventListener('pointerdown', function () { held = false; timer = root.setTimeout(function () { held = true; onHold(); }, 480); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { chip.addEventListener(ev, function () { if (timer) root.clearTimeout(timer); timer = null; }); });
      chip.addEventListener('contextmenu', function (e) { e.preventDefault(); if (held) return; if (timer) root.clearTimeout(timer); held = true; onHold(); });
      chip.addEventListener('click', function () { if (held) { held = false; return; } onTap(); });
      chip.addEventListener('mousedown', function (e) { e.preventDefault(); });
    }
    function toggleRow(chip, words, label) {
      var was = openRow && openRow.chip === chip;
      if (openRow) { openRow.row.parentNode && openRow.row.parentNode.removeChild(openRow.row); openRow = null; }
      if (was) return;
      var row = h('div.kw-pick-row', h('p.concept-panel-head', label),
        words.length ? h('div.kw-pick-words', words.map(function (w) { return h('button.kw-pick-word', { type: 'button', onclick: function () { term(w); } }, w); })) : h('p.note-line', 'None'));
      chip.parentNode.insertBefore(row, chip.nextSibling);
      openRow = { chip: chip, row: row };
    }
    var filterQ = '';
    function drawChips() {
      D.clear(kwCloud); D.clear(csCloud); openRow = null;
      var q = U.fold(filterQ.trim());
      cs.forEach(function (c) {
        if (q && U.fold(c.name).indexOf(q) < 0) return;
        var chip = h('button.label-chip.concept-chip', { type: 'button', style: '--c:' + labelColour(c.name), 'aria-label': c.name + ': tap to add, hold for its keywords' },
          h('span.concept-count', String((c.words || []).length)), h('span.concept-name', c.name));
        holdTap(chip, function () { toggleRow(chip, c.words || [], 'Keywords of ' + c.name); }, function () { term('@' + c.name); });
        csCloud.appendChild(chip);
      });
      allKw.forEach(function (t) {
        if (q && U.fold(t).indexOf(q) < 0) return;
        var chip = h('button.label-chip', { type: 'button', style: '--c:' + labelColour(t), 'aria-label': t + ': tap to add, hold for its aliases' }, t);
        holdTap(chip, function () { toggleRow(chip, S.aliasesOf ? S.aliasesOf(t) : [], 'Aliases of ' + t); }, function () { term(t); });
        kwCloud.appendChild(chip);
      });
    }
    // a small box: narrows the chips as you type; Enter puts what is typed in the line (with commas: a line of its own)
    var input = h('input.input.kw-find', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
      placeholder: 'Find or type a keyword', 'aria-label': 'Find or type a keyword' });
    input.addEventListener('input', function () { filterQ = input.value; drawChips(); });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var v = input.value.replace(/\s+/g, ' ').trim();
      if (!v) { commit(); return; }
      if (v.indexOf(',') >= 0) add(v);
      else {
        var c = cs.filter(function (x) { return U.fold(x.name) === U.fold(v.replace(/^@/, '')); })[0];
        term(c ? '@' + c.name : v);
      }
      input.value = ''; filterQ = ''; drawChips();
    });
    draw(); drawChips(); drawBuild();
    return {
      node: h('div.kw-editor', list,
        h('div.kw-build-box', build, h('div.kw-build-tools', openBtn, closeBtn, backBtn, addBtn)),
        input,
        allKw.length ? h('div.kw-pick-head', h('span.concept-offer-label', 'Keywords'), kwAllBtn) : null, kwCloud,
        cs.length ? h('div.kw-pick-head', h('span.concept-offer-label', 'Concepts'), csAllBtn) : null, cs.length ? csCloud : null),
      add: add,
      /** The groups, with the line being built and anything typed but not yet added. */
      value: function () {
        if (lineNow()) commit();
        if (input.value.trim()) { add(input.value); input.value = ''; }
        return groups.slice();
      }
    };
  }

  /**
   * Keyword groups for a journal or an author: each group is words separated by commas that must all appear in the
   * title or abstract; a paper comes through when it matches any one group. opts: { title, groups, confirm, note,
   * onSave(groups, on), toggle: { label, on } } (toggle: the switch of the groups for all journals).
   */
  function groupSheet(opts) {
    var on = opts.toggle ? !!opts.toggle.on : true;
    // with no keywords: a journal or author brings nothing (only the keywords for all of them, if any); global groups:
    // only what each journal or author has of its own
    var ed = groupEditor(opts.groups, opts.emptyText || 'No keywords yet: only the keywords for all of them apply.');
    var toggle = null;
    if (opts.toggle) {
      toggle = h('label.kw-toggle', h('input', { type: 'checkbox', checked: on ? 'checked' : null, onchange: function (e) { on = e.target.checked; } }), h('span', opts.toggle.label));
    }
    var entry = D.sheet({ title: opts.title }, h('div.sheet-pad',
      h('p.help-note.sheet-note.flush', opts.note || 'A paper comes through if it has every word of any one line. A Concept stands for any of its keywords.'),
      ed.node,
      toggle,
      h('div.sheet-buttons.is-compact',
        h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary.btn-small', { type: 'button', onclick: guard(function () { var g = ed.value(); entry.close(); opts.onSave(g, on); }) }, opts.confirm || 'Save'))));
    return entry;
  }

  /** Redraws the reading settings if they are open. */
  function refreshReading() {
    var t = top();
    if (t && t.isReading && t.refresh) t.refresh();
  }

  /** The keyword groups for all authors at once (Reading > All authors). */
  function editAuthorGroups() {
    var ag = S.authorGroups();
    groupSheet({ title: 'All authors', groups: ag.groups, confirm: 'Save', emptyText: 'None yet: each author brings only papers with their own keywords.',
      note: 'The global keywords for authors: they apply to every author you read with Include global keywords ticked, on top of each author\u2019s personal keywords (not to authors read in full). Commas join keywords that must all appear; a paper comes through when it matches any one group. A Concept\u2019s name stands for any one of its keywords.',
      onSave: function (groups) {
        S.setAuthorGroups(groups);
        if (roots.feed) { roots.feed.render(); }
        feedNow('after you changed the keywords for all authors');
        refreshReading();
        D.toast(groups.length ? 'All authors: ' + plural(groups.length, 'keyword group') : 'All authors: no shared keywords');
      } });
  }

  /** The keyword groups for all journals at once (Reading > All journals). */
  function editJournalGroups() {
    var jg = S.journalGroups();
    groupSheet({ title: 'All journals', groups: jg.groups, confirm: 'Save', emptyText: 'None yet: each journal brings only papers with its own keywords.',
      note: 'The global keywords for journals: they apply to every journal you read with Include global keywords ticked, on top of each journal\u2019s own. Commas join keywords that must all appear; a paper comes through when it matches any one group. A Concept\u2019s name stands for any one of its keywords.',
      onSave: function (groups) {
        S.setJournalGroups(groups);
        if (roots.feed) { roots.feed.render(); }
        feedNow('after you changed the keywords for all journals');
        refreshReading();
        D.toast(groups.length ? 'All journals: ' + plural(groups.length, 'keyword group') : 'All journals: no shared keywords');
      } });
  }

  function keywordSheet(title, current, suggestions, confirmLabel, onSave, note) {
    var entry;
    var input = h('input.input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'e.g. glia, single-cell, epilepsy', 'aria-label': 'Keywords' });
    input.value = (current || []).join(', ');
    var chips = h('div.chip-wrap.flush');
    (suggestions || []).slice(0, 12).forEach(function (t) {
      chips.appendChild(h('button.chip', { type: 'button', onclick: function () {
        var have = input.value.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
        if (have.map(U.fold).indexOf(U.fold(t)) < 0) have.push(t);
        input.value = have.join(', ');
      } }, '+ ' + t));
    });
    entry = D.sheet({ title: title }, h('div.sheet-pad',
      h('p.help-note.sheet-note.flush', note || 'Only papers whose title or abstract mentions at least one of these words will come through. Leave empty to get everything.'),
      input,
      suggestions && suggestions.length ? h('div', h('p.sheet-note.flush.chips-label', 'Your keywords:'), chips) : null,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          entry.close();
          onSave(input.value.split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(function (x) { return x; }));
        }) }, confirmLabel))));
    return entry;
  }

  /**
   * What to read of an author: their new papers at any position or only as first, last or corresponding author, then
   * either all of them (Read all papers, ticked at first) or those with keywords: their own groups and the global ones
   * (as soon as a group is added, Read all papers goes away). For authors on the network, also the papers they share.
   * opts: { title, papers: 'all'|'senior'|'off', allowOff, shares, keywords, suggest, reading, confirm, readAll, global,
   *         onSave({ papers, shares, keywords, readAll, global }), onStop }
   */
  /** The phone's (or browser's) permission for notifications, asked when one is first wanted. */
  function askNotifyNow() {
    if (demo) return;
    try {
      if (WEB && root.Notification && root.Notification.permission === 'default') root.Notification.requestPermission();
      else if (!WEB && bridge.askNotify) bridge.askNotify();
    } catch (e) { /* not offered */ }
  }
  /** What an author or journal with no keywords of its own brings, as things stand. */
  function noneHint(f) {
    if (f.kind === 'author' && S.readsAll(f.id)) return 'None: reading all papers';
    var global = f.kind === 'journal' ? S.journalGroups().groups : S.authorGroups().groups;
    if (S.followOptions(f.id).global && global.length) return 'None: only the keywords for all ' + f.kind + 's';
    return 'None: nothing comes until you add keywords' + (f.kind === 'author' ? ' or read all papers' : '');
  }
  function readSheet(opts) {
    var entry, st = { papers: opts.papers || 'all', shares: opts.shares };
    var choices = [['all', 'Any author position'], ['senior', 'First, last or corresponding author']];
    // a new read starts with the global keywords for all authors (when there are some), notification off and any author
    // position; with no keywords at all it reads every paper (otherwise nothing would come)
    var readAll = opts.readAll === undefined ? !(opts.keywords && opts.keywords.length) && !S.authorGroups().groups.length : !!opts.readAll;
    var useGlobal = opts.global === undefined ? true : !!opts.global;
    var notify = !!opts.notify;   // a notification for each new paper: off unless asked for
    var groupsNow = (opts.keywords || []).length;
    if (opts.allowOff) choices.push(['off', 'None of their papers']);
    var radios = h('div.choices.read-papers', { role: 'radiogroup', 'aria-label': 'Their papers' });
    var allBox = h('button.read-all.read-all-row', { type: 'button', role: 'checkbox', onclick: function () { readAll = !readAll; sync(); } },
      h('span.pick-box', h('span.check', icon('check', 14))), h('span', 'Read all papers'));
    var globalBox = h('button.read-all.read-all-row', { type: 'button', role: 'checkbox', onclick: function () { useGlobal = !useGlobal; sync(); } },
      h('span.pick-box', h('span.check', icon('check', 14))), h('span', 'Also the keywords for all authors' + (S.authorGroups().groups.length ? '' : ' (none yet)')));
    // said at once when nothing would come: no keywords of its own, none for all authors, and not every paper
    var warn = h('p.read-warn', { hidden: true }, 'Nothing will come: add keywords, or tick Read all papers.');
    // only papers with these keyword groups: {a \u2229 b} \u222a {c}, as for journals; a group added means no Read all papers
    var ed = groupEditor(opts.keywords, 'No personal keywords yet.', function (n) {
      if (n && !groupsNow) readAll = false;
      groupsNow = n;
      if (typeof sync === 'function' && radios.firstChild) sync();
    });
    var chips = h('div.chip-wrap.flush');
    (opts.suggest || []).slice(0, 10).forEach(function (t) {
      chips.appendChild(h('button.chip', { type: 'button', onclick: function () { ed.add(t); } }, '+ ' + t));
    });
    var kwInner = h('div', h('p.sheet-note.flush.read-label', 'Only papers with these personal keywords'), ed.node);
    var kwBox = h('div.read-kw', kwInner);
    var notifyBox = h('button.read-all.read-all-row.read-notify', { type: 'button', role: 'checkbox', onclick: function () { notify = !notify; sync(); } },
      h('span.pick-box', h('span.check', icon('check', 14))), h('span', 'Notify me of each new paper'));
    // the ticks first (all papers, the global keywords, notifications), then the author position and the keywords
    var boxes = h('div.read-boxes', allBox, globalBox, notifyBox);
    var sw = null;
    var save = h('button.btn.btn-primary.btn-small', { type: 'button' }, opts.confirm || 'Read');
    function sync() {
      var all = radios.querySelectorAll('.choice');
      for (var i = 0; i < all.length; i++) {
        var on = all[i].getAttribute('data-v') === st.papers;
        all[i].classList[on ? 'add' : 'remove']('is-on');
        all[i].setAttribute('aria-checked', on ? 'true' : 'false');
      }
      kwBox.hidden = st.papers === 'off';
      // Read all papers, ticked, hides the keywords (kept, not used); unticked, they decide
      allBox.hidden = st.papers === 'off';
      kwInner.hidden = readAll;
      warn.hidden = !(st.papers !== 'off' && !readAll && !groupsNow && !(useGlobal && S.authorGroups().groups.length));
      globalBox.hidden = readAll || st.papers === 'off';
      if (allBox.hidden && globalBox.hidden && notifyBox.hidden) boxes.hidden = true; else boxes.hidden = false;
      allBox.classList[readAll ? 'add' : 'remove']('is-on');
      allBox.setAttribute('aria-checked', readAll ? 'true' : 'false');
      globalBox.classList[useGlobal ? 'add' : 'remove']('is-on');
      globalBox.setAttribute('aria-checked', useGlobal ? 'true' : 'false');
      notifyBox.classList[notify ? 'add' : 'remove']('is-on');
      notifyBox.setAttribute('aria-checked', notify ? 'true' : 'false');
      notifyBox.hidden = st.papers === 'off';
      if (sw) { sw.classList[st.shares ? 'add' : 'remove']('is-on'); sw.setAttribute('aria-checked', st.shares ? 'true' : 'false'); }
      save.disabled = st.papers === 'off' && st.shares === false;
    }
    choices.forEach(function (c) {
      radios.appendChild(h('button.choice', { type: 'button', role: 'radio', 'data-v': c[0], onclick: function () { st.papers = c[0]; sync(); } },
        h('span.choice-dot'), h('span.choice-main', h('span.choice-title', c[1]))));
    });
    var sharesRow = null;
    if (opts.shares !== undefined) {
      sw = h('button.switch', { type: 'button', role: 'switch', 'aria-label': 'What they share', onclick: function () { st.shares = !st.shares; sync(); } }, h('span.switch-knob'));
      sharesRow = h('div.setting.flush', h('span.setting-text', h('span.setting-title', 'What they share'),
        h('span.setting-sub', 'Papers they share appear in your Public library.')), sw);
    }
    save.addEventListener('click', guard(function () {
      var kw = readAll ? [] : ed.value();
      entry.close();
      opts.onSave({ papers: st.papers, shares: st.shares, keywords: kw, readAll: readAll, global: useGlobal, notify: notify,
        nothing: st.papers !== 'off' && !readAll && !kw.length && !(useGlobal && S.authorGroups().groups.length) });
    }));
    entry = D.sheet({ title: opts.title }, h('div.sheet-pad',
      sharesRow,
      opts.private ? h('p.sheet-note.flush', 'Reading is private: they are not told.') : null,
      boxes, warn,
      h('p.sheet-note.flush.read-label', 'Their new papers'),
      radios, kwBox,
      h('div.sheet-buttons.is-compact',
        opts.reading && opts.onStop ? h('button.btn.btn-quiet.btn-small.read-stop', { type: 'button', onclick: guard(function () { entry.close(); opts.onStop(); }) }, 'Stop reading') : null,
        h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        save)));
    sync();
    return entry;
  }

  /** A Follow / Following toggle for an author or a search. make(keywords) returns the follow; suggest are chips for keywords. */
  function followButton(make, suggest, initial) {
    var f = make([]);
    var btn = h('button.btn.btn-quiet.follow-btn', { type: 'button' });
    function sync() {
      var on = S.findFollow(f.kind, f.label, f.oa) !== null;
      // a search: said in full, so "Follow" beside the papers is not taken for following somebody
      btn.textContent = f.kind === 'author' ? (on ? 'Reading' : 'Read') : f.kind === 'search' ? (on ? 'Following this search' : 'Follow this search') : (on ? 'Following' : 'Follow');
      btn.classList[on ? 'add' : 'remove']('is-on');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    btn.addEventListener('click', guard(function () {
      var id = S.findFollow(f.kind, f.label, f.oa);
      var who = f.kind === 'author' ? f.label : '\u201c' + f.label + '\u201d';
      if (f.kind === 'author' && simple()) { simpleRead(f, id, make, sync); return; }
      if (id !== null && S.isSimple(id)) { D.toast('In your Simple search: change it under Simple'); return; }
      if (f.kind === 'author') {
        var cur = id === null ? null : S.follows().filter(function (x) { return x.id === id; })[0];
        readSheet({ title: (cur ? 'Reading ' : 'Read ') + who, papers: cur && cur.senior ? 'senior' : 'all', private: true,
          keywords: cur ? cur.keywords : (initial || []), suggest: suggest, reading: !!cur, confirm: cur ? 'Save' : 'Read',
          readAll: cur ? S.readsAll(cur.id) : undefined, global: cur ? S.followOptions(cur.id).global : true, notify: cur ? S.followOptions(cur.id).notify : false,
          onSave: function (choice) {
            var next = make(choice.keywords, choice.papers === 'senior');
            var fid = id;
            if (cur) S.setFollow(id, next.oa, choice.keywords); else fid = S.addFollow(next);
            if (!cur || S.readsAll(fid) !== choice.readAll) S.setReadsAll(fid, choice.readAll);
            if (S.followOptions(fid).global !== choice.global) S.setFollowOption(fid, 'global', choice.global);
            if (S.followOptions(fid).notify !== choice.notify) { S.setFollowOption(fid, 'notify', choice.notify); if (choice.notify) askNotifyNow(); }
            scheduleFeed(true);
            feedNow(cur ? 'after you changed what you read of ' + displayName(f.label) : 'from ' + displayName(f.label) + ', whom you started reading');
            D.toast(choice.nothing ? 'Reading ' + displayName(f.label) + ': nothing will come until you add keywords or tick Read all papers'
              : (choice.papers === 'senior' ? 'Their papers as first, last or corresponding author' : 'New papers by ' + displayName(f.label)) + ' will come to your Public library');
            sync(); syncTabs();
          },
          onStop: function () {
            S.removeFollow(id);
            if (!S.follows().length) scheduleFeed(false);
            D.toast('No longer reading ' + who);
            sync(); syncTabs();
          } });
        return;
      }
      if (id !== null) {
        D.actionSheet((f.kind === 'author' ? 'Reading ' : 'Following ') + who, [
          { icon: 'tag', label: 'Change keywords', action: guard(function () {
            var cur = S.follows().filter(function (x) { return x.id === id; })[0];
            keywordSheet('Keywords for ' + who, cur ? cur.keywords : [], suggest || [], 'Save', function (kw) {
              S.setFollowKeywords(id, kw);
              feedNow('after you changed an author\u2019s keywords');
              D.toast(kw.length ? 'Only papers mentioning ' + kw.join(' or ') : 'All new papers will come through');
            });
          }) },
          { icon: 'close', label: f.kind === 'author' ? 'Stop reading' : 'Stop following', danger: true, action: guard(function () {
            S.removeFollow(id);
            if (!S.follows().length) scheduleFeed(false);
            D.toast((f.kind === 'author' ? 'No longer reading ' : 'No longer following ') + who);
            sync(); syncTabs();
          }) }
        ]);
        return;
      }
      var verb = f.kind === 'author' ? 'Read' : 'Follow';
      keywordSheet(verb + ' ' + who, initial || [], suggest || [], verb, function (kw) {
        S.addFollow(make(kw));
        scheduleFeed(true);
        checkFeed(false);
        D.toast(f.kind === 'author' ? 'New papers by ' + f.label + ' will come to your Public library' : 'New papers will come to your Public library');
        sync(); syncTabs();
      });
    }));
    sync();
    btn.sync = sync;
    return btn;
  }

  /**
   * The Simple version's Read for an author: all their new papers, at once (no sheet); Reading tapped: no longer (with
   * Undo). One read in the Advanced version with keywords of its own is changed there.
   */
  function simpleRead(f, id, make, sync) {
    var name = displayName(f.label);
    var cur = id === null ? null : S.follows().filter(function (x) { return x.id === id; })[0];
    if (cur && !S.isSimple(cur.id)) { D.toast('In your Advanced search: only available in advanced mode'); return; }
    if (!cur && !S.simpleOn()) { D.toast('Simple search is off: switch it on under Simple'); return; }
    if (cur) {
      var senior = cur.senior;
      S.removeFollow(cur.id);
      if (!S.follows().length) scheduleFeed(false);
      D.toast('No longer reading ' + name, 'Undo', guard(function () { simpleAddAuthor(make, senior, name); sync(); syncTabs(); if (lib.view && lib.view.isReading) lib.view.refresh(); }));
    } else {
      simpleAddAuthor(make, false, name);
      D.toast('All new papers by ' + name + ' will come to your Public library');
    }
    sync(); syncTabs();
    if (lib.view && lib.view.isReading) lib.view.refresh();
  }
  function simpleAddAuthor(make, senior, name) {
    var fid = S.addSimpleFollow(make([], senior)).id;
    scheduleFeed(true);
    feedNow('from ' + name + ', whom you started reading');
    return fid;
  }

  /** The yellow Read button for a published author in Search: Reading once on; tags as for any author you read. */
  function readButton(author, kw) {
    var b = followButton(function (k, senior) { return O.authorFollow(author, k, senior); }, [], kw);
    b.classList.remove('btn-quiet', 'follow-btn');
    b.classList.add('btn-small', 'read-btn');
    return { node: b, sync: b.sync };
  }

  /**
   * A list of papers found online, each with a box to tick for adding.
   * load(cb) delivers { results, failed, note }; papers already in the library are marked and open on tap.
   */
  function openPickList(title, actions, waiting, load, describe, opts) {
    opts = opts || {};
    var status = h('div.online-status', h('div.spinner', { 'aria-hidden': 'true' }), h('span', waiting));
    var list = h('div', { role: 'list' });
    var add = h('button.btn.btn-primary.btn-block', { type: 'button', disabled: true }, 'Tick papers to add');
    var toggle = h('button.btn.btn-quiet', { type: 'button', hidden: true });
    var view = frame(title, [actions, toggle], [status, list], add);
    push(view);
    var rows = [];
    function haveIt(x) { return x.have !== null && x.have !== undefined; }
    function sync() {
      var n = rows.filter(function (x) { return x.on; }).length;
      rows.forEach(function (x) {
        x.node.classList[x.on ? 'add' : 'remove']('is-on');
        x.node.setAttribute('aria-checked', x.on ? 'true' : 'false');
      });
      add.textContent = n ? 'Add ' + plural(n, 'reference') : 'Tick papers to add';
      add.disabled = !n;
      var open = rows.filter(function (x) { return !haveIt(x); });
      toggle.hidden = !open.length;
      toggle.textContent = open.length && open.every(function (x) { return x.on; }) ? 'Select none' : 'Select all';
    }
    toggle.addEventListener('click', function () {
      var open = rows.filter(function (x) { return !haveIt(x); });
      var all = open.every(function (x) { return x.on; });
      open.forEach(function (x) { x.on = !all; });
      sync();
    });
    add.addEventListener('click', guard(function () {
      var picked = rows.filter(function (x) { return x.on; });
      if (!picked.length) return;
      var res = S.importRefs(picked.map(function (x) { return x.ref; }));
      picked.forEach(function (x, i) { if (opts.onAdd) opts.onAdd(x.ref, res.ids[i]); });
      refreshLibrary(false);
      if (roots.folders && roots.folders.render) roots.folders.render();
      picked.forEach(function (x, i) { x.have = res.ids[i]; x.on = false; x.node.classList.add('is-have'); x.state.textContent = 'In your library'; });
      res.added.forEach(function (rid) { N.checkOne(rid, function () {}); });
      sync();
      D.toast(res.added.length ? 'Added ' + plural(res.added.length, 'reference') : 'Already in your library');
    }));
    if (opts.onClose) view.onClose = function () { opts.onClose(rows); };
    load(guard(function (res) {
      if (top() !== view) return;
      D.clear(status);
      if (!res.results.length) {
        status.appendChild(h('p', res.note || (res.failed >= 3 ? 'The search services could not be reached. Check the internet connection.' : 'Nothing was found.')));
        return;
      }
      status.appendChild(h('p', describe(res)));
      res.results.forEach(function (r) {
        var x = { ref: r, on: false, have: r._inLibrary };
        if (opts.preselect && !haveIt(x) && !r._unsure) x.on = true;
        var names = r.authors.length ? r.authors : r.editors;
        x.state = h('span.pick-state', haveIt(x) ? 'In your library' : (r._free ? 'Free PDF available' : ''));
        x.node = h('button.pick', { type: 'button', role: 'checkbox', 'class': haveIt(x) ? 'is-have' : '', onclick: guard(function () {
          if (haveIt(x)) { openDetail(x.have); return; }
          x.on = !x.on;
          sync();
        }) },
          h('span.pick-box', h('span.check', icon('check', 16))),
          h('span.pick-main',
            h('span.pick-title', r.title),
            h('span.pick-sub', M.authorsLine(names, 3)),
            sourceNode(r, 'span.pick-sub.pick-source', true),
            r._from ? h('span.pick-sub.pick-from', r._from) : null,
            x.state));
        rows.push(x);
        list.appendChild(x.node);
      });
      sync();
    }));
    return view;
  }

  // =====================================================================
  // Import papers: links or DOIs pasted as text, or a folder of PDFs; each found paper is ticked to add
  // =====================================================================

  /** DOIs and PubMed IDs in pasted text: DOIs and doi.org links, publisher pages that carry the DOI, PubMed, arXiv, Nature. */
  function idsFromText(text) {
    var dois = [], pmids = [], pmcids = [], misses = [];
    String(text || '').split(/[\s<>"]+/).forEach(function (t) {
      t = t.replace(/^[(\[{'`]+|[)\]}'`.,;:]+$/g, '');
      if (!t) return;
      var m;
      if ((m = /arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i.exec(t)) || (m = /^arxiv:\s*(\d{4}\.\d{4,5})/i.exec(t))) { dois.push('10.48550/arxiv.' + m[1]); return; }
      if ((m = /pubmed\.ncbi\.nlm\.nih\.gov\/(\d{4,9})/i.exec(t)) || (m = /^pmid:?(\d{4,9})$/i.exec(t))) { pmids.push(m[1]); return; }
      // a PubMed Central link or ID (PMC7505483): looked up in Europe PMC, unless the link carries a DOI too
      if (!U.cleanDoi(t) && ((m = /(?:^|[\/=:])PMC(\d{5,9})(?:$|[\/?#.])/.exec(t)))) { pmcids.push('PMC' + m[1]); return; }
      var d = U.cleanDoi(t);
      if (d) {
        // bioRxiv and medRxiv links carry the version and the page after the DOI
        if (/^10\.(?:1101|64898)\/\d/.test(d)) d = d.replace(/v\d+(?:[./].*)?$/i, '').replace(/\.(?:full|abstract|pdf).*$/i, '');
        dois.push(d.replace(/\.(?:pdf|full|abstract)$/i, ''));
        return;
      }
      if ((m = /nature\.com\/articles\/([a-z0-9][a-z0-9.-]+)/i.exec(t))) { dois.push('10.1038/' + m[1].replace(/\.pdf$/i, '')); return; }
      if (/^https?:\/\//i.test(t)) misses.push(t);
    });
    return { dois: U.uniq(dois.map(function (x) { return x.toLowerCase(); })), pmids: U.uniq(pmids), pmcids: U.uniq(pmcids), misses: U.uniq(misses) };
  }

  var importScreen = null;   // the open Import papers screen, for the folder events

  function openImportPapers() {
    var area = h('textarea.input.import-area', { rows: '7', 'aria-label': 'Links or DOIs', placeholder: 'Paste links to papers (any publisher, PubMed, bioRxiv, arXiv) or DOIs, one or many' });
    var status = h('p.import-status');
    var find = h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () {
      var ids = idsFromText(area.value);
      var n = ids.dois.length + ids.pmids.length + ids.pmcids.length;
      if (!n) { D.toast(ids.misses.length ? 'No DOI could be read from those links. Paste the DOI itself, or the PubMed link.' : 'Paste at least one link or DOI'); return; }
      openPickList('Papers found', null, 'Looking up ' + plural(n, 'paper') + '\u2026', function (cb) {
        L.resolve(ids, null, function (results) {
          var refs = results.filter(function (x) { return x.ref; }).map(function (x) { return x.ref; });
          var dup = S.checkDuplicates(refs);
          refs.forEach(function (r, i) { r._inLibrary = dup[i]; });
          var failed = results.filter(function (x) { return !x.ref; }).length;
          cb({ results: refs, failed: failed, misses: ids.misses.length, note: 'None of these could be found: check the internet connection and the links.' });
        });
      }, function (res) {
        var parts = [plural(res.results.length, 'paper') + ' found. Untick any you do not want, then add.'];
        if (res.failed) parts.push(plural(res.failed, 'DOI') + ' could not be looked up.');
        if (res.misses) parts.push(plural(res.misses, 'link') + ' had no DOI in it: paste the DOI instead.');
        return parts.join(' ');
      }, { preselect: true });
    }) }, icon('search', 18), 'Find these papers');
    var folder = h('button.btn.btn-outline.btn-block', { type: 'button', onclick: guard(function () {
      if (!bridge.pickPdfFolder) { D.toast('This version cannot read folders.'); return; }
      status.textContent = '';
      bridge.pickPdfFolder();
    }) }, icon('file', 18), WEB ? 'Choose PDFs or a folder of them' : 'Choose a folder of PDFs');
    var form = h('div.form',
      h('p.form-lead', 'Paste links or DOIs, then tick which to add.'),
      h('label.field', area), find,
      h('h2.form-section', 'From a folder'),
      h('p.form-lead', WEB ? 'Each PDF is looked up (up to 100 MB each); tick which to add.' : 'Each PDF is looked up (up to 100 MB each, subfolders too); tick which to add.'),
      folder, status,
      h('h2.form-section', 'From a file'),
      h('p.form-lead', 'A backup or profile (.zip or .json). Adds what is missing; nothing is overwritten.'),
      h('button.btn.btn-outline.btn-block.import-profile', { type: 'button', onclick: guard(function () { bridge.pickRestore(); }) }, icon('shelf', 18), 'Choose a file'),
      bridge.pickPdfsBack ? [h('h2.form-section', 'PDFs for your papers'),
        h('p.form-lead', 'Papers without a PDF get the file of the same name.'),
        h('button.btn.btn-outline.btn-block', { type: 'button', onclick: guard(function () { pickPdfsBack(missingPdfs(null)); }) }, icon('file', 18), 'Choose a folder')] : null);
    var v = frame('Import', null, form);
    v.status = status;
    importScreen = v;
    v.onClose = function () { if (importScreen === v) importScreen = null; };
    push(v);
    root.setTimeout(function () { area.focus(); }, 80);
  }

  function folderProgress(ev) {
    var text = 'Reading PDF ' + (ev.done + 1) + ' of ' + ev.total + (ev.name ? ': ' + ev.name : '');
    if (importScreen && importScreen.status) importScreen.status.textContent = text;
    else if (!ev.done) D.toast('Reading the PDFs in the folder\u2026');
  }

  /** Which paper a PDF from a folder is: by its DOI, else by the title it carries or its file name (OpenAlex). */
  function identify(item, cb) {
    var doi = U.cleanDoi(item.doi || '');
    if (doi) { L.lookupDoi(doi, function (err, ref) { if (!err && ref) cb(M.normalizeRef(ref), true); else byTitle(); }); return; }
    byTitle();
    function byTitle() {
      var q = (item.title && item.title.length > 12 ? item.title : String(item.name || '').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ')).trim();
      if (q.length < 12 || /^\d+$/.test(q)) { cb(null, false); return; }
      L.get(O.oaUrl('works?per-page=1&search=' + encodeURIComponent(q.slice(0, 200)) + '&select=' + O.OA_FIELDS), 'application/json', function (ev) {
        try {
          var w = ev.status === 200 ? JSON.parse(ev.body).results[0] : null;
          if (!w) { cb(null, false); return; }
          var r = O.oaToRef(w);
          cb(r, false);
        } catch (e) { cb(null, false); }
      });
    }
  }

  function folderPdfs(ev) {
    var items = ev.items || [];
    if (importScreen && importScreen.status) importScreen.status.textContent = '';
    if (!items.length) { D.toast(ev.skipped ? 'No PDFs under 100 MB in that folder.' : 'No PDFs in that folder.'); return; }
    var kept = {};
    openPickList('PDFs in the folder', null, 'Finding ' + plural(items.length, 'paper') + '\u2026', function (cb) {
      var out = [], i = 0;
      (function next() {
        if (i >= items.length) {
          var dup = S.checkDuplicates(out);
          out.forEach(function (r, k) { r._inLibrary = dup[k]; });
          cb({ results: out, note: 'None of these PDFs could be identified.' });
          return;
        }
        var it = items[i++];
        identify(it, guard(function (ref, sure) {
          var r = ref || M.normalizeRef({ type: 'article', title: String(it.name || 'Untitled').replace(/\.pdf$/i, '') });
          r._file = it.file || '';
          r._fileName = it.name || '';
          r._size = it.size || 0;
          r._unsure = !sure;
          r._from = it.name + (ref ? (sure ? '' : ' \u2013 matched by title, check it') : ' \u2013 not identified');
          out.push(r);
          next();
        }));
      })();
    }, function (res) {
      return plural(res.results.length, 'PDF') + ' read' + (ev.skipped ? ' (' + plural(ev.skipped, 'file') + ' skipped: over 100 MB or unreadable)' : '') +
        '. Papers matched by title are not ticked: check them first.';
    }, {
      preselect: true,
      onAdd: function (ref, id) {
        if (!ref._file || !id) return;
        var cur = S.get(id);
        if (cur && !cur.pdf) { S.setPdf(id, ref._file, ref._fileName, ref._size); kept[ref._file] = 1; }
      },
      onClose: function (rows) {
        rows.forEach(function (x) { if (x.ref._file && !kept[x.ref._file]) bridge.deleteFile(x.ref._file); });
      }
    });
  }

  function tagSuggestions(ref) {
    var mine = ref && ref.tags ? ref.tags.slice() : [];
    S.tagCounts().forEach(function (t) { if (mine.map(U.fold).indexOf(U.fold(t.tag)) < 0) mine.push(t.tag); });
    return mine.slice(0, 12);
  }

  /**
   * One author's papers, newest first. The person is identified through the paper the name was tapped on, so
   * other people with the same name are left out; without that, people with the name are offered to choose from.
   */
  function openAuthor(name, ref) {
    var b = D.busy('Finding ' + displayName(name) + '\u2026');
    O.resolveAuthor(ref || null, name, guard(function (res) {
      b.close();
      if (res.error) { D.dialog({ title: 'Author not found', body: res.error, cancel: 'Close' }); return; }
      if (res.author) { openPerson(res.author, ref); return; }
      if (!res.candidates.length) { D.dialog({ title: 'Author not found', body: 'OpenAlex knows nobody called ' + displayName(name) + '.', cancel: 'Close' }); return; }
      D.actionSheet('Which ' + displayName(name) + '?', res.candidates.map(function (a) {
        return { icon: 'person', label: a.name, hint: [a.institution, a.works ? plural(a.works, 'paper') : '', a.topics.slice(0, 2).join(', ')].filter(function (x) { return x; }).join(' \u2013 '),
          action: guard(function () { openPerson(a, ref); }) };
      }));
    }));
  }

  /** keywords: show only the papers mentioning any of them (with a way to see everything). */
  function openPerson(author, ref, keywords) {
    keywords = keywords || [];
    var card = null;
    var view = openPickList(author.name, null,
      'Finding papers by ' + author.name + '\u2026',
      function (cb) {
        O.authorWorks(author.id, function (res) {
          cb(res);
          if (card && res && res.results) card.works(res.results);
        }, keywords);
      },
      function (res) {
        return plural(res.results.length, 'paper') + (keywords.length ? ' mentioning ' + keywords.join(' or ') : '') + ', newest first. ' + (res.note || '');
      });
    // profile first: portrait, who they are, Read and Follow; then their papers
    var readBtn = followButton(function (kw, senior) { return O.authorFollow(author, kw, senior); }, tagSuggestions(ref), keywords);
    readBtn.classList.remove('btn-quiet');
    readBtn.classList.add('btn-outline');
    var about = [author.institution, author.orcid ? 'ORCID ' + author.orcid : '', author.topics.join(', ')].filter(function (x) { return x; });
    card = TESS.people ? TESS.people.authorCard(author, readBtn, about.join(' \u2013 ')) : null;
    var head = h('div.person-head',
      card ? card.node : [about.length ? h('p.person', about.join(' \u2013 ')) : null, simple() ? null : readBtn],
      keywords.length ? h('button.btn.btn-quiet.person-all', { type: 'button', onclick: guard(function () { pop(); openPerson(author, ref, []); }) },
        'Show all ' + (author.works ? author.works + ' ' : '') + 'papers') : null,
      h('h2.section-title.papers-title', 'Papers'));
    view.body.insertBefore(head, view.body.firstChild);
  }


  /** What a paper cites, or what cites it. */
  function openCitations(ref, which) {
    openPickList(which === 'citations' ? 'Cited by' : 'References', null,
      which === 'citations' ? 'Finding papers that cite this one\u2026' : 'Finding the papers it cites\u2026',
      function (cb) { O.citations(ref, which, cb); },
      function (res) {
        var have = res.results.filter(function (r) { return r._inLibrary !== null; }).length;
        return plural(res.results.length, 'paper') + (which === 'citations' ? ' cite this one, newest first' : ' in its reference list') +
          (have ? ', ' + have + ' already in your library' : '') + '. ' + (res.note || '');
      });
  }

  // =====================================================================
  // Downloading PDFs
  // =====================================================================

  var downloads = {}, dlSeq = 0;

  function folderInfo() {
    try { return JSON.parse(bridge.folderInfo()); } catch (e) { return { label: 'Download/Tesseract/pdf', custom: false }; }
  }

  /** The first time, say where downloads go and let the user pick another folder. */
  function ensureFolder(then) {
    if (S.getMeta('folder_asked', '') === '1') {
      if (folderInfo().needsPermission) bridge.requestStorage();
      then();
      return;
    }
    var info = folderInfo();
    D.dialog({
      title: 'Where should PDFs go?',
      body: 'Downloaded PDFs are attached to their reference and a copy is saved in ' + info.label + '. You can change this any time in Export and settings.',
      confirm: 'Use ' + info.label, cancel: 'Choose a folder',
      onConfirm: guard(function () {
        S.setMeta('folder_asked', '1');
        if (folderInfo().needsPermission) bridge.requestStorage();
        then();
      }),
      onCancel: guard(function () {
        S.setMeta('folder_asked', '1');
        pendingAfterFolder = then;
        bridge.pickFolder();
      })
    });
  }
  var pendingAfterFolder = null;

  /** Opens the paper's PDF; when the file is gone, forgets it and looks for the PDF again. */
  function openOrRefind(id) {
    var r = S.get(id);
    if (!r) return;
    track('pdf', r);
    var res = JSON.parse(bridge.openPdf(r.pdf, M.pdfDisplayName(r)));
    if (!res.error) return;
    S.setPdf(id, '', '', 0);
    refreshPrivate();
    if (r.doi || r.pmid || r.pmcid || r.url) { D.toast('The PDF was not on this phone any more. Looking for it again\u2026'); getPdf(id, []); }
    else D.toast('The PDF was not on this phone any more. Attach it again from the paper\u2019s menu.');
  }

  // PDFs being fetched in the background, by paper id: { text }. Their PDF buttons say so; the app stays usable.
  var pdfJobs = {};
  function pdfStatus(id, text) {
    if (text) pdfJobs[id] = { text: text, pct: -1 }; else delete pdfJobs[id];
    swapPdfButton(id);
  }
  /** How far a download has come: fills the PDF button in place. */
  function pdfProgress(ev) {
    var d = downloads[ev.token];
    if (!d || !pdfJobs[d.id]) return;
    var pct = ev.total > 0 ? Math.max(1, Math.min(100, Math.round(100 * ev.done / ev.total))) : -1;
    pdfJobs[d.id].pct = pct;
    var nodes = doc.querySelectorAll('.pcard[data-ref="' + d.id + '"] .pcard-pdf.is-busy');
    for (var i = 0; i < nodes.length; i++) {
      if (pct < 0) continue;
      nodes[i].classList.add('has-pct');
      nodes[i].style.setProperty('--p', pct + '%');
      var t = nodes[i].querySelector('.pdf-bar-text');
      if (t) t.textContent = 'PDF ' + pct + '%';
    }
  }
  /** Redraws a paper's PDF button in place, so an open paper stays open. */
  function swapPdfButton(id) {
    var r = S.get(id);
    var nodes = doc.querySelectorAll('.pcard[data-ref="' + id + '"] .pcard-pdf');
    for (var i = 0; i < nodes.length && r; i++) nodes[i].parentNode.replaceChild(pdfTag(r), nodes[i]);
  }
  /** Stands in for the old blocking progress window: the same set/close, shown on the paper's PDF button instead. */
  function backgroundBusy(id) {
    pdfStatus(id, 'Finding PDF\u2026');
    return { set: function (t) { pdfStatus(id, /browser/.test(t) ? 'Checking\u2026' : 'Downloading\u2026'); }, close: function () { pdfStatus(id, null); } };
  }

  var WEB = false;   // running as a web page (iPhone, any browser): no PDFs are kept; they open online

  /** On the web: the free copy opens in a new tab. The tab is opened at once (browsers block it later), then sent on. */
  function openPdfOnline(ref, hints) {
    var tab = root.open('', '_blank');
    if (tab) { try { tab.document.title = 'Finding the PDF\u2026'; tab.document.body.innerHTML = '<p style="font:16px system-ui;padding:24px;color:#888">Finding a free copy\u2026</p>'; } catch (e) { /* cross-origin */ } }
    ref._pdf = hints || [];
    O.findPdf(ref, guard(function (urls) {
      var url = urls[0] || M.bestUrl(ref);
      if (!url) { if (tab) tab.close(); D.toast('No free copy was found, and there is no article page to open.'); return; }
      if (tab) {
        if (!urls.length) D.toast('No free PDF was found; opening the article page.');
        tab.location.href = url;
      } else {
        // no tab was allowed: a tap opens it (a tap may open a page where a delayed opening is blocked)
        D.toast(urls.length ? 'A free copy was found.' : 'No free PDF was found; the article page is ready.', 'Open', function () { root.open(url, '_blank', 'noopener'); });
      }
    }));
  }

  /** published: only the published version's PDF (a preprint just merged into it): the PDF it has stays until that is here. */
  function getPdf(id, hints, published) {
    var ref = S.get(id);
    if (!ref) return;
    if (published && pdfJobs[id]) { root.setTimeout(guard(function () { getPdf(id, hints, true); }), 3000); return; }   // (the preprint's is still coming)
    if (published) ref._published = true;
    track('pdf', ref);
    if (WEB) { openPdfOnline(ref, hints); return; }
    if (pdfJobs[id]) return;
    ensureFolder(guard(function () {
      ref._pdf = hints || [];
      var b = backgroundBusy(id);   // the PDF button shows how far it has come
      O.findPdf(ref, guard(function (urls) {
        if (!urls.length) {
          b.close();
          noPdf(ref, published ? 'No free copy of the published version was found' + (ref.pdf ? '; the preprint\u2019s PDF stays.' : '.') : 'No free copy of this article was found.');
          return;
        }
        b.set('Downloading the PDF\u2026');
        var token = 'd' + (++dlSeq);
        downloads[token] = { id: id, busy: b, timer: root.setTimeout(function () {
          if (!downloads[token]) return;
          delete downloads[token];
          b.close();
          noPdf(ref, 'The download took too long.');
        }, 240000) };
        bridge.downloadPdf(token, JSON.stringify(urls), M.pdfDisplayName(ref));
      }));
    }));
  }

  /**
   * A paper that is not in your Personal library (the Public library, a search): its free PDF found, fetched and
   * opened to read, the paper staying where it is. In your library already with its PDF: that one opens. btn says
   * how far it has come.
   */
  function readPdf(ref, btn) {
    track('pdf', ref);
    if (WEB) { openPdfOnline(ref, ref._pdf || []); return; }
    var have = S.checkDuplicates([ref])[0];
    if (have !== null && have !== undefined) { var mine = S.get(have); if (mine && mine.pdf) { openOrRefind(have); return; } }
    if (btn && btn.classList.contains('is-busy')) return;
    var text = btn ? btn.querySelector('.pdf-read-text') : null;
    function busy(t) { if (!btn) return; btn.classList.toggle('is-busy', !!t); if (text) text.textContent = t || 'PDF'; }
    ensureFolder(guard(function () {
      busy('Finding\u2026');
      O.findPdf(ref, guard(function (urls) {
        if (!urls.length) { busy(''); noPdf(ref, 'No free copy of this article was found.'); return; }
        busy('Downloading\u2026');
        var token = 'r' + (++dlSeq);
        downloads[token] = { ref: ref, read: true, busy: { set: function () { busy('Checking\u2026'); }, close: function () { busy(''); } }, timer: root.setTimeout(function () {
          if (!downloads[token]) return;
          delete downloads[token];
          busy('');
          noPdf(ref, 'The download took too long.');
        }, 240000) };
        bridge.downloadPdf(token, JSON.stringify(urls), M.pdfDisplayName(ref));
      }));
    }));
  }

  /** The PDF could not be fetched: a note at the bottom (the app stays usable), with the article page one tap away. */
  function noPdf(ref, why) {
    var url = M.bestUrl(ref);
    var t = String(ref.title || 'this paper');
    if (t.length > 50) t = t.slice(0, 48) + '\u2026';
    if (url) D.toast('No PDF for \u201c' + t + '\u201d. ' + why, 'Article page', guard(function () { bridge.openUrl(url); }));
    else D.toast('No PDF for \u201c' + t + '\u201d. ' + why);
  }

  function downloaded(ev) {
    var job = downloads[ev.token];
    if (!job) { if (ev.ok) bridge.deleteFile(ev.file); return; }
    // one of several fetched for a question to the AI: no messages, and no browser check (it would cover the screen)
    if (job.quiet) { delete downloads[ev.token]; root.clearTimeout(job.timer); job.quiet(ev); return; }
    if (!ev.ok && ev.checkUrl && !job.viaBrowser) {
      // the site wants a browser check (bioRxiv, medRxiv): fetch it through the in-app browser
      job.viaBrowser = true;
      job.busy.set('The site asks for a browser check\u2026');
      root.clearTimeout(job.timer);
      job.timer = root.setTimeout(function () {
        if (!downloads[ev.token]) return;
        delete downloads[ev.token];
        job.busy.close();
      }, 300000);
      var r0 = job.read ? job.ref : S.get(job.id);
      bridge.fetchInBrowser(ev.token, ev.checkUrl, r0 ? M.pdfDisplayName(r0) : 'article.pdf');
      return;
    }
    delete downloads[ev.token];
    root.clearTimeout(job.timer);
    job.busy.close();
    // only to read (a paper not in your library): it opens, and the paper stays where it is
    if (job.read) {
      if (!ev.ok) { noPdf(job.ref, ev.message || 'The download failed.'); return; }
      var opened = JSON.parse(bridge.openPdf(ev.file, M.pdfDisplayName(job.ref)));
      if (opened.error) D.toast('The PDF could not be opened.');
      return;
    }
    var ref = S.get(job.id);
    if (!ev.ok || !ref) {
      if (ev.ok) bridge.deleteFile(ev.file);
      if (ref) noPdf(ref, ev.message || 'The download failed.');
      return;
    }
    var old = S.setPdf(job.id, ev.file, M.pdfDisplayName(ref), ev.size || 0);
    if (old) bridge.deleteFile(old);
    refreshLibrary(false);
    swapPdfButton(job.id);
    var cur = top();
    if (cur && cur.refId === job.id && cur.onShow) cur.onShow();
    var msg = ev.savedTo ? 'PDF attached and saved to ' + ev.savedTo : 'PDF attached. ' + (ev.saveProblem || '');
    if (T.configured() && !(T.settings().auto) && !simple()) D.toast(msg, 'Summarize', guard(function () { openSummary(job.id); }));
    else D.toast(msg);
    autoSuggest(job.id);
  }

  /**
   * The OpenAlex key: OpenAlex answers without one only a few times a day; a free key (openalex.org, Settings, API)
   * gives ten times more. Saving checks the key with OpenAlex and shows what is left of the day.
   */
  function openOpenAlexKey(onDone) {
    var input = h('input.input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Paste your key here', 'aria-label': 'OpenAlex API key' });
    input.value = S.getMeta('openalex_key', '');
    var status = h('p.form-lead.oa-status');
    function check(key) {
      D.clear(status);
      status.appendChild(h('span', 'Checking with OpenAlex\u2026'));
      L.get('https://api.openalex.org/rate-limit?api_key=' + encodeURIComponent(key), 'application/json', guard(function (ev) {
        D.clear(status);
        var r = null;
        try { r = ev.status === 200 ? JSON.parse(ev.body).rate_limit : null; } catch (e) { r = null; }
        if (!r) { status.appendChild(h('span.is-warn', ev.status === 401 || ev.status === 403 ? 'OpenAlex does not know this key. Check that it is copied whole, and that the activation email was opened.' : 'OpenAlex could not be reached to check the key.')); return; }
        var left = Number(r.daily_remaining_usd), all = Number(r.daily_budget_usd);
        status.appendChild(h('span', 'Key works. Left today: ' + (isNaN(left) ? '?' : Math.round(left * 100) + '%') + (isNaN(all) || isNaN(left) || !all ? '' : ' of the daily allowance') + '.'));
      }));
    }
    var view = frame('OpenAlex key', null, h('div.form',
      h('p.form-lead', 'New papers from the authors and journals you read, citation lists and author searches come from OpenAlex. Without a key it answers only a few times a day; with a free key, ten times more.'),
      h('ol.oa-steps',
        h('li', 'Open openalex.org and make a free account (about 30 seconds).'),
        h('li', 'In Settings, API, copy your key.'),
        h('li', 'Paste it below and save.')),
      h('button.btn.btn-outline.btn-block', { type: 'button', onclick: guard(function () { bridge.openUrl('https://openalex.org/settings/api'); }) }, icon('open', 18), 'Get a free key at openalex.org'),
      h('label.field', h('span.field-label', 'Your OpenAlex key'), input),
      status),
      h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () {
        var k = input.value.trim();
        // another key has its own allowance: what was found before is asked for again, and the Public library does
        // not go on waiting for the old one to renew
        if (k !== S.getMeta('openalex_key', '')) S.setMeta('openalex_wait_until', '0');
        S.setMeta('openalex_key', k);
        O.forget();
        if (onDone) onDone();
        if (!k) { pop(); return; }
        check(k);
        feedNow('after you added an OpenAlex key');
      }) }, 'Save'));
    if (input.value) check(input.value);
    push(view);
  }

  /** OpenAlex said the day's allowance is used up: say so, and offer the key. */
  var quotaToldAt = 0;
  function quotaReached() {
    if (Date.now() - quotaToldAt < 60000) return;
    quotaToldAt = Date.now();
    var hasKey = !!S.getMeta('openalex_key', '');
    D.toast(hasKey ? 'OpenAlex\u2019s daily allowance for your key is used up; it renews at midnight UTC.'
      : 'OpenAlex\u2019s daily allowance without a key is used up. A free key gives ten times more.', hasKey ? null : 'Add key', hasKey ? null : guard(openOpenAlexKey));
  }

  /**
   * Your email for Unpaywall, which knows where publishers keep their free copies and asks for an address with each
   * lookup. (The same address goes to OpenAlex with your lookups there, which answers named callers more reliably.)
   */
  function openUnpaywall(onDone) {
    var email = h('input.input', { type: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: 'false', placeholder: 'you@example.org', 'aria-label': 'Email for Unpaywall' });
    email.value = S.getMeta('unpaywall_email', '');
    var error = h('p.form-error', { hidden: true });
    function save() {
      var v = email.value.trim();
      if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { error.textContent = 'That email address does not look right.'; error.hidden = false; email.focus(); return; }
      S.setMeta('unpaywall_email', v);
      entry.close();
      if (onDone) onDone();
    }
    email.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(save)(); } });
    var entry = D.sheet({ title: 'Free PDFs' }, h('div.sheet-pad',
      h('p.sheet-note.flush', 'Unpaywall knows where publishers keep free copies of their papers, and asks for an email address with each lookup. Yours is sent to Unpaywall and OpenAlex with the lookups, and nowhere else.'),
      h('label.field', h('span.field-label', 'Your email (optional)'), email), error,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(save) }, 'Save'))));
  }

  function openDownloadSettings() {
    var info = folderInfo();
    var email = h('input.input', { type: 'email', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'you@example.org', 'aria-label': 'Email for Unpaywall' });
    email.value = S.getMeta('unpaywall_email', '');
    var view = frame('Downloads', null, h('div.form',
      h('h2.form-section', 'Save folder'),
      h('p.form-lead', 'Downloaded PDFs are attached to their reference and a copy is saved in ', h('b', info.label), '.'),
      h('div.stack-inline',
        h('button.btn.btn-outline', { type: 'button', onclick: guard(function () { S.setMeta('folder_asked', '1'); bridge.pickFolder(); }) }, 'Choose another folder'),
        info.custom ? h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { bridge.resetFolder(); pop(); openDownloadSettings(); D.toast('Saving to Download/Tesseract'); }) }, 'Use Download/Tesseract') : null),
      h('h2.form-section', 'Finding free copies'),
      h('p.form-lead', 'Tesseract tries the publisher\u2019s own free PDF first, then PubMed Central, then preprint servers. Unpaywall is the best guide to publishers\u2019 free copies; it asks for an email address with each lookup.'),
      h('label.field', h('span.field-label', 'Your email, for Unpaywall (optional)'), email,
        h('span.help-note.field-hint', 'Sent to Unpaywall and OpenAlex with your lookups, and nowhere else.')),
      h('p.form-lead', 'The OpenAlex key (for citation lists and new papers) is in Export and settings, under Lookups.')),
      h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () {
        var v = email.value.trim();
        if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { D.toast('That email address does not look right.'); return; }
        S.setMeta('unpaywall_email', v);
        pop();
        D.toast('Saved');
      }) }, 'Save'));
    view.refreshFolder = true;
    push(view);
  }

  // =====================================================================
  // Adding: sheet, paste, lookup
  // =====================================================================

  function openAddSheet() {
    D.actionSheet('Add papers', [
      { icon: 'import', label: 'Import a file', hint: 'BibTeX, RIS, EndNote, PubMed .nbib, or a PDF', action: guard(function () { bridge.pickImport(); }) },
      { icon: 'file', label: 'Links, a folder of PDFs, or a backup', hint: 'Many at once; tick which to add', action: guard(openImportPapers) },
      { icon: 'paste', label: 'Paste a citation', hint: 'Exported text, or any citation that has a DOI', action: guard(openPaste) },
      { icon: 'hash', label: 'Look up a DOI or PubMed ID', hint: 'Fetches the details online', action: guard(openLookupPrompt) },
      WEB ? null : { icon: 'camera', label: 'Scan a poster, slide or printed reference', hint: 'Reads the text on the phone, then finds the paper', action: guard(function () { bridge.takePhoto(); }) },
      WEB ? null : { icon: 'image', label: 'Read a screenshot', hint: 'Pick an image that shows a reference', action: guard(function () { bridge.pickImage(); }) },
      { icon: 'pencil', label: 'Enter by hand', action: guard(function () { openEdit(null, null); }) }
    ]);
  }

  function openPaste() {
    var area = h('textarea.input', { rows: '7', placeholder: '@article{\u2026}  or  TY  - JOUR \u2026  or a citation with a DOI', 'aria-label': 'Citation text', autocapitalize: 'off', spellcheck: 'false' });
    var entry = D.sheet({ title: 'Paste a citation' }, h('div.sheet-pad',
      area,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          var text = area.value;
          if (!text.trim()) { area.focus(); return; }
          entry.close();
          receiveText([{ name: 'Pasted text', text: text }]);
        }) }, 'Add to library'))));
    root.setTimeout(function () { area.focus(); }, 250);
  }

  function openLookupPrompt() {
    var input = h('input.input', { type: 'text', placeholder: '10.1038/nature14539  or  26017442', 'aria-label': 'DOI, PubMed ID or article link', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
    var error = h('p.form-error', { hidden: true });
    function go() {
      var ids = P.findIdentifiers(input.value);
      if (!ids.dois.length && !ids.pmids.length && !ids.pmcids.length) {
        error.textContent = 'That is not a DOI, a PubMed ID or an article link Tesseract can read.';
        error.hidden = false;
        return;
      }
      entry.close();
      lookupFlow(ids, input.value);
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); guard(go)(); } });
    var entry = D.sheet({ title: 'Look up a DOI or PubMed ID' }, h('div.sheet-pad',
      input, error,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(go) }, 'Look up'))));
    root.setTimeout(function () { input.focus(); }, 250);
  }

  /** Text arrived (shared, opened, picked or pasted): [{ name, text }] */
  function receiveText(items) {
    // a keywords file (keywords, aliases, Concepts): to the Keywords subtab, its changes to tick
    var vocab = items.filter(function (it) { return G.isVocab(it.text); });
    if (vocab.length) { importVocab(vocab.map(function (it) { return it.text; }).join('\n')); items = items.filter(function (it) { return vocab.indexOf(it) < 0; }); if (!items.length) return; }
    var refs = [], labels = [], names = [], rest = [];
    items.forEach(function (it) {
      var res = P.parseAny(it.text, it.name);
      if (res.refs.length) {
        refs = refs.concat(res.refs);
        if (labels.indexOf(res.label) < 0) labels.push(res.label);
        if (it.name) names.push(it.name);
      } else {
        rest.push(it);
      }
    });
    if (refs.length) {
      importFlow(refs, { label: labels.join(', '), name: names.length === 1 ? names[0] : '' });
      return;
    }
    if (!rest.length) return;
    var joined = rest.map(function (it) { return it.text; }).join('\n');
    var ids = P.findIdentifiers(joined);
    if (ids.dois.length || ids.pmids.length || ids.pmcids.length) { lookupFlow(ids, joined); return; }
    if (ids.urls.length) {
      // a web page (a journal, publisher, PubMed Central or preprint page): the DOI it names for itself, then the paper
      var url = ids.urls[0];
      var b = D.busy('Finding the paper on this page\u2026');
      L.idsFromPage(url, guard(function (found) {
        b.close();
        if (found.dois.length || found.pmids.length) { lookupFlow({ dois: found.dois.slice(0, 1), pmids: found.dois.length ? [] : found.pmids.slice(0, 1), urls: [url] }, joined); return; }
        // no DOI on the page: its title (or the words shared with the link) looked up as written
        var title = found.title || (rest[0] && rest[0].subject) || '';
        if (!title) { var before = joined.split(url)[0].trim(); title = before.length > 3 && before.length < 300 ? before : ''; }
        phraseFlow(title, function () { offerWebLink(url, rest[0]); });
      }));
      return;
    }
    // no DOI or PubMed ID: the text itself looked up as written, in titles, then in titles and abstracts
    phraseFlow(joined, function () {
      D.dialog({
        title: 'Nothing to import',
        body: 'This is not a BibTeX, RIS, EndNote or PubMed export, it has no DOI or PubMed ID, and no paper has these words in its title or abstract.',
        confirm: 'Enter by hand', cancel: 'Close',
        onConfirm: guard(function () { openEdit(null, { notes: joined.trim().slice(0, 600) }); })
      });
    });
  }

  /** The words looked up as written (a title, or a line from a paper): the papers found to tick; none: otherwise(). */
  function phraseFlow(text, otherwise) {
    var q = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
    if (q.length < 12) { otherwise(); return; }
    var b = D.busy('Looking for \u201c' + (q.length > 60 ? q.slice(0, 57) + '\u2026' : q) + '\u201d\u2026');
    L.searchPhrase(q, guard(function (refs) {
      b.close();
      if (!refs.length) { otherwise(); return; }
      var dup = S.checkDuplicates(refs);
      refs.forEach(function (r, k) { r._inLibrary = dup[k]; });
      openPickList('Papers found', null, '', function (cb) { cb({ results: refs }); },
        function (res) { return res.results[0]._from + ': ' + plural(res.results.length, 'paper'); }, { preselect: refs.length === 1 });
    }));
  }

  function offerWebLink(url, item) {
    var title = (item && item.subject) || '';
    if (!title) {
      var before = String(item && item.text || '').split(url)[0].trim();
      title = before.length > 3 && before.length < 300 ? before : '';
    }
    D.dialog({
      title: 'No DOI found',
      body: 'Tesseract could not find a DOI or PubMed ID in ' + url.replace(/^https?:\/\//, '').slice(0, 80) + ' or on its page. You can keep it as a web page and fill in the details.',
      confirm: 'Keep as web page', cancel: 'Cancel',
      onConfirm: guard(function () { openEdit(null, { type: 'web', title: title, url: url, source: 'link' }); })
    });
  }

  function lookupFlow(ids, originalText) {
    var total = ids.dois.length + ids.pmids.length + (ids.pmcids || []).length;
    var b = D.busy('Looking up the reference\u2026');
    L.resolve(ids, function (done, n) {
      if (n > 1) b.set('Looking up ' + Math.min(done + 1, n) + ' of ' + n + '\u2026');
    }, guard(function (results) {
      b.close();
      var good = results.filter(function (r) { return r.ref && !M.isEmptyRef(r.ref); });
      var bad = results.filter(function (r) { return r.error; });
      if (good.length) {
        importFlow(good.map(function (r) { return r.ref; }), { label: 'online lookup', name: '' });
        if (bad.length) D.toast(plural(bad.length, 'identifier') + ' could not be found.');
        return;
      }
      var first = bad[0];
      D.dialog({
        title: first && first.error.kind === 'network' ? 'No connection' : 'Not found',
        body: first ? first.error.message : 'Nothing was found.',
        confirm: 'Enter by hand', cancel: 'Close',
        onConfirm: guard(function () {
          openEdit(null, { doi: ids.dois[0] || '', pmid: ids.pmids[0] || '', pmcid: (ids.pmcids || [])[0] || '', url: (P.findIdentifiers(originalText || '').urls[0]) || '' });
        })
      });
    }));
    return total;
  }

  /** One reference goes straight in; several get a preview first. */
  function importFlow(refs, meta) {
    if (refs.length > 1) { openImportPreview(refs, meta); return; }
    var res = S.importRefs(refs);
    refreshLibrary(false);
    openDetail(res.ids[0]);
    if (res.added.length) D.toast('Added to your library');
    else if (res.merged.length) D.toast('Already in your library. Missing details were filled in.');
    else D.toast('Already in your library');
    if (res.added.length) { autoSuggest(res.added[0]); N.checkOne(res.added[0], noticeChanged); }
  }

  function noticeChanged(id) {
    refreshLibrary(false);
    var cur = top();
    if (cur && cur.refId === id && cur.onShow) cur.onShow();
  }

  function openImportPreview(refs, meta) {
    var dups = S.checkDuplicates(refs);
    var on = refs.map(function () { return true; });
    var dupCount = dups.filter(function (d) { return d !== null; }).length;
    var button = h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(confirm) });
    var toggle = h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () {
      var all = on.every(function (x) { return x; });
      on = on.map(function () { return !all; });
      sync();
    }) });
    var list = h('div');
    var nodes = refs.map(function (r, i) {
      var names = r.authors.length ? r.authors : r.editors;
      var node = h('button.pick', { type: 'button', role: 'checkbox', onclick: function () { on[i] = !on[i]; sync(); } },
        h('span.pick-box', h('span.check', icon('check', 16))),
        h('span.pick-main',
          h('span.pick-title', r.title || 'Untitled'),
          h('span.pick-sub', (M.authorsLine(names, 2) + (r.year ? ' (' + r.year + ')' : '')).trim() || M.sourceLine(r)),
          dups[i] !== null ? h('span.pick-state', 'Already in your library: missing details will be filled in') : null));
      list.appendChild(node);
      return node;
    });
    function sync() {
      var n = 0;
      nodes.forEach(function (node, i) {
        if (on[i]) { node.classList.add('is-on'); n++; } else node.classList.remove('is-on');
        node.setAttribute('aria-checked', on[i] ? 'true' : 'false');
      });
      button.textContent = n ? 'Add ' + plural(n, 'reference') : 'Nothing selected';
      button.disabled = !n;
      toggle.textContent = on.every(function (x) { return x; }) ? 'Select none' : 'Select all';
    }
    function confirm() {
      var chosen = refs.filter(function (r, i) { return on[i]; });
      var res = S.importRefs(chosen);
      pop();
      refreshLibrary(true);
      var parts = [];
      if (res.added.length) parts.push('Added ' + res.added.length);
      if (res.merged.length) parts.push('updated ' + res.merged.length);
      if (res.unchanged.length) parts.push(res.unchanged.length + ' already complete');
      var msg = parts.join(', ');
      D.toast(msg.charAt(0).toUpperCase() + msg.slice(1));
    }
    var from = meta.name ? ' in ' + meta.name : '';
    var lead = h('p.lead', h('b', plural(refs.length, 'reference')), ' found' + from + (meta.label ? ' (' + meta.label + ').' : '.'),
      dupCount ? ' ' + (dupCount === 1 ? 'One is' : dupCount + ' are') + ' already in your library.' : '');
    var view = frame('Import', toggle, [lead, list], button);
    sync();
    push(view);
  }

  // =====================================================================
  // PDFs arriving
  // =====================================================================

  var pdfQueue = [], pdfBusy = false;

  function receivePdf(ev) {
    if (ev.token) { attachPdf(Number(ev.token), ev, true); return; }
    pdfQueue.push(ev);
    nextPdf();
  }

  function nextPdf() {
    if (pdfBusy || !pdfQueue.length) return;
    pdfBusy = true;
    openAttach(pdfQueue.shift());
  }

  function attachPdf(id, ev, quiet) {
    var ref = S.get(id);
    if (!ref) { bridge.deleteFile(ev.file); D.toast('That reference no longer exists.'); return false; }
    var old = S.setPdf(id, ev.file, ev.name || '', ev.size || 0);
    if (old) bridge.deleteFile(old);
    refreshLibrary(false);
    var cur = top();
    if (cur && cur.refId === id && cur.onShow) cur.onShow();
    if (!quiet) openDetail(id);
    D.toast(old ? 'PDF replaced' : 'PDF attached');
    return true;
  }

  function openAttach(ev) {
    var settled = false;
    var guess = (ev.title && ev.title.length > 8) ? ev.title : String(ev.name || 'PDF').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ');
    var doi = U.cleanDoi(ev.doi || '');
    var matchId = doi ? S.checkDuplicates([M.normalizeRef({ doi: doi })])[0] : null;
    var results = h('div');
    var searchTimer = null;

    function finish(id) {
      settled = true;
      pop();
      attachPdf(id, ev, false);
    }
    function choose(r) {
      if (!r.pdf) { finish(r.id); return; }
      D.dialog({ title: 'Replace the PDF?', body: 'This reference already has a PDF. The old file will be deleted.', confirm: 'Replace', onConfirm: guard(function () { finish(r.id); }) });
    }
    function show(q) {
      D.clear(results);
      var res = S.list(q ? { q: q, limit: 25 } : { filter: 'nopdf', limit: 6 });
      if (!res.rows.length) {
        results.appendChild(h('p.note-line', q ? 'No reference matches that.' : 'Every reference already has a PDF. Search above to replace one.'));
        return;
      }
      // the matched paper is shown above, in green: not again here
      var rows = res.rows.filter(function (r) { return matchId === null || r.id !== matchId; });
      if (!rows.length) { results.appendChild(h('p.note-line', q ? 'No other reference matches that.' : 'Search for the reference to attach it to.')); return; }
      rows.forEach(function (r, i) {
        if (i) results.appendChild(h('div.list-divider'));
        results.appendChild(rowNode(r, guard(function () { choose(r); })));
      });
    }
    function lookUp() {
      var b = D.busy('Looking up ' + doi + '\u2026');
      L.lookupDoi(doi, guard(function (err, ref) {
        b.close();
        if (err) { D.dialog({ title: err.kind === 'network' ? 'No connection' : 'Not found', body: err.message, cancel: 'Close' }); return; }
        // A DOI printed in a PDF can belong to a cited paper, so the match is shown before anything is added.
        var found = M.normalizeRef(ref);
        var names = found.authors.length ? found.authors : found.editors;
        D.dialog({
          title: 'Is this the article?',
          body: h('div', h('p.confirm-title', found.title || 'Untitled'),
            h('p', (M.authorsLine(names, 3) + (found.year ? ' (' + found.year + ')' : '')).trim()),
            h('p', M.sourceLine(found))),
          confirm: 'Yes, add it', cancel: 'No',
          onConfirm: guard(function () {
            var res = S.importRefs([found]);
            finish(res.ids[0]);
            if (res.added.length) autoSuggest(res.added[0]);
          })
        });
      }));
    }
    function createNew() {
      var id = S.insert(M.normalizeRef({ title: guess, doi: doi, type: 'article', source: 'pdf' }), {});
      settled = true;
      pop();
      attachPdf(id, ev, false);
      openEdit(id, null);
    }
    function discard() {
      settled = true;
      bridge.deleteFile(ev.file);
      pop();
    }

    var suggestion = null;
    if (matchId !== null) {
      var m = S.get(matchId);
      var matchRow = rowNode(S.list({ q: m.doi, limit: 1 }).rows[0] || m, guard(function () { choose(m); }));
      matchRow.classList.add('is-match');
      suggestion = [h('h2.section-title', 'This PDF matches a reference you have'),
        h('div.attach-match', matchRow), h('p.attach-tap', 'Tap it to attach the PDF')];
    } else if (doi) {
      suggestion = [h('h2.section-title', 'This PDF names DOI ' + doi),
        h('div.stack', h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(lookUp) }, 'Look it up and add it'))];
    }
    var input = h('input.search-input', { type: 'search', placeholder: 'Search your library', 'aria-label': 'Search your library', autocomplete: 'off',
      oninput: function () {
        root.clearTimeout(searchTimer);
        searchTimer = root.setTimeout(guard(function () { show(input.value.trim()); }), 160);
      } });
    var view = frame('Attach PDF', null, [
      h('div.file-card', icon('file', 26), h('div', h('div.file-name', ev.name || 'PDF file'), h('div.file-sub', U.formatBytes(ev.size || 0)))),
      suggestion,
      // finding another reference by hand: further down, set apart from the match
      h('div.attach-manual', { 'class': suggestion ? 'is-apart' : '' },
        h('h2.section-title', suggestion ? 'Or attach it to another reference' : 'Attach it to a reference'),
        h('div.search', icon('search', 20), input),
        results,
        h('div.stack',
          h('button.btn.btn-outline.btn-block', { type: 'button', onclick: guard(createNew) }, 'Make a new reference for it'),
          h('button.btn.btn-quiet.btn-block', { type: 'button', onclick: guard(discard) }, 'Discard this PDF')))
    ]);
    view.onBack = function () {
      if (settled) return false;
      D.dialog({ title: 'Discard this PDF?', body: 'It has not been attached to a reference yet.', confirm: 'Discard', cancel: 'Keep choosing', danger: true, onConfirm: guard(discard) });
      return true;
    };
    view.onClose = function () {
      if (!settled) bridge.deleteFile(ev.file);
      pdfBusy = false;
      root.setTimeout(guard(nextPdf), 0);
    };
    if (matchId === null) show(''); else results.appendChild(h('p.note-line', 'Search to choose another reference.'));
    push(view);
  }

  // =====================================================================
  // Reference page
  // =====================================================================

  var SOURCE_TEXT = { pubmed: 'from PubMed', bibtex: 'from a BibTeX file', ris: 'from an RIS file', endnote: 'from an EndNote file', csl: 'from a CSL-JSON file', doi: 'by DOI lookup', pdf: 'from a PDF', link: 'from a shared link', manual: 'by hand' };

  function openDetail(id) {
    var body = h('div.detail');
    var actions = [
      D.iconButton('edit', 'Edit', guard(function () { openEdit(id, null); })),
      D.iconButton('share', 'Share', guard(function () { var r = S.get(id); if (r) openShare(r); })),
      D.iconButton('more', 'More', guard(function () { var r = S.get(id); if (r) openMore(r); }))];
    var view = frame('', actions, body);
    view.refId = id;
    track('open', S.get(id));
    view.onShow = guard(render);

    function render() {
      var r = S.get(id);
      if (!r) { if (top() === view) pop(); return; }
      D.clear(body);
      body.appendChild(h('p.d-type', M.TYPE_LABEL[r.type] || 'Reference'));
      body.appendChild(h('h1.d-title.selectable', { 'class': retractedRef(r) ? 'is-retracted' : '' }, r.title || 'Untitled'));
      var names = r.authors.length ? r.authors : r.editors;
      if (names.length) body.appendChild(authorsNode(names, !r.authors.length));
      var src = sourceNode(r, 'p.d-source.selectable', true);
      if (src.firstChild) body.appendChild(src);
      if (r.type === 'chapter' && r.authors.length && r.editors.length) {
        body.appendChild(h('p.d-source', 'Edited by ' + r.editors.slice(0, 4).map(displayName).join(', ') + (r.editors.length > 4 ? ' and others' : '')));
      }
      var notes = noticesNode(r);
      if (notes) body.insertBefore(notes, body.firstChild);
      body.appendChild(pdfNode(r));
      // (the Simple version: the paper, its PDF, its abstract and your note; no AI, no citations, no keywords)
      if (!simple()) body.appendChild(h('div.d-tools',
        h('button.btn.btn-outline', { type: 'button', onclick: guard(function () { openSummary(id); }) }, icon('sparkle', 18), 'Summarize'),
        (r.doi || r.pmid) ? h('button.btn.btn-outline', { type: 'button', onclick: guard(function () { openCitations(S.get(id), 'references'); }) }, 'References') : null,
        (r.doi || r.pmid) ? h('button.btn.btn-outline', { type: 'button', onclick: guard(function () { openCitations(S.get(id), 'citations'); }) }, 'Cited by') : null));
      var ids = idsNode(r);
      if (ids) body.appendChild(ids);
      if (r.abstract) {
        body.appendChild(h('div.d-abstract.selectable', r.abstract.split(/\n+/).map(function (p) { return h('p', p); })));
      }
      if (!simple()) body.appendChild(h('div.d-tags', r.tags.map(function (t) {
        return h('button.tag', { type: 'button', onclick: guard(function () { showRoot('folders'); if (roots.folders.showTag) roots.folders.showTag(t); }) }, t);
      }), h('button.tag.tag-add', { type: 'button', onclick: guard(function () { suggestTags(id, false); }) }, icon('plus', 16), 'Suggest keywords')));
      body.appendChild(noteNode(r));
      var foot = 'Added ' + U.formatDay(r.added);
      if (SOURCE_TEXT[r.source]) foot += ' ' + SOURCE_TEXT[r.source];
      body.appendChild(h('p.d-foot', foot));
    }

    /** Its published version taken: this page shows it (or the paper it joined). */
    function take(pub) {
      mergePublished(id, pub, function (kept) {
        if (top() !== view) return;
        if (kept === id) render(); else { pop(); openDetail(kept); }
      });
    }
    function noticesNode(r) {
      var list = (r.notices || []).slice(), rec = TESS.records && TESS.records.isPreprint(r) ? TESS.records.known(r) : null;
      if (rec && rec.published && rec.published.doi && !list.some(function (n) { return n.type === 'published'; })) list.push({ type: 'published', doi: rec.published.doi });
      if (!list.length) return null;
      var box = h('div.d-notices');
      list.forEach(function (n) {
        if (n.type === 'published') {
          if (!TESS.records.isPreprint(r)) return;
          box.appendChild(h('div.notice.is-info',
            h('p', h('b', 'This preprint has been published. '), n.doi),
            h('div', h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { getPublished(r, n.doi, take); }) }, 'Get the published version'),
              h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { bridge.openUrl(M.bestUrl({ doi: n.doi })); }) }, 'Open it'))));
          return;
        }
        box.appendChild(h('div.notice', { 'class': n.severe ? 'is-severe' : '' },
          h('p', h('b', n.label + (n.date ? ' (' + n.date + ')' : '') + '. '), n.severe ? 'Check the notice before relying on this paper.' : 'The paper has a published update.'),
          n.doi ? h('div', h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { bridge.openUrl(M.bestUrl({ doi: n.doi })); }) }, 'Read the notice')) : null));
      });
      return box;
    }

    function authorsNode(names, editors) {
      var p = h('p.d-authors.selectable');
      var LIMIT = 12;
      function fill(all) {
        D.clear(p);
        var shown = all ? names : names.slice(0, LIMIT);
        shown.forEach(function (n, i) {
          if (i) p.appendChild(doc.createTextNode(', '));
          p.appendChild(h('button.d-author', { type: 'button', onclick: guard(function () { openAuthor(n, S.get(id)); }) }, displayName(n)));
        });
        if (editors) p.appendChild(doc.createTextNode(names.length > 1 ? ' (editors)' : ' (editor)'));
        if (!all && names.length > LIMIT) {
          p.appendChild(doc.createTextNode(' '));
          p.appendChild(h('button.d-more', { type: 'button', onclick: function () { fill(true); } }, 'and ' + (names.length - LIMIT) + ' more'));
        }
      }
      fill(false);
      return p;
    }

    function pdfNode(r) {
      if (WEB) {
        return (r.doi || r.pmid || r.pmcid || r.url) ? h('div.pdf-box', h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () { getPdf(id, []); }) }, icon('open', 20), 'Open the PDF online')) : null;
      }
      if (!r.pdf) {
        return h('div.pdf-box',
          (r.doi || r.pmid || r.pmcid || r.url) ? h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () { getPdf(id, []); }) }, icon('import', 20), 'Find PDF online') : null,
          h('button.btn.btn-outline.btn-block.pdf-attach', { type: 'button', onclick: guard(function () { bridge.pickPdf(String(id)); }) }, icon('file', 20), 'Attach a PDF from this phone'));
      }
      return h('div.pdf-box',
        h('button.btn.btn-primary.btn-block.pdf-open', { type: 'button', onclick: guard(function () { openOrRefind(id); }) }, icon('file', 20), 'Open PDF', h('span.pdf-size', U.formatBytes(r.pdfSize))),
        h('div.pdf-actions',
          h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { bridge.sharePdf(r.pdf, M.pdfDisplayName(r)); }) }, 'Share'),
          h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { bridge.pickPdf(String(id)); }) }, 'Replace'),
          h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () {
            D.dialog({ title: 'Remove the PDF?', body: 'The file is deleted from Tesseract. The reference stays.', confirm: 'Remove', danger: true, onConfirm: guard(function () {
              var old = S.setPdf(id, '', '', 0);
              if (old) bridge.deleteFile(old);
              render();
              refreshLibrary(false);
              D.toast('PDF removed');
            }) });
          }) }, 'Remove')));
    }

    function idsNode(r) {
      var rows = [];
      function add(key, value, url) {
        rows.push(h('button.id-row', { type: 'button', onclick: guard(function () { bridge.openUrl(url); }) },
          h('span.id-key', key), h('span.id-val', value), icon('open', 18)));
      }
      if (r.doi) add('DOI', r.doi, M.bestUrl({ doi: r.doi }));
      if (r.pmid) add('PubMed', r.pmid, 'https://pubmed.ncbi.nlm.nih.gov/' + r.pmid + '/');
      if (r.pmcid) add('PMC', r.pmcid, 'https://pmc.ncbi.nlm.nih.gov/articles/' + r.pmcid + '/');
      if (r.url) add('Link', r.url.replace(/^https?:\/\/(www\.)?/, ''), r.url);
      return rows.length ? h('div.ids', rows) : null;
    }

    function noteNode(r) {
      function edit() {
        var area = h('textarea.input.is-serif', { rows: '6', 'aria-label': 'Your note' });
        area.value = r.notes;
        var entry = D.sheet({ title: 'Your note' }, h('div.sheet-pad', area,
          h('div.sheet-buttons',
            h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
            h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
              patchRef(id, function (fresh) { fresh.notes = U.clean(area.value); });
              entry.close();
              render();
              D.toast('Note saved');
            }) }, 'Save note'))));
        root.setTimeout(function () { area.focus(); }, 250);
      }
      if (!r.notes) return h('div.d-note', h('button.btn.btn-quiet', { type: 'button', onclick: guard(edit) }, 'Add a note'));
      return h('div.d-note.has-note', h('p.d-note-text.selectable', r.notes), h('button.btn.btn-quiet', { type: 'button', onclick: guard(edit) }, 'Edit note'));
    }

    push(view);
    if (top() === view) offerPublished(S.get(id), function () { return top() === view; }, take);
  }

  function openShare(r) { openShareSheet(null, r, {}); }

  function openMore(r) {
    var url = M.bestUrl(r);
    D.actionSheet('', [
      url ? { icon: 'open', label: 'Open the article page', hint: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48), action: guard(function () { bridge.openUrl(url); }) } : null,
      { icon: 'trash', label: 'Delete reference', danger: true, action: guard(function () {
        var until = heldUntil(r);
        if (until) { D.toast(heldText(until)); return; }
        D.dialog({
          title: 'Delete this reference?', danger: true, confirm: 'Delete',
          body: r.pdf ? 'The reference and its PDF are removed from Tesseract. This cannot be undone.' : 'The reference is removed from Tesseract. This cannot be undone.',
          onConfirm: guard(function () {
            lowerInPublic([r]);
            var file = S.remove(r.id);
            if (file) bridge.deleteFile(file);
            pop();
            refreshLibrary(false);
            D.toast('Reference deleted');
          })
        });
      }) }
    ]);
  }

  // =====================================================================
  // Editing
  // =====================================================================

  var CONTAINER_LABEL = { article: 'Journal', preprint: 'Preprint server or journal', chapter: 'Book title', conference: 'Conference or proceedings', web: 'Website', misc: 'Published in' };
  var PUBLISHER_LABEL = { thesis: 'University', report: 'Institution' };

  /**
   * The AI's keywords for a paper whose form was left before they came: a box with the paper (title, authors, journal,
   * year) and the Concepts and keywords the AI chose, all on and marked; Save gives the ticked ones to the paper. Only
   * what the paper has not yet is offered; nothing new: no box.
   */
  function offerAiKeywords(id, got) {
    var r = S.get(id);
    if (!r || demo || simple()) return;
    function same(a, b) { return U.fold(a) === U.fold(b); }
    function has(t) { return (r.tags || []).some(function (x) { return same(x, t); }); }
    var items = [];   // { word, concept (name, if it came as a Concept), join (the Concept's name joins it), on }
    (got.keywords || []).forEach(function (k) { if (!has(k) && !items.some(function (it) { return same(it.word, k); })) items.push({ word: k, on: true }); });
    var cs = S.concepts();
    (got.concepts || []).forEach(function (name) {
      var c = cs.filter(function (x) { return x && same(x.name, name); })[0];
      if (!c || (c.words || []).some(has)) return;   // the paper is in it already
      if (items.some(function (it) { return (c.words || []).some(function (w) { return same(w, it.word); }); })) return;
      var own = (c.words || []).filter(function (w) { return same(w, c.name); })[0];
      items.push({ word: own || c.name, concept: c.name, join: !own, on: true });
    });
    if (!items.length) return;
    function open() {
      r = S.get(id);
      if (!r) return;
      var entry = null;
      var concepts = h('div.label-cloud.concept-cloud'), words = h('div.label-cloud.org-cloud');
      function draw() {
        D.clear(concepts); D.clear(words);
        items.forEach(function (it) {
          var tap = function () { it.on = !it.on; draw(); };
          if (it.concept) concepts.appendChild(h('button.label-chip.concept-chip.is-ai', { type: 'button', 'class': it.on ? 'is-on' : '', 'aria-pressed': it.on ? 'true' : 'false', style: '--c:' + labelColour(it.concept), onclick: tap },
            h('span.concept-name', it.concept)));
          else words.appendChild(h('button.label-chip.is-ai', { type: 'button', 'class': it.on ? 'is-on' : '', 'aria-pressed': it.on ? 'true' : 'false', style: '--c:' + labelColour(it.word), onclick: tap }, it.word));
        });
      }
      draw();
      function done(save) {
        var chosen = save ? items.filter(function (it) { return it.on; }) : [];
        entry.close();
        // every keyword offered is noted with the paper, with which were added and which turned down
        track('keywords', r, { via: { o: items.map(function (it) { return it.word; }), a: chosen.map(function (it) { return it.word; }),
          x: items.filter(function (it) { return chosen.indexOf(it) < 0; }).map(function (it) { return it.word; }) } });
        if (!chosen.length) return;
        patchRef(id, function (fresh) { fresh.tags = (fresh.tags || []).concat(chosen.map(function (it) { return it.word; }).filter(function (w) { return !(fresh.tags || []).some(function (x) { return same(x, w); }); })); });
        // a Concept chosen by name, with no keyword of its name: the name joins its keywords
        var joins = chosen.filter(function (it) { return it.join; });
        if (joins.length) S.setConcepts(S.concepts().map(function (c) {
          var it = joins.filter(function (j) { return same(j.concept, c.name); })[0];
          return it && !(c.words || []).some(function (w) { return same(w, it.word); }) ? { name: c.name, words: (c.words || []).concat([it.word]) } : c;
        }));
        refreshLibrary(false);
        if (roots.folders && roots.folders.render) roots.folders.render();
        D.toast(chosen.length === 1 ? '1 keyword saved' : chosen.length + ' keywords saved');
      }
      var by = (r.authors || []).slice(0, 3).join('; ') + ((r.authors || []).length > 3 ? ' et al.' : '');
      var where = [r.journal, r.year].filter(Boolean).join(', ');
      var hasC = items.some(function (it) { return it.concept; }), hasK = items.some(function (it) { return !it.concept; });
      entry = D.sheet({ title: 'AI keywords' }, h('div.sheet-pad.ai-offer',
        h('p.ai-offer-title', r.title || ''),
        by ? h('p.ai-offer-meta', by) : null,
        where ? h('p.ai-offer-meta', where) : null,
        hasC ? h('div.field', h('span.field-label', 'Concepts'), concepts) : null,
        hasK ? h('div.field', h('span.field-label', 'Keywords'), words) : null,
        h('div.sheet-buttons',
          h('button.btn.btn-quiet', { type: 'button', onclick: guard(function () { done(false); }) }, 'Not now'),
          h('button.btn.btn-primary', { type: 'button', onclick: guard(function () { done(true); }) }, 'Save'))));
    }
    // something else open just now (a box, a dialog): it waits, with a word that it is ready
    if (D.hasOverlay()) D.toast('AI keywords are ready', 'Review', guard(open));
    else open();
  }

  function openEdit(id, preset, after) {
    var existing = id !== null ? S.get(id) : null;
    if (id !== null && !existing) { D.toast('That reference no longer exists.'); return; }
    var r = existing || M.normalizeRef(preset || {});
    if (!existing && preset && preset.type) r.type = preset.type;
    var dirty = false, inputs = {};
    function touch() { dirty = true; }

    function text(key, label, opts) {
      opts = opts || {};
      var input = opts.rows
        ? h('textarea.input', { rows: String(opts.rows), 'class': opts.cls || (opts.serif ? 'is-serif' : ''), oninput: touch, autocapitalize: opts.caps || 'sentences', spellcheck: opts.spell ? 'true' : 'false' })
        : h('input.input', { type: 'text', inputmode: opts.mode || 'text', oninput: touch, autocapitalize: opts.caps || 'sentences', autocomplete: 'off', spellcheck: 'false' });
      var v = r[key];
      input.value = Array.isArray(v) ? v.join(opts.join || '\n') : (v === null || v === undefined ? '' : String(v));
      inputs[key] = input;
      var labelEl = h('span.field-label', label);
      input.labelEl = labelEl;
      return h('label.field', labelEl, input, opts.hint ? h('span.field-hint', opts.hint) : null);
    }

    // the Concepts first, as chips (a Concept tapped opens its keywords in a list under it, each ticked if the paper has
    // it), then the keywords that are in no Concept as chips (tap to give the paper one or take it off; the paper's own,
    // and the ones the AI chose, are there too) and New keyword at the end. The ones the paper has come first (in the order of when the
    // form opened, so a chip tapped stays where it is). The paper gets only keywords: a Concept is for finding.
    var tagCloud = h('div.label-cloud.org-cloud.edit-tag-cloud');
    var paperCloud = h('div.label-cloud.org-cloud.edit-paper-tags');   // the paper's own keywords, first
    var aiBox = h('div.edit-ai', { hidden: true, 'aria-live': 'polite' });
    var aiPicked = {};          // folded names the AI chose: their chips are marked
    var aiConceptWords = {};    // a Concept the AI chose, with no keyword of its name: its name as a keyword (joins it on save)
    var conceptCloud = h('div.label-cloud.concept-cloud.edit-concepts');
    var conceptList = S.concepts().filter(function (c) { return c && c.name && (c.words || []).length; });
    var openConcept = null;   // the Concept whose list is open, by name
    function same(a, b) { return U.fold(a) === U.fold(b); }
    function hasTag(t) { return tagList.some(function (x) { return same(x, t); }); }
    var tagList = (r.tags || []).slice();
    var paperField = h('div.field.edit-paper-field', h('span.field-label', 'This paper\u2019s keywords'), paperCloud);
    var firstTags = tagList.slice();   // the paper's keywords when the form opened: first in the chips
    inputs.tags = { value: tagList.join('\n') };   // read by collect()
    function setTags(list) { tagList = list; inputs.tags.value = list.join('\n'); touch(); drawTagCloud(); }
    function toggleTag(t) { setTags(hasTag(t) ? tagList.filter(function (x) { return !same(x, t); }) : tagList.concat([t])); }
    function tagCounts() { var count = {}; S.tagCounts().forEach(function (t) { count[U.fold(t.tag)] = t.count; }); return count; }
    // the paper's Concepts (one or more of its keywords in them) first
    var firstConcepts = conceptList.filter(function (c) { return c.words.some(function (w) { return firstTags.some(function (x) { return same(x, w); }); }); })
      .concat(conceptList.filter(function (c) { return !c.words.some(function (w) { return firstTags.some(function (x) { return same(x, w); }); }); }));
    // a chip tapped: the screen stays where it is
    function stayPut(fn) {
      var sc = form && form.closest('.sheet-body, .view-body, .sheet'), top = sc ? sc.scrollTop : 0;
      fn();
      if (sc) { sc.scrollTop = top; if (root.requestAnimationFrame) root.requestAnimationFrame(function () { sc.scrollTop = top; }); }
    }
    function noFocus(el) { el.addEventListener('mousedown', function (e) { e.preventDefault(); }); return el; }
    function drawConcepts() {
      D.clear(conceptCloud);
      var count = tagCounts();
      firstConcepts.forEach(function (c) {
        var on = c.words.filter(hasTag).length, open = openConcept !== null && same(openConcept, c.name);
        var chip = noFocus(h('button.label-chip.concept-chip', { type: 'button', 'class': (on ? 'is-on' : '') + (aiPicked['@' + U.fold(c.name)] ? ' is-ai' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-expanded': open ? 'true' : 'false',
          style: '--c:' + labelColour(c.name), onclick: function () { stayPut(function () { openConcept = open ? null : c.name; drawConcepts(); }); } },
          h('span.concept-count', String(on || c.words.length)), h('span.concept-name', c.name)));
        conceptCloud.appendChild(chip);
        if (!open) return;
        // under the chip, a full-width row: its keywords, the paper's first (ticked), then the rest by how many papers
        var rows = h('div.concept-drop-list', { role: 'group', 'aria-label': 'Keywords of ' + c.name });
        function n(w) { return count[U.fold(w)] || 0; }
        c.words.slice().sort(function (a, b) { return (hasTag(b) ? 1 : 0) - (hasTag(a) ? 1 : 0) || n(b) - n(a) || (U.fold(a) < U.fold(b) ? -1 : 1); }).forEach(function (w) {
          var box = h('input', { type: 'checkbox' });
          box.checked = hasTag(w);
          box.addEventListener('change', function () { stayPut(function () { setTags(box.checked ? tagList.concat([w]) : tagList.filter(function (x) { return !same(x, w); })); }); });
          rows.appendChild(h('label.concept-drop-row', box, h('span.concept-drop-word', w), n(w) ? h('span.concept-drop-n', String(n(w))) : null));
        });
        // a keyword not in this Concept yet: typed at the bottom; it goes into the Concept and onto the paper
        var input = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
          placeholder: 'Another keyword', 'aria-label': 'Another keyword for ' + c.name });
        var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Add this keyword' }, icon('check', 18));
        var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Clear' }, icon('close', 18));
        [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
        function addTyped() {
          var v = input.value.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
          if (!v) { input.focus(); return; }
          if (!c.words.some(function (w) { return same(w, v); })) {
            c.words = c.words.concat([v]);
            S.setConcepts(S.concepts().map(function (x) { return same(x.name, c.name) ? { name: x.name, words: c.words.slice() } : x; }));
          }
          if (!hasTag(v)) setTags(tagList.concat([v])); else drawTagCloud();
          var again = conceptCloud.querySelector('.concept-drop-add input');
          if (again) again.focus();
        }
        ok.addEventListener('click', guard(addTyped));
        no.addEventListener('click', function () { input.value = ''; input.blur(); });
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(addTyped)(); } else if (e.key === 'Escape') { input.value = ''; input.blur(); } });
        input.addEventListener('focus', function () { keepAboveKeyboard(input); });
        conceptCloud.appendChild(h('div.org-concept-drop.is-in-row', { style: '--c:' + labelColour(c.name) },
          h('p.concept-panel-head', 'Keywords of ', h('b', c.name)), rows, h('span.org-kw-new.concept-drop-add', input, ok, no),
          h('div.org-drop-buttons', h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: function () { stayPut(function () { openConcept = null; drawConcepts(); }); } }, 'Done'))));
      });
    }
    function drawTagCloud() {
      drawConcepts();
      D.clear(tagCloud); D.clear(paperCloud);
      var all = S.tagCounts().map(function (t) { return t.tag; });
      tagList.forEach(function (t) { if (!all.some(function (x) { return same(x, t); })) all.push(t); });
      function first(t) { return firstTags.some(function (x) { return same(x, t); }); }
      // the paper's keywords (when the form opened, and any given to it here by typing or by the AI): first, in their
      // own row; a chip tapped off stays in its place
      var mine = [];
      firstTags.forEach(function (t) { if (!mine.some(function (x) { return same(x, t); })) mine.push(t); });
      // then, after the Concepts, the keywords in no Concept that the paper has not (a keyword in a Concept is found
      // under its Concept)
      var inConcept = {};
      conceptList.forEach(function (c) { c.words.forEach(function (w) { inConcept[U.fold(w)] = 1; }); });
      var rest = all.filter(function (t) { return !first(t) && !inConcept[U.fold(t)]; });
      function chip(t) {
        var on = hasTag(t);
        return noFocus(h('button.label-chip', { type: 'button', 'class': (on ? 'is-on' : '') + (aiPicked[U.fold(t)] ? ' is-ai' : ''), 'aria-pressed': on ? 'true' : 'false', style: '--c:' + labelColour(t),
          onclick: function () { stayPut(function () { toggleTag(t); }); } }, t));
      }
      // a new keyword: typed in place, as the first chip (the tick or Enter gives it to the paper, in its own row)
      var add = inlineAdd('New keyword', 'New keyword', function (v) {
        var twin = all.filter(function (x) { return same(x, v); })[0] || v;
        if (!first(twin)) firstTags.push(twin);
        if (!hasTag(twin)) setTags(tagList.concat([twin])); else drawTagCloud();
      }, 'org-new-kw');
      paperField.hidden = !mine.length;
      if (mine.length) { paperCloud.appendChild(add); mine.forEach(function (t) { paperCloud.appendChild(chip(t)); }); }
      else tagCloud.appendChild(add);
      rest.forEach(function (t) { tagCloud.appendChild(chip(t)); });
      // the paper's own keywords (from where it came from) are not shown as such: they are offered as tags to add
      var offer = U.uniq((r.keywords || []).map(function (k) { return String(k).replace(/\s+/g, ' ').trim(); }).filter(function (k) {
        return k.length > 1 && k.length <= 40 && !all.some(function (x) { return same(x, k); });
      })).slice(0, 12);
      if (offer.length) {
        tagCloud.appendChild(h('p.note-line.kw-offer-label', 'From the paper\u2019s keywords:'));
        offer.forEach(function (k) {
          tagCloud.appendChild(h('button.label-chip.kw-offer', { type: 'button', style: '--c:' + labelColour(k), onclick: function () { firstTags.push(k); setTags(tagList.concat([k])); } }, '+ ' + k));
        });
      }
    }

    var typeSelect = h('select.input', { onchange: function () { touch(); relabel(); } });
    M.TYPES.forEach(function (t) { typeSelect.appendChild(h('option', { value: t.id }, t.label)); });
    typeSelect.value = r.type;
    var error = h('p.form-error', { hidden: true });
    // its stars (priority), small, beside the Title's label: tap one to set it, the same again to take one off
    var stars = existing ? Number(existing.priority) || 0 : 0;
    var starRow = h('span.edit-stars', { role: 'group', 'aria-label': 'Stars' });
    function drawStars() {
      D.clear(starRow);
      [1, 2, 3].forEach(function (i) {
        starRow.appendChild(h('button.edit-star', { type: 'button', 'class': i <= stars ? 'is-on' : '', 'aria-pressed': i <= stars ? 'true' : 'false',
          'aria-label': PRIORITY[i], title: PRIORITY[i], onclick: function () { stars = i === stars ? i - 1 : i; touch(); drawStars(); } },
          icon(i <= stars ? 'star-fill' : 'star', 16)));
      });
    }
    drawStars();
    var titleField = text('title', 'Title', { rows: 3, cls: 'edit-title' });
    titleField.firstChild.appendChild(starRow);
    // (the label names its field, not the first star in it)
    inputs.title.id = 'edit-title-' + Date.now();
    titleField.setAttribute('for', inputs.title.id);

    var form = h('div.form',
      titleField,
      // (the Simple version: no AI, Concepts or keywords here; the paper keeps the keywords it has)
      simple() ? null : aiBox,
      simple() ? null : paperField,
      conceptList.length && !simple() ? h('div.field', h('span.field-label', 'Concepts'), conceptCloud) : null,
      simple() ? null : h('div.field', h('span.field-label', conceptList.length ? 'Keywords in no Concept' : 'Other keywords'), tagCloud),
      h('label.field', h('span.field-label', 'Kind'), typeSelect),
      text('authors', 'Authors', { rows: 3, caps: 'words', hint: 'One per line, family name first: Curie, Marie' }),
      h('div.field-row', text('year', 'Year', { mode: 'numeric' }), text('volume', 'Volume'), text('issue', 'Issue')),
      text('journal', 'Journal'),
      h('div.field-row', text('pages', 'Pages'), text('journalAbbr', 'Journal abbreviation')),
      h('h2.form-section', 'Identifiers'),
      text('doi', 'DOI', { caps: 'none' }),
      h('div.field-row', text('pmid', 'PubMed ID', { mode: 'numeric' }), text('pmcid', 'PMC ID', { caps: 'characters' })),
      text('url', 'Link', { caps: 'none' }),
      h('h2.form-section', 'Publication'),
      h('div.field-row', text('publisher', 'Publisher'), text('place', 'Place')),
      text('editors', 'Editors', { rows: 2, caps: 'words', hint: 'One per line, family name first' }),
      h('div.field-row', text('isbn', 'ISBN', { caps: 'none' }), text('issn', 'ISSN', { caps: 'none' })),
      h('h2.form-section', 'Content'),
      text('abstract', 'Abstract', { rows: 6, spell: true }),
      text('notes', 'Your note', { rows: 3, spell: true }),
      error);

    drawTagCloud();
    dirty = false;

    function relabel() {
      var t = typeSelect.value;
      inputs.journal.labelEl.textContent = CONTAINER_LABEL[t] || 'Series or collection';
      inputs.publisher.labelEl.textContent = PUBLISHER_LABEL[t] || 'Publisher';
    }
    relabel();

    function collect() {
      var raw = { type: typeSelect.value, source: r.source || 'manual', citekey: r.citekey, language: r.language, date: r.date };
      Object.keys(inputs).forEach(function (k) { raw[k] = inputs[k].value; });
      raw.keywords = r.keywords || [];
      raw.tags = inputs.tags.value.split('\n');
      if (raw.tagPending && raw.tagPending.trim()) raw.tags.push(raw.tagPending.trim());   // typed, + not pressed
      delete raw.tagPending;
      raw.authors = inputs.authors.value.split(/\n|;/);
      raw.editors = inputs.editors.value.split(/\n|;/);
      if (existing && String(existing.year || '') === raw.year.trim()) raw.date = existing.date; else raw.date = '';
      var ref = M.normalizeRef(raw);
      ref.type = typeSelect.value;
      return ref;
    }

    function save() {
      var ref = collect();
      if (M.isEmptyRef(ref)) {
        error.textContent = 'Give the reference a title, a DOI or a link.';
        error.hidden = false;
        view.body.scrollTop = view.body.scrollHeight;
        return;
      }
      var savedId = id;
      // a Concept the AI chose by name: its name, kept on the paper, joins the Concept's keywords
      var joinWords = Object.keys(aiConceptWords).filter(function (k) { return (ref.tags || []).some(function (t) { return U.fold(t) === k; }); });
      if (joinWords.length) {
        S.setConcepts(S.concepts().map(function (c) {
          var w = aiConceptWords[U.fold(c.name)];
          if (!w || joinWords.indexOf(U.fold(c.name)) < 0 || (c.words || []).some(function (x) { return U.fold(x) === U.fold(w); })) return c;
          return { name: c.name, words: (c.words || []).concat([w]) };
        }));
      }
      if (existing) {
        S.update(id, ref);
        track('edit', ref);
        if (stars !== (Number(existing.priority) || 0)) { S.setPriority(id, stars); track('star', ref, { stars: stars }); }
      }
      else { savedId = S.insert(ref, { priority: stars }); if (stars) track('star', ref, { stars: stars }); }
      dirty = false;
      pop();
      refreshLibrary(false);
      if (!existing) openDetail(savedId);
      D.toast(existing ? 'Changes saved' : 'Added to your library');
    }

    var view = frame(existing ? 'Edit reference' : 'New reference', null, form,
      h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(save) }, existing ? 'Save changes' : 'Add to library'));
    if (after) view.onClose = after;   // saved or left: back where it was opened from
    view.onBack = function () {
      if (!dirty) return false;
      D.dialog({ title: 'Discard your changes?', confirm: 'Discard', cancel: 'Keep editing', danger: true, body: 'What you typed will be lost.',
        onConfirm: function () { dirty = false; pop(); } });
      return true;
    };
    push(view);
    askAi();
    // a preprint: its published version, when there is one (what you typed is saved first). A new paper is asked about once it is in
    if (existing && top() === view) offerPublished(existing, function () { return top() === view; }, function (pub) {
      view.onClose = null;   // (this page comes back, with the published version)
      if (dirty) save(); else pop();
      if (stack.indexOf(view) >= 0) { view.onClose = after || null; return; }   // (something in it could not be saved)
      mergePublished(id, pub, function (kept) { openEdit(kept, null, after); });
    });

    // every AI service set up is asked at once which of your keywords and Concepts (by name) fit this paper; the
    // ones they choose are switched on as they come back, and marked
    function askAi() {
      if (!existing || demo || simple() || !T.configured() || !T.matchLabels || !r.title) return;
      var kw = S.tagCounts().map(function (t) { return t.tag; }).slice(0, 400);
      var cn = conceptList.map(function (c) { return c.name; });
      if (!kw.length && !cn.length) return;
      var ready = T.chain(), state = {};
      var bar = h('span.edit-ai-fill'), line = h('span.edit-ai-line');
      aiBox.appendChild(h('div.edit-ai-bar', { role: 'progressbar', 'aria-label': 'AI choosing keywords' }, bar));
      aiBox.appendChild(line);
      aiBox.hidden = false;
      function show() {
        var done = ready.filter(function (p) { return /answered|failed/.test(state[p.id] || ''); }).length;
        var combining = Object.keys(state).some(function (k) { return state[k] === 'combining'; });
        var part = ready.length ? (done / ready.length) * (ready.length > 1 ? 0.85 : 1) : 0;
        if (combining) part = 0.92;
        bar.style.width = Math.max(6, Math.round(part * 100)) + '%';
        line.textContent = combining ? 'Combining the answers\u2026' : 'Asking ' + ready.map(function (p) { return p.name; }).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' (' + done + ' of ' + ready.length + ')';
      }
      show();
      T.matchLabels(r, kw, cn, guard(function (ev) { state[ev.id] = ev.combining && ev.state === 'failed' ? 'answered' : ev.state; if (form.isConnected) show(); }), guard(function (err, got) {
        // the form left (saved or not) before the answer came: the answer is offered in a box of its own
        if (!form.isConnected) { if (!err) offerAiKeywords(id, got); return; }
        if (err) { line.textContent = 'No AI answer: ' + err.message; bar.style.width = '0'; aiBox.classList.add('is-failed'); return; }
        var add = [];
        got.keywords.forEach(function (k) { aiPicked[U.fold(k)] = true; if (!hasTag(k)) add.push(k); });
        got.concepts.forEach(function (name) {
          var c = conceptList.filter(function (x) { return same(x.name, name); })[0];
          if (!c) return;
          aiPicked['@' + U.fold(c.name)] = true;
          if (c.words.some(hasTag) || add.some(function (a) { return c.words.some(function (w) { return same(w, a); }); })) return;   // already in it
          var own = c.words.filter(function (w) { return same(w, c.name); })[0];
          if (own) { add.push(own); return; }
          // no keyword of its name: the name itself, which joins the Concept when saved
          aiConceptWords[U.fold(c.name)] = c.name;
          add.push(c.name);
        });
        add.forEach(function (k) { aiPicked[U.fold(k)] = true; if (!firstTags.some(function (x) { return same(x, k); })) firstTags.push(k); });
        bar.style.width = '100%';
        var n = got.keywords.length + got.concepts.length;
        line.textContent = n ? 'AI chose ' + n + ' (marked)' : 'AI found nothing more to add';
        aiBox.classList.add('is-done');
        if (add.length) stayPut(function () { setTags(tagList.concat(add.filter(function (k, i) { return add.indexOf(k) === i && !hasTag(k); }))); });
        else drawTagCloud();
      }));
    }
  }

  // =====================================================================
  // Library tools, help
  // =====================================================================

  function exportLibrary(kind) {
    var refs = S.all({});
    if (!refs.length) { D.toast('Your library is empty.'); return; }
    var day = U.isoDay(Date.now());
    if (kind === 'bib') bridge.saveText('tesseract-library-' + day + '.bib', 'application/x-bibtex', X.libraryToBibtex(refs));
    else if (kind === 'enw') bridge.saveText('tesseract-library-' + day + '.enw', 'application/x-endnote-refer', X.libraryToEndnote(refs));
    else if (kind === 'csl') bridge.saveText('tesseract-library-' + day + '.json', 'application/vnd.citationstyles.csl+json', X.libraryToCsl(refs));
    else bridge.saveText('tesseract-library-' + day + '.ris', 'application/x-research-info-systems', X.libraryToRis(refs));
  }

  // =====================================================================
  // Reading network (three-stripe menu): whom to read and which keywords you may be missing
  // =====================================================================

  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(name, attrs) {
    var el = doc.createElementNS(SVGNS, name);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  /**
   * The authors you read and those they write with (from the papers in this library), drawn as a graph pruned to the
   * strongest links; who else to read; keywords the papers carry that you do not have, and papers that mention one of
   * your keywords without having it.
   */
  // the last deep scan (while the app is open): { refs, anchors, readIds, inst, from, at, scanned, missed }
  var deepScan = null;
  // the reading network as you left it, kept on this phone or computer only (in the library's own settings, never in a
  // backup or the account copy): the deep scan's papers, which graph was shown and which of its networks
  var NET_STATE = 'reading_net_state';
  // the network chosen for the Public library: its authors (name, place, size, colour, read) and links, as drawn here;
  // kept on this device only (as the state above)
  var PUBLIC_NET = 'public_network';
  function netOf(part, g) {
    return { at: Date.now(), most: g.most || 1,
      nodes: part.nodes.map(function (d) { return { key: d.key, name: d.name, label: d.label, x: d.x, y: d.y, r: d.r, step: d.step, read: !!d.read }; }),
      links: part.links.map(function (l) { return { a: l.a, b: l.b, n: l.n }; }), box: part.box };
  }
  function publicNet() { try { var o = JSON.parse(S.getMeta(PUBLIC_NET, '') || 'null'); return o && Array.isArray(o.nodes) && o.nodes.length ? o : null; } catch (e) { return null; } }
  function isDefault(part) {
    var n = publicNet();
    if (!n || !part || n.nodes.length !== part.nodes.length) return false;
    var keys = {};
    n.nodes.forEach(function (d) { keys[d.key] = 1; });
    return part.nodes.every(function (d) { return keys[d.key]; });
  }
  // A deep scan keeps no papers: only the authors (name, institution) and who wrote with whom, as anonymous groups of
  // authors (one per paper, with an opaque tag so a later scan does not count the same group twice). Nothing of it goes
  // into a library. Kept on the device as { people: { OpenAlex id: name }, teams: [[ids], ...], tags: [...], ... }.
  function packScan(sc) {
    var people = {};
    var teams = sc.refs.map(function (r) { r.authorIds.forEach(function (id, i) { if (id && !people[id]) people[id] = r.authors[i]; }); return r.authorIds; });
    return { people: people, teams: teams, tags: sc.refs.map(function (r) { return r.id; }), anchors: sc.anchors, readIds: sc.readIds, inst: sc.inst,
      from: sc.from, at: sc.at, scanned: sc.scanned, missed: sc.missed, rounds: sc.rounds };
  }
  function unpackScan(p) {
    if (!p || !Array.isArray(p.teams)) return null;
    var people = p.people || {};
    return { refs: p.teams.map(function (ids, i) { return { id: (p.tags && p.tags[i]) || 't' + i, authorIds: ids, authors: ids.map(function (id) { return people[id] || ''; }) }; }),
      anchors: p.anchors || [], readIds: p.readIds || [], inst: p.inst || {}, from: p.from, at: p.at, scanned: p.scanned, missed: p.missed, rounds: p.rounds };
  }
  /** An opaque tag for a paper (not its id): enough to tell two groups apart, nothing to find the paper by. */
  function teamTag(id) { var x = 5381; id = String(id); for (var i = 0; i < id.length; i++) x = ((x << 5) + x + id.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }
  function loadNetState() {
    try { var o = JSON.parse(S.getMeta(NET_STATE, '') || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }

  /**
   * seed: a person (from their profile: { name, orcid, oaId }): their network instead of your library's, a deep scan
   * from them (their papers of the last ten years and everyone they wrote them with, from OpenAlex), to scan further
   * from as often as you like. It is not kept, and your own deep scan stays as it was.
   */
  function openReadingNetwork(seed, host) {
    // host: drawn in place there (My network's Graph subtab), not as a screen of its own
    seed = seed && seed.name ? seed : null;
    if (seed) host = null;
    var R = TESS.reading;
    var kept = seed ? null : loadNetState();
    if (!seed && !deepScan && kept && kept.scan) deepScan = unpackScan(kept.scan);
    var ownScan = deepScan;
    if (seed) deepScan = null;
    var mode = seed ? 'deep' : deepScan && kept && kept.mode === 'deep' ? 'deep' : deepScan && !kept ? 'deep' : 'library';
    function saveNetState() {
      if (seed) return;   // (a person's network is not kept)
      try { S.setMeta(NET_STATE, JSON.stringify({ scan: deepScan ? packScan(deepScan) : null, mode: mode, part: partAt })); } catch (e) { /* too large to keep: the next visit starts afresh */ }
    }
    var body = h('div.reading');
    var view = host ? {} : frame(seed ? 'Network of ' + seed.name : 'Reading network', null, body);
    // (a person's network shown: your own deep scan back when it closes)
    if (seed) view.onClose = function () { deepScan = ownScan; };
    if (host) host.appendChild(body); else push(view);
    function mine() {
      var ks = S.tagCounts().map(function (t) { return t.tag; });
      return ks;
    }
    function own() { return !(visit && S === visit.store); }
    function render() {
      D.clear(body);
      var refs = S.readingRefs ? S.readingRefs() : S.all().map(function (r) {
        return { id: r.id, authors: r.authors || [], tags: r.tags || [], keywords: r.keywords || [], title: r.title || '', abstract: r.abstract || '' };
      });
      if (seed && !deepScan) { body.appendChild(h('p.sheet-note.reading-empty', 'Scanning the network of ' + seed.name + ' on OpenAlex\u2026')); return; }
      if (!refs.length && !seed) { body.appendChild(h('p.sheet-note.reading-empty', 'Add papers to your library to see your reading network.')); return; }
      var reading = S.follows().filter(function (f) { return f.kind === 'author'; }).map(function (f) { return f.label; });
      var lib = R.authors(refs, reading), K = R.keywords(refs, mine().filter(function (k) { return !G.isStatus || !G.isStatus(k); }));
      lastLib = lib;
      var deep = mode === 'deep' && deepScan;
      var A = deep ? R.authors(deepScan.refs, [], { readIds: deepScan.readIds, anchors: deepScan.anchors, inst: deepScan.inst, graphRead: 30, graphSuggest: 24 }) : lib;
      where = deep ? ' since ' + deepScan.from : ' in your library';
      if (deep) body.appendChild(h('p.sheet-note.reading-sum', 'Deep scan of ' + plural(deepScan.scanned, 'author') + ' (OpenAlex): ' +
        plural(A.papers, 'paper') + ' since ' + deepScan.from + ', ' + plural(A.authors, 'author') + '.' + (deepScan.missed ? ' ' + plural(deepScan.missed, 'author') + ' not found.' : '')));
      else body.appendChild(h('p.sheet-note.reading-sum', plural(A.papers, 'paper') + ', ' + plural(A.authors, 'author') + '. ' +
        (reading.length ? 'You read ' + plural(reading.length, 'author') + '; ' + A.read.length + ' of them ' + (A.read.length === 1 ? 'is' : 'are') + ' in these papers.' : 'You read no authors yet.')));

      body.appendChild(h('h2.section-title', 'Graph'));
      body.appendChild(h('div.rg-mode',
        deepScan && !seed ? h('div.rg-seg', { role: 'tablist' },
          h('button.rg-seg-btn', { type: 'button', role: 'tab', 'aria-selected': deep ? 'false' : 'true', onclick: guard(function () { if (mode !== 'library') { mode = 'library'; partAt = 0; saveNetState(); render(); } }) }, 'Your library'),
          h('button.rg-seg-btn', { type: 'button', role: 'tab', 'aria-selected': deep ? 'true' : 'false', onclick: guard(function () { if (mode !== 'deep') { mode = 'deep'; partAt = 0; saveNetState(); render(); } }) }, 'Deep scan')) : null,
        // on the deep scan's graph: scan further from it (its most connected authors not scanned yet), adding to it, as
        // many times as you like; on your library's: a deep scan from your library
        h('button.btn.btn-quiet.rg-deep', { type: 'button', onclick: guard(function () { if (deep) askDeepScan(lib, null, A); else askDeepScan(lib); }) }, icon('search', 16),
          deep ? 'Scan further' : deepScan ? 'New deep scan' : 'Deep scan')));
      lastShown = deep ? A : null;
      body.appendChild(drawGraph(A.graph));
      var most = A.graph.nodes.reduce(function (m, d) { return Math.max(m, d.degree); }, 0);
      var together = A.graph.most;
      body.appendChild(h('div.reading-legend',
        h('span.reading-legend-row', h('span', 'Co-authors'), h('span', '1'), h('span.reading-ramp', [0, 1, 2, 3, 4].map(function (i) { return h('span.rg-swatch.rg-step' + i); })),
          most ? h('span', String(most)) : null),
        together ? h('span.reading-legend-row', h('span', 'Papers together'), h('span', '1'), h('span.reading-ramp', (together > 1 ? [0, 1, 2, 3, 4] : [2]).map(function (i) { return h('span.rg-eswatch.rg-e' + i); })),
          together > 1 ? String(together) : '') : null,
        h('span.reading-legend-row', h('span.reading-key'), 'You read', h('span.reading-key.is-new'), A.fallback ? 'Most papers' : 'To read'),
        A.graph.clusters > 1 && A.graph.clusters < A.graph.nodes.length ? h('span.reading-legend-note', plural(A.graph.clusters, 'group') + ' who write together, each round a circle of its own (modularity)') : null,
        h('span.help-note.reading-legend-note', 'Tap an author for their full name and affiliation')));

      body.appendChild(h('h2.section-title', A.fallback ? 'Authors with the most papers here' : 'Authors to read'));
      if (A.fallback) body.appendChild(h('p.sheet-note', reading.length ? 'None of the authors you read is in this library yet.' : 'Read an author to see who writes with them.'));
      if (!A.suggest.length) body.appendChild(h('p.sheet-note', 'No suggestions yet.'));
      A.suggest.slice(0, 25).forEach(function (p) {
        var hint = (p.with.length ? 'With ' + p.with.slice(0, 3).map(displayName).join(', ') + (p.with.length > 3 ? ' and ' + (p.with.length - 3) + ' more' : '') + ' \u2013 ' : '') +
          plural(p.papers, 'paper') + where + (p.inst ? ' \u2013 ' + p.inst : '');
        body.appendChild(row('person', displayName(p.name), hint, function () { openAuthorFrom(p); }));
      });
      if (A.read.length) {
        body.appendChild(h('h2.section-title', 'Authors you read'));
        A.read.forEach(function (p) { body.appendChild(row('person', displayName(p.name), plural(p.papers, 'paper') + where, function () { openAuthorFrom(p); })); });
      }

      if (seed) return;   // (a person's network: the rest is about your library)
      body.appendChild(h('h2.section-title', 'Keywords you may be missing'));
      if (!K.missing.length) body.appendChild(h('p.sheet-note', 'None found: your keywords cover the papers\u2019 own.'));
      else body.appendChild(h('p.sheet-note', 'Words in your papers\u2019 keywords or titles that are not among your keywords.'));
      K.missing.forEach(function (m) {
        body.appendChild(row('tag', m.name, plural(m.papers, 'paper') + (m.from === 'titles' ? ', in titles' : ''), function () { offerKeyword(m.name, m.ids, true); }));
      });

      body.appendChild(h('h2.section-title', 'Papers missing your keywords'));
      if (!K.gaps.length) body.appendChild(h('p.help-note.sheet-note', 'Every paper that mentions one of your keywords has it.'));
      else body.appendChild(h('p.help-note.sheet-note', 'They mention the keyword in the title, abstract or keywords, but do not have it.'));
      K.gaps.forEach(function (g) {
        body.appendChild(row('tag', g.name, plural(g.ids.length, 'paper') + ' without it', function () { offerKeyword(g.name, g.ids, false); }));
      });
    }
    function row(ic, label, hint, action) {
      return h('button.tool', { type: 'button', onclick: guard(action) },
        icon(ic), h('span.tool-text', h('span.tool-label', label), hint ? h('span.tool-hint', hint) : null));
    }
    var where = ' in your library', lastLib = null, lastShown = null;
    // the author is found online through one of their papers here, so namesakes are left out (a deep scan knows them)
    function openAuthorFrom(p) {
      if (p.oaId) { openPerson({ id: p.oaId, name: displayName(p.name), orcid: '', institution: p.inst || '', works: 0, topics: [] }, null); return; }
      openAuthor(p.name, p.ids.length ? S.get(p.ids[0]) : null);
    }
    /**
     * Deep scan: the most connected authors in your library and the authors you read, their papers of the last years
     * from OpenAlex with all their co-authors, and the graph from those instead of your library alone.
     */
    /**
     * deepA: the deep scan's graph shown (Scan further: its most connected authors not scanned yet). On the deep scan's
     * graph, a scan (further, or of one network) adds to it, over the same years, as many times as you like.
     */
    function askDeepScan(lib, subset, deepA) {
      var st = { n: 20, years: 10 };
      var further = !!(deepScan && mode === 'deep');
      var anchored = {};
      if (further) (deepScan.anchors || []).forEach(function (id) { anchored[id] = 1; });
      // scanned already: not again
      if (further && subset) subset = subset.filter(function (d) { return !(d.oaId && anchored[d.oaId]); });
      var pool = deepA ? deepA.top.filter(function (p) { return p.oaId && !anchored[p.oaId]; }) : null;
      if ((subset && !subset.length) || (pool && !pool.length)) { D.toast('Every author here has been scanned already'); return; }
      function choices(key, list, label) {
        var row = h('div.chip-wrap.flush');
        function sync() { Array.prototype.forEach.call(row.children, function (c) { c.classList.toggle('is-on', Number(c.getAttribute('data-v')) === st[key]); }); }
        list.forEach(function (v) { row.appendChild(h('button.chip', { type: 'button', 'data-v': String(v), onclick: function () { st[key] = v; sync(); } }, label(v))); });
        sync();
        return row;
      }
      var reads = S.follows().filter(function (f) { return f.kind === 'author' && /author\.id:(A\d+)/.test(f.oa); });
      // a network chosen above the graph: only its authors (at most 50, those with most papers first)
      if (subset) subset = subset.slice().sort(function (a, b) { return (b.read ? 1 : 0) - (a.read ? 1 : 0) || b.papers - a.papers; }).slice(0, 50);
      var entry = D.sheet({ title: subset ? 'Deep scan this network' : pool ? 'Scan further' : 'Deep scan' }, h('div.sheet-pad',
        pool ? h('p.sheet-note.flush', 'The most connected authors of this deep scan not scanned yet (' + plural(pool.length, 'author') + ' left): all their papers since ' + deepScan.from +
          ' and everyone they wrote them with, added to the graph. Scan further again afterwards as often as you like.')
        : subset ? h('p.sheet-note.flush', 'Only the ' + plural(subset.length, 'author') + ' of this network' + (further ? ' not scanned yet' : '') + ': ' +
          subset.slice(0, 6).map(function (d) { return displayName(d.name); }).join(', ') + (subset.length > 6 ? ' and ' + (subset.length - 6) + ' more' : '') +
          '. All their papers of the last years and everyone they wrote them with, from OpenAlex.')
        : h('p.sheet-note.flush', 'The most connected authors in your library' + (reads.length ? ' and the ' + plural(reads.length, 'author') + ' you read' : '') +
          ': all their papers of the last years and everyone they wrote them with, from OpenAlex. The graph is then drawn from those papers.'),
        subset ? null : h('p.read-label.sheet-note.flush', 'Authors'), subset ? null : choices('n', [10, 20, 30, 50], function (v) { return String(v); }),
        // adding to a deep scan: its years
        further ? h('p.sheet-note.flush', 'Added to the deep scan (papers since ' + deepScan.from + ').') : h('p.read-label.sheet-note.flush', 'Years'),
        further ? null : choices('years', [5, 10, 20], function (v) { return 'Last ' + v; }),
        h('p.help-note.sheet-note.flush', 'With many authors this takes a few minutes. A free OpenAlex key (Export and settings) raises the daily allowance.'),
        h('div.sheet-buttons',
          h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
          h('button.btn.btn-primary', { type: 'button', onclick: guard(function () { entry.close(); runDeepScan(lib, reads, st.n, st.years, subset, further ? deepScan : null, pool); }) }, 'Scan'))));
    }
    /** base: the deep scan this one adds to (its years; its papers and authors kept); pool: Scan further's authors. */
    function runDeepScan(lib, reads, n, years, subset, base, pool) {
      var from = base ? base.from : new Date().getFullYear() - years + 1;
      var idOf = function (f) { return /author\.id:(A\d+)/.exec(f.oa)[1]; };
      var todo = [];
      if (pool) {
        // further: the deep scan's most connected authors not scanned yet (their OpenAlex ids known)
        todo = pool.slice(0, n).map(function (p) { return { name: p.name, id: p.oaId }; });
      } else if (subset) {
        // a network's authors: by their OpenAlex id when known (a deep scan, or an author you read), else through a paper
        var readById = {};
        reads.forEach(function (f) { readById[R.personKey(R.libraryName(f.label))] = idOf(f); });
        subset.forEach(function (d) {
          var id = d.oaId || (d.read && readById[d.key]) || '';
          todo.push({ name: d.name, id: id, ref: !id && d.ids && d.ids.length ? S.get(d.ids[0]) : null });
        });
      } else {
        // who: the authors you read (their OpenAlex ids are known), then the most connected in your library
        todo = reads.map(function (f) { return { name: f.label, id: idOf(f), read: true }; });
        var readKeys = {};
        lib.read.forEach(function (p) { readKeys[p.key] = true; });
        lib.top.filter(function (p) { return !readKeys[p.key] && p.degree > 0; }).slice(0, n).forEach(function (p) {
          todo.push({ name: p.name, ref: p.ids.length ? S.get(p.ids[0]) : null });
        });
      }
      var works = {}, inst = {}, anchors = [], missed = 0, stopped = false, finished = false;
      var line = h('p.rg-scan-line', 'Starting\u2026'), fill = h('span.rg-scan-fill'), counter = h('p.rg-scan-count', '');
      var entry = D.sheet({ title: 'Deep scan', onClose: function () { if (!finished) stopped = true; } }, h('div.sheet-pad',
        line, h('div.rg-scan-bar', fill), counter,
        h('div.sheet-buttons', h('button.btn.btn-quiet', { type: 'button', onclick: function () { stopped = true; entry.close(); } }, 'Stop'))));
      function papers() { return Object.keys(works).length; }
      // three authors at a time (OpenAlex answers them side by side; one after another took minutes)
      var nextAt = 0, running = 0, over = 0;
      function launch() {
        while (running < 3 && nextAt < todo.length && !stopped) run(nextAt++);
        if ((stopped || over >= todo.length) && running === 0) finish();
      }
      function run(i) {
        var t = todo[i];
        running++;
        line.textContent = (over + running) + ' of ' + todo.length + ': ' + displayName(t.name);
        function one() { running--; over++; fill.style.width = Math.round(over / todo.length * 100) + '%'; launch(); }
        function scan(id) {
          O.coauthorWorks(id, from, guard(function (res) {
            if (res.works.length) anchors.push(id); else missed++;
            res.works.forEach(function (w) {
              if (!works[w.id]) works[w.id] = w;
              w.authors.forEach(function (a) { if (a.inst && !inst[a.id]) inst[a.id] = a.inst; });
            });
            counter.textContent = plural(papers(), 'paper') + ' so far';
            one();
          }));
        }
        if (t.id) { scan(t.id); return; }
        O.resolveAuthor(t.ref, t.name, guard(function (res) {
          if (res && res.author && res.author.id) scan(res.author.id);
          else { missed++; one(); }
        }));
      }
      function step() { launch(); }
      function finish() {
        if (finished) return;
        finished = true;
        entry.close();
        var refs = Object.keys(works).map(function (k) {
          var w = works[k];
          return { id: teamTag(w.id), authors: w.authors.map(function (a) { return R.libraryName(a.name); }), authorIds: w.authors.map(function (a) { return a.id; }) };
        });
        if (!refs.length) {
          D.dialog({ title: 'Deep scan found nothing', body: missed ? 'OpenAlex could not be reached, or did not know these authors.' : 'Nothing was scanned.', cancel: 'Close' });
          return;
        }
        var added = refs.length;
        if (base) {
          // added to the deep scan before: its papers, scanned authors and institutions kept, the new ones joined
          var have = {};
          base.refs.forEach(function (r) { have[r.id] = 1; });
          added = refs.filter(function (r) { return !have[r.id]; }).length;
          refs = base.refs.concat(refs.filter(function (r) { return !have[r.id]; }));
          anchors = (base.anchors || []).concat(anchors.filter(function (id) { return (base.anchors || []).indexOf(id) < 0; }));
          Object.keys(base.inst || {}).forEach(function (k) { if (!inst[k]) inst[k] = base.inst[k]; });
          missed += base.missed || 0;
        }
        deepScan = { refs: refs, anchors: anchors, readIds: reads.map(function (f) { return /author\.id:(A\d+)/.exec(f.oa)[1]; }), inst: inst, from: from, at: Date.now(),
          scanned: anchors.length, missed: missed, rounds: (base && base.rounds || 1) + (base ? 1 : 0) };
        mode = 'deep'; partAt = 0;
        saveNetState();
        render();
        D.toast(base ? 'Scanned further: ' + plural(added, 'new paper') + ', ' + plural(refs.length, 'paper') + ' in all' + (stopped ? ' (stopped early)' : '')
          : 'Deep scan: ' + plural(refs.length, 'paper') + (stopped ? ' (stopped early)' : ''));
      }
      step(0);
    }
    /** 0..4: the colour step of a link with n papers together, when the most any two wrote together is most. */
    function linkStep(n, most) { return most <= 1 ? 2 : Math.round((n - 1) / (most - 1) * 4); }
    // the piece of the graph shown (kept while the screen is open), and what was found online about each author
    var partAt = (kept && kept.mode === mode && Number(kept.part)) || 0, found = {};   // the network you left on
    /** The graph, one unconnected piece at a time (chosen above it, largest first); two fingers zoom and pan it. */
    function drawGraph(g) {
      var wrap = h('div.reading-graph-wrap');
      // the networks: pieces of linked authors (authors linked to nobody are left out)
      var nets = g.parts.filter(function (p) { return !p.alone; });
      var lone = g.parts.filter(function (p) { return p.alone; }).reduce(function (m, p) { return m + p.nodes.length; }, 0);
      if (!nets.length) { wrap.appendChild(h('p.sheet-note', 'No authors here wrote together yet.')); return wrap; }
      if (partAt >= nets.length) partAt = 0;
      var chips = [];
      if (nets.length > 1 || lone) {
        wrap.appendChild(h('p.rg-parts-note', (nets.length > 1 ? plural(nets.length, 'network') + ', largest first' : '1 network') +
          (lone ? '; ' + plural(lone, 'author') + ' linked to nobody left out' : '')));
      }
      if (nets.length > 1) {
        wrap.appendChild(h('div.rg-parts', { role: 'tablist' }, nets.map(function (p, i) {
          var c = h('button.rg-part', { type: 'button', role: 'tab', onclick: guard(function () { partAt = i; saveNetState(); show(); }) }, plural(p.nodes.length, 'author'));
          chips.push(c);
          return c;
        })));
      }
      var rescan = h('button.btn.btn-quiet.rg-rescan', { type: 'button', onclick: guard(function () { askDeepScan(lastLib, nets[partAt].nodes); }) });
      var box = h('div.reading-graph');
      var fitBtn = h('button.rg-fit', { type: 'button', hidden: true }, 'Fit');
      wrap.appendChild(h('div.reading-graph-frame', box, fitBtn, h('span.help-note.rg-hint', 'Two fingers: zoom and move')));
      // one network: the Deep scan button above already scans it
      if (nets.length > 1) wrap.appendChild(rescan);
      // this network as the Public library's (its graph button there shows it in place of the chips)
      var useBtn = h('button.btn.btn-quiet.rg-use', { type: 'button', onclick: guard(function () {
        var part = nets[partAt];
        if (isDefault(part)) { S.setMeta(PUBLIC_NET, ''); paintUse(); D.toast('No network in the Public library'); return; }
        S.setMeta(PUBLIC_NET, JSON.stringify(netOf(part, g)));
        paintUse();
        D.toast('This network is in the Public library: its graph button, beside the search');
      }) });
      function paintUse() {
        if (!useBtn) return;
        var on = isDefault(nets[partAt]);
        D.clear(useBtn);
        useBtn.appendChild(icon(on ? 'check' : 'network', 16));
        useBtn.appendChild(doc.createTextNode(on ? 'The Public library\u2019s network (tap to remove)' : 'Use this network in the Public library'));
        useBtn.classList.toggle('is-on', on);
      }
      wrap.appendChild(useBtn);
      var svg = null, vb = null, fit = null, lastGesture = 0, sel = null;
      function r1(v) { return Math.round(v * 10) / 10; }
      var nodeEls = [], linkEls = [];
      function setVB(v) {
        vb = v;
        svg.setAttribute('viewBox', [v.x, v.y, v.w, v.w].map(r1).join(' '));
        // zoomed in or out, dots, labels and lines keep their size on the screen
        var z = v.w / fit.w;
        nodeEls.forEach(function (n) { n.el.setAttribute('transform', 'translate(' + n.d.x + ' ' + n.d.y + ') scale(' + z.toFixed(4) + ')'); });
        linkEls.forEach(function (l) { l.el.setAttribute('stroke-width', (l.w * z).toFixed(2)); });
        fitBtn.hidden = Math.abs(v.w - fit.w) < 0.5 && Math.abs(v.x - fit.x) < 0.5 && Math.abs(v.y - fit.y) < 0.5;
      }
      fitBtn.addEventListener('click', guard(function () { setVB({ x: fit.x, y: fit.y, w: fit.w }); }));
      function show() {
        chips.forEach(function (c, i) { c.setAttribute('aria-selected', i === partAt ? 'true' : 'false'); });
        var part = nets[partAt], at = {};
        D.clear(box);
        sel = null; nodeEls = []; linkEls = [];
        rescan.textContent = 'Deep scan this network (' + plural(part.nodes.length, 'author') + ')';
        if (typeof paintUse === 'function') paintUse();
        var pad = 10, bw = part.box.x1 - part.box.x0, bh = part.box.y1 - part.box.y0, side = Math.max(bw + 2 * pad, bh + 2 * pad, 340);   // at least a phone's width: labels stay small
        fit = { x: part.box.x0 + bw / 2 - side / 2, y: part.box.y0 + bh / 2 - side / 2, w: side };
        svg = svgEl('svg', { role: 'img', 'aria-label': 'Reading network graph', preserveAspectRatio: 'xMidYMid meet' });
        part.nodes.forEach(function (d) { at[d.key] = d; });
        // a link's colour: how many papers the two wrote together (5 steps of one orange, as in the legend)
        part.links.forEach(function (l) {
          var a = at[l.a], b = at[l.b];
          var w = r1(1.2 + 1.2 * (l.n - 1) / Math.max(1, g.most - 1));
          svg.appendChild(svgEl('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'class': 'rg-link rg-e' + linkStep(l.n, g.most), 'stroke-width': w }));
          linkEls.push({ el: svg.lastChild, w: w });
          var tip = svgEl('title');
          tip.textContent = plural(l.n, 'paper') + ' together';
          svg.lastChild.appendChild(tip);
        });
        part.nodes.forEach(function (d) {
          // colour: degree centrality (5 steps of one blue); a ring: an author you read; the surname under it
          var gr = svgEl('g', { 'class': 'rg-node rg-step' + d.step + (d.read ? ' is-read' : ' is-new'), tabindex: '0' });
          var rr = d.read ? d.r + R.RING : d.r;
          if (d.read) gr.appendChild(svgEl('circle', { 'class': 'rg-ring', cx: 0, cy: 0, r: r1(d.r + R.RING - 0.8) }));
          gr.appendChild(svgEl('circle', { 'class': 'rg-dot', cx: 0, cy: 0, r: d.r }));
          var t = svgEl('text', { x: 0, y: r1(rr + 1 + R.LABEL * 0.82), 'text-anchor': 'middle' });
          t.textContent = d.label;
          gr.appendChild(t);
          var tip = svgEl('title');
          tip.textContent = displayName(d.name);
          gr.appendChild(tip);
          gr.addEventListener('click', guard(function () {
            if (Date.now() - lastGesture < 400) return;   // the end of a pinch is not a tap
            if (sel) sel.classList.remove('is-on');
            sel = gr; gr.classList.add('is-on');
            authorCard(d, function () { if (sel === gr) { gr.classList.remove('is-on'); sel = null; } });
          }));
          svg.appendChild(gr);
          nodeEls.push({ el: gr, d: d });
        });
        setVB({ x: fit.x, y: fit.y, w: fit.w });
        box.appendChild(svg);
      }
      // two fingers: zoom around the point between them and move with them; one finger scrolls the page as usual
      var start = null;
      function mid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
      function dist(t) { return Math.max(1, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)); }
      function zoomTo(w, from, m0, m1, rect) {
        w = Math.min(fit.w * 1.6, Math.max(fit.w / 10, w));
        var px = from.x + (m0.x - rect.left) / rect.width * from.w, py = from.y + (m0.y - rect.top) / rect.height * from.w;
        setVB({ x: px - (m1.x - rect.left) / rect.width * w, y: py - (m1.y - rect.top) / rect.height * w, w: w });
      }
      box.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 2 || !svg) return;
        e.preventDefault();
        start = { d: dist(e.touches), m: mid(e.touches), vb: { x: vb.x, y: vb.y, w: vb.w }, rect: svg.getBoundingClientRect() };
        lastGesture = Date.now();
      }, { passive: false });
      box.addEventListener('touchmove', function (e) {
        if (!start || e.touches.length !== 2) return;
        e.preventDefault();
        zoomTo(start.vb.w * start.d / dist(e.touches), start.vb, start.m, mid(e.touches), start.rect);
        lastGesture = Date.now();
      }, { passive: false });
      function stop(e) { if (start && e.touches.length < 2) { start = null; lastGesture = Date.now(); } }
      box.addEventListener('touchend', stop);
      box.addEventListener('touchcancel', stop);
      // with a mouse: the wheel zooms, dragging moves
      box.addEventListener('wheel', function (e) {
        if (!svg) return;
        e.preventDefault();
        var rect = svg.getBoundingClientRect(), m = { x: e.clientX, y: e.clientY };
        zoomTo(vb.w * Math.exp(e.deltaY * 0.0015), vb, m, m, rect);
      }, { passive: false });
      var drag = null;
      box.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || !svg) return;
        drag = { x: e.clientX, y: e.clientY, vb: { x: vb.x, y: vb.y, w: vb.w }, rect: svg.getBoundingClientRect(), moved: false };
      });
      box.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        drag.moved = true;
        setVB({ x: drag.vb.x - dx / drag.rect.width * drag.vb.w, y: drag.vb.y - dy / drag.rect.height * drag.vb.w, w: drag.vb.w });
      });
      function endDrag() { if (drag && drag.moved) lastGesture = Date.now(); drag = null; }
      box.addEventListener('pointerup', endDrag);
      box.addEventListener('pointerleave', endDrag);
      show();
      return wrap;
    }
    /** A tapped author: full name, affiliation (from OpenAlex, through one of their papers here) and a way to their page. */
    function authorCard(d, onClose) {
      var aff = h('p.rg-card-aff', 'Finding the affiliation\u2026');
      aff.classList.add('is-unknown');
      var open = h('button.btn.btn-primary', { type: 'button' }, 'Open their page');
      var entry = D.sheet({ title: displayName(d.name), onClose: onClose }, h('div.sheet-pad.rg-card',
        aff,
        h('p.rg-card-sub', [d.read ? 'You read them' : 'You do not read them yet', plural(d.papers, 'paper') + where, plural(d.degree, 'co-author')].join(' \u2013 ')),
        h('div.sheet-buttons', h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Close'), open)));
      var ref = !d.oaId && d.ids && d.ids.length ? S.get(d.ids[0]) : null;
      function done(res) {
        found[d.key] = res;
        var a = res.author;
        if (a) aff.textContent = a.institution || 'No affiliation on record';
        else if (res.candidates && res.candidates.length) aff.textContent = 'Several people have this name: ' + res.candidates.slice(0, 2).map(function (c) { return c.institution || '?'; }).join('; ');
        else aff.textContent = res.error ? 'No affiliation found (' + res.error.replace(/\.$/, '') + ')' : 'No affiliation found';
        aff.classList.toggle('is-unknown', !a || !a.institution);
      }
      open.addEventListener('click', guard(function () {
        entry.close();
        if (d.oaId) { openAuthorFrom(d); return; }
        var res = found[d.key];
        if (res && res.author) openPerson(res.author, ref); else openAuthor(d.name, ref);
      }));
      if (d.oaId) { aff.textContent = d.inst || 'No affiliation on record'; aff.classList.toggle('is-unknown', !d.inst); }
      else if (found[d.key]) done(found[d.key]);
      else O.resolveAuthor(ref, d.name, guard(function (res) { done(res || {}); }));
    }
    function offerKeyword(name, ids, isNew) {
      if (!own()) { D.toast('Go back to your own library first'); return; }
      var items = [{ icon: 'tag', label: 'Add to ' + plural(ids.length, 'paper'), hint: example(ids[0]), action: guard(function () { tagPapers(name, ids); }) }];
      if (isNew) items.push({ icon: 'plus', label: 'Add to my keywords only', hint: 'On no paper yet', action: guard(function () {
        D.toast(S.addTag(name) ? '\u201c' + name + '\u201d added to your keywords' : 'Already one of your keywords');
        render();
      }) });
      D.actionSheet(name, items);
    }
    function example(id) { var r = S.get(id); return r && r.title ? 'Such as \u201c' + (r.title.length > 70 ? r.title.slice(0, 68) + '\u2026' : r.title) + '\u201d' : ''; }
    function tagPapers(name, ids) {
      var before = {}, changed = 0;
      ids.forEach(function (id) {
        var ref = S.get(id);
        if (!ref) return;
        var old = (ref.tags || []).slice();
        if (old.some(function (t) { return U.fold(t) === U.fold(name); })) return;
        before[id] = old;
        ref.tags = old.concat([U.capital(name)]);
        S.update(id, ref);
        changed++;
      });
      function after() { refreshLibrary(false); if (roots.folders && roots.folders.render) roots.folders.render(); render(); }
      after();
      if (!changed) { D.toast('Nothing to change'); return; }
      D.toast('\u201c' + U.capital(name) + '\u201d added to ' + plural(changed, 'paper'), 'Undo', guard(function () {
        Object.keys(before).forEach(function (id) { var r = S.get(Number(id)); if (r) { r.tags = before[id]; S.update(Number(id), r); } });
        after();
      }));
    }
    var seenGen = null;
    view.onShow = function () { if (seenGen !== S.generation()) { seenGen = S.generation(); render(); } };
    seenGen = S.generation();
    render();
    // a person's network: who they are on OpenAlex (by their ORCID, else by name), then the scan from them
    if (seed) {
      var go = function (id) { runDeepScan(lastLib || { top: [], read: [] }, [], 1, 10, null, null, [{ name: seed.name, oaId: id }]); };
      var byName = function () {
        O.resolveAuthor(null, seed.name, guard(function (res) {
          if (res && res.author && res.author.id) { go(res.author.id); return; }
          D.toast(res && res.candidates && res.candidates.length ? 'Several people on OpenAlex have this name: an ORCID on the profile tells them apart.' : res && res.error ? res.error : 'This person was not found on OpenAlex.');
        }));
      };
      if (seed.oaId) go(seed.oaId);
      else if (seed.orcid) O.authorByOrcid(seed.orcid, guard(function (res) { if (res && res.author) go(res.author.id); else byName(); }));
      else byName();
    }
  }

  function openTools() {
    var body = h('div.tools');
    var view = frame('Export and settings', null, body);
    // go: a row that opens another screen (an arrow at its end); the others act at once
    function tool(ic, label, hint, action, go) {
      return h('button.tool', { type: 'button', onclick: guard(action) },
        icon(ic), h('span.tool-text', h('span.tool-label', label), hint ? h('span.tool-hint', hint) : null), go ? h('span.tool-go', { 'aria-hidden': 'true' }, icon('next', 18)) : null);
    }
    // the rows of one section, in one box
    function group(title, rows) {
      body.appendChild(h('h2.form-section', title));
      body.appendChild(h('div.tool-group', rows));
    }
    function render() {
      D.clear(body);
      var st = S.stats();
      var info = JSON.parse(bridge.info());
      var theme = S.getMeta('theme', 'night');
      body.appendChild(h('div.summary',
        h('p.summary-big', plural(st.count, 'reference')),
        h('p.summary-sub', st.withPdf ? plural(st.withPdf, 'PDF') + ' attached, ' + U.formatBytes(st.pdfBytes) + ' on this phone' : 'No PDFs attached yet')));
      // the records for other reference managers; the whole profile (logic, Concepts, keywords) for Tesseract itself:
      // one backup, a small .zip, or with PDFs ticked, the library and its PDFs
      var withPdfs = h('input', { type: 'checkbox', 'aria-label': 'With PDFs' });
      withPdfs.checked = false;
      group('Export', [
        tool('export', 'For Zotero', '.json', function () { exportLibrary('csl'); }),
        tool('export', 'For EndNote', '.enw', function () { exportLibrary('enw'); }),
        tool('export', 'As RIS', 'Mendeley, Paperpile (.ris)', function () { exportLibrary('ris'); }),
        tool('export', 'As BibTeX', 'LaTeX, Overleaf (.bib)', function () { exportLibrary('bib'); }),
        tool('shelf', 'Back up', 'One .zip: papers, notes, keywords, logic', function () {
          if (withPdfs.checked) { bridge.backup('tesseract-backup-' + U.isoDay(Date.now()) + '.zip', S.buildBackup()); return; }
          if (!bridge.saveProfile) { D.toast('Update the app to back up'); return; }
          bridge.saveProfile('tesseract-profile-' + U.isoDay(Date.now()) + '.zip', S.profileExport());
        }),
        // a browser keeps no PDFs, so there is nothing to tick there
        WEB ? null : h('label.ai-fulltext.backup-pdfs', withPdfs, h('span', h('span.ai-fulltext-title', 'With PDFs')))]);
      var saving = [];
      if (hasDataFolder()) {
        var df = dataFolder();
        saving.push(tool('folder', df.granted ? 'Save folder' : 'Save a copy in a folder',
          df.granted ? folderName() + '; tap to change' : 'Keeps the library if the app is deleted',
          function () { chooseSaveFolder(); }));
      } else if (!WEB) saving.push(tool('import', 'Save folder', folderInfo().label, openDownloadSettings, true));
      var at = Number(S.getMeta('account_backup_at', '0'));
      saving.push(tool('restore', 'Account copy', accountReady() ? (at ? 'Saved ' + new Date(at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '; tap to restore' : 'Tap to restore') : 'Sign in to keep one',
        restoreFromAccount));
      var stray = [];
      try {
        var cutoff = Date.now() - 24 * 3600 * 1000;
        stray = S.unreferencedFiles(JSON.parse(bridge.listFiles()).files || []).filter(function (f) { return f.modified < cutoff; });
      } catch (e) { stray = []; }
      if (stray.length) {
        var bytes = stray.reduce(function (a, f) { return a + (f.size || 0); }, 0);
        saving.push(tool('trash', 'Clear ' + plural(stray.length, 'unattached PDF'), U.formatBytes(bytes) + ' left over from cancelled imports', function () {
          stray.forEach(function (f) { bridge.deleteFile(f.name); });
          render();
          D.toast('Cleared');
        }));
      }
      group('Saving', saving);
      // OpenAlex: not AI, but the key the Public library, citations and author search run on; Unpaywall: your email,
      // with which it says where a paper's free PDF is
      var mail = S.getMeta('unpaywall_email', '');
      group('Lookups', [
        tool('search', 'OpenAlex key', S.getMeta('openalex_key', '') ? 'Ready' : 'Not set up: a few lookups a day', function () { openOpenAlexKey(render); }, true),
        tool('file', 'Free PDFs', mail ? 'Unpaywall, as ' + mail : 'Add your email to find more', function () { openUnpaywall(render); }, true)]);
      // the activity notes (what you do with papers: S.track): on or off, and cleared. They are only kept for now.
      // Signed in, this is under Account (the three-stripe menu); here for a library without an account
      var noted = OWN.usageRows().length, noting = OWN.usageOn();
      if (!accountReady()) group('Activity notes', [
        tool('chrono', noting ? 'Activity notes are on' : 'Activity notes are off', noting ? 'Your data will only be used to suggest new keywords and search logic tailored to your scientific interests. Tap to switch off' : 'Tap to switch on', function () {
          OWN.setUsageOn(!noting);
          render();
          D.toast(noting ? 'Nothing more is noted' : 'Activity notes are on');
        }),
        noted ? tool('trash', 'Clear activity notes', plural(noted, 'paper') + '; on this ' + (WEB ? 'browser' : 'phone') + (accountReady() ? ' and your account' : ''), function () {
          D.dialog({ title: 'Clear activity notes?', body: 'The notes on ' + plural(noted, 'paper') + ' (opened, read, saved, swiped away) are deleted' + (accountReady() ? ', here and on your account' : '') +
            '. Your papers, keywords and search logic stay as they are.',
            confirm: 'Clear', danger: true, onConfirm: guard(function () { OWN.clearUsage(); render(); D.toast('Cleared'); }) });
        }) : null]);
      body.appendChild(h('h2.form-section', 'Appearance'));
      var themeSeg = h('div.segment.segment-inline.theme-seg', { role: 'group', 'aria-label': 'Theme' });
      [['night', 'Night'], ['day', 'Day'], ['system', 'As the ' + (WEB ? 'computer' : 'phone')]].forEach(function (t) {
        var on = theme === t[0] || (t[0] === 'night' && ['day', 'system'].indexOf(theme) < 0);
        themeSeg.appendChild(h('button', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false',
          onclick: guard(function () { S.setMeta('theme', t[0]); applyTheme(); render(); }) }, t[1]));
      });
      body.appendChild(themeSeg);
      group('Help', [tool('help', 'How adding works', 'Scholar, PubMed, journals, PDFs', openHelp, true)]);
      body.appendChild(h('p.about', 'Tesseract ' + (info.version || '') + '. The library stays on this ' + (WEB ? 'browser' : 'phone') +
        (accountReady() ? ', with a copy on your Tesseract account' : '') + '. Lookups go to the services named in each step (doi.org, Crossref, PubMed, OpenAlex and others), and AI requests to the services you set up. Text is set in STIX Two (SIL Open Font License).'));
    }
    view.onShow = guard(render);
    push(view);
  }

  function openHelp() {
    function sec(title) {
      var out = [h('h2', title)];
      for (var i = 1; i < arguments.length; i++) out.push(arguments[i]);
      return out;
    }
    function p() {
      var el = h('p');
      for (var i = 0; i < arguments.length; i++) {
        var a = arguments[i];
        el.appendChild(Array.isArray(a) ? h(a[0], a[1]) : doc.createTextNode(a));
      }
      return el;
    }
    var body = h('div.help',
      sec('From Google Scholar',
        p('Under a result, tap ', ['b', 'Cite'], ', then ', ['b', 'RefMan'], ' or ', ['b', 'EndNote'], '. Open the downloaded file and choose Tesseract.'),
        p(['b', 'BibTeX'], ' opens as a page of text instead: select it all, tap Share, and choose Tesseract. Or copy it and use Paste a citation.')),
      sec('From PubMed',
        p('On an article page, use your browser\u2019s ', ['b', 'Share'], ' and choose Tesseract. It reads the PubMed ID from the link and fetches the full record, abstract included.'),
        p('Or tap ', ['b', 'Cite'], ', download the ', ['code', '.nbib'], ' file and open it with Tesseract. A saved search exported in PubMed format works the same way.')),
      sec('From a journal page or preprint',
        p('Share the page to Tesseract. When the link carries a DOI or an arXiv number, the details are fetched for you. Otherwise you can keep it as a web page.')),
      sec('PDFs',
        p('Share or open a PDF with Tesseract. If the file names its DOI, Tesseract offers to look it up; you can also attach it to a reference you already have.'),
        p('On a reference page, ', ['b', 'Attach PDF'], ' picks a file from your phone. PDFs open in the PDF app you already use.')),
      sec('From another reference manager',
        p('Export a ', ['code', '.bib'], ', ', ['code', '.ris'], ' or ', ['code', '.enw'], ' file from Zotero, EndNote, Mendeley or Scopus and open it here. You choose which entries to add; ones you already have are completed, never doubled.')),
      sec('New papers',
        p('In ', ['b', 'Search'], ', under ', ['b', 'Search logic'], ', you ', ['b', 'Read'], ' authors and journals, privately: nobody is told. You can ask for all their new papers, or only those with your keywords or Concepts, and for an author, only as first, last or corresponding author.'),
        p('Tesseract checks twice a day and puts new papers in the ', ['b', 'Public library'], ' tab. Swipe a paper right to keep it in your library, left to remove it.')),
      sec('Network',
        p('Joining the Tesseract network is optional and off by default (the ', ['b', 'My network'], ' tab). There you ', ['b', 'follow'], ' people: they are told, and the papers they share come to your Public library. Any two people who have both switched messages on can exchange private messages of up to 500 characters.')),
      sec('Warnings',
        p('Tesseract checks Crossref (which includes the Retraction Watch database) for retractions, corrections and expressions of concern, and whether a preprint has come out in a journal. A label appears on the reference.')),
      sec('Personal library',
        p('Your keywords are the chips at the top, papers below, newest first. Tap a keyword to see its papers and the other keywords they carry, and narrow down step by step. Drag the grip up to give the papers the whole screen.')),
      sec('Keywords',
        p('Give a reference your own keywords when you edit it, or tap ', ['b', 'Suggest keywords'], ' on its page. ', ['b', 'Keywords and Concepts'], ' (in Search logic) lists them all with how often each is used.'),
        p('Suggestions come from the online AI you choose (Claude, Gemini and others), with your own API key: see AI services. Keywords you already use are offered first, so the library stays consistently labelled.')),
      sec('Searching',
        p('Every word must match somewhere in the reference: title, authors, journal, year, abstract, the publisher\u2019s keywords, your keywords or your note. Accents and capitals do not matter.'),
        p('After a search, ', ['b', 'Search online'], ' below the results looks the words up in OpenAlex (which covers PubMed, Crossref, arXiv and more), with Europe PMC as a fallback. Tap a result to add it, with or without its PDF.'),
        p(['code', '"single cell"'], ' finds the exact phrase. ', ['code', '-review'], ' leaves a word out. ', ['code', 'year:2019-2023'], ' limits the years. ', ['code', 'title:atlas'], ' looks in titles only. ', ['code', 'keyword:methods'], ' shows one of your keywords.')));
    push(frame('How adding works', null, body));
  }


  // =====================================================================
  // Tag suggestions (optional, Gemini with the owner's key)
  // =====================================================================

  var tagJobs = {};

  /** Change a few fields of a stored reference without disturbing the rest. */
  function patchRef(id, change) {
    var fresh = S.get(id);
    if (!fresh) return false;
    var type = fresh.type;
    change(fresh);
    var clean = M.normalizeRef(fresh);
    clean.type = type;
    S.update(id, clean);
    return true;
  }

  function autoSuggest(id) {
    if (demo || simple()) return;   // the tour's examples are not sent to an AI service; the Simple version has no AI
    if (T.configured() && T.settings().auto) suggestTags(id, true);
  }

  // ---- before an AI job you start: which services are asked, the model of each, and the reviser
  var modelLists = {};   // a service's own model list, fetched once per session
  function modelOptions(p, sel) {
    var cur = p.model || '', seen = {}, opts = [];
    function add(id, name) { if (!id || seen[id]) return; seen[id] = true; opts.push({ id: id, name: name || id }); }
    if (p.id === 'claude') T.CLAUDE_MODELS.forEach(function (m) { add(m.id, m.name); });
    add(cur, cur);
    (modelLists[p.id] || []).forEach(function (m) { add(m, m); });
    D.clear(sel);
    if (!opts.length) sel.appendChild(h('option', { value: '' }, 'Chosen automatically'));
    opts.forEach(function (o) { var op = h('option', { value: o.id }, o.name); if (o.id === cur) op.selected = true; sel.appendChild(op); });
  }
  /** Opens the choice; go() once confirmed, with the choice saved (and used again by jobs that start on their own). */
  /** everyone: every ready service is asked (organising keywords): no ticks, the combining order shown instead. */
  function chooseAi(title, confirm, note, go, extra, everyone) {
    if (!T.configured()) { openTagSetup(); return; }
    var ready = T.chain(), on = {}, entry = null;
    T.picked().forEach(function (p) { on[p.id] = true; });
    var box = h('div.ai-choose');
    function ids() { return ready.filter(function (p) { return on[p.id]; }).map(function (p) { return p.id; }); }
    function draw() {
      D.clear(box);
      if (note) box.appendChild(h('p.dialog-body', note));
      if (extra) box.appendChild(extra);
      if (everyone) {
        box.appendChild(h('div.field', h('span.field-label', ready.length > 1 ? 'Asked together' : 'Asked'),
          h('p.note-line.flush', ready.map(function (p) { return p.name; }).join(', ') + '.' +
            (ready.length > 1 ? ' Combined by ' + T.finalOrder(ready).map(function (p) { return p.name; }).join(', else ') + '.' : ''))));
      }
      if (!everyone) ready.forEach(function (p) {
        var tick = h('input', { type: 'checkbox', 'aria-label': 'Ask ' + p.name });
        tick.checked = !!on[p.id];
        tick.addEventListener('change', function () {
          if (tick.checked) on[p.id] = true;
          else if (ids().length > 1) delete on[p.id];
          else { tick.checked = true; D.toast('Keep at least one'); }
          draw();
        });
        var sel = h('select.input.ai-model-select', { 'aria-label': p.name + ' model' });
        modelOptions(p, sel);
        sel.addEventListener('change', function () { T.save({ provider: p.id, model: sel.value }); p.model = sel.value; });
        if (!modelLists[p.id]) {
          modelLists[p.id] = [];
          T.listModels(p, guard(function (list) { modelLists[p.id] = list || []; modelOptions(T.provider(p.id), sel); }));
        }
        box.appendChild(h('div.ai-choose-row' + (on[p.id] ? '.is-on' : ''), h('label.ai-choose-name', tick, h('span', p.name)), sel));
      });
      var chosen = ids();
      if (chosen.length > 1 && !everyone) {
        T.setPicked(chosen.length === ready.length ? [] : chosen);
        var rev = T.reviser();
        if (rev.id === 'claude') box.appendChild(h('p.ai-final-note', 'Asked together; Claude writes the final answer'));
        else {
          var seg = h('div.segment.segment-inline.ai-reviser');
          T.picked().forEach(function (p) {
            seg.appendChild(h('button', { type: 'button', 'class': rev.id === p.id ? 'is-on' : '', 'aria-pressed': rev.id === p.id ? 'true' : 'false',
              onclick: function () { T.setReviser(p.id); draw(); } }, p.name));
          });
          box.appendChild(h('div.field', h('span.field-label', 'Asked together; this one writes the final answer'), seg));
        }
      }
      box.appendChild(h('div.dialog-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          var c = ids();
          if (!everyone) T.setPicked(c.length === ready.length ? [] : c);
          entry.close();
          go();
        }) }, confirm)));
    }
    draw();
    entry = D.sheet({ title: title }, box);
  }
  /** Who is asked, for the messages: "Claude", "Gemini and Claude". */
  function aiNames() {
    var pk = T.picked();
    return pk.map(function (p) { return p.name; }).join(', ').replace(/, ([^,]*)$/, ' and $1');
  }

  function suggestTags(id, auto) {
    var ref = S.get(id);
    if (!ref) return;
    if (!T.configured()) { openTagSetup(); return; }
    if (tagJobs[id]) return;
    if (!auto) { chooseAi('Keywords from AI', 'Ask', null, function () { runSuggest(id, false); }); return; }
    runSuggest(id, true);
  }
  function runSuggest(id, auto) {
    var ref = S.get(id);
    if (!ref || tagJobs[id]) return;
    tagJobs[id] = true;
    if (!auto) D.toast('Asking ' + aiNames() + ' for keywords\u2026');
    T.suggest(ref, guard(function (err, tags, vocabulary) {
      delete tagJobs[id];
      if (err) {
        if (auto) D.toast(err.message);
        else D.dialog({ title: 'No keyword suggestions', body: err.message, cancel: 'Close' });
        return;
      }
      // every keyword offered is noted with the paper, whatever becomes of it (the picker notes which were added and
      // which turned down)
      track('keywords', S.get(id) || ref, { via: { o: tags.slice(0, 60) } });
      var cur = top();
      if (cur && cur.refId === id && !D.hasOverlay()) { openTagPicker(id, tags, vocabulary); return; }
      D.toast('Keyword suggestions are ready', 'Review', guard(function () {
        if (!S.get(id)) return;
        var now = top();
        if (!now || now.refId !== id) openDetail(id);
        openTagPicker(id, tags, vocabulary);
      }));
    }));
  }

  function openTagPicker(id, tags, vocabulary) {
    var ref = S.get(id);
    if (!ref) return;
    var known = {}, have = {};
    vocabulary.forEach(function (t) { known[U.fold(t)] = true; });
    ref.tags.forEach(function (t) { have[U.fold(t)] = true; });
    var fresh = tags.filter(function (t) { return !have[U.fold(t)]; });
    // Tags already used elsewhere in the library come first and start switched on.
    // While the library has few tags, the model's top new ones start on as well.
    var items = [];
    fresh.forEach(function (t) { if (known[U.fold(t)]) items.push({ tag: t, on: true, known: true }); });
    // all on, as many as the request asks for (10); the rest offered switched off
    var spare = Math.max(0, T.PER_PAPER - items.length);
    fresh.forEach(function (t) {
      if (known[U.fold(t)]) return;
      items.push({ tag: t, on: spare > 0, known: false });
      if (spare > 0) spare--;
    });
    var entry;
    var wrap = h('div.chip-wrap');
    var keep = h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
      var chosen = items.filter(function (it) { return it.on; }).map(function (it) { return it.tag; });
      entry.close();
      // which of the offered keywords were added, and which turned down (Add none: all of them)
      track('keywords', ref, { via: { o: items.map(function (it) { return it.tag; }), a: chosen,
        x: items.filter(function (it) { return !it.on; }).map(function (it) { return it.tag; }) } });
      if (!chosen.length) return;
      patchRef(id, function (r) { r.tags = r.tags.concat(chosen); });
      refreshLibrary(false);
      var cur = top();
      if (cur && cur.refId === id && cur.onShow) cur.onShow();
      D.toast(chosen.length === 1 ? 'Keyword added' : chosen.length + ' keywords added');
    }) });
    function sync() {
      var n = 0;
      items.forEach(function (it) {
        it.node.classList[it.on ? 'add' : 'remove']('is-on');
        it.node.setAttribute('aria-checked', it.on ? 'true' : 'false');
        if (it.on) n++;
      });
      keep.textContent = n ? 'Add ' + plural(n, 'keyword') : 'Add none';
    }
    items.forEach(function (it) {
      var held = false, timer = null;
      it.node = h('button.label-chip.sugg-chip', { type: 'button', role: 'checkbox', style: '--c:' + labelColour(it.tag), onclick: function (e) {
        if (held) { e.preventDefault(); held = false; return; }
        it.on = !it.on; sync();
      } }, it.tag);
      // hold (or double-click): change the keyword in place
      function edit() {
        var box = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Keyword' });
        box.value = it.tag;
        box.style.width = Math.max(8, it.tag.length + 2) + 'ch';
        it.node.parentNode.replaceChild(box, it.node);
        box.focus(); box.select();
        var done = false;
        function finish(ok) {
          if (done) return; done = true;
          var v = box.value.replace(/\s+/g, ' ').trim();
          if (ok && v) { it.tag = v; it.on = true; it.node.textContent = v; it.node.style.setProperty('--c', labelColour(v)); }
          if (box.parentNode) box.parentNode.replaceChild(it.node, box);
          sync();
        }
        box.addEventListener('input', function () { box.style.width = Math.max(8, box.value.length + 2) + 'ch'; });
        box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false); });
        box.addEventListener('blur', function () { finish(true); });
      }
      it.node.addEventListener('pointerdown', function () { held = false; timer = root.setTimeout(function () { held = true; edit(); }, 520); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { it.node.addEventListener(n, function () { root.clearTimeout(timer); }); });
      it.node.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!held) { root.clearTimeout(timer); edit(); } });
      it.node.addEventListener('dblclick', function (e) { e.preventDefault(); edit(); });
      wrap.appendChild(it.node);
    });
    var note = !items.length ? 'The AI only proposed keywords this reference already has.'
      : 'Tap a keyword to switch it on or off; hold it to change it.' + (items[0].known ? ' Keywords you already use come first.' : '');
    entry = D.sheet({ title: 'Suggested keywords' }, [
      h('p.sheet-note', note), wrap,
      h('div.sheet-pad', h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, items.length ? 'Cancel' : 'Close'),
        items.length ? keep : null))
    ]);
    sync();
  }

  /** Free AI services, tried top to bottom: when one fails or runs out of quota, the next one with a key takes over. */
  function openTagSetup() {
    var form = h('div.form.ai-menu');
    var fields = {}, rows = {};
    // short names, so the line holds the model too on a small phone
    function brief(p) { return p.id === 'gemini' ? 'Gemini' : p.id === 'claude' ? 'Claude' : p.id === 'openrouter' ? 'OpenRouter' : p.id === 'custom' ? 'Other service' : p.name; }
    function plainInput(type, placeholder, label, value) {
      var i = h('input.input', { type: type, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: placeholder, 'aria-label': label });
      i.value = value || '';
      return i;
    }
    /** One service, one line: its tick (on or off), its name, its model or what is missing, and an arrow to its key. */
    function serviceRow(def) {
      var p = T.provider(def.id);
      var key = plainInput('password', 'API key', def.name + ' API key', p.key);
      var model = plainInput('text', 'Model: automatic', def.name + ' model', S.getMeta(def.id === 'gemini' ? 'gemini_model' : 'ai_model_' + def.id, ''));
      var base = def.id === 'custom' ? plainInput('url', 'Address, ending in /v1/', 'Service address', S.getMeta('ai_base_custom', '')) : null;
      fields[def.id] = { key: key, model: model, base: base };
      var inner = h('div.ai-fields', { hidden: true },
        base,
        h('div.ai-line', key, def.keyUrl ? h('button.btn.btn-quiet.btn-small', { type: 'button', 'aria-label': 'Get a key for ' + def.name, onclick: guard(function () { bridge.openUrl(def.keyUrl); }) }, 'Get a key') : null),
        h('div.ai-line', model, h('button.btn.btn-quiet.btn-small.model-pick', { type: 'button', 'aria-label': 'Choose a model of ' + def.name, onclick: guard(function () { pickModel(def.id); }) }, 'Choose')));
      function open(on) { inner.hidden = !on; head.setAttribute('aria-expanded', on ? 'true' : 'false'); }
      var tick = h('input', { type: 'checkbox', 'aria-label': 'Use ' + def.name });
      tick.addEventListener('change', guard(function () {
        if (!isReady(def.id)) { tick.checked = false; open(true); (base && !base.value ? base : key).focus(); D.toast('Add its key first'); return; }
        T.setOff(def.id, !tick.checked);
        T.setPicked([]);   // (the last job's choice of services starts over: every one ticked here)
        paintRows();
      }));
      var badge = h('span.ai-final', 'Final answer'), state = h('span.ai-state');
      var head = h('button.ai-head', { type: 'button', 'aria-expanded': 'false', onclick: function () { open(inner.hidden); } },
        h('span.ai-name', brief(def)), badge, state, icon('down', 14));
      [key, model, base].forEach(function (f) {
        if (!f) return;
        f.addEventListener('change', guard(function () {
          var had = isReady(def.id);
          saveField(def.id);
          if (!had && isReady(def.id)) { T.setOff(def.id, false); T.setPicked([]); }   // a key just added: switched on
          paintRows();
        }));
      });
      rows[def.id] = { node: h('div.ai-card', h('div.ai-row', h('label.ai-tick', tick), head), inner), tick: tick, state: state, badge: badge };
      return rows[def.id].node;
    }
    function isReady(id) { return T.keyed().some(function (p) { return p.id === id; }); }
    function saveField(id) {
      var f = fields[id];
      T.save({ provider: id, key: f.key.value, model: f.model.value, base: f.base ? f.base.value : undefined });
    }
    // ---- how the ones ticked work together: who writes the final answer, who takes over
    var how = h('div.ai-how');
    function paintRows() {
      var on = T.chain(), order = T.finalOrder(on), last = on.length > 1 ? order[0].id : '';
      T.PROVIDERS.forEach(function (def) {
        var r = rows[def.id], ready = isReady(def.id), active = on.some(function (p) { return p.id === def.id; });
        r.tick.checked = active;
        r.node.classList.toggle('is-on', active);
        r.badge.hidden = def.id !== last;
        r.state.textContent = ready ? T.provider(def.id).model || 'Automatic' : 'Add key';
      });
      D.clear(how);
      if (!on.length) { how.appendChild(h('p.ai-note', T.keyed().length ? 'Nothing is ticked: AI is off.' : 'Add a key to one service to switch AI on.')); return; }
      if (on.length === 1) { how.appendChild(h('p.ai-note', 'Only ' + brief(on[0]) + ' is asked. Tick another as a fallback.')); return; }
      if (last !== 'claude') {
        var sel = h('select.input.ai-final-pick', { 'aria-label': 'Who writes the final answer' });
        on.forEach(function (p) { var o = h('option', { value: p.id }, brief(p)); if (p.id === last) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', guard(function () { T.setReviser(sel.value); paintRows(); }));
        how.appendChild(h('label.ai-line.ai-final-line', h('span', 'Final answer by'), sel));
      }
      how.appendChild(h('p.ai-note', 'All ticked are asked together and ' + brief(order[0]) + ' writes the final answer. If it fails, ' + brief(order[1]) + ' takes over.'));
    }
    function option(title, sub, on, change) {
      var box = h('input', { type: 'checkbox', 'aria-label': title });
      box.checked = on;
      box.addEventListener('change', guard(function () { change(box.checked); }));
      return h('label.ai-option', box, h('span', h('span.ai-option-title', title), sub ? h('span.ai-option-sub', sub) : null));
    }
    // ---- the request for keywords, editable (the paper and your keyword list are always added after it)
    var promptBox = h('textarea.input.ai-prompt', { rows: 10, spellcheck: 'false', 'aria-label': 'The request for keywords' });
    promptBox.value = T.keywordPrompt();

    function persist() {
      T.setKeywordPrompt(promptBox.value);
      T.PROVIDERS.forEach(function (def) { saveField(def.id); });
    }
    function pickModel(id) {
      persist();
      var p = T.provider(id);
      if (!p.key) { D.toast('Enter the key first.'); return; }
      var b = D.busy('Asking ' + p.name + ' for its models\u2026');
      T.listModels(p, guard(function (models) {
        b.close();
        if (!models.length) { D.dialog({ title: 'No models listed', body: p.name + ' did not list any models for this key. Check the key.', cancel: 'Close' }); return; }
        var best = T.choose(p, models);
        D.actionSheet('Models at ' + p.name, models.slice(0, 60).map(function (m) {
          return { label: m, hint: m === best ? 'Suggested' : '', action: function () { fields[id].model.value = m; saveField(id); paintRows(); } };
        }));
      }));
    }
    // Test: every service ticked asked at once who it is; each answer shows as it comes
    var testBox = h('div.ai-test');
    function test() {
      persist();
      var ready = T.chain();
      if (!ready.length) { D.toast(T.keyed().length ? 'Tick at least one service first.' : 'Add at least one key first.'); return; }
      D.clear(testBox);
      ready.forEach(function (p) {
        var t0 = Date.now(), state = h('span.ai-test-state', 'Asking\u2026'), said = h('p.ai-test-answer.selectable');
        var row = h('div.ai-test-row.is-busy', h('div.ai-test-head', h('b', p.name), p.model ? h('span.ai-test-model', p.model) : null, state), said);
        testBox.appendChild(row);
        var tick = root.setInterval(function () { if (!row.isConnected) { root.clearInterval(tick); return; } state.textContent = 'Asking\u2026 ' + Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
        T.ask(p, 'Which model are you, what is your context size, quota, and version? Answer in a few short lines.', guard(function (err, text) {
          root.clearInterval(tick);
          row.classList.remove('is-busy');
          row.classList.toggle('is-failed', !!err);
          state.textContent = (err ? 'Failed' : 'Answered') + ' in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s';
          said.textContent = err ? err.message : String(text || '').trim().slice(0, 1200);
        }));
      });
    }
    form.appendChild(h('div.ai-list', T.PROVIDERS.map(serviceRow)));
    form.appendChild(how);
    form.appendChild(testBox);
    form.appendChild(h('div.ai-list.ai-options',
      option('Suggest keywords for new papers', '', T.settings().auto, function (on) { T.save({ auto: on }); }),
      // your keys kept on your Tesseract account (encrypted), so a reinstall does not ask for them again
      option('Keep keys on my account', 'Encrypted; a reinstall does not ask again', keysKeptOn(), function (on) { setKeysKept(on); }),
      h('details.ai-more', h('summary', 'Request for keywords'), promptBox,
        h('p.ai-note', 'The paper and the keywords you already use are added after it.'),
        h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: function () { promptBox.value = T.KEYWORD_PROMPT; } }, 'Back to the original')),
      h('details.ai-more', h('summary', 'What is sent'),
        h('p.ai-note', 'For the one reference: title, journal, year, keywords and abstract, plus your list of keywords; for a summary, Claude and Gemini get the PDF itself and the others the text of its first pages (summaries never use the abstract). When you ask for papers (a library search that starts with /api): the title, authors, journal, year and abstract of the papers shown there, or their PDFs if you choose Full texts. When you ask about chosen papers: the same, with their PDFs. Never your notes, and nothing else from the library. Keys are never in exports or backups.'))));
    paintRows();
    var view = frame('AI services', null, form,
      h('div.ai-foot', h('button.btn.btn-outline', { type: 'button', onclick: guard(test) }, 'Test'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          persist();
          pop();
          var pk = T.chain();
          D.toast(!pk.length ? 'AI is off' : 'AI is on: ' + pk.map(brief).join(', ') + (pk.length > 1 ? '; final answer by ' + brief(T.finalOrder(pk)[0]) : ''));
        }) }, 'Save')));
    push(view);
  }

  // =====================================================================
  // Summaries (Gemini): shown on request, saved only if asked
  // =====================================================================

  /** Paragraphs, and lines starting with "- " as a list. */
  function summaryNodes(text) {
    var out = [], list = null;
    text.split(/\n+/).forEach(function (line) {
      var m = /^\s*-\s+(.*)$/.exec(line);
      if (m) {
        if (!list) { list = h('ul.summary-list'); out.push(list); }
        var k = /^([^:]{3,60}):\s*(.*)$/.exec(m[1]);
        list.appendChild(k ? h('li', h('b', k[1] + ': '), k[2]) : h('li', m[1]));
      } else { list = null; if (line.trim()) out.push(h('p', line)); }
    });
    return out;
  }

  function openSummary(id) {
    var ref = S.get(id);
    if (!ref) return;
    if (!T.configured()) { openTagSetup(); return; }
    if (!ref.pdf) { D.dialog({ title: 'No PDF', body: 'Summaries are made from the PDF, not the abstract. Attach the PDF to this reference first.', cancel: 'Close' }); return; }
    chooseAi('Summary from AI', 'Summarise', null, function () { runSummary(id); });
  }
  function runSummary(id) {
    var ref = S.get(id);
    if (!ref) return;
    var b = D.busy(aiNames() + ' ' + (T.picked().length > 1 ? 'are' : 'is') + ' reading the PDF\u2026');
    T.summarize(ref, guard(function (err, text, info) {
      b.close();
      if (err) { D.dialog({ title: 'No summary', body: err.message, cancel: 'Close' }); return; }
      var entry;
      entry = D.sheet({ title: 'Summary' }, [
        h('div.summary-text.selectable', summaryNodes(text)),
        h('p.sheet-note', ({ pdf: 'Made from the PDF', pages: 'Made from the PDF\u2019s first pages'}[info.from] || 'Made') + ' by ' + info.name + '. Check it against the paper.'),
        h('div.sheet-pad', h('div.sheet-buttons',
          h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Close'),
          h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
            patchRef(id, function (r) {
              var block = 'Summary (' + info.name + ', ' + U.isoDay(Date.now()) + '):\n' + text;
              r.notes = r.notes ? r.notes + '\n\n' + block : block;
            });
            entry.close();
            var cur = top();
            if (cur && cur.refId === id && cur.onShow) cur.onShow();
            D.toast('Summary saved to the note');
          }) }, 'Save to note')))
      ]);
    }));
  }

  // =====================================================================
  // Scanning (text read on the phone, then looked up)
  // =====================================================================

  /** Guess the most title-like lines: long, mostly words, not affiliations or journal furniture. */
  function titleGuess(text) {
    var lines = String(text).split(/\n+/).map(function (l) { return U.cleanLine(l); }).filter(function (l) {
      if (l.length < 12 || l.length > 220) return false;
      if (/@|https?:|www\.|universit|department|institute|hospital|received|accepted|copyright|\u00a9|abstract|keywords|corresponding/i.test(l)) return false;
      var letters = (l.match(/[A-Za-z\u00c0-\u024f]/g) || []).length;
      return letters / l.length > 0.6;
    });
    lines.sort(function (a, b) { return b.length - a.length; });
    return lines.slice(0, 2).join(' ').slice(0, 260);
  }

  function handleOcr(ev) {
    if (!ev.ok) { D.toast(ev.message || 'No text could be read from that image.'); return; }
    var ids = P.findIdentifiers(ev.text);
    if (ids.dois.length || ids.pmids.length || ids.pmcids.length) { lookupFlow(ids, ev.text); return; }
    var area = h('textarea.input.is-serif', { rows: '4', 'aria-label': 'Text to search for' });
    area.value = titleGuess(ev.text);
    var entry = D.sheet({ title: 'Find this paper' }, h('div.sheet-pad',
      h('p.sheet-note.flush', 'No DOI was found in the image. This looks like the title; shorten it to the words you are sure of.'),
      area,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          var q = U.cleanLine(area.value);
          if (q.length < 3) { area.focus(); return; }
          entry.close();
          searchOnline(q);
        }) }, 'Search online'))));
  }

  // =====================================================================
  // Activity notes: what you do with papers (and, put away for now, what could be suggested from it)
  // =====================================================================
  // Every paper opened, read, saved (with its stars), swiped out of scope or removed is noted on this device (S.track),
  // kept in this device's backup file and, encrypted, on your account (keepNotes). For now they are only kept: the
  // owner decides later what to do with them. Nothing in the app shows them, hints at them, changes or orders anything
  // from them. The screen below (what brings little, keywords to add, authors to read ...) is put away: no menu, no
  // button and no screen leads to it (TESS.views.openSuggestions is there for the tests only). Were it brought back,
  // it only suggests: nothing changes without a tap and, where something changes, a question first.

  var trackedAt = {};
  /** Notes something done with a paper (never while the tour's examples or another member's library are shown). */
  function track(kind, ref, extra) {
    if (!ref || demo || (visit && S === visit.store)) return;
    try {
      var k = kind + '|' + OWN.usageKey(ref), now = Date.now();
      // (one tap may pass two places that note it: counted once)
      if ((kind === 'open' || kind === 'pdf' || kind === 'link') && trackedAt[k] && now - trackedAt[k] < 3000) return;
      trackedAt[k] = now;
      // the paper's own keywords (from its record) go with it
      if (ref.keywords && ref.keywords.length) {
        var via = { s: ref.keywords.slice(0, 40) };
        Object.keys((extra && extra.via) || {}).forEach(function (n) { via[n] = extra.via[n]; });
        extra = { stars: extra && extra.stars, via: via };
      }
      OWN.track(kind, ref, extra);
    } catch (e) { /* noting what was done never gets in the way of doing it */ }
  }
  /** What brought a Public library paper: the authors, journals and searches you read (their keys), and the keywords matched. */
  function feedVia(x) {
    var f = [], k = [];
    ((x && x.sources) || []).forEach(function (src) {
      if (src.key && /^r:/.test(src.key) && f.indexOf(src.key) < 0) f.push(src.key);
      (src.matched || []).forEach(function (g) {
        String(g).split(',').forEach(function (w) { w = w.trim(); if (w && k.indexOf(w) < 0) k.push(w); });
      });
    });
    return f.length || k.length ? { f: f, k: k } : null;
  }

  // suggestions about the search logic wait for this many papers kept or put away; a rule is judged from FEW papers on
  var SUG = { min: 200, few: 6, little: 0.2, well: 0.6, quiet: 90 * 86400000, late: 14 * 86400000 };
  var SUG_STOP = {};
  ('a an and are as at be between by can do does for from has have how in into is it its of on or our than that the their these this those to ' +
    'using use via vs was we were what when which while who why with without study studies analysis new novel based role roles effect effects ' +
    'evidence across among during after before under over reveals reveal identifies identify associated association towards toward approach ' +
    'model models data review not but all one two three high low non case report reports results').split(' ').forEach(function (w) { SUG_STOP[w] = 1; });

  /** The words of a title worth counting: single words (four letters or more) and pairs of neighbours. */
  function titleTerms(title) {
    var w = U.fold(title || '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean), out = {};
    function fine(x, least) { return x.length >= least && !SUG_STOP[x] && !/^\d+$/.test(x); }
    for (var i = 0; i < w.length; i++) {
      if (fine(w[i], 4)) out[w[i]] = 1;
      if (i + 1 < w.length && fine(w[i], 3) && fine(w[i + 1], 3)) out[w[i] + ' ' + w[i + 1]] = 1;
    }
    return Object.keys(out);
  }
  /** Every word of your logic and keywords, folded: the keywords on papers, Concepts and their keywords, what each follow asks for. */
  function knownWords() {
    var known = {};
    function add(t) { t = U.fold(String(t || '').replace(/^@/, '')).replace(/[^a-z0-9]+/g, ' ').trim(); if (t) known[t] = 1; }
    function groups(list) { (list || []).forEach(function (g) { String(g).split(/[,|]/).forEach(add); }); }
    OWN.tagCounts().forEach(function (t) { add(t.tag); });
    OWN.concepts().forEach(function (c) { add(c.name); (c.words || []).forEach(add); });
    OWN.aliasList().forEach(function (a) { add(a.name); (a.aliases || []).forEach(add); });
    var inLogic = {};
    function logic(list) { (list || []).forEach(function (g) { String(g).split(/[,|]/).forEach(function (t) { t = U.fold(t.replace(/^\s*@/, '')).trim(); if (t) inLogic[t] = 1; }); }); }
    OWN.follows().forEach(function (f) { groups(f.keywords); logic(f.keywords); });
    [OWN.journalGroups().groups, OWN.authorGroups().groups, OWN.simpleKeywords()].forEach(function (l) { groups(l); logic(l); });
    return { known: known, inLogic: inLogic };
  }

  /**
   * What the notes say. { sum, decided, enough, little: [rule], quiet: [rule], well: [rule], add: [word], noise: [word],
   * authors: [person], queue: [paper] }. A rule: { follow | word, name, kept, out, last }.
   */
  function usageInsights(now) {
    now = now || Date.now();
    var rows = OWN.usageRows();
    function rejected(r) { return r.low > 0 || r.removed > 0; }
    function liked(r) { return !rejected(r) && (r.saved > 0 || r.stars > 0 || r.pdfs > 0); }
    function strong(r) { return r.stars >= 2 || r.pdfs > 0; }
    var kept = rows.filter(liked), out = rows.filter(rejected);
    var since = rows.reduce(function (m, r) { return r.first && (!m || r.first < m) ? r.first : m; }, 0);
    var res = { sum: { papers: rows.length, kept: kept.length, out: out.length, pdfs: rows.filter(function (r) { return r.pdfs > 0; }).length, since: since },
      decided: kept.length + out.length, enough: false, little: [], quiet: [], well: [], add: [], noise: [], authors: [], queue: [] };
    res.enough = res.decided >= SUG.min;

    // kept, but not read: two or three stars and its PDF never opened, or saved two weeks ago and never opened
    kept.filter(function (r) {
      return r.saved > 0 && r.pdfs === 0 && (r.stars >= 2 || (r.opens === 0 && now - r.saved >= SUG.late));
    }).slice(0, 40).forEach(function (r) {
      if (res.queue.length >= 10) return;
      var ref = M.normalizeRef({ title: r.title, authors: r.authors, journal: r.journal, doi: /^doi:/.test(r.key) ? r.key.slice(4) : '', pmid: /^pmid:/.test(r.key) ? r.key.slice(5) : '' });
      var id = OWN.checkDuplicates([ref])[0];
      if (id === null || id === undefined) return;
      res.queue.push({ id: id, title: r.title, stars: r.stars, saved: r.saved, opened: r.opens > 0 });
    });
    if (!res.enough) return res;

    // each author, journal or search you read, and each keyword that matched: what became of the papers it brought
    var fs = {}, ws = {}, shown = {};
    function tally(map, k, r) {
      var t = map[k] || (map[k] = { kept: 0, out: 0, last: 0, first: 0 });
      if (liked(r)) { t.kept++; t.last = Math.max(t.last, r.saved || r.last); } else if (rejected(r)) t.out++;
      if (r.first && (!t.first || r.first < t.first)) t.first = r.first;
    }
    rows.forEach(function (r) {
      r.follows.forEach(function (k) { tally(fs, k, r); });
      r.words.forEach(function (w) { var k = U.fold(w).trim(); if (!shown[k]) shown[k] = w; tally(ws, k, r); });
    });
    function verdict(t) {
      var n = t.kept + t.out;
      if (n >= SUG.few && t.kept / n <= SUG.little) return 'little';
      if (n >= SUG.few && t.kept / n >= SUG.well) return 'well';
      if (n >= 3 && t.first && now - t.first >= SUG.quiet && (!t.last || now - t.last >= SUG.quiet)) return 'quiet';
      return '';
    }
    var vocab = knownWords();
    OWN.follows().forEach(function (f) {
      var t = fs['r:' + U.fold(f.label)], v = t ? verdict(t) : '';
      if (v) res[v].push({ follow: f, name: f.kind === 'author' ? displayName(f.label) : f.label, kept: t.kept, out: t.out, last: t.last });
    });
    Object.keys(ws).forEach(function (k) {
      var t = ws[k], v = verdict(t), concept = shown[k].charAt(0) === '@';
      // (a keyword no longer in your logic has nothing left to suggest)
      if (!v || !vocab.inLogic[U.fold(shown[k].replace(/^@/, '')).trim()]) return;
      res[v].push({ word: shown[k].replace(/^@/, ''), concept: concept, name: U.capital(shown[k].replace(/^@/, '')), kept: t.kept, out: t.out, last: t.last });
    });
    ['little', 'quiet', 'well'].forEach(function (v) {
      res[v].sort(function (a, b) { return (b.kept + b.out) - (a.kept + a.out) || (a.name < b.name ? -1 : 1); });
      res[v] = res[v].slice(0, 12);
    });

    // words of the titles: common in what you keep and rare in what you put away (to add), or the other way round
    var good = {}, bad = {};
    kept.forEach(function (r) { titleTerms(r.title).forEach(function (t) { good[t] = (good[t] || 0) + 1; }); });
    out.forEach(function (r) { titleTerms(r.title).forEach(function (t) { bad[t] = (bad[t] || 0) + 1; }); });
    function isKnown(t) {
      if (vocab.known[t]) return true;
      // a single word that is part of one of your keywords is known too
      return t.indexOf(' ') < 0 && Object.keys(vocab.known).some(function (k) { return (' ' + k + ' ').indexOf(' ' + t + ' ') >= 0; });
    }
    function pick(mine, other, least) {
      var list = Object.keys(mine).filter(function (t) { return mine[t] >= least && (other[t] || 0) * 4 <= mine[t] && !isKnown(t); })
        .map(function (t) { return { word: t, name: U.capital(t), kept: good[t] || 0, out: bad[t] || 0, n: mine[t] }; });
      list.sort(function (a, b) { return b.n - a.n || (b.word.indexOf(' ') >= 0) - (a.word.indexOf(' ') >= 0) || (a.word < b.word ? -1 : 1); });
      // a pair says more than its words: a single word goes when a pair with it is as common (or nearly)
      var pairs = list.filter(function (x) { return x.word.indexOf(' ') >= 0; });
      return list.filter(function (x) {
        return x.word.indexOf(' ') >= 0 || !pairs.some(function (p) { return (' ' + p.word + ' ').indexOf(' ' + x.word + ' ') >= 0 && p.n * 10 >= x.n * 7; });
      }).slice(0, 8);
    }
    res.add = pick(good, bad, 3);
    res.noise = pick(bad, good, 4);

    // authors of several papers you kept, whom you do not read
    var R = TESS.reading, read = {}, as = {};
    OWN.follows().forEach(function (f) { if (f.kind === 'author') read[R.personKey(R.libraryName(f.label))] = 1; });
    kept.forEach(function (r) {
      var seen = {};
      r.authors.forEach(function (a) {
        var k = R.personKey(a);
        if (!k || read[k] || seen[k]) return;
        seen[k] = 1;
        var t = as[k] || (as[k] = { name: a, n: 0, strong: 0, row: r });
        t.n++; if (strong(r)) t.strong++;
        if (a.length > t.name.length) t.name = a;
      });
    });
    res.authors = Object.keys(as).map(function (k) { return as[k]; }).filter(function (t) { return t.n >= 3; })
      .sort(function (a, b) { return b.n - a.n || b.strong - a.strong || (a.name < b.name ? -1 : 1); }).slice(0, 8);
    return res;
  }

  function openSuggestions() {
    var body = h('div.tools.suggestions');
    var view = frame('Suggestions', null, body);
    function row(ic, label, hint, action) {
      if (!action) return h('div.tool.is-plain', icon(ic), h('span.tool-text', h('span.tool-label', label), hint ? h('span.tool-hint', hint) : null));
      return h('button.tool', { type: 'button', onclick: guard(action) },
        icon(ic), h('span.tool-text', h('span.tool-label', label), hint ? h('span.tool-hint', hint) : null), h('span.tool-go', { 'aria-hidden': 'true' }, icon('next', 18)));
    }
    function section(title, note, rows) {
      if (!rows.length) return;
      body.appendChild(h('h2.form-section', title));
      if (note) body.appendChild(h('p.sheet-note.sug-note', note));
      body.appendChild(h('div.tool-group', rows));
    }
    function day(t) { return new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }); }
    function keptOf(x) { return 'Kept ' + x.kept + ' of ' + (x.kept + x.out) + '.'; }
    function toKeywords() { showRoot('library'); if (roots.library && roots.library.showSub) roots.library.showSub('concepts'); }
    function ruleRow(x, tail) {
      if (x.follow) return row(x.follow.kind === 'author' ? 'author' : x.follow.kind === 'journal' ? 'journal' : 'search', x.name, tail + ' Tap to change its keywords or stop reading.',
        function () {
          // its menu (keywords, stop reading: each asks first); once it is no longer read, the list is drawn again
          var n = OWN.follows().length, tries = 0;
          roots.feed.manageFollow(x.follow);
          var t = root.setInterval(function () {
            if (++tries > 120 || !body.isConnected) { root.clearInterval(t); return; }
            if (OWN.follows().length !== n) { root.clearInterval(t); guard(render)(); }
          }, 500);
        });
      return row('hash', x.name + (x.concept ? ' (Concept)' : ''), tail + ' Tap for your Keywords.', toKeywords);
    }
    function render() {
      D.clear(body);
      var on = OWN.usageOn(), I = usageInsights();
      body.appendChild(h('div.summary',
        h('p.summary-big', plural(I.sum.papers, 'paper') + ' noted'),
        h('p.summary-sub', I.sum.papers ? I.sum.kept + ' kept, ' + I.sum.out + ' put away, ' + I.sum.pdfs + ' with the PDF read' + (I.sum.since ? ', since ' + day(I.sum.since) : '') + '.'
          : 'Nothing yet.')));
      body.appendChild(h('p.sheet-note.sug-lead', (on ? 'From the papers you open, read, save, star and swipe away.' : 'Activity notes are off (Export and settings).') +
        ' These are only suggestions: nothing changes unless you tap one and confirm.'));
      if (!I.enough) body.appendChild(h('p.sheet-note.sug-wait', 'Suggestions about your search logic come after about ' + SUG.min + ' papers kept or put away. So far: ' + I.decided + '.'));
      section('Bring little', 'Most of what these brought, you put away.', I.little.map(function (x) { return ruleRow(x, keptOf(x)); }));
      section('Quiet for three months', 'Nothing kept from these lately.', I.quiet.map(function (x) {
        return ruleRow(x, (x.last ? 'Last kept ' + day(x.last) : 'Nothing kept yet') + ' (' + plural(x.kept + x.out, 'paper') + ').');
      }));
      section('Keywords to add', 'Often in the titles of papers you keep, and not among your keywords.', I.add.map(function (x) {
        return row('plus', x.name, 'In ' + plural(x.kept, 'paper') + ' you kept, ' + x.out + ' you put away. Tap to add.', function () {
          D.dialog({ title: 'Add \u201c' + x.name + '\u201d to your keywords?', body: 'It joins your keywords, with no papers yet. To have it bring papers, use it in your search logic under Keywords.',
            confirm: 'Add', cancel: 'Not now', onConfirm: guard(function () {
              var made = OWN.addTag(x.name);
              D.toast(made === false ? 'You have that keyword already' : 'Added to your keywords');
              render();
            }) });
        });
      }));
      section('Often in papers you put away', 'Words in the titles of papers you swiped out of scope or removed. Nothing to tap: for you to judge.', I.noise.map(function (x) {
        return row('close', x.name, x.out + ' put away, ' + x.kept + ' kept.');
      }));
      section('Authors to read', 'In several papers you kept; you do not read them yet.', I.authors.map(function (x) {
        return row('author', displayName(x.name), 'In ' + plural(x.n, 'paper') + ' you kept. Tap for their page.', function () {
          var r = x.row;
          openAuthor(x.name, M.normalizeRef({ title: r.title, authors: r.authors, journal: r.journal, doi: /^doi:/.test(r.key) ? r.key.slice(4) : '', pmid: /^pmid:/.test(r.key) ? r.key.slice(5) : '' }));
        });
      }));
      section('Kept, not read yet', null, I.queue.map(function (x) {
        return row('file', x.title || 'Untitled', (x.stars ? new Array(x.stars + 1).join('\u2605') + ' ' : '') + (x.stars >= 2 ? 'PDF not read yet.' : 'Saved ' + day(x.saved) + ', not opened.'),
          function () { if (S.get(x.id)) openDetail(x.id); else render(); });
      }));
      section('Working well', 'Most of what these brought, you kept.', I.well.map(function (x) {
        return row(x.follow ? (x.follow.kind === 'author' ? 'author' : x.follow.kind === 'journal' ? 'journal' : 'search') : 'hash', x.name + (x.concept ? ' (Concept)' : ''), keptOf(x));
      }));
      if (I.enough && !(I.little.length + I.quiet.length + I.add.length + I.noise.length + I.authors.length + I.queue.length + I.well.length))
        body.appendChild(h('p.sheet-note.sug-wait', 'Nothing to suggest for now.'));
    }
    view.onShow = guard(render);
    push(view);
  }

  // =====================================================================
  // A paper someone brought in (Public library, a message thread): a box that opens to a preview with Add to library
  // =====================================================================

  // a date as milliseconds; sorting asks for each paper's date many times, so each date text is read once
  var whenMemo = Object.create(null);
  function whenOf(at) {
    var k = String(at === null || at === undefined ? '' : at);
    var got = whenMemo[k];
    if (got !== undefined) return got;
    var t = Date.parse(/^\d{4}$/.test(at || '') ? at + '-07-01' : /^\d{4}-\d{2}$/.test(at || '') ? at + '-15' : at);
    return (whenMemo[k] = isNaN(t) ? 0 : t);
  }
  /** For the time slider: when a date's period ends (a year: its last day, a month: its last day; a full date: that day),
   *  so a paper dated only 2026 counts as recent all year. 0 when there is no date. */
  function endOf(at) {
    var s = String(at === null || at === undefined ? '' : at);
    var t = /^\d{4}$/.test(s) ? Date.parse(s + '-12-31') : /^\d{4}-\d{2}$/.test(s) ? Date.parse(s + '-01') + 31 * 86400000 - 1 : Date.parse(s);
    return isNaN(t) ? 0 : t;
  }

  var ROLE = { shared: 'shared this', sent: 'sent this', published: 'published this', journal: 'published this', search: 'matched this' };

  // Standard abbreviations of words in journal titles (ISO 4 style, as in PubMed): Nature Neuroscience -> Nat Neurosci.
  var JOURNAL_WORDS = {
    academy: 'Acad', acta: 'Acta', advances: 'Adv', aging: 'Aging', alzheimers: 'Alzheimers', american: 'Am', analytical: 'Anal', anatomy: 'Anat',
    annals: 'Ann', annual: 'Annu', applied: 'Appl', archives: 'Arch', association: 'Assoc', behavior: 'Behav', behavioral: 'Behav', behavioural: 'Behav',
    biochemistry: 'Biochem', biochemical: 'Biochem', bioinformatics: 'Bioinformatics', biological: 'Biol', biology: 'Biol', biomedical: 'Biomed',
    biomedicine: 'Biomed', biophysics: 'Biophys', biophysical: 'Biophys', biotechnology: 'Biotechnol', brain: 'Brain', british: 'Br', bulletin: 'Bull',
    cancer: 'Cancer', cardiology: 'Cardiol', cell: 'Cell', cellular: 'Cell', cerebral: 'Cereb', chemical: 'Chem', chemistry: 'Chem', clinical: 'Clin',
    cognitive: 'Cogn', communications: 'Commun', comparative: 'Comp', computational: 'Comput', current: 'Curr', dementia: 'Dement', development: 'Dev',
    developmental: 'Dev', disease: 'Dis', diseases: 'Dis', disorders: 'Disord', ecology: 'Ecol', endocrinology: 'Endocrinol', engineering: 'Eng',
    environmental: 'Environ', epidemiology: 'Epidemiol', european: 'Eur', evolution: 'Evol', evolutionary: 'Evol', experimental: 'Exp', frontiers: 'Front',
    general: 'Gen', genetics: 'Genet', genomics: 'Genomics', geriatric: 'Geriatr', health: 'Health', human: 'Hum', immunology: 'Immunol', international: 'Int',
    investigation: 'Invest', journal: 'J', letters: 'Lett', medical: 'Med', medicine: 'Med', metabolism: 'Metab', methods: 'Methods', microbiology: 'Microbiol',
    molecular: 'Mol', national: 'Natl', nature: 'Nat', neural: 'Neural', neurobiology: 'Neurobiol', neurochemistry: 'Neurochem', neurodegeneration: 'Neurodegener',
    neurological: 'Neurol', neurology: 'Neurol', neuropathologica: 'Neuropathol', neuropathology: 'Neuropathol', neurophysiology: 'Neurophysiol',
    neuropsychopharmacology: 'Neuropsychopharmacol', neuroscience: 'Neurosci', neurosciences: 'Neurosci', neurosurgery: 'Neurosurg', nucleic: 'Nucleic',
    oncology: 'Oncol', opinion: 'Opin', pathology: 'Pathol', pharmacology: 'Pharmacol', physical: 'Phys', physics: 'Phys', physiology: 'Physiol',
    proceedings: 'Proc', psychiatric: 'Psychiatr', psychiatry: 'Psychiatry', psychological: 'Psychol', psychology: 'Psychol', public: 'Public',
    quarterly: 'Q', research: 'Res', review: 'Rev', reviews: 'Rev', royal: 'R', science: 'Sci', sciences: 'Sci', scientific: 'Sci', society: 'Soc',
    surgery: 'Surg', systems: 'Syst', technology: 'Technol', therapy: 'Ther', translational: 'Transl', united: 'U', states: 'S'
  };
  var JOURNAL_SKIP = { of: 1, the: 1, and: 1, '&': 1, in: 1, for: 1, on: 1 };

  /** A journal's name for a tag: as it is when short, else abbreviated word by word (Acta Neuropathologica -> Acta Neuropathol). */
  // journals whose short name is not made from their words
  var JOURNAL_KNOWN = { 'proceedings of the national academy of sciences of the united states of america': 'Proc Natl Acad Sci USA',
    'proceedings of the national academy of sciences': 'Proc Natl Acad Sci USA', 'pnas': 'PNAS' };
  function shortJournal(name) {
    name = String(name || '').replace(/\s*[:(].*$/, '').trim();
    var known = JOURNAL_KNOWN[U.fold(name)];
    if (known) return known;
    if (name.length <= 16) return name;
    var words = name.split(/\s+/);
    if (words.length === 1) return name;
    return words.filter(function (w) { return !JOURNAL_SKIP[w.toLowerCase()]; }).map(function (w) {
      var k = U.fold(w).replace(/[^a-z]/g, ''), short = JOURNAL_WORDS[k];
      // a word kept whole keeps its apostrophe (Alzheimer's, not Alzheimers)
      if (short && /['\u2019]/.test(w) && short.toLowerCase() === k) return w.replace(/[.,]$/, '');
      return short || w.replace(/[.,]$/, '');
    }).join(' ');
  }

  /** The keyword groups (words joined by commas, all must appear) that a folded title and abstract match. */
  /**
   * Who brought a paper in, pooled: the authors you read ("wrote this") and the journal ("published this", or "wrote this
   * in" after the authors), then the keyword tags it matched once; searches likewise ("matched this"); each share or send on its own line.
   */
  /**
   * A Concept as a chip, wherever it appears (logic strings, matched keywords): a dashed border, and the number of
   * keywords it holds in front of its name. concepts: whose Concepts (someone else's shared logic), else yours.
   */
  function conceptTag(name, spec, concepts, noCount) {
    var ck = TESS.logic.canonWords(name).join(' ');
    var c = (concepts || S.concepts()).filter(function (x) { return x && x.name && TESS.logic.canonWords(x.name).join(' ') === ck; })[0];
    var n = c ? (c.words || []).length : 0;
    return h(spec || 'span.kw-chip', { 'class': 'is-concept' + (c ? '' : ' is-missing'), style: '--c:' + labelColour(name),
      title: c ? (c.words || []).join(', ') : 'No such Concept' }, noCount ? null : h('span.concept-n', String(n)), c ? c.name : name);
  }

  function sourceLines(x, noteFor, openNote) {
    var lines = [];
    function pool(role, list) {
      if (!list.length) return;
      // what brought it in, as the logic says it: a Concept used in the logic stays that Concept (@name), a keyword stays
      // the keyword
      var words = [];
      list.forEach(function (src) {
        (src.matched || []).forEach(function (g) {
          String(g).split(',').forEach(function (w) {
            w = w.trim();
            if (!w) return;
            if (words.map(U.fold).indexOf(U.fold(w)) < 0) words.push(w);
          });
        });
      });
      words.sort(function (a, b) { return a.replace(/^@/, '').length - b.replace(/^@/, '').length; });
      if (simple()) words = [];   // (the Simple version shows no keywords: only who shared or sent a paper, or the search that found it)
      function tags(l) { return l.map(function (src) { return h('span.ltag.is-who', { style: '--c:' + labelColour(src.name) }, src.name); }); }
      // names joined as in a sentence: A, B and C
      function joined(l) {
        var out = [];
        tags(l).forEach(function (t, i) { if (i) out.push(h('span.src-sep', i === l.length - 1 ? 'and' : ',')); out.push(t); });
        return out;
      }
      // the authors and journals you read are not named here: they are in yellow in the paper's citation; only the
      // Concepts and keywords that brought it in are (a search: its name too)
      if (role === 'published' && !words.length) return;
      var who = role === 'published' ? null : [tags(list), h('span', ROLE[role])];
      function wordTag(w, faint) {
        var t = w.charAt(0) === '@' ? conceptTag(w.slice(1), 'span.ltag', null, true) : h('span.ltag', { 'class': isConceptName(w) ? 'is-cname' : '', style: '--c:' + labelColour(w) }, w);
        if (faint) t.classList.add('is-unmet');
        return t;
      }
      // a search logic of more than one word (AND, OR): the logic itself, its words the paper has bright, the others faint
      var lg = [];
      list.forEach(function (src) {
        (src.logic || []).forEach(function (line) {
          var key = line.map(function (p) { return p.map(function (x) { return U.fold(x.term); }).join('|'); }).join('&');
          if (lg.some(function (y) { return y.key === key; })) return;
          lg.push({ key: key, line: line });
        });
      });
      var asLogic = !simple() && lg.length && (lg.length > 1 || lg.some(function (y) { return y.line.length > 1 || y.line.some(function (p) { return p.length > 1; }); }));
      function op(w) { return h('span.src-op', w); }
      function logicNodes() {
        var out = [];
        lg.forEach(function (y, li) {
          if (li) out.push(op('OR'));
          var many = lg.length > 1 && y.line.length > 1;
          if (many) out.push(h('span.src-paren', '('));
          y.line.forEach(function (p, pi) {
            if (pi) out.push(op('AND'));
            if (p.length > 1) out.push(h('span.src-paren', '('));
            p.forEach(function (x, xi) { if (xi) out.push(op('OR')); out.push(wordTag(x.term, !x.hit)); });
            if (p.length > 1) out.push(h('span.src-paren', ')'));
          });
          if (many) out.push(h('span.src-paren', ')'));
        });
        return out;
      }
      lines.push(h('span.pcard-src',
        who ? h('span.src-who', who) : null,
        asLogic ? h('span.src-matched.is-logic', logicNodes())
          : words.length ? h('span.src-matched', words.map(function (w) { return wordTag(w); })) : null));
    }
    var srcs = x.sources || [];
    pool('published', srcs.filter(function (s) { return s.role === 'published' || s.role === 'journal'; }));
    pool('search', srcs.filter(function (s) { return s.role === 'search'; }));
    srcs.filter(function (s) { return s.role === 'shared' || s.role === 'sent'; }).forEach(function (src) {
      var withNote = noteFor(src);
      lines.push(h('span.pcard-src', h('span.ltag.is-who', { style: '--c:' + labelColour(src.name) }, src.name), ' ' + ROLE[src.role] + (withNote ? ' ' : ''),
        withNote ? quiet(h('button.feed-note', { type: 'button', 'aria-label': 'Open their note', onclick: openNote }, 'with a note', icon('quill', 14))) : null));
    });
    return lines;
  }

  /**
   * The authors of a paper that you read (the sources that brought it in), by their place in its list of authors:
   * an author's name as read ("Tyto Alba") against the paper's ("Alba, Tyto" or "Alba, T"): family name and first
   * initial.
   */
  function readAuthors(x) {
    var r = x.ref, out = [];
    var names = (x.sources || []).filter(function (s) { return s.role === 'published'; }).map(function (s) { return U.fold(s.name || ''); });
    if (!names.length) return out;
    (r.authors || []).forEach(function (a, i) {
      var parts = String(a).split(','), fam = U.fold(parts[0] || '').trim(), given = U.fold(parts[1] || '').trim();
      if (!fam) return;
      var hit = names.some(function (n) {
        var w = n.split(/\s+/).filter(Boolean);
        return w.indexOf(fam) >= 0 && (!given || n.charAt(0) === given.charAt(0));
      });
      if (hit) out.push(i);
    });
    return out;
  }
  /**
   * The citation line: Keller et al. (2025) Brain. An author you read is in yellow: the first author's name, or after
   * it (Keller, Alba et al.); a journal you read, in yellow too.
   */
  function citeNodes(x) {
    var r = x.ref, au = r.authors || [];
    function fam(i) { return String(au[i]).split(',')[0]; }
    var hits = readAuthors(x), out = [];
    if (au.length) {
      out.push(hits.indexOf(0) >= 0 ? h('span.cite-hit', fam(0)) : fam(0));
      hits.filter(function (i) { return i > 0; }).forEach(function (i) { out.push(', '); out.push(h('span.cite-hit', fam(i))); });
      if (au.length > 1 + hits.filter(function (i) { return i > 0; }).length) out.push(' et al.');
    }
    if (r.year) out.push((out.length ? ' ' : '') + '(' + r.year + ')');
    return out;
  }
  /** A paper in the Public library as a box: like the Personal library's, tagged with who brought it in, and how long ago. */
  function paperBox(x, ctx) {
    var r = x.ref;
    var first = r.authors && r.authors.length ? String(r.authors[0]).split(',')[0] : '';
    var who = first ? first + (r.authors.length > 1 ? ' et al.' : '') : '';
    var meta = [who, r.year ? '(' + r.year + ')' : ''].filter(function (v) { return v; }).join(' ');
    // a journal you read: its name in yellow
    var journalRead = (x.sources || []).some(function (s) { return s.role === 'journal'; });
    var role = x.sources && x.sources[0] ? x.sources[0].role : '';
    var pubAt = r.published || (x.share && x.share.published) || (role === 'published' || role === 'journal' || role === 'search' ? x.at : '');
    var pubDays = pubAt ? (Date.now() - whenOf(pubAt)) / 86400000 : Infinity;
    var ago = pubDays < 365 && /^\d{4}-\d/.test(String(pubAt)) ? agoText(pubAt) : '';
    var noteShown = false;
    function openNote() {
      if (!card.classList.contains('is-open')) toggleFeedPreview(card, x, ctx);
      var n = card.querySelector('.sender-note');
      if (n) root.setTimeout(function () { n.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 260);
    }
    var card = h('div.pcard', { role: 'listitem', tabindex: '0', 'aria-label': (r.title || 'Untitled') + (meta ? ', ' + meta : '') },
      h('div.pcard-head',
        h('span.pcard-title', r.title || 'Untitled'),
        meta || r.journal || ago ? h('span.pcard-meta', citeNodes(x), r.journal ? h('i' + (journalRead ? '.cite-hit' : ''), (meta ? ' ' : '') + r.journal) : null,
          ago ? h('span.pcard-ago', ((meta || r.journal) ? ' ' : '') + '(' + ago + ')') : null) : null,
        h('span.pcard-tags', sourceLines(x, function (src) {
          var withNote = !noteShown && x.share && x.share.note && (src.role === 'shared' || src.role === 'sent');
          if (withNote) noteShown = true;
          return withNote;
        }, openNote))),
      h('div.pcard-fold', h('div.pcard-fold-inner')));
    if (ctx.panel && !card.swipeOf) card.swipeOf = { x: x, ctx: ctx };   // its Share button opens the panel's box
    var lowHere = !!(ctx.isLow && ctx.isLow(x));
    if (x.copied) {
      // the Public library: saved during this visit, its green line has the pen and Share; from the next visit on (or
      // out of scope) the line alone, the paper's tools being behind its three dots like any other's. Out of scope and
      // no longer in your Personal library: no green line at all
      var plain = !!ctx.copiedNow && (lowHere || !ctx.copiedNow(x));
      if (!(lowHere && ctx.copiedNow && S.checkDuplicates([r])[0] == null)) markCopied(card, !plain, plain);
    }
    if (lowHere) markLow(card, true);
    var rk = TESS.records && TESS.records.known(r);
    if (retractedRef(r) || (rk && rk.retracted)) markRetracted(card, true);
    // where else it is kept (Zenodo, the NIMH Data Archive ...): purple chips under that line
    var repos = repoChips(r, 'span'), head = card.querySelector('.pcard-head'), tags = card.querySelector('.pcard-tags');
    if (repos && head) head.insertBefore(repos, tags);
    // its tools, as in the Personal library: the pen (the paper's details, to change and add to your Personal library;
    // the one there if it is in it already), its free PDF to read (it stays in the Public library), its page at the
    // publisher. On the citation's last line when they fit there (placeCorner), else at the bottom right
    var pen = h('button.pcard-edit', { type: 'button', 'aria-label': 'Edit and add to your Personal library', title: 'Edit', onclick: guard(function (e) {
      e.stopPropagation(); e.preventDefault();
      var id = S.checkDuplicates([r])[0];
      if (id !== null && id !== undefined && S.get(Number(id))) openEdit(Number(id)); else openEdit(null, r);
    }) }, icon('edit', 16));
    var acts = [pen, readPdfButton(r), preprintTool(card, r, null, x), publisherLink(r)].filter(Boolean);
    if (tags) {
      tags.classList.add('has-acts'); tags.appendChild(h('span.pcard-acts.is-public', acts));
      // no line under the citation (nothing to say about what brought it): on a row of their own at the right
      if (!tags.querySelector('.pcard-src')) tags.classList.add('acts-row');
      root.requestAnimationFrame(function () { placeCorner(card); });
    }
    // (held: papers are chosen, where that is possible)
    if (ctx.choose) ctx.choose(card, x, function () { toggleFeedPreview(card, x, ctx); });
    else card.addEventListener('click', guard(function (e) {
      if (card.swipedAt && Date.now() - card.swipedAt < 400) { e.preventDefault(); return; }
      if (textChosen()) return;   // held to select text: the paper stays as it is
      toggleFeedPreview(card, x, ctx);
    }));
    if (ctx.swipe) swipeable(card, x, ctx);
    return card;
  }

  /**
   * A paper just swiped left, on screen: its box keeps its height, and only its title (faint) and the red line stay
   * (keywords, sources, the abstract and the rest go). Off: as it was.
   */
  function redNow(card, on) {
    if (on && card.offsetHeight && !card.classList.contains('is-red-now')) {
      card.style.height = card.offsetHeight + 'px';
      card.classList.add('is-red-now');
    } else if (!on) {
      card.classList.remove('is-red-now');
      card.style.height = '';
    }
  }
  /** A low-priority paper: a faint grey outline, fainter text, and a line saying so. */
  function markLow(card, on) {
    redNow(card, on);
    card.classList.toggle('is-low', on);
    var head = card.querySelector('.pcard-head'), line = card.querySelector('.pcard-lowline');
    if (on && !line && head) head.appendChild(h('span.pcard-lowline', 'This paper is out of scope. Tap to override.'));
    if (!on && line) line.parentNode.removeChild(line);
  }

  /**
   * Swiping a paper (finger or mouse).
   * With ctx.panel (the Personal and Public libraries): to the right, the paper's panel opens under its title (its note,
   * kept as it is typed, Send privately, Share publicly); while it is open, nothing swipes (its tick, or a tap
   * elsewhere, closes it). To the left: in the Public library out of scope (or that taken back), in the Personal library
   * marked to be removed (faint, removed when you leave the library; swiped right, it is kept).
   * With ctx.saveBySwipe too (the Public library): the first swipe to the right saves it to your Personal library (green)
   * with one, two or three stars by how far it went (lit as each mark is passed); the next opens its panel.
   * Without ctx.panel (another member's library): to the right, letting go adds it to your library.
   */
  function swipeable(card, x, ctx) {
    var head = card.querySelector('.pcard-head');
    // an open paper moves as a whole: its head, its panel and its opened part (abstract, buttons)
    function moving() {
      var list = [head], pn = card.querySelector('.pcard-panel'), f = card.classList.contains('is-open') ? card.querySelector('.pcard-fold') : null;
      if (pn) list.push(pn);
      if (f) list.push(f);
      return list;
    }
    function slide(v) { moving().forEach(function (n) { n.style.transform = v; }); }
    var under = h('div.swipe-under', { 'aria-hidden': 'true' },
      h('span.swipe-add', h('span.swipe-stars'), h('span.swipe-word')), h('span.swipe-low', h('span.swipe-low-word')));
    card.insertBefore(under, card.firstChild);
    card.classList.add('is-swipeable');
    card.swipeOf = { x: x, ctx: ctx };   // to open its panel again (after the pen's form)
    var st = null;
    function step() { return Math.max(48, card.clientWidth * 0.16); }
    function levelOf(dx) { var t = step(); return dx >= 3 * t ? 3 : dx >= 2 * t ? 2 : dx >= t ? 1 : 0; }
    function show(dx) {
      var low = ctx.isLow(x), doomed = ctx.isDoomed ? ctx.isDoomed(x) : false;
      slide('translateX(' + dx + 'px)');
      var right = dx > 0;
      under.classList.toggle('to-right', right);
      under.classList.toggle('to-left', !right);
      var word = under.querySelector('.swipe-word'), stars = under.querySelector('.swipe-stars');
      D.clear(stars);
      var bySave = ctx.saveBySwipe && !low && !card.querySelector('.pcard-panel') && !card.classList.contains('is-copied');
      if (right && (ctx.panel || low || doomed) && !bySave) {
        var armed = dx >= step();
        st.level = armed ? 1 : 0;
        word.textContent = low || doomed ? (armed ? (doomed ? 'Keep it' : ctx.saveBySwipe ? 'Save to your Personal library' : 'Back in scope') : '') :
          card.querySelector('.pcard-panel') ? (armed ? 'Close' : '') : (armed ? 'Share' : 'Keep going');
        under.classList.toggle('is-armed', armed);
        card.classList.toggle('arm-ok', armed);
        card.classList.remove('arm-low');
      } else if (right) {
        var n = bySave ? levelOf(dx) : dx >= step() ? 1 : 0;
        if (st.level !== n && n > (st.level || 0) && bridge && bridge.vibrate) { try { bridge.vibrate(12); } catch (e) { /* no vibration */ } }
        st.level = n;
        // the Public library: three stars, one above the other, lit as each mark is passed
        if (bySave) for (var i = 3; i >= 1; i--) stars.appendChild(h('span.swipe-star', { 'class': i <= n ? 'is-on' : '' }, i <= n ? '\u2605' : '\u2606'));
        word.textContent = n ? (bySave ? 'Save with ' + PRIORITY[n].toLowerCase() : ctx.saveWords ? 'Save to your Personal library' : 'Add to your library') : ctx.rightHint || 'Keep going to add';
        under.classList.toggle('is-armed', n > 0);
        // the outline says, as it goes, what letting go now does: green, it is added
        card.classList.toggle('arm-ok', n > 0);
        card.classList.remove('arm-low');
      } else if (card.querySelector('.pcard-panel')) {
        // the panel open: a swipe to the left only closes it
        var armedC = -dx >= step();
        st.level = armedC ? -1 : 0;
        under.querySelector('.swipe-low-word').textContent = armedC ? 'Close' : '';
        under.classList.toggle('is-armed', armedC);
        card.classList.toggle('arm-ok', armedC);
        card.classList.remove('arm-low');
      } else {
        var armedL = -dx >= step();
        st.level = armedL ? -1 : 0;
        under.querySelector('.swipe-low-word').textContent = doomed ? 'Keep it' : low ? 'Back in scope' : ctx.leftWord || 'Out of scope';
        under.classList.toggle('is-armed', armedL);
        // bright red: letting go marks it low priority, or to be removed (green: no longer low priority, or kept)
        card.classList.toggle('arm-low', armedL && !low && !doomed);
        card.classList.toggle('arm-ok', armedL && (low || doomed));
      }
    }
    function end(commit) {
      if (!st) return;
      var s0 = st;
      st = null;
      var moved = moving();
      moved.forEach(function (n) { n.classList.add('is-returning'); n.style.transform = ''; });
      card.classList.remove('arm-ok', 'arm-low');
      D.clear(under.querySelector('.swipe-stars'));
      root.setTimeout(function () { moved.forEach(function (n) { n.classList.remove('is-returning'); }); card.classList.remove('is-swiping'); under.className = 'swipe-under'; }, 220);
      if (!commit || !s0.on) return;
      card.swipedAt = Date.now();
      var low = ctx.isLow(x), doomed = ctx.isDoomed ? ctx.isDoomed(x) : false;
      // the panel open: a swipe to the left only closes it (nothing marked, nothing removed)
      if (s0.dx < 0 && card.querySelector('.pcard-panel')) { if (s0.level === -1) closePanel(card); return; }
      // marked to be removed: a swipe either way only takes that back (no panel)
      if (doomed && s0.level !== 0) { ctx.undoom(x, card); return; }
      if (s0.dx > 0 && low && s0.dx >= step()) {
        // Public library: straight to green, saved to your Personal library (never back to neutral)
        if (ctx.saveBySwipe && !card.classList.contains('is-copied')) ctx.add(x, card);
        ctx.setLow(x, false, card);
        return;
      }
      if (s0.dx < 0 && s0.level === -1) {
        if (card.classList.contains('is-open')) { card.classList.remove('is-open'); titleToFinger(card, ctx.scroller); }   // swiped away: the open paper closes
        closePanel(card);
        if (ctx.left) ctx.left(x, card); else ctx.setLow(x, !low, card);
        return;
      }
      // the abstract closes: its title where the finger left the screen
      if (s0.dx > 0 && s0.level > 0 && card.classList.contains('is-open')) { card.classList.remove('is-open'); titleToFinger(card, ctx.scroller); }
      // Public library: the first swipe saves it (green, in your Personal library), the next opens its panel
      if (s0.dx > 0 && ctx.saveBySwipe && !card.querySelector('.pcard-panel') && !card.classList.contains('is-copied') && s0.level > 0) { ctx.add(x, card, s0.level); swipeTools(card, x, ctx); return; }
      // swiped right again (Public library), or once (Personal library): the share box, with your note on the paper
      if (s0.dx > 0 && ctx.panel && s0.level > 0) { if (ctx.saveBySwipe) togglePanel(card, x, ctx); else swipeTools(card, x, ctx); return; }
      if (s0.dx > 0 && !ctx.panel && s0.level > 0) ctx.add(x, card);
    }
    // with a mouse (a computer): two buttons doing what a swipe right and a swipe left do (shown only with a mouse: app.css)
    function act(dir) {
      if (panelCard && panelCard !== card) closePanel(panelCard);
      st = { x: 0, y: 0, id: -1, on: true, dx: dir * step(), level: 0 };
      show(st.dx);
      st.dx = dir * step();
      end(true);
    }
    var rightIcon = ctx.saveBySwipe ? 'plus' : ctx.panel ? 'share' : 'plus';
    var rightWord = ctx.saveBySwipe ? 'Save to your Personal library (as a swipe right)' : ctx.panel ? 'Share (as a swipe right)' : 'Add to your library (as a swipe right)';
    var leftWord = (ctx.left ? 'Remove' : ctx.leftWord || 'Out of scope') + ' (as a swipe left)';
    head.appendChild(h('span.pcard-swipe-btns',
      ctx.noLeft ? null : h('button.pcard-swipe-btn.is-left', { type: 'button', title: leftWord, 'aria-label': leftWord, onclick: guard(function (e) { e.stopPropagation(); act(-1); }) }, icon(ctx.left ? 'trash' : 'close', 15)),
      h('button.pcard-swipe-btn.is-right', { type: 'button', title: rightWord, 'aria-label': rightWord, onclick: guard(function (e) { e.stopPropagation(); act(1); }) }, icon(rightIcon, 15))));
    // a red paper (out of scope, or to be removed) does not swipe: a tap keeps it (before anything else hears the tap)
    function isRed() { return card.classList.contains('is-low') || card.classList.contains('is-doomed'); }
    var redDown = null;   // where the finger last went down on the paper (a tap moves less than 10px)
    card.addEventListener('pointerdown', function (e) { redDown = { x: e.clientX, y: e.clientY }; }, true);
    card.addEventListener('click', guard(function (e) {
      if (!isRed() || e.target.closest('.pcard-panel, .swipe-under')) return;
      // the click that ends a swipe (the one that just made it red, or a drag on it now) is not a tap
      var dragged = redDown && (Math.abs(e.clientX - redDown.x) > 10 || Math.abs(e.clientY - redDown.y) > 10);
      if (dragged) { e.stopPropagation(); e.preventDefault(); return; }
      e.stopPropagation(); e.preventDefault();
      var doomed = ctx.isDoomed ? ctx.isDoomed(x) : false;
      if (doomed && ctx.undoom) { ctx.undoom(x, card); return; }
      if (ctx.setLow) ctx.setLow(x, false, card);
    }), true);
    // a swipe starts on the paper's head or, when it is open, anywhere on it (not on its buttons, links or fields)
    card.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('.swipe-under')) return;
      if (isRed()) return;   // red: no swiping
      if (!e.target.closest('.pcard-head') && !e.target.closest('.pcard-panel') && !(card.classList.contains('is-open') && e.target.closest('.pcard-fold'))) return;
      if (e.target.closest('button, a, input, textarea, select') || ctx.off && ctx.off()) return;
      if (panelCard) return;   // a panel open: no swiping (its tick, or a tap elsewhere, closes it)
      st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, dx: 0, level: 0 };
    });
    card.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { st = null; return; }   // a scroll
        if (Math.abs(dx) < 12 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
        st.on = true;
        if (panelCard && panelCard !== card) closePanel(panelCard);   // swiping another paper closes the open panel
        under.style.setProperty('--swipe-h', moving().reduce(function (t, n) { return t + n.offsetHeight; }, 0) + 'px');
        // an open paper is tall: the words come where the finger is, not in the middle
        var tall = card.classList.contains('is-open') || !!card.querySelector('.pcard-panel');
        under.classList.toggle('at-finger', tall);
        if (tall) under.style.setProperty('--swipe-y', Math.max(0, st.y - card.getBoundingClientRect().top) + 'px');
        card.classList.add('is-swiping');
        try { card.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
      }
      if (ctx.noLeft && dx < 0 && !card.querySelector('.pcard-panel')) dx = 0;
      if (ctx.saveBySwipe && dx < 0 && ctx.isLow(x)) dx = 0;   // out of scope already: only a swipe to the right
      st.dx = dx;
      if (e.cancelable) e.preventDefault();
      show(dx);
    });
    card.addEventListener('pointerup', guard(function (e) { if (st && e.pointerId === st.id) end(true); }));
    card.addEventListener('pointercancel', function () { end(false); });
  }

  // ---------------------------------------------------------------- a paper's panel (swiped right)
  // Under the title: the paper's note, kept as it is typed, then Send privately, Share publicly, Send to third-party
  // app and the tick. One panel open at a time;
  // tapping or swiping another paper closes it. The abstract does not open with it.
  var panelCard = null;

  function closePanel(card) {
    if (!card) return;
    var pn = card.querySelector('.pcard-panel');
    if (pn) { if (pn.flush) pn.flush(); pn.parentNode.removeChild(pn); }
    var pen = card.querySelector('.panel-edit');
    if (pen) pen.parentNode.removeChild(pen);
    card.classList.remove('has-panel', 'has-pub-panel');
    if (panelCard === card) panelCard = null;
    // a saved Public library paper keeps its own pen on its green line
    if (card.classList.contains('is-copied') && card.querySelector('.pcard-copied')) markCopied(card, !card.copiedPlain, card.copiedPlain);
  }
  // another paper tapped: closed when the tap ends (closing it as the finger comes down would move the papers under it,
  // and a hold there would not start); another paper swiped: closed as the swipe starts (swipeable)
  // A tap on a paper (outside the panel's own pen, note and buttons) only closes the panel, its note kept: no
  // abstract opens, no PDF is looked for.
  var downAt = null;
  root.document.addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY }; }, true);
  root.document.addEventListener('click', function (e) {
    if (!panelCard) return;
    // a drag (a swipe, which does nothing while the panel is open), not a tap: the panel stays, nothing opens
    if (downAt && Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y) > 16 && e.target.closest && e.target.closest('.pcard') && !e.target.closest('.pcard-panel')) {
      e.stopPropagation(); e.preventDefault(); return;
    }
    if (!root.document.body.contains(panelCard)) { panelCard = null; return; }
    var c = e.target.closest ? e.target.closest('.pcard') : null;
    if (c === panelCard && e.target.closest('.pcard-panel, .panel-edit')) return;
    if (c && c.swipedAt && Date.now() - c.swipedAt < 400) return;   // the click that ends a swipe (the paper ignores it)
    if (e.target.closest && e.target.closest('.overlay, .sheet, #toasts')) return;   // a dialog over it (from its buttons)
    closePanel(panelCard);
    if (c) { e.stopPropagation(); e.preventDefault(); }   // a paper tapped: nothing opens
  }, true);

  function panelKey(x) { return x.ref ? shareKey(x.ref) || 't:' + (x.ref.title || '') : 'id:' + x.id; }
  function togglePanel(card, x, ctx) {
    if (card.querySelector('.pcard-panel')) { closePanel(card); return; }
    if (panelCard) closePanel(panelCard);
    // the panel open: the abstract never is
    if (card.classList.contains('is-open')) { card.classList.remove('is-open'); card.setAttribute('aria-expanded', 'false'); placeCorner(card); }
    var built = buildPanel(card, x, ctx, function () { closePanel(card); });
    var panel = built.panel, pen = built.pen, pub = built.pub;
    var head = card.querySelector('.pcard-head');
    card.insertBefore(panel, head.nextSibling);
    // the pen: right after the paper's last keyword, as tall as the keywords
    // (a Public library paper: after "Copied to your Personal library")
    var chips = head.querySelectorAll('.pcard-tags > .ltag:not(.ltag-add)'), last = chips.length ? chips[chips.length - 1] : null;
    var copied = head.querySelector('.pcard-copied');
    if (pub && copied) {
      // the panel's pen (it opens the panel again after the form) in place of the green line's own
      var own = copied.querySelector('.panel-edit');
      if (own) copied.replaceChild(pen, own); else copied.appendChild(pen);
    }
    else if (last) last.parentNode.insertBefore(pen, last.nextSibling);
    else (head.querySelector('.pcard-meta') || head.querySelector('.pcard-title')).appendChild(pen);
    card.classList.add('has-panel');
    card.classList.toggle('has-pub-panel', pub);
    panelCard = card;
  }

  /** The panel's parts: its note, Send privately, Share publicly, Other apps and Done (onDone). */
  function buildPanel(card, x, ctx, onDone, boxed) {
    var pub = !!x.ref;                   // a Public library paper carries its reference
    var ref = pub ? x.ref : x;
    function mineId() {
      if (!pub) return x.id;
      if (x.have === undefined) x.have = S.checkDuplicates([ref])[0];
      return x.have === null || x.have === undefined ? null : x.have;
    }
    // the note: kept as it is typed (a Public library paper is saved to your Personal library with it)
    var id0 = mineId(), mine0 = id0 === null ? null : S.get(id0);
    var note = h('textarea.input.panel-note', { rows: '3', 'aria-label': 'Your note', placeholder: pub && id0 === null ? 'Write a note (saves the paper with it)' : 'Your note on this paper (optional)' });
    note.value = mine0 && mine0.notes ? mine0.notes : '';
    var timer = null, lastSaved = note.value;
    function saveNote() {
      timer = null;
      var text = note.value;
      if (text === lastSaved) return;
      var id = mineId();
      if (id === null) {
        if (!text.trim()) return;
        ctx.add(x, card);
        id = mineId();
      }
      if (id === null) return;
      patchRef(id, function (fresh) { fresh.notes = text; });
      lastSaved = text;
      if (!pub) x.hasNote = !!text.trim();
      refreshLibrary(false);
      // the open paper shows the note as it now is
      var area = card.querySelector('.pv-note-area');
      if (!pub && area && card.classList.contains('is-open')) { D.clear(area); area.className = 'pv-note-area'; if (text.trim()) noteInline(card, id, 'show'); }
    }
    // the cross over the box's right corner: the note removed
    var noteX = h('button.panel-note-x', { type: 'button', 'aria-label': 'Remove the note', title: 'Remove the note', onclick: guard(function () {
      note.value = '';
      if (timer) root.clearTimeout(timer);
      saveNote();
      noteX.hidden = true;
    }) }, icon('close', 14));
    noteX.hidden = !note.value.trim();
    note.addEventListener('input', function () { noteX.hidden = !note.value.trim(); });
    note.addEventListener('input', function () { if (timer) root.clearTimeout(timer); timer = root.setTimeout(guard(saveNote), 500); });
    note.addEventListener('blur', function () { if (timer) { root.clearTimeout(timer); guard(saveNote)(); } });
    function currentNote() { return note.value.replace(/\s+/g, ' ').trim(); }
    // writing: the screen stays; only when the keyboard leaves hardly any room under the chips do they fold away (the
    // note at the same height), and they come back when the writing ends
    var unfold = null;
    function inPlace(sc, fn) { var y = note.getBoundingClientRect().top; fn(); if (sc) sc.scrollTop += note.getBoundingClientRect().top - y; }
    note.addEventListener('focus', function () {
      var v = card.closest('.view'), r0 = v ? Object.keys(roots).map(function (k) { return roots[k]; }).filter(function (rv) { return rv && rv.el === v; })[0] : null;
      if (!r0 || !r0.foldFilters) return;
      root.setTimeout(guard(function () {   // after the keyboard has come up
        var sc = card.closest('.view-body'), vv = root.visualViewport;
        if (!sc || unfold || doc.activeElement !== note) return;
        var b = sc.getBoundingClientRect(), end = Math.min(b.bottom, vv ? vv.offsetTop + vv.height : root.innerHeight);
        if (end - b.top >= 180) return;
        inPlace(sc, function () { unfold = r0.foldFilters(); });
        keepAboveKeyboard(note);
      }), 360);
    });
    note.addEventListener('blur', function () {
      root.setTimeout(guard(function () {
        if (!unfold || doc.activeElement === note) return;
        var back = unfold; unfold = null;
        if (inPage(note)) inPlace(card.closest('.view-body'), back); else back();
      }), 300);
    });
    // the pen: the paper's form (in the Public library, its copy in your Personal library, saved by the swipe)
    var pen = h('button.panel-edit', { type: 'button', 'aria-label': 'Edit this paper', title: 'Edit', onclick: guard(function (e) {
      if (e) e.stopPropagation();   // on the paper's head: the paper itself does not open
      var id = mineId();
      if (id === null) { ctx.add(x, card); id = mineId(); }
      if (id === null) return;
      // back from the form: the same paper's panel open again, at the same scroll
      var v = card.closest('.view'), sc = card.closest('.view-body'), top0 = sc ? sc.scrollTop : 0, key = panelKey(x);
      closePanel(card);
      openEdit(id, null, function () {
        root.setTimeout(guard(function () {
          var again = v ? Array.prototype.filter.call(v.querySelectorAll('.pcard'), function (c) { return c.swipeOf && panelKey(c.swipeOf.x) === key; })[0] : null;
          if (again && !again.querySelector('.pcard-panel')) togglePanel(again, again.swipeOf.x, again.swipeOf.ctx);
          var sc2 = v ? v.querySelector('.view-body') : null;
          if (sc2) sc2.scrollTop = top0;
        }), 0);
      });
    }) }, icon('pencil', 15));
    var panel = quiet(h('div.pcard-panel',
      h('div.panel-top', noteX),
      note,
      h('div.panel-buttons',
        h('button.btn.btn-outline.panel-send', { type: 'button', onclick: guard(function () {
          if (needNetwork(false)) return;
          // your note goes along, to change in the next step; from the box, the box closes first
          var n0 = currentNote();
          if (boxed) onDone();
          TESS.people.askSend([ref], n0);
        }) }, icon('envelope', 16), 'Send privately'),
        h('button.btn.btn-outline.panel-share', { type: 'button', onclick: guard(function () {
          if (needNetwork(true)) return;
          if (!pub) { sharePublicly([ref]); return; }
          // from the Public library: it is (or stays) in your Personal library, kept a week; said once, the first time
          function go() {
            if (mineId() === null) ctx.add(x, card);
            sharePublicly([ref], currentNote());
          }
          if (S.getMeta('public_share_told', '') === '1') { go(); return; }
          D.dialog({
            title: 'Share publicly?',
            body: 'A paper you share publicly is also kept in your Personal library, and it cannot be removed from there for a week. Share it?',
            confirm: 'Share', cancel: 'Not now',
            onConfirm: guard(function () { S.setMeta('public_share_told', '1'); go(); })
          });
        }) }, icon('dish', 16), 'Share publicly'),
        h('button.btn.btn-outline.panel-other', { type: 'button', onclick: guard(function () {
          if (demo) { D.toast('Sending and sharing are off during the tour'); return; }
          bridge.shareText(ref.title || 'A paper', shareMessage(ref));
          if (WEB && !root.navigator.share) D.toast('Copied: paste it into any app');
        }) }, icon('share', 16), 'Other apps'),
        // done: the note kept, the panel closed
        h('button.btn.btn-outline.panel-done', { type: 'button', 'aria-label': 'Done', title: 'Done', onclick: guard(function () { onDone(); }) }, icon('check', 18)))));
    panel.flush = function () { if (timer) { root.clearTimeout(timer); guard(saveNote)(); } };
    return { panel: panel, pen: pen, pub: pub };
  }

  /**
   * A Personal library paper swiped right: a Share chip on it, at the end of its keywords; tapped, the share box.
   * Swiped right again, or a touch anywhere else, and the chip goes.
   */
  /**
   * A paper swiped right: its three-dot window opens by itself, with Share at its left (the second swipe in the
   * Personal library folds it again). A paper without the dots (a feed's paper): the Share chip with its keywords.
   */
  var swipedRight = {};   // papers swiped right (this session): their dots keep Share
  function swipeKey(x) { var r = x && (x.ref || x); return x ? String(x.id != null ? 'id' + x.id : (r.doi || r.title || '')).toLowerCase() : ''; }
  function shareButton(card, x, ctx) {
    return h('button.pcard-share-chip.tool-share', { type: 'button', 'aria-label': 'Share this paper', onclick: guard(function (e) {
      if (e) e.stopPropagation();   // the paper itself does not open
      shareBox(card, x, ctx);
    }) }, icon('share', 16));
  }
  /** Share for a paper's dots: a paper swiped right, or saved to your Personal library by a swipe. */
  function shareLead(card) {
    var w = card.swipeOf;
    if (!w || !(!w.ctx.saveBySwipe || swipedRight[swipeKey(w.x)] || card.classList.contains('is-copied'))) return null;
    return shareButton(card, w.x, w.ctx);
  }
  function swipeTools(card, x, ctx) {
    swipedRight[swipeKey(x)] = true;
    placeCorner(card);   // (an open paper just closed by the swipe: its tools back from the title's side, behind the dots)
    if (!card.querySelector(':scope > .pcard-dots')) { toggleShareButton(card, x, ctx); return; }
    if (card.classList.contains('tools-open')) { closeCornerTools(); return; }
    var line = card.querySelector('.pcard-copied .copied-share');
    if (line) line.parentNode.removeChild(line);   // Share is in the window now
    if (!openCornerTools(card, shareButton(card, x, ctx), true)) toggleShareButton(card, x, ctx);
  }

  function toggleShareButton(card, x, ctx) {
    var old = card.querySelector('.pcard-share-chip');
    if (old) { old.dismiss(); return; }
    var tags = card.querySelector('.pcard-tags');
    if (!tags) return;
    // a chip like the keywords, on their last row when there is room (else the next row)
    var btn = h('button.pcard-share-chip', { type: 'button', 'aria-label': 'Share this paper', onclick: guard(function (e) {
      if (e) e.stopPropagation();   // the paper itself does not open
      btn.dismiss();
      shareBox(card, x, ctx);
    }) }, icon('share', 11), 'Share');
    tags.insertBefore(btn, tags.querySelector('.pcard-acts'));
    // any touch anywhere else: back to the paper as it was (the touch then does what it would anyway)
    function away(e) { if (!btn.contains(e.target)) btn.dismiss(); }
    btn.dismiss = function () {
      root.document.removeEventListener('pointerdown', away, true);
      if (btn.parentNode) btn.parentNode.removeChild(btn);
    };
    root.setTimeout(function () { if (btn.parentNode) root.document.addEventListener('pointerdown', away, true); }, 0);
  }

  /** The Share button of a paper box: the one share sheet. */
  function shareBox(card, x, ctx) { return openShareSheet(card, x, ctx); }

  /**
   * The one share sheet, wherever a paper is shared from (a paper box, a paper's page, a search result): who sees it
   * (one person, your followers, any app) with your note, then who can open your whole Personal library. x: a Personal library record, or { ref } for any other paper (ctx.add keeps it).
   */
  function openShareSheet(card, x, ctx) {
    if (panelCard) closePanel(panelCard);
    var entry = null, r = x.ref || x;
    var built = buildPanel(card || h('div.pcard'), x, ctx || {}, function () { if (entry) entry.close(); }, true);
    built.panel.classList.add('is-boxed');
    var lib = simple() ? null : libraryShareChoices();   // (the Simple version: who opens your whole library is on your profile only)
    entry = D.sheet({ title: 'Share', onClose: function () { built.panel.flush(); } },
      h('div.sheet-pad.share-sheet',
        h('p.sheet-note.flush.share-box-title', r.title || ''),
        built.panel,
        lib ? [h('h2.form-section.share-sec', 'Your whole Personal library'), lib] : null));
    return entry;
  }

  /** Who can open your Personal library (read only, never notes or PDFs): private, your followers, or everyone. */
  function libraryShareChoices() {
    var P = TESS.people;
    if (!P || !P.libraryShare || demo || !(P.canShare && P.canShare())) return null;
    var box = h('div.actions.share-lib', { role: 'radiogroup', 'aria-label': 'Who can open your Personal library' });
    var CH = [['off', 'Private', 'Only you'], ['followers', 'Your followers', 'They can add it to their Libraries'], ['everyone', 'Everyone on Tesseract', 'Any member can open it']];
    function paint(now) {
      D.clear(box);
      CH.forEach(function (c) {
        var on = now === c[0];
        box.appendChild(h('button.action', { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', onclick: guard(function () {
          if (on) return;
          if (c[0] !== 'off' && P.networkOn && !P.networkOn()) { D.toast('Switch your network on first'); return; }
          paint(c[0]);
          P.setLibraryShare(c[0], function () { paint(P.libraryShare()); });
        }) }, h('span.action-icon', h('span.radio-dot')), h('span.action-text', h('span.action-label', c[1]), h('span.action-hint', c[2]))));
      });
    }
    paint(P.libraryShare());
    return box;
  }

  // ---------------------------------------------------------------- papers to be removed (Personal library, swiped left)
  // Faint, with a line saying so; removed when you leave the library (another tab, or the app put away); swiped right,
  // kept.
  var doomed = {};
  function markDoomed(card, on) {
    redNow(card, on);
    card.classList.toggle('is-doomed', on);
    var hd = card.querySelector('.pcard-head'), line = card.querySelector('.pcard-doomline');
    if (on && !line && hd) hd.appendChild(h('span.pcard-doomline', 'This paper will be deleted. Tap to override.'));
    if (!on && line) line.parentNode.removeChild(line);
  }
  function removeDoomed() {
    var ids = Object.keys(doomed).map(Number);
    if (!ids.length) return;
    doomed = {};
    var n = 0;
    ids.forEach(function (id) {
      if (!S.get(id) || heldUntil(S.get(id))) return;
      lowerInPublic([S.get(id)]);
      var file = S.remove(id);
      if (file) bridge.deleteFile(file);
      n++;
    });
    if (!n) return;
    refreshLibrary(false);
    syncTabs();
    D.toast(n === 1 ? 'Paper removed from your library' : n + ' papers removed from your library');
  }
  root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'hidden') guard(removeDoomed)(); });

  /**
   * A paper copied to the Personal library: a green border, and a line saying so (shareHint: and how to share it).
   * plain: the line alone, without its pen or Share (the paper's three dots have the tools).
   */
  function markCopied(card, shareHint, plain) {
    card.classList.add('is-copied');
    card.copiedPlain = !!plain;
    var head = card.querySelector('.pcard-head'), old = card.querySelector('.pcard-copied');
    if (old) old.parentNode.removeChild(old);
    // no pen here: the paper's three dots have it (they open by themselves when it is swiped right)
    var pen = null;
    var shareBtn = shareHint && !plain && card.swipeOf ? h('button.copied-share', { type: 'button', 'aria-label': 'Share this paper', onclick: guard(function (e) {
      if (e) e.stopPropagation();   // the paper itself does not open
      shareBox(card, card.swipeOf.x, card.swipeOf.ctx);
    }) }, icon('share', 13), 'Share') : null;
    if (head) head.appendChild(h('span.pcard-copied', icon('check', 12), 'Copied to your Personal library', pen, shareBtn));
  }

  /** Adds a Public library paper to the Personal library. Returns its id. */
  /** What brought a Public library paper: its keywords, a keyword of a Concept as the Concept (its name joins it). */
  function carriedWords(x) {
    var cs = S.concepts(), out = [], joinC = [];
    function add(w) { if (w && !out.some(function (y) { return U.fold(y) === U.fold(w); })) out.push(w); }
    function conceptOf(w) {
      var m = S.mainOf ? S.mainOf(w) : w;
      return cs.filter(function (c) { return (c.words || []).some(function (k) { return U.fold(k) === U.fold(m); }); })[0] || null;
    }
    (x.sources || []).forEach(function (src) {
      (src.matched || []).forEach(function (g) {
        String(g).split(',').forEach(function (w) {
          w = w.trim();
          if (!w) return;
          var c = w.charAt(0) === '@' ? cs.filter(function (k) { return U.fold(k.name) === U.fold(w.slice(1)); })[0] : conceptOf(w);
          if (c) { add(c.name); if (joinC.indexOf(c) < 0) joinC.push(c); }
          else if (w.charAt(0) !== '@') add(U.capital(S.mainOf ? S.mainOf(w) : w));
        });
      });
    });
    // a Concept given to a paper by its name: the name is one of its keywords
    var changed = false;
    joinC.forEach(function (c) { if (!(c.words || []).some(function (k) { return U.fold(k) === U.fold(c.name); })) { c.words = (c.words || []).concat([c.name]); changed = true; } });
    if (changed) S.setConcepts(cs);
    return out;
  }
  /** level: the stars it was saved with (1 to 3, a swipe in the Public library), or none. */
  /** quietly: one of several added at once: no keywords asked of the AI, and the libraries drawn by the caller. */
  function addFromPublic(x, level, quietly) {
    var r = x.ref, share = x.share;
    var have = x.have;
    if (have === undefined) have = S.checkDuplicates([r])[0];
    var id = have;
    if (have === null || have === undefined) {
      var res = S.importRefs([r]);
      id = res.ids[0];
      // the keywords and Concepts that brought it here go with it: a keyword in one of your Concepts as that Concept
      // (the Concept's name, which joins it), any other keyword as itself
      var carry = carriedWords(x);
      if (carry.length && id) patchRef(id, function (fresh) {
        var t = (fresh.tags || []).slice();
        carry.forEach(function (w) { if (!t.some(function (y) { return U.fold(y) === U.fold(w); })) t.push(w); });
        fresh.tags = t;
      });
      // the note that came with it is kept as the paper's own note
      if (share && share.note && id) patchRef(id, function (fresh) { fresh.notes = U.clean((fresh.notes ? fresh.notes + '\n\n' : '') + (share.by ? 'From ' + share.by.name + ': ' : '') + share.note); });
      if (!quietly) autoSuggest(id);
      track('save', r, { stars: level, via: feedVia(x) });
    }
    else if (level) track('star', r, { stars: level, via: feedVia(x) });
    if (x.feed && r._item) { S.setFeedState(r._item.key, 4); r._item.copied = true; }
    if (x.feed) (x.pairKeys || []).forEach(function (k) { S.setFeedState(k, 2); });
    if (level && id !== null && id !== undefined) S.setPriority(id, level);
    x.have = id;
    x.copied = true;
    if (quietly) return id;
    refreshLibrary(false);
    if (roots.folders && roots.folders.render) roots.folders.render();
    if (id !== null && id !== undefined) offerPublished(S.get(id), function () { return true; }, function (pub) { mergePublished(id, pub, function (kept) { x.have = kept; }); });
    return id;
  }

  /**
   * In an open paper's top right corner, a see-through square: closes it to its title. It stays at that place of the
   * screen while the paper scrolls under it. Closed, the list goes back to the title and the square goes with it, to the
   * title's corner, its arrow turned down (a tap there opens the paper again); a moment later it is gone.
   */
  function foldButton(card, wrap, scroller, toggle) {
    var box = wrap.firstChild.firstChild;
    if (!box) return;
    var btn = h('button.pcard-shut', { type: 'button', 'aria-label': 'Close the abstract', title: 'Close', onclick: guard(function (e) {
      e.stopPropagation();
      if (!card.classList.contains('is-open')) return;
      var from = btn.getBoundingClientRect();
      lastUp = null;   // (its title stays where it is, not at the finger)
      toggle();
      shutToTitle(card, scroller, from, toggle);
    }) }, icon('down', 18));
    box.insertBefore(btn, box.firstChild);
  }
  /** from: where the square was on the screen as the paper closed. */
  function shutToTitle(card, scroller, from, toggle) {
    var old = card.querySelector(':scope > .pcard-reopen'), edge = card.getBoundingClientRect(), TOP = 6, STAY = 1500, MOVE = 280;
    if (old) old.remove();
    var btn = h('button.pcard-shut.pcard-reopen', { type: 'button', 'aria-label': 'Open the abstract', title: 'Open', onclick: guard(function (e) {
      e.stopPropagation();
      stop(); btn.remove();
      if (!card.classList.contains('is-open')) toggle();
    }) }, icon('down', 18));
    btn.style.top = TOP + 'px';
    btn.style.right = Math.round(edge.right - from.right - card.clientLeft) + 'px';   // (as far to the right as it was)
    card.appendChild(btn);
    // the title: where it is, or, above the screen's top, in from just over it (not all the way back through the text)
    var listTop = scroller ? scroller.getBoundingClientRect().top : 0, goal = Math.max(edge.top, listTop + 6), start = Math.max(edge.top, goal - 90);
    var t0 = 0, frame = 0, calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function put(k) {
      if (scroller) { var off = card.getBoundingClientRect().top - (start + (goal - start) * k); if (Math.abs(off) > 0.5) scroller.scrollTop += off; }
      var at = card.getBoundingClientRect().top, inset = card.clientTop + TOP, to = Math.max(goal, at) + inset;   // (straight to its place, the title still coming in)
      btn.style.transform = k >= 1 ? '' : 'translateY(' + (from.top + (to - from.top) * k - at - inset) + 'px)';
    }
    function step(now) {
      if (!t0) t0 = now;
      var k = Math.min(1, (now - t0) / MOVE);
      put(1 - Math.pow(1 - k, 3));
      if (k < 1 && card.isConnected) frame = root.requestAnimationFrame(step); else stop();
    }
    // (a finger or the wheel on the list takes over)
    function stop() {
      root.cancelAnimationFrame(frame);
      btn.style.transform = '';
      if (scroller) ['pointerdown', 'wheel'].forEach(function (ev) { scroller.removeEventListener(ev, stop); });
    }
    if (calm) { put(1); btn.classList.add('is-down'); }
    else {
      if (scroller) ['pointerdown', 'wheel'].forEach(function (ev) { scroller.addEventListener(ev, stop, { passive: true }); });
      put(0);
      void btn.offsetWidth;
      btn.classList.add('is-down');
      frame = root.requestAnimationFrame(step);
    }
    root.setTimeout(function () { btn.classList.add('is-gone'); }, MOVE + STAY);
    root.setTimeout(function () { btn.remove(); }, MOVE + STAY + 300);
  }

  function toggleFeedPreview(card, x, ctx) {
    var body = ctx.scroller;
    var wrap = card.querySelector('.pcard-fold');
    var open = !card.classList.contains('is-open');
    keepInPlace(card, body, function () {
      if (open) {
        snapClose(body.querySelectorAll('.pcard.is-open'), card);
        if (!wrap.firstChild.firstChild) { wrap.firstChild.appendChild(feedPreview(x, ctx)); foldButton(card, wrap, body, function () { toggleFeedPreview(card, x, ctx); }); }
        track('open', x.ref, { via: feedVia(x) });
      }
      card.classList.toggle('is-open', open);
      placeCorner(card);
    });
  }

  /** The open paper: authors, where it appeared, the abstract, who sent it and their note, Add to library, and a menu. */
  var followedNames = [];   // people you follow on the network, as last loaded by the Public library

  /**
   * The authors and journals you read: asked for once per author or per paper while one screen is drawn, so read once
   * and kept until either library changes (they are added and removed only here, which counts as a change).
   * { authors: [author keys, with the people you follow on the network], journals: { 'r:' + folded label: label } }
   */
  var readMemo = null;
  function readNames() {
    var at = S.generation() + '|' + OWN.generation();
    if (readMemo && readMemo.at === at && readMemo.store === S && readMemo.net === followedNames) return readMemo;
    var fs = S.follows(), journals = {};
    fs.forEach(function (f) { if (f.kind === 'journal') journals['r:' + U.fold(f.label)] = f.label; });
    var authors = fs.filter(function (f) { return f.kind === 'author'; }).map(function (f) { return f.label; }).concat(followedNames)
      .map(function (n) { return O.authorKey(n); });
    return (readMemo = { at: at, store: S, net: followedNames, authors: authors, journals: journals });
  }

  /** True for an author you read (privately) or follow on the network. */
  function knownAuthor(name) {
    var keys = readNames().authors;
    var p = String(name).split(','), flipped = p.length > 1 ? p[1].trim() + ' ' + p[0].trim() : name;   // "Noctua, Athene" as "Athene Noctua"
    return keys.some(function (k) { return O.sameAuthor(k, name) || O.sameAuthor(k, flipped); });
  }

  /**
   * The author line of an open paper. With many authors, the middle ones give way: the first ones, every author you
   * read or follow (highlighted when mark is set), and the last (senior) author always show; a gap reads "\u2026".
   */
  var MAX_AUTHORS = 12;
  /**
   * The open paper's authors. paper (when it carries them) and rec.affils: the first author, the corresponding author and
   * the last one marked with a number each, their institutions in lines under the authors, the marks in colour. One not
   * given by the paper is where the person works now, by their ORCID, and says so.
   */
  function authorLine(authors, mark, rec, paper) {
    var list = authors || [];
    var line = h('p.pv-authors.selectable');
    var af = paper && paper.affil ? paper.affil : null;
    // one number per institution: the first author's 1; the corresponding author's 2 only when it is someone else at
    // another institution (the first author corresponding, or the same institution: 1, and that line once)
    var sups = {}, insts = [];
    if (af) {
      var same = af.corr && af.first && U.fold(af.corr) === U.fold(af.first);
      if (af.first) { sups[0] = ['1']; insts.push(af.first); }
      if (af.corr && af.corrAt > 0 && af.corrAt < list.length) {
        if (same) sups[af.corrAt] = ['1'];
        else { sups[af.corrAt] = [String(insts.length + 1)]; insts.push(af.corr); }
      } else if (af.corr && !af.first && af.corrAt === 0) { sups[0] = ['1']; insts.push(af.corr); }
    }
    var more = (rec && (rec.affils || rec.found)) || {};
    [['first', 0], ['last', list.length - 1]].forEach(function (x) {
      var m = more[x[0]];
      if (!m || !m.inst || sups[x[1]] || x[1] < 0 || (x[0] === 'last' && !x[1])) return;
      var text = m.inst + (m.now ? ' (now, by ORCID)' : ''), at = -1;
      insts.forEach(function (t, i) { if (U.fold(t) === U.fold(text)) at = i; });
      if (at < 0) at = insts.push(text) - 1;
      sups[x[1]] = [String(at + 1)];
    });
    // numbered in the order of the names
    var order = [];
    Object.keys(sups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
      var i = Number(sups[k][0]) - 1;
      if (order.indexOf(i) < 0) order.push(i);
      sups[k] = [String(order.indexOf(i) + 1)];
    });
    insts = order.map(function (i) { return insts[i]; });
    var known = list.map(function (a) { return knownAuthor(a); });
    var keep = list.map(function (a, i) { return list.length <= MAX_AUTHORS || i === list.length - 1 || known[i]; });
    // fill up with the first authors, as many as fit
    var room = MAX_AUTHORS - keep.filter(Boolean).length;
    for (var i = 0; i < list.length && room > 0; i++) if (!keep[i]) { keep[i] = true; room--; }
    var gap = false, first = true, hidden = 0;
    // the marked authors are always shown
    Object.keys(sups).forEach(function (k) { if (!keep[k]) { keep[k] = true; } });
    list.forEach(function (a, i) {
      if (!keep[i]) { gap = true; hidden++; return; }
      var p = String(a).split(','), name = p.length > 1 ? (p[1].trim() + ' ' + p[0].trim()) : a;
      if (!first) line.appendChild(doc.createTextNode(gap ? ', \u2026, ' : ', '));
      else if (gap) line.appendChild(doc.createTextNode('\u2026, '));
      gap = false; first = false;
      line.appendChild(mark && known[i] ? h('mark.pv-known', name) : doc.createTextNode(name));
      if (sups[i]) line.appendChild(h('sup.pv-sup', sups[i].join(',')));
      var orcid = rec && TESS.records ? TESS.records.orcidOf(rec, a) : '';
      if (orcid) line.appendChild(h('button.orcid-mark', { type: 'button', title: 'ORCID ' + orcid, 'aria-label': 'ORCID of ' + name,
        onclick: guard(function (e) { e.stopPropagation(); bridge.openUrl('https://orcid.org/' + orcid); }) }, 'iD'));
    });
    if (hidden) line.appendChild(h('span.pv-more', ' and ' + plural(hidden, 'other')));
    if (!insts.length) return line;
    // under the names: each institution once, with its number
    var wrap = h('div.pv-authors-block', line);
    insts.forEach(function (t, i) { wrap.appendChild(h('p.pv-affil.selectable', h('sup.pv-sup', String(i + 1)), ' ' + t)); });
    return wrap;
  }

  function abstractNode(text) {
    var ab = h('div.pv-abstract.selectable');
    String(text).split(/\n\s*\n/).forEach(function (para) { if (para.trim()) ab.appendChild(h('p', para.trim())); });
    return ab;
  }

  /** A retracted paper: its title bright red, and a line saying so. */
  function markRetracted(card, on) {
    if (!card) return;
    card.classList.toggle('is-retracted', !!on);
    var head = card.querySelector('.pcard-head'), line = card.querySelector('.pcard-retracted');
    if (on && !line && head) head.insertBefore(h('span.pcard-retracted', 'Retracted: check the notice before relying on this paper'), head.children[1] || null);
    if (!on && line) line.parentNode.removeChild(line);
  }
  function retractedRef(r) {
    if (r.retracted) return true;
    var n = N.headline(r.notices);
    return !!(n && n.severe && /retract|withdraw|removal/.test(n.type));
  }

  /**
   * An open paper's full record (records.full: OpenAlex, Crossref, PubMed, Semantic Scholar): the abstract when it
   * came without one, the authors' ORCIDs, a retraction or correction, and its other version (preprint or journal)
   * with both PDFs and the publisher's page. got(rec) is told what was found.
   */
  function fillRecord(box, r, got, take) {
    var R = TESS.records;
    if (!R || !R.keyOf(r)) return;
    var none = box.querySelector('.pv-none');
    if (none && !R.known(r)) none.textContent = 'Looking for the abstract\u2026';
    function apply(rec) {
      if (!rec) { if (none) none.textContent = 'No abstract came with this paper.'; return; }
      var card = box.closest('.pcard');
      none = box.querySelector('.pv-none');
      if (none) {
        if (!r.abstract && rec.abstract) {
          r.abstract = rec.abstract;
          var ab = abstractNode(rec.abstract);
          if (rec.abstractFrom) ab.appendChild(h('p.pv-from-src', 'Abstract from ' + rec.abstractFrom));
          none.parentNode.replaceChild(ab, none);
        } else if (rec.summary) {
          none.parentNode.replaceChild(h('div.pv-abstract.selectable', h('p', rec.summary), h('p.pv-from-src', 'No abstract is public; this one-line summary is from Semantic Scholar.')), none);
        } else none.textContent = 'No abstract came with this paper, and none was found online.';
      }
      function names() {
        var al = box.querySelector('.pv-authors');
        if (!al) return;
        var old = al.closest('.pv-authors-block') || al;   // the names with the institutions under them, so these are not there twice
        old.parentNode.replaceChild(authorLine(r.authors, true, rec, r), old);
      }
      if ((rec.orcids && rec.orcids.length) || rec.affils) names();
      if (!rec.affils) R.affils(r, rec, guard(names));   // the first and last author's institutions, when the paper lacks them
      if (rec.retracted) { r.retracted = true; markRetracted(card, true); }
      var shown = box.querySelector('.pv-notices');
      if (!shown) {
        var notes = (rec.notices || []).filter(function (n) { return n.type !== 'published'; });
        if (notes.length || rec.retracted) {
          var nb = h('div.pv-notices');
          if (rec.retracted && !notes.some(function (n) { return n.severe; })) nb.appendChild(h('p.notice.is-severe', h('b', 'Retracted. '), 'Check the notice before relying on this paper.'));
          notes.forEach(function (n) {
            nb.appendChild(h('p.notice', { 'class': n.severe ? 'is-severe' : '' }, h('b', n.label + (n.date ? ' (' + n.date + ')' : '') + '. '),
              n.severe ? 'Check the notice before relying on this paper. ' : 'The paper has a published update. ',
              n.doi ? h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(function (e) { e.stopPropagation(); bridge.openUrl(M.bestUrl({ doi: n.doi })); }) }, 'Read the notice') : null));
          });
          var at = box.querySelector('.pv-abstract, .pv-none');
          box.insertBefore(nb, at || null);
        }
      }
      if (!box.querySelector('.pv-versions')) {
        var v = versionsNode(r, rec, take);
        if (v) box.insertBefore(v, box.querySelector('.pv-actions'));
      }
      if (got) got(rec);
    }
    var have = R.known(r);
    if (have) apply(have); else R.full(r, guard(apply));
  }

  /**
   * Looking for one paper's preprint, by its button in the paper's three-dot window (both libraries; none on a paper that
   * is a preprint itself: its PDF and link are the preprint's). While it looks a bar runs in it, as in Find PDF; found,
   * it is full purple and opens the preprint; none found, struck through (kept so; tapped, it looks again). The window
   * stays open while it looks.
   * What came of it is kept with the paper in your library, else in the setting preprint_feed: { paper: its preprint, or
   * the day none was found }.
   */
  var preprintAsks = {}, preMemo = {};
  function keptChecks(name) {
    var raw = OWN.getMeta(name, '') || '{}';
    if (!preMemo[name] || preMemo[name].raw !== raw) { var o = {}; try { o = JSON.parse(raw) || {}; } catch (e) { o = {}; } preMemo[name] = { raw: raw, all: o }; }
    return preMemo[name].all;
  }
  function keepCheck(name, key, value, most) {
    var all = keptChecks(name), out = {}, keys = Object.keys(all).filter(function (k) { return k !== key; });
    if (most) keys = keys.slice(-(most - 1));   // (the oldest go)
    keys.forEach(function (k) { out[k] = all[k]; });
    out[key] = value;
    OWN.setMeta(name, JSON.stringify(out));
  }
  function preprintLink(p) { return /^10\./.test(p) ? 'https://doi.org/' + p : p; }
  function mayHavePreprint(r) {
    return !demo && !!r.title && !!TESS.records && !!TESS.records.findPreprint && !TESS.records.isPreprint(r) && !/^(book|web|software|dataset)$/.test(r.type || '');
  }
  function preprintKey(r, id) { return id !== null ? 'id:' + id : TESS.records.keyOf(r) || 't:' + U.titleKey(r.title); }
  /** What is known of a paper's preprint: { url } (and its link as kept), { none: true } or {} (not looked for). */
  function preprintState(r, id) {
    var rk = TESS.records.known(r), p = r.preprint || (rk && rk.preprint && (rk.preprint.doi || rk.preprint.url)) || '';
    var kept = id !== null ? keptChecks('preprint_checks')[id] : keptChecks('preprint_feed')[preprintKey(r, null)];
    if (!p && typeof kept === 'string') p = kept;
    return p ? { url: preprintLink(p), link: p } : kept !== undefined ? { none: true } : {};
  }
  /** Looks for it; every box of the paper on the screen is told: paint(state), { busy: true } while it looks. */
  function askPreprint(r, id, paint, done, quiet) {   // quiet: in the background, nothing shown until something came of it
    var key = preprintKey(r, id);
    if (preprintAsks[key]) { joinAsk(key, paint, !quiet); return; }
    var before = preprintState(r, id);
    preprintAsks[key] = [paint]; preprintAsks[key].quiet = !!quiet;
    if (!quiet) paint({ busy: true });
    TESS.records.findPreprint(r, guard(function (found, asked) {
      var told = preprintAsks[key], state = before;
      delete preprintAsks[key];
      if (!asked) { if (!told.quiet) D.toast('Could not look for a preprint. Try again when online.'); }
      else {
        var today = Math.floor(Date.now() / 86400000);
        if (id !== null) { if (found) OWN.setPreprint(id, found); keepCheck('preprint_checks', String(id), today); }
        else keepCheck('preprint_feed', key, found || today, 600);
        state = found ? { url: preprintLink(found), link: found } : { none: true };
      }
      told.forEach(function (f) { f(state); });
      if (done && (asked || quiet)) done(state, asked);
    }));
  }
  /** Another box of a paper being looked for; asked by hand (loud), the search shows. */
  function joinAsk(key, paint, loud) {
    var a = preprintAsks[key];
    if (a.indexOf(paint) < 0) a.push(paint);
    if (loud) a.quiet = false;
    if (!a.quiet) a.forEach(function (f) { f({ busy: true }); });
  }
  /**
   * The button (null: a preprint itself, or nothing that has one). id: the paper in your Personal library (null: a Public
   * library paper x, or someone else's library).
   */
  function preprintTool(card, r, id, x) {
    if (!mayHavePreprint(r)) return null;
    var now = {};
    var btn = h('button.pcard-pre', { type: 'button', onclick: guard(function (e) {
      e.stopPropagation(); e.preventDefault();
      if (now.busy) return;
      if (now.url) { bridge.openUrl(now.url); return; }
      askPreprint(r, id, paint, function (state) {
        kept(state);
        if (state.url) D.toast('A preprint was found.', 'Open', function () { bridge.openUrl(state.url); });
        else D.toast('No preprint found.');
      });
    }) });
    function kept(state) {
      if (!state.url) return;
      r.preprint = state.link;   // (saved to your library, it goes along)
      if (x && x.have !== null && x.have !== undefined && OWN.get(Number(x.have))) OWN.setPreprint(Number(x.have), state.link);
    }
    function paint(state) {
      now = state;
      D.clear(btn);
      btn.classList.toggle('is-busy', !!state.busy); btn.classList.toggle('is-none', !!state.none); btn.classList.toggle('is-have', !!state.url);
      btn.appendChild(state.busy ? h('span.pdf-bar', { 'aria-hidden': 'true' }) : icon(state.url ? 'file' : state.none ? 'file-off' : 'import', 12));
      btn.appendChild(h('span.pre-word', 'Pre'));
      var says = state.busy ? 'Looking for a preprint' : state.url ? 'Open the preprint' : state.none ? 'No preprint found. Look again' : 'Find a preprint';
      btn.setAttribute('aria-label', says); btn.title = says;
    }
    var first = r._pair ? { url: M.bestUrl(r._pair) } : preprintState(r, id), key = preprintKey(r, id);
    if (first.link && !r.preprint) r.preprint = first.link;
    paint(first);
    card.preprintPaint = paint;   // (the background search tells it too)
    if (id === null && x) {       // (asked in the background too, one at a time: scanPublicPreprints)
      card.preprintQuiet = function (then) { askPreprint(r, null, paint, function (state, asked) { if (asked) kept(state); then(asked); }, true); };
      card.preprintOpen = function () { return !now.busy && !now.url && !now.none; };
    }
    if (preprintAsks[key]) joinAsk(key, paint);
    return btn;
  }

  /**
   * Preprints of the papers in your own library, looked for in the background: each paper without one, a few seconds
   * apart, the newest first; one with none found is asked again after a month. Found: its link is kept with the paper
   * (its button turns full purple). Not while the app is hidden, offline or in the tour.
   */
  var preprintBusy = false, preprintGen = null;
  function scanPreprints() {
    if (preprintBusy || demo || doc.hidden || root.__noPreprintScan || !TESS.records || !TESS.records.findPreprint) return;
    if (root.navigator && root.navigator.onLine === false) return;
    var gen = OWN.generation ? OWN.generation() : 0;
    if (preprintGen === gen) { scanPublicPreprints(); return; }   // the library as it was when all of it was done
    var checks = keptChecks('preprint_checks'), today = Math.floor(Date.now() / 86400000);
    var ids = OWN.withoutPreprint().filter(function (id) { return !(today - checks[id] < 30); });
    if (!ids.length) { preprintGen = gen; scanPublicPreprints(); return; }
    preprintBusy = true;
    var failed = 0;
    (function next() {
      if (!ids.length || failed >= 3 || demo || doc.hidden) { preprintBusy = false; return; }   // (carried on at the next look, a minute later)
      var id = ids.shift(), ref = OWN.get(id);
      if (!ref || ref.preprint || TESS.records.isPreprint(ref)) { root.setTimeout(next, 0); return; }
      TESS.records.findPreprint(ref, guard(function (found, asked) {
        if (!asked) failed++;   // no service answered: not counted as looked for
        else {
          failed = 0;
          var now = OWN.get(id), state = { none: true };
          if (found && now && !now.preprint && U.fold(now.title || '') === U.fold(ref.title || '')) {
            OWN.setPreprint(id, found);
            state = { url: preprintLink(found) };
          }
          keepCheck('preprint_checks', String(id), today);
          if (S === OWN && !preprintAsks['id:' + id]) Array.prototype.forEach.call(doc.querySelectorAll('.view-folders .pcard[data-ref="' + id + '"]'), function (c) { if (c.preprintPaint) c.preprintPaint(state); });
        }
        root.setTimeout(next, root.__preprintPace || 2500);
      }));
    })();
  }

  /** Then the papers on the Public library's screen, while it is open: from the top, each once. */
  function scanPublicPreprints() {
    var failed = 0, busyWith = null;
    preprintBusy = true;
    (function next() {
      var card = failed >= 3 || demo || doc.hidden ? null : Array.prototype.filter.call(doc.querySelectorAll('.view-feed .pcard'), function (c) {
        return c !== busyWith && c.preprintOpen && c.preprintOpen() && c.offsetParent !== null;
      })[0];
      if (!card) { preprintBusy = false; return; }
      busyWith = card;
      card.preprintQuiet(function (asked) { if (asked) failed = 0; else failed++; root.setTimeout(guard(next), root.__preprintPace || 2500); });
    })();
  }

  /** A preprint and its journal version, as one: a badge, both PDFs and the publisher's page. take: the preprint can be merged into it. */
  function versionsNode(r, rec, take) {
    var R = TESS.records, pre = R.isPreprint(r);
    var other = pre ? rec && rec.published : rec && rec.preprint;
    var pair = r._pair;   // the other version, when both came into the Public library
    if (!other && !pair) return null;
    var thisPdf = (r._pdf && r._pdf[0]) || (rec && rec.pdf) || '';
    var o = other || {};
    if (pair) o = { doi: pair.doi || o.doi, journal: pair.journal || o.journal, pdf: (pair._pdf && pair._pdf[0]) || o.pdf, url: M.bestUrl(pair) || o.url };
    var journal = pre ? o : { doi: r.doi, journal: r.journal, pdf: thisPdf, url: M.bestUrl(r) };
    var preprint = pre ? { doi: r.doi, journal: r.journal, pdf: thisPdf, url: M.bestUrl(r) } : o;
    function go(url) { return guard(function (e) { e.stopPropagation(); bridge.openUrl(url); }); }
    return h('div.pv-versions',
      h('p.pv-versions-line', pre ? null : h('span.badge-preprint', 'Preprint version'), pre
        ? 'This preprint has been published' + (journal.journal ? ' in ' : '') : ' Also out as a preprint' + (preprint.journal ? ' on ' : ''),
        h('i', pre ? (journal.journal || '') : (M.cleanJournal ? M.cleanJournal(preprint.journal || '') : preprint.journal || '')), '.'),
      h('div.pv-versions-buttons',
        pre && take && o.doi ? h('button.btn.btn-outline.btn-small.pv-get-published', { type: 'button', onclick: guard(function (e) { e.stopPropagation(); getPublished(r, o.doi, take); }) }, icon('merge', 12), 'Get the published version') : null,
        journal.pdf ? h('button.btn.btn-outline.btn-small', { type: 'button', onclick: go(journal.pdf) }, icon('file', 12), 'Journal PDF') : null,
        preprint.pdf ? h('button.btn.btn-outline.btn-small', { type: 'button', onclick: go(preprint.pdf) }, icon('file', 12), 'Preprint PDF') : null,
        journal.url ? h('button.btn.btn-outline.btn-small', { type: 'button', onclick: go(journal.url) }, icon('open', 12), 'Publisher page') : null,
        preprint.url && !preprint.pdf ? h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: go(preprint.url) }, 'Preprint page') : null));
  }

  function feedPreview(x, ctx) {
    var r = x.ref, share = x.share;
    var box = h('div.pcard-preview');
    if ((r.authors || []).length) box.appendChild(authorLine(r.authors, true, null, r));
    var line = [M.sourceLine(r), r.year, r.doi ? 'doi:' + r.doi : ''].filter(function (v) { return v; }).join(', ');
    if (line) box.appendChild(h('p.pv-source.selectable', line));
    if (share && share.by) {
      box.appendChild(h('p.pv-from', (share.private ? 'Sent to you by ' : 'Shared by ') , h('button.pv-person', { type: 'button', onclick: guard(function () { TESS.people.openMember(share.by); }) }, share.by.name),
        share.by.affiliation ? ', ' + share.by.affiliation : ''));
    }
    if (share && share.note) box.appendChild(h('blockquote.sender-note.selectable', share.note));
    // your own note, when the paper is in your Personal library with one: first, under the title's box
    var mineHave = x.have !== undefined ? x.have : S.checkDuplicates([r])[0];
    var mineRef = mineHave === null || mineHave === undefined ? null : S.get(mineHave);
    if (mineRef && mineRef.notes) box.insertBefore(h('div.pv-note-area.is-showing', h('div.pv-note-text.selectable', String(mineRef.notes).split(/\n/).map(function (l) { return h('p', l || '\u00a0'); }))), box.firstChild);
    if (r.abstract) {
      var absNode = abstractNode(r.abstract);
      // tapping the abstract closes the paper again
      absNode.addEventListener('click', guard(function () {
        var card = box.closest('.pcard'), sel = root.getSelection && root.getSelection();
        if (!card || (sel && String(sel).trim()) || (card.swipedAt && Date.now() - card.swipedAt < 400)) return;
        toggleFeedPreview(card, x, ctx);
      }));
      box.appendChild(absNode);
    }
    else box.appendChild(h('p.pv-none', 'No abstract came with this paper.'));
    var have = x.have;
    if (have === undefined) { var d = S.checkDuplicates([r]); have = d[0]; }
    function added() {
      addFromPublic(x);
      // it stays where it is, open, with a green border saying it was copied
      var card = box.closest('.pcard');
      if (card) markCopied(card, true);
      box.parentNode.replaceChild(feedPreview(x, ctx), box);
    }
    // no buttons under the abstract: saving is a swipe, sharing is the Share button and the swipe's panel, and the
    // page and the sender are on the paper (where swiping is off, a plain Add stays)
    var main = null;
    if ((have === null || have === undefined) && !ctx.swipe) {
      main = h('button.btn.btn-primary.btn-small', { type: 'button', onclick: guard(function () { added(); }) }, icon('plus', 12), 'Add to library');
    }
    box.appendChild(h('div.pv-actions', main));
    box.addEventListener('click', function (e) { e.stopPropagation(); });
    // a preprint: its published version is looked for (unless your library has that already)
    var hold = have === null || have === undefined ? null : S.get(have);
    function take(pub) {
      var id = x.have;
      if (id === null || id === undefined) id = have;
      if (id === null || id === undefined) { added(); id = x.have; }
      mergePublished(id, pub, function (kept) { x.have = kept; });
    }
    var may = !hold || TESS.records.isPreprint(hold);
    root.setTimeout(function () {
      fillRecord(box, r, null, may ? take : null);
      if (may) offerPublished(r, function () { var c = box.closest('.pcard'); return !!c && c.classList.contains('is-open') && c.isConnected; }, take);
    }, 0);
    return box;
  }

  // =====================================================================
  // The Public library tab
  // =====================================================================

  function buildFeed() {
    var body = h('div.view-body.paper-list', { role: 'list' });
    var feedQuery = '';
    // beside the menu: Filter (shows or hides the filters), check for new papers, and switch every filter off
    var filterOpen = false;
    // (an author tapped in the network filters only while the network shows: folded away, every paper again; it once
    // stayed, unseen, and the Public library showed one author's papers whatever was refreshed)
    var splitFull = false;   // the split all the way down: the chips alone
    function setSplit(open, full) {
      filterOpen = open; splitFull = open && full;
      if (!filterOpen && netPick) { netPick = null; draw(lastItems, lastWaiting); return; }
      drawLabels(lastItems);
    }
    // a tap: folded up opens to the middle; the middle folds up; all the way down comes back to the middle
    var fold = foldHandle(function () { setSplit(!filterOpen || splitFull, false); }, ['Keywords', 'Journals', 'Authors'], guard(function (i) {
      // a topic's dot: that page's chips, and the boxes by it
      if (i === feedPage) return;
      var pg = feedPagesNow;
      if (pg && pg.isConnected && pg.clientWidth && pg.slideTo) { pg.slideTo(i); return; }
      feedPage = i;   // the filters folded away: the papers alone
      draw(lastItems, lastWaiting, true, true);
    }));
    // pulled down at the top of the papers: a yellow circle turns in the space opened above them while every author,
    // journal and keyword you read is searched online (as the menu's Check for new papers now)
    function refreshAll() {
      if (refreshing || demo) return;
      copiedNow = {};   // a refresh, like the next visit, moves the papers copied to the Personal library down
      netPick = null;   // (and shows every paper again)
      refreshing = true; render(); feedNow('when you asked');
    }
    var PULL_AT = 64, PULL_MAX = 96, PULL_REST = 50;
    var pullLabel = h('span.pull-label');
    var cube = tesseractSpinner(44, { parts: true });   // as your profile's: the app icon's colours, shaded by part
    var pullStrip = h('div.pull-refresh', { 'aria-live': 'polite' }, cube.node, pullLabel);
    var pullBusy = false;
    function paintPull(px, state) {
      pullBusy = state === 'busy';
      pullStrip.style.height = Math.round(px) + 'px';
      pullStrip.classList.toggle('is-ready', state === 'ready');
      pullStrip.classList.toggle('is-settling', state !== 'drag' && state !== 'ready');
      pullLabel.textContent = state === 'busy' ? 'Searching\u2026' : px > 8 ? 'Search for new papers' : '';
      // pulling turns the tesseract with the finger, a quarter turn over the whole pull: the same cube in a cube at its
      // start and its end; while searching it turns on by itself
      if (state === 'busy') cube.spin(); else { cube.stop(); cube.draw(Math.min(1, px / PULL_MAX) * Math.PI / 2); }
    }
    // on the split line: the papers one by one, or in boxes by the filter page shown
    var boxView = S.getMeta('public_boxes', '') === '1', pageTimer = null;
    var boxBtn = D.iconButton('groups', 'Show the papers in boxes', guard(function () {
      boxView = !boxView; S.setMeta('public_boxes', boxView ? '1' : ''); draw(lastItems, lastWaiting); body.scrollTop = 0;
    }), 'feed-boxes');
    // beside it: the network chosen in the reading network (if any), shown in place of the chips and their topics
    var netOn = S.getMeta('public_net_on', '') === '1', netPick = null;
    var netBtn = D.iconButton('network', 'Show the network', guard(function () {
      netOn = !netOn; netPick = null; S.setMeta('public_net_on', netOn ? '1' : '');
      if (netOn) filterOpen = true;
      draw(lastItems, lastWaiting); body.scrollTop = 0;
    }), 'feed-net-btn');
    var logicBtn = logicButton(function () { draw(lastItems, lastWaiting); body.scrollTop = 0; });
    var kwRow = kwMatchRow(function (kind, name) {
      top.set(''); feedQuery = ''; kwRow.update('');
      picked = withLeavesP([(kind === 'c' ? 'c:' : 't:') + U.fold(name)]); activeAt = 0;
      render(); body.scrollTop = 0;
    });
    var top = ribbon('Search papers', function (q) {
      if (ask.input(q)) { kwRow.update(''); if (feedQuery) { feedQuery = ''; render(); } return; }   // /api first: a question to the AI
      feedQuery = q; kwRow.update(q); render();
    }, function () { openMainMenu(); }, 'Menu',
      [netBtn, logicBtn, fold.chipAll]);
    fold.alls.appendChild(boxBtn);   // on the split line, in its middle
    // a search that starts with /api: the AI is asked which of the papers here fit (all that are stored, not only
    // those drawn so far)
    var askItems = {};   // by key: the papers it was asked about
    function narrowed(list) {
      if (netOn) { if (netPick) list = list.filter(function (x) { return byAuthor(x, netPick); }); }
      else if (picked.length) list = list.filter(passes);
      if (within) { var since = Date.now() - within * 86400000; list = list.filter(function (x) { return endOf(x.at) >= since; }); }
      return list;
    }
    /** These papers as the AI's questions take them: which are in the Personal library, and which have their PDF there. */
    function askList(list) {
      var have = OWN.checkDuplicates(list.map(function (x) { return x.ref; }));
      var mine = {}; OWN.rowsFor(have.filter(function (id) { return id !== null && id !== undefined; })).forEach(function (r) { mine[r.id] = r; });
      return list.map(function (x, i) {
        var m = mine[have[i]] || null, r = x.ref;
        return { key: keyOf(x), id: m ? m.id : null, item: x, pdf: m ? m.pdf : '', find: !!(r.doi || r.pmid || r.pmcid || r.url) };
      });
    }
    var askOf = {
      adds: true,
      where: function () { return 'the Public library' + (within ? ', ' + SPANS[spanAt(within)][2] : '') + (picked.length || netPick ? ', as filtered now' : ''); },
      scope: function () {
        var list = sameOnce(narrowed(readItems(100000).concat(lastItems.filter(function (x) { return x.share; }))).filter(function (x) { return !noticeOf(x) && x.ref && x.ref.title; }));
        askItems = {};
        list.forEach(function (x) { askItems[keyOf(x)] = x; });
        return askList(list);
      },
      load: function (p) { var m = p.id !== null ? OWN.get(p.id) : null; if (m && m.pdf) { p.size = m.pdfSize; if (m.abstract) return m; } return p.item.ref; },
      keep: function (p, file, size) {
        if (demo || visit) { bridge.deleteFile(file); return false; }   // (another library is on screen: nothing is added now)
        var id = addFromPublic(p.item, 0, true), r = OWN.get(id);
        if (!r) { bridge.deleteFile(file); return false; }
        p.id = id;
        copiedNow[p.key] = 1;
        var old = OWN.setPdf(id, file, M.pdfDisplayName(r), size || 0);
        if (old) bridge.deleteFile(old);
        return true;
      },
      changed: function () { render(); body.scrollTop = 0; }
    };
    var ask = askBox(askOf);
    askOnEnter(top, ask);
    var cloud = h('div.label-cloud', { role: 'group', 'aria-label': 'Authors you read and follow' });
    var timeRow = h('div.label-cloud.year-row', { role: 'group', 'aria-label': 'How recent' });
    // the filters slide open under the search, pushing the papers down, and slide shut again
    // the time slider starts at the last month each time the app opens (the tour's examples: any time), and keeps what is
    // chosen until it closes (tests that need old papers ask for any time)
    function startSpan() { return demo || root.__feedAnyTime ? 0 : 31; }
    var feedSpan = spanSlider(spanAt(startSpan()), function (i) { if (SPANS[i][0] === within) return; within = SPANS[i][0]; draw(lastItems, lastWaiting); body.scrollTop = 0; });
    // the chips on top, then how recent, just above the papers
    var labelsBox = h('div.labels-top.filter-panel', h('div.labels-inner', fold.pager, cloud, timeRow), feedSpan.node);
    // a tap or a hold on an empty place among the chips: the split all the way down, then all the way up
    emptyTapSplits(labelsBox, function () { if (!chipsAway) fold.toggle(); });
    var el = h('section.view.view-feed.view-folders-like', top.node, kwRow.node, ask.node, labelsBox, fold.node, pullStrip, body);
    fold.sizes(labelsBox, el, 'public_split_px', setSplit);
    var picked = [];       // chips switched on (every chip starts off, and nothing is filtered)
    picksFirst(body, function () {
      var p = {};
      picked.forEach(function (k) {
        if (k.indexOf('c:') === 0) conceptWords(k.slice(2)).forEach(function (w) { p[U.fold(w)] = 1; });
        else if (k.indexOf('t:') === 0) p[k.slice(2)] = 1;
      });
      return p;
    });
    var feedPage = -1;     // the filter page shown: 0 Concepts and keywords, 1 Journals, 2 Authors (-1: not chosen yet)
    var within = startSpan();   // days, 0 = any time
    var following = [];    // names of the people you follow on the network (loaded when shown)
    var lastItems = [], lastWaiting = false;
    var refreshing = false;
    // papers held here are chosen to ask the AI about them (nothing else is done with several at once here)
    var pickItems = {};
    var view = { el: el, body: body, pickAttr: 'data-pick', noDelete: true,
      allIds: function () { return Array.prototype.map.call(body.querySelectorAll('.pcard[data-pick]'), function (n) { return n.getAttribute('data-pick'); }); },
      askAbout: function (keys) { openAskPapers(askOf, askList(keys.map(function (k) { return pickItems[k]; }).filter(Boolean))); } };
    // pulling down when the papers are already at their top (touch), or scrolling up further there (wheel, trackpad)
    (function () {
      var y0 = null, x0 = 0, pulled = 0, pulling = false, wheel = 0, wheelTimer = null;
      body.addEventListener('touchstart', function (e) {
        y0 = refreshing || body.scrollTop > 0 || e.touches.length !== 1 ? null : e.touches[0].clientY;
        x0 = y0 === null ? 0 : e.touches[0].clientX; pulled = 0; pulling = false;
      }, { passive: true });
      body.addEventListener('touchmove', function (e) {
        if (y0 === null) return;
        var dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
        if (!pulling) {
          if (dy < 8 || Math.abs(dx) > dy || body.scrollTop > 0) { if (Math.abs(dx) > 8 || dy < -4) y0 = null; return; }
          pulling = true;
        }
        if (e.cancelable) e.preventDefault();   // the page itself does not move or bounce
        pulled = Math.min(PULL_MAX, Math.max(0, (dy - 8) * 0.55));
        paintPull(pulled, pulled >= PULL_AT ? 'ready' : 'drag');
      }, { passive: false });
      function release() {
        if (y0 === null) return;
        y0 = null;
        if (!pulling) return;
        pulling = false;
        if (pulled >= PULL_AT) refreshAll(); else paintPull(0, 'back');
      }
      body.addEventListener('touchend', release);
      body.addEventListener('touchcancel', release);
      body.addEventListener('wheel', function (e) {
        if (refreshing || body.scrollTop > 0 || e.deltaY >= 0) { wheel = 0; return; }
        wheel += -e.deltaY;
        paintPull(Math.min(PULL_MAX, wheel * 0.3), wheel * 0.3 >= PULL_AT ? 'ready' : 'drag');
        root.clearTimeout(wheelTimer);
        wheelTimer = root.setTimeout(function () { var go = wheel * 0.3 >= PULL_AT; wheel = 0; if (go) refreshAll(); else if (!refreshing) paintPull(0, 'back'); }, 220);
      }, { passive: true });
    })();
    var renderSeq = 0;
    var PAGE = 40;            // papers drawn at first (more as you scroll): a quick first screen
    var shown = PAGE;          // papers drawn; scrolling to the end draws the next 100
    var loadingMore = false;   // older papers being fetched
    var noMore = false;        // the sources had nothing older last time
    // near the end of the list: the next papers already here are added below; older papers are fetched only with Load more
    body.addEventListener('scroll', function () {
      if (body.scrollTop + body.clientHeight < body.scrollHeight - 600) return;
      if (lastShownAll === false) showMore();
    });
    function loadOlder() {
      if (loadingMore || noMore || feedQuery || !bridge.feedMore || demo) return;
      loadingMore = true;
      draw(lastItems, lastWaiting, true);
      bridge.feedMore();
    }
    var lastShownAll = true;


    function simpleJournal(j, have) {
      if (have && !S.isSimple(have.id)) { D.toast('In your Advanced search: only available in advanced mode'); return; }
      if (!have && !S.simpleOn()) { D.toast('Simple search is off: switch it on under Simple'); return; }
      function add() {
        S.addSimpleFollow(O.journalFollow(j, []));
        scheduleFeed(true);
        refreshing = true; render(); syncTabs();
        feedNow('from ' + j.name + ', which you started reading');
      }
      if (have) {
        S.removeFollow(have.id);
        if (!S.follows().length) scheduleFeed(false);
        render(); syncTabs();
        D.toast('No longer reading ' + j.name, 'Undo', guard(function () { add(); refreshReading(); }));
      } else {
        add();
        D.toast(S.simpleKeywords().length ? 'Reading ' + j.name + ': its new papers with your keywords will come here' : 'Reading ' + j.name + ': add keywords under Simple, or nothing comes');
      }
      refreshReading();
    }

    /** Follow one journal: optional keywords (any one in the title or abstract), then its new papers come here. */
    function followSource(j) {
      var have = S.follows().filter(function (f) { return f.oa === O.journalFollow(j, []).oa; })[0];
      // the Simple version: read at once, with the keywords for all journals; Reading tapped: no longer (with Undo)
      if (simple()) { simpleJournal(j, have); return; }
      if (have && S.isSimple(have.id)) { D.toast('In your Simple search: change it under Simple'); return; }
      if (have) { manageFollow(have); return; }
      var hasGlobal = S.journalGroups().groups.length > 0;
      groupSheet({ title: 'Read ' + j.name, groups: [], confirm: 'Read',
        note: 'A paper comes through if it has every word of any one line. A Concept stands for any of its keywords. A journal is never read in full.',
        toggle: { label: 'Also the global keywords for all journals' + (hasGlobal ? '' : ' (none yet)'), on: true }, onSave: function (kw, useGlobal) {
        var fid = S.addFollow(O.journalFollow(j, kw));
        if (!useGlobal) S.setFollowOption(fid, 'global', false);
        scheduleFeed(true);
        refreshing = true; render(); syncTabs();
        feedNow('from ' + j.name + ', which you started reading');
        D.toast(!kw.length && !(useGlobal && hasGlobal) ? 'Reading ' + j.name + ': add keywords, or nothing comes' : 'Reading ' + j.name);
        refreshReading();
      } });
    }

    /** Find a journal, then optional keywords (any one in the title or abstract), then its new papers come here. */
    function followJournal() {
      var input = h('input.input', { type: 'search', placeholder: 'Journal name, e.g. Nature Neuroscience', 'aria-label': 'Journal name', enterkeyhint: 'search' });
      var list = h('div.actions.journal-list', { role: 'list' });
      var entry, timer = null, seq = 0;
      function find() {
        var q = input.value.trim(), mine = ++seq;
        D.clear(list);
        if (q.length < 3) { list.appendChild(h('p.note-line', 'Type at least three letters of the journal\u2019s name.')); return; }
        list.appendChild(h('p.note-line', 'Searching\u2026'));
        O.findJournals(q, guard(function (err, found) {
          if (mine !== seq) return;
          D.clear(list);
          if (err) { list.appendChild(h('p.note-line', 'Could not search: ' + err.message)); return; }
          if (!found.length) { list.appendChild(h('p.note-line', 'No journal by that name.')); return; }
          var have = {};
          S.follows().forEach(function (f) { have[f.oa] = 1; });
          found.forEach(function (j) {
            var follow = O.journalFollow(j, []), already = have[follow.oa];
            list.appendChild(h('button.action', { type: 'button', role: 'listitem', onclick: guard(function () {
              if (already) { D.toast('You already follow ' + j.name); return; }
              entry.close();
              followSource(j);
            }) }, icon('file'), h('span.action-text', h('span.action-label', j.name),
              h('span.action-hint', already ? 'Following' : [j.publisher, j.works ? j.works.toLocaleString('en') + ' papers' : ''].filter(Boolean).join(', ')))));
          });
        }));
      }
      input.addEventListener('input', function () { if (timer) root.clearTimeout(timer); timer = root.setTimeout(guard(find), 450); });
      entry = D.sheet({ title: 'Follow a journal' }, h('div.sheet-pad', input, list));
      root.setTimeout(function () { input.focus(); }, 60);
    }

    /**
     * The journal list: choose a field (and, if you like, a subfield); its journals come by impact, each with a tick.
     * The ticked ones are read with the global keywords for all journals (their own keywords can be added later).
     */
    function journalList() {
      var fieldSel = h('select.input.jl-select', { 'aria-label': 'Field' }, h('option', { value: '' }, 'Loading fields\u2026'));
      var subSel = h('select.input.jl-select', { 'aria-label': 'Subfield', disabled: 'disabled' }, h('option', { value: '' }, 'All of the field'));
      var list = h('div.jl-list', { role: 'list' });
      var note = h('p.help-note.note-line.jl-note', 'Choose a field. Its journals come by impact (two-year mean citations per paper, from OpenAlex).');
      var addBtn = h('button.btn.btn-primary.btn-block', { type: 'button', disabled: 'disabled', onclick: guard(addTicked) }, 'Tick journals to read');
      var picked = {}, found = [], seq = 0;
      var have = {};
      S.follows().forEach(function (f) { if (f.kind === 'journal') have[f.oa] = 1; });
      function paintAdd() {
        var n = Object.keys(picked).length;
        addBtn.disabled = !n;
        addBtn.textContent = n ? 'Read ' + plural(n, 'journal') : 'Tick journals to read';
      }
      function load() {
        var mine = ++seq, field = fieldSel.value, sub = subSel.value;
        D.clear(list); picked = {}; paintAdd();
        if (!field) return;
        note.textContent = 'Finding the journals of ' + (sub ? subSel.options[subSel.selectedIndex].text : fieldSel.options[fieldSel.selectedIndex].text) + '\u2026';
        O.fieldJournals({ field: field, subfield: sub }, guard(function (err, js) {
          if (mine !== seq) return;
          if (err) { note.textContent = 'Could not get the journals: ' + err.message; return; }
          found = js;
          note.textContent = js.length ? plural(js.length, 'journal') + ', highest impact first. Impact: two-year mean citations per paper; h: h-index.' : 'No journals found for this field.';
          js.forEach(function (j) {
            var already = have[O.journalFollow(j, []).oa];
            var row = h('button.choice.is-multi.jl-row', { type: 'button', role: 'checkbox', 'aria-checked': already ? 'true' : 'false', 'class': already ? 'is-on is-have' : '',
              disabled: already ? 'disabled' : null,
              onclick: guard(function () {
                if (picked[j.id]) delete picked[j.id]; else picked[j.id] = j;
                row.classList.toggle('is-on', !!picked[j.id]);
                row.setAttribute('aria-checked', picked[j.id] ? 'true' : 'false');
                paintAdd();
              }) },
              h('span.choice-dot.is-box'),
              h('span.choice-main', h('span.choice-title', j.name),
                h('span.choice-sub', [already ? 'Reading' : '', 'Impact ' + j.impact.toFixed(1), 'h ' + j.h, j.publisher].filter(Boolean).join(' \u00b7 '))));
            list.appendChild(row);
          });
        }));
      }
      function addTicked() {
        var js = Object.keys(picked).map(function (k) { return picked[k]; });
        if (!js.length) return;
        js.forEach(function (j) { S.addFollow(O.journalFollow(j, [])); });
        scheduleFeed(true);
        entry.close();
        refreshing = true; render(); syncTabs();
        feedNow('from ' + plural(js.length, 'journal') + ' you started reading');
        D.toast(S.journalGroups().groups.length ? 'Reading ' + plural(js.length, 'journal') + ' with your keywords for all journals'
          : 'Reading ' + plural(js.length, 'journal') + ': add keywords for all journals, or nothing comes');
        refreshReading();
      }
      fieldSel.addEventListener('change', guard(function () {
        D.clear(subSel); subSel.appendChild(h('option', { value: '' }, 'All of the field'));
        subSel.disabled = true;
        load();
        var f = fieldSel.value;
        if (!f) return;
        O.researchFields(f, guard(function (err, subs) {
          if (err || fieldSel.value !== f) return;
          subs.forEach(function (x) { subSel.appendChild(h('option', { value: x.id }, x.name)); });
          subSel.disabled = !subs.length;
        }));
      }));
      subSel.addEventListener('change', guard(load));
      O.researchFields('', guard(function (err, fields) {
        D.clear(fieldSel);
        if (err) { fieldSel.appendChild(h('option', { value: '' }, 'Could not load the fields')); note.textContent = err.message; return; }
        fieldSel.appendChild(h('option', { value: '' }, 'Choose a field'));
        fields.forEach(function (x) { fieldSel.appendChild(h('option', { value: x.id }, x.name)); });
      }));
      var entry = D.sheet({ title: 'Journal list' }, h('div.sheet-pad.jl-pad', h('div.jl-pick', fieldSel, subSel), note, list, h('div.jl-foot', addBtn)));
    }


    function hiddenKeys() { try { var k = JSON.parse(S.getMeta('public_hidden', '[]')); return Array.isArray(k) ? k : []; } catch (e) { return []; } }
    function hide(key) {
      var k = hiddenKeys();
      if (k.indexOf(key) < 0) k.push(key);
      S.setMeta('public_hidden', JSON.stringify(k.slice(-1000)));
    }

    /** Papers from authors and searches you read, not yet in your library. */
    // papers already read from the feed, by key: parsing each one's record again on every visit is what made the tab slow
    var parsed = {};
    function readItems(limit) {
      var refs = [];
      // only as many as are shown, and the next page
      S.feedItems(limit || shown + PAGE).forEach(function (it) {
        var c = parsed[it.key];
        if (!c || c.raw !== it.raw) { c = parsed[it.key] = { raw: it.raw, ref: O.feedRef(it) }; }
        var r = c.ref;
        if (r && r.title) { r._item = it; refs.push(r); }
      });
      var dups = S.checkDuplicates(refs);
      // looked up once per visit, not once per paper
      var jg = S.journalGroups().groups, ag = S.authorGroups().groups, cs = S.concepts();
      var byLabel = {};
      // each follow's logic, compiled once per visit (as the check uses it: its own keywords and the global ones, if ticked)
      S.follows().forEach(function (f) {
        var op = S.followOptions(f.id), all = f.kind === 'author' && op.all;
        var lines = (op.own ? f.keywords : []).concat(op.global ? (f.kind === 'journal' ? jg : f.kind === 'author' ? ag : []) : []);
        byLabel[f.label] = { f: f, all: all, rule: TESS.logic.compile(lines, cs) };
      });
      return pairVersions(refs.filter(function (r, i) {
        // a review or an author response fetched before this check existed: dropped, as if never come
        if (!r._item.copied && TESS.logic.reviewPiece(r.title, r.type, r.doi)) { S.setFeedState(r._item.key, 2); return false; }
        if (dups[i] === null || r._item.copied) return true;   // copied to the Personal library from here: it stays, marked
        // already in your Personal library: shown, marked as there (green), not hidden
        S.setFeedState(r._item.key, 4); r._item.copied = true;
        return true;
      }).map(function (r) {
        var said = null;
        return { ref: r, at: r._item.date || '', fresh: r._item.fresh, copied: !!r._item.copied, text: U.fold([r.title, r.abstract, r.journal].join(' ')), feed: true,
          sources: (r._item.via || []).map(function (l) {
            var e = byLabel[l], f = e ? e.f : null;
            var kind = f ? f.kind : 'author';
            // the keyword groups of its query that this paper matched
            var matched = [], logic = null;
            if (f && (kind === 'journal' || kind === 'author') && !e.all) {
              if (said === null) said = TESS.logic.canon([r.title, r.abstract].join(' '));
              matched = e.rule.words(said);
              logic = e.rule.explain(said);   // (the logic itself, AND and OR, when more than one word was asked for)
            }
            return { logic: logic, key: 'r:' + U.fold(l), name: kind === 'author' ? displayName(l) : kind === 'journal' ? shortJournal(l) : l, role: kind === 'author' ? 'published' : kind === 'journal' ? 'journal' : 'search', matched: matched };
          }) };
      }));
    }

    /**
     * A preprint and its journal version (same title and first author), both in the Public library: one box, the
     * journal version's, with the preprint beside it (its PDF too); what brought either in is shown. Adding,
     * removing or marking it low priority counts for both. The same for a copy kept at a repository (by title alone).
     */
    function pairVersions(items) {
      var R = TESS.records;
      if (!R) return items;
      function join(a, b) {
        a.pairKeys = (a.pairKeys || []).concat(b.ref._item ? [b.ref._item.key] : [], b.pairKeys || []);
        a.fresh = a.fresh || b.fresh;
        a.copied = a.copied || b.copied;
        if (b.at > a.at) a.at = b.at;
        var seen = {};
        a.sources = a.sources.concat(b.sources).filter(function (src) { if (seen[src.key]) return false; seen[src.key] = 1; return true; });
        if (!a.ref.abstract && b.ref.abstract) a.ref.abstract = b.ref.abstract;
      }
      // the same work kept at a repository (a dataset at Zenodo, a record at the NIMH Data Archive): a purple chip on
      // the paper of that title, not a box of its own; adding, removing or marking it low counts for both
      if (R.joinRepos) items = R.joinRepos(items, function (x) { return x.ref; }, join);
      // the same paper by its DOI (OpenAlex can answer a preprint's DOI with the journal version): once
      var byDoi = {};
      items = items.filter(function (x) {
        var k = R.keyOf(x.ref);
        if (!k) return true;
        if (byDoi[k]) { join(byDoi[k], x); return false; }
        byDoi[k] = x;
        return true;
      });
      var byKey = {};
      items.forEach(function (x, i) { var k = R.versionKey(x.ref); if (k) (byKey[k] = byKey[k] || []).push(i); });
      var drop = {};
      Object.keys(byKey).forEach(function (k) {
        var at = byKey[k];
        if (at.length < 2) return;
        var pub = at.filter(function (i) { return !R.isPreprint(items[i].ref); })[0];
        var pre = at.filter(function (i) { return R.isPreprint(items[i].ref); })[0];
        if (pub === undefined || pre === undefined) return;
        var a = items[pub], b = items[pre];
        a.ref._pair = b.ref;
        join(a, b);
        drop[pre] = 1;
      });
      return items.filter(function (x, i) { return !drop[i]; });
    }

    /** The same paper (by DOI, else by title) once: the first kept, with every source, new if any copy is. */
    function sameOnce(list) {
      var at = {}, out = [];
      list.forEach(function (x) {
        var r = x.ref || {}, k = r.doi ? 'doi:' + U.fold(U.cleanDoi(r.doi)) : r.title ? 't:' + U.titleKey(r.title) : '';
        var first = k ? at[k] : null;
        if (!first) { if (k) at[k] = x; out.push(x); return; }
        (x.sources || []).forEach(function (src) { if (!(first.sources || []).some(function (o) { return o.key === src.key; })) (first.sources = first.sources || []).push(src); });
        if (x.fresh) first.fresh = true;
      });
      return out;
    }

    function render() {
      var seq = ++renderSeq;
      var items = readItems();
      if (!demo && TESS.people && TESS.people.canShare() && TESS.people.followingNames && !following.loaded) {
        following.loaded = true;
        TESS.people.followingNames(guard(function (names) { following = names || []; following.loaded = true; followedNames = following.slice(); draw(lastItems, lastWaiting); }));
      }
      if (!demo && TESS.people && TESS.people.canShare()) {
        draw(items, true);   // what we have now; shares follow
        TESS.people.timeline(guard(function (list) {
          if (seq !== renderSeq || !list || !list.length) return;
          var gone = hiddenKeys();
          list = list.filter(function (sh) { return gone.indexOf(sh.key) < 0; });
          var refs = list.map(TESS.people.shareRef);
          var have = S.checkDuplicates(refs);
          list.forEach(function (sh, i) {
            // shared papers are dated by when they were published, papers sent to you by when they were sent
            items.push({ ref: refs[i], at: sh.private ? sh.at : (sh.published || (sh.year ? String(sh.year) : '')), fresh: sh.fresh, text: U.fold([sh.title, sh.journal].join(' ')),
              by: sh.by.name, sent: !!sh.private, share: sh, have: have[i], copied: have[i] !== null,
              sources: [{ key: 'f:' + U.fold(sh.by.name), name: sh.by.name, role: sh.private ? 'sent' : 'shared' }] });
          });
          draw(items, false);
          syncTabs();
        }));
      } else {
        draw(items, false);
      }
    }

    /** The search box: title, authors, journal or who sent it; when nothing matches, the abstracts. */
    function filtered(items) {
      var q = U.fold(feedQuery);
      if (!q) return items;
      var words = q.split(/\s+/).filter(function (w) { return w; });
      function has(text) { return words.every(function (w) { return text.indexOf(w) >= 0; }); }
      var hit = items.filter(function (x) {
        var r = x.ref || {};
        return has(U.fold([r.title, (r.authors || []).join(' '), r.journal, x.by].join(' ')));
      });
      if (hit.length) return hit;
      hit = items.filter(function (x) { return x.ref && x.ref.abstract && has(U.fold(x.ref.abstract)); });
      hit.inAbstract = true;
      return hit;
    }



    /** The labels on top, in groups: who shared papers with you (people you follow, and anyone who sent you one), whose papers you read, and your searches. */
    function drawLabels(items) {
      D.clear(cloud);
      var net = publicNet();
      netBtn.hidden = !net;
      if (!net) { netOn = false; netPick = null; }
      netBtn.classList.toggle('is-on', netOn);
      netBtn.setAttribute('aria-pressed', netOn ? 'true' : 'false');
      // (the Simple version: no filters, boxes or network; they are hidden, and nothing is filtered: see draw)
      el.classList.toggle('is-net', netOn && !simple());
      if (netOn && !simple()) { cloud.appendChild(netGraph(net, items)); paintPanel(); return; }
      var seen = {}, groups = { shared: [], published: [], journal: [], search: [] };
      function add(src) {
        if (seen[src.key]) return;
        seen[src.key] = 1;
        groups[src.role === 'sent' ? 'shared' : src.role].push(src);
      }
      S.follows().forEach(function (f) {
        if (f.kind === 'journal') { var jk = journalKey(f.label); if (jk) add({ key: jk, name: shortJournal(M.cleanJournal(f.label)), role: 'journal' }); return; }
        add({ key: 'r:' + U.fold(f.label), name: f.kind === 'author' ? displayName(f.label) : f.label, role: f.kind === 'author' ? 'published' : 'search' });
      });
      following.forEach(function (n) { add({ key: 'f:' + U.fold(n), name: n, role: 'shared' }); });
      // the journals the papers appeared in, as chips too (a paper from an author you read, in a journal you do not)
      items.forEach(function (x) {
        (x.sources || []).forEach(function (src) { if (src.role !== 'journal') add(src); });
        var jk = journalKey(x.ref && x.ref.journal);
        if (jk) add({ key: jk, name: shortJournal(M.cleanJournal(x.ref.journal)), role: 'journal' });
      });
      // the filters: the papers' keyword tags, which journal, and how recent; Filter shows or hides them
      function redraw() { draw(lastItems, lastWaiting); body.scrollTop = 0; }
      // tapping a page's name (Keywords, Journals...) switches the chips off (nothing filtered by them); again, the same
      // chips come back, unless a chip was tapped in between
      function section(title, chips, list, i) {
        // at the right of its name, a small square: a cross while chips of this page are on; tapped, they go off (the
        // square empty); tapped again, the same chips come back, unless a chip was tapped in between
        var box = filterBox(guard(function () {
          if (picked.length) { headMemo = { keys: picked, at: activeAt }; picked = []; activeAt = -1; }
          else if (headMemo) { picked = headMemo.keys; activeAt = headMemo.at; headMemo = null; }
          redraw();
        }));
        // one state for every topic: a cross while chips are on (on any topic), the round arrow while they can come back
        box.paint(picked.length ? 'on' : headMemo ? 'off' : '', title);
        // All: every chip of this topic on; then None: every chip off (also when only some were on)
        var keys = list.map(function (src) { return src.key; });
        var anyOn = activeAt === i && picked.length > 0;
        var allBtn = h('button.filter-all', { type: 'button', 'aria-label': anyOn ? 'Every chip of ' + title + ' off' : 'Every chip of ' + title + ' on', onclick: guard(function () {
          headMemo = null;
          if (anyOn) { picked = []; activeAt = -1; }
          else if (keys.length) { picked = keys.slice(); activeAt = i; }
          redraw();
        }) }, anyOn ? 'None' : 'All');
        var head = h('div.filter-head.is-toggle.kw-head.has-all', { 'class': picked.length ? 'has-on' : '' }, allBtn);
        return h('div.filter-sec.is-open', head, h(i === 0 ? 'div.filter-body.words-body' : 'div.label-cloud.filter-body', chips));
      }
      // every chip starts off (outlined) and nothing is filtered; tapping one switches it on: only its papers, and
      // those of the others switched on with it
      function chipsOf(list, i, found, onTap) {
        return list.map(function (src) {
          var on = isOn(src.key, i);
          var isC = src.key.indexOf('c:') === 0, held = false;
          var el = h('button.label-chip', { type: 'button', 'class': (on ? 'is-on' : '') + (isC ? ' is-concept' : '') + (isC && partP(src.key) ? ' is-part' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-key': src.key, style: '--c:' + labelColour(src.name),
            onclick: guard(function () {
              if (held) { held = false; return; }   // the click that ends a hold
              if (onTap) { onTap(src.key); return; }
              // among the matches of the search: the search box empties and this chip alone is on
              if (found) { top.set(''); feedQuery = ''; kwRow.update(''); picked = withLeavesP([src.key]); activeAt = i; headMemo = null; render(); body.scrollTop = 0; return; }
              // on or off; on a page other than the one that filters, that filter goes and this chip alone is on
              if (activeAt !== i) { picked = []; activeAt = i; on = false; }
              // a Concept: its leaves come on with it and go with it
              var lv = leavesP(src.key);
              picked = picked.filter(function (k) { return k !== src.key && !(on && lv && lv.keys.indexOf(k) >= 0); });
              if (!on) picked = withLeavesP(picked.concat([src.key]));
              if (!picked.length) activeAt = -1;
              headMemo = null;
              // a Concept switched on: its tree in a window for three seconds
              if (isC) closeConceptWindow();   // (its window only when held)
              redraw();
              var w = conceptWindowOpen(); if (w) w.refresh();
            }) }, src.name);
          // a Concept held: its tree in a window until closed
          if (isC && !found && i === 0) {
            var timer = null, from = null;
            var stop = function () { if (timer) { root.clearTimeout(timer); timer = null; } };
            el.addEventListener('pointerdown', function (e) {
              if (e.button !== 0) return;
              held = false; from = [e.clientX, e.clientY]; stop();
              timer = root.setTimeout(guard(function () {
                timer = null; held = true;
                // held: its tree in a window under it (on or off as it was); no keywords under it: switched as by a tap
                if (!showTreeP(src.key, el, false)) { held = false; swallowClick(); el.click(); held = true; }
              }), CHIP_HOLD_MS);
            });
            el.addEventListener('pointermove', function (e) { if (from && (Math.abs(e.clientX - from[0]) > 8 || Math.abs(e.clientY - from[1]) > 8)) stop(); });
            el.addEventListener('pointerup', stop);
            el.addEventListener('pointercancel', stop);
            el.addEventListener('pointerleave', stop);
            el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
          }
          return el;
        });
      }
      // the keyword tags the papers carry (what each journal's keywords matched)
      var tagSeen = {}, tags = [];
      items.forEach(function (x) {
        tagsOf(x).forEach(function (t) {
          var k = 't:' + U.fold(t);
          if (!tagSeen[k]) { tagSeen[k] = { key: k, name: t, n: 0 }; tags.push(tagSeen[k]); }
          tagSeen[k].n++;
        });
      });
      tags.sort(function (a, b) { return a.name.localeCompare(b.name); });
      var conSeen = {};
      conceptsOf(items).forEach(function (c) { conSeen[c.key] = 1; });
      // the keywords in no Concept (nor spelled as one): one more Concept, No concept
      var inAnyC = {};
      S.concepts().forEach(function (c) { inAnyC['t:' + U.fold(c.name)] = 1; c.words.forEach(function (w) { inAnyC['t:' + U.fold(w)] = 1; }); });
      lastTags = tags;
      freeTags = tags.filter(function (t) { return !inAnyC[t.key]; });
      if (freeTags.length) conSeen[NONE_P] = 1;
      // (a Concept's leaves stay on with it: it may match by the words in the text, not only by keywords)
      picked = picked.filter(function (k) { return seen[k] || tagSeen[k] || conSeen[k] || absorbedP(k); });
      if (!picked.length) activeAt = -1;
      // how recent on top (made once, so it can be dragged while the rest is drawn again), then keywords and journals
      var at = spanAt(within);
      feedSpan.paint(at);
      // three pages side by side, swiped between: Concepts and keywords (one page, the Concepts first), Journals, then the
      // authors you read or follow (and the people who share with you). The page shown is kept as they are drawn again.
      var cons = conceptsOf(items);
      var authors = groups.published.concat(groups.shared);
      var PAGE_NAMES = ['Keywords', 'Journals', 'Authors'];
      // how many of these papers have each: the most used first (and see their colours)
      var used = {};
      items.forEach(function (x) { for (var i = 0; i < 3; i++) filedUnder(x, i, true).forEach(function (f) { used[f.key] = (used[f.key] || 0) + 1; }); });
      function mostFirst(a, b) { return (used[b.key] || 0) - (used[a.key] || 0); }
      cons.sort(mostFirst); tags.sort(mostFirst); groups.journal.sort(mostFirst); authors.sort(mostFirst);
      var lists = [cons.concat(tags), groups.journal, authors];
      var empty = ['No Concepts or keywords on these papers.', 'No journal here.', 'You do not read or follow any author yet. Find them with the search in Search logic.'];
      var secs = lists.map(function (list, i) {
        return section(PAGE_NAMES[i], i === 0 ? wordChips(cons, tags) : list.length ? chipsOf(list, i) : [h('p.kw-hint', empty[i])], list, i);
      });
      /**
       * The first page: Concepts (dashed) first, then the keywords in none of them, then the rest. While the search has
       * three letters or more: the Concepts that match (by name or by one of their keywords), each with the tree of its
       * keywords under it, then the keywords that match.
       */
      function wordChips(cons, tags) {
        var words = {}, inConcept = {}, tagAt = {}, same = {};
        S.concepts().forEach(function (c) { same['t:' + U.fold(c.name)] = 1; words['c:' + U.fold(c.name)] = c.words; c.words.forEach(function (w) { inConcept['t:' + U.fold(w)] = 1; }); });
        // a keyword spelled exactly as a Concept: merged into it (the Concept's chip stands for both)
        tags = tags.filter(function (t) { return !same[t.key]; });
        tags.forEach(function (t) { tagAt[t.key] = t; });
        var q = U.fold((chipsAway ? chipQuery : feedQuery) || '').trim();   // (side by side: the chips' own search box)
        if (q.length < 3 || simple()) {
          // the Concepts only, each one chip (its tree in a window when tapped or held), then No concept
          var row = chipsOf(cons, 0);
          if (freeTags.length) row = row.concat(chipsOf([{ key: NONE_P, name: 'No concept' }], 0));
          var out = [h('div.label-cloud.words-concepts', row.length ? row : h('p.kw-hint', 'No keywords on these papers.'))];
          return out;
        }
        function hit(name) { return U.fold(name).indexOf(q) >= 0 || S.aliasesOf(name).some(function (a) { return U.fold(a).indexOf(q) >= 0; }); }
        var shown = {}, boxes = [];
        cons.forEach(function (c) {
          var ws = words[c.key] || [];
          if (U.fold(c.name).indexOf(q) < 0 && !ws.some(hit)) return;
          var have = ws.map(function (w) { return tagAt['t:' + U.fold(w)]; }).filter(Boolean);
          var tree = h('div.chip-tree', { role: 'group', 'aria-label': 'Keywords of ' + c.name });
          chipsOf(have, 0, true).forEach(function (chip, i) {
            shown[have[i].key] = 1;
            tree.appendChild(h('div.chip-tree-line' + (i === have.length - 1 ? '.is-end' : ''), h('span.chip-tree-cell', { 'aria-hidden': 'true' }), chip));
          });
          boxes.push(h('div.chip-tree-box', chipsOf([c], 0, true), tree));
        });
        var found = tags.filter(function (t) { return !shown[t.key] && hit(t.name); });
        if (!boxes.length && !found.length) return [h('p.kw-hint', 'No Concept or keyword has these letters.')];
        var out2 = [h('div.label-cloud.words-concepts.is-found.is-grid', boxes), h('div.label-cloud.words-keywords.is-grid', chipsOf(found, 0, true))];
        root.setTimeout(function () { out2.forEach(gridChips); }, 0);
        return out2;
      }
      var pages = h('div.kw-pages.feed-pages', secs.map(function (sec, i) { return holdHead(h('div.kw-page' + (i ? '.kw-page' + (i + 1) : '.kw-page1'), sec)); }));
      if (feedPage < 0) feedPage = 0;
      fold.label(PAGE_NAMES[feedPage]);
      pages.addEventListener('scroll', function () {
        var i = Math.round(pages.scrollLeft / (pages.clientWidth || 1));
        if (i === feedPage || i < 0 || i >= secs.length) return;
        feedPage = i;
        kwRow.node.classList.toggle('is-muted', (filterOpen || chipsAway) && i === 0 && !simple());
        fold.label(PAGE_NAMES[i]);
      }, { passive: true });
      // once the strip has stopped (drawing mid-swipe would stop it): the papers below follow the page; the chips
      // stay as they are (they do not change with the page), so nothing flashes
      fitPages(pages);
      var bodyFor = feedPage;
      pages.onSettle(guard(function () {
        if (feedPage === bodyFor) return;
        bodyFor = feedPage;
        if (picked.length || within || (boxView && !feedQuery)) draw(lastItems, lastWaiting, true, true);
      }));
      feedPagesNow = pages;
      fold.allFrom(function () { var pg = !(netOn && !simple()) && feedPagesNow && feedPagesNow.children[feedPage]; return pg ? pg.querySelector('.filter-all') : null; });
      // each chip's colour: how many of these papers have it (No concept stays grey)
      Array.prototype.forEach.call(pages.children, function (pg) { heatChips([pg], function (k) { return used[k]; }, function (k) { return k === NONE_P; }); });
      cloud.appendChild(h('div.feed-filters', h('div.filter-secs', pages)));
      // drawn again on the page shown, at once and without animating there (else a tap shows Concepts for a moment,
      // then a fast swipe back); again a moment later if it was not laid out yet (the tab hidden)
      var startAt = feedPage;
      function toPage() { pages.style.scrollBehavior = 'auto'; pages.scrollLeft = pages.children[startAt].offsetLeft - pages.children[0].offsetLeft; pages.style.scrollBehavior = ''; }
      if (startAt) { toPage(); if (!pages.clientWidth) root.setTimeout(toPage, 0); }
      paintPanel();
    }
    /** The filters' frame as things stand: open or folded, the buttons beside the search, the pull circle. */
    function paintPanel() {
      if (!filterOpen) splitFull = false;
      fold.paint(filterOpen, (netOn ? !!netPick : picked.length) || within, splitFull && !chipsAway);
      viewIcon(boxBtn, boxView);
      boxBtn.setAttribute('aria-pressed', boxView ? 'true' : 'false');
      boxBtn.setAttribute('aria-label', boxView ? 'Show the papers one by one' : 'Show the papers in boxes by ' + PAGE_TITLES[feedPage < 0 ? 0 : feedPage].toLowerCase());
      // searching online: the yellow circle turns above the papers until they are in
      if (refreshing) paintPull(PULL_REST, 'busy');
      else if (pullBusy) paintPull(0, 'back');
      D.clear(timeRow);
      labelsBox.hidden = false;
      var open = filterOpen || chipsAway;   // (in the left column of a wide screen: always open)
      if (chipsAway) fold.paint(true, (netOn ? !!netPick : picked.length) || within);
      labelsBox.classList[open ? 'add' : 'remove']('is-open');
      el.classList.toggle('has-filter-open', open && !chipsAway);
      el.classList.toggle('split-full', open && splitFull && !chipsAway);
      labelsBox.setAttribute('aria-hidden', open ? 'false' : 'true');
      if ('inert' in labelsBox) labelsBox.inert = !open;
      kwRow.node.classList.toggle('is-muted', open && feedPage <= 0 && !simple());
    }
    // a wide screen: the chips and their sliders go to the left column, the papers fill this one
    var chipsAway = false, chipBar = null, chipQuery = '';
    view.chipParts = {
      away: function (col) {
        chipsAway = true;
        col.appendChild(h('p.chipcol-title', 'Public library'));
        // a search box of its own above the chips (Concepts and keywords); the papers keep theirs on the right
        if (!chipBar) chipBar = ribbon('Search Concepts and keywords', function (t) { chipQuery = t; drawLabels(lastItems); }, null);
        col.appendChild(chipBar.node); col.appendChild(fold.node); col.appendChild(labelsBox);
        drawLabels(lastItems);
      },
      home: function () {
        chipsAway = false;
        el.insertBefore(labelsBox, pullStrip); el.insertBefore(fold.node, pullStrip);
        el.insertBefore(kwRow.node, el.firstChild); el.insertBefore(top.node, el.firstChild);
        drawLabels(lastItems);
      }
    };

    /** The Concepts a paper has: any of a Concept's keywords among its keyword tags, or in its title, abstract or journal. */
    function conceptKeys(x) {
      if (x._ck) return x._ck;
      var cs = S.concepts();
      if (!cs.length) return (x._ck = []);
      var tags = tagsOf(x).map(U.fold), L = TESS.logic;
      // in the text: whole words, British and American alike, as the reading logic matches (Tau is not Taurine)
      var said = null;
      var out = cs.filter(function (c) {
        // a keyword spelled as the Concept is the Concept (one chip, never a leaf of its own tree)
        if (tags.indexOf(U.fold(c.name)) >= 0) return true;
        return c.words.some(function (w) {
          if (!w) return false;
          if (tags.indexOf(U.fold(w)) >= 0) return true;
          if (said === null) said = L.canon(x.text || '');
          return L.keyForms(w).some(function (f) { return L.hasPhrase(said, f); });
        });
      }).map(function (c) { return 'c:' + U.fold(c.name); });
      return (x._ck = out);
    }
    /** The Concepts these papers have, in the order they were made. */
    function conceptsOf(items) {
      var has = {};
      items.forEach(function (x) { conceptKeys(x).forEach(function (k) { has[k] = 1; }); });
      return S.concepts().filter(function (c) { return has['c:' + U.fold(c.name)]; }).map(function (c) { return { key: 'c:' + U.fold(c.name), name: c.name }; });
    }

    /** The keyword tags on a paper: the words its journals' keyword groups matched. */
    function tagsOf(x) {
      var out = [];
      (x.sources || []).forEach(function (src) {
        (src.matched || []).forEach(function (g) {
          String(g).split(',').forEach(function (w) {
            w = w.trim();
            if (!w || w.charAt(0) === '@') return;   // a Concept the logic matched: among the Concepts, not the keywords
            w = U.capital(w);
            if (out.map(U.fold).indexOf(U.fold(w)) < 0) out.push(w);
          });
        });
      });
      return out;
    }

    var PAGE_TITLES = ['Concepts and keywords', 'Journals', 'Authors'];
    var openBoxes = {};   // the boxes opened during this visit (all start folded)
    /** What a paper is filed under on a filter page: [{ key, name }]. */
    // (page 0, Concepts and keywords: its Concepts, or its keywords when it is in none; both when chips are chosen)
    function filedUnder(x, page, both) {
      if (page === 0) {
        var cs = {}; S.concepts().forEach(function (c) { cs['c:' + U.fold(c.name)] = c.name; });
        var con = conceptKeys(x).map(function (k) { return { key: k, name: cs[k] || k.slice(2) }; });
        var tg = tagsOf(x).map(function (t) { return { key: 't:' + U.fold(t), name: t }; });
        if (both && freeTags.some(function (t) { return tg.some(function (g) { return g.key === t.key; }); })) con.push({ key: NONE_P, name: 'No concept' });
        return both ? con.concat(tg) : con.length ? con : tg;
      }
      // journals: where the paper itself appeared (not the journal you read that brought it, which may be none)
      if (page === 1) { var jn = x.ref && M.cleanJournal(x.ref.journal || ''); return jn ? [{ key: 'j:' + U.fold(jn), name: shortJournal(jn) }] : []; }
      var roles = ['published', 'shared', 'sent'];
      return (x.sources || []).filter(function (src) { return roles.indexOf(src.role) >= 0; }).map(function (src) { return { key: src.key, name: src.name }; });
    }
    /** The papers in coloured boxes, one per Concept, keyword, journal or author (by the page shown), then Uncategorized. */
    // a paper's publication date as text that sorts (2025-03-14, or the year alone), '' when unknown (sorts last)
    function pubKey(r) {
      r = r || {};
      var d = String(r.date || r.published || '');
      if (/^\d{4}(-\d\d){0,2}/.test(d)) return d.slice(0, 10);
      return r.year ? String(r.year) : '';
    }
    function drawBoxes(list) {
      var page = feedPage < 0 ? 0 : feedPage, groups = {}, order = [], none = [];
      // the new papers of this update (the number on the tab): together in a yellow box first, until the next visit,
      // when they are sorted into the other boxes as any paper
      var news = list.filter(function (x) { return x.fresh; });
      if (news.length) list = list.filter(function (x) { return !x.fresh; });
      // chips chosen on this page: only their boxes (a paper by two chosen authors stands in both)
      var only = picked.length && activeAt === page ? picked : null;
      list.forEach(function (x) {
        var under = filedUnder(x, page, !!only);
        if (only) {
          if (page === 1) {   // a journal chosen may be the one you read that brought the paper
            var names = {}, read = readNames().journals;
            Object.keys(read).forEach(function (k) { names[journalKey(read[k])] = shortJournal(M.cleanJournal(read[k])); });
            under.forEach(function (u) { names[u.key] = u.name; });
            under = journalKeys(x).map(function (k) { return { key: k, name: names[k] || k.slice(2) }; });
          }
          under = under.filter(function (u) { return only.indexOf(u.key) >= 0 && !absorbedP(u.key) && (u.key.indexOf('c:') !== 0 || hasP(x, u.key, [])); });
        }
        if (!under.length) { none.push(x); return; }
        under.forEach(function (u) {
          if (!groups[u.key]) { groups[u.key] = { key: u.key, name: u.name, items: [] }; order.push(u.key); }
          groups[u.key].items.push(x);
        });
      });
      // Concepts in the order they were made; the rest by how many papers
      var gs = order.map(function (k) { return groups[k]; });
      if (page === 0) {
        var at = {}; S.concepts().forEach(function (c, i) { at['c:' + U.fold(c.name)] = i; });
        gs.sort(function (a, b) {
          var ca = at[a.key] !== undefined, cb = at[b.key] !== undefined;
          if (ca && cb) return at[a.key] - at[b.key];
          if (ca !== cb) return ca ? -1 : 1;
          return b.items.length - a.items.length || a.name.localeCompare(b.name);
        });
      } else gs.sort(function (a, b) { return b.items.length - a.items.length || a.name.localeCompare(b.name); });
      if (!gs.length && !none.length && !news.length) return;
      var host = h('div.boxes-host');
      body.appendChild(host);
      var makers = gs.map(function (g) { return function () { return feedBox(g.name, page + '|' + g.key, g.items, false); }; });
      if (news.length) makers.unshift(function () { return feedBox('New', '\u0000new', news, false, '#F3B63F'); });
      if (none.length) makers.push(function () { return feedBox('Uncategorized', page + '|\u0000none', none, true); });
      paced('feed', host, makers);
    }
    function feedBox(name, key, items, uncategorised, colour) {
      items = items.slice().sort(function (a, b) { return pubKey(b.ref).localeCompare(pubKey(a.ref)); });
      var open = !!openBoxes[key], CITES = 8, allCites = false, page = feedPage < 0 ? 0 : feedPage;
      var list = h('div.shelf-papers'), cites = h('div.shelf-cites', { role: 'list' });
      var head = h('button.shelf-head', { type: 'button', onclick: guard(function () { open = !open; openBoxes[key] = open; paint(); }) },
        h('span.shelf-name', { 'class': colour || uncategorised ? '' : isConceptName(name) ? 'is-cname' : 'is-wname' }, name), h('span.shelf-count', String(items.length)), h('span.shelf-arrow', icon('down', 16)));
      var box = h('section.shelf-box.feed-box', { style: '--c:' + (colour || (uncategorised ? '#8a8b93' : labelColour(name))), 'class': uncategorised ? 'is-uncategorised' : '' }, head, cites, list);
      function cite(x) {
        var r = x.ref || {}, a = r.authors || [];
        var who = a.length ? M.nameParts(a[0]).family : (r.title || 'Untitled');
        return who + (a.length > 1 ? ' et al.' : '') + (r.year ? ' (' + r.year + ')' : '');
      }
      function paint() {
        box.classList.toggle('is-open', open);
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
        head.setAttribute('aria-label', (open ? 'Fold ' : 'Open ') + name + ', ' + plural(items.length, 'paper'));
        list.hidden = !open; cites.hidden = open;
        if (open && !list.firstChild) items.forEach(function (x) { list.appendChild(feedCard(x)); });
        if (!open && !cites.firstChild) {
          // folded: each paper as a row, first author et al. (year); tapped, the box opens on that paper
          D.clear(cites);
          items.slice(0, allCites ? items.length : CITES).forEach(function (x, i) {
            // a new paper (the ones the banner counts) stands out in bright yellow
            cites.appendChild(h('button.shelf-cite', { type: 'button', role: 'listitem', 'class': (x.fresh ? 'is-fresh' : '') + (noticeOf(x) === 'withdrawal' ? ' is-withdrawn' : ''), title: (x.fresh ? 'New: ' : '') + ((x.ref && x.ref.title) || ''), onclick: guard(function () {
              open = true; openBoxes[key] = true; paint();
              var card = list.children[i];
              if (card) { if (!card.classList.contains('is-open')) toggleFeedPreview(card, x, boxCtx); root.setTimeout(function () { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60); }
            }) }, cite(x), (page !== 1 || uncategorised) && x.ref && x.ref.journal ? h('i.shelf-cite-journal', ' ' + shortJournal(x.ref.journal)) : null));
          });
          if (!allCites && items.length > CITES) cites.appendChild(h('button.shelf-cite.is-more', { type: 'button', onclick: guard(function () { allCites = true; D.clear(cites); paint(); }) },
            'and ' + plural(items.length - CITES, 'more paper')));
        }
      }
      paint();
      return box;
    }

    // low priority (swiped left): kept on this phone only. Marked during this visit, a paper stays where it is, in red;
    // at the next visit it goes down, under the orange line, with the others (folded away unless opened)
    function lowMap() { try { var o = JSON.parse(S.getMeta('public_low', '{}')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    var low = lowMap(), lowNow = {}, lowOpen = false, copiedNow = {};
    function keyOf(x) { return x.feed && x.ref._item ? x.ref._item.key : x.share ? 's:' + x.share.key : 'd:' + (x.ref.doi || x.ref.title); }
    // low: swiped left here, or removed from your Personal library
    function isLow(x) { return !!low[keyOf(x)] || (!!x.ref && wasRemoved(x.ref) && S.checkDuplicates([x.ref])[0] == null); }
    function setLow(x, on, card) {
      var k = keyOf(x);
      if (x.ref) track(on ? 'low' : 'unlow', x.ref, { via: feedVia(x) });
      if (on) { low[k] = Date.now(); lowNow[k] = 1; } else { delete low[k]; delete lowNow[k]; keepSaved(x, card); if (x.ref) forgetRemoved(x.ref); }
      var keys = Object.keys(low);
      if (keys.length > 5000) keys.sort(function (a, b) { return low[a] - low[b]; }).slice(0, keys.length - 5000).forEach(function (o) { delete low[o]; });
      S.setMeta('public_low', JSON.stringify(low));
      // taken back in the low-priority part: it goes up among the others at once
      if (!on && card && card.closest('.low-part')) { draw(lastItems, lastWaiting, true); return; }
      if (card) {
        markLow(card, on);
        // overridden: neutral in the Public library (a saved copy stays in your Personal library, not removed)
      } else draw(lastItems, lastWaiting, true);
      // out of scope, but already kept in the Personal library: ask whether to take it out of there too
      if (on) {
        var have = S.checkDuplicates([x.ref])[0];
        if (have !== null && have !== undefined) offerRemoval(x, have, card);
      }
    }
    // a saved (green) paper swiped left: marked to leave your Personal library too, removed when you leave the Public
    // library (as papers swiped left there); swiped right, it stays
    function offerRemoval(x, id, card) {
      var r = S.get(id);
      if (!r || heldUntil(r)) return;   // shared publicly this week: it stays
      doomed[id] = 1;
      if (card) {
        // red, not green: the green line goes until it is swiped right again
        card.classList.remove('is-copied');
        var cp = card.querySelector('.pcard-copied');
        if (cp) cp.parentNode.removeChild(cp);
        var hd = card.querySelector('.pcard-head'), line = card.querySelector('.pcard-doomline');
        if (hd && !line) hd.appendChild(h('span.pcard-doomline', 'It also leaves your Personal library.'));
        redNow(card, true);
      }
    }
    function keepSaved(x, card) {
      var have = S.checkDuplicates([x.ref])[0];
      if (have !== null && have !== undefined) delete doomed[have];
      var line = card && card.querySelector('.pcard-doomline');
      if (line) line.parentNode.removeChild(line);
    }
    var boxCtx = { scroller: body, onChange: function () { render(); }, remove: function (x) { removeItem(x); },
      swipe: true, saveWords: true, isLow: isLow, setLow: setLow, panel: true, saveBySwipe: true,
      copiedNow: function (x) { return !!copiedNow[keyOf(x)]; },   // saved during this visit (its green line: pen and Share)
      add: function (x, card, level) {
        addFromPublic(x, level);
        copiedNow[keyOf(x)] = 1;
        markCopied(card, true);
      } };
    boxCtx.off = function () { return picking(view); };
    function choose(card, x, open) {
      if (noticeOf(x) || !x.ref || !x.ref.title) { card.addEventListener('click', guard(function () { if (!textChosen()) open(); })); return; }
      pickItems[keyOf(x)] = x;
      choosable(card, keyOf(x), view, open);
    }
    function feedCard(x) {
      boxCtx.choose = mayAsk() ? choose : null;
      var card = paperBox(x, boxCtx);
      if (noticeOf(x) === 'withdrawal') card.classList.add('is-withdrawn');   // a withdrawal: all in red
      return card;
    }
    /** A notice rather than a paper (a correction, a withdrawal ...): 'withdrawal', 'notice' or ''. */
    function noticeOf(x) {
      var r = x.ref || {};
      if (r._notice === undefined) r._notice = TESS.logic.noticeKind(r.title, r._oaType);
      return r._notice;
    }

    /** How many new papers came, and what brought them (a change you made, or the regular check). */
    function updates() { try { var l = JSON.parse(S.getMeta('feed_updates', '[]')); return Array.isArray(l) ? l : []; } catch (e) { return []; } }

    function removeItem(x) {
      if (x.feed) { S.setFeedState(x.ref._item.key, 2); (x.pairKeys || []).forEach(function (k) { S.setFeedState(k, 2); }); render(); D.toast('Removed from your Public library'); return; }
      var share = x.share;
      if (share && share.private) {
        TESS.people.dropReceived(share.id, guard(function (err) { if (err) { D.toast(err.message || 'Could not remove it'); return; } hide(share.key); render(); D.toast('Removed'); }));
        return;
      }
      hide(share.key);
      render();
      D.toast('Removed from your Public library');
    }

    /** A paper's chips on a filter page: 0 Concepts and keywords, 1 Journals, 2 Authors (and those who share with you). */
    var AUTHOR_ROLES = ['published', 'shared', 'sent'];
    function chipsOn(x, page) {
      if (page === 0) return conceptKeys(x).concat(tagsOf(x).map(function (t) { return 't:' + U.fold(t); }));
      if (page === 1) return journalKeys(x);
      return (x.sources || []).filter(function (src) { return AUTHOR_ROLES.indexOf(src.role) >= 0; })
        .map(function (src) { return src.key; });
    }
    // a paper's journals: where it appeared, and the journal you read that brought it (one key for a journal either way)
    function journalKey(name) { var j = M.cleanJournal(name || ''); return j ? 'j:' + U.fold(j) : ''; }
    function journalKeys(x) {
      var out = [], own = journalKey(x.ref && x.ref.journal), readBy = readNames().journals;
      if (own) out.push(own);
      (x.sources || []).forEach(function (src) { if (src.role === 'journal' && readBy[src.key]) { var k = journalKey(readBy[src.key]); if (k && out.indexOf(k) < 0) out.push(k); } });
      return out;
    }
    // ---- the network in the Public library: its authors with papers here (in the time chosen) in red; one tapped, only
    // their papers below (tapped again, all of them)
    function authorKeys(x) {
      if (!x._ak) x._ak = ((x.ref && x.ref.authors) || []).map(function (a) { return TESS.reading.personKey(TESS.reading.libraryName(a)); });
      return x._ak;
    }
    function nodeKey(d) { return TESS.reading.personKey(TESS.reading.libraryName(d.name)); }
    function byAuthor(x, key) { return authorKeys(x).indexOf(key) >= 0; }
    function netGraph(net, items) {
      var since = within ? Date.now() - within * 86400000 : 0;
      var have = {};
      items.forEach(function (x) { if (!since || endOf(x.at) >= since) authorKeys(x).forEach(function (k) { have[k] = (have[k] || 0) + 1; }); });
      var b = net.box || { x0: 0, y0: 0, x1: 300, y1: 300 }, pad = 14;
      // at least a phone's width of graph units, as in the reading network: a small network keeps small labels
      var w = Math.max(b.x1 - b.x0 + 2 * pad, 340), hgt = Math.max(b.y1 - b.y0 + 2 * pad, 160);
      var x0 = (b.x0 + b.x1) / 2 - w / 2, y0 = (b.y0 + b.y1) / 2 - hgt / 2;
      var svg = svgEl('svg', { 'class': 'feed-net-graph', viewBox: [x0, y0, w, hgt].join(' '), preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'Your network' });
      var at = {};
      net.nodes.forEach(function (d) { at[d.key] = d; });
      net.links.forEach(function (l) {
        var a = at[l.a], c = at[l.b];
        if (a && c) svg.appendChild(svgEl('line', { x1: a.x, y1: a.y, x2: c.x, y2: c.y, 'class': 'rg-link rg-e' + Math.max(0, Math.min(4, Math.round((l.n - 1) / Math.max(1, net.most - 1) * 4))), 'stroke-width': 1.2 }));
      });
      net.nodes.forEach(function (d) {
        var k = nodeKey(d), n = have[k] || 0, on = netPick === k;
        var gr = svgEl('g', { 'class': 'rg-node feed-net-node rg-step' + (d.step || 0) + (n ? ' has-papers' : '') + (on ? ' is-on' : ''), transform: 'translate(' + d.x + ' ' + d.y + ')', tabindex: '0', role: 'button',
          'aria-label': displayName(d.name) + (n ? ', ' + plural(n, 'paper') + ' here' : '') });
        if (d.read) gr.appendChild(svgEl('circle', { 'class': 'rg-ring', cx: 0, cy: 0, r: d.r + 1.4 }));
        gr.appendChild(svgEl('circle', { 'class': 'rg-dot', cx: 0, cy: 0, r: d.r }));
        var t = svgEl('text', { x: 0, y: d.r + 10, 'text-anchor': 'middle' });
        t.textContent = d.label || displayName(d.name);
        gr.appendChild(t);
        function pick() { netPick = on ? null : k; draw(lastItems, lastWaiting); body.scrollTop = 0; }
        gr.addEventListener('click', guard(pick));
        gr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); guard(pick)(); } });
        svg.appendChild(gr);
      });
      var picked0 = net.nodes.filter(function (d) { return nodeKey(d) === netPick; })[0];
      return h('div.feed-net', svg,
        h('p.feed-net-note', picked0 ? displayName(picked0.name) + '\u2019s papers below. Tap again for all.' : 'Authors in red have papers here. Tap one for their papers.'));
    }
    var activeAt = -1;     // the page whose chips filter (-1: none); all the chips switched on are on it
    // a Concept switched on brings all its keywords (its tree's leaves) on; each can then be switched off and on alone,
    // and the Concept stands for the leaves on (and a keyword spelled as it)
    var CHIP_HOLD_MS = 450;
    var NONE_P = 'c:\u0002none';   // the keywords in no Concept, as one more Concept, last
    var freeTags = [], lastTags = [];
    /** The keywords a Concept's window shows: its own, on these papers or not (it may match by words in the text). */
    function treeLeaves(k) {
      if (k === NONE_P) return freeTags;
      var at = {};
      lastTags.forEach(function (t) { at[t.key] = t; });
      var c = S.concepts().filter(function (c) { return 'c:' + U.fold(c.name) === k; })[0];
      if (!c) return [];
      return c.words.filter(function (w) { return U.fold(w) !== U.fold(c.name) && baseOf(w) !== baseOf(c.name); })
        .map(function (w) { return at['t:' + U.fold(w)] || { key: 't:' + U.fold(w), name: w }; });
    }
    /** Some, not all, of a Concept's keywords on. */
    function partP(k) {
      if (picked.indexOf(k) < 0) return false;
      var ls = bySingular(treeLeaves(k), function (t) { return t.name; }).map(function (g) { return g.rep; });
      return ls.some(function (t) { return picked.indexOf(t.key) >= 0; }) && ls.some(function (t) { return picked.indexOf(t.key) < 0; });
    }
    /** A Concept's tree in the window over the chips; its keywords tapped on or off there. */
    /** Its window; false (and nothing shown) when it has no keywords under it. */
    function showTreeP(k, anchor, timed) {
      // a Concept with no keywords under it: its window all the same, the tree of one (to add keywords to it)
      var conceptP = k !== NONE_P && S.concepts().some(function (c) { return 'c:' + U.fold(c.name) === k; });
      if (!conceptP && !bySingular(treeLeaves(k), function (t) { return t.name; }).length) return false;
      var name = k === NONE_P ? 'No concept' : (S.concepts().filter(function (c) { return 'c:' + U.fold(c.name) === k; })[0] || {}).name || k.slice(2);
      conceptWindow(anchor, name, function (box, w) {
        // singular only: a plural goes on and off with its singular, without a branch of its own
        var gs = bySingular(treeLeaves(w.key), function (t) { return t.name; });
        if (!gs.length) { box.appendChild(h('p.kw-hint', 'No keywords here.')); return; }
        gs.forEach(function (g, i) {
          var t = g.rep, on = picked.indexOf(t.key) >= 0;
          treeLeaf(box, i === gs.length - 1, h('button.label-chip', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false', 'data-key': t.key, style: '--c:' + labelColour(t.name),
            onclick: guard(function () { tapLeafP(w.key, g.all.map(function (x) { return x.key; })); }) }, t.name), t.name, function (kind, n) {
            // (how many of these papers: a keyword by the papers it matched, an alias by the papers that say it)
            if (kind === 'keyword') return g.all.reduce(function (s, x) { return s + (x.n || 0); }, 0);
            var L = TESS.logic, fs = L.keyForms(n);
            return (lastItems || []).filter(function (x) { var said = L.canon(x.text || ''); return fs.some(function (f) { return L.hasPhrase(said, f); }); }).length;
          });
        });
      }, timed, k, { none: k === NONE_P, changed: function () { drawLabels(lastItems); },
        // (the window's tree: a keyword tapped goes on or off, by its singular; the Concept's name, the Concept)
        pick: function (info) {
          if (info.kind === 'concept') {
            var c = root.document.querySelector('.view-feed .label-chip[data-key="' + k.replace(/"/g, '') + '"]');
            if (c) c.click();
            var w = conceptWindowOpen(); if (w) w.refresh();
            return;
          }
          var g = groupOfP(info.word);
          if (g) tapLeafP(k, g.all.map(function (x) { return x.key; }));
        },
        picked: function (info) {
          if (info.kind === 'concept') return picked.indexOf(k) >= 0;
          var g = groupOfP(info.word);
          return !!g && picked.indexOf(g.rep.key) >= 0;
        } });
      function groupOfP(word) {
        var b = baseOf(word);
        return bySingular(treeLeaves(k), function (t) { return t.name; }).filter(function (g) { return g.all.some(function (t) { return baseOf(t.name) === b; }); })[0];
      }
      return true;
    }
    /** A keyword tapped in a Concept's window: on or off; the Concept on while one of its keywords is. */
    function tapLeafP(ck, leaves) {
      var was = picked.indexOf(leaves[0]) >= 0;
      var next = (activeAt === 0 ? picked : []).filter(function (k) { return leaves.indexOf(k) < 0 && k !== ck; });
      if (!was) next = next.concat(leaves);
      if (treeLeaves(ck).some(function (t) { return next.indexOf(t.key) >= 0; })) next.push(ck);
      picked = next; activeAt = picked.length ? 0 : -1;
      headMemo = null;
      draw(lastItems, lastWaiting);
      var w = conceptWindowOpen(); if (w) w.refresh();
    }
    function leavesP(k) {
      if (k === NONE_P) return { words: freeTags.map(function (t) { return t.name; }), keys: freeTags.map(function (t) { return t.key; }), same: '\u0000' };
      if (k.indexOf('c:') !== 0) return null;
      var c = S.concepts().filter(function (c) { return 'c:' + U.fold(c.name) === k; })[0];
      return c ? { words: c.words, keys: c.words.map(function (w) { return 't:' + U.fold(w); }), same: U.fold(c.name) } : null;
    }
    function withLeavesP(keys) {
      var out = keys.slice();
      keys.forEach(function (k) { var c = leavesP(k); if (c) c.keys.forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); }); });
      return out;
    }
    /** A keyword on only as a leaf of a Concept that is on (no box or filter of its own). */
    function absorbedP(k) { return k.indexOf('t:') === 0 && picked.some(function (c) { var x = leavesP(c); return x && x.keys.indexOf(k) >= 0; }); }
    /** Whether a paper has a chip; a Concept on: one of its leaves that are on (by keyword or in the text, as Concepts match). */
    function hasP(x, k, has) {
      var c = picked.indexOf(k) >= 0 && leavesP(k);
      if (!c) return has.indexOf(k) >= 0;
      var tags = tagsOf(x).map(U.fold);
      if (tags.indexOf(c.same) >= 0) return true;
      var L = TESS.logic, said = null;
      return c.words.some(function (w, i) {
        if (!w || picked.indexOf(c.keys[i]) < 0) return false;
        if (tags.indexOf(U.fold(w)) >= 0) return true;
        if (said === null) said = L.canon(x.text || '');
        return L.keyForms(w).some(function (f) { return L.hasPhrase(said, f); });
      });
    }
    /** A paper stays if it has one of the chips switched on (or none is). */
    function passes(x) {
      if (!picked.length) return true;
      var has = chipsOn(x, activeAt);
      // (AND: every chip on, a Concept by one of its keywords on)
      if (chipsAnd()) return picked.filter(function (k) { return !absorbedP(k); }).every(function (k) { return hasP(x, k, has); });
      return picked.some(function (k) { return hasP(x, k, has); });
    }
    // one page filters at a time: the chips of every other page show off. headMemo: the chips switched off by a page's
    // square, to bring back ({ keys, at })
    var headMemo = null;
    function isOn(k, i) { return activeAt === i && picked.indexOf(k) >= 0; }

    var feedPagesNow = null;   // the strip of topic pages drawn last
    /** bodyOnly: the papers alone, the chips above kept (the topic page changed, nothing else). */
    function draw(items, waiting, keepScroll, bodyOnly) {
      lastItems = items; lastWaiting = waiting;
      var scroll = body.scrollTop;
      if (!keepScroll) shown = Math.max(PAGE, shown);
      D.clear(body);
      flat = null;
      if (!bodyOnly || !feedPagesNow || !feedPagesNow.isConnected) drawLabels(items);
      if (!items.length) {
        if (!waiting && !refreshing) {
          body.appendChild(h('div.empty.bookcase-empty',
            h('h2.empty-title', 'Nothing here yet'),
            h('p.empty-text', simple() ? 'Read authors and journals in Search and their new papers arrive here. Papers shared by people you follow on the network, and papers sent to you, come too.'
              : 'Read authors and journals in Search logic (privately) and their new papers arrive here. Follow people on the Tesseract network and the papers they share arrive too.'),
            roots.network ? h('button.btn.btn-primary.empty-import', { type: 'button', onclick: guard(function () { showRoot('network'); }) }, simple() ? 'My network' : 'Find authors to read') : null));
        }
        return;
      }
      var list = items.slice();
      var plain = simple();   // the Simple version: every paper, one by one (no chips, timeline, boxes or network)
      if (plain) ask.clear(); else ask.refresh();
      // what the AI chose, best first (the chips and the time still narrow it)
      var chosenByAi = plain ? null : ask.hits();
      if (chosenByAi) {
        lastShownAll = true;
        body.appendChild(askNote(chosenByAi));
        var whyOf = {};
        chosenByAi.list.forEach(function (x) { whyOf[x.key] = x.why; });
        narrowed(chosenByAi.list.map(function (x) { return askItems[x.key]; }).filter(Boolean)).forEach(function (x) { body.appendChild(askWhy(feedCard(x), whyOf[keyOf(x)])); });
        body.scrollTop = scroll;
        return;
      }
      if (feedQuery) list = filtered(list);
      // a paper stays if it has one of the chips switched on (the network shown: the author tapped in it, if any)
      if (plain) { /* nothing is filtered */ }
      else if (netOn) { if (netPick) list = list.filter(function (x) { return byAuthor(x, netPick); }); }
      else if (picked.length) list = list.filter(passes);
      if (within && !plain) {
        var since = Date.now() - within * 86400000;
        list = list.filter(function (x) { return endOf(x.at) >= since; });
      }
      // new papers of this update first (whatever their date), then the rest by date; low priority at the bottom
      list.sort(function (a, b) { return (b.fresh ? 1 : 0) - (a.fresh ? 1 : 0) || whenOf(b.at) - whenOf(a.at); });
      if (!list.length) {
        var inTime = within && !plain ? SPANS[spanAt(within)][2] : '';
        body.appendChild(h('p.case-status.search-note', (feedQuery ? 'Nothing here matches \u201c' + feedQuery + '\u201d' + (waiting ? ' yet' : '') : inTime && !picked.length && !netPick ? 'No papers' : 'No papers for these choices') + (inTime ? ' in the ' + inTime : '') + '.'));
        if (inTime) body.appendChild(h('button.btn.btn-quiet.btn-block.feed-any-time', { type: 'button', onclick: guard(function () { within = 0; feedSpan.paint(SPAN_ALL); draw(lastItems, lastWaiting); }) }, 'Show older papers'));
        return;
      }
      // notices (corrections, withdrawals, expressions of concern ...): after everything else, in a box of their own
      var notices = list.filter(function (x) { return noticeOf(x); });
      if (notices.length) list = list.filter(function (x) { return !noticeOf(x); });
      // low priority: swiped left (before this visit), or removed from your Personal library
      function lowDown(x) { var k = keyOf(x); return lowNow[k] ? false : !!low[k] || isLow(x); }
      var lowPart = list.filter(lowDown);
      list = list.filter(function (x) { return !lowDown(x); });
      // copied to the Personal library: it stays where it is during this visit (or until a refresh), then goes to the
      // green group at the bottom, above the out-of-scope ones
      var done = list.filter(function (x) { return x.copied && !copiedNow[keyOf(x)]; });
      if (done.length) list = list.filter(function (x) { return !(x.copied && !copiedNow[keyOf(x)]); });
      var fresh = list.filter(function (x) { return x.fresh; }).length;
      // no banner for the new papers: they are shown together, as New, already
      if (boxView && !feedQuery && !plain) {
        // folded filters, boxes on: the papers in coloured boxes by the filter page shown, as in the Personal library
        lastShownAll = true;
        drawBoxes(list);
      } else {
        // one by one, newest first: a paper once, however many brought it (in the boxes it may stand under each chip)
        list = sameOnce(list);
        flat = { list: list, fresh: fresh, done: done, lowPart: lowPart, notices: notices };
        lastShownAll = list.length <= shown;
        addCards(0, shown);
      }
      if (lastShownAll) drawTail(done, lowPart, notices);
      body.scrollTop = scroll;
    }
    // the papers drawn one by one by the last draw, in order, and what comes after the last of them: kept, so that
    // scrolling on adds the next papers below without drawing the ones above again (null: boxes, or nothing drawn)
    var flat = null;
    function addCards(from, to) {
      flat.list.slice(from, to).forEach(function (x, k) {
        if (flat.fresh && from + k === flat.fresh && !feedQuery) body.appendChild(h('div.fresh-end', { 'aria-hidden': 'true' }));
        body.appendChild(feedCard(x));
      });
    }
    /** Under the last paper: older ones being fetched (or Load more, or caught up), then the papers moved to the Personal library and those out of scope. */
    function drawTail(done, lowPart, notices) {
      if (loadingMore) body.appendChild(h('div.online-status.case-status', h('div.spinner', { 'aria-hidden': 'true' }), h('span', 'Finding older papers\u2026')));
      else if (noMore && !feedQuery) body.appendChild(h('p.case-status.search-note.caught-up', icon('check', 14), 'You\u2019re all caught up'));
      // (the Simple version with nothing read: only your network's papers are here, and there are no older ones to fetch)
      else if (!feedQuery && bridge.feedMore && !demo && !(simple() && !S.follows().length)) body.appendChild(h('button.btn.btn-quiet.btn-block.feed-load-more', { type: 'button', onclick: guard(loadOlder) }, 'Load more'));
      // the papers one by one (not in boxes): these too, as paper cards under their line; in boxes: each in its box,
      // folded to author et al. rows
      function part(cls, name, key, items, uncategorised, colour) {
        if (boxView) { body.appendChild(h('div.' + cls, feedBox(name, key, items, uncategorised, colour))); return; }
        var sorted = items.slice().sort(function (a, b) { return pubKey(b.ref).localeCompare(pubKey(a.ref)); });
        var group = h('div.' + cls + '.is-cards', h('p.tail-title', name, h('span.tail-count', ' ' + sorted.length)));
        sorted.forEach(function (x) { group.appendChild(feedCard(x)); });
        body.appendChild(group);
      }
      // copied to the Personal library before this visit: after a green line
      if (done.length) part('moved-part', 'Moved to Personal library', '\u0000moved', done.slice(0, 300), false, '#3fae6a');
      // corrections, withdrawals and other notices, not papers: last, after a purple line
      if (notices && notices.length) part('notice-part', 'Corrections and notices', '\u0000notices', sameOnce(notices).slice(0, 300), false, '#9b7cf0');
      // out of scope: after the orange line
      if (lowPart.length) part('low-part', 'Out of scope', '\u0000low', lowPart.slice(0, 300), true);
    }
    /**
     * Scrolled near the end: the next papers are added under the ones already drawn. Those stay as they are (an open
     * paper stays open, its panel and a note being typed stay), and each paper is drawn once.
     */
    function showMore() {
      if (!flat) { shown += PAGE; draw(lastItems, lastWaiting, true); return; }
      var from = shown;
      shown += PAGE;
      addCards(from, shown);
      lastShownAll = flat.list.length <= shown;
      if (lastShownAll) drawTail(flat.done, flat.lowPart, flat.notices);
    }


    function manageFollow(f) {
      var who = f.kind === 'author' ? displayName(f.label) : f.kind === 'journal' ? f.label : '\u201c' + f.label + '\u201d';
      var oaId = f.kind === 'author' ? f.oa.replace(/^filter=author\.id:/, '').replace(/;.*$/, '') : '';
      D.actionSheet(who, [
        oaId ? { icon: 'person', label: 'Open their page', hint: 'Their papers and profile', action: guard(function () { openPerson({ id: oaId, name: f.label, topics: [] }); }) } : null,
        { icon: 'tag', label: 'Change keywords', hint: f.keywords.length ? f.keywords.map(function (g) { return g.split(',').map(function (w) { return w.trim().replace(/\s*\|\s*/g, ' or '); }).join(' and '); }).join('; or ') : f.kind === 'journal' || f.kind === 'author' ? noneHint(f) : 'None: all new papers come through', action: guard(function () {
          function saved(kw) {
            S.setFollowKeywords(f.id, kw);
            refreshing = true; render();
            feedNow('after you changed keywords');
            refreshReading();
          }
          if (f.kind === 'journal' || f.kind === 'author') groupSheet({ title: 'Keywords for ' + who, groups: f.keywords, onSave: saved, emptyText: noneHint(f) });
          else keywordSheet('Keywords for ' + who, f.keywords, tagSuggestions(), 'Save', saved);
        }) },
        { icon: 'close', label: 'Stop reading', danger: true, action: guard(function () {
            D.dialog({ title: 'Stop reading?', body: who + ' will no longer bring new papers.',
              confirm: 'Stop reading', onConfirm: guard(function () {
                S.removeFollow(f.id);
                if (!S.follows().length) scheduleFeed(false);
                render(); syncTabs();
                refreshReading();
              }) });
        }) }
      ]);
    }

    view.manageFollow = manageFollow;
    view.followJournal = followJournal;
    view.journalList = journalList;
    view.followSource = followSource;
    view.render = render;
    // a visit shows what is stored; the sources are asked again only after six hours (or a change to what you read),
    // which the check itself decides follow by follow; the refresh button asks all of them now
    // drawn again only when something changed: the library, the stored papers, or what this visit marked (a return to
    // the tab with nothing new keeps the page as it was, instead of a full redraw)
    var shownSig = null, markedThisVisit = false;
    function feedSig() { return (S.generation ? S.generation() : '') + '|' + S.feedSig() + '|' + (TESS.people && TESS.people.canShare() ? Math.floor(Date.now() / 120000) : 0); }
    view.onShow = guard(function () {
      var sig = feedSig();
      if (sig !== shownSig || markedThisVisit) { shownSig = sig; markedThisVisit = false; render(); }
      if (S.follows().length) checkFeed(false);
    });
    view.foldFilters = function () {
      if (!filterOpen) return null;
      var was = splitFull;
      filterOpen = false;
      if (netPick) { netPick = null; draw(lastItems, lastWaiting); } else drawLabels(lastItems);
      return function () { filterOpen = true; splitFull = was; drawLabels(lastItems); };
    };
    view.onHide = function () {
      removeDoomed();   // saved papers swiped left leave your Personal library now
      S.setFeedState(null, 1, 0);
      S.setMeta('feed_updates', '[]');
      if (Object.keys(lowNow).length || Object.keys(copiedNow).length) markedThisVisit = true;
      lowNow = {}; lowOpen = false; copiedNow = {};   // what was marked low, or copied, goes down at the next visit
      if (netPick) { netPick = null; markedThisVisit = true; }   // the author tapped in the network: every paper at the next visit
      syncTabs();
    };
    view.refresh = function (done) { refreshing = !done ? refreshing : false; render(); };
    // S is another library now (the tour's examples, or yours again): nothing chosen, nothing marked, drawn from it
    view.reload = function () {
      picked = []; activeAt = -1; headMemo = null; feedPage = -1; within = startSpan(); feedSpan.paint(spanAt(within)); netPick = null;
      filterOpen = false; boxView = S.getMeta('public_boxes', '') === '1';
      low = lowMap(); lowNow = {}; lowOpen = false; copiedNow = {}; openBoxes = {};
      shown = PAGE; noMore = false; loadingMore = false; refreshing = false;
      feedQuery = ''; top.set(''); ask.clear();
      following = []; following.loaded = !!demo;
      render(); body.scrollTop = 0;
    };
    view.render = render;
    view.onBack = function () {
      if (ask.node.hidden) return false;
      top.set(''); ask.input('');
      return true;
    };
    view.doneRefreshing = function (ev) {
      var was = refreshing;
      if (ev && ev.added > 0) {
        var log = updates();
        log.push({ added: ev.added, reason: S.getMeta('feed_reason', '') || 'from the regular check', at: Date.now() });
        S.setMeta('feed_updates', JSON.stringify(log.slice(-12)));
      }
      S.setMeta('feed_reason', '');
      refreshing = false; noMore = false;
      // a quiet check that found nothing new changes nothing on screen
      if (was || !ev || ev.added || ev.error) render();
    };
    view.doneMore = function (ev) {
      loadingMore = false;
      if (!ev.added && !ev.quota) noMore = true;
      shown += PAGE;
      render();
    };
    return view;
  }

  // =====================================================================
  // Asking the AI for papers: a search in either library that starts with /api
  // =====================================================================

  /** What is asked, when a search starts with /api (else null: an ordinary search); '' while it is being typed. Advanced only. */
  function askText(q) {
    if (demo || simple() || visit) return null;
    q = String(q || '');
    if (/^\s*\/(a|ap)?$/i.test(q)) return '';
    var m = /^\s*\/api(?![^\s:])[\s:]*([\s\S]*)$/i.exec(q);
    return m ? m[1].trim() : null;
  }

  /** A paper's own free PDF fetched without a word on screen: cb(file, size), or cb(null) when there is none. */
  function fetchPdfQuietly(ref, live, cb) {
    var over = false;
    function end(file, size) { if (!over) { over = true; cb(file, size); } }
    ref._pdf = ref._pdf || [];
    O.findPdf(ref, guard(function (urls) {
      if (!urls.length || !live()) { end(null); return; }
      var token = 'q' + (++dlSeq);
      downloads[token] = { quiet: function (ev) { end(ev.ok ? ev.file : null, ev.size); }, timer: root.setTimeout(function () { delete downloads[token]; end(null); }, 240000) };
      bridge.downloadPdf(token, JSON.stringify(urls), M.pdfDisplayName(ref));
    }));
  }

  /** The PDFs these papers lack, looked for two at a time and kept (o.keep): step(looked for, found), then done(found). */
  function fetchPdfs(o, wanted, live, step, done) {
    var i = 0, busy = 0, ready = 0, got = 0;
    (function fetchNext() {
      if (!live()) return;
      if (wanted.length) step(ready, got);
      if (ready >= wanted.length) { done(got); return; }
      while (busy < 2 && i < wanted.length) {
        (function (x) {
          busy++;
          var ref = o.load(x);
          function next() { busy--; ready++; root.setTimeout(guard(fetchNext), 0); }
          if (!ref) { next(); return; }
          fetchPdfQuietly(ref, live, guard(function (file, size) {
            // (one that came after Stop is kept too: it is there already)
            if (file && o.keep(x, file, size)) { x.pdf = file; x.size = size; got++; }
            next();
          }));
        })(wanted[i++]);
      }
    })();
  }
  /** What the AI gets of a paper (never your notes): null when it is gone. */
  function askRecord(o, x, inFull) {
    var f = o.load(x);
    return f && { key: x.key, title: f.title, authors: f.authors, journal: f.journal, year: f.year, abstract: f.abstract, pdf: inFull ? x.pdf || '' : '', size: x.size || 0 };
  }

  /**
   * The box under a library's search while it starts with /api. o: scope(): the papers now shown there (by the chips
   * and the time), [{ key, id (in your Personal library, or null), pdf, find (a PDF can be looked for) }]; load(p):
   * its full record; keep(p, file, size): its PDF fetched, kept in the Personal library; where: how that place is
   * called; changed(): answers came or went. Returns { node, input(text), go(text), refresh(), hits(), clear() }; hits():
   * null, or { list: [{ key, why }], note, more }.
   */
  function askBox(o) {
    var node = h('div.ask-box', { hidden: true, role: 'group', 'aria-label': 'Ask the AI for papers' });
    var question = '', result = null, run = null, papers = null;
    function full() { return !WEB && S.getMeta('ask_full', '') === '1'; }
    function ai() { return T.reviser(); }
    function plan() {
      var p = { all: papers.length, have: 0, find: 0, none: 0 };
      papers.forEach(function (x) { if (x.pdf) p.have++; else if (x.find) p.find++; else p.none++; });
      return p;
    }
    function planText(p) {
      if (!p.all) return 'No papers here to search. Switch off some chips or choose a longer time.';
      var t = plural(p.all, 'paper') + ' in ' + o.where() + '.';
      if (!full()) return t + ' Their titles and abstracts are sent to ' + ai().name + '.';
      t += ' ' + (p.have === 1 ? '1 has its PDF' : p.have + ' have their PDF') + '.';
      if (p.find) t += ' ' + plural(p.find, 'PDF') + ' will be looked for online first' + (o.adds ? ' (a paper found is added to your Personal library with its PDF)' : ' and kept in your library') + '.';
      if (p.none) t += ' ' + p.none + ' without a PDF or a link: judged by the abstract.';
      return t + ' The PDFs are sent to ' + ai().name + '.';
    }
    function mode(on, label) {
      var is = full() === on;
      return h('button', { type: 'button', 'class': is ? 'is-on' : '', 'aria-pressed': is ? 'true' : 'false', disabled: !!run || (on && WEB),
        onclick: guard(function () { S.setMeta('ask_full', on ? '1' : ''); papers = null; draw(); }) }, label);
    }
    function draw() {
      D.clear(node);
      if (run) {
        var line = h('span.ask-line', run.text || 'Starting\u2026');
        run.line = line;
        node.appendChild(h('div.ask-run', { role: 'status' }, h('div.spinner.spinner-small', { 'aria-hidden': 'true' }), line,
          h('button.btn.btn-quiet.btn-small.ask-stop', { type: 'button', onclick: guard(stop) }, 'Stop')));
        return;
      }
      if (!T.configured()) {
        node.appendChild(h('p.ask-line', 'Asking for papers needs an AI service.'));
        node.appendChild(h('button.btn.btn-outline.btn-small', { type: 'button', onclick: guard(openTagSetup) }, 'Set up AI services'));
        return;
      }
      if (!papers) papers = o.scope();
      node.appendChild(h('div.segment.segment-inline.ask-mode', { role: 'group', 'aria-label': 'Search in' }, mode(false, 'Titles and abstracts'), mode(true, 'Full texts')));
      node.appendChild(h('p.ask-line', planText(plan()), WEB ? ' Full texts need the Android app: the web version keeps no PDFs.' : ''));
      node.appendChild(h('button.btn.btn-primary.btn-small.ask-go', { type: 'button', disabled: !question || !papers.length, onclick: guard(function () { go(question); }) }, question ? 'Ask ' + ai().name : 'Type what to look for'));
    }
    function stop() {
      if (!run) return;
      var r = run;
      run = null; r.over = true;
      if (r.job) r.job.cancel();
      draw();
    }
    function say(r, text) { r.text = text; if (r.line) r.line.textContent = text; }

    function go(text) {
      var q = askText(text);
      if (q === null) q = text;
      if (run || !q || !String(q).trim()) return;
      question = String(q).trim();
      if (!T.configured()) { openTagSetup(); return; }
      papers = o.scope();   // (as it is now)
      if (!papers.length) { draw(); return; }
      var p = plan();
      if (!full() || !p.find) { start(full()); return; }
      D.dialog({ title: 'Look for ' + plural(p.find, 'PDF') + ' online?', confirm: 'Fetch and search', cancel: 'Cancel',
        body: plural(p.find, 'paper') + ' of ' + p.all + ' ' + (p.find === 1 ? 'has' : 'have') + ' no PDF yet. Free copies are downloaded first and kept, ' +
          (o.adds ? 'and those papers are added to your Personal library' : 'with their papers, in your Personal library') + '. A paper without a free copy is judged by its abstract.',
        onConfirm: guard(function () { ensureFolder(guard(function () { start(true); })); }) });
    }
    function start(inFull) {
      var r = run = { over: false }, list = papers.slice(), asked = question, got = 0;
      draw();
      var wanted = inFull ? list.filter(function (x) { return !x.pdf && x.find; }) : [];
      fetchPdfs(o, wanted, function () { return !r.over; }, function (ready, found) {
        say(r, 'Fetching PDFs: ' + ready + ' of ' + wanted.length + (found ? ' (' + found + ' found)' : ''));
      }, function (found) { got = found; ask(); });
      function ask() {
        var records = list.map(function (x) { return askRecord(o, x, inFull); }).filter(Boolean);
        say(r, 'Reading ' + plural(records.length, 'paper') + '\u2026');
        r.job = T.findPapers(asked, records, { full: inFull, onProgress: function (n, all, wait) { if (!r.over) say(r, 'Read ' + n + ' of ' + plural(all, 'paper') + (wait ? '. ' + wait : '')); } }, guard(function (err, ans) {
          if (r.over) return;
          r.over = true; run = null;
          if (err) { draw(); D.dialog({ title: 'No answer', body: err.message, cancel: 'Close' }); return; }
          var more = [];
          if (inFull && wanted.length) more.push(got + ' of ' + plural(wanted.length, 'PDF') + ' found online');
          if (inFull && ans.byAbstract) more.push(plural(ans.byAbstract, 'paper') + ' judged by the abstract only');
          if (ans.pdfError) more.push('a PDF was not accepted, its text was used instead where it could be read (' + ans.pdfError.replace(/\.$/, '') + ')');
          if (ans.failed) more.push(plural(ans.failed, 'paper') + ' could not be read' + (ans.error ? ' (' + ans.error + ')' : ''));
          result = { list: ans.hits, note: ans.hits.length + ' of ' + plural(records.length, 'paper') + ' for \u201c' + asked + '\u201d, chosen by ' + ans.name, more: more.join('; ') };
          papers = null;
          draw();
          o.changed();
        }));
      }
    }
    return {
      node: node,
      /** The search box changed: true when it is a question to the AI (the ordinary search then rests). */
      input: function (text) {
        var q = askText(text);
        if (q === null) {
          if (!node.hidden) { stop(); node.hidden = true; papers = null; question = ''; if (result) { result = null; o.changed(); } }
          return false;
        }
        question = q;
        if (node.hidden) { node.hidden = false; papers = null; }
        if (!run) draw();
        return true;
      },
      go: go,
      /** The chips, the time or the library changed: counted again. */
      refresh: function () { if (node.hidden || run) return; papers = null; draw(); },
      hits: function () { return result; },
      clear: function () { stop(); node.hidden = true; papers = null; question = ''; result = null; }
    };
  }
  /** Enter in a library's search box asks at once, when it is a question. */
  function askOnEnter(bar, ask) {
    bar.input.addEventListener('keydown', guard(function (e) {
      if (e.key !== 'Enter' || askText(bar.input.value) === null) return;
      e.preventDefault();
      ask.input(bar.input.value); ask.go(bar.input.value);
    }));
  }
  /** Above the papers the AI chose: how many, of how many, and what could not be read. */
  function askNote(res) {
    return h('div.ask-note', h('p.case-status.search-note', res.note), res.more ? h('p.case-status.search-note', res.more) : null,
      res.list.length ? null : h('p.case-status.search-note', 'None fits. Try other words, or Full texts.'));
  }
  /** Why the AI chose a paper, at the foot of its box. */
  function askWhy(card, why) {
    var head = why && card.querySelector('.pcard-head');
    if (head) head.appendChild(h('span.ask-why', why));
    return card;
  }

  // =====================================================================
  // Asking the AI about chosen papers: the question mark in the bar shown while papers are chosen (both libraries)
  // =====================================================================

  // The questions asked about one choice of papers, kept while the app is open, so that a closed window loses nothing:
  // { key, o, papers, turns: [{ q, a, note }], draft, run, entry, draw }
  var asking = null;

  function mayAsk() { return !demo && !simple() && !visit; }

  /** o: load, keep, adds, as in askBox. papers: [{ key, id, pdf, find }], numbered in this order in the answers. */
  function openAskPapers(o, papers) {
    if (!papers.length) return;
    if (!T.configured()) { openTagSetup(); return; }
    var key = (o.adds ? 'p ' : 'm ') + papers.map(function (x) { return x.key; }).sort().join(' ');
    if (!asking || asking.key !== key) {
      if (asking) stopAsking(asking);
      asking = { key: key, o: o, papers: papers, turns: [], draft: '', run: null };
      papers.forEach(function (x, i) { x.n = i + 1; });
    }
    showAsking(asking);
  }
  function stopAsking(a) {
    var r = a.run;
    if (!r) return;
    a.run = null; r.over = true;
    if (r.job) r.job.cancel();
  }

  function showAsking(a) {
    var box = h('div.sheet-pad.askp'), marked = null;
    a.draw = draw;
    a.entry = D.sheet({ title: 'Ask about ' + plural(a.papers.length, 'paper'), onClose: function () { a.entry = null; a.draw = null; } }, box);
    draw();

    function wanted() { return WEB ? [] : a.papers.filter(function (x) { return !x.pdf && x.find && !x.tried; }); }
    function planText() {
      var name = T.reviser().name, have = a.papers.filter(function (x) { return x.pdf; }).length, find = wanted().length, none = a.papers.length - have - find;
      if (WEB) return 'The web version keeps no PDFs: the titles and abstracts are sent to ' + name + '. Full texts need the Android app.';
      var t = have === a.papers.length ? (have === 1 ? 'Its PDF is' : 'Their PDFs are') + ' sent to ' + name + '.' : (have === 1 ? '1 has its PDF' : have + ' have their PDF') + '.';
      if (find) t += ' ' + plural(find, 'PDF') + ' will be looked for online first' + (a.o.adds ? ' (a paper found is added to your Personal library with its PDF)' : ' and kept in your library') + '.';
      if (none) t += ' ' + none + ' without a PDF: read by the abstract.';
      if (have < a.papers.length) t += ' All are sent to ' + name + '.';
      return t;
    }
    /** An answer: its lines, and each paper number a button to that paper in the list. */
    function answerNodes(text) {
      var out = [], list = null;
      function inline(s) {
        var nodes = [], re = /\[(\d+(?:\s*[,;]\s*\d+)*)\]/g, m, at = 0;
        while ((m = re.exec(s))) {
          var ns = m[1].split(/\s*[,;]\s*/).map(Number);
          if (ns.some(function (n) { return n < 1 || n > a.papers.length; })) continue;
          nodes.push(s.slice(at, m.index));
          at = re.lastIndex;
          ns.forEach(function (n) { nodes.push(h('button.askp-cite', { type: 'button', 'aria-label': 'Paper ' + n, onclick: guard(function () { point(n); }) }, String(n))); });
        }
        nodes.push(s.slice(at));
        return nodes;
      }
      String(text).split(/\n+/).forEach(function (line) {
        line = line.replace(/\*\*|^\s*#+\s*/g, '');
        var m = /^\s*[-*\u2022]\s+(.*)$/.exec(line);
        if (m) { if (!list) { list = h('ul.summary-list'); out.push(list); } list.appendChild(h('li', inline(m[1]))); }
        else { list = null; if (line.trim()) out.push(h('p', inline(line))); }
      });
      return out;
    }
    function point(n) {
      var row = box.querySelector('.askp-paper[data-n="' + n + '"]');
      if (!row) return;
      if (marked) marked.classList.remove('is-on');
      marked = row; row.classList.add('is-on');
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    function paperRow(x) {
      var r = a.o.load(x) || {};
      return h('button.askp-paper', { type: 'button', 'data-n': String(x.n), 'aria-label': 'Paper ' + x.n + ': ' + (r.title || 'Untitled') + (x.pdf ? ', open its PDF' : ', open its page'), onclick: guard(function () {
        if (x.pdf && x.id !== null && x.id !== undefined && OWN.get(x.id)) { openOrRefind(x.id); return; }
        var url = M.bestUrl(r);
        if (url) bridge.openUrl(url); else D.toast('This paper has no PDF or link');
      }) }, h('span.askp-n', String(x.n)),
        h('span.askp-main', h('span.askp-title', r.title || 'Untitled'),
          h('span.askp-sub', [M.authorsLine(r.authors || [], 1), r.year, x.pdf ? 'PDF' : wanted().indexOf(x) >= 0 ? 'PDF to be looked for' : 'abstract only'].filter(Boolean).join(', '))));
    }
    /** The PDFs as they are now (one may have come, or gone from the phone, meanwhile). */
    function sync() {
      a.papers.forEach(function (x) {
        var r = x.id !== null && x.id !== undefined ? OWN.get(x.id) : null;
        if (r) { x.pdf = r.pdf || ''; x.size = r.pdfSize || 0; }
      });
    }
    function draw() {
      sync();
      D.clear(box);
      a.turns.forEach(function (t) {
        box.appendChild(h('p.askp-q.selectable', t.q));
        box.appendChild(h('div.askp-a.selectable', answerNodes(t.a)));
        box.appendChild(h('p.askp-note', t.note));
      });
      if (a.run) {
        var line = h('span.ask-line', a.run.text || 'Starting\u2026');
        a.run.line = line;
        box.appendChild(h('p.askp-q', a.run.q));
        box.appendChild(h('div.ask-run', { role: 'status' }, h('div.spinner.spinner-small', { 'aria-hidden': 'true' }), line,
          h('button.btn.btn-quiet.btn-small.askp-stop', { type: 'button', onclick: guard(function () { a.draft = a.run.q; stopAsking(a); draw(); }) }, 'Stop')));
      } else {
        var n = wanted().length, area = h('textarea.input.askp-input', { rows: '3', 'aria-label': 'Your question', placeholder: a.turns.length ? 'Ask something else about them' : 'Your question, such as: which method did each use?' });
        var go = h('button.btn.btn-primary.btn-block.askp-go', { type: 'button', onclick: guard(function () { ask(area.value); }) }, (n ? 'Fetch ' + plural(n, 'PDF') + ' and ask ' : 'Ask ') + T.reviser().name);
        area.value = a.draft;
        go.disabled = !a.draft.trim();
        area.addEventListener('input', function () { a.draft = area.value; go.disabled = !area.value.trim(); });
        box.appendChild(area);
        box.appendChild(h('p.ask-line.askp-plan', planText()));
        box.appendChild(go);
      }
      box.appendChild(h('div.askp-papers', { role: 'group', 'aria-label': 'The papers' }, a.papers.map(paperRow)));
    }

    function ask(text) {
      var q = String(text || '').trim();
      if (!q || a.run) return;
      sync();
      if (wanted().length) ensureFolder(guard(function () { start(q); })); else start(q);
    }
    function start(q) {
      if (a.run) return;
      var r = a.run = { over: false, q: q, text: '' }, list = wanted(), found = 0;
      a.draft = '';
      again();
      function say(t) { r.text = t; if (r.line) r.line.textContent = t; }
      fetchPdfs(a.o, list, function () { return !r.over; }, function (ready, got) {
        say('Fetching PDFs: ' + ready + ' of ' + list.length + (got ? ' (' + got + ' found)' : ''));
      }, function (got) {
        found = got;
        list.forEach(function (x) { if (!x.pdf) x.tried = true; });
        var records = a.papers.map(function (x) {
          var rec = askRecord(a.o, x, !WEB);
          if (!rec) return null;
          if (x.rec && x.rec.pdf === rec.pdf && x.rec.text) rec.text = x.rec.text;   // (its text was read for the question before)
          rec.n = x.n;
          return (x.rec = rec);
        }).filter(Boolean);
        say('Reading ' + plural(records.length, 'paper') + '\u2026');
        r.job = T.askPapers(q, records, { full: !WEB, before: a.turns, onProgress: function (n, all, wait) {
          if (r.over || (!n && !wait)) return;
          say(n >= all ? 'Writing the answer\u2026' : 'Read ' + n + ' of ' + plural(all, 'paper') + (wait ? '. ' + wait : ''));
        } }, guard(function (err, ans) {
          if (r.over) return;
          r.over = true; a.run = null;
          if (err) { a.draft = q; again(); D.dialog({ title: 'No answer', body: err.message, cancel: 'Close' }); return; }
          var note = ['Answered by ' + ans.name + ' from ' + plural(records.length - ans.failed, 'paper')];
          if (list.length) note.push(found + ' of ' + plural(list.length, 'PDF') + ' found online');
          if (ans.byAbstract && !WEB) note.push(plural(ans.byAbstract, 'paper') + ' read by the abstract only');
          if (ans.pdfError) note.push('a PDF was not accepted, its text was used instead where it could be read (' + ans.pdfError.replace(/\.$/, '') + ')');
          if (ans.failed) note.push(plural(ans.failed, 'paper') + ' could not be read' + (ans.error ? ' (' + ans.error + ')' : ''));
          a.turns.push({ q: q, a: ans.text, note: note.join('; ') + '. Check it against the papers.' });
          again();
          if (a.entry) { var qs = box.querySelectorAll('.askp-q'); qs[qs.length - 1].scrollIntoView({ block: 'start', behavior: 'smooth' }); }
          else if (asking === a) D.toast('The answer about your ' + plural(a.papers.length, 'paper') + ' is here', 'Open', guard(function () { if (!a.entry) showAsking(a); }));
        }));
        if (found) { refreshLibrary(false); if (roots.folders && roots.folders.render) roots.folders.render(); }
      });
    }
    /** Drawn again where it is shown now (it may have been closed and opened since). */
    function again() { if (a.draw) a.draw(); }
  }
  // =====================================================================
  // Several papers chosen in the Personal library: their keywords, Concepts and stars changed together
  // =====================================================================

  /**
   * A sheet for these papers. Each chip stands for all of them: on (every one has it), dashed with how many (some
   * have it), or off; tapped, all get it, or all lose it, or it stays as it was. New keywords and Concepts are typed in
   * the box on top. Nothing changes until Apply, which can be undone.
   */
  function openBulkEdit(ids, done) {
    var refs = ids.map(function (id) { return S.get(id); }).filter(Boolean), total = refs.length;
    if (!total) return;
    function same(a, b) { return U.fold(a) === U.fold(b); }
    function hasTag(r, t) { return (r.tags || []).some(function (x) { return same(x, t); }); }
    function inConcept(r, c) { return hasTag(r, c.name) || (c.words || []).some(function (w) { return hasTag(r, w); }); }
    function count(test) { return refs.filter(test).length; }
    // want: null as it is, true all get it, false all lose it; fresh: made here
    var concepts = simple() ? [] : S.concepts().map(function (c) { return { concept: true, name: c.name, have: count(function (r) { return inConcept(r, c); }), want: null }; });
    var words = simple() ? [] : S.tagCounts().filter(function (t) { return !concepts.some(function (c) { return same(c.name, t.tag); }); })
      .map(function (t) { return { name: t.tag, have: count(function (r) { return hasTag(r, t.tag); }), want: null }; });
    // those the papers have first, then the rest, most used first
    function haveFirst(a, b) { return b.have - a.have; }
    concepts.sort(haveFirst); words.sort(haveFirst);

    // ---- stars: the number they all have, or null while they differ
    var first = Number(refs[0].priority) || 0;
    var starsWere = refs.every(function (r) { return (Number(r.priority) || 0) === first; }) ? first : null, stars = starsWere;
    var starRow = h('div.bulk-stars', { role: 'group', 'aria-label': 'Stars' });
    function drawStars() {
      D.clear(starRow);
      [1, 2, 3].forEach(function (i) {
        var on = stars !== null && i <= stars;
        starRow.appendChild(h('button.edit-star', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false', 'aria-label': plural(i, 'star') + ' for all',
          onclick: function () { stars = i === stars ? i - 1 : i; drawStars(); paintSave(); } }, icon(on ? 'star-fill' : 'star', 24)));
      });
      starRow.appendChild(h('button.btn.btn-quiet.btn-small.bulk-nostar', { type: 'button', 'aria-pressed': stars === 0 ? 'true' : 'false', onclick: function () { stars = 0; drawStars(); paintSave(); } }, 'No stars'));
      if (stars === null) starRow.appendChild(h('span.bulk-mixed', 'Different now'));
    }

    // ---- the chips
    var box = h('input.input.bulk-find', { type: 'text', placeholder: 'Find or add a keyword or Concept', 'aria-label': 'Find or add a keyword or Concept', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done' });
    var adds = h('div.chip-wrap.bulk-adds'), conceptCloud = h('div.label-cloud.bulk-concepts'), wordCloud = h('div.label-cloud.bulk-words');
    function typed() { return U.capital(box.value.replace(/[,@]/g, ' ').replace(/\s+/g, ' ').trim()); }
    function next(it) {
      if (it.want === null) return it.have !== total;   // (some or none: all get it; all have it: all lose it)
      if (it.want === true && it.have && it.have < total) return false;
      return null;
    }
    function chip(it) {
      var on = it.want === true || (it.want === null && it.have === total), part = it.want === null && it.have > 0 && it.have < total;
      return h('button.label-chip', { type: 'button', 'data-name': it.name, 'class': (it.concept ? 'concept-chip ' : '') + (on ? 'is-on ' : '') + (part ? 'is-some ' : '') + (it.want !== null ? 'is-changed' : ''),
        'aria-pressed': on ? 'true' : part ? 'mixed' : 'false', style: '--c:' + labelColour(it.name),
        onclick: function () { it.want = next(it); draw(); } }, it.name, part ? h('span.bulk-n', it.have + '/' + total) : null);
    }
    function add(concept) {
      var v = typed();
      if (!v) return;
      if (!concept && S.mainOf) v = S.mainOf(v);   // an alias: its keyword
      // one you have already, whichever way it is spelled: that one
      var list = concept ? concepts : words, it = list.filter(function (x) { return sameName(x.name, v); })[0];
      if (!it && !concept) it = concepts.filter(function (x) { return sameName(x.name, v); })[0];
      if (!it) { it = { concept: concept, name: v, have: 0, want: null, fresh: true }; list.unshift(it); }
      // a Concept made of a keyword you have: that keyword is the Concept from now on
      if (concept) words = words.filter(function (x) { return !sameName(x.name, v); });
      it.want = it.have === total ? null : true;
      box.value = '';
      draw();
      box.focus();
    }
    var CAP = 80;   // chips drawn at once; the box finds the others
    function draw() {
      var v = typed(), q = U.fold(v);
      function shown(it) { return !q || U.fold(it.name).indexOf(q) >= 0 || (!it.concept && S.aliasesOf(it.name).some(function (a) { return U.fold(a).indexOf(q) >= 0; })); }
      D.clear(adds); D.clear(conceptCloud); D.clear(wordCloud);
      if (v) {
        var isC = concepts.some(function (x) { return sameName(x.name, v); }), isW = isC || words.some(function (x) { return sameName(x.name, v); });
        if (!isW) adds.appendChild(h('button.label-chip.label-add.bulk-add-word', { type: 'button', onclick: guard(function () { add(false); }) }, icon('plus', 14), 'Keyword ' + v));
        if (!isC) adds.appendChild(h('button.label-chip.label-add.bulk-add-concept', { type: 'button', onclick: guard(function () { add(true); }) }, icon('plus', 14), 'Concept ' + v));
      }
      adds.hidden = !adds.firstChild;
      concepts.filter(shown).forEach(function (it) { conceptCloud.appendChild(chip(it)); });
      var ws = words.filter(shown);
      // (what was changed always shows)
      ws.filter(function (it, i) { return i < CAP || it.want !== null; }).forEach(function (it) { wordCloud.appendChild(chip(it)); });
      if (ws.length > CAP) wordCloud.appendChild(h('p.kw-hint', 'Type to find the others.'));
      if (!conceptCloud.firstChild) conceptCloud.appendChild(h('p.kw-hint', q ? 'No Concept has these letters.' : 'No Concepts yet.'));
      if (!wordCloud.firstChild) wordCloud.appendChild(h('p.kw-hint', q ? 'No keyword has these letters.' : 'No keywords yet.'));
      paintSave();
    }
    box.addEventListener('input', draw);
    box.addEventListener('keydown', guard(function (e) { if (e.key === 'Enter') { e.preventDefault(); add(false); } }));

    function changedOnes() { return concepts.concat(words).filter(function (it) { return it.want !== null; }); }
    var save = h('button.btn.btn-primary.bulk-save', { type: 'button', onclick: guard(apply) });
    function paintSave() {
      save.textContent = 'Apply to ' + plural(total, 'paper');
      save.disabled = !changedOnes().length && stars === starsWere;
    }

    function apply() {
      var before = {}, wasConcepts = S.concepts(), n = 0;
      var out = changedOnes().filter(function (it) { return it.want === false; }), gone = {};
      out.forEach(function (it) {
        gone[U.fold(it.name)] = 1;
        if (it.concept) wasConcepts.forEach(function (c) { if (same(c.name, it.name)) (c.words || []).forEach(function (w) { gone[U.fold(w)] = 1; }); });
      });
      var plus = words.filter(function (it) { return it.want === true; }).map(function (it) { return it.name; });
      // a Concept is given by its name, which is one of its keywords from then on (as in a paper's form)
      var list = wasConcepts.map(function (c) { return { name: c.name, words: (c.words || []).slice() }; }), touched = false, joins = [];
      concepts.forEach(function (it) {
        if (it.want !== true) return;
        var name = it.name, c = list.filter(function (x) { return same(x.name, name); })[0];
        if (!c) { name = conceptName(name); if (!name) return; c = { name: name, words: [] }; list.push(c); touched = true; }
        if (!c.words.some(function (w) { return same(w, c.name); })) { c.words.push(c.name); touched = true; }
        joins.push(c);
      });
      if (touched) S.setConcepts(list);
      refs.forEach(function (old) {
        var r = S.get(old.id);
        if (!r) return;
        var tags = (r.tags || []).filter(function (t) { return !gone[U.fold(t)]; });
        function give(t) { if (!tags.some(function (x) { return same(x, t); })) tags.push(t); }
        plus.forEach(give);
        joins.forEach(function (c) { if (!c.words.some(function (w) { return tags.some(function (t) { return same(t, w); }); })) give(c.name); });
        var level = Number(r.priority) || 0, newTags = tags.join('\n') !== (r.tags || []).join('\n'), newStars = stars !== null && stars !== starsWere && stars !== level;
        if (!newTags && !newStars) return;
        before[r.id] = { tags: (r.tags || []).slice(), stars: level, newTags: newTags, newStars: newStars };
        n++;
        if (newTags) { patchRef(r.id, function (x) { x.tags = tags; }); track('edit', S.get(r.id)); }
        if (newStars) { S.setPriority(r.id, stars); track('star', r, { stars: stars }); }
      });
      entry.close();
      if (done) done();
      refreshPrivate();
      if (!n) { D.toast('Nothing to change'); return; }
      D.toast(plural(n, 'paper') + ' changed', 'Undo', guard(function () {
        Object.keys(before).forEach(function (id) {
          var b = before[id];
          if (!S.get(Number(id))) return;
          if (b.newTags) patchRef(Number(id), function (x) { x.tags = b.tags; });
          if (b.newStars) S.setPriority(Number(id), b.stars);
        });
        if (touched) S.setConcepts(wasConcepts);
        refreshPrivate();
      }));
    }

    drawStars();
    draw();
    var entry = D.sheet({ title: 'Change ' + plural(total, 'paper'), noFocus: true }, h('div.sheet-pad.bulk-edit',
      h('div.field', h('span.field-label', 'Stars'), starRow),
      simple() ? null : [box, adds,
        h('div.field', h('span.field-label', 'Concepts'), conceptCloud),
        h('div.field', h('span.field-label', 'Keywords'), wordCloud)],
      h('div.sheet-buttons.bulk-foot',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'), save)));
  }

  // =====================================================================
  // Dates and label colours
  // =====================================================================

  /**
   * How long ago a paper was published, from its date (YYYY, YYYY-MM or YYYY-MM-DD): "today", "7 days ago", then
   * whole months ("2 months ago"), then whole years past 12 months. A bare year stays the year.
   */
  function agoText(date) {
    var m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(String(date || ''));
    if (!m) return '';
    if (!m[2]) return m[1];
    var days = Math.floor((Date.now() - Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 15)) / 86400000);
    if (!m[3] && days < 31) return 'this month';
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 31) return days + ' days ago';
    var months = Math.round(days / 30.44);
    if (months < 12) return months <= 1 ? '1 month ago' : months + ' months ago';
    var years = Math.max(1, Math.round(days / 365.25));
    return years === 1 ? '1 year ago' : years + ' years ago';
  }




  // ---- label colours: each label keeps the colour it was first given, the next unused one in turn
  // told apart at a glance (no two near each other to the eye), all readable on black; a name keeps its place in the list,
  // so replace a colour by one of about the same hue
  var LABEL_COLOURS = ['#17b8a0', '#f5b52a', '#ff9cc4', '#9b7dff', '#3f97ff', '#45bd4c', '#ff8433', '#d9f066', '#dd55e6', '#b7c2d6', '#f4505a', '#86e6ff'];
  var labelMap = null, labelSave = null;

  // a chip's colour by how many papers have it: viridis, from dark purple (few) through blue and green to yellow (many),
  // the same in both themes. Its lightness only goes up, so the order reads without a legend, also for the colour blind
  var VIRIDIS = [[68, 1, 84], [72, 40, 120], [62, 73, 137], [49, 104, 142], [38, 130, 142], [31, 158, 137], [53, 183, 121], [110, 206, 88], [181, 222, 43], [253, 231, 37]];
  function heatAt(stops, f) {
    var x = Math.max(0, Math.min(1, f)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), t = x - i;
    return stops[i].map(function (v, j) { return Math.round(v + (stops[i + 1][j] - v) * t); });
  }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  /** How light a colour is to the eye (0 to 1). */
  function lightness(c) {
    var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  /** The chips in these boxes coloured by countOf(key), from the least used among them to the most (skip: keys left grey). */
  function heatChips(boxes, countOf, skip) {
    var chips = [];
    boxes.forEach(function (b) {
      Array.prototype.forEach.call(b.querySelectorAll('.label-chip[data-key]'), function (c) {
        var k = c.getAttribute('data-key');
        if (!skip || !skip(k)) chips.push([c, Math.log(1 + (countOf(k) || 0))]);   // (by the logarithm: one keyword on most papers does not leave all the others alike)
      });
    });
    var all = chips.map(function (x) { return x[1]; }), low = Math.min.apply(null, all), span = Math.max.apply(null, all) - low;
    chips.forEach(function (x) {
      var c = heatAt(VIRIDIS, span ? (x[1] - low) / span : 0.4);   // (all alike: one quiet blue)
      x[0].style.setProperty('--heat', rgb(c));
      x[0].style.setProperty('--heat-ink', lightness(c) > 0.19 ? '#14161d' : '#ffffff');   // (whichever reads better on it)
      x[0].style.setProperty('--heat-e', rgb(c.map(function (v) { return Math.round(v + (255 - v) * 0.24); })));
    });
  }

  /** Is this name one of your Concepts (written in yellow; keywords in white)? */
  function isConceptName(name) {
    var k = U.fold(name);
    return S.concepts().some(function (c) { return U.fold(c.name) === k; });
  }

  var labelUsed = null;
  function labelColour(tag) {
    var k = U.fold(tag);
    if (k === 'no concept') return '#94949f';   // (not a Concept: a plain grey, no Concept's colour)
    if (!labelMap) { try { labelMap = JSON.parse(S.getMeta('label_colours', '{}')) || {}; } catch (e) { labelMap = {}; } labelUsed = null; spreadConcepts(); spreadTogether(); }
    if (labelMap[k] === undefined) {
      // how often each colour is used: counted once, then kept up to date (not counted again for every new keyword)
      if (!labelUsed) { labelUsed = {}; Object.keys(labelMap).forEach(function (x) { labelUsed[labelMap[x]] = (labelUsed[labelMap[x]] || 0) + 1; }); }
      var used = labelUsed;
      // a Concept: first a colour no other Concept has (their chips and boxes are side by side)
      var taken = null;
      S.concepts().forEach(function (c) { if (U.fold(c.name) === k) taken = conceptColoursUsed(k); });
      var best = leastUsed(taken, used);
      labelMap[k] = best;
      used[best] = (used[best] || 0) + 1;
      saveLabels();
    }
    return LABEL_COLOURS[labelMap[k] % LABEL_COLOURS.length];
  }
  function saveLabels() {
    if (!labelSave) labelSave = root.setTimeout(function () { labelSave = null; S.setMeta('label_colours', JSON.stringify(labelMap)); }, 0);
  }
  /** The colour used least: by Concepts (taken) first, then by all labels (used). */
  function leastUsed(taken, used) {
    var best = 0;
    function n(i) { return (taken && taken[i] || 0) * 1e6 + (used[i] || 0); }
    for (var i = 1; i < LABEL_COLOURS.length; i++) if (n(i) < n(best)) best = i;
    return best;
  }
  /** How many Concepts have each colour (but the Concept k). */
  function conceptColoursUsed(k) {
    var out = {};
    S.concepts().forEach(function (c) { var f = U.fold(c.name), i = labelMap[f]; if (f !== k && i !== undefined) out[i] = (out[i] || 0) + 1; });
    return out;
  }
  /** Two Concepts of one colour while others are free: the later one gets a free one (once, when the colours are read). */
  function spreadConcepts() {
    var seen = {}, all = {}, changed = false;
    Object.keys(labelMap).forEach(function (x) { all[labelMap[x]] = (all[labelMap[x]] || 0) + 1; });
    S.concepts().forEach(function (c) {
      var f = U.fold(c.name), i = labelMap[f];
      if (i === undefined) return;
      if (seen[i]) {
        var taken = conceptColoursUsed(f), free = leastUsed(taken, all);
        if (!taken[free]) { all[i]--; all[free] = (all[free] || 0) + 1; labelMap[f] = i = free; changed = true; }
      }
      seen[i] = 1;
    });
    if (changed) saveLabels();
  }

  /**
   * Keywords on the same papers get different colours, as far as twelve go: the most used keep theirs, another takes the
   * colour its companions use least, only when that is better than what it has (so it settles). Concepts keep theirs.
   * Done when the colours are read; a keyword added since then waits for the next start.
   */
  function spreadTogether() {
    var by = {}, count = {}, fixed = {}, changed = false;
    S.concepts().forEach(function (c) { fixed[U.fold(c.name)] = 1; });
    S.all({}).forEach(function (r) {
      var ks = (r.tags || []).map(U.fold);
      ks.forEach(function (k) {
        count[k] = (count[k] || 0) + 1;
        if (ks.length > 1) { var o = by[k] = by[k] || {}; ks.forEach(function (x) { if (x !== k) o[x] = (o[x] || 0) + 1; }); }
      });
    });
    var order = Object.keys(by).sort(function (a, b) { return (fixed[b] || 0) - (fixed[a] || 0) || count[b] - count[a] || (a < b ? -1 : 1); }), done = {}, used = {};
    Object.keys(labelMap).forEach(function (x) { used[labelMap[x]] = (used[labelMap[x]] || 0) + 1; });
    order.forEach(function (k) {
      var near = {}, own = labelMap[k];
      // the companions already settled weigh; the others give way in their turn
      Object.keys(by[k]).forEach(function (x) { if (done[x] && labelMap[x] !== undefined) { var i = labelMap[x] % LABEL_COLOURS.length; near[i] = (near[i] || 0) + by[k][x]; } });
      done[k] = 1;
      if (fixed[k]) return;
      if (own !== undefined && !near[own % LABEL_COLOURS.length]) return;
      var best = leastUsed(near, used);
      if (own === undefined || (near[best] || 0) < near[own % LABEL_COLOURS.length]) {
        if (own !== undefined) used[own]--;
        used[best] = (used[best] || 0) + 1; labelMap[k] = best; changed = true;
      }
    });
    if (changed) saveLabels();
  }

  // a paper box with the keyboard's focus (reached with Tab): Enter or Space opens or closes it, as a tap does
  doc.addEventListener('keydown', function (e) {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('pcard')) return;
    e.preventDefault();
    (t.querySelector('.pcard-head') || t).click();
  });

  /** Buttons inside a paper box: their taps and holds are theirs, not the box's (no opening, no choosing). */
  function quiet(node) {
    node.addEventListener('click', function (e) { e.stopPropagation(); });
    node.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    return node;
  }

  function refreshPrivate() { refreshLibrary(false); if (roots.folders && roots.folders.render) roots.folders.render(); }

  // ---------------------------------------------------------------------------------------------------------------
  // The Personal libraries of people you follow who open them to you, chosen from the My library menu. Opened, one is
  // loaded from the server into a store of its own, in memory, read only; the Personal library's own
  // screens draw it, on a page over yours. While it is open S is that store; your library's backups and the phone's
  // events wait until you are back.
  // ---------------------------------------------------------------------------------------------------------------
  var visit = null;            // { id, name, store, view }
  var visitEvents = [];
  function firstName(name) { return String(name || '').trim().split(/\s+/)[0] || 'Their'; }

  /** sql.js: in the web version it is already there; on the phone its plain JavaScript build is loaded the first time. */
  var sqlReady = null;
  function withSql(cb) {
    function start() {
      if (!sqlReady) sqlReady = root.initSqlJs(WEB ? { locateFile: function (f) { return 'vendor/' + f; } } : {});
      sqlReady.then(function (SQL) { cb(null, SQL); }, function () { sqlReady = null; cb(new Error('The library could not be opened on this device')); });
    }
    if (root.initSqlJs) { start(); return; }
    var tag = doc.createElement('script');
    tag.src = 'vendor/sql-asm.js';
    tag.onload = guard(function () { start(); });
    tag.onerror = function () { cb(new Error('The library could not be opened on this device')); };
    doc.head.appendChild(tag);
  }
  /** The database calls a store makes, answered by a sql.js database in memory (as the phone's own bridge does). */
  function memoryBridge(db) {
    function run(sql, args) {
      db.run(sql, args || []);
      var k = String(sql).trim().slice(0, 7).toUpperCase();
      if (k.indexOf('INSERT') === 0 || k.indexOf('REPLACE') === 0) return { changes: 1, lastId: db.exec('SELECT last_insert_rowid()')[0].values[0][0] };
      if (k.indexOf('UPDATE') === 0 || k.indexOf('DELETE') === 0) return { changes: db.getRowsModified(), lastId: 0 };
      return { changes: 0, lastId: 0 };
    }
    function rows(sql, args) {
      var st = db.prepare(sql), out = [];
      st.bind(args || []);
      while (st.step()) out.push(st.getAsObject());
      st.free();
      return out;
    }
    function fail(e) { return JSON.stringify({ error: String(e && e.message || e) }); }
    return {
      dbQuery: function (sql, a) { try { return JSON.stringify({ rows: rows(sql, JSON.parse(a || '[]')) }); } catch (e) { return fail(e); } },
      dbExec: function (sql, a) { try { return JSON.stringify(run(sql, JSON.parse(a || '[]'))); } catch (e) { return fail(e); } },
      dbBatch: function (json) {
        var stmts = JSON.parse(json);
        db.run('BEGIN');
        try { var results = stmts.map(function (x) { return run(x.sql, x.args); }); db.run('COMMIT'); return JSON.stringify({ results: results }); }
        catch (e) { db.run('ROLLBACK'); return fail(e); }
      }
    };
  }
  /** Another member's store, read only: what would change it says so instead (the background's own tidying is let be). */
  function readOnly(store, name) {
    var ro = {};
    Object.keys(store).forEach(function (k) { ro[k] = store[k]; });
    function say() { D.toast(firstName(name) + '\u2019s library can only be read here'); }
    ['remove', 'setStar', 'setPriority', 'setPdf', 'addTag', 'retag', 'importRefs', 'setConcepts', 'insert', 'addFollow', 'removeFollow',
      'setFollowKeywords', 'setFollow', 'setReadsAll', 'setFollowOption', 'setJournalGroups', 'setAuthorGroups', 'restoreFull', 'restoreBackup']
      .forEach(function (k) { ro[k] = function () { say(); return k === 'importRefs' ? { ids: [] } : undefined; }; });
    ['update', 'setNotices', 'setFeedState', 'forgetMissingPdfs'].forEach(function (k) { ro[k] = function () { return k === 'update' ? false : undefined; }; });
    // the authors and journals you read, your keyword groups and Concepts: yours, so their papers are sorted as yours are
    ['follows', 'readsAll', 'followOptions', 'journalGroups', 'authorGroups', 'concepts', 'feedUnseen'].forEach(function (k) { ro[k] = OWN[k]; });
    return ro;
  }
  /** The paper in your own library that is this paper of theirs (same DOI, PMID or title and year), or null. */
  function mineOf(theirId) {
    var r = visit && visit.store.get(theirId);
    if (!r) return null;
    var have = OWN.checkDuplicates([r])[0];
    return have === undefined ? null : have;
  }
  /** Their paper, into your own library (unless already there): its record and your keywords for it. */
  function copyToMine(theirId) {
    var r = visit && visit.store.get(theirId);
    if (!r) return null;
    var id = mineOf(theirId);
    if (id === null) {
      var copy = {};
      Object.keys(r).forEach(function (k) { if (['id', 'notes', 'pdf', 'pdfName', 'pdfSize', 'added', 'modified', 'priority', 'starred', 'hasNote'].indexOf(k) < 0) copy[k] = r[k]; });
      id = OWN.importRefs([M.normalizeRef(copy)]).ids[0];
    }
    return id === undefined ? null : id;
  }
  /**
   * Their papers, sorted by your own keywords: a paper has each of your keywords that is one of its own or that its
   * title or abstract says (their keywords are left out); the Concepts and colours are yours too.
   */
  function underMyKeywords(json) {
    var lib = JSON.parse(json);
    var mine = OWN.tagCounts().map(function (t) { return t.tag; });
    var Lg = TESS.logic, said = mine.map(function (k) { return { k: k, f: U.fold(k), c: Lg.canon(k) }; }).filter(function (x) { return x.c.trim(); });
    (lib.refs || []).forEach(function (r) {
      delete r.priority; delete r.starred; delete r.notes;   // their old priorities and notes stay theirs (the server leaves them out too)
      var own = {};
      (r.tags || []).forEach(function (t) { own[U.fold(t)] = 1; });
      var text = Lg.canon((r.title || '') + ' . ' + (r.abstract || ''));
      r.tags = said.filter(function (x) { return own[x.f] || text.indexOf(x.c) >= 0; }).map(function (x) { return x.k; });
    });
    lib.meta = lib.meta || {};
    ['concepts', 'label_colours'].forEach(function (k) { var v = OWN.getMeta(k, ''); if (v) lib.meta[k] = v; else delete lib.meta[k]; });
    return JSON.stringify(lib);
  }

  /** Loads a shared library from the server: (err, read-only store, answer). */
  function loadShared(entry, cb) {
    TESS.cloud.fn('open_library', { member: entry.id }, guard(function (err, res) {
      if (err) { cb(err); return; }
      unpack(res, guard(function (text) {
        if (!text) { cb(new Error('The library could not be read')); return; }
        withSql(guard(function (err2, SQL) {
          if (err2) { cb(err2); return; }
          var store = TESS.makeStore();
          store.init(memoryBridge(new SQL.Database()));
          store.restoreFull(underMyKeywords(text), []);
          cb(null, readOnly(store, res.name || entry.name), res);
        }));
      }));
    }));
  }
  function openOtherLibrary(entry) {
    if (!entry) return;
    if (visit && visit.id === entry.id) { if (top() !== visit.view) showRoot('folders'); return; }
    D.toast('Opening ' + firstName(entry.name) + '\u2019s library\u2026');
    loadShared(entry, function (err, store, res) {
      if (err) { D.dialog({ title: 'Could not open it', body: err.message, cancel: 'Close' }); return; }
      if (res && res.name) entry.name = res.name;
      if (visit) endVisit(true);
      if (rootName !== 'folders') showRoot('folders');
      startVisit(entry, store);
    });
  }
  function startVisit(entry, store) {
    visit = { id: entry.id, name: entry.name, store: store, view: null };
    S = store;
    doc.body.classList.add('is-visiting');
    var v = buildFolders();   // the Personal library's own screens, drawn from their papers
    v.el.classList.add('is-visit');
    v.onClose = function () { endVisit(); };
    visit.view = v;
    push(v);
  }
  /** Back to your own library: S is yours again, and what waited is done. keepView: the page is left to the caller. */
  function endVisit(keepView) {
    if (!visit) return;
    var v = visit.view;
    S = OWN;
    visit = null;
    doc.body.classList.remove('is-visiting');
    if (!keepView && v && v.el.parentNode && top() === v) { v.onClose = null; pop(); }
    else if (keepView && v && top() === v) { v.onClose = null; pop(); }
    var waiting = visitEvents.splice(0);
    if (waiting.length) handleEvents(waiting);
    refreshPrivate();
    syncTabs();
  }

  // the libraries you added to the My library menu (meta library_picks: [{ id, name }]), chosen with its +
  function libraryPicks() {
    try { var l = JSON.parse(OWN.getMeta('library_picks', '[]')); return Array.isArray(l) ? l : []; } catch (e) { return []; }
  }
  function setLibraryPicks(l) { OWN.setMeta('library_picks', JSON.stringify(l)); }

  /**
   * My library (in the Personal library's three-stripe menu): a menu dropping down from that button: your own
   * first, then the libraries you added; + adds more (or takes them away), from the people you follow who open theirs.
   */
  function openLibraries(anchor) {
    if (!anchor) { var here = top() && top().el.querySelector('.ribbon-menu'); anchor = here || doc.body; }
    var entry;
    function row(label, sub, on, open) {
      return h('button.dropdown-item', { type: 'button', role: 'menuitemradio', 'aria-checked': on ? 'true' : 'false', onclick: guard(function () { entry.close(); if (!on) open(); }) },
        h('span.dropdown-check', on ? icon('check', 16) : null),
        h('span.action-text', h('span.action-label', label), sub ? h('span.action-hint', sub) : null));
    }
    var items = [row('My library', null, !visit, function () { endVisit(); })];
    var picks = libraryPicks();
    picks.forEach(function (x) {
      items.push(row(x.name + '\u2019s library', 'Read only, without their notes', !!(visit && visit.id === x.id), function () { openOtherLibrary(x); }));
    });
    // still showing one that was taken off the menu: listed, so you can see whose it is
    if (visit && !picks.some(function (x) { return x.id === visit.id; })) items.push(row(visit.name + '\u2019s library', 'Read only, without their notes', true, function () {}));
    items.push(h('button.dropdown-item.dropdown-add', { type: 'button', role: 'menuitem', onclick: guard(function () { entry.close(); pickLibraries(); }) },
      h('span.dropdown-check', icon('plus', 16)), h('span.action-text', h('span.action-label', 'View libraries of people you follow'))));
    // who sees yours: its switch on your profile (My network), under the reading logic's
    entry = D.dropdown(anchor, items);
  }

  /** The libraries in the My library menu: a tick for each person you follow whose library is open to you. */
  function pickLibraries() {
    var chosen = {}, names = {};
    libraryPicks().forEach(function (x) { chosen[x.id] = true; names[x.id] = x.name; });
    var list = h('div.library-picks', { role: 'group', 'aria-label': 'Libraries' }, h('p.sheet-note.flush', 'Looking for the libraries of people you follow\u2026'));
    var entry = D.sheet({ title: 'Add libraries' }, h('div.sheet-pad', list,
      h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(function () {
        var keep = [];
        libraryPicks().forEach(function (x) { if (chosen[x.id]) { keep.push({ id: x.id, name: names[x.id] || x.name }); delete chosen[x.id]; } });
        Object.keys(chosen).forEach(function (id) { if (chosen[id]) keep.push({ id: id, name: names[id] }); });
        setLibraryPicks(keep);
        if (visit && !keep.some(function (x) { return x.id === visit.id; })) endVisit();
        entry.close();
        D.toast(keep.length ? plural(keep.length, 'library') + ' in the My library menu' : 'Only your own library in the menu');
      }) }, 'Save')));
    if (!TESS.people || !TESS.people.openLibraries) return;
    TESS.people.openLibraries(guard(function (err, others) {
      D.clear(list);
      if (err) { list.appendChild(h('p.sheet-note.flush', 'The network could not be reached: ' + err.message)); return; }
      var seen = {};
      function tick(x, sub) {
        seen[x.id] = true; names[x.id] = x.name;
        var b = h('button.logic-tick.check-row', { type: 'button', role: 'checkbox', 'aria-checked': chosen[x.id] ? 'true' : 'false', onclick: function () {
          chosen[x.id] = !chosen[x.id]; b.setAttribute('aria-checked', chosen[x.id] ? 'true' : 'false'); b.classList.toggle('is-on', !!chosen[x.id]);
        } }, h('span.check', icon('check', 11)), h('span.check-text', h('span.check-label', x.name + '\u2019s library'), sub ? h('span.check-sub', sub) : null));
        if (chosen[x.id]) b.classList.add('is-on');
        list.appendChild(b);
      }
      others.forEach(function (x) { tick(x); });
      // added before, no longer open to you (or no longer followed): shown, to take away
      libraryPicks().forEach(function (x) { if (!seen[x.id]) tick(x, 'Not open to you at the moment'); });
      if (!list.firstChild) list.appendChild(h('p.sheet-note.flush', TESS.people.canShare && TESS.people.canShare()
        ? 'No one you follow opens their library to you yet. When they do, they are listed here.'
        : 'Join the Tesseract network (My network) to add the libraries of people you follow.'));
    }));
  }

  /**
   * The view switch on the split line, in both libraries: its icon shows the view (the boxes, compact by author and
   * date; or the papers one by one, newest first: a stopwatch with an arrow pointing down), not a colour.
   */
  /**
   * Beside the search, how the chips switched on combine, one setting for both libraries: OR (a paper with any of them, the
   * start) or AND (a paper with each: at least one switched-on keyword of every Concept on).
   */
  function chipsAnd() { return S.getMeta('chips_and', '') === '1'; }
  var logicButtons = [];
  function logicButton(changed) {
    var btn = D.iconButton('logic-or', '', guard(function () {
      S.setMeta('chips_and', chipsAnd() ? '' : '1'); logicButtons.forEach(function (b) { b.paint(); }); changed();
    }), 'chip-logic-btn');
    logicButtons.push(btn);   // (one setting: the other library's button shows it too)
    function paint() {
      var and = chipsAnd(), want = and ? 'logic-and' : 'logic-or';
      if (btn.getAttribute('data-icon') !== want) { btn.setAttribute('data-icon', want); D.clear(btn); btn.appendChild(icon(want)); }
      btn.setAttribute('aria-pressed', and ? 'true' : 'false');
      btn.setAttribute('aria-label', and ? 'Chips: papers with all of them (AND). Show papers with any' : 'Chips: papers with any of them (OR). Show papers with all');
    }
    paint();
    btn.paint = paint;
    return btn;
  }
  function viewIcon(btn, boxes) {
    // (in the Personal library, 'published' or 'added': the stopwatch with a small page, or a small plus)
    var want = boxes === 'added' ? 'chrono-added' : boxes === 'published' ? 'chrono-pub' : boxes ? 'groups' : 'chrono';
    if (btn.getAttribute('data-icon') === want) return;
    btn.setAttribute('data-icon', want);
    D.clear(btn);
    btn.appendChild(icon(want));
  }

  /** The note editor: a paper's own note, and the note sent along with a paper. opts: title, value, sub, max, save, onSave(text). */
  function noteSheet(opts) {
    var area = h('textarea.input.is-serif.note-area', { rows: '6', 'aria-label': opts.title || 'Your note', maxlength: opts.max ? String(opts.max) : null });
    area.value = opts.value || '';
    var count = h('span.note-count', { 'aria-live': 'polite' });
    function sync() { count.textContent = opts.max && area.value.length ? area.value.length + ' / ' + opts.max : ''; }
    area.addEventListener('input', sync);
    sync();
    var entry = D.sheet({ title: opts.title || 'Your note' }, h('div.sheet-pad',
      opts.sub ? h('p.note-head', icon('quill', 18), h('span', opts.sub)) : null,
      area, count,
      h('div.sheet-buttons',
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () { entry.close(); opts.onSave(U.clean(area.value)); }) }, opts.save || 'Save note'))));
    root.setTimeout(function () { area.focus(); }, 250);
    return entry;
  }



  /**
   * A paper's preview, shown inside its box when tapped: all authors, where it appeared, the abstract and keywords, and
   * buttons for the PDF and the full page. Taps inside it do not close the box.
   */
  function cardPreview(id) {
    var r = S.get(id);
    var box = h('div.pcard-preview');
    if (!r) return box;
    box.appendChild(h('div.pv-note-area'));   // your note, shown or written here (My note / Add note)
    if ((r.authors || []).length) box.appendChild(authorLine(r.authors, true, null, r));
    var src = M.sourceLine(r);
    var line = [src, r.year, r.doi ? 'doi:' + r.doi : ''].filter(function (x) { return x; }).join(', ');
    if (line) box.appendChild(h('p.pv-source.selectable', line));
    if (r.abstract) box.appendChild(abstractNode(r.abstract));
    else box.appendChild(h('p.pv-none', 'No abstract saved for this paper.'));
    function take(pub) { mergePublished(id, pub); }
    // the full record: an abstract it lacks is saved with it; ORCIDs, notices and the other version are shown
    root.setTimeout(function () {
      fillRecord(box, { doi: r.doi, pmid: r.pmid, type: r.type, journal: r.journal, authors: r.authors, abstract: r.abstract, notices: r.notices, affil: r.affil }, function (rec) {
        if (!r.abstract && rec.abstract) patchRef(id, function (fresh) { if (!fresh.abstract) fresh.abstract = rec.abstract; });
      }, take);
      offerPublished(r, function () { var c = box.closest('.pcard'); return !!c && c.classList.contains('is-open') && c.isConnected; }, take);
    }, 0);
    // taps inside the preview (reading, selecting text, the buttons) leave the box open
    box.addEventListener('click', function (e) { e.stopPropagation(); });
    // holding to select text is not holding the paper (marked, not stopped: a swipe still starts here)
    box.addEventListener('pointerdown', function (e) { e.inPreview = true; });
    return box;
  }

  /** The \u22ef menu in a paper's preview: a note, the AI summary, editing the record, deleting it. */
  /** Opens or closes a paper box's preview, smoothly, keeping the box in view while it opens. It stays open while scrolling, until another paper is opened. */
  /**
   * Opening a paper keeps it where it is on the screen: the box only grows downward. Another open box is closed at once
   * (no animation), and the scroll is corrected by however far that moved this one.
   */
  // where the finger last left the screen (a tap that closes a paper: its title comes there)
  var lastUp = null;
  // (also while it moves: a swipe may end before the finger is lifted)
  ['pointerup', 'pointermove'].forEach(function (ev) { root.document.addEventListener(ev, function (e) { lastUp = { y: e.clientY, at: Date.now() }; }, { capture: true, passive: true }); });
  /** A paper just closed (a tap or a swipe): its title where the finger left the screen. */
  function titleToFinger(card, scroller) {
    scroller = scroller || (card.closest ? card.closest('.view-body') : null);
    if (!scroller || !lastUp || Date.now() - lastUp.at > 1000) return false;
    var title = card.querySelector('.pcard-title') || card;
    var r = title.getBoundingClientRect();
    scroller.scrollTop += (r.top + r.height / 2) - lastUp.y;
    return true;
  }
  function keepInPlace(card, scroller, change) {
    var before = card.getBoundingClientRect().top;
    var closing = card.classList.contains('is-open');
    change();
    // closed by a tap: the paper's title right where the finger left the screen
    if (closing && !card.classList.contains('is-open') && titleToFinger(card, scroller)) return;
    var after = card.getBoundingClientRect().top;
    if (scroller && after !== before) scroller.scrollTop += after - before;
  }
  function snapClose(others, except) {
    for (var i = 0; i < others.length; i++) {
      var o = others[i];
      if (o === except) continue;
      o.classList.add('is-snap');
      o.classList.remove('is-open');
      o.setAttribute('aria-expanded', 'false');
      void o.offsetHeight;
      o.classList.remove('is-snap');
    }
  }

  function togglePreview(card, id) {
    var wrap = card.querySelector('.pcard-fold');
    if (!wrap) return;
    var open = !card.classList.contains('is-open');
    var scroller = card.closest ? card.closest('.view-body') : null;
    keepInPlace(card, scroller, function () {
      // one open paper at a time: opening another closes the one before (wherever it has been scrolled to)
      if (open) { var list = card.parentNode; while (list && list.parentNode && !/view-body/.test(list.className || '')) list = list.parentNode; snapClose(list ? list.querySelectorAll('.pcard.is-open') : [], card); }
      if (open && !wrap.firstChild.firstChild) { wrap.firstChild.appendChild(cardPreview(id)); foldButton(card, wrap, scroller, function () { togglePreview(card, id); }); }
      if (open) track('open', S.get(id));
      card.classList.toggle('is-open', open);
      card.setAttribute('aria-expanded', open ? 'true' : 'false');
      // a saved note shows by itself, under the title's box
      var area = card.querySelector('.pv-note-area');
      if (open && area && !area.firstChild) { var nr = S.get(id); if (nr && nr.notes) noteInline(card, id, 'show'); }
      placeCorner(card);
    });
  }

  /**
   * Side by side, while searching: the Concept trees and the keywords on one grid, rows a chip high and columns of
   * one width. A tree takes as many columns as its widest line needs, and a row per chip (and an empty one under it);
   * the trees go one after another to the right, then below, filling the gaps.
   */
  var GRID_COL = 150, GRID_GAP = 10;
  function gridChips(cloud) {
    if (!cloud || !cloud.isConnected) return;
    var on = cloud.classList.contains('is-grid') && !!(cloud.closest && cloud.closest('.chipcol'));
    var items = Array.prototype.filter.call(cloud.children, function (c) { return c.classList.contains('chip-tree-box') || c.classList.contains('label-chip'); });
    items.forEach(function (c) { c.style.gridColumn = ''; c.style.gridRow = ''; });
    cloud.classList.toggle('grid-on', false);
    if (!on || !items.length) { cloud.style.removeProperty('--gcols'); return; }
    var w = cloud.clientWidth;
    if (!w) return;
    var cols = Math.max(1, Math.floor((w + GRID_GAP) / (GRID_COL + GRID_GAP)));
    var colW = (w - (cols - 1) * GRID_GAP) / cols;
    // each one's own width, measured before the grid holds it
    var need = items.map(function (c) { c.style.width = 'max-content'; var n = c.offsetWidth; c.style.width = ''; return n; });
    cloud.style.setProperty('--gcols', String(cols));
    cloud.classList.add('grid-on');
    items.forEach(function (c, k) {
      c.style.gridColumn = 'span ' + Math.min(cols, Math.max(1, Math.ceil((need[k] + GRID_GAP) / (colW + GRID_GAP))));
      if (c.classList.contains('chip-tree-box')) c.style.gridRow = 'span ' + (c.querySelectorAll('.chip-tree-line').length + 2);
    });
  }
  var gridTimer = null;
  root.addEventListener('resize', function () {
    root.clearTimeout(gridTimer);
    gridTimer = root.setTimeout(function () { Array.prototype.forEach.call(doc.querySelectorAll('.label-cloud.is-grid'), gridChips); }, 150);
  });

  /**
   * A paper's tools, the same in both libraries, left to right: the pen, the PDF (with a saved note, in the Personal
   * library) and the publisher's link. On the citation's last line, at its right, when they fit there (the citation is
   * never cut or narrowed for them); else at the end of the keywords' (or sources') row. An open paper of the Personal
   * library keeps them below, with Find PDF.
   */
  /**
   * The keywords switched on above (a keyword's chip, or a Concept's: its keywords) show first on each paper, in chips;
   * the paper's other keywords follow as coloured words. picks() gives the folded names switched on ({} for none).
   * Papers added later (scrolling, a redraw) are marked as they come.
   */
  function picksFirst(scope, picks) {
    function mark(card) {
      var tags = card.querySelector('.pcard-tags');
      if (!tags) return;
      var p = picks(), ls = Array.prototype.filter.call(tags.children, function (n) { return n.classList.contains('ltag') && !n.classList.contains('pcard-pdf'); });
      var on = ls.filter(function (l) { return p[U.fold(l.textContent)]; });
      ls.forEach(function (l) { l.classList.toggle('is-picked', on.indexOf(l) >= 0); });
      var first = ls[0];
      on.slice().reverse().forEach(function (l) { if (l !== tags.firstChild) tags.insertBefore(l, tags.firstChild); });
      if (!on.length && first && first !== tags.firstChild) return;
    }
    function all() { Array.prototype.forEach.call(scope.querySelectorAll('.pcard'), mark); }
    if (root.MutationObserver) new root.MutationObserver(function (list) {
      list.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) {
        if (n.nodeType !== 1) return;
        if (n.classList.contains('pcard')) mark(n); else Array.prototype.forEach.call(n.querySelectorAll ? n.querySelectorAll('.pcard') : [], mark);
      }); });
    }).observe(scope, { childList: true, subtree: true });
    return all;
  }
  function conceptWords(name) {
    var c = S.concepts().filter(function (x) { return x && U.fold(x.name) === name; })[0];
    return c ? c.words : [];
  }

  function placeCorner(card) {
    var corner = card.querySelector('.pcard-corner'), meta = card.querySelector('.pcard-meta'), tags = card.querySelector('.pcard-tags');
    var acts = card.querySelector('.pcard-acts');
    if (!meta || !tags || !card.isConnected) return;
    var head = card.querySelector('.pcard-head');
    // open or closed, the tools stay behind the three dots (the owner's call: an open abstract no longer shows them in a
    // column of their own; that code is kept, switched off)
    var SIDE_COLUMN = false;
    var side = !!(SIDE_COLUMN && acts && head && card.classList.contains('is-open') && card.querySelector(':scope > .pcard-dots, :scope > .pcard-toolwin'));
    if (card.classList.contains('tools-open') && side) closeCornerTools();
    card.classList.toggle('tools-side', side);
    if (acts) acts.classList.toggle('acts-side', side);
    if (side && acts.parentNode !== head) head.appendChild(acts);
    else if (!side && acts && acts.parentNode !== tags) tags.appendChild(acts);
    // the column has Share as the dots' window has it: last, under the pen (the column runs bottom up, so first here)
    var colShare = acts ? acts.querySelector(':scope > .tool-share') : null;
    if (side && !colShare) { var sh = shareLead(card); if (sh) acts.insertBefore(sh, acts.firstChild); }
    else if (!side && colShare) acts.removeChild(colShare);
    if (corner && acts && corner.parentNode !== acts) acts.insertBefore(corner, acts.querySelector('.pcard-pre, .pcard-link'));
    meta.classList.remove('has-corner', 'has-tools', 'has-acts-up');
    tags.classList.remove('acts-up');
    // the citation as one piece (authors, year, journal, marks)
    var cite = meta.querySelector(':scope > .pcard-cite');
    if (!cite) { cite = root.document.createElement('span'); cite.className = 'pcard-cite'; }
    Array.prototype.slice.call(meta.childNodes).forEach(function (n) { if (n !== cite) cite.appendChild(n); });
    if (cite.parentNode !== meta) meta.appendChild(cite);
    if (acts) cornerDots(card);
    // the dots share the last row: the keywords' row (its keywords that would reach them go to a new line), or, with no
    // keywords shown, the citation's last line (it keeps room for them)
    if (acts) card.classList.toggle('dots-on-cite', !Array.prototype.some.call(tags.children, function (n) { return n !== acts && n.offsetWidth > 0; }));
    // closed: the tools are in the dots' window; open: in the keywords' row (the Public library: on the citation's last
    // line when they fit)
    // open or closed, the tools are in the dots' window (no row of them in the paper)
    return;
    var lines = cite.getClientRects(), w = acts.getBoundingClientRect().width;
    if (!lines.length || !w) return;
    var room = meta.getBoundingClientRect().right - lines[lines.length - 1].right;
    if (w + 14 <= room) { meta.appendChild(acts); meta.classList.add('has-acts-up'); tags.classList.add('acts-up'); }
  }

  // ---- a closed paper's tools: three dots in its bottom right corner; tapped, a small window there with the PDF, the pen
  // and the link. The next tap anywhere but on one of them folds it away (and does nothing else).
  var toolsOpen = null, swallowUntil = null;
  function cornerDots(card) {
    if (card.querySelector(':scope > .pcard-dots')) return;
    var dots = h('button.pcard-dots', { type: 'button', 'aria-label': 'PDF, preprint, edit and link', 'aria-expanded': 'false' }, icon('more', 18));
    dots.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    dots.addEventListener('click', guard(function (e) { e.stopPropagation(); e.preventDefault(); openCornerTools(card, shareLead(card)); }));
    var win = h('div.pcard-toolwin', { role: 'group', 'aria-label': 'Paper tools' });
    // a tool used: its window folds away (after the tool has heard the tap); not while a preprint is looked for: the
    // button shows it
    win.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.pcard-pre:not(.is-have)')) return; root.setTimeout(closeCornerTools, 0); }, true);   // (the tools stop the tap's way up)
    win.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    card.appendChild(dots);
    card.appendChild(win);
    card.classList.add('has-dots');
    // an open paper (its abstract under the header): the dots stay at the header's foot, where they were closed
    function keepUp() {
      var head = card.querySelector('.pcard-head'), b = 0;
      if (head && card.classList.contains('is-open')) {
        var c = card.getBoundingClientRect(), hb = head.getBoundingClientRect();
        b = Math.max(0, Math.round(c.bottom - hb.bottom));
      }
      var v = b + 'px';
      if (card.style.getPropertyValue('--dots-b') !== v) card.style.setProperty('--dots-b', v);
    }
    keepUp();
    if (root.ResizeObserver) { try { new root.ResizeObserver(keepUp).observe(card); } catch (e) { /* fine: placed when drawn */ } }
    if (root.MutationObserver) { try { new root.MutationObserver(keepUp).observe(card, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* fine */ } }
  }
  /** lead: a button shown at the window's left while it is open (the Share of a paper swiped right) */
  function openCornerTools(card, lead, auto) {
    closeCornerTools();
    var acts = card.querySelector('.pcard-acts'), win = card.querySelector(':scope > .pcard-toolwin');
    if (!acts || !win) return false;
    toolsOpen = { card: card, acts: acts, parent: acts.parentNode, next: acts.nextSibling, lead: lead || null, auto: !!auto };
    if (lead) win.appendChild(lead);
    win.appendChild(acts);
    card.classList.add('tools-open');
    card.querySelector(':scope > .pcard-dots').setAttribute('aria-expanded', 'true');
    return true;
  }
  function closeCornerTools() {
    var t = toolsOpen;
    if (!t) return;
    toolsOpen = null;
    if (t.acts.parentNode && t.parent) t.parent.insertBefore(t.acts, t.next && t.next.parentNode === t.parent ? t.next : null);
    if (t.lead && t.lead.parentNode) t.lead.parentNode.removeChild(t.lead);
    t.card.classList.remove('tools-open');
    var d = t.card.querySelector(':scope > .pcard-dots');
    if (d) d.setAttribute('aria-expanded', 'false');
  }
  root.document.addEventListener('pointerdown', function (e) {
    swallowUntil = null;
    if (!toolsOpen || (e.target.closest && e.target.closest('.pcard-toolwin'))) return;
    var auto = toolsOpen.auto;   // opened by a swipe, not asked for: the tap that folds it also does what it would
    closeCornerTools();
    if (auto) return;
    swallowUntil = { t: Date.now() + 700, x: e.clientX, y: e.clientY };   // that tap only folds the window
  }, true);
  root.document.addEventListener('click', function (e) {
    var w = swallowUntil;
    swallowUntil = null;
    if (!w || Date.now() > w.t || Math.abs(e.clientX - w.x) > 12 || Math.abs(e.clientY - w.y) > 12) return;
    e.stopPropagation(); e.preventDefault();
  }, true);

  /** The note inside an open paper, under its header: shown as faint yellow text, or written in a box right there. */
  function noteInline(from, id, mode) {
    var card = from.closest ? from.closest('.pcard') : null;
    if (!card) return;
    if (!card.classList.contains('is-open')) togglePreview(card, id);
    var area = card.querySelector('.pv-note-area');
    if (!area) return;
    var r = S.get(id);
    if (!r) return;
    if (mode === 'show' && area.classList.contains('is-showing')) { D.clear(area); area.className = 'pv-note-area'; return; }   // a second tap hides it
    D.clear(area);
    area.className = 'pv-note-area';
    function saveNote(text) {
      patchRef(id, function (fresh) { fresh.notes = text; });
      refreshLibrary(false);
      if (roots.folders && roots.folders.render) roots.folders.render();
      // the list was drawn again: open the paper once more, with the note showing
      var again = roots.folders && roots.folders.el ? roots.folders.el.querySelector('.pcard[data-ref="' + id + '"]') : null;
      if (again) { if (text) noteInline(again, id, 'show'); else togglePreview(again, id); }
    }
    if (mode === 'edit') {
      area.classList.add('is-editing');
      var box = h('textarea.input.is-serif.pv-note-input', { rows: '4', 'aria-label': 'Your note', placeholder: 'Your note on this paper' });
      box.value = r.notes || '';
      area.appendChild(box);
      // under the box: delete and save, as icons
      area.appendChild(h('div.pv-note-icons',
        D.iconButton('trash', r.notes ? 'Delete note' : 'Discard note', guard(function () {
          if (!r.notes) { D.clear(area); area.className = 'pv-note-area'; return; }
          D.dialog({ title: 'Delete this note?', body: 'The note is removed; the paper stays.', confirm: 'Delete', danger: true, onConfirm: guard(function () { saveNote(''); D.toast('Note deleted'); }) });
        }), 'pv-note-delete'),
        D.iconButton('check', 'Save note', guard(function () { saveNote(U.clean(box.value)); D.toast(box.value.trim() ? 'Note saved' : 'Note removed'); }), 'pv-note-save')));
      root.setTimeout(function () { box.focus(); }, 60);
      return;
    }
    if (!r.notes) return;
    area.classList.add('is-showing');
    var text = h('div.pv-note-text.selectable', { title: 'Hold to edit' }, String(r.notes).split(/\n/).map(function (l) { return h('p', l || '\u00a0'); }));
    // holding the note turns it into a box to edit, in place
    var holdTimer = null, at = null;
    function stop() { if (holdTimer) { root.clearTimeout(holdTimer); holdTimer = null; } }
    text.addEventListener('pointerdown', function (e) {
      at = [e.clientX, e.clientY]; stop();
      holdTimer = root.setTimeout(guard(function () {
        holdTimer = null;
        if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (err) { /* no vibration */ } }
        noteInline(card, id, 'edit');
      }), HOLD_MS);
    });
    text.addEventListener('pointermove', function (e) { if (at && (Math.abs(e.clientX - at[0]) > 8 || Math.abs(e.clientY - at[1]) > 8)) stop(); });
    text.addEventListener('pointerup', stop);
    text.addEventListener('pointercancel', stop);
    text.addEventListener('pointerleave', stop);
    text.addEventListener('contextmenu', function (e) { e.preventDefault(); if (holdTimer) { stop(); noteInline(card, id, 'edit'); } else if (!e.pointerType || e.pointerType === 'mouse') noteInline(card, id, 'edit'); });
    text.addEventListener('dblclick', guard(function (e) { e.preventDefault(); stop(); noteInline(card, id, 'edit'); }));
    area.appendChild(text);
  }

  /** The PDF button in a paper box's corner: Open PDF, Find PDF, or Attach PDF when there is nothing to look it up by. */
  function pdfTag(r) {
    if (WEB) return r.doi || r.pmid || r.pmcid || r.url ? quiet(h('button.ltag.pcard-pdf.when-open', { type: 'button', onclick: guard(function () { getPdf(r.id, []); }) }, icon('import', 12), 'PDF')) : null;   // (no PDF here: the download icon)
    if (pdfJobs[r.id]) {
      // a progress bar: it fills as the PDF comes in (and runs to and fro while the copy is being looked for)
      var job = pdfJobs[r.id], pc = job.pct;
      return quiet(h('button.ltag.pcard-pdf.is-busy', { type: 'button', 'class': pc >= 0 ? 'has-pct' : '', style: '--p:' + (pc >= 0 ? pc : 0) + '%',
        'aria-label': job.text + (pc >= 0 ? ' ' + pc + '%' : ''), onclick: function (e) { e.stopPropagation(); } },
        h('span.pdf-bar', { 'aria-hidden': 'true' }), h('span.pdf-bar-text', pc >= 0 ? 'PDF ' + pc + '%' : job.text)));
    }
    if (r.pdf) return quiet(h('button.ltag.pcard-pdf.is-have', { type: 'button', onclick: guard(function () { openOrRefind(r.id); }) }, icon('file', 12), 'PDF'));
    if (r.doi || r.pmid || r.pmcid || r.url) return quiet(h('button.ltag.pcard-pdf.when-open', { type: 'button', onclick: guard(function () { getPdf(r.id, []); }) }, icon('import', 12), h('span.pdf-pre', 'Find '), 'PDF'));
    return quiet(h('button.ltag.pcard-pdf.when-open', { type: 'button', onclick: guard(function () { bridge.pickPdf(String(r.id)); }) }, icon('file', 12), h('span.pdf-pre', 'Attach '), 'PDF'));
  }

  /** The paper on its publisher's site, one tap away (an icon; none when there is no address for it). */
  function publisherLink(r) {
    var url = M.publisherUrl(r);
    if (!url) return null;
    return h('button.pcard-link', { type: 'button', 'aria-label': 'The paper at its publisher', title: 'Publisher', onclick: guard(function (e) {
      if (e) { e.stopPropagation(); e.preventDefault(); }   // the paper itself does not open
      track('link', r);
      bridge.openUrl(url);
    }) }, icon('link', 14));
  }
  /** A paper not in your Personal library: its free PDF, found and opened to read (the paper stays where it is). */
  function readPdfButton(ref) {
    if (!(ref.doi || ref.pmid || ref.pmcid || ref.url || (ref._pdf && ref._pdf.length))) return null;
    var btn = h('button.ltag.pcard-pdf.pcard-read', { type: 'button', 'aria-label': 'Read the PDF', onclick: guard(function (e) {
      if (e) { e.stopPropagation(); e.preventDefault(); }
      readPdf(ref, btn);
    }) }, icon('file', 12), h('span.pdf-read-text', 'PDF'));
    return btn;
  }

  /** A paper as a grey box: title (two lines at most), first author, year and journal as in a citation, its labels. */
  function paperCard(r, open) {
    var card = paperCardNode(r, open);
    if (retractedRef(r)) markRetracted(card, true);
    return card;
  }
  function paperCardNode(r, open) {
    var first = r.authors && r.authors.length ? String(r.authors[0]).split(',')[0] : '';
    var who = first ? first + (r.authors.length > 1 ? ' et al.' : '') : '';
    // as in a citation: Keller et al. (2025) Brain
    var meta = [who, r.year ? '(' + r.year + ')' : ''].filter(function (x) { return x; }).join(' ');
    return h('div.pcard', { role: 'listitem', tabindex: '0', 'aria-label': (r.title || 'Untitled') + (meta ? ', ' + meta : '') },
      h('div.pcard-head',
        h('span.pcard-title', r.title || 'Untitled'),
        meta || r.journal ? h('span.pcard-meta', meta, r.journal ? h('i', (meta ? ' ' : '') + r.journal) : null) : null,
        h('span.pcard-tags',
          (r.tags || []).map(function (t) { return h('span.ltag', { 'class': isConceptName(t) ? 'is-cname' : '', style: '--c:' + labelColour(t) }, t); }),
        // the PDF (placeCorner puts it between the pen and the link). A saved note shows by itself when the paper opens.
        h('span.pcard-corner', { 'class': r.pdf || pdfJobs[r.id] ? '' : 'is-quiet' },
          pdfTag(r)),
        // the tools, left to right: the pen, the PDF, the publisher's page (see placeCorner)
        h('span.pcard-acts',
          h('span.pick-tools',
            quiet(h('button.pcard-edit', { type: 'button', 'aria-label': 'Edit this paper', title: 'Edit', onclick: guard(function () { endPick(); openEdit(r.id); }) }, icon('edit', 16)))),
          publisherLink(r)))),
      h('div.pcard-fold', h('div.pcard-fold-inner')));
  }

  // =====================================================================
  // A preprint's published version: looked for when it is added, opened or edited; found, you are asked
  // =====================================================================

  var publishedAsks = {};    // being looked for: { paper: { live, take } }, the latest place it was opened from
  var publishedFound = {};   // found this visit, by paper: the published version's record

  function publishedKey(r) { var R = TESS.records; return R.keyOf(r) || R.versionKey(r); }

  /**
   * Looks for the published version of this preprint and, when there is one, asks whether to get it and merge the
   * preprint into it. live(): the paper is still where it was opened (else it is asked the next time). take(pub): yes.
   * None found: looked for again after a day. "Keep the preprint" is remembered: not asked again (the paper itself keeps
   * a button for it).
   */
  function offerPublished(r, live, take) {
    var R = TESS.records;
    if (demo || !r || !r.title || (visit && S === visit.store) || !R || !R.findPublished || !R.isPreprint(r)) return;
    var k = publishedKey(r), was = k && keptChecks('published_asks')[k];
    if (!k || (was && (was.no || Date.now() - (was.none || 0) < 86400000))) return;
    function ask(a, pub) { if (a.live() && !D.hasOverlay()) askPublished(r, pub, a.take); }
    if (publishedFound[k]) { ask({ live: live, take: take }, publishedFound[k]); return; }
    var busy = !!publishedAsks[k];
    publishedAsks[k] = { live: live, take: take };
    if (busy) return;
    function none(sure) { delete publishedAsks[k]; if (sure) keepCheck('published_asks', k, { none: Date.now() }, 500); }
    R.findPublished(r, guard(function (doi, asked) {
      if (!doi) { none(asked); return; }
      L.lookupDoi(doi, guard(function (err, found) {
        if (err) { none(false); return; }
        var pub = M.normalizeRef(found);
        if (!pub.title || R.isPreprint(pub)) { none(true); return; }
        if (!pub.doi) pub.doi = doi;
        var a = publishedAsks[k];
        delete publishedAsks[k];
        publishedFound[k] = pub;
        R.notePublished(r, pub);
        ask(a, pub);
      }));
    }));
  }

  function askPublished(r, pub, take) {
    var k = publishedKey(r), mine = S.checkDuplicates([r])[0], had = mine === null || mine === undefined ? null : S.get(mine);
    var kept = simple() ? 'Your notes and stars are kept.' : 'Your keywords, notes and stars are kept.';
    D.dialog({ title: 'Published version found', confirm: WEB ? 'Merge' : 'Download and merge', cancel: 'Keep the preprint',
      body: h('div.published-ask', h('p.confirm-title', pub.title),
        h('p', [M.sourceLine(pub), pub.year].filter(Boolean).join(', ')),
        h('p', (WEB ? 'Merge this preprint into the peer reviewed version?' : 'Download the peer reviewed version and merge this preprint into it?') + ' ' +
          (had ? kept + (S.publishedCopy(mine, pub) ? ' You have the published paper too: they become one, with what both have.' : '') : 'It is added to your Personal library.') + (had && had.pdf && !WEB && !S.publishedCopy(mine, pub) ? ' Its PDF replaces the preprint\u2019s; if none is free, the preprint\u2019s stays.' : ''))),
      onCancel: guard(function () { keepCheck('published_asks', k, { no: pub.doi }, 500); }),
      onConfirm: guard(function () { keepCheck('published_asks', k, { no: pub.doi }, 500); take(pub); }) });
  }

  /** Asked for by a button on the paper: this published version, now. */
  function getPublished(r, doi, take) {
    var have = publishedFound[publishedKey(r)];
    if (have && U.fold(have.doi) === U.fold(doi)) { askPublished(r, have, take); return; }
    var b = D.busy('Fetching the published version\u2026');
    L.lookupDoi(doi, guard(function (err, found) {
      b.close();
      if (err) { D.dialog({ title: 'Not found', body: err.message, cancel: 'Close' }); return; }
      var pub = M.normalizeRef(found);
      if (!pub.doi) pub.doi = doi;
      askPublished(r, pub, take);
    }));
  }

  /** The preprint with this id becomes its published version (or joins it, when that is in your library too); then its PDF. */
  function mergePublished(id, pub, then) {
    var old = S.get(id), res = S.intoPublished(id, pub);
    if (!res) { D.toast('These two could not be merged'); return; }
    var kept = res.id;
    if (res.left) bridge.deleteFile(res.left);
    carryShared(old, S.get(kept));
    refreshLibrary(false);
    if (roots.folders && roots.folders.render) roots.folders.render();
    if (then) then(kept);
    D.toast('Merged into the published version');
    N.checkOne(kept, noticeChanged);
    if (!WEB && !res.hasPdf) getPdf(kept, [], true);
  }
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

  // =====================================================================
  // Organise: proposals to merge, rename and fill shelves, each accepted or skipped by the person
  // =====================================================================

  // a chip held in Search logic, Keywords: true from the hold until the next press anywhere (see holdOrTap)
  var pressHeld = false;
  doc.addEventListener('pointerdown', function () { pressHeld = false; }, true);

  /** Two names the same, whatever the case, spacing or British and American spelling (Ageing, aging). */
  function sameName(a, b) { return TESS.logic.canonWords(a).join(' ') === TESS.logic.canonWords(b).join(' '); }
  /**
   * A Concept's name is also a keyword: an existing keyword of that name (in any spelling) gives its own spelling;
   * else the name is added as a new keyword first. Returns the name to use, or '' when another Concept has it
   * (except, skip). Concepts may share keywords: only their names must differ.
   */
  function conceptName(raw, skip) {
    var n = U.capital(String(raw || '').replace(/\s+/g, ' ').replace(/[,@]/g, ' ').trim());
    if (!n) return '';
    if (S.concepts().some(function (x) { return !(skip && sameName(x.name, skip)) && sameName(x.name, n); })) { D.toast('There is a Concept with that name'); return ''; }
    var kw = S.tagCounts().filter(function (t) { return sameName(t.tag, n); })[0];
    if (kw) return kw.tag;
    S.addTag(n);
    return n;
  }

  /**
   * A keyword typed into a Concept that is not one of yours yet becomes one (no paper has it so far), so it shows
   * among your keywords too. An alias stays an alias: the Concept takes its keyword.
   */
  function keepNewKeywords(words) {
    (words || []).forEach(function (w) { if (U.fold(S.mainOf(w)) === U.fold(w)) S.addTag(w); });
  }

  /**
   * A + chip that becomes a box in place when tapped (the same everywhere: New keyword, New Concept, a keyword for a
   * Concept): a small green tick saves (as Enter), a red cross leaves it (as Esc). onSave(text) returns true when it
   * was kept (the chip comes back either way, unless the caller draws the place afresh).
   */
  function inlineAdd(label, placeholder, onSave, cls) {
    var chip = h('button.label-chip.label-add' + (cls ? '.' + cls : ''), { type: 'button' }, icon('plus', 14), label);
    chip.addEventListener('click', guard(function () {
      var box = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
        placeholder: placeholder, 'aria-label': placeholder });
      box.style.width = Math.max(12, placeholder.length + 2) + 'ch';
      var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Save', title: 'Save' }, icon('check', 18));
      var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Cancel', title: 'Cancel' }, icon('close', 18));
      var line = h('span.org-kw-new' + (cls ? '.' + cls + '-box' : ''), box, ok, no);
      // the buttons do not take the focus from the box (so a tap on them is not a blur first)
      [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
      var done = false;
      function back() { if (line.parentNode) line.parentNode.replaceChild(chip, line); }
      function finish(keep) {
        if (done) return;
        var v = box.value.replace(/\s+/g, ' ').trim();
        if (keep && !v) { box.focus(); return; }
        done = true;
        // the box goes, the chips may be drawn again and the keyboard leaves: the screen stays where it is meanwhile
        holdPlace(line, function () {
          // onSave returning false: not kept (a name taken, say): the box stays, to change it
          if (keep && onSave(v) === false) { done = false; box.focus(); return; }
          back();
        });
      }
      ok.addEventListener('click', guard(function () { finish(true); }));
      no.addEventListener('click', guard(function () { finish(false); }));
      box.addEventListener('input', function () { box.style.width = Math.max(12, placeholder.length + 2, box.value.length + 2) + 'ch'; });
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false); });
      chip.parentNode.replaceChild(line, chip);
      box.focus();
      keepAboveKeyboard(box);
    }));
    return chip;
  }

  /** A Concept to make or change: its name, then its keywords as chips (tap to take one in or out), and more typed in. */
  function editConcept(c, done, firstWord) {
    var words = c ? c.words.slice() : firstWord ? [firstWord] : [];
    var name = h('input.input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'e.g. aging pathology', 'aria-label': 'Concept name' });
    name.value = c ? c.name : '';
    var chips = h('div.label-cloud.org-cloud.concept-pick');
    function has(w) { return words.some(function (x) { return U.fold(x) === U.fold(w); }); }
    function draw() {
      D.clear(chips);
      var pool = words.slice();
      S.tagCounts().forEach(function (t) { if (!pool.some(function (x) { return U.fold(x) === U.fold(t.tag); })) pool.push(t.tag); });
      pool.forEach(function (w) {
        var on = has(w);
        chips.appendChild(h('button.label-chip', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false', style: '--c:' + labelColour(w),
          onclick: function () { if (has(w)) words = words.filter(function (x) { return U.fold(x) !== U.fold(w); }); else words.push(w); draw(); } }, w));
      });
      // a keyword not among yours yet: typed in place, as in the Keywords subtab (ticked in at once)
      chips.appendChild(inlineAdd('New keyword', 'New keyword', function (v) {
        v = v.replace(/,/g, ' ').trim();
        var twin = pool.filter(function (x) { return sameName(x, v); })[0];
        if (twin) { if (!has(twin)) words.push(twin); } else words.unshift(v);
        draw();
      }));
    }
    draw();
    var entry = D.sheet({ title: c ? 'Concept' : 'New Concept', noFocus: !!c }, h('div.sheet-pad',
      h('label.field', h('span.field-label', 'Name'), name),
      h('p.help-note.sheet-note.flush', 'Its keywords: tap to take one in or out. A paper with any one of them matches the Concept.'),
      chips,
      h('div.sheet-buttons',
        c ? h('button.btn.btn-quiet.read-stop', { type: 'button', onclick: guard(function () {
          entry.close();
          S.setConcepts(S.concepts().filter(function (x) { return U.fold(x.name) !== U.fold(c.name); }));
          D.toast('Concept deleted. Logic that used @' + c.name + ' no longer matches it.');
          if (done) done();
        }) }, 'Delete') : null,
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { entry.close(); } }, 'Cancel'),
        h('button.btn.btn-primary', { type: 'button', onclick: guard(function () {
          if (!name.value.trim()) { name.focus(); return; }
          if (!words.length) { D.toast('Choose at least one keyword'); return; }
          var n = conceptName(name.value, c ? c.name : null);
          if (!n) return;
          var list = S.concepts().filter(function (x) { return !c || U.fold(x.name) !== U.fold(c.name); });
          list.push({ name: n, words: words });
          keepNewKeywords(words);
          S.setConcepts(list);
          // logic using the old name follows the new one
          if (c && U.fold(c.name) !== U.fold(n)) renameConceptInLogic(c.name, n);
          entry.close();
          D.toast(c ? 'Concept saved' : 'Concept ' + n + ' made: use @' + n + ' in your reading logic');
          if (done) done();
        }) }, 'Save'))));
    // a new Concept starts on its name; an existing one opens as it is (no box takes the focus)
    if (!c) root.setTimeout(function () { name.focus(); }, 80);
  }

  /** Whether a part of a keyword group ("@Name") is the Concept named name, in any case or spelling. */
  function isConceptPart(p, name) { p = String(p).trim(); return p.charAt(0) === '@' && sameName(p.slice(1), name); }
  /**
   * The reading logic follows a Concept renamed (or merged into another): every @from, in any spelling, becomes @to; a
   * group that then holds the same Concept twice keeps it once. Only what changed is saved (saving starts the
   * journals or authors afresh).
   */
  function renameConceptInLogic(from, to) {
    function fixGroup(g) { return TESS.logic.mapTerms(g, function (t) { return isConceptPart(t, from) ? '@' + to : t; }); }
    function uses(groups) { return groups.some(function (g) { return TESS.logic.termsOf(g).some(function (p) { return isConceptPart(p, from); }); }); }
    var jg = S.journalGroups().groups, ag = S.authorGroups().groups;
    if (uses(jg)) S.setJournalGroups(jg.map(fixGroup));
    if (uses(ag)) S.setAuthorGroups(ag.map(fixGroup));
    S.follows().forEach(function (f) { if (uses(f.keywords)) S.setFollowKeywords(f.id, f.keywords.map(fixGroup)); });
  }
  /** How many keyword groups in the reading logic use the Concept named name. */
  function conceptUses(name) {
    var n = 0;
    function count(groups) { groups.forEach(function (g) { if (TESS.logic.termsOf(g).some(function (p) { return isConceptPart(p, name); })) n++; }); }
    count(S.journalGroups().groups); count(S.authorGroups().groups);
    S.follows().forEach(function (f) { count(f.keywords); });
    return n;
  }

  /** Keywords and Concepts: in host (the Search logic subtab), else as a screen of its own. */
  // ---- the keywords file (Export / Import in the Keywords subtab)
  var pendingVocab = null;
  function vocabNow(withPapers) {
    var kws = S.tagCounts().map(function (t) { return t.tag; });
    return G.vocabText(kws, S.aliasList(), S.concepts(), withPapers ? S.all({}) : null);
  }
  function exportVocab() {
    var day = new Date().toISOString().slice(0, 10), n = S.all({}).length;
    function save(withPapers) { bridge.saveText('tesseract-keywords-' + day + '.txt', 'text/plain', vocabNow(withPapers)); }
    D.actionSheet('Export keywords', [
      { icon: 'file', label: 'With the papers', hint: plural(n, 'paper') + ': DOI, title, abstract and keywords, for an AI to give each paper its keywords', action: guard(function () { save(true); }) },
      { icon: 'hash', label: 'Keywords only', hint: 'Keywords, aliases and Concepts', action: guard(function () { save(false); }) }
    ]);
  }
  /** A keywords file shared or picked: to the Keywords subtab, where its changes wait to be ticked. */
  function importVocab(text) {
    var parsed = G.parseVocab(text);
    if (!parsed.keywords.length && !parsed.concepts.length) { D.toast('No keywords could be read from that file'); return; }
    if (!S.all({}).length) { D.toast('Add some papers first.'); return; }
    // (keywords and Concepts are in the Advanced version: said, with the way there)
    if (simple()) { D.toast('A keywords file needs the Advanced version', 'Switch', guard(function () { setMode('advanced', true); importVocab(text); })); return; }
    pendingVocab = parsed;
    showRoot('library');   // its first subtab, Keywords, draws the changes
    // already on that tab: drawn again here
    if (pendingVocab && roots.library) { if (roots.library.showSub) roots.library.showSub('concepts'); else if (roots.library.refresh) roots.library.refresh(); }
  }
  /** What a keywords file changes, as proposals (the same chips as the AI's). */
  function vocabChanges(v) {
    var out = [], have = S.tagCounts(), byName = {};
    function key(n) { return U.fold(G.vocabText ? String(n).replace(/[,(){}\n]/g, ' ').replace(/\s+/g, ' ').trim() : n); }
    have.forEach(function (t) { byName[key(t.tag)] = t.tag; });
    function existing(n) { return byName[key(n)] || null; }
    var fileK = {};
    v.keywords.forEach(function (k) {
      fileK[key(k.name)] = 1;
      var real = existing(k.name) || S.mainOf(k.name);
      var isNew = !existing(k.name) && U.fold(S.mainOf(k.name)) === U.fold(k.name);
      if (isNew) out.push({ kind: 'new', tag: k.name, why: 'From the keywords file', papers: 0 });
      var name = isNew ? k.name : real;
      var now = S.aliasesOf(name);
      var addA = k.aliases.filter(function (a) { return !now.some(function (x) { return key(x) === key(a); }) && key(a) !== key(name); });
      var dropA = now.filter(function (x) { return !k.aliases.some(function (a) { return key(a) === key(x); }); });
      addA.forEach(function (a) { fileK[key(a)] = 1; });
      k.aliases.forEach(function (a) { fileK[key(a)] = 1; });
      // an alias that is a keyword of yours: a merge into this one (as the AI would suggest it; the merge keeps it as an alias)
      var mergeA = addA.filter(function (a) { return existing(a) && key(existing(a)) !== key(name); }).map(existing);
      addA = addA.filter(function (a) { return !(existing(a) && key(existing(a)) !== key(name)); });
      if (mergeA.length) {
        var n = 0;
        have.forEach(function (t) { if ([name].concat(mergeA).some(function (m) { return key(m) === key(t.tag); })) n += t.count; });
        out.push({ kind: 'merge', from: mergeA.concat(isNew ? [] : [name]), into: name, papers: n, why: 'From the keywords file' });
      }
      if (addA.length || dropA.length) out.push({ kind: 'alias', tag: name, add: addA, drop: dropA, why: 'From the keywords file', papers: 0 });
    });
    // the papers: the keywords each should carry (! lines), by main name (the file's aliases, then yours)
    var fileMain = {};
    v.keywords.forEach(function (k) { fileMain[key(k.name)] = k.name; k.aliases.forEach(function (a) { fileMain[key(a)] = k.name; }); });
    function mainName(w) { var m = fileMain[key(w)] || S.mainOf(w); return existing(m) || m; }
    var cs = S.concepts(), byId = {}, refsAll = S.all({});
    refsAll.forEach(function (r) {
      if (r.doi) byId[U.fold(U.cleanDoi(r.doi) || r.doi)] = r;
      if (r.pmid) byId['pmid:' + r.pmid] = r;
      byId['id:' + r.id] = r;
    });
    var give = {}, takeOff = {}, order = [];
    (v.papers || []).forEach(function (pp) {
      if (!pp.words) return;
      var id = String(pp.id).trim(), r = byId[U.fold(U.cleanDoi(id) || id)] || byId[id.toLowerCase()];
      if (!r) return;
      var want = [];
      pp.words.forEach(function (w) {
        if (w.charAt(0) === '@') {
          // a Concept: the paper has one of its keywords already, or gets the Concept's name as a keyword (which joins it)
          var cn = w.slice(1), fc = v.concepts.filter(function (c) { return key(c.name) === key(cn); })[0] || cs.filter(function (c) { return key(c.name) === key(cn); })[0];
          var words = fc ? fc.words.map(mainName) : [];
          if (want.concat(r.tags || []).some(function (t) { return words.some(function (x) { return key(x) === key(t); }); })) return;
          var name = fc ? fc.name : cn;
          if (fc && !fc.words.some(function (x) { return key(x) === key(name); })) fc.words = fc.words.concat([name]);
          if (!fc) v.concepts.push({ name: name, words: [name] });
          w = name;
        } else w = mainName(w);
        if (!want.some(function (x) { return key(x) === key(w); })) want.push(w);
      });
      want.forEach(function (w) {
        if ((r.tags || []).some(function (t) { return key(t) === key(w); })) return;
        if (!give[key(w)]) { give[key(w)] = { name: w, refs: [] }; order.push(key(w)); }
        give[key(w)].refs.push(r);
      });
      (r.tags || []).forEach(function (t) {
        if (want.some(function (x) { return key(x) === key(t); })) return;
        if (!takeOff[key(t)]) takeOff[key(t)] = { name: t, refs: [] };
        takeOff[key(t)].refs.push(r);
      });
    });
    var paperOut = [];
    order.forEach(function (k) {
      var g = give[k];
      if (!existing(g.name) && !fileK[k]) { out.push({ kind: 'new', tag: g.name, why: 'For papers in the keywords file', papers: 0 }); fileK[k] = 1; }
      paperOut.push({ kind: 'shelve', shelf: g.name, ids: g.refs.map(function (r) { return r.id; }), titles: g.refs.map(function (r) { return r.title || 'Untitled'; }), papers: g.refs.length, why: 'From the keywords file' });
    });
    Object.keys(takeOff).forEach(function (k) {
      var g = takeOff[k];
      paperOut.push({ kind: 'untag', tag: g.name, ids: g.refs.map(function (r) { return r.id; }), titles: g.refs.map(function (r) { return r.title || 'Untitled'; }), papers: g.refs.length, why: 'Not among the paper\u2019s keywords in the file', off: true });
    });
    // Concepts: new ones and changed ones; their keywords by main name (one not on a + line is made a keyword)
    var fileC = {};
    v.concepts.forEach(function (c) {
      fileC[key(c.name)] = 1;
      var words = [];
      c.words.forEach(function (w) {
        var m = existing(w) || S.mainOf(w);
        if (!existing(w) && U.fold(m) === U.fold(w) && !fileK[key(w)]) { out.push({ kind: 'new', tag: w, why: 'In a Concept of the keywords file', papers: 0 }); fileK[key(w)] = 1; }
        if (!words.some(function (x) { return key(x) === key(m); })) words.push(m);
      });
      var was = cs.filter(function (x) { return key(x.name) === key(c.name); })[0];
      var addW = words.filter(function (w) { return !was || !was.words.some(function (x) { return key(x) === key(w); }); });
      var dropW = was ? was.words.filter(function (x) { return !words.some(function (w) { return key(w) === key(x); }); }) : [];
      if (!was || addW.length || dropW.length) out.push({ kind: 'concept', was: was ? was.name : '', name: was ? was.name : c.name, words: words, add: addW, drop: dropW, why: 'From the keywords file', papers: 0 });
    });
    out = out.concat(paperOut);
    // what the file leaves out: offered as removals, off until ticked
    have.forEach(function (t) { if (!fileK[key(t.tag)]) out.push({ kind: 'delete', tag: t.tag, papers: t.count, why: 'Not in the keywords file', off: true }); });
    cs.forEach(function (c) { if (!fileC[key(c.name)]) out.push({ kind: 'concept-delete', name: c.name, papers: 0, why: 'Not in the keywords file', off: true }); });
    return out;
  }
  /** A keyword renamed keeps its colour. */
  function keepColour(from, to) {
    labelColour(from);
    var a = U.fold(from), b = U.fold(to);
    if (labelMap[a] !== undefined && labelMap[b] === undefined) { labelMap[b] = labelMap[a]; S.setMeta('label_colours', JSON.stringify(labelMap)); }
  }
  // the Tree: what is folded (kept while the app runs, and in the library), and what Back does there (set when it opens)
  var treeFolded = null, treeBack = null;
  /** Every word typed is part of one of the names (no matter capitals or accents). */
  function findHit(words, names) {
    return words.every(function (w) { return names.some(function (n) { return n.indexOf(w) >= 0; }); });
  }
  /** What keywords are found by: their names and their aliases (no matter capitals or accents). */
  function withAliases(names) {
    var out = [];
    names.forEach(function (n) { out.push(U.fold(n)); S.aliasesOf(n).forEach(function (a) { out.push(U.fold(a)); }); });
    return out;
  }
  /**
   * A Concept's keywords as a list in place: its keywords first (ticked), then your others once three letters are
   * typed; plain rows, close together; at the bottom a box for a keyword not in the list yet (the green tick adds it,
   * ticked). The same list under a Concept's chip (Keywords) and under its + keyword (Tree).
   * c: the Concept being changed (Save), or null for a new one named n (Make it).
   * hooks: hold(fn) keeps the screen in place while fn changes the page; close() takes the list away (Cancel);
   *   saved(name) once the Concept is kept (takes the list away and draws the place again); del(), when given, is
   *   what a Delete button does.
   * Returns { el, input }.
   */
  function conceptDropNode(n, c, hooks) {
    var picked = c ? c.words.slice() : [];
    function has(w) { return picked.some(function (x) { return U.fold(x) === U.fold(w); }); }
    var rows = h('div.concept-drop-list', { role: 'group', 'aria-label': 'Keywords for ' + n });
    var save = h('button.btn.btn-primary.btn-small', { type: 'button' });
    function label() { save.textContent = (c ? 'Save' : 'Make it') + (picked.length ? ' (' + picked.length + ')' : ''); }
    var counts = {};
    S.tagCounts().forEach(function (t) { counts[U.fold(t.tag)] = t.count; });
    function row(w, on) {
      var box = h('input', { type: 'checkbox' });
      box.checked = on;
      var r = h('label.concept-drop-row', box, h('span.concept-drop-word', w), counts[U.fold(w)] ? h('span.concept-drop-n', String(counts[U.fold(w)])) : null);
      r.findNames = withAliases([w]);
      r.mine = on;   // in the Concept, or ticked here: it stays in the list, also unticked again
      box.addEventListener('change', function () {
        if (box.checked) { r.mine = true; if (!has(w)) picked.push(w); } else picked = picked.filter(function (x) { return U.fold(x) !== U.fold(w); });
        label();
      });
      return r;
    }
    // its keywords, ticked; the rest of yours wait (not shown) until three letters are typed in the box below
    picked.forEach(function (w) { rows.appendChild(row(w, true)); });
    S.tagCounts().forEach(function (t) { if (!has(t.tag)) { var r = row(t.tag, false); r.hidden = true; rows.appendChild(r); } });
    // the box under the list finds among your other keywords as you type, and adds one that is not yours yet
    var input = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
      placeholder: 'Find or add a keyword', 'aria-label': 'Find or add a keyword for ' + n });
    var hint = h('p.concept-drop-hint');
    var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Add this keyword', title: 'Add' }, icon('check', 18));
    var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Clear', title: 'Clear' }, icon('close', 18));
    [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
    function addTyped() {
      var v = U.capital(input.value.replace(/,/g, ' ').replace(/\s+/g, ' ').trim());
      if (!v) { input.focus(); return; }
      var known = Array.prototype.map.call(rows.querySelectorAll('.concept-drop-word'), function (x) { return x.textContent; });
      // a keyword of yours by that name, or the keyword this is an alias of
      var twin = known.filter(function (x) { return sameName(x, v); })[0] || known.filter(function (x) { return U.fold(x) === U.fold(S.mainOf(v)); })[0];
      // ticked, and placed just after the last ticked keyword (not at the bottom of the list)
      var r, moved = true;
      if (twin) {   // in the list already (ticked already: it stays where it is)
        moved = !has(twin);
        if (moved) picked.push(twin);
        r = Array.prototype.filter.call(rows.querySelectorAll('.concept-drop-row'), function (x) { return x.querySelector('.concept-drop-word').textContent === twin; })[0];
        if (r) { r.querySelector('input').checked = true; r.mine = true; }
      } else { picked.push(v); r = row(v, true); }   // not a keyword of yours yet: it becomes one when the Concept is saved
      if (r && moved) {
        var ticked = Array.prototype.filter.call(rows.querySelectorAll('.concept-drop-row'), function (x) { return x !== r && x.querySelector('input').checked; });
        var last = ticked[ticked.length - 1];
        rows.insertBefore(r, last ? last.nextSibling : rows.firstChild);
      }
      input.value = ''; filterRows(); label(); input.focus();
    }
    // typing: the Concept's own keywords stay; your others come only once three letters are typed, then with each
    // key those that have the letters (in the name or in an alias), and the list moves to the first of them
    function filterRows() {
      var words = U.fold(input.value).split(' ').filter(function (w) { return w; });
      var enough = words.join(' ').length >= 3, first = null, found = 0;
      Array.prototype.forEach.call(rows.querySelectorAll('.concept-drop-row'), function (x) {
        var mine = x.mine || x.querySelector('input').checked;
        var hit = enough && findHit(words, x.findNames);
        x.hidden = !(mine || hit);
        if (hit) found++;
        if (hit && !mine && !first) first = x;
      });
      if (first) rows.scrollTop = Math.max(0, first.offsetTop - rows.offsetTop);
      hint.textContent = !enough || found ? '' : 'No other keyword has that. The green tick adds it.';
      hint.hidden = !hint.textContent;
    }
    input.addEventListener('input', filterRows);
    ok.addEventListener('click', guard(addTyped));
    no.addEventListener('click', function () { input.value = ''; filterRows(); input.blur(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(addTyped)(); } else if (e.key === 'Escape') { input.value = ''; filterRows(); input.blur(); } });
    input.addEventListener('focus', function () { keepAboveKeyboard(input); });
    save.addEventListener('click', guard(function () {
      if (!picked.length) { D.toast('Tick at least one keyword'); return; }
      var list = S.concepts();
      // (the keywords new to it first: where they were added, nothing jumps)
      var fresh = c ? picked.filter(function (w) { return !c.words.some(function (y) { return U.fold(y) === U.fold(w); }); }) : [];
      if (c) list = list.map(function (x) { return U.fold(x.name) === U.fold(c.name) ? { name: x.name, words: fresh.concat(picked.filter(function (w) { return fresh.indexOf(w) < 0; })) } : x; });
      else {
        var name = conceptName(n);   // the name is a keyword too (added when new)
        if (!name) return;
        list.push({ name: name, words: picked.slice() });
        n = name;
      }
      hooks.hold(function () {
        keepNewKeywords(picked);   // a keyword typed here that is not yours yet: among your keywords from now on
        S.setConcepts(list);
        hooks.saved(n);
      });
      D.toast(c ? 'Concept ' + n + ' saved' : 'Concept ' + n + ' made: use it in your reading logic');
    }));
    label();
    var el = h('div.org-concept-drop', h('p.concept-panel-head', 'Keywords for ', h('b', n)), rows, hint,
      h('span.org-kw-new.concept-drop-add', input, ok, no),
      h('div.org-drop-buttons',
        hooks.del ? h('button.btn.btn-quiet.btn-small.org-drop-delete', { type: 'button', onclick: guard(hooks.del) }, 'Delete') : null,
        h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(hooks.close) }, 'Cancel'), save));
    filterRows();
    return { el: el, input: input };
  }

  /**
   * Tree (an experiment): + Concept first, then the Concepts, under each its keywords (with how many papers have
   * each), under each keyword its aliases (the leaves); the keywords in no Concept at the end. Solid lines join them;
   * over each level its name, written upwards. A find box above keeps what has the letters typed (in a name or an
   * alias). Not in edit mode, a tap on a branch folds what hangs under it; what is folded is remembered.
   * The toolbox on the left (it stays on the screen): the pencil turns edit mode on and off (holding a name turns it
   * on too, with that name chosen); in edit mode, Add, Rename, Merge (two or more of one level: which name stays is
   * asked, the others go into it with what hangs under them) and Delete act on what is chosen; then the levels
   * tool (the tree down to the Concepts, the keywords or the aliases, in turn) and help.
   * Edit mode: a tap chooses a name (a grey chip) or lets it go. Under a chosen Concept its + keyword, under a chosen
   * keyword its + alias, at the end + keyword for no Concept: a box in place that stays after each one added.
   * Moving: the move icon after a keyword or an alias (in edit mode); at its own level only, every place it can go
   * shows a green Move ... here right under that Concept or keyword (a keyword: another Concept, or out of its own; an alias:
   * another keyword). Deleting: a Concept (its keywords stay), a keyword under a Concept (it
   * leaves that Concept), a keyword in no Concept (gone, also from its papers), an alias. A move, a delete, a rename
   * or a merge can be undone from the message that follows. Back: stops moving, puts a box away, then ends edit mode.
   * Typing: the screen moves only as far as the keyboard needs, and back to where it was when the box goes.
   */
  var ONLY_NONE = '\u0000none';
  var treeRecent = [];   // keywords in no Concept added in the Tree while the app runs, newest first
  function openKeywordTree(host, opts) {
    // opts (a Concept's window in the libraries): only, the one Concept shown (or ONLY_NONE: the keywords in no
    // Concept); editing, in edit mode from the start; onLeave, called when edit mode ends
    opts = opts || {};
    var only = opts.only || '';
    var openAdd = null, addNode = null, addInput = null;   // the + that is a box now, kept while it is open
    var openDrop = null, dropMade = null;                  // the Concept whose list of keywords is open, and the list
    var chosen = {};                                       // the names chosen: key -> what it is
    var editing = !!opts.editing;
    var shownEditing = editing;                          // edit mode: a name held, or the pencil in the toolbox
    var moving = null;                                     // what is moving: [{ key, info, text }]
    var returnTo = null;                                   // where the screen was when a box was opened
    if (!treeFolded) { try { treeFolded = JSON.parse(S.getMeta('tree_folded', '{}')) || {}; } catch (e) { treeFolded = {}; } }
    var formEl = null;                                     // the Tree's form (a blank stretch at its end, at times)
    var folded = treeFolded;                               // branches folded (kept while the app runs, and after)
    var renaming = null, renameNode = null, renameInput = null;   // the name that is a box now
    var focusNext = '';                                    // after the next drawing: 'add', 'drop' or 'rename' takes the focus
    function fk(s) { return U.fold(s); }
    function clean(v) { return U.capital(v.replace(/[,@]/g, ' ').replace(/\s+/g, ' ').trim()); }
    function count(o) { return Object.keys(o).length; }
    function saveFolded() { try { S.setMeta('tree_folded', JSON.stringify(folded)); } catch (e) { /* none */ } }
    var rowsBox = h('div.tree-rows');
    // the name of the whole, at the top of the main stem: a tap folds every level, or opens them all again
    var head = h('div.tree-head');
    head.appendChild(h('button.tree-head-name', { type: 'button', 'aria-label': 'My topics: fold or open all', onclick: guard(function () { headTap(0); }) }, 'My topics'));
    // the levels named by the first branches: Concept, keyword (chips), alias. Editing, the two chips add one; else a tap
    // on one folds every branch under that level in the whole tree, or opens them all again
    function levelChip(text, level) {
      return h('button.label-chip.label-add.tree-add.tree-level', { type: 'button', 'aria-label': 'Every ' + text + ': fold or open', onclick: guard(function () { headTap(level); }) }, text);
    }
    /**
     * A level's name tapped. The levels above it folded (some of them): they open, down to this level (its own
     * branches folded). Else what hangs under it, all through the tree, folds, or opens again. 0, the whole: all levels
     * fold or open.
     */
    function headTap(level) {
      var c = levelKeys(1), k = levelKeys(2);
      function set(keys, on) { keys.forEach(function (x) { if (on) folded[x] = 1; else delete folded[x]; }); }
      function allShut(keys) { return keys.length && keys.every(function (x) { return folded[x]; }); }
      function anyShut(keys) { return keys.some(function (x) { return folded[x]; }); }
      if (level === 0) { var shut = allShut(c) && allShut(k); set(c, !shut); set(k, !shut); }
      else if (level === 1) set(c, !allShut(c));
      else if (anyShut(c)) { set(c, false); set(k, true); } else set(k, !allShut(k));
      saveFolded();
      draw();
    }
    /** The fold keys of one level: 1, the Concepts (and In no Concept); 2, the keywords that have aliases. */
    function levelKeys(level) {
      var out = [], inSome = {};
      S.concepts().forEach(function (c) {
        if (level === 1) out.push('f|c|' + fk(c.name));
        inSome[fk(c.name)] = 1;   // (a keyword spelled as a Concept is that Concept)
        c.words.forEach(function (w) { inSome[fk(w)] = 1; if (level === 2 && S.aliasesOf(w).length) out.push('f|k|' + fk(c.name) + '|' + fk(w)); });
      });
      var loose = S.tagCounts().map(function (t) { return t.tag; }).filter(function (t) { return !inSome[fk(t)]; });
      if (level === 1 && (loose.length || !S.concepts().length)) out.push('f|none');
      if (level === 2) loose.forEach(function (w) { if (S.aliasesOf(w).length) out.push('f|k||' + fk(w)); });
      return out;
    }

    // ---- the toolbox, on the left: it stays where it is on the screen as the tree scrolls by
    function tool(cls, ic, label, fn, text) {
      var b = h('button.tree-tool.' + cls, { type: 'button', 'aria-label': label, title: label }, icon(ic, 20), h('span.tree-tool-name', { 'aria-hidden': 'true' }, text || label));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });   // a box being typed in keeps the focus
      b.addEventListener('click', guard(fn));
      return b;
    }
    function leaveEdit() { if (formEl) formEl.style.paddingBottom = ''; editing = false; chosen = {}; moving = null; endRename(); closeBoxes(); if (opts.onLeave) opts.onLeave(); }
    function closeBoxes() { openAdd = null; addNode = null; addInput = null; openDrop = null; dropMade = null; }
    var pencil = tool('tree-tool-edit', 'edit', 'Edit mode', function () { if (editing) leaveEdit(); else editing = true; draw(); }, 'Edit');
    var addTool = tool('tree-tool-add', 'plus', 'Add', function () {
      var list = chosenList();
      if (list.length > 1) { D.toast('Choose one name to add under it, or none for a Concept'); return; }
      var one = list[0];
      closeBoxes(); endRename(); moving = null;
      if (!one) { openAdd = 'concept'; remember(); focusNext = 'add'; }
      else if (one.kind === 'concept') { openAdd = 'kw|' + fk(one.name); remember(); focusNext = 'add'; }
      else if (one.kind === 'alias') { D.toast('An alias has nothing under it: choose a keyword or a Concept'); return; }
      else { openAdd = '+|' + (one.kind === 'out' ? fk(one.concept) : '') + '|' + fk(one.word); remember(); focusNext = 'add'; }
      draw();
    });
    var renameTool = tool('tree-tool-rename', 'rename', 'Rename', function () {
      var keys = Object.keys(chosen);
      if (keys.length !== 1) { D.toast('Choose one name to rename'); return; }
      var info = chosen[keys[0]];
      moving = null;
      startRename(keys[0], info.kind === 'concept' ? info.name : info.kind === 'alias' ? info.alias : info.word, info);
    });
    var deleteTool = tool('tree-tool-delete', 'trash', 'Delete', function () {
      if (!count(chosen)) { D.toast('Choose what to delete first'); return; }
      var all = {};
      Object.keys(chosen).forEach(function (k) { all[k] = chosen[k]; });
      confirmDelete(all);
    });
    /**
     * The names chosen, when they can be merged: two or more of one level (Concepts, keywords or aliases; a keyword
     * chosen in two Concepts counts once). Returns { level, names: [{ name, info }] } or null.
     */
    function mergeable() {
      var list = chosenList(), level = null, seen = {}, names = [];
      for (var i = 0; i < list.length; i++) {
        var m = list[i], lv = m.kind === 'concept' ? 'concept' : m.kind === 'alias' ? 'alias' : 'keyword';
        if (level && lv !== level) return null;
        level = lv;
        var n = lv === 'concept' ? m.name : lv === 'alias' ? m.alias : m.word;
        if (seen[fk(n)]) continue;
        seen[fk(n)] = 1;
        names.push({ name: n, info: m });
      }
      return names.length > 1 ? { level: level, names: names } : null;
    }
    /**
     * Merge: which name stays is asked (or a new name, which the first takes); the others go into it with all that
     * hangs under them. Concepts: one Concept
     * with all their keywords (the search logic follows). Keywords: the others become its aliases (their own aliases
     * too), and their papers and Concepts get it. Aliases: the others are no more.
     */
    var mergeTool = tool('tree-tool-merge', 'merge', 'Merge', function () {
      var mg = mergeable();
      if (!mg) { D.toast('Choose two or more names of one level to merge'); return; }
      mg.names = mg.names.slice();
      var group = 'tree-merge-' + Date.now();
      var what = mg.level === 'concept' ? 'Their keywords go into it; your search logic follows.'
        : mg.level === 'keyword' ? 'The others become its aliases (with their own); their papers and Concepts get it.'
          : 'The other aliases are deleted.';
      var picks = mg.names.map(function (x, i) {
        var r = h('input', { type: 'radio', name: group, value: String(i) });
        if (!i) r.checked = true;
        return h('label.tree-merge-pick', r, h('span', x.name));
      });
      // or a new name for the one they become
      var newRadio = h('input', { type: 'radio', name: group, value: 'new', 'aria-label': 'A new name' });
      var newName = h('input.input.tree-merge-new', { type: 'text', placeholder: 'Or a new name', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'A new name' });
      newName.addEventListener('input', function () { newRadio.checked = !!newName.value.trim(); if (!newRadio.checked) picks[0].querySelector('input').checked = true; });
      newName.addEventListener('focus', function () { if (newName.value.trim()) newRadio.checked = true; });
      D.dialog({ title: 'Merge ' + mg.names.length + (mg.level === 'concept' ? ' Concepts' : mg.level === 'keyword' ? ' keywords' : ' aliases') + '?', confirm: 'Merge',
        body: h('div.tree-confirm', h('p', 'Which name stays? Or type a new one.'), h('div.tree-merge-picks', picks, h('label.tree-merge-pick.is-new', newRadio, newName)), h('p.tree-merge-note', what)),
        onConfirm: guard(function () {
          var at = 0, typed = newRadio.checked ? newName.value.replace(/\s+/g, ' ').trim() : '';
          picks.forEach(function (l, i) { if (l.querySelector('input').checked) at = i; });
          if (typed) {
            // the new name: one of theirs (that one stays), or a name nothing else has (the first takes it)
            var same = mg.names.filter(function (x) { return sameName(x.name, typed); })[0];
            if (same) at = mg.names.indexOf(same);
            else {
              var n = mg.level === 'alias' ? typed : clean(typed);
              if (!n) return;
              if (mg.level === 'concept' && S.concepts().some(function (x) { return sameName(x.name, n); })) { D.toast('There is a Concept with that name'); return; }
              if (mg.level !== 'concept' && (S.tagCounts().some(function (t) { return sameName(t.tag, n); }) || fk(S.mainOf(n)) !== fk(n))) { D.toast('There is a keyword with that name' + (fk(S.mainOf(n)) !== fk(n) ? ': ' + S.mainOf(n) : '')); return; }
              at = 0;
              mg.names[0] = { name: n, info: mg.names[0].info, from: mg.names[0].name };
            }
          }
          var keep = mg.names[at], rest = mg.names.filter(function (x, i) { return i !== at; });
          undoable(function () {
            // a new name: the one that stays is renamed first
            if (keep.from) {
              if (mg.level === 'concept') {
                var made = conceptName(keep.name, keep.from);
                if (!made) return false;
                S.setConcepts(S.concepts().map(function (x) { return fk(x.name) === fk(keep.from) ? { name: made, words: x.words } : x; }));
                renameConceptInLogic(keep.from, made);
                keep = { name: made, info: keep.info };
              } else if (mg.level === 'keyword') {
                keepColour(keep.from, keep.name);
                S.retag([keep.from], keep.name);
              } else {
                var fw = keep.info.word;
                S.setAliasList(S.aliasList().map(function (f) { return fk(f.name) === fk(fw) ? { name: f.name, aliases: (f.aliases || []).map(function (x) { return fk(x) === fk(keep.from) ? keep.name : x; }) } : f; }));
              }
            }
            if (mg.level === 'concept') {
              var list = S.concepts(), kept = list.filter(function (x) { return fk(x.name) === fk(keep.name); })[0];
              if (!kept) return false;
              var words = kept.words.slice();
              rest.forEach(function (r) {
                var c = list.filter(function (x) { return fk(x.name) === fk(r.name); })[0];
                (c ? c.words : []).forEach(function (w) { if (!words.some(function (y) { return fk(y) === fk(w); })) words.push(w); });
              });
              var gone = {};
              rest.forEach(function (r) { gone[fk(r.name)] = 1; });
              S.setConcepts(list.filter(function (x) { return !gone[fk(x.name)]; }).map(function (x) { return x === kept ? { name: x.name, words: words } : x; }));
              rest.forEach(function (r) { renameConceptInLogic(r.name, keep.name); });
            } else if (mg.level === 'keyword') {
              var others = rest.map(function (r) { return r.name; });
              S.retag(others, keep.name);   // (their aliases go with them)
              S.addAliases(keep.name, others);
            } else {
              rest.forEach(function (r) { S.removeAlias(r.info.word, r.info.alias); });
            }
            chosen = {};
            return rest.map(function (r) { return r.name; }).join(', ') + ' merged into ' + keep.name;
          });
          draw();
        }) });
    });
    // (no Add tool: a name chosen shows its own + chip under it, and + Concept and + keyword lead the tree)
    var editTools = h('div.tree-edit-tools', renameTool, mergeTool, deleteTool);
    var toolbox = h('div.tree-toolbox', { role: 'toolbar', 'aria-label': 'Tree tools', 'aria-orientation': 'vertical' }, pencil, editTools);

    // ---- find: what has the letters typed (in its name or an alias) stays, with what it hangs under
    var findInput = h('input.org-find-input', { type: 'text', inputmode: 'search', placeholder: 'Find a Concept, keyword or alias', 'aria-label': 'Find a Concept, keyword or alias',
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' });
    var findClear = D.iconButton('close', 'Clear', guard(function () { findInput.value = ''; findClear.hidden = true; draw(); findInput.focus(); }), 'org-find-clear');
    findClear.hidden = true;
    findInput.addEventListener('input', guard(function () { findClear.hidden = !findInput.value; draw(); }));
    findInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); findInput.blur(); }
      else if (e.key === 'Escape' && findInput.value) { e.preventDefault(); e.stopPropagation(); findInput.value = ''; findClear.hidden = true; draw(); }
    });
    var findBoxEl = h('div.org-find.tree-find', icon('search', 18), findInput, findClear);
    var findNone = h('p.org-find-none', { hidden: 'hidden' }, 'Nothing has that.');
    function findWords() { return U.fold(findInput.value).split(' ').filter(function (w) { return w; }); }
    function hit(words, names) { return findHit(words, names); }

    var lastTop = false;   // drawing under the last Concept (or In no Concept): no line goes on below it
    var lastKw = false;    // drawing under the last keyword of a branch (nothing after it): the same one level down
    var livePart = null;   // the box being typed in, kept in the page while the rows are drawn again
    function cell(kind) { return h('span.tree-cell.is-' + kind, { 'aria-hidden': 'true' }); }
    /** One line: the lines of the levels above it pass by, its own joins it (the last of a level ends there), then what it holds. */
    function line(depth, last, nodes) {
      var row = h('div.tree-line', { role: 'treeitem', 'aria-level': String(depth + 1) });
      for (var i = 0; i < depth; i++) row.appendChild(cell((i === 0 && lastTop) || (i === 1 && lastKw) ? 'blank' : 'bar'));
      row.appendChild(cell(last || (depth === 1 && lastKw) ? 'end' : 'tee'));
      nodes.forEach(function (x) { if (x) row.appendChild(x); });
      return row;
    }
    /** One of the first lines, which name the levels: far enough apart for a finger. */
    function levelLine(depth, last, nodes) { var row = line(depth, last, nodes); row.classList.add('is-level'); return row; }
    /**
     * In edit mode, after a Concept, a keyword or an alias: the move icon. Tapped: a green Move here at each place it can
     * go, at its own level or one above or below (tapped again: not moving).
     */
    function mover(key, info, text) {
      if (!editing || renaming === key) return null;
      var on = isMoving(key);
      var b = h('button.tree-act.tree-mov' + (on ? '.is-on' : ''), { type: 'button', 'aria-label': (on ? 'Stop moving ' : 'Move ') + text, title: on ? 'Stop moving' : 'Move' }, icon('move', 14));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', guard(function () {
        endRename(); closeBoxes();
        moving = on ? null : [{ key: key, info: info, text: text }];
        draw();
      }));
      return b;
    }
    function foldBranch(fold) {
      if (folded[fold.key]) delete folded[fold.key]; else folded[fold.key] = 1;
      saveFolded();
      draw();
    }
    function chosenList() { return Object.keys(chosen).map(function (k) { return chosen[k]; }); }
    function isMoving(key) { return !!moving && moving.some(function (m) { return m.key === key; }); }
    /**
     * A name. Held: edit mode, and it is chosen. In edit mode a tap chooses it, or lets it go; moving, a tap on a place
     * it can go moves it there. Not in edit mode, a tap on a branch folds it (as its arrow does).
     * fold: its fold key and how many lines hang under it (none: a leaf); dest: where moving to it would put things.
     */
    function name(cls, key, text, info, fold, dest) {
      if (renaming === key && renameNode) return keepOr(renameNode);
      var on = !!chosen[key], shut = !!(fold && folded[fold.key]);
      var el = h('span.tree-name.' + cls + (on ? '.is-chosen' : '') + (shut ? '.is-folded' : '') + (isMoving(key) ? '.is-moving' : ''), { style: '--c:' + labelColour(text), 'data-key': key },
        text, shut ? h('span.tree-fold-n', { 'aria-label': fold.n + ' folded' }, String(fold.n)) : null);
      if (editing || fold) { el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); }
      if (editing && !moving) el.setAttribute('aria-pressed', on ? 'true' : 'false');
      // a Concept's window (out of edit mode): a name tapped goes on or off in the library, shown as it is there
      if (!editing && opts.onPick && info && info.kind !== 'alias') {
        el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0');
        var picked = !!(opts.isOn && opts.isOn(info));
        el.classList.toggle('is-picked', picked);
        el.setAttribute('aria-pressed', picked ? 'true' : 'false');
      }
      var timer = null;
      function flip() {
        if (chosen[key]) delete chosen[key]; else chosen[key] = info;
        draw();
      }
      function tap() {
        if (moving) return;
        if (editing) { if (info) flip(); return; }
        if (opts.onPick && info && info.kind !== 'alias') { opts.onPick(info); return; }
        if (fold) foldBranch(fold);
      }
      // (the rows are drawn again under the finger: the phone's own long press and the lift do not count again)
      // (edit mode on: + Concept comes first; the name held stays under the finger all the same)
      function hold() { pressHeld = true; if (moving) return; if (!editing) { editing = true; chosen[key] = info; draw(false, el, key); } else flip(); }
      function stop() { if (timer) { root.clearTimeout(timer); timer = null; } }
      el.addEventListener('pointerdown', function () {
        stop();
        if (!info) return;   // (In no Concept: folds, nothing to choose)
        timer = root.setTimeout(guard(function () {
          timer = null;
          if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (err) { /* none */ } }
          hold();
        }), HOLD_MS);
      });
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('pointercancel', stop);
      el.addEventListener('contextmenu', guard(function (e) { e.preventDefault(); stop(); if (pressHeld || !info) return; hold(); }));
      el.addEventListener('click', guard(function () {
        if (pressHeld) { pressHeld = false; return; }
        tap();
      }));
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        guard(tap)();
      });
      return el;
    }
    function endRename() { renaming = null; renameNode = null; renameInput = null; }
    function startRename(key, text, info) {
      closeBoxes();
      remember();
      // (one line, short: a long name scrolls in it)
      var box = h('input.input.org-chip-edit.tree-rename-input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
        'aria-label': 'New name for ' + text });
      box.value = text;
      function fit() { /* (its size is set by the page) */ }
      var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Save', title: 'Save' }, icon('check', 18));
      var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Cancel', title: 'Cancel' }, icon('close', 18));
      [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
      function done() { endRename(); draw(true); }
      function finish(keep) {
        if (keep) {
          var v = box.value.replace(/\s+/g, ' ').trim();
          if (!v || renameTo(key, info, v, done) === false) { box.focus(); return; }   // not renamed (a name taken, say): the box stays
        }
        done();
      }
      ok.addEventListener('click', guard(function () { finish(true); }));
      no.addEventListener('click', guard(function () { finish(false); }));
      box.addEventListener('input', fit);
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(function () { finish(true); })(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } });
      renaming = key; renameInput = box;
      renameNode = h('span.org-kw-new.tree-add-box.tree-rename-box', box, ok, no);
      focusNext = 'rename';
      draw();
    }
    /**
     * A change that can be undone: what keywords touch is kept first; the message after it offers Undo.
     * fn returns what to say (false: nothing changed, nothing to undo).
     */
    function undoable(fn) {
      var snap = S.wordsSnapshot();
      var said = fn();
      if (said === false) return false;
      refreshLibrary(false);
      if (roots.folders && roots.folders.render) roots.folders.render();
      D.toast(said || 'Done', 'Undo', guard(function () {
        S.restoreWords(snap);
        chosen = {}; moving = null;
        refreshLibrary(false);
        if (roots.folders && roots.folders.render) roots.folders.render();
        draw();
      }));
      return true;
    }
    /**
     * The new name kept (false: not kept, and said why). A keyword takes its papers, Concepts, aliases and colour
     * along; the name of another keyword: merged into it, once asked (then done() puts the box away).
     */
    function renameTo(key, info, v, done) {
      var n;
      if (info.kind === 'concept') {
        n = clean(v);
        if (!n) return false;
        if (n === info.name) return true;
        var list = S.concepts(), old = list.filter(function (x) { return fk(x.name) === fk(info.name); })[0];
        if (!old) return true;
        if (S.concepts().some(function (x) { return x !== old && sameName(x.name, n); })) { D.toast('There is a Concept with that name'); return false; }
        return undoable(function () {
          var made = conceptName(n, old.name);   // its name is a keyword too (added when new)
          if (!made) return false;
          S.setConcepts(S.concepts().map(function (x) { return fk(x.name) === fk(old.name) ? { name: made, words: x.words } : x; }));
          renameConceptInLogic(old.name, made);
          if (chosen[key]) { delete chosen[key]; chosen['c|' + fk(made)] = { kind: 'concept', name: made }; }
          return old.name + ' is ' + made + ' now';
        });
      }
      if (info.kind === 'alias') {
        n = v.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
        if (!n) return false;
        if (n === info.alias) return true;
        if (sameName(n, info.word)) { D.toast('That is the keyword itself'); return false; }
        if (fk(n) !== fk(info.alias)) {
          if (S.tagCounts().some(function (t) { return sameName(t.tag, n); })) { D.toast('There is a keyword with that name'); return false; }
          if (fk(S.mainOf(n)) !== fk(n)) { D.toast(S.mainOf(n) + ' has that alias'); return false; }
        }
        return undoable(function () {
          S.setAliasList(S.aliasList().map(function (f) {
            return fk(f.name) === fk(info.word) ? { name: f.name, aliases: (f.aliases || []).map(function (x) { return fk(x) === fk(info.alias) ? n : x; }) } : f;
          }));
          if (chosen[key]) { delete chosen[key]; chosen['a|' + fk(info.word) + '|' + fk(n)] = { kind: 'alias', word: info.word, alias: n }; }
          return info.alias + ' is ' + n + ' now';
        });
      }
      // a keyword (under a Concept or in none): renamed everywhere; the name of another keyword: merged into it
      n = clean(v);
      var w = info.word;
      if (!n) return false;
      if (n === w) return true;
      if (fk(n) !== fk(w)) {
        var twin = S.tagCounts().filter(function (t) { return sameName(t.tag, n); })[0];
        var owner = fk(S.mainOf(n)) !== fk(n) ? S.mainOf(n) : '';
        if (owner && fk(owner) === fk(w)) { D.toast('That is one of its aliases'); return false; }
        var into = twin ? twin.tag : owner;
        if (into) {
          D.dialog({ title: 'Merge ' + w + ' into ' + into + '?', confirm: 'Merge',
            body: h('p', 'There is a keyword ' + into + (twin ? '' : ' (with the alias ' + n + ')') + '. ' + w + ' becomes its alias' + (S.aliasesOf(w).length ? ', and so do its aliases' : '') + '; its papers and Concepts get ' + into + '.'),
            onConfirm: guard(function () {
              undoable(function () {
                S.retag([w], into);   // (its aliases go with it)
                S.addAliases(into, [w]);
                delete chosen[key];
                return w + ' merged into ' + into;
              });
              done();
            }) });
          return false;
        }
      }
      return undoable(function () {
        keepColour(w, n);
        S.retag([w], n);
        if (chosen[key]) { delete chosen[key]; chosen[key.replace(/\|[^|]*$/, '|' + fk(n))] = info.kind === 'out' ? { kind: 'out', concept: info.concept, word: n } : { kind: 'keyword', word: n }; }
        return w + ' is ' + n + ' now';
      });
    }

    // ---- moving: a keyword to another Concept (or out of its Concept), an alias to another keyword, and up or down a
    // level: what hangs under it goes up with it, or (where a level has nothing under it) is merged into it.
    // dest: { kind: 'top' (a Concept of its own) | 'concept' (name) | 'none' | 'keyword' (word) }.
    /** One thing moving to dest: null when it cannot go there (or it is there already); else { run () (returns where it is now, { key, info }, or false) }. */
    function plan(m, dest) {
      var i = m.info;
      function conceptOf(nm) { return S.concepts().filter(function (x) { return fk(x.name) === fk(nm); })[0]; }
      function inConcept(c, w) { return c.words.some(function (x) { return fk(x) === fk(w); }); }
      function isTag(n) { return S.tagCounts().some(function (t) { return fk(t.tag) === fk(n); }); }
      // aliases added first among its aliases (where they went: nothing jumps)
      function aliasFirst(w, names) {
        S.addAliases(w, names);
        var f = names.map(fk);
        S.setAliasList(S.aliasList().map(function (x) {
          if (fk(x.name) !== fk(w)) return x;
          var al = x.aliases || [];
          return { name: x.name, aliases: al.filter(function (a) { return f.indexOf(fk(a)) >= 0; }).concat(al.filter(function (a) { return f.indexOf(fk(a)) < 0; })) };
        }));
      }
      // a keyword out of every Concept it is in (a Concept left with none takes the keyword it goes into: into)
      function outOfAll(w, into) {
        S.setConcepts(S.concepts().map(function (x) {
          if (!inConcept(x, w)) return x;
          var rest = x.words.filter(function (y) { return fk(y) !== fk(w); });
          if (!rest.length && into && !inConcept(x, into)) rest = [into];
          return rest.length ? { name: x.name, words: rest } : x;
        }));
      }
      // ---- up: a Concept of its own (with what hangs under it, one level up)
      if (dest.kind === 'top') {
        if (i.kind === 'concept') return null;
        var nm = i.kind === 'alias' ? i.alias : i.word;
        if (conceptOf(nm)) return null;
        if (i.kind === 'alias' && isTag(nm)) return null;
        return { run: function () {
          var made = conceptName(nm);
          if (!made) return false;
          var words = [made];
          if (i.kind === 'alias') {
            S.removeAlias(i.word, i.alias);
            S.addTag(made);
          } else {
            // its aliases become the new Concept's keywords
            S.aliasesOf(i.word).forEach(function (a) {
              S.removeAlias(i.word, a);
              if (!isTag(a)) S.addTag(a);
              if (!words.some(function (y) { return fk(y) === fk(a); })) words.push(a);
            });
            if (i.kind === 'out') { var list = outOf(S.concepts(), i); if (!list) return false; S.setConcepts(list); }
          }
          S.setConcepts([{ name: made, words: words }].concat(S.concepts().filter(function (x) { return fk(x.name) !== fk(made); })));
          return { key: 'c|' + fk(made), info: { kind: 'concept', name: made } };
        } };
      }
      // ---- a Concept down: it becomes a keyword (its keywords and their aliases its aliases), or an alias of a
      // keyword (it and all under it)
      if (i.kind === 'concept') {
        var cc = conceptOf(i.name);
        if (!cc) return null;
        var under = cc.words.filter(function (w) { return fk(w) !== fk(i.name); });
        if (dest.kind === 'keyword') {
          if (sameName(dest.word, i.name) || inConcept(cc, dest.word)) return null;
          return { run: function () {
            var all = [i.name].concat(under);
            S.setConcepts(S.concepts().filter(function (x) { return x !== cc && fk(x.name) !== fk(i.name); }));
            S.retag(all, dest.word);   // (their papers get it; their aliases go with them)
            aliasFirst(dest.word, all);
            return { key: 'a|' + fk(dest.word) + '|' + fk(i.name), info: { kind: 'alias', word: dest.word, alias: i.name } };
          } };
        }
        var to = dest.kind === 'concept' ? conceptOf(dest.name) : null;
        if (dest.kind === 'concept' && (!to || to === cc)) return null;
        return { run: function () {
          S.setConcepts(S.concepts().filter(function (x) { return x !== cc && fk(x.name) !== fk(i.name); }));
          if (!isTag(i.name)) S.addTag(i.name);
          if (under.length) { S.retag(under, i.name); aliasFirst(i.name, under); }
          if (to) S.setConcepts(S.concepts().map(function (x) { return fk(x.name) === fk(to.name) && !inConcept(x, i.name) ? { name: x.name, words: [i.name].concat(x.words) } : x; }));
          return to ? { key: 'k|' + fk(to.name) + '|' + fk(i.name), info: { kind: 'out', concept: to.name, word: i.name } } : { key: 'k||' + fk(i.name), info: { kind: 'keyword', word: i.name } };
        } };
      }
      // ---- an alias up: a keyword (in a Concept, or in none)
      if (i.kind === 'alias' && (dest.kind === 'concept' || dest.kind === 'none')) {
        var tc = dest.kind === 'concept' ? conceptOf(dest.name) : null;
        if (dest.kind === 'concept' && !tc) return null;
        if (isTag(i.alias)) return null;
        return { run: function () {
          S.removeAlias(i.word, i.alias);
          S.addTag(i.alias);
          if (tc) S.setConcepts(S.concepts().map(function (x) { return fk(x.name) === fk(tc.name) ? { name: x.name, words: [i.alias].concat(x.words) } : x; }));
          return tc ? { key: 'k|' + fk(tc.name) + '|' + fk(i.alias), info: { kind: 'out', concept: tc.name, word: i.alias } } : { key: 'k||' + fk(i.alias), info: { kind: 'keyword', word: i.alias } };
        } };
      }
      // ---- a keyword down: an alias of another keyword (its own aliases with it; its papers get that keyword)
      if ((i.kind === 'out' || i.kind === 'keyword') && dest.kind === 'keyword') {
        if (fk(i.word) === fk(dest.word) || conceptOf(i.word)) return null;
        return { run: function () {
          outOfAll(i.word, dest.word);
          S.retag([i.word], dest.word);
          aliasFirst(dest.word, [i.word]);
          return { key: 'a|' + fk(dest.word) + '|' + fk(i.word), info: { kind: 'alias', word: dest.word, alias: i.word } };
        } };
      }
      if (dest.kind === 'concept' || dest.kind === 'none') {
        if (i.kind !== 'out' && i.kind !== 'keyword') return null;
        var c = dest.kind === 'concept' ? conceptOf(dest.name) : null;
        if (dest.kind === 'concept' && !c) return null;
        if (c ? inConcept(c, i.word) : i.kind !== 'out') return null;
        return { run: function () {
          var list = outOf(S.concepts(), i);
          if (!list) return false;
          S.setConcepts(c ? list.map(function (x) { return fk(x.name) === fk(c.name) && !inConcept(x, i.word) ? { name: x.name, words: [i.word].concat(x.words) } : x; }) : list);
          if (!c && S.concepts().some(function (x) { return inConcept(x, i.word); })) return null;   // (in another Concept still)
          return c ? { key: 'k|' + fk(c.name) + '|' + fk(i.word), info: { kind: 'out', concept: c.name, word: i.word } } : { key: 'k||' + fk(i.word), info: { kind: 'keyword', word: i.word } };
        } };
      }
      // an alias onto another keyword
      var w = dest.word;
      if (i.kind !== 'alias' || fk(i.word) === fk(w)) return null;
      return { run: function () {
        S.removeAlias(i.word, i.alias);
        S.addAliases(w, [i.alias]);
        return { key: 'a|' + fk(w) + '|' + fk(i.alias), info: { kind: 'alias', word: w, alias: i.alias } };
      } };
    }
    /** Whether all that moves can go to dest. */
    function movesTo(dest) { return !!moving && moving.every(function (m) { return !!plan(m, dest); }); }
    /** A place it can go, while moving: a green dashed chip, first under the Concept or keyword it would go to. */
    function moveHere(dest) {
      if (!movesTo(dest)) return null;
      return h('button.label-chip.tree-move-here.is-same', { type: 'button', onclick: guard(function () { moveTo(dest); }) }, icon('next', 14),
        dest.kind === 'top' ? 'Make ' + (moving.length === 1 ? moving[0].text : moving.length + ' names') + ' a Concept'
          : 'Move ' + (moving.length === 1 ? moving[0].text : moving.length + ' names') + ' here');
    }
    /** Moves all that moves to dest; one Undo for all of it. */
    function moveTo(dest) {
      var list = moving.slice();
      moving = null;
      var moved = 0;
      undoable(function () {
        list.forEach(function (m) {
          var p = plan(m, dest);   // (worked out again: what moved before it may have changed things)
          if (!p) return;
          var now = p.run();
          if (now === false) return;
          moved++;
          if (chosen[m.key]) { delete chosen[m.key]; if (now) chosen[now.key] = now.info; }
        });
        if (!moved) return false;
        return moved === 1 ? list[0].text + ' moved' : moved + ' moved';
      });
      draw();
    }
    /** A keyword taken out of the Concept it is in (false when that would leave the Concept with none). */
    function outOf(list, m) {
      if (m.kind !== 'out') return list;
      var from = list.filter(function (x) { return fk(x.name) === fk(m.concept); })[0];
      if (!from) return list;
      if (from.words.length === 1) { D.toast(from.name + ' needs a keyword: add another first'); return false; }
      return list.map(function (x) { return x === from ? { name: x.name, words: x.words.filter(function (y) { return fk(y) !== fk(m.word); }) } : x; });
    }

    /** The part being typed in stays where it is: a mark in the new rows, where place() puts the rest round it. */
    function keepOr(node) { return node === livePart ? h('span.tree-ph') : node; }
    function seen(el) {
      var r = el.getBoundingClientRect(), vv = root.visualViewport;
      var sc = scrollerOf(el), top = sc === doc.scrollingElement ? 0 : sc.getBoundingClientRect().top;
      return r.top >= top && r.bottom <= (vv ? vv.offsetTop + vv.height : root.innerHeight) - 8;
    }
    /** A + that is a box once tapped; what is typed is added and the box stays, for the next (the cross, or Esc, puts it away). */
    function adder(key, text, placeholder, onSave) {
      if (openAdd !== key) {
        var chip = h('button.label-chip.label-add.tree-add' + (moving ? '.is-off' : ''), { type: 'button', disabled: moving ? 'disabled' : null }, icon('plus', 14), text);
        chip.addEventListener('click', guard(function () { closeBoxes(); openAdd = key; endRename(); remember(); focusNext = 'add'; draw(); }));
        return chip;
      }
      if (addNode) return keepOr(addNode);
      var box = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
        placeholder: placeholder, 'aria-label': placeholder });
      box.style.width = Math.max(12, placeholder.length + 2) + 'ch';
      var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Add', title: 'Add' }, icon('check', 18));
      var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Done', title: 'Done' }, icon('close', 18));
      [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
      function finish(keep) {
        var v = box.value.replace(/\s+/g, ' ').trim();
        if (!keep) { openAdd = null; addNode = null; addInput = null; draw(true); return; }
        if (!v || onSave(v) === false) { box.focus(); return; }   // not kept (a name taken, say): the box stays, to change it
        box.value = '';
        box.style.width = Math.max(12, placeholder.length + 2) + 'ch';
        focusNext = 'add';
        draw();
      }
      ok.addEventListener('click', guard(function () { finish(true); }));
      no.addEventListener('click', guard(function () { finish(false); }));
      box.addEventListener('input', function () { box.style.width = Math.max(12, placeholder.length + 2, box.value.length + 2) + 'ch'; });
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(function () { finish(true); })(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } });
      addInput = box;
      addNode = h('span.org-kw-new.tree-add-box', box, ok, no);
      return addNode;
    }
    /** A Concept's + keyword: its list of keywords in place (tick one of yours after three letters, or type a new one). */
    /** A keyword in no Concept, added: first among them (where it was added: nothing jumps). */
    function addLoose(v) {
      var n = clean(v), twin = S.tagCounts().filter(function (t) { return sameName(t.tag, n); })[0];
      if (!n) return false;
      if (twin || fk(S.mainOf(n)) !== fk(n)) { D.toast('There is a keyword with that name' + (twin ? '' : ': ' + S.mainOf(n))); return false; }
      S.addTag(n);
      treeRecent.unshift(fk(n));
    }
    /**
     * A Concept's + keyword: a thin box in place, as the chip was (no list to tick). A keyword of that name already
     * yours joins the Concept; a new one is made. First among its keywords (where it was added: nothing jumps).
     */
    function keywordAdder(c) {
      return adder('kw|' + fk(c.name), 'keyword', 'Keyword', function (v) {
        var n = clean(v);
        if (!n) return false;
        var have = S.tagCounts().filter(function (t) { return sameName(t.tag, n); })[0];
        var word = have ? have.tag : S.mainOf(n) || n;
        var cc = S.concepts().filter(function (x) { return fk(x.name) === fk(c.name); })[0];
        if (!cc) return false;
        if (cc.words.some(function (y) { return fk(y) === fk(word); })) { D.toast(word + ' is in ' + c.name); return false; }
        if (!have && fk(S.mainOf(n)) === fk(n)) S.addTag(n);
        S.setConcepts(S.concepts().map(function (x) { return fk(x.name) === fk(cc.name) ? { name: x.name, words: [word].concat(x.words) } : x; }));
      });
    }
    function aliasAdder(path, w) {
      return adder('+|' + path + '|' + fk(w), 'alias', 'Alias of ' + w, function (v) {
        v = v.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
        if (sameName(v, w)) { D.toast('That is the keyword itself'); return false; }
        // a keyword of yours made an alias: its papers get this keyword (as a merge)
        var mine = S.tagCounts().filter(function (t) { return U.fold(t.tag) === U.fold(v); })[0];
        S.addAliases(w, [mine ? mine.tag : v]);
        // first among its aliases (where it was added: nothing jumps)
        var a = mine ? mine.tag : v;
        S.setAliasList(S.aliasList().map(function (f) {
          if (fk(f.name) !== fk(w)) return f;
          var al = (f.aliases || []).filter(function (x) { return fk(x) !== fk(a); });
          return { name: f.name, aliases: (f.aliases || []).some(function (x) { return fk(x) === fk(a); }) ? [a].concat(al) : f.aliases };
        }));
        if (mine) refreshLibrary(false);
      });
    }
    var out = null;          // the rows being drawn (then put in place of the old ones)
    var paperCount = {};     // keyword -> how many papers have it
    var conceptsOf = {};     // keyword -> the Concepts it is in
    /**
     * A keyword and, under it, its aliases. key: its key there (the keyword in that Concept, or the keyword itself).
     * words: what is typed in the find box (shown: only what has it, unless what it hangs under has it: all).
     */
    /** How many papers, small, in brackets (in edit mode too: nothing changes but the + chips) (a Concept: with any of its keywords; an alias: that say it). */
    function countNote(n) { return !n ? null : h('span.tree-count.is-paren', { title: plural(n, 'paper') }, '(' + n + ')'); }
    function keywordLines(path, w, key, info, words, all) {
      var al = S.aliasesOf(w);
      var shownAl = words.length && !all && !hit(words, [fk(w)]) ? al.filter(function (a) { return hit(words, [fk(a)]); }) : al;
      // (a Concept's window: singular only, as in the libraries: an alias that is only a plural is not shown)
      if (opts.onPick) {
        var seenB = [baseOf(w)];
        shownAl = shownAl.filter(function (a) { var b = baseOf(a); if (seenB.indexOf(b) >= 0) return false; seenB.push(b); return true; });
      }
      var fold = al.length ? { key: 'f|' + key, n: al.length } : null;
      var n = paperCount[fk(w)] || 0;
      var open = chosen[key] && editing;   // (+ alias only under a chosen keyword)
      var shut = fold && folded[fold.key] && !words.length;
      out.appendChild(line(1, false, [name('tree-kw', key, w, info, words.length ? null : fold, { kind: 'keyword', word: w }),
        countNote(n), mover(key, info, w)]));
      if (shut) return;
      var tail = open ? aliasAdder(path, w) : null, here = moving ? moveHere({ kind: 'keyword', word: w }) : null;
      // (+ alias first under the keyword, then a Move here, then its aliases)
      if (tail) out.appendChild(line(2, !shownAl.length && !here, [tail]));
      if (here) out.appendChild(line(2, !shownAl.length, [here]));   // (moving: right under the keyword)
      shownAl.forEach(function (a, i) {
        var ak = 'a|' + fk(w) + '|' + fk(a), ai = { kind: 'alias', word: w, alias: a };
        out.appendChild(line(2, i === shownAl.length - 1, [name('tree-alias', ak, a, ai, null, null), countNote(S.paperCount([a], [a])), mover(ak, ai, a)]));
      });
    }
    function drawRows() {
      out = h('div');
      paperCount = {}; conceptsOf = {};
      S.tagCounts().forEach(function (t) { paperCount[fk(t.tag)] = t.count; });
      var concepts = S.concepts(), inSome = {}, live = {};
      // (a keyword spelled as a Concept is that Concept: not In no Concept)
      concepts.forEach(function (c) { inSome[fk(c.name)] = 1; c.words.forEach(function (w) { inSome[fk(w)] = 1; (conceptsOf[fk(w)] = conceptsOf[fk(w)] || []).push(c.name); }); });
      var loose = S.tagCounts().map(function (t) { return t.tag; }).filter(function (t) { return !inSome[fk(t)]; });
      // (the keywords just added here first, newest on top: where they were added)
      loose = loose.filter(function (t) { return treeRecent.indexOf(fk(t)) >= 0; }).sort(function (a, b) { return treeRecent.indexOf(fk(a)) - treeRecent.indexOf(fk(b)); })
        .concat(loose.filter(function (t) { return treeRecent.indexOf(fk(t)) < 0; }));
      if (!editing) { moving = null; chosen = {}; }
      // what is chosen and no longer there, the box of a line that went: forgotten
      concepts.forEach(function (c) {
        live['c|' + fk(c.name)] = 1; live[fk(c.name)] = 1;
        c.words.forEach(function (w) { live['k|' + fk(c.name) + '|' + fk(w)] = 1; live['+|' + fk(c.name) + '|' + fk(w)] = 1; S.aliasesOf(w).forEach(function (a) { live['a|' + fk(w) + '|' + fk(a)] = 1; }); });
      });
      loose.forEach(function (w) { live['k||' + fk(w)] = 1; live['+||' + fk(w)] = 1; S.aliasesOf(w).forEach(function (a) { live['a|' + fk(w) + '|' + fk(a)] = 1; }); });
      Object.keys(chosen).forEach(function (k) { if (!live[k]) delete chosen[k]; });
      if (moving) { moving = moving.filter(function (m) { return live[m.key]; }); if (!moving.length) moving = null; }
      if (renaming && !live[renaming]) endRename();
      if (!editing) closeBoxes();
      if (openAdd && /^kw\|/.test(openAdd) && !(live[openAdd.slice(3)] && chosen['c|' + openAdd.slice(3)])) { openAdd = null; addNode = null; addInput = null; }
      if (openAdd && openAdd !== 'concept' && openAdd !== 'loose' && openAdd !== 'loose0' && !/^kw\|/.test(openAdd) && !(live[openAdd] && chosen[openAdd.replace(/^\+/, 'k')])) { openAdd = null; addNode = null; addInput = null; }
      if (openDrop && !(live[openDrop] && chosen['c|' + openDrop])) { openDrop = null; dropMade = null; }
      var words = findWords(), shown = 0;
      // the first lines name the levels; in edit mode they are + Concept and + keyword
      lastTop = false;
      var levels = !only && (editing || !words.length);
      if (levels) out.appendChild(levelLine(0, false, [!editing ? levelChip('Concept', 1) : adder('concept', 'Concept', 'Concept name', function (v) {
        var n = clean(v);
        if (!n) return false;
        if (S.concepts().some(function (x) { return sameName(x.name, n); })) { D.toast('There is a Concept with that name'); return false; }
        var made = conceptName(n);   // its name is a keyword too (added when new), and its first one
        if (!made) return false;
        S.setConcepts([{ name: made, words: [made] }].concat(S.concepts()));   // (first: where it was added, nothing jumps)
      })]));
      // and a branch of it + keyword: a keyword (in no Concept until it is moved to one)
      if (levels) {
        out.appendChild(levelLine(1, true, [!editing ? levelChip('keyword', 2) : adder('loose0', 'keyword', 'Keyword', addLoose)]));
        // (and the level under it, only named: an alias is added under its own keyword)
        lastKw = true;
        out.appendChild(levelLine(2, true, [h('span.tree-level-name', 'alias')]));
        lastKw = false;
      }
      // (moving: up to a Concept of its own, by In no Concept at the bottom: a dashed + New Concept)
      // what the find box keeps
      function kwShown(w) { return !words.length || hit(words, withAliases([w])); }
      // (a keyword spelled as its Concept is the Concept itself: never a leaf of its own, so it cannot be deleted
      // as one, taking the Concept with it)
      function own(c) { return c.words.filter(function (w) { return fk(w) !== fk(c.name); }); }
      var cShown = concepts.map(function (c) {
        if (only && fk(c.name) !== fk(only)) return null;   // (one Concept's window: that one only)
        if (!words.length) return { all: true, words: own(c) };
        if (hit(words, [fk(c.name)])) return { all: true, words: own(c) };
        var ws = own(c).filter(kwShown);
        return ws.length ? { all: false, words: ws } : null;
      });
      var looseShown = loose.filter(kwShown);
      // (moving, but no Concept: In no Concept itself a dashed + chip, there to make it a Concept of its own)
      var canTop = !!(moving && !moving.some(function (m) { return m.info.kind === 'concept'; }) && movesTo({ kind: 'top' }));
      var showLoose = words.length ? looseShown.length > 0 : (loose.length || !concepts.length || !!(moving && (movesTo({ kind: 'none' }) || canTop)));
      // (one Concept's window: In no Concept only as a place to move to; the No concept window: it alone)
      var looseList = !only || only === ONLY_NONE;
      if (only && only !== ONLY_NONE) showLoose = !!(moving && (movesTo({ kind: 'none' }) || canTop));
      var lastC = -1;
      cShown.forEach(function (x, i) { if (x) lastC = i; });
      concepts.forEach(function (c, i) {
        var sh = cShown[i];
        if (!sh) return;
        shown++;
        var ck = 'c|' + fk(c.name), ci = { kind: 'concept', name: c.name };
        lastTop = false;
        var end = i === lastC && !showLoose;
        var cf = words.length || !own(c).length ? null : { key: 'f|' + ck, n: own(c).length };
        out.appendChild(line(0, end, [name('tree-concept', ck, c.name, ci, cf, { kind: 'concept', name: c.name }), countNote(S.paperCount(c.words)), mover(ck, ci, c.name)]));
        lastTop = end;
        if (cf && folded[cf.key]) return;
        var tail = chosen[ck] && editing ? keywordAdder(c) : null;   // (+ keyword only under a chosen Concept)
        var here = moving ? moveHere({ kind: 'concept', name: c.name }) : null;
        // (+ keyword first under the Concept, then a Move here, then its keywords)
        if (tail) out.appendChild(line(1, !sh.words.length && !here, [tail]));
        if (here) out.appendChild(line(1, !sh.words.length, [here]));   // (moving: right under the Concept)
        sh.words.forEach(function (w, j) {
          lastKw = j === sh.words.length - 1;
          shown++;
          keywordLines(fk(c.name), w, 'k|' + fk(c.name) + '|' + fk(w), { kind: 'out', concept: c.name, word: w }, words, sh.all);
        });
        lastKw = false;
      });
      if (showLoose) {
        lastTop = false;
        var list = words.length ? looseShown : loose;
        var nf = words.length ? null : { key: 'f|none', n: loose.length };
        var newC = canTop ? h('button.label-chip.tree-move-here.tree-new-concept.is-same', { type: 'button', onclick: guard(function () { moveTo({ kind: 'top' }); }),
          'aria-label': 'Make ' + (moving.length === 1 ? moving[0].text : moving.length + ' names') + ' a Concept', title: 'A Concept of its own' }, icon('plus', 14), 'In no Concept') : null;
        out.appendChild(line(0, true, [newC || name('tree-none', 'none', 'In no Concept', null, nf, { kind: 'none' })]));
        lastTop = true;
        if (!(nf && folded[nf.key])) {
          var tailL = editing && !words.length && looseList ? adder('loose', 'keyword', 'Keyword', addLoose) : null;
          var hereL = moving ? moveHere({ kind: 'none' }) : null;
          if (tailL) out.appendChild(line(1, !list.length && !hereL, [tailL]));   // (+ keyword first)
          if (!looseList) list = [];
          if (hereL) out.appendChild(line(1, !list.length, [hereL]));   // (moving: right under In no Concept)
          list.forEach(function (w, j) { lastKw = j === list.length - 1; shown++; keywordLines('', w, 'k||' + fk(w), { kind: 'keyword', word: w }, words, false); });
          lastKw = false;
        }
      }
      lastTop = false;
      findNone.hidden = !words.length || shown > 0;
      place();
      drawTools();
    }
    /**
     * The new rows in place of the old. A box being typed in is not taken out of the page (that would close the
     * keyboard, and open it again: the screen would jump twice): its line stays, with the new line's parts round it.
     */
    function place() {
      var ph = out.querySelector('.tree-ph'), keep = livePart;
      livePart = null;
      var oldLine = keep && inPage(keep) && keep.parentNode && keep.parentNode.classList.contains('tree-line') ? keep.parentNode : null;
      if (!ph || !oldLine) {
        if (ph) ph.parentNode.replaceChild(keep, ph);
        D.clear(rowsBox);
        while (out.firstChild) rowsBox.appendChild(out.firstChild);
        return;
      }
      var newLine = ph.parentNode;
      Array.prototype.slice.call(oldLine.childNodes).forEach(function (x) { if (x !== keep) oldLine.removeChild(x); });
      var before = true;
      Array.prototype.slice.call(newLine.childNodes).forEach(function (x) {
        if (x === ph) { before = false; return; }
        if (before) oldLine.insertBefore(x, keep); else oldLine.appendChild(x);
      });
      oldLine.className = newLine.className;
      oldLine.setAttribute('aria-level', newLine.getAttribute('aria-level'));
      Array.prototype.slice.call(rowsBox.childNodes).forEach(function (x) { if (x !== oldLine) rowsBox.removeChild(x); });
      before = true;
      Array.prototype.slice.call(out.childNodes).forEach(function (x) {
        if (x === newLine) { before = false; return; }
        if (before) rowsBox.insertBefore(x, oldLine); else rowsBox.appendChild(x);
      });
    }
    function drawTools() {
      var n = count(chosen);
      pencil.classList.toggle('is-on', editing);
      pencil.setAttribute('aria-pressed', editing ? 'true' : 'false');
      editTools.hidden = !editing;
      renameTool.disabled = n !== 1 || !!moving;
      deleteTool.disabled = !n || !!moving;
      mergeTool.disabled = !!moving || !mergeable();   // (two or more of one level)
      addTool.disabled = !!moving || n > 1;
    }
    function ofKind(set, kind) { return Object.keys(set).map(function (k) { return set[k]; }).filter(function (m) { return m.kind === kind; }); }
    /** The Concepts as they would be without what goes; left: those with no keyword left (they go too). */
    function conceptsAfter(set) {
      var kept = [], left = [];
      S.concepts().forEach(function (c) {
        if (set['c|' + fk(c.name)]) return;
        var words = c.words.filter(function (w) { return !set['k|' + fk(c.name) + '|' + fk(w)]; });
        if (words.length) kept.push({ name: c.name, words: words }); else left.push(c.name);
      });
      return { kept: kept, left: left };
    }
    /** What goes, said once (one question for all that are chosen). */
    function confirmDelete(set) {
      var cs = ofKind(set, 'concept'), outs = ofKind(set, 'out').filter(function (m) { return !set['c|' + fk(m.concept)]; }), ks = ofKind(set, 'keyword'), as = ofKind(set, 'alias');
      var left = conceptsAfter(set).left, lines = [];
      function names(list, of) { return list.map(of).join(', '); }
      if (cs.length) lines.push(plural(cs.length, 'Concept') + ' (' + names(cs, function (m) { return m.name; }) + '): ' + (cs.length === 1 ? 'its' : 'their') + ' keywords stay.');
      if (outs.length) lines.push(plural(outs.length, 'keyword') + ' out of ' + (outs.length === 1 ? 'its Concept' : 'their Concepts') + ' (' + names(outs, function (m) { return m.word + ' from ' + m.concept; }) + '): still ' + (outs.length === 1 ? 'a keyword' : 'keywords') + '.');
      if (left.length) lines.push(left.join(', ') + (left.length === 1 ? ' has' : ' have') + ' no keyword left and ' + (left.length === 1 ? 'goes' : 'go') + ' too.');
      if (ks.length) lines.push(plural(ks.length, 'keyword') + ' (' + names(ks, function (m) { return m.word; }) + '): deleted, also from ' + (ks.length === 1 ? 'its' : 'their') + ' papers.');
      if (as.length) lines.push(plural(as.length, 'alias', 'aliases') + ' (' + names(as, function (m) { return m.alias; }) + ').');
      D.dialog({ title: 'Delete?', danger: true, confirm: 'Delete',
        body: h('div.tree-confirm', lines.map(function (t) { return h('p', t); })), onConfirm: guard(function () { applyDelete(set); }) });
    }
    function applyDelete(set) {
      var ks = ofKind(set, 'keyword'), as = ofKind(set, 'alias'), after = conceptsAfter(set);
      var gone = ofKind(set, 'concept').map(function (m) { return m.name; }).concat(after.left);
      var used = gone.filter(function (n) { return conceptUses(n); });
      holdPlace(rowsBox, function () {
        undoable(function () {
          as.forEach(function (m) { S.removeAlias(m.word, m.alias); });
          S.setConcepts(after.kept);
          ks.forEach(function (m) {
            S.aliasesOf(m.word).forEach(function (a) { S.removeAlias(m.word, a); });   // its aliases go with it
            S.retag([m.word], '');
          });
          Object.keys(set).forEach(function (k) { delete chosen[k]; });
          return 'Deleted.' + (used.length ? ' ' + used.map(function (n) { return '@' + n; }).join(', ') + (used.length === 1 ? ' was' : ' were') + ' in your search logic: ' + (used.length === 1 ? 'it matches' : 'they match') + ' nothing now.' : '');
        });
        endRename();
        drawRows();
      });
    }
    /**
     * Typing in a box: where the screen is now is remembered (to come back to when the box goes, unless the person
     * scrolls meanwhile); the screen then moves only as far as the keyboard needs, not to put the box in the middle.
     */
    var watched = null, drawnEditing = false;
    function remember() {
      var sc = scrollerOf(rowsBox);
      returnTo = sc.scrollTop;
      if (watched !== sc) {
        watched = sc;
        ['wheel', 'touchmove'].forEach(function (ev) { sc.addEventListener(ev, function () { if (!sc.tessHold) returnTo = null; }, { passive: true }); });
      }
    }
    function lift(box) {
      var sc = scrollerOf(box);
      endHold(sc);
      function fit() {
        if (!inPage(box) || doc.activeElement !== box) return;
        var page = sc === doc.scrollingElement, top = page ? 0 : sc.getBoundingClientRect().top;
        var vv = root.visualViewport, bottom = Math.min(page ? root.innerHeight : sc.getBoundingClientRect().bottom, vv ? vv.offsetTop + vv.height : root.innerHeight);
        var r = box.getBoundingClientRect(), by = 0;
        if (r.bottom + 12 > bottom) by = r.bottom + 12 - bottom;
        else if (r.top - 8 < top) by = r.top - 8 - top;
        if (Math.abs(by) < 1) return;
        try { sc.scrollBy({ top: by, behavior: 'smooth' }); } catch (e) { sc.scrollTop += by; }
      }
      root.setTimeout(fit, 60);
      root.setTimeout(fit, 380);   // after the keyboard has come up
      if (root.visualViewport) {
        var once = function () { root.visualViewport.removeEventListener('resize', once); root.setTimeout(fit, 60); };
        root.visualViewport.addEventListener('resize', once);
        root.setTimeout(function () { root.visualViewport.removeEventListener('resize', once); }, 1500);
      }
    }
    /** back: a box has gone, the screen goes back to where it was when the box was opened (the keyboard leaving meanwhile). */
    function draw(back, anchor, anchorKey) {
      if (opts.onEditing && editing !== shownEditing) { shownEditing = editing; opts.onEditing(editing); }   // (a Concept's window: its look)
      var typing = doc.activeElement && (doc.activeElement === addInput || doc.activeElement === renameInput || (dropMade && doc.activeElement === dropMade.input)) ? doc.activeElement : null;
      var to = back ? returnTo : null;
      if (back) returnTo = null;
      [addNode, renameNode, dropMade && dropMade.el].forEach(function (x) { if (x && typing && x.contains(typing)) livePart = x; });
      // edit mode on or off, scrolled down: lines come or go at the top of the tree; what is on the screen stays there
      if (!anchor && !only && editing !== drawnEditing && inPage(rowsBox) && scrollerOf(rowsBox).scrollTop > 0) {
        var edge = scrollerOf(rowsBox) === doc.scrollingElement ? 0 : scrollerOf(rowsBox).getBoundingClientRect().top;
        anchor = Array.prototype.filter.call(rowsBox.querySelectorAll('.tree-name'), function (x) { return x.getBoundingClientRect().top >= edge && x.getAttribute('data-key') !== 'none'; })[0] || null;
        anchorKey = anchor ? anchor.getAttribute('data-key') : '';
      }
      drawnEditing = editing;
      var y0 = anchor && inPage(anchor) ? anchor.getBoundingClientRect().top : null;
      holdPlace(rowsBox, drawRows, typeof to === 'number' ? { want: to } : null);
      // a name held: it stays under the finger, though lines came above it (+ Concept); a page too short to scroll
      // that far gets a blank stretch at its end, as long as edit mode lasts
      if (y0 !== null) {
        var now = Array.prototype.filter.call(rowsBox.querySelectorAll('.tree-name'), function (x) { return x.getAttribute('data-key') === anchorKey; })[0];
        var d = now ? now.getBoundingClientRect().top - y0 : 0;
        if (Math.abs(d) >= 1) {
          var sc = scrollerOf(rowsBox), goal = sc.scrollTop + d;
          // (the page too short to scroll that far: a blank stretch at its end, grown until it can)
          for (var k = 0; k < 4 && sc.scrollHeight - sc.clientHeight < goal; k++) {
            var gap = Math.max(0, (sc === doc.scrollingElement ? root.innerHeight : sc.getBoundingClientRect().bottom) - formEl.getBoundingClientRect().bottom);
            formEl.style.paddingBottom = (parseFloat(formEl.style.paddingBottom || '0') + gap + goal - (sc.scrollHeight - sc.clientHeight)) + 'px';
          }
          sc.scrollTop += d;
          if (sc.tessHold) sc.tessHold.want = sc.scrollTop;
        }
      }
      var want = focusNext === 'add' ? addInput : focusNext === 'rename' ? renameInput : focusNext === 'drop' && dropMade ? dropMade.input : null, first = want && want !== typing;
      if (focusNext === 'rename' && want && inPage(want)) { try { want.select(); } catch (e) { /* none */ } }
      focusNext = '';
      var box = want || typing;
      if (!box || !inPage(box)) return;
      // (taken out and put back, the box lost the focus: it has it again, the screen where it was)
      try { box.focus({ preventScroll: true }); } catch (e) { box.focus(); }
      // a box just opened comes above the keyboard; one that is typed in again only when it has left the screen
      if (first || !seen(box)) lift(box);
    }
    // Back: stops moving, puts a box away, then ends edit mode (true: it did one of them)
    treeBack = function () {
      if (!inPage(rowsBox)) return false;
      if (moving) { moving = null; draw(); return true; }
      if (renaming || openAdd || openDrop) { endRename(); closeBoxes(); draw(true); return true; }
      if (editing) { leaveEdit(); draw(); return true; }
      return false;
    };
    // (the bin that stood beside the search box: in the toolbox now)
    Array.prototype.forEach.call(doc.querySelectorAll('.org-sel-tools'), function (old) { if (old.parentNode) old.parentNode.removeChild(old); });
    var body = h('div.tree-body', toolbox, h('div.kw-tree', { role: 'tree', 'aria-label': 'Concepts, keywords and aliases' }, head, rowsBox));
    D.clear(host);
    formEl = h('div.form.org-form.tree-form', findBoxEl, findNone, body);
    host.appendChild(formEl);
    draw();
  }

  function openOrganise(host) {
    var refs = S.all({});
    if (!refs.length) {
      if (!host) { D.toast('Add some papers first.'); return; }
      D.clear(host);
      host.appendChild(h('div.empty', icon('shelf', 40), h('p.empty-text', 'Your keywords come from your papers. Add some papers first, then make Concepts from their keywords here.')));
      return;
    }
    var items = [];   // { p, on, input }
    var list = h('div.org-list');
    var aiRow = h('div.org-ai');
    var cloud = h('div.label-cloud.org-cloud');
    // Concepts: a name for several related keywords (aging pathology: Alzheimer, dementia, brain ageing), usable in the
    // reading logic as one element (@aging pathology); saved at once, not with Apply
    var conceptBox = h('div.org-concepts');
    // A box over the Concepts and one over the keywords: as you type, the chips with those letters stay and the
    // others step aside. A keyword is found by its name or one of its aliases; a Concept by its name only (not by
    // the keywords in it). Chips that are chosen always stay. Nothing typed: all of them.
    function findBox(placeholder, nothing, onType) {
      // (classes of their own: the search box in the ribbon is the view's one .search-input)
      var input = h('input.org-find-input', { type: 'text', inputmode: 'search', placeholder: placeholder, 'aria-label': placeholder,
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' });
      var clear = D.iconButton('close', 'Clear', guard(function () { input.value = ''; clear.hidden = true; onType(); input.focus(); }), 'org-find-clear');
      clear.hidden = true;
      // (fewer chips make the page shorter: the box being typed in stays where it is all the same)
      input.addEventListener('input', guard(function () { clear.hidden = !input.value; holdPlace(input, onType); }));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        else if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; clear.hidden = true; onType(); }
      });
      return { el: h('div.org-find', icon('search', 18), input, clear), none: h('p.org-find-none', { hidden: 'hidden' }, nothing),
        words: function () { return U.fold(input.value).split(' ').filter(function (w) { return w; }); } };
    }
    /** The chips of one cloud that stay for what is typed in its box; what hangs under a chip (its aliases) goes with it. */
    function findIn(box, cloudEl, keepToo) {
      var words = box.words(), chips = 0, shown = 0, last = true;
      Array.prototype.forEach.call(cloudEl ? cloudEl.children : [], function (el) {
        if (el.findNames) {
          chips++;
          last = !words.length || el.classList.contains('is-on') || !!(keepToo && keepToo(el)) || findHit(words, el.findNames);
          if (last) shown++;
          el.hidden = !last;
        } else if (el.classList.contains('org-alias-row')) el.hidden = !last && !el.classList.contains('org-kw-drop');
      });
      box.el.hidden = !chips;
      box.none.hidden = !(chips && !shown);
    }
    var findC = findBox('Find a Concept', 'No Concept has that', function () { findConcepts(); });
    var findK = findBox('Find a keyword or an alias', 'No keyword or alias has that', function () { findKeywords(); });
    function findConcepts() {
      // the Concept whose list is open below stays too
      findIn(findC, conceptBox.querySelector('.concept-cloud'), function (el) { return !!(conceptDrop && conceptDrop.forName && U.fold(conceptDrop.forName) === U.fold(el.findName)); });
    }
    function findKeywords() { findIn(findK, cloud); }
    function drawConcepts() { holdPlace(conceptBox, drawConceptsNow); }
    function drawConceptsNow() {
      D.clear(conceptBox);
      conceptDrop = null;   // drawn afresh: an open Concept list goes with the rest
      var cs = S.concepts();
      var row = h('div.label-cloud.concept-cloud');
      cs.forEach(function (c) {
        var on = choosing && isSelC(c.name);
        var chip = h('button.label-chip.concept-chip', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false', style: '--c:' + labelColour(c.name) },
          h('span.concept-count', String(c.words.length)), h('span.concept-name', c.name));
        chip.findName = c.name;
        chip.findNames = [U.fold(c.name)];
        // tap: its keywords in a list below (or, while choosing, chosen or not); hold: start choosing with it
        holdOrTap(chip, function () { if (!choosing) { choosing = true; selC = [c.name]; redrawChoice(); } }, function () {
          if (choosing) { toggleSelC(c.name); redrawChoice(); return; }
          if (conceptDrop && conceptDrop.forName && U.fold(conceptDrop.forName) === U.fold(c.name)) { closeConceptDrop(); return; }
          openConceptDrop(c.name, c, chip);
        });
        row.appendChild(chip);
      });
      // New Concept: as New keyword, its name typed in place; ticked, the keywords to give it open below in a list
      var addC = inlineAdd('New Concept', 'Concept name', function (v) {
        var n = U.capital(v.replace(/[,@]/g, ' ').replace(/\s+/g, ' ').trim());
        if (S.concepts().some(function (x) { return sameName(x.name, n); })) { D.toast('There is a Concept with that name'); return false; }
        openConceptDrop(n, null);
      }, 'org-new-concept');
      row.appendChild(addC);
      conceptBox.appendChild(row);
      findConcepts();
    }
    /**
     * A chip tapped or held, a list closed, a change made: the screen stays where it is (the chips drawn again do not
     * move it, nor does the page getting shorter, nor the keyboard leaving). See holdPlace.
     */
    function stayPut(fn, opts) { holdPlace(conceptBox, fn, opts); }
    /**
     * A list opened under a chip comes into sight from below, as far as its chip stays on the screen: no jump to the
     * middle, and the chip tapped does not leave.
     */
    function revealUnder(el, chip) {
      root.setTimeout(guard(function () {
        if (!inPage(el)) return;
        var sc = scrollerOf(el), page = sc === doc.scrollingElement;
        var box = page ? { top: 0, bottom: root.innerHeight } : sc.getBoundingClientRect();
        var vv = root.visualViewport, bottom = Math.min(box.bottom, vv ? vv.offsetTop + vv.height : root.innerHeight);
        var bar = doc.querySelector('.org-inline-apply:not([hidden])');   // the bar with Apply covers the end
        if (bar && sc.contains(bar)) bottom = Math.min(bottom, bar.getBoundingClientRect().top);
        var need = el.getBoundingClientRect().bottom + 8 - bottom;
        if (need <= 0) return;
        var room = (chip && inPage(chip) ? chip : el).getBoundingClientRect().top - box.top - 8;
        var by = Math.min(need, Math.max(0, room));
        if (by < 1) return;
        endHold(sc);
        try { sc.scrollBy({ top: by, behavior: 'smooth' }); } catch (e) { sc.scrollTop += by; }
      }), 40);
    }
    /** A chip that does one thing when held (a moment, or a right click) and another when tapped. */
    // A hold redraws the chips, so the finger is then on a new chip: the phone's own long press (contextmenu) and the
    // click when the finger lifts reach that new chip, which knows nothing of the hold. Shared by all the chips, this
    // keeps them from counting it again (it chose the chip, then took it back), until the next press.
    // (pressHeld is reset by the next press anywhere on the page: see the top of this part)
    function holdOrTap(chip, onHold, onTap) {
      var timer = null;
      function hold() { pressHeld = true; stayPut(onHold, { anchor: chip }); }
      chip.addEventListener('pointerdown', function () {
        timer = root.setTimeout(guard(function () {
          timer = null;
          if (root.navigator && root.navigator.vibrate) { try { root.navigator.vibrate(18); } catch (err) { /* none */ } }
          hold();
        }), HOLD_MS);
      });
      function stop() { if (timer) { root.clearTimeout(timer); timer = null; } }
      chip.addEventListener('pointerup', stop);
      chip.addEventListener('pointerleave', stop);
      chip.addEventListener('pointercancel', stop);
      // a right click (or the phone's long press, when the timer has not fired): a hold, once
      chip.addEventListener('contextmenu', guard(function (e) { e.preventDefault(); stop(); if (pressHeld) return; hold(); }));
      // no focus left on a chip that is drawn again (the browser would scroll to where the focus goes)
      chip.addEventListener('mousedown', function (e) { e.preventDefault(); });
      chip.addEventListener('click', guard(function () { if (pressHeld) { pressHeld = false; return; } stayPut(onTap, { anchor: chip }); }));
    }
    /**
     * A Concept's keywords as a list in place, under the Concepts: its keywords first (ticked), then your others; plain
     * rows, close together; at the bottom a box for a keyword not in the list yet (the green tick adds it, ticked).
     * c: the Concept being changed (Save, Delete), or null for a new one named n (Make it).
     */
    var conceptDrop = null;
    /** The list goes; the screen stays where it is, and the chip it hung under stays in sight. */
    function closeConceptDrop() {
      var drop = conceptDrop;
      conceptDrop = null;
      if (!drop || !drop.parentNode) return;
      stayPut(function () { drop.parentNode.removeChild(drop); }, { top: drop.under });
    }
    function openConceptDrop(n, c, anchorChip) {
      closeConceptDrop();
      var made = conceptDropNode(n, c, {
        hold: stayPut,
        close: closeConceptDrop,
        saved: function () { closeConceptDrop(); drawConcepts(); drawCloud(); },
        // a change to apply, as the others
        del: c ? function () { stayPut(function () { closeConceptDrop(); manual({ kind: 'concept-delete', name: c.name }); }); } : null
      });
      conceptDrop = made.el;
      conceptDrop.forName = c ? c.name : null;
      // right under the chip tapped: a full-width row in the chips, so the chips after it move down while it is open
      var at = anchorChip && anchorChip.parentNode ? anchorChip : null;
      conceptDrop.under = at;
      if (at) { conceptDrop.classList.add('is-in-row'); at.parentNode.insertBefore(conceptDrop, at.nextSibling); }
      else conceptBox.appendChild(conceptDrop);
      // a new Concept has no keywords yet: straight to the box that finds them (the keyboard stays up from its name)
      if (!c) made.input.focus(); else revealUnder(conceptDrop, at);
    }
    drawConceptsNow();
    var bar = h('div.org-bar-tools');
    // after a keywords file: start from the file alone (every keyword, Concept and alias not in it removed)
    var fromFile = h('div.org-from-file', { hidden: 'hidden' });
    function drawFromFile() {
      var offs = items.filter(function (it) { return it.p.off; });
      D.clear(fromFile);
      fromFile.hidden = !offs.length;
      if (!offs.length) return;
      var all = offs.every(function (it) { return it.on; });
      fromFile.appendChild(h('button.btn.btn-small.org-replace' + (all ? '.is-on' : ''), { type: 'button', 'aria-pressed': all ? 'true' : 'false', onclick: guard(function () {
        if (all) { offs.forEach(function (it) { it.on = false; it.refresh(); }); count(); return; }
        D.dialog({ title: 'Start from the file?', danger: true, confirm: 'Use only the file',
          body: 'Every keyword, alias and Concept that is not in the file is removed, and each paper keeps only the keywords the file gives it. ' +
            'The changes are ticked here; nothing happens until you apply them.',
          onConfirm: guard(function () { offs.forEach(function (it) { it.on = true; it.refresh(); }); count(); }) });
      }) }, all ? 'Keep what is not in the file' : 'Remove everything not in the file'));
    }
    var tickAll = h('button.btn.btn-quiet.btn-small.org-tick-all', { type: 'button', onclick: guard(function () {
      var all = items.length && items.every(function (it) { return it.on; });
      items.forEach(function (it) { it.on = !all; it.check.checked = !all; if (it.chip) it.refresh(); else it.card.classList.toggle('is-off', all); });
      count();
    }) }, 'Untick all');
    // Clear: the changes shown go, for this visit (nothing is kept: the app's own suggestions are worked out again next time)
    var clearBtn = h('button.btn.btn-quiet.btn-small.org-clear', { type: 'button', onclick: guard(function () {
      items = [];
      D.clear(list);
      drawChanges();
      emptyNote();
      count();
    }) }, 'Clear');
    var apply = h('button.btn.btn-primary.btn-block', { type: 'button', onclick: guard(confirmRun) });
    // the tools first (Add, Delete, Merge, Rename, UK / US, the wand), then the AI models (in the subtab; a screen of its
    // own has them in its top bar), then the Concepts and the keywords (each under its box to find among them) and
    // the changes to apply
    var form = h('div.form.org-form',
      bar,
      host ? h('button.btn.btn-quiet.btn-small.org-ai-models', { type: 'button', onclick: guard(openTagSetup) }, icon('sparkle', 16), 'Setup AI models') : null,
      h('h2.form-section', 'Concepts'), findC.el, findC.none, conceptBox,
      h('h2.form-section', 'Your keywords'), findK.el, findK.none, cloud, aiRow,
      h('h2.form-section.org-changes-head', 'Changes', tickAll, clearBtn), fromFile, list);
    function count() {
      drawFromFile();
      var n = items.filter(function (it) { return it.on; }).length;
      apply.textContent = 'Apply ' + plural(n, 'change');
      apply.disabled = !n;
      apply.hidden = !n;   // nothing to apply: no button (in the subtab, its bar goes too)
      if (apply.parentNode && apply.parentNode.classList.contains('org-inline-apply')) apply.parentNode.hidden = !n;
      tickAll.hidden = !items.length;
      tickAll.textContent = items.length && items.every(function (it) { return it.on; }) ? 'Untick all' : 'Tick all';
      drawChanges();
      drawCloud();
    }
    // the tags as they will be once the ticked changes are applied
    function preview() {
      var names = S.tagCounts().map(function (t) { return t.tag; });
      items.forEach(function (it) {
        if (!it.on) return;
        var c = chosenOf(it), drop = {};
        if (c.kind === 'merge') { c.from.forEach(function (t) { drop[U.fold(t)] = 1; }); names = names.filter(function (t) { return !drop[U.fold(t)]; }); names.push(c.into); }
        else if (c.kind === 'rename') names = names.map(function (t) { return U.fold(t) === U.fold(c.from) ? c.to : t; });
        else if (c.kind === 'delete') names = names.filter(function (t) { return U.fold(t) !== U.fold(c.tag); });
        else if (c.kind === 'new' || c.kind === 'shelve' || c.kind === 'move') names.push(c.kind === 'new' ? c.tag : c.shelf);
      });
      var seen = {};
      return names.filter(function (t) { var k = U.fold(t); if (!k || seen[k]) return false; seen[k] = 1; return true; });
    }
    // hold a keyword or a Concept to start choosing; then Delete (one or more), Merge (two or more of one kind), Rename
    // (one), beside the search box while anything is chosen
    var choosing = false, sel = [], selC = [];
    function isSel(t) { return sel.some(function (x) { return U.fold(x) === U.fold(t); }); }
    function isSelC(n) { return selC.some(function (x) { return U.fold(x) === U.fold(n); }); }
    function toggleSelC(n) { if (isSelC(n)) selC = selC.filter(function (x) { return U.fold(x) !== U.fold(n); }); else selC.push(n); }
    function endChoice() { choosing = false; sel = []; selC = []; }
    function redrawChoice() { drawConcepts(); drawCloud(); }
    // a keyword tapped: a list in place under it, as a Concept's. Above a line, the Concepts it is in (ticked; your
    // others come once three letters are typed in its box); below, its aliases (other names looked for with it, AD for
    // Alzheimer's disease; papers and chips show it only), and a box that adds one. Nothing changes until Save.
    var openAlias = null, kwEdit = null;
    function aliasRow(t) {
      if (!kwEdit || U.fold(kwEdit.name) !== U.fold(t)) {
        kwEdit = { name: t, inC: S.concepts().filter(function (c) { return c.words.some(function (w) { return U.fold(w) === U.fold(t); }); }).map(function (c) { return c.name; }),
          aliases: S.aliasesOf(t), q: '' };
        kwEdit.mine = kwEdit.inC.slice();   // listed whatever is typed (ticked, or ticked once)
      }
      var st = kwEdit;
      function inC(n) { return st.inC.some(function (x) { return U.fold(x) === U.fold(n); }); }
      // the Concepts
      var rows = h('div.concept-drop-list', { role: 'group', 'aria-label': 'Concepts with ' + t });
      var hint = h('p.concept-drop-hint');
      S.concepts().forEach(function (c) {
        var box = h('input', { type: 'checkbox' });
        box.checked = inC(c.name);
        var r = h('label.concept-drop-row', box, h('span.concept-drop-word', c.name));
        r.cname = c.name;
        box.addEventListener('change', function () {
          if (box.checked) { if (!inC(c.name)) st.inC.push(c.name); if (st.mine.indexOf(c.name) < 0) st.mine.push(c.name); }
          else st.inC = st.inC.filter(function (x) { return U.fold(x) !== U.fold(c.name); });
        });
        rows.appendChild(r);
      });
      var find = h('input.input.org-chip-edit.kw-drop-find', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search',
        placeholder: 'Find a Concept', 'aria-label': 'Find a Concept for ' + t });
      find.value = st.q;
      function filterRows() {
        st.q = find.value;
        var words = U.fold(find.value).split(' ').filter(function (w) { return w; });
        var enough = words.join(' ').length >= 3, found = 0;
        Array.prototype.forEach.call(rows.querySelectorAll('.concept-drop-row'), function (x) {
          var mine = st.mine.indexOf(x.cname) >= 0 || x.querySelector('input').checked;
          var hit = enough && findHit(words, [U.fold(x.cname)]);
          if (hit) found++;
          x.hidden = !(mine || hit);
        });
        hint.textContent = !S.concepts().length ? 'No Concepts yet.' : !enough || found ? '' : 'No Concept has that.';
        hint.hidden = !hint.textContent;
      }
      find.addEventListener('input', filterRows);
      find.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); find.blur(); } else if (e.key === 'Escape') { find.value = ''; filterRows(); find.blur(); } });
      filterRows();
      // the aliases
      var list = h('div.org-alias-list');
      function drawAliases() {
        D.clear(list);
        st.aliases.forEach(function (a) {
          list.appendChild(h('span.org-alias', a, h('button.org-alias-x', { type: 'button', 'aria-label': 'Forget the alias ' + a, onclick: guard(function () {
            st.aliases = st.aliases.filter(function (x) { return x !== a; }); drawAliases();
          }) }, icon('close', 12))));
        });
      }
      drawAliases();
      var aliasBox = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done',
        placeholder: 'New alias', 'aria-label': 'A new alias for ' + t });
      function addAlias() {
        var v = aliasBox.value.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
        if (!v) { aliasBox.focus(); return; }
        if (sameName(v, t)) { D.toast('That is the keyword itself'); return; }
        if (st.aliases.some(function (x) { return sameName(x, v); })) { D.toast('Already an alias'); return; }
        st.aliases.push(v); aliasBox.value = ''; drawAliases(); aliasBox.focus();
      }
      var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': 'Add this alias', title: 'Add' }, icon('check', 18));
      var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Clear', title: 'Clear' }, icon('close', 18));
      [ok, no].forEach(function (x) { x.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
      ok.addEventListener('click', guard(addAlias));
      no.addEventListener('click', function () { aliasBox.value = ''; aliasBox.blur(); });
      aliasBox.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); guard(addAlias)(); } else if (e.key === 'Escape') { aliasBox.value = ''; aliasBox.blur(); } });
      aliasBox.addEventListener('focus', function () { keepAboveKeyboard(aliasBox); });
      function close() { stayPut(function () { kwEdit = null; openAlias = null; drawCloud(); }); }
      var save = h('button.btn.btn-primary.btn-small', { type: 'button', onclick: guard(function () {
        stayPut(function () {
          // the Concepts: this keyword in the ticked ones, out of the others
          var list2 = S.concepts().map(function (c) {
            var had = c.words.some(function (w) { return U.fold(w) === U.fold(t); }), want = inC(c.name);
            if (had === want) return c;
            return { name: c.name, words: want ? c.words.concat([t]) : c.words.filter(function (w) { return U.fold(w) !== U.fold(t); }) };
          }).filter(function (c) { return c.words.length; });
          S.setConcepts(list2);
          // the aliases: those taken away forgotten, the new ones kept (a keyword of yours made an alias: its papers get this one)
          var before = S.aliasesOf(t);
          before.forEach(function (a) { if (st.aliases.indexOf(a) < 0) S.removeAlias(t, a); });
          var added = st.aliases.filter(function (a) { return before.indexOf(a) < 0; }).map(function (v) { return preview().filter(function (x) { return U.fold(x) === U.fold(v); })[0] || v; });
          if (added.length) S.addAliases(t, added);
          if (added.length || before.length !== st.aliases.length) refreshLibrary(false);
          kwEdit = null; openAlias = null;
          drawConcepts(); drawCloud();
        });
        D.toast('Keyword ' + t + ' saved');
      }) }, 'Save');
      var row = h('div.org-alias-row.org-concept-drop.org-kw-drop', { style: '--c:' + labelColour(t) },
        h('p.concept-panel-head', 'In Concepts'), rows, hint,
        h('span.org-kw-new.concept-drop-add', find),
        h('hr.kw-drop-sep'),
        h('p.concept-panel-head', 'Aliases of ', h('b', t)), list,
        h('span.org-kw-new.concept-drop-add', aliasBox, ok, no),
        h('div.org-drop-buttons', h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(close) }, 'Cancel'), save));
      return row;
    }
    function drawCloud() { holdPlace(cloud, drawCloudNow); }
    function drawCloudNow() {
      D.clear(cloud);
      var now = preview();
      sel = sel.filter(function (t) { return now.some(function (x) { return U.fold(x) === U.fold(t); }); });
      selC = selC.filter(function (n) { return S.concepts().some(function (c) { return U.fold(c.name) === U.fold(n); }); });
      if (choosing && !sel.length && !selC.length) { choosing = false; drawConcepts(); }
      cloud.classList.toggle('is-choosing', choosing);
      // the keywords in at least one Concept first, then a line, then those in none
      var inSome = {};
      S.concepts().forEach(function (c) { inSome[U.fold(c.name)] = 1; c.words.forEach(function (w) { inSome[U.fold(w)] = 1; }); });
      // (a keyword spelled as a Concept is that Concept: its chip is the Concept's, above)
      var named = {};
      S.concepts().forEach(function (c) { named[U.fold(c.name)] = 1; });
      now = now.filter(function (t) { return !named[U.fold(t)] || sel.some(function (x) { return U.fold(x) === U.fold(t); }); });
      var withC = now.filter(function (t) { return inSome[U.fold(t)]; }), without = now.filter(function (t) { return !inSome[U.fold(t)]; });
      now = withC.concat(without);
      now.forEach(function (t, i) {
        if (i === withC.length && withC.length && without.length) cloud.appendChild(h('div.org-kw-sep', { role: 'separator', 'aria-label': 'Keywords in no Concept below' }));
        var on = choosing && isSel(t);
        var chip = h('button.label-chip', { type: 'button', 'class': on ? 'is-on' : '', 'aria-pressed': on ? 'true' : 'false', style: '--c:' + labelColour(t) }, t);
        chip.findNames = withAliases([t]);
        // hold: start choosing with it (then a tap chooses or leaves one); tap: its Concepts and aliases in a list under it
        holdOrTap(chip, function () {
          if (choosing) { if (isSel(t)) sel = sel.filter(function (x) { return U.fold(x) !== U.fold(t); }); else sel.push(t); }
          else { choosing = true; sel = [t]; }
          kwEdit = null; openAlias = null;
          drawCloud();
          if (!sel.length && selC.length) drawConcepts();
        }, function () {
          if (choosing) {
            if (isSel(t)) sel = sel.filter(function (x) { return U.fold(x) !== U.fold(t); }); else sel.push(t);
            drawCloud();
            if (!sel.length && selC.length) drawConcepts();
            return;
          }
          if (openAlias && U.fold(openAlias) === U.fold(t)) { kwEdit = null; openAlias = null; } else { kwEdit = null; openAlias = t; }
          drawCloud();
          var d = cloud.querySelector('.org-kw-drop');
          if (d) revealUnder(d, chip);
        });
        cloud.appendChild(chip);
        // its Concepts and aliases open in a row under it
        if (openAlias && U.fold(openAlias) === U.fold(t)) cloud.appendChild(aliasRow(t));
      });
      // a new keyword: typed in place, at the end of the keywords (the tick or Enter keeps it, the cross or Esc leaves it)
      var addK = inlineAdd('New keyword', 'New keyword', function (v) {
        var twin = preview().filter(function (x) { return sameName(x, v); })[0];
        if (twin) { D.toast(U.fold(twin) === U.fold(v) ? 'There is a keyword with that name' : 'There is a keyword with that name: ' + twin); return false; }
        manual({ kind: 'new', tag: v });
      }, 'org-new-kw');
      cloud.appendChild(addK);
      findKeywords();
      drawBar();
      drawChoiceTools();
    }
    // Delete, Merge and Rename, in colour beside the search box, only while one or more keywords or Concepts are chosen
    var choiceTools = h('span.org-sel-tools', { hidden: 'hidden' });
    (function () {
      Array.prototype.forEach.call(doc.querySelectorAll('.org-sel-tools'), function (old) { if (old !== choiceTools && old.parentNode) old.parentNode.removeChild(old); });
      var v = host && host.closest('.view');
      var menu = v && v.querySelector('.ribbon .ribbon-menu');
      if (menu) menu.parentNode.insertBefore(choiceTools, menu);
    })();
    function drawChoiceTools() {
      D.clear(choiceTools);
      var any = choosing && (sel.length || selC.length);
      choiceTools.hidden = !any || !choiceTools.isConnected;
      if (!any) return;
      var counts = {};
      S.tagCounts().forEach(function (t) { counts[U.fold(t.tag)] = t.count; });
      function tool(label, ic, enabled, fn, cls) {
        return h('button.org-sel-tool', { type: 'button', 'class': cls + (enabled ? '' : ' is-frozen'), disabled: enabled ? null : 'disabled', 'aria-label': label, title: label, onclick: guard(fn) }, icon(ic, 20));
      }
      var kws = sel.slice(), cns = selC.slice();
      choiceTools.appendChild(tool('Delete', 'trash', true, function () {
        endChoice();
        kws.forEach(function (t) { manual({ kind: 'delete', tag: t }); });
        cns.forEach(function (n) { manual({ kind: 'concept-delete', name: n }); });
        redrawChoice();
      }, 'is-delete'));
      choiceTools.appendChild(tool('Merge', 'merge', (kws.length >= 2 && !cns.length) || (cns.length >= 2 && !kws.length), function () {
        if (kws.length) {
          var group = kws.sort(function (a, b) { return (counts[U.fold(b)] || 0) - (counts[U.fold(a)] || 0); });
          mainDialog(group, function (v) { endChoice(); manual({ kind: 'merge', from: group, into: v }); redrawChoice(); });
        } else {
          nameDialog('Merge Concepts', 'Merging ' + quoteList(cns) + ' into one Concept named:', cns[0], 'Merge', function (v) { endChoice(); manual({ kind: 'concept-merge', from: cns, into: v }); redrawChoice(); });
        }
      }, 'is-merge'));
      if (kws.length === 1 && !cns.length) choiceTools.appendChild(tool('Aliases', 'hash', true, function () {
        var t = kws[0];
        endChoice(); openAlias = t; redrawChoice(); drawCloud();
      }, 'is-alias'));
      choiceTools.appendChild(tool('Rename', 'edit', kws.length + cns.length === 1, function () {
        if (kws.length) {
          var from = kws[0];
          nameDialog('Rename keyword', 'Renaming \u201c' + from + '\u201d to:', from, 'Rename', function (v) {
            if (v === from) return;
            var into = preview().filter(function (x) { return U.fold(x) === U.fold(v) && U.fold(x) !== U.fold(from); })[0];
            endChoice();
            if (into) manual({ kind: 'merge', from: [from], into: into }); else manual({ kind: 'rename', from: from, to: v });
            redrawChoice();
          });
        } else {
          var cf = cns[0];
          nameDialog('Rename Concept', 'Renaming the Concept \u201c' + cf + '\u201d to:', cf, 'Rename', function (v) {
            if (v === cf) return;
            if (S.concepts().some(function (x) { return sameName(x.name, v) && U.fold(x.name) !== U.fold(cf); })) { D.toast('There is a Concept with that name'); return; }
            endChoice(); manual({ kind: 'concept-rename', from: cf, to: v }); redrawChoice();
          });
        }
      }, 'is-rename'));
    }
    // one small window for a new tag, a merge and a rename: a line saying what happens, a name, and the button
    function nameDialog(title, lead, start, confirmLabel, done) {
      var input = h('input.input.org-dialog-input', { type: 'text', 'aria-label': title, autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Keyword name' });
      input.value = start || '';
      // in place: the tools' bar shows the line, the box and its tick and cross while the name is typed
      if (bar && bar.isConnected && !bar.hidden) {
        var ok = h('button.org-kw-ok', { type: 'button', 'aria-label': confirmLabel }, icon('check', 18));
        var no = h('button.org-kw-no', { type: 'button', 'aria-label': 'Cancel' }, icon('close', 18));
        [ok, no].forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); });
        var row = h('div.org-name-row', lead ? h('p.org-dialog-lead', lead) : null, h('span.org-kw-new.org-name-box', input, ok, no));
        bar.classList.add('is-naming');
        bar.appendChild(row);
        var finish = function (v) { if (row.parentNode) row.parentNode.removeChild(row); bar.classList.remove('is-naming'); input.blur(); if (v) done(v); };
        ok.addEventListener('click', guard(function () { finish(input.value.replace(/\s+/g, ' ').trim()); }));
        no.addEventListener('click', function () { finish(''); });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); guard(function () { finish(input.value.replace(/\s+/g, ' ').trim()); })(); }
          else if (e.key === 'Escape') finish('');
        });
        root.setTimeout(function () { input.focus(); input.select(); }, 60);
        return;
      }
      var entry = D.dialog({ title: title, confirm: confirmLabel,
        body: h('div', lead ? h('p.org-dialog-lead', lead) : null, input),
        onConfirm: guard(function () {
          var v = input.value.replace(/\s+/g, ' ').trim();
          if (v) done(v);
        }) });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = entry && entry.el ? entry.el.querySelector('.dialog .btn-primary') : null; if (b) b.click(); else { var x = document.querySelector('.dialog .btn-primary'); if (x) x.click(); } } });
      root.setTimeout(function () { input.focus(); input.select(); }, 60);
    }
    /** Merging keywords: which one is the main keyword; the others become its aliases (nothing is forgotten). */
    function mainDialog(group, done) {
      var pick = group[0], box = h('div.org-main-pick', { role: 'radiogroup', 'aria-label': 'Main keyword' });
      group.forEach(function (t, i) {
        var r = h('input', { type: 'radio', name: 'org-main', value: t });
        r.checked = i === 0;
        r.addEventListener('change', function () { if (r.checked) pick = t; });
        var n = 0;
        S.tagCounts().forEach(function (x) { if (U.fold(x.tag) === U.fold(t)) n = x.count; });
        box.appendChild(h('label.org-main-row', r, h('span', t), n ? h('span.org-main-n', plural(n, 'paper')) : null));
      });
      D.dialog({ title: 'Merge keywords', confirm: 'Merge',
        body: h('div', h('p.org-dialog-lead', 'Which is the main keyword? The others become its aliases: papers and chips show the main one, and the aliases are still looked for in titles and abstracts.'), box),
        onConfirm: guard(function () { done(pick); }) });
    }
    function quoteList(list) { return list.map(function (t) { return '\u201c' + t + '\u201d'; }).join(', ').replace(/, ([^,]*)$/, ' and $1'); }
    function drawBar() {
      D.clear(bar);
      var counts = {};
      S.tagCounts().forEach(function (t) { counts[U.fold(t.tag)] = t.count; });
      function tool(label, ic, enabled, fn, cls) {
        return h('button.org-tool', { type: 'button', 'class': (cls || '') + (enabled ? '' : ' is-frozen'), disabled: enabled ? null : 'disabled', 'aria-label': label, onclick: guard(fn) },
          icon(ic, 15), h('span.org-tool-label', label));
      }
      // British or American spelling for the chosen keywords: each becomes a rename (or a merge, if the other spelling exists)
      bar.appendChild(tool('UK / US', 'globe', choosing && sel.length >= 1, function () {
        var list = sel.slice();
        function to(way) {
          endChoice();
          var n = 0;
          list.forEach(function (from) {
            var v = TESS.logic.spellAs(from, way);
            if (v === from) return;
            n++;
            var into = preview().filter(function (x) { return U.fold(x) === U.fold(v) && U.fold(x) !== U.fold(from); })[0];
            if (into) manual({ kind: 'merge', from: [from], into: into }); else manual({ kind: 'rename', from: from, to: v });
          });
          if (!n) { drawCloud(); D.toast('Already spelled that way'); }
        }
        D.actionSheet(plural(list.length, 'keyword'), [
          { icon: 'edit', label: 'British spelling', hint: 'ageing, tumour, organise, haemorrhage', action: guard(function () { to('uk'); }) },
          { icon: 'edit', label: 'American spelling', hint: 'aging, tumor, organize, hemorrhage', action: guard(function () { to('us'); }) }
        ]);
      }));
      // the keywords file: keywords, aliases and Concepts as plain lines, to read or change elsewhere (an AI) and bring back
      bar.appendChild(tool('Export', 'share', true, exportVocab, 'is-export'));
      bar.appendChild(tool('Import', 'import', true, function () { bridge.pickImport(); }, 'is-import'));
      var wand = tool('Organise', 'wand', true, askAi, 'is-ai');   // the wand, labelled as the other tools
      wand.setAttribute('aria-label', 'Organise with AI');
      bar.appendChild(wand);
    }
    function manual(p) { p.why = 'Your change'; p.papers = p.papers || 0; p.manual = true; add(p); }
    function quote(t) { return '\u201c' + t + '\u201d'; }
    // the AI's proposals: coloured chips, all on; tap one to switch it off (or on again), hold it to change the name in place
    // (aiChips is made with the screen, above)
    // a change's icon, as on the tools you use by hand: Add, Delete, Merge, Rename, and an arrow for a move
    var KIND_ICON = { merge: 'merge', rename: 'edit', 'delete': 'trash', 'new': 'plus', shelve: 'plus', move: 'next', untag: 'close',
      concept: 'hash', 'concept-rename': 'edit', 'concept-merge': 'merge', 'concept-delete': 'trash', 'concept-move': 'next', alias: 'hash' };
    function kindIcon(p) { return icon(KIND_ICON[p.kind] || 'plus', 13); }
    // a change to papers names them: the first title (shortened), and how many more
    function onPapers(p) {
      var t = (p.titles || []).filter(Boolean);
      if (!t.length) return '';
      var first = t[0].length > 70 ? t[0].slice(0, 68).replace(/\s+\S*$/, '') + '\u2026' : t[0];
      return ': \u201c' + first + '\u201d' + (t.length > 1 ? ' and ' + (t.length - 1) + ' more' : '');
    }
    function chipText(p, name) {
      if (p.kind === 'merge' || p.kind === 'concept-merge') return p.from.join(' + ') + ' \u2192 ' + name;
      if (p.kind === 'rename') return p.from + ' \u2192 ' + name;
      if (p.kind === 'delete') return p.tag;
      if (p.kind === 'alias') return p.tag + (p.add.length ? ' +' + p.add.join(', +') : '') + (p.drop.length ? ' \u2212' + p.drop.join(', \u2212') : '');
      if (p.kind === 'untag') return p.tag + ' \u00b7 ' + plural(p.papers, 'paper') + onPapers(p);
      if (p.kind === 'concept-delete') return p.name;
      if (p.kind === 'concept-move') return p.word + ': ' + p.from + ' \u2192 ' + p.to;
      if (p.kind === 'concept-rename') return p.from + ' \u2192 ' + name;
      if (p.kind === 'concept') return (p.was && U.fold(p.was) !== U.fold(name) ? p.was + ' \u2192 ' : '') + name +
        (p.add && p.add.length ? ' +' + p.add.length : '') + (p.drop && p.drop.length ? ' \u2212' + p.drop.length : '');
      if (p.kind === 'shelve' || p.kind === 'move') return name + (p.papers ? ' \u00b7 ' + plural(p.papers, 'paper') : '') + onPapers(p);
      return name + (p.papers ? ' \u00b7 ' + p.papers : '');
    }
    // what a change does, in rows under its chip: the papers by full title, the keywords a Concept gets or loses ...
    function changeDetail(p, name) {
      var out = [];
      function rows(head, list, cls) {
        if (!list || !list.length) return;
        out.push(h('p.org-detail-head', head));
        out.push(h('ul.org-detail-rows' + (cls ? '.' + cls : ''), list.map(function (x) { return h('li', x); })));
      }
      var counts = {};
      S.tagCounts().forEach(function (t) { counts[U.fold(t.tag)] = t.count; });
      function withCount(t) { var n = counts[U.fold(t)] || 0; return t + (n ? ' (' + plural(n, 'paper') + ')' : ''); }
      function titlesWith(tag) {
        return refs.filter(function (r) { return (r.tags || []).some(function (t) { return U.fold(t) === U.fold(tag); }); }).map(function (r) { return r.title || 'Untitled'; });
      }
      function conceptWords(n) { var c = S.concepts().filter(function (x) { return U.fold(x.name) === U.fold(n); })[0]; return c ? c.words || [] : []; }
      var k = p.kind;
      if (k === 'merge') {
        rows('Joined into ' + name, p.from.map(withCount));
        rows('Kept as aliases of ' + name, p.from.filter(function (t) { return U.fold(t) !== U.fold(name); }));
        rows('Papers', U.uniq([].concat.apply([], p.from.map(titlesWith))));
      }
      else if (k === 'rename') { out.push(h('p.org-detail-head', p.from + ' becomes ' + name)); rows('Papers', titlesWith(p.from)); }
      else if (k === 'delete') rows('Taken off these papers', titlesWith(p.tag));
      else if (k === 'alias') {
        rows('Aliases added to ' + p.tag, p.add, 'is-add');
        rows('Aliases forgotten', p.drop, 'is-drop');
        var joined = p.add.filter(function (a) { return titlesWith(a).length; });
        if (joined.length) rows('Keywords of yours that become aliases (their papers get ' + p.tag + ')', joined.map(withCount));
      }
      else if (k === 'untag') rows('Taken off these papers', p.titles);
      else if (k === 'shelve' || k === 'move' || k === 'new') rows((k === 'move' ? 'Moved to ' : 'Given to ') + name, p.titles || (p.ids || []).map(function (id) { var r = S.get(id); return r ? r.title : ''; }).filter(Boolean));
      else if (k === 'concept') {
        rows('Keywords added', p.add, 'is-add');
        rows('Keywords taken out', p.drop, 'is-drop');
        rows('Its keywords then', p.words);
      } else if (k === 'concept-merge') { p.from.forEach(function (n) { rows(n, conceptWords(n)); }); rows('Its keywords then', p.words); }
      else if (k === 'concept-rename') { out.push(h('p.org-detail-head', p.from + ' becomes ' + name)); rows('Its keywords', conceptWords(p.from)); }
      else if (k === 'concept-delete') rows('Its keywords (they stay as keywords)', conceptWords(p.name));
      else if (k === 'concept-move') out.push(h('p.org-detail-head', p.word + ' leaves ' + p.from + ' and joins ' + p.to));
      if (p.why) out.push(h('p.org-detail-why', p.why));
      if (!fixedName(p)) out.push(h('p.org-detail-why', 'Hold the chip to change the name.'));
      return out;
    }
    // changes with no new name to edit: a keyword or Concept removed, a keyword moved
    function fixedName(p) { return p.kind === 'alias' || p.kind === 'delete' || p.kind === 'untag' || p.kind === 'concept-delete' || p.kind === 'concept-move'; }
    function addChip(p) {
      var it = { p: p, on: true, chip: true };
      var target = p.kind === 'merge' || p.kind === 'concept-merge' ? p.into : p.kind === 'rename' || p.kind === 'concept-rename' ? p.to
        : p.kind === 'concept' ? p.name : p.kind === 'new' ? p.tag : p.shelf || '';
      it.input = h('input', { type: 'hidden' });
      it.input.value = target;
      var label = h('span.org-chip-text');
      var chip = h('button.label-chip.org-chip.is-on', { type: 'button', 'aria-pressed': 'true' }, kindIcon(p), label);
      function paint() {
        label.textContent = chipText(p, it.input.value);
        chip.style.setProperty('--c', labelColour(it.input.value || p.tag || p.name || p.word || ''));
        chip.classList.toggle('is-on', it.on);
        chip.classList.toggle('is-delete', p.kind === 'delete' || p.kind === 'untag' || p.kind === 'concept-delete');
        chip.setAttribute('aria-pressed', it.on ? 'true' : 'false');
      }
      it.refresh = paint;
      // hold (or double-click with a mouse): the chip becomes a text box with the name; Enter or leaving it keeps the change
      function edit() {
        if (fixedName(p)) return;
        var box = h('input.input.org-chip-edit', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Keyword name' });
        box.value = it.input.value;
        box.style.width = Math.max(8, box.value.length + 2) + 'ch';
        chip.parentNode.replaceChild(box, chip);
        box.focus(); box.select();
        keepAboveKeyboard(box);
        var done = false;
        function finish(keep) {
          if (done) return; done = true;
          var v = box.value.replace(/\s+/g, ' ').trim();
          if (keep && v) { it.input.value = v; it.on = true; }
          if (box.parentNode) box.parentNode.replaceChild(chip, box);
          paint(); count();
        }
        box.addEventListener('input', function () { box.style.width = Math.max(8, box.value.length + 2) + 'ch'; });
        box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false); });
        box.addEventListener('blur', function () { finish(true); });
      }
      var timer = null, held = false;
      chip.addEventListener('pointerdown', function () { held = false; timer = root.setTimeout(function () { held = true; edit(); }, 520); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { chip.addEventListener(n, function () { root.clearTimeout(timer); }); });
      chip.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!held) { root.clearTimeout(timer); edit(); } });
      chip.addEventListener('dblclick', function (e) { e.preventDefault(); edit(); });
      // the tick box on the left switches the change on or off; a tap on the chip opens what it does, in rows
      var tick = h('input.org-change-tick', { type: 'checkbox', 'aria-label': 'Apply this change' });
      tick.checked = it.on;
      tick.addEventListener('change', function () { it.on = tick.checked; paint(); count(); });
      var detail = null;
      chip.setAttribute('aria-expanded', 'false');
      chip.addEventListener('click', function (e) {
        if (held) { e.preventDefault(); held = false; return; }
        if (detail) { detail.parentNode.removeChild(detail); detail = null; wrap.classList.remove('is-open'); chip.setAttribute('aria-expanded', 'false'); return; }
        detail = h('div.org-change-detail', changeDetail(p, it.input.value));
        wrap.appendChild(detail);
        wrap.classList.add('is-open');
        chip.setAttribute('aria-expanded', 'true');
      });
      var wrap = h('span.org-change', tick, chip);
      var basePaint = paint;
      paint = function () { basePaint(); tick.checked = it.on; wrap.classList.toggle('is-off', !it.on); };
      it.refresh = paint;
      paint();
      it.card = wrap;
      it.check = tick;
      items.push(it);
      count();
      return it;
    }
    // what each change does, for its group in the list (and in the confirmation)
    function groupOf(p) {
      var k = p.kind;
      if (k === 'merge') return 'Merge keywords';
      if (k === 'rename') return 'Rename keywords';
      if (k === 'delete') return 'Remove keywords';
      if (k === 'alias') return 'Aliases';
      if (k === 'new') return 'Create keywords';
      if (k === 'shelve') return 'Add keywords to papers';
      if (k === 'move') return 'Move papers to keywords';
      if (k === 'concept-rename') return 'Rename Concepts';
      if (k === 'concept') return p.was ? 'Revise Concepts' : 'Create Concepts';
      if (k === 'untag') return 'Remove keywords from papers';
      if (k === 'concept-merge') return 'Merge Concepts';
      if (k === 'concept-delete') return 'Remove Concepts';
      if (k === 'concept-move') return 'Move keywords between Concepts';
      return 'Other changes';
    }
    var GROUP_ORDER = ['Aliases', 'Merge keywords', 'Rename keywords', 'Remove keywords', 'Create keywords', 'Add keywords to papers', 'Remove keywords from papers', 'Move papers to keywords',
      'Create Concepts', 'Revise Concepts', 'Rename Concepts', 'Merge Concepts', 'Move keywords between Concepts', 'Remove Concepts', 'Other changes'];
    // the changes, yours and the AI's, as chips in groups (as in the confirmation): tap a chip to switch it off or on,
    // hold it to change the name; each group switched all on or all off at once
    function drawChanges() {
      if (list.querySelector('.org-chip-edit')) return;   // a name being typed: drawn again when it is done
      D.clear(list);
      if (!items.length) { emptyNote(); return; }
      var groups = [], byName = {};
      items.forEach(function (it) {
        var g = groupOf(it.p);
        if (!byName[g]) { byName[g] = { name: g, list: [] }; groups.push(byName[g]); }
        byName[g].list.push(it);
      });
      groups.sort(function (a, b) { return GROUP_ORDER.indexOf(a.name) - GROUP_ORDER.indexOf(b.name); });
      groups.forEach(function (g) {
        var on = g.list.filter(function (it) { return it.on; }).length;
        var toggle = h('button.inline-link.org-group-all', { type: 'button', onclick: guard(function () {
          var all = g.list.every(function (it) { return it.on; });
          g.list.forEach(function (it) { it.on = !all; if (it.refresh) it.refresh(); });
          count();
        }) }, on === g.list.length ? 'None' : 'All');
        list.appendChild(h('section.org-group',
          h('div.org-group-head', h('b', g.name), h('span.org-group-count', on + ' of ' + g.list.length), toggle),
          h('div.label-cloud.org-group-chips.org-ai-chips', g.list.map(function (it) { return it.card; }))));
      });
    }
    function add(p) {
      return addChip(p);
    }
    // the app's own suggestions: worked out from your keywords and papers each time (spellings, keywords on the same
    // papers, untidy names, papers without keywords)
    var local = G.propose(refs);
    local.forEach(add);
    function emptyNote() {
      if (!items.length && !list.querySelector('.org-empty')) list.appendChild(h('p.org-empty', 'No changes yet. Your keywords look tidy: no spellings to merge and nothing for the papers without keywords.'));
    }
    // AI proposals, when a service is set up: small steps, with progress, a running log and a time estimate
    if (T.configured()) {
      emptyNote();
    } else {
      emptyNote();
    }
    // the wand in the tools: asks first, then AI proposes deletes, merges, renames and new tags as tick boxes
    var aiStarted = false;
    function askAi() {
      if (!T.configured()) {
        D.dialog({ title: 'Organise keywords with AI?', body: 'AI is not set up yet. Add a key for a free online service; then it proposes deletes, merges, renames and new keywords for you to choose.',
          confirm: 'Set up AI', onConfirm: guard(openTagSetup) });
        return;
      }
      if (aiStarted) { D.toast('AI is already working on it'); return; }
      if (!G.steps(refs, local, 10, undefined, S.concepts()).length) { D.toast('Nothing for the AI to look at yet'); return; }
      // the instructions the AI gets, to read and revise (kept for next time); and whether to read every full text
      var guide = h('textarea.input.ai-guide', { rows: '9', 'aria-label': 'Instructions for the AI', spellcheck: 'true' });
      guide.value = S.getMeta('ai_organise_guide', '') || G.DEFAULT_GUIDE;
      // your edits kept on this phone as you type; Reset to default puts the default back and forgets them
      function keepGuide() { var g = guide.value.trim(); S.setMeta('ai_organise_guide', !g || g === G.DEFAULT_GUIDE ? '' : g); }
      guide.addEventListener('input', keepGuide);
      var reset = h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: function () { guide.value = G.DEFAULT_GUIDE; keepGuide(); } }, 'Reset to default');
      var pdfs = refs.filter(function (r) { return r.pdf; }).length;
      var full = h('input', { type: 'checkbox', 'aria-label': 'Read every full text' });
      full.checked = S.getMeta('ai_organise_fulltext', '') === '1';
      if (!pdfs) full.disabled = true;
      var extra = h('div.ai-guide-box',
        h('div.ai-guide-head', h('span.field-label', 'Instructions for the AI'), reset),
        guide,
        h('p.help-note.note-line.flush', 'Tesseract adds your keywords, Concepts and papers after this, and the answer format it reads back.'),
        h('label.ai-fulltext', full, h('span', h('span.ai-fulltext-title', 'Read every full text: 10 new keywords per paper'),
          h('span.ai-fulltext-sub', pdfs ? 'One more request for ' + (pdfs === 1 ? 'the paper' : 'each of the ' + pdfs + ' papers') + ' with a PDF (slower; the whole PDF with Claude and Gemini, its first pages with the other services).' : 'None of your papers has a PDF yet.'))));
      chooseAi('Organise keywords with AI?', 'Organise',
        'The AI reads your keywords, your Concepts and the papers\u2019 titles and abstracts; it revises and adds Concepts (other spellings, wordings and closely related keywords, and better names), and proposes merges, renames (capitals, spelling, punctuation, hyphens), deletes, and ' +
          '10 keywords for each paper, at least 5 of them new. Each comes as a coloured chip, switched on: tap one to switch it off, hold it to change the name. Nothing changes until you apply.',
        function () {
          if (aiStarted) return;
          var g = guide.value.trim();
          S.setMeta('ai_organise_guide', !g || g === G.DEFAULT_GUIDE ? '' : g);
          S.setMeta('ai_organise_fulltext', full.checked ? '1' : '');
          var plan = G.steps(refs, local, 10, undefined, S.concepts(), { guide: g, fullText: full.checked && pdfs > 0 });
          aiStarted = true; runAi(plan, T.chain().map(function (p) { return p.name; }).join(', ').replace(/, ([^,]*)$/, ' and $1'));
        }, extra, true);
    }
    function clock(ms) {
      var t = Math.max(0, Math.round(ms / 1000));
      return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
    }
    function runAi(plan, who) {
      var started = Date.now(), done = 0, found = 0, stopping = false, timer = null, finished = false;
      var shelfCards = {};   // AI shelve proposals by shelf, so batches add to one card
      var bar = h('span', { style: 'width:0%' });
      var barBox = h('div.local-bar.org-bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(plan.length), 'aria-valuenow': '0' }, bar);
      var status = h('p.org-status');
      var timing = h('p.org-timing');
      var log = h('ul.org-log');
      var stop = h('button.btn.btn-quiet.btn-small', { type: 'button', onclick: guard(function () {
        stopping = true; stop.disabled = true; stop.textContent = 'Stopping after this step\u2026';
      }) }, 'Stop');
      // a bar for each AI service, all asked at once (their steps done), and one for combining their answers
      var lanes = {};
      function lane(id, name) {
        if (lanes[id]) return lanes[id];
        var fill = h('span', { style: 'width:0%' }), state = h('span.org-lane-state', 'Waiting');
        var row = h('div.org-lane', h('div.org-lane-head', h('span.org-lane-name', name), state),
          h('div.local-bar.org-lane-bar', { role: 'progressbar', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': String(plan.length), 'aria-valuenow': '0' }, fill));
        lanes[id] = { row: row, fill: fill, state: state, done: 0 };
        laneBox.appendChild(row);
        return lanes[id];
      }
      var laneBox = h('div.org-lanes');
      T.chain().forEach(function (p) { lane(p.id, p.name); });
      var mix = lane('_combine', 'Combining the answers');
      function onProgress(ev) {
        if (ev.state === 'combining' || ev.state === 'combined' || ev.combining) {
          mix.state.textContent = ev.state === 'combining' ? ev.name + '\u2026' : ev.state === 'combined' ? 'By ' + ev.name : ev.name + ' failed; next';
          mix.row.classList.toggle('is-busy', ev.state === 'combining');
          if (ev.state === 'combined') { mix.done++; mix.fill.style.width = Math.round(mix.done / plan.length * 100) + '%'; }
          return;
        }
        var l = lane(ev.id, ev.name);
        l.row.classList.toggle('is-busy', ev.state === 'asking');
        l.row.classList.toggle('is-failed', ev.state === 'failed');
        if (ev.state === 'asking') l.state.textContent = 'Working on step ' + (current + 1) + '\u2026';
        else {
          l.done++;
          l.fill.style.width = Math.round(l.done / plan.length * 100) + '%';
          l.fill.parentNode.setAttribute('aria-valuenow', String(l.done));
          l.state.textContent = ev.state === 'failed' ? 'Failed: ' + String(ev.message || '').slice(0, 60) : l.done + ' of ' + plan.length;
        }
      }
      var current = 0;
      aiRow.appendChild(h('div.org-progress',
        h('p.org-wait', h('span.spinner.spinner-small', { 'aria-hidden': 'true' }), 'Asking ' + who + ' at once for more proposals'),
        barBox, laneBox, status, timing, log, stop));
      function tick() {
        if (!aiRow.isConnected) { clearInterval(timer); return; }
        var el = Date.now() - started;
        var share = done ? (done / plan.length) : 0;
        var pct = Math.round(share * 100);
        bar.style.width = pct + '%';
        barBox.setAttribute('aria-valuenow', String(done));
        if (finished) return;
        timing.textContent = done
          ? 'Elapsed ' + clock(el) + ' \u00b7 about ' + clock(el / done * (plan.length - done)) + ' left (' + done + ' of ' + plan.length + ' steps done)'
          : 'Elapsed ' + clock(el) + ' \u00b7 estimate after the first step.';
      }
      timer = setInterval(tick, 1000);
      function note(text) { log.appendChild(h('li', text)); }
      function finish(msg) {
        finished = true;
        clearInterval(timer);
        bar.style.width = '100%';
        D.clear(aiRow);
        aiRow.appendChild(h('ul.org-log', Array.prototype.map.call(log.children, function (li) { return h('li', li.textContent); })));
        aiRow.appendChild(h('p.org-note', msg + ' Total time ' + clock(Date.now() - started) + '. The coloured chips come from ' + who + ', which ' + (/ and /.test(who) ? 'were' : 'was') + ' sent your keywords and the papers\u2019 titles and the start of their abstracts.'));
        emptyNote();
      }
      function addAi(p) {
        if (p.kind === 'shelve' || p.kind === 'move') {
          var k = p.kind + ':' + U.fold(p.shelf), ex = shelfCards[k];
          if (ex) {
            ex.p.ids = ex.p.ids.concat(p.ids); ex.p.titles = ex.p.titles.concat(p.titles); ex.p.papers = ex.p.ids.length;
            if (p.from) { ex.p.from = ex.p.from || {}; Object.keys(p.from).forEach(function (id) { ex.p.from[id] = p.from[id]; }); }
            ex.refresh();
            return;
          }
          shelfCards[k] = add(p);
        } else add(p);
      }
      function next(i) {
        if (!aiRow.isConnected) { clearInterval(timer); return; }
        if (i >= plan.length || stopping) { finish(stopping && i < plan.length ? 'Stopped after ' + done + ' of ' + plan.length + ' steps.' : (found ? 'Finished.' : 'Finished; the AI had nothing more to propose.')); return; }
        var st = plan[i], t0 = Date.now();
        current = i;
        status.textContent = 'Step ' + (i + 1) + ' of ' + plan.length + ': ' + st.label + '\u2026';
        var job = { prompt: st.prompt.text, json: !!st.prompt.json };
        if (st.pdf) {
          var pages = '';
          try { pages = JSON.parse(bridge.pdfText(st.pdf)).text || ''; } catch (e) { pages = ''; }
          job = { prompt: st.prompt.text + (pages ? '\nThe paper\'s text:\n' + pages.slice(0, 30000) : ''), pdfFile: st.pdf, pdfPrompt: st.prompt.text + '\nThe paper is the attached PDF.' };
        }
        job.everyone = true;
        job.onProgress = guard(function (ev) { if (aiRow.isConnected) onProgress(ev); });
        // an answer that cannot be read is asked for once more, saying so (from the first service ready, then the next)
        var retried = false;
        function ask(j) { T.generate(j, answered); }
        var answered = guard(function (err, text, info) {
          if (!aiRow.isConnected) { clearInterval(timer); return; }
          if (!err && !retried && st.prompt.json && !G.parse(text, st.prompt)) {
            retried = true;
            note('Step ' + (i + 1) + ': the answer could not be read; asking ' + (info && info.name ? info.name.split(',')[0] : 'again') + ' once more');
            ask({ prompt: st.prompt.text + '\n\nYour last answer could not be read. Answer again with only the JSON object described above: {"actions": [...]}.', json: true, single: true,
              onProgress: job.onProgress });
            return;
          }
          var secs = Math.round((Date.now() - t0) / 1000);
          done++;
          if (err) {
            note('Step ' + (i + 1) + ' failed after ' + secs + ' s: ' + err.message);
            finish('Stopped: ' + err.message);
            return;
          }
          var more = G.parse(text, st.prompt);
          if (!more) {
            var said = String(text || '').replace(/\s+/g, ' ').trim();
            note('Step ' + (i + 1) + ': ' + info.name + ' answered in a form Tesseract could not read (' + secs + ' s)' +
              (said ? ': \u201c' + said.slice(0, 140) + (said.length > 140 ? '\u2026' : '') + '\u201d' : ': an empty answer') +
              '. A larger model gives better results.');
          }
          else {
            more = G.fresh(local, more);
            var drop = list.querySelector('.org-empty');
            if (drop) drop.parentNode.removeChild(drop);
            more.forEach(addAi);
            found += more.length;
            note('Step ' + (i + 1) + ': ' + (more.length ? plural(more.length, 'proposal') + ' added' : 'nothing to add') + ' (' + secs + ' s)');
          }
          tick();
          next(i + 1);
        });
        ask(job);
      }
      setTimeout(function () { tick(); next(0); }, 0);   // after the screen is on show
    }
    function chosenOf(it) {
      var p = it.p, v = it.input.value.replace(/\s+/g, ' ').trim();
      var c = {};
      Object.keys(p).forEach(function (k) { c[k] = p[k]; });
      if (p.kind === 'merge' || p.kind === 'concept-merge') c.into = v || p.into;
      else if (p.kind === 'rename' || p.kind === 'concept-rename') c.to = v || p.to;
      else if (p.kind === 'concept') c.name = v || p.name;
      else if (p.kind === 'new') c.tag = v || p.tag;
      else if (!fixedName(p) && p.kind !== 'concept-merge') c.shelf = v || p.shelf;
      return c;
    }
    function confirmRun() {
      var chosen = items.filter(function (it) { return it.on; });
      if (!chosen.length) return;
      var lines = chosen.map(function (it) {
        if (it.chip && it.p.kind === 'shelve') return (it.input.value || it.p.shelf) + (it.p.papers ? ' \u00b7 ' + plural(it.p.papers, 'paper') : '');
        if (it.chip) return chipText(it.p, it.input.value);
        var v = it.input.value.trim(), hd = it.card.querySelector('.org-head').textContent;
        // short: the keywords and an arrow
        if (it.p.kind === 'merge' && it.p.from) return it.p.from.join(' + ') + ' \u2192 ' + (v || it.p.into);
        if (it.p.kind === 'rename' && it.p.from) return it.p.from + ' \u2192 ' + (v || it.p.to);
        if (it.p.kind === 'delete' && it.p.tag) return it.p.tag;
        if (it.p.kind === 'new' && v) return v;
        if (it.p.kind === 'concept-rename' && it.p.from) return it.p.from + ' \u2192 ' + (v || it.p.to);
        if (it.p.kind === 'concept') return v || it.p.name;
        if (it.p.kind === 'concept-rename') return hd + ' to \u201c' + v + '\u201d';
        if (it.p.kind === 'concept') return hd + (v && v !== it.p.name ? ', named \u201c' + v + '\u201d' : it.p.was ? '' : ', named \u201c' + it.p.name + '\u201d');
        return hd + (it.p.kind === 'delete' || it.p.manual ? '' : ': ' + v);
      });
      // the changes as chips to switch on and off, grouped by what they do and to what (keywords or Concepts); each
      // group can be switched all on or all off. Switched here, a change is switched in the list behind too
      function setOn(it, on) {
        it.on = on;
        if (it.chip) { if (it.refresh) it.refresh(); }
        else { it.check.checked = on; it.card.classList.toggle('is-off', !on); }
      }
      var applyBtn = null, title = h('span'), groups = [], byName = {};
      chosen.forEach(function (it, i) {
        var g = groupOf(it.p);
        if (!byName[g]) { byName[g] = { name: g, list: [] }; groups.push(byName[g]); }
        byName[g].list.push({ it: it, text: lines[i] });
      });
      groups.sort(function (a, b) { return GROUP_ORDER.indexOf(a.name) - GROUP_ORDER.indexOf(b.name); });
      function recount() {
        var n = chosen.filter(function (it) { return it.on; }).length;
        title.textContent = 'Apply ' + plural(n, 'change') + '?';
        if (applyBtn) { applyBtn.disabled = !n; applyBtn.textContent = n ? 'Apply ' + n : 'Apply'; }
        groups.forEach(function (g) {
          var on = g.list.filter(function (x) { return x.it.on; }).length;
          g.count.textContent = on + ' of ' + g.list.length;
          g.toggle.textContent = on === g.list.length ? 'None' : 'All';
          g.list.forEach(function (x) { x.chip.classList.toggle('is-on', x.it.on); x.chip.setAttribute('aria-pressed', x.it.on ? 'true' : 'false'); });
        });
        count();
      }
      var box = h('div.org-confirm');
      groups.forEach(function (g) {
        g.count = h('span.org-group-count');
        g.toggle = h('button.inline-link.org-group-all', { type: 'button', onclick: function () {
          var on = !g.list.every(function (x) { return x.it.on; });
          g.list.forEach(function (x) { setOn(x.it, on); });
          recount();
        } });
        var chips = h('div.org-group-chips', g.list.map(function (x) {
          x.chip = h('button.org-cchip', { type: 'button', onclick: function () { setOn(x.it, !x.it.on); recount(); } }, kindIcon(x.it.p), h('span', x.text));
          return x.chip;
        }));
        box.appendChild(h('section.org-group', h('div.org-group-head', h('b', g.name), g.count, g.toggle), chips));
      });
      D.dialog({ title: '', confirm: 'Apply', body: h('div.org-confirm-box', h('div.org-confirm-head', h('b.org-confirm-title', title)), box),
        onConfirm: guard(function () { if (items.some(function (it) { return it.on; })) run(); }) });
      var dlg = doc.querySelectorAll('.overlay-dialog');
      dlg = dlg[dlg.length - 1];
      applyBtn = dlg ? dlg.querySelector('.dialog-buttons .btn-primary') : null;
      recount();
    }
    function run() {
      var chosen = items.filter(function (it) { return it.on; }).map(chosenOf);
      // Concepts: renamed first, then merged, then moved or revised, deleted last, so each finds the Concept it names
      // (a change named after a Concept renamed or merged in this run follows it there)
      var RANK = { 'concept-rename': 1, 'concept-merge': 2, 'concept-move': 3, concept: 3, 'concept-delete': 4 };
      chosen = chosen.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) {
        var ra = RANK[a.c.kind] || 0, rb = RANK[b.c.kind] || 0;
        return ra - rb || a.i - b.i;
      }).map(function (x) { return x.c; });
      conceptNotes = [];
      var before = {};
      S.all({}).forEach(function (ref) { before[ref.id] = (ref.tags || []).join('\n'); });
      chosen.forEach(function (c) {
        if (c.kind === 'merge') { c.from.forEach(function (t) { if (U.fold(t) !== U.fold(c.into)) keepColour(t, c.into); }); S.retag(c.from, c.into); S.addAliases(c.into, c.from); }
        else if (c.kind === 'rename') { keepColour(c.from, c.to); S.retag([c.from], c.to); }
        else if (c.kind === 'delete') S.retag([c.tag], '');
        else if (c.kind === 'new') S.addTag(c.tag);
        else if (c.kind === 'alias') {
          if (c.add.length) { c.add.forEach(function (a) { keepColour(a, c.tag); }); S.addAliases(c.tag, c.add); }
          c.drop.forEach(function (a) { S.removeAlias(c.tag, a); });
        }
        else if (/^concept/.test(c.kind)) applyConcept(c);
        else {
          S.all({}).forEach(function (ref) {
            var next = G.apply({ id: ref.id, tags: ref.tags }, c);
            if (next) { ref.tags = next; S.update(ref.id, ref); }
          });
        }
      });
      var changed = 0;
      S.all({}).forEach(function (ref) { if (before[ref.id] !== (ref.tags || []).join('\n')) changed++; });
      if (host) openOrganise(host); else pop();
      refreshLibrary(false);
      if (roots.folders && roots.folders.render) roots.folders.render();
      var note = conceptNotes.length ? ' ' + conceptNotes.join(' ') : '';
      D.toast((changed ? 'Keywords tidied: ' + plural(changed, 'paper') + ' changed.' : 'Keywords updated.') + note);
    }
    var conceptNotes = [];
    // Concepts: a revised or new one replaces any of the same name; a new name carries the reading logic along
    var renamedTo = {};   // folded old name -> the name it has now (renamed or merged in this run)
    function currentName(n) {
      var seen = {};
      while (renamedTo[U.fold(n)] && !seen[U.fold(n)]) { seen[U.fold(n)] = 1; n = renamedTo[U.fold(n)]; }
      return n;
    }
    function cleanName(n) { return U.capital(String(n || '').replace(/[,@]/g, ' ').replace(/\s+/g, ' ').trim()); }
    // a Concept's name is a keyword too: an existing keyword of that name (any spelling) gives its spelling, else it is added
    function asKeyword(n) {
      var kw = S.tagCounts().filter(function (t) { return sameName(t.tag, n); })[0];
      if (kw) return kw.tag;
      S.addTag(n);
      return n;
    }
    function applyConcept(c) {
      var list = S.concepts();
      function named(n) { n = currentName(n); return list.filter(function (x) { return sameName(x.name, n); })[0]; }
      if (c.kind === 'concept-delete') {
        var gone = named(c.name);
        if (!gone) return;
        S.setConcepts(list.filter(function (x) { return x !== gone; }));
        var used = conceptUses(gone.name);
        if (used) conceptNotes.push('@' + gone.name + ' was in ' + plural(used, 'keyword group') + ' of your search logic: ' + (used === 1 ? 'it matches' : 'they match') + ' nothing now.');
        return;
      }
      if (c.kind === 'concept-merge') {
        var into = cleanName(c.into);
        if (!into) return;
        var froms = c.from.map(named).filter(Boolean), target = named(into);
        if (!froms.length) return;
        // into an existing Concept (one of them, or another): it keeps its spelling; a new name: a keyword too
        into = target ? target.name : asKeyword(into);
        var words = [];
        froms.concat(target && froms.indexOf(target) < 0 ? [target] : []).forEach(function (x) {
          x.words.forEach(function (w) { if (!words.some(function (y) { return sameName(y, w); })) words.push(w); });
        });
        list = list.filter(function (x) { return x !== target && froms.indexOf(x) < 0; });
        list.push({ name: into, words: words });
        S.setConcepts(list);
        // the reading logic follows: each merged Concept's name becomes the new one
        froms.forEach(function (x) { if (!sameName(x.name, into)) { renameConceptInLogic(x.name, into); renamedTo[U.fold(x.name)] = into; } });
        return;
      }
      if (c.kind === 'concept-move') {
        var from = named(c.from), to = named(c.to);
        if (!from) return;
        from.words = from.words.filter(function (w) { return !sameName(w, c.word); });
        if (to) { if (!to.words.some(function (w) { return sameName(w, c.word); })) to.words.push(c.word); }
        else list.push({ name: asKeyword(cleanName(c.to)), words: [c.word] });
        S.setConcepts(list);
        return;
      }
      if (c.kind === 'concept-rename') {
        var old = named(c.from), newName = cleanName(c.to);
        if (!old || !newName || sameName(old.name, newName)) return;
        // a name another Concept has: not renamed (merge them instead), and said so
        if (list.some(function (x) { return x !== old && sameName(x.name, newName); })) { conceptNotes.push(old.name + ' was not renamed: there is a Concept named ' + newName + ' (merge them instead).'); return; }
        newName = asKeyword(newName);
        list = list.map(function (x) { return x === old ? { name: newName, words: x.words } : x; });
        S.setConcepts(list);
        renameConceptInLogic(old.name, newName);
        renamedTo[U.fold(old.name)] = newName;
        return;
      }
      // a Concept renamed in this same run is found, and kept, by its new name
      var now = c.was ? currentName(c.was) : '';
      var was = now && list.filter(function (x) { return sameName(x.name, now); })[0];
      var name = cleanName(c.was && sameName(c.name, c.was) ? now : c.name);
      if (!name) return;
      list = list.filter(function (x) { return x !== was && !sameName(x.name, name); });
      list.push({ name: name, words: c.words });
      S.setConcepts(list);
      if (was && !sameName(was.name, name)) renameConceptInLogic(was.name, name);
    }
    // a keywords file brought in: its changes as chips to tick (additions on, removals off until you tick them)
    if (pendingVocab) { var pv = pendingVocab; pendingVocab = null; vocabChanges(pv).forEach(function (p) { var it = add(p); if (p.off && it) { it.on = false; it.refresh(); } }); drawChanges(); count(); }
    count();
    if (host) {
      D.clear(host);
      host.appendChild(form);
      host.appendChild(h('div.org-inline-apply', { hidden: apply.hidden ? 'hidden' : null }, apply));
      return;
    }
    var view = frame('Keywords and Concepts', D.iconButton('sparkle', 'AI models', guard(openTagSetup)), form, apply);
    push(view);
  }

  // =====================================================================
  // Theme
  // =====================================================================

  /** One palette everywhere: the dark one, whatever the phone's own setting. */
  /** The theme chosen in Library tools: night (the default), day, or as the phone or computer is set. */
  function applyTheme() {
    var choice = S.getMeta('theme', 'night'), night = true;
    if (choice === 'day') night = false;
    else if (choice === 'system') { try { night = !!JSON.parse(bridge.info()).night; } catch (e) { night = true; } }
    doc.documentElement.setAttribute('data-theme', night ? 'night' : 'day');
    try { bridge.setChrome(night ? '#000000' : '#F3F4F9', night); } catch (e) { /* older shell */ }
  }

  // =====================================================================
  // Events from the native side
  // =====================================================================

  function handleEvents(events) {
    // another member's library is open: what the phone reports is for your own, handled when you come back to it
    // (the tour's examples are shown: the same, but for the server's answers to what was asked during the tour, which
    // is My network's own page; what was asked before it began was asked for your library, and waits with the rest)
    if (demo) {
      events = (events || []).filter(function (ev) {
        if (ev.type !== 'cloud' || !(Number(String(ev.id || '').slice(1)) > demo.asked)) return true;
        try { TESS.cloud.onEvent(ev); } catch (e) { /* that answer is lost; the page asks again when shown */ }
        return false;
      });
    }
    if (visit || demo) { visitEvents.push.apply(visitEvents, events || []); return; }
    // the library may have changed in the app itself (an import, a restore, a PDF): look again then, not on every answer
    // what the phone changed in the library itself: what is kept for the screens is worked out again. (The check for new
    // papers, feed and feedmore, only reads the library: Feed.java writes the feed and follows tables, not refs.)
    var CHANGES = { text: 1, pdf: 1, restore: 1, dataload: 1, download: 1, pdfsback: 1, folderpdfs: 1 };
    if (S.forgetIndex && events.some(function (ev) { return CHANGES[ev.type]; })) S.forgetIndex();
    var texts = [];
    events.forEach(function (ev) {
      try {
        if (ev.type === 'text') texts.push({ name: ev.name || '', text: ev.text || '', subject: ev.subject || '' });
        else if (ev.type === 'pdf') receivePdf(ev);
        else if (ev.type === 'http') { if (!T.onHttpEvent(ev)) L.onHttpEvent(ev); }
        else if (ev.type === 'cloud') TESS.cloud.onEvent(ev);
        else if (ev.type === 'photo') { if (TESS.people) TESS.people.onPhoto(ev); }
        else if (ev.type === 'error') D.toast(ev.message || 'Something went wrong.');
        else if (ev.type === 'saved') {
          if (!ev.ok) D.toast(ev.message || 'The file could not be saved.');
          else if (ev.what === 'backup') D.toast('Backup saved' + (ev.pdfs ? ' with ' + plural(ev.pdfs, 'PDF') : ''));
          else if (ev.what === 'profile') D.toast('Tesseract profile saved');
          else D.toast('Saved ' + (ev.name || 'the file'));
        } else if (ev.type === 'restore') restore(ev);
        else if (ev.type === 'config') applyTheme();
        else if (ev.type === 'download') downloaded(ev);
        else if (ev.type === 'dlprogress') pdfProgress(ev);
        else if (ev.type === 'datafolder') dataFolderAnswer(ev);
        else if (ev.type === 'dataload') dataLoaded(ev);
        else if (ev.type === 'pdfsback') pdfsBack(ev);
        else if (ev.type === 'datasaved') { if (!ev.ok && ev.message && !keep.toldFail) { keep.toldFail = true; D.toast(ev.message); } }
        else if (ev.type === 'folderscan') folderProgress(ev);
        else if (ev.type === 'folderpdfs') folderPdfs(ev);
        else if (ev.type === 'ocr') handleOcr(ev);
        else if (ev.type === 'feedmore') { if (roots.feed && roots.feed.doneMore) roots.feed.doneMore(ev); if (ev.quota) quotaReached(); }
        else if (ev.type === 'feed') {
          if (ev.quota) quotaReached();
          if (roots.feed) roots.feed.doneRefreshing(ev);
          syncTabs();
        } else if (ev.type === 'open' && (ev.what === 'feed' || ((ev.what === 'people' || ev.what === 'network') && roots.network))) showRoot(ev.what === 'people' ? 'network' : ev.what);
        else if (ev.type === 'folder') {
          var cur = top();
          if (cur && cur.refreshFolder) { pop(); openDownloadSettings(); }
          else if (cur && cur.onShow && cur !== stack[0]) cur.onShow();
          D.toast('PDFs will be saved in ' + folderInfo().label);
          if (pendingAfterFolder) { var go = pendingAfterFolder; pendingAfterFolder = null; go(); }
        }
      } catch (e) { reportError(e); }
    });
    if (texts.length) {
      try { receiveText(texts); } catch (e) { reportError(e); }
    }
  }

  function restore(ev) {
    if (!ev.ok) { D.toast(ev.message || 'That file could not be read as a backup.'); return; }
    // a whole library file (tesseract-library.json or one under an earlier name, or the account copy saved as a file): papers,
    // what you read and settings, as from Download/Tesseract
    var whole = false;
    try { whole = Array.isArray(JSON.parse(ev.json).follows); } catch (e) { whole = false; }
    if (whole && !Object.keys(ev.renamed || {}).length) { offerPdfs(bringBack(ev.json, [], 'that file')); return; }
    var res = S.restoreBackup(ev.json, ev.renamed || {}, ev.files || null);
    refreshLibrary(true);
    var cur = top();
    if (cur && cur.onShow && cur !== stack[0]) cur.onShow();
    var parts = [];
    if (res.added.length) parts.push('added ' + res.added.length);
    if (res.merged.length) parts.push('updated ' + res.merged.length);
    D.toast(parts.length ? 'Backup restored: ' + parts.join(', ') : 'Backup restored: everything was already here');
    // a .json without its PDFs (a .zip brings them along)
    if (!ev.files || !Object.keys(ev.files).length) { try { offerPdfs(missingPdfs(JSON.parse(ev.json))); } catch (e) { /* no PDFs to offer */ } }
  }

  function init(b) {
    bridge = b;
    WEB = !!(b && b.web);
    if (WEB) doc.documentElement.classList.add('is-web');
    // PDFs live inside the app; after reinstalling, a restored library points at files that are gone
    try {
      var listed = JSON.parse(bridge.listFiles());
      var lost = listed && Array.isArray(listed.files) ? S.forgetMissingPdfs(listed.files) : 0;
      if (lost) root.setTimeout(function () { D.toast((lost === 1 ? '1 PDF was' : lost + ' PDFs were') + ' not on this phone, so those papers show Find PDF again.'); }, 1200);
    } catch (e) { /* keep the links */ }
    // a preprint and its journal version kept as two papers (from before they were joined on arrival): joined now
    try {
      if (S.dropOldMeta) S.dropOldMeta();
      var joinedN = S.joinVersionPairs ? S.joinVersionPairs() : 0;
      if (joinedN) root.setTimeout(function () { D.toast(joinedN === 1 ? 'A preprint joined its journal version' : joinedN + ' preprints joined their journal versions'); }, 1600);
    } catch (e) { /* the library as it is */ }
    root.setTimeout(guard(scanPreprints), root.__preprintPace || 8000);
    root.setInterval(guard(scanPreprints), 20000);   // papers added since, or the rest after a pause
    loadMode();   // Simple or Advanced, as kept: before anything is drawn
    roots.library = buildLibrary();
    roots.folders = buildFolders();
    roots.feed = buildFeed();
    if (TESS.people) {
      var built = TESS.people.build({
        openMenu: openMainMenu, push: push, pop: pop, frame: frame, guard: guard, keepBeforeSignOut: keepBeforeSignOut, helpButton: helpButton, tourItem: tourItem, afterTour: afterTour, top: top, syncTabs: syncTabs, openPickList: openPickList, openPerson: openPerson, simple: simple, scanNetwork: function (seed) { openReadingNetwork(seed); }, graphPane: function (host) { openReadingNetwork(null, host); },
        readSheet: readSheet, openDetail: openDetail, paperBox: paperBox, noteSheet: noteSheet, labelColour: labelColour, refreshLibrary: refreshLibrary, chooseOnline: chooseOnline, sourceNode: sourceNode,
        depth: function () { return stack.length; }, rootName: function () { return rootName; }, bridge: function () { return bridge; },
        displayName: displayName, readButton: readButton, openTagSetup: openTagSetup, manageFollow: function (f) { roots.feed.manageFollow(f); }, followJournal: function () { roots.feed.followJournal(); }, journalList: function () { roots.feed.journalList(); }, followSource: function (j) { roots.feed.followSource(j); }, shortJournal: shortJournal, feedChanged: function () { if (roots.feed && roots.feed.render) roots.feed.render(); }, feedNow: feedNow, askNotify: askNotifyNow, editJournalGroups: editJournalGroups, editAuthorGroups: editAuthorGroups, groupNode: groupNode, groupsLine: groupsLine, conceptTag: conceptTag, journalFollowing: function (j) { return S.follows().some(function (f) { return f.oa === O.journalFollow(j, []).oa; }); }
      });
      roots.network = built;
    }
    buildTabbar();
    push(roots.folders);
    rootName = 'folders';
    refreshLibrary(true);
    applyTheme();
    syncTabs();
    if (S.follows().length) { scheduleFeed(true); checkFeed(false); }
    // keep the library: a few seconds after each change, and at once when the app or the page is put away
    root.setInterval(guard(function () { keepNow(false); }), 2000);
    // a backup reads and writes the whole library (most of a second on a phone with thousands of papers): it waits
    // until the screen has not been touched for a few seconds (see userBusy)
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (ev) {
      doc.addEventListener(ev, function () { lastInput = Date.now(); }, { capture: true, passive: true });
    });
    root.addEventListener('pagehide', guard(function () { keepNow(false, true); }));
    root.setTimeout(guard(function () { if (accountReady()) { keysOnStart(); } keepNow(true); }), 8000);   // a first copy, then on changes
    var hiddenAt = 0;
    doc.addEventListener('visibilitychange', guard(function () {
      if (doc.hidden) keepNow(false, true);
      // opened again after a while away: the Personal library first (not where it was left, unless something is open over it)
      if (doc.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 5 * 60000 && stack.length === 1 && !D.overlayCount() && !tourOn && rootName !== 'folders') showRoot('folders');
      // side by side the Public library is never left, so its new papers count as seen when the page is put away
      var lv = pinned();
      if (lv) { if (doc.hidden) { if (lv.onHide) lv.onHide(); } else if (lv.onShow) lv.onShow(); }
    }));
    syncWide();
    if (root.matchMedia) root.addEventListener('resize', guard(syncWide));
    if (WEB) initWeb();
    root.setTimeout(guard(askDataFolder), 2500);
    paintTourDone();
    // the very first start: Simple or Advanced? Then the tour's offer (it waits for the answer)
    root.setTimeout(guard(askMode), 700);
    root.setTimeout(guard(offerTour), 4500);
    root.setTimeout(guard(function () {
      N.sweep(function (id) {
        refreshLibrary(false);
        var cur = top();
        if (cur && cur.refId === id && cur.onShow) cur.onShow();
      });
    }), 4000);
  }

  // =====================================================================
  // Keeping the library: a file in Download/Tesseract (with the PDFs in pdf/) and a copy on your account
  // =====================================================================

  var keep = { local: 0, server: 0, serverTry: 0, busy: false, fails: 0, localDirty: 0, serverDirty: 0, keysAt: 0, localSum: null, serverSum: null };
  var QUIET = 5000;          // a change is kept once 5 seconds pass without another one
  var LONGEST = 60000;       // and, while changes keep coming, at least every minute
  var SERVER_MIN = 6000;     // the server takes one copy every 5 seconds at most
  var BACKOFF = [5000, 30000, 120000, 600000];   // after a failed upload: wait longer each time, then try again

  /** Whether the copy `which` (local or server) has changes to write now; flush: the app is being put away. */
  var SERVER_QUIET = 20000, SERVER_LONGEST = 120000;
  // how often a device looks whether another one saved a newer copy on the account (only while it is on screen)
  var CHECK_EVERY = 60000;
  function ready(which, changed, now, flush) {
    var dirty = which + 'Dirty';
    if (!changed || changed <= keep[which]) { keep[dirty] = 0; return false; }
    if (!keep[dirty]) keep[dirty] = now;
    // the copy in your folder: a few seconds after a change; the copy on your account (the whole library over the
    // network): after 20 quiet seconds, at least every two minutes, and at once when the app is put away
    // (the first copy to an account goes as soon as the folder's, so a new account is never long without one)
    var slow = which === 'server' && keep.server > 0;
    var quiet = slow ? SERVER_QUIET : QUIET, longest = slow ? SERVER_LONGEST : LONGEST;
    return !!flush || now - changed >= quiet || now - keep[dirty] >= longest;
  }
  /**
   * Before this device sends its first copy, what the copy on the account holds and this device lacks is brought in
   * (papers and what you read are added, nothing is removed), so a new or emptied phone or browser never replaces a
   * fuller copy. Skipped when the account copy is the one this device saved last; tried again later when offline.
   */
  var pull = { done: false, busy: false, tried: 0, checked: 0 };
  /**
   * Another device's changes: while this one is on screen, every minute (and when it comes back on screen) it asks
   * the account when its copy was last saved; a copy newer than the one this device knows is brought in as at the
   * first start (papers and what you read are added, nothing is removed).
   */
  function checkAccount(now) {
    if (!pull.done || pull.busy || keep.busy || doc.hidden || now - pull.checked < CHECK_EVERY) return;
    pull.checked = now;
    pull.done = false; pull.tried = 0;
    pullFirst();
  }
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) pull.checked = 0; });
  function pullFirst() {
    if (pull.done || pull.busy || !accountReady() || Date.now() - pull.tried < 30000) return;
    pull.busy = true;
    pull.tried = Date.now();
    TESS.cloud.rpc('backup_info', {}, guard(function (err, info) {
      if (err) { pull.busy = false; return; }
      var at = info && info.at ? String(info.at) : '';
      if (!at || at === S.getMeta('account_backup_server_at', '')) { pull.busy = false; pull.done = true; return; }
      TESS.cloud.rpc('my_backup', {}, guard(function (e2, b) {
        if (e2) { pull.busy = false; return; }
        if (!b || !b.data) { pull.busy = false; pull.done = true; return; }
        unpack(b, guard(function (json) {
          pull.busy = false;
          if (!json) return;   // unreadable here: nothing is sent over it
          pull.done = true;
          S.setMeta('account_backup_server_at', at);
          bringBack(json, [], 'your Tesseract account', true);
        }));
      }));
    }));
  }
  // ---- one library per account: the account this device's library belongs to (meta library_owner). Another account
  // signed in: the library becomes that account's copy (or empty); the one before stays on its own account (saved
  // before signing out) and comes back when it signs in again.
  function accountUser() { var st = TESS.cloud && TESS.cloud.state ? TESS.cloud.state() : null; return st && st.signedIn && st.user ? String(st.user) : ''; }
  var switching = false;
  /** Whether this library is the signed-in account's (true: go on keeping it); false while it is being switched. */
  function ownerOk() {
    var me = accountUser();
    if (!me) return true;
    var owner = S.getMeta('library_owner', '');
    if (!owner) { S.setMeta('library_owner', me); return true; }   // the first account here: this library is its own
    if (owner === me) return true;
    if (!switching) switchLibrary(me);
    return false;
  }
  function switchLibrary(me) {
    switching = true;
    TESS.cloud.rpc('my_backup', {}, guard(function (err, b) {
      // no connection, or the session ended: tried again later (nothing is sent meanwhile)
      if (err && (err.kind === 'network' || err.kind === 'signin' || err.kind === 'limit')) { root.setTimeout(function () { switching = false; }, 30000); return; }
      function done(json) {
        S.wipeLibrary();
        S.setMeta('library_owner', me);
        keep.local = 0; keep.server = 0; keep.localSum = null; keep.serverSum = null; keep.localDirty = 0; keep.serverDirty = 0; keep.fails = 0;
        pull.done = false; pull.tried = 0;
        doomed = {};
        switching = false;
        if (json) bringBack(json, [], 'your Tesseract account', true);
        else { refreshLibrary(true); if (roots.feed && roots.feed.render) roots.feed.render(); if (roots.folders && roots.folders.render) roots.folders.render(); }
        D.toast(json ? 'This account\u2019s library' : 'This account has no library yet');
      }
      if (err || !b || !b.data) { done(null); return; }
      unpack(b, guard(function (json) { if (json) done(json); else root.setTimeout(function () { switching = false; }, 30000); }));
    }));
  }
  /**
   * Before signing out: the library saved to the account first (so another account signed in here can take its
   * place). Unsaved after a few seconds (no connection): asked whether to sign out anyway. cb() signs out.
   */
  function keepBeforeSignOut(cb) {
    if (!accountReady() || S.getMeta('library_owner', '') !== accountUser() || (S.lastChange() <= keep.server && !keep.busy)) { cb(); return; }
    var fails0 = keep.fails, started = Date.now();
    keepNow(true, true);
    (function wait() {
      if (S.lastChange() <= keep.server && !keep.busy) { cb(); return; }
      if (keep.fails > fails0 || Date.now() - started > 10000) {
        D.dialog({ title: 'Sign out anyway?', danger: true, confirm: 'Sign out', cancel: 'Stay signed in',
          body: 'Your latest changes are not on your account yet (no connection?). If another account signs in here, this phone shows that account\u2019s library, and these changes stay only in the library file on this phone.',
          onConfirm: guard(cb) });
        return;
      }
      root.setTimeout(wait, 400);
    })();
  }
  function serverWait(force) { return keep.fails ? BACKOFF[Math.min(keep.fails, BACKOFF.length) - 1] : (force ? 60000 : SERVER_MIN); }

  function hasDataFolder() { return !!(bridge && bridge.saveData); }
  function dataFolder() { try { return JSON.parse(bridge.dataFolderInfo()); } catch (e) { return {}; } }
  /** The folder the library is kept in, as the phone names it: Download/Tesseract, or a folder from before the rename. */
  function folderName() { return dataFolder().label || 'Download/Tesseract'; }
  function accountReady() { return !!(TESS.people && TESS.people.canShare && TESS.people.canShare()); }

  /** The PDFs to keep in pdf/: each paper's PDF under its readable name. */
  function keptPdfs() {
    return S.withPdfs().map(function (r) { return { file: r.pdf, name: M.pdfDisplayName(r) }; });
  }

  /** gzip and base64 where the phone can (CompressionStream), else the JSON as it is. cb({ data, encoding }) */
  function pack(json, cb) {
    if (!root.CompressionStream || !root.Blob || !root.Response) { cb({ data: json, encoding: 'json' }); return; }
    try {
      var stream = new root.Blob([json]).stream().pipeThrough(new root.CompressionStream('gzip'));
      new root.Response(stream).arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), bin = '';
        for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        cb({ data: root.btoa(bin), encoding: 'gzip+base64' });
      }, function () { cb({ data: json, encoding: 'json' }); });
    } catch (e) { cb({ data: json, encoding: 'json' }); }
  }
  function unpack(b, cb) {
    if (b.encoding !== 'gzip+base64') { cb(b.data); return; }
    try {
      var bin = root.atob(b.data), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var stream = new root.Blob([bytes]).stream().pipeThrough(new root.DecompressionStream('gzip'));
      new root.Response(stream).text().then(cb, function () { cb(null); });
    } catch (e) { cb(null); }
  }

  /** Writes what changed, to the file in Download/Tesseract and to the copy on your account: a few seconds after a
   *  change (QUIET, or LONGEST while changes keep coming), at once with flush (the app is put away), and with force
   *  even when nothing changed. A change made while an upload is on its way is sent with the next one. */
  var lastInput = 0, busySince = 0, IDLE = 3000, BUSY_LONGEST = 300000;
  /** In use: touched in the last 3 seconds (for at most 5 minutes in a row: then a backup is made anyway). */
  function userBusy(now) {
    if (now - lastInput >= IDLE) { busySince = 0; return false; }
    if (!busySince) busySince = now;
    if (now - busySince >= BUSY_LONGEST) { busySince = now; return false; }
    return true;
  }
  function keepNow(force, flush) {
    if (visit || demo) { if (force) keep.wantForce = true; return; }   // S is the other library (or the tour's examples): your own is kept once you are back
    // asked for while the screen is in use: kept for the next quiet moment (the 2-second tick tries again), never lost;
    // the app being put away (flush) does not wait
    if (force) keep.wantForce = true;
    if (!flush && userBusy(Date.now())) return;
    if (!ownerOk()) return;   // another account's library is coming in its place: nothing is kept or sent meanwhile
    force = force || !!keep.wantForce;
    keep.wantForce = false;
    var changed = S.lastChange(), now = Date.now(), some = null, text = null, sum = null, bare = null, bareSum = null;
    function hasSome() { if (some === null) some = S.stats().count + S.follows().length > 0; return some; }
    // the whole library as text: made once per call, however many copies are written. bare: the same without the
    // activity notes, for the copy on your account (the notes are kept there apart, encrypted: keepNotes)
    function full() {
      if (text === null) {
        text = S.fullBackup(); sum = hashOf(text.replace(/"exported":\d+,/, ''));
        bare = S.backupWithoutNotes(text); bareSum = bare === text ? sum : hashOf(bare.replace(/"exported":\d+,/, ''));
      }
      return text;
    }
    if (accountReady() && pull.done && !flush) keepNotes(now);
    // (before anything else: a device where nothing changed still looks for the others' changes)
    if (accountReady() && !visit) checkAccount(now);
    if (!changed && !force) return;
    if (hasDataFolder() && (force || ready('local', changed, now, flush)) && hasSome()) {
      keep.local = Math.max(changed, 1);
      keep.localDirty = 0;
      full();
      // nothing actually changed (a setting written again): the file is not written again
      if (force || sum !== keep.localSum) { keep.localSum = sum; bridge.saveData(text, JSON.stringify(keptPdfs())); }
    }
    if (accountReady() && !pull.done) pullFirst();
    if (accountReady() && pull.done && !keep.busy && (force || ready('server', changed, now, flush)) && now - keep.serverTry >= serverWait(force) && hasSome()) {
      var upTo = Math.max(changed, 1);
      full();
      if (!force && bareSum === keep.serverSum) { keep.server = Math.max(keep.server, upTo); keep.serverDirty = 0; }
      else sendCopy(upTo, now);
    }
    if (accountReady() && (force || now - keep.keysAt >= 30000)) { keep.keysAt = now; keysOnStart(); keepKeys(); }

    function sendCopy(upTo, now) {
      var sending = bareSum;
      keep.busy = true;
      keep.serverTry = now;
      pack(bare, guard(function (b) {
        var args = { data: b.data, encoding: b.encoding, papers: S.stats().count };
        if (!keep.noBase) args.base = S.getMeta('account_backup_server_at', '') || null;
        TESS.cloud.rpc('save_backup', args, guard(function (err, saved) {
          keep.busy = false;
          // a server not yet updated does not know base: send without it from now on
          if (err && !keep.noBase && (err.kind === 'PGRST202' || /could not find the function/i.test(err.message || ''))) { keep.noBase = true; keep.serverTry = 0; return; }
          if (err && /conflict/i.test(err.message || '')) {
            // another device saved meanwhile: its copy comes in first (nothing is removed), then this one is sent
            pull.done = false; pull.tried = 0;
            return;
          }
          if (err) { keep.fails++; return; }
          keep.serverSum = sending;
          if (saved && saved.at) S.setMeta('account_backup_server_at', String(saved.at));
          keep.fails = 0;
          keep.server = Math.max(keep.server, upTo);
          if (S.lastChange() <= keep.server) keep.serverDirty = 0;
          S.setMeta('account_backup_at', String(Date.now()));
        }));
      }));
    }
  }

  // ---- the activity notes (what you do with papers: S.track), kept on your account apart from the library copy,
  // encrypted there with the server's key. Once a day at most, and small: the account's notes are fetched and joined
  // with this device's (so two devices add up), then the latest of them that fit are sent. Cleared here: deleted there
  // at once. Nothing reads them yet: they are only kept.
  var NOTES_TEXT = 900000;    // about this much text of notes is sent (the older rows stay on the device)
  var NOTES_SENT = 600000;    // and never more than this once packed (the server's limit)
  var notes = { busy: false, tried: 0, clearTried: 0, text: NOTES_TEXT };
  function keepNotes(now) {
    if (notes.busy) return;
    var due = S.usageDue(now);
    if (!due) return;
    // a try that failed: again after an hour (cleared notes, which are to go from the account soon: after a minute)
    if (due === 'clear' ? now - notes.clearTried < 60000 : now - notes.tried < 3600000) return;
    notes.busy = true;
    function done(ok, cleared) { notes.busy = false; if (ok) { S.usageSynced(Date.now(), cleared); if (cleared) notes.clearTried = 0; else notes.tried = 0; } }
    if (due === 'clear') {
      notes.clearTried = now;
      TESS.cloud.fn('save_notes', { clear: true }, guard(function (err) { done(!err, true); }));
      return;
    }
    notes.tried = now;
    TESS.cloud.fn('get_notes', null, guard(function (err, r) {
      if (err) { done(false); return; }
      function send() {
        var mine = S.usageBackup(notes.text);
        if (!mine) { done(true); return; }
        pack(JSON.stringify(mine), guard(function (b) {
          // too large even so: half as much the next time
          if (b.data.length > NOTES_SENT) { notes.text = Math.max(50000, Math.floor(notes.text / 2)); done(false); return; }
          TESS.cloud.fn('save_notes', { data: b.data, encoding: b.encoding, papers: mine.rows.length }, guard(function (e2) { done(!e2); }));
        }));
      }
      if (!r || !r.data) { send(); return; }
      unpack({ data: r.data, encoding: r.encoding }, guard(function (textIn) {
        try { if (textIn) S.mergeUsage(JSON.parse(textIn)); } catch (e) { /* unreadable: this device's are sent */ }
        send();
      }));
    }));
  }

  // ---- the API keys, kept on your account encrypted (the server encrypts them; only you get them back)
  function keyNames() {
    return ['gemini_key'].concat(T.PROVIDERS.filter(function (p) { return p.id !== 'gemini'; }).map(function (p) { return 'ai_key_' + p.id; }), ['hf_token']);
  }
  function collectKeys() {
    var out = {};
    keyNames().forEach(function (n) {
      var v = '';
      try { v = JSON.parse(bridge.secretGet(n)).value || ''; } catch (e) { v = ''; }
      if (v) out[n] = v;
    });
    var oa = S.getMeta('openalex_key', '');
    if (oa) out.openalex_key = oa;
    return out;
  }
  function hashOf(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return String(h); }
  /** Whether the AI keys are kept on the account: chosen in Library tools; on for those who kept them before. */
  function keysKeptOn() {
    var v = S.getMeta('keep_keys', '');
    return v ? v === '1' : !!S.getMeta('keys_kept', '');
  }
  function setKeysKept(on) {
    S.setMeta('keep_keys', on ? '1' : '0');
    if (on) { S.setMeta('keys_kept', ''); if (accountReady()) keepKeys(); else D.toast('Sign in to the Tesseract network (My network) and your keys are kept there.'); return; }
    S.setMeta('keys_kept', '');
    // the stored copy is replaced by an empty one
    if (accountReady()) TESS.cloud.fn('save_keys', { keys: {} }, guard(function (err) { D.toast(err ? 'The keys on your account could not be removed now; try again later.' : 'Your keys are no longer kept on your account'); }));
  }
  function keepKeys() {
    if (!keysKeptOn()) return;
    var keys = collectKeys(), text = JSON.stringify(keys), hsh = hashOf(text);
    if (!Object.keys(keys).length || S.getMeta('keys_kept', '') === hsh) return;
    TESS.cloud.fn('save_keys', { keys: keys }, guard(function (err) { if (!err) S.setMeta('keys_kept', hsh); }));
  }
  /** Puts back the keys kept on your account, where this phone has none. */
  function takeKeys(quiet) {
    TESS.cloud.fn('get_keys', null, guard(function (err, r) {
      if (err || !r || !r.keys) return;
      var n = 0;
      Object.keys(r.keys).forEach(function (k) {
        var v = String(r.keys[k] || '');
        if (!v) return;
        if (k === 'openalex_key') { if (!S.getMeta('openalex_key', '')) { S.setMeta('openalex_key', v); n++; } return; }
        if (keyNames().indexOf(k) < 0) return;
        var cur = '';
        try { cur = JSON.parse(bridge.secretGet(k)).value || ''; } catch (e) { cur = ''; }
        if (!cur) { bridge.secretSet(k, v); n++; }
      });
      if (n && !quiet) D.toast(plural(n, 'key') + ' brought back from your account');
      if (n && quiet) D.toast('Your keys are back from your Tesseract account');
    }));
  }
  var keysAsked = false;
  function keysOnStart() {
    if (keysAsked || !accountReady()) return;
    keysAsked = true;
    if (!Object.keys(collectKeys()).length) takeKeys(true);
  }

  /** Brings a full backup in, then the PDFs kept in pdf/ for its papers. */
  function bringBack(json, pdfNames, from, quiet) {
    var data;
    try { data = JSON.parse(json); } catch (e) { D.toast('That backup could not be read.'); return []; }
    var present = [];
    try { present = (JSON.parse(bridge.listFiles()).files || []).map(function (f) { return f.name; }); } catch (e) { present = []; }
    var res;
    try { res = S.restoreFull(json, present); } catch (e) { D.toast('That backup could not be read.'); return []; }
    // PDFs: for papers without one here, the file of the same name in pdf/
    var have = {};
    (pdfNames || []).forEach(function (n) { have[n] = true; });
    var want = [];
    (data.refs || []).forEach(function (raw) {
      if (!raw.pdf) return;
      var ref = M.normalizeRef(raw), name = M.pdfDisplayName(ref);
      if (!have[name]) return;
      var id = S.checkDuplicates([ref])[0];
      var cur = id === null ? null : S.get(id);
      if (cur && !cur.pdf) want.push({ id: id, name: name });
    });
    if (want.length && bridge.takePdfs) bridge.takePdfs(JSON.stringify(want));
    refreshLibrary(true);
    if (roots.feed && roots.feed.render) roots.feed.render();
    if (S.follows().length) { scheduleFeed(true); checkFeed(true); }
    var parts = [];
    if (res.added.length) parts.push(plural(res.added.length, 'paper'));
    if (res.follows) parts.push(plural(res.follows, 'author or journal', 'authors and journals') + ' you read');
    if (parts.length || !quiet) D.toast(parts.length ? 'Brought back from ' + from + ': ' + parts.join(', ') + (want.length ? '; PDFs follow' : '') : 'Everything in the ' + from + ' copy was already here');
    keep.local = 0; keepNow(true);
    return missingPdfs(data);
  }

  function pdfsBack(ev) {
    var n = 0;
    (ev.items || []).forEach(function (it) { if (S.get(it.id)) { S.setPdf(it.id, it.file, it.name, it.size); n++; } });
    if (n) { refreshLibrary(false); keep.local = 0; keepNow(true); }
    // from a folder the person chose: say what came of it, also when nothing matched
    if (ev.folder) D.toast(n ? plural(n, 'PDF') + ' imported from ' + ev.folder : 'No PDF in ' + ev.folder + ' matched a paper without one' + (ev.looked ? ' (' + plural(ev.looked, 'PDF') + ' looked at)' : ''));
    else if (n) D.toast(plural(n, 'PDF') + ' brought back');
  }

  /** Papers here without a PDF, as [{ id, name }] under the name Tesseract gives their PDF; with a library file's data,
   *  only those it had a PDF for. */
  function missingPdfs(data) {
    if (!data) return S.all({}).filter(function (r) { return !r.pdf; }).map(function (r) { return { id: r.id, name: M.pdfDisplayName(r) }; });
    var out = [], seen = {};
    (data.refs || []).forEach(function (raw) {
      if (!raw || !raw.pdf) return;
      var ref = M.normalizeRef(raw), id = S.checkDuplicates([ref])[0];
      var cur = id === null ? null : S.get(id);
      if (cur && !cur.pdf && !seen[id]) { seen[id] = 1; out.push({ id: id, name: M.pdfDisplayName(ref) }); }
    });
    return out;
  }
  /** The folder picker for PDFs: any folder, opening at the pdf folder next to the last imported library file. */
  function pickPdfsBack(items) {
    if (!bridge.pickPdfsBack) return;
    if (!items.length) { D.toast('Every paper here has its PDF already.'); return; }
    bridge.pickPdfsBack(JSON.stringify(items));
  }
  /** After importing a library .json: its papers had PDFs that are not here; offer to take them from a folder. */
  function offerPdfs(items) {
    if (!items || !items.length || !bridge.pickPdfsBack) return;
    D.dialog({ title: 'Import the PDFs too?', body: plural(items.length, 'paper') + ' in that file had a PDF. Choose the folder holding them: it opens at the pdf folder next to the file, and you can pick any other.',
      cancel: 'Not now', confirm: 'Choose the PDF folder', onConfirm: guard(function () { pickPdfsBack(items); }) });
  }

  /** Where the library file and its PDFs are saved: any folder; the picker opens at Download/Tesseract. */
  function chooseSaveFolder() {
    var df = dataFolder();
    D.dialog({ title: df.granted ? 'Save somewhere else?' : 'Choose where Tesseract saves',
      body: (df.granted ? 'Now saved in ' + folderName() + '. ' : '') + 'The folder picker opens at Download/Tesseract; pick it or any other folder, tap \u201cUse this folder\u201d, then Allow. Tesseract writes tesseract-library.json and a pdf folder there. If the folder holds a library file already, what it has is brought in first.',
      cancel: 'Cancel', confirm: 'Choose a folder', onConfirm: guard(function () { bridge.pickDataFolder(); }) });
  }

  /** From Download/Tesseract (or a folder from before): allowing the folder once (the picker opens there), then the file is read. */
  var wantLoad = false;
  function restoreFromFolder() {
    if (!hasDataFolder()) return;
    if (dataFolder().granted) { bridge.loadData(); return; }
    wantLoad = true;
    D.dialog({ title: 'Allow ' + folderName(), body: 'Android asks once: the folder picker opens at Download/Tesseract; for a copy kept from before, choose the folder it is in (Download/Eagle or Download/Nightowl). Tap \u201cUse this folder\u201d, then Allow.',
      confirm: 'Continue', onConfirm: guard(function () { bridge.pickDataFolder(); }) });
  }
  function dataFolderAnswer(ev) {
    var load = wantLoad;
    wantLoad = false;
    if (!ev.granted) return;
    // a folder holding a library file: what it has comes in first (bringBack then saves the whole library there)
    if (ev.found) { bridge.loadData(); return; }
    keep.local = 0; keepNow(true);
    if (load) noLibraryFile();
  }
  /** The allowed folder holds no library file: choose the file itself, from any folder. */
  function noLibraryFile() {
    D.dialog({ title: 'No library file there', body: 'There is no library file (tesseract-library.json) in ' + folderName() + '. Choose the file yourself: any library .json or backup .zip, from any folder.',
      confirm: 'Choose a file', onConfirm: guard(function () { bridge.pickRestore(); }) });
  }
  function dataLoaded(ev) {
    if (!ev.ok && /There is no/.test(ev.message || '')) { noLibraryFile(); return; }
    if (!ev.ok) { D.toast(ev.message || 'The library file could not be read.'); return; }
    bringBack(ev.json, ev.pdfs || [], folderName());
  }

  function restoreFromAccount() {
    if (!accountReady()) { D.toast('Sign in to the Tesseract network (My network) to use the copy on your account.'); return; }
    takeKeys(false);
    TESS.cloud.rpc('my_backup', {}, guard(function (err, b) {
      if (err) { D.toast(err.message || 'The copy on your account could not be fetched.'); return; }
      if (!b || !b.data) { D.toast('There is no copy on your account yet.'); return; }
      unpack(b, guard(function (json) {
        if (!json) { D.toast('The copy on your account could not be read.'); return; }
        bringBack(json, [], 'your account');
      }));
    }));
  }

  /** Once, with something in the library: keep it in Download/Tesseract, where it outlives the app. */
  function askDataFolder() {
    if (!hasDataFolder() || WEB || dataFolder().granted || S.getMeta('datafolder_asked', '')) return;
    if (!S.stats().count && !S.follows().length) return;
    S.setMeta('datafolder_asked', '1');
    D.dialog({ title: 'Keep your library safe?', body: 'Tesseract can keep your papers, keywords, notes, what you read and its PDFs in Download/Tesseract, where they stay if the app is deleted or reinstalled. Android asks once: tap \u201cUse this folder\u201d, then Allow.',
      cancel: 'Not now', confirm: 'Choose Download/Tesseract', onConfirm: guard(function () { bridge.pickDataFolder(); }) });
  }

  // =====================================================================
  // In a browser: Back and Forward, links to a tab, keyboard, dropped and pasted citations
  // =====================================================================

  // Each open screen and sheet is one step in the browser's history, so Back (the button, a swipe, Alt+Left) closes
  // the top one instead of leaving Tesseract. Closing one inside the page takes its step back out of the history.
  var hist = { on: false, skip: 0, owed: 0, timer: null, popping: false };
  var TAB_HASH = { folders: 'private', feed: 'public', library: 'search', network: 'network' };
  function historyStep() {
    if (!hist.on || hist.popping) return;
    try { root.history.pushState({ tesseract: stack.length + D.overlayCount() }, ''); } catch (e) { /* not allowed */ }
  }
  function historyOwe() {
    if (!hist.on || hist.popping) return;
    hist.owed++;
    if (hist.timer) return;
    hist.timer = root.setTimeout(function () {
      var n = hist.owed;
      hist.owed = 0; hist.timer = null;
      if (n > 0) { hist.skip++; root.history.go(-n); }
    }, 0);
  }
  function historyTab(name) {
    if (!hist.on || !TAB_HASH[name]) return;
    try { root.history.replaceState(root.history.state, '', '#' + TAB_HASH[name]); } catch (e) { /* not allowed */ }
  }
  function initWeb() {
    if (!root.history || !root.history.pushState) return;
    hist.on = true;
    D.hooks.opened = function () { historyStep(); };
    D.hooks.closed = function (entry, fromHistory) { if (!fromHistory) historyOwe(); };
    try { root.history.replaceState({ tesseract: 0 }, ''); } catch (e) { /* not allowed */ }
    root.addEventListener('popstate', guard(function (e) {
      if (hist.skip) { hist.skip--; return; }
      var before = stack.length + D.overlayCount();
      // Forward (or a step whose screen is gone): nothing to close
      var depth = e.state && typeof e.state.tesseract === 'number' ? e.state.tesseract : 0;
      if (depth >= before) return;
      hist.popping = true;
      var handled = false;
      try {
        if (D.closeTopOverlay(true)) handled = true;
        else handled = back();
      } finally { hist.popping = false; }
      // handled without closing anything (choosing ended, or back to the Personal library): keep a step to come back to
      if (handled && stack.length + D.overlayCount() === before) historyStep();
    }));
    // the app opens on the Personal library (the #tab the address keeps is not followed at start), unless the link asks
    // for a tab with ?open= (private, public, search, network), as a tap on a new-papers notification does
    var want = /[?&]open=(private|public|search|network)\b/.exec(root.location.search || '');
    if (want) {
      var tabOf = { private: 'folders', public: 'feed', search: 'library', network: 'network' }[want[1]];
      try { root.history.replaceState(root.history.state, '', root.location.pathname + (root.location.hash || '')); } catch (e) { /* not allowed */ }
      if (roots[tabOf]) root.setTimeout(guard(function () { if (!tourOn) showRoot(tabOf); }), 0);
    }

    // keys: / searches, 1 to 4 switch tabs, n adds a paper, Esc goes back (sheets close themselves on Esc)
    doc.addEventListener('keydown', guard(function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (e.key === 'Escape') {
        if (D.hasOverlay()) return;
        if (typing) { t.blur(); return; }
        if (pick || stack.length > 1) { e.preventDefault(); back(); }
        return;
      }
      if (typing || D.hasOverlay()) return;
      if (e.key === '/') {
        var cur = top(), box = cur && cur.el.querySelector('input[type=search]');
        if (box) { e.preventDefault(); box.focus(); box.select(); }
      } else if (/^[1-4]$/.test(e.key) && stack.length === 1) {
        var names = ['folders', 'feed', 'library', 'network'];
        if (roots[names[Number(e.key) - 1]]) { e.preventDefault(); showRoot(names[Number(e.key) - 1]); }
      } else if (e.key === 'n') {
        e.preventDefault(); openAddSheet();
      }
    }));

    // a citation file dropped on the page, or citation text pasted outside a text field, is imported as if shared
    function readFiles(list) {
      var files = Array.prototype.slice.call(list || []);
      var pdfs = files.filter(function (f) { return /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; });
      var texts = files.filter(function (f) { return pdfs.indexOf(f) < 0 && f.size < 20 * 1048576; });
      if (pdfs.length && !texts.length) { D.toast('PDFs are not kept in the web version. Drop a citation file (.bib, .ris, .nbib, .enw) instead.'); return; }
      var got = [], left = texts.length;
      texts.forEach(function (f) {
        f.text().then(function (text) { got.push({ name: f.name, text: text, subject: '' }); }, function () { /* unreadable */ })
          .then(function () { if (--left === 0 && got.length) guard(receiveText)(got); });
      });
    }
    doc.addEventListener('dragover', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); doc.body.classList.add('is-drop'); }
    });
    doc.addEventListener('dragleave', function (e) { if (!e.relatedTarget) doc.body.classList.remove('is-drop'); });
    doc.addEventListener('drop', function (e) {
      doc.body.classList.remove('is-drop');
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      readFiles(e.dataTransfer.files);
    });
    doc.addEventListener('paste', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) || D.hasOverlay()) return;
      var cd = e.clipboardData;
      if (!cd) return;
      if (cd.files && cd.files.length) { e.preventDefault(); readFiles(cd.files); return; }
      var text = cd.getData('text/plain');
      if (!text || !text.trim()) return;
      e.preventDefault();
      guard(receiveText)([{ name: '', text: text, subject: '' }]);
    });
  }

  root.__openDetailForTest = function (id) { openDetail(id); };
  TESS.views = { openSuggestions: openSuggestions, scanPreprints: scanPreprints, init: init, back: back, handleEvents: handleEvents, applyTheme: applyTheme, reportError: reportError, keepNow: function (f, flush) { keepNow(!!f, !!flush); }, editJournalGroups: editJournalGroups,
    // Simple or Advanced: which it is, switching it, and the first start's question
    mode: function () { return simple() ? 'simple' : 'advanced'; }, setMode: function (m) { setMode(m, true); }, askMode: askMode };
})(window);
