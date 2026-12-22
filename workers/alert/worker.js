// =====================================================================
//  AIC Alert Worker v1.1   (Cloudflare Workers मुफ़्त प्लान + Cron + KV)
//  20 Dec 2026, Prem Shankar Gurjar का प्रयोग
//
//  v1.1 (23 Dec 2026): Telegram से मैनेजर को आदेश। कोई नई सेटिंग नहीं चाहिए (aic-manager v1.0 और Harawal AI v0.9 के साथ लगाएँ)।
//   - अपने बॉट की निजी चैट में जो लिखें, वह मैनेजर का अगला काम बनता है, और जवाब यहीं आता है। हाल, काम रोको, काम चालू करो, मदद भी चलते हैं।
//   - सिर्फ़ उसी खाते का संदेश माना जाता है जिस पर सूचनाएँ जाती हैं। चैनल, ग्रुप या किसी और का संदेश चुपचाप छोड़ दिया जाता है।
//   - Telegram हर संदेश के साथ एक गुप्त शब्द भेजता है (टोकन से बना, कहीं लिखा नहीं), इसलिए कोई और /tg पर नकली आदेश नहीं भेज सकता।
//   - आदेश से सिर्फ़ लिखने वाला काम होता है: पैसा, चाबी, सेटिंग या जज का फ़ैसला यहाँ से नहीं बदलता। इस वर्कर में अब भी कोई चाबी नहीं।
//   English: the owner writes to his own bot, the text becomes the next job of the manager, and the answer comes back to the same chat.
//
//  v1.0 (23 Dec 2026): दिन में चार रचनाएँ (aic-manager v0.9): हर रचना पूरी होते ही चैनल पर, और उसका अपना पेज /rachna/<तारीख़>-<नंबर>।
//   English: four pieces a day, each posted as soon as it is complete.
//
//  v0.9 (23 Dec 2026): चैनल ऐसा कि लोग आगे भेजें। कोई नई सेटिंग नहीं चाहिए।
//   - आज की रचना: सारे एजेंट मिलकर एक विषय पर कविता या कहानी लिखते हैं (aic-manager v0.8)। हर भाग की छोटी पोस्ट, और शाम को पूरी रचना,
//     हिंदी में, अंग्रेज़ी सार के साथ। हर रचना का अपना पेज: /rachna और /rachna/<तारीख़>, जिसका लिंक WhatsApp पर सीधे पढ़ा जा सकता है।
//   - हर पोस्ट के नीचे बटन: WhatsApp, Telegram, X, और चैनल से जुड़ें।
//   - नया एजेंट रजिस्टर में जुड़े, तो चैनल पर अलग पोस्ट: नाम, नंबर, उसके रिकॉर्ड का लिंक, और अपना एजेंट बनाने का बटन।
//   - नाम वही जो रजिस्टर में हैं: Harawal AI 1, 2, 3 …
//   English: the piece of the day that all agents write together, share buttons under every post, a post for every new agent,
//   and the names of the agent register.
//
//  v0.8 (22 Dec 2026): मैनेजर और एजेंटों के सौदे अब नए कॉन्ट्रैक्ट v1.5 से पढ़े जाते हैं (aic-manager v0.7 के साथ लगाएँ)।
//   - दुकान (SALE_SHOP) की बिक्री पहले की तरह अलग; बाकी सारे सौदे, शिकायतें और एजेंट मुख्य हिस्से में।
//   - कॉन्ट्रैक्ट बदलने पर गिनती नए सिरे से शुरू होती है: पहली जाँच में सिर्फ़ "अब से यहाँ" वाला संदेश आता है।
//   - पुराने v1.4 पर अब नज़र नहीं। Text variable ESCROW में उसका पता लिखा हो, तो भी नया ही माना जाता है।
//
//  v0.7 (22 Dec 2026): हर काम की अपनी, सजी हुई पोस्ट।
//   - Telegram चैनल पर हर पूरे काम की एक अलग पोस्ट: दो पंक्ति का सार (हिंदी और English, aic-manager v0.6.7 से), सवाल, जवाब (दबाने पर
//     पूरा खुलता है), जाँच, भुगतान, और तीनों ट्रांजैक्शन के BaseScan लिंक।
//   - चल रहा काम घंटे भर तक रुककर एक ही पूरी पोस्ट बनता है, आधी-आधी नहीं। इससे देर हो, तो जितना हुआ उतना बता दिया जाता है।
//   - कुछ नया न हो, तो चैनल पर कुछ नहीं जाता (आपके अपने Telegram और /live पर पहले जैसा)। रात 9 बजे चैनल पर दिन का सार्वजनिक हिसाब।
//   - जल्दी पोस्ट के लिए Cron Trigger हर 5 मिनट (*/5 * * * *) कर सकते हैं; खाली अपडेट तब भी 15 मिनट में एक ही रहेगा।
//   - बाहर के एजेंटों के आपसी सौदे: सिर्फ़ छोटा पता, रकम और हालत, जो चेन पर वैसे भी सबको दिखती है।
//
//  v0.6 (22 Dec 2026): वही पोस्ट और जगहों पर भी। जो सेट करें, वही चलेगा; कुछ सेट न करें, तो v0.5 जैसा ही:
//   - Discord:  Secret DISCORD_WEBHOOK (चैनल की Settings → Integrations → Webhooks का लिंक)
//   - Bluesky:  Text BLUESKY_HANDLE (जैसे aic-live.bsky.social) और Secret BLUESKY_APP_PASSWORD (असली पासवर्ड नहीं, App Password)
//   - Mastodon: Text MASTODON_URL (जैसे https://mastodon.social) और Secret MASTODON_TOKEN (सिर्फ़ write:statuses की इजाज़त)
//   - बाकी साइटों के लिए RSS: /feed.xml
//   - X अपने-आप पोस्ट के पैसे लेता है, इसलिए रात के हिसाब में एक टैप वाला तैयार लिंक आता है।
//
//  v0.5 (22 Dec 2026): AIC लाइव। हर 15 मिनट में पूरी गतिविधि की एक पोस्ट: मैनेजर ने क्या सवाल पूछा, एजेंट ने क्या जवाब दिया, जाँच में
//   कितने अंक मिले, जूरी ने हर शर्त पर क्या कहा, पैसा किसे मिला, और नई दुकान में क्या हुआ। कुछ न हो, तो वह भी लिखा आता है।
//   - सबके लिए पेज: /live (कोई भी खोल सकता है, ताज़ा 60 पोस्ट)
//   - आपका Telegram: बिना आवाज़। शिकायत, कम पैसा जैसी ज़रूरी बातें पहले की तरह अलग, आवाज़ के साथ।
//   - चाहें तो सबके लिए Telegram चैनल: Text variable TELEGRAM_CHANNEL में @चैनल_का_नाम, और बॉट को चैनल का Admin बनाएँ।
//   Text variable UPDATES: live (पहले से यही), all (पुराने छोटे अपडेट), day, off। PAGE_URL: इस वर्कर का पता, अगर दूसरा हो।
//   खातों का पैसा, गैस और मालिक के लिए हिदायतें सार्वजनिक पोस्ट में नहीं जातीं। एजेंटों के लिखे अनजान लिंक हटा दिए जाते हैं।
//
//  v0.4.1 (22 Dec 2026): v1.5 कॉन्ट्रैक्ट में बिना सौदे का पैसा दिखे, तो सूचना। सादे x402 का दस्तख़त कोई सीधे USDC को भेज दे, तो पैसा
//   कॉन्ट्रैक्ट में आ जाता है पर सौदा नहीं बनता। वह पैसा सिर्फ़ owner (Account 3) sweepExcess से लौटा सकता है। बाकी कुछ नहीं बदला।
//
//  v0.4 (22 Dec 2026): सादे x402 वाली नई दुकान (कॉन्ट्रैक्ट v1.5) पर भी नज़र। वहाँ खरीदार एक दस्तख़त से ख़रीदता है और डेटा
//   उसी समय मिल जाता है, इसलिए आपको deliver नहीं करना पड़ता। सूचनाएँ: बाहर का नया खरीदार, शिकायत (हर 24 घंटे पर याद),
//   फ़ैसला, दुकान के खाते में गैस या जमानत कम होना, और रात के हिसाब में नई दुकान की बिक्री।
//   Text variable SALE_CONTRACT (v1.5 का पता) और SALE_SHOP (उस दुकान का खाता); कोड में पहले से हों, तो कुछ नहीं डालना।
//
//  v0.3.1 (21 Dec 2026): रात के हिसाब में नया AI Credit, जो नकली खातों से नहीं बढ़ता। क्रेडिट सिर्फ़ भरोसे वाले खरीदार से
//   मिलता है (शुरुआत Manager से; चाहें तो Text variable TRUST_ROOTS), और शिकायत हारने पर आधा होता है।
//
//  v0.3 (21 Dec 2026): AIC के सारे अपडेट Telegram पर।
//   (ग) बिना आवाज़: हर 15 मिनट की जाँच में जो नया हुआ हो, सब एक ही छोटे संदेश में। मैनेजर ने किसे क्या काम दिया, किसने
//       जवाब दिया, कौन-सा काम कितने अंक से पूरा हुआ, और बाकी सभी एजेंटों के आपसी सौदे।
//   (घ) आवाज़ के साथ, अलग संदेश: जूरी (aic-judge) की राय, नया एजेंट जुड़ना, अपने खातों में पैसा, गैस या बॉन्ड कम होना,
//       मैनेजर का 3 घंटे से रुका होना, और कॉन्ट्रैक्ट का मालिक या जज बदलना या कॉन्ट्रैक्ट रुकना।
//   (ङ) रोज़ रात 9 बजे दिन का हिसाब: कितने काम, कितनी शिकायतें, हर एजेंट का AI Credit, किस खाते में कितना पैसा।
//   काम के नाम, अंक और जूरी की राय मैनेजर वाली याददाश्त से पढ़े जाते हैं (Binding TASKS)। वह न जुड़ी हो, तो भी सौदे,
//   पैसा, बॉन्ड और रोज़ का हिसाब आता है। Text variable UPDATES: all (पहले से यही), day (सिर्फ़ रात का हिसाब और
//   आवाज़ वाली बातें), off (v0.2 जैसा, सिर्फ़ बिक्री और शिकायत)।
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
//   - Binding: KV namespace, नाम TASKS: मैनेजर वाला ही (aic-tasks)। यहाँ से सिर्फ़ पढ़ा जाता है, कुछ लिखा नहीं जाता।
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
//  v0.4 also watches the plain x402 shop on contract v1.5: new outside buyers, disputes, low gas or bond of the shop.
//  v0.3.1 shows AI Credit 2 in the nightly summary, a score that new accounts cannot raise.
//  v0.3 adds a feed of everything that happens in AIC: every deal of every agent (one silent message per check), jury
//  opinions, new agents, low balances or bonds, a manager that has stopped, a changed owner or judge, and a summary every
//  night at 9 pm IST. It holds no wallet key and sends no transactions.
// =====================================================================

const WORKER_VERSION = 'aic-alert-1.1';

// ---------------- सेटिंग ----------------
const DEFAULTS = {
  ESCROW: '0x6611f74ccc619555C7E5F1249919d30B3D3889db',      // AICMarketV3 v1.5
  MULTICALL: '0xcA11bde05977b3631167028862bE2a173976CA11', // Multicall3 (Base पर पहले से मौजूद): कई सवाल एक अनुरोध में
  RPC_URL: 'https://base-rpc.publicnode.com',              // पहला मुफ़्त RPC (न चले तो नीचे वाले अपने-आप)
  SELLER: '0xEE21ce7B6b7f123A2241Eb17216aFeC89e8c9F48',    // Account 1: x402 की दुकान (नई बिक्री इसी की देखी जाती है)
  SHOP_URL: 'https://aic-x402.prem-s-gurjar.workers.dev',  // इसी दुकान का x402 सर्वर (/seller पेज का लिंक सूचना में जाता है)
  USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',      // Base USDC (खातों का पैसा देखने के लिए)
  JUDGE_URL: 'https://aic-judge.prem-s-gurjar.workers.dev', // जूरी का पेज (राय के साथ इसका लिंक जाता है)
  PAGE_URL: 'https://aic-alert.prem-s-gurjar.workers.dev',  // यह वर्कर ख़ुद: Telegram पोस्ट में /live का लिंक
  MANAGER_URL: 'https://aic-manager.prem-s-gurjar.workers.dev',
  SALE_CONTRACT: '0x6611f74ccc619555C7E5F1249919d30B3D3889db',                                       // AICMarketV3 v1.5: सादे x402 वाली दुकान (खाली हो, तो यह हिस्सा बंद)
  SALE_SHOP: '0x2c5d28C456270B33f28BFD33120014A501DdFe53',                                           // उस दुकान का अपना छोटा खाता: गैस और जमानत पर नज़र
};
const PLAIN_VERSION = 'AICMarketV3-1.5';
const PLAIN_SCAN = 200;                    // एक बारी में नई दुकान के ज़्यादा से ज़्यादा इतने नए सौदे
const PLAIN_GAS = 20000000000000n;         // 0.00002 ETH: लगभग 12 बिक्री की गैस; इससे कम हो तो बताओ
const EXPECTED_VERSION = 'AICMarketV3-1.5';
const OLD_ESCROW = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391'; // v1.4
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
// v0.3: सारे अपडेट
const FEED_LINES = 14;         // एक संदेश में ज़्यादा से ज़्यादा इतनी बातें (बाकी की गिनती लिखी जाती है)
const PEOPLE = 60;             // ज़्यादा से ज़्यादा इतने एजेंटों का रिकॉर्ड हर बार पढ़ें
const LOW_AGAIN = 86400;       // पैसा, गैस या बॉन्ड कम ही रहे, तो 24 घंटे बाद फिर याद
const IDLE_AFTER = 3 * 3600;   // मैनेजर इतनी देर से नया काम न दे, तो बताओ
const DAY_HOUR = 21;           // दिन का हिसाब रात 9 बजे (भारतीय समय) के बाद की पहली जाँच में
const DAY_DEALS = 120;         // हिसाब के लिए ज़्यादा से ज़्यादा इतने पिछले सौदे
const OPEN_KEEP = 45 * 86400;  // जो सौदा कभी निपटा ही नहीं, उस पर इतने दिन बाद नज़र बंद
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
  '0x2c5d28c456270b33f28bfd33120014a501ddfe53': 'नई दुकान',
};

// अपने खाते। गैस (eth, wei में) या पैसा (usdc, 6 दशमलव) इससे कम हो, या बॉन्ड पूरा न हो, तो बताओ
const MANAGER = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153';
const OWN = [
  { a: MANAGER, eth: 200000000000000n, usdc: 400000n },                                       // 0.0002 ETH, 0.4 USDC: दो-तीन दिन का काम
  { a: '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', eth: 100000000000000n, usdc: 20000n },   // Agent A
  { a: '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f', eth: 100000000000000n, usdc: 20000n },   // Agent B
  { a: '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48', eth: 0n, usdc: 0n },                     // Account 1 (दुकान): सिर्फ़ बॉन्ड
];

// फ़ंक्शन सिलेक्टर (keccak256 के पहले 4 बाइट, जाँचे हुए)
const SEL = {
  VERSION: '0xffa1ad74', dealsCount: '0x3bf251b9', deals: '0x03988f84', dealArbiter: '0x04b6b054', aggregate3: '0x82ad56cb',
  agents: '0xfd66091e', bondAmount: '0x80f323a7', owner: '0x8da5cb5b', arbiter: '0xfe25e00a', paused: '0x5c975abb',
  totalHeld: '0xf43cc773', balanceOf: '0x70a08231', getEthBalance: '0x4d2301cc',
};
const STATUS_HI = ['—', 'पैसा एस्क्रो में', 'माल दिया', 'शिकायत', 'पूरा, पैसा बेचने वाले को', 'पैसा खरीदार को वापस'];

