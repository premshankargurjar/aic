// =====================================================================
//  AIC Alert Worker v0.2   (Cloudflare Workers मुफ़्त प्लान + Cron + KV)
//  20 Dec 2026, Prem Shankar Gurjar का प्रयोग
//
//  v0.2 (21 Dec 2026): अब दो काम। (क) आपकी दुकान की नई बिक्री, (ख) शिकायत (पहले जैसा)।
//
//  (क) नई बिक्री: कोई खरीदार आपके बेचने वाले खाते (SELLER) से सौदा बनाए, तो सूचना आए। x402 में खरीदार को डेटा
//  तुरंत मिल जाता है, पर बेचने वाले को 24 घंटे के अंदर माल का हैश दर्ज करना (deliver) होता है। न करे, तो पैसा
//  खरीदार को लौट सकता है और बेचने वाले पर "late" का निशान लगता है।
//    - नया सौदा: एक सूचना; माल दर्ज न हुआ हो तो 12 घंटे और 3 घंटे बचने पर याद; समय निकलने पर एक और
//    - माल दर्ज होने के बाद खरीदार चुप रहे, तो जाँच का समय निकलते ही "अब पैसा ले सकते हैं"
//    - सौदा पूरा हो या पैसा लौटे: एक आख़िरी सूचना
//
//  (ख) शिकायत:
//  काम: AICMarketV3 v1.4 एस्क्रो (Base मेननेट) में कोई खरीदार शिकायत (dispute) करे, तो आपके
//  फ़ोन पर सूचना आए, ताकि जज समय पर (आम तौर पर 7 दिन के अंदर) फ़ैसला कर सके। समय पर फ़ैसला न
//  हो, तो पैसा खरीदार को लौट जाता है, भले बेचने वाले ने सही माल दिया हो।
//    - नई शिकायत: एक सूचना (सौदा, रकम, खरीदार, बेचने वाला, जज, आख़िरी समय, फ़ैसले का तरीका)
//    - फ़ैसला बाकी: हर 24 घंटे पर याद, और आख़िरी 24 घंटे शुरू होते ही एक बार और
//    - फ़ैसला हो जाए या समय निकल जाए: एक आख़िरी सूचना
//  सूचना कहाँ: Telegram (आपका अपना बॉट) या ntfy ऐप। जो सेट करेंगे उसी पर, दोनों भी चल सकते हैं।
//
//  Cloudflare में ज़रूरी:
//   - Binding: KV namespace, नाम STATE (यहाँ याद रहता है कि किस शिकायत की सूचना जा चुकी)
//   - Cron Trigger: हर 15 मिनट (*/15 * * * *)
//   - Telegram के लिए Secret TELEGRAM_TOKEN (BotFather से मिला टोकन),
//     या ntfy के लिए Text variable NTFY_TOPIC (ntfy ऐप में बनाया लंबा, अनोखा नाम)
//   - चाहें तो Secret RPC_URL (Alchemy वाला पूरा https लिंक)। न हो तो मुफ़्त RPC।
//   - चाहें तो Text variable SELLER: जिन खातों की बिक्री पर सूचना चाहिए (पते कॉमा से अलग)। न हो तो Account 1।
//     SELLER बदलें तो SHOP_URL में अपने x402 सर्वर का पता भी डालें, ताकि सूचना में सही लिंक आए।
//
//  सुरक्षा:
//   - इसमें कोई वॉलेट या प्राइवेट की नहीं। ये सिर्फ़ ब्लॉकचेन पढ़ता है, कोई ट्रांजैक्शन नहीं भेजता।
//   - Telegram टोकन सिर्फ़ Cloudflare के Secret में रहता है; पेज, लॉग या जवाब में कभी नहीं दिखता।
//   - टेस्ट सूचना 2 मिनट में एक बार से ज़्यादा नहीं जाती।
//   - चेतावनी: ये कोड और कॉन्ट्रैक्ट ऑडिट नहीं हुए हैं।
//
//  English: a read-only watcher for the AIC escrow on Base mainnet. It sends a Telegram or ntfy message when
//  (a) someone buys from your seller account (SELLER), with reminders until you deliver, and (b) a buyer opens a
//  dispute, with a reminder every 24 hours until the deal's arbiter decides. It reports how each one ends.
//  It holds no wallet key and sends no transactions.
// =====================================================================

const WORKER_VERSION = 'aic-alert-0.2';

// ---------------- सेटिंग ----------------
const DEFAULTS = {
  ESCROW: '0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391',    // AICMarketV3 v1.4
  MULTICALL: '0xcA11bde05977b3631167028862bE2a173976CA11', // Multicall3 (Base पर पहले से मौजूद): कई सवाल एक अनुरोध में
  RPC_URL: 'https://base-rpc.publicnode.com',              // पहला मुफ़्त RPC (न चले तो नीचे वाले अपने-आप)
  SELLER: '0xEE21ce7B6b7f123A2241Eb17216aFeC89e8c9F48',    // Account 1: x402 की दुकान (नई बिक्री इसी की देखी जाती है)
  SHOP_URL: 'https://aic-x402.prem-s-gurjar.workers.dev',  // इसी दुकान का x402 सर्वर (/seller पेज का लिंक सूचना में जाता है)
};
const EXPECTED_VERSION = 'AICMarketV3-1.4';
const FALLBACK_RPCS = ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://1rpc.io/base', 'https://base.meowrpc.com', 'https://mainnet.base.org', 'https://base.llamarpc.com'];
const BATCH = 40;              // एक Multicall में कितने सौदे
const MAX_SCAN = 400;          // एक बारी में ज़्यादा से ज़्यादा कितने सौदे पढ़ें (बाकी अगली बारी में)
const MAX_SUBREQ = 40;         // मुफ़्त प्लान: एक बारी में 50 से कम बाहरी अनुरोध
const MAX_MSGS = 8;            // एक बारी में ज़्यादा से ज़्यादा कितनी सूचनाएँ
const REMIND_EVERY = 86400;    // फ़ैसला बाकी हो तो हर 24 घंटे पर याद
const LAST_DAY = 86400;        // आख़िरी 24 घंटे शुरू होते ही एक बार और
const SALE_H12 = 12 * 3600;    // नई बिक्री: माल दर्ज करने में 12 घंटे बचें, तो याद
const SALE_H3 = 3 * 3600;      // और 3 घंटे बचें, तो आख़िरी याद
const SALE_KEEP = 7 * 86400;   // जिस बिक्री की सूचना न पहुँची हो, उस पर इतने दिन तक फिर कोशिश
const WATCH_AFTER = 2 * 86400; // समय निकलने के बाद भी 2 दिन तक नज़र
const FORGET_AFTER = 30 * 86400; // समय निकली, बिना निपटी शिकायत 30 दिन बाद याद से हटे
const TEST_GAP = 120;          // टेस्ट सूचना: 2 मिनट में एक बार
const RUN_GAP = 30;            // "अभी जाँचें" बटन: 30 सेकंड में एक बार
const SAVE_EVERY = 3600;       // कुछ न बदले तो भी घंटे में एक बार हालत KV में दर्ज

