/* Insurance Executive Intelligence - dashboard (vanilla JS, no external dependencies, no secrets) */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const _qm = new URLSearchParams(location.search).get("mode");
const state = { mode: (["live","demo"].includes(_qm) ? _qm : null) || localStorage.getItem("iei_mode") || "live", meta: null, filters: {}, filterOpts: null, limit: 20 };
const COLORS = { blue: "#2167ae", amber: "#d98e04", teal: "#0a8f8f", green: "#1e8e5a", red: "#c8102e", slate: "#6b7a90" };

async function api(path, opts = {}) {
  const sep = path.includes("?") ? "&" : "?";
  const r = await fetch(`/api${path}${sep}mode=${state.mode}`, { headers: { "Content-Type": "application/json" }, ...opts });
  if (!r.ok) { let d = ""; try { d = (await r.json()).detail } catch (e) { } throw new Error(d || r.statusText); }
  return r.json();
}
function toast(msg, err) { const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = "toast", 5200); }
const fmtD = s => { if (!s) return "-"; const d = new Date(s.length === 10 ? s + "T00:00:00" : s); return isNaN(d) ? s : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) };
const fmtDT = s => { if (!s) return "never"; const d = new Date(s); return d.toLocaleString("en-GB", { timeZone: "Europe/Zurich", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " (CH)"; };

const NAV = [["overview", "Overview", "◧"], ["movements", "Executive movements", "⇄"], ["newswire", "All articles (newswire)", "≣"], ["departures", "Departures & vacancies", "⌛"], ["talent", "Talent market signals", "◎"],
["companies", "Companies & comparison", "▤"], ["network", "Movement network", "⬡"], ["history", "Historical intelligence", "☰"], ["briefing", "Daily briefing", "✉"], ["ops", "Sources & operations", "⚙"], ["about", "Governance & about", "ⓘ"], ["export", "Export report (PowerPoint / Excel)", "⇩"]];

function renderNav(active) {
  $("#nav").innerHTML = NAV.map(([k, l, i]) => `<a href="#/${k}" class="${active === k ? "on" : ""}"><span class="ic">${i}</span>${l}</a>`).join("");
}

/* ---------- shared components ---------- */
function typeClass(m) { return m.movement_type === "departure" || m.movement_type === "retirement" ? "dep" : (m.movement_type === "internal_promotion" ? "promo" : ""); }
function verifPill(m) {
  const v = m.verification;
  if (m.certainty === "speculative") return `<span class="pill hatch" title="${esc(m.verification_detail)}">UNVERIFIED REPORT</span>`;
  return v === "confirmed" ? `<span class="pill green" title="${esc(m.verification_detail)}">✔ Confirmed</span>` : `<span class="pill blue" title="${esc(m.verification_detail)}">Single source</span>`;
}
function card(m) {
  const dep = m.is_departure;
  const flow = dep
    ? `<div class="flow"><span class="co">${esc(m.prev_company_display || "Company not stated")}</span><span class="ar">→</span><span class="co na">${esc(m.next_destination_display || "")}</span></div>`
    : `<div class="flow"><span class="co ${m.prev_company_display ? "" : "na"}">${esc(m.prev_company_display || "Previous employer not stated")}</span><span class="ar">→</span><span class="co new">${esc(m.new_company_display || "")}</span></div>`;
  const role = dep ? m.prev_role : m.new_role;
  const src = (m.sources || [])[0];
  return `<article class="card ${typeClass(m)} ${m.certainty === "speculative" ? "spec" : ""}">
    <div class="eyebrow">${dep ? "GLOBAL LEADERSHIP DEPARTURE" : "GLOBAL LEADERSHIP MOVEMENT"}${m.is_synthetic ? " · SYNTHETIC DEMO" : ""}</div>
    <div class="nm"><a href="#/movement/${m.id}">${esc(m.person_name)}</a></div>
    <div class="role">${esc(role || "Role not stated")}${!dep && m.prev_role ? ` <span class="note">· previously ${esc(m.prev_role)}</span>` : ""}</div>
    ${flow}
    <div class="meta"><span>Movement: <b>${esc(m.type_label)}</b></span><span>Announced: <b>${fmtD(m.announcement_date)}</b></span><span>Effective: <b>${m.effective_date ? fmtD(m.effective_date) : "not stated"}</b></span>
      ${dep ? `<span>Replacement: <b>${esc(m.replacement_display)}</b></span>` : ""}</div>
    <div class="sum"><b>Summary:</b> ${esc(m.summary)}</div>
    <div class="pills">${verifPill(m)}<span class="pill">${esc(m.seniority_label)}</span><span class="pill">${esc(m.business_area)}</span><span class="pill">${esc(m.region)}</span>
      ${m.vacancy_status === "confirmed" ? '<span class="pill red">Vacancy</span>' : m.vacancy_status === "potential" ? '<span class="pill amber">Potential vacancy</span>' : ""}
      ${(m.sources || []).length > 1 ? `<span class="pill teal">${m.sources.length} sources</span>` : ""}</div>
    <div class="src">Source: ${src ? `<a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">View original article ↗</a> <span class="note">(${esc(src.source)}${m.sources.length > 1 ? ` +${m.sources.length - 1} more` : ""})</span>` : "n/a"}
      &nbsp;·&nbsp; <a href="#/movement/${m.id}">Record &amp; audit trail</a></div>
  </article>`;
}
const empty = (t) => `<div class="empty">${t}</div>`;

/* ---------- filters ---------- */
async function ensureFilters() { if (!state.filterOpts) state.filterOpts = await api("/filters"); return state.filterOpts; }
function filterBar(prefix = "f") {
  const o = state.filterOpts, f = state.filters;
  const opt = (arr, cur, val = x => x, lab = x => x) => `<option value="">All</option>` + arr.map(x => `<option value="${esc(val(x))}" ${String(cur) === String(val(x)) ? "selected" : ""}>${esc(lab(x))}</option>`).join("");
  const cos = o.companies.filter(c => c.enabled);
  return `<div class="panel"><div class="filters" id="${prefix}bar">
    <label>Company (any side)<select data-k="company">${opt(cos, f.company, c => c.id, c => c.name)}</select></label>
    <label>Executive name<input type="text" data-k="person" value="${esc(f.person || "")}" placeholder="e.g. Fontaine"></label>
    <label>Previous employer<select data-k="prev_company">${opt(cos, f.prev_company, c => c.id, c => c.name)}</select></label>
    <label>New employer<select data-k="new_company">${opt(cos, f.new_company, c => c.id, c => c.name)}</select></label>
    <label>From date<input type="date" data-k="date_from" value="${esc(f.date_from || "")}"></label>
    <label>To date<input type="date" data-k="date_to" value="${esc(f.date_to || "")}"></label>
    <label>Region<select data-k="region">${opt(["Europe", "North America", "Asia-Pacific", "Latin America", "Middle East & Africa", "Global", "Not stated"], f.region)}</select></label>
    <label>Seniority (up to)<select data-k="max_tier">${opt(Object.entries(o.tiers).filter(([k]) => k <= 3), f.max_tier, x => x[0], x => `${x[0]} · ${x[1]}`)}</select></label>
    <label>Business function<select data-k="business_area">${opt([...new Set([...o.business_areas])], f.business_area)}</select></label>
    <label>Movement type<select data-k="movement_type">${opt(o.movement_types, f.movement_type, x => x.value, x => x.label)}</select></label>
    <label>Verification<select data-k="verification">${opt(o.verifications, f.verification, x => x, x => ({ confirmed: "Confirmed", single_source: "Single source", unverified: "Unverified" }[x]))}</select></label>
    <label>Keyword<input type="text" data-k="q" value="${esc(f.q || "")}" placeholder="role, company, text…"></label>
    <label>&nbsp;<button class="btn sm" id="${prefix}reset">Reset filters</button></label>
  </div></div>`;
}
function bindFilters(prefix, reload) {
  $(`#${prefix}bar`).querySelectorAll("[data-k]").forEach(el => el.addEventListener(el.tagName === "INPUT" && el.type === "text" ? "input" : "change", () => {
    const v = el.value; if (v) state.filters[el.dataset.k] = v; else delete state.filters[el.dataset.k];
    clearTimeout(bindFilters.t); bindFilters.t = setTimeout(() => { state.limit = 20; reload(); }, el.type === "text" ? 250 : 0);
  }));
  $(`#${prefix}reset`).onclick = () => { state.filters = {}; state.limit = 20; reload(true); };
}
const qs = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

