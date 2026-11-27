/* Career data part 2: finding write-up drills, skill map for the job matcher, roles, sample listings. */

/* ---------- Finding write-ups ---------- */
/* keys.* are groups of any-of terms. A field earns points for each group it hits. */
const FINDINGS = [
  {
    id: "R1", drill: "A1", bug: 1, sev: "H", level: "Beginner", from: 16, to: 18,
    brief: "Tipjar collects tips and lets the owner sweep them to their own address. You are auditing it for a client. Write the finding for the access control flaw.",
    keys: {
      title: [["setowner", "owner"], ["access", "auth", "unprotected", "missing", "anyone", "permission", "control"]],
      root: [["setowner"], ["msg.sender", "caller", "anyone", "any address", "no check", "no access", "unprotected", "missing", "no restriction"], ["owner"]],
      impact: [["drain", "steal", "sweep", "take", "lose", "loss", "withdraw"], ["tips", "funds", "eth", "ether", "balance"]],
      likely: [["anyone", "any user", "any address", "permissionless", "no privilege", "no special", "trivial", "single call", "one call", "no condition"]],
      pocFns: [["setowner"], ["sweep"]],
      pocOut: ["owner", "balance", "funds", "eth", "drain", "steal", "tips"],
      fix: [["require", "onlyowner", "modifier", "msg.sender == owner", "msg.sender==owner", "ownable", "access control", "restrict"], ["setowner"]],
    },
    model: {
      title: "Anyone can call setOwner() and take ownership, then sweep all tips",
      impact: "An attacker becomes the owner and sweeps the entire ETH balance of the contract. Every tip ever sent can be lost.",
      likely: "Certain. setOwner() is external and has no checks, so any address can do it in one transaction at the cost of gas.",
      root: "setOwner(address next) writes the owner variable without checking msg.sender. The contract treats owner as the only privileged role (it gates sweep()), so an unprotected setter hands that role to anyone.",
      poc: "1. Attacker calls tip{value: 1 wei}() so the contract holds funds (or waits for real tips).\n2. Attacker calls setOwner(attacker).\n3. Attacker calls sweep() and receives address(this).balance.\n4. The tipjar balance is now 0.",
      fix: "Add require(msg.sender == owner, \"not owner\") at the top of setOwner, or use OpenZeppelin Ownable with transferOwnership. Prefer a two-step transfer so a typo cannot lock the contract.",
    },
  },
  {
    id: "R2", drill: "A2", bug: 1, sev: "H", level: "Intermediate", from: 13, to: 19,
    brief: "Raffle players each pay 0.1 ether to enter and can refund their entry. Write the finding for the problem in refund().",
    keys: {
      title: [["refund", "raffle"], ["reentran", "re-entran", "drain", "reenter"]],
      root: [["refund"], ["call", "send", "external"], ["before", "after", "order", "pop", "remove", "update", "state", "effects"], ["reentran", "re-enter", "reenter", "re-entran", "again", "repeat", "recursive"]],
      impact: [["drain", "steal", "empty", "lose", "loss", "stolen", "all"], ["raffle", "fee", "funds", "eth", "ether", "balance", "pot", "players"]],
      likely: [["anyone", "any player", "attacker contract", "contract", "cheap", "0.1 eth", "one entry", "single entry", "low cost", "permissionless", "enter"]],
      pocFns: [["enter"], ["refund"], ["receive", "fallback"]],
      pocOut: ["drain", "balance", "empty", "steal", "repeat", "again", "profit"],
      fix: [["nonreentrant", "checks-effects-interactions", "effects", "pop", "remove", "before", "reentrancy guard", "cei"], ["refund"]],
    },
    model: {
      title: "Reentrancy in refund() lets a contract player drain the raffle pot",
      impact: "An attacker with one 0.1 ether entry can withdraw the whole contract balance, which holds every other player's entry fee.",
      likely: "High. Entering costs 0.1 ether and the attacker only needs a contract with a receive() function. No special permissions are needed.",
      root: "refund(i) sends FEE with a low-level call before it removes the player from the array (the swap and pop happens after the call). The player's entry is still valid while their receive() runs, so they can call refund(i) again and again.",
      poc: "1. Attacker deploys a contract that calls enter{value: 0.1 ether}() and stores its index.\n2. Honest players enter, so the raffle holds more ETH.\n3. Attacker calls refund(i). In receive() the attacker calls refund(i) again while players[i] still equals the attacker.\n4. This repeats until the contract balance is zero.",
      fix: "Remove the player first (swap and pop), then send ETH, and add a nonReentrant guard. Better, record refunds and let players pull them.",
    },
  },
  {
    id: "R3", drill: "A3", bug: 3, sev: "H", level: "Advanced", from: 39, to: 42,
    brief: "StakePool uses tokenValue() to price a reward token in other modules that pay out rewards. Write the finding for the way tokenValue() gets its price.",
    keys: {
      title: [["tokenvalue", "oracle", "price", "reserves", "getreserves"], ["manipul", "spot", "flash"]],
      root: [["getreserves", "reserves", "spot"], ["ratio", "price", "instant", "current", "single", "one pool", "live"], ["manipul", "flash loan", "swap", "move", "skew"]],
      impact: [["inflat", "overpay", "drain", "steal", "lose", "loss", "mispric", "wrong", "excess"], ["reward", "funds", "value", "stake", "pool", "eth"]],
      likely: [["flash loan", "single transaction", "one transaction", "same transaction", "no capital", "cheap", "permissionless", "anyone"]],
      pocFns: [["getreserves", "swap", "pair"], ["tokenvalue"]],
      pocOut: ["price", "value", "profit", "drain", "borrow", "overpay"],
      fix: [["twap", "chainlink", "time-weighted", "time weighted", "feed", "oracle"]],
    },
    model: {
      title: "tokenValue() uses a pool's spot reserves, so its price can be manipulated with a flash loan",
      impact: "Anything that pays out or accounts using tokenValue() can be made to use an arbitrary price. An attacker can inflate their rewards or deflate someone else's and drain the pool's funds.",
      likely: "High. The attack needs a flash loan and one swap, in a single transaction, with no special permissions and almost no capital.",
      root: "tokenValue() returns amount * r1 / r0 from getReserves() of one pair. Reserves change with every swap, so the price is whatever the pool says at that moment. The caller can move it inside the same transaction.",
      poc: "1. Attacker flash-borrows a large amount of token0 and swaps it into the pair, skewing the reserve ratio.\n2. Attacker calls the function that uses tokenValue() while the price is skewed.\n3. Attacker swaps back and repays the flash loan.\n4. Attacker keeps the difference as profit.",
      fix: "Use a Chainlink style feed with staleness checks or a TWAP over a long enough window. Do not read spot reserves for any value that moves funds.",
    },
  },
  {
    id: "R4", drill: "A4", bug: 2, sev: "H", level: "Advanced", from: 32, to: 36,
    brief: "SignedVault lets users claim credit that an off-chain signer approved. Write the finding for the claim() signature check.",
    keys: {
      title: [["claim", "signature", "ecrecover", "signed"], ["replay", "nonce", "reuse", "repeat"]],
      root: [["nonce", "replay", "reuse", "repeat", "same signature", "used"], ["digest", "hash", "message", "msg.sender", "amount", "chain", "contract address", "chainid", "domain"]],
      impact: [["unlimited", "repeat", "mint", "inflate", "drain", "steal", "credit", "loss"], ["credit", "tokens", "funds", "vault"]],
      likely: [["anyone", "any user", "valid signature", "once", "single signature", "one signature", "permissionless", "trivial", "any claimant"]],
      pocFns: [["claim"], ["signature", "sig", "v, r, s", "v r s", "signer"]],
      pocOut: ["credit", "drain", "twice", "again", "repeat", "unlimited"],
      fix: [["nonce"], ["chainid", "chain id", "address(this)", "eip-712", "eip712", "domain", "used", "mapping"]],
    },
    model: {
      title: "claim() signatures can be replayed, allowing unlimited credit",
      impact: "A user who receives one valid signature can claim the same amount repeatedly and credit themselves without limit, then withdraw tokens that belong to other depositors.",
      likely: "High. Any claimant holding a single valid signature can do it with ordinary transactions. The signature is also valid on any other deployment that shares the signer.",
      root: "The signed digest is keccak256(msg.sender, amount) only. It contains no nonce, no contract address and no chain id, and the contract does not record that a signature was used, so the same (v, r, s) verifies every time.",
      poc: "1. The signer issues one signature for (alice, 100).\n2. Alice calls claim(100, v, r, s) and her credit becomes 100.\n3. Alice calls claim(100, v, r, s) again with the same signature.\n4. Her credit is now 200, and she can repeat this until the vault is drained.",
      fix: "Sign an EIP-712 typed message that includes a per-user nonce, the contract address and block.chainid, mark each nonce used, and add an expiry.",
    },
  },
  {
    id: "R5", drill: "A5", bug: 1, sev: "H", level: "Expert", from: 18, to: 23,
    brief: "ShareVault mints shares for ETH deposits. Write the finding for the way deposit() prices shares.",
    keys: {
      title: [["deposit", "vault", "share", "shares"], ["inflat", "donation", "first depositor", "rounding", "zero shares", "manipul"]],
      root: [["balance", "totalassets", "donat", "direct"], ["share", "shares", "price", "rate"], ["round", "zero", "first", "1 wei", "manipul"]],
      impact: [["steal", "lose", "loss", "drain", "zero shares", "take"], ["depositor", "user", "funds", "deposit"]],
      likely: [["first depositor", "empty", "front-run", "frontrun", "anyone", "permissionless", "before", "attacker", "mempool"]],
      pocFns: [["deposit"], ["redeem"], ["donat", "transfer", "send", "selfdestruct", "receive"]],
      pocOut: ["profit", "steal", "zero", "lose", "drain"],
      fix: [["virtual", "offset", "dead shares", "burn", "minimum", "min shares", "minshares", "revert"], ["share", "shares", "deposit"]],
    },
    model: {
      title: "First depositor can inflate the share price and steal later deposits (vault inflation)",
      impact: "A later depositor can receive zero or far too few shares and lose most or all of their deposit to the attacker, who redeems it.",
      likely: "High on a new or empty vault. The attacker needs 1 wei plus a donation, and can front-run the first real deposit.",
      root: "deposit() prices shares from the vault's ETH balance (totalAssets) and rounds down. The balance includes unsolicited donations, so the share price can be raised without minting shares, and a later deposit rounds down to zero or one share.",
      poc: "1. Attacker deposits 1 wei and receives 1 share.\n2. Attacker sends 10 ether directly to the vault (receive()), so assets are 10 ether + 1 wei with 1 share.\n3. Victim calls deposit with 10 ether and receives 10e18 * 1 / (10e18) which rounds to 0 or 1 share.\n4. Attacker calls redeem and takes the victim's ETH.",
      fix: "Use virtual shares and assets (an offset) or mint dead shares on the first deposit, revert when minted == 0, and let depositors pass a minimum shares value.",
    },
  },
  {
    id: "R6", drill: "A2", bug: 3, sev: "M", level: "Intermediate", from: 21, to: 30,
    brief: "pickWinner() pays every player a small rebate before paying the winner. Write the finding for the payout loop. Think carefully about severity.",
    keys: {
      title: [["pickwinner", "loop", "payout", "transfer", "rebate"], ["dos", "denial", "gas", "revert", "block", "stuck", "unbounded"]],
      root: [["loop", "for", "array", "players"], ["transfer", "revert", "gas", "unbounded"], ["one", "single", "any", "fail"]],
      impact: [["block", "stuck", "frozen", "dos", "denial", "cannot", "prevent"], ["draw", "pickwinner", "prize", "funds", "raffle"]],
      likely: [["anyone", "cheap", "one entry", "single player", "contract", "0.1 eth", "players", "grow", "gas limit", "permissionless"]],
      pocFns: [["enter"], ["pickwinner"], ["revert", "receive", "fallback"]],
      pocOut: ["revert", "block", "stuck", "frozen", "cannot", "dos"],
      fix: [["pull", "withdraw", "claim", "mapping", "batch", "pagination", "avoid loop", "unbounded"]],
    },
    model: {
      title: "A single reverting player can block pickWinner() forever (denial of service)",
      impact: "The draw can be blocked permanently, so the prize is never paid and every entry fee stays locked. Players can still get refunds, so funds are not necessarily lost, which is why this is Medium and not High.",
      likely: "Medium to high. A malicious player only needs one 0.1 ether entry from a contract that reverts in receive(). Even with no attacker, a large enough player list exceeds the block gas limit.",
      root: "pickWinner() loops over all players and pays each with transfer(). One failing transfer reverts the whole function, and an unbounded loop eventually costs more gas than a block allows.",
      poc: "1. Attacker deploys a contract whose receive() always reverts and calls enter{value: 0.1 ether}() from it.\n2. Other players enter until there are at least 3 players.\n3. Anyone calls pickWinner(). The loop reaches the attacker and transfer() reverts.\n4. Every future call to pickWinner() reverts the same way.",
      fix: "Do not push payments in a loop. Let each player pull their rebate with a withdraw function, keep the winner payout separate, and never iterate over an unbounded array.",
    },
  },
  {
    id: "R7", drill: "A4", bug: 1, sev: "M", level: "Advanced", from: 27, to: 30,
    brief: "SignedVault accepts any ERC-20 token and credits users for what they deposit. Write the finding for deposit().",
    keys: {
      title: [["deposit", "fee", "transfer", "credit"], ["fee-on-transfer", "fee on transfer", "deflationary", "accounting", "insolv", "mismatch"]],
      root: [["amount", "credit"], ["balance", "received", "actual", "difference", "before", "after"], ["fee", "deflation", "transfer"]],
      impact: [["insolv", "shortfall", "cannot withdraw", "lose", "loss", "unable", "drain", "short"], ["last", "users", "depositors", "funds", "vault", "tokens"]],
      likely: [["token", "fee", "whitelist", "any token", "depends", "if the token", "only if", "when the token", "permissionless"]],
      pocFns: [["deposit"], ["credit"]],
      pocOut: ["short", "insolv", "less", "cannot", "loss"],
      fix: [["balance"], ["before", "after", "difference", "delta", "received"]],
    },
    model: {
      title: "deposit() credits the requested amount, not the amount received (fee-on-transfer tokens break accounting)",
      impact: "With a token that takes a fee on transfer, the vault records more credit than tokens it holds. The last users to withdraw cannot be paid and the vault is insolvent.",
      likely: "Medium. It requires the vault to be used with such a token, which depends on which tokens are allowed. If the token is arbitrary, any depositor can trigger it.",
      root: "deposit(amount) calls transferFrom and then adds amount to credit[msg.sender], assuming the vault received exactly amount. A token that charges a fee delivers less.",
      poc: "1. Use a token that takes 2 percent on every transfer.\n2. Ten users each call deposit(1000). The vault receives 980 each, 9,800 in total, but credits 10,000.\n3. The first nine users withdraw 1,000 each.\n4. The tenth user can only withdraw 800 of their 1,000 credit.",
      fix: "Measure the vault's token balance before and after the transfer and credit the difference, or restrict the vault to a vetted token list.",
    },
  },
];
FINDINGS.forEach((f) => { f.points = { title: 5, sev: 15, impact: 15, likely: 10, root: 20, poc: 20, fix: 15 }; });

