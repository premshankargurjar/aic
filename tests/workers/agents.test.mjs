import worker, { addressOf, parseKey, SEL } from './.build/agents.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const k = (n) => '0x' + n.toString(16).padStart(64, '0');
const KA = k(0x2222n), KB = k(0x3333n);
const A = addressOf(parseKey(KA)), B = addressOf(parseKey(KB));
const ESC = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', MC = '0xca11bde05977b3631167028862be2a173976ca11', OLD = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', OLDER = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391';
const W = (x) => BigInt(x).toString(16).padStart(64, '0');
const Aw = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => { const h = Buffer.from(s).toString('hex'); return '0x' + W(32) + W(s.length) + h.padEnd(64, '0'); };
const NOW = 1797790000, LATEST = 73000000;
let S;
const reset = () => { S = {
  ag: { [A]: { registered: 1, bond: 0, credit: 500, volume: 0, good: 2, bad: 1, open: 0, lost: 0, buyers: 1 }, [B]: { registered: 1, bond: 100000, credit: 0, volume: 0, good: 1, bad: 0, open: 0, lost: 0, buyers: 1 } },
  usdc: { [A]: 900000, [B]: 900000 }, allow: { [A]: 0, [B]: 10n ** 6n }, eth: 10n ** 15n }; };
const calls = { est: [] };
const terms = (n) => Buffer.from('AIC-TEST blockhash ' + n).toString('hex').padEnd(64, '0'); // "the hash of block n", as the worker writes it
const dealHex = (d) => '0x' + Aw(d.buyer) + Aw(d.seller) + W(1000) + terms(72999990) + (d.report || '22'.repeat(32)) + W(NOW - 100) + W(NOW + 86400) + W(NOW + 86400) + W(0) + W(86400) + W(604800) + W(d.status);
function ethCall(to, data) {
  to = to.toLowerCase(); const sel = data.slice(0, 10); const arg = data.slice(10); const addr = '0x' + arg.slice(24, 64);
  if (to === MC) {
    if (sel === SEL.aggregate3) { const h = data.slice(10); const w = (pos) => BigInt('0x' + h.slice(pos * 2, pos * 2 + 64));
      const arr = Number(w(0)); const n = Number(w(arr)); const base = arr + 32; const outs = [];
      for (let i = 0; i < n; i++) { const t = base + Number(w(base + i * 32)); const tgt = '0x' + h.slice(t * 2 + 24, t * 2 + 64); const doff = t + Number(w(t + 64)); const len = Number(w(doff));
        outs.push(ethCall(tgt, '0x' + h.slice((doff + 32) * 2, (doff + 32 + len) * 2)).slice(2)); }
      let head = '', body = '', off = n * 32;
      const tuples = outs.map((o) => { const L = o.length / 2; return W(1) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); });
      for (const t of tuples) { head += W(off); body += t; off += t.length / 2; }
      return '0x' + W(32) + W(n) + head + body; }
    return '0x';
  }
  if (to === USDC) { if (sel === SEL.balanceOf) return '0x' + W(S.usdc[addr] || 0); if (sel === SEL.allowance) return '0x' + W((arg.endsWith(OLD.slice(2)) ? S.allowOld || {} : S.allow)[addr] || 0); }
  if (sel === SEL.stakeFor) return '0x' + W(to === OLD ? 100000 : 100); // v1.5: the bond, v1.6: 10% of the 0.001 USDC
  if (to === OLD && S.old) { if (sel === SEL.agents) { const g = S.old[addr]; return '0x' + [1, 100000, 0, 0, 5, 0, g.open, 0, 1].map(W).join(''); } if (sel === SEL.dealsCount) return '0x' + W(1); if (sel === SEL.deals) return '0x' + Aw(S.oldDeal.buyer) + Aw(S.oldDeal.seller) + W(5000) + (S.oldDeal.terms || W(1)) + W(2) + W(NOW - 100) + W(NOW + 86400) + W(NOW + 86400) + W(0) + W(86400) + W(604800) + W(S.oldDeal.status); }
  if (to === ESC || to === OLD) {
    if (sel === SEL.VERSION) return strEnc(to === ESC ? 'AICMarketV3-1.6' : 'AICMarketV3-1.5');
    if (sel === SEL.owner) return '0x' + Aw('0x' + '01'.repeat(20)); if (sel === SEL.paused) return '0x' + W(0);
    if (sel === SEL.dealsCount) return '0x' + W(to === ESC && S.deal ? 1 : 0); if (sel === SEL.deals && S.deal) return dealHex(S.deal); if (sel === SEL.bondAmount) return '0x' + W(100000);
    if (sel === SEL.deliverWindow || sel === SEL.reviewWindow) return '0x' + W(86400);
    if (sel === SEL.agents) { const g = (to === ESC && S.ag[addr]) || { registered: 0, bond: 0, credit: 0, volume: 0, good: 0, bad: 0, open: 0, lost: 0, buyers: 0 };
      return '0x' + [g.registered, g.bond, g.credit, g.volume, g.good, g.bad, g.open, g.lost, g.buyers].map(W).join(''); }
  }
  throw new Error('unknown ' + to + ' ' + sel);
}
globalThis.fetch = async (url, opt) => {
  const b = JSON.parse(opt.body); const p = b.params; let res;
  switch (b.method) {
    case 'eth_getBlockByNumber': res = { number: '0x' + LATEST.toString(16), timestamp: '0x' + NOW.toString(16), baseFeePerGas: '0x4c4b40', hash: '0x' + '11'.repeat(32) }; break;
    case 'eth_call': res = ethCall(p[0].to, p[0].data); break;
    case 'eth_getBalance': res = '0x' + S.eth.toString(16); break;
    case 'eth_getTransactionCount': res = '0x5'; break;
    case 'eth_getLogs': res = []; break;
    case 'eth_maxPriorityFeePerGas': res = '0xf4240'; break;
    case 'eth_estimateGas': calls.est.push(p[0]); res = '0x20000'; break;
    case 'eth_sendRawTransaction': res = '0x' + 'ee'.repeat(32); break;
    case 'eth_getTransactionReceipt': res = { status: '0x1', gasUsed: '0x20000', effectiveGasPrice: '0x5f5e100' }; break;
    default: return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'no' } }));
  }
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: res }), { status: 200 });
};
globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
const baseEnv = { AGENT_A_KEY: KA, AGENT_B_KEY: KB, RPC_URL: 'https://base-rpc.publicnode.com', DAILY_BUDGET_CENTS: '5' };
const run = async (env = baseEnv) => { const before = calls.est.length; const r = await worker.fetch(new Request('https://a.example/run', { method: 'POST' }), env, { waitUntil() {} }); const html = await r.text(); return { tx: calls.est.length > before ? calls.est[calls.est.length - 1] : null, html }; };
const page = async (env = baseEnv) => (await worker.fetch(new Request('https://a.example/'), env, { waitUntil() {} })).text();
const amt = (d) => BigInt('0x' + d.slice(-64));