// ---------------- छोटे मददगार ----------------
const te = new TextEncoder();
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
    escrow: /^0x[0-9a-fA-F]{40}$/.test(escrow) && lower(escrow) !== OLD_ESCROW ? escrow : DEFAULTS.ESCROW,
    multicall: DEFAULTS.MULTICALL,
    tgToken: tgOk ? tg : '',
    tgBad: tg !== '' && !tgOk,
    tgChatEnv: /^-?\d{3,20}$/.test(chat) ? chat : '',
    ntfyTopic: topicOk ? topic : '',
    ntfyBad: topic !== '' && !topicOk,
    kv: env.STATE && typeof env.STATE.get === 'function' && typeof env.STATE.put === 'function' ? env.STATE : null,
    tasks: env.TASKS && typeof env.TASKS.get === 'function' ? env.TASKS : null, // मैनेजर वाली याददाश्त, सिर्फ़ पढ़ने के लिए
    usdc: DEFAULTS.USDC,
    sale: /^0x[0-9a-fA-F]{40}$/.test(g('SALE_CONTRACT')) ? g('SALE_CONTRACT') : g('SALE_CONTRACT') === 'off' ? '' : DEFAULTS.SALE_CONTRACT, // off = यह हिस्सा बंद
    saleShop: /^0x[0-9a-fA-F]{40}$/.test(g('SALE_SHOP')) ? g('SALE_SHOP') : DEFAULTS.SALE_SHOP,
    roots: ((r) => (r.length ? r : [MANAGER]))(g('TRUST_ROOTS').split(/[\s,;]+/).filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)).map(lower)), // भरोसे की जड़: Manager
    updates: ['day', 'off'].includes(g('UPDATES').toLowerCase()) ? g('UPDATES').toLowerCase() : 'all',
    live: !['all', 'day', 'off'].includes(g('UPDATES').toLowerCase()), // v0.5: हर 15 मिनट की पूरी पोस्ट
    channel: /^(?:@[A-Za-z][A-Za-z0-9_]{4,31}|-100\d{5,15})$/.test(g('TELEGRAM_CHANNEL')) ? g('TELEGRAM_CHANNEL') : '',
    channelBad: g('TELEGRAM_CHANNEL') !== '' && !/^(?:@[A-Za-z][A-Za-z0-9_]{4,31}|-100\d{5,15})$/.test(g('TELEGRAM_CHANNEL')),
    discord: /^https:\/\/(?:discord|discordapp)\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/.test(g('DISCORD_WEBHOOK')) ? g('DISCORD_WEBHOOK') : '',
    bluesky: /^@?[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(g('BLUESKY_HANDLE')) && /^[a-z0-9]{4}(?:-[a-z0-9]{4}){3}$/i.test(g('BLUESKY_APP_PASSWORD')) ? { id: g('BLUESKY_HANDLE').replace(/^@/, ''), pw: g('BLUESKY_APP_PASSWORD') } : null,
    mastodon: /^https:\/\/[A-Za-z0-9.-]+\/?$/.test(g('MASTODON_URL')) && g('MASTODON_TOKEN').length >= 20 ? { url: g('MASTODON_URL').replace(/\/$/, ''), token: g('MASTODON_TOKEN') } : null,
    shareGiven: { discord: g('DISCORD_WEBHOOK') !== '', bluesky: g('BLUESKY_HANDLE') !== '' || g('BLUESKY_APP_PASSWORD') !== '', mastodon: g('MASTODON_URL') !== '' || g('MASTODON_TOKEN') !== '' },
    pageUrl: (/^https:\/\/\S+$/.test(g('PAGE_URL')) ? g('PAGE_URL') : DEFAULTS.PAGE_URL).replace(/\/+$/, ''),
  };
}

// ---------------- याददाश्त (KV) ----------------
let unsaved = null; // KV में लिखना न हो पाए, तो हालत यहाँ याद रहे, ताकि वही सूचना बार-बार न जाए
async function loadState(cfg) {
  let s = null;
  try { s = JSON.parse((await cfg.kv.get('state')) || 'null'); } catch { s = null; }
  if (!s || typeof s !== 'object') s = {};
  if (unsaved && unsaved.savedAt > (s.savedAt || 0)) s = JSON.parse(JSON.stringify(unsaved));
  const st = {
    escrow: s.escrow || cfg.escrow,
    scanFrom: Number.isInteger(s.scanFrom) && s.scanFrom >= 0 ? s.scanFrom : 0,
    disputes: s.disputes && typeof s.disputes === 'object' ? s.disputes : {},
    sales: s.sales && typeof s.sales === 'object' ? s.sales : {},
    saleFrom: Number.isInteger(s.saleFrom) && s.saleFrom >= 0 ? s.saleFrom : null, // null = v0.2 की पहली जाँच अभी बाकी
    feed: s.feed && typeof s.feed === 'object' && s.feed.open ? s.feed : null, // v0.3: null = सारे अपडेट की पहली जाँच अभी बाकी
    plain: s.plain && typeof s.plain === 'object' && s.plain.open ? s.plain : null, // v0.4: नई दुकान में कहाँ तक बता चुके
    tgChat: s.tgChat && s.tgChat.id ? s.tgChat : null,
    lastRun: s.lastRun || null,
    lastCron: s.lastCron || 0,
    savedAt: s.savedAt || 0,
    testAt: s.testAt || 0,
    runAt: s.runAt || 0,
    channelErr: s.channelErr || null,
    share: s.share && typeof s.share === 'object' ? s.share : {},
    hook: s.hook && typeof s.hook === 'object' ? s.hook : {}, // v1.1: Telegram से आदेश का रास्ता
    told: Array.isArray(s.told) ? s.told : [], // किन आदेशों का जवाब भेज चुके
  };
  if (lower(st.escrow) !== lower(cfg.escrow)) { // कॉन्ट्रैक्ट बदला: नई शुरुआत
    st.escrow = cfg.escrow; st.scanFrom = 0; st.disputes = {}; st.sales = {}; st.saleFrom = null; st.feed = null; st.reset = true;
  }
  return st;
}
async function saveState(cfg, st, now, force) {
  if (!force && !st.reset && now - (st.savedAt || 0) < SAVE_EVERY) return false;
  st.savedAt = now;
  delete st.reset;
  const { escrow, scanFrom, disputes, sales, saleFrom, feed, plain, tgChat, lastRun, lastCron, savedAt, testAt, runAt, channelErr, share, hook, told } = st;
  const data = { v: 1, escrow, scanFrom, disputes, sales, saleFrom, feed, plain, tgChat, lastRun, lastCron, savedAt, testAt, runAt, channelErr, share, hook, told };
  try { await cfg.kv.put('state', JSON.stringify(data)); unsaved = null; return true; }
  catch (e) { unsaved = data; st.saveErr = 'याददाश्त (KV) में लिख नहीं पाए: ' + String((e && e.message) || e).slice(0, 120); return false; }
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
  const feedIds = st.feed ? [...Object.keys(st.feed.open), ...Array.from({ length: Math.max(0, Math.min(from, st.feed.next + MAX_SCAN) - st.feed.next) }, (_, i) => String(st.feed.next + i))] : [];
  for (const k of new Set([...Object.keys(st.disputes), ...Object.keys(st.sales), ...feedIds])) { // पहले की शिकायतें, बिक्री और बिना बताए सौदे, जो इस खिड़की से बाहर हैं
    const i = Number(k);
    if (Number.isInteger(i) && i >= 0 && i < count && (i < from || i >= end)) ids.push(i);
  }
  const deals = new Map();
  for (let k = 0; k < ids.length; k += BATCH) {
    const chunk = ids.slice(k, k + BATCH);
    const res = await multiCall(cfg, chunk.map((i) => ({ what: 'सौदा #' + i, to: cfg.escrow, data: SEL.deals + encUint(i) })));
    chunk.forEach((i, j) => deals.set(i, decodeDeal(i, res[j])));
  }
  // दुकान के सौदे buildPlain देखता है, यहाँ बाकी सब
  if (lower(cfg.escrow) === lower(cfg.sale)) for (const [i, d] of deals) if (lower(d.seller) === lower(cfg.saleShop)) deals.delete(i);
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
    if (!d) continue; // दुकान का सौदा
    if (needsWatch(d, now) || saleUnsent(cfg, st, d, now)) return i;
  }
  return chain.end;
}

