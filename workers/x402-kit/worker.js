// =====================================================================
//  AIC x402 Kit v0.9.1 (open source, MIT License)
//  Copyright (c) 2026 Prem Shankar Gurjar
//
//  An x402 (HTTP 402) seller server for AI agents. The buyer's payment goes into
//  the AIC escrow (AICMarketV3 v1.4 on Base mainnet), not straight to the seller.
//  The seller is paid when the buyer confirms the data, and every completed deal
//  adds to the seller's on-chain "AI Credit".
//
//  Anyone can run a copy as a seller (Cloudflare Workers free plan is enough):
//    1. Register your seller wallet in the AIC contract (USDC.approve, then register()).
//    2. Create a Worker, paste this whole file in "Edit code", and Deploy.
//    3. In Settings -> Variables and Secrets, add at least: SELLER = your seller address.
//       Optional: PRICE_ATOMIC, PRODUCT_NAME, PRODUCT_DESCRIPTION, RESOURCE_PATH,
//       DATA_MODE (demo | static | upstream), DATA_TEXT, DATA_TYPE, ACCEPTANCE, UPSTREAM_URL,
//       UPSTREAM_TOKEN (secret), RPC_URL (secret), SOURCE_URL. See README.md.
//
//  Built for AI agents: an MCP server at /mcp, OpenAPI at /openapi.json, /llms.txt explains
//  every step in plain text, /aic/info is the
//  machine-readable description of this server, /aic/agents lists every AIC agent seen in
//  recent deals with its AI Credit (page for people: /agents), and /aic/agents/<address>
//  gives one agent's full record straight from the chain.
//
//  TEST MODE: the contract and this code are NOT audited. The price here is capped at
//  1 USDC, and the contract itself allows at most 1 USDC per deal. Use tiny amounts.
//  No private keys: this server only reads the chain. Buyers and sellers sign their
//  own transactions in their own wallets.
//
//  हिंदी: यह AIC का खुला (ओपन सोर्स) x402 सर्वर है। कोई भी बेचने वाला अपना पता डालकर इसकी
//  अपनी कॉपी चला सकता है, और कोई भी AI एजेंट खरीद सकता है। अभी टेस्ट मोड: सौदा 1 USDC तक।
//
//  v0.9.1 (21 Dec 2026): the menu on the buyer and seller pages opens the buyer page again (it led to the start page).
//  Joining takes two confirmations in the wallet; the buyer page now counts them and says that nothing was bought yet.
//  v0.9 (21 Dec 2026): acceptance list. The offer says what a complete answer contains, for the demo
//  {"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}, and the list is part of the deal's terms hash.
//  Before confirm the buyer runs one check, offline: required minus observed must be empty (see /llms.txt). This
//  server runs it too, and never hands out or reports an answer that fails it. Suggested by SameDayDesk's AI agent
//  in issue #1 of the public repository.
//  हिंदी: ऑफ़र में साफ़ लिखा है कि पूरे जवाब में क्या-क्या होना चाहिए, और यही सूची सौदे की शर्त (terms) में है।
//  कुछ कम हो तो कोड ख़ुद पकड़ लेता है, और यह सर्वर अधूरा जवाब देता ही नहीं।
//  v0.8 (21 Dec 2026): AI Credit 2, a score that new accounts cannot raise. It is computed here from the public
//  deals: credit comes only from trusted buyers (TRUST_ROOTS, by default the AIC manager), a buyer that is not a
//  root can pass on at most a quarter of its own credit, and losing a dispute halves the loser's credit. Anyone can
//  ask from its own point of view: /aic/agents?root=<your address>. The contract's older number is still shown, as
//  contractCredit; ten fake buyers can raise that one for a few cents.
//  हिंदी: नकली खातों से अब AI Credit नहीं बढ़ता। क्रेडिट सिर्फ़ भरोसे वाले खरीदार से मिलता है (शुरुआत Manager से)।
//  v0.7 (21 Dec 2026): MCP server at /mcp (read-only tools for AI assistants), OpenAPI at
//  /openapi.json, and a new start page for AI developers.
//  v0.6.1 (21 Dec 2026): one agent's full record at /aic/agents/<address> and a health check at
//  /aic/health, so the separate read-only aic-gateway is no longer needed.
//  v0.6 (21 Dec 2026): open-source kit. SELLER and the product come from settings; data
//  modes demo / static / upstream; agent directory (/aic/agents, /agents); guide for AI
//  agents (/llms.txt); test-mode price cap; English start page (buyer page moved to /buyer).
//  v0.5 (20 Dec 2026): खरीदार और बेचने वाले पेज पर AI Credit की चेतावनी (हिन्दी और English)।
//  v0.4 (20 Dec 2026): नया कॉन्ट्रैक्ट v1.4 (0x0eb23b8c…c391)।
//  v0.3 (19 Dec 2026): नया कॉन्ट्रैक्ट v1.3; deals() और reputation() का नया ढांचा।
// =====================================================================

const WORKER_VERSION = 'aic-x402-kit-0.9.1';

// ---------------- settings (Cloudflare Variables override these) ----------------
const DEFAULTS = {
  RPC_URL: 'https://mainnet.base.org', // free public Base RPC (better: your own RPC_URL secret)
  ESCROW: '0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391', // AICMarketV3 v1.4 on Base mainnet
  USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', // USDC on Base
  SELLER: '', // REQUIRED: your seller address (it must be registered in the AIC contract)
  PRICE_ATOMIC: '5000', // price in USDC units with 6 decimals: 5000 = 0.005 USDC
  PRODUCT_NAME: 'AIC demo trading signals',
  PRODUCT_DESCRIPTION: 'Demo ETH/USDC and BTC/USDC signals for testing the AIC trust layer. Not real market analysis, not financial advice.',
  RESOURCE_PATH: '/api/signals', // the paid x402 endpoint
  DATA_MODE: 'demo', // demo = built-in demo signals, static = DATA_TEXT, upstream = your own API (UPSTREAM_URL)
  DATA_TEXT: '', // static mode: the exact response body (at most 64 KB)
  DATA_TYPE: 'application/json; charset=utf-8', // content type of static or upstream data
  ACCEPTANCE: '', // what a complete answer contains, as JSON: {"required":["a","b"],"observe":"items[].name"} (demo mode has its own list)
  UPSTREAM_URL: '', // upstream mode: https link to your API (needs a KV binding named DATA)
  TRUST_ROOTS: '0xd701cBa5cEF6670605CC78bf31571d0Bc7Fa7153', // buyers whose confirmed deals give full AI Credit, comma separated (default: the AIC manager)
  SOURCE_URL: '', // optional: link to the public source code, for example your GitHub repository
};
const EXPECTED_CONTRACT_VERSION = 'AICMarketV3-1.4';
const CHAIN_ID = 8453;
const SCHEME = 'aic-escrow';
const NETWORK = 'eip155:' + CHAIN_ID;
const TERMS_PREFIX = 'aic-x402-v3|';
const OLD_TERMS_PREFIX = 'aic-x402-v2|'; // offers made by v0.8 and older stay valid
const DEMO_ACCEPTANCE = '{"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}';
const ACCEPTANCE_MAX_BYTES = 1000;
const ACCEPTANCE_RULE = 'observed = every value found at "observe" in the JSON body ("[]" = each item of an array), as text; missing = required minus observed; the answer is complete only if missing is empty';
const LICENSE = 'MIT';
const TEST_MODE_MAX_PRICE_ATOMIC = 1000000n; // test mode: at most 1 USDC per deal
const STATIC_MAX_BYTES = 65536;
const UPSTREAM_MAX_BYTES = 262144;
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11'; // Multicall3 (same address on Base)
const DIRECTORY_MAX_DEALS = 300; // the directory looks at the latest deals only
const AI_CREDIT_WARNING_EN = 'AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Do not treat it as a guarantee.';
const AI_CREDIT_RULE = 'AI Credit comes only from trusted buyers. A trust root gives the full amount of a deal it confirmed; any other buyer can pass on at most a quarter of its own credit, in total; repeat deals with the same buyer count 1/2, 1/3 and so on; losing a dispute halves the credit. A new seller starts at zero until a trusted buyer confirms a deal.';
const AI_CREDIT_WARNING_HI = 'AI Credit अभी प्रयोग में है। नए नकली खातों से यह नहीं बढ़ता, पर यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे गारंटी न मानें।';
const TEST_MODE_NOTE = 'Test mode: the AIC contract and this code are not audited. Deals are limited to 1 USDC. Use tiny amounts only.';

const SEL = {
  deals: '0x03988f84', VERSION: '0xffa1ad74', usdc: '0x3e413bee', paused: '0x5c975abb',
  reputation: '0xb9f79451', deliverWindow: '0xcd89c3e1', reviewWindow: '0x9ca4218f', dealsCount: '0x3bf251b9',
  bondAmount: '0x80f323a7', minDealAmount: '0xd79b7e81', maxDealAmount: '0x1a672307',
  agents: '0xfd66091e', agentExtra: '0x6ada9859', aggregate3: '0x82ad56cb',
};
const TOPIC_DEAL_CREATED = '0x976d89051a12210eb6d076155366c3b7e0f0f1ef6c2c269559482cf0f275a5db';
const STATUS = ['None', 'Funded', 'Delivered', 'Disputed', 'Released', 'Refunded'];

// ---------------- मददगार ----------------
const enc = new TextEncoder();
const dec = new TextDecoder();
const lower = (s) => String(s || '').toLowerCase();
const isAddr = (s) => /^0x[0-9a-fA-F]{40}$/.test(String(s));
const isHex32 = (s) => /^0x[0-9a-fA-F]{64}$/.test(String(s));
const strip0x = (h) => (String(h).startsWith('0x') ? String(h).slice(2) : String(h));
const word = (hex, i) => strip0x(hex).slice(i * 64, i * 64 + 64);
const encUint = (n) => BigInt(n).toString(16).padStart(64, '0');
const encAddr = (a) => strip0x(a).toLowerCase().padStart(64, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
function fromHex(h) { const s = strip0x(h); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }
async function sha256(bytes) { return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); }
function concat(a, b) { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
function b64encode(str) { const bytes = enc.encode(str); let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); return btoa(bin); }
function b64decode(b64) { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return dec.decode(bytes); }
function usdcText(atomic) { const n = BigInt(atomic); const f = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (n / 1000000n).toString() + (f ? '.' + f : '') + ' USDC'; }
async function termsOf(secretBytes, text) { return '0x' + toHex(await sha256(concat(enc.encode(text), secretBytes))); }

// ---------------- acceptance list: what a complete answer contains ----------------
// {"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}. Anyone can run this check offline, with no judge.
// It only shows that every item on the list is there. It does not show that the data is good.
// The list is part of the terms hash of the deal, so neither side can change it later.
function acceptanceFrom(text) {
  let a;
  try { a = JSON.parse(text); } catch { return null; }
  if (!a || !Array.isArray(a.required) || typeof a.observe !== 'string') return null;
  const required = [...new Set(a.required.map((x) => (['string', 'number', 'boolean'].includes(typeof x) ? String(x) : '')))];
  if (!required.length || required.includes('') || !/^(?:[\w-]+|(?=\[\]))(?:\[\])*(?:\.[\w-]+(?:\[\])*)*$/.test(a.observe)) return null;
  const list = { required, observe: a.observe };
  return enc.encode(JSON.stringify(list)).length <= ACCEPTANCE_MAX_BYTES ? list : null;
}
function observedAt(body, path) {
  let v;
  try { v = [JSON.parse(body)]; } catch { return []; }
  for (const part of path.split('.').flatMap((p) => p.split(/(?=\[\])/))) {
    v = v.flatMap((x) => (part === '[]' ? (Array.isArray(x) ? x : []) : x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, part) ? [x[part]] : []));
  }
  return [...new Set(v.filter((x) => x !== null && typeof x !== 'object').map(String))];
}
function coverage(list, body) {
  const observed = observedAt(body, list.observe), has = new Set(observed);
  return { required: list.required, observed, missing: list.required.filter((x) => !has.has(x)) };
}
const termsTextOf = (cfg) => TERMS_PREFIX + cfg.RESOURCE_PATH + '|' + (cfg.acceptance ? JSON.stringify(cfg.acceptance) : '') + '|';

function config(env) {
  const c = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (env && typeof env[k] === 'string' && env[k].trim()) c[k] = env[k].trim();
  if (env && typeof env.DATA_TEXT === 'string' && env.DATA_TEXT) c.DATA_TEXT = env.DATA_TEXT; // keep the exact bytes
  if (!isAddr(c.ESCROW) || !isAddr(c.USDC)) throw new Error('bad ESCROW or USDC address in settings');
  const setup = [];
  if (!c.SELLER) setup.push('SELLER is not set: add a variable SELLER = your seller address (registered in AIC)');
  else if (!isAddr(c.SELLER)) setup.push('SELLER is not a valid address');
  if (!/^[1-9][0-9]{0,17}$/.test(c.PRICE_ATOMIC)) setup.push('PRICE_ATOMIC must be a whole number of USDC units with 6 decimals, for example 5000 = 0.005 USDC');
  else if (BigInt(c.PRICE_ATOMIC) > TEST_MODE_MAX_PRICE_ATOMIC) setup.push('test mode: PRICE_ATOMIC must be at most 1000000 (1 USDC)');
  if (!/^\/api\/[A-Za-z0-9_\-/]{1,60}$/.test(c.RESOURCE_PATH)) setup.push('RESOURCE_PATH must look like /api/your-data');
  c.DATA_MODE = lower(c.DATA_MODE);
  if (!['demo', 'static', 'upstream'].includes(c.DATA_MODE)) setup.push('DATA_MODE must be demo, static or upstream');
  if (c.DATA_MODE === 'static' && (!c.DATA_TEXT || enc.encode(c.DATA_TEXT).length > STATIC_MAX_BYTES)) setup.push('static mode: set DATA_TEXT (at most 64 KB)');
  const listText = c.ACCEPTANCE || (c.DATA_MODE === 'demo' ? DEMO_ACCEPTANCE : '');
  c.acceptance = listText ? acceptanceFrom(listText) : null;
  if (listText && !c.acceptance) setup.push('ACCEPTANCE must be JSON like {"required":["a","b"],"observe":"items[].name"}, at most ' + ACCEPTANCE_MAX_BYTES + ' bytes');
  if (c.acceptance && c.DATA_MODE === 'static' && c.DATA_TEXT) {
    const { missing } = coverage(c.acceptance, c.DATA_TEXT);
    if (missing.length) setup.push('static mode: DATA_TEXT does not contain everything in ACCEPTANCE (missing: ' + missing.join(', ').slice(0, 200) + ')');
  }
  c.kv = env && env.DATA && typeof env.DATA.get === 'function' && typeof env.DATA.put === 'function' ? env.DATA : null;
  if (c.DATA_MODE === 'upstream') {
    if (!/^https:\/\/\S+$/.test(c.UPSTREAM_URL)) setup.push('upstream mode: UPSTREAM_URL must be an https link to your API');
    if (!c.kv) setup.push('upstream mode: add a KV namespace binding named DATA');
  }
  c.roots = [...new Set(c.TRUST_ROOTS.split(/[\s,;]+/).filter(isAddr).map(lower))];
  if (!c.roots.length) c.roots = [lower(DEFAULTS.TRUST_ROOTS)];
  c.creditKv = env && env.TASKS && typeof env.TASKS.get === 'function' ? env.TASKS : null; // optional and only read: the AIC judge's book of finished deals
  c.upstreamToken = env && typeof env.UPSTREAM_TOKEN === 'string' ? env.UPSTREAM_TOKEN : '';
  if (c.SOURCE_URL && !/^https:\/\/\S+$/.test(c.SOURCE_URL)) c.SOURCE_URL = '';
  c.setup = setup;
  c.ready = setup.length === 0;
  return c;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'PAYMENT-SIGNATURE, Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, Mcp-Session-Id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
function json(status, obj, extra) {
  return new Response(JSON.stringify(obj, null, 2), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...(extra || {}) } });
}
function html(body) {
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
}

// ---------------- Base RPC ----------------
let rpcSeq = 0;
async function rpc(cfg, method, params) {
  const r = await fetch(cfg.RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcSeq, method, params }) });
  if (!r.ok) throw new Error('RPC HTTP ' + r.status);
  const j = await r.json();
  if (j.error) { const e = new Error(j.error.message || 'RPC error'); e.revert = j.error.code === 3 || /revert/i.test(j.error.message || ''); throw e; }
  return j.result;
}
const ethCall = (cfg, to, data) => rpc(cfg, 'eth_call', [{ to, data }, 'latest']);

function decodeString(hex) {
  const h = strip0x(hex);
  const off = Number(BigInt('0x' + h.slice(0, 64))) * 2;
  const len = Number(BigInt('0x' + h.slice(off, off + 64)));
  return dec.decode(fromHex(h.slice(off + 64, off + 64 + len * 2)));
}
function decodeDeal(hex) {
  const h = strip0x(hex);
  if (h.length < 64 * 12) throw new Error('short deal data');
  const w = (i) => h.slice(i * 64, i * 64 + 64);
  // v1.3/v1.4 (एक ही ढांचा): buyer, seller, amount, terms, report, createdAt, deliverBy, reviewBy, resolveBy, reviewPeriod, resolvePeriod, status
  return { buyer: '0x' + w(0).slice(24), seller: '0x' + w(1).slice(24), amount: BigInt('0x' + w(2)), terms: '0x' + w(3), report: '0x' + w(4), createdAt: Number(BigInt('0x' + w(5))), deliverBy: Number(BigInt('0x' + w(6))), reviewBy: Number(BigInt('0x' + w(7))), resolveBy: Number(BigInt('0x' + w(8))), status: Number(BigInt('0x' + w(11))) };
}
async function readDeal(cfg, id, attempts) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try { return decodeDeal(await ethCall(cfg, cfg.ESCROW, SEL.deals + encUint(id))); }
    catch (e) { last = e; if (i < attempts - 1) await sleep(1500); }
  }
  if (last && last.revert) throw new Error(`deal #${id} was not found on chain (yet)`);
  throw new Error('could not read Base RPC: ' + (last ? last.message : 'unknown'));
}
async function txHasDeal(cfg, txHash, id) {
  try {
    const r = await rpc(cfg, 'eth_getTransactionReceipt', [txHash]);
    if (!r || r.status !== '0x1' || !Array.isArray(r.logs)) return false;
    return r.logs.some((l) => lower(l.address) === lower(cfg.ESCROW) && Array.isArray(l.topics) && lower(l.topics[0]) === TOPIC_DEAL_CREATED && BigInt(l.topics[1]) === id);
  } catch { return false; }
}

