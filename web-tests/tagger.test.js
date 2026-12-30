/* Node tests for the tag-suggestion helpers (prompt building, answer parsing). Run: node web-tests/tagger.test.js */
'use strict';
var path = require('path');
var JS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
['util.js', 'model.js', 'parsers.js', 'exporters.js', 'store.js', 'tagger.js'].forEach(function (f) { require(path.join(JS, f)); });
var T = global.TESS.tagger;

var passed = 0, failed = 0;
function eq(actual, expected, label) {
  var a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passed++; return; }
  failed++;
  console.log('FAIL  ' + label + '\n   expected ' + e + '\n   actual   ' + a);
}

eq(T.parseTags('["deep learning", "Neural networks", "deep learning", "review"]', ['neural networks']), ['Deep learning', 'Neural networks', 'Review'], 'JSON array; library spelling wins; duplicates dropped');
eq(T.parseTags('```json\n["a b", "C-d"]\n```', []), ['A b', 'C-d'], 'code fence');
eq(T.parseTags('Here are the tags: ["x-ray", "mice"] hope it helps', []), ['X-ray', 'Mice'], 'array inside prose');
eq(T.parseTags('{"tags": ["one tag", "two"]}', []), ['One tag', 'Two'], 'object wrapper');
eq(T.parseTags('- genomics\n- 2. single cell\n* RNA-seq', []), ['Genomics', 'Single cell', 'RNA-seq'], 'bullet list fallback');
eq(T.parseTags('[1, null, "", "x", "ok tag", {"tag":"from object"}]', []), ['Ok tag', 'From object'], 'junk entries skipped');
eq(T.parseTags(JSON.stringify(Array.from({ length: 30 }, function (_, i) { return 'tag ' + i; })), []).length, 20, 'capped at 20');
eq(T.parseTags('', []), [], 'empty answer');
eq(T.parseTags('["' + new Array(60).join('x') + '", "fine"]', []), ['Fine'], 'over-long entries skipped');
eq(T.extractText(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '["a"' }, { text: ',"b"]' }] } }] })), '["a","b"]', 'text parts joined, thoughts skipped');
eq(T.extractText('{"candidates":[]}'), '', 'no candidates');
eq(T.explain({ status: 429, body: '{}' }).indexOf('quota') > 0, true, '429 explained');
eq(T.explain({ status: 0 }).indexOf('could not be reached') > 0, true, 'offline explained');
eq(T.explain({ status: 400, body: JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }) }).indexOf('did not accept') > 0, true, 'bad key explained');
eq(T.explain({ status: 404, body: '{}' }, 'Groq').indexOf('does not know the model') > 0, true, 'unknown model explained');
var p = T.buildPrompt({ title: 'T', journal: 'J', year: 2020, keywords: ['k1'], abstract: 'A', notes: 'SECRET NOTE' }, ['tag a', 'tag b'], 'PDF TEXT');
eq([p.indexOf('SECRET') < 0, p.indexOf('tag a, tag b') > 0, p.indexOf('Abstract: A') > 0, p.indexOf('PDF TEXT') < 0], [true, true, true, true], 'prompt: tags and abstract, never notes; PDF text only without an abstract');
p = T.buildPrompt({ title: 'T', keywords: [], abstract: '' }, [], 'PDF TEXT');
eq([p.indexOf('(none yet)') > 0, p.indexOf('First pages of the PDF: PDF TEXT') > 0], [true, true], 'prompt without abstract or tags');

// the request for keywords: ten, at least five new, disease and methods, British English
eq([/Give 10 keywords/.test(T.KEYWORD_PROMPT), /At least 5/.test(T.KEYWORD_PROMPT), /disease/.test(T.KEYWORD_PROMPT), /methods/.test(T.KEYWORD_PROMPT), /British English/.test(T.KEYWORD_PROMPT)],
  [true, true, true, true, true], 'the default request');
var rp = T.revisePrompt({ prompt: 'TASK' }, ['["a"]', '["b"]']);
eq([rp.indexOf('TASK') === 0, /Draft 2:/.test(rp), /\b(AI|model|assistant)s?\b/i.test(rp.replace('TASK', ''))], [true, true, false], 'the revision request speaks of drafts, never of AIs');

