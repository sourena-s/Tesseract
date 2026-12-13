/* The library search: no cap on what it finds, -year keeps papers without a year, author: with dots, no fallback that
   drops filters; the cover keeps papers of a keyword every paper has. Run: node web-tests/search.test.js */
'use strict';
global.window = global;
var path = require('path');
var JS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
['util.js', 'model.js', 'logic.js', 'parsers.js', 'exporters.js', 'store.js', 'organise.js', 'lookup.js', 'online.js'].forEach(function (f) { require(path.join(JS, f)); });
var TESS = global.TESS, S = TESS.store, O = TESS.online, G = TESS.organise;
var createMockBridge = require('./mock-bridge.js').createMockBridge;
var initSqlJs = require('sql.js');
var passed = 0, failed = 0;
function eq(a, e, label) { var x = JSON.stringify(a), y = JSON.stringify(e); if (x === y) { passed++; return; } failed++; console.log('FAIL  ' + label + '\n   expected ' + y + '\n   actual   ' + x); }

initSqlJs().then(function (SQL) {
  S.init(createMockBridge(SQL));
  var stmts = [];
  S.importRefs(Array.from({ length: 2100 }, function (_, i) { return { type: 'article', title: 'Brain study ' + i, authors: ['Doe, J'], year: 2015 }; }));
  eq(S.tagIndex({ q: 'brain' }).list.length, 2100, 'a search finding 2100 papers shows them all');
  var y = S.insert({ type: 'article', title: 'Glia in the Brain', authors: ['Smith, J. K.'], year: 2019, abstract: 'deep learning of microglia' });
  var n = S.insert({ type: 'article', title: 'Undated note', authors: ['Roe, A'] });
  eq(S.list({ q: '-year:2015' }).rows.map(function (r) { return r.title; }).sort(), ['Glia in the Brain', 'Undated note'], '-year:2015 keeps the paper without a year');
  eq(S.list({ q: 'author:"smith j."' }).total, 1, 'author: with a dot finds the author');
  eq(S.find('learning -glia').total, 0, 'a minus filter holds (no fallback to the abstracts)');
  eq(S.find('deep learning year:2010').total, 0, 'a year filter holds');
  eq(S.find('microglia').total, 1, 'the abstract is searched');
  eq(S.findIds('glia')[0], y, 'title hits first');
  eq(G.cover([{ id: 1, keys: { common: 1 } }, { id: 2, keys: { common: 1, rare: 1 } }, { id: 3, keys: { common: 1 } }], {}, {}, 10).map(function (c) { return c.key; }),
    ['rare', 'common'], 'a keyword on every paper still gets its box, after the others');
  // the same author, written differently
  var t = function (a, b) { return O.sameAuthor(O.authorKey(a), b); };
  eq([t('Wang, Li-Na', 'Lei Wang'), t('Wang, Li-Na', 'Li-Na Wang'), t('Garc\u00eda-L\u00f3pez, M.', 'Mar\u00eda Garc\u00eda L\u00f3pez'), t('de Vries, H.', 'H. De Vries'),
    t('M\u00fcller, K.', 'Klaus Mueller'), t("O'Brien, P.", 'Patrick OBrien'), t('Smith, Jon', 'Jonathan Smith'), t('Smith, J', 'Anna Smith')],
    [false, true, true, true, true, true, true, false], 'authors: full first names, double family names, particles, umlauts, apostrophes');
  // two people with the same name: two follows
  var a1 = S.addFollow({ kind: 'author', label: 'Li Wang', oa: 'filter=author.id:A1', keywords: [] });
  eq(S.findFollow('author', 'Li Wang', 'filter=author.id:A2'), null, 'a namesake is not the author you read');
  eq(S.findFollow('author', 'Li Wang', 'filter=author.id:A1;senior'), a1, 'the same author, found by id');
  var a2 = S.addFollow({ kind: 'author', label: 'Li Wang', oa: 'filter=author.id:A2', keywords: [] });
  eq(a2 !== a1 && S.follows().length === 2, true, 'reading the namesake adds a second follow');
  // the other spelling of a word, and a Greek letter by its name
  S.insert({ type: 'article', title: 'Tumor growth and aging in the hemorrhagic center', authors: ['Poe, E'], year: 2021 });
  S.insert({ type: 'article', title: 'Imaging genetics of scaling laws', authors: ['Poe, E'], year: 2021 });
  S.insert({ type: 'article', title: 'Synuclein \u03b1 oligomers', authors: ['Poe, E'], year: 2022 });
  eq(['tumour', 'ageing', 'haemorrhagic', 'centre'].map(function (w) { return S.find(w).total; }), [1, 1, 1, 1], 'British spelling finds the American title');
  eq(S.find('alpha oligomers').total, 1, 'a Greek letter is found by its name');
  eq(S.find('title:tumour').total, 1, 'title: takes the other spelling too');
  eq([S.find('ageing').total, S.find('aging').total], [1, 2], 'the other spelling only at the start of a word (ageing is not imaging); what was typed, anywhere in a word, as before');
  // what is typed in the Search logic box, as each service takes it
  var q1 = O.parseOnline('microglia "single cell" -review');
  eq([q1.plain, q1.oaSearch, q1.oaFilter], ['microglia "single cell"', '(microglia "single cell") NOT review', ''], 'a minus word becomes NOT (OpenAlex reads a minus as a word)');
  var q2 = O.parseOnline('tau -mice -rat year:2019-2023');
  eq([q2.oaSearch, q2.oaFilter, q2.epmc], ['(tau) NOT (mice OR rat)', 'publication_year:2019-2023', '(tau) NOT mice NOT rat PUB_YEAR:[2019 TO 2023]'], 'years as a filter, for OpenAlex and Europe PMC');
  var q3 = O.parseOnline('title:atlas author:"De Strooper" amyloid');
  eq([q3.oaSearch, q3.oaFilter], ['amyloid', 'title.search:atlas,raw_author_name.search:%22De%20Strooper%22'], 'title: and author: as filters');
  eq([O.parseOnline('-year:2020 glia').oaFilter, O.parseOnline('year:2021').empty, O.parseOnline('keyword:tau imaging').plain], ['publication_year:!2020', true, 'tau imaging'],
    'a year left out; a year alone is no search; keyword: is a plain word online');
  // a DOI, an ID or a link on its own names one paper
  eq(['10.1038/s41586-020-2649-2', 'https://pubmed.ncbi.nlm.nih.gov/32939066/', 'PMID: 32939066', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7505768/', 'https://arxiv.org/abs/2006.10256v3',
    'PMC 2019 grant', 'microglia 2020'].map(O.oneId),
    [{ doi: '10.1038/s41586-020-2649-2' }, { pmid: '32939066' }, { pmid: '32939066' }, { pmcid: 'PMC7505768' }, { doi: '10.48550/arXiv.2006.10256' }, null, null],
    'one identifier: a DOI, a PubMed ID, a PMC ID, an arXiv number; words are a search');
  eq([TESS.parsers.findIdentifiers('See PMC7505768.').pmcids, TESS.parsers.findIdentifiers('doi:10.1000/x.1 PMC7505768').pmcids], [['PMC7505768'], []], 'a PMC ID is read where there is no DOI');
  // "too fast" is not "used up": only OpenAlex's own word for its daily allowance stops the asking
  var B = TESS.lookup.budgetGone;
  eq([B({ status: 429, body: '{"reason":"daily_budget"}' }), B({ status: 429, body: '{"error":"not_enough_credits"}' }), B({ status: 429, body: '{"reason":"broad_boolean_query","perSecondLimit":1}' }),
    B({ status: 429, body: 'Rate limit exceeded' }), B({ status: 200, body: '{"reason":"daily_budget"}' })], [true, true, false, false, false], 'HTTP 429: the allowance used up, or only too fast');
  // every OpenAlex address carries the key and the email
  S.setMeta('openalex_key', 'k 1'); S.setMeta('unpaywall_email', 'me@example.org');
  eq(O.oaUrl('works?per-page=1'), 'https://api.openalex.org/works?per-page=1&api_key=k%201&mailto=me%40example.org', 'the key and the email on an OpenAlex address');
  S.setMeta('openalex_key', ''); S.setMeta('unpaywall_email', '');
  eq(O.oaUrl('works/W1'), 'https://api.openalex.org/works/W1', 'and neither when they are not set');
  console.log('search: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
});
