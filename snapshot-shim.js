/* Serves the dashboard from prerecorded data (read-only snapshot). Replaces fetch('/api/...'). */
(function () {
  var S = window.__SNAP, D = S.data, stamp = (D["/health"] && D["/health"].time_utc) || "";
  function strip(u) { return u.replace(/^\/?api/, "").replace(/([?&])mode=(live|demo)(&|$)/, "$1").replace(/[?&]$/, ""); }
  function params(u) { var o = {}, q = (u.split("?")[1] || "").split("&"); q.forEach(function (kv) { if (kv) { var a = kv.split("="); o[a[0]] = decodeURIComponent((a[1] || "").replace(/\+/g, " ")); } }); return o; }
  function units(ids) { var set = {}; ids.forEach(function (i) { set[i] = 1; }); (D["/companies"].items || []).forEach(function (c) { if (c.parent_id != null && set[c.parent_id]) set[c.id] = 1; }); return set; }
  function movements(u) {
    var p = params(u), all = D["/movements?ALL"].items, cos = {}; (D["/companies"].items || []).forEach(function (c) { cos[c.id] = c; });
    var maxT = parseInt(p.max_tier || "3", 10), items = all.filter(function (m) { return (m.seniority_tier || 5) <= maxT; });
    function co(k, both) {
      if (!p[k]) return; var ids = units(String(p[k]).split(",").filter(Boolean).map(Number));
      items = items.filter(function (m) { return both ? (ids[m.new_company_id] || ids[m.prev_company_id]) : ids[m[k + "_id"]]; });
    }
    co("company", true); co("prev_company", false); co("new_company", false);
    if (p.person) { var pn = p.person.toLowerCase(); items = items.filter(function (m) { return (m.person_norm || "").indexOf(pn) >= 0; }); }
    if (p.days) { var cut = new Date(Date.now() - parseInt(p.days, 10) * 864e5).toISOString().slice(0, 10); items = items.filter(function (m) { return (m.announcement_date || "") >= cut; }); }
    if (p.date_from) items = items.filter(function (m) { return (m.announcement_date || "") >= p.date_from; });
    if (p.date_to) items = items.filter(function (m) { return (m.announcement_date || "") <= p.date_to; });
    ["region", "business_area", "movement_type", "verification"].forEach(function (k) { if (p[k]) { var vals = String(p[k]).split("|"); items = items.filter(function (m) { return vals.indexOf(m[k]) >= 0; }); } });
    if (p.vacancy) items = items.filter(function (m) { return m.vacancy_status && m.vacancy_status !== "none"; });
    if (p.talent) items = items.filter(function (m) { return m.talent_flag; });
    if (p.kind === "departures") items = items.filter(function (m) { return m.movement_type === "departure" || m.movement_type === "retirement"; });
    if (p.kind === "appointments") items = items.filter(function (m) { return ["external_appointment", "internal_promotion", "internal_move", "appointment_unspecified"].indexOf(m.movement_type) >= 0; });
    if (p.q) {
      (p.q.toLowerCase().match(/[\w'’\-]+/g) || []).slice(0, 6).forEach(function (t) {
        items = items.filter(function (m) {
          function cn(id) { var c = cos[id]; return c ? (c.name + " " + JSON.stringify(c.aliases || [])).toLowerCase() : ""; }
          return [m.person_name, m.new_role, m.prev_role, m.summary, m.new_company_text, m.prev_company_text, m.business_area, m.region, cn(m.new_company_id), cn(m.prev_company_id)].join("\u0001").toLowerCase().indexOf(t) >= 0;
        });
      });
    }
    items.sort(function (a, b) { return (b.announcement_date || "").localeCompare(a.announcement_date || "") || b.id - a.id; });
    var total = items.length, off = parseInt(p.offset || "0", 10), lim = Math.min(parseInt(p.limit || "50", 10), 200);
    return Object.assign({}, D["/movements?ALL"], { items: items.slice(off, off + lim), total: total });
  }
  function articles(u) {
    var p = params(u), A = D["/articles?ALL"], items = A.items.slice();
    if (p.status) items = items.filter(function (a) { return a.status === p.status; });
    if (p.people && p.people !== "false") items = items.filter(function (a) { return a.people_title; });
    if (p.source) { var nm = ((D["/sources"].items || D["/sources"].sources || []).filter(function (x) { return x.key === p.source; })[0] || {}).name; items = items.filter(function (a) { return a.source === nm; }); }
    (((p.q || "").toLowerCase().match(/[\w'’\-]+/g)) || []).slice(0, 5).forEach(function (t) { items = items.filter(function (a) { return (a.title || "").toLowerCase().indexOf(t) >= 0; }); });
    var total = items.length, off = parseInt(p.offset || "0", 10), lim = Math.min(parseInt(p.limit || "100", 10), 300);
    return { items: items.slice(off, off + lim), counts: A.counts, total: total };
  }
  window.fetch = function (url, opts) {
    var u = strip(url), d;
    if (opts && opts.method && opts.method !== "GET") return Promise.resolve({ ok: false, statusText: "Read-only snapshot", json: function () { return Promise.resolve({ detail: "This is a read-only snapshot: changes and scans are disabled." }); } });
    if (/^\/movements\?/.test(u)) d = movements(u);
    else if (/^\/articles\?/.test(u)) d = articles(u);
    else if (/^\/export\/preview/.test(u)) { var p = params(u); d = S.previews[p.year + "|" + p.quarter + "|" + p.exclude_zurich]; }
    else d = D[u] !== undefined ? D[u] : D[u.split("&")[0]] !== undefined ? D[u.split("&")[0]] : D[u.split("?")[0] + "?days=30"];
    return Promise.resolve({ ok: d !== undefined, statusText: "not in snapshot: " + u, json: function () { return Promise.resolve(d === undefined ? { detail: "Not available in the read-only snapshot" } : d); } });
  };
  // UI: live only, no scanning; Excel download links -> static files; PowerPoint not published in snapshot
  var st = document.createElement("style"); st.textContent = "#m-demo,#scanbtn{display:none!important}.snapbar{background:#163A5F;color:#fff;padding:6px 14px;font-size:13px}"; document.head.appendChild(st);
  // Safety net: any click on an /api/export/ link is redirected to the pre-generated file next to this page.
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a") : null; if (!a) return;
    var h = a.getAttribute("href") || ""; var m = h.match(/\/api\/export\/(pptx|xlsx)\?([^#]*)/); if (!m) return;
    var q = {}; m[2].split("&").forEach(function (kv) { var t = kv.split("="); q[t[0]] = t[1]; });
    ev.preventDefault(); location.href = new URL("exports/moves_" + q.year + "_q" + q.quarter + "_" + (q.exclude_zurich === "false" ? "incl" : "excl") + "Zurich." + m[1], document.baseURI).href;
  }, true);
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.createElement("div"); b.className = "snapbar"; b.textContent = "Read-only snapshot of live data" + (stamp ? " taken " + stamp.slice(0, 16).replace("T", " ") + " UTC" : "") + ". Public news sources only. Prototype - not reviewed or approved by Zurich. Scan and editing are disabled here; PowerPoint and Excel exports are pre-generated.";
    document.body.insertBefore(b, document.body.firstChild);
  });
})();
