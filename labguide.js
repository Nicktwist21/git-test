/* Guided walkthroughs for the Portfolio Lab. Each lab is a list of stages. A stage says exactly what to do,
   gives a one-tap action where one exists, and has a check that must pass before the next stage opens.
   Every experiment and expectation below was run against the engine. */
const LG = (() => {
  const cond = (c, res) => {
    const t = res.tests || [], name = (x) => x.suite + "." + x.name;
    if (c.all) return t.length > 0 && t.every((x) => x.status === "pass");
    if (c.total) return t.length >= c.total;
    if (c.sub) return t.filter((x) => name(x).includes(c.sub) && x.status === c.state).length >= (c.min || 1);
    return true;
  };
  function evalExpect(list, res) {
    if (!res || res.ok === false) return false;
    return (list || []).every((c) => cond(c, res));
  }
  function applyEdits(orig, cur, edits) {
    const files = { ...orig, ...cur };
    for (const e of edits) {
      if (!(e.file in files) || !files[e.file].includes(e.find)) return null;
      files[e.file] = files[e.file].replace(e.find, () => e.replace);
    }
    return files;
  }
  /* README, publish and finish are the same for every lab, so they are built here */
  const tail = (name, opts) => {
    const o = opts || {};
    return [
      { kind: "publish", t: "Publish it to GitHub",
        say: ["A reviewer opens a link, so this project has to live in a public GitHub repo. You can do all of it from your phone in github.com.",
          o.noFiles ? "" : "Use the buttons below to copy each file, one at a time."].filter(Boolean),
        steps: ["Open github.com in your browser and sign in. Tap the plus icon, then New repository.", "Name it `" + name + "`, choose Public, and tap Create repository.", "Tap creating a new file. Type the path exactly as shown below (the slash makes a folder), paste the code, then tap Commit changes.", "Repeat for each file. Then open the Commits list and copy the short code next to your last commit. That is your commit hash.", "Paste the repo address below, for example `https://github.com/you/" + name + "`."] },
      { kind: "readme", t: "Write the README",
        say: ["This is what a reviewer reads first. Fill each box in your own words. The checks under the boxes tell you what is still missing.", "Use the commit hash from the last stage in the first box."] },
      { kind: "finish", t: "Finish the project",
        say: ["When the README checks are all green and the repo link is in, the project counts as shipped in your readiness score."] },
    ];
  };

  const S1 = "src/Reentrancy.sol", T1 = "test/Reentrancy.t.sol";
  const orderEdit = { file: S1, find: '        balances[msg.sender] = 0; // effect first\n        (bool ok, ) = msg.sender.call{value: amount}("");\n        require(ok, "send failed");', replace: '        (bool ok, ) = msg.sender.call{value: amount}("");\n        require(ok, "send failed");\n        balances[msg.sender] = 0; // effect first' };
  const guardEdit = { file: S1, find: "function withdraw() external nonReentrant {", replace: "function withdraw() external {" };

  const GUIDE = {
    L1: { stages: [
      { kind: "exps", t: "Run the project", file: S1,
        say: ["The whole project is already loaded below. You do not need a computer or any setup.", "Tap the button to run all three tests."],
        exps: [{ label: "Run the original project", edits: [], expect: [{ all: true }, { total: 3 }],
          ok: "All three tests pass.", bad: "Something is off. Tap Reset all in the workbench and try again.",
          learn: "One test attacks the vulnerable vault and wins. One shows the fixed vault blocks the same attack. One shows an honest user still gets paid. Together they prove the bug and the fix." }] },
      { kind: "look", t: "Find the bug in the code", file: S1,
        say: ["Open the Reentrancy.sol tab below and read `VulnerableVault`. Answer each question, then tap to check yourself."],
        look: [
          { q: "Which function sends the ETH?", a: "`withdraw`. It sends with `msg.sender.call{value: amount}`." },
          { q: "Which line sets the user's balance to zero, and is it before or after the send?", a: "`balances[msg.sender] = 0;` is the last line, after the send. The code even marks it `too late`." },
          { q: "What does the attacker do when it receives the ETH?", a: "Its `receive()` function calls `withdraw()` again. The vault still thinks the attacker is owed money, so it pays again." },
          { q: "Why does this stop?", a: "Either the vault runs out of ETH, or the attacker hits its own limit of 20 repeats. The test drains the whole vault in a few rounds." }] },
      { kind: "note", t: "Say it in one sentence", min: 12,
        say: ["Write the exploit in one sentence: which line sends ETH, which line updates the balance, and why the order matters.", "Writing it down is what turns it into something you can say in an interview."],
        example: "withdraw sends the ETH before it sets the balance to zero, so the attacker's receive function calls withdraw again while the vault still thinks it owes the full amount." },
      { kind: "exps", t: "Which protection actually matters?", file: S1,
        say: ["The safe vault has two protections: it updates the balance before sending, and it has a `nonReentrant` guard. Break each one and see what happens. Each button changes the code for you and runs the tests."],
        exps: [
          { label: "Move the balance update back below the send (keep the guard)", edits: [orderEdit], expect: [{ all: true }], ok: "All tests still pass.", bad: "Unexpected result.",
            learn: "The guard alone still blocks the attack. The second line of defense held." },
          { label: "Remove the guard (keep the correct order)", edits: [guardEdit], expect: [{ all: true }], ok: "All tests still pass.", bad: "Unexpected result.",
            learn: "Updating the balance first is enough on its own. This is the checks, effects, interactions pattern, and it is the main defense." },
          { label: "Remove both protections", edits: [orderEdit, guardEdit], expect: [{ sub: "test_fixStopsTheExploit", state: "fail" }], ok: "The test that checks the fix now fails, as it should.", bad: "Unexpected result.",
            learn: "With both gone the safe vault is as broken as the vulnerable one, and your test notices. That is what a regression test is for." }] },
      { kind: "build", t: "Write a fuzz test of your own", file: T1,
        say: ["Add a test that any deposit from 1 wei up to 100 ether can be withdrawn in full by an honest user.", "Tap Insert the starting point. It adds an empty test with comments. Fill it in. Stuck? Open the hints one at a time."],
        edit: { file: T1, find: "        assertEq(vault.balances(victim), 0);\n    }\n", start: "\n    // Any deposit up to 100 ether comes back in full.\n    function testFuzz_honestUserWithdrawsEverything(uint256 amount) public {\n        // 1. bound amount between 1 and 100 ether\n        // 2. deploy a SafeVault and give the victim that much ETH\n        // 3. as the victim: deposit the amount, then withdraw\n        // 4. assert the victim has the full amount back\n    }\n",
          answer: "\n    function testFuzz_honestUserWithdrawsEverything(uint256 amount) public {\n        amount = bound(amount, 1, 100 ether);\n        SafeVault vault = new SafeVault();\n        vm.deal(victim, amount);\n        vm.startPrank(victim);\n        vault.deposit{value: amount}();\n        vault.withdraw();\n        vm.stopPrank();\n        assertEq(victim.balance, amount);\n    }\n" },
        hints: ["Step 1 is `amount = bound(amount, 1, 100 ether);`. Fuzzing gives random numbers, and bound squeezes them into the range you want.", "`vm.deal(victim, amount);` gives the victim the ETH. Then `vm.startPrank(victim);` makes the next calls come from the victim.", "Deposit with `vault.deposit{value: amount}();`, then `vault.withdraw();`, then `vm.stopPrank();`. Finish with `assertEq(victim.balance, amount);`."],
        need: [[/function\s+testFuzz\w*\s*\(/, "a function whose name starts with testFuzz"], [/bound\s*\(/, "a call to bound()"], [/assert\w*\s*\(/, "at least one assert"]],
        expect: [{ none: true }, { total: 4 }, { sub: "testFuzz", state: "pass" }] },
      ...tail("reentrancy-lab"),
    ] },

    L2: { stages: [
      { kind: "manual", t: "Do the numbers by hand first", acct: "W2",
        say: ["Before you read any code, work through the walkthrough called The donation attack by the numbers. It takes about 15 minutes and makes everything after this easy."],
        do: ["Tap Open the walkthrough, answer every question, then come back here."], button: "I finished the walkthrough" },
      { kind: "exps", t: "Run it and read the logs", file: "src/ShareVault.sol",
        say: ["Run the four tests. Then open the logs under test_inflationAttackStillStealsWithOneShare."],
        exps: [{ label: "Run the original project", edits: [], expect: [{ all: true }, { total: 4 }], ok: "All four tests pass.", bad: "Tap Reset all in the workbench and try again.",
          learn: "Look at the two numbers in the logs of the attack test: what the attacker put in, and what they got out. The attacker gets out more than they put in, using money taken from the victim." }] },
      { kind: "look", t: "Why the guard is not enough", file: "test/ShareVault.t.sol",
        say: ["The naive vault has a check, `require(minted > 0)`. It stops the extreme case. Read `test_inflationAttackStillStealsWithOneShare` and answer these."],
        look: [
          { q: "How many shares does the victim get for 19.9 ether?", a: "One share. The vault computes 19.9e18 times 1 divided by (10e18 + 1), which rounds down to 1." },
          { q: "Why does the guard not trigger?", a: "The guard only rejects zero shares. One share is not zero, so the deposit goes through." },
          { q: "Where does the attacker's profit come from?", a: "The attacker owns half of all shares, so redeeming them takes half of the vault, including the victim's deposit." }] },
      { kind: "exps", t: "Change the offset and watch what breaks", file: "src/ShareVault.sol",
        say: ["`OFFSET` is the number of virtual shares that protects the vault. A bigger offset is safer but rounds less precisely. Try three values."],
        exps: [
          { label: "OFFSET = 1", edits: [{ file: "src/ShareVault.sol", find: "OFFSET = 1e6;", replace: "OFFSET = 1;" }], expect: [{ sub: "testFuzz_attackerNeverProfits", state: "fail" }], ok: "The fuzz test fails: the attacker profits again.", bad: "Unexpected result.", learn: "A tiny offset gives almost no protection. The fuzz test finds an attacker who still profits and prints the numbers." },
          { label: "OFFSET = 1e3", edits: [{ file: "src/ShareVault.sol", find: "OFFSET = 1e6;", replace: "OFFSET = 1e3;" }], expect: [{ sub: "testFuzz_attackerNeverProfits", state: "pass" }, { sub: "test_fixMakesTheAttackUnprofitable", state: "fail" }], ok: "The attacker no longer profits, but the victim loses too much to rounding.", bad: "Unexpected result.", learn: "The fuzz test passes, but `test_fixMakesTheAttackUnprofitable` fails: the victim gets back less than the dust limit allows. Safe against the attacker, but not precise enough." },
          { label: "OFFSET = 1e6 (the original)", edits: [], expect: [{ all: true }], ok: "Everything passes.", bad: "Unexpected result.", learn: "1e6 is safe against the attacker and precise enough for the victim. This is the trade-off: more offset means more safety and more rounding error." }] },
      { kind: "build", t: "Write a second property", file: "test/ShareVault.t.sol",
        say: ["Write a fuzz test: an honest depositor can always redeem at least their deposit minus a tiny rounding amount, and never more than they put in.", "Tap Insert the starting point and fill it in. Use the hints if you get stuck."],
        edit: { file: "test/ShareVault.t.sol", find: '        assertLe(token.balanceOf(attacker), start, "attacker profit");\n    }\n', start: "\n    // An honest depositor gets back their deposit, minus at most a little dust.\n    function testFuzz_honestDepositorGetsAlmostEverythingBack(uint96 amount) public {\n        // 1. bound amount between 1 ether and 10 ether (the victim has 10 ether)\n        // 2. deploy a SafeShareVault, approve it, deposit the amount\n        // 3. redeem all the shares you got\n        // 4. assert out <= amount, and out >= amount - 1e13\n    }\n",
          answer: "\n    function testFuzz_honestDepositorGetsAlmostEverythingBack(uint96 amount) public {\n        amount = uint96(bound(amount, 1 ether, 10 ether));\n        SafeShareVault vault = new SafeShareVault(token);\n        vm.startPrank(victim);\n        token.approve(address(vault), type(uint256).max);\n        uint256 minted = vault.deposit(amount, 0);\n        uint256 out = vault.redeem(minted);\n        vm.stopPrank();\n        assertLe(out, amount);\n        assertGe(out, amount - 1e13);\n    }\n" },
        hints: ["The other fuzz test in this file shows the pattern. Copy its first lines: `bound`, a new `SafeShareVault`, `startPrank(victim)`, `approve`.", "`uint256 minted = vault.deposit(amount, 0);` returns the shares. `uint256 out = vault.redeem(minted);` returns the tokens.", "Finish with `assertLe(out, amount);` (never more) and `assertGe(out, amount - 1e13);` (at most 1e13 of dust). You are free to pick a different dust limit, but be ready to justify it."],
        need: [[/function\s+testFuzz\w*\s*\(/, "a testFuzz function"], [/bound\s*\(/, "a call to bound()"], [/redeem\s*\(/, "a redeem call"], [/assert(Ge|Le|Gt|Lt)\s*\(/, "a greater-or-less-than assert"]],
        expect: [{ none: true }, { total: 5 }, { sub: "testFuzz", state: "pass", min: 2 }] },
      ...tail("vault-inflation-lab"),
    ] },

    L3: { stages: [
      { kind: "exps", t: "Run it and meet the counterexample", file: "test/MiniLend.invariant.t.sol",
        say: ["The file has two test suites: `Fixed` (safe) and `Buggy` (has a planted flaw). Run them both. One invariant is supposed to fail. That failure is the point."],
        exps: [{ label: "Run the original project", edits: [], expect: [{ sub: "BuggyInvariants.invariant_everyPositionIsHealthy", state: "fail" }, { sub: "FixedInvariants.invariant_everyPositionIsHealthy", state: "pass" }], ok: "The Buggy suite fails and the Fixed suite passes.", bad: "Unexpected result. Tap Reset all and run again.",
          learn: "Open the failing test in the results. Under Calls that break it, the fuzzer shows the exact short sequence of calls that leaves someone with more debt than their collateral allows." }] },
      { kind: "look", t: "Read the handler", file: "test/MiniLend.invariant.t.sol",
        say: ["The fuzzer does not call the pool directly. It calls the `Handler`, which keeps every call realistic. Find these in the file."],
        look: [
          { q: "Where does the handler keep inputs in a valid range?", a: "In every function it calls `bound(...)`, for example the deposit amount is bounded by the actor's balance." },
          { q: "Where does it skip an action that makes no sense?", a: "In `borrow`: if the position has no room left (`room <= d`) it just returns." },
          { q: "Where does it keep a running total on the side?", a: "`ghostDeposited` and `ghostWithdrawn`. They are the handler's own record that the invariant compares with the pool." },
          { q: "Why use a handler instead of fuzzing the pool directly?", a: "Fuzzing directly wastes almost every call on reverts like borrowing with no collateral. A handler makes most calls valid, so the fuzzer spends its time on interesting sequences." }] },
      { kind: "look", t: "Read the counterexample", file: "src/MiniLend.sol",
        say: ["Look at the call sequence the Buggy suite printed in the previous stage. Now open MiniLend.sol and find the bug."],
        look: [
          { q: "Which function is the one that goes wrong?", a: "`withdrawCollateral`. The sequence ends with someone withdrawing collateral while they still owe debt." },
          { q: "Which single line does the unsafe version skip?", a: "`if (!unsafeWithdraw) require(_healthy(msg.sender), ...)`. When `unsafeWithdraw` is true the health check never runs." },
          { q: "What can an attacker do with that?", a: "Borrow up to half their collateral, then withdraw all of the collateral. They keep the borrowed value and the pool is left with bad debt." }] },
      { kind: "note", t: "Explain the bug in one sentence", min: 12,
        say: ["Write what the attacker does and what the pool loses."],
        example: "An attacker deposits collateral, borrows against it, then withdraws the collateral because the health check is skipped, so the pool is left holding debt that nothing backs." },
      { kind: "build", t: "Add an invariant of your own", file: "test/MiniLend.invariant.t.sol",
        say: ["Add this rule: the total collateral the pool records equals the sum of each actor's collateral.", "Tap Insert the starting point. It will run in both suites automatically, because it goes in the shared base."],
        edit: { file: "test/MiniLend.invariant.t.sol", find: "        assertEq(sum, lend.totalDebt());\n    }\n", start: "\n    /// Bookkeeping: total collateral is the sum of each actor's collateral.\n    function invariant_totalCollateralIsSumOfCollateral() public view {\n        // 1. add up lend.collateral(handler.actors(i)) over every actor\n        // 2. assert the sum equals lend.totalCollateral()\n    }\n",
          answer: "\n    function invariant_totalCollateralIsSumOfCollateral() public view {\n        uint256 sum;\n        for (uint256 i = 0; i < handler.actorCount(); i++) sum += lend.collateral(handler.actors(i));\n        assertEq(sum, lend.totalCollateral());\n    }\n" },
        hints: ["Copy the shape of `invariant_totalDebtIsSumOfDebts` right above it. Same loop, different variable.", "Use `lend.collateral(handler.actors(i))` instead of `lend.debt(...)`.", "Finish with `assertEq(sum, lend.totalCollateral());`."],
        need: [[/function\s+invariant_\w+\s*\(/, "an invariant_ function"], [/totalCollateral\s*\(/, "a comparison with totalCollateral()"], [/assert\w*\s*\(/, "an assert"]],
        expect: [{ sub: "FixedInvariants.invariant", state: "pass", min: 4 }, { sub: "BuggyInvariants.invariant_everyPositionIsHealthy", state: "fail" }] },
      { kind: "note", t: "What happens when the price moves?", min: 25,
        say: ["Right now collateral and debt are worth the same per unit. Imagine collateral is ETH and debt is dollars, and the ETH price can fall.", "Which invariant stops being true when the price drops, and what should the protocol do about it? Write your answer in a few sentences."],
        example: "The health invariant stops being true, because a falling price can leave a position with more debt than its collateral allows, even though nobody did anything wrong. The protocol should allow liquidators to repay that debt for a discount so the position is closed before it becomes bad debt." },
      { kind: "exps", t: "Run longer and deeper", file: "test/MiniLend.invariant.t.sol",
        say: ["Invariant tests are random, so more runs and longer call sequences find more bugs. Try a bigger setting and see whether the bug is still found."],
        exps: [{ label: "128 runs, 50 calls each", edits: [], opts: { invRuns: 128, invDepth: 50 }, expect: [{ sub: "BuggyInvariants.invariant_everyPositionIsHealthy", state: "fail" }, { sub: "FixedInvariants.invariant_everyPositionIsHealthy", state: "pass" }], ok: "The bug is still found, and the safe suite still passes.", bad: "Unexpected result.", learn: "The buggy suite fails faster than the fixed suite finishes, because it stops at the first broken sequence. A suite that passes only proves the bug was not found yet, so run bigger settings before you trust it." }] },
      ...tail("lending-invariants-lab"),
    ] },

    L4: { stages: [
      { kind: "manual", t: "Do the swap math by hand first", acct: "W5",
        say: ["Work through Constant product swaps and price impact before you read the code. You will check one number from it: a 3000 token buy moves the price about 16 times."],
        do: ["Tap Open the walkthrough, finish it, then come back."], button: "I finished the walkthrough" },
      { kind: "exps", t: "Run the attack", file: "test/OracleLab.t.sol",
        say: ["Run the three tests. Open the logs under the spot price test."],
        exps: [{ label: "Run the original project", edits: [], expect: [{ all: true }, { total: 3 }], ok: "All three tests pass.", bad: "Tap Reset all in the workbench and try again.",
          learn: "The logs show the price after the attack is close to 1 again (about 1.0045), and the attacker's profit is about 995 of token B. The price recovered, but the attacker kept the loan." }] },
      { kind: "look", t: "Trace the four steps", file: "test/OracleLab.t.sol",
        say: ["Open OracleLab.t.sol and find `_attack`. Match each step to its line."],
        look: [
          { q: "Step 1, pump: which call buys a lot of token A?", a: "`pool.swap(false, flash)`. Buying A with 3000 B pushes the pool's price of A far up." },
          { q: "Step 2, deposit and borrow: why does the lender give so much?", a: "`lender.depositAndBorrow(100 ether, 1000 ether)` values the 100 A of collateral using the pool's current spot price, which is now inflated." },
          { q: "Step 3, dump: what does `pool.swap(true, gotA)` do?", a: "It sells the A back to the pool, which pulls the price near where it started and recovers most of the flash loan." },
          { q: "Step 4, repay: what is left for the attacker?", a: "The 1000 B they borrowed from the lender, minus fees paid in swaps. The lender holds collateral worth only about 100." }] },
      { kind: "note", t: "Why does a restored price not undo the borrow?", min: 20,
        say: ["After the dump the price is back near 1. Explain why that does not undo the loan the lender already made."],
        example: "The lender only checks the price at the moment of the loan, and at that moment the price was inflated. The loan is already paid out, so putting the price back afterwards changes nothing about what the lender lost." },
      { kind: "exps", t: "Shrink the TWAP window", file: "src/OracleLab.sol",
        say: ["`TwapLender` averages the price over a window of 30 minutes. Set the window to 1 second and see whether the test still catches the attack."],
        exps: [{ label: "WINDOW = 1 second", edits: [{ file: "src/OracleLab.sol", find: "WINDOW = 30 minutes;", replace: "WINDOW = 1 seconds;" }], expect: [{ all: true }], ok: "The TWAP test still passes with a 1 second window.", bad: "Unexpected result.",
          learn: "It still passes, because the attack in this test happens inside one timestamp and so has no time weight at any window. That is a limit of the test, not proof that 1 second is safe. A short window can be skewed over a few blocks." }] },
      { kind: "note", t: "Defeat your own fix on paper", min: 30,
        say: ["Think about how an attacker could still push a TWAP over several blocks. Write one paragraph comparing the cost of that attack with a single-block flash loan, and say what minimum window you would trust."],
        example: "To move a 30 minute average the attacker must hold the pushed price for many blocks, which means arbitrageurs trade against them and each block costs real money, unlike a flash loan that is repaid in one transaction. I would not go under 30 minutes for a pool this small, and I would also cap how fast the price may change." },
      ...tail("oracle-manipulation-lab"),
    ] },

    L5: { stages: [
      { kind: "manual", t: "Get an RPC URL", say: ["Fork tests read real blockchain data, so they need a connection to an Ethereum node. The in-app runner cannot do that, so this lab is the one that needs a computer with Foundry."],
        do: ["Create a free account with an RPC provider and copy a mainnet URL.", "Keep it out of git: put it in a `.env` file and add `.env` to `.gitignore`."], button: "I have an RPC URL" },
      { kind: "manual", t: "Run the smoke test", say: ["Copy `test/ForkRepro.t.sol` into a Foundry project (see Using your own computer at the bottom of the page) and run the command."],
        do: ["Run `MAINNET_RPC_URL=<your rpc url> forge test --match-contract ForkSmoke -vvv`.", "If it passes, your fork works and the block is pinned."], button: "The smoke test passed" },
      { kind: "manual", t: "Choose a target and read the sources", say: ["Pick one training target or a public post-mortem."],
        do: ["Collect the exploit transaction hash, the block before it, the target address, and the written explanation of the root cause."], button: "I collected all four" },
      { kind: "note", t: "State the root cause before you code", min: 20, say: ["Write two sentences: what rule was broken and which call sequence broke it. If you cannot, read the post-mortem again."],
        example: "The protocol assumed its price source could not be moved inside one transaction, but a flash loan let the attacker move it. The attacker swapped to skew the price, borrowed against it, and swapped back in the same transaction." },
      { kind: "manual", t: "Fill in the five TODOs", say: ["Open ForkRepro.t.sol and replace each TODO."],
        do: ["Set FORK_BLOCK to the block before the incident.", "Set TARGET to the contract address.", "Give the attacker only the capital they really had.", "Replay the steps one call at a time."], button: "All five TODOs are filled in" },
      { kind: "manual", t: "Assert the loss in numbers", say: ["Measure the attacker's balance before and after the attack."],
        do: ["Assert a profit with `assertGt`.", "Print it with `console.log`."], button: "My test asserts the loss" },
      ...tail("fork-repro-lab", { noFiles: false }),
    ] },

    L6: { stages: [
      { kind: "exps", t: "Run the reference suite", file: "src/BetPool.sol",
        say: ["The reference is a small prediction market pool. Run its tests to see what a good suite looks like before you build your own."],
        exps: [{ label: "Run the original project", edits: [], expect: [{ all: true }, { total: 5 }], ok: "All five tests pass.", bad: "Tap Reset all in the workbench and try again.",
          learn: "Three invariants and two other tests pass. Each invariant is a rule about money that must be true after every sequence of calls." }] },
      { kind: "look", t: "Find every place money moves", file: "src/BetPool.sol",
        say: ["The first job in any money test is a list of every place value enters or leaves. Open BetPool.sol and find them."],
        look: [
          { q: "Where does money come in?", a: "`bet`, which is payable and adds the stake to the pool." },
          { q: "Where does money go out to winners?", a: "`claim`, which sends `owed(msg.sender)`." },
          { q: "Where does money go out as a fee?", a: "`withdrawFees`, which sends the accrued fee to the resolver." },
          { q: "Where is the fee taken from the pool?", a: "In `resolve`, where `fee = total * FEE_BPS / 10_000` and `netPool = total - fee`." }] },
      { kind: "note", t: "Write five properties in plain English", min: 40,
        say: ["Before any code, write five rules that must always be true for the money in your contract. Start from the reference and adapt them to your own contract.", "Examples: total paid out never exceeds total staked. A position can be claimed once. Fees never exceed the cap. A cancelled market refunds everyone fully. Nobody's funds can be locked forever."],
        example: "1. The pool balance is always at least what is still owed to winners plus unwithdrawn fees. 2. A user can claim only once. 3. The fee never exceeds 2 percent of the total staked. 4. If nobody backed the winner, everyone gets their stake back. 5. No stake can be locked once the market is resolved." },
      { kind: "manual", t: "Port it to your own contract", file: "src/BetPool.sol",
        say: ["Now do the same for your own WagerDAO betManager or any escrow you wrote.", "Use Add your own file in the workbench: paste your contract as `src/Mine.sol` and your tests as `test/Mine.t.sol`. Copy the handler and the invariant structure from the reference."],
        do: ["Create a handler for your contract that bounds every input and skips invalid actions.", "Turn each of your five properties into an `invariant_` function.", "Run the tests. If one fails, decide whether it is a real bug or a wrong property."], button: "My own suite runs" },
      { kind: "exps", t: "Seed a bug and check your suite catches it", file: "src/BetPool.sol",
        say: ["A suite that cannot fail is not testing anything. Plant three bugs in the reference pool and see which ones the suite catches. One of them may surprise you."],
        exps: [
          { label: "Bug 1: the fee is counted twice", edits: [{ file: "src/BetPool.sol", find: "feesAccrued = fee;", replace: "feesAccrued = fee * 2;" }], expect: [{ sub: "invariant_feeIsCapped", state: "fail" }], ok: "Caught. A fee invariant fails.", bad: "Unexpected result.", learn: "The fee invariant noticed that more fee is recorded than the 2 percent cap allows." },
          { label: "Bug 2: winners share the whole pool, fee included", edits: [{ file: "src/BetPool.sol", find: "netPool = total - fee;", replace: "netPool = total;" }], expect: [{ sub: "invariant_everyoneCanBePaid", state: "fail" }], ok: "Caught. The solvency invariant fails.", bad: "Unexpected result.", learn: "Winners and the fee would together claim more than the pool holds, and the solvency invariant caught it." },
          { label: "Bug 3: a user is marked as claimed only after the money is sent", edits: [{ file: "src/BetPool.sol", find: '        claimed[msg.sender] = true; // effect before interaction\n        (bool ok, ) = msg.sender.call{value: amount}("");\n        require(ok, "send failed");', replace: '        (bool ok, ) = msg.sender.call{value: amount}("");\n        require(ok, "send failed");\n        claimed[msg.sender] = true;' }], expect: [{ all: true }], ok: "Not caught. Every test still passes.", bad: "Unexpected result.", learn: "This is a real reentrancy bug and the whole suite misses it, because the handler only uses normal users who never re-enter. That is a gap in the suite. The fix is a test with an attacker contract like the one in the reentrancy lab." }] },
      { kind: "note", t: "Cover the edge cases", min: 25,
        say: ["Write the unit tests for these cases in your own suite: no winner, a draw or cancelled market, a zero stake, a very large stake, and the last claimer rounding case.", "Then write here, in your own words, which of those your suite covers and which it does not yet."],
        example: "My suite covers the no winner case and the zero stake revert. It does not yet cover the last claimer rounding case or a very large stake, which I will add using bound to push the stake near the largest value that fits." },
      ...tail("prediction-market-invariants"),
    ] },
  };

  /* every buildable lab starts by writing the project yourself, piece by piece */
  const WRITE = {
    L1: ["Build the vault, the attacker and the tests yourself.", "You write a vulnerable vault, a fixed vault, an attacker and three tests, one small piece at a time."],
    L2: ["Build the share vault and its tests yourself.", "You write a naive vault, a safer vault, and the tests that prove the inflation attack and the fix."],
    L3: ["Build the lending pool, the handler and the invariants yourself.", "You write a small lending pool, a handler that makes random valid calls, and the rules that must always hold."],
    L4: ["Build the price pool, both oracles and the attack test yourself.", "You write a pool with a spot price, a lender that trusts it, a safer lender that uses a time average, and the tests."],
    L6: ["Build the prediction market pool and its invariant suite yourself.", "You write a betting pool, a handler for it, and the three money rules that must hold after every call."],
  };
  for (const id in WRITE) if (GUIDE[id]) GUIDE[id].stages.unshift({ kind: "write", t: "Build the project yourself", file: GUIDE[id].stages[0].file, say: [WRITE[id][0], WRITE[id][1] + " Each piece is small. Type it, tap Check my code, and the app locks it in. If you are stuck, the hint button shows a plan and then the code one line at a time."] });
  /* make the lab's own step list match the guide, so progress is counted per stage */
  if (typeof LAB !== "undefined") LAB.forEach((L) => { const g = GUIDE[L.id]; if (g) L.steps = g.stages.map((s) => ({ t: s.t, d: (s.say && s.say[0]) || "" })); });
  /* the lines you added: lines that were not in the original file, comments removed */
  const newText = (orig, cur) => { const have = new Set(String(orig).split("\n").map((l) => l.trim())); return String(cur).split("\n").filter((l) => !have.has(l.trim())).join("\n").replace(/\/\/[^\n]*/g, ""); };
  return { GUIDE, newText, evalExpect: (list, res) => (list || []).every((c) => (c.none ? res && res.ok !== false && res.tests.every((t) => t.status !== "fail") : true)) && evalExpect((list || []).filter((c) => !c.none), res), applyEdits, cond };
})();
if (typeof module !== "undefined") module.exports = { LG };