// जाने-पहचाने पते, ताकि सूचना में नाम दिखे। चाहें तो यहाँ और जोड़ें (पता छोटे अक्षरों में)।
const NAMES = {
  '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48': 'Account 1',
  '0x23c228668b10624a8ad95d9ea3020179cd43d5d0': 'Account 2',
  '0xd9411652322375dde69db8b5e38e62da1758f886': 'Account 3',
  '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1': 'Agent A',
  '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f': 'Agent B',
  '0xd701cba5cef6670605cc78bf31571d0bc7fa7153': 'Manager',
  '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0': 'Judge',
};

// फ़ंक्शन सिलेक्टर (keccak256 के पहले 4 बाइट, जाँचे हुए)
const SEL = { VERSION: '0xffa1ad74', dealsCount: '0x3bf251b9', deals: '0x03988f84', dealArbiter: '0x04b6b054', aggregate3: '0x82ad56cb' };
const STATUS_HI = ['—', 'पैसा एस्क्रो में', 'माल दिया', 'शिकायत', 'पूरा, पैसा बेचने वाले को', 'पैसा खरीदार को वापस'];

// ---------------- छोटे मददगार ----------------
const strip0x = (h) => (/^0x/i.test(String(h)) ? String(h).slice(2) : String(h));
const lower = (s) => String(s || '').toLowerCase();
const nowSec = () => Math.floor(Date.now() / 1000);
const encUint = (n) => BigInt(n).toString(16).padStart(64, '0');
const encAddr = (a) => lower(strip0x(a)).padStart(64, '0');
const wordAt = (hex, i) => BigInt('0x' + (strip0x(hex).slice(i * 64, i * 64 + 64) || '0'));
const addrAt = (hex, i) => '0x' + strip0x(hex).slice(i * 64 + 24, i * 64 + 64);
const short = (a) => String(a).slice(0, 6) + '…' + String(a).slice(-4);
const who = (a) => (NAMES[lower(a)] ? NAMES[lower(a)] + ' (' + short(a) + ')' : short(a));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fixed(n, dec) {
  n = BigInt(n);
  const base = 10n ** BigInt(dec);
  const f = (n % base).toString().padStart(dec, '0').replace(/0+$/, '');
  return (n / base).toString() + (f ? '.' + f : '');
}
const usdc = (n) => fixed(n, 6) + ' USDC';
function decodeString(hex) {
  const h = strip0x(hex);
  const off = Number(wordAt(h, 0)) / 32;
  const len = Number(wordAt(h, off));
  const body = h.slice((off + 1) * 64, (off + 1) * 64 + len * 2);
  return new TextDecoder().decode(Uint8Array.from(body.match(/../g) || [], (b) => parseInt(b, 16)));
}
function fmtTime(ts) {
  const d = new Date((ts + 19800) * 1000);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  return d.getUTCDate() + ' ' + mon + ', ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' IST';
}
function left(sec) {
  if (sec <= 0) return '0 मिनट';
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return d + ' दिन ' + h + ' घंटे';
  if (h) return h + ' घंटे ' + m + ' मिनट';
  return m + ' मिनट';
}

// ---------------- सेटिंग पढ़ना ----------------
function readConfig(env) {
  env = env || {};
  const g = (k) => (typeof env[k] === 'string' ? env[k].trim() : '');
  const tg = g('TELEGRAM_TOKEN'), chat = g('TELEGRAM_CHAT_ID'), topic = g('NTFY_TOPIC'), escrow = g('ESCROW');
  const tgOk = /^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(tg);
  const topicOk = /^[A-Za-z0-9_-]{10,64}$/.test(topic);
  const sellerIn = g('SELLER').split(/[\s,;]+/).filter(Boolean);
  const sellerOk = sellerIn.filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)).map(lower);
  const sellers = sellerOk.length ? sellerOk : [lower(DEFAULTS.SELLER)];
  const shop = /^https:\/\/\S+$/.test(g('SHOP_URL')) ? g('SHOP_URL') : sellers.includes(lower(DEFAULTS.SELLER)) ? DEFAULTS.SHOP_URL : '';
  return {
    sellers,
    sellerBad: sellerIn.length !== sellerOk.length,
    shop: shop.replace(/\/+$/, ''),
    rpc: /^https:\/\/\S+$/.test(g('RPC_URL')) ? g('RPC_URL') : DEFAULTS.RPC_URL,
    escrow: /^0x[0-9a-fA-F]{40}$/.test(escrow) ? escrow : DEFAULTS.ESCROW,
    multicall: DEFAULTS.MULTICALL,
    tgToken: tgOk ? tg : '',
    tgBad: tg !== '' && !tgOk,
    tgChatEnv: /^-?\d{3,20}$/.test(chat) ? chat : '',
    ntfyTopic: topicOk ? topic : '',
    ntfyBad: topic !== '' && !topicOk,
    kv: env.STATE && typeof env.STATE.get === 'function' && typeof env.STATE.put === 'function' ? env.STATE : null,
  };
}

// ---------------- याददाश्त (KV) ----------------
async function loadState(cfg) {
  let s = null;
  try { s = JSON.parse((await cfg.kv.get('state')) || 'null'); } catch { s = null; }
  if (!s || typeof s !== 'object') s = {};
  const st = {
    escrow: s.escrow || cfg.escrow,
    scanFrom: Number.isInteger(s.scanFrom) && s.scanFrom >= 0 ? s.scanFrom : 0,
    disputes: s.disputes && typeof s.disputes === 'object' ? s.disputes : {},
    sales: s.sales && typeof s.sales === 'object' ? s.sales : {},
    saleFrom: Number.isInteger(s.saleFrom) && s.saleFrom >= 0 ? s.saleFrom : null, // null = v0.2 की पहली जाँच अभी बाकी
    tgChat: s.tgChat && s.tgChat.id ? s.tgChat : null,
    lastRun: s.lastRun || null,
    lastCron: s.lastCron || 0,
    savedAt: s.savedAt || 0,
    testAt: s.testAt || 0,
    runAt: s.runAt || 0,
  };
  if (lower(st.escrow) !== lower(cfg.escrow)) { // कॉन्ट्रैक्ट बदला: नई शुरुआत
    st.escrow = cfg.escrow; st.scanFrom = 0; st.disputes = {}; st.sales = {}; st.saleFrom = null; st.reset = true;
  }
  return st;
}
async function saveState(cfg, st, now, force) {
  if (!force && !st.reset && now - (st.savedAt || 0) < SAVE_EVERY) return false;
  st.savedAt = now;
  delete st.reset;
  const { escrow, scanFrom, disputes, sales, saleFrom, tgChat, lastRun, lastCron, savedAt, testAt, runAt } = st;
  await cfg.kv.put('state', JSON.stringify({ v: 1, escrow, scanFrom, disputes, sales, saleFrom, tgChat, lastRun, lastCron, savedAt, testAt, runAt }));
  return true;
}

