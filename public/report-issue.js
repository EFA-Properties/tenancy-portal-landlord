/*!
 * Report an issue. Drop-in support button for P3 Technologies platforms.
 * Master copy lives in P3-Technologies-Renew/p3-site at support/report-issue.js. Each platform keeps its own copy
 * (so strict Content Security Policies only need 'self' for scripts) and allows this in connect-src:
 *   https://tcccmaxectreolbtvapw.supabase.co
 *
 * <script src="/report-issue.js" data-product="pb" data-brand="Portfolio Buddy" data-accent="#121317" defer></script>
 *   data-product  nexus | renewpath | mcp | tenancy | mll | mwa | pb | dulysign | diarypath | p3site | other
 *   data-brand    name shown in the panel (defaults from product)
 *   data-accent   button colour
 *   data-position right (default) | left
 *   data-button   "off" to hide the floating button and only open from links/buttons with data-report-issue
 *   data-return   public page the customer's ticket link should open on (defaults to this site's home page)
 *   data-offset   extra px to lift the button off the bottom (e.g. above a cookie bar)
 *   data-exclude  regular expression of paths where the button is hidden (e.g. "^/(sign|book)" for client-facing pages)
 * JS: window.ReportIssue.open(), window.ReportIssue.identify({ name, email, firm })
 * Any element with data-report-issue opens the panel when clicked.
 * A link ending ?report_ticket=TOKEN opens the customer's ticket on load.
 */
