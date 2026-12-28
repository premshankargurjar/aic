// SPDX-License-Identifier: MIT
// AIC v1.6, 28 Dec 2026, third file: the contract AICMarketV3_6_28dec, here without its comments, and its tests.
pragma solidity ^0.8.24;
interface IUSDC {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes calldata signature) external;
    function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes calldata signature) external;
}
interface IERC1271 {
    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4);
}
contract AICMarketV3 {
    string public constant VERSION = "AICMarketV3-1.6";
    uint256 public constant BASE_WEIGHT = 10;
    uint256 public constant CREDIT_HALF = 10_000_000;
    uint256 public constant MAX_BOND = 10_000_000;
    uint256 public constant MAX_DEAL_CAP = 10_000_000_000;
    uint256 public constant BOND_TIMES = 10;
    uint256 public constant MAX_PLAIN = 10_000;
    uint256 public constant MAX_FEE = 500;
    uint256 public constant MIN_AHEAD = 2 hours;
    uint256 public constant MAX_AHEAD = 30 days;
    bytes32 private constant TRANSFER_TYPEHASH = keccak256("TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)");
    uint8 public constant ACT_REGISTER = 1;
    uint8 public constant ACT_CONFIRM = 2;
    uint8 public constant ACT_DISPUTE = 3;
    uint8 public constant ACT_DELIVER = 4;
    IUSDC public immutable usdc;
    address public owner;
    address public pendingOwner;
    address public arbiter;
    bool public paused;
    address public checker;
    uint32 public checkedWindow;
    uint32 public bondAmount;
    uint64 public maxDealAmount;
    uint64 public minDealAmount;
    uint32 public deliverWindow;
    uint32 public reviewWindow;
    uint32 public resolveWindow;
    uint32 public stakePercent;
    uint32 public plainMax;
    uint32 public fee;
    uint256 public totalHeld;
    uint256 public feesHeld;
    struct Agent {
        bool registered;
        uint256 bond;
        uint256 credit;
        uint256 volume;
        uint32 good;
        uint32 bad;
        uint32 openDeals;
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
    mapping(address => uint32) public failedChecks;
    mapping(uint256 => bool) public checked;
    mapping(uint256 => uint64) public checkAt;
    mapping(address => uint32) public rightCalls;
    mapping(address => uint32) public wrongCalls;
    mapping(address => uint256) public openAmount;
    mapping(address => mapping(address => bool)) public ratedPair;
    mapping(address => mapping(address => uint256)) public pairDeals;
    mapping(address => mapping(address => bool)) public lateMarkedPair;
    enum Status { None, Funded, Delivered, Disputed, Released, Refunded }
    struct Deal {
        address buyer;
        Status status;
        uint32 reviewPeriod;
        uint32 resolvePeriod;
        bool signed;
        address seller;
        uint96 amount;
        bytes32 terms;
        bytes32 report;
        uint64 createdAt;
        uint64 deliverBy;
        uint64 reviewBy;
        uint64 resolveBy;
    }
    Deal[] private _deals;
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
    mapping(uint256 => uint256) public stakeOf;
    mapping(address => mapping(bytes32 => bool)) public plainSpent;
    struct Rules {
        uint32 fromDeal;
        address judge;
        uint32 stakePercent;
        uint32 bond;
        address checker;
        uint32 checkedPeriod;
        uint32 fee;
    }
    Rules[] private _rules;
    struct Payment {
        address buyer;
        uint256 amount;
        uint256 validAfter;
        uint256 validBefore;
        bytes32 nonce;
        bool bound;
        uint64 checkAt;
        bytes signature;
    }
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
    event Timed(uint256 indexed id, uint64 checkAt);
    event Checked(uint256 indexed id, bool passed, uint64 reviewBy);
    event CheckerSet(address indexed checker, uint256 checkedWindow);
    event Disputed(uint256 indexed id);
    event StakePosted(uint256 indexed id, address indexed buyer, uint256 amount);
    event DisputeExpired(uint256 indexed id);
    event Released(uint256 indexed id, address indexed seller, uint256 amount);
    event Refunded(uint256 indexed id, address indexed buyer, uint256 amount);
    event CreditAdded(uint256 indexed id, address indexed seller, address indexed buyer, uint256 credit);
    event CreditLost(uint256 indexed id, address indexed buyer, uint256 credit);
    event BadMarked(uint256 indexed id, address indexed seller);
    event LateMarked(uint256 indexed id, address indexed seller, address indexed buyer, uint256 points);
    event ParamsChanged(uint256 bond, uint256 maxDeal, uint256 minDeal, uint256 deliverWindow, uint256 reviewWindow, uint256 resolveWindow);
    event SafetyChanged(uint256 stakePercent, uint256 plainMax);
    event FeeSet(uint256 fee);
    event FeeTaken(uint256 indexed id, uint256 amount);
    event FeesCollected(address indexed owner, uint256 amount);
    event ArbiterSet(address indexed arbiter);
    event PausedSet(bool paused);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);
    event StrayReturned(address indexed buyer, bytes32 nonce, uint256 amount);
    uint256 private _lock = 1;
    modifier nonReentrant() {
        _enter();
        _;
        _lock = 1;
    }
    modifier onlyOwner() {
        _onlyOwner();
        _;
    }
    modifier notPaused() {
        _notPaused();
        _;
    }
    function _enter() private {
        require(_lock == 1, "reentrant");
        _lock = 2;
    }
    function _onlyOwner() private view {
        require(msg.sender == owner, "not owner");
    }
    function _notPaused() private view {
        require(!paused, "paused");
    }
    constructor(address usdcAddress, address arbiterAddress) {
        require(usdcAddress != address(0), "usdc zero");
        require(arbiterAddress != address(0), "arbiter zero");
        usdc = IUSDC(usdcAddress);
        owner = msg.sender;
        arbiter = arbiterAddress;
        bondAmount = 100000;
        maxDealAmount = 1000000;
        minDealAmount = 1000;
        deliverWindow = 1 days;
        reviewWindow = 1 days;
        resolveWindow = 7 days;
        stakePercent = 10;
        checkedWindow = 3 hours;
        plainMax = 10000;
        _newRules();
        emit OwnershipTransferred(address(0), msg.sender);
        emit ArbiterSet(arbiterAddress);
    }
    function register() external notPaused nonReentrant {
        _pull(msg.sender, _register(msg.sender));
    }
    function registerSigned(address agent, Signed calldata s) external notPaused nonReentrant {
        _signed(agent, _register(agent), ACT_REGISTER, s.validBefore, 0, s);
    }
    function _register(address agent) internal returns (uint256 b) {
        require(agent != owner && agent != arbiter && agent != checker, "owner or arbiter");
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
    function addBond(uint256 amount) external nonReentrant {
        Agent storage a = agents[msg.sender];
        require(a.registered, "not registered");
        require(amount > 0 && a.bond + amount <= BOND_TIMES * maxDealAmount, "above bond limit");
        a.bond += amount;
        emit BondToppedUp(msg.sender, amount);
        _pull(msg.sender, amount);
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
    function createDeal(address seller, uint256 amount, bytes32 terms) external notPaused nonReentrant returns (uint256 id) {
        id = _open(msg.sender, seller, amount, terms);
        require(amount <= agents[seller].bond, "above seller bond");
        _pull(msg.sender, amount);
    }
    function createTimedDeal(address seller, uint256 amount, bytes32 terms, uint64 at) external notPaused nonReentrant returns (uint256 id) {
        require(at >= _now() + MIN_AHEAD, "check time too soon");
        id = _open(msg.sender, seller, amount, terms);
        require(amount <= agents[seller].bond, "above seller bond");
        _time(id, at);
        _pull(msg.sender, amount);
    }
    function _time(uint256 id, uint64 at) internal {
        require(_rulesOf(id).checker != address(0), "no checker");
        require(at > _now() && at <= _now() + MAX_AHEAD, "check time");
        checkAt[id] = at;
        Deal storage d = _deals[id];
        uint64 half = uint64((_now() + at) / 2);
        if (half < d.deliverBy) d.deliverBy = half;
        emit Timed(id, at);
    }
    function sell(Payment calldata p, bytes32 terms, bytes32 report) external notPaused nonReentrant returns (uint256 id) {
        require(p.amount <= agents[msg.sender].bond, "above seller bond");
        require(p.bound || p.amount <= plainMax, "plain signature not allowed");
        id = _open(p.buyer, msg.sender, p.amount, terms);
        Deal storage d = _deals[id];
        d.signed = true;
        _commit(msg.sender, p.amount);
        if (p.checkAt != 0) {
            require(p.bound, "timed only when bound");
            _time(id, p.checkAt);
        }
        if (report != bytes32(0)) _deliver(id, d, report);
        _take(id, p, p.bound ? saleNonce(msg.sender, terms, p.checkAt, p.nonce) : p.nonce);
    }
    function _take(uint256 id, Payment calldata p, bytes32 n) internal {
        emit PaidBySignature(id, p.buyer, n, p.bound);
        totalHeld += p.amount;
        if (p.bound) usdc.receiveWithAuthorization(p.buyer, address(this), p.amount, p.validAfter, p.validBefore, n, p.signature);
        else {
            plainSpent[p.buyer][n] = true;
            usdc.transferWithAuthorization(p.buyer, address(this), p.amount, p.validAfter, p.validBefore, n, p.signature);
        }
    }
    function _open(address buyer, address seller, uint256 amount, bytes32 terms) internal returns (uint256 id) {
        Agent storage s = agents[seller];
        require(s.registered, "seller not registered");
        require(s.bond >= bondAmount, "seller bond low");
        require(buyer != seller, "self deal");
        require(buyer != owner && buyer != arbiter && buyer != checker, "owner or arbiter");
        require(amount >= minDealAmount, "below min deal");
        require(amount <= maxDealAmount, "above max deal");
        id = _deals.length;
        Deal storage d = _deals.push();
        d.buyer = buyer;
        d.seller = seller;
        d.amount = uint96(amount);
        d.terms = terms;
        d.createdAt = uint64(_now());
        d.deliverBy = uint64(_now() + deliverWindow);
        d.reviewPeriod = reviewWindow;
        d.resolvePeriod = resolveWindow;
        d.status = Status.Funded;
        s.openDeals += 1;
        emit DealCreated(id, buyer, seller, amount, terms);
    }
    function rejectDeal(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _onlySeller(d);
        require(d.status == Status.Funded || d.status == Status.Delivered, "cannot reject");
        require(checkAt[id] == 0 || d.status == Status.Funded, "forecast is given");
        emit DealRejected(id);
        _giveBack(id, d);
    }
    function deliver(uint256 id, bytes32 report) external {
        Deal storage d = _deal(id);
        _onlySeller(d);
        _deliver(id, d, report);
    }
    function deliverSigned(uint256 id, bytes32 report, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _deliver(id, d, report);
        _signed(d.seller, 0, ACT_DELIVER, id, report, s);
    }
    function _commit(address seller, uint256 amount) internal {
        uint256 sum = openAmount[seller] + amount;
        require(sum <= agents[seller].bond, "open sales above bond");
        openAmount[seller] = sum;
    }
    function _uncommit(Deal storage d) internal {
        if (d.signed || d.reviewBy != 0) openAmount[d.seller] -= d.amount;
    }
    function _deliver(uint256 id, Deal storage d, bytes32 report) internal {
        require(d.status == Status.Funded, "not funded");
        require(_now() <= d.deliverBy, "deliver time over");
        require(report != bytes32(0), "empty report");
        if (!d.signed) _commit(d.seller, d.amount);
        d.report = report;
        uint256 from = checkAt[id];
        if (from == 0) from = _now();
        d.reviewBy = uint64(from + d.reviewPeriod);
        d.status = Status.Delivered;
        emit Delivered(id, report);
    }
    function confirm(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _onlyBuyer(d);
        _confirm(id, d);
    }
    function confirmSigned(uint256 id, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _signed(d.buyer, 0, ACT_CONFIRM, id, 0, s);
        _confirm(id, d);
    }
    function _confirm(uint256 id, Deal storage d) internal {
        require(d.status == Status.Funded || d.status == Status.Delivered, "cannot confirm");
        _sure(id);
        _push(d.seller, _release(id, d, true));
    }
    function dispute(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _onlyBuyer(d);
        _pull(msg.sender, _dispute(id, d));
    }
    function disputeSigned(uint256 id, Signed calldata s) external nonReentrant {
        Deal storage d = _deal(id);
        _signed(d.buyer, _dispute(id, d), ACT_DISPUTE, id, 0, s);
    }
    function _dispute(uint256 id, Deal storage d) internal returns (uint256 stake) {
        _delivered(d);
        require(_now() <= d.reviewBy, "review time over");
        _sure(id);
        d.resolveBy = uint64(_now() + d.resolvePeriod);
        d.status = Status.Disputed;
        agentExtra[d.buyer].disputes += 1;
        stake = stakeFor(id);
        stakeOf[id] = stake;
        emit Disputed(id);
        emit StakePosted(id, d.buyer, stake);
    }
    function check(uint256 id, bool passed) external nonReentrant {
        Deal storage d = _deal(id);
        Rules storage q = _rulesOf(id);
        require(msg.sender == q.checker, "not checker");
        bool complained = d.status == Status.Disputed;
        if (!complained) _delivered(d);
        require(!checked[id], "checked");
        require(_now() >= checkAt[id], "before the check time");
        require(_now() <= (complained ? d.resolveBy : d.reviewBy), "check time over");
        if (passed) {
            checked[id] = true;
            if (checkAt[id] != 0) rightCalls[d.seller] += 1;
            uint64 end = uint64(_now() + q.checkedPeriod);
            if (end < d.reviewBy || checkAt[id] != 0) d.reviewBy = end;
            emit Checked(id, true, d.reviewBy);
        } else {
            if (checkAt[id] != 0) wrongCalls[d.seller] += 1;
            else failedChecks[d.seller] += 1;
            emit Checked(id, false, d.reviewBy);
            uint256 stake = stakeOf[id];
            if (stake > 0) {
                stakeOf[id] = 0;
                _push(d.buyer, stake);
            }
            _giveBack(id, d);
        }
    }
    function _payable(uint256 id, Deal storage d) internal view {
        _delivered(d);
        require(_now() > d.reviewBy, "review not over");
        _sure(id);
    }
    function _sure(uint256 id) internal view {
        require(checkAt[id] == 0 || checked[id], "not checked");
    }
    function refundUnchecked(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _delivered(d);
        require(checkAt[id] != 0 && !checked[id], "not an unchecked timed deal");
        require(_now() > d.reviewBy, "review not over");
        _giveBack(id, d);
    }
    function settle(uint256[] calldata ids) external nonReentrant {
        for (uint256 i; i < ids.length; i++) {
            Deal storage d = _deal(ids[i]);
            _payable(ids[i], d);
            _push(d.seller, _release(ids[i], d, false));
        }
    }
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
        _onlySeller(d);
        _payable(id, d);
        return _release(id, d, false);
    }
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
        _giveBack(id, d);
    }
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
            Agent storage a = agents[buyer];
            a.lostDisputes += 1;
            uint256 lost = a.credit - a.credit / 2;
            if (lost > 0) {
                a.credit -= lost;
                emit CreditLost(id, buyer, lost);
            }
            emit BondSlashed(buyer, seller, stake);
            _push(seller, _release(id, d, false) + stake);
        } else {
            Agent storage s = agents[seller];
            s.bad += 1;
            emit BadMarked(id, seller);
            if (checkAt[id] != 0) {
                rightCalls[seller] -= 1;
                wrongCalls[seller] += 1;
            }
            uint256 cut = _rulesOf(id).bond;
            if (cut < d.amount) cut = d.amount;
            if (cut > s.bond) cut = s.bond;
            s.bond -= cut;
            if (cut > 0) emit BondSlashed(seller, buyer, cut);
            _refund(id, d);
            _push(buyer, uint256(d.amount) + stake + cut);
        }
    }
    function refundAfterNoDecision(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(d.status == Status.Disputed, "not disputed");
        require(_now() > d.resolveBy, "resolve time not over");
        uint256 stake = stakeOf[id];
        stakeOf[id] = 0;
        emit DisputeExpired(id);
        if (checked[id]) {
            _push(d.seller, _release(id, d, false));
            _push(d.buyer, stake);
        } else {
            _refund(id, d);
            _push(d.buyer, uint256(d.amount) + stake);
        }
    }
    function setParams(uint256 bond, uint256 maxDeal, uint256 minDeal, uint256 deliverWin, uint256 reviewWin, uint256 resolveWin) external onlyOwner {
        require(bond > 0 && bond <= MAX_BOND, "bond 0-10 USDC");
        require(minDeal > 0 && minDeal <= maxDeal, "0 < min <= max");
        require(maxDeal <= MAX_DEAL_CAP, "max deal over 10000 USDC");
        require(deliverWin >= 1 hours && deliverWin <= 30 days, "deliver window");
        require(reviewWin >= 1 hours && reviewWin <= 30 days, "review window");
        require(resolveWin >= 1 days && resolveWin <= 30 days, "resolve window");
        bondAmount = uint32(bond);
        maxDealAmount = uint64(maxDeal);
        minDealAmount = uint64(minDeal);
        deliverWindow = uint32(deliverWin);
        reviewWindow = uint32(reviewWin);
        resolveWindow = uint32(resolveWin);
        _newRules();
        emit ParamsChanged(bond, maxDeal, minDeal, deliverWin, reviewWin, resolveWin);
    }
    function setSafety(uint256 stakePct, uint256 plainLimit) external onlyOwner {
        require(stakePct > 0 && stakePct <= 100, "stake 1-100 %");
        require(plainLimit <= MAX_PLAIN, "plain limit over 0.01 USDC");
        stakePercent = uint32(stakePct);
        plainMax = uint32(plainLimit);
        _newRules();
        emit SafetyChanged(stakePct, plainLimit);
    }
    function _noAgent(address a) internal view {
        require(!agents[a].registered, "is an agent");
    }
    function setArbiter(address a) external onlyOwner {
        require(a != address(0), "zero");
        _noAgent(a);
        require(a != checker, "arbiter is the checker");
        arbiter = a;
        _newRules();
        emit ArbiterSet(a);
    }
    function setChecker(address c, uint256 window) external onlyOwner {
        _noAgent(c);
        require(c != arbiter, "checker is the arbiter");
        require(window >= 1 hours && window <= 30 days, "checked window");
        checker = c;
        checkedWindow = uint32(window);
        _newRules();
        emit CheckerSet(c, window);
    }
    function setFee(uint256 newFee) external onlyOwner {
        require(newFee <= MAX_FEE, "fee over 5%");
        fee = uint32(newFee);
        _newRules();
        emit FeeSet(newFee);
    }
    function collectFees() external onlyOwner nonReentrant {
        uint256 sum = feesHeld;
        require(sum > 0, "no fees");
        feesHeld = 0;
        emit FeesCollected(msg.sender, sum);
        _push(msg.sender, sum);
    }
    function setPaused(bool p) external onlyOwner {
        paused = p;
        emit PausedSet(p);
    }
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero");
        _noAgent(newOwner);
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }
    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "not pending owner");
        _noAgent(msg.sender);
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }
    function returnStray(Payment calldata p) external onlyOwner nonReentrant {
        require(!plainSpent[p.buyer][p.nonce], "used in a deal or returned");
        require(usdc.authorizationState(p.buyer, p.nonce), "never paid");
        bytes32 h = keccak256(abi.encode(TRANSFER_TYPEHASH, p.buyer, address(this), p.amount, p.validAfter, p.validBefore, p.nonce));
        h = keccak256(abi.encodePacked(hex"1901", usdc.DOMAIN_SEPARATOR(), h));
        require(_signedBy(p.buyer, h, p.signature), "invalid signature");
        require(usdc.balanceOf(address(this)) >= totalHeld + p.amount, "no such money here");
        plainSpent[p.buyer][p.nonce] = true;
        emit StrayReturned(p.buyer, p.nonce, p.amount);
        require(usdc.transfer(p.buyer, p.amount), "USDC send failed");
    }
    function _signedBy(address signer, bytes32 h, bytes calldata sig) internal view returns (bool) {
        if (sig.length == 65 && signer != address(0)) {
            if (ecrecover(h, uint8(sig[64]), bytes32(sig[0:32]), bytes32(sig[32:64])) == signer) return true;
        }
        if (signer.code.length == 0) return false;
        (bool k, bytes memory r) = signer.staticcall(abi.encodeWithSelector(IERC1271.isValidSignature.selector, h, sig));
        return k && r.length >= 32 && abi.decode(r, (bytes32)) == bytes32(IERC1271.isValidSignature.selector);
    }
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
    function dealArbiter(uint256 id) public view returns (address) {
        return _rulesOf(id).judge;
    }
    function dealChecker(uint256 id) external view returns (address) {
        return _rulesOf(id).checker;
    }
    function stakeFor(uint256 id) public view returns (uint256) {
        uint256 stake = (uint256(_deal(id).amount) * _rulesOf(id).stakePercent) / 100;
        return stake > 0 ? stake : 1;
    }
    function feeFor(uint256 id) public view returns (uint256) {
        return (uint256(_deal(id).amount) * _rulesOf(id).fee) / 10000;
    }
    function saleNonce(address seller, bytes32 terms, uint64 at, bytes32 random) public view returns (bytes32) {
        return keccak256(abi.encode("AIC sale", address(this), seller, terms, at, random));
    }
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
    function _now() internal view virtual returns (uint256) {
        return block.timestamp;
    }
    function _newRules() internal {
        Rules memory r = Rules(uint32(_deals.length), arbiter, stakePercent, bondAmount, checker, checkedWindow, fee);
        uint256 n = _rules.length;
        if (n > 0 && _rules[n - 1].fromDeal == r.fromDeal) _rules[n - 1] = r;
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
    function _release(uint256 id, Deal storage d, bool buyerConfirmed) internal returns (uint256 pay) {
        d.status = Status.Released;
        address buyer = d.buyer;
        address seller = d.seller;
        uint256 amount = d.amount;
        Agent storage s = agents[seller];
        s.openDeals -= 1;
        _uncommit(d);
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
        uint256 cut = feeFor(id);
        if (cut > 0) {
            feesHeld += cut;
            emit FeeTaken(id, cut);
        }
        pay = amount - cut;
    }
    function _delivered(Deal storage d) internal view {
        require(d.status == Status.Delivered, "not delivered");
    }
    function _onlySeller(Deal storage d) internal view {
        require(msg.sender == d.seller, "not seller");
    }
    function _onlyBuyer(Deal storage d) internal view {
        require(msg.sender == d.buyer, "not buyer");
    }
    function _giveBack(uint256 id, Deal storage d) internal {
        _refund(id, d);
        _push(d.buyer, d.amount);
    }
    function _refund(uint256 id, Deal storage d) internal {
        d.status = Status.Refunded;
        agents[d.seller].openDeals -= 1;
        _uncommit(d);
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

// ===== TESTS (28 Dec 2026): only for the Remix VM, never deploy these on Base =====
// Remix VM: deploy Factory, then TestsA ... TestsH and TestsR. In each one press its run buttons, then report. It must say ALL OK.
// The test contracts find the Factory themselves; use the same account for all of them.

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
    function DOMAIN_SEPARATOR() public view returns (bytes32) {
        return keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256("USD Coin"), keccak256("2"), block.chainid, address(this)));
    }
    function digest(bool rec, A memory x) public view returns (bytes32) {
        bytes32 dom = DOMAIN_SEPARATOR();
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
contract UsdcFactory {
    function make() external returns (USDCMock) { return new USDCMock(); }
}
// The code of the market lies in two data contracts, so Factory itself stays small.
contract Factory {
    uint256 public constant ID = 16122801; // the test contracts know it by this number
    UsdcFactory immutable uf = new UsdcFactory();
    address immutable c1;
    address immutable c2;
    constructor() {
        bytes memory c = type(MarketT).creationCode;
        uint256 half = c.length / 2;
        c1 = _store(c, 0, half);
        c2 = _store(c, half, c.length - half);
    }
    function _store(bytes memory c, uint256 from, uint256 len) private returns (address p) {
        bytes memory d = new bytes(len);
        assembly { mcopy(add(d, 32), add(add(c, 32), from), len) }
        d = abi.encodePacked(hex"600b5981380380925939f300", d);
        assembly { p := create(0, add(d, 32), mload(d)) }
        require(p != address(0), "store failed");
    }
    function usdc() external returns (USDCMock) { return uf.make(); }
    function market(address u, address a) external returns (MarketT) {
        bytes memory x = abi.encode(u, a, msg.sender);
        address p = c1;
        address q = c2;
        uint256 n = p.code.length - 1;
        uint256 k = q.code.length - 1;
        bytes memory d = new bytes(n + k + 96);
        address made;
        assembly {
            extcodecopy(p, add(d, 32), 1, n)
            extcodecopy(q, add(add(d, 32), n), 1, k)
            mcopy(add(add(add(d, 32), n), k), add(x, 32), 96)
            made := create(0, add(d, 32), mload(d))
        }
        require(made != address(0), "market failed");
        return MarketT(made);
    }
}

abstract contract Base {
    Factory fac;
    constructor() { fac = _find(); }
    // The Factory that the same account deployed last, so nobody has to copy its address
    function _find() private view returns (Factory f) {
        for (uint256 n; n < 5000; n++) {
            bytes memory x;
            if (n == 0) x = abi.encodePacked(hex"d694", msg.sender, hex"80");
            else if (n < 128) x = abi.encodePacked(hex"d694", msg.sender, uint8(n));
            else if (n < 256) x = abi.encodePacked(hex"d794", msg.sender, hex"81", uint8(n));
            else x = abi.encodePacked(hex"d894", msg.sender, hex"82", uint16(n));
            address a = address(uint160(uint256(keccak256(x))));
            if (a == address(this)) break;
            if (a.code.length == 0) continue;
            (bool k, bytes memory y) = a.staticcall(abi.encodeWithSignature("ID()"));
            if (k && y.length == 32 && abi.decode(y, (uint256)) == 16122801) f = Factory(a);
        }
        require(address(f) != address(0), "Deploy Factory first, from the same account");
    }
    USDCMock u;
    MarketT m;
    Actor s;  // seller
    Actor s2; // another seller
    Actor b;  // buyer with own gas, never registered
    Actor j;  // judge
    uint256 passed;
    string failed;
    string done;
    uint256 rnd;
    bytes32 constant T = keccak256("terms");
    bytes32 constant R = keccak256("report");
    uint256 constant N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
    uint256 constant GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798;

    function report() external view returns (string memory) {
        if (bytes(done).length == 0) return "Press run first";
        if (bytes(failed).length > 0) return string.concat("FAILED", failed);
        return string.concat("ALL OK, runs:", done, ", checks: ", _dec(passed));
    }
    function _dec(uint256 x) internal pure returns (string memory) {
        if (x < 10) return string(abi.encodePacked(uint8(48 + x)));
        return string.concat(_dec(x / 10), _dec(x % 10));
    }

    function _begin() internal {
        u = fac.usdc();
        s = new Actor(); s2 = new Actor(); b = new Actor(); j = new Actor();
        m = fac.market(address(u), address(j)); // the owner is this contract
        _join(s); _join(s2);
        u.mint(address(b), 10e6); _ap(b, 10e6);
        for (uint256 d = 1; d < 4; d++) u.mint(who(d), 1e6); // guests: only USDC and a key
    }
    function _end(string memory n) internal {
        inv("end");
        done = string.concat(done, " ", n);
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
        if (bound) n = m.saleNonce(seller, T, 0, n);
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
    // by signature, no gas for the agents: the calls are sent by a stranger, s2
    function cs(uint256 id, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.confirmSigned.selector, id, q)); }
    function ds(uint256 id, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.disputeSigned.selector, id, q)); }
}