// ---------------- RPC ----------------
// अस्थायी गड़बड़ (रेट लिमिट, नेटवर्क, खाली जवाब) पर थोड़ा रुककर दोबारा, फिर दूसरे RPC से।
class RpcError extends Error {}
function transientError(msg) { const e = new RpcError(msg); e.transient = true; return e; }
async function rpcOnce(cfg, url, method, params) {
  cfg.subreq = (cfg.subreq || 0) + 1;
  if (cfg.subreq > MAX_SUBREQ) throw new RpcError('इस बारी में अनुरोध बहुत हो गए; अगली बारी में फिर कोशिश होगी');
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  } catch {
    throw transientError(method + ': नेटवर्क गड़बड़');
  }
  let j;
  try { j = await res.json(); } catch { throw transientError(method + ': RPC ने गलत जवाब दिया (HTTP ' + res.status + ')'); }
  if (j && j.error) {
    const msg = String(j.error.message || 'rpc error');
    const e = new RpcError(msg);
    e.transient = !/revert/i.test(msg) && (res.status === 429 || res.status >= 500 || [-32005, -32016, -32603].includes(j.error.code) ||
      /rate|limit|too many|timeout|timed out|unavailable|overload|capacity|busy|try again|internal/i.test(msg));
    throw e;
  }
  if (!res.ok) throw transientError(method + ': HTTP ' + res.status);
  return j ? j.result : undefined;
}
async function rpc(cfg, method, params, opts = {}) {
  if (!cfg.urls) { cfg.urls = [cfg.rpc, ...FALLBACK_RPCS.filter((u) => u !== cfg.rpc)]; cfg.rpcIdx = 0; cfg.limited = new Set(); }
  let last;
  const tries = Math.min(cfg.urls.length, 5);
  for (let attempt = 0; attempt < tries; attempt++) {
    for (let k = 0; k < cfg.urls.length && cfg.limited.has(cfg.urls[cfg.rpcIdx % cfg.urls.length]) && cfg.limited.size < cfg.urls.length; k++) cfg.rpcIdx++;
    const url = cfg.urls[cfg.rpcIdx % cfg.urls.length];
    try {
      const r = await rpcOnce(cfg, url, method, params);
      if (!(opts.nonEmpty && (r == null || r === '0x'))) return r;
      last = transientError(method + ': खाली जवाब');
    } catch (e) {
      last = e;
      if (!e.transient) throw e;
      if (/429|rate|limit|too many/i.test(e.message)) cfg.limited.add(url);
    }
    cfg.rpcIdx++;
    if (attempt < tries - 1) await sleep(cfg.limited.size >= cfg.urls.length ? 1500 + attempt * 1000 : 300);
  }
  throw last;
}

// ---------------- Multicall3: कई eth_call एक अनुरोध में ----------------
function encodeAggregate3(calls) {
  const tuples = calls.map((c) => {
    const data = strip0x(c.data);
    const len = data.length / 2;
    return encAddr(c.to) + encUint(1) + encUint(96) + encUint(len) + data.padEnd(Math.ceil(len / 32) * 64, '0');
  });
  let head = '', body = '', off = calls.length * 32;
  for (const t of tuples) { head += encUint(off); body += t; off += t.length / 2; }
  return SEL.aggregate3 + encUint(32) + encUint(calls.length) + head + body;
}
function decodeAggregate3(hex, n) {
  const h = strip0x(hex);
  const w = (pos) => BigInt('0x' + (h.slice(pos * 2, pos * 2 + 64) || '0'));
  const arr = Number(w(0));
  if (Number(w(arr)) !== n) throw transientError('Multicall: जवाब अधूरा');
  const base = arr + 32;
  const out = [];
  for (let k = 0; k < n; k++) {
    const t = base + Number(w(base + k * 32));
    const ok = w(t) === 1n;
    const d = t + Number(w(t + 32));
    const len = Number(w(d));
    out.push({ ok, data: '0x' + h.slice((d + 32) * 2, (d + 32 + len) * 2) });
  }
  return out;
}
async function multiCall(cfg, items) {
  if (!items.length) return [];
  let res = null;
  if (!cfg.noMulticall) {
    try {
      const hex = await rpc(cfg, 'eth_call', [{ to: cfg.multicall, data: encodeAggregate3(items) }, 'latest']);
      if (hex == null || strip0x(hex) === '') cfg.noMulticall = true;
      else res = decodeAggregate3(hex, items.length);
    } catch (e) {
      if (e.transient) throw new Error('RPC से पढ़ नहीं पाए: ' + e.message);
      cfg.noMulticall = true;
    }
  }
  if (res) {
    return res.map((r, k) => {
      if (!r.ok || r.data === '0x') throw new Error(items[k].what + ' नहीं पढ़ पाए');
      return r.data;
    });
  }
  const out = [];
  for (const it of items) {
    try { out.push(await rpc(cfg, 'eth_call', [{ to: it.to, data: it.data }, 'latest'], { nonEmpty: true })); }
    catch (e) { throw new Error(it.what + ' नहीं पढ़ पाए: ' + e.message); }
  }
  return out;
}

// ---------------- कॉन्ट्रैक्ट से सौदे पढ़ना ----------------
// deals(id): buyer, seller, amount, terms, report, createdAt, deliverBy, reviewBy, resolveBy, reviewPeriod, resolvePeriod, status
function decodeDeal(id, hex) {
  if (strip0x(hex).length < 12 * 64) throw new Error('सौदा #' + id + ' का जवाब अधूरा');
  return {
    id, buyer: addrAt(hex, 0), seller: addrAt(hex, 1), amount: wordAt(hex, 2),
    createdAt: Number(wordAt(hex, 5)), deliverBy: Number(wordAt(hex, 6)), reviewBy: Number(wordAt(hex, 7)), resolveBy: Number(wordAt(hex, 8)), status: Number(wordAt(hex, 11)),
  };
}
async function readChain(cfg, st) {
  const [vHex, cHex] = await multiCall(cfg, [
    { what: 'VERSION', to: cfg.escrow, data: SEL.VERSION },
    { what: 'dealsCount', to: cfg.escrow, data: SEL.dealsCount },
  ]);
  const version = decodeString(vHex);
  if (version !== EXPECTED_VERSION) throw new Error('कॉन्ट्रैक्ट का VERSION "' + version + '" है, "' + EXPECTED_VERSION + '" चाहिए। ESCROW पता जाँचें।');
  const count = Number(wordAt(cHex, 0));
  const from = Math.min(st.scanFrom, count);
  const end = Math.min(count, from + MAX_SCAN);
  const ids = [];
  for (let i = from; i < end; i++) ids.push(i);
  for (const k of new Set([...Object.keys(st.disputes), ...Object.keys(st.sales)])) { // पहले की शिकायतें और बिक्री, जो इस खिड़की से बाहर हैं
    const i = Number(k);
    if (Number.isInteger(i) && i >= 0 && i < count && (i < from || i >= end)) ids.push(i);
  }
  const deals = new Map();
  for (let k = 0; k < ids.length; k += BATCH) {
    const chunk = ids.slice(k, k + BATCH);
    const res = await multiCall(cfg, chunk.map((i) => ({ what: 'सौदा #' + i, to: cfg.escrow, data: SEL.deals + encUint(i) })));
    chunk.forEach((i, j) => deals.set(i, decodeDeal(i, res[j])));
  }
  const disputed = [...deals.values()].filter((d) => d.status === 3);
  if (disputed.length) {
    const res = await multiCall(cfg, disputed.map((d) => ({ what: 'सौदे #' + d.id + ' का जज', to: cfg.escrow, data: SEL.dealArbiter + encUint(d.id) })));
    disputed.forEach((d, j) => { d.arbiter = addrAt(res[j], 0); });
  }
  return { version, count, from, end, deals };
}
// इस सौदे पर आगे नज़र चाहिए? (उसमें अभी शिकायत हो सकती है, या चल रही है)
function needsWatch(d, now) {
  if (d.status === 1) return now <= d.deliverBy;               // माल अभी आ सकता है, फिर शिकायत भी
  if (d.status === 2) return now <= d.reviewBy;                // शिकायत अभी हो सकती है
  if (d.status === 3) return now <= d.resolveBy + WATCH_AFTER; // शिकायत चल रही है
  return false;                                                // पूरा या पैसा वापस: अब कुछ नहीं बदलेगा
}
// अपनी दुकान का सौदा, जिसकी सूचना अभी पहुँची नहीं (जैसे Telegram कुछ देर बंद था): 7 दिन तक उसे पीछे न छोड़ो
function saleUnsent(cfg, st, d, now) {
  return cfg.sellers.includes(lower(d.seller)) && !st.sales[String(d.id)] && st.saleFrom != null && d.id >= st.saleFrom && now <= d.createdAt + SALE_KEEP;
}
function nextScanFrom(cfg, st, chain, now) {
  for (let i = chain.from; i < chain.end; i++) {
    const d = chain.deals.get(i);
    if (needsWatch(d, now) || saleUnsent(cfg, st, d, now)) return i;
  }
  return chain.end;
}

