/* 《沙盘战争》输入：平移、缩放、点击选择、右键菜单、触屏双指缩放、快捷键 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const Input = {};
  const R = SW.Renderer;
  let canvas = null;
  let pointers = new Map();
  let drag = null;
  let pinch = null;

  function st() { return SW.state; }
  function ui() { return SW.ui; }

  function updateCursor(marker) {
    if (!canvas) return;
    const u = ui();
    const targeting = u && u.tool && u.tool !== 'select';
    canvas.classList.toggle('targeting', !!targeting);
    canvas.style.cursor = targeting ? 'crosshair' : (marker ? 'pointer' : (drag && drag.moved ? 'grabbing' : 'grab'));
  }

  function tileView(s) {
    return !!(s && R.feat(s, R.layerIndex(s, R.cam.zoom), 'tileBorders'));
  }

  function handleClick(sx, sy, mods) {
    const s = st(), u = ui();
    if (!s || !u) return;
    const marker = R.hitMarker(sx, sy);
    const targeting = u.tool && u.tool !== 'select';
    if (marker) {
      if (marker.type === 'tile') {
        const tile = s.world.tileById.get(marker.tileId);
        if (tile) {
          if (targeting) SW.UI.handleTargetTile(tile);
          else SW.UI.selectTile(tile);
          return;
        }
      }
      if (targeting) {
        let prov = null;
        if (marker.type === 'division') {
          const d = SW.Units.getDivision(s, marker.id);
          if (d) prov = s.world.byId.get(d.provinceId);
        } else if (marker.type === 'block') {
          prov = s.world.byId.get(marker.provinceId);
        }
        if (prov) { SW.UI.handleTargetClick(prov); return; }
      }
      if (marker.type === 'division') {
        SW.UI.selectDivision(marker.id, { additive: !!(mods.shift || mods.ctrl || mods.meta) });
        return;
      }
      if (marker.type === 'block') {
        const prov = s.world.byId.get(marker.provinceId);
        if (prov) SW.UI.selectProvince(prov);
        return;
      }
    }
    if (tileView(s)) {
      const tile = R.pickTile(sx, sy);
      if (tile) {
        if (targeting && u.selectedTileId) SW.UI.handleTargetTile(tile);
        else if (targeting) {
          const prov = s.world.byId.get(tile.provinceId);
          if (prov) SW.UI.handleTargetClick(prov);
        } else SW.UI.selectTile(tile);
        return;
      }
    }
    const prov = R.pickProvince(sx, sy);
    if (prov) {
      if (targeting) SW.UI.handleTargetClick(prov);
      else SW.UI.selectProvince(prov);
    } else {
      // 点空白海面：清除选择
      if (u.tool !== 'select') return;
      SW.UI.clearSelection();
      SW.UI.renderAll();
      R.dirty = true;
    }
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const u = ui();
    if (u && u.modal === 'setup') return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1) {
      drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, button: e.button };
    } else if (pointers.size === 2) {
      const arr = Array.from(pointers.values());
      const dx = arr[0].x - arr[1].x, dy = arr[0].y - arr[1].y;
      pinch = { dist: Math.max(1, Math.hypot(dx, dy)), cx: (arr[0].x + arr[1].x) / 2, cy: (arr[0].y + arr[1].y) / 2 };
      if (drag) drag.moved = true;
    }
  }

  let tipKey = null;
  function hideTip() {
    const el = document.getElementById('map-tip');
    if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    tipKey = null;
  }
  function updateTip(prov, tile, x, y) {
    const el = document.getElementById('map-tip');
    if (!el) return;
    const u = ui();
    if (!prov || (u && u.modal) || (drag && drag.moved)) { hideTip(); return; }
    const key = prov.id + '|' + (tile ? tile.id : 0) + '|' + prov.owner + '|' + (prov.troops || 0) + '|' + (tile ? tile.troops || 0 : 0) + '|' + Math.round(prov.assimilation || 0) + '|' + (prov.battle || 0);
    if (tipKey !== key) {
      tipKey = key;
      const meta = SW.countryMeta(prov.owner);
      const flags = [];
      if (prov.owner === 'neutral') flags.push('无主之地');
      else if (prov.coreOwner && prov.coreOwner !== prov.owner) flags.push(`占领 · 同化 ${Math.round(prov.assimilation || 0)}%`);
      if (prov.battle > 0) flags.push('交战中');
      if (prov.capital) flags.push('首都');
      if (tile && tile.provinceId === prov.id) {
        const tTerr = SW.TERRAIN[tile.terrain] || SW.TERRAIN.plain;
        const typeStr = tile.type === 'city' ? (tile.isMain ? '主城' : '城市') : '乡村';
        const tFlags = [typeStr].concat(flags);
        el.innerHTML =
          `<div class="mt-head"><i style="background:${meta.color}"></i><b>${tile.isMain ? '★ ' : ''}${tile.name}</b><span>${prov.name} · ${meta.short}</span><em>${tFlags.join(' · ')}</em></div>` +
          `<div class="mt-row"><span>地块驻军</span><b>${SW.formatTroops(tile.troops || 0)}</b><span>地形</span><b>${tTerr.name} ${tTerr.defense > 0 ? '+' : ''}${Math.round(tTerr.defense * 100)}%</b></div>` +
          `<div class="mt-row dim"><span>${prov.name}全省兵力 ${SW.formatTroops(prov.troops || 0)} = ${(prov.tiles || []).length} 个城市/乡村地块之和</span></div>` +
          `<div class="mt-row dim"><span>左键选地块 · 底部「调动/进攻」指挥该地块 · 右键省份命令</span></div>`;
      } else {
        const terr = SW.TERRAIN[prov.terrain] || SW.TERRAIN.plain;
        const eco = Math.round(SW.State.provinceEconomy(prov));
        el.innerHTML =
          `<div class="mt-head"><i style="background:${meta.color}"></i><b>${prov.name}</b><span>${meta.name}</span>${flags.length ? `<em>${flags.join(' · ')}</em>` : ''}</div>` +
          `<div class="mt-row"><span>驻军合计</span><b>${SW.formatTroops(prov.troops || 0)}</b><span>地形</span><b>${terr.name} ${terr.defense > 0 ? '+' : ''}${Math.round(terr.defense * 100)}%</b><span>经济</span><b>${eco}</b></div>` +
          `<div class="mt-row dim"><span>人口 ${(prov.population || 0).toLocaleString('en-US')}</span><span>· ${(prov.tiles || []).length} 个地块</span><span>· 放大地图可看到各自驻军</span></div>`;
      }
    }
    el.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    let tx = x + 16, ty = y + 18;
    if (tx + r.width > window.innerWidth - 8) tx = x - r.width - 14;
    if (ty + r.height > window.innerHeight - 8) ty = y - r.height - 12;
    el.style.left = Math.round(Math.max(6, tx)) + 'px';
    el.style.top = Math.round(Math.max(6, ty)) + 'px';
  }

  function onPointerMove(e) {
    const s = st(), u = ui();
    if (!s || !u) return;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 悬停
    if (e.pointerType === 'mouse') {
      const marker = R.hitMarker(e.clientX, e.clientY);
      let tile = null, prov = null;
      if (marker && marker.type === 'tile') {
        tile = s.world.tileById.get(marker.tileId) || null;
        if (tile) prov = s.world.byId.get(tile.provinceId) || null;
      } else if (!marker && tileView(s)) {
        tile = R.pickTile(e.clientX, e.clientY);
        if (tile) prov = s.world.byId.get(tile.provinceId) || null;
      }
      if (!prov && !marker) prov = R.pickProvince(e.clientX, e.clientY);
      if (!prov && marker && marker.type === 'block') prov = s.world.byId.get(marker.provinceId) || null;
      const newHoverDiv = marker && marker.type === 'division' ? marker.id : null;
      const newHoverTile = tile ? tile.id : null;
      const newHoverProv = prov ? prov.id : (marker && marker.type === 'block' ? marker.provinceId : null);
      if (newHoverDiv !== u.hoverDivisionId || newHoverProv !== u.hoverProvinceId || newHoverTile !== u.hoverTileId) {
        u.hoverDivisionId = newHoverDiv;
        u.hoverProvinceId = newHoverProv;
        u.hoverTileId = newHoverTile;
        R.dirty = true;
      }
      updateCursor(marker);
      updateTip(prov, tile, e.clientX, e.clientY);
    }

    if (pointers.size === 2 && pinch) {
      const arr = Array.from(pointers.values());
      const dx = arr[0].x - arr[1].x, dy = arr[0].y - arr[1].y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const cx = (arr[0].x + arr[1].x) / 2, cy = (arr[0].y + arr[1].y) / 2;
      R.zoomAt(cx, cy, dist / pinch.dist);
      R.panBy(cx - pinch.cx, cy - pinch.cy);
      pinch = { dist, cx, cy };
      SW.UI.updateZoomReadout();
      R.dirty = true;
      return;
    }

    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
        drag.moved = true;
        canvas.classList.add('dragging');
        updateCursor(null);
      }
      if (drag.moved) {
        hideTip();
        R.panBy(dx, dy);
        drag.lastX = e.clientX; drag.lastY = e.clientY;
        R.dirty = true;
      }
    }
  }

  function onPointerUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && drag.id === e.pointerId) {
      const d = drag;
      drag = null;
      canvas.classList.remove('dragging');
      if (!d.moved && d.button === 0) {
        handleClick(e.clientX, e.clientY, { shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey });
      }
      updateCursor(R.hitMarker(e.clientX, e.clientY));
    }
  }

  function onWheel(e) {
    if (ui() && ui().modal) return;
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0014);
    R.zoomAt(e.clientX, e.clientY, factor);
    SW.UI.updateZoomReadout();
    R.dirty = true;
  }

  function onContextMenu(e) {
    e.preventDefault();
    hideTip();
    const s = st(), u = ui();
    if (!s || !u) return;
    if (u.modal) return;
    SW.UI.hideCtxMenu();
    const marker = R.hitMarker(e.clientX, e.clientY);
    let prov = null;
    if (marker) {
      if (marker.type === 'division') {
        const d = SW.Units.getDivision(s, marker.id);
        if (d) prov = s.world.byId.get(d.provinceId);
      } else if (marker.type === 'block') {
        prov = s.world.byId.get(marker.provinceId);
      } else if (marker.type === 'tile') {
        const t = s.world.tileById.get(marker.tileId);
        if (t) prov = s.world.byId.get(t.provinceId);
      }
    }
    if (!prov) prov = R.pickProvince(e.clientX, e.clientY);
    SW.UI.onRightClick(marker, prov, e.clientX, e.clientY);
  }

  function bindMinimap() {
    const mm = document.getElementById('minimap');
    if (!mm) return;
    mm.addEventListener('click', (e) => {
      const s = st();
      if (!s) return;
      const rect = mm.getBoundingClientRect();
      const px = (e.clientX - rect.left) * (mm.width / rect.width);
      const py = (e.clientY - rect.top) * (mm.height / rect.height);
      const pad = 6;
      const sc = Math.min((mm.width - pad * 2) / SW.WORLD_W, (mm.height - pad * 2) / SW.WORLD_H);
      const ox = (mm.width - SW.WORLD_W * sc) / 2, oy = (mm.height - SW.WORLD_H * sc) / 2;
      const wx = (px - ox) / sc, wy = (py - oy) / sc;
      R.flyTo(Math.max(0, Math.min(SW.WORLD_W, wx)), Math.max(0, Math.min(SW.WORLD_H, wy)), R.cam.zoom, 200);
    });
  }

  function bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (SW.UI.escape()) e.preventDefault();
        return;
      }
      if (!st() || (ui() && ui().modal)) return;
      if (e.key === '+' || e.key === '=') {
        R.zoomAt(R.anchorX, R.anchorY, 1.2); SW.UI.updateZoomReadout(); R.dirty = true;
      } else if (e.key === '-' || e.key === '_') {
        R.zoomAt(R.anchorX, R.anchorY, 1 / 1.2); SW.UI.updateZoomReadout(); R.dirty = true;
      } else if (e.key === 'f' || e.key === 'F') {
        R.fit(); R.dirty = true; SW.UI.updateZoomReadout();
      } else if (e.key === ' ' || e.key === 'Enter') {
        // 空格 / 回车快速切换「确定行动」与撤回
        const pl = SW.State.currentPlayer(st());
        if (pl && st().phase === 'planning') {
          SW.UI.onAction(pl.confirmed ? 'unconfirm-turn' : 'confirm-turn', { dataset: {} });
          e.preventDefault();
        }
      }
    });
  }

  Input.init = function (cv) {
    canvas = cv;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', () => {
      const u = ui();
      if (u && (u.hoverProvinceId || u.hoverDivisionId || u.hoverTileId)) {
        u.hoverProvinceId = null; u.hoverDivisionId = null; u.hoverTileId = null; R.dirty = true;
      }
      hideTip();
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    bindMinimap();
    bindKeyboard();
    window.addEventListener('resize', () => {
      if (SW.ui && SW.UI) { SW.UI.updateSafeArea(); SW.UI.updateZoomReadout(); }
    });
  };

  SW.Input = Input;
})(window.SW);
