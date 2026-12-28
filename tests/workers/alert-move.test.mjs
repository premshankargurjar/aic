// Tests for aic-alert v1.5: the move from contract v1.5 to v1.6, starting from a state like the real one of 28 Dec 2026:
// 61 deals on v1.5, a complaint open in #60, nothing on v1.6 yet. One ledger, one record, no false messages.
//   node tests/workers/prepare.mjs && node tests/workers/alert-move.test.mjs
import * as X from './.build/x402.mjs';
import worker from './.build/alert.mjs';
import { Chain } from './chain16.mjs';
import { aiCredit } from '../../credit/ai-credit.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', V16 = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U = 1600000, MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const SHOP = '0x2c5d28c456270b33f28bfd33120014a501ddfe53', MGR = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153', AGA = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', AGB = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f', H4 = '0xa4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4', H6 = '0xa6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6', JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0';
const ch = new Chain({ ...X, usdc: USDC, e15: V15, e16: V16, multicall: MC }), at = (iso) => Date.parse(iso + '+05:30') / 1000;
ch.now = at('2026-12-28T16:20:00'); Date.now = () => ch.now * 1000; globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
for (const a of [MGR, AGA, AGB, SHOP, '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48']) { ch.st.eth[a] = 10n ** 16n; ch.st.bal[a] = 1200000n; }
const T = '11'.repeat(32), R = '22'.repeat(32), add = (v, buyer, seller, status, o = {}) => { const B = v === 5 ? ch.st.old : ch.st; B.deals.push({ buyer, seller, amount: 5000n, terms: T, report: R, created: ch.now - 3600, deliverBy: ch.now + 82800, reviewBy: ch.now + 82800, resolveBy: 0, status, ...o }); if (status === 4 && !o.resolveBy) { const a = ch.agent(seller, v); a.good++; a.volume += 5000n; B.pair[buyer + seller] = (B.pair[buyer + seller] || 0) + 1; } return B.deals.length - 1; };
const sellers = [AGA, AGB, H4, H6]; for (let i = 0; i < 60; i++) add(5, MGR, i % 9 === 0 ? SHOP : sellers[i % 4], 4, { created: ch.now - (61 - i) * 5400 });
const bad = add(5, MGR, H6, 3, { resolveBy: 1798831864 }); ok(bad === 60, 'the open complaint is #60');
for (const a of [AGA, AGB, SHOP, H6]) Object.assign(ch.agent(a, 5), { registered: true, bond: 100000n }); Object.assign(ch.agent(H4, 5), { registered: true, bond: 0n, bad: 1 });
ch.st.old.held = 505500n; ch.st.bal[V15] = 505500n; ch.st.bal[V16] = 0n;
let tg = [], calls = 0; globalThis.fetch = async (u, o) => {
  calls++; if (/getWebhookInfo/.test(String(u))) return Response.json({ ok: true, result: { url: 'https://used.example/' } }); if (/editMessageReplyMarkup/.test(String(u))) return Response.json({ ok: true, result: true }); if (String(u).includes('api.telegram.org')) { const F = o.body instanceof FormData, b = F ? { chat_id: o.body.get('chat_id'), text: o.body.get('caption'), disable_notification: o.body.get('disable_notification') === 'true' } : JSON.parse(o.body); tg.push({ to: String(b.chat_id), text: b.text, quiet: !!b.disable_notification, photo: F }); return Response.json({ ok: true, result: { message_id: 1, photo: [{ file_id: 'f' }] } }); }
  return new Response(JSON.stringify(ch.rpc(o.body)));
};
const kv = new Map(), tasks = new Map(), box = (m) => ({ get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }) });
const env = { TELEGRAM_TOKEN: '123456789:' + 'A'.repeat(35), TELEGRAM_CHAT_ID: '4242', TELEGRAM_CHANNEL: '@aic_live', STATE: box(kv), TASKS: box(tasks) };
const run = async (sec = 300) => { ch.now += sec; tg = []; calls = 0; const w = []; const L = console.log; console.log = () => {}; await worker.scheduled({ cron: 'x' }, env, { waitUntil: (p) => w.push(p) }); await Promise.all(w); console.log = L; ok(calls <= 48, 'requests in one run: ' + calls); return tg; };
const page = async (p) => (await worker.fetch(new Request('https://aic-alert.prem-s-gurjar.workers.dev' + p), env, {})).text(), state = () => JSON.parse(kv.get('state'));
const mine = (m) => m.filter((x) => x.to === '4242'), pub = (m) => m.filter((x) => x.to === '@aic_live' && !x.photo && !/^📊/.test(x.text)), job = (id, o = {}) => tasks.set('v15:job:' + id, JSON.stringify({ dealId: id, title: 'काम ' + id, task: 'सवाल', result: 'जवाब', verdict: { pass: true, score: 9, reason: 'ठीक', by: 'Agent B' }, txs: [{ label: 'confirm', hash: '0x' + 'c'.repeat(64), ok: true }], ...o }));
job(60, { verdict: { pass: false, score: 3, reason: 'अधूरा', by: 'Agent B' }, txs: [] }); tasks.set('v15:registry', JSON.stringify({ v: 2, list: [MGR, AGA, AGB, SHOP, H4, H6] }));
// the memory that aic-alert 1.4 leaves behind
const score0 = Object.fromEntries([AGA, AGB, H4, H6].map((a) => [a, (aiCredit(ch.st.old.deals.map((d, id) => ({ ...d, id, amount: Number(d.amount), disputed: !!d.resolveBy })), { roots: [MGR] }).get(a) || { credit: 0 }).credit]));
kv.set('state', JSON.stringify({ v: 1, escrow: '0x6611f74ccc619555C7E5F1249919d30B3D3889db', scanFrom: 60, disputes: { 60: { first: ch.now - 3000, last: ch.now - 3000, resolveBy: 1798831864, lastDay: false, expired: false } }, sales: {}, saleFrom: 0, feed: { next: 61, open: { 60: 3 }, jury: [], agents: [AGA, AGB, SHOP, H4, H6], low: {}, day: '2026-12-27', job: { id: 60, at: ch.now - 3600 }, idle: null, rule: { owner: ch.st.owner, arbiter: JUDGE, paused: false }, score: score0, reg: true },
  plain: { c: '0x6611f74ccc619555C7E5F1249919d30B3D3889db', next: 61, open: {}, buyers: [], told: {}, low: null, day: { n: 1, sum: 5000, out: 0 }, extra: null, jury: [] }, tgChat: null, lastRun: null, lastCron: ch.now - 300, savedAt: ch.now - 300, testAt: 0, runAt: 0, share: {}, hook: {}, told: [], concept: '2026-12-28e', market: { n: 5, mark: '2026-12-28 16', sig: ch.st.old.deals.map((d, i) => i + ':' + d.status).reverse().slice(0, 40).join(), top: H6, queue: [], pic: 4 }, photos: null }));

