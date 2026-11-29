/* Build-it stages: split each lab project into small pieces you write yourself.
   A piece is a file header, a contract shell with its state, or one function.
   When a piece passes, the reference version is locked in, so the finished project always matches the lab. */
const LB = (() => {
  const strip = (l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, "");
  const norm = (l) => strip(l).replace(/[\s{}]/g, "");
  const GIVEN = { "src/MockToken.sol": true };

  function parse(text, file) {
    const lines = text.split("\n");
    const dep = [];
    let d = 0;
    for (const l of lines) { dep.push(d); for (const ch of strip(l)) { if (ch === "{") d++; else if (ch === "}") d--; } }
    dep.push(d);
    const up = (i) => { let j = i; while (j > 0 && /^\s*\/\//.test(lines[j - 1])) j--; return j; };
    const marks = [{ b: 0, kind: "header", name: "" }];
    const closeOf = (i) => { for (let k = i; k < lines.length; k++) if (dep[k + 1] === dep[i]) return k; return lines.length - 1; };
    let curContract = null;
    for (let i = 0; i < lines.length; i++) {
      if (dep[i] === 0 && /^\s*(abstract\s+)?(contract|interface|library)\s+(\w+)/.test(lines[i])) {
        const m = /(contract|interface|library)\s+(\w+)/.exec(lines[i]);
        curContract = { name: m[2], end: closeOf(i) };
        marks.push({ b: up(i), kind: "setup", name: m[2], start: i, cEnd: curContract.end });
      } else if (dep[i] === 1 && /^\s*(function|modifier|constructor|receive|fallback)\b/.test(lines[i])) {
        const m = /^\s*(function|modifier|constructor|receive|fallback)\s*(\w*)/.exec(lines[i]);
        let e = i;
        while (e < lines.length && dep[e + 1] !== 1) e++;
        marks.push({ b: up(i), kind: m[1], name: m[2] || m[1], end: e + 1, contract: curContract && curContract.name });
      }
    }
    const blocks = [];
    marks.forEach((mk, k) => {
      const nb = k + 1 < marks.length ? marks[k + 1].b : lines.length;
      let str = lines.slice(mk.b, nb).join("\n");
      if (k + 1 < marks.length) str += "\n";
      let ce;
      if (mk.kind === "setup") {
        ce = nb;
        if (mk.cEnd < nb) ce = mk.cEnd;
        while (ce > mk.b && !lines[ce - 1].trim()) ce--;
      } else if (mk.kind === "header") {
        ce = nb; while (ce > 0 && !lines[ce - 1].trim()) ce--;
      } else ce = mk.end;
      const code = lines.slice(mk.b, ce).join("\n");
      if (!str.startsWith(code)) throw new Error("split mismatch in " + file);
      blocks.push({ file, kind: mk.kind, name: mk.name, contract: mk.contract || mk.name, code, tail: str.slice(code.length), str });
    });
    return blocks;
  }

  const meaningful = (code) => code.split("\n").map((l, i) => ({ l, i })).filter((x) => { const t = x.l.trim(); return t && !/^\/\//.test(t) && !/^[{}]+$/.test(t); });
  const docOf = (code) => code.split("\n").filter((l) => /^\s*\/\/\/?/.test(l)).map((l) => l.replace(/^\s*\/\/\/?\s*/, "")).join(" ").trim();

  function title(b) {
    if (b.kind === "header") return "The top of the file";
    if (b.kind === "setup") return "The " + b.name + " shell and its state";
    if (b.kind === "constructor") return "The constructor";
    if (b.kind === "modifier") return "The " + b.name + " modifier";
    return "The " + b.name + " function";
  }
  function why(b) {
    const doc = docOf(b.code);
    if (b.kind === "header") return "Every Solidity file starts with a license comment, a compiler version, and an import for anything it uses from another file.";
    if (b.kind === "setup") return "This declares the contract and the data it stores on chain between calls." + (doc ? " " + doc : "");
    if (b.kind === "modifier") return "A modifier wraps a function with a rule. The underscore is where the wrapped function runs." + (doc ? " " + doc : "");
    if (/^test/.test(b.name) || b.name === "setUp") return b.name === "setUp" ? "Runs before every test so each one starts from a clean state." : "A test. It passes if it finishes without a revert and every assert holds." + (doc ? " " + doc : "");
    if (/^invariant/.test(b.name)) return "An invariant is a rule that must hold after every random sequence of calls." + (doc ? " " + doc : "");
    return doc || "Write this function. Use the hints if you are not sure where to start.";
  }

  const cache = {};
  function blocks(L) {
    if (cache[L.id]) return cache[L.id];
    const out = [];
    L.files.forEach((f) => {
      if (GIVEN[f.name]) return;
      const raw = parse(LABFILES[f.key], f.name), merged = [];
      raw.forEach((b) => {
        b.names = [b.kind === "setup" ? "shell" : b.kind === "header" ? "header" : b.name];
        b.lines = meaningful(b.code);
        const c = merged[merged.length - 1];
        if (c && c.kind !== "header" && b.kind !== "header" && b.kind !== "setup" && c.contract === b.contract && c.lines.length + b.lines.length <= 6) {
          c.code = c.str + b.code; c.tail = b.tail; c.str = c.str + b.str; c.names.push(b.name); c.merged = true; c.lines = meaningful(c.code);
        } else merged.push(b);
      });
      merged.forEach((b) => {
        b.idx = out.length;
        b.t = b.merged ? "The " + b.contract + " contract: " + b.names.join(", ") : title(b);
        b.why = b.merged ? "These pieces are short, so you write them together: " + b.names.join(", ") + ". " + (docOf(b.code) || "") : why(b);
        out.push(b);
      });
    });
    cache[L.id] = out;
    return out;
  }
  const given = (L) => { const o = {}; L.files.forEach((f) => { if (GIVEN[f.name]) o[f.name] = LABFILES[f.key]; }); return o; };
  const depthOf = (t) => { let d = 0; for (const ch of strip(t)) { if (ch === "{") d++; else if (ch === "}") d--; } return d; };

  /* the project as built so far, plus a draft of the current piece */
  function assemble(L, n, draft) {
    const bl = blocks(L), files = given(L), parts = {};
    for (let i = 0; i < n && i < bl.length; i++) parts[bl[i].file] = (parts[bl[i].file] || "") + bl[i].str;
    for (const k in parts) files[k] = parts[k];
    if (draft != null && n < bl.length) {
      const cur = bl[n], base = parts[cur.file] || "";
      let t = base + draft + "\n";
      for (let k = depthOf(t); k > 0; k--) t += "}\n";
      files[cur.file] = t;
    }
    return files;
  }
  function builtText(L, n) { const bl = blocks(L), parts = {}; for (let i = 0; i < n && i < bl.length; i++) parts[bl[i].file] = (parts[bl[i].file] || "") + bl[i].str; return parts; }

  /* compare a draft with the reference, line by line, ignoring spaces, comments and brace placement */
  function match(b, draft) {
    const want = b.lines.map((x) => ({ n: norm(x.l), l: x.l.trim() })).filter((x) => x.n);
    const have = draft.split("\n").map(norm).filter(Boolean);
    let p = 0, hit = 0;
    const missing = [];
    want.forEach((w) => { let j = p; while (j < have.length && have[j] !== w.n) j++; if (j < have.length) { hit++; p = j + 1; } else missing.push(w.l); });
    const need = want.length <= 3 ? want.length : Math.ceil(want.length * 0.8);
    return { ok: hit >= need, hit, total: want.length, missing };
  }
  const EX = [
    [/^pragma\s+solidity/, () => "Tells the compiler which Solidity versions can build this file. A caret means that version or any newer one in the same series."],
    [/^import\b/, () => "Brings code from another file into this one, so you can use its names here."],
    [/^interface\s+(\w+)/, (m) => "Declares `" + m[1] + "`, an interface: a list of function signatures with no code. It lets one contract call another without importing all of its code."],
    [/^contract\s+(\w+)\s+is\s+(\w+)/, (m) => (m[2] === "Test" ? null : "Declares `" + m[1] + "` and makes it inherit from `" + m[2] + "`, so it starts with everything `" + m[2] + "` has.")],
    [/^contract\s+(\w+)/, (m) => "Declares the contract `" + m[1] + "`. Everything between its braces is its code and the data it stores."],
    [/^mapping\s*\(/, (m) => { const n = /(\w+)\s*(=|;)/.exec(m.input.replace(/mapping\s*\(.*?\)\s*(public|private|internal)?/, "")); return "A mapping" + (n ? " named `" + n[1] + "`" : "") + ": a lookup table kept on chain. You read it with `name[key]` and get the value stored for that key. Unset keys read as zero."; }],
    [/^[\w.\[\]]+\s+(public|private|internal|immutable|constant)\b[^=;(]*?(\w+)\s*(=|;)/, (m) => "A state variable named `" + m[2] + "`. It is stored on chain and keeps its value between calls."],
    [/^constructor\s*\(/, () => "Runs once, when the contract is deployed. It sets the starting values and can never be called again."],
    [/^modifier\s+(\w+)/, (m) => "A reusable rule. Put `" + m[1] + "` after a function's name and this code wraps that function."],
    [/^_;/, () => "The wrapped function runs here. Code above this line runs first and code below it runs last."],
    [/^receive\s*\(\s*\)/, () => "Runs when the contract is sent plain ETH with no function call. This is the moment an attacker's code gets control."],
    [/^function\s+(?!test|invariant|setUp)(\w+)\s*\(([^)]*)\)\s*(.*)$/, (m) => {
      const w = m[3], p = m[2].trim();
      const bits = [];
      if (/\bexternal\b/.test(w)) bits.push("`external` means wallets and other contracts can call it"); else if (/\bpublic\b/.test(w)) bits.push("`public` means anyone can call it, and so can this contract"); else if (/\binternal\b/.test(w)) bits.push("`internal` means only this contract and its children can call it"); else if (/\bprivate\b/.test(w)) bits.push("`private` means only this contract can call it");
      if (/\bpayable\b/.test(w)) bits.push("`payable` means it can receive ETH");
      if (/\bview\b/.test(w)) bits.push("`view` means it only reads data"); if (/\bpure\b/.test(w)) bits.push("`pure` means it touches no data");
      const r = /returns\s*\(([^)]*)\)/.exec(w);
      if (r) bits.push("it hands back `" + r[1].trim() + "`");
      return "Declares the function `" + m[1] + "`" + (p ? " with inputs `" + p + "`" : " with no inputs") + (bits.length ? ". " + bits.join(", ") : "") + ".";
    }],
    [/^require\s*\(/, () => "Reverts the whole call, with the message, if the condition is false. This is how a contract refuses bad input."],
    [/^\(bool\s+(\w+),\s*\)\s*=\s*([\w.]+)\.call\{value:\s*([^}]+)\}/, (m) => "Sends " + m[3].trim() + " of ETH to `" + m[2] + "` with a low level call. That address's code runs for a moment, which is where reentrancy comes from. `" + m[1] + "` says whether the send worked."],
    [/^([\w.]+\[[^\]]+\])\s*(\+|-)=/, (m) => (m[2] === "+" ? "Adds to" : "Subtracts from") + " the stored value `" + m[1] + "`."],
    [/^return\b/, () => "Hands this value back to whoever called the function."],
    [/^if\s*\(/, () => "Runs the next statement only when this condition is true."],
    [/^for\s*\(/, () => "A loop. It repeats its body while the condition holds."],
  ];
  const explain = (l) => {
    const t = l.trim().replace(/\s*\/\/.*$/, "");
    for (const [re, f] of EX) { const m = re.exec(t); if (m) { m.input = t; const r = f(m); if (r) return r; } }
    const base = typeof flExplain === "function" ? flExplain(l) : "";
    if (base && !/^Read it left to right/.test(base)) return base;
    const a = /^([\w.\[\]]+)\s*=\s*(.+?);?$/.exec(t);
    if (a) return /^(\d|true|false|")/.test(a[2]) ? "Sets `" + a[1] + "` to `" + a[2].trim() + "`." : "Stores the result of `" + a[2].trim() + "` in `" + a[1] + "`.";
    const c = /^(\w+)\s*\(.*\)\s*;?$/.exec(t);
    if (c) return "Calls the helper `" + c[1] + "` that is defined in this contract.";
    return "Read it left to right. Each name is either a variable you made or a function on the contract.";
  };
  /* the reference text shown down to the k-th meaningful line */
  function reveal(b, k) {
    if (k <= 0) return "";
    const last = b.lines[Math.min(k, b.lines.length) - 1];
    return b.code.split("\n").slice(0, last.i + 1).join("\n");
  }
  return { blocks, assemble, builtText, match, explain, reveal, parse, norm };
})();
if (typeof module !== "undefined") module.exports = { LB };
