// The pretend Base of chain15.mjs with two contracts side by side: v1.6 (contracts/AICMarketV3_6.sol) and the older v1.5
// (contracts/AICMarketV3_5.sol), both with their rules written once more in JavaScript, with the same error texts and in the
// same order. They share one USDC, one set of accounts and one clock, so a test can follow an agent from one to the other.
// ch.st.deals, ch.st.agents, ch.agent(a) ... are those of v1.6; ch.st.old holds the same for v1.5, ch.agent(a, 5) reads it.
import { Chain as Base, Revert } from './chain15.mjs';
export { Revert };
const W = (x) => BigInt(x).toString(16).padStart(64, '0'), A = (a) => String(a).slice(2).toLowerCase().padStart(64, '0'), ZERO = W(0), DAY = 86400;
// selectors of both contracts; checked against the source by tests/workers/chain16.test.mjs
export const FN = {
  VERSION: '0xffa1ad74', usdc: '0x3e413bee', paused: '0x5c975abb', owner: '0x8da5cb5b', arbiter: '0xfe25e00a', bondAmount: '0x80f323a7', totalHeld: '0xf43cc773', minDealAmount: null, maxDealAmount: null,
  deliverWindow: null, reviewWindow: null, dealsCount: '0x3bf251b9', deals: '0x03988f84', agents: '0xfd66091e', agentExtra: '0x6ada9859', pairDeals: '0x201aa6b5', stakeFor: '0xe27604bd', dealArbiter: '0x04b6b054',
  register: '0x1aa3a008', registerSigned: '0xa961dd9f', unregister: '0xe79a198f', topUpBond: '0x164ea78f', createDeal: '0xc86f9c96', deliver: '0xd9b42a7f', deliverSigned: '0xc17fe046', confirm: '0xba0179b5',
  confirmSigned: '0xb69805af', dispute: '0x86d6282c', disputeSigned: '0x8ce22832', claimAfterReview: '0xf75c1454', claimMany: '0x925489a8', resolve: '0x52a34b05', refundNoDelivery: '0x2e670e26',
  refundAfterNoDecision: '0x3cf3ddeb', rejectDeal: '0xf7074219', sell5: '0x6eb6ed57', sell: '0x060a8d84',
  addBond: '0x4b8d24b0', plainMax: '0x60b48036', openAmount: '0x98f6d913', stakePercent: '0x34a6cdc5', checkedWindow: '0xd98b85bf', checker: '0xcf5303cf', checkAt: '0xcea5e55d', checked: '0x2e53fee2', fee: '0xddca3f43',
  feeFor: '0xad6f49a3', rightCalls: '0x05d62671', wrongCalls: '0x9b4b65a0', failedChecks: '0x5d419c98', saleNonce: '0x77ac304a', settle: '0x9b2db373', check: '0x32ba6e92', refundUnchecked: '0x8c43c809',
};
const book = (v) => ({ v, version: 'AICMarketV3-1.' + v, deals: [], agents: {}, extra: {}, pair: {}, rated: {}, lateMark: {}, held: 0n, stake: {}, paused: false, bond: 100000n, min: 1000n, max: 1000000n, plainMax: 10000n, stakePct: 10n, openAmount: {}, checkAt: {}, checked: {}, checker: '0x' + '0'.repeat(40), checkedWindow: 10800, fee: 0n, spent: {}, owner: '0xd9411652322375dde69db8b5e38e62da1758f886', arbiter: '0xd5c753c29c19486afb1ee5c9b5b6fef9682416e0' });

