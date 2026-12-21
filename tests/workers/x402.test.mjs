// Tests for workers/x402-kit v0.8: a purchase from start to end, and AI Credit under attack. A fake chain, no network.
//   node tests/workers/prepare.mjs && node tests/workers/x402.test.mjs
import crypto from 'node:crypto';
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
    case SEL.deals: { const d = deals[Number(BigInt('0x' + arg))]; if (!d) throw new Error('execution reverted'); return '0x' + ad(d.buyer) + ad(d.seller) + W(d.amount) + d.terms + '22'.repeat(32) + W(NOW - 100) + W(NOW + 86400) + W(NOW + 86400) + W(d.resolveBy) + W(86400) + W(604800) + W(d.status); }
    case SEL.reputation: { const c = contract(a); return '0x' + W(c.credit) + W(0) + W(c.good) + W(c.bad) + W(1) + W(0) + W(1); }
    case SEL.agents: { const c = contract(a); return '0x' + W(a === BUYER ? 0 : 1) + W(100000) + W(c.credit) + W(0) + W(c.good) + W(c.bad) + W(0) + W(0) + W(1); }
    case SEL.agentExtra: return '0x' + W(0) + W(0) + W(0);
    case CREDIT_SEL.pairDeals: return '0x' + W(deals.filter((d, i) => d.buyer === a && d.seller === b && d.status === 4 && !d.resolveBy && !quiet.has(i)).length);
    case SEL.paused: return '0x' + W(0); case SEL.bondAmount: return '0x' + W(100000); case SEL.minDealAmount: return '0x' + W(1000); case SEL.maxDealAmount: return '0x' + W(1000000);
    case SEL.deliverWindow: case SEL.reviewWindow: return '0x' + W(86400);
    default: throw new Error('unknown call ' + sel);
  }
}
globalThis.fetch = async (url, opt) => {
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
r = await w.j('/openapi.json'); ok(r.paths['/aic/agents'].get.parameters[0].name === 'root' && r.info.version === 'aic-x402-kit-0.8', 'OpenAPI'); r = await w.j('/aic/info'); ok(r.aiCredit.trustRoots[0] === M && r.warnings.length === 0, 'info ' + JSON.stringify(r.warnings));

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
Date.now = realNow;
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