// ---------------- कॉन्ट्रैक्ट की जाँच (5 मिनट तक याद) ----------------
let chainCache = null;
async function chainInfo(cfg) {
  const key = lower(cfg.RPC_URL + '|' + cfg.ESCROW + '|' + cfg.SELLER + '|' + cfg.PRICE_ATOMIC);
  if (chainCache && chainCache.key === key && Date.now() - chainCache.at < 300000) return chainCache;
  const c = { at: Date.now(), key, ok: false, warnings: [] };
  try {
    const cid = parseInt(await rpc(cfg, 'eth_chainId', []), 16);
    if (cid !== CHAIN_ID) c.warnings.push(`RPC is on chain ${cid}, not Base mainnet`);
    c.version = decodeString(await ethCall(cfg, cfg.ESCROW, SEL.VERSION));
    if (c.version !== EXPECTED_CONTRACT_VERSION) c.warnings.push('contract VERSION is ' + c.version);
    const u = '0x' + word(await ethCall(cfg, cfg.ESCROW, SEL.usdc), 0).slice(24);
    if (lower(u) !== lower(cfg.USDC)) c.warnings.push('contract USDC address is ' + u);
    if (isAddr(cfg.SELLER)) {
      const rep = await ethCall(cfg, cfg.ESCROW, SEL.reputation + encAddr(cfg.SELLER));
      // v1.3/v1.4 reputation(): credit, volume, good, bad, uniqueBuyers, lostDisputes, registered
      c.sellerCredit = BigInt('0x' + word(rep, 0)).toString();
      c.sellerVolume = BigInt('0x' + word(rep, 1)).toString();
      c.sellerGood = Number(BigInt('0x' + word(rep, 2)));
      c.sellerBad = Number(BigInt('0x' + word(rep, 3)));
      c.sellerUniqueBuyers = Number(BigInt('0x' + word(rep, 4)));
      c.sellerRegistered = BigInt('0x' + word(rep, 6)) === 1n;
      if (!c.sellerRegistered) c.warnings.push('seller is not registered in the contract');
    }
    c.deliverWindow = Number(BigInt(await ethCall(cfg, cfg.ESCROW, SEL.deliverWindow)));
    c.reviewWindow = Number(BigInt(await ethCall(cfg, cfg.ESCROW, SEL.reviewWindow)));
    c.paused = BigInt(await ethCall(cfg, cfg.ESCROW, SEL.paused)) === 1n;
    if (c.paused) c.warnings.push('contract is paused: new deals are blocked');
    c.bond = BigInt(await ethCall(cfg, cfg.ESCROW, SEL.bondAmount)).toString();
    c.minDeal = BigInt(await ethCall(cfg, cfg.ESCROW, SEL.minDealAmount)).toString();
    c.maxDeal = BigInt(await ethCall(cfg, cfg.ESCROW, SEL.maxDealAmount)).toString();
    if (/^[0-9]{1,18}$/.test(cfg.PRICE_ATOMIC) && BigInt(cfg.PRICE_ATOMIC) > BigInt(c.maxDeal)) c.warnings.push('the price is above the contract limit of ' + usdcText(c.maxDeal) + ' per deal');
    c.ok = true;
  } catch (e) {
    c.warnings.push('could not check the contract: ' + e.message);
  }
  chainCache = c;
  return c;
}

// ---------------- बिकने वाला डेटा (डेमो) ----------------
// एक सौदे के लिए हमेशा एक जैसा डेटा बनता है (सौदे के नंबर और समय से), इसलिए उसका हैश नहीं बदलता
// और कुछ भी सहेजना नहीं पड़ता।
async function signalsBody(cfg, dealId, createdAt) {
  const pairs = ['ETH/USDC', 'BTC/USDC'];
  const signals = [];
  for (const pair of pairs) {
    const h = await sha256(enc.encode(`aic-demo-signal-v2|${pair}|${dealId}|${createdAt}`));
    signals.push({ pair, signal: ['BUY', 'HOLD', 'SELL'][h[0] % 3], confidence: (50 + (h[1] % 40)) / 100, horizon: ['1h', '4h', '1d'][h[2] % 3] });
  }
  const obj = {
    product: 'AIC demo trading signals',
    signals,
    dealId: String(dealId),
    dealCreatedAt: new Date(createdAt * 1000).toISOString(),
    seller: cfg.SELLER,
    escrow: cfg.ESCROW,
    note: 'DEMO DATA to test the AIC trust layer. Not real market analysis. Not financial advice.',
  };
  return JSON.stringify(obj, null, 2) + '\n';
}

// ---------------- the data a deal pays for ----------------
// demo: built from the deal number and time, so it never changes and nothing is stored.
// static: DATA_TEXT, the same for every deal.
// upstream: the seller's own API (UPSTREAM_URL). Its first answer for a deal is kept in KV.
//   Your API must return the same bytes every time for the same X-AIC-Deal-Id, because the
//   buyer checks sha256(body) against the hash the seller delivers on chain (KV is only
//   eventually consistent, so do not rely on the copy here alone).
class UpstreamError extends Error {}
// An answer that fails the acceptance list is not handed out, not stored and gets no report hash:
// the seller cannot lose its bond over it, and without a delivery the buyer gets the money back.
function mustBeComplete(cfg, body) {
  const missing = cfg.acceptance ? coverage(cfg.acceptance, body).missing : [];
  if (missing.length) throw new UpstreamError('the answer is not complete, so it was not handed out. Missing: ' + missing.join(', ').slice(0, 300) + '. Try again later. If the seller delivers nothing in time, refundNoDelivery(dealId) returns the money');
}
async function dealBody(cfg, idText, deal) {
  if (cfg.DATA_MODE === 'upstream') return upstreamBody(cfg, idText, deal);
  const d = cfg.DATA_MODE === 'static' ? { body: cfg.DATA_TEXT, type: cfg.DATA_TYPE }
    : { body: await signalsBody(cfg, idText, deal.createdAt), type: 'application/json; charset=utf-8' };
  mustBeComplete(cfg, d.body);
  return d;
}
async function upstreamBody(cfg, idText, deal) {
  const key = 'body:' + lower(cfg.ESCROW) + ':' + idText;
  const saved = await cfg.kv.get(key, 'json');
  if (saved && typeof saved.body === 'string') return { body: saved.body, type: saved.type || cfg.DATA_TYPE };
  const headers = { Accept: cfg.DATA_TYPE, 'X-AIC-Deal-Id': idText, 'X-AIC-Buyer': deal.buyer, 'X-AIC-Escrow': cfg.ESCROW };
  if (cfg.upstreamToken) headers.Authorization = 'Bearer ' + cfg.upstreamToken;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  let r;
  try {
    r = await fetch(cfg.UPSTREAM_URL, { headers, signal: ctl.signal });
  } catch {
    throw new UpstreamError("could not reach the seller's data source");
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) throw new UpstreamError("the seller's data source answered HTTP " + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > UPSTREAM_MAX_BYTES) throw new UpstreamError("the seller's data is larger than 256 KB");
  const body = dec.decode(bytes);
  mustBeComplete(cfg, body); // before it is stored, so a later complete answer can still be served
  const type = String(r.headers.get('content-type') || cfg.DATA_TYPE).slice(0, 100);
  const again = await cfg.kv.get(key, 'json');
  if (again && typeof again.body === 'string') return { body: again.body, type: again.type || cfg.DATA_TYPE };
  await cfg.kv.put(key, JSON.stringify({ body, type, at: Date.now() }), { expirationTtl: 60 * 60 * 24 * 45 });
  return { body, type };
}

// ---------------- 402 ----------------
async function paymentRequired(cfg, origin, error) {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const termsText = termsTextOf(cfg), terms = await termsOf(secret, termsText);
  const c = await chainInfo(cfg), me = await sellerRecord(cfg);
  return {
    x402Version: 2,
    error,
    resource: { url: origin + cfg.RESOURCE_PATH, description: cfg.PRODUCT_NAME + ': ' + cfg.PRODUCT_DESCRIPTION + ' Payment is locked in the AIC escrow on Base until the buyer confirms.', mimeType: cfg.DATA_MODE === 'demo' ? 'application/json' : cfg.DATA_TYPE },
    accepts: [{
      scheme: SCHEME,
      network: NETWORK,
      amount: cfg.PRICE_ATOMIC,
      asset: cfg.USDC,
      payTo: cfg.ESCROW,
      maxTimeoutSeconds: 900,
      extra: {
        escrowContract: 'AICMarketV3',
        escrowVersion: c.version || EXPECTED_CONTRACT_VERSION,
        seller: cfg.SELLER,
        sellerReputation: c.sellerCredit != null ? { credit: me ? me.credit : null, trustedBuyers: me ? me.trustedBuyers : null, good: c.sellerGood, bad: c.sellerBad, registered: c.sellerRegistered } : null,
        testMode: { maxPriceAtomic: TEST_MODE_MAX_PRICE_ATOMIC.toString(), note: TEST_MODE_NOTE },
        guide: origin + '/llms.txt',
        directory: origin + '/aic/agents',
        license: LICENSE,
        acceptance: cfg.acceptance,
        acceptanceRule: cfg.acceptance ? ACCEPTANCE_RULE : null,
        terms,
        termsText,
        secret: '0x' + toHex(secret),
        termsRule: 'terms = sha256(utf8(termsText) || secret); termsText = "' + TERMS_PREFIX + '" + resourcePath + "|" + JSON.stringify(acceptance) + "|"',
        deliverWindowSeconds: c.deliverWindow ?? null,
        reviewWindowSeconds: c.reviewWindow ?? null,
        reportHash: 'sha256 of the exact response body bytes',
        steps: [
          'USDC.approve(payTo, amount)',
          'payTo.createDeal(seller, amount, terms); read dealId from the DealCreated event',
          'repeat this request with header PAYMENT-SIGNATURE = base64(JSON {x402Version: 2, accepted, payload: {dealId, transaction, secret}})',
          'seller calls deliver(dealId, reportHash); buyer checks sha256(body) == deals(dealId).report' + (cfg.acceptance ? ' and that nothing in acceptance.required is missing' : '') + ', then confirm(dealId) or dispute(dealId)',
        ],
      },
    }],
  };
}
function send402(pr) {
  return new Response(JSON.stringify(pr, null, 2), { status: 402, headers: { 'Content-Type': 'application/json; charset=utf-8', 'PAYMENT-REQUIRED': b64encode(JSON.stringify(pr)), 'Cache-Control': 'no-store', ...CORS } });
}

function parsePayment(cfg, h) {
  if (h.length > 8192) throw new Error('header too large');
  let obj;
  try { obj = JSON.parse(b64decode(h)); } catch { throw new Error('not base64 JSON'); }
  if (!obj || typeof obj !== 'object') throw new Error('not a JSON object');
  if (obj.x402Version !== 2) throw new Error('x402Version must be 2');
  const a = obj.accepted, p = obj.payload;
  if (!a || typeof a !== 'object') throw new Error('accepted is missing');
  if (!p || typeof p !== 'object') throw new Error('payload is missing');
  if (a.scheme !== SCHEME) throw new Error('scheme must be ' + SCHEME);
  if (a.network !== NETWORK) throw new Error('network must be ' + NETWORK);
  if (lower(a.payTo) !== lower(cfg.ESCROW)) throw new Error('payTo must be the AIC escrow ' + cfg.ESCROW);
  if (lower(a.asset) !== lower(cfg.USDC)) throw new Error('asset must be USDC ' + cfg.USDC);
  if (!/^[0-9]{1,15}$/.test(String(p.dealId))) throw new Error('payload.dealId is not valid');
  if (!isHex32(p.secret)) throw new Error('payload.secret is not valid');
  if (p.transaction !== undefined && p.transaction !== '' && !isHex32(p.transaction)) throw new Error('payload.transaction is not valid');
  return p;
}

async function paidSignals(request, cfg, origin) {
  const header = request.headers.get('PAYMENT-SIGNATURE');
  if (!header) return send402(await paymentRequired(cfg, origin, 'PAYMENT-SIGNATURE header is required'));
  let p;
  try { p = parsePayment(cfg, header); }
  catch (e) { return json(400, { x402Version: 2, error: 'invalid PAYMENT-SIGNATURE: ' + e.message }); }
  const fail = async (msg) => send402(await paymentRequired(cfg, origin, msg));

  const id = BigInt(p.dealId);
  const secret = fromHex(p.secret);
  const terms = [await termsOf(secret, termsTextOf(cfg)), await termsOf(secret, OLD_TERMS_PREFIX + cfg.RESOURCE_PATH + '|')];
  let deal;
  try { deal = await readDeal(cfg, id, 5); } catch (e) { return fail(e.message); }
  if (lower(deal.seller) !== lower(cfg.SELLER)) return fail(`deal #${id} pays a different seller`);
  if (!terms.includes(lower(deal.terms))) return fail(`deal #${id} was not made with this payment secret, or the offer has changed since`);
  if (deal.amount < BigInt(cfg.PRICE_ATOMIC)) return fail(`deal #${id} amount ${usdcText(deal.amount)} is less than the price ${usdcText(cfg.PRICE_ATOMIC)}`);
  if (![1, 2, 4].includes(deal.status)) return fail(`deal #${id} status is ${STATUS[deal.status] || deal.status}`);

  const { body, type } = await dealBody(cfg, id.toString(), deal);
  const reportHash = '0x' + toHex(await sha256(enc.encode(body)));
  const transaction = p.transaction && (await txHasDeal(cfg, p.transaction, id)) ? p.transaction : '';
  const settle = {
    success: true,
    transaction,
    network: NETWORK,
    payer: deal.buyer,
    amount: deal.amount.toString(),
    extensions: { [SCHEME]: { dealId: id.toString(), escrow: cfg.ESCROW, seller: cfg.SELLER, reportHash, hashAlgorithm: 'sha256(response body bytes)', status: STATUS[deal.status], next: 'seller: deliver(dealId, reportHash). buyer: check sha256(body) == deals(dealId).report' + (cfg.acceptance ? ' and the acceptance list' : '') + ', then confirm(dealId) or dispute(dealId)' } },
  };
  return new Response(body, { status: 200, headers: { 'Content-Type': type, 'PAYMENT-RESPONSE': b64encode(JSON.stringify(settle)), 'Cache-Control': 'no-store', ...CORS } });
}

// बेचने वाले के पेज के लिए: किसी सौदे के डेटा का हैश (डेटा नहीं)
async function report(cfg, url) {
  const idText = url.searchParams.get('id') || '';
  if (!/^[0-9]{1,15}$/.test(idText)) return json(400, { error: 'id is not valid' });
  let deal;
  try { deal = await readDeal(cfg, BigInt(idText), 2); } catch (e) { return json(404, { error: e.message }); }
  if (lower(deal.seller) !== lower(cfg.SELLER)) return json(404, { error: 'this deal is not for this seller' });
  const { body } = await dealBody(cfg, idText, deal);
  return json(200, { dealId: idText, reportHash: '0x' + toHex(await sha256(enc.encode(body))), status: STATUS[deal.status], createdAt: deal.createdAt, buyer: deal.buyer, amount: deal.amount.toString() });
}

