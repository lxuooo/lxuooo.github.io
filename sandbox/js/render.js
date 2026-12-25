/* 《沙盘战争》像素地图渲染：中国像素网格、省内城市/乡村地块、像素高亮、小地图、局势图 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  function hexRgb(hex) {
    let h = String(hex || '#888888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixArr(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function clampB(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
  function css(a, alpha) {
    return alpha === undefined ? `rgb(${clampB(a[0])},${clampB(a[1])},${clampB(a[2])})` : `rgba(${clampB(a[0])},${clampB(a[1])},${clampB(a[2])},${alpha})`;
  }
  function packRGBA(r, g, b, a) {
    return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
  function isMajor(id) { return !!SW.countryById(id); }

  const R = {
    cam: { x: 1300, y: 1100, zoom: 0.35 },
    minZoom: 0.25,
    maxZoom: 6.5,
    safe: { left: 0, top: 0, right: 0, bottom: 0 },
    markers: [],
    state: null,
    canvas: null,
    ctx: null,
    W: 0, H: 0, dpr: 1,
    anchorX: 0, anchorY: 0,
    dirty: true
  };
  SW.Renderer = R;

  let mapCache = { sig: null, low: null, tile: null, inset: null, mini: null };
  let overlayCache = { sig: null, canvas: null };
  let railCache = { stateRef: null, canvas: null };
  let prep = { decor: new Map(), seaDepth: null, seaDepthKey: null };
  const B = 2; // 高亮/小图缓冲每格 2×2 像素
  const BM = 4; // 地图底图每格 4×4 像素，边线更细更清晰

  function worldW() { return (R.state && R.state.world) ? R.state.world.cols * R.state.world.cell : (SW.WORLD_W || 2600); }
  function worldH() { return (R.state && R.state.world) ? R.state.world.rows * R.state.world.cell : (SW.WORLD_H || 2200); }

  R.init = function (canvas, state) {
    R.canvas = canvas;
    R.ctx = canvas.getContext('2d');
    R.setState(state);
    R.resize();
    window.addEventListener('resize', () => { R.resize(); R.dirty = true; });
  };

  R.setState = function (state) {
    R.state = state;
    mapCache = { sig: null, low: null, tile: null, inset: null, mini: null };
    overlayCache = { sig: null, canvas: null };
    railCache = { stateRef: null, canvas: null };
    R.prepareWorld();
    R.dirty = true;
  };

  R.resize = function () {
    if (!R.canvas) return;
    const w = window.innerWidth, h = window.innerHeight;
    R.W = w; R.H = h;
    R.dpr = Math.min(2, window.devicePixelRatio || 1);
    R.canvas.width = Math.round(w * R.dpr);
    R.canvas.height = Math.round(h * R.dpr);
    R.canvas.style.width = w + 'px';
    R.canvas.style.height = h + 'px';
    R.updateAnchor();
  };

  R.updateAnchor = function () {
    const s = R.safe;
    const availW = Math.max(200, R.W - s.left - s.right);
    const availH = Math.max(160, R.H - s.top - s.bottom);
    R.anchorX = s.left + availW / 2;
    R.anchorY = s.top + availH / 2;
  };

  R.setSafe = function (safe) { R.safe = safe; R.updateAnchor(); };

  R.fit = function () {
    R.fly = null;
    R.updateAnchor();
    const s = R.safe;
    const availW = Math.max(200, R.W - s.left - s.right - 36);
    const availH = Math.max(160, R.H - s.top - s.bottom - 36);
    const z = Math.min(availW / worldW(), availH / worldH());
    R.minZoom = Math.max(0.12, z);
    R.cam.zoom = z;
    R.cam.x = worldW() / 2;
    R.cam.y = worldH() / 2;
    R.dirty = true;
  };

  R.worldToScreen = function (wx, wy) {
    return { x: (wx - R.cam.x) * R.cam.zoom + R.anchorX, y: (wy - R.cam.y) * R.cam.zoom + R.anchorY };
  };
  R.screenToWorld = function (sx, sy) {
    return { x: (sx - R.anchorX) / R.cam.zoom + R.cam.x, y: (sy - R.anchorY) / R.cam.zoom + R.cam.y };
  };

  R.flyTo = function (wx, wy, zoom, dur) {
    const z1 = zoom === undefined || zoom === null ? R.cam.zoom : Math.max(R.minZoom, Math.min(R.maxZoom, zoom));
    R.fly = { x0: R.cam.x, y0: R.cam.y, z0: R.cam.zoom, x1: wx, y1: wy, z1, t0: performance.now(), dur: dur === undefined ? 220 : dur };
    R.dirty = true;
  };
  R.stepFly = function (now) {
    const f = R.fly;
    if (!f) return false;
    const t = Math.min(1, Math.max(0, ((now || performance.now()) - f.t0) / f.dur));
    const e = 1 - Math.pow(1 - t, 2.4);
    R.cam.x = f.x0 + (f.x1 - f.x0) * e;
    R.cam.y = f.y0 + (f.y1 - f.y0) * e;
    R.cam.zoom = f.z0 + (f.z1 - f.z0) * e;
    R.clampCam();
    R.dirty = true;
    if (t >= 1) { R.fly = null; return false; }
    return true;
  };

  R.zoomAt = function (sx, sy, factor) {
    R.fly = null;
    const before = R.screenToWorld(sx, sy);
    const z = Math.max(R.minZoom, Math.min(R.maxZoom, R.cam.zoom * factor));
    if (z === R.cam.zoom) return;
    R.cam.zoom = z;
    R.cam.x = before.x - (sx - R.anchorX) / z;
    R.cam.y = before.y - (sy - R.anchorY) / z;
    R.clampCam();
    R.dirty = true;
  };
  R.panBy = function (dx, dy) {
    R.fly = null;
    R.cam.x -= dx / R.cam.zoom;
    R.cam.y -= dy / R.cam.zoom;
    R.clampCam();
    R.dirty = true;
  };
  R.clampCam = function () {
    const m = 260;
    R.cam.x = Math.max(-m, Math.min(worldW() + m, R.cam.x));
    R.cam.y = Math.max(-m, Math.min(worldH() + m, R.cam.y));
  };

  // 像素级点选：屏幕坐标 → 世界 → 网格 → 省份
  R.pickProvince = function (sx, sy) {
    if (!R.state) return null;
    const w = R.state.world;
    const p = R.screenToWorld(sx, sy);
    const gx = Math.floor(p.x / w.cell), gy = Math.floor(p.y / w.cell);
    if (gx < 0 || gy < 0 || gx >= w.cols || gy >= w.rows) return null;
    const pid = w.landGrid[gy * w.cols + gx];
    if (!pid) return null;
    return w.provinceByPid.get(pid) || null;
  };

  R.pickTile = function (sx, sy) {
    if (!R.state) return null;
    const w = R.state.world;
    const p = R.screenToWorld(sx, sy);
    const gx = Math.floor(p.x / w.cell), gy = Math.floor(p.y / w.cell);
    if (gx < 0 || gy < 0 || gx >= w.cols || gy >= w.rows) return null;
    const tid = w.tileGrid[gy * w.cols + gx];
    if (!tid) return null;
    return w.tileById.get(tid) || null;
  };

  R.hitMarker = function (sx, sy) {
    for (let i = R.markers.length - 1; i >= 0; i--) {
      const m = R.markers[i];
      if (sx >= m.x - m.w / 2 && sx <= m.x + m.w / 2 && sy >= m.y - m.h / 2 && sy <= m.y + m.h / 2) return m;
    }
    return null;
  };

  R.viewWorldRect = function () {
    const a = R.screenToWorld(0, 0), b = R.screenToWorld(R.W, R.H);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  };

  /* ---------- 图层配置 ---------- */
  R.layerIndex = function (state, zoom) {
    const cfg = state.layerConfig || SW.DEFAULT_LAYER_CONFIG;
    const th = cfg.thresholds || SW.DEFAULT_LAYER_CONFIG.thresholds;
    let li = 1;
    for (let i = 1; i < th.length; i++) if (zoom >= th[i]) li = i + 1;
    return Math.min(li, cfg.count || th.length);
  };
  R.feat = function (state, layerIndex, name) {
    const cfg = state.layerConfig || SW.DEFAULT_LAYER_CONFIG;
    const count = cfg.count || 6;
    let need = cfg.features[name];
    if (need === undefined) need = SW.DEFAULT_LAYER_CONFIG.features[name] || 1;
    return layerIndex >= Math.min(need, count);
  };

  /* ---------- 世界准备：海深、地形装饰、省名锚点 ---------- */
  R.prepareWorld = function () {
    const state = R.state;
    if (!state) return;
    const w = state.world;
    const { cols, rows, cell, landGrid, tileGrid } = w;
    // 省名位置：质心在省内则用质心，否则用省会主城
    for (const p of w.provinces) {
      const gx = Math.floor(p.cx / cell), gy = Math.floor(p.cy / cell);
      let ok = false;
      if (gx >= 0 && gy >= 0 && gx < cols && gy < rows) ok = landGrid[gy * cols + gx] === p.idx;
      p.labelX = ok ? p.cx : p.city.x;
      p.labelY = ok ? p.cy : p.city.y;
    }
    // 海深（离陆地距离，1~3 格浅海）
    const depth = new Uint8Array(cols * rows);
    let frontier = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        if (landGrid[idx]) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const ni = ny * cols + nx;
            if (!landGrid[ni] && depth[ni] === 0) { depth[ni] = 1; frontier.push(ni); }
          }
        }
      }
    }
    let level = 1;
    while (frontier.length && level < 3) {
      const next = [];
      for (const idx of frontier) {
        const x = idx % cols, y = (idx / cols) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const ni = ny * cols + nx;
          if (!landGrid[ni] && depth[ni] === 0) { depth[ni] = level + 1; next.push(ni); }
        }
      }
      frontier = next;
      level++;
    }
    prep.seaDepth = depth;
    prep.seaDepthKey = state.seed;

    // 每个地块的地形装饰位置（像素格内取样）
    prep.decor = new Map();
    for (const t of w.tiles) {
      const cells = t.cells;
      if (!cells || !cells.length) continue;
      const rng = SW.makeRng((t.id * 7919 + 104729) >>> 0);
      const pick = () => {
        const idx = cells[Math.floor(rng.next() * cells.length)];
        return { x: (idx % cols + 0.5) * cell + rng.range(-1.5, 1.5), y: (((idx / cols) | 0) + 0.5) * cell + rng.range(-1.5, 1.5) };
      };
      const list = [];
      const n = cells.length;
      if (t.terrain === 'mountain') {
        const c = Math.min(4, 1 + Math.floor(n / 130));
        for (let i = 0; i < c; i++) { const p = pick(); list.push({ kind: 'mountain', x: p.x, y: p.y, s: 0.85 + rng.next() * 0.4 }); }
      } else if (t.terrain === 'hill') {
        const c = Math.min(2, 1 + Math.floor(n / 220));
        for (let i = 0; i < c; i++) { const p = pick(); list.push({ kind: rng.chance(0.5) ? 'tree' : 'mountain', x: p.x, y: p.y, s: 0.75 + rng.next() * 0.3 }); }
      } else if (t.terrain === 'forest') {
        const c = Math.min(7, 2 + Math.floor(n / 100));
        for (let i = 0; i < c; i++) { const p = pick(); list.push({ kind: 'tree', x: p.x, y: p.y, s: 0.8 + rng.next() * 0.45 }); }
      } else if (t.terrain === 'plain' || t.terrain === 'steppe') {
        if (rng.chance(0.55)) { const p = pick(); list.push({ kind: 'tree', x: p.x, y: p.y, s: 0.75 + rng.next() * 0.2 }); }
      }
      if (t.terrain === 'paddy') {
        const c = Math.min(4, 2 + Math.floor(n / 160));
        for (let i = 0; i < c; i++) { const p = pick(); list.push({ kind: 'paddy', x: p.x, y: p.y, s: 0.85 + rng.next() * 0.3 }); }
      }
      prep.decor.set(t.id, list);
    }
  };

  /* ---------- 像素底图（2× 分辨率缓冲） ---------- */
  function ownerColor(id) { return hexRgb(SW.countryMeta(id).color); }
  function terrainColor(terrainId) { return hexRgb((SW.TERRAIN[terrainId] || SW.TERRAIN.plain).color); }

  function buildMapCanvas(state, withTiles) {
    const w = state.world;
    const { cols, rows, landGrid, tileGrid } = w;
    const W = cols * BM, H = rows * BM;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(W, H);
    const data = new Uint32Array(img.data.buffer);

    const provInfo = new Map();
    for (const p of w.provinces) {
      const owner = ownerColor(p.owner);
      const terr = terrainColor(p.terrain);
      const occupied = p.owner !== p.coreOwner && isMajor(p.owner) && p.coreOwner !== 'neutral';
      provInfo.set(p.idx, {
        p, owner, occupied,
        core: occupied ? ownerColor(p.coreOwner) : null,
        fillLow: mixArr(terr, owner, 0.62)
      });
    }
    const tileInfo = new Map();
    const tileByOwner = new Map();
    for (const t of w.tiles) {
      const p = w.provinceByPid.get(t.provinceIdx);
      if (!p) continue;
      const owner = ownerColor(p.owner);
      const terr = terrainColor(t.terrain);
      tileInfo.set(t.id, {
        fill: mixArr(terr, owner, 0.40),
        low: mixArr(terr, owner, 0.57),
        terr, terrain: t.terrain,
        variation: 0.91 + (t.id % 7) * 0.028
      });
    }

    const depth = prep.seaDepth || new Uint8Array(cols * rows);
    const seaPalette = [[10, 22, 33], [14, 33, 45], [19, 45, 59], [27, 58, 74]];

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const pid = landGrid[idx];
        let r, g, b;
        if (!pid) {
          const c = seaPalette[depth[idx]];
          r = c[0]; g = c[1]; b = c[2];
          const h = SW.hash2(x * 3 + 11, y * 5 + 7);
          if (h > 0.972) { r += 10; g += 14; b += 15; }
          else if (y % 9 === 3 && ((x + y * 2) % 19) < 6) { r += 6; g += 10; b += 11; }
        } else {
          const info = provInfo.get(pid);
          let col;
          if (withTiles) {
            const tid = tileGrid[idx];
            const ti = tileInfo.get(tid);
            col = ti ? ti.fill : info.fillLow;
            const v = (0.91 + SW.hash2(x, y) * 0.16) * (ti ? ti.variation : 1);
            r = col[0] * v; g = col[1] * v; b = col[2] * v;
          } else {
            const tid = tileGrid[idx];
            const ti = tid ? tileInfo.get(tid) : null;
            const col = ti ? ti.low : info.fillLow;
            // 低频块状明暗 + 逐格像素抖动 + 山地山脊暗斑，让政治地图带出地形质感
            const macro = SW.hash2(((x / 6) | 0) * 13 + 7, ((y / 6) | 0) * 17 + 3);
            let v = (0.89 + SW.hash2(x, y) * 0.18) * (0.93 + macro * 0.14);
            if (ti && ti.terrain === 'mountain') {
              const ridge = SW.hash2(x * 3 + 5, y * 5 + 2);
              if (ridge > 0.58) v *= 0.86;
              else if (ridge < 0.16) v *= 1.09;
            } else if (ti && ti.terrain === 'desert') {
              v *= 0.98 + SW.hash2(x + 9, y * 2 + 1) * 0.08;
            } else if (ti && ti.terrain === 'forest') {
              v *= 0.94 + SW.hash2(x * 2 + 1, y * 3 + 4) * 0.10;
            }
            r = col[0] * v; g = col[1] * v; b = col[2] * v;
          }
          if (info.occupied && ((x + y) & 3) === 0) {
            r = r * 0.62 + info.core[0] * 0.38;
            g = g * 0.62 + info.core[1] * 0.38;
            b = b * 0.62 + info.core[2] * 0.38;
          }
        }
        const px = packRGBA(clampB(r), clampB(g), clampB(b), 255);
        const bx = x * BM, by = y * BM;
        for (let dy = 0; dy < BM; dy++) {
          const o = (by + dy) * W + bx;
          data[o] = px; data[o + 1] = px; data[o + 2] = px; data[o + 3] = px;
        }
      }
    }

    function darkenPixel(px, amount, targetR, targetG, targetB) {
      const r = px & 255, g = (px >> 8) & 255, b = (px >> 16) & 255;
      return packRGBA(
        clampB(r * (1 - amount) + targetR * amount),
        clampB(g * (1 - amount) + targetG * amount),
        clampB(b * (1 - amount) + targetB * amount), 255);
    }
    function borderColor(mode, old) {
      if (mode === 'coast') return darkenPixel(old, 0.85, 4, 10, 15);
      if (mode === 'country') return darkenPixel(old, 0.86, 3, 6, 9);
      if (mode === 'prov') return darkenPixel(old, 0.58, 8, 12, 14);
      return darkenPixel(old, 0.34, 10, 16, 14);
    }
    function paintV(xBuf, y0, y1, thick, mode) {
      for (let yy = y0; yy <= y1; yy++) {
        for (let t = 0; t < thick; t++) {
          const xx = xBuf + t;
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const i = yy * W + xx;
          if (!data[i]) continue;
          data[i] = borderColor(mode, data[i]);
        }
      }
    }
    function paintH(yBuf, x0, x1, thick, mode) {
      for (let xx = x0; xx <= x1; xx++) {
        for (let t = 0; t < thick; t++) {
          const yy = yBuf + t;
          if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
          const i = yy * W + xx;
          if (!data[i]) continue;
          data[i] = borderColor(mode, data[i]);
        }
      }
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const pid = landGrid[idx];
        if (!pid) continue;
        const info = provInfo.get(pid);
        const tid = tileGrid[idx];
        const bx = x * BM, by = y * BM;
        const rx = x + 1;
        if (rx >= cols) paintV(bx + BM - 1, by, by + BM - 1, 1, 'coast');
        else {
          const nidx = y * cols + rx;
          const npid = landGrid[nidx];
          if (!npid) paintV(bx + BM - 1, by, by + BM - 1, 2, 'coast');
          else {
            const ninfo = provInfo.get(npid);
            if (ninfo.p.owner !== info.p.owner) paintV(bx + BM - 1, by, by + BM - 1, 2, 'country');
            else if (npid !== pid) paintV(bx + BM - 1, by, by + BM - 1, 1, 'prov');
            else if (withTiles && tileGrid[nidx] !== tid) paintV(bx + BM - 1, by, by + BM - 1, 1, 'tile');
          }
        }
        const dy = y + 1;
        if (dy >= rows) paintH(by + BM - 1, bx, bx + BM - 1, 1, 'coast');
        else {
          const nidx = dy * cols + x;
          const npid = landGrid[nidx];
          if (!npid) paintH(by + BM - 1, bx, bx + BM - 1, 2, 'coast');
          else {
            const ninfo = provInfo.get(npid);
            if (ninfo.p.owner !== info.p.owner) paintH(by + BM - 1, bx, bx + BM - 1, 2, 'country');
            else if (npid !== pid) paintH(by + BM - 1, bx, bx + BM - 1, 1, 'prov');
            else if (withTiles && tileGrid[nidx] !== tid) paintH(by + BM - 1, bx, bx + BM - 1, 1, 'tile');
          }
        }
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  function buildInsetCanvas(state) {
    const ins = state.world.inset;
    if (!ins) return null;
    const W = ins.cols * B, H = ins.rows * B;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(W, H);
    const data = new Uint32Array(img.data.buffer);
    const bin = atob(ins.data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const w = state.world;
    const sea = packRGBA(15, 32, 43, 255);
    for (let y = 0; y < ins.rows; y++) {
      for (let x = 0; x < ins.cols; x++) {
        const v = arr[y * ins.cols + x];
        let px = sea;
        if (v === 255) px = packRGBA(226, 197, 122, 255);
        else if (v > 0) {
          const p = w.provinceByPid.get(v);
          const meta = p ? SW.countryMeta(p.owner) : SW.NEUTRAL;
          const c = mixArr(hexRgb(meta.color), [150, 158, 134], 0.35);
          let r = c[0], g = c[1], b = c[2];
          // 简单海岸暗边
          const edges = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          let border = false;
          for (const [dx, dy] of edges) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= ins.cols || ny >= ins.rows) { border = true; break; }
            if (arr[ny * ins.cols + nx] === 0) { border = true; break; }
          }
          if (border) { r *= 0.45; g *= 0.45; b *= 0.45; }
          px = packRGBA(clampB(r), clampB(g), clampB(b), 255);
        }
        const bx = x * B, by = y * B;
        data[by * W + bx] = px; data[by * W + bx + 1] = px;
        data[(by + 1) * W + bx] = px; data[(by + 1) * W + bx + 1] = px;
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  function buildMiniBase(state) {
    const w = state.world;
    const { cols, rows, landGrid } = w;
    const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(cols, rows);
    const data = new Uint32Array(img.data.buffer);
    const infos = new Map();
    for (const p of w.provinces) {
      const c = mixArr(terrainColor(p.terrain), ownerColor(p.owner), p.owner === 'neutral' ? 0.35 : 0.68);
      infos.set(p.idx, { c, owner: p.owner });
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const pid = landGrid[idx];
        if (!pid) { data[idx] = packRGBA(11, 22, 30, 255); continue; }
        const info = infos.get(pid);
        let r = info.c[0], g = info.c[1], b = info.c[2];
        let border = false;
        if (x + 1 >= cols || !landGrid[idx + 1] || landGrid[idx + 1] !== pid) border = true;
        else if (y + 1 >= rows || !landGrid[idx + cols] || landGrid[idx + cols] !== pid) border = true;
        if (border) { r *= 0.5; g *= 0.5; b *= 0.5; }
        data[idx] = packRGBA(clampB(r), clampB(g), clampB(b), 255);
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  function mapSignature(state) {
    return state.world.provinces.map(p => p.id + ':' + p.owner + ':' + p.coreOwner).join('|');
  }
  function ensureMap(state) {
    const sig = mapSignature(state);
    if (mapCache.sig === sig && mapCache.low && mapCache.inset) return;
    mapCache.sig = sig;
    mapCache.low = buildMapCanvas(state, false);
    mapCache.tile = buildMapCanvas(state, true);
    mapCache.inset = buildInsetCanvas(state);
    mapCache.mini = buildMiniBase(state);
  }

  function buildRailCanvas(state) {
    if (railCache.stateRef === state && railCache.canvas) return railCache.canvas;
    const w = state.world;
    const { cols, rows, cell } = w;
    const W = cols * BM, H = rows * BM;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(W, H);
    const data = new Uint32Array(img.data.buffer);
    function put(x, y, r, g, b, a) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      data[y * W + x] = packRGBA(r, g, b, a);
    }
    function line(x0, y0, x1, y1, mode) {
      const ax = Math.round(x0 * BM), ay = Math.round(y0 * BM);
      const bx = Math.round(x1 * BM), by = Math.round(y1 * BM);
      const steps = Math.max(1, Math.max(Math.abs(bx - ax), Math.abs(by - ay)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = Math.round(ax + (bx - ax) * t);
        const py = Math.round(ay + (by - ay) * t);
        if (mode === 'rail') {
          put(px, py, 20, 16, 12, 240); put(px + 1, py, 20, 16, 12, 240);
          put(px, py + 1, 20, 16, 12, 240); put(px + 1, py + 1, 20, 16, 12, 240);
          if (i % 18 < 9) { put(px, py, 222, 198, 140, 255); put(px + 1, py, 222, 198, 140, 255); }
        } else {
          if (i % 16 < 8) {
            put(px, py, 126, 196, 220, 255); put(px + 1, py, 126, 196, 220, 255);
            put(px, py + 1, 126, 196, 220, 255); put(px + 1, py + 1, 126, 196, 220, 255);
          }
        }
      }
    }
    for (const e of w.railEdges) {
      const a = w.byId.get(e.a), b = w.byId.get(e.b);
      if (!a || !b) continue;
      line(a.city.x / cell, a.city.y / cell, b.city.x / cell, b.city.y / cell, 'rail');
    }
    for (const r of w.seaRoutes) {
      const a = w.byId.get(r.a), b = w.byId.get(r.b);
      if (!a || !b) continue;
      line(a.city.x / cell, a.city.y / cell, b.city.x / cell, b.city.y / cell, 'sea');
    }
    cx.putImageData(img, 0, 0);
    railCache = { stateRef: state, canvas: cv };
    return cv;
  }

  /* ---------- 高亮 / 指令箭头（叠在底图上，也是像素块） ---------- */
  function orderLineForOverlay(data, W, H, x0, y0, x1, y1, isAttack) {
    // 坐标为 2× 缓冲像素
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    const nx = dx / len, ny = dy / len;
    const sx = x0 + nx * 8, sy = y0 + ny * 8;
    const ex = x1 - nx * 12, ey = y1 - ny * 12;
    const steps = Math.max(1, Math.round(Math.max(Math.abs(ex - sx), Math.abs(ey - sy))));
    const core = isAttack ? [255, 96, 74] : [242, 208, 118];
    const outline = [18, 10, 8];
    function set(x, y, c, a) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      data[y * W + x] = packRGBA(c[0], c[1], c[2], a);
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.round(sx + (ex - sx) * t), py = Math.round(sy + (ey - sy) * t);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) set(px + ox, py + oy, outline, 235);
      if (i % 10 < 6) set(px, py, core, 255);
    }
    // 箭头
    const hx = ex, hy = ey;
    const pxv = -ny, pyv = nx;
    for (let i = 0; i < 12; i++) {
      const w = i * 0.9;
      for (let j = -w; j <= w; j++) {
        set(Math.round(hx + nx * i + pxv * j), Math.round(hy + ny * i + pyv * j), core, 255);
      }
    }
  }

  function buildOverlayCanvas(state, ui) {
    const w = state.world;
    const { cols, rows, cell, landGrid } = w;
    const W = cols * B, H = rows * B;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(W, H);
    const data = new Uint32Array(img.data.buffer);
    const sel = ui && ui.selectedProvinceId;
    const hover = ui && ui.hoverProvinceId;
    const reach = (ui && ui.reachable) || null;
    const reachColor = {
      attack: { f: [225, 66, 50, 96], b: [255, 148, 116, 245] },
      move: { f: [74, 186, 100, 86], b: [170, 244, 156, 245] },
      sea: { f: [72, 150, 224, 92], b: [160, 214, 255, 245] }
    };
    function fillCell(idx, x, y, c) {
      const bx = x * B, by = y * B;
      const px = packRGBA(c[0], c[1], c[2], c[3]);
      data[by * W + bx] = px; data[by * W + bx + 1] = px;
      data[(by + 1) * W + bx] = px; data[(by + 1) * W + bx + 1] = px;
    }
    function edgeCell(idx, x, y, edge, c) {
      const bx = x * B, by = y * B;
      const px = packRGBA(c[0], c[1], c[2], c[3]);
      if (edge.left) { data[by * W + bx] = px; data[(by + 1) * W + bx] = px; }
      if (edge.right) { data[by * W + bx + 1] = px; data[(by + 1) * W + bx + 1] = px; }
      if (edge.top) { data[by * W + bx] = px; data[by * W + bx + 1] = px; }
      if (edge.bottom) { data[(by + 1) * W + bx] = px; data[(by + 1) * W + bx + 1] = px; }
    }
    const selT = ui && ui.selectedTileId;
    const hoverT = ui && ui.hoverTileId;
    const tReach = ui && ui.tileReach;
    if (selT || hoverT || tReach) {
      const { tileGrid } = w;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          if (!landGrid[idx]) continue;
          const tid = tileGrid[idx];
          if (!tid) continue;
          let color = null;
          if (selT && tid === selT) color = { f: [247, 215, 128, 64], b: [255, 227, 140, 248] };
          else if (tReach && tReach[tid]) color = reachColor[tReach[tid]] || reachColor.move;
          else if (hoverT && tid === hoverT) color = { f: [255, 250, 232, 28], b: [255, 250, 232, 175] };
          if (!color) continue;
          fillCell(idx, x, y, color.f);
          const edge = {};
          if (x === 0 || tileGrid[idx - 1] !== tid) edge.left = true;
          if (x === cols - 1 || tileGrid[idx + 1] !== tid) edge.right = true;
          if (y === 0 || tileGrid[idx - cols] !== tid) edge.top = true;
          if (y === rows - 1 || tileGrid[idx + cols] !== tid) edge.bottom = true;
          if (edge.left || edge.right || edge.top || edge.bottom) edgeCell(idx, x, y, edge, color.b);
        }
      }
    } else if (sel || hover || reach) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          const pid = landGrid[idx];
          if (!pid) continue;
          const id = 'p' + pid;
          let kind = null, color = null;
          if (sel && id === sel) { kind = 'sel'; color = { f: [247, 215, 128, 60], b: [255, 227, 140, 245] }; }
          else if (reach && reach[id]) {
            kind = 'reach';
            color = reachColor[reach[id]] || reachColor.move;
          } else if (hover && id === hover) {
            kind = 'hover';
            color = { f: [255, 250, 232, 26], b: [255, 250, 232, 165] };
          }
          if (!color) continue;
          fillCell(idx, x, y, color.f);
          const edge = {};
          if (x === 0 || landGrid[idx - 1] !== pid) edge.left = true;
          if (x === cols - 1 || landGrid[idx + 1] !== pid) edge.right = true;
          if (y === 0 || landGrid[idx - cols] !== pid) edge.top = true;
          if (y === rows - 1 || landGrid[idx + cols] !== pid) edge.bottom = true;
          if (edge.left || edge.right || edge.top || edge.bottom) edgeCell(idx, x, y, edge, color.b);
        }
      }
    }
    // 命令箭头（仅人类玩家）
    for (const o of state.orders) {
      if (!o.countryId || state.humanCountries.indexOf(o.countryId) === -1) continue;
      let fp = null, tp = null;
      if (o.type === 'tileMove' || o.type === 'tileAttack') {
        fp = w.tileById.get(o.fromTileId); tp = w.tileById.get(o.toTileId);
      } else if (o.mode === 'block' && (o.type === 'move' || o.type === 'attack')) {
        fp = w.byId.get(o.fromProvinceId); tp = w.byId.get(o.targetProvinceId);
      }
      if (!fp || !tp) continue;
      const ax = fp.city ? fp.city.x : fp.x;
      const ay = fp.city ? fp.city.y : fp.y;
      const bx = tp.city ? tp.city.x : tp.x;
      const by = tp.city ? tp.city.y : tp.y;
      const x0 = (ax / cell) * B, y0 = (ay / cell) * B;
      const x1 = (bx / cell) * B, y1 = (by / cell) * B;
      orderLineForOverlay(data, W, H, x0, y0, x1, y1, o.type === 'attack' || o.type === 'tileAttack');
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  function overlaySignature(state, ui) {
    const sel = (ui && ui.selectedProvinceId) || '';
    const hover = (ui && ui.hoverProvinceId) || '';
    let rk = '';
    if (ui && ui.reachable) {
      const keys = Object.keys(ui.reachable).sort();
      rk = keys.map(k => k + ui.reachable[k]).join(',');
    }
    const selT = (ui && ui.selectedTileId) || '';
    const hoverT = (ui && ui.hoverTileId) || '';
    let trk = '';
    if (ui && ui.tileReach) {
      trk = Object.keys(ui.tileReach).sort().map(k => k + ui.tileReach[k]).join(',');
    }
    const ords = state.orders.filter(o => o.countryId && state.humanCountries.includes(o.countryId) && (o.type === 'move' || o.type === 'attack' || o.type === 'tileMove' || o.type === 'tileAttack'))
      .map(o => o.id + ':' + o.type + ':' + (o.fromTileId || o.fromProvinceId) + '>' + (o.toTileId || o.targetProvinceId)).join(';');
    return sel + '|' + hover + '|' + rk + '|' + selT + '|' + hoverT + '|' + trk + '|' + ords;
  }

  function ensureOverlay(state, ui) {
    const sig = overlaySignature(state, ui);
    if (overlayCache.sig === sig && overlayCache.canvas) return;
    overlayCache.sig = sig;
    if (!sig || sig === '||||||') { overlayCache.canvas = null; return; }
    overlayCache.canvas = buildOverlayCanvas(state, ui);
  }

  /* ---------- 主渲染 ---------- */
  R.render = function (ui) {
    const state = R.state;
    if (!state || !R.ctx) return;
    const ctx = R.ctx;
    const zoom = R.cam.zoom;
    const W = R.W, H = R.H;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    if (SW.Fx && SW.Fx.shakeOffset) {
      const shk = SW.Fx.shakeOffset(performance.now());
      if (shk) ctx.translate(shk.x, shk.y);
    }
    R.markers = [];
    R.updateAnchor();
    ensureMap(state);
    ensureOverlay(state, ui);
    const li = R.layerIndex(state, zoom);
    const feat = (name) => R.feat(state, li, name);
    const w = state.world;

    // 背景海（地图外的区域）
    ctx.fillStyle = '#08131c';
    ctx.fillRect(0, 0, W, H);

    // 单省地块级底图 or 省级底图
    const useTiles = feat('tileBorders');
    const mapCanvas = useTiles ? mapCache.tile : mapCache.low;
    const origin = R.worldToScreen(0, 0);
    const mapW = w.cols * w.cell * zoom, mapH = w.rows * w.cell * zoom;
    ctx.drawImage(mapCanvas, Math.round(origin.x), Math.round(origin.y), Math.round(mapW), Math.round(mapH));

    // 河流与湖泊像素层
    R.drawRivers(ctx, state, zoom);

    // 铁路与海路像素层
    if (feat('rail')) {
      const rc = buildRailCanvas(state);
      ctx.drawImage(rc, Math.round(origin.x), Math.round(origin.y), Math.round(mapW), Math.round(mapH));
    }

    // 高亮与指令箭头像素层
    if (overlayCache.canvas) {
      const hasReach = ui && ((ui.reachable && Object.keys(ui.reachable).length) || (ui.tileReach && Object.keys(ui.tileReach).length));
      ctx.save();
      if (hasReach) ctx.globalAlpha = 0.72 + 0.28 * Math.sin(performance.now() / 170);
      ctx.drawImage(overlayCache.canvas, Math.round(origin.x), Math.round(origin.y), Math.round(mapW), Math.round(mapH));
      ctx.restore();
    }

    // 南海诸岛小图
    R.drawInset(ctx, state, zoom);

    // 地形装饰
    R.drawTerrain(ctx, state, zoom, li, feat);
    // 城镇/首府/建筑
    R.drawSettlements(ctx, state, zoom, li, feat);
    // 兵力数字牌
    R.drawTroopCounters(ctx, state, zoom, li, ui, feat);
    // 战斗标记
    R.drawBattles(ctx, state, zoom);
    // 文字
    R.drawLabels(ctx, state, zoom, li, feat);
    // 战斗演出与命令流动像素
    if (SW.Fx && SW.Fx.draw) SW.Fx.draw(ctx);
  };

  /* ---------- 河流与湖泊（屏幕空间像素块，随缩放变粗） ---------- */
  R.drawRivers = function (ctx, state, zoom) {
    const w = state.world;
    if ((!w.rivers || !w.rivers.length) && (!w.lakes || !w.lakes.length)) return;
    const unit = Math.max(1, Math.round(zoom * 0.55));
    const width = Math.max(1, Math.min(6, Math.round(zoom * 0.9)));
    ctx.save();
    // 湖泊：像素条带椭圆（外圈深、内圈亮）
    for (const lk of (w.lakes || [])) {
      const s = R.worldToScreen(lk[0], lk[1]);
      const r = lk[2] * zoom;
      if (r < 1.5 || s.x < -r - 10 || s.x > R.W + r + 10 || s.y < -r - 10 || s.y > R.H + r + 10) continue;
      const step = Math.max(1, Math.round(zoom * 0.62));
      for (let pass = 0; pass < 3; pass++) {
        const rr = pass === 0 ? r : Math.max(1, r - step * pass);
        if (rr < 1) continue;
        ctx.fillStyle = pass === 0 ? 'rgba(16,46,66,0.78)' : pass === 1 ? 'rgba(64,134,170,0.86)' : 'rgba(118,188,212,0.78)';
        for (let ty = -rr; ty <= rr; ty += step) {
          const half = Math.sqrt(Math.max(0, rr * rr - ty * ty));
          if (half < 0.5) continue;
          const bw = Math.max(step, Math.round(half * 2));
          ctx.fillRect(Math.round(s.x - bw / 2), Math.round(s.y + ty), bw, step);
        }
      }
    }
    // 河流：沿屏幕折线铺像素块
    for (const rv of (w.rivers || [])) {
      const pts = rv.pts || [];
      if (pts.length < 2) continue;
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = R.worldToScreen(pts[i - 1][0], pts[i - 1][1]);
        const b = R.worldToScreen(pts[i][0], pts[i][1]);
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.5) continue;
        const n = Math.max(1, Math.ceil(len / unit));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          const px = Math.round(a.x + dx * t), py = Math.round(a.y + dy * t);
          if (px < -12 || px > R.W + 12 || py < -12 || py > R.H + 12) { acc++; continue; }
          if (width >= 4) {
            ctx.fillStyle = 'rgba(18,44,60,0.70)';
            ctx.fillRect(px - Math.floor(width / 2) - 1, py - Math.floor(width / 2) - 1, width + 2, width + 2);
          }
          ctx.fillStyle = width <= 1 ? 'rgba(84,156,190,0.72)' : 'rgba(58,126,160,0.90)';
          ctx.fillRect(px - Math.floor(width / 2), py - Math.floor(width / 2), width, width);
          if (width >= 3 && (acc % 7 < 2)) {
            ctx.fillStyle = 'rgba(168,216,232,0.72)';
            ctx.fillRect(px - Math.floor(width / 2) + 1, py - Math.floor(width / 2) + 1, Math.max(1, width - 3), Math.max(1, width - 3));
          }
          acc++;
        }
      }
    }
    ctx.restore();
  };

  R.drawInset = function (ctx, state, zoom) {
    const ins = state.world.inset;
    if (!ins || !mapCache.inset) return;
    const cell = state.world.cell;
    const p0 = R.worldToScreen(ins.x, ins.y);
    const w = ins.cols * cell * zoom, h = ins.rows * cell * zoom;
    if (p0.x > R.W || p0.y > R.H) return;
    // 外框：深色粗框 + 黄铜细框
    const pad = Math.max(2, zoom * 2.2);
    const fs = Math.max(9, Math.min(15, zoom * 7 + 7));
    const headH = Math.round(fs + 8);
    ctx.save();
    ctx.fillStyle = '#060a0e';
    ctx.fillRect(Math.round(p0.x - pad), Math.round(p0.y - pad), Math.round(w + pad * 2), Math.round(h + pad * 2));
    ctx.strokeStyle = 'rgba(214,184,110,0.9)';
    ctx.lineWidth = Math.max(1, zoom * 0.8);
    ctx.strokeRect(Math.round(p0.x - pad) + 1, Math.round(p0.y - pad) + 1, Math.round(w + pad * 2) - 2, Math.round(h + pad * 2) - 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapCache.inset, Math.round(p0.x), Math.round(p0.y + headH), Math.round(w), Math.round(h - headH));
    // 顶部标题条
    ctx.fillStyle = '#12303a';
    ctx.fillRect(Math.round(p0.x), Math.round(p0.y), Math.round(w), headH);
    ctx.strokeStyle = 'rgba(214,184,110,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(p0.x) + 0.5, Math.round(p0.y) + 0.5, Math.round(w) - 1, headH - 1);
    ctx.fillStyle = '#f0d489';
    ctx.font = `bold ${fs}px "Microsoft YaHei UI","PingFang SC",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('南海诸岛', Math.round(p0.x + w / 2), Math.round(p0.y + headH / 2 + 1));
    ctx.restore();
  };

  /* ---------- 地形装饰 ---------- */
  R.drawTerrain = function (ctx, state, zoom, li, feat) {
    const showDetail = feat('terrainDetail');
    const showPaddy = feat('paddy');
    if (!showDetail && !showPaddy) return;
    const w = state.world;
    const margin = 60;
    for (const t of w.tiles) {
      const list = prep.decor.get(t.id);
      if (!list || !list.length) continue;
      const s0 = R.worldToScreen(t.x, t.y);
      const tileSpan = Math.sqrt(t.cells.length) * w.cell * zoom;
      if (s0.x < -tileSpan - margin || s0.x > R.W + tileSpan + margin || s0.y < -tileSpan - margin || s0.y > R.H + tileSpan + margin) continue;
      for (const d of list) {
        if (d.kind === 'paddy') { if (!showPaddy) continue; }
        else if (!showDetail) continue;
        const s = R.worldToScreen(d.x, d.y);
        if (s.x < -40 || s.x > R.W + 40 || s.y < -40 || s.y > R.H + 40) continue;
        if (d.kind === 'tree') {
          SW.Sprites.draw(ctx, 'tree', s.x, s.y, Math.max(0.45, Math.min(2.2, zoom * 0.72 * d.s)), null, 0.92);
        } else if (d.kind === 'mountain') {
          SW.Sprites.draw(ctx, 'mountain', s.x, s.y, Math.max(0.5, Math.min(2.6, zoom * 0.85 * d.s)), null, 0.9);
        } else if (d.kind === 'paddy') {
          SW.Sprites.draw(ctx, 'paddy', s.x, s.y, Math.max(0.42, Math.min(2.2, zoom * 0.62 * d.s)), null, 0.92);
        }
      }
    }
  };

  /* ---------- 城镇、首府、建筑 ---------- */
  function drawFlagSmall(ctx, countryId, cx, cy, w, h) {
    const meta = SW.countryMeta(countryId);
    ctx.fillStyle = meta.color;
    ctx.fillRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
    ctx.fillStyle = '#e9dcb5';
    ctx.fillRect(Math.round(cx - w / 2) + Math.round(w * 0.42), Math.round(cy - h / 2), Math.max(1, Math.round(w * 0.16)), h);
    ctx.strokeStyle = 'rgba(8,10,10,0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(cx - w / 2) + 0.5, Math.round(cy - h / 2) + 0.5, w - 1, h - 1);
  }

  function drawFlagAt(ctx, countryId, cx, cy, w, h) {
    const meta = SW.countryMeta(countryId);
    ctx.save();
    ctx.fillStyle = meta.color;
    ctx.fillRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
    ctx.fillStyle = '#e9dcb5';
    ctx.fillRect(Math.round(cx - w / 2) + Math.round(w * 0.42), Math.round(cy - h / 2), Math.max(2, Math.round(w * 0.16)), h);
    ctx.strokeStyle = 'rgba(8,10,10,0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(cx - w / 2) + 0.5, Math.round(cy - h / 2) + 0.5, w - 1, h - 1);
    ctx.restore();
  }

  R.drawSettlements = function (ctx, state, zoom, li, feat) {
    const w = state.world;
    const view = { x: -80, y: -80, w: R.W + 160, h: R.H + 160 };
    const inView = (s) => s.x >= view.x && s.x <= view.x + view.w && s.y >= view.y && s.y <= view.y + view.h;
    const showCity = feat('city');
    const showVillage = feat('villages');

    for (const p of w.provinces) {
      for (const t of p.tiles) {
        const s = R.worldToScreen(t.x, t.y);
        if (!inView(s)) continue;
        if (t.type === 'city') {
          const isMain = !!t.isMain;
          if (isMain && p.capital && feat('capitals')) {
            const px = Math.max(1.4, Math.min(3.8, 1.4 + Math.max(0, zoom - 0.4) * 0.5));
            drawFlagAt(ctx, p.owner, s.x, s.y - 11 * px - 10, 24, 15);
            SW.Sprites.draw(ctx, 'capital', s.x, s.y, px, p.owner);
          } else if (isMain && (feat('importantCity') || showCity)) {
            const px = Math.max(1.05, Math.min(3.2, 1.05 + Math.max(0, zoom - 0.7) * 0.45));
            SW.Sprites.draw(ctx, 'city', s.x, s.y, px, p.owner);
          } else if (!isMain && showCity) {
            const px = Math.max(0.85, Math.min(2.8, 0.85 + Math.max(0, zoom - 1.2) * 0.42));
            SW.Sprites.draw(ctx, 'city', s.x, s.y, px, p.owner);
          } else if (isMain && feat('government')) {
            const gx = Math.max(0.9, Math.min(2.4, 0.9 + Math.max(0, zoom - 0.3) * 0.3));
            SW.Sprites.draw(ctx, 'government', s.x, s.y, gx, p.owner);
          }
        } else if (showVillage) {
          const px = Math.max(0.72, Math.min(2.4, 0.72 + Math.max(0, zoom - 1.5) * 0.38));
          SW.Sprites.draw(ctx, 'village', s.x, s.y, px, p.owner);
        }
      }
      // 建筑图标（围绕省会主城）
      if (feat('buildings')) {
        const city = p.city;
        const s = R.worldToScreen(city.x, city.y);
        if (inView(s)) {
          const list = [];
          for (const id of SW.BUILDING_IDS) {
            const lv = (p.buildings[id] || 0);
            if (lv > 0) list.push({ id, lv });
          }
          if (list.length) {
            const px = Math.max(0.62, Math.min(1.9, 0.62 + Math.max(0, zoom - 1.0) * 0.3));
            const cityPx = p.capital ? Math.max(1.4, Math.min(3.8, 1.4 + Math.max(0, zoom - 0.4) * 0.5)) : Math.max(1.05, Math.min(3.2, 1.05 + Math.max(0, zoom - 0.7) * 0.45));
            const radius = Math.max(30, (p.capital ? 14 : 9) * cityPx + px * 8 + 8);
            const offsets = [[-1.05, -0.72], [1.05, -0.74], [-1.32, 0.28], [1.32, 0.3], [-0.62, 0.95], [0.62, 0.96]];
            let i = 0;
            for (const b of list.slice(0, 6)) {
              const off = offsets[i % offsets.length];
              const bx = s.x + off[0] * radius, by = s.y + off[1] * radius;
              SW.Sprites.draw(ctx, b.id, bx, by, px, p.owner);
              if (b.lv > 1) {
                ctx.fillStyle = '#f4d98c';
                ctx.font = 'bold 9px "Microsoft YaHei UI",sans-serif';
                ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                ctx.fillText('×' + b.lv, bx + px * 5, by + px * 4);
              }
              i++;
            }
          }
        }
      }
    }
  };

  /* ---------- 兵力数字牌（《文明时代2》/《钢铁雄心4》风格像素牌） ---------- */
  R.drawTroopCounters = function (ctx, state, zoom, li, ui, feat) {
    if (!feat('unitCounter')) return;
    const w = state.world;
    const selected = ui && ui.selectedProvinceId;
    // 放大到地块视图：显示每个城市/乡村地块的驻军数字
    if (feat('tileBorders')) {
      const selTile = ui && ui.selectedTileId;
      const placed = [];
      function collides(cx, cy, ww, hh) {
        for (const r of placed) {
          if (Math.abs(cx - r.x) < (ww + r.w) / 2 + 2 && Math.abs(cy - r.y) < (hh + r.h) / 2 + 2) return true;
        }
        return false;
      }
      const fs = Math.max(9, Math.min(13, Math.round(8.5 + zoom * 0.9)));
      const flagW = Math.max(9, Math.min(14, Math.round(8 + zoom * 0.9)));
      const flagH = Math.max(6, Math.min(10, Math.round(5 + zoom * 0.7)));
      for (const t of w.tiles) {
        if (!t.troops || t.troops <= 0) continue;
        const p = w.provinceByPid.get(t.provinceIdx);
        if (!p) continue;
        const s0 = R.worldToScreen(t.x, t.y);
        if (s0.x < -60 || s0.x > R.W + 60 || s0.y < -60 || s0.y > R.H + 60) continue;
        const owner = p.owner;
        const meta = SW.countryMeta(owner);
        const txt = SW.formatTroops(t.troops);
        ctx.save();
        ctx.font = `bold ${fs}px "Microsoft YaHei UI",sans-serif`;
        const tw = ctx.measureText(txt).width;
        const bw = Math.round(flagW + 3 + tw + 5);
        const bh = Math.max(12, fs + 4);
        const isMain = !!t.isMain;
        const offs = isMain
          ? [[0, -30], [0, 26], [32, -14], [-32, -14], [0, -50], [0, 46]]
          : [[0, -16], [0, 20], [24, -6], [-24, -6], [0, -32], [0, 36]];
        let cx = s0.x, cy = s0.y + offs[0][1];
        for (const [ox, oy] of offs) {
          const tx = s0.x + ox, ty = s0.y + oy;
          if (!collides(tx, ty, bw, bh)) { cx = tx; cy = ty; break; }
        }
        placed.push({ x: cx, y: cy, w: bw, h: bh });
        const bx = Math.round(cx - bw / 2), by = Math.round(cy - bh / 2);
        ctx.fillStyle = 'rgba(0,0,0,0.58)';
        ctx.fillRect(bx + 2, by + 2, bw, bh);
        ctx.fillStyle = 'rgba(10,15,19,0.92)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = meta.color;
        ctx.fillRect(bx, by, 3, bh);
        ctx.strokeStyle = selTile === t.id ? '#ffe08a' : 'rgba(201,163,79,0.65)';
        ctx.lineWidth = selTile === t.id ? 2 : 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        drawFlagSmall(ctx, owner, bx + 3 + 2 + flagW / 2, by + bh / 2, flagW, flagH);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(3,5,7,0.96)';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.strokeText(txt, bx + 3 + flagW + 4, by + bh / 2 + 0.5);
        ctx.fillStyle = t.type === 'city' ? '#fff1cc' : '#e2d7b8';
        ctx.fillText(txt, bx + 3 + flagW + 4, by + bh / 2 + 0.5);
        ctx.restore();
        R.markers.push({ type: 'tile', tileId: t.id, provinceId: p.id, x: cx, y: cy, w: bw, h: bh + 2 });
      }
      return;
    }
    const compact = zoom < 0.62;
    const sc = Math.max(0.66, Math.min(1.06, 0.66 + zoom * 0.42));
    const placed = [];
    function collides(cx, cy, ww, hh) {
      for (const r of placed) {
        if (Math.abs(cx - r.x) < (ww + r.w) / 2 + 3 && Math.abs(cy - r.y) < (hh + r.h) / 2 + 3) return true;
      }
      return false;
    }
    const ofsCompact = [[0, -16], [0, -32], [0, -48], [0, 2], [0, 16], [-34, -16], [34, -16], [-34, -32], [34, -32], [-34, 2], [34, 2], [0, -64], [-52, -16], [52, -16]];
    const ofsPlaque = [[0, -20], [0, -46], [0, 4], [0, -72], [-46, -20], [46, -20], [0, 26], [-46, 4], [46, 4], [0, -98], [-46, -46], [46, -46]];

    for (const p of w.provinces) {
      if (!p.troops || p.troops <= 0) continue;
      const owner = p.owner;
      if ((owner === 'neutral' || owner === 'rebel') && p.troops < 100) continue;
      const city = p.city;
      const s0 = R.worldToScreen(city.x, city.y);
      if (s0.x < -110 || s0.x > R.W + 110 || s0.y < -110 || s0.y > R.H + 110) continue;
      const meta = SW.countryMeta(owner);
      const txt = SW.formatTroops(p.troops);
      const isSel = selected === p.id;

      if (compact) {
        ctx.save();
        const flagW = 11, flagH = 8, fs = 9;
        ctx.font = `bold ${fs}px "Microsoft YaHei UI",sans-serif`;
        const tw = ctx.measureText(txt).width;
        const bw = Math.round(flagW + 3 + tw + 5), bh = 13;
        let cx = s0.x, cy = s0.y - 16;
        for (const [ox, oy] of ofsCompact) {
          const tx = s0.x + ox, ty = s0.y + oy;
          if (!collides(tx, ty, bw, bh)) { cx = tx; cy = ty; break; }
        }
        placed.push({ x: cx, y: cy, w: bw, h: bh });
        const bx = Math.round(cx - bw / 2), by = Math.round(cy - bh / 2);
        ctx.fillStyle = 'rgba(8,12,14,0.82)';
        ctx.fillRect(bx, by, bw, bh);
        if (isSel) { ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.5; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1); }
        drawFlagAt(ctx, owner, bx + 3 + flagW / 2, by + 6.5, flagW, flagH);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(3,5,7,0.96)';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.strokeText(txt, bx + flagW + 5, by + 7);
        ctx.fillStyle = '#fff1cc';
        ctx.fillText(txt, bx + flagW + 5, by + 7);
        ctx.restore();
        R.markers.push({ type: 'block', provinceId: p.id, x: cx, y: cy, w: bw, h: bh + 2 });
        continue;
      }

      ctx.save();
      const fs = Math.max(10, Math.round(11 * sc + 1));
      ctx.font = `bold ${fs}px "Microsoft YaHei UI",sans-serif`;
      const tw = ctx.measureText(txt).width;
      const flagW = Math.round(19 * sc), flagH = Math.round(12 * sc);
      const iconW = Math.round(16 * sc);
      const ww = Math.round(9 + flagW + 5 + iconW + tw + 8);
      const hh = Math.round(20 + 8 * sc);
      let cx = s0.x, cy = s0.y - 20;
      if (zoom >= 1.6) {
        const cityPx = p.capital ? Math.max(1.4, Math.min(3.8, 1.4 + Math.max(0, zoom - 0.4) * 0.5)) : Math.max(1.05, Math.min(3.2, 1.05 + Math.max(0, zoom - 0.7) * 0.45));
        const halfW = (p.capital ? 14 : 9) * cityPx;
        const offs = [[halfW + ww / 2 + 12, -6], [halfW + ww / 2 + 12, -34], [halfW + ww / 2 + 12, 22], [0, -60], [halfW + ww / 2 + 12, -62]];
        for (const [ox, oy] of offs) {
          const tx = s0.x + ox, ty = s0.y + oy;
          if (!collides(tx, ty, ww, hh)) { cx = tx; cy = ty; break; }
        }
      } else {
        for (const [ox, oy] of ofsPlaque) {
          const tx = s0.x + ox, ty = s0.y + oy;
          if (!collides(tx, ty, ww, hh)) { cx = tx; cy = ty; break; }
        }
      }
      placed.push({ x: cx, y: cy, w: ww, h: hh });
      const x = Math.round(cx - ww / 2), y = Math.round(cy - hh / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillRect(x + 3, y + 3, ww, hh);
      ctx.fillStyle = '#10161b';
      ctx.fillRect(x, y, ww, hh);
      ctx.fillStyle = meta.color;
      ctx.fillRect(x, y, 5, hh);
      ctx.strokeStyle = isSel ? '#ffe08a' : '#05080a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, ww - 2, hh - 2);
      ctx.strokeStyle = isSel ? 'rgba(255,224,138,0.9)' : rgbaCss(meta.light, 0.55);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3.5, y + 3.5, ww - 7, hh - 7);
      drawFlagAt(ctx, owner, x + 9 + flagW / 2, y + hh / 2, flagW, flagH);
      let tx = x + 9 + flagW + 5;
      SW.Sprites.draw(ctx, 'ico_man', tx + iconW / 2, y + hh / 2, 0.72 * sc, owner);
      tx += iconW;
      ctx.fillStyle = '#fff3d6';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, tx, y + hh / 2 + 1);
      ctx.restore();
      R.markers.push({ type: 'block', provinceId: p.id, x: cx, y: cy, w: ww, h: hh });
    }
  };

  function rgbaCss(hex, a) {
    const c = hexRgb(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }

  R.drawBattles = function (ctx, state, zoom) {
    const w = state.world;
    for (const p of w.provinces) {
      if (!p.battle || p.battle <= 0) continue;
      const city = p.city;
      const s = R.worldToScreen(city.x, city.y);
      if (s.x < -40 || s.x > R.W + 40 || s.y < -40 || s.y > R.H + 40) continue;
      // 红色像素战斗徽章
      const bx = Math.round(s.x + 26), by = Math.round(s.y - 30);
      ctx.save();
      ctx.fillStyle = '#0a0808';
      ctx.fillRect(bx - 11, by - 11, 22, 22);
      ctx.fillStyle = '#a83228';
      ctx.fillRect(bx - 9, by - 9, 18, 18);
      ctx.fillStyle = '#f2d27a';
      ctx.fillRect(bx - 9, by - 9, 18, 2);
      ctx.fillRect(bx - 9, by + 7, 18, 2);
      ctx.restore();
      SW.Sprites.draw(ctx, 'ico_war', bx, by, 1.0);
      // 像素烟雾
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const t = (performance.now() / 950 + i * 0.37) % 1;
        ctx.fillStyle = `rgba(48,44,38,${0.32 * (1 - t)})`;
        ctx.fillRect(Math.round(s.x - 18 + i * 14 + Math.sin(t * 5 + i) * 6), Math.round(s.y - 28 - t * 26), 5 + Math.round(t * 8), 4 + Math.round(t * 6));
      }
      ctx.restore();
    }
  };

  /* ---------- 文字标注 ---------- */
  R.drawLabels = function (ctx, state, zoom, li, feat) {
    const w = state.world;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const boxes = [];
    if (R.markers) for (const m of R.markers) boxes.push({ x: m.x, y: m.y, w: m.w + 6, h: m.h + 6 });
    const hitBox = (cx, cy, bw, bh) => boxes.some(b => Math.abs(cx - b.x) < (bw + b.w) / 2 && Math.abs(cy - b.y) < (bh + b.h) / 2);

    // 国名
    if (feat('countryNames')) {
      const anchors = {};
      for (const c of SW.COUNTRIES) anchors[c.id] = { sx: 0, sy: 0, wt: 0 };
      for (const p of w.provinces) {
        const a = anchors[p.owner];
        if (!a) continue;
        const wt = Math.max(1, p.cells.length);
        a.sx += p.labelX * wt; a.sy += p.labelY * wt; a.wt += wt;
      }
      const fs = Math.max(20, Math.min(48, 21 + (zoom - 0.35) * 10));
      const spacing = Math.round(fs * 0.32);
      for (const c of SW.COUNTRIES) {
        const a = anchors[c.id];
        if (!a.wt) continue;
        const s = R.worldToScreen(a.sx / a.wt, a.sy / a.wt);
        const alpha = Math.max(0.30, Math.min(0.86, 0.86 - (zoom - 0.35) * 0.12));
        ctx.save();
        if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
        ctx.font = `900 ${fs}px "STZhongsong","SimSun",serif`;
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, fs * 0.18);
        ctx.strokeStyle = `rgba(5,8,10,${Math.min(0.9, alpha + 0.1)})`;
        ctx.strokeText(c.name, s.x + 2, s.y - 12);
        ctx.fillStyle = `rgba(255,244,214,${alpha})`;
        ctx.fillText(c.name, s.x, s.y - 14);
        const cw = ctx.measureText(c.name).width + spacing * Math.max(0, c.name.length - 1);
        boxes.push({ x: s.x, y: s.y - 14, w: cw, h: fs });
        ctx.restore();
      }
    }

    // 省名 + 城市名 + 乡村名
    const showProv = feat('provinceNames');
    const showCity = feat('city');
    const showImportant = feat('importantCity');
    const showVillageNames = li >= 5 && feat('villageNames');
    for (const p of w.provinces) {
      const ls = R.worldToScreen(p.labelX, p.labelY);
      const onScreen = ls.x > -110 && ls.x < R.W + 110 && ls.y > -90 && ls.y < R.H + 90;
      if (showProv && onScreen) {
        // 直辖市/特别行政区：省名与省会名重复，不再重复标注
        const dup = p.city && p.city.name.replace(/市$/, '') === p.name;
        if (!dup) {
          const cs = R.worldToScreen(p.city.x, p.city.y);
          const nearCity = Math.abs(cs.x - ls.x) < 34 && Math.abs(cs.y - ls.y) < 30;
          const fs = Math.max(10, Math.min(18, 9.5 + zoom * 3.0));
          ctx.save();
          ctx.font = `bold ${fs}px "Microsoft YaHei UI","PingFang SC",sans-serif`;
          const tw = ctx.measureText(p.name).width;
          const baseTy = ls.y + (nearCity ? -18 : 4);
          const tries = nearCity
            ? [[0, 0], [0, -18], [0, 18], [-34, 0], [34, 0], [0, -36], [0, 36]]
            : [[0, 0], [0, -22], [0, 22], [-32, 0], [32, 0], [0, -44], [0, 44]];
          let lx = null, ly = 0;
          for (const [ox, oy] of tries) {
            if (!hitBox(ls.x + ox, baseTy + oy, tw + 4, fs + 4)) { lx = ls.x + ox; ly = baseTy + oy; break; }
          }
          if (lx !== null) {
            ctx.lineWidth = 3;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(4,7,9,0.9)';
            ctx.strokeText(p.name, lx, ly);
            ctx.fillStyle = 'rgba(255,246,222,0.95)';
            ctx.fillText(p.name, lx, ly);
            boxes.push({ x: lx, y: ly, w: tw + 4, h: fs + 4 });
          }
          ctx.restore();
        }
      }
      for (const t of p.tiles) {
        const s = R.worldToScreen(t.x, t.y);
        if (s.x < -90 || s.x > R.W + 90 || s.y < -70 || s.y > R.H + 70) continue;
        if (t.type === 'city') {
          const isMain = !!t.isMain;
          const isCap = isMain && p.capital;
          const showLabel = (isCap && feat('capitals')) || (isMain && (showImportant || showCity)) || (!isMain && showCity);
          if (!showLabel) continue;
          const fs = isCap ? Math.max(12, Math.min(19, 11 + zoom * 1.4)) : Math.max(10, Math.min(16, 9 + zoom * 1.1));
          const label = isCap ? (t.name + ' · 首都') : t.name;
          const ty = s.y + (isCap ? 34 : 24) + (zoom > 2.2 ? 8 : 0);
          ctx.font = `${isCap ? 'bold ' : ''}${fs}px "Microsoft YaHei UI","PingFang SC",sans-serif`;
          const tw = ctx.measureText(label).width;
          if (isCap) {
            ctx.fillStyle = 'rgba(5,9,12,0.78)';
            ctx.fillRect(Math.round(s.x - tw / 2 - 19), Math.round(ty - fs / 2 - 3), Math.round(tw + 32), Math.round(fs + 7));
          }
          ctx.lineWidth = 3.5;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(4,6,8,0.90)';
          ctx.strokeText(label, s.x + 4, ty);
          ctx.fillStyle = isCap ? '#ffd97a' : 'rgba(244,238,220,0.95)';
          ctx.fillText(label, s.x + 4, ty);
          if (isCap) {
            SW.Sprites.draw(ctx, 'star', Math.round(s.x - tw / 2 - 9), ty, 1.0);
          }
        } else if (showVillageNames) {
          ctx.font = `${Math.max(9, Math.min(13, 8 + zoom * 1.1))}px "Microsoft YaHei UI",sans-serif`;
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(4,6,8,0.85)';
          ctx.strokeText(t.name, s.x, s.y + 16);
          ctx.fillStyle = 'rgba(232,226,206,0.88)';
          ctx.fillText(t.name, s.x, s.y + 16);
        }
      }
    }
    ctx.restore();
  };

  /* ---------- 小地图 / 局势图 ---------- */
  R.drawMiniMap = function (canvas, state, opts) {
    opts = opts || {};
    ensureMap(state);
    const w = state.world;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width, ch = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = opts.sea || '#08131c';
    ctx.fillRect(0, 0, cw, ch);
    const pad = opts.pad === undefined ? 6 : opts.pad;
    const sc = Math.min((cw - pad * 2) / w.cols, (ch - pad * 2) / w.rows);
    const ox = Math.round((cw - w.cols * sc) / 2);
    const oy = Math.round((ch - w.rows * sc) / 2);
    ctx.drawImage(mapCache.mini, ox, oy, Math.round(w.cols * sc), Math.round(w.rows * sc));
    // 高亮省份像素
    if (opts.highlight && opts.highlight.length) {
      for (const pid of opts.highlight) {
        const p = w.byId.get(pid);
        if (!p) continue;
        ctx.fillStyle = 'rgba(247,214,124,0.72)';
        for (const idx of p.cells) {
          const x = idx % w.cols, y = (idx / w.cols) | 0;
          ctx.fillRect(ox + Math.floor(x * sc), oy + Math.floor(y * sc), Math.max(1, Math.ceil(sc)), Math.max(1, Math.ceil(sc)));
        }
      }
    }
    // 视野框
    if (opts.view) {
      const v = opts.view;
      const vx = ox + (v.x / w.cell) * sc, vy = oy + (v.y / w.cell) * sc;
      const vw = (v.w / w.cell) * sc, vh = (v.h / w.cell) * sc;
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(vx) + 0.5, Math.round(vy) + 0.5, Math.round(vw), Math.round(vh));
    }
    // 外框
    ctx.strokeStyle = 'rgba(214,184,110,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
    // 小图里的南海诸岛（简化像素块）
    ctx.fillStyle = 'rgba(230,205,139,0.5)';
    ctx.fillRect(ox + Math.round(w.cols * sc) - 18, oy + Math.round(w.rows * sc) - 24, 14, 18);
  };

  R.divisionsInScreenBox = function () { return []; };
})(window.SW);