// ---------- 1) the first run of the new worker ----------
let m = await run(); let s = state();
ok(mine(m).length === 0 && pub(m).length === 0, 'the first run says nothing: ' + JSON.stringify(m.map((x) => x.text.slice(0, 120))));
ok(s.escrow.toLowerCase() === V16 && s.scanOld === 60 && s.scanFrom === U && s.disputes['60'] && s.feed.nextOld === 61 && s.feed.next === U && s.plain.nextOld === 61 && s.plain.next === U && s.plain.day.n === 1 && s.feed.agents.length === 5, 'the memory of v1.5 is carried over ' + JSON.stringify({ ...s, feed: { ...s.feed, score: null } }));
let st = JSON.parse(await page('/api/status')); ok(st.error === null && st.version === 'AICMarketV3-1.6' && st.deals === 61 && st.open.length === 1 && st.open[0].id === 60 && st.open[0].contract === 'v1.5' && st.oldEscrow === V15, 'the open complaint of v1.5 is still watched ' + JSON.stringify(st.open));
let h = await page('/'); ok(h.includes('शिकायत') && h.includes('#60 (पुराना v1.5)') && h.toLowerCase().includes(V15 + '#writecontract') && h.includes('resolve(60, true या false)') && !/undefined|NaN/.test(h), 'the page of the owner links the old contract for it');
m = await run(); ok(mine(m).length === 0 && pub(m).length === 0, 'quiet');

// ---------- 2) the agents move: no farewell, no welcome ----------
for (const a of [AGA, AGB, SHOP, H4]) { Object.assign(ch.agent(a, 5), { registered: false, bond: 0n }); m = await run(); ok(!m.some((x) => /👋|नया एजेंट/.test(x.text)), 'on the way: nothing ' + JSON.stringify(mine(m).map((x) => x.text.slice(0, 80)))); Object.assign(ch.agent(a), { registered: true, bond: 100000n }); m = await run(); ok(mine(m).length === 0, 'and arrived: nothing ' + JSON.stringify(mine(m).map((x) => x.text.slice(0, 80)))); }
ok(!Object.keys(state().feed.gone || {}).length, 'nobody is missing');

