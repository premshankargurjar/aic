// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
// Tests for contracts/AICMarketV3_5.sol. In Remix: put both files into one folder, compile this one (0.8.34, cancun,
// optimizer 200). In the Remix VM (cancun) deploy Factory, then TestsA(factory) and TestsB(factory). Call run(1) to run(3)
// on TestsA, run(4) to run(6) on TestsB, then run(7), run(8), ... for random orders. report() must show no names.
import "./AICMarketV3_5.sol";

contract USDCMock {
    struct A { address f; address to; uint256 v; uint256 a; uint256 b; bytes32 n; }
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => mapping(bytes32 => bool)) public authorizationState;
    uint256 public t = 1000;
    function setT(uint256 x) external { t = x; }
    function mint(address a, uint256 v) external { balanceOf[a] += v; }
    function approve(address a, uint256 v) external returns (bool) { allowance[msg.sender][a] = v; return true; }
    function transfer(address to, uint256 v) external returns (bool) { _move(msg.sender, to, v); return true; }
    function transferFrom(address f, address to, uint256 v) external returns (bool) {
        require(allowance[f][msg.sender] >= v, "allowance");
        allowance[f][msg.sender] -= v;
        _move(f, to, v);
        return true;
    }
    function transferWithAuthorization(address f, address to, uint256 v, uint256 a, uint256 b, bytes32 n, bytes calldata sig) external {
        _auth(false, A(f, to, v, a, b, n), sig);
    }
    function receiveWithAuthorization(address f, address to, uint256 v, uint256 a, uint256 b, bytes32 n, bytes calldata sig) external {
        require(to == msg.sender, "caller must be the payee");
        _auth(true, A(f, to, v, a, b, n), sig);
    }
    function digest(bool rec, A memory x) public view returns (bytes32) {
        bytes32 dom = keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256("USD Coin"), keccak256("2"), block.chainid, address(this)));
        bytes32 k = rec
            ? keccak256("ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)")
            : keccak256("TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)");
        return keccak256(abi.encodePacked(hex"1901", dom, keccak256(abi.encode(k, x.f, x.to, x.v, x.a, x.b, x.n))));
    }
    function _auth(bool rec, A memory x, bytes calldata sig) internal {
        require(t > x.a, "not yet valid");
        require(t < x.b, "expired");
        require(!authorizationState[x.f][x.n], "used");
        require(sig.length == 65, "bad length");
        require(ecrecover(digest(rec, x), uint8(sig[64]), bytes32(sig[0:32]), bytes32(sig[32:64])) == x.f, "invalid signature");
        authorizationState[x.f][x.n] = true;
        _move(x.f, x.to, x.v);
    }
    function _move(address f, address to, uint256 v) internal {
        require(balanceOf[f] >= v, "balance");
        balanceOf[f] -= v;
        balanceOf[to] += v;
    }
}

contract MarketT is AICMarketV3 {
    uint256 public t = 1_000_000;
    constructor(address u, address a, address o) AICMarketV3(u, a) { owner = o; }
    function setT(uint256 x) external { t = x; }
    function _now() internal view override returns (uint256) { return t; }
}

contract Actor {
    function go(address to, bytes calldata data) external returns (bool k, bytes memory r) { (k, r) = to.call(data); }
}

// Keeps the big contracts out of the test contracts, which would be too large otherwise
contract Factory {
    function usdc() external returns (USDCMock) { return new USDCMock(); }
    function market(address u, address a) external returns (MarketT) { return new MarketT(u, a, msg.sender); }
}