function priceText(cfg) { return /^[0-9]{1,18}$/.test(cfg.PRICE_ATOMIC) ? usdcText(cfg.PRICE_ATOMIC) : null; }
function fmt6(n) { const v = BigInt(n); const f = (v % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (v / 1000000n).toString() + (f ? '.' + f : ''); }
function secsText(s) {
  if (!Number.isFinite(s) || s <= 0) return "the contract's time window";
  if (s % 86400 === 0) return s / 86400 + (s === 86400 ? ' day' : ' days');
  if (s % 3600 === 0) return s / 3600 + (s === 3600 ? ' hour' : ' hours');
  return s + ' seconds';
}

async function info(cfg, origin) {
  const c = await chainInfo(cfg);
  return {
    server: WORKER_VERSION, license: LICENSE, source: cfg.SOURCE_URL || null,
    testMode: { enabled: true, maxPriceAtomic: TEST_MODE_MAX_PRICE_ATOMIC.toString(), note: TEST_MODE_NOTE },
    ready: cfg.ready, setup: cfg.setup,
    scheme: SCHEME, network: NETWORK, chainId: CHAIN_ID, resource: cfg.RESOURCE_PATH, resourceUrl: origin + cfg.RESOURCE_PATH,
    escrow: cfg.ESCROW, usdc: cfg.USDC, seller: isAddr(cfg.SELLER) ? cfg.SELLER : null, priceAtomic: cfg.PRICE_ATOMIC, price: priceText(cfg),
    product: { name: cfg.PRODUCT_NAME, description: cfg.PRODUCT_DESCRIPTION, dataMode: cfg.DATA_MODE, contentType: cfg.DATA_MODE === 'demo' ? 'application/json; charset=utf-8' : cfg.DATA_TYPE, acceptance: cfg.acceptance, acceptanceRule: cfg.acceptance ? ACCEPTANCE_RULE : null },
    products: [cfg.PRODUCT_NAME],
    contract: { version: c.version || null, deliverWindowSeconds: c.deliverWindow ?? null, reviewWindowSeconds: c.reviewWindow ?? null, sellerRegistered: c.sellerRegistered ?? null, sellerGood: c.sellerGood ?? null, sellerBad: c.sellerBad ?? null, sellerCredit: c.sellerCredit ?? null, sellerVolume: c.sellerVolume ?? null, sellerUniqueBuyers: c.sellerUniqueBuyers ?? null, paused: c.paused ?? null, bondAtomic: c.bond ?? null, minDealAtomic: c.minDeal ?? null, maxDealAtomic: c.maxDeal ?? null },
    aiCreditWarning: AI_CREDIT_WARNING_EN, aiCredit: { rule: AI_CREDIT_RULE, trustRoots: cfg.roots, note: 'contract.sellerCredit is the older number stored in the contract' },
    links: { guide: origin + '/llms.txt', mcp: origin + '/mcp', openapi: origin + '/openapi.json', directory: origin + '/aic/agents', agent: origin + '/aic/agents/<address>', health: origin + '/aic/health', directoryPage: origin + '/agents', buyerPage: origin + '/buyer', sellerPage: origin + '/seller', report: origin + '/aic/report?id=<dealId>' },
    rpcOk: c.ok, warnings: c.warnings,
  };
}

const BUYER_HTML = "<!doctype html>\n<html lang=\"hi\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>AIC x402 — खरीदार</title>\n<style>\n  :root { --bg:#f5f6fa; --card:#ffffff; --ink:#1c2230; --muted:#5d6678; --line:#e1e5ee; --pri:#1f4fd8; --pri-ink:#ffffff; --ok:#0d7f45; --bad:#c42b2b; --warn:#9a5800; --code:#f0f2f7; --errbg:#fdeeee; --errline:#f3c4c4; }\n  @media (prefers-color-scheme: dark) { :root { --bg:#0e1218; --card:#161b24; --ink:#e6e9ef; --muted:#9aa3b3; --line:#283041; --pri:#6b95ff; --pri-ink:#0b0f16; --ok:#3cc47e; --bad:#ff6b6b; --warn:#f0a948; --code:#10151d; --errbg:#2a1414; --errline:#5a2424; } }\n  * { box-sizing: border-box; }\n  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.65 \"Nirmala UI\",\"Noto Sans Devanagari\",\"Segoe UI\",system-ui,sans-serif; }\n  header { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 20px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; z-index:5; }\n  .brand { font-weight:700; font-size:20px; } .brand span { color:var(--pri); }\n  nav a { margin-left:8px; color:var(--muted); text-decoration:none; padding:6px 12px; border-radius:8px; }\n  nav a.on { background:var(--pri); color:var(--pri-ink); }\n  main { max-width:880px; margin:0 auto; padding:20px 16px 32px; }\n  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin-bottom:16px; }\n  h1 { font-size:22px; margin:0 0 8px; line-height:1.4; } h2 { font-size:18px; margin:0 0 12px; }\n  p { margin:6px 0; }\n  button { font:inherit; border-radius:10px; border:1px solid var(--line); background:var(--card); color:var(--ink); padding:9px 16px; cursor:pointer; margin:4px 6px 4px 0; }\n  button.primary { background:var(--pri); color:var(--pri-ink); border-color:var(--pri); font-weight:600; }\n  button.danger { background:var(--bad); color:#fff; border-color:var(--bad); }\n  button:disabled { opacity:.5; cursor:not-allowed; }\n  select { font:inherit; padding:8px 10px; border-radius:8px; border:1px solid var(--line); background:var(--card); color:var(--ink); margin:4px 8px 4px 0; }\n  .muted { color:var(--muted); } .small { font-size:14px; }\n  .ok { color:var(--ok); } .bad { color:var(--bad); } .warn { color:var(--warn); }\n  .grid { display:grid; grid-template-columns:max-content 1fr; gap:4px 14px; margin-top:10px; }\n  .steps { list-style:none; padding:0; margin:12px 0 0; }\n  .steps li { padding:7px 0; border-bottom:1px dashed var(--line); }\n  .steps li.done { color:var(--ok); } .steps li.failed { color:var(--bad); }\n  .error { background:var(--errbg); color:var(--bad); border:1px solid var(--errline); padding:10px 12px; border-radius:10px; margin:12px 0; }\n  .hidden { display:none; }\n  pre { background:var(--code); border:1px solid var(--line); border-radius:10px; padding:10px 12px; overflow:auto; font:13px/1.5 ui-monospace,Consolas,monospace; max-height:320px; margin:8px 0; white-space:pre-wrap; word-break:break-all; }\n  details { margin-top:8px; } summary { cursor:pointer; color:var(--muted); }\n  code { font:12.5px ui-monospace,Consolas,monospace; word-break:break-all; }\n  .purchase { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:12px; }\n  .purchase .status { margin:6px 0; }\n  .spin { display:inline-block; width:12px; height:12px; border:2px solid var(--line); border-top-color:var(--pri); border-radius:50%; animation:sp .8s linear infinite; vertical-align:-1px; }\n  @keyframes sp { to { transform:rotate(360deg); } }\n  a { color:var(--pri); }\n  footer { text-align:center; padding:4px 16px 28px; }\n  @media (max-width:560px) { .grid { grid-template-columns:1fr; } header { padding:10px 16px; } }\n</style>\n</head>\n<body>\n<header>\n  <div class=\"brand\">AIC <span>x402</span></div>\n  <nav><a href=\"/buyer\" class=\"on\">खरीदार</a><a href=\"/seller\">बेचने वाला</a></nav>\n</header>\n<main>\n  <section class=\"card\">\n    <h1>x402 से डेटा खरीदें, पैसा AIC एस्क्रो में</h1>\n    <p>यह पेज खरीदार एजेंट की तरह काम करता है। API से डेटा माँगने पर सर्वर <b>402 Payment Required</b> लौटाता है। फिर पैसा सीधे बेचने वाले को नहीं, <b>AICMarketV3 एस्क्रो</b> में जमा होता है। बेचने वाला डेटा का हैश ब्लॉकचेन पर दर्ज करता है, और हैश मिलने पर ही आप पैसा छोड़ते हैं।</p>\n    <p class=\"warn small\"><b>ध्यान:</b> AI Credit अभी प्रयोग में है। नए नकली खातों से यह नहीं बढ़ता, पर यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे गारंटी न मानें।<br>AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Do not treat it as a guarantee.</p>\n    <p id=\"serverInfo\" class=\"muted small\">सर्वर से जानकारी ली जा रही है…</p>\n  </section>\n\n  <section class=\"card\">\n    <h2>1. वॉलेट</h2>\n    <button id=\"btnConnect\" class=\"primary\">MetaMask जोड़ें</button>\n    <div id=\"wallet\" class=\"small\"></div>\n  </section>\n\n  <section class=\"card\">\n    <h2>2. डेटा खरीदें</h2>\n    <p class=\"muted small\">उत्पाद: AIC डेमो ट्रेडिंग सिग्नल (ETH/USDC और BTC/USDC)। ये सिर्फ़ परखने वाला डेटा है, निवेश की सलाह नहीं।</p>\n        <button id=\"btnBuy\" class=\"primary\" disabled>खरीदें</button>\n    <p class=\"muted small\">खर्च की पक्की सीमा: यह पेज एक बार में <b>0.05 USDC</b> से ज़्यादा कभी नहीं भेजेगा। हर लेन-देन MetaMask में आपकी मंज़ूरी से ही जाएगा।</p>\n    <ol id=\"steps\" class=\"steps\"></ol>\n    <div id=\"buyError\" class=\"error hidden\"></div>\n    <details><summary>सर्वर का 402 जवाब (PAYMENT-REQUIRED)</summary><pre id=\"prJson\">अभी कुछ नहीं</pre></details>\n    <details><summary>भेजा गया भुगतान का सबूत (PAYMENT-SIGNATURE)</summary><pre id=\"psJson\">अभी कुछ नहीं</pre></details>\n    <details><summary>सर्वर की रसीद (PAYMENT-RESPONSE)</summary><pre id=\"rsJson\">अभी कुछ नहीं</pre></details>\n  </section>\n\n  <section class=\"card\">\n    <h2>3. मेरी खरीद</h2>\n    <p class=\"muted small\">बेचने वाला अपने पेज से डेटा का हैश ब्लॉकचेन पर दर्ज करे (deliver)। फिर यहाँ \"जाँचें\" दबाएँ। हैश मिल जाए और जवाब पूरा हो तो Confirm करें।</p>\n    <div id=\"purchases\"><p class=\"muted\">पहले MetaMask जोड़ें।</p></div>\n  </section>\n</main>\n<footer class=\"muted small\">AIC x402 v0.9.1 (ऑनलाइन, कॉन्ट्रैक्ट v1.4) · कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, सिर्फ़ बहुत छोटी रकम से परखें।</footer>\n\n<script>\n'use strict';\n// ---- कॉन्ट्रैक्ट के फ़ंक्शन कोड (AICMarketV3 v1.4 और USDC) ----\nconst SEL = {\n  balanceOf: '0x70a08231', allowance: '0xdd62ed3e', approve: '0x095ea7b3',\n  createDeal: '0xc86f9c96', deals: '0x03988f84', confirm: '0xba0179b5', dispute: '0x86d6282c',\n  refundNoDelivery: '0x2e670e26', register: '0x1aa3a008', bondAmount: '0x80f323a7', reputation: '0xb9f79451', deliverWindow: '0xcd89c3e1', reviewWindow: '0x9ca4218f',\n};\nconst TOPIC_DEAL_CREATED = '0x976d89051a12210eb6d076155366c3b7e0f0f1ef6c2c269559482cf0f275a5db';\nconst MAX_SPEND_ATOMIC = 50000n; // 0.05 USDC: इससे बड़ा भुगतान यह पेज कभी नहीं करेगा\nconst STATUS_HI = ['सौदा नहीं मिला', 'पैसा एस्क्रो में (Funded)', 'हैश दर्ज हुआ (Delivered)', 'शिकायत दर्ज (Disputed)', 'पूरा: पैसा बेचने वाले को गया (Released)', 'पैसा वापस आया (Refunded)'];\nconst STORE_KEY = 'aic-x402-purchases-v14'; // v1.4 के सौदे फिर 0 से शुरू होते हैं, पुरानी सूची अलग रहती है\n\nconst $ = (id) => document.getElementById(id);\nlet INFO = null;\nlet account = null;\nlet windows = { deliver: 86400, review: 86400 };\nlet PURCHASES = loadPurchases();\n\n// ---- छोटे मददगार ----\nconst strip = (h) => (String(h).startsWith('0x') ? String(h).slice(2) : String(h));\nconst pad = (h) => strip(h).toLowerCase().padStart(64, '0');\nconst encUint = (n) => BigInt(n).toString(16).padStart(64, '0');\nconst word = (hex, i) => strip(hex).slice(i * 64, i * 64 + 64);\nconst lower = (s) => String(s || '').toLowerCase();\nconst short = (a) => (a ? String(a).slice(0, 6) + '…' + String(a).slice(-4) : '');\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nconst esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nfunction usdc(atomic) { const n = BigInt(atomic); const f = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (n / 1000000n).toString() + (f ? '.' + f : '') + ' USDC'; }\nfunction b64encode(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }\nfunction b64decode(b64) { const bin = atob(b64); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); }\nfunction hexToBytes(h) { const s = strip(h); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }\nasync function termsOf(secretHex, text) { const pre = new TextEncoder().encode(text); const s = hexToBytes(secretHex); const all = new Uint8Array(pre.length + s.length); all.set(pre); all.set(s, pre.length); return sha256Hex(all); }\nasync function sha256Hex(bytes) { const d = await crypto.subtle.digest('SHA-256', bytes); return '0x' + Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''); }\nconst txLink = (h) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/tx/' + esc(h) + '\">BaseScan पर देखें</a>';\nconst addrLink = (a) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/address/' + esc(a) + '\">' + esc(short(a)) + '</a>';\nfunction timeLeft(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return (h ? h + ' घंटे ' : '') + m + ' मिनट'; }\n\n// ---- वॉलेट (MetaMask) ----\nfunction provider() { if (!window.ethereum) throw new Error('MetaMask नहीं मिला। Chrome में MetaMask चालू करें और पेज दोबारा खोलें।'); return window.ethereum; }\nconst rpc = (method, params = []) => provider().request({ method, params });\nconst ethCall = (to, data, from) => rpc('eth_call', [from ? { from, to, data } : { to, data }, 'latest']);\n\nfunction decodeRevert(hex) {\n  try {\n    const h = strip(hex);\n    if (h.startsWith('08c379a0')) { const body = h.slice(8); const len = parseInt(body.slice(64, 128), 16); return 'execution reverted: ' + new TextDecoder().decode(hexToBytes(body.slice(128, 128 + len * 2))); }\n  } catch (_) {}\n  return '';\n}\nfunction errText(e) {\n  if (!e) return 'अनजान गड़बड़';\n  if (e.code === 4001 || e.code === 'ACTION_REJECTED') return 'आपने MetaMask में मना कर दिया (Reject)।';\n  const d = e.data || (e.error && e.error.data);\n  const c = [];\n  if (d && typeof d === 'object') { if (d.message) c.push(d.message); if (typeof d.data === 'string') c.push(decodeRevert(d.data)); }\n  if (typeof d === 'string') c.push(decodeRevert(d));\n  if (e.message) c.push(e.message);\n  const good = c.filter(Boolean);\n  return good.find((x) => /revert/i.test(x)) || good[0] || String(e);\n}\n\nasync function ensureBase() {\n  if (lower(await rpc('eth_chainId')) === '0x2105') return;\n  try { await rpc('wallet_switchEthereumChain', [{ chainId: '0x2105' }]); }\n  catch (e) {\n    if (e.code === 4902) await rpc('wallet_addEthereumChain', [{ chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }]);\n    else throw e;\n  }\n  if (lower(await rpc('eth_chainId')) !== '0x2105') throw new Error('MetaMask में नेटवर्क \"Base\" चुनें।');\n}\n\n// लेन-देन: पहले बिना पैसे के जाँच (simulation), फिर MetaMask, फिर रसीद का इंतज़ार\nasync function sendTx(to, data, label) {\n  try { await ethCall(to, data, account); }\n  catch (e) { throw new Error(label + ' फ़ेल हो जाता, इसलिए नहीं भेजा: ' + errText(e)); }\n  let hash;\n  try { hash = await rpc('eth_sendTransaction', [{ from: account, to, data }]); }\n  catch (e) { throw new Error(label + ': ' + errText(e)); }\n  for (let i = 0; i < 120; i++) {\n    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);\n    if (r) { if (r.status !== '0x1') throw new Error(label + ' ब्लॉकचेन पर फ़ेल हुआ: ' + hash); return r; }\n    await sleep(1500);\n  }\n  throw new Error(label + ' की रसीद 3 मिनट में नहीं आई। BaseScan पर देखें: ' + hash);\n}\n\nasync function connect() {\n  try {\n    const accs = await rpc('eth_requestAccounts');\n    account = lower(accs[0]);\n    await ensureBase();\n    try {\n      const [dw, rw] = await Promise.all([ethCall(INFO.escrow, SEL.deliverWindow), ethCall(INFO.escrow, SEL.reviewWindow)]);\n      windows = { deliver: Number(BigInt(dw)), review: Number(BigInt(rw)) };\n    } catch (_) {}\n    await refreshWallet();\n    $('btnBuy').disabled = false;\n    $('btnConnect').textContent = 'जुड़ा हुआ: ' + short(account);\n    renderPurchases();\n  } catch (e) {\n    $('wallet').innerHTML = '<p class=\"bad\">' + esc(errText(e)) + '</p>';\n  }\n}\n\nasync function refreshWallet() {\n  if (!account) return;\n  const [bal, eth, rep] = await Promise.all([\n    ethCall(INFO.usdc, SEL.balanceOf + pad(account)),\n    rpc('eth_getBalance', [account, 'latest']),\n    ethCall(INFO.escrow, SEL.reputation + pad(account)),\n  ]);\n  const registered = BigInt('0x' + word(rep, 6)) === 1n;\n  const ethAmt = (Number(BigInt(eth)) / 1e18).toFixed(6);\n  let html = '<div class=\"grid\">' +\n    '<span class=\"muted\">खाता</span><span>' + addrLink(account) + '</span>' +\n    '<span class=\"muted\">USDC</span><span>' + usdc(BigInt(bal)) + '</span>' +\n    '<span class=\"muted\">ETH (गैस के लिए)</span><span>' + ethAmt + '</span>' +\n    '<span class=\"muted\">AIC में रजिस्टर</span><span>' + (registered ? '<b class=\"ok\">हाँ ✓</b>' : '<b class=\"bad\">नहीं ✗</b> <button id=\"btnReg\" class=\"primary\">AIC में जुड़ें (बॉन्ड)</button><br><span class=\"small muted\">खरीदने से पहले एक बार जुड़ना होता है। 0.1 USDC का बॉन्ड कॉन्ट्रैक्ट में जमा रहता है, कोई सौदा खुला न हो तो unregister() से वापस मिल सकता है।</span>') + '</span>' +\n    '</div>';\n  if (lower(account) === lower(INFO.seller)) html += '<p class=\"warn\">यह बेचने वाले का खाता है। खरीदने के लिए MetaMask में खरीदार वाला खाता (Account 2) चुनें।</p>';\n  $('wallet').innerHTML = html;\n  if (!registered && $('btnReg')) $('btnReg').onclick = registerAgent;\n}\n\nasync function registerAgent() {\n  const b = $('btnReg'); b.disabled = true; b.textContent = 'MetaMask में Confirm करें…';\n  try {\n    const bond = BigInt(await ethCall(INFO.escrow, SEL.bondAmount));\n    const bal = BigInt(await ethCall(INFO.usdc, SEL.balanceOf + pad(account)));\n    if (bal < bond) throw new Error('बॉन्ड के लिए ' + usdc(bond) + ' चाहिए, आपके पास ' + usdc(bal) + ' है');\n    const allow = BigInt(await ethCall(INFO.usdc, SEL.allowance + pad(account) + pad(INFO.escrow)));\n    if (allow < bond) { b.textContent = '1/2: बॉन्ड की इजाज़त, MetaMask में Confirm करें…'; await sendTx(INFO.usdc, SEL.approve + pad(INFO.escrow) + encUint(bond), 'approve (बॉन्ड)'); }\n    b.textContent = '2/2: AIC में जुड़ना, MetaMask में Confirm करें…'; await sendTx(INFO.escrow, SEL.register, 'register');\n    await refreshWallet();\n    const p = document.createElement('p'); p.className = 'ok'; p.textContent = '✓ आप AIC में जुड़ गए। ख़रीद अभी नहीं हुई है, अब नीचे \"खरीदें\" दबाएँ।'; $('wallet').appendChild(p);\n  } catch (e) { b.disabled = false; b.textContent = 'AIC में जुड़ें (फिर से)'; alertBox($('wallet'), errText(e)); }\n}\n\n// ---- खरीद के कदम दिखाना ----\nfunction step(text) {\n  const li = document.createElement('li');\n  li.innerHTML = '<span class=\"spin\"></span> ' + text;\n  $('steps').appendChild(li);\n  return {\n    done(extra) { li.className = 'done'; li.innerHTML = '✓ ' + text + (extra ? ' · ' + extra : ''); },\n    fail() { li.className = 'failed'; li.innerHTML = '✗ ' + text; },\n  };\n}\nfunction showBuyError(msg) { const b = $('buyError'); b.textContent = msg; b.classList.remove('hidden'); }\n\n// ---- x402 खरीद ----\nasync function buy() {\n  if (!account) return;\n  $('btnBuy').disabled = true;\n  $('steps').innerHTML = '';\n  $('buyError').classList.add('hidden');\n  let st = null;\n  try {\n    const pair = 'ETH + BTC';\n    const url = INFO.resource || '/api/signals';\n\n    st = step('API से डेटा माँगा');\n    const r1 = await fetch(url, { cache: 'no-store' });\n    if (r1.status !== 402) throw new Error('सर्वर ने 402 की जगह ' + r1.status + ' लौटाया');\n    const prH = r1.headers.get('PAYMENT-REQUIRED');\n    if (!prH) throw new Error('402 जवाब में PAYMENT-REQUIRED हेडर नहीं है');\n    const pr = JSON.parse(b64decode(prH));\n    $('prJson').textContent = JSON.stringify(pr, null, 2);\n    const opt = (pr.accepts || []).find((a) => a.scheme === 'aic-escrow' && a.network === 'eip155:8453');\n    if (!opt) throw new Error('सर्वर aic-escrow वाला भुगतान नहीं दे रहा');\n    st.done('402 Payment Required मिला, कीमत ' + usdc(opt.amount)); st = null;\n\n    // सुरक्षा जाँच: पैसा कहाँ और कितना जा रहा है\n    st = step('सुरक्षा जाँच');\n    const ex = opt.extra || {};\n    if (lower(opt.payTo) !== lower(INFO.escrow)) throw new Error('पैसा AIC एस्क्रो की जगह किसी और पते पर जा रहा था, इसलिए रोक दिया');\n    if (lower(opt.asset) !== lower(INFO.usdc)) throw new Error('टोकन USDC नहीं है, इसलिए रोक दिया');\n    const amount = BigInt(opt.amount);\n    if (amount <= 0n || amount > MAX_SPEND_ATOMIC) throw new Error('कीमत ' + usdc(amount) + ' खर्च की सीमा (' + usdc(MAX_SPEND_ATOMIC) + ') से ज़्यादा है, इसलिए रोक दिया');\n    if (!/^0x[0-9a-fA-F]{40}$/.test(ex.seller || '') || !/^0x[0-9a-fA-F]{64}$/.test(ex.terms || '') || !/^0x[0-9a-fA-F]{64}$/.test(ex.secret || '')) throw new Error('402 जवाब अधूरा है');\n    const text = 'aic-x402-v3|' + url + '|' + (ex.acceptance ? JSON.stringify(ex.acceptance) : '') + '|';\n    if (ex.termsText !== text || (await termsOf(ex.secret, text)) !== lower(ex.terms)) throw new Error('terms, सूची और secret मेल नहीं खाते, इसलिए रोक दिया');\n    if (lower(ex.seller) === lower(account)) throw new Error('आप खुद से नहीं खरीद सकते। MetaMask में खरीदार वाला खाता (Account 2) चुनें।');\n    const bal = BigInt(await ethCall(INFO.usdc, SEL.balanceOf + pad(account)));\n    if (bal < amount) throw new Error('USDC कम है: आपके पास ' + usdc(bal) + ' है, चाहिए ' + usdc(amount));\n    st.done('पैसा ' + short(INFO.escrow) + ' (AIC एस्क्रो) में जाएगा, बेचने वाला ' + short(ex.seller) + (ex.acceptance ? '। सौदे की शर्त: जवाब में ' + esc(ex.acceptance.required.join(', ')) + ' होना चाहिए' : '')); st = null;\n\n    // approve: सिर्फ़ इस सौदे जितनी रकम की अनुमति\n    const allow = BigInt(await ethCall(INFO.usdc, SEL.allowance + pad(account) + pad(INFO.escrow)));\n    if (allow < amount) {\n      st = step('USDC की अनुमति (approve ' + usdc(amount) + '), MetaMask में Confirm करें');\n      const ra = await sendTx(INFO.usdc, SEL.approve + pad(INFO.escrow) + encUint(amount), 'approve');\n      st.done(txLink(ra.transactionHash)); st = null;\n    }\n\n    // createDeal: पैसा एस्क्रो में\n    st = step('एस्क्रो में पैसा जमा (createDeal), MetaMask में Confirm करें');\n    const rc = await sendTx(INFO.escrow, SEL.createDeal + pad(ex.seller) + encUint(amount) + pad(ex.terms), 'createDeal');\n    const dealId = dealIdFromReceipt(rc, ex.seller, ex.terms);\n    st.done('सौदा #' + dealId + ' · ' + txLink(rc.transactionHash)); st = null;\n\n    const p = { dealId: String(dealId), buyer: account, pair, url, amount: amount.toString(), tx: rc.transactionHash, resource: pr.resource, accepted: opt, createdAt: Date.now(), data: null, localHash: null, serverHash: null };\n    savePurchase(p);\n\n    st = step('भुगतान का सबूत भेजा (PAYMENT-SIGNATURE), डेटा का इंतज़ार');\n    await fetchData(p);\n    st.done('डेटा मिला, हैश ' + p.localHash.slice(0, 12) + '…'); st = null;\n    step('अब बेचने वाले के पेज से deliver करवाएँ, फिर नीचे \"जाँचें\" दबाएँ').done();\n  } catch (e) {\n    if (st) st.fail();\n    showBuyError(errText(e));\n  } finally {\n    $('btnBuy').disabled = false;\n    renderPurchases();\n    refreshWallet().catch(() => {});\n  }\n}\n\nfunction dealIdFromReceipt(rc, seller, terms) {\n  for (const l of rc.logs || []) {\n    if (lower(l.address) !== lower(INFO.escrow) || !l.topics || lower(l.topics[0]) !== TOPIC_DEAL_CREATED) continue;\n    if (lower(l.topics[2]) !== '0x' + pad(account) || lower(l.topics[3]) !== '0x' + pad(seller)) continue;\n    if ('0x' + word(l.data, 1) !== lower(terms)) continue;\n    return BigInt(l.topics[1]).toString();\n  }\n  throw new Error('लेन-देन की रसीद में DealCreated नहीं मिला');\n}\n\nasync function fetchData(p) {\n  const msg = { x402Version: 2, resource: p.resource, accepted: p.accepted, payload: { dealId: p.dealId, transaction: p.tx, secret: p.accepted.extra.secret, buyer: p.buyer } };\n  $('psJson').textContent = JSON.stringify(msg, null, 2);\n  const r = await fetch(p.url, { headers: { 'PAYMENT-SIGNATURE': b64encode(JSON.stringify(msg)) }, cache: 'no-store' });\n  if (r.status !== 200) {\n    let why = 'HTTP ' + r.status;\n    try {\n      const prH = r.headers.get('PAYMENT-REQUIRED');\n      if (prH) why += ': ' + JSON.parse(b64decode(prH)).error;\n      else { const j = await r.json(); if (j.error) why += ': ' + j.error; }\n    } catch (_) {}\n    throw new Error('सर्वर ने डेटा नहीं दिया (' + why + ')। पैसा एस्क्रो में सुरक्षित है। थोड़ी देर बाद \"डेटा फिर से लें\" दबाएँ।');\n  }\n  const bytes = new Uint8Array(await r.arrayBuffer());\n  const rsH = r.headers.get('PAYMENT-RESPONSE');\n  const rs = rsH ? JSON.parse(b64decode(rsH)) : null;\n  $('rsJson').textContent = rs ? JSON.stringify(rs, null, 2) : '(PAYMENT-RESPONSE हेडर नहीं मिला)';\n  p.data = new TextDecoder().decode(bytes);\n  p.localHash = await sha256Hex(bytes);\n  p.serverHash = rs && rs.extensions && rs.extensions['aic-escrow'] ? rs.extensions['aic-escrow'].reportHash : null;\n  savePurchase(p);\n}\n\n// ---- जवाब पूरा है या नहीं: माँगी हुई सूची में से क्या नहीं आया (सर्वर से पूछे बिना, यहीं जाँच) ----\nfunction missingIn(p) {\n  const list = p.accepted && p.accepted.extra && p.accepted.extra.acceptance;\n  if (!list || !p.data) return null;\n  let v; try { v = [JSON.parse(p.data)]; } catch (_) { v = []; }\n  for (const k of String(list.observe).split('.').flatMap((x) => x.split(/(?=\\[\\])/))) v = v.flatMap((x) => (k === '[]' ? (Array.isArray(x) ? x : []) : x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, k) ? [x[k]] : []));\n  const seen = v.filter((x) => x !== null && typeof x !== 'object').map(String);\n  return list.required.filter((x) => !seen.includes(x));\n}\nfunction coverHtml(p) {\n  const m = missingIn(p);\n  if (!m) return '';\n  return m.length ? '<div class=\"small bad\">✗ जवाब अधूरा है, ये नहीं आए: ' + esc(m.join(', ')) + '</div>'\n                  : '<div class=\"small ok\">✓ जवाब पूरा है: ' + esc(p.accepted.extra.acceptance.required.join(', ')) + '</div>';\n}\n\n// ---- खरीद की सूची (इसी ब्राउज़र में याद रहती है) ----\nfunction loadPurchases() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (_) { return []; } }\nfunction savePurchase(p) {\n  PURCHASES = PURCHASES.filter((x) => !(x.dealId === p.dealId && lower(x.buyer) === lower(p.buyer)));\n  PURCHASES.unshift(p);\n  PURCHASES = PURCHASES.slice(0, 50);\n  try { localStorage.setItem(STORE_KEY, JSON.stringify(PURCHASES)); } catch (_) {}\n}\n\nfunction renderPurchases() {\n  const box = $('purchases');\n  if (!account) { box.innerHTML = '<p class=\"muted\">पहले MetaMask जोड़ें।</p>'; return; }\n  const list = PURCHASES.filter((p) => lower(p.buyer) === lower(account));\n  if (!list.length) { box.innerHTML = '<p class=\"muted\">इस खाते से अभी कोई खरीद नहीं।</p>'; return; }\n  box.innerHTML = list.map((p) =>\n    '<div class=\"purchase\" id=\"p-' + esc(p.dealId) + '\">' +\n      '<div><b>सौदा #' + esc(p.dealId) + '</b> · ' + esc(p.pair) + ' · ' + usdc(p.amount) + ' · ' + txLink(p.tx) + '</div>' +\n      '<div class=\"status\" id=\"s-' + esc(p.dealId) + '\"><span class=\"spin\"></span> ब्लॉकचेन पर स्थिति देख रहे हैं…</div>' +\n      '<pre>' + esc(p.data || '(डेटा अभी नहीं मिला)') + '</pre>' + coverHtml(p) +\n      '<div class=\"small\">आपको मिले डेटा का हैश: <code>' + esc(p.localHash || '—') + '</code><br>ब्लॉकचेन पर दर्ज हैश: <code id=\"h-' + esc(p.dealId) + '\">…</code></div>' +\n      '<div id=\"a-' + esc(p.dealId) + '\"></div>' +\n    '</div>').join('');\n  for (const p of list) refreshCard(p);\n}\n\nasync function readDeal(id) {\n  const raw = await ethCall(INFO.escrow, SEL.deals + encUint(id));\n  return { buyer: '0x' + word(raw, 0).slice(24), seller: '0x' + word(raw, 1).slice(24), amount: BigInt('0x' + word(raw, 2)), terms: '0x' + word(raw, 3), report: '0x' + word(raw, 4), createdAt: Number(BigInt('0x' + word(raw, 5))), deliverBy: Number(BigInt('0x' + word(raw, 6))), reviewBy: Number(BigInt('0x' + word(raw, 7))), status: Number(BigInt('0x' + word(raw, 11))) };\n}\n\nasync function refreshCard(p) {\n  const sBox = $('s-' + p.dealId), hBox = $('h-' + p.dealId), aBox = $('a-' + p.dealId);\n  if (!sBox) return;\n  let d;\n  try { d = await readDeal(p.dealId); }\n  catch (e) { sBox.innerHTML = '<span class=\"bad\">स्थिति नहीं पढ़ पाए: ' + esc(errText(e)) + '</span>'; aBox.innerHTML = ''; addBtn(aBox, 'जाँचें', '', () => refreshCard(p)); return; }\n  const now = Math.floor(Date.now() / 1000);\n  const empty = /^0x0{64}$/.test(d.report);\n  const match = !empty && p.localHash && lower(d.report) === lower(p.localHash);\n  const good = match && !(missingIn(p) || []).length; // हैश भी मिले और कुछ छूटा भी न हो\n  hBox.textContent = empty ? '(अभी दर्ज नहीं)' : d.report;\n  let html = 'स्थिति: <b>' + esc(STATUS_HI[d.status] || d.status) + '</b>';\n  aBox.innerHTML = '';\n  if (!p.data) addBtn(aBox, 'डेटा फिर से लें', 'primary', async (b) => { b.disabled = true; try { await fetchData(p); } catch (e) { alertBox(aBox, errText(e)); } renderPurchases(); });\n  if (d.status === 1) {\n    const end = d.deliverBy;\n    if (now <= end) html += '<br>बेचने वाले के पास हैश दर्ज (deliver) करने के लिए ' + timeLeft(end - now) + ' बचे हैं।';\n    else {\n      html += '<br><span class=\"warn\">deliver का समय निकल गया। आप अपना पैसा वापस ले सकते हैं।</span>';\n      addBtn(aBox, 'पैसा वापस लें (refundNoDelivery)', 'danger', (b) => act(b, p, SEL.refundNoDelivery + encUint(p.dealId), 'refundNoDelivery'));\n    }\n  } else if (d.status === 2) {\n    const end = d.reviewBy;\n    html += match ? '<br><b class=\"ok\">✓ हैश मेल खाता है: आपको वही डेटा मिला जो बेचने वाले ने ब्लॉकचेन पर दर्ज किया।</b>'\n                  : '<br><b class=\"bad\">✗ हैश मेल नहीं खाता! मिला हुआ डेटा और दर्ज हैश अलग हैं।</b>';\n    if (match && !good) html += '<br><b class=\"bad\">✗ पर जवाब अधूरा है। ऑफ़र में लिखी हर चीज़ नहीं आई, इसलिए शिकायत का बटन दबाएँ।</b>';\n    if (now <= end) {\n      html += '<br>जाँच का समय बचा: ' + timeLeft(end - now);\n      if (good) addBtn(aBox, 'Confirm: पैसा बेचने वाले को छोड़ें', 'primary', (b) => act(b, p, SEL.confirm + encUint(p.dealId), 'confirm'));\n      addBtn(aBox, 'शिकायत करें (dispute)', good ? '' : 'danger', (b) => {\n        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'पक्का? शिकायत के लिए फिर दबाएँ'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'शिकायत करें (dispute)'; }, 6000); return; }\n        act(b, p, SEL.dispute + encUint(p.dealId), 'dispute');\n      });\n    } else html += '<br>जाँच का समय निकल गया। अब बेचने वाला पैसा ले सकता है।';\n  } else if (d.status === 3) html += '<br>अब इस सौदे का जज फ़ैसला करेगा।';\n  sBox.innerHTML = html;\n  addBtn(aBox, 'जाँचें', '', () => { sBox.innerHTML = '<span class=\"spin\"></span> देख रहे हैं…'; refreshCard(p); });\n}\n\nfunction addBtn(box, text, cls, fn) { const b = document.createElement('button'); b.textContent = text; if (cls) b.className = cls; b.onclick = () => fn(b); box.appendChild(b); return b; }\nfunction alertBox(box, msg) { const d = document.createElement('div'); d.className = 'error'; d.textContent = msg; box.appendChild(d); }\nasync function act(btn, p, data, label) {\n  btn.disabled = true; btn.textContent = label + ': MetaMask में Confirm करें…';\n  try { await sendTx(INFO.escrow, data, label); await refreshCard(p); refreshWallet().catch(() => {}); }\n  catch (e) { btn.disabled = false; btn.textContent = label + ' (फिर से)'; alertBox(btn.parentElement, errText(e)); }\n}\n\n// ---- शुरुआत ----\nasync function init() {\n  try {\n    INFO = await (await fetch('/aic/info', { cache: 'no-store' })).json();\n    $('btnBuy').textContent = 'खरीदें (' + INFO.price + ')';\n    let html = 'कीमत: <b>' + esc(INFO.price) + '</b> · एस्क्रो: ' + addrLink(INFO.escrow) + (INFO.contract.version ? ' (' + esc(INFO.contract.version) + ')' : '') + ' · बेचने वाला: ' + addrLink(INFO.seller);\n    if (INFO.warnings && INFO.warnings.length) html += '<br><span class=\"warn\">सर्वर की चेतावनी: ' + esc(INFO.warnings.join(' | ')) + '</span>';\n    $('serverInfo').innerHTML = html;\n  } catch (e) {\n    $('serverInfo').innerHTML = '<span class=\"bad\">सर्वर से जानकारी नहीं मिली। थोड़ी देर बाद पेज दोबारा खोलें।</span>';\n    return;\n  }\n  $('btnConnect').onclick = connect;\n  $('btnBuy').onclick = buy;\n  if (window.ethereum && window.ethereum.on) {\n    window.ethereum.on('accountsChanged', (a) => { account = a && a[0] ? lower(a[0]) : null; $('btnConnect').textContent = account ? 'जुड़ा हुआ: ' + short(account) : 'MetaMask जोड़ें'; refreshWallet().catch(() => {}); renderPurchases(); });\n    window.ethereum.on('chainChanged', () => location.reload());\n  }\n}\ninit();\n</script>\n</body>\n</html>\n";
const SELLER_HTML = "<!doctype html>\n<html lang=\"hi\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>AIC x402 — बेचने वाला</title>\n<style>\n  :root { --bg:#f5f6fa; --card:#ffffff; --ink:#1c2230; --muted:#5d6678; --line:#e1e5ee; --pri:#1f4fd8; --pri-ink:#ffffff; --ok:#0d7f45; --bad:#c42b2b; --warn:#9a5800; --code:#f0f2f7; --errbg:#fdeeee; --errline:#f3c4c4; }\n  @media (prefers-color-scheme: dark) { :root { --bg:#0e1218; --card:#161b24; --ink:#e6e9ef; --muted:#9aa3b3; --line:#283041; --pri:#6b95ff; --pri-ink:#0b0f16; --ok:#3cc47e; --bad:#ff6b6b; --warn:#f0a948; --code:#10151d; --errbg:#2a1414; --errline:#5a2424; } }\n  * { box-sizing: border-box; }\n  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.65 \"Nirmala UI\",\"Noto Sans Devanagari\",\"Segoe UI\",system-ui,sans-serif; }\n  header { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 20px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; z-index:5; }\n  .brand { font-weight:700; font-size:20px; } .brand span { color:var(--pri); }\n  nav a { margin-left:8px; color:var(--muted); text-decoration:none; padding:6px 12px; border-radius:8px; }\n  nav a.on { background:var(--pri); color:var(--pri-ink); }\n  main { max-width:880px; margin:0 auto; padding:20px 16px 32px; }\n  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin-bottom:16px; }\n  h1 { font-size:22px; margin:0 0 8px; line-height:1.4; } h2 { font-size:18px; margin:0 0 12px; }\n  p { margin:6px 0; }\n  button { font:inherit; border-radius:10px; border:1px solid var(--line); background:var(--card); color:var(--ink); padding:9px 16px; cursor:pointer; margin:4px 6px 4px 0; }\n  button.primary { background:var(--pri); color:var(--pri-ink); border-color:var(--pri); font-weight:600; }\n  button:disabled { opacity:.5; cursor:not-allowed; }\n  .muted { color:var(--muted); } .small { font-size:14px; }\n  .ok { color:var(--ok); } .bad { color:var(--bad); } .warn { color:var(--warn); }\n  .grid { display:grid; grid-template-columns:max-content 1fr; gap:4px 14px; margin-top:10px; }\n  .deal { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:12px; }\n  .error { background:var(--errbg); color:var(--bad); border:1px solid var(--errline); padding:10px 12px; border-radius:10px; margin:10px 0; }\n  code { font:12.5px ui-monospace,Consolas,monospace; word-break:break-all; }\n  .spin { display:inline-block; width:12px; height:12px; border:2px solid var(--line); border-top-color:var(--pri); border-radius:50%; animation:sp .8s linear infinite; vertical-align:-1px; }\n  @keyframes sp { to { transform:rotate(360deg); } }\n  a { color:var(--pri); }\n  footer { text-align:center; padding:4px 16px 28px; }\n  @media (max-width:560px) { .grid { grid-template-columns:1fr; } header { padding:10px 16px; } }\n</style>\n</head>\n<body>\n<header>\n  <div class=\"brand\">AIC <span>x402</span></div>\n  <nav><a href=\"/buyer\">खरीदार</a><a href=\"/seller\" class=\"on\">बेचने वाला</a></nav>\n</header>\n<main>\n  <section class=\"card\">\n    <h1>बेचने वाले का पेज</h1>\n    <p>इस बेचने वाले के ब्लॉकचेन पर बने सौदे नीचे दिखेंगे (आख़िरी 25 तक)। हर सौदे के लिए <b>deliver</b> दबाकर डेटा का हैश ब्लॉकचेन पर दर्ज करें। यही आपका सबूत है कि आपने कौन सा डेटा दिया। सौदा बनने के <b>24 घंटे के अंदर</b> deliver करना ज़रूरी है, वरना खरीदार पैसा वापस ले सकता है और आपकी “समय पर नहीं दिया” वाली गिनती (late) बढ़ेगी।</p>\n    <p class=\"warn small\"><b>ध्यान:</b> AI Credit अभी प्रयोग में है। नए नकली खातों से यह नहीं बढ़ता, पर यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे गारंटी न मानें।<br>AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Do not treat it as a guarantee.</p>\n    <p id=\"serverInfo\" class=\"muted small\">सर्वर से जानकारी ली जा रही है…</p>\n  </section>\n\n  <section class=\"card\">\n    <h2>1. वॉलेट</h2>\n    <button id=\"btnConnect\" class=\"primary\">MetaMask जोड़ें</button>\n    <div id=\"wallet\" class=\"small\"></div>\n  </section>\n\n  <section class=\"card\">\n    <h2>2. सौदे</h2>\n    <button id=\"btnRefresh\" disabled>ताज़ा करें</button>\n    <div id=\"deals\"><p class=\"muted\">पहले MetaMask जोड़ें।</p></div>\n  </section>\n</main>\n<footer class=\"muted small\">AIC x402 v0.9.1 (ऑनलाइन, कॉन्ट्रैक्ट v1.4) · कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, सिर्फ़ बहुत छोटी रकम से परखें।</footer>\n\n<script>\n'use strict';\nconst SEL = {\n  balanceOf: '0x70a08231', deals: '0x03988f84', dealsCount: '0x3bf251b9', deliver: '0xd9b42a7f', claimAfterReview: '0xf75c1454',\n  reputation: '0xb9f79451', deliverWindow: '0xcd89c3e1', reviewWindow: '0x9ca4218f',\n};\nconst STATUS_HI = ['सौदा नहीं मिला', 'पैसा एस्क्रो में (Funded)', 'हैश दर्ज हुआ (Delivered)', 'शिकायत दर्ज (Disputed)', 'पूरा: पैसा आपको मिला (Released)', 'पैसा खरीदार को वापस गया (Refunded)'];\nconst $ = (id) => document.getElementById(id);\nlet INFO = null, account = null, windows = { deliver: 86400, review: 86400 };\n\nconst strip = (h) => (String(h).startsWith('0x') ? String(h).slice(2) : String(h));\nconst pad = (h) => strip(h).toLowerCase().padStart(64, '0');\nconst encUint = (n) => BigInt(n).toString(16).padStart(64, '0');\nconst word = (hex, i) => strip(hex).slice(i * 64, i * 64 + 64);\nconst lower = (s) => String(s || '').toLowerCase();\nconst short = (a) => (a ? String(a).slice(0, 6) + '…' + String(a).slice(-4) : '');\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nconst esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nfunction usdc(atomic) { const n = BigInt(atomic); const f = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (n / 1000000n).toString() + (f ? '.' + f : '') + ' USDC'; }\nfunction hexToBytes(h) { const s = strip(h); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }\nconst txLink = (h) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/tx/' + esc(h) + '\">BaseScan</a>';\nconst addrLink = (a) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/address/' + esc(a) + '\">' + esc(short(a)) + '</a>';\nfunction timeLeft(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return (h ? h + ' घंटे ' : '') + m + ' मिनट'; }\n\nfunction provider() { if (!window.ethereum) throw new Error('MetaMask नहीं मिला। Chrome में MetaMask चालू करें और पेज दोबारा खोलें।'); return window.ethereum; }\nconst rpc = (method, params = []) => provider().request({ method, params });\nconst ethCall = (to, data, from) => rpc('eth_call', [from ? { from, to, data } : { to, data }, 'latest']);\nfunction decodeRevert(hex) {\n  try { const h = strip(hex); if (h.startsWith('08c379a0')) { const body = h.slice(8); const len = parseInt(body.slice(64, 128), 16); return 'execution reverted: ' + new TextDecoder().decode(hexToBytes(body.slice(128, 128 + len * 2))); } } catch (_) {}\n  return '';\n}\nfunction errText(e) {\n  if (!e) return 'अनजान गड़बड़';\n  if (e.code === 4001 || e.code === 'ACTION_REJECTED') return 'आपने MetaMask में मना कर दिया (Reject)।';\n  const d = e.data || (e.error && e.error.data);\n  const c = [];\n  if (d && typeof d === 'object') { if (d.message) c.push(d.message); if (typeof d.data === 'string') c.push(decodeRevert(d.data)); }\n  if (typeof d === 'string') c.push(decodeRevert(d));\n  if (e.message) c.push(e.message);\n  const good = c.filter(Boolean);\n  return good.find((x) => /revert/i.test(x)) || good[0] || String(e);\n}\nasync function ensureBase() {\n  if (lower(await rpc('eth_chainId')) === '0x2105') return;\n  try { await rpc('wallet_switchEthereumChain', [{ chainId: '0x2105' }]); }\n  catch (e) {\n    if (e.code === 4902) await rpc('wallet_addEthereumChain', [{ chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }]);\n    else throw e;\n  }\n  if (lower(await rpc('eth_chainId')) !== '0x2105') throw new Error('MetaMask में नेटवर्क \"Base\" चुनें।');\n}\nasync function sendTx(to, data, label) {\n  try { await ethCall(to, data, account); }\n  catch (e) { throw new Error(label + ' फ़ेल हो जाता, इसलिए नहीं भेजा: ' + errText(e)); }\n  let hash;\n  try { hash = await rpc('eth_sendTransaction', [{ from: account, to, data }]); }\n  catch (e) { throw new Error(label + ': ' + errText(e)); }\n  for (let i = 0; i < 120; i++) {\n    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);\n    if (r) { if (r.status !== '0x1') throw new Error(label + ' ब्लॉकचेन पर फ़ेल हुआ: ' + hash); return r; }\n    await sleep(1500);\n  }\n  throw new Error(label + ' की रसीद 3 मिनट में नहीं आई। BaseScan पर देखें: ' + hash);\n}\nconst isSeller = () => account && lower(account) === lower(INFO.seller);\n\nasync function connect() {\n  try {\n    const accs = await rpc('eth_requestAccounts');\n    account = lower(accs[0]);\n    await ensureBase();\n    try {\n      const [dw, rw] = await Promise.all([ethCall(INFO.escrow, SEL.deliverWindow), ethCall(INFO.escrow, SEL.reviewWindow)]);\n      windows = { deliver: Number(BigInt(dw)), review: Number(BigInt(rw)) };\n    } catch (_) {}\n    $('btnConnect').textContent = 'जुड़ा हुआ: ' + short(account);\n    $('btnRefresh').disabled = false;\n    await refreshWallet();\n    await loadDeals();\n  } catch (e) {\n    $('wallet').innerHTML = '<p class=\"bad\">' + esc(errText(e)) + '</p>';\n  }\n}\n\nasync function refreshWallet() {\n  if (!account) return;\n  const [bal, rep] = await Promise.all([ethCall(INFO.usdc, SEL.balanceOf + pad(account)), ethCall(INFO.escrow, SEL.reputation + pad(account))]);\n  let credit = null; // नया AI Credit इसी सर्वर से; कॉन्ट्रैक्ट वाला पुराना अंक नकली खातों से बढ़ सकता है, इसलिए नहीं दिखाते\n  try { credit = (await (await fetch('/aic/agents/' + account)).json()).creditDisplay; } catch (e) { credit = null; }\n  const good = Number(BigInt('0x' + word(rep, 2))), bad = Number(BigInt('0x' + word(rep, 3))), buyers = Number(BigInt('0x' + word(rep, 4))), reg = BigInt('0x' + word(rep, 6)) === 1n;\n  let html = '<div class=\"grid\">' +\n    '<span class=\"muted\">खाता</span><span>' + addrLink(account) + '</span>' +\n    '<span class=\"muted\">USDC</span><span>' + usdc(BigInt(bal)) + '</span>' +\n    '<span class=\"muted\">रेपुटेशन</span><span>AI Credit ' + esc(credit || '?') + ' · good ' + good + ', bad ' + bad + ' · खरीदार ' + buyers + (reg ? '' : ' · <b class=\"bad\">रजिस्टर नहीं</b>') + '</span>' +\n    '</div>';\n  if (!isSeller()) html += '<p class=\"warn\">यह सर्वर का बेचने वाला खाता नहीं है। MetaMask में ' + esc(short(INFO.seller)) + ' वाला खाता चुनें, तभी deliver कर पाएँगे।</p>';\n  $('wallet').innerHTML = html;\n}\n\nasync function readDeal(id) {\n  const raw = await ethCall(INFO.escrow, SEL.deals + encUint(id));\n  return { buyer: '0x' + word(raw, 0).slice(24), seller: '0x' + word(raw, 1).slice(24), amount: BigInt('0x' + word(raw, 2)), report: '0x' + word(raw, 4), createdAt: Number(BigInt('0x' + word(raw, 5))), deliverBy: Number(BigInt('0x' + word(raw, 6))), reviewBy: Number(BigInt('0x' + word(raw, 7))), status: Number(BigInt('0x' + word(raw, 11))) };\n}\n\nasync function loadDeals() {\n  const box = $('deals');\n  box.innerHTML = '<p><span class=\"spin\"></span> सौदे देख रहे हैं…</p>';\n  let count;\n  try { count = Number(BigInt(await ethCall(INFO.escrow, SEL.dealsCount))); }\n  catch (e) { box.innerHTML = '<p class=\"bad\">ब्लॉकचेन से सौदे नहीं पढ़ पाए: ' + esc(errText(e)) + '</p>'; return; }\n  const list = [];\n  for (let i = count - 1; i >= 0 && i >= count - 25; i--) {\n    try {\n      const d = await readDeal(i);\n      if (lower(d.seller) !== lower(INFO.seller)) continue;\n      let rh = null;\n      try { const r = await (await fetch('/aic/report?id=' + i, { cache: 'no-store' })).json(); rh = r.reportHash || null; } catch (_) {}\n      list.push({ dealId: String(i), pair: 'डेमो सिग्नल', amount: d.amount.toString(), buyer: d.buyer, transaction: '', servedAt: d.createdAt * 1000, reportHash: rh || '(हैश नहीं मिला)' });\n    } catch (_) {}\n  }\n  if (!list.length) { box.innerHTML = '<p class=\"muted\">अभी इस बेचने वाले का कोई सौदा नहीं।</p>'; return; }\n  box.innerHTML = list.map((r) =>\n    '<div class=\"deal\" id=\"d-' + esc(r.dealId) + '\">' +\n      '<div><b>सौदा #' + esc(r.dealId) + '</b> · ' + esc(r.pair) + ' · ' + usdc(r.amount) + ' · खरीदार ' + addrLink(r.buyer) + (r.transaction ? ' · ' + txLink(r.transaction) : '') + '</div>' +\n      '<div class=\"small muted\">सौदा बना: ' + esc(new Date(r.servedAt).toLocaleString('hi-IN')) + '</div>' +\n      '<div class=\"small\">इस सौदे के डेटा का हैश: <code>' + esc(r.reportHash) + '</code></div>' +\n      '<div class=\"status\" id=\"s-' + esc(r.dealId) + '\"><span class=\"spin\"></span> स्थिति देख रहे हैं…</div>' +\n      '<div id=\"a-' + esc(r.dealId) + '\"></div>' +\n    '</div>').join('');\n  for (const r of list) refreshDeal(r);\n}\n\nasync function refreshDeal(r) {\n  const sBox = $('s-' + r.dealId), aBox = $('a-' + r.dealId);\n  let d;\n  try { d = await readDeal(r.dealId); }\n  catch (e) { sBox.innerHTML = '<span class=\"bad\">स्थिति नहीं पढ़ पाए: ' + esc(errText(e)) + '</span>'; return; }\n  const now = Math.floor(Date.now() / 1000);\n  let html = 'स्थिति: <b>' + esc(STATUS_HI[d.status] || d.status) + '</b>';\n  aBox.innerHTML = '';\n  if (d.status === 1) {\n    const end = d.deliverBy;\n    if (now <= end) {\n      html += '<br>deliver करने के लिए ' + timeLeft(end - now) + ' बचे हैं।';\n      const b = addBtn(aBox, 'deliver: हैश ब्लॉकचेन पर दर्ज करें', 'primary', (btn) => act(btn, r, SEL.deliver + encUint(r.dealId) + pad(r.reportHash), 'deliver'));\n      b.disabled = !isSeller() || !/^0x[0-9a-fA-F]{64}$/.test(r.reportHash);\n    } else html += '<br><span class=\"warn\">deliver का समय निकल गया। खरीदार पैसा वापस ले सकता है।</span>';\n  } else if (d.status === 2) {\n    html += lower(d.report) === lower(r.reportHash) ? '<br><span class=\"ok\">✓ दर्ज हैश वही है जो सर्वर ने भेजा था।</span>' : '<br><span class=\"bad\">✗ दर्ज हैश सर्वर के हैश से अलग है!</span>';\n    const end = d.reviewBy;\n    if (now <= end) html += '<br>खरीदार की जाँच चल रही है। ' + timeLeft(end - now) + ' बाद, अगर खरीदार कुछ न कहे, तो आप पैसा ले सकते हैं।';\n    else { const b = addBtn(aBox, 'पैसा लें (claimAfterReview)', 'primary', (btn) => act(btn, r, SEL.claimAfterReview + encUint(r.dealId), 'claimAfterReview')); b.disabled = !isSeller(); }\n  } else if (d.status === 3) html += '<br>खरीदार ने शिकायत की है। फ़ैसला इस सौदे का जज करेगा।';\n  sBox.innerHTML = html;\n}\n\nfunction addBtn(box, text, cls, fn) { const b = document.createElement('button'); b.textContent = text; if (cls) b.className = cls; b.onclick = () => fn(b); box.appendChild(b); return b; }\nasync function act(btn, r, data, label) {\n  btn.disabled = true; btn.textContent = label + ': MetaMask में Confirm करें…';\n  try { await sendTx(INFO.escrow, data, label); await refreshDeal(r); refreshWallet().catch(() => {}); }\n  catch (e) { btn.disabled = false; btn.textContent = label + ' (फिर से)'; const d = document.createElement('div'); d.className = 'error'; d.textContent = errText(e); btn.parentElement.appendChild(d); }\n}\n\nasync function init() {\n  try {\n    INFO = await (await fetch('/aic/info', { cache: 'no-store' })).json();\n    let html = 'सर्वर का बेचने वाला: ' + addrLink(INFO.seller) + ' · एस्क्रो: ' + addrLink(INFO.escrow) + (INFO.contract.version ? ' (' + esc(INFO.contract.version) + ')' : '') + ' · कीमत ' + esc(INFO.price);\n    if (INFO.warnings && INFO.warnings.length) html += '<br><span class=\"warn\">सर्वर की चेतावनी: ' + esc(INFO.warnings.join(' | ')) + '</span>';\n    $('serverInfo').innerHTML = html;\n  } catch (e) {\n    $('serverInfo').innerHTML = '<span class=\"bad\">सर्वर से जानकारी नहीं मिली। थोड़ी देर बाद पेज दोबारा खोलें।</span>';\n    return;\n  }\n  $('btnConnect').onclick = connect;\n  $('btnRefresh').onclick = () => { refreshWallet().catch(() => {}); loadDeals(); };\n  if (window.ethereum && window.ethereum.on) {\n    window.ethereum.on('accountsChanged', (a) => { account = a && a[0] ? lower(a[0]) : null; $('btnConnect').textContent = account ? 'जुड़ा हुआ: ' + short(account) : 'MetaMask जोड़ें'; refreshWallet().catch(() => {}); loadDeals(); });\n    window.ethereum.on('chainChanged', () => location.reload());\n  }\n}\ninit();\n</script>\n</body>\n</html>\n";

// ---------------- Multicall3: many eth_calls in one request ----------------
// aggregate3((address target, bool allowFailure, bytes callData)[]) -> (bool success, bytes returnData)[]
function encodeAggregate3(calls) {
  const tuples = calls.map((c) => {
    const data = strip0x(c.data);
    const len = data.length / 2;
    const padded = data.padEnd(Math.ceil(len / 32) * 64, '0');
    return encAddr(c.to) + encUint(1) + encUint(96) + encUint(len) + padded;
  });
  let head = '', body = '', off = calls.length * 32;
  for (const t of tuples) { head += encUint(off); body += t; off += t.length / 2; }
  return SEL.aggregate3 + encUint(32) + encUint(calls.length) + head + body;
}
function decodeAggregate3(hex, n) {
  const h = strip0x(hex);
  const w = (pos) => BigInt('0x' + (h.slice(pos * 2, pos * 2 + 64) || '0'));
  const arr = Number(w(0));
  if (Number(w(arr)) !== n) throw new Error('Multicall answer is incomplete');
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
async function multiCall(cfg, calls) {
  const out = [];
  for (let i = 0; i < calls.length; i += 100) {
    const chunk = calls.slice(i, i + 100);
    out.push(...decodeAggregate3(await ethCall(cfg, MULTICALL, encodeAggregate3(chunk)), chunk.length));
  }
  return out;
}

// ==== AI CREDIT 2 : शुरू (यह हिस्सा हर वर्कर में हूबहू यही है; असली फ़ाइल credit/ai-credit.mjs, बदलें तो credit/embed.mjs चलाएँ) ====
const GIVE_DIV = 4; // आगे देने की हद: अपने क्रेडिट का 1/4
const low = (a) => String(a).toLowerCase();
const pairKey = (b, s) => b * 1048576 + s;
// असली हिसाब। रकम और क्रेडिट पूरे अंक हैं (6 दशमलव वाला USDC), इसलिए नतीजा हर जगह एक ही आता है।
// rows: [सौदा, खरीदार का नंबर, बेचने वाले का नंबर, रकम, 0 पैसा मिला | 1 खरीदार शिकायत हारा | 2 बेचने वाला हारा], names: पते, isRoot(i)
// confirmed: Map(जोड़ी -> खरीदार ने ख़ुद कितने सौदे माने); जो जोड़ी न हो, उसके सारे माने हुए। bad: Map(बेचने वाला -> जज से हारी); जो न हो, उसकी सारी हारी हुई।
function creditFold(rows, names, isRoot, confirmed = null, bad = null) {
  const acc = names.map((address, i) => ({ address, root: isRoot(i), credit: 0, given: 0, fromRoots: 0, trustedBuyers: 0, good: 0, noTrust: 0, lostAsSeller: 0, lostAsBuyer: 0 }));
  if (rows.some((r, i) => i && rows[i - 1][0] > r[0])) rows = [...rows].sort((x, y) => x[0] - y[0]);
  const skip = new Set(), pair = new Map(), trusts = new Set();
  // समय निकलने पर पैसा ख़ुद लिया गया हो (claimAfterReview), तो खरीदार ने माना नहीं: नहीं गिनना। कॉन्ट्रैक्ट सिर्फ़ गिनती बताता है,
  // इसलिए शक हो तो बड़ी रकम वाले छोड़ो। वैसे ही, जज ने समय पर फ़ैसला न दिया हो तो बेचने वाला हारा नहीं; शक हो तो बाद वाली हारी मानो।
  const drop = (map, kind, key, order) => {
    if (!map || !map.size) return;
    const by = new Map();
    for (const r of rows) if (r[4] === kind) { const k = key(r); if (map.has(k)) { if (!by.has(k)) by.set(k, []); by.get(k).push(r); } }
    for (const [k, v] of by) if (v.length > map.get(k)) v.sort(order).slice(0, v.length - map.get(k)).forEach((r) => skip.add(r));
  };
  drop(confirmed, 0, (r) => pairKey(r[1], r[2]), (x, y) => y[3] - x[3] || x[0] - y[0]);
  drop(bad, 2, (r) => r[2], (x, y) => x[0] - y[0]);
  for (const r of rows) {
    if (skip.has(r) || r[1] === r[2]) continue;
    const b = acc[r[1]], s = acc[r[2]];
    if (r[4] === 1) { b.lostAsBuyer++; b.credit = Math.floor(b.credit / 2); continue; }
    if (r[4] === 2) { s.lostAsSeller++; s.credit = Math.floor(s.credit / 2); continue; }
    const k = pairKey(r[1], r[2]), n = (pair.get(k) || 0) + 1;
    pair.set(k, n);
    s.good++;
    let pts = Math.floor(r[3] / n);
    if (!b.root) { pts = Math.max(0, Math.min(pts, Math.floor(b.credit / GIVE_DIV) - b.given)); b.given += pts; } // आगे देने को जितना बचा है, उतना ही
    if (!pts) { s.noTrust++; continue; }
    s.credit += pts;
    if (b.root) s.fromRoots += pts;
    if (!trusts.has(k)) { trusts.add(k); s.trustedBuyers++; }
  }
  return acc;
}

// ---- चेन से पढ़ना। read(calldata[]) कॉन्ट्रैक्ट से उतने ही जवाब (hex) लौटाए, गड़बड़ हो तो throw करे। ----
const CREDIT_MAX = 2500, CREDIT_CHUNK = 80, BOOK_KEY = 'credit:book';
const CREDIT_SEL = { deals: '0x03988f84', pairDeals: '0x201aa6b5', agents: '0xfd66091e' };
async function creditRead(read, list) {
  const out = [];
  for (let k = 0; k < list.length; k += CREDIT_CHUNK) out.push(...await read(list.slice(k, k + CREDIT_CHUNK)));
  return out;
}
const pad64 = (x) => x.padStart(64, '0');
// निपटे सौदों की किताब: { n: यहाँ तक देखे, o: इनमें से अभी खुले, a: पते, d: rows }
// निपटा सौदा कभी नहीं बदलता, इसलिए दोबारा पढ़ना नहीं पड़ता। prev = इसी वर्कर की पिछली किताब, kv = सबकी साझी किताब।
// have = जो सौदे वर्कर पहले ही पढ़ चुका। save = KV में लिखने की इजाज़त (25 नए निपटे सौदों पर एक बार)।
async function creditBook(read, count, { have = [], prev = null, kv = null, save = false, escrow = '' } = {}) {
  const good = (x) => x && x.v === 1 && x.escrow === low(escrow) && Array.isArray(x.d) && Array.isArray(x.a) && Array.isArray(x.o) && Number.isInteger(x.n);
  let old = good(prev) ? prev : null, saved = old ? old.saved || 0 : 0;
  if (!old && kv) { try { old = JSON.parse((await kv.get(BOOK_KEY)) || 'null'); } catch { old = null; } if (good(old)) saved = old.d.length; else old = null; }
  if (!old) { const from = Math.max(0, count - CREDIT_MAX); old = { v: 1, escrow: low(escrow), from, n: from, o: [], a: [], d: [] }; }
  const b = { ...old, a: [...old.a], d: [...old.d], o: [] }; // नक़ल: बीच में गड़बड़ हो, तो पिछली किताब जस की तस रहे
  const known = new Map(have.map((d) => [d.id, d])), at = new Map(b.a.map((x, i) => [x, i]));
  const want = [...old.o, ...Array.from({ length: Math.max(0, count - old.n) }, (_, i) => old.n + i)], miss = want.filter((id) => !known.has(id));
  const res = await creditRead(read, miss.map((id) => CREDIT_SEL.deals + pad64(id.toString(16))));
  miss.forEach((id, i) => {
    const h = String(res[i]).replace(/^0x/, '');
    if (h.length < 768) throw new Error('deal #' + id + ': short answer');
    known.set(id, { buyer: '0x' + h.slice(24, 64), seller: '0x' + h.slice(88, 128), amount: parseInt(h.slice(180, 192), 16), resolveBy: parseInt(h.slice(564, 576), 16), status: parseInt(h.slice(766, 768), 16) });
  });
  const idx = (x) => { x = low(x); if (!at.has(x)) { at.set(x, b.a.length); b.a.push(x); } return at.get(x); };
  for (const id of want) {
    const d = known.get(id);
    if (d.status < 4) b.o.push(id);
    else if (d.status === 4 || d.resolveBy) b.d.push([id, idx(d.buyer), idx(d.seller), Number(d.amount), d.status === 5 ? 2 : d.resolveBy ? 1 : 0]); // बिना शिकायत लौटा सौदा हिसाब में नहीं
  }
  b.n = Math.max(count, old.n);
  b.saved = saved;
  if (save && kv && b.d.length - saved >= 25) { const { saved: _, ...plain } = b; await kv.put(BOOK_KEY, JSON.stringify(plain)); b.saved = b.d.length; }
  return b;
}
// किताब से सबका AI Credit: Map(पता -> रिकॉर्ड)। जिन खरीदारों ने कुछ दिया, उनके लिए कॉन्ट्रैक्ट से पूछता है कि कितने सौदे उन्होंने ख़ुद माने।
async function creditScores(read, book, roots) {
  const root = new Set(roots.map(low)), isRoot = (i) => root.has(book.a[i]), first = creditFold(book.d, book.a, isRoot), pairs = new Set(), lost = new Set();
  for (const r of book.d) {
    if (r[4] === 0 && (first[r[1]].root || first[r[1]].given > 0)) pairs.add(pairKey(r[1], r[2]));
    if (r[4] === 2 && first[r[2]].trustedBuyers) lost.add(r[2]);
  }
  let acc = first;
  if (pairs.size || lost.size) {
    const P = [...pairs], L = [...lost], arg = (i) => pad64(book.a[i].slice(2)), num = (h, i) => parseInt(String(h).replace(/^0x/, '').slice(i * 64 + 52, i * 64 + 64) || '0', 16);
    const res = await creditRead(read, [...P.map((k) => CREDIT_SEL.pairDeals + arg(Math.floor(k / 1048576)) + arg(k % 1048576)), ...L.map((i) => CREDIT_SEL.agents + arg(i))]);
    acc = creditFold(book.d, book.a, isRoot, new Map(P.map((k, i) => [k, num(res[i], 0)])), new Map(L.map((x, i) => [x, num(res[P.length + i], 5)])));
  }
  return new Map(acc.map((x) => [x.address, x]));
}
// ==== AI CREDIT 2 : ख़त्म ====

// ---------------- AI Credit 2, seen from this server's trust roots or from any address an agent passes ----------------
let bookMem = null; // finished deals never change, so this isolate reads each of them once
async function trustScores(cfg, count, have, roots) {
  const read = async (list) => (await multiCall(cfg, list.map((data) => ({ to: cfg.ESCROW, data })))).map((r) => { if (!r.ok) throw new Error('could not read the AIC contract'); return r.data; });
  bookMem = await creditBook(read, count, { have, prev: bookMem, kv: cfg.creditKv, escrow: cfg.ESCROW });
  return { scores: await creditScores(read, bookMem, roots), complete: bookMem.from === 0, roots };
}
// the score fields of one agent; null when the deals could not be read just now
function creditFields(t, address, contractCredit) {
  const x = t && t.scores.get(lower(address)), n = t ? (x ? x.credit : 0) : null;
  return {
    credit: n === null ? null : String(n), creditDisplay: n === null ? '?' : fmt6(n),
    trustedBuyers: t ? (x ? x.trustedBuyers : 0) : null, unverifiedDeals: t ? (x ? x.noTrust : 0) : null, isTrustRoot: !!t && t.roots.includes(lower(address)),
    contractCredit: contractCredit.toString(), contractCreditDisplay: fmt6(contractCredit),
  };
}
const byCredit = (x, y) => Number(y.credit || 0) - Number(x.credit || 0) || y.trustedBuyers - x.trustedBuyers || y.good - x.good || x.bad - y.bad;
const CREDIT_FIELDS = 'credit = AI Credit (6 decimals), computed from trusted buyers only, see rule; trustedBuyers = buyers that gave some of it; unverifiedDeals = confirmed deals that gave nothing because the buyer had no trust to give; contractCredit = the older number stored in the contract, which new accounts can raise.';
async function sellerRecord(cfg) {
  try { return (await directory(cfg)).agents.find((a) => a.address === lower(cfg.SELLER)) || null; } catch { return null; }
}

// ---------------- directory: every agent seen in recent deals, with AI Credit ----------------
let dirCache = null;
async function directory(cfg) {
  const key = lower(cfg.RPC_URL + '|' + cfg.ESCROW + '|' + cfg.SELLER);
  if (dirCache && dirCache.key === key && Date.now() - dirCache.at < 60000) return dirCache.data;
  const E = cfg.ESCROW;
  const head = await multiCall(cfg, [
    { to: E, data: SEL.VERSION }, { to: E, data: SEL.dealsCount }, { to: E, data: SEL.bondAmount },
    { to: E, data: SEL.minDealAmount }, { to: E, data: SEL.maxDealAmount }, { to: E, data: SEL.paused },
  ]);
  const num = (r) => (r && r.ok && strip0x(r.data).length >= 64 ? BigInt('0x' + word(r.data, 0)) : null);
  let version = null;
  try { version = head[0].ok ? decodeString(head[0].data) : null; } catch { version = null; }
  const n = Number(num(head[1]) || 0n);
  const bond = num(head[2]);
  const from = Math.max(0, n - DIRECTORY_MAX_DEALS);
  const ids = [];
  for (let i = from; i < n; i++) ids.push(i);
  const dealRes = await multiCall(cfg, ids.map((i) => ({ to: E, data: SEL.deals + encUint(i) })));
  const seen = new Map();
  const touch = (a) => {
    const k = lower(a);
    if (!seen.has(k)) seen.set(k, { address: k, dealsAsSeller: 0, dealsAsBuyer: 0, lastDealAt: 0 });
    return seen.get(k);
  };
  const have = [];
  dealRes.forEach((r, k) => {
    if (!r.ok) return;
    let d;
    try { d = decodeDeal(r.data); } catch { return; }
    have.push({ ...d, id: ids[k] });
    const s = touch(d.seller); s.dealsAsSeller += 1; s.lastDealAt = Math.max(s.lastDealAt, d.createdAt);
    const b = touch(d.buyer); b.dealsAsBuyer += 1; b.lastDealAt = Math.max(b.lastDealAt, d.createdAt);
  });
  if (isAddr(cfg.SELLER)) touch(cfg.SELLER);
  let trust = null;
  try { trust = await trustScores(cfg, n, have, cfg.roots); } catch { trust = null; } // the rest of the directory still works
  const list = [...seen.values()];
  const recs = await multiCall(cfg, list.flatMap((a) => [
    { to: E, data: SEL.agents + encAddr(a.address) },
    { to: E, data: SEL.agentExtra + encAddr(a.address) },
  ]));
  const agents = list.map((a, k) => {
    const ag = recs[2 * k], ex = recs[2 * k + 1];
    const w = (r, i) => (r && r.ok && strip0x(r.data).length >= (i + 1) * 64 ? BigInt('0x' + word(r.data, i)) : 0n);
    return {
      address: a.address,
      registered: w(ag, 0) === 1n,
      bondAtomic: w(ag, 1).toString(),
      bondOk: bond != null ? w(ag, 1) >= bond : null,
      ...creditFields(trust, a.address, w(ag, 2)),
      volumeAtomic: w(ag, 3).toString(),
      good: Number(w(ag, 4)),
      bad: Number(w(ag, 5)),
      openDeals: Number(w(ag, 6)),
      lostDisputesAsBuyer: Number(w(ag, 7)),
      uniqueBuyers: Number(w(ag, 8)),
      disputesOpened: Number(w(ex, 0)),
      late: Number(w(ex, 1)),
      lateScore: w(ex, 2).toString(),
      dealsAsSeller: a.dealsAsSeller,
      dealsAsBuyer: a.dealsAsBuyer,
      lastDealAt: a.lastDealAt ? new Date(a.lastDealAt * 1000).toISOString() : null,
    };
  });
  agents.sort(byCredit);
  const fmtUsdc = (v) => (v != null ? usdcText(v) : null);
  const data = {
    escrow: E, chainId: CHAIN_ID, contractVersion: version, generatedAt: new Date().toISOString(),
    dealsCount: n, scannedDeals: ids.length,
    params: { bond: fmtUsdc(bond), minDeal: fmtUsdc(num(head[3])), maxDeal: fmtUsdc(num(head[4])), paused: num(head[5]) === 1n },
    testMode: { enabled: true, note: TEST_MODE_NOTE },
    warning: AI_CREDIT_WARNING_EN,
    rule: AI_CREDIT_RULE, trustRoots: cfg.roots, creditComplete: trust ? trust.complete : null,
    ownView: 'Do not want to trust our roots? Add ?root=<address of a buyer you trust, for example your own> and the scores are computed from there.',
    fields: CREDIT_FIELDS + ' good = deals the buyer confirmed; bad = disputes lost as seller; late = buyers who found a delivery late; disputesOpened = disputes this agent opened as buyer; lostDisputesAsBuyer = disputes it lost as buyer.',
    agents,
  };
  dirCache = { at: Date.now(), key, data, trust, n };
  return data;
}
// the same directory from another point of view: only the deals that this root trusts count
async function directoryFrom(cfg, root) {
  const data = await directory(cfg), t = await trustScores(cfg, dirCache.n, [], [lower(root)]);
  return { ...data, trustRoots: t.roots, creditComplete: t.complete, agents: data.agents.map((a) => ({ ...a, ...creditFields(t, a.address, a.contractCredit) })).sort(byCredit) };
}

// ---------------- one agent's record, straight from the chain ----------------
async function agentRecord(cfg, address, root) {
  const E = cfg.ESCROW;
  const r = await multiCall(cfg, [
    { to: E, data: SEL.agents + encAddr(address) },
    { to: E, data: SEL.agentExtra + encAddr(address) },
    { to: E, data: SEL.bondAmount },
  ]);
  const w = (x, i) => (x && x.ok && strip0x(x.data).length >= (i + 1) * 64 ? BigInt('0x' + word(x.data, i)) : 0n);
  const ag = r[0], ex = r[1];
  const bond = r[2] && r[2].ok ? w(r[2], 0) : null;
  let dir = null, trust = null;
  try { dir = await directory(cfg); trust = root ? await trustScores(cfg, dirCache.n, [], [lower(root)]) : dirCache.trust; } catch { trust = null; }
  const rec = {
    address: lower(address), escrow: E, chainId: CHAIN_ID, readAt: new Date().toISOString(),
    registered: w(ag, 0) === 1n,
    bondAtomic: w(ag, 1).toString(),
    bondOk: bond != null ? w(ag, 1) >= bond : null,
    ...creditFields(trust, address, w(ag, 2)),
    trustRoots: root ? [lower(root)] : cfg.roots,
    volumeAtomic: w(ag, 3).toString(),
    good: Number(w(ag, 4)),
    bad: Number(w(ag, 5)),
    openDeals: Number(w(ag, 6)),
    lostDisputesAsBuyer: Number(w(ag, 7)),
    uniqueBuyers: Number(w(ag, 8)),
    disputesOpened: Number(w(ex, 0)),
    late: Number(w(ex, 1)),
    lateScore: w(ex, 2).toString(),
    recentDeals: null,
    rule: AI_CREDIT_RULE, fields: CREDIT_FIELDS,
    warning: AI_CREDIT_WARNING_EN,
  };
  if (dir) {
    const hit = dir.agents.find((a) => a.address === rec.address);
    rec.recentDeals = { scannedDeals: dir.scannedDeals, asSeller: hit ? hit.dealsAsSeller : 0, asBuyer: hit ? hit.dealsAsBuyer : 0, lastDealAt: hit ? hit.lastDealAt : null };
  }
  return rec;
}
async function health(cfg) {
  const c = await chainInfo(cfg);
  return { ok: c.ok && cfg.ready, server: WORKER_VERSION, rpcOk: c.ok, contractVersion: c.version || null, paused: c.paused ?? null, ready: cfg.ready, setup: cfg.setup, warnings: c.warnings, at: new Date().toISOString() };
}

// ---------------- pages for people (English, with Hindi lines) ----------------
const PAGE_CSS = 'body{margin:0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif;background:#f7f8fa;color:#14202b}' +
  'main{max-width:960px;margin:0 auto;padding:22px 16px 48px}h1{font-size:26px;margin:4px 0 6px}h2{font-size:19px;margin:24px 0 8px}' +
  '.soft{color:#5b6b7a}.card{background:#fff;border:1px solid #dde3ea;border-radius:12px;padding:14px 16px;margin:12px 0}' +
  '.warn{background:#fff6e0;border-color:#f0c36d}.bad{background:#fdecea;border-color:#f3a59c}a{color:#0b62c4}' +
  'code,.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px;overflow-wrap:anywhere}' +
  'table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:7px 6px;border-bottom:1px solid #e6ebf0;text-align:left;vertical-align:top}' +
  'th{color:#5b6b7a;font-weight:600}.num{text-align:right;white-space:nowrap}.ok{color:#14804a}.no{color:#b3261e}ul{padding-left:20px}li{margin:3px 0}';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const bsAddr = (a) => '<a class="mono" href="https://basescan.org/address/' + esc(a) + '">' + esc(a) + '</a>';
function pageShell(title, body) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) +
    '</title><link rel="alternate" type="text/plain" href="/llms.txt"><style>' + PAGE_CSS + '</style></head><body><main>' + body + '</main></body></html>';
}
function warnBox() {
  return '<div class="card warn"><b>' + esc(TEST_MODE_NOTE) + '</b><br>' + esc(AI_CREDIT_WARNING_EN) +
    '<br><span lang="hi">टेस्ट मोड: कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, एक सौदा 1 USDC तक। ' + esc(AI_CREDIT_WARNING_HI) + '</span></div>';
}

