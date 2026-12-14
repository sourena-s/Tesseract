/*
 * Invite researchers: the name field shows at once, at the account's domain; the papers are searched below it, and
 * when they carry other institutional addresses of yours, the domain becomes a choice. Invites go one call per domain.
 * Run: node web-tests/invite-domains.test.js   (Playwright)
 */
'use strict';
const { openApp } = require('./harness');

let passed = 0, failed = 0;
function ok(c, label) { if (c) passed++; else { failed++; console.log('FAIL  ' + label); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 250));
const texts = (page, sel) => page.evaluate((s) => Array.from(document.querySelectorAll(s)).map((n) => n.textContent.replace(/\s+/g, ' ').trim()), sel);

const MEMBER = { 'u-ann': { name: 'Ann Muller', route: 'author', pmids: [111], domain: 'erasmusmc.nl', messages_on: true } };
const SESSION = { email: 'a.muller@erasmusmc.nl', user: 'u-ann' };
const FN = (papers) => `window.__calls2 = [];
window.__netFn = {
  status: function (b, net) { return [200, { email: net.session.email, member: net.members[net.session.user], endorsement: null }]; },
  my_papers: ${papers},
  invite_coauthors: function (b) {
    window.__calls2.push(b);
    var d = b.domain || 'erasmusmc.nl';
    return [200, { sent: b.invites.length, emails: b.invites.map(function (x) { return x.local + '@' + d; }) }];
  }
};`;

async function openInvite(page) {
  await page.click('.tab[data-root=network]'); await wait(800);
  while (await page.$('.overlay-dialog')) { await page.keyboard.press('Escape'); await wait(200); }
  await page.click('.view-network .ribbon-menu'); await wait(300);
  await page.locator('.sheet .action', { hasText: 'Invite researchers' }).click(); await wait(500);
}

