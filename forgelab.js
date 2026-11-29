/* Forge Lab: run Foundry tests in the browser. The compiler and EVM run in a Web Worker (forge-worker.js).
   This file holds the lesson data (bug versions to catch, new lessons), the grading flow and the UI pieces. */
const FL_MARK = "// ---- your code starts here ----";
const FL_HEAD = "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\n\n";

/* Buggy versions of the contract under test. A lesson is solved only when your tests pass on the real
   contract AND fail on every one of these. `f` is replaced by `r` in the contract code. */
const FMUT = {
  "1.10": [
    { n: "increment adds 2 instead of 1", d: "A single increment() must give exactly 1.", f: "count += 1;", r: "count += 2;" },
    { n: "increment overwrites instead of adding", d: "Calling increment() twice must give 2. This bug gives 1.", f: "count += 1;", r: "count = 1;" },
  ],
  "2.10": [
    { n: "Anyone can call setFee", d: "A stranger must be rejected with NotOwner.", f: "if (msg.sender != owner) revert NotOwner();", r: "" },
    { n: "The owner check is backwards", d: "The owner must be allowed to call setFee.", f: "msg.sender != owner", r: "msg.sender == owner" },
  ],
  "2.11": [
    { n: "release() works before the unlock time", d: "Calling release() right away must revert with TooEarly.", f: "if (block.timestamp < releaseTime) revert TooEarly();", r: "" },
    { n: "The event reports the wrong amount", d: "Check the event data too: expectEmit needs its last flag set to true.", f: "emit Released(payee, amount);", r: "emit Released(payee, amount - 1);" },
    { n: "Only half of the money is sent", d: "After release() the payee must hold the full 1 ether.", f: "payee.call{value: amount}", r: "payee.call{value: amount / 2}" },
  ],
  "3.13": [
    { n: "deposit records one wei less than it received", d: "After the deposit, the bank's record must equal the amount.", f: "balances[msg.sender] += msg.value;", r: "balances[msg.sender] += msg.value - 1;" },
    { n: "withdraw only clears half of the record", d: "After withdrawing everything, the record must be exactly 0.", f: "balances[msg.sender] -= amount;", r: "balances[msg.sender] -= amount / 2;" },
  ],
  "3.14": [
    { n: "The allowance is never checked or lowered", d: "After bob spends 60 of 100, the allowance must be 40.", f: "allowance[from][msg.sender] -= value;", r: "" },
    { n: "The recipient receives one extra token", d: "After moving 60 tokens, bob must hold exactly 60.", f: "balanceOf[to] += value;", r: "balanceOf[to] += value + 1;" },
  ],
  "4.12": [
    { n: "deposit() records one wei more than it received", d: "The pool must always hold at least what it has recorded. This bug breaks that with no ETH at all.", f: "totalDeposits += msg.value;", r: "totalDeposits += msg.value + 1;" },
  ],
  "4.13": [
    { n: "The pool loses one wei on every deposit", d: "The handler must really deposit, so the pool total can be compared with the ghost total.", f: "totalDeposits += msg.value;", r: "totalDeposits += msg.value - 1;" },
    { n: "The pool ignores deposits above 50 ether", d: "Bound the amount up to 100 ether so large deposits are tried too.", f: "totalDeposits += msg.value;", r: "if (msg.value <= 50 ether) totalDeposits += msg.value;" },
  ],
  "5.14": [
    { n: "The bank is fixed (balance zeroed before the send)", d: "After the fix the exploit stops working, so your exploit test must now FAIL. That is what makes it a regression test.",
      f: "        (bool ok, ) = msg.sender.call{value: bal}(\"\");\n        require(ok, \"send failed\");\n        balances[msg.sender] = 0;",
      r: "        balances[msg.sender] = 0;\n        (bool ok, ) = msg.sender.call{value: bal}(\"\");\n        require(ok, \"send failed\");" },
  ],
};

