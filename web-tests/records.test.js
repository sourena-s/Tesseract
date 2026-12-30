/* Full records (js/records.js): merging papers by DOI, preprints, JATS abstracts and ORCIDs by author name. */
'use strict';
global.window = global;
['util', 'model', 'lookup', 'records'].forEach(function (m) { require('../app/src/main/assets/www/js/' + m + '.js'); });
const R = global.TESS.records;

let passed = 0, failed = 0;
function eq(a, e, label) {
  if (JSON.stringify(a) === JSON.stringify(e)) { passed++; return; }
  failed++;
  console.log('FAIL  ' + label + '\n   expected ' + JSON.stringify(e) + '\n   actual   ' + JSON.stringify(a));
}

const list = R.mergeByDoi([
  { title: 'Owls at night', doi: '10.1234/ABC', authors: ['Noctua, Athene'], abstract: '', _pdf: [] },
  { title: 'Owls at night', doi: 'https://doi.org/10.1234/abc', authors: [], abstract: 'They fly.', _pdf: ['x.pdf'] },
  { title: 'Another', doi: '', pmid: '12', _pdf: [] },
  { title: 'Another, again', doi: '', pmid: '12', _pdf: [] }
]);
eq(list.length, 2, 'the same DOI (any case, as a link) and the same PubMed ID once');
eq([list[0].abstract, list[0]._pdf, list[0].authors], ['They fly.', ['x.pdf'], ['Noctua, Athene']], 'gaps filled from the other, nothing overwritten');
eq(R.isPreprint({ doi: '10.1101/2020.03.22.002386' }), true, 'bioRxiv by its DOI');
eq(R.isPreprint({ journal: 'medRxiv' }), true, 'medRxiv by its name');
eq(R.isPreprint({ doi: '10.1038/s41586-020-2286-9', journal: 'Nature' }), false, 'a journal paper');
eq(R.versionKey({ title: 'A SARS-CoV-2 protein interaction map reveals targets', authors: ['Gordon, David E.'] }),
  R.versionKey({ title: 'A SARS-CoV-2 protein-interaction map reveals targets.', authors: ['David E Gordon'] }), 'preprint and journal version: one key');
eq(R.jatsText('<jats:title>Abstract</jats:title><jats:p>First &amp; <jats:italic>only</jats:italic>.</jats:p><jats:p>Second.</jats:p>'), 'First & only.\n\nSecond.', 'JATS abstract as paragraphs');
const rec = { orcids: [{ name: 'David Ezra Gordon', orcid: '0000-0001-7954-0306' }, { name: 'Gwen Jang', orcid: '0000-0001-7806-9874' }] };
eq([R.orcidOf(rec, 'Gordon, David E.'), R.orcidOf(rec, 'Gordon, Zoe'), R.orcidOf(rec, 'Jang, G.')], ['0000-0001-7954-0306', '', '0000-0001-7806-9874'], 'ORCIDs by surname and initial');

// ---- the first and last author's institutions: from the paper, else where they work now by their ORCID
const asked = [], A = '0000-0001-0000-0001', B = '0000-0001-0000-0002', C = '0000-0001-0000-0003';
const job = (name, from, to) => ({ summaries: [{ 'employment-summary': { organization: { name }, 'start-date': { year: { value: String(from) } }, 'end-date': to ? { year: { value: String(to) } } : null } }] });
let down = false;
global.TESS.lookup.get = (url, accept, cb) => {
  asked.push(url);
  const say = (o) => setTimeout(() => cb({ status: 200, body: JSON.stringify(o) }), 0);
  if (down) { setTimeout(() => cb({ status: 0, error: 'offline' }), 0); return; }
  if (url.indexOf(A) > 0) say({ 'affiliation-group': [job('Old Lab', 2001, 2010), job('First Job', 2011), job('Newest Institute', 2020)] });
  else if (url.indexOf(B) > 0) say({ 'affiliation-group': [job('Left Long Ago', 2001, 2005)] });
  else setTimeout(() => cb({ status: 404, body: '' }), 0);
};
global.TESS.online = { authorByOrcid: (id, cb) => cb({ author: { institution: id === B ? 'Known To OpenAlex' : '' } }) };
const get = (ref, people, orcids) => new Promise((go) => R.affils(ref, { sources: [], orcids: orcids || [], people }, go));
(async () => {
  const two = { doi: '10.5555/a', authors: ['Wang, Ann', 'Mid, Mo', 'Wang, Bo'] };
  let r = await get(two, { first: { name: 'Ann Wang', inst: 'On Paper', orcid: A }, last: { name: 'Bo Wang', inst: '', orcid: A } });
  eq([r.affils.first, r.affils.last], [{ name: 'Wang, Ann', inst: 'On Paper', now: false }, { name: 'Wang, Bo', inst: 'Newest Institute', now: true }], 'the paper first; else the latest job without an end');
  eq(asked.length, 1, 'ORCID asked only for the one the paper leaves out');
  r = await get(two, { first: { name: 'Ann Wang', inst: '', orcid: B }, last: { name: 'Someone Else', inst: 'Not Theirs', orcid: C } }, [{ name: 'Bo Wang', orcid: C }]);
  eq([r.affils.first.inst, r.affils.last], ['Known To OpenAlex', undefined], 'no job now on ORCID: the last one OpenAlex knows; another person\u2019s institution is never taken');
  r = await get(Object.assign({ affil: { first: '', corr: 'Corr Lab', corrAt: 2 } }, two), {});
  eq([r.affils.first, r.affils.last.inst], [undefined, 'Corr Lab'], 'no ORCID: nothing made up; the corresponding author\u2019s stays');
  down = true;
  global.TESS.online.authorByOrcid = (id, cb) => cb({ error: 'offline' });
  r = await get(two, { first: { name: 'Ann Wang', inst: 'On Paper', orcid: '' }, last: { name: 'Bo Wang', inst: '', orcid: A } });
  eq([r.affils, r.found.first.inst], [undefined, 'On Paper'], 'no connection: what is known is shown, the rest asked again next time');
  console.log('records: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