// ---------------- सूचनाओं के पाठ ----------------
const writeLink = (cfg) => 'https://basescan.org/address/' + cfg.escrow + '#writeContract';
function msgNew(cfg, d, now) {
  return {
    title: '⚠️ AIC: नई शिकायत, सौदा #' + d.id,
    text: [
      'रकम: ' + usdc(d.amount),
      'खरीदार: ' + who(d.buyer),
      'बेचने वाला: ' + who(d.seller),
      'जज: ' + (d.arbiter ? who(d.arbiter) : '?'),
      'फ़ैसले का आख़िरी समय: ' + fmtTime(d.resolveBy) + ' (' + left(d.resolveBy - now) + ' बचे)',
      'समय पर फ़ैसला न हुआ, तो पैसा खरीदार को लौट जाएगा।',
      'फ़ैसला: जज वाले वॉलेट से BaseScan पर Write Contract → resolve, dealId = ' + d.id + ', sellerWins = true (बेचने वाला जीता) या false (खरीदार जीता)।',
      writeLink(cfg),
    ].join('\n'),
  };
}
function msgReminder(cfg, d, now, lastDay) {
  return {
    title: (lastDay ? '⏰ आख़िरी 24 घंटे: ' : '🔔 याद: ') + 'शिकायत #' + d.id + ' का फ़ैसला बाकी',
    text: [
      'रकम: ' + usdc(d.amount) + ' · जज: ' + (d.arbiter ? who(d.arbiter) : '?'),
      'आख़िरी समय: ' + fmtTime(d.resolveBy) + ' (' + left(d.resolveBy - now) + ' बचे)',
      'फ़ैसला: Write Contract → resolve(' + d.id + ', true या false)',
      writeLink(cfg),
    ].join('\n'),
  };
}
function msgExpired(cfg, d) {
  return {
    title: '⌛ शिकायत #' + d.id + ': फ़ैसले का समय निकल गया',
    text: [
      'रकम: ' + usdc(d.amount) + ' · खरीदार: ' + who(d.buyer),
      'समय ' + fmtTime(d.resolveBy) + ' पर निकल गया। जज अब फ़ैसला नहीं कर सकता।',
      'कोई भी refundAfterNoDecision(' + d.id + ') चलाकर पैसा खरीदार को लौटा सकता है।',
    ].join('\n'),
  };
}
function msgDone(cfg, d, rec) {
  const how = d.status === 4 ? 'बेचने वाले के पक्ष में फ़ैसला, पैसा बेचने वाले को गया'
    : rec.expired ? 'समय निकलने पर पैसा खरीदार को लौटा' : 'खरीदार के पक्ष में फ़ैसला, पैसा खरीदार को लौटा';
  return {
    title: '✅ शिकायत #' + d.id + ' निपट गई',
    text: [how + '।', 'रकम: ' + usdc(d.amount), 'खरीदार: ' + who(d.buyer) + ' · बेचने वाला: ' + who(d.seller)].join('\n'),
  };
}

