/* Tesseract - searching for articles online (Europe PMC, Crossref, arXiv) and finding free PDFs to download. */
(function (root) {
  'use strict';
  var TESS = root.TESS = root.TESS || {};
  var U = TESS.util, M = TESS.model, P = TESS.parsers, L = TESS.lookup, S = TESS.store;

  var EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=20&query=';

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // ---------------------------------------------------------------- Europe PMC (PubMed, PMC, preprints)

  function epmcToRef(it) {
    var j = it.journalInfo || {}, jj = j.journal || {};
    var authors = ((it.authorList && it.authorList.author) || []).map(function (a) {
      if (a.collectiveName) return a.collectiveName;
      if (a.lastName) return a.lastName + (a.firstName ? ', ' + a.firstName : (a.initials ? ', ' + a.initials : ''));
      return a.fullName || '';
    });
    var book = it.bookOrReportDetails || {};
    var preprint = it.source === 'PPR';
    var ref = M.normalizeRef({
      type: preprint ? 'preprint' : 'article',
      title: /[^.]\.$/.test(it.title || '') ? it.title.slice(0, -1) : it.title, authors: authors,
      journal: preprint ? (book.publisher || 'Preprint') : (jj.title || ''),
      journalAbbr: preprint ? '' : (jj.medlineAbbreviation || jj.isoabbreviation || ''),
      year: it.pubYear || j.yearOfPublication, date: j.printPublicationDate || it.firstPublicationDate,
      volume: j.volume, issue: j.issue, pages: it.pageInfo,
      doi: it.doi, pmid: it.pmid, pmcid: it.pmcid, abstract: it.abstractText,
      keywords: (it.keywordList && it.keywordList.keyword) || [], source: 'pubmed'
    });
    var pdf = [];
    ((it.fullTextUrlList && it.fullTextUrlList.fullTextUrl) || []).forEach(function (u) {
      if (u.documentStyle === 'pdf' && (u.availabilityCode === 'OA' || u.availabilityCode === 'F') && u.url) pdf.push(u.url);
    });
    if (it.pmcid && (it.isOpenAccess === 'Y' || it.inPMC === 'Y')) pdf.push('https://europepmc.org/articles/' + it.pmcid + '?pdf=render');
    ref._pdf = pdf;
    ref._free = it.isOpenAccess === 'Y' || pdf.length > 0;
    return ref;
  }

  function searchEpmc(q, cb) {
    L.get(EPMC + encodeURIComponent(q), 'application/json', function (ev) {
      if (ev.status !== 200) { cb(null); return; }
      try { cb(JSON.parse(ev.body).resultList.result.map(epmcToRef)); } catch (e) { cb(null); }
    });
  }

  // ---------------------------------------------------------------- arXiv

  function text(el, tag) {
    var n = el.getElementsByTagName(tag)[0];
    return n ? n.textContent : '';
  }

  function arxivEntries(xml) {
    var doc = new root.DOMParser().parseFromString(xml, 'application/xml');
    var out = [];
    var entries = doc.getElementsByTagName('entry');
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var idm = /arxiv\.org\/abs\/([^\s]+?)(v\d+)?$/.exec(text(e, 'id').trim());
      if (!idm) continue;
      var authors = [];
      var as = e.getElementsByTagName('author');
      for (var k = 0; k < as.length; k++) authors.push(M.normalizeName(text(as[k], 'name'), true));
      var journalRef = text(e, 'arxiv:journal_ref');
      var ref = M.normalizeRef({
        type: 'preprint', title: text(e, 'title'), authors: authors, year: text(e, 'published'), date: text(e, 'published'),
        journal: 'arXiv', abstract: text(e, 'summary'), doi: '10.48550/arXiv.' + idm[1],
        url: 'https://arxiv.org/abs/' + idm[1], notes: journalRef ? 'Published as: ' + journalRef : '', source: 'doi'
      });
      var published = text(e, 'arxiv:doi');
      if (published) ref.notes = (ref.notes ? ref.notes + '\n' : '') + 'Journal DOI: ' + published.trim();
      ref._pdf = ['https://arxiv.org/pdf/' + idm[1]];
      ref._free = true;
      out.push(ref);
    }
    return out;
  }

  // ---------------------------------------------------------------- what is typed, as each service takes it

  /**
   * The Search tab's words as the services take them. Words and "exact phrases" stay; -word leaves a word out;
   * year:2019-2023 (or year:2021) keeps those years; title:word looks in titles only; author:name among the authors.
   * keyword: and tag: name your own keywords, which the services do not know: they count as plain words. Capital AND,
   * OR, NOT and brackets are passed on as typed.
   * -> { empty, oaSearch, oaFilter, epmc, plain, years }
   */
  function parseOnline(q) {
    var re = /(-?)(?:(title|year|keyword|tag|author):)?(?:"([^"]*)"?|(\S+))/gi, m;
    var pos = [], neg = [], titles = [], authors = [], years = null, notYear = 0;
    // a comma or a bar would end a filter's value (OpenAlex reads them as "and" and "or")
    function clean(t) { return String(t).replace(/[,|"]/g, ' ').replace(/\s+/g, ' ').trim(); }
    function term(t, phrase) { return phrase || /\s/.test(t) ? '"' + t + '"' : t; }
    while ((m = re.exec(String(q || '')))) {
      var phrase = m[3] !== undefined, text = clean(phrase ? m[3] : m[4]);
      if (!text) continue;
      var field = (m[2] || '').toLowerCase(), minus = m[1] === '-';
      if (field === 'year') {
        var ym = /^(\d{4})(?:\s*-\s*(\d{4}))?$/.exec(text);
        if (ym) {
          var a = Number(ym[1]), b = Number(ym[2] || ym[1]);
          if (!minus) years = [Math.min(a, b), Math.max(a, b)]; else if (a === b) notYear = a;
          continue;
        }
        field = '';
      }
      if (field === 'title' && !minus) { titles.push(term(text.replace(/:/g, ' ').replace(/\s+/g, ' ').trim(), phrase)); continue; }
      if (field === 'author' && !minus) { authors.push(term(text.replace(/:/g, ' ').replace(/\s+/g, ' ').trim(), phrase)); continue; }
      (minus ? neg : pos).push(term(text, phrase));
    }
    var plain = pos.join(' ');
    var out = { empty: !(plain || titles.length || authors.length), plain: plain, years: years, oaSearch: plain, oaFilter: '', epmc: '' };
    // OpenAlex: a minus sign does not leave a word out there; NOT does
    if (plain && neg.length) out.oaSearch = '(' + plain + ') NOT ' + (neg.length > 1 ? '(' + neg.join(' OR ') + ')' : neg[0]);
    var filters = [];
    if (years) filters.push('publication_year:' + (years[0] === years[1] ? years[0] : years[0] + '-' + years[1]));
    if (notYear) filters.push('publication_year:!' + notYear);
    if (titles.length) filters.push('title.search:' + encodeURIComponent(titles.join(' ')));
    if (authors.length) filters.push('raw_author_name.search:' + encodeURIComponent(authors.join(' ')));
    out.oaFilter = filters.join(',');
    // Europe PMC: the same, in its own words
    var ep = [];
    if (plain) ep.push(neg.length ? '(' + plain + ')' : plain);
    if (plain) neg.forEach(function (n) { ep.push('NOT ' + n); });
    titles.forEach(function (t) { ep.push('TITLE:' + t); });
    authors.forEach(function (t) { ep.push('AUTH:' + t); });
    if (years) ep.push('PUB_YEAR:[' + years[0] + ' TO ' + years[1] + ']');
    out.epmc = ep.join(' ');
    // Semantic Scholar: plain words
    out.words = pos.concat(titles, authors).join(' ').replace(/"/g, '');
    return out;
  }

  /**
   * A DOI, a PubMed or PubMed Central ID or an arXiv number typed (or pasted as a link) on its own: that one paper,
   * looked up by it instead of searched for. -> { doi } | { pmid } | { pmcid } | null
   */
  function oneId(q) {
    var s = String(q || '').trim();
    if (!s || s.length > 400) return null;
    var ids = P.findIdentifiers(s), pmc = ids.pmcids || [];
    if (ids.dois.length + ids.pmids.length + pmc.length !== 1) return null;
    // nothing else typed beside it: the link, the identifier and its name taken away, no word is left
    var rest = s.replace(/https?:\/\/\S+/g, ' ').replace(/\b10\.\d{4,9}\/\S+/g, ' ').replace(/\b(doi|pmid|pmcid|arxiv)\b\s*:?/ig, ' ')
      .replace(/\bPMC\d+\b/g, ' ').replace(/\d{4}\.\d{4,5}(v\d+)?/g, ' ').replace(/\b\d{5,9}\b/g, ' ');
    if (/[A-Za-z0-9]/.test(rest)) return null;
    return ids.dois.length ? { doi: ids.dois[0] } : ids.pmids.length ? { pmid: ids.pmids[0] } : { pmcid: pmc[0] };
  }

  // ---------------------------------------------------------------- combined search

  // What was found lately, kept for ten minutes: the same words typed again, or a tab left and come back to, are
  // answered from here and ask (and spend) nothing. Only what OpenAlex answered is kept, never a failure.
  var MEMO_MS = 10 * 60000, MEMO_MAX = 40, memo = {}, memoKeys = [];
  function remember(key, value) {
    if (!has(memo, key)) { memoKeys.push(key); if (memoKeys.length > MEMO_MAX) delete memo[memoKeys.shift()]; }
    memo[key] = { at: Date.now(), v: value };
  }
  function recall(key) {
    var e = has(memo, key) ? memo[key] : null;
    return e && Date.now() - e.at < MEMO_MS ? e.v : null;
  }
  function forget() { memo = {}; memoKeys = []; }

  /**
   * Why OpenAlex gave nothing: the day's allowance ('budget'), too many requests at once ('busy'), a key it does not
   * accept ('key'), an error ('refused') or no answer at all ('offline').
   */
  function oaWhy(ev) {
    // the day's allowance used up, in OpenAlex's own words; any other 429 is "too fast", still so after asking again
    if (ev.status === 429) return L.budgetGone(ev) ? 'budget' : 'busy';
    if ((ev.status === 401 || ev.status === 403) && hasKey()) return 'key';
    return ev.status ? 'refused' : 'offline';
  }
  /** That reason in words, for the screens. */
  function trouble(why) {
    if (why === 'budget') {
      return hasKey() ? 'OpenAlex\u2019s allowance for your key is used up for today; it renews at midnight UTC.'
        : 'OpenAlex\u2019s free allowance is used up for today. A free OpenAlex key (Export and settings) gives ten times more.';
    }
    if (why === 'key') return 'OpenAlex does not accept your key. Check it in Export and settings.';
    if (why === 'busy') return 'OpenAlex is busy just now. Try again in a moment.';
    return 'OpenAlex could not be reached.';
  }

  /** The same paper once (by DOI), with its repository copies on it (a dataset at Zenodo ...: TESS.records.joinRepos). */
  function merged(list) { return TESS.records ? TESS.records.joinRepos(TESS.records.mergeByDoi(list)) : list; }

  /** Semantic Scholar's search, the last resort when OpenAlex and Europe PMC have nothing. cb(list | null) */
  function searchSemantic(pq, cb) {
    L.get('https://api.semanticscholar.org/graph/v1/paper/search?limit=25&fields=title,authors,year,venue,externalIds,abstract,publicationDate,openAccessPdf,publicationTypes' +
      (pq.years ? '&year=' + pq.years[0] + '-' + pq.years[1] : '') + '&query=' + encodeURIComponent(pq.words),
      'application/json', function (ev) {
        var data = null;
        if (ev.status === 200) { try { data = JSON.parse(ev.body).data || []; } catch (e) { data = null; } }
        if (!data) { cb(null); return; }
        cb(data.filter(function (p) { return p && p.title; }).map(function (p) {
          var ids = p.externalIds || {};
          var r = M.normalizeRef({
            type: (p.publicationTypes || []).indexOf('JournalArticle') >= 0 || !ids.ArXiv ? 'article' : 'preprint',
            title: p.title, authors: (p.authors || []).map(function (a) { return M.normalizeName(a.name || '', true); }),
            year: p.year, date: p.publicationDate || '', journal: p.venue || '', doi: ids.DOI || (ids.ArXiv ? '10.48550/arXiv.' + ids.ArXiv : ''),
            pmid: ids.PubMed || '', pmcid: ids.PubMedCentral ? 'PMC' + String(ids.PubMedCentral).replace(/^PMC/i, '') : '', abstract: p.abstract || '', source: 'doi'
          });
          r._pdf = p.openAccessPdf && p.openAccessPdf.url ? [p.openAccessPdf.url] : [];
          r._free = !!r._pdf.length;
          return r;
        }));
      });
  }

  function doiPath(doi) { return encodeURIComponent(doi).replace(/%2F/gi, '/').replace(/%3A/gi, ':'); }

  /** One paper by its identifier: OpenAlex's own record of it (which costs nothing), else the DOI or PubMed lookup. */
  function searchOne(id, done) {
    function give(ref, source) { done({ results: [ref], failed: 0, source: source, total: 1, more: false, why: '', exact: true }); }
    function none(err) {
      var off = !!(err && err.kind === 'network');
      done({ results: [], failed: off ? 2 : 0, source: '', total: 0, more: false, why: off ? 'offline' : '', exact: true });
    }
    function lookup() {
      function back(err, ref) {
        if (err || !ref) { none(err); return; }
        var r = M.normalizeRef(ref);
        r._pdf = ref._pdf || []; r._free = !!ref._free;
        give(r, id.doi ? 'the DOI registry' : id.pmid ? 'PubMed' : 'Europe PMC');
      }
      if (id.doi) L.lookupDoi(id.doi, back); else if (id.pmid) L.lookupPmid(id.pmid, back); else L.lookupPmcid(id.pmcid, back);
    }
    if (id.pmcid) { lookup(); return; }
    L.get(oaUrl('works/' + (id.doi ? 'doi:' + doiPath(id.doi) : 'pmid:' + encodeURIComponent(id.pmid)) + '?select=' + OA_FIELDS), 'application/json', function (ev) {
      var ref = null;
      if (ev.status === 200) { try { ref = oaToRef(JSON.parse(ev.body)); } catch (e) { ref = null; } }
      if (ref && ref.title) give(ref, 'OpenAlex'); else lookup();
    });
  }

  var PER_PAGE = 25, MAX_PAGES = 8;

  /**
   * One fast search over OpenAlex (which covers PubMed, Crossref, arXiv and more). Europe PMC, then Semantic Scholar,
   * are asked only when OpenAlex fails (its allowance used up, or no connection). opts.page: a further page (25 each).
   * cb({ results, source, total, more, failed, why, exact }) where failed is 0 (OpenAlex answered), 1 (another service
   * did, or said nothing matches) or 2 (none could be reached); why says what was wrong with OpenAlex (see oaWhy);
   * more: a further page can be asked for; exact: the paper named by a DOI or ID.
   */
  function search(q, cb, opts) {
    opts = opts || {};
    var page = Math.max(1, Math.floor(opts.page || 1));
    function done(res) {
      var dups = S.checkDuplicates(res.results);
      res.results.forEach(function (r, i) { r._inLibrary = dups[i]; });
      cb(res);
    }
    var one = page === 1 ? oneId(q) : null;
    if (one) { searchOne(one, done); return; }
    var pq = parseOnline(q);
    if (pq.empty) { done({ results: [], failed: 0, source: '', total: 0, more: false, why: '' }); return; }
    var key = 'works|' + page + '|' + pq.oaSearch + '|' + pq.oaFilter;
    var had = recall(key);
    if (had) { done({ results: had.results.slice(), failed: 0, source: 'OpenAlex', total: had.total, more: had.more, why: '' }); return; }
    var url = 'works?per-page=' + PER_PAGE + (page > 1 ? '&page=' + page : '') + '&select=' + OA_FIELDS +
      (pq.oaSearch ? '&search=' + encodeURIComponent(pq.oaSearch) : '') + (pq.oaFilter ? '&filter=' + pq.oaFilter : '');
    L.get(oaUrl(url), 'application/json', function (ev) {
      var list = null, count = 0, got = 0;
      if (ev.status === 200) {
        try {
          var d = JSON.parse(ev.body);
          got = d.results.length;
          list = d.results.map(oaToRef).filter(function (r) { return r.title; });
          count = Number(d.meta && d.meta.count) || 0;
        } catch (e) { list = null; }
      }
      if (list) {
        // a further page only after a full one (a short page is the last)
        var kept = { results: merged(list), total: Math.max(count, list.length), more: got >= PER_PAGE && page * PER_PAGE < count && page < MAX_PAGES };
        remember(key, kept);
        done({ results: kept.results.slice(), failed: 0, source: 'OpenAlex', total: kept.total, more: kept.more, why: '' });
        return;
      }
      var why = oaWhy(ev);
      if (page > 1) { done({ results: [], failed: 2, source: '', total: 0, more: false, why: why }); return; }
      searchEpmc(pq.epmc, function (fallback) {
        if (fallback && fallback.length) { done({ results: merged(fallback), failed: 1, source: 'Europe PMC', total: fallback.length, more: false, why: why }); return; }
        searchSemantic(pq, function (ss) {
          if (ss && ss.length) { done({ results: merged(ss), failed: 1, source: 'Semantic Scholar', total: ss.length, more: false, why: why }); return; }
          // nothing found: one of them answered (so nothing matches), or none could be reached
          done({ results: [], failed: fallback || ss ? 1 : 2, source: fallback ? 'Europe PMC' : ss ? 'Semantic Scholar' : '', total: 0, more: false, why: why });
        });
      });
    });
  }

  // ---------------------------------------------------------------- one author's papers

  // family names compared without particles, hyphens, spaces, apostrophes and umlaut spellings: "de Vries" and "De
  // Vries", "Garcia-Lopez" and "Garcia Lopez", "O'Brien" and "OBrien", "Mueller" and "Muller" are the same
  var PARTICLES = /^(van|von|de|der|den|del|della|delle|di|da|du|dos|das|le|la|ten|ter|af|al|el|bin|ibn)\s+/;
  function familyKey(family) {
    var f = U.fold(family).replace(/['\u2019`]/g, '').replace(/[-\s]+/g, ' ').trim();
    while (PARTICLES.test(f)) f = f.replace(PARTICLES, '');
    return f.replace(/ue/g, 'u').replace(/oe/g, 'o').replace(/ae/g, 'a').replace(/[^a-z0-9]/g, '');
  }
  function authorKey(name) {
    var p = M.nameParts(name);
    if (p.literal) {
      // "H. De Vries" without a comma: the last word, with its particles, is the family name
      var words = String(name).trim().split(/\s+/);
      if (words.length > 1) {
        var i = words.length - 1;
        while (i > 1 && PARTICLES.test(U.fold(words[i - 1]) + ' ')) i--;
        p = { family: words.slice(i).join(' '), given: words.slice(0, i).join(' '), literal: false, alt: words.slice(1).join(' ') };
      } else return { family: familyKey(name), initial: '', first: '', literal: true, full: U.fold(name) };
    }
    var first = U.fold(String(p.given).split(/[\s.]+/)[0] || '').replace(/[^a-z-]/g, '');
    return { family: familyKey(p.family), alt: p.alt ? familyKey(p.alt) : '', initial: first.charAt(0), first: first.replace(/-/g, '').length > 1 ? first.replace(/-/g, '') : '', literal: false, full: U.fold(name) };
  }

  /** Same family name and, where both have one, the same first initial; where both have a full first name, the same one
   *  (or one the start of the other: Jon, Jonathan). */
  function sameAuthor(key, name) {
    return sameKey(key, authorKey(name));
  }
  /** As sameAuthor, with the other name's key already worked out (authorKey). */
  function sameKey(key, other) {
    if (key.literal || other.literal) return other.family === key.family || (!key.literal && other.family === key.family && !key.initial);
    // two family names ("Maria Garcia Lopez" written without a comma): all words after the first count as the family name
    if (other.family !== key.family && !(other.alt && other.alt === key.family) && !(key.alt && key.alt === other.family)) return false;
    if (key.initial && other.initial && other.initial !== key.initial) return false;
    if (key.first && other.first && key.first.indexOf(other.first) !== 0 && other.first.indexOf(key.first) !== 0) return false;
    return true;
  }

  function sortDate(r) {
    return r.date || (r.year ? String(r.year) : '');
  }

  function oaAuthorInfo(a) {
    var inst = (a.last_known_institutions && a.last_known_institutions[0]) || (a.affiliations && a.affiliations[0] && a.affiliations[0].institution) || {};
    return {
      id: String(a.id || '').replace(/^.*\//, ''), name: a.display_name || '', orcid: String(a.orcid || '').replace(/^https?:\/\/orcid\.org\//, ''),
      institution: inst.display_name || '', works: a.works_count || 0,
      topics: (a.topics || []).slice(0, 3).map(function (t) { return t.display_name; })
    };
  }

  /**
   * Who exactly this author is. With the paper's DOI the OpenAlex record of that paper names the person, so
   * namesakes are excluded; otherwise people with that name are offered to choose from.
   * cb({ author }) or cb({ candidates }) or cb({ error })
   */
  function resolveAuthor(ref, name, cb) {
    var key = authorKey(name);
    function byName() {
      var p = M.nameParts(name);
      var q = p.literal ? name : (p.given + ' ' + p.family).trim();
      L.get(oaUrl('authors?per-page=10&select=' + OA_AUTHOR + '&search=' + encodeURIComponent(q)), 'application/json', function (ev) {
        var list = [];
        try { list = JSON.parse(ev.body).results.map(oaAuthorInfo); } catch (e) { list = null; }
        if (list === null) { cb({ error: trouble(oaWhy(ev)) }); return; }
        list = list.filter(function (a) { return sameAuthor(key, M.normalizeName(a.name, true)); });
        if (list.length === 1) cb({ author: list[0] }); else cb({ candidates: list });
      });
    }
    if (!ref || (!ref.doi && !ref.pmid)) { byName(); return; }
    var work = ref.doi ? 'works/doi:' + encodeURIComponent(ref.doi).replace(/%2F/gi, '/') : 'works/pmid:' + encodeURIComponent(ref.pmid);
    L.get(oaUrl(work + '?select=authorships'), 'application/json', function (ev) {
      var hit = null;
      try {
        (JSON.parse(ev.body).authorships || []).forEach(function (as) {
          var a = as.author || {};
          var names = [a.display_name || '', as.raw_author_name || ''];
          if (!hit && names.some(function (n) { return n && sameAuthor(key, M.normalizeName(n, true)); })) hit = a;
        });
      } catch (e) { hit = null; }
      if (!hit || !hit.id) { byName(); return; }
      L.get(oaUrl('authors/' + String(hit.id).replace(/^.*\//, '') + '?select=' + OA_AUTHOR), 'application/json', function (ev2) {
        var info = null;
        try { info = oaAuthorInfo(JSON.parse(ev2.body)); } catch (e) { info = { id: String(hit.id).replace(/^.*\//, ''), name: hit.display_name, orcid: '', institution: '', works: 0, topics: [] }; }
        cb({ author: info });
      });
    });
  }

  /** The OpenAlex author with this ORCID. cb({ author }) or cb({ error }) (none: { author: null }). */
  function authorByOrcid(orcid, cb) {
    L.get(oaUrl('authors/orcid:' + encodeURIComponent(orcid) + '?select=' + OA_AUTHOR), 'application/json', function (ev) {
      if (ev.status === 404) { cb({ author: null }); return; }
      var a = null;
      try { a = oaAuthorInfo(JSON.parse(ev.body)); } catch (e) { a = null; }
      if (!a || !a.id) { cb({ error: trouble(oaWhy(ev)) }); return; }
      cb({ author: a });
    });
  }

  /** Keywords as one OpenAlex search: any of them, phrases kept together. */
  function keywordQuery(keywords) {
    // as the reading logic asks OpenAlex: each keyword (or Concept) in its British and American spelling, any one of them
    var list = (keywords || []).map(function (k) { return String(k).replace(/"/g, '').trim(); }).filter(Boolean);
    if (TESS.logic) { var q = TESS.logic.search(list, S.concepts()); if (q) return q; }
    return list.map(function (k) { return '"' + k + '"'; }).join(' OR ');
  }

  /**
   * People whose name matches, and with keywords only those who have at least one paper mentioning any of them.
   * cb({ authors: [info + matching], failed, note })
   */
  function findAuthors(name, keywords, cb) {
    var key = 'authors|' + name + '|' + (keywords || []).join(',');
    var had = recall(key);
    if (had) { cb({ authors: had.slice(), failed: 0 }); return; }
    function give(list) { remember(key, list); cb({ authors: list.slice(), failed: 0 }); }
    L.get(oaUrl('authors?per-page=25&select=' + OA_AUTHOR + '&search=' + encodeURIComponent(name)), 'application/json', function (ev) {
      var list = null;
      try { list = ev.status === 200 ? JSON.parse(ev.body).results.map(oaAuthorInfo) : null; } catch (e) { list = null; }
      if (list === null) { var why = oaWhy(ev); cb({ authors: [], failed: 1, why: why, note: trouble(why) }); return; }
      if (!keywords || !keywords.length || !list.length) { give(list); return; }
      var ids = list.map(function (a) { return a.id; });
      var q = encodeURIComponent(keywordQuery(keywords));
      L.get(oaUrl('works?filter=author.id:' + ids.join('|') + '&search=' + q + '&group_by=authorships.author.id&per-page=200'), 'application/json', function (ev2) {
        var counts = null;
        try {
          counts = {};
          JSON.parse(ev2.body).group_by.forEach(function (g) { counts[String(g.key).replace(/^.*\//, '')] = g.count; });
        } catch (e) { counts = null; }
        if (counts) { finish(counts); return; }
        // grouping refused: ask per person, one small request each
        counts = {};
        var i = 0;
        (function next() {
          if (i >= Math.min(ids.length, 15)) { finish(counts); return; }
          var id = ids[i++];
          L.get(oaUrl('works?per-page=1&select=id&filter=author.id:' + id + '&search=' + q), 'application/json', function (ev3) {
            try { counts[id] = JSON.parse(ev3.body).meta.count; } catch (e) { counts[id] = 0; }
            next();
          });
        })();
      });
      function finish(counts) {
        var out = list.filter(function (a) { return counts[a.id] > 0; });
        out.forEach(function (a) { a.matching = counts[a.id]; });
        out.sort(function (a, b) { return b.matching - a.matching; });
        give(out);
      }
    });
  }

  /** Everything by one OpenAlex person, newest first; with keywords, only papers mentioning any of them. cb({ results, failed, note }) */
  function authorWorks(authorId, cb, keywords) {
    var out = [], page = 1;
    var extra = keywords && keywords.length ? '&search=' + encodeURIComponent(keywordQuery(keywords)) : '';
    (function next() {
      L.get(oaUrl('works?per-page=200&page=' + page + '&sort=publication_date:desc&select=' + OA_FIELDS + '&filter=author.id:' + authorId + extra), 'application/json', function (ev) {
        var list = null, count = 0;
        try { var d = JSON.parse(ev.body); list = d.results.map(oaToRef); count = d.meta.count; } catch (e) { list = null; }
        if (list === null) { cb({ results: marked(out), failed: out.length ? 0 : 1, note: out.length ? '' : trouble(oaWhy(ev)) }); return; }
        out = out.concat(list.filter(function (r) { return r.title; }));
        if (out.length < count && page < 2) { page++; next(); return; }
        cb({ results: marked(out), failed: 0, note: count > out.length ? 'The ' + out.length + ' newest of ' + count + '.' : '' });
      });
    })();
  }

  /**
   * For the deep scan: an author's papers since fromYear (newest first, at most max, 600 by default), each with its
   * authors' OpenAlex ids, names and first institution. cb({ works: [{ id, year, authors: [{ id, name, inst }] }],
   * total, error }) where error is '' or a short reason (only when nothing came).
   */
  function coauthorWorks(authorId, fromYear, cb, max) {
    max = max || 600;
    var out = [], cursor = '*';
    function short(id) { return String(id || '').replace(/^.*\//, ''); }
    (function next() {
      L.get(oaUrl('works?per-page=200&select=id,publication_year,authorships&sort=publication_date:desc&filter=author.id:' + encodeURIComponent(authorId) +
        ',from_publication_date:' + fromYear + '-01-01&cursor=' + encodeURIComponent(cursor)), 'application/json', function (ev) {
        var d = null;
        try { d = JSON.parse(ev.body); } catch (e) { d = null; }
        if (!d || !d.results) {
          cb({ works: out, total: out.length, error: out.length ? '' : (ev.status === 429 ? 'OpenAlex\u2019s free allowance is used up for today' : 'OpenAlex could not be reached') });
          return;
        }
        d.results.forEach(function (w) {
          out.push({ id: short(w.id), year: w.publication_year || 0, authors: (w.authorships || []).map(function (a) {
            var au = a.author || {};
            return { id: short(au.id), name: au.display_name || a.raw_author_name || '', inst: ((a.institutions || [])[0] || {}).display_name || '' };
          }).filter(function (a) { return a.id && a.name; }) });
        });
        cursor = d.meta && d.meta.next_cursor;
        if (cursor && d.results.length && out.length < max) next();
        else cb({ works: out.slice(0, max), total: (d.meta && d.meta.count) || out.length, error: '' });
      });
    })();
  }

  /** What the feed runs for a followed person (by OpenAlex id) or search. keywords: optional list, any one must appear. */
  /** senior: only papers where they are the last or a corresponding author (checked by Feed.java). */
  function authorFollow(author, keywords, senior) {
    return { kind: 'author', label: author.name, oa: 'filter=author.id:' + author.id + (senior ? ';senior' : ''), keywords: keywords || [] };
  }

  function searchFollow(q, keywords) {
    return { kind: 'search', label: q, oa: 'search=' + encodeURIComponent(q), keywords: keywords || [] };
  }

  /** A journal's new papers (OpenAlex source id); keywords: optional, any one must appear in the title or abstract. */
  function journalFollow(source, keywords) {
    return { kind: 'journal', label: M.cleanJournal(source.name), oa: 'filter=primary_location.source.id:' + source.id, keywords: keywords || [] };
  }

  /** Journals by name: [{ id, name, publisher, works }]. */
  /** Journals, and preprint servers (bioRxiv, medRxiv, arXiv: repositories in OpenAlex), by name. */
  function findJournals(q, cb) {
    var key = 'sources|' + q, had = recall(key);
    if (had) { cb(null, had.slice()); return; }
    L.get(oaUrl('sources?per-page=12&select=id,display_name,host_organization_name,works_count&filter=type:journal|repository&search=' + encodeURIComponent(q)), 'application/json', function (ev) {
      if (ev.status !== 200) { cb(new Error(ev.error || 'OpenAlex did not answer'), []); return; }
      var list;
      try {
        list = (JSON.parse(ev.body).results || []).map(function (r) {
          return { id: String(r.id || '').replace(/^.*\//, ''), name: M.cleanJournal(r.display_name || ''), publisher: r.host_organization_name || '', works: r.works_count || 0 };
        }).filter(function (j) { return j.id && j.name; });
      } catch (e) { cb(e, []); return; }
      remember(key, list);
      cb(null, list.slice());
    });
  }

  /** OpenAlex's research fields ([{ id: '28', name: 'Neuroscience' }]), or the subfields of one field. */
  function researchFields(field, cb) {
    var url = oaUrl((field ? 'subfields?filter=field.id:' + encodeURIComponent(field) + '&' : 'fields?') + 'per-page=100&select=id,display_name');
    L.get(url, 'application/json', function (ev) {
      if (ev.status !== 200) { cb(new Error(ev.error || 'OpenAlex did not answer'), []); return; }
      try {
        cb(null, (JSON.parse(ev.body).results || []).map(function (r) {
          return { id: String(r.id || '').replace(/^.*\//, ''), name: r.display_name || '' };
        }).filter(function (f) { return f.id && f.name; }).sort(function (a, b) { return a.name.localeCompare(b.name); }));
      } catch (e) { cb(e, []); }
    });
  }

  /**
   * The journals of a field (or subfield): those that published most of its papers in the last two years (up to 200),
   * by impact: OpenAlex's two-year mean citedness, close to an impact factor. [{ id, name, publisher, impact, h, papers }]
   */
  function fieldJournals(opts, cb) {
    var since = new Date(Date.now() - 730 * 86400000).toISOString().slice(0, 10);
    var by = opts.subfield ? 'primary_topic.subfield.id:' + opts.subfield : 'primary_topic.field.id:' + opts.field;
    L.get(oaUrl('works?filter=' + by + ',type:article,from_publication_date:' + since + '&group_by=primary_location.source.id'), 'application/json', function (ev) {
      if (ev.status !== 200) { cb(new Error(ev.error || 'OpenAlex did not answer'), []); return; }
      var groups;
      try { groups = JSON.parse(ev.body).group_by || []; } catch (e) { cb(e, []); return; }
      var papers = {};
      var ids = groups.map(function (g) { var id = String(g.key || '').replace(/^.*\//, ''); papers[id] = g.count || 0; return id; })
        .filter(function (id) { return /^S\d+$/.test(id); });
      if (!ids.length) { cb(null, []); return; }
      var out = [], left = 0, failed = null;
      for (var i = 0; i < ids.length; i += 50) {
        left++;
        L.get(oaUrl('sources?per-page=50&select=id,display_name,host_organization_name,type,summary_stats&filter=openalex:' + ids.slice(i, i + 50).join('|')), 'application/json', function (sev) {
          if (sev.status !== 200) failed = new Error(sev.error || 'OpenAlex did not answer');
          else {
            try {
              (JSON.parse(sev.body).results || []).forEach(function (r) {
                var id = String(r.id || '').replace(/^.*\//, ''), st = r.summary_stats || {};
                if (r.type !== 'journal' || !r.display_name) return;
                out.push({ id: id, name: M.cleanJournal(r.display_name), publisher: r.host_organization_name || '',
                  impact: Number(st['2yr_mean_citedness']) || 0, h: Number(st.h_index) || 0, papers: papers[id] || 0 });
              });
            } catch (e) { failed = e; }
          }
          if (--left) return;
          if (!out.length && failed) { cb(failed, []); return; }
          out.sort(function (a, b) { return b.impact - a.impact || b.h - a.h; });
          cb(null, out);
        });
      }
    });
  }

  /** A stored feed entry back to a reference. */
  function feedRef(item) {
    try {
      if (item.kind === 'epmc') return epmcToRef(JSON.parse(item.raw));
      if (item.kind === 'openalex') return oaToRef(JSON.parse(item.raw));
      var list = arxivEntries('<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">' + item.raw + '</feed>');
      return list[0] || null;
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- citations (OpenAlex, Europe PMC as fallback)

  var OA = 'https://api.openalex.org/';
  // what an author's record is read for (oaAuthorInfo): asked for alone, a tenth of the whole record
  var OA_AUTHOR = 'id,display_name,orcid,last_known_institutions,affiliations,works_count,topics';
  var OA_FIELDS = 'id,doi,display_name,publication_year,publication_date,type,authorships,primary_location,biblio,ids,abstract_inverted_index,best_oa_location,open_access,is_retracted';

  function oaKey() {
    // the key, if any, and your email (as set for Unpaywall): OpenAlex's polite pool answers faster and more reliably
    var k = S.getMeta('openalex_key', ''), m = S.getMeta('unpaywall_email', '');
    return (k ? '&api_key=' + encodeURIComponent(k) : '') + (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) ? '&mailto=' + encodeURIComponent(m) : '');
  }
  /**
   * An OpenAlex address with your key (and email) on it. Every OpenAlex call is made through here: one without the key
   * would spend the small allowance OpenAlex gives without one, also for people who have a key.
   */
  function oaUrl(rest) {
    var k = oaKey();
    return OA + rest + (k ? (rest.indexOf('?') < 0 ? '?' + k.slice(1) : k) : '');
  }
  function hasKey() { return !!S.getMeta('openalex_key', ''); }

  function invertedAbstract(inv) {
    if (!inv) return '';
    var words = [];
    Object.keys(inv).forEach(function (w) { inv[w].forEach(function (i) { words[i] = w; }); });
    return words.join(' ').replace(/\s+/g, ' ').trim();
  }

  /** The first author's institution and the corresponding author's, from OpenAlex's author list (or null). */
  function affilOf(list) {
    list = list || [];
    function inst(a) {
      if (!a) return '';
      var i = (a.institutions || [])[0];
      if (i && i.display_name) return i.display_name;
      if (a.inst) return a.inst;   // the compact record of the Public library
      return (a.raw_affiliation_strings || [])[0] || '';
    }
    var first = inst(list[0]), at = -1;
    for (var k = 0; k < list.length; k++) if (list[k] && list[k].is_corresponding) { at = k; break; }
    var corr = at >= 0 ? inst(list[at]) : '';
    if (!first && !corr) return null;
    return { first: first, corr: corr, corrAt: corr ? at : -1 };
  }

  function oaToRef(w) {
    var src = (w.primary_location && w.primary_location.source) || {};
    var b = w.biblio || {}, ids = w.ids || {};
    var TYPE = { article: 'article', preprint: 'preprint', 'book-chapter': 'chapter', book: 'book', dataset: 'dataset', dissertation: 'thesis', report: 'report', review: 'article' };
    var ref = M.normalizeRef({
      type: TYPE[w.type] || 'article', title: w.display_name,
      authors: (w.authorships || []).map(function (a) { return M.normalizeName((a.author && a.author.display_name) || '', true); }),
      year: w.publication_year, date: w.publication_date, journal: src.display_name || '',
      volume: b.volume, issue: b.issue, pages: b.first_page ? b.first_page + (b.last_page && b.last_page !== b.first_page ? '-' + b.last_page : '') : '',
      doi: w.doi, pmid: ids.pmid, pmcid: ids.pmcid, abstract: w.abstract || invertedAbstract(w.abstract_inverted_index), source: 'doi',
      // its page at the publisher (a DOI address is dropped by normalizeRef: the DOI says it)
      url: (w.primary_location && w.primary_location.landing_page_url) || ''
    });
    var af = affilOf(w.authorships);
    if (af) ref.affil = M.normalizeRef({ affil: af }).affil;
    var pdf = w.best_oa_location && w.best_oa_location.pdf_url;
    ref._pdf = pdf ? [pdf] : [];
    ref._free = !!(w.open_access && w.open_access.is_oa);
    ref._oaType = w.type || '';   // OpenAlex's own type (erratum, retraction ...): notices go last in the Public library
    if (w.is_retracted) ref.retracted = true;
    // kept at a repository that is not a preprint server (a dataset at Zenodo, a record at the NIMH Data Archive): a
    // purple chip on the paper of the same title when that paper is there too (TESS.records.joinRepos)
    var pl = w.primary_location || {}, page = pl.landing_page_url || (ref.doi ? 'https://doi.org/' + ref.doi : '');
    if (src.type === 'repository' && w.type !== 'preprint' && page && !(TESS.records && TESS.records.isPreprint(ref)) && !PREPRINT_HOST.test(hostOf(page))) {
      ref._repo = { name: repoName(src.display_name), url: page };
    }
    return ref;
  }
  /** A repository's name without its host or the word itself: "Zenodo (CERN ...)" is Zenodo. */
  function repoName(s) {
    var n = String(s || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+repository$/i, '').replace(/\s+/g, ' ').trim();
    return n || 'Repository';
  }
  function hostOf(url) { var m = /^https?:\/\/([^/?#]+)/i.exec(url || ''); return m ? m[1].toLowerCase() : ''; }

  function oaList(filter, sort, cb) {
    L.get(oaUrl('works?per-page=100&select=' + OA_FIELDS + '&filter=' + filter + (sort ? '&sort=' + sort : '')), 'application/json', function (ev) {
      if (ev.status !== 200) { cb(null, ev.status); return; }
      try { cb(JSON.parse(ev.body).results.map(oaToRef)); } catch (e) { cb(null, 0); }
    });
  }

  function epmcCitationList(ref, which, cb) {
    if (!ref.pmid) { cb(null); return; }
    L.get('https://www.ebi.ac.uk/europepmc/webservices/rest/MED/' + ref.pmid + '/' + which + '?format=json&pageSize=200', 'application/json', function (ev) {
      try {
        var d = JSON.parse(ev.body);
        var list = which === 'references' ? d.referenceList.reference : d.citationList.citation;
        cb((list || []).filter(function (x) { return x.title; }).map(function (x) {
          var r = M.normalizeRef({
            title: /[^.]\.$/.test(x.title) ? x.title.slice(0, -1) : x.title,
            authors: String(x.authorString || '').replace(/\.$/, '').split(/,\s*/),
            journal: x.journalAbbreviation || '', year: x.pubYear, volume: x.volume, issue: x.issue, pages: x.pageInfo,
            doi: x.doi, pmid: x.source === 'MED' ? x.id : '', source: 'pubmed'
          });
          r._pdf = []; r._free = false;
          return r;
        }));
      } catch (e) { cb(null); }
    });
  }

  /** The reference list a publisher deposited with Crossref. cb(list | null) */
  function crossrefReferences(doi, cb) {
    L.get('https://api.crossref.org/works/' + encodeURIComponent(doi).replace(/%2F/gi, '/'), 'application/json', function (ev) {
      var m = null;
      try { m = ev.status === 200 ? JSON.parse(ev.body).message : null; } catch (e) { m = null; }
      if (!m || !m.reference) { cb(null); return; }
      cb(m.reference.map(function (x) {
        var title = x['article-title'] || x['volume-title'] || '';
        if (!title && x.unstructured) title = String(x.unstructured).replace(/<[^>]+>/g, '').slice(0, 240);
        if (!title) return null;
        var r = M.normalizeRef({ title: title, authors: x.author ? [M.normalizeName(x.author, true)] : [], journal: x['journal-title'] || '', year: x.year || '',
          volume: x.volume || '', pages: x['first-page'] || '', doi: x.DOI || '', source: 'doi' });
        r._pdf = []; r._free = false;
        return r;
      }).filter(Boolean));
    });
  }

  function newestFirst(list) {
    return list.slice().sort(function (a, b) { var x = sortDate(a), y = sortDate(b); return x < y ? 1 : x > y ? -1 : 0; });
  }

  function marked(list) {
    var dups = S.checkDuplicates(list);
    list.forEach(function (r, i) { r._inLibrary = dups[i]; });
    return list;
  }

  /** which: 'references' (what this paper cites) or 'citations' (what cites it). cb({ results, failed, note }) */
  function citations(ref, which, cb) {
    function fallback(note) {
      epmcCitationList(ref, which, function (list) {
        if ((list === null || !list.length) && which === 'references' && ref.doi) {
          crossrefReferences(ref.doi, function (cr) {
            if (cr && cr.length) { cb({ results: marked(cr), failed: 0, note: 'From Crossref, as the publisher lists them.' }); return; }
            if (list === null) { cb({ results: [], failed: 1, note: note }); return; }
            cb({ results: [], failed: 0, note: note });
          });
          return;
        }
        if (list === null) { cb({ results: [], failed: 1, note: note }); return; }
        cb({ results: marked(which === 'citations' ? newestFirst(list) : list), failed: 0, note: 'From Europe PMC.' });
      });
    }
    var id = ref.doi ? 'doi:' + ref.doi : (ref.pmid ? 'pmid:' + ref.pmid : '');
    if (!id) { cb({ results: [], failed: 0, note: 'This reference has no DOI or PubMed ID to look it up by.' }); return; }
    L.get(oaUrl('works/' + encodeURIComponent(id).replace(/%3A/i, ':').replace(/%2F/gi, '/') + '?select=id,referenced_works,cited_by_count'), 'application/json', function (ev) {
      var work = null;
      try { work = ev.status === 200 ? JSON.parse(ev.body) : null; } catch (e) { work = null; }
      if (!work) { fallback(ev.status === 429 || ev.status === 401 || ev.status === 403 ? trouble(oaWhy(ev)) : 'OpenAlex does not know this paper.'); return; }
      var wid = String(work.id || '').replace(/^.*\//, '');
      if (which === 'citations') {
        oaList('cites:' + wid, 'publication_date:desc', function (list, status) {
          if (list === null) { fallback('OpenAlex did not answer (' + status + ').'); return; }
          cb({ results: marked(list), failed: 0, note: (work.cited_by_count > list.length ? 'The ' + list.length + ' newest of ' + work.cited_by_count + '. ' : '') + 'From OpenAlex.' });
        });
        return;
      }
      var refs = (work.referenced_works || []).map(function (u) { return String(u).replace(/^.*\//, ''); });
      if (!refs.length) { fallback('OpenAlex lists no references for this paper.'); return; }
      var chunks = [], out = [];
      for (var i = 0; i < refs.length; i += 50) chunks.push(refs.slice(i, i + 50));
      var c = 0;
      (function next() {
        if (c >= chunks.length) { cb({ results: marked(newestFirst(out)), failed: 0, note: 'From OpenAlex.' }); return; }
        oaList('openalex:' + chunks[c++].join('|'), '', function (list) { out = out.concat(list || []); next(); });
      })();
    });
  }

  // ---------------------------------------------------------------- finding a free PDF

  function arxivId(ref) {
    var m = /^10\.48550\/arxiv\.(.+)$/i.exec(ref.doi || '') || /arxiv\.org\/(?:abs|pdf)\/([^\s?#]+?)(?:v\d+)?(?:\.pdf)?$/i.exec(ref.url || '');
    return m ? m[1] : '';
  }

  var PMC_HOST = /(^|\.)(europepmc\.org|ebi\.ac\.uk|ncbi\.nlm\.nih\.gov)$/i;
  var PREPRINT_HOST = /(^|\.)(arxiv\.org|biorxiv\.org|medrxiv\.org|researchsquare\.com|preprints\.org|ssrn\.com|osf\.io|chemrxiv\.org)$/i;

  function host(u) {
    var m = /^https?:\/\/([^\/?#:]+)/i.exec(u || '');
    return m ? m[1] : '';
  }

  /** publisher < PubMed Central < preprint server < other repository */
  function kindOf(u) {
    var hst = host(u);
    if (PMC_HOST.test(hst)) return 1;
    if (PREPRINT_HOST.test(hst)) return 2;
    return 0;
  }

  /**
   * Addresses that may serve this article's PDF, in the order they are tried:
   * the publisher's own free copy, then PubMed Central, then preprint servers, then other repositories.
   * The downloader checks each answer really is a PDF, so a paywalled link just falls through. cb(urls)
   *
   * The services (Unpaywall, Crossref, Europe PMC, bioRxiv) are asked at the same time, not one after the other: what
   * they say is then read in the same fixed order, so the list comes out the same and sooner.
   */
  function findPdf(ref, cb) {
    var buckets = [[], [], [], []], seen = {};
    function add(u, kind) {
      if (!u || !/^https?:\/\//i.test(u) || seen[u]) return;
      seen[u] = true;
      buckets[kind === undefined ? kindOf(u) : kind].push(u);
    }
    (ref._pdf || []).forEach(function (u) { add(u); });
    var ax = arxivId(ref), only = !!ref._published;   // (only the published version: no preprint's copy)
    if (ax) add('https://arxiv.org/pdf/' + ax, 2);
    if (ref.pmcid) add('https://europepmc.org/articles/' + ref.pmcid + '?pdf=render', 1);

    // a preprint that has since been published: look for the journal version first
    var journalDoi = /Journal DOI: (10\.\S+)/.exec(ref.notes || '');
    var dois = [];
    if (journalDoi) dois.push(U.cleanDoi(journalDoi[1]));
    if (ref.doi && !ax && !/^10\.(?:1101|64898)\/\d/.test(ref.doi)) dois.push(ref.doi);

    var email = S.getMeta('unpaywall_email', '');
    // each lookup answers done(found, more): found = [[url, kind], ...]; more = lookups to make after this round
    function unpaywall(doi) {
      return function (done) {
        L.get('https://api.unpaywall.org/v2/' + encodeURIComponent(doi) + '?email=' + encodeURIComponent(email), 'application/json', function (ev) {
          var found = [];
          try {
            (JSON.parse(ev.body).oa_locations || []).forEach(function (l) {
              if (l.url_for_pdf && !(only && l.version === 'submittedVersion')) found.push([l.url_for_pdf, l.host_type === 'publisher' ? 0 : (kindOf(l.url_for_pdf) || 3)]);
            });
          } catch (e) { /* no luck */ }
          done(found);
        });
      };
    }
    function crossref(doi) {
      return function (done) {
        L.get('https://api.crossref.org/works/' + encodeURIComponent(doi).replace(/%2F/gi, '/'), 'application/json', function (ev) {
          var found = [];
          try {
            (JSON.parse(ev.body).message.link || []).forEach(function (l) {
              if (l['content-type'] === 'application/pdf' && l['intended-application'] !== 'text-mining') found.push([l.URL, 0]);
            });
          } catch (e) { /* no luck */ }
          done(found);
        });
      };
    }
    function publisher(doi) { return email ? [unpaywall(doi), crossref(doi)] : [crossref(doi)]; }
    function epmc(done) {
      var q = ref.doi ? 'DOI:"' + ref.doi + '"' : 'EXT_ID:' + ref.pmid + ' AND SRC:MED';
      L.get(EPMC + encodeURIComponent(q), 'application/json', function (ev) {
        var found = [];
        try {
          var hit = JSON.parse(ev.body).resultList.result[0];
          if (hit) epmcToRef(hit)._pdf.forEach(function (u) { found.push([u, undefined]); });
        } catch (e) { /* no luck */ }
        done(found);
      });
    }
    function biorxiv(done) {
      var server = /medrxiv/i.test(ref.journal + ref.publisher) ? 'medrxiv' : 'biorxiv';
      L.get('https://api.biorxiv.org/details/' + server + '/' + ref.doi, 'application/json', function (ev) {
        var found = [], more = [];
        try {
          var col = JSON.parse(ev.body).collection || [];
          var last = col[col.length - 1];
          // the journal version it became: its publisher's free copy is looked for next
          if (last && last.published && last.published !== 'NA') more = publisher(U.cleanDoi(last.published));
          if (last) found.push(['https://www.' + (last.server || server).toLowerCase() + '.org/content/' + ref.doi + 'v' + last.version + '.full.pdf', 2]);
        } catch (e) { /* no luck */ }
        done(found, more);
      });
    }
    var jobs = [];
    dois.forEach(function (d) { jobs = jobs.concat(publisher(d)); });
    if (!ref.pmcid && (ref.doi || ref.pmid)) jobs.push(epmc);
    if (/^10\.(?:1101|64898)\/\d/.test(ref.doi || '')) jobs.push(biorxiv);

    /** A round of lookups, all asked at once; their answers taken in the order the lookups were listed. */
    function round(list, then) {
      if (!list.length) { then(); return; }
      var left = list.length, answers = [], next = [];
      list.forEach(function (job, i) {
        var answered = false;
        job(function (found, more) {
          if (answered) return;
          answered = true;
          answers[i] = found || [];
          if (more && more.length) next = next.concat(more);
          if (--left) return;
          answers.forEach(function (a) { a.forEach(function (x) { add(x[0], x[1]); }); });
          round(next, then);
        });
      });
    }
    round(jobs, function () { cb(buckets[0].concat(buckets[1], only ? [] : buckets[2], buckets[3]).slice(0, 10)); });
  }

  TESS.online = { oaUrl: oaUrl, OA_FIELDS: OA_FIELDS, parseOnline: parseOnline, oneId: oneId, forget: forget, trouble: trouble, hasKey: hasKey,
    citations: citations, oaToRef: oaToRef, authorFollow: authorFollow, coauthorWorks: coauthorWorks, authorByOrcid: authorByOrcid, searchFollow: searchFollow, journalFollow: journalFollow, findJournals: findJournals, researchFields: researchFields, fieldJournals: fieldJournals, feedRef: feedRef, search: search,
    resolveAuthor: resolveAuthor, sameKey: sameKey, authorWorks: authorWorks, findAuthors: findAuthors, keywordQuery: keywordQuery, sameAuthor: sameAuthor, authorKey: authorKey, findPdf: findPdf, kindOf: kindOf, searchEpmc: searchEpmc, epmcToRef: epmcToRef, arxivEntries: arxivEntries };
})(typeof window !== 'undefined' ? window : global);
