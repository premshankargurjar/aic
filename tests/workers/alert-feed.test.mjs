// Tests for the v0.3 updates of workers/alert (aic-alert): every deal, jury opinions, new agents, low balances, a
// stopped manager and the nightly summary. A fake chain, a fake KV and a fake Telegram; no network. From the repo root:
//   node tests/workers/prepare.mjs && node tests/workers/alert-feed.test.mjs        (SHOW=1 prints every message)
import worker, { SEL, CREDIT_SEL } from './.build/alert.mjs';
import { aiCredit } from '../../credit/ai-credit.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const SHOP = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48', AGA = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', AGB = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f';
const MGR = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153', JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0', OWNER = '0xd9411652322375dde69db8b5e38e62da1758f886';
const BUYER = '0x' + 'be'.repeat(20), OUT = '0x' + '77'.repeat(20), NEWA = '0x' + 'ab'.repeat(20);
const V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', ESC = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U = 1600000, MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const TOKEN = '123456789:' + 'A'.repeat(35); // made up, so secret scanners do not mistake it for a real token
const W = (x) => BigInt(x).toString(16).padStart(64, '0');
const A = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => '0x' + W(32) + W(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
const at = (iso) => Date.parse(iso + '+05:30') / 1000;
let NOW = at('2026-12-21T22:40:00');
Date.now = () => NOW * 1000;
globalThis.setTimeout = ((orig) => (fn) => orig(fn, 0))(setTimeout);
const M = 60, H = 3600, D = 86400;
let deals = [], old = [], oldPeople = {}, tg = [], tgDown = false, kvDown = false, liveDown = false, scoreDown = false, owner = OWNER, arbiter = JUDGE, paused = 0;
const rec = () => ({ reg: 1, bond: 100000, credit: 0, good: 0, bad: 0 });
let people = { [SHOP]: rec(), [AGA]: { ...rec(), credit: 750, good: 2, bad: 1 }, [AGB]: { ...rec(), credit: 1917, good: 21 }, [MGR]: rec() };
let ethOf = { [MGR]: 1208820199351438n, [AGA]: 693476258553501n, [AGB]: 692782569814588n, [SHOP]: 2161907412903348n };
let usdcOf = { [MGR]: 1680000n, [AGA]: 822000n, [AGB]: 1118000n, [SHOP]: 39527188n };
const mk = (seller, buyer, status, o = {}) => ({ buyer, seller, amount: 5000, createdAt: NOW, deliverBy: NOW + D, reviewBy: status >= 2 ? NOW + D : 0, resolveBy: 0, status, ...o });
const dealHex = (d) => '0x' + A(d.buyer) + A(d.seller) + W(d.amount) + '11'.repeat(32) + '22'.repeat(32) + W(d.createdAt) + W(d.deliverBy) + W(d.reviewBy) + W(d.resolveBy) + W(D) + W(7 * D) + W(d.status);
function ethCall(to, data) {
  const sel = data.slice(0, 10), arg = data.slice(10), addr = '0x' + arg.slice(24, 64);
  if (to.toLowerCase() === MC && sel === SEL.getEthBalance) return '0x' + W(ethOf[addr] || 0n);
  if (to.toLowerCase() === USDC && sel === SEL.balanceOf) return '0x' + W(usdcOf[addr] || 0n);
  if (to.toLowerCase() === MC) {
    const w = (p) => BigInt('0x' + arg.slice(p * 2, p * 2 + 64));
    const arr = Number(w(0)), n = Number(w(arr)), base = arr + 32, outs = [];
    for (let i = 0; i < n; i++) {
      const t = base + Number(w(base + i * 32)), tgt = '0x' + arg.slice(t * 2 + 24, t * 2 + 64), off = t + Number(w(t + 64)), len = Number(w(off));
      outs.push(ethCall(tgt, '0x' + arg.slice((off + 32) * 2, (off + 32 + len) * 2)).slice(2));
    }
    let head = '', body = '', off = n * 32;
    for (const o of outs) { const L = o.length / 2, t = W(1) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); head += W(off); body += t; off += t.length / 2; }
    return '0x' + W(32) + W(n) + head + body;
  }
  const list = { [ESC]: deals, [V15]: old }[to.toLowerCase()];
  if (!list) throw new Error('unknown target ' + to);
  if (sel === SEL.VERSION) return strEnc(list === deals ? 'AICMarketV3-1.6' : 'AICMarketV3-1.5');
  if (sel === SEL.dealsCount) return '0x' + W(list.length);
  if (sel === SEL.deals) return dealHex(list[Number(BigInt('0x' + arg))]);
  if (sel === SEL.dealArbiter) return '0x' + A(JUDGE);
  if (sel === CREDIT_SEL.pairDeals) { if (scoreDown) throw new Error('down'); const s = '0x' + arg.slice(88, 128); return '0x' + W(list.filter((d) => d.buyer === addr && d.seller === s && d.status === 4 && !d.resolveBy).length); }
  if (liveDown) throw new Error('down');
  if (sel === SEL.bondAmount) return '0x' + W(100000);
  if (sel === SEL.owner) return '0x' + A(owner);
  if (sel === SEL.arbiter) return '0x' + A(arbiter);
  if (sel === SEL.paused) return '0x' + W(paused);
  if (sel === SEL.agents) { const p = (list === deals ? people : oldPeople)[addr] || { reg: 0, bond: 0, credit: 0, good: 0, bad: 0 }; return '0x' + W(p.reg) + W(p.bond) + W(p.credit) + W(0) + W(p.good) + W(p.bad) + W(0) + W(0) + W(0); }
  throw new Error('unknown call ' + sel);
}
let fetches = 0;
globalThis.fetch = async (url, opt) => {
  url = String(url); fetches++;
  const b = opt && opt.body ? JSON.parse(opt.body) : {};
  if (url.includes('api.telegram.org')) {
    if (url.endsWith('/getWebhookInfo')) return Response.json({ ok: true, result: { url: 'https://used.example/' } });
    if (tgDown) return new Response(JSON.stringify({ ok: false, description: 'down' }), { status: 500 });
    tg.push({ text: b.text, quiet: b.disable_notification === true });
    if (process.env.SHOW) console.log('\n' + (b.disable_notification ? '[बिना आवाज़] ' : '[आवाज़] ') + new Date((NOW + 19800) * 1000).toISOString().slice(5, 16) + '\n' + b.text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (b.method === 'eth_call') return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: ethCall(b.params[0].to, b.params[0].data) }));
  throw new Error('unexpected fetch ' + url);
};
const kv = new Map(), tasks = new Map(); let puts = 0, taskPuts = 0;
const env = {
  TELEGRAM_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '4242', SALE_CONTRACT: 'off', UPDATES: 'all',
  STATE: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { if (kvDown) throw new Error('KV put() limit exceeded for the day.'); puts++; kv.set(k, v); } },
  TASKS: { get: async (k) => (tasks.has(k) ? tasks.get(k) : null), put: async () => { taskPuts++; } },
};
const state = () => JSON.parse(kv.get('state'));
const cron = async (e = env) => { tg = []; fetches = 0; let p; await worker.scheduled({}, e, { waitUntil: (x) => { p = x; } }); await p; for (const m of tg) if (m.text.length > 4000) ok(false, 'message too long: ' + m.text.length); return tg; };
const next = async (sec = 900, e = env) => { NOW += sec; return cron(e); };
const page = async (path = '/', e = env) => (await worker.fetch(new Request('https://a.example' + path), e, {})).text();
// AI Credit 2 of the fake chain, worked out apart from the worker
const shown = (a) => { const x = aiCredit([...old.map((d, id) => ({ ...d, id, disputed: !!d.resolveBy })), ...deals.map((d, id) => ({ ...d, id: U + id, disputed: !!d.resolveBy }))], { roots: [MGR] }).get(a); return ((x ? x.credit : 0) / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); };
const job = (id, title, score, extra = {}) => tasks.set('v15:job:' + (U + id), JSON.stringify({ dealId: U + id, title, task: 'x', verdict: score == null ? null : { pass: score >= 6, score, reason: 'ठीक', by: 'Agent B' }, ...extra }));
const LOGS = [];
console.log = ((orig) => (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"worker"')) { LOGS.push(a[0]); return; } orig(...a); })(console.log);
tasks.set('v15:registry', JSON.stringify({ v: 2, list: [MGR, AGB, SHOP, AGA, BUYER] })); // BUYER only bought, it is not registered
tasks.set('judge15:index', JSON.stringify([{ id: U + 22, kind: 'dispute', at: NOW - H, opinion: 'seller', proof: 'jury', good: 12, total: 12, unclear: false }]));

// 1) upgrade from a v0.2 state: one hello, nothing about old deals, balances shown
for (let i = 0; i < 25; i++) deals.push(mk(i % 2 ? AGA : AGB, MGR, 4, { createdAt: NOW - 2 * D + i * 60, deliverBy: NOW - D }));
deals[24].createdAt = NOW - 44 * M;
deals.push(mk(OUT, BUYER, 1, { createdAt: NOW - H })); // #25 open before the upgrade
kv.set('state', JSON.stringify({ v: 1, escrow: '0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391', scanFrom: 24, disputes: {}, sales: {}, saleFrom: 24, tgChat: null, lastRun: null, lastCron: NOW - 900, savedAt: 0, testAt: 0, runAt: 0 }));
let html = await page();
ok(tg.length === 0 && !state().feed && html.includes('सारे अपडेट चालू') && html.includes('KV: TASKS) जुड़ी है'), 'page only looks; setup shows the updates');
let m = await cron();
ok(m.length === 1 && !m[0].quiet && /सारे अपडेट अब यहाँ/.test(m[0].text) && m[0].text.includes('Manager: 1.68 USDC, 0.001208 ETH') && m[0].text.includes('Account 1: 39.527 USDC'), 'one hello with balances: ' + JSON.stringify(m));
ok(state().feed.score === null && state().feed.next === U + 26 && state().feed.nextOld === 0 && state().feed.open[U + 25] === 1 && state().feed.jury.length === 1 && state().feed.agents.length === 4 && !state().feed.agents.includes(BUYER), 'baseline: ' + JSON.stringify(state().feed));
ok((await next()).length === 0, 'nothing new, no message');
let before = puts; await next(); ok(puts === before, 'nothing new, no KV write');

// 2) a job is given, answered, passed
job(26, 'बिजली बचाने के तरीके');
deals.push(mk(AGA, MGR, 1)); m = await next();
ok(m.length === 1 && m[0].quiet && m[0].text === '🔄 AIC अपडेट\n🆕 काम 26 "बिजली बचाने के तरीके" Agent A को मिला', 'new job: ' + JSON.stringify(m));
ok((await next()).length === 0, 'new job told once');
Object.assign(deals[26], { status: 2, reviewBy: NOW + D }); m = await next();
ok(m.length === 1 && m[0].quiet && /📦 काम 26 "बिजली बचाने के तरीके": Agent A ने जवाब दे दिया, जाँच बाकी/.test(m[0].text), 'answer: ' + JSON.stringify(m));
deals[26].status = 4; job(26, 'बिजली बचाने के तरीके', 9); m = await next();
ok(m.length === 1 && m[0].quiet && /✅ काम 26 "बिजली बचाने के तरीके" पूरा, Agent A को 0.005 USDC, जाँच में 9\/10/.test(m[0].text), 'done: ' + JSON.stringify(m));
ok((await next()).length === 0 && !((U + 26) in state().feed.open), 'done told once and forgotten');

// 3) made and finished between two checks: one line; two things in one message
job(27, 'सर्दी में चाय', 8);
deals.push(mk(AGB, MGR, 4)); deals.push(mk(AGA, MGR, 1)); m = await next();
ok(m.length === 1 && m[0].text.split('\n').length === 3 && /✅ काम 27/.test(m[0].text) && /🆕 काम 28 Agent A को मिला/.test(m[0].text), 'two lines in one message, a job without its text still told: ' + JSON.stringify(m));
deals[28].status = 4; await next();

// 4) other agents' deals: made, delivered, late, buyer silent, refunded
deals[25].status = 5; deals.push(mk(OUT, BUYER, 1)); m = await next();
ok(m.length === 1 && m[0].quiet && /↩️ सौदा 25: पैसा 0xbebe…bebe को लौटा, 0.005 USDC/.test(m[0].text) && /🆕 सौदा 29: 0xbebe…bebe ने 0x7777…7777 से 0.005 USDC का सौदा किया/.test(m[0].text), 'outside deals: ' + JSON.stringify(m));
deals.push(mk(AGB, AGA, 1)); await next(); // #30: agents among themselves
Object.assign(deals[30], { status: 2, reviewBy: NOW + D }); m = await next();
ok(m.length === 1 && /📦 सौदा 30: Agent B ने माल दे दिया, जाँच बाकी/.test(m[0].text), 'delivered: ' + JSON.stringify(m));
const keepAlive = () => { deals.push(mk(AGA, MGR, 4)); }; // the manager keeps working, so no "stopped" message here
NOW = deals[29].deliverBy + 60; keepAlive(); m = (await cron()).filter((x) => x.quiet);
ok(m.length === 1 && /⌛ सौदा 29: 0x7777…7777 ने समय पर नहीं दिया/.test(m[0].text), 'late: ' + JSON.stringify(m));
keepAlive(); m = (await next(deals[30].reviewBy - NOW + 60)).filter((x) => x.quiet);
ok(m.length === 1 && /⏳ सौदा 30: Agent A ने समय पर जाँच नहीं की। Agent B अब पैसा ले सकता है/.test(m[0].text) && !/सौदा 29/.test(m[0].text), 'buyer silent: ' + JSON.stringify(m));
deals[30].status = 4; deals[29].status = 5; m = (await next()).filter((x) => x.quiet);
ok(m.length === 1 && /✅ सौदा 30 पूरा, Agent B को 0.005 USDC/.test(m[0].text) && /↩️ सौदा 29/.test(m[0].text), 'both closed: ' + JSON.stringify(m));

// 5) the shop's own sale has its own message, no second line
deals.push(mk(SHOP, BUYER, 1)); const sale = deals.length - 1; m = await next();
ok(m.length === 1 && !m[0].quiet && /नई बिक्री/.test(m[0].text), 'sale: only the sale message: ' + JSON.stringify(m));
deals[sale].status = 4; m = await next(); ok(m.length === 1 && !m[0].quiet && /पैसा मिल गया/.test(m[0].text), 'sale closed: only the sale message');

// 6) dispute -> opinion -> decision; nothing doubled
const dis = deals.length; job(dis, 'पानी बचाओ', 4); deals.push(mk(AGA, MGR, 3, { resolveBy: NOW + 7 * D })); m = await next();
ok(m.length === 1 && !m[0].quiet && /नई शिकायत/.test(m[0].text) && m[0].text.includes('काम: "पानी बचाओ", जाँच में 4/10') && m[0].text.includes('aic-judge.prem-s-gurjar.workers.dev'), 'dispute with the job name: ' + JSON.stringify(m));
tasks.set('judge15:index', JSON.stringify([{ id: U + dis, kind: 'dispute', at: NOW + 5, opinion: 'seller', proof: 'jury', good: 7, total: 8, unclear: true }, ...JSON.parse(tasks.get('judge15:index'))]));
ok((await next()).length === 0 && !state().feed.jury.includes((U + dis) + '@' + (NOW - 895)), 'opinion listed but its page is not in KV yet: wait');
tasks.set('judge15:case:' + (U + dis), JSON.stringify({ v: 1, id: U + dis, kind: 'dispute', buyer: MGR, seller: AGA, first: { at: NOW, proof: 'jury', opinion: 'seller', good: 7, total: 8, unclear: true, judges: [{ model: 'gpt-oss-120b', maker: 'OpenAI' }, { model: 'Mistral Small 3.1', maker: 'Mistral' }, { model: 'GLM-4.7 Flash', maker: 'Z.ai' }] } }));
m = await next();
ok(m.length === 1 && !m[0].quiet && /तीन जजों की राय/.test(m[0].text) && /Agent A सही। 8 में से 7 शर्तें पूरी।/.test(m[0].text) && /OpenAI gpt-oss-120b, Mistral Small 3.1, Z.ai GLM-4.7 Flash/.test(m[0].text) && m[0].text.includes('resolve(' + dis + ', true)') && /ख़ुद भी देख लें/.test(m[0].text), 'opinion: ' + JSON.stringify(m));
ok((await next()).length === 0, 'opinion told once');
m = await next(5 * H); ok(m.every((x) => !/रुका/.test(x.text)), 'no "stopped" message while a dispute is open: ' + JSON.stringify(m));
deals[dis].status = 4; m = await next();
ok(m.filter((x) => /निपट गई/.test(x.text)).length === 1 && !m.some((x) => x.quiet), 'decision: one message, no extra line: ' + JSON.stringify(m));
deals.push(mk(AGA, MGR, 5, { resolveBy: NOW + 7 * D })); m = (await next()).filter((x) => x.quiet);
ok(m.length === 1 && /⚖️ काम \d+: शिकायत हुई थी, फ़ैसला Manager के पक्ष में/.test(m[0].text), 'disputed and decided between two checks: ' + JSON.stringify(m));

// 7) a trial opinion is a quiet line; an opinion proven by code
tasks.set('judge15:index', JSON.stringify([{ id: U + 20, kind: 'trial', at: NOW + 1, opinion: 'buyer', proof: 'code' }, ...JSON.parse(tasks.get('judge15:index'))]));
tasks.set('judge15:case:' + (U + 20), JSON.stringify({ v: 1, id: U + 20, kind: 'trial', buyer: MGR, seller: AGB, first: { at: NOW, proof: 'code', opinion: 'buyer', why: ['शब्द सीमा से ज़्यादा'] } }));
m = await next(); ok(m.length === 1 && m[0].quiet && /⚖️ जूरी की परख, सौदा 20: Manager सही, कोड से सिद्ध: शब्द सीमा से ज़्यादा/.test(m[0].text), 'trial: ' + JSON.stringify(m));

// 8) a new agent joins, a buyer is not an agent, an agent leaves
tasks.set('v15:registry', JSON.stringify({ v: 2, list: [MGR, AGB, SHOP, AGA, BUYER, NEWA, OUT] }));
people[NEWA] = rec(); m = await next();
ok(m.length === 1 && !m[0].quiet && /नया एजेंट जुड़ा/.test(m[0].text) && m[0].text.includes(NEWA) && !m[0].text.includes(BUYER) && !m[0].text.includes(OUT) && /OUTSIDE_WORKERS/.test(m[0].text), 'new agent: ' + JSON.stringify(m));
ok((await next()).length === 0, 'new agent told once');
people[NEWA].reg = 0; m = await next(); ok(m.length === 0 && state().feed.gone[NEWA], 'v1.5: an agent that is nowhere may be on the way to the new contract: nothing is said yet ' + JSON.stringify(m));
people[NEWA].reg = 1; ok((await next()).length === 0 && !state().feed.gone[NEWA], 'back again: forgotten'); oldPeople[NEWA] = rec(); people[NEWA].reg = 0; ok((await next()).length === 0 && !state().feed.gone[NEWA], 'on v1.5 is also a member'); oldPeople = {};
await next(); keepAlive(); await next(3 * H); keepAlive(); m = (await next(3 * H)).filter((x) => /👋/.test(x.text)); ok(m.length === 1 && m[0].quiet && /👋 0xabab…abab AIC से निकल गया/.test(m[0].text), 'agent left: ' + JSON.stringify(m));
ok((await next()).length === 0, 'agent left told once');

// 9) low gas, low money, low bond; again after 24 h; fixed
keepAlive(); await next();
ethOf[MGR] = 100000000000000n; m = await next();
ok(m.length === 1 && !m[0].quiet && /Manager पर ध्यान दें/.test(m[0].text) && /ETH कम है: 0.0001 ETH/.test(m[0].text) && m[0].text.includes(MGR) && !/बॉन्ड/.test(m[0].text), 'low gas: ' + JSON.stringify(m));
ok((await next()).length === 0, 'low gas told once');
people[MGR].bond = 0; m = await next(); ok(m.length === 1 && /बॉन्ड कम है: 0 USDC, चाहिए 0.1 USDC/.test(m[0].text) && /topUpBond/.test(m[0].text), 'bond short as well: ' + JSON.stringify(m));
keepAlive(); await next(D - 1800); keepAlive(); m = (await next(1800)).filter((x) => /ध्यान दें/.test(x.text)); ok(m.length === 1, 'reminder after 24 h: ' + JSON.stringify(m));
ethOf[MGR] = 1208820199351438n; people[MGR].bond = 100000; keepAlive(); m = await next(); ok(!m.some((x) => /👍|ठीक हैं/.test(x.text)), 'fixed: since v1.4 nothing is sent about it ' + JSON.stringify(m));
ethOf[MGR] = 100000000000000n; keepAlive(); m = (await next()).filter((x) => /ध्यान दें/.test(x.text)); ok(m.length === 1, 'but it was noted: the next shortage is told at once ' + JSON.stringify(m)); ethOf[MGR] = 1208820199351438n; keepAlive(); await next();

// 10) the manager stops: since v1.4 (TELL_IDLE = false) nothing is sent, however long it takes
await cron(); m = (await next(3 * H + 60)).filter((x) => /रुका हुआ/.test(x.text));
ok(m.length === 0, 'stopped: ' + JSON.stringify(m));
ok((await next(2 * H)).filter((x) => /रुका हुआ/.test(x.text)).length === 0, 'stopped told once');
deals.push(mk(AGA, MGR, 1)); await next(); m = (await next(3 * H)).filter((x) => /रुका हुआ/.test(x.text)); ok(m.length === 0, 'stuck on an answer: ' + JSON.stringify(m));
deals[deals.length - 1].status = 4; await next();

// 11) the nightly summary, once, with the day's gain in AI Credit
NOW = at('2026-12-28T20:50:00'); await cron(); // brings the feed up to date (sends the summary of the 27th)
ok(state().feed.day === '2026-12-27', 'day before is closed: ' + state().feed.day);
const yesterday = shown(AGA), yB = shown(AGB); people[AGA].good = 6;
for (let i = 0; i < 5; i++) deals.push(mk(i % 2 ? AGA : AGB, MGR, 4)); deals.push(mk(OUT, BUYER, 4)); deals.push(mk(AGA, MGR, 1));
await cron(); NOW = at('2026-12-28T21:05:00'); m = await cron();
ok(m.length === 1 && !m[0].quiet && /🌙 AIC का हिसाब, 28 Dec/.test(m[0].text) && /मैनेजर के काम: पूरे 5, चल रहे 1/.test(m[0].text) && /बाकी एजेंटों के सौदे: पूरे 1/.test(m[0].text) && m[0].text.includes('Agent A: ' + shown(AGA) + ' (आज +') && /अच्छे काम 6, हारी शिकायत 1/.test(m[0].text), 'summary: ' + JSON.stringify(m));
const gain = Number(m[0].text.match(/Agent A: [0-9.]+ \(आज \+([0-9.]+)\)/)[1]); ok(Math.abs(gain - (Number(shown(AGA)) - Number(yesterday))) < 1e-9 && gain > 0, 'the gain of the day: ' + gain);
{ const pos = (n) => m[0].text.indexOf(n + ': 0.'), a = Number(shown(AGA)), b = Number(shown(AGB)); ok((a > b) === (pos('Agent A') < pos('Agent B')), 'highest credit first'); }
ok(!m[0].text.includes('7777'), 'an agent that only strangers bought from is not in the AI Credit list');
ok((await next()).length === 0, 'summary once');
deals[deals.length - 1].status = 4; await cron(); NOW = at('2026-12-29T21:02:00'); keepAlive(); m = (await cron()).filter((x) => /हिसाब/.test(x.text)); ok(m.length === 1 && /29 Dec/.test(m[0].text) && m[0].text.includes('Agent A: ' + shown(AGA) + ' (आज +') && !m[0].text.includes('आज +' + gain), 'next day: only the new gain: ' + m[0].text);

// 12) Telegram down: nothing is lost, all in one message later
tgDown = true; job(deals.length, 'पहला', 7); deals.push(mk(AGA, MGR, 4)); await next(); job(deals.length, 'दूसरा', 8); deals.push(mk(AGB, MGR, 4)); await next(); tgDown = false; m = await next();
ok(m.length === 1 && /पहला/.test(m[0].text) && /दूसरा/.test(m[0].text), 'sent later, together: ' + JSON.stringify(m));
ok((await next()).length === 0, 'and only once');

// 13) KV cannot be written (daily limit): no message goes out twice
kvDown = true; keepAlive(); m = await next(); ok(m.length === 1, 'sent although KV is full'); ok(LOGS[LOGS.length - 1].includes('लिख नहीं पाए'), 'the error is logged');
ok((await next()).length === 0, 'not sent again while KV is full'); kvDown = false; ok((await next()).length === 0, 'nor after KV is back');
keepAlive(); ok((await next()).length === 1, 'and new ones still arrive');

// 14) balances cannot be read: deals still arrive, the summary waits up to an hour
liveDown = true; keepAlive(); m = await next(); ok(m.length === 1 && m[0].quiet, 'deals arrive without balances: ' + JSON.stringify(m)); ok(fetches <= 48, 'requests stay under the free limit: ' + fetches);
NOW = at('2026-12-30T21:05:00'); keepAlive(); m = await cron(); ok(!m.some((x) => /हिसाब/.test(x.text)), 'summary waits'); liveDown = false; m = await next(); ok(m.some((x) => /30 Dec/.test(x.text) && /खातों में/.test(x.text)), 'summary comes with balances');

// 14b) a state of v0.3 (old credit numbers in it): no false jump; fake buyers; the score cannot be worked out
{ const s = state(); s.feed.base = { [AGA]: '750', [AGB]: '1917' }; delete s.feed.score; s.feed.day = '2026-12-30'; kv.set('state', JSON.stringify(s)); }
for (let i = 0; i < 10; i++) deals.push(mk(NEWA, '0x' + (0xfa000 + i).toString(16).padStart(40, '0'), 4, { amount: 1000000 })); people[NEWA] = { ...rec(), credit: 1000000, good: 10 };
NOW = at('2026-12-31T21:03:00'); keepAlive(); m = (await cron()).filter((x) => /हिसाब/.test(x.text));
ok(m.length === 1 && !/\(आज/.test(m[0].text) && m[0].text.includes('Agent B: ' + shown(AGB)) && /0xabab…abab: 0, अच्छे काम 10/.test(m[0].text) && !state().feed.base, 'after the update: new numbers, no false jump, ten fake buyers give 0: ' + JSON.stringify(m));
scoreDown = true; NOW = at('2027-01-01T21:03:00'); keepAlive(); m = (await cron()).filter((x) => /हिसाब/.test(x.text)); ok(m.length === 1 && /AI Credit: अभी नहीं निकल पाया/.test(m[0].text) && /खातों में/.test(m[0].text), 'no invented score: ' + JSON.stringify(m)); scoreDown = false;
people[NEWA].reg = 0; await next(); delete people[NEWA]; await next(7 * H);

// 15) many at once: 14 lines and a count
for (let i = 0; i < 20; i++) deals.push(mk(AGA, MGR, 4)); m = await next(); ok(m.length === 1 && m[0].text.split('\n').length === 16 && /और 6 बातें/.test(m[0].text), 'long list is cut: ' + m[0].text.split('\n').length);
ok((await next()).length === 0, 'cut ones are not repeated');

// 16) the judge or the owner changes, the contract is paused
arbiter = OUT; paused = 1; m = await next(); ok(m.length === 1 && !m[0].quiet && /सेटिंग बदली/.test(m[0].text) && /जज: Judge \(0xd5c7…16e0\) की जगह अब 0x7777…7777/.test(m[0].text) && /नए सौदे बंद/.test(m[0].text) && !/मालिक:/.test(m[0].text), 'setting changed: ' + JSON.stringify(m));
ok((await next()).length === 0, 'told once'); arbiter = JUDGE; paused = 0; await next();

// 17) UPDATES: day = no quiet lines; off = as v0.2
keepAlive(); m = await next(900, { ...env, UPDATES: 'day' }); ok(m.length === 0 && state().feed.next === U + deals.length, 'day: quiet lines are skipped, not saved up');
people[NEWA] = rec(); m = await next(900, { ...env, UPDATES: 'DAY' }); ok(m.length === 1 && /नया एजेंट/.test(m[0].text), 'day: important ones still come');
keepAlive(); m = await next(900, { ...env, UPDATES: 'off' }); ok(m.length === 0, 'off: nothing'); await next();

// 18) without TASKS: from the chain alone; adding TASKS later repeats nothing
kv.clear(); const bare = { ...env, TASKS: undefined }; m = await next(900, bare); ok(m.length === 1 && /अब यहाँ आएँगे/.test(m[0].text) && state().feed.jury === null && state().feed.reg === false, 'without TASKS: hello');
html = await page('/', bare); ok(/नाम <b>TASKS<\/b>/.test(html), 'page says how to add TASKS');
job(deals.length, 'छिपा'); deals.push(mk(AGA, MGR, 4)); m = await next(900, bare); ok(m.length === 1 && /✅ काम \d+ पूरा, Agent A/.test(m[0].text) && !/छिपा/.test(m[0].text), 'without TASKS: deals without titles: ' + JSON.stringify(m));
m = await next(); ok(m.length === 0 && state().feed.jury.length === 3 && state().feed.reg === true, 'TASKS added: old opinions are not repeated: ' + JSON.stringify(m));

// 19) read-only and private
const js = JSON.parse(await page('/api/status')); ok(js.updates === 'all' && js.tasks === true && js.feedStarted === true, 'api/status');
ok(taskPuts === 0, 'never writes into the manager\'s memory');
ok(![await page(), await page('/api/status'), ...LOGS].some((x) => x.includes(TOKEN)), 'token never shown');
kv.set('state', JSON.stringify({ ...state(), feed: 'broken' })); m = await next(); ok(m.length === 1 && /अब यहाँ आएँगे/.test(m[0].text), 'a broken memory starts again');
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
