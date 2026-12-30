/* Claude reads the PDF itself, in a summary too; one it does not take: the text of its first pages. Run: node web-tests/claude-pdf.test.js */
'use strict';
var path = require('path');
var JS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
['util.js', 'model.js', 'parsers.js', 'exporters.js', 'store.js', 'tagger.js'].forEach(function (f) { require(path.join(JS, f)); });
var T = global.TESS.tagger, meta = { ai_pick: ',claude,' }, passed = 0, failed = 0, sent = [], refuse = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
global.TESS.store.getMeta = function (k, d) { return k in meta ? meta[k] : d; };
global.TESS.store.setMeta = function (k, v) { meta[k] = v; };
function reply(id, body, files) {
  var status = files && refuse ? refuse : 200;
  sent.push({ body: JSON.parse(body), files: files });
  setTimeout(function () { T.onHttpEvent({ id: id, status: status, body: JSON.stringify(status === 200 ? { content: [{ type: 'text', text: 'It found owls.' }], stop_reason: 'end_turn' } : { error: { message: 'too many pages' } }) }); }, 1);
}
T.init({
  secretGet: function (n) { return JSON.stringify({ value: /claude/.test(n) ? 'k' : '' }); },
  pdfText: function () { return JSON.stringify({ text: new Array(300).join('first pages ') }); },
  aiPost: function (id, url, key, body) { reply(id, body, null); },
  aiPostFiles: function (id, url, key, body, files) { reply(id, body, JSON.parse(files)); }
});
T.summarize({ pdf: 'owl.pdf' }, function (err, text, info) {
  var c = sent[0].body.messages[0].content, mark = Object.keys(sent[0].files)[0];
  ok(!err && text === 'It found owls.' && info.from === 'pdf' && info.name === 'Anthropic Claude', 'a summary from the PDF: ' + JSON.stringify([err, text, info]));
  ok(sent.length === 1 && sent[0].files[mark] === 'owl.pdf' && c[0].type === 'document' && c[0].source.data === mark && c[0].source.media_type === 'application/pdf' && /Summarise/.test(c[1].text) && !/first pages/.test(c[1].text), 'the PDF attached, once');
  sent = []; refuse = 400;
  T.summarize({ pdf: 'long.pdf' }, function (e2, t2, i2) {
    ok(!e2 && i2.from === 'pages' && sent.length === 2 && !sent[1].files && /first pages/.test(sent[1].body.messages[0].content), 'not taken: its first pages: ' + JSON.stringify([e2, i2]));
    sent = []; refuse = 401;
    T.summarize({ pdf: 'owl.pdf' }, function (e3) {
      ok(e3 && /key/.test(e3.message) && sent.length === 1, 'a wrong key is said, not asked again');
      console.log('claude-pdf: ' + passed + ' passed, ' + failed + ' failed');
      process.exit(failed ? 1 : 0);
    });
  });
});
