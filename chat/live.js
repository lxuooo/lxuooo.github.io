/* 观战 · 直播：聊天的第 4 个 tab。
 * 主播点「共享我的画面」→ getDisplayMedia 选屏 → 通过 MQTT 广播在线状态和 SDP；
 * 同学在「直播」tab 里看到正在共享的人，点「观看」就建立点对点连接显示对方画面。
 * 默认公开（别人看得到），主播点「停止共享」即下线，别人就看不到。 */
(function () {
  'use strict';
  if (!window.mqtt) return;

  var BROKER = "wss://test.mosquitto.org:8081";
  var PREFIX = "liu54088/live/v1/";
  var SESSION_KEY = "l54088.session";
  var RTC_CFG = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
  var PRESENCE_TTL = 60000;

  var client = null, connected = false;
  var handlers = {};
  var me = null;           // {u, r} 当前聊天账号
  var mode = null;         // 'host' | 'guest'
  var room = null;
  var pc = null;
  var stream = null;       // 主播共享的屏幕流
  var remoteStream = null; // 观众收到的流
  var gotAnswer = false;
  var stopping = false;
  var viewingName = null;
  var peers = {};          // uid -> {name, room, ts}
  var heartbeat = null;

  function $(id) { return document.getElementById(id); }
  function now() { return Date.now(); }
  function randRoom() { return String(Math.floor(100000 + Math.random() * 900000)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function avatarStyle(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return "background:linear-gradient(135deg,hsl(" + h + ",72%,58%),hsl(" + ((h + 42) % 360) + ",72%,44%));color:#fff";
  }

  function loadMe() {
    try { me = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { me = null; }
    if (!me || !me.u || !me.r) me = null;
  }

  function injectCss() {
    var css = [
      '.lv-body{display:flex;flex-direction:column;gap:12px}',
      '.lv-sec{background:rgba(255,255,255,.04);border:1px solid rgba(148,163,184,.1);border-radius:12px;padding:12px}',
      '.lv-sec-title{font-size:12px;font-weight:700;color:#ffb84d;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.lv-tip{font-size:12px;color:#9aa7c1;line-height:1.6;margin-bottom:8px}',
      '.lv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border:0;border-radius:9px;background:#ffb84d;color:#1b1405;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;transition:filter .15s ease}',
      '.lv-btn:hover{filter:brightness(1.06)}',
      '.lv-btn:disabled{opacity:.6;cursor:default}',
      '.lv-btn.danger{background:#e5484d;color:#fff}',
      '.lv-btn.ghost{background:rgba(255,255,255,.1);color:#e6ebf5}',
      '.lv-room{color:#6ed6ff;font-size:20px;letter-spacing:2px;font-weight:800}',
      '.lv-list{display:flex;flex-direction:column;gap:8px}',
      '.lv-item{display:flex;align-items:center;gap:10px;padding:8px 10px;background:rgba(255,255,255,.04);border:1px solid rgba(148,163,184,.08);border-radius:10px}',
      '.lv-avatar{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex:none}',
      '.lv-name{flex:1;min-width:0;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.lv-live-dot{width:8px;height:8px;border-radius:50%;background:#f43f5e;flex:none;animation:lvPulse 1.4s ease-in-out infinite}',
      '@keyframes lvPulse{0%,100%{opacity:1}50%{opacity:.35}}',
      '.lv-empty{font-size:12.5px;color:#7c8aa5;padding:4px 2px;line-height:1.6}',
      '.lv-video{width:100%;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#000;aspect-ratio:16/9;object-fit:contain;display:block;margin-top:8px}',
      '.lv-wait{margin-top:8px;color:#fca5a5;font-size:12.5px;min-height:16px}'
    ].join('\n');
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  /* ---------- MQTT ---------- */
  function connectMqtt() {
    if (client) return;
    client = window.mqtt.connect(BROKER, {
      clientId: "l54088_live_" + Math.floor(Math.random() * 1e6),
      clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 12000
    });
    client.on('connect', function () {
      connected = true;
      Object.keys(handlers).forEach(function (t) { client.subscribe(t); });
    });
    client.on('close', function () { connected = false; });
    client.on('error', function () { connected = false; });
    client.on('message', function (topic, payload) {
      var h = handlers[topic];
      if (h) h(topic, payload ? payload.toString() : "");
    });
  }
  function pub(topic, payload, retain) {
    if (!client || !connected) return false;
    client.publish(topic, payload, { qos: 0, retain: !!retain });
    return true;
  }
  function sub(topic, cb) {
    var exists = handlers.hasOwnProperty(topic);
    handlers[topic] = cb;
    if (client && connected && !exists) client.subscribe(topic);
  }

  /* ---------- 在线名单（谁在直播） ---------- */
  function startPresence() { sub(PREFIX + "presence/+", onPresence); }
  function onPresence(topic, txt) {
    var uid = topic.slice((PREFIX + "presence/").length);
    if (!uid) return;
    if (!txt) {
      delete peers[uid];
    } else {
      try {
        var p = JSON.parse(txt);
        if (p && p.room) peers[uid] = { name: p.name || uid, room: p.room, ts: p.ts || 0 };
      } catch (e) {}
    }
    var cutoff = now() - PRESENCE_TTL;
    Object.keys(peers).forEach(function (k) { if (peers[k].ts < cutoff) delete peers[k]; });
    refreshList();
  }
  function refreshList() {
    var box = $("lvList");
    if (!box) return;
    var uids = Object.keys(peers).filter(function (u) { return u !== (me && me.u); });
    uids.sort(function (a, b) { return peers[b].ts - peers[a].ts; });
    if (!uids.length) {
      box.innerHTML = '<div class="lv-empty">现在还没人开直播。你点上面的「共享我的画面」，聊天里的同学就能在这看到你。</div>';
      return;
    }
    box.innerHTML = uids.map(function (u) {
      var p = peers[u];
      return '<div class="lv-item">' +
        '<div class="lv-avatar" style="' + avatarStyle(p.name) + '">' + esc(p.name.charAt(0)) + '</div>' +
        '<span class="lv-name">' + esc(p.name) + '</span>' +
        '<span class="lv-live-dot" title="直播中"></span>' +
        '<button type="button" class="lv-btn ghost" data-room="' + esc(p.room) + '" data-name="' + esc(p.name) + '">观看</button>' +
      '</div>';
    }).join("");
  }

  /* ---------- 渲染直播 tab ---------- */
  function renderLive(body) {
    loadMe();
    var host = mode === 'host';
    var guest = mode === 'guest';
    var mineHtml = host
      ? '<div class="lv-tip">直播中 · 房间号 <span class="lv-room">' + esc(room) + '</span></div>' +
        '<div class="lv-tip" id="lvViewerState">等待观众加入…</div>' +
        '<button type="button" class="lv-btn danger" id="lvStop">停止共享</button>'
      : '<div class="lv-tip">把你的游戏画面分享给聊天里的同学看，随时可以停止。</div>' +
        '<button type="button" class="lv-btn" id="lvStart">共享我的画面</button>';

    var viewHtml = guest
      ? '<div class="lv-sec">' +
          '<div class="lv-sec-title"><span>正在看：' + esc(viewingName || "") + '</span><button type="button" class="lv-btn ghost" id="lvLeave">退出观看</button></div>' +
          '<video class="lv-video" id="lvVideo" autoplay playsinline muted></video>' +
          '<div class="lv-wait" id="lvWait"></div>' +
        '</div>'
      : "";

    body.innerHTML =
      '<div class="lv-body">' +
        '<div class="lv-sec">' +
          '<div class="lv-sec-title">我的画面</div>' +
          mineHtml +
        '</div>' +
        viewHtml +
        '<div class="lv-sec">' +
          '<div class="lv-sec-title">正在直播的同学</div>' +
          '<div class="lv-list" id="lvList"></div>' +
        '</div>' +
      '</div>';

    if ($("lvStart")) $("lvStart").addEventListener("click", startHost);
    if ($("lvStop")) $("lvStop").addEventListener("click", stopHost);
    if ($("lvLeave")) $("lvLeave").addEventListener("click", leaveGuest);
    var list = $("lvList");
    list.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button[data-room]") : null;
      if (b) joinGuest(b.getAttribute("data-room"), b.getAttribute("data-name"));
    });
    if (guest && remoteStream) {
      var v = $("lvVideo");
      if (v) v.srcObject = remoteStream;
    }
    refreshList();
  }

  /* ---------- 主播 ---------- */
  function startHost() {
    if (!me || !me.u) { alert('请先在聊天里登录，再共享画面。'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('你的浏览器不支持屏幕共享，请用最新版 Chrome 或 Edge。');
      return;
    }
    navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 20, max: 30 } }, audio: false })
      .then(function (s) {
        resetConn();
        mode = 'host';
        room = randRoom();
        stream = s;
        if (s.getVideoTracks()[0]) s.getVideoTracks()[0].addEventListener('ended', stopHost);
        pub(PREFIX + "presence/" + me.u, JSON.stringify({ name: me.r, room: room, ts: now() }), true);
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = setInterval(function () {
          pub(PREFIX + "presence/" + me.u, JSON.stringify({ name: me.r, room: room, ts: now() }), true);
        }, 25000);
        beginHostOffer();
      })
      .catch(function (err) {
        resetConn();
        if (!(err && err.name === 'NotAllowedError')) {
          alert(err && err.name === 'NotFoundError' ? '没有找到可分享的画面。' : '无法开始共享：' + (err && err.message ? err.message : '未知错误'));
        }
        rerenderLive();
      });
  }

  function beginHostOffer() {
    if (mode !== 'host' || !stream) return;
    if (pc) { pc.close(); pc = null; }
    gotAnswer = false;
    var p = new RTCPeerConnection(RTC_CFG);
    pc = p;
    stream.getTracks().forEach(function (t) { p.addTrack(t, stream); });
    p.onconnectionstatechange = function () {
      if (mode !== 'host') return;
      var el = $("lvViewerState");
      if (!el) return;
      if (p.connectionState === 'connected') el.textContent = '有观众正在观看';
      else if (p.connectionState === 'disconnected' || p.connectionState === 'failed') {
        el.textContent = '观众已离开，等待下一位…';
        beginHostOffer();
      }
    };
    p.createOffer()
      .then(function (offer) { return p.setLocalDescription(offer); })
      .then(function () {
        afterGathering(p, function () {
          if (mode !== 'host') return;
          sub(PREFIX + room + '/answer', onAnswer);
          pub(PREFIX + room + '/offer', JSON.stringify(p.localDescription), true);
          rerenderLive();
        });
      })
      .catch(function () {});
  }

  function onAnswer(topic, txt) {
    if (mode !== 'host' || gotAnswer || !pc || !txt) return;
    gotAnswer = true;
    try { pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(txt))); } catch (e) {}
    rerenderLive();
  }

  function stopHost() {
    if (stopping) return;
    stopping = true;
    var r = room;
    resetConn();
    if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
    if (r && client && connected) {
      pub(PREFIX + "presence/" + me.u, "", true);
      pub(PREFIX + r + '/offer', '', true);
    }
    stopping = false;
    rerenderLive();
  }

  /* ---------- 观众 ---------- */
  function joinGuest(r, name) {
    if (!r) return;
    resetConn();
    mode = 'guest';
    room = r;
    viewingName = name || "同学";
    remoteStream = null;
    var p = new RTCPeerConnection(RTC_CFG);
    pc = p;
    p.ontrack = function (e) {
      remoteStream = e.streams && e.streams[0] ? e.streams[0] : null;
      var v = $("lvVideo");
      if (v && remoteStream) v.srcObject = remoteStream;
    };
    p.onconnectionstatechange = function () {
      if (mode !== 'guest') return;
      var el = $("lvWait");
      if (!el) return;
      if (p.connectionState === 'connected') el.textContent = '';
      else if (p.connectionState === 'failed') el.textContent = '连接失败：对方可能没开播，或网络不通。';
      else if (p.connectionState === 'disconnected') el.textContent = '连接断开，对方已停止共享。';
    };
    sub(PREFIX + r + '/offer', function (topic, txt) {
      if (mode !== 'guest' || !pc || !txt) return;
      var offer;
      try { offer = new RTCSessionDescription(JSON.parse(txt)); } catch (e) { return; }
      pc.setRemoteDescription(offer)
        .then(function () { return pc.createAnswer(); })
        .then(function (answer) { return pc.setLocalDescription(answer); })
        .then(function () {
          afterGathering(pc, function () {
            if (mode !== 'guest' || !pc) return;
            pub(PREFIX + room + '/answer', JSON.stringify(pc.localDescription), false);
          });
        })
        .catch(function () {});
    });
    rerenderLive();
    var waitEl = $("lvWait");
    if (waitEl) waitEl.textContent = '正在连接 ' + esc(viewingName) + '…';
    setTimeout(function () {
      if (mode === 'guest' && pc && pc.connectionState !== 'connected' && pc.connectionState !== 'connecting') {
        var w = $("lvWait");
        if (w) w.textContent = '还没连上。确认对方已点「共享我的画面」。';
      }
    }, 6000);
  }

  function leaveGuest() {
    resetConn();
    rerenderLive();
  }

  /* ---------- 工具 ---------- */
  function resetConn() {
    mode = null; room = null; gotAnswer = false; viewingName = null;
    if (pc) { pc.close(); pc = null; }
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    remoteStream = null;
  }

  function rerenderLive() {
    var panel = $("lc-panel");
    if (!panel || panel.classList.contains("lc-hidden")) return;
    var active = panel.querySelector(".lc-tabs [data-tab].on");
    if (!active || active.getAttribute("data-tab") !== "live") return;
    var body = $("lc-body");
    if (body) renderLive(body);
  }

  function afterGathering(p, cb) {
    if (p.iceGatheringState === 'complete') { cb(); return; }
    var done = false;
    function finish() { if (done) return; done = true; cb(); }
    p.onicegatheringstatechange = function () { if (p.iceGatheringState === 'complete') finish(); };
    setTimeout(finish, 3500);
  }

  /* ---------- 对外与初始化 ---------- */
  window.LC_LIVE = { render: renderLive };

  function init() {
    injectCss();
    loadMe();
    connectMqtt();
    startPresence();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