reset();
let h = await page();
ok(h.includes('aic-agents-1.4'), 'footer 1.4');
ok(h.includes('बॉन्ड (अभी)') && h.includes('0 USDC (चाहिए 0.1 USDC)'), 'A bond 0 shown (was hidden in v1.1)');
let r = await run();
ok(r.tx && r.tx.from === A && r.tx.to === USDC && r.tx.data.startsWith(SEL.approve) && amt(r.tx.data) === 100000n, 'A approve exactly shortfall 0.1');
S.allow[A] = 100000;
r = await run();
ok(r.tx && r.tx.from === A && r.tx.to === ESC && r.tx.data === SEL.topUpBond, 'A topUpBond');
S.ag[A].bond = 50000; S.allow[A] = 0;
r = await run();
ok(r.tx && amt(r.tx.data) === 50000n, 'partial shortfall approve exact 0.05');
S.ag[A].bond = 100000; S.allow[A] = 10n ** 6n;
r = await run();
ok(r.tx && r.tx.data.startsWith(SEL.createDeal), 'bond full -> normal deal flow');
// slashes cap
reset(); S.ag[A].lost = 1; // bad1 + lost1 = 2 > 1
r = await run();
ok(!r.tx && r.html.includes('मालिक ख़ुद देखें'), 'cap reached -> no tx, owner note');
h = await page(); ok(h.includes('अपने-आप सिर्फ़ 1 बार'), 'page shows cap');
r = await run({ ...baseEnv, AUTO_BOND_MAX_SLASHES: '2' });
ok(r.tx && r.tx.data.startsWith(SEL.approve) && r.tx.from === A, 'raised cap via variable');
// off
reset(); r = await run({ ...baseEnv, AUTO_BOND: 'off' });
ok(!r.tx && r.html.includes('AUTO_BOND = off'), 'AUTO_BOND off');
// USDC low
reset(); S.usdc[A] = 1000; r = await run();
ok(!r.tx && r.html.includes('USDC कम है'), 'usdc low no tx');
// ETH low -> execute refuses
reset(); S.eth = 1n; r = await run();
ok(r.html.includes('ETH कम है'), 'eth low not sent');
// unregistered B -> approve exact bond then register
reset(); S.ag[A].bond = 100000; S.allow[A] = 10n ** 6n; S.ag[B] = { registered: 0, bond: 0, credit: 0, volume: 0, good: 0, bad: 0, open: 0, lost: 0, buyers: 0 }; S.allow[B] = 0;
r = await run(); ok(r.tx && r.tx.from === B && amt(r.tx.data) === 100000n, 'B approve exact bond');
S.allow[B] = 100000; r = await run(); ok(r.tx && r.tx.from === B && r.tx.data === SEL.register, 'B register');
// never more than one tx per cycle: count est per run
reset(); const b0 = calls.est.length; await run(); ok(calls.est.length - b0 === 1, 'one tx per cycle');
// leaving the older contract (v1.5) first
const joined = () => { reset(); S.ag[A].bond = 100000; S.allow[A] = 10n ** 6n; };
joined(); S.ag[A].registered = 0; S.old = { [A]: { open: 0 }, [B]: { open: 0 } }; S.oldDeal = { buyer: A, seller: B, status: 4 };
r = await run(); ok(r.tx && r.tx.from === A && r.tx.to === OLD && r.tx.data === SEL.unregister, 'first out of v1.5, the bond comes back');
S.old[A].open = 1; S.old[B].open = 0; S.oldDeal = { buyer: '0x' + '99'.repeat(20), seller: A, status: 1 }; r = await run(); ok(r.tx && r.tx.from === B && r.tx.to === OLD, 'A still works there for the manager: only B leaves');
S.old[B].open = 1; r = await run(); ok(r.tx && r.tx.to !== OLD, 'nobody can leave: the new contract goes on');
for (const x of [OLD, OLDER]) { joined(); r = await run({ ...baseEnv, ESCROW: x, OLD_ESCROW: OLDER }); ok(r.tx && r.tx.to === ESC && r.tx.data.startsWith(SEL.createDeal), 'old addresses in the settings are not used'); }
// v1.4: a wrong answer. The stake is asked from the contract of the deal: 10% of the price on v1.6, 0.1 USDC on v1.5
joined(); S.deal = { buyer: A, seller: B, status: 2 }; S.allow[A] = 0; r = await run(); ok(r.tx && r.tx.from === A && r.tx.to === USDC && r.tx.data === SEL.approve + Aw(ESC) + W(100), 'permission for exactly 10% of the price');
S.allow[A] = 100; r = await run(); ok(r.tx && r.tx.from === A && r.tx.to === ESC && r.tx.data === SEL.dispute + W(0), 'then the complaint');
S.deal.report = '11'.repeat(32); r = await run(); ok(r.tx && r.tx.to === ESC && r.tx.data === SEL.confirm + W(0), 'a right answer is paid');
joined(); S.old = { [A]: { open: 0 }, [B]: { open: 1 } }; S.oldDeal = { buyer: A, seller: B, status: 2, terms: terms(72999990) }; r = await run(); ok(r.tx && r.tx.to === USDC && r.tx.data === SEL.approve + Aw(OLD) + W(100000), 'an old deal: the old stake, permission for the old contract');
S.allowOld = { [A]: 100000 }; r = await run(); ok(r.tx && r.tx.to === OLD && r.tx.data === SEL.dispute + W(0), 'and the complaint goes there');
const j = await (await worker.fetch(new Request('https://a.example/api/status'), baseEnv, { waitUntil() {} })).text();
ok(!j.includes(KA.slice(2)) && !h.includes(KA.slice(2)), 'no key leak');
console.log('pass', pass, 'fail', fail);
