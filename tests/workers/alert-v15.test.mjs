// Tests for aic-alert v0.8: the manager's jobs and the shop's sales are on the same contract (v1.5).
//   node tests/workers/prepare.mjs && node tests/workers/alert-v15.test.mjs
import * as X from './.build/x402.mjs';
import worker from './.build/alert.mjs';
import { Chain } from './chain15.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const W = (x) => BigInt(x).toString(16).padStart(64, '0');
const E14 = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', E15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', SHOP = '0x2c5d28c456270b33f28bfd33120014a501ddfe53', MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const MGR = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153', AGA = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', AGB = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f', OUT = '0x' + '01'.repeat(20);
let read14 = 0; const old = () => { read14++; return '0x' + W(0); };
const ch = new Chain({ ...X, usdc: USDC, e14: E14, e15: E15, multicall: MC, old }), call0 = ch.call.bind(ch);
ch.call = (f, to, data, logs) => { const t = to.toLowerCase(), s = data.slice(0, 10); if (t === MC && s === '0x4d2301cc') return W(10n ** 16n); if (t === USDC) return W(10n ** 7n); if (t === E15 && s === '0xf43cc773') return W(10n ** 7n); if (t === E15 && s === '0x8da5cb5b') return W(3); if (t === E15 && s === '0xfe25e00a') return W(4); if (t === E15 && s === '0x5c975abb') return W(0); return call0(f, to, data, logs); };
const at = (iso) => Date.parse(iso + '+05:30') / 1000; ch.now = at('2026-12-23T10:00:00'); Date.now = () => ch.now * 1000; globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
let tg = []; globalThis.fetch = async (u, o) => { if (String(u).includes('api.telegram.org')) { if (o.body instanceof FormData) { tg.push({ to: o.body.get('chat_id'), text: o.body.get('caption'), quiet: o.body.get('disable_notification') === 'true', photo: true }); return new Response('{"ok":true,"result":{"message_id":1,"photo":[{"file_id":"f"}]}}'); } const b = JSON.parse(o.body); tg.push({ to: b.chat_id, text: b.text, quiet: !!b.disable_notification }); return new Response('{"ok":true}'); } return new Response(JSON.stringify(ch.rpc(o.body))); };
const kv = new Map(), tasks = new Map(), env = { TELEGRAM_TOKEN: '123456789:' + 'A'.repeat(35), TELEGRAM_CHAT_ID: '4242', TELEGRAM_CHANNEL: '@aic_live', ESCROW: E14, STATE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } }, TASKS: { get: async (k) => tasks.get(k) ?? null } };
const next = async (sec = 900) => { ch.now += sec; tg = []; const w = []; await worker.scheduled({ cron: 'x' }, env, { waitUntil: (p) => w.push(p) }); await Promise.all(w); return tg; };
const pub = (m) => m.filter((x) => x.to === '@aic_live' && !x.photo && !x.text.startsWith('📊')), // the photos and the bulletin (v1.2, v1.3) go out by the clock
  mk = (seller, buyer, status, o = {}) => { ch.st.deals.push({ buyer, seller, amount: 5000n, terms: '11'.repeat(32), report: '22'.repeat(32), created: ch.now, reviewBy: ch.now + 86400, resolveBy: 0, status, ...o }); return ch.st.deals.length - 1; };
const h64 = (c) => '0x' + c.repeat(64), job = (id) => tasks.set('v15:job:' + id, JSON.stringify({ dealId: id, title: 'नया काम', task: 'सवाल यह है', workBrain: 'gemini', result: 'जवाब यह है', verdict: { pass: true, score: 9, reason: 'ठीक', by: 'Agent B' }, txs: [{ label: 'createDeal', hash: h64('a'), ok: true }, { label: 'confirm', hash: h64('c'), ok: true }] }));
for (const a of [SHOP, AGA, AGB]) Object.assign(ch.agent(a), { registered: true, bond: 100000n });
// the state of v0.7, which watched v1.4
kv.set('state', JSON.stringify({ v: 1, escrow: E14, scanFrom: 57, disputes: {}, sales: {}, saleFrom: 0, feed: { next: 57, open: {}, jury: [], agents: [MGR], low: {}, day: '2026-12-22', job: { id: 56, at: ch.now - 900 } }, plain: { c: '0x6611f74ccc619555C7E5F1249919d30B3D3889db', next: 2, open: {}, buyers: [], told: {}, low: null, day: { n: 0, sum: 0, out: 0 } } }));
mk(SHOP, OUT, 4); mk(SHOP, OUT, 4);
let m = await next(); ok(!m.some((x) => /सौदा [01]\b/.test(x.text)) && pub(m).length === 0, 'the move: old shop sales are not told again, nothing in public ' + JSON.stringify(m)); m = await next(); ok(pub(m).length === 0, 'quiet');
const a = mk(AGA, MGR, 4); job(a); m = await next(); ok(pub(m).length === 2 && /^🤖 Agent A ने काम पूरा किया.*0\.005 USDC/.test(pub(m)[0].text) && /^🤖 Agent A did a job for our manager: 0\.005 USDC/.test(pub(m)[1].text), 'a job on v1.5 is a short post in Hindi and one in English ' + JSON.stringify(pub(m)));
ok(!m.some((x) => /नई दुकान, सौदा|बाहर के नए/.test(x.text)), 'a job is not a sale of the shop'); m = await next(); ok(pub(m).length === 0, 'once');
const s = mk(SHOP, '0x' + '02'.repeat(20), 2); m = await next(); ok(m.filter((x) => !x.quiet && /🎉 बाहर के नए खरीदार ने ख़रीदा: सौदा 3/.test(x.text)).length === 1 && pub(m).length === 1 && !/काम 3|सौदा 3,/.test(pub(m)[0].text), 'a sale of the shop: told once, not also as a deal of agents ' + JSON.stringify(m));
ch.st.deals[s].status = 3; ch.st.deals[s].resolveBy = ch.now + 604800; m = await next(); ok(m.filter((x) => /🚨 शिकायत: नई दुकान/.test(x.text) && x.to === '4242' && !x.quiet).length === 1 && !m.some((x) => /AIC: नई शिकायत/.test(x.text)), 'a complaint in the shop: one alarm ' + JSON.stringify(m.map((x) => x.text.slice(0, 60))));
const b = mk(AGB, MGR, 3, { resolveBy: ch.now + 604800 }); job(b); m = await next(); ok(m.filter((x) => /AIC: नई शिकायत, सौदा #4/.test(x.text)).length === 1 && !m.some((x) => /नई दुकान, सौदा 4/.test(x.text)), 'a complaint of the manager: the other alarm');
ch.st.deals[b].status = 5; ch.st.deals[s].status = 4; m = await next(); ok(m.some((x) => /शिकायत #4 निपट गई/.test(x.text)) && m.some((x) => /नई दुकान, सौदा 3: फ़ैसला दुकान/.test(x.text)), 'both ends');
ch.now = at('2026-12-23T21:01:00'); m = await next(60); const day = pub(m).find((x) => /🌙/.test(x.text)); ok(day && day.text.includes('पूरे हुए काम: 1\n') && day.text.includes('नई दुकान में बिक्री: 1'), 'the day: jobs and sales are counted apart ' + JSON.stringify(day));
const st = JSON.parse(await (await worker.fetch(new Request('https://a.example/api/status'), env, {})).text()); ok(st.error === null && st.version === 'AICMarketV3-1.5' && st.escrow.toLowerCase() === E15 && read14 === 0, 'only v1.5 is read, also with the old address in the settings ' + JSON.stringify(st));
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
