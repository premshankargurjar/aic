// Tests and attacks for credit/ai-credit.mjs. No network.   node tests/credit/ai-credit.test.mjs
import { aiCredit, oldCredit, GIVE_DIV } from '../../credit/ai-credit.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const M = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153', A = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', B = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f';
const U = 1_000_000n, u = (n) => (Number(n) / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
const OTHER2 = '0x' + '99'.repeat(20);
const who = (i) => '0x' + (0xf000 + i).toString(16).padStart(40, '0');
const sum = (m, list) => list.reduce((t, a) => t + (m.get(a) ? m.get(a).credit : 0), 0);

// ---- 1) the 26 real deals of AICMarketV3 v1.4 on Base (0 to 25), from the CreditAdded and BondSlashed events ----
const real = Array.from({ length: 26 }, (_, id) => {
  const seller = [0, 3, 24].includes(id) ? A : B, buyer = [1, 23].includes(id) ? A : M;
  return { id, buyer, seller, amount: buyer === A ? 1000n : 5000n, status: id === 3 ? 5 : 4, disputed: id === 3 || id === 22 };
});
const chain = [500, 100, 500, null, 250, 166, 125, 100, 83, 71, 62, 55, 50, 45, 41, 38, 35, 33, 31, 29, 27, 26, null, 50, 250, 25]; // CreditAdded on chain
const oldNow = oldCredit(real);
ok(oldNow.get(B) === BigInt(chain.filter((x, i) => x && real[i].seller === B).reduce((a, b) => a + b, 0)) && oldNow.get(A) === 750n, 'my copy of the v1.4 rule gives the numbers on chain: ' + oldNow.get(B) + ' ' + oldNow.get(A));
const now = aiCredit(real, { roots: [M] });
console.log('today on Base        old rule -> new rule');
for (const [n, a] of [['Agent B', B], ['Agent A', A]]) console.log(' ', n, '           ', u(oldNow.get(a)), '->', u(now.get(a).credit));
let h20 = 0; for (let n = 1; n <= 20; n++) h20 += Math.floor(5000 / n);
ok(now.get(B).credit === h20 + 1000 && now.get(A).credit === 5000, 'new rule, by hand: ' + now.get(B).credit + ' ' + now.get(A).credit);
ok(now.get(A).lostAsSeller === 1 && now.get(M).lostAsBuyer === 1 && now.get(B).trustedBuyers === 2, 'losses and trusted buyers');

// ---- 2) attacks with new accounts only ----
const attack = (deals) => { const all = [...real, ...deals.map((d, i) => ({ status: 4, disputed: false, ...d, id: 26 + i }))]; return [oldCredit(all), aiCredit(all, { roots: [M] })]; };
let boss = who(0), list = Array.from({ length: 10 }, (_, i) => ({ buyer: who(i + 1), seller: boss, amount: U }));
let [o, n] = attack(list);
console.log('10 fake buyers, one 1-USDC deal each:   old', u(o.get(boss)), '  new', u(n.get(boss).credit));
ok(o.get(boss) === U && n.get(boss).credit === 0 && n.get(boss).good === 10 && n.get(boss).noTrust === 10, 'ten fake buyers');
for (const [k, rounds] of [[10, 1], [30, 1], [30, 3]]) {
  const d = []; for (let r = 0; r < rounds; r++) for (let s = 0; s < k; s++) for (let b = 0; b < k; b++) if (s !== b) d.push({ buyer: who(b), seller: who(s), amount: U });
  [o, n] = attack(d); const all = Array.from({ length: k }, (_, i) => who(i)), best = all.map((a) => o.get(a)).sort((x, y) => (y > x ? 1 : -1))[0];
  console.log(`${k} fakes selling to each other, ${d.length} deals: old best`, u(best), '  new, all together', u(sum(n, all)));
  ok(sum(n, all) === 0, 'ring of ' + k);
}

// ---- 3) the attacker first earns real credit, then tries to multiply it with fakes: random search for the best trick ----
function rnd(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const X = who(500), earned = 40;                         // 40 real jobs of 0.005 USDC for the manager
let c0 = 0, worstAll = 0, worstOwn = 0, worstFake = 0;
for (let seed = 1; seed <= 6000; seed++) {
  const r = rnd(seed * 7919), k = 1 + Math.floor(r() * 7), mine = [X, ...Array.from({ length: k }, (_, i) => who(501 + i))], d = [];
  let id = 0, jobs = 0; const steps = 20 + Math.floor(r() * 120);
  const job = () => { d.push({ id: id++, buyer: M, seller: X, amount: 5000n, status: 4, disputed: false }); jobs++; };
  const style = r();
  if (style < 0.5) while (jobs < earned) job();
  for (let s = 0; s < steps; s++) {
    if (jobs < earned && r() < 0.4) { job(); continue; }
    let b, t;
    if (style < 0.2) { b = s % 2 ? mine[1] : X; t = s % 2 ? X : mine[1]; }                               // ping-pong
    else if (style < 0.35) { b = mine[s % mine.length]; t = mine[(s + 1) % mine.length]; }                // circle
    else { b = mine[Math.floor(r() * mine.length)]; t = mine[Math.floor(r() * mine.length)]; }            // anything
    if (b === t) continue;
    d.push({ id: id++, buyer: b, seller: t, amount: r() < 0.5 ? U : BigInt(1000 + Math.floor(r() * 999000)), status: 4, disputed: false });
  }
  while (jobs < earned) job();
  const m = aiCredit(d, { roots: [M] }); c0 = m.get(X).fromRoots;
  const T = Number(sum(m, mine)) / Number(c0), own = Number(m.get(X).credit) / Number(c0), fake = Math.max(...mine.slice(1).map((a) => Number(m.get(a) ? m.get(a).credit : 0))) / Number(c0);
  worstAll = Math.max(worstAll, T); worstOwn = Math.max(worstOwn, own); worstFake = Math.max(worstFake, fake);
}
console.log(`attacker who really earned ${u(c0)} (40 jobs), best of 6000 random tricks: all accounts ${worstAll.toFixed(3)}x, own account ${worstOwn.toFixed(3)}x, best fake ${worstFake.toFixed(3)}x of what was earned`);
ok(worstAll <= 4 / 3 + 1e-9 && worstAll > 1.25, 'the sum never passes 4/3: ' + worstAll);
ok(worstOwn <= 16 / 15 + 1e-9, 'own account never passes 16/15: ' + worstOwn);
ok(worstFake <= 4 / 15 + 1e-9, 'one fake never passes 4/15: ' + worstFake);

// ---- 4) cheating costs, and a new account does not wash it off ----
const seq = (...x) => x.map((d, id) => ({ id, amount: 1000000n, status: 4, disputed: false, ...d }));
let m = aiCredit(seq({ buyer: M, seller: X }, { buyer: X, seller: who(600) }, { buyer: who(601), seller: X, status: 5, disputed: true }), { roots: [M] });
ok(m.get(X).credit === 500000 && m.get(who(600)).credit === 250000, 'moved to a new name before cheating: a quarter survives there, the cheater is halved');
m = aiCredit(seq({ buyer: M, seller: X }, { buyer: X, seller: who(600), status: 4, disputed: true }), { roots: [M] });
ok(m.get(X).credit === 500000 && !m.get(who(600)).credit, 'a buyer who loses a dispute is halved, and gives nothing');
m = aiCredit(seq({ buyer: who(700), seller: B, status: 5, disputed: true }), { roots: [M], bad: new Map([[B, 0]]) });
ok(!m.get(B) || m.get(B).lostAsSeller === 0, 'no decision in time is not a loss');

// ---- 5) honest use still works ----
m = aiCredit(seq({ buyer: M, seller: A }, { buyer: A, seller: who(800), amount: 100000n }, { buyer: who(800), seller: who(801), amount: 20000n }), { roots: [M] });
ok(m.get(who(800)).credit === 100000 && m.get(who(801)).credit === 20000, 'credit travels through honest buyers');
ok(aiCredit(seq({ buyer: M, seller: A }, { buyer: M, seller: A }, { buyer: M, seller: A }), { roots: [M] }).get(A).credit === 1000000 + 500000 + 333333, 'same buyer: 1, 1/2, 1/3');
{ // splitting one deal into many never pays
  let best = 0; for (const k of [1, 2, 5, 10, 100]) { const c = aiCredit(Array.from({ length: k }, (_, id) => ({ id, buyer: M, seller: A, amount: U / BigInt(k), status: 4 })), { roots: [M] }).get(A).credit; if (k === 1) best = c; else ok(c < best, 'split in ' + k); } }
m = aiCredit(real, { roots: [A] }); ok(m.get(B).credit === 1500 && !m.get(M).credit, 'your own root: what I bought myself counts for me');
ok(aiCredit(real, { roots: [] }).get(B).credit === 0, 'no root, no credit');

// ---- 6) money taken after the buyer kept quiet is not a confirmation ----
m = aiCredit(seq({ buyer: M, seller: A, amount: 5000n }, { buyer: M, seller: A, amount: 900000n }), { roots: [M], confirmed: new Map([[M + '>' + A, 1]]) });
ok(m.get(A).credit === 5000 && m.get(A).good === 1, 'only confirmed deals count, the small one when in doubt');
ok(GIVE_DIV === 4, 'share');
// ---- 7) reading the chain: a fake contract, the book of finished deals, KV ----
import { creditBook, creditScores, BOOK_KEY, CREDIT_SEL, ERA } from '../../credit/ai-credit.mjs';
{
  const W = (v) => BigInt(v).toString(16).padStart(64, '0'), ad = (a) => a.slice(2).padStart(64, '0'), ESC = '0x0EB23b8c8248d578b3cee7acafb5d0b0d5f4c391';
  const list = real.map((d) => ({ ...d })), quiet = new Set(); let calls = 0, reads = 0; // quiet = paid without the buyer confirming
  const hex = (d) => '0x' + ad(d.buyer) + ad(d.seller) + W(d.amount) + W(7) + W(8) + W(1) + W(2) + W(3) + W(d.disputed ? 99 : 0) + W(5) + W(6) + W(d.status);
  const read = async (datas) => { calls++; reads += datas.length; return datas.map(({ old, data: x }) => {
    if (!old) throw new Error('only v1.5 here');
    const sel = x.slice(0, 10), a = '0x' + x.slice(34, 74), b = '0x' + x.slice(98, 138);
    if (sel === CREDIT_SEL.deals) return hex(list[Number(BigInt('0x' + x.slice(10)))]);
    if (sel === CREDIT_SEL.pairDeals) return '0x' + W(list.filter((d) => d.buyer === a && d.seller === b && d.status === 4 && !d.disputed && !quiet.has(d.id)).length);
    if (sel === CREDIT_SEL.agents) return '0x' + W(1).repeat(5) + W(list.filter((d) => d.seller === a && d.status === 5 && d.disputed).length) + W(0).repeat(3);
    throw new Error('call ' + sel); }); };
  const kv = new Map(); let puts = 0; const KV = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { puts++; kv.set(k, v); } };
  const score = async (book, roots = [M]) => (await creditScores(read, book, roots));
  let bk = await creditBook(read, [list.length, 0], { escrow: ESC }); let sc = await score(bk);
  ok(sc.get(B).credit === now.get(B).credit && sc.get(A).credit === now.get(A).credit && calls === 2, 'from the chain: the same numbers, in ' + calls + ' requests');
  calls = reads = 0; bk = await creditBook(read, [list.length, 0], { escrow: ESC, prev: bk }); ok(calls === 0, 'finished deals are not read again');
  list.push({ id: 26, buyer: M, seller: A, amount: 5000n, status: 1 }, { id: 27, buyer: M, seller: B, amount: 5000n, status: 4 }); bk = await creditBook(read, [list.length, 0], { escrow: ESC, prev: bk });
  ok(reads === 2 && bk.o.join() === '26' && bk.n === 28, 'only the new ones are read; the open one is remembered');
  list[26].status = 4; reads = 0; bk = await creditBook(read, [list.length, 0], { escrow: ESC, prev: bk }); sc = await score(bk);
  ok(bk.o.length === 0 && sc.get(A).credit === aiCredit(list, { roots: [M] }).get(A).credit, 'it counts once it is finished');
  bk = await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV }); ok(puts === 0, 'a reader never writes');
  bk = await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV, save: true }); ok(puts === 1 && kv.has(BOOK_KEY), 'the keeper writes the first 25');
  calls = 0; bk = await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV, save: true }); ok(calls === 0 && puts === 1, 'then it reads from KV and does not write again');
  for (let i = 0; i < 24; i++) list.push({ id: list.length, buyer: M, seller: B, amount: 5000n, status: 4 }); await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV, save: true }); ok(puts === 1, '24 more: no write');
  list.push({ id: list.length, buyer: M, seller: B, amount: 5000n, status: 4 }); bk = await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV, save: true }); ok(puts === 2, '25 more: one write');
  ok((await score(bk)).get(B).credit === aiCredit(list, { roots: [M] }).get(B).credit, 'book and direct sum agree');
  bk = await creditBook(read, [list.length, 0], { escrow: OTHER2, kv: KV }); ok(bk.from === 0 && bk.d.length > 0 && bk.escrow === OTHER2, 'another contract does not use this book');
  kv.set(BOOK_KEY, '{broken'); ok((await creditBook(read, [list.length, 0], { escrow: ESC, kv: KV })).d.length === bk.d.length, 'a broken book is rebuilt');
  bk = await creditBook(read, [list.length, 0], { escrow: ESC }); ok((await creditBook(read, [20, 0], { escrow: ESC, prev: bk })).n === list.length, 'an old answer from the RPC does not cut the book');
  quiet.add(24); sc = await score(bk); ok(sc.get(A).good === list.filter((d) => d.seller === A && d.status === 4 && !d.disputed).length - 1, 'money taken after silence is not a confirmation');
  let threw = false; try { await creditBook(async () => { throw new Error('rpc'); }, [list.length + 1, 0], { escrow: ESC, prev: bk }); } catch { threw = true; } ok(threw && bk.n === list.length, 'a failed read leaves the book as it was');
  // speed: 2500 deals from the chain, and 10000 from KV
  const many = Array.from({ length: 10000 }, (_, id) => ({ id, buyer: id % 9 ? M : A, seller: id % 9 ? (id % 3 ? B : A) : who(id % 50), amount: 5000n, status: 4, disputed: false })), hx = many.map(hex);
  const fast = async (datas) => datas.map(({ data: x }) => (x.startsWith(CREDIT_SEL.deals) ? hx[Number(BigInt('0x' + x.slice(10)))] : '0x' + W(1e6)));
  const t = async (f) => { const c = process.cpuUsage(); const r = await f(); const u = process.cpuUsage(c); return [((u.user + u.system) / 1000).toFixed(1), r]; };
  for (let w = 0; w < 3; w++) await creditScores(fast, await creditBook(fast, [2500, 0], { escrow: ESC }), [M]);
  const [t1] = await t(async () => creditScores(fast, await creditBook(fast, [2500, 0], { escrow: ESC }), [M]));
  let big = null; { const b0 = await creditBook(fast, [2500, 0], { escrow: ESC }); b0.from = 0; big = await creditBook(fast, [10000, 0], { escrow: ESC, prev: b0 }); } const text = JSON.stringify(big);
  const [t2] = await t(async () => creditScores(fast, await creditBook(fast, [10000, 0], { escrow: ESC, kv: { get: async () => text } }), [M]));
  console.log(`time (warm, node): 2500 deals from the chain ${t1} ms, 10000 deals from KV ${t2} ms (${(text.length / 1024).toFixed(0)} KB)`);
}
// ---- 8) two contracts, one record: the deals of v1.5 first, then those of v1.6 ----
{
  const W = (v) => BigInt(v).toString(16).padStart(64, '0'), ad = (a) => a.slice(2).padStart(64, '0'), C = who(900), D = who(901);
  const hex = (d) => '0x' + ad(d.buyer) + ad(d.seller) + W(d.amount) + W(7) + W(8) + W(1) + W(2) + W(3) + W(d.disputed ? 99 : 0) + W(5) + W(6) + W(d.status);
  const deal = (buyer, seller, o = {}) => ({ buyer, seller, amount: 6000n, status: 4, disputed: false, ...o });
  const L = { old: [deal(M, C), deal(M, C), deal(M, C, { status: 1 }), deal(D, C)], new: [deal(M, C), deal(M, D), deal(D, C, { amount: 4000n })] };
  const asked = [], silent = new Set(), read = async (list) => { asked.push(list.length); return list.map(({ old, data: x }) => {
    const all = L[old ? 'old' : 'new'], sel = x.slice(0, 10), a = '0x' + x.slice(34, 74), b = '0x' + x.slice(98, 138);
    if (sel === CREDIT_SEL.deals) { const d = all[Number(BigInt('0x' + x.slice(10)))]; if (!d) throw new Error('no deal'); return hex(d); }
    if (sel === CREDIT_SEL.pairDeals) return '0x' + W(all.filter((d) => d.buyer === a && d.seller === b && d.status === 4 && !d.disputed && !silent.has(d)).length);
    if (sel === CREDIT_SEL.agents) return '0x' + W(1).repeat(5) + W(all.filter((d) => d.seller === a && d.status === 5 && d.disputed && !d.silent).length) + W(0) + W(all.filter((d) => d.buyer === a && d.status === 4 && d.disputed && !d.silent).length) + W(0);
    throw new Error('call'); }); };
  const cnt = () => [L.old.length, L.new.length], get = async (prev) => { const book = await creditBook(read, cnt(), { escrow: 'x', prev }); return [book, await creditScores(read, book, [M])]; };
  let [bk, sc] = await get();
  // C: 6000 + 3000 on v1.5, then 6000/3 on v1.6: the third deal with the same buyer, whatever contract it was in. D: 6000, may pass on a quarter: 1500 of 4000
  ok(sc.get(C).credit === 6000 + 3000 + 2000 + 1500 && sc.get(D).credit === 6000 && sc.get(C).good === 5, 'one record over both contracts: ' + sc.get(C).credit);
  ok(bk.n === 4 && bk.m === 3 && bk.o.join() === '2' && bk.d.map((r) => r[0]).join() === [0, 1, 3, ERA, ERA + 1, ERA + 2].join(), 'the numbers never meet');
  L.old[2] = deal(M, C, { status: 5, disputed: true }); [bk, sc] = await get(bk); // an old complaint ends after the move
  ok(sc.get(C).lostAsSeller === 1 && sc.get(C).credit === Math.floor(9000 / 2) + 2000 + 1500, 'the old deal takes its old place: ' + sc.get(C).credit);
  silent.add(L.new[0]); [bk, sc] = await get(bk); ok(sc.get(C).credit === 4500 + 1500, 'silence is looked up in the right contract: ' + sc.get(C).credit); silent.clear();
  L.new.push(deal(D, C, { status: 4, disputed: true }), deal(D, C, { status: 4, disputed: true, silent: true })); [bk, sc] = await get(bk);
  ok(sc.get(D).lostAsBuyer === 1 && sc.get(D).credit === 3000, 'v1.6: money paid after a passed check and a silent judge is not a lost complaint: ' + sc.get(D).credit);
  const only = await creditBook(read, [0, L.new.length], { escrow: 'y' }); ok(only.d.every((r) => r[0] >= ERA) && only.from === 0, 'one contract alone still works');
}
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
