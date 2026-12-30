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