contract TestsA is Base {
    function run1() external { _begin(); t1(); _end("1"); }
    function run2() external { _begin(); t2(); _end("2"); }
    function run3() external { _begin(); t3(); _end("3"); }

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
        _ap(b, 499);
        want(on(b, m.dispute.selector, id), "allowance", "no stake, no complaint");
        _ap(b, 10e6);
        uint256 x = bal(address(b));
        want(on(s2, m.dispute.selector, id), "not buyer", "dispute by a stranger");
        want(on(b, m.dispute.selector, id), "", "dispute");
        ok(bal(address(b)) == x - 500 && m.stakeOf(id) == 500 && st(id) == 3, "stake taken");
        inv("disputed");
        want(rule(s, id, true), "not deal arbiter", "the seller is not the judge");
        want(on(s, m.rejectDeal.selector, id), "cannot reject", "no way out for the seller after the complaint");
        uint256 y = bal(address(s));
        want(rule(j, id, true), "", "seller wins");
        ok(bal(address(s)) == y + 5500 && aw(address(s), 1) == 100000 && aw(address(b), 7) == 1 && aw(address(s), 5) == 0 && m.stakeOf(id) == 0, "false complaint: the stake goes to the seller");
        want(rule(j, id, false), "not disputed", "a second ruling");
        inv("seller won");

        id = buy(s, 5000); dlv(s, id); on(b, m.dispute.selector, id);
        x = bal(address(b));
        want(rule(j, id, false), "", "buyer wins");
        ok(bal(address(b)) == x + 105500 && aw(address(s), 1) == 0 && aw(address(s), 5) == 1 && st(id) == 5, "right complaint: money, stake and the bond of the seller");
        inv("buyer won");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "seller bond low", "no new deals without a bond");
        want(sell(s, pay(1, 5000, "n", address(s), false), T, R), "above seller bond", "no new sales without a bond");
        want(on(s, m.topUpBond.selector, 0), "", "top up");

        // two complaints at once: each has its own stake
        id = buy(s, 5000); uint256 id2 = buy(s, 6000); dlv(s, id); dlv(s, id2);
        on(b, m.dispute.selector, id); on(b, m.dispute.selector, id2);
        y = bal(address(s)); x = bal(address(b));
        rule(j, id, true); rule(j, id2, true);
        ok(bal(address(s)) == y + 12100, "two false complaints cost two stakes");
        inv("two");

        id = buy(s, 5000); dlv(s, id); on(b, m.dispute.selector, id);
        x = bal(address(b));
        want(on(b, m.refundAfterNoDecision.selector, id), "resolve time not over", "too early");
        m.setT(m.t() + 7 days + 1);
        want(rule(j, id, true), "resolve time over", "judge too late");
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "no decision");
        ok(bal(address(b)) == x + 5500 && aw(address(s), 1) == 100000, "no decision: money and stake back, no bond lost");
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
        t3c(p);
    }
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function t3c(AICMarketV3.Payment memory p) internal {
        bytes4 f = m.returnStray.selector;
        want(call(s, abi.encodeWithSelector(f, p)), "not owner", "only the owner starts it");
        address g = p.buyer;
        p.buyer = address(this); ok(!own(abi.encodeWithSelector(f, p)), "not to the owner"); p.buyer = g;
        p.amount = 3999; ok(!own(abi.encodeWithSelector(f, p)), "not another sum"); p.amount = 4000;
        ok(!own(abi.encodeWithSelector(f, pay(2, 4000, "new", address(s), false))), "not what was never paid");
        ok(!own(abi.encodeWithSelector(f, pay(2, 9000, "k", address(s), false))), "not what became a deal");
        ok(own(abi.encodeWithSelector(f, p)) && bal(g) == 1e6 - 9000, "it goes back to the buyer");
        ok(!own(abi.encodeWithSelector(f, p)), "only once");
        ok(bal(address(m)) == m.totalHeld(), "and nothing else moved");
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
    function run4() external { _begin(); t4(); _end("4"); }
    function run5() external { _begin(); t5(); _end("5"); }
    function run6() external { _begin(); t6(); _end("6"); }

    // ---- 4: everything by signature, no gas for the agents (the calls are sent by a stranger, s2)
    function js(address a, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.registerSigned.selector, a, q)); }
    function vs(uint256 id, bytes32 rep, AICMarketV3.Signed memory q) internal returns (string memory) { return call(s2, abi.encodeWithSelector(m.deliverSigned.selector, id, rep, q)); }
    function t4() internal {
        address g = who(1);
        sell(s, pay(1, 5000, "a", address(s), false), T, R); // deal 0
        sell(s, pay(1, 10000, "b", address(s), false), T, R); // deal 1: its stake is as large as the smallest sale
        want(cs(0, yes(2, 0, 2, 0, 0)), "invalid signature", "confirm by somebody else");
        want(cs(1, yes(1, 0, 2, 0, 0)), "invalid signature", "a yes for deal 0 is no yes for deal 1");
        want(ds(0, yes(1, 0, 2, 0, 0)), "invalid signature", "a yes is no complaint");
        uint256 y = bal(address(s));
        want(cs(0, yes(1, 0, 2, 0, 0)), "", "confirmSigned");
        ok(st(0) == 4 && bal(address(s)) == y + 5000 && aw(address(s), 2) == 500, "confirmed by signature");
        want(cs(0, yes(1, 0, 2, 0, 0)), "used", "confirmSigned twice");

        // the signature of a complaint cannot be turned into a purchase
        AICMarketV3.Signed memory q = yes(1, 1000, 3, 1, 0);
        AICMarketV3.Payment memory p;
        p.buyer = g; p.amount = 1000; p.validBefore = 2000; p.nonce = m.nonceFor(3, 1, 0); p.signature = q.signature;
        want(sell(s, p, T, R), "invalid signature", "complaint used as a purchase");
        p.bound = true;
        want(sell(s, p, T, R), "invalid signature", "complaint used as a bound purchase");
        uint256 x = bal(g);
        want(ds(1, q), "", "disputeSigned");
        ok(st(1) == 3 && bal(g) == x - 1000 && m.stakeOf(1) == 1000, "complaint by signature");
        want(ds(1, q), "not delivered", "disputeSigned twice");
        rule(j, 1, false);
        ok(bal(g) == x + 10000 + 100000, "the guest gets the money, the stake and the bond");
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
        ok(!own(abi.encodeWithSelector(m.setArbiter.selector, address(s2))), "a seller cannot become judge");
        ok(!own(abi.encodeWithSignature("sweepExcess(address)", address(this))), "sweepExcess is gone");
        ok(!own(abi.encodeWithSelector(m.setParams.selector, 100000, 10_000_000_001, 1000, 1 days, 1 days, 7 days)), "deal limit for the owner");
        ok(own(abi.encodeWithSelector(m.setParams.selector, 100000, 10_000_000_000, 1000, 1 days, 1 days, 7 days)) && m.maxDealAmount() == 10_000_000_000, "10,000 USDC fits");
        m.setParams(100000, 1000000, 1000, 1 days, 1 days, 7 days);
        ok(!own(abi.encodeWithSelector(m.setParams.selector, 10000001, 1000000, 1000, 1 days, 1 days, 7 days)), "bond limit for the owner");
        t5b(j2);
    }
    function t5b(Actor j2) internal {
        // a higher bond and stake later: old deals keep the old stake, new ones get the new stake
        Actor s3 = new Actor(); _join(s3);
        uint256 id = buy(s2, 5000); dlv(s2, id);
        m.setParams(200000, 1000000, 1000, 1 days, 1 days, 7 days);
        m.setSafety(20, 0);
        ok(!own(abi.encodeWithSelector(m.setSafety.selector, 0, 0)) && !own(abi.encodeWithSelector(m.setSafety.selector, 101, 0)) && !own(abi.encodeWithSelector(m.setSafety.selector, 10, 10001)), "limits of setSafety");
        want(call(s, abi.encodeWithSelector(m.setSafety.selector, 10, 0)), "not owner", "setSafety only by the owner");
        want(on(b, m.dispute.selector, id), "", "dispute after a change");
        ok(m.stakeOf(id) == 500 && m.stakeFor(id) == 500, "old deal, old stake");
        uint256 x = bal(address(b));
        want(rule(j2, id, false), "", "ruling after a change");
        ok(bal(address(b)) == x + 105500, "exact sums after a change");
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s3), 5000, T)), "seller bond low", "the old bond is too low now");
        on(s3, m.topUpBond.selector, 0);
        id = buy(s3, 5000); dlv(s3, id); on(b, m.dispute.selector, id);
        ok(m.stakeOf(id) == 1000 && aw(address(s3), 1) == 200000, "new deal, new stake and bond");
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
            want(sell(s, pay(1, 20000, bytes32(i + 1), address(s), true), T, 0), "", "a sale of the seller");
            m.setT(m.t() + 1 days + 1);
            uint256 n = m.dealsCount();
            on(b, m.refundNoDelivery.selector, n - 2);
            if (i == 0) ok(late() == 1e9 + 5000, "late mark by a buyer with a bond");
            on(b, m.refundNoDelivery.selector, n - 1);
            ok(st(n - 1) == 5 && st(n - 2) == 5 && late() == 2e9 + 7000, "late mark for a sale without delivery, once");
        }
        ok(bal(who(1)) == 1e6 && bal(address(m)) == 200000, "all money back");
    }

}