/* ---------- charts (inline SVG) ---------- */
function timelineChart(tl) {
  if (!tl.length) return empty("No dated records yet.");
  const W = 560, H = 190, pl = 28, pb = 28, max = Math.max(...tl.map(t => t.appointments + t.departures), 1), bw = Math.min(34, (W - pl) / tl.length - 8);
  const y = v => H - pb - (v / max) * (H - pb - 14);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Weekly movements">`;
  for (let i = 0; i <= max; i += Math.max(1, Math.ceil(max / 4))) s += `<line x1="${pl}" x2="${W}" y1="${y(i)}" y2="${y(i)}" stroke="#e6ebf2"/><text x="${pl - 6}" y="${y(i) + 4}" font-size="10" fill="#617085" text-anchor="end">${i}</text>`;
  tl.forEach((t, i) => {
    const x = pl + 8 + i * ((W - pl) / tl.length);
    s += `<rect x="${x}" y="${y(t.appointments)}" width="${bw}" height="${H - pb - y(t.appointments)}" fill="${COLORS.blue}" rx="2"><title>${t.appointments} appointments, week of ${t.start}</title></rect>`;
    s += `<rect x="${x}" y="${y(t.appointments + t.departures)}" width="${bw}" height="${H - pb - y(t.departures)}" fill="${COLORS.amber}" rx="2"><title>${t.departures} departures, week of ${t.start}</title></rect>`;
    s += `<text x="${x + bw / 2}" y="${H - 10}" font-size="9.5" fill="#617085" text-anchor="middle">${t.start.slice(5)}</text>`;
  });
  return s + `</svg><div class="legend"><span><i style="background:${COLORS.blue}"></i>Appointments</span><span><i style="background:${COLORS.amber}"></i>Departures / retirements</span></div>`;
}
function bars(items, color = COLORS.blue) {
  if (!items.length) return empty("No data.");
  const mx = Math.max(...items.map(i => i.n), 1);
  return items.map(i => `<div class="bar"><div class="lb" title="${esc(i.name)}">${esc(i.name)}</div><div class="tr"><div class="fl" style="width:${i.n / mx * 100}%;background:${color}"></div></div><div class="n">${i.n}</div></div>`).join("");
}
function comparisonChart(items) {
  items = items.filter(i => i.total > 0 || true).sort((a, b) => b.total - a.total);
  const mx = Math.max(...items.map(i => i.total), 1);
  const seg = (v, c, t) => v ? `<div style="width:${v / mx * 100}%;background:${c}" title="${t}: ${v}"></div>` : "";
  return `<div class="legend"><span><i style="background:${COLORS.blue}"></i>External joiners</span><span><i style="background:${COLORS.teal}"></i>Internal moves/promotions</span><span><i style="background:${COLORS.amber}"></i>Departures</span><span><i style="background:${COLORS.slate}"></i>Retirements</span><span><i style="background:${COLORS.red}"></i>Executives moved out to another employer</span></div>` +
    items.map(i => `<div class="bar"><div class="lb">${esc(i.name)}</div><div class="tr" style="height:18px">${seg(i.joiners, COLORS.blue, "External joiners")}${seg(i.internal, COLORS.teal, "Internal")}${seg(i.departures, COLORS.amber, "Departures")}${seg(i.retirements, COLORS.slate, "Retirements")}${seg(i.moved_out, COLORS.red, "Moved out")}</div><div class="n">${i.total}</div></div>`).join("");
}
function networkSvg(net) {
  const N = net.nodes, W = 760, H = 620, cx = W / 2, cy = H / 2, R = 245;
  if (!net.edges.length) return empty("No confirmed external movements between insurers recorded in this window yet. The network fills as external appointments are detected.");
  const pos = {}; N.forEach((n, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N.length; pos[n.id] = { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a }; });
  const mx = Math.max(...net.edges.map(e => e.count));
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:920px" role="img" aria-label="Executive movement network"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${COLORS.blue}"/></marker></defs>`;
  net.edges.forEach(e => {
    const a = pos[e.source], b = pos[e.target]; if (!a || !b) return;
    const mxp = (a.x + b.x) / 2 + (cx - (a.x + b.x) / 2) * .55, myp = (a.y + b.y) / 2 + (cy - (a.y + b.y) / 2) * .55;
    const sh = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1; return { x: p.x + dx / d * 30, y: p.y + dy / d * 30 }; };
    const a2 = sh(a, { x: mxp, y: myp }), b2 = sh(b, { x: mxp, y: myp });
    s += `<path d="M${a2.x},${a2.y} Q${mxp},${myp} ${b2.x},${b2.y}" fill="none" stroke="${COLORS.blue}" stroke-opacity=".55" stroke-width="${2 + e.count / mx * 6}" marker-end="url(#ah)"><title>${esc(N.find(n => n.id === e.source).name)} → ${esc(N.find(n => n.id === e.target).name)}: ${e.count} confirmed external move(s)</title></path>`;
  });
  N.forEach(n => {
    const p = pos[n.id], act = net.edges.some(e => e.source === n.id || e.target === n.id), out = Math.cos(p.a) >= 0;
    s += `<g><circle cx="${p.x}" cy="${p.y}" r="${act ? 15 : 9}" fill="${n.monitored ? (act ? COLORS.blue : "#b8cde6") : COLORS.slate}" stroke="#fff" stroke-width="2"/>
    <text x="${p.x + (out ? 22 : -22)}" y="${p.y + 4}" font-size="${act ? 12.5 : 11}" font-weight="${act ? 700 : 500}" fill="${act ? "#0b1f3a" : "#7a8aa0"}" text-anchor="${out ? "start" : "end"}">${esc(n.name)}</text></g>`;
  });
  return s + "</svg>";
}