(async () => {
  // the paper search fails: the name field is there all the same, at the account's domain
  let app = await openApp({ cloud: { code: '1', members: JSON.parse(JSON.stringify(MEMBER)), session: SESSION },
    cloudScript: FN("function () { return [502, { error: 'pubmed', message: 'PubMed did not answer' }]; }") });
  let page = app.page;
  await openInvite(page);
  ok(await page.$('.invite-others .picker-new input'), 'the name field without waiting for the papers');
  const order = await page.evaluate(() => {
    const w = document.querySelector('.invite-wrap');
    return [w.querySelector('.invite-others'), w.querySelector('.online-status')].map((n) => Array.prototype.indexOf.call(w.children, n));
  });
  ok(order[0] < order[1], 'the papers are searched below it');
  await page.fill('.invite-others .picker-new input', 'Jan Jansen');
  await page.click('.invite-others .tag-plus'); await wait(100);
  ok((await texts(page, '.invite-others .input-suffix')).join() === '@erasmusmc.nl', 'locked to the account\u2019s domain');
  ok(!(await page.$('.invite-others select')), 'no choice with one domain');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();

  // papers at another institution of hers: a choice of domain; a co-author there is invited at that domain
  app = await openApp({ cloud: { code: '1', members: JSON.parse(JSON.stringify(MEMBER)), session: SESSION },
    cloudScript: FN(`function () { return [200, { domain: 'erasmusmc.nl', domains: ['erasmusmc.nl', 'vumc.nl'], invites_left: 7, papers: [
      { pmid: 111, title: 'Microglia and ageing', journal: 'Brain Research', year: 2024, domain: 'erasmusmc.nl', authors: [{ name: 'Bob de Vries', affiliation: 'Erasmus MC' }] },
      { pmid: 666, title: 'Earlier work at VUmc', journal: 'Brain Research', year: 2016, domain: 'vumc.nl', authors: [{ name: 'Kees Jansen', affiliation: 'VUmc' }] }] }]; }`) });
  page = app.page;
  await openInvite(page);
  await page.fill('.invite-others .picker-new input', 'Jan Jansen');
  await page.click('.invite-others .tag-plus'); await wait(100);
  ok(await page.$('.invite-others select.invite-domain'), 'the domain is a choice');
  ok((await texts(page, '.invite-others select.invite-domain option')).join() === '@erasmusmc.nl,@vumc.nl', 'of her institutional domains');
  await page.selectOption('.invite-others select.invite-domain', 'vumc.nl');
  await page.fill('.invite-others .input-local', 'j.jansen');
  ok(/@vumc\.nl/.test((await texts(page, '.invite-choice')).join()), 'a paper at another domain says so');
  await page.locator('.invite-choice', { hasText: 'Microglia and ageing' }).click(); await wait(100);
  await page.locator('.invite-row', { hasText: 'Bob de Vries' }).locator('.invite-pick').click();
  ok((await texts(page, '.invite-papers .input-suffix')).join() === '@erasmusmc.nl', 'a co-author: locked to the paper\u2019s domain');
  await page.locator('.invite-row', { hasText: 'Bob de Vries' }).locator('.input-local').fill('b.devries');
  ok(/You can invite 5 more/.test(await page.textContent('.invite-left')), 'counts down from seven');
  await page.screenshot({ path: '/tmp/invite-domains.png' });
  await page.locator('button', { hasText: 'Send 2 invites' }).click(); await wait(500);
  const sent = await page.evaluate(() => window.__calls2);
  ok(sent.length === 2, 'one call per domain');
  ok(sent.some((c) => c.domain === 'vumc.nl' && c.invites[0].local === 'j.jansen' && c.invites[0].colleague && !c.pmid), 'the colleague at vumc.nl');
  ok(sent.some((c) => !c.domain && c.pmid === 111 && c.invites[0].local === 'b.devries'), 'the co-author at the account\u2019s domain, with the paper');
  ok(/2 invites sent/.test(await page.textContent('#toasts')), 'confirmed');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();

  // the developer: whole addresses at any domain, sent through developer_invite, no limit of seven
  app = await openApp({ cloud: { code: '1', members: { 'u-dev': { name: 'Sourena Soheili-Nezhad', route: 'author', pmids: [], domain: 'gmail.com', messages_on: true } },
    session: { email: 'sourena.soheili@gmail.com', user: 'u-dev' } },
    cloudScript: `window.__dev = [];
window.__netFn = {
  status: function (b, net) { return [200, { email: net.session.email, developer: true, member: net.members[net.session.user], endorsement: null }]; },
  my_papers: function () { return [200, { domain: null, domains: [], invites_left: 7, papers: [] }]; },
  developer_invite: function (b) { window.__dev.push(b); return [200, { sent: b.invites.length, results: b.invites.map(function (x) { return { email: x.email, ok: true }; }) }]; }
};` });
  page = app.page;
  await openInvite(page); await wait(300);
  ok(await page.$('.invite-others .picker-new input'), 'the developer can add names (no institutional address needed)');
  for (let i = 0; i < 8; i++) {
    await page.fill('.invite-others .picker-new input', 'Person ' + i);
    await page.click('.invite-others .tag-plus'); await wait(60);
    await page.locator('.invite-others .invite-email').nth(i).fill('p' + i + (i % 2 ? '@harvard.edu' : '@gmail.com'));
  }
  ok(!(await page.$('.invite-others .input-suffix')), 'no locked domain');
  ok((await page.$$('.invite-others .invite-row.is-on')).length === 8, 'more than seven');
  await page.locator('button', { hasText: 'Send 8 invites' }).click(); await wait(500);
  const dv = await page.evaluate(() => window.__dev);
  ok(dv.length === 1 && dv[0].invites.length === 8 && dv[0].invites[1].email === 'p1@harvard.edu' && dv[0].invites[0].name === 'Person 0', 'sent as whole addresses');
  ok(/8 invites sent/.test(await page.textContent('#toasts')), 'confirmed');
  ok(!app.errors.length, 'no page errors: ' + app.errors.join(' | '));
  await app.browser.close();

  console.log('invite-domains: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