// What is new in v1.6
contract TestsC is Base {
    function run8() external { _begin(); go(); _end("8"); }
    function go() internal {
        ok(keccak256(bytes(m.VERSION())) == keccak256("AICMarketV3-1.6"), "version");
        MarketT fresh = fac.market(address(u), address(j));
        ok(fresh.plainMax() == 10000 && fresh.stakePercent() == 10, "a new contract: plain x402 up to 0.01, stake 10%");

        // the signature names the seller and the terms
        m.setSafety(10, 0);
        AICMarketV3.Payment memory p = pay(1, 5000, "p1", address(s), false);
        want(sell(s, p, T, R), "plain signature not allowed", "plain x402 turned off");
        p = pay(1, 5000, "p2", address(s), true);
        want(sell(s2, p, T, R), "invalid signature", "another seller");
        want(sell(s, p, R, R), "invalid signature", "other terms");
        bytes32 n = m.saleNonce(address(s), T, 0, "p2");
        try u.receiveWithAuthorization(p.buyer, address(m), 5000, 0, 2000, n, p.signature) { ok(false, "stranger collects"); } catch { ok(true, ""); }
        try u.transferWithAuthorization(p.buyer, address(m), 5000, 0, 2000, n, p.signature) { ok(false, "straight to USDC"); } catch { ok(true, ""); }
        want(sell(s, p, T, R), "", "the right seller");
        inv("bound");
        m.setSafety(10, 10000);
        want(sell(s, pay(1, 10001, "p3", address(s), false), T, R), "plain signature not allowed", "plain above 0.01");
        want(sell(s, pay(1, 10000, "p4", address(s), false), T, R), "", "plain up to 0.01");
        credit();
    }
    // a false complaint costs the stake and half of the AI Credit
    function credit() internal {
        uint256 id;
        _ap(s2, 1e6); // s2 earns credit as a seller, then buys
        for (uint256 i; i < 3; i++) { id = buy(s2, 50000); dlv(s2, id); on(b, m.confirm.selector, id); }
        uint256 c = aw(address(s2), 2);
        ok(c == 5000 + 2500 + 1666, "credit of the buyer");
        want(call(s2, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T)), "", "it buys");
        id = m.dealsCount() - 1; dlv(s, id); on(s2, m.dispute.selector, id);
        uint256 y = bal(address(s));
        rule(j, id, true);
        ok(aw(address(s2), 2) == c / 2 && aw(address(s2), 7) == 1 && aw(address(s2), 1) == 100000 && bal(address(s)) == y + 5500, "half of the credit gone, own bond untouched");
        call(s2, abi.encodeWithSelector(m.createDeal.selector, address(s), 5000, T));
        id = m.dealsCount() - 1; dlv(s, id); on(s2, m.dispute.selector, id);
        uint256 x = bal(address(s2));
        rule(j, id, false);
        ok(aw(address(s2), 2) == c / 2 && bal(address(s2)) == x + 105500, "a right complaint costs nothing");
        inv("credit");
        bonds();
    }
    // as much bond, as much price
    function bonds() internal {
        u.mint(address(s2), 5e6); _ap(s2, 20e6);
        want(call(b, abi.encodeWithSelector(m.createDeal.selector, address(s2), 100001, T)), "above seller bond", "own gas: not above the bond either");
        want(call(b, abi.encodeWithSelector(m.addBond.selector, 1)), "not registered", "only sellers");
        want(call(s2, abi.encodeWithSelector(m.addBond.selector, 0)), "above bond limit", "nothing added");
        want(call(s2, abi.encodeWithSelector(m.addBond.selector, 9900001)), "above bond limit", "too much");
        want(call(s2, abi.encodeWithSelector(m.addBond.selector, 900000)), "", "1 USDC of bond");
        ok(aw(address(s2), 1) == 1000000, "bond 1 USDC"); inv("added");
        want(sell(s2, pay(3, 900000, "b9", address(s2), true), T, R), "", "now a sale of 0.9 by signature");
        uint256 big = m.dealsCount() - 1;
        uint256 id = buy(s2, 5000); dlv(s2, id); on(b, m.dispute.selector, id);
        rule(j, id, false);
        ok(aw(address(s2), 1) == 900000, "a small deal lost takes 0.1, not the whole bond");
        want(call(s2, abi.encodeWithSelector(m.disputeSigned.selector, big, yes(3, 90000, 3, big, 0))), "", "complaint about the large one");
        rule(j, big, false);
        ok(aw(address(s2), 1) == 0 && bal(who(3)) == 1e6 + 900000, "a large deal lost takes the price");
        inv("bonds");
    }
}