// several services asked at once, then the reviser: a stand-in bridge answers as each service would
var meta = { ai_pick: ',groq,mistral,', ai_reviser: 'mistral' }, sent = [];
function ids(l) { return l.map(function (p) { return p.id; }); }
global.TESS.store.getMeta = function (k, d) { return meta[k] !== undefined ? meta[k] : d; };
global.TESS.store.setMeta = function (k, v) { meta[k] = v; };
T.init({
  secretGet: function (n) { return JSON.stringify({ value: /groq|mistral|cerebras|claude/.test(n) ? 'k' : '' }); },
  aiPost: function (id, url, key, body) {
    var b = JSON.parse(body);
    if (/anthropic/.test(url)) {
      sent.push({ url: url, body: b });
      var reply = b.model === 'claude-haiku-5-5' ? { content: [], stop_reason: 'refusal' }
        : { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '["tau", ' }, { type: 'text', text: '"glia"]' }], stop_reason: 'end_turn' };
      setTimeout(function () { T.onHttpEvent({ id: id, status: 200, body: JSON.stringify(reply) }); }, 1);
      return;
    }
    var text = /Draft 1/.test(b.messages[0].content) ? 'FINAL' : /groq/.test(url) ? 'from groq' : /mistral/.test(url) ? 'from mistral' : 'from cerebras';
    sent.push(url.replace(/^https:\/\/api\.([a-z]+).*$/, '$1') + (text === 'FINAL' ? ':revise' : ''));
    setTimeout(function () { T.onHttpEvent({ id: id, status: 200, body: JSON.stringify({ choices: [{ message: { content: text } }] }) }); }, 1);
  },
  aiGet: function (id) { setTimeout(function () { T.onHttpEvent({ id: id, status: 200, body: JSON.stringify({ data: [{ id: 'm' }] }) }); }, 1); }
});
eq(T.picked().map(function (p) { return p.id; }), ['groq', 'mistral'], 'the services ticked');
meta.ai_pick = '';
eq([T.reviser().id, ids(T.finalOrder(T.chain()))], ['claude', ['claude', 'mistral', 'groq', 'cerebras']], 'Claude on with others: it writes the final answer, whoever was chosen');
T.setOff('claude', true); T.setOff('cerebras', true);
eq([ids(T.chain()), T.reviser().id, ids(T.keyed()).length], [['groq', 'mistral'], 'mistral', 4], 'switched off: not asked, not a fallback, its key kept; the one chosen writes the final answer');
meta.ai_reviser = '';
eq(ids(T.finalOrder([{ id: 'gemini' }, { id: 'groq' }])), ['gemini', 'groq'], 'no Claude, none chosen: Gemini');
meta.ai_reviser = 'mistral'; T.setOff('claude', false); T.setOff('cerebras', false);
eq(meta.ai_off, '', 'all on again');
meta.ai_pick = ',groq,mistral,';
T.generate({ prompt: 'TASK' }, function (err, text, info) {
  eq([err, text, info.asked, info.answered, info.reviser], [null, 'FINAL', ['Groq', 'Mistral'], 2, 'Mistral'], 'both asked, the reviser writes the final answer');
  eq(sent.sort(), ['groq', 'mistral', 'mistral:revise'], 'two requests, then one revision');
  meta.ai_pick = ',cerebras,';
  T.generate({ prompt: 'TASK' }, function (e2, t2, i2) {
    eq([t2, i2.answered], ['from cerebras', 1], 'one service ticked: its answer, no revision');
    // Claude: the Messages API, the text parts of the answer, no sampling settings, the refusal fallback on the models that have it
    meta.ai_pick = ',claude,';
    sent = [];
    eq(T.provider('claude').model, 'claude-opus-5-5', 'Claude Opus 5.5 unless another model is chosen');
    T.generate({ prompt: 'TASK' }, function (e3, t3, i3) {
      var req = sent[0] || { body: {} };
      eq([e3, t3, i3.name], [null, '["tau", "glia"]', 'Anthropic Claude'], 'Claude answers: its text parts joined');
      eq([req.url, req.body.model, req.body.max_tokens, req.body.messages, req.body.output_config, req.body.fallbacks, 'temperature' in req.body],
        ['https://api.anthropic.com/v1/messages', 'claude-opus-5-5', 16000, [{ role: 'user', content: 'TASK' }], { effort: 'medium' }, 'default', false], 'the Messages API request');
      meta.ai_model_claude = 'claude-haiku-5-5';
      sent = [];
      T.generate({ prompt: 'TASK', single: true }, function (e4) {
        eq('fallbacks' in ((sent[0] || {}).body || {}), false, 'no refusal fallback asked of Haiku');
        eq(!!(e4 && /Cerebras|declined/.test(e4.message)) || !!(e4 === null), true, 'a declined request moves on to the next service, or says so');
        eq(T.claudeText(JSON.stringify({ content: [], stop_reason: 'refusal' })), { text: '', refused: true }, 'a refusal is seen');
        findTests();
      });
    });
  });
});

// ---- papers for a question: requests of a size the services take, smaller ones when refused, waiting, the next service
eq(T.parseFound('```json\n{"papers":[{"n":2,"why":"b"},{"n":2,"why":"again"},{"n":9},{"n":1.5},{"n":0},1]}\n```', 3), [{ i: 1, why: 'b' }, { i: 0, why: '' }], 'an answer: numbers on the list, once each');
eq([T.parseFound('{"papers":[]}', 3), T.parseFound('I cannot do that', 3)], [[], null], 'none fits is an answer; prose is not');

