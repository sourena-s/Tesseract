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

