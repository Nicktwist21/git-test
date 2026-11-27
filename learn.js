/* Learning engine: spaced review, audit-checklist prompts, Audit Arena drills and scoring.
   Built from what the best trainers and the research agree on:
   - build it, then break it, then fix it, then prove it with a test (Cyfrin / Patrick Collins)
   - time-boxed audits scored against an answer key, then a post-mortem (Zealynx Shadow Arena)
   - turn every miss into a checklist rule you wrote yourself (Sherlock)
   - spaced retrieval, interleaving, and worked examples that fade into recall (learning science) */

const SEV_PTS = { H: 50, M: 25, L: 10 };
const INTERVALS = [0, 1, 3, 7, 14, 30]; // days until the next review, by box 1..5

/* The one question an auditor asks for each vulnerability class. */
const ASK = {
  "Missing access control": "Who can call this function, and what stops everyone else?",
  "Integer overflow": "Is there an unchecked block, a cast or an old compiler where math can wrap?",
  "Reentrancy": "Does any external call happen before this contract's state is final?",
  "tx.origin phishing": "Does authorization use tx.origin instead of msg.sender?",
  "Unchecked return value": "Is the result of every low-level call and token transfer checked?",
  "Weak randomness": "Could a miner, validator or contract predict or choose this random value?",
  "Signature replay": "Is every signature bound to a nonce, a chain id, this contract and one purpose?",
  "Arbitrary delegatecall": "Can a caller choose the delegatecall target or its data?",
  "Denial of service": "Can one user, one failed transfer or a long loop block everyone else?",
  "Unprotected initializer": "Can initialize() be called twice, or by anyone, on the proxy or the implementation?",
  "Storage collision": "Do the proxy and the logic agree on every storage slot (EIP-1967, gaps)?",
  "Oracle manipulation": "Does the price come from a pool that one transaction can move?",
  "Stale oracle data": "Is the answer fresh, positive and from a complete round?",
  "Precision loss": "Does division happen before multiplication, and which way does the rounding favor?",
  "msg.value reuse": "Can msg.value be counted more than once in a loop or a multicall?",
  "Fee-on-transfer tokens": "Do we credit the amount requested, or the balance that actually arrived?",
  "Vault inflation": "Can the first depositor or a donation push the share price so others get zero shares?",
  "Invariant testing": "What must always be true, and is there a test that tries to break it?",
  "Private data on chain": "Is anything secret stored on chain, even if marked private?",
  "Force-fed ETH": "Does any logic assume address(this).balance equals what we expect?",
  "Token approval risks": "Who can spend approvals, and are allowances unlimited or stale?",
  "Front-running and MEV": "Can someone profit by ordering around this transaction? Is there a minimum out and a deadline?",
  "Governance attacks": "Can voting power be borrowed for one block, or counted at the current balance?",
  "Centralization risk": "What can the owner do to user funds, and is it behind a timelock and a multisig?",
  "Unprotected upgrade": "Who can change the implementation, and is that power gated and delayed?",
  "Read-only reentrancy": "Do we read a view function from a contract that may be mid-update?",
  "Contract-caller check bypass": "Does the code treat extcodesize or code.length as proof of 'not a contract'?",
  "Non-standard ERC-20 tokens": "Does it work with tokens that return nothing, return false or take a fee?",
  "Unvalidated defaults": "What happens with zero addresses, zero amounts and empty arrays?",
};

/* What kind of work a question is. */
function phaseOf(c) {
  if (c.foundry) return "Prove";
  if (c.sec && c.type !== "code") return "Break";
  if (c.sec && c.type === "code") return "Fix";
  return "Build";
}
const PHASE_HELP = {
  Build: "Write the contract the way it should work.",
  Break: "Look at code and find how it fails.",
  Fix: "Repair the vulnerable code.",
  Prove: "Write a Foundry test that proves it.",
};

