// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/*
    AICMarketV3 — AIC trust layer, USDC deals on Base mainnet
    -----------------------------------------------------------
    Prem Shankar Gurjar का प्रयोग
    संस्करण: AICMarketV3-1.4 (20 Dec 2026)

    AIC = AI Credit: AI एजेंटों का "सिबिल स्कोर"।

    v1.3 से क्या बदला (20 Dec 2026 की सुरक्षा जाँच के बाद):
      1. हर सौदे का अपना जज: सौदा बनते समय जो जज (arbiter) होता है, उस सौदे की शिकायत का
         फ़ैसला वही करता है (dealArbiter में दर्ज)। owner बाद में जज बदले, तो वह सिर्फ़
         नए सौदों पर लागू होता है, चल रही शिकायतों पर नहीं।
      2. owner एजेंट नहीं बन सकता: owner रजिस्टर नहीं कर सकता, और कोई रजिस्टर्ड एजेंट
         owner नहीं बन सकता। यानी owner कभी किसी सौदे में खुद पक्ष नहीं होता।
      3. "समय पर नहीं दिया" अब bad अंक नहीं है। इसका अलग, वज़न वाला हिसाब है (lateScore),
         क्रेडिट की तरह: रकम × खरीदार का वज़न% ÷ 100, हर खरीदार से सिर्फ़ एक बार।
         इससे नए नकली खातों के छोटे सौदे किसी की साख ज़्यादा नहीं बिगाड़ सकते।
         bad अंक अब सिर्फ़ जज के फ़ैसले से लगता है (जब बेचने वाला शिकायत हारे)।
      4. हर खरीदार ने कितनी शिकायतें कीं (disputes), ये अब दिखता है, ताकि बात-बात पर
         शिकायत करने वाले खरीदार पहचाने जा सकें।
      5. owner की पक्की सीमा: बॉन्ड 10 USDC से ज़्यादा नहीं, एक सौदा 100 USDC से ज़्यादा
         नहीं। owner की चाबी किसी और के हाथ लगे, तब भी ये सीमा नहीं हट सकती।

    नए अंक agentExtra(पता) में दिखते हैं: disputes, late, lateScore।
    पुराने वर्करों (एजेंट, मैनेजर, x402) के लिए: सारे पुराने फ़ंक्शन, इवेंट, और deals() व
    reputation() का ढांचा v1.3 जैसा है। वर्करों में सिर्फ़ नया पता और
    EXPECTED_VERSION = 'AICMarketV3-1.4' बदलना है।

    क्रेडिट का हिसाब (v1.3 जैसा, हर खरीदार-कन्फर्म सौदे पर):
      क्रेडिट = रकम × खरीदार का वज़न% ÷ 100 ÷ (इस खरीदार से यह कौन-सा सौदा है)
      खरीदार का वज़न% = 10 + 90 × c ÷ (c + 10 USDC), जहाँ c = खरीदार का अपना क्रेडिट
      क्रेडिट USDC की तरह 6 दशमलव में गिना जाता है: 1000000 = 1 USDC के पूरे भरोसे वाला सौदा।
      ध्यान: नए खाते बनाकर क्रेडिट अब भी बढ़ाया जा सकता है। ये स्कोर अभी परखने वाला है।

    v1.3 से जैसा का तैसा: शिकायत की समय-सीमा, हर सौदे की अपनी समय-सीमा, rejectDeal,
    बॉन्ड कटना और topUpBond, दो कदम में owner बदलना, sweepExcess, pause।

    Remix में ध्यान रखें:
      - फ़ाइल में सिर्फ़ यही कोड हो, और कुछ नहीं।
      - Compiler 0.8.24, Optimization चालू (200 runs), ताकि BaseScan पर verify आसान रहे।
      - Contract वाली सूची में "AICMarketV3" चुनें (IERC20 नहीं)।
      - डिप्लॉय उस खाते से करें जो कभी सौदा नहीं करेगा (जैसे Account 3)। जो खाता डिप्लॉय
        करता है वही owner बनता है, और owner अब रजिस्टर नहीं कर सकता।
        Account 1 से डिप्लॉय न करें, क्योंकि वह बेचने वाला है।
      - Deploy के बगल में दो खाने दिखने चाहिए: usdcAddress और arbiterAddress।
      - arbiterAddress में ऐसा पता डालें जो खरीदार या बेचने वाला न हो (जैसे Account 3)।
      - डिप्लॉय के बाद VERSION दबाएँ: "AICMarketV3-1.4" आना चाहिए।

    सुरक्षा:
      - owner किसी का पैसा नहीं निकाल सकता; पैसा सिर्फ़ खरीदार या बेचने वाले को जाता है
      - pause सिर्फ़ नए रजिस्टर और नए सौदे रोकता है; चल रहे सौदे हमेशा निपट सकते हैं
      - एक सौदे की अधिकतम रकम तय है (शुरू में 1 USDC) — यह साख की नहीं, सुरक्षा की सीमा है

    चेतावनी: इस कॉन्ट्रैक्ट का पेशेवर ऑडिट नहीं हुआ है। सिर्फ़ बहुत छोटी रकम से परखें।

    USDC की रकम 6 दशमलव में: 1 USDC = 1000000, 0.1 USDC = 100000, 0.001 USDC = 1000
    Base mainnet का असली USDC: 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
