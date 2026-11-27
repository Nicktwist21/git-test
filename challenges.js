/* Solidity Dojo: challenge data and the checking engine.
   Code challenges are verified by structural checks on the source text (nothing is compiled).
   Security challenges are mixed into every level; `sec` names the vulnerability. */

const REVEAL_AFTER = 3;

const LEVELS = [
  { n: 1, name: "Beginner", blurb: "State, functions, mappings, events. Your first security habits." },
  { n: 2, name: "Intermediate", blurb: "Sending ETH, structs, and the bugs that come with them." },
  { n: 3, name: "Advanced", blurb: "Tokens, guards, signatures, delegatecall and gas." },
  { n: 4, name: "Expert", blurb: "Proxies, oracles, denial of service, protocol-level thinking." },
  { n: 5, name: "Auditor", blurb: "Find the line, write the exploit, reason about invariants." },
];

/* ---------- engine ---------- */
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
function normalize(s) {
  return stripComments(s).replace(/\s+/g, " ").trim();
}
function balanced(s) {
  const t = stripComments(s).replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  const st = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };
  for (const ch of t) {
    if ("([{".includes(ch)) st.push(ch);
    else if (")]}".includes(ch)) { if (st.pop() !== pairs[ch]) return false; }
  }
  return st.length === 0;
}
function runChecks(code, checks) {
  const n = normalize(code);
  const out = [{ label: "Braces and parentheses balance", ok: balanced(code) }];
  for (const c of checks) {
    let ok;
    try { ok = c.t ? !!c.t(n) : c.not ? !c.r.test(n) : c.r.test(n); } catch (e) { ok = false; }
    out.push({ label: c.l, ok });
  }
  return out;
}
const h = (l, r) => ({ l, r });
const no = (l, r) => ({ l, r, not: true });

const HEAD = "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\n\n";