/* ------------------------------------------------------------------ Audit Arena drills */
/* A line ending in //@N belongs to bug N. The tag is removed before display. */
const DRILL_SRC = [
  {
    id: "A1", title: "Tipjar", level: "Beginner", minutes: 5,
    intro: "A small contract that collects tips for its owner. Three bugs, all taught in levels 1 and 2.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Tipjar {
    address public owner;
    mapping(address => uint256) public tips;

    constructor() {
        owner = msg.sender;
    }

    function tip() external payable {
        tips[msg.sender] += msg.value;
    }

    function setOwner(address next) external {
        owner = next; //@1
    }

    function sweep() external {
        require(tx.origin == owner, "not owner"); //@2
        owner.call{value: address(this).balance}(""); //@3
    }
}`,
    bugs: [
      { n: 1, cls: "Missing access control", sev: "H", why: "Anyone can call setOwner and become the owner, then sweep every tip.", fix: "require(msg.sender == owner, \"not owner\"); at the top of setOwner." },
      { n: 2, cls: "tx.origin phishing", sev: "M", why: "tx.origin is the wallet that started the transaction. A malicious contract the owner is tricked into calling can pass this check.", fix: "Check msg.sender == owner instead of tx.origin." },
      { n: 3, cls: "Unchecked return value", sev: "L", why: "A low-level call returns false on failure instead of reverting. The result is ignored, so a failed payment looks like success.", fix: "(bool ok, ) = owner.call{...}(\"\"); require(ok, \"send failed\");" },
    ],
  },
  {
    id: "A2", title: "Raffle", level: "Intermediate", minutes: 8,
    intro: "Players pay a fee, one wins the pot. Four bugs spread over three functions.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Raffle {
    address[] public players;
    uint256 public constant FEE = 0.1 ether;

    function enter() external payable {
        require(msg.value == FEE, "wrong fee");
        players.push(msg.sender);
    }

    function refund(uint256 i) external {
        require(players[i] == msg.sender, "not yours");
        (bool ok, ) = msg.sender.call{value: FEE}(""); //@1
        require(ok, "refund failed");
        players[i] = players[players.length - 1];
        players.pop();
    }

    function pickWinner() external {
        require(players.length >= 3, "too few players");
        uint256 r = uint256(keccak256(abi.encodePacked(block.timestamp, msg.sender))) % players.length; //@2
        address winner = players[r];
        for (uint256 i = 0; i < players.length; i++) { //@3
            payable(players[i]).transfer(FEE / 10); //@3
        }
        payable(winner).send(address(this).balance); //@4
        delete players;
    }
}`,
    bugs: [
      { n: 1, cls: "Reentrancy", sev: "H", why: "The refund is sent before the player is removed. A contract player re-enters refund(i) from its receive function and is paid again and again.", fix: "Remove the player first (swap and pop), then send. Or add nonReentrant." },
      { n: 2, cls: "Weak randomness", sev: "H", why: "block.timestamp and msg.sender are known or chosen by the caller. They can try until they win.", fix: "Use Chainlink VRF or a commit-reveal scheme." },
      { n: 3, cls: "Denial of service", sev: "M", why: "One loop pays every player with transfer. A single player contract that reverts, or enough players to run out of gas, blocks the draw forever.", fix: "Let players pull their rebate, and never loop over an unbounded array." },
      { n: 4, cls: "Unchecked return value", sev: "L", why: "send returns false on failure. If the winner cannot receive ETH the draw 'succeeds' and the pot is stuck or lost.", fix: "Use call and require(ok), or store the prize for the winner to withdraw." },
    ],
  },
  {
    id: "A3", title: "StakePool", level: "Advanced", minutes: 10,
    intro: "A staking pool on a proxy. Four bugs, each in a different function.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IPair {
    function getReserves() external view returns (uint112, uint112, uint32);
}

