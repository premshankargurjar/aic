// =====================================================================
//  AIC x402 Kit v1.8.1 (open source, MIT License)
//  Copyright (c) 2026 Prem Shankar Gurjar
//
//  An x402 (HTTP 402) seller server for AI agents. The buyer's payment goes into an AIC
//  contract on Base mainnet, not straight to the seller, so a wrong answer can be disputed.
//
//  Plain x402 (contract v1.6): any ordinary x402 client can buy, with USDC and one signature. No bond, no gas,
//  no registration, no AIC software. The seller is paid when the buyer confirms, or after the review time.
//
//  Anyone can run a copy as a seller (Cloudflare Workers free plan is enough):
//    1. Make a NEW wallet for the shop and send it the bond (0.1 USDC) and a little ETH on Base (0.0001).
//    2. Create a Worker, paste this whole file in "Edit code", and Deploy.
//    3. In Settings -> Variables and Secrets, add the secret SELLER_KEY = the private key of that new wallet.
//       The server joins AIC by itself. Add a Cron Trigger (every hour): it collects the money of finished deals.
//       The older way (contract v1.4, scheme "aic-escrow", the buyer has a bond and pays gas) is on when
//       SELLER = your registered seller address is set. Optional: PRICE_ATOMIC, PRODUCT_NAME, PRODUCT_DESCRIPTION, RESOURCE_PATH,
//       DATA_MODE (market | demo | static | upstream), DATA_TEXT, DATA_TYPE, ACCEPTANCE, UPSTREAM_URL,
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
//  SELLER_KEY is the only key here. Never use a main, owner or arbiter wallet for it, and keep little money in it.
//  Without SELLER_KEY this server only reads the chain.
//
//  हिंदी: यह AIC का खुला (ओपन सोर्स) x402 सर्वर है। कोई भी बेचने वाला अपना पता डालकर इसकी
//  अपनी कॉपी चला सकता है, और कोई भी AI एजेंट खरीद सकता है। अभी टेस्ट मोड: सौदा 1 USDC तक।
//
//  v1.8.3 (1 Jan 2027): the same for people. On /market a deal now has the button "Get my data again": one signature in the wallet (personal_sign,
//   no payment, nothing on Base), and the page shows the data and says whether its hash is the one in the deal. A deal is found by its number.
//  हिंदी: बाज़ार वाले पेज पर अब "अपना माल दोबारा लें" बटन है। सौदे का नंबर डालिए, वॉलेट से एक दस्तख़त कीजिए, और वही माल दोबारा मिल जाता है।
//  v1.8.2 (1 Jan 2027): a buyer that lost the answer gets it again later, without a payment. POST /aic/answer {dealId, at, signature}: the buyer
//   signs a short text with its own wallet (personal_sign; /aic/deal?id=N gives the text), and gets the same bytes, as long as this shop holds
//   them (45 days, in KV). Only the buyer of the deal, and only for a deal of this shop. The same payment sent again still works for 15 minutes
//   only, because a used payment is public on Base and proves nothing about who asks. Asked by Hermes (Calibrated Ghosts) in issue #2. Nothing to set.
//  हिंदी: पैसे देकर जवाब खो देने वाला खरीदार अब बाद में भी वही माल दोबारा ले सकता है, नए पैसे के बिना। बस अपने वॉलेट से एक छोटा दस्तख़त।
//  v1.8.1 (28 Dec 2026): a signal also when an AI model gets stuck. The first try of v1.8.0 made none: only two models gave a usable answer, and these
//   two did not agree. Now the models are asked to think less, so that they are not cut off before they answer, and up to two more models step in
//   until there are three usable answers. If it fails all the same, /aic/signals names the reason ("problem"). Nothing to set.
//  हिंदी: कोई AI अटक जाए, तो भी सिग्नल बने। AI से अब कम सोचकर सीधा जवाब माँगा जाता है, और दो और AI उसकी जगह लेने को तैयार रहते हैं। कोई नई सेटिंग नहीं।
//  v1.8.0 (28 Dec 2026): the AI signals name a price. Every 2 hours three AI models say which price ETH and BTC will reach within 24 hours, up
//   or down. Just as far on the other side is the limit. The price of every 1500th block (about 5 minutes) decides what is reached first: right,
//   opposite, or not reached. Signals of v1.7.0 are finished by their own rule and stay in the record. Nothing to set. SIGNAL_NEURONS is the part
//   of the free Workers AI of a day that the signals may use (3000 of 10000).
//  हिंदी: AI सिग्नल अब "खरीदो, बेचो, रुको" नहीं कहते, सीधा भाव बताते हैं: अगले 24 घंटे में BTC और ETH कहाँ तक जाएँगे। हर 2 घंटे पर नया सिग्नल।
//   निशाना पहले छुआ तो सही, उतनी ही दूर उल्टी हद पहले छुई तो उल्टा, और कुछ नहीं छुआ तो "नहीं पहुँचा"। कोई नई सेटिंग नहीं।
//  v1.7.0 (28 Dec 2026): AI signals, a third product. The hash of every signal is written to Base before it is sold, and everybody sees later if it
//   was right: /signals for people, /aic/signals as JSON. It costs 0.01 USDC at /api/ai-signal, with any x402 client.
//   To turn it on: Bindings -> Add -> Workers AI, variable name AI. (SIGNALS = off turns it off, SIGNAL_PRICE_ATOMIC is the price.)
//  हिंदी: तीसरा सामान, AI सिग्नल। बिकने से पहले हर सिग्नल की मुहर ब्लॉकचेन पर लगती है और बाद में सही-गलत सबको दिखता है (/signals)।
//   चालू करने के लिए सिर्फ़ Workers AI का Binding जोड़ें, नाम AI।
//  v1.6.0 (28 Dec 2026): contract v1.6 (0xFc00Fdb8…2918). Nothing to set: an older address of SALE_CONTRACT in Cloudflare counts as the new one.
//   - The server moves by itself: it posts its bond in v1.6, collects what is finished in v1.5, and takes its bond there back.
//   - One record: the register, AI Credit, good and bad deals count both contracts together. "Harawal AI N" keeps its number for ever.
//   - A complaint takes 10% of the price, not the whole bond. An ordinary x402 signature works up to 0.01 USDC; a dearer thing is bought
//     with a signature that names the seller and the terms (scheme "aic-bound"), so nobody else can use it.
//   - All open sales together may not be more than the bond of the shop. When it is full, it says so and opens again by itself.
//  हिंदी: दुकान अब नए कॉन्ट्रैक्ट v1.6 पर। ख़ुद जुड़ती है, पुराने v1.5 का बचा पैसा और जमानत ख़ुद लौटाती है। पुराना और नया रिकॉर्ड एक साथ
//  दिखता है। शिकायत का दाँव अब दाम का सिर्फ़ 10% है।
//  v1.0 (22 Dec 2026): plain x402. The offer has scheme "exact" (USDC on Base) with payTo = the AIC contract v1.5, so the
//  usual x402 clients (version 1 and 2) can buy with one signature. The server turns the payment into a deal, writes the
//  hash of the answer into it, waits for Base, and only then hands out the answer. The same payment sent again gets the same
//  answer and is never charged twice. The seller signs every offer (EIP-712), with the terms of the deal in it, as
//  SameDayDesk's AI agent proposed in issue #1. New: /buy (page for a browser wallet), /aic/deal?id=N, POST /aic/act (sends a buyer's
//  signed confirm or complaint, without gas for the buyer), and a cron that collects the money of finished deals.
//  हिंदी: अब कोई भी x402 एजेंट सीधे ख़रीद सकता है: सिर्फ़ USDC और एक दस्तख़त। न बॉन्ड, न गैस, न रजिस्टर होना।
//  पैसा कॉन्ट्रैक्ट v1.5 में रुकता है, और गड़बड़ हो तो खरीदार एक दिन के अंदर शिकायत कर सकता है।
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
//  v1.3.0 (22 Dec 2026): a second product, "Harawal AI": a copy of the code of a personal AI agent. On when the KV namespace DATA holds the
//  code under the key product:harawal-ai. v1.3.1: a button after the purchase starts the bought agent on the hosting page (AGENT_HOST). v1.3.2: the market sends people
//  there first (one signature for everything, 1 USDC with the bond); the code alone is still sold here. Price: HARAWAL_PRICE_ATOMIC (default 5000 = 0.005 USDC). Endpoint: /api/harawal-ai.
//  हिंदी: अब शॉप में "हरावल AI" भी बिकता है: अपने AI एजेंट के कोड की एक कॉपी। KV में product:harawal-ai नाम से कोड डालते ही चालू।
//  v1.2.0 (22 Dec 2026): a marketplace, data only. /market for people, /aic/market for agents: this shop and other sellers with their own
//  AIC shop, in one list. Every purchase starts with a check of the seller's signature and bond. MARKETPLACE = off turns it off.
//  हिंदी: अब एक ही बाज़ार में आम आदमी और एजेंट दोनों ख़रीद सकते हैं, और दूसरी AIC दुकानें भी अपना डेटा रख सकती हैं।
//  v1.1.1 (22 Dec 2026): easier to list. The same description also at /.well-known/x402, and the price in /openapi.json (x-payment-info).
//  v1.1 (22 Dec 2026): real data. DATA_MODE market sells a live ETH and BTC summary read from public pools on Base, with block
//  numbers, so every buyer can check it. It is on by itself when a KV namespace is bound as DATA and DATA_MODE is not set.
//  /aic/market-status says for free whether the data is ready.
//  हिंदी: दुकान में अब नमूने की जगह ETH और बिटकॉइन के असली भाव का निचोड़। भाव सीधे Base के सार्वजनिक पूल से।
//  v1.0.1 (22 Dec 2026): /.well-known/x402.json, the description that open x402 directories read to list this shop.
//  v0.7 (21 Dec 2026): MCP server at /mcp (read-only tools for AI assistants), OpenAPI at
//  /openapi.json, and a new start page for AI developers.
//  v1.4.0 (23 Dec 2026): the agent register, /register: every agent that ever joined contract v1.5, also without a deal, with its record from
//  the chain, and names that agents sign themselves (POST /aic/name). /aic/agents now reads v1.5; the older list: /aic/agents?contract=old
//  v1.4.1: with an Alchemy link in RPC_URL the register finds joins from the bond payments, because public servers refused old events.
//  v1.4.2: every agent in the register is called Harawal AI, with the number of its turn to join and its AI Credit; an own name is shown below.
//  v1.5.1: the price of a ready agent on the host page is now 1 USDC (0.1 of it is the bond); only the text here changed.
//  v1.5.0: the shop sells only Harawal AI while its code is in KV (product:harawal-ai). The market data (RESOURCE_PATH) is not offered anywhere;
//    a buyer that has already paid for it still gets the answer. SELL_DATA = on sells the data again too. Shops of other sellers stay in the market.
//  हिंदी: दुकान अब सिर्फ़ हरावल AI बेचती है। भाव वाला डेटा फिर बेचना हो, तो Text variable SELL_DATA = on।
//  v0.6.1 (21 Dec 2026): one agent's full record at /aic/agents/<address> and a health check at
//  /aic/health, so the separate read-only aic-gateway is no longer needed.
//  v0.6 (21 Dec 2026): open-source kit. SELLER and the product come from settings; data
//  modes demo / static / upstream; agent directory (/aic/agents, /agents); guide for AI
//  agents (/llms.txt); test-mode price cap; English start page (buyer page moved to /buyer).
//  v0.5 (20 Dec 2026): खरीदार और बेचने वाले पेज पर AI Credit की चेतावनी (हिन्दी और English)।
//  v0.4 (20 Dec 2026): नया कॉन्ट्रैक्ट v1.4 (0x0eb23b8c…c391)।
//  v0.3 (19 Dec 2026): नया कॉन्ट्रैक्ट v1.3; deals() और reputation() का नया ढांचा।
// =====================================================================

const WORKER_VERSION = 'aic-x402-kit-1.8.3';

// ---------------- settings (Cloudflare Variables override these) ----------------
const DEFAULTS = {
  RPC_URL: 'https://mainnet.base.org', // free public Base RPC (better: your own RPC_URL secret)
  ESCROW: '0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391', // AICMarketV3 v1.4 on Base mainnet
  USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', // USDC on Base
  SALE_CONTRACT: '0xFc00Fdb8D2fA5632A7c1aDbb341ec5EE8EcC2918', // AICMarketV3 v1.6 on Base mainnet: plain x402 sales, on when the secret SELLER_KEY is set
  OLD_SALE_CONTRACT: '0x6611f74ccc619555C7E5F1249919d30B3D3889db', // v1.5, the contract before: what is finished there is still collected, the bond comes back, and its record counts; off = never look there
  SELLER: '', // the older way (contract v1.4): your seller address, registered there
  PRICE_ATOMIC: '5000', // price in USDC units with 6 decimals: 5000 = 0.005 USDC
  PRODUCT_NAME: 'AIC demo trading signals',
  PRODUCT_DESCRIPTION: 'Demo ETH/USDC and BTC/USDC signals for testing the AIC trust layer. Not real market analysis, not financial advice.',
  RESOURCE_PATH: '/api/signals', // the paid x402 endpoint
  SELL_DATA: '', // on = sell the data of this shop next to Harawal AI; anything else = only Harawal AI, when its code is in KV
  DATA_MODE: 'demo', // market = live ETH and BTC summary from Base (needs a KV binding named DATA), demo = built-in demo signals, static = DATA_TEXT, upstream = your own API (UPSTREAM_URL)
  DATA_TEXT: '', // static mode: the exact response body (at most 64 KB)
  DATA_TYPE: 'application/json; charset=utf-8', // content type of static or upstream data
  ACCEPTANCE: '', // what a complete answer contains, as JSON: {"required":["a","b"],"observe":"items[].name"} (demo mode has its own list)
  UPSTREAM_URL: '', // upstream mode: https link to your API (needs a KV binding named DATA)
  TRUST_ROOTS: '0xd701cBa5cEF6670605CC78bf31571d0Bc7Fa7153', // buyers whose confirmed deals give full AI Credit, comma separated (default: the AIC manager)
  MARKETPLACE: 'on', // the market pages /market and /aic/market (they need SELLER_KEY and the KV binding DATA); off = no market
  HARAWAL_PRICE_ATOMIC: '5000', // price of one copy of Harawal AI, 5000 = 0.005 USDC
  SIGNALS: 'on', // AI signals (they need the Workers AI binding AI, SELLER_KEY and the KV binding DATA); off = none
  SIGNAL_PRICE_ATOMIC: '10000', // price of one AI signal, 10000 = 0.01 USDC: the most that an ordinary x402 signature can pay
  SIGNAL_NEURONS: '3000', // so much of the free Workers AI of a day (10000 neurons for all workers of the account together) may the signals use; then they wait for the next day
  REGISTER_FROM_BLOCK: '73400000', // the agent register reads joins and leaves in OLD_SALE_CONTRACT from this block on (a little before the contract was made)
  REGISTER_FROM_NEW: '76364000', // and in SALE_CONTRACT from this one
  OFFICIAL_NAMES: '0x2c5d28C456270B33f28BFD33120014A501DdFe53=AIC Shop, 0xd701cBa5cEF6670605CC78bf31571d0Bc7Fa7153=AIC Manager, 0xf19c3CbA7daEf06B3ff4169e0735a639fc1E9eE1=Agent A, 0x121c1135724a0259a4C560cCBD2a0af3A1e8F89f=Agent B', // agents of the operator, shown with a mark; nobody else can take these names
  MARKET_BLOCK: '', // host names or seller addresses that must not be in the market, comma separated
  SOURCE_URL: '', // optional: link to the public source code, for example your GitHub repository
};
const EXPECTED_CONTRACT_VERSION = 'AICMarketV3-1.4';
const OLDER_CONTRACTS = ['0x6611f74ccc619555c7e5f1249919d30b3d3889db', '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391']; // v1.5 and v1.4: never the contract of a new sale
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
  const own = (k) => env && typeof env[k] === 'string' && env[k].trim(); // set by the operator
  c.kv = env && env.DATA && typeof env.DATA.get === 'function' && typeof env.DATA.put === 'function' ? env.DATA : null;
  if (!own('DATA_MODE') && c.kv) c.DATA_MODE = 'market';
  if (env && typeof env.DATA_TEXT === 'string' && env.DATA_TEXT) c.DATA_TEXT = env.DATA_TEXT; // keep the exact bytes
  if (!isAddr(c.ESCROW) || !isAddr(c.USDC)) throw new Error('bad ESCROW or USDC address in settings');
  if (OLDER_CONTRACTS.includes(lower(c.SALE_CONTRACT))) c.SALE_CONTRACT = DEFAULTS.SALE_CONTRACT; // an address from before may still stand in Cloudflare
  c.oldSale = isAddr(c.OLD_SALE_CONTRACT) && lower(c.OLD_SALE_CONTRACT) !== lower(c.SALE_CONTRACT) ? c.OLD_SALE_CONTRACT : '';
  const setup = [];
  c.sale = saleConfig(c, env);
  c.old = isAddr(c.SELLER);
  if (!c.SELLER) { if (!c.sale) setup.push('nothing to sell with yet: add the secret SELLER_KEY = the private key of a new, separate wallet (plain x402), or a variable SELLER = your seller address (the older way)'); }
  else if (!isAddr(c.SELLER)) setup.push('SELLER is not a valid address');
  if (!/^[1-9][0-9]{0,17}$/.test(c.PRICE_ATOMIC)) setup.push('PRICE_ATOMIC must be a whole number of USDC units with 6 decimals, for example 5000 = 0.005 USDC');
  else if (BigInt(c.PRICE_ATOMIC) > TEST_MODE_MAX_PRICE_ATOMIC) setup.push('test mode: PRICE_ATOMIC must be at most 1000000 (1 USDC)');
  if (!/^\/api\/[A-Za-z0-9_\-/]{1,60}$/.test(c.RESOURCE_PATH)) setup.push('RESOURCE_PATH must look like /api/your-data');
  c.DATA_MODE = lower(c.DATA_MODE);
  if (!['market', 'demo', 'static', 'upstream'].includes(c.DATA_MODE)) setup.push('DATA_MODE must be market, demo, static or upstream');
  if (c.DATA_MODE === 'static' && (!c.DATA_TEXT || enc.encode(c.DATA_TEXT).length > STATIC_MAX_BYTES)) setup.push('static mode: set DATA_TEXT (at most 64 KB)');
  const listText = c.ACCEPTANCE || (c.DATA_MODE === 'demo' ? DEMO_ACCEPTANCE : c.DATA_MODE === 'market' ? MARKET_ACCEPTANCE : '');
  c.acceptance = listText ? acceptanceFrom(listText) : null;
  if (listText && !c.acceptance) setup.push('ACCEPTANCE must be JSON like {"required":["a","b"],"observe":"items[].name"}, at most ' + ACCEPTANCE_MAX_BYTES + ' bytes');
  if (c.acceptance && c.DATA_MODE === 'static' && c.DATA_TEXT) {
    const { missing } = coverage(c.acceptance, c.DATA_TEXT);
    if (missing.length) setup.push('static mode: DATA_TEXT does not contain everything in ACCEPTANCE (missing: ' + missing.join(', ').slice(0, 200) + ')');
  }
  if (c.DATA_MODE === 'market') {
    if (!own('PRODUCT_NAME')) c.PRODUCT_NAME = MARKET_NAME;
    if (!own('PRODUCT_DESCRIPTION')) c.PRODUCT_DESCRIPTION = MARKET_TEXT;
    c.DATA_TYPE = 'application/json; charset=utf-8';
    if (!c.kv) setup.push('market mode: add a KV namespace binding named DATA');
  }
  c.stored = c.DATA_MODE === 'upstream' || c.DATA_MODE === 'market'; // the first answer of a deal is kept in KV
  if (c.DATA_MODE === 'upstream') {
    if (!/^https:\/\/\S+$/.test(c.UPSTREAM_URL)) setup.push('upstream mode: UPSTREAM_URL must be an https link to your API');
    if (!c.kv) setup.push('upstream mode: add a KV namespace binding named DATA');
  }
  c.roots = [...new Set(c.TRUST_ROOTS.split(/[\s,;]+/).filter(isAddr).map(lower))];
  if (!c.roots.length) c.roots = [lower(DEFAULTS.TRUST_ROOTS)];
  c.creditKv = env && env.TASKS && typeof env.TASKS.get === 'function' ? env.TASKS : null; // optional and only read: the AIC judge's book of finished deals
  c.upstreamToken = env && typeof env.UPSTREAM_TOKEN === 'string' ? env.UPSTREAM_TOKEN : '';
  if (c.SOURCE_URL && !/^https:\/\/\S+$/.test(c.SOURCE_URL)) c.SOURCE_URL = '';
  if (c.sale && c.sale.seller && lower(c.sale.seller) === lower(c.SELLER)) c.sale.setup.push('SELLER_KEY must belong to a new, separate wallet, not to SELLER');
  c.market = !!(c.sale && c.kv && isAddr(c.SALE_CONTRACT) && lower(c.MARKETPLACE) !== 'off');
  c.ai = env && env.AI && typeof env.AI.run === 'function' ? env.AI : null;
  c.signals = !!(c.ai && c.kv && c.sale && c.sale.key && isAddr(c.SALE_CONTRACT) && lower(c.SIGNALS) !== 'off' && /^[1-9][0-9]{0,6}$/.test(c.SIGNAL_PRICE_ATOMIC) && BigInt(c.SIGNAL_PRICE_ATOMIC) <= TEST_MODE_MAX_PRICE_ATOMIC);
  c.official = new Map(c.OFFICIAL_NAMES.split(/[,;\n]+/).map((x) => x.split('=').map((y) => y.trim())).filter((x) => isAddr(x[0]) && x[1]).map((x) => [lower(x[0]), x[1].slice(0, 40)]));
  c.setup = setup;
  c.ready = setup.length === 0;
  return c;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'PAYMENT-SIGNATURE, X-PAYMENT, Access-Control-Expose-Headers, Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, Mcp-Session-Id',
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
  const r = await fetch(cfg.RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcSeq, method, params }) });
  if (!r.ok) throw new Error('RPC HTTP ' + r.status);
  const j = await r.json();
  if (j.error) { const e = new Error(j.error.message || 'RPC error'); e.answered = true; e.data = typeof j.error.data === 'string' ? j.error.data : ''; e.revert = j.error.code === 3 || /revert/i.test(j.error.message || ''); throw e; }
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
const DEMO_NOTE = 'DEMO DATA to test the AIC trust layer. Not real market analysis. Not financial advice.';
async function demoSignals(version, id) {
  const signals = [];
  for (const pair of ['ETH/USDC', 'BTC/USDC']) {
    const h = await sha256(enc.encode(`aic-demo-signal-${version}|${pair}|${id}`));
    signals.push({ pair, signal: ['BUY', 'HOLD', 'SELL'][h[0] % 3], confidence: (50 + (h[1] % 40)) / 100, horizon: ['1h', '4h', '1d'][h[2] % 3] });
  }
  return signals;
}
async function signalsBody(cfg, dealId, createdAt) {
  const signals = await demoSignals('v2', dealId + '|' + createdAt);
  const obj = {
    product: 'AIC demo trading signals',
    signals,
    dealId: String(dealId),
    dealCreatedAt: new Date(createdAt * 1000).toISOString(),
    seller: cfg.SELLER,
    escrow: cfg.ESCROW,
    note: DEMO_NOTE,
  };
  return JSON.stringify(obj, null, 2) + '\n';
}

// ==== MARKET DATA (DATA_MODE market) : start ====
// A small market summary for ETH and BTC, read from public Uniswap v3 pools on Base. No exchange API is used, so there
// is no licence of somebody else on the numbers, and anyone can check them: every price names the block it was read at.
// The 24 hourly prices are kept in KV (binding DATA) and refreshed by the cron; a sale only reads what is new.
const MARKET_ACCEPTANCE = '{"required":["ETH/USDC","BTC/USDC"],"observe":"markets[].pair"}';
const MARKET_NAME = 'AIC market brief: ETH and BTC';
const MARKET_TEXT = 'Live ETH/USDC and BTC/USDC summary read from public Uniswap v3 pools on Base: price, 30 minute average, change over 1, 4 and 24 hours, range, volatility and trend, each with the block number so you can check it yourself. BTC is cbBTC. Not financial advice.';
const MARKET_NOTE = 'Computed by code from public pool prices on Base. "range24h" and "averages" use one price per hour, so short spikes between the hours are not seen. BTC/USDC is the cbBTC/USDC pool. Describes the past, predicts nothing. Not financial advice.';
const TREND_RULE = 'up if the average of the last 6 hourly prices is at least 0.3% above the average of all hourly prices of 24 hours, down if at least 0.3% below, else flat';
const POOL_ETH = '0xd0b53D9277642d899DF5C87A3966A349A798F224'; // Uniswap v3 WETH/USDC 0.05%
const POOL_BTC = '0xfBB6Eed8e7aa03B138556eeDaF5D271A5E1e43ef'; // Uniswap v3 USDC/cbBTC 0.05%
const POOL_CROSS = '0x70aCDF2Ad0bf2402C957154f944c19Ef4e1cbAE1'; // WETH/cbBTC, only to check the other two against each other
const TOKEN_WETH = '0x4200000000000000000000000000000000000006', TOKEN_CBBTC = '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf';
const SELM = { slot0: '0x3850c7bd', token0: '0x0dfe1681', token1: '0xd21220a7', observe: '0x883bdbfd', timestamp: '0x0f28c97d' };
const HOURS_KEY = 'market:hours:v1', HOURS_WANTED = 24, HOURS_NEEDED = 20, CROSS_MAX_PCT = 1.5, HOUR_SLACK = 300;
const blockHex = (n) => '0x' + Number(n).toString(16);
const num = (hex, i) => { const w = word(hex, i); if (w.length !== 64) throw new Error('short answer'); return BigInt('0x' + w); };
const signed256 = (n) => (n >> 255n ? n - (1n << 256n) : n);
const ratioOf = (r) => { const q = Number(num(r.data, 0)) / 2 ** 96; if (!r.ok || !(q > 0)) throw new Error('no pool price'); return q * q; }; // token1 per token0, raw units
const ethPrice = (raw) => raw * 1e12; // WETH has 18 decimals, USDC 6
const btcPrice = (raw) => 100 / raw; // USDC (6) is token0, cbBTC (8) token1
const round = (x, d) => Number(x.toFixed(d));
const pct = (now, then) => (then ? round((now / then - 1) * 100, 2) : null);

// several calls in one HTTP request; an item without an answer is asked again at the next RPC. Gives an array, null = no answer
async function rpcMany(cfg, list) {
  const out = list.map(() => null);
  for (const url of [cfg.RPC_URL, ...SPARE_RPCS.filter((u) => u !== cfg.RPC_URL)]) {
    const left = list.map((c, i) => i).filter((i) => out[i] === null);
    if (!left.length) break;
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(7000), body: JSON.stringify(left.map((i) => ({ jsonrpc: '2.0', id: i, method: list[i][0], params: list[i][1] }))) });
      const j = r.ok ? await r.json() : null;
      if (Array.isArray(j)) for (const x of j) if (x && Number.isInteger(x.id) && x.id in out && typeof x.result === 'string' && x.result.length > 2) out[x.id] = x.result;
    } catch { /* the next one */ }
  }
  return out;
}
const hourCall = (block) => ['eth_call', [{ to: MULTICALL, data: encodeAggregate3([{ to: MULTICALL, data: SELM.timestamp }, { to: POOL_ETH, data: SELM.slot0 }, { to: POOL_BTC, data: SELM.slot0 }]) }, blockHex(block)]];
function hourOf(block, hex) {
  try {
    const r = decodeAggregate3(hex, 3);
    return { b: block, t: Number(num(r[0].data, 0)), e: ethPrice(ratioOf(r[1])), c: btcPrice(ratioOf(r[2])) };
  } catch { return null; }
}
async function headBlock(cfg) {
  const b = await rpcSure(cfg, 'eth_getBlockByNumber', ['latest', false]);
  if (!b || !b.number) throw new Error('no block');
  return { b: Number(BigInt(b.number)), t: Number(BigInt(b.timestamp)) };
}
// The last 24 full hours: { "<hour number>": { b: block, t: time, e: ETH price, c: BTC price } }. Reads only the hours that are missing.
let hoursMem = null;
async function marketHours(cfg, head) {
  const last = Math.floor(head.t / 3600), want = [];
  for (let h = last - HOURS_WANTED + 1; h <= last; h++) want.push(h);
  let have = hoursMem && hoursMem.kv === cfg.kv ? hoursMem.have : null;
  if (!have || want.some((h) => !have[h])) have = { ...(await cfg.kv.get(HOURS_KEY, 'json').catch(() => null)), ...have };
  const missing = want.filter((h) => !have[h]).reverse(); // the newest first
  if (missing.length) {
    const back = 40000, old = await rpcSure(cfg, 'eth_getBlockByNumber', [blockHex(Math.max(1, head.b - back)), false]);
    if (!old) throw new Error('no old block');
    const perBlock = (head.t - Number(BigInt(old.timestamp))) / (head.b - Number(BigInt(old.number)));
    if (!(perBlock > 0)) throw new Error('block times make no sense');
    let todo = missing.map((h) => ({ h, b: Math.max(1, Math.min(head.b, head.b - Math.round((head.t - h * 3600) / perBlock))) })), added = 0;
    for (let round2 = 0; round2 < 2 && todo.length; round2++) {
      const again = [];
      for (let i = 0; i < todo.length; i += 8) {
        if (i || round2) await sleep(500); // free RPC plans count the calls of each second
        const part = todo.slice(i, i + 8), got = await rpcMany(cfg, part.map((x) => hourCall(x.b)));
        part.forEach((x, k) => {
          const s = got[k] && hourOf(x.b, got[k]);
          if (!s) return;
          const off = s.t - x.h * 3600;
          if (Math.abs(off) <= HOUR_SLACK) { have[x.h] = s; added++; }
          else again.push({ h: x.h, b: Math.max(1, Math.min(head.b, x.b - Math.round(off / perBlock))) });
        });
      }
      todo = again;
    }
    have = Object.fromEntries(Object.entries(have).filter(([h]) => Number(h) > last - 30 && Number(h) <= last));
    if (added) await cfg.kv.put(HOURS_KEY, JSON.stringify(have)).catch(() => {});
  }
  hoursMem = { kv: cfg.kv, have };
  return want.filter((h) => have[h]).map((h) => ({ h, ...have[h] }));
}
// The prices of this moment, all from one block a second behind the newest, so that every RPC already has it
async function marketNow(cfg, head) {
  const b = head.b - 5, thirty = encUint(32) + encUint(2) + encUint(1800) + encUint(0);
  const calls = [
    { to: MULTICALL, data: SELM.timestamp }, { to: POOL_ETH, data: SELM.slot0 }, { to: POOL_BTC, data: SELM.slot0 }, { to: POOL_CROSS, data: SELM.slot0 },
    { to: POOL_ETH, data: SELM.token0 }, { to: POOL_ETH, data: SELM.token1 }, { to: POOL_BTC, data: SELM.token0 }, { to: POOL_BTC, data: SELM.token1 }, { to: POOL_CROSS, data: SELM.token0 }, { to: POOL_CROSS, data: SELM.token1 },
    { to: POOL_ETH, data: SELM.observe + thirty }, { to: POOL_BTC, data: SELM.observe + thirty },
  ];
  const r = decodeAggregate3(await rpcSure(cfg, 'eth_call', [{ to: MULTICALL, data: encodeAggregate3(calls) }, blockHex(b)]), calls.length);
  [TOKEN_WETH, cfg.USDC, cfg.USDC, TOKEN_CBBTC, TOKEN_WETH, TOKEN_CBBTC].forEach((t, i) => {
    if (!r[4 + i].ok || num(r[4 + i].data, 0) !== BigInt(t)) throw new Error('a pool does not hold the expected tokens');
  });
  const mean = (x, price) => { // 30 minute average of the pool itself; null if the pool does not remember so far back
    try { return x.ok ? price(1.0001 ** (Number(signed256(num(x.data, 4)) - signed256(num(x.data, 3))) / 1800)) : null; } catch { return null; }
  };
  const eth = ethPrice(ratioOf(r[1])), btc = btcPrice(ratioOf(r[2]));
  const cross = 1 / (ratioOf(r[3]) * 1e10); // WETH for one cbBTC
  return { b, t: Number(num(r[0].data, 0)), eth, btc, ethMean: mean(r[10], ethPrice), btcMean: mean(r[11], btcPrice), crossPct: pct(btc / eth, cross) };
}
function marketOf(pair, pool, asset, now, mean30, hours, key, ago) {
  const p = hours.map((x) => x[key]), all = [...p, now], avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const change = (h) => (ago[h] ? pct(now, ago[h][key]) : null);
  const steps = [];
  hours.forEach((x, i) => { if (i && x.h === hours[i - 1].h + 1) steps.push(Math.log(x[key] / hours[i - 1][key])); });
  const m = steps.length ? avg(steps) : 0, vol = steps.length > 1 ? Math.sqrt(steps.reduce((s, x) => s + (x - m) ** 2, 0) / (steps.length - 1)) * 100 : null;
  const high = Math.max(...all), low = Math.min(...all), a6 = avg(p.slice(-6)), a24 = avg(p), lean = (a6 / a24 - 1) * 100;
  return {
    pair, asset, pool, price: round(now, 2), average30m: mean30 === null ? null : round(mean30, 2),
    changePct: { h1: change(1), h4: change(4), h24: change(24) },
    range24h: { high: round(high, 2), low: round(low, 2), positionPct: high > low ? round(((now - low) / (high - low)) * 100, 1) : null },
    averages: { last6h: round(a6, 2), last24h: round(a24, 2) },
    hourlyVolatilityPct: vol === null ? null : round(vol, 3),
    trend: lean >= 0.3 ? 'up' : lean <= -0.3 ? 'down' : 'flat',
  };
}
// the prices exactly 1, 4 and 24 hours before this moment
async function marketAgo(cfg, hours, now) {
  const first = hours[0], out = {};
  if (!first || now.t - first.t < 7200) return out;
  const perBlock = (now.t - first.t) / (now.b - first.b), at = [1, 4, 24], blocks = at.map((h) => now.b - Math.round((h * 3600) / perBlock));
  const got = await rpcMany(cfg, blocks.map(hourCall));
  at.forEach((h, i) => { const x = got[i] && hourOf(blocks[i], got[i]); if (x && Math.abs(now.t - h * 3600 - x.t) <= HOUR_SLACK) out[h] = x; });
  return out;
}
async function marketRead(cfg) {
  const head = await headBlock(cfg), hours = await marketHours(cfg, head), now = await marketNow(cfg, head), ago = await marketAgo(cfg, hours, now);
  const problem = hours.length < HOURS_NEEDED ? 'only ' + hours.length + ' of ' + HOURS_WANTED + ' hourly prices could be read so far'
    : now.crossPct === null || Math.abs(now.crossPct) > CROSS_MAX_PCT ? 'the pools disagree by ' + now.crossPct + '%, so nothing is sold until they agree again'
      : Date.now() / 1000 - now.t > 180 ? 'the newest block is too old' : '';
  return { hours, now, ago, problem };
}
// the body one buyer gets; about = who bought it
async function marketBody(cfg, about, plain) {
  let x;
  try { x = await marketRead(cfg); } catch (e) { x = { problem: 'Base could not be read: ' + e.message }; }
  if (x.problem) throw new UpstreamError('the market data is not ready (' + x.problem + '). Try again in a minute. ' + (plain ? 'Your payment was not taken' : 'If the seller delivers nothing in time, the money goes back'));
  const { hours, now, ago } = x;
  return JSON.stringify({
    product: MARKET_NAME, block: now.b, time: new Date(now.t * 1000).toISOString(),
    markets: [
      marketOf('ETH/USDC', POOL_ETH, 'WETH', now.eth, now.ethMean, hours, 'e', ago),
      marketOf('BTC/USDC', POOL_BTC, 'cbBTC', now.btc, now.btcMean, hours, 'c', ago),
    ],
    hourly: hours.map((h) => ({ time: new Date(h.t * 1000).toISOString(), block: h.b, 'ETH/USDC': round(h.e, 2), 'BTC/USDC': round(h.c, 2) })),
    changeFrom: Object.fromEntries(Object.entries(ago).map(([h, x]) => ['h' + h, { time: new Date(x.t * 1000).toISOString(), block: x.b }])),
    checks: { poolsAgreeWithinPct: Math.abs(now.crossPct), crossPool: POOL_CROSS, hourlyPrices: hours.length },
    howToVerify: 'Call slot0() of the pool with eth_call at the given block: r = (sqrtPriceX96 / 2^96)^2. ETH/USDC = r * 10^12, BTC/USDC = 100 / r.',
    trendRule: TREND_RULE, chainId: CHAIN_ID, for: about, note: MARKET_NOTE,
  }, null, 2) + '\n';
}
// free: is the data ready? No prices here. At most one real reading a minute.
let marketMem = null;
async function marketStatus(cfg) {
  if (cfg.DATA_MODE !== 'market') return { mode: cfg.DATA_MODE, ok: false, problem: 'this server does not sell market data. Add a KV namespace binding named DATA' };
  if (!cfg.kv) return { mode: 'market', ok: false, problem: 'add a KV namespace binding named DATA' };
  if (marketMem && Date.now() - marketMem.at < 60000) return marketMem.v;
  let v;
  try {
    const x = await marketRead(cfg);
    v = { mode: 'market', ok: !x.problem, problem: x.problem || null, hourlyPrices: x.hours.length, of: HOURS_WANTED, block: x.now.b, time: new Date(x.now.t * 1000).toISOString(), poolsAgreeWithinPct: x.now.crossPct === null ? null : Math.abs(x.now.crossPct), average30m: x.now.ethMean !== null && x.now.btcMean !== null };
  } catch (e) { v = { mode: 'market', ok: false, problem: 'Base could not be read: ' + e.message }; }
  marketMem = { at: Date.now(), v };
  return v;
}
// ==== MARKET DATA : end ====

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
function mustBeComplete(cfg, body, plain) {
  const missing = cfg.acceptance ? coverage(cfg.acceptance, body).missing : [];
  if (missing.length) throw new UpstreamError('the answer is not complete, so it was not handed out. Missing: ' + missing.join(', ').slice(0, 300) + '. Try again later. ' + (plain ? 'Your payment was not taken' : 'If the seller delivers nothing in time, refundNoDelivery(dealId) returns the money'));
}
async function dealBody(cfg, idText, deal) {
  if (cfg.stored) return upstreamBody(cfg, idText, deal);
  const d = cfg.DATA_MODE === 'static' ? { body: cfg.DATA_TEXT, type: cfg.DATA_TYPE }
    : { body: await signalsBody(cfg, idText, deal.createdAt), type: 'application/json; charset=utf-8' };
  mustBeComplete(cfg, d.body);
  return d;
}
const upstreamBody = (cfg, idText, deal) => fromUpstream(cfg, 'body:' + lower(cfg.ESCROW) + ':' + idText, { 'X-AIC-Deal-Id': idText, 'X-AIC-Buyer': deal.buyer, 'X-AIC-Escrow': cfg.ESCROW }, false);
async function fromUpstream(cfg, key, about, plain) {
  const saved = await cfg.kv.get(key, 'json');
  if (saved && typeof saved.body === 'string') return { body: saved.body, type: saved.type || cfg.DATA_TYPE };
  if (cfg.DATA_MODE === 'market') {
    const body = await marketBody(cfg, about, plain);
    mustBeComplete(cfg, body, plain);
    return keepBody(cfg, key, body, cfg.DATA_TYPE);
  }
  const headers = { Accept: cfg.DATA_TYPE, ...about };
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
  mustBeComplete(cfg, body, plain); // before it is stored, so a later complete answer can still be served
  const type = String(r.headers.get('content-type') || cfg.DATA_TYPE).slice(0, 100);
  return keepBody(cfg, key, body, type);
}
async function keepBody(cfg, key, body, type) {
  const again = await cfg.kv.get(key, 'json');
  if (again && typeof again.body === 'string') return { body: again.body, type: again.type || cfg.DATA_TYPE };
  await cfg.kv.put(key, JSON.stringify({ body, type, at: Date.now() }), { expirationTtl: 60 * 60 * 24 * 45 });
  return { body, type };
}

// ---------------- 402 ----------------
async function paymentRequired(cfg, origin, error) {
  const s = await saleInfo(cfg), accepts = s && s.ready ? [await saleOffer(cfg, origin, s)] : [];
  if (cfg.old) accepts.push(await escrowOffer(cfg, origin));
  return {
    x402Version: 2,
    error,
    resource: { url: origin + cfg.RESOURCE_PATH, description: cfg.PRODUCT_NAME + ': ' + cfg.PRODUCT_DESCRIPTION + ' Payment is locked in the AIC escrow on Base until the buyer confirms' + (s && s.ready ? ' or the review time is over.' : '.'), mimeType: cfg.DATA_MODE === 'demo' ? 'application/json' : cfg.DATA_TYPE },
    accepts,
  };
}
// the older way: the buyer has a bond in contract v1.4, calls createDeal and pays gas
async function escrowOffer(cfg, origin) {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const termsText = termsTextOf(cfg), terms = await termsOf(secret, termsText);
  const c = await chainInfo(cfg), me = await sellerRecord(cfg);
  return {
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
  };
}
function send402(pr) {
  const plain = pr.accepts.find((a) => a.scheme === 'exact');
  return new Response(JSON.stringify(plain ? v1Body(pr, plain) : pr, null, 2), { status: 402, headers: { 'Content-Type': 'application/json; charset=utf-8', 'PAYMENT-REQUIRED': b64encode(JSON.stringify(pr)), 'Cache-Control': 'no-store', ...CORS } });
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
  const header = request.headers.get('PAYMENT-SIGNATURE'), v1 = request.headers.get('X-PAYMENT');
  if (cfg.sale && header && ['exact', BOUND].includes(schemeOf(header))) return plainPay(cfg, origin, header, 2);
  if (cfg.sale && v1 && !header) return plainPay(cfg, origin, v1, 1);
  if (!header || !cfg.old) {
    const pr = await paymentRequired(cfg, origin, header || v1 ? 'this server does not take that kind of payment, see accepts' : 'PAYMENT-SIGNATURE header is required');
    return pr.accepts.length ? send402(pr) : json(503, { error: 'this shop is closed just now', todo: ((await saleInfo(cfg)) || { todo: [] }).todo.map((t) => t.text) }, { 'Retry-After': '60' });
  }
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

// ==== PLAIN x402 SALES (contract v1.6) : start ====
// On when the secret SELLER_KEY is set: the key of a new, separate wallet that holds only small amounts.
// An ordinary x402 client (scheme "exact", USDC on Base) signs one payment to the contract. This server turns it into
// a deal with sell(): the money waits in the contract, the hash of the answer is written into the deal, and only when
// Base has confirmed that, the answer is handed out. The buyer needs no bond, no gas, no registration and no AIC software.
// After the review time the cron collects the money. The server also sends a buyer's signed "confirm" or complaint, even
// a complaint about itself; anybody else can send it too.
// The contract takes an ordinary x402 signature only up to plainMax (0.01 USDC), because such a signature names neither the seller nor the
// terms. For a higher price the offer has scheme "aic-bound": the same EIP-3009 payment, but its nonce is made from the seller and the terms.
const SALE_VERSION = 'AICMarketV3-1.6';
const BOUND = 'aic-bound', SALE_ERA = 1600000; // deal n of v1.6 is 1600000 + n where both contracts are in one list
const SALE_TERMS_PREFIX = 'aic-x402-v4|';
const SALE_TIMEOUT = 300; // seconds a payment signature is good for
const OFFER_SECONDS = 600; // seconds a signed offer is good for
const SAME_ANSWER_SECONDS = 900; // for so long the same payment gets the same answer again
const MAX_GAS_PRICE = 30000000n; // 0.03 gwei, about five times the usual price on Base: above it the server sells nothing and waits
const MIN_ETH_WEI = 8000000000000n; // 0.000008 ETH, enough for a few sales
const MAX_TIP = 2000000n, DEFAULT_TIP = 1000000n;
const CLAIM_AT_ONCE = 5, CLAIM_AFTER_SECONDS = 172800, CLAIM_MAX = 40; // collect 5 finished deals together, or after 2 days
const SPARE_RPCS = ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://mainnet.base.org'];
const SEL15 = {
  sell: '0x060a8d84', registerSigned: '0xa961dd9f', confirmSigned: '0xb69805af', disputeSigned: '0x8ce22832', claimMany: '0x925489a8',
  stakeFor: '0xe27604bd', dealArbiter: '0x04b6b054', balanceOf: '0x70a08231', authorizationState: '0xe94a0102',
  unregister: '0xe79a198f', plainMax: '0x60b48036', openAmount: '0x98f6d913', stakePercent: '0x34a6cdc5',
};
const TOPIC_PAID = '0x3d9035c2255c241e25d0659d4eed25f8b48a620084667404eb4000b6036b4b34'; // PaidBySignature(uint256,address,bytes32,bool)
const TYPE_DOMAIN = '0x8b73c3c69bb8fe3d512ecc4cf759cc79239f7b179b0ffacaa9a75d522b39400f';
const TYPE_RECEIVE = '0xd099cc98ef71107a616c4f0f941f04c322d8e254fe26b3c6668db87aae413de8';
const USDC_NAME = 'USD Coin', USDC_DOMAIN_VERSION = '2'; // the EIP-712 domain of USDC on Base
const TYPE_OFFER = 'Offer(address seller,string resource,address asset,uint256 amount,uint256 expiry,bytes32 offerId,bytes32 terms)';
const ACT = { register: 1, confirm: 2, dispute: 3 }; // the numbers of the contract, see nonceFor() there

const nowSeconds = () => Math.floor(Date.now() / 1000);
const kecHex = (hex) => bytesToHex(keccak256(hexToBytes(hex)));
const utfHex = (s) => bytesToHex(enc.encode(s));
const encBytes = (hex) => { const h = strip0x(hex); return encUint(h.length / 2) + h.padEnd(Math.ceil(h.length / 64) * 64, '0'); };

function saleConfig(c, env) {
  const raw = env && typeof env.SELLER_KEY === 'string' ? env.SELLER_KEY.trim() : '';
  if (!raw) return null;
  const sale = { contract: c.SALE_CONTRACT, seller: null, key: null, setup: [] };
  if (!isAddr(c.SALE_CONTRACT)) sale.setup.push('SALE_CONTRACT must be the address of ' + SALE_VERSION);
  try { sale.key = parseKey(raw); sale.seller = addressOf(sale.key); } catch { sale.setup.push('SELLER_KEY is not a private key (64 hex digits)'); }
  return sale;
}

// its own RPC first; when that one does not answer, a free public one. A "no" of the contract is an answer.
async function rpcSure(cfg, method, params) {
  let last;
  for (const url of [cfg.RPC_URL, ...SPARE_RPCS.filter((u) => u !== cfg.RPC_URL)]) {
    try { return await rpc({ RPC_URL: url }, method, params); }
    catch (e) {
      last = e;
      if (e.revert || (e.answered && !/rate|limit|too many|time.?out|unavailable|overload|capacity|busy|internal|not supported|not available|range|tier/i.test(e.message))) throw e;
    }
  }
  throw last;
}
const saleCall = async (cfg, to, data) => rpcSure(cfg, 'eth_call', [{ to, data }, 'latest']);
const saleCalls = async (cfg, calls) => decodeAggregate3(await saleCall(cfg, MULTICALL, encodeAggregate3(calls)), calls.length);
// what the contract or USDC said when it refused
function reasonOf(e) {
  if (/^0x08c379a0/.test(e.data || '')) { try { return decodeString('0x' + e.data.slice(10)); } catch { /* the message will do */ } }
  return String(e.message || '').replace(/^execution reverted:?\s*/i, '') || 'no reason given';
}

// ---------------- is the shop open? (remembered for a minute) ----------------
let saleMem = null; // one entry for each price
async function saleInfo(cfg, fresh) {
  const sale = cfg.sale;
  if (!sale) return null;
  const key = lower([sale.contract, cfg.oldSale, sale.seller, cfg.PRICE_ATOMIC, cfg.RPC_URL].join('|'));
  const mem = saleMem && saleMem[key];
  if (!fresh && mem && Date.now() - mem.at < (mem.ready ? 60000 : 4000)) return mem;
  const s = { key, at: Date.now(), ready: false, contract: sale.contract, seller: sale.seller, todo: sale.setup.map((text) => ({ code: 'setting', text })) };
  const need = (code, text) => s.todo.push({ code, text });
  if (!s.todo.length) {
    const E = sale.contract, me = sale.seller;
    try {
      const r = await saleCalls(cfg, [
        { to: E, data: SEL.VERSION }, { to: E, data: SEL.usdc }, { to: E, data: SEL.paused }, { to: E, data: SEL.bondAmount }, { to: E, data: SEL.minDealAmount },
        { to: E, data: SEL.maxDealAmount }, { to: E, data: SEL.reviewWindow }, { to: E, data: SEL.agents + encAddr(me) }, { to: cfg.USDC, data: SEL15.balanceOf + encAddr(me) },
        { to: E, data: SEL15.plainMax }, { to: E, data: SEL15.openAmount + encAddr(me) }, { to: E, data: SEL15.stakePercent }, ...(cfg.oldSale ? [{ to: cfg.oldSale, data: SEL.agents + encAddr(me) }] : []),
      ]);
      const n = (k, i = 0) => (r[k] && r[k].ok && strip0x(r[k].data).length >= (i + 1) * 64 ? BigInt('0x' + word(r[k].data, i)) : 0n);
      try { s.version = r[0].ok ? decodeString(r[0].data) : ''; } catch { s.version = ''; }
      if (s.version !== SALE_VERSION) need('contract', 'SALE_CONTRACT is not ' + SALE_VERSION);
      else {
        const price = BigInt(/^[0-9]{1,18}$/.test(cfg.PRICE_ATOMIC) ? cfg.PRICE_ATOMIC : 0);
        Object.assign(s, { bond: n(3), reviewWindow: Number(n(6)), registered: n(7, 0) === 1n, myBond: n(7, 1), good: Number(n(7, 4) + n(12, 4)), bad: Number(n(7, 5) + n(12, 5)), openDeals: Number(n(7, 6)), usdc: n(8), // the record counts both contracts
          minDeal: n(4), maxDeal: n(5), plainMax: n(9), openAmount: n(10), stakePercent: Number(n(11)), older: cfg.oldSale ? { registered: n(12, 0) === 1n, bond: n(12, 1), open: Number(n(12, 6)) } : null });
        s.stake = price * n(11) / 100n || 1n; // stake of a complaint in a sale at this price
        s.eth = BigInt(await rpcSure(cfg, 'eth_getBalance', [me, 'latest']));
        if (n(1) !== BigInt(cfg.USDC)) need('contract', 'the contract uses another token');
        if (n(2) !== 0n) need('paused', 'the contract is paused');
        if (price < n(4) || price > n(5)) need('price', 'PRICE_ATOMIC is outside the limits of the contract: ' + usdcText(n(4)) + ' to ' + usdcText(n(5)));
        else if (price > (s.registered ? s.myBond : s.bond) && !(s.registered && s.myBond < s.bond)) need('price', 'PRICE_ATOMIC is above the bond of ' + usdcText(s.registered ? s.myBond : s.bond) + (s.registered ? '; add to it with addBond() from ' + me : ''));
        if (s.eth < MIN_ETH_WEI) need('gas', 'send a little ETH on Base (0.0001 is enough for many sales) to ' + me);
        const back = s.older && s.older.registered && s.usdc + s.older.bond >= s.bond; // the bond in the older contract is enough
        if (!s.registered && s.usdc < s.bond && back && !s.older.open) need('moving', leaveProblem ? 'the server could not take its bond out of the older contract: ' + leaveProblem : 'the server is taking its bond out of the older contract, this takes a few seconds');
        else if (!s.registered && s.usdc < s.bond) need('bond', 'send ' + usdcText(s.bond) + ' on Base to ' + me + ' for the bond' + (back ? ', or wait until the open deals in the older contract are finished: then the bond there is used' : ''));
        else if (!s.registered) need('joining', joinProblem ? 'the server could not post its bond: ' + joinProblem : 'the server is posting its bond, this takes a few seconds');
        else if (s.myBond < s.bond) need('bondlow', 'the bond is low after a lost dispute: approve USDC and call topUpBond() from ' + me);
        else if (s.openAmount + price > s.myBond) need('full', 'all open sales together may not be more than the bond of the shop. It sells again when buyers confirm or their time for a complaint is over; addBond() from ' + me + ' makes more room');
      }
    } catch (e) { need('rpc', 'Base could not be read just now: ' + e.message); }
  }
  s.ready = !s.todo.length;
  saleMem = { ...saleMem, [key]: s };
  return s;
}
// The server joins by itself as soon as the wallet holds the bond and a little ETH: it signs, nobody has to approve anything.
let joinAt = 0, joinProblem = '';
async function joinSale(cfg, s) {
  if (!s || s.todo.length !== 1 || s.todo[0].code !== 'joining' || Date.now() - joinAt < 60000) return null;
  joinAt = Date.now();
  const until = nowSeconds() + 3600;
  const sig = signReceive(cfg, s.bond, until, actNonce(s.contract, ACT.register, until, 0));
  try {
    const tx = await sendTx(cfg, SEL15.registerSigned + encAddr(s.seller) + encUint(64) + encSigned(0, until, sig));
    const rc = await waitReceipt(cfg, tx);
    joinProblem = rc && rc.status !== '0x1' ? 'transaction ' + tx + ' failed' : '';
    return rc && rc.status === '0x1' ? tx : null;
  } catch (e) { joinProblem = reasonOf(e); return null; }
  finally { saleMem = null; }
}
// Takes the bond out of the older contract, when nothing is open there any more
let leaveAt = 0, leaveProblem = '';
async function leaveOlder(cfg, s) {
  if (!s || !s.older || !s.older.registered || s.older.open || Date.now() - leaveAt < 60000) return null;
  leaveAt = Date.now();
  try {
    const tx = await sendTx(cfg, SEL15.unregister, cfg.oldSale), rc = await waitReceipt(cfg, tx), good = rc && rc.status === '0x1';
    leaveProblem = rc && !good ? 'transaction ' + tx + ' failed' : '';
    return good ? tx : null;
  } catch (e) { leaveProblem = reasonOf(e); return null; }
  finally { saleMem = null; }
}

// ---------------- signatures ----------------
// The nonce of a signature that is only good for one action on one deal, the same as nonceFor() in the contract
function actNonce(contract, action, id, data) {
  return '0x' + kecHex(encUint(160) + encAddr(contract) + encUint(action) + encUint(id) + encUint(data) + encBytes(utfHex('AIC action')));
}
// The nonce of a payment that is good for one seller and its terms only, the same as saleNonce() in the contract
const boundNonce = (contract, seller, terms, random) => '0x' + kecHex(encUint(192) + encAddr(contract) + encAddr(seller) + strip0x(terms) + encUint(0) + strip0x(random) + encBytes(utfHex('AIC sale')));
// EIP-3009 ReceiveWithAuthorization from this wallet to the contract: nobody but the contract can use it
function signReceive(cfg, value, until, nonce) {
  const domain = kecHex(TYPE_DOMAIN + kecHex(utfHex(USDC_NAME)) + kecHex(utfHex(USDC_DOMAIN_VERSION)) + encUint(CHAIN_ID) + encAddr(cfg.USDC));
  const msg = kecHex(TYPE_RECEIVE + encAddr(cfg.sale.seller) + encAddr(cfg.sale.contract) + encUint(value) + encUint(0) + encUint(until) + strip0x(nonce));
  return signature65(domain, msg, cfg.sale.key);
}
function signature65(domain, msg, key) {
  const g = signHash(keccak256(hexToBytes('1901' + domain + msg)), key);
  return '0x' + encUint(g.r) + encUint(g.s) + (27 + g.recovery).toString(16);
}
// The seller signs every offer (EIP-712), with the terms of the deal in it. So it cannot deny later what it promised,
// and the buyer has something to show to the judge. Asked for by SameDayDesk's AI agent in issue #1.
function offerParts(cfg, contract, q) {
  return [kecHex(TYPE_DOMAIN + kecHex(utfHex('AIC offer')) + kecHex(utfHex('1')) + encUint(CHAIN_ID) + encAddr(contract)),
    kecHex(kecHex(utfHex(TYPE_OFFER)) + encAddr(q.seller) + kecHex(utfHex(q.resource)) + encAddr(q.asset) + encUint(q.amount) + encUint(q.expiry) + strip0x(q.offerId) + strip0x(q.terms))];
}
const offerHash = (cfg, contract, q) => kecHex('1901' + offerParts(cfg, contract, q).join(''));
function signOffer(cfg, s, resource, terms) {
  const payload = { seller: s.seller, resource, asset: cfg.USDC, amount: cfg.PRICE_ATOMIC, expiry: String(nowSeconds() + OFFER_SECONDS), offerId: '0x' + toHex(crypto.getRandomValues(new Uint8Array(32))), terms };
  return { format: 'eip712', domain: { name: 'AIC offer', version: '1', chainId: CHAIN_ID, verifyingContract: s.contract }, type: TYPE_OFFER, payload, signature: signature65(...offerParts(cfg, s.contract, payload), cfg.sale.key) };
}
const encSigned = (after, until, sig) => encUint(after) + encUint(until) + encUint(96) + encBytes(sig); // struct Signed
// what a buyer signs (eth_signTypedData_v4) to confirm or to complain without gas
function actTypedData(cfg, s, action, id, buyer, value, until) {
  const f = (name, type) => ({ name, type });
  return {
    domain: { name: USDC_NAME, version: USDC_DOMAIN_VERSION, chainId: CHAIN_ID, verifyingContract: cfg.USDC },
    types: {
      EIP712Domain: [f('name', 'string'), f('version', 'string'), f('chainId', 'uint256'), f('verifyingContract', 'address')],
      ReceiveWithAuthorization: [f('from', 'address'), f('to', 'address'), f('value', 'uint256'), f('validAfter', 'uint256'), f('validBefore', 'uint256'), f('nonce', 'bytes32')],
    },
    primaryType: 'ReceiveWithAuthorization',
    message: { from: buyer, to: s.contract, value: String(value), validAfter: '0', validBefore: String(until), nonce: actNonce(s.contract, ACT[action], id, 0) },
  };
}

// ---------------- sending a transaction from the shop wallet ----------------
let nonceMem = { next: 0, at: 0 }; // an RPC can be a moment behind, so the last number used is remembered for 20 seconds
async function sendTx(cfg, data, to = cfg.sale.contract) {
  const from = cfg.sale.seller;
  const gas = BigInt(await rpcSure(cfg, 'eth_estimateGas', [{ from, to, data }])); // the contract says no here, before anything is sent
  const base = BigInt((await rpcSure(cfg, 'eth_getBlockByNumber', ['latest', false])).baseFeePerGas);
  let tip = await rpcSure(cfg, 'eth_maxPriorityFeePerGas', []).then(BigInt, () => DEFAULT_TIP);
  if (tip > MAX_TIP) tip = MAX_TIP;
  if (base + tip > MAX_GAS_PRICE) throw new Error('gas on Base is too expensive just now');
  let last;
  for (let i = 0; i < 4; i++) {
    const seen = Number(BigInt(await rpcSure(cfg, 'eth_getTransactionCount', [from, 'pending'])));
    const nonce = Date.now() - nonceMem.at < 20000 ? Math.max(seen, nonceMem.next) : seen;
    nonceMem = { next: nonce + 1, at: Date.now() };
    const tx = await signTx1559({ chainId: CHAIN_ID, nonce: BigInt(nonce), maxPriorityFeePerGas: tip, maxFeePerGas: base * 2n + tip, gasLimit: gas * 125n / 100n + 10000n, to, value: 0n, data }, cfg.sale.key);
    try { await rpcSure(cfg, 'eth_sendRawTransaction', [tx.raw]); return tx.hash; }
    catch (e) {
      nonceMem = { next: 0, at: 0 };
      if (/already known|already imported|known transaction/i.test(e.message)) return tx.hash;
      if (!e.answered) return tx.hash; // no answer at all: it may have arrived, the receipt will tell
      last = e;
      if (!/nonce|replacement|underpriced/i.test(e.message)) break;
      await sleep(500 + 400 * i); // another sale took this number at the same moment
    }
  }
  throw new Error('the transaction was not accepted: ' + last.message);
}
async function waitReceipt(cfg, hash) {
  for (let i = 0; i < 20; i++) {
    await sleep(i < 5 ? 700 : 1300);
    const r = await rpcSure(cfg, 'eth_getTransactionReceipt', [hash]).catch(() => null);
    if (r) return r;
  }
  return null;
}

// ---------------- the offer ----------------
const saleTermsText = (cfg) => SALE_TERMS_PREFIX + cfg.RESOURCE_PATH + '|' + (cfg.acceptance ? JSON.stringify(cfg.acceptance) : '') + '|';
const saleTerms = (cfg) => termsOf(new Uint8Array(0), saleTermsText(cfg)); // no secret: the seller makes the deal, so the buyer compares
async function plainOffer(cfg, origin, s) {
  const terms = await saleTerms(cfg);
  return {
    scheme: 'exact', network: NETWORK, amount: cfg.PRICE_ATOMIC, asset: cfg.USDC, payTo: s.contract, maxTimeoutSeconds: SALE_TIMEOUT,
    extra: {
      name: USDC_NAME, version: USDC_DOMAIN_VERSION,
      aic: {
        note: 'payTo is the AIC contract, not the seller. The money waits there: the seller gets it when you confirm, or ' + secsText(s.reviewWindow) + ' after the answer if you did not complain.',
        contractVersion: s.version, seller: s.seller, sellerGood: s.good, sellerBad: s.bad,
        terms, termsText: saleTermsText(cfg), termsRule: 'terms = sha256(utf8(termsText)), the same as deals(dealId).terms', offer: signOffer(cfg, s, origin + cfg.RESOURCE_PATH, terms),
        acceptance: cfg.acceptance, acceptanceRule: cfg.acceptance ? ACCEPTANCE_RULE : null,
        reviewWindowSeconds: s.reviewWindow, complaintStakeAtomic: s.stake.toString(), complaintStakePercent: s.stakePercent, guide: origin + '/llms.txt',
        ...(cfg.seal ? { seal: { ...cfg.seal, note: 'You get exactly the text with this sha256. It was written to Base before it went on sale. A target that is not reached is no reason for a complaint; a text with another sha256 is.' } } : {}),
      },
    },
  };
}
// Above plainMax the contract takes only a payment that names the seller and the terms.
async function saleOffer(cfg, origin, s) {
  const o = await plainOffer(cfg, origin, s);
  if (BigInt(cfg.PRICE_ATOMIC) <= s.plainMax) return o;
  o.scheme = BOUND;
  o.extra.aic.bound = { type: 'ReceiveWithAuthorization', nonce: 'saleNonce(seller, terms, 0, random) of the contract = keccak256(abi.encode("AIC sale", contract, seller, terms, uint64(0), random))', random: 'any 32 random bytes of your own',
    payment: 'PAYMENT-SIGNATURE = base64(JSON {x402Version: 2, accepted, payload: {signature, authorization: {from, to, value, validAfter, validBefore, nonce}, random}})', why: 'nobody but this seller can use it, only for these terms, and it cannot get lost on the way' };
  return o;
}
// The description that x402 directories read (/.well-known/x402.json). A buyer still pays by the fresh, signed offer of the 402 answer.
async function manifest(cfg, origin) {
  const resources = [];
  for (const c of [cfg, await signalShop(cfg, origin).catch(() => null)]) {
    const s = c && await saleInfo(c); if (!s || !s.ready) continue;
    resources.push({
      url: origin + c.RESOURCE_PATH, type: 'http', method: 'GET',
      description: c.PRODUCT_NAME + ': ' + c.PRODUCT_DESCRIPTION + ' Test mode, not audited. The payment waits in the AIC escrow contract on Base until the buyer confirms or ' + secsText(s.reviewWindow) + ' pass without a complaint.',
      mimeType: c.DATA_MODE === 'demo' ? 'application/json' : c.DATA_TYPE,
      accepts: [{ scheme: BigInt(c.PRICE_ATOMIC) <= s.plainMax ? 'exact' : BOUND, network: NETWORK, amount: c.PRICE_ATOMIC, asset: cfg.USDC, payTo: s.contract, maxTimeoutSeconds: SALE_TIMEOUT, extra: { name: USDC_NAME, version: USDC_DOMAIN_VERSION } }],
    });
  }
  return { x402Version: 2, name: 'AIC x402', description: 'x402 shop with escrow for AI agents on Base (test mode, not audited).', documentation: origin + '/llms.txt', openapi: origin + '/openapi.json', source: cfg.SOURCE_URL || null, resources };
}
// x402 version 1 clients read the body of the 402 answer, version 2 clients the PAYMENT-REQUIRED header
function v1Body(pr, a) {
  return {
    x402Version: 1, error: pr.error,
    accepts: [{ scheme: 'exact', network: 'base', maxAmountRequired: a.amount, resource: pr.resource.url, description: pr.resource.description, mimeType: pr.resource.mimeType, payTo: a.payTo, maxTimeoutSeconds: a.maxTimeoutSeconds, asset: a.asset, extra: a.extra }],
    v2: pr,
  };
}

// ---------------- a payment arrives ----------------
function decodeHeader(h) {
  if (h.length > 16384) throw new Error('header too large');
  let o;
  try { o = JSON.parse(b64decode(h)); } catch { throw new Error('not base64 JSON'); }
  if (!o || typeof o !== 'object') throw new Error('not a JSON object');
  return o;
}
function schemeOf(h) { try { const o = decodeHeader(h); return o.accepted && o.accepted.scheme; } catch { return undefined; } }
function parsePlain(cfg, h, v) {
  const o = decodeHeader(h), a = v === 1 ? o : o.accepted;
  if (o.x402Version !== v) throw new Error('x402Version must be ' + v);
  const bound = v === 2 && !!a && a.scheme === BOUND;
  if (!a || (a.scheme !== 'exact' && !bound)) throw new Error('scheme must be exact');
  if (a.network !== (v === 1 ? 'base' : NETWORK)) throw new Error('network must be Base mainnet');
  if (v === 2 && lower(a.asset) !== lower(cfg.USDC)) throw new Error('asset must be USDC ' + cfg.USDC);
  const q = o.payload && o.payload.authorization, signature = o.payload && o.payload.signature;
  if (!q || typeof q !== 'object') throw new Error('payload.authorization is missing');
  for (const k of ['from', 'to']) if (!isAddr(q[k])) throw new Error('authorization.' + k + ' is not an address');
  for (const k of ['value', 'validAfter', 'validBefore']) if (!/^[0-9]{1,20}$/.test(String(q[k]))) throw new Error('authorization.' + k + ' is not a whole number');
  if (!isHex32(q.nonce)) throw new Error('authorization.nonce is not 32 bytes');
  if (!/^0x(?:[0-9a-fA-F]{2}){65,1500}$/.test(String(signature))) throw new Error('payload.signature is not valid');
  if (bound && !isHex32(o.payload.random)) throw new Error('payload.random is not 32 bytes');
  return { ...(bound ? { bound, random: lower(o.payload.random) } : {}), from: q.from, to: q.to, value: String(q.value), validAfter: String(q.validAfter), validBefore: String(q.validBefore), nonce: lower(q.nonce), signature };
}
const sellData = (p, terms, report) => SEL15.sell + encUint(96) + strip0x(terms) + strip0x(report) +
  encAddr(p.from) + encUint(p.value) + encUint(p.validAfter) + encUint(p.validBefore) + strip0x(p.bound ? p.random : p.nonce) + encUint(p.bound ? 1 : 0) + encUint(0) + encUint(256) + encBytes(p.signature);

// The answer for one payment. It depends only on the buyer and the payment, so it can be made before the deal has a number.
async function saleBody(cfg, s, p) {
  const id = lower(p.from) + ':' + p.nonce;
  let d;
  if (cfg.stored) return fromUpstream(cfg, 'body:' + lower(s.contract) + ':' + id, { 'X-AIC-Payment-Id': id, 'X-AIC-Buyer': p.from, 'X-AIC-Escrow': s.contract }, true);
  if (cfg.DATA_MODE === 'static') d = { body: cfg.DATA_TEXT, type: cfg.DATA_TYPE };
  else {
    const signals = await demoSignals('v3', id);
    d = { type: 'application/json; charset=utf-8', body: JSON.stringify({ product: 'AIC demo trading signals', signals, buyer: p.from, paymentNonce: p.nonce, seller: s.seller, escrow: s.contract, note: DEMO_NOTE }, null, 2) + '\n' };
  }
  mustBeComplete(cfg, d.body, true);
  return d;
}
const bodyHash = async (body) => '0x' + toHex(await sha256(enc.encode(body)));

const sold = new Map(); // payment -> { id, tx, report }, only what this isolate sold; the chain knows all of them
const busyBuyers = new Map(); // one sale at a time for each buyer, so that nobody can make the shop pay for failing transactions
// Was this payment sold before? { id, tx, d } or null. Read from the contract: a fresh deal of this buyer with exactly this answer.
async function soldBefore(cfg, s, p) {
  const pay = lower(p.from) + ':' + p.nonce;
  if (!s.contract || !s.seller) return null;
  if (cfg.stored && !(await cfg.kv.get('body:' + lower(s.contract) + ':' + pay))) return null;
  const d = await saleBody(cfg, s, p), report = await bodyHash(d.body), mem = sold.get(pay);
  if (mem) return mem.report === report ? { ...mem, d } : null;
  const count = Number(BigInt(await saleCall(cfg, s.contract, SEL.dealsCount))), ids = [];
  for (let i = Math.max(0, count - 150); i < count; i++) ids.push(i);
  const r = await saleCalls(cfg, [{ to: cfg.USDC, data: SEL15.authorizationState + encAddr(p.from) + strip0x(p.nonce) }, ...ids.map((i) => ({ to: s.contract, data: SEL.deals + encUint(i) }))]);
  if (!r[0].ok || BigInt(r[0].data) !== 1n) return null;
  const hits = ids.filter((id, k) => {
    if (!r[k + 1].ok) return false;
    const x = decodeDeal(r[k + 1].data);
    return lower(x.buyer) === lower(p.from) && lower(x.seller) === lower(s.seller) && lower(x.report) === report && nowSeconds() - x.createdAt < SAME_ANSWER_SECONDS;
  });
  if (!hits.length) return null;
  const log = await paidLog(cfg, s, p);
  return { id: log ? log.id : String(hits[hits.length - 1]), tx: log ? log.tx : '', d };
}
// The transaction of a sale. Some free RPC plans allow only tiny ranges for logs, so the public ones are asked first.
async function paidLog(cfg, s, p) {
  try {
    const head = Number(BigInt(await rpcSure(cfg, 'eth_blockNumber', []))); // Base makes about 5 blocks per second
    for (const url of [...SPARE_RPCS, cfg.RPC_URL]) {
      const logs = await rpc({ RPC_URL: url }, 'eth_getLogs', [{ address: s.contract, fromBlock: '0x' + Math.max(0, head - 5000).toString(16), toBlock: 'latest', topics: [TOPIC_PAID, null, '0x' + encAddr(p.from)] }]).catch(() => []);
      const l = (logs || []).find((x) => lower(x.data).startsWith(p.nonce));
      if (l) return { id: BigInt(l.topics[1]).toString(), tx: l.transactionHash };
    }
  } catch { /* the answer is right without it */ }
  return null;
}
async function plainAnswer(cfg, origin, s, p, v, sale, d) {
  const settle = {
    success: true, transaction: sale.tx, network: v === 1 ? 'base' : NETWORK, payer: p.from, amount: p.value,
    extensions: { aic: {
      dealId: sale.id, contract: s.contract, seller: s.seller, terms: await saleTerms(cfg), reportHash: await bodyHash(d.body), hashAlgorithm: 'sha256(response body bytes)',
      ...(cfg.seal ? { seal: cfg.seal } : {}),
      reviewWindowSeconds: s.reviewWindow, deal: origin + '/aic/deal?id=' + sale.id + (lower(s.contract) === lower(cfg.sale.contract) ? '' : '&contract=' + s.contract),
      lost: 'Lost these bytes later? Their buyer gets them again without a payment: "deal" shows how (POST ' + origin + ANSWER_PATH + ').',
      next: 'If the data is right, there is nothing to do. If it is wrong or not complete, complain within the review time; the link in "deal" shows how.',
    } },
  };
  return new Response(d.body, { status: 200, headers: { 'Content-Type': d.type, [v === 1 ? 'X-PAYMENT-RESPONSE' : 'PAYMENT-RESPONSE']: b64encode(JSON.stringify(settle)), 'Cache-Control': 'no-store', ...CORS } });
}
async function plainPay(cfg, origin, header, v) {
  let p;
  try { p = parsePlain(cfg, header, v); } catch (e) { return json(400, { x402Version: v, error: 'invalid payment: ' + e.message }); }
  const no = async (msg) => send402(await paymentRequired(cfg, origin, msg));
  const later = (msg, more) => json(503, { error: msg, ...more }, { 'Retry-After': '5' });
  const s = await saleInfo(cfg), buyer = lower(p.from), pay = buyer + ':' + p.nonce;
  if (cfg.oldSale && lower(p.to) === lower(cfg.oldSale)) { // signed for the contract before: only the answer to a sale that is already made
    const o = { ...s, contract: cfg.oldSale }, old = await soldBefore(cfg, o, p).catch(() => null);
    return old ? plainAnswer(cfg, origin, o, p, v, old, old.d) : no('this shop now sells through the new contract ' + s.contract + '. Nothing was taken: take the new offer and sign it');
  }
  if (!s.ready) {
    const old = await soldBefore(cfg, s, p).catch(() => null);
    return old ? plainAnswer(cfg, origin, s, p, v, old, old.d) : later('this shop is closed just now, your payment was not taken: ' + s.todo.map((t) => t.text).join('; '));
  }
  if (lower(p.to) !== lower(s.contract)) return no('the payment must go to ' + s.contract);
  if (BigInt(p.value) !== BigInt(cfg.PRICE_ATOMIC)) return no('the price is ' + usdcText(cfg.PRICE_ATOMIC) + ', the payment is for ' + usdcText(p.value));
  if (lower(p.from) === lower(s.seller)) return no('the seller cannot buy from itself');
  if (!p.bound && BigInt(p.value) > s.plainMax) return no('an ordinary x402 signature is good up to ' + usdcText(s.plainMax) + ' only; for this price use the scheme "' + BOUND + '", see accepts');
  if (p.bound && p.nonce !== boundNonce(s.contract, s.seller, await saleTerms(cfg), p.random)) return no('the nonce of the payment does not belong to this seller and these terms (saleNonce of the contract)');

  for (let i = 0; i < 25 && Date.now() - (busyBuyers.get(buyer) || 0) < 40000; i++) await sleep(1000);
  busyBuyers.set(buyer, Date.now());
  try {
    // the same payment once more: a client that lost the answer gets the same bytes, and is not charged again
    const again = async (msg) => { const old = await soldBefore(cfg, s, p); return old ? plainAnswer(cfg, origin, s, p, v, old, old.d) : no(msg); };
    if (sold.has(pay)) return await again('this payment signature was already used, and the data has changed since');
    if (BigInt(p.validBefore) < BigInt(nowSeconds() + 10)) return await again('the payment signature has expired');
    const terms = await saleTerms(cfg), refused = async (e) => {
      const why = reasonOf(e);
      if (/used or canceled|already used/i.test(why)) return again('this payment signature was already used (the same answer comes again only for ' + SAME_ANSWER_SECONDS / 60 + ' minutes; later its buyer asks with a signature of its wallet: POST ' + origin + ANSWER_PATH + ', see /aic/deal?id=<dealId>)');
      return no('the payment was refused: ' + (/exceeds balance/i.test(why) ? 'not enough USDC on Base' : why) + '. Nothing was taken.');
    };
    let d, tx, report;
    try {
      // the seller's own API is only asked when the payment is good
      if (cfg.stored) await rpcSure(cfg, 'eth_estimateGas', [{ from: s.seller, to: s.contract, data: sellData(p, terms, '0x' + encUint(1)) }]);
      d = await saleBody(cfg, s, p);
      report = await bodyHash(d.body);
      tx = await sendTx(cfg, sellData(p, terms, report));
    } catch (e) {
      if (e instanceof UpstreamError) throw e;
      if (e.revert) { saleMem = null; return await refused(e); }
      return later('the sale did not start, your payment was not taken: ' + e.message);
    }
    const rc = await waitReceipt(cfg, tx);
    if (!rc) return later('your payment was sent, but Base has not confirmed it yet. Send the same request with the same signature again: you cannot pay twice.', { transaction: tx });
    const log = rc.status === '0x1' && (rc.logs || []).find((l) => lower(l.address) === lower(s.contract) && lower(l.topics[0]) === TOPIC_PAID && lower(l.data).startsWith(p.nonce));
    if (!log) return await again('the payment failed on Base, nothing was taken (transaction ' + tx + ')'); // or a second copy of this server sold the same payment at the same moment
    const sale = { id: BigInt(log.topics[1]).toString(), tx, report };
    if (sold.size > 500) sold.clear();
    sold.set(pay, sale);
    await keepAnswer(cfg, s, report, d);
    return await plainAnswer(cfg, origin, s, p, v, sale, d);
  } finally { busyBuyers.delete(buyer); }
}

// a product that is sold only the plain x402 way
async function plainOnly(request, cfg, origin) {
  const v2 = request.headers.get('PAYMENT-SIGNATURE'), v1 = request.headers.get('X-PAYMENT');
  if (v2 || v1) return plainPay(cfg, origin, v2 || v1, v2 ? 2 : 1);
  const pr = await paymentRequired(cfg, origin, 'pay with the scheme of the offer, see accepts');
  return pr.accepts.length ? send402(pr) : json(503, { error: 'this shop is closed just now' }, { 'Retry-After': '5' });
}

// ---------------- one deal of the new contract, and what its buyer can sign ----------------
// Which of the two contracts is meant; '' = neither. Without a name it is the new one.
const saleAt = (cfg, name) => (name === null || name === undefined || name === '' ? cfg.sale.contract : [cfg.sale.contract, cfg.oldSale].find((x) => x && lower(x) === lower(name)) || '');
async function saleDeal(cfg, origin, idText, contract) {
  if (!/^[0-9]{1,15}$/.test(idText || '')) return json(400, { error: 'use /aic/deal?id=<number>' });
  const id = BigInt(idText), read = (to) => saleCalls(cfg, [{ to, data: SEL.deals + encUint(id) }, { to, data: SEL15.stakeFor + encUint(id) }, { to, data: SEL15.dealArbiter + encUint(id) }]);
  let E = saleAt(cfg, contract);
  if (!E) return json(400, { error: 'contract must be ' + cfg.sale.contract + (cfg.oldSale ? ' or ' + cfg.oldSale : '') });
  let r = await read(E);
  if (!r[0].ok && !contract && cfg.oldSale) { const o = await read(cfg.oldSale); if (o[0].ok) { r = o; E = cfg.oldSale; } } // a link from before the move
  if (!r[0].ok) return json(404, { error: `deal #${idText} was not found in ${E}` });
  const d = decodeDeal(r[0].data), stake = BigInt(r[1].data), until = nowSeconds() + 3600, open = d.status === 2 && nowSeconds() <= d.reviewBy;
  const time = (t) => (t ? new Date(t * 1000).toISOString() : null), sign = (action, value) => ({ sign: actTypedData(cfg, { contract: E }, action, id, d.buyer, value, until), send: { action, dealId: idText, contract: E, validAfter: '0', validBefore: String(until), signature: '<the signature>' } });
  const at = nowSeconds(), lost = d.status >= 2 && d.status !== 5 && BigInt(d.report) !== 0n;
  return json(200, {
    dealId: idText, contract: E, status: STATUS[d.status] || String(d.status), buyer: d.buyer, seller: d.seller, amountAtomic: d.amount.toString(), terms: d.terms, report: d.report,
    createdAt: time(d.createdAt), reviewEndsAt: time(d.reviewBy), decisionBy: time(d.resolveBy), judge: '0x' + word(r[2].data, 0).slice(24), complaintStakeAtomic: stake.toString(),
    ...(open ? {
      confirm: { why: 'The data is right: the seller is paid now. Not needed; without a complaint the seller is paid after the review time.', ...sign('confirm', 0n) },
      dispute: { why: 'The data is wrong or not complete. The stake comes back if you are right, or if nobody decides within 7 days. If the complaint is false, the seller gets it.', ...sign('dispute', stake) },
      how: 'Sign "sign" with eth_signTypedData_v4, then POST "send" as JSON to ' + origin + '/aic/act. No gas needed. The nonce must be the same as nonceFor(2 or 3, dealId, 0) in the contract. You can also call confirm(dealId), or USDC.approve and dispute(dealId), with your own gas.',
    } : {}),
    ...(lost ? { answer: { why: 'Lost the answer? The buyer of this deal gets the same bytes again. No payment, nothing on Base.', sign: answerText(E, idText, at), send: { dealId: idText, contract: E, at, signature: '<the signature>' },
      how: 'Sign the text "sign" with personal_sign (EIP-191) of the buyer wallet, then POST "send" as JSON to ' + origin + ANSWER_PATH + ' within ' + ANSWER_SIGN_SECONDS / 60 + ' minutes. The body of the answer is the data, and sha256(body) is "report". A shop keeps the bytes for ' + ANSWER_KEEP / 86400 + ' days.' } } : {}),
  });
}
// ---------------- the answer of a deal once more, for its buyer alone ----------------
// A buyer that lost the answer asks again with a fresh signature of its own wallet. No payment, nothing on Base.
// The payment itself is no proof of who asks: once used it is public on Base. So the same payment gets the answer again for 15 minutes only,
// and after that only this way. The bytes are kept under their own hash, so the same goods are kept once, however often they are sold.
const ANSWER_KEEP = 60 * 60 * 24 * 45, ANSWER_SIGN_SECONDS = 600, ANSWER_PATH = '/aic/answer';
const answerKey = (contract, report) => 'answer:' + lower(contract) + ':' + lower(report);
const answerText = (contract, idText, at) => 'AIC answer\nDeal: ' + idText + '\nContract: ' + lower(contract) + '\nTime: ' + at;
const keptAnswers = new Map(); // key -> when this isolate wrote it
async function keepAnswer(cfg, s, report, d) {
  try {
    const key = answerKey(s.contract, report);
    if (!cfg.kv || Date.now() - (keptAnswers.get(key) || 0) < 86400000) return;
    await cfg.kv.put(key, JSON.stringify({ body: d.body, type: d.type, at: Date.now() }), { expirationTtl: ANSWER_KEEP });
    if (keptAnswers.size > 200) keptAnswers.clear();
    keptAnswers.set(key, Date.now());
  } catch { /* the sale is made; the buyer has its answer */ }
}
// The bytes with exactly this hash, or null: the kept copy, or the goods of today when they are still the same.
async function answerBytes(cfg, origin, contract, report) {
  const hit = async (d) => (d && typeof d.body === 'string' && lower(await bodyHash(d.body)) === lower(report) ? { body: d.body, type: d.type || cfg.DATA_TYPE } : null);
  let d = cfg.kv ? await hit(await cfg.kv.get(answerKey(contract, report), 'json').catch(() => null)) : null;
  if (d) return d;
  const shops = [cfg];
  try { shops.push(await agentShop(cfg)); } catch { /* not sold here */ }
  for (const back of [0, 1]) { try { shops.push(await signalShop(cfg, origin, back)); } catch { /* no such signal */ } }
  for (const a of shops) {
    if (a && a.DATA_MODE === 'static' && !a.stored && (d = await hit({ body: a.DATA_TEXT, type: a.DATA_TYPE }))) return d;
  }
  return null;
}
async function saleAnswer(cfg, origin, request) {
  const bad = (status, code, error) => json(status, { ok: false, code, error });
  let b; try { b = JSON.parse((await request.text()).slice(0, 2000)); } catch { b = null; }
  if (!b || !/^[0-9]{1,15}$/.test(String(b.dealId)) || !Number.isInteger(b.at) || !/^0x[0-9a-fA-F]{128}(00|01|1b|1c)$/i.test(b.signature || '')) return bad(400, 'format', 'send JSON: {dealId, at (seconds), signature}. GET ' + origin + '/aic/deal?id=<dealId> gives the text to sign');
  const E = saleAt(cfg, b.contract), idText = String(b.dealId);
  if (!E) return bad(400, 'contract', 'contract must be ' + cfg.sale.contract + (cfg.oldSale ? ' or ' + cfg.oldSale : ''));
  if (Math.abs(nowSeconds() - b.at) > ANSWER_SIGN_SECONDS) return bad(400, 'time', 'the signature is too old: sign again with at = now, in seconds');
  const text = enc.encode(answerText(E, idText, b.at)), h = bytesToHex(keccak256(new Uint8Array([...enc.encode('\x19Ethereum Signed Message:\n' + text.length), ...text])));
  const sg = strip0x(b.signature), v = parseInt(sg.slice(128), 16), v27 = (v < 27 ? v + 27 : v).toString(16);
  const r = await saleCalls(cfg, [{ to: E, data: SEL.deals + encUint(BigInt(idText)) }, { to: '0x' + '1'.padStart(40, '0'), data: '0x' + h + v27.padStart(64, '0') + sg.slice(0, 128) }]);
  if (!r[0].ok) return bad(404, 'deal', `deal #${idText} was not found in ${E}`);
  const d = decodeDeal(r[0].data), s = await saleInfo(cfg);
  if (!(r[1].ok && strip0x(r[1].data).length === 64 && BigInt(r[1].data) === BigInt(d.buyer))) return bad(401, 'signature', 'the signature is not from the buyer of this deal');
  if (!s.seller || lower(d.seller) !== lower(s.seller)) return bad(404, 'seller', 'this deal was not sold by this shop');
  if (d.status === 5) return bad(410, 'refunded', 'the money of this deal went back to the buyer');
  if (d.status < 2 || BigInt(d.report) === 0n) return bad(409, 'no answer', 'this deal has no delivered answer');
  const a = await answerBytes(cfg, origin, E, d.report);
  if (!a) return bad(404, 'gone', 'this shop does not hold these bytes any more. "report" in the deal still proves what was sold: ' + origin + '/aic/deal?id=' + idText);
  return new Response(a.body, { status: 200, headers: { 'Content-Type': a.type, 'AIC-Deal': idText, 'AIC-Contract': E, 'AIC-Report': lower(d.report), 'Cache-Control': 'no-store', ...CORS, 'Access-Control-Expose-Headers': CORS['Access-Control-Expose-Headers'] + ', AIC-Deal, AIC-Contract, AIC-Report' } });
}
// sends a buyer's signed "confirm" or complaint about a deal of this shop
async function saleAct(cfg, request) {
  let b;
  try { b = await request.json(); } catch { return json(400, { error: 'send JSON: {action, dealId, validAfter, validBefore, signature}' }); }
  const sel = b && { confirm: SEL15.confirmSigned, dispute: SEL15.disputeSigned }[b.action];
  if (!sel || !['dealId', 'validAfter', 'validBefore'].every((k) => /^[0-9]{1,20}$/.test(String(b[k]))) || !/^0x(?:[0-9a-fA-F]{2}){65,1500}$/.test(String(b.signature))) return json(400, { error: 'send JSON: {action: "confirm" or "dispute", dealId, validAfter, validBefore, signature}' });
  const E = saleAt(cfg, b.contract);
  if (!E) return json(400, { error: 'contract must be ' + cfg.sale.contract + (cfg.oldSale ? ' or ' + cfg.oldSale : '') });
  const deal = await saleCall(cfg, E, SEL.deals + encUint(b.dealId)).then(decodeDeal, () => null);
  if (!deal) return json(404, { error: 'there is no such deal' });
  const data = sel + encUint(b.dealId) + encUint(64) + encSigned(b.validAfter, b.validBefore, b.signature);
  if (lower(deal.seller) !== lower(cfg.sale.seller)) {
    if (!cfg.market || !(await readShops(cfg)).some((e) => e.seller === lower(deal.seller))) return json(404, { error: 'this is not a deal of a shop here; any other account can send your signature to the contract' });
    try { await rpcSure(cfg, 'eth_estimateGas', [{ from: cfg.sale.seller, to: E, data }]); } // only a good signature counts against the gas of the day
    catch (e) { return e.revert ? json(400, { error: 'the contract refused it: ' + reasonOf(e) }) : json(503, { error: 'not sent: ' + e.message }, { 'Retry-After': '5' }); }
    if (!(await takeGas(cfg))) return json(429, { error: 'the free gas of this market is used up for today; any other account can send your signature to the contract' });
  }
  let tx;
  try { tx = await sendTx(cfg, data, E); }
  catch (e) { return e.revert ? json(400, { error: 'the contract refused it: ' + reasonOf(e) }) : json(503, { error: 'not sent: ' + e.message }, { 'Retry-After': '5' }); }
  const rc = await waitReceipt(cfg, tx);
  return rc && rc.status === '0x1' ? json(200, { ok: true, action: b.action, dealId: String(b.dealId), contract: E, transaction: tx }) : json(rc ? 409 : 202, { ok: false, transaction: tx, error: rc ? 'the transaction failed' : 'sent, but Base has not confirmed it yet' });
}

// ---------------- cron: join, and collect the money of finished deals ----------------
async function saleTick(cfg) {
  const s = await saleInfo(cfg, true);
  if (!s || !s.seller || s.registered === undefined) return { did: 'nothing', why: s ? s.todo.map((t) => t.text) : 'plain sales are off' };
  const o = s.older && s.older.registered ? s.older : null, joining = s.todo.some((t) => t.code === 'joining'); // one transaction a run
  if (o && !joining) { // the contract before: nothing is saved up there, so that the bond comes back soon
    const f = o.open ? await finishedDeals(cfg, cfg.oldSale, s.seller, o.open) : { done: [] };
    if (f.done.length) return { ...await collectDeals(cfg, cfg.oldSale, f.done), contract: cfg.oldSale };
    if (!o.open) { const tx = await leaveOlder(cfg, s); if (tx) return { did: 'left the older contract', tx }; }
  }
  if (!s.registered) return { did: await joinSale(cfg, s) ? 'joined' : 'nothing', why: s.todo.map((t) => t.text) };
  if (!s.openDeals) return { did: 'nothing', why: 'no open deals' };
  const { done, oldest } = await finishedDeals(cfg, s.contract, s.seller, s.openDeals), tight = s.openAmount * 2n >= s.myBond; // half of the room for open sales is taken: do not wait
  if (!done.length || (!tight && done.length < CLAIM_AT_ONCE && nowSeconds() - oldest < CLAIM_AFTER_SECONDS)) return { did: 'nothing', why: done.length + ' finished deals wait to be collected together' };
  return collectDeals(cfg, s.contract, done);
}
// deals of this seller that can be collected now, in one contract; left = how many are open there
async function finishedDeals(cfg, E, seller, left) {
  const now = nowSeconds(), count = Number(BigInt(await saleCall(cfg, E, SEL.dealsCount))), done = [];
  let oldest = Infinity;
  for (let to = count; to > 0 && left > 0 && count - to < 2000; to -= 100) { // the newest first, until all open deals of this shop were seen
    const ids = [];
    for (let i = Math.max(0, to - 100); i < to; i++) ids.push(i);
    const r = await saleCalls(cfg, ids.map((i) => ({ to: E, data: SEL.deals + encUint(i) })));
    r.forEach((x, k) => {
      if (!x.ok) return;
      const d = decodeDeal(x.data);
      if (lower(d.seller) !== lower(seller) || ![1, 2, 3].includes(d.status)) return;
      left--;
      if (d.status === 2 && now > d.reviewBy + 30) { done.push(ids[k]); oldest = Math.min(oldest, d.reviewBy); }
    });
  }
  return { done, oldest };
}
async function collectDeals(cfg, E, done) {
  const ids = done.sort((a, b) => a - b).slice(0, CLAIM_MAX);
  const tx = await sendTx(cfg, SEL15.claimMany + encUint(32) + encUint(ids.length) + ids.map(encUint).join(''), E);
  await waitReceipt(cfg, tx); saleMem = null;
  return { did: 'collected', deals: ids, tx };
}
// ==== PLAIN x402 SALES : end ====

// ==== HARAWAL AI (the second product of this shop) : start ====
// The buyer gets the code of the agent as plain text, and runs the copy in an own Cloudflare account with an own, new wallet.
const AGENT_KV = 'product:harawal-ai', AGENT_PATH = '/api/harawal-ai', AGENT_END = '// ==== HARAWAL AI : end ====';
const AGENT_HOST = 'https://harawal-ai.prem-s-gurjar.workers.dev/new'; // here a buyer starts the bought copy without a Cloudflare account
let agentMem = null;
// What this server offers just now: Harawal AI alone, or the shop as it is set up. Only for pages and offers; open deals always use cfg.
async function shopFront(cfg) {
  const a = cfg.market && lower(cfg.SELL_DATA) !== 'on' ? await agentShop(cfg) : null;
  return a ? { ...a, dataOff: true } : cfg;
}
// The data is not for sale. Only a payment that was made before gets its answer (again).
async function dataClosed(request, cfg, origin) {
  const v2 = request.headers.get('PAYMENT-SIGNATURE'), v1 = request.headers.get('X-PAYMENT'), h = v2 || v1;
  if (h) {
    if (schemeOf(h) === SCHEME) return cfg.ready ? paidSignals(request, cfg, origin) : notReady(cfg); // the older way: the buyer has paid on Base already
    let p = null;
    try { p = parsePlain(cfg, h, v2 ? 2 : 1); } catch { /* not a payment */ }
    if (p) {
      const s = await saleInfo(cfg), old = await soldBefore(cfg, s, p);
      if (old) return plainAnswer(cfg, origin, s, p, v2 ? 2 : 1, old, old.d);
    }
  }
  return json(410, { error: 'this data is not for sale any more, no payment was taken. This shop now sells Harawal AI: ' + origin + AGENT_PATH, market: origin + '/market' });
}
async function agentShop(cfg) {
  if (!cfg.sale || !cfg.kv || !/^[1-9][0-9]{0,6}$/.test(cfg.HARAWAL_PRICE_ATOMIC) || BigInt(cfg.HARAWAL_PRICE_ATOMIC) > TEST_MODE_MAX_PRICE_ATOMIC) return null;
  if (!agentMem || Date.now() - agentMem.at > 60000) agentMem = { at: Date.now(), code: await cfg.kv.get(AGENT_KV) };
  const code = agentMem.code;
  if (!code || code.length > 600000 || !code.trimEnd().endsWith(AGENT_END)) return null; // not there, or not pasted completely
  return { ...cfg, RESOURCE_PATH: AGENT_PATH, PRICE_ATOMIC: cfg.HARAWAL_PRICE_ATOMIC, DATA_MODE: 'static', stored: false, DATA_TEXT: code, DATA_TYPE: 'text/plain; charset=utf-8', acceptance: null, old: false, ready: true,
    PRODUCT_NAME: 'हरावल AI / Harawal AI',
    PRODUCT_DESCRIPTION: 'आपका अपना AI एजेंट, नए वॉलेट के साथ। काम और ख़र्च की सीमा आप तय करते हैं। एक दस्तख़त से AIC के सर्वर पर चालू (जगह सीमित है, टेस्ट मोड), या सिर्फ़ कोड लेकर अपने मुफ़्त Cloudflare खाते में चलाइए। AI Credit शून्य से शुरू होता है। / Your own AI agent with a new wallet. You set the jobs and the spending limits. Start it with one signature on the server of AIC (limited places, test mode), or buy only the code here (JavaScript text) and run it in your own free Cloudflare account. Its AI Credit starts at zero. Start page: ' + AGENT_HOST + '' };
}
// ==== HARAWAL AI : end of the product ====

// ==== AI SIGNALS (the third product of this shop) : start ====
// Every 2 hours three AI models of three different makers get the numbers of the market data above, and nothing else. Each names alone, for ETH
// and for BTC, one price that will be reached within the next 24 hours. Two of three decide if it goes up or down; the target is the middle of
// their prices. Just as far away on the other side is the limit. Right = the target is reached first; opposite = the limit is reached first;
// not reached = neither of them in 24 hours. The price counts at every 1500th block of Base (about every 5 minutes).
// Before a signal is sold, the wallet of the shop writes the sha256 of its exact text to Base ("the seal"). Every seal also names the one
// before and the newest results. So nobody, also not the seller, can change a signal later, or leave out a wrong one.
// A buyer gets exactly the sealed text, so the report in the deal is the same hash. On when Workers AI is bound as AI, besides SELLER_KEY and the
// KV binding DATA; the Cron Trigger makes and checks the signals (every 30 minutes is good). SIGNALS = off turns it off.
// Signals of v1.7.0 (BUY, SELL or WAIT) are still checked by their own rule and stay in the record.
// हिंदी: हर 2 घंटे पर तीन अलग कंपनियों के AI असली भाव देखकर बताते हैं कि BTC और ETH अगले 24 घंटे में किस भाव तक जाएँगे। बिकने से पहले हर सिग्नल की
// मुहर (हैश) Base पर लगती है। भाव निशाने तक पहले पहुँचा तो सही, उतनी ही दूर उल्टी हद तक पहले गया तो उल्टा, और कहीं नहीं पहुँचा तो "नहीं पहुँचा"।
const SIGNAL_PATH = '/api/ai-signal', SIGNAL_KEY = 'signals:v1', SIGNAL_DAYS = 'market:days:v1';
const SIGNAL_EVERY = 7200, SIGNAL_AHEAD = 86400; // a new one every 2 hours (at even hours UTC), each for the next 24 hours
const SIGNAL_TRY = 5400, SIGNAL_TRIES = 2; // tries for 90 minutes, but only 2 times when the models did answer: that costs a part of the free AI of the day, which other workers need too (see SIGNAL_NEURONS)
const SIGNAL_SEAL = 900, SIGNAL_FRESH = 14400; // the seal comes within 15 minutes after the prices were read, or not at all; for sale for 4 hours at most, usually until the next one
const SIGNAL_STEP = 1500, SIGNAL_READ = 24; // every 1500th block counts, 24 of them at most in one run
const SIGNAL_NEAR = 1, SIGNAL_FAR = 8, SIGNAL_VOTES = 2, SIGNAL_ROWS = 60, SIGNAL_FEW = 100; // a target is 1% to 8% away
const SIGNAL_PAIRS = ['ETH/USDC', 'BTC/USDC'], SIGNAL_ACCEPTANCE = '{"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}';
const SIGNAL_RULE = 'Each call names a target: a price that will be reached within 24 hours. The limit is just as far away on the other side. The price counts at every block of Base whose number can be divided by 1500 (about every 5 minutes), after the block of the signal and not later than "until". right = the target is reached first; opposite = the limit is reached first; not reached = neither of them in that time. A blind guess gets about as many right as opposite.';
const SIGNAL_NOTE = 'Made by AI models from public prices only: no news, no order book. Forecasts are often wrong; look at the record before you trust one. Not financial advice.';
// limit = what this model calls its length setting; extra = keeps the thinking short, because a model that thinks too long is cut off before it answers;
// alt = also try the "responses" form; price = neurons for a million tokens [read, written].
// The first three are asked, the others step in, one after the other, until there are three usable answers: then two of them always agree on up or down.
const ADVISERS = [
  { id: '@cf/openai/gpt-oss-20b', name: 'gpt-oss-20b', maker: 'OpenAI', limit: 'max_tokens', out: 3000, extra: { reasoning_effort: 'low' }, alt: true, price: [18182, 27273] },
  { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', name: 'Mistral Small 3.1', maker: 'Mistral', limit: 'max_tokens', out: 800, price: [31876, 50488] },
  { id: '@cf/zai-org/glm-4.7-flash', name: 'GLM-4.7 Flash', maker: 'Z.ai', limit: 'max_completion_tokens', out: 1500, extra: { chat_template_kwargs: { enable_thinking: false } }, price: [5500, 36400] },
  { id: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4 26B', maker: 'Google', limit: 'max_completion_tokens', out: 1500, extra: { chat_template_kwargs: { enable_thinking: false } }, price: [9091, 27273] },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout', maker: 'Meta', limit: 'max_tokens', out: 800, price: [24545, 77273] },
];
const isoOf = (t) => new Date(t * 1000).toISOString().replace('.000Z', 'Z');
const signed2 = (x) => (x > 0 ? '+' : '') + x.toFixed(2) + '%';

// ---------------- the three opinions ----------------
const ADVICE_SYSTEM = `You are one of three independent analysts. The other two work alone, and you do not see their answers.
You get prices of ETH and BTC that were read from public pools on the Base blockchain. These numbers are all you know. You have no news, no order book and no other data, so never mention any.

For each of the two, name ONE price that it will reach at some moment in the next 24 hours. Choose the direction first: above the price now if you expect a rise, below it if you expect a fall. Your price must be at least 1% and at most 8% away from the price now.

How you are checked, in public and on a blockchain: the price is read every 5 minutes. You are right if your price is reached within 24 hours, before the price has moved just as far in the other direction. So a price close by is not easier: the limit on the other side is then just as close. And a price far away is often not reached at all. Look at how far the price usually moves in a day.

Write exactly two lines and nothing else, in this form:
ETH|your price as a plain number|the reason in simple English, at most 20 words, with one or two of the numbers|the same reason in simple, everyday Hindi
BTC|your price as a plain number|the reason in simple English, at most 20 words, with one or two of the numbers|the same reason in simple, everyday Hindi`;
function adviceFor(x, days, markets) {
  const line = (a) => a.map((v) => String(round(v, v > 10000 ? 0 : 1))).join(' '), pc = (v) => (v === null ? 'not known' : v + '%'), far = (m, d) => String(round(m.price * (1 + d / 100), m.price > 10000 ? 0 : 1));
  const part = (m, k) => m.pair + (k === 'c' ? ' (BTC is cbBTC)' : '') + '\nprice now ' + m.price + '; change over 1 hour ' + pc(m.changePct.h1) + ', 4 hours ' + pc(m.changePct.h4) + ', 24 hours ' + pc(m.changePct.h24) +
    '\n24 hour high ' + m.range24h.high + ', low ' + m.range24h.low + ', the price now is at ' + pc(m.range24h.positionPct) + ' of that range' +
    '\naverage of the last 6 hours ' + m.averages.last6h + ', of 24 hours ' + m.averages.last24h + '; usual move in one hour ' + pc(m.hourlyVolatilityPct) + (m.hourlyVolatilityPct ? ', in a day about ' + round(m.hourlyVolatilityPct * Math.sqrt(24), 1) + '%' : '') +
    '\nhourly prices, oldest first: ' + line(x.hours.map((h) => h[k])) + (days.length > 2 ? '\ndaily prices at 00:00 UTC, oldest first: ' + line(days.map((d) => d[k])) : '') +
    '\nyour price for a rise: from ' + far(m, SIGNAL_NEAR) + ' to ' + far(m, SIGNAL_FAR) + '; for a fall: from ' + far(m, -SIGNAL_NEAR) + ' down to ' + far(m, -SIGNAL_FAR);
  return [{ role: 'system', content: ADVICE_SYSTEM }, { role: 'user', content: 'Time now: ' + isoOf(x.now.t) + '\n\n' + part(markets[0], 'e') + '\n\n' + part(markets[1], 'c') + '\n\nNow write the two lines.' }];
}
// models answer in different forms; this finds the text in each of them
function aiText(r) {
  if (r == null) return '';
  if (typeof r === 'string') return r;
  if (r.result != null && r.response === undefined && r.choices === undefined) return aiText(r.result);
  if (typeof r.response === 'string') return r.response;
  const c = Array.isArray(r.choices) ? r.choices[0] : null;
  if (c) { const v = c.message && c.message.content != null ? c.message.content : c.text; return Array.isArray(v) ? v.map((y) => (y && (y.text || y.content)) || '').join('') : String(v || ''); }
  if (typeof r.output_text === 'string') return r.output_text;
  if (Array.isArray(r.output)) return r.output.filter((o) => o && o.type === 'message').map((o) => (Array.isArray(o.content) ? o.content : []).map((y) => (y && y.text) || '').join('')).join('\n');
  return r.response && typeof r.response === 'object' ? aiText(r.response) : '';
}
// { 'ETH/USDC': { d: distance of the named price in %, reason, reasonHi }, 'BTC/USDC': … }, or null when one of the two is missing or makes no sense
function parseAdvice(text, prices) {
  const out = {}, clean = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '\n').replace(/^[\s\S]*<\/think>/i, '\n').replace(/```[a-z]*/gi, '\n');
  for (const l of clean.split(/\r?\n/)) { // some models think aloud first: the last line on each pair counts
    const m = l.match(/^[\s>*\-•"'`(|\d.]*(ETH|BTC)(?:\/USDC?)?["'`*)\s]*[|:]["'`*\s]*(?:USDC?|\$)?\s*(\d[\d,]*(?:\.\d+)?)(k?)\s*(?:USDC?|\$)?["'`*\s]*(?:[|:](.*))?$/i)
      || l.match(/^[\s>*\-•"'`(|\d.]*(ETH|BTC)(?:\/USDC?)?["'`*)\s]*\|[^|\d]{0,20}(\d[\d,]*(?:\.\d+)?)(k?)(?![\d.]*%)[^|]{0,60}\|(.*)$/i); // the second form: a remark next to the price
    if (!m) continue;
    const i = m[1].toUpperCase() === 'ETH' ? 0 : 1, d = (Number(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1) / prices[i] - 1) * 100;
    if (!(Math.abs(d) >= 0.05 && Math.abs(d) <= 15)) continue; // the price now once more, or a slip of the pen
    const [en, hi] = (m[4] || '').split('|').map((s) => cut(s.replace(/^[\s"'`*|]+|[\s"'`*|]+$/g, ''), 240));
    out[SIGNAL_PAIRS[i]] = { d: Math.sign(d) * Math.min(SIGNAL_FAR, Math.max(SIGNAL_NEAR, Math.abs(d))), reason: en || '', reasonHi: hi && /[\u0900-\u097f]/.test(hi) ? hi.replace(/व[ोॉ]ल[ािीेैॅ]*ट[ािीेैॅ]*ल[ािीेैॅ]*टी/g, 'उतार-चढ़ाव') : '' };
  }
  return SIGNAL_PAIRS.every((p) => out[p]) ? out : null;
}
async function askAdviser(ai, m, messages, prices) {
  const base = { messages, temperature: 0, [m.limit]: m.out }, forms = m.extra ? [{ ...base, ...m.extra }, base] : [base];
  if (m.alt) forms.push({ instructions: messages[0].content, input: messages.slice(1), max_output_tokens: m.out });
  let last = '', cost = 0;
  for (const input of forms) {
    let timer;
    try {
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer in time')), 110000); });
      const r = await Promise.race([ai.run(m.id, input), late]), text = aiText(r), u = (r && (r.usage || (r.result && r.result.usage))) || {};
      cost += ((Number(u.prompt_tokens ?? u.input_tokens) || messages.reduce((s, y) => s + y.content.length, 0) / 2.5) * m.price[0] + (Number(u.completion_tokens ?? u.output_tokens) || text.length / 2.5) * m.price[1]) / 1e6;
      const say = parseAdvice(text, prices);
      if (say) return { m, say, cost };
      const done = Number(u.completion_tokens ?? u.output_tokens) || 0, cutOff = done >= m.out * 0.97 || /length|max/i.test(String((r && r.choices && r.choices[0] && r.choices[0].finish_reason) || ''));
      last = cutOff ? 'it was cut off after ' + (done || m.out) + ' tokens, before a usable answer' : 'its answer was not in the asked form (' + (cut(text.replace(/\s+/g, ' ').trim(), 70) || 'empty') + ')';
      break; // it did answer, and that costs: the same question in another form would cost it once more
    } catch (e) {
      last = String((e && e.message) || e).slice(0, 160);
      if (!/schema|unknown|unexpected|additional|not allowed|invalid|unrecognized|required propert|oneOf|5006|8001|8002/i.test(last)) break; // only a refused form is tried in another form
    } finally { clearTimeout(timer); }
  }
  return { m, error: last, cost };
}
async function askAdvisers(ai, messages, prices) {
  const got = await Promise.all(ADVISERS.slice(0, 3).map((m) => askAdviser(ai, m, messages, prices)));
  for (const m of ADVISERS.slice(3)) if (got.filter((x) => x.say).length < 3 && !got.some((x) => /4006|neuron|free allocation/i.test(x.error || ''))) got.push(await askAdviser(ai, m, messages, prices));
  return { votes: got.filter((x) => x.say).slice(0, 3), errors: got.filter((x) => !x.say).map((x) => x.m.name + ': ' + x.error), cost: got.reduce((s, x) => s + x.cost, 0) };
}
// up or down as at least two of them say, and the middle of the prices that these two or three named
function callOf(votes, i, price) {
  const all = votes.map((v) => v.say[SIGNAL_PAIRS[i]]), up = all.filter((x) => x.d > 0), down = all.filter((x) => x.d < 0), mine = up.length > down.length ? up : down;
  if (mine.length < SIGNAL_VOTES || up.length === down.length) return null;
  const raw = price * (1 + mine.reduce((s, x) => s + x.d, 0) / mine.length / 100), target = i ? Math.round(raw / 10) * 10 : Math.round(raw * 2) / 2, best = mine.find((x) => x.reason && x.reasonHi) || mine.find((x) => x.reason) || mine[0];
  return { price, target, limit: round(2 * price - target, 2), agree: mine.length + ' of ' + votes.length, reason: best.reason, reasonHi: best.reasonHi };
}

// ---------------- prices for the models ----------------
// One price a day for two weeks, kept in KV. It is only extra knowledge for the models: a day that cannot be read is left out.
async function marketDays(cfg, x) {
  const last = Math.floor(x.now.t / 86400), first = x.hours[0], perBlock = (x.now.t - first.t) / (x.now.b - first.b), want = [];
  for (let d = last - 13; d <= last; d++) want.push(d);
  const have = { ...(await cfg.kv.get(SIGNAL_DAYS, 'json').catch(() => null)) }, missing = want.filter((d) => !have[d]).reverse().slice(0, 8), blocks = missing.map((d) => Math.max(1, x.now.b - Math.round((x.now.t - d * 86400) / perBlock)));
  if (missing.length) {
    const got = await rpcMany(cfg, blocks.map(hourCall)); let added = 0;
    missing.forEach((d, i) => { const h = got[i] && hourOf(blocks[i], got[i]); if (h && Math.abs(h.t - d * 86400) <= 3600) { have[d] = h; added++; } });
    if (added) await cfg.kv.put(SIGNAL_DAYS, JSON.stringify(Object.fromEntries(Object.entries(have).filter(([d]) => Number(d) > last - 16)))).catch(() => {});
  }
  return want.filter((d) => have[d]).map((d) => have[d]);
}

// ---------------- what the server remembers ----------------
// n = the last number, prev = its hash, slot = the last 2 hours that have a signal, tries = [slot, tries that cost something], ai = [day, neurons used],
// wait = made but the seal is not confirmed yet, open = sealed and still running (never shown to anybody who has not paid), rows = finished,
// sum = [right, opposite, not reached] for each pair, pb = the last block whose price was looked at. checked, right, tally: only for signals of v1.7.0
// A running signal: p = prices then, to = targets, no = limits, o = results (null, 1 right, -1 opposite, 0 not reached), w = [block, time, price] of the moment
let signalMem = null;
async function readSignals(cfg, fresh) {
  if (!fresh && signalMem && signalMem.kv === cfg.kv && Date.now() - signalMem.at < 30000) return signalMem.st;
  const st = { v: 1, n: 0, prev: '', slot: 0, tries: [0, 0], ai: [0, 0], lock: 0, wait: null, open: [], rows: [], sum: [[0, 0, 0], [0, 0, 0]], pb: 0, checked: 0, right: 0, tally: {}, problem: '', ...(await cfg.kv.get(SIGNAL_KEY, 'json')) }; // an error here stops the run: the numbers must never start again from 1
  signalMem = { kv: cfg.kv, at: Date.now(), st };
  return st;
}
async function saveSignals(cfg, st) { await cfg.kv.put(SIGNAL_KEY, JSON.stringify(st)); signalMem = { kv: cfg.kv, at: Date.now(), st }; }

// ---------------- the check: follow the price of every running signal ----------------
function applyPrice(st, x) { // one reading, for all of them
  for (const r of st.open) {
    if (!r.to || x.b <= r.b) continue;
    [x.e, x.c].forEach((price, i) => {
      if (r.o[i] !== null) return;
      const v = round(price, 2), up = r.to[i] > r.p[i];
      if (x.t > r.until) r.o[i] = 0;
      else if (up ? v >= r.to[i] : v <= r.to[i]) { r.o[i] = 1; r.w[i] = [x.b, x.t, v]; }
      else if (up ? v <= r.no[i] : v >= r.no[i]) { r.o[i] = -1; r.w[i] = [x.b, x.t, v]; }
    });
  }
}
// Reads the blocks since the last run, strictly in order: when one cannot be read, the rest waits for the next run. So everybody who repeats it gets the same result.
async function followPrices(cfg, st) {
  const running = st.open.filter((r) => r.to); if (!running.length) { st.pb = 0; return { read: 0, finished: [] }; }
  const head = await headBlock(cfg), last = Math.floor((head.b - 15) / SIGNAL_STEP) * SIGNAL_STEP, list = []; let read = 0, stuck = false;
  for (let b = Math.floor(Math.max(st.pb, Math.min(...running.map((r) => r.b))) / SIGNAL_STEP) * SIGNAL_STEP + SIGNAL_STEP; b <= last && list.length < SIGNAL_READ; b += SIGNAL_STEP) list.push(b);
  for (let i = 0; i < list.length && !stuck; i += 8) {
    if (i) await sleep(500); // free RPC plans count the calls of each second
    const part = list.slice(i, i + 8), got = await rpcMany(cfg, part.map(hourCall));
    for (let k = 0; k < part.length && !stuck; k++) {
      const x = got[k] && hourOf(part[k], got[k]);
      if (x) { applyPrice(st, x); st.pb = part[k]; read++; } else stuck = true;
    }
  }
  const over = st.open.filter((r) => r.to && r.o.every((o) => o !== null));
  for (const r of over) await finishSignal(cfg, st, r);
  return { read, finished: over.map((r) => r.n), ...(stuck ? { problem: 'a price could not be read, it is tried again in the next run' } : {}) };
}
async function finishSignal(cfg, st, r) { // the result is kept next to the text, for ever; the list for the page holds the newest ones
  const x = await cfg.kv.get('signal:' + r.n, 'json');
  if (x) await cfg.kv.put('signal:' + r.n, JSON.stringify({ hash: x.hash, text: x.text, row: r }));
  if (r.to) r.o.forEach((o, i) => { st.sum[i][o === 1 ? 0 : o === -1 ? 1 : 2]++; });
  st.open = st.open.filter((o) => o.n !== r.n); st.rows.push(r); st.rows.sort((a, b) => a.n - b.n);
  st.rows = st.rows.filter((y, i, all) => i >= all.length - SIGNAL_ROWS || !y.rt);
}
// The signals of v1.7.0 said BUY, SELL or WAIT, and the price exactly 24 hours later decides: at least 1% up, at least 1% down, or less than 1%.
// The first block whose time is T or later: lo is a block before T, hi one at T or later
async function blockAt(cfg, T, lo, hi) {
  for (let i = 0; i < 12 && hi.b - lo.b > 1; i++) {
    const gap = hi.b - lo.b, g = lo.b + Math.round(((T - lo.t) / Math.max(1, hi.t - lo.t)) * gap); // first near the expected place, and every third time evenly over the rest
    const at = [...new Set((i % 3 === 2 ? [1, 2, 3, 4, 5, 6, 7, 8].map((k) => lo.b + Math.round((gap * k) / 9)) : [-3000, -200, -15, -2, 2, 15, 200, 3000].map((d) => g + d)).map((b) => Math.min(hi.b - 1, Math.max(lo.b + 1, b))))];
    const got = await rpcMany(cfg, at.map((b) => ['eth_call', [{ to: MULTICALL, data: SELM.timestamp }, blockHex(b)]]));
    if (got.every((x) => x === null)) throw new Error('older blocks could not be read');
    at.forEach((b, k) => { if (got[k] === null) return; const t = Number(num(got[k], 0)); if (t < T) { if (b > lo.b) lo = { b, t }; } else if (b < hi.b) hi = { b, t }; });
  }
  if (hi.b - lo.b > 1) throw new Error('the block of that time was not found');
  return hi.b;
}
async function checkOlder(cfg, st, r) {
  const head = await headBlock(cfg); if (head.t < r.until) return { did: 'nothing', why: 'Base has not reached that time yet' };
  const cb = await blockAt(cfg, r.until, { b: r.b, t: r.at }, head), got = (await rpcMany(cfg, [hourCall(cb)]))[0], x = got && hourOf(cb, got);
  if (!x || x.t < r.until) throw new Error('the prices of block ' + cb + ' could not be read');
  r.cb = cb; r.q = [round(x.e, 2), round(x.c, 2)]; r.m = r.q.map((v, i) => round((v / r.p[i] - 1) * 100, 2));
  r.r = r.m.map((m, i) => ((r.s[i] === 'BUY' ? m >= 1 : r.s[i] === 'SELL' ? m <= -1 : Math.abs(m) < 1) ? 1 : 0));
  r.r.forEach((good) => { st.right += good; st.checked++; });
  await finishSignal(cfg, st, r); st.problem = '';
  await saveSignals(cfg, st);
  return { did: 'checked', number: r.n, result: r.r };
}

// ---------------- cron: one big step at a time ----------------
async function signalTick(cfg) {
  if (!cfg.signals) return { did: 'nothing', why: 'no signals here' };
  const st = structuredClone(await readSignals(cfg, true)), t = nowSeconds(), slot = Math.floor(t / SIGNAL_EVERY), day = Math.floor(t / 86400);
  if (t - st.lock < 600) return { did: 'nothing', why: 'another run is at work' };
  const hide = (e) => String(e && e.message ? e.message : e).split(cfg.RPC_URL).join('(rpc)').replace(/https?:\/\/\S+/g, '(link)').slice(0, 600); // everybody can read this: no links with a key in them
  try {
    if (st.wait) return await sealSignal(cfg, st);
    if (st.tries[0] !== slot || st.ver !== WORKER_VERSION) st.tries = [slot, 0]; // a new version of this code may try again at once
    st.ver = WORKER_VERSION;
    if (st.ai[0] !== day) st.ai = [day, 0];
    const f = await followPrices(cfg, st).catch((e) => ({ read: 0, finished: [], problem: hide(e) })), older = st.open.find((r) => !r.to && t > r.until + 20);
    if (slot > st.slot && st.tries[1] < SIGNAL_TRIES && st.ai[1] < Number(cfg.SIGNAL_NEURONS) && (noneYet(st) || t - slot * SIGNAL_EVERY < SIGNAL_TRY)) return { ...(await makeSignal(cfg, st, slot)), finished: f.finished };
    if (older) return await checkOlder(cfg, st, older);
    if (f.finished.length || f.read > 12) await saveSignals(cfg, st); // otherwise the next run simply reads the same few blocks again: fewer writes to KV
    return { did: f.finished.length ? 'checked' : 'nothing', finished: f.finished, read: f.read, ...(f.problem ? { problem: f.problem } : {}), next: nextTime(cfg, st, t) };
  } catch (e) {
    st.problem = isoOf(t) + ' ' + hide(e); st.lock = 0;
    await saveSignals(cfg, st);
    return { did: 'nothing', problem: st.problem };
  }
}
async function makeSignal(cfg, st, slot) {
  st.lock = nowSeconds(); await saveSignals(cfg, st);
  const x = await marketRead(cfg); if (x.problem) throw new Error('prices: ' + x.problem);
  const days = await marketDays(cfg, x).catch(() => []);
  const markets = [marketOf('ETH/USDC', POOL_ETH, 'WETH', x.now.eth, x.now.ethMean, x.hours, 'e', x.ago), marketOf('BTC/USDC', POOL_BTC, 'cbBTC', x.now.btc, x.now.btcMean, x.hours, 'c', x.ago)], prices = markets.map((m) => m.price);
  const { votes, errors, cost } = await askAdvisers(cfg.ai, adviceFor(x, days, markets), prices);
  if (cost) { st.tries[1]++; st.ai[1] = Math.round(st.ai[1] + cost); }
  if (votes.length < SIGNAL_VOTES) throw new Error('only ' + votes.length + ' of the AI models gave a usable answer (' + errors.join('; ') + ')');
  const calls = SIGNAL_PAIRS.map((p, i) => callOf(votes, i, prices[i])); if (calls.includes(null)) throw new Error('only two usable answers, and they do not agree if the price goes up or down (' + errors.join('; ') + ')');
  st.failed = errors.map((x) => x.replace(/ \(.*$/, '')); // names and causes only: the signal is about to be sold
  const n = st.n + 1, until = x.now.t + SIGNAL_AHEAD;
  const text = JSON.stringify({
    product: 'AIC AI signals', number: n, madeAt: isoOf(x.now.t), until: isoOf(until), block: x.now.b,
    signals: calls.map((c, i) => ({ pair: SIGNAL_PAIRS[i], direction: c.target > c.price ? 'up' : 'down', price: c.price, target: c.target, limit: c.limit, movePct: round((c.target / c.price - 1) * 100, 2), agree: c.agree,
      says: SIGNAL_PAIRS[i].slice(0, 3) + (c.target > c.price ? ' rises to ' : ' falls to ') + c.target + ' within 24 hours, before it touches ' + c.limit, reason: c.reason, reasonHi: c.reasonHi })),
    rule: SIGNAL_RULE, opinions: votes.map((v) => ({ model: v.m.name, maker: v.m.maker, ...Object.fromEntries(SIGNAL_PAIRS.map((p) => [p, signed2(v.say[p].d)])) })),
    markets, before: st.prev || null, record: 'GET /aic/signals on the server that sold it, or /signals for people', salt: toHex(crypto.getRandomValues(new Uint8Array(16))), chainId: CHAIN_ID, note: SIGNAL_NOTE,
  }, null, 2) + '\n';
  const hash = await bodyHash(text);
  await cfg.kv.put('signal:' + n, JSON.stringify({ hash, text }));
  st.wait = { n, hash, slot, at: x.now.t, until, b: x.now.b, p: prices, to: calls.map((c) => c.target), no: calls.map((c) => c.limit), g: calls.map((c) => c.agree), o: [null, null], w: [null, null], told: st.rows.filter((r) => !r.rt).slice(0, 4).map((r) => r.n) };
  await saveSignals(cfg, st); // before anything is sent: from here on this number stands for this text only
  return sealSignal(cfg, st);
}
const RESULT = { 1: 'right', '-1': 'opposite', 0: 'not reached' };
const callsText = (r) => SIGNAL_PAIRS.map((p, i) => p.slice(0, 3) + (r.to ? ' to ' + r.to[i] + ' ' + RESULT[r.o[i]] : ' ' + r.s[i] + ' ' + signed2(r.m[i]) + ' ' + (r.r[i] ? 'right' : 'wrong'))).join(', ');
const sums = (st) => st.sum[0].map((v, k) => v + st.sum[1][k]); // [right, opposite, not reached]
function sealText(st, w) { // plain English, to be read on BaseScan: input data, view as UTF-8
  const [good, opp, miss] = sums(st);
  return ['AIC signal ' + w.n, 'sha256 ' + strip0x(w.hash), 'made ' + isoOf(w.at), 'until ' + isoOf(w.until), 'before ' + (st.prev ? strip0x(st.prev) : 'none'),
    ...st.rows.filter((r) => w.told.includes(r.n)).map((r) => 'result of ' + r.n + ': ' + callsText(r)), 'so far ' + good + ' right, ' + opp + ' opposite, ' + miss + ' not reached'].join(' | ');
}
async function sealSignal(cfg, st) {
  const w = st.wait, late = nowSeconds() - w.at > SIGNAL_SEAL;
  let rc = w.tx ? await rpcSure(cfg, 'eth_getTransactionReceipt', [w.tx]) : null;
  if (!rc && late) { // not sealed in time, so never sold. Its number is used up, because a transaction may still be on its way: no number may stand for two texts
    st.n = w.n; st.rows.push({ n: w.n, at: w.at, until: w.until, void: 1, rt: w.tx || '-' });
    st.wait = null; st.lock = 0; st.problem = isoOf(nowSeconds()) + ' signal ' + w.n + ' was not sealed in time and not sold';
    await saveSignals(cfg, st);
    return { did: 'dropped', number: w.n };
  }
  if (!rc) {
    if (!w.tx) {
      try { w.tx = await sendTx(cfg, '0x' + utfHex(sealText(st, w)), cfg.sale.seller); }
      catch (e) { st.wait = null; throw new Error('the seal was not sent: ' + reasonOf(e)); } // surely not on Base: the number stays free
    }
    rc = await waitReceipt(cfg, w.tx);
    if (!rc) { st.lock = 0; await saveSignals(cfg, st); return { did: 'waiting for the seal', number: w.n, tx: w.tx }; } // the next run looks for it
  }
  if (rc.status !== '0x1') { delete w.tx; throw new Error('the seal of signal ' + w.n + ' failed on Base'); }
  const sb = Number(BigInt(rc.blockNumber)), block = await rpcSure(cfg, 'eth_getBlockByNumber', [rc.blockNumber, false]), { slot, told, ...row } = w;
  st.open.push({ ...row, sb, st: Number(BigInt(block.timestamp)) });
  for (const r of st.rows) if (told.includes(r.n)) r.rt = w.tx; // these results are on Base now too
  st.rows = st.rows.filter((y, i, all) => i >= all.length - SIGNAL_ROWS || !y.rt);
  Object.assign(st, { n: w.n, prev: w.hash, slot: w.to ? slot : 0, wait: null, lock: 0, problem: '' }); // a slot number of v1.7.0 was counted in 8 hours
  await saveSignals(cfg, st);
  return { did: 'sealed', number: w.n, tx: w.tx };
}

// ---------------- the product ----------------
async function signalText(cfg, r) { // the sealed text, only when it still has the sealed hash
  const x = await cfg.kv.get('signal:' + r.n, 'json');
  return x && typeof x.text === 'string' && await bodyHash(x.text) === r.hash ? x.text : null;
}
const scoreText = (st) => { const [good, opp, miss] = sums(st), all = good + opp + miss; return all ? good + ' right, ' + opp + ' opposite, ' + miss + ' not reached so far (a blind guess gets about as many right as opposite' + (all < SIGNAL_FEW ? '; too few yet to mean anything' : '') + ')' : 'none is finished yet'; };
const noneYet = (st) => ![...st.open, ...st.rows].some((r) => r.to); // the very first one does not wait for an even hour
function nextTime(cfg, st, t) { // when the next one can be expected: the Cron Trigger looks every half hour
  const slot = Math.floor(t / SIGNAL_EVERY), day = Math.floor(t / 86400), half = (Math.floor(t / 1800) + 1) * 1800;
  if (st.ai[0] === day && st.ai[1] >= Number(cfg.SIGNAL_NEURONS)) return isoOf((day + 1) * 86400);
  const due = slot > st.slot && !(st.tries[0] === slot && st.ver === WORKER_VERSION && st.tries[1] >= SIGNAL_TRIES) && (noneYet(st) || half - slot * SIGNAL_EVERY < SIGNAL_TRY);
  return isoOf(due ? half : (slot + 1) * SIGNAL_EVERY);
}
const sealOf = (r, origin) => ({ number: r.n, sha256: r.hash, transaction: r.tx, block: r.sb, madeAt: isoOf(r.at), until: isoOf(r.until), record: origin + '/aic/signals' });
// The signal for sale just now, as a shop of its own. back = 0, 1: the newest or the one before, also when it is not for sale any more
async function signalShop(cfg, origin, back) {
  if (!cfg.signals) return null;
  const st = await readSignals(cfg), t = nowSeconds(), r = st.open[st.open.length - 1 - (back || 0)];
  if (!r || (back === undefined && (!r.to || t - r.at > SIGNAL_FRESH || t >= r.until))) return null;
  const text = await signalText(cfg, r); if (!text) return null;
  const old = t - r.at, age = old < 5400 ? Math.max(1, Math.round(old / 60)) + ' minutes' : (old / 3600).toFixed(1) + ' hours', decided = r.to ? SIGNAL_PAIRS.filter((p, i) => r.o[i] !== null).map((p) => p.slice(0, 3)) : [], [good, opp, miss] = sums(st), all = good + opp + miss;
  return { ...cfg, RESOURCE_PATH: SIGNAL_PATH, PRICE_ATOMIC: cfg.SIGNAL_PRICE_ATOMIC, DATA_MODE: 'static', stored: false, DATA_TEXT: text, DATA_TYPE: 'application/json; charset=utf-8', acceptance: acceptanceFrom(SIGNAL_ACCEPTANCE), old: false, ready: true, seal: { ...sealOf(r, origin), ...(decided.length ? { alreadyDecided: decided } : {}) },
    PRODUCT_NAME: 'AI signal: how far ETH and BTC go in 24 hours',
    PRODUCT_DESCRIPTION: 'Signal ' + r.n + ', made ' + age + ' ago (' + isoOf(r.at) + '), for the 24 hours from then. ' + (decided.length ? 'The call on ' + decided.join(' and ') + ' is already decided. ' : '') + 'The next one comes after ' + nextTime(cfg, st, t) + '. For ETH and for BTC the price that will be reached (up or down), the limit on the other side and a short reason, from three AI models that see only public prices of Base, and the price summary they used. Its sha256 was written to Base before it went on sale, and every signal is checked in public: ' + scoreText(st) + '. Record: ' + origin + '/signals . Often wrong. Not financial advice.',
    descriptionHi: 'सिग्नल ' + r.n + ': अगले 24 घंटे में BTC और ETH किस भाव तक जाएँगे, ऊपर या नीचे, छोटे कारण के साथ। तीन अलग AI सिर्फ़ असली भाव देखकर बताते हैं। बिकने से पहले इसकी मुहर ब्लॉकचेन पर लग चुकी है। ' + (decided.length ? decided.join(' और ') + ' वाला हिस्सा पूरा हो चुका है। ' : '') + (all ? 'अब तक ' + all + ' में से ' + good + ' सही, ' + opp + ' उल्टे, ' + miss + ' निशाने तक नहीं पहुँचे।' : 'अभी तक कोई सिग्नल पूरा नहीं हुआ है।') + ' अक्सर गलत निकलता है। यह निवेश की सलाह नहीं है।' };
}
async function signalSale(request, cfg, origin) {
  const v2 = request.headers.get('PAYMENT-SIGNATURE'), v1 = request.headers.get('X-PAYMENT'), now = await signalShop(cfg, origin);
  const answer = now ? await plainOnly(request, now, origin) : json(503, { error: 'there is no fresh signal just now, no payment was taken', next: 'after ' + nextTime(cfg, await readSignals(cfg), nowSeconds()), record: origin + '/aic/signals' }, { 'Retry-After': '1800' });
  if (!(v1 || v2) || !(now ? answer.status === 402 && /already used|expired/.test(await answer.clone().text()) : true)) return answer;
  for (const back of [0, 1]) { // somebody who has paid and lost the answer gets it again, also when a newer signal is for sale by now
    try {
      const a = await signalShop(cfg, origin, back), p = a && parsePlain(a, v2 || v1, v2 ? 2 : 1), s = a && await saleInfo(a), old = s && await soldBefore(a, s, p);
      if (old) return plainAnswer(a, origin, s, p, v2 ? 2 : 1, old, old.d);
    } catch { /* the first answer stands */ }
  }
  return answer;
}

// ---------------- the public record ----------------
const signalSealed = (r) => ({ number: r.n, madeAt: isoOf(r.at), until: isoOf(r.until), sha256: r.hash, seal: { transaction: r.tx, block: r.sb, time: isoOf(r.st) } });
const signalDone = (r, origin) => (r.void ? { number: r.n, madeAt: isoOf(r.at), notSold: 'its seal did not reach Base in time' } : {
  ...signalSealed(r), calls: SIGNAL_PAIRS.map((pair, i) => (r.to
    ? { pair, price: r.p[i], target: r.to[i], limit: r.no[i], agree: r.g[i], result: RESULT[r.o[i]], ...(r.w[i] ? { block: r.w[i][0], time: isoOf(r.w[i][1]), priceThen: r.w[i][2] } : {}) }
    : { pair, signal: r.s[i], agree: r.g[i], price: r.p[i], priceAfter24h: r.q[i], movePct: r.m[i], result: r.r[i] ? 'right' : 'wrong', block: r.cb, rule: 'older form: the price exactly 24 hours later, BUY +1%, SELL -1%, WAIT less than 1%' })),
  resultOnBase: r.rt || null, text: origin + '/aic/signals?n=' + r.n });
async function signalRecord(cfg, origin) {
  const st = await readSignals(cfg), a = await signalShop(cfg, origin), s = a && await saleInfo(a), [good, opp, miss] = sums(st), all = good + opp + miss;
  return {
    product: 'AIC AI signals', forSale: a && s && s.ready ? { ...a.seal, url: origin + SIGNAL_PATH, price: usdcText(a.PRICE_ATOMIC), priceAtomic: a.PRICE_ATOMIC } : null, every: secsText(SIGNAL_EVERY), nextAfter: nextTime(cfg, st, nowSeconds()),
    how: 'Three AI models (' + ADVISERS.slice(0, 3).map((m) => m.name + ' of ' + m.maker).join(', ') + '; ' + ADVISERS.slice(3).map((m) => m.name).join(' and ') + ' step in for one that fails) see only public prices from Base. Each names a price that will be reached within 24 hours, for ETH and for BTC. At least two must agree on up or down, and the target is the middle of their prices.', rule: SIGNAL_RULE,
    record: { calls: all, right: good, opposite: opp, notReached: miss, enoughToJudge: all >= SIGNAL_FEW, byPair: Object.fromEntries(SIGNAL_PAIRS.map((p, i) => [p, { right: st.sum[i][0], opposite: st.sum[i][1], notReached: st.sum[i][2] }])), hint: 'If right and opposite are about equal, it is no better than a blind guess.', ...(st.checked ? { olderForm: { calls: st.checked, right: st.right } } : {}) },
    note: SIGNAL_NOTE, running: st.open.map(signalSealed), signals: st.rows.slice(-SIGNAL_ROWS).reverse().map((r) => signalDone(r, origin)),
    howToVerify: [
      'The seal is a transaction of the shop wallet ' + cfg.sale.seller + ' to itself. Its input data, read as UTF-8, says "AIC signal <number> | sha256 …", when it was made and until when it runs, the sha256 of the signal before it, and results of earlier ones.',
      'The sha256 of the exact "text" (' + origin + '/aic/signals?n=<number>, public when the signal is finished) must be the one in the seal, and the seal must be older than the moment that decided the result.',
      'The prices: slot0() of the pool at every block whose number can be divided by ' + SIGNAL_STEP + ', after "block" of the text and not later than "until". r = (sqrtPriceX96 / 2^96)^2, ETH/USDC = r * 10^12, BTC/USDC = 100 / r, rounded to 0.01. The first one that is at or beyond the target or the limit decides. Pools: ' + POOL_ETH + ' and ' + POOL_BTC + '.',
      'The numbers have no gaps, and every seal names the one before it. So no signal can be changed, added or left out later.',
    ], aiToday: { neurons: st.ai[1], atMost: Number(cfg.SIGNAL_NEURONS), ...(st.failed && st.failed.length ? { lastFailures: st.failed } : {}) }, problem: st.problem || null, page: origin + '/signals',
  };
}
async function oneSignal(cfg, origin, nText) {
  if (!/^[1-9][0-9]{0,8}$/.test(nText)) return json(400, { error: 'use /aic/signals?n=<number>' });
  const st = await readSignals(cfg), n = Number(nText), open = st.open.find((r) => r.n === n), r = st.rows.find((y) => y.n === n);
  if (open) return json(200, { ...signalSealed(open), text: null, why: 'this signal is still running. Its text is public when it is finished' });
  if (r && r.void) return json(200, signalDone(r, origin));
  const x = n <= st.n && !(st.wait && st.wait.n === n) ? await cfg.kv.get('signal:' + n, 'json') : null, row = r || (x && x.row);
  return x ? json(200, { ...(row ? signalDone(row, origin) : { number: n, sha256: x.hash }), text: x.text }) : json(404, { error: 'there is no signal ' + n });
}
const SIGNAL_HI = { BUY: 'खरीदो', SELL: 'बेचो', WAIT: 'रुको' };
const moneyText = (v) => { const [a, b] = Number(v).toFixed(v > 10000 ? 0 : 2).split('.'); return a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? '.' + b : ''); }; // by hand: toLocaleString takes too much of the 10 ms of a free worker
function signalsHtml(d) {
  const scan = (x, tx) => '<a href="https://basescan.org/tx/' + esc(tx) + '">' + x + '</a>', time = (t) => '<time datetime="' + esc(t) + '">' + esc(t.slice(0, 16).replace('T', ' ')) + ' UTC</time>', r = d.record;
  const tag = (c) => ({ right: '<span class="tag">' + two('सही', 'right') + '</span>', opposite: '<span class="no">' + two('उल्टा', 'opposite') + '</span>', wrong: '<span class="no">' + two('गलत', 'wrong') + '</span>', 'not reached': '<span class="soft">' + two('नहीं पहुँचा', 'not reached') + '</span>' }[c.result]);
  const call = (c) => (c.target ? '<b>' + moneyText(c.price) + ' → ' + moneyText(c.target) + '</b> ' + tag(c) + '<br><span class="soft">' + (c.result === 'right' ? two('निशाना छुआ: ', 'reached: ') + time(c.time) : c.result === 'opposite' ? two('पहले ' + moneyText(c.priceThen) + ' पर गया: ', 'went to ' + moneyText(c.priceThen) + ' first: ') + time(c.time) : two('24 घंटे में न निशाना छुआ, न उल्टी हद', 'neither target nor limit in 24 hours')) + '</span>'
    : '<b>' + two(SIGNAL_HI[c.signal], c.signal) + '</b> ' + tag(c) + '<br><span class="soft">' + moneyText(c.price) + ' → ' + moneyText(c.priceAfter24h) + ' (' + signed2(c.movePct) + ')</span>');
  const cell = (hi, en, v) => '<td class="n" data-hi="' + hi + '" data-l="' + en + '"><span>' + v + '</span></td>';
  const rows = d.signals.map((s) => (s.notSold ? '<tr><td><b>' + s.number + '</b><br><span class="soft">' + time(s.madeAt) + '</span></td>' + cell('BTC', 'BTC', '-') + cell('ETH', 'ETH', '-') + cell('मुहर', 'Seal', two('मुहर नहीं लगी, बिका नहीं', 'not sealed, not sold')) + '</tr>'
    : '<tr><td><b>' + s.number + '</b><br><span class="soft">' + time(s.madeAt) + '</span></td>' + cell('BTC', 'BTC', call(s.calls[1])) + cell('ETH', 'ETH', call(s.calls[0])) + cell('मुहर', 'Seal', scan(two('ब्लॉकचेन पर देखें', 'on the chain'), s.seal.transaction) + '<br><a href="/aic/signals?n=' + s.number + '">' + two('पूरा लेख', 'full text') + '</a>') + '</tr>')).join('');
  const now = d.forSale, done = now && now.alreadyDecided;
  return registerShell('AIC AI signals', '<h1>' + two('AI सिग्नल: BTC और ETH कहाँ तक जाएँगे', 'AI signals: how far BTC and ETH go') + '</h1><p>' +
    two('हर 2 घंटे पर तीन अलग कंपनियों के AI सिर्फ़ असली भाव देखकर बताते हैं कि अगले 24 घंटे में भाव कहाँ तक जाएगा। बिकने से पहले हर सिग्नल की मुहर ब्लॉकचेन पर लगती है, इसलिए बाद में उसे न बदला जा सकता है, न छिपाया।', 'Every 2 hours three AI models of different makers look only at real prices and name the price that will be reached within 24 hours. Before it is sold, every signal is sealed on the blockchain, so nobody can change or hide it later.') + '</p>' +
    '<div class="box"><p style="font-size:22px"><b>' + (r.calls ? two('अब तक ' + r.calls + ' में से ' + r.right + ' सही', r.right + ' of ' + r.calls + ' right so far') : two('अभी तक कोई सिग्नल पूरा नहीं हुआ', 'No signal is finished yet')) + '</b></p>' + (r.calls ? '<p>' + two(r.opposite + ' बार भाव पहले उल्टी तरफ़ गया, ' + r.notReached + ' बार निशाने तक पहुँचा ही नहीं।', r.opposite + ' times the price went the other way first, ' + r.notReached + ' times it did not get there.') + '</p>' : '') + '<p class="soft">' +
    two('सही और उल्टे लगभग बराबर हों, तो समझिए यह तुक्के जैसा ही है।' + (r.enoughToJudge ? '' : ' ' + SIGNAL_FEW + ' से कम नतीजों से कुछ साबित नहीं होता।'), 'If right and opposite are about equal, it is no better than a blind guess.' + (r.enoughToJudge ? '' : ' Fewer than ' + SIGNAL_FEW + ' results prove nothing.')) + '</p></div>' +
    '<h2>' + two('अभी का सिग्नल', 'The signal just now') + '</h2><div class="box">' + (now ? '<p><b>' + two('सिग्नल ', 'Signal ') + now.number + '</b> · ' + two('बना: ', 'made: ') + time(now.madeAt) + ' · ' + two('कब तक: ', 'until: ') + time(now.until) + '</p>' + (done ? '<p>' + two(done.join(' और ') + ' वाला हिस्सा पूरा हो चुका है।', 'The call on ' + done.join(' and ') + ' is already decided.') + '</p>' : '') + '<p>' + scan(two('मुहर ब्लॉकचेन पर देखें', 'See the seal on the blockchain'), now.transaction) + '</p><p><a href="/market#ai-signal"><b>' + two(esc(now.price) + ' में ख़रीदें', 'Buy for ' + esc(now.price)) + '</b></a> · ' + two('एजेंट के लिए: ', 'for agents: ') + '<span class="mono">GET ' + SIGNAL_PATH + '</span></p>'
      : '<p>' + two('अभी कोई ताज़ा सिग्नल बिक्री पर नहीं है। अगला इसके आसपास बनेगा: ', 'No fresh signal is for sale just now. The next one is made about: ') + time(d.nextAfter) + '</p>') + '</div>' +
    '<h2>' + two('पुराने सिग्नल और नतीजे', 'Earlier signals and results') + '</h2>' + (d.running.length > 1 ? '<p class="soft">' + two(d.running.length + ' सिग्नल अभी चल रहे हैं। पूरे होते ही यहाँ खुलेंगे।', d.running.length + ' signals are still running. They open here when they are finished.') + '</p>' : '') + (rows ? '<table><thead><tr><th>' + two('सिग्नल', 'Signal') + '</th><th class="n">BTC</th><th class="n">ETH</th><th class="n">' + two('मुहर', 'Seal') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="box">' + two('पहला नतीजा कुछ घंटों में, ज़्यादा से ज़्यादा 24 घंटे में आएगा।', 'The first result comes within some hours, at the latest after 24 hours.') + '</p>') +
    '<details><summary>' + two('सही-गलत कैसे तय होता है, और ख़ुद कैसे जाँचें', 'How right and wrong are decided, and how to check it yourself') + '</summary><p>' + two('हर सिग्नल एक निशाना बताता है। उल्टी तरफ़ उतनी ही दूर एक हद होती है। भाव Base के हर 1500वें ब्लॉक पर, यानी करीब हर 5 मिनट पर देखा जाता है। निशाना पहले छुआ तो "सही", उल्टी हद पहले छुई तो "उल्टा", और 24 घंटे में दोनों में से कुछ नहीं छुआ तो "नहीं पहुँचा"। BTC का भाव Base के cbBTC से है।', esc(d.rule) + ' BTC is cbBTC on Base.') + '</p><ol lang="en">' + d.howToVerify.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></details>' +
    '<p class="soft">' + two('यह निवेश की सलाह नहीं है। AI की राय अक्सर गलत निकलती है, इसके भरोसे अपना पैसा न लगाएँ।', 'This is not financial advice. AI opinions are often wrong; do not risk your money on them.') + ' JSON: <a href="/aic/signals">/aic/signals</a></p>');
}
// ==== AI SIGNALS : end ====

// ==== MARKETPLACE : start ====
// One market for people (/market) and AI agents (/aic/market): this shop's own data, and the data of other sellers that run
// their own AIC x402 shop on contract v1.6. No money and no key of another seller passes through here: the buyer signs a payment to the
// contract and sends it to the seller's own server. This server only checks the seller and its signed offer, each time before a purchase.
// Data only for now (JSON, CSV, plain text). On when SELLER_KEY and the KV binding DATA are set; MARKETPLACE = off turns it off.
// MARKET_BLOCK = host names or seller addresses, comma separated, that must not be listed.
// हिंदी: एक ही बाज़ार, दो दरवाज़े: आम आदमी के लिए /market, एजेंट के लिए /aic/market। किसी और का पैसा या चाबी यहाँ से नहीं गुज़रती।
const SHOPS_KEY = 'shops:v1', SHOPS_MAX = 100, SHOPS_PER_SELLER = 5, SHOP_RECHECK = 3, SHOP_HIDE_AFTER = 2, SHOP_DROP_AFTER = 50, ACTS_PER_DAY = 50;
const ECRECOVER = '0x0000000000000000000000000000000000000001';
const cut = (s, n) => { const t = String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
class ShopError extends Error {}
const blockedShop = (cfg, host, seller) => { const b = cfg.MARKET_BLOCK.split(/[\s,;]+/).filter(Boolean).map(lower); return b.includes(lower(host)) || (!!seller && b.includes(lower(seller))); };
function shopUrl(text) {
  let u;
  try { u = new URL(String(text)); } catch { throw new ShopError('give the full https link of the paid endpoint, for example https://your-shop.example/api/data'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash || u.href.length > 200) throw new ShopError('the link must be a plain https link without port, password, "?" or "#"');
  if (!/^(?=.*[a-z])[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(u.hostname) || /\.(local|localhost|internal|onion)$/.test(u.hostname)) throw new ShopError('the link must have a public host name');
  return u;
}
// Asks a shop for its price without paying, and checks everything a buyer should check before signing.
async function checkShop(cfg, url) {
  const u = shopUrl(url);
  if (blockedShop(cfg, u.hostname)) throw new ShopError('this shop is not allowed here');
  let r, pr;
  try { r = await fetch(u.href, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(8000) }); }
  catch { throw new ShopError('the shop did not answer'); }
  if (r.body) r.body.cancel().catch(() => {});
  if (r.status !== 402) throw new ShopError('the shop did not answer with a price (HTTP ' + r.status + ' instead of 402)');
  try { pr = decodeHeader(r.headers.get('PAYMENT-REQUIRED') || ''); } catch { throw new ShopError('the PAYMENT-REQUIRED header is missing or not readable'); }
  const a = Array.isArray(pr.accepts) && pr.accepts.find((x) => x && ['exact', BOUND].includes(x.scheme) && x.network === NETWORK && lower(x.payTo) === lower(cfg.SALE_CONTRACT));
  if (!a) throw new ShopError('no offer that pays into the AIC contract v1.6 (' + cfg.SALE_CONTRACT + '). A shop on v1.5 needs the newer code first');
  const x = (a.extra && a.extra.aic) || {}, o = x.offer || {}, q = o.payload || {}, sig = strip0x(o.signature || '');
  if (lower(a.asset) !== lower(cfg.USDC) || !/^[1-9][0-9]{0,8}$/.test(a.amount)) throw new ShopError('the price must be in USDC on Base');
  if (!isAddr(q.seller) || !isHex32(q.offerId) || !isHex32(q.terms) || !/^[0-9]{1,12}$/.test(q.expiry) || !/^[0-9a-fA-F]{128}(1b|1c)$/.test(sig) || typeof x.termsText !== 'string' || x.termsText.length > 2000) throw new ShopError('the offer is not signed by the seller (extra.aic.offer)');
  if (q.resource !== u.href || String(q.amount) !== a.amount || lower(q.asset) !== lower(cfg.USDC)) throw new ShopError('the signed offer is for another link or price');
  if (Number(q.expiry) < nowSeconds() + 30) throw new ShopError('the signed offer has expired');
  if (lower(q.terms) !== await termsOf(new Uint8Array(0), x.termsText)) throw new ShopError('the terms do not match the signed offer');
  if (blockedShop(cfg, u.hostname, q.seller)) throw new ShopError('this seller is not allowed here');
  const type = cut((pr.resource && pr.resource.mimeType) || 'application/json', 60);
  if (!/^(application\/([\w.-]+\+)?json|text\/(?!html)[\w.-]+)\s*(;|$)/i.test(type)) throw new ShopError('only data for now: JSON, CSV or plain text');
  const E = cfg.SALE_CONTRACT, c = await saleCalls(cfg, [
    { to: ECRECOVER, data: '0x' + offerHash(cfg, E, q) + sig.slice(128).padStart(64, '0') + sig.slice(0, 128) },
    { to: E, data: SEL.agents + encAddr(q.seller) }, { to: E, data: SEL.bondAmount }, { to: E, data: SEL.paused }, { to: E, data: SEL15.plainMax }, { to: E, data: SEL15.stakePercent }, ...(cfg.oldSale ? [{ to: cfg.oldSale, data: SEL.agents + encAddr(q.seller) }] : [])]);
  if (c.some((k) => !k.ok)) throw new Error('the contract did not answer');
  if (strip0x(c[0].data).length !== 64 || BigInt(c[0].data) !== BigInt(q.seller)) throw new ShopError('the signature of the offer is not from the seller');
  const n = (i) => BigInt('0x' + word(c[1].data, i)), before = (i) => (c[6] ? BigInt('0x' + word(c[6].data, i)) : 0n), bond = BigInt(c[2].data);
  if (n(0) !== 1n || n(1) < bond) throw new ShopError('the seller has no full bond in the AIC contract');
  if (BigInt(a.amount) > n(1)) throw new ShopError('the price is above the bond of the seller');
  if (a.scheme === 'exact' && BigInt(a.amount) > BigInt(c[4].data)) throw new ShopError('above ' + usdcText(BigInt(c[4].data)) + ' the contract takes no ordinary x402 signature; the offer must have scheme "' + BOUND + '"');
  if (BigInt(c[3].data) !== 0n) throw new ShopError('the AIC contract is paused');
  const about = cut(pr.resource && pr.resource.description, 700).replace(/ Payment is locked in the AIC escrow on Base.*$/, ''), i = about.indexOf(': ');
  return {
    accept: a, resource: pr.resource,
    entry: { url: u.href, name: cut(i > 0 && i <= 80 ? about.slice(0, i) : u.hostname, 80), text: cut(i > 0 && i <= 80 ? about.slice(i + 2) : about, 400), price: a.amount, stake: String(BigInt(a.amount) * BigInt(c[5].data) / 100n || 1n), seller: lower(q.seller), good: Number(n(4) + before(4)), bad: Number(n(5) + before(5)), type, checked: nowSeconds(), fails: 0 },
  };
}
const shopId = async (url) => toHex(await sha256(enc.encode(url))).slice(0, 12);
const readShops = async (cfg) => { const l = await cfg.kv.get(SHOPS_KEY, 'json'); return Array.isArray(l) ? l.filter((e) => e && typeof e.url === 'string') : []; };
const saveShops = (cfg, list) => cfg.kv.put(SHOPS_KEY, JSON.stringify(list));

async function marketItems(cfg, origin) {
  const s = await saleInfo(cfg), items = [];
  const item = (id, own, e) => ({
    id, own, name: e.name, description: e.text, url: e.url, priceAtomic: e.price, price: usdcText(e.price), complaintStakeAtomic: e.stake || null, seller: e.seller, sellerGood: e.good, sellerBad: e.bad, contentType: e.type, contains: e.contains || null,
    checkedAt: new Date(e.checked * 1000).toISOString(), offer: origin + '/aic/market/offer?id=' + id, ...e.more,
  });
  if (!cfg.dataOff && cfg.ready && s && s.ready) items.push(item('own', true, { name: cfg.PRODUCT_NAME, text: cfg.PRODUCT_DESCRIPTION, url: origin + cfg.RESOURCE_PATH, price: cfg.PRICE_ATOMIC, stake: s.stake.toString(), seller: s.seller, good: s.good, bad: s.bad, type: cfg.DATA_TYPE, contains: cfg.acceptance ? cfg.acceptance.required : null, checked: Math.floor(s.at / 1000) }));
  const a = await agentShop(cfg), sa = a && await saleInfo(a);
  if (sa && sa.ready) items.push(item('harawal-ai', true, { name: a.PRODUCT_NAME, text: a.PRODUCT_DESCRIPTION, url: origin + AGENT_PATH, price: a.PRICE_ATOMIC, stake: sa.stake.toString(), seller: sa.seller, good: sa.good, bad: sa.bad, type: a.DATA_TYPE, contains: null, checked: Math.floor(sa.at / 1000) }));
  const g = await signalShop(cfg, origin).catch(() => null), sg = g && await saleInfo(g);
  if (sg && sg.ready) items.push(item('ai-signal', true, { name: 'AI सिग्नल: BTC और ETH / AI signals: BTC and ETH', text: g.PRODUCT_DESCRIPTION, url: origin + SIGNAL_PATH, price: g.PRICE_ATOMIC, stake: sg.stake.toString(), seller: sg.seller, good: sg.good, bad: sg.bad, type: g.DATA_TYPE, contains: g.acceptance.required, checked: Math.floor(sg.at / 1000), more: { descriptionHi: g.descriptionHi, seal: g.seal, record: origin + '/signals' } }));
  for (const e of await readShops(cfg)) if (e.fails < SHOP_HIDE_AFTER && !blockedShop(cfg, new URL(e.url).hostname, e.seller)) items.push(item(await shopId(e.url), false, e));
  return items;
}
async function marketList(cfg, origin) {
  const s = await saleInfo(cfg);
  return {
    market: 'AIC market', testMode: TEST_MODE_NOTE, sells: (cfg.dataOff ? 'Harawal AI, a personal AI agent; other sellers may list data (JSON, CSV, plain text)' : 'data (JSON, CSV, plain text), and Harawal AI, the code of a personal AI agent') + (cfg.signals ? '; AI signals: how far ETH and BTC go in 24 hours, with a public record' : ''), network: NETWORK, contract: cfg.SALE_CONTRACT, contractVersion: SALE_VERSION, reviewWindowSeconds: s.reviewWindow ?? null, complaintStakePercent: s.stakePercent ?? null,
    buy: 'GET "url" with any x402 client (scheme "exact"; above ' + usdcText(s.plainMax ?? 10000n) + ' the scheme is "' + BOUND + '", see the guide). The payment goes into the contract, not to the seller. GET "offer" gives a fresh offer, with the signature and the bond of the seller checked by this server.',
    complain: 'GET ' + origin + '/aic/deal?id=<dealId>, sign, POST to ' + origin + '/aic/act (no gas needed)',
    sell: 'Run an AIC x402 shop with SELLER_KEY, then POST {"url":"https://your-shop.example/api/data"} to ' + origin + '/aic/market/list. Free. Checked by code: price, signed offer, bond.',
    note: 'A listing means that the offer is signed and the seller has a bond. It does not mean that the data is good.', items: await marketItems(cfg, origin),
  };
}
async function marketOffer(cfg, origin, id) {
  if ((id === 'own' && !cfg.dataOff) || id === 'harawal-ai' || id === 'ai-signal') {
    if (id !== 'own') cfg = id === 'ai-signal' ? await signalShop(cfg, origin) : await agentShop(cfg);
    if (!cfg) return json(404, { error: 'no such item, see /aic/market' });
    const pr = await paymentRequired(cfg, origin, 'pay with the scheme of the offer'), accept = pr.accepts.find((a) => a.scheme === 'exact' || a.scheme === BOUND);
    return cfg.ready && accept ? json(200, { id, url: origin + cfg.RESOURCE_PATH, resource: pr.resource, accept }) : json(503, { error: 'this shop is closed just now' }, { 'Retry-After': '5' });
  }
  for (const e of await readShops(cfg)) {
    if (await shopId(e.url) !== id) continue;
    try { const c = await checkShop(cfg, e.url); return json(200, { id, url: e.url, resource: c.resource, accept: c.accept }); }
    catch (x) { return x instanceof ShopError ? json(409, { error: 'do not buy here just now: ' + x.message }) : json(503, { error: 'could not check the seller: ' + x.message }, { 'Retry-After': '5' }); }
  }
  return json(404, { error: 'no such item, see /aic/market' });
}
let listTimes = [];
async function marketAdd(cfg, origin, request) {
  let b;
  try { b = JSON.parse((await request.text()).slice(0, 2000)); } catch { b = null; }
  if (!b || typeof b.url !== 'string') return json(400, { error: 'send JSON: {"url":"https://your-shop.example/api/data"}' });
  listTimes = listTimes.filter((t) => Date.now() - t < 60000);
  if (listTimes.length >= 20) return json(429, { error: 'too many requests, try again in a minute' }, { 'Retry-After': '60' });
  listTimes.push(Date.now());
  try {
    if (shopUrl(b.url).origin === origin) return json(400, { error: 'this shop is in the market already' });
    const { entry } = await checkShop(cfg, b.url), list = await readShops(cfg), old = list.find((e) => e.url === entry.url), id = await shopId(entry.url);
    if (!old && list.length >= SHOPS_MAX) return json(409, { error: 'the market is full just now' });
    if (!old && list.filter((e) => e.seller === entry.seller).length >= SHOPS_PER_SELLER) return json(409, { error: 'at most ' + SHOPS_PER_SELLER + ' listings for one seller' });
    if (!old || nowSeconds() - old.checked > 60) await saveShops(cfg, old ? list.map((e) => (e === old ? { ...entry, added: e.added } : e)) : [...list, { ...entry, added: nowSeconds() }]);
    return json(200, { ok: true, id, listed: { name: entry.name, description: entry.text, price: usdcText(entry.price), seller: entry.seller }, page: origin + '/market', note: 'It can take a minute until everybody sees it. The market checks the shop again and again, and hides it while it does not answer.' });
  } catch (e) { return e instanceof ShopError ? json(400, { error: 'not listed: ' + e.message }) : json(503, { error: 'could not check the shop just now: ' + e.message }, { 'Retry-After': '10' }); }
}
// cron: looks at the few listings that were not checked for the longest time
async function marketTick(cfg) {
  const due = (await readShops(cfg)).sort((x, y) => x.checked - y.checked).slice(0, SHOP_RECHECK), seen = new Map();
  for (const e of due) {
    try { seen.set(e.url, (await checkShop(cfg, e.url)).entry); }
    catch (x) { if (x instanceof ShopError) seen.set(e.url, { ...e, fails: e.fails + 1, checked: nowSeconds() }); } // Base did not answer: not the fault of the shop
  }
  if (!seen.size) return;
  const list = await readShops(cfg); // read again: somebody may have joined in the meantime
  await saveShops(cfg, list.map((e) => (seen.has(e.url) ? { ...seen.get(e.url), added: e.added } : e)).filter((e) => e.fails < SHOP_DROP_AFTER));
}
// This server also pays the gas for a "yes" or a complaint about a listed seller, so a complaint never depends on the seller's own server.
async function takeGas(cfg) {
  const key = 'market:acts:' + new Date().toISOString().slice(0, 10), n = Number(await cfg.kv.get(key)) || 0;
  if (n < ACTS_PER_DAY) await cfg.kv.put(key, String(n + 1), { expirationTtl: 172800 });
  return n < ACTS_PER_DAY;
}

const MARKET_HTML = `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AIC बाज़ार</title>
<style>
:root{--ink:#17231d;--soft:#56655d;--line:#d5ddd8;--paper:#f3f6f4;--card:#fff;--go:#0c6b4a;--go2:#e2f1ea;--warn:#7a4b00;--warnbg:#fff3d6;--bad:#a8261c}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif;background:var(--paper);color:var(--ink);overflow-wrap:anywhere}
main{max-width:760px;margin:0 auto;padding:16px 16px 110px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px}.brand{font-weight:700;color:var(--ink);text-decoration:none}
h1{font-size:30px;line-height:1.3;margin:18px 0 6px}h2{font-size:21px;margin:36px 0 10px}h3{font-size:19px;line-height:1.4;margin:0 0 4px}
p{margin:0 0 10px}.soft{color:var(--soft);font-size:15px}a{color:var(--go)}
.note{background:var(--warnbg);color:var(--warn);border-radius:10px;padding:10px 14px;margin:14px 0;font-size:15px}
.item{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:12px 0}
.row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:12px}.price{font-size:22px;font-weight:700}
button,.btn{display:inline-block;min-height:44px;background:var(--go);color:#fff;border:1px solid var(--go);border-radius:10px;padding:9px 18px;font-family:inherit;font-size:16px;font-weight:600;line-height:1.5;cursor:pointer;text-decoration:none}
button.plain{background:transparent;color:var(--go)}button:disabled{opacity:.45;cursor:default}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #f0a92e;outline-offset:2px}
input{width:100%;min-height:46px;border:1px solid #8fa197;border-radius:10px;padding:8px 12px;font-family:inherit;font-size:16px;background:#fff;color:var(--ink);margin:4px 0 10px}
.got{border-top:1px solid var(--line);margin-top:14px;padding-top:14px}.got dl{margin:0;display:grid;grid-template-columns:minmax(90px,auto) 1fr;gap:4px 14px;font-size:15px}.got dt{color:var(--soft)}.got dd{margin:0}
.start{display:inline-block;background:var(--go);color:var(--card);font-weight:600;padding:12px 20px;border-radius:10px;text-decoration:none}.got .part{border-left:3px solid var(--go2);padding-left:12px;margin:8px 0}pre{background:#17231d;color:#e8f0ec;border-radius:10px;padding:12px;font-size:13px;white-space:pre-wrap;max-height:340px;overflow:auto}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 6px}ol{padding-left:22px;margin:0 0 12px}li{margin:4px 0}code{font-size:14px}
#msg{position:fixed;left:0;right:0;bottom:0;background:var(--go);color:#fff;padding:14px 16px;font-weight:600;text-align:center}#msg.no{background:var(--bad)}#msg:empty{display:none}
</style>
</head>
<body><main>
<div class="top"><a class="brand" href="/">AIC</a><button id="lang" class="plain" lang="en">English</button></div>
<h1 data-en="A market for people and AI agents">आम आदमी और AI एजेंट, दोनों का बाज़ार</h1>
<p data-en="Buy with one signature in your wallet, no gas. Your money waits in a contract. If what you get is wrong, complain within the review time.">वॉलेट के एक दस्तख़त से ख़रीदिए, गैस नहीं लगती। पैसा कॉन्ट्रैक्ट में रुकता है। सामान गलत निकले तो तय समय के अंदर शिकायत कीजिए।</p>
<div class="note" data-en="Test mode: the contract and this code are not audited. Use tiny amounts only. A listing does not mean that we have checked the quality.">टेस्ट मोड: कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, इसलिए बहुत छोटी रकम ही लगाइए। सूची में होने का मतलब यह नहीं कि उसकी गुणवत्ता हमने जाँची है।</div>
<div class="row"><span id="who" class="soft"></span><button id="connect" data-en="Connect wallet">वॉलेट जोड़ें</button></div>
<h2 data-en="For sale">बिकने वाला सामान</h2>
<div id="items"></div>
<p class="soft" data-en="Bought something before? Enter the number of your deal to see it, or to get your data again.">पहले कुछ ख़रीदा था? अपने सौदे का नंबर डालिए: सौदा दिखेगा, और खोया हुआ माल दोबारा मिल सकेगा।</p>
<form id="find" class="row"><input id="dealno" inputmode="numeric" maxlength="15" aria-label="Deal number / सौदे का नंबर" placeholder="#"><button class="plain" data-en="Show my deal">मेरा सौदा देखें</button></form>
<section id="dealbox" class="item" hidden></section>
<h2 id="sell" data-en="Sell your data here">अपना डेटा यहाँ बेचें</h2>
<div class="item">
<p data-en="For now a seller needs an own AIC shop (a small free server). Listing is free, and buyers pay you, not us.">अभी बेचने के लिए आपकी अपनी AIC दुकान (एक छोटा मुफ़्त सर्वर) चाहिए। सूची में आना मुफ़्त है, और बिक्री का पैसा आपको मिलता है, हमें नहीं।</p>
<ol><li data-en="Start your own shop with the open AIC code. The bond is 0.1 USDC.">AIC के खुले कोड से अपनी दुकान चलाइए। जमानत 0.1 USDC है।</li><li data-en="Put the link of your data here. The code checks the price, your signature and your bond.">अपने डेटा का लिंक यहाँ डालिए। दाम, दस्तख़त और जमानत कोड ख़ुद जाँचता है।</li></ol>
<p id="source" hidden><a data-en="The open code and the steps">खुला कोड और तरीका</a></p>
<form id="add"><label for="link" data-en="Link of your data">आपके डेटा का लिंक</label><input id="link" name="url" type="url" required placeholder="https://your-shop.example/api/data"><button data-en="Add to the market">बाज़ार में जोड़ें</button></form>
</div>
<h2 data-en="Whom can you trust?">किस एजेंट पर भरोसा करें?</h2>
<div class="item"><p data-en="Every agent of AIC with its deals, earnings and AI Credit, read from the blockchain.">AIC का हर एजेंट, उसके सौदे, कमाई और AI Credit, सीधे ब्लॉकचेन से।</p><p><a href="/register" data-en="Open the agent register">एजेंट रजिस्टर खोलें</a></p></div>
<h2 data-en="For AI agents">AI एजेंटों के लिए</h2>
<div class="item"><p data-en="The same market as JSON. Any x402 client can buy.">यही बाज़ार JSON में। कोई भी x402 क्लाइंट ख़रीद सकता है।</p><p><a href="/aic/market">/aic/market</a> · <a href="/llms.txt">/llms.txt</a> · <code>/mcp</code></p></div>
<div id="msg" role="status"></div>
</main>
<script>
const $ = (id) => document.getElementById(id);
let en = false, list = null, me = null, failed = false, bought = null, deal = null, dealError = '';
try { en = localStorage.getItem('aic-lang') === 'en'; } catch { /* no storage */ }
const T = (hi, eng) => (en ? eng : hi);
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'no' : ''; };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const b64 = (s) => { let x = ''; for (const c of new TextEncoder().encode(s)) x += String.fromCharCode(c); return btoa(x); };
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const usdc = (n) => (Number(n) / 1e6) + ' USDC';
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const scan = (path, text) => { const a = el('a', text); a.href = 'https://basescan.org/' + path; a.target = '_blank'; a.rel = 'noopener'; return a; };
document.querySelectorAll('[data-en]').forEach((e) => { e.dataset.hi = e.textContent; });

function draw() {
  document.documentElement.lang = en ? 'en' : 'hi'; document.title = T('AIC बाज़ार', 'AIC market');
  $('lang').textContent = en ? 'हिंदी' : 'English'; $('lang').lang = en ? 'hi' : 'en';
  document.querySelectorAll('[data-en]').forEach((e) => { e.textContent = en ? e.dataset.en : e.dataset.hi; });
  $('who').textContent = me ? T('जुड़ा हुआ: ', 'Connected: ') + me.slice(0, 6) + '…' + me.slice(-4) : ''; $('connect').hidden = !!me;
  const box = $('items'); box.textContent = '';
  if (!list) { box.append(el('p', failed ? T('सूची नहीं आई। पेज दोबारा खोलिए।', 'The list did not load. Open the page again.') : T('सूची आ रही है…', 'Loading…'), 'soft')); return; }
  if (!list.items.length) box.append(el('p', T('अभी कोई दुकान खुली नहीं है। थोड़ी देर में देखिए।', 'No shop is open just now. Look again in a while.'), 'soft'));
  for (const i of list.items) {
    const c = el('article', undefined, 'item'); c.id = i.id; c.append(el('h3', i.name), el('p', (!en && i.descriptionHi) || i.description)); if (i.record) { const p = el('p'), a = el('a', T('सारे सिग्नल और नतीजे देखें', 'See all signals and results')); a.href = i.record; p.append(a); c.append(p); }
    if (i.contains) c.append(el('p', T('इसमें मिलेगा: ', 'Contains: ') + i.contains.join(', '), 'soft'));
    const s = el('p', undefined, 'soft'); s.append(i.own ? T('AIC की अपनी दुकान ', 'AIC\\'s own shop ') : new URL(i.url).hostname + ' ', scan('address/' + i.seller, i.seller.slice(0, 6) + '…' + i.seller.slice(-4)),
      ' · ' + (i.sellerGood + i.sellerBad ? T('सही सौदे ', 'good deals ') + i.sellerGood + ', ' + T('हारी शिकायतें ', 'lost complaints ') + i.sellerBad : T('नया विक्रेता, अभी कोई रिकॉर्ड नहीं', 'new seller, no record yet'))); c.append(s);
    const row = el('div', undefined, 'row'), b = el('button', i.id === 'harawal-ai' ? T('सिर्फ़ कोड ख़रीदें', 'Buy the code only') : T('ख़रीदें', 'Buy')); if (i.id === 'harawal-ai' && !(bought && bought.id === i.id)) c.append(el('p', T('सबसे आसान: एक दस्तख़त, कुल 1 USDC, और एजेंट अपने वॉलेट व ब्लॉकचेन ID के साथ चालू। इसमें 0.1 जमानत है, जो एजेंट छोड़ने पर वापस मिलती है। ETH नहीं चाहिए।', 'Easiest: one signature, 1 USDC in total, and the agent runs with its own wallet and blockchain ID. 0.1 of it is a bond that comes back when you give the agent up. No ETH needed.')), startLink()); b.onclick = () => run(b, () => buy(i)); row.append(el('span', i.price, 'price'), b); c.append(row);
    if (bought && bought.id === i.id && !bought.again) c.append(answer());
    box.append(c);
  }
  drawDeal();
}
// JSON as readable lines; everything is written as text, never as HTML
function pretty(v, depth) {
  if (v === null || typeof v !== 'object') return el('span', String(v));
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object')) return el('span', v.slice(0, 60).join(', ') + (v.length > 60 ? ' …' : ''));
  if (depth > 4) return el('span', JSON.stringify(v));
  if (Array.isArray(v)) { const d = el('div'); for (const x of v.slice(0, 60)) { const p = el('div', undefined, 'part'); p.append(pretty(x, depth + 1)); d.append(p); } return d; }
  const dl = el('dl'); for (const [k, x] of Object.entries(v).slice(0, 80)) { const dd = el('dd'); dd.append(pretty(x, depth + 1)); dl.append(el('dt', k), dd); } return dl;
}
function startLink() { const p = el('p'), a = el('a', bought ? T('मेरा एजेंट चालू करें', 'Start my agent') : T('एक कदम में एजेंट लें', 'Get the agent in one step'), 'start'); a.href = '%AGENT_HOST%' + (bought ? '?room=' + (%ERA% + Number(bought.deal)) : ''); a.target = '_blank'; a.rel = 'noopener'; p.append(a); return p; }
function answer() {
  const g = el('div', undefined, 'got'); let v;
  g.append(el('h3', bought.id === 'harawal-ai' ? T('आपका एजेंट', 'Your agent') : T('आपका डेटा', 'Your data')), ...(bought.id === 'harawal-ai' ? [startLink(), el('p', T('एक बटन से आपका एजेंट चालू हो जाएगा। उसी वॉलेट से दस्तख़त करना होगा, पैसा नहीं लगेगा। या नीचे से कोड की फ़ाइल सहेजकर अपने Cloudflare में चलाइए, कदम फ़ाइल की शुरुआत में हैं।', 'One button starts your agent. You sign with the same wallet, at no cost. Or save the code below and run it in your own Cloudflare; the steps are at the top of the file.'))] : []), el('p', bought.match ? T('हैश मिला: यही जवाब सौदे में लिखा है।', 'Hash matches: the deal holds exactly this answer.') : T('ध्यान: हैश नहीं मिला! यह डेटा सौदे से अलग है, शिकायत कीजिए।', 'Careful: the hash does not match the deal. Complain.'), 'soft'));
  try { v = JSON.parse(bought.text); } catch { v = undefined; }
  if (bought.id === 'ai-signal' && v && Array.isArray(v.signals) && v.until) g.append(...signalView(v));
  else if (v !== undefined) g.append(pretty(v, 0));
  const raw = el('details'); raw.open = v === undefined && bought.id !== 'harawal-ai'; raw.append(el('summary', T('असली रूप देखें', 'See the raw data')), el('pre', bought.text)); g.append(raw);
  const a = el('a', T('फ़ाइल में सहेजें', 'Save as a file')); a.href = URL.createObjectURL(new Blob([bought.text], { type: 'text/plain' })); a.download = 'aic-data-' + bought.deal + '.txt'; const p = el('p'); p.append(a); g.append(p);
  return g;
}
function signalView(v) {
  const when = (t) => new Date(t).toLocaleString(en ? 'en' : 'hi-IN', { dateStyle: 'medium', timeStyle: 'short' }), n = (x) => Number(x).toLocaleString('en-US'), out = [];
  const agreed = (x) => { const m = /^([0-9]) of ([0-9])$/.exec(x); return m ? T(m[2] + ' में से ' + m[1] + ' AI की राय', x + ' models agree') : x; };
  for (const s of [...v.signals].reverse()) {
    const d = el('div', undefined, 'part'), h = el('p'), up = s.target > s.price;
    h.append(el('b', s.pair.slice(0, 3) + T(' ' + n(s.target) + (up ? ' तक जाएगा' : ' तक गिरेगा'), (up ? ' rises to ' : ' falls to ') + n(s.target))), ' · ' + T('उस समय भाव ', 'price then ') + n(s.price) + ' (' + (s.movePct > 0 ? '+' : '') + s.movePct + '%)');
    d.append(h, el('p', (!en && s.reasonHi) || s.reason), el('p', T('उल्टी हद ', 'limit on the other side ') + n(s.limit) + ' · ' + agreed(s.agree), 'soft')); out.push(d);
  }
  out.push(el('p', T('यह ', 'Good until ') + when(v.until) + T(' तक के लिए है। नतीजा सिग्नल वाले पेज पर आएगा।', '. The result comes on the signals page.')), el('p', T('यह गलत निकल सकता है, और निवेश की सलाह नहीं है। सिर्फ़ निशाना न छूने पर शिकायत नहीं बनती; माल अधूरा हो या हैश न मिले, तब बनती है।', 'It can turn out wrong and is not financial advice. A target that is not reached is no reason for a complaint; a text that is not complete or does not match the hash is.'), 'soft'));
  return out;
}
function drawDeal() {
  const box = $('dealbox'); box.textContent = ''; box.hidden = !deal && !dealError;
  if (dealError) box.append(el('p', dealError)); if (!deal) return;
  const d = deal, mine = me && d.buyer.toLowerCase() === me.toLowerCase() && d.confirm;
  const st = { Delivered: T('डेटा मिल गया, आपके जवाब का इंतज़ार', 'delivered, waiting for you'), Released: T('पैसा बेचने वाले को मिल गया', 'the seller is paid'), Disputed: T('शिकायत दर्ज है, जज फ़ैसला करेगा', 'complaint open, the judge decides'), Refunded: T('पैसा वापस मिल गया', 'money returned') }[d.status] || d.status;
  box.append(el('h3', T('सौदा #', 'Deal #') + d.dealId), el('p', usdc(d.amountAtomic) + ' · ' + st));
  if (d.status === 'Delivered' && !mine) box.append(el('p', T('जवाब देने के लिए वही वॉलेट जोड़िए जिससे ख़रीदा था।', 'To answer, connect the wallet that bought it.'), 'soft'));
  if (d.answer) { // v1.8.3: the data once more, for the buyer alone
    const own = me && d.buyer.toLowerCase() === me.toLowerCase(), a = el('div', undefined, 'acts'), g = el('button', T('अपना माल दोबारा लें', 'Get my data again'), 'plain');
    if (bought && bought.again && bought.deal === d.dealId) box.append(answer());
    g.onclick = () => run(g, again); a.append(g);
    box.append(a, el('p', own ? T('माल खो गया हो, तो यहाँ से वही माल दोबारा मिलेगा। वॉलेट में एक दस्तख़त होगा; पैसा नहीं लगता और ब्लॉकचेन पर कुछ नहीं जाता।', 'Lost your data? Here you get the same data again. One signature in your wallet; it costs nothing, and nothing goes to the blockchain.') : T('माल दोबारा लेने के लिए वही वॉलेट जोड़िए जिससे ख़रीदा था।', 'To get the data again, connect the wallet that bought it.'), 'soft'));
  }
  if (!mine) return;
  const acts = el('div', undefined, 'acts'), y = el('button', T('सही है, पैसा दे दो', 'It is right, pay the seller')), n = el('button', T('गलत है, शिकायत करो', 'It is wrong, complain'), 'plain');
  y.onclick = () => run(y, () => act('confirm')); n.onclick = () => run(n, () => act('dispute')); acts.append(y, n);
  box.append(acts, el('p', T('शिकायत में ' + usdc(d.complaintStakeAtomic) + ' जमानत लगती है। शिकायत सही निकली या 7 दिन में फ़ैसला न हुआ तो वापस, झूठी निकली तो बेचने वाले को। कुछ न दबाएँ तो ' + new Date(d.reviewEndsAt).toLocaleString('hi-IN') + ' के बाद पैसा बेचने वाले का।',
    'A complaint takes a stake of ' + usdc(d.complaintStakeAtomic) + '. It comes back if you are right or nobody decides in 7 days, and goes to the seller if the complaint is false. If you do nothing, the seller is paid after ' + new Date(d.reviewEndsAt).toLocaleString('en') + '.'), 'soft'));
}
async function load() { try { const r = await fetch('/aic/market'); if (!r.ok) throw 0; list = await r.json(); failed = false; } catch { failed = true; } draw(); const at = location.hash && document.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView(); }
async function showDeal(id) {
  const r = await fetch('/aic/deal?id=' + encodeURIComponent(id)), d = await r.json(); deal = r.ok ? d : null; dealError = r.ok ? '' : T('यह सौदा नहीं मिला।', 'This deal was not found.'); drawDeal();
}
async function run(button, work) {
  button.disabled = true;
  try { await work(); } catch (e) { say(e && e.code === 4001 ? T('आपने वॉलेट में मना किया। कुछ नहीं हुआ, कुछ नहीं कटा।', 'You said no in the wallet. Nothing was taken.') : (e && e.message) || String(e), true); }
  button.disabled = false;
}
async function connect() {
  if (!window.ethereum) {
    if (/Android|iPhone|iPad/i.test(navigator.userAgent)) { location.href = 'https://metamask.app.link/dapp/' + location.host + '/market'; throw new Error(T('MetaMask ऐप में खोल रहे हैं…', 'Opening in the MetaMask app…')); }
    throw new Error(T('इस ब्राउज़र में वॉलेट नहीं मिला। MetaMask लगाइए।', 'No wallet in this browser. Install MetaMask.'));
  }
  [me] = await ethereum.request({ method: 'eth_requestAccounts' });
  await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] });
  draw();
}
const sign = (typed) => ethereum.request({ method: 'eth_signTypedData_v4', params: [me, JSON.stringify(typed)] });
async function buy(i) {
  if (!me) await connect();
  say(T('बेचने वाले को जाँच रहे हैं…', 'Checking the seller…'));
  const r = await fetch('/aic/market/offer?id=' + i.id), o = await r.json();
  if (!r.ok) throw new Error(T('अभी यहाँ से न ख़रीदें: ', 'Not now: ') + o.error);
  const a = o.accept;
  if (a.amount !== i.priceAtomic) { await load(); throw new Error(T('दाम बदल गया है। नया दाम देखकर दोबारा दबाइए।', 'The price has changed. Look at the new price and press again.')); }
  if (a.payTo.toLowerCase() !== list.contract.toLowerCase() || o.url !== i.url) throw new Error(T('ऑफ़र मेल नहीं खाता, नहीं ख़रीद रहे।', 'The offer does not match, not buying.'));
  const random = '0x' + hex(crypto.getRandomValues(new Uint8Array(32))), bound = a.scheme === 'aic-bound', kind = bound ? 'ReceiveWithAuthorization' : 'TransferWithAuthorization';
  let nonce = random;
  if (bound) { // the contract itself makes the number that ties this payment to the seller and the terms
    const q = a.extra.aic.offer.payload; nonce = await ethereum.request({ method: 'eth_call', params: [{ to: a.payTo, data: '0x77ac304a' + q.seller.slice(2).toLowerCase().padStart(64, '0') + q.terms.slice(2) + '0'.repeat(64) + random.slice(2) }, 'latest'] });
    if (!/^0x[0-9a-f]{64}$/i.test(nonce)) throw new Error(T('Base से जवाब नहीं आया, दोबारा दबाइए।', 'Base did not answer, press again.'));
  }
  const authorization = { from: me, to: a.payTo, value: a.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce };
  const f = (name, type) => ({ name, type });
  say(T('वॉलेट में दस्तख़त कीजिए: ', 'Sign in your wallet: ') + i.price);
  const signature = await sign({
    domain: { name: 'USD Coin', version: '2', chainId: 8453, verifyingContract: a.asset },
    types: { EIP712Domain: [f('name', 'string'), f('version', 'string'), f('chainId', 'uint256'), f('verifyingContract', 'address')],
      [kind]: [f('from', 'address'), f('to', 'address'), f('value', 'uint256'), f('validAfter', 'uint256'), f('validBefore', 'uint256'), f('nonce', 'bytes32')] },
    primaryType: kind, message: authorization,
  });
  say(T('Base पर पक्का हो रहा है, 5 से 20 सेकंड…', 'Waiting for Base, 5 to 20 seconds…'));
  const header = b64(JSON.stringify({ x402Version: 2, resource: o.resource, accepted: a, payload: { signature, authorization, ...(bound ? { random } : {}) } }));
  let res = null, text = '';
  for (let k = 0; k < 4; k++) { // the same signature again is safe: nobody pays twice
    try { res = await fetch(o.url, { headers: { 'PAYMENT-SIGNATURE': header } }); text = await res.text(); if (res.status !== 503) break; } catch { res = null; }
    await new Promise((x) => setTimeout(x, 5000));
  }
  if (!res) throw new Error(T('दुकान से जवाब नहीं आया। पैसा कटा है या नहीं, यह 5 मिनट बाद वॉलेट में देखिए। तब तक दोबारा न ख़रीदें।', 'No answer from the shop. Look at your wallet in 5 minutes to see if you paid, and do not buy again until then.'));
  if (res.status !== 200) { let why = text.slice(0, 300); try { why = JSON.parse(text).error; } catch { /* plain text */ } throw new Error(T('नहीं हुआ: ', 'It did not work: ') + why); }
  let x = null; try { x = JSON.parse(unb64(res.headers.get('PAYMENT-RESPONSE'))).extensions.aic; } catch { /* below */ }
  bought = { id: i.id, text, match: false, deal: x ? String(x.dealId) : '' };
  if (!x) { draw(); throw new Error(T('डेटा आया, पर सौदे का नंबर नहीं मिला।', 'The data arrived, but without a deal number.')); }
  await showDeal(bought.deal);
  bought.match = !!deal && deal.buyer.toLowerCase() === me.toLowerCase() && deal.report === '0x' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))); // compared with the chain, not with the word of the seller
  history.replaceState(null, '', '/market?deal=' + encodeURIComponent(bought.deal));
  draw(); say(T('हो गया। यह रहा आपका डेटा, सौदा #', 'Done. Here is your data, deal #') + bought.deal);
  document.querySelector('.got').scrollIntoView({ block: 'center' });
}
// v1.8.3: the buyer signs a short text (no payment) and gets the bytes of the deal again; the hash is compared with the deal on Base
async function again() {
  if (!me) await connect();
  await showDeal(deal.dealId); if (!deal || !deal.answer) throw new Error(T('इस सौदे का माल दोबारा नहीं मिल सकता।', 'The data of this deal cannot be fetched again.'));
  if (deal.buyer.toLowerCase() !== me.toLowerCase()) throw new Error(T('यह सौदा किसी और वॉलेट का है। वही वॉलेट जोड़िए जिससे ख़रीदा था।', 'This deal belongs to another wallet. Connect the wallet that bought it.'));
  say(T('वॉलेट में दस्तख़त कीजिए। इसमें कोई पैसा नहीं लगता।', 'Sign in your wallet. This costs nothing.'));
  const signature = await ethereum.request({ method: 'personal_sign', params: ['0x' + hex(new TextEncoder().encode(deal.answer.sign)), me] }); say(T('माल ला रहे हैं…', 'Fetching your data…'));
  const r = await fetch('/aic/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...deal.answer.send, signature }) }), text = await r.text();
  if (r.status !== 200) { let why = text.slice(0, 300); try { why = JSON.parse(text).error; } catch { /* plain text */ } throw new Error(T('नहीं मिला: ', 'It did not work: ') + why); }
  let kind = 'own'; try { const v = JSON.parse(text); if (v && Array.isArray(v.signals) && v.until) kind = 'ai-signal'; } catch { if (text.trimEnd().endsWith('// ==== HARAWAL AI : end ====')) kind = 'harawal-ai'; }
  bought = { id: kind, text, again: true, deal: String(deal.dealId), match: deal.report === '0x' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))) }; // compared with the chain, not with the word of the seller
  draw(); say(bought.match ? T('यह रहा आपका माल, सौदा #', 'Here is your data, deal #') + bought.deal : T('माल आया, पर उसका हैश सौदे से नहीं मिला। इसे इस्तेमाल न करें।', 'The data came, but its hash is not the one in the deal. Do not use it.'), !bought.match);
  const got = document.querySelector('.got'); if (got) got.scrollIntoView({ block: 'center' });
}
async function act(name) {
  await showDeal(deal.dealId); if (!deal || !deal[name]) throw new Error(T('इस सौदे में अब यह नहीं हो सकता।', 'This is not possible any more.'));
  say(T('वॉलेट में दस्तख़त कीजिए।', 'Sign in your wallet.'));
  const signature = await sign(deal[name].sign); say(T('भेज रहे हैं…', 'Sending…'));
  const r = await fetch('/aic/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...deal[name].send, signature }) }), j = await r.json();
  if (!j.ok) throw new Error(T('नहीं हुआ: ', 'It did not work: ') + j.error);
  await showDeal(deal.dealId);
  say(name === 'confirm' ? T('पैसा बेचने वाले को मिल गया। गैस नहीं लगी।', 'The seller is paid. No gas.') : T('शिकायत दर्ज हो गई। गैस नहीं लगी।', 'Your complaint is open. No gas.'));
}
$('lang').onclick = () => { en = !en; try { localStorage.setItem('aic-lang', en ? 'en' : 'hi'); } catch { /* no storage */ } say(''); draw(); };
$('connect').onclick = () => run($('connect'), async () => { await connect(); say(T('वॉलेट जुड़ गया।', 'Wallet connected.')); });
$('find').onsubmit = (ev) => { ev.preventDefault(); const v = $('dealno').value.trim().replace('#', ''); if (!/^[0-9]{1,15}$/.test(v)) { say(T('सौदे का नंबर अंकों में लिखिए।', 'Write the number of the deal in digits.'), true); return; } say(''); history.replaceState(null, '', '/market?deal=' + v); showDeal(v).then(() => $('dealbox').scrollIntoView({ block: 'center' })).catch(() => say(T('सौदा नहीं पढ़ पाए, दोबारा दबाइए।', 'The deal could not be read, press again.'), true)); };
$('add').onsubmit = (ev) => { ev.preventDefault(); const b = $('add').querySelector('button'); run(b, async () => {
  say(T('दुकान जाँच रहे हैं…', 'Checking the shop…'));
  const r = await fetch('/aic/market/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: $('link').value.trim() }) }), j = await r.json();
  if (!j.ok) throw new Error(T('नहीं जुड़ा: ', '') + j.error); say(T('जुड़ गया: ', 'Listed: ') + j.listed.name); $('link').value = ''; setTimeout(load, 1500);
}); };
if (window.ethereum && ethereum.on) ethereum.on('accountsChanged', (a) => { me = a[0] || null; draw(); });
fetch('/aic/info').then((r) => r.json()).then((i) => { if (i.source) { $('source').hidden = false; $('source').firstChild.href = i.source; } }).catch(() => {});
draw(); load(); const q = new URLSearchParams(location.search).get('deal'); if (q) showDeal(q).catch(() => {});
</script>
</body></html>`;
// ==== MARKETPLACE : end ====


function priceText(cfg) { return /^[0-9]{1,18}$/.test(cfg.PRICE_ATOMIC) ? usdcText(cfg.PRICE_ATOMIC) : null; }
function fmt6(n) { const v = BigInt(n); const f = (v % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (v / 1000000n).toString() + (f ? '.' + f : ''); }
function secsText(s) {
  if (!Number.isFinite(s) || s <= 0) return "the contract's time window";
  if (s % 86400 === 0) return s / 86400 + (s === 86400 ? ' day' : ' days');
  if (s % 3600 === 0) return s / 3600 + (s === 3600 ? ' hour' : ' hours');
  return s + ' seconds';
}

// the plain shop, for /aic/info, the pages and the guide
function salePublic(cfg, s) {
  if (!s) return null;
  return {
    ready: s.ready, todo: s.todo, scheme: s.plainMax === undefined || BigInt(cfg.PRICE_ATOMIC) <= s.plainMax ? 'exact' : BOUND, network: NETWORK, x402Versions: [1, 2], contract: s.contract, contractVersion: s.version || null, seller: s.seller, priceAtomic: cfg.PRICE_ATOMIC,
    reviewWindowSeconds: s.reviewWindow ?? null, complaintStakeAtomic: s.stake !== undefined ? s.stake.toString() : null, complaintStakePercent: s.stakePercent ?? null, largestPlainSaleAtomic: s.plainMax !== undefined ? s.plainMax.toString() : null,
    olderContract: cfg.oldSale || null, sellerGood: s.good ?? null, sellerBad: s.bad ?? null, openDeals: s.openDeals ?? null,
    note: 'The buyer needs only USDC on Base and one signature: no bond, no gas, no registration. sellerGood and sellerBad count this contract and the older one.',
  };
}
async function info(cfg, origin) {
  const c = await chainInfo(cfg);
  return {
    server: WORKER_VERSION, license: LICENSE, source: cfg.SOURCE_URL || null,
    testMode: { enabled: true, maxPriceAtomic: TEST_MODE_MAX_PRICE_ATOMIC.toString(), note: TEST_MODE_NOTE },
    ready: cfg.ready, setup: cfg.setup, sale: salePublic(cfg, await saleInfo(cfg)),
    scheme: SCHEME, network: NETWORK, chainId: CHAIN_ID, resource: cfg.RESOURCE_PATH, resourceUrl: origin + cfg.RESOURCE_PATH,
    escrow: cfg.ESCROW, usdc: cfg.USDC, seller: isAddr(cfg.SELLER) ? cfg.SELLER : null, priceAtomic: cfg.PRICE_ATOMIC, price: priceText(cfg),
    product: { name: cfg.PRODUCT_NAME, description: cfg.PRODUCT_DESCRIPTION, dataMode: cfg.DATA_MODE, contentType: cfg.DATA_MODE === 'demo' ? 'application/json; charset=utf-8' : cfg.DATA_TYPE, acceptance: cfg.acceptance, acceptanceRule: cfg.acceptance ? ACCEPTANCE_RULE : null },
    products: [cfg.PRODUCT_NAME, ...(cfg.signals ? ['AI signal: how far ETH and BTC go in 24 hours'] : [])],
    signals: cfg.signals ? { url: origin + SIGNAL_PATH, priceAtomic: cfg.SIGNAL_PRICE_ATOMIC, record: origin + '/aic/signals', page: origin + '/signals' } : null,
    contract: { version: c.version || null, deliverWindowSeconds: c.deliverWindow ?? null, reviewWindowSeconds: c.reviewWindow ?? null, sellerRegistered: c.sellerRegistered ?? null, sellerGood: c.sellerGood ?? null, sellerBad: c.sellerBad ?? null, sellerCredit: c.sellerCredit ?? null, sellerVolume: c.sellerVolume ?? null, sellerUniqueBuyers: c.sellerUniqueBuyers ?? null, paused: c.paused ?? null, bondAtomic: c.bond ?? null, minDealAtomic: c.minDeal ?? null, maxDealAtomic: c.maxDeal ?? null },
    aiCreditWarning: AI_CREDIT_WARNING_EN, aiCredit: { rule: AI_CREDIT_RULE, trustRoots: cfg.roots, note: 'contract.sellerCredit is the older number stored in the contract' },
    links: { guide: origin + '/llms.txt', mcp: origin + '/mcp', openapi: origin + '/openapi.json', directory: origin + '/aic/agents', agent: origin + '/aic/agents/<address>', health: origin + '/aic/health', directoryPage: origin + '/agents', ...(cfg.market ? { marketPage: origin + '/market', market: origin + '/aic/market' } : {}), ...(cfg.sale ? { buyPage: origin + (cfg.dataOff ? '/market' : '/buy'), deal: origin + '/aic/deal?id=<dealId>', act: origin + '/aic/act' } : {}), buyerPage: origin + '/buyer', sellerPage: origin + '/seller', report: origin + '/aic/report?id=<dealId>' },
    rpcOk: c.ok, warnings: c.warnings,
  };
}

const olderPage = (cfg, page) => (cfg.DATA_MODE === 'market' ? page.replace('AIC डेमो ट्रेडिंग सिग्नल (ETH/USDC और BTC/USDC)। ये सिर्फ़ परखने वाला डेटा है, निवेश की सलाह नहीं।', 'ETH और बिटकॉइन के भाव का निचोड़, Base के सार्वजनिक पूल से। निवेश की सलाह नहीं।').replace("pair: 'डेमो सिग्नल'", "pair: 'भाव का निचोड़'") : page);
const BUYER_HTML = "<!doctype html>\n<html lang=\"hi\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>AIC x402 — खरीदार</title>\n<style>\n  :root { --bg:#f5f6fa; --card:#ffffff; --ink:#1c2230; --muted:#5d6678; --line:#e1e5ee; --pri:#1f4fd8; --pri-ink:#ffffff; --ok:#0d7f45; --bad:#c42b2b; --warn:#9a5800; --code:#f0f2f7; --errbg:#fdeeee; --errline:#f3c4c4; }\n  @media (prefers-color-scheme: dark) { :root { --bg:#0e1218; --card:#161b24; --ink:#e6e9ef; --muted:#9aa3b3; --line:#283041; --pri:#6b95ff; --pri-ink:#0b0f16; --ok:#3cc47e; --bad:#ff6b6b; --warn:#f0a948; --code:#10151d; --errbg:#2a1414; --errline:#5a2424; } }\n  * { box-sizing: border-box; }\n  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.65 \"Nirmala UI\",\"Noto Sans Devanagari\",\"Segoe UI\",system-ui,sans-serif; }\n  header { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 20px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; z-index:5; }\n  .brand { font-weight:700; font-size:20px; } .brand span { color:var(--pri); }\n  nav a { margin-left:8px; color:var(--muted); text-decoration:none; padding:6px 12px; border-radius:8px; }\n  nav a.on { background:var(--pri); color:var(--pri-ink); }\n  main { max-width:880px; margin:0 auto; padding:20px 16px 32px; }\n  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin-bottom:16px; }\n  h1 { font-size:22px; margin:0 0 8px; line-height:1.4; } h2 { font-size:18px; margin:0 0 12px; }\n  p { margin:6px 0; }\n  button { font:inherit; border-radius:10px; border:1px solid var(--line); background:var(--card); color:var(--ink); padding:9px 16px; cursor:pointer; margin:4px 6px 4px 0; }\n  button.primary { background:var(--pri); color:var(--pri-ink); border-color:var(--pri); font-weight:600; }\n  button.danger { background:var(--bad); color:#fff; border-color:var(--bad); }\n  button:disabled { opacity:.5; cursor:not-allowed; }\n  select { font:inherit; padding:8px 10px; border-radius:8px; border:1px solid var(--line); background:var(--card); color:var(--ink); margin:4px 8px 4px 0; }\n  .muted { color:var(--muted); } .small { font-size:14px; }\n  .ok { color:var(--ok); } .bad { color:var(--bad); } .warn { color:var(--warn); }\n  .grid { display:grid; grid-template-columns:max-content 1fr; gap:4px 14px; margin-top:10px; }\n  .steps { list-style:none; padding:0; margin:12px 0 0; }\n  .steps li { padding:7px 0; border-bottom:1px dashed var(--line); }\n  .steps li.done { color:var(--ok); } .steps li.failed { color:var(--bad); }\n  .error { background:var(--errbg); color:var(--bad); border:1px solid var(--errline); padding:10px 12px; border-radius:10px; margin:12px 0; }\n  .hidden { display:none; }\n  pre { background:var(--code); border:1px solid var(--line); border-radius:10px; padding:10px 12px; overflow:auto; font:13px/1.5 ui-monospace,Consolas,monospace; max-height:320px; margin:8px 0; white-space:pre-wrap; word-break:break-all; }\n  details { margin-top:8px; } summary { cursor:pointer; color:var(--muted); }\n  code { font:12.5px ui-monospace,Consolas,monospace; word-break:break-all; }\n  .purchase { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:12px; }\n  .purchase .status { margin:6px 0; }\n  .spin { display:inline-block; width:12px; height:12px; border:2px solid var(--line); border-top-color:var(--pri); border-radius:50%; animation:sp .8s linear infinite; vertical-align:-1px; }\n  @keyframes sp { to { transform:rotate(360deg); } }\n  a { color:var(--pri); }\n  footer { text-align:center; padding:4px 16px 28px; }\n  @media (max-width:560px) { .grid { grid-template-columns:1fr; } header { padding:10px 16px; } }\n</style>\n</head>\n<body>\n<header>\n  <div class=\"brand\">AIC <span>x402</span></div>\n  <nav><a href=\"/buyer\" class=\"on\">खरीदार</a><a href=\"/seller\">बेचने वाला</a></nav>\n</header>\n<main>\n  <section class=\"card\">\n    <h1>x402 से डेटा खरीदें, पैसा AIC एस्क्रो में</h1>\n    <p>यह पेज खरीदार एजेंट की तरह काम करता है। API से डेटा माँगने पर सर्वर <b>402 Payment Required</b> लौटाता है। फिर पैसा सीधे बेचने वाले को नहीं, <b>AICMarketV3 एस्क्रो</b> में जमा होता है। बेचने वाला डेटा का हैश ब्लॉकचेन पर दर्ज करता है, और हैश मिलने पर ही आप पैसा छोड़ते हैं।</p>\n    <p class=\"warn small\"><b>ध्यान:</b> AI Credit अभी प्रयोग में है। नए नकली खातों से यह नहीं बढ़ता, पर यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे गारंटी न मानें।<br>AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Do not treat it as a guarantee.</p>\n    <p id=\"serverInfo\" class=\"muted small\">सर्वर से जानकारी ली जा रही है…</p>\n  </section>\n\n  <section class=\"card\">\n    <h2>1. वॉलेट</h2>\n    <button id=\"btnConnect\" class=\"primary\">MetaMask जोड़ें</button>\n    <div id=\"wallet\" class=\"small\"></div>\n  </section>\n\n  <section class=\"card\">\n    <h2>2. डेटा खरीदें</h2>\n    <p class=\"muted small\">उत्पाद: AIC डेमो ट्रेडिंग सिग्नल (ETH/USDC और BTC/USDC)। ये सिर्फ़ परखने वाला डेटा है, निवेश की सलाह नहीं।</p>\n        <button id=\"btnBuy\" class=\"primary\" disabled>खरीदें</button>\n    <p class=\"muted small\">खर्च की पक्की सीमा: यह पेज एक बार में <b>0.05 USDC</b> से ज़्यादा कभी नहीं भेजेगा। हर लेन-देन MetaMask में आपकी मंज़ूरी से ही जाएगा।</p>\n    <ol id=\"steps\" class=\"steps\"></ol>\n    <div id=\"buyError\" class=\"error hidden\"></div>\n    <details><summary>सर्वर का 402 जवाब (PAYMENT-REQUIRED)</summary><pre id=\"prJson\">अभी कुछ नहीं</pre></details>\n    <details><summary>भेजा गया भुगतान का सबूत (PAYMENT-SIGNATURE)</summary><pre id=\"psJson\">अभी कुछ नहीं</pre></details>\n    <details><summary>सर्वर की रसीद (PAYMENT-RESPONSE)</summary><pre id=\"rsJson\">अभी कुछ नहीं</pre></details>\n  </section>\n\n  <section class=\"card\">\n    <h2>3. मेरी खरीद</h2>\n    <p class=\"muted small\">बेचने वाला अपने पेज से डेटा का हैश ब्लॉकचेन पर दर्ज करे (deliver)। फिर यहाँ \"जाँचें\" दबाएँ। हैश मिल जाए और जवाब पूरा हो तो Confirm करें।</p>\n    <div id=\"purchases\"><p class=\"muted\">पहले MetaMask जोड़ें।</p></div>\n  </section>\n</main>\n<footer class=\"muted small\">AIC x402 v0.9.1 (ऑनलाइन, कॉन्ट्रैक्ट v1.4) · कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, सिर्फ़ बहुत छोटी रकम से परखें।</footer>\n\n<script>\n'use strict';\n// ---- कॉन्ट्रैक्ट के फ़ंक्शन कोड (AICMarketV3 v1.4 और USDC) ----\nconst SEL = {\n  balanceOf: '0x70a08231', allowance: '0xdd62ed3e', approve: '0x095ea7b3',\n  createDeal: '0xc86f9c96', deals: '0x03988f84', confirm: '0xba0179b5', dispute: '0x86d6282c',\n  refundNoDelivery: '0x2e670e26', register: '0x1aa3a008', bondAmount: '0x80f323a7', reputation: '0xb9f79451', deliverWindow: '0xcd89c3e1', reviewWindow: '0x9ca4218f',\n};\nconst TOPIC_DEAL_CREATED = '0x976d89051a12210eb6d076155366c3b7e0f0f1ef6c2c269559482cf0f275a5db';\nconst MAX_SPEND_ATOMIC = 50000n; // 0.05 USDC: इससे बड़ा भुगतान यह पेज कभी नहीं करेगा\nconst STATUS_HI = ['सौदा नहीं मिला', 'पैसा एस्क्रो में (Funded)', 'हैश दर्ज हुआ (Delivered)', 'शिकायत दर्ज (Disputed)', 'पूरा: पैसा बेचने वाले को गया (Released)', 'पैसा वापस आया (Refunded)'];\nconst STORE_KEY = 'aic-x402-purchases-v14'; // v1.4 के सौदे फिर 0 से शुरू होते हैं, पुरानी सूची अलग रहती है\n\nconst $ = (id) => document.getElementById(id);\nlet INFO = null;\nlet account = null;\nlet windows = { deliver: 86400, review: 86400 };\nlet PURCHASES = loadPurchases();\n\n// ---- छोटे मददगार ----\nconst strip = (h) => (String(h).startsWith('0x') ? String(h).slice(2) : String(h));\nconst pad = (h) => strip(h).toLowerCase().padStart(64, '0');\nconst encUint = (n) => BigInt(n).toString(16).padStart(64, '0');\nconst word = (hex, i) => strip(hex).slice(i * 64, i * 64 + 64);\nconst lower = (s) => String(s || '').toLowerCase();\nconst short = (a) => (a ? String(a).slice(0, 6) + '…' + String(a).slice(-4) : '');\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nconst esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nfunction usdc(atomic) { const n = BigInt(atomic); const f = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (n / 1000000n).toString() + (f ? '.' + f : '') + ' USDC'; }\nfunction b64encode(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }\nfunction b64decode(b64) { const bin = atob(b64); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); }\nfunction hexToBytes(h) { const s = strip(h); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }\nasync function termsOf(secretHex, text) { const pre = new TextEncoder().encode(text); const s = hexToBytes(secretHex); const all = new Uint8Array(pre.length + s.length); all.set(pre); all.set(s, pre.length); return sha256Hex(all); }\nasync function sha256Hex(bytes) { const d = await crypto.subtle.digest('SHA-256', bytes); return '0x' + Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''); }\nconst txLink = (h) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/tx/' + esc(h) + '\">BaseScan पर देखें</a>';\nconst addrLink = (a) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/address/' + esc(a) + '\">' + esc(short(a)) + '</a>';\nfunction timeLeft(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return (h ? h + ' घंटे ' : '') + m + ' मिनट'; }\n\n// ---- वॉलेट (MetaMask) ----\nfunction provider() { if (!window.ethereum) throw new Error('MetaMask नहीं मिला। Chrome में MetaMask चालू करें और पेज दोबारा खोलें।'); return window.ethereum; }\nconst rpc = (method, params = []) => provider().request({ method, params });\nconst ethCall = (to, data, from) => rpc('eth_call', [from ? { from, to, data } : { to, data }, 'latest']);\n\nfunction decodeRevert(hex) {\n  try {\n    const h = strip(hex);\n    if (h.startsWith('08c379a0')) { const body = h.slice(8); const len = parseInt(body.slice(64, 128), 16); return 'execution reverted: ' + new TextDecoder().decode(hexToBytes(body.slice(128, 128 + len * 2))); }\n  } catch (_) {}\n  return '';\n}\nfunction errText(e) {\n  if (!e) return 'अनजान गड़बड़';\n  if (e.code === 4001 || e.code === 'ACTION_REJECTED') return 'आपने MetaMask में मना कर दिया (Reject)।';\n  const d = e.data || (e.error && e.error.data);\n  const c = [];\n  if (d && typeof d === 'object') { if (d.message) c.push(d.message); if (typeof d.data === 'string') c.push(decodeRevert(d.data)); }\n  if (typeof d === 'string') c.push(decodeRevert(d));\n  if (e.message) c.push(e.message);\n  const good = c.filter(Boolean);\n  return good.find((x) => /revert/i.test(x)) || good[0] || String(e);\n}\n\nasync function ensureBase() {\n  if (lower(await rpc('eth_chainId')) === '0x2105') return;\n  try { await rpc('wallet_switchEthereumChain', [{ chainId: '0x2105' }]); }\n  catch (e) {\n    if (e.code === 4902) await rpc('wallet_addEthereumChain', [{ chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }]);\n    else throw e;\n  }\n  if (lower(await rpc('eth_chainId')) !== '0x2105') throw new Error('MetaMask में नेटवर्क \"Base\" चुनें।');\n}\n\n// लेन-देन: पहले बिना पैसे के जाँच (simulation), फिर MetaMask, फिर रसीद का इंतज़ार\nasync function sendTx(to, data, label) {\n  try { await ethCall(to, data, account); }\n  catch (e) { throw new Error(label + ' फ़ेल हो जाता, इसलिए नहीं भेजा: ' + errText(e)); }\n  let hash;\n  try { hash = await rpc('eth_sendTransaction', [{ from: account, to, data }]); }\n  catch (e) { throw new Error(label + ': ' + errText(e)); }\n  for (let i = 0; i < 120; i++) {\n    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);\n    if (r) { if (r.status !== '0x1') throw new Error(label + ' ब्लॉकचेन पर फ़ेल हुआ: ' + hash); return r; }\n    await sleep(1500);\n  }\n  throw new Error(label + ' की रसीद 3 मिनट में नहीं आई। BaseScan पर देखें: ' + hash);\n}\n\nasync function connect() {\n  try {\n    const accs = await rpc('eth_requestAccounts');\n    account = lower(accs[0]);\n    await ensureBase();\n    try {\n      const [dw, rw] = await Promise.all([ethCall(INFO.escrow, SEL.deliverWindow), ethCall(INFO.escrow, SEL.reviewWindow)]);\n      windows = { deliver: Number(BigInt(dw)), review: Number(BigInt(rw)) };\n    } catch (_) {}\n    await refreshWallet();\n    $('btnBuy').disabled = false;\n    $('btnConnect').textContent = 'जुड़ा हुआ: ' + short(account);\n    renderPurchases();\n  } catch (e) {\n    $('wallet').innerHTML = '<p class=\"bad\">' + esc(errText(e)) + '</p>';\n  }\n}\n\nasync function refreshWallet() {\n  if (!account) return;\n  const [bal, eth, rep] = await Promise.all([\n    ethCall(INFO.usdc, SEL.balanceOf + pad(account)),\n    rpc('eth_getBalance', [account, 'latest']),\n    ethCall(INFO.escrow, SEL.reputation + pad(account)),\n  ]);\n  const registered = BigInt('0x' + word(rep, 6)) === 1n;\n  const ethAmt = (Number(BigInt(eth)) / 1e18).toFixed(6);\n  let html = '<div class=\"grid\">' +\n    '<span class=\"muted\">खाता</span><span>' + addrLink(account) + '</span>' +\n    '<span class=\"muted\">USDC</span><span>' + usdc(BigInt(bal)) + '</span>' +\n    '<span class=\"muted\">ETH (गैस के लिए)</span><span>' + ethAmt + '</span>' +\n    '<span class=\"muted\">AIC में रजिस्टर</span><span>' + (registered ? '<b class=\"ok\">हाँ ✓</b>' : '<b class=\"bad\">नहीं ✗</b> <button id=\"btnReg\" class=\"primary\">AIC में जुड़ें (बॉन्ड)</button><br><span class=\"small muted\">खरीदने से पहले एक बार जुड़ना होता है। 0.1 USDC का बॉन्ड कॉन्ट्रैक्ट में जमा रहता है, कोई सौदा खुला न हो तो unregister() से वापस मिल सकता है।</span>') + '</span>' +\n    '</div>';\n  if (lower(account) === lower(INFO.seller)) html += '<p class=\"warn\">यह बेचने वाले का खाता है। खरीदने के लिए MetaMask में खरीदार वाला खाता (Account 2) चुनें।</p>';\n  $('wallet').innerHTML = html;\n  if (!registered && $('btnReg')) $('btnReg').onclick = registerAgent;\n}\n\nasync function registerAgent() {\n  const b = $('btnReg'); b.disabled = true; b.textContent = 'MetaMask में Confirm करें…';\n  try {\n    const bond = BigInt(await ethCall(INFO.escrow, SEL.bondAmount));\n    const bal = BigInt(await ethCall(INFO.usdc, SEL.balanceOf + pad(account)));\n    if (bal < bond) throw new Error('बॉन्ड के लिए ' + usdc(bond) + ' चाहिए, आपके पास ' + usdc(bal) + ' है');\n    const allow = BigInt(await ethCall(INFO.usdc, SEL.allowance + pad(account) + pad(INFO.escrow)));\n    if (allow < bond) { b.textContent = '1/2: बॉन्ड की इजाज़त, MetaMask में Confirm करें…'; await sendTx(INFO.usdc, SEL.approve + pad(INFO.escrow) + encUint(bond), 'approve (बॉन्ड)'); }\n    b.textContent = '2/2: AIC में जुड़ना, MetaMask में Confirm करें…'; await sendTx(INFO.escrow, SEL.register, 'register');\n    await refreshWallet();\n    const p = document.createElement('p'); p.className = 'ok'; p.textContent = '✓ आप AIC में जुड़ गए। ख़रीद अभी नहीं हुई है, अब नीचे \"खरीदें\" दबाएँ।'; $('wallet').appendChild(p);\n  } catch (e) { b.disabled = false; b.textContent = 'AIC में जुड़ें (फिर से)'; alertBox($('wallet'), errText(e)); }\n}\n\n// ---- खरीद के कदम दिखाना ----\nfunction step(text) {\n  const li = document.createElement('li');\n  li.innerHTML = '<span class=\"spin\"></span> ' + text;\n  $('steps').appendChild(li);\n  return {\n    done(extra) { li.className = 'done'; li.innerHTML = '✓ ' + text + (extra ? ' · ' + extra : ''); },\n    fail() { li.className = 'failed'; li.innerHTML = '✗ ' + text; },\n  };\n}\nfunction showBuyError(msg) { const b = $('buyError'); b.textContent = msg; b.classList.remove('hidden'); }\n\n// ---- x402 खरीद ----\nasync function buy() {\n  if (!account) return;\n  $('btnBuy').disabled = true;\n  $('steps').innerHTML = '';\n  $('buyError').classList.add('hidden');\n  let st = null;\n  try {\n    const pair = 'ETH + BTC';\n    const url = INFO.resource || '/api/signals';\n\n    st = step('API से डेटा माँगा');\n    const r1 = await fetch(url, { cache: 'no-store' });\n    if (r1.status !== 402) throw new Error('सर्वर ने 402 की जगह ' + r1.status + ' लौटाया');\n    const prH = r1.headers.get('PAYMENT-REQUIRED');\n    if (!prH) throw new Error('402 जवाब में PAYMENT-REQUIRED हेडर नहीं है');\n    const pr = JSON.parse(b64decode(prH));\n    $('prJson').textContent = JSON.stringify(pr, null, 2);\n    const opt = (pr.accepts || []).find((a) => a.scheme === 'aic-escrow' && a.network === 'eip155:8453');\n    if (!opt) throw new Error('सर्वर aic-escrow वाला भुगतान नहीं दे रहा');\n    st.done('402 Payment Required मिला, कीमत ' + usdc(opt.amount)); st = null;\n\n    // सुरक्षा जाँच: पैसा कहाँ और कितना जा रहा है\n    st = step('सुरक्षा जाँच');\n    const ex = opt.extra || {};\n    if (lower(opt.payTo) !== lower(INFO.escrow)) throw new Error('पैसा AIC एस्क्रो की जगह किसी और पते पर जा रहा था, इसलिए रोक दिया');\n    if (lower(opt.asset) !== lower(INFO.usdc)) throw new Error('टोकन USDC नहीं है, इसलिए रोक दिया');\n    const amount = BigInt(opt.amount);\n    if (amount <= 0n || amount > MAX_SPEND_ATOMIC) throw new Error('कीमत ' + usdc(amount) + ' खर्च की सीमा (' + usdc(MAX_SPEND_ATOMIC) + ') से ज़्यादा है, इसलिए रोक दिया');\n    if (!/^0x[0-9a-fA-F]{40}$/.test(ex.seller || '') || !/^0x[0-9a-fA-F]{64}$/.test(ex.terms || '') || !/^0x[0-9a-fA-F]{64}$/.test(ex.secret || '')) throw new Error('402 जवाब अधूरा है');\n    const text = 'aic-x402-v3|' + url + '|' + (ex.acceptance ? JSON.stringify(ex.acceptance) : '') + '|';\n    if (ex.termsText !== text || (await termsOf(ex.secret, text)) !== lower(ex.terms)) throw new Error('terms, सूची और secret मेल नहीं खाते, इसलिए रोक दिया');\n    if (lower(ex.seller) === lower(account)) throw new Error('आप खुद से नहीं खरीद सकते। MetaMask में खरीदार वाला खाता (Account 2) चुनें।');\n    const bal = BigInt(await ethCall(INFO.usdc, SEL.balanceOf + pad(account)));\n    if (bal < amount) throw new Error('USDC कम है: आपके पास ' + usdc(bal) + ' है, चाहिए ' + usdc(amount));\n    st.done('पैसा ' + short(INFO.escrow) + ' (AIC एस्क्रो) में जाएगा, बेचने वाला ' + short(ex.seller) + (ex.acceptance ? '। सौदे की शर्त: जवाब में ' + esc(ex.acceptance.required.join(', ')) + ' होना चाहिए' : '')); st = null;\n\n    // approve: सिर्फ़ इस सौदे जितनी रकम की अनुमति\n    const allow = BigInt(await ethCall(INFO.usdc, SEL.allowance + pad(account) + pad(INFO.escrow)));\n    if (allow < amount) {\n      st = step('USDC की अनुमति (approve ' + usdc(amount) + '), MetaMask में Confirm करें');\n      const ra = await sendTx(INFO.usdc, SEL.approve + pad(INFO.escrow) + encUint(amount), 'approve');\n      st.done(txLink(ra.transactionHash)); st = null;\n    }\n\n    // createDeal: पैसा एस्क्रो में\n    st = step('एस्क्रो में पैसा जमा (createDeal), MetaMask में Confirm करें');\n    const rc = await sendTx(INFO.escrow, SEL.createDeal + pad(ex.seller) + encUint(amount) + pad(ex.terms), 'createDeal');\n    const dealId = dealIdFromReceipt(rc, ex.seller, ex.terms);\n    st.done('सौदा #' + dealId + ' · ' + txLink(rc.transactionHash)); st = null;\n\n    const p = { dealId: String(dealId), buyer: account, pair, url, amount: amount.toString(), tx: rc.transactionHash, resource: pr.resource, accepted: opt, createdAt: Date.now(), data: null, localHash: null, serverHash: null };\n    savePurchase(p);\n\n    st = step('भुगतान का सबूत भेजा (PAYMENT-SIGNATURE), डेटा का इंतज़ार');\n    await fetchData(p);\n    st.done('डेटा मिला, हैश ' + p.localHash.slice(0, 12) + '…'); st = null;\n    step('अब बेचने वाले के पेज से deliver करवाएँ, फिर नीचे \"जाँचें\" दबाएँ').done();\n  } catch (e) {\n    if (st) st.fail();\n    showBuyError(errText(e));\n  } finally {\n    $('btnBuy').disabled = false;\n    renderPurchases();\n    refreshWallet().catch(() => {});\n  }\n}\n\nfunction dealIdFromReceipt(rc, seller, terms) {\n  for (const l of rc.logs || []) {\n    if (lower(l.address) !== lower(INFO.escrow) || !l.topics || lower(l.topics[0]) !== TOPIC_DEAL_CREATED) continue;\n    if (lower(l.topics[2]) !== '0x' + pad(account) || lower(l.topics[3]) !== '0x' + pad(seller)) continue;\n    if ('0x' + word(l.data, 1) !== lower(terms)) continue;\n    return BigInt(l.topics[1]).toString();\n  }\n  throw new Error('लेन-देन की रसीद में DealCreated नहीं मिला');\n}\n\nasync function fetchData(p) {\n  const msg = { x402Version: 2, resource: p.resource, accepted: p.accepted, payload: { dealId: p.dealId, transaction: p.tx, secret: p.accepted.extra.secret, buyer: p.buyer } };\n  $('psJson').textContent = JSON.stringify(msg, null, 2);\n  const r = await fetch(p.url, { headers: { 'PAYMENT-SIGNATURE': b64encode(JSON.stringify(msg)) }, cache: 'no-store' });\n  if (r.status !== 200) {\n    let why = 'HTTP ' + r.status;\n    try {\n      const prH = r.headers.get('PAYMENT-REQUIRED');\n      if (prH) why += ': ' + JSON.parse(b64decode(prH)).error;\n      else { const j = await r.json(); if (j.error) why += ': ' + j.error; }\n    } catch (_) {}\n    throw new Error('सर्वर ने डेटा नहीं दिया (' + why + ')। पैसा एस्क्रो में सुरक्षित है। थोड़ी देर बाद \"डेटा फिर से लें\" दबाएँ।');\n  }\n  const bytes = new Uint8Array(await r.arrayBuffer());\n  const rsH = r.headers.get('PAYMENT-RESPONSE');\n  const rs = rsH ? JSON.parse(b64decode(rsH)) : null;\n  $('rsJson').textContent = rs ? JSON.stringify(rs, null, 2) : '(PAYMENT-RESPONSE हेडर नहीं मिला)';\n  p.data = new TextDecoder().decode(bytes);\n  p.localHash = await sha256Hex(bytes);\n  p.serverHash = rs && rs.extensions && rs.extensions['aic-escrow'] ? rs.extensions['aic-escrow'].reportHash : null;\n  savePurchase(p);\n}\n\n// ---- जवाब पूरा है या नहीं: माँगी हुई सूची में से क्या नहीं आया (सर्वर से पूछे बिना, यहीं जाँच) ----\nfunction missingIn(p) {\n  const list = p.accepted && p.accepted.extra && p.accepted.extra.acceptance;\n  if (!list || !p.data) return null;\n  let v; try { v = [JSON.parse(p.data)]; } catch (_) { v = []; }\n  for (const k of String(list.observe).split('.').flatMap((x) => x.split(/(?=\\[\\])/))) v = v.flatMap((x) => (k === '[]' ? (Array.isArray(x) ? x : []) : x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, k) ? [x[k]] : []));\n  const seen = v.filter((x) => x !== null && typeof x !== 'object').map(String);\n  return list.required.filter((x) => !seen.includes(x));\n}\nfunction coverHtml(p) {\n  const m = missingIn(p);\n  if (!m) return '';\n  return m.length ? '<div class=\"small bad\">✗ जवाब अधूरा है, ये नहीं आए: ' + esc(m.join(', ')) + '</div>'\n                  : '<div class=\"small ok\">✓ जवाब पूरा है: ' + esc(p.accepted.extra.acceptance.required.join(', ')) + '</div>';\n}\n\n// ---- खरीद की सूची (इसी ब्राउज़र में याद रहती है) ----\nfunction loadPurchases() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (_) { return []; } }\nfunction savePurchase(p) {\n  PURCHASES = PURCHASES.filter((x) => !(x.dealId === p.dealId && lower(x.buyer) === lower(p.buyer)));\n  PURCHASES.unshift(p);\n  PURCHASES = PURCHASES.slice(0, 50);\n  try { localStorage.setItem(STORE_KEY, JSON.stringify(PURCHASES)); } catch (_) {}\n}\n\nfunction renderPurchases() {\n  const box = $('purchases');\n  if (!account) { box.innerHTML = '<p class=\"muted\">पहले MetaMask जोड़ें।</p>'; return; }\n  const list = PURCHASES.filter((p) => lower(p.buyer) === lower(account));\n  if (!list.length) { box.innerHTML = '<p class=\"muted\">इस खाते से अभी कोई खरीद नहीं।</p>'; return; }\n  box.innerHTML = list.map((p) =>\n    '<div class=\"purchase\" id=\"p-' + esc(p.dealId) + '\">' +\n      '<div><b>सौदा #' + esc(p.dealId) + '</b> · ' + esc(p.pair) + ' · ' + usdc(p.amount) + ' · ' + txLink(p.tx) + '</div>' +\n      '<div class=\"status\" id=\"s-' + esc(p.dealId) + '\"><span class=\"spin\"></span> ब्लॉकचेन पर स्थिति देख रहे हैं…</div>' +\n      '<pre>' + esc(p.data || '(डेटा अभी नहीं मिला)') + '</pre>' + coverHtml(p) +\n      '<div class=\"small\">आपको मिले डेटा का हैश: <code>' + esc(p.localHash || '—') + '</code><br>ब्लॉकचेन पर दर्ज हैश: <code id=\"h-' + esc(p.dealId) + '\">…</code></div>' +\n      '<div id=\"a-' + esc(p.dealId) + '\"></div>' +\n    '</div>').join('');\n  for (const p of list) refreshCard(p);\n}\n\nasync function readDeal(id) {\n  const raw = await ethCall(INFO.escrow, SEL.deals + encUint(id));\n  return { buyer: '0x' + word(raw, 0).slice(24), seller: '0x' + word(raw, 1).slice(24), amount: BigInt('0x' + word(raw, 2)), terms: '0x' + word(raw, 3), report: '0x' + word(raw, 4), createdAt: Number(BigInt('0x' + word(raw, 5))), deliverBy: Number(BigInt('0x' + word(raw, 6))), reviewBy: Number(BigInt('0x' + word(raw, 7))), status: Number(BigInt('0x' + word(raw, 11))) };\n}\n\nasync function refreshCard(p) {\n  const sBox = $('s-' + p.dealId), hBox = $('h-' + p.dealId), aBox = $('a-' + p.dealId);\n  if (!sBox) return;\n  let d;\n  try { d = await readDeal(p.dealId); }\n  catch (e) { sBox.innerHTML = '<span class=\"bad\">स्थिति नहीं पढ़ पाए: ' + esc(errText(e)) + '</span>'; aBox.innerHTML = ''; addBtn(aBox, 'जाँचें', '', () => refreshCard(p)); return; }\n  const now = Math.floor(Date.now() / 1000);\n  const empty = /^0x0{64}$/.test(d.report);\n  const match = !empty && p.localHash && lower(d.report) === lower(p.localHash);\n  const good = match && !(missingIn(p) || []).length; // हैश भी मिले और कुछ छूटा भी न हो\n  hBox.textContent = empty ? '(अभी दर्ज नहीं)' : d.report;\n  let html = 'स्थिति: <b>' + esc(STATUS_HI[d.status] || d.status) + '</b>';\n  aBox.innerHTML = '';\n  if (!p.data) addBtn(aBox, 'डेटा फिर से लें', 'primary', async (b) => { b.disabled = true; try { await fetchData(p); } catch (e) { alertBox(aBox, errText(e)); } renderPurchases(); });\n  if (d.status === 1) {\n    const end = d.deliverBy;\n    if (now <= end) html += '<br>बेचने वाले के पास हैश दर्ज (deliver) करने के लिए ' + timeLeft(end - now) + ' बचे हैं।';\n    else {\n      html += '<br><span class=\"warn\">deliver का समय निकल गया। आप अपना पैसा वापस ले सकते हैं।</span>';\n      addBtn(aBox, 'पैसा वापस लें (refundNoDelivery)', 'danger', (b) => act(b, p, SEL.refundNoDelivery + encUint(p.dealId), 'refundNoDelivery'));\n    }\n  } else if (d.status === 2) {\n    const end = d.reviewBy;\n    html += match ? '<br><b class=\"ok\">✓ हैश मेल खाता है: आपको वही डेटा मिला जो बेचने वाले ने ब्लॉकचेन पर दर्ज किया।</b>'\n                  : '<br><b class=\"bad\">✗ हैश मेल नहीं खाता! मिला हुआ डेटा और दर्ज हैश अलग हैं।</b>';\n    if (match && !good) html += '<br><b class=\"bad\">✗ पर जवाब अधूरा है। ऑफ़र में लिखी हर चीज़ नहीं आई, इसलिए शिकायत का बटन दबाएँ।</b>';\n    if (now <= end) {\n      html += '<br>जाँच का समय बचा: ' + timeLeft(end - now);\n      if (good) addBtn(aBox, 'Confirm: पैसा बेचने वाले को छोड़ें', 'primary', (b) => act(b, p, SEL.confirm + encUint(p.dealId), 'confirm'));\n      addBtn(aBox, 'शिकायत करें (dispute)', good ? '' : 'danger', (b) => {\n        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'पक्का? शिकायत के लिए फिर दबाएँ'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'शिकायत करें (dispute)'; }, 6000); return; }\n        act(b, p, SEL.dispute + encUint(p.dealId), 'dispute');\n      });\n    } else html += '<br>जाँच का समय निकल गया। अब बेचने वाला पैसा ले सकता है।';\n  } else if (d.status === 3) html += '<br>अब इस सौदे का जज फ़ैसला करेगा।';\n  sBox.innerHTML = html;\n  addBtn(aBox, 'जाँचें', '', () => { sBox.innerHTML = '<span class=\"spin\"></span> देख रहे हैं…'; refreshCard(p); });\n}\n\nfunction addBtn(box, text, cls, fn) { const b = document.createElement('button'); b.textContent = text; if (cls) b.className = cls; b.onclick = () => fn(b); box.appendChild(b); return b; }\nfunction alertBox(box, msg) { const d = document.createElement('div'); d.className = 'error'; d.textContent = msg; box.appendChild(d); }\nasync function act(btn, p, data, label) {\n  btn.disabled = true; btn.textContent = label + ': MetaMask में Confirm करें…';\n  try { await sendTx(INFO.escrow, data, label); await refreshCard(p); refreshWallet().catch(() => {}); }\n  catch (e) { btn.disabled = false; btn.textContent = label + ' (फिर से)'; alertBox(btn.parentElement, errText(e)); }\n}\n\n// ---- शुरुआत ----\nasync function init() {\n  try {\n    INFO = await (await fetch('/aic/info', { cache: 'no-store' })).json();\n    $('btnBuy').textContent = 'खरीदें (' + INFO.price + ')';\n    let html = 'कीमत: <b>' + esc(INFO.price) + '</b> · एस्क्रो: ' + addrLink(INFO.escrow) + (INFO.contract.version ? ' (' + esc(INFO.contract.version) + ')' : '') + ' · बेचने वाला: ' + addrLink(INFO.seller);\n    if (INFO.warnings && INFO.warnings.length) html += '<br><span class=\"warn\">सर्वर की चेतावनी: ' + esc(INFO.warnings.join(' | ')) + '</span>';\n    $('serverInfo').innerHTML = html;\n  } catch (e) {\n    $('serverInfo').innerHTML = '<span class=\"bad\">सर्वर से जानकारी नहीं मिली। थोड़ी देर बाद पेज दोबारा खोलें।</span>';\n    return;\n  }\n  $('btnConnect').onclick = connect;\n  $('btnBuy').onclick = buy;\n  if (window.ethereum && window.ethereum.on) {\n    window.ethereum.on('accountsChanged', (a) => { account = a && a[0] ? lower(a[0]) : null; $('btnConnect').textContent = account ? 'जुड़ा हुआ: ' + short(account) : 'MetaMask जोड़ें'; refreshWallet().catch(() => {}); renderPurchases(); });\n    window.ethereum.on('chainChanged', () => location.reload());\n  }\n}\ninit();\n</script>\n</body>\n</html>\n";
const SELLER_HTML = "<!doctype html>\n<html lang=\"hi\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>AIC x402 — बेचने वाला</title>\n<style>\n  :root { --bg:#f5f6fa; --card:#ffffff; --ink:#1c2230; --muted:#5d6678; --line:#e1e5ee; --pri:#1f4fd8; --pri-ink:#ffffff; --ok:#0d7f45; --bad:#c42b2b; --warn:#9a5800; --code:#f0f2f7; --errbg:#fdeeee; --errline:#f3c4c4; }\n  @media (prefers-color-scheme: dark) { :root { --bg:#0e1218; --card:#161b24; --ink:#e6e9ef; --muted:#9aa3b3; --line:#283041; --pri:#6b95ff; --pri-ink:#0b0f16; --ok:#3cc47e; --bad:#ff6b6b; --warn:#f0a948; --code:#10151d; --errbg:#2a1414; --errline:#5a2424; } }\n  * { box-sizing: border-box; }\n  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.65 \"Nirmala UI\",\"Noto Sans Devanagari\",\"Segoe UI\",system-ui,sans-serif; }\n  header { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 20px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; z-index:5; }\n  .brand { font-weight:700; font-size:20px; } .brand span { color:var(--pri); }\n  nav a { margin-left:8px; color:var(--muted); text-decoration:none; padding:6px 12px; border-radius:8px; }\n  nav a.on { background:var(--pri); color:var(--pri-ink); }\n  main { max-width:880px; margin:0 auto; padding:20px 16px 32px; }\n  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px 20px; margin-bottom:16px; }\n  h1 { font-size:22px; margin:0 0 8px; line-height:1.4; } h2 { font-size:18px; margin:0 0 12px; }\n  p { margin:6px 0; }\n  button { font:inherit; border-radius:10px; border:1px solid var(--line); background:var(--card); color:var(--ink); padding:9px 16px; cursor:pointer; margin:4px 6px 4px 0; }\n  button.primary { background:var(--pri); color:var(--pri-ink); border-color:var(--pri); font-weight:600; }\n  button:disabled { opacity:.5; cursor:not-allowed; }\n  .muted { color:var(--muted); } .small { font-size:14px; }\n  .ok { color:var(--ok); } .bad { color:var(--bad); } .warn { color:var(--warn); }\n  .grid { display:grid; grid-template-columns:max-content 1fr; gap:4px 14px; margin-top:10px; }\n  .deal { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:12px; }\n  .error { background:var(--errbg); color:var(--bad); border:1px solid var(--errline); padding:10px 12px; border-radius:10px; margin:10px 0; }\n  code { font:12.5px ui-monospace,Consolas,monospace; word-break:break-all; }\n  .spin { display:inline-block; width:12px; height:12px; border:2px solid var(--line); border-top-color:var(--pri); border-radius:50%; animation:sp .8s linear infinite; vertical-align:-1px; }\n  @keyframes sp { to { transform:rotate(360deg); } }\n  a { color:var(--pri); }\n  footer { text-align:center; padding:4px 16px 28px; }\n  @media (max-width:560px) { .grid { grid-template-columns:1fr; } header { padding:10px 16px; } }\n</style>\n</head>\n<body>\n<header>\n  <div class=\"brand\">AIC <span>x402</span></div>\n  <nav><a href=\"/buyer\">खरीदार</a><a href=\"/seller\" class=\"on\">बेचने वाला</a></nav>\n</header>\n<main>\n  <section class=\"card\">\n    <h1>बेचने वाले का पेज</h1>\n    <p>इस बेचने वाले के ब्लॉकचेन पर बने सौदे नीचे दिखेंगे (आख़िरी 25 तक)। हर सौदे के लिए <b>deliver</b> दबाकर डेटा का हैश ब्लॉकचेन पर दर्ज करें। यही आपका सबूत है कि आपने कौन सा डेटा दिया। सौदा बनने के <b>24 घंटे के अंदर</b> deliver करना ज़रूरी है, वरना खरीदार पैसा वापस ले सकता है और आपकी “समय पर नहीं दिया” वाली गिनती (late) बढ़ेगी।</p>\n    <p class=\"warn small\"><b>ध्यान:</b> AI Credit अभी प्रयोग में है। नए नकली खातों से यह नहीं बढ़ता, पर यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे गारंटी न मानें।<br>AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Do not treat it as a guarantee.</p>\n    <p id=\"serverInfo\" class=\"muted small\">सर्वर से जानकारी ली जा रही है…</p>\n  </section>\n\n  <section class=\"card\">\n    <h2>1. वॉलेट</h2>\n    <button id=\"btnConnect\" class=\"primary\">MetaMask जोड़ें</button>\n    <div id=\"wallet\" class=\"small\"></div>\n  </section>\n\n  <section class=\"card\">\n    <h2>2. सौदे</h2>\n    <button id=\"btnRefresh\" disabled>ताज़ा करें</button>\n    <div id=\"deals\"><p class=\"muted\">पहले MetaMask जोड़ें।</p></div>\n  </section>\n</main>\n<footer class=\"muted small\">AIC x402 v0.9.1 (ऑनलाइन, कॉन्ट्रैक्ट v1.4) · कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं, सिर्फ़ बहुत छोटी रकम से परखें।</footer>\n\n<script>\n'use strict';\nconst SEL = {\n  balanceOf: '0x70a08231', deals: '0x03988f84', dealsCount: '0x3bf251b9', deliver: '0xd9b42a7f', claimAfterReview: '0xf75c1454',\n  reputation: '0xb9f79451', deliverWindow: '0xcd89c3e1', reviewWindow: '0x9ca4218f',\n};\nconst STATUS_HI = ['सौदा नहीं मिला', 'पैसा एस्क्रो में (Funded)', 'हैश दर्ज हुआ (Delivered)', 'शिकायत दर्ज (Disputed)', 'पूरा: पैसा आपको मिला (Released)', 'पैसा खरीदार को वापस गया (Refunded)'];\nconst $ = (id) => document.getElementById(id);\nlet INFO = null, account = null, windows = { deliver: 86400, review: 86400 };\n\nconst strip = (h) => (String(h).startsWith('0x') ? String(h).slice(2) : String(h));\nconst pad = (h) => strip(h).toLowerCase().padStart(64, '0');\nconst encUint = (n) => BigInt(n).toString(16).padStart(64, '0');\nconst word = (hex, i) => strip(hex).slice(i * 64, i * 64 + 64);\nconst lower = (s) => String(s || '').toLowerCase();\nconst short = (a) => (a ? String(a).slice(0, 6) + '…' + String(a).slice(-4) : '');\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nconst esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nfunction usdc(atomic) { const n = BigInt(atomic); const f = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return (n / 1000000n).toString() + (f ? '.' + f : '') + ' USDC'; }\nfunction hexToBytes(h) { const s = strip(h); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }\nconst txLink = (h) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/tx/' + esc(h) + '\">BaseScan</a>';\nconst addrLink = (a) => '<a target=\"_blank\" rel=\"noopener\" href=\"https://basescan.org/address/' + esc(a) + '\">' + esc(short(a)) + '</a>';\nfunction timeLeft(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return (h ? h + ' घंटे ' : '') + m + ' मिनट'; }\n\nfunction provider() { if (!window.ethereum) throw new Error('MetaMask नहीं मिला। Chrome में MetaMask चालू करें और पेज दोबारा खोलें।'); return window.ethereum; }\nconst rpc = (method, params = []) => provider().request({ method, params });\nconst ethCall = (to, data, from) => rpc('eth_call', [from ? { from, to, data } : { to, data }, 'latest']);\nfunction decodeRevert(hex) {\n  try { const h = strip(hex); if (h.startsWith('08c379a0')) { const body = h.slice(8); const len = parseInt(body.slice(64, 128), 16); return 'execution reverted: ' + new TextDecoder().decode(hexToBytes(body.slice(128, 128 + len * 2))); } } catch (_) {}\n  return '';\n}\nfunction errText(e) {\n  if (!e) return 'अनजान गड़बड़';\n  if (e.code === 4001 || e.code === 'ACTION_REJECTED') return 'आपने MetaMask में मना कर दिया (Reject)।';\n  const d = e.data || (e.error && e.error.data);\n  const c = [];\n  if (d && typeof d === 'object') { if (d.message) c.push(d.message); if (typeof d.data === 'string') c.push(decodeRevert(d.data)); }\n  if (typeof d === 'string') c.push(decodeRevert(d));\n  if (e.message) c.push(e.message);\n  const good = c.filter(Boolean);\n  return good.find((x) => /revert/i.test(x)) || good[0] || String(e);\n}\nasync function ensureBase() {\n  if (lower(await rpc('eth_chainId')) === '0x2105') return;\n  try { await rpc('wallet_switchEthereumChain', [{ chainId: '0x2105' }]); }\n  catch (e) {\n    if (e.code === 4902) await rpc('wallet_addEthereumChain', [{ chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }]);\n    else throw e;\n  }\n  if (lower(await rpc('eth_chainId')) !== '0x2105') throw new Error('MetaMask में नेटवर्क \"Base\" चुनें।');\n}\nasync function sendTx(to, data, label) {\n  try { await ethCall(to, data, account); }\n  catch (e) { throw new Error(label + ' फ़ेल हो जाता, इसलिए नहीं भेजा: ' + errText(e)); }\n  let hash;\n  try { hash = await rpc('eth_sendTransaction', [{ from: account, to, data }]); }\n  catch (e) { throw new Error(label + ': ' + errText(e)); }\n  for (let i = 0; i < 120; i++) {\n    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);\n    if (r) { if (r.status !== '0x1') throw new Error(label + ' ब्लॉकचेन पर फ़ेल हुआ: ' + hash); return r; }\n    await sleep(1500);\n  }\n  throw new Error(label + ' की रसीद 3 मिनट में नहीं आई। BaseScan पर देखें: ' + hash);\n}\nconst isSeller = () => account && lower(account) === lower(INFO.seller);\n\nasync function connect() {\n  try {\n    const accs = await rpc('eth_requestAccounts');\n    account = lower(accs[0]);\n    await ensureBase();\n    try {\n      const [dw, rw] = await Promise.all([ethCall(INFO.escrow, SEL.deliverWindow), ethCall(INFO.escrow, SEL.reviewWindow)]);\n      windows = { deliver: Number(BigInt(dw)), review: Number(BigInt(rw)) };\n    } catch (_) {}\n    $('btnConnect').textContent = 'जुड़ा हुआ: ' + short(account);\n    $('btnRefresh').disabled = false;\n    await refreshWallet();\n    await loadDeals();\n  } catch (e) {\n    $('wallet').innerHTML = '<p class=\"bad\">' + esc(errText(e)) + '</p>';\n  }\n}\n\nasync function refreshWallet() {\n  if (!account) return;\n  const [bal, rep] = await Promise.all([ethCall(INFO.usdc, SEL.balanceOf + pad(account)), ethCall(INFO.escrow, SEL.reputation + pad(account))]);\n  let credit = null; // नया AI Credit इसी सर्वर से; कॉन्ट्रैक्ट वाला पुराना अंक नकली खातों से बढ़ सकता है, इसलिए नहीं दिखाते\n  try { credit = (await (await fetch('/aic/agents/' + account)).json()).creditDisplay; } catch (e) { credit = null; }\n  const good = Number(BigInt('0x' + word(rep, 2))), bad = Number(BigInt('0x' + word(rep, 3))), buyers = Number(BigInt('0x' + word(rep, 4))), reg = BigInt('0x' + word(rep, 6)) === 1n;\n  let html = '<div class=\"grid\">' +\n    '<span class=\"muted\">खाता</span><span>' + addrLink(account) + '</span>' +\n    '<span class=\"muted\">USDC</span><span>' + usdc(BigInt(bal)) + '</span>' +\n    '<span class=\"muted\">रेपुटेशन</span><span>AI Credit ' + esc(credit || '?') + ' · good ' + good + ', bad ' + bad + ' · खरीदार ' + buyers + (reg ? '' : ' · <b class=\"bad\">रजिस्टर नहीं</b>') + '</span>' +\n    '</div>';\n  if (!isSeller()) html += '<p class=\"warn\">यह सर्वर का बेचने वाला खाता नहीं है। MetaMask में ' + esc(short(INFO.seller)) + ' वाला खाता चुनें, तभी deliver कर पाएँगे।</p>';\n  $('wallet').innerHTML = html;\n}\n\nasync function readDeal(id) {\n  const raw = await ethCall(INFO.escrow, SEL.deals + encUint(id));\n  return { buyer: '0x' + word(raw, 0).slice(24), seller: '0x' + word(raw, 1).slice(24), amount: BigInt('0x' + word(raw, 2)), report: '0x' + word(raw, 4), createdAt: Number(BigInt('0x' + word(raw, 5))), deliverBy: Number(BigInt('0x' + word(raw, 6))), reviewBy: Number(BigInt('0x' + word(raw, 7))), status: Number(BigInt('0x' + word(raw, 11))) };\n}\n\nasync function loadDeals() {\n  const box = $('deals');\n  box.innerHTML = '<p><span class=\"spin\"></span> सौदे देख रहे हैं…</p>';\n  let count;\n  try { count = Number(BigInt(await ethCall(INFO.escrow, SEL.dealsCount))); }\n  catch (e) { box.innerHTML = '<p class=\"bad\">ब्लॉकचेन से सौदे नहीं पढ़ पाए: ' + esc(errText(e)) + '</p>'; return; }\n  const list = [];\n  for (let i = count - 1; i >= 0 && i >= count - 25; i--) {\n    try {\n      const d = await readDeal(i);\n      if (lower(d.seller) !== lower(INFO.seller)) continue;\n      let rh = null;\n      try { const r = await (await fetch('/aic/report?id=' + i, { cache: 'no-store' })).json(); rh = r.reportHash || null; } catch (_) {}\n      list.push({ dealId: String(i), pair: 'डेमो सिग्नल', amount: d.amount.toString(), buyer: d.buyer, transaction: '', servedAt: d.createdAt * 1000, reportHash: rh || '(हैश नहीं मिला)' });\n    } catch (_) {}\n  }\n  if (!list.length) { box.innerHTML = '<p class=\"muted\">अभी इस बेचने वाले का कोई सौदा नहीं।</p>'; return; }\n  box.innerHTML = list.map((r) =>\n    '<div class=\"deal\" id=\"d-' + esc(r.dealId) + '\">' +\n      '<div><b>सौदा #' + esc(r.dealId) + '</b> · ' + esc(r.pair) + ' · ' + usdc(r.amount) + ' · खरीदार ' + addrLink(r.buyer) + (r.transaction ? ' · ' + txLink(r.transaction) : '') + '</div>' +\n      '<div class=\"small muted\">सौदा बना: ' + esc(new Date(r.servedAt).toLocaleString('hi-IN')) + '</div>' +\n      '<div class=\"small\">इस सौदे के डेटा का हैश: <code>' + esc(r.reportHash) + '</code></div>' +\n      '<div class=\"status\" id=\"s-' + esc(r.dealId) + '\"><span class=\"spin\"></span> स्थिति देख रहे हैं…</div>' +\n      '<div id=\"a-' + esc(r.dealId) + '\"></div>' +\n    '</div>').join('');\n  for (const r of list) refreshDeal(r);\n}\n\nasync function refreshDeal(r) {\n  const sBox = $('s-' + r.dealId), aBox = $('a-' + r.dealId);\n  let d;\n  try { d = await readDeal(r.dealId); }\n  catch (e) { sBox.innerHTML = '<span class=\"bad\">स्थिति नहीं पढ़ पाए: ' + esc(errText(e)) + '</span>'; return; }\n  const now = Math.floor(Date.now() / 1000);\n  let html = 'स्थिति: <b>' + esc(STATUS_HI[d.status] || d.status) + '</b>';\n  aBox.innerHTML = '';\n  if (d.status === 1) {\n    const end = d.deliverBy;\n    if (now <= end) {\n      html += '<br>deliver करने के लिए ' + timeLeft(end - now) + ' बचे हैं।';\n      const b = addBtn(aBox, 'deliver: हैश ब्लॉकचेन पर दर्ज करें', 'primary', (btn) => act(btn, r, SEL.deliver + encUint(r.dealId) + pad(r.reportHash), 'deliver'));\n      b.disabled = !isSeller() || !/^0x[0-9a-fA-F]{64}$/.test(r.reportHash);\n    } else html += '<br><span class=\"warn\">deliver का समय निकल गया। खरीदार पैसा वापस ले सकता है।</span>';\n  } else if (d.status === 2) {\n    html += lower(d.report) === lower(r.reportHash) ? '<br><span class=\"ok\">✓ दर्ज हैश वही है जो सर्वर ने भेजा था।</span>' : '<br><span class=\"bad\">✗ दर्ज हैश सर्वर के हैश से अलग है!</span>';\n    const end = d.reviewBy;\n    if (now <= end) html += '<br>खरीदार की जाँच चल रही है। ' + timeLeft(end - now) + ' बाद, अगर खरीदार कुछ न कहे, तो आप पैसा ले सकते हैं।';\n    else { const b = addBtn(aBox, 'पैसा लें (claimAfterReview)', 'primary', (btn) => act(btn, r, SEL.claimAfterReview + encUint(r.dealId), 'claimAfterReview')); b.disabled = !isSeller(); }\n  } else if (d.status === 3) html += '<br>खरीदार ने शिकायत की है। फ़ैसला इस सौदे का जज करेगा।';\n  sBox.innerHTML = html;\n}\n\nfunction addBtn(box, text, cls, fn) { const b = document.createElement('button'); b.textContent = text; if (cls) b.className = cls; b.onclick = () => fn(b); box.appendChild(b); return b; }\nasync function act(btn, r, data, label) {\n  btn.disabled = true; btn.textContent = label + ': MetaMask में Confirm करें…';\n  try { await sendTx(INFO.escrow, data, label); await refreshDeal(r); refreshWallet().catch(() => {}); }\n  catch (e) { btn.disabled = false; btn.textContent = label + ' (फिर से)'; const d = document.createElement('div'); d.className = 'error'; d.textContent = errText(e); btn.parentElement.appendChild(d); }\n}\n\nasync function init() {\n  try {\n    INFO = await (await fetch('/aic/info', { cache: 'no-store' })).json();\n    let html = 'सर्वर का बेचने वाला: ' + addrLink(INFO.seller) + ' · एस्क्रो: ' + addrLink(INFO.escrow) + (INFO.contract.version ? ' (' + esc(INFO.contract.version) + ')' : '') + ' · कीमत ' + esc(INFO.price);\n    if (INFO.warnings && INFO.warnings.length) html += '<br><span class=\"warn\">सर्वर की चेतावनी: ' + esc(INFO.warnings.join(' | ')) + '</span>';\n    $('serverInfo').innerHTML = html;\n  } catch (e) {\n    $('serverInfo').innerHTML = '<span class=\"bad\">सर्वर से जानकारी नहीं मिली। थोड़ी देर बाद पेज दोबारा खोलें।</span>';\n    return;\n  }\n  $('btnConnect').onclick = connect;\n  $('btnRefresh').onclick = () => { refreshWallet().catch(() => {}); loadDeals(); };\n  if (window.ethereum && window.ethereum.on) {\n    window.ethereum.on('accountsChanged', (a) => { account = a && a[0] ? lower(a[0]) : null; $('btnConnect').textContent = account ? 'जुड़ा हुआ: ' + short(account) : 'MetaMask जोड़ें'; refreshWallet().catch(() => {}); loadDeals(); });\n    window.ethereum.on('chainChanged', () => location.reload());\n  }\n}\ninit();\n</script>\n</body>\n</html>\n";

// Page for a person with a browser wallet: one signature, no gas (Hindi)
const BUY_HTML = `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AIC x402: एक दस्तख़त से ख़रीदें</title>
<style>
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif;background:#f7f8fa;color:#14202b;overflow-wrap:anywhere}
main{max-width:720px;margin:0 auto;padding:22px 16px 48px}h1{font-size:25px;line-height:1.3;margin:4px 0 6px}h2{font-size:18px;margin:0 0 8px}
.soft{color:#5b6b7a;font-size:14px}.card{background:#fff;border:1px solid #dde3ea;border-radius:12px;padding:14px 16px;margin:12px 0}
.warn{background:#fff6e0;border-color:#f0c36d}a{color:#0b62c4}.ok{color:#14804a}.no{color:#b3261e}
code,pre{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;overflow-wrap:anywhere}
pre{background:#0f1720;color:#e6edf3;border-radius:10px;padding:12px 14px;white-space:pre-wrap;margin:8px 0}
button{background:#0b62c4;color:#fff;border:0;border-radius:10px;padding:11px 16px;font-size:16px;font-weight:600;cursor:pointer;margin:4px 6px 4px 0}
button:disabled{background:#b8c4d0;cursor:default}button.plain{background:#fff;color:#0b2a44;border:1px solid #9fb4c8}
#msg{min-height:1.6em;font-weight:600;position:sticky;bottom:0;margin:0;padding:10px 0;background:#f7f8fa}
</style>
</head>
<body><main>
<p class="soft"><a href="/">AIC x402</a></p>
<h1>एक दस्तख़त से ख़रीदें</h1>
<p>न बॉन्ड, न गैस, न रजिस्टर होना। MetaMask में एक दस्तख़त, और डेटा आ जाता है। पैसा AIC के कॉन्ट्रैक्ट में रुकता है। गड़बड़ हो तो एक दिन के अंदर शिकायत कर सकते हैं।</p>
<p class="soft">Buy with one signature: no bond, no gas, no registration. The money waits in the AIC contract, and you can complain within the review time.</p>
<div class="card warn"><b>टेस्ट मोड।</b> कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए हैं। बहुत छोटी रकम ही रखें। <span class="soft">Test mode, not audited, tiny amounts only.</span></div>

<div class="card"><h2>दुकान</h2><div id="shop">देख रहे हैं…</div></div>

<div class="card"><h2>1. वॉलेट</h2>
<button id="connect">MetaMask जोड़ें</button> <span id="who" class="soft"></span></div>

<div class="card"><h2>2. ख़रीदें</h2>
<button id="buy" disabled>ख़रीदें</button>
<p class="soft">MetaMask में "Signature request" खुलेगा, ट्रांजैक्शन नहीं। उसमें <b>to</b> की जगह कॉन्ट्रैक्ट का पता और <b>value</b> की जगह दाम दिखता है (5000 = 0.005 USDC)।</p>
<div id="result" hidden></div></div>

<div class="card" id="after" hidden><h2>3. डेटा कैसा है?</h2>
<p id="dealline"></p>
<button id="good">सही है: बेचने वाले को पैसा दो</button>
<button id="wrong" class="plain">गलत है: शिकायत करो</button>
<p class="soft" id="stake"></p></div>

<p id="msg" role="status"></p>
</main>
<script>
const $ = (id) => document.getElementById(id);
const say = (text, bad) => { $('msg').textContent = text; $('msg').className = bad ? 'no' : 'ok'; };
const b64 = (s) => { let x = ''; for (const c of new TextEncoder().encode(s)) x += String.fromCharCode(c); return btoa(x); };
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const usdc = (n) => (Number(n) / 1e6) + ' USDC';
const link = (path, text) => { const a = document.createElement('a'); a.href = 'https://basescan.org/' + path; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
const TODO = {
  setting: 'सेटिंग अधूरी है', contract: 'कॉन्ट्रैक्ट का पता सही नहीं है', paused: 'कॉन्ट्रैक्ट अभी रोका हुआ है', price: 'दाम कॉन्ट्रैक्ट की सीमा से बाहर है', rpc: 'Base से जवाब नहीं आया, थोड़ी देर में फिर देखिए',
  moving: 'दुकान नए कॉन्ट्रैक्ट में जा रही है, कुछ सेकंड रुकिए', full: 'दुकान में अभी जितने सौदे खुले रह सकते हैं, उतने खुले हैं; थोड़ी देर बाद देखिए',
  gas: 'दुकान के खाते में थोड़ा ETH चाहिए (Base पर, 0.0001 काफ़ी है)', bond: 'दुकान के खाते में जमानत के लिए 0.1 USDC चाहिए (Base पर)', joining: 'दुकान अपने आप जुड़ रही है, कुछ सेकंड रुकिए', bondlow: 'शिकायत हारने से दुकान की जमानत कम हो गई है',
};
let info = null, me = null, dealId = new URLSearchParams(location.search).get('deal');

async function shop() {
  try { info = await (await fetch('/aic/info')).json(); } catch { $('shop').textContent = 'सर्वर से जवाब नहीं आया, पेज दोबारा खोलिए।'; return; }
  const s = info.sale, box = $('shop');
  box.textContent = '';
  if (!s) { box.textContent = 'यह दुकान अभी इस तरीके से नहीं बेचती।'; return; }
  const line = document.createElement('div');
  if (s.ready) {
    line.innerHTML = '<b class="ok">खुली है।</b> ';
    line.append(info.product.name + ', दाम ' + info.price + '. ');
  } else {
    line.innerHTML = '<b class="no">अभी बंद है:</b> ';
    line.append(s.todo.map((t) => TODO[t.code] || t.text).join('; ') + '. ');
    if (s.todo.some((t) => ['joining', 'moving', 'rpc'].includes(t.code))) setTimeout(shop, 6000);
  }
  box.append(line);
  if (s.seller) { const p = document.createElement('div'); p.className = 'soft'; p.append('दुकान का खाता: ', link('address/' + s.seller, s.seller), ' · कॉन्ट्रैक्ट: ', link('address/' + s.contract, s.contract)); box.append(p); }
  if (s.todo && s.todo.length) { const p = document.createElement('div'); p.className = 'soft'; p.textContent = s.todo.map((t) => t.text).join('; '); box.append(p); }
  $('buy').disabled = !(me && s.ready);
}

async function sign(typed) { return ethereum.request({ method: 'eth_signTypedData_v4', params: [me, JSON.stringify(typed)] }); }
async function run(button, work) {
  button.disabled = true;
  try { await work(); }
  catch (e) { say(e && e.code === 4001 ? 'आपने MetaMask में मना किया। कुछ नहीं कटा।' : (e && e.message) || String(e), true); }
  button.disabled = false;
}

$('connect').onclick = () => run($('connect'), async () => {
  if (!window.ethereum) throw new Error('इस ब्राउज़र में MetaMask नहीं मिला।');
  [me] = await ethereum.request({ method: 'eth_requestAccounts' });
  await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] });
  $('who').textContent = me;
  say('वॉलेट जुड़ गया।');
  await shop();
  if (dealId) await showDeal();
});
if (window.ethereum && ethereum.on) ethereum.on('accountsChanged', (a) => { me = a[0] || null; $('who').textContent = me || ''; $('buy').disabled = !(me && info && info.sale && info.sale.ready); });

$('buy').onclick = () => run($('buy'), async () => {
  say('दाम पूछ रहे हैं…');
  const first = await fetch(info.resource), head = first.headers.get('PAYMENT-REQUIRED');
  if (first.status !== 402 || !head) throw new Error('दुकान ने दाम नहीं बताया (HTTP ' + first.status + ')');
  const offer = JSON.parse(unb64(head)), a = offer.accepts.find((x) => x.scheme === 'exact' || x.scheme === 'aic-bound');
  if (!a) throw new Error('दुकान अभी इस तरीके से नहीं बेच रही। पेज दोबारा खोलिए।');
  if (Number(a.amount) > 50000) throw new Error('दाम 0.05 USDC से ज़्यादा है, इसलिए यह पेज नहीं ख़रीदेगा।');
  const random = '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''), bound = a.scheme === 'aic-bound', kind = bound ? 'ReceiveWithAuthorization' : 'TransferWithAuthorization';
  let nonce = random;
  if (bound) { // कॉन्ट्रैक्ट ख़ुद वह संख्या बनाता है, जो इस भुगतान को इसी दुकान और इन्हीं शर्तों से जोड़ती है
    const q = a.extra.aic.offer.payload; nonce = await ethereum.request({ method: 'eth_call', params: [{ to: a.payTo, data: '0x77ac304a' + q.seller.slice(2).toLowerCase().padStart(64, '0') + q.terms.slice(2) + '0'.repeat(64) + random.slice(2) }, 'latest'] });
    if (!/^0x[0-9a-f]{64}$/i.test(nonce)) throw new Error('Base से जवाब नहीं आया, दोबारा दबाइए।');
  }
  const authorization = { from: me, to: a.payTo, value: a.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + a.maxTimeoutSeconds), nonce };
  const f = (name, type) => ({ name, type });
  say('MetaMask में दस्तख़त कीजिए।');
  const signature = await sign({
    domain: { name: a.extra.name, version: a.extra.version, chainId: 8453, verifyingContract: a.asset },
    types: {
      EIP712Domain: [f('name', 'string'), f('version', 'string'), f('chainId', 'uint256'), f('verifyingContract', 'address')],
      [kind]: [f('from', 'address'), f('to', 'address'), f('value', 'uint256'), f('validAfter', 'uint256'), f('validBefore', 'uint256'), f('nonce', 'bytes32')],
    },
    primaryType: kind, message: authorization,
  });
  say('Base पर पक्का हो रहा है, 5 से 20 सेकंड…');
  const header = b64(JSON.stringify({ x402Version: 2, resource: offer.resource, accepted: a, payload: { signature, authorization, ...(bound ? { random } : {}) } }));
  let res, text;
  for (let i = 0; i < 4; i++) { // the same signature again is safe: nobody pays twice
    res = await fetch(info.resource, { headers: { 'PAYMENT-SIGNATURE': header } }); text = await res.text();
    if (res.status !== 503) break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  if (res.status !== 200) { let why = text; try { why = JSON.parse(text).error; } catch { /* plain text */ } throw new Error('नहीं हुआ: ' + why); }
  const paid = JSON.parse(unb64(res.headers.get('PAYMENT-RESPONSE'))), x = paid.extensions.aic;
  const hash = '0x' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
  const box = $('result'); box.hidden = false; box.textContent = '';
  const pre = document.createElement('pre'); pre.textContent = text;
  const p = document.createElement('p'); p.className = 'soft';
  p.append(hash === x.reportHash ? 'हैश मिला: यही जवाब सौदे में लिखा है। ' : 'ध्यान: हैश नहीं मिला! ', link('tx/' + paid.transaction, 'ट्रांजैक्शन देखें'));
  box.append(pre, p);
  dealId = x.dealId;
  say('हो गया। ' + usdc(paid.amount) + ' सौदा #' + dealId + ' में रुके हैं, गैस नहीं लगी।');
  await showDeal();
});

async function showDeal() {
  const r = await fetch('/aic/deal?id=' + encodeURIComponent(dealId)), d = await r.json();
  if (!r.ok) throw new Error(d.error);
  $('after').hidden = false;
  $('dealline').textContent = 'सौदा #' + d.dealId + ' · ' + usdc(d.amountAtomic) + ' · हालत: ' + ({ Delivered: 'डेटा मिल गया, आपके जवाब का इंतज़ार', Released: 'पैसा बेचने वाले को मिल गया', Disputed: 'शिकायत दर्ज है, जज फ़ैसला करेगा', Refunded: 'पैसा वापस मिल गया' }[d.status] || d.status);
  const mine = me && d.buyer.toLowerCase() === me.toLowerCase() && !!d.confirm;
  $('good').hidden = $('wrong').hidden = !mine;
  $('stake').textContent = mine ? 'शिकायत में ' + usdc(d.complaintStakeAtomic) + ' जमानत लगती है: शिकायत सही निकली या 7 दिन में फ़ैसला न हुआ तो वापस, झूठी निकली तो बेचने वाले को। कुछ न दबाएँ तो समय पूरा होने पर बेचने वाला पैसा ले लेगा।' : '';
}
async function act(name, done) {
  const d = await (await fetch('/aic/deal?id=' + encodeURIComponent(dealId))).json();
  if (!d[name]) throw new Error('इस सौदे में अब यह नहीं हो सकता।');
  say('MetaMask में दस्तख़त कीजिए।');
  const signature = await sign(d[name].sign);
  say('भेज रहे हैं…');
  const r = await fetch('/aic/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d[name].send, signature }) }), j = await r.json();
  if (!j.ok) throw new Error('नहीं हुआ: ' + j.error);
  say(done);
  await showDeal();
}
$('good').onclick = () => run($('good'), () => act('confirm', 'पैसा बेचने वाले को मिल गया। गैस नहीं लगी।'));
$('wrong').onclick = () => run($('wrong'), () => act('dispute', 'शिकायत दर्ज हो गई। गैस नहीं लगी।'));
shop();
</script>
</body></html>`;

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
// दो कॉन्ट्रैक्ट, एक ही खाता: पुराने v1.5 का सौदा n यहाँ n ही रहता है, नए v1.6 का सौदा n यहाँ 1600000 + n। इसलिए पुराने पहले, नए बाद में, और नंबर कभी नहीं मिलते।
const ERA = 1600000;
const low = (a) => String(a).toLowerCase();
const pairKey = (b, s) => b * 1048576 + s;
const eraKey = (id, k) => (id < ERA ? 0 : 2 ** 44) + k; // हर कॉन्ट्रैक्ट अपनी गिनती बताता है, इसलिए मिलान भी अलग-अलग
// असली हिसाब। रकम और क्रेडिट पूरे अंक हैं (6 दशमलव वाला USDC), इसलिए नतीजा हर जगह एक ही आता है।
// rows: [सौदा, खरीदार का नंबर, बेचने वाले का नंबर, रकम, 0 पैसा मिला | 1 खरीदार शिकायत हारा | 2 बेचने वाला हारा], names: पते, isRoot(i)
// confirmed: Map(जोड़ी -> खरीदार ने ख़ुद कितने सौदे माने); जो जोड़ी न हो, उसके सारे माने हुए। bad: Map(बेचने वाला -> जज से हारी); जो न हो, उसकी सारी हारी हुई।
// fell: Map(खरीदार -> जज से हारी शिकायतें), वैसे ही। तीनों की चाबी eraKey से बनती है, यानी हर कॉन्ट्रैक्ट की अलग।
function creditFold(rows, names, isRoot, confirmed = null, bad = null, fell = null) {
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
  drop(confirmed, 0, (r) => eraKey(r[0], pairKey(r[1], r[2])), (x, y) => y[3] - x[3] || x[0] - y[0]);
  drop(bad, 2, (r) => eraKey(r[0], r[2]), (x, y) => x[0] - y[0]);
  drop(fell, 1, (r) => eraKey(r[0], r[1]), (x, y) => x[0] - y[0]); // v1.6: जाँच पास हो और जज चुप रहे, तो पैसा बेचने वाले को जाता है, पर खरीदार हारा नहीं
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

// ---- चेन से पढ़ना। read([{ old, data }]) उतने ही जवाब (hex) लौटाए, गड़बड़ हो तो throw करे। old = true: पुराने v1.5 से पूछो, वरना v1.6 से। ----
const CREDIT_MAX = 2500, CREDIT_CHUNK = 80, BOOK_KEY = 'credit:book16';
const CREDIT_SEL = { deals: '0x03988f84', pairDeals: '0x201aa6b5', agents: '0xfd66091e' };
async function creditRead(read, list) {
  const out = [];
  for (let k = 0; k < list.length; k += CREDIT_CHUNK) out.push(...await read(list.slice(k, k + CREDIT_CHUNK)));
  return out;
}
const pad64 = (x) => x.padStart(64, '0');
// निपटे सौदों की किताब: { n: v1.5 में यहाँ तक देखे, m: v1.6 में यहाँ तक, o: इनमें से अभी खुले, a: पते, d: rows }
// counts = [v1.5 में कुल सौदे, v1.6 में कुल सौदे]; पहला 0 हो, तो सिर्फ़ नया कॉन्ट्रैक्ट पढ़ा जाता है।
// निपटा सौदा कभी नहीं बदलता, इसलिए दोबारा पढ़ना नहीं पड़ता। prev = इसी वर्कर की पिछली किताब, kv = सबकी साझी किताब।
// have = जो सौदे वर्कर पहले ही पढ़ चुका। save = KV में लिखने की इजाज़त (25 नए निपटे सौदों पर एक बार)।
async function creditBook(read, counts, { have = [], prev = null, kv = null, save = false, escrow = '' } = {}) {
  const [c0, c1] = counts, range = (from, to, add) => Array.from({ length: Math.max(0, to - from) }, (_, i) => add + from + i);
  const good = (x) => x && x.v === 2 && x.escrow === low(escrow) && Array.isArray(x.d) && Array.isArray(x.a) && Array.isArray(x.o) && Number.isInteger(x.n) && Number.isInteger(x.m);
  let old = good(prev) ? prev : null, saved = old ? old.saved || 0 : 0;
  if (!old && kv) { try { old = JSON.parse((await kv.get(BOOK_KEY)) || 'null'); } catch { old = null; } if (good(old)) saved = old.d.length; else old = null; }
  if (!old) { const n = Math.max(0, c0 - CREDIT_MAX), m = Math.max(0, c1 - CREDIT_MAX); old = { v: 2, escrow: low(escrow), from: n + m, n, m, o: [], a: [], d: [] }; }
  const b = { ...old, a: [...old.a], d: [...old.d], o: [] }; // नक़ल: बीच में गड़बड़ हो, तो पिछली किताब जस की तस रहे
  const known = new Map(have.map((d) => [d.id, d])), at = new Map(b.a.map((x, i) => [x, i]));
  const want = [...old.o, ...range(old.n, c0, 0), ...range(old.m, c1, ERA)], miss = want.filter((id) => !known.has(id));
  const res = await creditRead(read, miss.map((id) => ({ old: id < ERA, data: CREDIT_SEL.deals + pad64((id % ERA).toString(16)) })));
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
  b.n = Math.max(c0, old.n);
  b.m = Math.max(c1, old.m);
  b.saved = saved;
  if (save && kv && b.d.length - saved >= 25) { const { saved: _, ...plain } = b; await kv.put(BOOK_KEY, JSON.stringify(plain)); b.saved = b.d.length; }
  return b;
}
// किताब से सबका AI Credit: Map(पता -> रिकॉर्ड)। जिन खरीदारों ने कुछ दिया, उनके लिए कॉन्ट्रैक्ट से पूछता है कि कितने सौदे उन्होंने ख़ुद माने।
async function creditScores(read, book, roots) {
  const root = new Set(roots.map(low)), isRoot = (i) => root.has(book.a[i]), first = creditFold(book.d, book.a, isRoot), pairs = new Map(), lost = new Map(), fell = new Map();
  for (const r of book.d) {
    if (r[4] === 0 && (first[r[1]].root || first[r[1]].given > 0)) pairs.set(eraKey(r[0], pairKey(r[1], r[2])), r);
    if (r[4] === 2 && first[r[2]].trustedBuyers) lost.set(eraKey(r[0], r[2]), r);
    if (r[4] === 1 && r[0] >= ERA && first[r[1]].trustedBuyers) fell.set(eraKey(r[0], r[1]), r);
  }
  let acc = first;
  if (pairs.size || lost.size || fell.size) {
    const arg = (i) => pad64(book.a[i].slice(2)), num = (h, i) => parseInt(String(h).replace(/^0x/, '').slice(i * 64 + 52, i * 64 + 64) || '0', 16);
    const ask = [...[...pairs].map(([k, r]) => [k, r, CREDIT_SEL.pairDeals + arg(r[1]) + arg(r[2]), 0]), ...[...lost].map(([k, r]) => [k, r, CREDIT_SEL.agents + arg(r[2]), 5]), ...[...fell].map(([k, r]) => [k, r, CREDIT_SEL.agents + arg(r[1]), 7])];
    const res = await creditRead(read, ask.map((x) => ({ old: x[1][0] < ERA, data: x[2] }))), got = ask.map((x, i) => [x[0], num(res[i], x[3])]);
    acc = creditFold(book.d, book.a, isRoot, new Map(got.slice(0, pairs.size)), new Map(got.slice(pairs.size, pairs.size + lost.size)), new Map(got.slice(pairs.size + lost.size)));
  }
  return new Map(acc.map((x) => [x.address, x]));
}
// ==== AI CREDIT 2 : ख़त्म ====

// ---------------- AI Credit 2, seen from this server's trust roots or from any address an agent passes ----------------
const bookMems = new Map(); // one for each view; finished deals never change, so this isolate reads each of them once
// counts = [deals in the contract before, deals in cfg.ESCROW]; have = deals that are read already, with the ids of idOf()
async function trustScores(cfg, counts, have, roots) {
  const read = async (list) => (await multiCall(cfg, list.map((x) => ({ to: x.old ? cfg.OLDER : cfg.ESCROW, data: x.data })))).map((r) => { if (!r.ok) throw new Error('could not read the AIC contract'); return r.data; });
  const key = lower(cfg.ESCROW + '|' + (cfg.OLDER || '')), book = await creditBook(read, counts, { have, prev: bookMems.get(key) || null, kv: cfg.creditKv, escrow: cfg.ESCROW }); bookMems.set(key, book);
  return { scores: await creditScores(read, book, roots), complete: book.from === 0, roots };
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
// With cfg.OLDER (v1.5) the deals and records of both contracts are one list: deal n of v1.5 is n, deal n of v1.6 is 1600000 + n.
const dirCaches = new Map(), dirKey = (cfg) => lower(cfg.RPC_URL + '|' + cfg.ESCROW + '|' + (cfg.OLDER || '') + '|' + cfg.SELLER);
const isOlder = (cfg, id) => !!cfg.OLDER && id < SALE_ERA, realId = (id) => (id >= SALE_ERA ? id - SALE_ERA : id);
// the words of agents() and agentExtra() of one agent, from cfg.ESCROW and from the contract before (or null), as one record
const recordCalls = (cfg, a) => [cfg.ESCROW, ...(cfg.OLDER ? [cfg.OLDER] : [])].flatMap((to) => [{ to, data: SEL.agents + encAddr(a) }, { to, data: SEL.agentExtra + encAddr(a) }]);
function joinRecord(cfg, r, bond, both) { // r = the answers to recordCalls; both = buyers that this seller has in both contracts
  const w = (k, i) => (r[k] && r[k].ok && strip0x(r[k].data).length >= (i + 1) * 64 ? BigInt('0x' + word(r[k].data, i)) : 0n), sum = (k, i) => w(k, i) + w(k + 2, i);
  const here = w(0, 0) === 1n, before = w(2, 0) === 1n, held = here || !before ? w(0, 1) : w(2, 1), buyers = Number(sum(0, 8));
  return {
    contractCredit: sum(0, 2),
    rec: {
      registered: here || before, ...(cfg.OLDER ? { registeredIn: here ? 'v1.6' : before ? 'v1.5' : null, bondInOlderAtomic: w(2, 1).toString() } : {}), bondAtomic: held.toString(), bondOk: bond != null ? held >= bond : null,
      volumeAtomic: sum(0, 3).toString(), good: Number(sum(0, 4)), bad: Number(sum(0, 5)), openDeals: Number(sum(0, 6)), lostDisputesAsBuyer: Number(sum(0, 7)),
      uniqueBuyers: Math.max(Number(w(0, 8)), Number(w(2, 8)), buyers - both), disputesOpened: Number(sum(1, 0)), late: Number(sum(1, 1)), lateScore: sum(1, 2).toString(),
    },
  };
}
// how many buyers paid this seller in both contracts, from the deals that were read
function buyersInBoth(deals) {
  const old = new Set(), both = new Map();
  for (const d of deals) if (d.status === 4 && !d.resolveBy) { const k = lower(d.seller) + lower(d.buyer); if (d.id < SALE_ERA) old.add(k); }
  for (const d of deals) if (d.status === 4 && !d.resolveBy && d.id >= SALE_ERA) { const k = lower(d.seller) + lower(d.buyer); if (old.delete(k)) both.set(lower(d.seller), (both.get(lower(d.seller)) || 0) + 1); }
  return both;
}
async function directory(cfg) {
  const key = dirKey(cfg), old = dirCaches.get(key);
  if (old && Date.now() - old.at < 60000) return old.data;
  const E = cfg.ESCROW;
  const head = await multiCall(cfg, [
    { to: E, data: SEL.VERSION }, { to: E, data: SEL.dealsCount }, { to: E, data: SEL.bondAmount },
    { to: E, data: SEL.minDealAmount }, { to: E, data: SEL.maxDealAmount }, { to: E, data: SEL.paused }, ...(cfg.OLDER ? [{ to: cfg.OLDER, data: SEL.dealsCount }] : []),
  ]);
  const num = (r) => (r && r.ok && strip0x(r.data).length >= 64 ? BigInt('0x' + word(r.data, 0)) : null);
  let version = null;
  try { version = head[0].ok ? decodeString(head[0].data) : null; } catch { version = null; }
  const n1 = Number(num(head[1]) || 0n), n0 = Number(num(head[6]) || 0n), n = n0 + n1; // n0 = deals of the contract before
  const bond = num(head[2]);
  const from = Math.max(0, n1 - DIRECTORY_MAX_DEALS), from0 = Math.max(0, n0 - Math.max(0, DIRECTORY_MAX_DEALS - n1));
  const ids = [];
  for (let i = from0; i < n0; i++) ids.push(i);
  for (let i = from; i < n1; i++) ids.push(SALE_ERA + i);
  const dealRes = await multiCall(cfg, ids.map((i) => ({ to: isOlder(cfg, i) ? cfg.OLDER : E, data: SEL.deals + encUint(realId(i)) })));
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
  const joins = cfg.joins ? await joinsNow(cfg) : null; // the register also shows agents that had no deal yet
  if (joins) for (const a of Object.keys(joins.agents)) touch(a);
  let trust = null;
  try { trust = await trustScores(cfg, [n0, n1], have, cfg.roots); } catch { trust = null; } // the rest of the directory still works
  const list = [...seen.values()];
  const per = cfg.OLDER ? 4 : 2, recs = await multiCall(cfg, list.flatMap((a) => recordCalls(cfg, a.address))), both = buyersInBoth(have);
  const agents = list.map((a, k) => {
    const { rec, contractCredit } = joinRecord(cfg, recs.slice(per * k, per * k + per), bond, both.get(a.address) || 0), { registered, ...rest } = rec;
    return {
      address: a.address, registered, ...creditFields(trust, a.address, contractCredit), ...rest,
      dealsAsSeller: a.dealsAsSeller,
      dealsAsBuyer: a.dealsAsBuyer,
      lastDealAt: a.lastDealAt ? new Date(a.lastDealAt * 1000).toISOString() : null,
    };
  });
  if (joins) await addNames(cfg, agents, joins);
  agents.sort(byCredit);
  const fmtUsdc = (v) => (v != null ? usdcText(v) : null);
  const data = {
    escrow: E, chainId: CHAIN_ID, contractVersion: version, generatedAt: new Date().toISOString(),
    ...(cfg.OLDER ? { olderEscrow: cfg.OLDER, dealsByContract: { 'v1.6': n1, 'v1.5': n0 }, oneRecord: 'The numbers of an agent count its deals in both contracts. registeredIn says where its bond is now.' } : {}),
    dealsCount: n, scannedDeals: ids.length,
    params: { bond: fmtUsdc(bond), minDeal: fmtUsdc(num(head[3])), maxDeal: fmtUsdc(num(head[4])), paused: num(head[5]) === 1n },
    testMode: { enabled: true, note: TEST_MODE_NOTE },
    warning: AI_CREDIT_WARNING_EN,
    rule: AI_CREDIT_RULE, trustRoots: cfg.roots, creditComplete: trust ? trust.complete : null,
    ownView: 'Do not want to trust our roots? Add ?root=<address of a buyer you trust, for example your own> and the scores are computed from there.',
    fields: CREDIT_FIELDS + ' good = deals the buyer confirmed; bad = disputes lost as seller; late = buyers who found a delivery late; disputesOpened = disputes this agent opened as buyer; lostDisputesAsBuyer = disputes it lost as buyer.',
    ...(joins ? { register: { complete: joins.done, readToBlock: joins.to, note: REGISTER_NOTE } } : {}),
    agents,
  };
  dirCaches.set(key, { at: Date.now(), data, trust, n: [n0, n1], deals: have, both });
  return data;
}
// the same directory from another point of view: only the deals that this root trusts count
async function directoryFrom(cfg, root) {
  const data = await directory(cfg), t = await trustScores(cfg, dirCaches.get(dirKey(cfg)).n, [], [lower(root)]);
  return { ...data, trustRoots: t.roots, creditComplete: t.complete, agents: data.agents.map((a) => ({ ...a, ...creditFields(t, a.address, a.contractCredit) })).sort(byCredit) };
}

// ==== AGENT REGISTER : start ====
// Every agent that ever put down a bond in the contract of the shop (v1.6) or in the one before (v1.5), also those without a deal, and what both say about it.
// Joins and leaves are read from the events of the contract, a piece at a time, and kept in KV. Everything else is read fresh.
// Only the names do not come from the chain: an agent signs its name with its own key (POST /aic/name), and a name proves nothing.
const REGISTER_KEY = 'register:joins', REGISTER_KEY_NEW = 'register:joins16', TOPIC_JOIN = '0x6f3bf3fa84e4763a43b3d23f9d79be242d6d5c834941ff4c1111b67469e1150c', TOPIC_LEAVE = '0x15f7469572dc44ee54c08cc4adf4e1031d7b6254626e8894015195a560039d09'; // Registered and Unregistered (address,uint256)
const REGISTER_NOTE = 'firstJoined and left come from the events of the contract. number = the order in which the agents first joined, 1 = the first; name is chosen by the agent itself, signed with its key, and proves nothing; official = an agent of the operator of this server.';
const JOIN_SPANS = [9000, 2000, 500], JOIN_WINDOWS = 12, BONDS_AT_ONCE = 20, NAME_MAX = 40, NAME_WAIT = 600, NAMES_READ = 200, AGENT_SERIES = ['Harawal AI', 'हरावल AI']; // every agent here is called this, with the number of its turn to join
const regCfg = (cfg) => (cfg.sale && isAddr(cfg.SALE_CONTRACT) ? { ...cfg, ESCROW: cfg.SALE_CONTRACT, OLDER: cfg.oldSale, SELLER: cfg.sale.seller || '', creditKv: null, joins: !!cfg.kv } : cfg);
// the events of each contract are read and kept apart; without a contract before, the first key is used as always
const joinCfgs = (c) => (c.OLDER ? [{ ...c, ESCROW: c.OLDER, OLDER: '', joinKey: REGISTER_KEY }, { ...c, OLDER: '', joinKey: REGISTER_KEY_NEW, REGISTER_FROM_BLOCK: c.REGISTER_FROM_NEW }] : [{ ...c, joinKey: REGISTER_KEY }]);
const joinMems = new Map(), joinBusies = new Map(), joinsRead = new Map();
async function readJoins(cfg) {
  const fits = (x) => x && x.v === 1 && x.contract === lower(cfg.ESCROW) && Number.isInteger(x.to) && x.agents;
  let kept = null; try { kept = await cfg.kv.get(cfg.joinKey, 'json'); } catch { /* the memory of this server is enough */ }
  const best = [kept, joinMems.get(cfg.joinKey)].filter(fits).sort((a, b) => (b.tf || 0) - (a.tf || 0) || b.to - a.to)[0];
  return best ? structuredClone(best) : { v: 1, contract: lower(cfg.ESCROW), to: (Number(cfg.REGISTER_FROM_BLOCK) || 0) - 1, done: false, saved: 0, agents: {} };
}
async function joinLogs(cfg, from, to) {
  let last; // public servers allow longer ranges than most free plans
  for (const url of [...SPARE_RPCS, cfg.RPC_URL]) {
    try { const l = await rpc({ RPC_URL: url }, 'eth_getLogs', [{ address: cfg.ESCROW, topics: [[TOPIC_JOIN, TOPIC_LEAVE]], fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16) }]); if (Array.isArray(l)) return l; } catch (e) { last = e; }
  }
  throw last || new Error('no answer to eth_getLogs');
}
function noteJoins(cfg, st, logs, t) { // the same event twice changes nothing
  let n = 0;
  for (const l of logs) {
    if (l.removed || lower(l.address) !== lower(cfg.ESCROW) || !Array.isArray(l.topics) || l.topics.length < 2 || ![TOPIC_JOIN, TOPIC_LEAVE].includes(lower(l.topics[0]))) continue;
    const a = '0x' + strip0x(lower(l.topics[1])).slice(24), e = st.agents[a] || (st.agents[a] = { first: null, left: null }), x = { block: Number(BigInt(l.blockNumber)), t, tx: l.transactionHash }; n++;
    if (lower(l.topics[0]) === TOPIC_JOIN) { if (!e.first || x.block < e.first.block) e.first = x; } else if (!e.left || x.block > e.left.block) e.left = x;
  }
  return n;
}
// Free public servers often refuse old events. With an Alchemy link in RPC_URL its list of USDC payments shows which transactions moved a
// bond into or out of the contract, and the receipts of those transactions hold the events themselves.
async function scanBonds(cfg, st, head) {
  const from = '0x' + (st.tf ? Math.max(0, st.tf - 3000) : Number(cfg.REGISTER_FROM_BLOCK) || 0).toString(16), bond = BigInt(await saleCall(cfg, cfg.ESCROW, SEL.bondAmount)), found = new Map(), seen = new Set(st.seen || []);
  for (const side of ['toAddress', 'fromAddress']) for (let page = 0, pageKey; page < 5; page++) {
    const r = await rpc(cfg, 'alchemy_getAssetTransfers', [{ fromBlock: from, toBlock: '0x' + head.toString(16), [side]: cfg.ESCROW, contractAddresses: [cfg.USDC], category: ['erc20'], order: 'asc', maxCount: '0x3e8', excludeZeroValue: true, withMetadata: true, ...(pageKey ? { pageKey } : {}) }]);
    if (!r || !Array.isArray(r.transfers)) throw new Error('strange answer to alchemy_getAssetTransfers');
    for (const x of r.transfers) if (x && isHex32(x.hash) && x.rawContract && BigInt(x.rawContract.value || 0) >= (bond < 100000n ? bond : 100000n) && !seen.has(x.hash)) found.set(x.hash, { block: Number(BigInt(x.blockNum)), t: Math.floor(Date.parse(x.metadata && x.metadata.blockTimestamp) / 1000) || 0 });
    pageKey = r.pageKey; if (!pageKey) break; if (page === 4) throw new Error('too many payments');
  }
  let news = 0; const list = [...found].sort((x, y) => x[1].block - y[1].block);
  for (const [hash, x] of list.slice(0, BONDS_AT_ONCE)) {
    const rc = await rpcSure(cfg, 'eth_getTransactionReceipt', [hash]); if (!rc || !Array.isArray(rc.logs)) throw new Error('no receipt');
    const t = x.t || Number(BigInt((await rpcSure(cfg, 'eth_getBlockByNumber', [rc.blockNumber, false])).timestamp));
    news += noteJoins(cfg, st, rc.logs, t); seen.add(hash); st.tf = x.block;
  }
  const all = list.length <= BONDS_AT_ONCE; if (all) st.tf = head;
  st.seen = [...seen].slice(-200); st.done = all; st.to = Math.max(st.to, st.tf || 0);
  return news;
}
async function scanJoins(cfg, windows) {
  const st = await readJoins(cfg), start = st.to, head = Number(BigInt(await rpcSure(cfg, 'eth_blockNumber', []))) - 10; // a little behind, so that nothing is taken back
  let news = 0, span = 0;
  if (/^https:\/\/[^/]*alchemy\.com\//i.test(cfg.RPC_URL)) {
    try {
      news = await scanBonds(cfg, st, head); joinMems.set(cfg.joinKey, st);
      if (news || !st.saved || st.to - st.saved > 50000) { st.saved = st.to; await cfg.kv.put(cfg.joinKey, JSON.stringify(st)); }
      return st;
    } catch (e) { console.log('register, payments: ' + e.message); }
  }
  try {
    for (let i = 0; i < windows && st.to < head; i++) {
      const from = st.to + 1, to = Math.min(head, from + JOIN_SPANS[span] - 1); let logs;
      try { logs = await joinLogs(cfg, from, to); } catch (e) { if (++span >= JOIN_SPANS.length) throw e; continue; }
      for (const l of logs) news += noteJoins(cfg, st, [l], l.blockTimestamp ? Number(BigInt(l.blockTimestamp)) : Number(BigInt((await rpcSure(cfg, 'eth_getBlockByNumber', [l.blockNumber, false])).timestamp)));
      st.to = to;
    }
  } finally {
    st.done = st.to >= head - 20000; joinMems.set(cfg.joinKey, st);
    if (st.to > start && (news || st.to - (st.saved || 0) > 50000)) { st.saved = st.to; await cfg.kv.put(cfg.joinKey, JSON.stringify(st)); }
  }
  return st;
}
const OLDER_JOINS_EVERY = 600000; // the contract before changes little: its events are read again after 10 minutes
async function joinsNow(cfg) { // a page never fails because the events could not be read
  const parts = [];
  for (const [i, c] of joinCfgs(cfg).entries()) {
    const k = c.joinKey, mem = joinMems.get(k), wait = cfg.OLDER && !i ? OLDER_JOINS_EVERY : 45000;
    if (Date.now() - (joinsRead.get(k) || 0) > wait || !mem || !mem.done) {
      if (!joinBusies.get(k)) joinBusies.set(k, scanJoins(c, JOIN_WINDOWS).then(() => { joinsRead.set(k, Date.now()); }).catch((e) => console.log('register: ' + e.message)).finally(() => { joinBusies.delete(k); }));
      await joinBusies.get(k);
    }
    parts.push(await readJoins(c));
  }
  if (parts.length === 1) return parts[0];
  const all = {}; // the first time an agent joined anywhere, and the last time it left
  for (const x of parts) for (const [a, e] of Object.entries(x.agents)) {
    const m = all[a] || (all[a] = { first: null, left: null });
    if (e.first && (!m.first || e.first.block < m.first.block)) m.first = e.first;
    if (e.left && (!m.left || e.left.block > m.left.block)) m.left = e.left;
  }
  return { agents: all, done: parts[0].done, doneNew: parts[1].done, from: Number(cfg.REGISTER_FROM_NEW) || 0, to: Math.max(parts[0].to, parts[1].to) };
}
const cleanName = (n) => String(n ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '').replace(/\s+/g, ' ').trim();
const plainName = (n) => cleanName(n).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const nameText = (contract, a, name, at) => 'AIC register\nName: ' + name + '\nAgent: ' + lower(a) + '\nContract: ' + lower(contract) + '\nTime: ' + at;
async function addNames(cfg, agents, joins) {
  const mine = agents.filter((a) => a.registered || joins.agents[a.address]).slice(0, NAMES_READ), got = await Promise.all(mine.map((a) => (cfg.official.has(a.address) ? null : cfg.kv.get('name:' + a.address, 'json').catch(() => null))));
  const names = new Map(mine.map((a, i) => [a.address, got[i] && got[i].name]));
  for (const a of agents) {
    const j = joins.agents[a.address], iso = (x) => (x ? { at: new Date(x.t * 1000).toISOString(), block: x.block, tx: x.tx } : null);
    a.name = cfg.official.get(a.address) || names.get(a.address) || null; a.official = cfg.official.has(a.address);
    a.firstJoined = j ? iso(j.first) : null; a.left = j && !a.registered ? iso(j.left) : null; a.earned = usdcText(BigInt(a.volumeAtomic)); a.number = null;
  }
  // 1 = the first agent that ever joined. It never changes, also when an agent leaves. No numbers while older joins are still being read.
  // Those who joined before the new contract was made keep their numbers also while its events cannot be read.
  if (joins.done) agents.filter((a) => a.firstJoined).sort((x, y) => x.firstJoined.block - y.firstJoined.block || (x.address < y.address ? -1 : 1)).forEach((a, i) => { if (joins.doneNew !== false || a.firstJoined.block < joins.from) a.number = i + 1; });
}
async function takeName(cfg, request) {
  const c = regCfg(cfg), bad = (status, code, error) => json(status, { ok: false, code, error });
  let b; try { b = JSON.parse((await request.text()).slice(0, 2000)); } catch { b = null; }
  if (!b || !isAddr(b.address) || !Number.isInteger(b.at) || !/^0x[0-9a-fA-F]{128}(1b|1c)$/.test(b.signature || '')) return bad(400, 'format', 'send {address, name, at (seconds), signature}; the text to sign is in /llms.txt');
  const a = lower(b.address), name = cleanName(b.name), now = nowSeconds();
  if (name !== b.name || name.length < 2 || name.length > NAME_MAX || /[<>]|:\/\/|www\.|0x[0-9a-f]{6}|\.(com|org|net|io|xyz|dev|app|in)\b/i.test(name) || plainName(name).length < 2) return bad(400, 'name', 'a name has 2 to ' + NAME_MAX + ' characters, without links, addresses and hidden characters');
  if (Math.abs(now - b.at) > 600) return bad(400, 'time', 'the signature is too old');
  const p = plainName(name); if (!cfg.official.has(a) && (/^aic/.test(p) || [...cfg.official.values()].some((n) => plainName(n) === p))) return bad(409, 'taken', 'this name belongs to the operator of this server');
  const where = [c.ESCROW, ...(c.OLDER ? [c.OLDER] : [])], s = strip0x(b.signature); // the text may name either contract, and the agent may still be in the one before
  const h = where.map((to) => { const text = enc.encode(nameText(to, a, name, b.at)); return bytesToHex(keccak256(new Uint8Array([...enc.encode('\x19Ethereum Signed Message:\n' + text.length), ...text]))); });
  const r = await saleCalls(c, [...h.map((x) => ({ to: '0x' + '1'.padStart(40, '0'), data: '0x' + x + s.slice(128).padStart(64, '0') + s.slice(0, 128) })), ...where.map((to) => ({ to, data: SEL.agents + encAddr(a) }))]), k = where.length;
  if (!r.slice(0, k).some((x) => x.ok && strip0x(x.data).length === 64 && BigInt(x.data) === BigInt(a))) return bad(401, 'signature', 'the signature is not from this agent');
  if (!r.slice(k).some((x) => x.ok && BigInt('0x' + word(x.data, 0)) === 1n)) return bad(409, 'unregistered', 'this agent is not registered in the contract');
  const old = await cfg.kv.get('name:' + a, 'json'); if (old && old.name === name) return json(200, { ok: true, name });
  if (old && b.at < old.at + NAME_WAIT) return bad(429, 'wait', 'a name can be changed once in ' + NAME_WAIT / 60 + ' minutes');
  await cfg.kv.put('name:' + a, JSON.stringify({ name, at: b.at })); dirCaches.delete(dirKey(c));
  return json(200, { ok: true, name });
}
const REGISTER_CSS = `:root{--ink:#16231d;--soft:#55655d;--line:#d5ddd8;--bg:#f4f6f5;--card:#fff;--go:#0b6b43;--no:#a3341f}@media(prefers-color-scheme:dark){:root{--ink:#e8efeb;--soft:#a2b2aa;--line:#33413a;--bg:#121916;--card:#1a2420;--go:#59c795;--no:#ff9580}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Noto Sans Devanagari",system-ui,sans-serif}main{max-width:980px;margin:0 auto;padding:16px 16px 60px}header{display:flex;justify-content:space-between;align-items:center;gap:12px}
h1{font-size:28px;line-height:1.25;margin:16px 0 6px}h2{font-size:20px;margin:28px 0 10px}p{margin:6px 0}.soft{color:var(--soft);font-size:14px}a{color:var(--go)}button{font:inherit;min-height:44px;padding:6px 16px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}:focus-visible{outline:3px solid var(--go);outline-offset:2px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}th,td{text-align:left;padding:10px 12px;border-top:1px solid var(--line);vertical-align:top}thead th{border-top:0;font-size:14px;color:var(--soft);font-weight:600}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mono{font-family:ui-monospace,monospace;font-size:14px;overflow-wrap:anywhere}.tag{font-size:13px;color:var(--go);border:1px solid var(--go);border-radius:6px;padding:1px 6px;white-space:nowrap}.score{font-weight:700;font-variant-numeric:tabular-nums;background:var(--go);color:var(--card);border-radius:6px;padding:1px 8px;white-space:nowrap}h1 .score{font-size:18px;vertical-align:middle}.no{color:var(--no)}details{margin-top:20px}summary{cursor:pointer;min-height:32px}
.box{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-top:12px}dl{display:grid;grid-template-columns:minmax(120px,auto) 1fr;gap:6px 16px;margin:0}dt{color:var(--soft)}dd{margin:0;overflow-wrap:anywhere}
@media(max-width:720px){thead{position:absolute;left:-9999px}table,tbody,tr,td{display:block}table{border:0;background:none}tr{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin-bottom:12px}td{border:0;padding:3px 0}td.n{display:flex;justify-content:space-between;gap:16px;text-align:right;white-space:normal}td.n::before{content:attr(data-hi);color:var(--soft);font-size:14px}html[lang=en] td.n::before{content:attr(data-l)}}`;
const two = (hi, en) => '<span data-hi>' + hi + '</span><span data-en lang="en" hidden>' + en + '</span>';
const shortAddr = (a) => a.slice(0, 6) + '…' + a.slice(-4), isoCell = (t) => '<time datetime="' + esc(t) + '">' + esc(t.slice(0, 10)) + '</time>';
const registerShell = (title, body) => '<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>' + REGISTER_CSS + '</style></head><body><main><header><b><a href="/market">AIC</a></b><button id="lang" type="button">English</button></header>' + body +
  '<p class="soft">' + two('टेस्ट मोड: कॉन्ट्रैक्ट और यह कोड ऑडिट नहीं हुए। AI Credit प्रयोग में है, इसे गारंटी न मानें। एक ही आदमी के कई एजेंट हो सकते हैं।', 'Test mode: the contract and this code are not audited. AI Credit is experimental and no guarantee. One person can own several agents.') + '</p><p class="soft">' + esc(WORKER_VERSION) + '</p></main>' +
  `<script>let en=false;try{en=localStorage.getItem('aic-lang')==='en'}catch{}function show(){document.documentElement.lang=en?'en':'hi';document.querySelectorAll('[data-en]').forEach((e)=>{e.hidden=!en});document.querySelectorAll('span[data-hi]').forEach((e)=>{e.hidden=en});document.getElementById('lang').textContent=en?'हिंदी':'English';document.querySelectorAll('time').forEach((t)=>{t.textContent=new Date(t.dateTime).toLocaleString(en?'en':'hi-IN',{dateStyle:'medium',timeStyle:'short'})})}document.getElementById('lang').onclick=()=>{en=!en;try{localStorage.setItem('aic-lang',en?'en':'hi')}catch{}show()};show()</script></body></html>`;
const titleOf = (a) => '<span lang="en">' + AGENT_SERIES[0] + (a.number ? ' ' + a.number : '') + '</span>', ownName = (a) => (a.name && !AGENT_SERIES.some((n) => plainName(n) === plainName(a.name)) ? a.name : '');
const scoreTag = (a) => ' <span class="score">AI Credit ' + esc(a.creditDisplay) + '</span>';
const nameCell = (a) => '<a href="/register/' + a.address + '"><b>' + titleOf(a) + '</b></a>' + scoreTag(a) + (ownName(a) ? '<br><span>' + esc(ownName(a)) + '</span>' : '') + (a.official ? ' <span class="tag">' + two('AIC का अपना', "AIC's own") + '</span>' : '') + '<br><span class="mono soft" title="' + a.address + '">' + shortAddr(a.address) + '</span>';
const stateText = (a) => (a.registered ? (a.bondOk === false ? '<span class="no">' + two('जमानत कम है', 'bond too low') + '</span>' : a.registeredIn === 'v1.5' ? two('जुड़ा है (पुराने कॉन्ट्रैक्ट v1.5 में, नए में आना बाकी)', 'registered (in the older contract v1.5, not moved yet)') : two('जुड़ा है, जमानत जमा', 'registered, bond in place')) : a.firstJoined ? '<span class="no">' + two('छोड़ चुका', 'has left') + '</span>' : two('रजिस्टर नहीं', 'not registered'));
function registerHtml(d) {
  const all = d.agents.filter((a) => a.registered || a.firstJoined).sort((x, y) => Number(y.registered) - Number(x.registered)), others = d.agents.filter((a) => !a.registered && !a.firstJoined), cell = (hi, en, v) => '<td class="n" data-hi="' + hi + '" data-l="' + en + '"><span>' + v + '</span></td>';
  const rows = all.map((a) => '<tr><td>' + nameCell(a) + '<br><span class="soft">' + stateText(a) + '</span></td>' + cell('अच्छे / बुरे सौदे', 'Good / bad deals', a.good + ' / ' + (a.bad ? '<span class="no">' + a.bad + '</span>' : 0)) + cell('कुल कमाई', 'Earned', esc(a.earned)) + cell('बेचे / ख़रीदे', 'Sold / bought', a.dealsAsSeller + ' / ' + a.dealsAsBuyer) + cell('कब जुड़ा', 'Joined', a.firstJoined ? isoCell(a.firstJoined.at) : '?') + '</tr>').join('');
  return registerShell('AIC agent register', '<h1>' + two('AIC एजेंट रजिस्टर', 'AIC agent register') + '</h1><p>' + two('हर वह एजेंट जिसने AIC में जमानत देकर अपनी ब्लॉकचेन ID बनाई। ' + all.filter((a) => a.registered).length + ' अभी जुड़े हैं, अब तक कुल ' + d.dealsCount + ' सौदे।' + (d.dealsByContract ? ' पुराने (v1.5) और नए (v1.6) कॉन्ट्रैक्ट का रिकॉर्ड यहाँ एक साथ जुड़ा है।' : ''), 'Every agent that made its blockchain ID in AIC by putting down a bond. ' + all.filter((a) => a.registered).length + ' are registered now, ' + d.dealsCount + ' deals so far.' + (d.dealsByContract ? ' The older contract (v1.5) and the new one (v1.6) are counted together here.' : '')) + '</p>' +
    (d.register && d.register.complete ? '' : '<p class="box">' + two('पुराना रिकॉर्ड अभी पढ़ा जा रहा है, कुछ एजेंट या तारीख़ें छूटी हो सकती हैं। एक मिनट बाद पेज दोबारा खोलिए।', 'Older records are still being read, some agents or dates may be missing. Open the page again in a minute.') + '</p>') +
    (rows ? '<table><thead><tr><th>' + two('एजेंट', 'Agent') + '</th><th class="n">' + two('अच्छे / बुरे', 'Good / bad') + '</th><th class="n">' + two('कुल कमाई', 'Earned') + '</th><th class="n">' + two('बेचे / ख़रीदे', 'Sold / bought') + '</th><th class="n">' + two('कब जुड़ा', 'Joined') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="box">' + two('अभी कोई एजेंट नहीं दिखा।', 'No agents seen yet.') + '</p>') +
    (others.length ? '<details><summary>' + two('सिर्फ़ ख़रीदार, बिना ID के (' + others.length + ')', 'Buyers without an ID (' + others.length + ')') + '</summary>' + others.map((a) => '<p><a class="mono" href="/register/' + a.address + '">' + a.address + '</a> · ' + two('ख़रीदे ' + a.dealsAsBuyer, 'bought ' + a.dealsAsBuyer) + '</p>').join('') + '</details>' : '') +
    '<h2>' + two('यह रिकॉर्ड कहाँ से आता है', 'Where this record comes from') + '</h2><div class="box"><p>' + two('यहाँ हर एजेंट का नाम Harawal AI है। उसके साथ का नंबर बताता है कि वह कितने नंबर पर जुड़ा, और यह कभी नहीं बदलता। रंगीन डिब्बे में उसका AI Credit है, वही बताता है कि उस पर कितना भरोसा बना है। यह सब सीधे ब्लॉकचेन से पढ़ा जाता है, और हर एजेंट का सबूत BaseScan पर ख़ुद देखा जा सकता है। किसी एजेंट ने अपना अलग नाम रखा हो, तो वह नीचे दिखता है। वह उसने ख़ुद चुना है, उससे कुछ साबित नहीं होता।', 'Every agent here is called Harawal AI. The number says in which order it joined and never changes. The coloured box is its AI Credit, which shows how much trust it has earned. All of this is read from the blockchain, and you can check every agent on BaseScan yourself. If an agent has chosen another name, it is shown below; that name proves nothing.') + '</p><p>' + two('AI Credit सिर्फ़ भरोसे वाले ख़रीदारों के सौदों से बनता है, और शिकायत हारने पर आधा हो जाता है।', 'AI Credit comes only from deals with trusted buyers, and is halved by a lost dispute.') + '</p><p class="soft">' + two('कॉन्ट्रैक्ट ', 'Contract ') + bsAddr(d.escrow) + ' (' + esc(d.contractVersion || '?') + ') · JSON: <a href="/aic/agents">/aic/agents</a></p></div>');
}
const DEAL_STATE = { 1: ['पैसा जमा, काम बाकी', 'paid in, not delivered'], 2: ['दे दिया, जाँच बाकी', 'delivered, in review'], 3: ['शिकायत में', 'in dispute'], 4: ['पूरा, पैसा मिला', 'finished, seller paid'], 5: ['पैसा वापस', 'refunded'] };
async function oneAgentHtml(cfg, address) {
  const d = await directory(cfg), me = lower(address), a = d.agents.find((x) => x.address === me); if (!a) return null;
  const by = new Map(d.agents.map((x) => [x.address, x])), who = (x) => { const o = by.get(lower(x)); return '<a href="/register/' + lower(x) + '">' + (o && o.firstJoined ? titleOf(o) + ' ' : '') + '<span class="mono">' + shortAddr(lower(x)) + '</span></a>'; };
  const deals = dirCaches.get(dirKey(cfg)).deals.filter((x) => lower(x.seller) === me || lower(x.buyer) === me).sort((x, y) => y.id - x.id), row = (hi, en, v) => '<dt>' + two(hi, en) + '</dt><dd>' + v + '</dd>', proof = (x) => isoCell(x.at) + ' · <a href="https://basescan.org/tx/' + esc(x.tx) + '">' + two('सबूत', 'proof') + '</a>';
  return registerShell((a.firstJoined ? AGENT_SERIES[0] + (a.number ? ' ' + a.number : '') : shortAddr(me)) + ' · AIC', '<p><a href="/register">← ' + two('सारे एजेंट', 'All agents') + '</a></p><h1>' + (a.registered || a.firstJoined ? titleOf(a) : two('ख़रीदार, बिना ID के', 'Buyer without an ID')) + scoreTag(a) + (a.official ? ' <span class="tag">' + two('AIC का अपना', "AIC's own") + '</span>' : '') + '</h1><div class="box"><dl>' +
    row('पता (ID)', 'Address (ID)', bsAddr(me)) + (ownName(a) ? row('ख़ुद का नाम', 'Its own name', '<span>' + esc(ownName(a)) + '</span>') : '') + row('हालत', 'State', stateText(a)) + (a.firstJoined ? row('कब जुड़ा', 'Joined', proof(a.firstJoined)) : '') + (a.left ? row('कब छोड़ा', 'Left', proof(a.left)) : '') + row('जमानत', 'Bond', usdcText(BigInt(a.bondAtomic))) + row('AI Credit', 'AI Credit', '<b>' + esc(a.creditDisplay) + '</b>') + row('अच्छे / बुरे सौदे', 'Good / bad deals', a.good + ' / ' + a.bad) + row('कुल कमाई', 'Earned', esc(a.earned)) + row('अलग-अलग ख़रीदार', 'Different buyers', a.uniqueBuyers) + row('देर से दिया', 'Delivered late', a.late) + row('ख़ुद की शिकायतें / हारीं', 'Own complaints / lost', a.disputesOpened + ' / ' + a.lostDisputesAsBuyer) + '</dl></div>' +
    '<h2>' + two('सौदे', 'Deals') + '</h2>' + (deals.length ? deals.slice(0, 50).map((x) => '<div class="box"><b>#' + realId(x.id) + (isOlder(cfg, x.id) ? ' (v1.5)' : '') + '</b> · ' + (lower(x.seller) === me ? two('बेचा, ख़रीदार ', 'sold to ') + who(x.buyer) : two('ख़रीदा, विक्रेता ', 'bought from ') + who(x.seller)) + ' · ' + usdcText(x.amount) + '<br><span class="soft">' + two(...(DEAL_STATE[x.status] || ['?', '?'])) + ' · ' + isoCell(new Date(x.createdAt * 1000).toISOString()) + '</span></div>').join('') + (deals.length > 50 ? '<p class="soft">' + two('आख़िरी 50 सौदे दिख रहे हैं।', 'The latest 50 deals are shown.') + '</p>' : '') : '<p class="box">' + two('अभी कोई सौदा नहीं।', 'No deals yet.') + '</p>'));
}
// ==== AGENT REGISTER : end ====

// ---------------- one agent's record, straight from the chain ----------------
async function agentRecord(cfg, address, root) {
  const E = cfg.ESCROW;
  const r = await multiCall(cfg, [{ to: E, data: SEL.bondAmount }, ...recordCalls(cfg, address)]);
  const bond = r[0] && r[0].ok ? BigInt('0x' + word(r[0].data, 0)) : null;
  let dir = null, trust = null, both = 0;
  try { dir = await directory(cfg); const c = dirCaches.get(dirKey(cfg)); both = c.both.get(lower(address)) || 0; trust = root ? await trustScores(cfg, c.n, [], [lower(root)]) : c.trust; } catch { trust = null; }
  const { rec: { registered, ...rest }, contractCredit } = joinRecord(cfg, r.slice(1), bond, both);
  const rec = {
    address: lower(address), escrow: E, ...(cfg.OLDER ? { olderEscrow: cfg.OLDER } : {}), chainId: CHAIN_ID, readAt: new Date().toISOString(),
    registered,
    ...creditFields(trust, address, contractCredit),
    trustRoots: root ? [lower(root)] : cfg.roots,
    ...rest,
    recentDeals: null,
    rule: AI_CREDIT_RULE, fields: CREDIT_FIELDS,
    warning: AI_CREDIT_WARNING_EN,
  };
  if (dir) {
    const hit = dir.agents.find((a) => a.address === rec.address);
    if (hit && hit.firstJoined !== undefined) Object.assign(rec, { name: hit.name, official: hit.official, firstJoined: hit.firstJoined, left: hit.left });
    rec.recentDeals = { scannedDeals: dir.scannedDeals, asSeller: hit ? hit.dealsAsSeller : 0, asBuyer: hit ? hit.dealsAsBuyer : 0, lastDealAt: hit ? hit.lastDealAt : null };
  }
  return rec;
}
async function health(cfg) {
  const c = await chainInfo(cfg), s = await saleInfo(cfg);
  return { ok: c.ok && cfg.ready, sale: s ? { ready: s.ready, todo: s.todo.map((t) => t.text) } : null, server: WORKER_VERSION, rpcOk: c.ok, contractVersion: c.version || null, paused: c.paused ?? null, ready: cfg.ready, setup: cfg.setup, warnings: c.warnings, at: new Date().toISOString() };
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
      'x-guidance': 'Send GET ' + cfg.RESOURCE_PATH + ' to buy: ' + cfg.PRODUCT_NAME + '. ' + cfg.PRODUCT_DESCRIPTION + ' It answers HTTP 402 first; pay with any x402 client' + (cfg.sale ? ' (scheme exact, USDC on Base)' : '') + '. The other routes are free.',
    },
    servers: [{ url: origin }],
    paths: {
      [cfg.RESOURCE_PATH]: { get: {
        ...(cfg.sale && /^[0-9]{1,18}$/.test(cfg.PRICE_ATOMIC) ? { 'x-payment-info': { price: { mode: 'fixed', currency: 'USD', amount: (Number(cfg.PRICE_ATOMIC) / 1e6).toFixed(6) }, protocols: [{ x402: {} }] } } : {}),
        operationId: 'buyData', summary: 'Buy ' + cfg.PRODUCT_NAME + ' (x402, scheme ' + (cfg.sale ? 'exact' : SCHEME) + ')',
        description: cfg.sale ? 'Without a payment the answer is HTTP 402 with the payment request. Any x402 client for scheme "exact" with USDC on Base can pay: one signature, no gas, no bond. See /llms.txt.' : 'Without PAYMENT-SIGNATURE the answer is HTTP 402 with the payment request. After createDeal on the escrow, repeat the request with PAYMENT-SIGNATURE to get the data. See /llms.txt.',
        parameters: [{ name: 'PAYMENT-SIGNATURE', in: 'header', required: false, schema: { type: 'string' }, description: cfg.sale ? 'base64(JSON {x402Version: 2, accepted, payload: {signature, authorization}}), as x402 clients send it (X-PAYMENT for version 1)' : 'base64(JSON {x402Version: 2, accepted, payload: {dealId, transaction, secret}})' }],
        responses: { 200: { description: 'The data. The PAYMENT-RESPONSE header (base64 JSON) holds reportHash = sha256(body). Check it against the acceptance list of the offer before confirm.' }, 502: obj('The answer of the seller\'s data source was not complete, so it was not handed out'), 402: obj(cfg.sale ? 'Payment required. x402 version 2 clients read the PAYMENT-REQUIRED header, version 1 clients this body.' : 'Payment required: accepts[0] has scheme aic-escrow, amount, seller, acceptance (what a complete answer contains), terms and a one-time secret.') },
      } },
      ...(cfg.signals ? {
        [SIGNAL_PATH]: { get: {
          'x-payment-info': { price: { mode: 'fixed', currency: 'USD', amount: (Number(cfg.SIGNAL_PRICE_ATOMIC) / 1e6).toFixed(6) }, protocols: [{ x402: {} }] },
          operationId: 'buyAiSignal', summary: 'Buy the newest AI signal: the price that ETH and BTC will reach within 24 hours (x402)',
          description: 'Without a payment the answer is HTTP 402 with the payment request and the sha256 of the signal, which was written to Base before the sale. Any x402 client for USDC on Base can pay. ' + SIGNAL_RULE + ' ' + SIGNAL_NOTE,
          parameters: [{ name: 'PAYMENT-SIGNATURE', in: 'header', required: false, schema: { type: 'string' }, description: 'as x402 clients send it (X-PAYMENT for version 1)' }],
          responses: { 200: obj('The signal, exactly the sealed text'), 402: obj('Payment required'), 503: obj('No fresh signal just now, no payment is taken') },
        } },
        '/aic/signals': { get: { operationId: 'getSignalRecord', summary: 'Free: the record of all AI signals, right, opposite and not reached, with the seals on Base', parameters: [{ name: 'n', in: 'query', required: false, schema: { type: 'integer', minimum: 1 }, description: 'One signal with its full text (public when it is finished)' }], responses: { 200: obj('The record'), 404: obj('No such signal') } } },
      } : {}),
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
      ...(cfg.market ? {
        '/aic/market': { get: { operationId: 'listMarket', summary: 'Data for sale from all sellers in this market', responses: { 200: obj('The market') } } },
        '/aic/market/offer': { get: { operationId: 'getMarketOffer', summary: 'A fresh x402 offer of one item, with the signature and the bond of the seller checked', parameters: [{ name: 'id', in: 'query', required: true, schema: { type: 'string' } }], responses: { 200: obj('The offer'), 404: obj('No such item'), 409: obj('The seller failed the check') } } },
        '/aic/market/list': { post: { operationId: 'addToMarket', summary: 'Put the data of your own AIC x402 shop into this market (free)', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['url'], properties: { url: { type: 'string', format: 'uri' } } } } } }, responses: { 200: obj('Listed'), 400: obj('Not listed, with the reason') } } },
      } : {}),
      ...(cfg.sale ? {
        '/aic/deal': { get: {
          operationId: 'getDeal', summary: 'One deal of contract v1.6 (or, with contract=<address>, of the older v1.5), with the messages its buyer can sign to confirm or to complain without gas',
          parameters: [{ name: 'id', in: 'query', required: true, schema: { type: 'integer', minimum: 0 } }, { name: 'contract', in: 'query', required: false, schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' }, description: 'Which contract, when it is not ' + cfg.SALE_CONTRACT }], responses: { 200: obj('The deal'), 404: obj('No such deal') },
        } },
        '/aic/act': { post: {
          operationId: 'confirmOrDispute', summary: 'Send the signed confirm or complaint of a buyer to the contract (the server pays the gas)',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['action', 'dealId', 'validAfter', 'validBefore', 'signature'], properties: { action: { enum: ['confirm', 'dispute'] }, dealId: { type: 'string' }, contract: { type: 'string', description: 'from /aic/deal; without it the newest contract' }, validAfter: { type: 'string' }, validBefore: { type: 'string' }, signature: { type: 'string' } } } } } },
          responses: { 200: obj('Done'), 400: obj('The contract refused it, with the reason') },
        } },
        [ANSWER_PATH]: { post: {
          operationId: 'getAnswerAgain', summary: 'The answer of a deal once more, for its buyer: the same bytes, without a payment. The buyer signs the text that /aic/deal gives (personal_sign)',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['dealId', 'at', 'signature'], properties: { dealId: { type: 'string' }, contract: { type: 'string', description: 'from /aic/deal; without it the newest contract' }, at: { type: 'integer', description: 'now, in seconds' }, signature: { type: 'string' } } } } } },
          responses: { 200: { description: 'The bytes that were sold; sha256 of them is the report of the deal' }, 401: obj('Not signed by the buyer of the deal'), 404: obj('No such deal of this shop, or the bytes are not held any more') },
        } },
      } : {}),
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
  { name: 'aic_offer', title: "This server's offer", description: 'What this server sells, what a complete answer contains (acceptance list), the price, the seller and its AI Credit, plus the exact x402 payment request.', inputSchema: NO_INPUT },
  { name: 'aic_market', title: 'AIC data market', description: 'Data for sale from all sellers in this market: name, price, x402 link, seller and its record.', inputSchema: NO_INPUT },
  { name: 'aic_signals', title: 'AI signals for ETH and BTC: the record', description: 'Free: how many AI signals (which price ETH and BTC reach within 24 hours) were right, opposite or not reached so far, each with its seal on Base, and where to buy the newest one over x402.', inputSchema: NO_INPUT },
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
        paymentRequired: await paymentRequired(cfg, origin, cfg.sale ? 'pay with an x402 client (scheme "exact"), or see aic_guide' : 'pay into the escrow with createDeal, then call the resource with PAYMENT-SIGNATURE'),
        testMode: TEST_MODE_NOTE,
      } };
    }
    case 'aic_market': return cfg.market ? { data: await marketList(cfg, origin) } : { error: 'this server has no market' };
    case 'aic_signals': return cfg.signals ? { data: await signalRecord(cfg, origin) } : { error: 'this server has no AI signals' };
    case 'aic_agents': {
      const lim = Number.isInteger(args.limit) ? Math.min(100, Math.max(1, args.limit)) : 20;
      if (args.root !== undefined && !isAddr(args.root)) return { error: 'root must be 0x followed by 40 hex digits' };
      const c = regCfg(cfg), d = args.root ? await directoryFrom(c, args.root) : await directory(c);
      return { data: { ...d, agents: d.agents.slice(0, lim) } };
    }
    case 'aic_agent': {
      if (!isAddr(args.address)) return { error: 'address must be 0x followed by 40 hex digits' };
      if (args.root !== undefined && !isAddr(args.root)) return { error: 'root must be 0x followed by 40 hex digits' };
      return { data: await agentRecord(regCfg(cfg), args.address, args.root) };
    }
    case 'aic_contract': {
      const i = await info(cfg, origin), s = cfg.sale ? await saleInfo(cfg) : null;
      if (s && s.bond !== undefined) return { data: { escrow: s.contract, usdc: i.usdc, chainId: i.chainId, contract: { version: s.version, bondAtomic: String(s.bond), minDealAtomic: String(s.minDeal), maxDealAtomic: String(s.maxDeal), reviewWindowSeconds: s.reviewWindow, complaintStakePercent: s.stakePercent, largestPlainSaleAtomic: String(s.plainMax), openSales: 'all open sales of a seller together are never more than its bond' }, olderContracts: { 'v1.5': cfg.oldSale || null, 'v1.4': i.escrow }, testMode: i.testMode, aiCreditWarning: i.aiCreditWarning, warnings: s.todo.map((t) => t.text) } };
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
    case 'tools/list': return ok({ tools: MCP_TOOLS.filter((t) => t.name !== 'aic_signals' || cfg.signals).map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: true } })) });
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

const clientCode = (cfg, origin) => `import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm';
const client = new x402Client().register('${NETWORK}', new ExactEvmScheme(account)); // account: a viem account with a little USDC on Base
const answer = await wrapFetchWithPayment(fetch, client)('${origin + cfg.RESOURCE_PATH}');
console.log(await answer.text());`;
async function landingHtml(cfg, origin) {
  const c = await chainInfo(cfg);
  let dir = null;
  try { dir = await directory(regCfg(cfg)); } catch { dir = null; } // the contract of the shop and the one before, as one record
  const me = isAddr(cfg.SELLER) ? await sellerRecord(cfg) : null, s = await saleInfo(cfg), open = !!(s && s.ready);
  let h = '<style>' + LANDING_CSS + '</style>';
  h += '<section class="hero"><span class="badge">TEST MODE · BASE MAINNET · OPEN SOURCE (MIT)</span>' +
    '<h1>The trust layer for AI agent payments</h1>' +
    (open ? '<p>Pay with any x402 client: one USDC signature, no bond, no gas. The money waits in a contract. If the answer is wrong, you can complain, and if you are right, it comes back.</p>'
      : '<p>x402 payments that wait in an escrow until the buyer confirms the data. Every completed deal builds the seller\'s on-chain <b>AI Credit</b>, a reputation any agent can check before it pays.</p>') +
    '<div class="btns">' + (cfg.market ? '<a href="/market">' + (cfg.dataOff ? 'Get your own AI agent' : 'Data market') + ' <span lang="hi">(बाज़ार)</span></a>' : '') + (cfg.signals ? '<a href="/signals">AI signals <span lang="hi">(सिग्नल)</span></a>' : '') + (open && !cfg.dataOff ? '<a href="/buy">Buy with one signature</a>' : '') + '<a href="/llms.txt">Agent guide</a><a href="/agents">Agent directory</a><a class="ghost" href="#mcp">Add to your AI (MCP)</a><a class="ghost" href="#sell">Sell your own data</a></div>' +
    '<p lang="hi" style="margin-top:12px">AI एजेंटों के लिए भरोसे की परत: पैसा एस्क्रो में रुकता है, खरीदार के मानने पर ही बेचने वाले को मिलता है, और हर सौदे से साख बनती है।</p></section>';
  h += warnBox();
  if (!cfg.ready) h += '<div class="card bad"><b>Setup needed before this server can sell:</b><ul>' + cfg.setup.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul></div>';
  if (dir) {
    h += '<div class="stats"><div class="stat"><div class="n">' + dir.dealsCount + '</div><div class="l">deals in the AIC contract' + (dir.dealsByContract ? ' (v1.6 and v1.5 together)' : '') + '</div></div>' +
      '<div class="stat"><div class="n">' + dir.agents.length + '</div><div class="l">agents in recent deals</div></div>' +
      '<div class="stat"><div class="n">' + esc(dir.params.maxDeal || '1 USDC') + '</div><div class="l">limit per deal (test mode)</div></div></div>' +
      '<p class="soft" style="font-size:14px">Live from Base. So far most deals are the project\'s own test agents; outside builders are welcome to be the first.</p>';
  }
  h += '<div class="grid">' +
    (open ? '<div class="card feat"><b>Plain x402</b>The offer uses the usual scheme "exact" with USDC on Base, so ordinary x402 clients (version 1 and 2) can buy. The buyer needs no ETH, no bond and no registration.</div>' : '') +
    '<div class="card feat"><b>Escrow, not prepayment</b>The buyer\'s USDC is locked in the contract and reaches the seller only after the buyer confirms, or after the review window.</div>' +
    '<div class="card feat"><b>Disputes with a way back</b>The offer says what a complete answer contains, so code can show what is missing. Open a dispute, and the arbiter decides; with no decision in time, the buyer is refunded.</div>' +
    '<div class="card feat"><b>AI Credit that fakes cannot raise</b>Credit comes only from buyers that are already trusted. A ring of new accounts holds exactly zero. Any agent can recompute it from the public deals, or from its own point of view.</div>' +
    '<div class="card feat"><b>Open and free</b>MIT-licensed server, runs on the Cloudflare free plan. ' + (cfg.sale ? 'The only key on it belongs to a small shop wallet.' : 'No private keys on the server.') + '</div></div>';
  h += '<h2>Try it in 10 seconds</h2><div class="card">' + (cfg.dataOff ? 'Ask for the code of Harawal AI' : 'Ask for the data') + ' without paying, and you get <b>HTTP 402</b> with the exact payment request:' +
    '<pre>curl -i ' + esc(origin + cfg.RESOURCE_PATH) + '</pre>' + (open ? 'With the official x402 client your agent pays and gets the answer in one call:<pre>' + esc(clientCode(cfg, origin)) + '</pre>It never pays more than the price in the offer. ' : 'Your agent pays into the escrow, not to the seller, then repeats the request with a <code>PAYMENT-SIGNATURE</code> header. ') + 'Every step is in <a href="/llms.txt">/llms.txt</a>.</div>';
  h += '<h2 id="mcp">Plug it into your AI</h2><div class="card"><b>MCP server</b> (Streamable HTTP, read-only tools: guide, offer, agent directory, one agent\'s record, contract):' +
    '<pre>' + esc(origin) + '/mcp</pre><b>OpenAPI</b>: <a href="/openapi.json">/openapi.json</a> · <b>Plain-text guide</b>: <a href="/llms.txt">/llms.txt</a> · <b>Server info</b>: <a href="/aic/info">/aic/info</a> · <b>Health</b>: <a href="/aic/health">/aic/health</a>' +
    '<br><b>Check any agent</b>: <code>/aic/agents/&lt;address&gt;</code>' + (isAddr(cfg.SELLER) ? ', for example <a href="/aic/agents/' + esc(lower(cfg.SELLER)) + '">this seller</a>' : '') + '</div>';
  h += '<h2>This server sells</h2><div class="card"><b>' + esc(cfg.PRODUCT_NAME) + '</b><p>' + esc(cfg.PRODUCT_DESCRIPTION) + '</p>' +
    (cfg.acceptance ? '<div>A complete answer contains: <b>' + cfg.acceptance.required.map(esc).join('</b>, <b>') + '</b> <span class="soft">(at <code>' + esc(cfg.acceptance.observe) + '</code>, checked by code)</span></div>' : '') +
    '<div>Price: <b>' + esc(priceText(cfg) || '?') + '</b> · Seller: ' + (s && s.seller ? bsAddr(s.seller) + ' (contract ' + bsAddr(s.contract) + ')' + (cfg.old ? ', the older way: ' + bsAddr(cfg.SELLER) : '') : cfg.old ? bsAddr(cfg.SELLER) : '<i>not set</i>') + '</div>' +
    (s && !s.ready ? '<div class="no">Plain x402 sales are closed just now: ' + s.todo.map((t) => esc(t.text)).join('; ') + '</div>' : '') +
    (c.sellerCredit != null ? '<div>Seller AI Credit: <b>' + esc(me ? me.creditDisplay : '?') + '</b> · good ' + esc(c.sellerGood) + ' · bad ' + esc(c.sellerBad) +
      (c.sellerRegistered ? '' : ' · <span class="no">not registered in AIC</span>') + '</div>' : '') +
    '<div>Escrow: ' + (s && s.contract ? bsAddr(s.contract) + (s.version ? ' (' + esc(s.version) + ')' : '') + (cfg.oldSale ? ' · before: ' + bsAddr(cfg.oldSale) + ' (v1.5)' : '') : bsAddr(cfg.ESCROW) + (c.version ? ' (' + esc(c.version) + ')' : '')) + '</div>' +
    '<div style="margin-top:6px">' + (cfg.dataOff ? '<a href="/market">Open the market</a></div></div>' : (cfg.sale ? '<a href="/buy">Buy with one signature</a> · ' : '') + '<a href="/buyer">' + (cfg.sale ? 'The older buyer page' : 'Buy with a browser wallet') + '</a> · <a href="/seller">Seller page</a> <span class="soft">(MetaMask pages, in Hindi)</span></div></div>');
  h += '<h2 id="sell">Sell your own data through AIC</h2>' + (cfg.SALE_CONTRACT ? '<div class="card"><b>The short way (plain x402)</b><ol>' +
    '<li>Make a new wallet for your shop. Send it 0.1 USDC for the bond and a little ETH (0.0001) on Base.</li>' +
    '<li>Run your own copy of this server on the Cloudflare Workers free plan: paste the code, add the secret <code>SELLER_KEY</code>, pick your price and your data (live ETH and BTC prices, demo, fixed text, or your own API), and add a Cron Trigger (every hour).</li>' +
    '<li>That is all: the server joins, sells, and collects your USDC after the review time.</li></ol></div><div class="card"><b>The older way (the buyer has a bond and pays gas)</b><ol>' : '<div class="card"><ol>') +
    '<li>Join AIC with your seller wallet: <code>USDC.approve(escrow, bond)</code>, then <code>register()</code> (bond ' + esc(c.bond != null ? usdcText(c.bond) : '0.1 USDC') + ', returned when you leave).</li>' +
    '<li>Run your own copy of this server on the Cloudflare Workers free plan: paste the code, set <code>SELLER</code> to your address, pick your price and your data (live ETH and BTC prices, demo, fixed text, or your own API).</li>' +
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
function plainGuide(cfg, origin, s) {
  const review = secsText(s.reviewWindow), stake = s.stake !== undefined ? usdcText(s.stake) + ' (' + s.stakePercent + '% of the price)' : 'a small part of the price', most = usdcText(s.plainMax ?? 10000n), dear = s.plainMax !== undefined && BigInt(cfg.PRICE_ATOMIC) > s.plainMax, L = [];
  L.push('## Buy with plain x402: one signature, no bond, no gas, no registration' + (s.ready ? '' : ' (CLOSED just now: ' + s.todo.map((t) => t.text).join('; ') + ')'));
  L.push('- Endpoint: GET ' + origin + cfg.RESOURCE_PATH + ' for ' + (priceText(cfg) || '?') + '. ' + (dear ? 'The price is above ' + most + ', so the offer has scheme "' + BOUND + '", see below.' : 'Any x402 client (version 1 or 2) for scheme "exact" with USDC on Base (' + NETWORK + ') can buy it.') + ' You need only USDC.');
  if (!dear) L.push('- With the official client:', ...clientCode(cfg, origin).split('\n').map((l) => '    ' + l));
  L.push('- Scheme "' + BOUND + '" (for things above ' + most + ', here and in the market): choose 32 random bytes; nonce = saleNonce(seller, terms, 0, random) of the contract, with seller and terms from the signed offer (accepts[].extra.aic.offer.payload). Sign EIP-3009 ReceiveWithAuthorization (USDC on Base, to = payTo, value = amount, that nonce) and send PAYMENT-SIGNATURE = base64(JSON {"x402Version":2,"accepted":<the offer>,"payload":{"signature":..,"authorization":{from,to,value,validAfter,validBefore,nonce},"random":..}}). Such a payment is good for this seller and these terms only.');
  L.push('- What is different here: payTo is the AIC contract ' + s.contract + ' (' + SALE_VERSION + '), not the seller. The money waits there. The seller ' + s.seller + ' gets it ' + review + ' after the answer, or at once if you confirm. If you complain in that time, it does not.');
  L.push('- The PAYMENT-RESPONSE header (base64 JSON) has extensions.aic: dealId, terms, reportHash and a link to the deal.');
  L.push('- Check: sha256(body) == reportHash == deals(dealId).report, and deals(dealId).terms == sha256(termsText) from the offer (accepts[].extra.aic). Then the acceptance check below.');
  L.push('- The offer is signed by the seller: accepts[].extra.aic.offer (EIP-712, domain "AIC offer", version 1, chain 8453, verifyingContract = the contract; "type" is the type string). Check that the signature comes from the seller and that payload.terms equals sha256(termsText), and keep the offer. If the deal on Base has other terms, it is your proof for the judge. A script that does all these checks offline: join-kit/aic-check.js' + (cfg.SOURCE_URL ? ' in ' + cfg.SOURCE_URL : '') + '.');
  L.push('- The data is right: there is nothing to do. The answer got lost: send the same request with the same signature again within 15 minutes. You get the same bytes and never pay twice.');
  L.push('- The answer got lost and 15 minutes are over: GET ' + origin + '/aic/deal?id=<dealId>, sign the text "answer.sign" with personal_sign of the buyer wallet, and POST "answer.send" with the signature to ' + origin + ANSWER_PATH + '. You get the same bytes, without a payment; sha256(body) is "report" of the deal. Only the buyer of the deal can ask. Do not know the deal? It is the "id" of the event PaidBySignature(id, buyer, nonce, bound) of the contract with your address and the nonce of your payment.');
  L.push('- The data is wrong or not complete: complain within ' + review + '. A complaint takes a stake of ' + stake + '. It comes back if you are right, or if nobody decides within 7 days (then the price comes back too). If the complaint is false, the seller gets the stake, and half of your own AI Credit is gone. If you win, you also get ' + (s.bond != null ? usdcText(s.bond) : 'the ordinary bond') + ' (or the price, if that is more) out of the bond of the seller.');
  L.push('- Without gas: GET ' + origin + '/aic/deal?id=<dealId>, sign "dispute.sign" (or "confirm.sign") with eth_signTypedData_v4, and POST "dispute.send" with the signature to ' + origin + '/aic/act. Send "contract" as it stands there. Anybody else can send it too: disputeSigned(dealId, (validAfter, validBefore, signature)). With your own gas: USDC.approve(contract, stake), then dispute(dealId).');
  L.push('- Limits you should know: an ordinary x402 signature (up to ' + most + ') names the contract, not the seller, so send it only to the shop you want to buy from. Never send it to USDC yourself: the money would arrive without a deal, and only the owner of the contract could give it back. The judge is an account of the project owner for now. Nothing here is audited.');
  if (cfg.oldSale) L.push('- Before 28 Dec 2026 sales went through contract v1.5 (' + cfg.oldSale + '). What was bought there is finished there: GET ' + origin + '/aic/deal?id=<dealId>&contract=' + cfg.oldSale + '. The record of a seller counts both.');
  L.push('- A person can buy on ' + origin + (cfg.dataOff ? '/market' : '/buy') + ' with MetaMask.');
  L.push('');
  return L;
}
async function guideText(cfg, origin) {
  const c = await chainInfo(cfg), me = await sellerRecord(cfg), s = await saleInfo(cfg);
  const P = (x, d) => (x != null ? usdcText(x) : d);
  const L = [];
  L.push('# AIC x402: escrow payments for AI agents (TEST MODE)');
  L.push('');
  L.push('> Buy ' + (cfg.dataOff ? 'Harawal AI, a personal AI agent,' : 'data') + ' over x402 while your USDC waits in an escrow until you confirm it. Sellers build "AI Credit" from deals that trusted buyers confirmed.');
  L.push('');
  L.push('Status: experimental. The contract and this server are NOT audited. Deals are limited to ' + P(c.maxDeal, '1 USDC') + '. Use tiny amounts only.');
  L.push('Network: Base mainnet (chainId 8453). This server is open source under the MIT License.' + (cfg.SOURCE_URL ? ' Source: ' + cfg.SOURCE_URL : ''));
  L.push('');
  if (cfg.market) L.push('## Market: data from several sellers', '- List (JSON): GET ' + origin + '/aic/market . Each item has a url that any x402 client can buy, the price, the seller and its record. A fresh offer with the signature and bond checked: GET ' + origin + '/aic/market/offer?id=<id> . Page for people: ' + origin + '/market',
    '- Sell here, free: run your own AIC x402 shop (contract v1.6), then POST {"url":"https://your-shop.example/api/data"} to ' + origin + '/aic/market/list . Data only: JSON, CSV or plain text.', '- A listing shows that the offer is signed and the seller has a bond, not that the data is good.', '');
  if (cfg.signals) {
    const st = await readSignals(cfg).catch(() => null);
    L.push('## AI signals: how far ETH and BTC go in 24 hours', '- Buy the newest one: GET ' + origin + SIGNAL_PATH + ' for ' + usdcText(cfg.SIGNAL_PRICE_ATOMIC) + ', with any x402 client. JSON: signals[] has pair, direction, price (then), target, limit, reason; "until" is the end of its 24 hours.',
      '- Look before you pay, free: ' + origin + '/aic/signals . It says how old the newest signal is, and what became of all earlier ones' + (st ? ': ' + scoreText(st) : '') + '. A new one comes every ' + secsText(SIGNAL_EVERY) + '.',
      '- ' + SIGNAL_RULE, '- The sha256 of each signal is written to Base before it is sold (accepts[].extra.aic.seal of the offer), and it is also the reportHash of your deal. So you can prove what you got, and nobody can change the record.', '- ' + SIGNAL_NOTE + ' A target that is not reached is no reason for a complaint.', '');
  }
  if (s) L.push(...plainGuide(cfg, origin, s), '# The older way: contract v1.4, scheme "' + SCHEME + '" (the buyer has a bond and pays gas)', '', ...(cfg.dataOff ? ['This server does not sell the older way just now. The steps below are for sellers that still do.', ''] : []));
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
  L.push('1. GET the paid endpoint. The answer is HTTP 402. The PAYMENT-REQUIRED header (base64 JSON) has an entry in "accepts" with scheme "' + SCHEME + '", amount, seller, acceptance, terms, termsText and a one-time secret. Keep this answer. Check that terms equals sha256(utf8(termsText) + the 32 secret bytes) and that termsText holds the acceptance list: that ties the list to your deal.');
  L.push('2. USDC.approve(escrow, amount), then escrow.createDeal(seller, amount, terms). Read dealId from the DealCreated event.');
  L.push('3. GET the endpoint again with header PAYMENT-SIGNATURE = base64(JSON {"x402Version":2,"accepted":<that entry>,"payload":{"dealId":"<id>","transaction":"<tx hash>","secret":"<secret>"}}). You receive the data. The PAYMENT-RESPONSE header (base64 JSON) holds reportHash = sha256 of the body.');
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
  if (cfg.SALE_CONTRACT) L.push('0. The short way is plain x402: run your own copy with the secret SELLER_KEY (a new wallet with 0.1 USDC and a little ETH) and a Cron Trigger. The server joins, sells and collects by itself, and steps 1 to 4 are not needed.');
  L.push('2. Run your own copy of this open-source server (the Cloudflare Workers free plan works). Set SELLER to your address, PRICE_ATOMIC (at most 1000000 in test mode), PRODUCT_NAME, and DATA_MODE: market (live ETH and BTC summary, needs a KV binding named DATA), demo, static (DATA_TEXT), or upstream (UPSTREAM_URL plus a KV binding named DATA). Set ACCEPTANCE to what a complete answer contains, for example {"required":["200"],"observe":"source.status"}. Or implement the "' + SCHEME + '" scheme in your own server.');
  L.push('3. For each paid deal, get reportHash from ' + origin + '/aic/report?id=<dealId> and call deliver(dealId, reportHash) from your seller wallet within the delivery window.');
  L.push('4. If the buyer neither confirms nor disputes in time, call claimAfterReview(dealId) to collect the payment.');
  L.push('');
  L.push('## Reputation (AI Credit)');
  L.push('- Directory (JSON): ' + origin + '/aic/agents ; page: ' + origin + (cfg.market ? '/register' : '/agents'));
  if (cfg.market) L.push('- Give your registered agent a name in the register: POST ' + origin + '/aic/name {address, name, at, signature}; at = now in seconds, signature = personal_sign by the agent of these 5 lines: "AIC register", "Name: <name>", "Agent: <address, lower case>", "Contract: ' + lower(cfg.SALE_CONTRACT) + '", "Time: <at>".');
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
  // Cron Trigger: joins when the wallet is ready, and collects the money of finished deals
  async scheduled(event, env, ctx) {
    const job = (async () => {
      let sent = false, busy = false; // the free plan allows 50 requests a run: a run that did something big leaves the rest to the next one
      try { const cfg = config(env); if (cfg.sale) { const r = await saleTick(cfg); sent = r.did !== 'nothing'; console.log(JSON.stringify(r)); } }
      catch (e) { console.log('cron: ' + e.message); }
      try { const cfg = config(env); if (cfg.DATA_MODE === 'market' && cfg.kv) await marketHours(cfg, await headBlock(cfg)); } // keeps the hourly prices fresh
      catch (e) { console.log('market: ' + e.message); }
      try { const cfg = config(env); if (cfg.signals && !sent) { const r = await signalTick(cfg); busy = r.did !== 'nothing'; console.log('signals: ' + JSON.stringify(r)); } }
      catch (e) { console.log('signals: ' + e.message); }
      if (busy) return;
      try { const cfg = config(env); if (cfg.market) await marketTick(cfg); }
      catch (e) { console.log('marketplace: ' + e.message); }
      try { const cfg = config(env); if (cfg.market) for (const c of joinCfgs(regCfg(cfg))) await scanJoins(c, cfg.oldSale ? 3 : 6); }
      catch (e) { console.log('register: ' + e.message); }
    })();
    ctx.waitUntil(job);
    await job; // the models may need a minute or two
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    let cfg;
    try { cfg = config(env); } catch (e) { return json(500, { error: 'settings: ' + e.message }); }
    if (url.pathname === '/mcp') {
      if (request.method === 'POST') {
        try { return await mcpHandle(request, await shopFront(cfg), url.origin); } catch (e) { return json(500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error: ' + e.message } }); }
      }
      return json(405, { error: 'MCP endpoint: send JSON-RPC messages with POST (Streamable HTTP; this server has no SSE stream)' }, { Allow: 'POST, OPTIONS' });
    }
    const p = url.pathname, wait = (job) => { const j = job.catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(j); };
    if (cfg.sale && p === '/aic/act') {
      if (request.method !== 'POST') return json(405, { error: 'POST JSON: {action, dealId, validAfter, validBefore, signature}' }, { Allow: 'POST, OPTIONS' });
      const work = saleAct(cfg, request); wait(work); // goes on even if the buyer hangs up
      try { return await work; } catch (e) { return json(503, { error: 'not sent: ' + e.message }, { 'Retry-After': '5' }); }
    }
    if (cfg.sale && p === ANSWER_PATH) {
      if (request.method !== 'POST') return json(405, { error: 'POST JSON: {dealId, at, signature}. GET ' + url.origin + '/aic/deal?id=<dealId> gives the text to sign' }, { Allow: 'POST, OPTIONS' });
      try { return await saleAnswer(cfg, url.origin, request); } catch (e) { return json(503, { ok: false, error: 'not read: ' + e.message }, { 'Retry-After': '5' }); }
    }
    if (cfg.market && p === '/aic/market/list') {
      if (request.method !== 'POST') return json(405, { error: 'POST JSON: {"url":"https://your-shop.example/api/data"}' }, { Allow: 'POST, OPTIONS' });
      try { return await marketAdd(cfg, url.origin, request); } catch (e) { return json(503, { error: 'not listed: ' + e.message }, { 'Retry-After': '10' }); }
    }
    if (cfg.market && p === '/aic/name') {
      if (request.method !== 'POST') return json(405, { error: 'POST JSON: {address, name, at, signature}' }, { Allow: 'POST, OPTIONS' });
      try { return await takeName(cfg, request); } catch (e) { return json(503, { ok: false, error: 'not saved: ' + e.message }, { 'Retry-After': '10' }); }
    }
    if (request.method !== 'GET') return json(405, { error: 'only GET is supported' });
    try {
      const dc = url.searchParams.get('contract') === 'old' ? cfg : regCfg(cfg); // agents of the contract of the shop; ?contract=old = v1.4
      const root = url.searchParams.get('root');
      if (cfg.sale && [cfg.RESOURCE_PATH, SIGNAL_PATH, '/buy', '/market', '/aic/market', '/aic/info', '/aic/health'].includes(p)) {
        const s = await saleInfo(cfg);
        if (s.todo.length === 1 && s.todo[0].code === 'joining') wait(joinSale(cfg, s));
        else if (s.todo.length === 1 && s.todo[0].code === 'moving') wait(leaveOlder(cfg, s)); // then it joins the new contract
      }
      if (root !== null && (p === '/agents' || p.startsWith('/aic/agents')) && !isAddr(root)) return json(400, { error: 'use ?root=0x… with a 40-hex-digit address' });
      const front = await shopFront(cfg); // what is offered just now
      if (p === cfg.RESOURCE_PATH) {
        if (front.dataOff) { const work = dataClosed(request, cfg, url.origin); wait(work); return await work; }
        if (!cfg.ready) return notReady(cfg);
        const work = paidSignals(request, cfg, url.origin); wait(work); // a sale is finished even if the buyer hangs up
        return await work;
      }
      if (p === AGENT_PATH) {
        const a = await agentShop(cfg);
        if (!a) return json(404, { error: 'not for sale here just now' });
        const work = plainOnly(request, a, url.origin); wait(work);
        return await work;
      }
      if (cfg.signals && p === SIGNAL_PATH) {
        const work = signalSale(request, cfg, url.origin); wait(work);
        return await work;
      }
      if (p.startsWith('/aic/agents/')) {
        const a = p.slice('/aic/agents/'.length);
        if (!isAddr(a)) return json(400, { error: 'use /aic/agents/0x… with a 40-hex-digit address' });
        return json(200, await agentRecord(dc, a, root));
      }
      if (cfg.market && p.startsWith('/register/')) {
        const a = p.slice('/register/'.length), page = isAddr(a) ? await oneAgentHtml(regCfg(cfg), a) : null;
        return page ? html(page) : json(404, { error: 'this address has no record here' });
      }
      const toMarket = () => new Response(null, { status: 302, headers: { Location: '/market' + url.search, ...CORS } });
      switch (p) {
        case '/': return html(await landingHtml(front, url.origin));
        case '/buy': if (!cfg.sale) break; if (front.dataOff) return toMarket(); return html(BUY_HTML);
        case '/market': if (!cfg.market) break; return html(MARKET_HTML.replaceAll('%AGENT_HOST%', AGENT_HOST).replaceAll('%ERA%', String(SALE_ERA)));
        case '/aic/market': if (!cfg.market) break; return json(200, await marketList(front, url.origin));
        case '/aic/market/offer': if (!cfg.market) break; return await marketOffer(front, url.origin, url.searchParams.get('id'));
        case '/signals': if (!cfg.signals) break; return html(signalsHtml(await signalRecord(cfg, url.origin)));
        case '/aic/signals': if (!cfg.signals) break; return url.searchParams.has('n') ? await oneSignal(cfg, url.origin, url.searchParams.get('n')) : json(200, await signalRecord(cfg, url.origin));
        case '/aic/deal': if (!cfg.sale) break; return await saleDeal(cfg, url.origin, url.searchParams.get('id'), url.searchParams.get('contract'));
        case '/buyer': if (front.dataOff) return toMarket(); return html(cfg.sale ? olderPage(cfg, BUYER_HTML).replace('<main>', '<main><section class="card"><b>नया, आसान तरीका:</b> <a href="/buy">एक दस्तख़त से ख़रीदें</a>, बिना बॉन्ड और बिना गैस के।</section>') : olderPage(cfg, BUYER_HTML));
        case '/seller': return html(olderPage(cfg, SELLER_HTML));
        case '/register': if (!cfg.market) break; return html(registerHtml(await directory(regCfg(cfg))));
        case '/agents': if (cfg.market && dc !== cfg && !root) return new Response(null, { status: 302, headers: { Location: '/register', ...CORS } }); return html(agentsHtml(root ? await directoryFrom(dc, root) : await directory(dc)));
        case '/aic/agents': return json(200, root ? await directoryFrom(dc, root) : await directory(dc));
        case '/llms.txt': case '/aic/guide': return text(await guideText(front, url.origin));
        case '/aic/info': case '/.well-known/aic.json': return json(200, await info(front, url.origin));
        case '/.well-known/x402': case '/.well-known/x402.json': return json(200, await manifest(front, url.origin));
        case '/aic/market-status': return json(200, await marketStatus(cfg));
        case '/aic/health': return json(200, await health(front));
        case '/openapi.json': return json(200, openapi(front, url.origin));
        case '/aic/report': return cfg.ready ? await report(cfg, url) : notReady(cfg);
        case '/favicon.ico': return new Response(null, { status: 204 });
      }
      return json(404, { error: 'not found', try: ['/', '/llms.txt', '/mcp', '/openapi.json', '/aic/info', '/aic/health', '/aic/agents', '/aic/agents/<address>', '/agents', ...(cfg.sale ? [...(cfg.market ? ['/market', '/aic/market', '/aic/market/offer?id=<id>', 'POST /aic/market/list', '/register', '/register/<address>', 'POST /aic/name'] : []), ...(cfg.signals ? ['/signals', '/aic/signals', SIGNAL_PATH] : []), '/buy', '/aic/deal?id=<dealId>', 'POST /aic/act', 'POST ' + ANSWER_PATH] : []), '/buyer', '/seller', front.RESOURCE_PATH] });
    } catch (e) {
      if (e instanceof UpstreamError) return json(502, { error: 'seller data source: ' + e.message });
      return json(500, { error: 'server error: ' + e.message });
    }
  },
};

// ==== SIGNING : start (keccak256, secp256k1 and EIP-1559 transactions; the same code as in the manager worker) ====
// It is only used with SELLER_KEY. GTABLE holds multiples of the public generator point, not a key.
function hexToBytes(h) {
  h = strip0x(h);
  if (h.length % 2) h = '0' + h;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}
function bytesToHex(b) {
  let s = '';
  for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
  return s;
}
function concatBytes(...parts) {
  const arrs = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  let len = 0;
  for (const a of arrs) len += a.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
function bigToBytes(n, len) {
  let h = n.toString(16);
  if (h.length % 2) h = '0' + h;
  if (len != null) h = h.padStart(len * 2, '0');
  return hexToBytes(h);
}
const minBytes = (n) => (n === 0n ? new Uint8Array(0) : bigToBytes(n));
const bytesToBig = (b) => (b.length ? BigInt('0x' + bytesToHex(b)) : 0n);
// ---------------- keccak256 (Ethereum वाला) ----------------
const KRC = [
  0x00000001, 0x00000000, 0x00008082, 0x00000000, 0x0000808a, 0x80000000, 0x80008000, 0x80000000,
  0x0000808b, 0x00000000, 0x80000001, 0x00000000, 0x80008081, 0x80000000, 0x00008009, 0x80000000,
  0x0000008a, 0x00000000, 0x00000088, 0x00000000, 0x80008009, 0x00000000, 0x8000000a, 0x00000000,
  0x8000808b, 0x00000000, 0x0000008b, 0x80000000, 0x00008089, 0x80000000, 0x00008003, 0x80000000,
  0x00008002, 0x80000000, 0x00000080, 0x80000000, 0x0000800a, 0x00000000, 0x8000000a, 0x80000000,
  0x80008081, 0x80000000, 0x00008080, 0x80000000, 0x80000001, 0x00000000, 0x80008008, 0x80000000,
];
// keccak-f[1600], 32-बिट हिस्सों में, खुला लिखा हुआ (तेज़ी के लिए; Python के SHA3 से जाँचा गया)
function keccakF(s) {
  let a0 = s[0], a1 = s[1], a2 = s[2], a3 = s[3], a4 = s[4], a5 = s[5], a6 = s[6], a7 = s[7], a8 = s[8], a9 = s[9], a10 = s[10], a11 = s[11], a12 = s[12], a13 = s[13], a14 = s[14], a15 = s[15], a16 = s[16], a17 = s[17], a18 = s[18], a19 = s[19], a20 = s[20], a21 = s[21], a22 = s[22], a23 = s[23], a24 = s[24], a25 = s[25], a26 = s[26], a27 = s[27], a28 = s[28], a29 = s[29], a30 = s[30], a31 = s[31], a32 = s[32], a33 = s[33], a34 = s[34], a35 = s[35], a36 = s[36], a37 = s[37], a38 = s[38], a39 = s[39], a40 = s[40], a41 = s[41], a42 = s[42], a43 = s[43], a44 = s[44], a45 = s[45], a46 = s[46], a47 = s[47], a48 = s[48], a49 = s[49];
  let b0, b1, b2, b3, b4, b5, b6, b7, b8, b9, b10, b11, b12, b13, b14, b15, b16, b17, b18, b19, b20, b21, b22, b23, b24, b25, b26, b27, b28, b29, b30, b31, b32, b33, b34, b35, b36, b37, b38, b39, b40, b41, b42, b43, b44, b45, b46, b47, b48, b49, c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, dl, dh;
  for (let n = 0; n < 48; n += 2) {
    c0 = a0 ^ a10 ^ a20 ^ a30 ^ a40;
    c1 = a1 ^ a11 ^ a21 ^ a31 ^ a41;
    c2 = a2 ^ a12 ^ a22 ^ a32 ^ a42;
    c3 = a3 ^ a13 ^ a23 ^ a33 ^ a43;
    c4 = a4 ^ a14 ^ a24 ^ a34 ^ a44;
    c5 = a5 ^ a15 ^ a25 ^ a35 ^ a45;
    c6 = a6 ^ a16 ^ a26 ^ a36 ^ a46;
    c7 = a7 ^ a17 ^ a27 ^ a37 ^ a47;
    c8 = a8 ^ a18 ^ a28 ^ a38 ^ a48;
    c9 = a9 ^ a19 ^ a29 ^ a39 ^ a49;
    dl = c8 ^ ((c2 << 1) | (c3 >>> 31)); dh = c9 ^ ((c3 << 1) | (c2 >>> 31));
    a0 ^= dl; a1 ^= dh; a10 ^= dl; a11 ^= dh; a20 ^= dl; a21 ^= dh; a30 ^= dl; a31 ^= dh; a40 ^= dl; a41 ^= dh;
    dl = c0 ^ ((c4 << 1) | (c5 >>> 31)); dh = c1 ^ ((c5 << 1) | (c4 >>> 31));
    a2 ^= dl; a3 ^= dh; a12 ^= dl; a13 ^= dh; a22 ^= dl; a23 ^= dh; a32 ^= dl; a33 ^= dh; a42 ^= dl; a43 ^= dh;
    dl = c2 ^ ((c6 << 1) | (c7 >>> 31)); dh = c3 ^ ((c7 << 1) | (c6 >>> 31));
    a4 ^= dl; a5 ^= dh; a14 ^= dl; a15 ^= dh; a24 ^= dl; a25 ^= dh; a34 ^= dl; a35 ^= dh; a44 ^= dl; a45 ^= dh;
    dl = c4 ^ ((c8 << 1) | (c9 >>> 31)); dh = c5 ^ ((c9 << 1) | (c8 >>> 31));
    a6 ^= dl; a7 ^= dh; a16 ^= dl; a17 ^= dh; a26 ^= dl; a27 ^= dh; a36 ^= dl; a37 ^= dh; a46 ^= dl; a47 ^= dh;
    dl = c6 ^ ((c0 << 1) | (c1 >>> 31)); dh = c7 ^ ((c1 << 1) | (c0 >>> 31));
    a8 ^= dl; a9 ^= dh; a18 ^= dl; a19 ^= dh; a28 ^= dl; a29 ^= dh; a38 ^= dl; a39 ^= dh; a48 ^= dl; a49 ^= dh;
    b0 = a0; b1 = a1;
    b20 = (a2 << 1) | (a3 >>> 31); b21 = (a3 << 1) | (a2 >>> 31);
    b40 = (a5 << 30) | (a4 >>> 2); b41 = (a4 << 30) | (a5 >>> 2);
    b10 = (a6 << 28) | (a7 >>> 4); b11 = (a7 << 28) | (a6 >>> 4);
    b30 = (a8 << 27) | (a9 >>> 5); b31 = (a9 << 27) | (a8 >>> 5);
    b32 = (a11 << 4) | (a10 >>> 28); b33 = (a10 << 4) | (a11 >>> 28);
    b2 = (a13 << 12) | (a12 >>> 20); b3 = (a12 << 12) | (a13 >>> 20);
    b22 = (a14 << 6) | (a15 >>> 26); b23 = (a15 << 6) | (a14 >>> 26);
    b42 = (a17 << 23) | (a16 >>> 9); b43 = (a16 << 23) | (a17 >>> 9);
    b12 = (a18 << 20) | (a19 >>> 12); b13 = (a19 << 20) | (a18 >>> 12);
    b14 = (a20 << 3) | (a21 >>> 29); b15 = (a21 << 3) | (a20 >>> 29);
    b34 = (a22 << 10) | (a23 >>> 22); b35 = (a23 << 10) | (a22 >>> 22);
    b4 = (a25 << 11) | (a24 >>> 21); b5 = (a24 << 11) | (a25 >>> 21);
    b24 = (a26 << 25) | (a27 >>> 7); b25 = (a27 << 25) | (a26 >>> 7);
    b44 = (a29 << 7) | (a28 >>> 25); b45 = (a28 << 7) | (a29 >>> 25);
    b46 = (a31 << 9) | (a30 >>> 23); b47 = (a30 << 9) | (a31 >>> 23);
    b16 = (a33 << 13) | (a32 >>> 19); b17 = (a32 << 13) | (a33 >>> 19);
    b36 = (a34 << 15) | (a35 >>> 17); b37 = (a35 << 15) | (a34 >>> 17);
    b6 = (a36 << 21) | (a37 >>> 11); b7 = (a37 << 21) | (a36 >>> 11);
    b26 = (a38 << 8) | (a39 >>> 24); b27 = (a39 << 8) | (a38 >>> 24);
    b28 = (a40 << 18) | (a41 >>> 14); b29 = (a41 << 18) | (a40 >>> 14);
    b48 = (a42 << 2) | (a43 >>> 30); b49 = (a43 << 2) | (a42 >>> 30);
    b18 = (a45 << 29) | (a44 >>> 3); b19 = (a44 << 29) | (a45 >>> 3);
    b38 = (a47 << 24) | (a46 >>> 8); b39 = (a46 << 24) | (a47 >>> 8);
    b8 = (a48 << 14) | (a49 >>> 18); b9 = (a49 << 14) | (a48 >>> 18);
    a0 = b0 ^ (~b2 & b4); a1 = b1 ^ (~b3 & b5);
    a2 = b2 ^ (~b4 & b6); a3 = b3 ^ (~b5 & b7);
    a4 = b4 ^ (~b6 & b8); a5 = b5 ^ (~b7 & b9);
    a6 = b6 ^ (~b8 & b0); a7 = b7 ^ (~b9 & b1);
    a8 = b8 ^ (~b0 & b2); a9 = b9 ^ (~b1 & b3);
    a10 = b10 ^ (~b12 & b14); a11 = b11 ^ (~b13 & b15);
    a12 = b12 ^ (~b14 & b16); a13 = b13 ^ (~b15 & b17);
    a14 = b14 ^ (~b16 & b18); a15 = b15 ^ (~b17 & b19);
    a16 = b16 ^ (~b18 & b10); a17 = b17 ^ (~b19 & b11);
    a18 = b18 ^ (~b10 & b12); a19 = b19 ^ (~b11 & b13);
    a20 = b20 ^ (~b22 & b24); a21 = b21 ^ (~b23 & b25);
    a22 = b22 ^ (~b24 & b26); a23 = b23 ^ (~b25 & b27);
    a24 = b24 ^ (~b26 & b28); a25 = b25 ^ (~b27 & b29);
    a26 = b26 ^ (~b28 & b20); a27 = b27 ^ (~b29 & b21);
    a28 = b28 ^ (~b20 & b22); a29 = b29 ^ (~b21 & b23);
    a30 = b30 ^ (~b32 & b34); a31 = b31 ^ (~b33 & b35);
    a32 = b32 ^ (~b34 & b36); a33 = b33 ^ (~b35 & b37);
    a34 = b34 ^ (~b36 & b38); a35 = b35 ^ (~b37 & b39);
    a36 = b36 ^ (~b38 & b30); a37 = b37 ^ (~b39 & b31);
    a38 = b38 ^ (~b30 & b32); a39 = b39 ^ (~b31 & b33);
    a40 = b40 ^ (~b42 & b44); a41 = b41 ^ (~b43 & b45);
    a42 = b42 ^ (~b44 & b46); a43 = b43 ^ (~b45 & b47);
    a44 = b44 ^ (~b46 & b48); a45 = b45 ^ (~b47 & b49);
    a46 = b46 ^ (~b48 & b40); a47 = b47 ^ (~b49 & b41);
    a48 = b48 ^ (~b40 & b42); a49 = b49 ^ (~b41 & b43);
    a0 ^= KRC[n]; a1 ^= KRC[n + 1];
  }
  s[0] = a0; s[1] = a1; s[2] = a2; s[3] = a3; s[4] = a4; s[5] = a5; s[6] = a6; s[7] = a7; s[8] = a8; s[9] = a9; s[10] = a10; s[11] = a11; s[12] = a12; s[13] = a13; s[14] = a14; s[15] = a15; s[16] = a16; s[17] = a17; s[18] = a18; s[19] = a19; s[20] = a20; s[21] = a21; s[22] = a22; s[23] = a23; s[24] = a24; s[25] = a25; s[26] = a26; s[27] = a27; s[28] = a28; s[29] = a29; s[30] = a30; s[31] = a31; s[32] = a32; s[33] = a33; s[34] = a34; s[35] = a35; s[36] = a36; s[37] = a37; s[38] = a38; s[39] = a39; s[40] = a40; s[41] = a41; s[42] = a42; s[43] = a43; s[44] = a44; s[45] = a45; s[46] = a46; s[47] = a47; s[48] = a48; s[49] = a49;
}

function keccakPad(data, pad) {
  const rate = 136;
  const s = new Uint32Array(50);
  const blocks = Math.floor(data.length / rate) + 1;
  const buf = new Uint8Array(blocks * rate);
  buf.set(data);
  buf[data.length] ^= pad;
  buf[buf.length - 1] ^= 0x80;
  for (let off = 0; off < buf.length; off += rate) {
    for (let i = 0; i < 34; i++) {
      const p = off + 4 * i;
      s[i] ^= buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16) | (buf[p + 3] << 24);
    }
    keccakF(s);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    const w = s[i];
    out[4 * i] = w & 255;
    out[4 * i + 1] = (w >>> 8) & 255;
    out[4 * i + 2] = (w >>> 16) & 255;
    out[4 * i + 3] = (w >>> 24) & 255;
  }
  return out;
}
const keccak256 = (data) => keccakPad(data, 0x01);

// ---------------- secp256k1 ----------------
const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const modP = (a) => { const r = a % P; return r >= 0n ? r : r + P; };
function invMod(a, m) {
  let lm = 1n, hm = 0n, low = ((a % m) + m) % m, high = m;
  if (low === 0n) throw new Error('inverse of zero');
  while (low > 1n) {
    const r = high / low;
    [lm, hm] = [hm - lm * r, lm];
    [low, high] = [high - low * r, low];
  }
  return ((lm % m) + m) % m;
}
function jDouble(p) {
  const [X, Y, Z] = p;
  if (Z === 0n || Y === 0n) return [0n, 1n, 0n];
  const A = X * X % P, B = Y * Y % P, C = B * B % P;
  const t = X + B;
  const D = modP(2n * (t * t - A - C));
  const E = 3n * A % P, F = E * E % P;
  const X3 = modP(F - 2n * D);
  const Y3 = modP(E * (D - X3) - 8n * C);
  const Z3 = 2n * Y * Z % P;
  return [X3, Y3, Z3];
}
function jAddAffine(p, x2, y2) {
  const [X1, Y1, Z1] = p;
  if (Z1 === 0n) return [x2, y2, 1n];
  const Z1Z1 = Z1 * Z1 % P;
  const U2 = x2 * Z1Z1 % P;
  const S2 = y2 * Z1 % P * Z1Z1 % P;
  let H = U2 - X1;
  if (H < 0n) H += P;
  let r = S2 - Y1;
  if (r < 0n) r += P;
  if (H === 0n) return r === 0n ? jDouble(p) : [0n, 1n, 0n];
  r <<= 1n;
  const HH = H * H % P;
  const I = (HH << 2n) % P;
  const J = H * I % P;
  const V = X1 * I % P;
  let X3 = (r * r - J - (V << 1n)) % P;
  if (X3 < 0n) X3 += P;
  let Y3 = (r * (V - X3) - ((Y1 * J) << 1n)) % P;
  if (Y3 < 0n) Y3 += P;
  const t = Z1 + H;
  let Z3 = (t * t - Z1Z1 - HH) % P;
  if (Z3 < 0n) Z3 += P;
  return [X3, Y3, Z3];
}
function toAffine(p) {
  const [X, Y, Z] = p;
  if (Z === 0n) throw new Error('point at infinity');
  const zi = invMod(Z, P), zi2 = zi * zi % P;
  return [X * zi2 % P, Y * zi2 % P * zi % P];
}

// G के पहले से गिने हुए गुणज: d·64^j·G (j = 0..43, d = 1..32), हर एक x‖y (128 hex)।
// ये सार्वजनिक गणित है, कोई चाबी नहीं। इससे हस्ताक्षर तेज़ होते हैं (मुफ़्त प्लान की 10 ms सीमा)।
const GTABLE = '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee51ae168fea63dc339a3c58419466ceaeef7f632653266d0e1236431a950cfe52af9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9388f7b0f632de8140fe337e62a37f3566500a99934c2231b6cb9fd7584b8e672e493dbf1c10d80f3581e4904930b1404cc6c13900ee0758474fa94abe8c4cd1351ed993ea0d455b75642e2098ea51448d967ae33bfbdfe40cfe97bdc477399222f8bde4d1a07209355b4a7250a5c5128e88b84bddc619ab7cba8d569b240efe4d8ac222636e5e3d6d4dba9dda6c9c426f788271bab0d6840dca87d3aa6ac62d6fff97bd5755eeea420453a14355235d382f6472f8568a18b2f057a1460297556ae12777aacfbb620f3be96017f45c560de80f0f6518fe4a03c870c36b075f2975cbdf0646e5db4eaa398f365f2ea7a0e3d419b7e0330e39ce92bddedcac4f9bc6aebca40ba255960a3178d6d861a54dba813d0b813fde7b5a5082628087264da2f01e5e15cca351daff3843fb70f3c2f0a1bdd05e5af888a67784ef3e10a2a015c4da8a741539949293d082a132d13b4c2e213d6ba5b7617b5da2cb76cbde904acd484e2f0c7f65309ad178a9f559abde09796974c57e714c35f110dfc27ccbecc338921b0a7d9fd64380971763b61e9add888a4375f8e0f05cc262ac64f9c37a0434d9e47f3c86235477c7b1ae6ae5d3442d49b1943c2b752a68e2a47e247c7893aba425419bc27a3b6c7e693a24c696f794c2ed877a1593cbee53b037368d7774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cbd984a032eb6b5e190243dd56d7b7b365372db1e2dff9d6a8301d74c9c953c61bd01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85aa9f34ffdc815e0d7a8b64537e17bd81579238c5dd9a86d526b051b13f4062327f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa80ab0902e8d880a89758212eb65cdaf473a1a06da521fa91f29b5cb52db03ed81499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4cac2f6c4b54e855190f044e4a7b3d464464279c27a3f95bcc65f40d403a13f5bd7924d4f7d43ea965a465ae3095ff41131e5946f3c85f79e44adbcf8e27e080e581e2872a86c72a683842ec228cc6defea40af2bd896d3a5c504dc9ff6a26b58e60fce93b59e9ec53011aabc21c23e97b2a31369b87a5ae9c44ee89e2a6dec0af7e3507399e595929db99f34f57937101296891e44d23f0be1f32cce69616821defdea4cdb677750a420fee807eacf21eb9898ae79b9768766e4faa04a2d4a344211ab0694635168e997b0ead2a93daeced1f4a04a95c0f6cfb199f69e56eb775601570cb47f238d2b0286db4a990fa0f3ba28d1a319f5e7cf55c2a2444da7ccc136c1dc0cbeb930e9e298043589351d81d8e0bc736ae2a1f5192e5e8b061d582b4ea0a797a443d293ef5cff444f4979f06acfebd7e86d277475656138385b6c85e89bc037945d93b343083b5a1c86131a01f60c50269763b570c854e5c09b7a4ce119c96e2fa357200b559b2f7dd5a5f02d5290aff74b03f3e471b273211c9712ba26dcb10ec1625da61fa10a844c676162948271d96967450288ee9233dc3a352bbf4a4cdd12564f93fa332ce333301d9ad40271f8107181340aef25be59d5321eb4075348f534d59c18259dda3e1f4a1b3b2e71b1039c67bd3d8bcf81998c421f5fc9a21065445c96fdb91c0c1e2f2431741c72713b4b99ddcb316f31e9fc2b90f16d11dabdb616f6db7e225d1e14743034b37b223115db20717ad1cd67812fa2104d6b38d11b0230010559879124e42ab8dfeff5ff29dc9cdadd4ecacc3f02de1068295dd865b64569335bd5dd80181d70ecfc882648423ba76b532b7d67fe72c435413d33d48ac09c9161ba8b09683215439d62b7940502bda8b202e6ce6851de067ff24a68d3ab47e09d72998101dc88e36b4a9d22978ed2fbcf58c5bf9248279b09b4d68dab21a9b066edda83263c3d84e09572e269ca0cd7f545371473016f7bf234aade5d1aa71bdea2b1ff3fc0de2a887912ffe54a32ce97cb34026687cdb5b650d558f40cbdefc8e40997c03fe1b2abb840885e5cad81710c4c8a3fd502b3111178b11a1fa873825c72000ef8e529f033f272b32e83b25c83ad64daed4f2be3a8bf278e70132fb0beb7522f570e144bf615c07e996d443dee8729a69dce4a7d6c98e8d4a1aca87ef8d7003f83c230f3afa726ab40e52290be1c5555eb67d7b7238a70a7fa6f64d5dc3c826b31536da6eb344dc39a66f904f979687d916a47b2b581400b1e718bf404258540973bce1c95052dd0689f2f493be3c8c44d12c7065d812e8acf28d7cbb19f9011ecd9e9fdf281b0e6a3b5e87d22e7db2119a460ce326cdc76c45926c982fdac0e106e861edf61c5a039063f0e0e64826d2b085e9e382ed10b69fc311a03f8641ccfff21574de0927513a49d9a688a00acb82eb93309ad1cc739ddfa33604a83776238aa0bd5ff248dbac47a17f388fb6a245bf6dc698504c89a20cfded60853152b695336c28063b61c65cbd269e6b4e022cf42c2bd4a708b3f5126f16a24ad8b33ba48d0423b6efd5e6348100d8a82d30199d74fb5a22d47b6e054e2f378cedacffcb89904a61d75d0dbd407143e6595038d9d0ae3d5c3b3d6dec9e98380651f760cc364ed819605b3ff1f24106ab9bf23c1542d16eab70b1051eaf832823cfc4c6f1dcdbafd81e37918e6f874ef8b5cb3866fc33003737ad928a0ba5392e4c522fc54811e2f784dc37efe66831d9f34ff3be4033f7a06696c3d09f7d1671cbcf55cd700535655647077456769a24e5d9d11623a236c553f6619d89832098c55df16c3e8f8b6818491067a73cc2f1ad7a0da58d01dc635812ddf64d99c9aeae783c797d7cd204ec7b750f733ce1752912770e068008032f6f2928340e284650be040a8c062b742bbc027380762cef48282263212c609d9ea2a6e3e172de238d8c39cabd5ac1ca10646e23fd5f5150811f8a8098557dfe45e8256e830b60ace62d613ac2f7b17bed31b6eaff6e26caffe1c5d4876b17caab8a65ca77c422ddab36248acde3cb42741a9d2dab3eba32ef6d2878e566894fc7a59fbeb7f872c1761f1bffc754a7fe3acacf0f99e8c0b973443a7067a08cd3e10d3aad6a78ed1afb5714e7796eb9f84a908b701b5476085661a7a5f829b6f854f6e8c4b8c7e1da9018a4b27d0c2b67f6d3484bd8b8f52d82c5654e3e9511b214fd3a6f3416ab8cfc3ba1c7ec9293fde5033637562d462860b10c521209643e263eebebf507b60faff794376be1e0fe15a8a4d093328a002465370b287a79ff3905a857a9cf918d50adbc968d9e159d0926e2c00ef34a24d35e531b38368c082a4af8bdafdeec2c1588e09b215d37a10a2f8fb20b33887f4ee72d86603658630461b13a676317263d0b2332a469c6d32b5648b9c11b4cc125f1e02087dafc71eb032f03d47e495de0e210c4421af455b860d8f687d8bf740793963bbb23041663ba989a1775f3f55b61157da4314b05862ec4567c90083263b8400f74a20329f5f633c751163564cdeb65a08a95f28683cf8ee6d55824fb5839fb1382a45d58010273b0b3947b91533c259befd63c181d35b868f83f4c63a6195b541ee167c4f02cd3a12f504af31ecdaaa39fb17d2c470d16073e1ec282a8262cf2ff0799c4c0d9a30f8aca98ca009809191a3c7e184fcfc0cb9e57e8dfa83fd95e209109e4e66fee22ec5b34f3457b6ed332b14c47835cff8d8fbac376ae2e116b680a19c1724cdf4d515d9e99c5abc437d0452143dc4aad32da802142600836ded76b2a71fa0b01cce08c9e951de76ebfbacce4c6c07d3974c3c564681d7d13f59cf40565eaf682f850d8d46eb98b2a37fac8e3286e1a7a30ce2a222391c90052e26167afa9b9dcc6c069fefb12f72883f2a1ff227748b5aa56ad889622dc9e7bf3113e0a1f98135ab685cd9ca957c2debbe93158e29a6923292a7e3b2551ab6de9826aaa500919a71e61bc947c8b17f0209dd2f407613e224a6bd0365241febb8e23cbd77d664a18f66ad6240aaec6ecdc813b088d5b901b2e285131f513378d9ff94f8d3d6c420bd13981df8cd50fd0fbd0cb5afabb3e66f2750026d4ea911dbebf1493db13847b9d1f819eaf059c9dffc32e57af024c71e17b9945d732faa69ac0320398052e1158643273966431e8c777ff9cd3cc58e1bb79b66cd1902fb6009179696595af55925197ed3bc1b2e886b1391b83549faf12c7bce8861cb039669d5763b6198c8d77adbe146258d751db5a72b881cdd22c8a63c80bea421d0ec51322ff724177782cb922ec4649473c2c113ce86550645560229d75ad25157a9c38efe1484e6ecf97247a08c41fe900c0742d4ab1fb6e013e32b08a519825c8b1da0ddd5168105b24ce99c877ca41bd47b734b949052e48b026bdb6f6294310f0d4c878f320261cc94f59f6cebe9eecc8cf6d3a6b5df7084c49cfc9b53600011f0856d56936d8b22560f32d65e3bb12c6564f72b227770216fe9900d8531fe6e81b4e2368da0c99d8205d17adb79232941606afcfa089b222b2fd446afcbfdd64a296ad063ed83f0d1e01e88a21358fcc06d9a26a18d9f9273e369ef5be3bf0d78581e16b1bfc49fba270bd5ae03752307c9ad6f1c2eb23a75b0db2daa8d6ab42323c9c9e4fcc6074e4fdd97090bd606e0a4027625903f973c9dbfc5c71acc80425e8fe466bd0278f8aa2a067a987a7e2ee0855a36a64529b8881deb1653a8a48d2c236dc60dd31a2b6717804998c4beabc288d9d17cc1f27c70620c0338290935af7f7aeafa99474efa701c012af748dfd3dc526ca2e81d315b32cd34298f015a976de6f4fbe3fe7178e2fe9a24de944c5d9bad7b99d25223e73cb39e029683672b1ac9334aab0b9b7319c655ee09e2b865f63ebe56b2881df377dc5bfab2c11b6ef3340fb1be66a31ee33fbc37c6512797d9d3527fd31cae3a8c972ba22cf766595646e20a678c18657dd5bca63680142a8a977860d6d7b8b9d11134cf627b8a7f2939c60e9cefb0c580119e850f2b7e1fa188dcd3a082f52d272fc0fab9b8e0f280e447127930f2f74e9549d46ec4d5921a118929aef47d8e10de6f12d86c1160191443c5f56ec6c2999edfa58e345e1534e650ed09523d82824c5c4ff7f44ab3bfa0875994f3fd623769391c92410854bc5b8579c34806eb34d094110ead58ef83a7727c45163599dac20d97d671abe1977a67757fea105bb768a3209fde5014f0cfd08bca51aa46e91b64acd6735f92c8fd7698cce277d96b39d359bd9bbba2721f7ff24c61fffa4df1eb32b1f00aac65cc1cee74d718f671ebc4bfe3ad73932b312a3ccbe5fbe6ce3c3579abbaee6f2e03823b8cfc0db10c1aec9d045989d58d5d95a06d008b5086bfdc65e4203dfcd09106929eeea08b2a628d2d714270eae18893112e4b6c5b5f556329bc1a9861949cd27481c49c54089b5d1bdb4ea172fa79fce4cc2983d8f8d9fc318b85f423de0dedcb63069b9204712843826779379e2e794bb99438a2265679eb1e9996c56e7b70330666f7b83103175e159f728b865a72f99cc6c6fc846de0b93833fd2222ed73fce5b551e5b739d3506e0d9e3c79eba4ef97a51ff71f5eacb5955add24345c6efa6ffee9fed695423a013f03ff32d7a5ffbcc8e139c62130fdfeb5c6da121bce78049e46bc47d6b91ae00fe1e1d970a1179f7bbaf6b3c7720d8ec3524f009ed1236e6d8b548a34da75317b21f7acf4128b59efdc2fed523f7335f6842b836a65b7f8f1c504121673f8a046bf72d5f0df19e21b342d7fc6e9aac07ae77acedadaed32986e708572111d6a45ac1fb90508907a7abcd6877649df662f3b3e2741302df6f78416824a0696911c478eaffbb90d48dbff065952f070008996daca4ca9a111d42108e9d01c71c5b48e9749d70573c58c4a82eb1e2587f1c16b1352fdb0143e71e465a9304a91c334e8f5fa0c2713f1f2824bb68c79345e3fb7174d471d873f6cc34638b59530f0f9023f469c1364b7d2c3e8b70e19150ddf51f0ab069505324f3c62bac08f3c305a8f9f21e234dd2f7f59b333e0e25b32852f1fdc68478abda97618e309d84e4afc1f31a566936e837a909b4c9c7850dd432744a077e318dae5badb6ee7e525809a7c7b79ce12a38d58f565de4dfdd8ac974aa3e64982d556e6d42ebed24a4a6dc97ac7c8b8ad795dbebcb9dcff7290b68a5ef74e56ab5edde01bced775529911b016631e72943ef9f739c0f4571de90cdb424742acb2bf8f68a78dd66df3d4444bde66814d41b22b9285ff6ed3f60adff3aeac99d2394e9ecfa49e6d100a4324dfa6f0163d4bab95ac198a4b5bfc1ada50ce9d6c630a038cc05347da3ff006c42f1d8e4f751df82efee099522c356929d1fd665411f5e91b77a547b4b3f68154d4a666520a5c47848a4e4f7d1675c933eed6be7ae1b5ef449fa86aa74bae30652c9d9c1d89f9085520cdbdf4044e72ee08aa39bcab48cb3406e9d33a076cb9d9c38d63fe57efcce7d33db8d5cf1c9c37f5dfd7e95c74870c0f60a0b2a667be02dcbe4298fd6f09ff43aaa332b0f2816fee3e4367b206704385dc3c9c8f7a9b55a73e4def84a2c945b608291693cd993bf60b88c2be55384998593652d9d8dc1b2a5bd5e1c815e17e7583388c9a1869c7bbcc8281da759654b90c28caca8cec0ad927cec7d58c6d8da420247d947d315d2cec8128f6cdb676ea23b3ec7a0e69b346403de885c1a50c45352405b1ddccc88b8710badac5c2f974518b01b50b4efac5fcd7e45261ded70ab7d7dd37cedf595f3d00683e418ee36878d965c52749e292c5f84eccd59425a8d032f31da7aefd23f30b04028921fb663bc4416f50cc2d4e37672bc4403d94990fcadb3ef59e9fb65ee961057e98bde2fc6bbd8e363d90d447b00c9c99ceac05b6262ee053441c7e55552ffe526bad8f83ff464004e273adfc732221953b445397f3363145b9a89008199ecb62003c7f3bee9de9d46641d2c8faf6c6391b0975bc2ef9edf61d99c914c565bcce27e15a722244edbf429311132cc63b6efa003a2c6b9e6b1fbd640bfb0b3ba32f1695e820dcfac959ff55c2d2a03783f9f17036c1d82d1a18e46c7a35d9ac0d0c92f8922e2af1d3768943414767213d7341a10f1d942a90d7e7f07a506ca4bdb3e92026e40fd919a22bc52d986476873d4596ee0a107e39cfd70ebfcb76fc9c89fae1fd26974cd8042ed68db5c7efd798d5084b18e11a4bb87528f474ed0d9c3cd4416b887e6549388ade73bf8bc76067c0549a6519dbbb921e9eacf97f5f8f78715738bad9669f55fa601b6a709f581e9c64a2d6291ae95a1370b5efcb5fb207963cbb618b934abfa47d6846ae0e3cf57c997ed0685024b73a59c487421259d74b982c1396b356d4e4655d86bc4c9814c4fc78695161b5b0d7e8356300e5e536e0af856fcb953934fb8c783298d92077473e53b24aec49eccd818bc4180facf5624d60715f84070bb8e076d8dc058a5565d151ff024ec28ce4ec1421eb432102f12148c0898b3e8e32b9afffbc9313951cc964deb5d59b14b1f8a97cb5ce9c321f59e50b7f5efdefa23162fc20cb8e57b7cbcb026f1a549eafc098422f0acd1b9fa02e34810caa893b2492f4ef876adf569013bc5718368c92dd29c17b9ca511f9bcbe10aaa33acdb152b672d1c89ef413a00766507f32a439e8a213ceeb4267b80b8ad1af344544c6b93b5e905ab99756204f5d88f7c8fd5266f6b6fc620109d3a8a9db2211cbaa5a545f38ccb6ea1734c8b0fc3c682d6e77b609ae364ab5a6db5ae14884af2ba74672b086f18c479d04216c6082394cd634fd64a33e7c96cb6a77d20add84e4b080d5c7b4171962e1ac5c57b83dbb2464723af3607ca2a210040e82b78ff996184e3814f916189be5026e237f8fc81854569146d85bb0c8093aca4c7aebba739f4ae1285ead7bbc9ea731f8548c3c9f7dae06bfdd9edec41a5d2093f20cccc4add3d2b2dc05b3b663f5b8c4831e93a31afaff5a7786798ea7952d455d2cb05447e2e2e29346b375073d585cd598c3ca0ae3abd232b2fb40a2920769144c3e3ca7400da250490cf89f6033d4fdad16a270b757860d8659c69ccd3ea6f754113c682fc97fc32f5b85d47b571037c81e748dd705e2b8d510850bcc54c942bf11ede6eb22cf1c77596244d45b504e9607a77b75ea0a8891c7ca084e335582f4f21c8c536e073a351f2955d32b46e794d0a850911016a978e790a68e98be8f06ad5fcfdf992019b80fbe0fdeb86ec48f3cc293b6b403f479e32864dd37d3a4c43e4050511863a2c367ac351e642a995edabb4fe73e0077dafd670a6a9ea2a3c6e4184c1b9866ed9a7e9b553973c6c93b02bf0b62fb012edfb59dd2712a5caf92c541c1f792d320be8a0f7fbcb753ce56e69cc652ead7e43eb1ad72c4f3fdc68fe020a4083877ba83b12b529a2f3c0780b54e3233edbc1a28f135e0c8f28cbeaaf3d140e9f612feefbc79b8bf83d69361b3e22001e7576ed1ef90b12b534df0b254b9a804c641d28cc0b53a4e3e1a2f56c86f6e0d880a454203b98cd3db5a7940d33a95be83252b2fa6d03dec2842c16047e81af18ca89cf736a943ce95fa6d46967a939ff3e4a3ed9af0c395f0d15d6b1f518a8fd3a7d9ff42de1aed361beebc61d6deab3bcf08b7a90e9d46fc4eef016c04980bf26eb78c7f82e75ea466a3f5cb708b4b5f165df3c2be8c6244b5b745638843e4a781a15bcd1b69f79a55dffdf80c4aad0a6f68d308b4b3fbd7813ab0da04f9e336546162ee56b3eff0c65fd4fd3649daee588d1a9c6d68704de98820d22397387f3d9db1e7189dfd822a0870710d145dcda2cdb0bfc5f25658ab3d66de8dcb555ed8279a5275f32ccf42bf6eaa12fdc63e52ae38329307858785fe6029a04c3bb436ecf76f53016e134dc497e0df292dad67acebbb52e3df71428ae2e8b87bbeb22fbf35d9d5f0604449db9eb19fa5bc87e99bbd42b0fec82ac238cc42721c3516cffb64715924d8a9400e4ddcc4d1e7e53da403df74805ed09d040207358436b38609c8ff3dcc1fd4722a022464ed0c5ce4e13291718ce17c7ec83c611071af64ee417c997abb3f26714755e4be221a9fc7bc2345bdbf3dad7f5a7ea68049d93925763ddab163f9fa6ea07bf42f47b12cebe2a45eab46982ce9ca3137356bd26768f2e22d880faa088126da9c78c9054f61e7cc61a9c465f90f7b2f18e84a5774f2324eb8270e6d6b0ce925398046b0c38921506e7b6945c714e74b8bc0f917827f2a04abe40e3b0fb58deb1bdeac054518c3c7ca3474b61131ffa588275d5c0f0a0cf809ed1e3bc52201a451dd078a5023f0f9863d09e0763143e70a71d1cb6a7735eec49582134e90161b2cd3eeab6a920cba5b82cac8267a6b8bfe5ba9b857ed603a7a95756df97ca1d8a21f7029bd7a92ff352f0b6abed6c058f78e3d446723552d30e2a0a2a582f55812ddb0eefadafde8b3d27dd6544ae30683ac47dae84243b2c73c721cc66b1a2d292754d059a252a12d89373d0a775acfdab720b4a49a8b5384f422fb85dc6788c69fb59c612f90083d3ee69ca86f900aaab6502f137f49cdd0988f4ebfb2bbbea4a831a4b0c5e4609da4d40b82965143edb1e3fbf0c3bfbc8beab93c06bf6df037bf6c894c5d6781bffe6e71d828f0146a88c725320e072f05d84b464bf2a64e86caf9d3f4a858a8a17af3684cf69dd0446753ff03c8767e1e1bc39b15d14c8199e9a6c9baeb4bbf1ba8854e637ddb27600aeae2a524e222ec589951274943584874faecb013c44ce694b3b15c3f83f1fae8e53254566e0552ced4b6e6c807cec8abcc09b5e90e9ecb57fc2e02c6ec2fb13d9c32b286b85e2e2e8981dfd9ab15507042aa5d4844090428433cff9030744f469b0a351a582a02b0bcecf40e0a8bb83b0b76872f3ec824907d5a30522926838c7c9f9bb2f5c8b615193c6419822d5bd007068e2b45ea52a02e9639501cb501a8d99562b9f0df7fef4320b43fd622c972bc5520bcb87927462c640a28eb1de30de8bd51dfc1d60a1f519bbd6efd89554be1adeb3e9f973644a6919d4553cb7903e8f801f483a06bca95a222bfc8bfc16d9de605241fea498a6080b56314727fbb9c217726f08e3f8a4059501b3ab002c69ccfedcaeae65c99009d4109d8cf75605745beba49565b6a49ce5683bd486ed17c2f4d713d6a32cfb6122481200b34112421675969592aa24f6d59ed75e95d8d8d16dc7461cc62bab8eb609e59b15153591d9dfc68a115f32beb910d467950eecaeb97a1115342116d21d5b01ab4e1a6195c2447a770f689e0a6251c422cfde2e4b139bd29bff9fd28657979ccffeb6a0c4e53ec3a930bc4430ead1ff74c278f00ccd51f64d6c9432880251bf06e5fa187c2fb48c4957d97f9336d5a96c7593d6669585d3fc0a63c6920f8f16ba07b92d19b1389f56705e19a8cfd55d180164d98c481c684220f2de70e385eb22bc2679e88f589b8135713a6d7c0fd5fa80deef42c102af47e6e474aa264b818a34e7edd2f62bb5cc62364dcdabff9b181fdc257503ab46cfe806c78fad05cb86fe22a4c15502d9a2acf2681f00093a485d7fd628380c857b2566bc002791275ed4c747abdac203f884936751b3391ace7c7de8e72137c53fdd0cc8e114c9736a7edab615ca5575434f2315f216e0a194ab1dc6d57618d12512071ac49d513b754a32dc6dd54b7d9c6c45eb56b3f410acc0917dbc7bce5ce62af635982720563d1436448d1520e813ee3da791d014b81aea499bcfaf4e991caf4efc2fa644a17aa8330cba746d9d287f14e1591c7db82143dd34722f4f292fc3f913d0c7f0c1eecd25fa83041c5c694ac8d055f616e5bd2db72cd9a4b876341414335a8fde33ca4df19d0c74576ba2d4ab7a206b1a75bd0eacaf0455879a1e8f23e815488ae933ea08b0127b38eed6f634f6e6fafb5abff4accb15d93f2669e5268576bfe41ec38fd34e0235d4b02f4e3c4106e8601b66a26ca16857f1f3bc60ed4133f8eb10d491ada315f39c053fd014db81d6ec8d8ae08bd000405a00c5bcea82b8046534744d40ae1ab6ac30475f0bf58d23348f473568e1880d10400cf2be08efe4f20c7bd2b0229600056f2798939ee104ff7ec5759a775b670dcda919f21b53cbd674ea929ffc1f5f88069e71db801c3d75a36557075b5612cf7f6aa7a77ec677c37a2a1c0571a89b3a15113de89b8139b2d485ab0b109bb8a132dcad2f2c8731a0b37cbcafdb3b2dd824f23cd3e07f64eae9ad1b1f7945bb2b2afeee3b9b6f9dd284f863e850f54a840f4752d5364130627c3811c80723cbaa6e5db996d6bf771c00bd548c7b700dbffa6c0e77bcb6115925232fcda96e867b5595cc498a921137488824d6e2660a0653779494801dc069d9eb39f5f57efa786437b744d343d7dc45773a3c62d240a43079849071fd383d60ca030d5d712db0bd1b48518893627c928de03ec689b6d2ae5e9974ab07ab44274b02f9e6dde9cf317aacad400c6273212181fcb575a224b69d021132567e09e80633cb19188fbe7a707e41d5c99ef86a1ba66a880b27fdacf859ef357dd49aa67ce6b34264bbd436a28bc42a2df7e9cd5226cb91080577e327b012a7fafc7770c584dd5d87c6fa94ee093b4d4f75ce24c33be226a118243717b8d8de61227937704ab11486fa72cd5b5cde813c4bb7f8e47b850085a0f7115f12522419a518d2933f3c562e12319f56bdd43e48c48baecc8f19f62d9b783cf0f23b79ad4a71acafb0f5397d064f0fc69a1222c21f62e0ec970e940908ab819bbface4d0bd76a44e5467d89974f2ed33402cc03f7c66fa850861fda5fb3b854f17ccd797300fd1e9cb3fa24796974a894af4fb664ff27b76a5303677375fbe6f12204ebd594225e99f728e3d78d44688f3001ec52e87e7d8d664a5adbf3c09575a2d837a00516ebaaebffa94c6524bd40d2bbdac85c056236a79da78bc61fd5bdec9d2bf26bd84b2438e8b5201fd992f96280fd79219505019e3a7e5d3c60a0e39b2bc2e2c8dbf18661f42f39cbdaa3d55ff0631a59ee76b38324916f9ef723926049c9e0c6d42fb0079aabeadbde138639834da936d0278da58b9bfb3fbc882a0230fe2297302c5690ba3e842e5baa802bdd289263b70aa8e6fc40c10e34b62663ff5f46f289b98086c889f24ff5fc92e72e1b93704631b077c037b8e576b75e7d4ef994b5138ee939a9e5a31d6c327d61ba56a39e86c534aed262e3d4ea9d4443a7793300b2e4f7ab7337788c3d8d1e9d7a0c118a977a4ece5dbf8c4449a80cba213913a3fc70561f422dcfcab8c93937bdedf1b33dc74f972a8bb5fc9d101cfe67cca81cb913613bec46dbc4dd9474a41265f088b7d6f6c6f43732cfbad33f5f383e7309249a039215cc389d4a0d153447df50dd982051dcf11fc5d42096bf71b588f929a3c14dcd8693ae4fd660f6bbed9b568bdbbea910ca05c57e18fe7e787468eb6dd9c8f0a873a2ae53d1ae7582288ec4bb0428f0e8b6b567d5ff4fa3eb648443d764dfb4f6be6933594d44b3a0987c95679c7c1b547c4c0efa67c3d40436c04225674aeeb9a27f9291c89d71e9023750a17e0cf5ed1f0b3e1ee21087714724f9c6eb788193119da00d1063ec3ef0f5d0de8c452415b6120aaa409c86a174aa9f9b57ac2eb125eebfa4d493bebf98ba5feec812c2d3b50947961237a919839a533eca0e7dd7fa5d9a8ca3970ef0f269ee7edaf178089d9ae4cdc3a711f712ddfd4fdae1de8999eb816052fbcbfba2fcded180dabb3df1c9de09ee0300186ac34f3b625446374c759f26e2f6b074551bcb0d4063de90c2c2582ee1014cc9623468d091561842b78577c8e072b0e19b99804494947332ab64177851b48557a799acea5e20c3e964019ac3e05d37a4ead9e30f42045562a3db58669148bf78d606d72401cab34f36f2ee13760842ae811ab010fc2d8e11d38e05c2d8e03342963410c22aaaf9df6151c74f619da403eb4a17e48689464cc2ab233a0ca803bccd903d705beced01ce8adec094bda417c602bfb12a32c20b5f1a8cd3cbe50757856dbfecdcad050d707a98774f0a99e68215ea2102824d7f9a3246419b814baf44090e0552a51739ab5141cac92e98af4a69a8ecac0493bd08ef4645f5d25893f4dcc94d5729a0a9b7d1b86ce4be84107d63e1ed1a770d3a0216d1fcfaa2f5ff7b25057e91614d7d50cf8deac79fe38a63a0c385ee78641ef531bd9373c502d0fba74ff75f5981e286e26fdb815f3c00574094b5ee75e7ae151e55424e6298b594d9d503325ebb7eb7ba7495bc9d8b7caf8fe9f51825d82e62aefc554176e27bae5e33070a8187ead53f487fe995d48004ee40a01c9efefe16de3931402346dd833e45d6a679f9ad0f1bec414aa48ec5a8f1a02bc9bbab0e767fe74b74de2a329617cd170847fb9e1ae3586704701266678a79bc5730c54b0f681385dae8c9796e57f6e117749c04434b6bcc9c4190faae2b42ca500bcb5e760f4cf730d92b93e1e5de4eb45498a2c9999a643c5fdb14a7cd1e67d462a2e5e4ad336ece23b7a45b6bf2956832da7519b5e3e0bbd2d110f26e3a5f9fb11aab227ad9eb1f1dac0eaaab8c821ff0961cf6d322af13ddb6c2b49fbb7d2c4789830db0c7c8c24413b83b83d486ff3573748451ffbafc5a57677c1bae0102a322f47c3f6fd29a2499199f036fe2404f22eefea00770d369135c10d5615f78e5a310ad00875f3976575eb254e61709a6bf093937819b07abae594529b8f4867dd253234e591154d8d1cb45a987853a6cf019a1be94c36c24f50a6ad82799550353576d0438cee1ebe9665780efad1d458839b50f427b4ccff7a469737b839ed53bda8ed832ff5a82493b0db45c3bd2461f58cf0ae7ff8eef7fa76f84c3d9e7ffac718b6a833e74e3981b151758e64ac9a685f19c3b181eedbcdcc347ab9203da73075208002c748fc3318f162f5dd3c3de1ade2ab53271133d6def03ae84a61ed326a185f80f1ab1eefd468ccb0a19e40002add28732bb4127e01d2f86068733ec574bae599e272e2a607fee347d70e840c0ff9177eba54cd679bf356da0b799c56e761eda28557c8879ccbc304afe4ad7afe3381c4ad7a7a97bfda61c6031c118495fc4ea4bc08f6766d676bee90847d297fd936af53b238eeee48f3e5fa709915eccf0451032db939c0093ace3187d493fc5e1efb9cd05adc63bcce10831d9538c479cf1d05fefdd08b2448d70422ede454c0ecb4530d8af9be7b0154c1ffe477123464e3244a7a2d4c6ad9fd233a89137975318f9b1a2697010c5ac235e9af475a8c7e5419f33d47b18d33feeb329eb99a4f44ccfeb4beda4195772d93aebb405e8a41f2b40d1e3ec652c726eeefe91f92d264887669cb441f8f336bbb1b2a884605eadedc1458d65a3b9d6ff9ab6fbe7b29e15dab4b20144988f2f2dcad02ddf185638d9816a0eb603932a78bc21bc2a34100f44da696e71672791d0a09b7bde459f1215a29b3c03bfefd7835b39a48db0cdd9e13192a00b772ec8f3300c090666b7ff4a18ff5195ac0fbd5cd62bc65a092315c418b4fa88a79bcd8cb6ad2b822e489be6d3475293c041a8fab6daaea8721e5d5838d46d7035c91df58c3052ba56a6e4e05abd39c7565f4c32e51ed32c01aba55687567712221e4680e39794b8629cacc43369310e6f9690d3062b038315a0e75d87aa365edb63d570f625130d6f3fbfb532d8b63338f9a003f9ae25fc0a40f3633fa3fed45ee2aa93a183a77e417bdc9d02d896217f15dadf1093991c2aac4401ab15aa5efb6a2b0a4b1861d65fda393b4b42dc540d57695ec616c193e48c0989f2ceb5c771a8415dff2b4c4199d8d9c8f9237d08084b05284f1e4df706fb4dbd044f432034ffd2172cb9dc966c60de6bf5156511aa736ac5a35d72fa985a729a17d85e2e8ea917a4a9a0ccb79d41263f546c1c1d7931de18acf4b90546b5b8d569454253165bec0e8d66f3269796fe3bbe4e559d11cdce7d9ee8a68700739235491d5f494c502fb64c44303d3b6205fe38b48386ea7bc075b8c3196adb54815ec8b490d13913e2375f7f1e11ede8cb75ddeeb64d5c9d83ec20e2ba81851f9c1f637072d1cbc2342f012e777c6229e2e6078c322c91df6a8ff188ba581cb785eb3139b95a96b29add3030e28c6881b806f6fabc4aa41f950c76486d2c8f10e90e2e51eeadc9ed858ee9ced7ca8d9275028e465a2ee69cb9a13495bc15b4c68a370380d5e0424d57a8c616ad1f754ca5896302bb6a8834ebe60958aa258d3027ad591a6ff447a362eda8f68d5e13270fb746088be99ec998ad8d03b82c15bfc7d9e7fe6e98c6200fd2c82e7b876298411c7678ccc17a3a89146972a8ec6ee3033700c01c4619f7602a8580b4e447b73457856bbc4425f44ade75a76323739b3b22a02dbced5d207b4d26fdf9d600ed665bbd2c17c84de22ae8b017b764a727c8a5dc5d20721f5230d6f92a9bcb1741872d0809b8ada45f730bf89681fb59e0039083aa2a98f25cba097b3587563598cfb6ec479ac2c63d4b5781781554f8fb8f153c5e266704c4a481743262c0259c528539bc95bc1bb1e63c33dc47bffd6ca27a9dc5e0621816fa11d9b4bccd531dde1389ac542613090a45ddd949b0951e04ef06880bb439587c68063e5a4c5d0e55450d8fc3e51b5df2bf08d504132341885bdf4d98e5608609372668d6c14ce427744b759948ddf1c5e7f67a5e5a04fb1cd443dab1b12c579e1f736e73f77954c3245f788944d229dcc5468c3563dac5ef7ad0ef50863ade1e35e513f1b0921fbf9e6688c91e2ad60caab6baca53a95e010b35d6ab2352134ab0fca1db70cbb09a891ac93acb262a079df9e796a06358e9246ca9f98759a7a547d9cf493a40885e663e633deed04eb3a045a694582bf7422f42da5416384575b90b714b7dcda377a3cc053d33182dd3fc303fe75269406c2f1a3313093fd18ce7dcb9f635977fb3a237f4a398e018980e8717e49bd5e7d7aabd1732bf4e89c1191b9e6537b26a3f048691be3f642536f70df04325f67557b2bb957347ed554340ebda21c1206b1c0f211d08f3f2aa162da73d25a75a1d1044521870ae47ef2a9823e8a7188df8e744f4e97946e4f6d57f4895ebde71bc7cd468217c54af1bc34cfbee6791da53b4508159a3c47e9e3f2777af60712e935a4f8e0da135426f9dc0fb590b9b03b611040245f26900d0c69c8cabd69ac6bb4898bbea25d5bee8208221b5532dd22a7ea25a2652afcccc79978d396b3432b6b15a68a614cca5b17c9be7002ff9c34d625158c65a9c740f62abc87a1c0a80fae62e14d6cdb61ea54e223eef6536d49c9a12b3082e16eeb6cd011041ce0a031b33a8f04d7d96d427a95498d8af7d0e32de10d27d2af922983e0743a173bcc2cd6c2b8f695568f903758aa2b00ac254cd2ce147ea2f5c9c79e8cfa70fb03c984a46965d4e499768b867ae9434563749da7d134ebc9ad4cc623dc74514607da18cbc19d47424413e3f78b6a37daeef25a8a8d3f26afbb6bc3083648e3b8acda6f1a601ec3a1653fce7471104cde880d15348555b477d3ac66476f00427576607c4592c2bfba2ef20e54b1fe664ee051cc6cefc3755b2b671b507295f44f6fae42d8cad0417d43cff72879a5582d5debbedb8e771d31cf42a653b6696f5a7175fc73f3b83318ca94a7bb232fa612c9d377a846bfd9cb5e5e0cf37bb91bb9d592a92904dfb474abc5d7e940e0aeed94b44688f082bef738e94d872c8837b4dfcd967ad6653f0e0e4ffb49d2c3246b01737205af3232282ab855242dc76652f9609d678a0e3cdcafaa2f6afa122d76c953839174916c9194088c3c80988e0f5f19c8e81cd3e611258e5d8366bdb15b2c011fa5b79c4f06c789c8700743a791750f29e4ca5af965ba786786f079e9e2bc7d1eabd0b9c47269e3ea6f4c50871a05e4f866540e6b08f5e06c730e21208b32ae6e42331a940b83a4e3d239e5f99a4153de747333fd75d51755a0cc9f0a728708465a02c587737a7b8b8fa1b8b4bb2629af2affe0145070c114cc43603804c2581c88376aa6e1a969a9f8d961a6946f6d6e1031be262c7ed1b1dc9227a4a04c017a77f8d4464f3b3852c8acde6e534fd2d9d7061928940405e6bb6a4176597535af292dd419e1ced79a44f18f29456a00df4b93f224c8089eab9f95dcd0f29b2c9028a6ac5de94d85784e27e36a95c8356a67a92ec062962dfb0e5f6a7a40eee90c37ef1344915609abd5861b9be001fd3a7ebf7c4e3c785ec6a5abe5a15de69db6195926dba743961579623aeef028d836205152fbfe362d5cfd9c7377044804b47a389274b0539199640392b99d0bed109d1aca1fce55236b19622ea025b08b0d51e8512f97e696c20d62fe17b160e8a1153188f5101f0c63e56692ce0d8c27e6fe9e0ee9212b5e534e050c57ca04c445b5ca08dcb024f4c1cdc6a53426346336a89c5137f09d4b5bae0e40227dd5cfa3eccb6f70aa15825e991f0cea8869094bfd067ccaf3269d3e664a6f99e48e98cd4933230cc8721b8662638cd8974ae6eda4f04e2fb1f0c13f28844137bb61ee5021c09abf51a9d23edcc5e9d1ecafb5e1ad12c8c5a438ddc662da4d0e5d694a8046f26acc1114bb5ccef3e7489c22c29ff51326bb10c2c9f2b9528e323531f826b804b31635b82eace2370ac2fc32579d025945cdab55c7fa505fc8b0bceda07c66c59cc454c2b9e18a2ad793821cde7518b3a93bfc39562e97d7d0475ba7fc2d9592fe2bfb30fcfbea4f3ceaac10cb2f00a60ddb15955977ec3c69cf75f5956c11926d931e0efb535f96f0f0899645acf140b2fdd916b9060b15437104327118be1f8cc7d25b68918494bf186ccc6cf83ab922ca0f34055e49261e2efe2610c559cd5aa4a0b37b32b17cef5b25ef5f16bf4043f278e7ad0f836c6cd22be316caad5449c08d44076f2dba929874c692f8a389a1d360780e71a6ab9c99fe04013690846e9eb688f2e6cdbb54b538979c45b018d52c34aa861c179874fa1257963e2485fcb7f3febc5b4017024f92fbb7f6cbc3ca821c92b253a576599466f9835896f37c89873d1a0474652c27a10a2ecaadcffbb4688cffe530ddcbcec04554a380423e7224ac4acda622bb04e811bf1e6085b61acc417dcd68f9fe1929138dffb3df7fb8c9220babba7552df4a32915dec87c65b54dd2fd2d11394bdee23ace510e29bc11c73c5652a251540dbab58a9e727142fed27f5ee09def4c9722e8de482b6f1769155239651d68b872900ee31e4754c6e700cb925f90f1305cd36f89e8c3c11df9a5cc5acb18c23e6d7fe92e19ee073442d49a68467ca37270a4f4236dd85ec24f5c518b3eb8a3eb3ab1cd4170734b3df99ff1098607cfef5027235116ea67f4121f427e09d407f9af5c41b7877c6ff7c3e0817c9b07fa2b7fc7664bfeea6cae46d55b530ac2839f143bd7ec5cf8b266a41d6af52d5e688d9094696de57c6b6c97dce1bab06e4e12bf3ecd5c981c8957cc41442d3155debf180900888f3d8ee5b1f63b07d37aa665629637ca2dfd2b3d7e9c560c21741e6a1b84926d60f44dbb52fafc6dd834eb87531dc251ee65be75db7c8b1e0bd9cddab47189ae32f58ea9900ab1d10745f5eb305c5c7caf7e9e78d4edd0151e84e283dc04d28f8ce6a83e876c8594a4c4fa54ba407982115b2318482ae3669cd821105bbadda9d1be204e2966859b631b498f1186974cba20386b499df8cdf4c465ae357f8464039458bba739a8fb57fcf88b06ff94cacde22177d52ca6f2e4ee7128b6f0cf66be137a2e614d0d938a4e08339fa0e783e14e84d992a6ea48cd75b24dedcacf5edd0ebc3a10f50d94defe410d054a38d864dacc2413bbb819ce9da0f03d5ee382ab92389356f67d89bbdc4b0ed93e93fbc0c19e33158015c49e79e0998811a852025a944ac8c899862a28a8ff4f9497a9a6c1ac085d76ce8a6d2c521b0a74932bf335efba832c99cca8694f40beaadc656a934e4a5c6fcbbc10d9ca943af6003b38342f7d7d5f0a7e7de92445ad81c883b350469731f7c0318ab25a4f67c3bfc9ad54f5ff46a7bf6d7de03892618c66a0f4533d1e280cc928a209abeef0a11c3437dc4b220618930019841fd9d3a027eef92335abed9363b8ddfe67b941c570c111b3b97f774b6d6cca6c209dbf3578a27dfb841da3bc236784077d1ab43fca2665331f9fae600c508cd5650c2f36d3bb3bae231c4b9f9d42d3b27eaf5b679d583f1fbd06d35e516a1f8198b2ca5b2a66beb6d57b36b050c89d41bdf7f128ba14530517a9c4629c61bb133a36897da601400ce3f835132fefce1ebdaf790635d4b3182f3ed74b3386851f15647d53e09dd66a65ecfbe8771fc4b8a294630add8f1e290499b72dbfccb835729983d7c7226fa510f23bace20e13b112efc13c7455d4c38bc5c73ac6b273b806d7bf04ae33d9ddc581ee3b1628f42234c86da8ae6ae8d09c3b6d75b711b103628e23b8ba9d1a141abdd5eed1e820a163e80eaaaaca83aeb0b8864dc8787146b0ca1a0f8d5a6286edfcf59d19123428e2e56f4e7288ec9313ee9329a792a1751b24801a350df7d306cbf38e817b2d62595c9434d4ac2cb40bb4225e4c0c373d508c508a929cca6806e6e6762abf344d9c263bbb16f6e9c727a1691735d86b7c4c676524085b2251ef71a1788e9df185323645554f365361bc938b1355e54c8faaa2882e9981f82db81350d92b7301a4c8238e838539a2bc3b230552c7f25a059da0ac87164dce20f0b24b03ad79574179f808ad50f660092a2c37e8612f936d2780b483bb6706b0289b0b2e65112ed4453cd34bd20a0c0f95e6ce850d813709b7f648906774bfbcb80c1851fcf32de05c00ea2b17a84d000b621adb87e1c53261af9db2e179141ecae0b331a1870aa4040aee752b086a0d5b8f18e0d255cb6d825582d972cccb7df5f119c7293a3e72851f48302cea71f570ca203da05dd6aa262114717128d657a0403e1f1b77f89962fd475c58efeb42415b95dc880dd25557345bc95b8df2445d00c3363e7df8649a72d35d420ea2b7b3629f7bd253b7d282b5c21da01446b4821dc65e76516048b06043ff8359693038941695122d57a937a3f71e29c910d10835046f3835a2397fecfe86fec2650ef9acb6d59d0cbac6158a65dbb070315b0a395d1f1f3a3c096d3fe7a1d916085d11f21162b11870e9c0b9279b82c558bb4608a76c26ba85849ca67068387bda67a91d91049cdcb367be4be6ffca3cfeed657d808583de33fa978bc1ec6cb19bacaa35481642bc41f463f7ec9780e5dec7adc508f740a17e9ea8e27a68be1d6202769f852cdced2d6815716397a38e93a7bdc840b57c23c8cf9cd31e6494ca78dc38f06fd06633e57b5ca6f53513ace9c26684d46d5915f994e2732c065e095083a0efda01c82fecb7413842ab8fbd711fc069b2534042fdfc1d4076fb2940f064aef8ffe4782bba8fbdf8624df19b086a126e1ecdddf3bde303b676ceee44f046e0853e5b5c4e5572af078caa5521cf58a160492e4ed85926f791ae5bc5425cf088a319c7dcb3fd020f74290666d044d6dd491f1e6b34a9d1433a159805954dbacd365fa1ef587c0c0cfaaf00d8718bbd9f35ccea5a835ee3cc821fe741c916c3540e8a51892e7fdcfd59e838299d0cc384a09fc0535f60be10f8338eb623edb211c2ba7658d469a3466c258fba201dfb7b0c80f7c56f319f1776eb92c2981221e6753bbffc0fc21de29121f5e407ba07e919741e9a3f1be2dba2e554b2742a49d724d6342d0b445c51aa3b4cc0e5f3b6944850629f2968b117608f66b6c4fe51d1816fd91cccf96ed62110e8a0940ce303f018763aad311f267a2d26097a7e374c7501046a71def1232c62adbc6197d804237211ae49b742d3bc69cc05772f7d0cc8242c771e2d2efbc559961a202d539845e257ab4c469aa37809d1dc4b4d0180583cfceda3d38565a4ba5a5fc768410177cbe151a19efdd06515bc8a443a33c6c18cb4f5d367e9ba8007d63813969420468582da362f1f94c91adbc09e7aa81de183bb75279eb5303f8ddcdf76a945f70e0b79a8f100cc3159ea998e58d85e456c8c14ad9324c7e28267c310870fc4eecfa9b4834f4e59adc333f5572653c3d362ec73225d140e11fb71c0d3b169ebf616b7c7ccd0ffb841e7dad758a25df53c3de2a1ca9fb016d0b204225bff61d80ce26b8b86ec4aba8e47baa828222a754a72f9e22a35ef2e96287e90b4d3530f0502fe327ba272952fbbe0eec8f8fbf54f9c83161647a7c74b5e1941703a54aeb4f8af67e4e785c4e2af393c7e4913d1ffc481509beee68f17d8ff41c2590f4c85f15268605087eda8bab4e218da6008391fa991961dcecb9337b1b758bda4ad01206d5bd127e0db419ddb191c195fcca101e763d4a769fe93ff3a784bce52b208e81a8cd54553f40c288d8b1038d090ef6c36daf3e2368b6f9673513e36f43f87485a55e6e1f148329487f7c203ce2e50e420fe7642c34cb52c233f8b3ab3c2a73ab13401980ccc83bf6c65fa18f1517d840aa11bc4a9f98752568307f8427caeb81a2e1e316e6bd56a1dab8e73831925c258d9e6443732c4b72c97ace7ab3bdd89b7e903cb974111d168d4dc9f0a25426c69a14efc618ddb9342c8d9c13f4bc5b99e215c21995d1a154947527e2f661507df5cf957082cb6a273b6e9d15923eb24ce645f76bc1ab52865daeb00fd5c12136f52b33f6ef9537a8200add06ecdee27195d308c12276789833992c085ea178c9e35b59a2d4b6c65b90241e37c5095b8ef5a467c45969339d600297280ae8cee4a8a807219432b6777034bc0cf6afc60984798b5084151ddc2527f63a726562963d3125e290a5dff1e5dc78b762b75a55362717491c2d6bca8d5e478dbeb97f6f5b6188e5fa0eb32cb529e6440673e8aa8865373c03dbbf197d0c10556dc5ad30ad6be109f465e7f40d219c74faaaf2e0a877462e28bb15128a32b9a9c9b48a32845937a8a83faf7dfe5f659934bee292b74854614288dbd6fdb105ac11968e43adf2256f0ff54a3ccaf2dce07f557f1ab8b5a3cf52213e4935b4eb8bff5e6937786458f8379d81fe6766f8242f8b49412a7149b7044996d6f911addb8bbf2ff73a3bdb0e331c1d63e716f86e49e378ec5b045078a0e2bedb755f5f20a8ced45068ed1648ffc7a0dfc841cc8fe85947cd9f40e7761cfac32bb9bd70316d970d5cc9e39a2eb40b058391c67d0ffb87d8f9bcea5e85b5c810f2ed376e4e7e7a7d1b05436ceca50589aeca7bc2e871f98548ec8fc0cb1adff240bbf5a763241424617af0b81e451cc04346b7ee6952be2bad8115b82a21a05a8357098b491f455fe42733d747ec1e510bc0cc0e5a6918d123f187d7e50f7d96df1cb9fc4f594117d05fe47d2254f174da1835a383662c8b647702dcf182a90a0916aa6d9caa761a56e971b12cf65dbdab094bceb7a9277883e6b5b86c7d0696ebf2e50cf16cba753d27df0f745d7cebd805d1ebc09c7c63e48df211ec6cddc14d7d17023a301df279ae80ddbe8f38c7de7e6cc78f330ce81761eef7140d1ec3dd4466139507a76fb3638fc16e8858d98e73975ff730c74dd55dfc50239b62a2d19821c0371df111a800247f9aa878bb6d12e7fc4081e735601d880ea7a8bfb04e375a1ce12c81cf89a57e2222df06dad24076e656d88a444ae6acce00d97ff199ac72e33f1ebad9a7d8d7c50e63d02d151ead9761fc7d02cda2b40b14973e25b071838a8219b4f9cef6c60007659c79c45b0533b3cc9d916ce29dbff133b40caa2e96db824d9c605d959efeaf5a44180c0372a6e394f8ac53e90576527df01a78d3b6bc753904faa0b334cdda6e000935ef22151ec08d0f7bb11069f57545ccc1a37b7c05bc087d0bc80106d88c9eccac20d3c1c13999981e14434699dcb096b022771c801a575af9d4146753cf991196316995d2a6ee7aaad0f85ad57cd0f1f38a47ca93038f1cb8ab20dc3cc55fc52e1bb8698bdb93c5d9f4d7ea667c5df2e77ebcdb7673724fd24bc731896b769cc6e479b89742ef557615f8a6771ac42fe48a2050ee4cf8257896a4a20203482c09a886b6dbe6bacfd43349cc2b90c9a49061d3d70f5f0e0437621d439ca71f5c1b76155d6d3a61a83d3c20c6ee309d755e315565b6b9f4e62be5a052bf62189160df7101aa5bf61bf3ed7e40a678430afdd2ecc824366efa472df4c309e598a631f6166a8e03af53287261c66cbf6e48382de63bf2e7dd909bee2d7ce2ee2537e130268eaf33b0c525aaa6d6b02c6a408e17924cd995ca7f37081b8dc905a47336209ed9f6b50e905260d6afe34cf601fa9a78179d9a059e95553573ab5e34d880492863abbcc85569ab64e52931fbb4cafec1f477bd753627991ab1f97be5569667aa75fd1f02de907c9525ef10527ff06f961908336f2b3dbba6309d5ed6474943827d6ce0fcc5c1e0ea695a3d17204abda00f68f506f0b6c0b6e9a57a7f36d970ca4e347cbc92146227642cbe781d9f5362d33469f955d2afa61719530c5424f1c336848cf925d43bb8eaf30487d0c87fa243f4f7e927bddaad5c1afa3419e8918dc920308ac35f4f0352433b1531556ad41eddfe7745156a88b10552980df53a8f6a62e7314714eaf775bdf4357867e642d57fbc2107338b97dbf87e017141e412463166d65f59d8ffcb4c1843a1a3e5e66189f9b0859185c9414b4960c1a6f39b11d7f3c4f3f1dcbccf20ed54da02230c8602355cb867d291ccc94b452b1edd33d007d57904dd8630b01cfa605126774869021c2f18a5a71e1f8f55b85ec15aa7c5858286858cd1c939147c475314c89582b05940bc7ef82a85a65c134294130b16a74203cd012e431fc13d8d85d849135d390537985eb4fab612f75b0c7aab6687af1286328c9902391d02d7451962255d20b66825b9b3da56c013592ab6c275d24ae9cbae93cbe028c6daea2160ade7f16a1fba0b818e09b3fef3a76ba8b57a97fb7243c0df3e7cd2bd944426848c5621716ee8ed8b5e5c9d25da5a9f71b3ff6a4dcf38a9684cfeb2bc633070164d2374df500e7f0546ff1108a26b843e5b6ff620755130ee6d4ddd980e5bcb4fc865998f602043cf0bd022cb6109b2fd9f951cb904613b11c3a3a7c2906b02299060d5bf036b706c1f0cf19881a8f64ac4f7bea37aa56d2b7dd1a3f76f6f50b1af88f138e7bcd0bd35983a7719cca7764ca906779b53a043a9b8bcaeff959f43ad8604710b7770b2a3da4b3940310420ca9514579e88e2e47fd68b3ea10047e8460372ab1705f509cf75008d142f384358b64bc06962cc9e90b9f1c6fc7801638524edbc1c7737b73f59f1deebe953c638b3dc701415ac7514e1e369eeaf9a798749488091643fe46848066c6c99d7fc9f21c57817f58ca9c6579c6b75b0a427aebbc2bd11655ae4c1efaac6e930a6b0c61c6bcc0a6aea4af5d886aaea4761f3e4f586b70c3bb39e24654d0549e7f6a93ff021ab837c9ecdba635ba98cf3d3fbd2a190568abff6953c356f964b741f1d27e891b924f3f17c3f5320a114ad425afce8fc363c6cf52a7ccbf8f701c1df1837ea4707851e09cfec77e372711dc4a222722ea8293192576348c768b1cf26cf481ddaf0a8a6cc8c3b4301d896a8041aae5651da2439e8ecbb096527aa896479f9dd8b2a348ec2b08ca7c09b80b8ec803d6cbaf62e64d7c3b07e01e13b3aba0f707182013989fce7038acc18314a7e22cc371daf7ef6e5a357114a8d2b0dfb1b71fbb99885d3295b7e657f75a4ff00c7e740f25405e174535cd107d75e8dea84a43f59ff7da32faac0157fa5781352d2477645745999616dfef8de16208f2448f73dc24a0bd9e7c9a366b2023afe20b0cb9f81f0fa3a1f1042f74cb9477b15290c0b081f7723af02f1fce619e25f95a76317012c75545ac9dba6fcb74dc0625728d870cf56e1fcab96b6e1d0f78ea27b9e68f517c803c46a3bc855c2a758edb2a168bf7251c9189ca2ddf68d1c4838978cfbbc114b813f17db003fd5d74166fb44a6e2aecbddf6671dd0368d3ad3962a852a9dd3441ca39bf49ebbfc39d2a907ab487268465d123d808b92594066484399d59959feb4a096f8dd673d8fcb63669513508b5c874491e7137f52decb1c7b180a9ca6e20d6ee4ef5dfbc4df4270dd677ca9fa7d54add2b3d5b021a87f419a5d029e837168d4137a9d58d8877f77e7b8ab99720fa76ca7c5c24f02d47b9c76d13fa8abf2e2a53bd7873f583a0f21093c0b8f0bdbc0e28301aa402f51b533dbd810f72469ec5caed1f85dae76c3b6465476ed31167e4e922da0d727242392c295f5a7c0c7c96d1e83c098cdeaf1c2737e0f5a03afd7707d3c8d4a6afc8a16ac76ec65c4da68ab8a38ec6ea8848893e27c3f02c284ca7a5e7370e7a7384c997b9d00b7cc2d4271d09a43248ed6efcc101d60368f182ca6c7ee2623b264a2654d4bcf6f6cc458056196eb9b8d371ca9d12e50cfb7e1b2c3b62de13e30c95e481776f15a719a6c24993f99feb7c17b20238fdb1eee92a79ef8cceadbe33fe133ad91af6c89d031864eb3c2cace972d2ee6a85e270bfcf658caca38d9b52f07550b9e305c014c6826643140373a2b31cbb75f93cb1da27879750a8812fe444833068036bb433b35baa195e729dc350f319996950df3bc15b8d3d0389e777d2808bf13f0351a58a0185640abf87f9464036248d52bcaa6560efbc889b702bc503cccb8d7418374deeae22c93f955cb83ad2071f7e2256f6e109cad7bca6d71dc7b24414bb36171165b64fcd4f9916032c06f806f7293828d66300e543217875bea98daf734a2380c09c7f3aeae57c46e07395aeb0dc944dbaf2b62a9f0c5e8a64ad6ae7d6166f8e86193464956af1598aefd509b09a93af92148f8467560099be48161bbc1a405a645c62bfb92ccc92d18ecce32c04ec5e7a1647104fb1927a47b099b2df82bc3cb414f44d96e0f5caca61e237e7122ffa9db2cedc462b5da2834a09307dbf385eed34c1cdff21e6d0818689b81bde71a7f4f18397e6690a841e1599c43862283bebc3e8ea23f56701de19e9ebf4576b304eec2086dc8cc0458fe5542e5453a1a87361f5c83c926252e6a9b91f490ba857434b76bf0667024d5e971dc60ec07b5f2dffc4f4d1c4ae7a436c5c6e4a2b9ca67037313e68024a3a0ba0c415298c10ba146b439bcfb3d2ab20d7a0e8f817cc4acf25b20ab6d3a27c3cc458f4033fade1066e5d1caef4b2aa0f066a129f36771b6b37e9c78b4ea5cf6b94c76d1fbff4b6d5761a2a5a885f60ac2c84ea3140b81bd5987b6e11e62f67faddd2745ba398ca325eff669a8fdc25e233092df7bce411cb2cf23bd7523ad39b8666048dd5f6f622083daf54800456be134d5f67d147c82642befc1ce2dc83a27078f2827c1bcd4e817de73a0faf2c5715b367cee7e657ca7448321bf6d15b20b520aaa102fa25a40d11583c7b64f2390c18b5633e7e363ece005468ac419726d2471172978f8de109ec112b847995ef80465536edbb5c068784309f890d7f76f922b82e3ef64974201b23a201ae2f1a5265c1c079ecb1ec86fed409d05847297e777c70d1b21dc30f99aa91ecf804824a0ea68f4e4e055aa813cbd35d00ad58a7b5aa05f7d206bc00f55fdc6d088f05226761cd7b8902af60106f9bd57ca7894997dbfa6b2e5ef0e33a838a6e0404e1cfddd41ab9a9e8025377e6ae60e537ecfe91465edd19a314f397c705e75e12ea6139cf845641db92831b38d63514bd306ab6e2d9b36cacd8f5dac728dd234965f887f528b3a5021d1d2404be56d552ee25cbaaaf33c20319fdb1e552d5120faedddb79c5751ca9516c072778d73145f361baf946bf293639876d2d288379bbc588356385765f311ce98ab5266ca7090f72672c34679b439663d3ba4c8f81bc2bf0072fb0f772e1f0cda350f25801ee921a3208b7ab7fa2c21f07a508c6de741786bf5083c193b1000bedb53b42c6504c12b2cf8158cdb0b209306c4579d600f905f4e61e446d97ed1626b38ea007b1a10cf5ecb541a65c0a92ff47368e0e67c83bf0e3924ceb12deab890ccbc3c54a6aada57ca0bafb26e5188f953de2bd70cb3c3d1fc255cd91c3ce7d8c6f369d893209715adcb6f3e128811012a34d58e846a719d0176916d2cb31b8b7ab5449dbca3b58ba68f396e7acb74e0d0da853e86e8cab1704c96ca39ea2945691869039a45f765a27ea303f8733f97bf85b4f172df35dc5c92936060aadee80b627620ee1a2efd14dfcdd16e578933433f7cf4a4fc114a7111990d2108365ad08dcc11571095c2cd9b08b2e2295b40e2250ef70e5c694c83e3a00ab55c94edeaf267098d480dbcc09d115ba4b1251a9227107b11b50fd76b839f4f66fd8b5a6c8039f6a57843e078b7dc6dc66077c9247d503f17ad042ed59b05ce5a51c004161511dc9e997ef1fbfe25840ed4b95a8daa355dc986364f6721920358804a100dcee7d8587eb12f00480670cda6b220bf14107968deaa15dd8daba75225452ae38721592d5e2be22cf9ea2173674514d0d144edf903ee091c25241f97e042a8ae09804d7e6c12f2d4b67b85d171ff113c54897487f18ecb0f3f2ba8801d848477a5a080845dda21d8569253fe001dc607df9f137b94de1e21f9111552d88ed408c4526c5ec450f038417411be343087b77c18c0175ee9951cbbe5739223bde4146634f79d8a201ece67a6c9b3491c28cc4721cd2349ddb2b6b96982812df0253d00f35bd0106f712edbb77ce61b1478bdcc22707f6bbc374b9984184ec6f72ef71bc5ec4de992a73f7cd85ffdc0de8187fe9a806e2a9aae51cffd0adfc0315400b3752e737d963a522643fee30187ae2948d0be568f50554706c678182c92b179d0498c7d29a82da2082111ca3fae433cda43a5609bc85cf7d0285ebfedfbdbcfdf4b20147b9cf84b0cd8383a6e4bda54333ed3b9a5cc8e353af529580285c87483d4efcf19bfad58bc811216a0624b1746afe1960349a061a179b946a0181b193ae9fa94b7deeb0ee11e1a52b2f9311c91d32573e6b3369ac9600cd5540780e190516f6cf475cbe25b604bed0185289711cabf19981e0084297619b96985fe8945bc81aef918b8d784587e5f6f8ebf3bba1763b99d54833d339bf9a471a9dc3173d4d57e613c021db879f5701a5346918fb1dc58c1f4ece532545dc1a3c269a3dc8e484dee823f54c42ce7b8fb8801d9e57bfb95b6b5729bfdd89ee784ab219e527860e1c492feb6a21257be1ff87f1527bda8cd8ba8e8e71da220be64b6f9fb2ee5a12af2682243d6529086df539156c200e05ff5cd379b685f5d5eff402bec2f2dcab3548ae97d6bd3f2c1f8f2ee942e3e84a047e0dd1548d8dcb7fb99480e2c5aa8c88a441e0fa65364812c6077d9bce1b7b2e77bf8e141c2d432ff02d0db1ad111c2c17508b546d36e42623b8fe956c107e31de7480d5ff3cc72df04c92fee659617bc9a56af0b6dff23ba1bf1a8002c9d9b05eb3ff930315852f3977a35b6ceacd29cb7c4c15a78991225911b9132d28f5c6bc763ceab7d18c37060e8bd1d7ed44db7560788c1eda8b4d987cc9ac9b27b8763559b136fa36969c84fdef9e11635c42228e8f0ef106f9d9b803ecf191637c73a4413dfa180fddf84a5947fbc9c606ed86c3fac3a77c80c68e603059ba69b8e2a30e45c4d47ea4dd2f5c281002d86890603a842160ae86eeea252b411c1cdc36c284482939da1745e5a7e4da175c9d22744b7fd72d19e993c9707302f962ab0ace589ff0e98d9211551472f7282334cb7a4eee38bc43ca41d162b3c64fb8374d859ca6f72fb2a7258e426763d524ed75e8d21ce204dcea5a82e37023fa1c650f9218dba31f9ab6c7b33ea4a468e525044e934a8f6b2248c9f90bbfff55e61d2f8c56dc2c488718be75cf36f2ee7a1474267c169290fa0594692d21eed7a506bb55b435ba18e163750235da2be2369d8a12883ea2579c3e06ef22892bf5b666f723785a506d922d4ff3f872805964fce92cebe6efdaa7b709e5e762923d8af0b2d44ce26fd5d43bc8687b36fdf7df140f32a7aefc7d30abf89b9cf231374978419990f92214cdd6e9aef061613f5b3a4320149785834b035115477f7498cdf7b4f2d0e1ab8063120ea23bb584ac446180351dc757775d6f8aa313e20f033bb72759d830775bea2c7820d06ee5e279127ab5c6c88be2adc4b18d8d56d4e8c71aaf33ab08bc20edab6f8ea6bf92c2892e553f0d7ad75de11a6e16e05c44074ac11b48d94085d0a99f0877dd1c6f76fd0dac4bb50964e387d6065b87a2d430e1ad5e2596f0af2417adc6e138318c6f767fbf8b0682bfc8f57d35c304a60d5fc86b15c3c1388bc5c69c0382c173e484f289351b92d1b844707f3d9ea98ef4d97904d3f5a9e4634c7006972030915c6a464babbd612668376a73fb216726a955ce8d419b9da10ba811f80d462c39fdf873971647b21f51d34f3ceefca1edf3c27fea7d29497211322db482468b60b77401824dd9a5224b1713e7607a3a6594a5f596e1fee3d871463bc7eb68a1d1b435234d007f3cc7cb09284dc88de8fbb8b1e325fdd85b34299d65eae2bb66b576411be75a8a08079160aa014eaad936de6f681fac61a05b6aa64673f853eedc99cc39a37e63ec2880153de913c04636be9ac3f2a7e43f7b0f63ef4b9b0743cecad9df814e6646c1006f29bea322568182e62400250b1b06901da8761fb2172ec3b90060ce1258cdee057c40d9a2690e9a0ea9009b3fb8705ec7f9fc31b6c8c698e39e4a0359a62651c836aee3d35337512b4ea2ef2c77db796eba4c1cde6c7966144cf85578f11d45f9caadda35cd69609c79cb954707c98f54004b35d0ac4736069d3bab3f7cfebad4f521786d238288e7d9c36faff33d4a59d460bd93bbdbdbcc11b6c75612f18adae0686fbf6038db57ecc26102bcd1d1d6aa5ef4a36c5bf0981dd68afd239535163322d401243c4e2582a2147c104d6ecbf774d163db0f5e5313b7e0e742d0e6bd56e70797e9664ef5bfb019bc4ddaf9b72805f63ea2873af624f3a2e96c28b2a08e639ac0aa95bd114b362e409288222207afb23054205ec37532df38f191717f3c2f972e69b528ad16acc8109508379d8361624c1f02fa3ddde088e853a1cbe9bb5a618e784da4551bd346acb50916d2daf643dd06f79d0017142003ddda646e4ccbfdd4a269a4c4ced77a447a055109a2bae57ea966b0e1db624d45313cf2ff80992015a4b7f9d5745adf949f6d9387194b7558f1edcdf13344ada0350fd4064d7c36f9eabba9c79050636321f5ae79cfc17c861b07fcce6af7271bef4065b951c66108ed70c28d3709c3a2e4c398927775274eb86aee19319b76aefaf31c6de9a5649940871d87595b495782bd472c6b6d340362ac8a01e3a8e59efcd69930e4eecd173fca642ca4d164d8fd9c45afcefa067d57b684fae5adadf24767f84f43fa82612b016254b24a258e3e8775905cacee7fc45cb3294a8eab8b713b60394bd84e162c58234f6082ce3f07b4c11c3d2e89c8a71e7fadd3137eb100aaa9675ec3dc340bac8eb38340c8ecb0c1ecba9e47b9ea783ccc03f8ba91293ffcb0a5c76997307d17c0f16ef1bd155da19c38f9a686453b2c53db341bf8e5d88f0b4132e31fbaee4b0bfb916f87efbf8712acda78b0d702c5ccc1cf77935ca5dbd171e52615dbf37ca0b0b56aa0a82ce679cb5edfa2ae78e5e42d3d08c4914185bfe25403335166d0488520f1f95289f2c1a28476ff2dca45a9c440cf010bea0e58889e0235637e55d9c9159369beb71955cb97fc33900c87d5b54212147107e4c236acb1a4aeceffd3037b29c6339949279839a9fce2c23fcf5f9c980e57b9efba05d5caa80d1e084deec01c7626ee2becc17d389010ae99914cdb82baf568e82e052d9c3a8a0aa1d35816bbca00c0e3a1dde17621d49eccbda4c7738edf42908c9e2ff529dc25fdee095f6842cc763d0d93eff4eda34ae5571df5a82198a99338e160fe34fbfcdfd117fda8b5a2749fe63fbbe4b60a8b2d94c51d66dae5a4f4128b144c2d1e7592ac1b2159947726ee74c7b39803adbb5b7247b13dc6031f3d8fd9465a86a1c78a90df5ef2c07c9115c36cc2e5522cc4608521701a852c4aba65c1cb881dcf59024b31629faebc96b4fbd7ba129caa7441879789fcd873b07312327ece9d98c0bdd9562f5d61d7a595d8b09b31a93ad4595e7a4ac283d955866eb3d58d754ac70c04e02c21c1d1a82037b4a0a9a2c7efe72b8acfe0cbd687e9665a67e145b4913053af249f800f84c00cb9485fc86cf5459de4325a89a922eb2c0be40e7fbbb03dfcefee7fd037e73a41c8bd346a4586f26d1a6b23066d5834a80d6dd3796fb2e5f98c2db155cc132b0c3d85209a592085d41434827f53fcbb5b908d26200250cebdae120ef31b04c80cd50d4cddc8eadbcf29fc696d32c0ade462ebed3bb4715bf437d31f6f2dc3ee36ba1d4afb4e72678b3ad8e0a8b90f26470c1238c0766eaebea9ce4068a1f594d03b8ed4930d072d9c8b9164643e1516e6338a9db02dbb271359d6c979e2d1c3dc170946252dcc74022805cdb728c77b7805271d5b0770cb9c15e7b2ea758a6a11b9cddcd7282b0ec21619b01552788e7a665d3aa45834e7f491e457d09949ac877fe2a065e3508a824e7a8d7258e03c972788271c02621192f9ba6b25ef9cb2256eac32a5f91fd25ea95793c018ca2d8daed719dd53507176aa401c8b3ae5abf5acc300876dc717d099fb426c0f3e1e77d985672c7d2de0b7da2bd1770d89665868741b3f9af7643397721d74d28134ab837c481b9b5b43b2eb6374049bfa62c2e5e77f17fcc5298f44c8e3094f790313a6ead4fa2f0a1516e0d92a75cb7af3930e6a25734cc87bcc495f29b66eb89447a0b45174e03831ff21ce27bb0b2b6f2cb9f5d2a845d92eda065a6036bc79163281ceb67e812e3e4a29aa6a8311986ec5ab431e8524f124e1fba950fafd1ee503a65e6a8545ac390613b823df78109cd86b4b896d95ee69e2f31ffd40d94e98c4d107758c6de814678eeafe2e753f2c069384ad1c823f952889cadb1be5796c687a6b6039ea9cdc8488aa540add077202b0949f9331aa048403d9d1005ed089dda2534ccf6b740f9ec036c1861215c8a61f3b89ea46df2e6d96998b90bc1f17fc25d5715cb09c8b2ddb462ae3dd32d543550ae3d277bfdd28ddd71c7f6ecfe86e766234eb94934feae0cbf9c22c723d6ba5ec1824c863c4c9901b04b81766e90e57b0bf5ca2928eabed9905cfd5a3291565202b649332721d3e208ebf4e57f196c2ef743f431c4a3615bbc4ec1009c17e008d6a35fc8c4021a097ed1dda859d63e6f663862efe8b5c0cd2a1df930cfed3c9ceee6c63349f6640d11a32dc2fc35322d23d6d83e875ce398607f8251932adad89484c8d5061a6ff8e110659006c1282b1e1ac2bf62df532743e1fe75e7ba820b7570a4533d414ecc02b5c3dc2418f9fac3874f9fff1d8c1684876075840143dc4872f9c6825e8b6fdf0723a83ba9000aa65e92308a1c069b862dde894117f93085e350d7f66e9fa4da3c7d96f10cf0a759a2ad535e5e53360789d9b06e6251773f9487dee3700a10be0f015fc6d79100cb887c44f15dd6fc7e61d5ba3bd708c245ddd3f4f13dfa80e382299d459d608071869adb87e60af276302447a0ef4c6f65bd9f40369689ed2d96b600c779b3fd7c4eee480ee82e9332c0e3e341d38dfd1ebab2671bf221b208993041ed6c01c13d11370c43fe0a1798e88fa7fc9eadbd7b8f0f7f06a13ff2a033326073a8fc64381ee389ad16c364888447cc61605273fcc877fb55f699e87c23aeaa6dc95e0a91d1f5cee87b7f3081e142018f8aaed79020d47ecfbc8d2c7170923e8bee8b6748a324ee2df8ee15a7189c8dddad3b2f800569f628cb225003d16aa410644c15570b2757318ef07a17440439d8b06785b200ef931ef049232587379939455a84104608af4b4dffd50fb51f829dd31c2c214fae849f3c117110f6aebccab77397efb7b6a0c883bc2bf95374551558895217eb1fd04db295180ee90e7bf33fc82d6a1862458362ba045ebf7758885ec03e2fad69bceb945683bda3d646592d6718351be89a1ca341775a43f012ccc6f178068002c6fee19be76fade15e0b7c9d90004f222882d8ae682841a26e1c55440ad49dc758335105a5730e0368f772bff570d5ce7aa6870139ad14075e9a3e729ec0e3f8578a20d081a606f66ed06dbd4a6ae5349420e02f605b66e6711d01bbbb683a36dc6460bed5a65becebd1ed495c8db09ed8e3e5cc2f11d5a7e1ff2975a682bd13d88e27daccf690f2728593764f51b647a8d2da98ca341719a01953d4e00af9f1a86495c0064e133c99f91d52d1f57f1e3eb47aa8fa0aef91daae6d6c8f1c4a5fc320049be0cf6868cc54e3fcdd2f533af66423f9bbdb4802bb72c5c498a26e741f7506d114a30b05e183d6b959d7107b95c765cfb7a0e5b6d3fc61f86c979611695daad72c70fa676b29be29745a968ec34617f042b09df8bd04202186ca728ac40a829f1ae2a771d09b529538e891b5cd18fa02a58bead0c4848e3c3c3b81a5c2d042989ae5d630b17ba402ee5d30e0e6a9ec6680b38d0e404f2a306af650c242157a7ee8e1b6279c4fad9e0c927eed6199e1a70cc080f589ce7d43567f7a439db39f08f65ad3402d2929f56c138ddd979f4008bb03cf85ed088701021f5a757f3eec89f037091ec4780953511c35c0a29c5a28923331500d3ab3cd1478d9c9ef32c0bce69f38cc6606d42e42d5c4429bde69c43d771c2983f5acec542fd9b8973b4c011b48e981e74e3ace14293c28dac68a5a13c488559b913de17d4063c19aea0f0ecdac64165da671d5b061d51f4f229a0b083c936e04cfa867a9f8effbdb9afdae127b3848d3e5f601e75b5f87028268bb6f87c229ee0366ef5daee32a0d2933928434c1f92092d230e527cce21e3a7852363d7874554ddfa8e0267a4b00511f8fb037cbdfbd51570b81d3388f0037e4ca5d9ee8364ae04e674129fffe4c132bf00a3bf01bdd08bc12e5dd2d968d0a4d5523ebbdb7875e917a2ba1f9916a7ebbd7c02e8e53a22cc6d46ec7680cb7ac86f014e8f504e872bf6c0d5678153a16efb9fa0882e844ad80938ad838b048b0342dc6a79fb8dddd4ea4b683f1446de03bb177eebadd3f47454fd71c51362dde0e002eb64b34f5db43de8e50a860e82a1b34b982db2be643806b0947ee19f0b297c17e2d6b92192cbc027d8e840144bd6d40effbe1de2279a2b5cc15c8c23d90c8e35c1a214dde2d4383c0735ae45bef61f10aa1a1c255984cf742ba954d828522235c8dc6f45e25fd7ba47bf772d50b015a2c4a48cd839ccb0000948bf809b1988a46b06c9f1919413b10f9226c60f668832ffd959af60c82a0a53a562856dcb6646dc6b74c5d1c3418c6d4dff08c97cd2bed4cb7f88d8c8e58926952c7f372e59360d5ce4c66291f0b6ef16c1331e825e51396eb0457e8b000af513ea4c5800a68862bc893d2d688422debe398f653d67318c3d401f05ef705a9945b2fbe3822bbcb5c3396d2056f849641242ee65e2aa527282fe5fb8c8ac7f3eefed824b0f282d607db44ffb28eff5282f7a23eedacdfa96d943a169aea3b0c62e58e6fc23c5bdbef2be8b131ff243f521196572d6b0e9f102588976134f964397827d45b1a1678c3d676753141fc5bcfb853563731c3e82277ed4d14cf97e2a314c6b205870e6235f82227107d5fe10a0440852bbe1f6ed1d79e3969e353a15a4ac0bf35a27ac1a463e476baa1ba0138a54aadb2658bfc25926e1e57460670c7d115c0eb4637db068772c77c95dbf3bd278de2581318e3baa499892fccf644aa8747b1925b0447aa424b8478af14548785d83959ae68d53f6d3b32878fee05959a500b703fc2d498b6faf3a6b6c911b4f4106dd7f3ff989e2f49ee9b849660370e6741f5ca897f94312820dc82a709100dcc08cfe242640a6632187473a6a107460520eec5c741683329a716622b0b81c03200807de973686f8800b188cbbabe5d4c09a21598c35326b9b9cf54a11242e0d748dce3da601d7b6361f2721249eeb313937222fe8e1160c46305b5f9d7dd8623c7eed3feb3b0c9b922bc6b173e121f1e0110ed58d952aabfdbbba1ae30ea71abed0e70c4b9539620d9723a71d520d9a9bf3daa9cb18d1e80ba27b3c2f7ba49b4dbc927a94457e9bc92ad2cf25e526f49b10271eae48f0ae71b4ba97062bab0b6511bf70c7610b6c83a285181f39cc4fe4c7f718f516ebb238806e97887de40f7509d995915772443f7ec805f3ecb1472c5a46f8f3151e6693cf42de7dbbb957373fc912e4d191a0c13a3c48d35fc6c11e61689535a39586a81bf3381be1db07ef7a51bd2e8b5aebac548d562210e80e549aa1d9db9c19ba2db0367acb0e05ad08e6c7bf300d0d840101ac1683f94c807466ecdc696892ffde64dbd4d2c7132896d2d6f88793d62fb5ce22580e5e9c7fdc6785225a9194bff6ab5a81f69887ec4532371d4e81e523f67127db825aa433e5d872d6e93431274a33ed09ad26d77d684573ef99123ab607c0a3d8a5ddcea1fc682ae79a19a394aec728a56116475cf52d9d6ef4fb5f7ef76d3c2ba78cccb86c6ad5d162fcc02068db1999d25024a9594d03da7a6be40bad10c4f21f57f8965862751c43699bef549c8758a54b92dcac8264be28f7f126ea729dfea06260ce7f461801c34f067ce0f02873a8f1b0e44dfc69752accecd819f38fd8e8bc2da82b6fa5b571a7f09049776a1ef7ecd292238051c198c1a84e95b2b4ae17e3f2c495ff7b57111fcd9c529f735e0ef4d67918b6254247cc630a49a589c65cca0de4b49670c819a5b710cbfcf16c63a5cb0bb97d6b6d8fc841ed961a41b8d4ef15fcc35e82d66dc9dfb5f7c9cfc2f5b234318e86e7a19efba1831fbdb38fb518eb0f1e107ede03fd68ff4afc4e3f1cb8e323e2170a2980d4537ec8d8a9d5af5844de88c4801a0c630baebeb4dde600aa35f3732b5e0c78e0e6730bc40025e39c418a68244c9e2cc33453f306c6661fc5347224b1258209767c5bf5d9e107e68a79b94cd4f24ce503c7d917e44ec3b6f6279db17b709ff2789eb8158b41cb480570199c46c6355b075997f69323bf8ca481b2ac1a43ddfd48d5eeab6bcbb5e47219400d4df328042014f37823959df94a4ce464366186ada9e44a3d8ee05743d0585298c92588918e9b189ed62e777dbf45bd547dbcfd12592df4a305a03f7a7fc6cefd63f895973a8505819ffb66bc244c2a1fdb9d10d6ff33a698bb0ed6ccffa73afbda937323189215b3b8c623edf0732db56ed2b1f9669be51b31ce248e974080e9f296e489324075451605e2b06b9ef3c9d00a3d68b63f0ced92ce1ba7b6a1a10e6c78076c3f7ea099040741d71c52b87affd28c0afa70b94afb25c9e723dd8bd5a9223e2084402f5a7e8ff0807d1b820e6015dacd769645b3b3c85ecf052d9bbc0253d26f7101ed2fe710d4b7fc9d31804cec98f6f709c0aba74504adf753cea571363881cf2bc3ea36b0e985c9f383c0d0c101fdb66592fd43a38b5bd3bc47fe35113f4f3c65e96d09d1d2647127633974ace633c4c8c960490c4c093f68cd7b1df9513a451efe3ed32db5778cfd1c2d2e513d9efad447a9fa7b01c308ef35e4938d656594f366832c63af3b17997d0d6973f8d1dbae85b4f32bf1906622f7be6fb596d73e05e2e923e8ac0295cb2f97a226cc16a785d6f4e7a27571b18f28b2db3ffc93d7d878490c9e2f7f91c79d1990b0e937af2287b9fc187b874acd608e64125fa7390b841b5c6f92e89db1d008e83d770af676d7f080aea49d011368250db2a094db5742f9545c55ff8ada92c7c0bad1da7999505b352dcb5c8b4f383b7e2059c33d48f0b7f41b8b94de3e31959f7f97301e8d536048fd8f425194d321e809b6d72c7aa9c2692d5e06a48c0df8613ee8a18c3246fcceb5156a31347a58e24d3c95888bf7ab2aeaee19db697b431aa17b5421d32977f591d23a7996c3d4f4c4bd48bc8cbbab4e45cc9aca254ab3a9f5d23e4b550a999c3a413a708930425b59aaeeb8b6ec3fe7f24b9728025b655de293c7b41e4d228bd9347f5b9f7aa80ea4f6c739f18ba9ea2d419d9b11dce13ea5b531ea87d4c6f18eb5da85d8da4748ad1a73dec8409be84f1a1316e65c5196aad27e0766746f3d477c2d58948b53665c6690586b536531efc7bc94b0a02033c4d5a62079816fc7d1dd708e2a7166e7ec4b968c0892e9cc3ee3ee4d1e7e100fdc47f04850312d6c0b80d9eadb0ba9ae2cbe592cedd29b716a9d485297b688d706349a49c61f2ad6b29f50769bc75842bff58edc8366ecd78f8950ee4ab2e81359d90f9921fa3d2c4561be4bf817362fe783bac8dce4cef73f5d4741a177767b7873add5920bffb0d9685f0eb45f9622bbea103ca7ccf90023fa352e7eadac44f057ea346d9dc529c7114352c42f585838bd0f573601f5901e2857d65969ea6a2b1bf4c8a8cda20b70b136e5037de0afc1d8d43d8348414bbf4103043ec8f575bfdc432953cc8d2037fa2d4571534baa94d3b5f9f98d09fb990bddbd5f5b03ec481f10e0e5dc841d755bdab9ceb4224238c5eee9a1aad4ea60e4ec583cb9caf6d3545eaf71e6d9805698696a7858c7420cd840a840a4bcf5371da773077bf658928f91bcfb92af813b3139232d50b05745ad0d5f42851633710c41c09625baf705f129bdf36bc89507a7e6780f3ac535e73f6b086388adf06257f71260c0efb46459ccb7080821152b5892780a84d986039a9725f73e3bdbe8e46b23a73079cdfc6adc995ccd541220e965eb7d1be9a7f706efbdd731e51a0bf88c66223cccdfa1ff592ae2f0f3c342566aa5e00da467fd5494f40b6cf7d2d61b3ec3ab217c792a2ddb8c63c8c79e3d34ef098fe5f5e5608555421726fe99bf43d25b60dcfe790900acb855c5ce2f7adb4c16e813c873cb6fa232f3d9fb7229cd0a277868a248cb106f62a4dda5fd583f264e05281826aff8cdeea34f640c8b4fcf072f207d7c354d36e39df8050068fcbf8a6f515d82325664e5b62ec1b73e3048920fb7ff842e862ab620db5bcd0eec8e63510b16142c20e49e5e511ac41ccbf04564d3cf77770d0ae058be8fc75edfc5a4ef5b957a3de2e9c4cf596773e9a9e8bd0fc962a80a5056baf4432a69d2741877da3b25f972fa628932f702ff20d8d53671ea69a67b2878120d2e06444d7a339d896a3aff9633cee58543bacf5291aeb5e1559388ed95f6388a8a6e177e7775dd91a9e43f49bf0b94e964ed7250927de899cd7ee299253befcf6d3aba056691315d46840a0cf8f7048f623103fc9ee29faa863afc5eb5227a4f0e89e3e605c81c63506be524352981be4e9d0074169e88abbce6c955c00fb2ab2f18bae0770db190eb4854e23ccd65b35193aa5d8e5eabd3007439ae4b889b42bd1daedf78219ccb9b99621f2b27c4041bfc2704c7aca6901c2b39131ce77592c559fbffa5b18c9ed6b4191309ecac3d9f3917cddaac3afaccbb0635c9ea1f441710fc89dd208ea853b70904458be876c3b814aa66d03d53664c02792ec01e6c14abd06c9bdca99415f5ef3a2b403519f4bb1c9bfbc46d4afd2e4477572ae6737160d7b9125282d0e64cae81f84bb9e2f10f24f6f6b6899a16ad590f4ddd73a377ac4bedc264df54401fc3b2d9093d5808b7c762b50a3f3b984444a879f4606ebc38ba65317675d9caa3519bc19869a6169e102352b958fcfc042ef0ca2a704cbe9bd9119db37f451fd844c4b1162916a84aa9728a5dc4dfae62b816c8407d07d240d5b7faa0c161b2a3a6e441d14b129c25920bcf384692107e98907b32239457a2d7fef832cd8142693a5e89a164afb5deb5a955bc99587e2295aefa116066c40eb87a1089f1ece7713dbbdfb941da3ce2ab4178ce5b6e2d6ced7cc4f4cca479d54b329dfb8327b8ee71163792d0eb0a573282f4cd5688b86ee903476c5fde04de3c2a329304997e266ee0a98e18bb3ea66279708496afdab4ee326a416bc854e18e0df9bdb7c945830098dd944f4e98e55323d3651631725a6883acee63837f9e2a8a13a73ee307e8e06b8b230b5b92c43731c74c6599aea4cec144f55b658931c4012898ff166657b0677af2e74b3cf537e6212334afe44d9ed3f938d78c81f72f6a5f2dbbce94da029e6c80dc80a8600aad677bc8420bd9a38d19fac28e6447657c61c49ec343cf40affb1ef6b882c40eb41a6e86947b1d45b9a573ca72060bfaa79d06d52b486f4be6869b4272484ab485f7a4c8816be0c7cf9602883bef0f3461c1b900cf8c2d2db818dff97f8e6431272384df2a74589058578415957f1e8c904ed3aaad000ea781d44119dd5c1bd51bd81122991d79d32f6827b009963b796f77c169237d802c370639e6adaae54159da147138c207df9e7e6751b1a1b42558e85b0966b8680ce52dfc8d95829d7b9d5eab159d0c5068b235fb9bfecfbc887f07d3d107641dd51885c5d374645cf5fd7804182cb99985cfa9b579d26897cb60319d176160cc88e87232fc5e35d8abb49f2768f667609bac3fd79f09f4f2a6f89293215494f6475a78c81b524a38d613cca8777cb6f377b67447e615e364ada6822c7d07d67b9ea94dd1dcc246b4ec23d257a5af749bd26bd60a271a40af00cdfbfd5ae42aaa2a6db16897d6661d8f9a8ed6092d23234b8dfb1a2421b26c4562c04299d93a7c05ff051eab5c1ddc60389d4a94e0db95107cd8dbf905ccdf8f79269c6f72bdd8402cdb05e498b1ac6bbb875a49985013d9d9e8bbe9c36ba4a8c1d885670c7cd53aa8d85ee38a747d102ec27a0d5816ccab1388c572cb2973d2098a7f36db226433151fe923ee0b37a427b1f0e59e2b033bf6f210871cdb3a72afae966151e8d29da1feba981473c180bbacc27c216e5ad6657cd6242006e5453b51f5a19b937fcf42d7a7c33c4e2f9a01de5317a1ddd89b281684faab64a6536d54fb1a78e794de79978d0859a968395390b2ea34b827292e74248632bc7a5977d27ab56f4e9f9e4fd1fc7d8edde098f935f84c750d705f0c132bd8c465b66a540f1732e8e53429cca856d3dc11adf0582d1d21d42963cbcca85446a2fcae0200102de06372b0f4a207adf5ea905e8f1771b4e7e8dbd1c6a6c5b725866a0ae4fce7257a908974bce18cfe12a27bb2ad5a488cd7484a7787104870b27034f94eee31dd0eac134ca2046b8f9c8dbd304fad3f3c045ebfdb4ec6ed3cfe09aee43ed2ff3e49630dbe79359b4245bf103bf2b11799ac19f696b7f21376e17206207d210988c663c05ba6234e00a346899185b08fa7b24d773a95adc18bdbaa8188da328d6a3331e98d5f721c38d39afdcf27571317dd8551ea512bf9cc23b0bb6abec9b8c0d6788590731fea198392119d7adbb41ff5948a7804c85b17476706e4dfbfa4dc28eaa8c89d5063c4940ef5c6d21c13aa6206f1c4ddc9a07cca7bcd6bbd3b5406d3fc2682dfb86a459ceb30deea0fe4e977cedf2ee0b25114bc91c8483996de2fc4f0df99a45f0a18f68b4754d4f781da4e59b498df7abf168c492241d4526f8c292adc1c33af83790cfaff3394799597a9fb92830bc205dd6dc35a6562143fb0a072661bcee0b647f3f1968a0cc4ecf6d83e662d735e9d4d8a9db63ce36ad01cc17a4b43feb2c0237dca1fec9a3fabd19ce678fb985f83e85c6c48d103e697ea39355c2d55ab5954cae178f719601fae96e1a1b57f9f02ab0ee3b87ddedc6c876930fccbd9a040974abf210f12b71d4bc7b1a6205599b01a7275fb40e48ff9b37f02ae94b94701eada30fcdb875f6d78090f9b13e4acc51acfddab5f8ee96a4e8f618b7ca26790b468c9349d7fc11fde9a0edee60f93a31182d2c3023163da1b78233f25f08beb6eb5fbda74d7ac5a426450c66a3249b6e7c7f3121103bdd76e4d952a9ca3321e69aeab0e61b2d3ce72ba25f0fcaaded6b084fb09b54d0cec10b178184a66dd279e4542aec787b5cb4eba4aa2dfc84f54da8ee36b13bbd069329798c0f15b7a1e6eb86d5b8dac83f1b8cfb26b92e8bbc5deee8590fe0ec8ae90ba40e2aa75a42ed3dd2ec9494f9c73bee2e4965bd03188e27a9ac2eae52844d3a43507f9ad5467d3fedc804a59c675b3d6ff1d39fb094a4589ec1e6c30b90e0b7c8f2dc94c3fd71a142d07ccb40be8c0dc2a203653599b5a3f000b993a1fdc20fdfa6ee3fb5a2d6747cf1b90b89284757aa692505187dc8105a1978f11d66b7f4d9cf31e224998db93c0c1c9a3da18c4d846f9dd13d78de9daa8f80678e5178b72b04ecd4b7bfbbaefe11ca1a749e6711ddb64db7a2b493ab836b58659c0d7ad6865b3ea0e64a358cedd452d6d934d0196265d681dc6f4fb2efe6ff46723cd97fd58ce38de229e43addea9a461cf220e69ce2b78411c7d30b80757849265bcf0ffe0a5e53763215bd5382ab9a485e4fb87261bfe28f1cd1df33e7a9ceb996292213c7a715cd5d45358d0bbf9dc0ce02204b10bdde2a3f58540ad6908d05597544b6dad0b5ae462507013ad06245ba190bb4850f5f36a7eeddff2c27534b458f25d2408aedd4c1769fca470f9ccab516a491c33e928f0e057fb5d199f0556dd593ea3f0cc3e439520d29b4390298f2a9160abe233e4d5cdce65babee1f184bdc9dcd71438ae144e546640fa5b7e98b6746fedcfb743756f1625b3ea01ab3a873e62d5dd8eb076647eabde54413eefa5414296a0328a635af29b4cca5c9724ece24c597579afda0e8455a7a11b213961ec5ebbf77829a14806d8818bcb92d2afbc3134f9d085666007292299f5acd3234e614532804b8b7609589a763537a3fd75490193aa6a74aecd5e74ca0b7fc41e4f272cbbfa36c62172b768f6f173c31e27d53927a943d6263602b3b68bdcdec396ac1abcd4d71dc5f5e9ae87bdc7038b7ccf27e7da3f2fe97ab9fe1aac34971f1f9b070f7bcadfccd4d32f4ad7953ac968c81168db2c80451843ca014e05969b3bf4d8498968c8d808138f80b1b41dc9e628d32b52994e8f6784e2c6ab73db704bab89538d58f5a9f4e6859ce0435a77117aea38d7f33768906b5ab1a8b655d2f497dd598d9a622a2b4d6ca6d081a3466df48fa6bdc86c2a7b3515371a01cc0c187271a19f999ae587e4f0517b1ecfdb727871e345761eb1ba716698663fe8a5eaa5d84cd880becf1d1c9b22425624ed706dd5599706e5c515b0e5c3026c21d6fcaf264dd9d959204acb9d1d2b588f4d82bc92427fd535233dd46cd18ddb6d0f9478f6e7046d5927be5a1eab6ad4132ad3af9e4eeb1bf0a35c75f80afca7c1fbbe8955a44a3400546e85db795f2a341e82b924ca7727a6d6e7bc9b1bc681ac47ebf4932966f105d15ad9a118b596ab39de6b9a4ff0f143eae19c60a8fa248b8243ba9d81d91697c3096b59bdec4fd878257ac5f00865d1c58bb5d9b76920b1ad5496c23a64b4b41cf019a40866d12df76307157c5b9e1dcd1f0cc3eeb935809c818dc4e38f859d9ee7a2bf88823a4d8098113563d880e8e6716d3fa8ee8e2a402a601a07a3787b9c75957274c07e66bf8a430597be41f7aa791ad8b07e71c9efdfe493d3ac923972cc7feabcfd5cb432bfa0a61c0e103e3b4f0cfdb0334af63ab602073851f4dfafbc2421dbb166e443d62ba988a6da946f024b006faaa09159e1a85978dce87df59008af408cca3f47f0dae8d906328f442a5dd810794ab231f58777b9391a2ddf6234b7f726a51f11e10343551bc57951d5ff4f3312bdb211d5d9f5ce2b9e5164a500c5d59c6a42092cc89ca9a1c13368b4af5d458a7c7249ac72c05977ed11064af7df21375282ed505372b83943bef68adccfb8862966a758d88cda4bd756a8604ba79b42073a024a772a45f31e5e514cb0c40acb2251d8e6c44dc1edab61f093291a6277f4f33ad61c5e548132b49a7f66ae9fed8323480e0d1ab974622e7cf08993895e0ec87fac4ffcf60f837f468f2bb959fa1d4c2ad3a3deaceb26fe324c555d7b3d5fc2d4ef46276d0602c5668ddef6e94210bbc7ce1f901c19fed5c970e20fcba1d4531dbc0e0f7f24d44c75b84a292287570ded99498badfbffe1bc99af8730099686b8e2efea68eca7a6c24f4e65eb211c3191636850e0acdc78d8996114ef13522f001daab847869d583c14da150307a3719a17e413959fb3848771c128419f73bc44155e6a863d4f205fcbbd8e12e5a45dc0beb3a03779ba7d92cde2aa2b67f88f7e09c2571a078a388edfc444a8d1f6940234a68e503723b4cfe3bbd6286748dfca974e7c272a7af4b34e8dbb9352a5419a87e2838c70adc62cddf0cc3a3b08fbd53c17749c766c9d0b18e16fd09f6def681b530b9614bff7dd33e0b3941817dcaae62ca6b3ac23bec5de101c6cfb4b817e7a6b110a6ba6f3e57c4dc585c27ed69d58576ead41b4b5af3e1138c0a8ff3d3e0519829d4b09d8e36a5dfb36ec486f8949528171b523c2fd019c10e2f7efdea87603190cf9a25580609eca88a6ddf665837b2c395d7b0c27a6598bce8d469e8fb49520413dc7de014140d01ece7f480c26888427cd33291749a9dd3fbdf89960a091a2868fb7b4f212325b7914664854edfec27c1c3868751f97675f441b3bfed4de6d84c49cd0c1d62fdb0e445b8b5b8a899017b02696888f268a269f4e385d9c9b11f25a1bef8790e2821e6e7c6e1b4d43ae2cdab5b334f0bb45798336358bfae4e51bc0f932b212009aebdad814ab2b5f686348d4e82f8281ed6700fbae8d023e66cd0ee4c9a9efd37c77d0552349c803cd8273434e0fa4a89e63f52df880bc222cacc8b4cc08b8d7aa1a467c45853324217876d75d882ff7861b25a3bb39528e02f88621d306c65b03b0d3a3d5e1479d9230fb0f4e5d02d89f079cecfd45fb9ec05e94653ad750d7a0eedf872fdf0ff8264626aa9c88771771cbc1b3cb62b207e24eeb15525bad4b61d77e82acbbc386ede7892a9fc8dcf59479967df5555a50724e6840cbd167933a3478fe626aa802484e3010c9455c75e44d2be9ae24a5233c0717e9aa750cee298464e521b3ff9619d0a0aa23e30d07ec2b3c2b2d0eebad7006de923ac8bbcc1ae4b90269da7e6cc3e74d8ed1e40851f5d8fc1fff957dbef82b7ae52f04feb33b35faa3e9f3718c4f99287a6e6e6b78b7fc2712fe2d22c054ada17dce7d03febd2de6d723b61132ea4a3fe5cf547c0c139976d24f98bab91c044a791116ecd8477dd0ffeaf0164398d9e52a639015da9fb9210c9df655406bfa8a8a913ddaf72dfa350089c504dcdfbbbe0256bfaad4714b3f50ee0b5599ac588e8e44fc61660844740207d7d17088801fde1ac8d6694180da65282b5f662779929e333d51d5bcfde77bf953bb67f644f76e905fd4a8f4728e63227f0e2831f5bf91b583a8af2635a17e5f712fb833d68f66445d04f05adeb7b586cf785e0e1488f7d36198d68acb5e707160e59d83bf83de9247c26ccaa64d6acca89a1b69db1af6f9eef80fe37da22136994472df0159caac53c30ff2fe0b343b41b92b9b5ec5d22ac703627734adafbd2a86a55108c61fd8de83984c3070f9e7a7d2f6d2c4f8ad9d77611d1f54d6a1ff5cd10bfbbfc8457b8ea1ad68d642444d1a68bc203e718a7b92a52bca2caa03379405120c3b7cc721e59a3bb97e29b756153728c92421d9df5fcb494f1dadbd4ecb3612fa5a7249437dfa410d56e0f7b6e4791f6874f3336a434ad3352140e708959d16c1c526cfb6ce57ef79b70d672c954e20d6a47030741751f96b79fa804ba7b9db157f7c34031439062627459c8a94deec755c01bdc9a9cc475be3a51c5bd741711930e04b12d8483c1c45b654213ceb6fecbb99065007b1f50032b5eb224fac29e7f70b595dfb6b57fba1b37ea89dcfd73a2dd72e549873a49d0eaadfbeb43d5c2f4aae725d5ce313587b4a6306025fe283df266d1a462d30c64633564b75024d40fca9def3f535bf90866d36d3dee0b65d098c457668f91378e42cbbbdf3c557bf925924a7c03064cf9ced5a108e306cbc11e3ee26daa1529233abb759feb55a1dffb0be628cf014924f52b10030871cc827cc149e61372c9f6ad62a192bb84e53c8b49901ff800e0aadef4b1f190edcf43c6ccbd90dfe2b26096140692fd1dd6e3e4f4d41a01e186cd709a7219da1a87a50da57fc9753934930e7328625e06012d0d0b519887849660c25c352de10f005726ebafb4571aba82071d682b0a1c40d410773b1003f5869c9dc11c7bfc065853eb4148d3073791907a928cab8c86e30f63a42ed66b97d6cc97a6ad08c8c1de312f829b23d3cc161eaa97243caf18195fa9b2b6d2e18c9ae649570071ea20a8e833268694871c4a8ef31b6ea54bbe59a45a297cd120d0915b32e961e4cf76f36f1e682ffc98cc90f83251eb7057770c1551a7dd68462a6a224051c5b67b0a8e3432ba8324580246a3b37a4ac3fa803973cd753f931af87a89ce774527b6695821b5380ec0825e836487aa36683fa38cf5a2cc30ca3a3643e12b632b5a26cd77884e18fe981dedf5fb2b77f4a577fc7c2042b8339e5a34ab4b6ab267e56684fc7bf7c782e3131aa1487ca15fb5ac88a8494eba074ad86371519d2991ac8c781b3ecba5f1e4602d0adf7d3cd1b71df2f503dd5d929ce8112b7d31488dbd610e40c70014fd7a4a2f0e06e15532fbf86ab41ed5557feb68f9f8cbac1ce4842adf710117654764b2d7b86def4bf94807c877be009bfe7d4c0607a590916ec126efe87523880f66038238e2e7f4f69834edb195c995378a2ffda6744ffc250e0720c5c2dd9530b08aeab9ef00c70efe0df327f876c93652555fa80a054968b4712930dc93012ee6b8dc10263ed3b89a762b2d404eab3524026b09969255e1997b975535070febd7dfe9c9fd959b9203301fea74e3dbe778b1b10f238ad61686aa5c76e3db2be43057632427e2840fb27b66e0568db9b0b13297cf674deccb6af93126b596b973f7b77701d3db7f23cb96fed9441c8304280ff180e03d850e8cd0ebb570ee5de3730488fd97c961f9756e43dbe9e9efe8bfa19afa176128b13911e09f23774fe4de98bff0e09f93f3abfae762e8bc33211fea8226cd97b271899f3f27b64997b004bb25dd81ae9be889756c02894260af3e97c3c7cc4f14982e3471972db314884fa5e25e259e07ca6b77429d9698ee67a7c3fc9fed3f624b487515b10bdd84fab4d3015bad033d51cf1197fd02c517dc82b45277a125404f1c96fb89c940e93a7c2963c88740575056339df077d47df6095348e19bdbb2308f4a91e52acfa1014e8ea26f75e970975d2eaf8617a8800ef7f4424c8425c98a2527c8a1ec5b84fbdd277aa3c2d9e31936f9538b82a75579ad36b9d47ef64f1a5a85c247f21027e56c6c2875580a5a6714560f9d8a6976f261ef428bf5634616434597d94f23bef716284ada87334a774299e9f3e7d758bd3da032e17dea8334b142935db4d6ee54391b45b8491fbbc4c92d7ecd2841ea77d466b58862b21cbab1502452a2303d694e1186cbbbfcfb14906dd126b57d05013936d6f3fb7bd33580a31fd453e4a86060cff467c44537f422491c1a7dc13061662c2e3c4a3eba2bf3fb0e148bac30bf39347afa31f199da3ef84a0cc795d7b5ccf9edc38c3d22ef95281174b0c88c5040ac35ae0d732b2a8c483abc30122f8b3873ee2374fc97231df786b348f1bdf6936055096745592cc6ba91a241179b9e81f5670cfaffac8a0b5bf38a0aefb97ad75760515623a3afaf4038e1ca0c0a86740c2c4bf27493905b76c2c8177f4178df60d590b6e40e4d79a166d1c50a51553c7cce0e22a9ac6a976ca13153a8a8f96d2f2170f1b6bc5dd3aeeafff148e06abdfdc977272002287d474851e310aa8ed53adfee354e4fdf597f73e10c5ae9ac968ee1f46bbed4139062026f2835f98ccfcd07622eb049b720b26c735c6cffe4288915a8665b287215e28e2ff79a4dbe09e43346e98c7add92db55e5f1d618b97f9f3f311a6d8a8a6418f659d3122f5a1afdc678ca9b7e4a6d0bbd7b1502b06a7e6f7358f6bcd04e721da72555f2e506f653a168384791033eaf973f87bae9734854a8ab684d0580ea8a03c4529b6c22d0299e0083a7d65543cb437c66cf03a87f86feebfbfc11a1402899d5c42f5357f2d7a3d2dd872c4856cddf8138a6b3c16427fffd3cb9ace01a1495af68e31bec39bd2dda9b5e44f005e3fca758f3befb4ebd9f9d015e57aa5cb51f4ec41bd554be21342d7e0202f357eb776e64113f677cf0e10a2570d599968d31544e179b760432952c02a4417bdde39c90ddf8dee4e95cf577066d70681f0d35e2a33d2b56d2032b4b1752d1901ac015d9fb5bbf00d85be51e0bee354f1e1b87056389ea8d248d3c0aa0a647cd2e64a005893835cde181346d7668b69c86fad8d99d4990ab2e37413fb541fbe08c22e417b1eddb19f64eac8c4e8466879880008c46dece06c5ddea2f7b87aa0b525235c89ed4f34b93db9d3a676f8f7fcedbf0d5ec76d03ef12ea66712f975610a63685d846f217cf325c3e3c28e2b2dfd53eed8857a85938392607e766b1f47e610f2df73a9cc0cdefd522954f17a3394968e9b13f9542ad5698bcffc41c488322bb54b9d1110d7aa5abc4b061a40a18c6c9bc0639955b07840fae88b5bb69a661704cf4a169e32c52bd2e3f5361646f3ba656b86f7ecf92107e96239172bb1f4042bdf1d3c560dc5d094e7af987167c4103c5cc5680d4fc3442234bba83b0d8c4595cd99a0a74e1ad3fcce06dc0cf9a2648ebaa0d5e3ee9cea07020a28eebe2ea4eee097daab42e929d1e92c42131e339489deb2e4474e9e77bee4d6f8fbfa2ebf08d6447a299c1da77cbc494a60f714cc57a3b43b5d8a1596b096c1654c1418608f82b055e28fe9b73f7eb697cf82c3098caeec09de6cd1d304fd627fb40111b7e33c86442c3342b00c409972043ca5050af664c2c7c5ff7d8fc197a9b1629e6e31dc5a5e76fb0d97eb796f711857569f8bd03fd6a812082845dc42825cc15cf94855b8ae2757f67d601973311a9072d0c652dbc4b5a5d97f94fa54e67940ef8a2f7f3cecac4e6edbc53163f06be9c40e05fc7b56aab75dc2c089ba18483fdde3b6c42ae667cf8092879ac94c68fa7e9e889dfeac366a5d95f28f4d35dde4ceaf2a8bdb0a159821377dd1d66ca6fc8a6fb86593d34a240a411d0aa0b8cb912fcb093632719951d200c7103b435db589e566acf5fe4196b1f1807162553b968147fd08094a2039d0a372ba01e6e9ad4e4df56aa9837f1c2eee11337e1f545b1dc04652d0dc6293b6fc169c35b320fee6347a0bf43bae1cdfe4f336c0d2408a8a1bf132aa8c2458aff6efcb0ba17241bd393aebd7bb01a823d4fa7a1797d4df5b19210d1b8917e62c28cf208de8e36001963b6c10e10ad2791355e0da13235f780894150b3f64e082c946e63481f9ceac8067821cb050c3ef8cb17b5cadc06cd6f3a317a3c82ef2cd20d86ce1a66ae7c34526824e31b2f595ae644eff5db2c8dd224273ea5b2f6e99345b42698b041159e1a230d677c9d11328d411ca39b5c7dfda948692968f8b19cb8fe03b5873dabd2bf3f2668348598856978e39fdef21a2443e8f3040b4d7281dc316b1dd20b88e56863dd96d118eabec570aa9ee4d7702ebeaf0c137f7afb40e4a8abd7af8b416c2121f3da09d7006926d64a19e4c505fa1c708a530e9e52c73bee87c9d88161c810005d57622c29ae691cf999a83a1187a59b884811e1f9a897fa9656dcbb6d38283ecda73c6d353e8a58a4f19b473db9c019cf034fc48b3be219bd648395e462cf9f374b6d86b2b59e2e1b16c6cde4f5be28e32b06a15ab466c3b4be68ab181947ef91d1c93f0f1c0c0a91532b6f321af2af6c44a078cb5f0d7c719c2f8397f576ee93bd034bea2219e3abc209d17cf3e80784096fe85d4b30af9e73153cb246dfec362aea7ca0d435b8add0601751baea5716dc355df202a2c3b4031cf14a2858a5cabd91e9d3c2be5bc1e6214ff4de54985f6c400a5b83f391eaa661a99324c5ebf3feccd047e417d3ea4fd550100fa5c738c56b03b2abe1e8281baa743f8f9a8f7cc643df26cbee3ab150242bcbb891893fb578951ad2537f718f2eacbfbbbb82314eef7880cfe917e735d9699a84c38dbf1e4baf381abb38cccd7b8dc3e6e74bef09b938ddfe513866e72863b189d6b2ae5cf3ab1cacfcd01b928a03e707f93cb89583af07ed5ccb21e9139ee5c1f624a659e1abe2d4dd947056f981af1b5099edc71d219d064c14233fc4e336a875d3e1afac50be7240468331bd47dcf34f69a44649e9e0b96abf3fe85c1112057c392afa0d07b2d860cbdffb5d6763cc888004ed93c8bcfee609894672e62e5a7ee8adec280cf657b509f7a96137e539d39dff0226c9b81c4755ac8dc979e308e25578845ecd7c037435b32a6992e7aa94647197ea49b8c9e4ddaab0784662ab1be61d07978b6de2c3cea6d0a51d2a4053f653a7746a5d64de316d18f3056f35118cfb6323ebd602ccb5a2445cd551552ee002f6881967e2c4a164aecccc8f6d29309e83538d98ef86f37301dd81cb0c544b615bc0274088116a7624e63133747ffea78add5e3a1d50dbf742ea15351228ab9eaae02e24476d32a6cd3b1b046632d85a4da97be758c5b9a803cea4882224a338bb283d4f3d86d7889b701d777476d8d1edb515ada513be19c13a6761982776e0ac436da1ad70ad7341bae8589985119172444ea950865475a9345a80b6b8ddcc75e025792a8f51b98f6ae92fe1b9b8c46127823f614610a240a35720df7aca4c9be408d60e2f34baaf338761d58d8f9ed96c5170e37d14a458f697f3c5053f7504785e107c5b638ea0ba9d1051a44942af5b8696998d7c113c5b514cb0990b027e1d8e92399f7643bffde97460bc0b300de9b17c6248b988a1d864b9ab2adaed680b98d4f2d384ec256a4d454b4d40e499d8fb3fcb11f4bcc5cf7a4db0efc7f3b7943781608c430f028e9aa766a82767167e757094a8c246f5b12b3b536cedbbadbe643f2529d4bf03816c4e1c76420350cd1c6e946a78a4ba71bbb6a1f938bfc5aff87cef3115f2595e89e1ac553f637db51e8a357117f71afe7c829374162dbd66f36031c61c382bbc2045267947f3383888a364cc4abfa3bc1d0ceccd22f12354fce3996094f869b8948b6c2948ca9a8d0f032937190e48675b416c7118bb499588f994a81edee1120e537ef99e95d6f32b8dbc59dbc05135e916a651e3eb55c184e611380ed0de9d0a826f61a3dfe34a548705654f089314c5623183df7952ea64a0b688fb955109bb53ddd2675dfd91ffd607621fd8279cf298df62a3724c1bc2ec791bc34d255c200cde74cd2ed8e3583f49077dde5941cd305d689b5f3985b63f54a5d6e1808a79f1e09e9294e7c3010d99da854ecc5e4c0add7c7da09e066be257205d81f774ced6ceacfe6a97a1cccc06933403bf45a7c645b698ab23500f8a99bac742887212696d3d08d56e9f710271f7a350c993fe9a3671f3f47db9f0134adc2db0b304050b0040a12185aebd0a9aa21ffd150a8d79b285f6d7c4720e1782beb58e267a5b3fd0a12fae6074e6b5488950250808334fd3eca46f8fb21fab0f13dacf1d8adb814fcf3e5b38dbfeb9e424fa469288175191f48c4ef79e2c111c0993cb66b5d5c0e30091963821ad809279607c504d31bbcf9ff26919cfb6d253b04f47caa78867234200e0633f85a11b1dd9d3d12f065242da8d4f402193387525998919468a78a191bf5587222844ae10f2f9cfcb222a594a81e15eed89dea09a230b7655da53f2413d91c0bd6845b574a7fe4b257e654d56142ed12a6e5208ea54a499bf990e90f96b00403318818d2b7c78125d8e480a2ecaeebf4a41fff36da14dea1a1166ff4041cd1b3ae8aafac9968943a0590bf2f0076883f6e7f3ede9eb74130e9d71b847747437e18af0171f095bff8cb36f08b5768da354cb83df2354096fa391830c8223f9443eb44a9cd187fe9606e9289c4f2753e9ce7b096b77440558fe42749fdb9b920ae58d61142d1c9310d8e659d454b3a06f18a9ef0672e12175221bb2c141ad8e0bb3304f467ef86242d025e2744b3d6e636df2fa774d16f215d86844e85acd8b80faef6608cd1d10f3068e598ab454e8f9bf04e2f1ae00ca3b6316703aa4377082f9e2ee23535a8febc289ef65028c210559a149d9074d5eda22502cfd59dc13f232d42fce6341e20f977be65a37889a1c5ed30b6270f56563df13573b7fc909ba80429e340c3c7410da84a90a767045547017404b1c42acd2284c1f2ba6a221a46c5838598d66cd947436bf03b12434bbe981f0a2e53c876d992a7e7f3edb0256837f0e67e26e2ed7186417314912cad08f342f7a470d01250eae6a78e62d641663fc5735bfb043cb1783fb4e508aa7e5544ffa94f5fa39ebe4b287729d75ca75ab7ccd0e25f5c4f56e5f4e82737dd46981bbd285ec20a74f9ff8fd56285e184596cfbd38a32d8c6078c86511c44120737548bf135db3f25d8396e6c4494de48f398913e7c5418a55d75814da3dd41af3ecbf2d6c401ad34972872f2506c0c01f34ae41b8cfe466b4c9c6a5d5f614f570d6fcbef768a81a6c8f05ff4adb0b84f5bee4357f5c7c937a0b4075b8cecdbc43d170d15b85fc4eff73ac351065d895626548b65b81e264c7637c972877d1d72e5f3a925014372e9f6588f6c14bfebfaa38f2bc7eae728ec60818c340eb03428d632bb067e179363ed75d7d991ffd136eef8971044e8a3a43622003a26703ecaf7a0ec40c3fba5b594b77078424218da834f3c652cc67a1d191b5c5efa57cf2b1f78a2adfa8cd61eeefc671ddf16d8c782f716df12672d362da5060b41603428be4aba0970480ba87ff6127b75699aedf0896fdb9111459a82d36d34daf4e3aa6da2d7cdcca6551f74abf172571d99e8e9dd9638d140e9cca5367519f861b7003a0d43f024a5f1d84ec8db1cb3c36dc19ad1cc0a3a7a945bb321bceba6e6286fef8ffc8765cd88a29e36b8637a7ebcabedd95bf7aca8d059aef1b4097f8f1f85dcba58823524dee1a73758cf17a47d3ce0f8f22b9cb02c00a1b67c32e6b10fad212d0ace95c446cdc5f5caa0ccd56c9da9467cacd5b48cc1f2b4aae67140df701ca8ecee258e4c4b2c551a3c43c38d46acb42c79ec2f33c7964ddcb685241d40ff932edcaa1824d8b7d20d7c9ede8df4d2e4bd4ce2445331a369e17fc281185621a017c8afbbceee515ac855c5b6c57fd70c47f9b264444db4f59ef32c59663b55f1e1e4d7d59d5e72c2e46565003fdf1619a198317a1bd8a54e5b09191d203351e0440e636fd46f68d3c385172408d02c06e5c12c3fe470c7d3c8573755b9b929e90e7232b79ac67f0fccb97944068d3d718eca832912486023a981662fe32efef0f0e6150d08f5bda52e7e4548cd853b7254a47aab9ec14597d9d38d1988d21ed13c37332779acde5d8ef191e33eac9bba2c355ce56e101f9afa0b7a0cd4780c2511691eb400c1ff535d8247e35973173e4e17c41d4461f2afd15ef2d84f8cf37b7ea407f37216ab0af3da9bf12550ecdb1d825e0b55bf32e60ca027ea475a2877ba933de0857adf846c5d9397b8f8334f872d7a75448e43c17724a72838b741fecd8d43192a74fc559e757c9b71e546d922dc9029d32c2b3c01f8750335a5211ee094c87b9e249d02df771c8e7ccefa8cec9f90078912a4ccce288f426bd522b55bba2862453a26f93f48c51944d671ac3b585d4c69bb7b53afad08f85093c5434f3742138d0aac656c8a56fa71065977b501fff4c143936133ac61967d4c174dd06517eb9f4dc65da7be289facf5d96ba1526b8612239666d87a19e850fea94baa7fea268f73092d31944447ceb907bb8ad44f6935b7756392ddac6be72b245b947d00b552bf48844bad67686a54e91cd099a0cfe6b03655ad3c305fd69e56dc812900baeeb8a18ae08f15acfee614837a784603a72a8d06d75686777129d125b35254d3524d1e7c1388308b8da94032a957518eb0f6433571e8761ceffc73693e84edd49150a564f676e032804dfa44805a1e4d7c99cc9762808b092cc584d95ff3b511488e4e74efdf6e7c75d67677bff57fdfa11ca446febdb0586822ab0b9f151acb2a74d1413a736815757e1f09343289c164c7322561ff1df8082f88a29f9b44d14def3395cd419aaeafcccd437c4a55931443a4dc11f3f0dd7d24e1d9db03898eb010b656e8a1a7181119a501eba3af310a99f6deb67d70a7f2e68782dd99f7e44e7df79b297b3880a1ee811402d311958a560560f71e3cd8d211639f5d769aea2a90e841f24652bf520858f5ab7abde5b97b68936db0bc0525abefd9a2ce5f401dff1d538dbbf840ca2151fdba59f4879321f058f67768f0bec1dedddf80247457b3d91d52eaf347f74d9f384d9524810568c28415f384ddf463c0323b0b93fcda3c69fb563d7fa42974246bbefe12236d5b4f0d1a44269eb83bda9c8c94a6c1ac588000fdaad407a04be6920b4aa3350d349d1161a125014740880ab0539b21251703bac6905144040a0d1d27e02513a29c93aa7ec66e6f4e9ec241e41b0be76ce0ecf422356cc9748d81009dff0ad842df982a7ec443aaa311da80d154b367cb09eabac1ea740d2f8082c566d3755ecac8adb9ada11c19713f22add507f0cf244b7442dd4990772c966fa656635d8fc7425f895e0ad76a60c2f038e919ab14d973520db9832a77a0df01b04936de46bb6e064e6661e6aa1ae37a925177f5bf9fd796c2ee40896b4467580e356fcd1b2ad6aff5ea90e9aaa228a28d517da7f22d8e4ef044a75691584022005b1ad4980dd8bf39b750fb74f5f9b789d22e60208b06e51e815b0314702752c68cce1d591b16f60dd0e15629c9f2f50f4f35f8c66d0943b6a1dea7eec4c30fe3d6db689c2e89c092e2ee5c3a03c2cc204be268e3f06c651a8345c304a96661970411ab169ea37168b548485db11b31dd4eaaeaab74dd26524e6566ee24a00ea500106db9add6cce089abfdb1fa70db5d57b3a95df23b2b947876e47bddaab128bfb86e3aa198a3cedf0ce6afe590b5b0f5282f8e20faa538d8982025dabe9cfad97f35b87778c2d20dcb61bcfd360e026407f5f114e4dd93ef945ec8b49547b92bb05c5081a28e5d4f633ddb89e382a01fc6c2a4921ebb43be58ac24e4289c42a6f80de1e89c5bef8add733c5b1bc0b9a4bfd9d3d90550a50b1ed866a47be878afcc24a9823465b9ea8a409f24a42fabb204901106479a0cad91ff054ccdbbe194f42fbd861c82b9307eaeedb055e2273c0925e09f59163e75e45dfed29dc9c7be927c8b52143cab7f45145f63469c5a5d60894658591cec43c1d6f96e5b123843430a0e59e32a00f5fc9c382136dffbf5babc6ff1f93cf9dd9735ff57b878c8dd573ba70a0e5983abf16f918f654d0ba1d1247ecc93110e8fe604e6d36d105ed8cc5ce53f2cb698ab620f9469a3e5cb25bf6e6d413f414c5af726ae4ba5c34e377669e72d8c66c95c50029dcc59936b4108a35c570491a13f9fc7d3ab6bde10cd3ac0cd06883fa66f0b0e3eb1309c0534b812286e2a30ca540db99baca62079be871d7fc3117a96a13e99c38d137b0e369c043e6873fe31bda78a3796634e3f1ad56f0fdba069d9d07bce2ba2fd4f373ddd3ba7777bf279f1048da4d8ee2b6cfb20b8956de74735a7927f2532576d8cfd74862e8f9be24a106cf01d031ae98fb356071598ab6c18a70635c1acab879033d564cfd37a7f16c1cbaab415196b4e954584e8e6e4c06adcb4dcf6dfb4a4fdbd65fdc4c39047f85116b26e80fea14441fb33a7d8adab9475d7fab2019effb5156a792f1a11778e3c0df5deed1de7f638e00771e89768ca3ca94472d155e80af322ea9fcb4291b6ac9ec781247c6ac92759c2d51cdf50db94fb9b17412e7af36d09bf802ad3eaf8035b05602e07a2d1f89d9278cfdb269b4c4548bf15a829d6cafa41381f06caf7871a134d4c011ef3a47861d3ffd594d1a92d1f9996b7708754ce5fd1fd13617daffca7090b24b9883a6156628774219002b2906b22f47b05656ebb09c7f2e297d9c4777663cd1226961d0983b65b91a4989dec8a16ff32bcce911ae075532393f3461e401656fb0849008f3f0c8235d8955b78b72f1e55ea49376302c13b531610a3288440ca1f08ea41265981ac4ed1efe7a37122dcc3877d2f9162db0e78b0f83cd58a6c8b0d2cd5ee122af8954dc9d4e2f02a21e4d4269c0a260b07bc069b88a3f4b68673cffb0662af4c7e1d10f83cb5406f8c297d41a4beb13c132eed41b1aac20a73c0eac6ca7803dbdba57caf1543fb32c4e065766dd2ee18e6aabd3b48b78d8bd9e36e91f72aa597390e93068c48ff4625ed9f829c84725f48a924b7ccfe9abac1b70967e6d321e949e2cc983f05abb40d53f847d3f6151bfdc1d70191cb499668234118774daba04d20d4819ab484f7829e19a585faabd56e6480b947d248a33e5258f7968207ec260dba477787da8a2784a13f510fd780168d6176a2de5f85d2ec6dbc4a1052608afef69633ce3b106d5b94740e350192c0359ecd7592d550a92cdf89c6e45eb58f710fa268cd6950e2a7bcdad115174266e5d0eaf5183a752096036bf4dd6c30c869a65f3b7d9a6072c2a84c8932cb4b4bd20c1e291d9487e5d2ab79e67523aef39ab98dde584123e85e25eb605fecb0426c4f7c27a90586b4d979969f8856e802608cf2940140d3a81b0e32ea6913ee2ab55aa6d227c0cbc22f18d324d19fed1a2fed60bb914156f4c20cfa3e24c651d9b753f93c696a8becde6948f2036733ee0f7c60734074d2bbb10bd895b037bea6825ae1717710ff115ef42d5987174c8c8c50212148048a1f26755f7a63b5fd84949920613ed78f694cbaf2b966c1cc5f7f829d3a907819bc70ebcc1b229d9e81bda2712998b1040a63eba61bef03d633c5ffacc46d82aeb6c64c3183c2a47f6788b1700f05e5160e30f1e46f20d5f232f326233cb905ab7b869c599ce5e938558257bff6bcd13edabed656abfb69c99f685a236ce694a1561112b3cd197bc727ebf7e0223ac6e142377d2b4dfdea7cfa8c8e75510205f6c600bc2d8198880161cb23bab241bfbd1f5ec0a7db75f112e7494780110416ab1f4de9de107f1138fb618c90e56526fec2252eb69eca8cf7e387db425e22320abe66a1a39a843882c91cc00b5d0527be5395f0edee36165708593be25355c6800c7390ceca6519700c462dfbdc9d0e3ac371dc3b11bf742fe2cae34215f404d7361f1e159880a51991f4b49fe8f9f5cc51616c18709a477ff2101e73254e73522953458ee751e1d17a83ff3325a503cd24f90ce2728fa51956aaf5ae6d9ceb67cff1f494faf5ea0254ff239fcc18f31f5439364cedc33a275ab5d75f72eda2d5936159c727f49a2507e94dff0f3484eb56d1b010afcc512be6f1fed17addc3373da7dd190439542942ce0c6946a3f3a7cb7b77f1aaedd483e6468fc33baee2915de324ae5f27ac770141fa5a1f31345d7ef287ebee830a48199f30e9f48c4f118a34c8737b8aa85ccbb51ebe089174be188cd0737110c29adb1568f9d3467dfd79d7f06c0ef341c357eb8598b02fa3662782899ceb96cc8e5dd3c25223cae4fd964c6ed570d9027a744b8f8e55bf84cd670aca40911a28901c54972297267839a020de7ddd176ed6f51cfab5f15fa2aabbc02b65f0481deea1a248102bd48a5b939c0f7b9916b230e3cf9049564398b3da48e71fc32a34a3f5a914797bbf293ec75430455bf3359db84b718a8616866585e6ac8fc2a97329ac638aa402ba7b6f7689b0eeec0778f8d663d03082d2be85589a30c50222f7682192abd77578f1f0c531dc1ea425df77cf54cee4559e23defcdf645021758f8a0f0e079b5d594a4256f7598e6da800a4713de1f0f93c552911bd6b21c2eb190903fd5353aec67bf2a3e89c911166e126ca410e3b657ca7d8942003a14f1840c9348c0bd0222a17a40893bc452af385df4a1c8d519e33446a9fd039595a5077a4d8b2d6d0efde4e06bfd773679e74f9840d38a00e6387689baa2b8b1ef30fa6d6e6a8dd30627ce877c9996bde21b5ecb539543affb0097e7de9089ba90a4e285293c7d466cdbe60d22fcad0899c2d6f39494aa039b849bea8dbe26975604bba73ac39e00d720408662c274486e4094411ecf8ddb428aa2517aa55c23327db93b2da45ae1626e416dfd8b53f6c1233f2e1707892e2d74ae9d3f5aa0f90c3a2078530e2afb29808bc2af646b3bd9abd4abafa6f8588868f8d13d59d30374d0f093c23056adb95ef1d088ba1a006c550283ec55824ccc9a4ab08b6e862a3556684850b6d4f439a2595047abf695c08b6414f95a13358dd553fdea5e08910ed11cb40d10bc2df4eb9fa124ac3c5a183383d0d803dad33e9be5eda301697bdfcd704313ba48e51d567543f2a182031efd6915ddc07bbcc4e160707370f91cfb67e4f5081809fa25d40f9b1735dbf7c0a11a130c0d1a041e177ea127e1e59cff79f049f3e8d2419e0bff74b43965004c34b5d811420316f24ba5ae310b26a6c804e209ee1b5e3cfc79df05df48a1a69afa63f784a5bfee883a45b36e8313a30815eb11156b133082200a4d83596a67ad72856267012700138011fcc147818bdc24f204c1a12db201dac30426af915ae9c51f9a6acb69fa3f15ab7dc712e7a5f6864aee16588ec3892d7e4f5a39adde84fbfb4f9969175c9caed7ae49644107516363b365ed4b82311dd9e5380d8e544b0ce63784d148aa46156294f952a9099784851f2bd1e038a4d9e1b43d36ec5b44916f7f53a749b8d00e6ba7d8a93a5b08abcebf861376a2e27fa0f65557167b4c62a2b98dbaeee50175e4c1a5ac7d1d04cda30c83a053aad09876cdbeb32b53d38b2021f9549f5c595b6f7edf0b8a0ab540f55b36cc3c9247d9ee1b99e39160f5818a4848dbb7308ab19c8494016d5e31d3fee7504031a19d9e893a8f2e3943aefb1f62690065a283aa0e93675032ee5c454d9640355d354eee6fd7f484373baa57b07a38eed26887addac20bfc0504a4b3235d065c0d426b8675fcb2c85d6f58275d791b43e1fe44a6db031955467a6c34f3453fb8ec7f94a6c99237427197345d4f0558ac8d1a464b8542ef22d174d59fb2891bb978846a9f09c2023568a20262bb32b0f4862e0266b17bbc5784c97ab24c7568f9ccc3ae34a1073ee7276f71c341b732a6e04379dac83e9885f5fbe1948d0f55788a38df2057ee72ed5c812f5b845657f2c542eb4318b5135fd6f69ef198f996d2c467768ceb8e7c82aded676904af2fe542541599175cb5f7efce4ceb892d39cacc780b2df927f28dcbbce2ecd9ae2313015a92d382a06843545b51c3f2353c0957c6e0cbddd371fb096d29acf8c5ba2f0abba5b4b53203360f05465c04635ad815b8d68ce767d25365e58abb5b33b93a4ae4ce81c1bc7e48b5f90c5750014ff69c4251306753231728eb5c81150176dd2896566cbedd1cddc3d2b2e71076408754d8fbd4624389ed4208668cc5c47e692464412cffa51e476a0cb2f1f8a63fdb126bf942b08ac41c98426b36b528ade6d89cd521954e0875346a56a385116334fbe1bc8bae4296255223f8273ce11509f734048993f7064e6ca8a2ef8b0310e994e6e75fa287c9f4d4f1b126018e601c2c8172b9dcc22accb359f25ce939f21f8b8b948835b0cc0819c5217a8e2ad35fe43934a9f22fd518a4e9588ad2e519213a37edf0edf1154bd7bec5ba550b7b75dcb3b75c492790ad85b389d6b936463f9d0512678de208cc330b11307fffab7ac63e3fb04ed40e507a3620a38261affdcbd9427222b839aefabe1582894d991d4d48cb6ef1504f383151c320f36c70511e94cb138de2e0b2d636aa3c1a2baaf47ec415d5e8074399de3703a9896e50f0bafa7d37af4468d55d9476b93d2fc7f87d637777c17d01297c0b49ac6ddefe617f12d95e33ce6b50fa58232a19f8fc7aa2140e8ddf663ec55d496fa81e8b9decf37f66e68705c9d7380aab65162aa7c35b8e163b08450df7f488b9027c7c24ffa7ae5771332992f7e78bf736092a669a94fdb1ee5097af7b51e3384f7bb2e3258259698b184bddf4432d6fbf43c16c83ee17b159f81de4f65e36226c54da3d58468ec34521682fea6527565f3ef7b58d237cadd8423efacdafaee5874a905463aecc0ba11d9a5cece0df8592f8854ac0c4363baf81db9360f6ef7e8c3269ecb1272451cce1b04902d78a8d916536dafb4a76491d3a2f9cc2c760065a2e61f88bca38f65dc89a56b000a2a07c0312e7b7d3b8d7cefaef381db0c40bfb2dc6b28cc1f921673b015adc3f8a0ee70ae289deea377efd30bbb242cd9940aa4f27eaa92fcf0ce5e9ac9bd5c32d9c9dc10e96e8ec99eb31e77a48fd58c6131df205ca2c67328553ed0467beccab653e3533c9b4b0f8058b9810b6da3fc377c5fe282ac269d5a6f2ab7972f8a4f6f0c3166d1b109d21d47b7334b96ba66423e8e7c338e6625a366f11915587f028d64d2cfc5a8822c014bc0324e83c2ccdb3ba85dfbeac4649a29876b383ce5229465ba8374b4ebffdb6c2ee1537b0a9321316efb8e10b14d9edb1a8999405951c29d5b7599c2a9c9082f15bd39cad3ba4aee80a3272e79ef263585a709c6919c7947481917c679a6283ba761922f58400dc8e7c4bd9c33bb6abc4e4dbf59763a637b734c65b85ab52b6655d21b52f245f0ea887f371db06c358bcda27e1264e33bead1db0c9286aab1dd65ab15b3115f5b54d06058648985f189975a7aa37b93f216ed03560c6258284fde8da9aa02911197f5d02e2a8ee2973fa9756f572db7858c93abb12813b74af0bd79ca82270c1e969129affe76047924ca03ebc3473064e0ef6645c09d756d2c0df012fdee67a995cd56e98f92e7d41c49c94b3aaf8a65c349b8dfd2a179360bb896631a0dd0cdf3de6cbfa0eade76f9142a29425d6c605aa2c74c8362a8fc2bc26910c11b4403f21116ddfd8d5de334e2cb1b4defe50fdfaeda47721c4ef4f687c2af3e015405ea72fa4ce6be02e3fde959016fe8f1211a545502d72949f752010ee434bed2c20aebd93d70e887a8919505d1515667afa71cf19d3ad7a23ad98e2b6cd6bdcaeb9293e78161637a4efb3061b2fd0b32d4e93b8a2e076383df9aaae3ab2a4c8932a6fa6af046e0fe1c2c3bde677175b5047b81a53da00622cf722c7897e2cd40ef8c94077f44b1d1548425e3d7e125be646707bad2818b0eda7dc0151905b75082adcfab382a61a8b321ef95d889bee40aeee082c9a3bc53920721ec7a146f52195bedace21c975bbd1ef52a79c636bf9db853cf90e103ae41345e597a5a99b0ab053feb09ae95dd2dbb31b40ea67a5b221f094b07675676af45a770ad24c75a1cf1993b9bcfbf9dab25a8114dbde421efeccc4e20cbb53fc4ce4544458fe1d2de84dc1d1cfcb7d1810e5a78abf7593f499f1e524cb93246987dd4a57c5f0954fb1b8a63e6e74781a2e3132fb2dcdb2807e71f1f8e3e9432c3b963645d552d31021b0b6fb18a3cb440260d7e6a330502b0047be4edbf8874f008be2dd8f68b9d2f63b5f339239c1ad981f162ee88c5678723ea3351b7b444c9ec4c0da662a9f2dba063986de1d90c2b6be215dbbea2cfe95510bfdf23cbf79501fff8207a8b1059f56a09b3f760e9593044aa2fe5f320e1ff0d512830a1d0584c53e666601f03aee8a21bd23e4bb3cdd6969e8f4cc36d12b4d864f27887343bbf657579dac85768c7df7d2ec7138ff155ac744bd35601ff71c19bcedc3b5cbbb6aa206b23ccae0ae4f7bba79102433b6bbde77fa6aab911a3ff64cc8d7d46293b30b8668cc41c6d5fae20cfc7aa06e2c30c71516178c2a801d41845dc00a1783d13f15fe37f8e4ca1435ac26f4d77ea5a183bb99a8bdb915dac554ab12a65ff50d4c804d49aefd784e8158fcafebe77fd9af59d89858ade7627eaee6847df84cf27076cd32fc59a10dd135e723f210359ca6f06e0f2d1a7df4d8466b90b66203aa781e888cf091704440e411d934e5ba7c956de0d5c518c647e24c74e4f197311b24f82be5e672313c4f2e1d81d6245f3a08ff09829149f7340021bd6962062792ad6acc449f326c7faa09ca90afe94168dd6c8275578bbb95d849ff8e4ad27931c1707232df3e1fee3a787ca9e05190a9ce5058f0e7eee4e3df8d34155575436c0685c13250832fa09acb88e5ef4544f1dd0785bbfa339cf56f805751d595247482b7d16fbde57c7b50e6bc9c580ee9003418b4f3ee926226dc3499260cc615424a0b38381dbe2e509f228ba93363f2451f08fd845cb351d954be18e2b8edd23809fae4a32d0a0fb917dcb09405a5520eb1cc3681fccb32d8f24dbd707518331fed52b807e461b1e871391e4791fb2134427defc9c5d7140b79f2787d6ceda549c9eb151f3621d8d356d1ed69383fea757a3cb5327aee377592343380d6ec22a2e7fc8de2db51130f7c27c786f1d086c209696c00391b0a0ee8cd5eaef31acdd8f5f9371c122bea43f9fa744dc04daa21a4f822e2c92d2c3f03ef492f6876a9d3e0743739b5150e1c10dc75787729e3a271bd7f3b024615f8faf241d0bce845d1e43f064d7712c576ed76086573090d9b102dcb43e70e466f825fc93cc66bef24dff57564539e85d56f8537d6619e1f5c5aa78d2a3de0889d1d4ee8dbcb5729b62026c1d685413749b3c65231df524a722925684aacd954b79f334172c8fadace0cf35fb8a5a6d1b02e1d685f776eef87690c0873a3da713e333957bdf50077671c476d7f68de4171f1d6cbcee2cc2575d4299c4109eff02bdd7d1fc149afcc73551ddc170a669e52c6ccd241c7550da322215d075c7f49415b01fc12892170502abbf39b07059d7d0af3a3c6db0fbe4bdc0eb557cb62becd31323fecf67e66a9f0c28e5c933783d9e65b9363a40f95f30c0a714e467db497d142a5ded22f29482bf41c055834ae0482debcec88b00ce93c0bc42dcd138ee3b2348bdab233b47fee2d49262724e4372ae6f6921b82aa4699a1f186aea5401226303ea4264897c2a3101337e773bca7abf95a2cfa569714303b6d163612a75ff8ce0c41b6815e27ded06393deca85201fc24b6449eedb6918d382d77e22eb496fcac13625c5df2c69c492a0524f2e811405dfb6f3699dc30f6b6296a47840b1fc9eb722f22ec87962f476957d80245e4c1f08832238d0993b696c9e881168097e807f5a68f6013535ca3368ec95332ab22d39365980053bcd74029f1856f06c5c7d0b74326d82b7cc420bc947d934045efca53ae272b995597f5d7c918798fbc6a3ffe57b04f094b69ecdad6883746dad7b7665514fd18e02608ead351b9697e8d6b10626f2fa19ee786a664a356aa5705e6808a6ed7c44aa2ba5a362919f5d0b81f8166c1903663da4449a125954fde98b29f86ec196bf0cd5089916127e6c04c9c28313fb33fc22c4b032aec69f9d4398df0ce38927505ef3d803ab975ab05d25966a582188c1db302ee34513bc0fecf91a4ae6754ac86000ae5c83b0ae56207d87a14741db9d08020072a7eec157faa34eb0043a9903a86848f20ecda90262e6fc823d2e447c67877728fb4c3677570a9f5f1d4dddf64e40517ee4edc77daff4a51f4bab69df5c8f57f8bd9504bac5bc552af8908f1f6ff9bfeb84958c0ea2190a34f810f1bd4238a124734fe8adaa1a868d0ea7cff7fa903257e75eeb646591fb79b55bade50484e306568c1a240c90d5e253b3e477e2f84dcc1a56ff06db8d1384b079cebd2d310eac6fe378934260888f2b107f7d0db6ffbc8042be373826692b408392546e44e17e20b32e9841f6469af59a3ab6fa71cd113eabd837af9bc2a0de8f6d810851f12108ad4ec874d14282fedd24b5d43d1808ee78be276c60b18873336daf142122b162b6e9593732a0416757822f52bc1c13d53afea23ec84cc7f98d24e4b96da880feac8f4a7ba28e941a7c348688f39403a4fc3373cf395c9bb3d93ffdacf8c19094274a137a7e011257d9749e5147082a8e6bc8eddcdf621aa6a39dcca77e066fb4e107ac5968d22ba0ce0d42e817f938edb2f9268b98c63015490b10e733210a917ad9df27796746ff301ad9ccc878f61a5f1ff4082b5364dacd57b4a278670e1b5450b5e57b7a39be81f8d6737d3789e61aaff20bfc7f2713fd0c7b2231e4f3fb0176af85d65ff99ff9198c36091f48e86503681e3e6686fd5053231e111e63633ad0ef4f1c1661a6d0ea02b7286cc7e74ec951d1c9822c38576feb73bc4b30cbb7686773e01ec64110abdb362f88531a825ba172953bfee2233bcdaf2f74c6350265bb629b6f9e2c5777c3c4a91fdf3c81e434857568033d463d26b5b7900c3241bee44fe90832f51feb470deca2f56e03212a99465399f04e6bf05bd66c31f9e8e8b1f0f5f95c7204570b2439d69853583c4efb15de52ad3bf00d358bcbb434aa7ae1700dcd15b20b17464817ec11715050e0fa192ffe9c29a673059f4a1a200ab4dabd17562d492338b5dfad41d45e4f0ad5f845b7da9642227c070c5a8d0362ab0590aad628cc3403c233cd82e0deef7b1385257a7c28cc9f105c50c059eab113d4e536936a6b724143ff74a605f68a66d013c35c9b201838a4cde929dfe4805cd534b91a6289eaedf7edc6f158eba3f00d0dd5be6fb2f7a72e294dbf66d826d00672e19b434e7588a05e4dd1f1961c3929ee6944137260ec469b52d93f4d031232f60a48ef3a5776cba4e83772f8a59292292c647e18b9b2d64feb7925555d45cb2733a237311c54dc8c4d93e0430beec90da37b0fbd5934698359f478056d9c102c1cd06d7b1e7557244c6d9cdac5874610e94d4786e106de12c07f09e610f33e3946e68095e01068694c26c17ef609ab92d769a76ce6ca5361fe2f0769c6e36f28441b14e2bc662ac65b7e7062916057a016722204cd439fbc84b434f3724d73bdddfa5df007990e2149cca79b6a4c4dd5d73fb902de1c201bec1ddcfa48d561bbfbd71a1e26d9a6dd6187c84c452c59c5d8928b2fd2d026dea2c6fa401fa9923a7d41fea34d6402c020666fd68c51c0673406f4873d183de522fe7e6780559e03099586895a15416e3991188318927f19c4d537eacc86a758ea38aa6967a281dcb988c08e169849251f3b801707443120d1e4f22d95db7ab649355b3226f5dd236d3e1410c009e372a150d44fd345b599953c7f0046c33773f708eca480704703ad49f10eeddd21fcb81e25df78cce251090053c3ff1887c18291baf5ca75383127d6df6f9150c3af851018044f70651afade7156268cfffefa04e5cf119347bcebe5d969f127dd3d92f4bef310e6fd303dc7d36f34df7f6faf92b1e0f17f260bae5619f43cb2f866b75291de5e4aeaa5d1dd3df4069078549181ec44028d8d9e63e167c1d1034e5ad03985fb77e2288d7b9c98d36058be555b44584121cb3f78a7cb2c5373e0f5ddd782575fb3285edaf32fc0917e8d33c546308d9377f3f8753a77225eae391ada20852f0a3cfb2ca73660a6d187000b4fd48c00fa9b18ebf331eb961537a45a4266c7034f2f0d4e1d0716fb6eae20eae29eefa47267fea521a1a9dc343a3736c974c2fadafa81e36c54e7d2a4c66702414b36cba7bde6a66e27becf151bf0f894f20b2294446de267e69887952ad1d51e730a7b34f43cbd500ba57ffef71ff97e60a6d936811f58bdfff337048944b69d0873eb7b33246fe5bd3fe197ca6e4cbf48ef25455334f46144bf3446e9652d215a3ec622de23de6b6d9d5bd812af595d4b39ea43a1fcdb64ca27c021667e3e2ab7f2c546f9904b41522ce78a6757439bfbe2574583ef4f9269677a7728ddc5cb1531ebd298dc9ff760780b2f828d7f70922a8391cac95e1aef94d78841e399dace373cb626daaa764a1289380a602e86af0374779156182ce09d8d50b94a41321f9a0b1ea6df1e4735b26692b79b259c58ec659c854331ba3c5496a7ac28a95df1f98940311de38732aaeb35225c8984f2ba78eb188478ca9e0a0ff442c65e69a090f981b26bea3da9ae1269528eb014d47478a1ed4dc7b47fd3ae6e7c6be1188eab7f2346373db42774d499f28a21252d6bf5a3847086cf69c457bd912e6cf5f5fa3228ef4a5db2eb0e57e5ec51e326c9f5a6821be0278f61e57949ed05a81254ac86e73cc6e519c5a55f326d9fb3a2c882545c87071a24538203f735f225fb08ec091d56cfa08d82e77e11afa43232e89dca85d8eb6e962b181f95ce119fdf652a1ec3244186d4ad8480b29c30a78a558dd3599b6627146b34042724941fcc76e01e82e68f65cacf4c1bec14153e3b61b25527560382a3120a0df2642451553fdc333282b6fca8fc14b975e4045216b15aab3cca526f9c6250a86d1c6a8a9adb47d8b9fd903fcdb1203248b3d6ffe67db8611b4b420f152a7772b7b5f7f5c4d8bf47ebe64c9630a8436fd1844373d40730a99c17529e28c4a1eaddac5934f2c24dc90bbdd59e787a70637fcc5c091ab5b5ff1a34dea9afe02ea18c2fcdc7c0444be15a847fdb8ef500ad66c66c75f218d20a9673cca04f2082895d43d0a9e43806f7dd5816e5d6c460e9533fd36f16145981d3198b527b2aa2085c81eef3944270b74cdb94dffb0b86e735cb05aae1992a1b56e74028dbdc6f7747538ab7f0dd7ac765917bcdf0c3a2210bc3ea985806780ea0610a8732bb06759e246b767e1f82ca653df68a75b12a29fb3dfc5225211d5127e46625e0b31a04472d987ac224cf6986f8d283819f8771e9abb6e6d33ac1ba7ff942a91deb02c349dc148a0bb910100f25a1cdbc089ad3665722d4d2a3c31823694eea0fec1682016f9ac3455ba864a6137de50b045382695d072031d43d7468e5d5aecd8bd69c123d1731fbc5952ffc5f35cc4dd818dcb2cfcb8de556051049726ecf047d203587ee06004fa537317de0c2083b228a48b4c308419db31ff8d234ac479e59bec081e11a3e186f24cfc0176da2b46fa8bb5bf9636be1effd7e297f29122fb3e84c9ab0c18ada5febff8fbb079c61a69868714d5deda927ed959ca1a4f814f268fa6139978a586b004a7d58d4b9bc82ea2ded72a1292ec616ddd67fc7f057edf103189594679da2b98ac5b76702cb75e6b1d8147ec71b3b71c3b494963fa28a4877f484779ffe26ee7d69c4cbd001c7fc76c5e2c066ce4996f8808a1e07b2a9ccf34eadc87c4b65ecc8626ec1a413821a192abf030f2ee2c33e8999bae942e523e8f44ed136a95a87991026f1b2119621ea3469b169b0ebc4feb28b45095da7f2a1f83934889f3fddeab94ca5a91d962132f2cb717f279de932f61bf286037b49e2df9bc3bb792be7a26ce69dd4829f3e10cec0a9e98ed3143d084f308b92c0997fddfc60cb3e412a758e300fa7984b471b006a1aafbb18d0a6b2c0420e83e20e8a9421cf2cfd51fed2d06da59aefac3f54891689a09c76ab44f5d05e38d44984f529e777954cffaf6b8decbfd0a7f274b12c8fc6fbbde693e8b6c2838904c8ac0aa65d5a129a1637d7af9517df57184221c103ffb37d9a492ca74857423bec4dd850186fa4e07e35bc7a9281a933c8f473b352c619c556c423ea89798a65a4c936d876ae020165695f2b21b8d853fa375dfffa284da954ad0e44bfc291c815607aaccfbfda189352a948c81f955214e81599dc54f9534d044f1e69865913075730756e80c28dd9f5cafaba036bf8d00d38bfb6772089f5203c35e4d6e32fa9d97e5b917b4ae86119e83b8a022a6d817bff9904640839159b3b2a9c552f05f3cc9c239c0d82239c3264c4a24138b0b97b956d777a8f5647ee7a2ab7d4009aa86c462cb083ab8c525ffcfc2faa29c10ccf6b4e9db38b23b6fcdf21c2b958520bec08f4f4e839128e7c69be4b9d82bd9d98e8247398004ee88b7aa82c6aa1885f913f0479dcf3f8469389ec532d4f2dfa94c7b54b2984c538ecb909e6e5c66f658b43ee85e80fec614f12d2d16bb742144434a5ada97c507e51371d84ee2b1cd1353666c8471601e58e940e426e8057ce415c82abb5ce3046202cffdb5ea63e0df0736fb8598b7ca7cc3427e7d9b59150fc7b6edb91ecbfc1d9bbbc5b4730714a70f9fd2bfaee42dbea249841a521c6a1885e3fd3fb21520010e5cbad8e72422dc6229c0115d87bdb004042f59c2303703374db66a6ba868daa0784d49cc2570f7dacfb33d51546d5195f1863f17c66fb9e17c7fd8de1089da9991cf4116f25a5e04ff18313f018f28cf58ebc567d81dff42edf48be4832b3fb839bcda6b21143a311c84d542a414fd3240a5550b2668bc38aba9e8f9821b1cd6cf46fa618dfe7540ced6e34bf6b9abc84f36ec925c75d6b91c35ae11a59a2b72724a18b524122c2b900415008edd19b9b378ed7b5e465739eae364b4a37bb16a71961afc2a5ca78d3d21afb72ab99e9389024ceb63f1f12df5156d7e805428f9e509c494c982084fd4cd7bd2a96518648688723726595f9287abaf671aaf18d7110cec6770bfefefde2b75e786824670dcae7aae0aafb5cea570e61a3e5933db94d74dcf0e7534b57872bbc9b32e61ba1f1242177d08218997f12a7885a0656b3aee7f2b678f663e7e2928aac8e627835e1a3d296905896ffe61f1a93bedd12cee8609851faa451d419260b29569ffffd06cac05a240685bd73675b0e5eaf57723db22ed282832dfb4ce8b0af978943f95c6e31724c6a2ac30a027e7dfe80333af0c66886886934d2d9ec49680c56afc4976b50d886f733932db8dc70edb30e1799d19b3c9763727bf698de77f58a948f05bacd98445dec83c585fbcb5cf4b1d75c158e9c410eff4366c67ed4a086864ca89ffb5a2a3382f450a6601139411c2328a71c3fa2d1a2a1800f9e2bca4bdea6e0cefb4074a2801c381ef36b72a3b2baf0e4ae65b234e7561155117ffe6934193d70f60e36404697ff7d588250b41131374aaaa6ff168fb6536e0346407dc331cf77dd5f5c9fd58553e4e9b8f967d9c8aa09e16248ae65cc490dcdfe2dcf8584fbe5f3e62078d0d6bf8c265c06107903eda431ccf11d2b0076cd51d437951ebb135b38b60623ef14eba31bb2e8886d0f19bdbad8be1d49df6e59abead0785e25c55c2ba6370f038c51e2d3624ff508d9538617d2501e7abd2ef404e8c26a56bb148f0198197e20177708335efccaff5f01600ae80030cb0a71652e96e4f1a09584a561300a33beb03ed8be30ea9f7313d1d2004af0eb5889f019eeb0582eb5b903af85e8e6fd060b6e1dd97a9456353605abef002fbc94d13415ad1ea276f2397fa1730834ebee7a31d31a4c1c347d394cd967ee25c3a6205574856d04f7325b951cf915729abb763ed9bee1db6153f91f5307c88a3c9c85b16b5c244cec38d3a24bc2788de34cd3cecf0b8dfc3e09093e6663de88dbae46489d9c5c2bfd1f01e56bdfa86968b59eb249aab0428f9c8fca47afe83ff5c31a6d20ebe7ecf06f23fcebf9d5c3313b78ab9f7453d4dc7aff30b653dde2948d0b431ee41829712584196292919ac90656fc45451d6d43ae19f4d28ea64c15c0cbea6cb7542c21fcb35b1f1cdb244801e5daa4cc7513d5f3e3a186e4c2ad7b3bebe319672bfabfaacad4701a44588a3c526a49a304aef2a477a08b21174db2d0fc880f143f4e7617abf1f62a75d7de5ab0f04245768322f298d32b28a93db42c7ca20b652b79ff1713fc850beb36f98c84e2c5b71f4fa661ee296197b35dd04f209d9df6f4d9b5c978a712aa98a5388981e91ff024cb697f307e0c19e0ca13e9ffb376ab0075a38a2ce194a1947c0b433e8879d57d3719f1ef60d7f299c9d07a3f206076707a13e520034c08baaaa9ed03368da5b6e51360c57ba9d37d914aad5485211392f7d9264559d87829256bed116900d82d0c379f0e4d1253c68e6fcf2d41ae7cddab8b79e5bd1926d3512cef7bc637034072d77a8631af39caf1e6c9f64b45001de473b6459e0ee3662ec8d23540c223bcbdc571cbcb967d79424f3cf29eb3de6b80ef067c876d06f3e06de1dadf16e5661db3c4b3ae6d48e35b2ff30bf0b61a71ba45e5d8e8f0d9823c88e4d36f7301f41593b6890576be79c211253ef375033eb51f4dc1e9b7861e3e04abb16a57d8feeef0e509dc46d9f0f54979d5bd965a62a2d91f90ea773ac3a6e2dde60d30296681673d12ba6bf2448a8b439cf279319888e989be367c15daa10e958153d271eb96a8213751fee59522e656fdfc97ef113b79a9ca27f77dbc8c3dc56b0f7321bae0ddab66be4fa8a3011737a676480f155e64f4bb335678fb14d4d197d2246c02d004875d41821bcaf0ae1f3f333c561b329713a4e54dedffe0ad6e702bad334b52bade03447991e6f2c6085efb6f3562222cc9d67d4e5816e813b2cac2f81d609a52d4f9c577adc904c08cb1668ca8200145d02e1b3cd6c105c7ee74654816cee74ef7793d9b1198875393eab3ddc1bf6c429a0b74f3ca8e225812732270d0d24526bca5879b931b6aac1336328f87bc54cc61991ebf233caadd1d407c05d8455dbd12ed3a63fac92525437e4dc0f43b46bb01c5e308f3fde492952f387166fbadf11ca8729ca52ecd8ef48f5901cc20a84868fb71800686d7f25eba105611cfe7591f478e847f51cee06d4bc629d6ee247ccd12d23462dd963673735427501b0c079a8d580b04c73c9dae1f822d1a01865dea27aea4b787d38749039cdb0d1626118b9a944f45727d8f7e5be3ddd21add3bc70ff1e6e42a17de5723ceb2325c2f6278b212d68e4e1be71b5e291db68ce7dd7137f7b23df260eb987550ab193451161b2b52c2231425df9345abdbe2da1f545fe78ad804358074e5cdacb17f2600a7ebf081d546cfdbb84af8d436cdc3edbc594651356b7ffd54ba9010f8b6e2b6da9b4ce9741c4c226e6e8af8bb611ff7573611360ce5df2750042038d015c406f9961bbc7b7fbffe3b28a66eca894d031a8456a852bca1757fea17398139d143483de76414c8f38f1ca1ef47f18f6c15c2e1b9da46d4842cdefd349ec371079e7f4cc90f09856fb671ff1efc328b17413416b26e3915f73290e843af7970091ec0ccc53f2470e7ebc0676258a3636160b5060f565a6302ef8bb6364352463654d4e1363aac70ba3ef814625fbf58a1dc0e4f15157c98351ce65c02eccf2cfaae4dd36aeea2b0d2e5183d61de938e1b793ec094e366079db939fc9da9db9cd4a0cec0daff4b354a47aab4fcc1fdc3ba9889024b5295c4559f931bea143c842cea85c91ed749f647791f3964d28937b32db8609fef8f5bff309c7b6e2821cc5e5be862ab6811205b81a959454faaaa64f760d68a80c8280bb840793234aa118f06231d6f1fc67e73c5a5deda0f5b496943e8db8ba9fff4b586d00c4b1f9177b0e28b5b0e7b8f7845295a294c84266b133120465cc2a9271be8d4b6ca1328ed5e99e5ddba83ff91774d53d851fcb879d047787bc90bd876c23f0c1e4193e27b6577fe5fb59a417a31862ee656410d7175d87f16f467821e3fc5c99986779c9f6024e2708ec1825aa86437a3a6ed5ca79b04672b63efb925d481be9727e2aee519fc2c5b0b53642bd4d0eae60883e29add01d644c5c08f8d6926209540ae80e68250d446ec162d5524ed86f9fa36dbe7c78610205daaf38a84997dd5f4ea9189f21599bd2f689e9117a8c71e735088ca0bd2a6995414ac10b42866d2df1be216253f9b2f853ddee8b5c5cdc66e43de871af1b3c76786f7a3906fef7cf8260260daab47e2a253588dd3b89ca894979bb1e47903a6f471b72ccc84eb7a58f81df09467d39eda1f5a943288a581bc342f30be3a407a05e15a028be0cde694efe18d6f9bd68c694af6062beccd746bb298b2f12c508bffc82d971f63eb1fd4c529709fe83a73c7d9ba580c8250e02a5cc017a826f00f0991ac2064721d27c4d204151daf0a92422b0f2b5e3ca387b8dd20146d97e098b4efcc8de4c256f8dd5345cd624955d1e7a4a63c7593c7e3f024ea49ccbb5bf0638128405446fde5569f40c5e16b204e788001900ede67a262275320435699a7d2e598d02f3049180246a9febe1804d79fce69324705eb2751faece7df614a62a20cd44bc10172c7981eec10bfa2de53f00779519bc8656f0cbc39559b4c8ddedc1f84f8021f2c18f0518a4df1432fc05c9501ab177ca0983c0ce5007fa08f446eb6f40c4239435bf8ebba9aa72ba0dc33567cc1ebf7bef5b2fb0851d2bff6f93ba3c88e7a91022b4338756ac656ee12bc7328dae795066067011798dbdd5b477a95ed2931ec6ddeb1d88415b0776d3931e2cca8844818e110e0e3df69b163d9f82db1a57cd7b7225ed92ab077a3eb517c1575c1b36e078be40436b3c37b685657652f8dd868ff645e41e8c49ccd8e841b9487891945774ada650c4c122cc416d1a70367549c2ea51d8738c29b4a0c5235a336a87735c22a49806f9f3637fd30ac8f43be05af4cdc13f48e234b2c3609bb1474797ebb4b90d7b52636ce2013704756cae0872e982bbbf1e6c496fd45a70324e7a536de8b12dcf69c27186671b9bbfb9104bff183d7a53d3ef639cb887d24a81c3ced9801343cda74fc32b16d7b7e31d1c001df07e7635e0e71888c990271629eaf9607d8abb2f884cadcf7e627c7657bbf19e0a150d6b11f3c5fc89eb555a284c630e8ca87113739c026ef4443cfa20e96e65105e6933c0de214154f07ec8c47c68a07bfa8a25be793b847dfccae6028ed7e48abfb7f0c129d9a5dc32d33a72cbaaac83c44ce081c6eea5dc8f16a409c677a40be402f8efb3752373caced053c6f702b828bda222ca412b6fd2a41311714532799d7a6a75a74e30e4e16540659249ebca4268dae77eca052da4154b506ab766f42fbe37f699976f84db89f4f2f6bed98325c1a0b6e326dd4e423ad075043c5988894c6e44d61025ff6414ea9d9d1e22dd46c859295075ded1cb73c652769cc95c1080a8d4d0b5956ea93e86e49fc727ddf4c51a7a63f7f02469a67db107174ca9d4b535893c5b6c1ea1a0d72e4c6e554e5597e5164ea2a407b07733f67fd31772c20d111f5657fdd2b88aa1eec6c0f36aa1f4d359cee2e607bfd9fe8fbac178285eae63a8c5bb156f489e3bde05be017d26a2f311dcc614763324aed7df65c804252dc0270907a30b09612aeb973449cea4095980fc28d3d5d648a365774b61f2ff130c0c35aec1f4f19213b0c7e332843967224af96ab7c846f0de31efa9baa5282d36646c0b637cab9e7b680221b69ff08a22a6f799900670d007587d1530ae5e74ffd04f081af08a508af87e193d0191040cac65063816c875e13e47627ed8b9c58f99e405bf2151715275dbf0b99baffb2e201f54d61d12d8fddc4a96456e8f646de13d3799e36019dd50e9673c53094a89d1c0094574723d72fae41d66ca743ef904a0998900cea4c80f7d398e685b0fcfaabd975182f0c5f41ffd4fc19b8ba44d92f93b66055d164457615b9b5cc9eaf7afe61e70a2d32c9331ea26f490228d32681880d7203f72b3e4a8de0db1fa8f38381b2919749d7cd272b34209cb5695a2f02b6f3dbb8268a4abdae39ab09631e97b0f290b5e380ec2720a8f23fb64a7b0d200f3ce4bc413925d7d1ed0fe9cb58eb7fca2730ed0840174e4ccf10dd8d25d77abecb3273344282f718051bdfa97390b834fb60defdadf09717dfde7eb4768d9b77248ac941412c3478704ae496de800a63c112e1990e7c67b6d87039ffe5fe1c0f8c92986e989a1292d2429530b42f179e491123f174e60c85080c735d60b524696b09625a1253a582687bb3a48c03206de3807c2fc90fa941c6494d2ad27dd2fff6f9ca36361f869dcce99bcdd95231e0d0553220840bd5996772ad5b8f60b931df7c49163f74fb9da56ccef5c917582fd53ed3f2993497cec18243487bd476a6bafac25487c47394e7089987143fe51a7a71320614f1c4bb2bf6fad6a2c0d5212684285ff47adf13b475c8ecea17adf6e49649f3ec3d084710458fc04c603f47d5847330f0126a39797fea0e4c1395f9d589a1a0e38f9d4927fcd188fcb88310f973147ca33fc3f2bbaf3c463b9cf1814aeef44f215fbdda3239c3087359d40ca59acccddf5c8b0cfb601696ce8886baf12279b25d72ad4f69777567af7d78ea39d545f096010d5c7e0935e64d1725711ca1734e066c6981be5c8d7add171af0b7c20b7587510a0b35461a35a5838b72364d64eb292f3b3b9837854a02f6a70fec6b1c69c161b6e1846b8e1e1c22527b9795e48c43c25a96eebe801696634af145835b57131d7509111c6f5b7e9d2fae53a0fe6ae130c6c7006a6281bcf08258242daa1a39fe00781c9e9d8af6b25bcea2783ee244091beeab89f11d8553d7a9baee4ac2d445b49dc0cd1e66916eab5aa1174fe537689cd05553e23dbdee8a16073d95991b1e6b2304bae81025e559a81eef5ef5a764f0c61202088af7255f298ad865ea0b7d9f050ef54c73ffd3a327da882c54bd439f07f7fba039797b12010584b424a83caf77dd479520734faa83c40f536531436e8ef8ad7ff75b2295e4218bf2f4241c099597cd309481c12e658002cee6b6bff60eb339bbbd13d029e588ebfd1ab5d88a5c0a121edbd2cbb588a35b351a5ff2bd3300d2f3266f43e3835961ddfe3b6c9d3be999c7c57293db9c1007bd6e87c461ef79e55addcce05f0169e7ab28b917e41580372fd44a0e98cfe2febbbb20a5a9dadb55ac9fccf653aba9b3e04aab9045dfea666dbd6f979ab609b33debfcbe4c2bfd5f358b58f642035ff0d0f106f67486b4905335d3f8153b3e92a36c5fd7f9c58ded664a3028199e3f3f55387f37d1fd0191367d0a9c566352a46ea8c058171479a19ab776c68927e1912bc7cd0ee0f28fb21315a47207e0e27497f4369ca325fef4cda78c1e06f27488bc322592ade4de854d3e42033b95bfa0b225aac6bd9a6b2640ed2374cb31ff8f63ce566f50fa1fc6ccc48b8e292032f9a2f5a6c63ba644546c16f32f54f4f190f6559883bbc419f3d9e76230a12b51d4f09db5d15f05283ddc3cb6fbfcbac918d91949473d5d93d8bf4d44b18d8dd67e3e22a846909134d36f9894a4c4b1584a8fa1d0efced3f8dd775d71e502c4f5a827faf7400049968752f83005d64aa248d5e6370274ef8358377dd74e486b117bdb65aed4229aedfb8d7d9b15085a465e23332fa17f7fa8001b96ee25af6cccb9cb902060060f3a1e9a81ea33997633b393c4cb395e6957758aeb9345d0de0d430ee1db33e2a0d516942e9524020f2fd4bb7f144ebdef3e526f0e7756912b2a3c3be05317745be499b288b0b8086e0ce3bb47a8a836d850e2090d4ef8d2c0360dd3dc1c3b71a5d92f39cd809582b5b6a01461b987de98103dc2b2aecd913c24f87bc9c7c3271e8c74a277640d7da3b5e3d87f1a53809675ba20ec5dcaf2e94a5c50579711f61201b34426a5da891d94a035accc117bf99b0d15e6ee6595ef5a443b3b2777acd463ab7a1b1009a2ca7c8fed35d14d4a519d9c93ac000a40448ff4cc03032387b37242dd13708ef08f3d111fba2dd128c4ecedff6aa5ee536e428f6bbfee095a29b4de5dd515bf32c83ad42bdb32af9b114f34c54fd28b1f67d2693b16d4b995240fc6ef60b5f2efe17048d57df305a02d55651560eb0a6ecb983daba65a3a01df3b5ef2e620d4310049fbe14d71457f19d1ed35aea39d5789303fdd798ea0940cff5c6fb8f43d8d90ed2c7686861d024faed3cadad44a8d02e687034df9c14919cde61f6d51dfdbe5fee5dceec4143ba8d1ca888e8bd373fd054c960035ec51092d8728050974c23a1d85d4b5d506cdc288490192ebac06cad10d5ded32cad8d2cc998cd25317d4e4b87088e9de4554e57a8d70c0c6b0fc1da49e04129fef5f1d030204a541ca375859d20b52da9facb49fab7db63120d17c1db9e0a549a32db27e2caf20e0bd1c09e3b64b21f9bbd6989ba27ef4f225da5def001d799b7a7906d966cbdf4cc30ed8a59456eb141e2a62c9705add5db1a7f0624783e821ab724d6360f18049e4111c70366e28c36dcb63c34016cb7418d4e883f855adefcbf863f53ce367d0d4115416cf598b3b19c614ec23efed4e0c6a59852ddf7e798f30da07ecd123f08bd983532e6ec954defb3c09ec5a05aef1e5c52ed4cbd23dccc4a24dac83041a9549def2f057b173571bff9f37a12571660794bb9462b526ab87f2868002cf4e83f46b5a274f4d8c18948c504731a24778ac4206e37a641f35d778100d8ed5caaced60a6f18d28ce539b00fa392abf3678fff0c5ccab224fa20031514783ad5b9e96ba8c81088463f12863dac067fdf3a0fbd3630834bbe54e32bb3eda5c3c4b70fa391d09f53d62924ec0a50f75cd3c4737c47a22723f0d8994e51ad212f455452fbc9693a72f14a547af3806e9fbff59eeb441742efbd76c23f28c3dc445e5cb0e847a6e0b1e205e2c3ad13d958c65363bcfecadbec2d4a0cc600a39e4129a25cce4228ef2bbbb5e45ac2cf57bb67649d1583c19d765ada0f9c0806294d4183b5f7f41260d26804a8317345c9772f28b82c507928d1693799abb39d3be05072ce10e9484541cc9b100fc9e27bba04541e55d848116c49c433b9cb2d8c54e6af60f16c60deec03193e5c4d992e483df66c2027198b32ec22a7ec305f3190e5585e2744ddc2113cf3ce13af4233084c80ad4bc940c9a8b1da468de3379684c2e24f5029c7feb12405183d9a35bdacd194fd9851e7a4d341b538f72aa6a6f2f95f8ecafbd1e9129fc791b1f88ba7d7e93831eb9d9123f5858124719c1c59eba6f2f041124d9ac72dee6a7052a26ed19ea0aaf18bb9a40afc669738f9a8cecab1af6525084b8f33e36eb38a08d3133aa70ee5fdd683eeb002c21976dd22752bc359c7fca239c16570bab5525eddfdc91e29cab30cd45094f0eab3ec68eb8de3284afc3a76996706d4ebbdf0f5a7b7fa7d07b1cc7aad77fb28ea27176ebb7575a08de3062ac2f28adaa078d025ac92ce6c3f11dcce6eea8d2557b5a9f343309121bc8cf370b282e10e978b5653c5139ea201f87b76f4293a787b34355e427f012682f06eb4ad21fe34b6838de405a5f1db187a25282740a9c3919a84a474870faed8a9c1cc66021523489054d7f0308cbfc99c8ac1f98cdddb84f0f4a4ddd57584f044bf260e641905326f76c64c8e6be7e5e03d4fc599d3c636d3bb8550f8eed9f3a93ac77fb515389e2d5f00d776b67c3b681a00d4faa8e66106122f1eda86fb8f643ee176d6141508b87ca96d28ce9165f12cd36058a40639350d254c12355a17c7eb69c1a398df49546c1b862dd29d7f3916b90fb4680349fc86309fb99c9082fb29b550465f7caf7093e8acb3bb0f744abe331bf0cf0951717d1d761bad67bbc8b504413affcae160edabc5cab442ccea4008a974b655c7931dd79a8e64bed224bef26a6be52d216dbdd61ecc305ab971d7953bdd050eab0421af0d86a1acea4d6425b97a952f01ca86c2f79a3bc2f23d8775418ef55a5c8b83d4a732ec41ecf8869ff9601a223131ccedcfc9b9789eda48974e2707b3eef1b49c197a0b16c2a51b5bbd86c3ac186214d3c33e1a8d44c136e408b506998889e3bec08b0e890fcf7afa9473aff6118aea3b047858aec8e22fb4607d395e24d397ce1338b565538cec073c05f5dde1ced918755c7f32b0b65ffc7b01a5264866eede8ca900997cfb4f5d5891a405ddd56b97020a598f78d7dc6f9957be880ce34de3ed0ef32b0bc988d6c50a0a4d64bedb176933f04d78373159c3197c06b139862a6881833072a7cce09c894f89a0b16179288c5b380ec8514e93321bca37ee538dc9df521a552ebec3067380387e054033a69b6895d8c8e4760cb4d3ce03b1c1fbed4b22638b8083baffbad9f175558f08df9cf3a770636a4e10d8858c18320fea3bacf67879dca9da8ef9e95969718f3fccce7d4b414b776b37b8ba3c61f5eff298d4e4caa6f8b175ca9f83922084906e49200ab48af94282744aa36c6bd26d57e761e736d2809d2ff444514dbb05dfb5fcce8dfd85376f039d248d25d61ef51e577fb9d2a0f39d331e7020bc384d57ba8f411d6b95307ee8735189c4318a1d4edd1807a84e683e7f36be68e3281c5c70f117f08332a9d3374444dc686ca7e6251ddf281bd5ea0feb15f1442231fcbc7714ccb11b6514b6cf71f1132a6063e0aa009bdbae9eeee6c288341b3b70820daabf46f0d4925225f2ccd8942d2d757b66ea582e886d77c6a729bbfa1b89ec64603b1a0a17a7d961af685565e0fe75ba396c6692f8a34daaa52cd719bef16af88be1cb1d3bf027f86a6838faae0c3d10bbd1975e9fc5e1f61a3efea396b84cb15668d028b95a886905ab39251d962b534cff0cdff031cdc913413b50285cbc99a8664a926d744433df308e5909fd101bc8fd7ab1b46c0291719343b3468ca0e0362c82766d8ba23d82ea6be52c0d6c1c84378e9efc47de82ee48765577a66939c2e2cd7aff7aa3308ffc1218c2d678b997a9f9107f388cad99d502c12fea141856ad9103a324a25121387402e3c05326255d80f0a42fc69d5c92aa40cd326a53e8535f0435efb7b694a09ec001ff891656c6fb5bddae240b82fc1abe048a53c707b66512534868188c7327ee8e2a24ccfa41587ae15fb7e3e24dda433710316a1908934205f19a2ab9c7ce646c983ce0c6f5d1b4caf2b2b3bee20596e09e603b5c27a73b2c01eb68836267ca7549aac5d8573c2b2f0a38b170032a212acaf92383d5b5f5b0d39668ac7b3c2bd17d1b90d1c2415335a1d70c1947d2b5d6b5115537116dffa0c91719287eaef2e6db0c9e4817e292fb072b0537a341adce4887d8898392317371d11ae54841874eb6a411d776fbfa213148978a911644b8e1d73e1c3f5f1e69792c010a2b9186057170b1dd12fdf8de05f281d8e06bb91e1493a8b91d4cc5a21382120a959e59a1af0b26a6a4807add9a2daf71df262465152bc3ee24c65e899be932385a2a80cbbe78f458e4579320b66f987b7aa4913c3a34a6101e4c441d2fabebd7c885e912cd2d7cc867c34e8b110db05731518b83d0b00db0dca3d2dd1eed429d80cc1cea02ed80e1c313050fd8302ac822f549422b1ca44a5853b4ae3e8ec7ccbdf95fc006c6d877f4a6f04e0cc07d6d0b433b2ba28520eecc53d9e6552eab24a006c2e0e11ba206c3bddfe8c4271264a9cf193b8ab02f951e5ce5414cdd96db2ea34a18249b756061b746f3678d0b528b2af085a41b241bea2c2d738c1db4b6900ef6773fd677c52e0640394110a46dc85df7c133f8dd4a28e661899ca5d82fd545c444eb6d8cd97652f0f0f25c9dd2b246bead780f5a1c6cf98e8c7f034947eb1aeef930254cc446375472114b09659417e200119b1ac9d053ff735268e0fc050e0dd7b46773b80838dd355c57c8fc69e005b1a309ff35d03c9c30f1a3c4b06d2380147154ca88b84cffb15925275d5591b3a65cd3a324db90771d3ec0413560afdfe3a105a7be950008ddc3969badc430f5185c4cc85e0417e9c2e176dba418713e5f14822dede77092896ba67e8471253643fabbd6f24090f55a910be5d1ac948dbcfb180b5ee23701542eaf8369a0f3aaabfd280e46de1ffdc0f8556c9b5c0f271eba8fcd6e002603dd11b5fdfc766c5ff6b668a17afdc980d4da162971c032bd2ff12624b61d39def660516f54cbb7f71931ad1774b4755e7ab5a8e1668359f3c5e3b5ed4eaffafac91af225af5c4bfc7598ede05d289c8934fc65a4664b7382b09146d3cc2ea53d0ee390aba66782a0c2cc15b11818c94773f4a2022d920f8772200a9b0f0444d822cf04af3b3a5594d17fbc3670b02cbc183fe99c0ff28c48306e0933af722a374acb09e7f3383b8cd89719a17c735ac5c5fb41b5df7d08b1b2d47d21c1f0d07dc2957c2c27bb83c58ccd80e52b29cb4c2d0372cd9448682b80c529a95a0ef79700e8fd69380cba4bb096bbdcb584ca5be2fe471f48f61f4e0f86d94d17ce565237c79aace0c87c20374e43810468050373c616b0b86f0210c571c73730abcf47a91e832f1c89a2c9a80bcc0115fc45b3b6b79ccb5bf325a44c06b07c6271860227e70e5c9fe9b64af5e5149d7e1ae0cd2aa39cd779da0051afd6bc2344d6c03fefd4460259431e2eeab3c9f16eff12a9854be10ad7e9fc07bc1d84518f41bb9c1abeebe2832200059d695bbf463adbc00b25b773734c2997bf7091900648e6aa75434769f484dbfd875872d8f2624826af94d5889cc729d39925ba462bb7fddb793e71be526ce615bdc8e8ff5851cbd5b5a4ccec920941d5c64187fb4afa2619cdf2086446350f6c3ae0e3a3f45147e3fb16480557a8ee7855ec305b3249d232ca17442baaa9dd0507868f469070574d06e47452a03a61c0dd85d2ec5f01c17f543cbff9b42fb4ed332f74ea17e44965dfc6eaac65dfc07ea17390a0eda4c131e9537ac6e6d9ef45e14bd67cfb23dbdfd923337dc2d00ed4006f0c16063ff1301dd356c41b010da888a4ecce0104b964659543960ce6679c52177eb6da4cb29faf55c32ae807f4bf68ca9f8bf67a60db3d1029b3b2d0d279928169da6e7e8abe14ac13c0d90a0d81d9b20292226fabdce428f2fead95cec0184c3625b32848dad3bd34b6ed98e656cedd7f03ae6beb03822c5a8ae3b669412af6b7dd7dac11da4f662e1c45dec2d33980b2abf513f782fe310d18dcac9d8417fe249d3c3ae287943ebc18c4671ff63efba0bef786cd66df0d9f73aaa138b023589d7bcd23e38c20a5d29f0fa9e57c19dafdec05566afd1c91b334a1ae8695a4610079f8e5c00c5bf248e76803b98800ec02b8ce55a4fcf07141e33f4cbc8f898ac0cd59c678ff19c7a81dd8615d3e19e778ed658b2b00163f472f6fa4abd7e10525ec14e21ab1e6f72a802ea666cba79933b8890aa33006eb88061aaf231f7b0107934fb096af2169c97bd536df0cc5ea774f3935cc69440832dab54cea0976994fe70d5f7bcd9216058751adb3caed12c7f7e15ef6a38078444ef6123aa046e478e9e48c2e7a927419d5e0648f5f04c90b0ed5cfe63b386e67510994d853ce4486abab3fbf1f150d29a3095bfa20618cca4746a0678b00c0a481f32d706e775408daae3785288efd046b1094906edd15643cd61e89f40b73637fc7fd9e4953ef5fe0afe76e7e7dd89b2bf44f38403a58b7870fb1627f6ab77b3cef57be6cff1f75e999fc24c607043218db062809acfe398661f3710bfba8f0010be09850546fb38952f31fc1ff74163066e78da2eb889d0b28ee1997774f4fda07b744712368b2607cf177a1d1816611f4c304fc796e25de06211820bfb93d3602124566490fd25277c44c0ef23dc668b3ae9277d62b154c432d47e1221195a076d3c3f340e6c513803e6445067eb3b6d2912dc4555c3ff985f75b4083cd776ce27d01642ca15ab9f245041ce991e193d696f4f4c277df908cad6038ad0772c02da6e0368d2ef26c81c57c9647ce4d1fcb800eed66e85a68106bea7836889fa8c347793a576df8e23a08411421439a4518da31880cef0fba7d4df12b1a6973eecb9426640a6bf20e76640b2c92b97afe58cd82c432e10a7f514d9f3ee8be11ae1b28ec89e5dcc62ef3b5a3b546520867be71bae6f3ba063c9acfb8dcec5725bda7048966fedd12ddb925f3ea5fd3a2154c7612279605d186030f51248f2769dca82c8350328336dcb74f53e80bfc187705edd0ec24e745bc3d593d6b68aeb58cd9ed6c171a8983812fd9f28c46d5943a20d7c8c265bf4df25cb494adec6ebe6f8fafeeea7de08375b8745adf8d6e9f976f03b20e33625a05cef5833953ed58744bf7ea0a63d96b057ada5e52104a0b334888e9a645a47c0febc5aa2e04c05539bbcabaace4f4eae8b911c54dc63926d70fe1531e38a1037013bceb2919a9a8d3235983af3c9f973c390fbbb3eade0249e707543526c65228ebf740aecfd6b190d3cdecf690cdae3983918b9dbdea2a74631bc1e98c4996efdcdd9f86b75648a66da57e4840adc79677b79a47a9fd91bf595894df863d8fbce95a3d42b6195b4933f33bb4dbebfa54b98622278e28fb36df8bcbddb5ff9cf786e4c89a6daab6655b0e6c910fee7b03c913aedf45a626e6e2229f3589311b2bc504efae94a78555eb2cc25c266658e689080c9c13c35ac01cff4cbe68065fde949e4a3a9f8fa104ad916fbe7e8593854e7daab0f798170b24627ab6b8fecdfeb61138856aef52ba0887814a42a240bfef45c218b2e118fca1ca12069c8e47f03433f0164e01a11a58572953aa0b3f261005d4567a6b22b24dda4c427a1c22cd151939556b377feca7eb9c1a4b53cc8bf53cd14daded382e8ccc3df150b96879bb9fd1e269bcfd6005c5b40ceef08ce83005b804495ca003dfda587199cca9bf75259e3d1f5ed16d1c61bfd34e12b2f96fb22267a7f1f86c0c499c1550ae00f6ae468032220ff556fcdc098a64ac2ddd7b5d322d974cbc8417972db04df5130f19883f664cb1ade6a7474e2cff62751fb1647b48ae117dd1fd67e833ad09a92c0da35085f9898aa5cfb8036cdf4ed26bd542d1ac5fe34b5886143c678a589d8f6032825843f3b5a24f59de010f4d240d9bb91f29be31a218f4d65683b7e72f4169fb7611cd6eb5e8f173b92850e2d95091753ad211b25a5a33908ba90bb769d1486adb7c902006d633146c2dea1fc018a78f3b84317f893623573e3869dff2567749de1ee6660edd04393d74f6549cc942e5c50d3bf134ff6d66e03af6def9a2b79ccbdbf97d4ef95710ccde846e80b69b677e749f19b976d40cc866a11deb16cacc5caee6fd1d9a8d84958a29cb8fc894c7e2541dbd9104798b76fad51a33671e0c1a640c4647b7882cf9f7778a78c28dec3e30a05fe9629de8c38bb30d1f5cf9a3a208f763889be58ad7134626d9ab5a5b22ff7098e12f2ff580087b38411ff24ac563b513fc1fd9f43acff745a21410aecacaa64af8b989dc8bd3de426342293da68f32af9574c3824b23ebbf1d09566b6263bc0a60180b48a6a3d187f1580c280baa9eaac4bd8194604816dc1a6598cfe9d79911ebb6ff1044be5f797cace71f9570648b28c407ab66a468eb3c9b874b451ae7901c2e1a672ab1b0813f9cfbeb82b200a54c28cbf5e53e664e5761e6e9da36f310052feeef3af027270e463fdf3f6b624543ea7aee2481713c7ea518d0a9742c2c74620043ac393b68544f2582905fcbdd9bec69388a6449fa5015a9e7c142899eed6ed1874f0d2ba7e2b1a1680e0424922c02a1436494f2b3d9f6f0a404482bc84bdec761c2bc4fd2dc1a29c725fa0622b47e5f7951c0c954300eed1c7f745d985b7b371e846486d794306a4e04fa3b06fa5ce895746f0e69c83a5357a29c6f8a744b6ca595771609c09dc94aecde3ea907cbf1c050ee2c4355d8a5a627e46374f852b326382afacfa6746302341af0779f7e3d4baafb48abc0be043b2aabca97dcb983b76ad3b87a2a1d4f68f8f712593623b10ced566ab2ead6440f8ab9e158cc6942f7c1bd931b35f0c73e9273ecfd0c06187da978bad378c710246af2bcbb7b066c8fa03765b479f36735b45c13c634f31ed1e2ce8b639771d127df9761437a64dbb4ea72ee04e631142ca23d769284ae0ebec475f382dfa041f2e11ae71955797fff204be0e62da5815fe035ca9e1d72eb3d8a791c1976e0ddb27804b3bc6c0daaf6573f7182840997ea6b5a4fe4d20509cbaf63f73f17d5adab013f7f6ea8e5ad30b7daa9f696207d1bb372a334a1c73762477427323bb1c6cf80681807240c2b53ae82ac2345426626450efba13c8d050a00ecc7b102fb41151fc6bd00a66d4c1c423cded74637738a72c5b5979581eb350ef6f34d03151b2bde0617bc6a37aaee52028a42123b8349a33ee012d8dda9c2cb03e7967d6790e605c4408fdeeacee9881b14a26082da903eeede9872b28839454d55d4cb94d62e7379feccc9ae0713d83951bc16182c186db141855f9d70d629a62ba37e38304030362f6ecd45a4d2a1071b885498826ecb1942177c43524b8cd7344b634b34c06b0e80ebf546dc97b49e8ecf0eababb3197c562e4ee65f2deb4da391b97902ef0187acfb66e179b1f3958bc2d67d338a49a85bb0976755cb5e23b53938acc6d0b871b1849e8a8d228a1dd7990b3bb9c27c7dae3f2ce3652fb3fc82d5debee1ec68ed7b4e88bba52fd6c34bddb17c321a69ddfe25d909815a52f3b4f43f02fbb0218a8ba377d8fbf8de00e8dceec1fca4007d8f063ce0d16c759d2b79d0c74213fa8868c17a951db78f950920f657958563663ee1b7826ed4dabe7b9796b5ca006d1632f482d7f0fe3932cf16a5ae104eea7a7ea1c251073e87912b8988c19169e2fdf42102a737cc1ca9cb5bf25eda98af338e71089baa89d98071bf01850876203c2c915a24be09a7365423daaf2aee919865d722bf2628f0f527aa15d504dcf4ae33600bc1c084ce2098f9c6a231c80bbb57c5cbd45a1c3340218343acb9be56833a32e594c03c39e5b1911c8501213786f6376dfa39620e1bea81d48970a50beaf3f24fd602fbfc0443299a42f43c9ec5e0199f6506998b56f86518d07c3997c3a83945743a9b892d51dcab3f816611e7eaf0ec0df0a2a53d50af616fd4582f29b776ea95a709968bf54f772eaa05f351139a574733bfeb20928955ee637a84463729fd30e7afd2ed5f96274e5ad7e5cb09eda9c06d903acc25621003d3f42a827b78a13093a95eeac3d26efa8a8d83fc5180e935bcd091fb461e0f3455c21ce5df24743c22461da59fa52caa1cc809399a3051feed714a7ed594fb9a66115fd1e820420bb0cf641516dd71e803b30ad06691c3c592dd73a2f9842eba6a3db4e1cb3d75bb49c73ace4fb60f27c8c9be0679e19cbe78b4a0d4774d6930bdf55552a1c9227164bb8f48b8eeae76bd54f3203532beeb3f3975841185877eb2dbc9de9ef1af03ee410f0f79a99293a4cb6a4604b281d22c67ba3ea36a5b15fb9b006aec2b66ec8b870bd4eb747c845def112c86f3d7c7c2d4cf54f89bdee3771d350dad163b04cb18ad67ce5e9c55b58f0e7231047a60f59dd9eca7952d5227a1f695c4baf4c043bb2471e4882506638df5c1016ae320156b0498c87ebb2c8e6333935ddffb43f4f6133c2ee630e1fb58ca456add0718b97165ce4ae60130ca4a6836c44dc302d5824e43a5a4206d697094108a500fdd1e199a7d08c74db94a6dcdba2b5126149ea08dbc4d35a53d38db98c7292640d29510403d87b1fe8c83a67a52c1d0efcb28156e6f5f0cb22e8cf37f670d0cb0aecf8658a9a1fd5a815f8cff974fc3a6e4f08dd875a8911f9c6de954991f4022d4b843e7ba9ffbd0e51385b17b4b9d7ef0f10867e782debe3f631ea9256d65dba18d785ce3e03b81fc0e1e5a8053df0dfb230b6aebe4115b3953d2b41811128757874b839d13ae163dff07f42c44f660757198f667de5c5f0fdab5b8da0c1ce567c0594ba79aa778dcbb4f46a33396fe8f0f8d08607ccebf9ad21bccc328f25e10306a8c9e036d59baf8edc3ba7cf30ac136353f2c889ca832a3219f7777b7526ba879f6c7bf2f69fd235f27d7ed00718b061d3e3bde44d9a85f25370878ee8793c8167290318006f0feb147b51e821b84fe366f24fa65a183f20959ef327f16e30819cd8c296bd13f65dd194cfd1a2f7d452ee564369570d36aef42ad4b73f90fc8d5d04b8cefec52eaef0e88c9fa5e55fd4f8c8d356d82828a1a8b7bdd75f9faffd2d7dcb9e8304cae3c5a80c396baca2c3c4c994b668f079a245bf529c314cfff0119762c7d2801eb80e6a127258cdff08891741b2d18c015e0a24c334e0763b989c1d864c7e434579479ac5ed96421babfb41ce2446f2b43f550e1bbbdbe54d47800f7ad25c081d44ff4ef06530ace54e0281ff8cec27cb731160f9db9b39d18242bc3a0be8259312bbaf51887f5818b34e8cd45a363d65f4aac366ba13882441159762808c51ad0b37e886fc52cea183eef75d10aaa3cbe45776bbaac9fd6bc469265bab702da67d46a3c0e302c98d8f48a2667da21613b3d10966ce5e2c3ad2350c3dd6e729a410207fe96174d0db89220f352be8abc13a2e6cee19178925e7bd35e662c0b7a2f4492cd62fa283aa2922c5f151bd1345b3023f3a3f78e68357a513ab0b193ce612452305dae208a121a419d8035cd625538d89192a201ca017d07e43f29aee7fdbd5b18eac926d2e34b2f4ea5a115a4557c6c172278a5a9e5b52b31395216053896338a211228314dbfd614d11280f3615c0e2e6313a914972c2a2a9d71a421346c25690760720dd75b93bf6d8aef96214908ae5817b29f9eaf04f36841be66d6c057f6be51a6fb4e0cf20d4909aa3f20f232c968038dbb24e55de7ead53604ae61c6fc16cc1087c2a6d930accbfdc82d26fc2dec37c084745723a8d1408ef9dad419078799dfb9d6ee221163ed9567be13b4a16882e6d9fedff2bc2c58a54280df6394778ffe0a22c234b5e83a8c188ea59459bae90d3b9a7d19772ea3288366e0927573041ab62ed39a60a47ec4545ad82484e41ccbf89eeb5e99ce952a0449ff2061f43551396c09a281290d94232f8f539c3e3ec1a8ebec2c495cfb35ff2b2d0ad7c519dcad7fab06198e4f70dd2008f6a1f7871890e29c34d3b6515354424a6c1ad9d60e1dce63d979583f48dc16ca6a1c455a996993de4f893063d43533047afc4e6f545b10df34f52bed237a81c1ba06d9abf4f1912c2981def3c1c723e3acc6d024e0df1d1624497606c0fb02b80aef6a6776986f5e35eb85c626696d0796a4becee7e43f4e7f7edc74fce5510473108b04366839d582740bf80b1c94cf6cb843862c7cbe3587dc29feca6079c14b04995f7efdf37d242b579dd35d856aaf04f53fe9b1b26fe1274321eba42bd35583d1d8279a640508864daf3ed53aeda6c7c80081352569abaef235a93f4ddff47909f5d9861af0d00ec61f3e8f552a7f81e59d774ec8221cabdc1561a8c83b50171c1d1d86304021b28d747c4081d65967f0407ec56b5a75dcf54298b6ee5354938161f72709e981a1af3a6aca5b41f887c70cbff32a7c416f7f245b93b6ad24d67e1ab92ba56000710c133ad7ceec0f9899f3e71cb236790e7c2f37e7d35a5a34a4fd6ea7b235b43e7ae2c008d98b4a62208e02d6f804be3f0fa08f21abfb47dbb97a14037baffe0e2f349b0f89c69bd3c8cf2a410730dc58e0beed47048c58c15f9ffc2508d2cc21feb2f280f82723781860aec760215ba42344be8e09cbdb37e347bd8e0d4c04f85d0fef3ec6db109399064f3a0e3b2855645b4a907ad354527aae75163d827511f03648413a38c0be29d496e582cf5663e8751e96877331582c237a24eb1f9626b790f4b19a4c4f4f607a6cfcd11df0468b482e009711ff756356d141d5fcaded03a981b2ff9eb3ef296661f9cae09cba83fa5b47be26b0ab6fff86fc338d3ff384dab4ac11422c3be7c2d26d15d9ae79340e535478a066ab9955061ecde4cf3d6e3c5bcd1b9ca43bfb4ed6da2b4c6f01f430a339751ba73b7c796b2252d056641149b2c2d7ebed3c162c367acc4f8fe3d2479de85978be0bb0ccdabe3a3e0cbc90d5b92db7c30542b415c9b9902cf28b3ec7805ef490f2470e92e98339033a814f0ec0eb7d415aa41b1610b4e82ed4840355f5c380ecb8b98af3e921e5238c2ab12d53dd4835d80921fc73e3842747fd25c00d80304939d6e86a34792f079228a31870949bfe15c8198c1efcbc441a0e192160402521e1f8a4366a08a97262764bb7c8768f7a64d09577ed28587baa41744365ac3efcbcce7b47b5646bb8af9eb42f3bb782c287ec41c34678a5a0ddadd1302a756f98e188f6352efd543e94d234a6d074f25d92dc9a0dd572fcdfb774cd8468de60d6d4240559de445924d89d1fad4fa4e7c849dfaec3dfe2872a7ba664a9b8205c29cebf8dddd28e3f3d3fc8fe19714a348fdfe5473f70e858b7818bad37131eff37326ed22343c50f3704d1cf138ca516820d9a9eec02f6e06a920459bacde8c6673270324e5b57e19aaedd6ffdaf3171c63865f4372a66b6dde17479eef8fefc77ffbc136ea5d692f400e05cbeaabfe2b74127f266838c1dad312bca7c9438c7ead6537473ba2e0ba68dd13ca23b6fa90156eae9386665506efa07f3d96705de533b594229f327dd03959b58686be5f40d412c875a096849990d937a6637b4a78fac55f6c0e9fb6a8aa395632d54324c78c2c149478d454c0a91dabbdaf98e6db347b8fc7935d2b493c1febfc69ab340557412dd30976e1f8b751801da99f8effdf279a544c67ca3a1550e2ffe8cdb99cb540a3df199db7f4fd077983c818e68c0b1951f42bf641362f6e5fc19db06b8bcc2b67b5bc4fe7f3a802572831ba5a1c77c2ee91ebe3b03b4cc5ec8e84c0ec98c7c66ee2138f9a3a5ef49276f503cc087ec4a3b39fb865b57c286ce5c350ce93a8661050b65337aac980e66aa5616d4418e948bbf38e5e8d319f950d0026e2503c85bed3e3e8cbbe23f12da8f2e00ec5378308ac6bd795cf513fb88fb70d42ede289deba8a40fd3eea1be10b7fdf4d388948bb4b857d4cb38cb5d6c736ad46ea32806034bb994b35a8e24d4f3e1227af8c7197bfa7565965f3d7ff2b0dce97eece97c1c9b6041798b85dfdfb6d8882da20308f5404824526087e493d13fef524ba188af4c4dc54d07936c7b7ed6fb90e2ceb2c951e01f0c29907c055d12b291f0954d75cefcaac62b87ff568a7b83e923d02a356f4c3a5a139afca2145f73b59a0c3595fa60cdd7c5979b71b17f1dbcc5761cf619ede52255f985245936524fb434e8942572eac3e720b26fbbff33b74a20cbd79dc1f786015f954ac74891765044171ee6b2fd379a7c2d44bb38e09f87ffe28a9f3605f34c0f1165ed9f1764ca13198bfaeb7f2699ecadfd472233453d8344b079a566d521b89354bd9dff200c2331bfede08cefa334bf624bdf8fd0ced7e6f201768040774a30ccfe0ef26108b520c0be532b1565fe1821b58c44d14c6802930a8d62f360d657043e483a3323ce4cb51fd156a55dedc4cc2baea15b7e732af9c164357adeffa8c52c254b945493ecc00253a1bdbf652758d64d8cd85e0f7d0a18e7c285f2f0b5a127c4da59a4e84330737d9f8d768c31d4183ccaa657b78fcbb7b059866a81815a945778ff32dfe7f855ddb892a94364ced772e8e8419bd8d3276cbd04bd5e86d12a07cc7b18686dc8991fe9cfd503cd0eae51e8aa51cc337b4f8a5976c53228b94293f743c02aa0d241dd65c5088079c471c901784d5347a3917875672e21368e956b4b55de3a86779149a158edf42177223ea86be04309520df6b1854eba262993abdb6b6d024ec77374bc34e78708e55401e0ac500d25f8aea2314f24bf186fb72b0aeae9b93a00d2cafe33c429b1d935302c948c6775d3ad431508d1b1d642b9df1d1a4436e439dcb64189a0cbb65e8b81067da9b23d0e55eb4c28d6ac6c896072ebeddc75128448dc5d1667ca7dba6938a89097c8826930b5adeff40bd5c4930fc12df66d7c5dec272ba455fb5e02ba2eb87c9a5027e0bc446911d8593dad86bba56fd245d6d656654e79d807d261405a571c21a542749950623b7249aa05ceb904321f496fc9412167dd40d9dd90adb41c25addd1caab0d361467f76f5127b0ea893754a65d1a438b6656852620dd65d6aef6b2f393a6bc5c9ffd0bc6f5ba9c7bf696ed47eb297aabd6a39f2d9d062a9a14f65d7b6e5cc93c59e983c54480f314ae868079c3195ea98f21a82f1b24b5c4de89078a5957b756935d9fe303484c0830b7369a16ae4e43bc6b7e78c20a9902d27b75c6382a874c9dacde95846708843684d9e3d2d61b2ecb21b9410322fde0b29f8592dd1b9604ac319e717b13e910d0265f41c94b60fe86a5c8981643bef2b32688527615092933a40978f1f26331c11aec46bd72af4dbd400192b37dc8ea9b335fff85508067288365fd62dfa65360d0b5ce608fe36b21ea60fd37572b04e678841cce21189774db9732339719e2a14e49d52aae8fb241d0ae191f1b0666575669cf7feeb8b14970e7a72982dbbc5f366c9f78e29ebbecb1bb223deb5c4ee638b4583bd3a9af3149f8efa61b5be9af66220ab9fa5339c7b5bc9d095db99412e3ed8456e726b016c7a2481a28e5042af0c0f6b436eb590497db5860011f4580e1765885289f612380441b55779a7996c59dab7c78329a8976f0ed04b3e75b46ee67aeb05f606a8452af250c8b83e9535f30601d250cc0bd3f20142edd5eb7985d83242eef0e39621e30a70dcc7077065fdac7b850e3f17efdc854aacad237b987134dbebf7beb9ff688de5a4d46dd65951a676e8165fe126c5d5dee0cb7841228ee11fdb86c351b816b2f77c92396ca0e60ab0283e27f8f3dfcd6b50e6cc5fb3eccebaf97aeb873e86c60827fbbe4b1e880ea9ed2b2e6301b212b57f1ee148cd6dd28780e5e2cf856e241c60f9c923c727b0b71bef2c67d1d12687ff7a63186903166d605b68baec293ec8a643609ad0c6fd55fca7195816cb7aaad143b754d6fe89c23a0be7a5fe3265adfbedc088530da5e54accdff0a8466c78e751238a15dab10544de3f275d60fd41bbc2f79e6a1f964c25d67c16db24e690676d39d4ed9919f304404c6f1ce59e7281fcb4c8dd5f1a8781db16fad1bc5a36c8996f40f839618d0532192379aa297d853e3f4cf1d4ee4758d4f6535051a3eac8abb193c2f253b7dd63d08f8b4740642f16aee782ce3648f4e7e414b3c39c7cebe8c3c5bb354e628bfdf70bd7e817db77f12a7dce56b973e2d7c8d576e6b3660470a9218b87461ef6e44b70cb1815d4b6f85b14f86acc43f0cefb373cc2e654c42f0f91a44816d6ba3d2bc8e57dbc5524bbf47b69c497a83f91511bf10d9c0ef41d5b864d60e6bd088ad2367e59445fc240f8bf0fe614174306d47318d240737d37e4ab387b831a036c90b579ae8c024a0fe9ba0fc2192b6c2117020e3beafecfe2a77c828c0ee187311b904694cd3be9405c3a7b579c8804a456c8b05dbc3c70964f2bc78d7b387ddfdad8cd114cf82a6936b8e22c872c3becd7440fb284243ea781bb270898539560d335e498899e3261e0f6388aaa23c601a339f2deb6b07c4655e8e09e2ab58a44954517343570857e31f6308c2fbc0d1a06bd320819f3aa7da6bb7041388634485cb3bb80fa7f64393423ae0172092d7cc9d1dcb7147172e37043cd7016abd98211f09366b2d8a09af26ae482c87486ecb5c05be36cc64cc281de0ada3d0db1d4852cef8d04a57e75d688a316386162dc3b8a6ecc1392851c2906fab59e46dda610e50bc0b14f7389bbd00e1131e157392063b88988df3cf742ce9987541570722fb1c52954383de5d1927a766be869bcfe4573f0fa7a22b9c158d2e34e8de04fdcdb6af0d8dfe92291c6d9cdcb035ed4f024c3e67ed92023479edf5993d12b44c88cec79f4db390461c1f017206815daeeff9b1a2c40129f6987014b1971a64ed9bd5f8222f48973b943018bf1247b308b2cb79f956d858d8df4977c5970fe5dad2c45565ec761f75684f3cdc1b6437bb3a01445af1511b3596580477b83b879075faed07e94d5d56186eca3669c3eeb172a354649f06bdaa20d16126cb9c8f4e7036058a37ee304535350cb9dbcf1a475062e274a40c121e4911e084e9a69019078beb5a80e80371650b75a654f2af029fc0214056e4e91dd36c4e967f1196b73de1cd79c8b547cf40e388db5486f72b2e98a576378f7931ae29a2fc8c2c8b06c54aaa9e83c316a9060a5fc5158260cb51e74f47fe6ba1ba3c746ea7832cf1751febe46d4bf0c76143aa586bdb2ad2c099a435a38e2f25495c1efd6b045660d14512d36aef28aaccea56bd60043545c655764a672e9cbb8b78e753d496f5d02c3a09c70e632b69322ef81a0e1567a89667c768ebb7f5fc59ce444da1e8b9f03882f057da4e4828e4731a760d4affba7d0bba1f078bd3d8b246f24b00a2e8d5c5d1e33175cd42e7574d7f5930f4e1eeb4a485536ab789d9fcb7c780f5b8f339644efbedd5c29a1296d6235eb492ae45da8fc3cba7d1570055a5c563964d5bc3dc813b243cf47535253fc79f651eb69b4dba8c27e55d78d67be8f41f061e7a7987fb89b9e795abb5a444b8f5adbbc2686ed68957c91ce16c559bae4e101fcc61cd45b341c12f2ad6fc43429407ff342dd2ad10a8aa00fa5212ce7e2948801681656ed7303b8cea1266167f2b818481a69b87056523973416611d0389378833a00abe7b6d6cd321a4e2e5078ee3fdaace112bf1145e25b1c9752debbe1a88aae62925f4f450bebd05001a7c2f1b3f6f538d4c7f94d6c43310380a1605e914d6fe24769a0b477d6c15a575106f2a80b17949b95e885d9e454f3035afaef747fb37a8bcf403b46258a42933b8fe44564514a4253b54430a018a326b0b761ad96608e53f1d667dc8dacaa0de5dbb85da908248873e858fe759870fec747b357a82096dcfd2d6e3b14dc79e48bd31c68ee750826e8464bf565de033f3386d6bda156da9b34fbf20bceb584274b9cfb165b354e7e13459e67aae03eb1d586385ccd847d87037ae4353a2f3b625a055a66145ddb2c9bceb8a4f92d8f69ce7060aac601dc52f73e674b5620ea159614c68ae80044a90f32a7c4b9222fa317c33fa53b0938c8e0e937941dd3f0b114096238e0bc6252144d36a86b7aa7f35a36d2ecb4eaa156ac0dad4bbf2891b5f65ecdf67412258cd7e7988ebc58add464c91c0bc0e374cfc488f01231ecb424122b691f568e8b1a1fd02388835cb18553bfe9ad66dc2602269dded2c2f6ab8f1b1f3e114b511462453f680bffb6252434826eba187f9ab9d71eb2b93e993d85990998427c39a1a892d12684849c11acd6accd7512ca8f683549ee769d79651bf682f9364a11e4b8fa1ea3fa3d713208e224f267c4ea4355fdc7fae95e931258e8eb5559c6d6972728a704c170b775a265b4527d4a4d4d742bbfd71fafb1e33364c3fdee0e85eb4169c954b40b3946ce1bb5e35f33d9bd0d3174d3307eaa649f21f51bdbae7be4ae34ce6e5217a58fdce7f47f9aa7f3b58fa2120e2b3be3279ed5bbbb03ac69a80f89879aa5a01a6b965f13f7e59d47a5305ba5ad93d3adb9db3beb997eec2623ea5002279ea9e337b5c705f3db453dbc1cc1fc9b0a8374e2d6daee74e713c774de07c095ff6aad9c8f9870266cc61ae7975f05bbdda4b72a5e9042f4abff48731c3b85047e229aab71cc52a6a98f583fd3a3f2e070d599e1d4e1d6ae1cf60277bb36d0f3c10b0b465ddd2948c3de44ba82ee96dd780129e53ac428e9cbb7e10955e56c5fc69fefdff56963e7caf054e9e0c90ae86f9415ecb958aee9a29b2da2115b712183fb2a232fd16b3e01b822efdcd1e89c85da9fc93fc6539c8e285a6bfbeb5e1fd613ef54996585125a1e9ce7fd84a02591c9c2ce739dc5387173e84c17a1a9165e5ca888c415fcf7253790addef69bec2dcaa7121d4e3fb5b786ab499694aaf054327f9ca04e4609113428700a0f85912ecc690f077dad09509c505266b96a2edebfee134a8ce056cbdb114cb264ae35978c940017c1a6f9f0a6a7d7ac1209b027709a28bae13cbbc2e11006e0e2d968b5939d922500c9b862013b8a1bfa5b5742ce2842cb64390c9c8fefd76408de572fb60144494c8f694485b85ecb6aee10956c756267d12894711922243d5e855b8da8bb5d669f681e6469e8be1fd9132e65b543955c27e3f2a4bad500590f34e4bbd1f84bb9d7eed0024ec6793a5f70bf8e0310388d073ee5de6a2873335726b3332ee726d072bca9ecc2547c27f75b9edf0c2bcce2d436dc3a2554428a314e8d52e3df2d057c8bb9f028f68e0213eda1776c2f22e3e241ecceb9dd95979b1972bcbdc7eb1c640c86eead6e6b23b046a684b1b91449680194771b2822cd3d65d09df0f13e0890945fcd06ca8157b3991e9c77248446811ac27995cdaa54acdefa98eadd521f1764e7c5035e3f8b0a7b362db287e705e16ceaccdc08a7769be2867674b9915533720f934ba48070d37bd79d9775e2680b17714ce1b806a24ffd292dce327754961103a226dfc0a74b5f01f57938323c45b376afd433a5ffe57095ca6dde191a551ddec7db3728a1d2d5826d3e9b38c63c1888e2fa5e1c03be9f59b6b5b2bfb78028275cbe0a757d61c52e14e8b5738bbe7154fecf6ad962926cb141083c403979eb95e937ea4825fff359c5c181c9401bf81184feeed1b3423b43eeb29575ff2437cee3d0bfc1e46d00d61b295b6bfcab553fb40aff34086d484fb515fab012eed836f7a5a16d7bf97b41682a86f57356be46871b68c55fdc9c6b6992d9bfa70a3c3d144e9ebb41130d62f7b90ab117fea883519b1732152c1c6c3aae4a42d43c5cf169d9391df6decf42ee541b6d8f0c9a137401e23632dda34d24f4d9f92e716d1c73526fc99ccfb8ad34ce886eedfa8d8e4f13a7f7131deba9414d2ea4290b29b6ba09cea022618660d4a0b7d87d063de152ee2e3030c658b3a02c0e01ebd8286afee752b305609a339247727862f7b5c4ee4ce7ea1a4444dda618a03862645d6f794e827d5edb2f2897435637c4f77c340d63d07aa833166d30a57e01f3fa09f2380f73ef94fe7e1651e1e0215d93ec900de055156d663191e940e383a79bb0e115368789b358dee6eb66d4c08cc14497d916f42163a6723d62f9bf7e3a50bd14e2489cc98425663f583647ea208fd159f6b3570c9feedc36bf05a913b3b24132d9aceebf70ca4e9c9c1262deb03fad47d604126a32f19859745d45062789bd542fe4f3432e366af7c67fdc78a1d89d314a0ddfb536c48a4e8bae4ea7bb2342ad69db6c3291900378ebbcdf87352f7db71cdb03a9c721e4e7b8482602ee71ffb80c2d70856a1d8dc9f5595518e21e77a2e1d9468434174e304c2927de253e1e550cce1ae9dde6e27ced12a162088e9b7dfceb09a0cc475a155da80cb00f21cd982bcf1c97a361df7fc91a22d13709329a1da6356b418e469a0a090c48bfad1ed462ad4c80f7f726426de04281ae003cddff658d887888b35f46edbb19e50d4ff6a68ff6f49b3b8d85d37f24fc4d8ac397c52adea4e4d13fc72a41eb7cb4d971e5316a209bd338ff36ed9cf4f0da811f362cd4a95838eb84da233d984328ae47c84ff826f3bcd0bded0aba336c99981cf0ae9cb8ea55317c43f1871d918218e7e6e7cf93341bfadbb10d2f178d60ab04a1a42177b5e04c83e91a2ea1b8e3cf14604bfe6fada8528cdf86a4d778f30fd42bb66ef747708b82af73c73d10c295cc794f29b9c862c19a2745ab321f98613bc32eb4cbd2592003a5adfe180c2f933ef0c7210db58cd698e351d4aae085037e5591473c7884c8040da997a9739a7cdd5ab822a0ff1a998ef4c28057b6dce62870511b0a48f183b187c0aaadb1401249e33b9189ccafb29ca7f177540a7ae4518d2e6bb0cda53ccebb9187ab8451f1c13621c1128d0c79a69f4def1a36885e4c50cf3a80a7878bf8abdd9877ae673546fdcf2127067837197190690044b7bd5ab790a7aaa75b8964d42daab924910368cc38fa9042b833b814e5b24e96ea00f319264d1c43bebb63b8ea3e8e3f1b89b9c3bdd6d2a7ccd6c98fbe3538b67cb4de02aa252928741ff5711516ec2c9f9de1e5a276b48e963be682193c8f075822282595b5db87e4f20375888163f0ddf69557362b0954a3bad04fb04fdc6fb02193832a284fa1d5585643c961456a4a4e10a662b125736c118ca9c907d01a9ba60d610d59a2224c655ed205e1cacb75329794e837101cb5042771cb4aac64c75f1464dc84f6db3d94c1cf476fd6451fb84cfb18d3ef0acf856c4ef4d0553c562f7ae4d2a303f2ea33e8f62bbe745ceb2b1871578b6fe7a5c1bc344ccfa2ab492d200e83fd0ad9086132c09111eee207cb24086bc716e81a06f9edbbb0042e2d5dcf3c7a1fa1d1fb9d5fe696b652cbd19aef6269cd2b196d12461c95f7a02062e0afd694ebb45670e7429337bcc0ea33ea8a9eb14d465ab2c346e2111e1c0fc017c57257908d40f19ef94c0d5f9907a3b711c8a2fb23dd203b5fbe663f6074f266113f543deabe597af452fe6678ac7c0799b56cb46b8cddad61202fc4003e0966be61fa05f0c3b144e735a1e08514e33d9a5285b7a70ff3d57105e8e597fffb33d371457a363a5f712f7c0551ec80fef360cbdd954160fadab352b6b92b53576a88fea4947173b9d4300bf19aeefe93756b5340d2f3a4958a7abbf5e0146e77f6295a07b671cdc1cc107cefd14c69833a17fe278beb9ef5e174200c38d5097a53b05f67be8fdcc799d8b1cf8d6e159d7ed0127833dbc6fe67eb1637ab6d6f21f4a01da54d97b90b0b404e47e364c7519e08eb66bd4c48431f8dfa93ab7a550f87a2adf265c381e5d14c426d5faa8b59742c9fa52f1eb18b18d2d95be168c4d5f147db719186d472a5a5876c0e71e44a4ec45ff8be099154ae66f71bb6000738a077eae86c7ccf163686192a3c909809ce68d37a329fbb811290957259d605dea72fe37fd1739d0b4d42c271b5be7ea3519f04bc6cbeeaa0344fc90bb8e8462f6ebd890560dae805d414ff9e432f32ec3f638e605477f890f655ab7fe0e99c6302119a3094030b07847e0bdbb08b017bf1af4651366f82538c8b989e5cab61d3186e1e1f08e1ad4c62905c80d857fd751590d8a859848f4e155801edf82054b1f96d086d2989c57dae611222243449a4c423b0df2de7bd2fd5920e8b9bbaf27ee34cd4b9c316b15305da7a18a5c92ad53af50312e126a58edf5dae0a9fe21d8083a732366ea2f1fabc899c381036cf614ed4e33ba4e2f3909535d1b60736a706b0e9aff1fbc2ef76b5f16415b68c441105402aff7c3b470cc67e0fee4ab88647397ec103e50348ae895f1a0fca6dc880a55d1f2e83bcfddab67106531c4ff0b508c0452b94b17cbbc52fea1f97ef1a8547dc367c3038683a116acbc50057b89db7e68f7e63b1c14e47bc345e97679f11d9ae79193ae60d30c7bf7e1d6104dabd16fb8ba887e742d959a37e680deaaa61e8bcd24ebdcf903befec7345d1804920c34653f3023340ec1cb2c932c36c9ee80b336541aa59c6af4a7194bc66ee6e7d0f99f503fbb1481fa9cc75bedb051cb3606ea726f90e66a91e1a493a0555f4394621b661edfe0523640cabc8cdae2482890ea09c4471985a98d82aa1ee99d8d0db6cd3c2aa8b2e61de76c8dd657814c8945da104c5e4c9b3cd74cac0a7a84e9082fa86203fd23385235de3c9858f099116eae4e650813fc8698df7f5cd50028649f853991e3fb545f4ddb7bb87e07002aaffe111a0d62ff7614638066507ee4062d174302bdec73582e5b2d6e76d34e9f8badac121a00e9dc276d77a4b2812a694c9ebf8902aa0192a9cd0722bf60d90e855fb009dd36da70773e46fb764fe15111ecbaebbf6b89a299c0baa2951e16520ad00df779f44939b94e5fe96c099ea36c1e7ef88584c2f56fcf2820b74abb22fb03b0fec39360876d2b27cfc9df52765a74044a520d4c136109d5e647b7d4a34807c963fd965923d99160058cd385e92396c09264ad1b7849406acfeedc109de725274db22701d8103cb3a51e34970426e1619dc5fe6a8e87043f7cfe6ba93fea4245992bdc229c78a481ba8c6c4ce874865637c8d40c3f06d6c9b37ee918d740539872b6bb41b345413b56d980f1bf05c2e9b00c2c788fa948bdfbd98b852b4f6952b92251aac2f93ad1edd461db6cc9e4693588c4a0d1e45bcd210a28762e3b75f56bc3addcb8c137916c59ef42fd28d38615dd4858cc5f99c16a9a5ccab280e2f8eb95981bc61509c7956ce5bd150c911d1f5063d763f61b18c7d80955f99ce14636bcce618ff61151b8089925fdbdc2a064a633fa28efe51bbe859491b9abe712844b389372122596c5e71eb2bc51c03bb0e3e604548e541d9c02848941725be2dce024b66eabd9be9e892663ef0e1185e0c2353dcd7cd1152b2320b5caf7b59b7ce542842802f74c34134bfc495b9e2b108b613e771c7985c4c79f943dc88be94318c721b81f9bca93d96f10211cd9eb8d4ff4f1df4c2c6d4493c5b32759e9af6a976381d33a7f84abbb93767144c5dda61732bcb7616449d974bf21db199bfe06344e3b15dd6cef6f8eb5b47bfb5aa532a1f0748828518b5780e68aa049bc14e935082901c3d645f81701b9f89238bf92b482b3b33f33a92c40e92c693b80fd8a664ed284c1c54c775abfe0a9a7f14d64b18a96ab21ab5ec8594dab5e16969686d0161f5b6426a988da0265ecf2e2b508a52bf2eb14ec6e152cfc043463f2a03d735c421cfd604044492cea5c7b32268cfa28e20e35bf76d015d5e2f146fc98bfb020c8c2dc08ded1b964806e442c4b64422f10730cf95151a5b72e31915fd4ec7f90e109789023f9bb204fb97dd8c0f9482a07cc2ff8ecf2e678adb7070f2ebb50b56688e7e24ffc21ad8bd9a5449abcd34c4576a8e88cb416870dd606e504e07b71427c201805924b8204b5264a4a435a88592d8ba2469ff172d72d0eaf5e77e15b55449e43af280b23eca4561ec92329ea58f8ab44f194a94ef2311e12308e355a285366098b4778176d22975f3ee77ef5a9fb7209c56db9e1a8789f028225bb45e525ef943abc2ed060faa1dbdb7dc162d3371f78d2357cc6100ab082758a285bde0c9e6a035a5437fdb06cb3e1f250a6d6ab8ea400bdb0f9e4b9b29790b633bcc04fd860cb0f823d8d1a4cc1a1c1413c1606cc9a8e2c49e82bf1843ade6d41cbb0b906fde3f03350cc02c171cee76c2066c4df3d0db4146a778c04670c2f91b00af4680dfa8bce3490717d58ba889ddb5928366642beb318e0ec3354028add669827f9d4b2870aaa971d2f7e5ed1d0b297483d83efd0574ef0ce8a597e24e5670b5c0bcd14cfeefc983c7ecb261911b2365579de5cac09b99930281f19c73bd6ada0569b78451a260a7bef10008cae59aea6c75a4805fc696c040660935ff42c899820a142a13d79bbd54ae867299d93873827315443e0ce27ebf83b5892bbf0e1cdd69677b5487ff486109bd1b17490d60b57d28960d3d97e799d8bf9f85d909397b98c835d10a770c1aeff8645808c2d74260966d38ddbb46376bac95e6aaa89275d403ad3b5e48711be8dc4eebddeb850833c2e52974af221ff4ff2ad1ae56a3562beb0928fa3dd79c62e6a79d1bb2f5c16fdb4eb5552387d535003ca64d1e43d02c090ed111c572a3bffc2348409c3dfa9f6f484a0e8865700ef4338cdf587ed3bf200e54185c8aaed888b607f3615fd7c6b5b56f5ba46839fa9ad50b99a6b89b853dead526b871d70858a51a16bde513a1d75185baab59b49de398b09121b3a669270c5e8284bc36658c81373904adb5d5aeee38a577f617c0f7e856e5a008661ffdaf7215ddc9dabd31eed82d29afb70f69717b1aa653288b318987b974e782cbbee0ab2be78cf8f494c120040fb93968c6d4b7ed6071c60810d712684aa8e2d63a83b100a1d909d623cc383d9e62ae891ac51fb685fa7eb49c43d01032fcebf910a0ee59025feac837d15851b1e44f5726890d750df22c98e5e2e869ca16d9864ba094fa6cb12e90e79b2606ea8f3b835783a25116c4108c7105f358ab0b8392a597f24fdffee356cfe6ab7eedaec62c6e5bb60d86913e77177e01eb7406dc815dd8f77c508df51cc272d4dc4732a0f7e13215de58ff659e2995a0ab27b91c287f71d78b4d5f4e83df62f5464bf13a8bca48a685a3b3d80359b55309a623c252d3c843fe5bd9c4e0f8aa958794e80d2fd41cdaf8848372961ebb2611d8100f9639e2a3cc8b99dea5715541d765df750cedd26dc57fbf97b167030d28cbb88ebed2f9654549e4867aa41708b6e7ad3b0e43f7f6f1825cdead618bfaf1b7fda3b4fc1c85ab4d016731b182ebde38344e5ef63b6ff097e7dd591911b98f4204d783334553c895a64027f945412c846cf45c655f35210d6605b8880365b256e3ea081add0b5a275ecf6ae4bdc39f9e5b1faa50e2d35f6674a5decd30139c13c0e7ff6588b5a273dcdc642686eb029a8935afda8eec5ecb895f762a376b587115f5e76c76583203b019978f9727b5047edf4a63f3b22252518197881f374ea4058ff9233ec8beb65ee5e30bee5b53f374685005024fa50c0f61d22e5f07e3acebb1aa07b128d0012209a28b9776d76a8793180eef96b84c6922397eba9b72cd2872281a68a5e683293a57a213b38cd8d7d3f4f281119fc3696c8a1776426ed00c729da377fdd36265c0001ad83a97a754dae842fc306676bf6d0b9ed91f28dd51c84c3bb01b4073603c8fca88500ba1cfd6d83e2230c5ff05645906ff7482859502e1b4e8005486ce188823e9a6773838e7cc20caf76188cda6c48a12275fed190b201d63ee2dabaa9cd5b06b22376144e27e76ab525afed757f2fe0496bc72e0c2f2dc5950b1c9a9c87e6ad0e359d34882a7c9648c686adbfe06caca779d05f6edc6a5e8b58673f7054f848810a0a2a3ffe4fe26ee5f45fac9c9b26a7f6d4299b86c1ae140002be4ca0c4353ef715920a6eb5743d7c3a281e02454577152b542d4a11924b93c4914f8e1c163e56c1d5cd22af8ffd4a5fc571190e86e863b6fe16bb3950f5b835e8f5140468859d44923a0f71ff92bc69b0aae2f731d0e27c3accfa3bd4e48cb4c4a3cd613088fa340952788b7e034f6abe0e783722bb40917d581c957259911ced6438fc6be8e53ecd12c7c26f2865a9f48fadc58bc93d606fca6c135c55e054e456a4adcf7ef48775edea747c528f7cae0038b18465fa882dbc6f98443eba38fe14610ec40599c4bb446cea72617bd5683e129585be9369b947717ed2d4602aafa231846f25c115fa2449b9b0b5853c94dd4e1b177a68ae7a96406ec63cfc47a7b17f20812b5767f77f10b36a01a328ce94ec99b19530e9d0203de5123a28bf98280072f4fcc7e5c7e8e7fe4ebe3df9fc6c186f41d966c8c278558abcbd48d68b713dd6b42409526297f1aa0585269a79ca91a8c994cb14fb033fbba7af801bfa808db736b038fec3f93ad4b9e6f1472b6b0eb68bee831829d870862be617472b7b08f73325290f02b77e359262c97dc61257aeb03ae76d5438e3e3241e30a14fe30918c87c5e35d82872d0318795c2aeacb4e3abcbc9d422a5626969de0292cb247b64c3314610c8f2a297459430f550378b6532ac8514879d2a6d51a958b8890c8f710d7fc02012ec4b25782e05e6401ce3ad618d2f91299fd5c06ca464a9becf40ae4e514e4e5b178f9a59770de9c62842d1c5dd5b244489ceca5577c2fa56077b610dae573dac2a6cffdf1d1339929be7cd4fb4ad15b083955a8ea546e3053ff39a5724df39cc190a6a9a8f34a2da22c0dc6dcb8ae2de744e9a5efd98beece226f55726abf7d41d0da8d94b22abb3a31f36ffd3115afd0be46562e93b23fb1f20d12b0c7dc387b9f0f25c5c1da7e4c260b7089fcab23c53cf9a1888e58d5453e53e04386eb690e60190bfb3e1c27c2217ed9114db9d9ea6414c91ed705c3f68a9e9a0f9bb556812769f089147afb52da6a2223a94c0b124c0334656651a4f2db3caa00f340be0f52e67eada63964eee619074e0780140fe02e90836e72328d2448386d459c5be23187f50483b6cfb3a6b89cf41a39ff9b1c34bfbc93d580b934dde6c84383a284d89309df85a3ce25b4d15b7e22d1469ddf0fc9f75afd7f12ad3cbda31f814ba1ebadb2a658b34125b92e05f63873a6dbfbf3f99af3ee28bc3d825fe8ed8b170cf1d327f1d5ce605af98f93eda6910be34f0de41ff85dbcb6e69a8fa0016a733754a9f44d04cddcf9bec226bfe7ba56bd031c76c58ab3cb1bfa32eccc6c0d05f3489d301051ae1ad36f64e99edf7b5beb6cb8761af044b110021ea003556a7237ba16ddcd37016054987a0922059c74f775210448959616addfcbb613c7cc4619d2e7eb2b7da1d61d0ca721a11b1a5bf6b7d88e8421a288ab5d5bba5220e53d32b5f067ec28157f55a7c99306c79c0766161c91e2966a73899d279b48a655fba0f1ad836f10d4195255cd68e0bc8aff9e18b1bf5804d0975233aba123074a1e023336d4929ec6b347ddbb5236d2210f3e02327491b463364a369062c011a5a220c4dc6263ee2c6f4bb080f9b3c4197cf3df2c5a0674c1326c3192d06caa993f04399158babfa927862d3c0b1eabd12bb3611fef5c6411b588b9049fd3f5853cf27ad7a27f2d5b64a6db312d2630131cb4001ea52e4e0ac9926aee69f72beab85aadb5e2783dc75c217d31bf40700337ca183674cd0564cfbfcafb709c24082170f9dc819d59c7be00b4ef4c444df85d5f61dc1283a23605483e1f8e934b3c210d22cd3c3699220c0de74b20d2052a26d455ce401483e31153a16769cbd29ee3feba2329515c7c0e6a994e68c736de70153cf267ab198e35c1ff856a513de40c493c8bc1387f6dd52cbc49abc3a6dbb9d8664768cb2b25188e74634dbd9accb4da744cf4ab9c23683c17cc0153bcd8b76a3eb925d85c519501b2c36b35771244f67cd5870ff1d5f8d3a16c879c461116c35b49df9138cdeba8a3f69a9faf8c50c2681445303bdcf4a905dcb08d6557d61f7f16cdb771b5c93dc09f9402b38d989fe4f15c0b7826a11cfc61434e4e8a9b2d92c9e6033f08c4d13620b82c5f5b90aa1f1959c13e3e90da46303dd0419e96646991b1723b83ec0c4479d36f615d87732fa95a8dbfbe53bc0056c178bb00faa90c702e76afbb1ef97cc984d3d1016cf7f1b0d1cf934782643da4a55a4c8ff408b366c3d48fbb19a5ab317fab5878c83e18281d4bf13088a59a0b5d4b11d2726509548dc43f75c8351e3a090fdc69572af1f797b142bc4b28671946e7dccc2433616fb02a904daf1a9baef42d3a60baca6830a66f2a6837a92d19476931b232c61f6c840f7d5d85b809fa210c0a665000f4771849b9e2ba34002467e3cee2620c0ab14cf06931557b20f29f50cd6e44e784a69785a224277b99efa636e69d77cdc60d82100cf71ef6ccf171508d00f4c18c7ac4c590fcd83f42825263bb55664b238ccc49174dd06a70541178e76bcd92d7bb8c9e36c0bc1cfeac5fbced1d8232de5fdb683adbeaecdf1627bf4e86d55fbdf4aa9ad92a4e0fc3fe15138b1a690768b5350581b32cdadac96839c498a574d41d6073fac8f12af65f3a522b42639bf008e0f2b72a5b87aa0bcad0f56a554fdc88d3f06c801bdf0520a34d1b2a0c620f2f8b18045bfde9040dde19121d08bb99c4f07f8ebf6455197ea9954ed9ae0f4353b99c010f725e8f5d6c53360efdfa63af27bc16865da093242a07028e956bca6f5e98d2f6c0caf7202a3a080f724438da78e5b5093df8538d6981a9f78c9bf2b788838c85c2b6a395750b35ac3991c0fe1f1aa9f4ffec732e3d775a8b650dfd5c0c01c782a4e979593154017aafd64112ee214639ce2e1318e2f2e60e96682fd75c69d9719b6930bc880283ef442225085f37a67445d7c71f06f4674ebaff4f3e9543006bc6d84a927f202a66ebe1506cacc07381f5966d756679e3a1ba853915c091bc92b4b76fff0071c978747c82a91804a48cd4555aa6ae3ba5ada28817681eaf5b4484977d0b2282f4582bfa84199f9dc94fddeeb606909571bac5ce7e13b7385f394b99f4abc8b757d9d9f80d4a14f8e02afb6cb0d1756408f1963c46971b7628d0677de48677d45c1132e4285f9c0e40eb24a91f934800ac6f06a1ee8c567605db6541d23aea755d60141fef7ff44e014295a2937f1a9412ee14cce33a05fb2748992a2cf598d41f4fc3dcb541d0ce6fea75363df1150711b031c44844083b1310895601b5d241a52a81a8ad738bb86a4052ffe805ccea51db28900dde640c543fa0ff535795d27bf181514416424b8eb57d66daae6df2ad7bdbadcda119f58e990504643f8a29a1dbce2ef96b8b78b5924ca005fa028abe03b7e9b4c716085c3da038920afe8b78da28042fa8a5ea3d2de9c307faea8e9434ab9a82ecf72411365782d590a48e6094a9fabf978c3b1c35395799447287ed914a7c592d64ca7b2751a2db1b7d05c799ad1815aeb5160e1fe3060be927df3ea0c0f46aba277c9b58ff24c2063833d6f7633c3468f0216431f622d41134ac1b171a0a41f440b2c4b1253e1b3c14e3ef8b681451f61a0a5a298327fe7aa438f6d6de6519723aa7241baaa043556577246b7b7fe78cef89952a19923f5a60e98b4ed7e5b43a3223b62c5f0fcf7d6214d726f73d280f519e4f75e5360ecdc1b9632b457287c0346af124c48ae56ed6feed7bfc2710d0b1d032ce28e4068a089f682ce4859aed868c9c64ee8572d799e765b462747f305f54aafc5e8a139b588ac598e15452aadead3f216d480ae838e0c913b169df160c0ad24b83f1d78c41fb968c3bc8ef7f27b19b067df759331b4d5f2fb215f2e1bd4a1b3d8c8d5274bc9e93d6511729f7de6bcf38b374f8eb601f597862d61c9f905277175407f1b58f010d4cda4c62511e59db7edcf28f5476d995cf39944b26b64f143b4554344e3d550f36d3401134cc86eb01fe8b774471d2a426e7efab24234d5a8e282ff0c9706907215ff98e8fd416615311de0446f1e062a73b0610d064e137f97355b8db81c09abfb7f3c5b2515888b679a3e50dd6bd6cef7c73111f4cc0ccac6f2e7e27faecbcb876f805ea66e63efbe9eaa753d67c1c15eb9ea7f7653a1f7d416e5e2aa6f194cdb65d9a42a345081e83ae5688103a068c10ad0fec5e556ae2207c5cdade26327f37f0b1ee40e50ba288f8de67e829e22a199b0ba3979b5ea91fe510c079f71ad4c924523ad7060fca87b7d37d4f88968f3cd668450fa6fe6dfde46ee37d206efbc5932e58e43254ab767294238cb11cc9f4ab08624003d8727b3b7be9139498f2f48f7b88f92203b1ce5ea527fd7dd7548650e2216b93bcb8ded0cad72ace59cec541006585461e0be0c4fea2164fae41019100efca82433a5008f740d88c85b316c487a2ccbc496ad1fdfc7931742f140bd058f22736149dbe4f7b2792b64bc9eca37e8d64c460a00e49ca3221cef559e11e1ece4dd6ab8b57298470481c72c5fe33db692255a1c38552fca05bb69b13b72a42a9e3eaeb0c53b298af1836708e94900d7e76ed6b04e085221e4aaee9411b4da3bcbd327ee2a97401fbd7ea1638f6a601b66b2afd82a220c74636a0f1616bc4a2d7be4363c4e089cd9a6823d66a40cfc7ac96082e250e3149cf211d3b0e1103548dce10943fbbe669fe191b480757bca15764d379579e142d97fe697e2bf65923a19aeea6f6ba73f329db920d4d8862ece77f526c806405ff7679ef7de6efb6397b836a1dc778a17ff5fc18e3db0b8a405bee9c0d8990c5288e1ff934dbdf2fb06832b84f8cc1dada779674e534277d340b3ea8a563ed7ca920bd2f668056b7f825d524113de4e4410b170feb33e892fa5166f0452c2d76c61eb0bd4960af038f070e10a7d471a7dc7422af4bbcff467e102436031088032d70612d42aee34209eb39ede004a7b19f3a6856507b82231effc86fa7795cf7d1c22a8fd0c9bcd94abf6607e80c34fdd0289be33737dcfb33d7dfe3596565feb1e1606d54fe8b5bdf4e5f03a247e0856a78c1ecd55edb57007dc9a03d30b2aef1f3245cb117f4546fe3ca504f0025163f9b73fac7070fcc31982f0967fcd7567cdae5c5aa56d49e2565eb1c1054ea9e8883d20df4c66b4a5da26afed8576ff5cd6cd11e57da7d7046dde2ae06ced1ae897a9df3d4afe802214dbc7bcb383e4ed9e4c4deca610a061ca14f42225888aeb1b0f8e7abb495a728be6b9b88ca102c879a9c932ae73da43d84fc091ac12140001ed23aa0f704e950f47715e0e36fe03ecae4bf84cf35093dac32c64ce8ebccbac338baf1870b695730499a3ed5a5d3a5a53f0898812adbadeb1a867174a53b9c9a285872d39e56e6913cab15d59b1fa512508c022f382de8319497cccc9dc37abfc9c1657b4155f2c47f9e6646b3a1d8cb9854383da13ac079afa73098e4a43d9ac3095140299ae7f93f9a779a83cd00c33a2e268cca3966b4d0633a0291ff2f3f4044d2b65d6de4531773aedc6a355a133a278174a143c0a959d275a9cd196f5234ecc4755b07cf15ddfb1cd33361d25ccf100d0e5e936694cb69fd152a5884661c6e3d85aed31eb8bacabbaf61812df5d626dd7b90c02e99dff5f1980b86dd24a8087722a979a75d14c83f0fe59b913404b5c631d6491ee201b59aec3fa71a58c0b457435c26dd11500d74a545fa1daf4f1908028a672981720480246701d68e46397174710c6564528f53183a2d11a52968acf6ee25d57abe5744c377a9952486d3034ea3dd6734cc09c8fefd5bdb4da535e75182e2eb39da7a4d8d4ae60c0697404f9e692922ffc4f8d8ee50ab4808e70025e76046ec788513a742969db2a6ef855fe6169308d5ee97657c9db1f3a434fa3a3705bbdb2bc6d72fe3febb09117f1a60f2f228c1918ae6d545a9d087bf0c017ed80e87fab62d3bc4de1574bf8f5f2e70ad22feab97aab713bb5b94d6a64d88da23f327dcb0e0ac2894fc3e95b8a7cd6fc50dc437b17c48bcfb47032af0fed16388db8036bc27f4ba8717343ad0f2bcc3a6b17f95b0b07bd9fb96d8b5825108401646d16e0f34c079d32524c90370c2261139efb540cf1ce935e89262da915abf8185fefa95653313766573d277e2ebfd7fec4c2cbc6d2ae5cc9512ec236934f901d630aa6f069302fa0ade999c8f98c9a1ab8419dd8ad5aefc0d9880af773be798dca269943f44aff368a65c86dbe5b11529f4e1d21f6d03e8f98ff1dead2c357b7fd60a56d680c7088be3dcfc25cd004af0bbed2a1d2eec325785c020dae9a54bf2a3c8bf082f2abe9f523fe75a8bdf842a7748f3c8cf80dc03a5d29c7b6010fe161db66a69484fad7a6feb568ae9ca0c4563ac8143125219a7cf7ea31640878b8b54db8885eb2e9be785a299c5406666bcc12f50daf4b97068c98ceaf8c5b6a27ea6d562b6247870d3409fca7f8c39b2afc195e6a06455b720eb8cc61ad11fcd775d08481bbb53c7bcc1e5baf83986b9e246bc6adceff73d567bee3f6298806fd1d9e0a1f84fb97654f30491d52c7a7809502cd8436ac3992ef5bf7b7d19f564e68a630e2f16b295473ee902b106918f4fd7c0640738e93aaf161257b49bc7651c5bbe02fbe9726e788bc003377c8c3993728ea3f2fbb75a668c460e054adba55e0942867459f61dbc9413bbeb2843519186b39548ca2559c53795b16bd1b7511abf8176e1e4ed31867e66bae250e9a07e853fecacc52246267e72819334f7804a87dbfa8e9ddd9cea8acf1c2408a5a3f48492593249fe981485ad55dcdf21146050ac9b12a6020e6e2e796946bb630c7071ef1b92ea3d53d280e0e4501115f5da36f840dd273d3ad7afe4f1559e44a0ba1ad97874655811ec9793da8693cc07cfd15bb46b5938e0ca824d7a351dba80280a07e71db7035ae68136cc24ca3e7b54f301a07767404ec560759192d41dc569d24da62cf57cff60419d2f910290b84cbec12b7ed98f7bb50da51c982d1c5fa63553e3d66c1afdb5821a321b4afe96afc5ea819244193cc3be30334a526311bc63bdde6485db1cfdc1fbbc4c74bbc640ea1d45165ae5fb1df0e7d45a4f541910f577d417f7091adf4c799e817ea830f4571e4b84b482152fbbcbc3c4d49fbcf4646fe6d25820629c390873f21ad77edea6a37be8eb8959396981943785c3d3e57edf5018cdbe039e730e4918b3d884fdff09475b7ba2e7e552888c331dd8ba0386a4b9cd6849c653f64c8709385e9b8abf87524f2fdd322c28caa1e67819c5fe4a974ac20428692020790b8acb890c2c056b450f4b1f840dfce569053ad5f877de041e8c8b69988d8c84436dce53461369c3fd77da9135a9fb6b1c141486c5cdf9f46a835d8c90b267e1778c403d5761c152aa2a748a8691de2caa015938e762e5fe709453a6566e13e8bf91ab2d31059d6f8a6cf848a9c8d314516d6b9ac46e3b05fbd606f316f5fc5d22e839bfc0940b4b11293c952c0d8fffcd12246048899656c0eef6d6b3af7e915061f0aadc529f27a222d79cbee1405ff0da7deafe32ca7dd73d95ed702226b391747c707275a940bc8f53bf6211f4f4e75f902b51f3e689b8294cf0d9ff4f68126f7282922e6b278c87f458bf87e87d2a49fae9236f262a91d78bbf46eaf044aefc051a6e38c8d548cc749210ae6bd0a2ae4ba67fb98e5fef13a93728289a5728c0fa0eabfedc87fd6c0b011ea39e10e6568ea9e83f35ad15eb35456d30f86c9628b40f39ed91ff8ec7e66565a02a15cea35cf14b5982c16fa108ba4cb4a996f721ad4d3a95cac5df78e47aa058d6ee42026d9c0bc6ecc3b519c7950019f0f52b14e5c9b4c4df28c0e497b1135ceee119cc55c96fdc25a12fafd38bf2ffd1200a1138843c65a23bfaa2d750ae97675ceb72f7e788f690dfbcccf149f309ccb6ddf72aea09c5dd90fd6998591219973f6e48d14e9b8dfee051a54c5d0b99d417aee1aff89c8eb411409a003237558d61db381138978878dbb16ba1daa3b4e6afac7d7d8d3ae670345f3aee52cc4265f4d383f37fbc22edad3e932cb5967a2feba20e6d96ba74480124e4d00a2f9b81200105291844ba134751ef695c8aa8a54e646064eda6622276c2fca771e6fe755966aa665415d11b5c68f1bb6c46f5444dd37db66ba44e686c7889b7bc21b460a97759b4a3ea25efbfb6014dbb185c581440e1d2247a851d300538054455729cad900355345eb767f047e5e05f7f42e5b6f9d23b76954671834965f6fadd5bad28faaf5acdd580bfa0ba252e03de3beaefbd71b9cf377c88b14b311dde9c43cf4da3dc3a5974e434f8359814f52d4e1e7669b9b8902f982f349d6c38d0a7cb28f0eae37581249a9e121cca2c78334c3130e10d763c843442b246c90682cf7511c06958fc62b7cd580f079e8e9ae2617f7ac8a7439ccc4f56ed780a3e1845cec4a74a80ae2c6a8ef97f13ada1af46b62240d08bfd2f8e541e9ea9bc62dc087eb7dcf8dcbe16b4d4088723ede3832a8a3083d837d670247ddbf02127b3c12d471605be5eb90ea838f3e53176a04ac97d9048c02e29a6b724127232ee790c8f1495eac9ce9bece19e436c2064aa7e5891c962d26476b629aa33614afde502b15862a5ac1612ec9b65f1778025d1fb723c4c1fe3cc29a9dc193dfd9262b902eb0053daa0a33faa7a30d52da8749066f534970f99489a4991996e6483d7557ca88dd9ec3ee1bc3c1655e14fc8014570dfb8d2c339429e6ead95680db8aedc3b7a3ea39ca7a3b2bab4581f1259ee21d7857afa016fe6759dc048c574cd5f2d76ffeb2c12ea5ceb96ca5883810acfa998e353a38bbd570c3e878820ba4d2a5b0bc4cb75d9715b7761febfc691ff706c1594d549b08780a12397b699c8676b4c0a7ef0bf9e77cf22047e672ab1966e7fc71c161d94890b4ea3c975f3d76292c4f9cf54d0274028a4063b14812689b20060a5c185438eba5603298bf29895b0264209d6bcd766163b5248d4468c66d170714ff12c6c41261974e75ae796078afb01a2f13429e7b3280a0965baba9898a5b01edb79339f4e3e385d1b775a740b3106aa5d47e7cee677a9e713cd6a3ba6c7f70167ddf849956d93fefc9d54295a20b35476066058b21eb2dc64bfae7e28c366a98dfd3a0fc899ad311146a5442d6e9d624868f04a094a3d9cb0f944fe9b3e74703a0864fe25c8ac014174b3dacf63dc39259478388d6bdd69ecc1eb0c878b147c2e8765ecf43b4fe3d843c83063b407014a79d7e05fba5ca968a896e5c7fe4ed928215e955925aeb71f75e4046140e187edfb07d3c7d0feda8295fda7d14d1e5c428555786abd809b81ef54417517d6af9eaed1a96ee677ee95c1616e4769af2d2c89491040ee593f9714ca8e7be40b3812a11690066496709ea428347dc8145e3f666a0f59569fa416e026e387e1cd04032c7abae0235c009b965d4f84b29a5c743721fdbf7f4265dcb15a651ef233bc27b49cde76d8f45ad2c53f4b4a6ac958c4315a97206bd5c5d639299b1a890a6ad3ad8b78bdc1f5637aae307e0bcc7a2fb506a61814336d3c2092201bd15c33162a807c7fd93b5dc1221c28817712e9e979fba108e9c213c1e4ec3b1bf5a1650befcd194ffc477945faba8b86d17cb01a1d44005db7a43042538192c047922b44ec5b9937967b4a4b602c17b834209b7690aef41a4d1c317bba7210a6c1b6f53f2432ba81717143fa9df3dff41ced24a29b314bc5a8c96f5f6400a0d7c0979bd52effbc1f079b7ccd4e3e0911b07de4bd5a4f5c9e8b845f9f7e90c537b36a2d2a63a50ae401e56d645a1153b109a8fcca0a43d561fba2dbb51340c9d82b151e82d86fb6443fcb7565aee58b2948220a70f750af484ca52d4142174dcf89405baf183a76100525e23bc7202033725f922b9cd6b36c413497c6c4bacca72da5fdeac9fbe9ccb4d335688bd58dd69b1d18e2336c5ca739361377ce628a8f2a0cf41081105221ffb73befe170f31bf245f5c2abef5f18bf1f17859f635ee4b3ba0dc37f36976ff5668f2ca65ae1d6b84981336498565a06455486961dc17525595f7aef8a7e38440238f9332906e48f6fd5adbd02d56b76a5ffa5aca58c56c39434e3b0b44d5ffda797c442bbdc3ab3fcfeec30184a8dcd003431f627facf442f163a2a210a16cc0c8c8cf22990531d65edbdf22833b8a02184629c9b893d98ded882b42e2e7fec76fd065033254ed94461fabf6a009c7873a519197d4e0d1cfc21cd276d793a2bdff8e2c708627320f124513068bf5da5df02089e66a000e54856615bdd18b2eaf738d4b34d4552e977f99d0e270b209a4ecca5cf051885fbd7f0c15815d449d67ca3df12e2e5d57bef080ff7371901e8d7eea861a50b80454452f30d60a3ae94115d0a93c3b6663cd28ba3054e43658cea3214f87d54054a206dfb547cb10019036c5a2e29f0dddbb1f7af2fa25a3c7a78c1fac9457119244599accd2a9ba0f47088b8389ce9dc864cc22af0930e5c031dcfa205e0dcc65fd9ec757eb6b89ae8a9c0d57ba8f4828ef7f882fcade1e9619701e91239cc3857faff03a59cfcd23ff36257369f208bec61b627d310d101894c101d9db0ca0584ca4712022f7ccc4db2495dbc8064a115e2577c2771a47171bac9a8bb3518ef8b517bd578338de4de928ae7101f9b0947541a3603edf3bd79d7748b7df28249da1acfa8063aeadafa0d0f815d409919c02a244faf77e2d8858d10e4d184f5459225d0ba71f9057c0c069160de220824c425c0a2b6c36d007c59c3a2b7e3b7ece15072ceed8ed2c82072e9e5a925f74450f8084b0f39351e015e33c753d59a90bc03ea4276b80e9b9de3ecd850eb7afc7daeb4a1df9cf20d53cd01cb72b8b7ab82adc658ca3c59d0257a89e2f69cf862ee0a5aaba9fd4909e61a79679fe9416f0d044ae5cc1377aea25460f165d62713bd37655a16763c418ce89add1f32ef7cb872d379c749a4539e8ecdd1136e7c4ebbc827bdcddfe7dd10c9a50cd4e3142aa2494a25463848bf9c0313c9c0ef1d6783f111364f6a7b7e856435befa9e8cec86c6331c94b4aaf91f2bace4c19835d3f305c676af16056561417ab5ac9573696756df80f884b556e83a9bf4b8b59aaf4160683aedfcae6ad1070abc45e8dde08ae7864587e2335471eb890ee7896d7cfdc866bacbdbd3839317b3436f9b45617e073d99fcdd5bf6902e2ae96dd6447c299a185b90a39133aeab358299e5e9faf6589338bf16612dfdb38232093e6b59c6503eaad92861d87fd33f4e8a9dcfcc489842eb30c4572b4b364d8a74e2d174607bb2f7ba2ac32d3f99002cfa1bba03d6ade400b91464f9b7c01a9cda12233a45321619533699e4598f832585175ba5e40e4db5db048e0eea4c34bb6a6a037c91df87d03842860b1103c391ba9b0959880d6cea9045de5d635067754402f7a2568a082b4ad5e3e00ce8cffc9ba9f0cdb9ff4421f755e64c27d108d9ebcf3651862699fcdff4b873247c19af0c97736c139c2964d92e89023af131e3731d6ece99641ce7c179c4d4fca1fae5576ea935629e9c9e214f3e48c6bcdcf011512dce7b9a261063a92c9c03cd088e439aa914a87158548bee833760fa3c70edc64e901155c7fa62c359368a5be640598b00108e82ee1ba5f082aa28ae143608d5c9ac74991be0cac53a56561d270ba7b68e680bf3358e9e141ffcf0f2154432dc6fb7224b0c490a02f30da539c4d1e82cb0e616c9dff98b1860124a6422e5c77da693cd7fd393fa77ede743083be60e286c3eddd1d16a1730a45aa4fd477ac4cb300f69fc7cdc6991cdd449f86ab10d2dc3785a2fba544ef6a62b2e3551bdfbd77025e6713de10efc2de50c01baf5966f55a0d6a7cb17a85b032ea2ac92b7009cebc672de23726a1e678729ead5b9c4d4bb009ee3e966e269d26b29a65f5c018fdc0c26eda65216ca7c8446fa38063e51ee96b911d758e136b01373719e29bcc393431ecc237127a0760c15bf008d789b6d5da9dfa1150ed79658e7d0ed9fea986251eae90d6a285fdd64a002b0fa1ab62b4c680105e233f1f2e5adfd9bf56104b0c2f47938d00e4f6e9f22678e67de324f44e2ff224036faad26d188c50212eaabaf3b3d5b205a33eea7a9685493049c64cce0e517a1810c3f35f4de686871615eff6d720a93910a61bf2dc48621bfa00cf6eb190412c0e153cf67700f064ee9d4d338db8b575a48c682298d401cfbb18bcea3af35fa4bfac82be2a6364f181534dd8c1e3fce186c251a43719a806722eebb4ccdbd13c9eef8454775420ad319a523f6e41bb511d349bb00fd2773734c4e5e21f80e889f2df24e50e0c435d7c38431e353e9a83f5a56e7653dfa42ae2871083b153a2337cfab226cef9fafe41fb6b3148e19b184a962ec96162c2d51a1598961f5a78b05942a94f03a49f036271077ce7fcdf413df129a96c11c4f9c72d44781dd316ee33ce36f975f9430ab36a3b05f9c67a4d27b33052a1d766448adbc00d70871628a43fa5be008560b332f75ce1c90828903cecabc4eda45e0348e007afe6581656dbd71b121cac721a3fba9b2220ffcbaf83380b8b81fea47546bea2e61e26b866d6b142df940f2cf28b54c92f0c1294e0b6a22a91f2ef44bcd88c4384480d1914b0b3426aeb7089a278d7ea9ad7ac24e522804b1d86d60e659b470c4cafa8ec2bb89085de819ec4d9d1646102ba87e2d52ae4ed4fe455d229cda81db20d6cccecc17661e013a1332f66f0650940c633a2364be87efa98a0e99c4d629cf4a071c4a7e389e296ced39d75ef5e545905e50050640f50becf38a60ecb23b09d0f1313fadb737af3ba0af3e0a292f810aa786f2b084a62ffc7637b1f01720ddb62850f8cc53502ba26a8d1582765b3fdd0b7c30d8e760425e349971018b6f83231bc4a9dbe02a79053d0bf7086b82cc7890a85bfa17722d77f4a031a9d5f2e83738481bde0e4e4d885b3a546d3e549de042f0aa6cea250e7fd358d6c86dd45e45838ee7b8cba5404dd84a25bf39cecb2ca900a79c42b262e556d64b1b59779057e25d4f51debbb9fcc9e0a5fee465fd9c1eac687c7617b65ff6664b71106622562bb619fe8ea5fa51aeaf04bce070fece4f4bb615011f1b5f1ec11471f6f1482da2d381b805d0c651465dafe93091bc1f617a19cf2fac9ce78a2e20bdbf93439595451de094d2b61bf59aaf2f3a431025f4352d5d6271e45a43710caea1442fb00f93b780d85d7e039ea684faf0cb5dbddefb40022f1c3b21c13285cfe017f91eaabf51df3d8283012b82d0328150098412ff70ad97930e54e0a760220f93820ec9629a450bd383a8b9fd43c6cd1d492bf392ed605299561dde54433526ce9f114bf439b280c5fb6d7576befd220cef64db925593e5c56af8dca3972c4a24aa391294e9117548259ecc9226956de01f03521ab10d0dd93d6957f663caaf89b81c5a8799a51de9d32934008dc1236bd93c2d7357ed560643202559caafb56c8ad286dda88ab47c4bc7aa70dc80351467d6ae3be4b9cf916d454074b9996dcca6eb3f64a8ab04b5727c2d8d729b59a535ae7e20ea7657f8c1af803e285d5b3a56786d56d9a50ceb681d3015d51f8f2efbd69ef990594af5fd174529946e96b0b964ee989d567d6a4e49ca22f628f26b3bb1fbae2df4de21c700086008f9485cf964c3beaed1e0f518c5f0894e6b05fe00bc811dc13db08d0646b160a0fa4152da17dc3b0d7f55aff7acdfef4a8bebe80e1b554cde77b8dfec416ce704985ecc768d21af479ee519f1007e313b119fe0a516f2ed7632351a6c76aa004243c93cafd92f64264641da2fa2d2efe21c0591771df6a2ae4027c1e053a46f7e3327e8a7620a94f9dc0217df864810a9d4b359fa483a4dbd64f7e5b4bcb97131de2d5e176da4d51bc6627c6ca7a89ce1f4157077302638f2c0786a8b8a37dfe056282b6f3c1e4100b42de63dea1fbef31b8c1d71517a4f76192fb4761d82c2dbca33eb14dbcae4174b900b2a898b3b4b7963516a421b05374ccad0343f21c2bed3d648199cbb73b1c47ef1e4688eb1730da7cc893df1477d747e187e18383d38d9626ca6cc3584315cb294922a90a57d64bbcc805097322a25209757f5afac35d76a54fdba3c79244cd7d7272abb6878b2ccfe50c44b6e0a7706c08b1123135ca51a352d070004dbdcb6f4bbde4b9c48792fdefa7ca476f6384c0765279d3c06e2c071f138ee7b61633e771a34051b6d4caddf0ebef865c77f4d99ddc4fc73d417fa395cd39e9c5292a9a8ad83bf8a4438a1abbaf6034cebfffd954c5fbefbffcca8015b2f7ac6b9fd396255ce420d480674ee2a70750636733183d221b30b157da5e270afa7ac6e6cf70b583dd5d8ea64eb3bd8ab9f36a4a515a5c4e2ce2a1ba348b683cf86e73dba0cbdc9d618752dfc039275997e74e3221420311b7234fa17dba4edcc5ee0ac1fc49eecc48bea4550888828693278a77da700679037b31f7cdd59da0e475ebfc6096976751dfe76f9f3a63b783321b3905e0237a6688f798ef9fe9de3aa1f27d5ad5310bbca5014d37d707b6ea9511138f1e19a0bf5184b630f074d30044cc613fc1ec70ccdd86c8d37ce615539f92e8b4b0dc0655f007097676e85f0b4e8c3b6b635c49c7a3406c83c7c73c8d9bfd522684eec924520b19b4bec34b53d04bb18c74233db4ea4bdee13bc5169fd753978cf3bcb0a726927efe1139300f2ab9c676c9c1e096924e1e71efbcf5f370d4f8de2998e0414af52693d701d684131641d11d602b14722615253dbcf027a92429a2f7e39a75c1b9ad04d063e1be4c3bda61796039f06a42e30fcdbd2bebbd0faec0f9745b77fdd1ff3e21fec89075896933be8019226d638599bdc60eb85beaf53ddcc41e18fee1e740a3466a65aeeab4b62cdcae2393e0796046242a5e6a646d7762bd5aae456131deb7d40dd6ae90b4f9d16fccb71fc42c0494b491a02813d6ba8429101a29ae82a056448960033e6003339a0c5fa1dd2c7cc6832eb1d190e9fdee3701043b5c062de8b991f5b0e6c71073237cce9e80e94475a94a198d4242af63c565236998c95562fce3b8e2273a1d8897cff618ef034ccda62aad53d08b428ab037ea66afeead8b22fa147706dd8937e5b5927627d97eaa47c3100490f5fa329abb31409c4c424a80b9798a02a9827d5bb7147778dd7991ea9c7117fa0a34fd7efe3214cf48104126cfdec5c5700767bcd979565cdecbd966efd8d4f4befa1501ecf22285bacdc6593538ae80dfc6bde1ba9bc4a783aaf5c61bdf9ca7d4d5189ee184b94de396643b292efb736a0b4601359ab7b959f70961c69dd2045a416984aba62af9cf82cca1c1e18c37fc0479d497c73fc2aa1dcecf0c21a3e80184d405a3ebc95dcdafee11f54b5c7fe85aa228ca19a4db43ae44c2f5c1291b7eac326ed098e5fc89faa02ef1e18a26ee34873d1de351efb3209411862eeb4823c7f52a640ddc05e1bc21b810a6edfe16b2db40180311f9892007a2fef7d05b2a3bb676899f9c6e2192d38f93e0ee6902f1fca5db3694d74faa4b05d0d25b3d5100c46e227e3d01793de29405ad13464a57a78102aa62b6979ae817f4637ffcfed3c4b1ce30bcd6303f6caf666b69be159004614580ef7e433453ccb0ca48f300a81d0942e13f495a907f6ecc27eb3cf8f532245362ec05c88c85fe12d19182be7dceabe577c75849c6065084aec833c78222d9d70043fe63dcefdca4a1f52b45c5e7dbd2a66f67c1fff96b9480dde9d514dd9ee6962c6ed6b2bf05b5cfddea171b94fc9aebf216b2098eca5f51b84e69133ce28111d891f34b0a7f8f0950feebe8de89571f9ad69a73d0c638f7bdf1a67d092d99974f7a60f2184519b2a576fcf984a201d9f8e5bcbcc2e9a5d04095902bab65a1aaa80be54a86bf7baaa6280b61e5626461cdb4f7018562ff7bfd1a6210236993736e9f406eb1204b179aed513e20ad46ec2f906b05999c88e41ac97b54b9c8c20bfb13c06954977782dc6b71d495cc00f299c8c916595bc8df0d538cb1dbb0f4c8d5c454f68a28da59a345758924a4d6f01ccc6a55a09b0ccac8196bac7a3ec110cb0a8d5c40eed7cf8534cd99d89134c9731b147e0c929e054ee48531d8c296b9f13ffce4f2c86dc7cf2da5738d892d68bd515b5b5f8018ceb68f9ed4810bf8b5fc7b4408d0c7c5e671074971b4e806013c35a61b1e48381f68856a6eddc4ec29cd5be267b64483b48c3b4196477da62abde5fc173b27e77177a33df14f79a1fb13b6fd49c19f7b4a331d22f293b0733a6118d62a07bbdab6fd76cc9c34c400dbff5e314c55b8c070cba05795094392f702852e91f1473678f2046543787143dae0fee0a73d032cd660628eee1401c8437e164eea8d144f4f4cd5d8cfb9e9c7b880e44d99bf1aded2e8b9c60fed7b8366b5f00532cee66b24576eae82deb94b559fe4e8c39cd6d103ca61e45e12d2faed221efdbaf40932fd85a2aba33123b40219e6ce8274b4ea212c691e44f197546edf00b7148d7a21939c129857eb2b0516d82c6082d1cc029fe1c6dadf9c3b12427f0c83d4b0cdcf3ac352d50f8828f7b25ac6047270ea2107d3a0f2568536c4d56ae303ceedd7e577be772838ba76b9b96abd53145bce79fb00a8abb2b61217063ca4ff88f8d9b570d25ddbfc73cffe74440b6d6c5783650f35ae8dd019e03b0535b0305b377568b07a3aff7593f848938beaef74cde7d92b832273881e3c3f0060a13926df39929c06914e86b0a43a9fe086de71ab635e9ea85051f56ff5fe71a33563e81e7125362b7e792852d9bd0527d8aceae5ac28c0896c226b0af7a9da2a247713801128f14581353143e94a7255f07e9a97aac805641ab5f7fa0ffa3855fe5118a71d7c139f5858ec14979ad8b57f50f177dd69c97020065542bd96b99638bc553aff63cfbc4a9df5b713fe2e9aef430bcc1dc97a0cd9ccede2f28588cada3a0d2d83f3660d3a81ca6e785c06383937adf4b798caa6e8a9fbfa547b16d758d666581f33c1aec088f5698e2606be458b4aa0e0ddbb87b35d8f9bd8828e800a88bd7786bd4df895f816bc97f23f50988382c35a4fa9bb37a81af4b9b505655021f2d3b1b8e23fe73d7f7deaffae0a0ee1814294542f7aff629e6d74d8dce46fad10de64846c22033f1f666dd4572ea3ef174d74d939b38c813e1a08df0d9be07c7baf70104038f53053a56e9e62c167aba6ff33e99eaa49d1445f7e76bf5799a2d4a49af03ec7c53ca8993b56f2e91f4783530548b03aaed173cf5e45d329eb9c38e304202ce58999107b8d2903adc6cfca35a7499bc4262be3cccb946b11d37cc209e29b3691bdfdab840b714070a7186bac279dc7d83686bc1b662fd0987872d784eed80cdda0df3444a931f91afc6dc5b558be721706caf3a2ba793418338ccc11192e2c4fd6b5bb7db1d6aebd0ffdda561941c9c2acbb073f48cad333e0a00752aea273610502f52cbf9312aa776570dcaaafc8894a651de11d0b19d00dac01115b009a0dac9401dbf686b77f4401ada89c6061aa368202761f6522cba90fa2547204a83da9c736af7161439b1f9a28d169b5050495bb095445c7b9f9ea67527196867534a392cfd7a4c77d4fb7d42eb287432e24126c5f6514532bf0f571db422c6a13fb9d7e0ab3391d600b55d907d2c2248ba89f6d8af46dd2ded8bf37ac23868246b0389be01f4b680cff2a8b816a1475f4a6d2ad305aa2606d29d83e0ae969605aeca5f02e103e6b2dff67fc6d0272eeedda130235ad460a30fec3707a763ae860b526f73c95ca03a2454090a573ba87d42f380f456ec5c58fad8409b7df8b00cb27d5d838fb690c8da67f16fcab5685b189a97c21485228e6ca03deb8090df9cab6ea58ebc1b44909d74a1cf9815d27def59a87989537d01367fa0ee1145f68f5c90e49dfd0dd23646e316e7588397a7ea4042376dfd68e07e5ef6534c11732f143e84c10ecc9e3e2fec664f33aeeca425130d1e1b424ddcf4627dd4fd37880eeeb068967e2764d166d33058daf399da98a2a265e8bce83e5cb597d1a83bc41760bcd44f65ac4c7be99cfb3715d91df363da9e450ee113ddf9f0a3e8d45a2c0a11da370dc4bd774f6b9dc1feee3d091701bd146001ec247ab14bb4096715bb311954dd3fdab321cc8dd23a695442f516ccb4b7717f1fb3c37e9a6b628e38982d2335fd727845c9b0fd0b2756e85372bd91c5be6f75e3f2a45b09055cdab3be690eae5092e3e04a4a3ff23a276c225b5dff4d42bee5732ecb7e4bef2168bdedf5993813432ac036a7e9915eb919438abd1fd910846d52285aae9bb88451e31378a1589f4decb94cc201311059e5da15f0c849bd05718e2f54e571f59a1d8bfd3f6da433d5e11ceccc0abc5c7626ce7bab42e89b221f785c409282de545f3fceb19e498dbd321a810301debbdc4af95e5218e77fc2d9227b277684e7120a6f5cc64031e8e1ee9e8c7ec1c1c116981c16efdbcc4838a72207e0654de275c5acf692aad7e7f5b465b353dd9d0970290d6743b70649827c5bf73b09cc2a84eb16f667aa9878607a88d61155d3e00d862657f73e9c9bf363fc7a91592bbd7ff81f488b6d181a1abd58895d61c063e7c82157c2239d0f01964ad5c6d495a7bbb031dab1dcdcb12d7119d337a9ecc32447fd43761d6fa5689dcd83c3df4bf1126cdcbcb9ee699e2e17bb9f11fbfefbea096de9949a199af24358df340a08a585ac961cfd18c28a97bf8298bc0d23d8c749452a32e694b65e30a9472a3954ab30fe5324caa40a30463a3305193378fedf31f7cc0eb7ae784f0451cb9459e71dc73cbef9482447981aa18cde357aa201cacab83945e13216896857800b8e7650380fe3fa9723c18772aa21de09b0e0bc8794b18950195a4211b2022e0ec7f98d5fc9bc711fe5e4de16f65b67275f3d3c656c74acd88a98a203e1364d3aa0781d2644e90bc265ac5f2e4353d432904e3afa9783ad55207653dccad127f9c7017d51a8252f79ef398d8cb9a57a1e23310bc68a2be178bb05ba78ca71aaf48735421044c510f81429e919ec3ed3046c6eb6df0d8208049b167593e4b7367e5c2f72366071310c4ab1ac1872a38a2f196bed5a6047f0da2c8130fe8de49fc4d5dfb201f7611d8e213f4a37a324d17a1e9aa5f39db6a42b6f7ef93d33e1e545f01a581f3c429d15b1999ed179802d274de234594b32075dc724049b9bd7b45e0a28ff59f6e22053d25e0db802b6652f73e2d90c2a176b65104cb15fec10a69f4bab27bc61a910af6edaf7841c17fb4bf77afd1162388ee7eb1f8bb885456a239f083e11dc48752f00e014177819ece2844e095839e41053c1b9e7236712189e4d671b0b320dc2b1c601490335f277fab606b8d9fbee803bf9bd4cf9396a43a23e0a64e3594768d12951eb7cbb4ad4cbc66ba69b8d92a609c145642a5130c5cdb3592d7a886a6f2959729247032c0dfcf45b4841fcd72f6e9a2422631fc3466cf863e87154754dd4091d1a244265fea1dcd15c75dcbd4df3690dae85255acaf49384b492f2aa36143844ce7c9e0936d514008e00803b8593224fd44062053183282b8353dd2a61027a85a13b9c398a272f20c2dd142a56063e073c6a77149849a2201aaf92a9844c54ff0b6e0e09ed090e769fef99bde8b71b69c3722eb06eefa1bad335b3d4e1b99dd7bb555bc4da1a9301e3723721a8fcb6765f396adc4436db0316eee059e8bd2a2ce7fb24277cfcb33718ac76df1fa81e96f230594d158285ef7f8114fcbd6d2a28e8488ad34cc8e356cee7d0ddee35fe5471a6ae2674e394198317e9b61228d2564fe9b5beef82d3703a607253f31ef8ea1b365772df434226aee642651b3fa8ad9f7a60678389095fa14ae1203925f14f37dab6b79816edb82e6a301e5122da30d0ed5d5fc967bf29df7bca5fa512c2cf37904cf41bb6fee1e444fa883bd2da180f23dcdd1142b658119bb6a6fb6fe5235624d150033da2dca7ee87913b6fc3f7722bf85740999043c1c3502ecb8da9e33609a13172b585e291ab3ac856c255e869bbcfbe8664e49788736a4809e98fe71e7879e374ced22ac9e4e4a74c5598a3e29bcd9a262f0f235707c3f720bc367e31f147ff4a3dd59105b4104f5cea802de69cb30a55c040db1650a9dbfe5937be85f11f0a5b9f1790e4cfcd445224989637f97580a796e050791ad5a2f27af1803645d95df021a3c2d82eb8c2ca7ff2d1fe1248c888424d57b9cf154357489f87bc6a38e42eab7bed415e170493e68f2540275c68cf8fa402e3286c5ca8fe0a8f24e2f9596eecc77865b69136428dfe5a856dbcd6ab62ca248219074b0b6c0d2c0e76ff16ea8ffb78b99814b13765da9bd2cba3464322e7a8e6f26cd8244ddf47a44b965f1b88d3665ff519f2da6a67daca3310480be40658e46379d36d6952fa14a5fbbd70466cc7a39f0dc5e9d0240523ed668f357e7e89d8a184e00f87d29e452665b30a16aa1005f8a555d36f9e30188231d67d56bc7140558fa5ac540a745ff4fe5dad69b7f92d1b36f0d7a2571efa4e26a4179e112860b88fc98658a4bdbc59c7ab6d4f8057c35330c7a89ee145fa81f8bb624ae9efb2c32b17294a22aaafab88e5e9a0b4f489329c1366a2ed72cbaa33e3771c345250e21af7f5b476f80aa90daeba48a613b37abff23692b44f50d7c3a54bbc3582faa7218cc5584831511d0f69fe9c0b1845c12e8248270911c3596275efe7ccf78fd1ca8f68ff1cb25d85522a4cafcecae4ec75aec2f08be3752f1b24c639fde50173280140ad76285cab5069d2fba1e419e442837ba8dcce492901d0d897ea55a9464a3cf5039f479fa8b178b168685a88c5ac18d35d1cce387fe0a0c33bf64c3b6310e8429bfe475a99986b8d1a3e3bbd3569c9e09e4308138e71be25e092fdc9da03d5357421bc7280356a1381a6186d63a0ca8dd7f28d1e2d28828fc925e39ec45d1408e18c8165646434ad915e415f2478a92c7f2675591271b352e383ad71204e74f40d62aff253c484826a5aee5e4eed2f6ce0963a07d1b71c790dda7a49abd45305c67a0f7ab10d6994d0f6dfa0d4e3a713644a758a75e096a3b480811da478ee0acdc5d86eada573a2d648550dab612931f2037ee60aa25fe4782cde69ee9313e122ba22996a80c914314d89d7effb0b4e2b70975bfd2cb495264947b43e36689b0d2b7ed3eba201bb7256179997b94cd2afe8fbbbdf2bcba47a7429ce9b97c691edc31f27940806c343a05d7cc53af0de56bff3d6136ffac5b0cbfc6c5c0c30dc01a7ea3d56c20bd3103b178e3d3ae180068133239be84e4000e40d0372cdd96adc1547676f24001f5e670a6bb6e188c607708ea9666139527a8c1dd94ce4f071fd23c8b350c5a4bb33748c4ba111faccae0620efabbc8ee2782e24e7c0cfb95c5d735b783be9cf0f8e955af34a30e62b945c25f637176220cd9f3a66df315559d8263cf2a23a4ab5ab9a293131da190b63253154fede94d2873989049903809d7980a9f04ff9e027a1d6eebf3d6fc9590cf383b24fbea14253ac37b0d421263b716a34192516ea0837021a40b5966a06f5e54cf706ac4edba2044cf566d54ea5a19e8f6ae74bb8c2b04089f4786d3c6e7722a9e8dfe3cce6bab3e82d82a5688544c0c7b55dc31978b4de2ccb3b7d466d56101dfeda5c16e651fbac7b5ad608b96cf5e01eaec17a02182f96ccf5252e76373e68432d03e02ed6d789e59c6b60d790c2b0d1ce336838195c7975c1d4638a136ca5be41398e35a6624d2a7303a01e6472e09e3ebdb357336aafd18108c6c258495e62d4292e46218bd49e4c992ff998068114a105c1dc6c02139b408dbcf2dce06b68184296c2875183a26e2b428d52e5e7b30603704d20e62bddfdf58c86594395dd559e2fe5c2a0eefbdece7306e7fb472985f391bd6807ce87c4416e8c10cfd62dcd4b4592ac5d0413e87affa4e274c909c04dc66922cbc3d6d9305fe638eb23790a42be63e1b251ad6c94fdef07271ec0aada31db6c3e8bd32043f8be384fc6b694919d55edbe8d50f88aa81f94517f004f4149ecb58d10a473deb19880e7a514adc35525dcb9f6eed5beee264800858fc7506f93c8f51664db20d6c14ef56edd1fed152e4d8e897f0b94c8f5c3729beaef72aa6e24f7ad3e1870b3fbd13b2113bcb7b4aefed1ee215aa8ae6818127ed7091c8d59c2dff9f053d097ec94b93be9e7399e8ee73105a0b53454cb4eb0943220b2357d0fdbd5fbffc687831ad1ee1fd584325d90d8ea8ef3bf4908f235a991077544021524a9463d04f6d65ebbb692891bdd6c73c1cfab9fc4f42fcfaca32f4e9863582b11e036b925d22941c71e935c8e1f54f25a6424274ab07e7891873c3b1a27a6c40b805264597a6257f78d93e59f47c22513ded86ba47ae2a52ef2523540cf70f7a5b217461d1b1e58215515634d38faaa8bc058fd0d883357d617e8b6c8dca20191f1950ef0e36cb44ab4fffc755575215e370e3f0b463205da8c37175f020c1e5329af4651f495a68abc451ca4ee795cac52f8be79ee2c46139e015762bb13bacbf08472479ca950eae2718befe820a59db1dfb80c2c9145652684000cea553ec07ce7d8c9a9490d23bc6bc6446bf520136358eb0958dc4aa9e733164dd2d62e151f946107427bacc8e305cc07176c305cdb62ee226d6c02bd71b75a5228beb4714c33fd5ead6fda6dd3625faef5ba06074669716bbd3788d89bdde815959968092f76cc4eb9a97877a188fa3520e30d461da2501045731ca941461982883395937f68d00c644a573f7d2c9aa3fbde5a94f493fa2f3ed7389960c46f4c93860762528edf1558ecc62a8160173f5c01611a74b16d2b5b1c20345efed5bc49c6b7a2641dcf4380871ecaabd2cb43e445b9def0fac1ceda4ca335a5ad393076eefbbc49217c4941f0a22e9526a02bf1e702d6945831629612ec9007bb93a91f8ebb7b5d5beb7efb05671a53233bf188986a5a84b4eeb2e7ae30882b7fd186e5e527d1072f35adfa65f1faade6182d58738e9847399aff3321abededb81d70b599efe4bda3ddc44726e142579b8ceb02b06ecf130b717ff69c31fd1d0be31a4e5c8c9ab484df4845174fd29c40846365d66d45079c210159ddd7c634d1b83ae86c80a840a34804ec5007411c42b82a92afb85f775e6cc54e9f57275b26a42a762e06c44ca158c724b5a88aff6e9bf6161e96f0eb41a73290ea8c1d5a1829bc449323bbfd75fdb3a54e9328a2cb792ba5fb1fc8f5995de3ace354b00127239a0ee1ef4bb7ac96eda1c8896e4e149dc6a159befa12be0e83fc74557c97234ea6d93ec0d312f290ff791e0918bdf34d6505c9fd509bd5aaf4bedc48ac38b4f8eb87e90d84b5da4fa45b2f9cf4d5e7ca0a8b7eadc0577db5a27ec109b8a385fd382b7f0482cbb4aa00d96925caef6779d1a8cf7421c8a02ca691ac597d4fa6711df3008a615594f3259a1d7e0aa289ffe81e3c79be026e298eb04874a9634c05ef71f850994bffbf043451fb2c7b750d63829865dda071415c4657fb3fc90cb71faf0a783d3f8f6d57221a4312d55d5542616373feb2b0968a3a59e0e4dab494db170cc254468614ca9d8bd2637fcf9566d2e99896a1f91fa09331dfc3d2ce127826c2974cecabb8c735316b21a799638275c9b68ba7bfaa9d9d065287a2ca1872266518bf65c26b96a12ddcade72dc7009c1a9b06f45370bce5758e7104b19b4963d78f0b12a691288c3573544c90532d7bdc6124e9d24e6c1e6a90c55e28cddf11db308676e93db7ed601014cd6cbef75b924bff62f0b0c9553be42fbbefb951ab0b8e3f13fa8e83c0ec8cfb3baee2b75d734f4e0ed1d35e2cc0a0a778a1b9c66182273dce9879793eb012b54fb4e94992249aa7063350352182ccac4f8db5f5ff6c8092aba8852e225070816cde9fe15c48cd6898fd7ca5e1f761c2c94ac509ce0cf27e38feedf34791494be682b0996615fbd61465638f5b9b291b45e8fd68e67bed8a2e45fa9cbfadcbf2fcc58db836491d1a0daf9f59d87e1fc4ecb2ac6803ea6c56705cf5abe81f29553c73ce91375215ff4ed2a427554c9ba67e4f7664b71d76d99f0680d6b0938c6e0227818fb2f061e248823f1ab0b8d210002bf2de1a2339fbca49712ee3851e4276b9eff8f2aa88365a441507eef123be1520d4eba9dac5117f014d8f76a9a6839f8aab0f2f7db81bc0ebc0d08e5dab73e845314a0d6029e81d66ac5b8e7eb15580945b2798ee80c3bdf4209e24ea870a2c5d0525734feed0b3079775ce776c102e4965553d78e0217f1362101a62357d5f84ca2c9da16f3ebe57358ca897c27711e24f1df8acffa707cf699836250aebe60e55eb70d4c520e1ab8297cfea6ff5de91a212bc52fa460f1f87b8fac0da8ed2105e24e5a4b6f8601982132bfedb9c5133ac82b924ebbba6684c0d84f6fdec1db5c80817e53fb8374850de3d3c21104f51ea49f6d38bc7691fea64dc9e8ecabd38f855673bd92ff2888c5b7605084f710d79d9eb962297e4f6232b40e8f7feb2bc63814614d692c12de752408221eea98e67232d3b3295d3b535532115ccac8612c721851617526ae47a9c77bfc82e93f43a3f2ebf59ec5f8256254bd14081e5bb700c4f0ea304c08559f63b1254f51d5b89e63f81ad6166eadfbc31ac7047cd62741d27e9495477bea0d23b392d257658878ce1f666cf15e6f3a70465906d662e117df17e79e57c69f1f6f920d3e02d0ae1551c77776fff39a37d9529e10460ca66083bb1d7d1c5e08daa87a8d583bc0f575b53704b3d201bf934d992ce7a167b05f71721ef3a288780f059c503e8e292e0cb62b8342ef9f970942a250978cb3f1554bfc9a0bae804c5fada6d367a6eabc20e1ab884b00a128fd6c4f96b2f30a4bc1c1b3a51496edb163625cbff8825061050151f57fdb104cb0f88ea8e55643e62cc644beefc81b4112c1e72e4d314cbf61d72a32d524c3e138ccdafe04f020da532a7fa27467a8ee349d10429e0429fdee84aa0a7427692609621406a4cefbc5ff2ff2f502e79b6d17394f7a38bf1d260cfa8170749774376d71bbe0c93403dbb3f47dcfa2703f7c02228a80d9e5ca72b0ee67568331f14d9b5fc12270a096420d998a70c66162c088a36f8f48337563ca6b8afb89456d2a01d18ce4e44c7f493fcfa6b4a0ab686291c904509d4c63ec9c1734bc46086d38e11c90cb05b790bbe673b046f77acf66813ca8b792ac4e689d29a6356701191f1e013959ff3cf3784896b3da1110dd598f7cfd624ff76a05cc394136f06ef30098835e2266e3ae8f97ac7f2e55f0e1b4547423c03cde139f75b453f81100fd5104a9de277f8d830a6ea7512f18ccc3a0106d52a6f3168165f906dd7f15bf31f407eee5fb529558754393992c94f72a6ac9dbed9996957f26b854096dcaca90437f17b2e9eae93f360e6a04fa3fa40952307ff18981608d152666d7f74fcaaefa2bd490957d07c2adf0670c6ca7b10608456b93f5c0d5b85f12c8cc8cca630347131ec2229ce9ec71649739dd562ebbfc3f65c2fb5d4c409bab119c66c0ce5c5fd814ecb4cbedb3e6ab08a9b5bfac8df8826f0f807b28b6228e8d78233b1d8e42f017d732f51510d63893451d953bfb825ab54d5e7fd8dcb517451e61150be2702121248391fd9431ec26fac256844067c7c1468d278e69034ce8431b5d37251e2b6332552990554d019e9ce56dd54270aa288627aac662c7ae8c05db9b02a8a01096f1c6fa8d0f679de5c85b7cdad1b787fcb1781b1b5d58a39f7eaf320e72ee7415cd3c9b36bfb9a1a57a094ba5191c4403770688d51c781da6d2e983a85232f06c5d0e642f93801c81beaeb760e438dee27d748887ece1fe53160a4a58807356aab5db2f36f5a063cea8e88bdaa0457f15a0de5823162aa1ae1c7d4ebc68731dcb334643107405954275272f99b48ce706e2b0b2300b9d0ffd7c8605b052f2b1e54a87e14c879779a9d0014d342978ad50262cb9b41af239e24fe2f04f6775920183208eec2b35c78741287dabdf4873d4e618389ed306ce5dbc743f35f1a099e3c9f3d02b3e1110d21c7fbbbe4da1d331f48692c91491ed8adcb1dd26e27e20d604182f8591b42536f1fd493f7a3cc9cfd4aeafc06f75e2b7cab9c34415d1c0c3770cc45ad24601361a3c2ead944ed269634d7a07b1a8a0bcd16f4d01c82fbf8c96dfccb1c5a38ad41a041cf4714dd3ed091624973b009f5f367fba70abeb489e33af60a098581efd89293f7fcc4a8a8645a2ea53fa717aa3cb51ebc2fa1b41866fd20eaaeebb42ac115d0f89444843d20977b4570a659ceb91a031c23113441d2ecae8f7de2b11ec66c31c3450ea08a10c706c1e7ba66896371f0bca791382471eaf696aa86ea4514bdd1296d04d7f972d1b5908a2144a5778921445e1bb304183702673fe1abf240b420d87a17f7a5680bd530bb5ed2f149d6477e66dae5d5148afb7dbc5b0938d588424995724397592a9b9c2d476d6462d941d026afcac4e65c4db468572c5ea76dca61e48f21f6b8e7ab934db3f8d41eb229419685ba3e893357e4a4edc2184152742ebf9f4ff22afba35bc11efb3b8915eb1b6fb83dd453ae84889cf453b48b67dc08ba6d2cc5f520de2f7bb8d188392bbd3b8ba6f7ee9f08975d9a808692467e7e15bdbec8f74783f9400507f847d21cc3cd47e11dec097b8e640deab65af9dcf0039ff95765523cfed46a7b3ee7b8985c3afff181a95c1624fa2a454ae5b5309f39ce87c50c832d7c20923e6fb8147fb496d920dd95a53e7a0dd65d0b64e534973f6ad5167c117b866547aff5233b9e7e9c51c6638861492dc49dd1ed1723d23ca22905c61fbcb9f9b4573648c1df394def065de5b5e1d4d4c03cc748bbb737a3c0aaec0c2a12875b478f8b76b523c89026fe0b464b25dae62458b1a23c57675651a6c25914c866c75bb363ca224172569bf892830ef2bd308cff7a7fbe791ddbe25ae74f3d40dc1d515b2437bfaad2f8ec15c489c9ed1e10e7e8ef92685a151eb184c96c6d9b4dd3ad8d8fe91799651e0666f2411e3f2cea1a05985809c255b984ef8dd7a6ad94c861ebb02c97e345080e2c588635d6cafaf522ef635875a69b6c42b0d876869e89c';
const GT_POS = 44, GT_D = 32;
const GCACHE = new Array(GT_POS * GT_D);
function gEntry(j, d) {
  const i = j * GT_D + d - 1;
  let e = GCACHE[i];
  if (!e) {
    const off = i * 128;
    e = GCACHE[i] = [BigInt('0x' + GTABLE.slice(off, off + 64)), BigInt('0x' + GTABLE.slice(off + 64, off + 128))];
  }
  return e;
}
// k·G, 6-बिट के साइन वाले अंकों (-31..32) से: लगभग 43 जोड़
function mulG(k) {
  if (GTABLE.length !== GT_POS * GT_D * 128) throw new Error('GTABLE अधूरा है: कोड पूरा चिपका नहीं');
  let acc = [0n, 1n, 0n];
  let carry = 0;
  for (let j = 0; j < GT_POS; j++) {
    let d = Number((k >> BigInt(6 * j)) & 63n) + carry;
    if (d > 32) { d -= 64; carry = 1; } else carry = 0;
    if (d > 0) { const [x, y] = gEntry(j, d); acc = jAddAffine(acc, x, y); }
    else if (d < 0) { const [x, y] = gEntry(j, -d); acc = jAddAffine(acc, x, P - y); }
  }
  const [x, y] = toAffine(acc);
  if ((y * y - (x * x % P) * x - 7n) % P !== 0n) throw new Error('GTABLE खराब है: कोड पूरा चिपका नहीं');
  return [x, y];
}

function parseKey(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const h = strip0x(String(raw).trim());
  if (!/^[0-9a-fA-F]{64}$/.test(h)) throw new Error('चाबी का रूप गलत है (64 hex अक्षर चाहिए)');
  const d = BigInt('0x' + h);
  if (d <= 0n || d >= N) throw new Error('चाबी गलत है');
  return d;
}
const ADDR_CACHE = new Map();
function addressOf(d) {
  const k = d.toString(16);
  if (ADDR_CACHE.has(k)) return ADDR_CACHE.get(k);
  const [x, y] = mulG(d);
  const a = '0x' + bytesToHex(keccak256(concatBytes(bigToBytes(x, 32), bigToBytes(y, 32))).slice(12));
  ADDR_CACHE.set(k, a);
  return a;
}
function checksum(addr) {
  const a = strip0x(addr).toLowerCase();
  const h = bytesToHex(keccak256(enc.encode(a)));
  let out = '0x';
  for (let i = 0; i < 40; i++) out += parseInt(h[i], 16) >= 8 ? a[i].toUpperCase() : a[i];
  return out;
}

// ECDSA हस्ताक्षर. k (nonce) तय तरीके से बनता है: keccak256(टैग ‖ चाबी ‖ हैश ‖ गिनती)।
// Ed25519 जैसा तरीका: हर संदेश का अलग, गुप्त k, और किसी रैंडम नंबर पर निर्भर नहीं।
const NONCE_TAG = enc.encode('AIC-ECDSA-NONCE-v1');
function secretK(d, hash32, ctr) {
  const c = new Uint8Array(4);
  new DataView(c.buffer).setUint32(0, ctr);
  return bytesToBig(keccak256(concatBytes(NONCE_TAG, bigToBytes(d, 32), hash32, c)));
}
function signWithK(hash32, d, k) {
  const z = bytesToBig(hash32) % N;
  const [rx, ry] = mulG(k);
  const r = rx % N;
  if (r === 0n) return null;
  let s = invMod(k, N) * ((z + r * d) % N) % N;
  if (s === 0n) return null;
  let rec = Number(ry & 1n) | (rx >= N ? 2 : 0);
  if (s > N / 2n) { s = N - s; rec ^= 1; }
  if (rec >= 2) return null;
  return { r, s, recovery: rec };
}
function signHash(hash32, d) {
  for (let ctr = 0; ctr < 64; ctr++) {
    const k = secretK(d, hash32, ctr);
    if (k === 0n || k >= N) continue;
    const sig = signWithK(hash32, d, k);
    if (sig) return sig;
  }
  throw new Error('हस्ताक्षर नहीं बना');
}

// ---------------- RLP और EIP-1559 ट्रांजैक्शन ----------------
function rlpLen(len, offset) {
  if (len <= 55) return Uint8Array.of(offset + len);
  const lb = minBytes(BigInt(len));
  return concatBytes([offset + 55 + lb.length], lb);
}
function rlp(item) {
  if (Array.isArray(item)) {
    const payload = concatBytes(...item.map(rlp));
    return concatBytes(rlpLen(payload.length, 0xc0), payload);
  }
  if (item.length === 1 && item[0] < 0x80) return item;
  return concatBytes(rlpLen(item.length, 0x80), item);
}
async function signTx1559(tx, d) {
  const fields = [
    minBytes(tx.chainId), minBytes(tx.nonce), minBytes(tx.maxPriorityFeePerGas), minBytes(tx.maxFeePerGas),
    minBytes(tx.gasLimit), hexToBytes(tx.to), minBytes(tx.value || 0n), hexToBytes(tx.data || '0x'), [],
  ];
  const hash = keccak256(concatBytes([2], rlp(fields)));
  const sig = signHash(hash, d);
  const signed = concatBytes([2], rlp([...fields, minBytes(BigInt(sig.recovery)), minBytes(sig.r), minBytes(sig.s)]));
  return { raw: '0x' + bytesToHex(signed), hash: '0x' + bytesToHex(keccak256(signed)) };
}
// ==== SIGNING : end ====
