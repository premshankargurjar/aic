// Tests for workers/proxy v0.1.2: a seller joins with a signature, the operator approves, a buyer pays, the seller is paid out, the shop closes.
//   node tests/workers/prepare.mjs && node tests/workers/proxy.test.mjs
// The chain is chain15.mjs (it checks every signature with its own code), the seller's API is a pretend one. No network, made-up keys.
import crypto from 'node:crypto';
import * as X from './.build/x402.mjs';
import { Chain } from './chain15.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
console.log = ((orig) => (...a) => { if (/^(FAIL|pass)/.test(String(a[0]))) orig(...a); })(console.log);
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', E15 = '0x' + '15'.repeat(20), MC = '0xca11bde05977b3631167028862be2a173976ca11';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
const ch = new Chain({ ...X, usdc: USDC, e14: '0x' + '14'.repeat(20), e15: E15, multicall: MC, old: () => '0x' }), call0 = ch.call.bind(ch);
ch.call = (from, to, data, logs) => { // what only the proxy needs: ecrecover, plain USDC transfers, leaving the contract, sending ETH
  const t = to.toLowerCase(), h = data.slice(10), at = '0x' + h.slice(24, 64);
  if (t === '0x' + '1'.padStart(40, '0')) { const d = data.slice(2), who = ch.recover(d.slice(0, 64), BigInt('0x' + d.slice(128, 192)), BigInt('0x' + d.slice(192, 256)), Number(BigInt('0x' + d.slice(64, 128))) - 27); return who ? A(who) : ''; }
  if (t === USDC && data.startsWith('0xa9059cbb')) { ch.move(from, at, BigInt('0x' + h.slice(64, 128))); return W(1); }
  if (t === E15 && data.startsWith('0xe79a198f')) { const a = ch.agent(from); ch.st.held -= a.bond; ch.move(E15, from, a.bond); a.registered = false; a.bond = 0n; return ''; }
  if (data === '0x') { ch.st.eth[from] = 2000000000000n; return ''; }
  return call0(from, to, data, logs);
};
Date.now = () => ch.now * 1000; globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
const key = (n) => X.parseKey(crypto.createHash('sha256').update('proxy-test-' + n).digest('hex')), PAYOUT = key('payout'), payout = X.addressOf(PAYOUT), BUYER = key('buyer'), buyer = X.addressOf(BUYER);
let api = { status: 200, type: 'application/json', body: '{"items":[{"name":"ETH"},{"name":"BTC"}],"n":1}' }, asked = [];
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url === 'https://api.seller.example/.well-known/aic.txt') return new Response('payout: ' + payout);
  if (url.startsWith('https://api.seller.example/')) { asked.push({ url, h: opt.headers }); return new Response(api.body, { status: api.status, headers: { 'content-type': api.type } }); }
  return new Response(JSON.stringify(ch.rpc(opt.body)));
};
const kv = new Map(), DATA = { get: async (k, t) => { const v = kv.get(k); return v === undefined ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { kv.set(k, v); } };
const PW = 'a long test password', env = { DATA, MASTER_KEY: 'c3'.repeat(16) + 'd4'.repeat(16), ADMIN_PASSWORD: PW, SALE_CONTRACT: E15 };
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
const API = { url: 'https://api.seller.example/v1/list?plan=full', price: '10000', name: 'Test list', text: 'A list of names, made up for the tests.', example: 'symbol=ETH&days=7', header: 'X-API-Key: hidden-word-123', acceptance: '{"required":["ETH"],"observe":"items[].name"}' };
function offerShop(o = {}, k = PAYOUT) {
  const b = { ...API, payout: X.addressOf(k), at: ch.now, ...o }, details = sha(JSON.stringify([b.url, b.price, b.name, b.text, b.example, b.header, b.acceptance]));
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
r = await s.j('/aic/sellers'); ok(r.s === 503 && r.missing.join() === 'DATA,MASTER_KEY,ADMIN_PASSWORD' && r.version === 'aic-proxy-0.1.2', 'and nothing works yet');
r = await (await server({ ...env, ADMIN_PASSWORD: 'short' })).j('/aic/health'); ok(r.s === 503 && r.missing.join() === 'ADMIN_PASSWORD', 'a short password is no password');

// 2) an empty proxy
s = await server(); r = await s.j('/aic/health'); ok(r.s === 200 && r.ok && r.version === 'aic-proxy-0.1.2' && r.sellers === 0, 'health');
for (const p of ['/', '/sell', '/admin', '/llms.txt']) { const t = await s.t(p); ok(t.length > 500 && !/undefined|NaN|\[object/.test(t), 'page ' + p); }
ok((await s.go('/aic/admin')).status === 401 && (await s.go('/aic/admin', { headers: { 'X-Admin': 'a%20long%20test%20passwore' } })).status === 401, 'the operator page needs the password'); r = await s.j('/aic/admin', { headers: admin }); ok(r.s === 200 && r.sellers.length === 0, 'and opens with it');

// 3) what is refused when somebody wants to sell
const bad = async (o, why, status = 400) => { const x = await s.post('/aic/sellers', offerShop(o)); ok(x.s === status, why + ': ' + x.s + ' ' + x.error); };
await bad({ url: 'http://api.seller.example/v1' }, 'no https'); await bad({ url: 'https://10.0.0.1/v1' }, 'an address without a name'); await bad({ url: 'https://db.internal/v1' }, 'a private name'); await bad({ url: 'https://user:pw@api.seller.example/' }, 'a password in the address'); await bad({ url: 'https://proxy.example/p/x' }, 'the proxy itself');
await bad({ price: '100001' }, 'too dear'); await bad({ price: '4999' }, 'too cheap'); await bad({ text: 'too short' }, 'no description'); await bad({ header: 'Host: other.example' }, 'a header that is not allowed'); await bad({ example: 'plan=free' }, 'a parameter that the seller has fixed'); await bad({ acceptance: '{"required":[]}' }, 'a list without content');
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
ch.now += 40; r = await s.j('/aic/sellers'); ok(r.sellers.length === 1 && r.sellers[0].open && r.sellers[0].price === '0.01 USDC' && !/plan=full|hidden-word/.test(JSON.stringify(r)), 'for sale'); r = await s.j('/.well-known/x402.json'); ok(r.resources.length === 1 && r.resources[0].accepts[0].payTo === E15, 'the x402 description');
const U = '/p/' + id + '?days=3&symbol=BTC&other=1'; r = await s.go(U); const o = un64(r.headers.get('PAYMENT-REQUIRED')), a = o.accepts[0]; await r.text();
ok(r.status === 402 && a.scheme === 'exact' && a.amount === '10000' && a.payTo === E15 && a.extra.aic.terms === sha(a.extra.aic.termsText) && a.extra.aic.termsText.includes('/p/' + id + '?days=3&symbol=BTC|'), 'the offer names the question, in a fixed order: ' + a.extra.aic.termsText);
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
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
