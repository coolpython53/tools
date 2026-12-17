/* Tools shared sign-in — same origin, so localStorage is shared by every /tools/ path.
   Loading rules:
   - Background work (saving/loading chats, notepad-style saves): small "Loading…" pill, top right. Page stays usable.
   - One-time buttons (log in, register, log out): full-screen loading overlay so it can't be clicked twice. */
(function () {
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
    '<label>Apps Script Web app URL (saved for all Tools paths)</label><input id="tools-url" placeholder="https://script.google.com/macros/s/…/exec">' +
    '<div id="tools-err"></div>' +
    '<div class="row"><button id="tools-login">Log in</button><button id="tools-register">Create account</button></div>' +
    '<div class="row"><button id="tools-close" style="background:transparent;color:#aaa">Cancel</button></div></div>';
  document.body.append(pill, overlay, bar, modal);

  function scriptUrl() { return localStorage.getItem(LS.url) || DEFAULT_SCRIPT_URL; }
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
    document.getElementById("tools-url").value = scriptUrl();
    document.getElementById("tools-err").textContent = "";
    modal.style.display = "grid";
  }
  function closeModal() { modal.style.display = "none"; }
  document.getElementById("tools-close").onclick = closeModal;
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });

  async function auth(action) {
    var url = document.getElementById("tools-url").value.trim();
    if (url) localStorage.setItem(LS.url, url);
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

  window.ToolsAuth = { api: api, user: user, queueChatSave: queueChatSave, showPill: showPill, showOverlay: showOverlay };
  renderBar();
  syncChatsDown();
})();
