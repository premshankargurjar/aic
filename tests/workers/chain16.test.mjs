// Checks the pretend chain itself: the selectors it knows are those of the real sources, and the amounts add up.
//   node tests/workers/prepare.mjs && node tests/workers/chain16.test.mjs
import fs from 'node:fs';
import * as X from './.build/x402.mjs';
import { Chain, FN } from './chain16.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const V15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', V16 = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', MC = '0xca11bde05977b3631167028862be2a173976ca11';
const kec = (t) => '0x' + X.bytesToHex(X.keccak256(new TextEncoder().encode(t))).slice(0, 8), W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).padStart(64, '0');
const STRUCT = { Signed: '(uint256,uint256,bytes)', Payment5: '(address,uint256,uint256,uint256,bytes32,bool,bytes)', Payment6: '(address,uint256,uint256,uint256,bytes32,bool,uint64,bytes)' };
// every function and public variable of a source, with its selector
function selectors(file, v) {
  const s = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''), body = s.slice(s.indexOf('contract AICMarketV3 {')), out = {};
  for (const m of body.matchAll(/function (\w+)\(([^)]*)\)[^{;]*(external|public)/g)) out[m[1]] = kec(m[1] + '(' + m[2].split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const t = x.split(/\s+/)[0]; return STRUCT[t] || STRUCT[t + v] || t; }).join(',') + ')');
  for (const m of body.matchAll(/^\s+(mapping\(.*\)|\w+) public (?:constant |immutable )*(\w+)/gm)) { const keys = [...m[1].matchAll(/mapping\((\w+) =>/g)].map((x) => x[1]); out[m[2]] = kec(m[2] + '(' + keys.join(',') + ')'); }
  return out;
}
const five = selectors('contracts/AICMarketV3_5.sol', 5), file6 = ['contracts/AICMarketV3_6.sol', '../AICMarketV3_6.sol'].find((f) => fs.existsSync(f)), six = selectors(file6, 6);
ok(five.sell === FN.sell5 && six.sell === FN.sell && five.sell !== six.sell, 'sell of both contracts ' + five.sell + ' ' + six.sell);
for (const [k, s] of Object.entries(FN)) { if (!s || k === 'sell5' || k === 'sell') continue; ok(six[k] === s, 'v1.6 ' + k + ' ' + six[k] + ' ' + s); if (five[k] && k !== 'saleNonce') ok(five[k] === s, 'v1.5 ' + k); }
for (const k of ['addBond', 'plainMax', 'openAmount', 'stakePercent', 'settle', 'check', 'checker', 'fee']) ok(!five[k], 'only in v1.6: ' + k);
ok(five.saleNonce && five.saleNonce !== six.saleNonce, 'saleNonce of v1.5 has no check time, so it is another call');
// a short life on both contracts: nothing appears or disappears
const ch = new Chain({ ...X, usdc: USDC, e15: V15, e16: V16, multicall: MC }), a = '0x' + 'aa'.repeat(20), b = '0x' + 'bb'.repeat(20), J = ch.st.arbiter, tx = (from, to, data) => ch.call(from, to, data, []), T = '11'.repeat(32), R = '22'.repeat(32);
ch.st.bal[a] = 1000000n; ch.st.bal[b] = 1000000n; const all = () => Object.values(ch.st.bal).reduce((x, y) => x + y, 0n), free = (e) => (ch.st.bal[e] || 0n), err = (f) => { try { f(); return ''; } catch (e) { return e.why; } };
for (const E of [V15, V16]) {
  tx(a, USDC, '0x095ea7b3' + A(E) + W(100000)); tx(a, E, FN.register); tx(b, USDC, '0x095ea7b3' + A(E) + W(300000));
  tx(b, E, FN.createDeal + A(a) + W(5000) + T); tx(a, E, FN.deliver + W(0) + R); tx(b, E, FN.confirm + W(0));
  tx(b, E, FN.createDeal + A(a) + W(5000) + T); tx(a, E, FN.deliver + W(1) + R); tx(b, E, FN.dispute + W(1)); tx(J, E, FN.resolve + W(1) + W(1));
  tx(b, E, FN.createDeal + A(a) + W(5000) + T); tx(a, E, FN.deliver + W(2) + R); tx(b, E, FN.dispute + W(2)); ok(err(() => tx(a, E, FN.unregister)) === 'open deals', 'no way out with an open deal'); tx(J, E, FN.resolve + W(2) + W(0));
  ok(ch.agent(a, E === V15 ? 5 : 6).bond === 0n && ch.agent(a, E === V15 ? 5 : 6).bad === 1, 'a lost complaint takes the bond'); tx(a, E, FN.unregister); ok(free(E) === 0n && (E === V15 ? ch.st.old : ch.st).held === 0n, 'the contract is empty again');
}
ok(all() === 2000000n, 'no money made or lost');
ok(ch.st.bal[a] === 1000000n - 100000n * 2n + 5000n * 4n + 100000n + 500n - 0n, 'stakes: the whole bond on v1.5, a tenth of the price on v1.6: ' + ch.st.bal[a]);
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
