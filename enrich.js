/* Teaching layer for the original 33 questions.
   concept: short primer. steps: exactly what to do. why: deeper reasoning shown after you answer.
   wrong: why each wrong option fails (multiple choice). fixCode: secure implementation (security questions).
   best: best practices. real: a real incident. */

const ENRICH = {
  /* ---------------- LEVEL 1 ---------------- */
  "1.1": {
    concept: "A contract is a bundle of state (stored on-chain) and functions (code that reads or changes that state). A `public` state variable gets an automatic getter, so `count()` can be called from outside.",
    steps: [
      "Open the contract body between the braces.",
      "Declare the state variable: type `uint256`, visibility `public`, name `count`.",
      "Write `function increment() external` with a body that adds 1 to `count`.",
      "Press Run checks and fix any line marked fail.",
    ],
    why: [
      "`uint256` is the default integer type (0 to 2^256-1) and what almost every contract uses. `external` is cheaper than `public` for functions that are only called from outside, because arguments are read straight from calldata.",
      "`count += 1` writes to storage (an SSTORE), which is why `increment()` costs gas while reading `count` through the getter is free off-chain.",
    ],
    best: ["Use `external` for functions that are never called internally.", "Give everything the narrowest visibility that works.", "Write a test for every state change (you will in Level 2)."],
  },
  "1.2": {
    concept: "Access control answers one question: who is allowed to call this function? A guard only protects you if the data it compares against cannot be changed by an attacker.",
    steps: [
      "Read `withdrawAll` and note exactly what its `require` depends on.",
      "Find every function that can modify that value.",
      "Check who is allowed to call each of them.",
      "Pick the option that describes the cheapest attack.",
    ],
    wrong: [
      "",
      "Reentrancy needs an external call before a state update. `withdrawAll` reads no state after sending, and the attack in A is far simpler.",
      "`owner` is an address. Addresses do not overflow, and 0.8 would revert on arithmetic overflow anyway.",
      "The require is only as strong as the integrity of `owner`. `setOwner` lets anyone rewrite it, so the guard is meaningless.",
    ],
    why: [
      "The attack is two transactions: `setOwner(attacker)` then `withdrawAll()`. No exploit code is required, which is why missing access control is both the most common and the most embarrassing bug class.",
      "The lesson generalizes: for every guarded function, audit the guard's inputs, not only the guard.",
    ],
    fixCode: String.raw`address public owner;
address public pendingOwner;

modifier onlyOwner() {
    require(msg.sender == owner, "not owner");
    _;
}

// two-step handover: the new owner must accept, so a typo cannot brick the contract
function transferOwnership(address next) external onlyOwner {
    pendingOwner = next;
}

function acceptOwnership() external {
    require(msg.sender == pendingOwner, "not pending owner");
    owner = pendingOwner;
    pendingOwner = address(0);
}

function withdrawAll() external onlyOwner {
    payable(owner).transfer(address(this).balance);
}`,
    best: [
      "List every external and public function and write down who may call it.",
      "Use OpenZeppelin `Ownable2Step` or `AccessControl` instead of rolling your own.",
      "Make the owner a multisig, and put a timelock in front of sensitive changes.",
      "Write a test that every restricted function reverts for a random caller.",
    ],
    real: "Poly Network, August 2021: a privileged function that replaced the trusted keeper key was reachable through a cross-chain message. The attacker became the keeper and moved about $610M (later returned).",
  },
  "1.3": {
    concept: "A modifier is reusable pre/post-condition code. The `_;` marks where the function body runs. Putting a check in one modifier means you cannot forget it on a function.",
    steps: [
      "Choose: a modifier (`onlyOwner`) or an inline `require`. A modifier is cleaner when several functions share the rule.",
      "Add the check: `require(msg.sender == owner, \"not owner\");`, followed by `_;` if you wrote a modifier.",
      "Apply it to `setOwner`. It must still assign `owner = newOwner;`.",
      "Keep `withdrawAll` protected too. Do not remove its check.",
    ],
    why: [
      "After the fix, becoming the owner requires already being the owner, so an outsider has no entry point. In the original, the only barrier was a function that nobody guarded.",
      "Note this makes ownership transfer a single step. If the owner mistypes the new address the contract is bricked forever. Production code uses a two-step handover (propose, then accept).",
    ],
    best: ["Centralize checks in modifiers so they cannot be forgotten.", "Use two-step ownership transfer.", "Emit an event on every ownership change so monitors can alert."],
  },
  "1.4": {
    concept: "A `mapping(address => uint256)` is a hash table keyed by address. Every key exists and defaults to 0. `msg.sender` is who called you. `msg.value` is the ETH sent with the call, and only `payable` functions may receive it.",
    steps: [
      "Declare `mapping(address => uint256) public balances;`.",
      "Write `deposit()` as `external payable` and add `msg.value` to the sender's entry with `+=`.",
      "Write `myBalance()` as `external view returns (uint256)` and return the caller's entry.",
      "Run the checks.",
    ],
    why: [
      "Credit with `+=`, not `=`, so a second deposit adds instead of overwriting the first. Keying by `msg.sender` means users can only credit themselves.",
      "ETH arrives automatically with a payable call, so your books and the real balance stay in sync only as long as every credit equals `msg.value`.",
    ],
    best: ["Keep accounting (balances) and reality (ETH held) provably equal.", "Expose getters for anything a UI needs.", "Test deposits of 0 and of large values."],
  },
  "1.5": {
    concept: "Solidity integers have fixed sizes. Since 0.8.0, `+`, `-` and `*` revert on overflow or underflow by default (a Panic error). An `unchecked { ... }` block switches that off to save gas.",
    steps: [
      "Note that `uint8` holds 0 to 255 and `supply` starts at 255.",
      "For each function, decide whether the arithmetic is checked or inside `unchecked`.",
      "Decide whether 255 + 1 reverts or wraps in each case.",
      "Choose the matching option.",
    ],
    wrong: [
      "The `unchecked` block disables the overflow check, so the second call succeeds instead of reverting.",
      "",
      "The first call is checked (the 0.8 default), so it reverts instead of wrapping.",
      "This is backwards: checked is the default and unchecked is the opt-out.",
    ],
    why: [
      "Panic code 0x11 is the arithmetic over/underflow error. Wrapping 255 to 0 on a supply or balance is catastrophic, which is why older contracts used SafeMath.",
      "Danger zones that remain in 0.8: `unchecked` blocks, inline assembly, and explicit downcasts like `uint8(x)`, which truncate silently.",
    ],
    fixCode: String.raw`// Default checked arithmetic already reverts on overflow
supply += 1;

// If you must downcast, validate first (or use OpenZeppelin SafeCast)
function toUint8(uint256 x) internal pure returns (uint8) {
    require(x <= type(uint8).max, "overflow");
    return uint8(x);
}`,
    best: ["Stay on 0.8+ and leave arithmetic checked by default.", "Use `unchecked` only where a bound proves safety, such as a loop counter.", "Use SafeCast for downcasts.", "Test boundary values: 0, 1, max-1, max."],
    real: "BeautyChain (BEC), April 2018: an unchecked multiplication overflow in `batchTransfer` let an attacker mint an enormous number of tokens.",
  },
  "1.6": {
    concept: "Events write searchable logs that dapps and indexers read. Custom errors (`error Name();`) are cheaper than revert strings and can carry typed data. `calldata` is a read-only, no-copy location for external function arguments.",
    steps: [
      "Declare `error NotOwner();` and `event Signed(address indexed who, string message);`.",
      "Write `sign(string calldata message) external` that emits `Signed(msg.sender, message)`.",
      "Write `transferOwnership(address newOwner) external`. If the caller is not `owner`, `revert NotOwner();`, otherwise set `owner`.",
      "Run the checks.",
    ],
    why: [
      "`indexed` parameters become searchable topics, so a frontend can ask for all messages from one address without scanning storage. Strings cannot be indexed by value, so only the address is indexed.",
      "Emitting an event costs far less than writing to storage, which is why contracts log history instead of storing it when they never need to read it back.",
    ],
    best: ["Emit an event for every state change users or monitors care about.", "Give custom errors context: `error Insufficient(uint256 have, uint256 need);`.", "Order operations: check, effect, then emit."],
  },

  /* ---------------- LEVEL 2 ---------------- */
  "2.1": {
    concept: "`immutable` values are assigned once during deployment and then read like constants. `receive()` is the function that runs when the contract is sent ETH with empty calldata.",
    steps: [
      "Declare `address public immutable owner;`.",
      "Add a no-argument constructor that assigns `owner = msg.sender;` (the deployer).",
      "Add `receive() external payable {}` so plain ETH transfers do not revert.",
      "Add `balance()` as `external view returns (uint256)` returning `address(this).balance`.",
    ],
    why: [
      "Without `receive()` or a payable `fallback()`, sending ETH to the contract reverts. That is a safety feature: contracts should not silently accept money they cannot account for.",
      "Immutables live in the contract bytecode, so reading them costs about 3 gas instead of roughly 2,100 gas for a cold storage read.",
    ],
    best: [
      "Mark values that never change after deployment `immutable` or `constant`.",
      "Remember ETH can still be forced in via selfdestruct or as a block reward, so never rely on `address(this).balance` matching your own accounting (see 'Force-fed ETH' in Level 2).",
    ],
  },
  "2.2": {
    concept: "Reentrancy: an external call hands control to someone else's code. If your state is not updated yet, they can call back in and see stale state.",
    steps: [
      "Trace `withdraw` line by line and write the order: check, external call, state update.",
      "Imagine the receiver is a contract whose `receive()` calls `withdraw()` again.",
      "At that moment, what does `balances[attacker]` still say?",
      "Pick the outcome.",
    ],
    wrong: [
      "The balance is only zeroed after the call returns, so on re-entry it still shows the full amount and the require passes.",
      "",
      "The 2300 gas stipend applies to `transfer` and `send`. `call` forwards all gas, so the attacker has plenty to re-enter.",
      "The attacker gets their own deposit back and also takes other users' funds. They lose nothing.",
    ],
    why: [
      "Sequence: attacker calls withdraw, the check passes, the bank sends ETH, the attacker's `receive()` calls withdraw again, the check still passes because the balance has not been zeroed yet, and so on until the bank is empty. Only after the innermost call returns does anything get zeroed.",
      "A subtlety: with a partial-withdraw version using `-= amount` after the call, Solidity 0.8 would underflow while the recursion unwinds and revert the whole attack. Never rely on that accident. Attackers adapt, and zeroing patterns like this one are common.",
    ],
    fixCode: String.raw`function withdraw() external nonReentrant {
    uint256 bal = balances[msg.sender];
    require(bal > 0, "nothing to withdraw");

    balances[msg.sender] = 0;                    // effects BEFORE interactions

    (bool ok, ) = msg.sender.call{value: bal}("");
    require(ok, "send failed");                  // a revert restores the balance
}`,
    best: ["Checks, effects, interactions: always in that order.", "Add `nonReentrant` as a second layer.", "Prefer pull payments.", "Write an attacker contract in your tests and prove the fix stops it."],
    real: "The DAO, June 2016: a recursive withdraw drained about 3.6 million ETH (roughly $60M then) and led to the Ethereum/Ethereum Classic split.",
  },
  "2.3": {
    concept: "Checks-Effects-Interactions (CEI) is the ordering rule that defeats reentrancy: (1) check conditions, (2) update your own state, (3) only then interact with other contracts.",
    steps: [
      "Start `withdraw(uint256 amount) external`.",
      "Checks: require the caller's balance is at least `amount`.",
      "Effects: subtract `amount` from the caller's balance.",
      "Interactions: send with `msg.sender.call{value: amount}(\"\")` and capture `(bool ok, )`.",
      "Require `ok`, so a failed send reverts the whole transaction and restores the balance.",
    ],
    why: [
      "If the receiver re-enters, the balance is already reduced, so the second `require` fails and the attack stops at the first level. If the send fails, the revert restores the subtracted balance, so no funds are lost.",
      "`call` is preferred over `transfer` because it does not hard-code 2300 gas, which breaks smart-contract wallets and gas repricings.",
    ],
    best: ["CEI everywhere, no exceptions.", "Add `nonReentrant` on functions that move value.", "Prefer pull over push payments.", "Fuzz test the function against an attacker contract."],
    real: "The DAO (2016) is the canonical example. Rari Fuse (April 2022, about $80M) shows it still happens.",
  },
  "2.4": {
    concept: "`msg.sender` is the immediate caller. `tx.origin` is the externally owned account that started the whole transaction. In a chain A calls B calls C, inside C `msg.sender` is B and `tx.origin` is A.",
    steps: [
      "Read the vulnerable `require`.",
      "Imagine the owner clicks a button on a malicious contract that calls `wallet.transfer(attacker, all)`.",
      "Work out what `tx.origin` equals in that call, and what `msg.sender` equals.",
      "Replace the check so the attack fails.",
    ],
    why: [
      "With `tx.origin`, the malicious intermediary inherits the owner's authority for free. With `msg.sender`, the wallet sees the attacker's contract as the caller and rejects it.",
      "`tx.origin` also breaks legitimate use: smart-contract wallets and multisigs can never pass such a check.",
    ],
    best: ["Never authorize with `tx.origin`.", "Use `msg.sender` plus role checks.", "If you need EOA-only logic, understand its limits (see 'Contract-caller check bypass' in Level 5)."],
  },
  "2.5": {
    concept: "Structs group related fields. Dynamic arrays (`T[]`) grow with `push`. Storage arrays can be indexed, and out-of-bounds access reverts.",
    steps: [
      "Declare `struct Todo { string text; bool done; }`.",
      "Declare `Todo[] public todos;` (the getter takes an index).",
      "Write `addTodo(string calldata text)` that pushes `Todo(text, false)`.",
      "Write `toggle(uint256 index)` that sets `done` to its opposite.",
    ],
    why: [
      "`todos[index].done` accesses storage directly, so the assignment persists. Copying the struct into `memory` and editing it would not change storage.",
      "Unbounded arrays are fine for append-only data, but looping over them on-chain is a gas and denial-of-service hazard.",
    ],
    best: ["Check data location: `storage` references mutate state, `memory` copies do not.", "Never loop over an unbounded user-controlled array in a state-changing function.", "Pack small types to save storage slots (see the Level 3 packing question)."],
  },
  "2.6": {
    concept: "Low-level sends (`send`, `call`, `delegatecall`) do not revert when the callee fails. They return a bool. Ignoring it means your code carries on as if the payment succeeded.",
    steps: [
      "Look at `pay`: what state changes before the send?",
      "Check what happens to the return value of `to.send(amount)`.",
      "Think about a recipient that refuses ETH, for example a contract without `receive`.",
      "Choose the option that names the real bug.",
    ],
    wrong: [
      "`send` forwards only 2300 gas, which is too little to re-enter in practice. The real bug is elsewhere.",
      "",
      "Zeroing `owed` before the send is the correct CEI ordering. That part is fine.",
      "`send` is discouraged, and its failure is silent here, so the code is buggy.",
    ],
    why: [
      "If the send fails, `owed[to]` is already 0, so the user's money is gone from the books and never reached them. That is permanent loss from one ignored boolean.",
      "The fix keeps the CEI ordering (zero first) but makes the call revert on failure, which restores `owed` automatically.",
    ],
    fixCode: String.raw`function pay(address payable to) external {
    uint256 amount = owed[to];
    require(amount > 0, "nothing owed");
    owed[to] = 0;                               // effects first
    (bool ok, ) = to.call{value: amount}("");   // interaction last
    require(ok, "payment failed");              // revert restores owed[to]
}`,
    best: ["Always check the bool from low-level calls.", "Prefer `call` plus `require` over `send` and `transfer`.", "Pull-payment designs avoid stuck funds altogether.", "Treat compiler warnings (unused return value) as errors in CI."],
    real: "King of the Ether Throne (2016) lost payouts because a failed send went unchecked.",
  },

  /* ---------------- LEVEL 3 ---------------- */
  "3.1": {
    concept: "ERC-20 is the fungible token standard. `balanceOf` tracks balances, `transfer` moves your own tokens, and a `Transfer` event must be emitted for every move.",
    steps: [
      "Write `transfer(address to, uint256 value) external returns (bool)`.",
      "Reject `to == address(0)`.",
      "If `balanceOf[msg.sender] < value`, `revert InsufficientBalance();`.",
      "Subtract from the sender and add to the recipient.",
      "Emit `Transfer(msg.sender, to, value);` and return `true`.",
    ],
    why: [
      "The order is check, effects, event. The function makes no external calls, so there is no reentrancy surface.",
      "Since 0.8 the subtraction would revert on underflow anyway, but a custom error gives callers a clear reason and costs less gas than a string.",
    ],
    best: ["Follow the EIP exactly: events, return values, decimals convention.", "Use OpenZeppelin's audited ERC20 in real projects and override its hooks.", "Test transfer to self, zero amount, max uint and insufficient balance."],
  },
  "3.2": {
    concept: "A reentrancy guard is a mutex: a storage flag that is set while a protected function runs, so a nested call into any protected function reverts.",
    steps: [
      "Add `modifier nonReentrant()`.",
      "First line: revert if `locked` is already true.",
      "Set `locked = true`, run the body with `_;`, then set `locked = false`.",
      "Add `nonReentrant` to `withdraw()`.",
    ],
    why: [
      "The second entry sees `locked == true` and reverts. Put the guard on every function that shares the same state, otherwise an attacker re-enters through the unguarded sibling (cross-function reentrancy, see Level 4).",
      "Use it together with CEI. The guard is a safety net, not a replacement for correct ordering.",
    ],
    best: [
      "Use OpenZeppelin `ReentrancyGuard`, or `ReentrancyGuardTransient` on chains with transient storage (EIP-1153).",
      "Guard every function that touches shared state.",
      "Keep external calls last.",
    ],
    real: "Rari Capital Fuse, April 2022: reentrancy in a pool's borrow flow let an attacker drain about $80M.",
  },
  "3.3": {
    concept: "Everything on a blockchain is deterministic and public. A contract cannot hold a secret, and random-looking values derived from block data are visible to every caller (and influenceable by the block builder).",
    steps: [
      "List every input to the hash: timestamp, prevrandao and msg.sender.",
      "Ask who can read or predict each one while the transaction is executing.",
      "Consider an attacker that is itself a contract.",
      "Choose the option explaining why they win every time.",
    ],
    wrong: [
      "Hash functions are one-way. The attack does not reverse anything. It computes the same hash.",
      "",
      "`prevrandao` is readable by any contract during execution. It is not secret.",
      "Validators have extra influence, but any contract can exploit this. No special access is needed.",
    ],
    why: [
      "The attacker contract computes `r` itself, calls `play()` only when `r == 7`, and otherwise reverts the whole transaction. They never pay for a loss.",
      "Because the logic runs atomically in one transaction, there is no way to hide the inputs from the caller.",
    ],
    fixCode: String.raw`// Option 1 (preferred): verifiable randomness from Chainlink VRF.
// Pattern: request in one transaction, receive in a later callback.
//
// function requestRandom() external returns (uint256 requestId) { /* ask the VRF coordinator */ }
// function fulfillRandomWords(uint256 requestId, uint256[] calldata words) internal override {
//     uint256 r = words[0] % 10;   // unpredictable at request time
//     // pay out if r == 7
// }

// Option 2: commit-reveal. The player commits a hash first and reveals later.
mapping(address => bytes32) public commitment;
mapping(address => uint256) public commitBlock;

function commit(bytes32 hash) external payable {
    require(msg.value == 1 ether && commitment[msg.sender] == 0, "bad commit");
    commitment[msg.sender] = hash;
    commitBlock[msg.sender] = block.number;
}
// reveal() must check the hash, require a later block, and mix in a blockhash.
// Add a deadline and forfeit stake, or players can simply refuse to reveal losing hands.`,
    best: ["Never derive value-bearing randomness from on-chain data.", "Use Chainlink VRF or another verifiable randomness source.", "If you use commit-reveal, add deadlines and penalties for not revealing.", "Treat `block.timestamp` as roughly manipulable by seconds."],
    real: "Several early lotteries and games (for example SmartBillions in 2017) were exploited because they derived randomness from block data.",
  },
  "3.4": {
    concept: "ERC-20 tokens are not all well-behaved. Some return `false` on failure, and some (USDT) return nothing at all. Your code must survive both.",
    steps: [
      "Restrict `sweep` to the owner with `msg.sender == owner`.",
      "Call `IERC20(token).transfer(to, amount)`.",
      "Wrap the call in `require(...)` so a `false` return reverts.",
      "Note the limit: tokens that return nothing break this interface. Level 5 shows the low-level fix.",
    ],
    why: [
      "Ignoring the boolean lets a failed transfer pass silently while your contract assumes it worked. With `require`, a `false` return reverts and nothing is recorded.",
      "In production you use `SafeERC20.safeTransfer`, which tolerates tokens that return nothing and reverts on `false`.",
    ],
    best: ["Use `SafeERC20` for every token interaction.", "Never ignore return values.", "Allowlist tokens you have reviewed."],
    real: "USDT historically returns no value from `transfer`, which broke many integrations that assumed a bool.",
  },
  "3.5": {
    concept: "A signature proves a key signed some bytes. It says nothing about when, where or how many times those bytes can be used. Your contract must make each signed message single-use and well scoped.",
    steps: [
      "Find what the signer signs today: only `msg.sender` and `amount`.",
      "Add `nonces[msg.sender]` to the data that is hashed.",
      "After verifying the signature, increment the nonce before sending ETH.",
      "Bonus: include `address(this)` and `block.chainid` too.",
    ],
    why: [
      "The signer must sign with the current nonce, so each signature works exactly once. Incrementing before paying out also protects against re-entry.",
      "Without `address(this)` and `chainid`, the same signature can be replayed on another deployment or chain.",
    ],
    best: [
      "Use EIP-712 typed data with a domain separator.",
      "Use OpenZeppelin `ECDSA.recover`, which reverts on invalid or malleable signatures and avoids the `address(0)` trap.",
      "Add an expiry (`deadline`).",
      "Write a replay test explicitly.",
    ],
  },
  "3.6": {
    concept: "`delegatecall` runs another contract's code with YOUR storage, YOUR balance and YOUR `msg.sender`. It is how proxies and libraries work, and why you must never delegatecall into untrusted code.",
    steps: [
      "Remember: under delegatecall, storage reads and writes hit the caller (the Proxy).",
      "Imagine a malicious target whose function writes `owner = msg.sender`.",
      "Write down what that does to the Proxy.",
      "Pick the option describing the worst outcome.",
    ],
    wrong: [
      "Backwards. Delegatecall uses the CALLER's storage, not the target's.",
      "",
      "The target code can write, not just read.",
      "The target is not the contract being modified. The Proxy is.",
    ],
    why: [
      "The attacker writes a contract whose function overwrites slot 0, the Proxy's `owner`, or sends the Proxy's ETH away. The Proxy executes it with full authority.",
      "Anything the Proxy itself could do, the attacker's code can do, because it runs as the Proxy.",
    ],
    fixCode: String.raw`// Pin the implementation. Users never choose the delegatecall target.
address public immutable implementation;

constructor(address impl) { implementation = impl; }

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
}`,
    best: ["Only delegatecall to fixed, audited implementations.", "Use OpenZeppelin proxies rather than hand-rolled ones.", "Never expose a user-controlled delegatecall target.", "Remember delegatecall preserves `msg.sender` and `msg.value`."],
    real: "Parity multisig, July 2017: wallets delegatecalled into a library whose initialization function anyone could call. The attacker took ownership of wallets and stole about 153,000 ETH (roughly $30M then).",
  },
  "3.7": {
    concept: "Gas is paid per EVM operation. Reading storage (SLOAD) is expensive compared with reading a local variable on the stack. Optimization means fewer storage accesses and cheaper arithmetic where it is provably safe.",
    steps: [
      "Before the loop, copy `values.length` into a local `uint256 len`.",
      "Change the loop condition to `i < len`.",
      "Remove `i++` from the header and add `unchecked { ++i; }` at the end of the body.",
      "Keep `sum += values[i];`.",
    ],
    why: [
      "`values.length` is a storage read on every iteration (a warm SLOAD costs about 100 gas, a cold one about 2,100). Caching it once removes N-1 reads.",
      "The loop counter is bounded by `len`, and a real array length cannot approach 2^256, so skipping the overflow check is provably safe.",
    ],
    best: ["Measure with `forge test --gas-report` or `forge snapshot` before and after.", "Optimize only after correctness. Unchecked math is a bug source.", "Bigger wins: calldata over memory, struct packing, avoiding redundant SSTOREs."],
  },

  /* ---------------- LEVEL 4 ---------------- */
  "4.1": {
    concept: "Denial of service (DoS) in contracts means one party can make a function fail for everyone. It usually comes from push payments, unbounded loops, or depending on an external call succeeding.",
    steps: [
      "Find the external call inside `bid()`.",
      "Ask who controls the recipient of that call.",
      "Ask what happens to the whole transaction if that call reverts.",
      "Pick the attack.",
    ],
    wrong: [
      "",
      "`transfer` only forwards 2300 gas, and the state updates come after it anyway. Reentrancy is not the main issue here.",
      "`highestBid` is `msg.value`, which is bounded by the supply of ETH. It cannot overflow.",
      "Front-running changes who wins. It does not permanently freeze the contract.",
    ],
    why: [
      "The attacker's contract has a `receive()` that always reverts. When anyone outbids them, the refund to the attacker reverts, which reverts the new bid. The attacker stays highest bidder forever.",
      "Any design where one user's failing receive can block another user's progress is a DoS risk. The cure is to isolate each user's payout.",
    ],
    fixCode: String.raw`mapping(address => uint256) public pendingReturns;

function bid() external payable {
    require(msg.value > highestBid, "too low");
    pendingReturns[highestBidder] += highestBid;   // record, do not send
    highestBidder = msg.sender;
    highestBid = msg.value;
}

function withdrawRefund() external {
    uint256 amount = pendingReturns[msg.sender];
    pendingReturns[msg.sender] = 0;
    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok, "send failed");
}`,
    best: ["Never let one user's failing receive block others.", "Bound every loop or paginate it.", "Use pull payments for refunds and rewards.", "For every external call ask: what if this always reverts?"],
    real: "Akutars NFT auction, April 2022: a refund loop that reverted locked about 11,500 ETH permanently. King of the Ether Throne (2016) is the early classic.",
  },
  "4.2": {
    concept: "Pull payments flip the direction of money. Instead of the contract pushing ETH to many addresses, it records what each address is owed and lets them withdraw it themselves.",
    steps: [
      "In `bid()`, before overwriting `highestBidder`, add `pendingReturns[highestBidder] += highestBid;`.",
      "Make sure `bid()` no longer sends ETH to the old bidder.",
      "Write `withdrawRefund() external`. Read the caller's amount, zero it, then send with `call`.",
      "Require the call succeeded.",
    ],
    why: [
      "A failing receiver can now only fail its own withdrawal. Nobody else is affected.",
      "`withdrawRefund` still follows CEI: it zeroes the entry before sending, so it is also safe against reentrancy.",
    ],
    best: ["Use OpenZeppelin `PullPayment` or `Address.sendValue` patterns.", "Keep refund logic out of state-changing hot paths.", "Emit events for credits and withdrawals."],
  },
  "4.3": {
    concept: "A proxy keeps the data and a separate logic contract provides the code. Constructors run on the logic contract's own storage and never on the proxy's, so setup moves into `initialize`, which must be callable exactly once.",
    steps: [
      "In the constructor, set `initialized = true` so the bare implementation can never be initialized by an attacker.",
      "Write `initialize(address _owner) external`.",
      "First line: revert if `initialized` is already true.",
      "Set `initialized = true`, then `owner = _owner`.",
    ],
    why: [
      "If `initialize` can be called twice, anyone can take ownership after deployment. If the implementation itself is left uninitialized, an attacker can initialize it directly. With UUPS they could then trigger a `selfdestruct` (pre-Dencun) and brick every proxy.",
      "Set the flag before assigning so the function stays safe under reentrancy. The constructor's flag lives in the implementation's storage, so proxies can still be initialized normally.",
    ],
    best: ["Use OpenZeppelin `Initializable` with `_disableInitializers()` in the constructor.", "Deploy and initialize in one transaction to avoid front-running.", "Never leave an implementation uninitialized."],
    real: "Parity library, November 2017: the shared library was left uninitialized. A user called its init function, became owner, then called `kill`, freezing about 513,000 ETH in dependent wallets.",
  },
  "4.4": {
    concept: "Storage is a numbered array of 32-byte slots. Variables are assigned slots in declaration order. Under delegatecall, the proxy and the logic must agree on which slot means what.",
    steps: [
      "Write down which slot `implementation` uses in the Proxy (slot 0).",
      "Write down which slot `owner` uses in LogicV1 (slot 0).",
      "Under delegatecall, whose storage does `owner = o` write to?",
      "Decide what that means for the proxy.",
    ],
    wrong: [
      "They share storage under delegatecall, which is exactly the problem.",
      "",
      "The compiler version has nothing to do with slot layout.",
      "The proxy's storage is the one written. LogicV1's own storage is untouched.",
    ],
    why: [
      "The logic's code writes to slot 0 of the proxy, which holds `implementation`. The attacker sets `implementation` to their own contract and every future call is routed to code they control.",
      "Storage layout is part of your upgrade contract. Changing types or order in a new version corrupts existing data in the same way.",
    ],
    fixCode: String.raw`// EIP-1967: keep proxy-only data in a pseudo-random slot so it cannot collide
// keccak256("eip1967.proxy.implementation") - 1
bytes32 private constant _IMPL_SLOT =
    0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;

function _implementation() internal view returns (address impl) {
    assembly { impl := sload(_IMPL_SLOT) }
}

function _setImplementation(address impl) internal {
    assembly { sstore(_IMPL_SLOT, impl) }
}`,
    best: [
      "Use OpenZeppelin proxies (EIP-1967) and the Upgrades plugin to validate layouts.",
      "Never reorder or retype existing variables in an upgrade. Only append new ones.",
      "Use `__gap` arrays or ERC-7201 namespaced storage in upgradeable base contracts.",
      "Diff layouts with `forge inspect <Contract> storage-layout`.",
    ],
    real: "Audius, July 2022 (about $6M): a storage collision between proxy data and initialization flags let an attacker re-initialize governance.",
  },
  "4.5": {
    concept: "A price oracle tells your contract what an asset is worth. If the source can be moved cheaply inside one transaction, attackers will move it, use it, and move it back.",
    steps: [
      "Identify where `price()` gets its number from.",
      "Ask: who can change the pool reserves, and how much capital does that take?",
      "Remember a flash loan supplies enormous capital for one transaction at no net cost.",
      "Pick the attack sequence.",
    ],
    wrong: [
      "",
      "Gas price has no effect on the price formula.",
      "`getReserves()` is a view call. There is nothing to re-enter.",
      "AMM spot prices are exactly the kind of value that gets manipulated.",
    ],
    why: [
      "The attacker flash-borrows, swaps to skew the reserves, calls `borrow` while `price()` is distorted, swaps back, repays the loan and keeps the profit. It all happens in one atomic transaction, so there is no risk for them.",
      "The root issue is trusting a value that the caller can influence inside the same transaction.",
    ],
    fixCode: String.raw`AggregatorV3Interface public immutable feed;

function price() public view returns (uint256) {
    (, int256 answer, , uint256 updatedAt, ) = feed.latestRoundData();
    require(answer > 0, "bad price");
    require(block.timestamp - updatedAt <= 1 hours, "stale price");
    return uint256(answer);
}
// If you must use an AMM, use a long-window TWAP (Uniswap v3 observe())
// and cap how far the price may move per update.`,
    best: ["Never use spot reserves as a price.", "Prefer Chainlink or Pyth with staleness and sanity checks.", "Use TWAPs with long windows, and only on deep pools.", "Add circuit breakers and borrow caps for thin assets.", "Simulate flash-loan attacks in Foundry fork tests."],
    real: "Harvest Finance, October 2020 (about $24M) and Cream Finance, October 2021 (about $130M) were both oracle manipulation attacks.",
  },
  "4.6": {
    concept: "Oracles fail in boring ways: they stop updating, return zero, or get stuck at a bound. Contracts must validate what they read.",
    steps: [
      "Destructure `latestRoundData()` to get `answer` and `updatedAt`.",
      "Require `answer > 0`.",
      "Require `block.timestamp - updatedAt <= 1 hours` (choose the window from the feed's heartbeat).",
      "Return `uint256(answer)`.",
    ],
    why: [
      "`answer` is signed (`int256`). Casting a negative number to `uint256` silently produces a gigantic value, so check positivity first.",
      "The freshness window should match the feed's documented heartbeat. For example ETH/USD on mainnet updates about hourly, while some stablecoin feeds update daily.",
    ],
    best: ["Check the feed's `decimals()`. Do not assume 8 or 18.", "On L2s, check the sequencer uptime feed.", "Handle min and max aggregator bounds.", "Plan a fallback oracle and a pause switch."],
    real: "In May 2022 several lending protocols were drained when oracle prices for LUNA stuck at a floor while the real price collapsed.",
  },

  /* ---------------- LEVEL 5 ---------------- */
  "5.1": {
    concept: "Solidity has only integers. Division truncates toward zero, so the order of multiplication and division decides how much precision survives.",
    steps: [
      "Pick a small amount such as 9,999 and compute each line by hand.",
      "Find the line where an intermediate result becomes 0.",
      "Click it.",
    ],
    why: [
      "`9_999 / 10_000 = 0`, then `0 * 30 = 0`: the fee is zero. Even for 19,999 the result is `1 * 30 = 30` instead of 59. Splitting deposits into chunks under 10,000 dodges the fee entirely.",
      "Multiplying first gives `9_999 * 30 / 10_000 = 29`. It is still rounded down, but it is proportionate.",
    ],
    fixCode: String.raw`// multiply first, divide last
uint256 fee = amount * FEE_BPS / BPS;

// If rounding should favor the protocol, round fees UP:
uint256 fee = (amount * FEE_BPS + BPS - 1) / BPS;
// OpenZeppelin Math.mulDiv(amount, FEE_BPS, BPS, Math.Rounding.Ceil)
// also protects against overflow in the intermediate product`,
    best: ["Multiply before dividing.", "Choose the rounding direction on purpose: against the user, in favor of the protocol.", "Use `Math.mulDiv` to avoid overflow in the product.", "Fuzz test with tiny amounts.", "Scale values (for example by 1e18) before dividing."],
  },
  "5.2": {
    concept: "Reentrancy is not only about ETH. Any hook that calls out, such as ERC-721 and ERC-1155 receivers, ERC-777 hooks and callbacks, lets the callee act before you finish.",
    steps: [
      "Find the line that checks the limit.",
      "Find the line that records the mint.",
      "Look for any line between them that calls another contract. Hint: `safe` functions notify the receiver.",
      "Click that line.",
    ],
    why: [
      "`_safeMint` checks whether the recipient is a contract and, if so, calls `onERC721Received`. The attacker's callback calls `mint()` again. `minted[attacker]` is still 0, so the limit check passes.",
      "Each nested call mints another NFT. The counters only increment after the stack unwinds, which is too late.",
    ],
    fixCode: String.raw`function mint() external nonReentrant {
    require(minted[msg.sender] < LIMIT, "limit");
    minted[msg.sender] += 1;               // effects first
    _safeMint(msg.sender, nextId++);       // interaction last
}`,
    best: ["Use CEI plus `nonReentrant` on mint functions.", "Remember `_safeMint`, `safeTransferFrom`, ERC-1155 and ERC-777 all call out.", "Use `_mint` when the recipient is trusted and callbacks are unwanted.", "Audit tip: list every external call, including hooks, and ask what state is stale at that point."],
    real: "Cream Finance, August 2021 (about $19M): reentrancy through the AMP token's ERC-777 style hook.",
  },
  "5.3": {
    concept: "`msg.value` and `msg.sender` are preserved through `delegatecall`. A function that reads `msg.value` is only safe if it can be entered once per payment.",
    steps: [
      "Look at `deposit()` on its own: is it safe when called once?",
      "Look at what `multicall` does inside its loop.",
      "Ask what `msg.value` equals inside each delegatecall.",
      "Click the line that executes the calls.",
    ],
    why: [
      "Sending 1 ETH with ten encoded `deposit()` calls credits 10 ETH, because each delegatecall sees `msg.value == 1 ether`. The attacker then withdraws 10 ETH out of a pool funded by others.",
      "The single payment is counted repeatedly because delegatecall does not consume the value.",
    ],
    fixCode: String.raw`// Option 1: make multicall non-payable (no ETH can enter through it)
function multicall(bytes[] calldata calls) external {
    for (uint256 i; i < calls.length; ++i) {
        (bool ok, ) = address(this).delegatecall(calls[i]);
        require(ok);
    }
}

// Option 2: stay payable, but account for the payment exactly once
// and make inner functions NOT read msg.value
function multicall(bytes[] calldata calls) external payable {
    credit[msg.sender] += msg.value;
    for (uint256 i; i < calls.length; ++i) {
        (bool ok, ) = address(this).delegatecall(calls[i]);
        require(ok);
    }
}`,
    best: ["Do not read `msg.value` in functions reachable through multicall.", "Make batching functions non-payable unless you need ETH.", "Add a test that sends 1 ETH with N batched deposits and asserts total credit equals 1 ETH."],
    real: "Opyn (August 2020) and SushiSwap's MISO launchpad (September 2021, about $3M) were both hit by msg.value reuse in batched calls.",
  },
  "5.4": {
    concept: "Not every ERC-20 delivers what you ask for. Fee-on-transfer and rebasing tokens change the amount, and your accounting must follow reality instead of the argument.",
    steps: [
      "Walk through a 100-token deposit with a 2% transfer fee.",
      "Write down what the vault receives and what `balances` records.",
      "Compare them. What does that mean for the last user to withdraw?",
      "Choose the matching option.",
    ],
    wrong: [
      "",
      "There is no external call after the state change here. Reentrancy is not the issue.",
      "Nothing overflows. The problem is a mismatch between two numbers.",
      "The requested amount is not the amount received for these tokens.",
    ],
    why: [
      "The vault holds 98 but the books say 100. That is a deficit of 2 per deposit, so the last users cannot withdraw.",
      "The same mismatch applies to rebasing tokens (balances change over time) and tokens with transfer hooks.",
    ],
    fixCode: String.raw`function deposit(uint256 amount) external {
    uint256 beforeBal = token.balanceOf(address(this));
    require(token.transferFrom(msg.sender, address(this), amount), "transfer failed");
    uint256 received = token.balanceOf(address(this)) - beforeBal;
    balances[msg.sender] += received;       // credit what actually arrived
}`,
    best: ["Credit the balance delta, not the argument.", "Reject token types you have not reviewed, or allowlist them.", "Add `nonReentrant` when tokens can call back.", "Test with a mock fee-on-transfer token."],
    real: "Balancer, June 2020 (about $500k): a deflationary token (STA) broke pool accounting and was exploited with flash loans.",
  },
  "5.5": {
    concept: "Balance-delta accounting: measure the contract's token balance before and after the transfer, and credit the difference. It is the only number you can trust.",
    steps: [
      "Read `token.balanceOf(address(this))` into `beforeBal`.",
      "Call `transferFrom` inside a `require`, so a `false` return reverts.",
      "Read the balance again and compute `received = after - before`.",
      "Credit `balances[msg.sender] += received`. Never credit `amount`.",
    ],
    why: [
      "The token decides what really arrives, so the balance delta reflects the truth even for fee-on-transfer tokens.",
      "If you want to reject fee tokens instead, add `require(received == amount)`.",
    ],
    best: ["Combine with `nonReentrant` for tokens with callbacks.", "Use SafeERC20 for the transfer itself.", "Document which token types the vault supports."],
  },
  "5.6": {
    concept: "Auditors prove findings with a proof of concept (PoC): minimal code that reproduces the exploit and shows the loss. A finding with a working PoC is far more credible and gets fixed faster.",
    steps: [
      "`attack()` is `external payable`: deposit `msg.value` with `bank.deposit{value: msg.value}();`.",
      "Immediately call `bank.withdraw();` to start the first withdrawal.",
      "In `receive()`, the bank has just sent you ETH. If the bank still holds at least `msg.value`, call `bank.withdraw();` again.",
      "The balance check stops the recursion so the last call does not revert and undo everything.",
    ],
    why: [
      "Every time the bank sends ETH, `receive()` runs while the attacker's recorded balance is still non-zero. The loop ends when the bank cannot cover another withdrawal.",
      "Without the balance guard, the last call would revert on a failed send and roll the whole attack back.",
    ],
    best: ["Write the PoC as a Foundry test: `vm.deal`, `vm.prank`, then `assertGt(attacker.balance, before)`.", "Show profit in numbers.", "Suggest the minimal fix and show the PoC failing after the patch."],
    real: "The DAO (2016) is the historical template for this exact PoC.",
  },
  "5.7": {
    concept: "ERC-4626 vaults convert between assets and shares with integer division. If the share price can be inflated by a donation, later depositors can be rounded down to zero shares.",
    steps: [
      "After the donation, compute `totalAssets` and `totalShares`.",
      "Compute the victim's shares: 9,999e18 times `totalShares` divided by `totalAssets`, using integer division.",
      "Decide who owns the vault's assets if the victim holds 0 shares.",
    ],
    wrong: [
      "",
      "That would only hold if shares were minted 1:1, but the donation changed the ratio.",
      "The deposit does not revert. It silently mints zero shares and keeps the tokens.",
      "It rounds down to 0, not 1.",
    ],
    why: [
      "After the donation, `totalAssets = 10,000e18 + 1` and `totalShares = 1`. Victim shares = 9,999e18 * 1 / (10,000e18 + 1) = 0 after rounding down. The vault keeps their tokens, and the attacker redeems their single share for everything.",
      "The attacker risks only the donation and wins the victim's deposit, so any victim deposit above the donation is profitable to attack.",
    ],
    fixCode: String.raw`function previewDeposit(uint256 assets) public view returns (uint256) {
    // virtual offset: pretend 1e3 extra shares and 1 extra asset exist
    return assets * (totalShares + 1e3) / (totalAssets + 1);
}

function deposit(uint256 assets) external returns (uint256 shares) {
    shares = previewDeposit(assets);
    require(shares > 0, "zero shares");    // never mint zero for real money
    // transfer assets in, mint shares ...
}`,
    best: ["Use OpenZeppelin ERC4626 (virtual offset) and pick `_decimalsOffset()` carefully.", "Mint dead shares at deployment or seed the vault.", "Give users a `minShares` slippage parameter.", "Round in favor of the vault: down on share issuance, up on share burning."],
    real: "Hundred Finance, April 2023 (about $7M): an empty-market donation attack on a Compound fork.",
  },
  "5.8": {
    concept: "A unit test checks one example. An invariant states something that must be true after every possible sequence of calls, and a fuzzer searches for the sequence that breaks it.",
    steps: [
      "Restate the goal: a property that must hold after any sequence of calls.",
      "Rule out approaches that only test a single scenario.",
      "Pick the technique that generates many random call sequences.",
    ],
    wrong: [
      "One happy-path test proves nothing about all sequences.",
      "",
      "Linters find style problems and known patterns, not logic breaks.",
      "Optimizer runs affect gas, not correctness.",
    ],
    why: [
      "Stateful fuzzing calls your functions in random orders with random arguments and checks the invariant after every step. Multi-step bugs (deposit, donate, withdraw) are exactly what it finds.",
      "Pair it with static analysis (Slither) and manual review. No single technique finds everything.",
    ],
    best: [
      "Foundry: `invariant_` functions, `targetContract`, and handler contracts with bounded inputs.",
      "Echidna or Medusa for property-based fuzzing.",
      "Halmos or Certora for formal verification of critical properties.",
      "Typical invariants: solvency, conservation of supply, only-owner changes, monotonic nonces.",
    ],
  },
};
