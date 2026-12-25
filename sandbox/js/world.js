/* 《沙盘战争》世界数据：真实中国省级边界的像素地图 + 省内城市/乡村地块 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  function decodeGrid(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function makeRails(world, rng) {
    const provinces = world.provinces;
    const byId = world.byId;
    function addRail(a, b) {
      if (!a || !b || a.id === b.id) return;
      if (!a.neighbors.includes(b.id)) return;
      if (a.rails.includes(b.id)) return;
      a.rails.push(b.id);
      b.rails.push(a.id);
      world.railEdges.push({ a: a.id, b: b.id });
    }
    // 各国内部：沿相邻省的最小生成树 + 少量补充线
    for (const c of SW.COUNTRIES) {
      const own = provinces.filter(p => p.owner === c.id);
      if (own.length < 2) continue;
      const cap = own.find(p => p.capital) || own[0];
      const connected = new Set([cap.id]);
      let guard = 0;
      while (connected.size < own.length && guard++ < 200) {
        let ba = null, bb = null, bd = Infinity;
        for (const a of own) {
          if (!connected.has(a.id)) continue;
          for (const nb of a.neighbors) {
            if (connected.has(nb)) continue;
            const b = byId.get(nb);
            if (!b || b.owner !== c.id) continue;
            const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
            if (d < bd) { bd = d; ba = a; bb = b; }
          }
        }
        if (!ba) break;
        addRail(ba, bb);
        connected.add(bb.id);
      }
      for (const p of own) {
        for (const nb of p.neighbors) {
          const q = byId.get(nb);
          if (!q || q.owner !== c.id) continue;
          if (p.id < q.id && rng.chance(0.22)) addRail(p, q);
        }
      }
    }
    // 国际联络线：相邻且分属不同大国的省份，部分通铁路
    for (const p of provinces) {
      if (!SW.countryById(p.owner)) continue;
      for (const nb of p.neighbors) {
        const q = byId.get(nb);
        if (!q || p.id > q.id) continue;
        if (!SW.countryById(q.owner) || q.owner === p.owner) continue;
        if (p.capital || q.capital || rng.chance(0.16)) addRail(p, q);
      }
    }
  }

  // 生成世界（基于预构建的中国像素地图数据 SW.CHINA_MAP）
  SW.generateWorld = function (seed) {
    seed = seed || 20261224;
    const M = SW.CHINA_MAP;
    const cols = M.cols, rows = M.rows, cell = M.cell;
    SW.WORLD_W = M.worldW;
    SW.WORLD_H = M.worldH;
    const land = decodeGrid(M.land);
    const tileGrid = decodeGrid(M.tile);
    const rng = SW.makeRng(seed + 777);

    const tiles = M.tiles.map(t => Object.assign({}, t, { cells: [] }));
    const tilesByIdx = new Map();
    for (const t of tiles) tilesByIdx.set(t.id, t);
    const tileMetaByPid = new Map();
    for (const pm of M.provinces) tileMetaByPid.set(pm.pid, pm.tiles);

    const provinces = M.provinces.map((pm, i) => {
      const p = {
        id: 'p' + pm.pid,
        idx: pm.pid,
        name: pm.short,
        fullName: pm.name,
        adcode: pm.adcode,
        short: pm.short,
        terrain: pm.terrain,
        owner: pm.owner,
        coreOwner: pm.owner,
        originalOwner: pm.owner,
        capital: pm.capital,
        cx: pm.cx,
        cy: pm.cy,
        area: pm.area,
        neighbors: pm.neighbors.map(x => 'p' + x),
        seaNeighbors: pm.seaNeighbors.map(x => 'p' + x),
        cells: [],
        tiles: [],
        cities: [],
        villages: [],
        city: null,
        rails: [],
        buildings: {},
        construction: [],
        population: 0,
        basePop: 0,
        assimilation: 100,
        unrest: 0,
        troops: 0,
        recruitQueue: [],
        battle: 0,
        lastAssimilationFail: 0
      };
      const tids = tileMetaByPid.get(pm.pid) || [];
      for (const tid of tids) {
        const t = tilesByIdx.get(tid);
        if (!t) continue;
        t.provinceId = p.id;
        t.provinceIdx = pm.pid;
        t.paddy = (t.terrain === 'paddy');
        t.capital = p.capital && p.tiles.length === 0;
        t.troops = 0;
        t.neighbors = [];
        p.tiles.push(t);
        if (t.type === 'city') p.cities.push(t); else p.villages.push(t);
      }
      p.city = p.cities[0] || p.tiles[0];
      p.city.isMain = true;
      p.mainCity = p.city;
      for (const t of p.tiles) { p.population += t.pop || 0; }
      p.population = Math.max(15000, p.population);
      p.basePop = p.population;
      return p;
    });

    const byId = new Map(provinces.map(p => [p.id, p]));
    const provinceByPid = new Map(provinces.map(p => [p.idx, p]));

    // 扫描像素网格：填充省和地块的格子列表
    for (let y = 0; y < rows; y++) {
      const rowOff = y * cols;
      for (let x = 0; x < cols; x++) {
        const idx = rowOff + x;
        const pid = land[idx];
        if (!pid) continue;
        const p = provinceByPid.get(pid);
        if (p) p.cells.push(idx);
        const tid = tileGrid[idx];
        if (tid) {
          const t = tilesIdx(tid);
          if (t) t.cells.push(idx);
        }
      }
    }
    function tilesIdx(tid) { return tiles[tid - 1]; }

    // 地块邻接：共享像素格边界的城市/乡村互为相邻；海路连接两端主城地块
    const tileLinkSeen = new Set();
    function linkTiles(a, b, kind) {
      const ta = tilesIdx(a), tb = tilesIdx(b);
      if (!ta || !tb || ta === tb) return;
      const key = kind + ':' + Math.min(a, b) + '-' + Math.max(a, b);
      if (tileLinkSeen.has(key)) return;
      tileLinkSeen.add(key);
      ta.neighbors.push({ id: tb.id, kind });
      tb.neighbors.push({ id: ta.id, kind });
    }
    for (let y = 0; y < rows; y++) {
      const rowOff = y * cols;
      for (let x = 0; x < cols; x++) {
        const idx = rowOff + x;
        const tid = tileGrid[idx];
        if (!tid) continue;
        if (x + 1 < cols) {
          const nt = tileGrid[idx + 1];
          if (nt && nt !== tid) linkTiles(tid, nt, 'land');
        }
        if (y + 1 < rows) {
          const nt = tileGrid[idx + cols];
          if (nt && nt !== tid) linkTiles(tid, nt, 'land');
        }
      }
    }
    const seaRoutes = (M.seaRoutes || []).map(r => ({ a: 'p' + r[0], b: 'p' + r[1] }));
    for (const r of seaRoutes) {
      const pa = byId.get(r.a), pb = byId.get(r.b);
      if (pa && pb && pa.city && pb.city) linkTiles(pa.city.id, pb.city.id, 'sea');
    }

    // 省兵力 = 省内所有城市/乡村地块兵力之和（写入时按比例/权重分配到各地块）
    function tileWeight(t, p) {
      if (t === p.city) return 5;
      return t.type === 'city' ? 3 : 1;
    }
    function distributeProvinceTroops(p, value) {
      const v = Math.max(0, Math.round(Number(value) || 0));
      const ts = p.tiles;
      if (!ts.length) return;
      if (v === 0) { for (const t of ts) t.troops = 0; return; }
      const oldSum = ts.reduce((n, t) => n + (t.troops || 0), 0);
      let allocated = 0;
      if (oldSum > 0) {
        for (const t of ts) {
          const x = Math.floor(v * (t.troops || 0) / oldSum);
          t.troops = x; allocated += x;
        }
      } else {
        let W = 0;
        for (const t of ts) W += tileWeight(t, p);
        for (const t of ts) {
          const x = Math.floor(v * tileWeight(t, p) / W);
          t.troops = x; allocated += x;
        }
      }
      const rem = v - allocated;
      if (rem > 0) {
        const main = p.city || ts[0];
        main.troops = (main.troops || 0) + rem;
      }
    }
    for (const p of provinces) {
      Object.defineProperty(p, 'troops', {
        get() { let s = 0; for (const t of p.tiles) s += t.troops || 0; return s; },
        set(v) { distributeProvinceTroops(p, v); },
        enumerable: true, configurable: true
      });
    }

    const tileById = new Map(tiles.map(t => [t.id, t]));
    const world = {
      seed, cols, rows, cell,
      landGrid: land,
      tileGrid,
      provinces,
      byId,
      provinceByPid,
      tiles,
      tileById,
      railEdges: [],
      seaRoutes,
      rivers: M.rivers || [],
      lakes: M.lakes || [],
      inset: M.inset,
      mainComp: new Set(provinces.map(p => p.id)),
      comps: [provinces.map(p => p.id)]
    };
    makeRails(world, rng);
    return world;
  };

  // 兼容旧接口（新地图不再需要，但保留给可能的调用）
  SW.pointInPoly = function (px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  };
})(window.SW);
