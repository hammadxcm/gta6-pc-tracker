/* Porting Race public site. Renders data/live.json (rebuilt every 15 min by GitHub Actions). */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf = n => n == null ? "–" : Number(n).toLocaleString("en-US");
const pad = n => String(n).padStart(2, "0");
const CFG = window.SITE_CONFIG || {};
function ago(iso){
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago"; return Math.floor(s / 86400) + " d ago";
}
const initials = r => (r.name || "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
const avatar = (r, cls = "av") => r.avatar
  ? `<img class="${cls}" src="${esc(r.avatar.replace(/size=\d+/, "size=160"))}" alt="${esc(r.name)} avatar" width="48" height="48" loading="lazy" decoding="async" data-ini="${esc(initials(r))}" onerror="this.outerHTML='<span class=&quot;${cls} ini&quot;>'+this.dataset.ini+'</span>'">`
  : `<span class="${cls} ini" role="img" aria-label="${esc(r.name)}">${esc(initials(r))}</span>`;

let D = null;

/* ---------- elapsed counter (real time, ticks on the second) ---------- */
function clock(){
  if (!D) return;
  const start = Date.parse(D.counter.start), diff = Math.max(0, Date.now() - start);
  const parts = [[Math.floor(diff / 864e5), "days"], [Math.floor(diff % 864e5 / 36e5), "hours"], [Math.floor(diff % 36e5 / 6e4), "min"], [Math.floor(diff % 6e4 / 1e3), "sec"]];
  $("#clk").innerHTML = parts.map(([v, l]) => `<div class="cu"><b>${pad(v)}</b><small>${l}</small></div>`).join("");
}
(function align(){ clock(); setTimeout(align, 1000 - (Date.now() % 1000) + 5); })();

/* ---------- renderers ---------- */
function renderHero(){
  const pw = D.portwatch, L = pw.leader, H = pw.headline || L;
  $("#lead-score").textContent = H ? H.score : "–";
  $("#lead-line").innerHTML = !H ? "" : H.private
    ? `Furthest <b>${esc(H.name)}</b> (private build) · ${esc(H.stage)} · top public <b>${esc(L.name)}</b> ${L.score} · top-3 average <b>${pw.top3}</b>`
    : `Leader <b>${esc(L.name)}</b> · ${esc(L.stage)} · top-3 average <b>${pw.top3}</b> · community-tested by <b>${nf(pw.lab?.testers || 0)}</b> testers`;
  $("#clk-lbl").textContent = D.counter.label || "Since the executable dropped";
  $("#clk-note").textContent = `Counting from ${new Date(D.counter.start).toUTCString().replace(":00 GMT", " UTC")}`;
}

const STAGES = ["Groundwork", "Exe runs", "First frame", "Main menu", "In the world", "Playable", "Complete"];
let FLT = "all", SRT = "score";
function renderRace(){
  const pw = D.portwatch, L = pw.leader, ms = pw.milestones || [];
  $("#ladder").innerHTML = `<div class="marks" id="marks"><svg class="leaders" aria-hidden="true"></svg>${pw.ranked.slice(0, 6).map(r => `<div class="mk ${r.rank === 1 ? "lead" : ""}" data-l="${r.score}" title="${esc(r.name)} · ${r.score}"><span class="mk-r">${r.rank}</span>${avatar(r)}<span class="mk-n">${esc(r.name.length > 12 ? r.name.slice(0, 11) + "…" : r.name)}</span></div>`).join("")}</div>
    <div class="rail"><div class="fill" data-w="${L ? L.score : 0}"></div>
    ${ms.map((m, i) => `<div class="tick ${L && L.score >= m.at ? "hit" : ""} ${i === 0 ? "first" : i === ms.length - 1 ? "last" : ""}" style="left:${m.at}%"><span><b class="full">${esc(m.label)}</b><b class="num">${m.at}</b></span></div>`).join("")}</div>`;
  layoutMarks();
  const reached = STAGES.indexOf(pw.furthest);
  $("#steps").innerHTML = ms.map((m, i) => `<div class="step ${i <= reached ? "hit" : ""}"><small>${m.at}</small><b>${esc(m.label)}</b><p>${esc((pw.milestone_desc || {})[m.label] || "")}</p></div>`).join("");
  const n = pw.nuked || [];
  $("#nuked").textContent = n.length ? `Taken offline and no longer ranked: ${n.map(x => x.name).join(", ")}.` : "";
  renderBoard();
}
/* ladder avatars: one row, pushed apart so none overlap, each joined to its exact score by a curved line */
function layoutMarks(){
  const box = $("#marks"); if (!box) return;
  const named = [...box.querySelectorAll(".mk-n")].some(n => getComputedStyle(n).display !== "none");
  const W = box.clientWidth, GAP = named ? 92 : 46, H = box.clientHeight, EDGE = GAP / 2;
  const items = [...box.querySelectorAll(".mk")].map(m => ({m, x: W * m.dataset.l / 100})).sort((a, b) => a.x - b.x);
  items.forEach((it, i) => it.a = Math.max(EDGE, i ? Math.max(it.x, items[i - 1].a + GAP) : it.x));
  const over = items.length ? items[items.length - 1].a - (W - EDGE) : 0;
  if (over > 0) for (let i = items.length - 1; i >= 0; i--) it_shift(i);
  function it_shift(i){ const lim = i === items.length - 1 ? W - EDGE : items[i + 1].a - GAP; items[i].a = Math.min(items[i].a, lim); }
  box.querySelector(".leaders").innerHTML = items.map(it => {
    const y0 = it.m.offsetHeight + 2, y1 = H;
    return `<path d="M${it.a} ${y0} C ${it.a} ${y0 + (y1 - y0) * .55}, ${it.x} ${y0 + (y1 - y0) * .45}, ${it.x} ${y1}" class="${it.m.classList.contains("lead") ? "hot" : ""}"/><circle cx="${it.x}" cy="${y1 - 1}" r="3" class="${it.m.classList.contains("lead") ? "hot" : ""}"/>`;
  }).join("");
  items.forEach(it => it.m.style.left = it.a + "px");
}
addEventListener("resize", () => { clearTimeout(layoutMarks.t); layoutMarks.t = setTimeout(layoutMarks, 120); });

function renderBoard(){
  const pw = D.portwatch, ours = new Set(pw.ours || []);
  let list = pw.ranked.filter(r => FLT === "all" || (FLT === "gta" ? /gta/i.test(r.target) : !/gta/i.test(r.target)));
  const by = {score: (a, b) => b.score - a.score, stars: (a, b) => (b.stars || 0) - (a.stars || 0),
              active: (a, b) => Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0)};
  list = [...list].sort(by[SRT]);
  $("#count").textContent = `${list.length} of ${pw.ranked.length} ranked efforts`;
  $("#board").innerHTML = list.map(r => {
    const si = STAGES.indexOf(r.stage), repoUrl = r.repo ? `https://github.com/${r.repo}` : null;
    return `<details class="eff card reveal ${r.rank <= 3 ? "top" : ""}">
      <summary><span class="rk">${r.rank}</span>${avatar(r)}
        <div style="min-width:0"><h3 class="eff-n">${esc(r.name)}${r.private ? '<em class="tag priv">PRIVATE</em>' : ""}${ours.has(r.repo) ? '<em class="tag ours">ON STREAM</em>' : ""}</h3>
          <span class="meta"><span class="m-ap">${esc(r.approach)} · </span>${esc(r.target)}${r.stars ? ` · ⭐ ${nf(r.stars)}` : ""}<span class="m-push">${r.pushed_at ? ` · pushed ${ago(r.pushed_at)}` : ""}</span></span></div>
        <span class="stage s${si}">${esc(r.stage)}</span><span class="sc">${r.score}</span><span class="chev">›</span>
        <div class="bar seg-wrap">${segBar(r.score)}</div></summary>
      <div class="body">${trackBars(r)}
        ${r.summary ? `<p class="sum">${esc(r.summary)}</p>` : ""}
        <div class="facts"><span>Verification: ${esc(r.verification || "unknown")}</span>${r.fps ? `<span>~${r.fps} fps</span>` : ""}${r.commits7d != null ? `<span>${r.commits7d >= 100 ? "100+" : r.commits7d} commits / 7d</span>` : ""}${r.proven_on ? `<span>Proven on: ${esc(r.proven_on)}</span>` : ""}${r.assessed_at ? `<span>Assessed ${esc(r.assessed_at)}</span>` : ""}${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener">github.com/${esc(r.repo)} ↗</a>` : `<span>${esc(r.byline || "No public code")}</span>`}</div>
        ${(r.highlights || []).length ? `<div class="ok"><h4>What works</h4><ul>${r.highlights.map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
        ${(r.blockers || []).length ? `<div class="no"><h4>Blockers</h4><ul>${r.blockers.map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
      </div></details>`;
  }).join("");
  animate();
}
document.addEventListener("click", e => {
  const f = e.target.closest("#flt button"), s2 = e.target.closest("#srt button");
  if (f) { FLT = f.dataset.f; document.querySelectorAll("#flt button").forEach(b => { b.classList.toggle("on", b === f); b.setAttribute("aria-pressed", b === f); }); renderBoard(); }
  if (s2) { SRT = s2.dataset.s; document.querySelectorAll("#srt button").forEach(b => { b.classList.toggle("on", b === s2); b.setAttribute("aria-pressed", b === s2); }); renderBoard(); }
});

function renderTrend(){
  const pw = D.portwatch, h = (pw.history || []).filter(x => x.leader != null).map(x => ({...x}));
  const today = new Date().toISOString().slice(0, 10);   // today's point uses the live scores
  if (pw.leader) { const live = {date: today, leader: pw.leader.score, top3: pw.top3, tracked: pw.watched};
    if (h.length && h[h.length - 1].date === today) h[h.length - 1] = live; else h.push(live); }
  if (h.length < 2) { $("#trend").hidden = true; return; }
  const W = 1000, H = 300, P = {l: 40, r: 20, t: 20, b: 34}, n = h.length;
  const x = i => P.l + (W - P.l - P.r) * (n === 1 ? .5 : i / (n - 1)), y = v => P.t + (H - P.t - P.b) * (1 - v / 100);
  const line = k => h.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const grid = [0, 25, 50, 75, 100].map(v => `<line class="gl" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="lab" x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  const xl = h.map((d, i) => `<text class="lab" x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(d.date.slice(5))}</text>`).join("");
  const pts = h.map((d, i) => `<circle class="pt" cx="${x(i)}" cy="${y(d.leader)}" r="5" fill="#ff4f9a"/><text class="v" x="${x(i)}" y="${y(d.leader) - 12}" text-anchor="middle">${d.leader}</text>
    <circle class="pt" cx="${x(i)}" cy="${y(d.top3)}" r="4" fill="#7c4dff"/>`).join("");
  $("#trendbox").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Leader score and top-3 average by day">${grid}${xl}<path class="l2" d="${line("top3")}"/><path class="l1" d="${line("leader")}"/>${pts}</svg>
    <div class="legend"><span><i style="background:#ff4f9a"></i>Leading score</span><span><i style="background:#7c4dff"></i>Top-3 average</span><span>${h[h.length - 1].tracked} efforts tracked on ${esc(h[h.length - 1].date)}</span></div>`;
}

function renderTimeline(){
  const all = D.portwatch.changes || [], ic = {new: "+", up: "↑", down: "↓"};
  const scout = all.filter(c => /^Scout spotted/i.test(c.text)), ch = all.filter(c => !/^Scout spotted/i.test(c.text));
  if (scout.length) ch.push({date: scout[0].date, kind: "other", text: `+${scout.length} new repos spotted by PortWatch's scout and queued for review (${scout.slice(0, 4).map(c => (c.text.match(/spotted (\S+)/) || [])[1]).filter(Boolean).join(", ")}${scout.length > 4 ? ", …" : ""}).`});
  $("#timeline").innerHTML = ch.map(c => `<li><span class="when"><span class="ic ${ic[c.kind] ? esc(c.kind) : "other"}">${ic[c.kind] || "•"}</span><time>${esc(c.date)}</time></span><p>${esc(c.text)}</p></li>`).join("") || "<li><p>No changes yet.</p></li>";
}

/* race-style progress: a bar split at each milestone, filling segment by segment */
function segBar(score, cls = ""){
  const ms = (D.portwatch.milestones || []).filter(m => m.at > 0 && m.at < 100).map(m => m.at);
  return `<div class="seg-bar ${cls}" role="img" aria-label="${score} of 100">${ms.map(at => `<s style="left:${at}%"></s>`).join("")}<i data-w="${score}"></i><b class="seg-flag" data-l="${score}"></b></div>`;
}
function trackBars(r){
  if (!r.tracks || !r.playable) return "";
  return `<div class="tracks">${r.tracks.map(t => `<div class="trk"><div class="trk-h"><b>${esc(t.label)}</b><span>${esc(t.text)}</span></div><div class="trk-b"><i data-w="${(t.v * 100).toFixed(1)}"></i></div></div>`).join("")}</div>`;
}
function renderChips(){
  const pw = D.portwatch;
  $("#hchips").innerHTML = [[pw.furthest, "Furthest milestone"], [pw.top3, "Top-3 average"], [nf(pw.lab?.testers || 0), "Testers"], [`${(pw.ranked || []).length}`, "Builds ranked"]]
    .map(([v, l]) => `<div class="chip"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
}

const LCOL = ["#ff3e9a", "#ff8a5c", "#36e4e0", "#8d5cff", "#ffc38a", "#6ef0a0"];
function leaders(n = 5){
  // PortWatch Lab ranking only: private builds are owner-rated on another scale and aren't ranked
  const pw = D.portwatch, all = (pw.ranked || []).map(r => ({...r, pub: true}));
  const rows = all.slice(0, n);
  for (const slug of pw.ours || []) if (!rows.some(r => r.repo === slug)) { const f = all.find(r => r.repo === slug); if (f) rows.push(f); }
  const ours = new Map(D.repos.map(r => [r.slug, r])); let k = 0;
  rows.forEach(r => { const o = ours.get(r.repo); r.color = o ? o.accent : LCOL[k++ % LCOL.length]; r.short = o ? o.label : r.name; });
  return rows.sort((a, b) => b.score - a.score);
}
function stats(repo){
  if (!repo) return null;
  const o = D.repos.find(r => r.slug === repo);
  if (o) return {stars: o.stars, commits_24h: o.commits_24h, capped: o.commits_capped, open_prs: o.open_prs, pushed_at: o.last_activity || o.pushed_at};
  const t = (D.team_stats || {})[repo]; return t ? {...t, capped: t.commits_capped} : null;
}
function renderLeaders(){
  const ours = new Set(D.portwatch.ours || []);
  $("#leadgrid").innerHTML = leaders(4).map(r => { const st = r.pub ? stats(r.repo) : null, h = (r.highlights || [])[0], bl = (r.blockers || [])[0];
    return `<article class="ld card reveal" style="--acc:${esc(r.color)}">
      <div class="ld-tags"><span class="${r.removed ? "t-rmv" : r.pub ? "t-pub" : "t-prv"}">${r.removed ? "Removed · still counts" : r.pub ? "#" + r.rank + (r.testers ? " · " + nf(r.testers) + " testers" : "") : "Private"}</span>${ours.has(r.repo) ? '<span class="t-ours">On stream</span>' : ""}</div>
      <div class="ld-who">${avatar(r)}<h3>${esc(r.short)}</h3></div>
      <div class="ld-sc"><b>${r.score}</b><small>%</small></div>
      ${segBar(r.score, "sb-sm")}${trackBars(r)}
      <p class="ld-st">${esc(r.stage)}${r.fps ? ` · ~${r.fps} fps` : ""}</p>
      ${st ? `<dl class="ld-dl"><div><dt>Stars</dt><dd>${nf(st.stars)}</dd></div><div><dt>Commits 24h</dt><dd>${nf(st.commits_24h)}${st.capped ? "+" : ""}</dd></div><div><dt>Open PRs</dt><dd>${nf(st.open_prs)}</dd></div><div><dt>Last push</dt><dd>${st.pushed_at ? ago(st.pushed_at) : "–"}</dd></div></dl>
             <a class="ld-link" href="https://github.com/${esc(r.repo)}" target="_blank" rel="noopener">github.com/${esc(r.repo)} ↗</a>`
           : `<p class="ld-priv">${r.based_on?.length ? `Built on <b>${esc(r.based_on.join(" + "))}</b>. ` : ""}${r.removed ? "Removed from GitHub; its score still counts on PortWatch." : "No public code, so it can't be tested outside its streams."}</p>`}
      ${h ? `<p class="ld-ok">✓ ${esc(h)}</p>` : ""}${bl ? `<p class="ld-no">✕ ${esc(bl)}</p>` : ""}
    </article>`; }).join("");
}
function renderPrivate(){
  const pv = D.portwatch.private || [];
  $("#private-sec").hidden = !pv.length;
  $("#privgrid").innerHTML = pv.map(p => `<article class="pv card reveal">
    <div class="pv-h">${avatar(p)}<div><h3>${esc(p.name)} <span class="${p.removed ? "t-rmv" : "t-prv"}">${p.removed ? "Removed" : "Private"}</span></h3><p>${esc(p.byline || "")}</p></div><div class="pv-sc"><b>${p.score}</b><small>%</small><span>${esc(p.stage)}${p.fps ? ` · ~${p.fps} fps` : ""}</span></div></div>
    ${segBar(p.score, "sb-sm")}${trackBars(p)}
    ${p.summary ? `<p class="pv-sum">${esc(p.summary)}</p>` : ""}
    <div class="pv-cols"><div class="ok"><h4>What works</h4><ul>${(p.highlights || []).map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>
      <div class="no"><h4>Blockers</h4><ul>${(p.blockers || []).map(h => `<li>${esc(h)}</li>`).join("")}</ul></div></div>
    <p class="pv-v">Verification: ${esc(p.verification || "unknown")}${p.based_on?.length ? ` · built on ${esc(p.based_on.join(" + "))}` : ""}</p></article>`).join("");
}

function renderUnrated(){
  const u = D.portwatch.unrated || [];
  $("#unrated-sec").hidden = !u.length;
  $("#unrgrid").innerHTML = u.map(x => `<a class="un card reveal" href="https://github.com/${esc(x.repo)}" target="_blank" rel="noopener"><b>${esc(x.name)}</b><span>${esc(x.repo)}</span><small>★ ${Number(x.stars || 0).toLocaleString("en-US")}${x.language ? " · " + esc(x.language) : ""}</small></a>`).join("");
}
function renderNuked(){
  const nk = D.portwatch.nuked_detail || [];
  const lead = [...nk].sort((x, y) => (y.dmca - x.dmca) || ((y.stars || 0) - (x.stars || 0)))[0];
  $("#hzbanner").hidden = !lead;
  if (lead) $("#hztext").textContent = `${lead.name} is offline${lead.dmca ? ` after a Take-Two DMCA notice (${lead.dmca_at})` : ""}. ${nk.length > 1 && innerWidth > 600 ? `${nk.length} projects removed from GitHub so far.` : ""}`;
  $("#offline").hidden = !nk.length;
  $("#nkgrid").innerHTML = nk.map(n => `<article class="nk card reveal"><span class="nk-tape" aria-hidden="true"></span>
    <span class="nk-stamp">${n.dmca ? "DMCA" : "Offline"}</span>
    <h3>${esc(n.name)}</h3><p class="nk-repo">${esc(n.repo || "")}</p>
    <dl class="nk-dl"><div><dt>Gone since</dt><dd>${esc(n.at || "?")}</dd></div>${n.dmca_at ? `<div><dt>DMCA notice</dt><dd>${esc(n.dmca_at)}</dd></div>` : ""}
      <div><dt>Stars</dt><dd>${nf(n.stars)}</dd></div><div><dt>Forks</dt><dd>${nf(n.forks)}</dd></div><div><dt>Got as far as</dt><dd>${esc(n.reached)}</dd></div></dl>
    <p class="nk-note">${esc(n.note)}</p>
    ${(n.last_result || []).length ? `<h4>Last results before it went offline</h4><ul>${n.last_result.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
  </article>`).join("");
}

function renderChallenger(){
  const pw = D.portwatch, ours = new Set(pw.ours || []);
  const c = pw.ranked.slice(0, 3).find(r => !ours.has(r.repo));
  $("#chal-sec").hidden = !c; if (!c) return;
  const best = pw.ranked.find(r => ours.has(r.repo)), gap = best ? c.score - best.score : null;
  $("#chal").innerHTML = `${avatar(c, "ini")}
    <div><div class="tags"><span class="pill red">${c.rank === 1 ? "New #1" : "Challenger #" + c.rank}</span>${c.private ? '<span class="pill">Private code</span>' : ""}<span class="pill">${esc(c.verification || "unverified")}</span></div>
      <h3>${esc(c.name)}</h3><p class="by">${esc(c.byline || c.approach)}${gap != null ? ` · ${gap >= 0 ? "+" : ""}${gap.toFixed(1)} vs ${esc(best.name)}` : ""}</p></div>
    <div class="big"><b>${c.score}</b><small>%</small><span>${esc(c.stage)}${c.fps ? ` · ~${c.fps} fps` : ""}</span></div>
    ${(() => { const st = stats(c.repo); return st ? `<p class="chal-st">★ <b>${nf(st.stars)}</b> stars · <b>${nf(st.commits_24h)}${st.capped ? "+" : ""}</b> commits 24h · <b>${nf(st.open_prs)}</b> open PRs · last push ${st.pushed_at ? ago(st.pushed_at) : "–"}</p>` : ""; })()}
    <div class="cols"><div class="ok"><h4>What works</h4><ul>${(c.highlights || []).map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>
      <div class="no"><h4>Blockers</h4><ul>${(c.blockers || []).map(h => `<li>${esc(h)}</li>`).join("")}</ul></div></div>`;
}

function renderProjects(){
  $("#proj").innerHTML = D.repos.map(r => {
    const p = r.progress || {}, c = p.completeness || 0, feats = p.features || [], done = feats.filter(f => f.score === 1).length;
    const mx = Math.max(1, ...(r.commits_by_hour || []));
    return `<article class="proj card reveal" style="--acc:${esc(r.accent)}">
      <div class="proj-h"><h3>${esc(r.label)}</h3><small>${esc(r.tagline)}</small><a href="${esc(r.url)}" target="_blank" rel="noopener">github.com/${esc(r.slug)} ↗</a></div>
      <div class="stats">
        <div class="st"><b>${nf(r.stars)}</b><span>Stars</span></div>
        <div class="st"><b>${nf(r.open_prs)}</b><span>Open PRs</span></div>
        <div class="st"><b>${nf(r.merged_today)}</b><span>Merged today</span></div>
        <div class="st"><b>${nf(r.total_prs)}</b><span>PRs so far</span></div>
        <div class="st"><b>${nf(r.commits_24h)}${r.commits_capped ? "+" : ""}</b><span>Commits 24h</span></div>
        <div class="st"><b>${nf(r.contributors)}</b><span>Contributors</span></div>
      </div>
      <div class="prog"><div class="ring"><svg viewBox="0 0 110 110"><circle class="t" cx="55" cy="55" r="46"/><circle class="p" cx="55" cy="55" r="46" data-c="${c}"/></svg>
        <div><span>${Math.round(c * 100)}%<small>CHECKLIST</small></span></div></div>
        <div class="meas">${(p.fractions || []).slice(0, 3).map(f => `<div><div class="r">${esc(f.label[0].toUpperCase() + f.label.slice(1))}<span class="mono">${nf(f.num)} / ${nf(f.den)}</span></div><div class="tk"><i data-w="${(f.num / f.den * 100).toFixed(2)}"></i></div></div>`).join("")
          || `<p class="h4">${done} of ${feats.length} README features done</p>`}</div></div>
      <div><p class="h4">Commits per hour · 24h</p><div class="hist">${(r.commits_by_hour || []).map(v => `<i style="height:${v / mx * 100}%"></i>`).join("")}</div><div class="hist-l"><span>24h ago</span><span>now</span></div></div>
      <div class="evs"><p class="h4" style="margin-bottom:6px">Latest pull requests</p>${(r.events || []).slice(0, 5).map(e => `
        <div class="ev"><span class="k ${esc(e.kind)}">${esc(e.kind[0].toUpperCase() + e.kind.slice(1))}</span>
          <div><p>#${e.n} ${esc(e.title)}</p><s>${esc(e.by)} · ${ago(e.at)}${e.additions != null ? ` · +${nf(e.additions)} −${nf(e.deletions)}` : ""}</s></div></div>`).join("")}</div>
    </article>`;
  }).join("");
}

function renderNews(){
  const w = D.watch, pw = D.portwatch, cards = [];
  (w?.items || []).slice(0, 3).forEach(it => cards.push({badge: `${w.name} watch`, cls: "w", src: it.source, title: it.title, text: it.dek || it.detail, at: it.at}));
  (pw.news || []).slice(0, 4).forEach(n => { if (!cards.some(c => c.title === n.title)) cards.push({badge: n.category || "News", src: "PortWatch", title: n.title, text: n.dek, at: n.date}); });
  $("#newsgrid").innerHTML = cards.slice(0, 8).map((c, i) => `
    <article class="nc card reveal ${i === 0 ? (c.text ? "lead" : "lead flat") : ""}"><div class="src2"><span class="b ${c.cls || ""}">${esc(c.badge)}</span>${esc(c.src)} · ${esc(c.at && c.at.length > 10 ? ago(c.at) : c.at)}</div>
      <h3>${esc(c.title)}</h3>${c.text && (i === 0 || i < 3) ? `<p>${esc(c.text)}</p>` : ""}</article>`).join("");
  if (w?.sources?.length) $("#news-sub").textContent = `From ${["PortWatch", ...w.sources.filter(s => s !== "PortWatch")].join(", ")}. Only items that name a team are matched.`;
}

/* ---------- status desk ---------- */
function renderStatus(){
  const i = D.intel; if (!i) { $("#status").hidden = true; return; }
  if (i.safety) $("#safety").textContent = i.safety;
  const o = i.official || {}, reps = o.reports || [];
  $("#official").innerHTML = `<p class="st-k">Official PC version</p>
    <h3 class="st-h ${o.pc_announced ? "yes" : "no"}"><span class="st-dot" aria-hidden="true"></span>${esc(o.headline || "No PC version announced")}</h3>
    <p class="st-p">${esc(o.detail || "")}</p>
    <p class="st-src">Source: ${esc(o.source || "–")}${o.as_of ? ` · as of ${esc(o.as_of)}` : ""}</p>
    ${reps.length ? `<div class="st-rep"><span class="pill2 warn">Reported, unconfirmed</span><ul>${reps.map(r => `<li>${esc(r.title)} <span>· ${esc(r.outlet)}${r.at ? " · " + ago(r.at) : ""}</span></li>`).join("")}</ul></div>` : ""}`;
  const t = i.takedowns || {}, ev = t.events || [], dm = t.dmca || [];
  $("#takedowns").innerHTML = `<p class="st-k">Takedown watch</p>
    <ul class="td">${ev.map(e => `<li class="${esc(e.kind)}"><span class="td-ic" aria-hidden="true">${e.kind === "caution" ? "!" : "✕"}</span><p>${e.text.startsWith(e.name) ? `<b>${esc(e.name)}</b> ${esc(e.text.slice(e.name.length).trim())}` : `<b>${esc(e.name)}:</b> ${esc(e.text)}`}</p></li>`).join("")}</ul>
    <p class="st-src">${dm.length ? `GitHub DMCA notices: ${dm.map(d => esc(d.text)).join(" · ")}` : "No new GitHub DMCA notices for GTA projects."}${t.checked_at ? ` · checked ${ago(t.checked_at)}` : ""}</p>`;
}

/* ---------- radar ---------- */
function renderRadar(){
  const r = D.intel?.radar || [];
  $("#radar").hidden = !r.length; if (!r.length) return;
  $("#radargrid").innerHTML = r.map(t => {
    const m = t.stars_per_h;
    return `<article class="rd card reveal">
      <div class="rd-h">${avatar({name: t.name, avatar: t.avatar})}<div style="min-width:0"><h3>${esc(t.name)}</h3><span class="meta">${esc(t.owner)}${t.lang ? " · " + esc(t.lang) : ""}</span></div></div>
      <p class="rd-n">${esc(t.note || t.desc || "")}</p>
      ${t.note && t.desc && t.desc !== t.note ? `<p class="rd-d">${esc(t.desc)}</p>` : ""}
      <div class="rd-f"><span>⭐ ${nf(t.stars)}</span>${m ? `<span class="mom ${m > 0 ? "up" : ""}">${m > 0 ? "+" : ""}${m}/h</span>` : ""}<span>pushed ${ago(t.pushed_at)}</span>
        <a href="${esc(t.url)}" target="_blank" rel="noopener nofollow">GitHub ↗</a></div></article>`;
  }).join("");
}

/* ---------- press wall ---------- */
function renderPress(){
  const p = D.intel?.press || [];
  $("#press").hidden = !p.length; if (!p.length) return;
  const [lead, ...rest] = p;
  $("#pressgrid").innerHTML = `<article class="pr lead card reveal"><span class="pr-o">${esc(lead.outlet)}</span><h3>${esc(lead.title)}</h3><span class="pr-a">${ago(lead.at)}</span></article>` +
    rest.slice(0, 11).map(x => `<article class="pr card reveal"><span class="pr-o">${esc(x.outlet)}</span><h3>${esc(x.title)}</h3><span class="pr-a">${ago(x.at)}</span></article>`).join("");
  const outlets = [...new Set(p.map(x => x.outlet).filter(Boolean))];
  $("#press-sub").textContent = `${p.length} stories from ${outlets.length} outlets in the last 3 days, newest first.`;
}

/* ---------- star race chart ---------- */
function renderStars(){
  const R = D.repos.filter(r => (r.history || []).length > 1);
  if (!R.length) { $("#starsbox").hidden = true; return; }
  const W = 1000, H = 280, P = {l: 56, r: 20, t: 18, b: 34};
  const all = R.flatMap(r => r.history), t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0]));
  const v0 = Math.min(...all.map(p => p[1])), v1 = Math.max(...all.map(p => p[1]));
  const span = Math.max(1, v1 - v0), lo = Math.max(0, v0 - span * .06), hi = v1 + span * .06;
  const x = t => P.l + (W - P.l - P.r) * ((t - t0) / Math.max(1, t1 - t0)), y = v => P.t + (H - P.t - P.b) * (1 - (v - lo) / (hi - lo));
  const ticks = [0, .25, .5, .75, 1].map(f => lo + (hi - lo) * f);
  const fmtT = t => new Date(t * 1000).toLocaleString("en-GB", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
  const grid = ticks.map(v => `<line class="gl" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="lab" x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 1000 ? (v / 1000).toFixed(1) + "k" : Math.round(v)}</text>`).join("");
  const xl = [t0, (t0 + t1) / 2, t1].map((t, i) => `<text class="lab" x="${x(t)}" y="${H - 8}" text-anchor="${["start", "middle", "end"][i]}">${esc(fmtT(t))}</text>`).join("");
  const lines = R.map(r => { const h = r.history; const d = h.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
    const last = h[h.length - 1]; return `<path d="${d}" fill="none" stroke="${esc(r.accent)}" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="5" fill="${esc(r.accent)}" stroke="#120a22" stroke-width="2"/>`; }).join("");
  const rate = r => { const h = r.history, now = h[h.length - 1]; let b = h[0]; for (const p of h) if (now[0] - p[0] <= 3600) { b = p; break; }
    const hrs = (now[0] - b[0]) / 3600; return hrs >= .25 ? Math.round((now[1] - b[1]) / hrs) : null; };
  $("#starsbox").innerHTML = `<div class="sb-h"><h3>Star race</h3><div class="sb-l">${R.map(r => { const k = rate(r); return `<span><i style="background:${esc(r.accent)}"></i>${esc(r.label)} <b>${nf(r.history[r.history.length - 1][1])}</b>${k != null ? ` <em>+${nf(k)}/h</em>` : ""}</span>`; }).join("")}</div></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub stars over time for ${R.map(r => esc(r.label)).join(" and ")}">${grid}${xl}${lines}</svg>`;
}

function renderLive(){
  const vid = ((D && D.broadcast && D.broadcast.video_id) || CFG.youtubeVideoId || "").trim(), id = (CFG.youtubeChannelId || "").trim();
  const watch = vid ? `https://youtube.com/live/${encodeURIComponent(vid)}` : (CFG.youtubeChannelUrl || "").trim();
  let src = "";
  if (/^[\w-]{11}$/.test(vid)) src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0`;
  else if (/^UC[\w-]{20,}$/.test(id)) src = `https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(id)}`;
  $("#livebox").innerHTML = src
    ? `<iframe src="${src}" title="Porting Race live stream" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>
       <div class="live-bar"><span><i class="dot"></i>Live 24/7 · same dashboard as this site, plus music and spotlights</span>${watch ? `<a class="btn hot" href="${esc(watch)}" target="_blank" rel="noopener"><i></i>Watch on YouTube</a>` : ""}</div>`
    : `<div class="ph"><b>Live on YouTube</b>${watch ? `<a class="btn hot" href="${esc(watch)}" target="_blank" rel="noopener"><i></i>Open the stream</a>` : "The player appears here once the channel is configured."}</div>`;
  if (watch) for (const a of document.querySelectorAll("#live-btn, .nav-live")) { a.href = watch; a.target = "_blank"; a.rel = "noopener"; }
  const sub = (CFG.youtubeSubscribeUrl || "").trim();
  if (/^https:\/\/www\.youtube\.com\//.test(sub)) for (const a of document.querySelectorAll(".yt-sub, .yt-btn")) a.href = sub;
}

function animate(){
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const el = e.target; el.classList.add("in");
    el.querySelectorAll("[data-w]").forEach(i => i.style.width = i.dataset.w + "%");
    el.querySelectorAll(".seg-flag").forEach(f => f.style.left = f.dataset.l + "%");
    el.querySelectorAll(".ring .p").forEach(c => c.style.strokeDashoffset = 289 * (1 - c.dataset.c));
    if (el.id === "ladder") layoutMarks();
    io.unobserve(el);
  }), {threshold: .15});
  document.querySelectorAll(".reveal, .ladder").forEach(el => io.observe(el));
}


/* ---------- race bars (PortWatch scores) ---------- */
function renderRaceBars(){
  const pw = D.portwatch; if (!(pw.ranked || []).length) return;
  const rows = leaders(5), ticks = (pw.milestones || []).filter(m => m.at > 0 && m.at < 100);
  const [a, b] = rows;
  $("#rbars").innerHTML = `<p class="rb-lead"><b>${esc(a.short)}</b>${a.pub ? "" : " (private)"} leads <b>${esc(b.short)}</b> by <b>${(a.score - b.score).toFixed(1).replace(/\.0$/, "")} pts</b></p>` +
    rows.map(r => `<div class="rb"><span class="rb-n">${esc(r.short)}${r.pub ? "" : ' <em class="t-prv">private</em>'}</span><div class="rb-t" role="img" aria-label="${esc(r.name)}: ${r.score} of 100, ${esc(r.stage)}">
      ${ticks.map(m => `<i class="rb-k" style="left:${m.at}%"></i>`).join("")}<span class="rb-f" style="width:${r.score}%;background:${r.color}"></span></div>
      <span class="rb-s">${r.score}<small>${esc(r.stage)}</small></span></div>`).join("");
}

/* ---------- live board ---------- */
let SEEN = null, NEWCOUNT = 0;
const evKey = (slug, e) => `${slug}#${e.n}:${e.kind}`;
function velChart(v, accent){
  if (!v) return "";
  const W = 300, H = 70, n = 12, bw = W / n, mx = Math.max(1, ...v.opened, ...v.merged);
  const covO = Math.max(1, v.opened_cov_h || 0), covM = Math.max(1, v.merged_cov_h || 0);
  let g = "";
  for (let i = 0; i < n; i++) {
    const hAgo = n - 1 - i, x = i * bw;
    const okO = hAgo < covO, okM = hAgo < covM;
    if (!okO && !okM) { g += `<rect class="vc-na" x="${x + 2}" y="0" width="${bw - 4}" height="${H}" rx="3"/>`; continue; }
    const ho = okO ? v.opened[i] / mx * (H - 4) : 0, hm = okM ? v.merged[i] / mx * (H - 4) : 0;
    g += `<rect x="${x + 3}" y="${H - ho}" width="${bw / 2 - 3}" height="${ho}" rx="2" fill="${accent}"><title>${hAgo}h ago: ${v.opened[i]} opened</title></rect>`;
    g += `<rect x="${x + bw / 2}" y="${H - hm}" width="${bw / 2 - 3}" height="${hm}" rx="2" fill="#a78bfa"><title>${hAgo}h ago: ${v.merged[i]} merged</title></rect>`;
  }
  return `<div class="vc"><div class="vc-h"><span class="h4">PRs per hour · 12h</span><span class="vc-lg"><i style="background:${accent}"></i>opened<i style="background:#a78bfa"></i>merged<i class="na"></i>no data</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Pull requests opened and merged per hour over the last 12 hours">${g}</svg><div class="hist-l"><span>12h ago</span><span>now</span></div></div>`;
}
/* every public repo in the race: our two projects + other public teams (stats from team_stats) */
function boardRepos(){
  const ts = D.team_stats || {}, mine = new Set(D.repos.map(r => r.slug)), cols = ["#ff8a5c", "#36e4e0", "#8d5cff", "#ffc38a", "#c4b5fd", "#5ef0ec"]; let k = 0;
  const teams = (D.portwatch.ranked || []).filter(x => x.repo && ts[x.repo] && !mine.has(x.repo)).map(x => { const t = ts[x.repo];
    return {slug: x.repo, label: x.name, accent: cols[k++ % cols.length], external: true, events: t.events || [], stars: t.stars, merged_today: t.merged_today,
      commits_24h: t.commits_24h, capped: t.commits_capped, open_prs: t.open_prs, total_prs: t.total_prs, forks: t.forks, contributors: t.contributors,
      release: t.release, pushed_at: t.pushed_at, score: x.score, stage: x.stage}; });
  return [...D.repos, ...teams];
}
function renderLiveBoard(){
  const fresh = new Set(), first = SEEN === null; if (first) SEEN = new Set();
  for (const r of boardRepos()) for (const e of r.events || []) { const k = evKey(r.slug, e); if (!SEEN.has(k)) { if (!first) { fresh.add(k); if (e.kind === "opened") NEWCOUNT++; } SEEN.add(k); } }
  const pill = $("#newpill");
  if (NEWCOUNT) { pill.hidden = false; pill.textContent = `${NEWCOUNT} new PR${NEWCOUNT === 1 ? "" : "s"} since you opened this page`; }
  $("#lboard").innerHTML = boardRepos().map(r => {
    const tiles = r.external
      ? [[r.stars, "Stars"], [r.merged_today, "Merged today"], [r.commits_24h, "Commits 24h"], [r.open_prs, "Open PRs"], [r.total_prs, "PRs so far"]]
      : [[r.stars, "Stars"], [r.merged_today, "Merged today"], [r.commits_today, "Commits today"], [r.prs_opened_1h, "PRs opened · 1h"], [r.open_prs, "Open PRs"]];
    const evs = (r.events || []).slice(0, r.external ? 5 : 8).map(e => {
      const age = (Date.now() - new Date(e.at)) / 6e4, k = evKey(r.slug, e);
      const kind = e.kind === "opened" ? (age < 15 ? "new" : e.draft ? "draft" : "opened") : e.kind;
      const lbl = {new: "NEW PR", opened: "OPENED", draft: "DRAFT", merged: "MERGED", closed: "CLOSED"}[kind] || kind.toUpperCase();
      const av = e.avatar ? `<img class="av" src="${esc(e.avatar)}&s=64" alt="" width="32" height="32" loading="lazy" decoding="async" data-ini="${esc((e.by || "?").slice(0, 2).toUpperCase())}" onerror="this.outerHTML='<span class=&quot;av ini&quot;>'+this.dataset.ini+'</span>'">`
                         : `<span class="av ini">${esc((e.by || "?").slice(0, 2).toUpperCase())}</span>`;
      return `<li class="lb-ev ${fresh.has(k) ? "glow" : ""}">${av}<div class="lb-m"><p><span class="bd ${kind}">${lbl}</span>${esc(e.title)}</p>
        <s>#${e.n} by ${esc(e.by)}${e.additions != null ? ` · <span class="add">+${nf(e.additions)}</span> <span class="del">−${nf(e.deletions)}</span>` : ""}</s></div><time datetime="${esc(e.at)}">${ago(e.at)}</time></li>`;
    }).join("");
    return `<article class="lb card" style="--acc:${esc(r.accent)}">
      <header class="lb-top"><h3>${esc(r.label)} <a class="lb-slug" href="https://github.com/${esc(r.slug)}" target="_blank" rel="noopener">${esc(r.slug)}</a></h3><span class="lb-act">${r.external ? `<em class="t-pub">race team · ${r.score}</em> ` : '<em class="t-ours">on stream</em> '}last activity <b>${ago(r.last_activity || r.pushed_at)}</b></span></header>
      <div class="lb-tiles">${tiles.map(([v, l]) => `<div class="st"><b>${nf(v)}</b><span>${l}</span></div>`).join("")}</div>
      ${r.external ? `<p class="lb-extra">${nf(r.forks)} forks · ${nf(r.contributors)} contributors · release: ${r.release ? esc(r.release.tag || r.release.name) : "none yet"}</p>` : velChart(r.pr_velocity, r.accent)}
      <ol class="lb-list" aria-label="Latest pull requests on ${esc(r.label)}">${evs}</ol></article>`;
  }).join("");
}

/* ---------- press ticker ---------- */
function renderTicker(){
  const items = ((D.intel || {}).press || []).slice(0, 12);
  if (!items.length) { $("#ticker").hidden = true; return; }
  const li = items.map(p => `<li><b>${esc(p.outlet)}</b> ${esc(p.title)} <time>${ago(p.at)}</time></li>`).join("");
  $("#tktrack").innerHTML = li + li.replace(/<li>/g, '<li aria-hidden="true">');   // duplicated for a seamless loop
  $("#tktrack").style.setProperty("--dur", Math.max(60, items.length * 9) + "s");
}

async function load(){
  try {
    const r = await fetch(`data/live.json?t=${Math.floor(Date.now() / 6e4)}`, {cache: "no-cache"});
    D = await r.json();
  } catch (e) { $("#upd").textContent = "data unavailable"; return; }
  renderHero(); renderChips(); renderNuked(); renderLeaders(); renderPrivate(); renderUnrated(); renderRace(); renderTrend(); renderTimeline(); renderChallenger(); renderProjects(); renderNews(); renderLive(); renderStatus(); renderRadar(); renderPress(); renderStars(); renderRaceBars(); renderLiveBoard(); renderTicker(); animate(); clock();
  $("#built").textContent = new Date(D.built_at).toUTCString();
}
setInterval(() => { if (D) $("#upd").textContent = `updated ${ago(D.built_at)}`; }, 1000);
addEventListener("scroll", () => {
  $("#nav").classList.toggle("scrolled", scrollY > 8);
  let cur = ""; for (const sec of document.querySelectorAll("section[id], header[id]")) if (sec.getBoundingClientRect().top < 140) cur = sec.id;
  document.querySelectorAll(".links a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + cur));
}, {passive: true});
load();
setInterval(load, 5 * 60 * 1000);   // pick up the next Actions build without a reload
