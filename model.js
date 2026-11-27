/* Pure scoring model: readiness, gates, next steps, job matching, finding grader, lab validators.
   Everything takes the saved state S (and optional overrides `ov` used only to simulate "what if I finish X"). */
const Model = (function () {
  const FOUNDRY_Q = ["1.10", "1.11", "2.10", "2.11", "2.12", "3.13", "3.14", "3.15", "4.12", "4.13", "4.14", "4.15", "5.14", "5.8"];
  const DEFI_Q = ["4.5", "4.6", "4.7", "5.1", "5.4", "5.5", "5.7"];
  const ARENA_W = { A1: 1, A2: 1, A3: 1.5, A4: 1.5, A5: 2, A6: 2 };
  const LEVELS = [[0, "Just starting"], [20, "Building foundations"], [40, "Getting competent"], [60, "Nearly there"], [75, "Job-ready"], [90, "Strong candidate"]];
  const TARGET = 75;

  const dayNum = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
  const ovGet = (ov, k, id) => (ov && ov[k] && ov[k][id] != null ? ov[k][id] : null);

  const challenges = () => CHALLENGES;
  const secList = () => CHALLENGES.filter((c) => c.sec);
  const fundList = () => CHALLENGES.filter((c) => !c.sec && !FOUNDRY_Q.includes(c.id));

  /* ----- lessons ----- */
  function qMastery(S, id, ov, day) {
    const o = ovGet(ov, "q", id); if (o != null) return o;
    const st = S.status[id]; if (!st) return 0;
    const base = st === "solved" ? 1 : 0.35;
    const e = S.sr && S.sr[id];
    const box = e ? e.box : 1;
    let m = base * (0.7 + (0.3 * (box - 1)) / 4);
    if (e && e.lapses) m *= Math.pow(0.95, Math.min(3, e.lapses));
    if (e && e.due < (day || dayNum()) - 7) m *= 0.9;
    return m;
  }
  const qDone = (S, id, ov) => !!(S.status[id] || ovGet(ov, "q", id));

  /* ----- lab ----- */
  const RE_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i;
  function labFieldCheck(L, f) {
    f = f || {};
    const t = String(f.target || ""), c = String(f.command || ""), p = String(f.proves || ""), s = String(f.stops || ""), r = String(f.rule || "");
    const needBlock = L.id === "L5";
    const r1 = { ok: /[0-9a-f]{7,40}/i.test(t) && (!needBlock || /block\s*#?\s*\d{4,}|\b\d{6,}\b/i.test(t)), msg: needBlock ? "Name the target, the commit hash and the pinned block number." : "Name the target and paste the commit hash (at least 7 characters from git rev-parse HEAD)." };
    const r2 = { ok: /forge\s+test/i.test(c), msg: "The exact command that runs it, starting with forge test." };
    const r3 = { ok: words(p) >= 20, msg: "At least 20 words on what the test proves, with numbers if you have them (" + words(p) + " so far)." };
    const r4 = { ok: words(s) >= 20 && /(assum|only|does not|doesn't|not cover|out of scope|cannot|can't|limit|bounded)/i.test(s), msg: "At least 20 words on where the assumptions stop. Use words like assumes, only, does not cover (" + words(s) + " so far)." };
    const out = { target: r1, command: r2, proves: r3, stops: r4 };
    if (L.defi) out.rule = { ok: words(r) >= 6 && /(<=|>=|==|=|<|>)/.test(r), msg: "The accounting rule written as an equation or inequality, at least 6 words." };
    return out;
  }
  function labState(S, L, ov) {
    const e = (S.lab && S.lab[L.id]) || { ck: [], f: {} };
    const ckN = (e.ck || []).filter(Boolean).length;
    const ckR = L.steps.length ? ckN / L.steps.length : 0;
    const chk = labFieldCheck(L, e.f);
    const keys = Object.keys(chk);
    const okN = keys.filter((k) => chk[k].ok).length;
    const readmeR = keys.length ? okN / keys.length : 0;
    const url = RE_URL.test(String((e.f && e.f.url) || ""));
    const shipped = url && ckR >= 0.8 && readmeR === 1;
    const o = ovGet(ov, "lab", L.id);
    if (o != null) return { ckN, ckR: 1, readmeR: 1, url: true, shipped: true, score: o, chk, okN, keys };
    return { ckN, ckR, readmeR, url, shipped, score: 0.45 * ckR + 0.2 * readmeR + 0.35 * (shipped ? 1 : 0), chk, okN, keys };
  }
  const labScore = (S, id, ov) => labState(S, LAB.find((l) => l.id === id), ov).score;

  /* ----- walkthroughs, arena, findings ----- */
  function acctScore(S, id, ov) {
    const o = ovGet(ov, "acct", id); if (o != null) return o;
    const w = ACCT.find((x) => x.id === id), e = S.acct && S.acct[id];
    if (!e || !Array.isArray(e.r)) return 0;
    let sum = 0;
    w.q.forEach((_, i) => { const v = e.r[i]; sum += v === 1 ? 1 : v === 2 ? 0.4 : 0; });
    return sum / w.q.length;
  }
  function arenaPct(S, id, ov) {
    const o = ovGet(ov, "arena", id); if (o != null) return o;
    const a = S.arena && S.arena[id]; return a ? a.pct / 100 : 0;
  }
  function fndScore(S, id, ov) {
    const o = ovGet(ov, "find", id); if (o != null) return o;
    const f = S.fnd && S.fnd[id]; return f ? f.best / 100 : 0;
  }

  /* ----- readiness ----- */
  function activeDays(S, day, span) {
    let n = 0;
    for (let i = 0; i < span; i++) if (S.act && S.act[day - i] > 0) n++;
    return n;
  }
  function overdueCount(S, day) {
    return Object.keys(S.sr || {}).filter((id) => S.status[id] && S.sr[id].due < day - 7).length;
  }

  function areaScores(S, ov, day) {
    const Q = (id) => qMastery(S, id, ov, day);
    const labs = LAB.map((l) => labScore(S, l.id, ov)).sort((a, b) => b - a);
    const top3 = mean([labs[0] || 0, labs[1] || 0, labs[2] || 0]);
    const A = mean(fundList().map((c) => Q(c.id)));
    const B = mean(secList().map((c) => Q(c.id)));
    const cLess = mean(FOUNDRY_Q.map(Q));
    const C = 0.5 * cLess + 0.5 * top3;
    const acctM = mean(ACCT.map((w) => acctScore(S, w.id, ov)));
    const defiQ = mean(DEFI_Q.map(Q));
    const D = 0.6 * acctM + 0.4 * defiQ;
    const aw = DRILLS.map((d) => ARENA_W[d.id] || 1), awSum = aw.reduce((s, x) => s + x, 0);
    const E = DRILLS.reduce((s, d, i) => s + arenaPct(S, d.id, ov) * aw[i], 0) / awSum;
    const F = mean(FINDINGS.map((f) => fndScore(S, f.id, ov)));
    const G = top3;
    const solved = Object.keys(S.status || {});
    let H = 0, ret = 0, od = 0, act = activeDays(S, day, 14);
    if (solved.length) {
      ret = solved.filter((id) => S.sr[id] && S.sr[id].box >= 3).length / solved.length;
      od = overdueCount(S, day) / solved.length;
    }
    H = 0.5 * ret + 0.2 * (1 - od) * (solved.length ? 1 : 0) + 0.3 * clamp01(act / 10);
    const detail = {
      A: `${fundList().filter((c) => qDone(S, c.id, ov)).length} of ${fundList().length} lessons finished`,
      B: `${secList().filter((c) => qDone(S, c.id, ov)).length} of ${secList().length} security lessons finished`,
      C: `${FOUNDRY_Q.filter((id) => qDone(S, id, ov)).length} of ${FOUNDRY_Q.length} test lessons, best 3 labs average ${Math.round(top3 * 100)}%`,
      D: `${ACCT.filter((w) => acctScore(S, w.id, ov) >= 0.8).length} of ${ACCT.length} walkthroughs done, ${DEFI_Q.filter((id) => qDone(S, id, ov)).length} of ${DEFI_Q.length} related lessons`,
      E: `${DRILLS.filter((d) => arenaPct(S, d.id, ov) > 0).length} of ${DRILLS.length} drills tried, ${DRILLS.filter((d) => arenaPct(S, d.id, ov) >= 0.5).length} at 50% or better`,
      F: `${FINDINGS.filter((f) => fndScore(S, f.id, ov) > 0).length} of ${FINDINGS.length} write-ups tried, ${FINDINGS.filter((f) => fndScore(S, f.id, ov) >= 0.7).length} at 70 or better`,
      G: `${LAB.filter((l) => labState(S, l, ov).shipped).length} shipped, ${LAB.filter((l) => labState(S, l, ov).ckN > 0).length} started`,
      H: `${Math.round(ret * 100)}% of finished lessons reviewed to box 3 or higher, ${act} active days in the last 14`,
    };
    return { A, B, C, D, E, F, G, H, detail };
  }

  function gatesFor(S, role, ov, day) {
    const shipped = LAB.filter((l) => labState(S, l, ov).shipped).length;
    const foundryDone = FOUNDRY_Q.filter((id) => qDone(S, id, ov)).length;
    const invLab = ["L2", "L3", "L6"].some((id) => labScore(S, id, ov) >= 0.8);
    const arena50 = DRILLS.filter((d) => arenaPct(S, d.id, ov) >= 0.5).length;
    const find70 = FINDINGS.filter((f) => fndScore(S, f.id, ov) >= 0.7).length;
    const sec = secList(), secDone = sec.filter((c) => qDone(S, c.id, ov)).length;
    const od = overdueCount(S, day), act30 = activeDays(S, day, 30);
    return [
      { id: "proof", label: "Ship one Lab project", need: "1 shipped (public GitHub link, README and checklist complete)", have: `${shipped} shipped`, ok: shipped >= 1, cap: 65, why: "Hiring managers want something they can open. Without a repo, readiness is capped.", go: { t: "tab", v: "lab" } },
      { id: "tests", label: "Foundry fluency", need: "6 test lessons finished and a fuzz or invariant Lab (L2, L3 or L6) at 80% or better", have: `${foundryDone} test lessons, invariant lab ${invLab ? "done" : "not yet"}`, ok: foundryDone >= 6 && invLab, cap: 70, why: "Most job posts name Foundry. You need to prove you can write fuzz and invariant tests, not just unit tests.", go: { t: "tab", v: "lab" } },
      { id: "audit", label: "Audit practice", need: "3 Arena drills at 50% or better", have: `${arena50} drills at 50%+`, ok: arena50 >= 3, cap: role.auditCap, why: "Finding bugs in unfamiliar code under a clock is its own skill. Reading lessons does not build it.", go: { t: "tab", v: "arena" } },
      { id: "report", label: "Write-ups", need: "2 finding write-ups scoring 70 or better", have: `${find70} write-ups at 70+`, ok: find70 >= 2, cap: role.reportCap, why: "Auditors are paid for reports. Engineers are judged on how clearly they explain bugs.", go: { t: "tab", v: "reports" } },
      { id: "coverage", label: "Security coverage", need: "70% of security lessons finished", have: `${secDone} of ${sec.length} (${Math.round((secDone / sec.length) * 100)}%)`, ok: secDone / sec.length >= 0.7, cap: 75, why: "Interviewers probe breadth across the vulnerability classes.", go: { t: "train" } },
      { id: "habit", label: "Retention and habit", need: "No more than 5 reviews overdue by a week, and 10 active days in the last 30", have: `${od} overdue, ${act30} active days`, ok: od <= 5 && act30 >= 10, cap: 80, why: "Knowledge that is not reviewed fades. Skills fade fastest in the weeks before an interview.", go: { t: "today" } },
    ];
  }

  function levelName(score) { let n = LEVELS[0][1]; LEVELS.forEach((l) => { if (score >= l[0]) n = l[1]; }); return n; }

  function evidence(S) {
    const n = Object.keys(S.status || {}).length + Object.keys(S.lab || {}).filter((k) => ((S.lab[k].ck || []).some(Boolean))).length + Object.keys(S.acct || {}).length + Object.values(S.arena || {}).reduce((s, a) => s + (a.runs || 0), 0) + Object.keys(S.fnd || {}).length;
    return n < 15 ? { n, label: "Low", note: "Too little activity to trust this score. Treat it as a starting point." } : n < 60 ? { n, label: "Medium", note: "A reasonable estimate. It will sharpen as you finish more labs, drills and write-ups." } : { n, label: "High", note: "Plenty of evidence behind this score." };
  }

  function readiness(S, roleId, ov) {
    const role = ROLES.find((r) => r.id === roleId) || ROLES[0];
    const day = dayNum();
    const sc = areaScores(S, ov, day);
    const areas = AREAS.map((a) => ({ k: a.k, name: a.name, short: a.short, how: a.how, score: sc[a.k], weight: role.w[a.k], points: role.w[a.k] * sc[a.k], detail: sc.detail[a.k] }));
    const raw = areas.reduce((s, a) => s + a.points, 0);
    const gates = gatesFor(S, role, ov, day);
    const failed = gates.filter((g) => !g.ok);
    const cap = failed.length ? Math.min.apply(null, failed.map((g) => g.cap)) : 100;
    const final = Math.min(raw, cap);
    return { role, areas, raw, final, cap, capBy: failed.filter((g) => g.cap === cap), gates, level: levelName(final), rawLevel: levelName(raw), evidence: evidence(S) };
  }

  /* ----- next steps ----- */
  function candidates(S, ov) {
    const out = [];
    CHALLENGES.forEach((c) => { if (!qDone(S, c.id, ov)) out.push({ t: "q", id: c.id, label: `Lesson ${c.id}: ${c.title}`, min: EFFORT.q, sim: 0.85 }); });
    LAB.forEach((l) => { if (!labState(S, l, ov).shipped) out.push({ t: "lab", id: l.id, label: `Ship Lab ${l.id}: ${l.title}`, min: hoursMid(l.hours), sim: 1 }); });
    ACCT.forEach((w) => { if (acctScore(S, w.id, ov) < 0.8) out.push({ t: "acct", id: w.id, label: `DeFi math: ${w.title}`, min: EFFORT.acct, sim: 0.9 }); });
    DRILLS.forEach((d) => { if (arenaPct(S, d.id, ov) < 0.7) out.push({ t: "arena", id: d.id, label: `Arena drill ${d.id}: ${d.title}`, min: d.minutes + 8, sim: 0.7 }); });
    FINDINGS.forEach((f) => { if (fndScore(S, f.id, ov) < 0.8) out.push({ t: "find", id: f.id, label: `Write up ${f.id}: ${f.model.title}`, min: EFFORT.find, sim: 0.8 }); });
    return out;
  }
  function hoursMid(h) { const n = String(h).match(/[\d.]+/g) || []; return n.length ? (n.reduce((s, x) => s + parseFloat(x), 0) / n.length) * 60 : EFFORT.lab; }
  function withOv(ov, a) {
    const n = { q: Object.assign({}, ov && ov.q), lab: Object.assign({}, ov && ov.lab), acct: Object.assign({}, ov && ov.acct), arena: Object.assign({}, ov && ov.arena), find: Object.assign({}, ov && ov.find) };
    if (a.ids) a.ids.forEach((id) => { n.q[id] = a.sim; });
    else n[a.t][a.id] = a.sim;
    return n;
  }
  function rank(S, roleId, base, ov) {
    return candidates(S, ov).map((a) => {
      const r = readiness(S, roleId, withOv(ov, a));
      const gf = r.final - base.final, gr = r.raw - base.raw;
      const unlocks = r.gates.filter((g, i) => g.ok && !base.gates[i].ok).map((g) => g.label);
      return Object.assign({}, a, { gain: gf, rawGain: gr, unlocks, value: (gf + 0.4 * gr) / a.min });
    });
  }
  function nextSteps(S, roleId, n) {
    const base = readiness(S, roleId);
    const ranked = rank(S, roleId, base, null).filter((a) => a.gain > 0.01 || a.rawGain > 0.01).sort((a, b) => b.value - a.value);
    const per = {}, pick = [];
    for (const a of ranked) { per[a.t] = (per[a.t] || 0) + 1; if (per[a.t] <= 2) pick.push(a); if (pick.length >= (n || 6)) break; }
    return { base, steps: pick };
  }
  function bundles(S, ov) {
    const groups = [
      ["Finish the remaining fundamentals lessons", fundList().map((c) => c.id)],
      ["Finish the remaining security lessons", secList().map((c) => c.id)],
      ["Finish the remaining Foundry test lessons", FOUNDRY_Q],
      ["Finish the remaining DeFi lessons", DEFI_Q],
    ];
    return groups.map((g) => { const ids = g[1].filter((id) => !qDone(S, id, ov)); return ids.length ? { t: "q", id: "bundle:" + g[0], ids, label: `${g[0]} (${ids.length})`, min: ids.length * EFFORT.q, sim: 0.85 } : null; }).filter(Boolean);
  }
  /* Greedy plan: how many minutes of the best-value actions until the target. */
  function plan(S, roleId, target) {
    target = target || TARGET;
    let ov = null, minutes = 0, steps = 0, cur = readiness(S, roleId, ov);
    const list = [];
    const used = new Set();
    while (cur.final < target && steps < 60) {
      const cand = candidates(S, ov).filter((a) => a.t !== "q").concat(bundles(S, ov));
      const ranked = cand.map((a) => {
        const r = readiness(S, roleId, withOv(ov, a));
        return Object.assign({}, a, { gain: r.final - cur.final, rawGain: r.raw - cur.raw, value: (r.final - cur.final + 0.4 * (r.raw - cur.raw)) / a.min });
      }).filter((a) => !used.has(a.t + a.id)).sort((a, b) => b.value - a.value);
      if (!ranked.length || ranked[0].value <= 0) break;
      const a = ranked[0];
      used.add(a.t + a.id); ov = withOv(ov, a); minutes += a.min; steps++; list.push(a);
      cur = readiness(S, roleId, ov);
    }
    return { minutes: Math.round(minutes * 1.25), steps, reached: cur.final >= target, final: cur.final, list };
  }

  /* ----- classes ----- */
  function classStats(S) {
    return PLAYBOOK.map((p) => {
      const rel = CHALLENGES.filter((c) => c.sec === p.name);
      const m = mean(rel.map((c) => qMastery(S, c.id, null)));
      let bugs = 0, hit = 0;
      DRILLS.forEach((d) => d.bugs.forEach((b) => { if (b.cls === p.name) { bugs++; if (S.arena && S.arena[d.id] && S.arena[d.id].res && S.arena[d.id].res.hits[b.n]) hit++; } }));
      return { name: p.name, lessons: rel.length, done: rel.filter((c) => S.status[c.id]).length, mastery: m, bugs, hit, weak: (S.weak && S.weak[p.name]) || 0 };
    });
  }

  /* ----- walkthrough answers ----- */
  function parseNum(v) { const n = parseFloat(String(v).replace(/[,\s]/g, "")); return Number.isFinite(n) ? n : null; }
  const acctCorrect = (q, v) => { const n = parseNum(v); return n !== null && Math.abs(n - q.answer) < 1e-9; };

  /* ----- finding grader ----- */
  const FIELDS = [
    { k: "title", label: "Title", min: 3 }, { k: "sev", label: "Severity" }, { k: "impact", label: "Impact", min: 10 }, { k: "likely", label: "Likelihood", min: 6 },
    { k: "root", label: "Root cause", min: 15 }, { k: "poc", label: "Proof of concept", min: 12 }, { k: "fix", label: "Recommendation", min: 8 },
  ];
  function groupHits(text, groups) {
    const t = String(text || "").toLowerCase();
    const hit = groups.map((g) => g.some((term) => t.includes(term)));
    return { n: hit.filter(Boolean).length, of: groups.length, missing: groups.filter((_, i) => !hit[i]) };
  }
  function gradeFinding(f, d) {
    const P = f.points, K = f.keys, items = [];
    const add = (k, label, pts, max, notes) => items.push({ k, label, pts: Math.round(pts * 10) / 10, max, notes });
    const byGroups = (k, groups, extraNotes) => {
      const text = d[k] || "", w = words(text), fld = FIELDS.find((x) => x.k === k);
      const h = groupHits(text, groups);
      let pts = P[k] * (h.n / h.of);
      const notes = [];
      if (fld.min && w < fld.min) { pts = Math.min(pts, P[k] * 0.5); notes.push(`Too short: ${w} words, aim for at least ${fld.min}.`); }
      h.missing.forEach((g) => notes.push("Missing an idea. Try one of: " + g.slice(0, 4).join(", ") + "."));
      if (extraNotes) extraNotes.forEach((x) => notes.push(x));
      add(k, fld.label, pts, P[k], notes);
    };
    byGroups("title", K.title);
    const order = ["L", "M", "H"], si = order.indexOf(d.sev), ei = order.indexOf(f.sev);
    add("sev", "Severity", si < 0 ? 0 : si === ei ? P.sev : Math.abs(si - ei) === 1 ? P.sev * 0.45 : 0, P.sev, si < 0 ? ["Pick a severity."] : si === ei ? [] : [`You chose ${d.sev}. The reference answer is ${f.sev}. Severity is impact times likelihood, so ask who can do it, what it costs them and what is lost.`]);
    byGroups("impact", K.impact);
    byGroups("likely", K.likely);
    byGroups("root", K.root);
    // proof of concept: three equal parts
    {
      const text = d.poc || "", lines = text.split(/\n+/).map((x) => x.trim()).filter(Boolean);
      const steps = lines.length >= 3 || (text.match(/\b[1-9][.)]/g) || []).length >= 3;
      const fns = groupHits(text, K.pocFns), outcome = K.pocOut.some((t) => text.toLowerCase().includes(t));
      let pts = (P.poc / 3) * (steps ? 1 : 0) + (P.poc / 3) * (fns.n / fns.of) + (P.poc / 3) * (outcome ? 1 : 0);
      const notes = [];
      if (!steps) notes.push("Write numbered steps, at least three, so someone can follow them.");
      fns.missing.forEach((g) => notes.push("Name the functions the attacker calls. Try: " + g.slice(0, 3).join(", ") + "."));
      if (!outcome) notes.push("End with the result: what the attacker gains.");
      if (words(text) < 12) { pts = Math.min(pts, P.poc * 0.5); notes.push("Too short to reproduce."); }
      add("poc", "Proof of concept", pts, P.poc, notes);
    }
    byGroups("fix", K.fix);
    const score = Math.round(items.reduce((s, x) => s + x.pts, 0));
    return { score, items, pass: score >= 70 };
  }
  function findingMarkdown(f, d) {
    const sevName = { H: "High", M: "Medium", L: "Low" }[d.sev] || d.sev;
    return `## [${d.sev || "?"}] ${d.title || "Title"}\n\n**Severity:** ${sevName}\n\n**Impact**\n${d.impact || ""}\n\n**Likelihood**\n${d.likely || ""}\n\n**Root cause**\n${d.root || ""}\n\n**Proof of concept**\n${d.poc || ""}\n\n**Recommendation**\n${d.fix || ""}\n`;
  }

  /* ----- lab README ----- */
  function labReadme(L, f) {
    f = f || {};
    const files = L.files.map((x) => "- `" + x.name + "`").join("\n");
    return `# ${L.title}\n\nTraining project written while preparing for smart contract engineering and security roles. For education only.\n\n## Target and pinned version\n${f.target || "(target, commit hash, block number)"}\n\n## Run it\n\`\`\`\n${f.command || L.command}\n\`\`\`\n\nFiles:\n${files}\n\n## What the test establishes\n${f.proves || ""}\n\n## Where the assumptions stop\n${f.stops || ""}\n${L.defi ? `\n## Accounting rule\n${f.rule || ""}\n` : ""}\n## Notes\nBuilt with Foundry. Every claim above can be reproduced with the command and the pinned commit.\n`;
  }

  /* ----- job matching ----- */
  function parseJob(text) {
    const lines = String(text || "").split(/\r?\n/);
    let nice = false;
    const found = {};
    lines.forEach((line) => {
      const l = line.trim(); if (!l) return;
      const low = l.toLowerCase();
      const isHead = l.length < 60;
      if (isHead && /(nice[- ]to[- ]have|bonus|preferred|a plus|good to have|plus points|extra credit)/.test(low)) { nice = true; return; }
      if (isHead && /(requirements|responsibilities|qualifications|what you|you will|you'll|must have|required|about you)/.test(low)) { nice = false; return; }
      SKILLS.forEach((s) => {
        const m = low.match(new RegExp(s.re, "gi"));
        if (m) { const e = found[s.k] || (found[s.k] = { k: s.k, req: 0, nice: 0 }); if (nice) e.nice += m.length; else e.req += m.length; }
      });
    });
    return Object.values(found).map((e) => Object.assign(e, { tier: e.req > 0 ? "required" : "nice", count: e.req + e.nice }));
  }
  function skillItems(sk) {
    const l = sk.links || {}, out = [];
    ["q", "lab", "acct", "arena", "find"].forEach((t) => (l[t] || []).forEach((id) => out.push({ t, id })));
    return out;
  }
  function skillMastery(S, sk, ov) {
    const items = skillItems(sk); if (!items.length) return null;
    const day = dayNum();
    return mean(items.map((it) => it.t === "q" ? qMastery(S, it.id, ov, day) : it.t === "lab" ? labScore(S, it.id, ov) : it.t === "acct" ? acctScore(S, it.id, ov) : it.t === "arena" ? arenaPct(S, it.id, ov) : fndScore(S, it.id, ov)));
  }
  function skillNext(S, sk) {
    const items = skillItems(sk);
    const day = dayNum();
    for (const it of items) {
      if (it.t === "q" && !S.status[it.id]) return { t: "q", id: it.id, label: `Lesson ${it.id}: ${byIdQ(it.id).title}` };
      if (it.t === "lab" && !labState(S, LAB.find((l) => l.id === it.id)).shipped) return { t: "lab", id: it.id, label: "Lab " + it.id };
      if (it.t === "acct" && acctScore(S, it.id) < 0.8) return { t: "acct", id: it.id, label: "DeFi math " + it.id };
      if (it.t === "arena" && arenaPct(S, it.id) < 0.7) return { t: "arena", id: it.id, label: "Arena " + it.id };
      if (it.t === "find" && fndScore(S, it.id) < 0.7) return { t: "find", id: it.id, label: "Write-up " + it.id };
    }
    // everything finished: weakest lesson to review
    const q = items.filter((i) => i.t === "q").sort((a, b) => qMastery(S, a.id, null, day) - qMastery(S, b.id, null, day))[0];
    return q ? { t: "q", id: q.id, label: `Review lesson ${q.id}: ${byIdQ(q.id).title}`, review: true } : null;
  }
  const byIdQ = (id) => CHALLENGES.find((c) => c.id === id) || { title: id };

  function jobFit(S, text) {
    const parsed = parseJob(text);
    const trained = [], outside = [];
    let num = 0, den = 0;
    parsed.forEach((p) => {
      const sk = SKILLS.find((s) => s.k === p.k);
      const w = (p.tier === "required" ? 2 : 1) * (1 + Math.min(p.count, 3) * 0.25);
      if (sk.out) { outside.push({ sk, p, w }); return; }
      const m = skillMastery(S, sk);
      num += w * m; den += w;
      trained.push({ sk, p, w, m, gap: w * (1 - m), next: skillNext(S, sk) });
    });
    trained.sort((a, b) => b.gap - a.gap);
    outside.sort((a, b) => b.w - a.w);
    return { fit: den ? num / den : null, trained, outside, total: parsed.length };
  }
  function focusList(S, n) {
    const agg = {};
    (S.jobs || []).forEach((j) => {
      jobFit(S, j.text).trained.forEach((x) => { if (x.m < 0.8) { const e = agg[x.sk.k] || (agg[x.sk.k] = { sk: x.sk, gap: 0, jobs: 0, next: x.next, m: x.m }); e.gap += x.gap; e.jobs++; } });
    });
    return Object.values(agg).sort((a, b) => b.gap - a.gap).slice(0, n || 5);
  }

  return { FOUNDRY_Q, DEFI_Q, TARGET, dayNum, mean, words, qMastery, qDone, labFieldCheck, labState, labScore, acctScore, arenaPct, fndScore, readiness, nextSteps, plan, classStats, parseNum, acctCorrect, FIELDS, gradeFinding, findingMarkdown, labReadme, parseJob, skillMastery, skillNext, jobFit, focusList, levelName, activeDays, overdueCount, RE_URL };
})();