function findTests() {
  var asks = [], reply;
  function numbers(text) { return (text.match(/^Paper \d+$/gm) || []).length; }
  function all(n) { var l = []; for (var i = 1; i <= n; i++) l.push({ n: i, why: 'fits' }); return JSON.stringify({ papers: l }); }
  function papers(n, more) { var l = []; for (var i = 0; i < n; i++) l.push(Object.assign({ key: 'k' + i, title: 'T' + i, authors: [], abstract: 'A' }, more || {})); return l; }
  function answer(id, url, body, files) {
    var b = JSON.parse(body), claude = /anthropic/.test(url), c = b.messages[0].content;
    var a = { who: /api\.([a-z]+)/.exec(url)[1], files: files, count: files ? files.length : numbers(c), body: b, text: typeof c === 'string' ? c : '' };
    asks.push(a);
    var r = reply(a, asks.length), text = r.text === undefined ? all(a.count) : r.text;
    setTimeout(function () {
      T.onHttpEvent({ id: id, status: r.status || 200, body: r.status ? JSON.stringify({ error: { message: r.message || 'no' } })
        : JSON.stringify(claude ? { content: [{ type: 'text', text: text }], stop_reason: 'end_turn' } : { choices: [{ message: { content: text } }] }) });
    }, 1);
  }
  T.init({
    secretGet: function (n) { return JSON.stringify({ value: /groq|claude/.test(n) ? 'k' : '' }); },
    aiPost: function (id, url, key, body) { answer(id, url, body, null); },
    aiGet: function (id) { setTimeout(function () { T.onHttpEvent({ id: id, status: 200, body: JSON.stringify({ data: [{ id: 'm' }] }) }); }, 1); },
    aiPostFiles: function (id, url, key, body, files) { answer(id, url, body, Object.keys(JSON.parse(files)).map(function (m) { return body.split(m).length === 2 ? JSON.parse(files)[m] : 'MARK?'; })); },
    pdfFullText: function (id, file) { setTimeout(function () { T.onHttpEvent({ id: id, status: 200, body: file + ' ' + new Array(200).join('words ') }); }, 1); }
  });
  meta = { ai_pick: ',claude,' };
  var steps = [
    ['many abstracts go in several requests', papers(90), {}, function () { return {}; }, function (err, r) {
      eq([err, r.hits.length, r.hits[89].key, asks.map(function (a) { return a.count; }), r.name], [null, 90, 'k89', [40, 40, 10], 'Anthropic Claude'], 'forty at a time, every one read, the keys right');
    }],
    ['too much at once', papers(8), {}, function (a) { return a.count > 4 ? { status: 413 } : {}; }, function (err, r) {
      eq([r.hits.length, r.failed, asks.map(function (a) { return a.count; })], [8, 0, [8, 4, 4]], 'halved when it is too much');
    }],
    ['asked too fast', papers(2), { wait: 1 }, function (a, n) { return n === 1 ? { status: 429 } : {}; }, function (err, r) {
      eq([r.hits.length, asks.map(function (a) { return a.who; })], [2, ['anthropic', 'anthropic']], 'waits, then asks the same service again');
    }],
    ['a key refused', papers(2), {}, function (a) { return a.who === 'anthropic' ? { status: 401 } : {}; }, function (err, r) {
      eq([r.hits.length, asks.map(function (a) { return a.who; }), r.name], [2, ['anthropic', 'groq'], 'Groq'], 'the next service when the first cannot');
    }],
    ['nobody can', papers(2), {}, function () { return { status: 401 }; }, function (err) {
      eq(!!(err && err.message), true, 'says so when no service could');
    }],
    ['PDFs attached', papers(7, { pdf: 'x.pdf', size: 1000 }).concat(papers(1)), { full: true }, function () { return {}; }, function (err, r) {
      eq([asks.map(function (a) { return a.count; }), asks[0].files, asks[2].files, r.byAbstract, r.hits.length], [[5, 2, 1], ['x.pdf', 'x.pdf', 'x.pdf', 'x.pdf', 'x.pdf'], null, 1, 8], 'five PDFs at a time, each mark in the request once; without a PDF by the abstract');
      eq(asks[0].body.messages[0].content.filter(function (c) { return c.type === 'document'; }).length, 5, 'as documents for Claude');
    }],
    ['a PDF it does not take', papers(1, { pdf: 'x.pdf', size: 1000 }), { full: true }, function (a) { return a.files ? { status: 400 } : {}; }, function (err, r) {
      eq([asks.length, /Full text: x\.pdf words/.test(asks[1].text), r.byAbstract, r.hits.length], [2, true, 0, 1], 'its text instead');
    }],
    ['a service without PDFs', papers(1, { pdf: 'x.pdf', size: 1000 }), { full: true, pick: ',groq,' }, function () { return {}; }, function (err, r) {
      eq([asks[0].who, /Full text: x\.pdf words/.test(asks[0].text), r.hits.length], ['groq', true, 1], 'gets the text of the PDF');
    }]
  ];
  (function step() {
    var s = steps.shift();
    if (!s) { console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0); }
    asks = []; reply = s[3];
    meta = { ai_pick: s[2].pick || ',claude,' };
    T.findPapers('which use X', s[1], s[2], function (err, r) { try { s[4](err, r || {}); } catch (e) { eq(String(e), '', s[0]); } step(); });
  })();
}
