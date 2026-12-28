// Tests for aic-alert v0.5 to v1.4: the public feed (/live, Telegram channel). A fake chain, a fake KV and a fake Telegram.
//   node tests/workers/prepare.mjs && node tests/workers/alert-live.test.mjs        (SHOW=1 prints every message)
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
let chDown = false, deals = [], old = [], oldPeople = {}, tg = [], tgDown = false, kvDown = false, liveDown = false, scoreDown = false, owner = OWNER, arbiter = JUDGE, paused = 0;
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
let badHtml = false, fetches = 0, out2 = [], shareDown = '', photoDown = false;
globalThis.fetch = async (url, opt) => {
  url = String(url); fetches++;
  if (url.endsWith('/sendPhoto')) { // v1.2, v1.3: photos of the channel; the caption is the post
    const f = opt.body; if (tgDown || chDown || photoDown) return Response.json({ ok: false, description: 'Forbidden: bot is not a member' });
    tg.push({ to: f.get('chat_id'), text: f.get('caption'), quiet: f.get('disable_notification') === 'true', photo: f.get('photo'), kb: JSON.parse(f.get('reply_markup')) });
    return Response.json({ ok: true, result: { message_id: 7, photo: [{ file_id: 'small' }, { file_id: 'photo-' + tg.length }] } });
  }
  const b = opt && opt.body ? JSON.parse(opt.body) : {};
  if (url.includes('api.telegram.org')) {
    if (url.endsWith('/getWebhookInfo')) return Response.json({ ok: true, result: { url: 'https://used.example/' } }); // here the bot is used elsewhere: no orders
    if (tgDown) return new Response(JSON.stringify({ ok: false, description: 'down' }), { status: 500 });
    if (chDown && b.chat_id === '@aic_live') return new Response(JSON.stringify({ ok: false, description: 'Forbidden: bot is not a member' }), { status: 403 });
    if (badHtml && b.parse_mode) return new Response(JSON.stringify({ ok: false, description: "Bad Request: can't parse entities" }), { status: 400 });
    tg.push({ html: b.parse_mode, to: b.chat_id, text: b.text, quiet: b.disable_notification === true, kb: b.reply_markup });
    if (process.env.SHOW) console.log('\n' + (b.disable_notification ? '[बिना आवाज़] ' : '[आवाज़] ') + new Date((NOW + 19800) * 1000).toISOString().slice(5, 16) + '\n' + b.text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (/discord|bsky\.social|mastodon\.example/.test(url)) {
    out2.push({ url, b, auth: opt.headers.authorization || '' });
    if (shareDown && url.includes(shareDown)) return new Response(JSON.stringify({ message: 'Unknown Webhook' }), { status: 404 });
    return url.includes('createSession') ? new Response(JSON.stringify({ accessJwt: 'jwt', did: 'did:plc:x' })) : url.includes('discord') ? new Response(null, { status: 204 }) : new Response('{}');
  }
  if (b.method === 'eth_call') return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: ethCall(b.params[0].to, b.params[0].data) }));
  throw new Error('unexpected fetch ' + url);
};
const kv = new Map(), tasks = new Map(); let puts = 0, taskPuts = 0;
const env = {
  TELEGRAM_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '4242', SALE_CONTRACT: 'off',
  STATE: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { if (kvDown) throw new Error('KV put() limit exceeded for the day.'); puts++; kv.set(k, v); } },
  TASKS: { get: async (k) => (tasks.has(k) ? tasks.get(k) : null), put: async () => { taskPuts++; } },
};
const state = () => JSON.parse(kv.get('state'));
const cron = async (e = env) => { tg = []; fetches = 0; let p; await worker.scheduled({}, e, { waitUntil: (x) => { p = x; } }); await p; for (const m of tg) if (m.text.length > 4000) ok(false, 'message too long: ' + m.text.length); return tg; };
const next = async (sec = 900, e = env) => { NOW += sec; return cron(e); };
const page = async (path = '/', e = env) => (await worker.fetch(new Request('https://a.example' + path), e, {})).text();
// AI Credit 2 of the fake chain, worked out apart from the worker
const shown = (a) => { const x = aiCredit(deals.map((d, id) => ({ ...d, id, disputed: !!d.resolveBy })), { roots: [MGR] }).get(a); return ((x ? x.credit : 0) / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); };
const job = (id, title, score, extra = {}) => tasks.set('v15:job:' + (U + id), JSON.stringify({ dealId: U + id, title, task: 'x', verdict: score == null ? null : { pass: score >= 6, score, reason: 'ठीक', by: 'Agent B' }, ...extra }));
const LOGS = [];
console.log = ((orig) => (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"worker"')) { LOGS.push(a[0]); return; } orig(...a); })(console.log);
tasks.set('v15:registry', JSON.stringify({ v: 2, list: [MGR, AGB, SHOP, AGA, BUYER] })); // BUYER only bought, it is not registered
tasks.set('judge15:index', JSON.stringify([{ id: U + 22, kind: 'dispute', at: NOW - H, opinion: 'seller', proof: 'jury', good: 12, total: 12, unclear: false }]));

const H64 = (c) => '0x' + c.repeat(64), TXS = [{ label: 'createDeal', hash: H64('a'), ok: true }, { label: 'deliver', hash: H64('b'), ok: true }, { label: 'confirm', hash: H64('c'), ok: true }];
const posts = async () => JSON.parse(await page('/api/live')).posts;
const Q = 'AIC Shop के पेज के लिए 3 लाइन का परिचय लिखो: क्या मिलता है और अभी क्या सीमा है।', ANS = 'AIC Shop पर ETH और BTC का ताज़ा भाव मिलता है। ' + 'पैसा कॉन्ट्रैक्ट में रुका रहता है और जाँच के बाद ही बेचने वाले को जाता है। '.repeat(14) + 'आख़िरी वाक्य।';
const full = (id, o = {}) => tasks.set('v15:job:' + (U + id), JSON.stringify({ dealId: U + id, title: 'AIC Shop का छोटा परिचय', task: Q, workBrain: 'gemini', txs: TXS, ...o }));
for (let i = 0; i < 3; i++) deals.push(mk(AGA, MGR, 4));
let m = await cron(); ok(m.length === 1 && /सारे अपडेट अब यहाँ/.test(m[0].text) && (await posts()).length === 0, 'the very first check only says hello');

// nothing new: since v1.4 no post at all, neither to the owner nor on the page
m = await next(); ok(m.length === 0 && (await posts()).length === 0, 'quiet time: ' + JSON.stringify(m));
m = await next(60); ok(m.length === 0, 'no empty post one minute later');

// v0.7: a running job waits, and becomes one whole post
full(3, { txs: TXS.slice(0, 1) }); deals.push(mk(AGA, MGR, 1)); m = await next(); let t;
ok(m.length === 0, 'a job just given waits: ' + JSON.stringify(m));
full(3, { result: ANS, txs: TXS.slice(0, 2) }); Object.assign(deals[3], { status: 2, reviewBy: NOW + D }); m = await next(); ok(m.length === 0, 'so does an answer without a review');
const PUB = { hi: 'दुकान का छोटा परिचय माँगा गया था। जवाब ने बताया कि पैसा कॉन्ट्रैक्ट में रुकता है।', en: 'The task was a short shop introduction. It explains where the money waits.' };
full(3, { result: ANS, verdict: { pass: true, score: 8, reason: 'काम स्पष्ट है।', by: 'Agent B', pub: PUB }, txs: TXS.slice(0, 2) }); deals[3].status = 4; m = await next(300); ok(m.length === 0, 'paid, but the record of the payment is not in KV yet: one more turn');
full(3, { result: ANS, verdict: { pass: true, score: 8, reason: 'काम स्पष्ट है।', by: 'Agent B', pub: PUB } }); m = await next(300); t = m[0].text;
ok(m.length === 1 && t.includes('✅ काम 3: AIC Shop का छोटा परिचय') && t.includes('❓ Manager ने पूछा: ' + Q) && t.includes('💬 Agent A (Google Gemini) का जवाब: AIC Shop पर') && t.includes('…') && !t.includes('आख़िरी वाक्य') && t.length < 3700, 'one whole post: ' + t);
ok(t.includes('🔎 Agent B की जाँच: 8/10, पास। काम स्पष्ट है।') && t.includes('पूरा हुआ, Agent A को 0.005 USDC मिले') && t.includes(PUB.hi) && t.includes(PUB.en) && t.includes('https://basescan.org/tx/' + H64('c')), 'review, summary, payment link');
ok(!state().feed.open[U + 3] && state().feed.next === U + 4, 'and it is done');
let h = await page('/live'); ok(h.includes('आख़िरी वाक्य।') && h.includes('पूरा पढ़ें') && h.includes('http-equiv="refresh"') && h.includes('8/10') && h.includes(Q) && !/undefined|NaN/.test(h), 'the page has the whole answer');
// all between two checks
full(4, { result: ANS, workBrain: 'cfai', verdict: { pass: false, score: 3, reason: 'अधूरा', by: 'Agent A' } }); deals.push(mk(AGB, MGR, 4)); m = await next(); t = m[0].text;
ok(m.length === 1 && t.includes('❓') && t.includes('Agent B (Cloudflare AI) का जवाब') && t.includes('3/10, फ़ेल'), 'question, answer and review in one post');

// complaint and the jury: loud for the owner, full detail in the post
full(5, { result: ANS }); deals.push(mk(AGB, MGR, 3, { resolveBy: NOW + 7 * D })); m = await next();
ok(m.filter((x) => !x.quiet).length === 1 && m.find((x) => x.quiet).text.includes('🚨 Manager ने शिकायत की, जज का फ़ैसला बाकी'), 'complaint: ' + JSON.stringify(m.map((x) => x.text.slice(0, 200))));
tasks.set('judge15:case:' + (U + 5), JSON.stringify({ id: U + 5, kind: 'dispute', title: 'AIC Shop का छोटा परिचय', buyer: MGR, seller: AGB, list: { q: [{ key: 'a', label: 'क्या मिलता है' }, { key: 'b', label: 'अभी की सीमा' }, { key: 'c', label: 'सख़्त', strictOf: 'b' }] }, first: { at: NOW, proof: 'jury', opinion: 'buyer', good: 1, total: 2, rows: [{ key: 'a', met: true }, { key: 'b', met: false }, { key: 'c', met: false }], judges: [{ model: 'gpt-oss-120b', maker: 'OpenAI' }, { model: 'Mistral Small 3.1', maker: 'Mistral' }, { model: 'GLM-4.7 Flash', maker: 'Z.ai' }] } }));
tasks.set('judge15:index', JSON.stringify([{ id: U + 5, kind: 'dispute', at: NOW, opinion: 'buyer' }])); m = await next(); t = m.find((x) => x.quiet).text;
ok(t.includes('⚖️ जूरी: सौदा 5') && t.includes('✓ क्या मिलता है') && t.includes('✗ अभी की सीमा') && !t.includes('सख़्त') && t.includes('Manager सही') && t.includes('OpenAI gpt-oss-120b') && !t.includes('resolve('), 'the jury in detail: ' + t);
ok(m.some((x) => !x.quiet && x.text.includes('resolve(5, false)')), 'what to do goes only to the owner');
deals[5].status = 5; m = await next(); ok(m.find((x) => x.quiet).text.includes('शिकायत निपटी: पैसा Manager को मिला'), 'the end of the complaint');

// nothing private in public, even when money is low
usdcOf[AGA] = 10n; m = await next(); ok(m.some((x) => /🔋/.test(x.text)) && !/🔋|USDC कम|MetaMask/.test(JSON.stringify(await posts())), 'low money is told only to the owner');
usdcOf[AGA] = 822000n; m = await next(); ok(!m.some((x) => /👍/.test(x.text)) && !/👍/.test(JSON.stringify(await posts())) && !state().feed.low[AGA], '"all right again" is noted, but since v1.4 told to nobody');
// an outside agent: links and markup
people[OUT] = rec(); full(6, { verdict: { pass: true, score: 7, reason: 'ठीक', by: 'Agent B' }, workBrain: null, result: 'देखो https://evil.example/x और t.me/scam <script>alert(1)</script> https://basescan.org/tx/0x1 https://basescan.org.evil.example/y' }); deals.push(mk(OUT, MGR, 4)); m = await next(); t = m.find((x) => x.quiet).text; h = await page('/live');
ok(!/evil\.example|t\.me\/scam/.test(t + h) && t.includes('[लिंक हटाया]') && t.includes('https://basescan.org/tx/0x1') && !h.includes('<script>'), 'foreign links are removed, markup is escaped');
ok(t.includes('AIC के रजिस्टर में जुड़ा') && !t.includes('OUTSIDE_WORKERS'), 'a new agent joined');

// the public channel
const ch = { ...env, TELEGRAM_CHANNEL: '@aic_live' }; const fin = (o = {}) => { const id = deals.length; full(id, { result: ANS, verdict: { pass: true, score: 8, reason: 'ठीक', by: 'Agent B' }, ...o }); deals.push(mk(AGA, MGR, 4)); return id; }; 
const clocked = (x) => x.photo || x.text.startsWith('📊'), pubs = (l) => l.filter((x) => x.to === '@aic_live' && !clocked(x)); // photos (v1.2, v1.3) and the bulletin go out by the clock, see below
fin(); m = await next(900, ch); ok(m.filter((x) => x.to !== '@aic_live').length === 1 && pubs(m).length === 2 && m.every((x) => x.quiet), 'owner and channel: ' + JSON.stringify(m.map((x) => [x.to, x.text.slice(0, 50)])));
usdcOf[AGA] = 10n; fin(); m = await next(900, ch); ok(pubs(m).length === 2 && !m.some((x) => x.to === '@aic_live' && /🔋/.test(x.text)), 'warnings never go to the channel'); usdcOf[AGA] = 822000n; await next(900, ch);
chDown = true; fin(); m = await next(900, ch); h = await page('/', ch); ok(m.length === 1 && h.includes('चैनल पर पोस्ट नहीं गई') && h.includes('Admin बनाएँ'), 'bot not an admin: the page says so'); chDown = false; fin(); await next(900, ch); h = await page('/', ch); ok(h.includes('सबके लिए Telegram चैनल: @aic_live'), 'and is quiet when it works');
ok((await page('/', { ...env, TELEGRAM_CHANNEL: 'my channel' })).includes('TELEGRAM_CHANNEL ठीक नहीं'), 'a bad name is not used');

// Telegram down: the same things come later, not twice on the page
let c0 = (await posts()).length; tgDown = true; const late7 = fin(); await next(); ok((await posts()).length === c0, 'not on the page yet'); tgDown = false; m = await next(); ok(m[0].text.includes('काम ' + late7) && (await posts()).filter((p) => JSON.stringify(p).includes('काम ' + late7 + ':')).length === 1, 'told once, later');
// many at once: one message that fits
for (let i = 0; i < 20; i++) fin(); m = await next(); ok(m.filter((x) => /📡/.test(x.text)).length === 1 && m[0].text.length <= 3700 && m[0].text.includes('और 8 सौदे बदले'), 'twenty jobs fit: ' + m[0].text.length); m = await next(); ok(m.length === 0, 'and are not repeated');
for (let i = 0; i < 65; i++) { fin(); await next(); } ok((await posts()).length === 60, 'the newest 60 stay'); ok((await page('/api/status')).includes('"updates": "live"'), 'status');
// the button cannot flood the public
let before = (await posts()).length, top = (await posts())[0].at; NOW += 700; tg = []; await worker.fetch(new Request('https://a.example/run', { method: 'POST' }), env, {}); ok(tg.length === 0 && (await posts())[0].at === top, 'the button makes no empty post');
const none = { ...env, TELEGRAM_TOKEN: '' }; fin(); m = await next(900, none); ok(m.length === 0 && (await posts())[0].at === NOW, 'without Telegram the page still works');
// ---------- v0.7: the channel ----------
{
  m = await next(900, ch); ok(m.every(clocked), 'nothing new: no post, neither for the owner nor for the channel');
  const put = (o) => { const id = deals.length; full(id, { result: ANS + ' <b>x</b> & "y"', verdict: { pass: false, score: 3, reason: 'ठीक <i>', by: 'Agent B', pub: PUB }, ...o }); deals.push(mk(AGA, MGR, 4)); return id; }; // not accepted: the whole card
  const good = (o) => put({ verdict: { pass: true, score: 9, reason: 'ठीक', by: 'Agent B', pub: PUB }, ...o }); // accepted: two short posts (v1.2)
  const a = put({ title: 'क <script>' }), b = put(); m = await next(900, ch); let c = pubs(m);
  ok(c.length === 2 && c[0].html === 'HTML' && c[0].text.includes('<b>✅ काम ' + a + ': क &lt;script&gt;</b>') && c[1].text.includes('काम ' + b), 'one post for each job');
  const x = c[0].text; ok(x.includes('<blockquote expandable>') && x.includes('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;') && x.includes('<a href="https://basescan.org/tx/' + H64('a') + '">सौदा बना</a>') && x.includes('>जवाब दर्ज</a>') && x.includes('>भुगतान</a>') && x.includes('📝 ' + PUB.hi) && x.includes('इसके अपने एजेंट') && x.length <= 3900, 'the card: ' + x);
  const tags = (s) => ['b', 'i', 'a', 'blockquote'].every((n) => (s.match(new RegExp('<' + n + '[ >]', 'g')) || []).length === (s.match(new RegExp('</' + n + '>', 'g')) || []).length); ok(c.every((y) => tags(y.text)), 'tags are closed');
  put({ result: '&<'.repeat(3000), task: '"'.repeat(2000) }); m = await next(900, ch); c = pubs(m).filter((y) => !/🌙/.test(y.text)); ok(c.length === 1 && c[0].text.length <= 3900 && tags(c[0].text), 'a text full of markup still fits: ' + c[0].text.length);
  badHtml = true; put(); m = await next(900, ch); c = pubs(m); ok(c.length === 1 && !c[0].html && c[0].text.startsWith('✅ काम') && !/blockquote|&lt;/.test(c[0].text) && c[0].text.includes('भुगतान: https://basescan.org/tx/'), 'HTML refused: plain text goes'); badHtml = false;
  for (let i = 0; i < 9; i++) put(); m = await next(900, ch); c = pubs(m); ok(c.length === 6 && c[5].text.includes('और 4 बातें'), 'many: five posts and one list');
  for (const bad of [{ hi: 'इसमें पक्का मुनाफ़ा होगा, सब लोग तुरंत आओ', en: 'Guaranteed profit for everybody here' }, { hi: 'यहाँ देखो https://evil.example/x अभी के अभी', en: 'Visit t.me/scam right now please everybody' }, { hi: 'This is not Hindi at all, sorry', en: 'यह अंग्रेज़ी बिल्कुल नहीं है भाई' }, { hi: 5, en: null }, 'x']) {
    put({ verdict: { pass: false, score: 3, reason: 'ठीक', by: 'Agent B', pub: bad } }); good({ verdict: { pass: true, score: 9, reason: 'ठीक', by: 'Agent B', pub: bad } }); m = await next(900, ch); c = pubs(m);
    ok(c.length === 3 && !/📝|🌐/.test(c[0].text) && c[0].text.includes('3/10') && c[1].text.includes('दूसरे AI एजेंट ने काम जाँचा') && c[2].text.includes('Another AI checked the work'), 'a bad summary is left out: ' + JSON.stringify(bad) + JSON.stringify(c.map((y) => y.text)));
  }
  // stuck for an hour: tell what is known, then the rest
  const s1 = deals.length; full(s1, { txs: TXS.slice(0, 1) }); deals.push(mk(AGA, MGR, 1)); for (let i = 0; i < 3; i++) { m = await next(900, ch); ok(pubs(m).length === 0, 'waiting'); }
  m = await next(1000, ch); ok(pubs(m).length === 1 && pubs(m)[0].text.includes('काम मिला, जवाब बाकी') && pubs(m)[0].text.includes('मैनेजर ने पूछा'.replace('मैनेजर', 'Manager')), 'after an hour the question is told');
  full(s1, { result: ANS, verdict: { pass: true, score: 7, reason: 'ठीक', by: 'Agent B' } }); deals[s1].status = 4; m = await next(900, ch); ok(pubs(m).length === 2 && pubs(m)[0].text.startsWith('🤖 ') && !/ने पूछा/.test(pubs(m).map((y) => y.text).join()), 'then the two short posts of the finished job');
  // every 5 minutes: an hour without a deal brings no update (v1.4)
  let e = 0; for (let i = 0; i < 12; i++) e += (await next(300, ch)).filter((y) => !clocked(y)).length; ok(e === 0, 'an hour of 5-minute checks without a deal: no update, got ' + e);
  // night
  while (new Date((NOW + 19800) * 1000).getUTCHours() !== 20) { NOW += 1800; } await next(60, ch); put(); await next(900, ch); NOW += 3600; m = await next(60, ch); c = pubs(m).filter((y) => /🌙/.test(y.text));
  ok(c.length === 2 && c[0].html === 'HTML' && c[0].text.includes('पूरे हुए काम') && c[1].text.includes('the last 24 hours') && !c.some((y) => /खातों में|ETH|x\.com/.test(y.text)) && tags(c[0].text), 'the public day, English in its own post: ' + JSON.stringify(c.map((y) => y.text)));
  usdcOf[AGA] = 10n; m = await next(900, ch); ok(!pubs(m).some((y) => /🔋|USDC कम/.test(y.text)), 'still nothing private'); usdcOf[AGA] = 822000n; await next(900, ch);
}
// ---------- v0.6: Discord, Bluesky, Mastodon, RSS, X ----------
const all = { ...env, DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/123/abc-DEF_x', BLUESKY_HANDLE: '@aic-live.bsky.social', BLUESKY_APP_PASSWORD: 'abcd-efgh-ijkl-mnop', MASTODON_URL: 'https://mastodon.example/', MASTODON_TOKEN: 'T'.repeat(43) };
const add = (o = {}) => { const id = deals.length; full(id, { result: ANS + ' @everyone', verdict: { pass: true, score: 9, reason: 'ठीक। और भी', by: 'Agent B' }, ...o }); deals.push(mk(AGA, MGR, 4)); return id; }, hits = (k) => out2.filter((x) => x.url.includes(k));
out2 = []; await next(900, all); ok(out2.length === 0, 'nothing new: nothing is sent to the other places');
const n1 = add(); out2 = []; m = await next(900, all); const D1 = hits('discord')[0].b, B1 = hits('createRecord')[0], M1 = hits('mastodon')[0];
ok(m.length === 1 && D1.content.includes('काम ' + n1) && D1.content.length <= 2000 && D1.allowed_mentions.parse.length === 0 && D1.flags === 4, 'Discord, without pings: ' + D1.content.length);
ok(hits('createSession')[0].b.identifier === 'aic-live.bsky.social' && B1.auth === 'Bearer jwt' && B1.b.repo === 'did:plc:x', 'Bluesky login');
{ const rec = B1.b.record, by = Buffer.from(rec.text), f = rec.facets[0]; ok(Array.from(rec.text).length <= 300 && rec.text.includes('❓') && rec.text.includes('💬') && rec.text.includes('9/10') && by.subarray(f.index.byteStart, f.index.byteEnd).toString() === f.features[0].uri, 'Bluesky: at most 300 characters, the link is marked: ' + rec.text); }
ok(M1.url === 'https://mastodon.example/api/v1/statuses' && Array.from(M1.b.status).length <= 500 && M1.b.visibility === 'public', 'Mastodon: ' + M1.b.status);
add(); out2 = []; await next(900, all); ok(hits('discord').length === 1 && hits('bsky').length === 0 && hits('mastodon').length === 0, 'within the hour only Discord'); add(); out2 = []; await next(2700, all); ok(hits('createRecord').length === 1 && hits('mastodon').length === 1, 'an hour later again');
shareDown = 'discord'; add(); out2 = []; m = await next(3600, all); h = await page('/', all); ok(m.length === 1 && hits('createRecord').length === 1 && h.includes('Discord पर पोस्ट नहीं गई: HTTP 404: Unknown Webhook') && h.includes('Bluesky जुड़ा है, पिछली पोस्ट') && !h.includes('abc-DEF_x') && !h.includes('mnop') && !h.includes('TTTT'), 'one place down: the others go on, the page says which, no secret is shown');
ok(!LOGS.join().includes('abc-DEF_x') && !LOGS.join().includes('mnop'), 'no secret in the log'); shareDown = ''; add(); await next(3600, all); ok((await page('/', all)).includes('Discord जुड़ा है'), 'and is fine again');
h = await page('/', { ...env, DISCORD_WEBHOOK: 'https://evil.example/x', BLUESKY_HANDLE: 'a.bsky.social' }); ok(h.includes('Discord की सेटिंग पूरी या सही नहीं') && h.includes('Bluesky की सेटिंग पूरी या सही नहीं'), 'wrong or half settings');
h = await page('/feed.xml'); ok(h.startsWith('<?xml') && h.includes('<item>') && !/<script|undefined/.test(h) && (h.match(/<item>/g) || []).length === (h.match(/<\/item>/g) || []).length, 'RSS');
NOW = at('2026-12-28T20:50:00'); await cron(all); add(); NOW = at('2026-12-28T21:05:00'); m = await cron(all); { const day = m.find((x) => /हिसाब/.test(x.text)), link = day && day.text.match(/https:\/\/x\.com\/intent\/post\?text=(\S+)/), tx = link ? decodeURIComponent(link[1]) : ''; ok(/1 job done/.test(tx) && tx.includes('0.005 USDC') && tx.includes('test agents') && tx.length <= 280, 'X: a ready link in the nightly summary: ' + tx + (day && day.text)); }
{ // ---------- v1.0: several pieces a day ----------
  const ch = { ...all, TELEGRAM_CHANNEL: '@aic_test' };
  const P = (id, topic, n) => ({ id, date: id.slice(0, 10), topic, en: 'Topic', form: 'poem', of: 4, given: 4, done: NOW, best: 1, gist: 'Agents write about it and it ends well.', parts: Array.from({ length: n }, (_, i) => ({ id: i + 1, n: i + 1, by: i % 2 ? AGA : AGB, score: 7 + (i === 0), judge: 'Agent A', lines: ['पहली ' + i, 'दूसरी ' + i, 'तीसरी ' + i, 'चौथी ' + i].map((x) => topic + ' ' + x) })) });
  const put = (...l) => { for (const p of l) tasks.set('v15:piece:' + p.id, JSON.stringify(p)); tasks.set('v15:pieces', JSON.stringify([...l.map((p) => ({ id: p.id, date: p.date, topic: p.topic, form: p.form, first: p.parts[0].lines[0] })).reverse(), ...JSON.parse(tasks.get('v15:pieces') || '[]')])); };
  const chan = (l) => l.filter((x) => /AI एजेंटों ने मिलकर लिखी/.test(x.text));
  NOW = at('2026-12-29T09:40:00'); await cron(ch); put(P('2026-12-29-1', 'लालटेन', 4)); m = await next(300, ch); ok(chan(m).length === 1 && /लालटेन/.test(chan(m)[0].text), 'the first piece, in the morning, five minutes later: ' + m.length);
  m = await next(300, ch); ok(chan(m).length === 0, 'only once');
  NOW = at('2026-12-29T13:40:00'); put(P('2026-12-29-2', 'इंतज़ार', 4)); m = await next(300, ch); ok(chan(m).length === 1 && /इंतज़ार/.test(chan(m)[0].text), 'the second on the same day');
  NOW = at('2026-12-29T21:55:00'); put(P('2026-12-29-3', 'बैलगाड़ी', 3), P('2026-12-29-4', 'परछाईं', 2)); m = await next(600, ch); ok(chan(m).length === 2, 'two at once');
  NOW = at('2026-12-30T00:20:00'); m = await next(300, ch); ok(chan(m).length === 0, 'nothing again after midnight');
  h = await page('/rachna/2026-12-29-2', ch); ok(h.includes('इंतज़ार') && h.includes('29 दिसंबर 2026') && !/undefined|NaN/.test(h), 'its own page'); h = await page('/rachna', ch); ok(['1', '2', '3', '4'].every((x) => h.includes('/rachna/2026-12-29-' + x)), 'the list');
  ok(/नहीं मिली/.test(await page('/rachna/2026-12-29-9', ch)) && /नहीं मिली/.test(await page('/rachna/x', ch)), 'no such piece');
}
{ // ---------- v1.1: orders over Telegram ----------
  const T2 = new Map(tasks), box = { get: async (k) => (T2.has(k) ? T2.get(k) : null), put: async (k, v) => { T2.set(k, v); }, list: async ({ prefix }) => ({ keys: [...T2.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }) };
  const E = { ...all, TELEGRAM_CHANNEL: '@aic_test', TASKS: box }, api = [], gf = globalThis.fetch; let hook = '';
  globalThis.fetch = async (u, o) => { const w = String(u).match(/\/bot[^/]+\/(getWebhookInfo|setWebhook|answerCallbackQuery|editMessageReplyMarkup)/); if (!w) return gf(u, o); const b = o && o.body ? JSON.parse(o.body) : {}; api.push([w[1], b]); if (w[1] === 'setWebhook') hook = b.url; return Response.json({ ok: true, result: w[1] === 'getWebhookInfo' ? { url: hook } : true }); };
  const J = (k) => JSON.parse(T2.get(k) || 'null'), text = (x) => x.map((y) => y.text).join('\n---\n');
  hook = 'https://other.example/x'; NOW += 900; await cron(E); ok(!api.some((x) => x[0] === 'setWebhook') && (await page('/', E)).includes('किसी और जगह जुड़ा है'), 'a bot that is used elsewhere is left alone');
  hook = ''; m = await next(300, E); const set = api.find((x) => x[0] === 'setWebhook'); ok(set && set[1].url.endsWith('/tg') && /^[0-9a-f]{48}$/.test(set[1].secret_token) && set[1].max_connections === 1 && set[1].drop_pending_updates === true && m.some((x) => /मैनेजर को काम दे सकते हैं/.test(x.text)), 'the way in is opened once');
  const cnt = api.length; await next(300, E); ok(api.length === cnt, 'and not again'); ok((await page('/', E)).includes('Telegram से आदेश चालू'), 'the page says so');
  const S = set[1].secret_token, CH = 4242; let mid = 500;
  const post = async (u, secret = S) => { tg = []; const r = await worker.fetch(new Request('https://a.example/tg', { method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { 'x-telegram-bot-api-secret-token': secret } : {}) }, body: JSON.stringify(u) }), E, { waitUntil() {} }); return { s: r.status, m: tg }; };
  const write = (t, o = {}) => post({ update_id: 1, message: { message_id: ++mid, chat: { id: CH, type: 'private' }, from: { id: CH }, text: t, ...o } }), orders = () => [...T2.keys()].filter((k) => k.startsWith('v15:order:')).length;
  let x = await post({ message: { message_id: 1, chat: { id: CH, type: 'private' }, from: { id: CH }, text: 'नकली आदेश है यह वाला' } }, ''); ok(x.s === 404 && !orders(), 'without the secret: nothing'); x = await post({}, 'f'.repeat(48)); ok(x.s === 404, 'wrong secret'); ok((await worker.fetch(new Request('https://a.example/tg'), E, {})).status === 404, 'GET');
  x = await write('बारिश पर कविता लिखो मेरे लिए', { chat: { id: 99, type: 'private' }, from: { id: 99 } }); ok(x.s === 200 && !x.m.length && !orders(), 'another person is ignored'); x = await write('बारिश पर कविता लिखो मेरे लिए', { chat: { id: CH, type: 'group' } }); ok(!orders() && !x.m.length, 'a group is ignored'); x = await write('बारिश पर कविता लिखो मेरे लिए', { from: { id: 99 } }); ok(!orders(), 'another sender is ignored');
  x = await write('हेलो'); ok(!orders() && /पूरा काम एक वाक्य/.test(text(x.m)), 'a greeting is no order'); x = await write('मदद'); ok(/काम रोको/.test(text(x.m)), 'help'); x = await write(undefined, { voice: {} }); ok(/कीबोर्ड के माइक/.test(text(x.m)), 'voice');
  x = await write('यह चाबी रख लो ' + 'ab'.repeat(32)); ok(!orders() && /चाबी जैसी/.test(text(x.m)) && ![...T2.values()].some((v) => v.includes('abababab')), 'a key is never stored');
  x = await write('बारिश पर आठ पंक्ति की कविता लिखो'); const oid = mid; ok(J('v15:order:' + oid).text === 'बारिश पर आठ पंक्ति की कविता लिखो' && /आदेश मैनेजर को मिल गया/.test(text(x.m)), 'an order'); x = await write('हाल'); ok(/⏳ इंतज़ार में/.test(text(x.m)), 'state');
  x = await write('नदी पर एक कहानी लिखो'); const o2 = mid; const press = (d, from = CH) => post({ callback_query: { id: 'q', from: { id: from }, data: d, message: { message_id: 9 } } }); await press('cancel:' + o2, 99); ok(!J('v15:order:' + o2).cancelled, 'only the owner cancels'); await press('cancel:' + o2); ok(J('v15:order:' + o2).cancelled === true, 'cancelled'); 
  x = await write('काम रोको'); ok(J('v15:control').paused === true && orders() === 2, 'stop'); await write('काम चालू करो।'); ok(J('v15:control').paused === false, 'go');
  // the answer comes back once, and goes to the channel only by the button
  const id = U + deals.length; deals.push(mk(AGA, MGR, 2)); const res = 'बूँदें छत पर ताल बजाती हैं, आँगन भीगकर हँसता है।'; T2.set('v15:orders:done', JSON.stringify({ [oid]: { at: NOW, deal: id } })); T2.set('v15:job:' + id, JSON.stringify({ dealId: id, title: 'मालिक का आदेश: बारिश', task: 'x', order: { id: oid }, worker: AGA, txs: [] })); m = await next(300, E); ok(!text(m).includes('आदेश पूरा'), 'not before it is reviewed'); x = await write('हाल'); ok(/एजेंट लिख रहा है/.test(text(x.m)), 'state while writing');
  await press('cancel:' + oid); ok(!J('v15:order:' + oid).cancelled, 'too late to cancel');
  T2.set('v15:job:' + id, JSON.stringify({ ...J('v15:job:' + id), result: res, verdict: { pass: true, score: 8, by: 'Agent B', reason: 'ठीक' }, txs: [{ label: 'confirm', ok: true, hash: '0x' + '11'.repeat(32) }] })); deals[id - U].status = 4; m = await next(300, E); const mine = m.filter((y) => y.text.includes(res)); ok(mine.length === 1 && String(mine[0].to) === String(CH) && /✅ आदेश पूरा/.test(mine[0].text) && /8\/10/.test(mine[0].text), 'the answer, only to the owner ' + JSON.stringify(m.map((y) => [y.to, y.text.slice(0, 60)])));
  m = await next(300, E); ok(!text(m).includes(res), 'once'); ok(!(await page('/live', E)).includes(res), 'not in the public feed');
  x = await press('post:' + id); ok(x.m.length === 1 && x.m[0].to === '@aic_test' && x.m[0].text.includes(res), 'the button puts it on the channel'); x = await press('post:999999'); ok(!x.m.length, 'no such job');
  // an order done off the chain (aic-manager v1.1): its record has a number that no deal has
  await write('चाय पर एक छोटा लेख लिखो'); const fid = mid, fd = 1e9 + fid, fr = 'चाय की भाप में सुबह का शहर धीरे-धीरे जागता है।'; T2.set('v15:orders:done', JSON.stringify({ ...J('v15:orders:done'), [fid]: { at: NOW, tries: 1, busy: 0, deal: fd } })); T2.set('v15:job:' + fd, JSON.stringify({ dealId: fd, title: 'x', order: { id: fid }, worker: AGA, free: true, result: fr, verdict: { pass: true, score: 9, by: 'Agent B' }, txs: [] }));
  m = await next(300, E); ok(m.filter((y) => y.text.includes(fr) && /Agent A · 9\/10/.test(y.text) && String(y.to) === String(CH)).length === 1, 'the answer of a free order'); x = await press('post:' + fd); ok(x.m.length === 1 && x.m[0].to === '@aic_test' && x.m[0].text.includes(fr), 'and its button'); ok(!(await page('/live', E)).includes(fr), 'not public by itself');
  globalThis.fetch = gf;
}
{ // ---------- v1.2 to v1.4: posts the size of X, photos, the bulletin and the ledger ----------
  const { inflateSync, crc32 } = await import('node:zlib'), out = (l) => l.filter((x) => x.to === '@aic_live');
  const xlen = (t) => { let n = 0; for (const c of t.normalize('NFC').replace(/https:\/\/\S+/g, 'x'.repeat(23))) { const k = c.codePointAt(0); n += k <= 4351 || (k >= 8192 && k <= 8205) || (k >= 8208 && k <= 8223) || (k >= 8242 && k <= 8247) ? 1 : 2; } return n; }; // counts as X does
  const sized = (x) => { const keys = x.kb.inline_keyboard.flat(), copies = keys.filter((k) => k.copy_text).map((k) => k.copy_text.text), post = decodeURIComponent(keys.find((k) => /post\?text=/.test(k.url || '')).url.split('text=')[1]);
    return x.text.length <= 256 && xlen(x.text) <= 280 && xlen(post) <= 280 && !post.includes('https://') && copies.length === 3 && copies[0] === x.text && copies.every((t) => t.length && t.length <= 256); };
  const start = '2026-12-31', day2 = '2027-01-01', job2 = (o = {}) => { const id = deals.length; full(id, { result: ANS, verdict: { pass: true, score: 9, reason: 'ठीक', by: 'Agent B', pub: { hi: 'लंबा सार ' + 'शब्द '.repeat(60) + 'यहीं तक।', en: 'A long summary ' + 'word '.repeat(60) + 'ends here.' } }, ...o }); deals.push(mk(AGA, MGR, 4)); return id; };
  NOW = at(start + 'T09:00:00'); await cron(ch); for (let i = 0; i < 6; i++) await next(300, ch); // whatever was still due
  job2(); m = await next(300, ch); let c = out(m).filter((x) => !x.photo);
  ok(c.length === 2 && c.every(sized) && c[0].text.includes('₹99') && c[0].text.includes('/buy') && c[1].text.includes('1 USDC') && c[1].text.includes('/new?en') && !/[\u0900-\u097F]/.test(c[1].text), 'a long summary is cut to the size of X, Hindi and English apart: ' + JSON.stringify(c.map((x) => [x.text.length, xlen(x.text)])));
  // twice a day a post that explains AIC, with a photo: once in each window
  NOW = at(start + 'T10:01:00'); m = await cron(ch); c = out(m).filter((x) => x.photo); ok(c.length === 2 && c.every(sized) && /[\u0900-\u097F]/.test(c[0].text) && !/[\u0900-\u097F]/.test(c[1].text), 'at 10: the two explaining posts ' + JSON.stringify(m.map((x) => x.text.slice(0, 60))));
  const png = async (p) => { const b = Buffer.from(await (p instanceof Response ? p : new Response(p)).arrayBuffer()); let at_ = 8, idat = [], w = 0, h = 0, good = b.subarray(1, 4).toString() === 'PNG', end = false; while (at_ < b.length) { const len = b.readUInt32BE(at_), type = b.subarray(at_ + 4, at_ + 8).toString(), data = b.subarray(at_ + 8, at_ + 8 + len); if (crc32(b.subarray(at_ + 4, at_ + 8 + len)) !== b.readUInt32BE(at_ + 8 + len)) good = false; if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); } if (type === 'IDAT') idat.push(data); if (type === 'IEND') end = true; at_ += 12 + len; } return good && end && inflateSync(Buffer.concat(idat)).length === (w + 1) * h; };
  ok(await png(c[0].photo) && await png(c[1].photo), 'the photos are whole PNG files');
  let again = 0; for (let i = 0; i < 6; i++) again += out(await next(300, ch)).filter((x) => x.photo && sized(x) && /CIBIL|credit scores|blockchain ID|own ID/.test(x.text)).length; ok(again === 0, 'and not again in the same window');
  // six times a day the bulletin, but only if a deal came in between
  const bul = (l) => out(l).filter((x) => x.text.startsWith('📊'));
  NOW = at(start + 'T11:30:00'); await cron(ch); for (let i = 0; i < 4; i++) await next(300, ch); job2(); await next(300, ch); NOW = at(start + 'T12:01:00'); let seen = [], boards = [];
  for (let i = 0; i < 6; i++) { m = i ? await next(300, ch) : await cron(ch); seen.push(...bul(m)); boards.push(...out(m).filter((x) => x.photo)); }
  ok(seen.length === 1 && seen[0].html === 'HTML' && /लेजर: ताज़ा सौदे/.test(seen[0].text) && seen[0].text.includes('Agent A') && seen[0].text.length <= 4000 && /ऑडिट नहीं हुआ/.test(seen[0].text), 'at 12: one bulletin ' + JSON.stringify(seen.map((x) => x.text.length)));
  ok(boards.length === 2 && boards.every(sized) && await png(boards[0].photo) && await png(boards[1].photo), 'then the ranking as a photo, Hindi and English, one in each run: ' + boards.length);
  NOW = at(start + 'T14:01:00'); seen = []; for (let i = 0; i < 4; i++) { m = i ? await next(300, ch) : await cron(ch); seen.push(...out(m)); } ok(seen.length === 0, 'at 14 without a new deal: nothing ' + JSON.stringify(seen.map((x) => x.text.slice(0, 80))));
  h = await page('/ledger', ch); ok(h.includes('AIC लेजर') && h.includes('#' + (deals.length - 1)) && h.includes('Agent A') && !/undefined|NaN/.test(h), 'the ledger page');
  h = await page('/photos', ch); const pics = [...new Set(h.match(/\/photo\/[a-z]+_(?:hi|en)_\d+(?:\.png)?/g) || [])]; ok(pics.length === 14 && !/undefined|NaN/.test(h), 'the photo page lists ' + pics.length); let whole = 0; for (const p of pics) if (await png(await worker.fetch(new Request('https://a.example' + p), ch, {}))) whole++; ok(whole === pics.length, 'and every photo opens: ' + whole);
  ok((await worker.fetch(new Request('https://a.example/photo/nope_hi_0'), ch, {})).status === 404, 'no such photo');
  // the photo is refused: the same words go without it
  photoDown = true; NOW = at(day2 + 'T10:01:00'); m = await cron(ch); c = out(m).filter((x) => !x.photo && !/📊|🌙/.test(x.text)); ok(c.length === 2 && c.every(sized), 'a photo that Telegram refuses: the text goes alone ' + JSON.stringify(m.map((x) => x.text.slice(0, 50)))); photoDown = false;
}
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