/* ---------- Skill map for the job matcher ---------- */
/* re is a case-insensitive regex source. links point to dojo content. out means the dojo does not train it. */
const SKILLS = [
  { k: "solidity", label: "Solidity and smart contracts", re: "solidity|smart contract", links: { q: ["1.1", "1.4", "1.9", "2.5", "3.1", "3.8"] } },
  { k: "foundry", label: "Foundry and forge testing", re: "foundry|forge\\b|\\bcast\\b|\\banvil\\b", links: { q: ["1.10", "2.10", "2.11", "3.14", "5.14"], lab: ["L1", "L2", "L3", "L4", "L5", "L6"] } },
  { k: "fuzz", label: "Fuzz and invariant testing", re: "fuzz|invariant|property[- ]based|echidna|medusa", links: { q: ["3.13", "4.12", "4.13", "5.8"], lab: ["L2", "L3", "L6"] } },
  { k: "fork", label: "Fork testing and exploit reproduction", re: "fork(ed|ing)? test|mainnet fork|reproduc|proof[- ]of[- ]concept|\\bpoc\\b", links: { q: ["5.6", "5.14"], lab: ["L5"] } },
  { k: "testing", label: "Unit testing and coverage", re: "unit test|test coverage|test suite|testing", links: { q: ["1.10", "2.10", "2.11", "3.14"], lab: ["L1"] } },
  { k: "reentrancy", label: "Reentrancy", re: "reentran|re-entran", links: { q: ["2.2", "2.3", "3.2", "4.11", "5.2", "5.6", "5.9"], lab: ["L1"], arena: ["A2"] } },
  { k: "access", label: "Access control", re: "access control|authoriz|permission|role[- ]based|ownable", links: { q: ["1.2", "1.3", "2.7"], arena: ["A1"], find: ["R1"] } },
  { k: "arith", label: "Arithmetic, rounding and precision", re: "overflow|rounding|precision|fixed[- ]point|math", links: { q: ["1.5", "5.1"], acct: ["W1"] } },
  { k: "oracle", label: "Oracles and price manipulation", re: "oracle|chainlink|twap|price feed|flash[- ]?loan", links: { q: ["4.5", "4.6"], lab: ["L4"], acct: ["W5"], arena: ["A3"], find: ["R3"] } },
  { k: "erc4626", label: "ERC-4626 and vault share math", re: "4626|vault|shares|yield", links: { q: ["4.7", "5.7"], lab: ["L2"], acct: ["W1", "W2"], arena: ["A5"], find: ["R5"] } },
  { k: "amm", label: "AMMs and DEX math", re: "\\bamm\\b|uniswap|dex\\b|liquidity pool|constant product|curve", links: { acct: ["W5"], lab: ["L4"] } },
  { k: "lending", label: "Lending, collateral and liquidation", re: "lending|borrow|liquidat|collateral|aave|compound|morpho", links: { acct: ["W3", "W4", "W8"], lab: ["L3"] } },
  { k: "staking", label: "Staking and reward accounting", re: "staking|rewards?|farm|gauge", links: { acct: ["W6"], arena: ["A3"] } },
  { k: "defi", label: "DeFi protocol knowledge", re: "defi|decentralized finance|protocol", links: { acct: ["W1", "W2", "W3", "W4", "W5", "W6", "W8"] } },
  { k: "tokens", label: "ERC-20 and token behavior", re: "erc-?20|token standard|erc-?721|erc-?1155|\\btokens?\\b", links: { q: ["3.1", "3.8", "5.4", "5.5", "5.11"], acct: ["W7"], find: ["R7"] } },
  { k: "proxy", label: "Proxies and upgradeability", re: "proxy|proxies|upgradeab|uups|transparent|delegatecall|diamond", links: { q: ["3.6", "4.3", "4.4", "4.10"], arena: ["A6"] } },
  { k: "sigs", label: "Signatures, EIP-712 and permit", re: "signature|eip-?712|permit|ecrecover|replay", links: { q: ["3.5", "3.9"], arena: ["A4"], find: ["R4"] } },
  { k: "gov", label: "Governance and timelocks", re: "governance|timelock|multisig|dao\\b|voting", links: { q: ["4.8", "4.9"], arena: ["A6"] } },
  { k: "mev", label: "MEV, front-running and slippage", re: "\\bmev\\b|front-?run|sandwich|slippage", links: { q: ["3.11"], arena: ["A5"] } },
  { k: "dos", label: "Denial of service", re: "denial of service|\\bdos\\b|griefing", links: { q: ["4.1", "4.2"], arena: ["A2"], find: ["R6"] } },
  { k: "gas", label: "Gas optimization", re: "gas (optimi[sz]|cost|efficien)|optimi[sz]ation|storage packing", links: { q: ["3.7", "3.10"] } },
  { k: "audit", label: "Auditing and security review", re: "audit|security (review|research)|vulnerabilit|bug bount|code review|contest", links: { arena: ["A1", "A2", "A3", "A4", "A5", "A6"], q: ["5.12"] } },
  { k: "report", label: "Writing findings and reports", re: "report|finding|write[- ]?up|documentation|communicat", links: { find: ["R1", "R2", "R3", "R4", "R5", "R6", "R7"], q: ["5.12"] } },
  { k: "random", label: "Randomness and VRF", re: "randomness|\\bvrf\\b", links: { q: ["3.3"] } },
  { k: "wallets", label: "Wallet, approval and phishing risks", re: "phishing|approval|allowance|wallet", links: { q: ["2.4", "3.8", "3.9"] } },
  { k: "hardhat", label: "Hardhat", re: "hardhat", out: "Not in the dojo. Foundry skills transfer. Port one lab project to Hardhat (TypeScript tests with ethers) and keep both in the repo." },
  { k: "ts", label: "TypeScript, ethers or viem", re: "typescript|ethers|viem|web3\\.js|javascript", out: "Not in the dojo. Build a small script that reads and writes one of your lab contracts with viem or ethers." },
  { k: "static", label: "Slither and static analysis", re: "slither|static analysis|mythril|semgrep|aderyn", out: "Not in the dojo. Run Slither on each lab project, triage every finding in your README, and note which were false positives." },
  { k: "formal", label: "Formal verification", re: "formal verification|certora|halmos|symbolic", out: "Not in the dojo. Start with Halmos or the Certora free tier on the L2 vault property." },
  { k: "rust", label: "Rust, Solana or Anchor", re: "\\brust\\b|solana|anchor\\b|\\bsvm\\b", out: "Not in the dojo. This is a separate track. Do a Solana security course and treat it as its own roadmap." },
  { k: "move", label: "Move, Sui or Aptos", re: "\\bmove\\b|\\bsui\\b|aptos", out: "Not in the dojo. Separate language and security model." },
  { k: "l2", label: "L2s and rollups", re: "layer ?2|\\bl2\\b|rollup|optimism|arbitrum|\\bbase\\b|zksync", out: "Partly outside the dojo. Read the differences: sequencer risk, gas pricing, block timestamps, and address aliasing." },
  { k: "yul", label: "Assembly and Yul", re: "assembly|\\byul\\b|\\bevm\\b opcodes?|bytecode", out: "Not in the dojo beyond a few snippets. Work through a Yul tutorial and rewrite one lab function in assembly." },
  { k: "bridge", label: "Bridges and cross-chain", re: "bridge|cross-?chain|layerzero|ccip|wormhole", out: "Not in the dojo. Read 3 bridge post-mortems and write what rule was broken in each." },
  { k: "aa", label: "Account abstraction (ERC-4337)", re: "4337|account abstraction|paymaster|smart account", out: "Not in the dojo. Read the ERC-4337 spec and the bundler flow, then audit a sample account." },
  { k: "zk", label: "Zero knowledge", re: "zero[- ]knowledge|\\bzk\\b|circom|snark|stark", out: "Not in the dojo. A separate specialty." },
  { k: "git", label: "Git, CI and code review", re: "\\bgit\\b|github|\\bci\\b|pull request|code review", out: "Covered by shipping the Lab repos. Add a GitHub Actions workflow that runs forge test." },
  { k: "deploy", label: "Deployment scripts and verification", re: "deploy|forge script|etherscan|verification", out: "Not in the dojo. Write a forge script that deploys a lab contract to a testnet and verify it." },
  { k: "nft", label: "NFTs (ERC-721 and ERC-1155)", re: "\\bnft|erc-?721|erc-?1155", out: "Partly outside the dojo. Read the receiver hook rules and the reentrancy risk in safeMint." },
];

