// A small pretend Base for the tests of plain x402 sales: USDC with real EIP-3009 signatures, and the rules of
// contracts/AICMarketV3_5.sol written once more in JavaScript, with the same error texts. It reads the calldata and the
// signed transactions that the worker really sends. The elliptic curve below is written on its own, not taken from the worker.
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const mod = (a, m = P) => ((a % m) + m) % m;
function inv(a, m = P) { let [x, y, u, v] = [mod(a, m), m, 1n, 0n]; while (x > 1n) { const q = y / x; [x, y] = [y - q * x, x]; [u, v] = [v - q * u, u]; } return mod(u, m); }
const add = (a, b) => { if (!a) return b; if (!b) return a; if (a[0] === b[0]) { if (mod(a[1] + b[1]) === 0n) return null; } const l = a[0] === b[0] ? mod(3n * a[0] * a[0] * inv(2n * a[1])) : mod((b[1] - a[1]) * inv(b[0] - a[0])); const x = mod(l * l - a[0] - b[0]); return [x, mod(l * (a[0] - x) - a[1])]; };
const mul = (k, p) => { let r = null; for (let q = p; k > 0n; k >>= 1n, q = add(q, q)) if (k & 1n) r = add(r, q); return r; };
const pow = (b, e) => { let r = 1n; for (b = mod(b); e > 0n; e >>= 1n, b = b * b % P) if (e & 1n) r = r * b % P; return r; };
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => a.slice(2).toLowerCase().padStart(64, '0');
export class Revert extends Error { constructor(why, data) { super('execution reverted' + (why ? ': ' + why : '')); this.why = why; this.data = data; } }

