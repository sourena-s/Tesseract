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

