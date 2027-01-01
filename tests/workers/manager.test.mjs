import worker, { addressOf, parseKey, textHash, checksum, SEL } from './.build/manager.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('FAIL:', m); } };
const k = (n) => '0x' + n.toString(16).padStart(64, '0');
const KM = k(0x1111n), KA = k(0x2222n), KB = k(0x3333n);
const M = addressOf(parseKey(KM)), A = addressOf(parseKey(KA)), B = addressOf(parseKey(KB));
const X = '0x' + 'ab'.repeat(20), Y = '0x' + 'cd'.repeat(20), O = '0x' + '01'.repeat(20), J = '0x' + '02'.repeat(20);
const JD = '0xd5c7' + '53'.repeat(16) + '16e0', ACC1 = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48'; // JD: judge fixed when the deal was made
const ESC = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U16 = 1600000, USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', MC = '0xca11bde05977b3631167028862be2a173976ca11';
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
const OLD14 = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', OLD15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db'; let usdcM = 500000, allowM = 10 ** 6, allowOld = 0, oldDeals = []; const oldAg = {};
const confirmed = (list, b, s) => list.filter((d) => d.buyer === b && d.seller === s && d.status === 4 && !d.resolveBy).length;
let trDown = false, trPage = 1000, logsDown = false; // switches for the fake services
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
  if (to === USDC) { if (sel === SEL.balanceOf) return '0x' + W(addr === M ? usdcM : 500000); if (sel === SEL.allowance) return '0x' + W(addr === M ? (arg.endsWith(OLD15.slice(2)) ? allowOld : allowM) : agents[addr] && agents[addr].allow !== undefined ? agents[addr].allow : 10n ** 6n); }
  if (to === OLD15) { // the older contract, with its own deals and records
    if (sel === SEL.dealsCount) return '0x' + W(oldDeals.length);
    if (sel === SEL.agents) { const g = oldAg[addr] || {}; return '0x' + [g.registered || 0, g.bond || 0, 0, g.volume || 0, g.good || 0, g.bad || 0, g.open || 0, 0, g.buyers || 0].map(W).join(''); }
    if (sel === SEL.agentExtra) { const g = oldAg[addr] || {}; return '0x' + W(0) + W(g.late || 0) + W(0); }
    if (sel === SEL.dealArbiter) return '0x' + Aw(JD); if (sel === SEL.stakeFor) return '0x' + W(100000);
    if (sel === '0x201aa6b5') return '0x' + W(confirmed(oldDeals, addr, '0x' + arg.slice(88, 128)));
    if (sel === SEL.deals) { const d = oldDeals[Number(BigInt('0x' + arg))]; if (!d) throw Object.assign(new Error('no deal'), { revert: true }); return dealHex(d); }
    throw new Error('not read on v1.5: ' + sel);
  }
  if (to === ESC) {
    if (sel === SEL.VERSION) return strEnc('AICMarketV3-1.6');
    if (sel === '0x201aa6b5') return '0x' + W(confirmed(deals, addr, '0x' + arg.slice(88, 128)));
    if (sel === SEL.stakeFor) return '0x' + W(Math.max(1, Math.floor(deals[Number(BigInt('0x' + arg))].amount / 10)));
    if (sel === SEL.owner) return '0x' + Aw(O); if (sel === SEL.arbiter) return '0x' + Aw(J);
    if (sel === SEL.paused) return '0x' + W(0); if (sel === SEL.dealsCount) return '0x' + W(deals.length);
    if (sel === SEL.bondAmount) return '0x' + W(100000); if (sel === SEL.deliverWindow || sel === SEL.reviewWindow) return '0x' + W(86400);
    if (sel === SEL.agents) { const g = agents[addr] || { registered: 0, bond: 0, credit: 0, volume: 0, good: 0, bad: 0, open: 0, lost: 0, buyers: 0 }; return '0x' + [g.registered, g.bond, g.credit, g.volume, g.good, g.bad, g.open, g.lost, g.buyers].map(W).join(''); }
    if (sel === SEL.dealArbiter) return '0x' + Aw(JD);
    if (sel === SEL.agentExtra) { const e = extra[addr] || { disputes: 0, late: 0, ls: 0 }; return '0x' + W(e.disputes) + W(e.late) + W(e.ls); }
    if (sel === SEL.deals) { const d = deals[Number(BigInt('0x' + arg))]; if (!d) throw Object.assign(new Error('no deal'), { revert: true }); return dealHex(d); }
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
    case 'alchemy_getAssetTransfers': { if (!String(url).includes('alchemy')) throw new Error('x'); calls.tr = (calls.tr || 0) + 1; calls.trFrom = parseInt(p[0].fromBlock, 16);
      if (trDown) return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: 429, message: 'monthly capacity limit exceeded' } }), { status: 429 });
      const all = regLogs.map((l) => ({ from: '0x' + l.topics[1].slice(26), to: ESC, blockNum: l.blockNumber })).filter((t) => parseInt(t.blockNum, 16) >= calls.trFrom);
      const at = p[0].pageKey ? Number(p[0].pageKey) : 0; res = { transfers: all.slice(at, at + trPage) }; if (at + trPage < all.length) res.pageKey = String(at + trPage); break; }
    case 'eth_call': try { res = ethCall(p[0].to, p[0].data); } catch (e) { if (!e.revert) throw e; return Response.json({ jsonrpc: '2.0', id: 1, error: { code: 3, message: 'execution reverted: ' + e.message } }); } break;
    case 'eth_getBalance': res = '0x' + (10n ** 15n).toString(16); break;
    case 'eth_getTransactionCount': res = '0x5'; break;
    case 'eth_getLogs': { calls.getLogs.push(p[0]); if (logsDown) return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32001, message: "You've reached the usage limit for your current plan. To continue, please upgrade" } }), { status: 200 }); if (String(url).includes('alchemy')) return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: 35, message: 'Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range' } })); const f = parseInt(p[0].fromBlock, 16), t = parseInt(p[0].toBlock, 16);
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
const env = { MANAGER_KEY: KM, AGENT_A_KEY: KA, AGENT_B_KEY: KB, GEMINI_KEY: 'g', WORK_ON: 'list', RPC_URL: 'https://base-mainnet.g.alchemy.com/v2/TESTKEY', MAX_JOBS_PER_DAY: '24', DAILY_BUDGET_CENTS: '24',
  TASKS: { get: async (x) => (kv.has(x) ? kv.get(x) : null), put: async (x, v) => { calls.put = (calls.put || 0) + 1; kv.set(x, v); }, delete: async (x) => { kv.delete(x); } },
  AI: { run: async () => ({ response: '{"pass": true, "score": 7, "reason": "ok"}' }) } };
