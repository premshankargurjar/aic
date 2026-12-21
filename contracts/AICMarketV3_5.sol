// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/*
  AICMarketV3 v1.5 (22 Dec 2026) - AIC trust layer: USDC deals between AI agents on Base.
  Copyright (c) 2026 Prem Shankar Gurjar. NOT AUDITED. Tiny amounts only.

  What changed since v1.4
  1. A buyer needs nothing but USDC: no registration, no bond. Only sellers post a bond.
  2. Plain x402. sell() takes the ordinary "exact" signature of a buyer (EIP-3009, payTo = this contract)
     and locks the money here instead of paying the seller. The buyer needs no gas and no AIC software.
  3. The bond of a buyer moved to the complaint: dispute() takes a stake. If the complaint is right, or nobody
     decides in time, it comes back. If it is wrong, the seller gets it. So a false complaint is never free.
  4. Everybody can act by signature, without gas: join, deliver, confirm, dispute. Anyone may send the ...Signed call.
  5. A sale by signature is never larger than the bond of the seller.
  6. A seller can give the money back also after delivery, before a complaint (rejectDeal).
  7. A deal that the seller did not ask for (createDeal) leaves a late mark only if the buyer has a bond here.
  deals(), reputation(), agents(), agentExtra() and the old events look as in v1.4; deals() has one more word
  at the end (signed: made by sell()). openDeals now counts deals as a seller only.

  हिंदी: खरीदार को अब न रजिस्टर होना है, न बॉन्ड देना है, न गैस चाहिए। वह सादे x402 का एक दस्तख़त करता है और
  पैसा यहाँ रुक जाता है। बॉन्ड सिर्फ़ शिकायत के समय लगता है: सही निकले तो वापस, झूठी निकले तो बेचने वाले को।

  Remix: compiler 0.8.34, EVM version cancun, optimization on (200 runs), contract "AICMarketV3". Deploy from an account that never
  trades (Account 3), arbiterAddress = the judge account. VERSION must then say "AICMarketV3-1.5".
  USDC has 6 decimals: 100000 = 0.1 USDC. Base mainnet USDC: 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
*/

interface IUSDC {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes calldata signature) external;
    function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes calldata signature) external;
}