/* ---------------------------------------------------------------- new test-writing lessons */
const FLESSONS = [
  {
    id: "1.11", lv: 1, type: "code", foundry: true, sec: null, title: "Test the happy path and the revert",
    prompt: "Write tests for `Calculator`. One test proves `add(2, 3)` is 5. One proves `div(10, 2)` is 5. One proves `div(1, 0)` reverts with the `DivideByZero` error. Your tests also have to catch three buggy versions of the contract.",
    concept: "A good test fails when the code is wrong. Pick inputs that make wrong code give a different answer: `add(2, 2)` is 4 and so is `2 * 2`, so that input would not notice if `add` multiplied. To test a revert, call `vm.expectRevert(...)` right before the call, and name the exact error so a different revert is not accepted.",
    steps: ["`setUp()` creates `calc = new Calculator();`.", "`test_Add`: `assertEq(calc.add(2, 3), 5);`.", "`test_Div`: `assertEq(calc.div(10, 2), 5);`.", "`test_RevertWhen_DivideByZero`: `vm.expectRevert(Calculator.DivideByZero.selector);` then `calc.div(1, 0);`."],
    starter: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Calculator {\n    error DivideByZero();\n\n    function add(uint256 a, uint256 b) external pure returns (uint256) {\n        return a + b;\n    }\n\n    function div(uint256 a, uint256 b) external pure returns (uint256) {\n        if (b == 0) revert DivideByZero();\n        return a / b;\n    }\n}\n\n' + FL_MARK + '\ncontract CalculatorTest is Test {\n    Calculator calc;\n\n    // setUp(): create the calculator\n    // test_Add(): add(2, 3) is 5\n    // test_Div(): div(10, 2) is 5\n    // test_RevertWhen_DivideByZero(): div(1, 0) reverts with DivideByZero\n\n}',
    solution: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Calculator {\n    error DivideByZero();\n\n    function add(uint256 a, uint256 b) external pure returns (uint256) {\n        return a + b;\n    }\n\n    function div(uint256 a, uint256 b) external pure returns (uint256) {\n        if (b == 0) revert DivideByZero();\n        return a / b;\n    }\n}\n\n' + FL_MARK + '\ncontract CalculatorTest is Test {\n    Calculator calc;\n\n    function setUp() public {\n        calc = new Calculator();\n    }\n\n    function test_Add() public view {\n        assertEq(calc.add(2, 3), 5);\n    }\n\n    function test_Div() public view {\n        assertEq(calc.div(10, 2), 5);\n    }\n\n    function test_RevertWhen_DivideByZero() public {\n        vm.expectRevert(Calculator.DivideByZero.selector);\n        calc.div(1, 0);\n    }\n}',
    explain: "Each test checks one behavior. The inputs 2 and 3 were chosen on purpose: a buggy `add` that multiplies would give 6, not 5. Naming the exact error in `expectRevert` matters too: without a selector, a different revert would also pass.",
    why: ["A test that cannot fail is worthless. After you write one, ask: what bug would this miss?", "`vm.expectRevert` only watches the very next call. Put it directly before the call that should revert.", "The second bug removes the zero check. Division by zero then reverts with a panic, not `DivideByZero`, so only a test that names the error notices."],
    best: ["Choose inputs where wrong code gives a different answer.", "Name the exact error in `expectRevert`.", "Mark tests that only read state as `view`."],
    hints: ["Use `Calculator.DivideByZero.selector` to name the error.", "`vm.expectRevert(...)` goes on the line right before `calc.div(1, 0)`.", "If a bug survives, change the numbers you test with."],
    mut: [
      { n: "add multiplies instead of adding", d: "Use numbers where adding and multiplying differ, like 2 and 3.", f: "return a + b;", r: "return a * b;" },
      { n: "div returns the remainder", d: "div(10, 2) must be 5. A remainder would give 0.", f: "return a / b;", r: "return a % b;" },
      { n: "div no longer checks for zero", d: "Dividing by zero must revert with DivideByZero, not a panic. Name the error in expectRevert.", f: "if (b == 0) revert DivideByZero();", r: "" },
    ],
  },
  {
    id: "2.12", lv: 2, type: "code", foundry: true, sec: null, title: "Test who can withdraw",
    prompt: "Test `TipJar`. Alice tips 1 ether and `tips` must show it. A stranger who calls `withdraw()` must revert with `NotOwner`. The owner (this test contract) withdraws and ends up with the ETH. Your tests must also catch three buggy versions.",
    concept: "One test contract can play many people. `makeAddr(\"alice\")` creates a named address, `vm.deal(alice, 10 ether)` gives it ETH, and `vm.prank(alice)` makes only the next call come from alice. The test contract itself is the owner here, because it deployed the jar. To receive ETH it needs `receive() external payable {}`.",
    steps: ["Add `receive() external payable {}` so this test contract can be paid.", "`setUp()`: deploy the jar, create `alice`, and give her ether with `vm.deal`.", "`test_TipIsRecorded`: prank alice, send `jar.tip{value: 1 ether}()`, check `jar.tips()` is 1 ether.", "`test_RevertWhen_StrangerWithdraws`: prank alice, expect `NotOwner`, call `withdraw()`.", "`test_OwnerWithdraws`: alice tips first, then the owner withdraws. Check the jar holds 0 and this contract received the 1 ether."],
    starter: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract TipJar {\n    address public immutable owner;\n    uint256 public tips;\n    error NotOwner();\n\n    constructor() {\n        owner = msg.sender;\n    }\n\n    function tip() external payable {\n        tips += msg.value;\n    }\n\n    function withdraw() external {\n        if (msg.sender != owner) revert NotOwner();\n        uint256 amount = address(this).balance;\n        (bool ok, ) = owner.call{value: amount}("");\n        require(ok, "send failed");\n    }\n}\n\n' + FL_MARK + '\ncontract TipJarTest is Test {\n    TipJar jar;\n    address alice = makeAddr("alice");\n\n    // receive(): lets this contract (the owner) get paid\n    // setUp(): deploy the jar, give alice 10 ether\n    // test_TipIsRecorded(): alice tips 1 ether, tips() shows it\n    // test_RevertWhen_StrangerWithdraws(): alice cannot withdraw\n    // test_OwnerWithdraws(): after a tip, the owner empties the jar\n\n}',
    solution: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract TipJar {\n    address public immutable owner;\n    uint256 public tips;\n    error NotOwner();\n\n    constructor() {\n        owner = msg.sender;\n    }\n\n    function tip() external payable {\n        tips += msg.value;\n    }\n\n    function withdraw() external {\n        if (msg.sender != owner) revert NotOwner();\n        uint256 amount = address(this).balance;\n        (bool ok, ) = owner.call{value: amount}("");\n        require(ok, "send failed");\n    }\n}\n\n' + FL_MARK + '\ncontract TipJarTest is Test {\n    TipJar jar;\n    address alice = makeAddr("alice");\n\n    receive() external payable {}\n\n    function setUp() public {\n        jar = new TipJar();\n        vm.deal(alice, 10 ether);\n    }\n\n    function test_TipIsRecorded() public {\n        vm.prank(alice);\n        jar.tip{value: 1 ether}();\n        assertEq(jar.tips(), 1 ether);\n    }\n\n    function test_RevertWhen_StrangerWithdraws() public {\n        vm.prank(alice);\n        vm.expectRevert(TipJar.NotOwner.selector);\n        jar.withdraw();\n    }\n\n    function test_OwnerWithdraws() public {\n        vm.prank(alice);\n        jar.tip{value: 1 ether}();\n\n        uint256 before = address(this).balance;\n        jar.withdraw();\n\n        assertEq(address(jar).balance, 0);\n        assertEq(address(this).balance, before + 1 ether);\n    }\n}',
    explain: "Three people-shaped tests: a visitor tips, a stranger is refused, the owner is paid. Measuring the owner's balance before and after proves the money really moved, not just that nothing reverted.",
    why: ["`vm.prank` affects one call. If you need alice for several calls in a row, use `vm.startPrank(alice)` and `vm.stopPrank()`.", "The owner is `address(this)`, so the test contract needs `receive()`. Without it the final `call` fails and `withdraw` reverts with `send failed`.", "Compare balances before and after. A test that only calls `withdraw()` and does not look at the ETH would miss a bug that sends too little."],
    best: ["Name your actors with `makeAddr`.", "Test the refusal and the success of every permission.", "Check balances before and after a payout."],
    hints: ["`vm.deal(alice, 10 ether)` goes in `setUp`.", "To send ETH with a call: `jar.tip{value: 1 ether}();`.", "Read `address(this).balance` before the withdraw and compare after."],
    mut: [
      { n: "tip records 1 wei no matter what was sent", d: "tips() must equal the ETH that was sent (1 ether).", f: "tips += msg.value;", r: "tips += 1;" },
      { n: "Anyone can withdraw", d: "A stranger must revert with NotOwner.", f: "if (msg.sender != owner) revert NotOwner();", r: "" },
      { n: "withdraw leaves 1 wei behind", d: "After withdraw the jar must hold exactly 0.", f: "uint256 amount = address(this).balance;", r: "uint256 amount = address(this).balance - 1;" },
    ],
  },
  {
    id: "3.15", lv: 3, type: "code", foundry: true, sec: null, title: "Fuzz the boundary",
    prompt: "`Shop.discounted(price, percent)` takes a percentage off a price and reverts with `BadPercent` above 100. Write: a fuzz test that the result never exceeds the price (bound `percent` to 0..100 and `price` to at most 1e30), a fuzz test that any `percent` above 100 reverts, and a unit test that 100 percent makes it free. Your tests must catch four buggy versions.",
    concept: "Random inputs rarely land exactly on a boundary like 100, so fuzz tests need help. `bound(x, min, max)` maps any random number into a range and tries the edge values often. `vm.expectRevert` inside a fuzz test checks the revert for every random input. Always test the exact edges (0, 100, 101) with plain unit tests too.",
    steps: ["`testFuzz_NeverMoreThanPrice(uint256 price, uint256 percent)`: `price = bound(price, 0, 1e30);` `percent = bound(percent, 0, 100);` then `assertLe(shop.discounted(price, percent), price);`.", "`testFuzz_RevertWhen_PercentTooHigh(uint256 price, uint256 percent)`: bound `percent` to 101 or more, `expectRevert(Shop.BadPercent.selector)`, then call.", "`test_HundredPercentIsFree`: `assertEq(shop.discounted(1000, 100), 0);`.", "Do not forget `setUp()`."],
    starter: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Shop {\n    error BadPercent();\n\n    function discounted(uint256 price, uint256 percent) external pure returns (uint256) {\n        if (percent > 100) revert BadPercent();\n        return price - (price * percent) / 100;\n    }\n}\n\n' + FL_MARK + '\ncontract ShopTest is Test {\n    Shop shop;\n\n    // setUp(): create the shop\n    // testFuzz_NeverMoreThanPrice(uint256 price, uint256 percent): bound both, result <= price\n    // testFuzz_RevertWhen_PercentTooHigh(uint256 price, uint256 percent): percent above 100 reverts\n    // test_HundredPercentIsFree(): discounted(1000, 100) is 0\n\n}',
    solution: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Shop {\n    error BadPercent();\n\n    function discounted(uint256 price, uint256 percent) external pure returns (uint256) {\n        if (percent > 100) revert BadPercent();\n        return price - (price * percent) / 100;\n    }\n}\n\n' + FL_MARK + '\ncontract ShopTest is Test {\n    Shop shop;\n\n    function setUp() public {\n        shop = new Shop();\n    }\n\n    function testFuzz_NeverMoreThanPrice(uint256 price, uint256 percent) public view {\n        price = bound(price, 0, 1e30);\n        percent = bound(percent, 0, 100);\n        assertLe(shop.discounted(price, percent), price);\n    }\n\n    function testFuzz_RevertWhen_PercentTooHigh(uint256 price, uint256 percent) public {\n        price = bound(price, 0, 1e30);\n        percent = bound(percent, 101, type(uint256).max);\n        vm.expectRevert(Shop.BadPercent.selector);\n        shop.discounted(price, percent);\n    }\n\n    function test_HundredPercentIsFree() public view {\n        assertEq(shop.discounted(1000, 100), 0);\n    }\n}',
    explain: "Two fuzz tests cover the ranges, and one unit test pins the edge. `bound` keeps random inputs legal (price small enough not to overflow, percent in range) so a failure always means a real bug.",
    why: ["Without `bound`, random `percent` is almost always above 100 and the first test would just revert every time. Shaping the input is half the skill.", "A boundary bug like `>= 100` instead of `> 100` is easy to miss with random values, so the unit test at exactly 100 matters.", "`bound(percent, 101, type(uint256).max)` tries 101 itself often, which catches a check that is off by one on the other side."],
    best: ["Use `bound` instead of `vm.assume` when you can: it wastes no runs.", "Add a unit test for each exact edge.", "Keep a fuzz test to one property."],
    hints: ["`bound(percent, 0, 100)` returns a number in that range.", "`type(uint256).max` is the largest number.", "Mark tests that do not revert and only read as `view`."],
    mut: [
      { n: "100 percent is rejected", d: "100 percent is allowed and must give 0. Test the exact edge.", f: "if (percent > 100) revert BadPercent();", r: "if (percent >= 100) revert BadPercent();" },
      { n: "The check allows 101 percent", d: "101 must revert. Make your revert fuzz test try values right above 100.", f: "if (percent > 100) revert BadPercent();", r: "if (percent > 101) revert BadPercent();" },
      { n: "The discount is added instead of subtracted", d: "The result must never be more than the price.", f: "return price - (price * percent) / 100;", r: "return price + (price * percent) / 100;" },
      { n: "The discount is ten times too big", d: "A discount can never make the result negative or larger than the price.", f: "(price * percent) / 100", r: "(price * percent) / 10" },
    ],
  },
  {
    id: "4.14", lv: 4, type: "code", foundry: true, sec: "Oracle manipulation", title: "Mock the oracle and warp time",
    prompt: "`Lender.maxBorrow(collateral)` reads a price from an oracle: `collateral * price / 2`. It reverts with `StalePrice` if the price is more than 1 hour old, and with `BadPrice` if the price is 0 or negative. Use `vm.mockCall` to control the oracle and `vm.warp` to move time. Test: a fresh price works, a price exactly 1 hour old still works, 1 hour and 1 second old is stale, and a price of 0 is bad. Your tests must catch four buggy versions.",
    concept: "A real oracle is out of your hands, so tests replace it. `vm.mockCall(address, calldata, returnData)` makes any call to that address with that calldata return what you choose, even if no contract exists there. Combine it with `vm.warp` to test freshness rules exactly at the boundary, where off-by-one bugs live.",
    steps: ["Create `oracle = makeAddr(\"oracle\")` and `lender = new Lender(IOracle(oracle));` in `setUp()`.", "Write a helper `_mock(int256 price, uint256 updatedAt)` that calls `vm.mockCall(oracle, abi.encodeWithSelector(IOracle.latest.selector), abi.encode(price, updatedAt));`.", "Fresh price 4 with `updatedAt = block.timestamp`: `maxBorrow(10)` is 20.", "Warp `1 hours` forward: still fine. Warp one more second: `expectRevert(Lender.StalePrice.selector)`.", "Price 0: `expectRevert(Lender.BadPrice.selector)`."],
    starter: FL_HEAD + 'import "forge-std/Test.sol";\n\ninterface IOracle {\n    function latest() external view returns (int256 price, uint256 updatedAt);\n}\n\ncontract Lender {\n    IOracle public immutable oracle;\n    error StalePrice();\n    error BadPrice();\n\n    constructor(IOracle _oracle) {\n        oracle = _oracle;\n    }\n\n    function maxBorrow(uint256 collateral) external view returns (uint256) {\n        (int256 price, uint256 updatedAt) = oracle.latest();\n        if (block.timestamp - updatedAt > 1 hours) revert StalePrice();\n        if (price <= 0) revert BadPrice();\n        return (collateral * uint256(price)) / 2;\n    }\n}\n\n' + FL_MARK + '\ncontract LenderTest is Test {\n    address oracle = makeAddr("oracle");\n    Lender lender;\n\n    // setUp(): deploy the lender with the oracle address\n    // _mock(price, updatedAt): a helper that mocks oracle.latest()\n    // test_FreshPrice(): price 4, fresh, maxBorrow(10) is 20\n    // test_ExactlyOneHourOldIsFine(): still works at exactly 1 hour\n    // test_RevertWhen_Stale(): 1 hour and 1 second old reverts\n    // test_RevertWhen_PriceIsZero(): price 0 reverts with BadPrice\n\n}',
    solution: FL_HEAD + 'import "forge-std/Test.sol";\n\ninterface IOracle {\n    function latest() external view returns (int256 price, uint256 updatedAt);\n}\n\ncontract Lender {\n    IOracle public immutable oracle;\n    error StalePrice();\n    error BadPrice();\n\n    constructor(IOracle _oracle) {\n        oracle = _oracle;\n    }\n\n    function maxBorrow(uint256 collateral) external view returns (uint256) {\n        (int256 price, uint256 updatedAt) = oracle.latest();\n        if (block.timestamp - updatedAt > 1 hours) revert StalePrice();\n        if (price <= 0) revert BadPrice();\n        return (collateral * uint256(price)) / 2;\n    }\n}\n\n' + FL_MARK + '\ncontract LenderTest is Test {\n    address oracle = makeAddr("oracle");\n    Lender lender;\n\n    function setUp() public {\n        lender = new Lender(IOracle(oracle));\n    }\n\n    function _mock(int256 price, uint256 updatedAt) internal {\n        vm.mockCall(oracle, abi.encodeWithSelector(IOracle.latest.selector), abi.encode(price, updatedAt));\n    }\n\n    function test_FreshPrice() public {\n        _mock(4, block.timestamp);\n        assertEq(lender.maxBorrow(10), 20);\n    }\n\n    function test_ExactlyOneHourOldIsFine() public {\n        _mock(4, block.timestamp);\n        vm.warp(block.timestamp + 1 hours);\n        assertEq(lender.maxBorrow(10), 20);\n    }\n\n    function test_RevertWhen_Stale() public {\n        _mock(4, block.timestamp);\n        vm.warp(block.timestamp + 1 hours + 1);\n        vm.expectRevert(Lender.StalePrice.selector);\n        lender.maxBorrow(10);\n    }\n\n    function test_RevertWhen_PriceIsZero() public {\n        _mock(0, block.timestamp);\n        vm.expectRevert(Lender.BadPrice.selector);\n        lender.maxBorrow(10);\n    }\n}',
    explain: "The oracle never exists as a contract. `mockCall` answers for it, and `warp` moves the clock. Testing at exactly 1 hour and at 1 hour plus 1 second pins the boundary, which is where `>` versus `>=` bugs hide.",
    why: ["Read the mock carefully: `abi.encode(price, updatedAt)` must match the real return types, `int256` and `uint256`. Passing a bare `4` encodes a `uint256`, which still decodes here, but it hides sign bugs.", "Stale and bad price rules are classic oracle audit findings. A missing staleness check lets old prices drain a lender.", "Set `updatedAt = block.timestamp` before warping, so the age is exactly the warp amount."],
    best: ["Mock external dependencies so every branch is reachable.", "Test both sides of every time or number boundary.", "Match the mocked return types to the real interface."],
    hints: ["`address oracle` has no code. `vm.mockCall` works anyway.", "`abi.encodeWithSelector(IOracle.latest.selector)` is the calldata to match.", "`vm.warp(block.timestamp + 1 hours)` moves time forward."],
    mut: [
      { n: "The staleness check is gone", d: "Prices older than 1 hour must revert with StalePrice.", f: "if (block.timestamp - updatedAt > 1 hours) revert StalePrice();", r: "" },
      { n: "A price exactly 1 hour old is rejected", d: "Exactly 1 hour old is still fine. Test the boundary.", f: "> 1 hours", r: ">= 1 hours" },
      { n: "A price of zero is accepted", d: "Zero is a bad price. Test it, not just negative numbers.", f: "if (price <= 0) revert BadPrice();", r: "if (price < 0) revert BadPrice();" },
      { n: "The borrow limit is a third, not a half", d: "Check the exact number maxBorrow returns.", f: "/ 2;", r: "/ 3;" },
    ],
  },
  {
    id: "4.15", lv: 4, type: "code", foundry: true, sec: null, title: "Invariant: supply equals balances",
    prompt: "`Token` has `mint` and `transfer`. The handler below calls them randomly with three actors and can add up every balance with `sumBalances()`. Write the test contract: `setUp` deploys the token and the handler and registers the handler with `targetContract`. Then write `invariant_SupplyEqualsBalances`: the token's `totalSupply()` must equal `handler.sumBalances()`. Your invariant must catch three buggy tokens.",
    concept: "An invariant is a rule that must hold after any sequence of calls. The fuzzer picks random functions and arguments from the handler, then checks your rule after every call. A handler that keeps the calls valid (known actors, amounts that fit) makes the run useful. Ghost values and sums, like `sumBalances()`, give you something to compare the contract against.",
    steps: ["Declare `Token token;` and `TokenHandler handler;`.", "`setUp()`: `token = new Token();` `handler = new TokenHandler(token);` `targetContract(address(handler));`.", "`invariant_SupplyEqualsBalances() public view`: `assertEq(token.totalSupply(), handler.sumBalances());`."],
    starter: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Token {\n    mapping(address => uint256) public balanceOf;\n    uint256 public totalSupply;\n\n    function mint(address to, uint256 amount) external {\n        balanceOf[to] += amount;\n        totalSupply += amount;\n    }\n\n    function transfer(address to, uint256 amount) external {\n        balanceOf[msg.sender] -= amount;\n        balanceOf[to] += amount;\n    }\n}\n\ncontract TokenHandler is Test {\n    Token public token;\n    address[] public actors;\n\n    constructor(Token _token) {\n        token = _token;\n        actors.push(makeAddr("a0"));\n        actors.push(makeAddr("a1"));\n        actors.push(makeAddr("a2"));\n    }\n\n    function mint(uint256 actorSeed, uint256 amount) external {\n        amount = bound(amount, 0, 1e24);\n        token.mint(actors[actorSeed % actors.length], amount);\n    }\n\n    function transfer(uint256 fromSeed, uint256 toSeed, uint256 amount) external {\n        address from = actors[fromSeed % actors.length];\n        address to = actors[toSeed % actors.length];\n        amount = bound(amount, 0, token.balanceOf(from));\n        vm.prank(from);\n        token.transfer(to, amount);\n    }\n\n    function sumBalances() external view returns (uint256 total) {\n        for (uint256 i = 0; i < actors.length; i++) total += token.balanceOf(actors[i]);\n    }\n}\n\n' + FL_MARK + '\ncontract TokenInvariantTest is Test {\n    // declare token and handler\n    // setUp(): deploy both, then targetContract(address(handler))\n    // invariant_SupplyEqualsBalances(): totalSupply equals handler.sumBalances()\n\n}',
    solution: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Token {\n    mapping(address => uint256) public balanceOf;\n    uint256 public totalSupply;\n\n    function mint(address to, uint256 amount) external {\n        balanceOf[to] += amount;\n        totalSupply += amount;\n    }\n\n    function transfer(address to, uint256 amount) external {\n        balanceOf[msg.sender] -= amount;\n        balanceOf[to] += amount;\n    }\n}\n\ncontract TokenHandler is Test {\n    Token public token;\n    address[] public actors;\n\n    constructor(Token _token) {\n        token = _token;\n        actors.push(makeAddr("a0"));\n        actors.push(makeAddr("a1"));\n        actors.push(makeAddr("a2"));\n    }\n\n    function mint(uint256 actorSeed, uint256 amount) external {\n        amount = bound(amount, 0, 1e24);\n        token.mint(actors[actorSeed % actors.length], amount);\n    }\n\n    function transfer(uint256 fromSeed, uint256 toSeed, uint256 amount) external {\n        address from = actors[fromSeed % actors.length];\n        address to = actors[toSeed % actors.length];\n        amount = bound(amount, 0, token.balanceOf(from));\n        vm.prank(from);\n        token.transfer(to, amount);\n    }\n\n    function sumBalances() external view returns (uint256 total) {\n        for (uint256 i = 0; i < actors.length; i++) total += token.balanceOf(actors[i]);\n    }\n}\n\n' + FL_MARK + '\ncontract TokenInvariantTest is Test {\n    Token token;\n    TokenHandler handler;\n\n    function setUp() public {\n        token = new Token();\n        handler = new TokenHandler(token);\n        targetContract(address(handler));\n    }\n\n    function invariant_SupplyEqualsBalances() public view {\n        assertEq(token.totalSupply(), handler.sumBalances());\n    }\n}',
    explain: "The handler turns random numbers into valid calls: only known actors, amounts the sender can afford. The invariant then says what must always be true: money is never created or lost by a transfer. Any bug that breaks conservation shows up as a failing sequence of calls.",
    why: ["Without `targetContract(address(handler))`, Foundry would target every contract deployed in `setUp`, including the token itself, and most calls would revert for no useful reason.", "`sumBalances()` only adds the three known actors. That is enough here because the handler is the only way tokens reach anyone.", "When an invariant fails, Foundry shrinks the sequence to a few calls. Here it prints the exact calls that break it."],
    best: ["Always route the fuzzer through a handler.", "Write the invariant as a comparison between the contract and an independent total.", "Keep handler functions from reverting, so runs are not wasted."],
    hints: ["`targetContract(address(handler));` goes inside `setUp`.", "An invariant function name must start with `invariant`.", "Use `assertEq(a, b)` with the two totals."],
    mut: [
      { n: "transfer creates tokens (the sender is never charged)", d: "A transfer must not change the total. Compare supply with the real balances.", f: "balanceOf[msg.sender] -= amount;", r: "" },
      { n: "mint counts one extra token in the supply", d: "totalSupply must equal the sum of balances after every call.", f: "totalSupply += amount;", r: "totalSupply += amount + 1;" },
      { n: "transfer pays the receiver double", d: "Transfers must conserve tokens.", f: "balanceOf[to] += amount;\n    }\n}\n\ncontract TokenHandler", r: "balanceOf[to] += amount * 2;\n    }\n}\n\ncontract TokenHandler" },
    ],
  },
];

/* ---------------------------------------------------------------- sandbox templates */
const FL_TEMPLATES = [
  { id: "blank", name: "Blank test", code: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract MyTest is Test {\n    function test_Works() public {\n        assertEq(uint256(1) + 1, 2);\n    }\n}\n' },
  { id: "counter", name: "Counter with a fuzz test", code: FL_HEAD + 'import "forge-std/Test.sol";\n\ncontract Counter {\n    uint256 public count;\n\n    function increment() external {\n        count += 1;\n    }\n\n    function set(uint256 n) external {\n        count = n;\n    }\n}\n\ncontract CounterTest is Test {\n    Counter counter;\n\n    function setUp() public {\n        counter = new Counter();\n    }\n\n    function test_Increment() public {\n        counter.increment();\n        assertEq(counter.count(), 1);\n    }\n\n    function testFuzz_Set(uint256 n) public {\n        counter.set(n);\n        assertEq(counter.count(), n);\n    }\n}\n' },
  { id: "bank", name: "A bank with a bug to find", code: FL_HEAD + 'import "forge-std/Test.sol";\n\n// This bank has a bug. Write tests until one fails and shows you what is wrong.\ncontract Bank {\n    mapping(address => uint256) public balances;\n\n    function deposit() external payable {\n        balances[msg.sender] += msg.value;\n    }\n\n    function withdraw(uint256 amount) external {\n        require(balances[msg.sender] >= amount, "insufficient");\n        (bool ok, ) = msg.sender.call{value: amount}("");\n        require(ok, "send failed");\n        balances[msg.sender] -= amount;\n    }\n}\n\ncontract Thief {\n    Bank bank;\n    constructor(Bank b) { bank = b; }\n    function attack() external payable {\n        bank.deposit{value: msg.value}();\n        bank.withdraw(msg.value);\n    }\n    receive() external payable {\n        if (address(bank).balance >= msg.value) bank.withdraw(msg.value);\n    }\n}\n\ncontract BankTest is Test {\n    Bank bank;\n    address alice = makeAddr("alice");\n\n    function setUp() public {\n        bank = new Bank();\n        vm.deal(alice, 10 ether);\n        vm.prank(alice);\n        bank.deposit{value: 10 ether}();\n    }\n\n    // Try it: deploy a Thief, fund it, call attack{value: 1 ether}(),\n    // then assert what the bank still holds. Read the trace to see the loop.\n    function test_AliceBalance() public view {\n        assertEq(bank.balances(alice), 10 ether);\n    }\n}\n' },
];


/* ---------------------------------------------------------------- line by line coach */
const FL_EXPL = [
  [/^contract\s+(\w+)\s+is\s+Test/, (m) => "Declares " + m[1] + " as a test contract. Inheriting from `Test` gives you `vm` (cheatcodes), the assert functions and `console.log`."],
  [/^function\s+setUp\s*\(/, () => "`setUp` runs automatically before every single test, so each test starts from a clean state."],
  [/^function\s+testFuzz\w*\s*\(([^)]*)\)/, (m) => "A fuzz test. Foundry runs it many times, each time giving `" + m[1].trim() + "` random values. Write a rule that must hold for every value."],
  [/^function\s+invariant\w*\s*\(/, () => "An invariant. Foundry makes random calls on your target contracts, then calls this function after each one. It must never fail."],
  [/^function\s+test\w*\s*\(/, (m) => "One test. It passes if it finishes without reverting and every assert holds. Its name must start with `test`." + (/\bview\b/.test(m.input) ? " `view` is fine here because it only reads state." : "")],
  [/^function\s+(\w+)\s*\(/, (m) => "A helper function named `" + m[1] + "`. It is not run as a test because its name does not start with `test`. Tests call it to avoid repeating code."],
  [/^receive\s*\(\s*\)/, () => "Lets this test contract receive plain ETH. Without it, any payment to the test contract reverts."],
  [/^\}$/, () => "Closes the function."],
  [/^(\w+(\[\])?)\s+(\w+)\s*=\s*new\s+(\w+)\s*\(/, (m) => "Deploys a fresh `" + m[4] + "` and keeps its address in `" + m[3] + "`."],
  [/^(\w+)\s*=\s*new\s+(\w+)\s*\(/, (m) => "Deploys a fresh `" + m[2] + "` and stores it in `" + m[1] + "`, which is declared above the functions."],
  [/^address\s+(\w+)\s*=\s*makeAddr\(/, (m) => "Creates a named test address. `makeAddr` gives the same address every time for the same name."],
  [/^vm\.startPrank\(/, () => "Every call from here until `vm.stopPrank()` comes from that address."],
  [/^vm\.stopPrank\(/, () => "Ends the pranking started above. Calls come from this test contract again."],
  [/^vm\.prank\(/, () => "The very next call comes from this address instead of from the test contract. It only lasts one call."],
  [/^vm\.deal\(/, () => "Sets an address's ETH balance. Test addresses start with none, so give them ETH before they pay."],
  [/^vm\.warp\(/, () => "Sets `block.timestamp`. Use it to jump forward in time."],
  [/^vm\.roll\(/, () => "Sets `block.number`."],
  [/^vm\.expectRevert\(/, () => "Says the very next call must revert. The test fails if it does not. The argument says which error to expect, so a different revert is not accepted."],
  [/^vm\.expectEmit\(/, () => "Says the next call must emit an event. The four flags choose which parts to compare: topic 1, topic 2, topic 3, then the data. The next line is the event exactly as it should look."],
  [/^emit\s/, () => "The event the contract is expected to emit. Foundry compares it with what really happened."],
  [/^vm\.mockCall\(/, () => "Makes any call to that address with that calldata return the value you choose. The address needs no real contract."],
  [/^vm\.assume\(/, () => "Throws away fuzz inputs that break the condition. Use `bound` when you can, because `assume` wastes runs."],
  [/^targetContract\(/, () => "Tells the invariant fuzzer which contract to call at random. Point it at your handler."],
  [/^(\w+)\s*=\s*bound\(/, (m) => "`bound` squeezes the random `" + m[1] + "` into your range, so the test only tries legal inputs."],
  [/^assertEq\(/, () => "Fails the test unless both values are equal. The failure message prints both, which makes the bug easy to see."],
  [/^assert(Le|Lt|Ge|Gt)\(/, (m) => "Fails the test unless the first value is " + ({ Le: "less than or equal to", Lt: "less than", Ge: "greater than or equal to", Gt: "greater than" })[m[1]] + " the second."],
  [/^assertTrue\(|^assertFalse\(/, () => "Fails the test unless the condition is true (or false for `assertFalse`)."],
  [/^console\.log\(/, () => "Prints a value in the test output. Handy while debugging."],
  [/^(uint256|uint|int256|address|bool|bytes\d*|bytes\[\]|string)\s+(\w+)\s*=\s*/, (m) => "Saves a value in a local variable named `" + m[2] + "` so you can use it again below."],
  [/^(\w+)\.(\w+)\{value:\s*([^}]+)\}\(/, (m) => "Calls `" + m[2] + "` on `" + m[1] + "` and sends " + m[3].trim() + " of ETH with it."],
  [/^(\w+)\.(\w+)\(/, (m) => "Calls `" + m[2] + "` on `" + m[1] + "`."],
  [/^(\w+(\[\])?)\s+(\w+);$/, (m) => "Declares a variable named `" + m[3] + "` for use in all the tests below."],
];
function flExplain(line) {
  const t = line.trim();
  for (const [re, f] of FL_EXPL) { const m = re.exec(t); if (m) { m.input = t; return f(m); } }
  return "Read it left to right. Each name is either a variable you made or a function on the contract.";
}
/* split a contract body into its functions */
function flBlocks(src, starterUser) {
  const i = src.search(/contract\s+\w+\s+is\s+Test/);
  const body = i >= 0 ? src.slice(i) : src;
  const open = body.indexOf("{");
  const out = [];
  let d = 0, start = -1;
  for (let k = open; k < body.length; k++) {
    const ch = body[k];
    if (d === 1 && start < 0) {
      const rest = body.slice(k);
      if (/^(function|receive|constructor)\b/.test(rest)) start = k;
    }
    if (ch === "{") d++;
    else if (ch === "}") {
      d--;
      if (d === 1 && start >= 0) { out.push(body.slice(start, k + 1)); start = -1; }
    }
  }
  return out.map((text) => {
    const nm = (/^(?:function\s+(\w+)|(receive)|(constructor))/.exec(text) || []).slice(1).find(Boolean) || "function";
    let goal = "";
    const cm = starterUser && new RegExp("//\\s*" + nm + "\\([^)]*\\):\\s*(.+)").exec(starterUser);
    if (cm) goal = cm[1].trim();
    else goal = nm === "setUp" ? "Prepare the state every test needs" : nm === "receive" ? "Let this contract receive ETH" : "Write `" + nm + "`";
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    return { name: nm, goal, lines };
  });
}

/* ---------------------------------------------------------------- the runner client */
const FL = (() => {
  let api = null, worker = null, seq = 0, broken = "";
  const pending = new Map();
  let runnerOverride = null;

  const fixQuotes = (s) => String(s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ /g, " ");

  function failAll(msg) { pending.forEach((p) => p.rej(new Error(msg))); pending.clear(); }
  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker("forge-worker.js?v=12");
    worker.onmessage = (e) => {
      const d = e.data, p = pending.get(d.id);
      if (!p) return;
      if (d.progress) { if (p.onp) p.onp(d.progress); return; }
      pending.delete(d.id); clearTimeout(p.timer);
      if (d.error) p.rej(new Error(d.error)); else p.res(d.res);
    };
    worker.onerror = (e) => { const m = "The test runner could not start" + (e && e.message ? ": " + e.message : ""); broken = m; try { worker.terminate(); } catch (x) {} worker = null; failAll(m); };
    return worker;
  }
  function runner(files, opts, onp) {
    if (runnerOverride) return Promise.resolve(runnerOverride(files, opts));
    return new Promise((res, rej) => {
      let w;
      try { w = ensureWorker(); } catch (e) { broken = String(e && e.message || e); rej(new Error(broken)); return; }
      const id = ++seq;
      const timer = setTimeout(() => { pending.delete(id); try { worker.terminate(); } catch (x) {} worker = null; rej(new Error("The run took too long and was stopped. Try fewer tests or a simpler contract.")); }, 90000);
      pending.set(id, { res, rej, onp, timer });
      w.postMessage({ id, type: "run", files, opts });
    });
  }

  /* ---- lessons ---- */
  function split(c) {
    if (c._sp) return c._sp;
    const cut = (s) => {
      const i = s.indexOf(FL_MARK);
      if (i >= 0) { const j = s.indexOf("\n", i) + 1; return [s.slice(0, j), s.slice(j)]; }
      const m = /^contract\s+\w+\s+is\s+Test\b/m.exec(s);
      const k = m ? m.index : 0;
      return [s.slice(0, k), s.slice(k)];
    };
    const [locked, user] = cut(c.starter);
    const sol = c.solution ? cut(c.solution) : [locked, ""];
    c._sp = { locked, user, solUser: sol[1] };
    return c._sp;
  }
  const userPart = (c, raw) => { const sp = split(c); return raw.startsWith(sp.locked) ? raw.slice(sp.locked.length) : raw; };
  const fullFile = (c, user) => split(c).locked + fixQuotes(user);
  const mutantsFor = (c) => c.mut || FMUT[c.id] || [];
  const minTests = (c) => new Set((split(c).solUser.match(/function\s+(test\w*|invariant\w*)\s*\(/g) || [])).size;

  async function grade(c, user, onp) {
    const sp = split(c);
    const run = (locked, opts) => runner({ "test/Dojo.t.sol": locked + fixQuotes(user) }, opts, onp);
    onp && onp("Compiling and running your tests");
    const r = await run(sp.locked, { runs: 256 });
    if (!r.ok) return { stage: "compile", errors: r.errors };
    const need = minTests(c);
    const out = { stage: "ran", res: r, need, passed: false };
    if (!r.tests.length) { out.none = true; return out; }
    if (r.tests.some((t) => t.status === "fail")) return out;
    if (r.tests.filter((t) => t.status === "pass").length < need) { out.few = true; return out; }
    const muts = mutantsFor(c);
    out.mutants = [];
    for (let i = 0; i < muts.length; i++) {
      const m = muts[i];
      onp && onp("Checking your tests against buggy version " + (i + 1) + " of " + muts.length);
      if (!sp.locked.includes(m.f)) { out.mutants.push({ n: m.n, d: m.d, skipped: true }); continue; }
      const rr = await run(sp.locked.replace(m.f, () => m.r), { runs: 128, invRuns: 64 });
      if (!rr.ok) { out.mutants.push({ n: m.n, d: m.d, skipped: true }); continue; }
      const bad = rr.tests.find((t) => t.status === "fail");
      out.mutants.push({ n: m.n, d: m.d, killed: !!bad, why: bad ? bad.name + ": " + (bad.reason || "") : "" });
    }
    out.passed = out.mutants.every((m) => m.killed || m.skipped);
    return out;
  }

  function testSource(c) {
    const base = (c.solution || c.code || (c.lines ? c.lines.join("\n") : "")).replace(/^\s+/, "");
    const t = c.test.replace(/^import\s*\{[^}]*\}\s*from\s*"\.\.?\/[^"]*";.*$/gm, "");
    return (/pragma solidity/.test(base) ? "" : FL_HEAD) + base + "\n\n" + t;
  }
  const runSource = (src, opts, onp) => runner({ "test/Dojo.t.sol": fixQuotes(src) }, opts || { runs: 256 }, onp);

  /* ---- HTML ---- */
  const e = (s) => api.esc(String(s));
  function testsHtml(r) {
    if (!r) return "";
    if (r.ok === false) return `<div class="fr"><div class="rhead bad">It does not compile</div><pre class="errs">${e(r.errors.join("\n\n"))}</pre></div>`;
    const t = r.tests;
    const np = t.filter((x) => x.status === "pass").length, nf = t.filter((x) => x.status === "fail").length, ns = t.filter((x) => x.status === "skip").length;
    let h = `<div class="fr"><div class="rhead ${nf ? "bad" : ""}">${nf ? `${nf} failed, ${np} passed` : `${np} passed`}${ns ? `, ${ns} skipped` : ""}<span class="ms">${Math.max(1, Math.round(r.ms))} ms</span></div><ul class="ft">`;
    t.forEach((x) => {
      const extra = x.kind === "fuzz" && x.runs ? ` <span class="meta">${x.runs} random runs</span>` : x.kind === "invariant" ? ` <span class="meta">${x.runs} runs, ${x.calls || 0} calls</span>` : "";
      h += `<li class="${x.status === "pass" ? "ok" : x.status === "fail" ? "bad" : "skip"}"><span class="pill">${x.status === "pass" ? "pass" : x.status === "fail" ? "fail" : "skip"}</span><div class="fbody"><div class="fname"><code>${e(x.suite)}.${e(x.name)}</code>${extra}</div>`;
      if (x.reason && x.status === "fail") h += `<div class="freason">${e(x.reason)}</div>`;
      if (x.counter) h += `<div class="fcount"><b>Counterexample</b> ${e(x.counter)}</div>`;
      if (x.seq && x.seq.length) h += `<div class="fcount"><b>Calls that break it</b><ol class="fseq">${x.seq.map((s) => `<li>${e(s.replace(/^\d+\.\s*/, ""))}</li>`).join("")}</ol></div>`;
      if (x.logs && x.logs.length) h += `<pre class="flog">${e(x.logs.join("\n"))}</pre>`;
      if (x.trace) h += `<details class="ftrace"><summary>Call trace</summary><pre>${e(x.trace)}</pre></details>`;
      h += `</div></li>`;
    });
    return h + `</ul></div>`;
  }
  function gradeHtml(o, c) {
    if (!o) return "";
    if (o.busy) return `<div class="fr busy" aria-live="polite"><span class="spin"></span>${e(o.busy)}</div>`;
    if (o.error) return `<div class="fr"><div class="rhead bad">The runner stopped</div><p class="note">${e(o.error)}</p></div>`;
    if (o.stage === "compile") return testsHtml({ ok: false, errors: o.errors });
    let h = testsHtml(o.res);
    if (o.none) return h + `<p class="note">No tests were found. A test is a public function whose name starts with <code>test</code>, inside a contract that is <code>Test</code>.</p>`;
    if (o.few) h += `<p class="note">Your tests pass, but this lesson asks for ${o.need} tests and you have ${o.res.tests.filter((t) => t.status === "pass").length}. Add the rest to move on to the bug hunt.</p>`;
    if (o.mutants) {
      const caught = o.mutants.filter((m) => m.killed).length, tot = o.mutants.filter((m) => !m.skipped).length;
      h += `<div class="fr hunt"><div class="rhead ${o.passed ? "" : "bad"}">${o.passed ? "Bug hunt complete" : `Bug hunt: ${caught} of ${tot} caught`}</div><p class="note">Your tests also run against buggy versions of the contract. A good test fails when the code is wrong.</p><ul class="ft">`;
      o.mutants.forEach((m) => {
        if (m.skipped) return;
        h += `<li class="${m.killed ? "ok" : "bad"}"><span class="pill">${m.killed ? "caught" : "missed"}</span><div class="fbody"><div class="fname">${e(m.n)}</div>${m.killed ? `<div class="freason mut">${e(m.why)}</div>` : `<div class="freason">${e(m.d)}</div>`}</div></li>`;
      });
      h += `</ul></div>`;
    } else if (!o.passed && o.res.tests.some((t) => t.status === "fail")) h += `<p class="note">Fix the failing tests first. After they pass, your tests are checked against buggy versions of the contract.</p>`;
    return h;
  }

  /* ---- editor helpers (phone friendly) ---- */
  const KEYS = [["{", "{"], ["}", "}"], ["(", "("], [")", ")"], ["[", "["], ["]", "]"], [";", ";"], ['"', '"'], ["=", "="], [".", "."], [",", ","], ["_", "_"], ["Tab", "    "]];
  const SNIPS = [
    ["test", "function test_^^() public {\n        \n    }"],
    ["fuzz", "function testFuzz_^^(uint256 x) public {\n        \n    }"],
    ["setUp", "function setUp() public {\n        ^^\n    }"],
    ["assertEq", "assertEq(^^, );"],
    ["prank", "vm.prank(^^);"],
    ["expectRevert", "vm.expectRevert(^^);"],
    ["expectEmit", "vm.expectEmit(true, true, false, true);\n        emit ^^;"],
    ["warp", "vm.warp(block.timestamp + ^^);"],
    ["deal", "vm.deal(^^, 10 ether);"],
    ["makeAddr", 'address ^^ = makeAddr("");'],
    ["bound", "x = bound(x, ^^, );"],
    ["assume", "vm.assume(^^);"],
    ["mockCall", "vm.mockCall(^^, abi.encodeWithSelector(), abi.encode());"],
    ["console.log", "console.log(^^);"],
  ];
  const kbar = (id) => `<div class="kbar" role="toolbar" aria-label="Code shortcuts" data-for="${id}"><div class="krow">${KEYS.map((k) => `<button type="button" class="kkey" data-ins="${encodeURIComponent(k[1])}" aria-label="insert ${e(k[0])}">${e(k[0])}</button>`).join("")}</div><div class="krow snips">${SNIPS.map((k) => `<button type="button" class="ksnip" data-ins="${encodeURIComponent(k[1])}">${e(k[0])}</button>`).join("")}</div></div>`;
  function insert(ed, text) {
    if (!ed) return;
    const at = text.indexOf("^^");
    const t = text.replace("^^", "");
    const a = ed.selectionStart, b = ed.selectionEnd;
    ed.focus();
    ed.setRangeText(t, a, b, "end");
    const pos = at >= 0 ? a + at : a + t.length;
    ed.selectionStart = ed.selectionEnd = pos;
    ed.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function bindKbar(root) {
    root.querySelectorAll(".kbar").forEach((bar) => {
      if (bar.dataset.bound) return; bar.dataset.bound = "1";
      const ed = () => document.getElementById(bar.dataset.for);
      let done = false;
      const go = (ev) => {
        const b = ev.target.closest("[data-ins]"); if (!b) return;
        ev.preventDefault();
        insert(ed(), decodeURIComponent(b.dataset.ins));
      };
      bar.addEventListener("mousedown", (ev) => { if (ev.target.closest("[data-ins]")) { if (done) { done = false; ev.preventDefault(); return; } go(ev); } });
      bar.addEventListener("touchend", (ev) => { if (ev.target.closest("[data-ins]")) { done = true; setTimeout(() => { done = false; }, 400); go(ev); } }, { passive: false });
      bar.addEventListener("click", (ev) => { if (ev.target.closest("[data-ins]")) ev.preventDefault(); });
    });
  }

  /* ---- lesson editor block ---- */
  function editorBlock(c, draft) {
    const sp = split(c);
    const rows = Math.min(34, Math.max(12, draft.split("\n").length + 2));
    return `<details class="locked" open><summary>Contract under test (read only)</summary><pre class="code ro">${api.hl(sp.locked.replace(/^\/\/ SPDX[^\n]*\n/, "").trim())}</pre></details>
      <label class="label" for="editor">Your tests</label>
      ${kbar("editor")}
      <textarea id="editor" class="fed" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="none" rows="${rows}">${e(draft)}</textarea>`;
  }
  const edStart = (c) => (c.foundry ? split(c).user : c.starter);

  /* ---- sandbox ---- */
  function sandboxHtml(code, st, runs) {
    const tpl = FL_TEMPLATES.map((t) => `<button class="btn small" data-act="sbx-tpl" data-id="${t.id}">${e(t.name)}</button>`).join("");
    const keys = SNIPS.length;
    return `<div class="sbx"><h2>Forge sandbox</h2>
      <p class="prompt">Write any Solidity and Foundry tests and run them right here. It uses the same cheatcodes as Foundry (<code>vm.prank</code>, <code>vm.warp</code>, <code>vm.expectRevert</code> and more), fuzzing and invariants. Nothing leaves your phone except the one-time compiler download.</p>
      <div class="label">Start from</div><div class="frow">${tpl}</div>
      <label class="label" for="sbx-ed">Your file</label>
      ${kbar("sbx-ed")}
      <textarea id="sbx-ed" class="fed" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="none" rows="26">${e(code)}</textarea>
      <div class="actions"><button class="btn primary" data-act="sbx-run" ${st && st.busy ? "disabled" : ""}>Run tests</button>
      <label class="fz">Fuzz runs <select id="sbx-runs" aria-label="Fuzz runs">${[64, 256, 1000].map((n) => `<option ${n === (runs || 256) ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
      <div id="sbx-out" aria-live="polite">${st ? (st.busy ? gradeHtml({ busy: st.busy }) : st.error ? gradeHtml({ error: st.error }) : testsHtml(st.res)) : ""}</div>
      <details class="iv"><summary>What works here</summary><ul class="best"><li>Cheatcodes: <code>prank</code>, <code>startPrank</code>, <code>deal</code>, <code>warp</code>, <code>roll</code>, <code>store</code>, <code>load</code>, <code>etch</code>, <code>mockCall</code>, <code>expectRevert</code>, <code>expectEmit</code>, <code>expectCall</code>, <code>recordLogs</code>, <code>sign</code>, <code>addr</code>, <code>label</code>, <code>assume</code>, <code>snapshotState</code>.</li><li>From forge-std: <code>assertEq</code> and friends, <code>bound</code>, <code>makeAddr</code>, <code>hoax</code>, <code>console.log</code>, <code>stdError</code>, invariants with <code>targetContract</code>.</li><li>Not available: fork tests (they need a live RPC), <code>vm.ffi</code>, file and JSON cheatcodes, and importing other files. Put everything in one file.</li><li>Test names: <code>test...</code> runs once, <code>testFuzz...(uint256 x)</code> runs with random inputs, <code>invariant_...</code> runs random call sequences.</li></ul></details></div>`;
  }

  function coachBlocks(c) {
    if (c._cb) return c._cb;
    if (c.foundry) { const sp = split(c); c._cb = flBlocks(sp.solUser, sp.user); }
    else { const i = c.test.search(/contract\s+\w+\s+is\s+Test/); c._cb = flBlocks(c.test.slice(i), ""); }
    return c._cb;
  }
  function coachHtml(c, st) {
    const bl = coachBlocks(c), shown = (st && st.shown) || {};
    let h = `<p class="note">Foundry tests are written in Solidity, not Python. Think of each test as a small function that sets something up, does one thing, and checks the result. Try each part yourself first. When you are stuck, reveal one line at a time and type it in.</p>`;
    bl.forEach((b, i) => {
      const n = shown[i] || 0, tot = b.lines.length;
      h += `<div class="cblock"><div class="chead"><span class="cnum">${i + 1}</span><div><b>${e(b.goal.charAt(0).toUpperCase() + b.goal.slice(1))}</b><div class="cmeta">${n} of ${tot} lines shown</div></div></div>`;
      if (n) h += `<ol class="clines">${b.lines.slice(0, n).map((l) => `<li><code class="cl">${e(l)}</code><span class="cx">${api.inline(flExplain(l))}</span></li>`).join("")}</ol>`;
      h += n < tot ? `<button class="btn small" data-act="coach-next" data-b="${i}">${n ? "Show next line" : "I am stuck, show the first line"}</button>` : `<p class="note">That is the whole part. Type it into your editor, then move on.</p>`;
      h += `</div>`;
    });
    return h;
  }
  function blankFor(c) {
    const base = (c.solution || c.code || (c.lines ? c.lines.join("\n") : "")).replace(/^\s+/, "");
    const nm = (/contract\s+(\w+)\s+is\s+Test/.exec(c.test) || [])[1] || "My";
    return (/pragma solidity/.test(base) ? "" : FL_HEAD + 'import "forge-std/Test.sol";\n\n') + base + "\n\n" + "contract " + nm + " is Test {\n    // " + (c.testNote || "write your test here").replace(/`/g, "") + "\n\n}\n";
  }
  return {
    coachHtml, coachBlocks, blankFor,
    init(a) { api = a; },
    can: () => typeof Worker !== "undefined" && !broken,
    broken: () => broken,
    setRunner(f) { runnerOverride = f; },
    split, userPart, fullFile, edStart, mutantsFor, minTests, grade, testSource, runSource, runner,
    kbarHtml: kbar, testsHtml, gradeHtml, editorBlock, sandboxHtml, bindKbar, insert, fixQuotes,
    TEMPLATES: FL_TEMPLATES, FMUT, LESSONS: FLESSONS,
  };
})();
/* put the new lessons into the track, right after the last lesson of their level, with a basic structure check as a fallback */
if (typeof CHALLENGES !== "undefined" && !CHALLENGES.some((c) => c.id === "1.11")) {
  FLESSONS.forEach((c) => {
    const names = (c.solution.split(FL_MARK)[1].match(/function\s+(test\w*|invariant\w*|setUp)\s*\(/g) || []).map((x) => x.replace(/function\s+|\s*\(/g, ""));
    c.checks = [...new Set(names)].map((n) => ({ l: "Your tests have a `" + n + "` function", r: new RegExp("function " + n + "\\s*\\(") }));
    let at = -1;
    CHALLENGES.forEach((x, i) => { if (x.lv === c.lv) at = i; });
    CHALLENGES.splice(at + 1, 0, c);
  });
}
if (typeof module !== "undefined") module.exports = { FL, FMUT, FLESSONS, FL_TEMPLATES, FL_MARK };
