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

