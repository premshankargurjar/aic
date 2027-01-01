// Tests for the button "Get my data again" on /market (workers/x402-kit v1.8.3): the script of the page runs here against a pretend chain, with a pretend wallet and a tiny pretend DOM.
//   node tests/workers/prepare.mjs && node tests/workers/market-again.test.mjs
// The chain is chain16.mjs: it decodes the transactions the worker signs and checks every signature with its own code. No network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import * as X from './.build/x402.mjs';
import { Chain } from './chain16.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', E14 = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391', E15 = '0x' + '15'.repeat(20), E16 = '0x' + '16'.repeat(20), JUDGE = '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0', MC = '0xca11bde05977b3631167028862be2a173976ca11';
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
const KEY = '0x' + 'a1'.repeat(32), ACC1 = '0xee21ce7b6b7f123a2241eb17216afec89e8c9f48';
const key = (n) => X.parseKey(crypto.createHash('sha256').update('buyer' + n).digest('hex')), SHOP = X.addressOf(X.parseKey(KEY));
const old14 = (data) => { const s = data.slice(0, 10), S = X.SEL; if (s === S.VERSION) return '0x' + W(32) + W(15) + Buffer.from('AICMarketV3-1.4').toString('hex').padEnd(64, '0'); if (s === S.usdc) return '0x' + A(USDC); if (s === S.dealsCount || s === S.paused) return '0x' + W(0); if (s === S.reputation) return '0x' + W(0).repeat(6) + W(1); if (s === S.agents) return '0x' + W(1) + W(100000) + W(0).repeat(7); if (s === S.agentExtra) return '0x' + W(0).repeat(3); return '0x' + W(s === S.bondAmount ? 100000 : s === S.maxDealAmount ? 1000000 : s === S.minDealAmount ? 1000 : 86400); };
let ch; const newChain = () => { ch = new Chain({ ...X, usdc: USDC, e14: E14, e15: E15, e16: E16, multicall: MC, old: old14 }); return ch; };
Date.now = () => ch.now * 1000;
globalThis.setTimeout = ((orig) => (fn) => orig(fn, 0))(setTimeout);
let dead = new Set(), seen = [], up = null, upCalls = [], logged = ''; console.log = ((orig) => (...a) => { logged += a.join(' '); if (String(a[0]).startsWith('FAIL') || String(a[0]).startsWith('pass')) orig(...a); })(console.log);
globalThis.fetch = async (url, opt) => {
  url = String(url);
  if (url.startsWith('https://seller.example/')) { upCalls.push(opt.headers); return new Response(up, { headers: { 'content-type': 'application/json' } }); }
  seen.push([url, JSON.parse(opt.body).method]); await null;
  if (dead.has(url) || dead.has('all')) return new Response('busy', { status: 429 });
  return new Response(JSON.stringify(ch.rpc(opt.body)));
};
let seq = 0;
async function shop(env = {}) { // a new isolate: empty memory
  const m = await import('./.build/x402.mjs?page=' + ++seq), e = { SELLER_KEY: KEY, SALE_CONTRACT: E16, OLD_SALE_CONTRACT: E15, ...env }, jobs = [];
  const go = async (path, init) => m.default.fetch(new Request('https://x.example' + path, init), e, { waitUntil: (p) => jobs.push(p) });
  return { m, go, j: async (p, i) => (await go(p, i)).json(), t: async (p) => (await go(p)).text(), idle: () => Promise.all(jobs), tick: async () => { const w = []; await m.default.scheduled({}, e, { waitUntil: (p) => w.push(p) }); await Promise.all(w); } };
}
const fund = (a, usdc, eth = 0n) => { ch.st.bal[a] = (ch.st.bal[a] || 0n) + BigInt(usdc); if (eth) ch.st.eth[a] = (ch.st.eth[a] || 0n) + eth; };
const ready = async (env) => { fund(SHOP, 100000, 10n ** 14n); const s = await shop(env); await s.go('/aic/health'); await s.idle(); return s; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64'), un64 = (h) => JSON.parse(Buffer.from(h, 'base64').toString()), sha = (t) => '0x' + crypto.createHash('sha256').update(t).digest('hex');
// what an x402 client does: EIP-712 over TransferWithAuthorization (or ReceiveWithAuthorization for the signed yes and no)
const kec = (h) => X.bytesToHex(X.keccak256(X.hexToBytes(h))), str = (s) => kec(Buffer.from(s).toString('hex'));
function signAuth(k, m, type = 'TransferWithAuthorization', dom = {}) {
  const d = { name: 'USD Coin', version: '2', chainId: 8453, verifyingContract: USDC, ...dom };
  const domain = kec(str('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + str(d.name) + str(d.version) + W(d.chainId) + A(d.verifyingContract));
  const g = X.signHash(X.keccak256(X.hexToBytes('1901' + domain + kec(str(type + '(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)') + A(m.from) + A(m.to) + W(m.value) + W(m.validAfter) + W(m.validBefore) + m.nonce.slice(2)))), k);
  return '0x' + W(g.r) + W(g.s) + (27 + g.recovery).toString(16);
}
let non = 0; const pay2 = (acc, k, o = {}, res = {}) => { const m = { from: X.addressOf(k), to: acc.payTo, value: acc.amount, validAfter: '0', validBefore: String(ch.now + acc.maxTimeoutSeconds), nonce: '0x' + W(++non + 7e6), ...o }; return { 'PAYMENT-SIGNATURE': b64({ x402Version: 2, accepted: acc, payload: { signature: signAuth(k, m), authorization: m }, ...res }) }; };
const offerOf = (r) => un64(r.headers.get('PAYMENT-REQUIRED')).accepts.find((a) => a.scheme === 'exact');
import vm from 'node:vm';
const kv = new Map(), DATA = { get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => { kv.set(k, v); } };
const psign = (k, text) => { const t = Buffer.from(text), g = X.signHash(X.keccak256(new Uint8Array([...Buffer.from('\x19Ethereum Signed Message:\n' + t.length), ...t])), k); return '0x' + W(g.r) + W(g.s) + (27 + g.recovery).toString(16); };
newChain(); const CODE = '// Harawal AI test copy\nexport default {};\n// ==== HARAWAL AI : end ====\n'; kv.set('product:harawal-ai', CODE);
let s = await ready({ DATA }); const B1 = key(1), B2 = key(2), b1 = X.addressOf(B1), b2 = X.addressOf(B2); fund(b1, 50000);
let r = await s.go('/api/harawal-ai'); const acc = offerOf(r); r = await s.go('/api/harawal-ai', { headers: pay2(acc, B1) });
const id = un64(r.headers.get('PAYMENT-RESPONSE')).extensions.aic.dealId; ok(r.status === 200 && (await r.text()) === CODE, 'bought: deal ' + id); await s.idle();
ch.now += 3 * 3600; kv.set('product:harawal-ai', CODE.replace('test copy', 'newer copy')); s = await ready({ DATA }); // hours later, and the shop sells a newer copy by now
// ---- a tiny DOM, just enough for the script of the page ----
class E { constructor(tag) { this.tag = tag; this.children = []; this.text = ''; this.dataset = {}; this.hidden = false; this.className = ''; this.value = ''; }
  append(...x) { this.children.push(...x); } set textContent(v) { this.text = String(v); this.children = []; } get textContent() { return this.text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  querySelector() { return new E('x'); } scrollIntoView() {} get firstChild() { return this.children[0] || new E('a'); }
  all() { return [this, ...this.children.filter((c) => typeof c !== 'string').flatMap((c) => c.all())]; } }
async function page(wallet, walletKey, search) {
  const html = await s.t('/market'), script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>')), els = new Map(), said = [], asked = [];
  const doc = { getElementById: (i) => els.get(i) || (els.set(i, new E('#' + i)), els.get(i)), createElement: (t) => new E(t), querySelectorAll: () => [], querySelector: (q) => els.get('dealbox').all().find((e) => e.className === q.slice(1)) || null, documentElement: {}, title: '' };
  const ethereum = { on() {}, request: async ({ method, params }) => { asked.push(method); if (method === 'eth_requestAccounts') return [wallet]; if (method === 'wallet_switchEthereumChain') return null; if (method === 'personal_sign') { said.push(Buffer.from(params[0].slice(2), 'hex').toString()); ok(params[1] === wallet, 'the wallet is asked to sign as the connected account'); return psign(walletKey, said[said.length - 1]); } throw new Error('the page asked the wallet for ' + method); } };
  const ctx = vm.createContext({ document: doc, ethereum, localStorage: { getItem: () => 'en', setItem() {} }, location: { search, hash: '', host: 'x.example' }, history: { replaceState() {} }, navigator: { userAgent: 'test' }, fetch: (u, i) => s.go(String(u), i), crypto, TextEncoder, TextDecoder, URLSearchParams, Blob, btoa, atob, setTimeout, console,
    URL: class extends URL { static createObjectURL() { return 'blob:test'; } } });
  ctx.window = ctx; vm.runInContext(script, ctx); for (let i = 0; i < 20; i++) await new Promise((x) => setImmediate(x));
  const get = (code) => vm.runInContext(code, ctx), box = () => els.get('dealbox'), buttons = () => box().all().filter((e) => e.tag === 'button').map((e) => e.text);
  return { get, box, buttons, els, said, asked, el: (i) => doc.getElementById(i), msg: () => els.get('msg').text };
}
ok(/id="find"/.test(await s.t('/market')) && /id="dealno"/.test(await s.t('/market')), 'the page has a place to enter the number of a deal');
// 1) the buyer opens /market?deal=N hours later and presses the button
let p = await page(b1, B1, '?deal=' + id);
ok(p.get('deal && deal.dealId') === id && p.buttons().includes('Get my data again') && /connect the wallet that bought it/.test(p.box().textContent), 'the deal is shown, with the button: ' + p.buttons().join(' | '));
const sent0 = ch.sent.length, bal0 = ch.st.bal[b1];
await p.get('again()');
let b = JSON.parse(p.get('JSON.stringify(bought)'));
ok(b.text === CODE && b.match === true && b.again === true && b.deal === id && b.id === 'harawal-ai', 'the page has the copy that was bought, and its hash is the one in the deal: ' + JSON.stringify({ ...b, text: b.text.slice(0, 30) }));
ok(p.said.length === 1 && p.said[0] === 'AIC answer\nDeal: ' + id + '\nContract: ' + E16 + '\nTime: ' + ch.now && !p.asked.includes('eth_signTypedData_v4') && !p.asked.includes('eth_sendTransaction'), 'the wallet signed one plain text, no payment and no transaction: ' + p.asked.join());
ok(ch.sent.length === sent0 && ch.st.bal[b1] === bal0, 'nothing on the chain, no money moved');
ok(/Here is your data, deal #/.test(p.msg()) && p.box().all().some((e) => e.className === 'got') && /Hash matches/.test(p.box().textContent) && p.box().all().some((e) => e.tag === 'pre' && e.text === CODE), 'the data is shown in the deal, with "Hash matches": ' + p.msg());
ok(p.els.get('items').all().filter((e) => e.className === 'got').length === 0, 'and not a second time in the list of goods');
// 2) another wallet gets nothing, and is told why before it signs
p = await page(b2, B2, '?deal=' + id); let err = ''; try { await p.get('again()'); } catch (e) { err = e.message; }
ok(/belongs to another wallet/.test(err) && p.said.length === 0 && p.get('bought') === null, 'another wallet: told so, nothing signed: ' + err);
// 3) the deal is found by its number, typed into the field
p = await page(b1, B1, ''); ok(p.get('deal') === null && p.box().hidden !== false, 'no deal at first');
p.el('dealno').value = ' #' + id + ' '; p.el('find').onsubmit({ preventDefault() {} }); for (let i = 0; i < 20; i++) await new Promise((x) => setImmediate(x));
ok(p.get('deal && deal.dealId') === id && p.buttons().includes('Get my data again'), 'typed number: the deal and its button');
p.el('dealno').value = 'abc'; p.el('find').onsubmit({ preventDefault() {} }); ok(/digits/.test(p.msg()), 'a number that is none: a plain word');
// 4) the shop does not hold the bytes any more: the page says so, in plain words
for (const k of [...kv.keys()]) if (k.startsWith('answer:')) kv.delete(k);
p = await page(b1, B1, '?deal=' + id); err = ''; try { await p.get('again()'); } catch (e) { err = e.message; }
ok(/It did not work: this shop does not hold these bytes any more/.test(err) && p.get('bought') === null, 'no copy left: ' + err.slice(0, 90));
// 5) a refunded deal shows no button
ch.st.deals[Number(id)].status = 5; p = await page(b1, B1, '?deal=' + id); ok(!p.buttons().includes('Get my data again'), 'a refunded deal: no button');
console.log('pass', pass, 'fail', fail); process.exit(fail ? 1 : 0);