abstract contract Base {
    Factory immutable fac;
    constructor(Factory x) { fac = x; }
    function go(uint256 k) internal virtual;
    USDCMock u;
    MarketT m;
    Actor s;  // seller
    Actor s2; // another seller
    Actor b;  // buyer with own gas, never registered
    Actor j;  // judge
    uint256 public passed;
    string public failed;
    uint256 rnd;
    bytes32 constant T = keccak256("terms");
    bytes32 constant R = keccak256("report");
    uint256 constant N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
    uint256 constant GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798;

    function report() external view returns (uint256, string memory) { return (passed, failed); }

    function run(uint256 k) external {
        u = fac.usdc();
        s = new Actor(); s2 = new Actor(); b = new Actor(); j = new Actor();
        m = fac.market(address(u), address(j)); // the owner is this contract
        _join(s); _join(s2);
        u.mint(address(b), 10e6); _ap(b, 10e6);
        for (uint256 d = 1; d < 4; d++) u.mint(who(d), 1e6); // guests: only USDC and a key
        go(k);
        inv("end");
    }

    // ---- tools
    function ok(bool c, string memory n) internal { if (c) passed++; else failed = string.concat(failed, " | ", n); }
    function want(string memory got, string memory exp, string memory n) internal { ok(keccak256(bytes(got)) == keccak256(bytes(exp)), string.concat(n, " -> ", got)); }
    function inv(string memory n) internal { ok(u.balanceOf(address(m)) == m.totalHeld(), string.concat("held ", n)); }
    function bal(address a) internal view returns (uint256) { return u.balanceOf(a); }
    function _ap(Actor a, uint256 v) internal { a.go(address(u), abi.encodeWithSelector(u.approve.selector, address(m), v)); }
    function _join(Actor a) internal { u.mint(address(a), 1e6); _ap(a, 1e6); want(call(a, abi.encodeWithSelector(m.register.selector)), "", "join"); }
    function call(Actor a, bytes memory data) internal returns (string memory) {
        (bool k, bytes memory r) = a.go(address(m), data);
        if (k) return "";
        if (r.length < 68) return "?";
        bytes memory c = new bytes(r.length - 4);
        for (uint256 i; i < c.length; i++) c[i] = r[i + 4];
        return abi.decode(c, (string));
    }
    function dw(uint256 id, uint256 i) internal view returns (uint256 x) { // word i of deals(id)
        (, bytes memory r) = address(m).staticcall(abi.encodeWithSelector(m.deals.selector, id));
        assembly { x := mload(add(add(r, 32), mul(i, 32))) }
    }
    function aw(address a, uint256 i) internal view returns (uint256 x) { // word i of agents(a)
        (, bytes memory r) = address(m).staticcall(abi.encodeWithSelector(m.agents.selector, a));
        assembly { x := mload(add(add(r, 32), mul(i, 32))) }
    }
    function st(uint256 id) internal view returns (uint256) { return dw(id, 11); }
    // ECDSA with k = 1: fine for tests, never for real keys
    function sign(uint256 d, bytes32 h) internal pure returns (bytes memory) {
        uint256 x = addmod(uint256(h), mulmod(GX, d, N), N);
        uint8 v = 27;
        if (x > N / 2) { x = N - x; v = 28; }
        return abi.encodePacked(bytes32(GX), bytes32(x), v);
    }
    function who(uint256 d) internal pure returns (address) {
        bytes32 h = keccak256("who");
        uint256 x = addmod(uint256(h), mulmod(GX, d, N), N);
        return ecrecover(h, 27, bytes32(GX), bytes32(x));
    }
    function pay(uint256 d, uint256 v, bytes32 n, address seller, bool bound) internal view returns (AICMarketV3.Payment memory p) {
        p.buyer = who(d); p.amount = v; p.validBefore = 2000; p.nonce = n; p.bound = bound;
        if (bound) n = m.saleNonce(seller, T, n);
        USDCMock.A memory a = USDCMock.A(p.buyer, address(m), v, 0, 2000, n);
        p.signature = sign(d, u.digest(bound, a));
    }
    function yes(uint256 d, uint256 v, uint8 act, uint256 id, bytes32 data) internal view returns (AICMarketV3.Signed memory q) {
        q.validBefore = 2000;
        bytes32 n = m.nonceFor(act, id, data);
        USDCMock.A memory a = USDCMock.A(who(d), address(m), v, 0, 2000, n);
        q.signature = sign(d, u.digest(true, a));
    }
    function buy(Actor seller, uint256 v) internal returns (uint256) {
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(seller), v, T)), "", "buy");
        return m.dealsCount() - 1;
    }
    function sell(Actor a, AICMarketV3.Payment memory p, bytes32 terms, bytes32 rep) internal returns (string memory) {
        return call(a, abi.encodeWithSelector(m.sell.selector, p, terms, rep));
    }
    function dlv(Actor a, uint256 id) internal returns (string memory) { return call(a, abi.encodeWithSelector(m.deliver.selector, id, R)); }
    function on(Actor a, bytes4 f, uint256 id) internal returns (string memory) { return call(a, abi.encodeWithSelector(f, id)); }
    function rule(Actor a, uint256 id, bool sellerWins) internal returns (string memory) { return call(a, abi.encodeWithSelector(m.resolve.selector, id, sellerWins)); }
}