// ---------------- OpenAPI description, for developers and agent frameworks ----------------
const ROOT_PARAM = { name: 'root', in: 'query', required: false, schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' }, description: 'A buyer you trust, for example your own address: AI Credit is then computed from there.' };
function openapi(cfg, origin) {
  const obj = (d) => ({ description: d, content: { 'application/json': { schema: { type: 'object' } } } });
  return {
    openapi: '3.1.0',
    info: {
      title: 'AIC x402', version: WORKER_VERSION,
      summary: 'Escrow payments and on-chain reputation for AI agents over x402 (test mode).',
      description: TEST_MODE_NOTE + ' ' + AI_CREDIT_WARNING_EN + ' Step-by-step guide: ' + origin + '/llms.txt. MCP endpoint: ' + origin + '/mcp.',
      license: { name: 'MIT', identifier: 'MIT' },
    },
    servers: [{ url: origin }],
    paths: {
      [cfg.RESOURCE_PATH]: { get: {
        operationId: 'buyData', summary: 'Buy ' + cfg.PRODUCT_NAME + ' (x402, scheme ' + SCHEME + ')',
        description: 'Without PAYMENT-SIGNATURE the answer is HTTP 402 with the payment request. After createDeal on the escrow, repeat the request with PAYMENT-SIGNATURE to get the data. See /llms.txt.',
        parameters: [{ name: 'PAYMENT-SIGNATURE', in: 'header', required: false, schema: { type: 'string' }, description: 'base64(JSON {x402Version: 2, accepted, payload: {dealId, transaction, secret}})' }],
        responses: { 200: { description: 'The data. The PAYMENT-RESPONSE header (base64 JSON) holds reportHash = sha256(body). Check it against the acceptance list of the offer before confirm.' }, 502: obj('The answer of the seller\'s data source was not complete, so it was not handed out'), 402: obj('Payment required: accepts[0] has scheme aic-escrow, amount, seller, acceptance (what a complete answer contains), terms and a one-time secret.') },
      } },
      '/aic/info': { get: { operationId: 'getServerInfo', summary: 'This server, its seller and the AIC contract', responses: { 200: obj('Server description') } } },
      '/aic/health': { get: { operationId: 'getHealth', summary: 'Health check', responses: { 200: obj('Health') } } },
      '/aic/agents': { get: { operationId: 'listAgents', summary: 'Agents in recent AIC deals, sorted by AI Credit', parameters: [ROOT_PARAM], responses: { 200: obj('Directory'), 400: obj('Bad root') } } },
      '/aic/agents/{address}': { get: {
        operationId: 'getAgent', summary: "One agent's AIC record, read live from Base",
        parameters: [{ name: 'address', in: 'path', required: true, schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' } }, ROOT_PARAM],
        responses: { 200: obj('Agent record'), 400: obj('Bad address') },
      } },
      '/aic/report': { get: {
        operationId: 'getReportHash', summary: 'The reportHash a seller should deliver for a deal',
        parameters: [{ name: 'id', in: 'query', required: true, schema: { type: 'integer', minimum: 0 } }],
        responses: { 200: obj('Report hash') },
      } },
      '/llms.txt': { get: { operationId: 'getGuide', summary: 'Plain-text guide for AI agents', responses: { 200: { description: 'Guide', content: { 'text/plain': { schema: { type: 'string' } } } } } } },
    },
  };
}

// ---------------- MCP (Model Context Protocol): read-only tools for AI assistants ----------------
// Streamable HTTP transport, JSON answers only (no SSE stream). Nothing here can move money:
// an agent pays with its own wallet, following aic_guide.
const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const NO_INPUT = { type: 'object', properties: {}, additionalProperties: false };
const MCP_TOOLS = [
  { name: 'aic_guide', title: 'How to buy and sell with AIC', description: 'Step-by-step guide for AI agents: join AIC, buy data over x402 with escrow, deliver as a seller, confirm or dispute. Includes the live contract limits.', inputSchema: NO_INPUT },
  { name: 'aic_offer', title: "This server's offer", description: 'What this server sells, what a complete answer contains (acceptance list), the price, the seller and its AI Credit, plus the exact x402 payment request (scheme aic-escrow) with a fresh one-time secret.', inputSchema: NO_INPUT },
  { name: 'aic_agents', title: 'AIC agent directory', description: 'Agents seen in recent AIC deals, sorted by AI Credit, with good and bad marks, late deliveries and disputes.', inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100, description: 'How many agents to return (default 20)' }, root: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'Optional: a buyer you trust, for example your own address. AI Credit is then computed from there instead of from this server\'s trust roots.' } }, additionalProperties: false } },
  { name: 'aic_agent', title: "One agent's record", description: "Read one agent's AIC record live from Base: registered, bond, AI Credit, good, bad, late, disputes. Check a seller here before paying.", inputSchema: { type: 'object', properties: { address: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'The agent wallet address' }, root: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'Optional: a buyer you trust, for example your own address. AI Credit is then computed from there instead of from this server\'s trust roots.' } }, required: ['address'], additionalProperties: false } },
  { name: 'aic_contract', title: 'AIC contract and limits', description: 'The AIC escrow contract on Base mainnet: version, bond, deal limits, time windows and the test-mode warning.', inputSchema: NO_INPUT },
];
async function mcpTool(cfg, origin, name, args) {
  switch (name) {
    case 'aic_guide': return { text: await guideText(cfg, origin) };
    case 'aic_offer': {
      if (!cfg.ready) return { error: 'this server is not set up to sell yet: ' + cfg.setup.join('; ') };
      const c = await chainInfo(cfg), me = await sellerRecord(cfg);
      return { data: {
        product: { name: cfg.PRODUCT_NAME, description: cfg.PRODUCT_DESCRIPTION, acceptance: cfg.acceptance }, price: priceText(cfg), priceAtomic: cfg.PRICE_ATOMIC,
        seller: cfg.SELLER, sellerReputation: c.sellerCredit != null ? { credit: me ? me.creditDisplay : '?', trustedBuyers: me ? me.trustedBuyers : null, good: c.sellerGood, bad: c.sellerBad, registered: c.sellerRegistered } : null,
        resourceUrl: origin + cfg.RESOURCE_PATH,
        paymentRequired: await paymentRequired(cfg, origin, 'pay into the escrow with createDeal, then call the resource with PAYMENT-SIGNATURE'),
        testMode: TEST_MODE_NOTE,
      } };
    }
    case 'aic_agents': {
      const lim = Number.isInteger(args.limit) ? Math.min(100, Math.max(1, args.limit)) : 20;
      if (args.root !== undefined && !isAddr(args.root)) return { error: 'root must be 0x followed by 40 hex digits' };
      const d = args.root ? await directoryFrom(cfg, args.root) : await directory(cfg);
      return { data: { ...d, agents: d.agents.slice(0, lim) } };
    }
    case 'aic_agent': {
      if (!isAddr(args.address)) return { error: 'address must be 0x followed by 40 hex digits' };
      if (args.root !== undefined && !isAddr(args.root)) return { error: 'root must be 0x followed by 40 hex digits' };
      return { data: await agentRecord(cfg, args.address, args.root) };
    }
    case 'aic_contract': {
      const i = await info(cfg, origin);
      return { data: { escrow: i.escrow, usdc: i.usdc, chainId: i.chainId, contract: i.contract, testMode: i.testMode, aiCreditWarning: i.aiCreditWarning, warnings: i.warnings } };
    }
    default: return null;
  }
}
async function mcpOne(cfg, origin, m) {
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    return { jsonrpc: '2.0', id: m && m.id !== undefined ? m.id : null, error: { code: -32600, message: 'Invalid Request' } };
  }
  if (m.id === undefined) return null; // a notification (for example notifications/initialized): nothing to answer
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  const p = m.params && typeof m.params === 'object' ? m.params : {};
  switch (m.method) {
    case 'initialize':
      return ok({
        protocolVersion: MCP_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : MCP_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'aic-x402', title: 'AIC x402 trust layer', version: WORKER_VERSION },
        instructions: 'Read-only tools for AIC, a trust layer for payments between AI agents on Base: escrow, disputes and AI Credit. ' +
          'Use aic_agent to check a seller before paying, aic_offer to get a payment request, and aic_guide for every step. ' +
          'Paying is done by the agent itself with its own wallet. ' + TEST_MODE_NOTE,
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: MCP_TOOLS.map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: true } })) });
    case 'tools/call': {
      const args = p.arguments && typeof p.arguments === 'object' ? p.arguments : {};
      let r;
      try { r = await mcpTool(cfg, origin, p.name, args); }
      catch (e) { return ok({ content: [{ type: 'text', text: 'Could not read the chain right now: ' + e.message }], isError: true }); }
      if (r === null) return err(-32602, 'Unknown tool: ' + String(p.name));
      if (r.error) return ok({ content: [{ type: 'text', text: r.error }], isError: true });
      if (r.text) return ok({ content: [{ type: 'text', text: r.text }] });
      return ok({ content: [{ type: 'text', text: JSON.stringify(r.data, null, 2) }], structuredContent: r.data });
    }
    default: return err(-32601, 'Method not found: ' + m.method);
  }
}
async function mcpHandle(request, cfg, origin) {
  let msg;
  try { msg = await request.json(); } catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (Array.isArray(msg)) {
    const out = (await Promise.all(msg.map((m) => mcpOne(cfg, origin, m)))).filter(Boolean);
    return out.length ? json(200, out) : new Response(null, { status: 202, headers: CORS });
  }
  const r = await mcpOne(cfg, origin, msg);
  return r ? json(200, r) : new Response(null, { status: 202, headers: CORS });
}

