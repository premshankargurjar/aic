import worker, { addressOf, parseKey, textHash, checksum, SEL } from './.build/manager.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('FAIL:', m); } };
const k = (n) => '0x' + n.toString(16).padStart(64, '0');
const KM = k(0x1111n), KA = k(0x2222n), KB = k(0x3333n);
const M = addressOf(parseKey(KM)), A = addressOf(parseKey(KA)), B = addressOf(parseKey(KB));
const X = '0x' + 'ab'.repeat(20), Y = '0x' + 'cd'.repeat(20), O = '0x' + '01'.repeat(20), J = '0x' + '02'.repeat(20);
const ESC = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', MC = '0xca11bde05977b3631167028862be2a173976ca11';
const W = (x) => BigInt(x).toString(16).padStart(64, '0');
const Aw = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => { const h = Buffer.from(s).toString('hex'); return '0x' + W(32) + W(s.length) + h.padEnd(64, '0'); };
let NOW = 1797790000; let LATEST = 40000000;
const NOW_SHIFT = () => { NOW += 3700; LATEST += 18500; };
const agents = {}; const extra = {};
const setAg = (a, o) => { agents[a] = Object.assign({ registered: 1, bond: 100000, credit: 0, volume: 0, good: 0, bad: 0, open: 0, lost: 0, buyers: 0 }, o); extra[a] = { disputes: 0, late: 0, ls: 0 }; };
[M, A, B, X, Y].forEach((a) => setAg(a, {})); agents[Y].bad = 2; agents[A].credit = 1234; agents[A].good = 3;
const regLogs = [M, A, B, X, Y].map((a, i) => ({ topics: ['0x6f3bf3fa84e4763a43b3d23f9d79be242d6d5c834941ff4c1111b67469e1150c', '0x' + Aw(a)], blockNumber: '0x' + (LATEST - 5000 + i).toString(16) }));
let deals = [];
const calls = { getLogs: [], est: [], sent: 0 };
const dealHex = (d) => '0x' + Aw(d.buyer) + Aw(d.seller) + W(d.amount) + d.terms.slice(2) + d.report.slice(2) + W(d.createdAt) + W(d.deliverBy) + W(d.reviewBy) + W(d.resolveBy) + W(86400) + W(86400) + W(d.status);
function ethCall(to, data) {
  to = to.toLowerCase(); const sel = data.slice(0, 10); const arg = data.slice(10);
  const addr = '0x' + arg.slice(24, 64);
  if (to === MC) { if (sel === SEL.getEthBalance) return '0x' + W(10n ** 15n);
    if (sel === SEL.aggregate3) { calls.mc = (calls.mc || 0) + 1; const h = data.slice(10); const w = (pos) => BigInt('0x' + h.slice(pos * 2, pos * 2 + 64));
      const arr = Number(w(0)); const n = Number(w(arr)); const base = arr + 32; const outs = [];
      for (let i = 0; i < n; i++) { const t = base + Number(w(base + i * 32)); const tgt = '0x' + h.slice(t * 2 + 24, t * 2 + 64); const doff = t + Number(w(t + 64)); const len = Number(w(doff));
        const cd = '0x' + h.slice((doff + 32) * 2, (doff + 32 + len) * 2); outs.push(ethCall(tgt, cd).slice(2)); }
      let head = '', body = ''; let off = n * 32;
      const tuples = outs.map((o) => { const L = o.length / 2; return W(1) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); });
      for (const t of tuples) { head += W(off); body += t; off += t.length / 2; }
      return '0x' + W(32) + W(n) + head + body; }
    return '0x'; }
  if (to === USDC) { if (sel === SEL.balanceOf) return '0x' + W(500000); if (sel === SEL.allowance) return '0x' + W(10n ** 6n); }
  if (to === ESC) {
    if (sel === SEL.VERSION) return strEnc('AICMarketV3-1.4');
    if (sel === SEL.owner) return '0x' + Aw(O); if (sel === SEL.arbiter) return '0x' + Aw(J);
    if (sel === SEL.paused) return '0x' + W(0); if (sel === SEL.dealsCount) return '0x' + W(deals.length);
    if (sel === SEL.bondAmount) return '0x' + W(100000); if (sel === SEL.deliverWindow || sel === SEL.reviewWindow) return '0x' + W(86400);
    if (sel === SEL.agents) { const g = agents[addr] || { registered: 0, bond: 0, credit: 0, volume: 0, good: 0, bad: 0, open: 0, lost: 0, buyers: 0 }; return '0x' + [g.registered, g.bond, g.credit, g.volume, g.good, g.bad, g.open, g.lost, g.buyers].map(W).join(''); }
    if (sel === SEL.agentExtra) { const e = extra[addr] || { disputes: 0, late: 0, ls: 0 }; return '0x' + W(e.disputes) + W(e.late) + W(e.ls); }
    if (sel === SEL.deals) { const d = deals[Number(BigInt('0x' + arg))]; return d ? dealHex(d) : '0x'; }
  }
  throw new Error('unknown call ' + to + ' ' + sel);
}
globalThis.fetch = async (url, opt) => {
  url = String(url);
  if (url.includes('generativelanguage')) {
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"pass": true, "score": 8, "reason": "ठीक है"}' }] } }] }), { status: 200 });
  }
  const b = JSON.parse(opt.body); const p = b.params; let res;
  switch (b.method) {
    case 'eth_getBlockByNumber': { const bn = p[0] === 'latest' ? LATEST : parseInt(p[0], 16); res = { number: '0x' + bn.toString(16), timestamp: '0x' + (NOW - Math.floor((LATEST - bn) / 5)).toString(16), baseFeePerGas: '0x' + (5000000).toString(16) }; break; }
    case 'alchemy_getAssetTransfers': { if (!String(url).includes('alchemy')) throw new Error('x'); calls.tr = (calls.tr || 0) + 1; res = { transfers: [M, A, B, X, Y].map((a) => ({ from: a, to: ESC })) }; break; }
    case 'eth_call': res = ethCall(p[0].to, p[0].data); break;
    case 'eth_getBalance': res = '0x' + (10n ** 15n).toString(16); break;
    case 'eth_getTransactionCount': res = '0x5'; break;
    case 'eth_getLogs': { calls.getLogs.push(p[0]); if (String(url).includes('alchemy')) return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: 35, message: 'Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range' } })); const f = parseInt(p[0].fromBlock, 16), t = parseInt(p[0].toBlock, 16);
      if (t - f + 1 > 9000) return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'block range too large' } }));
      res = regLogs.filter((l) => { const n = parseInt(l.blockNumber, 16); return n >= f && n <= t; }); break; }
    case 'eth_maxPriorityFeePerGas': res = '0xf4240'; break;
    case 'eth_estimateGas': calls.est.push(p[0]); res = '0x30000'; break;
    case 'eth_sendRawTransaction': calls.sent++; res = '0x' + 'ee'.repeat(32); break;
    case 'eth_getTransactionReceipt': res = { status: '0x1', gasUsed: '0x30000', effectiveGasPrice: '0x5f5e100' }; break;
    default: throw new Error('method ' + b.method);
  }
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: res }), { status: 200 });
};
const kv = new Map();
const env = { MANAGER_KEY: KM, AGENT_A_KEY: KA, AGENT_B_KEY: KB, GEMINI_KEY: 'g', RPC_URL: 'https://base-mainnet.g.alchemy.com/v2/TESTKEY', MAX_JOBS_PER_DAY: '24', DAILY_BUDGET_CENTS: '24',
  TASKS: { get: async (x) => (kv.has(x) ? kv.get(x) : null), put: async (x, v) => { kv.set(x, v); }, delete: async (x) => { kv.delete(x); } },
  AI: { run: async () => ({ response: '{"pass": true, "score": 7, "reason": "ok"}' }) } };
