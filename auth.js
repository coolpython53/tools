/* Tools shared sign-in — same origin, so localStorage is shared by every /tools/ path.
   Loading rules:
   - Background work (saving/loading chats, notepad-style saves): small "Loading…" pill, top right. Page stays usable.
   - One-time buttons (log in, register, log out): full-screen loading overlay so it can't be clicked twice. */
(function () {
  /* No textbox on Tools should ever be autofilled with a username/password.
     Runs on every page (auth.js is included everywhere), including inputs
     added later. The actual sign-in fields are the only exception. */
  function noAutofill(el) {
    if (!el || el.dataset.toolsNoAutofill) return;
    if (el.id && el.id.indexOf("tools-auth-") === 0) return; // real sign-in form
    el.dataset.toolsNoAutofill = "1";
    el.setAttribute("autocomplete", "off");
    el.setAttribute("autocorrect", "off");
    el.setAttribute("data-1p-ignore", "true");   // 1Password
    el.setAttribute("data-lpignore", "true");    // LastPass
    el.setAttribute("data-bwignore", "true");    // Bitwarden
    el.setAttribute("data-form-type", "other");  // Dashlane etc.
    if (el.tagName === "INPUT" && (!el.type || el.type === "text" || el.type === "search" || el.type === "email")) {
      el.setAttribute("readonly", "readonly");
      el.addEventListener("focus", function () { el.removeAttribute("readonly"); }, { once: true });
    }
  }
  function sweepNoAutofill(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("input, textarea, select").forEach(noAutofill);
    if (root.matches && root.matches("input, textarea, select")) noAutofill(root);
  }
  function startNoAutofill() {
    sweepNoAutofill(document);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(sweepNoAutofill); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startNoAutofill);
  else startNoAutofill();

  var DEFAULT_SCRIPT_URL = "https://script.google.com/macros/s/AKfycby76CU7_xbOMQJtzz-Cg42pwDT2HGpI8hhSHjD8mvxz8c981Xb4-fhFkxibrq7X3wU/exec"; // optional: paste deployed Apps Script Web app URL here
  var LS = { url: "tools-script-url", token: "tools-token", user: "tools-user" };
  var pillCount = 0;

  var style = document.createElement("style");
  style.textContent =
    "#tools-pill{position:fixed;top:14px;right:14px;z-index:99998;background:#1f2937;color:#fff;" +
    "padding:8px 14px;border-radius:999px;font:14px system-ui;box-shadow:0 6px 20px #0008;display:none}" +
    "#tools-overlay{position:fixed;inset:0;z-index:99999;background:#000a;display:none;place-items:center;color:#fff;font:18px system-ui}" +
    "#tools-authbar{position:fixed;top:14px;left:14px;z-index:99997;font:14px system-ui}" +
    "#tools-authbar button{background:#1f2937;color:#fff;border:1px solid #4b5563;border-radius:999px;padding:8px 14px;cursor:pointer}" +
    "#tools-modal{position:fixed;inset:0;z-index:99998;background:#000a;display:none;place-items:center}" +
    "#tools-card{background:#171717;color:#eee;border:1px solid #444;border-radius:16px;padding:22px;width:min(380px,92vw);font:15px system-ui}" +
    "#tools-card h2{margin:0 0 14px}#tools-card label{display:block;font-size:12px;color:#aaa;margin:10px 0 4px}" +
    "#tools-card input{width:100%;box-sizing:border-box;background:#0f0f0f;color:#eee;border:1px solid #444;border-radius:9px;padding:10px}" +
    "#tools-card .row{display:flex;gap:8px;margin-top:16px}#tools-card .row button{flex:1;padding:11px;border-radius:10px;border:0;cursor:pointer;font-weight:700}" +
    "#tools-login{background:#10a37f;color:#fff}#tools-register{background:#2f2f2f;color:#eee}#tools-err{color:#f87171;min-height:1.2em;margin-top:10px}";
  document.head.appendChild(style);

  var pill = document.createElement("div"); pill.id = "tools-pill"; pill.textContent = "Loading…";
  var overlay = document.createElement("div"); overlay.id = "tools-overlay"; overlay.textContent = "Loading…";
  var bar = document.createElement("div"); bar.id = "tools-authbar";
  var modal = document.createElement("div"); modal.id = "tools-modal";
  modal.innerHTML =
    '<div id="tools-card"><h2>Sign in to Tools</h2>' +
    '<label>Name (only for new accounts)</label><input id="tools-name" autocomplete="name">' +
    '<label>Email</label><input id="tools-email" type="email" autocomplete="email">' +
    '<label>Password</label><input id="tools-pass" type="password" autocomplete="current-password">' +
    '<div id="tools-err"></div>' +
    '<div class="row"><button id="tools-login">Log in</button><button id="tools-register">Create account</button></div>' +
    '<div class="row"><button id="tools-close" style="background:transparent;color:#aaa">Cancel</button></div></div>';
  document.body.append(pill, overlay, bar, modal);

  function scriptUrl() { return DEFAULT_SCRIPT_URL || localStorage.getItem(LS.url); }
  function user() { try { return JSON.parse(localStorage.getItem(LS.user) || "null"); } catch (e) { return null; } }
  function token() { return localStorage.getItem(LS.token) || ""; }

  function showPill(on) {
    pillCount = Math.max(0, pillCount + (on ? 1 : -1));
    pill.style.display = pillCount ? "block" : "none";
  }
  function showOverlay(on, text) {
    overlay.textContent = text || "Loading…";
    overlay.style.display = on ? "grid" : "none";
  }

  async function api(action, data, mode) {
    var url = scriptUrl();
    if (!url) throw new Error("Paste the Apps Script Web app URL first.");
    if (mode === "overlay") showOverlay(true); else showPill(true);
    try {
      var res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ action: action, token: token() }, data || {}))
      });
      var json = await res.json();
      if (!json.ok) throw new Error(json.error || "Request failed.");
      return json.result;
    } finally {
      if (mode === "overlay") showOverlay(false); else showPill(false);
    }
  }

  function renderBar() {
    var u = user();
    bar.innerHTML = "";
    var b = document.createElement("button");
    b.textContent = u ? ("👤 " + (u.name || u.email) + (u.role === "admin" ? " (admin)" : "") + " · Log out") : "Sign in";
    b.onclick = async function () {
      if (!u) { openModal(); return; }
      try { await api("logout", {}, "overlay"); } catch (e) {}
      localStorage.removeItem(LS.token); localStorage.removeItem(LS.user);
      renderBar(); location.reload();
    };
    bar.appendChild(b);
  }
  function openModal() {
    document.getElementById("tools-err").textContent = "";
    modal.style.display = "grid";
  }
  function closeModal() { modal.style.display = "none"; }
  document.getElementById("tools-close").onclick = closeModal;
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });

  async function auth(action) {
    var err = document.getElementById("tools-err");
    err.textContent = "";
    try {
      var result = await api(action, {
        name: document.getElementById("tools-name").value.trim(),
        email: document.getElementById("tools-email").value.trim(),
        password: document.getElementById("tools-pass").value
      }, "overlay"); // one-time button: full-screen, can't double-click
      localStorage.setItem(LS.token, result.token);
      localStorage.setItem(LS.user, JSON.stringify(result));
      closeModal(); renderBar();
      await syncChatsDown();
    } catch (e) { err.textContent = e.message; }
  }
  document.getElementById("tools-login").onclick = function () { auth("login"); };
  document.getElementById("tools-register").onclick = function () { auth("register"); };

  /* ---- chat sync (GPT path): background, pill only, never blocks typing ---- */
  var saveTimers = {};
  function queueChatSave(chat) {
    if (!user() || !chat || !chat.id) return;
    clearTimeout(saveTimers[chat.id]);
    saveTimers[chat.id] = setTimeout(function () {
      api("saveChat", { chat: chat }, "pill").catch(function () {});
    }, 800);
  }
  function queueChatDelete(id) {
    if (!user()) return;
    api("deleteChat", { chatId: id }, "pill").catch(function () {});
  }
  async function syncChatsDown() {
    if (!user() || !/\/GPT\/?$/.test(location.pathname)) return;
    try {
      var chats = await api("loadChats", {}, "pill");
      if (!chats.length) return;
      await new Promise(function (resolve) {
        var req = indexedDB.open("browsergpt-local-v1", 2);
        req.onsuccess = function () {
          var db = req.result;
          var tx = db.transaction("chats", "readwrite");
          chats.forEach(function (c) { tx.objectStore("chats").put(c); });
          tx.oncomplete = resolve; tx.onerror = resolve;
        };
        req.onerror = resolve;
      });
      if (!sessionStorage.getItem("tools-chats-synced")) {
        sessionStorage.setItem("tools-chats-synced", "1");
        location.reload();
      }
    } catch (e) {}
  }
  document.addEventListener("tools-chat-saved", function (e) { queueChatSave(e.detail); });
  document.addEventListener("tools-chat-deleted", function (e) { queueChatDelete(e.detail); });

  
  /* ---------- high-score sync to Sheet ----------
     Games save bests in localStorage under tools-*-best* keys.
     When signed in, those sync to the Sheet (Scores tab) and
     restore on other devices. Background only: Loading pill. */
  var SCORE_KEY = /^tools-.*(best|highscore|high-score|stats|wins|-score)/i;
  var scoreQueue = {}, scoreTimer = null;
  /* Merge two saved values for one score key, keeping the better side.
     Plain numbers: higher wins, except times (Reaction/Minesweeper best).
     JSON objects (Sudoku best times/wins, Memory Match, Rhythm, stats):
     merge field by field so a best set on one device is never lost. */
  function mergeScoreValue(key, a, b) {
    if (a == null) return b;
    if (b == null) return a;
    a = String(a); b = String(b);
    if (a === b) return a;
    var lowerKey = /reaction.*best|minesweeper.*best/i.test(key);
    var an = parseFloat(a), bn = parseFloat(b);
    var aJson = /^[\[{]/.test(a.trim()), bJson = /^[\[{]/.test(b.trim());
    if (!aJson && !bJson && !isNaN(an) && !isNaN(bn)) {
      return (lowerKey ? Math.min(an, bn) : Math.max(an, bn)).toString();
    }
    try {
      var ao = JSON.parse(a), bo = JSON.parse(b);
      if (ao && bo && typeof ao === "object" && typeof bo === "object") {
        if (/rhythm.*best/i.test(key)) return (bo.score || 0) > (ao.score || 0) ? b : a;
        var lowerFields = /^(moves|timeMs|time|secs|seconds)$/i;
        var lowerObj = /sudoku-best|memorymatch-best/i.test(key);
        var out = Array.isArray(ao) ? [] : {};
        var keys = {};
        Object.keys(ao).forEach(function (k) { keys[k] = 1; });
        Object.keys(bo).forEach(function (k) { keys[k] = 1; });
        Object.keys(keys).forEach(function (k) {
          var av = ao[k], bv = bo[k];
          if (av == null) { out[k] = bv; return; }
          if (bv == null) { out[k] = av; return; }
          if (Array.isArray(av) && Array.isArray(bv)) {
            out[k] = av.map(function (v, i) { return Math.max(v || 0, bv[i] || 0); });
            bv.forEach(function (v, i) { if (i >= out[k].length) out[k][i] = v; });
            return;
          }
          if (typeof av === "number" && typeof bv === "number") {
            var lower = lowerObj || lowerFields.test(k);
            out[k] = lower ? Math.min(av, bv) : Math.max(av, bv);
            return;
          }
          out[k] = av;
        });
        return JSON.stringify(out);
      }
    } catch (e) {}
    return a;
  }

  function flushScores() {
    var entries = Object.entries(scoreQueue); scoreQueue = {};
    entries.forEach(function (e) {
      api("saveScore", { key: e[0], value: e[1] }, "pill").catch(function () {});
    });
  }
  var rawSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (key, value) {
    rawSetItem(key, value);
    try {
      if (SCORE_KEY.test(key) && user()) {
        scoreQueue[key] = String(value);
        clearTimeout(scoreTimer);
        scoreTimer = setTimeout(flushScores, 1200);
      }
    } catch (e) {}
  };
  async function syncScoresDown() {
    if (!user()) return;
    try {
      var remote = await api("loadScores", {}, "pill");
      if (!remote || typeof remote !== "object") return;
      var changed = false;
      Object.keys(remote).forEach(function (key) {
        if (!SCORE_KEY.test(key)) return;
        var local = localStorage.getItem(key);
        var rv = String(remote[key]);
        if (local === null) { rawSetItem(key, rv); changed = true; return; }
        var merged = mergeScoreValue(key, local, rv);
        if (merged !== local) { rawSetItem(key, merged); changed = true; }
        if (merged !== rv) scoreQueue[key] = merged; /* push the better side up */
      });
      /* push any local bests the Sheet doesn't have yet */
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && SCORE_KEY.test(k) && !(k in remote)) scoreQueue[k] = localStorage.getItem(k);
      }
      if (Object.keys(scoreQueue).length) { clearTimeout(scoreTimer); scoreTimer = setTimeout(flushScores, 1200); }
      if (changed && !sessionStorage.getItem("tools-scores-restored")) {
        sessionStorage.setItem("tools-scores-restored", "1");
        location.reload();
      }
    } catch (e) {}
  }

  window.ToolsAuth = { api: api, user: user, queueChatSave: queueChatSave, showPill: showPill, showOverlay: showOverlay, syncScoresDown: syncScoresDown };
  renderBar();
  syncChatsDown();
})();