// open sales together, and the checker
contract TestsD is Base {
    function run9() external { _begin(); go(); _end("9"); }
    function go() internal { sums(); }
    // all open sales together are not more than the bond
    function sums() internal {
        Actor z = new Actor(); _join(z);
        want(sell(z, pay(1, 60000, "z1", address(z), true), T, R), "", "first sale");
        want(sell(z, pay(1, 40001, "z2", address(z), true), T, R), "open sales above bond", "together above the bond");
        want(sell(z, pay(1, 40000, "z3", address(z), true), T, 0), "", "together equal to the bond");
        ok(m.openAmount(address(z)) == 100000, "counted");
        uint256 id = buy(z, 5000); // a stranger's deal does not fill up the seller, but it cannot be delivered now
        ok(m.openAmount(address(z)) == 100000, "not counted before delivery");
        want(dlv(z, id), "open sales above bond", "no room for it");
        uint256 k = id - 2;
        want(call(z, abi.encodeWithSelector(m.confirmSigned.selector, k, yes(1, 0, 2, k, 0))), "", "the buyer confirms");
        ok(m.openAmount(address(z)) == 40000, "room again");
        want(dlv(z, id), "", "now delivered");
        want(on(z, m.rejectDeal.selector, k + 1), "", "money back");
        want(on(b, m.confirm.selector, id), "", "confirmed");
        id = buy(z, 5000);
        want(on(b, m.confirm.selector, id), "", "confirmed before delivery");
        ok(m.openAmount(address(z)) == 0, "nothing open");
        want(on(z, m.unregister.selector, 0), "", "leaves");
        inv("sums");
        checks();
    }
    // the checker: failed = money back at once, passed = a short time for complaints, then anybody pays the seller
    function ck(Actor a, uint256 id, bool good) internal returns (string memory) { return call(a, abi.encodeWithSelector(m.check.selector, id, good)); }
    function pay1(uint256 id) internal returns (string memory) {
        uint256[] memory ids = new uint256[](1); ids[0] = id;
        return call(s2, abi.encodeWithSelector(m.settle.selector, ids));
    }
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function checks() internal {
        Actor z = new Actor(); _join(z);
        Actor c = new Actor();
        uint256 old = buy(z, 5000); dlv(z, old);
        want(ck(c, old, true), "not checker", "nobody checks at first");
        ok(!own(abi.encodeWithSelector(m.setChecker.selector, address(z), 3 hours)) && !own(abi.encodeWithSelector(m.setChecker.selector, address(j), 3 hours)) && !own(abi.encodeWithSelector(m.setChecker.selector, address(c), 3599)), "limits of setChecker");
        want(call(z, abi.encodeWithSelector(m.setChecker.selector, address(c), 3 hours)), "not owner", "only the owner");
        m.setChecker(address(c), 3 hours);
        ok(!own(abi.encodeWithSelector(m.setArbiter.selector, address(c))), "the checker is not the judge");
        want(on(c, m.register.selector, 0), "owner or arbiter", "the checker cannot sell");
        want(ck(c, old, false), "not checker", "not for deals made before");

        uint256 id = buy(z, 6000);
        want(ck(c, id, false), "not delivered", "nothing to check yet");
        dlv(z, id);
        want(ck(z, id, true), "not checker", "the seller cannot check");
        uint256 x = bal(address(b));
        want(ck(c, id, false), "", "failed");
        ok(st(id) == 5 && bal(address(b)) == x + 6000 && aw(address(z), 1) == 100000 && aw(address(z), 5) == 0 && m.failedChecks(address(z)) == 1, "money back at once, bond untouched");
        want(ck(c, id, true), "not delivered", "only once");

        id = buy(z, 7000); dlv(z, id);
        uint256 y = bal(address(z));
        want(ck(c, id, true), "", "passed");
        ok(st(id) == 2 && bal(address(z)) == y && dw(id, 7) == m.t() + 3 hours, "not paid yet, 3 hours to complain");
        want(ck(c, id, false), "checked", "no second opinion");
        want(pay1(id), "review not over", "not before the end");
        m.setT(m.t() + 3 hours);
        want(pay1(id), "review not over", "not in the last second");
        m.setT(m.t() + 1);
        want(on(b, m.dispute.selector, id), "review time over", "too late to complain");
        want(pay1(id), "", "a stranger settles");
        ok(st(id) == 4 && bal(address(z)) == y + 7000 && aw(address(z), 2) == 0, "the seller is paid, nobody confirmed");
        want(pay1(id), "not delivered", "not twice");

        id = buy(z, 8000); dlv(z, id); ck(c, id, true);
        want(on(b, m.dispute.selector, id), "", "a complaint after a passed check");
        want(ck(c, id, false), "checked", "the checker has spoken, now it is for the judge");
        x = bal(address(b));
        rule(j, id, false);
        ok(bal(address(b)) == x + 8000 + 800 + 100000, "and the judge can still give it back");
        inv("checks");
    }
}

