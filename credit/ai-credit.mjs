// =====================================================================
//  ai-credit.mjs · AI Credit 2, a score that fake accounts cannot raise   (21 Dec 2026, MIT)
//  28 Dec 2026: one record for two contracts. The deals of v1.5 come first, then those of v1.6 (written as 1600000 + number).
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
export { GIVE_DIV, ERA, CREDIT_MAX, BOOK_KEY, CREDIT_SEL, creditFold, creditBook, creditScores };

// सीधे सौदों की सूची से (टेस्ट और हमलों के लिए)। deals: [{ id, buyer, seller, amount, status (4 = पैसा बेचने वाले को, 5 = खरीदार को), disputed }]
export function aiCredit(deals, { roots = [], confirmed = null, bad = null } = {}) {
  const names = [], at = new Map(), idx = (x) => { x = low(x); if (!at.has(x)) { at.set(x, names.length); names.push(x); } return at.get(x); };
  const rows = deals.filter((d) => d.status === 4 || (d.status === 5 && d.disputed)).map((d) => [d.id, idx(d.buyer), idx(d.seller), Number(d.amount), d.status === 5 ? 2 : d.disputed ? 1 : 0]);
  const root = new Set(roots.map(low));
  const acc = creditFold(rows, names, (i) => root.has(names[i]), confirmed && new Map([...confirmed].map(([k, v]) => [pairKey(...k.split('>').map(idx)), v])), bad && new Map([...bad].map(([k, v]) => [idx(k), v])));
  return new Map(acc.map((x) => [x.address, x]));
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
