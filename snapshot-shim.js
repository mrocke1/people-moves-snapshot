/* Serves the dashboard from prerecorded data (read-only snapshot). Replaces fetch('/api/...'). */
(function () {
  var S = window.__SNAP, D = S.data, stamp = (D["/health"] && D["/health"].time_utc) || "";
  function strip(u) { return u.replace(/^\/?api/, "").replace(/([?&])mode=(live|demo)(&|$)/, "$1").replace(/[?&]$/, ""); }
  function params(u) { var o = {}, q = (u.split("?")[1] || "").split("&"); q.forEach(function (kv) { if (kv) { var a = kv.split("="); o[a[0]] = decodeURIComponent((a[1] || "").replace(/\+/g, " ")); } }); return o; }
  function movements(u) {
    var p = params(u), items = D["/movements?ALL"].items.slice();
    var maxT = parseInt(p.max_tier || "3", 10); items = items.filter(function (m) { return (m.seniority_tier || 5) <= maxT; });
    if (p.q) { var q = p.q.toLowerCase(); items = items.filter(function (m) { return JSON.stringify([m.person_name, m.new_role, m.prev_role, m.new_company_display, m.prev_company_display]).toLowerCase().indexOf(q) >= 0; }); }
    ["type", "movement_type", "business_area", "region"].forEach(function (k) { if (p[k]) items = items.filter(function (m) { return String(m[k] || "") === p[k]; }); });
    if (p.days) { var cut = new Date(Date.now() - parseInt(p.days, 10) * 864e5).toISOString().slice(0, 10); items = items.filter(function (m) { return (m.announcement_date || "") >= cut; }); }
    var total = items.length; items = items.slice(0, parseInt(p.limit || "50", 10));
    return Object.assign({}, D["/movements?ALL"], { items: items, total: total });
  }
  window.fetch = function (url, opts) {
    var u = strip(url), d;
    if (opts && opts.method && opts.method !== "GET") return Promise.resolve({ ok: false, statusText: "Read-only snapshot", json: function () { return Promise.resolve({ detail: "This is a read-only snapshot: changes and scans are disabled." }); } });
    if (/^\/movements\?/.test(u)) d = movements(u);
    else if (/^\/export\/preview/.test(u)) { var p = params(u); d = S.previews[p.year + "|" + p.quarter + "|" + p.exclude_zurich]; }
    else d = D[u] !== undefined ? D[u] : D[u.split("&")[0]] !== undefined ? D[u.split("&")[0]] : D[u.split("?")[0] + "?days=30"];
    return Promise.resolve({ ok: d !== undefined, statusText: "not in snapshot: " + u, json: function () { return Promise.resolve(d === undefined ? { detail: "Not available in the read-only snapshot" } : d); } });
  };
  // UI: live only, no scanning; Excel download links -> static files; PowerPoint not published in snapshot
  var st = document.createElement("style"); st.textContent = "#m-demo,#scanbtn{display:none!important}.snapbar{background:#163A5F;color:#fff;padding:6px 14px;font-size:13px}"; document.head.appendChild(st);
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.createElement("div"); b.className = "snapbar"; b.textContent = "Read-only snapshot of live data" + (stamp ? " taken " + stamp.slice(0, 16).replace("T", " ") + " UTC" : "") + ". Public news sources only. Prototype - not reviewed or approved by Zurich. Scan, edit and PowerPoint export are disabled here.";
    document.body.insertBefore(b, document.body.firstChild);
    var busy = false;
    function fix() {
      if (busy) return; busy = true;
      var x = document.getElementById("xxls"), pp = document.getElementById("xppt");
      if (pp && pp.dataset.snap !== "1") { pp.dataset.snap = "1"; pp.removeAttribute("href"); pp.textContent = "PowerPoint export: only in the local app"; pp.style.opacity = .5; }
      if (x) { var y = (document.getElementById("xy") || {}).value, q = (document.getElementById("xq") || {}).value, z = (document.getElementById("xz") || {}).checked;
        var h = "exports/moves_" + y + "_q" + q + "_" + (z ? "excl" : "incl") + "Zurich.xlsx"; if (x.getAttribute("href") !== h) x.setAttribute("href", h); }
      busy = false;
    }
    new MutationObserver(function () { fix(); }).observe(document.getElementById("view") || document.body, { childList: true, subtree: true });
    document.addEventListener("change", function () { setTimeout(fix, 0); });
  });
})();
