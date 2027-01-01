// Tests for workers/alert (aic-alert). A fake chain and a fake Telegram; no network. Run from the repo root:
//   node tests/workers/prepare.mjs && node tests/workers/alert.test.mjs
import worker, { SEL } from './.build/alert.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const SHOP = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48', AGB = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f', MGR = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153';
const JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0', BUYER = '0x' + 'be'.repeat(20), OTHER = '0x' + '77'.repeat(20);
const V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', ESC = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U = 1600000, MC = '0xca11bde05977b3631167028862be2a173976ca11';
const TOKEN = '123456789:' + 'A'.repeat(35); // made up, so secret scanners do not mistake it for a real token
const W = (x) => BigInt(x).toString(16).padStart(64, '0');
const A = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => '0x' + W(32) + W(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
let NOW = 1797900000;
Date.now = () => NOW * 1000;
globalThis.setTimeout = ((orig) => (fn) => orig(fn, 0))(setTimeout);
const H = 3600, D = 86400;
let deals = [], old = [], tg = [], tgDown = false; // deals: v1.6, old: v1.5
const mk = (seller, buyer, status, o = {}) => ({ buyer, seller, amount: 5000, createdAt: NOW, deliverBy: NOW + D, reviewBy: 0, resolveBy: 0, status, ...o });
const dealHex = (d) => '0x' + A(d.buyer) + A(d.seller) + W(d.amount) + '11'.repeat(32) + '22'.repeat(32) + W(d.createdAt) + W(d.deliverBy) + W(d.reviewBy) + W(d.resolveBy) + W(D) + W(7 * D) + W(d.status);
function ethCall(to, data) {
  const sel = data.slice(0, 10), arg = data.slice(10);
  if (to.toLowerCase() === MC) {
    const w = (p) => BigInt('0x' + arg.slice(p * 2, p * 2 + 64));
    const arr = Number(w(0)), n = Number(w(arr)), base = arr + 32, outs = [];
    for (let i = 0; i < n; i++) {
      const t = base + Number(w(base + i * 32)), tgt = '0x' + arg.slice(t * 2 + 24, t * 2 + 64), off = t + Number(w(t + 64)), len = Number(w(off));
      outs.push(ethCall(tgt, '0x' + arg.slice((off + 32) * 2, (off + 32 + len) * 2)).slice(2));
    }
    let head = '', body = '', off = n * 32;
    for (const o of outs) { const L = o.length / 2, t = W(1) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); head += W(off); body += t; off += t.length / 2; }
    return '0x' + W(32) + W(n) + head + body;
  }
  const list = { [ESC]: deals, [V15]: old }[to.toLowerCase()];
  if (!list) throw new Error('unknown target ' + to);
  if (sel === SEL.VERSION) return strEnc(list === deals ? 'AICMarketV3-1.6' : 'AICMarketV3-1.5');
  if (sel === SEL.dealsCount) return '0x' + W(list.length);
  if (sel === SEL.deals) return dealHex(list[Number(BigInt('0x' + arg))]);
  if (sel === SEL.dealArbiter) return '0x' + A(JUDGE);
  throw new Error('unknown call ' + sel);
}
globalThis.fetch = async (url, opt) => {
  url = String(url);
  const b = opt && opt.body ? JSON.parse(opt.body) : {};
  if (url.includes('api.telegram.org')) {
    if (tgDown) return new Response(JSON.stringify({ ok: false, description: 'down' }), { status: 500 });
    tg.push(b.text); return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (b.method === 'eth_call') return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: ethCall(b.params[0].to, b.params[0].data) }));
  throw new Error('unexpected fetch ' + url);
};
const kv = new Map(); let puts = 0;
// UPDATES: 'off' = only sales and disputes, as in v0.2; the rest is tested in alert-feed.test.mjs
const env = { TELEGRAM_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '4242', UPDATES: 'off', SALE_CONTRACT: 'off', STATE: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { puts++; kv.set(k, v); } } };
const state = () => JSON.parse(kv.get('state'));
const cron = async (e = env) => { tg = []; let p; await worker.scheduled({}, e, { waitUntil: (x) => { p = x; } }); await p; return tg; };
// the open dispute #22 sends its own daily reminder; leave it out while testing sales
const sales = async () => (await cron()).filter((x) => !x.includes('शिकायत #22'));
const page = async (path = '/', e = env) => (await worker.fetch(new Request('https://a.example' + path), e, {})).text();
console.log = ((orig) => (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"worker"')) return; orig(...a); })(console.log);

// 1) the move from v1.5: 22 old deals there (one of them an old, finished shop deal), a known dispute on #22, #23 finished; 24 finished ones on v1.6
for (let i = 0; i < 24; i++) deals.push(mk(AGB, MGR, 4, { createdAt: NOW - H }));
for (let i = 0; i < 22; i++) old.push(mk(i === 5 ? SHOP : AGB, MGR, 4, { createdAt: NOW - 3 * D, deliverBy: NOW - 2 * D }));
old.push(mk(AGB, MGR, 3, { createdAt: NOW - 10 * H, deliverBy: NOW + 14 * H, reviewBy: NOW + 14 * H, resolveBy: NOW + 6 * D }));
old.push(mk(AGB, OTHER, 4, { createdAt: NOW - 9 * H }));
kv.set('state', JSON.stringify({ v: 1, escrow: '0x6611f74ccc619555C7E5F1249919d30B3D3889db', scanFrom: 0, disputes: { 22: { first: NOW - 9 * H, last: NOW - 9 * H, resolveBy: NOW + 6 * D, lastDay: false, expired: false } }, tgChat: null, lastRun: null, lastCron: NOW - 900, savedAt: 0, testAt: 0, runAt: 0 }));
let m = await cron();
ok(m.length === 0, 'upgrade: no repeat of the known dispute, nothing for old finished deals: ' + JSON.stringify(m));
ok(state().saleFrom === U + 24 && state().scanFrom === U + 24 && state().scanOld === 22 && state().disputes['22'] && state().escrow.toLowerCase() === ESC, 'upgrade: saleFrom set, dispute of the old contract remembered ' + JSON.stringify(state()));

// 2) a new sale -> one message, not repeated; the page only looks
deals.push(mk(SHOP, BUYER, 1));
let before = puts; let html = await page();
ok(tg.length === 0 && puts === before && html.includes('1 सूचना भेजनी बाकी') && html.includes('माल दर्ज करना बाकी'), 'page shows the sale but sends and saves nothing');
m = await sales();
ok(m.length === 1 && /नई बिक्री, सौदा #24/.test(m[0]) && m[0].includes('0.005 USDC') && m[0].includes('Account 1') && m[0].includes('https://aic-x402.prem-s-gurjar.workers.dev/seller') && m[0].includes('24 घंटे') === false, 'new sale message: ' + m[0]);
ok(/1 दिन 0 घंटे बचे|23 घंटे/.test(m[0]) && m[0].includes('rejectDeal(24)') && m[0].includes('"late"'), 'message gives the time left and the way out');
NOW += 900; ok((await sales()).length === 0, 'no second message for the same sale');

// 3) someone else's deal -> nothing
deals.push(mk(AGB, OTHER, 1)); NOW += 900;
ok((await sales()).length === 0, 'no message for other sellers');

// 4) reminders at 12 h and 3 h, once each, then "time over" once
NOW = deals[24].deliverBy - 12 * H + 60; m = await sales(); ok(m.length === 1 && /याद: सौदा #24/.test(m[0]), '12 h reminder');
NOW += 900; ok((await sales()).length === 0, '12 h reminder only once');
NOW = deals[24].deliverBy - 3 * H + 60; m = await sales(); ok(m.length === 1 && /3 घंटे से कम/.test(m[0]), '3 h reminder');
NOW += 900; ok((await sales()).length === 0, '3 h reminder only once');
deals[25].status = 4;
NOW = deals[24].deliverBy + 60; m = await sales(); ok(m.length === 1 && /समय निकल गया/.test(m[0]) && m[0].includes('rejectDeal(24)') && m[0].includes('refundNoDelivery(24)'), 'deadline passed message');
NOW += 900; ok((await sales()).length === 0, 'deadline message only once');
deals[24].status = 5; NOW += 900; m = await sales(); ok(m.length === 1 && /पैसा खरीदार को लौटा/.test(m[0]) && /समय पर दर्ज नहीं/.test(m[0]), 'refund reported');
NOW += 900; ok((await sales()).length === 0, 'refund reported once');

// 5) delivered in time, buyer silent -> "you can claim" once -> paid
deals.push(mk(SHOP, BUYER, 1)); m = await sales(); ok(m.length === 1 && /#26/.test(m[0]), 'sale #26');
deals[26].status = 2; deals[26].reviewBy = NOW + D; NOW += 900; ok((await sales()).length === 0, 'no message when delivered');
html = await page(); ok(html.includes('माल दर्ज है, खरीदार की जाँच'), 'page: waiting for the buyer');
NOW = deals[26].reviewBy + 60; m = await sales(); ok(m.length === 1 && /अब पैसा ले सकते हैं/.test(m[0]) && /claimAfterReview/.test(m[0]), 'claim message');
NOW += 900; ok((await sales()).length === 0, 'claim message only once');
deals[26].status = 4; NOW += 900; m = await sales(); ok(m.length === 1 && /पूरा, पैसा मिल गया/.test(m[0]), 'paid message');

// 6) made and finished between two checks -> one closing message
deals.push(mk(SHOP, BUYER, 4)); NOW += 900; m = await sales(); ok(m.length === 1 && /सौदा #27 पूरा/.test(m[0]), 'fast sale still reported');
NOW += 900; ok((await sales()).length === 0, 'fast sale reported once');

// 7) dispute on a sale -> dispute messages only, one closing message
deals.push(mk(SHOP, BUYER, 1)); await sales();
Object.assign(deals[28], { status: 3, reviewBy: NOW + D, resolveBy: NOW + 7 * D }); NOW += 900;
m = await sales(); ok(m.length === 1 && /नई शिकायत, सौदा #28/.test(m[0]) && m[0].includes('Judge (0xd5c7…16e0)'), 'dispute on a sale, judge named');
deals[28].status = 5; NOW += 900; m = await sales(); ok(m.length === 1 && /शिकायत #28 निपट गई/.test(m[0]), 'one closing message for a disputed sale');
NOW += 900; ok((await sales()).length === 0, 'nothing more for #28');

// 8) Telegram down: the message is not lost, even if the deal ends meanwhile
deals.push(mk(SHOP, BUYER, 1)); tgDown = true; ok((await sales()).length === 0 && !state().sales[U + 29], 'Telegram down: not marked as sent');
deals[29].status = 4; NOW += 900; await sales(); NOW += 3600; tgDown = false;
m = await sales(); ok(m.length === 1 && /#29/.test(m[0]), 'sent later when Telegram is back');

// 9) old dispute flow unchanged: reminder after 24 h, last-day reminder
old[22].resolveBy = NOW + 3 * D; const st9 = state(); st9.disputes['22'].last = NOW - D - 10; kv.set('state', JSON.stringify(st9));
m = await cron(); ok(m.length === 1 && /शिकायत #22 \(पुराना v1\.5\) का फ़ैसला बाकी/.test(m[0]) && m[0].includes('resolve(22, true या false)') && m[0].toLowerCase().includes(V15 + '#writecontract'), 'daily dispute reminder still works');
old[22].status = 5; NOW += 900; m = await cron(); ok(m.length === 1 && /शिकायत #22 \(पुराना v1\.5\) निपट गई/.test(m[0]), 'dispute #22 closing message');
NOW += 900; await cron(); NOW += 900; await cron();
ok(Object.keys(state().sales).length === 0 && state().scanFrom === U + deals.length && state().scanOld === old.length, 'finished sales are dropped from memory: ' + JSON.stringify(state().sales) + ' ' + state().scanFrom);

// 10) SELLER setting: another account, bad address, no shop link of ours for someone else's shop
const env2 = { ...env, SELLER: OTHER.toUpperCase().replace('0X', '0x'), STATE: { get: async () => null, put: async () => {} } };
deals = [mk(OTHER, BUYER, 1), mk(SHOP, BUYER, 1)];
m = await cron(env2); ok(m.length === 1 && /#0/.test(m[0]) && !m[0].includes('prem-s-gurjar'), 'SELLER picks the shop; no foreign link');
html = await page('/', { ...env2, SELLER: '0x123' }); ok(html.includes('SELLER में कोई पता ठीक नहीं') && html.includes('Account 1'), 'bad SELLER is reported, default used');
const js = JSON.parse(await page('/api/status', env2)); ok(js.worker === 'aic-alert-1.7' && js.sales.length === 1 && js.sales[0].status === 'Funded' && js.sales[0].id === 0 && js.sales[0].contract === 'v1.6', 'api/status lists sales');
ok(![await page(), await page('/api/status')].some((x) => x.includes(TOKEN)), 'token never shown');
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
