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
   * The view switch beside the search, in both libraries: its icon shows the view (the boxes, compact by author and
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

