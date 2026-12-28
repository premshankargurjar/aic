// Tests for plain x402 sales in workers/x402-kit v1.6 (contract v1.6): an ordinary x402 payment, start to end, and what can go wrong.
//   node tests/workers/prepare.mjs && node tests/workers/plain.test.mjs
// The chain is chain16.mjs: it decodes the transactions the worker signs and checks every signature with its own code. No network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import * as X from './.build/x402.mjs';
import { Chain } from './chain16.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', E14 = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', E15 = '0x' + '15'.repeat(20), E16 = '0x' + '16'.repeat(20), JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0', MC = '0xca11bde05977b3631167028862be2a173976ca11';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
const KEY = '0x' + 'a1'.repeat(32), ACC1 = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48';
const key = (n) => X.parseKey(crypto.createHash('sha256').update('buyer' + n).digest('hex')), SHOP = X.addressOf(X.parseKey(KEY));
const old14 = (data) => { const s = data.slice(0, 10), S = X.SEL; if (s === S.VERSION) return '0x' + W(32) + W(15) + Buffer.from('AICMarketV3-1.4').toString('hex').padEnd(64, '0'); if (s === S.usdc) return '0x' + A(USDC); if (s === S.dealsCount || s === S.paused) return '0x' + W(0); if (s === S.reputation) return '0x' + W(0).repeat(6) + W(1); if (s === S.agents) return '0x' + W(1) + W(100000) + W(0).repeat(7); if (s === S.agentExtra) return '0x' + W(0).repeat(3); return '0x' + W(s === S.bondAmount ? 100000 : s === S.maxDealAmount ? 1000000 : s === S.minDealAmount ? 1000 : 86400); };
let ch; const newChain = () => { ch = new Chain({ ...X, usdc: USDC, e14: E14, e15: E15, e16: E16, multicall: MC, old: old14 }); return ch; };
Date.now = () => ch.now * 1000;
globalThis.setTimeout = ((orig) => (fn) => orig(fn, 0))(setTimeout);
let dead = new Set(), seen = [], up = null, upCalls = [], logged = ''; console.log = ((orig) => (...a) => { logged += a.join(' '); if (String(a[0]).startsWith('FAIL') || String(a[0]).startsWith('pass')) orig(...a); })(console.log);
globalThis.fetch = async (url, opt) => {
  url = String(url);
  if (url.startsWith('https://seller.example/')) { upCalls.push(opt.headers); return new Response(up, { headers: { 'content-type': 'application/json' } }); }
  seen.push([url, JSON.parse(opt.body).method]); await null;
  if (dead.has(url) || dead.has('all')) return new Response('busy', { status: 429 });
  return new Response(JSON.stringify(ch.rpc(opt.body)));
};
let seq = 0;
async function shop(env = {}) { // a new isolate: empty memory
  const m = await import('./.build/x402.mjs?plain=' + ++seq), e = { SELLER_KEY: KEY, SALE_CONTRACT: E16, OLD_SALE_CONTRACT: E15, ...env }, jobs = [];
  const go = async (path, init) => m.default.fetch(new Request('https://x.example' + path, init), e, { waitUntil: (p) => jobs.push(p) });
  return { m, go, j: async (p, i) => (await go(p, i)).json(), t: async (p) => (await go(p)).text(), idle: () => Promise.all(jobs), tick: async () => { const w = []; await m.default.scheduled({}, e, { waitUntil: (p) => w.push(p) }); await Promise.all(w); } };
}
const fund = (a, usdc, eth = 0n) => { ch.st.bal[a] = (ch.st.bal[a] || 0n) + BigInt(usdc); if (eth) ch.st.eth[a] = (ch.st.eth[a] || 0n) + eth; };
const ready = async (env) => { fund(SHOP, 100000, 10n ** 14n); const s = await shop(env); await s.go('/aic/health'); await s.idle(); return s; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64'), un64 = (h) => JSON.parse(Buffer.from(h, 'base64').toString()), sha = (t) => '0x' + crypto.createHash('sha256').update(t).digest('hex');
// what an x402 client does: EIP-712 over TransferWithAuthorization (or ReceiveWithAuthorization for the signed yes and no)
const kec = (h) => X.bytesToHex(X.keccak256(X.hexToBytes(h))), str = (s) => kec(Buffer.from(s).toString('hex'));
function signAuth(k, m, type = 'TransferWithAuthorization', dom = {}) {
  const d = { name: 'USD Coin', version: '2', chainId: 8453, verifyingContract: USDC, ...dom };
  const domain = kec(str('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + str(d.name) + str(d.version) + W(d.chainId) + A(d.verifyingContract));
  const g = X.signHash(X.keccak256(X.hexToBytes('1901' + domain + kec(str(type + '(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)') + A(m.from) + A(m.to) + W(m.value) + W(m.validAfter) + W(m.validBefore) + m.nonce.slice(2)))), k);
  return '0x' + W(g.r) + W(g.s) + (27 + g.recovery).toString(16);
}
let non = 0; const pay2 = (acc, k, o = {}, res = {}) => { const m = { from: X.addressOf(k), to: acc.payTo, value: acc.amount, validAfter: '0', validBefore: String(ch.now + acc.maxTimeoutSeconds), nonce: '0x' + W(++non + 7e6), ...o }; return { 'PAYMENT-SIGNATURE': b64({ x402Version: 2, accepted: acc, payload: { signature: signAuth(k, m), authorization: m }, ...res }) }; };
const offerOf = (r) => un64(r.headers.get('PAYMENT-REQUIRED')).accepts.find((a) => a.scheme === 'exact');
const U = '/api/signals';

// 1) from an empty wallet to an open shop, without any click
newChain(); let s = await shop(), r = await s.j('/aic/info');
ok(r.ready && r.sale && !r.sale.ready && r.sale.todo.map((t) => t.code).join() === 'gas,bond' && r.sale.seller === SHOP && r.sale.todo[1].text.includes('0.1 USDC') && r.sale.todo[1].text.includes(SHOP), 'an empty wallet: it says what to send where ' + JSON.stringify(r.sale));
r = await s.go(U); ok(r.status === 503 && (await r.json()).todo.length === 2, 'no offer while the shop is closed');
fund(SHOP, 150000, 10n ** 14n); ch.now += 5; r = await s.j('/aic/info'); ok(r.sale.todo.map((t) => t.code).join() === 'joining', 'the money is there: joining'); await s.idle();
ok(ch.agent(SHOP).registered && ch.agent(SHOP).bond === 100000n && ch.st.bal[SHOP] === 50000n && ch.sent.length === 1, 'the server joined by itself, one transaction');
r = await s.j('/aic/info'); ok(r.sale.ready && r.sale.todo.length === 0 && r.sale.contractVersion === 'AICMarketV3-1.6' && r.links.buyPage.endsWith('/buy'), 'open'); await s.idle(); ok(ch.sent.length === 1, 'joined only once');

// 2) the offer, for version 2 (header) and version 1 (body)
r = await s.go(U); let body = await r.json(), v2 = un64(r.headers.get('PAYMENT-REQUIRED')), a = v2.accepts[0];
ok(r.status === 402 && v2.x402Version === 2 && v2.accepts.length === 1 && a.scheme === 'exact' && a.network === 'eip155:8453' && a.amount === '5000' && a.payTo === E16 && a.asset.toLowerCase() === USDC && a.maxTimeoutSeconds === 300 && a.extra.name === 'USD Coin' && a.extra.version === '2' && v2.resource.url === 'https://x.example' + U, 'v2 offer');
ok(body.x402Version === 1 && body.accepts.length === 1 && body.accepts[0].network === 'base' && body.accepts[0].maxAmountRequired === '5000' && body.accepts[0].resource === 'https://x.example' + U && ['description', 'mimeType', 'payTo', 'asset'].every((k) => typeof body.accepts[0][k] === 'string') && JSON.stringify(body.v2) === JSON.stringify(v2), 'v1 offer in the body');
ok(a.extra.aic.terms === sha(a.extra.aic.termsText) && a.extra.aic.termsText === 'aic-x402-v4|/api/signals|{"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}|' && a.extra.aic.seller === SHOP && a.extra.aic.complaintStakeAtomic === '500' && a.extra.aic.complaintStakePercent === 10 && /not the seller/.test(a.extra.aic.note) && !/undefined|null,/.test(JSON.stringify(a)), 'the AIC part of the offer');
const so = a.extra.aic.offer, recover = (o) => { const p = o.payload, dom = kec(str('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + str(o.domain.name) + str(o.domain.version) + W(o.domain.chainId) + A(o.domain.verifyingContract)), dig = kec('1901' + dom + kec(str(o.type) + A(p.seller) + str(p.resource) + A(p.asset) + W(p.amount) + W(p.expiry) + p.offerId.slice(2) + p.terms.slice(2))), g = o.signature.slice(2); return ch.recover(dig, BigInt('0x' + g.slice(0, 64)), BigInt('0x' + g.slice(64, 128)), parseInt(g.slice(128), 16) - 27); };
ok(recover(so) === SHOP && so.payload.terms === a.extra.aic.terms && so.payload.resource === 'https://x.example' + U && so.payload.amount === '5000' && so.payload.expiry === String(ch.now + 600) && so.domain.verifyingContract === E16 && so.type.startsWith('Offer(address seller,string resource,'), 'the offer is signed by the seller, with the terms'); ok(offerOf(await s.go(U)).extra.aic.offer.payload.offerId !== so.payload.offerId, 'every offer has its own id');
ok(r.headers.get('PAYMENT-REQUIRED').length < 6000, 'the header stays small: ' + r.headers.get('PAYMENT-REQUIRED').length);

// 3) a buyer with 0.005 USDC and nothing else
const B1 = key(1), b1 = X.addressOf(B1); fund(b1, 5000);
const h1 = pay2(a, B1, {}, { resource: v2.resource }); r = await s.go(U, { headers: h1 }); const text1 = await r.text(); let set = r.status === 200 ? un64(r.headers.get('PAYMENT-RESPONSE')) : {};
ok(r.status === 200 && set.success && set.network === 'eip155:8453' && set.payer === b1 && set.amount === '5000' && /^0x[0-9a-f]{64}$/.test(set.transaction), 'bought: ' + r.status + ' ' + text1.slice(0, 200));
let d0 = ch.st.deals[0]; ok(d0 && '0x' + d0.report === sha(text1) && set.extensions.aic.reportHash === sha(text1) && '0x' + d0.terms === a.extra.aic.terms && set.extensions.aic.terms === a.extra.aic.terms && set.extensions.aic.dealId === '0' && d0.seller === SHOP && d0.buyer === b1, 'the deal holds the hash of exactly these bytes and the terms of the offer');
ok(ch.st.bal[b1] === 0n && ch.st.bal[E16] === 105000n && ch.st.held === 105000n && !ch.st.eth[b1], 'the buyer paid the price, no gas, and the money waits in the contract');
ok(JSON.parse(text1).signals.length === 2 && JSON.parse(text1).buyer === b1 && !/undefined/.test(text1), 'the data');
ok(ch.sent[1].tip <= 2000000n && ch.sent[1].maxFee < 20000000n && ch.sent[1].gas === 322500n && ch.sent[1].from === SHOP && ch.sent[1].to === E16 && ch.sent[1].value === 0n, 'the transaction');

// 4) the same payment again: the same bytes, never charged twice, also from another copy of the server; after 15 minutes no more
let n0 = ch.sent.length; r = await s.go(U, { headers: h1 }); ok(r.status === 200 && await r.text() === text1 && un64(r.headers.get('PAYMENT-RESPONSE')).transaction === set.transaction && ch.sent.length === n0, 'again: the same answer');
let s2 = await shop(); r = await s2.go(U, { headers: h1 }); ok(r.status === 200 && await r.text() === text1 && ch.sent.length === n0, 'again from a fresh server: ' + r.status);
ch.now += 400; s2 = await shop(); r = await s2.go(U, { headers: h1 }); ok(r.status === 200 && await r.text() === text1, 'expired, but sold before: still the same answer');
ch.block += 5000; ch.now += 1000; s2 = await shop(); r = await s2.go(U, { headers: h1 }); ok(r.status === 402 && /expired/.test((await r.json()).error) && ch.sent.length === n0, 'much later: refused');

newChain(); s = await ready(); a = offerOf(await s.go(U)); fund(b1, 10000); const hh = pay2(a, B1); r = await s.go(U, { headers: hh }); const t1 = await r.text(); ch.noLogs = true; s2 = await shop(); r = await s2.go(U, { headers: hh }); set = un64(r.headers.get('PAYMENT-RESPONSE') || b64({})); ok(r.status === 200 && await r.text() === t1 && set.transaction === '' && set.extensions.aic.dealId === '0', 'no RPC wants to search the log: the same answer, only without the transaction'); ch.noLogs = false;
s2 = await shop(); r = await s2.go(U, { headers: { ...hh, 'PAYMENT-SIGNATURE': pay2(a, B1, { nonce: un64(hh['PAYMENT-SIGNATURE']).payload.authorization.nonce })['PAYMENT-SIGNATURE'] } }); ok(r.status === 200 && ch.st.deals.length === 1, 'a new signature with the same number is the same payment');

// 5) version 1 of x402
newChain(); s = await ready(); a = offerOf(await s.go(U));
const B2 = key(2), b2 = X.addressOf(B2); fund(b2, 20000);
const v1m = (acc, k, o = {}) => { const m = { from: X.addressOf(k), to: acc.payTo, value: acc.maxAmountRequired, validAfter: String(ch.now - 600), validBefore: String(ch.now + acc.maxTimeoutSeconds), nonce: '0x' + W(++non + 7e6), ...o }; return { 'X-PAYMENT': b64({ x402Version: 1, scheme: 'exact', network: 'base', payload: { signature: signAuth(k, m), authorization: m } }), 'Access-Control-Expose-Headers': 'X-PAYMENT-RESPONSE' }; };
body = await s.j(U); r = await s.go(U, { headers: v1m(body.accepts[0], B2) }); let t2 = await r.text(); set = un64(r.headers.get('X-PAYMENT-RESPONSE') || b64({}));
ok(r.status === 200 && set.success && set.network === 'base' && set.payer === b2 && !r.headers.get('PAYMENT-RESPONSE') && '0x' + ch.st.deals[0].report === sha(t2) && t2 !== text1, 'version 1: ' + r.status + t2.slice(0, 200));

// 6) payments that are wrong: refused with a reason, nothing sent, nothing taken
n0 = ch.sent.length; const bal0 = ch.st.bal[b2];
const no = async (h, re, m, st = 402) => { const q = await s.go(U, { headers: h }), j = await q.json(); ok(q.status === st && re.test(j.error) && ch.sent.length === n0 && ch.st.bal[b2] === bal0, m + ': ' + q.status + ' ' + j.error); };
await no(pay2(a, B2, { value: '4999' }), /the price is 0.005 USDC/, 'too little'); await no(pay2(a, B2, { value: '5001' }), /the price is/, 'too much');
await no(pay2(a, B2, { to: SHOP }), /must go to/, 'paid to somebody else'); await no(pay2(a, B2, { validBefore: String(ch.now + 5) }), /expired/, 'expired'); await no(pay2(a, B2, { validAfter: String(ch.now + 60) }), /not yet valid/, 'not valid yet');
let bad = pay2(a, B2), obj = un64(bad['PAYMENT-SIGNATURE']); obj.payload.signature = obj.payload.signature.replace(/.(..)$/, (m) => (m[0] === '0' ? '1' : '0') + m.slice(1)); await no({ 'PAYMENT-SIGNATURE': b64(obj) }, /invalid signature/, 'a changed signature');
obj = un64(pay2(a, B2)['PAYMENT-SIGNATURE']); obj.payload.authorization.from = b1; await no({ 'PAYMENT-SIGNATURE': b64(obj) }, /invalid signature/, 'in the name of somebody else');
obj = un64(pay2(a, B2)['PAYMENT-SIGNATURE']); obj.payload.signature = signAuth(B2, obj.payload.authorization, 'TransferWithAuthorization', { name: 'USDC' }); await no({ 'PAYMENT-SIGNATURE': b64(obj) }, /invalid signature/, 'signed for another token name');
await no(pay2(a, B1), /not enough USDC/, 'no money'); await no(pay2(a, X.parseKey(KEY)), /buy from itself/, 'the shop itself');
for (const [change, re] of [[(o) => { o.x402Version = 1; }, /x402Version/], [(o) => { o.accepted.network = 'eip155:1'; }, /Base/], [(o) => { o.accepted.asset = E14; }, /USDC/], [(o) => { o.payload.authorization = null; }, /authorization/], [(o) => { o.payload.authorization.nonce = '0x12'; }, /nonce/], [(o) => { o.payload.signature = '0x'; }, /signature/], [(o) => { o.payload.authorization.value = '-1'; }, /value/], [(o) => { o.payload.authorization.from = 'me'; }, /from/]]) { obj = un64(pay2(a, B2)['PAYMENT-SIGNATURE']); change(obj); await no({ 'PAYMENT-SIGNATURE': b64(obj) }, re, 'bad payment', 400); }
await no({ 'X-PAYMENT': '%%%' }, /base64/, 'not base64', 400); await no({ 'X-PAYMENT': b64([]) }, /x402Version/, 'an array', 400); r = await s.go(U, { headers: { 'PAYMENT-SIGNATURE': 'x'.repeat(20000) } }); ok(r.status === 402, 'a giant header is not read');
r = await s.go(U, { headers: { 'PAYMENT-SIGNATURE': b64({ x402Version: 2, accepted: { scheme: 'aic-escrow' }, payload: { dealId: '1' } }) } }); ok(r.status === 402 && /does not take that kind/.test((await r.json()).error), 'the older way is not on here');
r = await s.go(U, { headers: pay2(a, B2) }); ok(r.status === 200, 'and a good one still works');

// 7) at the same time
newChain(); s = await ready(); a = offerOf(await s.go(U)); fund(b1, 5000 * 8); n0 = ch.sent.length;
let h = pay2(a, B1), rs = await Promise.all([1, 2, 3].map(() => s.go(U, { headers: h }))), ts = await Promise.all(rs.map((x) => x.text()));
ok(rs.every((x) => x.status === 200) && new Set(ts).size === 1 && ch.sent.length === n0 + 1 && ch.st.bal[b1] === 35000n, 'one payment sent three times at once: one sale, three equal answers ' + rs.map((x) => x.status));
s2 = await shop(); await s2.go('/aic/info'); h = pay2(a, B1); ch.mine = false; const two = [s.go(U, { headers: h }), s2.go(U, { headers: h })]; for (let i = 0; i < 6; i++) await new Promise((f) => setTimeout(f)); ch.mine = true;
rs = await Promise.all(two); ts = await Promise.all(rs.map((x) => x.text())); ok(rs.every((x) => x.status === 200) && ts[0] === ts[1] && ch.st.bal[b1] === 30000n && ch.st.deals.length === 2, 'the same payment at two copies of the server: one sale, two equal answers ' + rs.map((x) => x.status) + ts);
fund(b2, 5000); const B3 = key(3), b3 = X.addressOf(B3); fund(b3, 5000); ch.mine = false; const many = [s.go(U, { headers: pay2(a, B1) }), s2.go(U, { headers: pay2(a, B2) }), s.go(U, { headers: pay2(a, B3) })]; for (let i = 0; i < 6; i++) await new Promise((f) => setTimeout(f)); ch.mine = true;
rs = await Promise.all(many); ok(rs.every((x) => x.status === 200) && ch.st.deals.length === 5 && ch.st.held === 125000n, 'three buyers at once, two copies: three sales ' + rs.map((x) => x.status));
rs = await Promise.all([1, 2, 3, 4].map(() => s.go(U, { headers: pay2(a, B1) }))); ok(rs.every((x) => x.status === 200) && ch.st.bal[b1] === 5000n && Object.values(ch.receipts).filter((x) => x.status === '0x0' && x.why).length <= 1, 'four different payments of one buyer');
rs = await Promise.all([1, 2, 3].map(() => s.go(U, { headers: pay2(a, B1) }))); ok(rs.filter((x) => x.status === 200).length === 1 && rs.filter((x) => x.status === 402).length === 2 && ch.st.bal[b1] === 0n, 'money for one, three tries: one sale, two refusals'); ok(Object.values(ch.receipts).filter((x) => x.status === '0x0').length <= 1, 'and the shop paid for no failing transaction of a single buyer');

// another copy of the server takes the same transaction number a moment earlier
newChain(); s = await ready(); a = offerOf(await s.go(U)); fund(b1, 5000); ch.failSend = (raw) => { const t = ch.decodeTx(raw); ch.pool.push({ ...t, hash: '0xaa', to: USDC, data: X.SEL15.balanceOf + A(SHOP) }); };
r = await s.go(U, { headers: pay2(a, B1) }); ok(r.status === 200 && ch.sent.length === 3 && ch.sent[2].nonce === ch.sent[1].nonce + 1 && ch.st.bal[b1] === 0n, 'the number was taken: the next one is used ' + r.status + JSON.stringify(ch.sent.map((x) => x.nonce)));

// 8) the buyer takes the money away at the last moment, Base is slow, an RPC is down
newChain(); s = await ready(); a = offerOf(await s.go(U)); fund(b1, 50000);
ch.hook = () => { ch.st.bal[b1] = 0n; }; r = await s.go(U, { headers: pay2(a, B1) }); body = await r.json(); ok(r.status === 402 && /failed on Base, nothing was taken/.test(body.error) && !JSON.stringify(body).includes('BUY'), 'no money, no data: ' + r.status + body.error);
fund(b1, 50000); ch.mine = false; h = pay2(a, B1); r = await s.go(U, { headers: h }); body = await r.json(); ok(r.status === 503 && /you cannot pay twice/.test(body.error) && body.transaction && r.headers.get('retry-after') === '5', 'Base is slow: ask again'); ch.mineAll(); n0 = ch.sent.length; r = await s.go(U, { headers: h }); ok(r.status === 200 && ch.sent.length === n0 && ch.st.bal[b1] === 45000n, 'and the second try brings the data, no second payment ' + r.status); ch.mine = true;
dead.add('https://mainnet.base.org'); s2 = await shop(); r = await s2.go(U, { headers: pay2(a, B1) }); ok(r.status === 200 && ch.st.bal[b1] === 40000n, 'the first RPC is down: the next one does it ' + r.status + await r.text().then((x) => x.slice(0, 200)));
dead.add('all'); s2 = await shop(); r = await s2.go(U, { headers: pay2(a, B1) }); body = await r.json(); ok(r.status === 503 && /not taken/.test(body.error) && ch.st.bal[b1] === 40000n, 'all RPCs down: closed, nothing taken ' + body.error); r = await s2.j('/aic/health'); ok(r.sale.ready === false && r.ok === false, 'health says so'); dead.clear();
ch.failSend = (raw) => { ch.accept(raw); dead.add('all'); setTimeout(() => dead.clear()); throw new Error('x'); }; const f0 = globalThis.fetch; let lost = 0; globalThis.fetch = async (u, o) => { const q = JSON.parse(o.body); if (q.method === 'eth_sendRawTransaction') { if (!lost++) ch.answer(q.method, q.params); throw new TypeError('connection lost'); } return f0(u, o); }; ch.failSend = null; r = await s.go(U, { headers: pay2(a, B1) }); globalThis.fetch = f0; ok(r.status === 200 && ch.st.bal[b1] === 35000n, 'the answer to the sending got lost, the transaction did not: ' + r.status);
ch.baseFee = 40000000n; n0 = ch.sent.length; r = await s.go(U, { headers: pay2(a, B1) }); body = await r.json(); ok(r.status === 503 && /too expensive/.test(body.error) && ch.sent.length === n0, 'gas is dear: no sale, no loss'); ch.baseFee = 5000000n;
ch.st.eth[SHOP] = 1000n; r = await s.go(U, { headers: pay2(a, B1) }); body = await r.json(); ok(r.status === 503 && /not taken/.test(body.error) && ch.st.bal[b1] === 35000n, 'no gas in the shop: ' + body.error); ch.now += 61; r = await s.j('/aic/info'); ok(r.sale.todo[0].code === 'gas', 'and it says what is missing'); ch.st.eth[SHOP] = 10n ** 14n;
ch.reasonInData = false; ch.now += 5; r = await s.go(U, { headers: pay2(a, B2) }); ok(r.status === 402 && /not enough USDC/.test((await r.json()).error), 'an RPC that puts the reason into the message'); ch.reasonInData = true;

// 9) other data: a fixed text, and the seller's own API
newChain(); s = await ready({ DATA_MODE: 'static', DATA_TEXT: '{"x":1}\n', ACCEPTANCE: '{"required":["1"],"observe":"x"}' }); a = offerOf(await s.go(U)); fund(b1, 50000); r = await s.go(U, { headers: h = pay2(a, B1) }); ok(r.status === 200 && await r.text() === '{"x":1}\n' && '0x' + ch.st.deals[0].report === sha('{"x":1}\n'), 'fixed text');
s2 = await shop({ DATA_MODE: 'static', DATA_TEXT: '{"x":1,"y":2}' }); r = await s2.go(U, { headers: h }); ok(r.status === 402 && /already used/.test((await r.json()).error), 'a changed text is not passed off as the old answer');
// somebody else used the payment first (a plain signature names the contract, not the seller): no data for a deal that is not ours
ch.now += 1000; let q9 = un64((h = pay2(a, B1))['PAYMENT-SIGNATURE']).payload.authorization; ch.st.used[b1 + q9.nonce.slice(2)] = 1; ch.st.deals.push({ ...ch.st.deals[0], seller: b2, created: ch.now }); r = await s.go(U, { headers: h }); ok(r.status === 402 && /already used/.test((await r.json()).error), 'sold by another seller: not our answer');
ch.st.deals.pop(); ch.st.deals.push({ ...ch.st.deals[0], created: ch.now }); r = await s.go(U, { headers: pay2(a, B1, { validBefore: String(ch.now + 5) }) }); ok(r.status === 402 && /expired/.test((await r.json()).error), 'an expired payment that was never used is not answered because of another deal of the same buyer'); ch.st.deals.pop();
const kv = new Map(), DATA = { get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => { kv.set(k, v); } }, UP = { DATA_MODE: 'upstream', UPSTREAM_URL: 'https://seller.example/api', UPSTREAM_TOKEN: 'tok', DATA, ACCEPTANCE: '{"required":["200"],"observe":"status"}' };
s = await shop(UP); a = offerOf(await s.go(U)); up = '{"status":200,"n":1}'; upCalls = []; r = await s.go(U, { headers: pay2(a, B2) }); ok(r.status === 402 && upCalls.length === 0, 'the own API is not asked for a payment that is not good');
h = pay2(a, B1); r = await s.go(U, { headers: h }); body = await r.text(); ok(r.status === 200 && body === up && upCalls.length === 1 && upCalls[0]['X-AIC-Buyer'] === b1 && upCalls[0]['X-AIC-Payment-Id'].startsWith(b1 + ':0x') && upCalls[0].Authorization === 'Bearer tok' && upCalls[0]['X-AIC-Escrow'] === E16, 'the own API: ' + r.status + body);
up = '{"status":200,"n":2}'; s2 = await shop(UP); r = await s2.go(U, { headers: h }); ok(r.status === 200 && await r.text() === '{"status":200,"n":1}' && upCalls.length === 1, 'the stored answer comes back, not a new one');
upCalls = []; r = await s.go(U, { headers: pay2(a, B1, { validBefore: String(ch.now + 5) }) }); ok(r.status === 402 && upCalls.length === 0, 'the own API is not asked for an expired payment');
up = '{"status":500}'; n0 = ch.sent.length; r = await s.go(U, { headers: pay2(a, B1) }); body = await r.json(); ok(r.status === 502 && /Your payment was not taken/.test(body.error) && ch.sent.length === n0 && ch.st.bal[b1] === 40000n, 'an incomplete answer: nothing sold, nothing taken');

// 10) confirm and complain by signature, sent by the shop
newChain(); s = await ready(); a = offerOf(await s.go(U)); fund(b1, 200000); for (let i = 0; i < 3; i++) await s.go(U, { headers: pay2(a, B1) });
const deal = (id) => s.j('/aic/deal?id=' + id), act = async (b) => { const q = await s.go('/aic/act', { method: 'POST', body: JSON.stringify(b) }); return { st: q.status, ...await q.json() }; };
let d = await deal(0); ok(d.status === 'Delivered' && d.buyer === b1 && d.confirm.sign.message.value === '0' && d.dispute.sign.message.value === '500' && d.confirm.send.contract === E16 && d.confirm.sign.message.to === E16 && d.confirm.sign.message.nonce === '0x' + ch.nonceFor(2, 0, 0) && d.dispute.sign.message.nonce === '0x' + ch.nonceFor(3, 0, 0) && d.judge === JUDGE && d.complaintStakeAtomic === '500' && d.confirm.sign.types.ReceiveWithAuthorization.length === 6, 'the deal page: ' + JSON.stringify(d).slice(0, 300));
const yes = (x, k) => signAuth(k, x.sign.message, 'ReceiveWithAuthorization', x.sign.domain);
r = await act({ ...d.confirm.send, signature: yes(d.confirm, B2) }); ok(r.st === 400 && /invalid signature/.test(r.error), 'a yes signed by somebody else: ' + r.error);
r = await act({ ...d.confirm.send, action: 'dispute', signature: yes(d.confirm, B1) }); ok(r.st === 400 && ch.st.deals[0].status === 2, 'a yes cannot be used as a complaint');
r = await act({ ...d.confirm.send, dealId: '1', signature: yes(d.confirm, B1) }); ok(r.st === 400 && ch.st.deals[1].status === 2, 'nor for another deal');
let own = ch.st.bal[SHOP]; r = await act({ ...d.confirm.send, signature: yes(d.confirm, B1) }); ok(r.st === 200 && r.ok && ch.st.deals[0].status === 4 && ch.st.bal[SHOP] === own + 5000n && ch.agent(SHOP).good === 1 && ch.st.bal[b1] === 185000n, 'confirmed: the seller is paid, the buyer spent no gas'); d = await deal(0); ok(d.status === 'Released' && !d.confirm && !d.dispute, 'nothing more to sign');
d = await deal(1); r = await act({ ...d.dispute.send, signature: yes(d.dispute, B1) }); ok(r.st === 200 && ch.st.deals[1].status === 3 && ch.st.bal[b1] === 184500n && ch.st.held === 110500n, 'the shop sends the complaint about itself, with the stake (10% of the price)'); d = await deal(1); ok(d.status === 'Disputed' && d.decisionBy, 'disputed');
d = await deal(2); ch.now += 86500; r = await act({ ...d.dispute.send, signature: signAuth(B1, { ...d.dispute.sign.message, validBefore: String(ch.now + 99) }, 'ReceiveWithAuthorization'), validBefore: String(ch.now + 99) }); ok(r.st === 400 && /review time over/.test(r.error), 'too late to complain: ' + r.error); d = await deal(2); ok(d.status === 'Delivered' && !d.dispute, 'and the page offers it no more');
ch.st.deals.push({ ...ch.st.deals[2], seller: b2, status: 2, reviewBy: ch.now + 999 }); ch.st.deals[3].status = 2; r = await act({ action: 'confirm', dealId: '3', validAfter: '0', validBefore: '9999999999', signature: '0x' + '11'.repeat(65) }); ok(r.st === 404, 'not our deal: not our gas'); r = await act({ action: 'steal', dealId: '1' }); ok(r.st === 400, 'only confirm and dispute'); ok((await s.go('/aic/act')).status === 405 && (await s.go('/aic/act', { method: 'POST', body: '{' })).status === 400 && (await s.go('/aic/deal?id=99')).status === 404 && (await s.go('/aic/deal?id=x')).status === 400, 'bad requests');

// 11) the cron
newChain(); fund(SHOP, 100000, 10n ** 14n); s = await shop(); await s.tick(); ok(ch.agent(SHOP).registered, 'the cron joins too'); a = offerOf(await s.go(U)); fund(b1, 10n ** 6n);
for (let i = 0; i < 4; i++) await s.go(U, { headers: pay2(a, B1) }); n0 = ch.sent.length; await s.tick(); ok(ch.sent.length === n0, 'the review time is not over'); ch.now += 86500; await s.tick(); ok(ch.sent.length === n0, 'four finished deals: it waits for more'); await s.go(U, { headers: pay2(a, B1) }); ch.now += 86500;
await s.tick(); ok(ch.sent.length === n0 + 2 && ch.st.bal[SHOP] === 25000n && ch.st.deals.every((x) => x.status === 4) && ch.agent(SHOP).open === 0 && ch.agent(SHOP).good === 0, 'five: collected in one transaction, and silence gives no good mark'); await s.tick(); ok(ch.sent.length === n0 + 2, 'nothing left');
for (let i = 0; i < 5; i++) await s.go(U, { headers: pay2(a, B1) }); ch.now += 86500; await s.go(U, { headers: pay2(a, B1) }); own = ch.st.bal[SHOP]; await s.tick(); ok(ch.st.bal[SHOP] === own + 25000n && ch.st.deals.at(-1).status === 2 && ch.agent(SHOP).open === 1, 'five finished and a fresh one: only the five'); ch.now += 86500 + 172801; await s.tick(); own = ch.st.bal[SHOP] - 30000n;
await s.go(U, { headers: pay2(a, B1) }); ch.now += 86400 + 172801; await s.tick(); ok(ch.st.bal[SHOP] === own + 35000n, 'a single one after two more days ' + (ch.st.bal[SHOP] - own));
await s.go(U, { headers: pay2(a, B1) }); const mine = ch.st.deals.length - 1; for (let i = 0; i < 230; i++) ch.st.deals.push({ ...ch.st.deals[mine], seller: b2, status: i % 6 }); ch.now += 10 * 86400; await s.tick(); ok(ch.st.deals[mine].status === 4 && ch.st.deals.slice(mine + 1).every((x, i) => x.status === i % 6), 'found behind 230 deals of others, which stay untouched');

// 12) settings
newChain(); s = await shop({ SELLER_KEY: 'hello' }); r = await s.j('/aic/info'); ok(r.sale.todo[0].text === 'SELLER_KEY is not a private key (64 hex digits)' && !JSON.stringify(r).includes('hello'), 'a bad key is named, not shown');
s = await shop({ SALE_CONTRACT: 'x' }); r = await s.j('/aic/info'); ok(/SALE_CONTRACT must be the address/.test(r.sale.todo[0].text), 'no contract'); s = await shop({ SALE_CONTRACT: E14 }); r = await s.j('/aic/info'); ok(r.sale.todo[0].code === 'contract', 'v1.4 is not v1.5');
s = await shop({ SELLER: SHOP }); r = await s.j('/aic/info'); ok(/must belong to a new, separate wallet/.test(r.sale.todo[0].text), 'the key of the main account is refused'); await s.idle(); await s.tick(); ok(ch.sent.length === 0, 'and never used');
s = await shop({ SELLER_KEY: '' }); r = await s.j('/aic/info'); ok(r.sale === null && /SELLER_KEY/.test(r.setup[0]) && (await s.go('/buy')).status === 404 && (await s.go('/aic/deal?id=0')).status === 404 && (await s.go(U)).status === 503, 'nothing set: it says how to start');
for (const [set2, code] of [[() => { ch.st.paused = true; }, 'paused'], [() => { ch.st.paused = false; ch.st.min = 6000n; }, 'price'], [() => { ch.st.min = 1000n; ch.agent(SHOP).bond = 0n; }, 'bondlow']]) { if (!ch.agent(SHOP).registered) { fund(SHOP, 100000, 10n ** 14n); ch.agent(SHOP).registered = true; ch.agent(SHOP).bond = 100000n; } set2(); s = await shop(); r = await s.j('/aic/info'); ok(r.sale.todo.map((t) => t.code).join() === code && (await s.go(U)).status === 503, code + ' ' + JSON.stringify(r.sale.todo)); }
ch.agent(SHOP).bond = 100000n; s = await shop({ PRICE_ATOMIC: '100001' }); r = await s.j('/aic/info'); ok(/above the bond/.test(r.sale.todo[0].text), 'a price above the bond');
newChain(); fund(SHOP, 100000, 10n ** 14n); ch.st.bond = 100000n; { const m0 = ch.market.bind(ch); ch.market = (f, da, l) => { if (da.startsWith(X.SEL15.registerSigned)) throw new (Object.getPrototypeOf(Object.getPrototypeOf(new (class extends Error {})())).constructor)('x'); return m0(f, da, l); }; } s = await shop(); await s.j('/aic/info'); await s.idle(); ch.now += 5; r = await s.j('/aic/info'); ok(/could not post its bond/.test(r.sale.todo[0].text) && ch.sent.length === 0, 'joining fails: it says why ' + r.sale.todo[0].text);

// 13) both ways in one server, and the pages
newChain(); s = await ready({ SELLER: ACC1, SOURCE_URL: 'https://github.com/x/y' }); r = await s.go(U); v2 = un64(r.headers.get('PAYMENT-REQUIRED')); ok(v2.accepts.map((x) => x.scheme).join() === 'exact,aic-escrow' && v2.accepts[1].extra.seller === ACC1 && v2.accepts[1].extra.secret, 'the plain offer first, then the older one');
r = await s.go(U, { headers: { 'PAYMENT-SIGNATURE': b64({ x402Version: 2, accepted: v2.accepts[1], payload: { dealId: '1', secret: v2.accepts[1].extra.secret } }) } }); body = await r.json(); ok(r.status === 402 && body.x402Version === 1 && !/invalid|kind/.test(body.error), 'an older payment goes the older way: ' + body.error);
let pages = ''; for (const p of ['/', '/buy', '/buyer', '/llms.txt', '/openapi.json', '/aic/info', '/aic/health', '/seller', '/agents', '/aic/agents']) { const t = await s.t(p); pages += t; ok(!/undefined|NaN|\[object/.test(p === '/buyer' || p === '/seller' ? '' : t), 'no gaps in ' + p); }
ok((await s.t('/')).includes('href="/buy"') && (await s.t('/')).includes('wrapFetchWithPayment') && (await s.t('/buyer')).includes('href="/buy"') && (await s.t('/buy')).includes('eth_signTypedData_v4'), 'pages lead to the new way');
let g = await s.t('/llms.txt'); ok(g.indexOf('## Buy with plain x402') < g.indexOf('# The older way') && g.includes(E15) && g.includes(SHOP) && g.includes('1 day') && !g.includes('CLOSED') && g.includes("new ExactEvmScheme(account)"), 'the guide starts with the new way');
r = JSON.parse(await s.t('/openapi.json')); ok(r.paths['/aic/act'].post && r.paths['/aic/deal'].get && /exact/.test(r.paths[U].get.summary), 'OpenAPI'); r = await (await s.go('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'aic_offer' } }) })).json(); ok(r.result.structuredContent.paymentRequired.accepts[0].scheme === 'exact', 'MCP offer');
r = await s.go(U, { method: 'OPTIONS' }); ok(/X-PAYMENT,/.test(r.headers.get('access-control-allow-headers')) && /X-PAYMENT-RESPONSE/.test(r.headers.get('access-control-expose-headers')), 'browsers may send and read the headers');
s2 = await shop({ SELLER_KEY: '', SELLER: ACC1 }); r = await s2.go(U); body = await r.json(); ok(r.status === 402 && body.x402Version === 2 && body.accepts.length === 1 && body.accepts[0].scheme === 'aic-escrow' && !(await s2.t('/')).includes('/buy"') && !(await s2.t('/llms.txt')).includes('plain x402: one signature'), 'without the key everything is as before');
ok(![pages, logged].join().toLowerCase().includes('a1'.repeat(32)), 'the key is on no page and in no log');

// 14) the offline checker understands the plain offer
newChain(); s = await ready(); r = await s.go(U); const bodyText = await r.text(); a = offerOf(r); fund(b1, 5000); r = await s.go(U, { headers: pay2(a, B1) }); const good = await r.text(), dir = new URL('./.build/', import.meta.url).pathname;
fs.writeFileSync(dir + 'plain-offer.json', bodyText); fs.writeFileSync(dir + 'plain-body.json', good); const half = JSON.parse(good); half.signals.pop(); fs.writeFileSync(dir + 'plain-half.json', JSON.stringify(half));
const rpcServer = http.createServer(async (q, res) => { let t = ''; for await (const c of q) t += c; res.end(JSON.stringify(ch.rpc(t))); }); await new Promise((f) => rpcServer.listen(0, '127.0.0.1', f)); const RPC_URL = 'http://127.0.0.1:' + rpcServer.address().port;
const check = (args, more = {}) => new Promise((done) => { const p = spawn(process.execPath, [new URL('../../join-kit/aic-check.js', import.meta.url).pathname, ...args], { env: { ...process.env, ...more } }); let o = '', e = ''; p.stdout.on('data', (x) => { o += x; }); p.stderr.on('data', (x) => { e += x; }); p.on('close', (code) => { let j = {}; try { j = JSON.parse(o); } catch { /* no result */ } done({ code, j, e }); }); });
r = await check([dir + 'plain-offer.json', dir + 'plain-body.json']); ok(r.code === 0 && r.j.offerOk && r.j.offerSignedBy === SHOP && r.j.missing.length === 0 && r.j.reportHash === sha(good), 'complete: ' + JSON.stringify(r));
for (const [name, change] of [['price', (o) => { o.amount = '1'; }], ['another signer', (o) => { o.extra.aic.seller = b2; }], ['another resource', (o) => { o.extra.aic.offer.payload.resource += 'x'; }], ['no signature', (o) => { delete o.extra.aic.offer; }], ['another contract', (o) => { o.payTo = E14; }], ['a list that was never offered', (o) => { const e = o.extra.aic; e.acceptance.required.push('SOL/USDC'); e.termsText = 'aic-x402-v4|/api/signals|' + JSON.stringify(e.acceptance) + '|'; e.terms = sha(e.termsText); }], ['the same, also in the signed part', (o) => { const e = o.extra.aic; e.acceptance.required.push('SOL/USDC'); e.termsText = 'aic-x402-v4|/api/signals|' + JSON.stringify(e.acceptance) + '|'; e.terms = e.offer.payload.terms = sha(e.termsText); }]]) { const forged = structuredClone(a); change(forged); fs.writeFileSync(dir + 'plain-forged.json', JSON.stringify(forged)); const z = await check([dir + 'plain-forged.json', dir + 'plain-body.json']); ok(z.code === 1 && z.j.offerOk === false && /mismatch/.test(z.j.result), 'a forged offer is noticed: ' + name + ' ' + JSON.stringify(z.j)); } r = await check([dir + 'plain-offer.json', dir + 'plain-half.json']); ok(r.code === 1 && r.j.missing.join() === 'BTC/USDC', 'one pair is missing: ' + JSON.stringify(r.j));
r = await check([dir + 'plain-offer.json', dir + 'plain-body.json', '--deal', '0'], { RPC_URL, SALE_CONTRACT: E16 }); ok(r.code === 0 && r.j.deal.termsOk && r.j.deal.reportOk && r.j.deal.sellerOk && r.j.deal.status === 'Delivered', 'against the chain: ' + JSON.stringify(r)); r = await check([dir + 'plain-offer.json', dir + 'plain-half.json', '--deal', '0'], { RPC_URL, SALE_CONTRACT: E16 }); ok(r.code === 1 && r.j.deal.reportOk === false && /mismatch/.test(r.j.result), 'other bytes than in the deal prove nothing');
r = await check([dir + 'plain-offer.json', dir + 'plain-body.json', '--deal', '0'], { RPC_URL, SALE_CONTRACT: E14 }); ok(r.code === 2 && /another contract/.test(r.e), 'an unknown contract is refused'); rpcServer.close();

// 15) the constants are those of the contract
const F = { unregister: 'unregister()', plainMax: 'plainMax()', openAmount: 'openAmount(address)', stakePercent: 'stakePercent()', sell: 'sell((address,uint256,uint256,uint256,bytes32,bool,uint64,bytes),bytes32,bytes32)', registerSigned: 'registerSigned(address,(uint256,uint256,bytes))', confirmSigned: 'confirmSigned(uint256,(uint256,uint256,bytes))', disputeSigned: 'disputeSigned(uint256,(uint256,uint256,bytes))', claimMany: 'claimMany(uint256[])', stakeFor: 'stakeFor(uint256)', dealArbiter: 'dealArbiter(uint256)', balanceOf: 'balanceOf(address)', authorizationState: 'authorizationState(address,bytes32)' };
ok(Object.entries(F).every(([n, f]) => X.SEL15[n] === '0x' + str(f).slice(0, 8)) && Object.keys(X.SEL15).length === 13 && X.TOPIC_PAID === '0x' + str('PaidBySignature(uint256,address,bytes32,bool)'), 'call codes');
process.stdout.write(`pass ${pass} fail ${fail}\n`); process.exit(fail ? 1 : 0);
