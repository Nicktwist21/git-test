/* Career hub UI: Readiness, Portfolio Lab, DeFi math, Reports, Job match. Talks to app.js through `api`. */
function makeCareer(api) {
  const esc = api.esc, inline = api.inline, hl = api.hl, plural = api.plural;
  const S = () => api.S();
  const SUBS = [["ready", "Readiness"], ["lab", "Lab"], ["acct", "DeFi"], ["reports", "Reports"], ["jobs", "Jobs"]];
  const M = { lab: null, acct: null, fnd: null, job: null, jobText: "", jobName: "", acctIn: {}, acctMsg: {}, acctHint: {}, ex: {}, gs: {}, gr: {}, ev: {}, snap: {}, bh: {}, bv: {}, look: {}, noteEx: {}, lbh: {}, lbr: {}, lbmsg: {}, lbTok: 0, wbf: {}, wbr: {}, wbTok: 0, fres: {}, plan: false, copied: "", why: false, savedMsg: "" };
  const pct = (x) => Math.round(x * 100);
  const bar = (x, cls) => `<div class="bar2 ${cls || ""}"><span style="width:${Math.max(0, Math.min(100, pct(x)))}%"></span></div>`;
  const hrs = (min) => (min >= 90 ? (min / 60).toFixed(min >= 600 ? 0 : 1) + " hours" : Math.round(min) + " minutes");
  const labBy = (id) => LAB.find((l) => l.id === id);
  const acctBy = (id) => ACCT.find((w) => w.id === id);
  const fndBy = (id) => FINDINGS.find((f) => f.id === id);
  const cBy = (id) => api.byId[id];
  const LABCLS = { L1: ["Reentrancy"], L2: ["Vault inflation", "Precision loss"], L3: ["Invariant testing"], L4: ["Oracle manipulation", "Front-running and MEV"], L5: [], L6: ["Invariant testing"] };

  /* ---------- helpers ---------- */
  function copyText(text, key) {
    const done = () => { M.copied = key; api.render(); setTimeout(() => { M.copied = ""; api.render(); }, 1400); };
    const fall = () => {
      const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      t.remove();
    };
    try { navigator.clipboard.writeText(text).then(done, fall); } catch (e) { fall(); }
  }
  const copyBtn = (key, label) => `<button class="btn small" data-act="c-copy" data-key="${key}">${M.copied === key ? "Copied" : label}</button>`;
  function ensureLab(id) { const s = S(); const L = labBy(id); const e = s.lab[id] || (s.lab[id] = { ck: [], f: {}, n: {}, gv: 3 }); if (!e.n) e.n = {}; e.gv = 3; while (e.ck.length < L.steps.length) e.ck.push(false); return e; }
  function ensureFnd(id) { const s = S(); return s.fnd[id] || (s.fnd[id] = { best: 0, runs: 0, draft: {}, last: null }); }
  function ensureAcct(id) { const s = S(); const w = acctBy(id); const e = s.acct[id] || (s.acct[id] = { r: [], n: [] }); while (e.r.length < w.q.length) { e.r.push(0); e.n.push(0); } return e; }

  /* ---------- navigation ---------- */
  function go(t, id) {
    const s = S();
    if (t === "q") return api.goQ(id);
    if (t === "arena") { s.view = "arena"; return; }
    s.view = "career";
    if (t === "lab") { s.csub = "lab"; M.lab = id || null; }
    else if (t === "acct") { s.csub = "acct"; M.acct = id || null; }
    else if (t === "find") { s.csub = "reports"; M.fnd = id || null; }
    else if (t === "jobs") s.csub = "jobs";
    else if (t === "ready") s.csub = "ready";
  }
  function gateGo(g) {
    const s = S();
    if (g.go.t === "tab") { const v = g.go.v; if (v === "lab" || v === "reports") { s.view = "career"; s.csub = v; M[v === "lab" ? "lab" : "fnd"] = null; } else s.view = v; }
    else if (g.go.t === "train") { s.view = "train"; }
    else if (g.go.t === "today") { s.view = "today"; }
  }
  const goBtn = (t, id, label, cls) => `<button class="btn small ${cls || ""}" data-act="c-go" data-t="${t}" data-id="${esc(id)}">${label}</button>`;

  /* ---------- readiness ---------- */
  let memo = null;
  function ready() {
    const s = S();
    const key = [s.role, JSON.stringify([s.status, s.sr, s.lab, s.acct, s.arena, s.fnd, s.act, s.jobs]), Model.dayNum()].join("|");
    if (memo && memo.key === key) return memo.v;
    const ns = Model.nextSteps(s, s.role, 6);
    const v = { r: ns.base, steps: ns.steps, plan: Model.plan(s, s.role), all: ROLES.map((r) => Model.readiness(s, r.id)) };
    memo = { key, v };
    return v;
  }
  function stepAct(a) {
    if (a.t === "q" && a.ids) return `<button class="btn small" data-act="c-go" data-t="tab" data-id="train">Open Train</button>`;
    return goBtn(a.t, a.id, a.t === "q" ? "Open" : a.t === "lab" ? "Open project" : a.t === "acct" ? "Open" : a.t === "arena" ? "Open Arena" : "Write it");
  }
  function areaGo(k) {
    const s = S();
    const first = (list, fn) => list.find((x) => !fn(x));
    if (k === "A") { const c = first(CHALLENGES.filter((c) => !c.sec && !Model.FOUNDRY_Q.includes(c.id)), (c) => s.status[c.id]); return c ? goBtn("q", c.id, "Next lesson") : ""; }
    if (k === "B") { const c = first(CHALLENGES.filter((c) => c.sec), (c) => s.status[c.id]); return c ? goBtn("q", c.id, "Next lesson") : ""; }
    if (k === "C") { const id = Model.FOUNDRY_Q.find((i) => !s.status[i]); return id ? goBtn("q", id, "Next test lesson") : goBtn("tab", "lab", "Open Lab"); }
    if (k === "D") { const w = ACCT.find((x) => Model.acctScore(s, x.id) < 0.8); return w ? goBtn("acct", w.id, "Next walkthrough") : ""; }
    if (k === "E") { const d = DRILLS.find((x) => Model.arenaPct(s, x.id) < 0.5); return d ? goBtn("arena", d.id, "Open Arena") : ""; }
    if (k === "F") { const f = FINDINGS.find((x) => Model.fndScore(s, x.id) < 0.7); return f ? goBtn("find", f.id, "Next write-up") : ""; }
    if (k === "G") { const l = LAB.find((x) => !Model.labState(s, x).shipped); return l ? goBtn("lab", l.id, "Open project") : ""; }
    return `<button class="btn small" data-act="today">Today's reviews</button>`;
  }

  function spark(hist) {
    const h = (hist || []).slice(-30);
    if (h.length < 2) return `<p class="note">Your trend line appears after two days of activity.</p>`;
    const W = 300, H = 56, xs = h.map((_, i) => (i / (h.length - 1)) * W), ys = h.map((p) => H - 4 - (p[1] / 100) * (H - 8));
    const pts = xs.map((x, i) => x.toFixed(1) + "," + ys[i].toFixed(1)).join(" ");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Readiness over the last ${h.length} days"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg><p class="note">${h.length} days. From ${h[0][1]} to ${h[h.length - 1][1]}.</p>`;
  }

  function renderReady() {
    const s = S(), R = ready(), r = R.r;
    const capped = r.final < r.raw - 0.05;
    const mpd = s.mpd, dpw = s.dpw;
    const plan = R.plan;
    const weekMin = mpd * dpw;
    const weeks = plan.minutes / weekMin;
    const paceMin = (() => { let n = 0; for (let i = 0; i < 14; i++) n += s.act[Model.dayNum() - i] || 0; return n; })();
    const roles = ROLES.map((x) => `<button class="segb ${s.role === x.id ? "on" : ""}" data-act="c-role" data-id="${x.id}">${esc(x.name)}</button>`).join("");
    const cap = capped ? `<p class="capnote">Your skill score is <b>${r.raw.toFixed(0)}</b>, but it is held at <b>${r.final.toFixed(0)}</b> until you pass: ${r.capBy.map((g) => `<b>${esc(g.label)}</b>`).join(", ")}.</p>` : "";
    let html = `<div class="seg wide">${roles}</div><p class="note">${esc(r.role.blurb)} Changing the role changes how much each area counts.</p>
      <section class="rcard">
        <div class="rtop"><div><div class="rbig">${r.final.toFixed(0)}<small>/100</small></div><div class="rlevel">${esc(r.level)}</div></div>
          <div class="rside"><div class="rnote">Evidence: <b>${r.evidence.label}</b></div><div class="rnote">${esc(r.evidence.note)}</div></div></div>
        <div class="rbar" role="img" aria-label="Readiness ${r.final.toFixed(0)} of 100"><i class="raw" style="width:${r.raw}%"></i><i class="fin" style="width:${r.final}%"></i>
          ${[25, 50, 75].map((m) => `<b class="tick" style="left:${m}%"><em>${m}</em></b>`).join("")}</div>
        <div class="rlegend"><span><i class="lg fin"></i>Counted</span>${capped ? `<span><i class="lg raw"></i>Skill score before gates</span>` : ""}<span>75 = job-ready, with every gate passed</span></div>
        ${cap}
        ${spark(s.hist)}
      </section>`;

    /* route to job-ready */
    const pl = plan.list.slice(0, 8);
    html += `<section class="rm"><h3>Your route to job-ready</h3>
      <div class="pace"><span class="label">Study time</span><div class="seg">${[20, 45, 90, 150].map((m) => `<button class="segb ${mpd === m ? "on" : ""}" data-act="c-mpd" data-n="${m}">${m} min</button>`).join("")}</div>
      <span class="label">Days a week</span><div class="seg">${[3, 5, 7].map((d) => `<button class="segb ${dpw === d ? "on" : ""}" data-act="c-dpw" data-n="${d}">${d}</button>`).join("")}</div></div>`;
    if (r.final >= Model.TARGET) html += `<p class="prompt">You are at or above the job-ready line for this role. Keep reviewing, keep shipping, and use the Job match tab to check real listings.</p>`;
    else if (plan.reached) html += `<p class="prompt">The fastest route needs about <b>${hrs(plan.minutes)}</b> of focused work (reviews included). At ${mpd} minutes a day, ${dpw} days a week, that is about <b>${weeks < 1.5 ? "1 week" : Math.round(weeks) + " weeks"}</b>. This is an estimate: real time is usually longer, and the order below changes as you progress.${paceMin ? ` You did ${plural(paceMin, "thing")} in the last 14 days.` : ""}</p>`;
    else html += `<p class="prompt">Keep going. Even finishing everything the dojo can measure does not reach the line for this role, so combine it with real contests and the outside skills on the Job match tab.</p>`;
    if (pl.length && r.final < Model.TARGET) html += `<button class="link" data-act="c-plan">${M.plan ? "Hide the route" : "Show the route in order"}</button>${M.plan ? `<ol class="route">${pl.map((a) => `<li>${esc(a.label)} <span class="rsub">${hrs(a.min)}</span></li>`).join("")}${plan.list.length > 8 ? `<li class="rsub">and ${plan.list.length - 8} more steps</li>` : ""}</ol>` : ""}`;
    html += `</section>`;

    /* next steps */
    html += `<section class="rm"><h3>Do this next</h3><p class="note">Ranked by how much each one raises your score for the time it takes. The numbers come from recalculating your readiness as if you finished it.</p>
      <ul class="nextl">${R.steps.map((a) => {
        const g = Math.max(a.gain, a.rawGain);
        return `<li><div class="nl-main"><b>${esc(a.label)}</b><div class="rsub">+${g.toFixed(1)} points${a.gain < 0.05 && a.rawGain > 0 ? " on the raw score (held back by a gate)" : ""} · about ${hrs(a.min)}${a.unlocks.length ? ` · <span class="unlock">unlocks ${esc(a.unlocks.join(", "))}</span>` : ""}</div></div>${stepAct(a)}</li>`;
      }).join("") || "<li>Nothing left that raises the score. Review, and check real listings.</li>"}</ul></section>`;

    /* gates */
    html += `<section class="rm"><h3>Gates: what employers need to see</h3><p class="note">Skills alone cannot make you job-ready. Each gate is a piece of proof. Until you pass it, your score is held below its cap.</p>
      <ul class="gates">${r.gates.map((g) => `<li class="${g.ok ? "ok" : "no"}"><span class="gmark" aria-hidden="true">${g.ok ? "✓" : "✗"}</span><div class="gbody"><b>${esc(g.label)}</b>
        <div class="rsub">Need: ${esc(g.need)}</div><div class="rsub">You have: ${esc(g.have)}</div>${g.ok ? "" : `<div class="rsub">${esc(g.why)} Cap while missing: <b>${g.cap}</b>.</div>`}</div>
        ${g.ok ? "" : `<button class="btn small" data-act="c-gate" data-id="${g.id}">Fix this</button>`}</li>`).join("")}</ul></section>`;

    /* areas */
    const gapMax = r.areas.reduce((m, a) => Math.max(m, a.weight * (1 - a.score)), 0);
    html += `<section class="rm"><h3>Skill areas</h3><p class="note">Each area is scored from 0 to 100 percent from real evidence, then weighted for the role you picked. The star marks your biggest gap.</p>
      <ul class="areas">${r.areas.map((a) => {
        const star = a.weight * (1 - a.score) === gapMax && gapMax > 0.5;
        return `<li><div class="ar-head"><b>${star ? "★ " : ""}${esc(a.name)}</b><span class="rsub">${pct(a.score)}% · counts ${a.weight}% · adds ${a.points.toFixed(1)} of ${a.weight}</span></div>${bar(a.score, a.score >= 0.75 ? "ok" : a.score >= 0.4 ? "mid" : "low")}
          <div class="rsub">${esc(a.detail)}</div><details class="how"><summary>How this is measured</summary><p class="note">${esc(a.how)}</p></details><div class="frow">${areaGo(a.k)}</div></li>`;
      }).join("")}</ul></section>`;

    /* role comparison */
    html += `<section class="rm"><h3>The same progress, three roles</h3><div class="roles3">${R.all.map((x) => `<div class="rc ${x.role.id === s.role ? "on" : ""}"><div class="rsub">${esc(x.role.name)}</div><div class="rcn">${x.final.toFixed(0)}</div>${bar(x.final / 100)}<div class="rsub">${esc(x.level)}</div></div>`).join("")}</div></section>`;

    /* classes */
    const cs = Model.classStats(s);
    html += `<section class="rm"><h3>Vulnerability coverage</h3><p class="note">Lesson strength and Arena bugs found, per class. Tap one to open the playbook.</p>
      <div class="hm">${cs.map((c) => { const m = c.mastery; const cl = m >= 0.8 ? "ok" : m >= 0.45 ? "mid" : m > 0 ? "low" : "none"; return `<button class="hc ${cl}" data-act="tab" data-v="playbook" title="${esc(c.name)}"><span class="hn">${esc(c.name)}</span><span class="rsub">${c.done}/${c.lessons}${c.bugs ? ` · arena ${c.hit}/${c.bugs}` : ""}${c.weak ? ` · missed ${c.weak}` : ""}</span></button>`; }).join("")}</div></section>`;

    /* focus */
    const focus = Model.focusList(s, 5);
    html += `<section class="rm"><h3>Focus for the roles you want</h3>${focus.length ? `<p class="note">From the listings you saved on the Job match tab.</p><ul class="nextl">${focus.map((f) => `<li><div class="nl-main"><b>${esc(f.sk.label)}</b><div class="rsub">${pct(f.m)}% strength · asked for in ${plural(f.jobs, "listing")}</div></div>${f.next ? goBtn(f.next.t, f.next.id, f.next.review ? "Review" : "Train it") : ""}</li>`).join("")}</ul>` : `<p class="note">Paste a real job listing on the Job match tab and save it. The skills it asks for that you have not mastered show up here.</p><button class="btn small" data-act="c-go" data-t="jobs" data-id="">Open Job match</button>`}</section>`;

    /* honesty */
    html += `<details class="iv"><summary>How accurate is this score?</summary><ul class="best">
      <li><b>What it counts.</b> Lessons weighted by strength (a lesson you revealed counts 35%, one that survived spaced review counts most), walkthroughs, Arena detection, write-up scores and Lab projects. A shipped project needs a public GitHub link, a finished checklist and a README that passes the checks.</li>
      <li><b>What it cannot see.</b> Live coding under pressure, how you explain things out loud, real contest results and the quality of your own code. A high score here means you are prepared, not hired.</li>
      <li><b>Why gates.</b> Without them, someone could read every lesson and look ready with no proof of work. The caps stop that.</li>
      <li><b>How to use it.</b> Treat 75 as the point to start applying broadly. Use real listings on the Job match tab to check fit, and confirm with a contest or a public repo others can review.</li></ul></details>`;
    return html;
  }

  /* ---------- Lab ---------- */
  function labCard(L) {
    const st = Model.labState(S(), L);
    const status = st.shipped ? `<span class="tag st-solved">Shipped</span>` : st.ckN || st.okN ? `<span class="tag st-revealed">In progress</span>` : `<span class="tag">Not started</span>`;
    return `<article class="pb lab ${st.shipped ? "got" : ""}"><header><h3>${esc(L.id)}. ${esc(L.title)}</h3>${status}</header>
      <div class="meta"><span class="tag">${esc(L.level)}</span><span class="tag">${esc(L.hours)} hours</span>${L.defi ? `<span class="tag sec-tag">DeFi</span>` : ""}</div>
      <p>${esc(L.target)}</p>
      ${bar(st.score)}<p class="note">${st.ckN} of ${L.steps.length} steps · README ${st.okN} of ${st.keys.length} checks · ${st.url ? "repo linked" : "no repo link yet"}</p>
      <div class="frow"><button class="btn small primary" data-act="c-lab-open" data-id="${L.id}">${st.ckN ? "Continue" : "Open project"}</button></div></article>`;
  }
  function labLive(L) {
    const e = ensureLab(L.id), st = Model.labState(S(), L);
    const rows = st.keys.map((k) => `<li class="${st.chk[k].ok ? "ok" : "bad"}"><span class="pill">${st.chk[k].ok ? "ok" : "todo"}</span>${esc(st.chk[k].msg)}</li>`).join("");
    const urlRow = `<li class="${st.url ? "ok" : "bad"}"><span class="pill">${st.url ? "ok" : "todo"}</span>A public GitHub URL, like https://github.com/you/repo.</li>`;
    const ckRow = `<li class="${st.ckR >= 0.8 ? "ok" : "bad"}"><span class="pill">${st.ckR >= 0.8 ? "ok" : "todo"}</span>Tick at least 80% of the steps (${st.ckN} of ${L.steps.length}).</li>`;
    const banner = st.shipped ? `<div class="outcome clean"><b>Shipped.</b> This project counts toward your portfolio and the Ship gate.</div>` : `<div class="outcome shaky"><b>Not shipped yet.</b> It ships when every check below is ok.</div>`;
    const md = Model.labReadme(L, e.f);
    return `${banner}<ul class="results chk">${ckRow}${rows}${urlRow}</ul>
      <label class="label">Your README</label><pre class="code ro readme">${esc(md)}</pre><div class="frow">${copyBtn("readme:" + L.id, "Copy README")}</div>`;
  }
  function renderLab() {
    if (M.lab && labBy(M.lab)) return renderLabDetail(labBy(M.lab));
    const shipped = LAB.filter((l) => Model.labState(S(), l).shipped).length;
    return `<h2>Portfolio Lab</h2>
      <p class="prompt">Six projects that turn what you learned into repos an employer can open and run.</p>
      <details class="iv"><summary>How a project works</summary><ul class="best"><li><b>The task.</b> Take an authorized training target, write a reproduction, pin the commit and document the command that runs it.</li><li><b>The explanation.</b> Say what the test establishes and where its assumptions stop.</li><li><b>DeFi roles.</b> Add the accounting rule the test protects, as an inequality.</li><li><b>The code.</b> Every project has working code you can run today.</li></ul></details>
      <div class="score"><div><div class="sbig">${shipped}<small>/${LAB.length}</small></div><div class="rsub">shipped</div></div><div class="rsub">Employers read two or three strong repos, not six weak ones. Ship at least ${Math.min(3, LAB.length)}. One shipped project already lifts your readiness cap.</div></div>
      <div class="pbgrid">${LAB.map(labCard).join("")}</div>
      <details class="iv"><summary>What makes a repo employers trust</summary><ul class="best">
        <li><b>It runs.</b> One command, copied from the README, passes on a clean clone.</li>
        <li><b>It is pinned.</b> A commit hash for your code, and a block number for fork tests.</li>
        <li><b>It states its limits.</b> Say what the test proves and what it does not. That is the sign of someone who has actually tested things.</li>
        <li><b>It names the rule.</b> For DeFi code, write the accounting rule as an inequality and show the test that protects it.</li>
        <li><b>It is safe.</b> Training targets and public post-mortems only. No secrets or RPC keys in git.</li></ul></details>`;
  }
  /* ---------- in-app workbench: edit the lab files and run their tests here ---------- */
  const wbOrig = (L) => { const o = {}; L.files.forEach((f) => { o[f.name] = LABFILES[f.key]; }); return o; };
  const wbFiles = (L) => { const s = S(), o = wbOrig(L), mine = (s.lw && s.lw[L.id]) || {}; for (const k in mine) o[k] = mine[k]; return o; };
  const wbOpts = (L) => {
    const t = L.toml || "", g = (re, d) => { const m = re.exec(t); return m ? +m[1] : d; };
    const inv = /\[invariant\]([\s\S]*)/.exec(t) || ["", ""];
    return { runs: g(/\[fuzz\][^\[]*runs\s*=\s*(\d+)/, 256), invRuns: +((/runs\s*=\s*(\d+)/.exec(inv[1]) || [0, 96])[1]), invDepth: +((/depth\s*=\s*(\d+)/.exec(inv[1]) || [0, 30])[1]) };
  };
  function wbProgress(id, m) { const o = M.wbr[id]; if (!o || !o.busy) return; o.busy = m; const b = document.querySelector("#wb-out .fr.busy"); if (b && b.lastChild) b.lastChild.textContent = m; }
  function wbHtml(L, mode) {
    mode = mode || "full";
    const files = wbFiles(L), names = Object.keys(files), orig = wbOrig(L);
    const cur = names.includes(M.wbf[L.id]) ? M.wbf[L.id] : names[0];
    const changed = names.some((n) => files[n] !== orig[n]);
    const tabs = names.map((n) => `<button class="wtab ${n === cur ? "on" : ""}" data-act="c-wb-file" data-f="${esc(n)}">${esc(n.split("/").pop())}${files[n] !== orig[n] ? " *" : ""}</button>`).join("");
    const out = M.wbr[L.id];
    const busy = out && out.busy;
    return `<div class="wb"><div class="wtabs" role="tablist">${tabs}</div>
      <div class="wpath"><code>${esc(cur)}</code></div>
      ${FL.kbarHtml("wb-ed")}
      <textarea id="wb-ed" class="fed" data-wb="${L.id}" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="none" rows="${Math.min(26, Math.max(12, files[cur].split("\n").length + 1))}">${esc(files[cur])}</textarea>
      <div class="frow">${mode === "view" ? "" : `<button class="btn primary" data-act="c-wb-run" ${busy ? "disabled" : ""}>Run tests</button>`}
      <button class="btn small" data-act="c-wb-reset" ${files[cur] === orig[cur] || !(cur in orig) ? "disabled" : ""}>Reset this file</button>
      ${cur in orig ? "" : `<button class="btn small" data-act="c-wb-del" data-f="${esc(cur)}">Delete this file</button>`}
      ${changed || names.length > L.files.length ? `<button class="btn small" data-act="c-wb-resetall">Reset all</button>` : ""}</div>
      ${mode === "view" ? "" : `<div id="wb-out" aria-live="polite">${out ? (out.busy || out.error ? FL.gradeHtml(out) : FL.testsHtml(out.res)) : ""}</div>`}
      ${mode !== "full" ? "" : `<details class="iv"><summary>Add your own file</summary><p class="note">Paste your own contract or test. Files must start with <code>src/</code> or <code>test/</code> and end in <code>.sol</code>. Tests are picked up from every file.</p>
      <input id="wb-new" class="fld one" placeholder="src/MyContract.sol" autocapitalize="none" autocorrect="off" spellcheck="false"><div class="frow"><button class="btn small" data-act="c-wb-add">Add file</button></div></details>
      <details class="iv"><summary>Publish from your phone</summary><p class="note">The readiness check wants a public repo link. Copy the whole project, then on github.com create a repo, choose Add file, Create new file, type each path and paste the code.</p><div class="frow">${copyBtn("bundle:" + L.id, "Copy all files")}</div></details>`}</div>`;
  }
  const wbBundle = (L) => { const f = wbFiles(L); return Object.keys(f).map((n) => "// ===== " + n + " =====\n" + f[n]).join("\n\n"); };
  function wbRun(L) {
    const tok = ++M.wbTok;
    M.wbr[L.id] = { busy: "Starting the test runner" };
    api.render();
    FL.runner(wbFiles(L), wbOpts(L), (m) => { if (tok === M.wbTok) wbProgress(L.id, m); })
      .then((r) => { if (tok === M.wbTok) { M.wbr[L.id] = { res: r }; buildCheck(L, r); api.render(); } })
      .catch((e) => { if (tok === M.wbTok) { M.wbr[L.id] = { error: e.message }; api.render(); } });
  }
  /* ---------- guided walkthrough ---------- */
  const GD = (L) => LG.GUIDE[L.id];
  const words = (t) => Model.words(t || "");
  function stageIdx(L) {
    const g = GD(L), e = ensureLab(L.id);
    let i = M.gs[L.id];
    if (i == null) { i = e.ck.findIndex((v) => !v); if (i < 0) i = g.stages.length - 1; M.gs[L.id] = i; if (g.stages[i].file && !M.wbf[L.id]) M.wbf[L.id] = g.stages[i].file; }
    return Math.max(0, Math.min(g.stages.length - 1, i));
  }
  function setCk(L, i) { const e = ensureLab(L.id); if (!e.ck[i]) { e.ck[i] = true; api.touch(); } }
  function restoreSnap(L) { const s = S(); if (M.snap[L.id]) { s.lw = s.lw || {}; if (Object.keys(M.snap[L.id]).length) s.lw[L.id] = M.snap[L.id]; else delete s.lw[L.id]; delete M.snap[L.id]; } }
  function goStage(L, i) {
    restoreSnap(L);
    M.gs[L.id] = i;
    const st = GD(L).stages[i];
    if (st.file) M.wbf[L.id] = st.file;
    M.wbr[L.id] = null;
    window.scrollTo({ top: 0 });
  }
  function storeFiles(L, files) {
    const s = S(), orig = wbOrig(L), mine = {};
    for (const k in files) if (!(k in orig) || files[k] !== orig[k]) mine[k] = files[k];
    s.lw = s.lw || {};
    if (Object.keys(mine).length) s.lw[L.id] = mine; else delete s.lw[L.id];
  }
  function buildCheck(L, res) {
    const i = stageIdx(L), st = GD(L).stages[i];
    if (!st || st.kind !== "build") return;
    const files = wbFiles(L), orig = wbOrig(L), key = L.id + ":" + i;
    const txt = LG.newText(orig[st.edit.file] || "", files[st.edit.file] || "");
    const missing = st.need.filter((n) => !n[0].test(txt)).map((n) => n[1]);
    const ok = !missing.length && LG.evalExpect(st.expect, res);
    M.bv[key] = { ok, missing, failed: res.ok && res.tests.some((t) => t.status === "fail" && !(st.expect.some((c) => c.sub && c.state === "fail" && (t.suite + "." + t.name).includes(c.sub)))) };
    if (ok) setCk(L, i);
  }
  function expRun(L, j) {
    const s = S(), i = stageIdx(L), st = GD(L).stages[i], x = st.exps[j], key = L.id + ":" + i + ":" + j;
    if (M.snap[L.id] == null) M.snap[L.id] = JSON.parse(JSON.stringify((s.lw && s.lw[L.id]) || {}));
    const orig = wbOrig(L), files = LG.applyEdits(orig, M.snap[L.id], x.edits);
    if (!files) { M.gr[key] = { error: "That part of the file was changed, so the edit cannot be applied. Tap Reset all in the workbench and try again." }; api.render(); return; }
    storeFiles(L, files);
    M.gr[key] = { busy: "Starting the test runner" };
    const tok = ++M.wbTok;
    api.render();
    FL.runner(files, { ...wbOpts(L), ...(x.opts || {}) }, (m) => { if (tok === M.wbTok && M.gr[key] && M.gr[key].busy) { M.gr[key].busy = m; const b = document.querySelector(".exp .fr.busy"); if (b && b.lastChild) b.lastChild.textContent = m; } })
      .then((r) => {
        if (tok !== M.wbTok) return;
        const ok = LG.evalExpect(x.expect, r);
        M.gr[key] = { res: r, ok };
        if (ok) { M.ev[key] = true; if (st.exps.every((_, k) => M.ev[L.id + ":" + i + ":" + k])) setCk(L, i); }
        api.render();
      })
      .catch((e) => { if (tok === M.wbTok) { M.gr[key] = { error: e.message }; api.render(); } });
  }
  function readmeBlock(L, f) {
    const field = (k, label, rows, ph, ex) => `<label class="label" for="lf-${k}">${label}</label>${ex ? `<button class="link" data-act="c-ex" data-key="${L.id}:${k}">${M.ex[L.id + ":" + k] ? "Hide example" : "Show an example"}</button>${M.ex[L.id + ":" + k] ? `<p class="exbox">${esc(ex)}</p>` : ""}` : ""}<textarea id="lf-${k}" class="fld" rows="${rows}" data-in="lab:${L.id}:${k}" placeholder="${esc(ph)}">${esc(f[k] || "")}</textarea>`;
    return `${field("target", "Target and pinned version", 2, L.id === "L5" ? "Name of the incident or challenge, commit abc1234, block 20000000" : "Name of the project, commit abc1234 (the code from GitHub)")}
      <label class="label" for="lf-command">The command that runs it</label><textarea id="lf-command" class="fld" rows="2" data-in="lab:${L.id}:command" spellcheck="false" placeholder="${esc(L.command)}">${esc(f.command || "")}</textarea><div class="frow"><button class="link" data-act="c-lab-cmd">Use the suggested command</button></div>
      ${field("proves", "What the test establishes", 4, "Concrete and with numbers. At least 20 words.", L.proveEx)}
      ${field("stops", "Where the assumptions stop", 4, "What the test assumes and what it does not cover. At least 20 words.", L.stopEx)}
      ${L.defi ? field("rule", "The accounting rule it protects", 2, "An inequality, such as total owed <= pool balance", L.rule) : ""}
      <div id="lab-live">${labLive(L)}</div>`;
  }

  /* ---------- build it: write the project piece by piece ---------- */
  function lbState(L) { const s = S(); s.lb = s.lb || {}; return s.lb[L.id] || (s.lb[L.id] = { n: 0, d: "" }); }
  function lbCommit(L, how) {
    const bl = LB.blocks(L), ls = lbState(L), b = bl[ls.n];
    ls.n++; ls.d = "";
    M.lbmsg[L.id] = how === "fill" ? "Filled in: " + b.t + ". Read it again later until you could write it yourself." : "Locked in: " + b.t + ". It passed, so the reference version is saved to keep every later stage in sync.";
    const i = GD(L).stages.findIndex((x) => x.kind === "write");
    if (ls.n >= bl.length && i >= 0) setCk(L, i);
    api.touch();
  }
  function lbCheck(L) {
    const bl = LB.blocks(L), ls = lbState(L), b = bl[ls.n], key = L.id + ":" + ls.n;
    const ta = document.getElementById("lb-ed"); if (ta) ls.d = ta.value.slice(0, 6000);
    const m = LB.match(b, ls.d);
    if (!m.ok) { M.lbr[key] = { m }; api.render(); return; }
    const tok = ++M.lbTok;
    M.lbr[key] = { busy: "Checking that it compiles" };
    api.render();
    FL.runner(LB.assemble(L, ls.n, ls.d), { runs: 1, invRuns: 1, invDepth: 1 }, (x) => { if (tok === M.lbTok && M.lbr[key] && M.lbr[key].busy) { M.lbr[key].busy = x; const el = document.querySelector(".lbc .fr.busy"); if (el && el.lastChild) el.lastChild.textContent = x; } })
      .then((res) => {
        if (tok !== M.lbTok || lbState(L).n !== ls.n) return;
        const se = ((res && res.errors) || []).find((x) => /^(ParserError|SyntaxError)/.test(x));
        if (se) { M.lbr[key] = { syntax: se }; api.render(); return; }
        delete M.lbr[key]; lbCommit(L, "pass"); window.scrollTo({ top: 0 }); api.render();
      })
      .catch((er) => { if (tok === M.lbTok) { M.lbr[key] = { error: er.message }; api.render(); } });
  }
  function writeBody(L) {
    const bl = LB.blocks(L), ls = lbState(L), n = Math.min(ls.n, bl.length), msg = M.lbmsg[L.id] ? `<div class="verdict good"><b>${esc(M.lbmsg[L.id])}</b></div>` : "";
    const built = LB.builtText(L, n);
    const soFar = Object.keys(built).length ? `<details class="iv"><summary>Your project so far</summary>${Object.keys(built).map((f) => `<div class="wpath"><code>${esc(f)}</code></div><pre class="code ro">${hl(built[f])}</pre>`).join("")}</details>` : "";
    if (n >= bl.length) return `${msg}<div class="verdict good"><b>The whole project is built.</b> Every file is in place and compiles. Next you run it.</div>${soFar}`;
    const b = bl[n], key = L.id + ":" + n, lv = M.lbh[key] || 0, r = M.lbr[key], tot = b.lines.length;
    const given = L.files.some((f) => /MockToken/.test(f.name)) ? `<p class="note">The test token <code>src/MockToken.sol</code> is already provided. You build everything else.</p>` : "";
    let help = "";
    if (lv >= 1) help += `<div class="lbhelp"><div class="label">The plan, in order</div><ol class="clines">${b.lines.map((x) => `<li><span class="cx">${inline(LB.explain(x.l))}</span></li>`).join("")}</ol></div>`;
    if (lv >= 2) { const k = Math.min(lv - 1, tot); help += `<div class="label">The code, ${k} of ${tot} lines</div><pre class="code ro">${hl(LB.reveal(b, k))}</pre>`; }
    const full = lv - 1 >= tot;
    const btn = lv === 0 ? "I am stuck, show the plan" : full ? "" : lv === 1 ? "Show the first line" : "Show the next line";
    const busy = r && r.busy;
    let out = "";
    if (r && r.busy) out = FL.gradeHtml({ busy: r.busy });
    else if (r && r.error) out = FL.gradeHtml({ error: r.error });
    else if (r && r.syntax) out = `<div class="verdict warn"><b>Not yet.</b> The compiler could not read it. ${esc(r.syntax.split("\n")[0])}</div>`;
    else if (r && r.m) out = `<div class="verdict warn"><b>Not yet.</b> ${r.m.hit} of ${r.m.total} lines are there. Still missing: ${inline(LB.explain(r.m.missing[0]))}</div>`;
    return `${msg}${given}<div class="gtop"><b>Piece ${n + 1} of ${bl.length}</b><span><code>${esc(b.file)}</code></span></div>${bar(n / bl.length)}
      <div class="lbc"><h4 class="h4">${esc(b.t)}</h4><p class="say">${inline(b.why)}</p>
      ${soFar}
      <label class="label" for="lb-ed">Write it here</label>${FL.kbarHtml("lb-ed")}
      <textarea id="lb-ed" class="fed" data-lb="${L.id}" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="none" rows="${Math.min(18, Math.max(6, tot + 3))}" placeholder="Type this piece. Tap the plan below if you are not sure where to start.">${esc(ls.d)}</textarea>
      <div class="frow"><button class="btn primary" data-act="c-lb-check" ${busy ? "disabled" : ""}>Check my code</button>${btn ? `<button class="btn small" data-act="c-lb-hint">${btn}</button>` : ""}${lv >= 1 ? `<button class="btn small" data-act="c-lb-fill">${full ? "Fill it in and move on" : "Skip: fill it in for me"}</button>` : ""}</div>
      ${out}${help}</div>`;
  }
  function stageBody(L, st, i, e) {
    if (st.kind === "write") return writeBody(L);
    const key = L.id + ":" + i, s = S();
    if (st.kind === "exps") {
      const cards = st.exps.map((x, j) => {
        const k = key + ":" + j, r = M.gr[k], busy = r && r.busy;
        const diff = x.edits.length ? `<details class="iv"><summary>What this changes</summary>${x.edits.map((d) => `<pre class="code ro diff"><span class="dm">${esc(d.file)}</span>\n<span class="dd">- ${esc(d.find.trim())}</span>\n<span class="da">+ ${esc(d.replace.trim() || "(removed)")}</span></pre>`).join("")}</details>` : "";
        let out = "";
        if (r && r.busy) out = FL.gradeHtml({ busy: r.busy });
        else if (r && r.error) out = FL.gradeHtml({ error: r.error });
        else if (r) out = `<div class="verdict ${r.ok ? "good" : "warn"}"><b>${r.ok ? "As expected." : "Not what we expected."}</b> ${esc(r.ok ? x.ok : x.bad)}</div>${r.ok ? `<p class="learn">${inline(x.learn)}</p>` : ""}${FL.testsHtml(r.res)}`;
        return `<div class="exp ${M.ev[k] ? "done" : ""}"><div class="expl"><span class="en">${j + 1}</span><b>${esc(x.label)}</b></div>${diff}
          <div class="frow"><button class="btn small primary" data-act="c-g-exp" data-j="${j}" ${busy ? "disabled" : ""}>${x.edits.length ? "Make this change and run" : "Run the tests"}</button>${x.edits.length && r && !busy && M.snap[L.id] ? `<button class="btn small" data-act="c-g-undo">Undo the change</button>` : ""}</div>${out}</div>`;
      }).join("");
      return `${cards}<details class="iv"><summary>See the files</summary>${wbHtml(L, "view")}</details>`;
    }
    if (st.kind === "look") {
      const qs = st.look.map((q, j) => { const k = key + ":" + j, on = M.look[k]; return `<div class="lq ${on ? "on" : ""}"><p class="lqq"><span class="en">${j + 1}</span>${inline(q.q)}</p>${on ? `<p class="lqa">${inline(q.a)}</p>` : `<button class="btn small" data-act="c-g-look" data-j="${j}">Show the answer</button>`}</div>`; }).join("");
      return `${qs}<p class="note">Try to answer before you tap. Open the file below and look for it.</p><details class="iv" ${st.file ? "open" : ""}><summary>The code</summary>${wbHtml(L, "view")}</details>`;
    }
    if (st.kind === "note") {
      const v = (e.n && e.n[i]) || "", n = words(v);
      return `<label class="label" for="gn">Your answer <span class="wc" id="gn-wc">${n} of ${st.min} words</span></label><textarea id="gn" class="fld" rows="5" data-gn="${L.id}:${i}" placeholder="Write it in your own words">${esc(v)}</textarea>
        <div class="frow"><button class="link" data-act="c-g-ex" data-i="${i}">${M.noteEx[key] ? "Hide the example" : "Show an example answer"}</button></div>${M.noteEx[key] ? `<p class="exbox">${esc(st.example)}</p>` : ""}`;
    }
    if (st.kind === "build") {
      const nh = M.bh[key] || 0, bv = M.bv[key], r = M.wbr[L.id];
      const hints = st.hints.slice(0, nh).map((h, j) => `<li><span class="hn">Hint ${j + 1}</span>${inline(h)}</li>`).join("");
      let verdict = "";
      if (bv && r && !r.busy) verdict = bv.ok ? `<div class="verdict good"><b>Done.</b> Your test passes and the whole suite is still green.</div>` : `<div class="verdict warn"><b>Not yet.</b> ${bv.missing.length ? "Your test is missing: " + bv.missing.map(esc).join(", ") + ". " : ""}${bv.failed ? "A test is failing. Read the message under it and fix it." : ""}</div>`;
      return `<div class="frow"><button class="btn small primary" data-act="c-g-start">Insert the starting point</button></div>
        ${nh ? `<ol class="hints">${hints}</ol>` : ""}<div class="frow">${nh < st.hints.length ? `<button class="btn small" data-act="c-g-hint">${nh ? "Show the next hint" : "I am stuck, show a hint"}</button>` : `<button class="btn small" data-act="c-g-answer">Show me the full answer</button>`}</div>
        ${wbHtml(L, "edit")}${verdict}<p class="note">Write the test, then tap Run tests. This stage is done when your test passes.</p>`;
    }
    if (st.kind === "manual") {
      return `${st.do ? `<ol class="steps">${st.do.map((d) => `<li>${inline(d)}</li>`).join("")}</ol>` : ""}
        ${st.acct ? `<div class="frow">${goBtn("acct", st.acct, "Open the walkthrough", "primary")}</div>` : ""}
        ${st.file && L.id !== "L5" ? `<details class="iv" ${L.id === "L6" ? "open" : ""}><summary>The files</summary>${wbHtml(L, L.id === "L6" ? "full" : "view")}</details>` : ""}
        <div class="frow"><button class="btn primary" data-act="c-g-done" ${e.ck[i] ? "disabled" : ""}>${e.ck[i] ? "Done" : esc(st.button)}</button></div>`;
    }
    if (st.kind === "publish") {
      const f = wbFiles(L), names = Object.keys(f);
      const rows = names.map((n) => `<div class="prow"><code>${esc(n)}</code>${copyBtn("pf:" + L.id + ":" + n, "Copy")}</div>`).join("");
      const url = Model.labState(s, L).url;
      return `<ol class="steps">${st.steps.map((x) => `<li>${inline(x)}</li>`).join("")}</ol><div class="label">Files to create</div><div class="plist">${rows}</div>
        <label class="label" for="lf-url">Public repo link</label><input id="lf-url" class="fld one" type="url" inputmode="url" data-in="lab:${L.id}:url" placeholder="https://github.com/you/${L.id === "L1" ? "reentrancy-lab" : "your-repo"}" value="${esc(e.f.url || "")}" spellcheck="false" autocomplete="off">
        <p class="note" id="url-live">${url ? "Link looks right." : "Paste the full address starting with https://github.com/."}</p>`;
    }
    if (st.kind === "readme") return `${readmeBlock(L, e.f)}<div class="frow">${copyBtn("readme:" + L.id, "Copy the README text")}</div><p class="note">Add it to your GitHub repo as a file named <code>README.md</code>.</p>`;
    if (st.kind === "finish") {
      const ls = Model.labState(s, L), ok = ls.readmeR === 1 && ls.url;
      return `<ul class="gates"><li class="${ls.readmeR === 1 ? "ok" : "no"}"><span class="gmark">${ls.readmeR === 1 ? "✓" : "✗"}</span><div class="gbody"><b>README checks</b><span>${ls.okN} of ${ls.keys.length} pass</span></div></li>
        <li class="${ls.url ? "ok" : "no"}"><span class="gmark">${ls.url ? "✓" : "✗"}</span><div class="gbody"><b>Public repo link</b><span>${ls.url ? "added" : "missing"}</span></div></li></ul>
        <div class="frow"><button class="btn primary" data-act="c-g-done" ${!ok || e.ck[i] ? "disabled" : ""}>${e.ck[i] ? "Project finished" : "Finish the project"}</button></div>
        ${ls.shipped ? `<div class="verdict good"><b>Shipped.</b> This project now counts toward your readiness.</div>` : ""}
        <details class="iv"><summary>Stretch goals</summary>${list2(L.stretch)}</details><details class="iv"><summary>Interview questions this project prepares you for</summary>${list2(L.interview)}</details>
        ${L.id !== "L5" ? `<details class="iv"><summary>Using your own computer instead</summary><ol class="steps">${LAB_SETUP.map((x) => `<li>${inline(x)}</li>`).join("")}</ol><p class="note">Command: <code>${esc(L.command)}</code></p></details>` : ""}`;
    }
    return "";
  }
  function stageDone(L, i) {
    const e = ensureLab(L.id), st = GD(L).stages[i];
    if (!e.ck[i]) {
      const ls = Model.labState(S(), L);
      if (st.kind === "write" && lbState(L).n >= LB.blocks(L).length) setCk(L, i);
      if (st.kind === "publish" && ls.url) setCk(L, i);
      if (st.kind === "readme" && ls.readmeR === 1) setCk(L, i);
    }
    return !!e.ck[i];
  }
  function renderGuided(L) {
    const s = S(), e = ensureLab(L.id), g = GD(L), N = g.stages.length, i = stageIdx(L), st = g.stages[i];
    const done = (k) => stageDone(L, k);
    const dn = g.stages.filter((_, k) => done(k)).length;
    const dots = g.stages.map((x, k) => `<button class="sdot ${k === i ? "cur" : ""} ${done(k) ? "on" : ""}" data-act="c-g-go" data-i="${k}" aria-label="Stage ${k + 1}: ${esc(x.t)}${done(k) ? ", done" : ""}" aria-current="${k === i}">${done(k) ? "✓" : k + 1}</button>`).join("");
    const ok = done(i);
    return `<div class="frow"><button class="btn small" data-act="c-lab-back">All projects</button></div>
      <h2>${esc(L.id)}. ${esc(L.title)}</h2>
      <div class="meta"><span class="tag">${esc(L.level)}</span><span class="tag">${esc(L.hours)} hours</span>${L.defi ? `<span class="tag sec-tag">DeFi</span>` : ""}${L.flags.map((x) => `<span class="tag f-tag">${esc(x)}</span>`).join("")}</div>
      <details class="iv about"><summary>About this project</summary><div class="concept"><span class="clabel">Target</span><p>${inline(L.target)}</p></div><div class="concept"><span class="clabel">Why it matters for hiring</span><p>${inline(L.why)}</p></div>${L.safety ? `<div class="real"><span class="rl">Safety</span>${inline(L.safety)}</div>` : ""}</details>
      <div class="gprog"><div class="gtop"><b>Stage ${i + 1} of ${N}</b><span>${dn} done</span></div>${bar(dn / N)}<div class="sdots">${dots}</div></div>
      <article class="stage-card"><h3 class="h3">${i + 1}. ${esc(st.t)}</h3>
        ${st.say.map((p) => `<p class="say">${inline(p)}</p>`).join("")}
        ${stageBody(L, st, i, e)}
        <div class="gnav"><button class="btn" data-act="c-g-back" ${i === 0 ? "disabled" : ""}>Back</button>
        ${i < N - 1 ? `<button class="btn primary" id="g-next" data-act="c-g-next" ${ok ? "" : "disabled"}>Next stage</button>` : ""}</div>
        ${i < N - 1 && !ok ? `<div class="frow"><button class="link" data-act="c-g-skip">Skip this stage for now</button></div>` : ""}
      </article>`;
  }
  function renderLabDetail(L) {
    if (GD(L)) return renderGuided(L);
    return renderLabDetailOld(L);
  }
  function renderLabDetailOld(L) {
    const s = S(), e = ensureLab(L.id), f = e.f;
    const pre = L.prereq.map((id) => `<button class="mini ${s.status[id] || ""}" data-act="go" data-id="${id}" title="${esc(cBy(id).title)}">${id}</button>`).join("");
    const ac = L.acct.map((id) => `<button class="mini ${Model.acctScore(s, id) >= 0.8 ? "solved" : ""}" data-act="c-go" data-t="acct" data-id="${id}" title="${esc(acctBy(id).title)}">${id}</button>`).join("");
    const ar = L.arena.map((id) => `<button class="mini" data-act="c-go" data-t="arena" data-id="${id}">${id}</button>`).join("");
    const files = L.files.map((x) => `<details class="iv"><summary><code>${esc(x.name)}</code></summary><div class="frow">${copyBtn("file:" + L.id + ":" + x.name, "Copy file")}</div><pre class="code ro">${hl(LABFILES[x.key])}</pre></details>`).join("");
    const steps = L.steps.map((st, i) => `<li><button class="ckb ${e.ck[i] ? "on" : ""}" data-act="c-lab-ck" data-i="${i}" aria-pressed="${!!e.ck[i]}" aria-label="Step ${i + 1}: ${esc(st.t)}"><span class="ckm" aria-hidden="true">${e.ck[i] ? "✓" : ""}</span><span><b>${esc(st.t)}</b><span class="ckd">${inline(L.id !== "L5" && /^Set up/.test(st.t) ? (L.id === "L6" ? "Tap Run tests in the workbench. Then read BetPool.sol and note every place money enters or leaves." : "The files are already loaded in the workbench. Tap Run tests.") : st.d)}</span></span></button></li>`).join("");
    const field = (k, label, rows, ph, ex) => `<label class="label" for="lf-${k}">${label}</label>${ex ? `<button class="link" data-act="c-ex" data-key="${L.id}:${k}">${M.ex[L.id + ":" + k] ? "Hide example" : "Show an example"}</button>${M.ex[L.id + ":" + k] ? `<p class="exbox">${esc(ex)}</p>` : ""}` : ""}<textarea id="lf-${k}" class="fld" rows="${rows}" data-in="lab:${L.id}:${k}" placeholder="${esc(ph)}" spellcheck="false">${esc(f[k] || "")}</textarea>`;
    return `<div class="frow"><button class="btn small" data-act="c-lab-back">All projects</button></div>
      <h2>${esc(L.id)}. ${esc(L.title)}</h2>
      <div class="meta"><span class="tag">${esc(L.level)}</span><span class="tag">${esc(L.hours)} hours</span>${L.defi ? `<span class="tag sec-tag">DeFi</span>` : ""}${L.flags.map((x) => `<span class="tag f-tag">${esc(x)}</span>`).join("")}</div>
      <div class="concept"><span class="clabel">Target</span><p>${inline(L.target)}</p></div>
      <div class="concept"><span class="clabel">Why it matters for hiring</span><p>${inline(L.why)}</p></div>
      ${L.safety ? `<div class="real"><span class="rl">Safety</span>${inline(L.safety)}</div>` : ""}
      <h3 class="h3">Before you start</h3>
      <div class="pbl"><span class="rsub">Lessons:</span>${pre}</div>${ac ? `<div class="pbl"><span class="rsub">DeFi math:</span>${ac}</div>` : ""}${ar ? `<div class="pbl"><span class="rsub">Arena:</span>${ar}</div>` : ""}
      ${L.id === "L5" ? `<h3 class="h3">1. Setup</h3><ol class="steps">${LAB_SETUP.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>
      <h3 class="h3">2. The code</h3><p class="note">Fork tests need a live RPC connection, which the in-app runner does not have. This one is the only lab that needs a computer with Foundry. Copy the file into the same path in your project.</p>${files}
      <h3 class="h3">3. Run it</h3><pre class="code ro">${esc(L.command)}</pre><div class="frow">${copyBtn("cmd:" + L.id, "Copy command")}</div><p class="note">Expected: ${esc(L.expect)}</p>` :
      `<h3 class="h3">1. Workbench</h3><p class="note">The project is already loaded. Read the files, change them, and run the tests here. Nothing to install. Expected: ${esc(L.expect)}</p>${wbHtml(L)}
      <details class="iv"><summary>Using your own computer instead</summary><ol class="steps">${LAB_SETUP.map((x) => `<li>${inline(x)}</li>`).join("")}</ol><p class="note">Command: <code>${esc(L.command)}</code></p></details>`}
      <h3 class="h3">4. Work through the steps</h3><p class="note">Tick each step when you have done it. ${Model.labState(s, L).ckN} of ${L.steps.length} so far.</p><ul class="ckl">${steps}</ul>
      <h3 class="h3">5. Write it up</h3><p class="prompt">This is what a reviewer reads. Write it in your own words. The checks below are strict on purpose.</p>
      ${field("target", "Target and pinned version", 2, L.id === "L5" ? "Name of the incident or challenge, commit abc1234, block 20000000" : "Name of the project, commit abc1234 (from git rev-parse HEAD)")}
      <label class="label" for="lf-command">The command that runs it</label><textarea id="lf-command" class="fld" rows="2" data-in="lab:${L.id}:command" spellcheck="false" placeholder="${esc(L.command)}">${esc(f.command || "")}</textarea><div class="frow"><button class="link" data-act="c-lab-cmd">Use the suggested command</button></div>
      ${field("proves", "What the test establishes", 4, "Concrete and with numbers. At least 20 words.", L.proveEx)}
      ${field("stops", "Where the assumptions stop", 4, "What the test assumes and what it does not cover. At least 20 words.", L.stopEx)}
      ${L.defi ? field("rule", "The accounting rule it protects", 2, "An inequality, such as total owed <= pool balance", L.rule) : ""}
      <label class="label" for="lf-url">Public repo link</label><input id="lf-url" class="fld one" type="url" inputmode="url" data-in="lab:${L.id}:url" placeholder="https://github.com/you/your-repo" value="${esc(f.url || "")}" spellcheck="false" autocomplete="off">
      <div id="lab-live">${labLive(L)}</div>
      <details class="iv"><summary>Stretch goals</summary>${list2(L.stretch)}</details>
      <details class="iv"><summary>Interview questions this project prepares you for</summary>${list2(L.interview)}</details>`;
  }
  const list2 = (arr) => `<ul class="best">${arr.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`;

  /* ---------- DeFi math ---------- */
  function renderAcct() {
    if (M.acct && acctBy(M.acct)) return renderAcctDetail(acctBy(M.acct));
    const done = ACCT.filter((w) => Model.acctScore(S(), w.id) >= 0.8).length;
    const topics = [...new Set(ACCT.map((w) => w.topic))];
    return `<h2>DeFi math</h2>
      <p class="prompt">DeFi teams test whether you can do the accounting by hand. Work each example with real numbers, then see the test that protects the rule.</p>
      <details class="iv"><summary>How a walkthrough works</summary><ul class="best"><li><b>Rule and example.</b> A short rule, then a worked example with real numbers.</li><li><b>Your turn.</b> Calculate the answers yourself. Hints help, and the answer unlocks after two wrong tries.</li><li><b>Proof.</b> See the Foundry test and how the bug shows up in audits.</li><li><b>Order.</b> Do the math before the matching Lab project.</li></ul></details>
      <div class="score"><div><div class="sbig">${done}<small>/${ACCT.length}</small></div><div class="rsub">finished</div></div><div class="rsub">Round down unless a question says otherwise. Integer math is the point: in Solidity there are no decimals.</div></div>
      ${topics.map((t) => `<h3 class="h3">${esc(t)}</h3><div class="pbgrid">${ACCT.filter((w) => w.topic === t).map((w) => {
        const sc = Model.acctScore(S(), w.id), e = S().acct[w.id], n = e ? e.r.filter((x) => x === 1).length : 0;
        return `<article class="pb ${sc >= 0.8 ? "got" : ""}"><header><h3>${esc(w.id)}. ${esc(w.title)}</h3><span class="pbc">${esc(w.level)}</span></header><p>${esc(w.rule)}</p>${bar(sc)}<p class="note">${n} of ${w.q.length} correct</p><div class="frow"><button class="btn small primary" data-act="c-ac-open" data-id="${w.id}">${e ? "Continue" : "Start"}</button></div></article>`;
      }).join("")}</div>`).join("")}`;
  }
  function renderAcctDetail(w) {
    const s = S(), e = ensureAcct(w.id);
    const qs = w.q.map((q, i) => {
      const key = w.id + ":" + i, r = e.r[i], n = e.n[i];
      const msg = M.acctMsg[key], hint = M.acctHint[key];
      let body;
      if (r === 1) body = `<div class="outcome clean"><b>Correct: ${q.answer.toLocaleString()} ${esc(q.unit)}.</b> ${esc(q.explain)}</div>`;
      else if (r === 2) body = `<div class="outcome shaky"><b>Answer: ${q.answer.toLocaleString()} ${esc(q.unit)}.</b> ${esc(q.explain)}</div>`;
      else body = `<div class="acin"><input class="fld one num" inputmode="decimal" type="text" data-in="acct:${key}" id="ai-${key}" value="${esc(M.acctIn[key] || "")}" placeholder="Your answer (${esc(q.unit)})" autocomplete="off" aria-label="Answer to question ${i + 1}">
          <button class="btn small primary" data-act="c-ac-check" data-i="${i}">Check</button><button class="btn small hint" data-act="c-ac-hint" data-i="${i}">Hint</button><button class="btn small reveal" data-act="c-ac-reveal" data-i="${i}" ${n >= 2 ? "" : "disabled"} title="${n >= 2 ? "" : "Unlocks after two wrong answers"}">Show answer</button></div>
          ${hint ? `<div class="hints"><ul class="hints"><li><span class="hn">Hint</span>${inline(q.hint)}</li></ul></div>` : ""}${msg ? `<p class="note bad">${esc(msg)}</p>` : ""}`;
      return `<li><p class="qask"><b>${i + 1}.</b> ${inline(q.ask)}</p>${body}</li>`;
    }).join("");
    const sc = Model.acctScore(s, w.id);
    const rel = w.lessons.map((id) => `<button class="mini ${s.status[id] || ""}" data-act="go" data-id="${id}" title="${esc(cBy(id).title)}">${id}</button>`).join("");
    const done = e.r.every((x) => x);
    return `<div class="frow"><button class="btn small" data-act="c-ac-back">All walkthroughs</button></div>
      <h2>${esc(w.id)}. ${esc(w.title)}</h2><div class="meta"><span class="tag">${esc(w.level)}</span><span class="tag sec-tag">${esc(w.topic)}</span></div>
      <div class="concept"><span class="clabel">The rule</span><p>${inline(w.rule)}</p></div>
      <div class="concept"><span class="clabel">Why auditors care</span><p>${inline(w.why)}</p></div>
      <h3 class="h3">Setup</h3><table class="kt setup">${w.setup.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("")}</table>
      <h3 class="h3">Worked through</h3><ol class="steps">${w.steps.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>
      <h3 class="h3">Your turn</h3><p class="note">Use a calculator if you like. Check, ask for a hint, and the answer unlocks after two wrong tries. ${Math.round(sc * 100)}% so far.</p><ol class="acq">${qs}</ol>
      ${done ? `<div class="frow"><button class="btn small" data-act="c-ac-reset" data-id="${w.id}">Do it again</button></div>` : ""}
      <h3 class="h3">Prove it in Foundry</h3><pre class="code ro">${hl(w.test)}</pre><div class="frow">${copyBtn("t:" + w.id, "Copy test")}</div>
      <h3 class="h3">How this shows up in audits</h3>${list2(w.bugs)}
      <h3 class="h3">Practice it elsewhere</h3><div class="pbl"><span class="rsub">Lessons:</span>${rel}</div>
      <div class="pbl"><span class="rsub">Lab:</span><button class="mini" data-act="c-go" data-t="lab" data-id="${w.lab}">${w.lab}</button>${w.arena.length ? `<span class="rsub">Arena:</span>${w.arena.map((id) => `<button class="mini" data-act="c-go" data-t="arena" data-id="${id}">${id}</button>`).join("")}` : ""}<span class="rsub">Classes:</span>${w.classes.map((c) => `<button class="mini" data-act="tab" data-v="playbook">${esc(c)}</button>`).join("")}</div>`;
  }

  /* ---------- Reports ---------- */
  function codeView(f) {
    const d = DRILLS.find((x) => x.id === f.drill);
    const a = Math.max(1, f.from - 2), b = Math.min(d.lines.length, f.to + 2);
    let out = "";
    for (let i = a; i <= b; i++) out += `<div class="ln ro ${i >= f.from && i <= f.to ? "focus" : ""}"><span class="no">${i}</span><span class="src">${hl(d.lines[i - 1])}</span></div>`;
    return `<div class="lines drill">${out}</div>`;
  }
  function renderReports() {
    if (M.fnd && fndBy(M.fnd)) return renderFindingDetail(fndBy(M.fnd));
    const s = S();
    const done = FINDINGS.filter((f) => Model.fndScore(s, f.id) >= 0.7).length;
    return `<h2>Write-ups</h2>
      <p class="prompt">Auditors are paid for reports, and engineers are judged on how clearly they explain a bug. Write the finding the way a contest report would, then compare with a model write-up.</p>
      <div class="score"><div><div class="sbig">${done}<small>/${FINDINGS.length}</small></div><div class="rsub">at 70 or better</div></div><div class="rsub">Two write-ups at 70 or better lifts the Write-ups gate on your readiness. The check reads for specific ideas, so also compare with the model afterwards.</div></div>
      <details class="iv" ${done ? "" : "open"}><summary>The anatomy of a good finding</summary><ul class="best">
        <li><b>Title:</b> what is wrong, where, and the consequence in one line. "Anyone can call setOwner() and take ownership" beats "Access control issue".</li>
        <li><b>Severity:</b> impact times likelihood. High means funds are lost or locked and it is easy. Medium means real harm with conditions. Low means minor harm or very hard to trigger.</li>
        <li><b>Impact:</b> who loses what, with a number if you can.</li>
        <li><b>Likelihood:</b> who can do it, what it costs them, and what must be true first.</li>
        <li><b>Root cause:</b> the exact function and line, and why the code is wrong.</li>
        <li><b>Proof of concept:</b> numbered steps someone can follow, or a test that fails.</li>
        <li><b>Recommendation:</b> a concrete change, not "be careful".</li></ul></details>
      <div class="pbgrid">${FINDINGS.map((f) => {
        const e = s.fnd[f.id], d = DRILLS.find((x) => x.id === f.drill);
        return `<article class="pb ${e && e.best >= 70 ? "got" : ""}"><header><h3>${esc(f.id)}. ${esc(d.title)}</h3><span class="pbc">${esc(f.level)}</span></header><p>${esc(f.brief)}</p><p class="note">${e && e.runs ? `Best ${e.best} · ${plural(e.runs, "attempt")}` : e && Object.keys(e.draft || {}).length ? "Draft saved" : "Not tried yet."}</p><div class="frow"><button class="btn small primary" data-act="c-fd-open" data-id="${f.id}">${e && e.runs ? "Open" : "Start"}</button></div></article>`;
      }).join("")}</div>`;
  }
  function renderFindingDetail(f) {
    const e = ensureFnd(f.id), d = e.draft || {}, res = M.fres[f.id];
    const wc = (k) => Model.words(d[k]);
    const area = (k, label, rows, ph) => `<label class="label" for="fd-${k}">${label} <span class="wc" id="wc-${k}">${wc(k)} words</span></label><textarea id="fd-${k}" class="fld" rows="${rows}" data-in="fnd:${f.id}:${k}" placeholder="${esc(ph)}" spellcheck="true">${esc(d[k] || "")}</textarea>`;
    const sevBtn = (v, n) => `<button class="segb ${d.sev === v ? "on" : ""}" data-act="c-fd-sev" data-v="${v}">${n}</button>`;
    let result = "";
    if (res) {
      result = `<div class="score"><div><div class="sbig">${res.score}<small>/100</small></div><div class="rsub">${res.pass ? "Strong" : "Needs work"}</div></div><div class="rsub">${res.pass ? "This counts toward your Write-ups gate." : "Aim for 70 or more. Fix the notes below and submit again."} Best so far: ${e.best}.</div></div>
        <ul class="gl">${res.items.map((x) => `<li><div class="gl-h"><b>${esc(x.label)}</b><span class="rsub">${x.pts} of ${x.max}</span></div>${bar(x.pts / x.max, x.pts / x.max >= 0.8 ? "ok" : x.pts / x.max >= 0.4 ? "mid" : "low")}${x.notes.map((n) => `<div class="rsub">${esc(n)}</div>`).join("")}</li>`).join("")}</ul>
        <h3 class="h3">A strong write-up, to compare</h3>${modelBlock(f)}`;
    }
    return `<div class="frow"><button class="btn small" data-act="c-fd-back">All write-ups</button></div>
      <h2>${esc(f.id)}. ${esc(DRILLS.find((x) => x.id === f.drill).title)}</h2><div class="meta"><span class="tag">${esc(f.level)}</span></div>
      <p class="prompt">${esc(f.brief)}</p>${codeView(f)}<p class="note">The highlighted lines are the code in question.</p>
      <div class="seg-row"><span class="label">Severity</span><div class="seg" role="group" aria-label="Severity">${sevBtn("H", "High")}${sevBtn("M", "Medium")}${sevBtn("L", "Low")}</div></div>
      <label class="label" for="fd-title">Title <span class="wc" id="wc-title">${wc("title")} words</span></label><input id="fd-title" class="fld one" data-in="fnd:${f.id}:title" value="${esc(d.title || "")}" placeholder="What is wrong, where, and the consequence" autocomplete="off">
      ${area("impact", "Impact", 3, "Who loses what? Use numbers if you can.")}
      ${area("likely", "Likelihood", 2, "Who can do it, what does it cost, what must be true?")}
      ${area("root", "Root cause", 3, "Which function and line, and why is the code wrong?")}
      ${area("poc", "Proof of concept", 5, "1. First step\n2. Second step\n3. Result")}
      ${area("fix", "Recommendation", 3, "The concrete change you would make.")}
      <div class="actions"><button class="btn primary" data-act="c-fd-submit">Check my write-up</button><button class="btn" data-act="c-fd-copy">${M.copied === "fd:" + f.id ? "Copied" : "Copy as markdown"}</button><button class="btn" data-act="c-fd-clear">Clear</button></div>
      ${M.savedMsg ? `<p class="note bad">${esc(M.savedMsg)}</p>` : ""}${result}`;
  }
  function modelBlock(f) {
    const m = f.model, sevName = { H: "High", M: "Medium", L: "Low" }[f.sev];
    return `<div class="modelf"><p><b>${esc(m.title)}</b></p><p><span class="sev sev-${f.sev}">${sevName}</span></p>
      <p><b>Impact.</b> ${esc(m.impact)}</p><p><b>Likelihood.</b> ${esc(m.likely)}</p><p><b>Root cause.</b> ${esc(m.root)}</p>
      <p><b>Proof of concept.</b></p><pre class="code ro">${esc(m.poc)}</pre><p><b>Recommendation.</b> ${esc(m.fix)}</p></div>`;
  }

  /* ---------- Job match ---------- */
  function jobAnalysis(text) {
    const s = S();
    const fit = Model.jobFit(s, text);
    if (!fit.total) return `<p class="note">No known skills found yet. Paste the full requirements and responsibilities sections.</p>`;
    const rows = fit.trained.map((x) => `<li><div class="jr-h"><b>${esc(x.sk.label)}</b><span class="tag ${x.p.tier === "required" ? "sec-tag" : ""}">${x.p.tier === "required" ? "Required" : "Nice to have"}</span><span class="rsub">asked ${plural(x.p.count, "time")}</span></div>
      ${bar(x.m, x.m >= 0.75 ? "ok" : x.m >= 0.4 ? "mid" : "low")}<div class="jr-f"><span class="rsub">${pct(x.m)}% strength</span>${x.next ? goBtn(x.next.t, x.next.id, x.next.review ? "Review" : "Train it") : ""}</div></li>`).join("");
    const outs = fit.outside.map((x) => `<li><div class="jr-h"><b>${esc(x.sk.label)}</b><span class="tag ${x.p.tier === "required" ? "sec-tag" : ""}">${x.p.tier === "required" ? "Required" : "Nice to have"}</span></div><div class="rsub">${esc(x.sk.out)}</div></li>`).join("");
    const reqMiss = fit.trained.filter((x) => x.p.tier === "required" && x.m < 0.5).length;
    return `<div class="score"><div><div class="sbig">${fit.fit === null ? "-" : pct(fit.fit)}<small>%</small></div><div class="rsub">fit</div></div>
      <div class="rsub">How well you cover what this listing asks for and the dojo can train, weighted so required skills count double. ${plural(fit.trained.length, "skill")} recognized in the dojo, ${plural(fit.outside.length, "skill")} outside it. ${reqMiss ? `<b>${plural(reqMiss, "required skill")}</b> below 50%.` : ""}</div></div>
      <h3 class="h3">Skills the dojo trains, biggest gaps first</h3><ul class="jobl">${rows || "<li class='rsub'>None found.</li>"}</ul>
      ${outs ? `<h3 class="h3">Asked for, but outside the dojo</h3><ul class="jobl">${outs}</ul>` : ""}
      <p class="note">Always check the employer's original listing before you apply. Openings and requirements change.</p>`;
  }
  function renderJobs() {
    const s = S();
    const sel = s.jobs.find((j) => j.id === M.job);
    const text = M.jobText !== "" ? M.jobText : sel ? sel.text : "";
    const saved = s.jobs.map((j) => { const ft = Model.jobFit(s, j.text); return `<li class="${j.id === M.job ? "on" : ""}"><div class="nl-main"><b>${esc(j.name)}</b><div class="rsub">${ft.fit === null ? "no skills found" : pct(ft.fit) + "% fit"} · ${plural(ft.trained.length + ft.outside.length, "skill")} found</div></div><button class="btn small" data-act="c-job-open" data-id="${j.id}">Open</button><button class="btn small" data-act="c-job-del" data-id="${j.id}" aria-label="Delete ${esc(j.name)}">Delete</button></li>`; }).join("");
    return `<h2>Job match</h2>
      <p class="prompt">Paste a real job listing to see which of its skills you have, and which lesson, lab or drill closes each gap. Saved listings feed the Focus list on your Readiness page.</p>
      <div class="frow">${JOB_SAMPLES.map((x) => `<button class="btn small" data-act="c-job-sample" data-id="${x.id}">${esc(x.name.replace("Sample: ", ""))}</button>`).join("")}</div>
      <label class="label" for="job-name">Name (company and role)</label><input id="job-name" class="fld one" data-in="job:name" value="${esc(M.jobName)}" placeholder="Example: Acme Labs, Solidity engineer" autocomplete="off">
      <label class="label" for="job-text">Listing text</label><textarea id="job-text" class="fld" rows="8" data-in="job:text" placeholder="Paste the full listing here" spellcheck="false">${esc(text)}</textarea>
      <div class="actions"><button class="btn primary" data-act="c-job-analyze">Analyze</button><button class="btn" data-act="c-job-save" ${s.jobs.length >= 6 ? "disabled" : ""}>Save to track</button><button class="btn" data-act="c-job-clear">Clear</button></div>
      ${M.savedMsg ? `<p class="note ${/limit|name|paste/i.test(M.savedMsg) ? "bad" : ""}">${esc(M.savedMsg)}</p>` : ""}
      ${s.jobs.length ? `<h3 class="h3">Saved listings (${s.jobs.length} of 6)</h3><ul class="nextl savedj">${saved}</ul>` : ""}
      <div id="job-out">${text.trim() ? jobAnalysis(text) : ""}</div>`;
  }

  /* ---------- main render ---------- */
  function render(el) {
    const s = S();
    const tabs = SUBS.map((x) => `<button class="subtab ${s.csub === x[0] ? "on" : ""}" data-act="c-sub" data-v="${x[0]}" role="tab" aria-selected="${s.csub === x[0]}">${x[1]}</button>`).join("");
    let body = "";
    if (s.csub === "lab") body = renderLab();
    else if (s.csub === "acct") body = renderAcct();
    else if (s.csub === "reports") body = renderReports();
    else if (s.csub === "jobs") body = renderJobs();
    else body = renderReady();
    el.innerHTML = `<div class="subtabs" role="tablist">${tabs}</div><div class="csub">${s.csub === "ready" ? `<h2>Job readiness</h2>` : ""}${body}</div>`;
  }

  /* ---------- actions ---------- */
  function act(a, el) {
    const s = S();
    M.savedMsg = a === "c-job-save" || a === "c-job-analyze" || a === "c-fd-submit" ? "" : M.savedMsg;
    if (a === "c-sub") { s.csub = el.dataset.v; M.savedMsg = ""; window.scrollTo({ top: 0 }); }
    else if (a === "c-role") { s.role = el.dataset.id; }
    else if (a === "c-mpd") { s.mpd = +el.dataset.n; }
    else if (a === "c-dpw") { s.dpw = +el.dataset.n; }
    else if (a === "c-plan") { M.plan = !M.plan; }
    else if (a === "c-gate") { const g = ready().r.gates.find((x) => x.id === el.dataset.id); if (g) { gateGo(g); window.scrollTo({ top: 0 }); } }
    else if (a === "c-go") { const t = el.dataset.t, id = el.dataset.id; if (t === "tab") { s.view = id === "lab" || id === "reports" ? "career" : id; if (id === "lab" || id === "reports") { s.csub = id; M[id === "lab" ? "lab" : "fnd"] = null; } } else go(t, id); window.scrollTo({ top: 0 }); }
    else if (a === "c-copy") {
      const key = el.dataset.key; let text = "";
      if (key.startsWith("readme:")) { const L = labBy(key.slice(7)); text = Model.labReadme(L, ensureLab(L.id).f); }
      else if (key.startsWith("pf:")) { const [, id, ...rest] = key.split(":"); text = wbFiles(labBy(id))[rest.join(":")]; }
      else if (key.startsWith("bundle:")) text = wbBundle(labBy(key.slice(7)));
      else if (key.startsWith("file:")) { const [, id, name] = key.split(":"); const L = labBy(id); text = LABFILES[L.files.find((x) => x.name === name).key]; }
      else if (key.startsWith("cmd:")) text = labBy(key.slice(4)).command;
      else if (key.startsWith("t:")) text = acctBy(key.slice(2)).test;
      copyText(text, key); return "noRender";
    }
    /* lab */
    else if (a === "c-lab-open") { M.lab = el.dataset.id; ensureLab(M.lab); delete M.gs[M.lab]; M.wbr[M.lab] = null; window.scrollTo({ top: 0 }); }
    else if (a === "c-g-go") { goStage(labBy(M.lab), +el.dataset.i); }
    else if (a === "c-g-next") { const L = labBy(M.lab); goStage(L, Math.min(GD(L).stages.length - 1, stageIdx(L) + 1)); }
    else if (a === "c-g-skip") { const L = labBy(M.lab); goStage(L, Math.min(GD(L).stages.length - 1, stageIdx(L) + 1)); }
    else if (a === "c-g-back") { const L = labBy(M.lab); goStage(L, Math.max(0, stageIdx(L) - 1)); }
    else if (a === "c-g-done") { const L = labBy(M.lab); setCk(L, stageIdx(L)); }
    else if (a === "c-g-look") { const L = labBy(M.lab), i = stageIdx(L), st = GD(L).stages[i]; M.look[L.id + ":" + i + ":" + el.dataset.j] = true; if (st.look.every((_, j) => M.look[L.id + ":" + i + ":" + j])) setCk(L, i); }
    else if (a === "c-g-ex") { const L = labBy(M.lab), k = L.id + ":" + el.dataset.i; M.noteEx[k] = !M.noteEx[k]; }
    else if (a === "c-g-hint") { const L = labBy(M.lab), k = L.id + ":" + stageIdx(L); M.bh[k] = (M.bh[k] || 0) + 1; }
    else if (a === "c-g-start" || a === "c-g-answer") {
      const L = labBy(M.lab), st = GD(L).stages[stageIdx(L)], ed = st.edit, files = wbFiles(L);
      if (!(ed.file in files)) return;
      let t = files[ed.file];
      if (a === "c-g-answer" && t.includes(ed.start)) t = t.replace(ed.start, () => ed.answer);
      else if (!t.includes(ed.start) && !t.includes(ed.answer) && t.includes(ed.find)) t = t.replace(ed.find, () => ed.find + (a === "c-g-answer" ? ed.answer : ed.start));
      files[ed.file] = t; storeFiles(L, files); M.wbf[L.id] = ed.file; M.wbr[L.id] = null; api.touch();
    }
    else if (a === "c-lb-check") { lbCheck(labBy(M.lab)); return "noRender"; }
    else if (a === "c-lb-hint") { const L = labBy(M.lab), k = L.id + ":" + lbState(L).n, b = LB.blocks(L)[lbState(L).n]; M.lbh[k] = Math.min((M.lbh[k] || 0) + 1, b.lines.length + 1); }
    else if (a === "c-lb-fill") { lbCommit(labBy(M.lab), "fill"); window.scrollTo({ top: 0 }); }
    else if (a === "c-g-exp") { expRun(labBy(M.lab), +el.dataset.j); return "noRender"; }
    else if (a === "c-g-undo") { restoreSnap(labBy(M.lab)); api.touch(); }
    else if (a === "c-wb-file") { M.wbf[M.lab] = el.dataset.f; }
    else if (a === "c-wb-run") { wbRun(labBy(M.lab)); return "noRender"; }
    else if (a === "c-wb-reset") { const L = labBy(M.lab), n = M.wbf[M.lab]; if (s.lw && s.lw[L.id]) { delete s.lw[L.id][n]; api.touch(); } }
    else if (a === "c-wb-resetall") { delete s.lw[M.lab]; M.wbr[M.lab] = null; api.touch(); }
    else if (a === "c-wb-del") { const L = labBy(M.lab); if (s.lw && s.lw[L.id]) { delete s.lw[L.id][el.dataset.f]; M.wbf[L.id] = ""; api.touch(); } }
    else if (a === "c-wb-add") {
      const L = labBy(M.lab), inp = document.getElementById("wb-new"), n = (inp && inp.value.trim()) || "";
      if (/^(src|test)\/[\w.\-\/]{1,50}\.sol$/.test(n) && !n.includes("..")) { s.lw = s.lw || {}; (s.lw[L.id] = s.lw[L.id] || {})[n] = n.startsWith("test/") ? "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\n\nimport {Test} from \"forge-std/Test.sol\";\n\n" : "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\n\n"; M.wbf[L.id] = n; api.touch(); }
    }
    else if (a === "c-lab-back") { M.lab = null; window.scrollTo({ top: 0 }); }
    else if (a === "c-lab-ck") { const e = ensureLab(M.lab), i = +el.dataset.i; e.ck[i] = !e.ck[i]; api.touch(); }
    else if (a === "c-lab-cmd") { const L = labBy(M.lab); ensureLab(M.lab).f.command = L.command; }
    else if (a === "c-ex") { M.ex[el.dataset.key] = !M.ex[el.dataset.key]; }
    /* acct */
    else if (a === "c-ac-open") { M.acct = el.dataset.id; ensureAcct(M.acct); window.scrollTo({ top: 0 }); }
    else if (a === "c-ac-back") { M.acct = null; window.scrollTo({ top: 0 }); }
    else if (a === "c-ac-hint") { M.acctHint[M.acct + ":" + el.dataset.i] = true; }
    else if (a === "c-ac-check") {
      const w = acctBy(M.acct), i = +el.dataset.i, e = ensureAcct(w.id), key = w.id + ":" + i;
      const inp = document.getElementById("ai-" + key); if (inp) M.acctIn[key] = inp.value;
      const v = M.acctIn[key];
      if (Model.parseNum(v) === null) { M.acctMsg[key] = "Type a number."; }
      else if (Model.acctCorrect(w.q[i], v)) { e.r[i] = 1; delete M.acctMsg[key]; api.touch(); }
      else { e.n[i]++; M.acctMsg[key] = e.n[i] >= 2 ? "Not quite. You can ask for the hint, or show the answer." : "Not quite. Check the formula and the rounding, then try again."; }
    }
    else if (a === "c-ac-reveal") { const w = acctBy(M.acct), i = +el.dataset.i, e = ensureAcct(w.id); if (e.n[i] >= 2 && !e.r[i]) { e.r[i] = 2; api.touch(); } }
    else if (a === "c-ac-reset") { const w = acctBy(el.dataset.id), e = ensureAcct(w.id); e.r = w.q.map(() => 0); e.n = w.q.map(() => 0); w.q.forEach((_, i) => { delete M.acctIn[w.id + ":" + i]; delete M.acctMsg[w.id + ":" + i]; delete M.acctHint[w.id + ":" + i]; }); }
    /* findings */
    else if (a === "c-fd-open") { M.fnd = el.dataset.id; ensureFnd(M.fnd); window.scrollTo({ top: 0 }); }
    else if (a === "c-fd-back") { M.fnd = null; window.scrollTo({ top: 0 }); }
    else if (a === "c-fd-sev") { ensureFnd(M.fnd).draft.sev = el.dataset.v; }
    else if (a === "c-fd-clear") { const e = ensureFnd(M.fnd); e.draft = {}; delete M.fres[M.fnd]; }
    else if (a === "c-fd-copy") { const f = fndBy(M.fnd); copyText(Model.findingMarkdown(f, ensureFnd(f.id).draft), "fd:" + f.id); return "noRender"; }
    else if (a === "c-fd-submit") {
      const f = fndBy(M.fnd), e = ensureFnd(f.id);
      const d = e.draft || {};
      if (!d.sev || Model.words(d.root) + Model.words(d.impact) + Model.words(d.poc) < 8) { M.savedMsg = "Write something in each section and choose a severity first."; return; }
      const res = Model.gradeFinding(f, d);
      M.fres[f.id] = res; e.runs++; e.best = Math.max(e.best, res.score); e.last = res.score;
      api.touch(); window.scrollTo({ top: document.getElementById("career") ? document.getElementById("career").offsetTop + 700 : 0 });
    }
    /* jobs */
    else if (a === "c-job-sample") { const x = JOB_SAMPLES.find((j) => j.id === el.dataset.id); M.jobText = x.text; M.jobName = x.name; M.job = null; }
    else if (a === "c-job-analyze") { const t = document.getElementById("job-text"); if (t) M.jobText = t.value; if (!M.jobText.trim()) M.savedMsg = "Paste a listing first."; }
    else if (a === "c-job-clear") { M.jobText = ""; M.jobName = ""; M.job = null; const t = document.getElementById("job-text"); if (t) t.value = ""; }
    else if (a === "c-job-save") {
      const t = document.getElementById("job-text"), n = document.getElementById("job-name");
      if (t) M.jobText = t.value; if (n) M.jobName = n.value;
      if (!M.jobText.trim()) { M.savedMsg = "Paste a listing first."; return; }
      if (!M.jobName.trim()) { M.savedMsg = "Give it a name so you can find it later."; return; }
      if (s.jobs.length >= 6) { M.savedMsg = "You have reached the limit of 6 saved listings. Delete one first."; return; }
      const j = { id: "j" + Date.now().toString(36), name: M.jobName.trim().slice(0, 60), text: M.jobText.slice(0, 6000) };
      s.jobs.push(j); M.job = j.id; M.jobText = ""; M.jobName = j.name; M.savedMsg = "Saved. Its gaps now appear in your Focus list.";
    }
    else if (a === "c-job-open") { const j = s.jobs.find((x) => x.id === el.dataset.id); if (j) { M.job = j.id; M.jobText = ""; M.jobName = j.name; window.scrollTo({ top: 0 }); } }
    else if (a === "c-job-del") { s.jobs = s.jobs.filter((x) => x.id !== el.dataset.id); if (M.job === el.dataset.id) { M.job = null; M.jobText = ""; M.jobName = ""; } }
  }

  /* typing: store without re-rendering so focus is kept */
  function input(el) {
    const s = S();
    if (el.dataset.wb) {
      const L = labBy(el.dataset.wb), n = M.wbf[L.id] || L.files[0].name;
      s.lw = s.lw || {}; (s.lw[L.id] = s.lw[L.id] || {})[n] = el.value.slice(0, 30000);
      api.saveSoon(); return true;
    }
    if (el.dataset.lb) { const ls = lbState(labBy(el.dataset.lb)); ls.d = el.value.slice(0, 6000); api.saveSoon(); return true; }
    if (el.dataset.gn) {
      const [id, ix] = el.dataset.gn.split(":"), L = labBy(id), i = +ix, st = GD(L).stages[i], e = ensureLab(id);
      e.n[i] = el.value.slice(0, 800);
      const n = words(el.value); if (n >= st.min) setCk(L, i);
      const wc = document.getElementById("gn-wc"); if (wc) wc.textContent = n + " of " + st.min + " words";
      const nx = document.getElementById("g-next"); if (nx) nx.disabled = !e.ck[i];
      api.saveSoon(); return true;
    }
    const spec = el.dataset.in; if (!spec) return false;
    const p = spec.split(":");
    if (p[0] === "lab") {
      const e = ensureLab(p[1]); e.f[p[2]] = el.value.slice(0, p[2] === "proves" || p[2] === "stops" ? 1200 : 300);
      const live = document.getElementById("lab-live"); if (live) live.innerHTML = labLive(labBy(p[1]));
      const ul = document.getElementById("url-live"); if (ul) ul.textContent = Model.labState(s, labBy(p[1])).url ? "Link looks right." : "Paste the full address starting with https://github.com/.";
      if (GD(labBy(p[1]))) { const L2 = labBy(p[1]); const ix = stageIdx(L2); stageDone(L2, ix); const nx = document.getElementById("g-next"); if (nx) nx.disabled = !ensureLab(p[1]).ck[ix]; }
    } else if (p[0] === "fnd") {
      const e = ensureFnd(p[1]); e.draft[p[2]] = el.value.slice(0, 1800);
      const wc = document.getElementById("wc-" + p[2]); if (wc) wc.textContent = Model.words(el.value) + " words";
    } else if (p[0] === "acct") { M.acctIn[p[1] + ":" + p[2]] = el.value; }
    else if (p[0] === "job") { if (p[1] === "text") M.jobText = el.value.slice(0, 6000); else M.jobName = el.value.slice(0, 60); if (M.jobText === "" && M.job) M.jobText = el.value; }
    api.saveSoon();
    return true;
  }

  /* ---------- pieces used by app.js ---------- */
  function todayCard() {
    const s = S(), r = Model.readiness(s, s.role);
    const ns = r.final < Model.TARGET ? Model.nextSteps(s, s.role, 1).steps[0] : null;
    return `<div class="tcard rdy"><div class="th">Job readiness · ${esc(r.role.name)}</div>
      <div class="rtop compact"><div><div class="rbig sm">${r.final.toFixed(0)}<small>/100</small></div><div class="rlevel">${esc(r.level)}</div></div></div>
      <div class="rbar slim"><i class="raw" style="width:${r.raw}%"></i><i class="fin" style="width:${r.final}%"></i></div>
      ${r.capBy.length ? `<p class="rsub">Held back by: ${r.capBy.map((g) => esc(g.label)).join(", ")}</p>` : ""}
      ${ns ? `<p class="rsub">Best next move: <b>${esc(ns.label)}</b> (+${Math.max(ns.gain, ns.rawGain).toFixed(1)})</p>` : ""}
      <div class="frow"><button class="btn small primary" data-act="c-go" data-t="ready" data-id="">See the full picture</button></div></div>`;
  }
  function recordHistory() {
    const s = S(), d = Model.dayNum(), sc = Math.round(Model.readiness(s, s.role).final);
    const last = s.hist[s.hist.length - 1];
    if (!last || last[0] !== d) { s.hist.push([d, sc]); if (s.hist.length > 120) s.hist = s.hist.slice(-120); }
    else if (last[1] !== sc) last[1] = sc;
  }
  function roadmapHtml() {
    const s = S();
    const shipped = LAB.filter((l) => Model.labState(s, l).shipped).length, ad = ACCT.filter((w) => Model.acctScore(s, w.id) >= 0.8).length, fd = FINDINGS.filter((f) => Model.fndScore(s, f.id) >= 0.7).length;
    return `<section class="rm"><h3>Career hub</h3><p class="note">The proof side of the roadmap: shipped projects, DeFi accounting, write-ups, and a readiness score for the roles you want.</p>
      <ul class="rm-list"><li><div class="sk">Portfolio Lab: ${shipped} of ${LAB.length} shipped</div><div class="pbl">${LAB.map((l) => `<button class="mini ${Model.labState(s, l).shipped ? "solved" : ""}" data-act="c-go" data-t="lab" data-id="${l.id}" title="${esc(l.title)}">${l.id}</button>`).join("")}</div></li>
      <li><div class="sk">DeFi math: ${ad} of ${ACCT.length} finished</div><div class="pbl">${ACCT.map((w) => `<button class="mini ${Model.acctScore(s, w.id) >= 0.8 ? "solved" : ""}" data-act="c-go" data-t="acct" data-id="${w.id}" title="${esc(w.title)}">${w.id}</button>`).join("")}</div></li>
      <li><div class="sk">Write-ups: ${fd} of ${FINDINGS.length} at 70 or better</div><div class="pbl">${FINDINGS.map((f) => `<button class="mini ${Model.fndScore(s, f.id) >= 0.7 ? "solved" : ""}" data-act="c-go" data-t="find" data-id="${f.id}">${f.id}</button>`).join("")}</div></li></ul>
      <div class="frow"><button class="btn small primary" data-act="c-go" data-t="ready" data-id="">Open job readiness</button></div></section>`;
  }
  function classLinks(name) {
    const out = [];
    LAB.forEach((l) => { if ((LABCLS[l.id] || []).includes(name)) out.push(`<button class="mini lk" data-act="c-go" data-t="lab" data-id="${l.id}" title="${esc(l.title)}">Lab ${l.id}</button>`); });
    ACCT.forEach((w) => { if (w.classes.includes(name)) out.push(`<button class="mini lk" data-act="c-go" data-t="acct" data-id="${w.id}" title="${esc(w.title)}">Math ${w.id}</button>`); });
    FINDINGS.forEach((f) => { const d = DRILLS.find((x) => x.id === f.drill), b = d.bugs.find((x) => x.n === f.bug); if (b && b.cls === name) out.push(`<button class="mini lk" data-act="c-go" data-t="find" data-id="${f.id}" title="Write this one up">Report ${f.id}</button>`); });
    return out.length ? `<div class="pbl"><span class="rsub">Go deeper:</span>${out.join("")}</div>` : "";
  }
  function writeupBtn(drillId, bugN) {
    const f = FINDINGS.find((x) => x.drill === drillId && x.bug === bugN);
    return f ? `<button class="btn small" data-act="c-go" data-t="find" data-id="${f.id}">Write this up (${f.id})</button>` : "";
  }

  return { render, act, input, todayCard, recordHistory, roadmapHtml, classLinks, writeupBtn, go, M };
}