/* ---------- challenges ---------- */
const CHALLENGES = [
  /* ===================== LEVEL 1: BEGINNER ===================== */
  {
    id: "1.1", lv: 1, type: "code", title: "A counter", sec: null,
    prompt: "Write a `Counter` contract with a public `uint256` called `count` and an `increment()` function that adds 1 to it.",
    starter: HEAD + String.raw`contract Counter {
    // 1. Declare a public uint256 named count
    // 2. Write increment(), callable from outside, that adds 1

}`,
    solution: HEAD + String.raw`contract Counter {
    uint256 public count;

    function increment() external {
        count += 1;
    }
}`,
    explain: "State variables are stored on-chain, and `public` generates a getter for free. Any function that changes state costs gas and cannot be `view` or `pure`.",
    hints: [
      "State variables live in contract storage. Marking one `public` gives you a free getter.",
      "Declare it type first: `uint256 public count;`",
      "A function that changes state can't be `view`. Make it `external` since only outsiders call it.",
      "Inside the function body, `count += 1;` is all you need.",
    ],
  },
  {
    id: "1.2", lv: 1, type: "mcq", title: "Who owns this vault?", sec: "Missing access control",
    prompt: "An attacker wants every wei in this vault. What is the shortest path?",
    code: String.raw`contract Vault {
    address public owner;

    constructor() { owner = msg.sender; }

    function setOwner(address newOwner) public {
        owner = newOwner;
    }

    function withdrawAll() public {
        require(msg.sender == owner, "not owner");
        payable(owner).transfer(address(this).balance);
    }

    receive() external payable {}
}`,
    options: [
      "Call setOwner with their own address, then call withdrawAll.",
      "Reenter withdrawAll until the vault is empty.",
      "Overflow the owner variable.",
      "There is no path: withdrawAll is protected by require.",
    ],
    answer: 0,
    explain: "`withdrawAll` is guarded, but the guard is only as strong as whoever can change `owner`. `setOwner` has no check, so anyone can become the owner. Missing access control is one of the most common real-world losses. Every state-changing function should answer: who is allowed to call this?",
    hints: [
      "Read `withdrawAll` first, then ask what the require actually depends on.",
      "Which function can change the thing that require compares against?",
      "Look at who is allowed to call `setOwner`.",
    ],
  },
  {
    id: "1.3", lv: 1, type: "code", title: "Lock down setOwner", sec: "Missing access control",
    prompt: "Fix the vault from the last question. Only the current owner may change the owner. Keep the rest of the contract working.",
    starter: HEAD + String.raw`contract Vault {
    address public owner;

    constructor() { owner = msg.sender; }

    function setOwner(address newOwner) public {
        owner = newOwner;
    }

    function withdrawAll() public {
        require(msg.sender == owner, "not owner");
        payable(owner).transfer(address(this).balance);
    }

    receive() external payable {}
}`,
    solution: HEAD + String.raw`contract Vault {
    address public owner;

    constructor() { owner = msg.sender; }

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    function setOwner(address newOwner) external onlyOwner {
        owner = newOwner;
    }

    function withdrawAll() external onlyOwner {
        payable(owner).transfer(address(this).balance);
    }

    receive() external payable {}
}`,
    explain: "A modifier like `onlyOwner` keeps the check in one place so you cannot forget it on one function. In production, prefer OpenZeppelin `Ownable2Step`, which also protects you from transferring ownership to a wrong address.",
    hints: [
      "You need a check at the top of `setOwner` that stops everyone except the owner.",
      "`require(msg.sender == owner, \"...\");` does it. A modifier is the tidy way if you use it on several functions.",
      "If you write a modifier, do not forget the `_;` line, which is where the function body runs.",
    ],
  },
  {
    id: "1.4", lv: 1, type: "code", title: "A piggy bank", sec: null,
    prompt: "Build a `Piggy` contract: a mapping from address to balance, a `deposit()` function that accepts ETH and credits the sender, and a `myBalance()` view that returns the caller's balance.",
    starter: HEAD + String.raw`contract Piggy {
    // mapping(address => uint256) for balances
    // deposit(): payable, credits msg.value to msg.sender
    // myBalance(): view, returns the caller's balance

}`,
    solution: HEAD + String.raw`contract Piggy {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function myBalance() external view returns (uint256) {
        return balances[msg.sender];
    }
}`,
    explain: "`payable` functions can receive ETH, available as `msg.value`. `msg.sender` is the immediate caller. Mappings return 0 for missing keys, so there is no 'does it exist' check.",
    hints: [
      "A function only accepts ETH if it is marked `payable`.",
      "`mapping(address => uint256) public balances;`",
      "Inside deposit: `balances[msg.sender] += msg.value;`",
      "A `view` function reads state without changing it. Return `balances[msg.sender]`.",
    ],
  },
  {
    id: "1.5", lv: 1, type: "mcq", title: "Overflow in 0.8", sec: "Integer overflow",
    prompt: "This is compiled with Solidity 0.8.20. The `supply` variable starts at 255, the maximum for a `uint8`. What happens?",
    code: String.raw`contract Token {
    uint8 public supply = 255;

    function addOne() external {
        supply += 1;
    }

    function addOneUnchecked() external {
        unchecked { supply += 1; }
    }
}`,
    options: [
      "Both calls revert.",
      "addOne reverts with a panic. addOneUnchecked succeeds and wraps supply to 0.",
      "Both calls succeed and wrap supply to 0.",
      "addOne wraps to 0. addOneUnchecked reverts.",
    ],
    answer: 1,
    explain: "Since 0.8.0 arithmetic is checked and reverts on overflow or underflow. The `unchecked` block opts out and wraps silently. It saves gas, but only use it where overflow is provably impossible. Before 0.8 (and in old contracts you will audit) you needed SafeMath.",
    hints: [
      "Think about what changed in Solidity 0.8.0 for arithmetic.",
      "What does the `unchecked` keyword do to that default?",
      "255 + 1 does not fit in 8 bits.",
    ],
  },
  {
    id: "1.6", lv: 1, type: "code", title: "Events and custom errors", sec: null,
    prompt: "Write a `Guestbook`. It needs a custom error `NotOwner()`, an event `Signed(address indexed who, string message)`, a `sign(string calldata message)` function that emits the event, and `transferOwnership(address newOwner)` that reverts with `NotOwner()` unless the caller is the owner.",
    starter: HEAD + String.raw`contract Guestbook {
    address public owner = msg.sender;

    // custom error NotOwner()
    // event Signed(address indexed who, string message)
    // sign(string calldata message): emit Signed
    // transferOwnership(address newOwner): revert NotOwner() unless owner

}`,
    solution: HEAD + String.raw`contract Guestbook {
    address public owner = msg.sender;

    error NotOwner();
    event Signed(address indexed who, string message);

    function sign(string calldata message) external {
        emit Signed(msg.sender, message);
    }

    function transferOwnership(address newOwner) external {
        if (msg.sender != owner) revert NotOwner();
        owner = newOwner;
    }
}`,
    explain: "Events are the cheap, indexable way to log what happened, and off-chain tools read them. Custom errors are cheaper than revert strings and can carry arguments. `calldata` avoids copying external arguments to memory.",
    hints: [
      "Custom errors look like `error Name();` at contract level.",
      "Events: `event Signed(address indexed who, string message);` The `indexed` keyword makes it filterable.",
      "To fire an event use `emit Signed(msg.sender, message);`",
      "`if (msg.sender != owner) revert NotOwner();` is the custom error version of a require.",
    ],
  },

  /* ===================== LEVEL 2: INTERMEDIATE ===================== */
  {
    id: "2.1", lv: 2, type: "code", title: "Immutable owner and receive()", sec: null,
    prompt: "Write a `Treasury`: a public immutable `owner` set in the constructor to the deployer, a `receive()` that accepts plain ETH transfers, and a `balance()` view that returns the contract's ETH balance.",
    starter: HEAD + String.raw`contract Treasury {
    // owner: public immutable address, set in the constructor
    // receive(): accept plain ETH
    // balance(): external view, returns address(this).balance

}`,
    solution: HEAD + String.raw`contract Treasury {
    address public immutable owner;

    constructor() {
        owner = msg.sender;
    }

    receive() external payable {}

    function balance() external view returns (uint256) {
        return address(this).balance;
    }
}`,
    explain: "`immutable` values are set once in the constructor and baked into the bytecode, so reading them costs almost nothing. A contract can only receive plain ETH if it has `receive()` or a payable `fallback()`.",
    hints: [
      "`immutable` goes after the visibility: `address public immutable owner;`",
      "Assign immutables inside the constructor.",
      "`receive() external payable {}` is the special function that handles empty-calldata ETH transfers.",
    ],
  },
  {
    id: "2.2", lv: 2, type: "mcq", title: "Spot the drain", sec: "Reentrancy",
    prompt: "The bank holds 10 ETH from other users. The attacker deposited 1 ETH and deploys a contract whose `receive()` calls `withdraw()` again. What happens when the attacker calls `withdraw()`?",
    code: String.raw`contract Bank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw() external {
        uint256 bal = balances[msg.sender];
        require(bal > 0, "nothing to withdraw");
        (bool ok, ) = msg.sender.call{value: bal}("");
        require(ok, "send failed");
        balances[msg.sender] = 0;
    }
}`,
    options: [
      "The second withdraw reverts, because the balance was already set to zero.",
      "The attacker keeps re-entering and drains the whole bank, because the balance is zeroed only after the call returns.",
      "Only 1 ETH can leave because of the 2300 gas stipend.",
      "The attacker loses their own deposit.",
    ],
    answer: 1,
    explain: "The external call hands control to the attacker before `balances` is updated, so the require passes every time. `.call` forwards all remaining gas (the 2300 stipend only applies to `transfer` and `send`). This is the DAO hack pattern. The fix is checks-effects-interactions: update state before the external call, and consider a reentrancy guard.",
    hints: [
      "Trace the order of operations inside `withdraw`.",
      "When the attacker's `receive()` runs, has `balances[attacker]` been reduced yet?",
      "`call` forwards all gas, so the attacker has plenty to call back in.",
    ],
  },
  {
    id: "2.3", lv: 2, type: "code", title: "Withdraw the safe way", sec: "Reentrancy",
    prompt: "Write `withdraw(uint256 amount)` for the bank. It must revert if the caller has less than `amount`, pay out using a low-level call, check that the call succeeded, and follow checks-effects-interactions so it is not reentrant.",
    starter: HEAD + String.raw`contract Bank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    // withdraw(uint256 amount)
    // - revert if balances[msg.sender] < amount
    // - update state BEFORE sending
    // - send with a low level call and check the result

}`,
    solution: HEAD + String.raw`contract Bank {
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
}`,
    explain: "Checks, effects, interactions: validate first, update your own state second, talk to other contracts last. Even if the callee re-enters, your state already reflects the withdrawal. Add `nonReentrant` for defense in depth.",
    hints: [
      "Order matters here. What must happen before the external call?",
      "Checks first (`require`), then effects (`balances[msg.sender] -= amount`), then the interaction.",
      "The low-level call looks like `(bool ok, ) = msg.sender.call{value: amount}(\"\");`",
      "A low-level call does not revert on failure by itself. Follow it with `require(ok, ...)`.",
    ],
  },
  {
    id: "2.4", lv: 2, type: "code", title: "Phishing-proof the wallet", sec: "tx.origin phishing",
    prompt: "An attacker tricks the owner into calling the attacker's contract, which then calls `transfer` on this wallet. Fix the authorization so the attack no longer works.",
    starter: HEAD + String.raw`contract Wallet {
    address public owner;

    constructor() { owner = msg.sender; }

    function transfer(address payable to, uint256 amount) external {
        require(tx.origin == owner, "not owner");
        to.transfer(amount);
    }

    receive() external payable {}
}`,
    solution: HEAD + String.raw`contract Wallet {
    address public owner;

    constructor() { owner = msg.sender; }

    function transfer(address payable to, uint256 amount) external {
        require(msg.sender == owner, "not owner");
        to.transfer(amount);
    }

    receive() external payable {}
}`,
    explain: "`tx.origin` is the original EOA that started the transaction, even through a chain of contract calls. When the owner interacts with a malicious contract, `tx.origin` is still the owner, so the check passes. `msg.sender` is the direct caller, which would be the attacker's contract. Never use `tx.origin` for authorization.",
    hints: [
      "Who is `tx.origin` when the owner calls a malicious contract that calls the wallet?",
      "There is another global that is the direct caller of the current function.",
      "Swap `tx.origin` for `msg.sender`.",
    ],
  },
  {
    id: "2.5", lv: 2, type: "code", title: "A todo list", sec: null,
    prompt: "Write a `TodoList` with a `Todo` struct (`string text; bool done;`), a public `Todo[] todos`, `addTodo(string calldata text)` that appends, and `toggle(uint256 index)` that flips `done`.",
    starter: HEAD + String.raw`contract TodoList {
    // struct Todo { string text; bool done; }
    // public array called todos
    // addTodo(string calldata text)
    // toggle(uint256 index): flip done

}`,
    solution: HEAD + String.raw`contract TodoList {
    struct Todo {
        string text;
        bool done;
    }

    Todo[] public todos;

    function addTodo(string calldata text) external {
        todos.push(Todo(text, false));
    }

    function toggle(uint256 index) external {
        todos[index].done = !todos[index].done;
    }
}`,
    explain: "Structs group fields, and dynamic arrays grow with `push`. Out-of-range indexing reverts with a panic, so `toggle` is safe against a bad index. Remember that looping over an unbounded array in a transaction is a gas risk.",
    hints: [
      "Structs are declared inside the contract: `struct Todo { ... }`",
      "`Todo[] public todos;` gives you a getter that takes an index.",
      "`todos.push(Todo(text, false));` appends a new item.",
      "To flip: `todos[index].done = !todos[index].done;`",
    ],
  },
  {
    id: "2.6", lv: 2, type: "mcq", title: "The silent failure", sec: "Unchecked return value",
    prompt: "What is the main bug in `pay`?",
    code: String.raw`contract Payout {
    mapping(address => uint256) public owed;

    function pay(address payable to) external {
        uint256 amount = owed[to];
        owed[to] = 0;
        to.send(amount);
    }
}`,
    options: [
      "`send` forwards all gas, which enables reentrancy.",
      "`send` returns false on failure instead of reverting. The return value is ignored, so `owed` is zeroed while the user gets nothing.",
      "Setting `owed[to] = 0` before the send violates checks-effects-interactions.",
      "There is no bug. `send` is the safest way to pay.",
    ],
    answer: 1,
    explain: "Low-level calls and `send` signal failure through a boolean, not a revert. Ignoring it means state moves on while the payment silently failed (for example, the recipient is a contract with no `receive()`). Always check the result, or use a call and `require` the success flag. The same applies to ERC-20 `transfer` on tokens that return false.",
    hints: [
      "What does `send` do when the recipient refuses the ETH?",
      "Look at what the function does with the value `send` returns.",
      "The state update already happened. What if the send failed?",
    ],
  },

  /* ===================== LEVEL 3: ADVANCED ===================== */
  {
    id: "3.1", lv: 3, type: "code", title: "ERC-20 transfer", sec: null,
    prompt: "Write `transfer(address to, uint256 value) returns (bool)` for a minimal token. It must refuse the zero address, revert with `InsufficientBalance()` when the caller lacks funds, move the balance, emit `Transfer`, and return true.",
    starter: HEAD + String.raw`contract MiniToken {
    mapping(address => uint256) public balanceOf;

    event Transfer(address indexed from, address indexed to, uint256 value);
    error InsufficientBalance();

    // transfer(address to, uint256 value) returns (bool)

}`,
    solution: HEAD + String.raw`contract MiniToken {
    mapping(address => uint256) public balanceOf;

    event Transfer(address indexed from, address indexed to, uint256 value);
    error InsufficientBalance();

    function transfer(address to, uint256 value) external returns (bool) {
        require(to != address(0), "zero address");
        if (balanceOf[msg.sender] < value) revert InsufficientBalance();
        balanceOf[msg.sender] -= value;
        balanceOf[to] += value;
        emit Transfer(msg.sender, to, value);
        return true;
    }
}`,
    explain: "The ERC-20 standard requires `Transfer` events and a boolean return. Sending to `address(0)` burns tokens by accident, which is why careful implementations reject it.",
    hints: [
      "The signature needs `returns (bool)`.",
      "Check the sender's balance first, then change balances, then emit.",
      "`emit Transfer(msg.sender, to, value);`",
      "Do not forget the zero-address check: `require(to != address(0));`",
    ],
  },
  {
    id: "3.2", lv: 3, type: "code", title: "Write a reentrancy guard", sec: "Reentrancy",
    prompt: "Write a `nonReentrant` modifier using a `locked` flag, then apply it to `withdraw()`. A second entry while the first is still running must revert.",
    starter: HEAD + String.raw`contract Guarded {
    bool private locked;
    mapping(address => uint256) public balances;

    // modifier nonReentrant

    function withdraw() external {
        uint256 amount = balances[msg.sender];
        balances[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok);
    }
}`,
    solution: HEAD + String.raw`contract Guarded {
    bool private locked;
    mapping(address => uint256) public balances;

    modifier nonReentrant() {
        require(!locked, "reentrant");
        locked = true;
        _;
        locked = false;
    }

    function withdraw() external nonReentrant {
        uint256 amount = balances[msg.sender];
        balances[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok);
    }
}`,
    explain: "A mutex around the function. `_;` is where the guarded function body is inserted. OpenZeppelin's version uses 1 and 2 instead of false and true to avoid expensive zero-to-nonzero storage writes. Note that a guard on one function does not protect a different function that shares the same state (cross-function reentrancy).",
    hints: [
      "A modifier wraps a function. `_;` marks where the wrapped code runs.",
      "Before the body: refuse if `locked` is already true, then set it to true.",
      "After the body: set `locked` back to false.",
      "Attach it with `function withdraw() external nonReentrant {`",
    ],
  },
  {
    id: "3.3", lv: 3, type: "mcq", title: "Unlucky lottery", sec: "Weak randomness",
    prompt: "A lottery pays out when `r == 7`. Why can an attacker win reliably?",
    code: String.raw`contract Lottery {
    function play() external payable {
        require(msg.value == 1 ether);
        uint256 r = uint256(
            keccak256(abi.encodePacked(block.timestamp, block.prevrandao, msg.sender))
        ) % 10;
        if (r == 7) payable(msg.sender).transfer(address(this).balance);
    }
}`,
    options: [
      "keccak256 can be reversed.",
      "Every input is known to a contract in the same transaction, so the attacker computes r first and only calls play (or reverts) when they will win.",
      "block.prevrandao is secret until the block is mined.",
      "Only block builders can exploit this, never ordinary users.",
    ],
    answer: 1,
    explain: "On-chain data is public and identical for everyone in the block. An attacker contract computes the same hash, then calls `play()` only when `r == 7`, or reverts the whole transaction otherwise. Use verifiable randomness (Chainlink VRF) or a commit-reveal scheme.",
    hints: [
      "Where could the randomness inputs be read from by another contract?",
      "Could an attacker contract compute the same value before it calls `play`?",
      "If the outcome is a loss, what can the attacker do to the whole transaction?",
    ],
  },
  {
    id: "3.4", lv: 3, type: "code", title: "Sweep tokens safely", sec: "Unchecked return value",
    prompt: "Write `sweep(address token, address to, uint256 amount)`. Only the owner may call it. It transfers tokens out and must revert if the token reports failure.",
    starter: HEAD + String.raw`interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
}

contract Rescue {
    address public immutable owner = msg.sender;

    // sweep(address token, address to, uint256 amount)
    // - owner only
    // - revert if the token's transfer returns false

}`,
    solution: HEAD + String.raw`interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
}

contract Rescue {
    address public immutable owner = msg.sender;

    function sweep(address token, address to, uint256 amount) external {
        require(msg.sender == owner, "not owner");
        require(IERC20(token).transfer(to, amount), "transfer failed");
    }
}`,
    explain: "Some tokens return false instead of reverting. Others (famously USDT) return nothing at all, which makes the ABI decoder revert with the interface above. In production use OpenZeppelin `SafeERC20.safeTransfer`, which handles both cases.",
    hints: [
      "Two jobs: authorize the caller, then move the tokens.",
      "`IERC20(token).transfer(to, amount)` returns a `bool`. Do not throw it away.",
      "Wrap the call in `require(...)` so a `false` return reverts.",
    ],
  },
  {
    id: "3.5", lv: 3, type: "code", title: "Stop the signature replay", sec: "Signature replay",
    prompt: "A signer authorizes `claim(amount)` for a user, and the user can submit the same signature again and again to drain the contract. Fix it using the existing `nonces` mapping: the signed hash must include the caller's nonce, and the nonce must be incremented.",
    starter: HEAD + String.raw`contract Voucher {
    address public immutable signer;
    mapping(address => uint256) public nonces;

    constructor(address _signer) { signer = _signer; }

    function claim(uint256 amount, uint8 v, bytes32 r, bytes32 s) external {
        bytes32 hash = keccak256(abi.encodePacked(msg.sender, amount));
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
        require(ecrecover(digest, v, r, s) == signer, "bad sig");
        payable(msg.sender).transfer(amount);
    }

    receive() external payable {}
}`,
    solution: HEAD + String.raw`contract Voucher {
    address public immutable signer;
    mapping(address => uint256) public nonces;

    constructor(address _signer) { signer = _signer; }

    function claim(uint256 amount, uint8 v, bytes32 r, bytes32 s) external {
        bytes32 hash = keccak256(
            abi.encodePacked(msg.sender, amount, nonces[msg.sender], address(this), block.chainid)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
        require(ecrecover(digest, v, r, s) == signer, "bad sig");
        nonces[msg.sender]++;
        payable(msg.sender).transfer(amount);
    }

    receive() external payable {}
}`,
    explain: "A valid signature is valid forever unless the signed message is unique. Include a per-user nonce and consume it, plus the contract address and chain id so the same signature cannot be replayed on another contract or chain. EIP-712 structured signing standardizes this. Also note that `ecrecover` returns `address(0)` for bad signatures, so never compare against an unset signer.",
    hints: [
      "Nothing in the signed data changes between two claims. What could you add that does?",
      "Add `nonces[msg.sender]` into the `abi.encodePacked(...)` that builds the hash.",
      "After verification, increment the nonce so the same signature fails next time.",
      "Bonus for real code: also add `address(this)` and `block.chainid` to the signed data.",
    ],
  },
  {
    id: "3.6", lv: 3, type: "mcq", title: "Run anything", sec: "Arbitrary delegatecall",
    prompt: "What is the worst thing an attacker can do with `execute`?",
    code: String.raw`contract Proxy {
    address public owner;

    constructor() { owner = msg.sender; }

    function execute(address target, bytes calldata data) external {
        (bool ok, ) = target.delegatecall(data);
        require(ok);
    }
}`,
    options: [
      "Nothing, delegatecall runs inside the target contract's own storage.",
      "Run arbitrary code in the Proxy's own storage and balance context, for example overwrite `owner` or selfdestruct it.",
      "Only read the Proxy's storage.",
      "Only drain the target contract.",
    ],
    answer: 1,
    explain: "`delegatecall` executes the target's code with the caller's storage, balance and `msg.sender`. Letting users pick the target means they can write a contract whose code overwrites slot 0 (`owner`) or moves all the ETH. Only delegatecall to addresses you control and trust, as in a proxy with a fixed implementation.",
    hints: [
      "Whose storage does code run against under `delegatecall`?",
      "Think about what a malicious `target` contract's code could write to slot 0.",
      "The attacker picks both the code and the target.",
    ],
  },
  {
    id: "3.7", lv: 3, type: "code", title: "Cheaper loop", sec: null,
    prompt: "Optimize `total()`. Cache the array length in a local variable instead of reading `values.length` from storage on every pass, and increment the loop counter in an `unchecked` block.",
    starter: HEAD + String.raw`contract Summer {
    uint256[] public values;

    function total() external view returns (uint256 sum) {
        for (uint256 i = 0; i < values.length; i++) {
            sum += values[i];
        }
    }
}`,
    solution: HEAD + String.raw`contract Summer {
    uint256[] public values;

    function total() external view returns (uint256 sum) {
        uint256 len = values.length;
        for (uint256 i; i < len; ) {
            sum += values[i];
            unchecked { ++i; }
        }
    }
}`,
    explain: "Each storage read costs gas (an SLOAD), so cache values you use repeatedly. The counter `i` can never overflow because it is bounded by the array length, which makes `unchecked` safe here. Do not apply `unchecked` to arithmetic involving user input. Also note that unbounded loops are a denial-of-service risk on-chain.",
    hints: [
      "Storage reads are expensive. Read `values.length` once.",
      "`uint256 len = values.length;` then compare `i < len`.",
      "Move the increment out of the `for` header and into the loop body.",
      "`unchecked { ++i; }` is safe because `i` is bounded by `len`.",
    ],
  },

  /* ===================== LEVEL 4: EXPERT ===================== */
  {
    id: "4.1", lv: 4, type: "mcq", title: "Frozen auction", sec: "Denial of service",
    prompt: "How can an attacker permanently freeze this auction while they are the highest bidder?",
    code: String.raw`contract Auction {
    address public highestBidder;
    uint256 public highestBid;

    function bid() external payable {
        require(msg.value > highestBid, "too low");
        if (highestBidder != address(0)) {
            payable(highestBidder).transfer(highestBid);
        }
        highestBidder = msg.sender;
        highestBid = msg.value;
    }
}`,
    options: [
      "Bid from a contract whose receive() reverts. Every later bid fails at the refund.",
      "Reenter bid() during the refund.",
      "Bid type(uint256).max to overflow highestBid.",
      "Front-run the next bidder.",
    ],
    answer: 0,
    explain: "The refund to the previous bidder is a push payment inside the same transaction. If that transfer reverts, the whole bid reverts, so nobody can ever outbid the attacker. The fix is the pull-payment pattern: record what each bidder is owed and let them withdraw it themselves.",
    hints: [
      "What happens to a new bid if the refund `transfer` reverts?",
      "Who controls whether the previous bidder's address accepts ETH?",
      "A contract can simply refuse to accept ETH.",
    ],
  },
  {
    id: "4.2", lv: 4, type: "code", title: "Pull, don't push", sec: "Denial of service",
    prompt: "Fix the auction with pull payments. In `bid()`, credit the previous highest bidder in `pendingReturns` instead of sending ETH. Then write `withdrawRefund()` so each user can collect their own refund safely.",
    starter: HEAD + String.raw`contract Auction {
    address public highestBidder;
    uint256 public highestBid;
    mapping(address => uint256) public pendingReturns;

    function bid() external payable {
        require(msg.value > highestBid, "too low");
        // Record the refund for the previous bidder. Do not send ETH here.
        highestBidder = msg.sender;
        highestBid = msg.value;
    }

    // withdrawRefund(): lets callers pull their own refund
}`,
    solution: HEAD + String.raw`contract Auction {
    address public highestBidder;
    uint256 public highestBid;
    mapping(address => uint256) public pendingReturns;

    function bid() external payable {
        require(msg.value > highestBid, "too low");
        pendingReturns[highestBidder] += highestBid;
        highestBidder = msg.sender;
        highestBid = msg.value;
    }

    function withdrawRefund() external {
        uint256 amount = pendingReturns[msg.sender];
        pendingReturns[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "send failed");
    }
}`,
    explain: "Pull payments isolate failures: if one user's address rejects ETH, only their own withdrawal fails, and nobody else is blocked. Notice `withdrawRefund` still follows checks-effects-interactions. For the very first bid, `pendingReturns[address(0)] += 0` is harmless.",
    hints: [
      "In `bid()`, replace the push with bookkeeping: add `highestBid` to the old bidder's `pendingReturns` entry.",
      "Do the bookkeeping before you overwrite `highestBidder`.",
      "`withdrawRefund`: read the amount, zero the mapping entry, then call.",
      "Check the success flag of the call with `require`.",
    ],
  },
  {
    id: "4.3", lv: 4, type: "code", title: "Initialize exactly once", sec: "Unprotected initializer",
    prompt: "This logic contract is meant to sit behind a proxy, so it uses `initialize` instead of a constructor. Write `initialize(address _owner)` so it can run only once. Also lock the implementation itself: its constructor must mark the contract as already initialized, so nobody can take over the bare implementation.",
    starter: HEAD + String.raw`contract Logic {
    address public owner;
    bool private initialized;

    // constructor: lock the implementation itself
    // initialize(address _owner): sets owner, only once

}`,
    solution: HEAD + String.raw`contract Logic {
    address public owner;
    bool private initialized;

    constructor() {
        initialized = true; // lock the implementation itself
    }

    function initialize(address _owner) external {
        require(!initialized, "already initialized");
        initialized = true;
        owner = _owner;
    }
}`,
    explain: "A proxy's constructor never runs in the proxy's own storage, so setup moves to `initialize`. If it can be called twice, or if the bare implementation is left uninitialized, an attacker can claim ownership (and with UUPS, upgrade and selfdestruct the implementation, bricking every proxy). OpenZeppelin's `Initializable` with `_disableInitializers()` in the constructor is the standard fix. Remember: the constructor's `initialized = true` lives in the implementation's storage, not the proxy's, so proxies can still initialize.",
    hints: [
      "Start with a require that fails if `initialized` is already true.",
      "Set `initialized = true` inside `initialize` before you set the owner.",
      "Constructors run on the implementation's own storage, not the proxy's.",
      "Put `initialized = true;` in the constructor so the bare implementation can never be initialized.",
    ],
  },
  {
    id: "4.4", lv: 4, type: "mcq", title: "Slot zero", sec: "Storage collision",
    prompt: "A proxy delegatecalls into the logic contract. A user calls `setOwner(attacker)` through the proxy. What goes wrong?",
    code: String.raw`contract Proxy {
    address public implementation;   // slot 0

    function upgradeTo(address impl) external { /* admin only */ implementation = impl; }

    fallback() external payable {
        // delegatecall to implementation
    }
}

contract LogicV1 {
    address public owner;            // slot 0

    function setOwner(address o) external { owner = o; }
}`,
    options: [
      "Nothing, each contract has its own separate variables.",
      "It overwrites slot 0 of the proxy, which is `implementation`. The attacker now controls where every call is routed.",
      "It reverts because the compilers differ.",
      "It only changes the owner in LogicV1's own storage.",
    ],
    answer: 1,
    explain: "Under delegatecall, the logic's code reads and writes the proxy's storage by slot number, not by variable name. Both contracts use slot 0 for different things, so `owner = o` writes into `implementation`. Standard fixes: store proxy admin and implementation in pseudo-random slots (EIP-1967), and keep upgrade-safe storage layouts across logic versions.",
    hints: [
      "With `delegatecall`, which contract's storage gets written?",
      "Storage is addressed by slot number. Which variable lives in slot 0 of the proxy?",
      "What does the proxy's slot 0 control?",
    ],
  },
  {
    id: "4.5", lv: 4, type: "mcq", title: "Borrowing against a spot price", sec: "Oracle manipulation",
    prompt: "A lending contract values collateral using the reserves of a single AMM pair. How does an attacker with access to a flash loan exploit this?",
    code: String.raw`contract Lender {
    IPair public pair;   // TOKEN / WETH AMM pair

    function price() public view returns (uint256) {
        (uint112 rToken, uint112 rWeth, ) = pair.getReserves();
        return uint256(rWeth) * 1e18 / rToken;
    }

    function borrow(uint256 collateralAmount) external {
        // loan size is computed from price()
    }
}`,
    options: [
      "They swap a huge amount through the pair to move the spot price within one transaction, borrow against the distorted price, swap back and repay the flash loan.",
      "They wait for gas prices to drop.",
      "They reenter borrow() through getReserves().",
      "Nothing, AMM prices cannot be manipulated.",
    ],
    answer: 0,
    explain: "The spot price from reserves can be moved by anyone who has enough capital, and a flash loan provides unlimited capital for one transaction. Use a manipulation-resistant source: a Chainlink feed, or a time-weighted average price over a long enough window, and sanity-check bounds.",
    hints: [
      "Where does the price come from, and who can move it?",
      "A flash loan gives temporary access to enormous capital inside a single transaction.",
      "Move the price, use it, move it back, repay.",
    ],
  },
  {
    id: "4.6", lv: 4, type: "code", title: "Trust, but verify the feed", sec: "Stale oracle data",
    prompt: "Write `price()`. Read `latestRoundData()` from the feed, revert if the answer is not positive, revert if the data is more than one hour old, and return the price as a `uint256`.",
    starter: HEAD + String.raw`interface AggregatorV3Interface {
    function latestRoundData() external view returns (
        uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound
    );
}

contract PriceReader {
    AggregatorV3Interface public immutable feed;

    constructor(AggregatorV3Interface _feed) { feed = _feed; }

    // price(): external view returns (uint256)
    // - revert if the answer is zero or negative
    // - revert if updatedAt is older than 1 hours

}`,
    solution: HEAD + String.raw`interface AggregatorV3Interface {
    function latestRoundData() external view returns (
        uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound
    );
}

contract PriceReader {
    AggregatorV3Interface public immutable feed;

    constructor(AggregatorV3Interface _feed) { feed = _feed; }

    function price() external view returns (uint256) {
        (, int256 answer, , uint256 updatedAt, ) = feed.latestRoundData();
        require(answer > 0, "bad price");
        require(block.timestamp - updatedAt <= 1 hours, "stale price");
        return uint256(answer);
    }
}`,
    explain: "Oracles can fail quietly: a feed can stop updating, return zero or a negative number, or get stuck at a circuit-breaker bound. Always validate freshness and sanity. The heartbeat for each feed differs, so use the right window per asset. Also consider what your protocol does on an L2 when the sequencer is down.",
    hints: [
      "`latestRoundData()` returns five values. You only need `answer` and `updatedAt`.",
      "Destructure with commas to skip the rest: `(, int256 answer, , uint256 updatedAt, ) = ...`",
      "Require `answer > 0`, then require `block.timestamp - updatedAt` is within 1 hours.",
      "`answer` is an `int256`. Cast it with `uint256(answer)` after you have proven it is positive.",
    ],
  },

  /* ===================== LEVEL 5: AUDITOR ===================== */
  {
    id: "5.1", lv: 5, type: "line", title: "The vanishing fee", sec: "Precision loss",
    prompt: "This vault charges a 0.30% deposit fee, but some users pay no fee at all. Click the line with the bug.",
    lines: [
      "contract FeeVault {",
      "    uint256 public constant FEE_BPS = 30;     // 0.30%",
      "    uint256 public constant BPS = 10_000;",
      "    mapping(address => uint256) public shares;",
      "",
      "    function deposit(uint256 amount) external {",
      "        uint256 fee = amount / BPS * FEE_BPS;",
      "        uint256 net = amount - fee;",
      "        shares[msg.sender] += net;",
      "    }",
      "}",
    ],
    answer: 7,
    explain: "Division before multiplication truncates. For any `amount` below 10,000 units, `amount / BPS` is 0, so the fee is 0. For larger amounts the fee is rounded down to a multiple of 30 for each full 10,000. An attacker can split deposits into small chunks and pay nothing. Always multiply first: `amount * FEE_BPS / BPS`. Remember Solidity has no floating point.",
    hints: [
      "The bug is in the fee math, not in the state updates.",
      "Work through `amount = 9_999`. What is `9_999 / 10_000`?",
      "In integer math, order of operations decides how much precision you keep.",
    ],
  },
  {
    id: "5.2", lv: 5, type: "line", title: "A callback you did not expect", sec: "Reentrancy",
    prompt: "Each address may mint only one NFT. An attacker mints several anyway. Click the line that makes this possible.",
    lines: [
      "contract Mint is ERC721 {",
      "    mapping(address => uint256) public minted;",
      "    uint256 public constant LIMIT = 1;",
      "    uint256 public nextId;",
      "",
      "    function mint() external {",
      "        require(minted[msg.sender] < LIMIT, \"limit\");",
      "        _safeMint(msg.sender, nextId++);",
      "        minted[msg.sender] += 1;",
      "    }",
      "}",
    ],
    answer: 8,
    explain: "`_safeMint` calls `onERC721Received` on the recipient if it is a contract, which hands control to the attacker before `minted` is updated. They re-enter `mint()` and the limit check still sees 0. Move the `minted` update above `_safeMint` (checks-effects-interactions) or add `nonReentrant`. Reentrancy is not only about ETH: any hook that calls out counts, including ERC-721 and ERC-1155 receivers and ERC-777 tokens.",
    hints: [
      "The limit check is on line 7. When is the counter actually updated?",
      "Which standard function in this contract calls into the recipient?",
      "Look for an external call that happens before the state update.",
    ],
  },
  {
    id: "5.3", lv: 5, type: "line", title: "One ETH, many credits", sec: "msg.value reuse",
    prompt: "An attacker sends 1 ETH in a single transaction and ends up with 10 ETH of credit. Click the line that is the root cause.",
    lines: [
      "contract Exchange {",
      "    mapping(address => uint256) public credit;",
      "",
      "    function deposit() public payable {",
      "        credit[msg.sender] += msg.value;",
      "    }",
      "",
      "    function multicall(bytes[] calldata calls) external payable {",
      "        for (uint256 i; i < calls.length; i++) {",
      "            (bool ok, ) = address(this).delegatecall(calls[i]);",
      "            require(ok);",
      "        }",
      "    }",
      "}",
    ],
    answer: 10,
    explain: "`delegatecall` keeps the original `msg.value`. If the attacker passes ten encoded `deposit()` calls, each one sees `msg.value == 1 ether`, so they get 10 ETH of credit for 1 ETH paid. This is the same class of bug that hit real protocols using batched calls. Fixes: make multicall non-payable, track the total value used, or do not read `msg.value` in functions reachable via delegatecall.",
    hints: [
      "`deposit()` itself looks fine alone. What changes when it is called many times in one transaction?",
      "What does `msg.value` equal inside a delegatecall?",
      "Look at the line in the loop that executes the calls.",
    ],
  },
  {
    id: "5.4", lv: 5, type: "mcq", title: "Accounting drift", sec: "Fee-on-transfer tokens",
    prompt: "This vault supports arbitrary ERC-20 tokens. A token charges a 2% fee on every transfer. A user deposits 100 tokens. What is the problem?",
    code: String.raw`function deposit(uint256 amount) external {
    token.transferFrom(msg.sender, address(this), amount);
    balances[msg.sender] += amount;
}`,
    options: [
      "The vault receives 98 but credits 100. It becomes insolvent and the last withdrawers cannot be paid.",
      "It is vulnerable to reentrancy.",
      "balances can overflow.",
      "Nothing is wrong. The amount is exactly what the user sent.",
    ],
    answer: 0,
    explain: "The amount requested is not the amount received for fee-on-transfer (and rebasing) tokens. Credit the actual balance delta: measure `balanceOf(address(this))` before and after. Also check the return value or use SafeERC20.",
    hints: [
      "Compare what the vault actually receives with what it writes in `balances`.",
      "Who ends up unable to withdraw when the books say more than the vault holds?",
      "How could the vault measure what it really received?",
    ],
  },
  {
    id: "5.5", lv: 5, type: "code", title: "Credit what arrived", sec: "Fee-on-transfer tokens",
    prompt: "Fix `deposit` from the last question. Credit the amount the vault actually received (measure its token balance before and after the transfer), and check that `transferFrom` succeeded.",
    starter: HEAD + String.raw`interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract Vault {
    IERC20 public immutable token;
    mapping(address => uint256) public balances;

    constructor(IERC20 _token) { token = _token; }

    function deposit(uint256 amount) external {
        token.transferFrom(msg.sender, address(this), amount);
        balances[msg.sender] += amount;
    }
}`,
    solution: HEAD + String.raw`interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract Vault {
    IERC20 public immutable token;
    mapping(address => uint256) public balances;

    constructor(IERC20 _token) { token = _token; }

    function deposit(uint256 amount) external {
        uint256 beforeBal = token.balanceOf(address(this));
        require(token.transferFrom(msg.sender, address(this), amount), "transfer failed");
        uint256 received = token.balanceOf(address(this)) - beforeBal;
        balances[msg.sender] += received;
    }
}`,
    explain: "Measure, do not trust. The balance delta is the only number that reflects reality. If you want to be strict, you can also reject tokens where `received != amount`. Beware that balance-delta accounting can itself be gamed by tokens with callbacks, so add `nonReentrant` for those.",
    hints: [
      "You need two reads of `token.balanceOf(address(this))`. One before, one after.",
      "`received = balanceAfter - balanceBefore`",
      "Credit `received`, not `amount`.",
      "Wrap `transferFrom` in `require(...)` to catch a false return.",
    ],
  },
  {
    id: "5.6", lv: 5, type: "code", title: "Write the exploit", sec: "Reentrancy",
    prompt: "Auditors prove bugs with a proof of concept. Complete the `Attacker` for the vulnerable Bank shown above. `attack()` is payable: it deposits `msg.value` and then calls `withdraw()`. `receive()` re-enters `withdraw()` while the bank still holds at least that much.",
    ref: String.raw`// The vulnerable target (the call happens before the balance is zeroed)
contract Bank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw() external {
        uint256 bal = balances[msg.sender];
        require(bal > 0, "nothing to withdraw");
        (bool ok, ) = msg.sender.call{value: bal}("");
        require(ok, "send failed");
        balances[msg.sender] = 0;
    }
}`,
    starter: HEAD + String.raw`interface IBank {
    function deposit() external payable;
    function withdraw() external;
}

contract Attacker {
    IBank public immutable bank;

    constructor(IBank _bank) { bank = _bank; }

    // attack(): payable. Deposit msg.value, then call withdraw() to start the loop.
    // receive(): re-enter bank.withdraw while the bank still has funds.

}`,
    solution: HEAD + String.raw`interface IBank {
    function deposit() external payable;
    function withdraw() external;
}

contract Attacker {
    IBank public immutable bank;

    constructor(IBank _bank) { bank = _bank; }

    function attack() external payable {
        bank.deposit{value: msg.value}();
        bank.withdraw();
    }

    receive() external payable {
        if (address(bank).balance >= msg.value) {
            bank.withdraw();
        }
    }
}`,
    explain: "Each time the bank sends ETH, the attacker's `receive()` runs and calls withdraw again, while `balances[attacker]` still shows the original deposit. (Zeroing the balance, rather than subtracting, is what makes this pattern exploitable under 0.8: a `-=` after the call would underflow while the recursion unwinds and revert the whole attack. Never rely on that accident.) The balance check stops the loop so the final call does not revert. In a real report you would write this as a Foundry test that forks the contract, runs the attack and asserts the attacker's profit.",
    hints: [
      "The attack starts from `attack()`. You need ETH in the bank under the attacker's name first.",
      "`bank.deposit{value: msg.value}();` then `bank.withdraw();`",
      "The bank sends ETH, which triggers your `receive()`. That is where you call withdraw again.",
      "Guard the re-entry with `if (address(bank).balance >= msg.value)` so the last call does not revert and undo everything.",
    ],
  },
  {
    id: "5.7", lv: 5, type: "mcq", title: "The first depositor", sec: "Vault inflation",
    prompt: "A fresh share vault mints `shares = assets * totalShares / totalAssets` (and 1:1 when empty). The attacker deposits 1 wei and gets 1 share. They then send 10,000e18 tokens directly to the vault. A victim deposits 9,999e18. What happens?",
    options: [
      "The victim gets 0 shares because of rounding down, and the attacker's single share now owns all the assets, including the victim's deposit.",
      "The victim gets 9,999e18 shares.",
      "The victim's deposit always reverts.",
      "The victim gets 1 share, the same as the attacker.",
    ],
    answer: 0,
    explain: "After the donation, totalAssets is 10,000e18 + 1 and totalShares is 1. The victim's shares = 9,999e18 * 1 / (10,000e18 + 1) = 0 after rounding down, but the vault keeps their tokens. The attacker redeems their one share for everything. Defenses: virtual shares/assets offset (as in OpenZeppelin ERC-4626), minting dead shares at deployment, and reverting when a deposit would mint zero shares.",
    hints: [
      "Compute the victim's shares with the formula. Which values go in the numerator and denominator?",
      "Integer division rounds down. Is 9,999e18 / (10,000e18 + 1) at least 1?",
      "Who owns the vault's assets if the victim holds no shares?",
    ],
  },
  {
    id: "5.8", lv: 5, type: "mcq", title: "Prove it can't break", sec: "Invariant testing",
    prompt: "You want evidence that no sequence of deposits, withdrawals and transfers can ever leave the vault holding fewer assets than the sum of all user balances. What fits best?",
    options: [
      "A single unit test of the happy path.",
      "Stateful invariant fuzzing (Foundry invariant tests or Echidna) that asserts the accounting invariant after random call sequences.",
      "Running a linter such as solhint.",
      "Raising the optimizer runs.",
    ],
    answer: 1,
    explain: "Invariants are properties that must always hold, like 'assets >= sum of balances'. Stateful fuzzers generate long random sequences of calls and check the property after each step, which finds multi-step bugs that hand-written tests miss. Pair it with static analysis (Slither) and manual review: no single technique finds everything.",
    hints: [
      "The property must hold after any sequence of calls, not just one scenario.",
      "Which testing style generates many random call sequences?",
      "Look for 'invariant' or 'stateful' in the options.",
    ],
  },
];