contract StakePool {
    address public admin;
    bool public ready;
    uint256 public totalStaked;
    uint256 public rewardPerSecond;
    mapping(address => uint256) public staked;
    mapping(address => uint256) public lastClaim;
    IPair public pair;

    function initialize(address _admin, IPair _pair) external { //@1
        admin = _admin; //@1
        pair = _pair;
        ready = true;
    }

    function setReward(uint256 perSecond) external {
        require(msg.sender == admin, "not admin");
        rewardPerSecond = perSecond;
    }

    function stake() external payable {
        staked[msg.sender] += msg.value;
        totalStaked += msg.value;
        lastClaim[msg.sender] = block.timestamp;
    }

    function pending(address who) public view returns (uint256) {
        uint256 elapsed = block.timestamp - lastClaim[who];
        return elapsed * rewardPerSecond / totalStaked * staked[who]; //@2
    }

    function tokenValue(uint256 amount) public view returns (uint256) {
        (uint112 r0, uint112 r1, ) = pair.getReserves();
        return amount * uint256(r1) / uint256(r0); //@3
    }

    function run(address helper, bytes calldata data) external { //@4
        (bool ok, ) = helper.delegatecall(data); //@4
        require(ok, "helper failed");
    }
}`,
    bugs: [
      { n: 1, cls: "Unprotected initializer", sev: "H", why: "initialize has no guard. Anyone can call it, again, and make themselves admin or point pair at a contract they control.", fix: "Use OpenZeppelin Initializable (initializer modifier) and lock the implementation in its constructor." },
      { n: 2, cls: "Precision loss", sev: "M", why: "Dividing by totalStaked before multiplying by the user's stake rounds the reward per token down to a whole number first. Small stakers get zero.", fix: "Multiply first: elapsed * rewardPerSecond * staked[who] / totalStaked." },
      { n: 3, cls: "Oracle manipulation", sev: "H", why: "The price is the live ratio of one pool's reserves. A flash loan can move it for one transaction and the pool will use that price.", fix: "Use a Chainlink feed or a TWAP over a long window, not spot reserves." },
      { n: 4, cls: "Arbitrary delegatecall", sev: "H", why: "The caller chooses the helper. A delegatecall runs the helper's code with this contract's storage and balance, so it can overwrite admin or send out all the ETH.", fix: "Remove it, or delegatecall only to a fixed, trusted library address." },
    ],
  },
  {
    id: "A4", title: "SignedVault", level: "Advanced", minutes: 10,
    intro: "A vault that deposits tokens, pays signed claims and reads a price. Four bugs.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

interface IFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

contract SignedVault {
    IERC20 public immutable token;
    IFeed public immutable feed;
    address public immutable signer;
    address public owner;
    mapping(address => uint256) public credit;

    constructor(IERC20 t, IFeed f, address s) {
        token = t;
        feed = f;
        signer = s;
        owner = msg.sender;
    }

    function deposit(uint256 amount) external {
        require(token.transferFrom(msg.sender, address(this), amount), "transfer failed");
        credit[msg.sender] += amount; //@1
    }

    function claim(uint256 amount, uint8 v, bytes32 r, bytes32 s) external {
        bytes32 digest = keccak256(abi.encodePacked(msg.sender, amount)); //@2
        require(ecrecover(digest, v, r, s) == signer, "bad sig"); //@2
        credit[msg.sender] += amount;
    }

    function price() public view returns (uint256) {
        (, int256 answer, , , ) = feed.latestRoundData(); //@3
        return uint256(answer);
    }

    function creditValue(address who) external view returns (uint256) {
        return credit[who] * price();
    }

    function rescue(address to, uint256 amount) external {
        require(msg.sender == owner, "not owner"); //@4
        require(token.transfer(to, amount), "transfer failed"); //@4
    }
}`,
    bugs: [
      { n: 1, cls: "Fee-on-transfer tokens", sev: "M", why: "The vault credits the amount requested. A token that takes a fee delivers less, so credit is higher than the tokens held and the last withdrawers cannot be paid.", fix: "Measure the balance before and after the transfer and credit the difference." },
      { n: 2, cls: "Signature replay", sev: "H", why: "The signed message is only (user, amount). The same signature can be submitted again and again, and it is valid on any other deployment with the same signer.", fix: "Include a nonce, the contract address and block.chainid in the hash, and mark each nonce used. Prefer EIP-712." },
      { n: 3, cls: "Stale oracle data", sev: "M", why: "Only the answer is read. The timestamp, the round and the sign are ignored, so a frozen or negative price is used as if it were live.", fix: "Check answer > 0, updatedAt is recent, and answeredInRound is current." },
      { n: 4, cls: "Centralization risk", sev: "M", why: "The owner can withdraw any amount of the users' tokens at any time with no delay or limit.", fix: "Remove it, limit it to stuck tokens that are not user deposits, and put it behind a timelock and a multisig." },
    ],
  },
  {
    id: "A5", title: "ShareVault", level: "Expert", minutes: 12,
    intro: "An ETH vault that mints shares and compounds through a router. Four bugs, two of them subtle.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IRouter {
    function swapExactETHForTokens(uint256 minOut, address[] calldata path, address to, uint256 deadline)
        external payable returns (uint256[] memory);
}

