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

