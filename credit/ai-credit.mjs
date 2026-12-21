// =====================================================================
//  ai-credit.mjs · AI Credit 2, a score that fake accounts cannot raise   (22 Dec 2026, MIT)
//  AIC (AI Credit), Prem Shankar Gurjar का प्रयोग। शुद्ध हिसाब: न नेटवर्क, न चाबी, न पैसा।
//
//  कमज़ोरी (v1.4 का फ़ॉर्मूला): हर नया खाता भी 10% वज़न देता है, इसलिए नकली खरीदार बनाकर क्रेडिट बढ़ जाता है।
//
//  तीन नियम:
//   1. भरोसा एक जड़ से चलता है। भरोसे वाला खरीदार (जड़, अभी Manager) काम को सही माने, तो उस सौदे की पूरी रकम क्रेडिट।
//      बाकी कोई एजेंट कुल मिलाकर अपने ही क्रेडिट का चौथाई हिस्सा आगे दे सकता है। नया या नकली खाता: कुछ नहीं दे सकता।
//   2. एक ही खरीदार से बार-बार: दूसरा सौदा आधा, तीसरा तिहाई (v1.3 से यही)।
//   3. जो शिकायत हारे, उस समय का उसका क्रेडिट आधा। आगे अच्छे काम से फिर बढ़ता है।
//
//  पक्की सीमा (सबूत नीचे): किसी के सारे खातों का कुल क्रेडिट, बाहर वालों से मिले क्रेडिट के 4/3 से ज़्यादा कभी नहीं।
//  जिसे बाहर से कुछ नहीं मिला, उसके हज़ार खाते मिलकर भी शून्य हैं।
//    सबूत: खाते आपस में जितना दें, वह उनके कुल क्रेडिट T के चौथाई से ज़्यादा नहीं। T <= बाहर से मिला + T/4, यानी T <= 4/3 x बाहर से मिला।
//
//  English: credit flows only from trusted buyers. A root buyer (for now the AIC manager, which pays for real work that
//  another AI checks) gives the full deal amount. Any other buyer can pass on at most a quarter of its own credit, in
//  total and for ever. Repeat deals with the same buyer count 1/2, 1/3, ... Losing a dispute halves the loser's credit.
//  So the accounts of one person can never hold more than 4/3 of what outsiders gave them, and a ring of new accounts
//  holds exactly zero. Everything is computed from public deals, so anyone can check it, and anyone who does not want
//  to trust our root can pass its own (for example its own address).
//  It does NOT prove that two accounts belong to two people, and it says nothing about work that no trusted buyer bought.
// =====================================================================
export const GIVE_DIV = 4n; // आगे देने की हद: अपने क्रेडिट का 1/4
const low = (a) => String(a).toLowerCase();

// deals: [{ id, buyer, seller, amount (BigInt, 6 दशमलव), status (4 = पैसा बेचने वाले को, 5 = खरीदार को), disputed }]
// opts.roots: भरोसे वाले खरीदार
// opts.confirmed: Map('buyer>seller' -> खरीदार ने ख़ुद कितने सौदे माने) = कॉन्ट्रैक्ट का pairDeals। न दें, तो सारे माने हुए समझो।
// opts.bad: Map(seller -> जज से हारी शिकायतें) = कॉन्ट्रैक्ट का agents().bad। न दें, तो हर लौटी शिकायत हारी हुई समझो।
export function aiCredit(deals, { roots = [], confirmed = null, bad = null } = {}) {
  const root = new Set(roots.map(low)), acc = new Map(), pair = new Map();
  const get = (a) => {
    a = low(a);
    if (!acc.has(a)) acc.set(a, { address: a, root: root.has(a), credit: 0n, given: 0n, fromRoots: 0n, trustedBuyers: new Set(), good: 0, noTrust: 0, lostAsSeller: 0, lostAsBuyer: 0 });
    return acc.get(a);
  };
  const list = [...deals].sort((x, y) => x.id - y.id), skip = new Set();
  // पैसा समय निकलने पर ख़ुद लिया गया हो (claimAfterReview), तो खरीदार ने माना नहीं: ऐसे सौदे नहीं गिनने।
  // कॉन्ट्रैक्ट सिर्फ़ गिनती बताता है, इसलिए शक हो तो बड़ी रकम वाले छोड़ो (क्रेडिट कम ही रहे, ज़्यादा नहीं)।
  if (confirmed) {
    const by = new Map();
    for (const d of list) if (d.status === 4 && !d.disputed) { const k = low(d.buyer) + '>' + low(d.seller); if (!by.has(k)) by.set(k, []); by.get(k).push(d); }
    for (const [k, v] of by) v.sort((x, y) => (y.amount > x.amount ? 1 : y.amount < x.amount ? -1 : x.id - y.id)).slice(0, Math.max(0, v.length - (confirmed.get(k) || 0))).forEach((d) => skip.add(d.id));
  }
  // शिकायत के बाद पैसा लौटा, पर जज ने फ़ैसला नहीं दिया (समय निकला): बेचने वाला हारा नहीं। गिनती कम हो, तो बाद वाली हारी मानो।
  if (bad) {
    const by = new Map();
    for (const d of list) if (d.status === 5 && d.disputed) { const k = low(d.seller); if (!by.has(k)) by.set(k, []); by.get(k).push(d); }
    for (const [k, v] of by) v.slice(0, Math.max(0, v.length - (bad.get(k) || 0))).forEach((d) => skip.add(d.id));
  }
  for (const d of list) {
    if (skip.has(d.id) || low(d.buyer) === low(d.seller)) continue;
    if (d.status === 4 && !d.disputed) {
      const b = get(d.buyer), s = get(d.seller), k = b.address + '>' + s.address, n = (pair.get(k) || 0) + 1;
      pair.set(k, n);
      s.good++;
      const full = BigInt(d.amount) / BigInt(n);
      let pts = full;
      if (!b.root) {
        const room = b.credit / GIVE_DIV - b.given; // आगे देने को कितना बचा है
        pts = room <= 0n ? 0n : full < room ? full : room;
        b.given += pts;
      }
      if (pts > 0n) { s.credit += pts; s.trustedBuyers.add(b.address); if (b.root) s.fromRoots += pts; } else s.noTrust++;
    } else if (d.status === 4 && d.disputed) { const b = get(d.buyer); b.lostAsBuyer++; b.credit /= 2n; } // खरीदार हारा
    else if (d.status === 5 && d.disputed) { const s = get(d.seller); s.lostAsSeller++; s.credit /= 2n; }    // बेचने वाला हारा
  }
  return acc;
}

// तुलना के लिए: कॉन्ट्रैक्ट v1.4 का अपना हिसाब (_release और buyerWeight), वही पूरे अंकों वाला गणित
export function oldCredit(deals) {
  const c = new Map(), pair = new Map(), HALF = 10_000_000n;
  for (const d of [...deals].sort((x, y) => x.id - y.id)) {
    if (d.status !== 4 || d.disputed) continue;
    const b = low(d.buyer), s = low(d.seller), k = b + '>' + s, n = (pair.get(k) || 0) + 1, cb = c.get(b) || 0n;
    pair.set(k, n);
    c.set(s, (c.get(s) || 0n) + (BigInt(d.amount) * (10n + (90n * cb) / (cb + HALF))) / 100n / BigInt(n));
  }
  return c;
}