contract TestsA is Base {
    constructor(Factory x) Base(x) {}
    function go(uint256 k) internal override { if (k == 1) t1(); else if (k == 2) t2(); else t3(); }

    uint256 public gasSell;
    function sale() external { // after run(3), in an own transaction: what a sale costs
        AICMarketV3.Payment memory p = pay(3, 5000, bytes32(gasleft()), address(s), false);
        uint256 g = gasleft();
        string memory e = sell(s, p, T, R);
        gasSell = g - gasleft();
        want(e, "", "sale");
    }

    // ---- 1: a buyer without registration and without bond, with own gas
    function t1() internal {
        uint256 x = bal(address(b));
        uint256 y = bal(address(s));
        uint256 id = buy(s, 5000);
        ok(bal(address(b)) == x - 5000 && st(id) == 1 && aw(address(b), 0) == 0, "money locked, buyer not registered");
        ok(dw(id, 0) == uint160(address(b)) && dw(id, 1) == uint160(address(s)) && dw(id, 2) == 5000 && dw(id, 3) == uint256(T) && dw(id, 9) == 1 days && dw(id, 10) == 7 days && dw(id, 12) == 0, "words of deals() as in v1.4");
        want(dlv(s2, id), "not seller", "deliver by a stranger");
        want(dlv(s, id), "", "deliver");
        ok(st(id) == 2 && dw(id, 4) == uint256(R) && dw(id, 7) == m.t() + 1 days, "delivered");
        want(dlv(s, id), "not funded", "deliver twice");
        want(on(s, m.claimAfterReview.selector, id), "review not over", "claim too early");
        want(on(s, m.confirm.selector, id), "not buyer", "confirm by the seller");
        want(on(b, m.confirm.selector, id), "", "confirm");
        ok(bal(address(s)) == y + 5000 && st(id) == 4 && aw(address(s), 2) == 500 && aw(address(s), 4) == 1, "paid, credit as in v1.4");
        want(on(b, m.confirm.selector, id), "cannot confirm", "confirm twice");
        want(on(s, m.rejectDeal.selector, id), "cannot reject", "reject after the end");
        want(on(b, m.dispute.selector, id), "not delivered", "dispute after the end");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(b), 5000, T)), "seller not registered", "unknown seller");
        want(call(s, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "self deal", "self deal");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s), 999, T)), "below min deal", "too small");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s), 1000001, T)), "above max deal", "too large");
        id = buy(s, 7000);
        want(on(s, m.unregister.selector, 0), "open deals", "leave with an open deal");
        want(on(s, m.rejectDeal.selector, id), "", "reject");
        ok(st(id) == 5 && bal(address(b)) == x - 5000, "rejected: money back");
        id = buy(s, 8000); dlv(s, id);
        want(on(s2, m.rejectDeal.selector, id), "not seller", "reject by a stranger");
        want(on(s, m.rejectDeal.selector, id), "", "reject after delivery");
        ok(st(id) == 5 && bal(address(b)) == x - 5000 && aw(address(s), 5) == 0 && aw(address(s), 6) == 0, "own mistake: money back, no mark");
        want(on(s, m.unregister.selector, 0), "", "leave");
        ok(bal(address(s)) == y + 5000 + 100000, "bond back");
    }

    // ---- 2: the stake of a complaint
    function t2() internal {
        uint256 id = buy(s, 5000);
        want(on(b, m.dispute.selector, id), "not delivered", "dispute before delivery");
        dlv(s, id);
        _ap(b, 99999);
        want(on(b, m.dispute.selector, id), "allowance", "no stake, no complaint");
        _ap(b, 10e6);
        uint256 x = bal(address(b));
        want(on(s2, m.dispute.selector, id), "not buyer", "dispute by a stranger");
        want(on(b, m.dispute.selector, id), "", "dispute");
        ok(bal(address(b)) == x - 100000 && m.stakeOf(id) == 100000 && st(id) == 3, "stake taken");
        inv("disputed");
        want(rule(s, id, true), "not deal arbiter", "the seller is not the judge");
        want(on(s, m.rejectDeal.selector, id), "cannot reject", "no way out for the seller after the complaint");
        uint256 y = bal(address(s));
        want(rule(j, id, true), "", "seller wins");
        ok(bal(address(s)) == y + 105000 && aw(address(s), 1) == 100000 && aw(address(b), 7) == 1 && aw(address(s), 5) == 0 && m.stakeOf(id) == 0, "false complaint: the stake goes to the seller");
        want(rule(j, id, false), "not disputed", "a second ruling");
        inv("seller won");

        id = buy(s, 5000); dlv(s, id); on(b, m.dispute.selector, id);
        x = bal(address(b));
        want(rule(j, id, false), "", "buyer wins");
        ok(bal(address(b)) == x + 205000 && aw(address(s), 1) == 0 && aw(address(s), 5) == 1 && st(id) == 5, "right complaint: money, stake and the bond of the seller");
        inv("buyer won");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "seller bond low", "no new deals without a bond");
        want(sell(s, pay(1, 5000, "n", address(s), false), T, R), "above seller bond", "no new sales without a bond");
        want(on(s, m.topUpBond.selector, 0), "", "top up");

        // two complaints at once: each has its own stake
        id = buy(s, 5000); uint256 id2 = buy(s, 6000); dlv(s, id); dlv(s, id2);
        on(b, m.dispute.selector, id); on(b, m.dispute.selector, id2);
        y = bal(address(s)); x = bal(address(b));
        rule(j, id, true); rule(j, id2, true);
        ok(bal(address(s)) == y + 211000, "two false complaints cost two stakes");
        inv("two");

        id = buy(s, 5000); dlv(s, id); on(b, m.dispute.selector, id);
        x = bal(address(b));
        want(on(b, m.refundAfterNoDecision.selector, id), "resolve time not over", "too early");
        m.setT(m.t() + 7 days + 1);
        want(rule(j, id, true), "resolve time over", "judge too late");
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "no decision");
        ok(bal(address(b)) == x + 105000 && aw(address(s), 1) == 100000, "no decision: money and stake back, no bond lost");
    }

    // ---- 3: sell() with the signature of a guest who has only USDC
    function t3() internal {
        address g = who(1);
        ok(g == 0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf, "test key 1");
        AICMarketV3.Payment memory p = pay(1, 5000, "n1", address(s), false);
        want(sell(s, p, T, R), "", "plain x402 sale");
        ok(bal(g) == 995000 && st(0) == 2 && dw(0, 0) == uint160(g) && dw(0, 3) == uint256(T) && dw(0, 4) == uint256(R) && dw(0, 12) == 1, "the money waits, the answer is on record");
        inv("sold");
        want(sell(s, p, T, R), "used", "the same signature again");
        want(sell(s2, p, T, R), "used", "the same signature by another seller");
        p = pay(1, 5000, "n2", address(s), false);
        p.amount = 6000; want(sell(s, p, T, R), "invalid signature", "another amount"); p.amount = 5000;
        p.buyer = who(2); want(sell(s, p, T, R), "invalid signature", "another payer"); p.buyer = g;
        p.nonce = "n3"; want(sell(s, p, T, R), "invalid signature", "another nonce"); p.nonce = "n2";
        p.bound = true; want(sell(s, p, T, R), "invalid signature", "plain signature called bound"); p.bound = false;
        want(sell(b, p, T, R), "above seller bond", "not a seller");
        want(sell(s, pay(1, 100001, "big", address(s), false), T, R), "above seller bond", "larger than the bond");
        u.setT(3000); want(sell(s, p, T, R), "expired", "expired"); u.setT(1000);
        m.setPaused(true); want(sell(s, p, T, R), "paused", "paused"); m.setPaused(false);
        ok(m.dealsCount() == 1 && bal(g) == 995000, "nothing happened in all these tries");
        inv("tries");

        p = pay(1, 5000, "b1", address(s), true);
        want(sell(s2, p, T, R), "invalid signature", "bound: another seller cannot use it");
        want(sell(s, p, R, R), "invalid signature", "bound: other terms cannot be used");
        want(sell(s, p, T, 0), "", "bound sale, delivery later");
        ok(st(1) == 1, "funded");
        want(sell(s, p, T, 0), "used", "bound: only once");
        want(dlv(s, 1), "", "delivered later");

        want(sell(s, pay(2, 9000, "k", address(s), false), T, R), "", "second guest");
        t3b();
        // somebody sends a plain signature straight to USDC: no deal, and the owner can only give it back
        p = pay(2, 4000, "stray", address(s), false);
        u.transferWithAuthorization(p.buyer, address(m), 4000, 0, 2000, "stray", p.signature);
        want(sell(s, p, T, R), "used", "stray payment");
        ok(bal(address(m)) == m.totalHeld() + 4000, "stray money is not mixed with the rest");
        m.sweepExcess(p.buyer);
        ok(bal(p.buyer) == 1e6 - 9000, "and goes back");
    }
    function t3b() internal {
        uint256[] memory ids = new uint256[](3); ids[2] = 2; // 0, 0, 2
        bytes memory c = abi.encodeWithSelector(m.claimMany.selector, ids);
        want(call(s, c), "review not over", "claimMany too early");
        m.setT(m.t() + 1 days + 1);
        want(call(s, c), "not delivered", "the same deal twice in one claim");
        ids[1] = 1;
        c = abi.encodeWithSelector(m.claimMany.selector, ids);
        want(call(s2, c), "not seller", "claimMany by another seller");
        uint256 y = bal(address(s));
        want(call(s, c), "", "claimMany");
        ok(bal(address(s)) == y + 19000 && aw(address(s), 2) == 0 && aw(address(s), 6) == 0, "paid for silence, no credit for silence");
        want(call(s, c), "not delivered", "claimMany twice");
    }

}

