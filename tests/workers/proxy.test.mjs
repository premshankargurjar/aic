// Tests for workers/proxy v0.2.0: a seller joins with a signature, the operator approves, a buyer pays, the seller is paid out, the shop closes.
//   node tests/workers/prepare.mjs && node tests/workers/proxy.test.mjs
// The chain is chain16.mjs (it checks every signature with its own code), the seller's API is a pretend one. No network, made-up keys.
import crypto from 'node:crypto';
import * as X from './.build/x402.mjs';
import { Chain } from './chain16.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
console.log = ((orig) => (...a) => { if (/^(FAIL|pass)/.test(String(a[0]))) orig(...a); })(console.log);
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', E15 = '0x' + '15'.repeat(20), E16 = '0x' + '16'.repeat(20), MC = '0xca11bde05977b3631167028862be2a173976ca11';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
let ch = new Chain({ ...X, usdc: USDC, e15: E15, e16: E16, multicall: MC });
Date.now = () => ch.now * 1000; globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
const key = (n) => X.parseKey(crypto.createHash('sha256').update('proxy-test-' + n).digest('hex')), PAYOUT = key('payout'), payout = X.addressOf(PAYOUT), BUYER = key('buyer'), buyer = X.addressOf(BUYER);
let api = { status: 200, type: 'application/json', body: '{"items":[{"name":"ETH"},{"name":"BTC"}],"n":1}' }, asked = [];
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url === 'https://api.seller.example/.well-known/aic.txt') return new Response('payout: ' + payout);
  if (url === 'https://names.example/list') return new Response('ETH, BTC'); if (url === 'https://asleep.example/') return new Response('later', { status: 503 });
  if (url.startsWith('https://api.seller.example/')) { asked.push({ url, h: opt.headers }); return new Response(api.body, { status: api.status, headers: { 'content-type': api.type } }); }
  return new Response(JSON.stringify(ch.rpc(opt.body)));
};
const kv = new Map(), DATA = { get: async (k, t) => { const v = kv.get(k); return v === undefined ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { kv.set(k, v); } };
const PW = 'a long test password', env = { DATA, MASTER_KEY: 'c3'.repeat(16) + 'd4'.repeat(16), ADMIN_PASSWORD: PW, SALE_CONTRACT: E16, OLD_SALE_CONTRACT: E15 };
let seq = 0;
async function server(e = env) { // a new isolate: empty memory
  const m = await import('./.build/proxy.mjs?n=' + ++seq); let jobs = [];
  const go = async (path, init) => { const r = await m.default.fetch(new Request('https://proxy.example' + path, init), e, { waitUntil: (p) => jobs.push(p) }); return r; };
  return { go, idle: async () => { while (jobs.length) { const j = jobs; jobs = []; await Promise.all(j); } }, j: async (p, i) => { const r = await go(p, i); return { s: r.status, ...(await r.json()) }; }, t: async (p) => (await go(p)).text(),
    post: async (p, b, headers = {}) => { const r = await go(p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; } };
}
const sha = (t) => '0x' + crypto.createHash('sha256').update(t).digest('hex'), kec = (h) => X.bytesToHex(X.keccak256(X.hexToBytes(h))), str = (s) => kec(Buffer.from(s).toString('hex'));
const sig65 = (digest, k) => { const g = X.signHash(X.keccak256(X.hexToBytes(digest)), k); return '0x' + W(g.r) + W(g.s) + (27 + g.recovery).toString(16); };
const personal = (text, k) => sig65(Buffer.concat([Buffer.from('\x19Ethereum Signed Message:\n' + Buffer.byteLength(text)), Buffer.from(text)]).toString('hex'), k);
const API = { url: 'https://api.seller.example/v1/list?plan=full', price: '10000', name: 'Test list', text: 'A list of names, made up for the tests.', example: 'symbol=ETH&days=7', header: 'X-API-Key: hidden-word-123', acceptance: '{"required":["ETH"],"observe":"items[].name"}', source: 'https://names.example/list' };
function offerShop(o = {}, k = PAYOUT) {
  const b = { ...API, payout: X.addressOf(k), at: ch.now, ...o }, details = sha(JSON.stringify([b.url, b.price, b.name, b.text, b.example, b.header, b.acceptance, b.source]));
  return { ...b, signature: o.signature || personal(['AIC proxy: sell my API', 'Name: ' + b.name, 'Price: ' + b.price + ' (USDC, 6 decimals)', 'Pay to: ' + b.payout, 'Details: ' + details, 'Time: ' + b.at].join('\n'), k) };
}
const un64 = (h) => JSON.parse(Buffer.from(h, 'base64').toString());
let non = 0; const pay = (a) => {
  const m = { from: buyer, to: a.payTo, value: a.amount, validAfter: '0', validBefore: String(ch.now + a.maxTimeoutSeconds), nonce: '0x' + W(++non + 9e6) };
  const domain = kec(str('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + str('USD Coin') + str('2') + W(8453) + A(USDC)), body = kec(str('TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)') + A(m.from) + A(m.to) + W(m.value) + W(m.validAfter) + W(m.validBefore) + m.nonce.slice(2));
  return { 'PAYMENT-SIGNATURE': Buffer.from(JSON.stringify({ x402Version: 2, accepted: a, payload: { signature: sig65('1901' + domain + body, BUYER), authorization: m } })).toString('base64') };
};
const admin = { 'X-Admin': encodeURIComponent(PW) };

// 1) without settings: a page that helps to set it up, nothing else
let s = await server({}), r = await s.go('/'); ok(r.status === 200 && /MASTER_KEY/.test(await r.text()), 'the setup page');
r = await s.j('/aic/sellers'); ok(r.s === 503 && r.missing.join() === 'DATA,MASTER_KEY,ADMIN_PASSWORD' && r.version === 'aic-proxy-0.2.0', 'and nothing works yet');
r = await (await server({ ...env, ADMIN_PASSWORD: 'short' })).j('/aic/health'); ok(r.s === 503 && r.missing.join() === 'ADMIN_PASSWORD', 'a short password is no password');

// 2) an empty proxy
s = await server(); r = await s.j('/aic/health'); ok(r.s === 200 && r.ok && r.version === 'aic-proxy-0.2.0' && r.sellers === 0, 'health');
for (const p of ['/', '/sell', '/admin', '/llms.txt']) { const t = await s.t(p); ok(t.length > 500 && !/undefined|NaN|\[object/.test(t), 'page ' + p); }
ok((await s.go('/aic/admin')).status === 401 && (await s.go('/aic/admin', { headers: { 'X-Admin': 'a%20long%20test%20passwore' } })).status === 401, 'the operator page needs the password'); r = await s.j('/aic/admin', { headers: admin }); ok(r.s === 200 && r.sellers.length === 0, 'and opens with it');

// 3) what is refused when somebody wants to sell
const bad = async (o, why, status = 400) => { const x = await s.post('/aic/sellers', offerShop(o)); ok(x.s === status, why + ': ' + x.s + ' ' + x.error); };
await bad({ url: 'http://api.seller.example/v1' }, 'no https'); await bad({ url: 'https://10.0.0.1/v1' }, 'an address without a name'); await bad({ url: 'https://db.internal/v1' }, 'a private name'); await bad({ url: 'https://user:pw@api.seller.example/' }, 'a password in the address'); await bad({ url: 'https://proxy.example/p/x' }, 'the proxy itself');
await bad({ price: '100001' }, 'too dear'); await bad({ price: '4999' }, 'too cheap'); await bad({ text: 'too short' }, 'no description'); await bad({ header: 'Host: other.example' }, 'a header that is not allowed'); await bad({ example: 'plan=free' }, 'a parameter that the seller has fixed'); await bad({ acceptance: '{"required":[]}' }, 'a list without content');
await bad({ source: '' }, 'no source, no shop'); await bad({ source: 'http://names.example/list' }, 'a source without https'); await bad({ source: 'https://proxy.example/' }, 'the proxy as its own source');
await bad({ at: ch.now - 700 }, 'an old signature'); await bad({ signature: personal('something else', PAYOUT) }, 'another text was signed', 401); r = await s.post('/aic/sellers', { ...offerShop(), payout: buyer }); ok(r.s === 401, 'somebody else gets the money: refused');
api.status = 402; await bad({}, 'the API wants its own payment'); api.status = 200; api.type = 'text/html'; await bad({}, 'a web page is no data'); api.type = 'application/json'; api.body = '{"items":[]}'; await bad({}, 'the answer is not complete'); api.body = '{"items":[{"name":"ETH"},{"name":"BTC"}],"n":1}';
ok(!kv.has('proxy:sellers'), 'nothing of that is stored');

// 4) a good one waits for the operator
asked = []; r = await s.post('/aic/sellers', offerShop()); const id = r.id; ok(r.s === 200 && r.status === 'pending' && /^[0-9a-f]{12}$/.test(id) && /Do not send money/.test(r.next), 'taken, and waits: ' + JSON.stringify(r));
ok(asked.length === 1 && asked[0].url === 'https://api.seller.example/v1/list?plan=full&symbol=ETH&days=7' && asked[0].h['X-API-Key'] === 'hidden-word-123', 'the API was tried once, with the header of the seller');
ok(!/hidden-word|plan=full/.test([...kv.values()].join()) && kv.get('proxy:sellers').includes('"hostProof":true'), 'the header and the whole address are stored encrypted; the host is proven');
r = await s.j('/aic/admin', { headers: admin }); const shopWallet = r.sellers[0].wallet; ok(r.sellers.length === 1 && !('sealed' in r.sellers[0]) && /^0x[0-9a-f]{40}$/i.test(shopWallet) && !/hidden-word/.test(JSON.stringify(r)), 'the operator sees the shop, not its secrets');
ok((await s.go('/p/' + id)).status === 503 && (await s.j('/aic/sellers')).sellers.length === 0 && (await s.go('/p/ffffffffffff')).status === 404, 'not for sale before the approval');
r = await s.post('/aic/admin', { action: 'approve', id }, admin); ok(r.s === 200 && r.sellers[0].status === 'approved', 'approved'); r = await s.j('/aic/seller?id=' + id); ok(!r.open && r.todo.length === 2 && r.todo.join().includes(shopWallet) && /0\.1 USDC/.test(r.todo.join()), 'the shop says what to send where');
ch.st.bal[shopWallet.toLowerCase()] = 100000n; ch.st.eth[shopWallet.toLowerCase()] = 10n ** 14n; await s.idle(); ch.now += 70; await s.j('/aic/seller?id=' + id); await s.idle(); ch.now += 5; r = await s.j('/aic/seller?id=' + id); ok(r.open && r.todo.length === 0 && ch.agent(shopWallet.toLowerCase()).registered, 'the money is there: it joins by itself and opens ' + JSON.stringify(r.todo));

// 5) a buyer: the price first, then one signature
ch.now += 40; r = await s.j('/aic/sellers'); ok(r.sellers.length === 1 && r.sellers[0].open && r.sellers[0].source === 'https://names.example/list' && r.sellers[0].price === '0.01 USDC' && !/plan=full|hidden-word/.test(JSON.stringify(r)), 'for sale'); r = await s.j('/.well-known/x402.json'); ok(r.resources.length === 1 && r.resources[0].accepts[0].payTo === E16 && r.resources[0].accepts[0].scheme === 'exact', 'the x402 description');
const U = '/p/' + id + '?days=3&symbol=BTC&other=1'; r = await s.go(U); const o = un64(r.headers.get('PAYMENT-REQUIRED')), a = o.accepts[0]; await r.text();
ok(r.status === 402 && a.scheme === 'exact' && a.amount === '10000' && a.payTo === E16 && a.extra.aic.source === 'https://names.example/list' && a.extra.aic.complaintStakeAtomic === '1000' && a.extra.aic.terms === sha(a.extra.aic.termsText) && a.extra.aic.termsText.includes('/p/' + id + '?days=3&symbol=BTC|'), 'the offer names the question, in a fixed order: ' + a.extra.aic.termsText);
ch.st.bal[buyer] = 20000n; asked = []; const h1 = pay(a); r = await s.go(U, { headers: h1 }); const text = await r.text(), d = ch.st.deals[0];
ok(r.status === 200 && text === api.body && d && '0x' + d.report === sha(text) && '0x' + d.terms === a.extra.aic.terms && d.buyer === buyer && d.seller === shopWallet.toLowerCase() && ch.st.bal[buyer] === 10000n, 'bought: the answer of the API, and its hash in the deal ' + r.status + ' ' + text.slice(0, 160));
ok(asked.length === 1 && asked[0].url === 'https://api.seller.example/v1/list?plan=full&days=3&symbol=BTC' && asked[0].h['X-API-Key'] === 'hidden-word-123' && asked[0].h['X-AIC-Buyer'] === buyer, 'only the parameters of the example are passed on');
api.body = '{"items":[{"name":"ETH"}],"n":2}'; r = await s.go(U, { headers: h1 }); ok(r.status === 200 && await r.text() === text && ch.st.deals.length === 1 && ch.st.bal[buyer] === 10000n && asked.length === 1, 'the same payment again: the same bytes, not paid twice');
api.body = '{"items":[{"name":"SOL"}]}'; r = await s.go(U, { headers: pay(a) }); ok(r.status >= 500 && ch.st.deals.length === 1 && ch.st.bal[buyer] === 10000n, 'an answer that is not complete is not sold: ' + r.status); await r.text();
r = await s.j('/aic/deal?id=0'); ok(r.s === 200 && r.confirm && r.dispute && !/hidden-word/.test(JSON.stringify(r)), 'the buyer can say yes or complain'); ok((await s.go('/aic/deal?id=7')).status === 404, 'no such deal');

// 6) after the review time the money goes on to the seller, and a closed shop gives everything back
ch.st.bal[shopWallet.toLowerCase()] = 45000n; const turns = async (n) => { for (let i = 0; i < n; i++) { await s.j('/aic/health'); await s.idle(); ch.now += 70; } };
ch.now += 86400 + 100; await turns(2); ok(ch.st.deals[0].status === 2, 'one finished deal waits up to two days for others, to save gas'); ch.now += 172800; await turns(4);
ok(ch.st.deals[0].status === 4 && ch.st.bal[payout] === 55000n && !ch.st.bal[shopWallet.toLowerCase()], 'collected and paid out: ' + ch.st.bal[payout]);
const closing = (k) => ({ id, at: ch.now, signature: personal(['AIC proxy: close my shop and pay me out', 'Shop: ' + id, 'Time: ' + ch.now].join('\n'), k) });
ok((await s.post('/aic/close', closing(BUYER))).s === 401, 'only the seller closes the shop'); r = await s.post('/aic/close', closing(PAYOUT)); ok(r.s === 200 && r.status === 'closing' && (await s.go('/p/' + id)).status === 410, 'closing: nothing more is sold');
await turns(6); ok(!ch.agent(shopWallet.toLowerCase()).registered && ch.st.bal[payout] === 155000n && JSON.parse(kv.get('proxy:sellers'))[0].status === 'closed', 'the bond comes back and the shop is closed: ' + ch.st.bal[payout]);

// 7) another MASTER_KEY would mean other wallets: the server stops
r = await (await server({ ...env, MASTER_KEY: 'e5'.repeat(16) + 'f6'.repeat(16) })).j('/aic/health'); ok(r.s === 503 && /MASTER_KEY is not the one/.test(r.error), 'a changed MASTER_KEY is noticed');

// 8) the move from v1.5: a shop with its bond and a running sale there, and only a little money besides (like the demo shop of 28 Dec)
const born = async (o = {}, money = 15000n) => { // a shop that was approved and joined v1.5 before the update
  ch = new Chain({ ...X, usdc: USDC, e15: E15, e16: E16, multicall: MC }); kv.clear(); s = await server(); const x = await s.post('/aic/sellers', offerShop(o)); await s.post('/aic/admin', { action: 'approve', id: x.id }, admin);
  const w = (await s.j('/aic/admin', { headers: admin })).sellers[0].wallet.toLowerCase(); ch.st.eth[w] = 10n ** 15n; ch.st.bal[w] = money; Object.assign(ch.agent(w, 5), { registered: true, bond: 100000n, good: 3, bad: 1 }); ch.st.old.held = 100000n; ch.st.bal[E15] = 100000n;
  const l = JSON.parse(kv.get('proxy:sellers')); delete l[0].source; delete l[0].sourceAnswers; kv.set('proxy:sellers', JSON.stringify(l)); s = await server(); return { id: x.id, w }; };
const sum = () => ch.st.bal[E15] === ch.st.old.held && (ch.st.bal[E16] || 0n) === ch.st.held;
api.body = '{"items":[{"name":"ETH"},{"name":"BTC"}],"n":1}'; let z = await born(); r = await s.j('/aic/seller?id=' + z.id); ok(!r.open && /moving to the new contract/.test(r.todo.join()), 'it says that it is moving ' + JSON.stringify(r.todo)); await turns(3); r = await s.j('/aic/seller?id=' + z.id);
ok(r.open && !ch.agent(z.w, 5).registered && ch.agent(z.w).registered && ch.st.bal[z.w] === 15000n && sum() && !ch.st.bal[payout], 'out of v1.5, into v1.6, with the same money, by itself'); r = await s.j('/aic/sellers'); ok(r.sellers[0].confirmedDeals === 3 && r.sellers[0].lostDeals === 1 && r.sellers[0].source === null && r.contract === E16, 'its record goes along; an older shop without a source stays');
z = await born(); ch.st.old.deals.push({ buyer, seller: z.w, amount: 10000n, terms: '11'.repeat(32), report: '22'.repeat(32), created: ch.now - 60, reviewBy: ch.now + 5000, resolveBy: 0, status: 2 }); ch.agent(z.w, 5).open = 1; ch.st.old.held += 10000n; ch.st.bal[E15] += 10000n; r = await s.j('/aic/seller?id=' + z.id); ok(!r.open && /or wait until the open deals/.test(r.todo.join()), 'a running sale there: it says so');
r = await s.j('/aic/deal?id=0'); ok(r.contract === E15 && r.complaintStakeAtomic === '100000' && r.dispute.send.contract === E15, 'its buyer still finds the deal, with the old stake'); ch.st.bal[buyer] = 200000n;
const typed = (x) => { const m = x.sign.message, domain = kec(str('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + str('USD Coin') + str('2') + W(8453) + A(USDC)); return sig65('1901' + domain + kec(str('ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)') + A(m.from) + A(m.to) + W(m.value) + W(m.validAfter) + W(m.validBefore) + m.nonce.slice(2)), BUYER); };
r = await s.post('/aic/act', { ...r.confirm.send, signature: typed(r.confirm) }); ok(r.s === 200 && r.contract === E15 && ch.st.old.deals[0].status === 4 && ch.agent(z.w, 5).good === 4, 'and can say yes there ' + JSON.stringify(r)); await turns(4); ok(ch.agent(z.w).registered && !ch.agent(z.w, 5).registered && sum(), 'then it moves');
z = await born({}, 400000n); ch.st.old.deals.push({ buyer, seller: z.w, amount: 10000n, terms: '11'.repeat(32), report: '22'.repeat(32), created: ch.now - 90000, reviewBy: ch.now - 60, resolveBy: 0, status: 2 }); ch.agent(z.w, 5).open = 1; ch.st.old.held += 10000n; ch.st.bal[E15] += 10000n; await turns(1); ok(ch.agent(z.w).registered && ch.agent(z.w, 5).registered, 'with money enough it opens in v1.6 first'); await turns(5);
ok(ch.st.old.deals[0].status === 4 && !ch.agent(z.w, 5).registered && ch.st.bal[payout] === 410000n && ch.agent(z.w).bond === 100000n && sum(), 'then collects, leaves, and pays the rest out: ' + ch.st.bal[payout]);
// a closing shop leaves both contracts before it is closed
z = await born(); const bye = { id: z.id, at: ch.now + 5, signature: '' }; ch.now += 5; bye.signature = personal(['AIC proxy: close my shop and pay me out', 'Shop: ' + z.id, 'Time: ' + bye.at].join('\n'), PAYOUT); r = await s.post('/aic/close', bye); ok(r.s === 200, 'closing'); await turns(7); ok(!ch.agent(z.w, 5).registered && !ch.agent(z.w).registered && ch.st.bal[payout] === 115000n && JSON.parse(kv.get('proxy:sellers'))[0].status === 'closed', 'everything goes to the seller, nothing stays in v1.5: ' + ch.st.bal[payout]);

// 9) a dearer thing: the payment names the shop and the terms
ch = new Chain({ ...X, usdc: USDC, e15: E15, e16: E16, multicall: MC }); kv.clear(); s = await server(); r = await s.post('/aic/sellers', offerShop({ price: '80000', source: 'https://asleep.example/' })); const dear = r.id; ok(r.status === 'pending', 'a source that does not answer just now is no reason to refuse'); r = await s.j('/aic/admin', { headers: admin }); ok(r.sellers[0].sourceAnswers === false && r.sellers[0].source === 'https://asleep.example/', 'but the operator sees it'); const w9 = r.sellers[0].wallet.toLowerCase(); await s.post('/aic/admin', { action: 'approve', id: dear }, admin);
ch.st.eth[w9] = 10n ** 15n; ch.st.bal[w9] = 100000n; ch.st.bal[buyer] = 300000n; await s.j('/aic/seller?id=' + dear); await s.idle(); ch.now += 70; r = await s.go('/p/' + dear); const b9 = await r.json(), a9 = b9.accepts[0]; ok(r.status === 402 && b9.x402Version === 2 && a9.scheme === 'aic-bound' && a9.amount === '80000', 'the offer has the other scheme');
r = await s.go('/p/' + dear, { headers: pay({ ...a9, scheme: 'exact' }) }); ok(r.status === 402 && /up to 0\.01 USDC only/.test((await r.json()).error) && !ch.st.deals.length, 'an ordinary signature is refused');
{ const q = a9.extra.aic.offer.payload, random = '0x' + W(77), nonce = '0x' + ch.saleNonce(q.seller, q.terms.slice(2), 0, random.slice(2)), m = { from: buyer, to: a9.payTo, value: a9.amount, validAfter: '0', validBefore: String(ch.now + 300), nonce }; r = await s.go('/p/' + dear, { headers: { 'PAYMENT-SIGNATURE': Buffer.from(JSON.stringify({ x402Version: 2, accepted: a9, payload: { signature: typed({ sign: { message: m } }), authorization: m, random } })).toString('base64') } }); ok(r.status === 200 && ch.st.deals.length === 1 && ch.st.deals[0].amount === 80000n && ch.st.bal[buyer] === 220000n, 'the right one is sold: ' + r.status); await r.text(); }
ch.now += 5; r = await s.j('/aic/seller?id=' + dear); r = await s.go('/p/' + dear); ok(r.status === 402 || r.status === 503, 'still there'); ch.now += 65; r = await s.j('/aic/seller?id=' + dear); ok(!r.open && /open sales together/.test(r.todo.join()), 'one open sale of 0.08 fills the bond of 0.1: ' + JSON.stringify(r.todo));
r = JSON.parse(await s.t('/.well-known/x402.json')); ok(r.resources.length === 0 || r.resources[0].accepts[0].scheme === 'aic-bound', 'the description names the scheme');
for (const p of ['/', '/sell', '/llms.txt', '/s/' + dear]) { const t = await s.t(p); ok(!/undefined|NaN|\[object/.test(t.replace(/===undefined/g, '')), 'no gaps in ' + p); }
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