/* ---------- digest ---------- */
function miniCard(m) {
  const dep = m.is_departure, role = dep ? m.prev_role : m.new_role, src = (m.sources || [])[0];
  const from = m.prev_company_display, to = dep ? m.next_destination_display : m.new_company_display;
  return `<div class="mini ${typeClass(m)} ${m.certainty === "speculative" ? "spec" : ""}">
    <div class="mtop"><a class="mname" href="#/movement/${m.id}">${esc(m.person_name)}</a> <span class="pill ${dep ? "amber" : m.movement_type === "internal_promotion" ? "teal" : "blue"}">${esc(m.type_label)}</span> ${verifPill(m)}${m.is_synthetic ? ' <span class="pill hatch">SYNTHETIC</span>' : ""}</div>
    <div class="mrole">${esc(role || "Role not stated")}</div>
    <div class="flow sm"><span class="co ${from ? "" : "na"}">${esc(from || "Previous employer not stated")}</span><span class="ar">→</span><span class="co ${dep ? "na" : "new"}">${esc(to || "")}</span></div>
    <div class="note">${esc(m.seniority_label)} · ${esc(m.business_area)}${m.effective_date ? " · effective " + fmtD(m.effective_date) : ""}${dep ? " · " + esc(m.replacement_display) : ""}${m.vacancy_status !== "none" ? " · <b style='color:#c8102e'>vacancy</b>" : ""}</div>
    <div class="note">${src ? `<a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">Original article ↗</a> (${esc(src.source)}${m.sources.length > 1 ? " +" + (m.sources.length - 1) : ""}) · ` : ""}<a href="#/movement/${m.id}">Record &amp; evidence</a></div></div>`;
}
function dayBlock(d) {
  const n = d.movements.length;
  const head = `<div class="dayhead"><div><span class="daylabel">${esc(d.label)}</span> <span class="note">${esc(d.pretty)}</span></div>
    <div class="chips"><span class="pill ${n ? "blue" : ""}">${n} senior movement${n === 1 ? "" : "s"}</span><span class="pill">${d.articles_scanned} articles · ${d.sources_with_articles} source${d.sources_with_articles === 1 ? "" : "s"}</span></div></div>`;
  let body = n ? d.movements.map(miniCard).join("") : `<div class="quiet">No senior movements at monitored companies were recorded for this day${d.articles_scanned ? ` (${d.articles_scanned} articles scanned)` : " — no articles were collected for this day"}.</div>`;
  if (d.leadership_unstructured.length) body += `<div class="sub2"><b>Leadership news at monitored companies — could not be structured from the public excerpt (read the article):</b>${d.leadership_unstructured.map(a => `<div class="li"><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)} ↗</a> <span class="note">${esc(a.source)}</span></div>`).join("")}</div>`;
  if (d.market_people_moves.length) body += `<details class="sub2"><summary>${d.market_people_moves.length} other people-move headline${d.market_people_moves.length === 1 ? "" : "s"} elsewhere in the market (companies outside the watchlist)</summary>${d.market_people_moves.map(a => `<div class="li"><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)} ↗</a> <span class="note">${esc(a.source)}</span></div>`).join("")}</details>`;
  if (d.below_threshold) body += `<div class="note" style="margin-top:6px">${d.below_threshold} junior appointment${d.below_threshold === 1 ? "" : "s"} at monitored companies hidden by the seniority threshold (see All articles).</div>`;
  return `<section class="day">${head}${body}</section>`;
}