(function () {
  "use strict";
  if (window.ReportIssue) return;
  var API = "https://tcccmaxectreolbtvapw.supabase.co/functions/v1/p3-support";
  var me = document.currentScript || document.querySelector('script[src*="report-issue"]');
  var ds = (me && me.dataset) || {};
  var NAMES = { nexus: "Nexus CRM", renewpath: "RenewPath", mcp: "My Customer Portal", tenancy: "Tenancy Portal", mll: "My Lasting Legacy",
    mwa: "My Will Account", pb: "Portfolio Buddy", dulysign: "DulySign", diarypath: "DiaryPath", p3site: "P3 Technologies", other: "Support" };
  var product = NAMES[ds.product] ? ds.product : "other";
  var brand = ds.brand || NAMES[product];
  var accent = /^#[0-9a-f]{3,8}$/i.test(ds.accent || "") ? ds.accent : "#1f2430";
  var side = ds.position === "left" ? "left" : "right";
  var offset = Math.max(0, Math.min(400, parseInt(ds.offset || "0", 10) || 0));
  var returnUrl = ds["return"] || (location.origin + "/");
  var exclude = null; try { if (ds.exclude) exclude = new RegExp(ds.exclude); } catch (e) {}
  var who = {};

  var CATS = [["broken", "Something is broken"], ["signin", "Can't sign in"], ["data", "Data looks wrong"], ["billing", "Billing or account"], ["feature", "Feature request"], ["question", "Question"]];
  var URG = [["low", "Low, no rush"], ["normal", "Normal"], ["high", "High, slowing me down"], ["critical", "Critical, I can't work"]];
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var store = {
    get: function () { try { return JSON.parse(localStorage.getItem("report-issue") || "{}"); } catch (e) { return {}; } },
    set: function (v) { try { localStorage.setItem("report-issue", JSON.stringify(v)); } catch (e) {} }
  };

  var CSS = ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}" +
    ".fab{position:fixed;" + side + ":18px;bottom:" + (18 + offset) + "px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px 0 13px;border:0;border-radius:999px;background:" + accent + ";color:#fff;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.22);transition:transform .15s}" +
    ".fab:hover{transform:translateY(-2px)}.fab svg{width:17px;height:17px;flex:none}" +
    "@media (max-width:600px){.fab{padding:0;width:44px;height:44px;justify-content:center}.fab span{display:none}}" +
    ".scrim{position:fixed;inset:0;z-index:2147483001;background:rgba(10,12,18,.45);display:flex;align-items:flex-end;justify-content:" + (side === "left" ? "flex-start" : "flex-end") + ";padding:16px}" +
    ".panel{width:100%;max-width:460px;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#16181d;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-size:15px;line-height:1.45}" +
    "@media (max-width:600px){.scrim{padding:0}.panel{max-width:none;max-height:92vh;border-radius:16px 16px 0 0}}" +
    ".hd{position:sticky;top:0;background:#fff;display:flex;justify-content:space-between;align-items:center;padding:16px 18px 12px;border-bottom:1px solid #eceae5;z-index:1}" +
    ".hd b{font-size:16px}.hd small{display:block;color:#6b6e76;font-size:12.5px;font-weight:400;margin-top:1px}" +
    ".x{border:0;background:#f2f1ee;width:32px;height:32px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer;color:#16181d}" +
    ".bd{padding:16px 18px 20px}" +
    ".lab{display:block;font-size:13px;font-weight:600;margin:14px 0 7px}.lab em{font-style:normal;font-weight:400;color:#8a8c94}" +
    ".chips{display:flex;flex-wrap:wrap;gap:6px}" +
    ".chip{border:1px solid #d9d7d1;background:#fff;border-radius:999px;height:34px;padding:0 12px;font-size:13.5px;cursor:pointer;color:#16181d}" +
    ".chip[aria-pressed=true]{background:" + accent + ";border-color:" + accent + ";color:#fff}" +
    ".chip.critical[aria-pressed=true]{background:#c9372c;border-color:#c9372c}" +
    "input,textarea{width:100%;font-size:15px;border:1px solid #d9d7d1;border-radius:9px;padding:10px 12px;color:#16181d;background:#fff}" +
    "textarea{min-height:110px;resize:vertical}" +
    "input:focus,textarea:focus,.chip:focus-visible,.btn:focus-visible,.x:focus-visible{outline:2px solid " + accent + ";outline-offset:1px}" +
    ".row{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media (max-width:420px){.row{grid-template-columns:1fr}}" +
    ".drop{border:1px dashed #cfcdc6;border-radius:9px;padding:12px;text-align:center;font-size:13.5px;color:#6b6e76;cursor:pointer}" +
    ".drop:hover,.drop.over{border-color:" + accent + ";color:#16181d}" +
    ".f{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:6px 10px;border:1px solid #eceae5;border-radius:7px;margin-top:6px}" +
    ".f span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.f button{border:0;background:none;color:#8a8c94;cursor:pointer;font-size:12.5px}" +
    ".btn{display:inline-flex;align-items:center;justify-content:center;width:100%;height:46px;margin-top:18px;border:0;border-radius:10px;background:" + accent + ";color:#fff;font-size:15px;font-weight:600;cursor:pointer}" +
    ".btn[disabled]{opacity:.6;cursor:progress}.btn.ghost{background:#f2f1ee;color:#16181d;margin-top:8px}" +
    ".err{color:#c9372c;font-size:13.5px;margin-top:10px;min-height:1px}" +
    ".ok{text-align:center;padding:10px 4px 4px}.ok .ref{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:26px;font-weight:700;margin:6px 0 8px;letter-spacing:.02em}.ok p{color:#55585f;margin:0}" +
    ".pill{display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:4px 10px;border-radius:999px;background:#eef0ff;color:#3346c9}" +
    ".pill.resolved,.pill.closed{background:#e6f5ee;color:#1d7a50}.pill.waiting{background:#fff2e2;color:#a35a00}.pill.in_progress{background:#fff7d6;color:#8a6a00}" +
    ".desc{white-space:pre-wrap;background:#f7f6f3;border-radius:9px;padding:10px 12px;margin-top:10px;font-size:14px}" +
    ".msg{border:1px solid #eceae5;border-radius:10px;padding:10px 12px;margin-top:8px;font-size:14px}.msg.p3{border-color:" + accent + "55;background:" + accent + "0d}" +
    ".msg .w{display:flex;justify-content:space-between;font-size:12px;color:#8a8c94;margin-bottom:4px}.msg .w b{color:#16181d}.msg .t{white-space:pre-wrap}" +
    ".muted{color:#6b6e76;font-size:13px}.hp{position:absolute;left:-9999px}";

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="12" y1="7.5" x2="12" y2="11.5"/><line x1="12" y1="14.5" x2="12" y2="14.6"/></svg>';

  var host, root, scrim, lastFocus, files = [];

  function mount() {
    if (host) return;
    host = document.createElement("div");
    host.setAttribute("data-report-issue-host", "");
    document.body.appendChild(host);
    root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var st = document.createElement("style"); st.textContent = CSS; root.appendChild(st);
    if (ds.button !== "off") {
      var b = document.createElement("button");
      b.className = "fab"; b.type = "button"; b.innerHTML = ICON + "<span>Report an issue</span>";
      b.setAttribute("aria-label", "Report an issue");
      b.addEventListener("click", function () { open(); });
      root.appendChild(b);
      if (exclude) {
        var sync = function () { b.style.display = exclude.test(location.pathname) ? "none" : ""; };
        sync(); setInterval(sync, 800); // single page apps change path without reloading
      }
    }
  }

  function shell(sub, inner) {
    close(true);
    lastFocus = document.activeElement;
    scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.innerHTML = '<div class="panel" role="dialog" aria-modal="true" aria-label="Report an issue"><div class="hd"><div><b>' + esc(brand) +
      ' support</b><small>' + esc(sub) + '</small></div><button class="x" type="button" aria-label="Close">&times;</button></div><div class="bd"></div></div>';
    scrim.querySelector(".bd").innerHTML = inner;
    scrim.addEventListener("mousedown", function (e) { if (e.target === scrim) close(); });
    scrim.querySelector(".x").addEventListener("click", function () { close(); });
    scrim.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    root.appendChild(scrim);
    return scrim;
  }
  function close(quiet) {
    if (scrim) { scrim.remove(); scrim = null; document.removeEventListener("paste", onPaste); }
    if (!quiet && lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  function $(sel) { return scrim.querySelector(sel); }

  function chips(name, list, sel) {
    return '<div class="chips" data-name="' + name + '">' + list.map(function (c) {
      return '<button type="button" class="chip ' + c[0] + '" data-v="' + c[0] + '" aria-pressed="' + (c[0] === sel) + '">' + esc(c[1]) + "</button>";
    }).join("") + "</div>";
  }
  function chipVal(name) { var b = $('.chips[data-name="' + name + '"] [aria-pressed=true]'); return b ? b.getAttribute("data-v") : ""; }

  function onPaste(e) {
    var list = [].slice.call((e.clipboardData && e.clipboardData.files) || []).filter(function (f) { return /^image\//.test(f.type); });
    if (list.length) addFiles(list.map(function (f, i) { return new File([f], "screenshot-" + Date.now() + "-" + i + ".png", { type: f.type }); }));
  }
  function addFiles(list) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (files.length >= 3) { $(".err").textContent = "You can attach up to 3 files."; break; }
      if (f.size > 5 * 1024 * 1024) { $(".err").textContent = f.name + " is over 5MB."; continue; }
      files.push(f);
    }
    drawFiles();
  }
  function drawFiles() {
    $(".fl").innerHTML = files.map(function (f, i) {
      return '<div class="f"><span>' + esc(f.name) + '</span><button type="button" data-i="' + i + '">Remove</button></div>';
    }).join("");
  }

  function open() {
    mount();
    files = [];
    var saved = store.get();
    var v = function (k) { return esc(who[k] || saved[k] || ""); };
    shell("Tell us what's not working and we'll get back to you", "" +
      '<span class="lab" style="margin-top:0">What\'s happening?</span>' + chips("category", CATS, "broken") +
      '<span class="lab">How urgent is it?</span>' + chips("urgency", URG, "normal") +
      '<label class="lab" for="ri-s">Short summary</label><input id="ri-s" maxlength="160" placeholder="e.g. Clients page won\'t load">' +
      '<label class="lab" for="ri-d">What happened</label><textarea id="ri-d" maxlength="8000" placeholder="What were you doing, what did you expect, and what happened instead? Copy any error message word for word."></textarea>' +
      '<span class="lab">Screenshots <em>(optional, up to 3)</em></span><div class="drop" tabindex="0" role="button">Add screenshots, drop them here, or paste</div>' +
      '<input type="file" class="fi" accept="image/*,application/pdf,text/plain" multiple hidden><div class="fl"></div>' +
      '<div class="row"><div><label class="lab" for="ri-n">Your name</label><input id="ri-n" maxlength="120" autocomplete="name" value="' + v("name") + '"></div>' +
      '<div><label class="lab" for="ri-e">Email</label><input id="ri-e" type="email" maxlength="200" autocomplete="email" value="' + v("email") + '"></div></div>' +
      '<label class="lab" for="ri-f">Firm <em>(optional)</em></label><input id="ri-f" maxlength="160" autocomplete="organization" value="' + v("firm") + '">' +
      '<div class="hp" aria-hidden="true"><input class="hpv" tabindex="-1" autocomplete="off"></div>' +
      '<button class="btn go" type="button">Send</button><div class="err" role="alert"></div>');

    scrim.querySelectorAll(".chips").forEach(function (g) {
      g.addEventListener("click", function (e) {
        var b = e.target.closest(".chip"); if (!b) return;
        g.querySelectorAll(".chip").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      });
    });
    var drop = $(".drop"), fi = $(".fi");
    drop.addEventListener("click", function () { fi.click(); });
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
    fi.addEventListener("change", function () { addFiles(fi.files); fi.value = ""; });
    ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
    $(".fl").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { files.splice(+b.getAttribute("data-i"), 1); drawFiles(); } });
    document.addEventListener("paste", onPaste);
    $(".go").addEventListener("click", send);
    setTimeout(function () { var s = $("#ri-s"); if (s) s.focus(); }, 30);
  }

  function send() {
    var err = $(".err"); err.textContent = "";
    var s = $("#ri-s").value.trim(), d = $("#ri-d").value.trim(), n = $("#ri-n").value.trim(), e = $("#ri-e").value.trim(), f = $("#ri-f").value.trim();
    var bad = !s ? ["Add a short summary.", "#ri-s"] : d.length < 10 ? ["Tell us a little more about what happened.", "#ri-d"] :
      !n ? ["Add your name.", "#ri-n"] : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? ["That email does not look right.", "#ri-e"] : null;
    if (bad) { err.textContent = bad[0]; $(bad[1]).focus(); return; }
    store.set({ name: n, email: e, firm: f });
    var fd = new FormData();
    fd.append("product", product); fd.append("category", chipVal("category")); fd.append("urgency", chipVal("urgency"));
    fd.append("subject", s); fd.append("description", d); fd.append("name", n); fd.append("email", e); fd.append("firm", f);
    fd.append("page_url", location.href.split("#")[0].slice(0, 500)); fd.append("return_url", returnUrl);
    fd.append("website", $(".hpv").value);
    files.forEach(function (x) { fd.append("files", x); });
    var go = $(".go"); go.disabled = true; go.textContent = "Sending...";
    fetch(API, { method: "POST", body: fd }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || "Something went wrong. Please try again."); return j; });
    }).then(function (j) {
      shell("Thanks for letting us know", '<div class="ok"><span class="muted">Your reference</span><div class="ref">' + esc(j.ref) +
        '</div><p>We\'ve emailed you a copy with a link to follow it. If it isn\'t there in a few minutes, check your junk folder.</p></div>' +
        '<button class="btn done" type="button">Done</button>');
      $(".done").addEventListener("click", function () { close(); });
    }).catch(function (x) {
      err.textContent = x.message === "Failed to fetch" ? "We couldn't reach the support server. Check your connection and try again." : x.message;
      go.disabled = false; go.textContent = "Send";
    });
  }

  function when(d) { return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function call(body) {
    return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong."); return j; });
    });
  }
  function viewTicket(t) {
    mount();
    shell("Your ticket", '<p class="muted">Loading...</p>');
    var draw = function (d) {
      var k = d.ticket, closed = k.status === "resolved" || k.status === "closed";
      shell("Ticket " + k.ref, '<span class="pill ' + esc(k.status) + '">' + esc(k.status_label) + '</span>' +
        '<h3 style="margin:10px 0 2px;font-size:18px">' + esc(k.subject) + '</h3><div class="muted">' + esc(k.category) + '. Raised ' + when(k.created_at) + '</div>' +
        '<div class="desc">' + esc(k.description) + '</div>' +
        (d.messages.length ? '<span class="lab">Updates</span>' + d.messages.map(function (m) {
          return '<div class="msg ' + (m.author === "p3" ? "p3" : "") + '"><div class="w"><b>' + (m.author === "p3" ? esc(brand) + " support" : esc(m.author_name || "You")) +
            '</b><span>' + when(m.created_at) + '</span></div><div class="t">' + esc(m.body) + '</div></div>';
        }).join("") : "") +
        '<label class="lab" for="ri-r">' + (closed ? "Still not right? Reply and we'll reopen it" : "Add more detail") + '</label><textarea id="ri-r" maxlength="8000"></textarea>' +
        '<button class="btn go" type="button">' + (closed ? "Reopen and send" : "Send") + '</button><div class="err" role="alert"></div>');
      $(".go").addEventListener("click", function () {
        var body = $("#ri-r").value.trim(); if (body.length < 2) { $(".err").textContent = "Write a message first."; return; }
        $(".go").disabled = true;
        call({ action: "reply", t: t, body: body }).then(draw).catch(function (x) { $(".err").textContent = x.message; $(".go").disabled = false; });
      });
    };
    call({ action: "view", t: t }).then(draw).catch(function (x) { shell("Your ticket", '<p>' + esc(x.message) + '</p>'); });
  }

  function boot() {
    mount();
    document.addEventListener("click", function (e) {
      var el = e.target && e.target.closest && e.target.closest("[data-report-issue]");
      if (el) { e.preventDefault(); open(); }
    });
    try {
      var u = new URL(location.href), t = u.searchParams.get("report_ticket");
      if (t && t.length >= 20) {
        u.searchParams.delete("report_ticket");
        history.replaceState(history.state, "", u.pathname + (u.search || "") + u.hash);
        viewTicket(t);
      }
    } catch (e) {}
  }

  window.ReportIssue = { open: function () { mount(); open(); }, identify: function (o) { who = o || {}; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
