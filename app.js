/* Solidity Dojo UI. Progress is kept in localStorage when available. */
(function () {
  const KEY = "solidity-dojo-v1";
  const byId = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
  const drillBy = Object.fromEntries(DRILLS.map((d) => [d.id, d]));
  const CLASSES = PLAYBOOK.map((p) => p.name);
  const VIEWS = ["today", "train", "arena", "career", "playbook", "roadmap"];
  const CSUBS = ["ready", "lab", "acct", "reports", "jobs"];
  const DAILY_GOAL = 3;

  const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
  const fresh = () => ({ v: 4, status: {}, hints: {}, drafts: {}, lw: {}, lb: {}, sbx: "", cid: "1.1", view: "today", sr: {}, act: {}, notes: {}, cal: [], arena: {}, ad: null, weak: {},
    lab: {}, acct: {}, fnd: {}, jobs: [], role: "engineer", csub: "ready", mpd: 45, dpw: 5, hist: [], bk: 0, t: 0, rs: 0 });
  let S = fresh();
  const mem = { sel: {}, wrong: {}, res: {}, conf: {}, rdraft: {}, confirm: false, msg: null, backup: false, note: "", copied: "", stored: true,
    review: null, coach: {}, fr: {}, sbx: false, sbxr: null, sbxRuns: 256, frTok: 0, pm: null, al: null, acls: "", asev: "H", flash: "", queued: 0 };

  /* ---------- storage: clean everything that comes from storage or a backup code ---------- */
  const int = (x, lo, hi) => { x = Math.floor(+x); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : null; };
  const okSev = (s) => s === "H" || s === "M" || s === "L";

  function cleanFindings(arr, d) {
    const seen = new Set(), out = [];
    (Array.isArray(arr) ? arr : []).forEach((f) => {
      if (!f || typeof f !== "object") return;
      const line = Math.floor(+f.line);
      if (!(line >= 1 && line <= d.lines.length) || seen.has(line) || !CLASSES.includes(f.cls) || !okSev(f.sev)) return;
      seen.add(line); out.push({ line, cls: f.cls, sev: f.sev });
    });
    return out.slice(0, 30);
  }
  function cleanRes(r, d) {
    if (!r || typeof r !== "object") return null;
    const o = { score: int(r.score, 0, 9999), max: d.max, pct: int(r.pct, 0, 100), fp: int(r.fp, 0, 999), penalty: int(r.penalty, 0, 9999),
      found: int(r.found, 0, 99), total: d.bugs.length, rating: typeof r.rating === "string" ? r.rating.slice(0, 20) : "", time: int(r.time || 0, 0, 1e7) || 0,
      hits: {}, findings: cleanFindings(r.findings, d) };
    if ([o.score, o.pct, o.fp, o.penalty, o.found].some((x) => x === null)) return null;
    if (r.hits && typeof r.hits === "object") d.bugs.forEach((b) => {
      const h = r.hits[b.n];
      if (h && ["exact", "severity", "class"].includes(h.kind) && int(h.got, 0, 100) !== null) o.hits[b.n] = { got: int(h.got, 0, 100), kind: h.kind, cls: CLASSES.includes(h.cls) ? h.cls : b.cls, sev: okSev(h.sev) ? h.sev : "M" };
    });
    return o;
  }

  function clean(raw) {
    const o = fresh();
    if (!raw || typeof raw !== "object") return o;
    if (raw.status && typeof raw.status === "object") for (const id in raw.status) if (byId[id] && (raw.status[id] === "solved" || raw.status[id] === "revealed")) o.status[id] = raw.status[id];
    if (raw.hints && typeof raw.hints === "object") for (const id in raw.hints) if (byId[id] && Number.isFinite(+raw.hints[id])) o.hints[id] = Math.max(0, Math.min(byId[id].hints.length, Math.floor(+raw.hints[id])));
    if (raw.drafts && typeof raw.drafts === "object") for (const id in raw.drafts) if (byId[id] && typeof raw.drafts[id] === "string" && raw.drafts[id].length < 60000) o.drafts[id] = raw.drafts[id];
    if (raw.lw && typeof raw.lw === "object") LAB.forEach((L) => {
      const e = raw.lw[L.id]; if (!e || typeof e !== "object") return;
      const m = {}; let n = 0;
      for (const k in e) if (/^(src|test)\/[\w.\-\/]{1,50}\.sol$/.test(k) && !k.includes("..") && typeof e[k] === "string" && e[k].length < 30000 && n++ < 8) m[k] = e[k];
      if (Object.keys(m).length) o.lw[L.id] = m;
    });
    if (raw.lb && typeof raw.lb === "object") LAB.forEach((L) => {
      const e = raw.lb[L.id]; if (!e || typeof e !== "object") return;
      const n = Math.max(0, Math.min(40, Math.floor(+e.n) || 0)), d = typeof e.d === "string" ? e.d.slice(0, 6000) : "";
      if (n || d) o.lb[L.id] = { n, d };
    });
    if (typeof raw.sbx === "string" && raw.sbx.length < 60000) o.sbx = raw.sbx;
    if (byId[raw.cid]) o.cid = raw.cid;
    if (VIEWS.includes(raw.view)) o.view = raw.view;
    if (raw.sr && typeof raw.sr === "object") for (const id in raw.sr) {
      const e = raw.sr[id];
      if (!byId[id] || !e || typeof e !== "object") continue;
      const box = int(e.box, 1, 5), due = int(e.due, 0, 1e6);
      if (box !== null && due !== null) o.sr[id] = { box, due, lapses: int(e.lapses || 0, 0, 999) || 0 };
    }
    if (raw.act && typeof raw.act === "object") {
      const days = Object.keys(raw.act).map((k) => int(k, 0, 1e6)).filter((d) => d !== null).sort((a, b) => b - a).slice(0, 120);
      days.forEach((d) => { const n = int(raw.act[d], 0, 999); if (n) o.act[d] = n; });
    }
    if (raw.notes && typeof raw.notes === "object") for (const id in raw.notes) if (byId[id] && typeof raw.notes[id] === "string" && raw.notes[id].trim()) o.notes[id] = raw.notes[id].slice(0, 600);
    if (Array.isArray(raw.cal)) o.cal = raw.cal.filter((a) => Array.isArray(a) && [0, 1, 2].includes(a[0]) && (a[1] === 0 || a[1] === 1)).map((a) => [a[0], a[1]]).slice(-300);
    if (raw.arena && typeof raw.arena === "object") for (const id in raw.arena) {
      const d = drillBy[id], e = raw.arena[id];
      if (!d || !e || typeof e !== "object") continue;
      const best = int(e.best, 0, 9999), pct = int(e.pct, 0, 100), runs = int(e.runs, 0, 9999);
      if (best === null || pct === null || runs === null) continue;
      o.arena[id] = { best, pct, runs, time: int(e.time || 0, 0, 1e7) || 0, res: cleanRes(e.res, d) };
    }
    if (raw.ad && typeof raw.ad === "object" && drillBy[raw.ad.id]) {
      const d = drillBy[raw.ad.id];
      o.ad = { id: d.id, start: int(raw.ad.start, 0, 9e15) || Date.now(), findings: cleanFindings(raw.ad.findings, d) };
    }
    if (raw.weak && typeof raw.weak === "object") for (const c in raw.weak) if (CLASSES.includes(c) && int(raw.weak[c], 1, 999)) o.weak[c] = int(raw.weak[c], 1, 999);
    const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
    if (raw.lab && typeof raw.lab === "object") LAB.forEach((L) => {
      const e = raw.lab[L.id]; if (!e || typeof e !== "object") return;
      const cur = e.gv === 3;
      const ck = L.steps.map((_, i) => cur && !!(Array.isArray(e.ck) && e.ck[i] === true));
      const n = {};
      if (cur && e.n && typeof e.n === "object") L.steps.forEach((_, i) => { const v = str(e.n[i], 800); if (v) n[i] = v; });
      const f = {};
      [["target", 300], ["command", 300], ["proves", 1200], ["stops", 1200], ["rule", 300], ["url", 200]].forEach((k) => { const v = str(e.f && e.f[k[0]], k[1]); if (v) f[k[0]] = v; });
      if (ck.some(Boolean) || Object.keys(f).length || Object.keys(n).length) o.lab[L.id] = { ck, f, n, gv: 3 };
    });
    if (raw.acct && typeof raw.acct === "object") ACCT.forEach((w) => {
      const e = raw.acct[w.id]; if (!e || typeof e !== "object") return;
      const r = w.q.map((_, i) => { const v = Array.isArray(e.r) ? e.r[i] : 0; return v === 1 || v === 2 ? v : 0; });
      const n = w.q.map((_, i) => int(Array.isArray(e.n) ? e.n[i] : 0, 0, 99) || 0);
      if (r.some(Boolean) || n.some(Boolean)) o.acct[w.id] = { r, n };
    });
    if (raw.fnd && typeof raw.fnd === "object") FINDINGS.forEach((f) => {
      const e = raw.fnd[f.id]; if (!e || typeof e !== "object") return;
      const d = {};
      ["title", "impact", "likely", "root", "poc", "fix"].forEach((k) => { const v = str(e.draft && e.draft[k], 1800); if (v) d[k] = v; });
      if (e.draft && ["H", "M", "L"].includes(e.draft.sev)) d.sev = e.draft.sev;
      const best = int(e.best || 0, 0, 100) || 0, runs = int(e.runs || 0, 0, 999) || 0;
      if (best || runs || Object.keys(d).length) o.fnd[f.id] = { best, runs, draft: d, last: int(e.last, 0, 100) };
    });
    if (Array.isArray(raw.jobs)) raw.jobs.slice(0, 6).forEach((j) => {
      if (!j || typeof j !== "object") return;
      const id = str(j.id, 20).replace(/[^\w-]/g, ""), name = str(j.name, 60), text = str(j.text, 6000);
      if (id && name && text.trim() && !o.jobs.some((x) => x.id === id)) o.jobs.push({ id, name, text });
    });
    if (ROLES.some((r) => r.id === raw.role)) o.role = raw.role;
    if (CSUBS.includes(raw.csub)) o.csub = raw.csub;
    o.mpd = int(raw.mpd, 10, 600) || 45; o.dpw = int(raw.dpw, 1, 7) || 5;
    if (Array.isArray(raw.hist)) { const seen = {}; raw.hist.forEach((h) => { if (Array.isArray(h)) { const d = int(h[0], 0, 1e6), v = int(h[1], 0, 100); if (d !== null && v !== null) seen[d] = v; } }); o.hist = Object.keys(seen).map(Number).sort((a, b) => a - b).slice(-120).map((d) => [d, seen[d]]); }
    o.bk = int(raw.bk || 0, 0, 9e15) || 0; o.t = int(raw.t || 0, 0, 9e15) || 0; o.rs = int(raw.rs || 0, 0, 9e15) || 0;
    return o;
  }

  /* Three storage layers, newest data wins and progress is only ever merged, never dropped:
     1. localStorage (instant), 2. IndexedDB (a second copy, survives some clears that wipe localStorage),
     3. your Claude account (only when the page is private and the runtime offers it). */
  const L = { ls: false, idb: false, cloud: false, big: false };
  let lastBody = null, timer = null;
  const body = () => { const o = Object.assign({}, S); delete o.t; return JSON.stringify(o); };

  try {
    const probe = KEY + "-probe";
    localStorage.setItem(probe, "1"); localStorage.removeItem(probe);
    L.ls = true;
    const raw = localStorage.getItem(KEY);
    if (raw) S = clean(JSON.parse(raw));
  } catch (e) { L.ls = false; }
  lastBody = body();
  mem.stored = L.ls;

  const dbp = { p: null };
  const idbOpen = () => dbp.p || (dbp.p = new Promise((res, rej) => {
    try {
      const rq = indexedDB.open("solidity-dojo", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("kv");
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => { dbp.p = null; rej(rq.error); };
      rq.onblocked = () => { dbp.p = null; rej(new Error("blocked")); };
    } catch (e) { dbp.p = null; rej(e); }
  }));
  const idbGet = () => idbOpen().then((db) => new Promise((res, rej) => { const r = db.transaction("kv").objectStore("kv").get(KEY); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }));
  const idbSet = (str) => idbOpen().then((db) => new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(str, KEY); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }))
    .then(() => { L.idb = true; }, () => { L.idb = false; }).then(savedLine);

  let cloud = null, cloudBusy = false, cloudTimer = null, cloudLast = "";
  function cloudSoon() { if (!cloud) return; clearTimeout(cloudTimer); cloudTimer = setTimeout(cloudPush, 2500); }
  async function cloudPush() {
    if (!cloud) return;
    if (cloudBusy) { cloudSoon(); return; }
    const str = JSON.stringify(S);
    if (str === cloudLast) return;
    if (str.length > 230000) { L.big = true; savedLine(); return; }
    cloudBusy = true;
    try { await cloud.set({ json: str, t: S.t }); cloudLast = str; L.cloud = true; } catch (e) { L.cloud = false; }
    cloudBusy = false; savedLine();
  }
  async function cloudInit(tries) {
    try {
      if (!window.claude || typeof window.claude.use !== "function") { if ((tries || 0) < 12) setTimeout(() => cloudInit((tries || 0) + 1), 700); return; }
      const wait = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), 10000))]);
      const db = await wait(window.claude.use("db")), user = await wait(window.claude.use("user"));
      if (!db || !user) return;
      const id = await user.id();
      if (!id) return;
      cloud = db.collection("data/users/" + id).doc("progress");
      const snap = await cloud.get();
      if (snap.exists) {
        const d = snap.data();
        if (d && typeof d.json === "string") { cloudLast = d.json; if (reconcile(clean(JSON.parse(d.json)))) { mem.skipSave = false; render(); } }
      }
      L.cloud = true; savedLine(); cloudSoon();
    } catch (e) { L.cloud = false; savedLine(); }
  }

  function persistAll() {
    const str = JSON.stringify(S);
    try { localStorage.setItem(KEY, str); L.ls = true; } catch (e) { L.ls = false; }
    mem.stored = L.ls || L.idb || L.cloud;
    idbSet(str);
    cloudSoon();
  }
  /* Only write when something changed, so an idle or stale tab can never overwrite newer progress. */
  function saveNow() {
    clearTimeout(timer); timer = null;
    const b = body();
    if (b !== lastBody) { S.t = Date.now(); lastBody = b; persistAll(); }
    savedLine();
  }
  function savedLine() {
    const el = document.getElementById("saved");
    if (!el) return;
    const parts = [];
    if (L.ls) parts.push("this browser");
    if (L.idb) parts.push("backup copy");
    if (L.cloud) parts.push("your Claude account");
    mem.stored = parts.length > 0;
    el.textContent = parts.length ? "Saved: " + parts.join(", ") : "Not saved: storage is blocked here. Copy a backup code now.";
    el.className = parts.length ? "saved" : "saved bad";
  }
  const save = saveNow;
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(saveNow, 400); };
  const edFull = (c, ed) => (c.foundry ? FL.fullFile(c, ed.value) : ed.value);
  function flush() {
    const ed = document.getElementById("editor");
    const c = curQ();
    if (ed && S.view === "train" && !mem.sbx && c && c.type === "code" && !(mem.review && mem.review.active) && edFull(c, ed) !== c.starter) S.drafts[c.id] = edFull(c, ed);
    const sb = document.getElementById("sbx-ed");
    if (sb && mem.sbx) S.sbx = sb.value.slice(0, 59000);
    const nt = document.getElementById("note");
    if (nt && c && nt.value.trim()) S.notes[c.id] = nt.value.slice(0, 600);
    saveNow();
  }

  /* Bring another copy of the progress in. Reset on another device wins; otherwise merge (progress only grows). */
  function reconcile(R) {
    if (R.rs > S.rs) { const v = S.view, c = S.cid, cs = S.csub; S = R; S.view = v; S.cid = c; S.csub = cs; lastBody = null; return true; }
    if (R.t < S.rs) return false;
    const r = mergeState(R);
    if (r.changed) lastBody = null;
    return r.changed;
  }
  /* Another tab or window saved: adopt its progress (each tab keeps its own page and question). */
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const inc = clean(JSON.parse(e.newValue));
      if (inc.t <= S.t && inc.rs <= S.rs) return;
      const ed = document.getElementById("editor"), c = curQ();
      const keep = ed && c && !mem.sbx && !reviewing() && edFull(c, ed) !== c.starter ? edFull(c, ed) : null;
      inc.view = S.view; inc.cid = S.cid; inc.csub = S.csub;
      S = inc; lastBody = body();
      if (keep !== null) S.drafts[c.id] = keep;
      mem.skipSave = true; render();
    } catch (err) {}
  });
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  /* ---------- backup codes ---------- */
  const enc = () => "DOJO2:" + btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  function mergeState(inc) {
    const before = body();
    let n = 0;
    for (const id in inc.status) {
      if (S.status[id] !== "solved" && (S.status[id] !== "revealed" || inc.status[id] === "solved")) { if (S.status[id] !== inc.status[id]) n++; S.status[id] = inc.status[id]; }
    }
    for (const id in inc.hints) S.hints[id] = Math.max(S.hints[id] || 0, inc.hints[id]);
    for (const id in inc.drafts) if (S.drafts[id] == null) S.drafts[id] = inc.drafts[id];
    if (!S.sbx && inc.sbx) S.sbx = inc.sbx;
    for (const id in inc.lw) if (!S.lw[id]) S.lw[id] = inc.lw[id];
    for (const id in inc.lb) if (!S.lb[id] || inc.lb[id].n > S.lb[id].n) S.lb[id] = inc.lb[id];
    for (const id in inc.sr) { if (!S.sr[id]) { S.sr[id] = inc.sr[id]; n++; } else if (inc.sr[id].box > S.sr[id].box) { S.sr[id] = inc.sr[id]; } }
    for (const d in inc.act) S.act[d] = Math.max(S.act[d] || 0, inc.act[d]);
    for (const id in inc.notes) if (!S.notes[id]) { S.notes[id] = inc.notes[id]; n++; }
    if (!S.cal.length) S.cal = inc.cal;
    for (const id in inc.arena) if (!S.arena[id] || inc.arena[id].best > S.arena[id].best) { S.arena[id] = inc.arena[id]; n++; }
    for (const c in inc.weak) S.weak[c] = Math.max(S.weak[c] || 0, inc.weak[c]);
    for (const id in inc.lab) {
      const a = S.lab[id], b = inc.lab[id];
      if (!a) { S.lab[id] = b; n++; continue; }
      b.ck.forEach((v, i) => { if (v && !a.ck[i]) { a.ck[i] = true; n++; } });
      a.n = a.n || {}; for (const k in (b.n || {})) if (!a.n[k]) a.n[k] = b.n[k];
      for (const k in b.f) if (!a.f[k]) { a.f[k] = b.f[k]; n++; }
    }
    for (const id in inc.acct) {
      const a = S.acct[id], b = inc.acct[id];
      if (!a) { S.acct[id] = b; n++; continue; }
      b.r.forEach((v, i) => { if (v === 1 || (v === 2 && !a.r[i])) { if (a.r[i] !== v) n++; a.r[i] = v; } a.n[i] = Math.max(a.n[i], b.n[i]); });
    }
    for (const id in inc.fnd) {
      const a = S.fnd[id], b = inc.fnd[id];
      if (!a) { S.fnd[id] = b; n++; continue; }
      if (b.best > a.best) { a.best = b.best; n++; }
      a.runs = Math.max(a.runs, b.runs);
      for (const k in b.draft) if (!a.draft[k]) a.draft[k] = b.draft[k];
    }
    inc.jobs.forEach((j) => { if (S.jobs.length < 6 && !S.jobs.some((x) => x.id === j.id)) { S.jobs.push(j); n++; } });
    const hs = {}; S.hist.concat(inc.hist).forEach((h) => { hs[h[0]] = Math.max(hs[h[0]] || 0, h[1]); });
    S.hist = Object.keys(hs).map(Number).sort((a, b) => a - b).slice(-120).map((d) => [d, hs[d]]);
    if (inc.t > S.t) { S.role = inc.role; S.mpd = inc.mpd; S.dpw = inc.dpw; }
    S.bk = Math.max(S.bk, inc.bk); S.t = Math.max(S.t, inc.t);
    return { n, changed: body() !== before };
  }
  function mergeIn(code) {
    let txt = String(code || "").trim();
    if (txt.startsWith("DOJO2:")) txt = decodeURIComponent(escape(atob(txt.slice(6).replace(/\s+/g, ""))));
    return mergeState(clean(JSON.parse(txt))).n;
  }

  /* ---------- helpers ---------- */
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  const KW = /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*")|\b(pragma|solidity|contract|interface|library|abstract|function|returns|return|external|public|internal|private|view|pure|payable|memory|calldata|storage|mapping|struct|event|emit|error|revert|require|if|else|for|while|modifier|constructor|receive|fallback|immutable|constant|unchecked|import|is|new|delete|assembly|override|virtual|indexed|try|catch)\b|\b(uint256|uint128|uint112|uint96|uint80|uint64|uint8|int256|address|bool|bytes32|bytes4|bytes|string|uint)\b|\b(\d[\d_]*(?:e\d+)?)\b/g;
  FL.init({ esc, inline, hl: (code) => hl(code) });
  const hl = (code) => esc(code).replace(KW, (m, c, s, k, t, n) =>
    c ? `<span class="t-c">${m}</span>` : s ? `<span class="t-s">${m}</span>` :
    k ? `<span class="t-k">${m}</span>` : t ? `<span class="t-t">${m}</span>` : `<span class="t-n">${m}</span>`);

  const idx = (id) => CHALLENGES.findIndex((c) => c.id === id);
  const levelOf = (n) => CHALLENGES.filter((c) => c.lv === n);
  const doneCount = (list) => list.filter((c) => S.status[c.id]).length;
  const LET = "ABCD";
  const CONF = ["Guess", "Think so", "Sure"];
  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const list = (arr, cls) => `<ul class="${cls}">${arr.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`;
  const CAR = makeCareer({
    S: () => S, esc, inline, hl, plural, byId, render, touch, saveSoon,
    goQ: (id) => { mem.review = null; S.cid = id; S.view = "train"; mem.msg = null; },
  });
  const goLinks = (ids) => ids.map((id) => `<button class="mini ${S.status[id] || ""}" data-act="go" data-id="${id}" title="${esc(byId[id].title)}">${id}</button>`).join("");

  /* ---------- learning engine ---------- */
  function touch() {
    const d = today();
    S.act[d] = (S.act[d] || 0) + 1;
    const keep = Object.keys(S.act).map(Number).sort((a, b) => b - a).slice(0, 120);
    const next = {}; keep.forEach((k) => { next[k] = S.act[k]; }); S.act = next;
  }
  function streak() {
    let d = today(), n = 0;
    if (!(S.act[d] > 0)) d--;
    while (S.act[d] > 0) { n++; d--; }
    return n;
  }
  function schedule(id, outcome) {
    const e = S.sr[id] || { box: 1, due: today(), lapses: 0 };
    let box = e.box, lapses = e.lapses, days;
    if (outcome === "first-clean") box = 2;
    else if (outcome === "first-shaky") box = 1;
    else if (outcome === "clean") box = Math.min(5, e.box + 1);
    else if (outcome === "lapse") { box = 1; lapses++; }
    days = outcome === "shaky" ? 2 : INTERVALS[box];
    S.sr[id] = { box, due: today() + days, lapses };
  }
  const dueIds = () => Object.keys(S.sr).filter((id) => byId[id] && S.sr[id].due <= today()).sort((a, b) => S.sr[a].due - S.sr[b].due);
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function mixedIds(n) {
    const pool = shuffle(CHALLENGES.filter((c) => S.status[c.id]).map((c) => c.id));
    const out = [], seen = new Set();
    pool.forEach((id) => { const k = byId[id].sec || "·" + byId[id].lv; if (out.length < n && !seen.has(k)) { seen.add(k); out.push(id); } });
    pool.forEach((id) => { if (out.length < n && !out.includes(id)) out.push(id); });
    return out;
  }
  const nextUp = () => CHALLENGES.find((c) => !S.status[c.id]);
  function weakScore(cls) {
    let n = S.weak[cls] || 0;
    CHALLENGES.forEach((c) => { if (c.sec === cls) n += (S.status[c.id] === "revealed" ? 1 : 0) + (S.sr[c.id] ? S.sr[c.id].lapses : 0); });
    return n;
  }
  const weakList = () => CLASSES.map((c) => [c, weakScore(c)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);

  function mark(id, st, shaky) {
    if (S.status[id]) return;
    S.status[id] = st;
    const wrong = (mem.wrong[id] || []).length;
    const clean = st === "solved" && (S.hints[id] || 0) === 0 && wrong === 0 && !shaky;
    schedule(id, clean ? "first-clean" : "first-shaky");
    touch(); save();
  }

  /* ---------- review mode ---------- */
  const reviewing = () => !!(mem.review && mem.review.active);
  const curQ = () => (reviewing() && !mem.review.done ? byId[mem.review.cur] : byId[S.cid]);
  function view(c) {
    const R = reviewing() && !mem.review.done && mem.review.cur === c.id ? mem.review : null;
    return R ? { R, st: R.result, hu: R.hints, key: "r:" + c.id } : { R: null, st: S.status[c.id], hu: S.hints[c.id] || 0, key: c.id };
  }
  function resetKeys(id) { const k = "r:" + id; delete mem.sel[k]; delete mem.wrong[k]; delete mem.res[k]; delete mem.conf[k]; delete mem.rdraft[id]; delete mem.fr[k]; }
  function startReview(ids) {
    ids = ids.filter((id) => byId[id]);
    if (!ids.length) return;
    ids.forEach(resetKeys);
    mem.review = { active: true, queue: ids, i: 0, cur: ids[0], hints: 0, wrong: 0, result: null, outcome: null, guess: false, done: false, summary: [] };
    mem.msg = null; S.view = "train";
  }
  function finishReview(result) {
    const R = mem.review;
    if (R.result) return;
    R.result = result;
    R.outcome = result === "revealed" ? "lapse" : (R.hints === 0 && R.wrong === 0 && !R.guess ? "clean" : "shaky");
    schedule(R.cur, R.outcome);
    R.summary.push({ id: R.cur, outcome: R.outcome, days: S.sr[R.cur].due - today() });
    touch(); save();
  }
  function advanceReview(skip) {
    const R = mem.review;
    if (skip && !R.result) R.summary.push({ id: R.cur, outcome: "skipped", days: 0 });
    R.i++;
    if (R.i >= R.queue.length) { R.done = true; return; }
    R.cur = R.queue[R.i]; R.hints = 0; R.wrong = 0; R.result = null; R.outcome = null; R.guess = false;
    resetKeys(R.cur); mem.msg = null;
  }

  /* ---------- rendering: shared ---------- */
  function renderTop() {
    const solved = CHALLENGES.filter((c) => S.status[c.id] === "solved").length;
    const rev = CHALLENGES.filter((c) => S.status[c.id] === "revealed").length;
    const total = CHALLENGES.length;
    $("#progress-text").textContent = `${solved} solved, ${rev} revealed, ${total - solved - rev} to go`;
    $("#bar-solved").style.width = (solved / total) * 100 + "%";
    $("#bar-rev").style.width = (rev / total) * 100 + "%";
    VIEWS.forEach((v) => $("#btn-" + v).classList.toggle("on", S.view === v));
    const due = dueIds().length;
    const bd = $("#due-badge"); bd.hidden = !due; bd.textContent = due || "";
    $("#btn-today").setAttribute("aria-label", due ? `Today, ${due} due for review` : "Today");
  }

  function renderTabs() {
    const cur = byId[S.cid].lv;
    $("#levels").innerHTML = LEVELS.map((L) => {
      const list = levelOf(L.n);
      return `<button class="lvl ${L.n === cur ? "on" : ""}" data-act="level" data-n="${L.n}">
        <span class="lvl-name">${L.name}</span>
        <span class="lvl-count">${doneCount(list)}/${list.length}</span></button>`;
    }).join("");
    $("#level-blurb").textContent = LEVELS[cur - 1].blurb;
    { const box = $("#levels"), on = box.querySelector(".lvl.on"); if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; }
    $("#chips").innerHTML = levelOf(cur).map((c, i) => {
      const st = S.status[c.id] || "todo";
      const due = S.sr[c.id] && S.sr[c.id].due <= today() ? "due" : "";
      return `<button class="chip ${st} ${due} ${c.id === S.cid ? "on" : ""} ${c.sec ? "sec" : ""}" data-act="go" data-id="${c.id}"
        title="${esc(c.title)}${c.sec ? " (security)" : ""}${due ? " (due for review)" : ""}" aria-label="Question ${i + 1}: ${esc(c.title)}, ${st}${due ? ", due for review" : ""}">${i + 1}</button>`;
    }).join("");
  }

  /* ---------- rendering: a question (training or review) ---------- */
  function renderChallenge() {
    const c = curQ();
    const v = view(c), R = v.R, st = v.st, hu = v.hu, key = v.key;
    const L = LEVELS[c.lv - 1];
    const pos = levelOf(c.lv).findIndex((x) => x.id === c.id) + 1;
    const typeLabel = c.type === "code" ? "Write code" : c.type === "mcq" ? "Multiple choice" : "Find the line";
    const secChip = c.sec ? `<span class="tag sec-tag">Security${st ? ": " + esc(c.sec) : ""}</span>` : "";
    const fTag = c.foundry ? `<span class="tag f-tag">Foundry test</span>` : c.test ? `<span class="tag f-tag">Has a Foundry test</span>` : "";
    const ph = phaseOf(c);
    const phTag = `<span class="tag ph ph-${ph}" title="${esc(PHASE_HELP[ph])}">${ph}</span>`;
    const stTag = !R && st ? `<span class="tag st-${st}">${st === "solved" ? "Solved" : "Answer revealed"}</span>` : "";
    let html = "";

    if (R) {
      const box = S.sr[c.id] ? S.sr[c.id].box : 1;
      html += `<div class="rbanner"><div><b>Review ${R.i + 1} of ${R.queue.length}</b><span class="rsub">Level ${c.lv}, box ${box} of 5. The concept and steps are hidden on purpose: recall first, use a hint if you need one.</span></div>
        <div class="rbtns">${R.result ? "" : `<button class="link" data-act="rskip">Skip</button>`}<button class="link" data-act="rexit">Exit review</button></div></div>`;
    }

    html += `<div class="meta"><span class="tag">${L.name} ${pos}/${levelOf(c.lv).length}</span>${phTag}<span class="tag">${typeLabel}</span>${secChip}${fTag}${stTag}</div>
      <h2>${esc(c.title)}</h2>
      <div class="prompt">${c.prompt.split("\n\n").map((p) => `<p>${inline(p)}</p>`).join("")}</div>`;

    if (!R) {
      if (c.concept) html += `<div class="concept"><div class="clabel">Concept</div><p>${inline(c.concept)}</p></div>`;
      if (c.steps && !c.foundry) {
        const t = c.type === "code" ? "What to do" : c.type === "line" ? "How to find it" : "How to approach it";
        html += `<div class="label">${t}</div><ol class="steps">${c.steps.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`;
      }
    }
    if (c.ref) html += `<div class="label">Reference</div><pre class="code ro">${hl(c.ref)}</pre>`;

    if (c.type === "code") {
      const draft = R ? (mem.rdraft[c.id] != null ? mem.rdraft[c.id] : c.starter) : (S.drafts[c.id] != null ? S.drafts[c.id] : c.starter);
      if (c.foundry) {
        html += FL.editorBlock(c, FL.userPart(c, draft)) +
          `<details class="coach" id="coach-wrap" ${mem.coach[c.id] && mem.coach[c.id].open ? "open" : ""}><summary>Line by line coach</summary><div id="coach">${FL.coachHtml(c, mem.coach[c.id])}</div></details>` +
          `<p class="note">${FL.can() ? "Tap Run tests. It compiles and runs your tests on this device with the same cheatcodes as Foundry. The first run downloads the compiler once (about 6 MB)." : "The test runner is not available here, so checks look for the required test structure. Run it in Foundry to see it pass."}</p>`;
      } else {
        html += `<label class="label" for="editor">Your solution</label>
        <textarea id="editor" spellcheck="false" autocomplete="off" autocapitalize="off" rows="${Math.min(30, Math.max(12, draft.split("\n").length + 2))}">${esc(draft)}</textarea>
        <p class="note">Checks look for the required structure in your source. Nothing is compiled, so test in Remix or Foundry too.</p>`;
      }
    } else if (c.type === "mcq") {
      if (c.code) html += `<div class="label">Code</div><pre class="code ro">${hl(c.code)}</pre>`;
      const sel = mem.sel[key], wrong = mem.wrong[key] || [], reveal = st != null;
      html += `<div class="opts" role="radiogroup">` + c.options.map((o, i) => {
        const cls = [sel === i ? "sel" : "", wrong.includes(i) ? "wrong" : "", reveal && i === c.answer ? "right" : ""].join(" ");
        return `<button class="opt ${cls}" role="radio" aria-checked="${sel === i}" data-act="pick" data-i="${i}" ${wrong.includes(i) || reveal ? "disabled" : ""}><span class="ol">${LET[i]}</span><span>${esc(o)}</span></button>`;
      }).join("") + `</div>`;
    } else {
      const sel = mem.sel[key], wrong = mem.wrong[key] || [], reveal = st != null;
      html += `<div class="lines" role="listbox" aria-label="Contract lines">` + c.lines.map((ln, i) => {
        const n = i + 1;
        const cls = [sel === n ? "sel" : "", wrong.includes(n) ? "wrong" : "", reveal && n === c.answer ? "right" : ""].join(" ");
        const blank = ln.trim() === "";
        return `<button class="ln ${cls}" role="option" aria-selected="${sel === n}" data-act="pick" data-i="${n}" ${blank || reveal ? "disabled" : ""}><span class="no">${n}</span><span class="src">${hl(ln) || "&nbsp;"}</span></button>`;
      }).join("") + `</div>`;
    }

    /* confidence before checking (multiple choice and find-the-line) */
    if (c.type !== "code" && !st) {
      html += `<div class="conf"><span class="label">How sure are you?</span><div class="seg" role="group" aria-label="Confidence">${CONF.map((t, i) => `<button class="segb ${mem.conf[key] === i ? "on" : ""}" data-act="conf" data-i="${i}" aria-pressed="${mem.conf[key] === i}">${t}</button>`).join("")}</div></div>`;
    }

    const canReveal = hu >= REVEAL_AFTER;
    const hintLeft = c.hints.length - hu;
    html += `<div class="actions">`;
    if (c.type === "code") { const fb = c.foundry && FL.can(), busy = mem.fr[key] && mem.fr[key].busy; html += `<button class="btn primary" data-act="run" ${busy ? "disabled" : ""}>${fb ? "Run tests" : "Run checks"}</button><button class="btn" data-act="reset">Reset code</button>`; }
    else html += `<button class="btn primary" data-act="check" ${mem.sel[key] == null || mem.conf[key] == null || st ? "disabled" : ""}>Check answer</button>`;
    html += `<button class="btn hint" data-act="hint" ${hintLeft <= 0 || st ? "disabled" : ""}>${hintLeft > 0 ? `Show hint (${hu}/${c.hints.length})` : "No more hints"}</button>
      <button class="btn reveal" data-act="reveal" ${canReveal && !st ? "" : "disabled"}>${st ? "Answer unlocked" : canReveal ? "Reveal answer" : `Reveal answer (${Math.min(hu, REVEAL_AFTER)}/${REVEAL_AFTER} hints)`}</button></div>`;
    if (c.type !== "code" && !st && (mem.sel[key] != null) && mem.conf[key] == null) html += `<p class="note">Pick how sure you are first. Rating your confidence trains you to know what you really know.</p>`;

    if (hu) html += `<ol class="hints">${c.hints.slice(0, hu).map((t, i) => `<li><span class="hn">Hint ${i + 1}</span>${inline(t)}</li>`).join("")}</ol>`;

    if (c.type === "code" && c.foundry && mem.fr[key]) html += FL.gradeHtml(mem.fr[key], c);
    const r = mem.res[key];
    if (c.type === "code" && r) {
      const pass = r.filter((x) => x.ok).length;
      html += `<div class="results" aria-live="polite"><div class="rhead">${pass === r.length ? "All checks pass" : `${pass} of ${r.length} checks pass`}</div><ul>` +
        r.map((x) => `<li class="${x.ok ? "ok" : "bad"}"><span class="pill">${x.ok ? "pass" : "fail"}</span><span>${inline(x.label)}</span></li>`).join("") + `</ul></div>`;
    }
    if (c.type !== "code" && mem.msg && mem.msg.id === key) {
      html += `<div class="results" aria-live="polite"><div class="rhead bad">Not quite.</div><p class="why-wrong">${inline(mem.msg.text)}</p></div>`;
    }

    if (st) {
      const missed = st === "revealed" || (mem.wrong[key] || []).length > 0 || hu > 0;
      html += `<div class="explain"><div class="rhead">${st === "solved" ? "Why this is correct" : "The answer"}${c.sec ? ` <span class="vuln">${esc(c.sec)}</span>` : ""}</div>`;
      if (R) {
        const t = { clean: "Clean recall.", shaky: "You got it, with some help.", lapse: "This one slipped." }[R.outcome];
        const d = S.sr[c.id].due - today();
        html += `<div class="outcome ${R.outcome}"><b>${t}</b> Next review ${d <= 1 ? "tomorrow" : "in " + d + " days"}.</div>`;
      } else if (S.sr[c.id]) {
        const d = S.sr[c.id].due - today();
        html += `<p class="note">${d <= 0 ? "Due for review now." : `It comes back for review ${d === 1 ? "tomorrow" : "in " + d + " days"}.`} Spaced review is what makes it stick.</p>`;
      }
      html += `<p>${inline(c.explain)}</p>`;
      (c.why || []).forEach((p) => { html += `<p>${inline(p)}</p>`; });
      if (c.type === "mcq" && c.wrong) {
        html += `<div class="label">Why the other options fail</div><ul class="wrong-list">` +
          c.options.map((o, i) => (i === c.answer ? "" : `<li><span class="ol">${LET[i]}</span><span>${inline(c.wrong[i] || "")}</span></li>`)).join("") + `</ul>`;
      }
      if (c.fixCode) html += `<div class="label">How to implement the fix</div><pre class="code ro">${hl(c.fixCode)}</pre>`;
      if (c.type === "code") html += `<details ${st === "revealed" ? "open" : ""}><summary>Reference solution</summary><pre class="code ro">${hl(c.solution)}</pre>${R ? "" : `<button class="btn small" data-act="load">Load into editor</button>`}</details>`;
      if (c.test) {
        const nm = (/contract\s+(\w+)\s+is\s+Test\b/.exec(c.test) || [])[1] || "";
        html += `<div class="ftest"><div class="label">Prove it with a Foundry test</div><p>${inline(c.testNote)}</p>
          <p class="note">Try writing this test yourself first. Open the sandbox with the contract loaded, then use the coach if you get stuck.</p>
          <div class="frow"><button class="btn small primary" data-act="sbx-practice">Write it in the sandbox</button></div>
          <details class="coach"><summary>Line by line coach</summary><div id="coach2">${FL.coachHtml(c, mem.coach[c.id])}</div></details>
          <details class="coach"><summary>Show the finished test</summary><pre class="code ro">${hl(c.test)}</pre></details>
          <div class="frow">${FL.can() ? `<button class="btn small primary" data-act="runtest" ${mem.fr["t:" + c.id] && mem.fr["t:" + c.id].busy ? "disabled" : ""}>Run it here</button>` : ""}<button class="btn small" data-act="copytest">${mem.copied === c.id ? "Copied" : "Copy test"}</button></div>
          ${frHtml("t:" + c.id)}
          <p class="note">Want it in your own project? Save it as <code>test/${esc(nm || "My")}.t.sol</code>, fix the import path, and run <code>forge test --match-contract ${esc(nm || "My")} -vvvv</code>.</p></div>`;
      }
      if (c.foundry) html += `<div class="ftest"><p class="note">Try it yourself: edit the contract above in the Forge sandbox, break it on purpose, and watch your tests fail. The same file runs in real Foundry with <code>forge test</code>.</p></div>`;
      if (c.best) html += `<div class="label">Best practices</div>${list(c.best, "best")}`;
      if (c.real) html += `<div class="real"><span class="rl">Real-world</span>${inline(c.real)}</div>`;
      if (c.sec && ASK[c.sec]) html += `<div class="askbox"><span class="rl">Audit question to carry with you</span>${esc(ASK[c.sec])}</div>`;
      html += `<div class="reflect"><label class="label" for="note">${missed ? "You needed help here. Write the rule you will remember, in your own words." : "In one sentence, why was this the right call?"}</label>
        <textarea id="note" rows="2" maxlength="600" placeholder="${missed ? "Next time I will check..." : "Because..."}">${esc(S.notes[c.id] || "")}</textarea>
        <p class="note">Saved automatically. Your rules collect in the Playbook as your own audit checklist.</p></div>`;
      if (R) html += `<button class="btn primary" data-act="rnext">${R.i + 1 < R.queue.length ? "Next review" : "Finish review"}</button>`;
      else {
        const next = CHALLENGES[idx(c.id) + 1];
        html += next ? `<button class="btn primary" data-act="next">Next: ${esc(next.title)}</button>` : `<p class="done">You reached the end of the track. Open the Arena and the Roadmap for what to practice next.</p>`;
      }
      html += `</div>`;
    }
    $("#stage").innerHTML = html;
    FL.bindKbar($("#stage"));
    const ed = $("#editor");
    if (ed) {
      const setDraft = (t) => { if (R) mem.rdraft[c.id] = t; else { S.drafts[c.id] = t; } };
      ed.addEventListener("input", () => { setDraft(edFull(c, ed)); if (!R) saveSoon(); });
      ed.addEventListener("blur", () => { setDraft(edFull(c, ed)); if (!R) save(); });
      ed.addEventListener("keydown", (e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          const a = ed.selectionStart, b = ed.selectionEnd;
          ed.value = ed.value.slice(0, a) + "    " + ed.value.slice(b);
          ed.selectionStart = ed.selectionEnd = a + 4;
          setDraft(edFull(c, ed)); if (!R) save();
        } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); act("run"); }
      });
    }
    const nt = $("#note");
    if (nt) {
      nt.addEventListener("input", () => { S.notes[c.id] = nt.value.slice(0, 600); if (!nt.value.trim()) delete S.notes[c.id]; saveSoon(); });
      nt.addEventListener("blur", save);
    }
  }

  function renderReviewDone() {
    const R = mem.review;
    const n = (o) => R.summary.filter((x) => x.outcome === o).length;
    const rows = R.summary.map((x) => `<li><span class="pill ${x.outcome === "clean" ? "ok" : x.outcome === "lapse" ? "bad" : "mid"}">${x.outcome === "clean" ? "clean" : x.outcome === "lapse" ? "relearn" : x.outcome === "skipped" ? "skipped" : "shaky"}</span><button class="link" data-act="go" data-id="${x.id}">${x.id} ${esc(byId[x.id].title)}</button>${x.days ? `<span class="rsub">back in ${plural(x.days, "day")}</span>` : ""}</li>`).join("");
    $("#stage").innerHTML = `<h2>Review complete</h2>
      <p class="prompt">${plural(n("clean"), "clean recall")}, ${n("shaky")} shaky, ${n("lapse")} to relearn${n("skipped") ? `, ${n("skipped")} skipped` : ""}. Clean recalls move up a box and come back later. The rest come back sooner.</p>
      <ul class="rsum">${rows}</ul>
      <div class="actions"><button class="btn primary" data-act="today">Back to Today</button></div>`;
  }

  /* ---------- rendering: Today ---------- */
  function renderToday() {
    const t = today(), due = dueIds(), n = S.act[t] || 0, sk = streak();
    const nx = nextUp();
    const solved = Object.keys(S.status).length;
    const cal = [0, 1, 2].map((k) => { const a = S.cal.filter((x) => x[0] === k); return [CONF[k], a.length, a.filter((x) => x[1] === 1).length]; });
    const calTotal = S.cal.length;
    const wk = weakList();
    const dots = Array.from({ length: DAILY_GOAL }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
    let html = `<h2>Today</h2>
      <p class="prompt">${solved === 0 ? "Welcome. Learn by building it, breaking it, fixing it, then proving it with a test. Start with the first question." : n >= DAILY_GOAL ? "Daily goal reached. Anything more is a bonus." : `${plural(DAILY_GOAL - n, "more thing")} to hit today's goal.`}</p>
      <div class="tstats">
        <div class="tstat"><div class="tbig">${sk}</div><div>day streak</div></div>
        <div class="tstat"><div class="tbig">${Math.min(n, 99)}<small>/${DAILY_GOAL}</small></div><div>done today</div><div class="dots">${dots}</div></div>
        <div class="tstat"><div class="tbig">${due.length}</div><div>due for review</div></div>
      </div>
      <div class="tcards">`;
    if (due.length) html += `<div class="tcard hot"><div class="th">Review what you learned</div><p>${plural(due.length, "question")} due. Short and effortful on purpose: the concept and steps are hidden so you recall instead of re-reading. This is what makes it stick.</p><button class="btn primary" data-act="review">Start review (${Math.min(due.length, 8)})</button></div>`;
    else if (solved) {
      const soonest = Math.min(...Object.values(S.sr).map((e) => e.due));
      html += `<div class="tcard"><div class="th">Review</div><p>Nothing due. Next one comes up ${soonest - t <= 1 ? "tomorrow" : "in " + (soonest - t) + " days"}.</p><button class="btn" data-act="mixed">Mixed practice (5)</button></div>`;
    }
    html += CAR.todayCard();
    if (nx) html += `<div class="tcard"><div class="th">Next up</div><p><span class="tag ph ph-${phaseOf(nx)}">${phaseOf(nx)}</span> Level ${nx.lv}: <b>${esc(nx.title)}</b>${nx.sec ? ` <span class="vuln">${esc(nx.sec)}</span>` : ""}</p><button class="btn ${due.length ? "" : "primary"}" data-act="go" data-id="${nx.id}">${solved ? "Continue" : "Start"}</button></div>`;
    else html += `<div class="tcard"><div class="th">Track complete</div><p>You finished every question. Keep the reviews going and run the Arena drills.</p></div>`;
    const ab = Object.values(S.arena).length;
    html += `<div class="tcard"><div class="th">Audit Arena</div><p>${ab ? `${plural(ab, "drill")} attempted.` : "Time-boxed audits of contracts with several hidden bugs, scored like a contest."} Real auditing practice, with a post-mortem after every run.</p><button class="btn" data-act="tab" data-v="arena">Open the Arena</button></div>
      </div>`;
    if (solved >= 3 && (!S.bk || Date.now() - S.bk > 7 * 86400000)) html += `<div class="tcard nudge"><div class="th">Keep a safe copy</div><p>${S.bk ? "Your last backup is over a week old." : "You have not made a backup yet."} It takes ten seconds and protects your progress if the browser ever clears its storage.</p><button class="btn small" data-act="bk-open">Back up now</button></div>`;
    if (wk.length) html += `<section class="rm"><h3>Where you lose points</h3><p class="note">From reveals, slipped reviews and Arena misses. Spend extra time here.</p><div class="weak">${wk.map((x) => `<button class="mini weakb" data-act="tab" data-v="playbook">${esc(x[0])}<b>${x[1]}</b></button>`).join("")}</div></section>`;
    if (calTotal >= 3) html += `<section class="rm"><h3>How well do you know what you know?</h3><p class="note">On multiple choice, your confidence against what actually happened. Good calibration means "Sure" is almost always right. Wrong when sure is the best thing to study.</p>
      <div class="calrow">${cal.map((x) => `<div class="calc"><div class="cn">${x[1] ? Math.round((x[2] / x[1]) * 100) + "%" : "-"}</div><div>${x[0]}</div><div class="rsub">${x[2]} of ${x[1]} right</div></div>`).join("")}</div></section>`;
    html += `<details class="iv loop" ${solved < 3 ? "open" : ""}><summary>How the dojo teaches (the loop)</summary>
      <ul class="best">
        <li><b>Build, Break, Fix, Prove.</b> Every idea shows up as writing it, spotting how it fails, repairing it, and proving it with a Foundry test. The colored tag on each question tells you which.</li>
        <li><b>Predict first.</b> Rate your confidence before you check an answer. It makes misses sting and trains you to know what you really know.</li>
        <li><b>Struggle a little, then use hints.</b> Hints are cheap. The answer unlocks after ${REVEAL_AFTER} hints, so you are never stuck, but you always tried first.</li>
        <li><b>Say the rule in your own words.</b> The note after each question becomes your personal audit checklist in the Playbook.</li>
        <li><b>Come back on a schedule.</b> Reviews return at 1, 3, 7, 14 and 30 days, with the help removed. Mixed practice interleaves topics, which feels harder and works better.</li>
        <li><b>Audit under a clock.</b> The Arena gives you real multi-bug code, a scoring key and a post-mortem. Most of the learning is in the post-mortem.</li>
      </ul></details>`;
    $("#today").innerHTML = html;
  }

  /* ---------- rendering: Arena ---------- */
  function renderArena() {
    const el = $("#arena");
    if (S.ad) return renderDrill(el);
    if (mem.pm && S.arena[mem.pm] && S.arena[mem.pm].res) return renderPostMortem(el, drillBy[mem.pm]);
    const cards = DRILLS.map((d) => {
      const a = S.arena[d.id];
      return `<article class="pb drill"><header><h3>${esc(d.title)}</h3><span class="pbc">${esc(d.level)} · ${d.minutes} min</span></header>
        <p>${esc(d.intro)}</p>
        <p class="note">${a ? `Best ${a.pct}% · ${plural(a.runs, "run")} · last ${a.res ? a.res.found + "/" + a.res.total + " found" : ""}` : `${d.bugs.length} bugs hidden. Not tried yet.`}</p>
        <div class="frow"><button class="btn small primary" data-act="a-start" data-id="${d.id}">${a ? "Audit again" : "Start audit"}</button>${a && a.res ? `<button class="btn small" data-act="a-pm" data-id="${d.id}">Last post-mortem</button>` : ""}</div></article>`;
    }).join("");
    el.innerHTML = `<h2>Audit Arena</h2>
      <p class="prompt">Read the contract the way an auditor does. Click a line you think is vulnerable, name the bug class and rate its severity. Submit when you are done. You are scored against an answer key, then you see everything you missed and why.</p>
      <details class="iv"><summary>How scoring works</summary><ul class="best">
        <li>Each hidden bug is worth 50 (High), 25 (Medium) or 10 (Low).</li>
        <li>Right line and right class: full points for the right severity, 60% if severity is off. Right line, wrong class: 30%.</li>
        <li>A finding on a line with no bug is a false positive. The first two are free, each after that costs 10, like a real contest.</li>
        <li>The clock is a guide, not a limit. Real contests are time-boxed, so practice finishing inside the suggested time.</li></ul></details>
      <div class="pbgrid">${cards}</div>`;
  }

  function renderDrill(el) {
    const d = drillBy[S.ad.id];
    const flagged = new Map(S.ad.findings.map((f) => [f.line, f]));
    const lines = d.lines.map((ln, i) => {
      const n = i + 1, blank = ln.trim() === "";
      return `<button class="ln ${mem.al === n ? "sel" : ""} ${flagged.has(n) ? "flag" : ""}" data-act="a-line" data-i="${n}" ${blank ? "disabled" : ""} aria-label="Line ${n}${flagged.has(n) ? ", flagged" : ""}"><span class="no">${n}</span><span class="src">${hl(ln) || "&nbsp;"}</span></button>`;
    }).join("");
    let composer = "";
    if (mem.al) {
      const ex = flagged.get(mem.al);
      composer = `<div class="composer"><div class="ch">Line ${mem.al}: <code>${esc(d.lines[mem.al - 1].trim().slice(0, 70))}</code></div>
        <label class="label" for="a-cls">Vulnerability class</label>
        <select id="a-cls"><option value="">Choose a class</option>${CLASSES.map((c) => `<option ${mem.acls === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <div class="label">Severity</div>
        <div class="seg">${[["H", "High"], ["M", "Medium"], ["L", "Low"]].map(([k, t]) => `<button class="segb ${mem.asev === k ? "on" : ""}" data-act="a-sev" data-i="${k}" aria-pressed="${mem.asev === k}">${t}</button>`).join("")}</div>
        ${mem.flash ? `<p class="note bad">${esc(mem.flash)}</p>` : ""}
        <div class="frow"><button class="btn small primary" data-act="a-add">${ex ? "Update finding" : "Add finding"}</button>${ex ? `<button class="btn small" data-act="a-rm" data-i="${mem.al}">Remove</button>` : ""}<button class="btn small" data-act="a-cancel">Cancel</button></div></div>`;
    }
    const fl = S.ad.findings.slice().sort((a, b) => a.line - b.line);
    el.innerHTML = `<div class="dhead"><div><h2>${esc(d.title)}</h2><p class="rsub">${esc(d.level)} · suggested ${d.minutes} minutes · ${d.bugs.length} bugs hidden</p></div><div class="clock" id="clock" aria-label="Elapsed time">0:00</div></div>
      <p class="prompt">${esc(d.intro)}</p>
      <div class="lines drill" role="listbox" aria-label="Contract lines">${lines}</div>
      ${composer || `<p class="note">Click a line to flag it.</p>`}
      <div class="label">Your findings (${fl.length})</div>
      ${fl.length ? `<ul class="flist">${fl.map((f) => `<li><span class="fl-l">L${f.line}</span><span class="fl-c">${esc(f.cls)}</span><span class="sev sev-${f.sev}">${{ H: "High", M: "Medium", L: "Low" }[f.sev]}</span><button class="link" data-act="a-line" data-i="${f.line}">Edit</button></li>`).join("")}</ul>` : `<p class="note">None yet.</p>`}
      <div class="actions"><button class="btn primary" data-act="a-submit" ${fl.length ? "" : "disabled"}>Submit audit</button><button class="btn" data-act="a-abandon">Abandon</button></div>`;
    tick();
  }

  function renderPostMortem(el, d) {
    const a = S.arena[d.id], r = a.res;
    const bugLines = new Map();
    d.bugs.forEach((b) => b.lines.forEach((l) => bugLines.set(l, b)));
    const fpLines = new Set(r.findings.filter((f) => !bugLines.has(f.line)).map((f) => f.line));
    const lines = d.lines.map((ln, i) => {
      const n = i + 1, b = bugLines.get(n);
      const cls = b ? (r.hits[b.n] ? "right" : "miss") : fpLines.has(n) ? "fp" : "";
      return `<div class="ln ro ${cls}"><span class="no">${n}</span><span class="src">${hl(ln) || "&nbsp;"}</span></div>`;
    }).join("");
    const kindText = { exact: "Found, class and severity right", severity: "Found, severity was off", class: "Found the line, wrong class" };
    const bugs = d.bugs.map((b) => {
      const h = r.hits[b.n];
      const rel = CHALLENGES.filter((c) => c.sec === b.cls).map((c) => c.id);
      return `<article class="pmb ${h ? "hit" : "miss"}"><header><span class="pill ${h ? (h.kind === "exact" ? "ok" : "mid") : "bad"}">${h ? kindText[h.kind] : "Missed"}</span><span class="sev sev-${b.sev}">${{ H: "High", M: "Medium", L: "Low" }[b.sev]}</span><b>${esc(b.cls)}</b>${h ? `<span class="rsub">+${h.got}</span>` : ""}</header>
        <p class="pl">Line${b.lines.length > 1 ? "s" : ""} ${b.lines.join(", ")}: <code>${esc(d.lines[b.lines[0] - 1].trim().slice(0, 80))}</code></p>
        <p>${esc(b.why)}</p><p><b>Fix.</b> ${esc(b.fix)}</p>
        ${h && h.kind === "class" ? `<p class="note">You said ${esc(h.cls)}. The class that fits is ${esc(b.cls)}.</p>` : ""}
        ${rel.length ? `<div class="pbl"><span class="rsub">Train it:</span>${goLinks(rel)}</div>` : ""}
        ${CAR.writeupBtn(d.id, b.n) ? `<div class="frow">${CAR.writeupBtn(d.id, b.n)}</div>` : ""}</article>`;
    }).join("");
    el.innerHTML = `<h2>${esc(d.title)}: post-mortem</h2>
      <div class="score"><div class="sbig">${r.pct}%</div><div><b>${esc(r.rating)}</b><div class="rsub">${r.score} of ${r.max} points · ${r.found} of ${r.total} bugs · ${fmt(r.time)} (suggested ${d.minutes}:00)</div>
      <div class="rsub">${r.fp ? `${plural(r.fp, "false positive")}${r.penalty ? `, -${r.penalty} points` : " (the first two are free)"}` : "No false positives."}</div></div></div>
      ${mem.queued ? `<p class="note">${plural(mem.queued, "lesson")} for the bugs you missed ${mem.queued === 1 ? "was" : "were"} added to your review queue.</p>` : ""}
      <div class="label">The contract</div>
      <div class="lines drill pm">${lines}</div>
      <p class="note"><span class="lg lg-ok"></span>found <span class="lg lg-miss"></span>missed <span class="lg lg-fp"></span>false positive</p>
      <div class="label">What was in it</div><div class="pmlist">${bugs}</div>
      <div class="actions"><button class="btn primary" data-act="a-start" data-id="${d.id}">Audit again</button><button class="btn" data-act="a-back">Back to drills</button></div>`;
  }

  function tick() {
    const el = document.getElementById("clock");
    if (!el || !S.ad) return;
    const s = Math.max(0, Math.floor((Date.now() - S.ad.start) / 1000));
    el.textContent = fmt(s);
    el.classList.toggle("over", s > drillBy[S.ad.id].minutes * 60);
  }
  setInterval(tick, 1000);

  /* ---------- rendering: Playbook (your audit checklist) ---------- */
  function drilledHit(cls) {
    return DRILLS.some((d) => d.bugs.some((b) => b.cls === cls && S.arena[d.id] && S.arena[d.id].res && S.arena[d.id].res.hits[b.n]));
  }
  function renderPlaybook() {
    const practiced = [];
    const items = PLAYBOOK.map((p) => {
      const related = CHALLENGES.filter((c) => c.sec === p.name);
      const done = related.filter((c) => S.status[c.id]).length;
      const notes = related.map((c) => S.notes[c.id]).filter(Boolean);
      const hit = drilledHit(p.name);
      if (done || hit) practiced.push({ p, notes });
      return `<article class="pb ${done || hit ? "got" : ""}"><header><h3>${esc(p.name)}</h3><span class="pbc">${related.length ? `${done}/${related.length} practiced` : ""}${hit ? " · found in Arena" : ""}</span></header>
        <p><b>What it is.</b> ${esc(p.what)}</p><p><b>Defense.</b> ${esc(p.fix)}</p>
        <p class="ask"><b>Ask when auditing.</b> ${esc(ASK[p.name] || "")}</p>
        ${notes.length ? `<div class="mynotes"><b>Your rules</b><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
        <div class="pbl">${goLinks(related.map((c) => c.id))}</div>${CAR.classLinks(p.name)}</article>`;
    }).join("");
    $("#playbook").innerHTML = `<h2>Security Playbook</h2><p class="prompt">${PLAYBOOK.length} vulnerability classes, the defense for each, and the one question an auditor asks. Each class you practice goes into your own audit checklist, with the rules you wrote.</p>
      <div class="frow"><button class="btn small primary" data-act="copyck" ${practiced.length ? "" : "disabled"}>${mem.copied === "ck" ? "Copied" : `Copy my audit checklist (${practiced.length})`}</button></div>
      <div class="pbgrid">${items}</div>`;
  }

  /* ---------- rendering: Roadmap ---------- */
  function foundryProgress() {
    const fl = CHALLENGES.filter((c) => c.test || c.foundry);
    const done = fl.filter((c) => S.status[c.id]).length;
    return `<section class="rm"><h3>Foundry practice</h3><p class="note">${done} of ${fl.length} lessons with a Foundry test are finished. Open any of them to get a ready-to-run test.</p><div class="pbl">${goLinks(fl.map((c) => c.id))}</div></section>`;
  }

  function renderRoadmap() {
    const sections = ROADMAP.map((s) => `<section class="rm"><h3>${esc(s.title)}</h3><ul class="rm-list">` +
      s.items.map((i) => `<li><div class="sk">${esc(i.skill)}</div>${i.ids ? `<div class="pbl">${goLinks(i.ids)}</div>` : ""}${i.note ? `<div class="rm-note">${esc(i.note)}</div>` : ""}</li>`).join("") +
      `</ul></section>`).join("");
    const kit = `<section class="rm"><h3>Foundry toolkit</h3><p class="note">The commands, cheatcodes and test types you will use every day. Each lesson with a test lists the exact command to run.</p>` +
      FOUNDRY_KIT.map((g) => `<details class="iv kit"><summary>${esc(g.title)}</summary><table class="kt">` + g.rows.map((r) => `<tr><td><code>${esc(r[0])}</code></td><td>${esc(r[1])}</td></tr>`).join("") + `</table></details>`).join("") + `</section>`;
    const iv = INTERVIEW.map((x) => `<details class="iv"><summary>${esc(x.q)}</summary>${list(x.a, "best")}</details>`).join("");
    $("#roadmap").innerHTML = `<h2>Engineer Roadmap</h2>
      <p class="prompt">What smart contract engineering and security teams look for, mapped to this dojo. Each skill links to the questions that train it. Items with a note are things to practice in your own repo, because they need real tooling.</p>
      ${foundryProgress()}
      ${CAR.roadmapHtml()}
      ${sections}
      ${kit}
      <section class="rm"><h3>Portfolio that gets interviews</h3>${list(PORTFOLIO_TIPS, "best")}</section>
      <section class="rm"><h3>Interview prep: say these out loud</h3><p class="note">Open each question, answer it yourself first, then compare with the key points.</p>${iv}</section>`;
  }

  function render() {
    renderTop();
    VIEWS.forEach((v) => { $("#" + v).hidden = S.view !== v; });
    if (S.view === "today" || S.view === "career") { try { CAR.recordHistory(); } catch (e) {} }
    if (S.view === "today") renderToday();
    else if (S.view === "train") {
      const rv = reviewing();
      const sb = mem.sbx && !rv;
      ["#levels", "#level-blurb", "#chips"].forEach((s) => { $(s).style.display = rv || sb ? "none" : ""; });
      $(".legend").style.display = rv || sb ? "none" : "";
      $("#sbx-bar").style.display = rv ? "none" : "";
      $("#sbx-toggle").textContent = sb ? "Back to lessons" : "Forge sandbox";
      $("#sbx-toggle").setAttribute("aria-pressed", sb ? "true" : "false");
      if (!rv && !sb) renderTabs();
      if (sb) renderSandbox();
      else if (rv && mem.review.done) renderReviewDone(); else renderChallenge();
    }
    else if (S.view === "arena") renderArena();
    else if (S.view === "career") { CAR.render($("#career")); FL.bindKbar($("#career")); }
    else if (S.view === "playbook") renderPlaybook();
    else renderRoadmap();
    $("#reset").textContent = mem.confirm ? "Click again to erase progress" : "Reset progress";
    renderBackup();
    if (mem.skipSave) mem.skipSave = false; else saveNow();
  }

  function renderBackup() {
    $("#backup").textContent = mem.backup ? "Close backup" : "Backup and restore";
    const p = $("#backup-panel");
    p.hidden = !mem.backup;
    if (!mem.backup) return;
    if (!p.dataset.built) {
      p.dataset.built = "1";
      p.innerHTML = `<p class="note">Your progress is saved in this browser. To move it to another device, or to keep a safe copy, copy the code below and paste it into the same box on the other device.</p>
        <div class="frow"><button class="btn small" data-act="bk-copy">Copy backup code</button><button class="btn small" data-act="bk-file">Download file</button></div>
        <label class="label" for="bk-in">Restore</label>
        <textarea id="bk-in" rows="3" spellcheck="false" placeholder="Paste a backup code here"></textarea>
        <div class="frow"><button class="btn small primary" data-act="bk-restore">Restore (keeps what you have)</button>
        <label class="btn small filebtn">Restore from file<input type="file" id="bk-file" accept=".json,.txt,text/plain,application/json" hidden></label></div>
        <p class="note" id="bk-msg" aria-live="polite"></p>`;
      $("#bk-file").addEventListener("change", (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = () => doRestore(String(r.result));
        r.readAsText(f);
      });
    }
    $("#bk-msg").textContent = mem.note;
  }

  function doRestore(text) {
    try { const n = mergeIn(text); mem.note = n ? `Restored. ${plural(n, "item")} updated.` : "Restored. Nothing new to add."; save(); }
    catch (e) { mem.note = "That does not look like a backup code."; }
    render();
  }

  /* ---------- actions ---------- */
  function checklistText() {
    const out = ["My smart contract audit checklist", ""];
    PLAYBOOK.forEach((p) => {
      const related = CHALLENGES.filter((c) => c.sec === p.name);
      if (!(related.some((c) => S.status[c.id]) || drilledHit(p.name))) return;
      out.push(`[ ] ${p.name}: ${ASK[p.name] || ""}`, `    Defense: ${p.fix}`);
      related.map((c) => S.notes[c.id]).filter(Boolean).forEach((n) => out.push(`    My rule: ${n}`));
      out.push("");
    });
    return out.join("\n");
  }

  const frHtml = (k) => { const o = mem.fr[k]; return !o ? "" : o.busy || o.error ? FL.gradeHtml(o) : FL.testsHtml(o.res); };
  function progress(k, m) {
    const o = k === "sbx" ? mem.sbxr : mem.fr[k];
    if (!o || !o.busy) return;
    o.busy = m;
    const b = document.querySelector(".fr.busy");
    if (b && b.lastChild) b.lastChild.textContent = m;
  }
  function runForge(c, code, R, key) {
    const user = FL.userPart(c, code);
    const tok = ++mem.frTok;
    mem.fr[key] = { busy: "Starting the test runner" };
    delete mem.res[key];
    render();
    FL.grade(c, user, (m) => { if (tok === mem.frTok) progress(key, m); })
      .then((o) => {
        if (tok !== mem.frTok) return;
        mem.fr[key] = o;
        if (o.passed) { if (R) finishReview("solved"); else mark(c.id, "solved"); }
        save(); render();
      })
      .catch((e) => {
        if (tok !== mem.frTok) return;
        const res = runChecks(code, c.checks || []);
        mem.res[key] = res;
        mem.fr[key] = { error: e.message + " The basic structure check was used instead." };
        if (res.every((x) => x.ok)) { if (R) finishReview("solved"); else mark(c.id, "solved"); }
        save(); render();
      });
  }
  function renderSandbox() {
    $("#stage").innerHTML = FL.sandboxHtml(S.sbx || FL.TEMPLATES[1].code, mem.sbxr, mem.sbxRuns);
    FL.bindKbar($("#stage"));
    const ed = $("#sbx-ed");
    if (ed) {
      ed.addEventListener("input", () => { S.sbx = ed.value.slice(0, 59000); saveSoon(); });
      ed.addEventListener("blur", () => { S.sbx = ed.value.slice(0, 59000); save(); });
      ed.addEventListener("keydown", (e) => {
        if (e.key === "Tab") { e.preventDefault(); FL.insert(ed, "    "); }
        else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); act("sbx-run", ed); }
      });
    }
  }

  function act(a, el) {
    if (a.startsWith("c-")) {
      mem.review = null;
      if (CAR.act(a, el) === "noRender") return;
      save(); render(); return;
    }
    const c = curQ();
    const v = c ? view(c) : null;
    const key = v ? v.key : "";
    const R = v ? v.R : null;
    if (a === "tab") { S.view = el.dataset.v; save(); window.scrollTo({ top: 0 }); }
    else if (a === "today") { mem.review = null; S.view = "today"; save(); window.scrollTo({ top: 0 }); }
    else if (a === "level") { S.cid = levelOf(+el.dataset.n)[0].id; mem.msg = null; save(); }
    else if (a === "go") { mem.review = null; S.cid = el.dataset.id; S.view = "train"; mem.msg = null; save(); window.scrollTo({ top: 0 }); }
    else if (a === "next") { const n = CHALLENGES[idx(c.id) + 1]; if (n) S.cid = n.id; mem.msg = null; save(); window.scrollTo({ top: 0 }); }
    else if (a === "pick") { mem.sel[key] = +el.dataset.i; mem.msg = null; }
    else if (a === "conf") { mem.conf[key] = +el.dataset.i; }
    else if (a === "check") {
      const sel = mem.sel[key], conf = mem.conf[key];
      const first = !(mem.wrong[key] || []).length;
      if (sel === c.answer) {
        if (first) { S.cal.push([conf, 1]); S.cal = S.cal.slice(-300); }
        if (R) { R.guess = conf === 0; finishReview("solved"); } else mark(c.id, "solved", conf === 0);
        mem.msg = null;
      } else {
        if (first) { S.cal.push([conf, 0]); S.cal = S.cal.slice(-300); }
        (mem.wrong[key] = mem.wrong[key] || []).push(sel);
        if (R) R.wrong++;
        mem.sel[key] = null;
        const base = c.type === "line" ? "That is not the line. Reread the hints and look again." : (c.wrong && c.wrong[sel]) || "That option is struck out.";
        mem.msg = { id: key, text: (conf === 2 && first ? "You were sure, which makes this the most valuable miss. " : "") + base };
      }
      save();
    }
    else if (a === "run") {
      const ed = $("#editor");
      if (ed) { const t = edFull(c, ed); if (R) mem.rdraft[c.id] = t; else S.drafts[c.id] = t; }
      const code = R ? (mem.rdraft[c.id] != null ? mem.rdraft[c.id] : c.starter) : (S.drafts[c.id] != null ? S.drafts[c.id] : c.starter);
      if (c.foundry && FL.can()) { runForge(c, code, R, key); return; }
      const res = runChecks(code, c.checks);
      mem.res[key] = res;
      if (res.every((x) => x.ok)) { if (R) finishReview("solved"); else mark(c.id, "solved"); }
      save();
    }
    else if (a === "reset") { if (R) delete mem.rdraft[c.id]; else delete S.drafts[c.id]; delete mem.res[key]; delete mem.fr[key]; save(); }
    else if (a === "coach-next") {
      const st = (mem.coach[c.id] = mem.coach[c.id] || { open: true, shown: {} });
      const b = +el.dataset.b, tot = FL.coachBlocks(c)[b].lines.length;
      st.shown[b] = Math.min(tot, (st.shown[b] || 0) + 1);
      const box = $("#coach") || $("#coach2");
      if (box) box.innerHTML = FL.coachHtml(c, st);
      return;
    }
    else if (a === "sbx-practice") { S.sbx = FL.blankFor(c); mem.sbxr = null; mem.sbx = true; save(); window.scrollTo({ top: 0 }); }
    else if (a === "runtest") {
      const k = "t:" + c.id;
      mem.fr[k] = { busy: "Starting the test runner" };
      render();
      FL.runSource(FL.testSource(c), { runs: 256 }, (m) => progress(k, m))
        .then((r) => { mem.fr[k] = { res: r }; render(); })
        .catch((e) => { mem.fr[k] = { error: e.message }; render(); });
      return;
    }
    else if (a === "sbx-toggle") { flush(); mem.sbx = !mem.sbx; mem.review = null; window.scrollTo({ top: 0 }); }
    else if (a === "sbx-tpl") { const t = FL.TEMPLATES.find((x) => x.id === el.dataset.id); if (t) { S.sbx = t.code; mem.sbxr = null; save(); } }
    else if (a === "sbx-run") {
      const ed = $("#sbx-ed"), sel = $("#sbx-runs");
      if (ed) S.sbx = ed.value.slice(0, 59000);
      if (sel) mem.sbxRuns = +sel.value || 256;
      mem.sbxr = { busy: "Starting the test runner" };
      save(); render();
      FL.runSource(S.sbx || FL.TEMPLATES[1].code, { runs: mem.sbxRuns }, (m) => progress("sbx", m))
        .then((r) => { mem.sbxr = { res: r }; render(); })
        .catch((e) => { mem.sbxr = { error: e.message }; render(); });
      return;
    }
    else if (a === "load") { S.drafts[c.id] = c.solution; delete mem.res[key]; save(); }
    else if (a === "hint") { if (R) R.hints = Math.min(c.hints.length, R.hints + 1); else S.hints[c.id] = Math.min(c.hints.length, (S.hints[c.id] || 0) + 1); save(); }
    else if (a === "reveal") { if (v.hu >= REVEAL_AFTER) { if (R) finishReview("revealed"); else mark(c.id, "revealed"); mem.msg = null; save(); } }
    else if (a === "copytest") {
      const done = () => { mem.copied = c.id; render(); setTimeout(() => { mem.copied = ""; render(); }, 1500); };
      try { navigator.clipboard.writeText(c.test).then(done, () => {}); } catch (e) {}
      return;
    }
    else if (a === "copyck") {
      const done = () => { mem.copied = "ck"; render(); setTimeout(() => { mem.copied = ""; render(); }, 1500); };
      try { navigator.clipboard.writeText(checklistText()).then(done, () => {}); } catch (e) {}
      return;
    }
    else if (a === "bk-copy") {
      const code = enc();
      S.bk = Date.now();
      const ok = () => { mem.note = "Backup code copied."; save(); render(); };
      const fall = () => { mem.note = "Copy it from the box below."; render(); const t = $("#bk-in"); if (t) { t.value = code; t.select(); } };
      try { navigator.clipboard.writeText(code).then(ok, fall); } catch (e) { fall(); }
      return;
    }
    else if (a === "bk-file") {
      const blob = new Blob([enc()], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = "solidity-dojo-backup.txt";
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      S.bk = Date.now(); mem.note = "Backup file downloaded."; save(); render(); return;
    }
    else if (a === "bk-open") { mem.backup = true; mem.note = ""; window.scrollTo({ top: document.body.scrollHeight }); }
    else if (a === "bk-restore") { doRestore($("#bk-in").value); return; }
    /* review */
    else if (a === "review") { startReview(dueIds().slice(0, 8)); }
    else if (a === "mixed") { startReview(mixedIds(5)); }
    else if (a === "rnext") { advanceReview(false); }
    else if (a === "rskip") { advanceReview(true); }
    else if (a === "rexit") { mem.review = null; S.view = "today"; window.scrollTo({ top: 0 }); }
    /* arena */
    else if (a === "a-start") { S.ad = { id: el.dataset.id, start: Date.now(), findings: [] }; mem.al = null; mem.pm = null; mem.acls = ""; mem.asev = "H"; mem.flash = ""; save(); window.scrollTo({ top: 0 }); }
    else if (a === "a-line") {
      mem.al = +el.dataset.i;
      const f = S.ad.findings.find((x) => x.line === mem.al);
      mem.acls = f ? f.cls : ""; mem.asev = f ? f.sev : "H"; mem.flash = "";
    }
    else if (a === "a-sev") { const s = $("#a-cls"); if (s) mem.acls = s.value; mem.asev = el.dataset.i; }
    else if (a === "a-cancel") { mem.al = null; mem.flash = ""; }
    else if (a === "a-add") {
      const cls = $("#a-cls").value;
      if (!cls) { mem.acls = ""; mem.flash = "Choose a vulnerability class first."; }
      else {
        const f = { line: mem.al, cls, sev: mem.asev };
        const i = S.ad.findings.findIndex((x) => x.line === mem.al);
        if (i >= 0) S.ad.findings[i] = f; else S.ad.findings.push(f);
        mem.al = null; mem.acls = ""; mem.flash = ""; save();
      }
    }
    else if (a === "a-rm") { S.ad.findings = S.ad.findings.filter((x) => x.line !== +el.dataset.i); mem.al = null; save(); }
    else if (a === "a-abandon") { S.ad = null; mem.al = null; save(); }
    else if (a === "a-submit") {
      const d = drillBy[S.ad.id];
      const res = scoreAudit(d, S.ad.findings);
      const time = Math.round((Date.now() - S.ad.start) / 1000);
      const prev = S.arena[d.id] || { best: 0, pct: 0, runs: 0 };
      S.arena[d.id] = { best: Math.max(prev.best, res.score), pct: Math.max(prev.pct, res.pct), runs: prev.runs + 1, time, res: Object.assign({}, res, { findings: S.ad.findings.slice(), time }) };
      let queued = 0;
      d.bugs.filter((b) => !res.hits[b.n]).forEach((b) => {
        S.weak[b.cls] = Math.min(999, (S.weak[b.cls] || 0) + 1);
        CHALLENGES.filter((q) => q.sec === b.cls && S.status[q.id]).forEach((q) => {
          const e = S.sr[q.id] || { box: 1, due: today(), lapses: 0 };
          S.sr[q.id] = { box: 1, due: today(), lapses: e.lapses + 1 }; queued++;
        });
      });
      mem.queued = queued; mem.pm = d.id; S.ad = null; mem.al = null; touch(); save(); window.scrollTo({ top: 0 });
    }
    else if (a === "a-pm") { mem.pm = el.dataset.id; mem.queued = 0; window.scrollTo({ top: 0 }); }
    else if (a === "a-back") { mem.pm = null; window.scrollTo({ top: 0 }); }
    render();
    if (a === "hint") { const hs = document.querySelectorAll(".hints li"); if (hs.length) hs[hs.length - 1].scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }

  document.addEventListener("change", (e) => { if (e.target && e.target.id === "a-cls") mem.acls = e.target.value; });
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el && !el.disabled) { mem.confirm = false; act(el.dataset.act, el); }
  });
  VIEWS.forEach((v) => $("#btn-" + v).addEventListener("click", () => { S.view = v; save(); render(); window.scrollTo({ top: 0 }); }));
  $("#backup").addEventListener("click", () => { mem.backup = !mem.backup; mem.note = ""; renderBackup(); });
  $("#reset").addEventListener("click", () => {
    if (!mem.confirm) { mem.confirm = true; render(); return; }
    const ep = Date.now();
    S = fresh(); S.rs = ep; S.t = ep;
    mem.sel = {}; mem.wrong = {}; mem.res = {}; mem.conf = {}; mem.rdraft = {}; mem.review = null; mem.pm = null; mem.al = null; mem.confirm = false; mem.msg = null;
    save(); render();
  });

  document.addEventListener("input", (e) => { if (e.target && e.target.dataset && (e.target.dataset.in || e.target.dataset.wb || e.target.dataset.gn)) CAR.input(e.target); });
  window.addEventListener("online", cloudSoon);
  cloudInit(0);
  /* second-copy restore: if localStorage came back empty or older than IndexedDB, merge IndexedDB in */
  idbGet().then((str) => {
    L.idb = true;
    if (str) { try { if (reconcile(clean(JSON.parse(str)))) { mem.skipSave = false; render(); saveNow(); } } catch (e) {} }
    else persistAll();
    savedLine();
  }, () => { L.idb = false; savedLine(); });
  render();
  savedLine();
})();