// ---------------- (क) नई बिक्री: सूचनाओं के पाठ ----------------
const nameOf = (a) => NAMES[lower(a)] || short(a);
const sellerPage = (cfg) => (cfg.shop ? cfg.shop + '/seller' : 'अपने x402 सर्वर का /seller पेज');
function msgSale(cfg, d, now) {
  return {
    title: '🛒 AIC: नई बिक्री, सौदा #' + d.id,
    text: [
      'रकम: ' + usdc(d.amount),
      'खरीदार: ' + who(d.buyer),
      'बेचने वाला: ' + who(d.seller),
      'माल दर्ज करने का आख़िरी समय: ' + fmtTime(d.deliverBy) + ' (' + left(d.deliverBy - now) + ' बचे)',
      'अब क्या करें: लैपटॉप पर नीचे वाला पेज खोलें, MetaMask में ' + nameOf(d.seller) + ' जोड़ें, और सौदा #' + d.id + ' पर deliver दबाएँ।',
      'समय पर न हुआ, तो पैसा खरीदार को लौट सकता है और इस खाते पर "late" का निशान लगेगा।',
      sellerPage(cfg),
      'रकम आपके दाम से कम हो, या सौदा आपकी दुकान का न लगे, तो deliver न करें। BaseScan पर rejectDeal(' + d.id + ') से पैसा लौटा दें, कोई निशान नहीं लगता।',
    ].join('\n'),
  };
}
function msgSaleRemind(cfg, d, now, last) {
  return {
    title: (last ? '⏰ 3 घंटे से कम बचे: ' : '🔔 याद: ') + 'सौदा #' + d.id + ' का माल दर्ज करना बाकी',
    text: [
      'रकम: ' + usdc(d.amount) + ' · खरीदार: ' + who(d.buyer),
      'आख़िरी समय: ' + fmtTime(d.deliverBy) + ' (' + left(d.deliverBy - now) + ' बचे)',
      nameOf(d.seller) + ' से deliver दबाएँ: ' + sellerPage(cfg),
    ].join('\n'),
  };
}
function msgSaleLate(cfg, d) {
  return {
    title: '⌛ सौदा #' + d.id + ': माल दर्ज करने का समय निकल गया',
    text: [
      'समय ' + fmtTime(d.deliverBy) + ' पर निकल गया, अब deliver नहीं हो सकता।',
      'कोई भी refundNoDelivery(' + d.id + ') चला सकता है। तब पैसा खरीदार को लौटेगा और ' + nameOf(d.seller) + ' पर "late" का निशान लगेगा।',
      'निशान से बचने के लिए उससे पहले ' + nameOf(d.seller) + ' से BaseScan पर rejectDeal(' + d.id + ') चलाएँ: पैसा खरीदार को लौटेगा, निशान नहीं लगेगा।',
      writeLink(cfg),
    ].join('\n'),
  };
}
function msgClaim(cfg, d) {
  return {
    title: '💰 सौदा #' + d.id + ': अब पैसा ले सकते हैं',
    text: [
      'खरीदार ने जाँच के समय (' + fmtTime(d.reviewBy) + ' तक) कुछ नहीं कहा।',
      'रकम: ' + usdc(d.amount),
      nameOf(d.seller) + ' से "पैसा लें (claimAfterReview)" दबाएँ: ' + sellerPage(cfg),
    ].join('\n'),
  };
}
function msgSaleDone(cfg, d, rec) {
  if (d.status === 4) {
    return { title: '✅ सौदा #' + d.id + ' पूरा, पैसा मिल गया', text: [usdc(d.amount) + ' ' + nameOf(d.seller) + ' को मिला।', 'खरीदार: ' + who(d.buyer)].join('\n') };
  }
  return {
    title: '↩️ सौदा #' + d.id + ': पैसा खरीदार को लौटा',
    text: [usdc(d.amount) + ' ' + who(d.buyer) + ' को लौटा।', rec && rec.late ? 'माल समय पर दर्ज नहीं हुआ था।' : 'सौदा लौटाया गया।'].join('\n'),
  };
}
// अपनी दुकान के हर सौदे पर इस बारी में कौन-सी सूचना जानी है (apply का नियम नीचे buildEvents जैसा)।
// st.sales[id] = { first, h12, h3, late, claim, disputed, done }
function buildSaleEvents(cfg, st, chain, now) {
  const ev = [];
  for (const d of [...chain.deals.values()].sort((a, b) => a.id - b.id)) {
    if (!cfg.sellers.includes(lower(d.seller))) continue;
    const k = String(d.id);
    const rec = st.sales[k];
    const add = (kind, msg, apply) => ev.push({ id: d.id, kind, ...msg, apply });
    const quiet = (kind, apply) => ev.push({ id: d.id, kind, silent: true, apply });
    if (!rec) {
      if (d.status === 1 && now <= d.deliverBy) {
        const l = d.deliverBy - now;
        add('sale', msgSale(cfg, d, now), () => { st.sales[k] = { first: now, h12: l <= SALE_H12, h3: l <= SALE_H3 }; });
      } else if (d.status === 1) {
        if (now <= d.deliverBy + FORGET_AFTER) add('salelate', msgSaleLate(cfg, d), () => { st.sales[k] = { first: now, h12: true, h3: true, late: true }; });
      } else if (d.status === 2 || d.status === 3) {
        quiet('track', () => { st.sales[k] = { first: now, h12: true, h3: true, disputed: d.status === 3 }; }); // माल दर्ज हो चुका: बस नज़र रखो
      } else if (st.saleFrom != null && d.id >= st.saleFrom) {
        add('saledone', msgSaleDone(cfg, d, null), () => { st.sales[k] = { first: now, done: true }; }); // दो जाँचों के बीच ही बना और निपट गया
      }
      continue;
    }
    if (rec.done) continue;
    if (d.status === 1) {
      const l = d.deliverBy - now;
      if (l < 0) { if (!rec.late) add('salelate', msgSaleLate(cfg, d), () => { rec.late = true; }); }
      else if (l <= SALE_H3 && !rec.h3) add('sale3h', msgSaleRemind(cfg, d, now, true), () => { rec.h12 = true; rec.h3 = true; });
      else if (l <= SALE_H12 && !rec.h12) add('sale12h', msgSaleRemind(cfg, d, now, false), () => { rec.h12 = true; });
    } else if (d.status === 2) {
      if (now > d.reviewBy && !rec.claim) add('claim', msgClaim(cfg, d), () => { rec.claim = true; });
    } else if (d.status === 3) {
      if (!rec.disputed) quiet('track', () => { rec.disputed = true; }); // शिकायत की सूचनाएँ buildEvents से जाती हैं
    } else if (rec.disputed) quiet('track', () => { rec.done = true; });  // निपटने की सूचना भी वहीं से
    else add('saledone', msgSaleDone(cfg, d, rec), () => { rec.done = true; });
  }
  for (const k of Object.keys(st.sales)) { // निपटे सौदे, जिनसे खिड़की आगे निकल चुकी, याद से हटें
    if (st.sales[k].done && Number(k) < st.scanFrom) ev.push({ id: Number(k), kind: 'forget', silent: true, apply: () => { delete st.sales[k]; } });
  }
  return ev;
}

// हर शिकायत पर इस बारी में कौन-सी सूचना जानी है। apply() सिर्फ़ तब चलता है जब सूचना पहुँच जाए,
// ताकि Telegram/ntfy की गड़बड़ में सूचना खोए नहीं, अगली बारी में फिर जाए।
function buildEvents(cfg, st, chain, now) {
  const ev = [];
  for (const d of [...chain.deals.values()].sort((a, b) => a.id - b.id)) {
    if (d.status !== 3) continue;
    const k = String(d.id);
    const rec = st.disputes[k];
    if (!rec) {
      if (now > d.resolveBy + WATCH_AFTER) continue; // बहुत पुरानी शिकायत, समय कब का निकल चुका
      const expired = now > d.resolveBy;
      ev.push({ id: d.id, kind: expired ? 'expired' : 'new', ...(expired ? msgExpired(cfg, d) : msgNew(cfg, d, now)),
        apply: () => { st.disputes[k] = { first: now, last: now, resolveBy: d.resolveBy, lastDay: expired || d.resolveBy - now <= LAST_DAY, expired }; } });
      continue;
    }
    if (rec.expired) continue;
    if (now > d.resolveBy) ev.push({ id: d.id, kind: 'expired', ...msgExpired(cfg, d), apply: () => { rec.expired = true; rec.last = now; } });
    else if (d.resolveBy - now <= LAST_DAY && !rec.lastDay) ev.push({ id: d.id, kind: 'lastday', ...msgReminder(cfg, d, now, true), apply: () => { rec.lastDay = true; rec.last = now; } });
    else if (now - rec.last >= REMIND_EVERY) ev.push({ id: d.id, kind: 'remind', ...msgReminder(cfg, d, now, false), apply: () => { rec.last = now; } });
  }
  for (const k of Object.keys(st.disputes)) {
    const rec = st.disputes[k];
    const d = chain.deals.get(Number(k));
    if (!d) continue;
    if (d.status === 4 || d.status === 5) ev.push({ id: d.id, kind: 'done', ...msgDone(cfg, d, rec), apply: () => { delete st.disputes[k]; } });
    else if (d.status === 3 && rec.expired && now - rec.resolveBy > FORGET_AFTER) ev.push({ id: d.id, kind: 'forget', silent: true, apply: () => { delete st.disputes[k]; } });
  }
  return ev;
}