/* Tools Pro + admin panel (backtick, admins only) — appended module */
(function () {
  function user() { try { return JSON.parse(localStorage.getItem("tools-user") || "null"); } catch (e) { return null; } }
  var panel = document.createElement("div");
  panel.style.cssText = "position:fixed;inset:0;z-index:100000;background:#000c;display:none;place-items:center;font:15px system-ui";
  panel.innerHTML =
    '<div style="background:#171717;color:#eee;border:1px solid #444;border-radius:16px;padding:22px;width:min(560px,94vw);max-height:88vh;overflow:auto">' +
    '<h2 style="margin:0 0 4px">🛠 Admin panel</h2><p style="color:#aaa;margin:0 0 14px">Tools Pro codes are salted + hashed in the Sheet and shown once.</p>' +
    '<div id="tools-admin-users">Loading…</div>' +
    '<div id="tools-admin-out" style="margin-top:14px;color:#86efac;word-break:break-all"></div>' +
    '<button id="tools-admin-close" style="margin-top:16px;padding:10px 18px;border-radius:10px;border:0;background:#2f2f2f;color:#eee;cursor:pointer">Close (`)</button></div>';
  document.body.appendChild(panel);
  panel.querySelector("#tools-admin-close").onclick = function () { panel.style.display = "none"; };
  panel.addEventListener("click", function (e) { if (e.target === panel) panel.style.display = "none"; });

  async function openAdmin() {
    panel.style.display = "grid";
    var box = panel.querySelector("#tools-admin-users");
    var out = panel.querySelector("#tools-admin-out");
    out.textContent = "";
    try {
      var users = await window.ToolsAuth.api("listUsers", {}, "pill");
      box.innerHTML = "";
      users.forEach(function (u) {
        var row = document.createElement("div");
        row.style.cssText = "display:flex;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid #333";
        var label = document.createElement("span");
        label.style.flex = "1";
        label.textContent = (u.name || "") + " <" + u.email + ">" + (u.role === "admin" ? " · admin" : "") + (u.pro ? " · ⭐ Pro" : " · Free") + (u.hasProCode && !u.pro ? " · code issued" : "");
        var gen = document.createElement("button");
        gen.textContent = "Make Pro code";
        gen.style.cssText = "padding:8px 12px;border-radius:9px;border:0;background:#fcd34d;color:#1a1402;font-weight:700;cursor:pointer";
        gen.onclick = async function () {
          gen.disabled = true;
          try {
            var r = await window.ToolsAuth.api("generateProCode", { email: u.email }, "overlay");
            out.textContent = "Pro code for " + r.email + ": " + r.code + "  (copy it now — only the salted hash is stored)";
            openAdminKeep(out.textContent);
          } catch (e) { out.textContent = e.message; }
          gen.disabled = false;
        };
        var revoke = document.createElement("button");
        revoke.textContent = "Revoke";
        revoke.style.cssText = "padding:8px 12px;border-radius:9px;border:0;background:#2f2f2f;color:#f87171;cursor:pointer";
        revoke.onclick = async function () {
          try { await window.ToolsAuth.api("revokePro", { email: u.email }, "overlay"); openAdmin(); }
          catch (e) { out.textContent = e.message; }
        };
        row.append(label, gen, revoke);
        box.appendChild(row);
      });
      if (!users.length) box.textContent = "No users yet.";
    } catch (e) { box.textContent = e.message; }
  }
  function openAdminKeep(msg) { var out = panel.querySelector("#tools-admin-out"); var keep = msg; openAdmin().then(function(){ out.textContent = keep; }); }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "`" && e.code !== "Backquote") return;
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    var u = user();
    if (!u || u.role !== "admin") return;
    e.preventDefault();
    if (panel.style.display === "grid") panel.style.display = "none";
    else openAdmin();
  });

  // Redeem Pro code + Pro badge in the auth bar area
  var redeemBtn = document.createElement("button");
  var u0 = user();
  redeemBtn.textContent = u0 && (u0.pro || u0.role === "admin") ? "⭐ Tools Pro" : "⭐ Get Tools Pro";
  redeemBtn.style.cssText = "position:fixed;top:14px;left:190px;z-index:99997;background:#1f2937;color:#fcd34d;border:1px solid #4b5563;border-radius:999px;padding:8px 14px;cursor:pointer;font:14px system-ui";
  redeemBtn.onclick = async function () {
    var u = user();
    if (!u) { alert("Sign in first (top left), then redeem your Pro code."); return; }
    if (u.pro || u.role === "admin") { alert("You already have Tools Pro ⭐ — no limits."); return; }
    var code = prompt("Enter your Tools Pro code:");
    if (!code) return;
    try {
      var result = await window.ToolsAuth.api("redeemPro", { code: code }, "overlay");
      var saved = user() || {}; saved.pro = true;
      localStorage.setItem("tools-user", JSON.stringify(saved));
      redeemBtn.textContent = "⭐ Tools Pro";
      alert("Tools Pro unlocked ⭐ No more limits.");
    } catch (e) { alert(e.message); }
  };
  document.body.appendChild(redeemBtn);
  syncScoresDown();
})();