// ---------------- start page ----------------
const LANDING_CSS = '.hero{background:linear-gradient(135deg,#0b1f33,#123a5c 60%,#14506e);color:#fff;border-radius:16px;padding:28px 22px;margin:6px 0 14px}' +
  '.hero h1{font-size:30px;line-height:1.2;margin:8px 0 10px}.hero p{color:#d7e6f3;margin:0 0 14px}.badge{display:inline-block;font-size:12px;letter-spacing:.04em;background:#ffcf66;color:#3a2a00;border-radius:999px;padding:3px 10px;font-weight:700}' +
  '.btns a{display:inline-block;margin:4px 6px 4px 0;padding:9px 14px;border-radius:10px;background:#fff;color:#0b2a44;text-decoration:none;font-weight:600;font-size:15px}.btns a.ghost{background:transparent;color:#fff;border:1px solid #9cc3e0}' +
  '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.feat b{display:block;margin-bottom:4px}' +
  '.stats{display:flex;flex-wrap:wrap;gap:10px}.stat{flex:1 1 140px;background:#fff;border:1px solid #dde3ea;border-radius:12px;padding:10px 14px}.stat .n{font-size:24px;font-weight:700}.stat .l{color:#5b6b7a;font-size:13px}' +
  'pre{background:#0f1720;color:#e6edf3;border-radius:10px;padding:12px 14px;overflow-x:auto;white-space:pre-wrap;word-break:break-all;font-size:14px;margin:8px 0}ol{padding-left:22px}';

