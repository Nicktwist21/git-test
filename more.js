/* Additional questions (engineer-interview coverage), playbook entries, roadmap and interview prep.
   Loaded after challenges.js and enrich.js. Merges everything into CHALLENGES. */

const FORGE = 'import "forge-std/Test.sol";\n\n';

const MORE = [
  /* ===================== LEVEL 1 ===================== */
  {
    id: "1.7", lv: 1, type: "mcq", title: "Storage or memory?", sec: null,
    prompt: "Both functions try to add 1 to a user's score. The user starts at 0 and each function is called once for the same user. What is `users[who].score` afterwards?",
    concept: "Reference types (structs, arrays, strings) have a data location. `storage` points at the real on-chain data. `memory` is a temporary copy that disappears when the function ends. `calldata` is read-only input data.",
    steps: ["Look at how each function reads `users[who]`: with `memory` or `storage`?", "Decide whether each increment changes the on-chain value or only a local copy.", "Add up what actually persisted."],
    code: String.raw`contract Demo {
    struct User { uint256 score; }
    mapping(address => User) public users;

    function bumpA(address who) external {
        User memory u = users[who];
        u.score += 1;
    }

    function bumpB(address who) external {
        User storage u = users[who];
        u.score += 1;
    }
}`,
    options: ["2", "1", "0", "The second call reverts."],
    answer: 1,
    wrong: ["`bumpA` edits a memory copy, so its change is thrown away. Only one increment persists.", "", "`bumpB` writes through a storage pointer, so at least one increment persists.", "Neither function violates any rule. Both execute normally."],
    explain: "`memory` copies the struct, so `bumpA` changes only the copy. `bumpB` holds a storage reference, so its change is written to chain state.",
    why: ["This is one of the most common beginner bugs: a function that looks like it updates state but silently edits a copy. The compiler does not warn you.", "Copying a struct to memory also costs gas, because every field is read from storage. Use a storage pointer when you want to modify, and read single fields directly when you only need one."],
    best: ["Use `storage` references when you intend to modify state.", "Use `memory` for temporary work and for returning data.", "Use `calldata` for read-only external parameters.", "Write a test that reads state after the call to prove it changed."],
    hints: ["Which keyword makes a copy, and which makes a reference?", "A copy in memory disappears when the function returns.", "Only one of the two functions writes to the real contract state."],
  },
  {
    id: "1.8", lv: 1, type: "mcq", title: "The secret word", sec: "Private data on chain",
    prompt: "A game stores a `private` secret word and pays the whole balance to the first person who guesses it. How can a player win without any guessing?",
    concept: "`private` only stops other contracts from reading a variable through Solidity. All contract storage is public on the blockchain, and anyone can read any slot with a node call.",
    steps: ["Remember what a blockchain stores: every storage slot of every contract.", "Ask whether `private` removes data from storage or only changes what the compiler allows.", "Pick the option that reads the secret directly."],
    code: String.raw`contract Game {
    bytes32 private secretWord;     // "private" so nobody can see it

    constructor(bytes32 word) payable { secretWord = word; }

    function guess(bytes32 g) external {
        if (g == secretWord) {
            payable(msg.sender).transfer(address(this).balance);
        }
    }
}`,
    options: [
      "Read storage slot 0 of the contract with `eth_getStorageAt` (or `cast storage`), then submit the value as the guess.",
      "Call `secretWord()`. The compiler generates a getter for every variable.",
      "Nothing, `private` encrypts the value on chain.",
      "Only the contract deployer can read it.",
    ],
    answer: 0,
    wrong: ["", "`private` variables get no getter. But the data is still readable another way.", "Nothing on Ethereum is encrypted. `private` is a compiler rule, not a security feature.", "Storage is readable by anyone running or querying a node, not only the deployer."],
    explain: "Anything in storage can be read off-chain with `eth_getStorageAt`, no gas or permission needed. `private` only restricts access from other contracts in Solidity code.",
    why: ["The secret was written in the constructor transaction, which is also public calldata. Even if it were not stored, the deployment transaction reveals it.", "Never put passwords, private keys, unrevealed game state or sealed bids in contract storage or calldata."],
    fixCode: String.raw`// Store only a hash of the secret. The secret itself never touches the chain until guessed.
bytes32 public immutable secretHash;

constructor(bytes32 hash) payable { secretHash = hash; }

function guess(string calldata g) external {
    require(keccak256(bytes(g)) == secretHash, "wrong");
    payable(msg.sender).transfer(address(this).balance);
}
// Warning: the guess is visible in the mempool and can be front-run by a bot.
// For real prizes use commit-reveal so a bot cannot copy your answer.`,
    best: ["Assume every storage slot and every transaction input is public.", "Store hashes, not secrets.", "Use commit-reveal for hidden information (auctions, games).", "Use off-chain signing or zero-knowledge proofs for private data."],
    real: "Ethernaut's 'Privacy' level and many on-chain poker and hidden-information games fall to this exact mistake.",
    hints: ["Does `private` remove the data from the blockchain?", "Think about how block explorers and wallets read contract data.", "Look for an option that reads a storage slot directly."],
  },
  {
    id: "1.9", lv: 1, type: "code", title: "Interface and inheritance", sec: null,
    prompt: "Define an interface `IShape` with `area()`, then write `Square`, which implements it. `Square` stores its side as a public immutable and returns side times side.",
    concept: "An `interface` lists function signatures without code. A contract that `is` an interface must implement every function. Interfaces are how contracts talk to unknown contracts (like ERC-20 tokens) safely.",
    steps: [
      "Declare `interface IShape { function area() external view returns (uint256); }`.",
      "Declare `contract Square is IShape`.",
      "Add `uint256 public immutable side;` and a constructor `constructor(uint256 _side)` that sets it.",
      "Implement `area()` as `external view`, returning `side * side`.",
    ],
    starter: HEAD + String.raw`// 1. interface IShape with area()
// 2. contract Square is IShape
//    - public immutable side, set in the constructor
//    - area() returns side * side
`,
    solution: HEAD + String.raw`interface IShape {
    function area() external view returns (uint256);
}

contract Square is IShape {
    uint256 public immutable side;

    constructor(uint256 _side) {
        side = _side;
    }

    function area() external view returns (uint256) {
        return side * side;
    }
}`,
    explain: "Interfaces separate what a contract does from how it does it. Callers depend only on the signature, so implementations can be swapped.",
    why: ["Since Solidity 0.8.8 you no longer need the `override` keyword when implementing an interface function, although many codebases still write it.", "In real work you meet interfaces constantly: `IERC20`, `IERC721`, Chainlink's `AggregatorV3Interface`, Uniswap's `IUniswapV2Router`."],
    best: ["Program against interfaces, not concrete contracts.", "Define interfaces in their own files and import them.", "Keep interface function mutability accurate (`view` vs non-view).", "Use ERC-165 `supportsInterface` for standards that need discovery."],
    hints: ["An interface has function signatures ending in `;`, no bodies.", "A contract implements an interface with `is InterfaceName`.", "Set the immutable in the constructor, and return `side * side`."],
  },

  /* ===================== LEVEL 2 ===================== */
  {
    id: "2.7", lv: 2, type: "code", title: "Roles instead of one owner", sec: "Missing access control",
    prompt: "Build role-based access control: one `admin` who manages minters, and approved minters who may mint. Two modifiers, one admin function, one minter function.",
    concept: "A single owner is a single point of failure. Role-based access control (RBAC) gives each privilege its own role, so a compromised minter cannot change who the admin is.",
    steps: [
      "Write `modifier onlyAdmin()` that reverts with `NotAdmin()` unless `msg.sender == admin`.",
      "Write `modifier onlyMinter()` that reverts with `NotMinter()` unless `isMinter[msg.sender]`.",
      "Write `setMinter(address who, bool allowed) external onlyAdmin` that updates `isMinter`.",
      "Write `mint(address to, uint256 amount) external onlyMinter` that does `minted[to] += amount`.",
    ],
    starter: HEAD + String.raw`contract Roles {
    address public admin = msg.sender;
    mapping(address => bool) public isMinter;
    mapping(address => uint256) public minted;

    error NotAdmin();
    error NotMinter();

    // modifier onlyAdmin
    // modifier onlyMinter
    // setMinter(address who, bool allowed): admin only
    // mint(address to, uint256 amount): minter only

}`,
    solution: HEAD + String.raw`contract Roles {
    address public admin = msg.sender;
    mapping(address => bool) public isMinter;
    mapping(address => uint256) public minted;

    error NotAdmin();
    error NotMinter();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    modifier onlyMinter() {
        if (!isMinter[msg.sender]) revert NotMinter();
        _;
    }

    function setMinter(address who, bool allowed) external onlyAdmin {
        isMinter[who] = allowed;
    }

    function mint(address to, uint256 amount) external onlyMinter {
        minted[to] += amount;
    }
}`,
    explain: "Separate roles limit the damage of a single compromised key. Admin changes who can mint, minters can only mint.",
    why: ["Least privilege is the core idea: each account gets only the permissions it needs. If a minter key leaks, the attacker can mint but cannot appoint new minters or take over.", "OpenZeppelin `AccessControl` implements this with role identifiers, `grantRole`, `revokeRole` and `renounceRole`."],
    best: ["Apply least privilege and use separate roles for separate powers.", "Use OpenZeppelin `AccessControl` rather than hand-rolling roles.", "Make the admin a multisig and add a timelock for role changes.", "Emit events for every role change.", "Test every restricted function with an unauthorized caller."],
    real: "Many 2021 to 2023 incidents were stolen admin keys that held every power at once, for example the Ronin bridge (about $620M, March 2022) where a small validator set was compromised.",
    hints: ["A modifier body ends with `_;` where the function code runs.", "`onlyMinter` should check the mapping: `isMinter[msg.sender]`.", "Attach the modifiers after `external` in each function header."],
  },
  {
    id: "2.8", lv: 2, type: "mcq", title: "Exactly seven ETH", sec: "Force-fed ETH",
    prompt: "Players deposit 1 ETH at a time. The player who brings the balance to exactly 7 ETH becomes the winner. How can an attacker permanently break the game without winning?",
    concept: "A contract cannot reject all ETH. `selfdestruct` (and block rewards, and pre-funding a not-yet-deployed address) can push ETH into a contract without running its code. So `address(this).balance` is not a number you control.",
    steps: ["Find where the contract compares `address(this).balance` to a fixed number.", "Ask whether anyone can raise that balance without calling `deposit()`.", "Decide what happens to the checks if the balance jumps past 7."],
    code: String.raw`contract Game {
    uint256 public constant TARGET = 7 ether;
    address public winner;

    function deposit() external payable {
        require(msg.value == 1 ether, "1 ETH only");
        require(address(this).balance <= TARGET, "game over");
        if (address(this).balance == TARGET) winner = msg.sender;
    }

    function claim() external {
        require(msg.sender == winner, "not winner");
        payable(winner).transfer(address(this).balance);
    }
}`,
    options: [
      "Force-send ETH with a `selfdestruct` from another contract so the balance goes past 7 ETH. Every later `deposit` reverts and nobody can ever win.",
      "Call `claim()` first.",
      "Reenter `deposit()`.",
      "There is no attack. The contract rejects unexpected ETH.",
    ],
    answer: 0,
    wrong: ["", "`claim` requires `winner`, which is unset until someone reaches exactly 7 ETH. It does not help.", "There is no external call in `deposit`, so there is nothing to re-enter.", "A contract cannot refuse ETH sent by selfdestruct. No code runs on receipt."],
    explain: "Forced ETH bypasses `deposit` and `receive`. Once the balance exceeds 7 ETH, `require(balance <= TARGET)` fails forever and `== TARGET` can never be true.",
    why: ["Because the attacker sends the ETH through `selfdestruct`, your contract cannot refuse it. After Dencun (EIP-6780) `selfdestruct` only deletes code when called in the creating transaction, but it still force-sends ETH.", "The mistake is using `address(this).balance` as business logic. Contract balance and your accounting are two different numbers."],
    fixCode: String.raw`// Track your own accounting. Never use address(this).balance for logic.
uint256 public totalDeposited;

function deposit() external payable {
    require(msg.value == 1 ether, "1 ETH only");
    require(totalDeposited < TARGET, "game over");
    totalDeposited += msg.value;
    if (totalDeposited == TARGET) winner = msg.sender;
}`,
    best: ["Keep an internal counter for deposits and balances.", "Treat `address(this).balance` as a number attackers can raise at will.", "Use `>=` style comparisons where a balance check is unavoidable.", "Write a test that force-sends ETH with a helper contract."],
    real: "Ethernaut's 'Force' level teaches exactly this, and real games and escrows have been bricked by it.",
    hints: ["Can ETH enter a contract without calling any of its functions?", "What does `selfdestruct(target)` do with the destroyed contract's ETH?", "What happens to the two balance checks once the balance exceeds 7 ETH?"],
  },
  {
    id: "2.9", lv: 2, type: "code", title: "A one-week time lock", sec: null,
    prompt: "Write a `TimeLock`. Deposits are locked for one week (each deposit restarts the clock). `withdraw()` refuses early requests and otherwise pays out everything safely.",
    concept: "`block.timestamp` is the current block's time in seconds. Time units like `1 weeks` are built in. Validators can shift timestamps by a few seconds, which is irrelevant for week-scale locks but matters for second-scale logic.",
    steps: [
      "`deposit()` is `external payable`. Add `msg.value` to `balances[msg.sender]`.",
      "Set `unlockTime[msg.sender] = block.timestamp + 1 weeks;`.",
      "In `withdraw()`, if `block.timestamp < unlockTime[msg.sender]`, `revert StillLocked(unlockTime[msg.sender]);`.",
      "Read the amount, zero the balance, then send with `call` and require success (CEI).",
    ],
    starter: HEAD + String.raw`contract TimeLock {
    mapping(address => uint256) public balances;
    mapping(address => uint256) public unlockTime;

    error StillLocked(uint256 unlockAt);

    // deposit(): payable. Credit the sender and lock their funds for 1 weeks from now
    // withdraw(): revert StillLocked(...) if too early, otherwise pay out everything (CEI)

}`,
    solution: HEAD + String.raw`contract TimeLock {
    mapping(address => uint256) public balances;
    mapping(address => uint256) public unlockTime;

    error StillLocked(uint256 unlockAt);

    function deposit() external payable {
        balances[msg.sender] += msg.value;
        unlockTime[msg.sender] = block.timestamp + 1 weeks;
    }

    function withdraw() external {
        if (block.timestamp < unlockTime[msg.sender]) revert StillLocked(unlockTime[msg.sender]);
        uint256 amount = balances[msg.sender];
        balances[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "send failed");
    }
}`,
    explain: "A time lock combines a stored deadline, a check against `block.timestamp`, and a safe payout.",
    why: ["Each deposit restarts the lock for the whole balance. That is a design decision: it protects the depositor from forgetting, but it also lets someone else's deposit-on-behalf extend your lock if you add that feature later. State such rules explicitly.", "Zeroing before sending keeps the withdrawal safe against reentrancy."],
    best: ["Use time units (`1 weeks`) rather than magic numbers.", "Do not use `block.timestamp` for tight (seconds-scale) randomness or races.", "Return the unlock time in the error so UIs can show it.", "Test with `vm.warp` in Foundry to jump forward in time."],
    hints: ["Time units are built in: `1 weeks`.", "Compare `block.timestamp` with the stored unlock time before paying out.", "Use the same pattern as the safe bank: zero first, then `call`, then require the flag."],
  },
  {
    id: "2.10", lv: 2, type: "code", title: "Your first Foundry tests", sec: null,
    prompt: "Write a Foundry test contract for `Vault`: a `setUp` that deploys it, a test that the owner can call `setFee`, and a test that a stranger reverts with `NotOwner`.",
    concept: "Foundry tests are Solidity contracts that inherit `Test`. `setUp()` runs before each test. Functions named `test...` are run. Cheatcodes on `vm` (like `vm.prank` and `vm.expectRevert`) let you impersonate callers and assert failures.",
    steps: [
      "Add `Vault vault;` and `function setUp() public { vault = new Vault(); }`.",
      "Write `test_OwnerCanSetFee()` that calls `vault.setFee(100)` (this test contract is the owner, because it deployed the vault).",
      "Write `test_RevertWhen_NotOwner()`: `vm.prank(address(0xBEEF));` then `vm.expectRevert(Vault.NotOwner.selector);` then `vault.setFee(100);`.",
      "Order matters: set up `expectRevert` before the call that should fail.",
    ],
    starter: HEAD + FORGE + String.raw`contract Vault {
    address public owner = msg.sender;
    error NotOwner();

    function setFee(uint256) external {
        if (msg.sender != owner) revert NotOwner();
    }
}

contract VaultTest is Test {
    Vault vault;

    // setUp(): deploy a new Vault
    // test_OwnerCanSetFee(): call setFee as the owner
    // test_RevertWhen_NotOwner(): prank as address(0xBEEF), expect NotOwner, call setFee

}`,
    solution: HEAD + FORGE + String.raw`contract Vault {
    address public owner = msg.sender;
    error NotOwner();

    function setFee(uint256) external {
        if (msg.sender != owner) revert NotOwner();
    }
}

contract VaultTest is Test {
    Vault vault;

    function setUp() public {
        vault = new Vault();
    }

    function test_OwnerCanSetFee() public {
        vault.setFee(100);
    }

    function test_RevertWhen_NotOwner() public {
        vm.prank(address(0xBEEF));
        vm.expectRevert(Vault.NotOwner.selector);
        vault.setFee(100);
    }
}`,
    explain: "A positive test proves the allowed path works. A negative test proves the forbidden path really fails. Security tests are mostly negative tests.",
    why: ["`vm.prank` changes `msg.sender` only for the next call. Use `vm.startPrank` and `vm.stopPrank` for several calls.", "Naming tests `test_RevertWhen_...` is a common convention (it is also what `forge fmt` and the Foundry book recommend). Employers expect to see tests like these in every portfolio repo."],
    best: ["Test the happy path, every revert path, and every access-control rule.", "Use `vm.expectRevert` with the exact custom error selector.", "Run `forge test -vvv` to see traces on failure.", "Use `forge coverage` to find untested branches."],
    hints: ["A test contract inherits `Test` and has `setUp()`.", "The test contract deployed the vault, so it is the owner.", "Use `vm.prank` and `vm.expectRevert` before the call that should fail."],
  },

  /* ===================== LEVEL 3 ===================== */
  {
    id: "3.8", lv: 3, type: "code", title: "ERC-20 allowances", sec: null,
    prompt: "Add the second half of ERC-20: `approve` lets a spender use your tokens, and `transferFrom` lets the spender move them. `transferFrom` must spend the allowance.",
    concept: "A spender can only move tokens you approved. `allowance[owner][spender]` stores how much. `transferFrom` is called by the spender, so `msg.sender` is the spender and `from` is the token owner.",
    steps: [
      "Write `approve(address spender, uint256 value) external returns (bool)`: set `allowance[msg.sender][spender] = value`, emit `Approval`, return true.",
      "Write `transferFrom(address from, address to, uint256 value) external returns (bool)`.",
      "Spend the allowance: `allowance[from][msg.sender] -= value;` (reverts on underflow in 0.8).",
      "Move the balance (`balanceOf[from] -= value; balanceOf[to] += value;`), emit `Transfer`, return true.",
    ],
    starter: HEAD + String.raw`contract MiniToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Transfer(address indexed from, address indexed to, uint256 value);

    // approve(address spender, uint256 value) returns (bool)
    // transferFrom(address from, address to, uint256 value) returns (bool)

}`,
    solution: HEAD + String.raw`contract MiniToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Transfer(address indexed from, address indexed to, uint256 value);

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        allowance[from][msg.sender] -= value;
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
        return true;
    }
}`,
    explain: "`transferFrom` is how DeFi protocols pull your tokens: you approve once, then the protocol moves them when you use it.",
    why: ["Spending the allowance before moving funds, and relying on checked arithmetic to revert on insufficient allowance or balance, keeps the function short and safe.", "Many tokens skip the allowance decrement when it equals `type(uint256).max` (infinite approval) to save gas. That is a convenience with a security cost, see the next lesson."],
    best: ["Emit `Approval` and `Transfer` exactly as the EIP says.", "Offer `increaseAllowance`/`decreaseAllowance` or `permit` to avoid the approve race.", "Never let `transferFrom` skip the allowance check for `msg.sender`.", "Test: no allowance, partial allowance, exact allowance."],
    hints: ["`allowance[owner][spender]` is a nested mapping.", "In `transferFrom`, the owner is `from` and the spender is `msg.sender`.", "Subtract the allowance first. Checked arithmetic reverts if it is too small."],
  },
  {
    id: "3.9", lv: 3, type: "mcq", title: "A signature you did not know was a payment", sec: "Token approval risks",
    prompt: "A user visits a fake airdrop site and signs a wallet message titled 'Claim' (no transaction, no gas). Later their tokens are gone. What happened?",
    concept: "ERC-20 `approve` needs a transaction. `permit` (EIP-2612) lets a user grant the same allowance with an off-chain signature. Whoever holds the signature can submit it and then call `transferFrom`.",
    steps: ["Recall that `permit` creates an allowance from a signature.", "Ask who receives the allowance when the site chooses the `spender`.", "Pick the option that explains how tokens moved without a transaction from the victim."],
    code: String.raw`// What the fake site actually asked the wallet to sign (EIP-712 typed data)
Permit({
    owner:    victim,
    spender:  attacker,          // attacker's address
    value:    type(uint256).max, // unlimited
    nonce:    token.nonces(victim),
    deadline: far future
})`,
    options: [
      "They signed a Permit. The attacker submitted it on-chain to get an unlimited allowance, then called `transferFrom` to drain their tokens.",
      "Their private key leaked from the signature.",
      "Signing a message has no effect on tokens.",
      "The site changed the token contract's code.",
    ],
    answer: 0,
    wrong: ["", "A signature never reveals the private key. The danger is what the signed data authorizes.", "Typed-data signatures can authorize real actions. Permit is exactly such a case.", "Nobody can change an immutable token contract's code through a user signature."],
    explain: "A Permit signature is an off-chain allowance. It costs the victim nothing to sign and costs the attacker one cheap transaction to use.",
    why: ["The victim never sent a transaction, so wallet warnings about spending permissions may not appear. This is why 'signing is safe' is a dangerous myth.", "Unlimited approvals multiply the risk: a compromised or malicious spender can take everything at any later time, not only at signing."],
    fixCode: String.raw`// Contract side: request exact amounts via permit in the same transaction as the action
function depositWithPermit(uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external {
    // try/catch: if someone front-ran the permit, the allowance may already exist
    try IERC20Permit(address(token)).permit(msg.sender, address(this), amount, deadline, v, r, s) {} catch {}
    token.safeTransferFrom(msg.sender, address(this), amount);
    // credit the deposit ...
}
// User side: approve exact amounts, revoke after use, read what you are signing.`,
    best: [
      "Approve exact amounts, not `type(uint256).max`, when you can.",
      "Use `permit` with a short deadline and in the same transaction as the action.",
      "Wrap `permit` in try/catch so a front-run permit does not grief the call.",
      "Users: read signature prompts, and revoke old approvals (for example with Revoke.cash).",
    ],
    real: "Permit-based phishing drained many wallets in 2023. The 'Inferno Drainer' kits relied heavily on permit and `setApprovalForAll` signatures.",
    hints: ["What does EIP-2612 `permit` do?", "Who gets to submit the signature on-chain?", "The attacker chose the `spender` field."],
  },
  {
    id: "3.10", lv: 3, type: "code", title: "Pack the struct", sec: null,
    prompt: "This struct uses 5 storage slots. Reorder the fields (same names, same types) so it fits in 3 slots.",
    concept: "Storage is made of 32-byte slots. Adjacent small variables share a slot, but only if they are declared next to each other. A `uint256` always takes a whole slot. Every extra slot costs about 20,000 gas to write the first time.",
    steps: [
      "Count bytes: `uint256` is 32, `uint64` is 8, `uint8` is 1.",
      "The three small fields (8 + 1 + 1 = 10 bytes) fit in one slot, but only when declared adjacent.",
      "Group the two `uint256` fields together, and put the three small fields next to each other.",
      "Do not rename or retype anything.",
    ],
    starter: HEAD + String.raw`contract Positions {
    struct Position {
        uint8 flag;       // slot 0 (wastes 31 bytes)
        uint256 amount;   // slot 1
        uint8 kind;       // slot 2 (wastes 31 bytes)
        uint256 start;    // slot 3
        uint64 end;       // slot 4
    }

    Position[] public positions;
}`,
    solution: HEAD + String.raw`contract Positions {
    struct Position {
        uint256 amount;   // slot 0
        uint256 start;    // slot 1
        uint64 end;       // slot 2 (8 bytes)
        uint8 flag;       //        (1 byte)
        uint8 kind;       //        (1 byte)
    }

    Position[] public positions;
}`,
    explain: "Declaration order decides slot packing. Put small types together so the compiler can share a slot between them.",
    why: ["Packing saves storage writes, which are the most expensive thing you do on-chain. Reads of packed fields in the same slot are cheaper too, because one SLOAD fetches several variables.", "Packing has a cost: touching a packed field reads and rewrites the whole slot, and you must be sure `uint64` and `uint8` are big enough. Never shrink types that user input could overflow."],
    best: ["Run `forge inspect Positions storage-layout` to see the real layout.", "Pack variables that are read and written together.", "Do not pack across values that must be upgraded independently in upgradeable contracts without care.", "Measure with `forge snapshot` before and after."],
    hints: ["Each `uint256` fills a whole slot.", "Small types share a slot only if declared next to each other.", "Put `end`, `flag` and `kind` right next to one another."],
  },
  {
    id: "3.11", lv: 3, type: "code", title: "Swap with a safety net", sec: "Front-running and MEV",
    prompt: "A swap function with no protection gets sandwiched by bots. Add slippage and deadline protection: `swap(amountIn, minOut, deadline)`.",
    concept: "Transactions wait in a public mempool. A searcher can place a buy before yours and a sell after yours (a sandwich), moving the price against you. Slippage limits (`minOut`) and deadlines are the minimum defense every swap needs.",
    steps: [
      "Write `swap(uint256 amountIn, uint256 minOut, uint256 deadline) external returns (uint256 out)`.",
      "If `block.timestamp > deadline`, `revert Expired();` before doing anything else.",
      "Call `out = _swap(amountIn);`.",
      "If `out < minOut`, `revert TooLittleReceived(out, minOut);`.",
    ],
    starter: HEAD + String.raw`contract Swapper {
    error Expired();
    error TooLittleReceived(uint256 got, uint256 min);

    // swap(uint256 amountIn, uint256 minOut, uint256 deadline) returns (uint256 out)
    //   1. revert Expired() if block.timestamp > deadline
    //   2. out = _swap(amountIn)
    //   3. revert TooLittleReceived(out, minOut) if out < minOut

    function _swap(uint256 amountIn) internal returns (uint256 out) {
        out = amountIn; // stand-in for a real AMM call
    }
}`,
    solution: HEAD + String.raw`contract Swapper {
    error Expired();
    error TooLittleReceived(uint256 got, uint256 min);

    function swap(uint256 amountIn, uint256 minOut, uint256 deadline) external returns (uint256 out) {
        if (block.timestamp > deadline) revert Expired();
        out = _swap(amountIn);
        if (out < minOut) revert TooLittleReceived(out, minOut);
    }

    function _swap(uint256 amountIn) internal returns (uint256 out) {
        out = amountIn; // stand-in for a real AMM call
    }
}`,
    explain: "`minOut` caps the damage a sandwich can do, and `deadline` stops a transaction from being held and executed later at a worse price.",
    why: ["Without `minOut`, a bot can move the price far enough that you receive almost nothing, and still profit by moving it back. With it, the swap reverts if the price moves past your tolerance.", "The deadline matters because a validator or bot can hold a pending transaction and execute it when it benefits them."],
    best: ["Every swap, deposit, withdrawal and liquidation interface should take min/max bounds.", "Compute `minOut` off-chain from a fair price, not on-chain from the same pool.", "Use private mempools or MEV-protected RPCs (Flashbots Protect) for large trades.", "Consider batch auctions and commit-reveal for contract-level protection.", "Model searcher behavior in fork tests."],
    real: "Sandwich attacks extract hundreds of millions of dollars per year from users of AMMs on Ethereum. Slippage limits are what bound that loss for each swap.",
    hints: ["Two protections: a price floor and a time limit.", "Check the deadline before you do anything expensive.", "Compare the real output with `minOut` after the swap."],
  },
  {
    id: "3.12", lv: 3, type: "mcq", title: "transfer, send or call?", sec: null,
    prompt: "A reviewer says: 'Replace `payable(to).transfer(amount)` with a low-level `call`.' Why?",
    concept: "`transfer` and `send` forward a fixed 2300 gas. That was meant to prevent reentrancy, but gas costs change, and smart-contract wallets often need more gas just to receive ETH.",
    steps: ["Recall how much gas `transfer` forwards.", "Think about a recipient that is a proxy or multisig wallet that does a storage read in `receive()`.", "Decide what the safer modern pattern is."],
    code: String.raw`function pay(address payable to, uint256 amount) external {
    to.transfer(amount);          // forwards a fixed 2300 gas
}`,
    options: [
      "`transfer` hard-codes 2300 gas. Recipients that need more (proxy wallets, anything touching storage) fail forever, and gas repricings can break previously working recipients.",
      "`transfer` was removed from Solidity.",
      "`call` is always cheaper.",
      "`transfer` is vulnerable to reentrancy because it forwards all gas.",
    ],
    answer: 0,
    wrong: ["", "`transfer` still compiles. It is discouraged, not removed.", "`call` is not generally cheaper. The reason is correctness and flexibility.", "It is the opposite. `call` forwards all gas, which is why it needs CEI or a guard."],
    explain: "Use `call` with a success check and CEI or `nonReentrant`. Do not rely on a gas stipend for safety.",
    why: ["Gas repricing (EIP-1884, EIP-2929) made some recipients stop working with `transfer` because their `receive()` cost more than 2300 gas. You cannot patch this later in an immutable contract.", "Security by gas limit is fragile. The robust way to prevent reentrancy is ordering and guards, not starving the callee."],
    best: ["Send ETH with `call{value: amount}(\"\")` and require success.", "Follow CEI or use `nonReentrant` around the call.", "Use pull payments when many recipients are involved.", "Document the assumptions you make about recipients."],
    hints: ["How much gas does `transfer` forward?", "Which kinds of recipients need more gas than that?", "What must you add when you use `call` instead?"],
  },
  {
    id: "3.13", lv: 3, type: "code", title: "A fuzz test", sec: null,
    prompt: "A unit test checks one amount. A fuzz test checks thousands. Write a fuzz test for `Bank` that takes a random amount, funds this test contract with it, deposits it, checks the bank recorded it, withdraws the same amount, then checks the bank's record is back to 0 and that this contract got its ETH back.",
    concept: "In Foundry, a test with parameters becomes a fuzz test: Foundry calls it with many random values. `vm.assume` discards unwanted inputs, `vm.deal` gives an address ETH, and `assertEq` checks equality.",
    steps: [
      "Declare `function testFuzz_DepositThenWithdraw(uint96 amount) public`.",
      "Skip the useless case with `vm.assume(amount > 0);`.",
      "Fund this contract: `vm.deal(address(this), amount);`.",
      "Deposit, then assert `bank.balances(address(this))` equals `amount`.",
      "Withdraw the same amount, then assert the recorded balance is 0 and `address(this).balance` equals `amount` again.",
    ],
    starter: HEAD + FORGE + String.raw`contract Bank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) external {
        require(balances[msg.sender] >= amount, "insufficient");
        balances[msg.sender] -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "send failed");
    }
}

contract BankFuzzTest is Test {
    Bank bank;

    function setUp() public {
        bank = new Bank();
    }

    receive() external payable {}

    // testFuzz_DepositThenWithdraw(uint96 amount)
    //   - vm.assume(amount > 0)
    //   - vm.deal(address(this), amount)
    //   - deposit, assert the recorded balance equals amount
    //   - withdraw the same amount
    //   - assert the recorded balance is 0 and address(this).balance == amount

}`,
    solution: HEAD + FORGE + String.raw`contract Bank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) external {
        require(balances[msg.sender] >= amount, "insufficient");
        balances[msg.sender] -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "send failed");
    }
}

contract BankFuzzTest is Test {
    Bank bank;

    function setUp() public {
        bank = new Bank();
    }

    receive() external payable {}

    function testFuzz_DepositThenWithdraw(uint96 amount) public {
        vm.assume(amount > 0);
        vm.deal(address(this), amount);

        bank.deposit{value: amount}();
        assertEq(bank.balances(address(this)), amount);

        bank.withdraw(amount);
        assertEq(bank.balances(address(this)), 0);
        assertEq(address(this).balance, amount);
    }
}`,
    explain: "Fuzzing explores amounts you would never think to type: 1 wei, huge values, powers of two. It is the cheapest way to find edge-case bugs.",
    why: ["Using `uint96` keeps amounts realistic (below about 79 billion ETH) so `vm.deal` does not overflow. Prefer `bound(amount, 1, 1e24)` when you need a specific range.", "The test contract needs `receive()` because the bank sends ETH back to it. Forgetting that is a classic first-day Foundry error."],
    best: ["Prefer `bound` over `vm.assume` when most random inputs would be rejected.", "Run with more runs in CI: `forge test --fuzz-runs 10000`.", "Fuzz every function that does arithmetic.", "Keep failing seeds and cases as permanent regression tests."],
    hints: ["Parameters on a `testFuzz_` function become random inputs.", "`vm.deal(address(this), amount)` gives the test ETH to deposit.", "The test needs a `receive()` to get the withdrawal back, which is already in the starter."],
  },

  /* ===================== LEVEL 4 ===================== */
  {
    id: "4.7", lv: 4, type: "code", title: "Share math with a virtual offset", sec: "Vault inflation",
    prompt: "Write the share accounting for a vault that is safe against the first-depositor inflation attack. `previewDeposit(assets)` must use a virtual offset: `assets * (totalShares + 1e3) / (totalAssets + 1)`. `deposit(assets)` must refuse to mint zero shares, then update the totals and the caller's shares.",
    concept: "A virtual offset adds fake shares and a fake asset to the share formula, so a donation can no longer push the share price high enough to round a victim down to zero.",
    steps: [
      "Write `previewDeposit(uint256 assets) public view returns (uint256)` returning `assets * (totalShares + 1e3) / (totalAssets + 1)`.",
      "In `deposit`, set `minted = previewDeposit(assets)`.",
      "If `minted == 0`, `revert ZeroShares();`.",
      "Update `totalShares`, `totalAssets` and `shares[msg.sender]`.",
    ],
    starter: HEAD + String.raw`contract Vault {
    uint256 public totalShares;
    uint256 public totalAssets;
    mapping(address => uint256) public shares;

    error ZeroShares();

    // previewDeposit(uint256 assets) public view returns (uint256)
    //   assets * (totalShares + 1e3) / (totalAssets + 1)
    // deposit(uint256 assets) external returns (uint256 minted)
    //   revert ZeroShares() when the preview is 0, then update totals and shares[msg.sender]
    //   (token transfer omitted to keep the focus on the math)

}`,
    solution: HEAD + String.raw`contract Vault {
    uint256 public totalShares;
    uint256 public totalAssets;
    mapping(address => uint256) public shares;

    error ZeroShares();

    function previewDeposit(uint256 assets) public view returns (uint256) {
        return assets * (totalShares + 1e3) / (totalAssets + 1);
    }

    function deposit(uint256 assets) external returns (uint256 minted) {
        minted = previewDeposit(assets);
        if (minted == 0) revert ZeroShares();
        totalShares += minted;
        totalAssets += assets;
        shares[msg.sender] += minted;
    }
}`,
    explain: "With the offset, an attacker who donates 10,000e18 can no longer make the share price large enough to round a 9,999e18 deposit to zero, and any zero-share mint reverts instead of stealing funds.",
    why: ["The virtual shares make the first depositor's share price start near 1/1000 of an asset, so donating to inflate it costs the attacker a large share of the donation, which goes to the virtual holders (nobody).", "The zero-share check is the second, independent defense: it turns a silent theft into a revert."],
    best: ["Use OpenZeppelin `ERC4626` with `_decimalsOffset()`.", "Always revert on zero shares or zero assets.", "Add a `minShares` parameter for slippage.", "Round in favor of the vault.", "Fuzz test deposit, donate, deposit sequences."],
    real: "Inflation and donation attacks have hit many ERC-4626 and Compound-fork vaults, including Hundred Finance (April 2023, about $7M).",
    hints: ["Add a fake 1e3 shares and 1 fake asset to the formula.", "Multiply first, then divide.", "A zero-share deposit must revert."],
  },
  {
    id: "4.8", lv: 4, type: "mcq", title: "Borrowed votes", sec: "Governance attacks",
    prompt: "A DAO counts a voter's current token balance as their voting power. What is the most dangerous flaw?",
    concept: "Governance power must be measured at a fixed past point (a snapshot), and execution should be delayed. Otherwise voting power can be rented for one transaction.",
    steps: ["Find where voting weight comes from.", "Ask whether that number can change within a single transaction.", "Think about flash loans of governance tokens."],
    code: String.raw`contract Gov {
    IERC20 public token;
    mapping(uint256 => uint256) public votesFor;

    function vote(uint256 id) external {
        votesFor[id] += token.balanceOf(msg.sender);   // weight = live balance
    }

    function execute(uint256 id) external {
        require(votesFor[id] > token.totalSupply() / 2, "no majority");
        // run the proposal immediately
    }
}`,
    options: [
      "Flash-borrow a majority of tokens, vote, and execute in the same transaction. Votes also count again if tokens are moved to another address and reused.",
      "`totalSupply()` can be reentered.",
      "`votesFor` can overflow.",
      "Nothing, the token balance is a fair measure of power.",
    ],
    answer: 0,
    wrong: ["", "`totalSupply()` is a plain view on a token contract. There is nothing to re-enter.", "Adding vote weights bounded by token supply cannot realistically overflow a `uint256`.", "A live balance can be borrowed for a single transaction, so it is not a fair measure of commitment."],
    explain: "Live balances let attackers borrow power for a moment. Votes must be based on a snapshot taken before the proposal, and execution must be delayed.",
    why: ["The attacker takes a flash loan of governance tokens, votes (balance is huge right now), executes (majority passes), and repays the loan. They never held the tokens economically.", "Without a per-voter record, the same tokens can also vote repeatedly by moving between addresses."],
    fixCode: String.raw`mapping(uint256 => uint256) public snapshotBlock;
mapping(uint256 => mapping(address => bool)) public hasVoted;

function vote(uint256 id) external {
    require(block.number > snapshotBlock[id], "voting not open");
    require(!hasVoted[id][msg.sender], "already voted");
    hasVoted[id][msg.sender] = true;

    // weight = voting power at a PAST block (ERC20Votes checkpoints)
    uint256 weight = token.getPastVotes(msg.sender, snapshotBlock[id]);
    votesFor[id] += weight;
}
// Also: a voting delay and period, a quorum, and a Timelock between "passed" and "executed".`,
    best: ["Use OpenZeppelin `Governor` with `ERC20Votes` checkpoints.", "Add a voting delay, voting period, quorum and a timelock.", "Add a proposal threshold.", "Test the flash-loan scenario in a fork test."],
    real: "Beanstalk, April 2022: an attacker used a flash loan to gain a supermajority in governance, passed a malicious proposal and drained about $182M.",
    hints: ["Where does the voting weight come from?", "Could that number be huge for just one transaction?", "What would a snapshot change?"],
  },
  {
    id: "4.9", lv: 4, type: "code", title: "A timelock for admin actions", sec: "Centralization risk",
    prompt: "Admins with instant power are a trust risk. Write a simple timelock. `queue(id)`: admin only, stores `block.timestamp + DELAY` as the eta and emits `Queued`. `execute(id)`: admin only, reverts `NotQueued()` if it was never queued, reverts `TooEarly(eta)` before the eta, clears the entry, then emits `Executed`.",
    concept: "A timelock forces a public delay between deciding to do something and doing it, so users can react (exit the protocol) if the action is malicious. Almost every serious protocol puts admin powers behind one.",
    steps: [
      "`queue(bytes32 id)`: admin only. Set `eta[id] = block.timestamp + DELAY` and emit `Queued`.",
      "`execute(bytes32 id)`: admin only. Revert `NotQueued()` if `eta[id] == 0`.",
      "Revert `TooEarly(eta)` if `block.timestamp < eta`.",
      "Delete `eta[id]` before doing anything else, then emit `Executed`.",
    ],
    starter: HEAD + String.raw`contract Timelock {
    uint256 public constant DELAY = 2 days;
    address public admin = msg.sender;
    mapping(bytes32 => uint256) public eta;   // action id => earliest execution time

    error NotAdmin();
    error NotQueued();
    error TooEarly(uint256 eta);

    event Queued(bytes32 indexed id, uint256 eta);
    event Executed(bytes32 indexed id);

    // queue(bytes32 id): admin only, store the eta, emit Queued
    // execute(bytes32 id): admin only, must be queued and old enough, delete it, emit Executed

}`,
    solution: HEAD + String.raw`contract Timelock {
    uint256 public constant DELAY = 2 days;
    address public admin = msg.sender;
    mapping(bytes32 => uint256) public eta;

    error NotAdmin();
    error NotQueued();
    error TooEarly(uint256 eta);

    event Queued(bytes32 indexed id, uint256 eta);
    event Executed(bytes32 indexed id);

    function queue(bytes32 id) external {
        if (msg.sender != admin) revert NotAdmin();
        uint256 t = block.timestamp + DELAY;
        eta[id] = t;
        emit Queued(id, t);
    }

    function execute(bytes32 id) external {
        if (msg.sender != admin) revert NotAdmin();
        uint256 t = eta[id];
        if (t == 0) revert NotQueued();
        if (block.timestamp < t) revert TooEarly(t);
        delete eta[id];
        emit Executed(id);
    }
}`,
    explain: "The delay gives users time to see a queued action (it is emitted as an event) and withdraw their funds before it takes effect.",
    why: ["A timelock does not make the admin honest. It makes dishonesty visible and gives users an exit window.", "Deleting the entry before running the action prevents re-execution and keeps the function safe under reentrancy."],
    best: ["Use OpenZeppelin `TimelockController` with a multisig as proposer.", "Pick delays that match the severity (for example 48 hours or more for parameter changes).", "Emit events for queue, execute and cancel, and monitor them.", "Add a cancel function.", "Also document every privileged function in your README."],
    real: "Admin key compromises and 'rug pulls' (instant owner withdrawals, instant upgrades) account for a large share of losses. Audit reports flag missing timelocks as centralization risks.",
    hints: ["`DELAY` is already defined as `2 days`.", "Store `block.timestamp + DELAY` in `eta[id]`.", "Delete the entry before emitting `Executed`."],
  },
  {
    id: "4.10", lv: 4, type: "mcq", title: "The empty authorization hook", sec: "Unprotected upgrade",
    prompt: "This UUPS upgradeable contract is deployed behind a proxy. What is the critical flaw?",
    concept: "In a UUPS proxy, the upgrade logic lives in the implementation. The function `_authorizeUpgrade` is the only gate deciding who may replace the implementation. If it is empty, the gate is open.",
    steps: ["Find `_authorizeUpgrade` and read its body.", "Ask what that function is supposed to enforce.", "Decide what an attacker can do if nothing is enforced."],
    code: String.raw`contract LogicV1 is UUPSUpgradeable, OwnableUpgradeable {
    function initialize() external initializer {
        __Ownable_init(msg.sender);
    }

    function _authorizeUpgrade(address newImplementation) internal override {}
}`,
    options: [
      "`_authorizeUpgrade` has an empty body, so anyone can upgrade the proxy to a malicious implementation and take over everything.",
      "The `initializer` modifier is not allowed in UUPS.",
      "`OwnableUpgradeable` cannot be used with proxies.",
      "Nothing. UUPS proxies are always owner-gated by default.",
    ],
    answer: 0,
    wrong: ["", "`initializer` is the correct modifier for the initialization function in upgradeable contracts.", "`OwnableUpgradeable` exists precisely for use behind proxies.", "UUPS requires you to write the authorization check yourself. Nothing is enforced by default."],
    explain: "UUPS delegates the upgrade permission check to your own `_authorizeUpgrade`. Leaving it empty makes upgrades permissionless.",
    why: ["An attacker deploys a malicious implementation, calls `upgradeToAndCall` on the proxy, and now every call to the proxy runs their code against the proxy's storage and balances.", "In the transparent proxy pattern the admin check lives in the proxy. In UUPS it lives in your logic, and an upgrade to a version without upgrade logic can brick the proxy for good."],
    fixCode: String.raw`contract LogicV1 is UUPSUpgradeable, OwnableUpgradeable {
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();            // lock the bare implementation
    }

    function initialize() external initializer {
        __Ownable_init(msg.sender);
    }

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}`,
    best: ["Always gate `_authorizeUpgrade` (owner, role or governance).", "Call `_disableInitializers()` in the implementation's constructor.", "Make the owner a multisig behind a timelock.", "Validate upgrades with the OpenZeppelin Upgrades plugin (layout and safety checks).", "Test the upgrade path: V1 to V2 keeps state, and a non-owner cannot upgrade."],
    real: "In September 2021, OpenZeppelin disclosed a critical flaw affecting UUPS implementations in versions 4.1.0 to 4.3.1 that could let anyone destroy an uninitialized implementation. It was patched before known exploitation.",
    hints: ["What does `_authorizeUpgrade` control?", "Read its body again. What does it check?", "Compare with the Ownable base contract that is already imported."],
  },
  {
    id: "4.11", lv: 4, type: "mcq", title: "Guarded, but not enough", sec: "Reentrancy",
    prompt: "`withdraw` has `nonReentrant`, but the vault is still drainable. How?",
    concept: "A reentrancy guard only protects the functions it is applied to. If a second function reads or writes the same state and is not guarded, an attacker re-enters through that one. This is cross-function reentrancy.",
    steps: ["Find which functions share the `balances` state.", "Find which of them carry the guard.", "Trace what the attacker can do inside the ETH callback."],
    code: String.raw`contract Vault {
    mapping(address => uint256) public balances;
    bool private locked;

    modifier nonReentrant() {
        require(!locked, "reentrant");
        locked = true;
        _;
        locked = false;
    }

    function withdraw() external nonReentrant {
        uint256 amount = balances[msg.sender];
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok);
        balances[msg.sender] = 0;
    }

    function transfer(address to, uint256 amount) external {
        require(balances[msg.sender] >= amount);
        balances[msg.sender] -= amount;
        balances[to] += amount;
    }
}`,
    options: [
      "During the ETH callback, the attacker calls the unguarded `transfer` to move their not-yet-zeroed balance to a second account, then withdraws from that account too.",
      "They call `withdraw` again inside the callback. The guard does not stop this.",
      "They overflow `balances`.",
      "There is no way to exploit it, because the guard blocks all reentrancy.",
    ],
    answer: 0,
    wrong: ["", "The guard does stop re-entering `withdraw`. The attack goes through a different function.", "Checked 0.8 arithmetic prevents overflow and the amounts are bounded by real ETH.", "The guard covers only functions that use the modifier. `transfer` does not."],
    explain: "The lock protects `withdraw` only. `transfer` shares the stale `balances` state and has no lock, so the attacker moves the unspent balance away mid-withdrawal.",
    why: ["Sequence: attacker withdraws, ETH is sent, the callback calls `transfer` to shift the balance to account B, `withdraw` finishes and zeroes account A, then account B withdraws the same funds again.", "The deeper bug is ordering: the balance should be zeroed before the call. The guard is a safety net that was applied too narrowly."],
    fixCode: String.raw`function withdraw() external nonReentrant {
    uint256 amount = balances[msg.sender];
    balances[msg.sender] = 0;                         // effects first
    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok);
}

// guard EVERY function that touches shared state
function transfer(address to, uint256 amount) external nonReentrant {
    require(balances[msg.sender] >= amount);
    balances[msg.sender] -= amount;
    balances[to] += amount;
}`,
    best: ["Follow CEI so the guard is the second line of defense, not the first.", "Apply the guard to every function that reads or writes shared state.", "Audit tip: draw a table of functions against the state variables they touch.", "Fuzz with a handler that re-enters through every public function."],
    real: "Lendf.Me, April 2020 (about $25M): reentrancy through ERC-777 token hooks across supply and withdraw functions.",
    hints: ["Which functions touch `balances`?", "Which of those functions have the guard?", "What can the attacker do inside the callback that the guard does not block?"],
  },
  {
    id: "4.12", lv: 4, type: "code", title: "State an invariant", sec: null,
    prompt: "Write a Foundry invariant test: register the target, then assert that the pool always holds at least as much ETH as it has recorded in deposits.",
    concept: "An invariant is a property that must hold after any sequence of calls. Foundry calls random functions on registered targets, then runs every `invariant_` function after each sequence.",
    steps: [
      "Add `Pool pool;` and in `setUp()` create it: `pool = new Pool();`.",
      "Register it as a fuzz target: `targetContract(address(pool));`.",
      "Write `function invariant_Solvency() public view`.",
      "Assert `address(pool).balance >= pool.totalDeposits()` with `assertGe`.",
    ],
    starter: HEAD + FORGE + String.raw`contract Pool {
    uint256 public totalDeposits;
    mapping(address => uint256) public deposits;

    function deposit() external payable {
        deposits[msg.sender] += msg.value;
        totalDeposits += msg.value;
    }

    function withdraw(uint256 amount) external {
        deposits[msg.sender] -= amount;
        totalDeposits -= amount;
        payable(msg.sender).transfer(amount);
    }
}

contract PoolInvariantTest is Test {
    Pool pool;

    // setUp(): deploy the pool and register it with targetContract(address(pool))
    // invariant_Solvency(): the pool's ETH balance must be at least totalDeposits

}`,
    solution: HEAD + FORGE + String.raw`contract Pool {
    uint256 public totalDeposits;
    mapping(address => uint256) public deposits;

    function deposit() external payable {
        deposits[msg.sender] += msg.value;
        totalDeposits += msg.value;
    }

    function withdraw(uint256 amount) external {
        deposits[msg.sender] -= amount;
        totalDeposits -= amount;
        payable(msg.sender).transfer(amount);
    }
}

contract PoolInvariantTest is Test {
    Pool pool;

    function setUp() public {
        pool = new Pool();
        targetContract(address(pool));
    }

    function invariant_Solvency() public view {
        assertGe(address(pool).balance, pool.totalDeposits());
    }
}`,
    explain: "An invariant describes what must always be true. The fuzzer then tries to break it with long random sequences of calls.",
    why: ["Real invariant suites use a handler contract that wraps the target, bounds inputs and tracks ghost variables (for example the sum of all deposits). Without a handler, most random calls just revert.", "The invariant here is the solvency invariant: obligations never exceed assets. Variants of it find most accounting bugs in vaults and lending protocols."],
    best: ["Write down invariants before you write the contract: solvency, conservation, access rules, monotonicity.", "Use handlers with `bound()` and `vm.startPrank` to make calls meaningful.", "Set `[invariant] runs` and `depth` in `foundry.toml`.", "Track ghost variables to compare against actual state.", "Also try Echidna or Medusa for a second opinion."],
    hints: ["`targetContract` tells the fuzzer what to call.", "Invariant functions start with `invariant_`.", "`assertGe(a, b)` asserts a is greater than or equal to b."],
  },

  /* ===================== LEVEL 5 ===================== */
  {
    id: "5.9", lv: 5, type: "mcq", title: "A view that lies", sec: "Read-only reentrancy",
    prompt: "`removeLiquidity` has `nonReentrant`, and `pricePerShare()` is a harmless `view`. A separate lending protocol uses `pricePerShare()` to value collateral. How is the lender fooled?",
    concept: "Read-only reentrancy: a function mid-execution has updated some state but not all of it. A view function called during that window (for example from a callback) returns an inconsistent value, and a third contract trusts it.",
    steps: ["List which state is updated before the external call and which after.", "Compute what `pricePerShare()` returns in between.", "Work out who else could call `pricePerShare()` at that moment."],
    code: String.raw`contract LP {
    mapping(address => uint256) public lpBalance;
    uint256 public totalLP;
    uint256 public totalAssets;   // ETH held

    function removeLiquidity() external nonReentrant {
        uint256 lp = lpBalance[msg.sender];
        uint256 amount = lp * totalAssets / totalLP;

        totalLP -= lp;                                        // 1. supply updated
        (bool ok, ) = msg.sender.call{value: amount}("");     // 2. callback to the user
        require(ok);
        totalAssets -= amount;                                // 3. assets updated AFTER the call
        lpBalance[msg.sender] = 0;
    }

    function pricePerShare() public view returns (uint256) {
        return totalAssets * 1e18 / totalLP;
    }
}`,
    options: [
      "In the callback, `totalLP` has already dropped but `totalAssets` has not, so `pricePerShare()` is inflated. The attacker uses that inflated price on the lender (views are not blocked by the lock) and borrows too much.",
      "They re-enter `removeLiquidity`.",
      "`pricePerShare()` can overflow.",
      "Nothing. A `view` function cannot be exploited.",
    ],
    answer: 0,
    wrong: ["", "`nonReentrant` blocks that. The attack uses a different contract and a view.", "`totalAssets * 1e18` is bounded by real ETH, so it does not overflow in practice.", "The danger is not that the view changes state, but that other contracts trust its output at the wrong moment."],
    explain: "The lock protects `removeLiquidity` from being re-entered, but not from being observed in a half-updated state by a third party.",
    why: ["During the callback the accounting is inconsistent: fewer shares but the same assets, so each share looks more valuable. The lender reads that value and over-credits the attacker.", "This class hit Curve and Balancer-style pools whose LP-token price views were read by lending protocols during their callbacks."],
    fixCode: String.raw`// Producer: update ALL state before the external call
function removeLiquidity() external nonReentrant {
    uint256 lp = lpBalance[msg.sender];
    uint256 amount = lp * totalAssets / totalLP;

    totalLP -= lp;
    totalAssets -= amount;            // assets and supply move together
    lpBalance[msg.sender] = 0;

    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok);
}

// Consumer (the lender): refuse to read a price while the pool is mid-call,
// for example by calling a state-changing no-op guarded by the pool's lock,
// or by using a price source that cannot be read inconsistently.`,
    best: ["Update all related state before external calls, not just some of it.", "Consumers must not trust another protocol's view during an untrusted callback.", "Audit tip: for every external call, list every view function whose result is now stale.", "Use reentrancy-aware price sources, or the pool's own lock-check functions."],
    real: "Read-only reentrancy was disclosed by ChainSecurity in 2022 and exploited on Sentiment in April 2023 (about $1M) via a Balancer pool.",
    hints: ["Which of `totalLP` and `totalAssets` has changed at the moment of the callback?", "What does `pricePerShare()` return then?", "Who else is allowed to call a `view` while the lock is held?"],
  },
  {
    id: "5.10", lv: 5, type: "line", title: "No contracts allowed", sec: "Contract-caller check bypass",
    prompt: "An airdrop tries to block bots by refusing contract callers. A bot farm claims thousands of times anyway. Click the line that fails.",
    concept: "A contract's code is only stored after its constructor finishes. During construction `code.length` is 0, so 'is this an EOA?' checks based on code size can be fooled.",
    steps: ["Find the line that tries to tell contracts from normal accounts.", "Ask when a contract's code becomes visible on-chain.", "Think about calling `claim()` from inside a constructor."],
    lines: [
      "contract Airdrop {",
      "    IERC20 public token;",
      "    mapping(address => bool) public claimed;",
      "",
      "    function claim() external {",
      "        require(msg.sender.code.length == 0, \"no contracts\");",
      "        require(!claimed[msg.sender], \"claimed\");",
      "        claimed[msg.sender] = true;",
      "        token.transfer(msg.sender, 100e18);",
      "    }",
      "}",
    ],
    answer: 6,
    explain: "While a contract is still running its constructor, `msg.sender.code.length` is 0, so the check passes. A bot deploys a fresh contract per claim and calls `claim()` from the constructor.",
    why: ["Each new contract has a new address, so `claimed[msg.sender]` does not stop the farm. The check proves nothing about being human.", "`tx.origin == msg.sender` is the other common attempt to block contracts. It blocks smart-contract wallets too and gives a false sense of security."],
    fixCode: String.raw`// Do not try to detect bots on-chain. Gate by a verifiable allowlist instead.
bytes32 public immutable merkleRoot;
mapping(address => bool) public claimed;

function claim(uint256 amount, bytes32[] calldata proof) external {
    require(!claimed[msg.sender], "claimed");
    bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(msg.sender, amount))));
    require(MerkleProof.verify(proof, merkleRoot, leaf), "not eligible");
    claimed[msg.sender] = true;
    token.transfer(msg.sender, amount);
}`,
    best: ["Never rely on `code.length` or `isContract` as a security check.", "Use a Merkle allowlist or signed vouchers for eligibility.", "Assume anyone can create unlimited addresses (Sybil resistance needs off-chain identity).", "Smart contract wallets are legitimate users. Blocking them breaks real people."],
    real: "Anti-bot checks based on `extcodesize` and `isContract` have been bypassed in NFT mints and airdrops since 2021 by calling from constructors.",
    hints: ["When does a contract's code become visible on-chain?", "What is `msg.sender.code.length` during a constructor?", "Look at the line that tries to reject contracts."],
  },
  {
    id: "5.11", lv: 5, type: "code", title: "Write a SafeERC20 transfer", sec: "Non-standard ERC-20 tokens",
    prompt: "Write `safeTransfer` as a library function. It must work with tokens that return `true`, tokens that return nothing (like USDT), and must revert on failure or on a token address with no code.",
    concept: "Calling `transfer` through a typed interface makes the compiler decode a `bool`. Tokens that return nothing make that decoding revert. A low-level call lets you handle both cases explicitly.",
    steps: [
      "Define `safeTransfer(address token, address to, uint256 amount) internal`.",
      "Reject addresses with no code: `if (token.code.length == 0) revert TransferFailed();` (a call to an EOA succeeds silently).",
      "Call with `(bool ok, bytes memory data) = token.call(abi.encodeCall(IERC20.transfer, (to, amount)));`.",
      "Revert unless `ok` is true and (the data is empty, or it decodes to `true`).",
    ],
    starter: HEAD + String.raw`interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
}

library SafeTransferLib {
    error TransferFailed();

    // safeTransfer(address token, address to, uint256 amount) internal
    //   - revert if token has no code
    //   - low-level call to transfer(address,uint256)
    //   - revert unless the call succeeded AND (no return data OR it decodes to true)

}`,
    solution: HEAD + String.raw`interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
}

library SafeTransferLib {
    error TransferFailed();

    function safeTransfer(address token, address to, uint256 amount) internal {
        if (token.code.length == 0) revert TransferFailed();
        (bool ok, bytes memory data) = token.call(abi.encodeCall(IERC20.transfer, (to, amount)));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}`,
    explain: "This is the core of OpenZeppelin's `SafeERC20.safeTransfer`: tolerate tokens that return nothing, reject tokens that return false, and reject non-contracts.",
    why: ["Three failure shapes exist: the call reverts, the call returns `false`, or the address is not a contract (the call 'succeeds' with empty data). All three must revert.", "Tokens that return nothing (USDT, BNB on Ethereum, others) are the reason a plain `require(token.transfer(...))` is not enough."],
    best: ["Use OpenZeppelin `SafeERC20` (`safeTransfer`, `safeTransferFrom`, `forceApprove`) in real code.", "Remember the same non-standard behavior applies to `approve` (USDT requires zero first).", "Test against weird tokens: no return value, returns false, fee-on-transfer, rebasing, blocklist.", "Document which token assumptions your protocol makes."],
    real: "Integrations that assumed a `bool` return broke on USDT. Missing code checks have lost funds when a token address was wrong or self-destructed.",
    hints: ["A call to an address with no code succeeds. How do you detect that case?", "Use `token.call(abi.encodeCall(IERC20.transfer, (to, amount)))` and keep both results.", "The success condition: `ok` and (no data, or data decodes to true)."],
  },
  {
    id: "5.12", lv: 5, type: "mcq", title: "Classify and report", sec: null,
    prompt: "In an audit you find that any user can call `emergencyWithdraw()` and take all deposited funds. No special permissions or conditions are needed. How do you handle it?",
    concept: "Severity is impact multiplied by likelihood. Reports are written so a developer can reproduce and fix the issue without talking to you: title, severity, location, root cause, impact, proof of concept, recommendation.",
    steps: ["Judge the impact: how much can be lost?", "Judge the likelihood: who can do it, and under what conditions?", "Pick the response that classifies it correctly and reports it in full."],
    options: [
      "Report it as High (or Critical) with a clear title, affected lines, root cause, impact, a runnable PoC and a recommended fix.",
      "Mention it as an informational note at the end.",
      "Classify it as Medium because it needs one transaction.",
      "Wait to see whether the team notices it before reporting.",
    ],
    answer: 0,
    wrong: ["", "Total loss of user funds with no preconditions is the top of the severity scale, not informational.", "Needing one transaction does not lower likelihood. Anyone can send one.", "Delaying a critical disclosure harms users. Report it through the agreed channel immediately."],
    explain: "Loss of all user funds, with trivial likelihood, is the most severe category. A complete report makes it quick to verify and fix.",
    why: ["Contest platforms (Code4rena, Sherlock, Cantina) rank findings by impact and likelihood. Direct theft of funds without preconditions is High or Critical everywhere.", "A strong report names the exact function and lines, explains the root cause in one paragraph, quantifies the loss, includes a reproducible PoC and proposes a minimal fix."],
    fixCode: String.raw`// Example report skeleton
//
// Title:   Anyone can drain all deposits via emergencyWithdraw()
// Severity: High (Critical)   Impact: total loss of funds   Likelihood: trivial
// Location: Vault.sol#L88-L97
// Root cause: emergencyWithdraw() has no access control and sends address(this).balance to msg.sender.
// PoC:      forge test --match-test test_AnyoneCanDrain -vvv   (attached, passes on current code)
// Fix:      restrict to a role, send only the caller's accounted balance, and add a test.
//
// function emergencyWithdraw() external onlyRole(EMERGENCY_ROLE) { ... }`,
    best: ["Always include a PoC that runs.", "Be precise: file, line, function and a one-sentence root cause.", "Separate what is certain from what you assume.", "Suggest a concrete fix, ideally a minimal diff.", "Follow the program's disclosure rules and report privately."],
    hints: ["How much can be lost, and who can do it?", "Does the attack need any special permission or condition?", "A good report helps a developer fix it without asking you questions."],
  },
  {
    id: "5.13", lv: 5, type: "mcq", title: "The default that said yes", sec: "Unvalidated defaults",
    prompt: "A bridge accepts a message if the Merkle root it was proven under is confirmed. Anyone can drain it without proving anything. Why?",
    concept: "In Solidity, every mapping key exists and returns the zero value. If zero also means a valid state, then 'never set' looks identical to 'set to something good'.",
    steps: ["Follow what `messageRoot[msgHash]` returns for a message nobody proved.", "Look up `confirmAt` for that value.", "Find what `initialize` was called with."],
    code: String.raw`contract Bridge {
    mapping(bytes32 => uint256) public confirmAt;     // root => time it becomes valid
    mapping(bytes32 => bytes32) public messageRoot;   // message hash => root it was proven under

    // deployment script called initialize(bytes32(0)) by mistake
    function initialize(bytes32 root) external { confirmAt[root] = 1; }

    function process(bytes32 msgHash, bytes calldata payload) external {
        bytes32 root = messageRoot[msgHash];          // bytes32(0) if never proven
        require(confirmAt[root] != 0 && block.timestamp >= confirmAt[root], "not proven");
        // execute payload: release funds, mint tokens ...
    }
}`,
    options: [
      "A message nobody proved maps to root `0x00` by default, and `confirmAt[0x00]` was set to 1 during initialization, so every unproven message passes validation.",
      "`block.timestamp` can be set to the past.",
      "`payload` is calldata and can be forged without any consequence.",
      "The bridge has no vulnerability.",
    ],
    answer: 0,
    wrong: ["", "Block timestamps cannot be set arbitrarily, and the check passes anyway because `confirmAt` is non-zero.", "Forging the payload only matters once validation passes. The validation itself is what breaks.", "The default value of the first mapping silently satisfies the second check."],
    explain: "The 'not proven' state (root = 0) accidentally equals a 'confirmed' state because initialization confirmed the zero root.",
    why: ["Every message, even one that never existed, resolves to root zero. With `confirmAt[0] = 1` the check `confirmAt[root] != 0` passes, so attackers copy any past valid transaction, change the recipient, and replay it.", "Because anybody could do it, the bridge was drained within hours by hundreds of copycats."],
    fixCode: String.raw`function process(bytes32 msgHash, bytes calldata payload) external {
    bytes32 root = messageRoot[msgHash];
    require(root != bytes32(0), "message not proven");      // zero is NOT a valid root
    require(confirmAt[root] != 0 && block.timestamp >= confirmAt[root], "not confirmed");
    // ...
}

function initialize(bytes32 root) external {
    require(root != bytes32(0), "zero root");               // validate initialization inputs
    confirmAt[root] = 1;
}`,
    best: ["Never let the zero value of a mapping or variable represent a valid state.", "Use explicit existence flags or an enum with `None` as the default.", "Validate every initialization parameter (not zero, not duplicate).", "Test with inputs that were never registered.", "Treat upgrades and initialization as part of the audit scope."],
    real: "Nomad bridge, August 2022 (about $190M): an upgrade initialized the trusted root to zero, so any message passed validation and hundreds of copycats drained the bridge.",
    hints: ["What does a mapping return for a key that was never written?", "What was `confirmAt` set to for that default value?", "Which of the two checks does the default value satisfy?"],
  },
];

