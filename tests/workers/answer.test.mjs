// Tests for POST /aic/answer in workers/x402-kit v1.8.2: a buyer that lost the answer gets the same bytes again, with a signature of its own wallet and without a payment.
//   node tests/workers/prepare.mjs && node tests/workers/answer.test.mjs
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
  const m = await import('./.build/x402.mjs?answer=' + ++seq), e = { SELLER_KEY: KEY, SALE_CONTRACT: E16, OLD_SALE_CONTRACT: E15, ...env }, jobs = [];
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
// ---- the answer once more, for the buyer alone (v1.8.2) ----
const kv = new Map(), puts = []; const DATA = { get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v, o) => { puts.push([k, o]); kv.set(k, v); } };
const U = '/api/goods', GOODS = 'goods of today, line 1\nहिंदी पंक्ति\n', ENV = { DATA_MODE: 'static', DATA_TEXT: GOODS, DATA_TYPE: 'text/plain; charset=utf-8', RESOURCE_PATH: U, DATA, MARKETPLACE: 'off' };
const psign = (k, text, v0) => { const t = Buffer.from(text), g = X.signHash(X.keccak256(new Uint8Array([...Buffer.from('\x19Ethereum Signed Message:\n' + t.length), ...t])), k); return '0x' + W(g.r) + W(g.s) + ((v0 ? 0 : 27) + g.recovery).toString(16).padStart(2, '0'); };
const post = (s, o) => s.go('/aic/answer', { method: 'POST', body: JSON.stringify(o) });
newChain(); let s = await ready(ENV); const B1 = key(1), B2 = key(2), b1 = X.addressOf(B1); fund(b1, 50000); fund(X.addressOf(B2), 50000);
let r = await s.go(U); ok(r.status === 402, 'offer ' + r.status); const acc = offerOf(r), h = pay2(acc, B1);
r = await s.go(U, { headers: h }); const bytes = await r.text(), set = un64(r.headers.get('PAYMENT-RESPONSE')), id = set.extensions.aic.dealId;
ok(r.status === 200 && bytes === GOODS && /aic\/answer/.test(set.extensions.aic.lost), 'a sale, and the receipt names the way back'); await s.idle();
const K = 'answer:' + E16 + ':' + sha(GOODS); ok(kv.has(K) && puts.filter((p) => p[0] === K).length === 1 && puts.find((p) => p[0] === K)[1].expirationTtl === 45 * 86400, 'the bytes are kept under their hash, for 45 days');
const sent0 = ch.sent.length, deals0 = ch.st.deals.length, bal0 = ch.st.bal[b1];
// within 15 minutes the same payment still works
ch.now += 600; r = await s.go(U, { headers: h }); ok(r.status === 200 && (await r.text()) === GOODS, 'the same payment within 15 minutes');
// two hours later it does not, and the answer says where to go
ch.now += 7200; s = await ready(ENV); r = await s.go(U, { headers: h }); let t = await r.text(); ok(r.status === 402 && /already used|expired/.test(t), 'two hours later the same payment gets nothing: ' + r.status);
// the deal says what to sign
let d = await s.j('/aic/deal?id=' + id); ok(d.answer && d.answer.sign === 'AIC answer\nDeal: ' + id + '\nContract: ' + E16 + '\nTime: ' + ch.now && d.answer.send.dealId === id && d.answer.send.at === ch.now && /personal_sign/.test(d.answer.how), 'the deal gives the text to sign ' + JSON.stringify(d.answer));
r = await post(s, { ...d.answer.send, signature: psign(B1, d.answer.sign) }); t = await r.text();
ok(r.status === 200 && t === GOODS && r.headers.get('AIC-Report') === sha(GOODS) && r.headers.get('AIC-Deal') === id && r.headers.get('Content-Type') === 'text/plain; charset=utf-8' && sha(t) === d.report, 'the buyer gets the same bytes again: ' + r.status + ' ' + t.slice(0, 80));
ok(ch.sent.length === sent0 && ch.st.deals.length === deals0 && ch.st.bal[b1] === bal0, 'no transaction, no new deal, no money moved');
r = await post(s, { ...d.answer.send, signature: psign(B1, d.answer.sign, true) }); ok(r.status === 200 && (await r.text()) === GOODS, 'a signature that ends in 00 or 01 works too');
r = await post(s, { dealId: id, at: ch.now, signature: psign(B1, d.answer.sign) }); ok(r.status === 200, 'without "contract" it is the newest one');
// nobody else
r = await post(s, { ...d.answer.send, signature: psign(B2, d.answer.sign) }); let j = await r.json(); ok(r.status === 401 && j.code === 'signature', 'another wallet gets nothing: ' + r.status);
r = await post(s, { ...d.answer.send, signature: psign(KEY_ID(), d.answer.sign) }); ok(r.status === 401, 'nor the seller');
r = await post(s, { ...d.answer.send, dealId: String(Number(id) + 50), signature: psign(B1, d.answer.sign) }); ok(r.status === 404 && (await r.json()).code === 'deal', 'no such deal');
// a text for another deal, another contract or another time does not fit
r = await post(s, { ...d.answer.send, at: ch.now - 1, signature: psign(B1, d.answer.sign) }); ok(r.status === 401, 'the time is part of what is signed');
const oldAt = ch.now - 700, oldText = 'AIC answer\nDeal: ' + id + '\nContract: ' + E16 + '\nTime: ' + oldAt;
r = await post(s, { dealId: id, contract: E16, at: oldAt, signature: psign(B1, oldText) }); j = await r.json(); ok(r.status === 400 && j.code === 'time', 'a signature older than 10 minutes is not taken');
r = await post(s, { dealId: id, contract: '0x' + '77'.repeat(20), at: ch.now, signature: psign(B1, d.answer.sign) }); ok(r.status === 400 && (await r.json()).code === 'contract', 'an unknown contract');
for (const bad of ['x', '{}', JSON.stringify({ dealId: id, at: String(ch.now), signature: psign(B1, d.answer.sign) }), JSON.stringify({ dealId: id, at: ch.now, signature: '0x12' }), JSON.stringify({ dealId: '-1', at: ch.now, signature: psign(B1, d.answer.sign) })]) { r = await s.go('/aic/answer', { method: 'POST', body: bad }); ok(r.status === 400 && (await r.json()).code === 'format', 'bad input: ' + bad.slice(0, 30)); }
r = await s.go('/aic/answer'); ok(r.status === 405, 'GET is not the way');
// the goods change: the buyer still gets what it bought
let s2 = await ready({ ...ENV, DATA_TEXT: 'goods of tomorrow\n' }); d = await s2.j('/aic/deal?id=' + id);
r = await post(s2, { ...d.answer.send, signature: psign(B1, d.answer.sign) }); ok(r.status === 200 && (await r.text()) === GOODS, 'after the goods changed: the bytes that were bought');
// a broken copy is never handed out
const good = kv.get(K); kv.set(K, JSON.stringify({ body: GOODS + 'x', type: 'text/plain' }));
r = await post(s2, { ...d.answer.send, signature: psign(B1, d.answer.sign) }); j = await r.json(); ok(r.status === 404 && j.code === 'gone', 'a copy with another hash is not handed out');
r = await post(s, { ...d.answer.send, signature: psign(B1, d.answer.sign) }); ok(r.status === 200 && (await r.text()) === GOODS, 'but a shop that still sells the same goods gives them');
kv.delete(K); r = await post(s2, { ...d.answer.send, signature: psign(B1, d.answer.sign) }); ok(r.status === 404 && (await r.json()).code === 'gone', 'no copy and other goods: it says so');
kv.set(K, good);
// a deal of another seller with the same goods opens nothing here
const KEY2 = '0x' + 'b2'.repeat(32), SHOP2 = X.addressOf(X.parseKey(KEY2)); fund(SHOP2, 100000, 10n ** 14n);
const o = await shop({ ...ENV, SELLER_KEY: KEY2, DATA: undefined }); await o.go('/aic/health'); await o.idle(); r = await o.go(U); const acc2 = offerOf(r);
r = await o.go(U, { headers: pay2(acc2, B2) }); const id2 = un64(r.headers.get('PAYMENT-RESPONSE')).extensions.aic.dealId; ok(r.status === 200 && ch.st.deals[Number(id2)].seller === SHOP2 && ch.st.deals[Number(id2)].report === sha(GOODS).slice(2), 'another shop sold the same goods ' + JSON.stringify(ch.st.deals[Number(id2)], (k, v) => (typeof v === 'bigint' ? String(v) : v)));
d = await s.j('/aic/deal?id=' + id2); r = await post(s, { ...d.answer.send, signature: psign(B2, d.answer.sign) }); j = await r.json(); ok(r.status === 404 && j.code === 'seller', 'a deal of another seller: ' + r.status + ' ' + j.code);
// without KV that other shop can still give its own goods, as long as they are the same
d = await o.j('/aic/deal?id=' + id2); r = await post(o, { ...d.answer.send, signature: psign(B2, d.answer.sign) }); ok(r.status === 200 && (await r.text()) === GOODS, 'a shop without storage: the goods of today, when the hash fits');
// money went back: nothing
ch.st.deals[Number(id)].status = 5; d = await s.j('/aic/deal?id=' + id); ok(!d.answer, 'a refunded deal shows no way');
r = await post(s, { dealId: id, contract: E16, at: ch.now, signature: psign(B1, 'AIC answer\nDeal: ' + id + '\nContract: ' + E16 + '\nTime: ' + ch.now) }); ok(r.status === 410 && (await r.json()).code === 'refunded', 'a refunded deal gets nothing');
ch.st.deals[Number(id)].status = 4; r = await post(s, { dealId: id, contract: E16, at: ch.now, signature: psign(B1, 'AIC answer\nDeal: ' + id + '\nContract: ' + E16 + '\nTime: ' + ch.now) }); ok(r.status === 200, 'a finished deal still does');
// the guide and the list of endpoints
t = await s.t('/llms.txt'); ok(/POST "answer\.send"/.test(t) && /PaidBySignature/.test(t), 'the guide explains it'); r = await s.j('/openapi.json'); ok(r.paths['/aic/answer'] && r.paths['/aic/answer'].post.operationId === 'getAnswerAgain' && r.info.version === 'aic-x402-kit-1.8.2', 'OpenAPI');
// Harawal AI, the product of the live shop: bought, lost, and fetched again hours later
{ newChain(); kv.clear(); const CODE = '// Harawal AI test copy\nexport default {};\n// ==== HARAWAL AI : end ====\n'; kv.set('product:harawal-ai', CODE);
  const hs = await ready({ DATA }), hb = X.addressOf(B1); fund(hb, 50000); let q = await hs.go('/api/harawal-ai'); ok(q.status === 402, 'Harawal AI is offered: ' + q.status); const ha = offerOf(q);
  q = await hs.go('/api/harawal-ai', { headers: pay2(ha, B1) }); const got = await q.text(), hid = q.status === 200 ? un64(q.headers.get('PAYMENT-RESPONSE')).extensions.aic.dealId : ''; ok(q.status === 200 && got === CODE, 'Harawal AI is sold: ' + q.status + ' ' + got.slice(0, 120)); await hs.idle();
  ch.now += 5 * 3600; kv.set('product:harawal-ai', CODE.replace('test copy', 'newer copy')); const hs2 = await ready({ DATA }), hd = await hs2.j('/aic/deal?id=' + hid);
  q = await post(hs2, { ...hd.answer.send, signature: psign(B1, hd.answer.sign) }); ok(q.status === 200 && (await q.text()) === CODE && q.headers.get('Content-Type') === 'text/plain; charset=utf-8', 'five hours later, after a new version came: the copy that was bought, ' + q.status);
  q = await post(hs2, { ...hd.answer.send, signature: psign(B2, hd.answer.sign) }); ok(q.status === 401, 'and nobody else gets the code'); }
function KEY_ID() { return X.parseKey(KEY); }
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