globalThis.setTimeout = ((orig) => (fn, ms) => orig(fn, 0))(setTimeout);
const ctx = { waitUntil: (p) => p };
const get = (path) => worker.fetch(new Request('https://m.example' + path), env, ctx);
// one turn of the manager on its Cron Trigger; scan() is the same with new jobs switched off
const cron = async (e = env) => { const ps = []; await worker.scheduled({ cron: '*/5 * * * *', scheduledTime: NOW * 1000 }, e, { waitUntil: (p) => ps.push(p) }); await Promise.all(ps); };
const scan = (e = env) => cron({ ...e, MAX_JOBS_PER_DAY: '0' });
const readReg = () => JSON.parse(kv.get('v15:registry') || 'null');
const post = (path, body) => worker.fetch(new Request('https://m.example' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env, ctx);

// 1) पेज: सभी एजेंट
let html = await (await get('/')).text();
await get('/api/agents'); await get('/api/tasks');
ok(!kv.has('v15:registry') && !calls.put && !calls.tr && !calls.getLogs.length, 'opening pages neither scans nor writes to KV');
await scan();
ok(calls.getLogs.length === 0 && calls.tr === 1, 'transfers are enough, events are not read');
html = await (await get('/')).text();
ok(html.includes('aic-manager-1.7'), 'footer version');
ok(html.includes('एस्क्रो में जमा बॉन्ड') && !html.includes('मुफ़्त सेवा'), 'page says where the list comes from, no error note');
ok(html.includes('कैसे जुड़ें / How to join') && html.includes('0.1 USDC बॉन्ड'), 'how to join section');
ok(html.includes('AIC के सभी एजेंट (5)'), 'agents count 5');
ok(html.includes(checksum(X)) && html.includes(checksum(Y)), 'outside full addresses');
ok(html.includes('शिकायतें हार चुका'), 'Y skipped reason shown');
ok(html.includes('यह ख़ुद मैनेजर है'), 'manager no work');
ok(html.includes('AI Credit स्कोर अभी प्रयोग में है'), 'warning kept');
ok(calls.tr >= 1, 'alchemy transfers used');
const reg = readReg();
ok(reg.list.length === 5 && reg.logBehind === false && reg.logMore === false && reg.err === null, 'registry has 5, nothing left to read');
const put0 = calls.put, tr0 = calls.tr;
await scan(); await scan(); await get('/');
ok(calls.tr === tr0 && calls.put === put0, 'within the hour: no new scan and no KV write');
// 2) /api/agents
const ja = await (await get('/api/agents')).json();
const x0 = ja.agents.find((a) => a.address === checksum(X));
ok(ja.agents.length === 5 && x0.getsTasks === false && /काम नहीं माँगा/.test(x0.reason) && x0.kind === 'outside', 'outside agent gets no tasks unless it asked');
ok(ja.agents.find((a) => a.address === checksum(A)).getsTasks === true, 'own worker gets tasks');
ok(textHash('dealArbiter(uint256)').slice(0, 10) === SEL.dealArbiter, 'dealArbiter selector');
ok(ja.agents.find((a) => a.address === checksum(Y)).getsTasks === false, 'Y not');
// 3) rotation: last deal seller B -> next X
deals.push({ buyer: M, seller: B, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 90000, deliverBy: NOW - 3000, reviewBy: NOW - 2000, resolveBy: 0, status: 4 });
// 3a) nobody asked: last seller B -> Agent A, never the outside agent X
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
const est0 = calls.est[calls.est.length - 1];
ok(est0 && est0.data.startsWith(SEL.createDeal) && est0.data.includes(A.slice(2)) && !est0.data.includes(X.slice(2)), 'default: job goes to Agent A, not to X');
kv.delete('v15:pending');
// 3b) X asked for work (address in OUTSIDE_WORKERS, any letter case; a bad entry is skipped with a warning)
env.OUTSIDE_WORKERS = ' ' + X.toUpperCase().replace('0X', '0x') + ', 0x123';
html = await (await get('/')).text();
ok(html.includes('OUTSIDE_WORKERS में यह पता ठीक नहीं') && html.includes('0x123'), 'bad address in OUTSIDE_WORKERS is reported');
let r = await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx); html = await r.text();
const est = calls.est[calls.est.length - 1];
ok(est && est.from === M && est.data.startsWith(SEL.createDeal) && est.data.includes(X.slice(2)), 'createDeal to X');
const pend = JSON.parse(kv.get('v15:pending'));
ok(pend.worker === X, 'pending for X');
// 4) deal #1 funded for X
deals.push({ buyer: M, seller: X, amount: 5000, terms: pend.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW - 60, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
const nEst = calls.est.length;
html = await (await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx)).text();
ok(html.includes('बाहरी एजेंट') && calls.est.length === nEst, 'waits for outside, no tx');
ok(kv.has('v15:job:1600001') && !kv.has('v15:job:1'), 'job bound, under a number that no deal of v1.5 has');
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
const job1 = JSON.parse(kv.get('v15:job:1600001'));
console.log('plan after submit:', html.match(/अगला ट्रांजैक्शन:<\/b>[^<]*|रुके हैं:<\/b>[^<]*/)?.[0]?.slice(0, 200), 'rules', JSON.stringify(job1.rules), 'verdict', JSON.stringify(job1.verdict));
ok(e2.from === M && (e2.data.startsWith(SEL.confirm) || e2.data.startsWith(SEL.dispute)), 'manager confirm/dispute after submit');
// 7) no text near end -> dispute
deals.push({ buyer: M, seller: X, amount: 5000, terms: pend.taskHash, report: '0x' + '33'.repeat(32), createdAt: NOW - 86000, deliverBy: NOW - 100, reviewBy: NOW + 600, resolveBy: 0, status: 2 });
deals[1].status = 4;
kv.set('v15:job:1600002', JSON.stringify({ dealId: 1600002, title: 't', task: 'x', taskHash: pend.taskHash, worker: X, txs: [] }));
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
kv.delete('v15:pending');
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
const ja3 = await (await get('/api/agents')).json();
const jj = ja3.agents.find((a) => a.address === checksum(J));
ok(jj && jj.getsTasks === false && /जज/.test(jj.reason), 'arbiter found and skipped');
const e4 = calls.est[calls.est.length - 1];
ok(e4.data.startsWith(SEL.createDeal) && e4.data.includes(A.slice(2)), 'wrap to Agent A');
// 9b) the owner's own shop account never gets work, even with OUTSIDE_WORKERS = all; other outside agents do
setAg(ACC1, {}); setAg(X, {}); regLogs.push({ topics: [regLogs[0].topics[0], '0x' + Aw(ACC1)], blockNumber: '0x' + (LATEST + 10).toString(16) });
NOW_SHIFT(); env.OUTSIDE_WORKERS = ''; await scan();
env.OUTSIDE_WORKERS = 'all';
const ja4 = await (await get('/api/agents')).json();
const acc = ja4.agents.find((a) => a.address === checksum(ACC1));
ok(acc && acc.getsTasks === false && acc.kind === 'owner-account' && acc.name === 'Account 1' && /मालिक/.test(acc.reason), 'Account 1 is the owner\'s account, no tasks');
ok(ja4.agents.find((a) => a.address === checksum(X)).getsTasks === true, 'all: outside agent X gets tasks');
html = await (await get('/')).text();
ok(html.includes('मालिक का खाता') && !/Account 1<\/b> <span class="soft">\(बाहरी/.test(html), 'page does not call Account 1 an outside agent');
// 9c) open dispute: the message names the judge stored in that deal, not a fixed account
deals.push({ buyer: M, seller: B, amount: 5000, terms: '0x' + '55'.repeat(32), report: '0x' + '66'.repeat(32), createdAt: NOW - 500, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: NOW + 600000, status: 3 });
html = await (await get('/')).text();
ok(html.includes('0xd5c7…16e0') && html.includes('resolve(' + (deals.length - 1) + ', true)') && !html.includes('Account 3'), 'dispute message shows the deal\'s own judge');
const nTx = calls.est.length;
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
ok(calls.est.length === nTx, 'no new job while the dispute is open');
// 9d) dispute settled with nobody asking for work: the next job goes to Agent A, not to Account 1
deals[deals.length - 1].status = 5; env.OUTSIDE_WORKERS = ''; kv.delete('v15:pending'); NOW_SHIFT(); await scan();
await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx);
const e5 = calls.est[calls.est.length - 1];
ok(e5.data.startsWith(SEL.createDeal) && e5.data.includes(A.slice(2)) && !e5.data.includes(ACC1.slice(2)), 'after the dispute the job goes to Agent A, not Account 1');
// 10) public RPCs over their limit: Alchemy alone still finds a new agent, once an hour
const Z = '0x' + 'ef'.repeat(20), Q = '0x' + '9a'.repeat(20);
const join = (a) => { setAg(a, {}); regLogs.push({ topics: [regLogs[0].topics[0], '0x' + Aw(a)], blockNumber: '0x' + (LATEST - 10).toString(16) }); };
logsDown = true; NOW_SHIFT(); join(Z); calls.getLogs = [];
await scan();
ok(readReg().list.includes(Z) && calls.getLogs.length === 0, 'new agent found while the public RPCs are over their limit');
ok(calls.trFrom > LATEST - 60000, 'next scan starts near the last one, not from block 0');
// 10a) a list left by v0.6.2 (events far behind, just scanned): the first turn switches to the new way at once
{ const o = readReg(); delete o.tfTo; delete o.src; delete o.err; delete o.logMore; o.list = o.list.filter((x) => x !== Z); o.at = NOW - 60; o.logTo = LATEST - 700000; o.logBehind = true; kv.set('v15:registry', JSON.stringify(o)); }
html = await (await get('/')).text();
ok(html.includes('पुराने रिकॉर्ड पढ़ना अभी बाकी') && !readReg().list.includes(Z), 'old list shown as it is until the manager\'s turn');
await scan();
ok(readReg().list.includes(Z) && readReg().logBehind === false && calls.getLogs.length === 0, 'old v0.6.2 list is upgraded on the first turn');
// 10b) both services down: one try per hour, a plain note on the page, and it recovers by itself
trDown = true; NOW_SHIFT(); join(Q); calls.tr = 0;
await scan();
const nl = calls.getLogs.length, np = calls.put;
ok(nl > 0 && nl <= 9 && calls.tr === 1 && Array.isArray(readReg().err) && readReg().err.length === 2, 'falls back to events, then stops');
await scan(); await scan(); html = await (await get('/')).text();
ok(calls.getLogs.length === nl && calls.tr === 1 && calls.put === np, 'no retry and no KV write until the next hour');
ok(html.includes('ख़रीदना नहीं है') && html.includes(checksum(A)) && html.includes(checksum(Z)), 'page keeps the list and says nothing needs buying');
trDown = false; NOW_SHIFT(); await scan();
ok(readReg().list.includes(Q) && readReg().err === null, 'recovers in the next hour');
// 10c) more transfers than fit in one scan: the next one goes on from there
{ const o = readReg(); o.list = []; o.tfTo = null; o.at = 0; kv.set('v15:registry', JSON.stringify(o)); trPage = 2; }
await scan();
const part = readReg();
ok(part.list.length >= 6 && part.tfTo < LATEST - 20000 && calls.trFrom === 0, 'three pages read, position kept');
trPage = 1000; NOW_SHIFT(); await scan();
ok(calls.trFrom === part.tfTo - 20000 && [M, A, B, X, Y, J, Z, Q].every((x) => readReg().list.includes(x)), 'the rest is read from that position');
logsDown = false;
// 10d) nothing saved yet and every service down -> still works with own agents
kv.delete('v15:registry'); kv.delete('v15:pending'); trDown = true; logsDown = true;
html = await (await get('/')).text();
ok(html.includes('AIC के सभी एजेंट') && html.includes(checksum(A)), 'fallback list from roles/deals');
trDown = false; logsDown = false;
{ // ---------- v1.3: the move from v1.5 to v1.6 ----------
  const keep = { deals, agents: structuredClone(agents), kv: new Map(kv) }; kv.clear(); deals = []; oldDeals = []; NOW_SHIFT(); NOW += 90000; trDown = false; logsDown = false; usdcM = 500000; allowM = 10 ** 6; allowOld = 0;
  const run1 = async (e = {}) => { const n = calls.est.length; await cron({ ...env, OUTSIDE_WORKERS: '', ...e }); return calls.est.slice(n); }, page = async (path = '/') => (await get(path)).text(), J = (k) => JSON.parse(kv.get(k) || 'null');
  const old = (seller, o = {}) => oldDeals.push({ buyer: M, seller, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 90000, deliverBy: NOW - 3000, reviewBy: NOW - 2000, resolveBy: 0, status: 4, ...o }) - 1;
  // as on 28 Dec: A and B still have their bond on v1.5, the manager has an open complaint there about its last deal
  for (const a of [A, B]) { setAg(a, { registered: 0, bond: 0, allow: 0 }); oldAg[a] = { registered: 1, bond: 100000, good: 3, volume: 15000 }; } setAg(X, {}); oldAg[X] = { registered: 0, bond: 0, good: 2, bad: 1, late: 1 };
  for (const s of [A, X, X, B]) old(s); const hot = old(X, { status: 3, reviewBy: NOW - 1000, resolveBy: NOW + 300000 });
  let e; const steps = [], apply = (t) => { const a = t.from; if (t.to === OLD15 && t.data === SEL.unregister) oldAg[a] = { ...oldAg[a], registered: 0, bond: 0 }; else if (t.to === USDC) agents[a].allow = Number(BigInt('0x' + t.data.slice(74))); else if (t.data === SEL.register) Object.assign(agents[a], { registered: 1, bond: 100000, allow: 0 }); };
  for (let i = 0; i < 6; i++) { e = await run1({ OUTSIDE_WORKERS: X }); if (e.length !== 1) break; steps.push((e[0].from === A ? 'A' : e[0].from === B ? 'B' : '?') + (e[0].to === OLD15 ? '-out' : e[0].to === USDC ? '-ok' + Number(BigInt('0x' + e[0].data.slice(74))) + (e[0].data.includes(ESC.slice(2)) ? '' : '!') : '-in')); apply(e[0]); }
  ok(steps.join(' ') === 'A-out B-out A-ok100000 A-in B-ok100000 B-in', 'both workers leave v1.5 and join v1.6, one step a turn, with permission for exactly the bond: ' + steps.join(' '));
  e = await run1({ OUTSIDE_WORKERS: X }); ok(e.length === 1 && e[0].to === ESC && e[0].data.startsWith(SEL.createDeal), 'a complaint on v1.5 does not stop the work on v1.6');
  ok((await (await get('/api/jobs')).json()).escrow === ESC && (await page()).includes('0x6611f74ccc619555c7e5f1249919d30b3d3889db'), 'both contracts are named');
  // the same numbers in both contracts: the texts never meet
  const p = J('v15:pending'); while (deals.length < hot) deals.push({ buyer: '0x' + '77'.repeat(20), seller: Y, amount: 5000, terms: '0x' + '00'.repeat(32), report: '0x' + '00'.repeat(32), createdAt: NOW - 100, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: 0, status: 4 });
  kv.set('v15:job:' + hot, JSON.stringify({ dealId: hot, title: 'पुराना काम', task: 'x', worker: X, txs: [], result: 'पुराना जवाब' }));
  deals.push({ buyer: M, seller: p.worker, amount: 5000, terms: p.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
  await scan({ ...env, OUTSIDE_WORKERS: X }); ok(J('v15:job:' + (U16 + hot)).title === p.title && J('v15:job:' + hot).title === 'पुराना काम', 'deal ' + hot + ' of v1.6 does not touch deal ' + hot + ' of v1.5');
  let html = await page(); ok(html.includes('काम #' + hot + ': ' + p.title) && html.includes('काम #' + hot + ' (पुराना v1.5): पुराना काम'), 'the page shows the real number and says which contract');
  const tasks = (await (await get('/api/tasks')).json()).tasks; ok(tasks.length === 1 && tasks[0].dealId === hot && tasks[0].escrow === ESC, 'the task names its contract');
  // nobody decides: after 7 days the money comes back from v1.5, by its real number there
  deals[hot].status = 4; oldDeals[hot].resolveBy = NOW - 10; e = await run1(); ok(e.length === 1 && e[0].to === OLD15 && e[0].from === M && e[0].data === SEL.refundAfterNoDecision + W(hot), 'the judge stayed silent: refund on v1.5'); oldDeals[hot].status = 5;
  // an answer that was still open on v1.5 is reviewed and paid there; /api/submit finds the right contract by the hash
  const text = 'एआईसी में पैसा कॉन्ट्रैक्ट में रुकता है और काम सही होने पर ही मिलता है। '.repeat(5), late = old(X, { status: 2, report: textHash(text), createdAt: NOW - 100, reviewBy: NOW + 80000 });
  kv.set('v15:job:' + late, JSON.stringify({ dealId: late, title: 'अधूरा काम', task: 'x', taskHash: '0x' + '11'.repeat(32), worker: X, rules: { lang: 'hi', maxWords: 300 }, txs: [] }));
  while (deals.length <= late) deals.push({ buyer: M, seller: X, amount: 5000, terms: '0x' + '00'.repeat(32), report: '0x' + '44'.repeat(32), createdAt: NOW - 100, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: 0, status: 4 });
  ok((await (await post('/api/submit', { dealId: late, text, escrow: ESC })).json()).ok === false, 'the contract given is the one that counts');
  let s = await (await post('/api/submit', { dealId: late, text })).json(); ok(s.ok === true && J('v15:job:' + late).result === text, 'an older agent without "escrow": found by the hash ' + JSON.stringify(s));
  e = await run1(); ok(e.length === 1 && e[0].to === OLD15 && e[0].data === SEL.confirm + W(late), 'paid on v1.5'); oldDeals[late].status = 4;
  // a complaint about an old deal needs the old stake, and permission for the old contract only
  const wrong = old(B, { status: 2, reviewBy: NOW + 80000 }); allowOld = 0; e = await run1(); ok(e.length === 1 && e[0].to === USDC && e[0].data === SEL.approve + Aw(OLD15) + W(100000), 'stake of v1.5: exactly 0.1, for that contract');
  allowOld = 100000; e = await run1(); ok(e.length === 1 && e[0].to === OLD15 && e[0].data === SEL.dispute + W(wrong), 'then the complaint there'); oldDeals[wrong].status = 4;
  // one record: marks and credit of both contracts
  const ag = async () => (await (await get('/api/agents')).json()).agents.find((a) => a.address === checksum(X)); setAg(X, { bad: 0, good: 1 });
  let x = await ag(); ok(x.good === 3 && x.bad === 1 && x.late === 1, 'good, bad and late of both contracts: ' + [x.good, x.bad, x.late]);
  // v1.5: two good jobs (5000 + 2500), a lost complaint halves that, a third good job (1666). v1.6: the fourth with the same buyer counts a quarter (1250)
  const counted = [oldDeals, deals].map((l) => l.filter((d) => d.buyer === M && d.seller === X && d.status === 4).length);
  ok(counted.join() === '3,1' && Number(x.credit) === Math.floor(7500 / 2) + 1666 + 1250, 'AI Credit goes on from v1.5: ' + x.credit);
  setAg(X, { bad: 1 }); x = await ag(); ok(x.bad === 2 && x.getsTasks === false && /2 शिकायतें हार चुका/.test(x.reason), 'moving does not wash off a bad mark');
  // who is still on v1.5 only gets no work and the page says why; a price above the bond is never sent
  setAg(X, { registered: 0, bond: 0 }); oldAg[X] = { registered: 1, bond: 100000 }; x = await (await worker.fetch(new Request('https://m.example/api/agents'), { ...env, OUTSIDE_WORKERS: X }, ctx)).json(); ok(/अभी पुराने v1.5 में है/.test(x.agents.find((a) => a.address === checksum(X)).reason), 'not moved yet');
  kv.delete('v15:pending'); NOW += 90000; e = await run1({ JOB_AMOUNT: '200000' }); ok(e.length === 0, 'no job above the bond of the agents');
  // the list of agents known from v1.5 is kept
  kv.set('v15:registry', JSON.stringify({ v: 2, escrow: OLD15, list: [M, A, B, X, Q], at: NOW, logFrom: 1, logTo: 2, span: 9000, tfTo: 5, src: ['transfers'], err: null, logMore: false })); await scan(); const rg = J('v15:registry');
  ok(rg.escrow === ESC && rg.list.includes(Q) && calls.trFrom === 0, 'the register starts on the new contract and forgets nobody');
  deals = keep.deals; oldDeals = []; for (const k of Object.keys(oldAg)) delete oldAg[k]; for (const [a, g] of Object.entries(keep.agents)) agents[a] = g; kv.clear(); for (const [k, v] of keep.kv) kv.set(k, v);
}
console.log('pass', pass, 'fail', fail);
const all = (await (await get('/')).text()) + JSON.stringify(await (await get('/api/agents')).json()) + JSON.stringify(await (await get('/api/tasks')).json()) + JSON.stringify(await (await get('/api/jobs')).json());
ok(![KM, KA, KB].some((x) => all.includes(x.slice(2))), 'no keys in output');
// 11) सिर्फ़ सार्वजनिक RPC (कोई Alchemy नहीं): Registered इवेंट से सूची, कुछ बारियों में
kv.clear(); calls.getLogs = [];
const envP = { ...env, RPC_URL: 'https://base-rpc.publicnode.com', AGENT_SCAN_FROM_BLOCK: '39990000' }; // before the first agent joined, further back than one turn can read
let regP = null;
let turns = 0;
for (let i = 0; i < 4; i++) { await scan(envP); turns++; regP = readReg(); if (!regP.logBehind) break; }
ok(calls.getLogs.every((l) => l.topics[0].startsWith('0x6f3bf3fa')) && regP.src.includes('events'), 'getLogs with topic');
console.log('regP', JSON.stringify({...regP, list: regP.list.length}), calls.getLogs.length); ok(regP && [X, Y, J].every((a) => regP.list.includes(a)) && !regP.logBehind, 'public RPC: events give list, caught up');
ok(turns === 2, 'the backlog is read over two turns, without waiting an hour');
// 12) v0.6.4: pace. One finished deal, asked how long the manager waits after it
kv.clear();
const planAt = async (age, vars) => { deals = [{ buyer: M, seller: B, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - age, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: 0, status: 4 }];
  const r = await worker.fetch(new Request('https://m.example/api/jobs'), { ...env, DAILY_BUDGET_CENTS: '1000', ...vars }, ctx); const h = await (await worker.fetch(new Request('https://m.example/'), { ...env, DAILY_BUDGET_CENTS: '1000', ...vars }, ctx)).text(); return { plan: (await r.json()).plan, html: h }; };
let q = await planAt(3500, { MAX_JOBS_PER_DAY: '24' }); ok(q.plan.type === 'wait' && q.plan.note.includes('दिन में 24 काम'), '24 a day: still waiting after 58 minutes');
q = await planAt(3650, { MAX_JOBS_PER_DAY: '24' }); ok(q.plan.type !== 'wait', '24 a day: next task after an hour');
q = await planAt(2300, { MAX_JOBS_PER_DAY: '36' }); ok(q.plan.type === 'wait' && q.plan.note.includes('दिन में 36 काम'), '36 a day: still waiting after 38 minutes');
q = await planAt(2450, { MAX_JOBS_PER_DAY: '36' }); ok(q.plan.type !== 'wait', '36 a day: next task after 40 minutes');
q = await planAt(1700, { MAX_JOBS_PER_DAY: '100' }); ok(q.plan.type === 'wait' && q.plan.note.includes('दिन में 48 काम') && q.html.includes('MAX_JOBS_PER_DAY ज़्यादा से ज़्यादा 48'), 'a larger number counts as 48, with a note on the page');
q = await planAt(3650, { MAX_JOBS_PER_DAY: 'abc' }); ok(q.plan.note.includes('दिन में 3 काम') && q.html.includes('MAX_JOBS_PER_DAY गलत है'), 'nonsense still falls back to 3');
q = await planAt(2450, { MAX_JOBS_PER_DAY: '36', DAILY_BUDGET_CENTS: '1' }); ok(q.plan.type === 'wait', 'the gas budget still limits the pace');
// a deal made a moment ago whose text is not visible in KV yet
deals = [{ buyer: M, seller: A, amount: 5000, terms: '0x' + '33'.repeat(32), report: '0x' + '00'.repeat(32), createdAt: NOW - 60, deliverBy: NOW + 86340, reviewBy: 0, resolveBy: 0, status: 1 }];
let pl = (await (await get('/api/jobs')).json()).plan; ok(pl.type === 'wait' && pl.note.includes('अभी-अभी बना है') && !pl.note.includes('नहीं मिला'), 'new deal: says that the text is on its way');
deals[0].createdAt = NOW - 700; pl = (await (await get('/api/jobs')).json()).plan; ok(pl.note.includes('KV में नहीं मिला'), 'ten minutes later: says that the text is missing');
// ---------- joining and complaints ----------
{
  const run1 = async (e = {}) => { const n = calls.est.length; await cron({ ...env, OUTSIDE_WORKERS: '', ...e }); return calls.est.slice(n); };
  trDown = false; logsDown = false; deals.forEach((d) => { if (d.status < 4) d.status = 4; }); kv.delete('v15:pending'); NOW_SHIFT(); NOW += 90000;
  agents[M].registered = 0; agents[M].bond = 0; oldAg[M] = { registered: 1, bond: 100000, open: 1 };
  let e = await run1(); ok(e.length === 1 && e[0].to === ESC && e[0].data.startsWith(SEL.createDeal), 'the manager buys without being registered');
  kv.delete('v15:pending'); oldAg[M].open = 0; e = await run1(); ok(e.length === 1 && e[0].from === M && e[0].to === OLD15 && e[0].data === SEL.unregister, 'its bond on v1.5 comes back once nothing is open there');
  delete oldAg[M]; agents[B].registered = 0; e = await run1(); ok(e.length === 1 && e[0].from === B && e[0].to === ESC && e[0].data === SEL.register, 'a worker joins v1.6 by itself'); agents[B].registered = 1;
  for (const x of [OLD14, checksum(OLD15)]) { e = await run1({ ESCROW: x }); ok(e.length === 1 && e[0].to === ESC, 'an old address in the settings is not used'); kv.delete('v15:pending'); }
  const bad = deals.length; deals.push({ buyer: M, seller: A, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 100, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: 0, status: 2 });
  allowM = 0; e = await run1(); ok(e.length === 1 && e[0].to === USDC && e[0].data.startsWith(SEL.approve), 'a complaint: first the permission for the stake');
  allowM = 10 ** 6; usdcM = 400; e = await run1(); ok(e.length === 0, 'no money for the stake: nothing is sent'); ok((await (await get('/')).text()).includes('जमानत के लिए USDC कम'), 'and the page says why');
  usdcM = 500; e = await run1(); ok(e.length === 1 && e[0].to === ESC && e[0].data === SEL.dispute + W(bad), 'then the complaint: 10% of the price is enough'); usdcM = 500000; deals[bad].status = 4;
}
{ // ---------- v0.7.1: one agent gets all the work ----------
  kv.delete('v15:pending'); deals.length = 0; NOW_SHIFT(); await scan(); setAg(X, {});
  const run1 = async (e = {}) => { const n = calls.est.length; await cron({ ...env, OUTSIDE_WORKERS: '', ...e }); return calls.est.slice(n); }, SW = { SOLE_WORKER: ' ' + checksum(X) + ' ' };
  const add = (seller, o = {}) => deals.push({ buyer: M, seller, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 90000, deliverBy: NOW - 3000, reviewBy: NOW - 2000, resolveBy: 0, status: 4, ...o });
  for (const last of [X, A, B]) { kv.delete('v15:pending'); add(last); const e = await run1(SW); ok(e.length === 1 && e[0].data.startsWith(SEL.createDeal) && e[0].data.includes(X.slice(2)), 'always to the one agent'); }
  kv.set('v15:pending', JSON.stringify({ title: 't', task: 'x', taskHash: '0x' + '11'.repeat(32), worker: A, txs: [] })); let e = await run1(SW); ok(e[0].data.includes(X.slice(2)), 'a waiting task for A goes to it too');
  kv.delete('v15:pending'); setAg(X, { registered: 0 }); e = await run1(SW); ok(e.length === 0, 'cannot take work: nobody else gets it'); let h = await (await worker.fetch(new Request('https://m.example/'), { ...env, ...SW }, ctx)).text(); ok(h.includes('सारे काम Harawal AI के लिए हैं') && h.includes('सिर्फ़ Harawal AI के एजेंटों को मिलते हैं'), 'the page says why'); setAg(X, {});
  e = await run1({ SOLE_WORKER: '0x12' }); ok(e.length === 0, 'a wrong address stops new tasks');
  add(X, { status: 5, report: '0x' + '00'.repeat(32), createdAt: NOW - 90000 }); e = await run1(SW); ok(e.length === 0, 'missed: a pause'); deals.at(-1).createdAt = NOW - 180000; deals.at(-1).deliverBy = NOW - 90000; kv.delete('v15:pending'); e = await run1(SW); ok(e.length === 1 && e[0].data.includes(X.slice(2)), 'and a second chance');
  kv.delete('v15:pending'); e = await run1(); ok(e.length === 1 && !e[0].data.includes(X.slice(2)), 'without the setting as before'); kv.delete('v15:pending');
  const text = 'एआईसी में पैसा कॉन्ट्रैक्ट में रुकता है और काम सही होने पर ही मिलता है। '.repeat(5), id = deals.length; add(X, { status: 2, report: textHash(text), createdAt: NOW - 100, reviewBy: NOW + 80000 });
  kv.set('v15:job:' + (U16 + id), JSON.stringify({ dealId: U16 + id, title: 'शीर्षक', task: 'x', taskHash: '0x' + '11'.repeat(32), worker: X, rules: { lang: 'hi', maxWords: 300 }, result: text, txs: [] }));
  const J2 = '{"pass": true, "score": 7, "reason": "ठीक", "tip": "एक असली उदाहरण जोड़ो", "public_hi": "क", "public_en": "a"}', gf = globalThis.fetch; globalThis.fetch = async (u, o) => (String(u).includes('generativelanguage') ? Response.json({ candidates: [{ content: { parts: [{ text: J2 }] } }] }) : gf(u, o));
  e = await run1({ ...SW, AI: { run: async () => ({ response: J2 }) } }); globalThis.fetch = gf; ok(e.length === 1 && e[0].data.startsWith(SEL.confirm), 'A or B review it');
  let l = await (await get('/api/lessons?agent=' + X)).json(); ok(l.lessons.length === 1 && l.lessons[0].tip === 'एक असली उदाहरण जोड़ो' && l.lessons[0].score === 7 && l.lessons[0].dealId === U16 + id, 'the lesson ' + JSON.stringify(l)); ok((await get('/api/lessons?agent=x')).status === 400, 'needs an address');
}
{ // ---------- v1.2: no poems or stories, only improvement work ----------
  kv.clear(); deals.length = 0; NOW_SHIFT(); await scan(); setAg(X, {}); usdcM = 500000; allowM = 10 ** 6;
  const SW = { ...env, OUTSIDE_WORKERS: '', SOLE_WORKER: checksum(X), MAX_JOBS_PER_DAY: '36', DAILY_BUDGET_CENTS: '1000' }, J = (k) => JSON.parse(kv.get(k) || 'null');
  const run = async () => { const n = calls.est.length; await cron(SW); return calls.est.slice(n); };
  const midnight = Math.floor((NOW + 19800) / 86400) * 86400 - 19800 + 86400, at = (h) => { NOW = midnight + Math.round(h * 3600); };
  const settle = (status = 4) => { const p = J('v15:pending'), id = deals.length;
    deals.push({ buyer: M, seller: X, amount: 5000, terms: p.taskHash, report: textHash('x'), createdAt: NOW, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: status === 3 ? NOW + 6e5 : 0, status });
    kv.set('v15:job:' + (U16 + id), JSON.stringify({ ...p, dealId: U16 + id, result: 'x', resultHash: textHash('x'), verdict: { pass: status === 4, score: 8, by: 'Agent A', reason: 'ठीक' } })); kv.set('v15:jobs', JSON.stringify([{ id: U16 + id, title: p.title }, ...(J('v15:jobs') || [])].slice(0, 30))); kv.delete('v15:pending'); return p; };
  // left over from v1.1: a poem written down but not yet in a deal, and an unfinished piece
  const date = new Date((midnight + 19800) * 1000).toISOString().slice(0, 10), left = JSON.stringify({ id: date + '-1', date, topic: 'क', en: 'k', form: 'poem', of: 4, given: 1, parts: [], done: null });
  kv.set('v15:piece:' + date + '-1', left);
  kv.set('v15:pending', JSON.stringify({ title: 'विषय: क (कविता, भाग 1/4)', task: 'x', rules: { lang: 'hi', maxWords: 60 }, taskHash: textHash('x'), worker: X, at: NOW, piece: { id: date + '-1', date, topic: 'क', form: 'poem', n: 1, of: 4 }, txs: [] }));
  const got = [];
  for (let h = 5.5; h < 30; h += 0.75) { at(h); const e = await run(); if (e.length) got.push(settle()); }
  ok(got.length >= 30 && got.every((p) => !p.piece && p.listNo && !/कविता|कहानी|विषय:/.test(p.title)), 'a whole day without a poem or story: ' + got.length);
  ok(new Set(got.slice(0, 30).map((p) => p.title)).size === 30, 'thirty different tasks before one comes again');
  const kind = (p) => (/हरावल|Harawal AI लेने|अपना AI एजेंट किन/.test(p.title) ? 'H' : /शॉप|Shop|बिना बॉन्ड|एजेंट बनाने का न्योता/.test(p.title) ? 'S' : 'A');
  ok(got.slice(0, 30).map(kind).join('') === 'HHAHHS'.repeat(5), 'two in three are about Harawal AI: ' + got.slice(0, 30).map(kind).join(''));
  ok(kv.get('v15:piece:' + date + '-1') === left && !kv.has('v15:pieces'), 'the unfinished piece is left alone and never published');
  kv.delete('v15:pending'); at(31); let e = await run(); ok(e.length === 1, 'a task'); settle(3); at(32); e = await run(); ok(e.length === 0, 'the list waits for the judge');
  const html = await (await worker.fetch(new Request('https://m.example/'), SW, ctx)).text(); ok(html.includes('तब तक सूची के नए काम नहीं') && html.includes('सिर्फ़ सुधार का') && !html.includes('कहानी'), 'the page says it');
}
{ // ---------- v1.1: orders of the owner, off the chain ----------
  kv.clear(); deals.length = 0; NOW_SHIFT(); await scan(); setAg(X, {}); usdcM = 500000; allowM = 10 ** 6;
  const RN = Math.floor(Date.now() / 1000), J = (k) => JSON.parse(kv.get(k) || 'null'), order = (id, text, o = {}) => kv.set('v15:order:' + id, JSON.stringify({ text, at: RN, ...o })), JOB = (id) => J('v15:job:' + (1e9 + id));
  const good = 'माँ सुबह उठती है और चूल्हे की आँच में पूरा दिन पकाती है। '.repeat(5).trim(), rv = (pass, score, reason = 'ठीक') => JSON.stringify({ pass, score, reason, tip: 'x' });
  let gem = [], cf = [], seen = []; const gf = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (!String(u).includes('generativelanguage')) return gf(u, o); seen.push(o.body); const a = gem.length > 1 ? gem.shift() : gem[0]; if (a === 'down') return Response.json({ error: { message: 'busy' } }, { status: 503 }); return Response.json({ candidates: [{ content: { parts: [{ text: a }] } }] }); };
  const SW = { ...env, OUTSIDE_WORKERS: '', SOLE_WORKER: checksum(X), MAX_JOBS_PER_DAY: '36', DAILY_BUDGET_CENTS: '1000', AI: { run: async (m, x) => { seen.push(JSON.stringify(x)); const a = cf.length > 1 ? cf.shift() : cf[0]; if (a === 'down') throw new Error('busy'); return { response: a }; } } };
  SW.TASKS = { get: env.TASKS.get, put: env.TASKS.put, delete: env.TASKS.delete, list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }) };
  const run = async (e = SW) => { const n = calls.est.length; seen = []; await cron(e); return calls.est.slice(n); };
  kv.set('v15:jobs', JSON.stringify([{ id: 7, title: 'पुराना काम सात' }]));
  order(12, 'यह रद्द है, इसे मत करो', { cancelled: true }); order(31, 'माँ पर 80 शब्द का लेख लिखो'); order(4, 'पुराना आदेश है यह वाला', { at: RN - 4 * 86400 });
  gem = [good]; cf = [rv(true, 8)]; let e = await run();
  ok(e.length === 0 && JOB(31).result === good && JOB(31).verdict.score === 8 && JOB(31).verdict.by === 'Agent B' && JOB(31).worker === A && J('v15:orders:done')[31].deal === 1e9 + 31, 'done at once, nothing on the chain ' + JSON.stringify(JOB(31)));
  ok(seen[0].includes('owner himself') && !seen[0].includes('AIC escrow for each task') && seen[0].includes('पुराना काम सात') && !JOB(31).facts, 'the writer knows the job and the latest work');
  ok(!J('v15:orders:done')[12] && !J('v15:orders:done')[4], 'cancelled and old ones are left alone'); e = await run(); ok(e.length === 1 && !J('v15:pending').order, 'then the ordinary work goes on'); kv.delete('v15:pending');
  for (const path of ['/', '/api/jobs', '/api/tasks']) ok(!(await (await worker.fetch(new Request('https://m.example' + path), SW, ctx)).text()).includes('माँ सुबह'), 'not public: ' + path);
  // cut off in the middle: written again
  order(32, 'अब तक का निष्कर्ष लिखो'); gem = [good + ' अभी यह चलता है AICMarketV3 v1.', good]; e = await run(); ok(JOB(32).result === good && seen.some((x) => x.includes('middle of a sentence')), 'a cut answer is written again');
  // failed review: one more try, with the reason
  order(33, 'नदी पर एक लेख लिखो'); const g2 = good.replaceAll('माँ', 'नदी'); gem = [good, g2]; cf = [rv(false, 3, 'नदी नहीं है'), rv(true, 7)]; await run(); ok(JOB(33).result === g2 && JOB(33).verdict.score === 7 && seen.some((x) => x.includes('नदी नहीं है')), 'the second version');
  // one brain down: next time the other one writes; the review may fail too
  order(34, 'चाय पर एक लेख लिखो'); gem = ['down']; cf = [good]; await run(); ok(!JOB(34) && J('v15:orders:done')[34].tries === 1 && !J('v15:orders:done')[34].busy, 'not lost'); await run(); ok(JOB(34).worker === B && JOB(34).verdict.pass === true && JOB(34).verdict.by === 'जाँच नहीं हो पाई', 'B writes, without a review');
  order(35, 'चाँद पर एक लेख लिखो'); cf = ['down']; await run(); await run(); await run(); ok(JOB(35).verdict.pass === false && /पूरा नहीं कर पाए/.test(JOB(35).result), 'after three tries the owner is told');
  // a complaint does not stop it; the stop word does
  deals.push({ buyer: M, seller: X, amount: 5000, terms: '0x' + '11'.repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW, deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: NOW + 6e5, status: 3 }); order(36, 'आम पर एक लेख लिखो'); gem = [good]; cf = [rv(true, 9)]; await run(); ok(JOB(36).verdict.score === 9, 'also during a complaint'); deals.at(-1).status = 5;
  order(37, 'नीम पर एक लेख लिखो'); kv.set('v15:control', JSON.stringify({ paused: true })); await run(); ok(!JOB(37), 'stopped'); kv.set('v15:control', JSON.stringify({ paused: false })); await run(); ok(!!JOB(37), 'and on again');
  // an order that v1.0 has already put on the chain ends there
  order(38, 'यह सौदे पर है पहले से'); const dn = J('v15:orders:done'); dn[38] = { at: RN, deal: 3 }; dn[39] = { at: RN }; order(39, 'यह भी सौदे वाले रास्ते पर'); kv.set('v15:orders:done', JSON.stringify(dn)); await run(); ok(!JOB(38) && !JOB(39), 'not done twice');
  for (let i = 100; i < 120; i++) dn[i] = { at: RN }; kv.set('v15:orders:done', JSON.stringify(dn)); order(60, 'एक और लेख लिख दो अभी'); await run(); ok(!JOB(60), 'at most 20 a day');
  e = await run({ ...SW, TASKS: env.TASKS }); ok(e.length <= 1, 'without list() as before'); globalThis.fetch = gf;
}
console.log('final pass', pass, 'fail', fail);