/* ---------- more playbook entries (names match `sec` above) ---------- */
const PLAYBOOK_MORE = [
  { name: "Private data on chain", what: "Marking a variable `private` hides it from other contracts only. All storage and calldata is publicly readable.", fix: "Never store secrets. Store hashes, use commit-reveal, or prove knowledge with zero-knowledge proofs off-chain." },
  { name: "Force-fed ETH", what: "ETH can be pushed into a contract without running its code (selfdestruct, block rewards, pre-funding an address), so address(this).balance is attacker-controlled.", fix: "Use internal accounting variables for logic. Never require balance equalities." },
  { name: "Token approval risks", what: "Unlimited approvals and off-chain Permit signatures let a malicious or compromised spender move all of a user's tokens later.", fix: "Approve exact amounts, use permit with short deadlines inside the same transaction, wrap permit in try/catch, and revoke old approvals." },
  { name: "Front-running and MEV", what: "Pending transactions are public, so searchers can sandwich swaps, copy profitable calls, or reorder actions for profit.", fix: "Slippage and deadline parameters on every price-sensitive call, private mempools for large trades, commit-reveal where ordering matters." },
  { name: "Governance attacks", what: "Voting power taken from live balances can be borrowed with a flash loan, and instant execution gives no time to react.", fix: "Snapshot voting power at a past block (ERC20Votes), add voting delay, quorum, proposal thresholds and a timelock." },
  { name: "Centralization risk", what: "Admin keys with instant power over funds or upgrades are a single point of failure, a rug-pull risk and a hack target.", fix: "Multisig plus timelock for privileged actions, minimal admin powers, public monitoring of every admin event." },
  { name: "Unprotected upgrade", what: "UUPS and other upgrade functions without access control let anyone replace the implementation with malicious code.", fix: "Gate _authorizeUpgrade, call _disableInitializers in the implementation, own the proxy with a multisig plus timelock, validate with the OpenZeppelin Upgrades plugin." },
  { name: "Read-only reentrancy", what: "A view function read during a callback returns inconsistent state, and another protocol trusts it.", fix: "Update all related state before external calls. Consumers must not trust foreign view functions during untrusted callbacks." },
  { name: "Contract-caller check bypass", what: "extcodesize, code.length and tx.origin checks do not reliably detect contracts. Constructors run with empty code.", fix: "Do not use them for security. Use allowlists, Merkle proofs or signed vouchers for eligibility." },
  { name: "Non-standard ERC-20 tokens", what: "Tokens may return nothing, return false, charge fees, rebase, block addresses or have hooks. Typed interface calls break on some of them.", fix: "Use SafeERC20, measure balance deltas, allowlist reviewed tokens and test against mock weird tokens." },
  { name: "Unvalidated defaults", what: "The zero value of a mapping or variable accidentally satisfies a validation check, so unset state looks valid.", fix: "Never let zero mean valid. Use enums with a None default or explicit exists flags, validate initialization inputs." },
];