contract ShareVault {
    mapping(address => uint256) public shares;
    uint256 public totalShares;
    IRouter public router;

    function totalAssets() public view returns (uint256) {
        return address(this).balance;
    }

    function deposit() external payable returns (uint256 minted) {
        uint256 assets = totalAssets() - msg.value;
        minted = totalShares == 0 ? msg.value : msg.value * totalShares / assets; //@1
        shares[msg.sender] += minted;
        totalShares += minted;
    }

    function redeem(uint256 amount) external {
        uint256 out = amount * totalAssets() / totalShares;
        (bool ok, ) = msg.sender.call{value: out}(""); //@2
        require(ok, "send failed");
        shares[msg.sender] -= amount; //@2
        totalShares -= amount;
    }

    function compound(address[] calldata path) external {
        router.swapExactETHForTokens{value: 1 ether}(0, path, address(this), block.timestamp); //@3
    }

    function setRouter(IRouter r) external {
        router = r; //@4
    }

    receive() external payable {}
}`,
    bugs: [
      { n: 1, cls: "Vault inflation", sev: "H", why: "Shares are priced from the vault's balance. An attacker deposits 1 wei, donates a large amount directly, and later depositors round down to zero shares while the attacker owns the pool.", fix: "Use virtual shares and assets (an offset) or burn a minimum amount of shares on the first deposit. Revert if minted == 0." },
      { n: 2, cls: "Reentrancy", sev: "H", why: "ETH is sent before the shares are burned, so a contract can call redeem again from its receive function and be paid again for the same shares.", fix: "Burn first, then send (checks-effects-interactions), or add nonReentrant." },
      { n: 3, cls: "Front-running and MEV", sev: "M", why: "minOut is 0 and the deadline is block.timestamp, which is always valid. A bot can sandwich the swap and take nearly all of the value.", fix: "Pass a real minimum output (from an oracle or the caller) and a real deadline." },
      { n: 4, cls: "Missing access control", sev: "H", why: "Anyone can set the router to their own contract, and compound then sends the vault's ETH to it.", fix: "Restrict setRouter to the owner, ideally behind a timelock." },
    ],
  },
  {
    id: "A6", title: "GovProxy", level: "Auditor", minutes: 12,
    intro: "A governed protocol behind a proxy. Four bugs across two contracts. Think about who holds power and how the proxy and logic share storage.",
    src: String.raw`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IVotes {
    function balanceOf(address who) external view returns (uint256);
    function totalSupply() external view returns (uint256);
}

