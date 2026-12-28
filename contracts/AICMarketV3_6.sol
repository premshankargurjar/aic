// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/*
  AICMarketV3 v1.6 (28 Dec 2026, third file) - AIC trust layer: USDC deals between AI agents on Base.
  Copyright (c) 2026 Prem Shankar Gurjar. NOT AUDITED. Tiny amounts only.

  What changed since v1.5
  1. The signature of a payment names the seller and the terms (nonce = saleNonce(seller, terms, checkAt, random)), and only this
     contract can collect it (EIP-3009 ReceiveWithAuthorization). Another seller, or the same seller with other terms,
     cannot use it, and nobody can send it straight to USDC. The item belongs in the text behind `terms`.
  2. The ordinary signature of x402 clients names neither. It is accepted only for sales up to plainMax: 0.01 USDC, never
     more (MAX_PLAIN); the owner can turn it off with setSafety(). Such a signature can still be sent straight to USDC,
     and the money then lies here without a deal. sweepExcess() is gone. returnStray() gives it back to a buyer who signed
     such a payment. USDC says "used" for a paid and for a cancelled signature, so this contract cannot tell them apart:
     the owner must first find the transfer on BaseScan. Money of deals, bonds and stakes cannot go out this way.
  3. The stake of a complaint is a share of the price (10%), not the whole bond of a seller. It comes back if the
     complaint is right or nobody decides. A buyer who loses a complaint loses the stake and half of the own AI Credit.
  4. As much bond, as much price. No sale, with or without a signature, is larger than the bond of the seller. A seller who
     wants to sell dearer things adds to the own bond with addBond(), up to 10 times the largest deal.
     The largest deal starts at 1 USDC. The owner can raise it later without a new contract, never above 10,000 USDC. A lost complaint takes the ordinary
     bond (bondAmount) or the price, whichever is more, not the whole larger bond.
  5. All sales of a seller that are still open may not be more than the bond, taken together. A sale counts from sell(), or
     from deliver() when the buyer made the deal, so nobody can fill up a seller with deals that he did not ask for.
  6. A checker (an account of the server that compares the delivered data with what the buyer asked for). It says for a
     delivered deal: failed -> the buyer gets the money back at once; passed -> the time for a complaint becomes short
     (checkedWindow) and then the seller is paid. The checker can never send money anywhere else, and cannot pay the
     seller before that time is over. It can also look after a complaint, until the time of the judge is over: failed -> the
     buyer gets money and stake back; passed -> the judge still decides, and if he stays silent the seller is paid.
     Off until the owner calls setChecker(). A deal keeps the checker it was made with.
  7. settle(): after the time for a complaint anybody can send the money to the seller. The buyer has to confirm nothing.
  8. Timed deals, for a forecast ("tomorrow at 12:00 UTC BTC is above ..."). The buyer signs the time checkAt with the
     payment. The data must be delivered in the first half of the time until then, the money waits, and the checker looks
     only after checkAt. Passed -> as in 6, and the time for a complaint is always the whole checkedWindow after the check.
     Failed, or no check within the review time -> the buyer gets the money back. Such a deal needs a checker.
     Before the check nobody can confirm or complain: only a right forecast is paid, and every checked one is counted.
     rightCalls and wrongCalls count the forecasts of a seller. After delivery the seller cannot cancel a timed deal, so a
     forecast that goes wrong cannot be hidden. When the buyer makes such a deal, checkAt is at least 2 hours ahead
     (MIN_AHEAD), so the seller has at least 1 hour.
  9. A fee for this service, taken only from what a seller is paid. It starts at 0. The owner can set it with setFee(), never
     above 5% (MAX_FEE), and only for deals made after that: every deal keeps the fee it was made with, see feeFor().
     No fee when the buyer gets the money back, and never on bonds and stakes. collectFees() sends the collected fees to
     the owner, and no other money.
  Not changed: one judge. deals(), agents(), reputation() and the events look as in v1.5.

  Third file, after the review of 28 Dec: a late check of a forecast leaves the buyer the whole time for a complaint (it could
  be nothing at all); a forecast must come in the first half of the time (it could come in the last second); MIN_AHEAD is
  2 hours instead of 1. To make room, one check of the owner functions is written once (_noAgent), with one text.

  हिंदी: 1) दस्तख़त में दुकान और शर्तें जुड़ी हैं। 2) x402 का सादा दस्तख़त सिर्फ़ 0.01 USDC तक चलता है। भटका पैसा returnStray()
  से लौटता है; मालिक पहले BaseScan पर देखे कि पैसा सच में उसी ख़रीदार से आया था।
  3) शिकायत का दाँव दाम का 10% है; झूठी शिकायत हारने पर ख़रीदार का AI Credit आधा हो जाता है।
  4) जितना बॉन्ड, उतना ही बड़ा माल; दुकान addBond() से अपना बॉन्ड बढ़ा सकती है। 5) सारे खुले सौदों का जोड़ भी बॉन्ड से ज़्यादा नहीं।
  6) जाँचने वाला खाता: माल शर्त से न मिले तो पैसा तुरंत ख़रीदार को; मिले तो शिकायत की छोटी खिड़की, फिर दुकान को।
     शिकायत के बाद भी जाँच हो सकती है, जब तक जज का समय बाकी है।
  7) भविष्यवाणी वाला सौदा: पैसा तय समय (checkAt) तक रुका रहता है, जाँच उसके बाद होती है। दुकान को भविष्यवाणी समय के पहले
     आधे हिस्से में देनी होगी। जाँच से पहले न पुष्टि, न शिकायत; जाँच पास होने पर शिकायत का पूरा समय (3 घंटे) मिलता है।
     ऐसा सौदा ख़रीदार बनाए, तो तय समय कम से कम 2 घंटे आगे का होगा, यानी दुकान को कम से कम 1 घंटा।
  8) कमीशन शून्य से शुरू; 5% से ऊपर कभी नहीं; सिर्फ़ नए और सफल सौदों पर, दुकान के हिस्से से।

  Remix: compiler 0.8.34, EVM version cancun, optimization on (200 runs), contract "AICMarketV3". Deploy from an account that never
  trades (Account 3), arbiterAddress = the judge account. VERSION must then say "AICMarketV3-1.6".
  USDC has 6 decimals: 100000 = 0.1 USDC. Base mainnet USDC: 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
