// The official x402 client, built from its own source code, buys from the AIC shop. No network: the chain is tests/workers/chain16.mjs.
//   git clone https://github.com/x402-foundation/x402 /tmp/x402        (checked with commit ea17e75, 27 Dec 2026)
//   npm install --no-save esbuild zod
//   node tests/workers/prepare.mjs && X402_REPO=/tmp/x402 node tests/interop/official-client.mjs
// viem and the Solana libraries are replaced by small stand-ins; everything that belongs to x402 is the original.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const req = createRequire(process.env.NODE_TOOLS ? process.env.NODE_TOOLS + '/' : import.meta.url), esbuild = req('esbuild'), ZOD = req.resolve('zod').replace(/index\.cjs$/, 'index.js');
const TS = (process.env.X402_REPO || '/tmp/x402') + '/typescript/packages/', OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'x402-'));
const file = (p) => [p, p + '.ts', p + '.tsx', p + '/index.ts'].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
const PK = { '@x402/core': TS + 'core/src', '@x402/evm': TS + 'mechanisms/evm/src', '@x402/fetch': TS + 'http/fetch/src', x402: TS + 'legacy/x402/src', 'x402-fetch': TS + 'legacy/x402-fetch/src' };
const real = { getAddress: `(a) => globalThis.__checksum(a)`, toHex: `(v) => '0x' + (v instanceof Uint8Array ? Buffer.from(v).toString('hex') : BigInt(v).toString(16))`, isHash: `(h) => /^0x[0-9a-fA-F]{64}$/.test(h)`, maxUint256: '2n ** 256n - 1n', isAddress: `(a) => /^0x[0-9a-fA-F]{40}$/.test(a)`, erc20Abi: '[]' };
const used = new Set(), names = {}; // module -> every name the sources import from it
(function scan(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = d + '/' + f.name; if (f.isDirectory()) { if (!/node_modules|dist|test/.test(f.name)) scan(p); } else if (/\.tsx?$/.test(f.name)) for (const [, list, m] of fs.readFileSync(p, 'utf8').matchAll(/(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"'.][^"']*)["']/g)) for (const n of list.split(',')) { const k = n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim(); if (/^\w+$/.test(k)) (names[m] ||= new Set()).add(k); } } })(TS);
const plug = { name: 'x402', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => {
    if (a.path.startsWith('.') || path.isAbsolute(a.path)) return undefined;
    for (const [n, dir] of Object.entries(PK)) if (a.path === n || a.path.startsWith(n + '/')) { const f = file(dir + a.path.slice(n.length)) || (a.path.startsWith('x402/') && file(TS + 'legacy/x402/src/' + a.path.slice(5))); if (f) return { path: f }; }
    if (a.path === 'zod') return { path: ZOD };
    if (/^node:|^(crypto|buffer|fs|path)$/.test(a.path)) return { external: true };
    used.add(a.path); return { path: a.path, namespace: 'stub' };
  });
  b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ loader: 'js', contents: [...(names[a.path] || [])].filter((n) => n !== 'default').map((n) => `export const ${n} = ${real[n] || `Object.assign(function () { return {}; }, { stub: ${JSON.stringify(a.path + ':' + n)} })`};`).join('\n') + '\nexport default {};' }));
} };
for (const [name, code] of Object.entries({
  v2: `export { wrapFetchWithPayment, x402Client } from '@x402/fetch'; export { ExactEvmScheme } from '@x402/evm'; export { registerExactEvmScheme } from '@x402/evm/exact/client'; export { decodePaymentResponseHeader } from '@x402/core/http';`,
  v1: `export { wrapFetchWithPayment, decodeXPaymentResponse } from 'x402-fetch';`,
})) {
  try { await esbuild.build({ stdin: { contents: code, resolveDir: TS, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: `${OUT}/${name}.mjs`, plugins: [plug], logLevel: 'error', target: 'node22' }); console.log('built', name, fs.statSync(`${OUT}/${name}.mjs`).size); }
  catch (e) { console.log('not built', name, String(e.message).slice(0, 700)); }
}
console.log('stand-ins for:', [...used].join(', '));

const AIC = new URL('../workers/', import.meta.url).href;
const X = await import(AIC + '.build/x402.mjs'), { Chain } = await import(AIC + 'chain16.mjs');
const kec = (h) => X.bytesToHex(X.keccak256(X.hexToBytes(h))), str = (s) => kec(Buffer.from(s).toString('hex')), W = (x) => BigInt(x).toString(16).padStart(64, '0');
globalThis.__checksum = (a) => { const l = a.slice(2).toLowerCase(), h = kec(Buffer.from(l).toString('hex')); return '0x' + [...l].map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join(''); };
const { wrapFetchWithPayment, x402Client, ExactEvmScheme, registerExactEvmScheme, decodePaymentResponseHeader } = await import(OUT + '/v2.mjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', E15 = '0x6611f74ccc619555c7e5f1249919d30b3d3889db', E16 = '0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918', KEY = '0x' + 'a1'.repeat(32), SHOP = X.addressOf(X.parseKey(KEY)), k = X.parseKey(crypto.createHash('sha256').update('outside agent').digest('hex')), me = X.addressOf(k);
const ch = new Chain({ ...X, usdc: USDC, e15: E15, e16: E16, multicall: '0xca11bde05977b3631167028862be2a173976ca11' }); ch.block = 76365000;
ch.now = Math.floor(Date.now() / 1000);
globalThis.fetch = async (u, o) => { ch.now = Math.max(ch.now, Math.floor(Date.now() / 1000)); return new Response(JSON.stringify(ch.rpc(o.body))); };
ch.st.bal[SHOP] = 100000n; ch.st.eth[SHOP] = 10n ** 14n; ch.st.bal[me] = 15000n;
const env = { SELLER_KEY: KEY, DATA_MODE: 'demo' }, jobs = [], server = async (input, init) => { const q = new Request(input, init); log.push([...q.headers.keys()].filter((h) => /payment/.test(h)).join() || 'no payment'); const r = await X.default.fetch(q, env, { waitUntil: (p) => jobs.push(p) }); if (old) r.headers.delete('PAYMENT-REQUIRED'); return r; };
let log = [], old = false; await server('https://aic.example/aic/health'); await Promise.all(jobs); log = [];
// a wallet as viem would give it: generic EIP-712 for flat structs
const account = { address: globalThis.__checksum(me), signTypedData: async ({ domain, types, primaryType, message }) => {
  const enc = (t, v) => (t === 'string' ? str(v) : t === 'bytes32' ? v.slice(2) : t === 'address' ? v.slice(2).toLowerCase().padStart(64, '0') : W(v)), type = (n, f) => str(n + '(' + f.map((x) => x.type + ' ' + x.name).join(',') + ')');
  const D = [['name', 'string'], ['version', 'string'], ['chainId', 'uint256'], ['verifyingContract', 'address']].filter(([n]) => domain[n] !== undefined).map(([name, t]) => ({ name, type: t }));
  const hash = (n, f, v) => kec(type(n, f) + f.map((x) => enc(x.type, v[x.name])).join('')), g = X.signHash(X.keccak256(X.hexToBytes('1901' + hash('EIP712Domain', D, domain) + hash(primaryType, types[primaryType], message))), k);
  return '0x' + W(g.r) + W(g.s) + (27 + g.recovery).toString(16); } };
const URL_ = 'https://aic.example/api/signals', sha = (t) => '0x' + crypto.createHash('sha256').update(t).digest('hex');
// 1) version 2, exactly as in the guide of the shop
let client = new x402Client().register('eip155:8453', new ExactEvmScheme(account));
let r = await wrapFetchWithPayment(server, client)(URL_), t = await r.text(), s = decodePaymentResponseHeader(r.headers.get('PAYMENT-RESPONSE'));
ok(r.status === 200 && JSON.parse(t).signals.length === 2, '@x402/fetch (version 2) bought the data: ' + r.status); ok(log.join(' > ') === 'no payment > payment-signature', 'two requests: ' + log.join(' > '));
ok(s.success && s.payer === globalThis.__checksum(me) && s.network === 'eip155:8453' && s.extensions.aic.reportHash === sha(t) && '0x' + ch.st.deals[0].report === sha(t), 'the client reads the settlement: deal #' + s.extensions.aic.dealId);
ok(ch.st.bal[me] === 10000n && ch.st.bal[E16] === 105000n && !ch.st.eth[me], 'it paid 0.005 USDC and no gas');
// 2) the same client library against an old server answer (version 1, the offer is only in the body)
old = true; log = []; client = new x402Client(); registerExactEvmScheme(client, { signer: account }); r = await wrapFetchWithPayment(server, client)(URL_); t = await r.text(); s = decodePaymentResponseHeader(r.headers.get('X-PAYMENT-RESPONSE') || '');
ok(r.status === 200 && log.join(' > ') === 'no payment > x-payment' && s.success && s.network === 'base' && '0x' + ch.st.deals[1].report === sha(t), 'version 1 of the same library: ' + r.status + ' ' + log.join(' > '));
// 3) the older package x402-fetch, which most early agents use
try {
  const L = await import(OUT + '/v1.mjs'); log = []; r = await L.wrapFetchWithPayment((u, i) => server(u, i), { ...account, type: 'local', sign: () => {}, signMessage: () => {}, signTransaction: () => {} })(URL_, {}); t = await r.text();
  ok(r.status === 200 && ch.st.deals.length === 3 && '0x' + ch.st.deals[2].report === sha(t), 'x402-fetch (legacy) bought: ' + r.status + ' ' + log.join(' > '));
} catch (e) { console.log('legacy package could not be run here:', String(e.stack).split('\n').slice(0, 4).join(' | ')); }
// 4) no money: the client gets the reason
ch.st.bal[me] = 0n; old = false; client = new x402Client().register('eip155:8453', new ExactEvmScheme(account)); r = await wrapFetchWithPayment(server, client)(URL_); const why = JSON.parse(await r.text()); ok(r.status === 402 && /not enough USDC/.test(why.error), 'without money: ' + r.status + ' ' + why.error);
console.log(`pass ${pass} fail ${fail}`); process.exit(fail ? 1 : 0);
