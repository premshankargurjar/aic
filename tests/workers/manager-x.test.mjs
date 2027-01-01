import worker, { addressOf, parseKey, textHash, checksum, SEL, xTask, xCheck, X_TOPICS, X_ANGLES } from './.build/manager.mjs';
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
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof gemOut === 'function' ? gemOut(JSON.parse(opt.body)) : gemOut }] } }] }), { status: 200 });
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
const env = { MANAGER_KEY: KM, AGENT_A_KEY: KA, AGENT_B_KEY: KB, GEMINI_KEY: 'g', RPC_URL: 'https://base-mainnet.g.alchemy.com/v2/TESTKEY', MAX_JOBS_PER_DAY: '24', DAILY_BUDGET_CENTS: '24',
  TASKS: { get: async (x) => (kv.has(x) ? kv.get(x) : null), put: async (x, v) => { calls.put = (calls.put || 0) + 1; kv.set(x, v); }, delete: async (x) => { kv.delete(x); } },
  AI: { run: async (m, o) => { cfAsked.push(JSON.stringify(o)); return { response: cfOut }; } } };
let gemOut = '{"pass": true, "score": 8, "reason": "ठीक है"}', cfOut = '{"pass": true, "score": 8, "reason": "ठीक है", "tip": "और सरल लिखो"}'; const cfAsked = [];
globalThis.setTimeout = ((orig) => (fn, ms) => orig(fn, 0))(setTimeout);
const ctx = { waitUntil: (p) => p };
const get = (path) => worker.fetch(new Request('https://m.example' + path), env, ctx);
// one turn of the manager on its Cron Trigger; scan() is the same with new jobs switched off
const cron = async (e = env) => { const ps = []; await worker.scheduled({ cron: '*/5 * * * *', scheduledTime: NOW * 1000 }, e, { waitUntil: (p) => ps.push(p) }); await Promise.all(ps); };
const scan = (e = env) => cron({ ...e, MAX_JOBS_PER_DAY: '0' });
const readReg = () => JSON.parse(kv.get('v15:registry') || 'null');
const post = (path, body) => worker.fetch(new Request('https://m.example' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env, ctx);

// ================= v1.7: posts for X =================
const run = async () => (await worker.fetch(new Request('https://m.example/run', { method: 'POST' }), env, ctx)).text();
const lastEst = () => calls.est[calls.est.length - 1];
// --- the topics and the task ---
ok(X_TOPICS.length === 19 && new Set(X_TOPICS.map((t) => t.key)).size === 19 && X_TOPICS.every((t) => ['flow', 'credit', 'bond', 'shop', 'live'].includes(t.art) && /\bAIC\b/.test(t.facts)), '19 topics, each with a photo and facts about AIC');
for (const [i, t] of X_TOPICS.entries()) { const first = t.facts.split(/(?<=\.)\s/)[0], c = xCheck(first.length < 80 ? t.facts.slice(0, 200) : first, i); ok(!c.problems.some((x) => /promises|number/.test(x)), 'the facts of "' + t.key + '" pass their own check: ' + c.problems.join('; ')); }
let t0 = xTask(0), t19 = xTask(19), t5 = xTask(5);
ok(t0.x.n === 0 && t0.x.a === 0 && t0.x.art === 'flow' && t0.lang === 'en' && t0.maxWords === 45 && t0.task.includes(X_TOPICS[0].facts) && /Test mode\. Not audited\./.test(t0.task), 'the first task');
ok(t19.x.n === 0 && t19.x.a === 1 && t19.task.includes(X_ANGLES[1]) && t19.task !== t0.task && t5.x.n === 5 && t5.title.endsWith(X_TOPICS[5].title), 'after 19 topics the same topic comes in another style');
ok(!/signal/i.test(X_TOPICS.map((t) => t.facts + t.title).join(' ')), 'no topic sells the signals');
// --- the check by code ---
const GOOD = 'In plain x402 the money goes straight to the seller. AIC puts a contract on Base in between, so a buyer who gets wrong data has a way to get it back.';
let c = xCheck(GOOD, 1); ok(c.ok && c.body === GOOD, 'a good post passes: ' + c.problems.join('; '));
c = xCheck('  "' + GOOD + '"\n', 1); ok(c.ok && c.body === GOOD, 'quotes and line breaks around it are taken off');
ok(!xCheck('AIC is a trust layer.', 0).ok, 'too short');
const LONG = GOOD + ' It is a small experiment that anyone can read on GitHub, and the code is open for all who want to look at how the deal is written down.';
c = xCheck(LONG, 1); ok(c.ok && c.body === GOOD, 'too long: cut back to whole sentences: ' + c.body.length);
ok(!xCheck('AIC ' + 'is a very long word salad without any full stop '.repeat(6), 1).ok, 'too long and nothing to cut: fails');
for (const [bad, why] of [[GOOD + ' https://x.com/a', 'a link'], [GOOD + ' #x402', 'a hashtag'], [GOOD + ' @base', 'a name'], [GOOD + ' 🚀', 'an emoji'], [GOOD + ' भरोसा', 'Hindi'], [GOOD.replace(/AIC/g, 'Our tool'), 'no AIC'],
  [GOOD + ' It is guaranteed.', 'a promise'], [GOOD + ' Pure profit.', 'profit'], [GOOD + ' It is safe.', 'safe'], [GOOD + ' Fully audited.', 'audited'], [GOOD + ' Used by 5000 agents.', 'an invented number'], [GOOD + ' Fees are 2%.', 'another number']]) ok(!xCheck(bad, 1).ok, 'not allowed: ' + why);
ok(xCheck(GOOD.replace('AIC', 'AI Credit'), 1).ok && xCheck(GOOD.replace('AIC', 'ai credit'), 1).ok, 'the full name AI Credit is as good as AIC');
ok(xCheck(GOOD + ' Not audited yet.', 1).ok && xCheck(GOOD + ' It has not been audited.', 1).ok && xCheck(GOOD + ' Still unaudited.', 1).ok, 'saying that it is not audited is fine');
ok(xCheck('An AIC buyer who gets wrong data can complain within 1 day, with a stake of 10% of the price. The judge has 7 days to decide.', 6).ok && !xCheck('An AIC buyer who gets wrong data can complain within 2 days, with a stake of 10% of the price. The judge has 7 days.', 6).ok, 'numbers of the facts pass, others do not');
// --- a whole round: Manager -> Agent A writes -> code and Agent B check -> the post is kept for the owner ---
kv.clear(); deals = []; calls.est = []; delete env.OUTSIDE_WORKERS; NOW += 400000; LATEST += 2000000;
for (let i = 0; i < 6; i++) deals.push({ buyer: M, seller: B, amount: 1000, terms: '0x' + (30 + i).toString(16).repeat(32), report: '0x' + '22'.repeat(32), createdAt: NOW - 2400 * (6 - i), deliverBy: NOW + 80000, reviewBy: NOW + 80000, resolveBy: 0, status: 4 }); // jobs of the old kind, minutes ago
await scan(); let html2 = await run();
let pend2 = JSON.parse(kv.get('v15:pending') || 'null');
ok(pend2 && pend2.x && pend2.x.n === 0 && pend2.rules.lang === 'en' && lastEst().data.startsWith(SEL.createDeal), 'the first post is ordered at once, the older jobs do not hold it back: ' + html2.slice(0, 0));
deals.push({ buyer: M, seller: pend2.worker, amount: 1000, terms: pend2.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW - 30, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
const id1 = U16 + deals.length - 1, own = [A, B].includes(pend2.worker);
ok(own, 'the job went to an own worker: ' + pend2.worker);
gemOut = GOOD; cfOut = GOOD; NOW += 700; await cron(); await cron();
let job1 = JSON.parse(kv.get('v15:job:' + id1) || 'null');
ok(job1 && job1.x && job1.result === GOOD && lastEst().data.startsWith(SEL.deliver), 'the agent wrote the post and delivers its hash');
let tk = await (await get('/api/tasks')).json(); ok(tk.tasks.length === 1 && tk.tasks[0].kind === 'order' && tk.tasks[0].rules.language === 'en' && tk.tasks[0].termsMatch, 'the open task as other agents see it');
Object.assign(deals[deals.length - 1], { status: 2, report: job1.resultHash, reviewBy: NOW + 86000 });
gemOut = cfOut = '{"pass": true, "score": 8, "reason": "तथ्यों से मेल खाती है", "tip": "पहला वाक्य छोटा रखो"}'; const asked0 = cfAsked.length; let gemAsked = 0; const keep = gemOut; gemOut = (b) => { gemAsked++; return keep; };
await cron();
job1 = JSON.parse(kv.get('v15:job:' + id1)); let xp = JSON.parse(kv.get('v15:xposts') || '[]');
ok(job1.verdict && job1.verdict.pass && job1.verdict.score === 8 && job1.verdict.x === GOOD && /X के लिए AIC पर/.test(job1.verdict.pub.hi) && /wrote a post for X about AIC/.test(job1.verdict.pub.en), 'passed: ' + JSON.stringify(job1.verdict).slice(0, 200));
ok(xp.length === 1 && xp[0].deal === id1 && xp[0].body === GOOD && xp[0].art === 'flow' && xp[0].n === 0 && xp[0].score === 8 && xp[0].topic === 'What AIC is', 'the post is kept for the owner: ' + JSON.stringify(xp));
ok(gemAsked + cfAsked.length - asked0 === 1, 'one AI call for the check');
await cron(); ok(lastEst().data.startsWith(SEL.confirm), 'the Manager pays');
deals[deals.length - 1].status = 4;
html2 = await (await get('/')).text(); ok(html2.includes('X के लिए पोस्ट') && html2.includes(GOOD.slice(0, 60)) && html2.includes('aic-manager-1.7.1'), 'the page shows the post');
// four a day
const n0 = calls.est.length; await cron(); ok(calls.est.length === n0 && !kv.has('v15:pending'), 'no second post right after the first');
html2 = await (await get('/')).text(); ok(/दिन में 8 काम/.test(html2), 'the page says eight a day');
NOW += 7200; LATEST += 36000; await cron(); ok(!kv.has('v15:pending'), 'two hours later: not yet');
NOW += 3700; LATEST += 18000; await cron(); let pend3 = JSON.parse(kv.get('v15:pending') || 'null');
ok(pend3 && pend3.x.n === 1 && pend3.title.endsWith(X_TOPICS[1].title), 'three hours after the first, the next topic: ' + (pend3 && pend3.title));
// a post with an invented number: no payment by the Manager, no complaint, nothing for the owner
deals.push({ buyer: M, seller: pend3.worker, amount: 1000, terms: pend3.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW - 30, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
const id2 = U16 + deals.length - 1, BAD = GOOD + ' Already used by 5000 agents.';
gemOut = BAD; cfOut = BAD; NOW += 700; await cron(); await cron();
let job2 = JSON.parse(kv.get('v15:job:' + id2)); ok(job2.result === BAD, 'written');
Object.assign(deals[deals.length - 1], { status: 2, report: job2.resultHash, reviewBy: NOW + 86000 });
gemOut = cfOut = '{"pass": true, "score": 9, "reason": "ok", "tip": "ok"}'; const a1 = cfAsked.length, e1 = calls.est.length; await cron(); await cron();
job2 = JSON.parse(kv.get('v15:job:' + id2));
ok(job2.verdict && !job2.verdict.pass && job2.verdict.soft && job2.verdict.by === 'कोड' && /5000/.test(job2.verdict.reason) && cfAsked.length === a1, 'code fails it, no AI is asked: ' + JSON.stringify(job2.verdict).slice(0, 160));
ok(JSON.parse(kv.get('v15:xposts')).length === 1 && !calls.est.slice(e1).some((x) => x.data.startsWith(SEL.dispute) || x.data.startsWith(SEL.confirm)), 'nothing goes to the owner, no complaint, no payment by the Manager');
html2 = await (await get('/')).text(); ok(html2.includes('जाँच में फ़ेल; शिकायत नहीं, पैसा समय निकलने पर') , 'the page says what happened, not "check pending"');
// the other AI does not pass it
NOW += 21700; LATEST += 100000; await cron(); const pend4 = JSON.parse(kv.get('v15:pending')); ok(pend4.x.n === 2, 'the failed one does not stop the next');
deals.push({ buyer: M, seller: pend4.worker, amount: 1000, terms: pend4.taskHash, report: '0x' + '00'.repeat(32), createdAt: NOW - 30, deliverBy: NOW + 86000, reviewBy: 0, resolveBy: 0, status: 1 });
const id3 = U16 + deals.length - 1, G3 = 'In AIC the USDC of a buyer waits in a contract on Base, not with the seller. The seller is paid when the buyer says yes, or after 1 day without a complaint.';
gemOut = G3; cfOut = G3; NOW += 700; await cron(); await cron(); let job3 = JSON.parse(kv.get('v15:job:' + id3));
Object.assign(deals[deals.length - 1], { status: 2, report: job3.resultHash, reviewBy: NOW + 86000 });
gemOut = cfOut = '{"pass": true, "score": 6, "reason": "दूसरा वाक्य साफ़ नहीं", "tip": "सरल लिखो"}'; await cron(); await cron(); job3 = JSON.parse(kv.get('v15:job:' + id3));
ok(job3.verdict && !job3.verdict.pass && job3.verdict.soft && job3.verdict.score === 6 && JSON.parse(kv.get('v15:xposts')).length === 1, 'a score below 7 is not enough: ' + JSON.stringify(job3.verdict).slice(0, 120));
// the old kinds of work are still there
kv.delete('v15:pending'); NOW += 90000; LATEST += 400000; deals.forEach((d) => { d.status = 4; });
await cron({ ...env, WORK_ON: 'signals', MAX_JOBS_PER_DAY: '24' }); let ps = JSON.parse(kv.get('v15:pending') || 'null'); ok(ps && ps.sig && !ps.x, 'WORK_ON = signals: a rule job again');
await cron(); ps = JSON.parse(kv.get('v15:pending') || 'null'); ok(ps && ps.x && !ps.sig, 'back to posts: the waiting rule job is dropped');
console.log('manager-x: pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