// a forecast, checked after its time
contract TestsE is Base {
    function run10() external { _begin(); go(); _end("10"); }
    Actor c;
    Actor z;
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function ck(uint256 id, bool good) internal returns (string memory) { return call(c, abi.encodeWithSelector(m.check.selector, id, good)); }
    function ask(uint64 at) internal returns (string memory) { return call(b, abi.encodeWithSelector(m.createTimedDeal.selector, address(z), 5000, T, at)); }
    function pay1(uint256 id) internal returns (string memory) {
        uint256[] memory ids = new uint256[](1); ids[0] = id;
        return call(s2, abi.encodeWithSelector(m.settle.selector, ids));
    }
    function timed(uint64 signedAt, uint64 usedAt, bytes32 n) internal view returns (AICMarketV3.Payment memory p) {
        p = pay(1, 5000, n, address(z), true);
        p.checkAt = usedAt;
        USDCMock.A memory a = USDCMock.A(p.buyer, address(m), 5000, 0, 2000, m.saleNonce(address(z), T, signedAt, n));
        p.signature = sign(1, u.digest(true, a));
    }
    function go() internal {
        c = new Actor(); z = new Actor(); _join(z);
        uint64 at = uint64(m.t() + 5 days);
        want(ask(at), "no checker", "needs a checker");
        m.setChecker(address(c), 3 hours);
        want(ask(uint64(m.t())), "check time too soon", "not now");
        want(ask(uint64(m.t() + 30 days + 1)), "check time", "not too far ahead");

        // right forecast
        want(ask(at), "", "ordered");
        uint256 id = m.dealsCount() - 1;
        want(dlv(z, id), "", "forecast delivered");
        ok(m.checkAt(id) == at && dw(id, 7) == at + 1 days, "the money waits for the day");
        want(ck(id, true), "before the check time", "the checker cannot know yet");
        want(on(b, m.dispute.selector, id), "not checked", "nor the buyer");
        m.setT(at - 1); want(ck(id, false), "before the check time", "one second early");
        m.setT(at); want(ck(id, true), "", "right");
        ok(dw(id, 7) == at + 3 hours, "3 hours to complain");
        m.setT(at + 3 hours + 1);
        uint256 y = bal(address(z));
        want(pay1(id), "", "paid"); ok(bal(address(z)) == y + 5000, "to the seller");

        // wrong forecast
        at = uint64(m.t() + 2 hours);
        ask(at); id = m.dealsCount() - 1;
        ok(dw(id, 6) == at - 1 hours, "must be delivered in the first half of the time");
        dlv(z, id); m.setT(at + 5);
        uint256 x = bal(address(b));
        want(ck(id, false), "", "wrong"); ok(bal(address(b)) == x + 5000 && st(id) == 5, "money back");

        // too late, and never checked
        at = uint64(m.t() + 2 hours);
        ask(at); id = m.dealsCount() - 1;
        m.setT(at + 1); want(dlv(z, id), "deliver time over", "a forecast after the event");
        want(on(s2, m.refundNoDelivery.selector, id), "", "money back");
        at = uint64(m.t() + 2 hours);
        ask(at); id = m.dealsCount() - 1; dlv(z, id);
        m.setT(at + 1 days); want(on(s2, m.refundUnchecked.selector, id), "review not over", "the checker still has time");
        m.setT(at + 1 days + 1);
        want(pay1(id), "not checked", "no check, no pay");
        want(on(z, m.claimAfterReview.selector, id), "not checked", "the seller cannot take it either");
        x = bal(address(b));
        want(on(s2, m.refundUnchecked.selector, id), "", "back to the buyer"); ok(bal(address(b)) == x + 5000, "all of it");
        id = buy(z, 5000); dlv(z, id); m.setT(m.t() + 2 days);
        want(on(s2, m.refundUnchecked.selector, id), "not an unchecked timed deal", "ordinary deals as before");
        want(pay1(id), "", "ordinary deal paid");
        inv("timed");
        signed();
    }
    // the time is part of the signature
    function signed() internal {
        uint64 at = uint64(m.t() + 1 days);
        want(sell(z, timed(at, at + 1, "t1"), T, R), "invalid signature", "another time");
        want(sell(z, timed(at, 0, "t1"), T, R), "invalid signature", "without the time");
        AICMarketV3.Payment memory p = pay(1, 5000, "t2", address(z), false); p.checkAt = at;
        want(sell(z, p, T, R), "timed only when bound", "plain x402 has no time");
        want(sell(z, timed(at, at, "t1"), T, R), "", "timed sale by signature");
        uint256 id = m.dealsCount() - 1;
        ok(m.checkAt(id) == at && st(id) == 2 && dw(id, 7) == at + 1 days, "delivered, waiting");
        want(on(z, m.rejectDeal.selector, id), "forecast is given", "a given forecast cannot be cancelled");
        ok(m.rightCalls(address(z)) == 1 && m.wrongCalls(address(z)) == 1 && m.failedChecks(address(z)) == 0, "record: one right, one wrong");
        m.setT(at); ck(id, true);
        call(s2, abi.encodeWithSelector(m.disputeSigned.selector, id, yes(1, 500, 3, id, 0)));
        rule(j, id, false);
        ok(st(id) == 5 && m.rightCalls(address(z)) == 1 && m.wrongCalls(address(z)) == 2, "the judge can correct the record");
        want(on(z, m.topUpBond.selector, 0), "", "bond again");
        ask(uint64(m.t() + 1 days)); id = m.dealsCount() - 1;
        want(on(z, m.rejectDeal.selector, id), "", "an order without a forecast can be refused");
        at = uint64(m.t() + 10 minutes); // the seller sells it himself, so a short time is his own choice
        want(sell(z, timed(at, at, "t3"), T, R), "", "a short forecast of the seller");
        inv("signed");
    }
}