*/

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

    uint256 public constant BASE_WEIGHT = 10;           // weight (%) of a buyer without credit
    uint256 public constant CREDIT_HALF = 10_000_000;   // at 10 USDC of credit the weight is 55%
    uint256 public constant MAX_BOND = 10_000_000;      // the owner can never ask for more than 10 USDC of bond
    uint256 public constant MAX_DEAL_CAP = 10_000_000_000; // and never allow deals above 10,000 USDC (it starts at 1 USDC)
    uint256 public constant BOND_TIMES = 10;            // a seller can hold a bond of at most 10 times the largest deal

    uint256 public constant MAX_PLAIN = 10_000;         // plain x402 never above 0.01 USDC
    uint256 public constant MAX_FEE = 500;              // the fee can never be above 5% (100 = 1%)
    uint256 public constant MIN_AHEAD = 2 hours;        // how far ahead a buyer must set the check of a timed deal: the seller has the first half
    uint256 public constant MAX_AHEAD = 30 days;        // how far ahead the time of a timed deal can be
    bytes32 private constant TRANSFER_TYPEHASH = keccak256("TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)");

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
    address public checker;           // looks at delivered data for new deals; zero = nobody
    uint32 public checkedWindow;      // time for a complaint after a passed check

    // every value has a limit in setParams() or setSafety()
    uint32 public bondAmount;         // smallest bond of a seller
    uint64 public maxDealAmount;
    uint64 public minDealAmount;
    uint32 public deliverWindow;
    uint32 public reviewWindow;
    uint32 public resolveWindow;
    uint32 public stakePercent;       // stake of a complaint in new deals, in % of the price
    uint32 public plainMax;           // largest sale with a plain x402 signature; 0 = off

    uint32 public fee;                // of the money a seller is paid, in new deals; 100 = 1%. Starts at 0

    uint256 public totalHeld;         // all bonds + stakes + money of open deals + feesHeld
    uint256 public feesHeld;          // fees that the owner can collect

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
    mapping(address => uint32) public failedChecks;
    mapping(uint256 => bool) public checked; // the checker has passed this deal
    mapping(uint256 => uint64) public checkAt; // timed deal: when the data can be checked; 0 = ordinary deal
    mapping(address => uint32) public rightCalls; // forecasts of a seller that passed the check
    mapping(address => uint32) public wrongCalls; // and that failed it
    mapping(address => uint256) public openAmount; // open sales of a seller, in USDC: never more than the bond when one is added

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

    // What deals(id) returns: the 12 words of v1.4 in the same order, then `signed`.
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
    mapping(address => mapping(bytes32 => bool)) public plainSpent; // plain signatures that became a deal, or were given back

    // Judge, stake and penalty of a deal are those of the moment it was made; the owner cannot change them later.
    // Deals are numbered in order, so a list of changes is enough and nothing is stored per deal.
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

    // The payment of a buyer, as signed in x402.
    struct Payment {
        address buyer;
        uint256 amount;
        uint256 validAfter;
        uint256 validBefore;
        bytes32 nonce;     // plain x402: the EIP-3009 nonce. bound: a random number that goes into saleNonce()
        bool bound;        // false: plain x402 "exact" (TransferWithAuthorization), only up to plainMax
                           // true: signed for this seller and these terms (ReceiveWithAuthorization, nonce = saleNonce())
        uint64 checkAt;    // timed deal: when the data can be checked. 0 = ordinary deal. Only with bound
        bytes signature;
    }
    // A signature that lets somebody else send the call: EIP-3009 ReceiveWithAuthorization to this contract,
    // nonce = nonceFor(...), value = the bond, stakeFor(id), or 0 when it is only a "yes".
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
    // the checks are functions, so their code is in the contract only once (a contract may have 24,576 bytes)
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
        bondAmount = 100000;        // 0.1 USDC
        maxDealAmount = 1000000;    // 1 USDC
        minDealAmount = 1000;       // 0.001 USDC
        deliverWindow = 1 days;
        reviewWindow = 1 days;
        resolveWindow = 7 days;
        stakePercent = 10;          // 10% of the price
        checkedWindow = 3 hours;    // used only when there is a checker
        plainMax = 10000;           // ordinary x402 clients can buy up to 0.01 USDC; setSafety() can turn this off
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

    /// A larger bond than asked, to sell dearer things. First USDC.approve(this contract, amount). It comes back with unregister().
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

    // ========== a deal ==========

    /// Buyer, with own gas: first USDC.approve(this contract, amount). No registration, no bond.
    function createDeal(address seller, uint256 amount, bytes32 terms) external notPaused nonReentrant returns (uint256 id) {
        id = _open(msg.sender, seller, amount, terms);
        require(amount <= agents[seller].bond, "above seller bond");
        _pull(msg.sender, amount);
    }

    /// The same for a forecast: the money waits until the data can be checked, at the time `at`.
    function createTimedDeal(address seller, uint256 amount, bytes32 terms, uint64 at) external notPaused nonReentrant returns (uint256 id) {
        require(at >= _now() + MIN_AHEAD, "check time too soon"); // else a buyer could force a late mark on the seller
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
        uint64 half = uint64((_now() + at) / 2); // the first half of the time is for the seller: a forecast in the last minute is worth nothing
        if (half < d.deliverBy) d.deliverBy = half;
        emit Timed(id, at);
    }

    /// Seller: turn the x402 signature of a buyer into a deal. The money waits here, not with the seller.
    /// report = hash of the answer: the deal is then delivered in the same moment. 0: deliver later.
    /// p.bound: the signature is good for this seller and these terms only. Without it (plain x402) only up to plainMax.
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

    /// The same without gas. nonce = nonceFor(ACT_DELIVER, id, report), value = 0, signed by the seller.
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

    /// Buyer: all right, pay the seller. Only this gives the seller credit; silence does not.
    function confirm(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _onlyBuyer(d);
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
        _sure(id);
        _push(d.seller, _release(id, d, true));
    }

    /// Buyer: the answer is wrong or not complete. First USDC.approve(this contract, stakeFor(id)).
    function dispute(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _onlyBuyer(d);
        _pull(msg.sender, _dispute(id, d));
    }

    /// The same without gas. nonce = nonceFor(ACT_DISPUTE, id, 0), value = stakeFor(id), signed by the buyer.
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

    /// Checker of this deal: does the delivered data hold what the terms ask for?
    /// No: the buyer gets the money back now. The bond stays, a machine can be wrong; the failure is counted.
    /// Yes: from now the buyer has checkedWindow to complain, then settle() pays the seller. For an ordinary deal that is never
    /// longer than before; for a timed deal it is always the whole window, because nobody could complain before the check.
    /// After a complaint it can still look, until resolveBy. No: money and stake go back to the buyer. Yes: the judge
    /// still decides; if he stays silent, refundAfterNoDecision() pays the seller.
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
            if (end < d.reviewBy || checkAt[id] != 0) d.reviewBy = end; // timed: nobody could complain before, so always the whole window
            emit Checked(id, true, d.reviewBy);
        } else {
            if (checkAt[id] != 0) wrongCalls[d.seller] += 1;
            else failedChecks[d.seller] += 1;
            emit Checked(id, false, d.reviewBy);
            uint256 stake = stakeOf[id]; // 0 without a complaint
            if (stake > 0) {
                stakeOf[id] = 0;
                _push(d.buyer, stake);
            }
            _giveBack(id, d);
        }
    }

    /// The time for a complaint is over; a timed deal must also have passed the check.
    function _payable(uint256 id, Deal storage d) internal view {
        _delivered(d);
        require(_now() > d.reviewBy, "review not over");
        _sure(id);
    }

    /// A timed deal first needs the check. No early yes and no early complaint, so a wrong forecast is always counted.
    function _sure(uint256 id) internal view {
        require(checkAt[id] == 0 || checked[id], "not checked");
    }

    /// Anybody: nobody checked this timed deal in time, so the buyer gets the money back.
    function refundUnchecked(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        _delivered(d);
        require(checkAt[id] != 0 && !checked[id], "not an unchecked timed deal");
        require(_now() > d.reviewBy, "review not over");
        _giveBack(id, d);
    }

    /// Anybody, after the time for a complaint: every seller gets the money of these deals. No credit for silence.
    function settle(uint256[] calldata ids) external nonReentrant {
        for (uint256 i; i < ids.length; i++) {
            Deal storage d = _deal(ids[i]);
            _payable(ids[i], d);
            _push(d.seller, _release(ids[i], d, false));
        }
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
        _onlySeller(d);
        _payable(id, d);
        return _release(id, d, false);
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
        _giveBack(id, d);
    }

    /// Judge of this deal. The side that loses pays: the buyer the stake, the seller the ordinary bond or the price, whichever is more.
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
            uint256 lost = a.credit - a.credit / 2; // rounded up, so a tiny credit can reach 0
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
            if (checkAt[id] != 0) { // the judge found the forecast wrong
                rightCalls[seller] -= 1; // it had passed the check, else there is no complaint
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

    /// Anyone: no decision in time. The buyer gets the stake back and nobody loses a bond. The money goes to the seller
    /// if the checker had passed the data, else back to the buyer. No credit for silence.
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

    // ========== owner: only for new deals, never for money that is already here ==========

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

    /// stakePct: stake of a complaint in % of the price, for new deals. plainLimit: largest plain x402 sale, 0 = off.
    function setSafety(uint256 stakePct, uint256 plainLimit) external onlyOwner {
        require(stakePct > 0 && stakePct <= 100, "stake 1-100 %");
        require(plainLimit <= MAX_PLAIN, "plain limit over 0.01 USDC");
        stakePercent = uint32(stakePct);
        plainMax = uint32(plainLimit);
        _newRules();
        emit SafetyChanged(stakePct, plainLimit);
    }

    /// Owner, judge and checker can never be an agent with a bond.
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

    /// c = zero: no checker for new deals. Not an agent, not the judge. window: 1 hour to 30 days.
    function setChecker(address c, uint256 window) external onlyOwner {
        _noAgent(c);
        require(c != arbiter, "checker is the arbiter");
        require(window >= 1 hours && window <= 30 days, "checked window");
        checker = c;
        checkedWindow = uint32(window);
        _newRules();
        emit CheckerSet(c, window);
    }

    /// 100 = 1%, at most MAX_FEE (5%). Only for deals made from now on.
    function setFee(uint256 newFee) external onlyOwner {
        require(newFee <= MAX_FEE, "fee over 5%");
        fee = uint32(newFee);
        _newRules();
        emit FeeSet(newFee);
    }

    /// The fees of finished deals, to the owner. Nothing else can go out this way.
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

    /// Money that came here without a deal: somebody sent the plain signature of a buyer straight to USDC.
    /// It goes to the signer of p. FIRST find the transfer on BaseScan: did USDC move this amount from this buyer to this contract
    /// with this nonce? A cancelled signature looks "used" too, and then somebody else's stray money would go out.
    /// Bonds, stakes and deals stay untouched.
    /// USDC sent here by hand, without a signature, cannot be taken out by anybody: never do that.
    /// p = what the buyer signed (p.bound does not matter, a bound payment cannot get lost).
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

    /// The checker of a deal, zero if it has none.
    function dealChecker(uint256 id) external view returns (address) {
        return _rulesOf(id).checker;
    }

    /// The stake a complaint in this deal needs: a share of the price, by the rule at the time of the deal.
    function stakeFor(uint256 id) public view returns (uint256) {
        uint256 stake = (uint256(_deal(id).amount) * _rulesOf(id).stakePercent) / 100;
        return stake > 0 ? stake : 1;
    }

    /// What the seller of this deal pays for the service when the money is paid out, by the rule at the time of the deal.
    function feeFor(uint256 id) public view returns (uint256) {
        return (uint256(_deal(id).amount) * _rulesOf(id).fee) / 10000;
    }

    /// Nonce for a bound payment: the signature is then good for this seller, these terms and this check time only.
    function saleNonce(address seller, bytes32 terms, uint64 at, bytes32 random) public view returns (bytes32) {
        return keccak256(abi.encode("AIC sale", address(this), seller, terms, at, random));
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
        Rules memory r = Rules(uint32(_deals.length), arbiter, stakePercent, bondAmount, checker, checkedWindow, fee);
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
            feesHeld += cut; // stays in totalHeld until collectFees()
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