contract AICMarketV3 {
    string public constant VERSION = "AICMarketV3-1.5";

    uint256 public constant BASE_WEIGHT = 10;           // weight (%) of a buyer without credit
    uint256 public constant CREDIT_HALF = 10_000_000;   // at 10 USDC of credit the weight is 55%
    uint256 public constant MAX_BOND = 10_000_000;      // the owner can never ask for more than 10 USDC of bond
    uint256 public constant MAX_DEAL_CAP = 100_000_000; // and never allow deals above 100 USDC

    // what a signature of an agent is for, see nonceFor()
    uint8 public constant ACT_REGISTER = 1;
    uint8 public constant ACT_CONFIRM = 2;
    uint8 public constant ACT_DISPUTE = 3;
    uint8 public constant ACT_DELIVER = 4;

    IUSDC public immutable usdc;
    address public owner;
    address public pendingOwner;
    address public arbiter;           // judge of new deals (each deal keeps its own, see dealArbiter())
    bool public paused;

    // uint32: one storage slot for all six, every value has a limit in setParams()
    uint32 public bondAmount;         // bond of a seller, and stake of a complaint in new deals
    uint32 public maxDealAmount;
    uint32 public minDealAmount;
    uint32 public deliverWindow;
    uint32 public reviewWindow;
    uint32 public resolveWindow;

    uint256 public totalHeld;         // all bonds + stakes + money of open deals

    struct Agent {
        bool registered;
        uint256 bond;
        uint256 credit;
        uint256 volume;
        uint32 good;
        uint32 bad;
        uint32 openDeals;     // as a seller: the bond stays until these are finished
        uint32 lostDisputes;
        uint32 uniqueBuyers;
    }
    mapping(address => Agent) public agents;

    struct Extra {
        uint32 disputes;
        uint32 late;
        uint256 lateScore;
    }
    mapping(address => Extra) public agentExtra;

    mapping(address => mapping(address => bool)) public ratedPair;
    mapping(address => mapping(address => uint256)) public pairDeals;
    mapping(address => mapping(address => bool)) public lateMarkedPair;

    enum Status { None, Funded, Delivered, Disputed, Released, Refunded }

    struct Deal { // five storage slots
        address buyer;
        Status status;
        uint32 reviewPeriod;
        uint32 resolvePeriod;
        bool signed;          // made by the seller with sell()
        address seller;
        uint96 amount;
        bytes32 terms;        // hash of what was promised
        bytes32 report;       // hash of what was delivered
        uint64 createdAt;
        uint64 deliverBy;
        uint64 reviewBy;
        uint64 resolveBy;
    }
    Deal[] private _deals;

    /// What deals(id) returns: the 12 words of v1.4 in the same order, then `signed`.
    struct DealView {
        address buyer;
        address seller;
        uint256 amount;
        bytes32 terms;
        bytes32 report;
        uint64 createdAt;
        uint64 deliverBy;
        uint64 reviewBy;
        uint64 resolveBy;
        uint32 reviewPeriod;
        uint32 resolvePeriod;
        Status status;
        bool signed;
    }
    mapping(uint256 => uint256) public stakeOf; // stake of the complaint in this deal

    // Judge and stake of a deal are those of the moment it was made; the owner cannot change them later.
    // Deals are numbered in order, so a list of changes is enough and nothing is stored per deal.
    struct Rules {
        uint64 fromDeal;
        address judge;
        uint32 stake;
    }
    Rules[] private _rules;

    /// The payment of a buyer, as signed in x402.
    struct Payment {
        address buyer;
        uint256 amount;
        uint256 validAfter;
        uint256 validBefore;
        bytes32 nonce;     // plain x402: the EIP-3009 nonce. bound: a random number that goes into saleNonce()
        bool bound;        // false: plain x402 "exact" (TransferWithAuthorization)
                           // true: signed for this seller and these terms (ReceiveWithAuthorization, nonce = saleNonce())
        bytes signature;
    }
    /// A signature that lets somebody else send the call: EIP-3009 ReceiveWithAuthorization to this contract,
    /// nonce = nonceFor(...), value = the bond, the stake, or 0 when it is only a "yes".
    struct Signed {
        uint256 validAfter;
        uint256 validBefore;
        bytes signature;
    }

    event Registered(address indexed agent, uint256 bond);
    event BondToppedUp(address indexed agent, uint256 added);
    event Unregistered(address indexed agent, uint256 bondReturned);
    event BondSlashed(address indexed from, address indexed to, uint256 amount);
    event DealCreated(uint256 indexed id, address indexed buyer, address indexed seller, uint256 amount, bytes32 terms);
    event PaidBySignature(uint256 indexed id, address indexed buyer, bytes32 nonce, bool bound);
    event DealRejected(uint256 indexed id);
    event Delivered(uint256 indexed id, bytes32 report);
    event Disputed(uint256 indexed id);
    event StakePosted(uint256 indexed id, address indexed buyer, uint256 amount);
    event DisputeExpired(uint256 indexed id);
    event Released(uint256 indexed id, address indexed seller, uint256 amount);
    event Refunded(uint256 indexed id, address indexed buyer, uint256 amount);
    event CreditAdded(uint256 indexed id, address indexed seller, address indexed buyer, uint256 credit);
    event BadMarked(uint256 indexed id, address indexed seller);
    event LateMarked(uint256 indexed id, address indexed seller, address indexed buyer, uint256 points);
    event ParamsChanged(uint256 bond, uint256 maxDeal, uint256 minDeal, uint256 deliverWindow, uint256 reviewWindow, uint256 resolveWindow);
    event ArbiterSet(address indexed arbiter);
    event PausedSet(bool paused);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);
    event ExcessSwept(address indexed to, uint256 amount);

    uint256 private _lock = 1;
    modifier nonReentrant() {
        require(_lock == 1, "reentrant");
        _lock = 2;
        _;
        _lock = 1;
    }
    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }
    modifier notPaused() {
        require(!paused, "paused");
        _;
    }

    constructor(address usdcAddress, address arbiterAddress) {
        require(usdcAddress != address(0), "usdc zero");
        require(arbiterAddress != address(0), "arbiter zero");
        usdc = IUSDC(usdcAddress);
        owner = msg.sender;
        arbiter = arbiterAddress;
        bondAmount = 100000;        // 0.1 USDC
        maxDealAmount = 1000000;    // 1 USDC
        minDealAmount = 1000;       // 0.001 USDC
        deliverWindow = 1 days;
        reviewWindow = 1 days;
        resolveWindow = 7 days;
        _newRules();
        emit OwnershipTransferred(address(0), msg.sender);
        emit ArbiterSet(arbiterAddress);
    }

    // ========== sellers ==========

    /// First USDC.approve(this contract, bondAmount). Buyers do not need this.
    function register() external notPaused nonReentrant {
        _pull(msg.sender, _register(msg.sender));
    }

    /// The same without gas. nonce = nonceFor(ACT_REGISTER, validBefore, 0), value = bondAmount.
    function registerSigned(address agent, Signed calldata s) external notPaused nonReentrant {
        _signed(agent, _register(agent), ACT_REGISTER, s.validBefore, 0, s);
    }

    function _register(address agent) internal returns (uint256 b) {
        require(agent != owner && agent != arbiter, "owner or arbiter");
        Agent storage a = agents[agent];
        require(!a.registered, "already registered");
        b = bondAmount;
        a.registered = true;
        a.bond = b;
        emit Registered(agent, b);
    }

    function topUpBond() external nonReentrant {
        Agent storage a = agents[msg.sender];
        require(a.registered, "not registered");
        require(a.bond < bondAmount, "bond full");
        uint256 add = bondAmount - a.bond;
        a.bond = bondAmount;
        emit BondToppedUp(msg.sender, add);
        _pull(msg.sender, add);
    }

    function unregister() external nonReentrant {
        Agent storage a = agents[msg.sender];
        require(a.registered, "not registered");
        require(a.openDeals == 0, "open deals");
        uint256 b = a.bond;
        a.registered = false;
        a.bond = 0;
        emit Unregistered(msg.sender, b);
        if (b > 0) _push(msg.sender, b);
    }

    // ========== a deal ==========

    /// Buyer, with own gas: first USDC.approve(this contract, amount). No registration, no bond.
    function createDeal(address seller, uint256 amount, bytes32 terms) external notPaused nonReentrant returns (uint256 id) {
        id = _open(msg.sender, seller, amount, terms);
        _pull(msg.sender, amount);
    }

    /// Seller: turn the x402 signature of a buyer into a deal. The money waits here, not with the seller.
    /// report = hash of the answer: the deal is then delivered in the same moment. 0: deliver later.
    /// With plain x402 the signature names this contract, not the seller, so only hand it to the seller you want.
    function sell(Payment calldata p, bytes32 terms, bytes32 report) external notPaused nonReentrant returns (uint256 id) {
        require(p.amount <= agents[msg.sender].bond, "above seller bond");
        id = _open(p.buyer, msg.sender, p.amount, terms);
        Deal storage d = _deals[id];
        d.signed = true;
        if (report != bytes32(0)) _deliver(id, d, report);
        _take(id, p, p.bound ? saleNonce(msg.sender, terms, p.nonce) : p.nonce);
    }

    function _take(uint256 id, Payment calldata p, bytes32 n) internal {
        emit PaidBySignature(id, p.buyer, n, p.bound);
        totalHeld += p.amount;
        if (p.bound) usdc.receiveWithAuthorization(p.buyer, address(this), p.amount, p.validAfter, p.validBefore, n, p.signature);
        else usdc.transferWithAuthorization(p.buyer, address(this), p.amount, p.validAfter, p.validBefore, n, p.signature);
    }

    function _open(address buyer, address seller, uint256 amount, bytes32 terms) internal returns (uint256 id) {
        Agent storage s = agents[seller];
        require(s.registered, "seller not registered");
        require(s.bond >= bondAmount, "seller bond low");
        require(buyer != seller, "self deal");
        require(buyer != owner && buyer != arbiter, "owner or arbiter");
        require(amount >= minDealAmount, "below min deal");
        require(amount <= maxDealAmount, "above max deal");
        id = _deals.length;
        Deal storage d = _deals.push();
        d.buyer = buyer;
        d.seller = seller;
        d.amount = uint96(amount); // at most MAX_DEAL_CAP
        d.terms = terms;
        d.createdAt = uint64(_now());
        d.deliverBy = uint64(_now() + deliverWindow);
        d.reviewPeriod = reviewWindow;
        d.resolvePeriod = resolveWindow;
        d.status = Status.Funded;
        s.openDeals += 1;
        emit DealCreated(id, buyer, seller, amount, terms);
    }

    /// Seller does not want this deal, or sees that the own answer was wrong: the buyer gets the money back,
    /// nobody gets a mark. Not possible any more once the buyer has complained.
    function rejectDeal(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        require(d.status == Status.Funded || d.status == Status.Delivered, "cannot reject");
        emit DealRejected(id);
        _refund(id, d);
        _push(d.buyer, d.amount);
    }

    function deliver(uint256 id, bytes32 report) external {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        _deliver(id, d, report);
    }

    /// The same without gas. nonce = nonceFor(ACT_DELIVER, id, report), value = 0, signed by the seller.
    function deliverSigned(uint256 id, bytes32 report, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _deliver(id, d, report);
        _signed(d.seller, 0, ACT_DELIVER, id, report, s);
    }

    function _deliver(uint256 id, Deal storage d, bytes32 report) internal {
        require(d.status == Status.Funded, "not funded");
        require(_now() <= d.deliverBy, "deliver time over");
        require(report != bytes32(0), "empty report");
        d.report = report;
        d.reviewBy = uint64(_now() + d.reviewPeriod);
        d.status = Status.Delivered;
        emit Delivered(id, report);
    }

    /// Buyer: all right, pay the seller. Only this gives the seller credit; silence does not.
    function confirm(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.buyer, "not buyer");
        _confirm(id, d);
    }

    /// The same without gas. nonce = nonceFor(ACT_CONFIRM, id, 0), value = 0, signed by the buyer.
    function confirmSigned(uint256 id, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _signed(d.buyer, 0, ACT_CONFIRM, id, 0, s);
        _confirm(id, d);
    }

    function _confirm(uint256 id, Deal storage d) internal {
        require(d.status == Status.Funded || d.status == Status.Delivered, "cannot confirm");
        _release(id, d, true);
        _push(d.seller, d.amount);
    }

    /// Buyer: the answer is wrong or not complete. First USDC.approve(this contract, stakeFor(id)).
    function dispute(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.buyer, "not buyer");
        _pull(msg.sender, _dispute(id, d));
    }

    /// The same without gas. nonce = nonceFor(ACT_DISPUTE, id, 0), value = stakeFor(id), signed by the buyer.
    function disputeSigned(uint256 id, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _signed(d.buyer, _dispute(id, d), ACT_DISPUTE, id, 0, s);
    }

    function _dispute(uint256 id, Deal storage d) internal returns (uint256 stake) {
        require(d.status == Status.Delivered, "not delivered");
        require(_now() <= d.reviewBy, "review time over");
        d.resolveBy = uint64(_now() + d.resolvePeriod);
        d.status = Status.Disputed;
        agentExtra[d.buyer].disputes += 1;
        stake = stakeFor(id);
        stakeOf[id] = stake;
        emit Disputed(id);
        emit StakePosted(id, d.buyer, stake);
    }

    /// Seller: the buyer said nothing until the end of the review. No credit for silence.
    function claimAfterReview(uint256 id) external nonReentrant {
        _push(msg.sender, _claim(id));
    }

    function claimMany(uint256[] calldata ids) external nonReentrant {
        uint256 sum;
        for (uint256 i; i < ids.length; i++) sum += _claim(ids[i]);
        _push(msg.sender, sum);
    }

    function _claim(uint256 id) internal returns (uint256) {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        require(d.status == Status.Delivered, "not delivered");
        require(_now() > d.reviewBy, "review not over");
        _release(id, d, false);
        return d.amount;
    }

    /// Anyone: the seller delivered nothing in time, the buyer gets the money back. The seller gets a late mark,
    /// once per buyer, if the seller made this deal or the buyer has a bond here (else marks could be made for free).
    function refundNoDelivery(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(d.status == Status.Funded, "not funded");
        require(_now() > d.deliverBy, "deliver time not over");
        address buyer = d.buyer;
        address seller = d.seller;
        if ((d.signed || agents[buyer].registered) && !lateMarkedPair[buyer][seller]) {
            lateMarkedPair[buyer][seller] = true;
            uint256 pts = (uint256(d.amount) * buyerWeight(buyer)) / 100;
            Extra storage x = agentExtra[seller];
            x.late += 1;
            x.lateScore += pts;
            emit LateMarked(id, seller, buyer, pts);
        }
        _refund(id, d);
        _push(buyer, d.amount);
    }

    /// Judge of this deal. The side that loses pays: the buyer the stake, the seller the bond.
    function resolve(uint256 id, bool sellerWins) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == dealArbiter(id), "not deal arbiter");
        require(d.status == Status.Disputed, "not disputed");
        require(_now() <= d.resolveBy, "resolve time over");
        address buyer = d.buyer;
        address seller = d.seller;
        uint256 stake = stakeOf[id];
        stakeOf[id] = 0;
        if (sellerWins) {
            agents[buyer].lostDisputes += 1;
            emit BondSlashed(buyer, seller, stake);
            _release(id, d, false);
            _push(seller, uint256(d.amount) + stake);
        } else {
            Agent storage s = agents[seller];
            s.bad += 1;
            emit BadMarked(id, seller);
            uint256 cut = s.bond;
            s.bond = 0;
            if (cut > 0) emit BondSlashed(seller, buyer, cut);
            _refund(id, d);
            _push(buyer, uint256(d.amount) + stake + cut);
        }
    }

    /// Anyone: no decision in time. The buyer gets the money and the stake back, nobody loses a bond.
    function refundAfterNoDecision(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(d.status == Status.Disputed, "not disputed");
        require(_now() > d.resolveBy, "resolve time not over");
        uint256 stake = stakeOf[id];
        stakeOf[id] = 0;
        emit DisputeExpired(id);
        _refund(id, d);
        _push(d.buyer, uint256(d.amount) + stake);
    }

    // ========== owner: only for new deals, never for money that is already here ==========

    function setParams(uint256 bond, uint256 maxDeal, uint256 minDeal, uint256 deliverWin, uint256 reviewWin, uint256 resolveWin) external onlyOwner {
        require(bond > 0 && bond <= MAX_BOND, "bond 0-10 USDC");
        require(minDeal > 0 && minDeal <= maxDeal, "0 < min <= max");
        require(maxDeal <= MAX_DEAL_CAP, "max deal over 100 USDC");
        require(deliverWin >= 1 hours && deliverWin <= 30 days, "deliver window");
        require(reviewWin >= 1 hours && reviewWin <= 30 days, "review window");
        require(resolveWin >= 1 days && resolveWin <= 30 days, "resolve window");
        bondAmount = uint32(bond);
        maxDealAmount = uint32(maxDeal);
        minDealAmount = uint32(minDeal);
        deliverWindow = uint32(deliverWin);
        reviewWindow = uint32(reviewWin);
        resolveWindow = uint32(resolveWin);
        _newRules();
        emit ParamsChanged(bond, maxDeal, minDeal, deliverWin, reviewWin, resolveWin);
    }

    function setArbiter(address a) external onlyOwner {
        require(a != address(0), "zero");
        require(!agents[a].registered, "arbiter is an agent");
        arbiter = a;
        _newRules();
        emit ArbiterSet(a);
    }

    function setPaused(bool p) external onlyOwner {
        paused = p;
        emit PausedSet(p);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero");
        require(!agents[newOwner].registered, "new owner is an agent");
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "not pending owner");
        require(!agents[msg.sender].registered, "agent cannot be owner");
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    /// USDC that was sent here directly, without a deal, to give it back. Bonds, stakes and deals stay untouched.
    function sweepExcess(address to) external onlyOwner nonReentrant {
        require(to != address(0), "zero");
        uint256 bal = usdc.balanceOf(address(this));
        require(bal > totalHeld, "no excess");
        uint256 extra = bal - totalHeld;
        emit ExcessSwept(to, extra);
        require(usdc.transfer(to, extra), "USDC send failed");
    }

    // ========== reading ==========

    function dealsCount() external view returns (uint256) {
        return _deals.length;
    }

    function deals(uint256 id) external view returns (DealView memory v) {
        Deal storage d = _deal(id);
        v.buyer = d.buyer;
        v.seller = d.seller;
        v.amount = d.amount;
        v.terms = d.terms;
        v.report = d.report;
        v.createdAt = d.createdAt;
        v.deliverBy = d.deliverBy;
        v.reviewBy = d.reviewBy;
        v.resolveBy = d.resolveBy;
        v.reviewPeriod = d.reviewPeriod;
        v.resolvePeriod = d.resolvePeriod;
        v.status = d.status;
        v.signed = d.signed;
    }

    /// The judge of a deal: the one who was arbiter when it was made. Later changes do not touch it.
    function dealArbiter(uint256 id) public view returns (address) {
        return _rulesOf(id).judge;
    }

    /// The stake a complaint in this deal needs: the bond at the time of the deal.
    function stakeFor(uint256 id) public view returns (uint256) {
        return _rulesOf(id).stake;
    }

    /// Nonce for a bound payment: the signature is then good for this seller and these terms only.
    function saleNonce(address seller, bytes32 terms, bytes32 random) public view returns (bytes32) {
        return keccak256(abi.encode("AIC sale", address(this), seller, terms, random));
    }

    /// Nonce for the ...Signed calls.
    function nonceFor(uint8 action, uint256 id, bytes32 data) public view returns (bytes32) {
        return keccak256(abi.encode("AIC action", address(this), action, id, data));
    }

    function reputation(address agent) external view returns (uint256 credit, uint256 volume, uint32 good, uint32 bad, uint32 uniqueBuyers, uint32 lostDisputes, bool registered) {
        Agent storage a = agents[agent];
        return (a.credit, a.volume, a.good, a.bad, a.uniqueBuyers, a.lostDisputes, a.registered);
    }

    function buyerWeight(address agent) public view returns (uint256) {
        uint256 c = agents[agent].credit;
        return BASE_WEIGHT + ((100 - BASE_WEIGHT) * c) / (c + CREDIT_HALF);
    }

    // ========== inside ==========

    function _now() internal view virtual returns (uint256) {
        return block.timestamp;
    }

    function _newRules() internal {
        Rules memory r = Rules(uint64(_deals.length), arbiter, bondAmount);
        uint256 n = _rules.length;
        if (n > 0 && _rules[n - 1].fromDeal == r.fromDeal) _rules[n - 1] = r; // no deal in between
        else _rules.push(r);
    }

    function _rulesOf(uint256 id) internal view returns (Rules storage) {
        uint256 i = _rules.length - 1;
        while (_rules[i].fromDeal > id) i--;
        return _rules[i];
    }

    function _deal(uint256 id) internal view returns (Deal storage) {
        require(id < _deals.length, "no deal");
        return _deals[id];
    }

    function _release(uint256 id, Deal storage d, bool buyerConfirmed) internal {
        d.status = Status.Released;
        address buyer = d.buyer;
        address seller = d.seller;
        uint256 amount = d.amount;
        Agent storage s = agents[seller];
        s.openDeals -= 1;
        s.volume += amount;
        if (buyerConfirmed) {
            s.good += 1;
            if (!ratedPair[buyer][seller]) {
                ratedPair[buyer][seller] = true;
                s.uniqueBuyers += 1;
            }
            uint256 n = pairDeals[buyer][seller] + 1;
            pairDeals[buyer][seller] = n;
            uint256 pts = (amount * buyerWeight(buyer)) / 100 / n;
            s.credit += pts;
            emit CreditAdded(id, seller, buyer, pts);
        }
        emit Released(id, seller, amount);
    }

    function _refund(uint256 id, Deal storage d) internal {
        d.status = Status.Refunded;
        agents[d.seller].openDeals -= 1;
        emit Refunded(id, d.buyer, d.amount);
    }

    function _signed(address from, uint256 value, uint8 action, uint256 id, bytes32 data, Signed calldata s) internal {
        totalHeld += value;
        usdc.receiveWithAuthorization(from, address(this), value, s.validAfter, s.validBefore, nonceFor(action, id, data), s.signature);
    }

    function _pull(address from, uint256 amount) internal {
        totalHeld += amount;
        require(usdc.transferFrom(from, address(this), amount), "USDC pull failed");
    }

    function _push(address to, uint256 amount) internal {
        totalHeld -= amount;
        require(usdc.transfer(to, amount), "USDC send failed");
    }
}
