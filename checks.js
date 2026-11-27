/* Structural checks for every "write code" question.
   Each check tests ONE requirement that the prompt states, inside the function it belongs to,
   and accepts any equivalent way of writing it (names, ordering of operands, if/revert vs require, ...).
   Loaded after more.js. Nothing is compiled; these are structure checks on the comment-stripped source. */

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mask = (s) => s.replace(/"(?:[^"\\]|\\.)*"/g, (m) => '"' + "_".repeat(m.length - 2) + '"');

function getFn(n, kw, name) {
  const m = mask(n);
  const re = new RegExp(kw === "constructor" || kw === "receive" ? "\\b" + kw + "\\s*\\(" : "\\b" + kw + "\\s+" + esc(name) + "\\b", "g");
  let hit, fallback = null;
  while ((hit = re.exec(m))) {
    let p = 0, open = -1, i = hit.index + hit[0].length;
    for (; i < m.length; i++) {
      const ch = m[i];
      if (ch === "(") p++;
      else if (ch === ")") p--;
      else if (p <= 0 && ch === "{") { open = i; break; }
      else if (p <= 0 && ch === ";") break;
    }
    if (open < 0) { if (!fallback) fallback = { head: n.slice(hit.index, i), body: "" }; continue; }
    let d = 0, close = -1;
    for (let j = open; j < m.length; j++) {
      if (m[j] === "{") d++;
      else if (m[j] === "}") { d--; if (d === 0) { close = j; break; } }
    }
    if (close < 0) continue;
    return { head: n.slice(hit.index, open), body: n.slice(open + 1, close) };
  }
  return fallback;
}
function allFns(n) {
  const out = [], seen = new Set(), re = /\bfunction\s+(\w+)/g;
  let m;
  while ((m = re.exec(n))) { if (seen.has(m[1])) continue; seen.add(m[1]); const f = getFn(n, "function", m[1]); if (f) out.push(Object.assign({ name: m[1] }, f)); }
  return out;
}
const LOC = /^(memory|calldata|storage|payable)$/;
function params(head) {
  const m = /\(([^)]*)\)/.exec(head);
  if (!m || !m[1].trim()) return [];
  return m[1].split(",").map((x) => { const t = x.trim().split(/\s+/).filter((w) => !LOC.test(w)); return { type: t[0], name: t[t.length - 1] }; });
}
function retName(head) {
  const m = /returns\s*\(([^)]*)\)/.exec(head);
  if (!m) return null;
  const t = m[1].trim().split(/\s+/).filter((w) => !LOC.test(w));
  return t.length > 1 ? t[t.length - 1] : null;
}
function seq(s, res) {
  let pos = 0;
  for (const r of res) {
    const re = new RegExp(r.source, "g");
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) return false;
    pos = m.index + Math.max(1, m[0].length);
  }
  return true;
}
const rx = (src) => new RegExp(src);
const T = (l, t) => ({ l, t });
const fnT = (l, name, f, kw) => T(l, (n) => { const x = getFn(n, kw || "function", name); return !!x && !!f(x, n); });

const VIS = /\b(external|public)\b/;
const MUTATES = (head) => !/\b(view|pure)\b/.test(head);

