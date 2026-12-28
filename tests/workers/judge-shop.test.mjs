// Tests for complaints in the plain x402 shop (contract v1.6, and what is left on v1.5) in workers/judge: code only, no AI.
// The answers are made by the real shop code (workers/x402-kit) on a pretend chain, then changed in many ways.
// Run from the repo root:  node tests/workers/prepare.mjs && node tests/workers/judge-shop.test.mjs
import { createHash } from 'node:crypto';
import * as shop from './.build/x402.mjs';
import worker, { SALE, SEL } from './.build/judge.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const sha = (s) => '0x' + createHash('sha256').update(s).digest('hex');
const W = (x) => BigInt.asUintN(256, BigInt(x)).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
const strEnc = (s) => W(32) + W(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
const T0 = 1798000000, H0 = 73501416, tsOf = (b) => T0 - Math.round((H0 - b) * 2);
let NOW = T0; Date.now = () => NOW * 1000;
globalThis.setTimeout = ((orig) => (fn, ms, ...x) => orig(fn, ms > 5000 ? 200 : 0, ...x))(setTimeout);
const ethAt = (t) => 1575 * (1 + 0.01 * Math.sin(t / 20000)), btcAt = (t) => 71000 * (1 + 0.012 * Math.sin(t / 25000));
const Q = (x) => BigInt(Math.round(Math.sqrt(x) * 2 ** 60)) << 36n;
const E = '0xd0b53d9277642d899df5c87a3966a349a798f224', B = '0xfbb6eed8e7aa03b138556eedaf5d271a5e1e43ef', X = '0x70acdf2ad0bf2402c957154f944c19ef4e1cbae1';
const MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', WETH = '0x4200000000000000000000000000000000000006', CB = '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf';
const V14 = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', V16 = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U16 = 1600000;
const SHOP = '0x2c5d28c456270b33f28bfd33120014a501ddfe53', BUYER = '0x' + '77'.repeat(20), JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0', OWNER = '0xd9411652322375ddE69db8b5e38e62da1758f886';
const S = { archive: 'all', lie: null, deals: [], old: [], http: 0, ai: 0, tg: [], most: 0 };
function one(to, data, b, url) {
  const sel = data.slice(0, 10); to = to.toLowerCase();
  if (to === MC && sel === '0x0f28c97d') return W(tsOf(b));
  const t = tsOf(b), e = ethAt(t) * (S.lie && url.includes(S.lie) ? 1.01 : 1), c = btcAt(t), raw = { [E]: e / 1e12, [B]: 100 / c, [X]: e / c / 1e10 }[to];
  if (raw !== undefined) {
    if (sel === '0x3850c7bd') return W(Q(raw)) + W(0).repeat(6);
    if (sel === '0x0dfe1681') return A({ [E]: WETH, [B]: USDC, [X]: WETH }[to]);
    if (sel === '0xd21220a7') return A({ [E]: USDC, [B]: CB, [X]: CB }[to]);
    if (sel === '0x883bdbfd') { const k = Math.round(Math.log(raw) / Math.log(1.0001)); return W(64) + W(160) + W(2) + W(-5000000) + W(-5000000 + k * 1800) + W(2) + W(0) + W(0); }
  }
  if (to === V14 || to === V15 || to === V16) {
    const list = { [V16]: S.deals, [V15]: S.old }[to] || [];
    const v = { [SEL.VERSION]: strEnc('AICMarketV3-1.' + { [V16]: 6, [V15]: 5, [V14]: 4 }[to]), [SEL.dealsCount]: W(list.length), [SEL.owner]: A(OWNER), [SEL.arbiter]: A(JUDGE), [SEL.dealArbiter]: A(JUDGE), [SEL.bondAmount]: W(100000) }[sel];
    if (v) return v;
    if (sel === SEL.deals) { const d = list[Number(BigInt('0x' + data.slice(10)))]; if (!d) return null; return A(d.buyer) + A(d.seller || SHOP) + W(5000) + d.terms.slice(2) + d.report.slice(2) + W(d.at) + W(d.at + 86400) + W(d.at + 86400) + W(d.resolveBy) + W(86400) + W(604800) + W(d.status) + W(1); }
  }
  return null;
}
function multi(data, b, url) {
  const h = data.slice(10), w = (p) => h.slice(p * 2, p * 2 + 64), N = (x) => Number(BigInt('0x' + x)), n = N(w(32)), base = 64;
  let head = '', body = '', off = n * 32;
  for (let k = 0; k < n; k++) {
    const t = base + N(w(base + k * 32)), to = '0x' + w(t).slice(24), dp = t + N(w(t + 64)), len = N(w(dp)), r = one(to, '0x' + h.slice((dp + 32) * 2, (dp + 32 + len) * 2), b, url), o = r ?? '';
    const tup = W(r === null ? 0 : 1) + W(64) + W(o.length / 2) + o.padEnd(Math.ceil(o.length / 64) * 64, '0');
    head += W(off); body += tup; off += tup.length / 2;
  }
  return '0x' + W(32) + W(n) + head + body;
}
function call({ method, params }, url) {
  const b = (x) => (x === 'latest' ? H0 : Number(x));
  if (method === 'eth_getBlockByNumber') { const x = b(params[0]); return { number: '0x' + x.toString(16), timestamp: '0x' + tsOf(x).toString(16) }; }
  if (method === 'eth_call') {
    const x = b(params[1]);
    if (params[1] !== 'latest' && S.archive !== 'all' && !url.includes(S.archive)) throw new Error('missing trie node');
    return params[0].data.startsWith('0x82ad56cb') ? multi(params[0].data, x, url) : '0x' + one(params[0].to, params[0].data, x, url);
  }
  throw new Error('?' + method);
}
globalThis.fetch = async (url, o) => {
  if (String(url).includes('api.telegram.org')) { S.tg.push(JSON.parse(o.body).text); return new Response('{"ok":true}'); }
  S.http++;
  const j = JSON.parse(o.body), f = (q) => { try { return { jsonrpc: '2.0', id: q.id, result: call(q, String(url)) }; } catch (e) { return { jsonrpc: '2.0', id: q.id, error: { code: -32000, message: e.message } }; } };
  return new Response(JSON.stringify(Array.isArray(j) ? j.map(f) : f(j)));
};
const kvOf = () => { const m = new Map(); return { m, get: async (k, t) => { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { m.set(k, v); }, list: async ({ prefix, cursor, limit }) => { const all = [...m.keys()].filter((k) => k.startsWith(prefix)).sort(), at = Number(cursor || 0); return { keys: all.slice(at, at + limit).map((name) => ({ name })), list_complete: at + limit >= all.length, cursor: String(at + limit) }; } }; };

// ---------- the shop makes a real answer ----------
const cfg = shop.config({ SELLER_KEY: '0x' + '11'.repeat(32), DATA: kvOf() });
const good = await shop.marketBody(cfg, { 'X-AIC-Buyer': BUYER }, true), G = JSON.parse(good);
ok(G.hourly.length === 24 && Object.keys(G.changeFrom).length === 3 && G.markets.length === 2, 'the shop made a full answer');
ok(sha(SALE.TERMS) === sha('aic-x402-v4|/api/signals|' + JSON.stringify(cfg.acceptance) + '|'), 'the terms are those the shop signs');

const env = { TASKS: kvOf(), DATA: kvOf(), AI: { run: async () => { S.ai++; throw new Error('no AI here'); } }, TELEGRAM_TOKEN: '12345678:' + 'a'.repeat(35), TELEGRAM_CHAT_ID: '777' };
let nonce = 0; const store = env.DATA.m;
function sale(body, o = {}) {
  const list = o.old ? S.old : S.deals, id = (o.old ? 0 : U16) + list.length;
  if (body !== null) store.set('body:' + (o.old ? V15 : V16) + ':' + BUYER + ':0x' + W(++nonce), JSON.stringify({ body, type: 'application/json', at: 0 }));
  list.push({ buyer: BUYER, terms: sha(SALE.TERMS), report: sha(body ?? 'lost'), at: T0, resolveBy: NOW + 604800, status: 3, ...o });
  return id;
}
const ask = async (path, init) => { const r = await worker.fetch(new Request('https://j.example' + path, { redirect: 'manual', ...init }), env, { waitUntil() {} }); return { status: r.status, text: await r.text(), loc: r.headers.get('location') }; };
const press = (id) => { const f = new FormData(); f.set('id', String(id)); return ask('/shop', { method: 'POST', body: f }); };
const verdict = async (body, o) => { const id = sale(body, o); S.http = 0; const r = await press(id); S.most = Math.max(S.most, S.http); ok(r.status === 303 && r.loc.endsWith('/shop?id=' + id), 'button of deal ' + id + ': ' + r.status + ' ' + r.text.slice(0, 200)); return JSON.parse((await ask('/api/shop?id=' + id)).text); };
const change = (f) => { const o = JSON.parse(good); f(o); return JSON.stringify(o, null, 2) + '\n'; };
const state = (r, k) => (r.items.find((x) => x.key === k) || {}).state;

// ---------- 1) a right answer ----------
let r = await verdict(good);
ok(r.opinion === 'seller' && r.items.length === 7 && r.items.every((x) => x.state === true), 'a right answer: the seller is right ' + JSON.stringify(r.items));
let p = await ask('/shop?id=' + U16);
ok(p.text.includes('बेचने वाला (AIC Shop) सही') && p.text.includes('resolve(0, true)') && p.text.includes('0xFc00Fdb8D2fA5632A7c1aDbb341ec5EE8EcC2918#writeContract'), 'page names the call on the new contract');
ok(S.tg.length === 1 && S.tg[0].includes('सौदा #0') && S.tg[0].includes('सलाह'), 'one Telegram message');
S.http = 0; await press(U16); ok(S.tg.length === 1 && S.http <= 3, 'the first opinion stays, nothing is read again');

// ---------- 2) wrong answers ----------
for (const [name, f, key] of [
  ['one pair missing', (o) => { o.markets.pop(); }, 'list'],
  ['ETH price 1% off', (o) => { o.markets[0].price = Number((o.markets[0].price * 1.01).toFixed(2)); }, 'price'],
  ['BTC price as text', (o) => { o.markets[1].price = String(o.markets[1].price); }, 'price'],
  ['price of another pool', (o) => { o.markets[0].pool = X; }, 'price'],
  ['wrong time', (o) => { o.time = new Date((T0 - 5000) * 1000).toISOString(); }, 'time'],
  ['trend turned round', (o) => { o.markets[0].trend = o.markets[0].trend === 'up' ? 'down' : 'up'; }, 'rest'],
  ['24 hour change invented', (o) => { o.markets[1].changePct.h24 += 3; }, 'rest'],
  ['30 minute average invented', (o) => { o.markets[0].average30m += 5; }, 'rest'],
  ['high invented', (o) => { o.markets[0].range24h.high += 9; }, 'rest'],
  ['volatility invented', (o) => { o.markets[0].hourlyVolatilityPct *= 2; }, 'rest'],
  ['one hour invented', (o) => { o.hourly[7]['ETH/USDC'] += 4; }, 'rest'],
  ['one hour twice', (o) => { o.hourly[7] = { ...o.hourly[6] }; }, 'rest'],
  ['no block numbers', (o) => { delete o.block; }, 'shape'],
  ['change from a wrong block', (o) => { o.changeFrom.h4 = { ...o.changeFrom.h1 }; }, 'rest'],
]) {
  r = await verdict(change(f));
  ok(r.opinion === 'buyer' && state(r, key) === false, name + ': the buyer is right ' + JSON.stringify(r.items.filter((x) => x.state !== true)));
}
p = await ask('/shop?id=' + (U16 + 2)); ok(p.text.includes('resolve(2, false)') && p.text.includes('खरीदार (0x7777…7777) सही'), 'page for the buyer');
r = await verdict(good, { at: T0 + 3600 }); ok(r.opinion === 'buyer' && state(r, 'time') === false, 'an hour old answer is not live');
r = await verdict('not json'); ok(r.opinion === 'buyer' && state(r, 'list') === false, 'not JSON');
r = await verdict(change((o) => { o.markets[0].price = '<script>alert(1)</script>'; })); p = await ask('/shop?id=' + r.id); ok(r.opinion === 'buyer' && !p.text.includes('<script>alert'), 'text of the seller is escaped');
r = await verdict('null'); ok(r.opinion === 'buyer', 'null'); r = await verdict('{"markets":[null,7]}'); ok(r.opinion === 'buyer', 'odd lists');

// ---------- 3) what cannot be checked gets no opinion ----------
r = await verdict(null); ok(r.opinion === null && /नहीं मिला/.test(r.why), 'the answer is gone'); p = await ask('/shop?id=' + r.id); ok(p.text.includes('आप ख़ुद देखें') && !p.text.includes('resolve('), 'no call is suggested');
r = await verdict(good, { terms: '0x' + '12'.repeat(32) }); ok(r.opinion === null, 'unknown terms');
S.archive = 'none'; r = await verdict(good); ok(r.opinion === null && state(r, 'price') === null, 'no RPC has old blocks'); const again = r.id;
S.archive = 'all'; NOW += 700; await press(again); r = JSON.parse((await ask('/api/shop?id=' + again)).text); ok(r.opinion === 'seller', 'a later try gives the opinion'); 
S.archive = 'drpc'; r = await verdict(good); ok(r.opinion === 'seller', 'one RPC with old blocks is enough for "right"');
r = await verdict(change((o) => { o.markets[0].price += 50; })); ok(r.opinion === null && state(r, 'price') === null, 'an error seen by one RPC only is no proof');
S.archive = 'all'; S.lie = 'publicnode'; r = await verdict(good); ok(r.opinion === null, 'a lying RPC never makes the seller lose: ' + r.opinion); S.lie = null;
{ const d = env.DATA; delete env.DATA; r = await verdict(good); ok(r.opinion === null && /KV/.test(r.why), 'binding missing'); p = await ask('/'); ok(p.text.includes('aic-shop-kv') && p.text.includes('Add binding'), 'home page says what to add'); env.DATA = d; }

// ---------- 4) timer, trial, home page ----------
S.deals.forEach((d) => { d.status = 5; }); S.tg = [];
const id = sale(good); let job; const cron = async () => { await worker.scheduled({}, env, { waitUntil(x) { job = x; } }); await job; };
const log = console.log; console.log = () => {}; await cron(); await cron(); console.log = log;
r = JSON.parse((await ask('/api/shop?id=' + id)).text); ok(r.opinion === 'seller' && r.kind === 'dispute' && S.tg.length === 1, 'the timer finds it, and tells once');
const t = sale(good, { status: 4 }); await press(t); r = JSON.parse((await ask('/api/shop?id=' + t)).text); ok(r.kind === 'trial' && S.tg.length === 1 && (await ask('/shop?id=' + t)).text.includes('यह परख है'), 'a finished deal can be tried, without a message');
const f = sale(good, { status: 2 }); ok((await press(f)).status === 503, 'no opinion while nobody has complained');
p = await ask('/'); ok(p.status === 200 && p.text.includes('AIC Shop की शिकायतें') && p.text.includes('सौदा #' + (id - U16) + '<'), 'home page');
// v0.3: a complaint in a job of the manager, on the same contract, is for the jury and never for the code
{ const n = S.tg.length, x = sale(good, { status: 3, seller: '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f' }); S.deals[x - U16].resolveBy = S.deals[id - U16].resolveBy + 1; const q = await press(x); p = await ask('/'); const cut = p.text.indexOf('AIC Shop की शिकायतें'); ok(q.status !== 303 || !kv.has('judge15:shop:case:' + x), 'the code gives no opinion on it'); ok(p.text.slice(0, cut).includes('#' + (x - U16)) !== p.text.slice(cut).includes('सौदा #' + (x - U16)) , 'it is listed on one side only'); S.deals[x - U16].status = 4; ok(S.tg.length === n, 'no message'); }
// what is still open on v1.5: the same check, with the number and the link of that contract
{ S.tg = []; const x = sale(good, { old: true }); await press(x); r = JSON.parse((await ask('/api/shop?id=' + x)).text); p = await ask('/shop?id=' + x);
  ok(x === 0 && r.opinion === 'seller' && r.contract.toLowerCase() === V15 && r.dealId === 0, 'an old sale is checked too, its answer is found under the old contract');
  ok(p.text.includes('सौदा #0 (पुराना v1.5)') && p.text.includes('resolve(0, true)') && p.text.includes('0x6611f74ccc619555C7E5F1249919d30B3D3889db#writeContract') && S.tg[0].includes('(पुराना v1.5)'), 'and the page says which contract');
  ok(JSON.parse((await ask('/api/shop?id=' + U16)).text).contract.toLowerCase() === V16, 'number 0 of v1.6 keeps its own record'); }
ok((await ask('/shop?id=999')).status === 404 && (await ask('/api/shop?id=x')).status === 404, 'unknown deals');
ok(S.ai === 0, 'no AI was asked');
ok(S.most <= 45, 'at most 45 requests in one check: ' + S.most);
console.log('most requests in one check', S.most);
console.log('judge-shop: ' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