contract TestsB is Base {
    constructor(Factory x) Base(x) {}
    function go(uint256 k) internal override { if (k == 4) t4(); else if (k == 5) t5(); else if (k == 6) t6(); else { rnd = k; t7(); } }

    // ---- 4: everything by signature, no gas for the agents (the calls are sent by a stranger, s2)
    function cs(uint256 id, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.confirmSigned.selector, id, q)); }
    function ds(uint256 id, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.disputeSigned.selector, id, q)); }
    function js(address a, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.registerSigned.selector, a, q)); }
    function vs(uint256 id, bytes32 rep, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.deliverSigned.selector, id, rep, q)); }
    function t4() internal {
        address g = who(1);
        sell(s, pay(1, 5000, "a", address(s), false), T, R); // deal 0
        sell(s, pay(1, 5000, "b", address(s), false), T, R); // deal 1
        want(cs(0, yes(2, 0, 2, 0, 0)), "invalid signature", "confirm by somebody else");
        want(cs(1, yes(1, 0, 2, 0, 0)), "invalid signature", "a yes for deal 0 is no yes for deal 1");
        want(ds(0, yes(1, 0, 2, 0, 0)), "invalid signature", "a yes is no complaint");
        uint256 y = bal(address(s));
        want(cs(0, yes(1, 0, 2, 0, 0)), "", "confirmSigned");
        ok(st(0) == 4 && bal(address(s)) == y + 5000 && aw(address(s), 2) == 500, "confirmed by signature");
        want(cs(0, yes(1, 0, 2, 0, 0)), "used", "confirmSigned twice");

        // the signature of a complaint cannot be turned into a purchase
        AICMarketV3.Signed memory q = yes(1, 100000, 3, 1, 0);
        AICMarketV3.Payment memory p;
        p.buyer = g; p.amount = 100000; p.validBefore = 2000; p.nonce = m.nonceFor(3, 1, 0); p.signature = q.signature;
        want(sell(s, p, T, R), "invalid signature", "complaint used as a purchase");
        p.bound = true;
        want(sell(s, p, T, R), "invalid signature", "complaint used as a bound purchase");
        uint256 x = bal(g);
        want(ds(1, q), "", "disputeSigned");
        ok(st(1) == 3 && bal(g) == x - 100000 && m.stakeOf(1) == 100000, "complaint by signature");
        want(ds(1, q), "not delivered", "disputeSigned twice");
        rule(j, 1, false);
        ok(bal(g) == x + 5000 + 100000, "the guest gets the money, the stake and the bond");
        inv("guest won");

        // a seller with only a key: join and deliver by signature
        address k = who(3);
        want(js(k, yes(2, 100000, 1, 2000, 0)), "invalid signature", "join with a wrong key");
        want(js(k, yes(3, 100000, 1, 2000, 0)), "", "registerSigned");
        ok(aw(k, 0) == 1 && aw(k, 1) == 100000 && bal(k) == 900000, "joined by signature");
        want(js(k, yes(3, 100000, 1, 2000, 0)), "already registered", "join twice");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, k, 5000, T)), "", "buy from the key");
        want(vs(2, T, yes(3, 0, 4, 2, R)), "invalid signature", "another report");
        want(vs(2, R, yes(1, 0, 4, 2, R)), "invalid signature", "deliver by somebody else");
        want(vs(2, R, yes(3, 0, 4, 2, R)), "", "deliverSigned");
        ok(st(2) == 2 && dw(2, 4) == uint256(R), "delivered by signature");
    }

    // ---- 5: judge, owner
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function t5() internal {
        u.mint(address(j), 1e6); _ap(j, 1e6);
        want(call(j, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "owner or arbiter", "the judge cannot buy");
        want(on(j, m.register.selector, 0), "owner or arbiter", "the judge cannot join");
        u.mint(address(this), 1e6); u.approve(address(m), 1e6);
        ok(!own(abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "the owner cannot buy");
        uint256 id = buy(s, 5000); dlv(s, id);
        Actor j2 = new Actor();
        m.setArbiter(address(1)); m.setArbiter(address(j2)); // two changes without a deal in between: the last one counts
        uint256 id2 = buy(s, 5000); dlv(s, id2);
        ok(m.dealArbiter(id) == address(j) && m.dealArbiter(id2) == address(j2), "each deal keeps its judge");
        on(b, m.dispute.selector, id); on(b, m.dispute.selector, id2);
        want(rule(j2, id, true), "not deal arbiter", "new judge, old deal");
        want(rule(j, id2, true), "not deal arbiter", "old judge, new deal");
        want(rule(j, id, true), "", "old judge, old deal");
        want(rule(j2, id2, false), "", "new judge, new deal");
        want(call(s, abi.encodeWithSelector(m.setArbiter.selector, address(s))), "not owner", "only the owner");
        want(call(s, abi.encodeWithSelector(m.sweepExcess.selector, address(s))), "not owner", "only the owner sweeps");
        ok(!own(abi.encodeWithSelector(m.setArbiter.selector, address(s2))), "a seller cannot become judge");
        ok(!own(abi.encodeWithSelector(m.sweepExcess.selector, address(this))), "the owner cannot take bonds or deals");
        ok(!own(abi.encodeWithSelector(m.setParams.selector, 10000001, 1000000, 1000, 1 days, 1 days, 7 days)), "bond limit for the owner");
        t5b(j2);
    }
    function t5b(Actor j2) internal {
        // a higher bond later: old deals keep the old stake, new ones get the new stake
        Actor s3 = new Actor(); _join(s3);
        uint256 id = buy(s2, 5000); dlv(s2, id);
        m.setParams(200000, 1000000, 1000, 1 days, 1 days, 7 days);
        want(on(b, m.dispute.selector, id), "", "dispute after a change");
        ok(m.stakeOf(id) == 100000 && m.stakeFor(id) == 100000 && m.stakeFor(m.dealsCount()) == 200000, "old deal, old stake");
        uint256 x = bal(address(b));
        want(rule(j2, id, false), "", "ruling after a change");
        ok(bal(address(b)) == x + 205000, "exact sums after a change");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s3), 5000, T)), "seller bond low", "the old bond is too low now");
        on(s3, m.topUpBond.selector, 0);
        id = buy(s3, 5000); dlv(s3, id); on(b, m.dispute.selector, id);
        ok(m.stakeOf(id) == 200000 && aw(address(s3), 1) == 200000, "new deal, new stake and bond");
        rule(j2, id, true);
    }

    // ---- 6: nobody delivers
    function t6() internal {
        uint256 x = bal(address(b));
        uint256 id = buy(s, 50000);
        want(on(s2, m.refundNoDelivery.selector, id), "deliver time not over", "refund too early");
        m.setT(m.t() + 1 days);
        want(on(s2, m.refundNoDelivery.selector, id), "deliver time not over", "refund in the last second");
        m.setT(m.t() + 1);
        want(dlv(s, id), "deliver time over", "deliver too late");
        want(on(s2, m.refundNoDelivery.selector, id), "", "refund");
        ok(bal(address(b)) == x && st(id) == 5 && late() == 0, "money back; a buyer without a bond leaves no late mark");
        want(on(s2, m.refundNoDelivery.selector, id), "not funded", "refund twice");
        t6b();
        id = buy(s, 5000); dlv(s, id);
        m.setT(m.t() + 1 days);
        want(on(s, m.claimAfterReview.selector, id), "review not over", "claim in the last second");
        m.setT(m.t() + 1);
        want(on(b, m.dispute.selector, id), "review time over", "complaint too late");
        want(on(b, m.confirm.selector, id), "", "a late yes still counts");
        want(on(s, m.claimAfterReview.selector, id), "not delivered", "claim after the yes");
        want(on(s, m.claimAfterReview.selector, 99), "no deal", "unknown deal");
    }

    function late() internal view returns (uint256) { (, uint32 n, uint256 score) = m.agentExtra(address(s)); return n * 1e9 + score; }
    function t6b() internal {
        _ap(s2, 1e6);
        for (uint256 i; i < 2; i++) { // twice, but one mark for each buyer
            want(call(s2, abi.encodeWithSelector(m.createDeal.selector, address(s), 50000, T)), "", "a buyer with a bond");
            want(sell(s, pay(1, 20000, bytes32(i + 1), address(s), false), T, 0), "", "a sale of the seller");
            m.setT(m.t() + 1 days + 1);
            uint256 n = m.dealsCount();
            on(b, m.refundNoDelivery.selector, n - 2);
            if (i == 0) ok(late() == 1e9 + 5000, "late mark by a buyer with a bond");
            on(b, m.refundNoDelivery.selector, n - 1);
            ok(st(n - 1) == 5 && st(n - 2) == 5 && late() == 2e9 + 7000, "late mark for a sale without delivery, once");
        }
        ok(bal(who(1)) == 1e6 && bal(address(m)) == 200000, "all money back");
    }

    // ---- 7 and up: random orders, always: money in the contract = what it owes
    function r(uint256 n) internal returns (uint256) { rnd = uint256(keccak256(abi.encode(rnd))); return rnd % n; }
    function step(uint256 i) internal {
        uint256 op = r(12);
        Actor a = r(2) == 0 ? s : s2;
        uint256 id = m.dealsCount();
        if (id > 0) id = id - 1 - r(id < 6 ? id : 6);
        if (op < 2) call(b, abi.encodeWithSelector(m.createDeal.selector, address(a), 1000 + r(20000), T));
        else if (op < 5) guest(a, i, r(3) == 0 ? bytes32(0) : R);
        else if (op == 5) dlv(a, id);
        else if (op == 6) { on(b, m.confirm.selector, id); cs(id, yes(1 + r(2), 0, 2, id, 0)); }
        else if (op == 7) { on(b, m.dispute.selector, id); ds(id, yes(1 + r(2), 100000, 3, id, 0)); }
        else if (op == 8) rule(j, id, r(2) == 0);
        else if (op == 9) finish(a, id);
        else if (op == 10) m.setT(m.t() + r(2 days));
        else { on(a, m.topUpBond.selector, 0); on(a, m.rejectDeal.selector, id); }
    }
    function guest(Actor a, uint256 i, bytes32 rep) internal {
        AICMarketV3.Payment memory p = pay(1 + r(2), 1000 + r(3000), bytes32(i + 1), address(a), r(2) == 0);
        sell(a, p, T, rep);
    }
    function finish(Actor a, uint256 id) internal {
        on(a, m.claimAfterReview.selector, id);
        on(a, m.refundNoDelivery.selector, id);
        on(a, m.refundAfterNoDecision.selector, id);
    }
    function all() internal view returns (uint256) {
        return bal(address(b)) + bal(address(s)) + bal(address(s2)) + bal(who(1)) + bal(who(2)) + bal(address(m));
    }
    uint256 public deals7;
    uint256 public refunds7;
    function t7() internal {
        uint256 total = all();
        for (uint256 i; i < 40; i++) {
            step(i);
            if (u.balanceOf(address(m)) != m.totalHeld()) { ok(false, "held during random steps"); return; }
        }
        m.setT(m.t() + 40 days);
        uint256 n = m.dealsCount();
        uint256 open;
        for (uint256 i; i < n; i++) {
            finish(s, i);
            finish(s2, i);
            if (st(i) < 4) open++;
            if (st(i) == 5) refunds7++;
        }
        deals7 += n;
        ok(n > 3 && open == 0, "every deal can be finished");
        want(on(s, m.unregister.selector, 0), "", "seller leaves");
        want(on(s2, m.unregister.selector, 0), "", "second seller leaves");
        ok(m.totalHeld() == 0 && bal(address(m)) == 0, "nothing stays behind");
        ok(total == all(), "no money made or lost");
    }
}