/* ---------- Roles ---------- */
const AREAS = [
  { k: "A", name: "Solidity and EVM fundamentals", short: "Fundamentals", how: "Mastery of all non-security lessons that are not Foundry test lessons." },
  { k: "B", name: "Security knowledge", short: "Security", how: "Mastery of every security lesson, across all 29 vulnerability classes." },
  { k: "C", name: "Foundry and testing", short: "Foundry", how: "Half from the nine test-writing lessons, half from your three best Lab projects." },
  { k: "D", name: "DeFi accounting and protocol math", short: "DeFi math", how: "Sixty percent from the eight DeFi math walkthroughs, forty percent from related lessons." },
  { k: "E", name: "Audit practice under time", short: "Auditing", how: "Best detection score on each Arena drill. Later drills count more. Untried drills count as zero." },
  { k: "F", name: "Writing findings", short: "Reporting", how: "Best score on each of the seven finding write-ups. Untried ones count as zero." },
  { k: "G", name: "Portfolio proof", short: "Portfolio", how: "Your three best Lab projects: checklist, README quality and a public repo link." },
  { k: "H", name: "Retention and consistency", short: "Retention", how: "Share of finished lessons that survived review, overdue reviews, and active days in the last 14." },
];

const ROLES = [
  { id: "engineer", name: "Smart contract engineer", blurb: "Builds and tests protocols. Wants strong Solidity, Foundry and shipped code.", w: { A: 16, B: 16, C: 18, D: 10, E: 6, F: 4, G: 22, H: 8 }, auditCap: 72, reportCap: 78 },
  { id: "auditor", name: "Auditor or security researcher", blurb: "Finds and reports bugs. Wants breadth of vulnerabilities, audit speed and clear write-ups.", w: { A: 8, B: 28, C: 12, D: 12, E: 20, F: 12, G: 4, H: 4 }, auditCap: 60, reportCap: 65 },
  { id: "defi", name: "DeFi protocol engineer", blurb: "Builds lending, AMM and vault code. Wants accounting fluency and invariant testing.", w: { A: 10, B: 16, C: 14, D: 24, E: 8, F: 4, G: 16, H: 8 }, auditCap: 72, reportCap: 78 },
];

