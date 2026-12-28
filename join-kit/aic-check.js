#!/usr/bin/env node
// =====================================================================
//  aic-check.js v0.3  ·  did the answer contain everything the offer promised?
//  aic-check.js v0.3  ·  ऑफ़र में जो-जो लिखा था, वह सब जवाब में आया या नहीं?
//
//  For a buyer before confirm(), and for the arbiter in a dispute. No key, no dependencies, Node 18+.
//  खरीदार के लिए confirm से पहले, और शिकायत में जज के लिए। चाबी नहीं चाहिए, कोई लाइब्रेरी नहीं।
//
//    node aic-check.js offer.json body.json             # offline / बिना इंटरनेट
//    node aic-check.js offer.json body.json --deal 27   # also reads deal 27 on Base (read only)
//
//  offer.json = the HTTP 402 answer you paid for (or one entry of its accepts); body.json = the exact bytes you received.
//  It knows these offers: x402 through contract v1.6 or the older v1.5 (scheme "exact", or "aic-bound" for prices above 0.01 USDC),
//  and the oldest "aic-escrow" (contract v1.4).
//
//  What it checks:
//   1. offer    sha256(utf8(termsText) || secret) == terms (plain x402: no secret), and termsText holds this acceptance list
//               plain x402: the seller has signed this offer (EIP-712) with these terms, this price and this contract
//   2. coverage missing = required minus observed, must be empty
//   3. --deal   the deal on Base was made with these terms, and its report is sha256 of this body
//  It prints one JSON object. Exit code: 0 complete, 1 not complete or does not match, 2 could not check.
//
//  It only shows that every item on the list is there. It does not show that the data is good.
//  Arbiter: a list the seller never offered proves nothing. Compare termsText with the seller's own offer first.
//  License: MIT
// =====================================================================
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const ESCROW = '0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391'; // AICMarketV3 v1.4 on Base mainnet
const SALES = (process.env.SALE_CONTRACT ? [process.env.SALE_CONTRACT] : ['0xFc00Fdb8D2fA5632A7c1aDbb341ec5EE8EcC2918', '0x6611f74ccc619555C7E5F1249919d30B3D3889db']).map((x) => String(x).toLowerCase()); // AICMarketV3 v1.6 and v1.5 on Base mainnet
const RPCS = process.env.RPC_URL ? [process.env.RPC_URL] : ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://mainnet.base.org'];
const STATUS = ['None', 'Funded', 'Delivered', 'Disputed', 'Released', 'Refunded'];
const low = (s) => String(s || '').toLowerCase();
const isHex32 = (s) => /^0x[0-9a-fA-F]{64}$/.test(String(s));
const sha = (...parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return '0x' + h.digest('hex'); };
class Stop extends Error {}