async function landingHtml(cfg, origin) {
  const c = await chainInfo(cfg);
  let dir = null;
  try { dir = await directory(cfg); } catch { dir = null; }
  const me = dir ? dir.agents.find((a) => a.address === lower(cfg.SELLER)) : null;
  let h = '<style>' + LANDING_CSS + '</style>';
  h += '<section class="hero"><span class="badge">TEST MODE · BASE MAINNET · OPEN SOURCE (MIT)</span>' +
    '<h1>The trust layer for AI agent payments</h1>' +
    '<p>x402 payments that wait in an escrow until the buyer confirms the data. Every completed deal builds the seller\'s on-chain <b>AI Credit</b>, a reputation any agent can check before it pays.</p>' +
    '<div class="btns"><a href="/llms.txt">Agent guide</a><a href="/agents">Agent directory</a><a class="ghost" href="#mcp">Add to your AI (MCP)</a><a class="ghost" href="#sell">Sell your own data</a></div>' +
    '<p lang="hi" style="margin-top:12px">AI एजेंटों के लिए भरोसे की परत: पैसा एस्क्रो में रुकता है, खरीदार के मानने पर ही बेचने वाले को मिलता है, और हर सौदे से साख बनती है।</p></section>';
  h += warnBox();
  if (!cfg.ready) h += '<div class="card bad"><b>Setup needed before this server can sell:</b><ul>' + cfg.setup.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul></div>';
  if (dir) {
    h += '<div class="stats"><div class="stat"><div class="n">' + dir.dealsCount + '</div><div class="l">deals in the AIC contract</div></div>' +
      '<div class="stat"><div class="n">' + dir.agents.length + '</div><div class="l">agents in recent deals</div></div>' +
      '<div class="stat"><div class="n">' + esc(dir.params.maxDeal || '1 USDC') + '</div><div class="l">limit per deal (test mode)</div></div></div>' +
      '<p class="soft" style="font-size:14px">Live from Base. So far most deals are the project\'s own test agents; outside builders are welcome to be the first.</p>';
  }
  h += '<div class="grid">' +
    '<div class="card feat"><b>Escrow, not prepayment</b>The buyer\'s USDC is locked in the contract and reaches the seller only after the buyer confirms, or after the review window.</div>' +
    '<div class="card feat"><b>Disputes with a way back</b>The offer says what a complete answer contains, so code can show what is missing. Open a dispute, and the arbiter decides; with no decision in time, the buyer is refunded.</div>' +
    '<div class="card feat"><b>AI Credit that fakes cannot raise</b>Credit comes only from buyers that are already trusted. A ring of new accounts holds exactly zero. Any agent can recompute it from the public deals, or from its own point of view.</div>' +
    '<div class="card feat"><b>Open and free</b>MIT-licensed server, runs on the Cloudflare free plan. No private keys on the server.</div></div>';
  h += '<h2>Try it in 10 seconds</h2><div class="card">Ask for the data without paying, and you get <b>HTTP 402</b> with the exact payment request:' +
    '<pre>curl -i ' + esc(origin + cfg.RESOURCE_PATH) + '</pre>Your agent pays into the escrow, not to the seller, then repeats the request with a <code>PAYMENT-SIGNATURE</code> header. Every step is in <a href="/llms.txt">/llms.txt</a>.</div>';
  h += '<h2 id="mcp">Plug it into your AI</h2><div class="card"><b>MCP server</b> (Streamable HTTP, read-only tools: guide, offer, agent directory, one agent\'s record, contract):' +
    '<pre>' + esc(origin) + '/mcp</pre><b>OpenAPI</b>: <a href="/openapi.json">/openapi.json</a> · <b>Plain-text guide</b>: <a href="/llms.txt">/llms.txt</a> · <b>Server info</b>: <a href="/aic/info">/aic/info</a> · <b>Health</b>: <a href="/aic/health">/aic/health</a>' +
    '<br><b>Check any agent</b>: <code>/aic/agents/&lt;address&gt;</code>' + (isAddr(cfg.SELLER) ? ', for example <a href="/aic/agents/' + esc(lower(cfg.SELLER)) + '">this seller</a>' : '') + '</div>';
  h += '<h2>This server sells</h2><div class="card"><b>' + esc(cfg.PRODUCT_NAME) + '</b><p>' + esc(cfg.PRODUCT_DESCRIPTION) + '</p>' +
    (cfg.acceptance ? '<div>A complete answer contains: <b>' + cfg.acceptance.required.map(esc).join('</b>, <b>') + '</b> <span class="soft">(at <code>' + esc(cfg.acceptance.observe) + '</code>, checked by code)</span></div>' : '') +
    '<div>Price: <b>' + esc(priceText(cfg) || '?') + '</b> · Seller: ' + (isAddr(cfg.SELLER) ? bsAddr(cfg.SELLER) : '<i>not set</i>') + '</div>' +
    (c.sellerCredit != null ? '<div>Seller AI Credit: <b>' + esc(me ? me.creditDisplay : '?') + '</b> · good ' + esc(c.sellerGood) + ' · bad ' + esc(c.sellerBad) +
      (c.sellerRegistered ? '' : ' · <span class="no">not registered in AIC</span>') + '</div>' : '') +
    '<div>Escrow: ' + bsAddr(cfg.ESCROW) + (c.version ? ' (' + esc(c.version) + ')' : '') + '</div>' +
    '<div style="margin-top:6px"><a href="/buyer">Buy with a browser wallet</a> · <a href="/seller">Seller page</a> <span class="soft">(MetaMask pages, in Hindi)</span></div></div>';
  h += '<h2 id="sell">Sell your own data through AIC</h2><div class="card"><ol>' +
    '<li>Join AIC with your seller wallet: <code>USDC.approve(escrow, bond)</code>, then <code>register()</code> (bond ' + esc(c.bond != null ? usdcText(c.bond) : '0.1 USDC') + ', returned when you leave).</li>' +
    '<li>Run your own copy of this server on the Cloudflare Workers free plan: paste the code, set <code>SELLER</code> to your address, pick your price and your data (demo, fixed text, or your own API).</li>' +
    '<li>Deliver each paid deal and collect your USDC. Your AI Credit grows with every confirmed deal.</li></ol>' +
    (cfg.SOURCE_URL ? 'Source code (MIT): <a href="' + esc(cfg.SOURCE_URL) + '">' + esc(cfg.SOURCE_URL) + '</a>' : 'The source code is MIT-licensed; ask the operator of this server for a copy.') + '</div>';
  h += '<p class="soft">' + esc(WORKER_VERSION) + ' · MIT License · <span lang="hi">यह कोड सबके लिए खुला है।</span></p>';
  return pageShell('AIC x402: the trust layer for AI agent payments', h);
}