// ---------------- सूचना भेजना ----------------
async function sendTelegram(token, chat, text) {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    });
    let j = null;
    try { j = await res.json(); } catch { j = null; }
    if (j && j.ok) return { ok: true, ch: 'Telegram' };
    return { ok: false, ch: 'Telegram', err: 'Telegram: ' + (j && j.description ? String(j.description).slice(0, 120) : 'HTTP ' + res.status) };
  } catch {
    return { ok: false, ch: 'Telegram', err: 'Telegram: नेटवर्क गड़बड़' };
  }
}
async function sendNtfy(topic, title, text) {
  try {
    const res = await fetch('https://ntfy.sh/', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic, title, message: text, priority: 4, tags: ['warning'] }),
    });
    return res.ok ? { ok: true, ch: 'ntfy' } : { ok: false, ch: 'ntfy', err: 'ntfy: HTTP ' + res.status };
  } catch {
    return { ok: false, ch: 'ntfy', err: 'ntfy: नेटवर्क गड़बड़' };
  }
}
async function notify(cfg, st, title, text) {
  const out = [];
  if (cfg.tgToken) {
    const chat = cfg.tgChatEnv || (st.tgChat && st.tgChat.id);
    out.push(chat ? await sendTelegram(cfg.tgToken, chat, title + '\n' + text) : { ok: false, ch: 'Telegram', err: 'Telegram: अभी chat नहीं मिला (अपने बॉट को Start भेजें)' });
  }
  if (cfg.ntfyTopic) out.push(await sendNtfy(cfg.ntfyTopic, title, text));
  if (!out.length) out.push({ ok: false, err: 'सूचना भेजने की जगह (TELEGRAM_TOKEN या NTFY_TOPIC) सेट नहीं' });
  return out;
}
// बॉट को सबसे आख़िर में जिसने निजी संदेश भेजा, उसी की chat id (TELEGRAM_CHAT_ID न हो तो)
async function detectTelegramChat(token) {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/getUpdates?limit=100');
    let j = null;
    try { j = await res.json(); } catch { j = null; }
    if (!j || !j.ok) return { err: 'Telegram ने टोकन नहीं माना' + (j && j.description ? ' (' + String(j.description).slice(0, 80) + ')' : ' (HTTP ' + res.status + ')') };
    const msgs = (j.result || []).map((u) => u && u.message).filter((m) => m && m.chat && m.chat.type === 'private');
    if (!msgs.length) return { none: true };
    const c = msgs[msgs.length - 1].chat;
    return { chat: { id: String(c.id), name: [c.first_name, c.last_name].filter(Boolean).join(' ') || (c.username ? '@' + c.username : 'Telegram') } };
  } catch {
    return { err: 'Telegram से बात नहीं हो पाई (नेटवर्क)' };
  }
}

// ---------------- एक जाँच ----------------
// opts.dry: सिर्फ़ देखना (पेज के लिए): कोई सूचना नहीं, हालत में कोई बदलाव नहीं।
async function check(env, source, opts = {}) {
  const cfg = readConfig(env);
  const now = nowSec();
  const r = { worker: WORKER_VERSION, source, at: now, sent: [], failed: [], open: [], sales: [], waiting: 0, error: null, cfg };
  if (!cfg.kv) { r.error = 'याददाश्त (KV) नहीं जुड़ी: Settings → Bindings में KV namespace जोड़ें, नाम STATE'; return r; }
  const st = opts.st || await loadState(cfg);
  r.st = st;
  let important = false;
  try {
    if (cfg.tgToken && !cfg.tgChatEnv && !st.tgChat) {
      const t = await detectTelegramChat(cfg.tgToken);
      if (t.chat) { st.tgChat = t.chat; important = true; } else if (t.err) r.tgError = t.err;
    }
    const chain = await readChain(cfg, st);
    r.count = chain.count;
    r.version = chain.version;
    const events = [...buildEvents(cfg, st, chain, now), ...buildSaleEvents(cfg, st, chain, now)];
    r.waiting = events.filter((e) => !e.silent).length;
    if (!opts.dry) {
      let n = 0;
      for (const e of events) {
        if (e.silent) { e.apply(); important = true; continue; }
        if (n++ >= MAX_MSGS) break;
        const res = await notify(cfg, st, e.title, e.text);
        if (res.some((x) => x.ok)) { e.apply(); important = true; r.sent.push(e.kind + ' #' + e.id); r.waiting--; }
        else r.failed.push(e.kind + ' #' + e.id + ': ' + res.map((x) => x.err).filter(Boolean).join('; '));
      }
      const nf = nextScanFrom(cfg, st, chain, now);
      // पीछे बहुत सौदे बाकी हों (या खिड़की काफ़ी आगे बढ़ी) तो तुरंत दर्ज करो, वरना घंटे वाले हिसाब से
      if (nf !== st.scanFrom && (chain.end < chain.count || nf - st.scanFrom >= 100)) important = true;
      st.scanFrom = nf;
      if (st.saleFrom == null) { st.saleFrom = chain.count; important = true; } // इससे पुराने, निपटे सौदों पर सूचना नहीं
    }
    r.sales = [...chain.deals.values()].filter((d) => cfg.sellers.includes(lower(d.seller)) && (d.status === 1 || d.status === 2)).sort((a, b) => a.id - b.id);
    r.open = [...chain.deals.values()].filter((d) => d.status === 3 && now <= d.resolveBy).sort((a, b) => a.resolveBy - b.resolveBy);
  } catch (e) {
    r.error = String((e && e.message) || e);
  }
  if (!opts.dry) {
    const prevOk = st.lastRun ? st.lastRun.ok : null;
    st.lastRun = { at: now, source, ok: !r.error, error: r.error, open: r.open.length, sent: r.sent.length, failed: r.failed.length, count: r.count ?? null };
    if (source === 'cron') st.lastCron = now;
    if (prevOk !== st.lastRun.ok) important = true;
    await saveState(cfg, st, now, important || !!opts.forceSave);
  } else if (important) {
    await saveState(cfg, st, now, true); // पेज पर Telegram chat मिली: याद रखो
  }
  return r;
}

