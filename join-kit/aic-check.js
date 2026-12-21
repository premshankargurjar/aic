#!/usr/bin/env node
// =====================================================================
//  aic-check.js v0.2  ·  did the answer contain everything the offer promised?
//  aic-check.js v0.2  ·  ऑफ़र में जो-जो लिखा था, वह सब जवाब में आया या नहीं?
//
//  For a buyer before confirm(), and for the arbiter in a dispute. No key, no dependencies, Node 18+.
//  खरीदार के लिए confirm से पहले, और शिकायत में जज के लिए। चाबी नहीं चाहिए, कोई लाइब्रेरी नहीं।
//
//    node aic-check.js offer.json body.json             # offline / बिना इंटरनेट
//    node aic-check.js offer.json body.json --deal 27   # also reads deal 27 on Base (read only)
//
//  offer.json = the HTTP 402 answer you paid for (or one entry of its accepts); body.json = the exact bytes you received.
//  It knows both kinds of offers: plain x402 (scheme "exact", contract v1.5) and the older "aic-escrow" (contract v1.4).
//
//  What it checks:
//   1. offer    sha256(utf8(termsText) || secret) == terms (plain x402: no secret), and termsText holds this acceptance list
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
const SALE = String(process.env.SALE_CONTRACT || '').toLowerCase(); // AICMarketV3 v1.5 on Base mainnet
const RPCS = process.env.RPC_URL ? [process.env.RPC_URL] : ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://mainnet.base.org'];
const STATUS = ['None', 'Funded', 'Delivered', 'Disputed', 'Released', 'Refunded'];
const low = (s) => String(s || '').toLowerCase();
const isHex32 = (s) => /^0x[0-9a-fA-F]{64}$/.test(String(s));
const sha = (...parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return '0x' + h.digest('hex'); };
class Stop extends Error {}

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
      return { terms: w(3), report: w(4), status: STATUS[Number(BigInt(w(11)))] || 'Unknown' };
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
  const isPlain = (x) => x && x.scheme === 'exact' && x.extra && x.extra.aic;
  const a = entries.find(isPlain) || entries.find((x) => x && x.scheme === 'aic-escrow'), plain = !!isPlain(a), ex = (a && (plain ? a.extra.aic : a.extra)) || {}, list = ex.acceptance;
  if (!a || !isHex32(ex.terms) || !(plain || isHex32(ex.secret)) || typeof ex.termsText !== 'string') throw new Stop('this is not an AIC offer with terms and termsText (offers made before aic-x402-kit 0.9 have no acceptance list)');
  if (!list) throw new Stop('this offer has no acceptance list, so code cannot tell what is missing');
  if (!Array.isArray(list.required) || !list.required.length || typeof list.observe !== 'string') throw new Stop('the acceptance list in this offer cannot be read');

  const out = coverage(list, body.toString('utf8'));
  out.offerOk = sha(ex.termsText, Buffer.from(plain ? '' : ex.secret.slice(2), 'hex')) === low(ex.terms) && ex.termsText.startsWith(plain ? 'aic-x402-v4|' : 'aic-x402-v3|') && ex.termsText.endsWith('|' + JSON.stringify(list) + '|');
  out.reportHash = sha(body);
  let match = out.offerOk;
  if (dealId !== null) {
    const home = plain ? SALE : ESCROW;
    if (!home) throw new Stop('this script does not know the address of contract v1.5 yet: set SALE_CONTRACT');
    if (low(a.payTo) !== home) throw new Stop('the offer pays into another contract: ' + a.payTo);
    const d = await readDeal(home, dealId), delivered = !/^0x0{64}$/.test(d.report);
    out.deal = { id: Number(dealId), status: d.status, termsOk: low(d.terms) === low(ex.terms), reportOk: delivered ? low(d.report) === out.reportHash : null };
    match = match && out.deal.termsOk && out.deal.reportOk !== false;
  }
  out.result = !match ? 'mismatch: these files do not belong together, so they prove nothing about the seller'
    : out.missing.length ? 'incomplete: ' + out.missing.join(', ') + ' was promised and is not in the answer'
    : 'complete: every item on the list is there (this says nothing about the quality of the data)';
  console.log(JSON.stringify(out, null, 2));
  return match && !out.missing.length ? 0 : 1;
}
main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e instanceof Stop ? e.message : 'could not check: ' + e.message); process.exitCode = 2; });