/* ---------- engineer roadmap ---------- */
const ROADMAP = [
  { title: "Solidity and EVM fundamentals", items: [
    { skill: "Types, data locations (storage, memory, calldata)", ids: ["1.1", "1.7", "2.5"] },
    { skill: "Visibility, modifiers, errors and events", ids: ["1.3", "1.6", "2.7"] },
    { skill: "Inheritance, interfaces, libraries", ids: ["1.9", "5.11"] },
    { skill: "Sending ETH, low-level calls, receive and fallback", ids: ["2.1", "2.3", "3.12"] },
    { skill: "Storage layout and packing", ids: ["3.10", "4.4"] },
    { skill: "delegatecall, proxies, upgrades (UUPS, transparent, beacon)", ids: ["3.6", "4.3", "4.4", "4.10"] },
    { skill: "Inline assembly, Yul and ABI encoding", note: "Practice outside: read OpenZeppelin's Address and SafeERC20, write a minimal proxy with a Yul fallback." },
    { skill: "CREATE, CREATE2 and deterministic addresses", note: "Practice outside: write a factory that deploys with CREATE2 and predict the address." },
  ]},
  { title: "Token standards", items: [
    { skill: "ERC-20 (transfer, approve, transferFrom, events)", ids: ["3.1", "3.8", "5.4", "5.5"] },
    { skill: "Permit (EIP-2612) and EIP-712 typed signatures", ids: ["3.5", "3.9"] },
    { skill: "ERC-721 and ERC-1155 (and their receiver hooks)", ids: ["5.2"], note: "Practice outside: implement a minimal ERC-721 with `safeTransferFrom` and a receiver." },
    { skill: "ERC-4626 vaults and share math", ids: ["4.7", "5.7"] },
    { skill: "ERC-165 interface detection", note: "Practice outside: implement `supportsInterface` and test with interface IDs." },
  ]},
  { title: "Security (what auditors and hiring managers probe)", items: [
    { skill: "Access control and roles", ids: ["1.2", "1.3", "2.7"] },
    { skill: "Reentrancy: classic, cross-function, read-only, hooks", ids: ["2.2", "2.3", "3.2", "4.11", "5.2", "5.9"] },
    { skill: "Arithmetic: overflow, rounding, precision", ids: ["1.5", "5.1"] },
    { skill: "Unchecked calls and non-standard tokens", ids: ["2.6", "3.4", "5.11"] },
    { skill: "Denial of service and griefing", ids: ["4.1", "4.2"] },
    { skill: "Signatures, replay and approvals", ids: ["3.5", "3.9"] },
    { skill: "Oracles and flash-loan attacks", ids: ["4.5", "4.6"] },
    { skill: "Front-running, MEV and slippage", ids: ["3.11"] },
    { skill: "Proxy and initialization bugs", ids: ["4.3", "4.4", "4.10", "5.13"] },
    { skill: "Governance and centralization risks", ids: ["4.8", "4.9"] },
  ]},
  { title: "Testing and tooling", items: [
    { skill: "Foundry unit tests with cheatcodes", ids: ["2.10"] },
    { skill: "Fuzz testing", ids: ["3.13"] },
    { skill: "Invariant testing", ids: ["4.12", "5.8"] },
    { skill: "Fork tests, gas reports, coverage", note: "Practice outside: `forge test --fork-url`, `forge snapshot`, `forge coverage`." },
    { skill: "Static analysis and fuzzers (Slither, Echidna, Medusa)", note: "Practice outside: run Slither on every repo you publish and triage the output." },
    { skill: "Formal verification awareness (Halmos, Certora)", note: "Know what it is for and when to use it on critical invariants." },
    { skill: "Hardhat as well as Foundry", note: "Many teams still use Hardhat and TypeScript tests. Be able to read both." },
  ]},
  { title: "DeFi building blocks", items: [
    { skill: "AMMs and constant-product pricing", note: "Practice outside: write a Uniswap-v2-style pair and test the x*y=k invariant." },
    { skill: "Lending, collateral and liquidation logic", note: "Practice outside: write a tiny lending pool with health factor checks." },
    { skill: "Oracles (Chainlink, TWAP)", ids: ["4.5", "4.6"] },
    { skill: "Staking rewards and accounting", note: "Practice outside: implement a Synthetix-style rewards-per-token accumulator." },
    { skill: "Governance, timelocks and multisigs", ids: ["4.8", "4.9"] },
  ]},
  { title: "Gas optimization", items: [
    { skill: "Storage reads and writes, caching, packing", ids: ["3.7", "3.10"] },
    { skill: "calldata, immutable and constant", ids: ["1.6", "2.1"] },
    { skill: "Custom errors, unchecked blocks (safely)", ids: ["1.6", "3.7"] },
  ]},
  { title: "Professional skills", items: [
    { skill: "Reading audit reports and past exploits", note: "Read reports on Solodit, Code4rena, Sherlock and Cantina every week. Reproduce one exploit per week in Foundry." },
    { skill: "Writing findings and PoCs", ids: ["5.6", "5.12"] },
    { skill: "NatSpec, README and architecture docs", note: "Document every external function, every role and every trust assumption." },
    { skill: "Deployment scripts, verification and key management", note: "Write Foundry scripts, verify on Etherscan, deploy from a hardware wallet or a Safe." },
    { skill: "Git workflow, PRs and code review", note: "Small commits, clear PR descriptions, CI that runs tests, fmt and Slither." },
    { skill: "L2 and chain differences", note: "Know sequencer risk, gas models, block.timestamp and PUSH0 or opcode support on each chain." },
  ]},
];