/* msg.sender must equal `who`, written as require(...) or if (...) revert */
function guardSrc(who, err) {
  const w = esc(who);
  const e = err ? "\\s+" + err + "\\s*\\(" : "\\b";
  return String.raw`(require\s*\(\s*(msg\.sender\s*==\s*${w}|${w}\s*==\s*msg\.sender)\b|if\s*\(\s*(msg\.sender\s*!=\s*${w}|${w}\s*!=\s*msg\.sender|!\s*\(\s*(msg\.sender\s*==\s*${w}|${w}\s*==\s*msg\.sender)\s*\))\s*\)\s*(\{\s*)?revert${e})`;
}
function guarded(n, name, who) {
  const f = getFn(n, "function", name);
  if (!f) return false;
  const g = rx(guardSrc(who));
  if (g.test(f.body)) return true;
  for (const w of f.head.match(/\b\w+\b/g) || []) {
    const md = getFn(n, "modifier", w);
    if (md && g.test(md.body) && /_\s*;/.test(md.body)) return true;
  }
  return false;
}
/* a low-level send whose success flag is checked afterwards */
function successChecked(body) {
  const m = /\(\s*bool\s+(\w+)\s*,[^)]*\)\s*=\s*[^;]*\.call\s*\{/.exec(body);
  if (!m) return false;
  return rx(String.raw`(require\s*\(\s*${esc(m[1])}\b|if\s*\(\s*!\s*${esc(m[1])}\s*\)\s*(\{\s*)?revert\b)`).test(body.slice(m.index));
}
/* pay out a mapping entry in full: read, zero, then send */
function payout(body, M) {
  const mm = esc(M);
  const loc = rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*${mm}\s*;`).exec(body);
  if (!loc) return { read: false };
  const v = esc(loc[2]);
  const zero = rx(String.raw`(${mm}\s*=\s*0\s*;|delete\s+${mm}\s*;)`).exec(body.slice(loc.index + loc[0].length));
  const send = rx(String.raw`(msg\.sender|payable\s*\(\s*msg\.sender\s*\))\s*\.(call\s*\{\s*value\s*:\s*${v}\s*\}\s*\(\s*""\s*\)|transfer\s*\(\s*${v}\s*\)|send\s*\(\s*${v}\s*\))`).exec(body);
  const zeroAt = zero ? loc.index + loc[0].length + zero.index : -1;
  return { read: true, send: !!send, zeroFirst: !!zero && !!send && zeroAt < send.index, call: !!send && /\.call/.test(send[0]) };
}
const mname = (n) => { const m = /mapping\s*\(\s*address\s*=>\s*uint(?:256)?\s*\)\s*(?:(?:public|private|internal)\s+)?(\w+)\s*;/.exec(n); return m && m[1]; };

/* storage slot counting for struct packing */
function tsize(t) {
  let m;
  if ((m = /^u?int(\d*)$/.exec(t))) return (parseInt(m[1], 10) || 256) / 8;
  if (t === "bool") return 1;
  if (t === "address") return 20;
  if ((m = /^bytes(\d+)$/.exec(t))) return parseInt(m[1], 10);
  return 32;
}
function slotCount(sizes) {
  let slots = 0, used = 0;
  for (const s of sizes) {
    if (used + s > 32) { slots++; used = 0; }
    if (s === 32) { if (used > 0) { slots++; used = 0; } slots++; } else used += s;
  }
  return slots + (used > 0 ? 1 : 0);
}
function structFields(n, name) {
  const m = rx(String.raw`struct\s+${esc(name)}\s*\{([^}]*)\}`).exec(n);
  if (!m) return null;
  return m[1].split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const t = x.split(/\s+/); return { type: t[0], name: t[1] }; });
}


/* ---- helpers for the Foundry test questions ---- */
function contractText(n, name) {
  const m = mask(n);
  const hit = new RegExp("\\bcontract\\s+" + esc(name) + "\\b").exec(m);
  if (!hit) return "";
  const open = m.indexOf("{", hit.index);
  if (open < 0) return "";
  let d = 0;
  for (let j = open; j < m.length; j++) {
    if (m[j] === "{") d++;
    else if (m[j] === "}") { d--; if (d === 0) return n.slice(open + 1, j); }
  }
  return "";
}
const testFns = (n) => allFns(n).filter((f) => /^test/.test(f.name) && VIS.test(f.head));
/* assertEq(a, b) in either order, with an optional message */
const eqSrc = (a, b) => String.raw`assertEq\s*\(\s*(${a}\s*,\s*${b}|${b}\s*,\s*${a})(\s*,\s*"[^"]*")?\s*\)`;
const ETH = (k) => String.raw`(${k}\s*ether|${k}e18)`;
const prankSrc = (who) => String.raw`vm\.(start)?[pP]rank\s*\(\s*${who}\s*\)`;

/* ---------------------------------------------------------------- the checks */
const CHECKS = {
  "1.1": [
    T("Declares `uint256 public count`", (n) => /\buint(256)?\s+public\s+count\s*(=\s*0\s*)?;/.test(n)),
    fnT("`increment()` can be called from outside and changes state", "increment", (x) => VIS.test(x.head) && MUTATES(x.head)),
    fnT("`increment()` adds exactly 1 to `count`", "increment", (x) => /(\bcount\s*(\+\+|\+=\s*1)\s*;|\+\+\s*count\s*;|\bcount\s*=\s*count\s*\+\s*1\s*;)/.test(x.body)),
  ],

  "1.3": [
    T("`setOwner` rejects callers who are not the current owner (modifier or inline check)", (n) => guarded(n, "setOwner", "owner")),
    fnT("`setOwner` is still callable and still sets `owner` to the new address", "setOwner", (x) => { const p = params(x.head)[0]; return !!p && VIS.test(x.head) && rx(String.raw`\bowner\s*=\s*${esc(p.name)}\s*;`).test(x.body); }),
    T("`withdrawAll` is still restricted to the owner", (n) => guarded(n, "withdrawAll", "owner")),
    fnT("`withdrawAll` still sends out the contract balance", "withdrawAll", (x) => /address\s*\(\s*this\s*\)\s*\.balance/.test(x.body)),
  ],

  "1.4": [
    T("Declares a `mapping(address => uint256)` for balances", (n) => !!mname(n)),
    fnT("`deposit()` is `payable` and callable from outside", "deposit", (x) => VIS.test(x.head) && /\bpayable\b/.test(x.head) && params(x.head).length === 0),
    T("`deposit()` credits `msg.value` to the sender's entry with `+=`", (n) => { const m = mname(n), f = getFn(n, "function", "deposit"); if (!m || !f) return false; const M = esc(m) + String.raw`\s*\[\s*msg\.sender\s*\]`; return rx(String.raw`${M}\s*\+=\s*msg\.value\s*;|${M}\s*=\s*${M}\s*\+\s*msg\.value\s*;`).test(f.body); }),
    fnT("`myBalance()` is a `view` that returns a `uint256`", "myBalance", (x) => VIS.test(x.head) && /\bview\b/.test(x.head) && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
    T("`myBalance()` returns the caller's entry", (n) => { const m = mname(n), f = getFn(n, "function", "myBalance"); if (!m || !f) return false; const M = esc(m) + String.raw`\s*\[\s*msg\.sender\s*\]`; const r = retName(f.head); return rx(String.raw`return\s+${M}\s*;`).test(f.body) || (!!r && rx(String.raw`\b${esc(r)}\s*=\s*${M}\s*;`).test(f.body)); }),
  ],

  "1.6": [
    T("Declares `error NotOwner()`", (n) => /\berror\s+NotOwner\s*\(\s*\)\s*;/.test(n)),
    T("Declares `event Signed(address indexed who, string message)`", (n) => /\bevent\s+Signed\s*\(\s*address\s+indexed\s+\w+\s*,\s*string\s+(memory\s+)?\w+\s*\)\s*;/.test(n)),
    fnT("`sign(string calldata message)` is callable from outside", "sign", (x) => VIS.test(x.head) && params(x.head).length === 1 && params(x.head)[0].type === "string"),
    fnT("`sign` emits `Signed(msg.sender, message)`", "sign", (x) => { const p = params(x.head)[0]; return !!p && rx(String.raw`emit\s+Signed\s*\(\s*msg\.sender\s*,\s*${esc(p.name)}\s*\)`).test(x.body); }),
    fnT("`transferOwnership(address newOwner)` is callable from outside", "transferOwnership", (x) => VIS.test(x.head) && params(x.head).length === 1 && params(x.head)[0].type === "address"),
    fnT("`transferOwnership` reverts with `NotOwner()` unless the caller is the owner", "transferOwnership", (x) => rx(String.raw`(if\s*\(\s*(msg\.sender\s*!=\s*owner|owner\s*!=\s*msg\.sender|!\s*\(\s*(msg\.sender\s*==\s*owner|owner\s*==\s*msg\.sender)\s*\))\s*\)\s*(\{\s*)?revert\s+NotOwner\s*\(\s*\)|require\s*\(\s*(msg\.sender\s*==\s*owner|owner\s*==\s*msg\.sender)\s*,\s*NotOwner\s*\(\s*\)\s*\))`).test(x.body)),
    fnT("`transferOwnership` then sets `owner` to the new address", "transferOwnership", (x) => { const p = params(x.head)[0]; return !!p && rx(String.raw`\bowner\s*=\s*${esc(p.name)}\s*;`).test(x.body); }),
  ],

  "1.9": [
    T("`interface IShape` declares `area()` as `external view returns (uint256)`", (n) => /\binterface\s+IShape\s*\{\s*function\s+area\s*\(\s*\)\s*external\s+view\s+returns\s*\(\s*uint(256)?(\s+\w+)?\s*\)\s*;\s*\}/.test(n)),
    T("`contract Square is IShape`", (n) => /\bcontract\s+Square\s+is\s+IShape\b/.test(n)),
    T("`side` is a public immutable `uint256`", (n) => /\buint(256)?\s+(public\s+immutable|immutable\s+public)\s+side\s*;/.test(n)),
    fnT("The constructor takes the side and assigns it to `side`", "constructor", (x) => { const p = params(x.head); return p.length === 1 && /^uint(256)?$/.test(p[0].type) && rx(String.raw`\bside\s*=\s*${esc(p[0].name)}\s*;`).test(x.body); }, "constructor"),
    fnT("`Square` implements `area()` as `view`, callable from outside, with a body", "area", (x) => VIS.test(x.head) && /\bview\b/.test(x.head) && x.body.trim().length > 0),
    fnT("`area()` returns `side * side`", "area", (x) => /(return|=)\s*side\s*(\*\s*side|\*\*\s*2)\s*;/.test(x.body)),
  ],

  "2.1": [
    T("`owner` is a public immutable `address`", (n) => /\baddress\s+(public\s+immutable|immutable\s+public)\s+owner\s*;/.test(n)),
    fnT("The constructor sets `owner = msg.sender`", "constructor", (x) => params(x.head).length === 0 && /\bowner\s*=\s*msg\.sender\s*;/.test(x.body), "constructor"),
    fnT("`receive()` is `external payable` so plain ETH transfers are accepted", "receive", (x) => /\bexternal\b/.test(x.head) && /\bpayable\b/.test(x.head), "receive"),
    fnT("`balance()` is a `view` returning `uint256`", "balance", (x) => VIS.test(x.head) && /\bview\b/.test(x.head) && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
    fnT("`balance()` returns `address(this).balance`", "balance", (x) => /address\s*\(\s*this\s*\)\s*\.balance/.test(x.body)),
  ],

  "2.3": (() => {
    const B = String.raw`balances\s*\[\s*msg\.sender\s*\]`;
    const a = (x) => { const p = params(x.head)[0]; return p ? esc(p.name) : "amount"; };
    return [
      fnT("`withdraw(uint256 amount)` is callable from outside", "withdraw", (x) => VIS.test(x.head) && params(x.head).length === 1 && /^uint(256)?$/.test(params(x.head)[0].type)),
      fnT("Reverts when the caller's balance is less than `amount`", "withdraw", (x) => rx(String.raw`(require\s*\(\s*(${B}\s*>=\s*${a(x)}|${a(x)}\s*<=\s*${B})(?=\s*[,)])|if\s*\(\s*(${B}\s*<\s*${a(x)}|${a(x)}\s*>\s*${B})\s*\)\s*(\{\s*)?revert\b)`).test(x.body)),
      fnT("Subtracts `amount` from the caller's balance BEFORE sending (checks-effects-interactions)", "withdraw", (x) => seq(x.body, [rx(String.raw`${B}\s*(-=\s*${a(x)}|=\s*${B}\s*-\s*${a(x)})\s*;`), /\.call\s*\{/])),
      fnT("Pays `amount` to the caller with a low-level `call`", "withdraw", (x) => rx(String.raw`(msg\.sender|payable\s*\(\s*msg\.sender\s*\))\s*\.call\s*\{\s*value\s*:\s*${a(x)}\s*\}\s*\(\s*""\s*\)`).test(x.body)),
      fnT("Checks that the call succeeded (`require(ok)` or `if (!ok) revert`)", "withdraw", (x) => successChecked(x.body)),
    ];
  })(),

  "2.4": [
    T("No `tx.origin` anywhere", (n) => !/tx\.origin/.test(n)),
    T("`transfer` is restricted to the owner using `msg.sender`", (n) => guarded(n, "transfer", "owner")),
    fnT("`transfer` still sends `amount` to `to`", "transfer", (x) => /(\.transfer\s*\(\s*\w+\s*\)|\.send\s*\(\s*\w+\s*\)|\.call\s*\{\s*value\s*:\s*\w+\s*\})/.test(x.body)),
  ],

  "2.5": [
    T("Declares `struct Todo { string text; bool done; }`", (n) => /\bstruct\s+Todo\s*\{\s*string\s+text\s*;\s*bool\s+done\s*;\s*\}/.test(n)),
    T("Declares `Todo[] public todos`", (n) => /\bTodo\s*\[\s*\]\s+public\s+todos\s*;/.test(n)),
    fnT("`addTodo(string calldata text)` is callable from outside", "addTodo", (x) => VIS.test(x.head) && params(x.head).length === 1 && params(x.head)[0].type === "string"),
    fnT("`addTodo` appends the text to `todos` (not done yet)", "addTodo", (x) => { const p = params(x.head)[0]; if (!p) return false; const t = esc(p.name); return rx(String.raw`todos\s*\.push\s*\([^;]*\b${t}\b`).test(x.body) || rx(String.raw`todos\s*\.push\s*\(\s*\)\s*\.text\s*=\s*${t}\s*;`).test(x.body); }),
    fnT("`toggle(uint256 index)` is callable from outside", "toggle", (x) => VIS.test(x.head) && params(x.head).length === 1 && /^uint(256)?$/.test(params(x.head)[0].type)),
    fnT("`toggle` flips `done` on the stored item (storage, not a memory copy)", "toggle", (x) => {
      const i = esc(params(x.head)[0].name);
      if (rx(String.raw`todos\s*\[\s*${i}\s*\]\s*\.done\s*=\s*!\s*todos\s*\[\s*${i}\s*\]\s*\.done\s*;`).test(x.body)) return true;
      const m = rx(String.raw`\bTodo\s+storage\s+(\w+)\s*=\s*todos\s*\[\s*${i}\s*\]\s*;`).exec(x.body);
      return !!m && rx(String.raw`\b${esc(m[1])}\s*\.done\s*=\s*!\s*${esc(m[1])}\s*\.done\s*;`).test(x.body);
    }),
  ],

  "2.7": [
    fnT("`onlyAdmin` reverts unless `msg.sender == admin`, then runs the function (`_;`)", "onlyAdmin", (x) => rx(guardSrc("admin")).test(x.body) && /_\s*;/.test(x.body), "modifier"),
    fnT("`onlyMinter` reverts unless `isMinter[msg.sender]` is true, then runs the function (`_;`)", "onlyMinter", (x) => rx(String.raw`(require\s*\(\s*isMinter\s*\[\s*msg\.sender\s*\]\s*(,|\))|if\s*\(\s*!\s*isMinter\s*\[\s*msg\.sender\s*\]\s*\)\s*(\{\s*)?revert\b|if\s*\(\s*isMinter\s*\[\s*msg\.sender\s*\]\s*==\s*false\s*\)\s*(\{\s*)?revert\b)`).test(x.body) && /_\s*;/.test(x.body), "modifier"),
    fnT("`setMinter(address, bool)` is callable from outside and uses `onlyAdmin`", "setMinter", (x) => { const p = params(x.head); return VIS.test(x.head) && /\bonlyAdmin\b/.test(x.head) && p.length === 2 && p[0].type === "address" && p[1].type === "bool"; }),
    fnT("`setMinter` stores the flag in `isMinter`", "setMinter", (x) => { const p = params(x.head); return p.length === 2 && rx(String.raw`isMinter\s*\[\s*${esc(p[0].name)}\s*\]\s*=\s*${esc(p[1].name)}\s*;`).test(x.body); }),
    fnT("`mint(address, uint256)` is callable from outside and uses `onlyMinter`", "mint", (x) => { const p = params(x.head); return VIS.test(x.head) && /\bonlyMinter\b/.test(x.head) && p.length === 2 && p[0].type === "address" && /^uint(256)?$/.test(p[1].type); }),
    fnT("`mint` adds the amount to `minted[to]`", "mint", (x) => { const p = params(x.head); return p.length === 2 && rx(String.raw`minted\s*\[\s*${esc(p[0].name)}\s*\]\s*(\+=\s*${esc(p[1].name)}|=\s*minted\s*\[\s*${esc(p[0].name)}\s*\]\s*\+\s*${esc(p[1].name)})\s*;`).test(x.body); }),
  ],

  "2.9": (() => {
    const U = String.raw`unlockTime\s*\[\s*msg\.sender\s*\]`;
    return [
      fnT("`deposit()` is `payable` and callable from outside", "deposit", (x) => VIS.test(x.head) && /\bpayable\b/.test(x.head)),
      fnT("`deposit()` credits `msg.value` to the sender", "deposit", (x) => rx(String.raw`balances\s*\[\s*msg\.sender\s*\]\s*(\+=\s*msg\.value|=\s*balances\s*\[\s*msg\.sender\s*\]\s*\+\s*msg\.value)\s*;`).test(x.body)),
      fnT("`deposit()` sets the unlock time to now + 1 week (restarting the clock)", "deposit", (x) => rx(String.raw`${U}\s*=\s*(block\.timestamp\s*\+\s*(1\s*weeks|7\s*days|604800)|(1\s*weeks|7\s*days|604800)\s*\+\s*block\.timestamp)\s*;`).test(x.body)),
      fnT("`withdraw()` refuses requests before the unlock time", "withdraw", (x) => rx(String.raw`(if\s*\(\s*(block\.timestamp\s*<\s*${U}|${U}\s*>\s*block\.timestamp)\s*\)\s*(\{\s*)?revert\b|require\s*\(\s*(block\.timestamp\s*>=\s*${U}|${U}\s*<=\s*block\.timestamp)(?=\s*[,)]))`).test(x.body)),
      fnT("`withdraw()` pays out the caller's whole balance (read into a local first)", "withdraw", (x) => { const p = payout(x.body, "balances[msg.sender]"); return p.read && p.send; }),
      fnT("Zeroes the balance BEFORE sending (checks-effects-interactions)", "withdraw", (x) => payout(x.body, "balances[msg.sender]").zeroFirst),
      fnT("Checks that the send succeeded (or uses `transfer`, which reverts on failure)", "withdraw", (x) => { const p = payout(x.body, "balances[msg.sender]"); return p.send && (!p.call || successChecked(x.body)); }),
    ];
  })(),

  "2.10": (() => {
    const tests = (n) => allFns(n).filter((f) => /^test/.test(f.name) && VIS.test(f.head));
    const strangerPrank = (b) => {
      const m = /vm\.(start)?[pP]rank\s*\(/.exec(b);
      if (!m) return null;
      let d = 1, i = m.index + m[0].length, a = "";
      for (; i < b.length && d > 0; i++) { if (b[i] === "(") d++; else if (b[i] === ")") { d--; if (d === 0) break; } a += b[i]; }
      return a.replace(/\s+/g, "");
    };
    const stranger = (f) => { const a = strangerPrank(f.body); return !!a && a !== "address(this)" && !/vault\.owner\(\)/.test(a); };
    const reverts = (f) => { const call = f.body.indexOf("vault.setFee("); const e = f.body.search(/vm\.expectRevert\s*\([^;]*NotOwner/); const p = f.body.search(/vm\.(start)?[pP]rank\s*\(/); return call > -1 && e > -1 && p > -1 && e < call && p < call; };
    return [
      fnT("`setUp()` deploys the vault with `vault = new Vault()`", "setUp", (x) => VIS.test(x.head) && /\bvault\s*=\s*new\s+Vault\s*\(\s*\)\s*;/.test(x.body)),
      T("A `test...` function calls `vault.setFee(...)` as the owner (this contract) and expects success", (n) => tests(n).some((f) => /vault\.setFee\s*\(/.test(f.body) && !/vm\.expectRevert/.test(f.body) && (!strangerPrank(f.body) || strangerPrank(f.body) === "address(this)"))),
      T("A `test...` function impersonates a stranger with `vm.prank` (not the owner)", (n) => tests(n).some((f) => stranger(f))),
      T("That test uses `vm.expectRevert(...NotOwner...)`", (n) => tests(n).some((f) => stranger(f) && /vm\.expectRevert\s*\([^;]*NotOwner/.test(f.body))),
      T("`vm.prank` and `vm.expectRevert` are set up BEFORE the `vault.setFee(...)` call they apply to", (n) => tests(n).some((f) => stranger(f) && reverts(f))),
    ];
  })(),

  "3.1": (() => {
    const p = (x) => params(x.head);
    const to = (x) => esc(p(x)[0].name), v = (x) => esc(p(x)[1].name);
    const B = String.raw`balanceOf\s*\[\s*msg\.sender\s*\]`;
    return [
      fnT("`transfer(address to, uint256 value)` is callable from outside and `returns (bool)`", "transfer", (x) => VIS.test(x.head) && p(x).length === 2 && p(x)[0].type === "address" && /^uint(256)?$/.test(p(x)[1].type) && /returns\s*\(\s*bool\b/.test(x.head)),
      fnT("Refuses the zero address", "transfer", (x) => p(x).length === 2 && rx(String.raw`(require\s*\(\s*${to(x)}\s*!=\s*address\s*\(\s*0\s*\)|if\s*\(\s*${to(x)}\s*==\s*address\s*\(\s*0\s*\)\s*\)\s*(\{\s*)?revert\b)`).test(x.body)),
      fnT("Reverts with `InsufficientBalance()` when the caller's balance is below `value`", "transfer", (x) => p(x).length === 2 && rx(String.raw`(if\s*\(\s*(${B}\s*<\s*${v(x)}|${v(x)}\s*>\s*${B})\s*\)\s*(\{\s*)?revert\s+InsufficientBalance\s*\(\s*\)|require\s*\(\s*(${B}\s*>=\s*${v(x)}|${v(x)}\s*<=\s*${B})\s*,\s*InsufficientBalance\s*\(\s*\)\s*\))`).test(x.body)),
      fnT("Checks the balance BEFORE subtracting (so the custom error fires, not a panic)", "transfer", (x) => p(x).length === 2 && seq(x.body, [rx(String.raw`(${B}\s*(<|>=)\s*${v(x)}|${v(x)}\s*(>|<=)\s*${B})`), rx(String.raw`${B}\s*(-=\s*${v(x)}|=\s*${B}\s*-\s*${v(x)})`)])),
      fnT("Debits the sender and credits the recipient", "transfer", (x) => p(x).length === 2 && rx(String.raw`${B}\s*(-=\s*${v(x)}|=\s*${B}\s*-\s*${v(x)})\s*;`).test(x.body) && rx(String.raw`balanceOf\s*\[\s*${to(x)}\s*\]\s*(\+=\s*${v(x)}|=\s*balanceOf\s*\[\s*${to(x)}\s*\]\s*\+\s*${v(x)})\s*;`).test(x.body)),
      fnT("Emits `Transfer(msg.sender, to, value)`", "transfer", (x) => p(x).length === 2 && rx(String.raw`emit\s+Transfer\s*\(\s*msg\.sender\s*,\s*${to(x)}\s*,\s*${v(x)}\s*\)`).test(x.body)),
      fnT("Returns `true`", "transfer", (x) => /return\s+true\s*;/.test(x.body)),
    ];
  })(),

  "3.2": [
    fnT("`nonReentrant` reverts when `locked` is already true", "nonReentrant", (x) => /(require\s*\(\s*!\s*locked\b|require\s*\(\s*locked\s*==\s*false\b|if\s*\(\s*locked(\s*==\s*true)?\s*\)\s*(\{\s*)?revert\b)/.test(x.body), "modifier"),
    fnT("Sets `locked = true`, runs the body (`_;`), then sets `locked = false`", "nonReentrant", (x) => seq(x.body, [/locked\s*=\s*true\s*;/, /_\s*;/, /locked\s*=\s*false\s*;/]), "modifier"),
    fnT("The check happens before the lock is taken", "nonReentrant", (x) => seq(x.body, [/(require\s*\(\s*!\s*locked|require\s*\(\s*locked\s*==\s*false|if\s*\(\s*locked)/, /locked\s*=\s*true\s*;/]), "modifier"),
    fnT("`withdraw()` uses the `nonReentrant` modifier", "withdraw", (x) => /\bnonReentrant\b/.test(x.head)),
  ],

  "3.4": (() => {
    const p = (x) => params(x.head);
    const call = (x) => `IERC20\\s*\\(\\s*${esc(p(x)[0].name)}\\s*\\)\\s*\\.transfer\\s*\\(\\s*${esc(p(x)[1].name)}\\s*,\\s*${esc(p(x)[2].name)}\\s*\\)`;
    return [
      fnT("`sweep(address token, address to, uint256 amount)` is callable from outside", "sweep", (x) => VIS.test(x.head) && p(x).length === 3 && p(x)[0].type === "address" && p(x)[1].type === "address" && /^uint(256)?$/.test(p(x)[2].type)),
      T("Only the owner may call `sweep`", (n) => guarded(n, "sweep", "owner")),
      fnT("Transfers with `IERC20(token).transfer(to, amount)`", "sweep", (x) => p(x).length === 3 && rx(call(x)).test(x.body)),
      fnT("Reverts if the token returns false (`require(...)`, `if (!...) revert`, or a stored bool that is required)", "sweep", (x) => {
        if (p(x).length !== 3) return false;
        const c = call(x);
        if (rx(String.raw`require\s*\(\s*${c}`).test(x.body) || rx(String.raw`if\s*\(\s*!\s*${c}\s*\)\s*(\{\s*)?revert\b`).test(x.body)) return true;
        const m = rx(String.raw`\bbool\s+(\w+)\s*=\s*${c}\s*;`).exec(x.body);
        return !!m && rx(String.raw`(require\s*\(\s*${esc(m[1])}\b|if\s*\(\s*!\s*${esc(m[1])}\s*\)\s*(\{\s*)?revert\b)`).test(x.body);
      }),
    ];
  })(),

  "3.5": (() => {
    const N = String.raw`nonces\s*\[\s*msg\.sender\s*\]`;
    const hashes = (b) => { const out = []; const re = /keccak256\s*\(\s*abi\.encodePacked\s*\(([^;]*?)\)\s*\)\s*;/g; let m; while ((m = re.exec(b))) out.push(m[1]); return out; };
    const nonceVar = (b) => { const m = rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*(${N})(\s*\+\+)?\s*;`).exec(b); return m ? m[2] : null; };
    return [
      fnT("The signed hash includes the caller's nonce (`nonces[msg.sender]` or a local copy of it)", "claim", (x) => {
        const v = nonceVar(x.body);
        return hashes(x.body).some((h) => rx(N).test(h) && /msg\.sender/.test(h) || (v && rx(String.raw`\b${esc(v)}\b`).test(h) && /msg\.sender/.test(h)));
      }),
      fnT("The signed hash still includes `msg.sender` and `amount`", "claim", (x) => hashes(x.body).some((h) => /msg\.sender/.test(h) && /\bamount\b/.test(h))),
      fnT("The nonce is incremented (`nonces[msg.sender]++`, `+= 1`, or `= nonces[msg.sender] + 1`)", "claim", (x) => rx(String.raw`(${N}\s*(\+\+|\+=\s*1)\s*[;,)]|\+\+\s*${N}|${N}\s*=\s*${N}\s*\+\s*1\s*;)`).test(x.body)),
      fnT("The nonce is consumed BEFORE any ETH is sent", "claim", (x) => { const inc = rx(String.raw`(${N}\s*(\+\+|\+=\s*1)|\+\+\s*${N}|${N}\s*=\s*${N}\s*\+\s*1)`).exec(x.body); const send = /(\.transfer\s*\(|\.send\s*\(|\.call\s*\{)/.exec(x.body); return !!inc && !!send && inc.index < send.index; }),
      fnT("Still verifies the signature with `ecrecover` against `signer`", "claim", (x) => /ecrecover\s*\(/.test(x.body) && /\bsigner\b/.test(x.body)),
    ];
  })(),

  "3.7": (() => {
    const cache = (b) => rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*values\.length\s*;`).exec(b);
    const header = (b) => /for\s*\(([^;]*);([^;]*);([^)]*)\)/.exec(b);
    return [
      fnT("Caches `values.length` in a local `uint256` before the loop", "total", (x) => !!cache(x.body)),
      fnT("The loop condition compares `i` with the cached local, not with `values.length`", "total", (x) => { const c = cache(x.body), h = header(x.body); if (!c || !h) return false; const L = esc(c[2]); return !/values\.length/.test(h[2]) && rx(String.raw`(\bi\s*<\s*${L}\b|\b${L}\s*>\s*i\b)`).test(h[2]); }),
      fnT("The `for` header no longer increments `i`", "total", (x) => { const h = header(x.body); return !!h && !/(\+\+|\+=|=\s*i\s*\+)/.test(h[3]); }),
      fnT("Increments `i` inside `unchecked { ++i; }`", "total", (x) => /unchecked\s*\{\s*(\+\+\s*i|i\s*\+\+|i\s*\+=\s*1)\s*;\s*\}/.test(x.body)),
      fnT("Still adds `values[i]` to `sum`", "total", (x) => /sum\s*\+=\s*values\s*\[\s*i\s*\]/.test(x.body)),
    ];
  })(),

  "3.8": (() => {
    const A = String.raw`allowance\s*\[\s*from\s*\]\s*\[\s*msg\.sender\s*\]`;
    const f = (x) => params(x.head);
    return [
      fnT("`approve(address spender, uint256 value)` is callable from outside and `returns (bool)`", "approve", (x) => VIS.test(x.head) && f(x).length === 2 && f(x)[0].type === "address" && /returns\s*\(\s*bool\b/.test(x.head)),
      fnT("`approve` sets `allowance[msg.sender][spender] = value`", "approve", (x) => f(x).length === 2 && rx(String.raw`allowance\s*\[\s*msg\.sender\s*\]\s*\[\s*${esc(f(x)[0].name)}\s*\]\s*=\s*${esc(f(x)[1].name)}\s*;`).test(x.body)),
      fnT("`approve` emits `Approval(msg.sender, spender, value)` and returns true", "approve", (x) => f(x).length === 2 && rx(String.raw`emit\s+Approval\s*\(\s*msg\.sender\s*,\s*${esc(f(x)[0].name)}\s*,\s*${esc(f(x)[1].name)}\s*\)`).test(x.body) && /return\s+true\s*;/.test(x.body)),
      fnT("`transferFrom(address from, address to, uint256 value)` is callable from outside and `returns (bool)`", "transferFrom", (x) => VIS.test(x.head) && f(x).length === 3 && f(x)[0].name === "from" && f(x)[1].type === "address" && /returns\s*\(\s*bool\b/.test(x.head)),
      fnT("`transferFrom` spends the caller's allowance: `allowance[from][msg.sender]` goes down by `value`", "transferFrom", (x) => f(x).length === 3 && rx(String.raw`(${A}\s*-=\s*${esc(f(x)[2].name)}|${A}\s*=\s*${A}\s*-\s*${esc(f(x)[2].name)})\s*;`).test(x.body)),
      fnT("`transferFrom` debits `from` and credits `to`", "transferFrom", (x) => { if (f(x).length !== 3) return false; const to = esc(f(x)[1].name), v = esc(f(x)[2].name); return rx(String.raw`balanceOf\s*\[\s*from\s*\]\s*(-=\s*${v}|=\s*balanceOf\s*\[\s*from\s*\]\s*-\s*${v})\s*;`).test(x.body) && rx(String.raw`balanceOf\s*\[\s*${to}\s*\]\s*(\+=\s*${v}|=\s*balanceOf\s*\[\s*${to}\s*\]\s*\+\s*${v})\s*;`).test(x.body); }),
      fnT("`transferFrom` emits `Transfer(from, to, value)` and returns true", "transferFrom", (x) => f(x).length === 3 && rx(String.raw`emit\s+Transfer\s*\(\s*from\s*,\s*${esc(f(x)[1].name)}\s*,\s*${esc(f(x)[2].name)}\s*\)`).test(x.body) && /return\s+true\s*;/.test(x.body)),
    ];
  })(),

  "3.10": (() => {
    const want = ["uint8 flag", "uint256 amount", "uint8 kind", "uint256 start", "uint64 end"];
    const fields = (n) => structFields(n, "Position");
    return [
      T("`struct Position` still has exactly the same five fields, names and types unchanged", (n) => { const f = fields(n); return !!f && f.length === 5 && want.every((w) => f.some((x) => x.type + " " + x.name === w)); }),
      T("The struct now fits in 3 storage slots (counted from your field order)", (n) => { const f = fields(n); return !!f && f.length === 5 && slotCount(f.map((x) => tsize(x.type))) === 3; }),
    ];
  })(),

  "3.11": (() => {
    const p = (x) => params(x.head);
    const call = (b) => rx(String.raw`(?:\buint(?:256)?\s+)?(\w+)\s*=\s*_swap\s*\(\s*amountIn\s*\)\s*;`).exec(b);
    return [
      fnT("`swap(uint256 amountIn, uint256 minOut, uint256 deadline)` is callable from outside and returns the output amount", "swap", (x) => VIS.test(x.head) && p(x).length === 3 && p(x).map((q) => q.name).join() === "amountIn,minOut,deadline" && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
      fnT("Reverts when `block.timestamp` is past the `deadline`", "swap", (x) => /(if\s*\(\s*(block\.timestamp\s*>\s*deadline|deadline\s*<\s*block\.timestamp)\s*\)\s*(\{\s*)?revert\b|require\s*\(\s*(block\.timestamp\s*<=\s*deadline|deadline\s*>=\s*block\.timestamp)\b)/.test(x.body)),
      fnT("Calls `_swap(amountIn)` and keeps the result", "swap", (x) => !!call(x.body)),
      fnT("Reverts when the result is below `minOut`", "swap", (x) => { const c = call(x.body); if (!c) return false; const o = esc(c[1]); return rx(String.raw`(if\s*\(\s*(${o}\s*<\s*minOut|minOut\s*>\s*${o})\s*\)\s*(\{\s*)?revert\b|require\s*\(\s*(${o}\s*>=\s*minOut|minOut\s*<=\s*${o})\b)`).test(x.body); }),
      fnT("The deadline check happens BEFORE the swap, the `minOut` check AFTER it", "swap", (x) => seq(x.body, [/(block\.timestamp|deadline)/, /_swap\s*\(/, /minOut/])),
      fnT("Returns the swapped amount", "swap", (x) => { const c = call(x.body), r = retName(x.head); return !!c && ((!!r && r === c[1]) || rx(String.raw`return\s+${esc(c[1])}\s*;`).test(x.body)); }),
    ];
  })(),

  "3.13": (() => {
    const fz = (n) => allFns(n).find((f) => /^test/.test(f.name) && VIS.test(f.head) && params(f.head).length >= 1 && /^uint/.test(params(f.head)[0].type));
    const P = (f) => esc(params(f.head)[0].name);
    const F = (l, g) => T(l, (n) => { const f = fz(n); return !!f && !!g(f, P(f)); });
    return [
      T("A `test...` function takes a `uint` parameter so Foundry fuzzes it", (n) => !!fz(n)),
      F("Funds this test contract with the amount (`vm.deal(address(this), amount)`)", (f, a) => rx(String.raw`(vm\.)?deal\s*\(\s*address\s*\(\s*this\s*\)\s*,\s*${a}\s*\)`).test(f.body)),
      F("Deposits the amount: `bank.deposit{value: amount}()`", (f, a) => rx(String.raw`bank\.deposit\s*\{\s*value\s*:\s*${a}\s*\}\s*\(\s*\)`).test(f.body)),
      F("After depositing, asserts `bank.balances(address(this))` equals the amount", (f, a) => seq(f.body, [rx(String.raw`bank\.deposit\s*\{`), rx(String.raw`assertEq\s*\(\s*(bank\.balances\s*\(\s*address\s*\(\s*this\s*\)\s*\)\s*,\s*${a}|${a}\s*,\s*bank\.balances\s*\(\s*address\s*\(\s*this\s*\)\s*\))\s*\)`), /bank\.withdraw\s*\(/])),
      F("Withdraws the same amount: `bank.withdraw(amount)`", (f, a) => rx(String.raw`bank\.withdraw\s*\(\s*${a}\s*\)`).test(f.body)),
      F("After withdrawing, asserts the recorded balance is 0", (f) => seq(f.body, [/bank\.withdraw\s*\(/, /assertEq\s*\(\s*(bank\.balances\s*\(\s*address\s*\(\s*this\s*\)\s*\)\s*,\s*0|0\s*,\s*bank\.balances\s*\(\s*address\s*\(\s*this\s*\)\s*\))\s*\)/])),
      F("After withdrawing, asserts this contract got its ETH back (`address(this).balance == amount`)", (f, a) => seq(f.body, [/bank\.withdraw\s*\(/, rx(String.raw`assertEq\s*\(\s*(address\s*\(\s*this\s*\)\s*\.balance\s*,\s*${a}|${a}\s*,\s*address\s*\(\s*this\s*\)\s*\.balance)\s*\)`)])),
    ];
  })(),

  "4.2": (() => {
    const bid = (n) => getFn(n, "function", "bid");
    return [
      fnT("`bid()` credits the previous highest bidder's `highestBid` in `pendingReturns`", "bid", (x) => {
        const prevB = rx(String.raw`\baddress(\s+payable)?\s+(\w+)\s*=\s*highestBidder\s*;`).exec(x.body);
        const prevA = rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*highestBid\s*;`).exec(x.body);
        const bidder = "(highestBidder" + (prevB ? "|" + esc(prevB[2]) : "") + ")";
        const amount = "(highestBid" + (prevA ? "|" + esc(prevA[2]) : "") + ")";
        return rx(String.raw`pendingReturns\s*\[\s*${bidder}\s*\]\s*(\+=\s*${amount}|=\s*pendingReturns\s*\[\s*${bidder}\s*\]\s*\+\s*${amount})\s*;`).test(x.body);
      }),
      fnT("The credit happens BEFORE `highestBidder` and `highestBid` are overwritten (or uses saved copies)", "bid", (x) => {
        const c = rx(String.raw`pendingReturns\s*\[[^\]]*\]\s*(\+=|=)`).exec(x.body);
        if (!c) return false;
        const a = x.body.search(/\bhighestBidder\s*=\s*msg\.sender/), b = x.body.search(/\bhighestBid\s*=\s*msg\.value/);
        const saved = /\b(address|uint256|uint)\s+(payable\s+)?\w+\s*=\s*highest(Bidder|Bid)\s*;/.test(x.body);
        return saved || ((a < 0 || c.index < a) && (b < 0 || c.index < b));
      }),
      fnT("`bid()` no longer sends ETH to anyone (no `call`, `transfer` or `send`)", "bid", (x) => !/(\.call\s*\{|\.transfer\s*\(|\.send\s*\()/.test(x.body)),
      fnT("`withdrawRefund()` is callable from outside and takes no arguments", "withdrawRefund", (x) => VIS.test(x.head) && params(x.head).length === 0),
      fnT("`withdrawRefund()` pays out the caller's whole `pendingReturns` entry (read into a local first)", "withdrawRefund", (x) => { const p = payout(x.body, "pendingReturns[msg.sender]"); return p.read && p.send; }),
      fnT("Zeroes the caller's entry BEFORE sending (checks-effects-interactions)", "withdrawRefund", (x) => payout(x.body, "pendingReturns[msg.sender]").zeroFirst),
      fnT("Checks that the send succeeded (or uses `transfer`, which reverts on failure)", "withdrawRefund", (x) => { const p = payout(x.body, "pendingReturns[msg.sender]"); return p.send && (!p.call || successChecked(x.body)); }),
    ];
  })(),

  "4.3": (() => {
    const p = (x) => params(x.head);
    return [
      fnT("The constructor sets `initialized = true`, locking the bare implementation", "constructor", (x) => /\binitialized\s*=\s*true\s*;/.test(x.body), "constructor"),
      fnT("`initialize(address _owner)` is callable from outside", "initialize", (x) => VIS.test(x.head) && p(x).length === 1 && p(x)[0].type === "address"),
      fnT("`initialize` reverts if `initialized` is already true", "initialize", (x) => /(require\s*\(\s*!\s*initialized\b|require\s*\(\s*initialized\s*==\s*false\b|if\s*\(\s*initialized(\s*==\s*true)?\s*\)\s*(\{\s*)?revert\b)/.test(x.body)),
      fnT("`initialize` sets `initialized = true` AFTER that check", "initialize", (x) => seq(x.body, [/(require\s*\(\s*!\s*initialized|require\s*\(\s*initialized\s*==\s*false|if\s*\(\s*initialized)/, /\binitialized\s*=\s*true\s*;/])),
      fnT("`initialize` sets `owner` to the argument", "initialize", (x) => p(x).length === 1 && rx(String.raw`\bowner\s*=\s*${esc(p(x)[0].name)}\s*;`).test(x.body)),
    ];
  })(),

  "4.6": (() => {
    const round = (b) => { const m = /\(([^)]*)\)\s*=\s*feed\.latestRoundData\s*\(\s*\)\s*;/.exec(b); if (!m) return null; const s = m[1].split(","); if (s.length !== 5) return null; const nm = (t) => { const w = t.trim().split(/\s+/); return w.length > 1 ? w[w.length - 1] : null; }; return { ans: nm(s[1]), upd: nm(s[3]) }; };
    return [
      fnT("`price()` is `external`/`public`, `view`, and returns `uint256`", "price", (x) => VIS.test(x.head) && /\bview\b/.test(x.head) && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
      fnT("Reads `feed.latestRoundData()` into 5 values, naming the answer and `updatedAt`", "price", (x) => { const r = round(x.body); return !!r && !!r.ans && !!r.upd; }),
      fnT("Reverts unless the answer is positive", "price", (x) => { const r = round(x.body); if (!r || !r.ans) return false; const a = esc(r.ans); return rx(String.raw`(require\s*\(\s*(${a}\s*>\s*0|0\s*<\s*${a}|${a}\s*>=\s*1)\b|if\s*\(\s*(${a}\s*<=\s*0|0\s*>=\s*${a}|${a}\s*<\s*1)\s*\)\s*(\{\s*)?revert\b)`).test(x.body); }),
      fnT("Reverts when `updatedAt` is more than 1 hour old (`block.timestamp - updatedAt`)", "price", (x) => { const r = round(x.body); if (!r || !r.upd) return false; const u = esc(r.upd), H = String.raw`(1\s*hours|3600)`; return rx(String.raw`(require\s*\(\s*(block\.timestamp\s*-\s*${u}\s*<=?\s*${H}|${u}\s*\+\s*${H}\s*>=?\s*block\.timestamp|block\.timestamp\s*<=?\s*${u}\s*\+\s*${H})|if\s*\(\s*(block\.timestamp\s*-\s*${u}\s*>=?\s*${H}|${u}\s*\+\s*${H}\s*<=?\s*block\.timestamp|block\.timestamp\s*>=?\s*${u}\s*\+\s*${H})\s*\)\s*(\{\s*)?revert\b)`).test(x.body); }),
      fnT("Returns the answer cast to `uint256`", "price", (x) => { const r = round(x.body); if (!r || !r.ans) return false; const a = esc(r.ans), rn = retName(x.head); return rx(String.raw`return\s+uint(256)?\s*\(\s*${a}\s*\)\s*;`).test(x.body) || (!!rn && rx(String.raw`\b${esc(rn)}\s*=\s*uint(256)?\s*\(\s*${a}\s*\)\s*;`).test(x.body)); }),
    ];
  })(),

  "4.7": (() => {
    const call = (b) => rx(String.raw`(?:\buint(?:256)?\s+)?(\w+)\s*=\s*previewDeposit\s*\(\s*assets\s*\)\s*;`).exec(b);
    return [
      fnT("`previewDeposit(uint256 assets)` is `public view` and returns `uint256`", "previewDeposit", (x) => VIS.test(x.head) && /\bview\b/.test(x.head) && params(x.head).length === 1 && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
      fnT("Computes `assets * (totalShares + offset) / (totalAssets + 1)` with a non-zero virtual offset", "previewDeposit", (x) => {
        const nz = (s) => !/^0+$/.test(s.replace(/\s+/g, ""));
        let m = /\bassets\s*\*\s*\(\s*totalShares\s*\+\s*([\w*\s]+?)\s*\)\s*\)?\s*\/\s*\(\s*totalAssets\s*\+\s*([\w*\s]+?)\s*\)/.exec(x.body);
        if (!m) m = /\(\s*totalShares\s*\+\s*([\w*\s]+?)\s*\)\s*\*\s*assets\s*\)?\s*\/\s*\(\s*totalAssets\s*\+\s*([\w*\s]+?)\s*\)/.exec(x.body);
        return !!m && nz(m[1]) && nz(m[2]);
      }),
      fnT("`deposit(uint256 assets)` is callable from outside and returns the shares minted", "deposit", (x) => VIS.test(x.head) && params(x.head).length === 1 && /returns\s*\(\s*uint(256)?\b/.test(x.head)),
      fnT("`deposit` computes the shares with `previewDeposit(assets)`", "deposit", (x) => !!call(x.body)),
      fnT("`deposit` reverts when the shares would be zero", "deposit", (x) => { const c = call(x.body); if (!c) return false; const v = esc(c[1]); return rx(String.raw`(if\s*\(\s*${v}\s*==\s*0\s*\)\s*(\{\s*)?revert\b|require\s*\(\s*(${v}\s*>\s*0|${v}\s*!=\s*0)\b)`).test(x.body); }),
      fnT("`deposit` updates `totalShares`, `totalAssets` and `shares[msg.sender]` AFTER the zero check", "deposit", (x) => { const c = call(x.body); if (!c) return false; const v = esc(c[1]); return seq(x.body, [rx(String.raw`(${v}\s*==\s*0|${v}\s*>\s*0|${v}\s*!=\s*0)`), rx(String.raw`totalShares\s*\+=\s*${v}\s*;`)]) && /totalAssets\s*\+=\s*assets\s*;/.test(x.body) && rx(String.raw`shares\s*\[\s*msg\.sender\s*\]\s*\+=\s*${v}\s*;`).test(x.body); }),
    ];
  })(),

  "4.9": (() => {
    const id = (x) => params(x.head)[0] && esc(params(x.head)[0].name);
    const etaRead = (x) => { const m = rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*eta\s*\[\s*${id(x)}\s*\]\s*;`).exec(x.body); return "(eta\\s*\\[\\s*" + id(x) + "\\s*\\]" + (m ? "|" + esc(m[2]) : "") + ")"; };
    return [
      fnT("`queue(bytes32 id)` is callable from outside", "queue", (x) => VIS.test(x.head) && params(x.head).length === 1 && params(x.head)[0].type === "bytes32"),
      T("`queue` is admin only", (n) => guarded(n, "queue", "admin")),
      fnT("`queue` stores `block.timestamp + DELAY` as the eta", "queue", (x) => { const i = id(x); const d = String.raw`(block\.timestamp\s*\+\s*DELAY|DELAY\s*\+\s*block\.timestamp|block\.timestamp\s*\+\s*2\s*days)`; if (rx(String.raw`eta\s*\[\s*${i}\s*\]\s*=\s*${d}\s*;`).test(x.body)) return true; const m = rx(String.raw`\buint(256)?\s+(\w+)\s*=\s*${d}\s*;`).exec(x.body); return !!m && rx(String.raw`eta\s*\[\s*${i}\s*\]\s*=\s*${esc(m[2])}\s*;`).test(x.body); }),
      fnT("`queue` emits `Queued`", "queue", (x) => /emit\s+Queued\s*\(/.test(x.body)),
      fnT("`execute(bytes32 id)` is callable from outside", "execute", (x) => VIS.test(x.head) && params(x.head).length === 1 && params(x.head)[0].type === "bytes32"),
      T("`execute` is admin only", (n) => guarded(n, "execute", "admin")),
      fnT("`execute` reverts `NotQueued()` when the id was never queued (eta == 0)", "execute", (x) => rx(String.raw`(if\s*\(\s*${etaRead(x)}\s*==\s*0\s*\)\s*(\{\s*)?revert\s+NotQueued\s*\(\s*\)|require\s*\(\s*${etaRead(x)}\s*(!=|>)\s*0\s*,\s*NotQueued\s*\(\s*\)\s*\))`).test(x.body)),
      fnT("`execute` reverts `TooEarly(eta)` before the eta", "execute", (x) => rx(String.raw`(if\s*\(\s*(block\.timestamp\s*<\s*${etaRead(x)}|${etaRead(x)}\s*>\s*block\.timestamp)\s*\)\s*(\{\s*)?revert\s+TooEarly\s*\(|require\s*\(\s*(block\.timestamp\s*>=\s*${etaRead(x)}|${etaRead(x)}\s*<=\s*block\.timestamp)\s*,\s*TooEarly\s*\()`).test(x.body)),
      fnT("`execute` clears the entry, then emits `Executed`", "execute", (x) => seq(x.body, [rx(String.raw`(delete\s+eta\s*\[\s*${id(x)}\s*\]|eta\s*\[\s*${id(x)}\s*\]\s*=\s*0)\s*;`), /emit\s+Executed\s*\(/])),
    ];
  })(),

  "4.12": (() => {
    const inv = (n) => allFns(n).find((f) => /^invariant_/.test(f.name) && VIS.test(f.head));
    return [
      fnT("`setUp()` deploys the pool with `pool = new Pool()`", "setUp", (x) => VIS.test(x.head) && /\bpool\s*=\s*new\s+Pool\s*\(\s*\)\s*;/.test(x.body)),
      fnT("`setUp()` registers it with `targetContract(address(pool))` after creating it", "setUp", (x) => seq(x.body, [/\bpool\s*=\s*new\s+Pool/, /targetContract\s*\(\s*address\s*\(\s*pool\s*\)\s*\)\s*;/])),
      T("An `invariant_...` function exists (public or external)", (n) => !!inv(n)),
      T("It asserts `address(pool).balance >= pool.totalDeposits()`", (n) => { const f = inv(n); if (!f) return false; const bal = String.raw`address\s*\(\s*pool\s*\)\s*\.balance`, td = String.raw`pool\.totalDeposits\s*\(\s*\)`; return rx(String.raw`(assertGe\s*\(\s*${bal}\s*,\s*${td}\s*[,)]|assertLe\s*\(\s*${td}\s*,\s*${bal}\s*[,)]|assert(True)?\s*\(\s*(${bal}\s*>=\s*${td}|${td}\s*<=\s*${bal})\s*[,)])`).test(f.body); }),
    ];
  })(),

  "5.5": (() => {
    const bal = String.raw`token\.balanceOf\s*\(\s*address\s*\(\s*this\s*\)\s*\)`;
    const tf = (b) => b.search(/token\.transferFrom\s*\(/);
    const reads = (b) => { const out = []; const g = new RegExp(String.raw`\b(?:uint(?:256)?\s+)?(\w+)\s*=\s*${bal}\s*;`, "g"); let m; while ((m = g.exec(b))) out.push({ v: m[1], at: m.index }); return out; };
    const anyBal = (b) => { const out = []; const g = new RegExp(bal, "g"); let m; while ((m = g.exec(b))) out.push(m.index); return out; };
    const credit = (b) => /balances\s*\[\s*msg\.sender\s*\]\s*(\+=|=\s*balances\s*\[\s*msg\.sender\s*\]\s*\+)\s*([^;]+);/.exec(b);
    return [
      fnT("`deposit` reads the vault's token balance BEFORE the transfer (into a local)", "deposit", (x) => { const r = reads(x.body), t = tf(x.body); return r.length >= 1 && t > -1 && r[0].at < t; }),
      fnT("`deposit` reads the vault's token balance again AFTER the transfer", "deposit", (x) => { const t = tf(x.body); return t > -1 && anyBal(x.body).some((i) => i > t); }),
      fnT("`deposit` checks that `transferFrom` succeeded (`require(...)`, `if (!...) revert`, or a required bool)", "deposit", (x) => {
        const c = String.raw`token\.transferFrom\s*\([^;]*\)`;
        if (rx(String.raw`require\s*\(\s*${c}`).test(x.body) || rx(String.raw`if\s*\(\s*!\s*${c}\s*\)\s*(\{\s*)?revert\b`).test(x.body)) return true;
        const m = rx(String.raw`\bbool\s+(\w+)\s*=\s*${c};`).exec(x.body);
        return !!m && rx(String.raw`(require\s*\(\s*${esc(m[1])}\b|if\s*\(\s*!\s*${esc(m[1])}\s*\)\s*(\{\s*)?revert\b)`).test(x.body);
      }),
      fnT("It credits `balances[msg.sender]` with the amount that arrived (balance after minus balance before), not the requested `amount`", "deposit", (x) => {
        const r = reads(x.body), c = credit(x.body), t = tf(x.body);
        if (!r.length || !c || t < 0 || r[0].at > t) return false;
        const before = esc(r[0].v);
        const afterVars = r.filter((q) => q.at > t).map((q) => esc(q.v));
        const diff = String.raw`(${afterVars.concat([bal]).join("|")})\s*-\s*${before}`;
        const e = c[2].trim();
        if (rx("^(" + diff + ")$").test(e)) return true;
        if (!/^\w+$/.test(e)) return false;
        return rx(String.raw`\b(?:uint(?:256)?\s+)?${esc(e)}\s*=\s*(${diff})\s*;`).test(x.body);
      }),
    ];
  })(),

  "5.6": (() => {
    const cond = String.raw`(address\s*\(\s*bank\s*\)\s*\.balance\s*>=?\s*[\w.]+|[\w.]+\s*<=?\s*address\s*\(\s*bank\s*\)\s*\.balance)`;
    return [
      fnT("`attack()` is `external payable`", "attack", (x) => /\bexternal\b/.test(x.head) && /\bpayable\b/.test(x.head) && params(x.head).length === 0),
      fnT("`attack()` deposits `msg.value`: `bank.deposit{value: msg.value}()`", "attack", (x) => /bank\.deposit\s*\{\s*value\s*:\s*msg\.value\s*\}\s*\(\s*\)/.test(x.body)),
      fnT("`attack()` then calls `bank.withdraw()` to start the loop", "attack", (x) => seq(x.body, [/bank\.deposit\s*\{/, /bank\.withdraw\s*\(\s*\)/])),
      fnT("`receive()` is `external payable`", "receive", (x) => /\bexternal\b/.test(x.head) && /\bpayable\b/.test(x.head), "receive"),
      fnT("`receive()` re-enters `bank.withdraw()` only while the bank still holds enough (`address(bank).balance >= ...`)", "receive", (x) => rx(String.raw`if\s*\(\s*${cond}\s*\)\s*\{?\s*bank\.withdraw\s*\(\s*\)`).test(x.body), "receive"),
    ];
  })(),

  "5.11": (() => {
    const p = (x) => params(x.head);
    const call = (x) => rx(String.raw`\(\s*bool\s+(\w+)\s*,\s*bytes\s+memory\s+(\w+)\s*\)\s*=\s*${esc(p(x)[0].name)}\s*\.call\s*\(\s*abi\.(encodeCall|encodeWithSelector|encodeWithSignature)\s*\(([^;]*)\)\s*\)\s*;`).exec(x.body);
    return [
      fnT("`safeTransfer(address token, address to, uint256 amount)` is an `internal` library function", "safeTransfer", (x) => /\binternal\b/.test(x.head) && p(x).length === 3 && p(x)[0].type === "address" && p(x)[1].type === "address" && /^uint(256)?$/.test(p(x)[2].type)),
      fnT("Reverts when `token` has no code (`token.code.length == 0`)", "safeTransfer", (x) => p(x).length === 3 && rx(String.raw`(if\s*\(\s*${esc(p(x)[0].name)}\.code\.length\s*==\s*0\s*\)\s*(\{\s*)?revert\b|require\s*\(\s*${esc(p(x)[0].name)}\.code\.length\s*>\s*0\b)`).test(x.body)),
      fnT("Calls `token.call(abi.encode...(transfer, to, amount))` and keeps both `ok` and the returned `data`", "safeTransfer", (x) => { if (p(x).length !== 3) return false; const c = call(x); return !!c && /transfer/.test(c[4]) && rx(String.raw`\b${esc(p(x)[1].name)}\b`).test(c[4]) && rx(String.raw`\b${esc(p(x)[2].name)}\b`).test(c[4]); }),
      fnT("Reverts when the call itself failed (`!ok`)", "safeTransfer", (x) => { if (p(x).length !== 3) return false; const c = call(x); return !!c && rx(String.raw`(!\s*${esc(c[1])}\b|require\s*\(\s*${esc(c[1])}\b|${esc(c[1])}\s*==\s*false)`).test(x.body); }),
      fnT("Accepts empty return data (USDT-style tokens): tests `data.length`", "safeTransfer", (x) => { if (p(x).length !== 3) return false; const c = call(x); return !!c && rx(String.raw`${esc(c[2])}\.length\s*(==|!=|>)\s*0`).test(x.body); }),
      fnT("Reverts when the returned bool is `false` (`abi.decode(data, (bool))`)", "safeTransfer", (x) => { if (p(x).length !== 3) return false; const c = call(x); return !!c && rx(String.raw`abi\.decode\s*\(\s*${esc(c[2])}\s*,\s*\(\s*bool\s*\)\s*\)`).test(x.body) && /\brevert\b|\brequire\b/.test(x.body); }),
    ];
  })(),

  "1.10": (() => {
    const incs = (f) => (f.body.match(/counter\.increment\s*\(\s*\)/g) || []).length;
    const eq = (f, k) => rx(eqSrc(String.raw`counter\.count\s*\(\s*\)`, String(k))).test(f.body);
    const after = (f) => { const last = f.body.lastIndexOf("counter.increment"); return last > -1 && f.body.slice(last).search(/assertEq\s*\(/) > -1; };
    return [
      fnT("`setUp()` creates a fresh counter with `counter = new Counter()`", "setUp", (x) => VIS.test(x.head) && /\bcounter\s*=\s*new\s+Counter\s*\(\s*\)\s*;/.test(x.body)),
      T("A `test...` function calls `increment()` once and asserts `count` is 1", (n) => testFns(n).some((f) => incs(f) === 1 && eq(f, 1))),
      T("A `test...` function calls `increment()` twice and asserts `count` is 2", (n) => testFns(n).some((f) => incs(f) === 2 && eq(f, 2))),
      T("In each of those tests the assertion comes AFTER the increments", (n) => { const t = testFns(n).filter((f) => incs(f) > 0); return t.length >= 2 && t.every(after); }),
    ];
  })(),

  "2.11": (() => {
    const rel = String.raw`escrow\.release\s*\(\s*\)`;
    return [
      fnT("`setUp()` deploys the escrow with 1 ether for `payee`", "setUp", (x) => VIS.test(x.head) && rx(String.raw`\bescrow\s*=\s*new\s+Escrow\s*\{\s*value\s*:\s*${ETH(1)}\s*\}\s*\(\s*payee\s*\)\s*;`).test(x.body)),
      T("A test expects the `TooEarly` revert and then calls `release()` right away (no warp)", (n) => testFns(n).some((f) => !/vm\.warp/.test(f.body) && seq(f.body, [/vm\.expectRevert\s*\([^;]*TooEarly/, rx(rel)]))),
      T("A test warps forward (at least one day) before calling `release()`", (n) => testFns(n).some((f) => !/expectRevert/.test(f.body) && seq(f.body, [/vm\.warp\s*\([^;]*(1\s*days|releaseTime|86400)/, rx(rel)]))),
      T("That test uses `vm.expectEmit(...)` and then `emit Released(payee, 1 ether)` BEFORE calling `release()`", (n) => testFns(n).some((f) => /vm\.warp/.test(f.body) && seq(f.body, [/vm\.expectEmit\s*\(/, rx(String.raw`emit\s+(Escrow\.)?Released\s*\(\s*payee\s*,\s*${ETH(1)}\s*\)\s*;`), rx(rel)]))),
      T("After releasing, it asserts the payee's balance is 1 ether", (n) => testFns(n).some((f) => /vm\.warp/.test(f.body) && seq(f.body, [rx(rel), rx(eqSrc(String.raw`payee\.balance`, ETH(1)))]))),
    ];
  })(),

  "3.14": (() => {
    const between = (f, a, b) => { const i = f.body.search(a), j = f.body.search(b); return i > -1 && j > i ? f.body.slice(i, j) : ""; };
    const A60 = /token\.transferFrom\s*\(\s*alice\s*,\s*bob\s*,\s*60\s*\)/;
    const ok1 = (f) => seq(f.body, [rx(prankSrc("alice")), /token\.approve\s*\(\s*bob\s*,\s*100\s*\)/, rx(prankSrc("bob")), A60]);
    return [
      fnT("`setUp()` deploys the token with `alice` as the holder", "setUp", (x) => /\btoken\s*=\s*new\s+MiniToken\s*\(\s*alice\s*\)\s*;/.test(x.body)),
      T("A test: alice approves bob for 100 (`vm.prank(alice)`), then bob moves 60 (`vm.prank(bob)`, `transferFrom(alice, bob, 60)`)", (n) => testFns(n).some(ok1)),
      T("That test asserts bob's balance is 60 after the transfer", (n) => testFns(n).some((f) => ok1(f) && seq(f.body, [A60, rx(eqSrc(String.raw`token\.balanceOf\s*\(\s*bob\s*\)`, "60"))]))),
      T("That test asserts the remaining allowance is 40 after the transfer", (n) => testFns(n).some((f) => ok1(f) && seq(f.body, [A60, rx(eqSrc(String.raw`token\.allowance\s*\(\s*alice\s*,\s*bob\s*\)`, "40"))]))),
      T("A test: alice approves bob for 50 (`vm.prank(alice)`)", (n) => testFns(n).some((f) => seq(f.body, [rx(prankSrc("alice")), /token\.approve\s*\(\s*bob\s*,\s*50\s*\)/]))),
      T("In that test bob tries `transferFrom(alice, bob, 51)` with `vm.expectRevert(stdError.arithmeticError)` set first", (n) => testFns(n).some((f) => { const m = between(f, /token\.approve\s*\(\s*bob\s*,\s*50\s*\)/, /token\.transferFrom\s*\(\s*alice\s*,\s*bob\s*,\s*51\s*\)/); return /vm\.expectRevert\s*\(\s*(stdError\.arithmeticError|abi\.encodeWithSignature\s*\(\s*"Panic\(uint256\)")/.test(m) && rx(prankSrc("bob")).test(m); })),
    ];
  })(),

  "4.13": (() => {
    const handler = (n) => contractText(n, "PoolHandler");
    const dep = (n) => getFn(handler(n), "function", "deposit");
    const X = (x) => { const m = /\b(?:uint256\s+)?(\w+)\s*=\s*bound\s*\(/.exec(x.body); return m ? esc(m[1]) : null; };
    const D = (l, f) => T(l, (n) => { const x = dep(n); return !!x && !!f(x); });
    const tst = (n) => contractText(n, "PoolHandlerTest");
    return [
      D("`PoolHandler.deposit(uint96 amount)` is callable from outside", (x) => VIS.test(x.head) && params(x.head).length === 1 && /^uint/.test(params(x.head)[0].type)),
      D("It bounds the amount between 1 ether and 100 ether with `bound(amount, ...)`", (x) => { const p = params(x.head)[0]; return !!p && rx(String.raw`\bbound\s*\(\s*${esc(p.name)}\s*,\s*${ETH(1)}\s*,\s*${ETH(100)}\s*\)`).test(x.body); }),
      D("It funds the handler with the bounded amount (`vm.deal(address(this), ...)`)", (x) => { const v = X(x); return !!v && seq(x.body, [/\bbound\s*\(/, rx(String.raw`(vm\.)?deal\s*\(\s*address\s*\(\s*this\s*\)\s*,\s*${v}\s*\)`)]); }),
      D("It deposits the bounded amount: `pool.deposit{value: ...}()`", (x) => { const v = X(x); return !!v && rx(String.raw`pool\.deposit\s*\{\s*value\s*:\s*${v}\s*\}\s*\(\s*\)`).test(x.body); }),
      D("Then it adds the same amount to `ghostDeposited`", (x) => { const v = X(x); return !!v && seq(x.body, [/pool\.deposit\s*\{/, rx(String.raw`ghostDeposited\s*(\+=\s*${v}|=\s*ghostDeposited\s*\+\s*${v})\s*;`)]); }),
      T("`setUp()` deploys the pool and a `PoolHandler` for it", (n) => { const f = getFn(tst(n), "function", "setUp"); return !!f && seq(f.body, [/\bpool\s*=\s*new\s+Pool\s*\(\s*\)\s*;/, /\bhandler\s*=\s*new\s+PoolHandler\s*\(\s*pool\s*\)\s*;/]); }),
      T("`setUp()` registers ONLY the handler: `targetContract(address(handler))`", (n) => { const f = getFn(tst(n), "function", "setUp"); return !!f && seq(f.body, [/\bhandler\s*=\s*new/, /targetContract\s*\(\s*address\s*\(\s*handler\s*\)\s*\)\s*;/]) && !/targetContract\s*\(\s*address\s*\(\s*pool\s*\)/.test(f.body); }),
      T("An `invariant_...` function asserts `pool.totalDeposits()` equals `handler.ghostDeposited()`", (n) => allFns(tst(n)).some((f) => /^invariant_/.test(f.name) && VIS.test(f.head) && rx(eqSrc(String.raw`pool\.totalDeposits\s*\(\s*\)`, String.raw`handler\.ghostDeposited\s*\(\s*\)`)).test(f.body))),
    ];
  })(),

  "5.14": (() => {
    const atk = String.raw`attacker\.attack\s*\{\s*value\s*:\s*${ETH(1)}\s*\}\s*\(\s*\)`;
    const exploit = (n) => testFns(n).filter((f) => rx(atk).test(f.body));
    return [
      fnT("`setUp()` deploys the bank and the attacker: `new Attacker(IBank(address(bank)))`", "setUp", (x) => seq(x.body, [/\bbank\s*=\s*new\s+Bank\s*\(\s*\)\s*;/, /\battacker\s*=\s*new\s+Attacker\s*\(\s*IBank\s*\(\s*address\s*\(\s*bank\s*\)\s*\)\s*\)\s*;/])),
      fnT("`setUp()` gives the victim 10 ether (`vm.deal`)", "setUp", (x) => rx(String.raw`(vm\.)?deal\s*\(\s*victim\s*,\s*${ETH(10)}\s*\)`).test(x.body)),
      fnT("`setUp()` has the victim (`vm.prank(victim)`) deposit 10 ether into the bank", "setUp", (x) => seq(x.body, [rx(prankSrc("victim")), rx(String.raw`bank\.deposit\s*\{\s*value\s*:\s*${ETH(10)}\s*\}\s*\(\s*\)`)])),
      T("A test gives this contract at least 1 ether (`vm.deal(address(this), ...)`) before attacking", (n) => exploit(n).some((f) => seq(f.body, [/(vm\.)?deal\s*\(\s*address\s*\(\s*this\s*\)\s*,\s*[1-9]\d*\s*ether\s*\)/, rx(atk)]))),
      T("That test calls `attacker.attack{value: 1 ether}()`", (n) => exploit(n).length > 0),
      T("After the attack it asserts the bank holds 0", (n) => exploit(n).some((f) => seq(f.body, [rx(atk), rx(eqSrc(String.raw`address\s*\(\s*bank\s*\)\.balance`, "0"))]))),
      T("After the attack it asserts the attacker holds 11 ether", (n) => exploit(n).some((f) => seq(f.body, [rx(atk), rx(eqSrc(String.raw`address\s*\(\s*attacker\s*\)\.balance`, ETH(11)))]))),
    ];
  })(),
};

/* attach to the challenges */
(function () {
  CHALLENGES.forEach((c) => { if (c.type === "code" && CHECKS[c.id]) c.checks = CHECKS[c.id]; });
})();
