/* 《沙盘战争》规则引擎：命令、移动、战斗、轰炸、同化、内政、AI 与回合推演 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const G = {};
  const U = SW.Units;
  const S = SW.State;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function metaOf(id) { return SW.countryMeta(id); }
  function isMajor(id) { return !!SW.countryById(id); }
  function forceName(id) {
    if (id === 'neutral') return '地方民团';
    if (id === 'rebel') return '民变军';
    return SW.countryMeta(id).name;
  }
  function cmods(id) { const m = SW.countryById(id); return (m && m.mods) || {}; }

  G.AP_COST = {
    move: 10, attack: 15, recruit: 10, build: 0,
    tileMove: 4, tileAttack: 12,
    comm: 20, war: 10, peace: 10, merge: 2, dissolve: 2, adjust: 0,
    assimilatePer: 6, assimilateMin: 8
  };

  /* ============================================================
   *  命令与即时操作
   * ============================================================ */

  G.pendingEvent = function (state, countryId, type, text, important) {
    state.pendingEvents = state.pendingEvents || [];
    state.pendingEvents.push({ turn: state.turn, countryId, type, text, important: !!important });
  };

  G.activeCountryId = function (state) {
    if (!state) return null;
    const p = SW.State.currentPlayer(state);
    return p ? p.countryId : null;
  };

  G.orderById = function (state, id) {
    return state.orders.find(o => o.id === id) || null;
  };

  G.refundOrder = function (state, order) {
    const c = state.countries[order.countryId];
    if (c && order.cost) {
      if (order.cost.ap) c.ap = Math.min(c.maxAP, c.ap + order.cost.ap);
      if (order.cost.money) c.treasury += order.cost.money;
    }
  };

  G.removeOrder = function (state, orderId) {
    const idx = state.orders.findIndex(o => o.id === orderId);
    if (idx < 0) return false;
    const o = state.orders[idx];
    G.refundOrder(state, o);
    state.orders.splice(idx, 1);
    return true;
  };

  G.removeOrdersForDivisions = function (state, countryId, divIds) {
    const set = new Set(divIds);
    for (let i = state.orders.length - 1; i >= 0; i--) {
      const o = state.orders[i];
      if (o.mode !== 'detail' || o.countryId !== countryId) continue;
      if (o.type !== 'move' && o.type !== 'attack') continue;
      if (o.divisionIds && o.divisionIds.some(id => set.has(id))) {
        G.refundOrder(state, o);
        state.orders.splice(i, 1);
      }
    }
  };

  G.removeBlockOrderForSource = function (state, countryId, fromProvinceId) {
    for (let i = state.orders.length - 1; i >= 0; i--) {
      const o = state.orders[i];
      if (o.mode === 'block' && o.countryId === countryId && (o.type === 'move' || o.type === 'attack') && o.fromProvinceId === fromProvinceId) {
        G.refundOrder(state, o);
        state.orders.splice(i, 1);
      }
    }
  };

  G.removeRecruitOrderForProvince = function (state, countryId, provinceId) {
    // 同一省可以同时排多个征兵；不自动取消
  };

  G.nextOrderId = function (state) {
    state.nextOrderId = (state.nextOrderId || 1) + 1;
    return 'o' + state.nextOrderId;
  };

  G.canRecruit = function (state, countryId, provinceId) {
    const c = state.countries[countryId];
    const p = state.world.byId.get(provinceId);
    if (!c || !p || p.owner !== countryId) return { ok: false, msg: '只能在本国省份征兵' };
    if (c.eliminated) return { ok: false, msg: '国家已亡' };
    const capital = state.world.provinces.find(x => x.capital && x.originalOwner === countryId);
    const capOwned = capital && capital.owner === countryId;
    if (!capOwned && c.support < 65) {
      return { ok: false, msg: '首都失陷且支持率低于 65，无法征兵（高支持率的乡村仍可征兵）' };
    }
    if (p.population < 22000) return { ok: false, msg: '该省人口不足以征兵' };
    return { ok: true };
  };

  /* ---------- 行动点/金钱校验 ---------- */
  function pay(state, countryId, apCost, moneyCost) {
    const c = state.countries[countryId];
    if (!c || c.eliminated) return { ok: false, msg: '该势力无法行动' };
    if (c.ap < apCost) return { ok: false, msg: `行动点不足（需要 ${apCost}，剩余 ${c.ap}）` };
    if (moneyCost && c.treasury < moneyCost) return { ok: false, msg: `国库不足（需要 ${moneyCost} 银元，现有 ${Math.floor(c.treasury)}）` };
    c.ap -= apCost || 0;
    if (moneyCost) c.treasury -= moneyCost;
    return { ok: true };
  }

  /* ---------- 模式一：移动/进攻 ---------- */
  G.getReachableDetail = function (state, divIds) {
    const res = { ok: false, reachable: {}, dist: {}, prev: {}, budget: 0, origin: null, speed: 0, msg: '' };
    const divs = divIds.map(id => U.getDivision(state, id)).filter(d => d && d.men > 0);
    if (!divs.length) { res.msg = '未选择部队'; return res; }
    const countryId = divs[0].countryId;
    if (divs.some(d => d.countryId !== countryId)) { res.msg = '只能选择同一国家的部队'; return res; }
    const originId = divs[0].provinceId;
    if (divs.some(d => d.provinceId !== originId)) { res.msg = '一次移动/进攻的部队必须位于同一省份'; return res; }
    const origin = state.world.byId.get(originId);
    const c = state.countries[countryId];
    if (!c) { res.msg = '无效国家'; return res; }
    let speed = Infinity;
    for (const d of divs) speed = Math.min(speed, d.speed || 0);
    if (!isFinite(speed) || speed <= 0) { res.msg = '部队没有可行动人员'; return res; }
    const mods = cmods(countryId);
    const budget = state.daysPerTurn * (speed / 0.8) * 1.25 * (1 + (mods.speed || 0));
    res.ok = true; res.budget = budget; res.origin = originId; res.speed = speed;
    const world = state.world;
    // Dijkstra，仅穿越本国省份
    const dist = {}; const prev = {};
    dist[originId] = 0; prev[originId] = null;
    const visited = new Set();
    while (true) {
      let cur = null, bd = Infinity;
      for (const id of Object.keys(dist)) {
        if (!visited.has(id) && dist[id] < bd) { bd = dist[id]; cur = id; }
      }
      if (cur === null) break;
      visited.add(cur);
      const cp = world.byId.get(cur);
      if (!cp) continue;
      // 只从本国省份继续向外扩张
      if (cur !== originId && cp.owner !== countryId) continue;
      for (const nbId of cp.neighbors.concat(cp.seaNeighbors || [])) {
        const np = world.byId.get(nbId);
        if (!np) continue;
        const isSea = (cp.seaNeighbors || []).includes(nbId);
        let step;
        if (isSea) step = 1.15;
        else {
          const terrain = SW.TERRAIN[np.terrain] || SW.TERRAIN.plain;
          step = (cp.rails.includes(nbId) ? 0.55 : 1.0) / clamp(terrain.move, 0.6, 1.15);
        }
        const nd = bd + step;
        if (nd <= budget + 1e-6 && (dist[nbId] === undefined || nd < dist[nbId])) {
          // 允许穿越本国省，或作为目标的其他省（不继续穿越）
          if (np.owner === countryId || nd <= budget + 1e-6) {
            if (np.owner !== countryId) prev[nbId] = cur;
            else prev[nbId] = cur;
            dist[nbId] = nd;
          }
        }
      }
    }
    // 标记可达种类
    for (const id of Object.keys(dist)) {
      if (id === originId) continue;
      const p = world.byId.get(id);
      if (!p) continue;
      if (p.owner === countryId) {
        const enemyHere = U.divisionsInProvince(state, id).some(d => d.countryId !== countryId);
        res.reachable[id] = enemyHere ? 'attack' : 'move';
      } else {
        res.reachable[id] = 'attack';
      }
      res.dist[id] = dist[id];
    }
    res.prev = prev;
    return res;
  };

  G.pathFromReach = function (reach, targetId) {
    if (!reach || !reach.prev) return null;
    if (reach.dist[targetId] === undefined) return null;
    const path = [];
    let cur = targetId;
    let guard = 0;
    while (cur !== null && cur !== undefined && guard++ < 100) {
      path.unshift(cur);
      cur = reach.prev[cur];
    }
    return path.length ? path : null;
  };

  G.orderMoveDetail = function (state, countryId, divIds, targetProvinceId, type, path) {
    const originId = U.getDivision(state, divIds[0]) ? U.getDivision(state, divIds[0]).provinceId : null;
    if (!originId) return { ok: false, msg: '部队不存在' };
    const cost = type === 'attack' ? G.AP_COST.attack : G.AP_COST.move;
    const c = state.countries[countryId];
    if (!c) return { ok: false, msg: '无效国家' };
    if (c.ap < cost) return { ok: false, msg: `行动点不足（需要 ${cost}）` };
    // 先移除这些部队已有的移动命令（会退还行动点）
    G.removeOrdersForDivisions(state, countryId, divIds);
    const c2 = state.countries[countryId];
    if (c2.ap < cost) return { ok: false, msg: `行动点不足（需要 ${cost}）` };
    c2.ap -= cost;
    const target = state.world.byId.get(targetProvinceId);
    const order = {
      id: G.nextOrderId(state), mode: 'detail', type,
      countryId, divisionIds: divIds.slice(), originProvinceId: originId,
      targetProvinceId, path: path || null,
      cost: { ap: cost },
      label: `${type === 'attack' ? '进攻' : '移动'} → ${target ? target.name : '?'}`
    };
    state.orders.push(order);
    return { ok: true, order };
  };

  /* ---------- 模式二：移动/进攻 ---------- */
  G.getReachableBlock = function (state, fromProvinceId) {
    const res = { ok: false, reachable: {}, msg: '' };
    const world = state.world;
    const p = world.byId.get(fromProvinceId);
    const countryId = G.activeCountryId(state);
    if (!p) { res.msg = '未选择省份'; return res; }
    if (p.owner !== countryId) { res.msg = '只能指挥本国地块的兵力'; return res; }
    if (!p.troops || p.troops <= 0) { res.msg = '该地块没有可调动的兵力'; return res; }
    for (const nbId of p.neighbors) {
      const q = world.byId.get(nbId);
      if (!q) continue;
      res.reachable[nbId] = q.owner === countryId ? 'move' : 'attack';
    }
    for (const nbId of (p.seaNeighbors || [])) {
      const q = world.byId.get(nbId);
      if (!q) continue;
      res.reachable[nbId] = q.owner === countryId ? 'sea' : 'attack';
    }
    res.ok = true;
    return res;
  };

  G.orderMoveBlock = function (state, countryId, fromProvinceId, targetProvinceId, troops, type) {
    const world = state.world;
    const fp = world.byId.get(fromProvinceId), tp = world.byId.get(targetProvinceId);
    const c = state.countries[countryId];
    if (!fp || !tp || !c) return { ok: false, msg: '无效目标' };
    if (fp.owner !== countryId) return { ok: false, msg: '只能指挥本国地块' };
    const adjacent = fp.neighbors.includes(targetProvinceId) || (fp.seaNeighbors || []).includes(targetProvinceId);
    if (!adjacent) return { ok: false, msg: '地块模式只能指挥相邻地块' };
    troops = Math.max(100, Math.min(fp.troops, Math.round(troops)));
    if (troops <= 0) return { ok: false, msg: '出兵数量不足' };
    const cost = type === 'attack' ? G.AP_COST.attack : G.AP_COST.move;
    G.removeBlockOrderForSource(state, countryId, fromProvinceId);
    if (c.ap < cost) return { ok: false, msg: `行动点不足（需要 ${cost}）` };
    c.ap -= cost;
    const order = {
      id: G.nextOrderId(state), mode: 'block', type, countryId,
      fromProvinceId, targetProvinceId, troops, cost: { ap: cost },
      label: `${type === 'attack' ? '进攻' : '移动'} ${fp.name}→${tp.name} (${SW.formatTroops(troops)})`
    };
    state.orders.push(order);
    return { ok: true, order };
  };

  /* ---------- 城市/乡村地块级移动与进攻 ---------- */
  G.getReachableTile = function (state, fromTileId) {
    const res = { ok: false, reachable: {}, msg: '', fromTileId };
    const world = state.world;
    const countryId = G.activeCountryId(state);
    const tile = world.tileById.get(fromTileId);
    if (!tile) { res.msg = '未选择地块'; return res; }
    const p = world.byId.get(tile.provinceId);
    if (!p || p.owner !== countryId) { res.msg = '只能指挥本国地块上的兵力'; return res; }
    if (!(tile.troops > 0)) { res.msg = '这个地块没有驻军，先去征兵或从别的地块调兵'; return res; }
    for (const nb of (tile.neighbors || [])) {
      const nt = world.tileById.get(nb.id);
      if (!nt) continue;
      const np = world.byId.get(nt.provinceId);
      if (!np) continue;
      if (nb.kind === 'sea') res.reachable[nb.id] = np.owner === countryId ? 'sea' : 'attack';
      else res.reachable[nb.id] = np.owner === countryId ? 'move' : 'attack';
    }
    res.ok = true;
    return res;
  };

  G.removeTileOrderForSource = function (state, countryId, fromTileId) {
    for (let i = state.orders.length - 1; i >= 0; i--) {
      const o = state.orders[i];
      if (o.mode === 'block' && o.countryId === countryId && (o.type === 'tileMove' || o.type === 'tileAttack') && o.fromTileId === fromTileId) {
        G.refundOrder(state, o);
        state.orders.splice(i, 1);
      }
    }
  };

  G.orderTileMove = function (state, countryId, fromTileId, toTileId, troops) {
    const world = state.world;
    const ft = world.tileById.get(fromTileId), tt = world.tileById.get(toTileId);
    const c = state.countries[countryId];
    if (!ft || !tt || !c) return { ok: false, msg: '无效地块' };
    const fp = world.byId.get(ft.provinceId), tp = world.byId.get(tt.provinceId);
    if (!fp || fp.owner !== countryId) return { ok: false, msg: '只能指挥本国地块' };
    if (!tp || tp.owner !== countryId) return { ok: false, msg: '调动目标必须是本国地块；敌方地块请使用进攻' };
    const link = (ft.neighbors || []).find(x => x.id === tt.id);
    if (!link) return { ok: false, msg: '只能调动到相邻的城市/乡村地块' };
    if (!(ft.troops > 0)) return { ok: false, msg: '该地块没有可调动的兵力' };
    troops = Math.max(1, Math.min(ft.troops, Math.round(troops)));
    if (troops <= 0) return { ok: false, msg: '出兵数量不足' };
    const cost = link.kind === 'sea' ? 6 : G.AP_COST.tileMove;
    G.removeTileOrderForSource(state, countryId, fromTileId);
    if (c.ap < cost) return { ok: false, msg: `行动点不足（需要 ${cost}）` };
    c.ap -= cost;
    const order = {
      id: G.nextOrderId(state), mode: 'block', type: 'tileMove', countryId,
      fromTileId, toTileId, fromProvinceId: fp.id, targetProvinceId: tp.id, troops,
      cost: { ap: cost },
      label: `地块调动 ${ft.name}→${tt.name} (${SW.formatTroops(troops)})`
    };
    state.orders.push(order);
    return { ok: true, order };
  };

  G.orderTileAttack = function (state, countryId, fromTileId, toTileId, troops) {
    const world = state.world;
    const ft = world.tileById.get(fromTileId), tt = world.tileById.get(toTileId);
    const c = state.countries[countryId];
    if (!ft || !tt || !c) return { ok: false, msg: '无效地块' };
    const fp = world.byId.get(ft.provinceId), tp = world.byId.get(tt.provinceId);
    if (!fp || fp.owner !== countryId) return { ok: false, msg: '只能从本国地块出兵' };
    if (!tp || tp.owner === countryId) return { ok: false, msg: '目标是本国地块，请使用调动' };
    const link = (ft.neighbors || []).find(x => x.id === tt.id);
    if (!link) return { ok: false, msg: '只能进攻相邻的城市/乡村地块' };
    if (!(ft.troops > 0)) return { ok: false, msg: '该地块没有可调动的兵力' };
    troops = Math.max(1, Math.min(ft.troops, Math.round(troops)));
    if (troops <= 0) return { ok: false, msg: '出兵数量不足' };
    const cost = link.kind === 'sea' ? 14 : G.AP_COST.tileAttack;
    G.removeTileOrderForSource(state, countryId, fromTileId);
    if (c.ap < cost) return { ok: false, msg: `行动点不足（需要 ${cost}）` };
    c.ap -= cost;
    const order = {
      id: G.nextOrderId(state), mode: 'block', type: 'tileAttack', countryId,
      fromTileId, toTileId, fromProvinceId: fp.id, targetProvinceId: tp.id, troops,
      sea: link.kind === 'sea',
      cost: { ap: cost },
      label: `地块进攻 ${ft.name}→${tt.name} (${SW.formatTroops(troops)})`
    };
    state.orders.push(order);
    return { ok: true, order };
  };

  /* ---------- 征兵 ---------- */
  G.recruitDetailCost = function (state, countryId, provinceId, squads) {
    const p = state.world.byId.get(provinceId);
    const base = U.compositionCost(squads);
    const disc = Math.max(0.5, 1 - 0.08 * ((p && p.buildings.barracks) || 0));
    return { cost: Math.round(base.cost * disc), men: base.men, ap: G.AP_COST.recruit };
  };

  G.orderRecruitDetail = function (state, countryId, provinceId, squads, templateName) {
    const check = G.canRecruit(state, countryId, provinceId);
    if (!check.ok) return check;
    const p = state.world.byId.get(provinceId);
    const c = state.countries[countryId];
    const sq = U.normalizeTemplate(squads);
    const costInfo = G.recruitDetailCost(state, countryId, provinceId, sq);
    if (p.population < costInfo.men * 12 + 20000) return { ok: false, msg: '该省人口不足，无法征召' };
    const payRes = pay(state, countryId, costInfo.ap, costInfo.cost);
    if (!payRes.ok) return payRes;
    const order = {
      id: G.nextOrderId(state), mode: 'detail', type: 'recruit', countryId, provinceId,
      squads: sq, templateName: templateName || '定制师',
      men: costInfo.men, popCost: costInfo.men,
      cost: { ap: costInfo.ap, money: costInfo.cost },
      label: `征召 ${templateName || '定制师'} @ ${p.name}（${costInfo.men} 人）`
    };
    state.orders.push(order);
    return { ok: true, order, cost: costInfo.cost };
  };

  G.recruitBlockCost = function (state, countryId, provinceId, troops) {
    const p = state.world.byId.get(provinceId);
    const disc = Math.max(0.5, 1 - 0.08 * ((p && p.buildings.barracks) || 0));
    return { cost: Math.round(troops * 0.5 * disc), ap: G.AP_COST.recruit };
  };

  G.orderRecruitBlock = function (state, countryId, provinceId, troops) {
    const check = G.canRecruit(state, countryId, provinceId);
    if (!check.ok) return check;
    const p = state.world.byId.get(provinceId);
    troops = Math.max(500, Math.round(troops / 100) * 100);
    if (p.population < troops * 2 + 20000) return { ok: false, msg: '该省人口不足以征召这么多兵' };
    const ci = G.recruitBlockCost(state, countryId, provinceId, troops);
    const payRes = pay(state, countryId, ci.ap, ci.cost);
    if (!payRes.ok) return payRes;
    const order = {
      id: G.nextOrderId(state), mode: 'block', type: 'recruit', countryId, provinceId,
      troops, popCost: troops,
      cost: { ap: ci.ap, money: ci.cost },
      label: `征兵 ${SW.formatTroops(troops)} @ ${p.name}（${SW.formatTroops(troops)}）`
    };
    state.orders.push(order);
    return { ok: true, order, cost: ci.cost };
  };

  /* ---------- 建筑 ---------- */
  G.buildCost = function (state, countryId, provinceId, buildingId) {
    const def = SW.BUILDINGS[buildingId];
    const p = state.world.byId.get(provinceId);
    if (!def || !p) return null;
    const lv = (p.buildings[buildingId] || 0);
    const mods = cmods(countryId);
    const cost = Math.round(def.cost * (1 + 0.35 * lv) * (mods.buildCost || 1));
    return { cost, ap: def.ap, turns: def.turns, lv, max: def.max };
  };

  G.build = function (state, countryId, provinceId, buildingId) {
    const c = state.countries[countryId];
    const p = state.world.byId.get(provinceId);
    const def = SW.BUILDINGS[buildingId];
    if (!c || !p || !def) return { ok: false, msg: '无效建筑或省份' };
    if (p.owner !== countryId) return { ok: false, msg: '只能在本国省份施工' };
    const bc = G.buildCost(state, countryId, provinceId, buildingId);
    if (bc.lv >= bc.max) return { ok: false, msg: `${def.name}已达上限` };
    const queued = (p.construction || []).filter(x => x.type === buildingId).length;
    if (bc.lv + queued >= bc.max) return { ok: false, msg: `${def.name}正在施工（最多 ${def.max} 级）` };
    const payRes = pay(state, countryId, bc.ap, bc.cost);
    if (!payRes.ok) return payRes;
    p.construction = p.construction || [];
    p.construction.push({ id: 'c' + (state.nextId++), type: buildingId, turnsLeft: bc.turns, totalTurns: bc.turns, owner: countryId });
    return { ok: true, cost: bc.cost, turns: bc.turns, msg: `${p.name} 开始修建${def.name}（${bc.turns} 回合）` };
  };

  G.railCost = function () { return { cost: 320, ap: 6, turns: 2 }; };

  /* ---------- 通讯升级 ---------- */
  G.commCost = function (state, countryId) {
    const c = state.countries[countryId];
    return 650 + 500 * ((c.commLevel || 1) - 1);
  };

  G.upgradeComm = function (state, countryId) {
    const c = state.countries[countryId];
    if (!c) return { ok: false, msg: '无效国家' };
    if (c.commLevel >= 5) return { ok: false, msg: '通讯水平已达最高级' };
    const money = G.commCost(state, countryId);
    const p = pay(state, countryId, G.AP_COST.comm, money);
    if (!p.ok) return p;
    c.commLevel++;
    c.maxAP += 20;
    c.ap = Math.min(c.maxAP, c.ap + 20);
    S.recalcCountry(state, countryId);
    return { ok: true, msg: `通讯升级至 ${c.commLevel} 级，每回合行动点上限提升至 ${c.maxAP}` };
  };

  /* ---------- 同化命令 ---------- */
  G.assimilateOrder = function (state, countryId, provinceIds) {
    const c = state.countries[countryId];
    if (!c) return { ok: false, msg: '无效国家' };
    const valid = [];
    for (const pid of provinceIds) {
      const p = state.world.byId.get(pid);
      if (!p) continue;
      if (p.owner !== countryId) continue;
      if (p.coreOwner === countryId && p.assimilation >= 100) continue;
      if (p.assimilation >= 100) continue;
      valid.push(pid);
    }
    if (!valid.length) return { ok: false, msg: '没有可同化的省份' };
    const cost = Math.max(G.AP_COST.assimilateMin, G.AP_COST.assimilatePer * valid.length);
    const payRes = pay(state, countryId, cost, 0);
    if (!payRes.ok) return payRes;
    const order = {
      id: G.nextOrderId(state), mode: 'any', type: 'assimilate', countryId,
      provinceIds: valid, cost: { ap: cost },
      label: `同化 ${valid.length} 个省份`
    };
    state.orders.push(order);
    return { ok: true, order };
  };

  /* ---------- 外交 ---------- */
  G.countryPower = function (state, countryId) {
    const c = state.countries[countryId];
    if (!c) return 0;
    let p = 0;
    if (state.mode === 'detail') {
      for (const d of state.divisions) if (d.countryId === countryId) p += d.power;
    } else {
      for (const prov of state.world.provinces) if (prov.owner === countryId) p += (prov.troops || 0) * (0.45 + 0.55 * (c.armament || 40) / 100) / 100;
    }
    return p;
  };

  G.declareWarAction = function (state, countryId, targetId) {
    if (!isMajor(targetId) || countryId === targetId) return { ok: false, msg: '无法对其宣战' };
    if (S.atWar(state, countryId, targetId)) return { ok: false, msg: '已经处于战争状态' };
    const p = pay(state, countryId, G.AP_COST.war, 0);
    if (!p.ok) return p;
    S.setWar(state, countryId, targetId);
    const ca = state.countries[countryId], cb = state.countries[targetId];
    ca.relations[targetId] = -60; cb.relations[countryId] = -60;
    const text = `${metaOf(countryId).name} 向 ${metaOf(targetId).name} 宣战！`;
    G.pendingEvent(state, countryId, 'diplomacy', text, true);
    G.pendingEvent(state, targetId, 'diplomacy', text, true);
    return { ok: true, msg: text };
  };

  function applyPeaceReparations(state, a, b) {
    const pa = G.countryPower(state, a), pb = G.countryPower(state, b);
    let payer = null, receiver = null;
    if (pa > pb * 1.15) { payer = b; receiver = a; }
    else if (pb > pa * 1.15) { payer = a; receiver = b; }
    if (!payer) return '';
    const pc = state.countries[payer], rc = state.countries[receiver];
    if (!pc || !rc) return '';
    const amt = Math.round(Math.min((pc.treasury || 0) * 0.2, 3000));
    if (amt < 50) return '';
    pc.treasury -= amt;
    rc.treasury += amt;
    changeSupport(state, payer, -2);
    return `，${metaOf(payer).name} 向 ${metaOf(receiver).name} 支付战败赔款 ${amt} 银元`;
  }

  G.makePeaceAction = function (state, countryId, targetId) {
    if (!S.atWar(state, countryId, targetId)) return { ok: false, msg: '并未处于战争状态' };
    const c = state.countries[countryId];
    const myP = G.countryPower(state, countryId), theirP = G.countryPower(state, targetId);
    if (state.humanCountries.includes(targetId)) {
      // 双人同机：双方本回合都提出停战才生效
      if (c.peaceOffers && c.peaceOffers[targetId] === state.turn) {
        return { ok: false, msg: '已向对方提出停战，等待对方在本回合也提出' };
      }
      const p = pay(state, countryId, G.AP_COST.peace, 0);
      if (!p.ok) return p;
      c.peaceOffers = c.peaceOffers || {};
      c.peaceOffers[targetId] = state.turn;
      const other = state.countries[targetId];
      other.peaceOffers = other.peaceOffers || {};
      if (other.peaceOffers[countryId] === state.turn) {
        S.setPeace(state, countryId, targetId);
        const repText = applyPeaceReparations(state, countryId, targetId);
        const text = `${metaOf(countryId).name} 与 ${metaOf(targetId).name} 达成停战${repText}。`;
        G.pendingEvent(state, countryId, 'diplomacy', text, true);
        G.pendingEvent(state, targetId, 'diplomacy', text, true);
        return { ok: true, msg: text };
      }
      return { ok: true, msg: `已向 ${metaOf(targetId).name} 提出停战，需对方在本回合确认。` };
    }
    // AI：实力不占绝对优势即可能接受
    const p = pay(state, countryId, G.AP_COST.peace, 0);
    if (!p.ok) return p;
    const acceptChance = (myP >= theirP * 0.75 ? 0.85 : 0.3);
    if (state.rng.chance(acceptChance)) {
      S.setPeace(state, countryId, targetId);
      const repText = applyPeaceReparations(state, countryId, targetId);
      const text = `${metaOf(countryId).name} 与 ${metaOf(targetId).name} 停战议和${repText}。`;
      G.pendingEvent(state, countryId, 'diplomacy', text, true);
      G.pendingEvent(state, targetId, 'diplomacy', text, true);
      return { ok: true, msg: text };
    }
    // 被拒绝退还行动点
    c.ap = Math.min(c.maxAP, c.ap + G.AP_COST.peace);
    return { ok: false, msg: `${metaOf(targetId).name} 拒绝了停战提议。` };
  };

  /* ---------- 部队编制即时操作 ---------- */
  G.mergeDivisions = function (state, countryId, targetId, sourceId) {
    const c = state.countries[countryId];
    const t = U.getDivision(state, targetId), s = U.getDivision(state, sourceId);
    if (!c || !t || !s || t.countryId !== countryId || s.countryId !== countryId) return { ok: false, msg: '无效部队' };
    if (t.provinceId !== s.provinceId) return { ok: false, msg: '只能合并同一省份内的师' };
    const p = pay(state, countryId, G.AP_COST.merge, 0);
    if (!p.ok) return p;
    G.removeOrdersForDivisions(state, countryId, [sourceId]);
    const ok = U.mergeDivisions(state, targetId, sourceId);
    if (!ok) { c.ap = Math.min(c.maxAP, c.ap + G.AP_COST.merge); return { ok: false, msg: '合并失败' }; }
    delete t._layout;
    S.recalcCountry(state, countryId);
    return { ok: true, msg: `${s.name} 并入 ${t.name}` };
  };

  G.dissolveDivision = function (state, countryId, divId) {
    const c = state.countries[countryId];
    const d = U.getDivision(state, divId);
    if (!c || !d || d.countryId !== countryId) return { ok: false, msg: '无效部队' };
    const p = pay(state, countryId, G.AP_COST.dissolve, 0);
    if (!p.ok) return p;
    G.removeOrdersForDivisions(state, countryId, [divId]);
    const men = U.dissolveDivision(state, divId);
    S.recalcCountry(state, countryId);
    return { ok: true, msg: `${d.name} 已解散（${men} 人复员）` };
  };

  // 调整编制后保存
  G.finishAdjust = function (state, divId) {
    const div = U.getDivision(state, divId);
    if (!div) return;
    U.pruneDivision(div);
    delete div._layout;
    if (div.men <= 0) {
      state.divisions = state.divisions.filter(d => d !== div);
      U.reindexProvinceDivisions(state, div.provinceId);
    } else {
      S.recalcCountry(state, div.countryId);
    }
  };

  G.nextDivisionName = function (state, countryId) {
    const c = state.countries[countryId];
    const no = c.nextDivisionNo || 1;
    c.nextDivisionNo = no + 1;
    return `第${no}师`;
  };

  /* ---------- 撤销全部命令 ---------- */
  G.clearOrdersForCountry = function (state, countryId) {
    for (let i = state.orders.length - 1; i >= 0; i--) {
      const o = state.orders[i];
      if (o.countryId === countryId) {
        G.refundOrder(state, o);
        state.orders.splice(i, 1);
      }
    }
  };

  /* ============================================================
   *  回合推演
   * ============================================================ */

  function shouldRetreat(setting, enemyPower, ownPower, rng) {
    setting = setting === undefined ? 35 : setting;
    if (setting <= 0) return false;
    if (setting >= 100) return true;
    const ratio = enemyPower / Math.max(1, ownPower);
    const base = clamp(0.12 + 0.55 * (ratio - 0.45), 0.05, 0.95);
    const p = clamp(base * (0.55 + 0.45 * setting / 100) + (setting / 100) * 0.16, 0.02, 0.98);
    return rng.chance(p);
  }
  G.shouldRetreat = shouldRetreat;

  function isSeaEdge(state, aId, bId) {
    const a = state.world.byId.get(aId), b = state.world.byId.get(bId);
    if (!a || !b) return false;
    return (a.seaNeighbors || []).includes(bId) || (b.seaNeighbors || []).includes(aId);
  }

  function killSoldiers(state, divs, rate, rng, opts) {
    opts = opts || {};
    let killed = 0;
    for (const div of divs) {
      for (const squad of U.squadsOf(div)) {
        const remain = [];
        for (const so of squad.soldiers) {
          const vuln = so.type === 'tank' ? 0.55 : so.type === 'artillery' ? 1.1 : so.type === 'aa' ? 1.0 : 1.0;
          let p = clamp(rate * vuln * rng.range(0.65, 1.35), 0, 0.95);
          if (opts.hospital) p *= 0.92;
          if (rng.chance(p)) { killed++; } else remain.push(so);
        }
        squad.soldiers = remain;
      }
      U.pruneDivision(div);
      delete div._layout;
    }
    return killed;
  }

  function removeDeadDivisions(state, divs) {
    const dead = new Set(divs.filter(d => !d.men).map(d => d.id));
    if (dead.size) state.divisions = state.divisions.filter(d => !dead.has(d.id));
  }

  function captureProvince(state, p, newOwner, addEv, opts) {
    opts = opts || {};
    const oldOwner = p.owner;
    if (oldOwner === newOwner) return;
    const world = state.world;
    const wasCapital = p.capital && isMajor(oldOwner);
    const oldMeta = metaOf(oldOwner), newMeta = metaOf(newOwner);
    p.owner = newOwner;
    if (newOwner === 'rebel') {
      p.coreOwner = 'rebel';
      p.assimilation = 100;
    } else if (newOwner === p.coreOwner) {
      p.assimilation = 100; // 收复故土
    } else if (!isMajor(oldOwner)) {
      p.coreOwner = newOwner;
      p.assimilation = 100; // 占领无主/民变之地，直接纳入版图
    } else {
      p.assimilation = 0; // 新占领地，未同化
    }
    p.battle = 1;
    state.stats.occupations++;
    state.highlights = state.highlights || [];
    state.highlights.push(p.id);

    if (isMajor(oldOwner)) {
      changeSupport(state, oldOwner, wasCapital ? -8 : -3);
      const oc = state.countries[oldOwner];
      if (oc && !oc.eliminated) {
        const remains = world.provinces.some(x => x.owner === oldOwner);
        if (!remains) {
          oc.eliminated = true;
          // 战败赔款：亡国后剩余国库作为赔款由战胜国接收
          let spoilText = '';
          if (isMajor(newOwner) && oc.treasury > 0) {
            const spoil = Math.round(oc.treasury * 0.6);
            oc.treasury -= spoil;
            state.countries[newOwner].treasury += spoil;
            spoilText = `，${newMeta.name} 获得战败赔款 ${spoil} 银元`;
          }
          addEv(oldOwner, 'capture', `${oldMeta.name} 最后一块领土 ${p.name} 失陷，国家灭亡！`, true);
          addEv(newOwner, 'capture', `${oldMeta.name} 灭亡${spoilText}。`, true);
        }
      }
    }
    if (isMajor(newOwner)) changeSupport(state, newOwner, 2);
    const text = opts.text || `${newMeta.name} 占领了 ${p.name}${wasCapital ? '（敌方首都！）' : ''}`;
    addEv(newOwner, 'capture', text, true);
    if (isMajor(oldOwner)) {
      addEv(oldOwner, 'capture', `${p.name} 被 ${newMeta.name} 占领${wasCapital ? '（首都失陷）' : ''}`, true);
    }
    // 清理该省施工队列归属（仍继续施工）
    return { oldOwner, wasCapital };
  }

  function changeSupport(state, countryId, delta) {
    const c = state.countries[countryId];
    if (!c) return;
    c.support = clamp((c.support || 0) + delta, 0, 100);
  }

  function retreatDivisionsToSafe(state, divs, fromProvince, rng, addEv) {
    const countryId = divs[0] ? divs[0].countryId : null;
    if (!countryId) return;
    const world = state.world;
    const own = world.provinces.filter(q => q.owner === countryId && q.id !== fromProvince.id);
    for (const div of divs) {
      if (!div.men) continue;
      let dest = null;
      const adjOwn = fromProvince.neighbors.concat(fromProvince.seaNeighbors || []).map(id => world.byId.get(id)).filter(q => q && q.owner === countryId && q.id !== fromProvince.id);
      if (adjOwn.length) dest = rng.pick(adjOwn);
      else if (own.length) {
        // 找最近的己方省份
        let bd = Infinity;
        for (const q of own) {
          const d = Math.hypot(q.cx - fromProvince.cx, q.cy - fromProvince.cy);
          if (d < bd) { bd = d; dest = q; }
        }
      }
      if (dest) {
        if (isSeaEdge(state, fromProvince.id, dest.id)) {
          const lost = killSoldiers(state, [div], 0.03, rng);
          if (lost) addEv(countryId, 'battle', `${div.name} 跨海撤退，途中非战斗减员 ${lost} 人`, false);
        }
        if (div.men > 0) div.provinceId = dest.id;
      } else {
        // 无路可退，部队溃散
        div.men = 0;
        div.regiments = [];
        addEv(countryId, 'battle', `${div.name} 无路可退，全军溃散`, true);
      }
    }
    removeDeadDivisions(state, divs);
  }

  function resolveDetailBattle(state, p, attackerId, defenderId, addEv, rng, casualties, highlights) {
    const world = state.world;
    const atkDivs = U.divisionsInProvince(state, p.id, attackerId);
    const defDivs = U.divisionsInProvince(state, p.id, defenderId);
    const defenderOwnsProv = p.owner === defenderId;
    if (!atkDivs.length) return;

    // 没有守军：直接占领（仅当防守方就是该省所有者）
    if (!defDivs.length) {
      if (!defenderOwnsProv || p.owner === attackerId) return;
      if (isMajor(defenderId) && defenderId !== attackerId && !S.atWar(state, attackerId, defenderId)) {
        S.setWar(state, attackerId, defenderId);
        addEv(attackerId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
        addEv(defenderId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
      }
      captureProvince(state, p, attackerId, addEv);
      return;
    }

    state.stats.battles++;
    highlights.push(p.id);
    p.battle = 1;
    if (isMajor(defenderId) && defenderId !== attackerId && !S.atWar(state, attackerId, defenderId)) {
      S.setWar(state, attackerId, defenderId);
      addEv(attackerId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
      addEv(defenderId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
    }

    const atkC = state.countries[attackerId], defC = state.countries[defenderId];
    const atkMods = cmods(attackerId), defMods = cmods(defenderId);
    const terrain = SW.TERRAIN[p.terrain] || SW.TERRAIN.plain;
    const b = p.buildings || {};
    const defMult = 1.15 + terrain.defense + (b.fort || 0) * 0.25 + (b.line || 0) * 0.12 + (defMods.defense || 0) + (b.camp || 0) * 0.10;
    const atkMult = 1 + (atkMods.attack || 0);
    const supportMult = (c) => 0.88 + ((c ? c.support : 50) / 100) * 0.24; // 0.88 ~ 1.12

    const sumPower = (divs) => divs.reduce((s, d) => s + (d.men > 0 ? d.power : 0), 0);
    let atkPow0 = sumPower(atkDivs) * atkMult * supportMult(atkC) * rng.range(0.88, 1.12);
    let defPow0 = sumPower(defDivs) * defMult * supportMult(defC) * rng.range(0.88, 1.12);
    if (atkPow0 <= 0) return;

    const hospitalAtk = (p.buildings.hospital || 0) > 0;
    const atkRate = clamp(0.05 + 0.20 * (defPow0 / Math.max(1, atkPow0)), 0.03, 0.65);
    const defRate = clamp(0.06 + 0.24 * (atkPow0 / Math.max(1, defPow0)), 0.03, 0.75);

    const atkDead = killSoldiers(state, atkDivs, atkRate, rng, { hospital: atkC && (atkC.healthBonus) ? true : false });
    const defDead = killSoldiers(state, defDivs, defRate, rng, { hospital: hospitalAtk });
    removeDeadDivisions(state, atkDivs);
    removeDeadDivisions(state, defDivs);
    casualties[attackerId] = (casualties[attackerId] || 0) + atkDead;
    casualties[defenderId] = (casualties[defenderId] || 0) + defDead;
    if (atkC) atkC.totalCasualties += atkDead;
    if (defC) defC.totalCasualties += defDead;
    p.population = Math.max(3000, p.population - defDead);
    const atkProvince = null;

    // 战后战力
    const atkLeft = atkDivs.filter(d => d.men > 0 && state.divisions.includes(d));
    const defLeft = defDivs.filter(d => d.men > 0 && state.divisions.includes(d));
    const atkPow = sumPower(atkLeft) * atkMult * rng.range(0.9, 1.1);
    const defPow = sumPower(defLeft) * defMult * rng.range(0.9, 1.1);

    let defRetreats = false, atkRetreats = false;
    if (defLeft.length > 0 && atkLeft.length > 0) {
      defRetreats = shouldRetreat(defC ? defC.retreatSetting : 35, atkPow, defPow, rng);
      if (!defRetreats) {
        atkRetreats = shouldRetreat(atkC ? atkC.retreatSetting : 35, defPow, atkPow, rng) && defPow > atkPow * 0.9;
      }
    }

    const atkName = metaOf(attackerId).name, defName = metaOf(defenderId).name;
    if (defLeft.length === 0 || defRetreats) {
      // 守军撤退或覆灭
      if (defLeft.length && defRetreats) {
        retreatDivisionsToSafe(state, defLeft, p, rng, addEv);
        addEv(defenderId, 'battle', `${p.name} 守军撤退（撤退概率设置 ${defC ? defC.retreatSetting : 35}%），${atkName} 发起进攻`, true);
      }
      if (atkLeft.length > 0) {
        const captured = defenderOwnsProv && p.owner !== attackerId;
        if (captured) captureProvince(state, p, attackerId, addEv);
        else { p.battle = 1; }
        if (captured) {
          addEv(attackerId, 'battle', `【${p.name}战役】${atkName} 击溃 ${defName} 守军，伤亡 ${atkDead} 人（敌 ${defDead} 人），占领 ${p.name}。`, true);
          addEv(defenderId, 'battle', `【${p.name}战役】守军失利，伤亡 ${defDead} 人（敌 ${atkDead} 人），${p.name} 被 ${atkName} 占领。`, true);
        } else {
          addEv(attackerId, 'battle', `【${p.name}战役】${atkName} 击溃入侵的 ${defName} 部队，伤亡 ${atkDead} 人（敌 ${defDead} 人），收复省内失地。`, true);
          addEv(defenderId, 'battle', `【${p.name}战役】${defName} 伤亡 ${defDead} 人（敌 ${atkDead} 人），被逐出 ${p.name}。`, true);
        }
        changeSupport(state, attackerId, 1);
        if (isMajor(defenderId)) changeSupport(state, defenderId, -2);
      } else {
        // 双方同归于尽 / 守军撤退但攻方全灭
        if (p.owner === defenderId && !defLeft.length) { /* 保持守方归属，守军全灭 */ }
        addEv(attackerId, 'battle', `【${p.name}战役】${atkName} 伤亡惨重（${atkDead} 人），无力占领。`, true);
        addEv(defenderId, 'battle', `【${p.name}战役】守军拼死抵抗，${defName} 伤亡 ${defDead} 人，${atkName} 伤亡 ${atkDead} 人。`, true);
      }
    } else if (atkLeft.length === 0 || atkRetreats) {
      if (atkLeft.length) {
        retreatDivisionsToSafe(state, atkLeft, p, rng, addEv);
      }
      addEv(attackerId, 'battle', `【${p.name}战役】${atkName} 进攻受挫，伤亡 ${atkDead} 人（敌 ${defDead} 人），被迫后撤。`, true);
      addEv(defenderId, 'battle', `【${p.name}战役】击退 ${atkName} 进攻，${defName} 伤亡 ${defDead} 人（敌 ${atkDead} 人）。`, true);
      if (isMajor(defenderId)) changeSupport(state, defenderId, 1);
    } else {
      // 僵持：双方仍在省内对峙
      addEv(attackerId, 'battle', `【${p.name}战役】${atkName} 与 ${defName} 在 ${p.name} 形成对峙，双方伤亡 ${atkDead} / ${defDead} 人。`, true);
      addEv(defenderId, 'battle', `【${p.name}战役】${atkName} 进攻未退，双方在 ${p.name} 对峙，伤亡 ${defDead} / ${atkDead} 人。`, true);
    }
  }

  function resolveBlockAssault(state, assault, addEv, rng, casualties, highlights, fx) {
    const world = state.world;
    const tp = world.byId.get(assault.targetProvinceId);
    const fp = world.byId.get(assault.fromProvinceId);
    const attackerId = assault.attacker;
    if (!tp || !fp) return;
    let troops = assault.troops;
    if (troops <= 0) return;
    // 若目标已被同一方或其他方改变
    if (tp.owner === attackerId) {
      tp.troops = (tp.troops || 0) + troops;
      return;
    }
    const defenderId = tp.owner;
    if (isMajor(defenderId) && defenderId !== attackerId && !S.atWar(state, attackerId, defenderId)) {
      S.setWar(state, attackerId, defenderId);
      addEv(attackerId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
      addEv(defenderId, 'diplomacy', `${metaOf(attackerId).name} 向 ${metaOf(defenderId).name} 开战！`, true);
    }
    const atkC = state.countries[attackerId], defC = state.countries[defenderId];
    const defTroops = Math.max(0, tp.troops || 0);
    const terrain = SW.TERRAIN[tp.terrain] || SW.TERRAIN.plain;
    const b = tp.buildings || {};
    const defMods = cmods(defenderId), atkMods = cmods(attackerId);
    const defMult = 1.12 + terrain.defense + (b.fort || 0) * 0.25 + (b.line || 0) * 0.12 + (defMods.defense || 0) + (b.camp || 0) * 0.08;
    const atkMult = 1 + (atkMods.attack || 0);
    const atkArm = (atkC ? atkC.armament : 45) / 100;
    const defArm = defC ? (defC.armament / 100) : 0.4;
    const atkFactor = 0.45 + 0.55 * atkArm;
    const defFactor = 0.45 + 0.55 * defArm;

    if (defTroops <= 0) {
      captureProvince(state, tp, attackerId, addEv);
      tp.troops = troops;
      addEv(attackerId, 'battle', `${metaOf(attackerId).name} 兵不血刃进驻 ${tp.name}（${SW.formatTroops(troops)}）。`, false);
      if (fx) fx.push({ kind: 'capture', provId: tp.id, provName: tp.name, fromId: fp.id, attacker: attackerId, defender: defenderId, atkTroops: troops, defTroops: 0, atkLoss: 0, defLoss: 0, outcome: 'captured' });
      return;
    }
    state.stats.battles++;
    highlights.push(tp.id);
    tp.battle = 1;

    const atkPower = troops * atkFactor * atkMult * rng.range(0.88, 1.12);
    const defPower = defTroops * defFactor * defMult * rng.range(0.88, 1.12);
    const hosp = (b.hospital || 0) > 0;
    // 伤亡按敌方火力比例计算：单回合损失不超过本方的 60%，小股守军也有机会撤退
    const LANCH = 0.28;
    let atkLoss = Math.min(Math.round(troops * 0.6), Math.round(defPower * LANCH * rng.range(0.85, 1.15)));
    let defLoss = Math.min(Math.round(defTroops * 0.6), Math.round(atkPower * LANCH * rng.range(0.85, 1.15)));
    if (hosp) defLoss = Math.round(defLoss * 0.92);
    atkLoss = Math.min(atkLoss, troops);
    defLoss = Math.min(defLoss, defTroops);
    let atkRem = troops - atkLoss;
    let defRem = defTroops - defLoss;
    casualties[attackerId] = (casualties[attackerId] || 0) + atkLoss;
    casualties[defenderId] = (casualties[defenderId] || 0) + defLoss;
    if (atkC) atkC.totalCasualties += atkLoss;
    if (defC) defC.totalCasualties += defLoss;
    if (atkC) atkC.totalKills += defLoss;
    if (defC) defC.totalKills += atkLoss;
    tp.population = Math.max(3000, tp.population - defLoss);

    const atkRatio = atkRem * atkFactor * atkMult;
    const defRatio = defRem * defFactor * defMult;
    let defRetreat = false, atkRetreat = false;
    const defSet = defC ? defC.retreatSetting : 35;
    const atkSet = atkC ? atkC.retreatSetting : 35;
    if (defRem > 0 && atkRem > 0) {
      defRetreat = shouldRetreat(defSet, atkRatio, defRatio, rng);
      if (!defRetreat) atkRetreat = shouldRetreat(atkSet, defRatio, atkRatio, rng) && defRatio > atkRatio * 0.9;
    }

    const atkName = forceName(attackerId), defName = forceName(defenderId);
    let outcome = 'stalemate';
    if (defRem <= 0 || defRetreat) {
      // 守军撤退：随机撤到本国其他地块
      let retreated = defRem;
      if (defRem > 0) {
        const ownOthers = world.provinces.filter(q => q.owner === defenderId && q.id !== tp.id);
        if (ownOthers.length && isMajor(defenderId)) {
          const dest = rng.pick(ownOthers);
          dest.troops = (dest.troops || 0) + defRem;
          addEv(defenderId, 'battle', `${defName} 从 ${tp.name} 撤退 ${SW.formatTroops(defRem)}，随机撤往 ${dest.name}。`, true);
        } else {
          retreated = 0;
          addEv(defenderId, 'battle', `${defName} 在 ${tp.name} 无路可退，残部溃散。`, true);
        }
      }
      if (atkRem > 0) {
        const before = tp.owner;
        if (before !== attackerId) captureProvince(state, tp, attackerId, addEv);
        tp.troops = atkRem;
        addEv(attackerId, 'battle', `【${tp.name}战役】${atkName} 以 ${SW.formatTroops(troops)} 进攻，伤亡 ${SW.formatTroops(atkLoss)}，击溃守军，占领 ${tp.name}（余 ${SW.formatTroops(atkRem)}）。`, true);
        addEv(defenderId, 'battle', `【${tp.name}战役】守军伤亡 ${SW.formatTroops(defLoss)}，${tp.name} 被 ${atkName} 占领。`, true);
        if (isMajor(attackerId)) changeSupport(state, attackerId, 1);
        if (isMajor(defenderId)) changeSupport(state, defenderId, -2);
        outcome = 'captured';
      } else {
        tp.troops = 0;
        addEv(attackerId, 'battle', `【${tp.name}战役】${atkName} 伤亡 ${SW.formatTroops(atkLoss)}，无力占领 ${tp.name}。`, true);
        addEv(defenderId, 'battle', `【${tp.name}战役】守军伤亡 ${SW.formatTroops(defLoss)}，但 ${atkName} 亦损失殆尽。`, true);
        outcome = 'wiped';
      }
    } else if (atkRem <= 0 || atkRetreat) {
      // 攻方撤退回出发地块
      const back = (fp && fp.owner === attackerId) ? fp : (world.provinces.find(q => q.owner === attackerId) || fp);
      const srcT = assault.fromTileId ? world.tileById.get(assault.fromTileId) : null;
      if (atkRem > 0) {
        if (srcT && fp && fp.owner === attackerId) srcT.troops = (srcT.troops || 0) + atkRem;
        else if (back) back.troops = (back.troops || 0) + atkRem;
      }
      tp.troops = defRem;
      addEv(attackerId, 'battle', `【${tp.name}战役】${atkName} 进攻受挫，伤亡 ${SW.formatTroops(atkLoss)}，余部撤回 ${back ? back.name : '后方'}。`, true);
      addEv(defenderId, 'battle', `【${tp.name}战役】击退 ${atkName}，守军伤亡 ${SW.formatTroops(defLoss)}（敌 ${SW.formatTroops(atkLoss)}）。`, true);
      if (isMajor(defenderId)) changeSupport(state, defenderId, 1);
      outcome = 'repelled';
    } else {
      // 僵持，攻方撤回出发地
      const back = (fp && fp.owner === attackerId) ? fp : (world.provinces.find(q => q.owner === attackerId) || fp);
      const srcT = assault.fromTileId ? world.tileById.get(assault.fromTileId) : null;
      if (atkRem > 0) {
        if (srcT && fp && fp.owner === attackerId) srcT.troops = (srcT.troops || 0) + atkRem;
        else if (back) back.troops = (back.troops || 0) + atkRem;
      }
      tp.troops = defRem;
      addEv(attackerId, 'battle', `【${tp.name}战役】进攻陷入僵持，双方伤亡 ${SW.formatTroops(atkLoss)} / ${SW.formatTroops(defLoss)}，${atkName} 暂退。`, true);
      addEv(defenderId, 'battle', `【${tp.name}战役】与 ${atkName} 激战，双方伤亡 ${SW.formatTroops(defLoss)} / ${SW.formatTroops(atkLoss)}，守住 ${tp.name}。`, true);
      outcome = 'stalemate';
    }
    if (fx) {
      fx.push({
        kind: 'battle', provId: tp.id, provName: tp.name, fromId: fp.id,
        attacker: attackerId, defender: defenderId,
        atkTroops: troops, defTroops, atkLoss, defLoss, outcome
      });
    }
  }

  function processAssimilate(state, p, countryId, active, addEv, rng, casualties) {
    if (p.owner !== countryId) return;
    if (p.assimilation >= 100) return;
    const old = p.assimilation || 0;
    if (active) {
      if (old < 60 && rng.chance(0.35)) {
        // 民变
        state.stats.uprisings++;
        state.highlights = state.highlights || [];
        state.highlights.push(p.id);
        if (state.mode === 'block') {
          const garrison = p.troops || 0;
          if (garrison >= 600) {
            const loss = Math.max(30, Math.round(garrison * 0.08));
            p.troops = garrison - loss;
            p.assimilation = Math.max(0, old - 5);
            changeSupport(state, countryId, -3);
            addEv(countryId, 'uprising', `${p.name} 同化过急引发民变，驻军镇压成功（伤亡 ${SW.formatTroops(loss)}），镇压后仍留驻该地。`, true);
          } else {
            p.troops = 0;
            revertOccupiedProvince(state, p, countryId, 'uprising', addEv, rng);
            changeSupport(state, countryId, -4);
            addEv(countryId, 'uprising', `${p.name} 驻军太少，民变成功，该地脱离控制！`, true);
          }
        } else {
          const gdivs = U.divisionsInProvince(state, p.id, countryId);
          const gmen = gdivs.reduce((s, d) => s + d.men, 0);
          if (gmen >= 60) {
            const loss = killSoldiers(state, gdivs, 0.07, rng);
            removeDeadDivisions(state, gdivs);
            if (isMajor(countryId)) casualties[countryId] = (casualties[countryId] || 0) + loss;
            p.assimilation = Math.max(0, old - 5);
            changeSupport(state, countryId, -3);
            addEv(countryId, 'uprising', `${p.name} 同化过急引发民变，驻军镇压成功（伤亡 ${loss} 人），镇压后仍留驻该地。`, true);
          } else {
            // 驻军太少，民变成功
            if (gdivs.length) retreatDivisionsToSafe(state, gdivs, p, rng, addEv);
            revertOccupiedProvince(state, p, countryId, 'uprising', addEv, rng);
            changeSupport(state, countryId, -4);
            addEv(countryId, 'uprising', `${p.name} 驻军不足，民变成功，该地脱离控制！`, true);
          }
        }
      } else {
        const inc = 14 + rng.int(0, 7);
        p.assimilation = Math.min(100, old + inc);
        if (p.assimilation >= 100) {
          p.coreOwner = countryId;
          addEv(countryId, 'assimilate', `${p.name} 同化完成，正式纳入版图。`, true);
        } else {
          addEv(countryId, 'assimilate', `${p.name} 同化推进至 ${p.assimilation}%。`, false);
        }
      }
    } else {
      // 被动同化
      p.assimilation = Math.min(100, old + 2);
      if (p.assimilation >= 100) {
        p.coreOwner = countryId;
        addEv(countryId, 'assimilate', `${p.name} 经过长期经营，同化完成。`, false);
      }
    }
  }

  function revertOccupiedProvince(state, p, formerOwner, type, addEv, rng) {
    const world = state.world;
    const core = p.coreOwner;
    if (isMajor(core) && core !== formerOwner) {
      const cc = state.countries[core];
      if (cc && !cc.eliminated) {
        p.owner = core;
        p.coreOwner = core;
        p.assimilation = 100;
        p.battle = 1;
        addEv(core, 'uprising', `${p.name} 民变成功，重回 ${metaOf(core).name} 怀抱。`, true);
        addEv(formerOwner, 'uprising', `${p.name} 民变成功，${metaOf(core).name} 重夺该地。`, true);
        changeSupport(state, core, 2);
        return;
      }
    }
    // 否则变为民变军控制
    p.owner = 'rebel';
    p.coreOwner = 'rebel';
    p.assimilation = 100;
    p.battle = 1;
    if (state.mode === 'block') {
      p.troops = 500 + rng.int(0, 300);
    } else {
      const inf = SW.TEMPLATES[0];
      const rd = S.spawnDivision(state, 'rebel', p.id, inf.squads, { templateId: inf.id, templateName: '民团', name: '民变军', fullyEquipped: true });
      rd.countryId = 'rebel';
    }
    addEv('rebel', 'uprising', `${p.name} 民变成功，成立民变军政权。`, true);
    addEv(formerOwner, 'uprising', `${p.name} 民变成功，成立民变军政权。`, true);
  }

  /* ============================================================
   *  AI 规划
   * ============================================================ */

  function bfsProvinceDistances(state, starts) {
    const dist = new Map();
    const q = [];
    for (const s of starts) { dist.set(s, 0); q.push(s); }
    while (q.length) {
      const cur = q.shift();
      const d = dist.get(cur);
      for (const nb of state.world.byId.get(cur).neighbors) {
        if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
      }
    }
    return dist;
  }

  function planAI(state, countryId, addEv) {
    const world = state.world;
    const c = state.countries[countryId];
    if (!c || c.eliminated) return;
    const meta = SW.countryById(countryId);
    const mods = (meta && meta.mods) || {};
    const rng = state.rng;
    c.ap = c.maxAP;
    c.taxRate = c.treasury < 500 ? 28 : 22;

    const ownProvs = world.provinces.filter(p => p.owner === countryId);
    if (!ownProvs.length) return;
    const enemies = Object.keys(c.atWar || {}).filter(id => isMajor(id) && c.atWar[id]);

    // 偶尔向更弱的邻国宣战（增加世界局势变化）
    if (!enemies.length && state.turn >= 2 && c.treasury > 1200 && rng.chance(0.16)) {
      const myP = G.countryPower(state, countryId);
      const borderMajors = new Set();
      for (const p of ownProvs) for (const nb of p.neighbors) {
        const q = world.byId.get(nb);
        if (q && isMajor(q.owner) && q.owner !== countryId) borderMajors.add(q.owner);
      }
      for (const targetId of borderMajors) {
        if (S.atWar(state, countryId, targetId)) continue;
        const tp = G.countryPower(state, targetId);
        if (myP > tp * 1.25 && rng.chance(0.5)) {
          G.declareWarAction(state, countryId, targetId);
          enemies.push(targetId);
          break;
        }
      }
    }

    // 通讯升级
    if (c.commLevel < 3 && c.treasury > 2800 && c.ap >= 20) G.upgradeComm(state, countryId);

    // 同化
    const occupied = ownProvs.filter(p => p.coreOwner !== countryId && p.assimilation < 100);
    if (occupied.length) {
      const pick = occupied.filter(p => p.assimilation < 95).slice(0, 2);
      if (pick.length && c.ap >= Math.max(8, 6 * pick.length) + 15) {
        G.assimilateOrder(state, countryId, pick.map(p => p.id));
      }
    }

    // 建筑
    const tryBuild = (prov, bid) => {
      if (!prov || c.treasury < 900 || c.ap < 8) return false;
      const bc = G.buildCost(state, countryId, prov.id, bid);
      if (!bc || bc.lv + (prov.construction || []).filter(x => x.type === bid).length >= bc.max) return false;
      if (c.treasury - bc.cost < 500) return false;
      const r = G.build(state, countryId, prov.id, bid);
      return r.ok;
    };
    const cap = ownProvs.find(p => p.capital) || ownProvs[0];
    const borderProvs = ownProvs.filter(p => p.neighbors.some(nb => world.byId.get(nb).owner !== countryId));
    const bProv = borderProvs[0] || cap;
    if (c.treasury > 1400) {
      if (rng.chance(0.6)) tryBuild(cap, (cap.buildings.workshop || 0) < 2 ? 'workshop' : (rng.chance(0.5) ? 'textile' : 'farm'));
      if (rng.chance(0.5)) tryBuild(bProv, (bProv.buildings.fort || 0) < 1 ? 'fort' : 'line');
      if (rng.chance(0.4)) tryBuild(ownProvs.find(p => !(p.buildings.school || 0)) || cap, 'school');
    }

    if (state.mode === 'detail') {
      planAIDetail(state, countryId, ownProvs, enemies, addEv, rng);
    } else {
      planAIBlock(state, countryId, ownProvs, enemies, addEv, rng);
    }
  }

  function planAIDetail(state, countryId, ownProvs, enemies, addEv, rng) {
    const world = state.world;
    const c = state.countries[countryId];
    const divs = state.divisions.filter(d => d.countryId === countryId && d.men > 0);
    if (!c || c.eliminated) return;

    // 目标：敌国省份（交战）和无主省份
    const hostileProvs = world.provinces.filter(p => p.owner !== countryId && (p.owner === 'neutral' || p.owner === 'rebel' || S.atWar(state, countryId, p.owner)));
    if (!hostileProvs.length) return;
    const targetDist = bfsProvinceDistances(state, hostileProvs.map(p => p.id));

    // 按省分组部队
    const byProv = new Map();
    for (const d of divs) {
      if (!byProv.has(d.provinceId)) byProv.set(d.provinceId, []);
      byProv.get(d.provinceId).push(d);
    }

    // 1) 已同处一省且可进攻
    for (const [pid, list] of byProv) {
      const p = world.byId.get(pid);
      if (!p) continue;
      for (const nb of p.neighbors) {
        const q = world.byId.get(nb);
        if (!q) continue;
        const hostile = q.owner === 'neutral' || q.owner === 'rebel' || S.atWar(state, countryId, q.owner);
        if (!hostile) continue;
        const enemyDivs = U.divisionsInProvince(state, q.id).filter(d => d.countryId !== countryId);
        const enemyPow = enemyDivs.reduce((s, d) => s + d.power, 0);
        const neutralTroops = 0;
        const myPow = list.reduce((s, d) => s + d.power, 0) * (1 + ((SW.countryById(countryId).mods || {}).attack || 0));
        const advantageNeeded = (q.buildings && (q.buildings.fort || 0) > 0) ? 1.5 : 1.15;
        if (q.owner === 'neutral' || q.owner === 'rebel' || myPow > enemyPow * advantageNeeded + 4) {
          if (c.ap < G.AP_COST.attack) break;
          const reach = G.getReachableDetail(state, list.map(d => d.id));
          if (reach.ok && reach.reachable[q.id] === 'attack') {
            // 保留 1 个师守家？全部出击更简单
            const path = G.pathFromReach(reach, q.id);
            G.orderMoveDetail(state, countryId, list.map(d => d.id), q.id, 'attack', path);
            break;
          }
        }
      }
    }

    // 2) 把内陆部队向最近的敌境移动（只走可达的本国省份）
    const provIdsByCloseness = ownProvs.slice().sort((a, b) => (targetDist.get(a.id) ?? 99) - (targetDist.get(b.id) ?? 99));
    for (const [pid, list] of byProv) {
      if (c.ap < G.AP_COST.move) break;
      if (state.orders.some(o => o.mode === 'detail' && o.type !== 'recruit' && o.divisionIds && o.divisionIds.some(id => list.some(d => d.id === id)))) continue;
      const p = world.byId.get(pid);
      if (!p) continue;
      const curDist = targetDist.get(pid) ?? 99;
      if (curDist <= 1) continue; // 已在边境
      const reach = G.getReachableDetail(state, list.map(d => d.id));
      if (!reach.ok) continue;
      let bestTarget = null, bestD = curDist;
      for (const id of Object.keys(reach.reachable)) {
        if (reach.reachable[id] !== 'move') continue;
        const d = targetDist.get(id) ?? 99;
        if (d < bestD) { bestD = d; bestTarget = id; }
      }
      if (bestTarget) {
        const path = G.pathFromReach(reach, bestTarget);
        G.orderMoveDetail(state, countryId, list.map(d => d.id), bestTarget, 'move', path);
      }
    }

    // 3) 征兵
    let recruits = 0;
    while (c.ap >= G.AP_COST.recruit + 15 && c.treasury > 1500 && recruits < 2) {
      const prov = (state.world.provinces.find(p => p.owner === countryId && p.capital) || ownProvs[0]);
      const inf = SW.TEMPLATES[0];
      const cost = G.recruitDetailCost(state, countryId, prov.id, inf.squads);
      if (c.treasury < cost.cost + 700) break;
      const r = G.orderRecruitDetail(state, countryId, prov.id, inf.squads, inf.name);
      if (!r.ok) break;
      recruits++;
    }
  }

  function planAIBlock(state, countryId, ownProvs, enemies, addEv, rng) {
    const world = state.world;
    const c = state.countries[countryId];
    // 目标：交战或接壤的敌国/无主地块
    const targetProvs = world.provinces.filter(p => p.owner !== countryId && (p.owner === 'neutral' || p.owner === 'rebel' || S.atWar(state, countryId, p.owner)));
    const targetDist = targetProvs.length ? bfsProvinceDistances(state, targetProvs.map(p => p.id)) : new Map();

    // 1) 邻接进攻
    for (const p of ownProvs) {
      if (c.ap < G.AP_COST.attack) break;
      if ((p.troops || 0) < 500) continue;
      if (state.orders.some(o => o.mode === 'block' && o.type === 'attack' && o.fromProvinceId === p.id && o.countryId === countryId)) continue;
      for (const nb of p.neighbors) {
        const q = world.byId.get(nb);
        if (!q) continue;
        const hostile = q.owner === 'neutral' || q.owner === 'rebel' || S.atWar(state, countryId, q.owner);
        if (!hostile) continue;
        const defTroops = q.troops || 0;
        const defMult = 1 + (q.buildings && (q.buildings.fort || 0)) * 0.25 + (q.buildings && (q.buildings.line || 0)) * 0.12;
        const need = q.owner === 'neutral' || q.owner === 'rebel' ? defTroops * 1.15 + 300 : defTroops * 1.2 * defMult + 300;
        if (p.troops >= need) {
          const keep = q.owner === 'neutral' || q.owner === 'rebel' ? 200 : 200;
          const send = Math.max(200, Math.round(p.troops - keep));
          G.orderMoveBlock(state, countryId, p.id, q.id, send, 'attack');
          break;
        }
      }
    }

    // 2) 后方兵力向前线调动
    if (targetDist.size) {
      for (const p of ownProvs) {
        if (c.ap < G.AP_COST.move + 15) break;
        if (state.orders.some(o => o.mode === 'block' && o.fromProvinceId === p.id && o.countryId === countryId)) continue;
        const curD = targetDist.get(p.id) ?? 99;
        if (curD <= 1) continue;
        if ((p.troops || 0) < 1500) continue;
        let bestNb = null, bestD = curD;
        for (const nb of p.neighbors) {
          const q = world.byId.get(nb);
          if (!q || q.owner !== countryId) continue;
          const d = targetDist.get(nb) ?? 99;
          if (d < bestD) { bestD = d; bestNb = nb; }
        }
        if (bestNb) {
          const send = Math.round((p.troops - 200) * 0.7);
          if (send >= 500) G.orderMoveBlock(state, countryId, p.id, bestNb, send, 'move');
        }
      }
    }

    // 3) 征兵
    let count = 0;
    while (c.ap >= G.AP_COST.recruit + 16 && c.treasury > 1200 && count < 2) {
      // 优先补边境或首都
      const candidates = ownProvs.filter(p => p.neighbors.some(nb => world.byId.get(nb).owner !== countryId));
      const prov = candidates.sort((a, b) => (b.troops || 0) - (a.troops || 0))[0] || ownProvs[0];
      const troops = 2000;
      const cost = G.recruitBlockCost(state, countryId, prov.id, troops).cost;
      if (c.treasury < cost + 600) break;
      const r = G.orderRecruitBlock(state, countryId, prov.id, troops);
      if (!r.ok) break;
      count++;
    }
  }

  /* ============================================================
   *  resolveTurn：完整推演
   * ============================================================ */

  G.resolveTurn = function (state) {
    const rng = state.rng;
    const world = state.world;
    const turnNo = state.turn;
    const dateText = S.dateParts(state).text;
    const events = [];
    const highlights = [];
    const casualties = {};
    const battleFx = [];
    const addEv = (countryId, type, text, important) => {
      const ev = { turn: turnNo, countryId, type, text, important: !!important };
      events.push(ev);
      if (state.log.length < 800) state.log.push(ev);
    };
    state.highlights = highlights;

    // 规划阶段的待处理事件
    if (state.pendingEvents && state.pendingEvents.length) {
      for (const ev of state.pendingEvents) {
        events.push(ev);
        state.log.push(ev);
      }
      state.pendingEvents = [];
    }

    for (const p of world.provinces) p.battle = 0;

    // 1. AI 规划
    for (const meta of SW.COUNTRIES) {
      if (state.humanCountries.indexOf(meta.id) === -1) {
        try { planAI(state, meta.id, addEv); } catch (err) { console.warn('AI 规划异常', meta.id, err); }
      }
    }

    const orders = state.orders.slice();
    // 过期/无效命令清理
    for (const o of orders) {
      const c = state.countries[o.countryId];
      if (!c || c.eliminated) continue;
      if (!o.countryId) o.countryId = G.activeCountryId(state);
    }

    // 2. 征兵命令
    for (const o of orders) {
      if (o.type !== 'recruit') continue;
      const c = state.countries[o.countryId];
      const p = world.byId.get(o.provinceId);
      if (!c || !p || p.owner !== o.countryId) {
        addEv(o.countryId, 'recruit', `征兵命令因省份易主而取消`, false);
        continue;
      }
      p.population = Math.max(3000, p.population - (o.popCost || 0));
      if (o.mode === 'detail') {
        const div = S.spawnDivision(state, o.countryId, p.id, o.squads, {
          templateId: o.templateId || 'custom', templateName: o.templateName || '定制师',
          name: G.nextDivisionName(state, o.countryId)
        });
        U.refreshDivision(div);
        addEv(o.countryId, 'recruit', `${p.name} 完成征兵：${div.name}（${div.templateName}，${div.men} 人）编成。`, false);
        S.recalcCountry(state, o.countryId);
      } else {
        const mainT = p.city || p.tiles[0];
        if (mainT) mainT.troops = (mainT.troops || 0) + o.troops;
        else p.troops = (p.troops || 0) + o.troops;
        addEv(o.countryId, 'recruit', `${p.name} 征兵完成：+${SW.formatTroops(o.troops)}（现 ${SW.formatTroops(p.troops)}）。`, false);
        S.recalcCountry(state, o.countryId);
      }
    }

    // 3. 移动与进攻
    const detailAttackIntents = []; // {provinceId, countryId}
    const blockAssaults = [];
    // 先处理 mode 一遍
    for (const o of orders) {
      if (o.mode !== 'detail' || (o.type !== 'move' && o.type !== 'attack')) continue;
      const c = state.countries[o.countryId];
      if (!c || c.eliminated) continue;
      const target = world.byId.get(o.targetProvinceId);
      if (!target) continue;
      let divs = (o.divisionIds || []).map(id => U.getDivision(state, id)).filter(d => d && d.men > 0 && d.countryId === o.countryId);
      if (!divs.length) continue;
      // 必须在出发省
      const originId = o.originProvinceId || divs[0].provinceId;
      divs = divs.filter(d => d.provinceId === originId);
      if (!divs.length) continue;
      // 跨海减员
      const path = o.path && o.path.length ? o.path : [originId, target.id];
      let sea = false;
      for (let i = 1; i < path.length; i++) if (isSeaEdge(state, path[i - 1], path[i])) sea = true;
      if (sea) {
        const lost = killSoldiers(state, divs, rng.range(0.02, 0.04), rng);
        removeDeadDivisions(state, divs);
        if (lost) {
          casualties[o.countryId] = (casualties[o.countryId] || 0) + lost;
          addEv(o.countryId, 'battle', `${metaOf(o.countryId).name} 部队跨海行军，风浪与疫病造成非战斗减员 ${lost} 人。`, false);
          const tc = state.countries[o.countryId]; if (tc) tc.totalCasualties += lost;
        }
      }
      if (!divs.length) continue;
      const willAttack = o.type === 'attack' || target.owner !== o.countryId;
      for (const div of divs) { div.provinceId = target.id; delete div._layout; }
      if (willAttack) detailAttackIntents.push({ provinceId: target.id, countryId: o.countryId });
    }
    // 再处理 block 移动/进攻
    for (const o of orders) {
      if (o.mode !== 'block' || (o.type !== 'move' && o.type !== 'attack')) continue;
      const c = state.countries[o.countryId];
      if (!c || c.eliminated) continue;
      const fp = world.byId.get(o.fromProvinceId), tp = world.byId.get(o.targetProvinceId);
      if (!fp || !tp || fp.owner !== o.countryId) continue;
      const send = Math.min(Math.round(o.troops || 0), fp.troops || 0);
      if (send <= 0) continue;
      fp.troops -= send;
      let arriving = send;
      if (isSeaEdge(state, fp.id, tp.id)) {
        const lost = Math.round(send * rng.range(0.015, 0.04));
        arriving = send - lost;
        casualties[o.countryId] = (casualties[o.countryId] || 0) + lost;
        if (lost > 0) addEv(o.countryId, 'battle', `${metaOf(o.countryId).name} 部队自 ${fp.name} 跨海前往 ${tp.name}，途中非战斗减员 ${SW.formatTroops(lost)}。`, false);
      }
      if (arriving <= 0) continue;
      const willAttack = o.type === 'attack' || tp.owner !== o.countryId;
      if (!willAttack && tp.owner === o.countryId) {
        tp.troops = (tp.troops || 0) + arriving;
        addEv(o.countryId, 'move', `${fp.name} → ${tp.name}：调动 ${SW.formatTroops(arriving)}。`, false);
      } else {
        blockAssaults.push({ attacker: o.countryId, fromProvinceId: fp.id, targetProvinceId: tp.id, troops: arriving });
      }
    }
    // 再处理城市/乡村地块级移动与进攻
    for (const o of orders) {
      if (o.type !== 'tileMove' && o.type !== 'tileAttack') continue;
      const c = state.countries[o.countryId];
      if (!c || c.eliminated) continue;
      const ft = world.tileById.get(o.fromTileId), tt = world.tileById.get(o.toTileId);
      if (!ft || !tt) continue;
      const fp = world.byId.get(ft.provinceId), tp = world.byId.get(tt.provinceId);
      if (!fp || !tp || fp.owner !== o.countryId) continue;
      const send = Math.min(o.troops || 0, ft.troops || 0);
      if (send <= 0) continue;
      let arriving = send;
      const link = (ft.neighbors || []).find(x => x.id === tt.id);
      if ((link && link.kind === 'sea') || o.sea) {
        const lost = Math.round(send * rng.range(0.015, 0.04));
        arriving = send - lost;
        casualties[o.countryId] = (casualties[o.countryId] || 0) + lost;
        const cTile = state.countries[o.countryId];
        if (cTile) cTile.totalCasualties += lost;
        if (lost > 0) addEv(o.countryId, 'battle', `${metaOf(o.countryId).name} 部队自 ${ft.name} 跨海前往 ${tt.name}，途中非战斗减员 ${SW.formatTroops(lost)}。`, false);
      }
      if (arriving <= 0) continue;
      if (o.type === 'tileMove') {
        if (tp.owner !== o.countryId) { addEv(o.countryId, 'move', `${ft.name} → ${tt.name} 的地块调动因目标易主而取消。`, false); continue; }
        ft.troops = (ft.troops || 0) - send;
        tt.troops = (tt.troops || 0) + arriving;
        addEv(o.countryId, 'move', `${fp.name}·${ft.name} → ${tt.name}：地块调动 ${SW.formatTroops(arriving)}。`, false);
      } else {
        ft.troops = (ft.troops || 0) - send;
        if (tp.owner === o.countryId) { tt.troops = (tt.troops || 0) + arriving; continue; }
        blockAssaults.push({ attacker: o.countryId, fromProvinceId: fp.id, targetProvinceId: tp.id, troops: arriving, fromTileId: ft.id, toTileId: tt.id });
      }
    }

    // 4. 战斗结算
    if (state.mode === 'detail') {
      // 收集需要战斗的省份
      const contest = new Set(detailAttackIntents.map(x => x.provinceId));
      // 处于战争且开启“遇敌即战”的同省敌对部队
      for (const p of world.provinces) {
        const divs = U.divisionsInProvince(state, p.id);
        if (divs.length < 2) continue;
        const countries = Array.from(new Set(divs.map(d => d.countryId)));
        if (countries.length < 2) continue;
        for (const a of countries) {
          for (const b of countries) {
            if (a !== b && S.atWar(state, a, b)) {
              const ca = state.countries[a], cb = state.countries[b];
              if ((ca && ca.roeRealFight) || (cb && cb.roeRealFight)) {
                contest.add(p.id);
                detailAttackIntents.push({ provinceId: p.id, countryId: p.owner === a ? b : a });
              }
            }
          }
        }
      }
      const handledPairs = new Set();
      for (const p of world.provinces) {
        if (!contest.has(p.id)) continue;
        // 对该省所有攻击意图方处理
        const attackers = Array.from(new Set(detailAttackIntents.filter(x => x.provinceId === p.id).map(x => x.countryId)));
        for (const attackerId of attackers) {
          // 若目标已被前面的攻击者占领，后续攻击者与当前所有者战斗（或撤退）
          const curOwner = p.owner;
          if (curOwner === attackerId) {
            // 本国省份仍有外国军队：清剿入侵之敌
            const others = Array.from(new Set(U.divisionsInProvince(state, p.id).map(d => d.countryId).filter(cid => cid !== attackerId)));
            if (!others.length) continue;
            for (const oid of others) {
              const atkDivs = U.divisionsInProvince(state, p.id, attackerId);
              if (!atkDivs.length) break;
              const pairKey = p.id + '|' + attackerId + '|' + oid;
              if (handledPairs.has(pairKey)) continue;
              handledPairs.add(pairKey);
              resolveDetailBattle(state, p, attackerId, oid, addEv, rng, casualties, highlights);
            }
            continue;
          }
          const atkDivs = U.divisionsInProvince(state, p.id, attackerId);
          if (!atkDivs.length) continue;
          const pairKey = p.id + '|' + attackerId + '|' + curOwner;
          if (handledPairs.has(pairKey)) continue;
          handledPairs.add(pairKey);
          resolveDetailBattle(state, p, attackerId, curOwner, addEv, rng, casualties, highlights);
        }
        // 若攻方与守方仍同省但未分胜负（对峙），保留 battle 标记
        const remain = U.divisionsInProvince(state, p.id);
        const cs = Array.from(new Set(remain.map(d => d.countryId)));
        if (cs.length >= 2) p.battle = 1;
      }
      for (const d of state.divisions) {
        if (d.provinceId) delete d._layout;
      }
    } else {
      for (const a of blockAssaults) {
        resolveBlockAssault(state, a, addEv, rng, casualties, highlights, battleFx);
      }
    }


    // 6. 同化（主动 + 被动）
    const activeAssimilate = new Map();
    for (const o of orders) {
      if (o.type !== 'assimilate') continue;
      for (const pid of o.provinceIds || []) {
        const p = world.byId.get(pid);
        if (p && p.owner === o.countryId) {
          activeAssimilate.set(pid, o.countryId);
          processAssimilate(state, p, o.countryId, true, addEv, rng, casualties);
        }
      }
    }
    for (const p of world.provinces) {
      if (!isMajor(p.owner)) continue;
      if (p.coreOwner === p.owner) continue;
      if (p.assimilation >= 100) continue;
      if (activeAssimilate.has(p.id)) continue;
      processAssimilate(state, p, p.owner, false, addEv, rng, casualties);
    }

    // 7. 建筑施工
    for (const p of world.provinces) {
      if (!p.construction || !p.construction.length) continue;
      for (let i = p.construction.length - 1; i >= 0; i--) {
        const it = p.construction[i];
        it.turnsLeft--;
        if (it.turnsLeft <= 0) {
          const def = SW.BUILDINGS[it.type];
          p.buildings[it.type] = Math.min(def.max, (p.buildings[it.type] || 0) + 1);
          if (it.type === 'bank' && isMajor(p.owner)) changeSupport(state, p.owner, 4);
          if (isMajor(p.owner)) {
            S.recalcCountry(state, p.owner);
            addEv(p.owner, 'build', `${p.name} 的${def.name}竣工（${p.buildings[it.type]} 级）。`, false);
          }
          p.construction.splice(i, 1);
        }
      }
    }
    // 建筑毁伤后重新计算装配率
    for (const c of SW.COUNTRIES) S.recalcCountry(state, c.id);

    // 8. 经济、人口、支持率
    for (const meta of SW.COUNTRIES) {
      const countryId = meta.id;
      const c = state.countries[countryId];
      if (!c || c.eliminated) continue;
      const mods = meta.mods || {};
      const ownProvs = world.provinces.filter(p => p.owner === countryId);
      const days = state.daysPerTurn;
      let income = 0;
      for (const p of ownProvs) {
        if (!S.provinceYields(p)) continue;
        const taxBonus = 1 + (mods.tax || 0) + ((p.buildings.port || 0) * 0.08);
        income += S.provinceEconomy(p) * (c.taxRate / 100) * taxBonus * (0.78 + c.support / 220) * days;
      }
      income = Math.round(income);
      let upkeep;
      if (state.mode === 'detail') {
        const divs = state.divisions.filter(d => d.countryId === countryId);
        upkeep = Math.round(divs.length * 7 * days);
      } else {
        let troops = 0;
        for (const p of ownProvs) troops += p.troops || 0;
        upkeep = Math.round(troops * 0.004 * days);
      }
      c.lastIncome = income; c.lastUpkeep = upkeep;
      c.treasury = Math.round((c.treasury || 0) + income - upkeep);
      if (c.treasury < 0) {
        c.treasury = 0;
        changeSupport(state, countryId, -2);
        addEv(countryId, 'economy', `${meta.name} 国库告罄，军饷拖欠，民心浮动。`, false);
      }
      // 人口增长
      const thisTurnDeaths = casualties[countryId] || 0;
      c.warDeaths = c.warDeaths || [0, 0, 0];
      const recentDeaths = c.warDeaths[0] + c.warDeaths[1] + c.warDeaths[2];
      const warBonus = recentDeaths > 0 ? 0.0025 + Math.min(0.0015, recentDeaths / 200000) : 0;
      for (const p of ownProvs) {
        const b = p.buildings || {};
        const rate = 0.0010 * (1 + (mods.popGrowth || 0)) + (b.farm || 0) * 0.00035 + (b.hospital || 0) * 0.00045 + warBonus;
        p.population = Math.max(3000, Math.round(p.population * (1 + rate * days)));
        if (p.population < p.basePop) p.population = Math.min(p.basePop, p.population + 50 * days);
      }
      // 支持率变化
      let s = c.support;
      if (c.taxRate > 30) s -= (c.taxRate - 30) * 0.06 * days;
      else if (c.taxRate <= 15) s += 0.25 * days;
      const schools = ownProvs.reduce((n, p) => n + ((p.buildings.school || 0) > 0 ? 1 : 0), 0);
      s += schools * 0.18 * days;
      const wars = Object.keys(c.atWar || {}).filter(id => c.atWar[id] && isMajor(id)).length;
      s -= wars * 0.15 * days;
      if (thisTurnDeaths > 0) s -= Math.min(3.5, thisTurnDeaths / (state.mode === 'detail' ? 160 : 3000));
      // 被占领土带来的不满
      const occupiedCount = ownProvs.filter(p => p.coreOwner !== countryId && p.assimilation < 60).length;
      s -= occupiedCount * 0.15 * days;
      c.support = clamp(s, 0, 100);
      // 低支持率叛变
      if (c.support < 30 && ownProvs.length > 1 && rng.chance((30 - c.support) * 0.012)) {
        const cands = ownProvs.filter(p => !p.capital);
        if (cands.length) {
          const p = rng.pick(cands);
          revertToRebel(state, p, countryId, addEv, rng);
          addEv(countryId, 'politics', `支持率低迷（${Math.round(c.support)}%），${p.name} 发生叛变！`, true);
          changeSupport(state, countryId, -3);
        }
      }
      c.warDeaths = [thisTurnDeaths, c.warDeaths[0] || 0, c.warDeaths[1] || 0];
      c.turnCasualties = 0;
    }

    // 9. 位置整理
    if (state.mode === 'detail') {
      for (const p of world.provinces) {
        if (U.divisionsInProvince(state, p.id).length) U.reindexProvinceDivisions(state, p.id);
      }
    }

    // 10. 胜负检查
    const totalLand = world.provinces.length;
    let winner = null;
    for (const meta of SW.COUNTRIES) {
      const owned = world.provinces.filter(p => p.owner === meta.id).length;
      const othersAlive = SW.COUNTRIES.filter(o => o.id !== meta.id && !state.countries[o.id].eliminated).length;
      if (owned >= Math.ceil(totalLand * 0.65) || (owned > 0 && othersAlive === 0)) {
        winner = meta.id;
        break;
      }
    }
    if (winner) {
      state.winner = winner;
      addEv(winner, 'victory', `${metaOf(winner).name} 已控制大陆 ${Math.round(world.provinces.filter(p => p.owner === winner).length / totalLand * 100)}% 的土地，霸业达成！`, true);
    }

    // 11. 回合推进与清理
    state.turn = turnNo + 1;
    state.dayIndex += state.daysPerTurn;
    state.orders = [];
    for (const meta of SW.COUNTRIES) {
      const c = state.countries[meta.id];
      if (!c) continue;
      c.ap = c.maxAP;
      c.confirmed = false;
      S.recalcCountry(state, meta.id);
    }
    state.players.forEach(p => { p.confirmed = false; });
    state.activePlayer = 'p1';
    state.phase = 'report';

    // 12. 报告
    const summaries = SW.COUNTRIES.map(meta => {
      const c = state.countries[meta.id];
      const own = world.provinces.filter(p => p.owner === meta.id);
      const divs = state.divisions.filter(d => d.countryId === meta.id);
      const troops = own.reduce((n, p) => n + (p.troops || 0), 0);
      return {
        id: meta.id, name: meta.name, color: meta.color,
        provinces: own.length,
        population: own.reduce((n, p) => n + p.population, 0),
        treasury: Math.round(c.treasury),
        support: Math.round(c.support),
        taxRate: c.taxRate,
        armament: Math.round(c.armament),
        divisions: divs.length,
        men: divs.reduce((n, d) => n + d.men, 0),
        troops: Math.round(troops),
        atWar: Object.keys(c.atWar || {}).filter(id => c.atWar[id] && isMajor(id)),
        eliminated: !!c.eliminated,
        income: c.lastIncome || 0,
        upkeep: c.lastUpkeep || 0,
        casualties: casualties[meta.id] || 0
      };
    });
    const humanCountries = state.humanCountries;
    const seenOther = new Set();
    const otherEvents = events.filter(e => {
      if (humanCountries.includes(e.countryId)) return false;
      if (!isMajor(e.countryId)) return false;
      if (!(e.important || ['battle', 'capture', 'uprising', 'diplomacy', 'victory'].includes(e.type))) return false;
      if (seenOther.has(e.text)) return false;
      seenOther.add(e.text);
      return true;
    }).slice(0, 24);
    const seenHead = new Set();
    const headlines = events.filter(e => e.important && (isMajor(e.countryId) || e.countryId === 0) && !seenHead.has(e.text) && seenHead.add(e.text)).slice(0, 12).map(e => e.text);
    let chatIncoming = [];
    if (SW.Chat && SW.Chat.onTurnResolved) {
      try { chatIncoming = SW.Chat.onTurnResolved(state, rng, turnNo); } catch (err) { console.warn('外交电报异常', err); }
    }
    const report = {
      turn: turnNo,
      dateText,
      daysPerTurn: state.daysPerTurn,
      mode: state.mode,
      events,
      myEvents: events.filter(e => humanCountries.includes(e.countryId)),
      otherEvents,
      summaries,
      highlights: Array.from(new Set(highlights)),
      winner: state.winner || null,
      nextDateText: S.dateParts(state).text,
      nextTurn: state.turn,
      headlines,
      fx: battleFx,
      chatIncoming
    };
    state.report = report;
    return report;
  };

  function revertToRebel(state, p, formerOwner, addEv, rng) {
    const world = state.world;
    // 撤出原驻军（溃散）
    if (state.mode === 'detail') {
      const divs = U.divisionsInProvince(state, p.id);
      for (const d of divs) { d.men = 0; d.regiments = []; }
      state.divisions = state.divisions.filter(d => d.men > 0);
      const inf = SW.TEMPLATES[0];
      const rd = S.spawnDivision(state, 'rebel', p.id, inf.squads, { templateId: inf.id, templateName: '民团', name: '民变军', fullyEquipped: true });
      rd.countryId = 'rebel';
    } else {
      p.troops = 500 + rng.int(0, 300);
    }
    p.owner = 'rebel';
    p.coreOwner = 'rebel';
    p.assimilation = 100;
    p.battle = 1;
    state.highlights = state.highlights || [];
    state.highlights.push(p.id);
    addEv('rebel', 'uprising', `${p.name} 发生叛变，成立民变军政权。`, true);
  }

  G.closeReport = function (state) {
    if (state.phase === 'report') state.phase = 'planning';
    state.report = null;
  };

  G.planAI = planAI;
  SW.Game = G;
})(window.SW);
