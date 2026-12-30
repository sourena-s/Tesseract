  // =====================================================================
  // A preprint's published version: looked for when it is added, opened or edited; found, you are asked
  // =====================================================================

  var publishedAsks = {};    // being looked for: { paper: { live, take } }, the latest place it was opened from
  var publishedFound = {};   // found this visit, by paper: the published version's record

  function publishedKey(r) { var R = TESS.records; return R.keyOf(r) || R.versionKey(r); }

  /**
   * Looks for the published version of this preprint and, when there is one, asks whether to get it and merge the
   * preprint into it. live(): the paper is still where it was opened (else it is asked the next time). take(pub): yes.
   * None found: looked for again after a day. "Keep the preprint" is remembered: not asked again (the paper itself keeps
   * a button for it).
   */
  function offerPublished(r, live, take) {
    var R = TESS.records;
    if (demo || !r || !r.title || (visit && S === visit.store) || !R || !R.findPublished || !R.isPreprint(r)) return;
    var k = publishedKey(r), was = k && keptChecks('published_asks')[k];
    if (!k || (was && (was.no || Date.now() - (was.none || 0) < 86400000))) return;
    function ask(a, pub) { if (a.live() && !D.hasOverlay()) askPublished(r, pub, a.take); }
    if (publishedFound[k]) { ask({ live: live, take: take }, publishedFound[k]); return; }
    var busy = !!publishedAsks[k];
    publishedAsks[k] = { live: live, take: take };
    if (busy) return;
    function none(sure) { delete publishedAsks[k]; if (sure) keepCheck('published_asks', k, { none: Date.now() }, 500); }
    R.findPublished(r, guard(function (doi, asked) {
      if (!doi) { none(asked); return; }
      L.lookupDoi(doi, guard(function (err, found) {
        if (err) { none(false); return; }
        var pub = M.normalizeRef(found);
        if (!pub.title || R.isPreprint(pub)) { none(true); return; }
        if (!pub.doi) pub.doi = doi;
        var a = publishedAsks[k];
        delete publishedAsks[k];
        publishedFound[k] = pub;
        R.notePublished(r, pub);
        ask(a, pub);
      }));
    }));
  }

  function askPublished(r, pub, take) {
    var k = publishedKey(r), mine = S.checkDuplicates([r])[0], had = mine === null || mine === undefined ? null : S.get(mine);
    var kept = simple() ? 'Your notes and stars are kept.' : 'Your keywords, notes and stars are kept.';
    D.dialog({ title: 'Published version found', confirm: WEB ? 'Merge' : 'Download and merge', cancel: 'Keep the preprint',
      body: h('div.published-ask', h('p.confirm-title', pub.title),
        h('p', [M.sourceLine(pub), pub.year].filter(Boolean).join(', ')),
        h('p', (WEB ? 'Merge this preprint into the peer reviewed version?' : 'Download the peer reviewed version and merge this preprint into it?') + ' ' +
          (had ? kept + (S.publishedCopy(mine, pub) ? ' You have the published paper too: they become one, with what both have.' : '') : 'It is added to your Personal library.') + (had && had.pdf && !WEB && !S.publishedCopy(mine, pub) ? ' Its PDF replaces the preprint\u2019s; if none is free, the preprint\u2019s stays.' : ''))),
      onCancel: guard(function () { keepCheck('published_asks', k, { no: pub.doi }, 500); }),
      onConfirm: guard(function () { keepCheck('published_asks', k, { no: pub.doi }, 500); take(pub); }) });
  }

  /** Asked for by a button on the paper: this published version, now. */
  function getPublished(r, doi, take) {
    var have = publishedFound[publishedKey(r)];
    if (have && U.fold(have.doi) === U.fold(doi)) { askPublished(r, have, take); return; }
    var b = D.busy('Fetching the published version\u2026');
    L.lookupDoi(doi, guard(function (err, found) {
      b.close();
      if (err) { D.dialog({ title: 'Not found', body: err.message, cancel: 'Close' }); return; }
      var pub = M.normalizeRef(found);
      if (!pub.doi) pub.doi = doi;
      askPublished(r, pub, take);
    }));
  }

  /** The preprint with this id becomes its published version (or joins it, when that is in your library too); then its PDF. */
  function mergePublished(id, pub, then) {
    var old = S.get(id), res = S.intoPublished(id, pub);
    if (!res) { D.toast('These two could not be merged'); return; }
    var kept = res.id;
    if (res.left) bridge.deleteFile(res.left);
    carryShared(old, S.get(kept));
    refreshLibrary(false);
    if (roots.folders && roots.folders.render) roots.folders.render();
    if (then) then(kept);
    D.toast('Merged into the published version');
    N.checkOne(kept, noticeChanged);
    if (!WEB && !res.hasPdf) getPdf(kept, [], true);
  }