// ---------------- पेज ----------------
const CSS = `
:root{--bg:#0f1720;--card:#16212d;--line:#263545;--text:#e6edf3;--soft:#9fb0c0;--sky:#7cc4ff;--ok:#5fd39a;--warn:#ffcf66;--bad:#ff8a80}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,-apple-system,"Segoe UI","Noto Sans Devanagari",sans-serif}
main{max-width:860px;margin:0 auto;padding:20px 16px 48px}h1{font-size:26px;margin:4px 0 2px}h2{font-size:18px;margin:26px 0 10px}
.soft{color:var(--soft)}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px;overflow-wrap:anywhere}
.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}a{color:var(--sky)}
.row{display:flex;justify-content:space-between;gap:12px;padding:3px 0}.row span:first-child{color:var(--soft)}
ul.chk{list-style:none;margin:0;padding:0}ul.chk li{padding:5px 0;border-bottom:1px solid var(--line)}ul.chk li:last-child{border-bottom:0}
button{background:var(--sky);color:#0a2540;border:0;border-radius:10px;padding:10px 16px;font-size:16px;font-weight:600;cursor:pointer;margin:6px 8px 0 0}
form{display:inline}.note{font-size:14px;color:var(--soft)}
`;
function page(title, body) {
  return new Response('<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(title) + '</title><meta name="theme-color" content="#0f1720"><style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>',
  { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
const okLi = (t) => '<li><span class="ok">✓</span> ' + t + '</li>';
const warnLi = (t) => '<li><span class="warn">!</span> ' + t + '</li>';
const badLi = (t) => '<li><span class="bad">✗</span> ' + t + '</li>';
const mask = (s) => s.slice(0, 4) + '…' + s.slice(-2);
const BACK = '<p><a href="/">← वापस</a></p>';
const BUTTONS = '<form method="post" action="/test"><button>टेस्ट सूचना भेजें</button></form><form method="post" action="/run"><button>अभी जाँचें</button></form>';

function setupList(r, now) {
  const cfg = r.cfg, st = r.st;
  const li = [];
  li.push(cfg.kv ? okLi('याददाश्त (KV: STATE) जुड़ी है') : badLi('याददाश्त (KV) नहीं जुड़ी: Settings → Bindings → Add → KV namespace, नाम <b>STATE</b>'));
  if (cfg.tgBad) li.push(badLi('TELEGRAM_TOKEN ठीक नहीं लग रहा। BotFather से मिला पूरा टोकन (जैसे 123456789:AA…) Secret में डालें।'));
  else if (cfg.tgToken) {
    if (cfg.tgChatEnv) li.push(okLi('Telegram: सूचना chat ' + esc(cfg.tgChatEnv) + ' पर जाएगी'));
    else if (st && st.tgChat) li.push(okLi('Telegram जुड़ गया: ' + esc(st.tgChat.name)));
    else if (r.tgError) li.push(badLi(esc(r.tgError)));
    else li.push(warnLi('Telegram में अपना नया बॉट खोलें और <b>Start</b> दबाएँ (या hi लिखें), फिर यह पेज दोबारा खोलें।'));
  }
  if (cfg.ntfyBad) li.push(badLi('NTFY_TOPIC में सिर्फ़ अंग्रेज़ी अक्षर, अंक, - या _ हों, और 10 से 64 तक।'));
  else if (cfg.ntfyTopic) li.push(okLi('ntfy: topic ' + esc(mask(cfg.ntfyTopic))));
  if (cfg.sellerBad) li.push(badLi('SELLER में कोई पता ठीक नहीं। पूरा 0x वाला पता डालें (एक से ज़्यादा हों तो कॉमा से अलग)।'));
  li.push(okLi('नई बिक्री की नज़र: ' + cfg.sellers.map((a) => esc(who(a))).join(', ')));
  if (!cfg.tgToken && !cfg.ntfyTopic && !cfg.tgBad && !cfg.ntfyBad) li.push(badLi('सूचना कहाँ जाए, ये अभी सेट नहीं: Telegram के लिए Secret <b>TELEGRAM_TOKEN</b>, या ntfy के लिए Text variable <b>NTFY_TOPIC</b>।'));
  if (st) {
    if (!st.lastCron) li.push(warnLi('अपने-आप जाँच अभी दर्ज नहीं हुई। Settings → Trigger events (Cron Triggers) में <b>हर 15 मिनट</b> जोड़ें। जोड़ने के 15 मिनट के अंदर पहली जाँच दर्ज होगी।'));
    else if (now - st.lastCron > 2 * 3600 + 900) li.push(warnLi('अपने-आप जाँच ' + left(now - st.lastCron) + ' से दर्ज नहीं हुई। Cron Trigger देखें।'));
    else li.push(okLi('अपने-आप जाँच चल रही है (आख़िरी दर्ज: ' + fmtTime(st.lastCron) + '; हर घंटे दर्ज होती है)'));
  }
  return '<ul class="chk">' + li.join('') + '</ul>';
}

async function statusPage(env) {
  const r = await check(env, 'page', { dry: true });
  const now = r.at;
  let h = '<h1>AIC अलर्ट</h1><div class="soft">आपकी दुकान की नई बिक्री और AICMarketV3 v1.4 की शिकायतें, दोनों की सूचना फ़ोन पर · Base मेननेट · सिर्फ़ ब्लॉकचेन पढ़ता है, कोई चाबी नहीं</div>';
  h += '<h2>सेटअप</h2><div class="card">' + setupList(r, now) + '</div>';
  h += '<h2>कॉन्ट्रैक्ट</h2><div class="card">' +
    '<div class="row"><span>एस्क्रो</span><span class="mono"><a href="https://basescan.org/address/' + esc(r.cfg.escrow) + '">' + esc(short(r.cfg.escrow)) + '</a></span></div>' +
    (r.version ? '<div class="row"><span>VERSION</span><span class="ok">' + esc(r.version) + '</span></div>' : '') +
    (r.count != null ? '<div class="row"><span>कुल सौदे</span><span>' + r.count + '</span></div>' : '') +
    (r.error ? '<div class="bad">गड़बड़: ' + esc(r.error) + '</div>' : '') + '</div>';
  h += '<h2>चल रही बिक्री</h2>';
  if (!r.sales.length) h += '<div class="card soft">' + (r.error ? 'पढ़ नहीं पाए।' : 'अभी कोई खुली बिक्री नहीं।') + '</div>';
  for (const d of r.sales) {
    const what = d.status === 1 ? (now <= d.deliverBy ? ['warn', 'माल दर्ज करना बाकी: ' + fmtTime(d.deliverBy) + ' तक (' + left(d.deliverBy - now) + ' बचे)'] : ['bad', 'माल दर्ज करने का समय निकल गया (' + fmtTime(d.deliverBy) + ')'])
      : now <= d.reviewBy ? ['ok', 'माल दर्ज है, खरीदार की जाँच ' + fmtTime(d.reviewBy) + ' तक'] : ['ok', 'खरीदार चुप रहा, अब पैसा ले सकते हैं'];
    h += '<div class="card"><b>सौदा #' + d.id + '</b> · ' + esc(usdc(d.amount)) +
      '<div class="row"><span>खरीदार</span><span>' + esc(who(d.buyer)) + '</span></div>' +
      '<div class="row"><span>बेचने वाला</span><span>' + esc(who(d.seller)) + '</span></div>' +
      '<div class="' + what[0] + '">' + esc(what[1]) + '</div>' +
      (r.cfg.shop ? '<div class="note"><a href="' + esc(r.cfg.shop) + '/seller">बेचने वाले का पेज</a> (लैपटॉप पर, MetaMask के साथ)</div>' : '') + '</div>';
  }
  h += '<h2>खुली शिकायतें</h2>';
  if (!r.open.length) h += '<div class="card soft">' + (r.error ? 'पढ़ नहीं पाए।' : 'अभी कोई खुली शिकायत नहीं।') + '</div>';
  for (const d of r.open) {
    h += '<div class="card"><b>सौदा #' + d.id + '</b> · ' + esc(usdc(d.amount)) +
      '<div class="row"><span>खरीदार</span><span>' + esc(who(d.buyer)) + '</span></div>' +
      '<div class="row"><span>बेचने वाला</span><span>' + esc(who(d.seller)) + '</span></div>' +
      '<div class="row"><span>जज</span><span>' + esc(d.arbiter ? who(d.arbiter) : '?') + '</span></div>' +
      '<div class="row"><span>फ़ैसले का आख़िरी समय</span><span class="warn">' + esc(fmtTime(d.resolveBy)) + ' (' + esc(left(d.resolveBy - now)) + ' बचे)</span></div>' +
      '<div class="note">फ़ैसला: जज वाले वॉलेट से <a href="' + esc(writeLink(r.cfg)) + '">BaseScan → Write Contract</a> → resolve(' + d.id + ', true या false)। true = बेचने वाला जीता, false = खरीदार जीता।</div></div>';
  }
  if (r.waiting > 0) h += '<div class="card warn">' + r.waiting + ' सूचना भेजनी बाकी है। अगली जाँच में जाएगी, या "अभी जाँचें" दबाएँ।</div>';
  const lr = r.st && r.st.lastRun;
  if (lr) h += '<div class="card note">पिछली दर्ज जाँच: ' + esc(fmtTime(lr.at)) + ' (' + (lr.source === 'cron' ? 'अपने-आप' : 'बटन से') + ')' +
    (lr.ok ? ' · ठीक' : ' · <span class="bad">गड़बड़: ' + esc(lr.error || '') + '</span>') + '</div>';
  h += BUTTONS;
  h += '<p class="note">हर 15 मिनट में अपने-आप जाँच होती है। नई बिक्री पर एक सूचना, माल दर्ज न हो तो 12 और 3 घंटे बचने पर याद, और निपटने पर आख़िरी सूचना। नई शिकायत पर एक सूचना, फ़ैसला बाकी हो तो हर 24 घंटे पर याद, आख़िरी 24 घंटे में एक बार और, और निपटने पर आख़िरी सूचना। ' +
    'इस वर्कर में कोई प्राइवेट की नहीं; ये कोई ट्रांजैक्शन नहीं भेजता। कॉन्ट्रैक्ट और ये कोड ऑडिट नहीं हुए हैं।</p>';
  h += '<p class="note">' + WORKER_VERSION + '</p>';
  return page('AIC अलर्ट', h);
}

async function testPage(env) {
  const cfg = readConfig(env);
  const now = nowSec();
  if (!cfg.kv) return page('टेस्ट सूचना', '<h1>टेस्ट सूचना</h1><div class="card bad">पहले याददाश्त (KV) जोड़ें: Settings → Bindings, नाम STATE।</div>' + BACK);
  const st = await loadState(cfg);
  if (now - (st.testAt || 0) < TEST_GAP) return page('टेस्ट सूचना', '<h1>टेस्ट सूचना</h1><div class="card warn">अभी-अभी टेस्ट हुआ है। ' + left(TEST_GAP - (now - st.testAt)) + ' बाद फिर दबाएँ।</div>' + BACK);
  if (cfg.tgToken && !cfg.tgChatEnv && !st.tgChat) { const t = await detectTelegramChat(cfg.tgToken); if (t.chat) st.tgChat = t.chat; }
  st.testAt = now;
  const res = await notify(cfg, st, '✅ AIC अलर्ट: टेस्ट सूचना', 'यह जाँच वाली सूचना है। नई बिक्री या शिकायत आने पर ऐसी ही सूचना यहाँ आएगी।\n' + fmtTime(now));
  await saveState(cfg, st, now, true);
  const lines = res.map((x) => (x.ok ? '<div class="ok">✓ ' + esc(x.ch) + ' पर भेज दी। फ़ोन देखें।</div>' : '<div class="bad">✗ ' + esc(x.err || 'नहीं गई') + '</div>')).join('');
  return page('टेस्ट सूचना', '<h1>टेस्ट सूचना</h1><div class="card">' + lines + '</div>' + BACK);
}

async function runPage(env) {
  const cfg = readConfig(env);
  const now = nowSec();
  if (!cfg.kv) return page('जाँच', '<h1>जाँच</h1><div class="card bad">पहले याददाश्त (KV) जोड़ें: Settings → Bindings, नाम STATE।</div>' + BACK);
  const st = await loadState(cfg);
  if (now - (st.runAt || 0) < RUN_GAP) return page('जाँच', '<h1>जाँच</h1><div class="card warn">अभी-अभी जाँच हुई है। थोड़ी देर बाद फिर दबाएँ।</div>' + BACK);
  st.runAt = now;
  const r = await check(env, 'button', { st, forceSave: true });
  let h = '<h1>जाँच हो गई</h1><div class="card">';
  if (r.error) h += '<div class="bad">गड़बड़: ' + esc(r.error) + '</div>';
  else h += '<div class="ok">✓ ' + r.count + ' सौदों वाला कॉन्ट्रैक्ट पढ़ा। चल रही बिक्री: ' + r.sales.length + '। खुली शिकायतें: ' + r.open.length + '।</div>';
  if (r.sent.length) h += '<div>भेजी गई सूचनाएँ: ' + esc(r.sent.join(', ')) + '</div>';
  if (r.failed.length) h += '<div class="bad">नहीं गईं: ' + esc(r.failed.join(' | ')) + '</div>';
  if (!r.error && !r.sent.length && !r.failed.length) h += '<div class="soft">कोई नई सूचना भेजने लायक बात नहीं।</div>';
  return page('जाँच', h + '</div>' + BACK);
}

function logLine(r) {
  return JSON.stringify({ worker: r.worker, source: r.source, at: r.at, count: r.count ?? null, open: r.open.length, sales: r.sales.length, sent: r.sent, failed: r.failed, error: r.error });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/test' || url.pathname === '/run') {
      if (request.method !== 'POST') return Response.redirect(url.origin + '/', 303);
      return url.pathname === '/test' ? testPage(env) : runPage(env);
    }
    if (url.pathname === '/api/status') {
      const r = await check(env, 'api', { dry: true });
      const pub = {
        worker: r.worker, escrow: r.cfg.escrow, version: r.version || null, deals: r.count ?? null, error: r.error,
        channels: { telegram: !!r.cfg.tgToken, ntfy: !!r.cfg.ntfyTopic }, kv: !!r.cfg.kv,
        lastCron: r.st ? r.st.lastCron || null : null, waiting: r.waiting,
        sellers: r.cfg.sellers, sales: r.sales.map((d) => ({ id: d.id, amount: d.amount.toString(), buyer: d.buyer, seller: d.seller, status: d.status === 1 ? 'Funded' : 'Delivered', deliverBy: d.deliverBy, reviewBy: d.reviewBy || null })),
        open: r.open.map((d) => ({ id: d.id, amount: d.amount.toString(), buyer: d.buyer, seller: d.seller, arbiter: d.arbiter || null, resolveBy: d.resolveBy })),
      };
      return new Response(JSON.stringify(pub, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (url.pathname !== '/') return new Response('Not found', { status: 404 });
    return statusPage(env);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(check(env, 'cron').then((r) => console.log(logLine(r))));
  },
};