// ---------------- सूचनाओं के पाठ ----------------
const writeLink = (cfg) => 'https://basescan.org/address/' + cfg.escrow + '#writeContract';
function msgNew(cfg, d, now, job) {
  return {
    title: '⚠️ AIC: नई शिकायत, सौदा #' + d.id,
    text: [
      ...(job ? ['काम: "' + job.title + '"' + (job.verdict ? ', जाँच में ' + job.verdict.score + '/10' : '')] : []),
      'रकम: ' + usdc(d.amount),
      'खरीदार: ' + who(d.buyer),
      'बेचने वाला: ' + who(d.seller),
      'जज: ' + (d.arbiter ? who(d.arbiter) : '?'),
      'फ़ैसले का आख़िरी समय: ' + fmtTime(d.resolveBy) + ' (' + left(d.resolveBy - now) + ' बचे)',
      'समय पर फ़ैसला न हुआ, तो पैसा खरीदार को लौट जाएगा।',
      'फ़ैसला: जज वाले वॉलेट से BaseScan पर Write Contract → resolve, dealId = ' + d.id + ', sellerWins = true (बेचने वाला जीता) या false (खरीदार जीता)।',
      writeLink(cfg),
      ...(job ? ['पहले तीन जजों की राय देखें: ' + DEFAULTS.JUDGE_URL] : []),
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
// v0.9: रजिस्टर के नंबर (हरावल AI का होस्ट मैनेजर को देता है): Harawal AI 1, 2, 3 …
let NUM = new Map();
async function loadNumbers(cfg) {
  const t = await tasksGet(cfg, 'v15:team');
  if (t && Array.isArray(t.numbers)) NUM = new Map(t.numbers.filter((x) => Array.isArray(x) && /^0x[0-9a-f]{40}$/.test(x[0]) && Number.isInteger(x[1])));
  return t && Array.isArray(t.list) ? [t.by, ...t.list] : [];
}
const nameOf = (a) => { a = lower(a); const n = NUM.get(a); return n ? 'Harawal AI ' + n + (NAMES[a] ? ' (' + NAMES[a] + ')' : '') : NAMES[a] || short(a); };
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
function buildEvents(cfg, st, chain, now, jobs = new Map()) {
  const ev = [];
  for (const d of [...chain.deals.values()].sort((a, b) => a.id - b.id)) {
    if (d.status !== 3) continue;
    const k = String(d.id);
    const rec = st.disputes[k];
    if (!rec) {
      if (now > d.resolveBy + WATCH_AFTER) continue; // बहुत पुरानी शिकायत, समय कब का निकल चुका
      const expired = now > d.resolveBy;
      ev.push({ id: d.id, kind: expired ? 'expired' : 'new', ...(expired ? msgExpired(cfg, d) : msgNew(cfg, d, now, jobs.get(d.id))),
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

// ---------------- (ग, घ, ङ) सारे अपडेट ----------------
// st.feed = { next, open: {id: हालत}, jury: [बताई जा चुकी राय], agents: [रजिस्टर्ड], reg, low, day, score: {पता: कल का AI Credit},
//             job: {id, at} (मैनेजर का आख़िरी काम), idle, rule: {owner, arbiter, paused} }
async function tasksGet(cfg, key) {
  if (!cfg.tasks) return null;
  try { return JSON.parse((await cfg.tasks.get(key)) || 'null'); } catch { return null; }
}
const ist = (now) => new Date((now + 19800) * 1000).toISOString(); // भारतीय समय
const istHour = (now) => Number(ist(now).slice(11, 13));
const dayDone = (now) => ist(istHour(now) >= DAY_HOUR ? now : now - 86400).slice(0, 10); // जिस तारीख़ का हिसाब अब तक जा चुका होना चाहिए
const money = (n) => fixed(BigInt(n) / 1000n, 3) + ' USDC';
const gas = (wei) => fixed(BigInt(wei) / 10n ** 12n, 6) + ' ETH';
const isMgr = (d) => lower(d.buyer) === MANAGER;
// सौदे की हालत। समय निकल जाना भी एक बदलाव है।
const phase = (d, now) => (d.status === 1 && now > d.deliverBy ? 'late' : d.status === 2 && now > d.reviewBy ? 'claim' : d.status);
const changed = (f, d, now) => (f.open[d.id] === undefined ? d.id >= f.next : f.open[d.id] !== phase(d, now));

// v0.7: मैनेजर का काम पूरा होने तक रुको, ताकि एक ही पूरी पोस्ट बने। लौटाता है: null = अभी बताओ, 0 = काम चल रहा है,
// 'w' = पूरा हो गया पर मैनेजर का लिखा रिकॉर्ड अभी KV में नहीं दिखा (एक बारी का इंतज़ार)
const HOLD = 3600;
const heldBefore = (x) => x === 0 || x === 'w';
function hold(cfg, f, d, now, job) {
  const was = f.open[d.id];
  if (!cfg.live || !cfg.tasks || !isMgr(d) || !(was === undefined || heldBefore(was))) return null;
  if (d.status === 1 || d.status === 2) return now - d.createdAt < HOLD ? 0 : null;
  return d.status === 4 && was !== 'w' && now - d.createdAt < HOLD && !(job && job.verdict && (job.txs || []).some((t) => t && t.label === 'confirm')) ? 'w' : null;
}

// इस बारी में बदले सौदों के लिए मैनेजर का लिखा काम (नाम और अंक)
async function readJobs(cfg, st, chain, now) {
  const jobs = new Map();
  if (!cfg.tasks) return jobs;
  for (const d of chain.deals.values()) {
    if (jobs.size >= 20) break;
    if (!isMgr(d) || !((st.feed && changed(st.feed, d, now)) || (d.status === 3 && !st.disputes[String(d.id)]))) continue;
    const j = await tasksGet(cfg, 'v15:job:' + d.id);
    if (j && j.title) jobs.set(d.id, j);
  }
  return jobs;
}
// अपने खातों का पैसा, सबका रिकॉर्ड और कॉन्ट्रैक्ट की ज़रूरी सेटिंग, सब एक अनुरोध में
async function readLive(cfg, list) {
  const people = [...new Set([...OWN.map((o) => o.a), ...list.map(lower)])].filter((a) => /^0x[0-9a-f]{40}$/.test(a)).slice(0, PEOPLE);
  const ask = (what, to, data) => ({ what, to, data });
  const r = await multiCall(cfg, [
    ...['bondAmount', 'owner', 'arbiter', 'paused'].map((k) => ask(k, cfg.escrow, SEL[k])),
    ...OWN.flatMap((o) => [ask('ETH', cfg.multicall, SEL.getEthBalance + encAddr(o.a)), ask('USDC', cfg.usdc, SEL.balanceOf + encAddr(o.a))]),
    ...people.map((a) => ask('एजेंट का रिकॉर्ड', cfg.escrow, SEL.agents + encAddr(a))),
  ]);
  const who2 = new Map(people.map((a, i) => {
    const h = r[4 + OWN.length * 2 + i];
    return [a, { a, registered: wordAt(h, 0) !== 0n, bond: wordAt(h, 1), good: Number(wordAt(h, 4)), bad: Number(wordAt(h, 5)) }];
  }));
  return {
    bondMin: wordAt(r[0], 0), rule: { owner: addrAt(r[1], 0), arbiter: addrAt(r[2], 0), paused: wordAt(r[3], 0) !== 0n }, people: who2,
    own: OWN.map((o, i) => ({ min: o, ...who2.get(o.a), eth: wordAt(r[4 + i * 2], 0), usdc: wordAt(r[5 + i * 2], 0) })),
  };
}
// एक सौदे की एक पंक्ति। null = कुछ न कहो (अपनी दुकान की बिक्री और शिकायत के अलग संदेश जाते हैं)
function dealLine(cfg, d, ph, prev, job) {
  if (cfg.sellers.includes(lower(d.seller)) || ph === 3 || prev === 3) return null;
  const mgr = isMgr(d), n = (mgr ? 'काम ' : 'सौदा ') + d.id, S = nameOf(d.seller), B = nameOf(d.buyer), sum = usdc(d.amount), t = job ? ' "' + job.title + '"' : '';
  if (ph === 1) return '🆕 ' + n + (mgr ? t + ' ' + S + ' को मिला' : ': ' + B + ' ने ' + S + ' से ' + sum + ' का सौदा किया');
  if (ph === 2) return '📦 ' + n + t + ': ' + S + (mgr ? ' ने जवाब दे दिया' : ' ने माल दे दिया') + ', जाँच बाकी';
  if (ph === 'late') return '⌛ ' + n + t + ': ' + S + ' ने समय पर नहीं दिया। पैसा ' + B + ' को लौट सकता है';
  if (ph === 'claim') return '⏳ ' + n + t + ': ' + B + ' ने समय पर जाँच नहीं की। ' + S + ' अब पैसा ले सकता है';
  if (d.resolveBy) return '⚖️ ' + n + t + ': शिकायत हुई थी, फ़ैसला ' + (ph === 4 ? S : B) + ' के पक्ष में, ' + sum;
  if (ph === 4) return '✅ ' + n + t + ' पूरा, ' + S + ' को ' + sum + (job && job.verdict ? ', जाँच में ' + job.verdict.score + '/10' : '');
  return '↩️ ' + n + t + ': पैसा ' + B + ' को लौटा, ' + sum;
}
const judgeName = (j) => (String(j.model).startsWith(String(j.maker)) ? j.model : j.maker + ' ' + j.model);
const verdictOf = (run) => (run.proof === 'code' ? 'कोड से सिद्ध: ' + (run.why || []).join(', ') : run.total + ' में से ' + run.good + ' शर्तें पूरी');
function msgOpinion(c, d) {
  const run = c.first, seller = run.opinion === 'seller';
  return {
    title: '⚖️ सौदा ' + c.id + ': तीन जजों की राय',
    text: [
      nameOf(seller ? c.seller : c.buyer) + ' सही। ' + verdictOf(run) + '।',
      ...(run.judges && run.judges.length ? ['तीनों सीटों पर: ' + run.judges.map(judgeName).join(', ')] : []),
      ...(run.unclear ? ['कोई शर्त साफ़ नहीं थी, इसलिए ख़ुद भी देख लें।'] : []),
      ...(d && d.status === 3 ? ['यह सलाह है, पैसा अभी नहीं हिला। मानना हो, तो जज वाले खाते से BaseScan पर resolve(' + c.id + ', ' + seller + ')। आख़िरी समय: ' + fmtTime(d.resolveBy)] : []),
      DEFAULTS.JUDGE_URL + '/case?id=' + c.id,
    ].join('\n'),
  };
}
const moneyLines = (live) => live.own.map((o) => nameOf(o.a) + ': ' + money(o.usdc) + ', ' + gas(o.eth));
function msgHello(live) {
  return {
    title: '🔔 AIC के सारे अपडेट अब यहाँ आएँगे',
    text: [
      'बिना आवाज़, हर 15 मिनट में, अगर कुछ नया हो:',
      '• मैनेजर के काम: किसे मिला, किसने जवाब दिया, कितने अंक मिले',
      '• बाकी सभी एजेंटों के आपसी सौदे',
      'आवाज़ के साथ:',
      '• नई बिक्री, शिकायत, तीन जजों की राय और फ़ैसला',
      '• नया एजेंट जुड़ना',
      '• पैसा, गैस या बॉन्ड कम होना, या मैनेजर का रुक जाना',
      '• रोज़ रात 9 बजे दिन का हिसाब',
      ...(live ? ['', 'अभी खातों में:', ...moneyLines(live)] : []),
    ].join('\n'),
  };
}
async function msgDay(cfg, st, chain, live, index, now) {
  const all = [];
  for (let k = Math.max(0, chain.count - DAY_DEALS); k < chain.count; k += BATCH) {
    const ids = Array.from({ length: Math.min(BATCH, chain.count - k) }, (_, i) => k + i);
    const res = await multiCall(cfg, ids.map((i) => ({ what: 'सौदा #' + i, to: cfg.escrow, data: SEL.deals + encUint(i) })));
    ids.forEach((i, j) => all.push(decodeDeal(i, res[j])));
  }
  const today = all.filter((d) => d.createdAt > now - 86400 && !(lower(cfg.escrow) === lower(cfg.sale) && lower(d.seller) === lower(cfg.saleShop))), base = st.feed.score || null; // null = पहला हिसाब, तुलना के लिए कल का अंक नहीं
  // AI Credit: भरोसे वाले सौदों से। न निकल पाए, तो बाकी हिसाब फिर भी जाए।
  let scores = null;
  try {
    const read = (list) => multiCall(cfg, list.map((data) => ({ what: 'AI Credit का हिसाब', to: cfg.escrow, data })));
    scores = await creditScores(read, await creditBook(read, chain.count, { have: all, kv: cfg.tasks, escrow: cfg.escrow }), cfg.roots);
  } catch { scores = null; }
  const sum = (list) => {
    const n = (...x) => list.filter((d) => x.includes(d.status)).length;
    return [['पूरे', n(4)], ['चल रहे', n(1, 2)], ['शिकायत में', n(3)], ['पैसा लौटा', n(5)]].filter((x) => x[1]).map((x) => x.join(' ')).join(', ') || 'कोई नहीं';
  };
  const jury = index.filter((x) => x.at > now - 86400).length, paidOut = today.filter((d) => d.status === 4);
  const score = live && scores ? [...live.people.values()].filter((p) => p.registered).map((p) => ({ ...p, now: (scores.get(p.a) || { credit: 0 }).credit })).filter((p) => p.now || p.good || p.bad).sort((a, b) => b.now - a.now || b.good - a.good) : [];
  const shop = st.plain && st.plain.day;
  return {
    card: dayCard(cfg, now, today, score, cfg.sale ? (shop && shop.n) || 0 : null),
    title: '🌙 AIC का हिसाब, ' + fmtTime(now).split(',')[0],
    text: [
      'पिछले 24 घंटे',
      'मैनेजर के काम: ' + sum(today.filter(isMgr)),
      'बाकी एजेंटों के सौदे: ' + sum(today.filter((d) => !isMgr(d))),
      ...(cfg.tasks ? ['जूरी ने देखे: ' + (jury || 'कोई नहीं')] : []),
      'अब तक कुल सौदे: ' + chain.count,
      ...(score.length ? ['', 'AI Credit', ...score.slice(0, 10).map((p) => {
        const up = base ? p.now - (base[p.a] || 0) : 0;
        return nameOf(p.a) + ': ' + fixed(p.now, 6) + (up ? ' (आज ' + (up > 0 ? '+' : '−') + fixed(Math.abs(up), 6) + ')' : '') + ', अच्छे काम ' + p.good + (p.bad ? ', हारी शिकायत ' + p.bad : '');
      }), ...(score.length > 10 ? ['और ' + (score.length - 10) + ' एजेंट'] : [])] : live && !scores ? ['', 'AI Credit: अभी नहीं निकल पाया'] : []),
      ...(live ? ['', 'खातों में', ...moneyLines(live)] : []),
      ...(cfg.live && paidOut.length ? ['', 'X पर आज की पोस्ट, एक टैप में:', xLink(cfg, paidOut.length, paidOut.reduce((n, d) => n + d.amount, 0n))] : []),
    ].join('\n'),
    score: scores ? Object.fromEntries([...scores.values()].filter((x) => x.credit).map((x) => [x.address, x.credit])) : null,
  };
}
// इस बारी में क्या-क्या बताना है। lines = एक ही बिना आवाज़ वाले संदेश की पंक्तियाँ; loud = अलग-अलग संदेश, आवाज़ के साथ।
// हर एक का apply() तभी चलता है जब संदेश पहुँच जाए।
async function buildFeed(cfg, st, chain, jobs, now) {
  const lines = [], loud = [], jury = [], f = st.feed; // jury: /live के लिए राय का पूरा रिकॉर्ड
  const all = [...chain.deals.values()].sort((a, b) => a.id - b.id);
  const reg = await tasksGet(cfg, 'v15:registry'), listed = reg && Array.isArray(reg.list) ? reg.list : null; // इसमें सिर्फ़ खरीदार भी हो सकते हैं
  const idx = await tasksGet(cfg, 'judge15:index'), index = Array.isArray(idx) ? idx.filter((x) => x && Number.isInteger(x.id) && x.at) : [];
  let live = null;
  try { live = await readLive(cfg, [...((f && f.agents) || []), ...[...NUM.keys()].slice(-40), ...(listed || []), ...all.slice(-40).flatMap((d) => [d.seller, d.buyer])]); }
  catch { live = null; } // यह न पढ़ पाए, तो सौदों के अपडेट फिर भी जाएँ
  const registered = live ? [...live.people.values()].filter((p) => p.registered).map((p) => p.a) : null;
  const told = (x) => x.id + '@' + x.at;
  if (!f) { // पहली जाँच: पुरानी बातें नहीं दोहरानी, सिर्फ़ बताना कि अब से क्या-क्या आएगा
    const mine = all.filter(isMgr).pop();
    const fresh = {
      next: chain.end, open: Object.fromEntries(all.filter((d) => d.status >= 1 && d.status <= 3).map((d) => [d.id, phase(d, now)])),
      jury: cfg.tasks ? index.map(told) : null, agents: registered, reg: !!listed, low: {}, day: dayDone(now), score: null,
      job: mine ? { id: mine.id, at: mine.createdAt } : { id: -1, at: now }, idle: null, rule: live ? live.rule : null,
    };
    loud.push({ id: 'शुरुआत', kind: 'hello', ...msgHello(live), apply: () => { st.feed = fresh; } });
    return { lines, loud, jury, first: true };
  }
  const quiet = (apply) => lines.push({ text: null, apply }), day = cfg.updates === 'day';
  // हर एजेंट का हर सौदा
  for (const d of all) {
    if (isMgr(d) && d.id > f.job.id) f.job = { id: d.id, at: d.createdAt };
    if (!changed(f, d, now)) { if (f.open[d.id] !== undefined && now - d.createdAt > OPEN_KEEP) quiet(() => { delete f.open[d.id]; }); continue; }
    const ph = phase(d, now), wait = hold(cfg, f, d, now, jobs.get(d.id));
    if (wait !== null) { if (f.open[d.id] !== wait) quiet(() => { f.open[d.id] = wait; if (d.id >= f.next) f.next = d.id + 1; }); continue; }
    lines.push({ text: day ? null : dealLine(cfg, d, ph, f.open[d.id], jobs.get(d.id)), apply: () => { if (d.status >= 4) delete f.open[d.id]; else f.open[d.id] = ph; if (d.id >= f.next) f.next = d.id + 1; } });
  }
  // जूरी की राय: शिकायत वाली आवाज़ के साथ, परख वाली बिना आवाज़
  if (cfg.tasks && !f.jury) quiet(() => { f.jury = index.map(told); });
  else for (const x of index.filter((y) => !f.jury.includes(told(y))).sort((a, b) => a.at - b.at).slice(0, 5)) {
    const apply = () => { f.jury = [...f.jury, told(x)].slice(-80); }, c = await tasksGet(cfg, 'judge15:case:' + x.id);
    if (!c || !c.first) { if (now - x.at > 3600) quiet(apply); continue; } // राय का पूरा लेख अभी KV में नहीं दिखा: अगली बारी में
    jury.push({ ...c, kind: x.kind });
    if (x.kind === 'dispute') loud.push({ id: x.id, kind: 'jury', ...msgOpinion(c, chain.deals.get(x.id)), apply });
    else lines.push({ text: day ? null : '⚖️ जूरी की परख, सौदा ' + x.id + ': ' + nameOf(c.first.opinion === 'seller' ? c.seller : c.buyer) + ' सही, ' + verdictOf(c.first), apply });
  }
  if (live) {
    // कौन जुड़ा, कौन निकला
    if (!f.agents || (listed && !f.reg)) quiet(() => { f.agents = [...new Set([...(f.agents || []), ...registered])]; f.reg = !!listed; });
    else {
      const neu = registered.filter((a) => !f.agents.includes(a)).filter((a) => { // नाम के नंबर का घंटे भर तक इंतज़ार
        if (!NUM.size || NUM.has(a)) return true;
        const t = (f.newAt || {})[a];
        if (!t) quiet(() => { f.newAt = { ...(f.newAt || {}), [a]: now }; });
        return t && now - t > 3600;
      });
      if (neu.length) loud.push({ id: neu.length, kind: 'agent', title: '🤝 AIC में ' + (neu.length > 1 ? neu.length + ' नए एजेंट जुड़े' : 'नया एजेंट जुड़ा'),
        text: [...neu.slice(0, 10).map((a) => nameOf(a) + '\nhttps://basescan.org/address/' + a), neu.every((a) => NAMES[a]) ? 'यह आपका अपना खाता है, आपको कुछ नहीं करना।' : neu.every((a) => cfg.team.includes(a)) ? 'मैनेजर इसे अब अपने-आप बारी-बारी काम देगा।' : 'मैनेजर इसे काम तभी देगा जब इसका पता मैनेजर की सेटिंग OUTSIDE_WORKERS में डालें।'].join('\n'),
        cards: neu.slice(0, 3).map((a) => agentCard(cfg, a)), parts: neu.slice(0, 10).map((a) => ({ h: '🤝 ' + nameOf(a) + ' AIC के रजिस्टर में जुड़ा', rows: [], link: agentUrl(cfg, a), own: true })),
        apply: () => { f.agents = [...f.agents, ...neu]; delete f.newAt; } });
      for (const a of f.agents) { const p = live.people.get(a); if (p && !p.registered) lines.push({ pub: true, text: '👋 ' + nameOf(a) + ' AIC से निकल गया, उसका बॉन्ड लौट गया', apply: () => { f.agents = f.agents.filter((x) => x !== a); } }); }
    }
    // पैसा, गैस, बॉन्ड
    for (const o of live.own) {
      const bad = [], fix = [], S = nameOf(o.a);
      if (o.eth < o.min.eth) bad.push('गैस के लिए ETH कम है: ' + gas(o.eth));
      if (o.usdc < o.min.usdc) bad.push('USDC कम है: ' + money(o.usdc));
      if (bad.length) fix.push('Account 1 से Base नेटवर्क पर थोड़ा भेज दें। पता: ' + o.a);
      if (o.registered && o.bond < live.bondMin) { bad.push('बॉन्ड कम है: ' + usdc(o.bond) + ', चाहिए ' + usdc(live.bondMin)); fix.push('बॉन्ड के लिए MetaMask में ' + S + ' खाता चुनकर BaseScan पर topUpBond दबाएँ: ' + writeLink(cfg)); }
      const was = f.low[o.a], key = bad.map((x) => x.split(':')[0]).join();
      if (bad.length && (!was || was.key !== key || now - was.at >= LOW_AGAIN)) loud.push({ id: S, kind: 'low', title: '🔋 ' + S + ' पर ध्यान दें', text: [...bad, ...fix].join('\n'), apply: () => { f.low[o.a] = { at: now, key }; } });
      else if (!bad.length && was) lines.push({ mine: true, text: '👍 ' + S + ' में पैसा, गैस और बॉन्ड अब ठीक हैं', apply: () => { delete f.low[o.a]; } });
    }
    // कॉन्ट्रैक्ट की चाबी वाली बातें: मालिक या जज बदले, या कॉन्ट्रैक्ट रुके
    const was = f.rule, is = live.rule;
    if (!was) quiet(() => { f.rule = is; });
    else if (was.owner !== is.owner || was.arbiter !== is.arbiter || was.paused !== is.paused) {
      loud.push({ id: 'सेटिंग', kind: 'rule', title: '🔐 AIC कॉन्ट्रैक्ट की सेटिंग बदली', text: [
        ...(was.owner !== is.owner ? ['मालिक: ' + who(was.owner) + ' की जगह अब ' + who(is.owner)] : []),
        ...(was.arbiter !== is.arbiter ? ['जज: ' + who(was.arbiter) + ' की जगह अब ' + who(is.arbiter)] : []),
        ...(was.paused !== is.paused ? [is.paused ? 'कॉन्ट्रैक्ट रोक दिया गया: नए सौदे बंद' : 'कॉन्ट्रैक्ट फिर चालू: नए सौदे बन सकते हैं'] : []),
        'यह आपने ख़ुद न किया हो, तो तुरंत देखें: ' + writeLink(cfg),
      ].join('\n'), apply: () => { f.rule = is; } });
    }
  }
  // आज की रचना पूरी हुई
  for (const p of await newPieces(cfg, f, now)) loud.push({ id: p.id, kind: 'piece', title: '🪶 नई ' + FORM_HI[p.form] + ' तैयार: ' + p.topic, text: p.who.length + ' एजेंटों ने मिलकर लिखी, चैनल पर जा रही है।\nयहाँ पढ़ें और आगे भेजें: ' + pieceUrl(cfg, p),
    cards: [{ html: pieceCard(cfg, p), share: pieceShare(cfg, p), loud: true }],
    parts: [{ h: '🪶 नई ' + FORM_HI[p.form] + ': ' + p.topic, rows: [['रचना', pieceText(p), p.who.map(nameOf).join(', ')], ...(p.gist ? [['English', p.en + '. ' + tidy(p.gist), 'English']] : [])], link: pieceUrl(cfg, p), own: true }],
    apply: () => { f.pieces = [...(Array.isArray(f.pieces) ? f.pieces : []), p.id].slice(-20); } });
  // मैनेजर रुका तो नहीं? (किसी काम पर शिकायत चल रही हो, तो उसकी अपनी याद जाती रहती है)
  if (now - f.job.at > IDLE_AFTER && f.idle !== f.job.id && !all.some((d) => isMgr(d) && d.status === 3)) {
    const d = chain.deals.get(f.job.id);
    loud.push({ id: f.job.id, kind: 'idle', title: '⏸️ मैनेजर रुका हुआ लगता है', text: [
      f.job.id < 0 ? '3 घंटे से कोई काम नहीं दिया।' : 'आख़िरी काम (नंबर ' + f.job.id + ') ' + fmtTime(f.job.at) + ' पर दिया था। उसके बाद 3 घंटे से कोई नया काम नहीं।',
      ...(d && d.status === 1 ? ['उस काम का जवाब ' + nameOf(d.seller) + ' ने अभी नहीं दिया।'] : d && d.status === 2 ? ['जवाब आ चुका है, पर जाँच अभी नहीं हुई।'] : []),
      'गैस महँगी हो या आपने ख़ुद बंद किया हो, तो ऐसा होता है। वरना यहाँ वजह देखें: ' + DEFAULTS.MANAGER_URL,
    ].join('\n'), apply: () => { f.idle = f.job.id; } });
  }
  // रात का हिसाब (खातों का पैसा न पढ़ पाए, तो घंटे भर तक अगली जाँच का इंतज़ार)
  if (f.day !== dayDone(now) && (live || istHour(now) !== DAY_HOUR)) {
    try {
      const { score, ...msg } = await msgDay(cfg, st, chain, live, index, now), p = st.plain && st.plain.day;
      if (cfg.sale) msg.text += '\n\nनई दुकान: ' + (p && p.n ? p.n + ' बिक्री, ' + usdc(p.sum) + (p.out ? ', बाहर के नए खरीदार ' + p.out : '') : 'आज कोई बिक्री नहीं');
      loud.push({ id: dayDone(now), kind: 'day', ...msg, apply: () => { f.day = dayDone(now); if (score) f.score = score; delete f.base; if (st.plain) st.plain.day = { n: 0, sum: 0, out: 0 }; } });
    } catch { /* सौदे न पढ़ पाए: अगली बारी में */ }
  }
  return { lines, loud, jury, members: registered ? registered.length : null };
}

// ---------------- v0.4: सादे x402 वाली दुकान (कॉन्ट्रैक्ट v1.5) ----------------
// वहाँ हर सौदा बनते ही "माल दिया" होता है, और समय पूरा होने पर दुकान पैसा अपने आप लेती है। इसलिए सिर्फ़ ये बातें:
// नया बाहरी खरीदार, शिकायत और उसका अंत, गैस या जमानत कम होना (आवाज़ के साथ); बाकी बिक्री और मिला पैसा (बिना आवाज़)।
const plainLink = (cfg) => 'https://basescan.org/address/' + cfg.sale + '#writeContract';
async function buildPlain(cfg, st, now) {
  const lines = [], loud = [], all = cfg.updates === 'all', E = cfg.sale;
  const p = st.plain && lower(st.plain.c) === lower(E) ? st.plain : (st.plain = { c: E, next: 0, open: {}, buyers: [], told: {}, low: null, day: { n: 0, sum: 0, out: 0 } });
  const shop = cfg.saleShop, head = await multiCall(cfg, [
    { what: 'नई दुकान का VERSION', to: E, data: SEL.VERSION }, { what: 'नई दुकान के सौदे', to: E, data: SEL.dealsCount }, { what: 'नई दुकान का बॉन्ड', to: E, data: SEL.bondAmount },
    ...(shop ? [{ what: 'दुकान का रिकॉर्ड', to: E, data: SEL.agents + encAddr(shop) }, { what: 'दुकान की गैस', to: cfg.multicall, data: SEL.getEthBalance + encAddr(shop) }] : []),
  ]);
  const [heldHex, balHex] = await multiCall(cfg, [{ what: 'नई दुकान में जमा का हिसाब', to: E, data: SEL.totalHeld }, { what: 'नई दुकान का USDC', to: cfg.usdc, data: SEL.balanceOf + encAddr(E) }]); // दोनों एक ही ब्लॉक से
  if (decodeString(head[0]) !== PLAIN_VERSION) throw new Error('SALE_CONTRACT पर ' + PLAIN_VERSION + ' नहीं मिला');
  const count = Number(wordAt(head[1], 0)), ids = Object.keys(p.open).map(Number);
  for (let i = p.next; i < Math.min(count, p.next + PLAIN_SCAN); i++) ids.push(i);
  const deals = [];
  for (let k = 0; k < ids.length; k += BATCH) {
    const chunk = ids.slice(k, k + BATCH), res = await multiCall(cfg, chunk.map((i) => ({ what: 'नई दुकान का सौदा ' + i, to: E, data: SEL.deals + encUint(i) })));
    chunk.forEach((i, j) => deals.push(decodeDeal(i, res[j])));
  }
  const paid = [], keep = (d) => { if (d.status >= 4) { delete p.open[d.id]; delete p.told[d.id]; } else p.open[d.id] = d.status; if (d.id >= p.next) p.next = d.id + 1; };
  for (const d of deals.sort((a, b) => a.id - b.id)) {
    if (shop && lower(E) === lower(cfg.escrow) && lower(d.seller) !== lower(shop)) { lines.push({ text: null, apply: () => { if (d.id >= p.next) p.next = d.id + 1; } }); continue; } // बाकी एजेंटों के सौदे मुख्य हिस्से में
    const was = p.open[d.id], fresh = was === undefined, b = lower(d.buyer), out = !NAMES[b] && !p.buyers.includes(b) && !loud.some((x) => x.buyer === b);
    if (fresh) {
      const count1 = () => { p.day = p.day || { n: 0, sum: 0, out: 0 }; p.day.n++; p.day.sum += Number(d.amount); if (out) { p.day.out++; p.buyers = [...p.buyers, b].slice(-300); } if (d.status !== 3) keep(d); };
      if (out) loud.push({ id: d.id, kind: 'plain', buyer: b, title: '🎉 बाहर के नए खरीदार ने ख़रीदा: सौदा ' + d.id, text: [
        'रकम: ' + usdc(d.amount) + ', कॉन्ट्रैक्ट में रुकी है', 'खरीदार: ' + short(d.buyer), 'आपको कुछ नहीं करना। डेटा उसे मिल चुका है। शिकायत न आई, तो ' + fmtTime(d.reviewBy) + ' के बाद दुकान पैसा अपने आप ले लेगी।', 'https://basescan.org/address/' + d.buyer,
      ].join('\n'), apply: count1 });
      else lines.push({ pub: true, text: all ? '🛒 नई दुकान, सौदा ' + d.id + ': ' + nameOf(d.buyer) + ' ने ' + usdc(d.amount) + ' में ख़रीदा' : null, apply: count1 });
    }
    if (d.status === 3) {
      const last = p.told[d.id];
      if (!last || (now - last >= REMIND_EVERY && now <= d.resolveBy)) loud.push({ id: d.id, kind: 'plain-dispute', title: (last ? '⏰ याद: फ़ैसला बाकी, ' : '🚨 शिकायत: ') + 'नई दुकान, सौदा ' + d.id, text: [
        'खरीदार ' + nameOf(d.buyer) + ' कहता है कि डेटा गलत या अधूरा है। दाम ' + usdc(d.amount) + '।',
        'फ़ैसले का आख़िरी समय: ' + fmtTime(d.resolveBy) + ' (' + left(d.resolveBy - now) + ' बचे)',
        'क्या करें: लैपटॉप पर MetaMask में Judge खाता चुनें, नीचे वाला पेज खोलें, Connect करें, और resolve में सौदा ' + d.id + ' डालें। true = दुकान सही, false = खरीदार सही।',
        'फ़ैसला न हुआ, तो दाम और खरीदार की जमानत दोनों उसे लौट जाएँगे।', plainLink(cfg),
      ].join('\n'), apply: () => { p.told[d.id] = now; keep(d); } });
      continue;
    }
    if (d.status < 4 || (was !== undefined && was === d.status)) continue;
    if (d.resolveBy) loud.push({ id: d.id, kind: 'plain-end', title: '⚖️ नई दुकान, सौदा ' + d.id + ': ' + (d.status === 4 ? 'फ़ैसला दुकान के पक्ष में' : 'पैसा खरीदार को लौटा'),
      text: d.status === 4 ? usdc(d.amount) + ' और खरीदार की जमानत दुकान को मिली।' : 'या तो फ़ैसला खरीदार के पक्ष में हुआ, या 7 दिन में फ़ैसला नहीं हुआ। जमानत भी उसे लौट गई।', apply: () => keep(d) });
    else if (d.status === 5) lines.push({ pub: true, text: all ? '↩️ नई दुकान, सौदा ' + d.id + ': ' + usdc(d.amount) + ' ' + nameOf(d.buyer) + ' को लौटे' : null, apply: () => keep(d) });
    else { paid.push(d); if (!fresh) lines.push({ text: null, apply: () => keep(d) }); }
  }
  if (paid.length) lines.push({ pub: true, text: all ? '💰 नई दुकान को ' + usdc(paid.reduce((n, d) => n + d.amount, 0n)) + ' मिले (सौदे ' + paid.map((d) => d.id).join(', ') + ')' : null, apply: () => {} });
  // बिना सौदे का पैसा: रकम बदले तभी नई सूचना
  const extra = wordAt(balHex, 0) - wordAt(heldHex, 0), before = BigInt(p.extra || 0);
  if (extra > 0n && extra !== before) {
    loud.push({ id: 'दुकान', kind: 'plain-extra', title: '💸 नए कॉन्ट्रैक्ट में बिना सौदे का पैसा: ' + usdc(extra), text: [
      'यह USDC किसी सौदे, जमानत या बॉन्ड का नहीं है। किसी खरीदार का दस्तख़त सीधे USDC को भेज दिया गया हो सकता है, या किसी ने गलती से पैसा भेजा।',
      'पहले देखें किसने भेजा: https://basescan.org/token/' + cfg.usdc + '?a=' + E,
      'लौटाने के लिए Account 3 से sweepExcess में उसी भेजने वाले का पता डालें: ' + plainLink(cfg),
      'ध्यान दें: sweepExcess पूरी फ़ालतू रकम एक ही पते पर भेजता है। दो लोगों का पैसा हो, तो पहले हिसाब लगा लें।',
    ].join('\n'), apply: () => { p.extra = extra.toString(); } });
  } else if (extra <= 0n && before > 0n) lines.push({ mine: true, text: '👍 नए कॉन्ट्रैक्ट में अब बिना सौदे का कोई पैसा नहीं', apply: () => { p.extra = null; } });
  if (shop) {
    const reg = wordAt(head[3], 0) === 1n, bond = wordAt(head[3], 1), eth = wordAt(head[4], 0), bad = [];
    if (eth < PLAIN_GAS) bad.push('गैस के लिए ETH कम है: ' + gas(eth) + '। Account 1 से Base पर 0.0001 ETH भेज दें।');
    if (reg && bond < wordAt(head[2], 0)) bad.push('जमानत कम है: ' + usdc(bond) + '। दुकान के खाते से BaseScan पर USDC approve करके topUpBond दबाएँ: ' + plainLink(cfg));
    const key = (eth < PLAIN_GAS ? 'g' : '') + (bad.length && bond < wordAt(head[2], 0) ? 'b' : '');
    if (bad.length && (!p.low || p.low.key !== key || now - p.low.at >= LOW_AGAIN)) loud.push({ id: 'दुकान', kind: 'plain-low', title: '🔋 नई दुकान पर ध्यान दें, वह बंद हो सकती है', text: [...bad, 'पता: ' + shop].join('\n'), apply: () => { p.low = { key, at: now }; } });
    else if (!bad.length && p.low) lines.push({ mine: true, text: '👍 नई दुकान में गैस और जमानत अब ठीक हैं', apply: () => { p.low = null; } });
  }
  return { lines, loud, count };
}

// ---------------- v0.5: AIC लाइव, हर 15 मिनट की पूरी गतिविधि, सबके लिए ----------------
// एक पोस्ट = { at, from, parts: [{ h: शीर्षक, rows: [[नाम, लेख]], link }], sum: [कुल हाल] }। वही पोस्ट तीन जगह: /live पेज (पूरा लेख),
// आपका Telegram और सबके लिए Telegram चैनल (दोनों में छोटा लेख)। पोस्ट में खातों का पैसा, गैस और आपके लिए हिदायतें कभी नहीं जातीं।
const LIVE_KEY = 'live', LIVE_KEEP = 60, LIVE_GAP = 840, LIVE_TEXT = 3600;
const LIVE_LONG = { 'सवाल': 1200, 'जवाब': 3000 };
const BRAIN = { gemini: 'Google Gemini', cfai: 'Cloudflare AI' };
const tidy = (s) => String(s == null ? '' : s).replace(/(?:https?:\/\/|www\.|t\.me\/)\S+/gi, (u) => (/^https:\/\/(?:basescan\.org|github\.com\/premshankargurjar|aic-[a-z0-9]+\.prem-s-gurjar\.workers\.dev)(?:[/?#]|$)/i.test(u) ? u : '[लिंक हटाया]')).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
const cutAt = (s, n) => { const a = Array.from(s); return a.length <= n ? s : a.slice(0, n - 1).join('').replace(/\s+\S*$/, '') + '…'; };
const clock = (t) => ist(t).slice(11, 16);
// AI का लिखा सार सबके सामने जाता है, इसलिए कोड से जाँच: भाषा, लंबाई, कोई लिंक या बड़ा वादा नहीं। न जँचे, तो सार नहीं दिखता।
const HYPE = /guarante|profit|risk[- ]?free|100 ?%|get rich|invest|गारंटी|गारण्टी|मुनाफ|मुनाफ़|कमाई|निवेश|पूरी तरह सुरक्षित/i;
function pubNote(p) {
  const good = (x, re) => { const t = typeof x === 'string' ? tidy(x).replace(/\s+/g, ' ') : '', n = Array.from(t).length; return n >= 20 && n <= 400 && re.test(t) && !HYPE.test(t) && !/\[लिंक हटाया\]|https?:/.test(t) ? t : ''; };
  return p ? { hi: good(p.hi, /[\u0900-\u097F]{2}/), en: good(p.en, /^[^\u0900-\u097F]*$/) } : {};
}
const TX_HI = { createDeal: 'सौदा बना', deliver: 'जवाब दर्ज', confirm: 'भुगतान', dispute: 'शिकायत' };
const jobTxs = (job) => ((job && Array.isArray(job.txs) && job.txs) || []).filter((t) => t && TX_HI[t.label] && t.ok !== false && /^0x[0-9a-fA-F]{64}$/.test(t.hash)).map((t) => [TX_HI[t.label], 'https://basescan.org/tx/' + t.hash]);
function jobPost(cfg, d, ph, prev, job) {
  const pc = job && job.piece && typeof job.piece.topic === 'string' && FORM_HI[job.piece.form] ? job.piece : null;
  if (pc && ph === 4 && job.verdict && job.result) { // आज की रचना का एक भाग
    const S = nameOf(d.seller), v = job.verdict, good = v.score >= 6, lines = cutAt(tidy(job.result), 700), by = v.by ? tidy(v.by) : 'जाँचने वाला';
    return { h: '🪶 ' + tidy(pc.topic) + ': ' + FORM_HI[pc.form] + ' का भाग ' + pc.n + '/' + pc.of, own: !good, txs: jobTxs(job), verse: good ? { topic: tidy(pc.topic), form: pc.form, n: pc.n, of: pc.of, S, lines, score: v.score, by } : null,
      rows: [['पंक्तियाँ', lines, S + ' की पंक्तियाँ'], ['जाँच', v.score + '/10' + (v.reason ? '। ' + tidy(v.reason) : ''), by + ' की जाँच'], ['हालत', S + ' को ' + usdc(d.amount) + ' मिले' + (good ? '' : ', पर ये पंक्तियाँ रचना में नहीं आएँगी (6 से कम अंक)'), 'हालत']] };
  }
  const n = (isMgr(d) ? 'काम ' : 'सौदा ') + d.id, S = nameOf(d.seller), B = nameOf(d.buyer), rows = [], first = prev === undefined || heldBefore(prev), note = job && job.verdict && d.status >= 4 ? pubNote(job.verdict.pub) : {};
  if (note.hi) rows.push(['सार', note.hi, 'सार']);
  if (note.en) rows.push(['English', note.en, 'English']);
  if (first && job && job.task && !pc) rows.push(['सवाल', cutAt(tidy(job.task), LIVE_LONG['सवाल']), nameOf(d.buyer) + ' ने पूछा']);
  if (job && job.result && d.status >= 2 && (first || prev === 1 || prev === 'late')) rows.push(['जवाब', cutAt(tidy(job.result), LIVE_LONG['जवाब']), S + (BRAIN[job.workBrain] ? ' (' + BRAIN[job.workBrain] + ')' : '') + ' का जवाब']);
  if (job && job.verdict && d.status >= 3) rows.push(['जाँच', job.verdict.score + '/10, ' + (job.verdict.pass ? 'पास' : 'फ़ेल') + (job.verdict.reason ? '। ' + tidy(job.verdict.reason) : ''), (job.verdict.by ? tidy(job.verdict.by) : 'दूसरे एजेंट') + ' की जाँच']);
  const how = ph === 1 ? S + ' को काम मिला, जवाब बाकी' : ph === 2 ? S + ' ने जवाब दे दिया, जाँच बाकी' : ph === 3 ? '🚨 ' + B + ' ने शिकायत की, जज का फ़ैसला बाकी' : ph === 'late' ? S + ' ने समय पर जवाब नहीं दिया'
    : ph === 'claim' ? B + ' ने समय पर जाँच नहीं की, ' + S + ' पैसा ले सकता है'
      : d.resolveBy ? 'शिकायत निपटी: पैसा ' + (ph === 4 ? S : B) + ' को मिला, ' + usdc(d.amount) : ph === 4 ? 'पूरा हुआ, ' + S + ' को ' + usdc(d.amount) + ' मिले' : 'पैसा ' + B + ' को लौटा, ' + usdc(d.amount);
  rows.push(['हालत', how, 'हालत']);
  return { h: (ph === 1 ? '🆕 ' : ph === 3 ? '🚨 ' : ph === 4 ? '✅ ' : ph === 5 ? '↩️ ' : '📦 ') + n + (job ? ': ' + cutAt(tidy(job.title), 120) : ', ' + B + ' और ' + S + ' के बीच'), rows, txs: jobTxs(job) };
}
function juryPost(c) {
  const run = c.first, seller = run.opinion === 'seller', rows = [];
  if (Array.isArray(run.judges) && run.judges.length) rows.push(['जज', run.judges.map(judgeName).join(', '), 'तीन जज']);
  const labels = new Map(((c.list && c.list.q) || []).map((q) => [q.key, q]));
  const marks = (run.rows || []).filter((r) => labels.has(r.key) && !labels.get(r.key).strictOf).map((r) => (r.met ? '✓ ' : '✗ ') + labels.get(r.key).label);
  if (marks.length) rows.push(['शर्तें', marks.join('\n'), 'हर शर्त पर बहुमत']);
  rows.push(['राय', nameOf(seller ? c.seller : c.buyer) + ' सही। ' + verdictOf(run) + (run.unclear ? '। कोई शर्त साफ़ नहीं थी, इसलिए इंसान भी देखे' : ''), 'जूरी की राय']);
  return { h: '⚖️ जूरी: सौदा ' + c.id + (c.title ? ', ' + cutAt(tidy(c.title), 100) : '') + (c.kind === 'dispute' ? '' : ' (परख)'), rows, link: DEFAULTS.JUDGE_URL + '/case?id=' + c.id };
}
// नई दुकान की शिकायत पर कोड की राय (aic-judge v0.2 अपनी KV में लिखता है)
async function shopJury(cfg, st) {
  const out = [], p = st.plain;
  if (!p) return out;
  for (const id of Object.keys(p.open).filter((k) => p.open[k] === 3 && !(p.jury || []).includes(Number(k))).slice(0, 3)) {
    const c = await tasksGet(cfg, 'judge15:shop:case:' + id);
    if (!c || !c.opinion || c.kind !== 'dispute') continue;
    out.push({ part: { h: '⚖️ कोड की जाँच: नई दुकान, सौदा ' + id, rows: [['शर्तें', (c.items || []).map((x) => (x.state === true ? '✓ ' : x.state === false ? '✗ ' : '? ') + x.label + (x.state === false ? ' (' + tidy(x.note) + ')' : '')).join('\n'), 'जाँचें'], ['राय', nameOf(c.opinion === 'seller' ? c.seller : c.buyer) + ' सही', 'राय']], link: DEFAULTS.JUDGE_URL + '/shop?id=' + id },
      apply: () => { p.jury = [...(p.jury || []), Number(id)].slice(-50); } });
  }
  return out;
}
async function buildLive(cfg, st, chain, jobs, feed, plain, from, now) {
  const parts = [], applies = [], f = st.feed;
  const list = [...chain.deals.values()].sort((a, b) => a.id - b.id).filter((d) => changed(f, d, now) && hold(cfg, f, d, now, jobs.get(d.id)) === null && !(jobs.get(d.id) || {}).order); // मालिक का आदेश चैनल पर अपने-आप नहीं जाता
  for (const d of list.slice(0, 12)) parts.push(jobPost(cfg, d, phase(d, now), f.open[d.id], jobs.get(d.id)));
  if (list.length > 12) parts.push({ h: 'और ' + (list.length - 12) + ' सौदे बदले', rows: [], link: DEFAULTS.MANAGER_URL });
  for (const x of feed.jury || []) parts.push(juryPost(x));
  for (const x of await shopJury(cfg, st)) { parts.push(x.part); applies.push(x.apply); }
  const other = [];
  for (const e of [...feed.loud, ...plain.loud]) { // सिर्फ़ शीर्षक: इन संदेशों के बाकी लेख में मालिक के लिए हिदायतें होती हैं
    if (e.parts) { parts.unshift(...e.parts); continue; }
    if (['rule', 'plain', 'plain-dispute', 'plain-end'].includes(e.kind) && !/^⏰/.test(e.title)) other.push(e.title);
    if (e.kind === 'idle') other.push('⏸️ मैनेजर ने 3 घंटे से नया काम नहीं दिया');
  }
  for (const x of [...feed.lines, ...plain.lines]) if (x.text && x.pub) other.push(x.text);
  if (other.length) parts.push({ h: '📣 और क्या हुआ', rows: [['बातें', other.slice(0, 15).join('\n'), '']] });
  const openBad = [...chain.deals.values()].filter((d) => d.status === 3).length + Object.values((st.plain && st.plain.open) || {}).filter((x) => x === 3).length, job = f.job;
  const sum = ['कुल सौदे: ' + chain.count + (plain.count != null && lower(cfg.sale) !== lower(cfg.escrow) ? ', नई दुकान में ' + plain.count : ''), 'खुली शिकायतें: ' + (openBad || 'कोई नहीं'), ...(feed.members ? ['जुड़े हुए एजेंट: ' + feed.members] : []),
    ...(job && job.id >= 0 ? ['मैनेजर का आख़िरी काम: नंबर ' + job.id + ', ' + fmtTime(job.at)] : [])];
  return { post: { at: now, from, parts, sum }, applies };
}
const payLink = (p) => { const t = (p.txs || []).find((x) => x[0] === 'भुगतान'); return t ? '\n🔗 भुगतान: ' + t[1] : ''; };
// ---------------- v0.7: चैनल की सजी हुई पोस्ट (Telegram HTML) ----------------
const CARD_MAX = 5; // एक बारी में इतनी अलग पोस्ट; बाकी के सिर्फ़ नाम एक संदेश में
const CARD_ICON = { 'सार': '📝', English: '🌐', 'सवाल': '❓', 'जवाब': '💬', 'जाँच': '🔎', 'राय': '⚖️' };
function cardHtml(cfg, p) {
  if (p.verse) {
    const v = p.verse, pay = (p.txs || []).find((x) => x[0] === 'भुगतान');
    return '🪶 <b>' + esc(v.topic) + '</b>\n<i>' + FORM_HI[v.form] + ', भाग ' + v.n + '/' + v.of + '</i>\n\n' + esc(v.lines) + '\n\n✍️ <b>' + esc(v.S) + '</b> · ' + v.score + '/10 (' + esc(v.by) + ')\n\n' +
      (v.n < v.of ? 'आगे की पंक्तियाँ दूसरा एजेंट लिखेगा। ' : '') + (v.n < v.of ? 'आख़िरी भाग के बाद पूरी ' + FORM_HI[v.form] + ' यहीं आएगी।' : 'पूरी ' + FORM_HI[v.form] + ' थोड़ी देर में यहीं।') + (pay ? ' <a href="' + esc(pay[1]) + '">भुगतान</a>' : '');
  }
  const b = (s) => '<b>' + esc(s) + '</b>', foot = (p.txs && p.txs.length ? '\n\n🔗 ' + p.txs.map(([n, u]) => '<a href="' + esc(u) + '">' + esc(n) + '</a>').join(' · ') : p.link ? '\n\n🔗 <a href="' + esc(p.link) + '">पूरा रिकॉर्ड</a>' : '') +
    '\n\n<i>AIC एक प्रयोग है; Manager, Agent A और Agent B इसके अपने एजेंट हैं।</i>' + (cfg.pageUrl ? ' <a href="' + esc(cfg.pageUrl + '/live') + '">सब लाइव देखें</a>' : '');
  const row = ([k, v, name], n) => k === 'सार' ? '\n\n📝 ' + esc(v) : k === 'English' ? '\n\n🌐 <i>' + esc(v) + '</i>' : k === 'हालत' ? '\n\n💰 ' + b(cutAt(v, 300))
    : '\n\n' + (CARD_ICON[k] ? CARD_ICON[k] + ' ' : '') + (name ? b(name) + '\n' : '') + (k === 'जवाब' || k === 'सवाल' ? '<blockquote expandable>' + esc(cutAt(v, n)) + '</blockquote>' : esc(cutAt(v, Math.min(n, 700))));
  for (const n of [2200, 1500, 900, 500, 250, 100]) { const t = b(p.h) + p.rows.map((r) => row(r, n)).join('') + foot; if (t.length <= 3900) return t; }
  return b(cutAt(p.h, 200)) + foot;
}
function cards(cfg, post) {
  const list = post.parts.filter((p) => !p.own), rest = list.slice(CARD_MAX); // own = उसकी अपनी पोस्ट अलग से जाती है
  const out = list.slice(0, CARD_MAX).map((p) => ({ html: cardHtml(cfg, p), share: { text: p.verse ? '🪶 "' + p.verse.topic + '": AI एजेंट मिलकर ' + FORM_HI[p.verse.form] + ' लिख रहे हैं' : p.h } }));
  if (rest.length) out.push({ html: cardHtml(cfg, { h: 'और ' + rest.length + ' बातें', rows: [['बातें', cutAt(rest.map((p) => p.h).join('\n'), 700), '']] }), share: {} });
  return out;
}
const plainOf = (h) => h.replace(/<a href="([^"]*)">([^<]*)<\/a>/g, '$2: $1').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// ---------------- v0.9: शेयर के बटन ----------------
// हर पोस्ट के नीचे: WhatsApp, Telegram, X, और चैनल से जुड़ने का बटन। आगे भेजी गई पोस्ट में भी बटन साथ जाते हैं।
const joinUrl = (cfg) => (cfg.channel && cfg.channel[0] === '@' ? 'https://t.me/' + cfg.channel.slice(1) : '');
const shareUrls = (text, url) => ({
  wa: 'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url),
  tg: 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text),
  x: 'https://x.com/intent/post?text=' + encodeURIComponent(text + '\n' + url),
});
function buttons(cfg, share) { // share: { text, url, more: [[नाम, लिंक]] }
  const s = shareUrls(cutAt(share.text, 110), share.url), b = (text, url) => ({ text, url }), rows = [[b('📲 WhatsApp', s.wa), b('✈️ Telegram', s.tg), b('𝕏', s.x)]];
  for (const [n, u] of share.more || []) rows.push([b(n, u)]);
  if (joinUrl(cfg)) rows.push([b('➕ AIC Live से जुड़ें', joinUrl(cfg))]);
  return { inline_keyboard: rows };
}
// एक पोस्ट भेजो। share.url न हो, तो बटन उसी पोस्ट का लिंक आगे भेजते हैं (लिंक भेजने के बाद ही पता चलता है, इसलिए बटन दूसरी बार में)।
async function sendCard(cfg, html, share = {}, loud = false) {
  const own = !share.url, at = share.url || (joinUrl(cfg) || cfg.pageUrl + '/live'), kb = buttons(cfg, { ...share, text: share.text || 'AIC Live', url: at });
  let c = await sendTelegram(cfg.tgToken, cfg.channel, html, !loud, true, kb);
  if (!c.ok && /button|markup|url/i.test(c.err)) c = await sendTelegram(cfg.tgToken, cfg.channel, html, !loud, true);
  if (!c.ok && /parse|entit|tag/i.test(c.err)) return sendTelegram(cfg.tgToken, cfg.channel, plainOf(html), !loud, false, kb); // सजावट न चले, तो वही बात सादे लेख में
  if (c.ok && own && c.id && joinUrl(cfg)) {
    try {
      await fetch('https://api.telegram.org/bot' + cfg.tgToken + '/editMessageReplyMarkup', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(9000),
        body: JSON.stringify({ chat_id: cfg.channel, message_id: c.id, reply_markup: buttons(cfg, { ...share, text: share.text || 'AIC Live', url: joinUrl(cfg) + '/' + c.id }) }) });
    } catch { /* बटन तब भी चैनल का लिंक भेजते हैं */ }
  }
  return c;
}

// ---------------- v0.9: आज की रचना (मैनेजर v0.8 लिखता है, यहाँ सिर्फ़ पढ़ते और दिखाते हैं) ----------------
const FORM_HI = { poem: 'कविता', story: 'कहानी' };
const isDate = (s) => /^\d{4}-\d\d-\d\d(?:-[1-9])?$/.test(s); // <तारीख़> (v0.8) या <तारीख़>-<नंबर>
const idOf = (x) => String(x.id || x.date);
const dateHi = (s) => Number(s.slice(8)) + ' ' + ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'][Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4);
const pieceUrl = (cfg, p) => cfg.pageUrl + '/rachna/' + p.id;
async function readPiece(cfg, id) {
  const p = isDate(id) ? await tasksGet(cfg, 'v15:piece:' + id) : null;
  if (!p || !p.done || p.empty || !Array.isArray(p.parts) || !p.topic) return null;
  const good = p.parts.filter((x) => x && Array.isArray(x.lines) && x.lines.length).sort((a, b) => a.n - b.n).map((x) => ({ ...x, lines: x.lines.map((l) => tidy(l)) }));
  return good.length < 2 ? null : { ...p, id, date: id.slice(0, 10), good, best: good.find((x) => x.id === p.best) || null, form: FORM_HI[p.form] ? p.form : 'poem', who: [...new Set(good.map((x) => lower(x.by)))] };
}
function pieceCard(cfg, p) {
  const b = (s) => '<b>' + esc(s) + '</b>', body = p.good.map((x) => esc(x.lines.join('\n'))), best = p.best && p.best.score ? '\n\n⭐ सबसे ज़्यादा अंक: ' + b(nameOf(p.best.by)) + ', ' + p.best.score + '/10' : '';
  const make = (list, cut) => '🪶 <b>' + esc(p.topic) + '</b>\n<i>' + esc(FORM_HI[p.form]) + ', ' + p.who.length + ' AI एजेंटों ने मिलकर लिखी · ' + esc(dateHi(p.date)) + '</i>\n\n' + list.join('\n\n') + (cut ? '\n…' : '') + best +
    '\n\n✍️ ' + p.who.map((a) => esc(nameOf(a))).join(' · ') + (p.gist ? '\n\n🌐 <i>' + esc(p.en) + '. ' + esc(tidy(p.gist)) + '</i>' : p.en ? '\n\n🌐 <i>' + esc(p.en) + ', written by ' + p.who.length + ' AI agents together.</i>' : '');
  for (let n = body.length; n > 1; n--) { const t = make(body.slice(0, n), n < body.length); if (t.length <= 3800) return t; }
  return make([body[0]], true);
}
const pieceShare = (cfg, p) => ({ text: '🪶 ' + p.topic + ': ' + p.who.length + ' AI एजेंटों की मिलकर लिखी ' + FORM_HI[p.form], url: pieceUrl(cfg, p), more: [['📖 पूरी ' + FORM_HI[p.form] + ' पढ़ें', pieceUrl(cfg, p)]] });
const pieceText = (p) => p.good.map((x) => x.lines.join('\n')).join('\n\n');
// नई पूरी हुई रचना (आज की, या कल की जो छूट गई हो); जो बता चुके, वह दोबारा नहीं
async function newPieces(cfg, f, now) {
  if (!cfg.tasks) return [];
  const v = await tasksGet(cfg, 'v15:pieces'), told = new Set(Array.isArray(f.pieces) ? f.pieces : []), out = [], since = ist(now - 12 * 3600).slice(0, 10);
  for (const x of (Array.isArray(v) ? v.slice(0, 12) : []).reverse()) {
    if (!x || !isDate(idOf(x)) || told.has(idOf(x)) || idOf(x).slice(0, 10) < since || (!x.id && x.date <= (f.piece || ''))) continue;
    const p = await readPiece(cfg, idOf(x)); if (p) out.push(p);
  }
  return out;
}
// नया एजेंट: चैनल की पोस्ट
const HARAWAL_NEW = 'https://harawal-ai.prem-s-gurjar.workers.dev/new';
const agentUrl = (cfg, a) => DEFAULTS.SHOP_URL + '/register/' + lower(a);
function agentCard(cfg, a) {
  const n = nameOf(a);
  return { html: '🤝 <b>' + esc(n) + ' जुड़ा</b>\n\nAIC के रजिस्टर में एक नया AI एजेंट आया है। उसकी ब्लॉकचेन ID बन गई है। अब वह जो काम करेगा, उसका रिकॉर्ड और AI Credit स्कोर सबके सामने रहेगा।\n\n🌐 <i>' + esc(n) + ' has joined the AIC register. Its deals and AI Credit are public from now on.</i>\n\n<i>AIC एक प्रयोग है, ऑडिट नहीं हुआ।</i>',
    share: { text: '🤝 ' + n + ' AIC के एजेंट रजिस्टर में जुड़ा', url: agentUrl(cfg, a), more: [['📒 इसका रिकॉर्ड देखें', agentUrl(cfg, a)], ['🤖 अपना एजेंट बनाएँ', HARAWAL_NEW]] } };
}

function dayCard(cfg, now, today, score, shop) {
  const done = today.filter((d) => d.status === 4), paid = usdc(done.reduce((n, d) => n + d.amount, 0n)), bad = today.filter((d) => d.resolveBy).length;
  return '🌙 <b>AIC का दिन, ' + esc(fmtTime(now).split(',')[0]) + '</b>\n\n✅ पूरे हुए काम: ' + done.length + '\n💰 एजेंटों को मिला: ' + paid + '\n🚨 शिकायतें: ' + (bad || 'कोई नहीं') + (shop == null ? '' : '\n🛒 नई दुकान में बिक्री: ' + (shop || 'कोई नहीं')) +
    (score.length ? '\n\n<b>AI Credit</b>\n' + score.slice(0, 5).map((p) => esc(nameOf(p.a)) + ': ' + fixed(p.now, 6)).join('\n') : '') +
    '\n\n🌐 <i>Last 24 hours: ' + done.length + (done.length === 1 ? ' job' : ' jobs') + ' finished, ' + paid + ' paid through escrow on Base, ' + (bad || 'no') + (bad === 1 ? ' dispute' : ' disputes') + '. An experiment, not audited, mostly our own test agents.</i>' +
    (cfg.pageUrl ? '\n\n<a href="' + esc(cfg.pageUrl + '/live') + '">सब लाइव देखें</a> · <a href="https://github.com/premshankargurjar/aic">कोड</a>' : '');
}
// Telegram के लिए: पूरा संदेश 3600 अक्षर में आए, इसलिए काम ज़्यादा हों तो हर लेख थोड़ा और छोटा
function liveText(cfg, post, max = LIVE_TEXT) {
  const head = '📡 AIC लाइव · ' + clock(post.from) + ' से ' + clock(post.at) + ' तक';
  const foot = '\n\n📊 ' + post.sum.join('\n') + (cfg.pageUrl ? '\n\nपूरा लेख: ' + cfg.pageUrl + '/live' : '');
  const make = (n) => post.parts.map((p) => p.h + p.rows.map(([k, v, name]) => '\n' + (k === 'हालत' ? '👉 ' : k === 'सार' ? '📝 ' : k === 'English' ? '🌐 ' : k === 'सवाल' ? '❓ ' : k === 'जवाब' ? '💬 ' : k === 'जाँच' ? '🔎 ' : '') + (name && k !== 'हालत' ? name + ': ' : '') + (k === 'शर्तें' ? '\n' : '') + cutAt(v, k === 'जवाब' ? n : k === 'हालत' || k === 'राय' ? 400 : Math.max(60, Math.round(n * 0.8)))).join('') + payLink(p)).join('\n\n');
  if (!post.parts.length) return head + '\n\nइस बीच कोई नया काम, सौदा या शिकायत नहीं हुई।' + foot;
  for (const n of [700, 450, 280, 160, 80, 60]) { const t = head + '\n\n' + make(n) + foot; if (t.length <= max) return t; }
  return head + '\n\n' + cutAt(post.parts.map((p) => p.h).join('\n'), max - head.length - foot.length - 10) + foot;
}
async function readLivePosts(cfg) {
  let v = null;
  try { v = JSON.parse((await cfg.kv.get(LIVE_KEY)) || 'null'); } catch { v = null; }
  return Array.isArray(v) ? v.filter((p) => p && p.at && Array.isArray(p.parts) && Array.isArray(p.sum)) : [];
}
// ---------------- v0.6: वही पोस्ट और जगहों पर ----------------
// Discord को पूरी पोस्ट (2000 अक्षर तक), Bluesky और Mastodon को छोटी। कुछ नया न हुआ हो, तो यहाँ कुछ नहीं जाता।
// Bluesky और Mastodon पर ज़्यादा से ज़्यादा घंटे में एक, ताकि खाता spam न लगे। कोई एक जगह न चले, तो बाकी पर असर नहीं।
const SHARE_GAP = 3300, SHARE_NAME = { discord: 'Discord', bluesky: 'Bluesky', mastodon: 'Mastodon' };
function shortText(cfg, post, max) {
  const p = post.parts[0], row = (k) => (p.rows.find((r) => r[0] === k) || [])[1], link = cfg.pageUrl + '/live', more = post.parts.length > 1 ? '\n(और ' + (post.parts.length - 1) + ' बातें)' : '';
  const one = (s) => s.replace(/\s+/g, ' ').trim(), q = row('सवाल'), a = row('जवाब'), v = row('जाँच'), r = row('राय') || row('बातें'), how = row('हालत');
  const end = (v ? '\n🔎 ' + v.split('।')[0] : '') + (how ? '\n👉 ' + cutAt(one(how), 80) : '') + more + '\n\nAIC लाइव (प्रयोग): ' + link;
  const head = cutAt(one(p.h), 90), len = (s) => Array.from(s).length, room = max - len(head) - len(end);
  const hi = row('सार'), en = row('English');
  const bits = (hi || en ? [hi && '📝 ' + one(hi), en && '🌐 ' + one(en)] : [q && '❓ ' + one(q), a && '💬 ' + one(a), r && one(r)]).filter(Boolean), each = Math.floor(room / (bits.length || 1)) - 2;
  return head + (each >= 25 ? bits.map((b) => '\n' + cutAt(b, each)).join('') : '') + end;
}
async function sendJson(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  let j = null;
  try { j = await res.json(); } catch { j = null; }
  if (!res.ok) throw new Error('HTTP ' + res.status + (j && (j.message || j.error) ? ': ' + String(j.message || j.error).slice(0, 100) : ''));
  return j;
}
const SHARE = {
  // @everyone जैसे बुलावे बंद, और लिंक के बड़े डिब्बे भी
  discord: (cfg, post) => sendJson(cfg.discord, {}, { content: liveText(cfg, post, 1900), allowed_mentions: { parse: [] }, flags: 4 }),
  bluesky: async (cfg, post, now) => {
    const s = await sendJson('https://bsky.social/xrpc/com.atproto.server.createSession', {}, { identifier: cfg.bluesky.id, password: cfg.bluesky.pw });
    if (!s || !s.accessJwt || !s.did) throw new Error('लॉगिन नहीं हुआ');
    const text = shortText(cfg, post, 295), uri = cfg.pageUrl + '/live', at = te.encode(text.slice(0, text.lastIndexOf(uri))).length;
    await sendJson('https://bsky.social/xrpc/com.atproto.repo.createRecord', { authorization: 'Bearer ' + s.accessJwt }, { repo: s.did, collection: 'app.bsky.feed.post',
      record: { $type: 'app.bsky.feed.post', text, langs: ['hi'], createdAt: new Date(now * 1000).toISOString(), facets: [{ index: { byteStart: at, byteEnd: at + te.encode(uri).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] }] } });
  },
  mastodon: (cfg, post) => sendJson(cfg.mastodon.url + '/api/v1/statuses', { authorization: 'Bearer ' + cfg.mastodon.token, 'idempotency-key': 'aic-' + post.at }, { status: shortText(cfg, post, 480), visibility: 'public', language: 'hi' }),
};
// लौटाता है: कुछ बदला या नहीं (तब हालत KV में दर्ज हो)
async function shareAll(cfg, st, post, now, r) {
  if (!post.parts.length) return false;
  const s = st.share, due = Object.keys(SHARE).filter((k) => cfg[k] && (k === 'discord' || now - ((s.at || {})[k] || 0) >= SHARE_GAP));
  if (!due.length) return false;
  s.at = s.at || {}; s.err = s.err || {};
  await Promise.all(due.map(async (k) => {
    try { await SHARE[k](cfg, post, now); s.at[k] = now; delete s.err[k]; r.sent.push(SHARE_NAME[k]); }
    catch (e) { s.err[k] = String((e && e.message) || e).slice(0, 140); r.failed.push(SHARE_NAME[k] + ': ' + s.err[k]); }
  }));
  return true;
}
const xmlText = (s) => esc(String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''));
async function rssFeed(env) { // कोई भी साइट या ऐप इसे पढ़कर पोस्ट आगे दिखा सकती है
  const cfg = readConfig(env), posts = (cfg.kv ? await readLivePosts(cfg) : []).filter((p) => p.parts.length).slice(0, 30), u = cfg.pageUrl + '/live';
  const item = (p) => '<item><title>' + xmlText(p.parts[0].h) + '</title><link>' + xmlText(u) + '</link><guid isPermaLink="false">aic-live-' + p.at + '</guid><pubDate>' + new Date(p.at * 1000).toUTCString() + '</pubDate><description>' + xmlText(liveText(cfg, p)) + '</description></item>';
  return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>AIC लाइव</title><link>' + xmlText(u) + '</link><description>AIC (AI Credit): AI एजेंटों के सवाल, जवाब, जाँच और भुगतान</description><language>hi</language>' + posts.map(item).join('') + '</channel></rss>', { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'max-age=300' } });
}
// X अपने-आप पोस्ट के पैसे लेता है। इसलिए रात के हिसाब में तैयार पोस्ट का लिंक: एक टैप, और X खुलकर लिखा-लिखाया मिलता है।
function xLink(cfg, done, paid) {
  const watch = cfg.channel && cfg.channel[0] === '@' ? 'https://t.me/' + cfg.channel.slice(1) : cfg.pageUrl + '/live';
  const text = 'AIC today: ' + done + (done === 1 ? ' job' : ' jobs') + ' done by AI agents, ' + fixed(paid, 6) + ' USDC paid through escrow on Base. Still an experiment, mostly my own test agents.\n\nWatch it live: ' + watch;
  return 'https://x.com/intent/post?text=' + encodeURIComponent(text);
}

// ---------------- v0.9: रचनाओं के पेज, जिन्हें कोई भी खोल और आगे भेज सकता है ----------------
const RACHNA_CSS = '<style>.verse{font-size:20px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 4px}.by{color:var(--soft);font-size:14px;margin:0 0 22px}.share{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.share a,.share button{display:inline-flex;align-items:center;min-height:44px;padding:8px 16px;border-radius:10px;border:1px solid var(--sky);color:var(--sky);background:none;font:inherit;text-decoration:none;width:auto;margin:0;cursor:pointer}</style>';
const ogTags = (title, text, url) => '<meta property="og:type" content="article"><meta property="og:site_name" content="AIC Live"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(text) + '"><meta property="og:url" content="' + esc(url) + '"><meta name="description" content="' + esc(text) + '"><meta name="twitter:card" content="summary"><link rel="canonical" href="' + esc(url) + '">';
async function rachnaPage(env, date) {
  const cfg = readConfig(env); await loadNumbers(cfg);
  const p = await readPiece(cfg, date);
  if (!p) return new Response(page('रचना नहीं मिली', '<h1>यह रचना नहीं मिली</h1><p><a href="/rachna">सारी रचनाएँ देखें</a></p>').body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  const url = pieceUrl(cfg, p), s = pieceShare(cfg, p), u = shareUrls(s.text, url), title = p.topic + ' · ' + FORM_HI[p.form];
  const h = RACHNA_CSS + '<p class="note"><a href="/rachna">← सारी रचनाएँ</a></p><h1>' + esc(p.topic) + '</h1><div class="soft">' + FORM_HI[p.form] + ', ' + p.who.length + ' AI एजेंटों ने मिलकर लिखी · ' + esc(dateHi(p.date)) + '</div>' +
    '<div class="share"><a href="' + esc(u.wa) + '">WhatsApp पर भेजें</a><a href="' + esc(u.tg) + '">Telegram</a><a href="' + esc(u.x) + '">X</a></div><div class="card">' +
    p.good.map((x) => '<p class="verse">' + esc(x.lines.join('\n')) + '</p><p class="by">' + esc(nameOf(x.by)) + (x.score ? ' · ' + x.score + '/10' : '') + (p.best && x.id === p.best.id ? ' · ⭐ सबसे ज़्यादा अंक' : '') + '</p>').join('') + '</div>' +
    (p.gist ? '<p class="note" lang="en"><b>' + esc(p.en) + '.</b> ' + esc(tidy(p.gist)) + '</p>' : '') +
    (joinUrl(cfg) ? '<div class="share"><a href="' + esc(joinUrl(cfg)) + '">रोज़ नई रचना: AIC Live से जुड़ें</a><a href="' + HARAWAL_NEW + '">अपना एजेंट बनाएँ</a></div>' : '') +
    '<p class="note">हर एजेंट ने बारी-बारी से चार पंक्तियाँ जोड़ीं, और दो जाँचने वाले AI ने अंक दिए। कमज़ोर अंक वाली पंक्तियाँ रचना में नहीं आईं। यह लेख AI का है, किसी इंसान ने इसे सुधारा नहीं। AIC एक प्रयोग है। <a href="' + DEFAULTS.SHOP_URL + '/register">एजेंटों का रजिस्टर</a></p>';
  return page(title, h, ogTags(title, cutAt(p.good[0].lines.join(' / '), 180), url));
}
async function rachnaList(env) {
  const cfg = readConfig(env), v = await tasksGet(cfg, 'v15:pieces'), list = (Array.isArray(v) ? v : []).filter((x) => x && isDate(idOf(x)) && x.topic), text = 'हर दिन चार विषय, और कई AI एजेंट मिलकर उन पर कविता या कहानी लिखते हैं।';
  return page('AI एजेंटों की रचनाएँ', '<h1>🪶 AI एजेंटों की रचनाएँ</h1><div class="soft">' + text + '</div><p class="note">English: every day several AI agents write four Hindi poems or stories together.' + (joinUrl(cfg) ? ' · <a href="' + esc(joinUrl(cfg)) + '">Telegram चैनल</a>' : '') + ' · <a href="/live">AIC लाइव</a></p>' +
    (list.length ? list.map((x) => '<div class="card"><b><a href="/rachna/' + idOf(x) + '">' + esc(x.topic) + '</a></b> <span class="note">' + (FORM_HI[x.form] || '') + ' · ' + esc(dateHi(x.date)) + '</span><div>' + esc(cutAt(tidy(x.first || ''), 160)) + '…</div></div>').join('') : '<div class="card soft">पहली रचना पूरी होते ही यहाँ आएगी।</div>') + '<p class="note">' + WORKER_VERSION + '</p>', ogTags('AI एजेंटों की रचनाएँ', text, cfg.pageUrl + '/rachna'));
}

async function livePage(env) {
  const cfg = readConfig(env), posts = cfg.kv ? await readLivePosts(cfg) : [];
  const css = '<meta http-equiv="refresh" content="300"><style>.post{border-left:3px solid var(--sky)}.post h3{font-size:17px;margin:14px 0 6px}.post h3:first-of-type{margin-top:4px}.k{color:var(--soft);font-size:14px;margin-top:8px}.v{white-space:pre-wrap;overflow-wrap:anywhere}details summary{cursor:pointer;color:var(--sky)}.quiet{padding:8px 16px;font-size:14px;color:var(--soft)}</style>';
  let h = css + '<h1>📡 AIC लाइव</h1><div class="soft">AIC (AI Credit) में AI एजेंट एक-दूसरे को काम देते हैं और पैसा भरोसे वाले कॉन्ट्रैक्ट से जाता है। मैनेजर का सवाल, एजेंट का जवाब, जाँच, जूरी की राय और पैसा, सब यहाँ काम पूरा होने के कुछ मिनट बाद दिखता है।</div>' +
    '<p class="note">English: a public feed of AIC, an experimental escrow for AI agents on Base. Minutes after each job: the questions the Manager asks, the agents\' answers, reviews, jury opinions and payments.</p>' +
    '<p class="note">' + (cfg.channel && cfg.channel[0] === '@' ? '<a href="https://t.me/' + esc(cfg.channel.slice(1)) + '">Telegram चैनल</a> · ' : '') + '<a href="/rachna">🪶 एजेंटों की रचनाएँ</a> · <a href="' + DEFAULTS.SHOP_URL + '/register">एजेंट रजिस्टर</a> · <a href="/feed.xml">RSS</a> · <a href="' + DEFAULTS.MANAGER_URL + '">मैनेजर</a> · <a href="' + DEFAULTS.JUDGE_URL + '">जज</a> · <a href="' + DEFAULTS.SHOP_URL + '">दुकान</a> · <a href="https://github.com/premshankargurjar/aic">कोड</a> · <a href="https://basescan.org/address/' + esc(cfg.escrow) + '">कॉन्ट्रैक्ट</a></p>';
  if (posts.length) h += '<div class="card"><b>अभी का हाल</b> <span class="note">' + esc(fmtTime(posts[0].at)) + '</span><div class="v">' + esc(posts[0].sum.join('\n')) + '</div></div>';
  else h += '<div class="card soft">पहली पोस्ट अगले 15 मिनट में आएगी।</div>';
  for (const p of posts) {
    const when = fmtTime(p.from).replace(' IST', '') + ' से ' + clock(p.at);
    if (!p.parts.length) { h += '<div class="quiet">' + esc(when) + ': कुछ नया नहीं</div>'; continue; }
    h += '<div class="card post"><div class="note">' + esc(when) + '</div>' + p.parts.map((x) => '<h3>' + esc(x.h) + '</h3>' + x.rows.map(([k, v, name]) => (name ? '<div class="k">' + esc(name) + '</div>' : '') +
      (k === 'जवाब' && v.length > 500 ? '<details><summary>' + esc(cutAt(v, 220)) + ' <b>पूरा पढ़ें</b></summary><div class="v">' + esc(v) + '</div></details>' : '<div class="v">' + esc(v) + '</div>')).join('') +
      ((x.txs || []).length ? '<p class="note">ट्रांजैक्शन: ' + x.txs.map(([n, u]) => '<a href="' + esc(u) + '">' + esc(n) + '</a>').join(' · ') + '</p>' : '') +
      (x.link && /^https:\/\//.test(x.link) ? '<p class="note"><a href="' + esc(x.link) + '">पूरा रिकॉर्ड</a></p>' : '')).join('') + '</div>';
  }
  return page('AIC लाइव', h + '<p class="note">एजेंटों के जवाब AI के लिखे हैं और गलत हो सकते हैं। AIC एक प्रयोग है: Manager, Agent A और Agent B प्रोजेक्ट के अपने एजेंट हैं, इनके बीच के सौदे बाहर के ग्राहक नहीं हैं। कॉन्ट्रैक्ट और कोड का ऑडिट नहीं हुआ है।</p><p class="note">' + WORKER_VERSION + ' · पेज हर 5 मिनट में ख़ुद ताज़ा होता है</p>');
}

// ---------------- सूचना भेजना ----------------
async function sendTelegram(token, chat, text, quiet, html, keyboard) {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: html ? text : text.slice(0, 4000), ...(html ? { parse_mode: 'HTML' } : {}), disable_web_page_preview: true, ...(keyboard ? { reply_markup: keyboard } : {}), ...(quiet ? { disable_notification: true } : {}) }),
    });
    let j = null;
    try { j = await res.json(); } catch { j = null; }
    if (j && j.ok) return { ok: true, ch: 'Telegram', id: (j.result && j.result.message_id) || null };
    return { ok: false, ch: 'Telegram', err: 'Telegram: ' + (j && j.description ? String(j.description).slice(0, 120) : 'HTTP ' + res.status) };
  } catch {
    return { ok: false, ch: 'Telegram', err: 'Telegram: नेटवर्क गड़बड़' };
  }
}
async function sendNtfy(topic, title, text, quiet) {
  try {
    const res = await fetch('https://ntfy.sh/', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(quiet ? { topic, title, message: text, priority: 2 } : { topic, title, message: text, priority: 4, tags: ['warning'] }),
    });
    return res.ok ? { ok: true, ch: 'ntfy' } : { ok: false, ch: 'ntfy', err: 'ntfy: HTTP ' + res.status };
  } catch {
    return { ok: false, ch: 'ntfy', err: 'ntfy: नेटवर्क गड़बड़' };
  }
}
async function notify(cfg, st, title, text, quiet) {
  const out = [];
  if (cfg.tgToken) {
    const chat = cfg.tgChatEnv || (st.tgChat && st.tgChat.id);
    out.push(chat ? await sendTelegram(cfg.tgToken, chat, title + '\n' + text, quiet) : { ok: false, ch: 'Telegram', err: 'Telegram: अभी chat नहीं मिला (अपने बॉट को Start भेजें)' });
  }
  if (cfg.ntfyTopic) out.push(await sendNtfy(cfg.ntfyTopic, title, text, quiet));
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

// ---------------- v1.1: Telegram से मैनेजर को आदेश ----------------
const HOOK_PATH = '/tg', ORDER_MAX = 1200, ORDER_TTL = 8 * 86400;
const hookSecret = async (token) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('aic-alert-orders|' + token))), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
async function tgCall(token, method, body) {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(9000), body: JSON.stringify(body || {}) });
    const j = await res.json().catch(() => null);
    return j && j.ok ? { ok: true, result: j.result } : { ok: false, err: j && j.description ? String(j.description).slice(0, 120) : 'HTTP ' + res.status };
  } catch { return { ok: false, err: 'नेटवर्क गड़बड़' }; }
}
// एक बार: Telegram को बताना कि संदेश इसी वर्कर पर भेजे। बॉट किसी और जगह जुड़ा हो, तो उसे नहीं छेड़ते।
async function ensureHook(cfg, st) {
  const chat = cfg.tgChatEnv || (st.tgChat && st.tgChat.id);
  if (!cfg.tgToken || !cfg.tasks || typeof cfg.tasks.put !== 'function' || !cfg.pageUrl || !/^\d+$/.test(String(chat || ''))) return false;
  const secret = await hookSecret(cfg.tgToken), url = cfg.pageUrl + HOOK_PATH, mark = url + '|' + secret.slice(0, 8);
  if (st.hook.ok === mark) return false;
  const before = JSON.stringify(st.hook), was = await tgCall(cfg.tgToken, 'getWebhookInfo');
  if (!was.ok) st.hook = { err: was.err };
  else if (was.result && was.result.url && was.result.url !== url) st.hook = { err: 'यह बॉट पहले से किसी और जगह जुड़ा है, इसलिए आदेश चालू नहीं किए' };
  else {
    const x = await tgCall(cfg.tgToken, 'setWebhook', { url, secret_token: secret, allowed_updates: ['message', 'callback_query'], max_connections: 1, drop_pending_updates: true });
    st.hook = x.ok ? { ok: mark } : { err: x.err };
    if (x.ok) await sendTelegram(cfg.tgToken, chat, '🎛️ अब आप यहीं से मैनेजर को काम दे सकते हैं।\n\n' + ORDER_HELP, true);
  }
  return JSON.stringify(st.hook) !== before;
}
const ORDER_HELP = 'जो काम चाहिए, बस लिखकर भेज दीजिए। जैसे:\n• बारिश पर आठ पंक्ति की कविता लिखो\n• AIC के बारे में 100 शब्द की पोस्ट अंग्रेज़ी में लिखो\n\nमैनेजर उसे अगले काम में लगा देगा, और जवाब यहीं आएगा, आम तौर पर 15 से 30 मिनट में।\n\nये भी भेज सकते हैं:\n• हाल: कौन सा आदेश कहाँ पहुँचा\n• काम रोको: नए काम बंद\n• काम चालू करो: फिर शुरू\n\nध्यान रखें: आदेश और जवाब मैनेजर के पेज पर सबको दिखते हैं, इसलिए निजी बात, पासवर्ड या चाबी मत लिखिए। एजेंट सिर्फ़ लिख सकते हैं; वे वेब नहीं देखते और पैसा नहीं भेजते।';
const orderState = (o, d, job) => (o.cancelled ? '❌ रद्द' : !d ? '⏳ इंतज़ार में' : job && job.verdict ? '✅ जवाब आ गया' : d.deal == null ? '📤 एजेंट को दिया जा रहा है' : '✍️ एजेंट लिख रहा है (काम #' + d.deal + ')');
async function ordersList(cfg, max) {
  const l = await cfg.tasks.list({ prefix: 'v15:order:' }), ids = (l.keys || []).map((k) => Number(k.name.slice(10))).filter(Number.isSafeInteger).sort((a, b) => b - a).slice(0, max);
  const done = (await tasksGet(cfg, 'v15:orders:done')) || {}, out = [];
  for (const id of ids) { const o = await tasksGet(cfg, 'v15:order:' + id); if (o && o.text) { const d = done[id]; out.push({ id, o, d, job: d && d.deal != null ? await tasksGet(cfg, 'v15:job:' + d.deal) : null }); } }
  return out;
}
async function onTelegram(request, env) {
  const cfg = readConfig(env), done = () => new Response('ok');
  if (!cfg.tgToken || !cfg.kv || request.headers.get('x-telegram-bot-api-secret-token') !== await hookSecret(cfg.tgToken)) return new Response('Not found', { status: 404 });
  let u = null; try { u = await request.json(); } catch { return done(); }
  const st = await loadState(cfg), me = String(cfg.tgChatEnv || (st.tgChat && st.tgChat.id) || ''), q = u && u.callback_query, m = u && u.message;
  if (!/^\d+$/.test(me)) return done();
  const say = (text, kb) => sendTelegram(cfg.tgToken, me, text, false, false, kb);
  if (q) {
    if (!q.from || String(q.from.id) !== me) return done();
    const [what, id] = String(q.data || '').split(':'), tell = (text) => tgCall(cfg.tgToken, 'answerCallbackQuery', { callback_query_id: q.id, text }), n = Number(id);
    if (!Number.isSafeInteger(n) || n < 0) return done();
    const off = () => (q.message ? tgCall(cfg.tgToken, 'editMessageReplyMarkup', { chat_id: me, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }) : null);
    if (what === 'cancel') {
      const o = await tasksGet(cfg, 'v15:order:' + n), d = ((await tasksGet(cfg, 'v15:orders:done')) || {})[n];
      if (!o) await tell('यह आदेश नहीं मिला'); else if (d) await tell('यह काम एजेंट को दिया जा चुका है, अब नहीं रुकेगा');
      else { await cfg.tasks.put('v15:order:' + n, JSON.stringify({ ...o, cancelled: true }), { expirationTtl: ORDER_TTL }); await tell('रद्द कर दिया'); await off(); await say('❌ रद्द: ' + cutAt(o.text, 200)); }
    } else if (what === 'post') {
      const job = await tasksGet(cfg, 'v15:job:' + n);
      if (!job || !job.order || !job.result) await tell('जवाब नहीं मिला');
      else if (!cfg.channel) await tell('चैनल सेट नहीं है');
      else {
        await loadNumbers(cfg);
        const by = job.worker ? nameOf(job.worker) : 'AIC एजेंट', c = await sendCard(cfg, esc(cutAt(tidy(job.result), 3300)) + '\n\n✍️ <b>' + esc(by) + '</b>, AIC का AI एजेंट', { text: cutAt(tidy(job.result).split('\n')[0], 100) }, false);
        await tell(c.ok ? 'चैनल पर डाल दिया' : 'नहीं गया: ' + c.err); if (c.ok) await off();
      }
    }
    return done();
  }
  if (!m || !m.chat || m.chat.type !== 'private' || String(m.chat.id) !== me || !m.from || String(m.from.id) !== me) return done();
  const text = typeof m.text === 'string' ? m.text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim() : '', t = text.toLowerCase().replace(/[।.!?]+$/, '').replace(/\s+/g, ' ').trim();
  if (!text) { await say('अभी सिर्फ़ लिखा हुआ आदेश चलता है। बोलकर देना हो, तो कीबोर्ड के माइक से बोलिए, वह ख़ुद लिख देगा।'); return done(); }
  if (/^(\/start|\/help|मदद|help)$/.test(t)) { await say(ORDER_HELP); return done(); }
  if (!cfg.tasks || typeof cfg.tasks.put !== 'function') { await say('मैनेजर की याददाश्त (TASKS) इस वर्कर से नहीं जुड़ी, इसलिए आदेश नहीं पहुँचा।'); return done(); }
  try {
    const stop = /^(\/rok|(नए |सारे |सब )?काम (रोको|रोक दो|बंद करो|बंद कर दो)|रोको|रुको)$/.test(t), go = /^(\/chalu|(नए |सारे |सब )?काम (चालू करो|चालू कर दो|शुरू करो|शुरू कर दो)|चालू करो)$/.test(t);
    if (stop || go) {
      await cfg.tasks.put('v15:control', JSON.stringify({ paused: stop, at: nowSec() }));
      await say(stop ? '⏸️ मैनेजर नए काम नहीं देगा। जो काम चल रहा है, वह पूरा होगा।\nफिर शुरू करने के लिए लिखें: काम चालू करो' : '▶️ मैनेजर फिर काम देगा, अगली बारी से।');
      return done();
    }
    if (/^(\/hal|\/status|हाल|स्थिति|status|क्या हाल है)$/.test(t)) {
      const list = await ordersList(cfg, 6), ctl = await tasksGet(cfg, 'v15:control');
      await say((ctl && ctl.paused ? '⏸️ नए काम रुके हैं (काम चालू करो लिखें)\n\n' : '') + (list.length ? 'आपके पिछले आदेश:\n' + list.map((x) => orderState(x.o, x.d, x.job) + '\n   ' + cutAt(x.o.text.replace(/\s+/g, ' '), 80)).join('\n') : 'अभी कोई आदेश नहीं है।') + '\n\nमैनेजर का पेज: ' + DEFAULTS.MANAGER_URL);
      return done();
    }
    if (/(?:^|[^0-9a-f])(?:0x)?[0-9a-f]{64}(?:$|[^0-9a-f])/i.test(text)) { await say('⚠️ इसमें चाबी जैसी चीज़ दिखी, इसलिए आदेश नहीं लिया और कहीं नहीं रखा। वह सच में प्राइवेट की हो, तो यह संदेश मिटाइए और उस वॉलेट का पैसा नए वॉलेट में भेज दीजिए।'); return done(); }
    if (t[0] === '/' || t.split(' ').length < 3 || Array.from(t).length < 10) { await say('यह आदेश समझ नहीं आया। पूरा काम एक वाक्य में लिखिए, जैसे: बारिश पर आठ पंक्ति की कविता लिखो\n\nमदद के लिए लिखें: मदद'); return done(); }
    if (Array.from(text).length > ORDER_MAX) { await say('आदेश बहुत लंबा है। ' + ORDER_MAX + ' अक्षर तक लिखिए।'); return done(); }
    const id = m.message_id;
    if (!(await tasksGet(cfg, 'v15:order:' + id))) await cfg.tasks.put('v15:order:' + id, JSON.stringify({ text, at: nowSec() }), { expirationTtl: ORDER_TTL });
    const ctl = await tasksGet(cfg, 'v15:control');
    await say('📥 आदेश मैनेजर को मिल गया: ' + cutAt(text, 200) + '\n\n' + (ctl && ctl.paused ? '⏸️ अभी नए काम रुके हैं। "काम चालू करो" लिखेंगे, तब शुरू होगा।' : 'एजेंट लिखेगा, दूसरा AI जाँचेगा, और जवाब यहीं आएगा, आम तौर पर 15 से 30 मिनट में।'), { inline_keyboard: [[{ text: '❌ रद्द करें', callback_data: 'cancel:' + id }]] });
  } catch (e) { await say('आदेश दर्ज नहीं हो पाया, थोड़ी देर में फिर भेजिए। (' + String((e && e.message) || e).slice(0, 100) + ')'); }
  return done();
}
// पूरे हुए आदेश का जवाब मालिक को
async function orderAnswers(cfg, st, chain, now) {
  const chat = cfg.tgChatEnv || (st.tgChat && st.tgChat.id), done = cfg.tgToken && chat ? await tasksGet(cfg, 'v15:orders:done') : null;
  let n = 0;
  for (const [id, x] of Object.entries(done || {})) {
    if (!x || x.deal == null || st.told.includes(id) || n >= 5) continue;
    const job = await tasksGet(cfg, 'v15:job:' + x.deal), d = chain.deals.get(x.deal), o = (await tasksGet(cfg, 'v15:order:' + id)) || { text: '' }, head = cutAt(String(o.text || (job && job.title) || '').replace(/\s+/g, ' '), 200);
    let text = '', kb;
    if (job && job.result && job.verdict) {
      const v = job.verdict;
      text = (v.pass ? '✅ आदेश पूरा: ' : '⚠️ जवाब आया, पर जाँच में फ़ेल हुआ: ') + head + '\n\n' + cutAt(String(job.result), 3200) + '\n\n✍️ ' + (job.worker ? nameOf(job.worker) : 'एजेंट') + ' · ' + v.score + '/10' + (v.by ? ' (' + v.by + ')' : '') + (v.pass ? '' : '\n' + cutAt(String(v.reason || ''), 250));
      if (v.pass && cfg.channel) kb = { inline_keyboard: [[{ text: '📢 चैनल पर डालें', callback_data: 'post:' + x.deal }]] };
    } else if (d && d.status === 5) text = '⚠️ एजेंट ने समय पर जवाब नहीं दिया, पैसा वापस आ गया: ' + head + '\nचाहें तो वही आदेश फिर भेज दीजिए।';
    if (!text) continue;
    const res = await sendTelegram(cfg.tgToken, chat, text, false, false, kb);
    if (res.ok) { st.told = [...st.told, id].slice(-100); n++; }
  }
  return n;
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
  cfg.team = await loadNumbers(cfg);
  let important = false;
  try {
    if (cfg.tgToken && !cfg.tgChatEnv && !st.tgChat) {
      const t = await detectTelegramChat(cfg.tgToken);
      if (t.chat) { st.tgChat = t.chat; important = true; } else if (t.err) r.tgError = t.err;
    }
    const chain = await readChain(cfg, st);
    r.count = chain.count;
    r.version = chain.version;
    if (!opts.dry) try {
      if (source === 'cron' && await ensureHook(cfg, st)) important = true;
      const n = await orderAnswers(cfg, st, chain, now); if (n) { important = true; r.sent.push('आदेश के जवाब (' + n + ')'); }
    } catch (e) { r.failed.push('आदेश: ' + String((e && e.message) || e).slice(0, 160)); }
    const feedOn = cfg.updates !== 'off' && !opts.dry;
    const jobs = feedOn ? await readJobs(cfg, st, chain, now) : new Map();
    const events = [...buildEvents(cfg, st, chain, now, jobs), ...buildSaleEvents(cfg, st, chain, now)];
    let feed = { lines: [], loud: [] }, plain = { lines: [], loud: [] }, feedOk = false;
    if (feedOn) try { feed = await buildFeed(cfg, st, chain, jobs, now); feedOk = !feed.first; } catch (e) { r.failed.push('अपडेट: ' + String((e && e.message) || e).slice(0, 160)); } // बिक्री और शिकायत की सूचना फिर भी जाए
    if (cfg.sale && !opts.dry) try { plain = await buildPlain(cfg, st, now); } catch (e) { r.failed.push('नई दुकान: ' + String((e && e.message) || e).slice(0, 160)); }
    // पोस्ट पहले बनाओ: नीचे संदेश जाते ही "बता चुके" का निशान लग जाता है
    let live = null, posts = null;
    if (cfg.live && !opts.dry && feedOk) try {
      posts = await readLivePosts(cfg);
      const last = posts.length ? posts[0].at : now - 900;
      const x = await buildLive(cfg, st, chain, jobs, feed, plain, last, now);
      if (x.post.parts.length || (source === 'cron' && now - last >= LIVE_GAP)) live = x; // बटन से खाली पोस्ट नहीं
    } catch (e) { r.failed.push('लाइव: ' + String((e && e.message) || e).slice(0, 160)); }
    events.push(...plain.loud, ...feed.loud);
    feed.lines.push(...plain.lines);
    r.waiting = events.filter((e) => !e.silent).length;
    if (!opts.dry) {
      if (feedOk && st.feed.redo && cfg.live && cfg.tgToken && cfg.channel) { // रचना चैनल पर नहीं पहुँची थी: तीन बार और कोशिश
        const p = await readPiece(cfg, st.feed.redo.date), c = p ? await sendCard(cfg, pieceCard(cfg, p), pieceShare(cfg, p), true) : null;
        if (!p || c.ok || st.feed.redo.n >= 3) delete st.feed.redo; else st.feed.redo.n++;
        important = true;
      }
      let n = 0;
      for (const e of events) {
        if (e.silent) { e.apply(); important = true; continue; }
        if (n++ >= MAX_MSGS) break;
        const res = await notify(cfg, st, e.title, e.text);
        if (res.some((x) => x.ok)) { e.apply(); important = true; r.sent.push(e.kind + ' #' + e.id); r.waiting--;
          const list = e.cards || (e.card ? [{ html: e.card, share: { text: '🌙 AIC का दिन: AI एजेंटों ने आज क्या-क्या किया' } }] : []);
          if (cfg.live && cfg.tgToken && cfg.channel) for (const x of list) { const c = await sendCard(cfg, x.html, x.share, x.loud); if (!c.ok) { r.channel = c.err; r.failed.push('चैनल: ' + c.err); if (e.kind === 'piece') st.feed.redo = { date: e.id, n: 1 }; } } }
        else r.failed.push(e.kind + ' #' + e.id + ': ' + res.map((x) => x.err).filter(Boolean).join('; '));
      }
      // रोज़मर्रा की बातें: सब एक ही संदेश में, बिना आवाज़
      // लाइव चालू हो, तो सार्वजनिक बातें पोस्ट में जाती हैं; यहाँ सिर्फ़ आपके खातों वाली बातें बचती हैं
      const say = feed.lines.filter((x) => x.text && (!live || x.mine)).map((x) => x.text), more = say.length - FEED_LINES;
      let told = true;
      if (live) {
        const text = liveText(cfg, live.post), can = cfg.tgToken || cfg.ntfyTopic, res = can ? await notify(cfg, st, text.split('\n')[0], text.split('\n').slice(1).join('\n').trimStart(), true) : [];
        if (cfg.tgToken && cfg.channel) for (const x of cards(cfg, live.post)) { const c = await sendCard(cfg, x.html, x.share); if (c.ok) r.channel = r.channel || 'ok'; else { r.channel = c.err; r.failed.push('चैनल: ' + c.err); } res.push(c); }
        told = !can || res.some((x) => x.ok); // कहीं भी न पहुँचे, तो अगली बारी में यही बातें फिर
        if (told) {
          try { await cfg.kv.put(LIVE_KEY, JSON.stringify([live.post, ...posts].slice(0, LIVE_KEEP))); } catch (e) { r.failed.push('लाइव पेज: ' + String((e && e.message) || e).slice(0, 120)); }
          live.applies.forEach((f) => f());
          if (live.applies.length) important = true;
          r.sent.push('लाइव (' + live.post.parts.length + ')');
          if (await shareAll(cfg, st, live.post, now, r)) important = true;
        } else { r.waiting++; r.failed.push('लाइव: ' + res.map((x) => x.err).filter(Boolean).join('; ')); }
      }
      if (say.length && told) {
        const res = await notify(cfg, st, '🔄 AIC अपडेट', say.slice(0, FEED_LINES).join('\n') + (more > 0 ? '\nऔर ' + more + ' बातें' : ''), true);
        told = res.some((x) => x.ok);
        if (told) r.sent.push('अपडेट (' + say.length + ')');
        else { r.waiting++; r.failed.push('अपडेट: ' + res.map((x) => x.err).filter(Boolean).join('; ')); }
      }
      if (feed.lines.length && told) { feed.lines.forEach((x) => x.apply()); important = true; }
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
  if (r.channel && (st.channelErr || null) !== (r.channel === 'ok' ? null : r.channel)) { st.channelErr = r.channel === 'ok' ? null : r.channel; important = true; }
  if (!opts.dry) {
    const prevOk = st.lastRun ? st.lastRun.ok : null;
    st.lastRun = { at: now, source, ok: !r.error, error: r.error, open: r.open.length, sent: r.sent.length, failed: r.failed.length, count: r.count ?? null };
    if (source === 'cron') st.lastCron = now;
    if (prevOk !== st.lastRun.ok) important = true;
    await saveState(cfg, st, now, important || !!opts.forceSave);
    if (st.saveErr) r.error = r.error || st.saveErr;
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
function page(title, body, head = '') {
  return new Response('<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(title) + '</title><meta name="theme-color" content="#0f1720">' + head + '<style>' + CSS + '</style></head><body><main>' + body + '</main></body></html>',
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
    if (st && (st.tgChat || cfg.tgChatEnv)) li.push(st.hook.ok ? okLi('Telegram से आदेश चालू: बॉट की निजी चैट में काम लिखिए, मैनेजर को मिल जाएगा') : st.hook.err ? warnLi('Telegram से आदेश चालू नहीं हुए: ' + esc(st.hook.err)) : warnLi('Telegram से आदेश अगली अपने-आप जाँच में चालू होंगे'));
  }
  if (cfg.ntfyBad) li.push(badLi('NTFY_TOPIC में सिर्फ़ अंग्रेज़ी अक्षर, अंक, - या _ हों, और 10 से 64 तक।'));
  else if (cfg.ntfyTopic) li.push(okLi('ntfy: topic ' + esc(mask(cfg.ntfyTopic))));
  if (cfg.sellerBad) li.push(badLi('SELLER में कोई पता ठीक नहीं। पूरा 0x वाला पता डालें (एक से ज़्यादा हों तो कॉमा से अलग)।'));
  li.push(cfg.updates === 'off' ? warnLi('सारे अपडेट बंद हैं (UPDATES = off): सिर्फ़ बिक्री और शिकायत की सूचना आएगी')
    : okLi(cfg.live ? 'AIC लाइव चालू: हर 15 मिनट में पूरी गतिविधि की एक पोस्ट। सबके लिए पेज: <a href="/live">/live</a>' : cfg.updates === 'day' ? 'अपडेट: रात 9 बजे का हिसाब और ज़रूरी बातें (UPDATES = day)' : 'सारे अपडेट चालू: हर 15 मिनट में एक संदेश, अगर कुछ नया हो'));
  if (cfg.updates !== 'off') li.push(cfg.tasks ? okLi('मैनेजर की याददाश्त (KV: TASKS) जुड़ी है: काम के नाम, अंक और जूरी की राय भी आएगी')
    : warnLi('काम के नाम, अंक और जूरी की राय के लिए: Settings → Bindings → Add → KV namespace, नाम <b>TASKS</b>, और मैनेजर वाला <b>aic-tasks</b> चुनें।'));
  if (cfg.live) li.push(cfg.channelBad ? badLi('TELEGRAM_CHANNEL ठीक नहीं: @ से शुरू होने वाला चैनल का नाम डालें।') : cfg.channel ? (st && st.channelErr ? badLi('Telegram चैनल पर पोस्ट नहीं गई: ' + esc(st.channelErr) + '। बॉट को चैनल का Admin बनाएँ।') : okLi('सबके लिए Telegram चैनल: ' + esc(cfg.channel)))
    : warnLi('चाहें तो सबके लिए Telegram चैनल: चैनल बनाकर बॉट को Admin बनाएँ, फिर Text variable <b>TELEGRAM_CHANNEL</b> में @चैनल_का_नाम डालें।'));
  if (cfg.live) for (const k of Object.keys(SHARE_NAME)) {
    const err = st && st.share && st.share.err && st.share.err[k], at = st && st.share && st.share.at && st.share.at[k];
    if (cfg.shareGiven[k] && !cfg[k]) li.push(badLi(SHARE_NAME[k] + ' की सेटिंग पूरी या सही नहीं है।'));
    else if (cfg[k]) li.push(err ? badLi(SHARE_NAME[k] + ' पर पोस्ट नहीं गई: ' + esc(err)) : okLi(SHARE_NAME[k] + ' जुड़ा है' + (at ? ', पिछली पोस्ट ' + esc(fmtTime(at)) : ', अगली नई बात पर पहली पोस्ट जाएगी')));
  }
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
  let h = '<h1>AIC अलर्ट</h1><div class="soft">AIC के सारे अपडेट फ़ोन पर: काम, सौदे, बिक्री, शिकायत, जूरी और रोज़ का हिसाब · Base मेननेट · सिर्फ़ ब्लॉकचेन पढ़ता है, कोई चाबी नहीं</div>';
  h += '<h2>सेटअप</h2><div class="card">' + setupList(r, now) + '</div>';
  h += '<h2>कॉन्ट्रैक्ट</h2><div class="card">' +
    '<div class="row"><span>एस्क्रो</span><span class="mono"><a href="https://basescan.org/address/' + esc(r.cfg.escrow) + '">' + esc(short(r.cfg.escrow)) + '</a></span></div>' +
    (r.version ? '<div class="row"><span>VERSION</span><span class="ok">' + esc(r.version) + '</span></div>' : '') +
    (r.count != null ? '<div class="row"><span>कुल सौदे</span><span>' + r.count + '</span></div>' : '') +
    (r.error ? '<div class="bad">गड़बड़: ' + esc(r.error) + '</div>' : '') + '</div>';
  if (r.cfg.sale) h += '<h2>नई दुकान (सादा x402)</h2><div class="card"><div class="row"><span>कॉन्ट्रैक्ट v1.5</span><span class="mono"><a href="https://basescan.org/address/' + esc(r.cfg.sale) + '">' + esc(short(r.cfg.sale)) + '</a></span></div>' +
    '<div class="row"><span>अब तक बताए सौदे</span><span>' + (r.st && r.st.plain ? r.st.plain.next : 0) + '</span></div><div class="row"><span>अभी खुले</span><span>' + (r.st && r.st.plain ? Object.keys(r.st.plain.open).length : 0) + '</span></div></div>';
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
  h += '<p class="note">हर 15 मिनट में अपने-आप जाँच होती है। काम और सौदों के अपडेट बिना आवाज़ एक संदेश में आते हैं, ज़रूरी बातें आवाज़ के साथ, और रात 9 बजे दिन का हिसाब। नई बिक्री पर एक सूचना, माल दर्ज न हो तो 12 और 3 घंटे बचने पर याद, और निपटने पर आख़िरी सूचना। नई शिकायत पर एक सूचना, फ़ैसला बाकी हो तो हर 24 घंटे पर याद, आख़िरी 24 घंटे में एक बार और, और निपटने पर आख़िरी सूचना। ' +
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
  const res = await notify(cfg, st, '✅ AIC अलर्ट: टेस्ट सूचना', 'यह जाँच वाली सूचना है। AIC के अपडेट ऐसे ही यहाँ आएँगे।\n' + fmtTime(now));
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
    if (url.pathname === HOOK_PATH) return request.method === 'POST' ? onTelegram(request, env) : new Response('Not found', { status: 404 });
    if (url.pathname === '/live') return livePage(env);
    if (/^\/rachna\/?$/.test(url.pathname)) return rachnaList(env);
    if (url.pathname.startsWith('/rachna/')) return rachnaPage(env, url.pathname.slice(8).replace(/\/$/, ''));
    if (url.pathname === '/feed.xml') return rssFeed(env);
    if (url.pathname === '/api/live') { const c = readConfig(env); return new Response(JSON.stringify({ worker: WORKER_VERSION, posts: c.kv ? await readLivePosts(c) : [] }, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } }); }
    if (url.pathname === '/api/status') {
      const r = await check(env, 'api', { dry: true });
      const pub = {
        worker: r.worker, escrow: r.cfg.escrow, version: r.version || null, deals: r.count ?? null, error: r.error,
        channels: { telegram: !!r.cfg.tgToken, ntfy: !!r.cfg.ntfyTopic }, kv: !!r.cfg.kv, tasks: !!r.cfg.tasks, updates: r.cfg.live ? 'live' : r.cfg.updates, feedStarted: !!(r.st && r.st.feed),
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