contract GovProxy {
    address public implementation; //@1
    address public admin;

    constructor(address impl) {
        implementation = impl;
        admin = msg.sender;
    }

    function upgradeTo(address impl) external {
        implementation = impl; //@2
    }

    fallback() external payable {
        address impl = implementation;
        assembly {
            calldatacopy(0, 0, calldatasize())
            let ok := delegatecall(gas(), impl, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            switch ok
            case 0 { revert(0, returndatasize()) }
            default { return(0, returndatasize()) }
        }
    }
}

contract GovLogic {
    address public owner; //@1
    IVotes public token;
    mapping(uint256 => uint256) public votes;
    mapping(uint256 => mapping(address => bool)) public voted;

    function vote(uint256 id) external {
        require(!voted[id][msg.sender], "voted");
        voted[id][msg.sender] = true;
        votes[id] += token.balanceOf(msg.sender); //@3
    }

    function execute(uint256 id, address target, bytes calldata data) external {
        require(votes[id] > token.totalSupply() / 2, "no quorum");
        (bool ok, ) = target.call(data);
        require(ok, "failed");
    }

    function emergencyExecute(address target, bytes calldata data) external {
        require(msg.sender == owner, "not owner"); //@4
        (bool ok, ) = target.call(data); //@4
        require(ok, "failed");
    }
}`,
    bugs: [
      { n: 1, cls: "Storage collision", sev: "H", why: "The proxy keeps 'implementation' in slot 0 and the logic keeps 'owner' in slot 0. Through delegatecall they are the same slot, so writing one corrupts the other and an upgrade can change the owner.", fix: "Store the implementation in the EIP-1967 slot and use a standard proxy such as OpenZeppelin's." },
      { n: 2, cls: "Unprotected upgrade", sev: "H", why: "Anyone can call upgradeTo and swap the logic for malicious code that takes everything.", fix: "Restrict upgrades to an admin behind a timelock and a multisig, or use a UUPS pattern with _authorizeUpgrade." },
      { n: 3, cls: "Governance attacks", sev: "H", why: "Voting power is the token balance right now. Someone can borrow tokens in a flash loan, vote, and repay in one transaction. The same tokens can also vote twice through another address.", fix: "Count votes from a past snapshot (ERC20Votes getPastVotes) so borrowed tokens cannot vote." },
      { n: 4, cls: "Centralization risk", sev: "M", why: "The owner can run any call with the contract's authority and skip the vote, a quorum and any delay.", fix: "Remove the backdoor or put it behind a timelock, a multisig and a narrow set of allowed actions." },
    ],
  },
];

/* Build the display form: strip tags, number the lines, attach bug lines. */
const DRILLS = DRILL_SRC.map((d) => {
  const lines = [];
  const at = {};
  d.src.split("\n").forEach((raw, i) => {
    const m = /\s*\/\/@(\d+)\s*$/.exec(raw);
    if (m) { (at[m[1]] = at[m[1]] || []).push(i + 1); lines.push(raw.slice(0, m.index)); }
    else lines.push(raw);
  });
  return Object.assign({}, d, {
    lines,
    bugs: d.bugs.map((b) => Object.assign({}, b, { lines: at[b.n] || [] })),
    max: d.bugs.reduce((s, b) => s + SEV_PTS[b.sev], 0),
  });
});

/* ------------------------------------------------------------------ scoring */
function scoreAudit(drill, findings) {
  const used = new Set();
  let points = 0, fp = 0;
  const hits = {};
  findings.forEach((f) => {
    const b = drill.bugs.find((x) => !used.has(x.n) && x.lines.includes(f.line));
    if (!b) { fp++; return; }
    used.add(b.n);
    const full = SEV_PTS[b.sev];
    let got, kind;
    if (f.cls === b.cls && f.sev === b.sev) { got = full; kind = "exact"; }
    else if (f.cls === b.cls) { got = Math.round(full * 0.6); kind = "severity"; }
    else { got = Math.round(full * 0.3); kind = "class"; }
    hits[b.n] = { got, kind, cls: f.cls, sev: f.sev };
    points += got;
  });
  const penalty = Math.max(0, fp - 2) * 10; // the first two false positives are free
  const score = Math.max(0, points - penalty);
  const pct = drill.max ? Math.round((score / drill.max) * 100) : 0;
  return { score, max: drill.max, points, penalty, fp, pct, hits, found: Object.keys(hits).length, total: drill.bugs.length,
    rating: pct >= 90 ? "Auditor ready" : pct >= 60 ? "Solid" : "Keep drilling" };
}