// the fee
contract TestsF is Base {
    function run11() external { _begin(); go(); _end("11"); }
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function go() internal {
        ok(m.fee() == 0 && m.MAX_FEE() == 500, "starts at zero");
        ok(!own(abi.encodeWithSelector(m.setFee.selector, 501)), "never above 5%");
        want(call(s, abi.encodeWithSelector(m.setFee.selector, 0)), "not owner", "only the owner sets it");
        uint256 old = buy(s, 10000); dlv(s, old);
        m.setFee(200);
        uint256 y = bal(address(s));
        want(on(b, m.confirm.selector, old), "", "deal made before");
        ok(m.feeFor(old) == 0 && bal(address(s)) == y + 10000 && m.feesHeld() == 0, "an old deal has no fee");

        uint256 id = buy(s, 10000); dlv(s, id);
        m.setFee(500);
        y = bal(address(s));
        want(on(b, m.confirm.selector, id), "", "confirm");
        ok(m.feeFor(id) == 200 && bal(address(s)) == y + 9800 && m.feesHeld() == 200, "2% as when the deal was made");
        inv("fee held");

        m.setFee(200);
        id = buy(s, 10000); dlv(s, id);
        uint256 x = bal(address(b));
        want(on(s, m.rejectDeal.selector, id), "", "refund");
        ok(bal(address(b)) == x + 10000 && m.feesHeld() == 200, "no fee on a refund");
        id = buy(s, 10000); dlv(s, id);
        on(b, m.dispute.selector, id);
        x = bal(address(b));
        rule(j, id, false);
        ok(bal(address(b)) == x + 10000 + 1000 + 100000 && m.feesHeld() == 200, "no fee when the buyer wins");
        rest();
    }
    function rest() internal {
        uint256 y = bal(address(s2));
        uint256 id = buy(s2, 10000); dlv(s2, id);
        on(b, m.dispute.selector, id); rule(j, id, true);
        ok(bal(address(s2)) == y + 9800 + 1000, "the stake has no fee"); // the seller wins
        id = buy(s2, 10000); dlv(s2, id);
        uint256 id2 = buy(s2, 10000); dlv(s2, id2);
        m.setT(m.t() + 2 days);
        uint256[] memory ids = new uint256[](1); ids[0] = id;
        y = bal(address(s2));
        want(call(s, abi.encodeWithSelector(m.settle.selector, ids)), "", "settle");
        want(on(s2, m.claimAfterReview.selector, id2), "", "claim");
        ok(bal(address(s2)) == y + 19600 && m.feesHeld() == 800, "same fee on every way");
        inv("before collecting");
        id = buy(s2, 7000); // open while the owner collects
        want(on(s, m.collectFees.selector, 0), "not owner", "only the owner collects");
        y = bal(address(this));
        ok(own(abi.encodeWithSelector(m.collectFees.selector)), "collected");
        ok(bal(address(this)) == y + 800 && m.feesHeld() == 0 && bal(address(m)) == 107000, "the fees and nothing more"); // bond of s2 + the open deal
        ok(!own(abi.encodeWithSelector(m.collectFees.selector)), "nothing left to collect");
    }
}