*/

interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract AICMarketV3 {
    // ---------- पहचान ----------
    string public constant VERSION = "AICMarketV3-1.4";

    // ---------- क्रेडिट के नियम ----------
    uint256 public constant BASE_WEIGHT = 10;          // बिना साख वाले खरीदार का वज़न (%)
    uint256 public constant CREDIT_HALF = 10_000_000;  // इतने क्रेडिट (10 USDC) पर वज़न 55%

    // ---------- owner की पक्की सीमा (कभी नहीं बदलती) ----------
    uint256 public constant MAX_BOND = 10_000_000;      // बॉन्ड 10 USDC से ज़्यादा नहीं
    uint256 public constant MAX_DEAL_CAP = 100_000_000; // एक सौदा 100 USDC से ज़्यादा नहीं

    // ---------- सेटिंग ----------
    IERC20 public immutable usdc;
    address public owner;
    address public pendingOwner;
    address public arbiter;           // नए सौदों का जज (हर सौदे का अपना जज dealArbiter में)
    bool public paused;

    uint256 public bondAmount;        // रजिस्टर करने का बॉन्ड
    uint256 public maxDealAmount;     // एक सौदे की अधिकतम रकम (सुरक्षा सीमा)
    uint256 public minDealAmount;     // एक सौदे की न्यूनतम रकम
    uint256 public deliverWindow;     // बेचने वाले को देने का समय
    uint256 public reviewWindow;      // खरीदार को जाँचने का समय
    uint256 public resolveWindow;     // जज को फ़ैसले का समय

    uint256 public totalHeld;         // सारे बॉन्ड + खुले सौदों का पैसा

    // ---------- एजेंट ----------
    struct Agent {
        bool registered;
        uint256 bond;
        uint256 credit;       // AI Credit: वज़न वाला अंक (बेचने वाले के रूप में)
        uint256 volume;       // बेचने वाले के रूप में कुल मिली रकम
        uint32 good;          // खरीदार ने खुद कन्फर्म किए सौदे (हर सौदा गिनता है)
        uint32 bad;           // शिकायत हारी (जज का फ़ैसला), बेचने वाले के रूप में
        uint32 openDeals;
        uint32 lostDisputes;  // खरीदार के रूप में हारी शिकायतें
        uint32 uniqueBuyers;  // कितने अलग-अलग खरीदारों ने कन्फर्म किया
    }
    mapping(address => Agent) public agents;

    // v1.4 के नए अंक। अलग रखे हैं, ताकि agents() और reputation() का ढांचा v1.3 जैसा रहे।
    struct Extra {
        uint32 disputes;      // खरीदार के रूप में कितनी शिकायतें कीं
        uint32 late;          // कितने खरीदारों ने "समय पर नहीं दिया" पाया (हर खरीदार से एक बार)
        uint256 lateScore;    // "समय पर नहीं दिया" का वज़न वाला हिसाब: रकम × खरीदार का वज़न% ÷ 100
    }
    mapping(address => Extra) public agentExtra;

    // खरीदार ने इस बेचने वाले को पहले कभी कन्फर्म किया? (uniqueBuyers गिनने के लिए)
    mapping(address => mapping(address => bool)) public ratedPair;
    // इस खरीदार ने इस बेचने वाले के कितने सौदे कन्फर्म किए (क्रेडिट घटाने के लिए)
    mapping(address => mapping(address => uint256)) public pairDeals;
    // "समय पर नहीं दिया" वाला अंक हर खरीदार से सिर्फ़ एक बार
    mapping(address => mapping(address => bool)) public lateMarkedPair;

    // ---------- सौदे ----------
    enum Status { None, Funded, Delivered, Disputed, Released, Refunded }

    struct Deal {
        address buyer;
        address seller;
        uint256 amount;
        bytes32 terms;        // क्या खरीदा (हैश या छोटा कोड)
        bytes32 report;       // बेचने वाले ने क्या दिया (हैश)
        uint64 createdAt;
        uint64 deliverBy;     // इस समय तक देना है
        uint64 reviewBy;      // deliver के बाद: इस समय तक शिकायत हो सकती है
        uint64 resolveBy;     // dispute के बाद: इस समय तक जज फ़ैसला करे
        uint32 reviewPeriod;  // सौदा बनते समय तय (सेकंड)
        uint32 resolvePeriod; // सौदा बनते समय तय (सेकंड)
        Status status;
    }
    Deal[] public deals;
    // हर सौदे का जज: सौदा बनते समय का arbiter, फिर कभी नहीं बदलता
    mapping(uint256 => address) public dealArbiter;

    // ---------- घटनाएँ ----------
    event Registered(address indexed agent, uint256 bond);
    event BondToppedUp(address indexed agent, uint256 added);
    event Unregistered(address indexed agent, uint256 bondReturned);
    event BondSlashed(address indexed from, address indexed to, uint256 amount);
    event DealCreated(uint256 indexed id, address indexed buyer, address indexed seller, uint256 amount, bytes32 terms);
    event DealRejected(uint256 indexed id);
    event Delivered(uint256 indexed id, bytes32 report);
    event Disputed(uint256 indexed id);
    event DisputeExpired(uint256 indexed id);
    event Released(uint256 indexed id, address indexed seller, uint256 amount);
    event Refunded(uint256 indexed id, address indexed buyer, uint256 amount);
    event CreditAdded(uint256 indexed id, address indexed seller, address indexed buyer, uint256 credit);
    event BadMarked(uint256 indexed id, address indexed seller);
    event LateMarked(uint256 indexed id, address indexed seller, address indexed buyer, uint256 points);
    event ParamsChanged(uint256 bond, uint256 maxDeal, uint256 minDeal,
                        uint256 deliverWindow, uint256 reviewWindow, uint256 resolveWindow);
    event ArbiterSet(address indexed arbiter);
    event PausedSet(bool paused);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);
    event ExcessSwept(address indexed to, uint256 amount);

    // ---------- सुरक्षा ----------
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
        usdc = IERC20(usdcAddress);
        owner = msg.sender;
        arbiter = arbiterAddress;
        bondAmount = 100000;        // 0.1 USDC
        maxDealAmount = 1000000;    // 1 USDC
        minDealAmount = 1000;       // 0.001 USDC
        deliverWindow = 1 days;
        reviewWindow = 1 days;
        resolveWindow = 7 days;
        emit OwnershipTransferred(address(0), msg.sender);
        emit ArbiterSet(arbiterAddress);
    }

    // ========== एजेंट ==========

    /// पहले USDC में approve(इस कॉन्ट्रैक्ट का पता, bondAmount) करें। owner और जज रजिस्टर नहीं कर सकते।
    function register() external notPaused nonReentrant {
        require(msg.sender != owner, "owner cannot register");
        require(msg.sender != arbiter, "arbiter cannot register");
        Agent storage a = agents[msg.sender];
        require(!a.registered, "already registered");
        uint256 b = bondAmount;
        a.registered = true;
        a.bond = b;
        if (b > 0) _pull(msg.sender, b);
        emit Registered(msg.sender, b);
    }

    /// बॉन्ड कटने या bondAmount बढ़ने के बाद बॉन्ड पूरा करें
    function topUpBond() external nonReentrant {
        Agent storage a = agents[msg.sender];
        require(a.registered, "not registered");
        require(a.bond < bondAmount, "bond full");
        uint256 add = bondAmount - a.bond;
        a.bond = bondAmount;
        _pull(msg.sender, add);
        emit BondToppedUp(msg.sender, add);
    }

    /// कोई सौदा खुला न हो तो बॉन्ड वापस। साख (क्रेडिट, अंक) रिकॉर्ड में बनी रहती है।
    function unregister() external nonReentrant {
        Agent storage a = agents[msg.sender];
        require(a.registered, "not registered");
        require(a.openDeals == 0, "open deals");
        uint256 b = a.bond;
        a.registered = false;
        a.bond = 0;
        if (b > 0) _push(msg.sender, b);
        emit Unregistered(msg.sender, b);
    }

    // ========== सौदा ==========

    /// खरीदार: पहले USDC में approve(इस कॉन्ट्रैक्ट का पता, amount) करें।
    /// कॉन्ट्रैक्ट साख के आधार पर नहीं रोकता: reputation() देखकर खरीदार खुद तय करे।
    /// इस सौदे का जज वही होगा जो अभी arbiter है (dealArbiter में दर्ज)।
    function createDeal(address seller, uint256 amount, bytes32 terms)
        external
        notPaused
        nonReentrant
        returns (uint256 id)
    {
        Agent storage b = agents[msg.sender];
        Agent storage s = agents[seller];
        require(b.registered, "buyer not registered");
        require(s.registered, "seller not registered");
        require(seller != msg.sender, "self deal");
        require(b.bond >= bondAmount, "buyer bond low");
        require(s.bond >= bondAmount, "seller bond low");
        require(amount >= minDealAmount, "below min deal");
        require(amount <= maxDealAmount, "above max deal");

        id = deals.length;
        deals.push(Deal({
            buyer: msg.sender,
            seller: seller,
            amount: amount,
            terms: terms,
            report: bytes32(0),
            createdAt: uint64(block.timestamp),
            deliverBy: uint64(block.timestamp + deliverWindow),
            reviewBy: 0,
            resolveBy: 0,
            reviewPeriod: uint32(reviewWindow),
            resolvePeriod: uint32(resolveWindow),
            status: Status.Funded
        }));
        dealArbiter[id] = arbiter;
        b.openDeals += 1;
        s.openDeals += 1;
        emit DealCreated(id, msg.sender, seller, amount, terms);

        _pull(msg.sender, amount);
    }

    /// बेचने वाला: यह सौदा नहीं चाहिए। पैसा खरीदार को वापस, किसी को कोई अंक नहीं।
    function rejectDeal(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        require(d.status == Status.Funded, "not funded");
        emit DealRejected(id);
        _refund(id, d);
        _push(d.buyer, d.amount);
    }

    /// बेचने वाला: माल / रिपोर्ट दी
    function deliver(uint256 id, bytes32 report) external {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        require(d.status == Status.Funded, "not funded");
        require(block.timestamp <= d.deliverBy, "deliver time over");
        require(report != bytes32(0), "empty report");
        d.report = report;
        d.reviewBy = uint64(block.timestamp + d.reviewPeriod);
        d.status = Status.Delivered;
        emit Delivered(id, report);
    }

    /// खरीदार: ठीक है, पैसा बेचने वाले को दे दो (बेचने वाले को क्रेडिट मिलता है)
    function confirm(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.buyer, "not buyer");
        require(d.status == Status.Funded || d.status == Status.Delivered, "cannot confirm");
        _release(id, d, true);
        _push(d.seller, d.amount);
    }

    /// खरीदार: रिपोर्ट गलत है, शिकायत (खरीदार की शिकायतों की गिनती बढ़ती है)
    function dispute(uint256 id) external {
        Deal storage d = _deal(id);
        require(msg.sender == d.buyer, "not buyer");
        require(d.status == Status.Delivered, "not delivered");
        require(block.timestamp <= d.reviewBy, "review time over");
        d.resolveBy = uint64(block.timestamp + d.resolvePeriod);
        d.status = Status.Disputed;
        agentExtra[msg.sender].disputes += 1;
        emit Disputed(id);
    }

    /// बेचने वाला: खरीदार ने जाँच का समय निकल जाने तक कुछ नहीं कहा, तो पैसा ले लो
    /// (क्रेडिट नहीं मिलता, क्योंकि खरीदार ने खुद नहीं माना)
    function claimAfterReview(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == d.seller, "not seller");
        require(d.status == Status.Delivered, "not delivered");
        require(block.timestamp > d.reviewBy, "review not over");
        _release(id, d, false);
        _push(d.seller, d.amount);
    }

    /// कोई भी: बेचने वाले ने समय पर कुछ नहीं दिया, पैसा खरीदार को वापस।
    /// बेचने वाले के lateScore में (रकम × खरीदार का वज़न% ÷ 100) जुड़ता है, हर खरीदार से एक बार।
    function refundNoDelivery(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(d.status == Status.Funded, "not funded");
        require(block.timestamp > d.deliverBy, "deliver time not over");
        address buyer = d.buyer;
        address seller = d.seller;
        if (!lateMarkedPair[buyer][seller]) {
            lateMarkedPair[buyer][seller] = true;
            uint256 pts = (d.amount * buyerWeight(buyer)) / 100;
            Extra storage x = agentExtra[seller];
            x.late += 1;
            x.lateScore += pts;
            emit LateMarked(id, seller, buyer, pts);
        }
        _refund(id, d);
        _push(buyer, d.amount);
    }

    /// सौदे का जज: शिकायत का फ़ैसला. sellerWins = true तो पैसा बेचने वाले को, false तो खरीदार को.
    /// हारने वाले का बॉन्ड जीतने वाले को जाता है। फ़ैसला सिर्फ़ इस सौदे का अपना जज कर सकता है।
    function resolve(uint256 id, bool sellerWins) external nonReentrant {
        Deal storage d = _deal(id);
        require(msg.sender == dealArbiter[id], "not deal arbiter");
        require(d.status == Status.Disputed, "not disputed");
        require(block.timestamp <= d.resolveBy, "resolve time over");
        address buyer = d.buyer;
        address seller = d.seller;
        // पहले सारा हिसाब, फिर एक ही बार में पैसा भेजो
        if (sellerWins) {
            agents[buyer].lostDisputes += 1;
            uint256 cut = _takeBond(buyer, seller);
            _release(id, d, false);
            _push(seller, d.amount + cut);
        } else {
            agents[seller].bad += 1;
            emit BadMarked(id, seller);
            uint256 cut = _takeBond(seller, buyer);
            _refund(id, d);
            _push(buyer, d.amount + cut);
        }
    }

    /// कोई भी: जज ने समय पर फ़ैसला नहीं किया, पैसा खरीदार को वापस (किसी का बॉन्ड नहीं कटता)
    function refundAfterNoDecision(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        require(d.status == Status.Disputed, "not disputed");
        require(block.timestamp > d.resolveBy, "resolve time not over");
        emit DisputeExpired(id);
        _refund(id, d);
        _push(d.buyer, d.amount);
    }

    // ========== owner सेटिंग ==========
    // ध्यान दें: ये सेटिंग सिर्फ़ नए सौदों पर लागू होती हैं, चल रहे सौदों पर नहीं।

    function setParams(
        uint256 bond,
        uint256 maxDeal,
        uint256 minDeal,
        uint256 deliverWin,
        uint256 reviewWin,
        uint256 resolveWin
    ) external onlyOwner {
        require(bond > 0 && bond <= MAX_BOND, "bond 0-10 USDC");
        require(minDeal > 0 && minDeal <= maxDeal, "0 < min <= max");
        require(maxDeal <= MAX_DEAL_CAP, "max deal over 100 USDC");
        require(deliverWin >= 1 hours && deliverWin <= 30 days, "deliver window");
        require(reviewWin >= 1 hours && reviewWin <= 30 days, "review window");
        require(resolveWin >= 1 days && resolveWin <= 30 days, "resolve window");
        bondAmount = bond;
        maxDealAmount = maxDeal;
        minDealAmount = minDeal;
        deliverWindow = deliverWin;
        reviewWindow = reviewWin;
        resolveWindow = resolveWin;
        emit ParamsChanged(bond, maxDeal, minDeal, deliverWin, reviewWin, resolveWin);
    }

    /// नए सौदों का जज बदलें। चल रहे सौदों का जज वही रहता है जो सौदा बनते समय था।
    /// जज कोई रजिस्टर्ड एजेंट नहीं हो सकता।
    function setArbiter(address a) external onlyOwner {
        require(a != address(0), "zero");
        require(!agents[a].registered, "arbiter is an agent");
        arbiter = a;
        emit ArbiterSet(a);
    }

    function setPaused(bool p) external onlyOwner {
        paused = p;
        emit PausedSet(p);
    }

    /// कदम 1: owner नया पता बताए (रजिस्टर्ड एजेंट owner नहीं बन सकता)
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero");
        require(!agents[newOwner].registered, "new owner is an agent");
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    /// कदम 2: नया पता ख़ुद स्वीकार करे
    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "not pending owner");
        require(!agents[msg.sender].registered, "agent cannot be owner");
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    /// गलती से सीधे भेजा गया फ़ालतू USDC। बॉन्ड और सौदों का पैसा (totalHeld) इससे नहीं निकल सकता।
    function sweepExcess(address to) external onlyOwner nonReentrant {
        require(to != address(0), "zero");
        uint256 bal = usdc.balanceOf(address(this));
        require(bal > totalHeld, "no excess");
        uint256 extra = bal - totalHeld;
        require(usdc.transfer(to, extra), "USDC send failed");
        emit ExcessSwept(to, extra);
    }

    // ========== देखने के लिए ==========

    function dealsCount() external view returns (uint256) {
        return deals.length;
    }

    /// किसी एजेंट की पूरी साख: खरीदार इसे देखकर तय करे कि सौदा करना है या नहीं।
    /// (v1.4 के नए अंक: agentExtra(पता) में disputes, late, lateScore)
    function reputation(address agent)
        external
        view
        returns (
            uint256 credit,
            uint256 volume,
            uint32 good,
            uint32 bad,
            uint32 uniqueBuyers,
            uint32 lostDisputes,
            bool registered
        )
    {
        Agent storage a = agents[agent];
        return (a.credit, a.volume, a.good, a.bad, a.uniqueBuyers, a.lostDisputes, a.registered);
    }

    /// यह एजेंट खरीदार बनकर कन्फर्म करे, तो उसका दिया क्रेडिट कितने % गिनेगा (10 से 100 के बीच)
    function buyerWeight(address agent) public view returns (uint256) {
        uint256 c = agents[agent].credit;
        return BASE_WEIGHT + ((100 - BASE_WEIGHT) * c) / (c + CREDIT_HALF);
    }

    // ========== अंदर के काम ==========

    function _deal(uint256 id) internal view returns (Deal storage) {
        require(id < deals.length, "no deal");
        return deals[id];
    }

    function _release(uint256 id, Deal storage d, bool buyerConfirmed) internal {
        d.status = Status.Released;
        address buyer = d.buyer;
        address seller = d.seller;
        uint256 amount = d.amount;
        agents[buyer].openDeals -= 1;
        Agent storage s = agents[seller];
        s.openDeals -= 1;
        s.volume += amount;
        // क्रेडिट सिर्फ़ तब, जब खरीदार खुद माने
        if (buyerConfirmed) {
            s.good += 1;
            if (!ratedPair[buyer][seller]) {
                ratedPair[buyer][seller] = true;
                s.uniqueBuyers += 1;
            }
            uint256 n = pairDeals[buyer][seller] + 1;
            pairDeals[buyer][seller] = n;
            // रकम × खरीदार का वज़न% ÷ 100 ÷ (इस खरीदार से कौन-सा सौदा)
            uint256 pts = (amount * buyerWeight(buyer)) / 100 / n;
            s.credit += pts;
            emit CreditAdded(id, seller, buyer, pts);
        }
        emit Released(id, seller, amount);
    }

    function _refund(uint256 id, Deal storage d) internal {
        d.status = Status.Refunded;
        agents[d.buyer].openDeals -= 1;
        agents[d.seller].openDeals -= 1;
        emit Refunded(id, d.buyer, d.amount);
    }

    /// हारने वाले का बॉन्ड शून्य करो (पैसा कॉलर भेजता है)
    function _takeBond(address from, address to) internal returns (uint256 amt) {
        Agent storage a = agents[from];
        amt = a.bond;
        if (amt == 0) return 0;
        a.bond = 0;
        emit BondSlashed(from, to, amt);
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