/* ---------- views ---------- */
async function viewOverview() {
  const [st, sum, dg, cov] = await Promise.all([api("/stats?days=30"), api("/summary?days=30"), api("/digest?days=7"), api("/coverage")]);
  const kp = (l, v, s, c = "") => `<div class="kpi ${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const todayN = dg.days[0].movements.length, ydayN = dg.days[1].movements.length;
  return `<h1>What happened</h1><p class="sub">Senior leadership movements across ${st.companies_monitored} monitored insurance groups — day by day, newest first (dates are publication dates, Europe/Zurich).</p>
  <div class="covbar"><b>Evidence base:</b> ${cov.total_articles.toLocaleString()} articles from ${cov.sources.filter(x => x.articles).length} public sources, ${cov.earliest ? fmtD(cov.earliest) : "—"} → ${cov.latest ? fmtD(cov.latest) : "—"}. Today: <b>${todayN}</b> · Yesterday: <b>${ydayN}</b> · ${st.records_total} records in total. <a href="#/ops">Coverage &amp; limits →</a></div>
  <div class="kpis">${kp("Confirmed appointments", st.confirmed_appointments, "senior roles, last 30 days", "g")}${kp("Announced departures", st.announced_departures, "incl. retirements, 30 days", "a")}
  ${kp("Leadership vacancies", st.leadership_vacancies, "confirmed or potential (all time)", "r")}${kp("Companies monitored", st.companies_monitored, "configurable watchlist")}
  <div class="kpi t"><div class="l">Last successful scan</div><div class="v sm">${fmtDT(st.last_successful_scan)}</div><div class="s">${st.articles_total.toLocaleString()} articles processed</div></div></div>
  <div class="grid2"><div>
    ${dg.days.map(dayBlock).join("")}
    <div class="panel"><div class="hd"><span>${dg.older_movements} older record${dg.older_movements === 1 ? "" : "s"} before this week</span><a href="#/movements">Browse all executive movements →</a></div></div>
  </div><div>
    <div class="panel"><div class="hd"><h2>Market intelligence summary</h2></div>${summaryHtml(sum)}</div>
    <div class="panel"><h2>Weekly activity (12 weeks)</h2>${timelineChart(st.timeline)}</div>
    <div class="panel"><h2>By business function (30 days)</h2>${bars(st.by_function)}</div>
    <div class="panel"><h2>By region (30 days)</h2>${bars(st.by_region, COLORS.teal)}</div>
  </div></div>`;
}
function summaryHtml(s) {
  return `<p><b>${esc(s.headline)}</b></p>` + (s.bullets.length ? `<ul style="padding-left:18px;margin:6px 0">${s.bullets.map(b => `<li style="margin:5px 0">${esc(b.text)} ${(b.ids || []).slice(0, 4).map(i => `<a href="#/movement/${i}" title="Evidence: record ${i}">[#${i}]</a>`).join(" ")}</li>`).join("")}</ul>` : "") +
    `<p class="note">Method: ${esc(s.method)}. ${esc(s.disclaimer)}</p>`;
}
async function viewMovements(arg, rerender) {
  await ensureFilters();
  const f = { ...state.filters }; const r = await api(`/movements?${qs({ ...f, limit: state.limit })}`);
  const html = `<h1>Executive movements</h1><p class="sub">Chronological feed of senior movements. ${r.total} record(s) match the current filters.</p>${filterBar("mv")}
   <div id="mvlist">${r.items.length ? r.items.map(card).join("") : empty("No movements match these filters.")}</div>
   ${r.items.length < r.total ? `<div class="pager"><button class="btn" id="more">Load more (${r.total - r.items.length} remaining)</button></div>` : ""}`;
  return { html, after() { bindFilters("mv", () => route()); const m = $("#more"); if (m) m.onclick = () => { state.limit += 20; route(); }; } };
}
async function viewDetail(id) {
  const m = await api(`/movements/${id}`);
  const dep = m.is_departure;
  const row = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
  return `<p><a href="#/movements">← All movements</a></p>
  <div class="card ${typeClass(m)} ${m.certainty === "speculative" ? "spec" : ""}" style="border-left-width:6px"><div class="eyebrow">${dep ? "LEADERSHIP DEPARTURE" : "LEADERSHIP MOVEMENT"} · RECORD #${m.id}${m.is_synthetic ? " · SYNTHETIC DEMO" : ""}</div>
   <div class="nm" style="font-size:26px">${esc(m.person_name)}</div><div class="role" style="font-size:15px">${esc((dep ? m.prev_role : m.new_role) || "Role not stated")}</div>
   ${dep ? `<div class="flow"><span class="co">${esc(m.prev_company_display)}</span><span class="ar">→</span><span class="co na">${esc(m.next_destination_display)}</span></div>` :
      `<div class="flow"><span class="co ${m.prev_company_display ? "" : "na"}">${esc(m.prev_company_display || "Previous employer not stated")}</span><span class="ar">→</span><span class="co new">${esc(m.new_company_display)}</span></div>`}
   <div class="pills">${verifPill(m)}<span class="pill">${esc(m.type_label)}</span><span class="pill">${esc(m.seniority_label)}</span>${m.talent_labels.map(t => `<span class="pill amber">${esc(t)}</span>`).join("")}</div></div>
  <div class="grid2"><div>
   <div class="panel"><h2>AI summary <span class="note">(generated from structured, source-grounded fields)</span></h2><p>${esc(m.summary)}</p><h3>Strategic significance</h3><p>${esc(m.significance)}</p></div>
   <div class="panel"><h2>Record</h2><dl class="kv">
     ${row("Executive", esc(m.person_name))}${row("Previous company", esc(m.prev_company_display || "Not stated in source"))}${row("Previous role", esc(m.prev_role || "Not stated in source"))}
     ${row("New company", esc(m.new_company_display || (dep ? m.next_destination_display : "Not stated")))}${row("New role", esc(m.new_role || (dep ? m.next_destination_display : "Not stated")))}
     ${row("Movement type", esc(m.type_label))}${row("Announcement date", fmtD(m.announcement_date) + ' <span class="note">(publication date of first source)</span>')}${row("Effective date", m.effective_date ? fmtD(m.effective_date) : "Not stated in source")}
     ${row("Region", esc(m.region))}${row("Business area", esc(m.business_area))}${row("Seniority", `Tier ${m.seniority_tier} · ${esc(m.seniority_label)}`)}
     ${dep ? row("Replacement", esc(m.replacement_display)) : row("Succeeds", esc(m.predecessor_name || "Not stated in source"))}
     ${row("Vacancy status", esc(m.vacancy_status))}${row("Verification", `${esc(m.verification)} — ${esc(m.verification_detail)}`)}${row("Extraction method", esc(m.extraction_method))}</dl></div>
  </div><div>
   <div class="panel"><h2>Evidence from the source</h2>${m.evidence ? `<blockquote class="quote">“${esc(m.evidence)}”</blockquote><p class="note">Sentence from the public feed text that this record was extracted from. Every name, role and employer in the record was checked to appear literally in the source text. Anything not in the source is shown as “not stated”.</p>` : '<p class="note">No evidence sentence stored.</p>'}</div>
   <div class="panel"><h2>Sources (${m.sources.length})</h2>${m.sources.map(s => `<p style="margin:6px 0"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a><br><span class="note">${esc(s.source)} · ${fmtD(s.published)} · ${esc(s.role)}${s.official ? " · official" : ""}</span></p>`).join("")}</div>
   <div class="panel"><h2>Audit trail</h2><div class="timeline">${m.events.map(e => `<div class="ev ${esc(e.event_type)}"><b>${esc(e.event_type)}</b> <span class="note">${fmtDT(e.ts)}</span><br>${esc(e.detail)}</div>`).join("")}</div></div>
  </div></div>`;
}
async function viewNewswire() {
  const f = state.nw = state.nw || { q: "", status: "", people: "" };
  const qsx = qs(Object.fromEntries(Object.entries({ q: f.q, status: f.status, people: f.people ? "true" : "", limit: 150 }).filter(([k, v]) => v)));
  const r = await api(`/articles?${qsx}`);
  const chip = st => ({ processed: "green", needs_review: "amber", below_threshold: "", not_monitored: "", irrelevant: "" }[st] ?? "");
  const lab = { processed: "movement recorded", needs_review: "needs review", below_threshold: "junior - hidden", not_monitored: "no watchlist company", irrelevant: "no leadership news" };
  return { html: `<h1>All articles (newswire)</h1><p class="sub">Every article collected from the permitted public feeds — nothing is hidden. ${r.total.toLocaleString()} match.</p>
  <div class="panel"><div class="filters"><label>Search title / excerpt<input type="text" id="nwq" value="${esc(f.q)}" placeholder="e.g. Allianz, CFO, retire"></label>
   <label>Outcome<select id="nws"><option value="">All</option>${["processed", "needs_review", "below_threshold", "not_monitored", "irrelevant"].map(x => `<option value="${x}" ${f.status === x ? "selected" : ""}>${lab[x]}</option>`).join("")}</select></label>
   <label>Headline type<select id="nwp"><option value="">All headlines</option><option value="1" ${f.people ? "selected" : ""}>People-move headlines only</option></select></label></div>
   <div class="legend">${r.counts.map(c => `<span><span class="pill ${chip(c.status)}">${esc(lab[c.status] || c.status)}: ${c.n.toLocaleString()}</span></span>`).join("")}</div>
   <div class="tablewrap"><table><thead><tr><th>Published</th><th>Source</th><th>Headline</th><th>Outcome</th></tr></thead><tbody>${r.items.map(a => `<tr><td style="white-space:nowrap">${fmtD(a.local_date)}</td><td>${esc(a.source)}</td><td><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)} ↗</a>${a.reason ? `<div class="note">${esc(a.reason)}</div>` : ""}</td><td><span class="pill ${chip(a.status)}">${esc(lab[a.status] || a.status)}</span></td></tr>`).join("") || '<tr><td colspan=4 class="note">No articles match.</td></tr>'}</tbody></table></div></div>`,
    after() { let t; $("#nwq").oninput = e => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; route(); }, 400); }; $("#nws").onchange = e => { f.status = e.target.value; route(); }; $("#nwp").onchange = e => { f.people = e.target.value; route(); }; const i = $("#nwq"); i.focus && i.focus(); } };
}
async function viewDepartures() {
  const tab = state.depTab || "dep";
  const [d, v] = await Promise.all([api("/departures"), api("/vacancies")]);
  const list = tab === "dep" ? d.items : v.items;
  return { html: `<h1>Departures &amp; vacancies</h1><p class="sub">Publicly announced departures and the senior positions they leave open.</p>
   <div class="tabs"><button data-t="dep" class="${tab === "dep" ? "on" : ""}">Leadership departures (${d.items.length})</button><button data-t="vac" class="${tab === "vac" ? "on" : ""}">Leadership vacancies (${v.items.length})</button></div>
   ${tab === "vac" ? `<div class="disc">A <b>confirmed</b> vacancy means the source reports an open search/interim arrangement. A <b>potential</b> vacancy means a senior departure was announced and no successor has been named in the sources collected so far.</div>` : ""}
   ${list.length ? list.map(card).join("") : empty("None recorded.")}`, after() { document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { state.depTab = b.dataset.t; route(); }); } };
}
async function viewTalent() {
  const o = await api("/opportunities");
  return `<h1>Potential talent market opportunities</h1><p class="sub">Publicly reported developments that may be relevant to understanding the availability of senior insurance leadership capability.</p>
  <div class="disc"><b>Safeguards.</b> ${esc(o.disclaimer)} No individual scores, no inferred motivations, no private or contact information. Unverified reports are excluded.</div>
  ${o.categories.length ? o.categories.map(c => `<div class="panel"><h2>${esc(c.label)} <span class="pill">${c.items.length}</span></h2>${c.items.map(m => `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b><a href="#/movement/${m.id}">${esc(m.person_name)}</a></b> — ${esc(m.prev_role || "senior role")} at ${esc(m.prev_company_display)}<br><span class="note">${fmtD(m.announcement_date)} · ${esc(m.business_area)} · ${esc(m.significance)}</span></div>`).join("")}</div>`).join("") : empty("No qualifying public developments recorded.")}`;
}
async function viewCompanies() {
  const [c, cmp] = await Promise.all([api("/companies"), api("/comparison?days=365")]);
  const act = c.items.filter(x => x.enabled), res = c.items.filter(x => !x.enabled);
  const byId = {}; c.items.forEach(x => byId[x.id] = x);
  const pg = x => { try { return JSON.parse(x.peer_groups || "[]"); } catch (e) { return []; } };
  const rowh = x => `<tr><td><b>${esc(x.name)}</b>${x.is_home ? ' <span class="pill blue">home</span>' : ""}${x.parent_id && byId[x.parent_id] ? ` <span class="pill">unit of ${esc(byId[x.parent_id].name)}</span>` : ""}<div class="note">${esc(x.country || "")} · ${esc(x.type || "")}</div>${pg(x).length ? `<div class="note"><b>Peer group:</b> ${esc(pg(x).join("; "))}</div>` : ""}</td><td style="max-width:360px">${esc(x.rationale)}</td>
    <td>${x.assets_2024_usd_bn ? "$" + x.assets_2024_usd_bn + "bn" : "<span class='note'>n/a in source</span>"}${x.npw_2021_usd_bn ? "<br><span class='note'>NPW 2021 $" + x.npw_2021_usd_bn + "bn</span>" : ""}</td>
    <td class="note" style="max-width:280px">${esc(x.aliases.map(a => a.replace(/^[=?]/, "")).slice(0, 8).join(", "))}${x.exclusions.length ? `<br><b>Never merged with:</b> ${esc(x.exclusions.join(", "))}` : ""}</td><td>${x.records}</td>
    <td><button class="btn sm" data-tog="${x.id}" data-en="${x.enabled ? 0 : 1}">${x.enabled ? "Disable" : "Enable"}</button></td></tr>`;
  return { html: `<h1>Companies &amp; comparison</h1><p class="sub">Watchlist of ${act.length} monitored groups (configurable). Volumes reflect publicly reported senior movements in the last 12 months.</p>
  <div class="panel"><h2>Company comparison · publicly reported movements (12 months)</h2>${comparisonChart(cmp.items)}<p class="note">Counts depend on source coverage and are not a measure of true turnover.</p></div>
  <div class="panel"><div class="hd"><h2>Monitored watchlist</h2><button class="btn sm" id="addco">+ Add company</button></div><div class="disc">${esc(c.metrics_source)} The watchlist is Zurich plus the peer list supplied by the business (Zurich official peers per the 2025 annual report, additional global insurers, specialty &amp; emerging insurers). Business units such as AXA XL or Allianz Commercial are tracked separately and also roll up into their parent group. Reserve candidates below are not on the supplied list and can be enabled.</div>
   <div class="tablewrap"><table><thead><tr><th>Company</th><th>Why included</th><th>Size reference</th><th>Recognised names</th><th>Records</th><th></th></tr></thead><tbody>${act.map(rowh).join("")}</tbody></table></div></div>
  <div class="panel"><h2>Reserve candidates (disabled)</h2><div class="tablewrap"><table><tbody>${res.map(rowh).join("")}</tbody></table></div></div>
  <div class="panel" id="addform" style="display:none"><h2>Add company</h2><div class="filters"><label>Name<input type="text" id="nc-name"></label><label>Aliases (comma-separated; prefix = for case-sensitive)<input type="text" id="nc-al"></label>
   <label>Never-merge names (comma-separated)<input type="text" id="nc-ex"></label><label>Region<input type="text" id="nc-reg"></label><label>&nbsp;<button class="btn primary" id="nc-save">Save</button></label></div></div>`,
    after() {
      document.querySelectorAll("[data-tog]").forEach(b => b.onclick = async () => { await api(`/companies/${b.dataset.tog}`, { method: "PATCH", body: JSON.stringify({ enabled: b.dataset.en === "1" }) }); state.filterOpts = null; route(); });
      $("#addco").onclick = () => $("#addform").style.display = "block";
      $("#nc-save").onclick = async () => { const split = s => s.split(",").map(x => x.trim()).filter(Boolean); try { await api("/companies", { method: "POST", body: JSON.stringify({ name: $("#nc-name").value, aliases: split($("#nc-al").value), exclusions: split($("#nc-ex").value), region: $("#nc-reg").value }) }); state.filterOpts = null; toast("Company added"); route(); } catch (e) { toast(e.message, 1); } };
    }
  };
}
async function viewNetwork() {
  const net = await api("/network?days=365");
  return `<h1>Executive movement network</h1><p class="sub">Confirmed external appointments between insurers over the last 12 months. Line thickness = number of executives; arrow = direction of travel.</p>
  <div class="panel netwrap">${networkSvg(net)}<p class="note">${esc(net.note)}</p>${net.edges.length ? `<table><thead><tr><th>From</th><th>To</th><th>Executives</th><th>Records</th></tr></thead><tbody>${net.edges.map(e => `<tr><td>${esc(net.nodes.find(n => n.id === e.source).name)}</td><td>${esc(net.nodes.find(n => n.id === e.target).name)}</td><td>${e.count}</td><td>${e.movement_ids.map(i => `<a href="#/movement/${i}">#${i}</a>`).join(" ")}</td></tr>`).join("")}</tbody></table>` : ""}</div>`;
}
async function viewHistory() {
  await ensureFilters();
  const f = { ...state.filters, max_tier: state.filters.max_tier || 3 };
  const r = await api(`/movements?${qs({ ...f, limit: 200 })}`);
  return { html: `<h1>Historical intelligence</h1><p class="sub">Searchable archive of all recorded movements (${r.total} match).</p>${filterBar("hs")}
  <div class="panel"><div class="hd"><span class="note">Showing ${r.items.length} of ${r.total}</span><button class="btn sm" id="csv">Export CSV</button></div><div class="tablewrap"><table><thead><tr><th>Announced</th><th>Executive</th><th>Movement</th><th>From → To</th><th>Role</th><th>Function</th><th>Verification</th><th></th></tr></thead><tbody>
  ${r.items.map(m => `<tr><td>${fmtD(m.announcement_date)}</td><td><b><a href="#/movement/${m.id}">${esc(m.person_name)}</a></b></td><td>${esc(m.type_label)}</td><td>${esc(m.prev_company_display || "—")} → ${esc(m.is_departure ? "n/a" : m.new_company_display)}</td><td>${esc(m.is_departure ? m.prev_role : m.new_role)}</td><td>${esc(m.business_area)}</td><td>${m.certainty === "speculative" ? "unverified" : esc(m.verification)}</td><td>${(m.sources[0] ? `<a href="${esc(m.sources[0].url)}" target="_blank" rel="noopener noreferrer">source ↗</a>` : "")}</td></tr>`).join("")}</tbody></table></div></div>`,
    after() {
      bindFilters("hs", () => route());
      $("#csv").onclick = () => { const rows = [["id", "announced", "executive", "type", "previous_company", "previous_role", "new_company", "new_role", "effective", "verification", "source"]].concat(r.items.map(m => [m.id, m.announcement_date, m.person_name, m.type_label, m.prev_company_display, m.prev_role, m.new_company_display, m.new_role, m.effective_date, m.verification, (m.sources[0] || {}).url]));
        const csv = rows.map(r => r.map(x => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `movements-${state.mode}.csv`; a.click(); }
    }
  };
}
async function viewBriefing() {
  const [pv, hist, rec] = await Promise.all([api("/briefing/preview?since_hours=" + (state.briefHours || 720)), api("/briefings"), api("/recipients")]);
  const m = state.meta;
  return { html: `<h1>Daily intelligence briefing</h1><p class="sub">Generated every day at <b>09:00 Europe/Zurich</b> (daylight-saving aware) from records discovered since the previous successful briefing.</p>
  <div class="disc"><b>Safe by default:</b> nothing is emailed unless <code>IEI_EMAIL_SEND_ENABLED=1</code>, Microsoft Graph credentials are configured, mode is Live and recipients are individually <i>approved</i>. Current state: send ${m.email.send_enabled ? "ENABLED" : "disabled"} · Graph ${m.email.graph_configured ? "configured" : "not configured"} → <b>all sends are dry runs</b> unless all conditions are met.</div>
  <div class="grid2"><div class="panel"><div class="hd"><h2>Email preview</h2><span>Period: <select id="bh"><option value="48">last 48 h</option><option value="168">last 7 days</option><option value="720">last 30 days</option></select></span></div>
   <p class="note"><b>Subject:</b> ${esc(pv.subject)} · ${pv.count} movement(s)</p><iframe class="mail" id="mailframe" sandbox></iframe>
   <p><button class="btn" id="bgen">Save this briefing</button> <button class="btn primary" id="bsend">Dry-run send (no email leaves the system)</button></p></div>
  <div><div class="panel"><h2>Recipients</h2>${rec.items.length ? `<table><tbody>${rec.items.map(r => `<tr><td>${esc(r.email)}</td><td>${r.approved_for_send ? '<span class="pill green">approved</span>' : '<span class="pill">not approved</span>'}</td><td><button class="btn sm" data-ap="${r.id}" data-v="${r.approved_for_send ? 0 : 1}">${r.approved_for_send ? "Revoke" : "Approve"}</button> <button class="btn sm" data-rm="${r.id}">✕</button></td></tr>`).join("")}</tbody></table>` : '<p class="note">No recipients configured.</p>'}
   <div style="display:flex;gap:6px;margin-top:8px"><input type="email" id="rcpt" placeholder="name@example.com"><button class="btn" id="radd">Add</button></div><p class="note">New recipients are <b>not approved</b> for sending until explicitly approved.</p></div>
  <div class="panel"><h2>Briefings &amp; delivery log</h2><table><thead><tr><th>Date</th><th>Status</th><th>Detail</th></tr></thead><tbody>${hist.items.map(b => `<tr><td>${esc(b.briefing_date)} <a href="/api/briefings/${b.id}/html?mode=${state.mode}" target="_blank">view</a> <button class="btn sm" data-bs="${b.id}">dry-run</button></td><td><span class="pill ${b.status === "sent" ? "green" : b.status === "failed" ? "red" : ""}">${esc(b.status)}</span></td><td class="note">${esc(b.detail || "")}</td></tr>`).join("") || '<tr><td colspan=3 class="note">None yet.</td></tr>'}</tbody></table>
   ${hist.log.length ? `<h3 style="margin-top:12px">Email log</h3><table><tbody>${hist.log.slice(0, 8).map(l => `<tr><td class="note">${fmtDT(l.ts)}</td><td>${esc(l.recipient)}</td><td><span class="pill ${l.status === "sent" ? "green" : l.status === "failed" ? "red" : "amber"}">${esc(l.status)}</span></td><td class="note">${esc(l.detail)}</td></tr>`).join("")}</tbody></table>` : ""}</div></div></div>`,
    after() {
      $("#mailframe").srcdoc = pv.html; $("#bh").value = String(state.briefHours || 720); $("#bh").onchange = e => { state.briefHours = +e.target.value; route(); };
      $("#bgen").onclick = async () => { const r = await api(`/briefing/generate?since_hours=${state.briefHours || 720}`, { method: "POST" }); toast(`Briefing #${r.briefing_id} saved (${r.count} movements)`); route(); };
      $("#bsend").onclick = async () => { const r = await api(`/briefing/generate?since_hours=${state.briefHours || 720}`, { method: "POST" }); const s = await api(`/briefing/${r.briefing_id}/send?dry_run=true`, { method: "POST" }); toast(`Dry run: ${s.detail || s.status}`); route(); };
      document.querySelectorAll("[data-bs]").forEach(b => b.onclick = async () => { const s = await api(`/briefing/${b.dataset.bs}/send?dry_run=true`, { method: "POST" }); toast(`${s.status}: ${s.detail || ""}`); route(); });
      $("#radd").onclick = async () => { try { await api("/recipients", { method: "POST", body: JSON.stringify({ email: $("#rcpt").value }) }); route(); } catch (e) { toast(e.message, 1); } };
      document.querySelectorAll("[data-ap]").forEach(b => b.onclick = async () => { await api(`/recipients/${b.dataset.ap}`, { method: "PATCH", body: JSON.stringify({ email: "x@x.x", approved_for_send: b.dataset.v === "1" }) }); route(); });
      document.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { await api(`/recipients/${b.dataset.rm}`, { method: "DELETE" }); route(); });
    }
  };
}
async function viewOps() {
  const [src, sc, art, h, au, cov] = await Promise.all([api("/sources"), api("/scans?limit=15"), api("/articles?status=needs_review&limit=40"), api("/health"), api("/audit?limit=25"), api("/coverage")]);
  const pillS = s => `<span class="pill ${s === "ok" ? "green" : s === "partial" ? "amber" : s === "failed" || s === "error" ? "red" : ""}">${esc(s)}</span>`;
  const review = art.items.slice(0, 15);
  return { html: `<h1>Sources &amp; operations</h1><p class="sub">Source monitoring, scan history, errors and system health. System status: ${pillS(h.status === "ok" ? "ok" : "partial")} · ${h.last_scan && h.last_scan.status === "running" ? "<b>scan running…</b> · " : ""}scheduler ${h.scheduler.running ? "running" : "not running"} · timezone ${esc(h.scheduler.timezone)} · briefing ${esc(h.scheduler.briefing_time)}${h.scheduler.next_runs ? ` · next briefing ${fmtDT(h.scheduler.next_runs.briefing)}` : ""}</p>
  <div class="panel"><div class="hd"><h2>Coverage — what the evidence base actually contains</h2><button class="btn sm" id="backfill">⏪ Backfill history (all sources, ~3 min)</button></div>
   <p class="note">${esc(cov.note)}</p><div class="tablewrap"><table><thead><tr><th>Source</th><th>Articles</th><th>Earliest</th><th>Latest</th><th>With a movement</th></tr></thead><tbody>${cov.sources.filter(x => x.enabled).map(x => `<tr><td>${esc(x.name)}</td><td>${x.articles.toLocaleString()}</td><td>${fmtD(x.earliest)}</td><td>${fmtD(x.latest)}</td><td>${x.processed}</td></tr>`).join("")}</tbody></table></div></div>
  <div class="panel"><h2>Monitored sources</h2><div class="tablewrap"><table><thead><tr><th>Source</th><th>Status</th><th>Last checked</th><th>Last success</th><th>Items</th><th>Access method &amp; limitations</th></tr></thead><tbody>
  ${src.items.map(s => `<tr><td><b>${esc(s.name)}</b><br><span class="note">${esc(s.type)}</span></td><td>${s.enabled ? (s.last_error ? `<span class="pill red">error</span><div class="note">${esc(s.last_error)}</div>` : (s.last_success ? '<span class="pill green">healthy</span>' : '<span class="pill">not yet checked</span>')) : '<span class="pill">disabled</span>'}</td><td>${fmtDT(s.last_checked)}</td><td>${fmtDT(s.last_success)}</td><td>${s.last_item_count ?? "—"}</td><td class="note" style="max-width:420px">${esc(s.access_note)}</td></tr>`).join("")}</tbody></table></div></div>
  <div class="panel"><h2>Scan history</h2><div class="tablewrap"><table><thead><tr><th>#</th><th>Started</th><th>Trigger</th><th>Status</th><th>Articles</th><th>New</th><th>Relevant</th><th>Created</th><th>Updated</th><th>Errors / per-source</th></tr></thead><tbody>
  ${sc.items.map(s => `<tr><td>${s.id}</td><td>${fmtDT(s.started)}</td><td>${esc(s.trigger)}</td><td>${pillS(s.status)}</td><td>${s.articles_seen}</td><td>${s.new_articles}</td><td>${s.relevant}</td><td>${s.movements_created}</td><td>${s.movements_updated}</td><td class="note">${s.sources.map(x => `${esc(x.source_key)}: ${x.status === "ok" ? x.items + " items" : "<b style='color:#c8102e'>" + esc(x.error) + "</b>"}`).join("<br>")}${s.note ? "<br>" + esc(s.note) : ""}</td></tr>`).join("") || '<tr><td colspan=10 class="note">No scans yet.</td></tr>'}</tbody></table></div></div>
  <div class="grid2"><div class="panel"><h2>Article outcomes</h2><p>${cov.by_status.map(c => `<span class="pill ${c.status === "processed" ? "green" : c.status === "needs_review" ? "amber" : ""}">${esc(c.status)}: ${c.n}</span>`).join(" ")}</p>
   <h3>Leadership articles at monitored companies needing a human read</h3>${review.map(a => `<p style="margin:6px 0"><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)} ↗</a><br><span class="note">${esc(a.status)} — ${esc(a.reason || "")}</span></p>`).join("") || '<p class="note">None.</p>'}</div>
  <div class="panel"><h2>Audit log</h2>${au.items.map(a => `<p class="note" style="margin:4px 0">${fmtDT(a.ts)} · <b>${esc(a.actor)}</b> · ${esc(a.action)} · ${esc(a.detail)}</p>`).join("")}</div></div>`,
    after() { const b = $("#backfill"); if (b) b.onclick = async () => { b.disabled = true; try { const r = await api("/scan?backfill=true", { method: "POST" }); toast(r.message || "Started"); } catch (e) { toast(e.message, 1); } setTimeout(route, 4000); }; } };
}
async function viewExport() {
  const now = new Date(); const yrs = []; for (let y = now.getFullYear(); y >= now.getFullYear() - 3; y--) yrs.push(y);
  const q0 = Math.max(1, Math.ceil((now.getMonth() + 1) / 3));
  const html = `<h1>Export report</h1><p class="sub">Download the quarter as a Zurich-branded PowerPoint (same layout as the “People Moves in Insurance” report) or as an Excel workbook (same columns as the Q3 master). Built only from the stored, confirmed movement records — nothing is added by hand.</p>
  <div class="panel"><div class="hd"><h2>1. Choose the period</h2></div>
  <div class="filters"><label>Year <select id="xy">${yrs.map(y => `<option>${y}</option>`).join("")}</select></label>
  <label>Period <select id="xq"><option value="1">Q1 (Jan–Mar)</option><option value="2">Q2 (Apr–Jun)</option><option value="3">Q3 (Jul–Sep)</option><option value="4">Q4 (Oct–Dec)</option><option value="0">Full year</option></select></label>
  <label class="chk"><input type="checkbox" id="xz" checked> Exclude Zurich moves (as in the Q3 report)</label></div>
  <div id="xprev" class="disc">Loading preview…</div></div>
  <div class="panel"><div class="hd"><h2>2. Download</h2></div>
  <p><a class="btn" id="xppt" href="#">⇩ Export PowerPoint (.pptx)</a> &nbsp; <a class="btn" id="xxls" href="#">⇩ Export Excel (.xlsx)</a></p>
  <p class="disc">The deck has: title, global view, changes by function, notable appointments, about the dataset, and an appendix listing every record. Open the file and check it before sharing — counts depend on what the public news feeds reported, so they are a floor, not the whole market.</p></div>`;
  return { html, after() {
    $("#xq").value = String(q0);
    const upd = async () => {
      const y = $("#xy").value, q = $("#xq").value, z = $("#xz").checked;
      const qs = `year=${y}&quarter=${q}&exclude_zurich=${z}&mode=${state.mode}`;
      $("#xxls").href = `exports/moves_${y}_q${q}_${z ? "excl" : "incl"}Zurich.xlsx`; $("#xppt").href = `exports/moves_${y}_q${q}_${z ? "excl" : "incl"}Zurich.pptx`;
      try {
        const p = await api(`/export/preview?year=${y}&quarter=${q}&exclude_zurich=${z}`);
        $("#xprev").innerHTML = `<b>${esc(p.label)}</b>: ${p.total} confirmed moves (${p.appointments} appointments — ${p.internal} internal, ${p.external} external, ${p.origin_not_stated} origin not stated — and ${p.exits} exits/step-downs; ${p.board} board). ${p.excluded_zurich ? p.excluded_zurich + " Zurich-related record(s) excluded. " : ""}<br><b>Coverage:</b> ${esc(p.coverage_note)}${p.demo ? '<br><b style="color:#c00">DEMO mode: synthetic data.</b>' : ""}`;
      } catch (e) { $("#xprev").textContent = "Preview failed: " + e.message; }
    };
    ["#xy", "#xq", "#xz"].forEach(i => $(i).onchange = upd); upd();
  } };
}

async function viewAbout() {
  const m = state.meta;
  return `<h1>Governance &amp; about</h1><div class="panel"><h2>${esc(m.app)} — ${esc(m.subtitle)}</h2><p>Version ${esc(m.version)} · extraction engine: <b>${esc(m.extractor)}</b> · auth mode: <b>${esc(m.auth_mode)}</b></p>
  <h3>Responsible-use principles</h3><ul><li>Only publicly reported information from permitted sources (public RSS feeds); robots.txt respected; no paywall or CAPTCHA circumvention.</li><li>Every record links to its source and carries an audit trail (discovered → verified → updated).</li><li>Missing facts are never invented: “Next destination not publicly announced.” / “Replacement not yet announced.”</li><li>Rumours are labelled <b>unverified</b> and never presented as facts.</li><li>No individual scoring, no inference of availability or motivation, no private profiles or contact data.</li><li>Live and demo data are stored in separate databases.</li></ul>
  <h3>Status</h3><p>Prototype. Not reviewed or approved by Zurich Security, Legal, Data Protection or IT. See <code>docs/</code> for the production-readiness checklist.</p></div>`;
}

/* ---------- router ---------- */
async function route() {
  const hash = location.hash.replace(/^#\//, "") || "overview"; const [page, arg] = hash.split("/");
  renderNav(page === "movement" ? "movements" : page);
  const v = $("#view"); v.innerHTML = '<div class="empty">Loading…</div>';
  try {
    let out;
    switch (page) {
      case "overview": out = await viewOverview(); break;
      case "movements": await ensureFilters(); out = await viewMovements(); break;
      case "movement": out = await viewDetail(arg); break;
      case "newswire": out = await viewNewswire(); break;
      case "departures": out = await viewDepartures(); break;
      case "talent": out = await viewTalent(); break;
      case "companies": out = await viewCompanies(); break;
      case "network": out = await viewNetwork(); break;
      case "history": out = await viewHistory(); break;
      case "briefing": out = await viewBriefing(); break;
      case "ops": out = await viewOps(); break;
      case "about": out = await viewAbout(); break;
      case "export": out = await viewExport(); break;
      default: out = empty("Page not found.");
    }
    if (typeof out === "string") v.innerHTML = out; else { v.innerHTML = out.html; out.after && out.after(); }
  } catch (e) { v.innerHTML = `<div class="empty"><b>Something went wrong.</b><br>${esc(e.message)}</div>`; }
  window.scrollTo(0, 0); $("#side").classList.remove("open");
}
async function loadMeta() {
  state.meta = await api("/meta"); const b = $("#banner"); b.textContent = state.meta.banner; b.className = "banner" + (state.mode === "demo" ? " demo" : "");
  $("#ver").textContent = "v" + state.meta.version; $("#m-live").classList.toggle("on", state.mode === "live"); $("#m-demo").classList.toggle("on", state.mode === "demo");
  const st = await api("/stats?days=30"); $("#lastscan").textContent = "Last successful scan: " + fmtDT(st.last_successful_scan);
}
document.querySelectorAll(".modeswitch button").forEach(b => b.onclick = async () => { state.mode = b.dataset.m; localStorage.setItem("iei_mode", state.mode); state.filterOpts = null; state.filters = {}; await loadMeta(); route(); });
$("#gsearch").onsubmit = e => { e.preventDefault(); state.filters = { q: $("#gq").value.trim() }; if (!state.filters.q) state.filters = {}; location.hash = "#/history"; route(); };
$("#scanbtn").onclick = async () => {
  const b = $("#scanbtn"); b.disabled = true; b.innerHTML = '<span class="spin"></span>Scanning…';
  try {
    const r = await api("/scan", { method: "POST" });
    const s = r.stats || {};
    toast(`Scan ${r.status}: ${r.seen} articles checked · ${s.new_articles || 0} new · ${s.created || 0} new movement(s) · ${s.updated || 0} updated${r.errors ? " · " + r.errors + " source error(s) (see Operations)" : ""}`, r.status === "failed");
    state.filterOpts = null; await loadMeta(); route();
  } catch (e) { toast("Scan failed: " + e.message, 1); }
  b.disabled = false; b.innerHTML = "⚡ Scan now";
};
window.addEventListener("hashchange", route);
loadMeta().then(route);