const JOB_SAMPLES = [
  {
    id: "s1", name: "Sample: Smart contract engineer",
    text: "Smart Contract Engineer\n\nResponsibilities\n- Design, build and test Solidity smart contracts for a DeFi lending protocol\n- Write unit, fuzz and invariant tests in Foundry\n- Work with auditors and fix security vulnerabilities\n\nRequirements\n- 2+ years of Solidity experience\n- Strong understanding of reentrancy, access control and oracle manipulation\n- Experience with Foundry and fork tests\n- Understanding of ERC-20 and ERC-4626 vaults\n- Experience with upgradeable proxies\n- Git and code review\n\nNice to have\n- Hardhat and TypeScript\n- Experience with Slither or Echidna\n- Formal verification (Certora or Halmos)",
  },
  {
    id: "s2", name: "Sample: Smart contract auditor",
    text: "Junior Smart Contract Auditor\n\nWhat you will do\n- Review smart contracts and find vulnerabilities\n- Write clear audit reports and findings with proof of concept tests\n- Take part in audit contests and bug bounties\n\nRequirements\n- Solid Solidity and EVM knowledge\n- Experience with common vulnerabilities: reentrancy, signature replay, denial of service, front-running and MEV\n- Foundry for writing PoCs\n- Understanding of proxies, delegatecall and governance risks\n- Strong written communication\n\nNice to have\n- Rust and Solana\n- L2 and bridge knowledge",
  },
  {
    id: "s3", name: "Sample: DeFi protocol engineer",
    text: "DeFi Protocol Engineer\n\nRequirements\n- Strong Solidity, Foundry and fuzz testing skills\n- Deep understanding of AMMs, lending, liquidation and staking reward accounting\n- Experience with Chainlink oracles and TWAP\n- Knowledge of flash loan attacks and price manipulation\n- ERC-4626 vault design\n- Gas optimization\n\nBonus\n- Account abstraction (ERC-4337)\n- Cross-chain and bridges\n- Yul and assembly",
  },
];

const EFFORT = { q: 8, lab: 150, acct: 15, arena: 10, find: 20 }; /* typical minutes, used to rank next steps */