const PORTFOLIO_TIPS = [
  "Ship 2 to 3 complete projects (for example an ERC-4626 vault, an AMM, a staking contract) with tests, fuzz tests and invariants, a README, deployment scripts and a verified testnet address.",
  "Write a short security notes section in each repo: roles, trust assumptions, known limitations, and what you tested.",
  "Compete in public audit contests (Code4rena, Sherlock, Cantina) or do CTFs (Ethernaut, Damn Vulnerable DeFi, Secureum RACE). Even a few valid findings stand out.",
  "Publish one exploit reproduction write-up (for example the Nomad or Beanstalk attack) with a Foundry PoC.",
  "Keep a clean GitHub: pinned repos, meaningful commits, CI badges, and no secrets committed.",
];

const INTERVIEW = [
  { q: "Explain reentrancy and three ways to prevent it.", a: ["The callee re-enters before state is updated.", "Checks-effects-interactions, a nonReentrant guard, pull payments.", "Mention cross-function and read-only variants and token hooks (ERC-721, ERC-777)."] },
  { q: "What is the difference between storage, memory and calldata?", a: ["Storage is persistent chain state and the most expensive. Memory is a temporary copy. Calldata is read-only input.", "Show the bug where editing a memory copy does not change state."] },
  { q: "How does a proxy upgrade work and what can go wrong?", a: ["The proxy holds storage and delegatecalls to an implementation.", "Storage collisions, uninitialized implementations, unprotected upgrade functions, selector clashes.", "EIP-1967 slots, UUPS vs transparent, OpenZeppelin Upgrades plugin."] },
  { q: "What does delegatecall do?", a: ["Runs the target's code in the caller's storage, balance and msg.sender context.", "Why a user-controlled target is catastrophic."] },
  { q: "call vs transfer vs send?", a: ["transfer and send forward 2300 gas, call forwards all gas.", "Prefer call with a success check plus CEI or a guard, because of gas repricing and smart-contract wallets."] },
  { q: "How would you protect a swap from sandwich attacks?", a: ["Slippage (minOut) and deadline parameters, computed from a fair off-chain price.", "Private mempools and batch auctions as extra layers."] },
  { q: "Explain approve, transferFrom and the risks of unlimited approvals.", a: ["The allowance model and permit.", "Phishing and compromised spenders. Approve exact amounts and revoke."] },
  { q: "How are state variables laid out in storage?", a: ["Slots in declaration order, packing of adjacent small types.", "Mappings and dynamic arrays use keccak256-derived slots.", "Use `forge inspect <Contract> storage-layout`."] },
  { q: "What is an invariant? Give three for a lending protocol.", a: ["A property that must always hold.", "Solvency (assets >= liabilities), no bad debt after liquidation, only authorized accounts change parameters."] },
  { q: "Name five gas optimizations and their trade-offs.", a: ["Cache storage reads, pack structs, calldata over memory, immutable/constant, custom errors, unchecked where safe.", "Always measure, and never trade away safety."] },
  { q: "How do you secure admin and upgrade processes?", a: ["Multisig plus timelock, least-privilege roles, events and monitoring.", "Documented emergency procedures and tested upgrade paths."] },
  { q: "How do you defend against oracle manipulation?", a: ["Chainlink or long-window TWAPs, staleness and sanity checks, bounds and circuit breakers.", "Never use spot reserves as a price."] },
  { q: "Walk me through how you would audit a protocol.", a: ["Scope and docs, threat model and invariants, architecture and money flow.", "Manual review with a checklist, then tools (Slither, fuzzers), then PoCs, then a clear report with severities and fixes."] },
  { q: "How do you test your contracts?", a: ["Unit tests for happy and revert paths, fuzz tests for arithmetic and edge cases, invariants for system properties, fork tests for integrations.", "Coverage and gas snapshots in CI."] },
];

/* ---------- merge ---------- */
(function () {
  MORE.forEach((c) => CHALLENGES.push(c));
  CHALLENGES.sort((a, b) => a.lv - b.lv || parseInt(a.id.split(".")[1], 10) - parseInt(b.id.split(".")[1], 10));
  CHALLENGES.forEach((c) => { if (ENRICH[c.id]) Object.assign(c, ENRICH[c.id]); });
  PLAYBOOK_MORE.forEach((p) => PLAYBOOK.push(p));
})();
