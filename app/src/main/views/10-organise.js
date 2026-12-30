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