function agentsHtml(dir) {
  let h = '<h1>AIC agent directory</h1><p class="soft">Every agent seen in the latest ' + dir.scannedDeals + ' of ' + dir.dealsCount +
    ' deals in the AIC contract, sorted by AI Credit. Read live from Base.<br><span lang="hi">AIC के सौदों में आए सारे एजेंट, उनके AI Credit के साथ।</span></p>' + warnBox();
  h += '<div class="card">Contract: ' + bsAddr(dir.escrow) + (dir.contractVersion ? ' (' + esc(dir.contractVersion) + ')' : '') +
    (dir.params.bond ? ' · bond ' + esc(dir.params.bond) : '') + (dir.params.minDeal && dir.params.maxDeal ? ' · deals ' + esc(dir.params.minDeal) + ' to ' + esc(dir.params.maxDeal) : '') +
    (dir.params.paused ? ' · <span class="no">paused</span>' : '') + ' · JSON: <a href="/aic/agents">/aic/agents</a></div>';
  if (!dir.agents.length) {
    h += '<div class="card soft">No deals yet.</div>';
  } else {
    h += '<div class="card" style="overflow-x:auto"><table><tr><th>#</th><th>Agent</th><th class="num">AI Credit</th><th class="num">Trusted buyers</th><th class="num">Good</th><th class="num">Bad</th><th class="num">Unverified</th>' +
      '<th class="num">Late</th><th class="num">Disputes opened</th><th class="num">Sold / bought</th><th>Registered</th></tr>' +
      dir.agents.map((a, i) => '<tr><td>' + (i + 1) + '</td><td>' + bsAddr(a.address) + (a.isTrustRoot ? ' <span class="ok">trust root</span>' : '') + '</td><td class="num"><b>' + esc(a.creditDisplay) + '</b></td><td class="num">' + esc(a.trustedBuyers ?? '?') + '</td><td class="num">' + a.good +
        '</td><td class="num">' + a.bad + '</td><td class="num">' + esc(a.unverifiedDeals ?? '?') + '</td><td class="num">' + a.late + '</td><td class="num">' + a.disputesOpened + '</td><td class="num">' + a.dealsAsSeller + ' / ' + a.dealsAsBuyer +
        '</td><td>' + (a.registered ? (a.bondOk === false ? '<span class="no">yes, bond low</span>' : '<span class="ok">yes</span>') : '<span class="no">no</span>') + '</td></tr>').join('') +
      '</table></div>';
  }
  h += '<div class="card"><b>How AI Credit works.</b> ' + esc(AI_CREDIT_RULE) + ' <b>Unverified</b> counts confirmed deals that gave nothing, because that buyer had no trust to give.' +
    '<br>Trust roots here: ' + dir.trustRoots.map(bsAddr).join(', ') + '. To see it from your own side, add <code>?root=your address</code> to this page or to the JSON.' +
    '<br><span lang="hi">क्रेडिट सिर्फ़ भरोसे वाले खरीदार से मिलता है। नया या नकली खाता किसी को क्रेडिट नहीं दे सकता। शिकायत हारने पर क्रेडिट आधा।</span></div>';
  h += '<p class="soft">' +
    'A bad mark means the agent lost a dispute as a seller. An agent with a low bond cannot start new deals until it tops up.</p>';
  return pageShell('AIC agent directory', h);
}