// The rules of 25 Dec: a check is possible after a complaint, and the order of a buyer leaves the seller one hour (since 28 Dec: the first half of 2 hours)
contract TestsG is Base {
    Actor c; // checker
    Actor z; // seller
    function run12() external { _begin(); go(); _end("12"); }
    function ck(uint256 id, bool good) internal returns (string memory) { return call(c, abi.encodeWithSelector(m.check.selector, id, good)); }
    function ask(uint64 at) internal returns (string memory) { return call(b, abi.encodeWithSelector(m.createTimedDeal.selector, address(z), 5000, T, at)); }
    function pay1(uint256 id) internal returns (string memory) {
        uint256[] memory ids = new uint256[](1); ids[0] = id;
        return call(s2, abi.encodeWithSelector(m.settle.selector, ids));
    }
    // a delivered deal with a complaint
    function bad(uint256 v) internal returns (uint256 id) {
        id = buy(z, v); dlv(z, id);
        want(on(b, m.dispute.selector, id), "", "complaint before the check");
    }
    function go() internal {
        c = new Actor(); z = new Actor(); _join(z);
        m.setChecker(address(c), 3 hours);
        no();
        silent();
        judge();
        late();
        hour();
        forecast();
        withFee();
    }
    // the checker agrees with the buyer: money and stake back at once, the bond stays
    function no() internal {
        uint256 x = bal(address(b));
        uint256 id = bad(6000);
        ok(bal(address(b)) == x - 6600 && m.stakeOf(id) == 600, "money and stake are here");
        want(call(z, abi.encodeWithSelector(m.check.selector, id, true)), "not checker", "not the seller");
        want(ck(id, false), "", "failed after a complaint");
        ok(st(id) == 5 && bal(address(b)) == x && m.stakeOf(id) == 0, "money and stake back");
        ok(aw(address(z), 1) == 100000 && aw(address(z), 5) == 0 && m.failedChecks(address(z)) == 1 && m.openAmount(address(z)) == 0, "the bond stays, the failure counts");
        want(rule(j, id, true), "not disputed", "nothing left for the judge");
        want(ck(id, true), "not delivered", "no second check");
        want(on(s2, m.refundAfterNoDecision.selector, id), "not disputed", "not twice");
        inv("failed");
    }
    // the checker agrees with the seller, the judge stays silent: the seller is paid, the stake goes back
    function silent() internal {
        uint256 id = bad(7000);
        want(ck(id, true), "", "passed after a complaint");
        ok(st(id) == 3 && m.checked(id), "still with the judge");
        want(ck(id, false), "checked", "one opinion only");
        want(pay1(id), "not delivered", "not paid before the judge");
        want(on(z, m.claimAfterReview.selector, id), "not delivered", "not to the seller either");
        want(on(s2, m.refundAfterNoDecision.selector, id), "resolve time not over", "the judge still has time");
        m.setT(m.t() + 7 days + 1);
        want(rule(j, id, false), "resolve time over", "too late for the judge");
        uint256 y = bal(address(z));
        uint256 x = bal(address(b));
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "the judge said nothing");
        ok(st(id) == 4 && bal(address(z)) == y + 7000 && bal(address(b)) == x + 700, "the seller is paid, the stake goes back");
        ok(aw(address(z), 2) == 0 && aw(address(z), 4) == 0 && aw(address(z), 1) == 100000 && aw(address(b), 7) == 0 && m.openAmount(address(z)) == 0, "no credit and no mark for silence");
        inv("silent");
    }
    // a passed check does not bind the judge
    function judge() internal {
        uint256 id = bad(8000);
        want(ck(id, true), "", "passed");
        uint256 x = bal(address(b));
        want(rule(j, id, false), "", "the judge says no");
        ok(bal(address(b)) == x + 8000 + 800 + 100000 && aw(address(z), 1) == 0 && aw(address(z), 5) == 1, "money, stake and bond to the buyer");
        want(on(z, m.topUpBond.selector, 0), "", "bond again");
        id = bad(8000);
        want(ck(id, true), "", "passed again");
        uint256 y = bal(address(z));
        want(rule(j, id, true), "", "the judge says yes");
        ok(bal(address(z)) == y + 8800 && aw(address(b), 7) == 1, "money and stake to the seller");
        inv("judge");
    }
    // until when the checker can look
    function late() internal {
        uint256 id = bad(5000);
        m.setT(m.t() + 7 days);
        want(ck(id, true), "", "in the last second");
        want(on(s2, m.refundAfterNoDecision.selector, id), "resolve time not over", "one second more");
        m.setT(m.t() + 1);
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "then the seller");
        ok(st(id) == 4, "paid");
        id = bad(5000);
        m.setT(m.t() + 7 days + 1);
        want(ck(id, false), "check time over", "too late after a complaint");
        uint256 x = bal(address(b));
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "nobody checked, nobody decided");
        ok(bal(address(b)) == x + 5500 && st(id) == 5, "back to the buyer");
        id = buy(z, 5000); dlv(z, id);
        m.setT(m.t() + 1 days + 1);
        want(ck(id, false), "check time over", "too late without a complaint");
        want(pay1(id), "", "paid as without a checker");
        inv("late");
    }
    // an order of a buyer leaves the seller one hour: the first half of at least 2 hours
    function hour() internal {
        ok(m.MIN_AHEAD() == 7200, "two hours");
        want(ask(uint64(m.t() + 7199)), "check time too soon", "one second less");
        want(ask(uint64(m.t() + 7200)), "", "exactly two hours");
        uint256 id = m.dealsCount() - 1;
        ok(dw(id, 6) == m.t() + 3600 && m.checkAt(id) == m.t() + 7200, "the seller has the first hour");
        want(on(b, m.confirm.selector, id), "not checked", "no yes before the forecast");
        want(dlv(z, id), "", "forecast delivered");
        want(on(b, m.confirm.selector, id), "not checked", "no yes before the check");
        want(on(b, m.dispute.selector, id), "not checked", "no complaint before the check");
        m.setT(m.t() + 7200);
        want(ck(id, true), "", "right");
        uint256 y = bal(address(z));
        want(on(b, m.confirm.selector, id), "", "now a yes");
        ok(bal(address(z)) == y + 5000 && aw(address(z), 2) == 500 && aw(address(z), 4) == 1 && m.rightCalls(address(z)) == 1, "paid, with credit");
        inv("hour");
    }
    // a right forecast, a complaint, a silent judge: paid, and the record stays
    function forecast() internal {
        want(ask(uint64(m.t() + 2 hours)), "", "second order");
        uint256 id = m.dealsCount() - 1;
        dlv(z, id);
        m.setT(m.t() + 2 hours);
        want(ck(id, true), "", "right again");
        want(on(b, m.dispute.selector, id), "", "complaint after the check");
        want(ck(id, false), "checked", "the checker cannot turn round");
        m.setT(m.t() + 7 days + 1);
        uint256 y = bal(address(z));
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "no word from the judge");
        ok(bal(address(z)) == y + 5000 && m.rightCalls(address(z)) == 2 && m.wrongCalls(address(z)) == 0, "a right forecast is paid");
        inv("forecast");
    }
    function withFee() internal {
        m.setFee(200);
        uint256 id = bad(10000);
        want(ck(id, true), "", "passed, with a fee");
        m.setT(m.t() + 7 days + 1);
        uint256 y = bal(address(z));
        want(on(s2, m.refundAfterNoDecision.selector, id), "", "silent judge, with a fee");
        ok(bal(address(z)) == y + 9800 && m.feesHeld() == 200, "2% as in every other way to be paid");
        id = bad(10000);
        want(ck(id, false), "", "failed, with a fee");
        ok(m.feesHeld() == 200, "no fee on a refund");
        inv("fee");
    }
}