// ---------- 3) the first deals on v1.6 ----------
const d0 = add(6, MGR, AGA, 4, { created: ch.now }); job(U + d0); m = await run(); ok(pub(m).length === 2 && /Agent A ने काम पूरा किया/.test(pub(m)[0].text), 'the first job on v1.6 is told ' + JSON.stringify(pub(m).map((x) => x.text.slice(0, 80))));
h = await page('/live'); ok(/काम 0: काम 1600000/.test(h) && !/काम 1600000 \(/.test(h), 'with its real number in the public feed');
const d1 = add(6, '0x' + '0e'.repeat(20), SHOP, 2, { created: ch.now }); m = await run(); ok(mine(m).filter((x) => /^🎉 बाहर के नए खरीदार ने ख़रीदा: सौदा 1\n/.test(x.text) && !x.quiet).length === 1, 'a sale on v1.6 ' + JSON.stringify(mine(m).map((x) => x.text.slice(0, 80)))); m = await run(); ok(mine(m).length === 0, 'once');

// ---------- 4) one ledger ----------
ch.now = at('2026-12-28T18:00:00'); m = []; for (let i = 0; i < 4; i++) m.push(...await run());
const bull = m.find((x) => /^📊/.test(x.text)); ok(bull && bull.text.includes('#60 v1.5') && bull.text.includes('#1 ·'), 'the bulletin has deals of both ' + JSON.stringify(m.map((x) => x.text.slice(0, 60))));
h = await page('/ledger'); const rows = [...h.matchAll(/<td class="nw">(#\d+(?: v1\.5)?)<\/td>/g)].map((x) => x[1]);
ok(rows[0] === '#1' && rows[1] === '#0' && rows[2] === '#60 v1.5' && rows[3] === '#59 v1.5' && rows.length > 20 && !/undefined|NaN/.test(h), 'one ledger: v1.6 first, then v1.5 ' + rows.slice(0, 5).join(', '));
ok(h.includes('कुल सौदे 63') && h.includes('पुराने v1.5 में 61, नए v1.6 में 2'), 'both are counted');
// AI Credit, good and bad over both contracts, worked out here once more from all deals
const all = [...ch.st.old.deals.map((d, id) => ({ ...d, id })), ...ch.st.deals.map((d, id) => ({ ...d, id: U + id }))].map((d) => ({ ...d, amount: Number(d.amount), disputed: !!d.resolveBy })), want = (aiCredit(all, { roots: [MGR] }).get(AGA) || { credit: 0 }).credit;
const M = JSON.parse(kv.get([...kv.keys()].find((k) => /market/.test(k)))), a0 = M.agents.find((x) => x.a === AGA); ok(a0 && a0.credit === want && a0.good === ch.agent(AGA, 5).good + 1 && a0.good > 5, 'AI Credit and good work of Agent A over both: ' + JSON.stringify([a0 && a0.credit, want, a0 && a0.good]));
ch.now = at('2026-12-28T21:00:00'); m = await run(); const night = mine(m).find((x) => /🌙 AIC का हिसाब, 28 Dec/.test(x.text)); ok(night && night.text.includes('अब तक कुल सौदे: 63 (v1.5 में 61, v1.6 में 2)') && /Agent A: 0\.\d+/.test(night.text) && !/undefined|NaN/.test(night.text), 'the summary of the day ' + (night && night.text));
{ const x = night.text.match(/Agent B: ([0-9.]+)( \(आज [^)]*\))?/); ok(x && !x[2] && Math.abs(Number(x[1]) * 1e6 - score0[AGB]) < 1, 'Agent B sold nothing since: no false jump ' + JSON.stringify([x && x[0], score0[AGB]])); }

// ---------- 5) the old complaint ends ----------
ch.st.old.deals[60].status = 4; ch.agent(MGR, 5).lost = 1; m = await run(); ok(mine(m).some((x) => /शिकायत #60 \(पुराना v1\.5\) निपट गई/.test(x.text)), 'the decision in #60 is told ' + JSON.stringify(mine(m).map((x) => x.text.slice(0, 100))));
await run(); s = state(); ok(!s.disputes['60'] && s.scanOld === 61 && !('60' in s.feed.open), 'and then v1.5 has nothing left to watch');
// a complaint on v1.6 with the same number as an old deal is another one
for (let i = ch.st.deals.length; i < 60; i++) add(6, MGR, AGB, 4, { created: ch.now }); await run(); await run(); add(6, MGR, AGB, 3, { created: ch.now, resolveBy: ch.now + 604800 }); m = await run();
const c = mine(m).find((x) => /नई शिकायत, सौदा #60\n/.test(x.text)); ok(c && c.text.toLowerCase().includes(V16 + '#writecontract') && /dealId = 60/.test(c.text), 'deal 60 of v1.6 ' + JSON.stringify(mine(m).map((x) => x.text.slice(0, 200)))); ok(state().disputes[U + 60], 'under its own number');

// ---------- 6) an agent that really leaves ----------
Object.assign(ch.agent(H4), { registered: false, bond: 0n }); await run(); m = []; for (let i = 0; i < 75; i++) m.push(...await run()); ok(mine(m).filter((x) => /👋/.test(x.text)).length === 1 && !state().feed.agents.includes(H4), 'after six hours it is gone');
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
