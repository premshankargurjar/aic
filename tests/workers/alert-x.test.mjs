// Tests for aic-alert v0.4: what it says about the plain x402 shop on contract v1.6 (and what is left on v1.5). A fake chain, a fake KV and a fake Telegram.
//   node tests/workers/prepare.mjs && node tests/workers/alert-plain.test.mjs        (SHOW=1 prints every message)
import * as X from './.build/x402.mjs';
import worker from './.build/alert.mjs';
import { Chain } from './chain16.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
const V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', E15 = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', U = 1600000, SHOP = '0x' + '5a'.repeat(20), MC = '0xca11bde05977b3631167028862be2a173976ca11', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const ACC2 = '0x23c228668b10624a8ad95d9ea3020179cd43d5d0', out1 = '0x' + '01'.repeat(20), out2 = '0x' + '02'.repeat(20);
const ch = new Chain({ ...X, usdc: USDC, e15: V15, e16: E15, multicall: MC }), call0 = ch.call.bind(ch);
ch.call = (f, to, data, logs) => { if (to.toLowerCase() === MC && data.startsWith('0x4d2301cc')) return W(ch.st.eth['0x' + data.slice(34)] || 10n ** 16n); if (to.toLowerCase() === USDC) return W(data.toLowerCase().endsWith(E15.slice(2)) ? HELD + EXTRA : data.toLowerCase().endsWith(V15.slice(2)) ? 700000n + OLDX : 10n ** 7n); if (to.toLowerCase() === E15 && data === '0xf43cc773') return W(HELD); if (to.toLowerCase() === V15 && data === '0xf43cc773') return W(700000); return call0(f, to, data, logs); };
let HELD = 100000n, EXTRA = 0n, OLDX = 0n;
const at = (iso) => Date.parse(iso + '+05:30') / 1000; ch.now = at('2026-12-22T10:00:00'); Date.now = () => ch.now * 1000; globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
let tg = [], tgDown = false, photoDown = false, files = 0; globalThis.fetch = async (u, o) => { if (String(u).includes('api.telegram.org')) { if (tgDown) return new Response('{"ok":false}'); if (o.body instanceof FormData) { const f = o.body, ph = f.get('photo'); if (photoDown) return new Response('{"ok":false,"description":"photo too big"}'); const bytes = typeof ph === 'string' ? null : new Uint8Array(await ph.arrayBuffer()); tg.push({ photo: typeof ph === 'string' ? ph : bytes, text: f.get('caption'), chat: f.get('chat_id'), kb: JSON.parse(f.get('reply_markup')), url: String(u) }); return new Response(JSON.stringify({ ok: true, result: { message_id: 7, photo: [{ file_id: 'small' }, { file_id: 'FILE' + (++files) }] } })); } const b = JSON.parse(o.body); if (process.env.SHOW) console.log('---\n' + b.text); tg.push({ text: b.text, quiet: !!b.disable_notification, chat: String(b.chat_id), kb: b.reply_markup || null }); return new Response('{"ok":true}'); } return new Response(JSON.stringify(ch.rpc(o.body))); };
const kv = new Map(), env = { TELEGRAM_TOKEN: '123456789:' + 'A'.repeat(35), TELEGRAM_CHAT_ID: '4242', UPDATES: 'all', SALE_CONTRACT: V15, SALE_SHOP: SHOP, // the address of v1.5 may still stand in Cloudflare: it changes nothing
  STATE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
const run = async (e = env) => { tg = []; const w = []; await worker.scheduled({ cron: '*/15 * * * *' }, e, { waitUntil: (p) => w.push(p) }); await Promise.all(w); return tg; }, next = async (sec = 900) => { ch.now += sec; return run(); };
const state = () => JSON.parse(kv.get('state')).plain, mk = (buyer, o = {}) => { ch.st.deals.push({ buyer, seller: SHOP, amount: 5000n, terms: '11'.repeat(32), report: '22'.repeat(32), created: ch.now, reviewBy: ch.now + 86400, resolveBy: 0, status: 2, ...o }); return ch.st.deals.length - 1; };
Object.assign(ch.agent(SHOP), { registered: true, bond: 100000n }); ch.st.eth[SHOP] = 10n ** 14n;
// ================= v1.7: posts for X, to the owner's own chat =================
const tk = new Map(); env.TASKS = { get: async (k) => tk.get(k) ?? null, put: async (k, v) => { tk.set(k, v); }, list: async () => ({ keys: [] }) };
const BODY = 'In plain x402 the money goes straight to the seller. AIC puts a contract on Base in between, so a buyer who gets wrong data has a way to get it back.';
const FULL = BODY + '\n\nTest mode. Not audited.\nhttps://github.com/premshankargurjar/aic';
const post = (deal, o = {}) => ({ deal, n: 1, art: 'flow', topic: 'The problem AIC works on', body: BODY, by: 'Harawal AI 5', score: 8, at: ch.now, ...o });
await run(); await next();
let m = await next(); ok(m.length === 0, 'no posts, no message');
tk.set('v15:xposts', JSON.stringify([post(1600200)])); m = await next();
ok(m.length === 2 && m[0].photo instanceof Uint8Array && m[0].chat === '4242' && m[0].text === FULL && /sendPhoto$/.test(m[0].url), 'one post: a photo with the post as its caption, to the owner: ' + JSON.stringify(m.map((x) => [x.chat, x.text])).slice(0, 300));
const png = m[0].photo; ok(png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47 && png.length > 20000, 'a real PNG: ' + png.length + ' bytes');
const kb = m[0].kb.inline_keyboard; ok(kb[0][0].url === 'https://x.com/intent/post?text=' + encodeURIComponent(FULL) && kb[0][0].text === '𝕏 पर डालें' && kb[1][0].copy_text.text === FULL && kb.length === 2, 'buttons: post on X, copy');
ok(m[1].quiet && m[1].chat === '4242' && /Harawal AI 5 · 8\/10 · विषय: The problem AIC works on/.test(m[1].text) && /फ़ोटो सेव करके/.test(m[1].text), 'then a quiet line: who wrote it');
ok((await next()).length === 0 && JSON.parse(kv.get('state')).xTold.join() === '1600200', 'told once, and remembered');
// the same picture is not uploaded twice; another picture for another kind
tk.set('v15:xposts', JSON.stringify([post(1600208, { art: 'bond', body: BODY.replace('plain', 'ordinary') }), post(1600204), post(1600200)])); m = await next();
ok(m.length === 4 && /ordinary/.test(m[2].text) && !/ordinary/.test(m[0].text), 'two new posts, the older first');
ok(m[0].photo === 'FILE1' && m[2].photo instanceof Uint8Array, 'the picture that Telegram already has is sent by its id; a new one is uploaded: ' + typeof m[0].photo);
// never more than two in one check, and a long one keeps its buttons usable
const LONG = 'A dispute in AIC is decided by a judge account, for now an account of the project owner. A jury of AI agents gives its opinion first, and if the judge does not decide within 7 days, the buyer gets the payment and the stake back.';
tk.set('v15:xposts', JSON.stringify([post(1600220, { art: 'live' }), post(1600216, { art: 'credit' }), post(1600212, { body: LONG, art: 'shop' })])); m = await next();
ok(m.length === 4 && m[0].text.startsWith(LONG) && m[0].text.length > 256, 'two of three now');
const kl = m[0].kb.inline_keyboard; ok(kl.length === 3 && kl[1][0].copy_text.text === LONG + '\n\nTest mode. Not audited.' && kl[1][0].copy_text.text.length <= 256 && kl[2][0].copy_text.text === 'https://github.com/premshankargurjar/aic' && kl[0][0].url.includes(encodeURIComponent('github.com/premshankargurjar/aic')), 'a long post: copy without the link, and the link apart');
m = await next(); ok(m.length === 2 && /^FILE/.test(m[0].photo) && m[0].text === FULL, 'the third in the next check; no board data yet, so a poster goes with it: ' + String(m[0] && m[0].photo).slice(0, 20));
// with the numbers of the market: the live board, drawn new every time
const ag = (n, credit, good) => ({ a: '0x' + String(n).repeat(40), name: 'Harawal AI ' + n, credit, good, bad: 0, earned: good * 3000, dayN: 2 });
kv.set('market', JSON.stringify({ at: ch.now, dayDone: 3, daySum: 3000, count: 9, agents: [ag(5, 20629, 52), ag(7, 13913, 44), ag(4, 12869, 50)], deals: [{ id: 1600100, s: '0x' + '5'.repeat(40), b: '0x' + '9'.repeat(40), sum: 1000, v: 8, st: 4 }] }));
for (const d of [1600300, 1600301, 1600302]) { tk.set('v15:xposts', JSON.stringify([post(d, { art: 'live' })])); m = await next(); ok(m.length === 2 && m[0].photo instanceof Uint8Array && m[0].photo[1] === 0x50 && m[0].photo.length > 20000 && m[0].text === FULL, 'the live board goes with it (kind ' + (d % 3) + '): ' + (m[0] && (m[0].photo instanceof Uint8Array ? m[0].photo.length : m[0].photo))); }
kv.set('market', '{"agents":[{"name":5}],"deals":[]}'); tk.set('v15:xposts', JSON.stringify([post(1600304, { art: 'live' })])); m = await next(); ok(m.length === 2 && m[0].photo && m[0].text === FULL, 'broken board data: a poster instead, the post still comes with a photo: ' + typeof (m[0] && m[0].photo)); kv.delete('market');
// the photo fails: the text still comes
photoDown = true; tk.set('v15:xposts', JSON.stringify([post(1600224)])); m = await next(); photoDown = false;
ok(m.length === 2 && !m[0].photo && m[0].text === FULL && m[0].kb && /फ़ोटो नहीं जा पाई/.test(m[1].text), 'no photo: the post as text, with its buttons');
// Telegram down: again later. An old post, or one that is not fit, is never sent
tgDown = true; tk.set('v15:xposts', JSON.stringify([post(1600228)])); await next(); tgDown = false; m = await next(); ok(m.length === 2 && m[0].text === FULL, 'Telegram was down: sent in the next check');
tk.set('v15:xposts', JSON.stringify([post(1600240, { body: BODY + ' https://evil.example' }), post(1600236, { body: BODY + ' 🚀' }), post(1600232, { at: ch.now - 4 * 86400 }), { deal: 'x', body: BODY }, null])); m = await next();
ok(m.length === 0, 'a link, an emoji, a post of four days ago, broken entries: nothing is sent ' + JSON.stringify(m).slice(0, 200)); ok((await next()).length === 0, 'and they are not tried again');
// without the chat of the owner nothing goes anywhere, also not to the channel
const kv2 = new Map(), e2 = { ...env, TELEGRAM_CHAT_ID: '', TELEGRAM_CHANNEL: '@aic_live', STATE: { get: async (k) => kv2.get(k) ?? null, put: async (k, v) => { kv2.set(k, v); } } };
tk.set('v15:xposts', JSON.stringify([post(1600244)])); m = (await run(e2)).filter((x) => x.text && x.text.includes('Test mode'));
ok(m.length === 0, 'no owner chat: the post is not sent to the channel');
console.log('alert-x: pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