export class Chain extends Base {
  constructor({ e15, e16, ...o }) {
    super({ e14: '0x' + '0'.repeat(39) + '4', old: () => '0x', ...o, e15 });
    this.e15 = e15.toLowerCase(); this.e16 = e16.toLowerCase();
    Object.assign(this.st, book(6)); this.st.old = book(5); this.st.allow = {}; this.times = {};
    this.names = Object.fromEntries(Object.entries(FN).filter(([, s]) => s).map(([k, s]) => [s, k]));
    for (const k of ['minDealAmount', 'maxDealAmount', 'deliverWindow', 'reviewWindow']) this.names['0x' + this.kec(Buffer.from(k + '()').toString('hex')).slice(0, 8)] = k;
  }
  bookOf(v) { return v === 5 ? this.st.old : this.st; }
  agent(a, v = 6) { const B = this.bookOf(v); a = a.toLowerCase(); return B.agents[a] || (B.agents[a] = { registered: false, bond: 0n, credit: 0n, volume: 0n, good: 0, bad: 0, open: 0, lost: 0, unique: 0 }); }
  nonceFor(action, id, data, to = this.e16) { return this.kec(W(160) + A(to) + W(action) + W(id) + (typeof data === 'string' ? data : W(data)) + W(10) + Buffer.from('AIC action').toString('hex').padEnd(64, '0')); }
  saleNonce(seller, terms, at, random) { return this.kec(W(192) + A(this.e16) + A(seller) + terms + W(at) + random + W(8) + Buffer.from('AIC sale').toString('hex').padEnd(64, '0')); }
  weight(B, a) { const c = (B.agents[a] || { credit: 0n }).credit; return 10n + (90n * c) / (c + 10000000n); }
  market(from, data, logs, to = this.e16) {
    const B = to === this.e16 ? this.st : this.st.old, six = B.v === 6, name = this.names[data.slice(0, 10)], h = data.slice(10);
    const w = (i) => { const x = h.slice(i * 64, i * 64 + 64); if (x.length < 64) throw new Revert(''); return BigInt('0x' + x); }, at = (i) => { w(i); return '0x' + h.slice(i * 64 + 24, i * 64 + 64); }, raw = (i) => { w(i); return h.slice(i * 64, i * 64 + 64); };
    const need = (c, why) => { if (!c) throw new Revert(why); }, topic = (s) => this.kecTopic(s), log = (sig, topics, body = '') => logs.push({ address: to, topics: [topic(sig), ...topics.map((t) => '0x' + t)], data: '0x' + body });
    const bytesAt = (byte) => { const L = Number(BigInt('0x' + h.slice(byte * 2, byte * 2 + 64))), rest = h.slice(byte * 2 + 64); need(rest.length >= Math.ceil(L / 32) * 64, ''); return rest.slice(0, L * 2); };
    const ag = (a) => this.agent(a, B.v), deal = (id) => { need(id < BigInt(B.deals.length), 'no deal'); return B.deals[Number(id)]; }, ex = (a) => B.extra[a] || (B.extra[a] = { disputes: 0, late: 0, lateScore: 0n });
    const push = (who, v) => { need(B.held >= v, 'panic'); B.held -= v; this.move(to, who, v); };
    const pull = (who, v) => { B.held += v; const k = who + to; if ((this.st.allow[k] || 0n) < v) throw new Revert('ERC20: transfer amount exceeds allowance'); this.st.allow[k] -= v; this.move(who, to, v); };
    const signed = (who, value, action, id, extra, off) => { const n = this.nonceFor(action, id, extra, to), t = (i) => BigInt('0x' + h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64)); B.held += value; this.authorize('receive', who, to, value, t(0), t(1), n, bytesAt(off + Number(t(2)))); };
    const commit = (who, v) => { if (!six) return; const sum = (B.openAmount[who] || 0n) + v; need(sum <= ag(who).bond, 'open sales above bond'); B.openAmount[who] = sum; };
    const uncommit = (d) => { if (six && (d.signed || d.reviewBy)) B.openAmount[d.seller] -= d.amount; };
    const stakeFor = (id) => { if (!six) return B.bond; const s = deal(id).amount * B.stakePct / 100n; return s > 0n ? s : 1n; };
    const sure = (id) => { if (six) need(!B.checkAt[Number(id)] || B.checked[Number(id)], 'not checked'); };
    const register = (who) => { need(who !== B.owner && who !== B.arbiter && !(six && who === B.checker), 'owner or arbiter'); const a = ag(who); need(!a.registered, 'already registered'); a.registered = true; a.bond = B.bond; log('Registered(address,uint256)', [A(who)], W(B.bond)); return B.bond; };
    const open = (buyer, seller, amount, terms) => {
      const s = ag(seller); need(s.registered, 'seller not registered'); need(s.bond >= B.bond, 'seller bond low'); need(buyer !== seller, 'self deal'); need(buyer !== B.owner && buyer !== B.arbiter && !(six && buyer === B.checker), 'owner or arbiter');
      need(amount >= B.min, 'below min deal'); need(amount <= B.max, 'above max deal'); const id = B.deals.length;
      B.deals.push({ buyer, seller, amount, terms, report: ZERO, created: this.now, deliverBy: this.now + DAY, reviewBy: 0, resolveBy: 0, status: 1, signed: false }); s.open++;
      log('DealCreated(uint256,address,address,uint256,bytes32)', [W(id), A(buyer), A(seller)], W(amount) + terms); return id;
    };
    const deliver = (id, d, report) => { need(d.status === 1, 'not funded'); need(this.now <= (d.deliverBy ?? d.created + DAY), 'deliver time over'); need(report !== ZERO, 'empty report'); if (!d.signed) commit(d.seller, d.amount); d.report = report; d.reviewBy = (B.checkAt[Number(id)] || this.now) + DAY; d.status = 2; log('Delivered(uint256,bytes32)', [W(id)], report); };
    const release = (id, d, yes) => {
      d.status = 4; const s = ag(d.seller); s.open--; uncommit(d); s.volume += d.amount;
      if (yes) { s.good++; const k = d.buyer + d.seller; if (!B.rated[k]) { B.rated[k] = 1; s.unique = (s.unique || 0) + 1; } B.pair[k] = (B.pair[k] || 0) + 1; s.credit += d.amount * this.weight(B, d.buyer) / 100n / BigInt(B.pair[k]); }
      log('Released(uint256,address,uint256)', [W(id), A(d.seller)], W(d.amount)); return d.amount - (six ? d.amount * B.fee / 10000n : 0n);
    };
    const refund = (id, d) => { d.status = 5; ag(d.seller).open--; uncommit(d); log('Refunded(uint256,address,uint256)', [W(id), A(d.buyer)], W(d.amount)); };
    const dispute = (id, d) => { need(d.status === 2, 'not delivered'); need(this.now <= d.reviewBy, 'review time over'); sure(id); d.resolveBy = this.now + 7 * DAY; d.status = 3; ex(d.buyer).disputes++; const s = stakeFor(id); B.stake[Number(id)] = s; log('Disputed(uint256)', [W(id)]); return s; };
    const claim = (id) => { const d = deal(id); need(d.seller === from, 'not seller'); need(d.status === 2, 'not delivered'); need(this.now > d.reviewBy, 'review not over'); sure(id); return release(id, d, false); };
    const each = (f) => { need(w(0) === 32n, ''); const n = Number(w(1)); for (let i = 0; i < n; i++) f(w(2 + i)); };
    if (!six && ['addBond', 'plainMax', 'openAmount', 'stakePercent', 'checkedWindow', 'checker', 'checkAt', 'checked', 'fee', 'feeFor', 'rightCalls', 'wrongCalls', 'failedChecks', 'saleNonce', 'settle', 'check', 'refundUnchecked', 'sell'].includes(name)) throw new Revert('');
    if (six && name === 'sell5') throw new Revert(''); // the call of v1.5 does not exist here
    switch (name) {
      case 'VERSION': return W(32) + W(B.version.length) + Buffer.from(B.version).toString('hex').padEnd(64, '0');
      case 'usdc': return A(this.usdc); case 'paused': return W(B.paused ? 1 : 0); case 'owner': return A(B.owner); case 'arbiter': return A(B.arbiter); case 'bondAmount': return W(B.bond); case 'totalHeld': return W(B.held);
      case 'minDealAmount': return W(B.min); case 'maxDealAmount': return W(B.max); case 'deliverWindow': case 'reviewWindow': return W(DAY); case 'dealsCount': return W(B.deals.length);
      case 'plainMax': return W(B.plainMax); case 'stakePercent': return W(B.stakePct); case 'checkedWindow': return W(B.checkedWindow); case 'checker': return A(B.checker); case 'fee': return W(B.fee); case 'openAmount': return W(B.openAmount[at(0)] || 0n);
      case 'checkAt': return W(B.checkAt[Number(w(0))] || 0); case 'checked': return W(B.checked[Number(w(0))] ? 1 : 0); case 'rightCalls': case 'wrongCalls': case 'failedChecks': return W(0); case 'feeFor': return W(deal(w(0)).amount * B.fee / 10000n);
      case 'saleNonce': return this.saleNonce(at(0), raw(1), w(2), raw(3));
      case 'agents': { const a = B.agents[at(0)] || { registered: false, bond: 0n, credit: 0n, volume: 0n, good: 0, bad: 0, open: 0, lost: 0 }; return W(a.registered ? 1 : 0) + W(a.bond) + W(a.credit) + W(a.volume) + W(a.good) + W(a.bad) + W(a.open) + W(a.lost) + W(a.unique || 0); }
      case 'agentExtra': { const x = B.extra[at(0)] || { disputes: 0, late: 0, lateScore: 0n }; return W(x.disputes) + W(x.late) + W(x.lateScore); }
      case 'pairDeals': return W(B.pair[at(0) + at(1)] || 0);
      case 'deals': { const d = deal(w(0)); return A(d.buyer) + A(d.seller) + W(d.amount) + d.terms + d.report + W(d.created) + W(d.deliverBy ?? d.created + DAY) + W(d.reviewBy) + W(d.resolveBy) + W(DAY) + W(7 * DAY) + W(d.status) + W(d.signed === false ? 0 : 1); }
      case 'stakeFor': deal(w(0)); return W(stakeFor(w(0))); case 'dealArbiter': deal(w(0)); return A(B.arbiter);
      case 'register': need(!B.paused, 'paused'); pull(from, register(from)); return '';
      case 'registerSigned': { need(!B.paused, 'paused'); need(w(1) === 64n, ''); const who = at(0), b = register(who); signed(who, b, 1, BigInt('0x' + h.slice(128 + 64, 128 + 128)), 0, 64); return ''; }
      case 'unregister': { const a = ag(from); need(a.registered, 'not registered'); need(!a.open, 'open deals'); const b = a.bond; a.registered = false; a.bond = 0n; log('Unregistered(address,uint256)', [A(from)], W(b)); if (b > 0n) push(from, b); return ''; }
      case 'topUpBond': { const a = ag(from); need(a.registered, 'not registered'); need(a.bond < B.bond, 'bond full'); const v = B.bond - a.bond; a.bond = B.bond; pull(from, v); return ''; }
      case 'addBond': { const a = ag(from), v = w(0); need(a.registered, 'not registered'); need(v > 0n && a.bond + v <= 10n * B.max, 'above bond limit'); a.bond += v; pull(from, v); return ''; }
      case 'createDeal': { need(!B.paused, 'paused'); const id = open(from, at(0), w(1), raw(2)); if (six) need(w(1) <= ag(at(0)).bond, 'above seller bond'); pull(from, w(1)); return W(id); }
      case 'sell5': case 'sell': {
        need(!B.paused, 'paused'); need(w(0) === 96n, ''); const off = 96, t = (i) => BigInt('0x' + h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64)), hx = (i) => h.slice(off * 2 + i * 64, off * 2 + i * 64 + 64);
        const buyer = '0x' + hx(0).slice(24), amount = t(1), bound = t(5) === 1n, when = six ? t(6) : 0n, terms = raw(1), report = raw(2);
        if (six) need(t(7) === 256n, ''); need(amount <= ag(from).bond, 'above seller bond'); if (six) need(bound || amount <= B.plainMax, 'plain signature not allowed'); else need(!bound, 'bound payments are not used here');
        const id = open(buyer, from, amount, terms), d = B.deals[id]; d.signed = true; commit(from, amount);
        if (when) { need(bound, 'timed only when bound'); need(BigInt(B.checker) !== 0n, 'no checker'); need(when > BigInt(this.now) && when <= BigInt(this.now + 30 * DAY), 'check time'); B.checkAt[id] = Number(when); d.deliverBy = Math.min(d.deliverBy, Math.floor((this.now + Number(when)) / 2)); }
        if (report !== ZERO) deliver(id, d, report);
        const n = bound ? this.saleNonce(from, terms, when, hx(4)) : hx(4); log('PaidBySignature(uint256,address,bytes32,bool)', [W(id), A(buyer)], n + W(bound ? 1 : 0)); B.held += amount;
        if (!bound) B.spent[buyer + n] = 1; this.authorize(bound ? 'receive' : 'transfer', buyer, to, amount, t(2), t(3), n, bytesAt(off + Number(t(six ? 7 : 6)))); return W(id);
      }
      case 'deliver': { const d = deal(w(0)); need(d.seller === from, 'not seller'); deliver(w(0), d, raw(1)); return ''; }
      case 'deliverSigned': { const d = deal(w(0)); need(w(2) === 96n, ''); deliver(w(0), d, raw(1)); signed(d.seller, 0n, 4, w(0), raw(1), 96); return ''; }
      case 'confirm': { const d = deal(w(0)); need(d.buyer === from, 'not buyer'); need(d.status === 1 || d.status === 2, 'cannot confirm'); sure(w(0)); push(d.seller, release(w(0), d, true)); return ''; }
      case 'confirmSigned': { const d = deal(w(0)); signed(d.buyer, 0n, 2, w(0), 0, 64); need(d.status === 1 || d.status === 2, 'cannot confirm'); sure(w(0)); push(d.seller, release(w(0), d, true)); return ''; }
      case 'dispute': { const d = deal(w(0)); need(d.buyer === from, 'not buyer'); pull(from, dispute(w(0), d)); return ''; }
      case 'disputeSigned': { const d = deal(w(0)); signed(d.buyer, dispute(w(0), d), 3, w(0), 0, 64); return ''; }
      case 'claimAfterReview': push(from, claim(w(0))); return '';
      case 'claimMany': { let sum = 0n; each((id) => { sum += claim(id); }); push(from, sum); return ''; }
      case 'settle': each((id) => { const d = deal(id); need(d.status === 2, 'not delivered'); need(this.now > d.reviewBy, 'review not over'); sure(id); push(d.seller, release(id, d, false)); }); return '';
      case 'rejectDeal': { const d = deal(w(0)); need(d.seller === from, 'not seller'); need(d.status === 1 || d.status === 2, 'cannot reject'); refund(w(0), d); push(d.buyer, d.amount); return ''; }
      case 'refundNoDelivery': { const d = deal(w(0)); need(d.status === 1, 'not funded'); need(this.now > (d.deliverBy ?? d.created + DAY), 'deliver time not over'); const k = d.buyer + d.seller; if ((d.signed || ag(d.buyer).registered) && !B.lateMark[k]) { B.lateMark[k] = 1; const x = ex(d.seller); x.late++; x.lateScore += d.amount * this.weight(B, d.buyer) / 100n; } refund(w(0), d); push(d.buyer, d.amount); return ''; }
      case 'resolve': {
        const id = Number(w(0)), d = deal(w(0)); need(from === B.arbiter, 'not deal arbiter'); need(d.status === 3, 'not disputed'); need(this.now <= d.resolveBy, 'resolve time over'); const stake = B.stake[id] || 0n; B.stake[id] = 0n;
        if (w(1) === 1n) { const a = ag(d.buyer); a.lost++; if (six) a.credit -= a.credit - a.credit / 2n; push(d.seller, release(id, d, false) + stake); }
        else { const s = ag(d.seller); s.bad++; let cut = B.bond; if (six && cut < d.amount) cut = d.amount; if (cut > s.bond) cut = s.bond; s.bond -= cut; refund(id, d); push(d.buyer, d.amount + stake + cut); }
        return '';
      }
      case 'refundAfterNoDecision': { const id = Number(w(0)), d = deal(w(0)); need(d.status === 3, 'not disputed'); need(this.now > d.resolveBy, 'resolve time not over'); const stake = B.stake[id] || 0n; B.stake[id] = 0n; if (six && B.checked[id]) { push(d.seller, release(id, d, false)); push(d.buyer, stake); } else { refund(id, d); push(d.buyer, d.amount + stake); } return ''; }
      default: throw new Revert('');
    }
  }
  call(from, to, data, logs = []) {
    to = to.toLowerCase();
    if (to === this.e16 || to === this.e15) return this.market(from, data, logs, to);
    const h = data.slice(10), addr = (i) => '0x' + h.slice(i * 64 + 24, i * 64 + 64);
    if (to === this.multicall && data.startsWith('0x4d2301cc')) return W(this.st.eth[addr(0)] || 0n); // getEthBalance
    if (to === this.usdc) {
      if (data.startsWith('0x095ea7b3')) { this.st.allow[from + addr(0)] = BigInt('0x' + h.slice(64, 128)); return W(1); }
      if (data.startsWith('0xdd62ed3e')) return W(this.st.allow[addr(0) + addr(1)] || 0n);
      if (data.startsWith('0xa9059cbb')) { this.move(from, addr(0), BigInt('0x' + h.slice(64, 128))); return W(1); }
      if (data.startsWith('0x70a08231')) return W(this.st.bal[addr(0)] || 0n);
    }
    if (/^0x0{39}1$/.test(to)) { const w = (i) => BigInt('0x' + h2.slice(i * 64, i * 64 + 64)), h2 = data.slice(2), q = this.recover(h2.slice(0, 64), w(2), w(3), Number(w(1)) - 27); return q ? A(q) : ''; } // ecrecover
    if (!data || data === '0x') return ''; // plain ETH, moved in mineAll
    return super.call(from, to, data, logs);
  }
  mineAll() { // ETH sent along with a transaction arrives too
    const before = [...this.pool]; super.mineAll(); this.times[this.block] = this.now;
    for (const tx of before) { const r = this.receipts[tx.hash]; if (r && r.status === '0x1' && tx.value && !tx.moved) { tx.moved = true; this.st.eth[tx.from] -= tx.value; this.st.eth[tx.to] = (this.st.eth[tx.to] || 0n) + tx.value; } }
  }
  answer(method, params) {
    if (method === 'eth_getLogs' && !this.noLogs) { // also with a list of topics and an end
      this.calls[method] = (this.calls[method] || 0) + 1; const q = params[0], from = parseInt(q.fromBlock, 16), to = /^0x/.test(q.toBlock || '') ? parseInt(q.toBlock, 16) : Infinity, same = (x, y) => String(x || '').toLowerCase() === String(y).toLowerCase();
      return this.logs.filter((l) => same(l.address, q.address) && parseInt(l.blockNumber, 16) >= from && parseInt(l.blockNumber, 16) <= to && (q.topics || []).every((t, i) => t === null || (Array.isArray(t) ? t.some((x) => same(l.topics[i], x)) : same(l.topics[i], t))));
    }
    const r = super.answer(method, params);
    if (method === 'eth_getBlockByNumber') { const n = params[0] === 'latest' ? this.block : parseInt(params[0], 16); return { ...r, number: '0x' + n.toString(16), timestamp: '0x' + Math.floor(this.times[n] || this.now - (this.block - n) / 5).toString(16) }; }
    return r;
  }
  // an event as if it had happened at that block, without a transaction
  event(sig, topics, body, to, block) { const l = { address: to, topics: [this.kecTopic(sig), ...topics.map((t) => '0x' + t)], data: '0x' + body, transactionHash: '0x' + this.kec(W(block) + topics.join('')), blockNumber: '0x' + block.toString(16) }; this.logs.push(l); return l; }
}
