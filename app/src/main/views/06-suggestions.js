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

