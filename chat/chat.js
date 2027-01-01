/* 刘彦希弄的 · 登录注册与聊天（好友 / 群聊） */
(function () {
  "use strict";

  var BROKER = "wss://test.mosquitto.org:8081";
  var PREFIX = "liu54088/chat/v1";
  var SESSION_KEY = "l54088.session";
  var CACHE_KEY = "l54088.users.cache";
  var UPLOAD_HOST = "https://0x0.st";
  var UPLOAD_MAX = 512 * 1024 * 1024;

  var session = null;
  var data = null;
  var client = null;
  var connected = false;
  var users = {};
  var registry = { users: {}, friends: {}, groups: {}, chats: {} };
  var registryReady = false;
  var registryError = null;
  var registryPromise = null;
  var registryWaiters = [];
  var chatSyncTimer = null;
  var chatSyncBusy = false;
  var chatSyncQueued = false;
  var state = { panelOpen: false, tab: "chats", activeConv: null, unread: {}, authMode: "login" };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function now() { return Date.now(); }
  function fmtTime(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    var sameDay = new Date().toDateString() === d.toDateString();
    return sameDay ? p(d.getHours()) + ":" + p(d.getMinutes()) : (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function fmtSize(b) {
    if (b == null || isNaN(b)) return "";
    if (b < 1024) return b + " B";
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB";
    if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + " MB";
    return (b / 1024 / 1024 / 1024).toFixed(2) + " GB";
  }
  function fileType(mime) {
    if (/^video\//.test(mime || "")) return { label: "视频", key: "video" };
    if (/^image\//.test(mime || "")) return { label: "图片", key: "image" };
    if (/^audio\//.test(mime || "")) return { label: "音频", key: "audio" };
    return { label: "文件", key: "file" };
  }
  function fileCardHtml(f) {
    var mime = f.mime || "";
    var url = esc(f.url);
    var name = esc(f.name || "文件");
    var t = fileType(mime);
    var media = "";
    if (t.key === "video") media = '<video class="lc-file-media" controls preload="metadata" src="' + url + '"></video>';
    else if (t.key === "image") media = '<img class="lc-file-media" src="' + url + '" alt="">';
    else if (t.key === "audio") media = '<audio class="lc-file-media" controls src="' + url + '"></audio>';
    return '<div class="lc-file-card">' + media +
      '<div class="lc-file-row">' +
        '<span class="lc-file-tag lc-ft-' + t.key + '">' + t.label + "</span>" +
        '<span class="lc-file-mid"><span class="lc-file-name">' + name + '</span><span class="lc-file-size">' + fmtSize(f.size) + "</span></span>" +
        '<a class="lc-file-dl" href="' + url + '" download="' + name + '" target="_blank" rel="noopener">下载</a>' +
      "</div>" +
    "</div>";
  }
  function avatarHue(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }
  function avatarStyle(name) {
    if (name === "群") return "background:linear-gradient(135deg,#34d399,#059669);color:#eafff6";
    var h = avatarHue(name);
    return "background:linear-gradient(135deg,hsl(" + h + ",72%,58%),hsl(" + ((h + 42) % 360) + ",72%,44%));color:#fff";
  }
  function toast(text) {
    var t = $("lc-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "lc-toast";
      t.className = "lc-toast";
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.classList.add("on");
    clearTimeout(toast._tm);
    toast._tm = setTimeout(function () { t.classList.remove("on"); }, 2200);
  }

  /* ---------- 账号：PBKDF2 密码哈希 ---------- */
  function bytesToHex(b) {
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function hexToBytes(h) {
    var out = new Uint8Array(h.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }
  function randSalt() {
    var b = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
    else for (var i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    return bytesToHex(b);
  }
  function hashPw(pw, saltHex) {
    if (!window.crypto || !window.crypto.subtle) {
      return Promise.reject(new Error("当前页面不是 HTTPS，无法安全登录"));
    }
    var enc = new TextEncoder();
    return window.crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]).then(function (key) {
      return window.crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: hexToBytes(saltHex), iterations: 100000, hash: "SHA-256" },
        key, 256
      );
    }).then(function (bits) { return bytesToHex(new Uint8Array(bits)); });
  }

  /* ---------- 本地数据 ---------- */
  function dataKey(u) { return "l54088.chatdata." + u; }
  function defaultData() {
    return { friends: [], incoming: [], sent: [], groups: {}, chats: {} };
  }
  function loadData(u) {
    try {
      var d = JSON.parse(localStorage.getItem(dataKey(u)));
      if (!d || typeof d !== "object") return defaultData();
      d.friends = d.friends || []; d.incoming = d.incoming || []; d.sent = d.sent || [];
      d.groups = d.groups || {}; d.chats = d.chats || {};
      return d;
    } catch (e) { return defaultData(); }
  }
  function saveData() {
    if (!session || !data) return;
    try { localStorage.setItem(dataKey(session.u), JSON.stringify(data)); } catch (e) {}
  }
  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (c && (c.users || c.friends || c.groups)) {
        registry = { users: c.users || {}, friends: c.friends || {}, groups: c.groups || {}, chats: c.chats || {} };
      } else if (c && typeof c === "object") {
        registry = { users: c, friends: {}, groups: {}, chats: {} };
      }
    } catch (e) {}
    users = registry.users;
  }
  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(registry)); } catch (e) {}
  }
  function normRegistry(d) {
    if (!d || typeof d !== "object") return { users: {}, friends: {}, groups: {}, chats: {} };
    if (d.users || d.friends || d.groups || d.chats) {
      return { users: d.users || {}, friends: d.friends || {}, groups: d.groups || {}, chats: d.chats || {} };
    }
    return { users: d, friends: {}, groups: {}, chats: {} };
  }
  function setRegistry(d) {
    registry = normRegistry(d);
    users = registry.users;
    registryReady = true; registryError = null;
    saveCache();
    markRegistryReady();
    if (session && data) mergeRegistryIntoData();
    updateBadges();
    if (state.panelOpen) renderBody();
  }
  function loadRegistry() {
    return Promise.resolve().then(function () {
      setRegistry(registry);
      return registry;
    });
  }
  function refreshRegistry() {
    return loadRegistry().then(function (reg) {
      registryPromise = Promise.resolve(reg);
      return reg;
    });
  }
  function saveRegistry() {
    return Promise.resolve().then(function () {
      saveCache();
      return registry;
    });
  }
  function mergeRegistryIntoData() {
    if (!session || !data) return;
    var f = registry.friends[session.u];
    if (Object.prototype.toString.call(f) === "[object Array]") {
      f.forEach(function (u) { if (data.friends.indexOf(u) < 0) data.friends.push(u); });
    }
    Object.keys(registry.groups || {}).forEach(function (gid) {
      var g = registry.groups[gid];
      if (g && Object.prototype.toString.call(g.members) === "[object Array]" && g.members.indexOf(session.u) >= 0) {
        data.groups[gid] = { name: g.name, owner: g.owner, members: g.members };
      }
    });
    mergeChatsFromRegistry();
    saveData();
  }
  function toSyncKey(localKey) {
    if (localKey.indexOf("group:") === 0) return localKey;
    var other = localKey.slice(3);
    var pair = [session.u, other].sort();
    return "dm:" + pair[0] + "|" + pair[1];
  }
  function mergeChatsFromRegistry() {
    if (!session || !data) return;
    var chats = registry.chats || {};
    Object.keys(chats).forEach(function (skey) {
      var localKey = null;
      if (skey.indexOf("group:") === 0) {
        var gid = skey.slice(6);
        if (data.groups[gid]) localKey = skey;
      } else if (skey.indexOf("dm:") === 0) {
        var pair = skey.slice(3).split("|");
        if (pair.indexOf(session.u) >= 0) {
          localKey = "dm:" + (pair[0] === session.u ? pair[1] : pair[0]);
        }
      }
      if (!localKey) return;
      var arr = chats[skey];
      if (Object.prototype.toString.call(arr) !== "[object Array]") return;
      var cur = data.chats[localKey] || [];
      var seen = {};
      cur.forEach(function (m) { if (m.id) seen[m.id] = 1; });
      arr.forEach(function (m) {
        if (!m || typeof m.text !== "string" || !m.text) return;
        var id = m.id || "";
        if (!id) { id = "s" + (m.ts || 0) + "_" + m.from + "_" + m.text.length; m.id = id; }
        if (seen[id]) return;
        cur.push({ id: id, from: m.from || "", r: m.r || m.from || "", text: m.text, file: m.file, ts: m.ts || 0 });
        seen[id] = 1;
      });
      cur.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (cur.length > 200) cur = cur.slice(-200);
      data.chats[localKey] = cur;
    });
    saveData();
  }
  function scheduleChatSync(delay) {
    if (!session) return;
    clearTimeout(chatSyncTimer);
    chatSyncTimer = setTimeout(function () { syncChats(); }, delay == null ? 5000 : delay);
  }
  function syncChats() {
    if (!session || !data) return;
    if (chatSyncBusy) { chatSyncQueued = true; return; }
    chatSyncBusy = true;
    var myU = session.u;
    fetch(REGISTRY_URL, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (obj) {
      var fresh = normRegistry(obj && obj.data);
      fresh.chats = fresh.chats || {};
      registry = fresh;
      users = registry.users;
      saveCache();
      mergeChatsFromRegistry();
      Object.keys(data.chats).forEach(function (localKey) {
        if (localKey.indexOf("dm:") === 0 && localKey.slice(3) === myU) return;
        var skey = toSyncKey(localKey);
        var arr = registry.chats[skey] || [];
        var seen = {};
        arr.forEach(function (m) { if (m.id) seen[m.id] = 1; });
        data.chats[localKey].forEach(function (m) {
          if (!m.id) m.id = uid();
          if (!seen[m.id]) {
            arr.push({ id: m.id, from: m.from, r: m.r, text: m.text, file: m.file, ts: m.ts });
            seen[m.id] = 1;
          }
        });
        arr.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
        if (arr.length > 60) arr = arr.slice(-60);
        registry.chats[skey] = arr;
      });
      return saveRegistry();
    }).then(function () {
      chatSyncBusy = false;
      if (state.panelOpen) renderBody();
      if (chatSyncQueued) { chatSyncQueued = false; scheduleChatSync(1500); }
    }).catch(function () {
      chatSyncBusy = false;
    });
  }

  /* ---------- MQTT ---------- */
  function dmTopicIn() { return PREFIX + "/dm/" + session.u + "/+"; }
  function groupMetaTopic() { return PREFIX + "/group/+/meta"; }
  function groupMsgTopic() { return PREFIX + "/group/+/msg"; }
  function groupMetaPub(gid) { return PREFIX + "/group/" + gid + "/meta"; }
  function groupMsgPub(gid) { return PREFIX + "/group/" + gid + "/msg"; }
  function rosterTopic() { return PREFIX + "/roster/+"; }
  function friendTopic() { return PREFIX + "/friend/+"; }

  function setStatus() {
    var el = $("lc-status");
    if (!el) return;
    el.textContent = connected ? "已连接" : "连接中…";
    el.className = "lc-status " + (connected ? "on" : "off");
  }
  function subscribeTopics() {
    if (!client || !connected || !session) return;
    var topics = [dmTopicIn(), groupMetaTopic(), groupMsgTopic(), rosterTopic(), friendTopic()];
    client.subscribe(topics, { qos: 0 }, function () {});
  }
  function publishProfile() {
    if (!session) return;
    pub(PREFIX + "/roster/" + session.u, { u: session.u, r: session.r, ts: now() }, { retain: true, qos: 1 });
  }
  function publishFriends() {
    if (!session || !data) return;
    pub(PREFIX + "/friend/" + session.u, { u: session.u, friends: data.friends, ts: now() }, { retain: true, qos: 1 });
  }
  function connectMqtt() {
    if (!window.mqtt) { toast("聊天组件加载失败"); return; }
    var cid = "l54088_" + uid() + "_" + Math.floor(Math.random() * 1e6);
    client = window.mqtt.connect(BROKER, {
      clientId: cid, clean: true, keepalive: 30,
      reconnectPeriod: 3000, connectTimeout: 12000
    });
    client.on("connect", function () {
      connected = true; setStatus(); subscribeTopics();
      publishProfile();
    });
    client.on("reconnect", function () { connected = false; setStatus(); });
    client.on("close", function () { connected = false; setStatus(); });
    client.on("error", function (e) { connected = false; setStatus(); });
    client.on("message", function (topic, payload) {
      if (!payload) return;
      var msg;
      try { msg = JSON.parse(payload.toString()); } catch (e) { return; }
      handleIncoming(topic, msg);
    });
  }
  function pub(topic, obj, opts) {
    if (!client || !connected) { toast("还没连上聊天服务器，请稍后再试"); return false; }
    client.publish(topic, JSON.stringify(obj), opts || { qos: 0 });
    return true;
  }
  function ensureRegistry() {
    if (registryReady) return Promise.resolve();
    if (!registryPromise) {
      registryPromise = loadRegistry().catch(function (e) {
        registryError = e; registryReady = true; markRegistryReady();
      });
    }
    return registryPromise;
  }
  function markRegistryReady() {
    registryReady = true;
    var ws = registryWaiters; registryWaiters = [];
    ws.forEach(function (fn) { fn(); });
  }

  /* ---------- 登录 / 注册 ---------- */
  function renderAuthBody(body) {
    if (!body) body = $("lc-body");
    if (!body) return;
    var tabs = $("lc-tabs");
    if (tabs) tabs.style.display = "none";
    body.innerHTML =
      '<div class="lc-auth-inline">' +
        '<div class="lc-auth-brand">刘彦希弄的</div>' +
        "<h2>输入你的姓名</h2>" +
        '<form id="lc-auth-form" autocomplete="off">' +
          '<label>姓名<input id="lc-u" maxlength="16" placeholder="填你的名字，如：刘彦希"></label>' +
          '<div id="lc-auth-msg" class="lc-auth-msg"></div>' +
          '<button type="submit" id="lc-auth-submit">进入</button>' +
        "</form>" +
        '<div class="lc-auth-note">填了姓名就能和同学聊天、加好友，换电脑也能看到名单和好友。</div>' +
      "</div>";
    $("lc-auth-form").addEventListener("submit", function (e) {
      e.preventDefault();
      submitAuth();
    });
  }
  function authMsg(text, ok) {
    var m = $("lc-auth-msg");
    if (!m) return;
    m.textContent = text || "";
    m.className = "lc-auth-msg" + (ok ? " ok" : "");
  }
  function submitAuth() {
    var name = ($("lc-u").value || "").trim();
    var btn = $("lc-auth-submit");
    if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{1,16}$/.test(name)) {
      authMsg("姓名要用中文、字母或数字，最多 16 个字");
      return;
    }
    btn.disabled = true;
    authMsg("");
    ensureRegistry().then(function () {
      if (!users[name]) {
        users[name] = { r: name, ts: now() };
        registry.users = users;
        if (!registry.friends[name]) registry.friends[name] = [];
        return saveRegistry().then(function () { return { u: name, r: name }; });
      }
      return { u: name, r: users[name].r || name };
    }).then(function (s) {
      startSession(s.u, s.r);
    }).catch(function (err) {
      authMsg(err && err.message ? err.message : "出错了，请重试");
      btn.disabled = false;
    });
  }

  /* ---------- 会话 ---------- */
  function startSession(u, realname) {
    session = { u: u, r: realname || u };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) {}
    data = loadData(u);
    state.unread = {};
    mergeRegistryIntoData();
    var tabs = $("lc-tabs");
    if (tabs) tabs.style.display = "";
    buildUserbar();
    subscribeTopics();
    if (connected) publishProfile();
    renderAll();
  }
  function logout() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    location.reload();
  }
  function buildUserbar() {
    if ($("lc-userbar") || !session) return;
    var bar = document.createElement("div");
    bar.id = "lc-userbar";
    bar.className = "lc-userbar";
    bar.innerHTML = "<span>你好，<b>" + esc(session.r) + "</b> @" + esc(session.u) + "</span>" +
      '<button type="button" id="lc-logout">退出</button>';
    document.body.appendChild(bar);
    $("lc-logout").addEventListener("click", logout);
  }
  function buildUserUi() {
    if ($("lc-panel")) return;
    var dock = document.body.getAttribute("data-chat-dock") === "1";
    if (!dock) {
      var btn = document.createElement("button");
      btn.id = "lc-launcher";
      btn.type = "button";
      btn.innerHTML = "聊天" + '<span id="lc-badge" class="lc-badge" style="display:none">0</span>';
      document.body.appendChild(btn);
      btn.addEventListener("click", function () {
        state.panelOpen = !state.panelOpen;
        $("lc-panel").classList.toggle("lc-hidden", !state.panelOpen);
        if (state.panelOpen) { if (session) renderBody(); else renderAuthBody($("lc-body")); }
      });
    }

    var panel = document.createElement("div");
    panel.id = "lc-panel";
    panel.className = dock ? "lc-panel lc-docked" : "lc-panel lc-hidden";
    if (dock) state.panelOpen = true;
    panel.innerHTML =
      '<div class="lc-head"><span class="lc-title">聊天</span><span id="lc-status" class="lc-status off">连接中…</span>' +
      '<button type="button" id="lc-close" title="关闭">×</button></div>' +
      '<div class="lc-tabs" id="lc-tabs">' +
        '<button type="button" data-tab="chats" class="on">消息</button>' +
        '<button type="button" data-tab="friends">好友<span id="lc-freq-badge" class="lc-dot" style="display:none">0</span></button>' +
        '<button type="button" data-tab="groups">群聊</button>' +
        '<button type="button" data-tab="live">直播</button>' +
      "</div>" +
      '<div id="lc-body" class="lc-body"></div>';
    document.body.appendChild(panel);

    $("lc-close").addEventListener("click", function () {
      state.panelOpen = false; panel.classList.add("lc-hidden");
    });
    panel.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!session) return;
        state.tab = b.getAttribute("data-tab");
        state.activeConv = null;
        panel.querySelectorAll("[data-tab]").forEach(function (x) { x.classList.toggle("on", x === b); });
        renderBody();
      });
    });
    panel.addEventListener("click", onPanelClick);
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target && e.target.id === "lc-text") {
        e.preventDefault();
        sendFromInput();
      }
    });
    setStatus();
  }

  /* ---------- 渲染 ---------- */
  function renderAll() {
    updateBadges();
    if (state.panelOpen) renderBody();
  }
  function updateBadges() {
    if (!data) return;
    var total = 0;
    Object.keys(state.unread).forEach(function (k) { total += state.unread[k] || 0; });
    var badge = $("lc-badge");
    if (badge) {
      badge.textContent = total > 99 ? "99+" : String(total);
      badge.style.display = total > 0 ? "inline-block" : "none";
    }
    var fb = $("lc-freq-badge");
    if (fb) {
      fb.textContent = String(data.incoming.length);
      fb.style.display = data.incoming.length > 0 ? "inline-block" : "none";
    }
  }
  function renderBody() {
    var body = $("lc-body");
    if (!body || !data) return;
    if (state.tab === "chats") {
      if (state.activeConv) renderConversation(body);
      else renderConvList(body);
    } else if (state.tab === "friends") {
      renderFriends(body);
    } else if (state.tab === "live") {
      if (window.LC_LIVE && window.LC_LIVE.render) window.LC_LIVE.render(body);
    } else {
      renderGroups(body);
    }
  }
  function displayName(u, fallback) {
    return (users[u] && users[u].r) || fallback || u;
  }
  function groupMembers(gid) {
    return (data.groups[gid] && data.groups[gid].members) || [];
  }
  function convTitle(key) {
    if (key.indexOf("group:") === 0) {
      var gid = key.slice(6);
      return (data.groups[gid] && data.groups[gid].name) || "群聊";
    }
    var u = key.slice(3);
    return displayName(u, u);
  }
  function convListKeys() {
    var set = {};
    data.friends.forEach(function (u) { set["dm:" + u] = 1; });
    Object.keys(data.groups).forEach(function (gid) { set["group:" + gid] = 1; });
    Object.keys(data.chats).forEach(function (k) { set[k] = 1; });
    return Object.keys(set);
  }
  function renderConvList(body) {
    var keys = convListKeys();
    if (!keys.length) {
      body.innerHTML = '<div class="lc-empty">还没有聊天。<br>点上方“好友”加同学，或者去“群聊”建个群吧。</div>';
      return;
    }
    keys.sort(function (a, b) {
      var la = lastTs(a), lb = lastTs(b);
      return lb - la;
    });
    var html = keys.map(function (key) {
      var isGroup = key.indexOf("group:") === 0;
      var msgs = data.chats[key] || [];
      var last = msgs[msgs.length - 1];
      var name = convTitle(key);
      var avatar = isGroup ? "群" : (name.charAt(0) || "?");
      var preview = last ? ((last.from === session.u ? "我：" : (isGroup ? (last.r || "") + "：" : "")) + last.text) : "还没有消息，打个招呼吧";
      var un = state.unread[key] || 0;
      return '<div class="lc-row" data-action="open-conv" data-conv="' + esc(key) + '">' +
        '<span class="lc-avatar' + (isGroup ? " grp" : "") + '" style="' + avatarStyle(isGroup ? "群" : name) + '">' + esc(avatar) + "</span>" +
        '<span class="lc-main"><div class="lc-name">' + esc(name) + '</div><div class="lc-preview">' + esc(preview) + "</div></span>" +
        '<span class="lc-right">' + (last ? fmtTime(last.ts) : "") +
          (un ? '<br><span class="lc-unread">' + (un > 99 ? "99+" : un) + "</span>" : "") + "</span>" +
        "</div>";
    }).join("");
    body.innerHTML = html;
  }
  function lastTs(key) {
    var msgs = data.chats[key] || [];
    return msgs.length ? msgs[msgs.length - 1].ts : 0;
  }
  function renderConversation(body) {
    var key = state.activeConv;
    var draft = "";
    var oldInput = $("lc-text");
    if (oldInput) draft = oldInput.value;
    var msgs = data.chats[key] || [];
    var isGroup = key.indexOf("group:") === 0;
    var title = convTitle(key);
    var list = msgs.map(function (m) {
      var mine = m.from === session.u;
      var who = "";
      if (isGroup && !mine) who = '<div class="lc-who">' + esc(m.r || m.from) + "</div>";
      var bubble = (m.file && m.file.url)
        ? fileCardHtml(m.file)
        : '<div class="lc-bubble">' + esc(m.text) + "</div>";
      return '<div class="lc-msg' + (mine ? " me" : "") + '">' + who + bubble +
        '<div class="lc-who" style="margin-top:2px">' + fmtTime(m.ts) + "</div></div>";
    }).join("");
    body.innerHTML =
      '<div class="lc-chat">' +
        '<div class="lc-chat-head"><button type="button" class="lc-back" data-action="back-convs">← 返回</button>' +
          "<span>" + esc(title) + (isGroup ? "（群聊）" : "") + "</span></div>" +
        '<div class="lc-msgs" id="lc-msgs">' + (list || '<div class="lc-empty">还没有消息，发第一条吧。</div>') + "</div>" +
        '<div class="lc-chat-input">' +
          '<button type="button" class="lc-attach" data-action="attach" title="发文件 / 视频（最大 512MB）">文件</button>' +
          '<input class="lc-input" id="lc-text" maxlength="1000" placeholder="输入消息…">' +
          '<button type="button" class="lc-btn" data-action="send">发送</button>' +
          '<input type="file" id="lc-file" style="display:none">' +
        "</div>" +
      "</div>";
    var inp = $("lc-text");
    if (inp) {
      inp.value = draft;
      inp.focus();
    }
    var box = $("lc-msgs");
    if (box) box.scrollTop = box.scrollHeight;
    var fileInp = $("lc-file");
    if (fileInp) fileInp.addEventListener("change", onFilePicked);
  }
  function renderFriends(body) {
    var incoming = data.incoming.map(function (it) {
      return '<div class="lc-row" style="cursor:default">' +
        '<span class="lc-avatar" style="' + avatarStyle(displayName(it.u, it.r)) + '">' + esc((users[it.u] && users[it.u].r || it.r || "?").charAt(0)) + "</span>" +
        '<span class="lc-main"><div class="lc-name">' + esc(displayName(it.u, it.r)) + ' <span style="font-weight:400;color:#8a95a3">@' + esc(it.u) + "</span></div>" +
        '<div class="lc-preview">请求加你为好友</div></span>' +
        '<button type="button" class="lc-btn small" data-action="accept-friend" data-u="' + esc(it.u) + '">接受</button></div>';
    }).join("");
    var friends = data.friends.map(function (u) {
      var nm = displayName(u, u);
      return '<div class="lc-row" style="cursor:default">' +
        '<span class="lc-avatar" style="' + avatarStyle(u) + '">' + esc(nm.charAt(0)) + "</span>" +
        '<span class="lc-main"><div class="lc-name">' + esc(nm) + ' <span style="font-weight:400;color:#8a95a3">@' + esc(u) + "</span></div></span>" +
        '<button type="button" class="lc-btn small ghost" data-action="open-conv" data-conv="dm:' + esc(u) + '">发消息</button></div>';
    }).join("");
    var others = Object.keys(users).filter(function (u) { return u !== session.u && data.friends.indexOf(u) < 0; });
    var roster = others.map(function (u) {
      var nm = displayName(u, u);
      return '<div class="lc-row" style="cursor:default">' +
        '<span class="lc-avatar" style="' + avatarStyle(u) + '">' + esc(nm.charAt(0)) + "</span>" +
        '<span class="lc-main"><div class="lc-name">' + esc(nm) + ' <span style="font-weight:400;color:#8a95a3">@' + esc(u) + "</span></div></span>" +
        '<button type="button" class="lc-btn small" data-action="add-friend-roster" data-u="' + esc(u) + '">加好友</button></div>';
    }).join("");
    body.innerHTML =
      '<div class="lc-sec">已注册（' + Object.keys(users).length + ' 人）</div>' +
      (roster || '<div class="lc-empty">暂时没有其他同学。同学在别的电脑上填了名字后，这里就会出现，点“加好友”即可。</div>') +
      (incoming ? '<div class="lc-sec">好友请求</div>' + incoming : "") +
      '<div class="lc-sec">我的好友（' + data.friends.length + '）</div>' +
      (friends || '<div class="lc-empty">还没有好友，在名单上点“加好友”吧。</div>');
  }
  function renderGroups(body) {
    var checks = data.friends.map(function (u) {
      return '<label class="lc-check"><input type="checkbox" name="lc-gm" value="' + esc(u) + '">' +
        esc(displayName(u, u)) + ' <span style="color:#8a95a3">@' + esc(u) + "</span></label>";
    }).join("");
    var groups = Object.keys(data.groups).map(function (gid) {
      var g = data.groups[gid];
      var names = (g.members || []).map(function (u) { return u === session.u ? session.r : displayName(u, u); }).join("、");
      return '<div class="lc-row" style="cursor:default">' +
        '<span class="lc-avatar grp" style="' + avatarStyle("群") + '">群</span>' +
        '<span class="lc-main"><div class="lc-name">' + esc(g.name || "群聊") + "</div>" +
        '<div class="lc-preview">' + esc(names || "") + "</div></span>" +
        '<button type="button" class="lc-btn small ghost" data-action="open-conv" data-conv="group:' + esc(gid) + '">进入</button></div>';
    }).join("");
    body.innerHTML =
      '<div class="lc-groupbox"><div class="lc-title">创建一个群</div>' +
        '<div class="lc-formline"><input type="text" id="lc-group-name" maxlength="30" placeholder="群名称"></div>' +
        (checks ? '<div style="margin:4px 0 8px">' + checks + "</div>" : '<div class="lc-empty" style="padding:4px 0 8px">先在“好友”里加同学，就能拉他们进群。</div>') +
        '<button type="button" class="lc-btn" data-action="create-group">创建群聊</button>' +
      "</div>" +
      '<div class="lc-sec">我的群（' + Object.keys(data.groups).length + "）</div>" +
      (groups || '<div class="lc-empty">还没有群，创建一个吧。</div>');
  }

  /* ---------- 交互 ---------- */
  function onPanelClick(e) {
    var t = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!t) return;
    var a = t.getAttribute("data-action");
    if (a === "open-conv") {
      openConv(t.getAttribute("data-conv"));
    } else if (a === "back-convs") {
      state.activeConv = null; renderBody();
    } else if (a === "send") {
      sendFromInput();
    } else if (a === "attach") {
      var fi = $("lc-file");
      if (fi) fi.click();
    } else if (a === "add-friend-roster") {
      addFriendByName(t.getAttribute("data-u"));
    } else if (a === "accept-friend") {
      acceptFriend(t.getAttribute("data-u"));
    } else if (a === "create-group") {
      createGroup();
    }
  }
  function openConv(key) {
    state.activeConv = key;
    state.activeConv = key;
    delete state.unread[key];
    if (state.tab !== "chats") {
      state.tab = "chats";
      document.querySelectorAll("#lc-panel [data-tab]").forEach(function (x) {
        x.classList.toggle("on", x.getAttribute("data-tab") === "chats");
      });
    }
    updateBadges();
    renderBody();
  }
  function addFriendByName(u) {
    if (!u) return;
    if (u === session.u) { toast("不能加自己"); return; }
    if (data.friends.indexOf(u) >= 0) { toast("已经是好友了"); return; }
    data.friends.push(u);
    data.sent = data.sent.filter(function (s) { return s.u !== u; });
    saveData();
    publishFriends();
    pub(PREFIX + "/dm/" + u + "/" + session.u, {
      type: "friend_request", from: { u: session.u, r: session.r }, ts: now()
    });
    toast("已添加 " + displayName(u, u) + " 为好友");
    renderAll();
  }
  function acceptFriend(u) {
    if (data.friends.indexOf(u) < 0) data.friends.push(u);
    data.incoming = data.incoming.filter(function (it) { return it.u !== u; });
    saveData();
    publishFriends();
    pub(PREFIX + "/dm/" + u + "/" + session.u, {
      type: "friend_accept", from: { u: session.u, r: session.r }, ts: now()
    });
    refreshRegistry().then(function () {
      if (!registry.friends[session.u]) registry.friends[session.u] = [];
      if (registry.friends[session.u].indexOf(u) < 0) registry.friends[session.u].push(u);
      if (!registry.friends[u]) registry.friends[u] = [];
      if (registry.friends[u].indexOf(session.u) < 0) registry.friends[u].push(session.u);
      return saveRegistry();
    }).catch(function () {});
    toast("已接受好友请求");
    renderAll();
  }
  function createGroup() {
    var name = (($("lc-group-name") && $("lc-group-name").value) || "").trim();
    if (!name) { toast("请填写群名称"); return; }
    var selected = [];
    document.querySelectorAll('#lc-panel input[name="lc-gm"]:checked').forEach(function (c) { selected.push(c.value); });
    if (!selected.length) { toast("至少勾选一位好友"); return; }
    var gid = "g" + now().toString(36) + Math.random().toString(36).slice(2, 6);
    var members = [session.u].concat(selected.filter(function (u) { return u !== session.u; }));
    var meta = { gid: gid, name: name, owner: session.u, members: members, created: now() };
    data.groups[gid] = { name: name, owner: session.u, members: members };
    saveData();
    refreshRegistry().then(function () {
      registry.groups[gid] = { name: name, owner: session.u, members: members, created: meta.created };
      return saveRegistry();
    }).catch(function () {});
    pub(groupMetaPub(gid), meta, { retain: true, qos: 1 });
    selected.forEach(function (u) {
      pub(PREFIX + "/dm/" + u + "/" + session.u, {
        type: "group_invite", gid: gid, name: name, owner: session.u, members: members,
        from: { u: session.u, r: session.r }, ts: now()
      });
    });
    toast("群聊已创建");
    openConv("group:" + gid);
  }
  function sendFromInput() {
    var inp = $("lc-text");
    if (!inp) return;
    var text = inp.value.trim();
    if (!text || !state.activeConv) return;
    var key = state.activeConv;
    var ts = now();
    var mid = uid();
    inp.value = "";
    if (key.indexOf("group:") === 0) {
      var gid = key.slice(6);
      if (pub(groupMsgPub(gid), {
        type: "group_msg", gid: gid, id: mid, from: { u: session.u, r: session.r }, text: text, ts: ts
      })) {
        pushChat(key, { id: mid, from: session.u, r: session.r, text: text, ts: ts });
      }
    } else {
      var to = key.slice(3);
      if (pub(PREFIX + "/dm/" + to + "/" + session.u, {
        type: "dm", id: mid, from: { u: session.u, r: session.r }, to: to, text: text, ts: ts
      })) {
        pushChat(key, { id: mid, from: session.u, r: session.r, text: text, ts: ts });
      }
    }
    var newInp = $("lc-text");
    if (newInp) { newInp.value = ""; newInp.focus(); }
    scheduleChatSync();
  }
  function onFilePicked() {
    var inp = $("lc-file");
    if (!inp || !inp.files || !inp.files.length) return;
    var f = inp.files[0];
    inp.value = "";
    if (!state.activeConv || !session) { toast("先进入一个聊天再发文件"); return; }
    if (f.size > UPLOAD_MAX) { toast("文件超过 512MB，请先压缩"); return; }
    var key = state.activeConv;
    toast("正在上传 " + f.name + " …");
    uploadToHost(f, function (err, url) {
      if (err) { toast("上传失败：" + (err.message || err)); return; }
      sendFile(key, { name: f.name, size: f.size, url: url, mime: f.type || "" });
      toast("已发送文件");
    });
  }
  function uploadToHost(file, cb) {
    var fd = new FormData();
    fd.append("file", file, file.name);
    fetch(UPLOAD_HOST, { method: "POST", body: fd }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (url) {
      url = (url || "").trim();
      if (!/^https?:\/\//.test(url)) throw new Error("返回异常");
      cb(null, url);
    }).catch(function (e) { cb(e); });
  }
  function sendFile(key, file) {
    var ts = now();
    var mid = uid();
    var text = "[文件] " + file.name;
    if (key.indexOf("group:") === 0) {
      var gid = key.slice(6);
      if (pub(groupMsgPub(gid), { type: "group_msg", gid: gid, id: mid, from: { u: session.u, r: session.r }, text: text, file: file, ts: ts })) {
        pushChat(key, { id: mid, from: session.u, r: session.r, text: text, file: file, ts: ts });
      }
    } else {
      var to = key.slice(3);
      if (pub(PREFIX + "/dm/" + to + "/" + session.u, { type: "dm", id: mid, from: { u: session.u, r: session.r }, to: to, text: text, file: file, ts: ts })) {
        pushChat(key, { id: mid, from: session.u, r: session.r, text: text, file: file, ts: ts });
      }
    }
    scheduleChatSync();
  }
  function pushChat(key, m) {
    if (!m.id) m.id = uid();
    data.chats[key] = data.chats[key] || [];
    if (data.chats[key].some(function (x) { return x.id === m.id; })) return;
    data.chats[key].push(m);
    if (data.chats[key].length > 200) data.chats[key] = data.chats[key].slice(-200);
    saveData();
    if (state.panelOpen && state.tab === "chats" && state.activeConv === key) {
      renderConversation($("lc-body"));
    } else if (state.panelOpen && state.tab === "chats") {
      renderBody();
    }
    updateBadges();
  }
  function bumpUnread(key) {
    if (state.panelOpen && state.tab === "chats" && state.activeConv === key) return;
    state.unread[key] = (state.unread[key] || 0) + 1;
  }

  /* ---------- 接收消息 ---------- */
  function handleIncoming(topic, msg) {
    if (!session || !msg || typeof msg !== "object") return;

    if (topic.indexOf(PREFIX + "/dm/" + session.u + "/") === 0) {
      var from = msg.from || {};
      var fromU = from.u;
      if (!fromU) return;
      if (msg.type === "dm") {
        var key = "dm:" + fromU;
        pushChat(key, { id: msg.id || uid(), from: fromU, r: from.r || displayName(fromU), text: String(msg.text || ""), file: msg.file, ts: msg.ts || now() });
        bumpUnread(key);
        if (!(state.panelOpen && state.tab === "chats" && state.activeConv === key)) {
          toast((from.r || fromU) + "：" + String(msg.text || "").slice(0, 24));
        }
        updateBadges();
        if (state.panelOpen && state.tab === "chats" && !state.activeConv) renderBody();
      } else if (msg.type === "friend_request") {
        if (data.friends.indexOf(fromU) >= 0) {
          pub(PREFIX + "/dm/" + fromU + "/" + session.u, { type: "friend_accept", from: { u: session.u, r: session.r }, ts: now() });
          return;
        }
        if (!data.incoming.some(function (x) { return x.u === fromU; })) {
          data.incoming.push({ u: fromU, r: from.r || fromU, ts: now() });
          saveData();
          toast((from.r || fromU) + " 请求加你为好友");
          updateBadges();
          if (state.panelOpen && state.tab === "friends") renderBody();
        }
      } else if (msg.type === "friend_accept") {
        if (data.friends.indexOf(fromU) < 0) data.friends.push(fromU);
        data.sent = data.sent.filter(function (s) { return s.u !== fromU; });
        saveData();
        toast((from.r || fromU) + " 接受了你的好友请求");
        updateBadges();
        if (state.panelOpen && (state.tab === "friends" || state.tab === "groups")) renderBody();
      } else if (msg.type === "group_invite") {
        var gid = msg.gid;
        if (!gid) return;
        if (!data.groups[gid]) {
          var members = msg.members || [fromU, session.u];
          if (members.indexOf(session.u) < 0) members.push(session.u);
          data.groups[gid] = { name: msg.name || "群聊", owner: msg.owner || fromU, members: members };
          saveData();
          toast((from.r || fromU) + " 拉你进入了群聊：" + (msg.name || "群聊"));
          updateBadges();
          if (state.panelOpen) renderBody();
        }
      }
      return;
    }

    if (topic.indexOf(PREFIX + "/group/") === 0) {
      var parts = topic.slice(PREFIX.length + 1).split("/");
      if (parts[0] !== "group" || !parts[2]) return;
      var g = parts[1];
      if (parts[2] === "meta") {
        if (msg.members && msg.members.indexOf(session.u) >= 0 && msg.gid) {
          var isNew = !data.groups[msg.gid];
          data.groups[msg.gid] = { name: msg.name || "群聊", owner: msg.owner || "", members: msg.members };
          saveData();
          if (isNew) {
            updateBadges();
            if (state.panelOpen) renderBody();
          }
        }
      } else if (parts[2] === "msg") {
        if (!data.groups[g]) return;
        var gf = msg.from || {};
        if (gf.u === session.u) return;
        var gkey = "group:" + g;
        pushChat(gkey, { id: msg.id || uid(), from: gf.u || "", r: gf.r || displayName(gf.u), text: String(msg.text || ""), file: msg.file, ts: msg.ts || now() });
        bumpUnread(gkey);
        if (!(state.panelOpen && state.tab === "chats" && state.activeConv === gkey)) {
          toast("群 " + (data.groups[g].name || "") + " · " + (gf.r || gf.u) + "：" + String(msg.text || "").slice(0, 18));
        }
        updateBadges();
        if (state.panelOpen && state.tab === "chats" && !state.activeConv) renderBody();
      }
    }

    var ru = topic.slice(PREFIX.length + 1);
    if (ru.indexOf("roster/") === 0) {
      var rname = ru.slice(7);
      if (rname && rname !== session.u) {
        users[rname] = { r: msg.r || rname, ts: msg.ts || now() };
        saveCache();
        updateBadges();
        if (state.panelOpen && state.tab === "friends") renderBody();
      }
      return;
    }
    if (ru.indexOf("friend/") === 0) {
      var fname = ru.slice(7);
      var farr = msg.friends;
      if (fname === session.u && Object.prototype.toString.call(farr) === "[object Array]") {
        farr.forEach(function (x) { if (x && x !== session.u && data.friends.indexOf(x) < 0) data.friends.push(x); });
        saveData();
      } else if (fname && fname !== session.u && farr && farr.indexOf(session.u) >= 0) {
        if (data.friends.indexOf(fname) < 0) data.friends.push(fname);
        saveData();
      }
      updateBadges();
      if (state.panelOpen && (state.tab === "friends" || state.tab === "groups")) renderBody();
      return;
    }
  }

  /* ---------- 启动 ---------- */
  function boot() {
    loadCache();
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { session = null; }
    if (session && (!session.u || !session.r)) session = null;
    connectMqtt();
    ensureRegistry();
    buildUserUi();
    if (session) {
      data = loadData(session.u);
      state.unread = {};
      mergeRegistryIntoData();
      buildUserbar();
      renderAll();
    } else {
      renderAuthBody($("lc-body"));
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && session) syncChats();
  });
})();