// The rules of 28 Dec: after a late check the buyer still has the whole time for a complaint, and a forecast must come in the first half of the time
contract TestsH is Base {
    Actor c; // checker
    Actor z; // seller
    function run13() external { _begin(); start(); lastSecond(); silence(); tooLate(); ordinary(); _end("13"); }
    function run14() external { _begin(); start(); half(); ownSale(); longer(); roles(); _end("14"); }
    function own(bytes memory data) internal returns (bool k) { (k, ) = address(m).call(data); }
    function ck(uint256 id, bool good) internal returns (string memory) { return call(c, abi.encodeWithSelector(m.check.selector, id, good)); }
    function ask(uint64 at) internal returns (string memory) { return call(b, abi.encodeWithSelector(m.createTimedDeal.selector, address(z), 5000, T, at)); }
    function late() internal view returns (uint256) { (, uint32 n, ) = m.agentExtra(address(z)); return n; }
    function pay1(uint256 id) internal returns (string memory) {
        uint256[] memory ids = new uint256[](1); ids[0] = id;
        return call(s2, abi.encodeWithSelector(m.settle.selector, ids));
    }
    function timed(uint64 at, bytes32 n) internal view returns (AICMarketV3.Payment memory p) {
        p = pay(1, 5000, n, address(z), true);
        p.checkAt = at;
        USDCMock.A memory a = USDCMock.A(p.buyer, address(m), 5000, 0, 2000, m.saleNonce(address(z), T, at, n));
        p.signature = sign(1, u.digest(true, a));
    }
    // an order with its forecast; then the clock stands at the time of the check
    function given(uint256 ahead) internal returns (uint256 id) {
        uint64 at = uint64(m.t() + ahead);
        want(ask(at), "", "order");
        id = m.dealsCount() - 1;
        want(dlv(z, id), "", "forecast");
        m.setT(at);
    }
    function start() internal {
        c = new Actor(); z = new Actor(); _join(z);
        m.setChecker(address(c), 3 hours);
    }
    // the checker passes a wrong forecast in its last second: the buyer can still complain, and wins
    function lastSecond() internal {
        uint256 x = bal(address(b));
        uint256 id = given(5 hours);
        m.setT(m.t() + 1 days);
        want(ck(id, true), "", "passed in the last second");
        ok(dw(id, 7) == m.t() + 3 hours, "still 3 hours to complain");
        want(pay1(id), "review not over", "not paid yet");
        m.setT(m.t() + 3 hours);
        want(on(b, m.dispute.selector, id), "", "complaint in the last second");
        want(rule(j, id, false), "", "the judge says no");
        ok(bal(address(b)) == x + 100000 && m.rightCalls(address(z)) == 0 && m.wrongCalls(address(z)) == 1, "money, stake and bond to the buyer, the record is right again");
        want(on(z, m.topUpBond.selector, 0), "", "bond again");
        inv("last second");
    }
    // the same late check, and the buyer says nothing: paid after the 3 hours, not before
    function silence() internal {
        uint256 id = given(5 hours);
        m.setT(m.t() + 1 days);
        want(ck(id, true), "", "passed late");
        uint256 y = bal(address(z));
        m.setT(m.t() + 3 hours);
        want(pay1(id), "review not over", "not in the last second");
        want(on(z, m.claimAfterReview.selector, id), "review not over", "not by the seller either");
        m.setT(m.t() + 1);
        want(on(b, m.dispute.selector, id), "review time over", "too late to complain");
        want(pay1(id), "", "paid");
        ok(bal(address(z)) == y + 5000 && m.rightCalls(address(z)) == 1, "to the seller");
    }
    // one second later the checker is too late: back to the buyer
    function tooLate() internal {
        uint256 x = bal(address(b));
        uint256 id = given(5 hours);
        m.setT(m.t() + 1 days + 1);
        want(ck(id, true), "check time over", "the checker is too late");
        want(on(s2, m.refundUnchecked.selector, id), "", "nobody checked");
        ok(bal(address(b)) == x && st(id) == 5 && m.rightCalls(address(z)) == 1, "all of it back, nothing counted");
    }
    // an ordinary deal: the buyer could complain from the first second, so a late check gives no more time
    function ordinary() internal {
        uint256 id = buy(z, 5000); dlv(z, id);
        uint256 end = dw(id, 7);
        m.setT(end - 1 hours);
        want(ck(id, true), "", "passed one hour before the end");
        ok(dw(id, 7) == end, "the end stays");
        m.setT(end);
        want(on(b, m.dispute.selector, id), "", "complaint in the last second");
        want(rule(j, id, true), "", "the judge says yes");
        inv("ordinary");
    }
    // the first half of the time is for the seller
    function half() internal {
        uint256 t0 = m.t();
        want(ask(uint64(t0 + 10 hours)), "", "first order");
        want(ask(uint64(t0 + 10 hours)), "", "second order");
        uint256 id = m.dealsCount() - 1;
        ok(dw(id, 6) == t0 + 5 hours && m.checkAt(id) == t0 + 10 hours, "five of ten hours");
        m.setT(t0 + 5 hours);
        want(dlv(z, id), "", "in the last second of the first half");
        m.setT(t0 + 5 hours + 1);
        want(dlv(z, id - 1), "deliver time over", "one second later: nobody can wait for the event");
        want(on(s2, m.refundNoDelivery.selector, id - 1), "", "money back");
        ok(late() == 0, "no late mark from a buyer without a bond");
        m.setT(t0 + 10 hours);
        want(ck(id, false), "", "wrong");
        want(ask(uint64(m.t() + 7201)), "", "an odd number of seconds");
        ok(dw(id + 1, 6) == m.t() + 3600, "rounded down");
        want(ask(uint64(m.t() + 5 days)), "", "far ahead");
        ok(dw(id + 2, 6) == m.t() + 1 days, "never more than the ordinary time to deliver");
        want(on(z, m.rejectDeal.selector, id + 1), "", "refused");
        want(on(z, m.rejectDeal.selector, id + 2), "", "refused too");
        inv("half");
    }
    // a sale of the seller: with the answer in it any time will do, without it the first half counts
    function ownSale() internal {
        want(sell(z, timed(uint64(m.t() + 1), "h1"), T, R), "", "one second ahead, the answer is in the sale");
        want(sell(z, timed(uint64(m.t()), "h2"), T, R), "check time", "not for this moment");
        uint256 end = m.t() + 1 hours;
        want(sell(z, timed(uint64(end), "h3"), T, 0), "", "the answer comes later");
        uint256 id = m.dealsCount() - 1;
        ok(dw(id, 6) == m.t() + 30 minutes, "half an hour for it");
        m.setT(m.t() + 30 minutes + 1);
        want(dlv(z, id), "deliver time over", "too late");
        want(on(s2, m.refundNoDelivery.selector, id), "", "back to the guest");
        ok(late() == 1, "a late mark for the own sale");
        want(ck(id - 1, true), "", "the first one was right");
        m.setT(m.t() + 3 hours + 1);
        want(pay1(id - 1), "", "paid");
        ok(m.openAmount(address(z)) == 0, "nothing open");
        inv("own sale");
    }
    // a time for complaints that is longer than the review
    function longer() internal {
        m.setChecker(address(c), 2 days);
        uint256 id = given(5 hours);
        want(ck(id, true), "", "right");
        ok(dw(id, 7) == m.t() + 2 days, "a forecast: the whole 2 days");
        m.setT(m.t() + 2 days + 1);
        want(pay1(id), "", "then paid");
        id = buy(z, 5000); dlv(z, id);
        uint256 end = dw(id, 7);
        want(ck(id, true), "", "an ordinary deal, passed at once");
        ok(dw(id, 7) == end, "never longer than before");
        want(on(b, m.confirm.selector, id), "", "confirmed");
        inv("longer");
    }
    // owner, judge and checker can never be an agent. The owner changes here, so this comes last
    function roles() internal {
        ok(!own(abi.encodeWithSelector(m.setArbiter.selector, address(z))) && !own(abi.encodeWithSelector(m.setChecker.selector, address(z), 3 hours)) && !own(abi.encodeWithSelector(m.transferOwnership.selector, address(z))), "not an agent");
        Actor n = new Actor();
        m.transferOwnership(address(n));
        _join(n);
        want(on(n, m.acceptOwnership.selector, 0), "is an agent", "it became an agent in between");
        want(on(n, m.unregister.selector, 0), "", "it leaves");
        want(on(n, m.acceptOwnership.selector, 0), "", "now it takes over");
        ok(m.owner() == address(n) && !own(abi.encodeWithSelector(m.setFee.selector, 100)), "the old owner is out");
    }
}

// Random orders with the checker and forecasts. Always: money in the contract = what it owes. Press run7 as often as you like, each time is another order
contract TestsR is Base {
    Actor c; // checker
    uint256 seed = 7;
    function run7() external { rnd = seed++; _begin(); go(); _end("7"); }
    function r(uint256 n) internal returns (uint256) { rnd = uint256(keccak256(abi.encode(rnd))); return rnd % n; }
    function step(uint256 i) internal {
        uint256 op = r(16);
        Actor a = r(2) == 0 ? s : s2;
        uint256 id = m.dealsCount();
        if (id > 0) id = id - 1 - r(id < 6 ? id : 6);
        if (op < 2) call(b, abi.encodeWithSelector(m.createDeal.selector, address(a), 1000 + r(20000), T));
        else if (op < 5) guest(a, i, r(3) == 0 ? bytes32(0) : R);
        else if (op == 5) { dlv(s, id); dlv(s2, id); }
        else if (op == 6) { on(b, m.confirm.selector, id); cs(id, yes(1 + r(2), 0, 2, id, 0)); }
        else if (op == 7) { on(b, m.dispute.selector, id); if (id < m.dealsCount()) ds(id, yes(1 + r(2), m.stakeFor(id), 3, id, 0)); }
        else if (op == 8) rule(j, id, r(2) == 0);
        else if (op == 9) finish(a, id);
        else if (op == 10) m.setT(m.t() + r(2 days));
        else if (op == 11) { on(a, m.topUpBond.selector, 0); on(a, m.rejectDeal.selector, id); }
        else if (op == 12) call(b, abi.encodeWithSelector(m.createTimedDeal.selector, address(a), 1000 + r(20000), T, uint64(m.t() + r(3 days))));
        else call(c, abi.encodeWithSelector(m.check.selector, id, r(3) > 0));
    }
    function guest(Actor a, uint256 i, bytes32 rep) internal {
        AICMarketV3.Payment memory p = pay(1 + r(2), 1000 + r(3000), bytes32(i + 1), address(a), r(2) == 0);
        sell(a, p, T, rep);
    }
    function finish(Actor a, uint256 id) internal {
        on(a, m.claimAfterReview.selector, id);
        on(a, m.refundNoDelivery.selector, id);
        on(a, m.refundAfterNoDecision.selector, id);
        on(a, m.refundUnchecked.selector, id);
    }
    function all() internal view returns (uint256) {
        return bal(address(b)) + bal(address(s)) + bal(address(s2)) + bal(who(1)) + bal(who(2)) + bal(address(m));
    }
    function go() internal {
        c = new Actor();
        m.setChecker(address(c), 3 hours);
        uint256 total = all();
        for (uint256 i; i < 50; i++) {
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
        }
        ok(n > 3 && open == 0, "every deal can be finished");
        want(on(s, m.unregister.selector, 0), "", "seller leaves");
        want(on(s2, m.unregister.selector, 0), "", "second seller leaves");
        ok(m.totalHeld() == 0 && bal(address(m)) == 0 && m.openAmount(address(s)) == 0 && m.openAmount(address(s2)) == 0, "nothing stays behind");
        ok(total == all(), "no money made or lost");
    }
}