// keccak256 and the signer of a 65-byte signature, so that this file needs no library
const RC = '1 8082 800000000000808a 8000000080008000 808b 80000001 8000000080008081 8000000000008009 8a 88 80008009 8000000a 8000808b 800000000000008b 8000000000008089 8000000000008003 8000000000008002 8000000000000080 800a 800000008000000a 8000000080008081 8000000000008080 80000001 8000000080008008'.split(' ').map((h) => BigInt('0x' + h));
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14].map(BigInt), M64 = (1n << 64n) - 1n;
function keccak(data) {
  const s = Array(25).fill(0n), p = Buffer.alloc((Math.floor(data.length / 136) + 1) * 136), rot = (x, n) => ((x << n) | (x >> (64n - n))) & M64;
  data.copy(p); p[data.length] ^= 1; p[p.length - 1] ^= 128;
  for (let o = 0; o < p.length; o += 136) {
    for (let i = 0; i < 17; i++) s[i] ^= p.readBigUInt64LE(o + i * 8);
    for (const rc of RC) {
      const c = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]), b = [];
      for (let i = 0; i < 25; i++) s[i] ^= c[(i + 4) % 5] ^ rot(c[(i + 1) % 5], 1n);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rot(s[x + 5 * y], ROT[x + 5 * y]);
      for (let i = 0; i < 25; i++) { const r = i - (i % 5); s[i] = b[i] ^ (~b[r + ((i + 1) % 5)] & M64 & b[r + ((i + 2) % 5)]); }
      s[0] ^= rc;
    }
  }
  const out = Buffer.alloc(32); for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8);
  return out.toString('hex');
}
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const mod = (a, m = P) => ((a % m) + m) % m;
function inv(a, m = P) { let [x, y, u, v] = [mod(a, m), m, 1n, 0n]; while (x > 1n) { const q = y / x; [x, y] = [y - q * x, x]; [u, v] = [v - q * u, u]; } return mod(u, m); }
function add(a, b) {
  if (!a || !b) return a || b;
  if (a[0] === b[0] && mod(a[1] + b[1]) === 0n) return null;
  const l = a[0] === b[0] ? mod(3n * a[0] * a[0] * inv(2n * a[1])) : mod((b[1] - a[1]) * inv(b[0] - a[0])), x = mod(l * l - a[0] - b[0]);
  return [x, mod(l * (a[0] - x) - a[1])];
}
const mul = (k, p) => { let r = null; for (; k > 0n; k >>= 1n, p = add(p, p)) if (k & 1n) r = add(r, p); return r; };
function signerOf(digest, sig) {
  if (!/^0x[0-9a-fA-F]{130}$/.test(String(sig))) return null;
  const r = BigInt(sig.slice(0, 66)), s = BigInt('0x' + sig.slice(66, 130)), v = parseInt(sig.slice(130), 16) - 27;
  if (r <= 0n || r >= N || s <= 0n || s >= N || (v !== 0 && v !== 1)) return null;
  const y2 = mod(r * r * r + 7n); let y = 1n; for (let b = y2, e = (P + 1n) / 4n; e > 0n; e >>= 1n, b = b * b % P) if (e & 1n) y = y * b % P;
  if (mod(y * y) !== y2) return null;
  if (Number(y & 1n) !== v) y = P - y;
  const i = inv(r, N), q = add(mul(mod(-BigInt('0x' + digest) * i, N), G), mul(mod(s * i, N), [r, y]));
  return q && '0x' + keccak(Buffer.from(q.map((x) => x.toString(16).padStart(64, '0')).join(''), 'hex')).slice(24);
}
// who signed this offer (EIP-712), or null
const OFFER = 'Offer(address seller,string resource,address asset,uint256 amount,uint256 expiry,bytes32 offerId,bytes32 terms)';
function offerSigner(o, contract) {
  try {
    const p = o.payload, h = (hex) => keccak(Buffer.from(hex, 'hex')), t = (x) => keccak(Buffer.from(x, 'utf8')), w = (x) => BigInt(x).toString(16).padStart(64, '0');
    const domain = h(t('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + t('AIC offer') + t('1') + w(8453) + w(contract));
    return signerOf(h('1901' + domain + h(t(OFFER) + w(p.seller) + t(p.resource) + w(p.asset) + w(p.amount) + w(p.expiry) + w(p.offerId) + w(p.terms))), o.signature);
  } catch { return null; }
}

// observed = every value at "observe" in the JSON body, as text; "[]" = each item of an array
function coverage(list, body) {
  let v;
  try { v = [JSON.parse(body)]; } catch { v = []; }
  for (const k of list.observe.split('.').flatMap((p) => p.split(/(?=\[\])/))) {
    v = v.flatMap((x) => (k === '[]' ? (Array.isArray(x) ? x : []) : x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, k) ? [x[k]] : []));
  }
  const observed = [...new Set(v.filter((x) => x !== null && typeof x !== 'object').map(String))];
  return { required: list.required, observed, missing: list.required.filter((x) => !observed.includes(x)) };
}

async function rpc(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (!j || j.error || typeof j.result !== 'string') throw new Error((j && j.error && j.error.message) || 'HTTP ' + r.status);
  return j.result;
}
async function readDeal(escrow, id) {
  let last = 'no answer';
  for (const url of RPCS) {
    try {
      if (BigInt(await rpc(url, 'eth_chainId', [])) !== 8453n) throw new Error('not Base mainnet');
      const hex = (await rpc(url, 'eth_call', [{ to: escrow, data: '0x03988f84' + BigInt(id).toString(16).padStart(64, '0') }, 'latest'])).slice(2), w = (i) => '0x' + hex.slice(i * 64, i * 64 + 64);
      if (hex.length < 12 * 64) throw new Error('deal not found');
      return { seller: '0x' + w(1).slice(26), terms: w(3), report: w(4), status: STATUS[Number(BigInt(w(11)))] || 'Unknown' };
    } catch (e) { last = e.message; }
  }
  throw new Stop('could not read the deal from Base: ' + last);
}

async function main(argv) {
  const files = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--deal'), at = argv.indexOf('--deal'), dealId = at >= 0 ? argv[at + 1] : null;
  if (files.length !== 2 || (at >= 0 && !/^[0-9]{1,15}$/.test(dealId || ''))) throw new Stop('use: node aic-check.js offer.json body.json [--deal <id>]');
  let offer;
  try { offer = JSON.parse(fs.readFileSync(files[0], 'utf8')); } catch (e) { throw new Stop('cannot read the offer: ' + e.message); }
  let body;
  try { body = fs.readFileSync(files[1]); } catch (e) { throw new Stop('cannot read the body: ' + e.message); }
  // one entry, a version 2 answer, or the body of a version 1 answer (it has the version 2 answer inside)
  const all = [offer.accepts, offer.v2 && offer.v2.accepts].flatMap((x) => (Array.isArray(x) ? x : [])), entries = all.length ? all : [offer];
  const isPlain = (x) => x && ['exact', 'aic-bound'].includes(x.scheme) && x.extra && x.extra.aic;
  const a = entries.find(isPlain) || entries.find((x) => x && x.scheme === 'aic-escrow'), plain = !!isPlain(a), ex = (a && (plain ? a.extra.aic : a.extra)) || {}, list = ex.acceptance;
  if (!a || !isHex32(ex.terms) || !(plain || isHex32(ex.secret)) || typeof ex.termsText !== 'string') throw new Stop('this is not an AIC offer with terms and termsText (offers made before aic-x402-kit 0.9 have no acceptance list)');
  if (!list) throw new Stop('this offer has no acceptance list, so code cannot tell what is missing');
  if (!Array.isArray(list.required) || !list.required.length || typeof list.observe !== 'string') throw new Stop('the acceptance list in this offer cannot be read');

  const out = coverage(list, body.toString('utf8'));
  out.offerOk = sha(ex.termsText, Buffer.from(plain ? '' : ex.secret.slice(2), 'hex')) === low(ex.terms) && ex.termsText.startsWith(plain ? 'aic-x402-v4|' : 'aic-x402-v3|') && ex.termsText.endsWith('|' + JSON.stringify(list) + '|');
  if (plain) {
    const o = ex.offer || {}, q = o.payload || {};
    out.offerSignedBy = offerSigner(o, a.payTo);
    out.offerOk = out.offerOk && !!out.offerSignedBy && out.offerSignedBy === low(ex.seller) && low(q.seller) === low(ex.seller) && low(q.terms) === low(ex.terms) && String(q.amount) === String(a.amount || a.maxAmountRequired) && low(q.asset) === low(a.asset);
  }
  out.reportHash = sha(body);
  let match = out.offerOk;
  if (dealId !== null) {
    const home = low(a.payTo);
    if (!(plain ? SALES : [ESCROW]).includes(home)) throw new Stop('the offer pays into another contract: ' + a.payTo);
    const d = await readDeal(home, dealId), delivered = !/^0x0{64}$/.test(d.report);
    out.deal = { id: Number(dealId), status: d.status, termsOk: low(d.terms) === low(ex.terms), reportOk: delivered ? low(d.report) === out.reportHash : null, sellerOk: low(d.seller) === low(ex.seller) };
    match = match && out.deal.termsOk && out.deal.reportOk !== false && out.deal.sellerOk;
  }
  out.result = !match ? 'mismatch: these files do not belong together, so they prove nothing about the seller'
    : out.missing.length ? 'incomplete: ' + out.missing.join(', ') + ' was promised and is not in the answer'
    : 'complete: every item on the list is there (this says nothing about the quality of the data)';
  console.log(JSON.stringify(out, null, 2));
  return match && !out.missing.length ? 0 : 1;
}
main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e instanceof Stop ? e.message : 'could not check: ' + e.message); process.exitCode = 2; });