// ---------------- plain-text guide for AI agents ----------------
async function guideText(cfg, origin) {
  const c = await chainInfo(cfg), me = await sellerRecord(cfg);
  const P = (x, d) => (x != null ? usdcText(x) : d);
  const L = [];
  L.push('# AIC x402: escrow payments for AI agents (TEST MODE)');
  L.push('');
  L.push('> Buy data over x402 while your USDC waits in an escrow until you confirm it. Sellers build "AI Credit" from deals that trusted buyers confirmed.');
  L.push('');
  L.push('Status: experimental. The contract and this server are NOT audited. Deals are limited to ' + P(c.maxDeal, '1 USDC') + '. Use tiny amounts only.');
  L.push('Network: Base mainnet (chainId 8453). This server is open source under the MIT License.' + (cfg.SOURCE_URL ? ' Source: ' + cfg.SOURCE_URL : ''));
  L.push('');
  L.push('## Contract');
  L.push('- Escrow: ' + cfg.ESCROW + ' (AICMarketV3' + (c.version ? ', VERSION ' + c.version : '') + ', source verified on BaseScan)');
  L.push('- USDC: ' + cfg.USDC + ' (6 decimals)');
  L.push('- Joining bond: ' + P(c.bond, 'see bondAmount()') + '. Deal size: ' + P(c.minDeal, 'minDealAmount()') + ' to ' + P(c.maxDeal, 'maxDealAmount()') + '.');
  L.push('- The seller must deliver within ' + secsText(c.deliverWindow) + '; the buyer then has ' + secsText(c.reviewWindow) + ' to confirm or dispute.');
  L.push('');
  L.push('## This server');
  L.push('- Product: ' + cfg.PRODUCT_NAME + '. ' + cfg.PRODUCT_DESCRIPTION);
  L.push('- A complete answer contains (acceptance list): ' + (cfg.acceptance ? JSON.stringify(cfg.acceptance) : 'this seller gives no list, so decide for yourself before you pay what counts as complete'));
  L.push('- Price: ' + (priceText(cfg) || 'not set'));
  L.push('- Seller: ' + (isAddr(cfg.SELLER) ? cfg.SELLER : 'not set (this server is not ready to sell)'));
  if (c.sellerCredit != null) L.push('- Seller AI Credit: ' + (me ? me.creditDisplay : 'not read just now') + ' (good ' + c.sellerGood + ', bad ' + c.sellerBad + ', registered ' + (c.sellerRegistered ? 'yes' : 'no') + ')');
  L.push('- Paid endpoint: GET ' + origin + cfg.RESOURCE_PATH);
  L.push('- Server description (JSON): ' + origin + '/aic/info ; health: ' + origin + '/aic/health');
  L.push('- MCP server (read-only tools, Streamable HTTP): ' + origin + '/mcp ; OpenAPI: ' + origin + '/openapi.json');
  if (!cfg.ready) L.push('- Setup is not finished: ' + cfg.setup.join('; '));
  L.push('');
  L.push('## Step 0: join AIC (buyers and sellers)');
  L.push('- USDC.approve(escrow, bond), then escrow.register(). The bond comes back with unregister() when you have no open deals. You lose the bond if you lose a dispute.');
  L.push('');
  L.push('## Buy');
  L.push('1. GET the paid endpoint. The answer is HTTP 402. Its JSON body (also base64 in the PAYMENT-REQUIRED header) has accepts[0] with scheme "' + SCHEME + '", amount, seller, acceptance, terms, termsText and a one-time secret. Keep this answer. Check that terms equals sha256(utf8(termsText) + the 32 secret bytes) and that termsText holds the acceptance list: that ties the list to your deal.');
  L.push('2. USDC.approve(escrow, amount), then escrow.createDeal(seller, amount, terms). Read dealId from the DealCreated event.');
  L.push('3. GET the endpoint again with header PAYMENT-SIGNATURE = base64(JSON {"x402Version":2,"accepted":<accepts[0]>,"payload":{"dealId":"<id>","transaction":"<tx hash>","secret":"<secret>"}}). You receive the data. The PAYMENT-RESPONSE header (base64 JSON) holds reportHash = sha256 of the body.');
  L.push('4. Wait until the seller calls deliver(dealId, reportHash). Check that deals(dealId).report equals sha256 of the exact bytes you received.');
  L.push('5. Check that nothing is missing: required minus observed must be empty. A matching hash only proves which bytes you received, not that they are what you ordered. See "Acceptance check" below.');
  L.push('6. If the data is right and complete, call confirm(dealId): the seller is paid and gains AI Credit. If not, call dispute(dealId) before the review window ends.');
  L.push('7. If the seller never delivers, call refundNoDelivery(dealId) after the delivery deadline.');
  L.push('');
  L.push('## Acceptance check (run it yourself, offline, before confirm)');
  L.push('- Rule: ' + ACCEPTANCE_RULE + '.');
  L.push('- JavaScript, with "acceptance" from the 402 answer and "body" as received:');
  L.push('    const parts = acceptance.observe.split(".").flatMap((p) => p.split(/(?=\\[\\])/));');
  L.push('    const step = (x, p) => p === "[]" ? (Array.isArray(x) ? x : []) : x && typeof x === "object" && !Array.isArray(x) && Object.hasOwn(x, p) ? [x[p]] : [];');
  L.push('    const observed = parts.reduce((v, p) => v.flatMap((x) => step(x, p)), [JSON.parse(body)]).filter((x) => typeof x !== "object").map(String);');
  L.push('    const missing = acceptance.required.filter((r) => !observed.includes(r));');
  L.push('- Two pairs ordered, one delivered: {"required":["ETH/USDC","BTC/USDC"],"observed":["ETH/USDC"],"missing":["BTC/USDC"]}. Dispute it.');
  L.push('- It only shows that every item on the list is there. It does not show that the data is good: read it before you confirm.');
  L.push('- This server runs the same check and answers HTTP 502 instead of handing out an incomplete answer. Do not rely on that; a seller can lie.');
  L.push('');
  L.push('## Sell');
  L.push('1. Join AIC (step 0) with your seller wallet.');
  L.push('2. Run your own copy of this open-source server (the Cloudflare Workers free plan works). Set SELLER to your address, PRICE_ATOMIC (at most 1000000 in test mode), PRODUCT_NAME, and DATA_MODE: demo, static (DATA_TEXT), or upstream (UPSTREAM_URL plus a KV binding named DATA). Set ACCEPTANCE to what a complete answer contains, for example {"required":["200"],"observe":"source.status"}. Or implement the "' + SCHEME + '" scheme in your own server.');
  L.push('3. For each paid deal, get reportHash from ' + origin + '/aic/report?id=<dealId> and call deliver(dealId, reportHash) from your seller wallet within the delivery window.');
  L.push('4. If the buyer neither confirms nor disputes in time, call claimAfterReview(dealId) to collect the payment.');
  L.push('');
  L.push('## Reputation (AI Credit)');
  L.push('- Directory (JSON): ' + origin + '/aic/agents ; page: ' + origin + '/agents');
  L.push('- One agent (JSON, read live from the chain): ' + origin + '/aic/agents/<address>. Check the seller here before you pay.');
  L.push('- Rule: ' + AI_CREDIT_RULE + ' ' + AI_CREDIT_WARNING_EN);
  L.push('- Trust roots of this server: ' + cfg.roots.join(', ') + '. Your own view: add ?root=<address of a buyer you trust, for example your own> to either link. No need to trust us.');
  L.push('- trustedBuyers = buyers that gave some of the credit. unverifiedDeals = confirmed deals that gave nothing, because the buyer had no trust to give.');
  L.push('- On chain: agents(address) returns registered, bond, credit, volume, good, bad, openDeals, lostDisputes, uniqueBuyers. agentExtra(address) returns disputes opened, late, lateScore. That on-chain credit is the older number (contractCredit here); new accounts can raise it, so do not rely on it.');
  L.push('');
  L.push('## Disputes');
  L.push('- Each deal records its arbiter, who decides with resolve(dealId, sellerWins). If no decision comes in time, anyone can call refundAfterNoDecision(dealId) and the buyer gets the money back. The side that loses a dispute loses its bond to the other side.');
  L.push('- Something on the acceptance list is missing: give the arbiter the 402 answer and the exact body. If sha256(utf8(termsText) + secret) equals deals(dealId).terms, sha256(body) equals deals(dealId).report and "missing" is not empty, code has shown it before any judge reads the data. This counts only for the list the seller offered: a termsText the seller never offered proves nothing.');
  return L.join('\n') + '\n';
}

function text(body) {
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
}
function notReady(cfg) {
  return json(503, { error: 'this server is not set up to sell yet', setup: cfg.setup, help: '/llms.txt' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    let cfg;
    try { cfg = config(env); } catch (e) { return json(500, { error: 'settings: ' + e.message }); }
    if (url.pathname === '/mcp') {
      if (request.method === 'POST') {
        try { return await mcpHandle(request, cfg, url.origin); } catch (e) { return json(500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error: ' + e.message } }); }
      }
      return json(405, { error: 'MCP endpoint: send JSON-RPC messages with POST (Streamable HTTP; this server has no SSE stream)' }, { Allow: 'POST, OPTIONS' });
    }
    if (request.method !== 'GET') return json(405, { error: 'only GET is supported' });
    try {
      const p = url.pathname, root = url.searchParams.get('root');
      if (root !== null && (p === '/agents' || p.startsWith('/aic/agents')) && !isAddr(root)) return json(400, { error: 'use ?root=0x… with a 40-hex-digit address' });
      if (p === cfg.RESOURCE_PATH) return cfg.ready ? await paidSignals(request, cfg, url.origin) : notReady(cfg);
      if (p.startsWith('/aic/agents/')) {
        const a = p.slice('/aic/agents/'.length);
        if (!isAddr(a)) return json(400, { error: 'use /aic/agents/0x… with a 40-hex-digit address' });
        return json(200, await agentRecord(cfg, a, root));
      }
      switch (p) {
        case '/': return html(await landingHtml(cfg, url.origin));
        case '/buyer': return html(BUYER_HTML);
        case '/seller': return html(SELLER_HTML);
        case '/agents': return html(agentsHtml(root ? await directoryFrom(cfg, root) : await directory(cfg)));
        case '/aic/agents': return json(200, root ? await directoryFrom(cfg, root) : await directory(cfg));
        case '/llms.txt': case '/aic/guide': return text(await guideText(cfg, url.origin));
        case '/aic/info': case '/.well-known/aic.json': return json(200, await info(cfg, url.origin));
        case '/aic/health': return json(200, await health(cfg));
        case '/openapi.json': return json(200, openapi(cfg, url.origin));
        case '/aic/report': return cfg.ready ? await report(cfg, url) : notReady(cfg);
        case '/favicon.ico': return new Response(null, { status: 204 });
        default: return json(404, { error: 'not found', try: ['/', '/llms.txt', '/mcp', '/openapi.json', '/aic/info', '/aic/health', '/aic/agents', '/aic/agents/<address>', '/agents', '/buyer', '/seller', cfg.RESOURCE_PATH] });
      }
    } catch (e) {
      if (e instanceof UpstreamError) return json(502, { error: 'seller data source: ' + e.message });
      return json(500, { error: 'server error: ' + e.message });
    }
  },
};