export class Chain {
  constructor({ keccak256, hexToBytes, bytesToHex, SEL, SEL15, usdc, e14, e15, multicall, old, chainId = 8453 }) {
    Object.assign(this, { SEL, SEL15, usdc, e14, e15, multicall, old, chainId }); // old(data): answers of the v1.4 contract
    this.kec = (hex) => bytesToHex(keccak256(hexToBytes(hex)));
    this.now = 1798000000; this.block = 5000; this.baseFee = 5000000n;
    this.st = { bal: {}, used: {}, deals: [], agents: {}, held: 0n, stake: {}, nonce: {}, eth: {}, paused: false, version: 'AICMarketV3-1.5', bond: 100000n, min: 1000n, max: 1000000n };
    this.receipts = {}; this.pool = []; this.logs = []; this.mine = true; this.sent = []; this.calls = {}; this.failSend = null; this.gasUsed = 0n;
    this.hook = null; // runs before a transaction is mined
    this.reasonInData = true;
  }
  addr(p) { return '0x' + this.kec(W(p[0]) + W(p[1])).slice(24); }
  recover(hash, r, s, v) {
    if (r <= 0n || r >= N || s <= 0n || s > N / 2n) return null;
    const y2 = mod(r * r * r + 7n); let y = pow(y2, (P + 1n) / 4n); if (mod(y * y) !== y2) return null;
    if (Number(y & 1n) !== v) y = P - y;
    const z = BigInt('0x' + hash), i = inv(r, N), q = add(mul(mod(-z * i, N), G), mul(mod(s * i, N), [r, y]));
    return q && this.addr(q);
  }
  authorize(kind, from, to, value, after, before, nonce, sig) { // EIP-3009 with the checks and texts of USDC
    const T = { transfer: '7c7c6cdb67a18743f49ec6fa9b35f50d52ed05cbed4cc592e13b44501c1a2267', receive: 'd099cc98ef71107a616c4f0f941f04c322d8e254fe26b3c6668db87aae413de8' }[kind];
    if (this.now <= Number(after)) throw new Revert('FiatTokenV2: authorization is not yet valid');
    if (this.now >= Number(before)) throw new Revert('FiatTokenV2: authorization is expired');
    if (this.st.used[from + nonce]) throw new Revert('FiatTokenV2: authorization is used or canceled');
    const s = (t) => this.kec(Buffer.from(t).toString('hex')), domain = this.kec(s('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)') + s('USD Coin') + s('2') + W(this.chainId) + A(this.usdc));
    const digest = this.kec('1901' + domain + this.kec(T + A(from) + A(to) + W(value) + W(after) + W(before) + nonce));
    const who = sig.length === 130 ? this.recover(digest, BigInt('0x' + sig.slice(0, 64)), BigInt('0x' + sig.slice(64, 128)), parseInt(sig.slice(128), 16) - 27) : null;
    if (who !== from) throw new Revert('FiatTokenV2: invalid signature');
    this.st.used[from + nonce] = 1; this.move(from, to, value);
  }
  move(from, to, v) { const b = this.st.bal; if ((b[from] || 0n) < v) throw new Revert('ERC20: transfer amount exceeds balance'); b[from] -= v; b[to] = (b[to] || 0n) + v; }
  agent(a) { return this.st.agents[a] || (this.st.agents[a] = { registered: false, bond: 0n, volume: 0n, credit: 0n, good: 0, bad: 0, open: 0, lost: 0 }); }
  nonceFor(action, id, data) { return this.kec(W(160) + A(this.e15) + W(action) + W(id) + W(data) + W(10) + Buffer.from('AIC action').toString('hex').padEnd(64, '0')); }
  // one call to v1.5; returns the answer, changes the state, writes logs
  market(from, data, logs) {
    const { SEL, SEL15, st, e15 } = this, sel = data.slice(0, 10), h = data.slice(10), w = (i) => BigInt('0x' + h.slice(i * 64, i * 64 + 64)), at = (i) => '0x' + h.slice(i * 64 + 24, i * 64 + 64), raw = (i) => h.slice(i * 64, i * 64 + 64);
    const need = (c, why) => { if (!c) throw new Revert(why); }, log = (name, topics, body = '') => logs.push({ address: e15, topics: [name, ...topics.map((t) => '0x' + t)], data: '0x' + body });
    const bytesAt = (byte) => { const L = Number(BigInt('0x' + h.slice(byte * 2, byte * 2 + 64))), rest = h.slice(byte * 2 + 64); need(rest.length >= Math.ceil(L / 32) * 64, ''); return rest.slice(0, L * 2); };
    const deal = (id) => { need(id < BigInt(st.deals.length), 'no deal'); return st.deals[Number(id)]; };
    const push = (to, v) => { st.held -= v; this.move(e15, to, v); };
    const signed = (who, value, action, id, extra, off) => { const n = this.nonceFor(action, id, extra), t = (i) => BigInt('0x' + h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64)); st.held += value; this.authorize('receive', who, e15, value, t(0), t(1), n, bytesAt(off + Number(t(2)))); };
    switch (sel) {
      case SEL.VERSION: return W(32) + W(st.version.length) + Buffer.from(st.version).toString('hex').padEnd(64, '0');
      case SEL.usdc: return A(this.usdc); case SEL.paused: return W(st.paused ? 1 : 0); case SEL.bondAmount: return W(st.bond); case SEL.minDealAmount: return W(st.min); case SEL.maxDealAmount: return W(st.max);
      case SEL.reviewWindow: case SEL.deliverWindow: return W(86400); case SEL.dealsCount: return W(st.deals.length);
      case SEL.agents: { const a = this.agent(at(0)); return W(a.registered ? 1 : 0) + W(a.bond) + W(a.credit) + W(a.volume) + W(a.good) + W(a.bad) + W(a.open) + W(a.lost) + W(0); }
      case SEL.deals: { const d = deal(w(0)); return A(d.buyer) + A(d.seller) + W(d.amount) + d.terms + d.report + W(d.created) + W(d.created + 86400) + W(d.reviewBy) + W(d.resolveBy) + W(86400) + W(604800) + W(d.status) + W(1); }
      case SEL15.stakeFor: return W(st.bond); case SEL15.dealArbiter: return A('0x' + 'ab'.repeat(20));
      case SEL15.registerSigned: {
        const who = at(0), a = this.agent(who); need(!st.paused, 'paused'); need(!a.registered, 'already registered'); need(w(1) === 64n, '');
        a.registered = true; a.bond = st.bond; signed(who, st.bond, 1, BigInt('0x' + h.slice(128 + 64, 128 + 128)), 0, 64); return '';
      }
      case SEL15.sell: {
        need(!st.paused, 'paused'); need(w(0) === 96n, ''); const off = 96, t = (i) => BigInt('0x' + h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64)), hx = (i) => h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64);
        const buyer = '0x' + hx(0).slice(24), amount = t(1), s = this.agent(from); need(amount <= s.bond, 'above seller bond'); need(s.registered, 'seller not registered'); need(s.bond >= st.bond, 'seller bond low');
        need(buyer !== from, 'self deal'); need(amount >= st.min, 'below min deal'); need(amount <= st.max, 'above max deal'); need(t(5) === 0n, 'bound payments are not used here'); need(raw(2) !== W(0), 'empty report');
        const id = st.deals.length; st.deals.push({ buyer, seller: from, amount, terms: raw(1), report: raw(2), created: this.now, reviewBy: this.now + 86400, resolveBy: 0, status: 2 }); s.open++;
        log('0x976d89051a12210eb6d076155366c3b7e0f0f1ef6c2c269559482cf0f275a5db', [W(id), A(buyer), A(from)], W(amount) + raw(1));
        log(this.kecTopic('PaidBySignature(uint256,address,bytes32,bool)'), [W(id), A(buyer)], hx(4) + W(0)); st.held += amount;
        this.authorize('transfer', buyer, e15, amount, t(2), t(3), hx(4), bytesAt(off + Number(t(6)))); return W(id);
      }
      case SEL15.confirmSigned: { const d = deal(w(0)); signed(d.buyer, 0n, 2, w(0), 0, 64); need(d.status === 1 || d.status === 2, 'cannot confirm'); d.status = 4; const s = this.agent(d.seller); s.open--; s.good++; s.volume += d.amount; push(d.seller, d.amount); return ''; }
      case SEL15.disputeSigned: { const d = deal(w(0)); need(d.status === 2, 'not delivered'); need(this.now <= d.reviewBy, 'review time over'); d.status = 3; d.resolveBy = this.now + 604800; st.stake[Number(w(0))] = st.bond; signed(d.buyer, st.bond, 3, w(0), 0, 64); return ''; }
      case SEL15.claimMany: {
        need(w(0) === 32n, ''); let sum = 0n; for (let i = 0; i < Number(w(1)); i++) { const d = deal(w(2 + i)); need(d.seller === from, 'not seller'); need(d.status === 2, 'not delivered'); need(this.now > d.reviewBy, 'review not over'); d.status = 4; this.agent(from).open--; sum += d.amount; }
        push(from, sum); return '';
      }
      default: throw new Revert('');
    }
  }
  kecTopic(s) { return '0x' + this.kec(Buffer.from(s).toString('hex')); }
  call(from, to, data, logs = []) {
    to = to.toLowerCase();
    if (to === this.multicall) {
      const arg = data.slice(10), w = (p) => BigInt('0x' + arg.slice(p * 2, p * 2 + 64)), arr = Number(w(0)), n = Number(w(arr)), base = arr + 32, outs = [];
      for (let i = 0; i < n; i++) { const t = base + Number(w(base + i * 32)), tgt = '0x' + arg.slice(t * 2 + 24, t * 2 + 64), off = t + Number(w(t + 64)), len = Number(w(off)); try { outs.push([1, this.call(from, tgt, '0x' + arg.slice((off + 32) * 2, (off + 32 + len) * 2))]); } catch { outs.push([0, '']); } }
      let head = '', body = '', off = n * 32; for (const [ok, o] of outs) { const L = o.length / 2, t = W(ok) + W(64) + W(L) + o.padEnd(Math.ceil(L / 32) * 64, '0'); head += W(off); body += t; off += t.length / 2; }
      return W(32) + W(n) + head + body;
    }
    if (to === this.e15) return this.market(from, data, logs);
    if (to === this.usdc && data.startsWith('0xe94a0102')) return W(this.st.used['0x' + data.slice(34, 74) + data.slice(74)] ? 1 : 0); // authorizationState
    if (to === this.usdc && data.startsWith(this.SEL15.balanceOf)) return W(this.st.bal['0x' + data.slice(34)] || 0n);
    if (to === this.e14) return this.old(data).slice(2);
    throw new Revert('');
  }
  dry(from, to, data) { const keep = structuredClone(this.st); try { return this.call(from, to, data); } finally { this.st = keep; } }
  // a signed EIP-1559 transaction, exactly as it was sent
  decodeTx(rawHex) {
    const b = rawHex.slice(2); if (!b.startsWith('02')) throw new Error('not an EIP-1559 transaction'); let i = 2;
    const read = () => { const c = parseInt(b.slice(i, i + 2), 16); i += 2; if (c < 0x80) return b.slice(i - 2, i); const big = (x, o) => { const L = c - o; const n = parseInt(b.slice(i, i + L * 2), 16); i += L * 2; return n; };
      if (c < 0xc0) { const n = c <= 0xb7 ? c - 0x80 : big(c, 0xb7), v = b.slice(i, i + n * 2); i += n * 2; return v; } const n = c <= 0xf7 ? c - 0xc0 : big(c, 0xf7), end = i + n * 2, list = []; while (i < end) list.push(read()); return list; };
    const f = read(); if (i !== b.length || f.length !== 12) throw new Error('bad transaction');
    const enc = (x) => { if (Array.isArray(x)) { const p = x.map(enc).join(''); return len(p, 0xc0) + p; } return x.length === 2 && parseInt(x, 16) < 0x80 ? x : len(x, 0x80) + x; }, len = (p, o) => { const n = p.length / 2; if (n <= 55) return (o + n).toString(16).padStart(2, '0'); let h = n.toString(16); if (h.length % 2) h = '0' + h; return (o + 55 + h.length / 2).toString(16) + h; };
    const n = (x) => (x ? BigInt('0x' + x) : 0n), from = this.recover(this.kec('02' + enc(f.slice(0, 9))), n(f[10]), n(f[11]), Number(n(f[9])));
    return { chainId: n(f[0]), nonce: Number(n(f[1])), tip: n(f[2]), maxFee: n(f[3]), gas: n(f[4]), to: '0x' + f[5], value: n(f[6]), data: '0x' + f[7], from, hash: '0x' + this.kec(b) };
  }
  accept(raw) {
    const tx = this.decodeTx(raw); this.sent.push(tx);
    if (tx.chainId !== BigInt(this.chainId)) throw Object.assign(new Error('invalid chain id'), { code: -32000 });
    if (this.receipts[tx.hash] || this.pool.some((x) => x.hash === tx.hash)) throw Object.assign(new Error('already known'), { code: -32000 });
    if (tx.nonce < (this.st.nonce[tx.from] || 0)) throw Object.assign(new Error('nonce too low'), { code: -32000 });
    if (this.pool.some((x) => x.from === tx.from && x.nonce === tx.nonce)) throw Object.assign(new Error('replacement transaction underpriced'), { code: -32000 });
    if ((this.st.eth[tx.from] || 0n) < tx.gas * tx.maxFee) throw Object.assign(new Error('insufficient funds for gas * price + value'), { code: -32000 });
    this.pool.push(tx); return tx.hash;
  }
  mineAll() {
    this.block += 10; this.now += 2; // five blocks a second, as on Base today
    if (this.hook) { const f = this.hook; this.hook = null; f(); }
    for (let moved = true; moved;) { moved = false; for (const tx of [...this.pool]) if (tx.nonce === (this.st.nonce[tx.from] || 0)) {
      this.pool.splice(this.pool.indexOf(tx), 1); moved = true; const keep = structuredClone(this.st); let logs = [], status = '0x1', why = '';
      try { this.call(tx.from, tx.to, tx.data, logs); } catch (e) { if (!(e instanceof Revert)) throw e; this.st = keep; logs = []; status = '0x0'; why = e.why; }
      const fee = 250000n * (this.baseFee + tx.tip); this.st.nonce[tx.from] = tx.nonce + 1; this.st.eth[tx.from] -= fee; this.gasUsed += fee;
      logs = logs.map((l) => ({ ...l, transactionHash: tx.hash, blockNumber: '0x' + this.block.toString(16) })); this.logs.push(...logs); this.receipts[tx.hash] = { status, logs, transactionHash: tx.hash, why };
    } }
  }
  // JSON-RPC
  answer(method, params) {
    this.calls[method] = (this.calls[method] || 0) + 1; const hex = (n) => '0x' + BigInt(n).toString(16);
    switch (method) {
      case 'eth_chainId': return '0x2105'; case 'eth_blockNumber': return hex(this.block); case 'eth_maxPriorityFeePerGas': return hex(1000000);
      case 'eth_getBlockByNumber': return { baseFeePerGas: hex(this.baseFee), number: hex(this.block) };
      case 'eth_getBalance': return hex(this.st.eth[params[0].toLowerCase()] || 0n);
      case 'eth_getTransactionCount': { const a = params[0].toLowerCase(); return hex((this.st.nonce[a] || 0) + this.pool.filter((x) => x.from === a).length); }
      case 'eth_call': return '0x' + this.dry((params[0].from || '0x' + '0'.repeat(40)).toLowerCase(), params[0].to, params[0].data);
      case 'eth_estimateGas': this.dry(params[0].from.toLowerCase(), params[0].to, params[0].data); return hex(250000);
      case 'eth_sendRawTransaction': { if (this.failSend) { const f = this.failSend; this.failSend = null; f(params[0]); } const h = this.accept(params[0]); return h; }
      case 'eth_getTransactionReceipt': if (this.mine && this.pool.length) this.mineAll(); return this.receipts[params[0]] || null;
      case 'eth_getLogs': { if (this.noLogs) throw Object.assign(new Error('You can make eth_getLogs requests with up to a 10 block range'), { code: -32600 }); const q = params[0], from = parseInt(q.fromBlock, 16); return this.logs.filter((l) => l.address === q.address.toLowerCase() && parseInt(l.blockNumber, 16) >= from && q.topics.every((t, i) => t === null || (l.topics[i] || '').toLowerCase() === t.toLowerCase())); }
      default: throw Object.assign(new Error('the method ' + method + ' does not exist'), { code: -32601 });
    }
  }
  rpc(body) {
    const b = JSON.parse(body);
    try { return { jsonrpc: '2.0', id: b.id, result: this.answer(b.method, b.params) }; }
    catch (e) {
      if (e instanceof Revert) { const t = Buffer.from(e.why).toString('hex'), data = e.why ? '0x08c379a0' + W(32) + W(e.why.length) + t.padEnd(Math.ceil(t.length / 64) * 64, '0') : '0x'; return { jsonrpc: '2.0', id: b.id, error: this.reasonInData ? { code: 3, message: 'execution reverted', data } : { code: 3, message: e.message } }; }
      return { jsonrpc: '2.0', id: b.id, error: { code: e.code || -32603, message: e.message } };
    }
  }
}
