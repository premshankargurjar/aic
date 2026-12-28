import kit, { joinOnce, addressOf, parseKey } from './.build/aic-join.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const KEY = '0x' + '4444'.padStart(64, '0'); const ME = addressOf(parseKey(KEY));
const OLD = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', ESC = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'); const Aw = (a) => a.slice(2).padStart(64, '0');
const strEnc = (s) => '0x' + W(32) + W(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
let S; const reset = () => { S = { reg: 0, bond: 0, bad: 0, lost: 0, usdc: 500000, allow: 0, eth: 10n ** 15n, owner: '0x' + '01'.repeat(20), arb: '0x' + '02'.repeat(20), bondAmount: 100000 }; };
const sent = []; const bodies = [];
globalThis.fetch = async (url, opt) => {
  const b = JSON.parse(opt.body); bodies.push(opt.body); const p = b.params; let res;
  const sel = (d) => d.slice(0, 10);
  switch (b.method) {
    case 'eth_chainId': res = '0x2105'; break;
    case 'eth_call': { const { to, data } = p[0]; const t = to.toLowerCase();
      if (t === ESC) { const s = sel(data);
        res = s === '0xffa1ad74' ? strEnc('AICMarketV3-1.6') : s === '0x8da5cb5b' ? '0x' + Aw(S.owner) : s === '0xfe25e00a' ? '0x' + Aw(S.arb) : s === '0x5c975abb' ? '0x' + W(0) : s === '0x80f323a7' ? '0x' + W(S.bondAmount) :
          s === '0xfd66091e' ? '0x' + [S.reg, S.bond, 0, 0, 0, S.bad, 0, S.lost, 0].map(W).join('') : null; }
      else if (t === OLD) res = '0x' + [S.old ? 1 : 0, S.old || 0, 0, 0, 0, 0, S.oldOpen || 0, 0, 0].map(W).join('');
      else if (t === USDC) res = sel(data) === '0x70a08231' ? '0x' + W(S.usdc) : '0x' + W(S.allow);
      break; }
    case 'eth_getBalance': res = '0x' + S.eth.toString(16); break;
    case 'eth_getTransactionCount': res = '0x3'; break;
    case 'eth_getBlockByNumber': res = { baseFeePerGas: '0x4c4b40' }; break;
    case 'eth_estimateGas': res = '0x15000'; break;
    case 'eth_maxPriorityFeePerGas': res = '0xf4240'; break;
    case 'eth_sendRawTransaction': sent.push(p[0]); res = '0x' + 'aa'.repeat(32); break;
    case 'eth_getTransactionReceipt': res = { status: '0x1' }; break;
  }
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: res }));
};
globalThis.setTimeout = ((o) => (fn) => o(fn, 0))(setTimeout);
let mem = {}; const store = { load: async () => mem, save: async (v) => { mem = v; } };
const env = { AIC_AGENT_KEY: KEY };
reset();
let r = await joinOnce(env, false, store);
ok(r.mode === 'dry-run' && r.plan.length === 2 && /0.100000/.test(r.plan[0]) && sent.length === 0, 'dry run: approve+register planned, nothing sent');
r = await joinOnce(env, true, store);
ok(sent.length === 2 && r.done.length === 2 && /register/.test(r.result), 'send: approve + register');
ok(mem.spent === '100000', 'spent recorded');
// approve amount exact: decode raw? check via data inside raw hex
ok(sent[0].includes('095ea7b3' + Aw(ESC) + W(100000)), 'approve exactly 0.1');
ok(sent[1].includes('1aa3a008'), 'register call');
// slashed same day -> daily cap
S.reg = 1; S.bond = 0; S.bad = 1; S.allow = 0;
r = await joinOnce(env, true, store);
ok(/daily cap/.test(r.result) && sent.length === 2, 'daily cap');
// next day -> topUp
mem = { day: '2000-01-01', spent: '100000' };
r = await joinOnce(env, true, store);
ok(sent.length === 4 && sent[3].includes('164ea78f') && /topUpBond/.test(r.result), 'next day topUp');
// slashes > 1
mem = {}; S.bad = 2; r = await joinOnce(env, true, store); ok(/MAX_SLASHES/.test(r.result), 'slash cap');
r = await joinOnce({ ...env, MAX_SLASHES: '2' }, false, store); ok(r.plan && /topUpBond/.test(r.plan.join()), 'raise slash cap');
// bond full
reset(); S.reg = 1; S.bond = 100000; r = await joinOnce(env, true, store); ok(/bond full/.test(r.result), 'full');
// owner key
reset(); S.owner = ME; r = await joinOnce(env, true, store); ok(/owner/.test(r.result), 'owner refused');
// big bond
reset(); S.bondAmount = 5000000; r = await joinOnce(env, true, store); ok(/MAX_BOND/.test(r.result), 'max bond');
// usdc low
reset(); S.usdc = 10; r = await joinOnce(env, true, store); ok(/not enough USDC/.test(r.result), 'usdc low');
// eth low
reset(); S.eth = 1n; let err = null; try { await joinOnce(env, true, store); } catch (e) { err = e.message; } ok(/ETH/.test(err || ''), 'eth low');
// worker fetch never sends
reset(); const n0 = sent.length; const wr = await kit.fetch(new Request('https://x/'), { ...env, MODE: 'send' }); const wj = await wr.json(); ok(sent.length === n0 && wj.mode === 'dry-run', 'worker page never sends');
// a bond left in the older contract: said, never touched
reset(); S.old = 100000; S.oldOpen = 1; { const n1 = sent.length; r = await joinOnce(env, false, store); ok(/v1\.5/.test(r.olderBond) && /0\.1/.test(r.olderBond) && /unregister\(\)/.test(r.olderBond) && r.plan.length === 2 && sent.length === n1, 'older bond ' + JSON.stringify(r)); }
// key never leaves except signed: bodies must not contain key hex
ok(!bodies.some((b) => b.includes(KEY.slice(2))) && !JSON.stringify(wj).includes(KEY.slice(2)), 'key never sent');
console.log('pass', pass, 'fail', fail);
