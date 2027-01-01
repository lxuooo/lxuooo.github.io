/* 屏幕共享 · 嵌在聊天界面里的“视频通话”。
 * 打开某个群聊 / 好友聊天，界面顶部就有一条“屏幕共享”画面区：
 *  - 自己点「共享我的屏幕」→ getDisplayMedia 选屏 → 广播在线状态；
 *  - 这个聊天里的同学打开它，默认就能看到你的画面（像视频通话）；
 *  - 自己点「停止共享」即下线，别人就看不到了。
 * 房间 = 聊天 key（dm:xxx 或 group:xxx），MQTT 只做信令，画面走 WebRTC 点对点。 */
(function () {
  'use strict';
  if (!window.mqtt) return;

  var BROKER = "wss://test.mosquitto.org:8081";
  var PREFIX = "liu54088/live/v1/";
  var SESSION_KEY = "l54088.session";
  var RTC_CFG = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

  var client = null, connected = false;
  var handlers = {};       // 主题过滤器 -> 回调
  var me = null;           // {u, r} 当前聊天账号

  var curRoom = null;      // 当前打开的聊天 key
  var curTitle = "";
  var curEl = null;        // 当前画面条 DOM

  var myRoom = null;       // 我正在共享的聊天 key（同一时间只共享一个）
  var myStream = null;     // 我共享的屏幕流
  var hostPeers = {};      // uid -> RTCPeerConnection（看我的观众）
  var heartbeat = null;
  var stopping = false;

  var g = null;            // 我当前观看的 {room,name,pc,stream,connected}

  function $(id) { return document.getElementById(id); }
  function now() { return Date.now(); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function loadMe() {
    try { me = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { me = null; }
    if (!me || !me.u || !me.r) me = null;
  }

  function injectCss() {
    var css = [
      '.lc-livebar{flex:none;margin:0 0 10px}',
      '.lv-bar{background:rgba(255,255,255,.04);border:1px solid rgba(148,163,184,.14);border-radius:12px;padding:10px 12px}',
      '.lv-bar-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
      '.lv-bar-title{font-size:12px;font-weight:700;color:#8b98b0;letter-spacing:.5px}',
      '.lv-bar-tag{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);color:#7c89a3}',
      '.lv-bar-tag.on{background:rgba(244,63,94,.18);color:#fda4af;display:inline-flex;align-items:center;gap:5px}',
      '.lv-bar-tag.on::before{content:"";width:7px;height:7px;border-radius:50%;background:#f43f5e;animation:lvPulse 1.4s ease-in-out infinite}',
      '@keyframes lvPulse{0%,100%{opacity:1}50%{opacity:.35}}',
      '.lv-bar-body{display:flex;flex-direction:column;gap:8px}',
      '.lv-bar-note{font-size:12px;color:#9aa7c1;line-height:1.6}',
      '.lv-video{width:100%;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#000;aspect-ratio:16/9;object-fit:contain;display:block}',
      '.lv-wait{margin-top:2px;color:#fca5a5;font-size:12px;min-height:15px}',
      '.lv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;align-self:flex-start;padding:8px 16px;border:0;border-radius:9px;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1c1302;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;transition:filter .15s ease}',
      '.lv-btn:hover{filter:brightness(1.06)}',
      '.lv-btn.danger{background:linear-gradient(135deg,#f87171,#e5484d);color:#fff}'
    ].join('\n');
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  /* ---------- MQTT（支持通配符主题匹配） ---------- */
  function topicMatch(filter, topic) {
    var f = filter.split('/'), t = topic.split('/'), i = 0, j = 0;
    while (i < f.length) {
      if (f[i] === '#') return true;
      if (f[i] === '+') { if (j >= t.length) return false; i++; j++; continue; }
      if (j >= t.length || f[i] !== t[j]) return false;
      i++; j++;
    }
    return j === t.length;
  }
  function connectMqtt() {
    if (client) return;
    client = window.mqtt.connect(BROKER, {
      clientId: "l54088_live_" + Math.floor(Math.random() * 1e6),
      clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 12000
    });
    client.on('connect', function () {
      connected = true;
      Object.keys(handlers).forEach(function (f) { client.subscribe(f); });
    });
    client.on('close', function () { connected = false; });
    client.on('error', function () { connected = false; });
    client.on('message', function (topic, payload) {
      var txt = payload ? payload.toString() : "";
      Object.keys(handlers).forEach(function (f) {
        if (topicMatch(f, topic)) handlers[f](topic, txt);
      });
    });
  }
  function pub(topic, payload, retain) {
    if (!client || !connected) return false;
    client.publish(topic, payload, { qos: 0, retain: !!retain });
    return true;
  }
  function sub(filter, cb) {
    var exists = handlers.hasOwnProperty(filter);
    handlers[filter] = cb;
    if (client && connected && !exists) client.subscribe(filter);
  }
  function enc(s) { return encodeURIComponent(s); }

  function presenceTopic(room) { return PREFIX + "call/" + enc(room) + "/presence"; }
  function joinTopic(room) { return PREFIX + "call/" + enc(room) + "/join/"; }
  function answerTopic(room) { return PREFIX + "call/" + enc(room) + "/answer/"; }
  function offerTopic(room, uid) { return PREFIX + "call/" + enc(room) + "/offer/" + enc(uid); }

  /* ---------- 对外：聊天界面每次渲染时调用 ---------- */
  function attach(container, key, title) {
    loadMe();
    curEl = container;
    if (curRoom !== key) {
      leaveGuest();
      curRoom = key;
      curTitle = title || "";
      if (me && me.u) subscribeRoom(key);
    }
    renderBar();
  }
  function subscribeRoom(key) {
    sub(presenceTopic(key), function (topic, txt) { if (curRoom === key) onPresence(txt); });
    sub(offerTopic(key, me.u), function (topic, txt) { if (curRoom === key) onOffer(txt); });
  }

  /* ---------- 渲染画面条 ---------- */
  function renderBar() {
    if (!curEl || !curRoom) return;
    var isHost = myRoom === curRoom && myStream;
    var isViewing = !isHost && g && g.room === curRoom && g.stream;
    var elsewhere = !isHost && myRoom && myRoom !== curRoom; // 在共享别的聊天
    var headTag = isHost ? '<span class="lv-bar-tag on">你正在共享</span>'
      : isViewing ? '<span class="lv-bar-tag on">' + esc(g.name) + ' 的屏幕</span>'
      : elsewhere ? '<span class="lv-bar-tag on">共享中（另一个聊天）</span>'
      : '<span class="lv-bar-tag">未共享</span>';

    var body;
    if (isHost) {
      var n = Object.keys(hostPeers).length;
      body = '<div class="lv-bar-note">' + (n ? '有 ' + n + ' 位同学正在看你的屏幕' : '同学打开这个聊天就能看到你的屏幕') + '</div>' +
        '<button type="button" class="lv-btn danger" id="lvStop">停止共享</button>';
    } else if (elsewhere) {
      body = '<div class="lv-bar-note">你正在共享「' + esc(myTitleOf(myRoom)) + '」。这个聊天显示的是别人的画面。</div>' +
        '<button type="button" class="lv-btn danger" id="lvStop">停止共享</button>';
    } else if (isViewing) {
      body = '<video class="lv-video" id="lvVideo" autoplay playsinline></video>' +
        '<div class="lv-wait" id="lvWait"></div>';
    } else {
      body = '<div class="lv-bar-note">把屏幕分享给这个聊天里的同学看，随时可以停止。</div>' +
        '<button type="button" class="lv-btn" id="lvStart">共享我的屏幕</button>';
    }

    curEl.innerHTML = '<div class="lv-bar">' +
      '<div class="lv-bar-head"><span class="lv-bar-title">屏幕共享</span>' + headTag + '</div>' +
      '<div class="lv-bar-body">' + body + '</div>' +
      '</div>';

    var s = $("lvStop"), a = $("lvStart");
    if (s) s.addEventListener("click", stopShare);
    if (a) a.addEventListener("click", startShare);
    if (isViewing && g && g.stream) {
      var v = $("lvVideo");
      if (v) v.srcObject = g.stream;
    }
  }
  function myTitleOf(room) {
    if (!room) return "";
    if (room.indexOf("group:") === 0) return "群聊";
    return room.slice(3);
  }

  /* ---------- 主播 ---------- */
  function startShare() {
    if (!me || !me.u) { alert('请先在聊天里登录，再共享屏幕。'); return; }
    if (!curRoom) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('浏览器不支持屏幕共享，请用最新版 Chrome 或 Edge。');
      return;
    }
    navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 20, max: 30 } }, audio: false })
      .then(function (s) {
        if (myStream) myStream.getTracks().forEach(function (t) { t.stop(); });
        myStream = s;
        myRoom = curRoom;
        hostPeers = {};
        var t = s.getVideoTracks()[0];
        if (t) t.addEventListener('ended', stopShare);
        sub(joinTopic(myRoom) + "+", onJoin);
        sub(answerTopic(myRoom) + "+", onAnswer);
        pub(presenceTopic(myRoom), JSON.stringify({ name: me.r, ts: now() }), true);
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = setInterval(function () {
          pub(presenceTopic(myRoom), JSON.stringify({ name: me.r, ts: now() }), true);
        }, 25000);
        renderBar();
      })
      .catch(function (err) {
        if (err && err.name === 'NotAllowedError') return;
        alert(err && err.name === 'NotFoundError' ? '没有找到可分享的画面。' : '无法开始共享：' + (err && err.message ? err.message : '未知错误'));
      });
  }

  function onJoin(topic) {
    if (!myRoom || !myStream) return;
    var prefix = joinTopic(myRoom);
    if (topic.indexOf(prefix) !== 0) return;
    var uid;
    try { uid = decodeURIComponent(topic.slice(prefix.length)); } catch (e) { return; }
    if (!uid || uid === me.u || hostPeers[uid]) return;
    var p = new RTCPeerConnection(RTC_CFG);
    hostPeers[uid] = p;
    myStream.getTracks().forEach(function (t) { p.addTrack(t, myStream); });
    p.onconnectionstatechange = function () {
      var cs = p.connectionState;
      if (cs === 'disconnected' || cs === 'failed' || cs === 'closed') {
        if (hostPeers[uid] === p) { p.close(); delete hostPeers[uid]; renderBar(); }
      }
    };
    p.createOffer()
      .then(function (offer) { return p.setLocalDescription(offer); })
      .then(function () {
        afterGathering(p, function () {
          if (hostPeers[uid] === p) pub(offerTopic(myRoom, uid), JSON.stringify(p.localDescription), true);
        });
      })
      .catch(function () {});
  }

  function onAnswer(topic, txt) {
    if (!myRoom || !txt) return;
    var prefix = answerTopic(myRoom);
    if (topic.indexOf(prefix) !== 0) return;
    var uid;
    try { uid = decodeURIComponent(topic.slice(prefix.length)); } catch (e) { return; }
    var p = hostPeers[uid];
    if (!p) return;
    try { p.setRemoteDescription(new RTCSessionDescription(JSON.parse(txt))); } catch (e) {}
  }

  function stopShare() {
    if (stopping) return;
    stopping = true;
    var room = myRoom;
    if (myStream) { myStream.getTracks().forEach(function (t) { t.stop(); }); myStream = null; }
    if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
    Object.keys(hostPeers).forEach(function (uid) { if (hostPeers[uid]) hostPeers[uid].close(); });
    hostPeers = {};
    if (room && client && connected) {
      pub(presenceTopic(room), "", true);
    }
    myRoom = null;
    stopping = false;
    renderBar();
  }

  /* ---------- 观众 ---------- */
  function onPresence(txt) {
    if (!curRoom) return;
    if (myRoom === curRoom) { renderBar(); return; } // 我是主播，不看自己
    if (!txt) {
      if (g && g.room === curRoom) { leaveGuest(); }
      renderBar();
      return;
    }
    try {
      var p = JSON.parse(txt);
      if (p && p.name) {
        if (!(g && g.room === curRoom && (g.stream || g.connected))) joinGuest(p.name);
      }
    } catch (e) {}
  }

  function joinGuest(name) {
    if (!me || !me.u || !curRoom) return;
    leaveGuest();
    g = { room: curRoom, name: name || "同学", pc: null, stream: null, connected: false };
    var p = new RTCPeerConnection(RTC_CFG);
    g.pc = p;
    p.ontrack = function (e) {
      var st = e.streams && e.streams[0] ? e.streams[0] : null;
      if (st && g && g.pc === p) { g.stream = st; g.connected = true; renderBar(); }
    };
    p.onconnectionstatechange = function () {
      if (p.connectionState === 'failed' && g && g.pc === p) { leaveGuest(); renderBar(); }
    };
    pub(joinTopic(curRoom) + enc(me.u), "1", false);
    renderBar();
    setTimeout(function () {
      if (g && g.room === curRoom && g.pc && !g.stream) {
        pub(joinTopic(curRoom) + enc(me.u), "1", false);
      }
    }, 6000);
  }

  function onOffer(txt) {
    if (!g || g.room !== curRoom || !g.pc || !txt) return;
    var offer;
    try { offer = new RTCSessionDescription(JSON.parse(txt)); } catch (e) { return; }
    var p = g.pc;
    p.setRemoteDescription(offer)
      .then(function () { return p.createAnswer(); })
      .then(function (ans) { return p.setLocalDescription(ans); })
      .then(function () {
        afterGathering(p, function () {
          if (g && g.pc === p) pub(answerTopic(curRoom) + enc(me.u), JSON.stringify(p.localDescription), false);
        });
      })
      .catch(function () {});
  }

  function leaveGuest() {
    if (g && g.pc) { try { g.pc.close(); } catch (e) {} }
    g = null;
  }

  /* ---------- 工具 ---------- */
  function afterGathering(p, cb) {
    if (p.iceGatheringState === 'complete') { cb(); return; }
    var done = false;
    function finish() { if (done) return; done = true; cb(); }
    p.onicegatheringstatechange = function () { if (p.iceGatheringState === 'complete') finish(); };
    setTimeout(finish, 3500);
  }

  window.LC_LIVE = { attach: attach };

  function init() {
    injectCss();
    loadMe();
    connectMqtt();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
