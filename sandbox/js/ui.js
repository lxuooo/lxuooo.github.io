/* 《沙盘战争》界面逻辑：HUD、侧栏、详情、弹窗、右键菜单 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const UI = {};
  const R = SW.Renderer;
  const G = SW.Game;
  const U = SW.Units;
  const S = SW.State;

  const ui = {
    tool: 'select',
    sidebarTab: 'military',
    inspectorOpen: true,
    minimapCollapsed: false,
    selectedProvinceId: null,
    selectedTileId: null,
    selectedDivisions: [],
    blockRatio: 100,
    hoverProvinceId: null,
    hoverTileId: null,
    hoverDivisionId: null,
    reachable: null,
    tileReach: null,
    reachInfo: null,
    assimilateSel: new Set(),
    adjustSel: new Set(),
    modal: null,
    modalData: {},
    ctxMenu: null,
    customTemplates: [],
    savedLayers: null,
    savedSetup: null,
    lastReport: null,
    setupDraft: { mode: 'block', hotseat: false, p1: 'canglan', p2: 'beiyuan', days: 1 },
    logFilter: 'all'
  };
  SW.ui = ui;
  SW.UI = UI;
  UI.canAct = canAct;
  UI.activeCountryId = activeCountryId;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function state() { return SW.state; }
  function icon(name, size) {
    const s = size || 2;
    return `<img src="${SW.iconURL(name, null, s)}" alt="" style="width:${16 * s}px;height:${16 * s}px;image-rendering:pixelated">`;
  }
  function iconImg(name, variant, scale, cls) {
    return `<img class="${cls || ''}" src="${SW.Sprites.dataURL(name, variant || null, scale || 2)}" alt="">`;
  }
  function flag(countryId, cls, w, h) {
    return `<img class="${cls || 'flag-inline'}" src="${SW.countryFlagURL(countryId, w || 28, h || 18)}" alt="">`;
  }
  function fmtNum(n) {
    return Math.round(n).toLocaleString('en-US');
  }
  function activeCountryId() {
    const st = state();
    if (!st) return null;
    const pl = S.currentPlayer(st);
    return pl ? pl.countryId : null;
  }
  function activeCountry() {
    const id = activeCountryId();
    return id ? state().countries[id] : null;
  }
  function activeMeta() {
    const st = state();
    const id = activeCountryId();
    return id ? SW.countryMeta(id) : SW.NEUTRAL;
  }
  function isHumanCountry(id) { return state().humanCountries.includes(id); }
  function canAct(countryId) {
    const st = state();
    if (!st || st.phase !== 'planning') return false;
    const pl = S.currentPlayer(st);
    if (!pl || pl.countryId !== countryId) return false;
    if (pl.confirmed) return false;
    const c = st.countries[countryId];
    if (!c || c.eliminated) return false;
    return true;
  }
  function requireAct(countryId) {
    if (canAct(countryId)) return true;
    const st = state();
    const pl = S.currentPlayer(st);
    if (pl && pl.confirmed) UI.toast('已确认本回合行动，如需调整请先「撤回确认」', 'error');
    else if (pl && pl.countryId !== countryId) UI.toast('只能操作当前行动玩家', 'error');
    else if (st.phase !== 'planning') UI.toast('推演中，无法操作', 'error');
    else UI.toast('当前无法行动', 'error');
    return false;
  }
  function buildingSprite(id) { return id; }
  function allOrdersForCountry(countryId) {
    return state().orders.filter(o => o.countryId === countryId);
  }
  function orderForDivision(divId) {
    return state().orders.find(o => o.mode === 'detail' && o.divisionIds && o.divisionIds.includes(divId)) || null;
  }
  function playerConfirmedAll() {
    return state().players.every(p => p.confirmed);
  }
  function layerName(st) {
    const li = R.layerIndex(st, R.cam.zoom);
    return SW.LAYER_NAMES[li - 1] || ('第' + li + '层');
  }

  UI.toast = function (msg, type) {
    const layer = document.getElementById('toast-layer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    layer.appendChild(el);
    if (type === 'error' && SW.Audio) SW.Audio.play('error');
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 2800);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
  };

  /* ============================================================
   *  持久化：自定义方案、图层设置、开局偏好
   * ============================================================ */
  UI.loadLocal = function () {
    try { ui.customTemplates = JSON.parse(localStorage.getItem('sw_custom_templates') || '[]'); } catch (e) { ui.customTemplates = []; }
    try {
      const l = JSON.parse(localStorage.getItem('sw_layers') || 'null');
      if (l && l.thresholds && l.features) ui.savedLayers = l;
    } catch (e) { ui.savedLayers = null; }
    try {
      const s = JSON.parse(localStorage.getItem('sw_setup') || 'null');
      if (s && s.p1) ui.savedSetup = s;
    } catch (e) { ui.savedSetup = null; }
    if (ui.savedSetup) ui.setupDraft = Object.assign({}, ui.setupDraft, ui.savedSetup);
    if (!SW.countryById(ui.setupDraft.p1)) ui.setupDraft.p1 = 'canglan';
    if (!SW.countryById(ui.setupDraft.p2) || ui.setupDraft.p2 === ui.setupDraft.p1) {
      ui.setupDraft.p2 = SW.COUNTRIES.find(c => c.id !== ui.setupDraft.p1).id;
    }
  };
  function saveCustomTemplates() {
    try { localStorage.setItem('sw_custom_templates', JSON.stringify(ui.customTemplates)); } catch (e) { /* ignore */ }
  }

  /* ============================================================
   *  选择与工具
   * ============================================================ */
  UI.clearSelection = function () {
    ui.selectedProvinceId = null;
    ui.selectedTileId = null;
    ui.selectedDivisions = [];
    ui.tool = 'select';
    ui.reachable = null;
    ui.tileReach = null;
    ui.reachInfo = null;
    ui.adjustSel = new Set();
  };
  UI.clearTool = function () {
    ui.tool = 'select';
    ui.reachable = null;
    ui.tileReach = null;
    ui.reachInfo = null;
    R.dirty = true;
    UI.renderAll();
  };
  UI.selectProvince = function (p, opts) {
    opts = opts || {};
    const st = state();
    if (!p) return;
    if (ui.tool !== 'select') {
      UI.handleTargetClick(p);
      return;
    }
    ui.selectedProvinceId = p.id;
    if (!opts.keepTile) ui.selectedTileId = null;
    if (!opts.keepDivisions) ui.selectedDivisions = [];
    if (ui.inspectorOpen === false) { ui.inspectorOpen = true; }
    if (opts.sidebarTab) ui.sidebarTab = opts.sidebarTab;
    R.dirty = true;
    UI.renderAll();
  };
  UI.selectTile = function (tile, opts) {
    opts = opts || {};
    const st = state();
    if (!tile) return;
    if (ui.tool !== 'select') {
      UI.handleTargetTile(tile);
      return;
    }
    const p = st.world.byId.get(tile.provinceId);
    ui.selectedTileId = tile.id;
    ui.selectedProvinceId = p ? p.id : null;
    ui.selectedDivisions = [];
    if (ui.inspectorOpen === false) ui.inspectorOpen = true;
    if (opts.sidebarTab) ui.sidebarTab = opts.sidebarTab;
    if (opts.focus) UI.focusOn(tile.x, tile.y, Math.max(R.cam.zoom, 2.6));
    R.dirty = true;
    UI.renderAll();
  };
  UI.selectDivision = function (divId, opts) {
    opts = opts || {};
    const st = state();
    const div = U.getDivision(st, divId);
    if (!div) return;
    if (ui.tool !== 'select') {
      const p = st.world.byId.get(div.provinceId);
      if (p) UI.handleTargetClick(p);
      return;
    }
    const cur = ui.selectedDivisions.slice();
    const sameProv = cur.length && U.getDivision(st, cur[0]) && U.getDivision(st, cur[0]).provinceId === div.provinceId;
    if (opts.additive && sameProv) {
      if (cur.includes(divId)) ui.selectedDivisions = cur.filter(x => x !== divId);
      else ui.selectedDivisions = cur.concat(divId);
    } else if (opts.additive && !sameProv && cur.length) {
      ui.selectedDivisions = [divId];
    } else {
      ui.selectedDivisions = [divId];
    }
    ui.selectedProvinceId = div.provinceId;
    ui.inspectorOpen = true;
    R.dirty = true;
    UI.renderAll();
  };
  UI.focusOn = function (wx, wy, minZoom) {
    const z = minZoom && R.cam.zoom < minZoom ? Math.min(R.maxZoom, minZoom) : R.cam.zoom;
    R.flyTo(wx, wy, z, 220);
  };
  UI.focusDivision = function (divId) {
    const div = U.getDivision(state(), divId);
    if (!div) return;
    UI.focusOn(div.x, div.y, Math.max(R.cam.zoom, 1.3));
  };
  UI.focusProvince = function (pid) {
    const p = state().world.byId.get(pid);
    if (!p) return;
    UI.focusOn(p.city.x, p.city.y, R.cam.zoom);
  };

  UI.setTool = function (tool) {
    const st = state();
    if (tool === 'select') { UI.clearTool(); return; }
    const cid = activeCountryId();
    if (!canAct(cid)) { requireAct(cid); return; }
    // 选中城市/乡村地块时：按地块指挥
    if (ui.selectedTileId) {
      const ft = st.world.tileById.get(ui.selectedTileId);
      if (!ft) { UI.clearSelection(); return; }
      const reach = G.getReachableTile(st, ft.id);
      if (!reach.ok) { UI.toast(reach.msg, 'error'); return; }
      const filtered = {};
      for (const id of Object.keys(reach.reachable)) {
        if (tool === 'attack' && reach.reachable[id] === 'attack') filtered[id] = 'attack';
        if (tool === 'move' && reach.reachable[id] !== 'attack') filtered[id] = reach.reachable[id] === 'sea' ? 'sea' : 'move';
      }
      if (!Object.keys(filtered).length) {
        UI.toast(tool === 'attack' ? '相邻地块中没有可进攻的目标' : '相邻地块中没有可调动的己方地块', 'error');
        return;
      }
      ui.tool = tool; ui.reachInfo = reach; ui.tileReach = filtered; ui.reachable = null;
      if (SW.Audio) SW.Audio.play(tool === 'attack' ? 'order' : 'select');
      R.dirty = true;
      UI.renderAll();
      return;
    }
    if (!ui.selectedProvinceId) { UI.toast('请先选择本方有驻军的省份', 'error'); return; }
    const p = st.world.byId.get(ui.selectedProvinceId);
    if (!p || p.owner !== cid || !(p.troops > 0)) { UI.toast('请选择本方有驻军的省份', 'error'); return; }
    const reach = G.getReachableBlock(st, p.id);
    if (!reach.ok) { UI.toast(reach.msg, 'error'); return; }
    const filtered = {};
    for (const id of Object.keys(reach.reachable)) {
      if (tool === 'attack' && reach.reachable[id] === 'attack') filtered[id] = 'attack';
      if (tool === 'move' && reach.reachable[id] !== 'attack') filtered[id] = reach.reachable[id] === 'sea' ? 'sea' : 'move';
    }
    if (!Object.keys(filtered).length) {
      UI.toast(tool === 'attack' ? '相邻省份中没有可进攻的目标' : '相邻省份中没有可调动的本方省份', 'error');
      return;
    }
    ui.tool = tool; ui.reachInfo = reach; ui.reachable = filtered; ui.tileReach = null;
    if (SW.Audio) SW.Audio.play(tool === 'attack' ? 'order' : 'select');
    R.dirty = true;
    UI.renderAll();
  };

  UI.handleTargetTile = function (tile) {
    const st = state();
    const cid = activeCountryId();
    if (!ui.tool || ui.tool === 'select') return;
    if (!tile) return;
    if (!ui.selectedTileId) {
      const p = st.world.byId.get(tile.provinceId);
      if (p) UI.handleTargetClick(p);
      return;
    }
    if (!ui.tileReach || !ui.tileReach[tile.id]) { UI.toast('该地块不在可行动范围内', 'error'); return; }
    const kind = ui.tileReach[tile.id];
    const type = kind === 'attack' ? 'attack' : 'move';
    const ft = st.world.tileById.get(ui.selectedTileId);
    if (!ft) { UI.toast('请先选择出发地块', 'error'); return; }
    const troops = Math.max(1, Math.round((ft.troops || 0) * ui.blockRatio / 100));
    const res = type === 'attack'
      ? G.orderTileAttack(st, cid, ft.id, tile.id, troops)
      : G.orderTileMove(st, cid, ft.id, tile.id, troops);
    if (!res.ok) { UI.toast(res.msg || '命令失败', 'error'); return; }
    const tp = st.world.byId.get(tile.provinceId);
    UI.toast((type === 'attack' ? '已下达地块进攻：' : '已下达地块调动：') + `${ft.name} → ${tile.name}` +
      (type === 'attack' && tp && tp.owner !== cid && SW.countryById(tp.owner) && !S.atWar(st, cid, tp.owner) ? '（推演时将宣战）' : ''), 'good');
    if (SW.Audio) SW.Audio.play('order');
    ui.tool = 'select'; ui.tileReach = null; ui.reachInfo = null; ui.reachable = null;
    R.dirty = true;
    UI.renderAll();
  };

  UI.handleTargetClick = function (p) {
    const st = state();
    const cid = activeCountryId();
    if (!ui.tool || ui.tool === 'select') return;
    if (!ui.reachable || !ui.reachable[p.id]) { UI.toast('该省份不在可行动范围内', 'error'); return; }
    const kind = ui.reachable[p.id];
    const type = kind === 'attack' ? 'attack' : 'move';
    const fp = st.world.byId.get(ui.selectedProvinceId);
    if (!fp) { UI.toast('请先选择本方省份', 'error'); return; }
    const troops = Math.max(100, Math.round((fp.troops || 0) * ui.blockRatio / 100));
    const res = G.orderMoveBlock(st, cid, fp.id, p.id, troops, type);
    if (!res.ok) { UI.toast(res.msg || '命令失败', 'error'); return; }
    UI.toast((type === 'attack' ? '已下达进攻命令：' : '已下达调动命令：') + p.name + (type === 'attack' && p.owner !== cid && SW.countryById(p.owner) && !S.atWar(st, cid, p.owner) ? '（推演时将宣战）' : ''), 'good');
    if (SW.Audio) SW.Audio.play('order');
    ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
    R.dirty = true;
    UI.renderAll();
  };

  /* ============================================================
   *  总渲染
   * ============================================================ */
  UI.renderAll = function () {
    const st = state();
    if (!st) return;
    UI.renderTopbar();
    UI.renderSidebar();
    UI.renderInspector();
    UI.renderBottomBar();
    UI.updateSafeArea();
    UI.updateToolHint();
    UI.updateZoomReadout();
  };

  UI.updateSafeArea = function () {
    const sidebar = document.getElementById('sidebar');
    const inspector = document.getElementById('inspector');
    const sbVisible = sidebar && getComputedStyle(sidebar).display !== 'none' && sidebar.getBoundingClientRect().width > 0;
    const sLeft = sbVisible ? (sidebar.getBoundingClientRect().width + 20) : 0;
    const sRight = ui.inspectorOpen && inspector && document.documentElement.clientWidth > 1120 ? (inspector.getBoundingClientRect().width + 20) : 0;
    R.setSafe({ left: sLeft, top: 68, right: sRight, bottom: 88 });
    R.dirty = true;
  };

  UI.updateToolHint = function () {
    const el = document.getElementById('tool-hint');
    if (!ui.tool || ui.tool === 'select') { el.classList.add('hidden'); return; }
    const map = {
      move: '调动模式：点击绿色高亮的相邻地块调动兵力 · Esc 取消',
      attack: '进攻模式：点击红色高亮的相邻省份发起进攻 · Esc 取消'
    };
    el.textContent = map[ui.tool] || '';
    el.classList.remove('hidden');
    const cv = document.getElementById('map-canvas');
    cv.classList.toggle('targeting', ui.tool !== 'select');
  };

  UI.updateZoomReadout = function () {
    const st = state();
    if (!st) return;
    const el = document.getElementById('zoom-readout');
    if (el) el.textContent = `${layerName(st)} · ${R.cam.zoom.toFixed(2)}x`;
    const mm = document.getElementById('minimap-wrap');
    if (mm) {
      mm.classList.toggle('move-left', !ui.inspectorOpen || window.innerWidth <= 940);
      mm.classList.toggle('collapsed', ui.minimapCollapsed);
    }
  };

  UI.renderTopbar = function () {
    const st = state();
    const cid = activeCountryId();
    const meta = activeMeta();
    const c = activeCountry();
    if (!c) return;
    document.getElementById('brand-flag-img').src = SW.countryFlagURL(cid, 56, 36);
    document.getElementById('date-text').textContent = S.dateParts(st).text;
    document.getElementById('turn-text').textContent = `第 ${st.turn} 回合`;
    const chip = document.getElementById('mode-chip');
    chip.textContent = st.mode === 'detail' ? '实体沙盘' : '地块兵力';
    const ldr = SW.Chat ? SW.Chat.leader(cid) : null;
    const leaderEl = document.getElementById('leader-text');
    if (leaderEl) leaderEl.textContent = ldr ? `${meta.short} · ${ldr.title}${ldr.name}` : meta.short;
    const topbarEl = document.getElementById('topbar');
    if (topbarEl) topbarEl.style.setProperty('--faction', meta.color);
    const divs = st.divisions.filter(d => d.countryId === cid);
    const men = divs.reduce((n, d) => n + d.men, 0);
    let troops = 0;
    if (st.mode === 'block') for (const p of st.world.provinces) if (p.owner === cid) troops += p.troops || 0;
    const supportCls = c.support < 32 ? ' warn' : c.support >= 65 ? ' good' : '';
    const apPct = Math.max(0, Math.min(100, c.ap / c.maxAP * 100));
    const stats = [
      { ico: 'ico_coin', label: '国库', val: fmtNum(c.treasury), sub: `+${fmtNum(c.lastIncome || 0)}` },
      { ico: 'ico_ap', label: '行动点', val: `${c.ap}/${c.maxAP}`, html: `<div class="ap-bar"><i style="width:${apPct}%"></i></div>` },
      { ico: 'ico_man', label: st.mode === 'detail' ? '现役兵力' : '总兵力', val: st.mode === 'detail' ? `${divs.length}师 ${men}人` : SW.formatTroops(troops), sub: `装配 ${c.armament}%` },
      { ico: 'ico_support', label: '支持率', val: `${Math.round(c.support)}%`, cls: supportCls },
      { ico: 'ico_tax', label: '税率', val: `${c.taxRate}%`, sub: `维持 ${fmtNum(c.lastUpkeep || 0)}` },
      { ico: 'ico_arm', label: '装配率', val: `${Math.round(c.armament)}%` },
      { ico: 'ico_comm', label: '通讯', val: `${c.commLevel} 级`, sub: `上限 ${c.maxAP}` }
    ];
    document.getElementById('stat-strip').innerHTML = stats.map(s => `
      <div class="stat" title="${esc(s.label)}">
        ${icon(s.ico)}
        <div class="s-body">
          <div class="s-label">${s.label}</div>
          <div class="s-value ${s.cls || ''}">${s.val}</div>
          ${s.html || (s.sub ? `<div class="s-sub">${s.sub}</div>` : '')}
        </div>
      </div>`).join('');
    const sndOn = SW.Audio && SW.Audio.isEnabled();
    const unread = SW.Chat ? SW.Chat.totalUnread(st, cid) : 0;
    document.getElementById('top-actions').innerHTML = `
      <button class="tbtn" data-action="open-chat" title="外交电报 · 与各国领袖聊天">${icon('ico_flag', 1)}<span>聊天</span>${unread ? `<i class="chat-badge">${unread > 9 ? '9+' : unread}</i>` : ''}</button>
      <button class="tbtn" data-action="open-report" title="上一回合战报">${icon('ico_shield', 1)}<span>战报</span></button>
      <button class="tbtn" data-action="open-settings" title="设置与图层">${icon('ico_gear', 1)}<span>设置</span></button>
      <button class="tbtn" data-action="open-help" title="玩法说明">${icon('ico_clock', 1)}<span>帮助</span></button>
      <button class="tbtn tbtn-sound ${sndOn ? 'on' : ''}" data-action="toggle-sound" title="开关音效"><span class="sound-dot"></span><span>音效</span></button>`;
  };

  /* ============================================================
   *  侧栏
   * ============================================================ */
  UI.renderSidebar = function () {
    const st = state();
    const tabs = [
      { id: 'military', label: '军政', ico: 'ico_sword' },
      { id: 'build', label: '营建', ico: 'workshop' },
      { id: 'internal', label: '内政', ico: 'ico_support' },
      { id: 'diplomacy', label: '外交', ico: 'ico_flag' },
      { id: 'log', label: '战报', ico: 'ico_map' }
    ];
    document.getElementById('sidebar-tabs').innerHTML = tabs.map(t => `
      <button class="tab ${ui.sidebarTab === t.id ? 'active' : ''}" data-action="set-tab" data-tab="${t.id}">
        <img src="${SW.Sprites.dataURL(t.ico, null, 2)}" alt=""><span>${t.label}</span>
      </button>`).join('');
    const body = document.getElementById('sidebar-body');
    const fn = UI['sidebar_' + ui.sidebarTab];
    body.innerHTML = fn ? fn() : '';
  };

  function lockedCard() {
    const st = state();
    const pl = S.currentPlayer(st);
    if (pl && pl.confirmed) {
      return `<div class="card brass"><div class="row between"><span class="gold">本回合行动已确认</span><button class="btn btn-sm" data-action="unconfirm-turn">撤回确认</button></div><div class="note" style="margin-top:4px">推演将在所有玩家确认后进行。</div></div>`;
    }
    return '';
  }

  UI.sidebar_military = function () {
    const st = state();
    const cid = activeCountryId();
    const c = activeCountry();
    if (!c) return '';
    const meta = activeMeta();
    let html = lockedCard();
    const divs = st.divisions.filter(d => d.countryId === cid && d.men > 0);
    let troops = 0;
    if (st.mode === 'block') for (const p of st.world.provinces) if (p.owner === cid) troops += p.troops || 0;
    const ldr = SW.Chat ? SW.Chat.leader(cid) : { title: meta.leader || '', name: '' };
    html += `<div class="sec">
      <div class="faction-card" style="--fc:${meta.color}">
        <div class="fc-head">
          <div class="fc-flag">${flag(cid, '', 54, 35)}</div>
          <div class="fc-main">
            <div class="fc-name">${esc(meta.name)}</div>
            <div class="fc-sub">${esc(ldr.title)} ${esc(ldr.name)} · <span class="terrain-chip">${st.mode === 'detail' ? '实体沙盘' : '地块兵力模式'}</span></div>
          </div>
        </div>
        <div class="fc-desc">${esc(meta.bonus)}</div>
        <div class="fc-stats">
          <div class="fc-stat"><span>${st.mode === 'detail' ? '现役师' : '控制兵力'}</span><b>${st.mode === 'detail' ? `${divs.length} 师 ${divs.reduce((n, d) => n + d.men, 0)} 人` : SW.formatTroops(troops)}</b></div>
          <div class="fc-stat"><span>装配率</span><b>${Math.round(c.armament)}%</b></div>
          <div class="fc-stat"><span>通讯等级</span><b>${c.commLevel} / 5 级</b></div>
          <div class="fc-stat"><span>行动点上限</span><b>${c.maxAP}</b></div>
        </div>
        <div class="btn-row fc-actions">
          <button class="btn btn-gold" data-action="open-recruit">${icon('ico_man', 1)} ${st.mode === 'detail' ? '征兵 / 编军' : '征兵'}</button>
          <button class="btn" data-action="upgrade-comm" title="消耗 ${G.commCost(st, cid)} 银元与 20 行动点">${icon('ico_comm', 1)} 升级通讯（${fmtNum(G.commCost(st, cid))}）</button>
        </div>
      </div>
    </div>`;

    html += `<div class="sec">
      <div class="sec-title">作战规则</div>
      <div class="card">
        <div class="note">进攻他国省份会在推演时自动宣战；进攻无主之地则直接占领。宣战与停战议和可在「外交」页操作。</div>
        <div class="divider"></div>
        <div class="row between" style="margin-bottom:4px">
          <span><b>撤退概率</b> <span class="muted small">（敌我对比为主，此项为倾向）</span></span>
          <span class="gold" id="retreat-val">${c.retreatSetting}%</span>
        </div>
        <input type="range" min="0" max="100" step="5" value="${c.retreatSetting}" data-input-action="retreat-slider">
        <div class="row between small dim" style="margin-top:2px"><span>0% 死守</span><span>100% 必撤</span></div>
        <div class="note" style="margin-top:5px">即使设置为 100% 撤退，敌军打来时仍会有伤亡；撤退的守军会随机撤往本国其他地块，无路可退则溃散。</div>
      </div>
    </div>`;

    // 待执行命令
    const orders = allOrdersForCountry(cid);
    if (orders.length) {
      html += `<div class="sec"><div class="sec-title">本回合待执行命令<span class="sec-extra">${orders.length} 项</span></div>`;
      for (const o of orders) {
        html += `<div class="card"><div class="row between"><span>${esc(o.label || o.type)}</span><button class="mini-btn" data-action="cancel-order" data-order="${o.id}">取消</button></div></div>`;
      }
      html += `</div>`;
    }

    if (st.mode === 'detail') {
      html += `<div class="sec"><div class="sec-title">部队序列<span class="sec-extra">点击定位</span></div>`;
      if (!divs.length) html += `<div class="note">暂无可战之师，点击上方「征兵 / 编军」组建部队。</div>`;
      const sorted = divs.slice().sort((a, b) => {
        const pa = st.world.byId.get(a.provinceId), pb = st.world.byId.get(b.provinceId);
        return (pa ? pa.name : '').localeCompare(pb ? pb.name : '', 'zh');
      });
      for (const d of sorted) {
        const p = st.world.byId.get(d.provinceId);
        const sel = ui.selectedDivisions.includes(d.id);
        const ord = orderForDivision(d.id);
        html += `<div class="card clickable ${sel ? 'sel' : ''}" data-action="focus-div" data-div="${d.id}">
          <div class="row between"><span style="font-weight:600">${esc(d.name)} <span class="muted small">${esc(d.templateName)}</span></span><span class="gold small">${p ? esc(p.name) : '?'}</span></div>
          <div class="row between small muted" style="margin-top:3px"><span>${d.men} 人 · 装备 ${Math.round((d.armament || 0) * 100)}% · 战力 ${Math.round(d.power)}</span>${ord ? `<span class="gold">${esc(ord.type === 'attack' ? '进攻中' : '行军中')}</span>` : ''}</div>
        </div>`;
      }
      html += `</div>`;
    } else {
      html += `<div class="sec"><div class="sec-title">驻军分布<span class="sec-extra">点击选择地块</span></div>`;
      const own = st.world.provinces.filter(p => p.owner === cid).sort((a, b) => (b.troops || 0) - (a.troops || 0));
      if (!own.some(p => p.troops > 0)) html += `<div class="note">本国暂无驻军，点击「征兵」补充兵力。</div>`;
      for (const p of own) {
        if (!(p.troops > 0)) continue;
        const sel = ui.selectedProvinceId === p.id;
        const ord = orders.find(o => o.mode === 'block' && o.fromProvinceId === p.id);
        html += `<div class="card clickable ${sel ? 'sel' : ''}" data-action="focus-block-prov" data-prov="${p.id}">
          <div class="row between"><span style="font-weight:600">${esc(p.name)}</span><span class="gold">${SW.formatTroops(p.troops)}</span></div>
          <div class="row between small muted" style="margin-top:3px"><span>${SW.TERRAIN[p.terrain].name} · 省会 ${esc(p.city.name)} · ${p.tiles.length} 块地</span>${ord ? `<span class="gold">${ord.type === 'attack' ? '进攻中' : '调动中'}</span>` : ''}</div>
        </div>`;
      }
      html += `</div>`;
      html += `<div class="note">地块模式：点击有驻军的地块，再点底部「调动」或「进攻」，然后点击相邻目标地块（右侧滑块决定出兵比例）。守军撤退时会随机撤往本国其他地块，无路可退则溃散。</div>`;
    }
    return html;
  };

  UI.sidebar_build = function () {
    const st = state();
    const cid = activeCountryId();
    const p = ui.selectedProvinceId ? st.world.byId.get(ui.selectedProvinceId) : null;
    let html = lockedCard();
    if (!p) {
      return html + `<div class="sec"><div class="sec-title">营建</div><div class="card"><div class="note">先在地图上选择一块本国省份，再在此修建要塞、防线、工厂、车间、学堂等设施。</div></div>
        <div class="note">军事设施用于防御、守军训练与装配率；经济设施提高省份经济与税收，并影响人口增长和支持率。</div></div>`;
    }
    if (p.owner !== cid) {
      html += `<div class="card"><div class="row between"><span>当前查看：<b>${esc(p.name)}</b></span><span class="tag red">非本国领土</span></div><div class="note" style="margin-top:4px">只能在本国控制的省份施工。</div></div>`;
    }
    html += `<div class="sec"><div class="sec-title">${esc(p.name)} · 营建<span class="sec-extra">经济 ${S.provinceEconomy(p)}</span></div>`;
    const cons = p.construction || [];
    if (cons.length) {
      html += `<div class="card brass"><div class="small gold" style="margin-bottom:3px">施工队列</div>`;
      for (const it of cons) {
        const def = SW.BUILDINGS[it.type];
        html += `<div class="row between small"><span>${def.name}</span><span class="muted">剩余 ${it.turnsLeft} 回合</span></div>`;
      }
      html += `</div>`;
    }
    const groups = [['军事设施', SW.MIL_BUILDINGS], ['经济设施', SW.ECO_BUILDINGS]];
    for (const [title, ids] of groups) {
      html += `<div class="sec-title" style="margin-top:8px">${title}</div>`;
      for (const bid of ids) {
        const def = SW.BUILDINGS[bid];
        const lv = p.buildings[bid] || 0;
        const queued = cons.filter(x => x.type === bid).length;
        const bc = G.buildCost(st, cid, p.id, bid);
        const maxed = lv + queued >= def.max;
        const disabled = p.owner !== cid || maxed || !canAct(cid);
        html += `<div class="card" style="padding:7px 8px">
          <div class="row" style="align-items:flex-start">
            <img src="${SW.Sprites.dataURL(buildingSprite(bid), null, 2)}" style="width:34px;height:30px;object-fit:contain;image-rendering:pixelated;flex:none" alt="">
            <div style="flex:1;min-width:0">
              <div class="row between"><span style="font-weight:600;white-space:nowrap">${def.name} ${lv > 0 ? `<span class="tag gold">${lv}/${def.max}级</span>` : ''}${queued ? `<span class="tag">施工+${queued}</span>` : ''}</span>
              <span class="small muted" style="white-space:nowrap">${maxed ? '已达上限' : `${fmtNum(bc.cost)} 银元 · ${bc.turns} 回合 · ${bc.ap} 行动点`}</span></div>
              <div class="note">${def.desc}</div>
            </div>
            <button class="btn btn-xs btn-gold" data-action="build" data-building="${bid}" ${disabled ? 'disabled' : ''}>修建</button>
          </div>
        </div>`;
      }
    }
    html += `</div>`;
    return html;
  };

  UI.sidebar_internal = function () {
    const st = state();
    const cid = activeCountryId();
    const c = activeCountry();
    if (!c) return '';
    let html = lockedCard();
    // 支持率与税收
    const own = st.world.provinces.filter(p => p.owner === cid);
    let estIncome = 0;
    for (const p of own) if (S.provinceYields(p)) estIncome += S.provinceEconomy(p) * (c.taxRate / 100) * (1 + ((SW.countryById(cid).mods || {}).tax || 0)) * (0.78 + c.support / 220) * st.daysPerTurn;
    const schools = own.filter(p => (p.buildings.school || 0) > 0).length;
    const wars = Object.keys(c.atWar || {}).filter(id => c.atWar[id] && SW.countryById(id));
    html += `<div class="sec"><div class="sec-title">民心与税收</div>
      <div class="card">
        <div class="row between" style="margin-bottom:5px"><span>支持率</span><span class="${c.support < 32 ? 'bad' : 'good'}"><b>${Math.round(c.support)}%</b></span></div>
        <div class="bar ${c.support < 32 ? 'red' : 'green'}"><i style="width:${Math.round(c.support)}%"></i></div>
        <div class="note" style="margin-top:5px">支持率低于 30% 可能发生叛变；首都失陷后，支持率高于 65 才能继续征兵。学堂 ${schools} 所，正在进行战争 ${wars.length} 场。</div>
        <div class="divider"></div>
        <div class="row between" style="margin-bottom:4px"><span>税率</span><span class="gold" id="tax-val">${c.taxRate}%</span></div>
        <input type="range" min="0" max="50" step="1" value="${c.taxRate}" data-input-action="tax-slider">
        <div class="row between small muted" style="margin-top:4px"><span>预计本回合税收 <b class="gold">${fmtNum(estIncome)}</b></span><span>高于 30% 会降低支持率</span></div>
      </div>
    </div>`;

    // 同化
    const occupied = own.filter(p => p.coreOwner !== cid || p.assimilation < 100);
    html += `<div class="sec"><div class="sec-title">同化<span class="sec-extra">侧栏批量多选</span></div>`;
    if (!occupied.length) {
      html += `<div class="card"><div class="note">最近没有待同化的占领地。占领他国土地后可在侧栏批量多选同化；被侵占但未同化的土地不会提供经济。</div></div>`;
    } else {
      html += `<div class="btn-row" style="margin-bottom:6px">
        <button class="btn btn-xs" data-action="assim-select-all">全选</button>
        <button class="btn btn-xs" data-action="assim-select-none">清空</button>
        <span class="small muted" style="margin-left:auto">被动同化 +2% / 回合</span>
      </div>`;
      for (const p of occupied) {
        const checked = ui.assimilateSel.has(p.id);
        const coreMeta = SW.countryMeta(p.coreOwner);
        let garrison = '';
        if (st.mode === 'detail') {
          const men = U.divisionsInProvince(st, p.id, cid).reduce((n, d) => n + d.men, 0);
          garrison = `驻军 ${men} 人${men >= 60 ? '' : '（不足，民变将成功）'}`;
        } else {
          garrison = `驻军 ${SW.formatTroops(p.troops || 0)}${(p.troops || 0) >= 600 ? '' : '（不足，民变将成功）'}`;
        }
        html += `<div class="card ${checked ? 'sel' : ''}" style="padding:7px 8px">
          <div class="row">
            <input type="checkbox" data-change-action="toggle-assimilate" data-prov="${p.id}" ${checked ? 'checked' : ''}>
            <div style="flex:1;min-width:0">
              <div class="row between"><span style="font-weight:600">${esc(p.name)}</span><span class="small">${flag(p.coreOwner, 'flag-inline', 22, 14)} 原属 ${esc(coreMeta.short)}</span></div>
              <div class="bar-row" style="margin-top:4px"><div class="bar ${p.assimilation >= 60 ? 'green' : 'red'}"><i style="width:${p.assimilation}%"></i></div><span class="small gold">${p.assimilation}%</span></div>
              <div class="small ${p.assimilation < 60 ? 'bad' : 'muted'}" style="margin-top:3px">${garrison}${p.assimilation < 60 ? ' · 低于 60%，主动同化可能激起民变' : ''}</div>
            </div>
          </div>
        </div>`;
      }
      const cnt = ui.assimilateSel.size;
      const apCost = cnt ? Math.max(G.AP_COST.assimilateMin, G.AP_COST.assimilatePer * cnt) : 0;
      html += `<button class="btn btn-gold btn-block" data-action="execute-assimilate" ${cnt ? '' : 'disabled'}>执行同化（已选 ${cnt} 省，消耗 ${apCost || '—'} 行动点）</button>
        <div class="note" style="margin-top:5px">同化率低于 60% 时尝试同化，若失败可能爆发民变：当地有足够驻军可镇压（镇压后驻军留在当地）；驻军太少或没有驻军，民变可能成功并夺走该地。</div>`;
    }
    html += `</div>`;

    html += `<div class="sec"><div class="sec-title">通讯与科技</div>
      <div class="card"><div class="row between"><div><b>通讯等级 ${c.commLevel} / 5</b><div class="note">每级 +20 行动点上限，装配率略增。</div></div>
      <button class="btn btn-sm btn-gold" data-action="upgrade-comm" ${c.commLevel >= 5 || !canAct(cid) ? 'disabled' : ''}>升级（${fmtNum(G.commCost(st, cid))}）</button></div></div>
    </div>`;
    return html;
  };

  UI.sidebar_diplomacy = function () {
    const st = state();
    const cid = activeCountryId();
    const c = activeCountry();
    if (!c) return '';
    let html = lockedCard();
    const myPower = G.countryPower(st, cid);
    html += `<div class="sec"><div class="sec-title">列国态势<span class="sec-extra">本势力战力 ${Math.round(myPower)}</span></div>`;
    for (const meta of SW.COUNTRIES) {
      if (meta.id === cid) continue;
      const other = st.countries[meta.id];
      const atWar = S.atWar(st, cid, meta.id);
      const theirPower = G.countryPower(st, meta.id);
      const rel = Math.max(-100, Math.min(100, Math.round((c.relations && c.relations[meta.id]) || 0)));
      const owned = st.world.provinces.filter(p => p.owner === meta.id).length;
      const pendingPeace = atWar && isHumanCountry(meta.id) && other.peaceOffers && other.peaceOffers[cid] === st.turn;
      html += `<div class="card ${atWar ? 'brass' : ''}">
        <div class="row">
          ${flag(meta.id, 'flag-inline lg', 34, 22)}
          <div style="flex:1;min-width:0">
            <div class="row between"><b>${esc(meta.name)}</b>${other.eliminated ? '<span class="tag red">已灭亡</span>' : atWar ? `<span class="tag red">交战中</span>${pendingPeace ? ' <span class="tag green">对方已提议停战</span>' : ''}` : '<span class="tag">和平</span>'}</div>
            <div class="small muted">${owned} 省 · ${meta.bonus}</div>
          </div>
        </div>
        <div class="bar-row" style="margin-top:6px"><span class="small dim" style="width:26px">我方</span><div class="bar green"><i style="width:${Math.min(100, myPower / Math.max(1, myPower, theirPower) * 100)}%"></i></div><span class="small gold" style="width:34px;text-align:right">${Math.round(myPower)}</span></div>
        <div class="bar-row" style="margin-top:2px"><span class="small dim" style="width:26px">对方</span><div class="bar red"><i style="width:${Math.min(100, theirPower / Math.max(1, myPower, theirPower) * 100)}%"></i></div><span class="small" style="width:34px;text-align:right">${Math.round(theirPower)}</span></div>
        <div class="row between" style="margin-top:6px">
          <span class="small muted">关系 ${rel > 0 ? '+' : ''}${rel}</span>
          <div class="btn-row">
            ${atWar
              ? `<button class="btn btn-xs" data-action="offer-peace" data-country="${meta.id}" ${!canAct(cid) || other.eliminated ? 'disabled' : ''}>${isHumanCountry(meta.id) ? (pendingPeace ? '接受停战' : '提出停战') : '停战议和'}</button>`
              : `<button class="btn btn-xs btn-danger" data-action="declare-war" data-country="${meta.id}" ${!canAct(cid) || other.eliminated ? 'disabled' : ''}>宣战（${G.AP_COST.war} 行动点）</button>`}
          </div>
        </div>
      </div>`;
    }
    html += `</div><div class="note">进攻他国省份时会在推演阶段自动宣战；双人同机模式下停战需要双方在同一回合都提出。</div>`;
    return html;
  };

  UI.sidebar_log = function () {
    const st = state();
    const list = st.log.slice(-80).reverse();
    let html = `<div class="sec"><div class="sec-title">战报纪事<span class="sec-extra">最近 80 条</span></div><div class="ev-list" style="max-height:none">`;
    if (!list.length) html += `<div class="ev-empty">暂无记录</div>`;
    for (const ev of list) {
      const meta = SW.countryMeta(ev.countryId);
      html += `<div class="ev ${ev.type}"><span class="ev-dot"></span><span class="ev-text">${ev.countryId && ev.countryId !== 0 ? `<span class="ev-country">[第${ev.turn}回合·${esc(meta.short)}]</span> ` : `<span class="ev-country">[第${ev.turn}回合]</span> `}${esc(ev.text)}</span></div>`;
    }
    html += `</div></div>`;
    return html;
  };

  /* ============================================================
   *  右侧详情
   * ============================================================ */
  UI.renderInspector = function () {
    const st = state();
    const inspector = document.getElementById('inspector');
    const reopen = document.getElementById('inspector-reopen');
    const showInspector = ui.inspectorOpen && window.innerWidth > 1120;
    inspector.style.display = showInspector ? 'flex' : 'none';
    reopen.classList.toggle('hidden', showInspector || window.innerWidth <= 1120);
    const titleEl = document.getElementById('inspector-title');
    const body = document.getElementById('inspector-body');
    if (!ui.inspectorOpen) { body.innerHTML = ''; return; }
    const cid = activeCountryId();

    // 1) 选中部队
    if (st.mode === 'detail' && ui.selectedDivisions.length) {
      titleEl.textContent = ui.selectedDivisions.length > 1 ? `已选部队（${ui.selectedDivisions.length}）` : '部队详情';
      const divs = ui.selectedDivisions.map(id => U.getDivision(st, id)).filter(Boolean);
      if (!divs.length) { ui.selectedDivisions = []; UI.renderInspector(); return; }
      let html = '';
      const lock = !canAct(cid);
      for (const d of divs) {
        const p = st.world.byId.get(d.provinceId);
        const ord = orderForDivision(d.id);
        const eq = Math.round((d.armament || 0) * 100);
        const comp = d.types || {};
        html += `<div class="card ${divs.length > 1 ? '' : 'brass'}">
          <div class="row between"><span class="prov-title" style="font-size:15px">${esc(d.name)}</span><span class="tag gold">${esc(d.templateName)}</span></div>
          <div class="prov-sub">${flag(d.countryId, 'flag-inline', 20, 13)} ${esc(p ? p.name : '?')} · 第 ${d.slot + 1} 作战群</div>
          <div class="kv"><span class="k">兵力</span><span class="v">${d.men} 人</span></div>
          <div class="kv"><span class="k">装备</span><span class="v">${eq}%（已装备 ${d.equipped} 人）</span></div>
          <div class="bar-row" style="margin:2px 0 5px"><div class="bar ${eq >= 70 ? 'green' : 'red'}"><i style="width:${eq}%"></i></div></div>
          <div class="kv"><span class="k">综合战力</span><span class="v">${Math.round(d.power)}</span></div>
          <div class="kv"><span class="k">行军速度</span><span class="v">${(d.speed || 0).toFixed(2)}（按最慢兵种）</span></div>
          <div class="kv"><span class="k">编制</span><span class="v small">步 ${comp.infantry || 0} · 坦 ${comp.tank || 0} · 炮 ${comp.artillery || 0} · 防 ${comp.aa || 0}</span></div>
          ${ord ? `<div class="kv"><span class="k">当前命令</span><span class="v gold">${esc(ord.label)}</span></div>` : ''}
        </div>`;
      }
      const first = divs[0];
      const sameProv = divs.every(d => d.provinceId === first.provinceId);
      const hasOrders = divs.some(d => orderForDivision(d.id));
      html += `<div class="sec" style="margin-top:8px"><div class="sec-title">指挥</div><div class="btn-row">
        <button class="btn btn-gold btn-sm" data-action="set-tool" data-tool="move" ${lock || !sameProv ? 'disabled' : ''}>${icon('ico_move', 1)} 移动</button>
        <button class="btn btn-danger btn-sm" data-action="set-tool" data-tool="attack" ${lock || !sameProv ? 'disabled' : ''}>${icon('ico_sword', 1)} 进攻</button>
        <button class="btn btn-sm" data-action="open-adjust" data-div="${first.id}" ${lock || divs.length > 1 ? 'disabled' : ''}>调整编制</button>
        ${divs.length > 1 ? `<button class="btn btn-sm" data-action="merge-selected" ${lock || !sameProv ? 'disabled' : ''}>合并所选</button>` : ''}
        <button class="btn btn-sm" data-action="dissolve-div" data-div="${first.id}" ${lock || divs.length > 1 ? 'disabled' : ''}>解散此师</button>
        ${hasOrders ? `<button class="btn btn-sm" data-action="cancel-div-order" data-div="${first.id}">取消命令</button>` : ''}
      </div>
      <div class="note" style="margin-top:7px">移动/进攻时，地图会按最慢兵种速度显示本回合可行军范围（铁路更快、地形更慢，跨海有风浪减员）。一次命令可指挥同省的多个师。</div></div>`;
      body.innerHTML = html;
      return;
    }

    // 2) 选中省份
    const p = ui.selectedProvinceId ? st.world.byId.get(ui.selectedProvinceId) : null;
    if (p) {
      titleEl.textContent = '省份详情';
      const meta = SW.countryMeta(p.owner);
      const terrain = SW.TERRAIN[p.terrain];
      const isOwn = p.owner === cid;
      const yields = S.provinceYields(p);
      const occ = p.coreOwner !== p.owner && p.owner !== 'neutral';
      let html = '';
      const selTile = ui.selectedTileId ? st.world.tileById.get(ui.selectedTileId) : null;
      if (selTile && selTile.provinceId === p.id) {
        const tTerr = SW.TERRAIN[selTile.terrain] || SW.TERRAIN.plain;
        const tOwn = isOwn && canAct(cid);
        const tOrd = st.orders.find(o => o.mode === 'block' && o.countryId === cid && (o.type === 'tileMove' || o.type === 'tileAttack') && o.fromTileId === selTile.id);
        html += `<div class="sec"><div class="sec-title">选中地块<span class="sec-extra">${selTile.type === 'city' ? (selTile.isMain ? '主城 · 城市' : '城市') : '乡村'}地块</span></div>
          <div class="card brass tile-focus">
            <div class="row between"><span class="prov-title" style="font-size:17px">${selTile.isMain ? '★ ' : ''}${esc(selTile.name)}</span><span class="tag gold">${selTile.type === 'city' ? (selTile.isMain ? '主城' : '城市') : '乡村'}</span></div>
            <div class="tile-troop-big"><span>地块驻军</span><b>${SW.formatTroops(selTile.troops || 0)}</b></div>
            <div class="kv"><span class="k">地块地形</span><span class="v">${tTerr.name}（防御 ${tTerr.defense >= 0 ? '+' : ''}${Math.round(tTerr.defense * 100)}%）</span></div>
            <div class="kv"><span class="k">所属省份</span><span class="v">${esc(p.name)} · ${esc(meta.short)}</span></div>
            ${tOrd ? `<div class="kv"><span class="k">当前命令</span><span class="v gold">${esc(tOrd.label)}</span></div>` : ''}
            <div class="btn-row" style="margin-top:7px">
              <button class="btn btn-sm btn-gold" data-action="set-tool" data-tool="move" ${!tOwn || !(selTile.troops > 0) ? 'disabled' : ''}>${icon('ico_move', 1)} 地块调动</button>
              <button class="btn btn-sm btn-danger" data-action="set-tool" data-tool="attack" ${!tOwn || !(selTile.troops > 0) ? 'disabled' : ''}>${icon('ico_sword', 1)} 地块进攻</button>
              <button class="btn btn-sm" data-action="tile-focus" data-tile="${selTile.id}">放大定位</button>
              ${tOrd ? `<button class="btn btn-sm" data-action="cancel-order" data-order="${tOrd.id}" ${!tOwn ? 'disabled' : ''}>取消命令</button>` : ''}
            </div>
            <div class="note" style="margin-top:6px">放大视图下可直接从城市或乡村地块出兵；全省兵力（${SW.formatTroops(p.troops || 0)}）= 省内 ${p.tiles.length} 个地块兵力之和。</div>
          </div></div>`;
      }
      const distTiles = p.tiles || [];
      const totalTr = p.troops || 0;
      html += `<div class="ins-prov-head" style="--fc:${meta.color}">
          <div class="ins-prov-bar"></div>
          <div class="ins-prov-main">
            <div class="prov-title">${esc(p.name)}${p.capital && p.owner !== 'neutral' && p.owner !== 'rebel' ? ' <span class="tag gold">首都</span>' : ''}</div>
            <div class="prov-sub">${flag(p.owner, 'flag-inline', 22, 14)} ${esc(meta.name)} · <span class="terrain-chip">${terrain.name}</span> · 省会 ${esc(p.city.name)}</div>
          </div>
        </div>
        <div class="ins-stat-grid">
          <div class="ins-stat"><span>人口</span><b>${fmtNum(p.population)}</b></div>
          <div class="ins-stat"><span>省份经济</span><b>${S.provinceEconomy(p)}${yields ? '' : ' <em class="bad">无收益</em>'}</b></div>
          <div class="ins-stat"><span>地形防御</span><b>${terrain.defense >= 0 ? '+' : ''}${Math.round(terrain.defense * 100)}%</b></div>
        </div>
        ${p.coreOwner !== p.owner ? `<div class="card occ-card">
          <div class="kv"><span class="k">原属</span><span class="v">${flag(p.coreOwner, 'flag-inline', 18, 12)} ${esc(SW.countryMeta(p.coreOwner).name)} · 同化 ${p.assimilation}%</span></div>
          <div class="bar-row" style="margin-top:3px"><div class="bar ${p.assimilation >= 60 ? 'green' : 'red'}"><i style="width:${p.assimilation}%"></i></div><span class="small gold">${p.assimilation}%</span></div>
        </div>` : ''}`;

      if (st.mode === 'detail') {
        const divs = U.divisionsInProvince(st, p.id);
        html += `<div class="sec"><div class="sec-title">驻军<span class="sec-extra">${divs.length} 个师</span></div>`;
        if (!divs.length) html += `<div class="note">省内暂无驻军。</div>`;
        for (const d of divs) {
          const dm = SW.countryMeta(d.countryId);
          const sel = ui.selectedDivisions.includes(d.id);
          const ownDiv = d.countryId === cid;
          const ord = orderForDivision(d.id);
          html += `<div class="unit-card ${sel ? 'sel' : ''}" data-action="inspector-div" data-div="${d.id}" data-own="${ownDiv ? 1 : 0}">
            <img class="u-flag" src="${SW.countryFlagURL(d.countryId, 28, 18)}" alt="">
            <div class="u-main"><div class="u-name">${esc(d.name)} <span class="muted small">${esc(d.templateName)}</span></div>
            <div class="u-sub">${d.men} 人 · 装备 ${Math.round((d.armament || 0) * 100)}% · 战力 ${Math.round(d.power)}${ord ? ' · ' + esc(ord.label) : ''}</div></div>
            ${ownDiv ? `<span class="tag ${sel ? 'gold' : ''}">${sel ? '已选' : '选择'}</span>` : `<span class="tag red">${esc(dm.short)}</span>`}
          </div>`;
        }
        if (isOwn) {
          html += `<div class="btn-row" style="margin-top:6px">
            <button class="btn btn-sm btn-gold" data-action="select-all-prov-divs" ${!canAct(cid) || !U.divisionsInProvince(st, p.id, cid).length ? 'disabled' : ''}>全选本省师</button>
            <button class="btn btn-sm" data-action="open-recruit" data-prov="${p.id}" ${!canAct(cid) ? 'disabled' : ''}>在此征兵</button>
          </div>`;
        }
        html += `</div>`;
      } else {
        const own = isOwn;
        const defense = 1 + terrain.defense + ((p.buildings.fort || 0) * 0.25 + (p.buildings.line || 0) * 0.12);
        const blockOrd = own ? st.orders.find(o => o.mode === 'block' && o.countryId === cid && o.fromProvinceId === p.id) : null;
        html += `<div class="sec"><div class="sec-title">地块兵力</div>
          <div class="card ${own ? 'brass' : ''} troop-card">
            <div class="troop-sum-line"><span>驻军合计 <span class="dim small">（${p.tiles.length} 个地块之和）</span></span><b class="gold">${SW.formatTroops(p.troops || 0)}</b></div>
            <div class="troop-dist" title="地块兵力分布：金色=城市 / 绿色=乡村">${p.tiles.map(t => `<i style="width:${(p.troops || 0) > 0 ? ((t.troops || 0) / p.troops * 100).toFixed(1) : 0}%;background:${t.type === 'city' ? '#e2c57a' : '#9bcf86'}" title="${esc(t.name)}：${SW.formatTroops(t.troops || 0)}"></i>`).join('')}</div>
            <div class="troop-dist-legend"><span><i class="lg city"></i>城市</span><span><i class="lg village"></i>乡村</span><span class="dim">每段 = 一块地驻军占比</span></div>
            <div class="divider"></div>
            <div class="kv"><span class="k">控制方</span><span class="v">${esc(meta.name)}${own ? '' : '（敌方/中立）'}</span></div>
            <div class="kv"><span class="k">防御修正</span><span class="v">${defense.toFixed(2)}x（地形+工事）</span></div>
            <div class="kv"><span class="k">装配率</span><span class="v">${own ? Math.round(activeCountry().armament) : (SW.countryById(p.owner) ? Math.round(st.countries[p.owner].armament) : 40)}%</span></div>
            ${blockOrd ? `<div class="kv"><span class="k">当前命令</span><span class="v gold">${esc(blockOrd.label)}</span></div>` : ''}
          </div>`;
        if (own) {
          html += `<div class="card ratio-card"><div class="row between"><span class="small">调动 / 出兵比例</span><span class="gold" id="block-ratio-val">${ui.blockRatio}%</span></div>
            <input type="range" min="10" max="100" step="10" value="${ui.blockRatio}" data-input-action="block-ratio-slider">
            <div class="btn-row" style="margin-top:7px">
              <button class="btn btn-sm btn-gold" data-action="set-tool" data-tool="move" ${!canAct(cid) ? 'disabled' : ''}>${icon('ico_move', 1)} 调动</button>
              <button class="btn btn-sm btn-danger" data-action="set-tool" data-tool="attack" ${!canAct(cid) ? 'disabled' : ''}>${icon('ico_sword', 1)} 进攻</button>
              <button class="btn btn-sm" data-action="open-recruit" data-prov="${p.id}" ${!canAct(cid) ? 'disabled' : ''}>征兵</button>
              ${blockOrd ? `<button class="btn btn-sm" data-action="cancel-order" data-order="${blockOrd.id}" ${!canAct(cid) ? 'disabled' : ''}>取消命令</button>` : ''}
            </div></div>`;
        }
        html += `</div>`;
      }

      // 省内地块组成（城市/乡村地块）
      html += `<div class="sec"><div class="sec-title">省内地块<span class="sec-extra">城市 ${p.cities.length} · 乡村 ${p.villages.length} · 合计 ${SW.formatTroops(p.troops || 0)}</span></div>
        <div class="tile-list">
          ${p.cities.map(t => `<button class="tile-chip city ${ui.selectedTileId === t.id ? 'sel' : ''}" data-action="tile-select" data-tile="${t.id}" title="城市地块 · ${SW.TERRAIN[t.terrain].name} · 驻军 ${SW.formatTroops(t.troops || 0)} · 经济 ${t.econ} · 人口 ${fmtNum(t.pop || 0)}">${t.isMain ? '★ ' : ''}${esc(t.name)} <b>${SW.formatTroops(t.troops || 0)}</b></button>`).join('')}
          ${p.villages.map(t => `<button class="tile-chip village ${ui.selectedTileId === t.id ? 'sel' : ''}" data-action="tile-select" data-tile="${t.id}" title="乡村地块 · ${SW.TERRAIN[t.terrain].name} · 驻军 ${SW.formatTroops(t.troops || 0)} · 经济 ${t.econ} · 人口 ${fmtNum(t.pop || 0)}">${esc(t.name)} <b>${SW.formatTroops(t.troops || 0)}</b></button>`).join('')}
        </div>
        <div class="note" style="margin-top:4px">全省兵力 = 各地块驻军之和。放大后可直接点选城市/乡村地块进行调动与进攻，或点上面的地块标签定位。</div>
      </div>`;

      // 建筑概览
      const bList = SW.BUILDING_IDS.filter(id => (p.buildings[id] || 0) > 0);
      html += `<div class="sec"><div class="sec-title">建筑与设施<span class="sec-extra">${bList.length} 类</span></div>`;
      if (!bList.length) html += `<div class="note">尚无建筑。</div>`;
      else {
        html += `<div class="row wrap" style="gap:5px">`;
        for (const bid of bList) {
          const def = SW.BUILDINGS[bid];
          html += `<span class="tag gold" title="${def.desc}">${def.name}${p.buildings[bid] > 1 ? ' ×' + p.buildings[bid] : ''}</span>`;
        }
        html += `</div>`;
      }
      if ((p.construction || []).length) {
        html += `<div class="note" style="margin-top:5px">施工中：${p.construction.map(c => `${SW.BUILDINGS[c.type].name}（${c.turnsLeft}回合）`).join('、')}</div>`;
      }
      if (isOwn) {
        html += `<div class="btn-row" style="margin-top:7px"><button class="btn btn-sm" data-action="open-build-tab">前往营建</button></div>`;
      }
      html += `</div>`;
      body.innerHTML = html;
      return;
    }

    // 3) 默认：概况
    titleEl.textContent = '沙盘概况';
    const c = activeCountry();
    const meta = activeMeta();
    const ldrInfo = SW.Chat ? SW.Chat.leader(meta.id) : { title: '', name: '' };
    const warList = Object.keys(c.atWar || {}).filter(id => c.atWar[id] && SW.countryById(id));
    const myProvs = st.world.provinces.filter(p => p.owner === meta.id).length;
    const myOrders = allOrdersForCountry(meta.id).length;
    body.innerHTML = `
      <div class="ins-prov-head" style="--fc:${meta.color}">
        <div class="ins-prov-bar"></div>
        <div class="ins-prov-main">
          <div class="prov-title">${esc(meta.name)}</div>
          <div class="prov-sub">${flag(meta.id, 'flag-inline', 24, 15)} ${esc(ldrInfo.title)} ${esc(ldrInfo.name)} · ${esc(meta.bonus)}</div>
        </div>
      </div>
      <div class="ins-stat-grid">
        <div class="ins-stat"><span>控制省份</span><b>${myProvs}</b></div>
        <div class="ins-stat"><span>当前战争</span><b>${warList.length ? warList.map(id => esc(SW.countryById(id).short)).join('、') : '无'}</b></div>
        <div class="ins-stat"><span>待执行命令</span><b>${myOrders} 条</b></div>
      </div>
      <div class="card">
        <div class="note" style="line-height:1.7">${esc(meta.desc)}</div>
      </div>
      <div class="sec"><div class="sec-title">操作提示</div>
        <div class="note" style="line-height:1.8">
          · 点击地图上的<b>省份</b>查看人口、经济、驻军、建筑与同化率；数字牌显示各地块汇总兵力。<br>
          · 左键拖动平移地图，滚轮缩放；缩小看全图与兵力总和，放大可看到城市、乡村、水田与建筑。<br>
          · 点击<b>本方有驻军的地块</b>，再点底部「调动 / 进攻」，相邻可行动地块会高亮，点击目标下达命令；右侧滑块决定出兵比例。<br>
          · 右键省份可快速征兵、营建、同化；左侧栏可批量同化、调税率、修建筑、征兵、外交。<br>
          · 本回合全部下令后，点右下角「确定行动」，所有玩家确认后再点「推演回合」。
        </div>
      </div>`;
  };

  /* ============================================================
   *  底部栏
   * ============================================================ */
  UI.renderBottomBar = function () {
    const st = state();
    const cid = activeCountryId();
    const c = activeCountry();
    if (!c) return;
    const pl = S.currentPlayer(st);
    // 玩家标签
    let ptHtml = '';
    for (const p of st.players) {
      const meta = SW.countryMeta(p.countryId);
      const isActive = p.id === st.activePlayer;
      const pc = st.countries[p.countryId];
      const apPct = pc ? Math.max(0, Math.min(100, pc.ap / pc.maxAP * 100)) : 0;
      ptHtml += `<button class="player-tab ${isActive ? 'active' : ''} ${p.confirmed ? 'confirmed' : ''}" data-action="switch-player" data-player="${p.id}" style="--pc:${meta.color}">
        ${flag(p.countryId, '', 32, 20)}
        <span class="pt-name">${st.players.length > 1 ? (p.id === 'p1' ? '玩家一' : '玩家二') + ' · ' : ''}${esc(meta.short)}<br><span class="pt-state">${p.confirmed ? '已确认行动' : `行动中${pc ? ' · AP ' + pc.ap : ''}`}</span><span class="pt-ap"><i style="width:${apPct}%"></i></span></span>
      </button>`;
    }
    document.getElementById('player-tabs').innerHTML = ptHtml;

    // 工具栏
    const lock = !canAct(cid);
    const toolDefs = [
      { id: 'select', label: '选择', ico: 'ico_sword' },
      { id: 'move', label: '调动', ico: 'ico_move' },
      { id: 'attack', label: '进攻', ico: 'ico_war' }
    ];
    let toolsHtml = toolDefs.map(t => `<button class="tool-btn ${ui.tool === t.id ? 'active' : ''}" data-action="set-tool" data-tool="${t.id}" ${t.id !== 'select' && lock ? 'disabled' : ''}><img src="${SW.Sprites.dataURL(t.ico, null, 2)}" alt=""><span>${t.label}</span></button>`).join('');
    toolsHtml += `<div class="tool-sep"></div>
      <button class="tool-btn" data-action="clear-orders" ${lock || !allOrdersForCountry(cid).length ? 'disabled' : ''} title="撤销本势力本回合的全部命令并退还行动点"><img src="${SW.Sprites.dataURL('ico_peace', null, 2)}" alt=""><span>撤销命令</span></button>
      <button class="tool-btn" data-action="fit-map" title="全图视野"><img src="${SW.Sprites.dataURL('ico_layers', null, 2)}" alt=""><span>适屏</span></button>`;
    document.getElementById('order-tools').innerHTML = toolsHtml;

    // 回合控制
    const orderCount = allOrdersForCountry(cid).length;
    const allConfirmed = playerConfirmedAll();
    const confirmed = pl.confirmed;
    let tc = `<div class="turn-status"><b>第 ${st.turn} 回合</b><span class="ts-orders ${orderCount ? 'has' : ''}">待执行 ${orderCount} 条</span><div class="zoom-readout" id="zoom-readout"></div></div>`;
    if (confirmed) {
      tc += `<button class="btn btn-sm" data-action="unconfirm-turn">撤回确认</button>`;
    } else {
      tc += `<button class="btn btn-sm btn-gold" data-action="confirm-turn">确定行动</button>`;
    }
    tc += `<button class="btn ${allConfirmed ? 'btn-primary' : ''}" data-action="resolve-turn" ${allConfirmed ? '' : 'disabled'} title="${allConfirmed ? '推演所有国家行动' : '所有玩家确定行动后才能推演'}">推演回合</button>`;
    document.getElementById('turn-controls').innerHTML = tc;
  };

  /* ============================================================
   *  弹窗：基础
   * ============================================================ */
  UI.openModal = function (kind, data) {
    ui.modal = kind;
    ui.modalData = data || {};
    const tip = document.getElementById('map-tip');
    if (tip) tip.classList.add('hidden');
    if (kind === 'adjust') { ui.adjustSel = new Set(); }
    UI.renderModal();
  };
  UI.closeModal = function () {
    ui.modal = null;
    ui.modalData = {};
    ui.adjustSel = new Set();
    UI.renderModal();
  };
  UI.renderModal = function () {
    const root = document.getElementById('modal-root');
    if (!ui.modal) { root.innerHTML = ''; return; }
    const fn = UI['modal_' + ui.modal];
    root.innerHTML = fn ? fn() : '';
    if (ui.modal === 'report') {
      const cv = root.querySelector('#sit-canvas');
      if (cv) {
        const rep = ui.modalData.report;
        R.drawMiniMap(cv, state(), { highlight: rep.highlights || [], troops: state().mode === 'block', pad: 12 });
      }
    }
    if (ui.modal === 'adjust') UI.bindAdjustDrag();
    if (ui.modal === 'chat') {
      const box = document.getElementById('chat-msgs');
      if (box) box.scrollTop = box.scrollHeight;
      if (ui.chatFocus) {
        const inp = document.getElementById('chat-input');
        if (inp) inp.focus();
        ui.chatFocus = false;
      }
    }
  };

  function modalShell(title, sub, bodyHtml, footerHtml, extraClass, closable) {
    return `<div class="modal-overlay"><div class="modal ${extraClass || ''}">
      <div class="modal-header"><div class="modal-title">${title}</div>${sub ? `<div class="modal-sub">${sub}</div>` : ''}${closable === false ? '' : `<button class="modal-close" data-action="modal-close" title="关闭">×</button>`}</div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div></div>`;
  }

  /* ============================================================
   *  开局弹窗
   * ============================================================ */
  UI.modal_setup = function () {
    const d = ui.setupDraft;
    const countryCard = (c, who) => {
      const isP1 = d.p1 === c.id, isP2 = d.hotseat && d.p2 === c.id;
      const active = who === 'p1' ? isP1 : isP2;
      const tag = isP1 ? '玩家一' : isP2 ? '玩家二' : '';
      const ldr = SW.Chat ? SW.Chat.leader(c.id) : { title: c.leader || '', name: '' };
      return `<button class="country-card ${active ? 'active' : ''}" data-action="setup-${who}" data-country="${c.id}" style="--cc:${c.color}">
        ${flag(c.id, '', 44, 28)}
        <div style="flex:1;min-width:0">
          <div class="cc-name">${esc(c.name)}<span class="cc-leader">${esc(ldr.title)} ${esc(ldr.name)}</span></div>
          <div class="cc-desc">${esc(c.desc)}</div>
          <div class="cc-bonus">${esc(c.bonus)}</div>
        </div>
        ${tag ? `<span class="cc-tag">${tag}</span>` : ''}
      </button>`;
    };
    let body = `
      <div class="setup-hero">
        <h1 class="setup-title">沙盘战争</h1>
        <div class="setup-sub">景和纪事 · 神州像素沙盘</div>
        <div class="setup-flourish"></div>
      </div>
      <div class="setup-block" style="margin-bottom:12px">
        <div class="setup-label">游戏类型</div>
        <div class="mode-card active" style="cursor:default">
          <div class="mc-title">${icon('ico_layers', 1)} 地块兵力沙盘（《文明时代2》式）</div>
          <div class="mc-desc">以中国省级行政区为蓝本的像素沙盘：每个省份由若干城市地块与乡村地块拼成，全省兵力汇总为 k / M 数字。点击有驻军的省份，再点相邻省份即可调动或进攻；守军撤退时随机撤往本国其他省份，车间等设施提升装配率。</div>
        </div>
      </div>
      <div class="setup-row">
        <div class="setup-block">
          <div class="setup-label">一、对局方式</div>
          <div class="choice-row">
            <button class="choice ${!d.hotseat ? 'active' : ''}" data-action="setup-hotseat" data-val="0">单人（人机）<span class="c-sub">其余国家由 AI 控制</span></button>
            <button class="choice ${d.hotseat ? 'active' : ''}" data-action="setup-hotseat" data-val="1">双人同机<span class="c-sub">两位玩家轮流下令</span></button>
          </div>
        </div>
        <div class="setup-block">
          <div class="setup-label">二、回合时长（开局后不可改）</div>
          <div class="choice-row">
            ${[1, 3, 7].map(n => `<button class="choice ${d.days === n ? 'active' : ''}" data-action="setup-days" data-days="${n}">${n} 天 / 回合<span class="c-sub">${n === 1 ? '标准节奏' : n === 3 ? '便于行军' : '大战节奏'}</span></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="setup-block" style="margin-bottom:12px">
        <div class="setup-label">三、玩家一 · 选择势力</div>
        <div class="country-grid">${SW.COUNTRIES.map(c => countryCard(c, 'p1')).join('')}</div>
      </div>`;
    if (d.hotseat) {
      body += `<div class="setup-block" style="margin-bottom:12px">
        <div class="setup-label">四、玩家二 · 选择势力</div>
        <div class="country-grid">${SW.COUNTRIES.map(c => countryCard(c, 'p2')).join('')}</div>
      </div>`;
    }
    body += `<div class="setup-note">
      · 神州大陆（中国省级地图）上有四个大国与五块无主之地（宁夏、海南、台湾、香港、澳门）；历史由你书写。目标：扩展版图、守土安民，控制 65% 省份即达成霸业。<br>
      · 每回合先由玩家下令（调动、进攻、征兵、建筑、同化、外交等），全部确定后统一推演；进攻他国省份会自动宣战，战斗按兵力、装配率、地形与工事结算。<br>
      · 可在游戏内「设置」中自定义缩放图层与各要素的出现层级。
    </div>`;
    return `<div class="modal-overlay"><div class="modal modal-setup">
      <div class="modal-body">${body}</div>
      <div class="modal-footer"><button class="btn btn-primary" style="padding:11px 36px;font-size:15px;letter-spacing:3px" data-action="setup-start">开始沙盘推演</button></div>
    </div></div>`;
  };

  /* ============================================================
   *  征兵 / 编军弹窗
   * ============================================================ */
  UI.openRecruitModal = function (provinceId) {
    const st = state();
    const cid = activeCountryId();
    if (!canAct(cid)) { requireAct(cid); return; }
    const own = st.world.provinces.filter(p => p.owner === cid && p.population >= 22000);
    if (!own.length) { UI.toast('没有可征兵的省份', 'error'); return; }
    let pid = provinceId && st.world.byId.get(provinceId) && st.world.byId.get(provinceId).owner === cid ? provinceId : ui.selectedProvinceId;
    if (!pid || !st.world.byId.get(pid) || st.world.byId.get(pid).owner !== cid) {
      pid = (own.find(p => p.capital) || own[0]).id;
    }
    const baseTpl = SW.TEMPLATES[0];
    const draft = {
      provinceId: pid,
      counts: Object.assign({}, baseTpl.squads),
      templateName: baseTpl.name,
      templateId: baseTpl.id,
      blockTroops: 2000
    };
    UI.openModal('recruit', draft);
  };

  UI.modal_recruit = function () {
    const st = state();
    const cid = activeCountryId();
    const c = activeCountry();
    const d = ui.modalData;
    const own = st.world.provinces.filter(p => p.owner === cid && p.population >= 22000);
    const prov = st.world.byId.get(d.provinceId) || own[0];
    if (!prov) return '';
    const provOptions = own.map(p => `<option value="${p.id}" ${p.id === d.provinceId ? 'selected' : ''}>${esc(p.name)} · 人口 ${fmtNum(p.population)} · 兵营 ${p.buildings.barracks || 0} 级</option>`).join('');
    const lock = !canAct(cid);

    if (st.mode === 'block') {
      const troops = d.blockTroops || 2000;
      const ci = G.recruitBlockCost(st, cid, prov.id, troops);
      const check = G.canRecruit(st, cid, prov.id);
      const html = `
        <div class="card">
          <div class="row"><span style="width:80px">征兵省份</span><select data-change-action="recruit-prov" style="flex:1">${provOptions}</select></div>
          <div class="note" style="margin-top:5px">${check.ok ? '' : `<span class="bad">${esc(check.msg)}</span>`} 地块模式下征兵直接增加该地块兵力（汇总为 k/M 数字），并提高当地装配率影响。</div>
        </div>
        <div class="sec"><div class="sec-title">征兵数量</div>
          <div class="row between"><span>兵力</span><span class="gold" id="rq-block-val" style="font-size:16px;font-weight:700">${SW.formatTroops(troops)}</span></div>
          <input type="range" min="500" max="10000" step="500" value="${troops}" data-input-action="recruit-block-amount">
          <div class="row between small dim"><span>500</span><span>10k</span></div>
          <div class="recruit-summary">
            <div class="rs-item">花费 <b>${fmtNum(ci.cost)}</b> 银元</div>
            <div class="rs-item">行动点 <b>${ci.ap}</b></div>
            <div class="rs-item">占用人口 <b>${fmtNum(troops)}</b></div>
            <div class="rs-item">现有兵力 <b>${SW.formatTroops(prov.troops || 0)}</b></div>
          </div>
        </div>`;
      return modalShell('征兵 · 地块兵力', esc(prov.name), html,
        `<button class="btn" data-action="modal-close">取消</button><button class="btn btn-primary" data-action="recruit-confirm" ${lock || !check.ok || c.treasury < ci.cost || c.ap < ci.ap ? 'disabled' : ''}>确认征兵</button>`, 'modal-lg', true);
    }

    const preview = U.normalizeTemplate(d.counts);
    const costInfo = G.recruitDetailCost(st, cid, prov.id, preview);
    const sum = SW.UNIT_LIST.reduce((n, t) => n + (d.counts[t] || 0), 0);
    const check = G.canRecruit(st, cid, prov.id);
    const templates = SW.TEMPLATES.map(t => ({ id: t.id, name: t.name, squads: t.squads })).concat(ui.customTemplates.map(t => ({ id: t.id, name: t.name, squads: t.squads, custom: true })));
    let html = `<div class="card">
      <div class="row"><span style="width:78px">征兵省份</span><select data-change-action="recruit-prov" style="flex:1">${provOptions}</select></div>
      <div class="row between" style="margin-top:6px"><span class="small muted">人口 ${fmtNum(prov.population)} · 兵营 ${prov.buildings.barracks || 0} 级（征兵 -${(prov.buildings.barracks || 0) * 8}% 费用）</span>${check.ok ? '' : `<span class="small bad">${esc(check.msg)}</span>`}</div>
    </div>
    <div class="sec"><div class="sec-title">编制模板<span class="sec-extra">局外方案会保存在本机</span></div>
      <div class="template-list">
        ${templates.map(t => `<button class="template-chip ${d.templateId === t.id ? 'active' : ''}" data-action="recruit-template" data-template="${t.id}">${esc(t.name)}${t.custom ? ' · 自定' : ''}</button>`).join('')}
      </div>
      <div class="squads-grid">
        ${SW.UNIT_LIST.map(t => {
          const ut = SW.UNIT_TYPES[t];
          const n = d.counts[t] || 0;
          const sp = t === 'infantry' ? 'soldier' : ut.sprite;
          return `<div class="squad-row">
            ${iconImg(t === 'infantry' ? 'soldier' : sp, cid, 2)}
            <div class="sr-info"><div class="sr-name">${ut.name} <span class="muted small">×${n} 班</span></div><div class="sr-sub">每班 ${ut.squadSize} 人 · 战力 ${ut.power} · 速度 ${ut.speed} · 战力成本 ${ut.cost}</div></div>
            <div class="stepper">
              <button data-action="recruit-step" data-type="${t}" data-delta="-1">−</button>
              <span class="st-val">${n}</span>
              <button data-action="recruit-step" data-type="${t}" data-delta="1">+</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="note" style="margin-top:5px">全师固定 32 个班（2 团 × 2 营 × 2 连 × 2 排 × 2 班）；当前合计 <b class="${sum === 32 ? 'good' : 'bad'}">${sum}</b> 班${sum !== 32 ? '，确认时自动按规则补足/裁剪为 32 班' : ''}。调整时建议多留步兵，坦克与火炮造价高但战力强。</div>
    </div>
    <div class="recruit-summary">
      <div class="rs-item">实际兵力 <b>${costInfo.men}</b> 人</div>
      <div class="rs-item">花费 <b>${fmtNum(costInfo.cost)}</b> 银元</div>
      <div class="rs-item">行动点 <b>${costInfo.ap}</b></div>
      <div class="rs-item">预计装备率 <b>${Math.min(98, Math.round((c.armament + 15) / 110 * 100))}%</b></div>
    </div>
    <div class="btn-row" style="margin-top:8px">
      <button class="btn btn-sm" data-action="recruit-recommend">系统推荐（步兵师）</button>
      <button class="btn btn-sm" data-action="recruit-save-template">保存为局外方案</button>
      <button class="btn btn-sm" data-action="open-adjust-tips">编制说明</button>
    </div>
    <div class="note" style="margin-top:6px">征兵命令在回合推演时生效：新师在所选省份编成，消耗当地人口。兵营降低征兵费用；车间与钢铁厂、机械厂提高装配率，让新兵获得装备。</div>`;
    return modalShell('征兵 · 编军', `行动点 ${c.ap}/${c.maxAP} · 国库 ${fmtNum(c.treasury)}`, html,
      `<button class="btn" data-action="modal-close">取消</button><button class="btn btn-primary" data-action="recruit-confirm" ${lock || !check.ok || c.treasury < costInfo.cost || c.ap < costInfo.ap || prov.population < costInfo.men * 12 + 20000 ? 'disabled' : ''}>确认征兵（${fmtNum(costInfo.cost)} 银元）</button>`, 'modal-lg', true);
  };

  /* ============================================================
   *  整编界面
   * ============================================================ */
  UI.openAdjust = function (divId) {
    const st = state();
    const div = U.getDivision(st, divId);
    if (!div) { UI.toast('部队不存在', 'error'); return; }
    if (!requireAct(div.countryId)) return;
    UI.openModal('adjust', { divId });
  };

  UI.modal_adjust = function () {
    const st = state();
    const div = U.getDivision(st, ui.modalData.divId);
    if (!div) { setTimeout(() => UI.closeModal(), 0); return ''; }
    U.refreshDivision(div);
    const meta = SW.countryMeta(div.countryId);
    const p = st.world.byId.get(div.provinceId);
    const eq = Math.round((div.armament || 0) * 100);
    const others = U.divisionsInProvince(st, div.provinceId, div.countryId).filter(d => d.id !== div.id && d.men > 0);

    let body = `<div class="adjust-top">
      <span class="at-name">${esc(div.name)}</span>
      <span class="at-stat">模板：<b>${esc(div.templateName)}</b></span>
      <span class="at-stat">驻地：<b>${p ? esc(p.name) : '?'}</b></span>
      <span class="at-stat">兵力：<b>${div.men}</b> 人</span>
      <span class="at-stat">装备率：<b>${eq}%</b>（${div.equipped} 人）</span>
      <span class="at-stat">战力：<b>${Math.round(div.power)}</b></span>
      <span class="at-stat">速度：<b>${(div.speed || 0).toFixed(2)}</b></span>
      <span class="at-stat">已选：<b class="gold">${ui.adjustSel.size}</b> 人</span>
    </div>
    <div class="adjust-board" id="adjust-board">`;

    const soldierBtn = (so, sqIdx) => {
      const sel = ui.adjustSel.has(so.id);
      let sprite = 'soldier';
      if (so.type === 'tank') sprite = 'tank';
      else if (so.type === 'artillery') sprite = 'artillery';
      else if (so.type === 'aa') sprite = 'aa';
      else sprite = (sqIdx % 2 === 0) ? 'soldier' : 'soldier2';
      const variant = so.equipped ? div.countryId : 'neutral';
      return `<button class="soldier-btn ${so.type} ${sel ? 'sel' : ''} ${so.equipped ? '' : 'unequipped'}" data-action="adjust-soldier" data-soldier="${so.id}" title="${SW.UNIT_TYPES[so.type].name}${so.equipped ? '' : '（未装备武器）'}">${iconImg(sprite, variant, 2)}</button>`;
    };

    let rIdx = 0;
    for (const r of div.regiments) {
      body += `<div class="regiment-block"><div class="reg-header">第 ${rIdx + 1} 团</div>`;
      let bIdx = 0;
      for (const b of r.battalions) {
        body += `<div class="battalion-block"><div class="bn-header">第 ${bIdx + 1} 营</div>`;
        let cIdx = 0;
        for (const c of b.companies) {
          body += `<div class="company-block"><div class="co-header">第 ${cIdx + 1} 连</div>`;
          let pIdx = 0;
          for (const pl of c.platoons) {
            body += `<div class="platoon-row">`;
            let sIdx = 0;
            for (const sq of pl.squads) {
              const ut = SW.UNIT_TYPES[sq.type];
              const canDrop = ui.adjustSel.size > 0;
              body += `<div class="squad-card ${canDrop ? 'drop-ready' : ''}" data-squad="${sq.id}">
                <div class="squad-head"><span>${pIdx + 1}排${sIdx + 1}班</span><span class="sh-type">${ut.short}</span><span>${sq.soldiers.length}/${ut.squadSize}</span>
                ${canDrop ? `<span class="sh-move"><button data-action="adjust-dest-squad" data-squad="${sq.id}" title="把已选士兵移入此班">移入</button></span>` : ''}</div>
                <div class="squad-soldiers">${sq.soldiers.map((so, i) => soldierBtn(so, sq.id ? i : i)).join('')}</div>
              </div>`;
              sIdx++;
            }
            body += `</div>`;
            pIdx++;
          }
          body += `</div>`;
          cIdx++;
        }
        body += `</div>`;
        bIdx++;
      }
      body += `</div>`;
      rIdx++;
    }
    body += `</div>`;
    body += `<div class="adjust-side">
      <button class="btn btn-sm" data-action="adjust-clear" ${ui.adjustSel.size ? '' : 'disabled'}>清空选择</button>
      <button class="btn btn-sm" data-action="adjust-select-all">全选本师</button>
      <span class="note" style="margin-left:6px">点击士兵单选；按住左键拖动可画框多选；选中后点目标班右上角「移入」。</span>
    </div>`;
    body += `<div class="adjust-other"><span>同省其他师：</span>${others.length ? others.map(o => `<button class="btn btn-xs" data-action="adjust-dest-div" data-div="${o.id}" ${ui.adjustSel.size ? '' : 'disabled'}>调入 ${esc(o.name)}（${o.men}人）</button>`).join('') : '<span class="dim">无（只有一个师）</span>'}</div>`;
    body += `<div class="adjust-legend">· 微调人员：把任意士兵调入其他班（兵种随目标班改变），或将士兵调到同省另一个师；也可单独调一个人。<br>· 装备状态随士兵保留：灰暗小人表示未装备武器，会降低战力并拉低装备率。<br>· 右键地图上的师也可随时打开此界面；合并 / 解散在详情栏或右键菜单中操作。</div>`;

    const footer = `<button class="btn btn-danger" data-action="adjust-dissolve">解散此师</button><span class="spacer"></span>
      <button class="btn" data-action="adjust-finish">完成调整</button>`;
    return modalShell('整编界面', esc(meta.name), body, footer, 'modal-xl modal-adjust', true);
  };

  UI.bindAdjustDrag = function () {
    const board = document.getElementById('adjust-board');
    if (!board) return;
    let dragging = false, startX = 0, startY = 0, boxEl = null;
    const modalBody = document.querySelector('.modal-adjust .modal-body');
    const onDown = (e) => {
      if (e.button !== 0) return;
      dragging = false; startX = e.clientX; startY = e.clientY;
      const onMove = (ev) => {
        if (Math.abs(ev.clientX - startX) < 5 && Math.abs(ev.clientY - startY) < 5) return;
        if (!dragging) {
          dragging = true;
          boxEl = document.createElement('div');
          boxEl.className = 'adjust-box';
          document.body.appendChild(boxEl);
        }
        const x = Math.min(startX, ev.clientX), y = Math.min(startY, ev.clientY);
        const w = Math.abs(ev.clientX - startX), h = Math.abs(ev.clientY - startY);
        boxEl.style.left = x + 'px'; boxEl.style.top = y + 'px'; boxEl.style.width = w + 'px'; boxEl.style.height = h + 'px';
      };
      const onUp = (ev) => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        if (boxEl) boxEl.remove();
        if (dragging) {
          dragging = false;
          const x = Math.min(startX, ev.clientX), y = Math.min(startY, ev.clientY);
          const w = Math.abs(ev.clientX - startX), h = Math.abs(ev.clientY - startY);
          let added = 0;
          board.querySelectorAll('.soldier-btn').forEach(btn => {
            const r = btn.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            if (cx >= x && cx <= x + w && cy >= y && cy <= y + h) {
              ui.adjustSel.add(btn.dataset.soldier); added++;
            }
          });
          if (added) {
            const sc = board.scrollTop;
            UI.renderModal();
            const nb = document.getElementById('adjust-board');
            if (nb) nb.scrollTop = sc;
          }
        }
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    };
    board.addEventListener('pointerdown', onDown);
  };

  /* ============================================================
   *  合并选择 / 报告 / 设置 / 帮助
   * ============================================================ */
  UI.openMergeChooser = function (divId) {
    const st = state();
    const div = U.getDivision(st, divId);
    if (!div) return;
    if (!requireAct(div.countryId)) return;
    const others = U.divisionsInProvince(st, div.provinceId, div.countryId).filter(d => d.id !== divId && d.men > 0);
    if (!others.length) { UI.toast('同省没有其他师可合并', 'error'); return; }
    UI.openModal('merge', { divId });
  };
  UI.modal_merge = function () {
    const st = state();
    const div = U.getDivision(st, ui.modalData.divId);
    if (!div) return modalShell('合并部队', '', '<div class="note">部队已不存在。</div>', `<button class="btn" data-action="modal-close">关闭</button>`, '', true);
    const others = U.divisionsInProvince(st, div.provinceId, div.countryId).filter(d => d.id !== div.id && d.men > 0);
    const body = `<div class="note" style="margin-bottom:8px">选择要并入 <b>${esc(div.name)}</b> 的师（消耗 ${G.AP_COST.merge} 行动点，两师须同省）。</div>` +
      others.map(o => `<div class="card clickable" data-action="do-merge" data-target="${div.id}" data-source="${o.id}">
        <div class="row between"><b>${esc(o.name)}</b><span class="gold">${o.men} 人 · ${esc(o.templateName)}</span></div>
        <div class="small muted">战力 ${Math.round(o.power)} · 装备 ${Math.round((o.armament || 0) * 100)}%</div>
      </div>`).join('');
    return modalShell('合并部队', esc(div.name), body, `<button class="btn" data-action="modal-close">取消</button>`, '', true);
  };

  /* ---------- 外交电报 · 聊天 ---------- */
  function chatContactsHtml(st, me, target) {
    return SW.COUNTRIES.filter(c => c.id !== me).map(c => {
      const leader = SW.Chat.leader(c.id);
      const un = SW.Chat.unread(st, me, c.id);
      const th = SW.Chat.thread(st, me, c.id);
      const last = th.length ? th[th.length - 1] : null;
      const preview = last ? (last.from === 'system' ? last.text : `${last.from === me ? '我方' : '对方'}：${last.text}`) : '点击开始对话';
      const war = SW.State.atWar(st, me, c.id);
      return `<button class="chat-contact ${c.id === target ? 'active' : ''}" data-action="chat-select" data-country="${c.id}">
        ${flag(c.id, 'cc-flag', 36, 22)}
        <div class="cc-body">
          <div class="cc-top"><b>${esc(leader.short)}</b><span class="cc-status ${war ? 'war' : ''}">${war ? '交战' : '和平'}</span>${un ? `<i class="cc-unread">${un > 9 ? '9+' : un}</i>` : ''}</div>
          <div class="cc-sub">${esc(c.short)} · ${esc(leader.title)}${esc(leader.name)}</div>
          <div class="cc-prev">${esc(preview.length > 17 ? preview.slice(0, 17) + '…' : preview)}</div>
        </div>
      </button>`;
    }).join('');
  }
  function chatMessagesHtml(st, me, other) {
    const th = SW.Chat.thread(st, me, other);
    if (!th.length) return `<div class="chat-empty">频道已接通，发一句问候吧。</div>`;
    return th.map(m => {
      if (m.from === 'system') return `<div class="chat-sys">${esc(m.text)}</div>`;
      const mine = m.from === me;
      const meta = SW.countryMeta(m.from);
      const ldr = SW.Chat.leader(m.from);
      const who = mine ? `${SW.countryMeta(me).short} · 你` : `${ldr.short} · ${meta.short}`;
      return `<div class="chat-row ${mine ? 'me' : 'them'}">
        ${mine ? '' : flag(m.from, 'msg-flag', 26, 16)}
        <div class="chat-col">
          <div class="chat-who">${esc(who)}<span>第 ${m.turn} 回合</span></div>
          <div class="chat-bubble">${esc(m.text)}</div>
        </div>
        ${mine ? flag(me, 'msg-flag', 26, 16) : ''}
      </div>`;
    }).join('');
  }
  UI.modal_chat = function () {
    const st = state();
    const me = activeCountryId();
    const other = ui.chatTarget;
    if (!other || !SW.Chat) return '';
    const metaMe = SW.countryMeta(me);
    const metaOther = SW.countryMeta(other);
    const leader = SW.Chat.leader(other);
    const war = SW.State.atWar(st, me, other);
    const quicks = ['你好', '停战和谈', '结盟吧', '打得不错', '小心你的边境', '给点建议'];
    const body = `<div class="chat-wrap">
      <div class="chat-contacts">${chatContactsHtml(st, me, other)}</div>
      <div class="chat-main">
        <div class="chat-head">
          ${flag(other, 'ch-flag', 42, 26)}
          <div>
            <div class="ch-name">${esc(metaOther.name)} · ${esc(leader.title)}${esc(leader.name)}</div>
            <div class="ch-sub">${war ? '<span class="bad">交战中</span> · 语气可能不太友好' : '和平往来 · 可聊战局、外交或请教策略'} · 你是 ${esc(metaMe.short)}</div>
          </div>
        </div>
        <div class="chat-msgs" id="chat-msgs">${chatMessagesHtml(st, me, other)}</div>
      </div>
    </div>`;
    const footer = `<div class="chat-quick">${quicks.map(q => `<button class="chat-chip ${q === '停战和谈' && war ? 'hot' : ''}" data-action="chat-quick" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="chat-input-row">
        <input id="chat-input" class="chat-input" type="text" maxlength="200" autocomplete="off" placeholder="输入消息，按 Enter 发送…">
        <button class="btn btn-primary btn-sm" data-action="chat-send">发送</button>
      </div>`;
    return modalShell('外交电报 · 聊天', `${esc(metaMe.name)} 联络频道`, body, footer, 'modal-chat', true);
  };
  UI.openChatModal = function (targetId) {
    const st = state();
    const me = activeCountryId();
    if (!st || !me || !SW.Chat) return;
    const others = SW.COUNTRIES.filter(c => c.id !== me).map(c => c.id);
    let t = targetId || ui.chatTarget;
    if (!t || t === me || !SW.countryById(t)) {
      t = others.find(id => SW.Chat.unread(st, me, id) > 0) || (ui.chatTarget && ui.chatTarget !== me && SW.countryById(ui.chatTarget) ? ui.chatTarget : null) || (me === 'beiyuan' ? 'canglan' : 'beiyuan');
    }
    ui.chatTarget = t;
    SW.Chat.ensureIntro(st, me, t);
    SW.Chat.markRead(st, me, t);
    ui.chatFocus = true;
    UI.openModal('chat', {});
    UI.renderTopbar();
  };
  function chatDeliver(text) {
    const st = state();
    const me = activeCountryId();
    const other = ui.chatTarget;
    if (!me || !other) return;
    const res = SW.Chat.send(st, me, other, text);
    if (!res.ok) { UI.toast(res.msg || '发送失败', 'error'); return; }
    SW.Chat.markRead(st, me, other);
    if (SW.Audio) SW.Audio.play(res.reply ? 'select' : 'order');
    ui.chatFocus = true;
    UI.renderModal();
    UI.renderTopbar();
  }

  /* ---------- 战报 ---------- */
  function renderEventList(events, emptyText) {
    if (!events || !events.length) return `<div class="ev-empty">${emptyText || '无'}</div>`;
    return `<div class="ev-list">` + events.map(ev => {
      const meta = ev.countryId && ev.countryId !== 0 ? SW.countryMeta(ev.countryId) : null;
      return `<div class="ev ${ev.type}"><span class="ev-dot"></span><span class="ev-text">${meta ? `<span class="ev-country">[${esc(meta.short)}]</span> ` : ''}${esc(ev.text)}</span></div>`;
    }).join('') + `</div>`;
  }
  function reportHtml(rep, viewOnly) {
    const st = state();
    const humanFlags = st.humanCountries.map(id => `${flag(id)} ${esc(SW.countryMeta(id).short)}`).join(' ');
    const myByCountry = st.humanCountries.map(id => {
      const evs = rep.events.filter(e => e.countryId === id);
      return `<div class="sec"><div class="sec-title">${esc(SW.countryMeta(id).name)} 的行动结果<span class="sec-extra">${evs.length} 条</span></div>${renderEventList(evs, '本回合没有值得记录的明确行动。')}</div>`;
    }).join('');
    const otherEv = rep.otherEvents || [];
    const table = `<table class="data-table"><thead><tr><th>国家</th><th class="num">省</th><th class="num">人口</th><th class="num">国库</th><th class="num">支持</th><th class="num">装配</th><th class="num">${rep.mode === 'detail' ? '现役' : '兵力'}</th><th class="num">伤亡</th></tr></thead><tbody>` +
      rep.summaries.map(s => `<tr class="${st.humanCountries.includes(s.id) ? 'mine' : ''} ${s.eliminated ? 'elim' : ''}">
        <td>${flag(s.id, 'flag-inline', 22, 14)} ${esc(s.name)}${s.atWar && s.atWar.length ? ' <span class="tag red">战</span>' : ''}</td>
        <td class="num">${s.provinces}</td><td class="num">${fmtNum(s.population)}</td><td class="num">${fmtNum(s.treasury)}</td>
        <td class="num">${s.support}%</td><td class="num">${s.armament}%</td>
        <td class="num">${rep.mode === 'detail' ? `${s.divisions}师/${s.men}人` : SW.formatTroops(s.troops)}</td>
        <td class="num ${s.casualties > 0 ? 'bad' : ''}">${s.casualties > 0 ? '-' + fmtNum(rep.mode === 'detail' ? s.casualties : s.casualties) : '0'}</td>
      </tr>`).join('') + `</tbody></table>`;
    const legend = SW.COUNTRIES.map(c => `<span><i style="background:${c.color}"></i>${esc(c.short)}</span>`).join('') + `<span><i style="background:#6e685a"></i>无主</span><span><i style="background:#f5d682"></i>本回合焦点</span>`;
    const winner = rep.winner ? `<div class="winner-banner">${esc(SW.countryMeta(rep.winner).name)} 达成霸业</div>` : '';
    const fxList = rep.fx || [];
    const nBattle = fxList.filter(x => x.kind === 'battle').length;
    const nCap = fxList.filter(x => x.outcome === 'captured').length;
    const nRepel = fxList.filter(x => x.outcome === 'repelled').length;
    const nStale = fxList.filter(x => x.outcome === 'stalemate' || x.outcome === 'wiped').length;
    const chips = fxList.length
      ? `<div class="report-chips"><span class="rchip">战役 <b>${nBattle}</b></span><span class="rchip gold">占领 <b>${nCap}</b></span><span class="rchip cyan">击退 <b>${nRepel}</b></span><span class="rchip dim">僵持/受挫 <b>${nStale}</b></span></div>`
      : '';
    const chatInc = (rep.chatIncoming || []).filter(x => st.humanCountries.includes(x.to));
    const chatBox = chatInc.length
      ? `<div class="sec report-chat"><div class="sec-title">外交电报<span class="sec-extra">${chatInc.length} 封新消息 · 顶栏「聊天」查看回复</span></div>${chatInc.map(x => `<div class="ev chat-ev">${flag(x.from, 'flag-inline', 22, 14)} <span class="ev-country">[${esc(x.country)}·${esc(x.leader)}]</span> <span class="ev-text">${esc(x.text)}</span></div>`).join('')}</div>`
      : '';
    return `<div class="modal-overlay"><div class="modal modal-report">
      <div class="modal-header">
        <div class="modal-title">第 ${rep.turn} 回合 · 战报</div>
        <div class="modal-sub">${esc(rep.dateText)} · 一回合 ${rep.daysPerTurn} 天 · ${rep.mode === 'detail' ? '实体沙盘' : '地块兵力'} · 下一回合：${esc(rep.nextDateText || '')}</div>
        <button class="modal-close" data-action="${viewOnly ? 'modal-close' : 'close-report'}" title="关闭">×</button>
      </div>
      <div class="modal-body">
        ${winner}
        ${chips}
        <div class="report-grid">
          <div class="report-col">
            <div class="report-headline">
              <div class="rh-title">本回合要闻</div>
              ${rep.headlines && rep.headlines.length ? `<ul>${rep.headlines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<div class="ev-empty">四境无事，各自整军经武。</div>'}
            </div>
            ${chatBox}
            ${myByCountry}
            <div class="sec"><div class="sec-title">他国重要动向<span class="sec-extra">可见情报</span></div>${renderEventList(otherEv, '未侦察到他国重要军事行动。')}</div>
            <div class="sec"><div class="sec-title">各国状况一览</div>${table}</div>
          </div>
          <div class="report-col">
            <div class="sec-title">局势图<span class="sec-extra">推演后态势</span></div>
            <div class="sit-canvas-wrap"><canvas id="sit-canvas" width="700" height="592"></canvas></div>
            <div class="legend-row">${legend}</div>
            <div class="report-note">
              · 斜纹填充表示被占领但尚未同化的土地；焦点省份以金色高亮。<br>
              · 经济：省会城市地块 60、普通城市地块 40、乡村地块 12 为基准，按各自地块地形与建筑修正；被占领且同化率低于 60% 的土地不提供经济。<br>
              · 战争伤亡会降低支持率；战后若干回合出生率会明显回升。海军跨海行军会产生非战斗减员。
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        ${viewOnly
          ? `<button class="btn" data-action="modal-close">关闭</button>`
          : (rep.winner
            ? `<button class="btn" data-action="setup-restart">重新开局</button><button class="btn btn-primary" data-action="close-report">继续观战</button>`
            : `<button class="btn btn-primary" data-action="close-report">继续下一回合</button>`)}
      </div>
    </div></div>`;
  }
  UI.modal_report = function () {
    const rep = ui.modalData.report;
    if (!rep) return '';
    return reportHtml(rep, !!ui.modalData.viewOnly);
  };
  UI.openReportModal = function () {
    const st = state();
    if (st.report) {
      UI.openModal('report', { report: st.report, viewOnly: false });
    } else if (ui.lastReport) {
      UI.openModal('report', { report: ui.lastReport, viewOnly: true });
    } else {
      UI.toast('还没有战报，完成第一回合推演后再来看。', 'error');
    }
  };

  /* ---------- 设置 ---------- */
  UI.openSettingsModal = function () {
    const st = state();
    UI.openModal('settings', { layerCfg: JSON.parse(JSON.stringify(st.layerConfig || SW.DEFAULT_LAYER_CONFIG)) });
  };
  UI.modal_settings = function () {
    const st = state();
    const d = ui.modalData;
    const cfg = d.layerCfg;
    const count = cfg.count;
    const thresholds = cfg.thresholds;
    const features = cfg.features;
    const featureKeys = Object.keys(SW.FEATURE_LABELS);
    let layerRows = '';
    for (let i = 1; i < count; i++) {
      layerRows += `<tr><td>第 ${i + 1} 层起始缩放</td><td><input type="number" step="0.05" min="0.05" max="10" value="${Number(thresholds[i] || 0).toFixed(2)}" data-change-action="layer-threshold" data-index="${i}"></td><td class="dim">当前${R.layerIndex(st, thresholds[i]) === i + 1 ? ' —' : ''}</td></tr>`;
    }
    const featRows = featureKeys.map(k => `<tr><td>${SW.FEATURE_LABELS[k]}</td><td><select data-change-action="layer-feature" data-feature="${k}">${Array.from({ length: count }, (_, i) => `<option value="${i + 1}" ${Math.min(count, features[k] || 1) === i + 1 ? 'selected' : ''}>第 ${i + 1} 层起显示</option>`).join('')}</select></td></tr>`).join('');
    const body = `
      <div class="sec"><div class="sec-title">游戏模式</div>
        <div class="card">
          <b>地块兵力（《文明时代2》式）</b>
          <div class="note">本作只开放地块兵力模式：每个省份汇总为 k / M 兵力数字，进行调动、进攻、征兵、同化与经济建设；地图由像素格组成，省内再分城市/乡村地块。</div>
        </div>
      </div>
      <div class="sec"><div class="sec-title">缩放图层编辑<span class="sec-extra">初始六层，可自定义 4–8 层</span></div>
        <div class="card">
          <div class="row between" style="margin-bottom:6px">
            <span>图层数量</span>
            <select data-change-action="layer-count">${[4, 5, 6, 7, 8].map(n => `<option value="${n}" ${count === n ? 'selected' : ''}>${n} 层</option>`).join('')}</select>
          </div>
          <table class="layer-table"><tbody>${layerRows}</tbody></table>
          <div class="note" style="margin-top:5px">阈值是屏幕每世界像素的缩放倍数。默认 1 层 < 0.95，2 层起 0.95，6 层起 4.80；当前缩放 ${R.cam.zoom.toFixed(2)}。</div>
        </div>
      </div>
      <div class="sec"><div class="sec-title">各要素出现图层<span class="sec-extra">首都→铁路与兵力→城市→乡村与建筑</span></div>
        <div class="card" style="max-height:220px;overflow-y:auto">
          <table class="layer-table"><tbody>${featRows}</tbody></table>
        </div>
      </div>
      <div class="note">回合时长（当前每回合 ${st.daysPerTurn} 天）与对局方式开局后不可更改；可在设置中调整图层并立即生效，配置会保存在本机。</div>`;
    return modalShell('设置', '系统的初始图层设置可在设置内调整', body,
      `<button class="btn btn-sm" data-action="settings-reset-layers">恢复默认图层</button><button class="btn btn-sm btn-danger" data-action="settings-restart">重新开局</button><span class="spacer"></span><button class="btn btn-primary" data-action="settings-save">保存并应用</button>`, 'modal-lg', true);
  };

  /* ---------- 帮助 ---------- */
  UI.modal_help = function () {
    const body = SW.HELP_SECTIONS.map(sec => `<div class="help-sec"><h4>${esc(sec.title)}</h4><ul>${sec.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('') +
      `<div class="help-sec"><h4>操作与快捷键</h4><div class="note" style="line-height:1.9">
        · 鼠标左键拖动：平移地图；滚轮：以光标为中心缩放。<br>
        · 左键点击：选择省份 / 地块；点击数字牌也可选中该地块。<br>
        · 鼠标右键：省份快捷菜单（征兵、营建、同化）。<br>
        · <kbd>Esc</kbd>：取消当前命令模式 / 关闭菜单与弹窗；<kbd>+</kbd> <kbd>-</kbd>：缩放；<kbd>F</kbd>：全图适屏；<kbd>空格</kbd>：确定 / 撤回行动。<br>
        · 底部「适屏」按钮可恢复全图视野；右下角局势图可点击跳转。
      </div></div>`;
    return modalShell('玩法说明', '《沙盘战争》· 景和纪事', body, `<button class="btn btn-primary" data-action="modal-close">知道了</button>`, 'modal-lg', true);
  };

  /* ============================================================
   *  右键菜单
   * ============================================================ */
  UI.showCtxMenu = function (x, y, title, items) {
    ui.ctxMenu = { items };
    const el = document.getElementById('context-menu');
    el.innerHTML = `<div class="ctx-title">${esc(title)}</div>` + items.map((it, i) =>
      it.sep ? '<div class="ctx-sep"></div>' : `<button class="ctx-item ${it.danger ? 'danger' : ''}" data-action="ctx" data-idx="${i}" ${it.disabled ? 'disabled' : ''}>${it.label}</button>`
    ).join('');
    el.classList.remove('hidden');
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    el.style.top = Math.min(y, window.innerHeight - h - 8) + 'px';
  };
  UI.hideCtxMenu = function () {
    const el = document.getElementById('context-menu');
    if (el) el.classList.add('hidden');
    ui.ctxMenu = null;
  };
  UI.onRightClick = function (marker, prov, x, y) {
    const st = state();
    const cid = activeCountryId();
    if (marker && marker.type === 'division') {
      const div = U.getDivision(st, marker.id);
      if (!div) return;
      const own = div.countryId === cid && isHumanCountry(div.countryId);
      const can = own && canAct(cid);
      const others = U.divisionsInProvince(st, div.provinceId, cid).filter(d => d.id !== div.id && d.men > 0);
      const ord = orderForDivision(div.id);
      const items = [
        { label: '查看所属省份', fn: () => { ui.selectedDivisions = []; UI.selectProvince(st.world.byId.get(div.provinceId)); } },
        { sep: true },
        { label: '调整编制…', disabled: !can, fn: () => UI.openAdjust(div.id) },
        { label: '合并到同省其他师…', disabled: !can || !others.length, fn: () => UI.openMergeChooser(div.id) },
        { label: '解散此师', danger: true, disabled: !can, fn: () => { const r = G.dissolveDivision(st, cid, div.id); if (r.ok) { UI.toast(r.msg, 'good'); ui.selectedDivisions = ui.selectedDivisions.filter(id => id !== div.id); } else UI.toast(r.msg, 'error'); UI.renderAll(); R.dirty = true; } },
        { sep: true },
        { label: '取消该师命令', disabled: !can || !ord, fn: () => { if (ord) { G.removeOrder(st, ord.id); UI.toast('已取消命令并退还行动点', 'good'); UI.renderAll(); R.dirty = true; } } }
      ];
      UI.showCtxMenu(x, y, `${div.name} · ${div.men}人`, items);
      return;
    }
    if (!prov) return;
    const own = prov.owner === cid && isHumanCountry(cid);
    const can = own && canAct(cid);
    const items = [{ label: '查看省份详情', fn: () => { ui.selectedDivisions = []; UI.selectProvince(prov); } }];
    if (own) {
      items.push({ sep: true });
      items.push({ label: '在此征兵…', disabled: !can, fn: () => { UI.selectProvince(prov); UI.openRecruitModal(prov.id); } });
      items.push({ label: '营建建筑…', disabled: !can, fn: () => { ui.selectedDivisions = []; UI.selectProvince(prov, { sidebarTab: 'build' }); } });
      const needsAssim = (prov.coreOwner !== cid || prov.assimilation < 100);
      items.push({ label: '同化此省（6 行动点）', disabled: !can || !needsAssim, fn: () => { const r = G.assimilateOrder(st, cid, [prov.id]); if (r.ok) UI.toast('已加入同化命令', 'good'); else UI.toast(r.msg, 'error'); UI.renderAll(); } });
    }
    UI.showCtxMenu(x, y, prov.name, items);
  };

  /* ============================================================
   *  事件分发
   * ============================================================ */
  UI.onAction = function (action, el) {
    const st = state();
    if (!st) return;
    const ds = el.dataset || {};
    const cid = activeCountryId();
    switch (action) {
      /* 顶部 */
      case 'open-report': UI.openReportModal(); break;
      case 'open-settings': UI.openSettingsModal(); break;
      case 'open-help': UI.openModal('help', {}); break;
      case 'toggle-sound': {
        const on = SW.Audio ? SW.Audio.toggle() : false;
        UI.toast(on ? '音效已开启' : '音效已关闭', 'good');
        UI.renderTopbar();
        break;
      }
      case 'modal-close': UI.closeModal(); break;
      /* 侧栏标签 */
      case 'set-tab': ui.sidebarTab = ds.tab; UI.renderSidebar(); break;
      /* 玩家切换 */
      case 'switch-player': {
        if (st.phase !== 'planning') { UI.toast('推演结算中', 'error'); break; }
        const pl = st.players.find(p => p.id === ds.player);
        if (!pl) break;
        if (st.activePlayer !== pl.id) {
          st.activePlayer = pl.id;
          ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
          ui.selectedDivisions = []; ui.selectedProvinceId = null;
          UI.renderAll(); R.dirty = true;
        }
        break;
      }
      /* 工具 */
      case 'set-tool': UI.setTool(ds.tool); break;
      case 'fit-map': R.fit(); R.dirty = true; UI.updateZoomReadout(); break;
      case 'clear-orders': {
        if (!requireAct(cid)) break;
        G.clearOrdersForCountry(st, cid);
        UI.toast('已撤销本势力全部待执行命令，行动点已退还', 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 回合 */
      case 'confirm-turn': {
        const pl = S.currentPlayer(st);
        if (!pl) break;
        if (pl.confirmed) { UI.toast('已经确认过了', 'error'); break; }
        pl.confirmed = true;
        if (st.countries[pl.countryId]) st.countries[pl.countryId].confirmed = true;
        ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
        UI.toast(`${SW.countryMeta(pl.countryId).name} 已确认本回合行动`, 'good');
        if (st.players.length > 1) {
          const next = st.players.find(p => !p.confirmed && p.id !== pl.id);
          if (next) {
            st.activePlayer = next.id;
            ui.selectedDivisions = []; ui.selectedProvinceId = null;
          }
        }
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'unconfirm-turn': {
        const pl = S.currentPlayer(st);
        if (!pl) break;
        pl.confirmed = false;
        if (st.countries[pl.countryId]) st.countries[pl.countryId].confirmed = false;
        UI.toast('已撤回确认，可继续调整命令', 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'resolve-turn': {
        if (st.phase !== 'planning') break;
        if (!playerConfirmedAll()) { UI.toast('请所有玩家先点击「确定行动」', 'error'); break; }
        UI.hideCtxMenu();
        st.phase = 'resolving';
        try {
          const report = G.resolveTurn(st);
          ui.lastReport = report;
          ui.selectedDivisions = []; ui.selectedProvinceId = null; ui.selectedProvinceId = null;
          ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
          ui.assimilateSel = new Set();
          const fxList = report.fx || [];
          const openReport = () => {
            UI.openModal('report', { report, viewOnly: false });
            UI.renderAll(); R.dirty = true;
            if (report.winner && SW.Audio) SW.Audio.play('victory');
          };
          if (SW.Fx && SW.Fx.startResolveFx && fxList.length && !window.SW_FX_DISABLED) {
            if (SW.Audio) SW.Audio.play('turn');
            UI.renderAll(); R.dirty = true;
            SW.Fx.startResolveFx(fxList, openReport);
          } else {
            if (SW.Audio && !window.SW_FX_DISABLED) SW.Audio.play('turn');
            openReport();
          }
        } catch (err) {
          console.error('推演出错', err);
          st.phase = 'planning';
          UI.toast('推演出现异常：' + (err && err.message ? err.message : err), 'error');
          UI.renderAll();
        }
        break;
      }
      case 'close-report': {
        let newChats = 0;
        if (ui.modal === 'report' && !ui.modalData.viewOnly) {
          if (st.report && st.report.chatIncoming) {
            const meCid = activeCountryId();
            newChats = st.report.chatIncoming.filter(x => x.to === meCid).length;
          }
          if (st.report) G.closeReport(st);
          st.report = null;
        }
        UI.closeModal();
        if (newChats > 0) UI.toast(`收到 ${newChats} 封新外交电报，点顶栏「聊天」查看`, 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 聊天 */
      case 'open-chat': UI.openChatModal(); break;
      case 'tile-select': {
        const t = st.world.tileById.get(ds.tile);
        if (t) UI.selectTile(t, { focus: true });
        break;
      }
      case 'tile-focus': {
        const t = st.world.tileById.get(ds.tile);
        if (t) UI.focusOn(t.x, t.y, Math.max(R.cam.zoom, 2.8));
        break;
      }
      case 'chat-select': UI.openChatModal(ds.country); break;
      case 'chat-send': {
        const inp = document.getElementById('chat-input');
        const txt = inp ? inp.value : '';
        if (!txt || !txt.trim()) { UI.toast('请输入要发送的内容', 'error'); break; }
        chatDeliver(txt);
        break;
      }
      case 'chat-quick': chatDeliver(ds.text || ''); break;
      case 'setup-restart': {
        st.report = null;
        UI.openModal('setup', {});
        break;
      }
      /* 军政 */
      case 'open-recruit': UI.openRecruitModal(ds.prov || null); break;
      case 'upgrade-comm': {
        if (!requireAct(cid)) break;
        const r = G.upgradeComm(st, cid);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        UI.renderAll();
        break;
      }
      case 'toggle-roe': {
        if (!requireAct(cid)) break;
        const c = st.countries[cid];
        c.roeRealFight = !c.roeRealFight;
        UI.toast(c.roeRealFight ? '交战规则：遇敌即战' : '交战规则：对峙优先（只有进攻或对方进攻才打）', 'good');
        UI.renderAll();
        break;
      }
      case 'focus-div': {
        const div = U.getDivision(st, ds.div);
        if (div) {
          ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
          ui.selectedDivisions = [div.id];
          ui.selectedProvinceId = div.provinceId;
          ui.inspectorOpen = true;
          UI.focusDivision(div.id);
          UI.renderAll();
        }
        break;
      }
      case 'focus-block-prov': {
        ui.tool = 'select'; ui.reachable = null; ui.reachInfo = null;
        ui.selectedProvinceId = ds.prov;
        ui.selectedDivisions = [];
        ui.inspectorOpen = true;
        UI.focusProvince(ds.prov);
        UI.renderAll();
        break;
      }
      case 'cancel-order': {
        const o = G.orderById(st, ds.order);
        if (!o) break;
        if (!requireAct(o.countryId)) break;
        G.removeOrder(st, o.id);
        UI.toast('已取消命令并退还行动点', 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'cancel-div-order': {
        const div = U.getDivision(st, ds.div);
        if (!div) break;
        if (!requireAct(div.countryId)) break;
        G.removeOrdersForDivisions(st, div.countryId, [div.id]);
        UI.toast('已取消该师命令', 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 营建 */
      case 'build': {
        if (!requireAct(cid)) break;
        const pid = ui.selectedProvinceId;
        if (!pid) { UI.toast('请先选择省份', 'error'); break; }
        const r = G.build(st, cid, pid, ds.building);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        if (r.ok && SW.Audio) SW.Audio.play('coin');
        UI.renderAll();
        break;
      }
      case 'open-build-tab': ui.sidebarTab = 'build'; UI.renderSidebar(); break;
      /* 内政 */
      case 'assim-select-all': {
        ui.assimilateSel = new Set(st.world.provinces.filter(p => p.owner === cid && (p.coreOwner !== cid || p.assimilation < 100)).map(p => p.id));
        UI.renderSidebar();
        break;
      }
      case 'assim-select-none': ui.assimilateSel = new Set(); UI.renderSidebar(); break;
      case 'execute-assimilate': {
        if (!requireAct(cid)) break;
        const ids = Array.from(ui.assimilateSel);
        if (!ids.length) { UI.toast('请先勾选要同化的省份', 'error'); break; }
        const r = G.assimilateOrder(st, cid, ids);
        if (r.ok) { UI.toast(`已加入同化命令（${ids.length} 省），推演时执行`, 'good'); ui.assimilateSel = new Set(); }
        else UI.toast(r.msg, 'error');
        UI.renderAll();
        break;
      }
      /* 外交 */
      case 'declare-war': {
        if (!requireAct(cid)) break;
        const r = G.declareWarAction(st, cid, ds.country);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        if (r.ok && SW.Audio) SW.Audio.play('war');
        UI.renderAll();
        break;
      }
      case 'offer-peace': {
        if (!requireAct(cid)) break;
        const r = G.makePeaceAction(st, cid, ds.country);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        UI.renderAll();
        break;
      }
      /* 详情栏 */
      case 'close-inspector': {
        ui.inspectorOpen = false;
        UI.renderAll();
        break;
      }
      case 'open-inspector': {
        ui.inspectorOpen = true;
        UI.renderAll();
        break;
      }
      case 'inspector-div': {
        const own = ds.own === '1';
        if (own) {
          UI.selectDivision(ds.div, { additive: true });
        } else {
          const d = U.getDivision(st, ds.div);
          if (d) UI.toast(`敌方部队：${d.name}（${d.men} 人，战力 ${Math.round(d.power)}）`, 'error');
        }
        break;
      }
      case 'select-all-prov-divs': {
        const pid = ui.selectedProvinceId;
        if (!pid) break;
        ui.selectedDivisions = U.divisionsInProvince(st, pid, cid).map(d => d.id);
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'open-adjust': UI.openAdjust(ds.div); break;
      case 'open-merge': UI.openMergeChooser(ds.div); break;
      case 'merge-selected': {
        if (!requireAct(cid)) break;
        if (ui.selectedDivisions.length < 2) break;
        const ids = ui.selectedDivisions.slice();
        const target = ids.shift();
        let okAll = true, msg = '';
        for (const src of ids) {
          const r = G.mergeDivisions(st, cid, target, src);
          if (!r.ok) { okAll = false; msg = r.msg; break; }
          msg = r.msg;
        }
        UI.toast(okAll ? '合并完成' : msg, okAll ? 'good' : 'error');
        ui.selectedDivisions = [target];
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'dissolve-div': {
        if (!requireAct(cid)) break;
        const r = G.dissolveDivision(st, cid, ds.div);
        if (r.ok) ui.selectedDivisions = ui.selectedDivisions.filter(id => id !== ds.div);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'do-merge': {
        if (!requireAct(cid)) break;
        const r = G.mergeDivisions(st, cid, ds.target, ds.source);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        UI.closeModal();
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 右键菜单 */
      case 'ctx': {
        const item = ui.ctxMenu && ui.ctxMenu.items[Number(ds.idx)];
        UI.hideCtxMenu();
        if (item && item.fn && !item.disabled) item.fn();
        break;
      }
      /* 开局设置 */
      case 'setup-mode': ui.setupDraft.mode = ds.mode; UI.renderModal(); break;
      case 'setup-hotseat': {
        ui.setupDraft.hotseat = ds.val === '1';
        if (ui.setupDraft.hotseat && ui.setupDraft.p2 === ui.setupDraft.p1) {
          ui.setupDraft.p2 = SW.COUNTRIES.find(c => c.id !== ui.setupDraft.p1).id;
        }
        UI.renderModal();
        break;
      }
      case 'setup-days': ui.setupDraft.days = Number(ds.days); UI.renderModal(); break;
      case 'setup-p1': {
        const id = ds.country;
        if (ui.setupDraft.hotseat && id === ui.setupDraft.p2) {
          ui.setupDraft.p2 = ui.setupDraft.p1;
        }
        ui.setupDraft.p1 = id;
        UI.renderModal();
        break;
      }
      case 'setup-p2': {
        const id = ds.country;
        if (id === ui.setupDraft.p1) {
          ui.setupDraft.p1 = ui.setupDraft.p2;
        }
        ui.setupDraft.p2 = id;
        UI.renderModal();
        break;
      }
      case 'setup-start': UI.startGame(); break;
      /* 征兵弹窗 */
      case 'recruit-step': {
        const d = ui.modalData;
        const t = ds.type, delta = Number(ds.delta);
        d.counts[t] = Math.max(0, Math.min(32, (d.counts[t] || 0) + delta));
        d.templateId = 'custom';
        d.templateName = '定制师';
        UI.renderModal();
        break;
      }
      case 'recruit-template': {
        const d = ui.modalData;
        const tpl = SW.TEMPLATES.find(t => t.id === ds.template) || ui.customTemplates.find(t => t.id === ds.template);
        if (tpl) { d.counts = Object.assign({}, tpl.squads); d.templateId = tpl.id; d.templateName = tpl.name; }
        UI.renderModal();
        break;
      }
      case 'recruit-recommend': {
        const d = ui.modalData;
        const tpl = SW.TEMPLATES[0];
        d.counts = Object.assign({}, tpl.squads); d.templateId = tpl.id; d.templateName = tpl.name;
        UI.toast('已套用系统推荐方案：步兵师', 'good');
        UI.renderModal();
        break;
      }
      case 'recruit-save-template': {
        const d = ui.modalData;
        const name = (window.prompt('为这套编制命名（将保存为本机的局外方案）：', d.templateName || '我的方案') || '').trim();
        if (!name) break;
        const sq = U.normalizeTemplate(d.counts);
        const id = 'custom' + Date.now();
        ui.customTemplates.push({ id, name, squads: sq });
        saveCustomTemplates();
        d.templateId = id; d.templateName = name; d.counts = Object.assign({}, sq);
        UI.toast(`已保存局外方案「${name}」`, 'good');
        UI.renderModal();
        break;
      }
      case 'open-adjust-tips': UI.toast('征兵后得到 2 团 × 2 营 × 2 连 × 2 排 × 2 班 = 32 个班；可在整编界面继续微调人员与兵种。', 'good'); break;
      case 'recruit-confirm': {
        if (!requireAct(cid)) break;
        const d = ui.modalData;
        const prov = st.world.byId.get(d.provinceId);
        if (!prov) break;
        let r;
        if (st.mode === 'block') r = G.orderRecruitBlock(st, cid, prov.id, d.blockTroops || 2000);
        else {
          const sq = U.normalizeTemplate(d.counts);
          r = G.orderRecruitDetail(st, cid, prov.id, sq, d.templateName || '定制师');
        }
        if (!r.ok) { UI.toast(r.msg, 'error'); break; }
        UI.toast(st.mode === 'block' ? `已下达征兵命令：${prov.name} +${SW.formatTroops(d.blockTroops || 2000)}` : `已下达征兵命令：${prov.name} · ${d.templateName}`, 'good');
        if (SW.Audio) SW.Audio.play('order');
        UI.closeModal();
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 整编 */
      case 'adjust-soldier': {
        const id = ds.soldier;
        if (ui.adjustSel.has(id)) ui.adjustSel.delete(id); else ui.adjustSel.add(id);
        const board = document.getElementById('adjust-board');
        const sc = board ? board.scrollTop : 0;
        UI.renderModal();
        const nb = document.getElementById('adjust-board');
        if (nb) nb.scrollTop = sc;
        break;
      }
      case 'adjust-clear': ui.adjustSel = new Set(); UI.renderModal(); break;
      case 'adjust-select-all': {
        const div = U.getDivision(st, ui.modalData.divId);
        if (div) ui.adjustSel = new Set(U.soldiersOf(div).map(s => s.id));
        UI.renderModal();
        break;
      }
      case 'adjust-dest-squad': {
        const div = U.getDivision(st, ui.modalData.divId);
        if (!div) break;
        if (!ui.adjustSel.size) { UI.toast('请先选择士兵，再点「移入」', 'error'); break; }
        const dest = U.squadsOf(div).find(sq => sq.id === ds.squad);
        if (!dest) break;
        const n = U.moveSoldiersInDivision(st, div, Array.from(ui.adjustSel), dest);
        ui.adjustSel = new Set();
        U.refreshDivision(div);
        const board = document.getElementById('adjust-board');
        const sc = board ? board.scrollTop : 0;
        UI.renderModal();
        const nb = document.getElementById('adjust-board');
        if (nb) nb.scrollTop = sc;
        UI.toast(`已调动 ${n} 人`, 'good');
        break;
      }
      case 'adjust-dest-div': {
        const div = U.getDivision(st, ui.modalData.divId);
        const to = U.getDivision(st, ds.div);
        if (!div || !to) break;
        if (!ui.adjustSel.size) { UI.toast('请先选择士兵', 'error'); break; }
        const targetSquads = U.squadsOf(to);
        const n = U.transferSoldiersToDivision(st, div, to, Array.from(ui.adjustSel));
        ui.adjustSel = new Set();
        U.refreshDivision(div); U.refreshDivision(to);
        G.finishAdjust(st, div.id);
        G.finishAdjust(st, to.id);
        UI.toast(`已将 ${n} 人调入 ${to.name}`, 'good');
        UI.closeModal();
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'adjust-dissolve': {
        const div = U.getDivision(st, ui.modalData.divId);
        if (!div) break;
        if (!requireAct(div.countryId)) break;
        const r = G.dissolveDivision(st, div.countryId, div.id);
        UI.toast(r.ok ? r.msg : r.msg, r.ok ? 'good' : 'error');
        ui.selectedDivisions = [];
        UI.closeModal();
        UI.renderAll(); R.dirty = true;
        break;
      }
      case 'adjust-finish': {
        const div = U.getDivision(st, ui.modalData.divId);
        if (div) {
          G.finishAdjust(st, div.id);
          if (U.getDivision(st, div.id)) UI.toast('编制调整完成', 'good');
          else ui.selectedDivisions = [];
        }
        UI.closeModal();
        UI.renderAll(); R.dirty = true;
        break;
      }
      /* 设置 */
      case 'settings-reset-layers': {
        ui.modalData.layerCfg = JSON.parse(JSON.stringify(SW.DEFAULT_LAYER_CONFIG));
        UI.renderModal();
        break;
      }
      case 'settings-restart': {
        if (window.confirm('放弃当前对局并返回开局设置？')) {
          UI.closeModal();
          UI.openModal('setup', {});
        }
        break;
      }
      case 'settings-save': {
        const cfg = ui.modalData.layerCfg;
        // 规整
        const count = Math.max(4, Math.min(8, cfg.count));
        const th = [0];
        for (let i = 1; i < count; i++) {
          const v = Number(cfg.thresholds[i]);
          th.push(isFinite(v) ? Math.max(0.05, Math.min(12, v)) : 1 + i);
        }
        for (let i = 1; i < th.length; i++) if (th[i] <= th[i - 1]) th[i] = th[i - 1] + 0.05;
        const features = {};
        for (const k of Object.keys(SW.FEATURE_LABELS)) {
          features[k] = Math.max(1, Math.min(count, Number(cfg.features[k]) || 1));
        }
        const finalCfg = { count, thresholds: th, features };
        st.layerConfig = finalCfg;
        ui.savedLayers = finalCfg;
        try { localStorage.setItem('sw_layers', JSON.stringify(finalCfg)); } catch (e) { /* ignore */ }
        UI.closeModal();
        UI.toast('图层设置已应用并保存', 'good');
        UI.renderAll(); R.dirty = true;
        break;
      }
      default:
        console.warn('未处理的 action', action);
    }
  };

  UI.onInput = function (el, isChange) {
    const st = state();
    if (!st) return;
    const cid = activeCountryId();
    const ia = el.dataset.inputAction;
    const ca = el.dataset.changeAction;
    if (ia === 'tax-slider') {
      const c = st.countries[cid];
      if (!requireAct(cid)) { UI.renderAll(); return; }
      c.taxRate = Number(el.value);
      const lab = document.getElementById('tax-val');
      if (lab) lab.textContent = c.taxRate + '%';
      if (isChange) UI.renderAll();
      return;
    }
    if (ia === 'retreat-slider') {
      const c = st.countries[cid];
      if (!requireAct(cid)) { UI.renderAll(); return; }
      c.retreatSetting = Number(el.value);
      const lab = document.getElementById('retreat-val');
      if (lab) lab.textContent = c.retreatSetting + '%';
      if (isChange) UI.renderAll();
      return;
    }
    if (ia === 'block-ratio-slider') {
      ui.blockRatio = Number(el.value);
      const lab = document.getElementById('block-ratio-val');
      if (lab) lab.textContent = ui.blockRatio + '%';
      if (isChange) UI.renderAll();
      return;
    }
    if (ia === 'recruit-block-amount') {
      ui.modalData.blockTroops = Number(el.value);
      const lab = document.getElementById('rq-block-val');
      if (lab) lab.textContent = SW.formatTroops(ui.modalData.blockTroops);
      if (isChange) UI.renderModal();
      return;
    }
    if (ca === 'toggle-assimilate') {
      const pid = el.dataset.prov;
      if (el.checked) ui.assimilateSel.add(pid); else ui.assimilateSel.delete(pid);
      UI.renderSidebar();
      UI.renderInspector();
      return;
    }
    if (ca === 'recruit-prov') {
      ui.modalData.provinceId = el.value;
      UI.renderModal();
      return;
    }
    if (ca === 'layer-count') {
      const n = Number(el.value);
      const cfg = ui.modalData.layerCfg;
      cfg.count = n;
      const th = [0];
      for (let i = 1; i < n; i++) th.push(Number((0.95 * Math.pow(6.2 / 0.95, (i - 1) / (n - 1))).toFixed(2)));
      cfg.thresholds = th;
      for (const k of Object.keys(cfg.features)) cfg.features[k] = Math.max(1, Math.min(n, cfg.features[k] || 1));
      UI.renderModal();
      return;
    }
    if (ca === 'layer-threshold') {
      const idx = Number(el.dataset.index);
      ui.modalData.layerCfg.thresholds[idx] = Number(el.value);
      return;
    }
    if (ca === 'layer-feature') {
      ui.modalData.layerCfg.features[el.dataset.feature] = Number(el.value);
      return;
    }
  };

  /* ============================================================
   *  开局 / 快捷键
   * ============================================================ */
  UI.startGame = function () {
    const d = ui.setupDraft;
    const st = S.create({
      seed: 20261224, daysPerTurn: d.days,
      p1: d.p1, p2: d.hotseat ? d.p2 : undefined, hotseat: !!d.hotseat
    });
    if (ui.savedLayers) {
      try {
        const cfg = JSON.parse(JSON.stringify(ui.savedLayers));
        if (cfg.count >= 4 && cfg.count <= 8 && cfg.thresholds && cfg.features) st.layerConfig = cfg;
      } catch (e) { /* ignore */ }
    }
    SW.state = st;
    try { localStorage.setItem('sw_setup', JSON.stringify(d)); } catch (e) { /* ignore */ }
    UI.clearSelection();
    ui.assimilateSel = new Set();
    ui.lastReport = null;
    ui.modal = null; ui.modalData = {};
    UI.renderModal();
    R.setState(st);
    R.fit();
    UI.renderAll();
    R.dirty = true;
    UI.toast('开局：点击本方地块，再用底部「调动 / 进攻」下令；全部玩家确定后点「推演回合」', 'good');
  };

  UI.escape = function () {
    if (ui.ctxMenu) { UI.hideCtxMenu(); return true; }
    if (ui.modal) {
      if (ui.modal === 'setup') return true;
      if (ui.modal === 'report') {
        if (ui.modalData.viewOnly) { UI.closeModal(); }
        else { UI.onAction('close-report', { dataset: {} }); }
        return true;
      }
      if (ui.modal === 'adjust') { UI.onAction('adjust-finish', { dataset: {} }); return true; }
      UI.closeModal();
      return true;
    }
    if (ui.tool !== 'select') { UI.clearTool(); return true; }
    return false;
  };

  UI.init = function () {
    UI.loadLocal();
    const root = document.getElementById('ui-root');
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el) {
        if (el.disabled) return;
        e.preventDefault();
        e.stopPropagation();
        UI.onAction(el.dataset.action, el);
        return;
      }
      if (!e.target.closest('#context-menu')) UI.hideCtxMenu();
    });
    root.addEventListener('contextmenu', (e) => {
      if (e.target.closest('#context-menu')) e.preventDefault();
    });
    root.addEventListener('input', (e) => {
      const el = e.target.closest('[data-input-action]');
      if (el) UI.onInput(el, false);
    });
    root.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change-action],[data-input-action]');
      if (el) UI.onInput(el, true);
    });
    root.addEventListener('keydown', (e) => {
      if (e.target && e.target.id === 'chat-input' && e.key === 'Enter') {
        e.preventDefault();
        UI.onAction('chat-send', { dataset: {} });
      }
    });
  };
})(window.SW);
