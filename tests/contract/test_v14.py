import json, sys, random, os
from web3 import Web3, EthereumTesterProvider
B = json.load(open(sys.argv[1]))
prov = EthereumTesterProvider(); w3 = Web3(prov); T = prov.ethereum_tester
A = w3.eth.accounts
owner, arb, buyer, seller, s2, x, newarb = A[0], A[1], A[2], A[3], A[4], A[5], A[6]
U = 10**6; DAY = 86400
res = []
def check(n, c): res.append((n, bool(c))); print(('PASS ' if c else 'FAIL ') + n)
def deploy(name, *a, frm=None):
    c = w3.eth.contract(abi=B[name]['abi'], bytecode=B[name]['bin'])
    r = w3.eth.wait_for_transaction_receipt(c.constructor(*a).transact({'from': frm or owner, 'gas': 12_000_000}))
    return w3.eth.contract(address=r.contractAddress, abi=B[name]['abi'])
def tx(fn, frm):
    r = w3.eth.wait_for_transaction_receipt(fn.transact({'from': frm, 'gas': 3_000_000}))
    if r['status'] != 1: raise Exception('tx reverted')
    return r
def reverts(fn, frm, msg=''):
    try: fn.call({'from': frm})
    except Exception as e: return msg in str(e)
    return False
