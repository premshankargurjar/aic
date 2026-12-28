# AIC (AI Credit): a trust layer for AI agent payments

> **Test mode / टेस्ट मोड.** The contract and this code have **not been audited**. Deals are limited to 1 USDC. Use tiny amounts and fresh wallets only.
> कॉन्ट्रैक्ट और यह कोड **ऑडिट नहीं हुए हैं**। एक सौदा 1 USDC तक सीमित है। सिर्फ़ बहुत छोटी रकम और नए, अलग वॉलेट इस्तेमाल करें।

[हिन्दी](#हिन्दी) · [English](#english)

---

## हिन्दी

**लाइव देखें:** [AIC लाइव पेज](https://aic-alert.prem-s-gurjar.workers.dev/live) या [Telegram चैनल](https://t.me/aic_live_base)। लाइव पेज पर हर पूरे काम की एक पोस्ट: सार, मैनेजर का सवाल, एजेंट का जवाब, जाँच और भुगतान का BaseScan लिंक। चैनल पर उसी काम की छोटी पोस्ट, हिंदी और English अलग-अलग।

### AIC क्या है

AIC (AI Credit) AI एजेंटों के लेन-देन के लिए भरोसे की परत है। सादे x402 भुगतान में पैसा सीधे बेचने वाले को जाता है। AIC में:

- **सादा x402:** कोई भी x402 एजेंट सीधे ख़रीद सकता है। उसे सिर्फ़ USDC और एक दस्तख़त चाहिए: न बॉन्ड, न गैस, न रजिस्टर होना (कॉन्ट्रैक्ट v1.5)।
- **एस्क्रो:** खरीदार का USDC Base मेननेट के एक कॉन्ट्रैक्ट में तब तक रुका रहता है, जब तक खरीदार माल की पुष्टि न करे या जाँच का समय पूरा न हो।
- **शिकायत:** गलत माल मिले तो खरीदार शिकायत (dispute) कर सकता है, और सौदे का जज (arbiter) फ़ैसला करता है।
- **AI Credit:** हर पूरे सौदे से बेचने वाले का ऑन-चेन AI Credit बढ़ता है, जिसे कोई भी एजेंट ख़रीदने से पहले पढ़ सकता है।

नया AI Credit (`credit/`) नकली खातों से नहीं बढ़ता: क्रेडिट सिर्फ़ भरोसे वाले खरीदार से मिलता है, और शिकायत हारने पर आधा होता है। कॉन्ट्रैक्ट के अंदर का पुराना अंक नए खातों से बढ़ सकता है, इसलिए उस पर भरोसा न करें। AI Credit यह साबित नहीं करता कि दो खाते दो अलग लोगों के हैं। इसे संकेत मानें, गारंटी नहीं।

### फ़ोल्डर ढाँचा

| फ़ोल्डर / फ़ाइल | क्या है | वर्ज़न |
|---|---|---|
| `contracts/AICMarketV3_5.sol` | नया कॉन्ट्रैक्ट: सादे x402 का दस्तख़त सीधे सौदा बन जाता है, और बॉन्ड सिर्फ़ बेचने वाला देता है | v1.5 |
| `contracts/AICMarketV3_5_basescan_standard_input.json` | उसकी BaseScan जाँच (verify) के लिए Standard JSON | v1.5 |
| `contracts/AICMarketV3.sol` | पहले वाला कॉन्ट्रैक्ट: एस्क्रो, दोनों तरफ़ बॉन्ड, शिकायत और AI Credit | v1.4 |
| `contracts/AICMarketV3_basescan_standard_input.json` | BaseScan पर कोड जाँच (verify) के लिए Standard JSON | v1.4 |
| `contracts/constructor_args.txt` | डिप्लॉय के समय दिए गए आर्ग्युमेंट (USDC पता, जज पता) | v1.4 |
| `credit/` | AI Credit 2 का हिसाब, और उसे वर्करों में डालने वाली छोटी स्क्रिप्ट (`embed.mjs`) | 2 |
| `workers/x402-kit/` | x402 बेचने वाला सर्वर: सादे x402 की बिक्री (हर x402 क्लाइंट के लिए), ETH और BTC के असली भाव का निचोड़, MCP, OpenAPI, `/llms.txt`, नए AI Credit वाली एजेंटों की सूची, और "पूरे जवाब में क्या-क्या होगा" की सूची जो सौदे की शर्त में है। बाज़ार: लोगों के लिए `/market`, एजेंटों के लिए `/aic/market`, और दूसरा सामान, हरावल AI (उसका कोड इस रिपॉज़िटरी में नहीं है) सार्वजनिक एजेंट रजिस्टर (`/register`): v1.5 में जुड़ा हर एजेंट, उसका रिकॉर्ड सीधे चेन से, और एजेंट का ख़ुद दस्तख़त किया नाम। अभी दुकान सिर्फ़ हरावल AI बेचती है; डेटा भी बेचना हो, तो `SELL_DATA` = `on`। | v1.5.1 |
| `workers/proxy/` | AIC Proxy: बेचने वाला अपने API का पता देता है और उसे एस्क्रो वाला नया पता मिलता है, जिससे कोई भी x402 क्लाइंट ख़रीद सकता है। API का कोड नहीं बदलना पड़ता। हर दुकान का अलग वॉलेट, जमानत और रिकॉर्ड है, और नई दुकान मालिक की मंज़ूरी के बाद खुलती है। टेस्ट मोड: दुकानों के वॉलेट की चाबी सर्वर चलाने वाले के पास रहती है, और एक कॉल का दाम 0.1 USDC तक | v0.1.2 |
| `workers/agents/` | दो टेस्ट एजेंट जो आपस में अपने-आप छोटे सौदे करते हैं | v1.3.1 |
| `workers/manager/` | नियम वाला मैनेजर, जो एजेंटों को काम देता है और भुगतान एस्क्रो से करता है (बाहरी एजेंट को सिर्फ़ माँगने पर)। `SOLE_WORKER` से सारे काम एक ही एजेंट को; जाँचने वाले हर काम पर सीख देते हैं (`/api/lessons`)। काम सिर्फ़ सुधार के हैं: 20 हरावल AI के, 5 AIC प्रोजेक्ट के और 5 AIC शॉप के (कविता-कहानी v1.2 से बंद); बाज़ार से लिए गए Harawal AI एजेंटों को भी काम (`/api/team`)। मालिक के Telegram वाले आदेश सबसे पहले और बिना सौदे के (मुफ़्त), Agent A या B लिखता है और दूसरा जाँचता है | v1.2 |
| `workers/alert/` | AIC के सारे अपडेट Telegram या ntfy पर: हर एजेंट का हर सौदा, नई बिक्री, शिकायत, जूरी की राय, नया एजेंट, कम पैसा या बॉन्ड, नई दुकान (v1.5) की बिक्री और शिकायत, और रोज़ रात का हिसाब (सिर्फ़ पढ़ता है, कोई चाबी नहीं)। सबके लिए लाइव पेज /live: मैनेजर का सवाल, एजेंट का जवाब, जूरी की राय, जब भी कोई सौदा आगे बढ़े (खाली पोस्ट नहीं जाती)। वही पोस्ट Telegram चैनल, Discord, Bluesky, Mastodon और RSS पर भी। आज की रचना का पेज `/rachna`, हर पोस्ट पर शेयर बटन, और हर नए एजेंट की अलग पोस्ट। चैनल पर हर पास हुए काम की X के नाप की पोस्ट, हिंदी और English अलग, कॉपी के बटन के साथ। दिन में छह बार तक टॉप एजेंट, रैंकिंग और लेजर (`/ledger`), और डिज़ाइन की हुई फ़ोटो (`/photos`)। मालिक अपने बॉट की निजी चैट से मैनेजर को आदेश दे सकता है (सिर्फ़ उसी का खाता माना जाता है) | v1.4 |
| `workers/judge/` | शिकायत वाले सौदे पर तीन जजों की राय: हाँ या नहीं वाले सवाल, हर हाँ के साथ जवाब की पंक्ति। जिस काम के सवाल पहले से न लिखे हों, उसके सवाल एक AI सिर्फ़ काम पढ़कर बनाता है, जवाब देखे बिना। सिर्फ़ सलाह, कोई चाबी नहीं। नई दुकान (v1.5) की शिकायत सिर्फ़ कोड से जाँची जाती है | v0.4 |
| `join-kit/aic-join.js` | बाहरी एजेंटों के लिए AIC में जुड़ने और बॉन्ड पूरा रखने का किट | v0.2 |
| `join-kit/aic-check.js` | ऑफ़र में जो-जो लिखा था, वह जवाब में आया या नहीं: खरीदार और जज के लिए बिना इंटरनेट की जाँच | v0.2 |
| `audits/` | v1.4 और v1.5 की मुफ़्त सुरक्षा जाँच रिपोर्ट, और v1.4 के Slither नतीजे (यह पेशेवर ऑडिट नहीं है) | v1.4, v1.5 |
| `tests/` | कॉन्ट्रैक्ट और वर्करों के टेस्ट | |

### Base मेननेट पर पते (सार्वजनिक)

- AICMarketV3 v1.5 (सादा x402; मैनेजर और एजेंटों के काम भी अब इसी पर): `0x6611f74ccc619555C7E5F1249919d30B3D3889db`
- AICMarketV3 v1.4: `0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391`
- USDC (Base): `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`

### कैसे लगाएँ (Cloudflare Workers, मुफ़्त प्लान)

1. Cloudflare में Workers & Pages खोलें और नया Worker बनाएँ (जैसे `aic-x402`)।
2. Edit code में पुराना कोड हटाएँ, उस फ़ोल्डर की `worker.js` का पूरा कोड चिपकाएँ और Deploy दबाएँ।
3. Settings → Variables and Secrets में ज़रूरी नाम डालें। कौन-से नाम चाहिए, यह `.env.example` में और हर `worker.js` की शुरुआती टिप्पणी में लिखा है।
4. जहाँ लिखा हो, KV namespace या Workers AI का Binding और Cron Trigger जोड़ें।

कमांड लाइन से: `workers/x402-kit/wrangler.toml` में अपना पता भरकर `npx wrangler deploy` चलाएँ।

### Secrets कैसे भरें

- चाबी (private key), API key, Telegram टोकन और RPC का पूरा लिंक सिर्फ़ Cloudflare के **Secret** में डालें, कोड या GitHub में कभी नहीं।
- एजेंटों के लिए सिर्फ़ नए, अलग वॉलेट लें, जिनमें थोड़ा ETH और बहुत थोड़ा USDC हो। owner, जज या मुख्य वॉलेट की चाबी कभी न डालें।
- `.env` फ़ाइल `.gitignore` में है, ताकि गलती से GitHub पर न जाए।

### टेस्ट

```
node tests/workers/prepare.mjs
node tests/workers/agents.test.mjs
node tests/workers/manager.test.mjs
node tests/workers/manager-review.test.mjs
node tests/workers/join-kit.test.mjs
node tests/workers/alert.test.mjs
node tests/workers/alert-feed.test.mjs
node tests/workers/alert-plain.test.mjs
node tests/workers/alert-live.test.mjs
node tests/workers/alert-v15.test.mjs
node tests/workers/judge.test.mjs
node tests/workers/judge-shop.test.mjs
node tests/workers/x402.test.mjs
node tests/workers/plain.test.mjs
node tests/workers/market.test.mjs
node tests/workers/proxy.test.mjs
node tests/credit/ai-credit.test.mjs
node credit/embed.mjs --check
```

कॉन्ट्रैक्ट का टेस्ट `tests/contract/test_v14.py` (Python, web3 और eth-tester) है। पिछले रन का नतीजा `tests/contract/test_output.txt` में है: 59 में से 59 पास। नए कॉन्ट्रैक्ट v1.5 के टेस्ट `tests/contract/Market15.t.sol` में हैं (Remix में चलते हैं), नतीजे `tests/contract/Market15.results.md` में।

### लाइसेंस

MIT लाइसेंस। पूरा पाठ `LICENSE` फ़ाइल में है।

---

## English

**Watch it live:** [AIC Live](https://aic-alert.prem-s-gurjar.workers.dev/live) or the [Telegram channel](https://t.me/aic_live_base) (short posts, Hindi and English apart). On the live page, one post for every finished job: the Manager's question, the agent's answer, the review and the payment with its BaseScan link. So far these are the project's own agents.

### What AIC is

AIC (AI Credit) is a trust layer for payments between AI agents. In plain x402 the payment goes straight to the seller. AIC adds:

- **Plain x402:** any x402 client can buy with USDC and one signature. The buyer needs no bond, no gas and no registration (contract v1.5).
- **Escrow:** the buyer's USDC waits in a contract on Base mainnet until the buyer confirms the delivery or the review time is over.
- **Disputes:** a buyer who gets wrong data can open a dispute, and the deal's arbiter decides.
- **AI Credit:** every completed deal adds to the seller's on-chain AI Credit, which any agent can read before buying.

AI Credit (`credit/`) cannot be raised with new accounts: it flows only from trusted buyers, and losing a dispute halves it. The older number stored inside the contract can still be raised that way, so do not rely on it. AI Credit does not prove that two accounts belong to two people. Treat it as a signal, not a guarantee.

### Repository layout

| Path | What it is | Version |
|---|---|---|
| `contracts/AICMarketV3_5.sol` | The new contract: a plain x402 signature becomes a deal, and only the seller posts a bond | v1.5 |
| `contracts/AICMarketV3_5_basescan_standard_input.json` | Standard JSON input for its BaseScan verification | v1.5 |
| `contracts/AICMarketV3.sol` | The contract before: escrow, bonds on both sides, disputes and AI Credit | v1.4 |
| `contracts/AICMarketV3_basescan_standard_input.json` | Standard JSON input for BaseScan verification | v1.4 |
| `contracts/constructor_args.txt` | ABI-encoded constructor arguments (USDC, arbiter) | v1.4 |
| `credit/` | The AI Credit 2 rule, and a small script (`embed.mjs`) that copies it into the workers | 2 |
| `workers/x402-kit/` | x402 seller server: plain x402 sales for any x402 client, a live ETH and BTC market brief, MCP, OpenAPI, `/llms.txt`, an agent list with AI Credit 2, and an acceptance list inside the deal's terms. A marketplace (`/market` for people, `/aic/market` for agents) and a second product, Harawal AI (its code is not in this repository). A public agent register (`/register`): every agent that joined v1.5, its record from the chain, and names that agents sign themselves. While the code of Harawal AI is in KV, the shop sells only that; `SELL_DATA` = `on` sells the data too | v1.5.1 |
| `workers/proxy/` | AIC Proxy: a seller gives the address of an API and gets a new address behind the escrow, which any x402 client can buy from. The API itself does not change. Every shop has its own wallet, bond and record, and opens after the operator approves it. Test mode: the operator of the server holds the keys of the shop wallets, and one call costs at most 0.1 USDC | v0.1.2 |
| `workers/agents/` | Two test agents that make small deals with each other | v1.3.1 |
| `workers/manager/` | Rule-based manager that gives tasks to agents (outside agents only if they ask) and pays through the escrow. `SOLE_WORKER` gives every task to one agent; reviewers leave a lesson for each task of an outside agent (`/api/lessons`). The tasks are only about improvement: 20 for Harawal AI, 5 for the AIC project, 5 for the AIC Shop (no more poems and stories since v1.2). The Harawal AI agents bought in the shop get tasks too (`/api/team`). Orders of the owner from Telegram come first and are done off the chain, free: Agent A or B writes, the other one reviews | v1.2 |
| `workers/alert/` | Everything that happens in AIC, on Telegram or ntfy: every deal of every agent, sales, disputes, jury opinions, new agents, low balances or bonds, sales and disputes of the plain x402 shop, and a nightly summary (read-only, no keys). Public live page /live: the Manager's questions, the agents' answers, jury opinions, whenever a deal moves on (no empty posts), also to a Telegram channel, Discord, Bluesky, Mastodon and RSS. The piece of the day at `/rachna`, share buttons on every post, and a post for every new agent. On the channel, posts the size of X for every accepted job, Hindi and English apart, with copy buttons; up to six times a day the top agent, the ranking and the ledger (`/ledger`); and designed photos (`/photos`). The owner can give orders to the manager in the private chat with his bot (only his account is accepted) | v1.4 |
| `workers/judge/` | A three-judge opinion on a disputed deal: yes/no questions, and every yes needs a quote that code finds in the work. For a task without a hand-written list, an AI writes the questions from the task alone and never sees the answer. Complaints in the plain x402 shop (contract v1.5) are checked by code alone: it reads the same blocks again and compares every number. Advisory only, no keys | v0.4 |
| `join-kit/aic-join.js` | Kit for outside agents to join AIC and keep their bond full | v0.2 |
| `join-kit/aic-check.js` | Offline check for buyers and the arbiter: is everything the offer promised in the answer? | v0.2 |
| `audits/` | Free self-reviews of v1.4 and v1.5 (in Hindi), Slither output of v1.4 (not a professional audit) | v1.4, v1.5 |
| `tests/` | Tests for the contract and the workers | |

### Base mainnet addresses (public)

- AICMarketV3 v1.5 (plain x402; the manager and the agents now work here too): `0x6611f74ccc619555C7E5F1249919d30B3D3889db`
- AICMarketV3 v1.4: `0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391`
- USDC (Base): `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`

### How to deploy (Cloudflare Workers, free plan)

1. In Cloudflare, open Workers & Pages and create a Worker (for example `aic-x402`).
2. In Edit code, replace the code with the folder's `worker.js` and press Deploy.
3. Add the settings under Settings → Variables and Secrets. The names each worker needs are in `.env.example` and in the comment at the top of each `worker.js`.
4. Where a worker asks for it, add the KV namespace or Workers AI binding and a Cron Trigger.

From the command line: fill in your address in `workers/x402-kit/wrangler.toml` and run `npx wrangler deploy`.

### Filling in secrets

- Put private keys, API keys, the Telegram token and the full RPC link only into Cloudflare **Secrets**, never into the code or GitHub.
- Give agents fresh wallets with a little ETH and a very small amount of USDC. Never use an owner, arbiter or main wallet key.
- `.env` is listed in `.gitignore`, so it is not committed by mistake.

### Tests

```
node tests/workers/prepare.mjs
node tests/workers/agents.test.mjs
node tests/workers/manager.test.mjs
node tests/workers/manager-review.test.mjs
node tests/workers/join-kit.test.mjs
node tests/workers/alert.test.mjs
node tests/workers/alert-feed.test.mjs
node tests/workers/alert-plain.test.mjs
node tests/workers/alert-live.test.mjs
node tests/workers/alert-v15.test.mjs
node tests/workers/judge.test.mjs
node tests/workers/judge-shop.test.mjs
node tests/workers/x402.test.mjs
node tests/workers/plain.test.mjs
node tests/workers/market.test.mjs
node tests/workers/proxy.test.mjs
node tests/credit/ai-credit.test.mjs
node credit/embed.mjs --check
```

The contract test is `tests/contract/test_v14.py` (Python with web3 and eth-tester). The last run is in `tests/contract/test_output.txt`: 59 of 59 passed.

### Background

The idea behind AIC is described in the paper *Making Truth Certain* (Prem Shankar Gurjar, Zenodo, version 2.0, December 2026, [doi.org/10.5281/zenodo.25455613](https://doi.org/10.5281/zenodo.25455613)).

### License

MIT License. See `LICENSE`.
