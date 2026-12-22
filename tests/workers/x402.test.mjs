// Tests for workers/x402-kit v0.9: a purchase from start to end, AI Credit under attack, and the acceptance list. A fake chain, no network.
//   node tests/workers/prepare.mjs && node tests/workers/x402.test.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
let SEL, CREDIT_SEL, BOOK_KEY, pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const SHOP = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48', A = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', B = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f', M = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153';
const BUYER = '0x' + 'be'.repeat(20), BOSS = '0x' + 'cc'.repeat(20), fake = (i) => '0x' + (0xfa000 + i).toString(16).padStart(40, '0');
const ESC = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), ad = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => '0x' + W(32) + W(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
let NOW = 1797900000, deals = [], down = '', calls = 0, quiet = new Set(); const realNow = Date.now; Date.now = () => NOW * 1000;
globalThis.setTimeout = ((orig) => (fn) => orig(fn, 0))(setTimeout);
const mk = (seller, buyer, amount = 5000, status = 4, o = {}) => { deals.push({ buyer, seller, amount, status, resolveBy: 0, terms: '11'.repeat(32), ...o }); return deals.length - 1; };
// the contract's own (old) credit, so the page can show both
function contract(a) { let c = {}, pair = {}, good = 0, bad = 0; deals.forEach((d, i) => { if (d.seller === a && d.status === 5 && d.resolveBy) bad++; if (d.status !== 4 || d.resolveBy || quiet.has(i)) return; const k = d.buyer + d.seller; pair[k] = (pair[k] || 0) + 1; const cb = c[d.buyer] || 0; c[d.seller] = (c[d.seller] || 0) + Math.floor(Math.floor(d.amount * (10 + Math.floor((90 * cb) / (cb + 1e7))) / 100) / pair[k]); if (d.seller === a) good++; }); return { credit: c[a] || 0, good, bad }; }
function ethCall(to, data) {
  const sel = data.slice(0, 10), arg = data.slice(10), a = '0x' + arg.slice(24, 64), b = '0x' + arg.slice(88, 128);
  if (to.toLowerCase() === MC) {
    const w = (p) => BigInt('0x' + arg.slice(p * 2, p * 2 + 64)), arr = Number(w(0)), n = Number(w(arr)), base = arr + 32, outs = [];
    for (let i = 0; i < n; i++) { const t = base + Number(w(base + i * 32)), tgt = '0x' + arg.slice(t * 2 + 24, t * 2 + 64), off = t + Number(w(t + 64)), len = Number(w(off)); outs.push(ethCall(tgt, '0x' + arg.slice((off + 32) * 2, (off + 32 + len) * 2)).slice(2)); }
    let head = '', body = '', off = n * 32; for (const o of outs) { const L = o.length / 2, t = W(1) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); head += W(off); body += t; off += t.length / 2; }
    return '0x' + W(32) + W(n) + head + body;
  }
  if (down && sel === down) throw new Error('down');
  switch (sel) {
    case SEL.VERSION: return strEnc('AICMarketV3-1.4'); case SEL.usdc: return '0x' + ad(USDC); case SEL.dealsCount: return '0x' + W(deals.length);
    case SEL.deals: { const d = deals[Number(BigInt('0x' + arg))]; if (!d) throw new Error('execution reverted'); return '0x' + ad(d.buyer) + ad(d.seller) + W(d.amount) + d.terms + (d.report || '22'.repeat(32)) + W(NOW - 100) + W(NOW + 86400) + W(NOW + 86400) + W(d.resolveBy) + W(86400) + W(604800) + W(d.status); }
    case SEL.reputation: { const c = contract(a); return '0x' + W(c.credit) + W(0) + W(c.good) + W(c.bad) + W(1) + W(0) + W(1); }
    case SEL.agents: { const c = contract(a); return '0x' + W(a === BUYER ? 0 : 1) + W(100000) + W(c.credit) + W(0) + W(c.good) + W(c.bad) + W(0) + W(0) + W(1); }
    case SEL.agentExtra: return '0x' + W(0) + W(0) + W(0);
    case CREDIT_SEL.pairDeals: return '0x' + W(deals.filter((d, i) => d.buyer === a && d.seller === b && d.status === 4 && !d.resolveBy && !quiet.has(i)).length);
    case SEL.paused: return '0x' + W(0); case SEL.bondAmount: return '0x' + W(100000); case SEL.minDealAmount: return '0x' + W(1000); case SEL.maxDealAmount: return '0x' + W(1000000);
    case SEL.deliverWindow: case SEL.reviewWindow: return '0x' + W(86400);
    default: throw new Error('unknown call ' + sel);
  }
}
const realFetch = globalThis.fetch; let upstream = null, upstreamCalls = 0;
globalThis.fetch = async (url, opt) => {
  if (String(url).startsWith('https://seller.example/')) { upstreamCalls++; return new Response(upstream, { headers: { 'content-type': 'application/json' } }); }
  const b = JSON.parse(opt.body); calls++;
  const res = (result) => new Response(JSON.stringify({ jsonrpc: '2.0', id: b.id, result }));
  if (b.method === 'eth_chainId') return res('0x2105');
  if (b.method === 'eth_getTransactionReceipt') return res({ status: '0x1', logs: [{ address: ESC, topics: ['0x976d89051a12210eb6d076155366c3b7e0f0f1ef6c2c269559482cf0f275a5db', '0x' + W(deals.length - 1)] }] });
  try { return res(ethCall(b.params[0].to, b.params[0].data)); } catch (e) { return new Response(JSON.stringify({ jsonrpc: '2.0', id: b.id, error: { code: 3, message: e.message } })); }
};
let seq = 0;
async function fresh(env = {}) { // a new isolate: empty caches
  const mod = await import('./.build/x402.mjs?n=' + ++seq); ({ SEL, CREDIT_SEL, BOOK_KEY } = mod);
  const e = { SELLER: SHOP, ...env };
  const go = async (path, init) => mod.default.fetch(new Request('https://x.example' + path, init), e, {});
  return { go, j: async (path) => (await go(path)).json(), t: async (path) => (await go(path)).text(), mcp: async (name, args = {}) => (await (await go('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json()).result };
}
const find = (d, a) => d.agents.find((x) => x.address === a);

// 1) the 26 real deals of 20 and 21 December
for (let i = 0; i < 26; i++) mk([0, 3, 24].includes(i) ? A : B, [1, 23].includes(i) ? A : M, [1, 23].includes(i) ? 1000 : 5000, i === 3 ? 5 : 4, i === 3 || i === 22 ? { resolveBy: 9 } : {});
let w = await fresh(); calls = 0; let d = await w.j('/aic/agents');
ok(find(d, B).credit === '18983' && find(d, B).creditDisplay === '0.018983' && find(d, B).contractCredit === '1942' && find(d, A).credit === '5000' && find(d, A).contractCredit === '750', 'real deals: new and old number ' + JSON.stringify([find(d, B), find(d, A)]));
ok(d.agents[0].address === B && find(d, M).isTrustRoot && find(d, B).trustedBuyers === 2 && d.creditComplete === true && d.trustRoots[0] === M && calls <= 5, 'order, root, buyers, requests ' + calls);

// 2) the attack: ten fake buyers of 1 USDC each, then thirty accounts trading with each other
for (let i = 0; i < 10; i++) mk(BOSS, fake(i), 1000000);
w = await fresh(); d = await w.j('/aic/agents');
ok(find(d, BOSS).contractCredit === '1000000' && find(d, BOSS).credit === '0' && find(d, BOSS).unverifiedDeals === 10 && find(d, BOSS).good === 10 && d.agents[0].address === B, 'ten fake buyers: the contract says 1, the server says 0, and Agent B stays first');
for (let s = 0; s < 14; s++) for (let b = 0; b < 14; b++) if (s !== b) mk(fake(100 + s), fake(100 + b), 1000000);
w = await fresh(); d = await w.j('/aic/agents'); ok(d.agents.filter((a) => a.address.startsWith('0x000')).every((a) => a.credit === '0') && d.agents[0].address === B && d.agents[1].address === A, 'a ring of fakes: all zero');
ok(d.dealsCount === 218 && d.creditComplete, 'all deals were counted');

// 3) one agent, the own point of view, bad input
let r = await w.j('/aic/agents/' + B); ok(r.credit === '18983' && r.contractCredit === '1942' && /trusted buyers/.test(r.rule) && r.trustRoots[0] === M && r.recentDeals.asSeller === 23, 'one agent: ' + JSON.stringify(r));
r = await w.j('/aic/agents/' + BOSS + '?root=' + fake(3)); ok(r.credit === '1000000' && r.trustRoots[0] === fake(3), 'own root: a deal I confirmed myself counts for me');
r = await w.j('/aic/agents/' + B + '?root=' + fake(3)); ok(r.credit === '0', 'own root: nothing from people I do not know');
d = await w.j('/aic/agents?root=' + A); ok(find(d, B).credit === '1500' && d.trustRoots[0] === A && d.agents[0].address === B, 'directory from the view of Agent A');
ok((await w.go('/aic/agents?root=0x12')).status === 400 && (await w.go('/agents?root=zz')).status === 400, 'a bad root is refused');
r = await w.j('/aic/agents/' + '0x' + '55'.repeat(20)); ok(r.credit === '0' && r.trustedBuyers === 0, 'an unknown address has zero');

// 4) MCP, pages, guide, OpenAPI
r = await w.mcp('aic_agents', { limit: 2 }); ok(r.structuredContent.agents.length === 2 && r.structuredContent.agents[0].address === B, 'MCP directory');
r = await w.mcp('aic_agent', { address: BOSS, root: fake(3) }); ok(r.structuredContent.credit === '1000000', 'MCP with own root'); r = await w.mcp('aic_agent', { address: BOSS, root: 'x' }); ok(r.isError, 'MCP refuses a bad root');
r = await w.mcp('aic_offer'); ok(r.structuredContent.sellerReputation.credit === '0' && r.structuredContent.sellerReputation.registered === true, 'MCP offer');
let h = await w.t('/agents'); ok(h.includes('0.018983') && h.includes('trust root') && h.includes('?root=your address') && !h.includes('inflated'), 'directory page'); ok(h.indexOf(B) < h.indexOf(BOSS), 'fakes below');
h = await w.t('/agents?root=' + A); ok(h.includes('0.0015'), 'directory page with own root');
h = await w.t('/'); ok(h.includes('fakes cannot raise') && h.includes('Seller AI Credit: <b>0</b>'), 'start page');
h = await w.t('/llms.txt'); ok(h.includes('?root=') && h.includes('trust root') && h.includes('- Seller AI Credit: 0 (good 0') && !/undefined|null|NaN/.test(h), 'guide');
h = await w.t('/seller'); ok(h.includes("fetch('/aic/agents/'") && h.includes('New accounts cannot raise it'), 'seller page asks this server for the score'); h = await w.t('/buyer'); ok(h.includes('New accounts cannot raise it') && !h.includes('It can be inflated'), 'buyer page warning');
r = await w.j('/openapi.json'); ok(r.paths['/aic/agents'].get.parameters[0].name === 'root' && r.info.version === 'aic-x402-kit-1.2.0', 'OpenAPI'); r = await w.j('/aic/info'); ok(r.aiCredit.trustRoots[0] === M && r.warnings.length === 0, 'info ' + JSON.stringify(r.warnings));

// every link in the menus of the pages opens the page it names
for (const p of ['/buyer', '/seller']) { h = await w.t(p); const nav = h.slice(h.indexOf('<nav>'), h.indexOf('</nav>')); for (const [, href, name] of nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)) { const t2 = await w.t(href); ok(t2.includes('<title>AIC x402 — ' + name + '</title>'), 'menu link ' + name + ' on ' + p + ' leads to ' + href); } ok((nav.match(/<a /g) || []).length === 2, 'menu of ' + p); }

// 5) a purchase from start to end still works
let q = await w.go('/api/signals'), pr = await q.json(); const acc = pr.accepts[0];
ok(q.status === 402 && acc.scheme === 'aic-escrow' && acc.extra.sellerReputation.credit === '0' && !('contractCredit' in acc.extra.sellerReputation) && acc.extra.seller === SHOP, 'offer: ' + JSON.stringify(acc.extra.sellerReputation));
const id = mk(SHOP, BUYER, 5000, 1, { terms: acc.extra.terms.slice(2) });
const pay = Buffer.from(JSON.stringify({ x402Version: 2, accepted: acc, payload: { dealId: String(id), transaction: '0x' + '9'.repeat(64), secret: acc.extra.secret } })).toString('base64');
q = await w.go('/api/signals', { headers: { 'PAYMENT-SIGNATURE': pay } }); const body = await q.text(), settle = JSON.parse(Buffer.from(q.headers.get('PAYMENT-RESPONSE'), 'base64').toString());
ok(q.status === 200 && settle.success && settle.extensions['aic-escrow'].reportHash === '0x' + crypto.createHash('sha256').update(body).digest('hex') && settle.transaction, 'paid: the data and its hash');
ok((await w.j('/aic/report?id=' + id)).reportHash === settle.extensions['aic-escrow'].reportHash, 'seller page gets the same hash');
const wrong = Buffer.from(JSON.stringify({ x402Version: 2, accepted: acc, payload: { dealId: String(id), secret: '0x' + '0'.repeat(64) } })).toString('base64'); ok((await w.go('/api/signals', { headers: { 'PAYMENT-SIGNATURE': wrong } })).status === 402, 'a wrong secret does not get the data');

// 6) settings: other roots, bad roots; the judge's book in KV is read and never written
w = await fresh({ TRUST_ROOTS: A + ', nonsense' }); d = await w.j('/aic/agents'); ok(d.trustRoots.join() === A && find(d, B).credit === '1500', 'TRUST_ROOTS');
w = await fresh({ TRUST_ROOTS: 'nonsense' }); ok((await w.j('/aic/agents')).trustRoots.join() === M, 'bad TRUST_ROOTS: the default');
let kvReads = 0, kvPuts = 0; const TASKS = { get: async (k) => { if (k === BOOK_KEY) kvReads++; return null; }, put: async () => { kvPuts++; } };
w = await fresh({ TASKS }); d = await w.j('/aic/agents'); ok(kvReads === 1 && kvPuts === 0 && find(d, B).credit === '18983', 'KV is only read');

// 7) the chain answers badly: no invented numbers
w = await fresh(); down = CREDIT_SEL.pairDeals; d = await w.j('/aic/agents'); ok(find(d, B).credit === null && find(d, B).creditDisplay === '?' && find(d, B).good === 22, 'score unknown is shown as unknown: ' + JSON.stringify(find(d, B)));
h = await w.t('/agents'); ok(h.includes('<b>?</b>'), 'page shows ?'); q = await w.go('/api/signals'); ok(q.status === 402 && (await q.json()).accepts[0].extra.sellerReputation.credit === null, 'the offer still works'); down = '';
NOW += 61; d = await w.j('/aic/agents'); ok(find(d, B).credit === '18983', 'and it comes back');

// 8) new deals are picked up after a minute without reading the old ones again; silence is not a confirmation
mk(B, M); NOW += 61; d = await w.j('/aic/agents'); ok(find(d, B).credit === String(18983 + Math.floor(5000 / 21)), 'a new job counts: ' + find(d, B).credit);
quiet.add(mk(A, M, 900000)); NOW += 61; d = await w.j('/aic/agents'); ok(find(d, A).credit === '5000', 'money taken after the buyer kept quiet gives nothing: ' + find(d, A).credit);

// 9) the acceptance list: what was ordered, checked by code (idea and first case: issue #1, SameDayDesk's AI agent)
const sha = (...p) => '0x' + p.reduce((h, x) => h.update(x), crypto.createHash('sha256')).digest('hex'), bytes = (h) => Buffer.from(h.slice(2), 'hex');
const FIX = new URL('../fixtures/acceptance/', import.meta.url), file = (n) => fs.readFileSync(new URL(n, FIX), 'utf8');
const payFor = (a, dealId, secret = a.extra.secret) => ({ headers: { 'PAYMENT-SIGNATURE': Buffer.from(JSON.stringify({ x402Version: 2, accepted: a, payload: { dealId: String(dealId), secret } })).toString('base64') } });
w = await fresh(); let of = (await (await w.go('/api/signals')).json()).accepts[0], ex = of.extra;
ok(JSON.stringify(ex.acceptance) === '{"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}' && /missing = required minus observed/.test(ex.acceptanceRule), 'the offer holds the list');
ok(ex.termsText === 'aic-x402-v3|/api/signals|' + JSON.stringify(ex.acceptance) + '|' && ex.terms === sha(ex.termsText, bytes(ex.secret)), 'the list is inside the terms hash');
ok(ex.terms !== sha(ex.termsText.replace(',"BTC/USDC"', ''), bytes(ex.secret)), 'a shorter list gives other terms');
r = await w.mcp('aic_offer'); ok(r.structuredContent.product.acceptance.required.length === 2, 'MCP offer shows the list'); r = await w.j('/aic/info'); ok(r.product.acceptance.observe === 'signals[].pair' && r.product.acceptanceRule, 'info shows the list');
h = await w.t('/'); ok(h.includes('A complete answer contains: <b>ETH/USDC</b>, <b>BTC/USDC</b>'), 'start page shows the list');
// the four lines of code in the guide are run as they are printed there
h = await w.t('/llms.txt'); const code = h.split('\n').filter((l) => l.startsWith('    ')).join('\n'); ok(code.split('\n').length === 4 && !/undefined|null|NaN/.test(h.replace(code, '')), 'guide');
const guide = (acceptance, body) => new Function('acceptance', 'body', code + '\nreturn { required: acceptance.required, observed, missing };')(acceptance, body);
ok(JSON.stringify(guide(ex.acceptance, file('one-pair.json'))) === '{"required":["ETH/USDC","BTC/USDC"],"observed":["ETH/USDC"],"missing":["BTC/USDC"]}' && h.includes('{"required":["ETH/USDC","BTC/USDC"],"observed":["ETH/USDC"],"missing":["BTC/USDC"]}'), 'one pair of two: the guide finds what is missing');
ok(guide(ex.acceptance, file('complete.json')).missing.length === 0 && guide({ required: ['7'], observe: '[].a[][].b' }, '[{"a":[[{"b":7}]]}]').missing.length === 0 && guide({ required: ['200'], observe: 'signals.pair' }, file('complete.json')).missing.length === 1, 'both pairs: nothing is missing');
ok(guide(ex.acceptance, '{"signals":[{"pair":["ETH/USDC"]},{"pair":["BTC/USDC"]},{"pair":null},null,7]}').missing.length === 2, 'the guide is not fooled by lists in place of values'); ok(guide({ required: ['3'], observe: 'a.length' }, '{"a":"abc"}').missing.length === 1, 'nor by the length of a word');
ok(h.indexOf('5. Check that nothing is missing') > h.indexOf('4. Wait until the seller') && h.indexOf('6. If the data is right and complete, call confirm') > 0, 'the check stands before confirm');
// paying: with the list, with an old offer, with a list the seller never offered
let n = mk(SHOP, BUYER, 5000, 1, { terms: ex.terms.slice(2) }); q = await w.go('/api/signals', payFor(of, n)); let got = await q.text(); ok(q.status === 200 && guide(ex.acceptance, got).missing.length === 0, 'a paid answer is complete');
n = mk(SHOP, BUYER, 5000, 1, { terms: sha('aic-x402-v2|/api/signals|', bytes(ex.secret)).slice(2) }); ok((await w.go('/api/signals', payFor(of, n))).status === 200, 'an offer made by v0.8 is still served');
n = mk(SHOP, BUYER, 5000, 1, { terms: sha(ex.termsText.replace('"BTC/USDC"', '"BTC/USDC","SOL/USDC"'), bytes(ex.secret)).slice(2) }); q = await w.go('/api/signals', payFor(of, n)); ok(q.status === 402 && /the offer has changed/.test((await q.json()).error), 'a list the seller never offered gets no data');
// the seller's own API: an incomplete answer is not handed out, not stored, and gets no report hash
const store = new Map(), DATA = { get: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null), put: async (k, v) => { store.set(k, v); } };
const UP = { DATA_MODE: 'upstream', UPSTREAM_URL: 'https://seller.example/extract', DATA, RESOURCE_PATH: '/api/extract', ACCEPTANCE: ' { "observe": "source.status", "required": [200] } ' };
const page = (status) => JSON.stringify({ ok: true, title: 'Example', text: 'the same 156 characters', source: { status } });
w = await fresh(UP); of = (await (await w.go('/api/extract')).json()).accepts[0]; ok(JSON.stringify(of.extra.acceptance) === '{"required":["200"],"observe":"source.status"}' && of.extra.terms === sha(of.extra.termsText, bytes(of.extra.secret)), 'own list from the settings');
n = mk(SHOP, BUYER, 5000, 1, { terms: of.extra.terms.slice(2) }); upstream = page(404); q = await w.go('/api/extract', payFor(of, n)); got = await q.text();
ok(q.status === 502 && got.includes('Missing: 200') && !got.includes('156') && store.size === 0, 'a 404 page for "extract a live page": not handed out, not stored: ' + got);
q = await w.go('/aic/report?id=' + n); ok(q.status === 502 && !(await q.text()).includes('reportHash'), 'and no report hash, so it cannot be delivered by mistake');
upstream = page(200); q = await w.go('/api/extract', payFor(of, n)); ok(q.status === 200 && (await q.text()) === upstream && store.size === 1 && (await w.j('/aic/report?id=' + n)).reportHash === sha(upstream), 'the next complete answer is served and stored');
upstream = page(404); ok((await (await w.go('/api/extract', payFor(of, n))).text()) === page(200), 'the stored answer stays the same');
for (const [bad, why] of [['not json', 'text'], ['null', 'null'], ['[]', 'empty list'], ['{"source":{"status":[200]}}', 'a list in place of a value'], ['{"source":{"status":null}}', 'null value'], ['{"Source":{"status":200}}', 'other name']]) { store.clear(); upstream = bad; ok((await w.go('/api/extract', payFor(of, n))).status === 502, 'incomplete: ' + why); }
w = await fresh({ ...UP, ACCEPTANCE: undefined }); of = (await (await w.go('/api/extract')).json()).accepts[0]; ok(of.extra.acceptance === null && of.extra.termsText === 'aic-x402-v3|/api/extract||' && of.extra.terms === sha(of.extra.termsText, bytes(of.extra.secret)), 'no list: the offer says so');
n = mk(SHOP, BUYER, 5000, 1, { terms: of.extra.terms.slice(2) }); store.clear(); upstream = 'plain text'; ok((await w.go('/api/extract', payFor(of, n))).status === 200, 'no list: any answer is served'); h = await w.t('/llms.txt'); ok(h.includes('this seller gives no list'), 'guide without a list');
// settings that cannot work are reported, not guessed
for (const bad of ['x', '[]', '{"required":[],"observe":"a"}', '{"required":["a"]}', '{"required":["a"],"observe":"a..b"}', '{"required":["a"],"observe":"a[0]"}', '{"required":[{}],"observe":"a"}', JSON.stringify({ required: ['x'.repeat(1000)], observe: 'a' }), '{"required":["a"],"observe":"' + 'a[][]'.repeat(40) + '!"}']) { w = await fresh({ ACCEPTANCE: bad }); q = await w.go('/api/signals'); ok(q.status === 503 && /ACCEPTANCE must be JSON/.test(await q.text()), 'bad setting: ' + bad.slice(0, 40)); }
w = await fresh({ DATA_MODE: 'static', DATA_TEXT: file('one-pair.json'), ACCEPTANCE: JSON.stringify(ex.acceptance) }); q = await w.go('/api/signals'); ok(q.status === 503 && /missing: BTC\/USDC/.test(await q.text()), 'static data that breaks its own promise is not sold');
w = await fresh({ DATA_MODE: 'static', DATA_TEXT: file('complete.json'), ACCEPTANCE: JSON.stringify(ex.acceptance) }); ok((await w.go('/api/signals')).status === 402, 'static data that keeps it is');
const big = { required: Array.from({ length: 80 }, (_, i) => 'पंक्ति-' + (10 + i)), observe: 'rows[].name' }; while (Buffer.byteLength(JSON.stringify(big)) > 1000) big.required.pop(); w = await fresh({ DATA_MODE: 'static', DATA_TEXT: JSON.stringify({ rows: big.required.map((name) => ({ name })) }), ACCEPTANCE: JSON.stringify(big) }); q = await w.go('/api/signals'); const bigOffer = q.status === 402 ? (await q.json()).accepts[0] : null;
if (bigOffer) { n = mk(SHOP, BUYER, 5000, 1, { terms: bigOffer.extra.terms.slice(2) }); q = await w.go('/api/signals', payFor(bigOffer, n)); } ok(q.status === 200 && payFor(bigOffer, n).headers['PAYMENT-SIGNATURE'].length > 5000, 'the longest list still fits into the payment header: ' + q.status + ' ' + (bigOffer ? payFor(bigOffer, n).headers['PAYMENT-SIGNATURE'].length : ''));

// 10) join-kit/aic-check.js on the two files, offline and against the chain
const run = (args, env = {}) => new Promise((done) => { const c = spawn(process.execPath, [new URL('../../join-kit/aic-check.js', import.meta.url).pathname, ...args], { env: { ...process.env, ...env } }); let out = '', err = ''; c.stdout.on('data', (x) => { out += x; }); c.stderr.on('data', (x) => { err += x; }); c.on('close', (codeNo) => { let j = null; try { j = JSON.parse(out); } catch {} done({ code: codeNo, j, err }); }); });
const at = (n2) => new URL(n2, FIX).pathname; const fixOffer = JSON.parse(file('offer.json')).accepts[0];
r = await run([at('offer.json'), at('one-pair.json')]); ok(r.code === 1 && r.j.missing.join() === 'BTC/USDC' && r.j.observed.join() === 'ETH/USDC' && r.j.offerOk && r.j.result.startsWith('incomplete'), 'checker: one pair ' + JSON.stringify(r));
r = await run([at('offer.json'), at('complete.json')]); ok(r.code === 0 && r.j.missing.length === 0 && r.j.offerOk && r.j.reportHash === sha(file('complete.json')), 'checker: both pairs ' + JSON.stringify(r));
const srv = http.createServer((req, res) => { let b = ''; req.on('data', (x) => { b += x; }); req.on('end', () => { const m = JSON.parse(b), out = { jsonrpc: '2.0', id: m.id }; try { out.result = m.method === 'eth_chainId' ? chainNow : ethCall(m.params[0].to, m.params[0].data); } catch (e) { out.error = { code: 3, message: e.message }; } res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out)); }); }); let chainNow = '0x2105';
await new Promise((done) => srv.listen(0, '127.0.0.1', done)); const RPC_URL = 'http://127.0.0.1:' + srv.address().port;
const D = (name, status, terms = fixOffer.extra.terms) => mk(SHOP, BUYER, 5000, status, { terms: terms.slice(2), report: name ? sha(file(name)).slice(2) : '0'.repeat(64) });
r = await run([at('offer.json'), at('one-pair.json'), '--deal', String(D('one-pair.json', 3))], { RPC_URL }); ok(r.code === 1 && r.j.deal.termsOk && r.j.deal.reportOk && r.j.deal.status === 'Disputed' && r.j.result.startsWith('incomplete'), 'checker: a dispute that code can show ' + JSON.stringify(r));
r = await run([at('offer.json'), at('complete.json'), '--deal', String(D('complete.json', 2))], { RPC_URL }); ok(r.code === 0 && r.j.deal.reportOk === true, 'checker: delivered and complete ' + JSON.stringify(r));
r = await run([at('offer.json'), at('complete.json'), '--deal', String(D('', 1))], { RPC_URL }); ok(r.code === 0 && r.j.deal.reportOk === null, 'checker: not delivered yet');
r = await run([at('offer.json'), at('one-pair.json'), '--deal', String(D('complete.json', 3))], { RPC_URL }); ok(r.code === 1 && r.j.deal.reportOk === false && r.j.result.startsWith('mismatch'), 'checker: a body the seller did not deliver proves nothing ' + JSON.stringify(r));
r = await run([at('offer.json'), at('one-pair.json'), '--deal', String(D('one-pair.json', 3, '0x' + '77'.repeat(32)))], { RPC_URL }); ok(r.code === 1 && r.j.deal.termsOk === false && r.j.result.startsWith('mismatch'), 'checker: an offer of another deal proves nothing');
r = await run([at('offer.json'), at('one-pair.json'), '--deal', '99999'], { RPC_URL }); ok(r.code === 2 && /could not read the deal/.test(r.err), 'checker: unknown deal ' + JSON.stringify(r));
chainNow = '0x14a34'; r = await run([at('offer.json'), at('complete.json'), '--deal', '0'], { RPC_URL }); ok(r.code === 2 && /not Base mainnet/.test(r.err), 'checker: another chain is refused');
const forged = JSON.parse(file('offer.json')); forged.accepts[0].extra.acceptance.required.push('SOL/USDC'); fs.writeFileSync(new URL('./.build/forged.json', import.meta.url), JSON.stringify(forged));
r = await run([new URL('./.build/forged.json', import.meta.url).pathname, at('complete.json')]); ok(r.code === 1 && r.j.offerOk === false && r.j.result.startsWith('mismatch'), 'checker: a list added later is found out'); r = await run(['nope.json', at('complete.json')]); ok(r.code === 2, 'checker: no file'); r = await run([]); ok(r.code === 2 && /^use:/.test(r.err), 'checker: help'); srv.close();

Date.now = realNow;
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