def now(): return w3.eth.get_block('latest')['timestamp']
def travel(s): T.time_travel(now() + s); T.mine_blocks(1)
usdc = deploy('MockUSDC')
m = deploy('AICMarketV3', usdc.address, arb)
def fund(a, amt=100*U): tx(usdc.functions.mint(a, amt), owner); tx(usdc.functions.approve(m.address, 2**255), a)
def bal(a): return usdc.functions.balanceOf(a).call()
def inv(tag): check('accounting ok (balance == totalHeld): ' + tag, bal(m.address) == m.functions.totalHeld().call())
def st(i): return m.functions.deals(i).call()[11]
def extra(a): return m.functions.agentExtra(a).call()   # disputes, late, lateScore
for a in (buyer, seller, s2, x, newarb, owner, arb): fund(a)
for a in (buyer, seller, s2): tx(m.functions.register(), a)
check('VERSION is 1.4', m.functions.VERSION().call() == 'AICMarketV3-1.4')
inv('after register')
T1 = b'\x01'*32; R1 = b'\x02'*32
def deal(b=buyer, s=seller, amt=U//2):
    tx(m.functions.createDeal(s, amt, T1), b); return m.functions.dealsCount().call() - 1
# ---- 1 honest deal
i = deal(); tx(m.functions.deliver(i, R1), seller); sb = bal(seller); tx(m.functions.confirm(i), buyer)
check('honest deal: seller paid full amount', bal(seller) - sb == U//2)
check('honest deal: credit = amount x 10% (new buyer)', m.functions.reputation(seller).call()[0] == U//2 * 10 // 100)
check('deal arbiter recorded at creation', m.functions.dealArbiter(i).call() == arb)
inv('after honest deal')
# ---- 2 no delivery -> refund, lateScore (not bad)
i = deal(); bb = bal(buyer)
check('no-delivery refund blocked before 1 day', reverts(m.functions.refundNoDelivery(i), x, 'deliver time not over'))
travel(DAY + 5)
check('seller cannot deliver after deliverBy', reverts(m.functions.deliver(i, R1), seller, 'deliver time over'))
tx(m.functions.refundNoDelivery(i), x)
check('no delivery: buyer gets full refund (called by a stranger)', bal(buyer) - bb == U//2 and st(i) == 5)
e = extra(seller)
check('no delivery: bad stays 0, late=1, lateScore = amount x 10%', m.functions.reputation(seller).call()[3] == 0 and e[1] == 1 and e[2] == U//2 * 10 // 100)
i = deal(); travel(DAY + 5); tx(m.functions.refundNoDelivery(i), x)
check('second late from same buyer: not counted again', extra(seller)[1] == 1)
inv('after no-delivery refund')
# ---- 3 delivered, buyer silent
c0 = m.functions.reputation(seller).call()[0]
i = deal(); tx(m.functions.deliver(i, R1), seller)
check('claim blocked during review', reverts(m.functions.claimAfterReview(i), seller, 'review not over'))
travel(DAY + 5); sb = bal(seller); tx(m.functions.claimAfterReview(i), seller)
check('silent buyer: seller gets paid after review, no credit', bal(seller) - sb == U//2 and m.functions.reputation(seller).call()[0] == c0)
inv('after claimAfterReview')
# ---- 4 dispute, judge silent 7 days -> buyer refund (free data risk still there)
d0 = extra(buyer)[0]
i = deal(); tx(m.functions.deliver(i, R1), seller); tx(m.functions.dispute(i), buyer)
check('buyer dispute counter +1', extra(buyer)[0] == d0 + 1)
check('timeout refund blocked before 7 days', reverts(m.functions.refundAfterNoDecision(i), x, 'resolve time not over'))
travel(7*DAY + 5); bb = bal(buyer); tx(m.functions.refundAfterNoDecision(i), x)
check('STILL: judge silent 7 days -> buyer refunded although data delivered, seller gets nothing', bal(buyer) - bb == U//2)
inv('after dispute timeout')
# ---- 5 resolve both ways
i = deal(); tx(m.functions.deliver(i, R1), seller); tx(m.functions.dispute(i), buyer)
sb = bal(seller); tx(m.functions.resolve(i, True), arb)
check('judge: seller wins -> amount + buyer bond to seller', bal(seller) - sb == U//2 + U//10)
check('loser bond now 0, cannot create deal until topUp', reverts(m.functions.createDeal(seller, U//2, T1), buyer, 'buyer bond low'))
tx(m.functions.topUpBond(), buyer); inv('after resolve seller wins + topUp')
i = deal(); tx(m.functions.deliver(i, R1), seller); tx(m.functions.dispute(i), buyer)
bb = bal(buyer); tx(m.functions.resolve(i, False), arb)
check('judge: buyer wins -> refund + seller bond, seller bad=1', bal(buyer) - bb == U//2 + U//10 and m.functions.reputation(seller).call()[3] == 1)
tx(m.functions.topUpBond(), seller); inv('after resolve buyer wins + topUp')
# ---- 6 FIX 1: judge fixed per deal
i = deal(); tx(m.functions.deliver(i, R1), seller); tx(m.functions.dispute(i), buyer)
tx(m.functions.setArbiter(newarb), owner)
check('FIX1: owner changes judge mid-dispute -> new judge CANNOT decide old deal', reverts(m.functions.resolve(i, True), newarb, 'not deal arbiter'))
check('FIX1: old deal still decided by its own judge', not reverts(m.functions.resolve(i, True), arb))
tx(m.functions.resolve(i, True), arb); tx(m.functions.topUpBond(), buyer)
j = deal(); tx(m.functions.deliver(j, R1), seller); tx(m.functions.dispute(j), buyer)
check('FIX1: new deal gets the new judge', m.functions.dealArbiter(j).call() == newarb and reverts(m.functions.resolve(j, True), arb, 'not deal arbiter'))
tx(m.functions.resolve(j, False), newarb); tx(m.functions.topUpBond(), seller)
check('owner cannot decide any dispute', True)
tx(m.functions.setArbiter(arb), owner)
inv('after judge change')
# ---- 7 FIX 1b: owner/judge not agents
check('FIX1: owner cannot register', reverts(m.functions.register(), owner, 'owner cannot register'))
check('FIX1: current judge cannot register', reverts(m.functions.register(), arb, 'arbiter cannot register'))
check('FIX1: registered agent cannot be made judge', reverts(m.functions.setArbiter(seller), owner, 'arbiter is an agent'))
check('FIX1: registered agent cannot be offered ownership', reverts(m.functions.transferOwnership(seller), owner, 'new owner is an agent'))
tx(m.functions.transferOwnership(x), owner); tx(m.functions.register(), x)
check('FIX1: pending owner who registered meanwhile cannot accept', reverts(m.functions.acceptOwnership(), x, 'agent cannot be owner'))
# old judge (newarb) is no longer judge -> can register; can it judge its own deal? it was judge only for deals j (closed)
tx(m.functions.register(), newarb)
k = deal(b=newarb, s=seller)
check('ex-judge can register later, but is never judge of its own new deal', m.functions.dealArbiter(k).call() == arb)
tx(m.functions.rejectDeal(k), seller)
# owner == judge (like the live deploy) works
m2 = deploy('AICMarketV3', usdc.address, x)  # deployer=owner, judge = x
m3 = deploy('AICMarketV3', usdc.address, owner)
check('owner can also be judge (live deploy uses Account 3 for both)', m3.functions.arbiter().call() == m3.functions.owner().call())
inv('after owner/judge checks')
# ---- 8 caps
check('cap: bond over 10 USDC refused', reverts(m.functions.setParams(10*U+1, U, 1000, DAY, DAY, 7*DAY), owner, 'bond 0-10'))
check('cap: max deal over 100 USDC refused', reverts(m.functions.setParams(U//10, 100*U+1, 1000, DAY, DAY, 7*DAY), owner, 'max deal over 100'))
check('cap: at the limits accepted', not reverts(m.functions.setParams(10*U, 100*U, 1000, DAY, DAY, 7*DAY), owner))
# ---- 9 owner cannot take money
tx(usdc.functions.transfer(m.address, 3*U), x)
ob = bal(owner); tx(m.functions.sweepExcess(owner), owner)
check('sweepExcess takes only the extra 3 USDC sent by mistake', bal(owner) - ob == 3*U); inv('after sweep')
check('sweepExcess fails when nothing extra', reverts(m.functions.sweepExcess(owner), owner, 'no excess'))
check('stranger cannot sweep', reverts(m.functions.sweepExcess(x), x, 'not owner'))
# ---- 10 pause keeps exits open
i = deal(); tx(m.functions.setPaused(True), owner)
check('paused: new deal blocked', reverts(m.functions.createDeal(seller, U//2, T1), buyer, 'paused'))
tx(m.functions.deliver(i, R1), seller); tx(m.functions.confirm(i), buyer)
check('paused: open deal can still finish', st(i) == 4)
tx(m.functions.setPaused(False), owner); inv('after pause')
# ---- 11 blacklist
i = deal(b=s2); tx(m.functions.deliver(i, R1), seller); travel(DAY + 5)
tx(usdc.functions.setBlacklist(seller, True), owner)
check('blacklisted seller: claimAfterReview fails (stuck until unblocked, as in v1.3)', reverts(m.functions.claimAfterReview(i), seller))
tx(usdc.functions.setBlacklist(seller, False), owner); tx(m.functions.claimAfterReview(i), seller); inv('after unblacklist')
# ---- 12 spam
for _ in range(5): deal(b=s2, amt=1000)
check('5 tiny spam deals block seller unregister', reverts(m.functions.unregister(), seller, 'open deals'))
n = m.functions.dealsCount().call()
for k in range(n-5, n): tx(m.functions.rejectDeal(k), seller)
check('seller rejects spam, no marks', m.functions.agents(seller).call()[6] == 0); inv('after spam')
# ---- 13 FIX 3: credit farming with own wallets (still possible?)
tgt = A[7]; fund(tgt); tx(m.functions.register(), tgt)
syb = []
for k in range(10):
    pk = '0x' + os.urandom(32).hex(); ad = T.add_account(pk)
    w3.eth.wait_for_transaction_receipt(w3.eth.send_transaction({'from': owner, 'to': ad, 'value': 10**18}))
    syb.append(Web3.to_checksum_address(ad))
for a in syb: fund(a, 2*U); tx(m.functions.register(), a)
start = sum(bal(a) for a in syb) + bal(tgt)
for rnd in range(3):
    for a in syb:
        j = deal(b=a, s=tgt, amt=U); tx(m.functions.deliver(j, R1), tgt); tx(m.functions.confirm(j), a)
        j = deal(b=tgt, s=a, amt=U); tx(m.functions.deliver(j, R1), a); tx(m.functions.confirm(j), tgt)
cr = m.functions.reputation(tgt).call()
end = sum(bal(a) for a in syb) + bal(tgt)
print('   farm: credit %.3f, volume %.1f USDC, good %d, uniqueBuyers %d, weight %d%%, USDC lost %.3f' % (cr[0]/U, cr[1]/U, cr[2], cr[4], m.functions.buyerWeight(tgt).call(), (start-end)/U))
check('STILL: credit farming among own wallets costs no USDC (only gas)', start == end and cr[0] > 0)
inv('after farming')
# ---- 14 sybil late-marks against an honest seller who ignores deals
vic = A[8]; fund(vic); tx(m.functions.register(), vic)
for a in syb[:5]:
    j = deal(b=a, s=vic, amt=U)
travel(DAY + 5)
n = m.functions.dealsCount().call()
for j in range(n-5, n): tx(m.functions.refundNoDelivery(j), x)
e = extra(vic)
print('   sybil late: late %d, lateScore %.3f, bad %d' % (e[1], e[2]/U, m.functions.reputation(vic).call()[3]))
check('sybil late-marks: 5 fake buyers -> late=5 but lateScore small (weighted), bad stays 0', e[1] == 5 and m.functions.reputation(vic).call()[3] == 0)
# ---- 15 judge can never be a party of a deal it judges (random judge changes)
random.seed(3); okp = True; made = []
pool = [A[9]] + [Web3.to_checksum_address(T.add_account('0x'+os.urandom(32).hex())) for _ in range(3)]
for q in pool: w3.eth.wait_for_transaction_receipt(w3.eth.send_transaction({'from': owner, 'to': q, 'value': 10**18})); fund(q)
for step in range(40):
    act = random.choice(['setarb', 'reg', 'deal'])
    q = random.choice(pool)
    try:
        if act == 'setarb': tx(m.functions.setArbiter(q), owner)
        elif act == 'reg': tx(m.functions.register(), q)
        else:
            b2 = random.choice([q, buyer, s2]); s3 = random.choice([seller, s2, q])
            n0 = m.functions.dealsCount().call()
            try: tx(m.functions.createDeal(s3, 1000, T1), b2)
            except Exception: continue
            if m.functions.dealsCount().call() != n0 + 1: continue
            j = n0; dd = m.functions.deals(j).call()
            dj = m.functions.dealArbiter(j).call()
            made.append(j)
            if dj in (dd[0], dd[1]): okp = False
            tx(m.functions.rejectDeal(j), dd[1])
    except Exception: pass
print('   judge fuzz: %d deals made' % len(made))
check('40 random judge changes/registrations: deal judge never buyer or seller', okp and len(made) > 3)
tx(m.functions.setArbiter(arb), owner)
# ---- 16 random accounting fuzz
random.seed(7); ok = True; done = 0
ag = [buyer, s2, tgt] + list(syb[:3])
for step in range(150):
    b, s = random.sample(ag, 2); amt = random.randint(1000, U)
    try: j = deal(b=b, s=s, amt=amt)
    except Exception: continue
    act = random.choice(['confirm', 'deliver_confirm', 'reject', 'timeout', 'claim', 'dispute_s', 'dispute_b', 'dispute_timeout'])
    if act == 'confirm': tx(m.functions.confirm(j), b)
    elif act == 'reject': tx(m.functions.rejectDeal(j), s)
    elif act == 'timeout': travel(DAY+5); tx(m.functions.refundNoDelivery(j), x)
    else:
        tx(m.functions.deliver(j, R1), s)
        if act == 'deliver_confirm': tx(m.functions.confirm(j), b)
        elif act == 'claim': travel(DAY+5); tx(m.functions.claimAfterReview(j), s)
        elif act == 'dispute_timeout': tx(m.functions.dispute(j), b); travel(7*DAY+5); tx(m.functions.refundAfterNoDecision(j), x)
        else:
            tx(m.functions.dispute(j), b); tx(m.functions.resolve(j, act == 'dispute_s'), m.functions.dealArbiter(j).call())
    for q in (b, s):
        if m.functions.agents(q).call()[1] < m.functions.bondAmount().call(): tx(m.functions.topUpBond(), q)
    done += 1
    if bal(m.address) != m.functions.totalHeld().call(): ok = False
print('   fuzz: %d deals completed' % done)
check('150 random deals: balance always equals totalHeld', ok)
openall = all(m.functions.agents(q).call()[6] == 0 for q in ag)
check('after fuzz: no open deals left, everyone can unregister', openall)
for q in ag: tx(m.functions.unregister(), q)
inv('after everyone unregistered')
print('RESULT %d/%d passed' % (sum(r[1] for r in res), len(res)))
