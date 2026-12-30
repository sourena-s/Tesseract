/* Tesseract - a paper's full record, gathered from several sources and merged by DOI: OpenAlex, Crossref (with its
   notices: retractions, corrections and journal versions of preprints), PubMed and Semantic Scholar. Used when a paper
   is opened, so shared and received papers (which travel as title, journal and DOI only) show their abstract too. */
(function (root) {
  'use strict';
  var TESS = root.TESS = root.TESS || {};
  var U = TESS.util, M = TESS.model, L = TESS.lookup, S = TESS.store;

  // every OpenAlex address through online.js, which puts your key on it
  function oa(rest) { return TESS.online && TESS.online.oaUrl ? TESS.online.oaUrl(rest) : 'https://api.openalex.org/' + rest; }
  var OA_SELECT = 'id,doi,display_name,publication_year,publication_date,type,authorships,primary_location,ids,abstract_inverted_index,best_oa_location,is_retracted,referenced_works_count';
  var SS = 'https://api.semanticscholar.org/graph/v1/paper/';
  var KEEP = 14 * 24 * 3600 * 1000, MAX = 120;
  var memory = {}, waiting = {};

  /** A preprint by its DOI or server. */
  // (bioRxiv and medRxiv: 10.1101 and a number, since December 2025 10.64898; 10.1101 and letters are the Cold Spring
  // Harbor journals, as Genome Research, 10.1101/gr.123)
  var PREPRINT_DOI = /^10\.(?:(?:1101|64898)\/(?=\d)|(?:48550|21203|31234|20944|22541|31219|26434|36227|31730|2139\/ssrn)\/)/i;
  var PREPRINT_NAME = /^(biorxiv|medrxiv|arxiv|research square|preprints|ssrn|chemrxiv|psyarxiv|osf preprints|socarxiv|authorea|eartharxiv|techrxiv)\b/i;
  function isPreprint(r) {
    return r.type === 'preprint' || PREPRINT_DOI.test(r.doi || '') || PREPRINT_NAME.test(String(r.journal || '').trim());
  }

  function keyOf(ref) {
    var d = U.cleanDoi(ref.doi || '');
    return d ? 'doi:' + d.toLowerCase() : ref.pmid ? 'pmid:' + ref.pmid : '';
  }
  function doiPath(doi) { return encodeURIComponent(doi).replace(/%2F/gi, '/'); }

  var disk = null;   // meta records, read once
  function stored() {
    if (disk) return disk;
    try { var o = JSON.parse(S.getMeta('records', '') || '{}'); disk = o && typeof o === 'object' ? o : {}; } catch (e) { disk = {}; }
    return disk;
  }
  function keep(k, rec) {
    var all = stored();
    all[k] = rec;
    disk = all;
    var keys = Object.keys(all);
    if (keys.length > MAX) {
      keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); });
      keys.slice(0, keys.length - MAX).forEach(function (x) { delete all[x]; });
    }
    try { S.setMeta('records', JSON.stringify(all)); } catch (e) { /* the record is still in memory */ }
  }

  /** The record already gathered (this visit or within two weeks), or null. */
  function known(ref) {
    var k = keyOf(ref);
    if (!k) return null;
    if (memory[k]) return memory[k];
    var o = stored()[k];
    if (o && Date.now() - (o.at || 0) < KEEP) { memory[k] = o; return o; }
    return null;
  }

  function invertedAbstract(inv) {
    if (!inv) return '';
    var words = [];
    Object.keys(inv).forEach(function (w) { (inv[w] || []).forEach(function (i) { words[i] = w; }); });
    return words.filter(function (w) { return w !== undefined; }).join(' ').trim();
  }
  /** Crossref abstracts are JATS: tags off, paragraphs kept, a leading "Abstract" dropped. */
  function jatsText(s) {
    return String(s || '').replace(/<\/(jats:)?(p|sec|title)>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').replace(/^\s*abstract\s*\n*/i, '').trim();
  }
  function cleanOrcid(s) { var m = /(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i.exec(String(s || '')); return m ? m[1].toUpperCase() : ''; }
  function surname(name) {
    var n = String(name || '');
    return U.fold(n.indexOf(',') >= 0 ? n.split(',')[0] : n.trim().split(/\s+/).pop() || '');
  }

  /** The same surname and first initial (two Wangs on one paper are two people). */
  function samePerson(a, b) {
    function initial(n) { var p = String(n || '').split(','); return U.fold((p.length > 1 ? p[1] : p[0]).trim().split(/\s+/)[0] || '').charAt(0); }
    return surname(a) === surname(b) && initial(a) === initial(b);
  }

  function getJson(url, cb) {
    L.get(url, 'application/json', function (ev) {
      var o = null;
      if (ev.status === 200) { try { o = JSON.parse(ev.body); } catch (e) { o = null; } }
      cb(o, ev.status);
    });
  }

  /** The other version of a paper (the journal version of a preprint, or its preprint): where it appeared and its free PDF. */
  function version(doi, cb) {
    getJson(oa('works/doi:' + doiPath(doi) + '?select=doi,display_name,primary_location,best_oa_location,locations,publication_date'), function (w) {
      var loc = (w && w.primary_location) || {};
      // OpenAlex may answer a preprint's DOI with the journal version, the preprint being one of its locations
      if (w && U.cleanDoi(w.doi || '').toLowerCase() !== doi.toLowerCase()) {
        var low = doi.toLowerCase();
        loc = (w.locations || []).filter(function (l) {
          return String(l.landing_page_url || '').toLowerCase().indexOf(low) >= 0 || String(l.pdf_url || '').toLowerCase().indexOf(low) >= 0;
        })[0] || (w.locations || []).filter(function (l) { return l.version === 'submittedVersion' || (l.source && l.source.type === 'repository'); })[0] || {};
      } else if (w && w.best_oa_location && w.best_oa_location.pdf_url) loc = { source: loc.source, pdf_url: w.best_oa_location.pdf_url };
      var name = (loc.source && loc.source.display_name) || '';
      if (!name && /^10\.(?:1101|64898)\/\d/.test(doi)) name = 'bioRxiv or medRxiv';
      cb({ doi: doi, journal: M.cleanJournal ? M.cleanJournal(name) : name, date: (w && w.publication_date) || '',
        pdf: loc.pdf_url || '', url: M.bestUrl({ doi: doi }) });
    });
  }

  /**
   * Gathers the full record of a paper with a DOI or PubMed ID. cb(rec) with rec = { abstract, sources: [names],
   * orcids: [{ name, orcid }], retracted, notices: [as notices.check], references, pdf, published: { doi, journal, pdf, url } | null,
   * preprint: { doi, journal, pdf, url } | null }, or null when it has neither identifier.
   */
  function full(ref, cb) {
    var k = keyOf(ref);
    if (!k) { cb(null); return; }
    var have = known(ref);
    if (have) { cb(have); return; }
    if (waiting[k]) { waiting[k].push(cb); return; }
    waiting[k] = [cb];
    var doi = U.cleanDoi(ref.doi || '');
    var rec = { at: Date.now(), abstract: '', sources: [], orcids: [], retracted: false, notices: [], references: 0, pdf: '', published: null, preprint: null };
    var otherDoi = { published: '', preprint: '' };
    var crossref = null, steps = [];
    function orcid(name, id) {
      id = cleanOrcid(id);
      if (!id || !name) return;
      if (!rec.orcids.some(function (o) { return o.orcid === id || samePerson(o.name, name); })) rec.orcids.push({ name: name, orcid: id });
    }
    function from(name) { if (rec.sources.indexOf(name) < 0) rec.sources.push(name); }

    // OpenAlex and Crossref asked at the same time (not one after the other), then read in that order (OpenAlex's
    // abstract first)
    if (doi) steps.push(function (next) {
      var got = 0, oaW = null, crM = null, both = /^10\.48550\//i.test(doi) ? 1 : 2;
      function done() {
        if (++got < both) return;
        var w = oaW;
        if (w) {
          from('OpenAlex');
          rec.abstract = invertedAbstract(w.abstract_inverted_index);
          if (rec.abstract) rec.abstractFrom = 'OpenAlex';
          rec.retracted = !!w.is_retracted;
          rec.references = w.referenced_works_count || 0;
          rec.pdf = (w.best_oa_location && w.best_oa_location.pdf_url) || '';
          (w.authorships || []).forEach(function (a) { if (a.author) orcid(a.author.display_name, a.author.orcid); });
        }
        var m = crM;
        if (m) {
          crossref = m;
          from('Crossref');
          if (!rec.abstract && m.abstract) { rec.abstract = jatsText(m.abstract); rec.abstractFrom = 'Crossref'; }
          (m.author || []).forEach(function (a) { if (a.ORCID) orcid([a.given, a.family].filter(Boolean).join(' '), a.ORCID); });
          if (!rec.references) rec.references = m['reference-count'] || (m.reference || []).length || 0;
          var rel = m.relation || {};
          (rel['is-preprint-of'] || []).forEach(function (r) { if (r['id-type'] === 'doi' && r.id && !otherDoi.published) otherDoi.published = U.cleanDoi(r.id); });
          (rel['has-preprint'] || []).forEach(function (r) { if (r['id-type'] === 'doi' && r.id && !otherDoi.preprint) otherDoi.preprint = U.cleanDoi(r.id); });
        }
        if (w || m) rec.people = ends(w && w.authorships, m && m.author);
        next();
      }
      getJson(oa('works/doi:' + doiPath(doi) + '?select=' + OA_SELECT), function (w) { oaW = w; done(); });
      if (both === 2) getJson('https://api.crossref.org/works/' + doiPath(doi), function (o) { crM = o && o.message; done(); });
    });
    // notices: retractions, corrections, the journal version of a preprint (bioRxiv, arXiv)
    // (a paper of your library checked in the last 14 days: its notices as they are, not asked again)
    var fresh = ref.checked && Date.now() - Number(ref.checked) < 14 * 86400000 && Array.isArray(ref.notices);
    if (doi && TESS.notices && fresh) steps.push(function (next) {
      rec.notices = ref.notices.slice();
      if (rec.notices.some(function (n) { return n.type === 'retraction' || n.type === 'withdrawal' || n.type === 'removal'; })) rec.retracted = true;
      rec.notices.forEach(function (n) { if (n.type === 'published' && n.doi && !otherDoi.published) otherDoi.published = n.doi; });
      next();
    });
    if (doi && TESS.notices && !fresh) steps.push(function (next) {
      TESS.notices.check({ doi: doi, journal: ref.journal, publisher: ref.publisher }, function (list) {
        rec.notices = list || [];
        if (rec.notices.some(function (n) { return n.type === 'retraction' || n.type === 'withdrawal' || n.type === 'removal'; })) rec.retracted = true;
        rec.notices.forEach(function (n) { if (n.type === 'published' && n.doi && !otherDoi.published) otherDoi.published = n.doi; });
        next();
      }, crossref);
    });
    // PubMed: the abstract, when the others have none
    steps.push(function (next) {
      if (rec.abstract) { next(); return; }
      function take(err, pm) {
        if (!err && pm && pm.abstract) { rec.abstract = pm.abstract; rec.abstractFrom = 'PubMed'; from('PubMed'); }
        next();
      }
      if (ref.pmid) { L.lookupPmid(ref.pmid, take); return; }
      if (!doi || !L.pubmedFor) { next(); return; }
      L.pubmedFor(doi, take);
    });
    // Semantic Scholar: the last resort for an abstract, and ORCID-less author lists stay as they are
    steps.push(function (next) {
      if (rec.abstract) { next(); return; }
      var id = doi ? 'DOI:' + doi : 'PMID:' + ref.pmid;
      getJson(SS + encodeURIComponent(id).replace(/%3A/i, ':').replace(/%2F/gi, '/') + '?fields=abstract,tldr,openAccessPdf,externalIds', function (p) {
        if (p) {
          if (p.abstract) { rec.abstract = String(p.abstract).trim(); rec.abstractFrom = 'Semantic Scholar'; from('Semantic Scholar'); }
          else if (p.tldr && p.tldr.text) { rec.summary = String(p.tldr.text).trim(); from('Semantic Scholar'); }
          if (!rec.pdf && p.openAccessPdf && p.openAccessPdf.url) rec.pdf = p.openAccessPdf.url;
        }
        next();
      });
    });
    // the other version: a preprint's journal version, or a journal paper's preprint
    steps.push(function (next) {
      var which = isPreprint(ref) ? 'published' : 'preprint';
      var d = otherDoi[which];
      if (!d || d.toLowerCase() === doi.toLowerCase()) { next(); return; }
      version(d, function (v) { rec[which] = v; next(); });
    });
    var i = 0;
    (function next() {
      if (i < steps.length) { steps[i++](next); return; }
      memory[k] = rec;
      if (rec.sources.length) keep(k, rec);
      var list = waiting[k] || [];
      delete waiting[k];
      list.forEach(function (f) { try { f(rec); } catch (e) { /* one listener failing leaves the others */ } });
    })();
  }

  /** The first and last author as OpenAlex and Crossref give them: { first, last: { name, inst, orcid } } (one author: no last). */
  function ends(oaList, crList) {
    var a = (oaList || []).map(function (x) {
      var i = (x.institutions || [])[0];
      return { name: (x.author && x.author.display_name) || x.raw_author_name || '', inst: (i && i.display_name) || (x.raw_affiliation_strings || [])[0] || '', orcid: cleanOrcid(x.author && x.author.orcid) };
    }), c = (crList || []).map(function (x) {
      return { name: [x.given, x.family].filter(Boolean).join(' ') || x.name || '', inst: ((x.affiliation || [])[0] || {}).name || '', orcid: cleanOrcid(x.ORCID) };
    });
    function at(which) {
      var x = a.length ? a[which(a)] : null, y = c.length ? c[which(c)] : null;
      if (x && y && surname(x.name) === surname(y.name)) return { name: x.name, inst: x.inst || y.inst, orcid: x.orcid || y.orcid };
      return x || y;
    }
    var out = { first: at(function () { return 0; }) };
    if (Math.max(a.length, c.length) > 1) out.last = at(function (l) { return l.length - 1; });
    return out;
  }

  /** Where the person with this ORCID works now: the latest job without an end on their ORCID record, else the last one OpenAlex knows. cb(name or '', failed). */
  function worksNow(orcid, cb) {
    getJson('https://pub.orcid.org/v3.0/' + orcid + '/employments', function (o, status) {
      var best = null, failed = status !== 200 && status !== 404;
      ((o && o['affiliation-group']) || []).forEach(function (g) {
        (g.summaries || []).forEach(function (s) {
          var e = s['employment-summary'] || {}, from = e['start-date'] || {}, name = (e.organization && e.organization.name) || '';
          if (!name || e['end-date']) return;
          var when = Number((from.year && from.year.value) || 0) * 100 + Number((from.month && from.month.value) || 0);
          if (!best || when > best.when) best = { when: when, name: name };
        });
      });
      if (best) { cb(best.name, false); return; }
      if (!TESS.online || !TESS.online.authorByOrcid) { cb('', failed); return; }
      TESS.online.authorByOrcid(orcid, function (res) { cb((res && res.author && res.author.institution) || '', failed || !!(res && res.error)); });
    });
  }

  /**
   * The institutions of a paper's first and last author, for a record gathered by full(): from the paper; when it gives
   * none, where they work now, by their ORCID. cb(rec) with rec.affils = { first, last: { name, inst, now } } (now: not
   * from the paper). ref.affil: what the paper is already known to say. Kept with the record; asked again when a service
   * did not answer.
   */
  function affils(ref, rec, cb) {
    if (!rec || rec.affils) { cb(rec); return; }
    var had = ref.affil || {}, count = (ref.authors || []).length, failed = false;
    function look() {
      var p = rec.people || {}, out = {}, roles = count > 1 ? ['first', 'last'] : ['first'], left = roles.length;
      function done() {
        if (--left) return;
        rec.found = out;
        if (!failed) { rec.affils = out; delete rec.found; if (rec.sources.length) keep(keyOf(ref), rec); }
        cb(rec);
      }
      roles.forEach(function (role) {
        var i = role === 'first' ? 0 : count - 1, name = (ref.authors || [])[i] || '', x = p[role];
        if (x && surname(x.name) !== surname(name)) x = null;   // (a list cut short, or in another order)
        var known = role === 'first' ? had.first || (had.corrAt === 0 ? had.corr : '') : had.corrAt === i ? had.corr : '';
        var inst = known || (x && x.inst) || '', id = (x && x.orcid) || orcidOf(rec, name);
        if (inst) { out[role] = { name: name, inst: U.cleanLine(inst).slice(0, 200), now: false }; done(); return; }
        if (!name || !id) { done(); return; }
        worksNow(id, function (now, bad) {
          if (now) out[role] = { name: name, inst: U.cleanLine(now).slice(0, 200), now: true };
          else if (bad) failed = true;
          done();
        });
      });
    }
    // a record kept from before, or a paper with a PubMed ID alone: its authors are asked for first
    if (rec.people || !count) { look(); return; }
    var doi = U.cleanDoi(ref.doi || '');
    getJson(oa('works/' + (doi ? 'doi:' + doiPath(doi) : 'pmid:' + ref.pmid) + '?select=authorships'), function (w, status) {
      if (w) {
        rec.people = ends(w.authorships, null);
        (w.authorships || []).forEach(function (a) {
          var n = a.author && a.author.display_name, id = cleanOrcid(a.author && a.author.orcid);
          if (n && id && !rec.orcids.some(function (o) { return o.orcid === id || samePerson(o.name, n); })) rec.orcids.push({ name: n, orcid: id });
        });
      } else if (status !== 404) failed = true;
      look();
    });
  }

  /** A record's ORCID for an author name (matched by surname and first initial), or ''. */
  function orcidOf(rec, name) {
    if (!rec || !rec.orcids || !rec.orcids.length) return '';
    var s = surname(name), p = String(name).split(','), given = U.fold(p.length > 1 ? p[1] : String(name).split(/\s+/)[0]).charAt(0);
    var hit = rec.orcids.filter(function (o) {
      if (surname(o.name) !== s) return false;
      var og = U.fold(String(o.name).split(/\s+/)[0]).charAt(0);
      return !given || !og || og === given;
    });
    return hit.length === 1 ? hit[0].orcid : '';
  }

  /**
   * Papers from several sources, as one list: the same DOI (or the same PubMed ID) once, its fields merged, the
   * first one's order kept.
   */
  function mergeByDoi(list) {
    var out = [], at = {};
    (list || []).forEach(function (r) {
      var k = keyOf(r);
      if (k && at[k] !== undefined) {
        var a = out[at[k]];
        var m = M.mergeRefs(a, r).ref;
        m._pdf = U.uniq((a._pdf || []).concat(r._pdf || []));
        m._free = a._free || r._free;
        out[at[k]] = m;
        return;
      }
      if (k) at[k] = out.length;
      out.push(r);
    });
    return out;
  }

  /** A title to match a paper's repository copies by (they often list the authors differently): '' when too short. */
  function titleOnly(r) {
    var t = U.fold(r.title || '').replace(/[^a-z0-9]+/g, ' ').trim();
    return t.length < 25 ? '' : t.slice(0, 160);
  }
  /**
   * Records of the same work kept at repositories (a dataset at Zenodo, a deposit at the NIMH Data Archive: OpenAlex
   * lists each as a work of its own, under the paper's title; online.js marks them _repo) joined into the paper of that
   * title: it gets a line for each repository (M.repoLinks), and the repository's own record goes. The journal version
   * before a preprint. A repository record with no paper of its title stays as it is. refOf(item) gives an item's
   * paper; onJoin(host, item), if given, for whatever else goes with it.
   */
  function joinRepos(items, refOf, onJoin) {
    refOf = refOf || function (x) { return x; };
    var host = {};
    (items || []).forEach(function (x) {
      var r = refOf(x), k = r && !r._repo ? titleOnly(r) : '';
      if (k && (!host[k] || (isPreprint(refOf(host[k])) && !isPreprint(r)))) host[k] = x;
    });
    return (items || []).filter(function (x) {
      var r = refOf(x), k = r && r._repo ? titleOnly(r) : '', to = k ? host[k] : null;
      if (!to) return true;
      var hr = refOf(to);
      hr.repos = M.normalizeRef({ repos: (hr.repos || []).concat([r._repo.name + '|' + r._repo.url]) }).repos;
      if (onJoin) onJoin(to, x);
      return false;
    });
  }

  /** "Same paper" key for a preprint and its journal version: the folded title and the first author's surname. */
  function versionKey(r) {
    var t = U.fold(r.title || '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (t.length < 25) return '';
    return t.slice(0, 140) + '|' + surname((r.authors || [])[0] || '');
  }

  // words too common in titles to tell two papers apart
  var COMMON = /^(the|and|for|with|from|into|that|this|are|its|their|between|during|using|via|of|in|on|to|by|a|an|is|as|at|or)$/;
  function titleWords(t) {
    return U.uniq(U.fold(t || '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(function (w) { return w && !COMMON.test(w); }));
  }
  /** Is pre the preprint of ref? The first author among its authors, titles (often reworded in review) mostly the same words, not later. */
  function isPreprintOf(pre, ref) {
    var a = titleWords(ref.title), b = titleWords(pre.title);
    if (a.length < 3 || b.length < 3) return false;
    var both = a.filter(function (w) { return b.indexOf(w) >= 0; }).length, all = a.length + b.length - both;
    var first = surname((ref.authors || [])[0]);
    if (!first || !(pre.authors || []).some(function (n) { return surname(n) === first; })) return false;
    if (pre.year && ref.year && Number(pre.year) > Number(ref.year) + 1) return false;
    return both / all >= (surname((pre.authors || [])[0]) === first ? 0.7 : 0.85);
  }
  /**
   * The preprint of a journal paper: among its own places at OpenAlex, then Europe PMC (bioRxiv, medRxiv, Research
   * Square and others), then arXiv. cb(DOI or page, asked): '' when there is none; asked false when no service answered.
   */
  function findPreprint(ref, cb) {
    var O = TESS.online, doi = U.cleanDoi(ref.doi || ''), first = surname((ref.authors || [])[0]), words = titleWords(ref.title), answered = 0;
    var have = known(ref);
    if (have && have.preprint && have.preprint.doi) { cb(have.preprint.doi, true); return; }
    function best(list) {
      var p = (list || []).filter(function (x) { return isPreprint(x) && isPreprintOf(x, ref); })[0];
      return p ? p.doi || p.url || '' : '';
    }
    var steps = [];
    if (doi) steps.push(function (next) {
      getJson(oa('works/doi:' + doiPath(doi) + '?select=doi,locations'), function (w, status) {
        if (w || status === 404) answered++;
        var hit = '';
        ((w && w.locations) || []).forEach(function (l) {
          if (hit) return;
          var page = String(l.landing_page_url || ''), d = U.cleanDoi(page), ax = /arxiv\.org\/abs\/([^\s?#]+?)(v\d+)?$/i.exec(page);
          if (ax) hit = '10.48550/arXiv.' + ax[1];
          else if (d && d.toLowerCase() !== doi.toLowerCase() && PREPRINT_DOI.test(d)) hit = d;
        });
        next(hit);
      });
    });
    if (first && words.length >= 3) {
      var longest = words.slice().sort(function (a, b) { return b.length - a.length; }).slice(0, 6);
      steps.push(function (next) {
        O.searchEpmc('SRC:PPR AND AUTH:"' + first + '" AND TITLE:(' + longest.join(' OR ') + ')', function (list) {
          if (list) answered++;
          next(best(list));
        });
      });
      steps.push(function (next) {
        L.get('https://export.arxiv.org/api/query?max_results=10&search_query=' + encodeURIComponent('au:' + first + ' AND ' + longest.slice(0, 3).map(function (w) { return 'ti:' + w; }).join(' AND ')), 'application/atom+xml', function (ev) {
          var list = null;
          if (ev.status === 200) { try { list = O.arxivEntries(ev.body); answered++; } catch (e) { list = null; } }
          next(best(list));
        });
      });
    }
    if (!steps.length) { cb('', true); return; }
    var i = 0;
    (function run(hit) {
      if (hit || i >= steps.length) { cb(hit || '', !!hit || answered > 0); return; }
      steps[i++](run);
    })('');
  }

  // not the paper itself, though its title is the same: corrections, reviews and replies
  var ABOUT = /^(correction|corrigendum|erratum|retraction|retracted|withdrawn|author response|reviewer|review for|peer review|decision letter|reply|response to|comment on)\b/i;
  /**
   * The published version of a preprint: what Crossref, bioRxiv, arXiv and OpenAlex say it became, else a paper of the
   * same first author and nearly the same title at Europe PMC or OpenAlex. cb(DOI, asked): '' when there is none; asked
   * false when no service answered.
   */
  function findPublished(ref, cb) {
    var O = TESS.online, doi = U.cleanDoi(ref.doi || ''), first = surname((ref.authors || [])[0]), words = titleWords(ref.title), answered = 0;
    function fine(d) { d = U.cleanDoi(d || ''); return d && d.toLowerCase() !== doi.toLowerCase() && !PREPRINT_DOI.test(d) ? d : ''; }
    function noted(list) { var n = (list || []).filter(function (x) { return x.type === 'published' && fine(x.doi); })[0]; return n ? fine(n.doi) : ''; }
    function best(list) {
      var p = (list || []).filter(function (x) { return fine(x.doi) && !isPreprint(x) && !x._repo && !ABOUT.test(x.title || '') && isPreprintOf(ref, x); })[0];
      return p ? fine(p.doi) : '';
    }
    var steps = [];
    if (noted(ref.notices)) { cb(noted(ref.notices), true); return; }
    if (keyOf(ref)) steps.push(function (next) {
      full(ref, function (rec) {
        if (rec && rec.sources.length) answered++;
        next(rec ? fine(rec.published && rec.published.doi) || noted(rec.notices) : '');
      });
    });
    if (doi) steps.push(function (next) {
      getJson(oa('works/doi:' + doiPath(doi) + '?select=doi,locations'), function (w, status) {
        if (w || status === 404) answered++;
        var hit = w ? fine(w.doi) : '';
        ((w && w.locations) || []).forEach(function (l) {
          if (!hit && l.source && l.source.type === 'journal' && /doi\.org\//i.test(l.landing_page_url || '')) hit = fine(l.landing_page_url);
        });
        next(hit);
      });
    });
    if (O && first && words.length >= 3) {
      var longest = words.slice().sort(function (a, b) { return b.length - a.length; }).slice(0, 6);
      steps.push(function (next) {
        O.searchEpmc('AUTH:"' + first + '" AND TITLE:(' + longest.join(' OR ') + ') NOT SRC:PPR', function (list) { if (list) answered++; next(best(list)); });
      });
      steps.push(function (next) {
        getJson(oa('works?per-page=10&select=' + O.OA_FIELDS + '&filter=title.search:' + encodeURIComponent(longest.slice(0, 4).join(' ')) + ',type:article|review'), function (o) {
          var list = null;
          if (o) { try { list = (o.results || []).map(O.oaToRef); answered++; } catch (e) { list = null; } }
          next(best(list));
        });
      });
    }
    var i = 0;
    (function run(hit) {
      if (hit || i >= steps.length) { cb(hit || '', !!hit || answered > 0); return; }
      steps[i++](run);
    })('');
  }
  /** Kept with the preprint's record, so the paper says it when opened. */
  function notePublished(ref, pub) {
    var rec = known(ref);
    if (!rec || (rec.published && rec.published.doi)) return;
    rec.published = { doi: pub.doi, journal: pub.journal || '', date: pub.date || '', pdf: '', url: M.bestUrl({ doi: pub.doi }) };
    if (rec.sources.length) keep(keyOf(ref), rec);
  }

  TESS.records = { findPublished: findPublished, notePublished: notePublished, findPreprint: findPreprint, isPreprintOf: isPreprintOf, full: full, affils: affils, known: known, orcidOf: orcidOf, mergeByDoi: mergeByDoi, joinRepos: joinRepos, isPreprint: isPreprint, versionKey: versionKey, keyOf: keyOf, jatsText: jatsText };
})(typeof window !== 'undefined' ? window : global);