/* ---------- playbook: names match `sec` above ---------- */
const PLAYBOOK = [
  { name: "Missing access control", what: "A sensitive function is callable by anyone, or the check can be bypassed by changing the thing it checks.", fix: "Guard every state-changing function with a modifier or explicit check. Prefer OpenZeppelin Ownable2Step or AccessControl." },
  { name: "Integer overflow", what: "Arithmetic wraps around. Checked by default since 0.8, but still possible in unchecked blocks, casts and old code.", fix: "Use 0.8+, keep unchecked blocks tiny and provably safe, and validate downcasts (SafeCast)." },
  { name: "Reentrancy", what: "An external call (ETH, token hook, NFT receiver) lets the callee call back before your state is updated. Includes cross-function and read-only variants.", fix: "Checks-effects-interactions, plus nonReentrant on every entry point that shares state." },
  { name: "tx.origin phishing", what: "Authorizing with tx.origin lets a malicious contract act on behalf of anyone who calls it.", fix: "Authorize with msg.sender. Use tx.origin only to detect that a caller is an EOA, if at all." },
  { name: "Unchecked return value", what: "send, call, and some ERC-20 transfers report failure through a return value rather than a revert.", fix: "Check the boolean, or use SafeERC20 and OpenZeppelin Address helpers." },
  { name: "Weak randomness", what: "block.timestamp, prevrandao, blockhash and similar are public or influenceable, so outcomes can be predicted or biased.", fix: "Chainlink VRF, or commit-reveal. Never derive value-bearing randomness on chain alone." },
  { name: "Signature replay", what: "A signature without a unique context can be reused: repeatedly, on another contract, or on another chain.", fix: "Sign an EIP-712 digest containing a nonce, deadline, contract address and chain id. Reject address(0) from ecrecover." },
  { name: "Arbitrary delegatecall", what: "Running attacker-chosen code in your contract's storage and balance context.", fix: "Delegatecall only to fixed, trusted implementations. Never to user-supplied addresses." },
  { name: "Denial of service", what: "One failing recipient, an unbounded loop, or a griefing balance blocks everyone else.", fix: "Pull payments, bounded loops, and never let one user's failure revert another user's action." },
  { name: "Unprotected initializer", what: "Proxy logic that can be initialized by anyone or more than once, including the bare implementation.", fix: "Use an initializer guard and _disableInitializers() in the implementation constructor." },
  { name: "Storage collision", what: "Proxy and logic use the same slot for different variables, or an upgrade reorders storage.", fix: "EIP-1967 slots for proxy admin data. Append-only layouts and storage gaps. Check with OpenZeppelin upgrade tooling." },
  { name: "Oracle manipulation", what: "Using an easily moved spot price (such as AMM reserves) as a source of truth, often via a flash loan.", fix: "Chainlink or long-window TWAPs, plus sanity bounds and circuit breakers." },
  { name: "Stale oracle data", what: "A feed that stopped updating or returned zero or negative values is still read as valid.", fix: "Check updatedAt against the feed heartbeat, require answer > 0, and handle the L2 sequencer-down case." },
  { name: "Precision loss", what: "Integer division truncates. Dividing before multiplying, or small amounts, can round fees and shares to zero.", fix: "Multiply before dividing, use higher precision scalars, and decide the rounding direction deliberately (against the user, for the protocol)." },
  { name: "msg.value reuse", what: "In batched or delegatecalled functions, msg.value is the same for every sub-call, so one payment is counted many times.", fix: "Do not read msg.value in functions reachable via multicall, or account for total value spent." },
  { name: "Fee-on-transfer tokens", what: "Some tokens deliver less than the amount sent (fees, rebasing), so books and balances diverge.", fix: "Credit the balance delta, or explicitly whitelist tokens you have reviewed." },
  { name: "Vault inflation", what: "The first depositor manipulates the share price by donating assets so later deposits round to zero shares.", fix: "Virtual shares and assets offset, dead shares, and revert on zero-share mints." },
  { name: "Invariant testing", what: "A technique rather than a bug: state the properties that must always hold and let a fuzzer attack them.", fix: "Write invariants for solvency, conservation of value and access rules. Run Foundry invariant tests or Echidna in CI." },
];

if (typeof module !== "undefined") {
  module.exports = { CHALLENGES, PLAYBOOK, LEVELS, runChecks, normalize, balanced, REVEAL_AFTER };
}
