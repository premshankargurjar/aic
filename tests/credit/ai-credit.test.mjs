// Tests and attacks for credit/ai-credit.mjs. No network.   node tests/credit/ai-credit.test.mjs
import { aiCredit, oldCredit, GIVE_DIV } from '../../credit/ai-credit.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const M = '0xd701cba5cef6670605cc78bf31571d0bc7fa7153', A = '0xf19c3cba7daef06b3ff4169e0735a639fc1e9ee1', B = '0x121c1135724a0259a4c560ccbd2a0af3a1e8f89f';
const U = 1_000_000n, u = (n) => (Number(n) / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
const who = (i) => '0x' + (0xf000 + i).toString(16).padStart(40, '0');
const sum = (m, list) => list.reduce((t, a) => t + (m.get(a) ? m.get(a).credit ?? m.get(a) : 0n), 0n);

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
let h20 = 0n; for (let n = 1n; n <= 20n; n++) h20 += 5000n / n;
ok(now.get(B).credit === h20 + 1000n && now.get(A).credit === 5000n, 'new rule, by hand: ' + now.get(B).credit + ' ' + now.get(A).credit);
ok(now.get(A).lostAsSeller === 1 && now.get(M).lostAsBuyer === 1 && now.get(B).trustedBuyers.size === 2, 'losses and trusted buyers');

// ---- 2) attacks with new accounts only ----
const attack = (deals) => { const all = [...real, ...deals.map((d, i) => ({ status: 4, disputed: false, ...d, id: 26 + i }))]; return [oldCredit(all), aiCredit(all, { roots: [M] })]; };
let boss = who(0), list = Array.from({ length: 10 }, (_, i) => ({ buyer: who(i + 1), seller: boss, amount: U }));
let [o, n] = attack(list);
console.log('10 fake buyers, one 1-USDC deal each:   old', u(o.get(boss)), '  new', u(n.get(boss).credit));
ok(o.get(boss) === U && n.get(boss).credit === 0n && n.get(boss).good === 10 && n.get(boss).noTrust === 10, 'ten fake buyers');
for (const [k, rounds] of [[10, 1], [30, 1], [30, 3]]) {
  const d = []; for (let r = 0; r < rounds; r++) for (let s = 0; s < k; s++) for (let b = 0; b < k; b++) if (s !== b) d.push({ buyer: who(b), seller: who(s), amount: U });
  [o, n] = attack(d); const all = Array.from({ length: k }, (_, i) => who(i)), best = all.map((a) => o.get(a)).sort((x, y) => (y > x ? 1 : -1))[0];
  console.log(`${k} fakes selling to each other, ${d.length} deals: old best`, u(best), '  new, all together', u(sum(n, all)));
  ok(sum(n, all) === 0n, 'ring of ' + k);
}

// ---- 3) the attacker first earns real credit, then tries to multiply it with fakes: random search for the best trick ----
function rnd(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const X = who(500), earned = 40;                         // 40 real jobs of 0.005 USDC for the manager
let c0 = 0n, worstAll = 0, worstOwn = 0, worstFake = 0;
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
  const T = Number(sum(m, mine)) / Number(c0), own = Number(m.get(X).credit) / Number(c0), fake = Math.max(...mine.slice(1).map((a) => Number(m.get(a) ? m.get(a).credit : 0n))) / Number(c0);
  worstAll = Math.max(worstAll, T); worstOwn = Math.max(worstOwn, own); worstFake = Math.max(worstFake, fake);
}
console.log(`attacker who really earned ${u(c0)} (40 jobs), best of 6000 random tricks: all accounts ${worstAll.toFixed(3)}x, own account ${worstOwn.toFixed(3)}x, best fake ${worstFake.toFixed(3)}x of what was earned`);
ok(worstAll <= 4 / 3 + 1e-9 && worstAll > 1.25, 'the sum never passes 4/3: ' + worstAll);
ok(worstOwn <= 16 / 15 + 1e-9, 'own account never passes 16/15: ' + worstOwn);
ok(worstFake <= 4 / 15 + 1e-9, 'one fake never passes 4/15: ' + worstFake);

// ---- 4) cheating costs, and a new account does not wash it off ----
const seq = (...x) => x.map((d, id) => ({ id, amount: 1000000n, status: 4, disputed: false, ...d }));
let m = aiCredit(seq({ buyer: M, seller: X }, { buyer: X, seller: who(600) }, { buyer: who(601), seller: X, status: 5, disputed: true }), { roots: [M] });
ok(m.get(X).credit === 500000n && m.get(who(600)).credit === 250000n, 'moved to a new name before cheating: a quarter survives there, the cheater is halved');
m = aiCredit(seq({ buyer: M, seller: X }, { buyer: X, seller: who(600), status: 4, disputed: true }), { roots: [M] });
ok(m.get(X).credit === 500000n && !m.get(who(600)), 'a buyer who loses a dispute is halved, and gives nothing');
m = aiCredit(seq({ buyer: who(700), seller: B, status: 5, disputed: true }), { roots: [M], bad: new Map() });
ok(!m.get(B) || m.get(B).lostAsSeller === 0, 'no decision in time is not a loss');

// ---- 5) honest use still works ----
m = aiCredit(seq({ buyer: M, seller: A }, { buyer: A, seller: who(800), amount: 100000n }, { buyer: who(800), seller: who(801), amount: 20000n }), { roots: [M] });
ok(m.get(who(800)).credit === 100000n && m.get(who(801)).credit === 20000n, 'credit travels through honest buyers');
ok(aiCredit(seq({ buyer: M, seller: A }, { buyer: M, seller: A }, { buyer: M, seller: A }), { roots: [M] }).get(A).credit === 1000000n + 500000n + 333333n, 'same buyer: 1, 1/2, 1/3');
{ // splitting one deal into many never pays
  let best = 0n; for (const k of [1, 2, 5, 10, 100]) { const c = aiCredit(Array.from({ length: k }, (_, id) => ({ id, buyer: M, seller: A, amount: U / BigInt(k), status: 4 })), { roots: [M] }).get(A).credit; if (k === 1) best = c; else ok(c < best, 'split in ' + k); } }
m = aiCredit(real, { roots: [A] }); ok(m.get(B).credit === 1500n && !m.get(M).credit, 'your own root: what I bought myself counts for me');
ok(aiCredit(real, { roots: [] }).get(B).credit === 0n, 'no root, no credit');

// ---- 6) money taken after the buyer kept quiet is not a confirmation ----
m = aiCredit(seq({ buyer: M, seller: A, amount: 5000n }, { buyer: M, seller: A, amount: 900000n }), { roots: [M], confirmed: new Map([[M + '>' + A, 1]]) });
ok(m.get(A).credit === 5000n && m.get(A).good === 1, 'only confirmed deals count, the small one when in doubt');
ok(GIVE_DIV === 4n, 'share');
console.log('pass', pass, 'fail', fail);
if (fail) process.exitCode = 1;