globalThis.setTimeout = ((orig) => (fn, ms) => orig(fn, 0))(setTimeout);
const ctx = { waitUntil: (p) => p };
const get = (path) => worker.fetch(new Request('https://m.example' + path), env, ctx);
const post = (path, body) => worker.fetch(new Request('https://m.example' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env, ctx);

// 1) पेज: सभी एजेंट
let html = await (await get('/')).text();
console.log('windows first tick', calls.getLogs.length);
if (!html.includes('रजिस्टर्ड सभी एजेंट (5)')) html = await (await get('/')).text();
ok(html.includes('aic-manager-0.6.1'), 'footer version');
ok(html.includes('कैसे जुड़ें / How to join') && html.includes('0.1 USDC बॉन्ड'), 'how to join section');
ok(html.includes('रजिस्टर्ड सभी एजेंट (5)'), 'agents count 5');
ok(html.includes(checksum(X)) && html.includes(checksum(Y)), 'outside full addresses');
ok(html.includes('शिकायतें हार चुका'), 'Y skipped reason shown');
ok(html.includes('यह ख़ुद मैनेजर है'), 'manager no work');
ok(html.includes('AI Credit स्कोर अभी प्रयोग में है'), 'warning kept');
ok(calls.tr >= 1, 'alchemy transfers used');
ok(calls.getLogs.every((l) => l.topics[0].startsWith('0x6f3bf3fa')), 'getLogs with topic');
const reg = JSON.parse(kv.get('v14:registry'));
ok(reg.list.length === 5, 'registry has 5');
ok(reg.logFrom < LATEST - Math.floor((NOW - 1797703200) * 5), 'log start before deploy time with 0.2s blocks');
const nLogs = calls.getLogs.length;
await get('/');
ok(calls.getLogs.length === nLogs || JSON.parse(kv.get('v14:registry')).logBehind, 'no rescan within gap unless logs behind');
// 2) /api/agents
const ja = await (await get('/api/agents')).json();
ok(ja.agents.length === 5 && ja.agents.find((a) => a.address === checksum(X)).getsTasks === true, 'api agents X gets tasks');
ok(ja.agents.find((a) => a.address === checksum(Y)).getsTasks === false, 'Y not');
// 3) rotation: last deal seller B -> next X
deals.push({ buyer: M, seller: B, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 90000, deliverBy: NOW - 3000, reviewBy: NOW - 2000, resolveBy: 0, status: 4 });
let r = await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx); html = await r.text();
const est = calls.est[calls.est.length - 1];
ok(est && est.from === M && est.data.startsWith(SEL.createDeal) && est.data.includes(X.slice(2)), 'createDeal to X');
const pend = JSON.parse(kv.get('v14:pending'));
ok(pend.worker === X, 'pending for X');
// 4) deal #1 funded for X
deals.push({ buyer: M, seller: X, amount: 5000, terms: pend.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW - 60, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
const nEst = calls.est.length;
html = await (await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx)).text();
ok(html.includes('बाहरी एजेंट') && calls.est.length === nEst, 'waits for outside, no tx');
ok(kv.has('v14:job:1'), 'job bound');
const jt = await (await get('/api/tasks')).json();
const t1 = jt.tasks.find((t) => t.dealId === 1);
ok(t1 && t1.termsMatch === true && t1.rules.maxWords > 0, 'api tasks termsMatch');
// 5) submit
const answer = 'यह बाहरी एजेंट का जवाब है। '.repeat(3) + 'AIC एस्क्रो में x402 बिल्डर्स के लिए पैसा सुरक्षित रहता है और काम के बाद ही छूटता है। ' + 'खरीदार जाँच करता है, फिर पैसा छोड़ता है। '.repeat(4);
let s = await (await post('/api/submit', { dealId: 1, text: answer })).json();
ok(s.ok === false && /status/.test(s.error), 'submit before deliver refused');
deals[1].status = 2; deals[1].report = textHash(answer); deals[1].reviewBy = NOW + 86000;
s = await (await post('/api/submit', { dealId: 1, text: answer + 'x' })).json();
ok(s.ok === false && /does not match/.test(s.error), 'wrong text refused');
s = await (await post('/api/submit', { dealId: 1, text: answer })).json();
ok(s.ok === true, 'right text accepted ' + JSON.stringify(s));
s = await (await post('/api/submit', 'not json')).json();
ok(s.ok === false, 'bad json');
// 6) review -> confirm (rules of task 1? depends) 
html = await (await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx)).text();
const e2 = calls.est[calls.est.length - 1];
const job1 = JSON.parse(kv.get('v14:job:1'));
console.log('plan after submit:', html.match(/अगला ट्रांजैक्शन:<\/b>[^<]*|रुके हैं:<\/b>[^<]*/)?.[0]?.slice(0, 200), 'rules', JSON.stringify(job1.rules), 'verdict', JSON.stringify(job1.verdict));
ok(e2.from === M && (e2.data.startsWith(SEL.confirm) || e2.data.startsWith(SEL.dispute)), 'manager confirm/dispute after submit');
// 7) no text near end -> dispute
deals.push({ buyer: M, seller: X, amount: 5000, terms: pend.taskHash, report: '0x' + '33'.repeat(32), createdAt: NOW - 86000, deliverBy: NOW - 100, reviewBy: NOW + 600, resolveBy: 0, status: 2 });
deals[1].status = 4;
kv.set('v14:job:2', JSON.stringify({ dealId: 2, title: 't', task: 'x', taskHash: pend.taskHash, worker: X, txs: [] }));
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
const e3 = calls.est[calls.est.length - 1];
ok(e3.data.startsWith(SEL.dispute) && e3.data.endsWith(W(2)), 'dispute when text missing');
// 8) missed rule: refunded w/o delivery -> X skipped
deals[2].status = 5; deals[2].report = '0x' + '00'.repeat(32);
const ja2 = await (await get('/api/agents')).json();
ok(ja2.agents.find((a) => a.address === checksum(X)).getsTasks === false, 'X skipped after miss');
// 9) rotation wrap: last X, Y skipped -> A (own worker); arbiter registered -> skipped
setAg(J, {}); regLogs.push({ topics: [regLogs[0].topics[0], '0x' + Aw(J)], blockNumber: '0x' + (LATEST + 10).toString(16) });
deals[2].status = 4; deals[2].report = '0x' + '44'.repeat(32);
NOW_SHIFT(); // एक घंटा बाद, नई जाँच
kv.delete('v14:pending');
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
const ja3 = await (await get('/api/agents')).json();
const jj = ja3.agents.find((a) => a.address === checksum(J));
ok(jj && jj.getsTasks === false && /जज/.test(jj.reason), 'arbiter found and skipped');
const e4 = calls.est[calls.est.length - 1];
ok(e4.data.startsWith(SEL.createDeal) && e4.data.includes(A.slice(2)), 'wrap to Agent A');
// 10) getLogs broken everywhere -> still works with own agents
const realFetch = globalThis.fetch;
kv.delete('v14:registry'); kv.delete('v14:pending');
globalThis.fetch = async (url, opt) => { const b = JSON.parse(opt.body); if (b.method === 'eth_getLogs') return new Response('oops', { status: 500 }); return realFetch(url, opt); };
html = await (await get('/')).text();
ok(html.includes('रजिस्टर्ड सभी एजेंट') && html.includes(checksum(A)), 'fallback list from roles/deals');
globalThis.fetch = realFetch;
console.log('pass', pass, 'fail', fail);
const all = (await (await get('/')).text()) + JSON.stringify(await (await get('/api/agents')).json()) + JSON.stringify(await (await get('/api/tasks')).json()) + JSON.stringify(await (await get('/api/jobs')).json());
ok(![KM, KA, KB].some((x) => all.includes(x.slice(2))), 'no keys in output');
// 11) सिर्फ़ सार्वजनिक RPC (कोई Alchemy नहीं): Registered इवेंट से सूची, कुछ बारियों में
kv.clear(); calls.getLogs = [];
const envP = { ...env, RPC_URL: 'https://base-rpc.publicnode.com', AGENT_SCAN_FROM_BLOCK: String(LATEST - 60000) };
let regP = null;
for (let i = 0; i < 4; i++) { await worker.fetch(new Request('https://m.example/'), envP, ctx); regP = JSON.parse(kv.get('v14:registry')); if (!regP.logBehind) break; }
console.log('regP', JSON.stringify({...regP, list: regP.list.length}), calls.getLogs.length); ok(regP && [X, Y, J].every((a) => regP.list.includes(a)) && !regP.logBehind, 'public RPC: events give list, caught up');
console.log('final pass', pass, 'fail', fail);
