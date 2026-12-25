/* 《沙盘战争》军队编制：师—团—营—连—排—班—兵，编成、调整、合并、解散与战力计算 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const U = {};

  U.nextId = function (state, prefix) {
    state.nextId = (state.nextId || 1) + 1;
    return (prefix || 'x') + state.nextId;
  };

  U.expandComposition = function (squads) {
    // 按 师 2 团 × 2 营 × 2 连 × 2 排 × 2 班 展开，共 32 个班
    const total = SW.DIVISION_SQUAD_SLOTS;
    const types = [];
    for (const t of SW.UNIT_LIST) {
      const n = Math.max(0, Math.round(squads[t] || 0));
      for (let i = 0; i < n && types.length < total; i++) types.push(t);
    }
    while (types.length < total) types.push('infantry');
    return types.slice(0, total);
  };

  U.compositionCost = function (squads) {
    let cost = 0, men = 0;
    for (const t of SW.UNIT_LIST) {
      const ut = SW.UNIT_TYPES[t];
      const n = Math.max(0, squads[t] || 0);
      const m = n * ut.squadSize;
      men += m; cost += m * ut.cost;
    }
    return { cost: Math.round(cost), men };
  };

  U.createDivision = function (state, countryId, provinceId, squads, opts) {
    opts = opts || {};
    const rng = state.rng;
    const country = state.countries[countryId];
    const province = state.world.byId.get(provinceId);
    const types = U.expandComposition(squads);
    const armament = country ? country.armament || 55 : 50;
    const equipChance = Math.max(0.35, Math.min(0.98, (armament + 15) / 110 + (opts.equipBonus || 0)));
    let seq = 0;
    const makeSquad = (type) => {
      const ut = SW.UNIT_TYPES[type];
      const soldiers = [];
      for (let i = 0; i < ut.squadSize; i++) {
        soldiers.push({
          id: U.nextId(state, 's'),
          type,
          equipped: rng.chance(equipChance) || (opts.fullyEquipped ? true : false)
        });
      }
      return { id: U.nextId(state, 'q'), type, soldiers };
    };
    const regiments = [];
    let ti = 0;
    for (let r = 0; r < 2; r++) {
      const battalions = [];
      for (let b = 0; b < 2; b++) {
        const companies = [];
        for (let c = 0; c < 2; c++) {
          const platoons = [];
          for (let pl = 0; pl < 2; pl++) {
            const sq = [];
            for (let s = 0; s < 2; s++) {
              sq.push(makeSquad(types[ti++ % types.length]));
            }
            platoons.push({ id: U.nextId(state, 'l'), squads: sq });
          }
          companies.push({ id: U.nextId(state, 'c'), platoons });
        }
        battalions.push({ id: U.nextId(state, 'b'), companies });
      }
      regiments.push({ id: U.nextId(state, 'r'), battalions });
    }
    const div = {
      id: U.nextId(state, 'd'),
      countryId,
      provinceId,
      x: province.city.x,
      y: province.city.y,
      name: opts.name || '',
      templateId: opts.templateId || 'custom',
      templateName: opts.templateName || '定制师',
      regiments,
      slot: opts.slot || 0,
      battle: 0,
      lastMove: null
    };
    // 在省份城市周围摆放
    U.placeDivision(state, div);
    state.divisions.push(div);
    return div;
  };

  U.placeDivision = function (state, div) {
    const province = state.world.byId.get(div.provinceId);
    const same = state.divisions.filter(d => d.provinceId === div.provinceId).sort((a, b) => (a.slot || 0) - (b.slot || 0));
    let idx = same.indexOf(div);
    if (idx < 0) idx = same.length;
    div.slot = idx;
    const angle = -Math.PI / 2 + idx * (Math.PI * 2 / 6);
    const radius = idx === 0 ? 0 : 145 + (idx - 1) * 26;
    div.x = province.city.x + Math.cos(angle) * radius;
    div.y = province.city.y + Math.sin(angle) * radius;
  };

  U.reindexProvinceDivisions = function (state, provinceId) {
    const list = state.divisions.filter(d => d.provinceId === provinceId && d.men > 0);
    list.forEach((d, i) => { d.slot = i; const p = state.world.byId.get(provinceId); const angle = -Math.PI / 2 + i * (Math.PI * 2 / 6); const radius = i === 0 ? 0 : 145 + (i - 1) * 26; d.x = p.city.x + Math.cos(angle) * radius; d.y = p.city.y + Math.sin(angle) * radius; });
  };

  U.squadsOf = function (div) {
    const out = [];
    for (const r of div.regiments) for (const b of r.battalions) for (const c of b.companies) for (const pl of c.platoons) for (const s of pl.squads) out.push(s);
    return out;
  };

  U.soldiersOf = function (div) {
    const out = [];
    for (const s of U.squadsOf(div)) for (const so of s.soldiers) out.push(so);
    return out;
  };

  U.refreshDivision = function (div) {
    const soldiers = U.soldiersOf(div);
    div.men = soldiers.length;
    let eq = 0, power = 0, speed = Infinity, types = { infantry: 0, tank: 0, artillery: 0, aa: 0 };
    for (const so of soldiers) {
      const ut = SW.UNIT_TYPES[so.type];
      types[so.type] = (types[so.type] || 0) + 1;
      if (so.equipped) eq++;
      power += ut.power * (so.equipped ? 1 : 0.35);
      if (ut.speed < speed) speed = ut.speed;
    }
    if (!isFinite(speed)) speed = 0;
    div.men = soldiers.length;
    div.equipped = eq;
    div.types = types;
    div.power = power;
    div.speed = speed;
    div.armament = soldiers.length ? eq / soldiers.length : 0;
    return div;
  };

  U.pruneDivision = function (div) {
    for (const r of div.regiments) {
      for (const b of r.battalions) {
        for (const c of b.companies) {
          for (const pl of c.platoons) {
            pl.squads = pl.squads.filter(s => s.soldiers.length > 0);
          }
          c.platoons = c.platoons.filter(pl => pl.squads.length > 0);
        }
        b.companies = b.companies.filter(c => c.platoons.length > 0);
      }
      r.battalions = r.battalions.filter(b => b.companies.length > 0);
    }
    div.regiments = div.regiments.filter(r => r.battalions.length > 0);
    U.refreshDivision(div);
    return div.men;
  };

  U.getDivision = function (state, id) {
    return state.divisions.find(d => d.id === id) || null;
  };

  U.divisionsInProvince = function (state, provinceId, countryId) {
    return state.divisions.filter(d => d.provinceId === provinceId && d.men > 0 && (!countryId || d.countryId === countryId));
  };

  U.squadTypes = function (div) {
    const comp = { infantry: 0, tank: 0, artillery: 0, aa: 0 };
    for (const s of U.squadsOf(div)) comp[s.type] = (comp[s.type] || 0) + 1;
    return comp;
  };

  U.mergeDivisions = function (state, targetId, sourceId) {
    const target = U.getDivision(state, targetId);
    const source = U.getDivision(state, sourceId);
    if (!target || !source || target === source) return false;
    if (target.countryId !== source.countryId) return false;
    if (target.provinceId !== source.provinceId) return false;
    // 把源师的所有班合并进目标师（克隆节点与士兵引用，保证不重复 id）
    let srcSoldiers = 0;
    for (const r of source.regiments) {
      const copy = JSON.parse(JSON.stringify(r));
      const fixIds = (node) => {
        if (node.id) node.id = U.nextId(state, 'm');
        if (node.soldiers) for (const s of node.soldiers) { s.id = U.nextId(state, 's'); srcSoldiers++; }
        for (const k of ['battalions', 'companies', 'platoons', 'squads']) if (node[k]) node[k].forEach(fixIds);
      };
      fixIds(copy);
      target.regiments.push(copy);
    }
    state.divisions = state.divisions.filter(d => d !== source);
    U.pruneDivision(target);
    U.reindexProvinceDivisions(state, target.provinceId);
    return true;
  };

  U.dissolveDivision = function (state, divId) {
    const div = U.getDivision(state, divId);
    if (!div) return 0;
    const men = div.men || 0;
    state.divisions = state.divisions.filter(d => d.id !== divId);
    U.reindexProvinceDivisions(state, div.provinceId);
    return men;
  };

  U.renameDivision = function (div, name) { div.name = name; };

  // 移动某士兵到目标班（保留士兵自身兵种）
  U.transferSoldiers = function (fromSquad, toSquad, soldierIds) {
    const set = new Set(soldierIds);
    const moved = fromSquad.soldiers.filter(s => set.has(s.id));
    if (!moved.length) return 0;
    fromSquad.soldiers = fromSquad.soldiers.filter(s => !set.has(s.id));
    for (const s of moved) { s.type = toSquad.type; toSquad.soldiers.push(s); }
    return moved.length;
  };

  // 整编界面：把师内选中的士兵移入目标班（可跨班、跨团，兵种随目标班）
  U.moveSoldiersInDivision = function (state, div, soldierIds, destSquad) {
    const set = new Set(soldierIds);
    const moved = [];
    for (const sq of U.squadsOf(div)) {
      const keep = [];
      for (const s of sq.soldiers) { if (set.has(s.id)) moved.push(s); else keep.push(s); }
      sq.soldiers = keep;
    }
    if (!moved.length) return 0;
    for (const s of moved) { s.type = destSquad.type; destSquad.soldiers.push(s); }
    U.pruneDivision(div);
    return moved.length;
  };

  // 整编界面：把一个师的士兵调到同省另一个师
  U.transferSoldiersToDivision = function (state, fromDiv, toDiv, soldierIds) {
    const set = new Set(soldierIds);
    const moved = [];
    for (const sq of U.squadsOf(fromDiv)) {
      const keep = [];
      for (const s of sq.soldiers) { if (set.has(s.id)) moved.push(s); else keep.push(s); }
      sq.soldiers = keep;
    }
    if (!moved.length) return 0;
    let platoon = null;
    for (const r of toDiv.regiments) for (const b of r.battalions) for (const c of b.companies) for (const pl of c.platoons) { if (!platoon) platoon = pl; }
    if (!platoon) return 0;
    const countTypes = {};
    for (const s of moved) countTypes[s.type] = (countTypes[s.type] || 0) + 1;
    const type = Object.keys(countTypes).sort((a, b) => countTypes[b] - countTypes[a])[0] || 'infantry';
    platoon.squads.push({ id: U.nextId(state, 'q'), type, soldiers: moved });
    U.pruneDivision(fromDiv);
    U.pruneDivision(toDiv);
    return moved.length;
  };

  U.newSquad = function (state, type, count) {
    const ut = SW.UNIT_TYPES[type];
    const soldiers = [];
    const n = count || ut.squadSize;
    for (let i = 0; i < n; i++) soldiers.push({ id: U.nextId(state, 's'), type, equipped: true });
    return { id: U.nextId(state, 'q'), type, soldiers };
  };

  // 计算编制层级节点中心位置（世界坐标）
  U.nodePositions = function (state, div) {
    const regOff = [[-33, -6], [33, 6]];
    const bnOff = [[-17, -12], [17, 12]];
    const coOff = [[-10, -8], [10, 8]];
    const plOff = [[-7, -5], [7, 5]];
    const sqOff = [[-5.5, -2.5], [5.5, 2.5]];
    const res = { division: { x: div.x, y: div.y, node: div }, regiments: [], battalions: [], companies: [], platoons: [], squads: [] };
    let ri = 0;
    for (const r of div.regiments) {
      const ro = regOff[ri % regOff.length];
      const rc = { x: div.x + ro[0], y: div.y + ro[1], node: r, idx: ri };
      res.regiments.push(rc);
      let bi = 0;
      for (const b of r.battalions) {
        const bo = bnOff[bi % bnOff.length];
        const bc = { x: rc.x + bo[0], y: rc.y + bo[1], node: b, idx: bi };
        res.battalions.push(bc);
        let ci = 0;
        for (const c of b.companies) {
          const co = coOff[ci % coOff.length];
          const cc = { x: bc.x + co[0], y: bc.y + co[1], node: c, idx: ci };
          res.companies.push(cc);
          let pi = 0;
          for (const pl of c.platoons) {
            const po = plOff[pi % plOff.length];
            const pc = { x: cc.x + po[0], y: cc.y + po[1], node: pl, idx: pi };
            res.platoons.push(pc);
            let si = 0;
            for (const sq of pl.squads) {
              const so = sqOff[si % sqOff.length];
              const sc = { x: pc.x + so[0], y: pc.y + so[1], node: sq, idx: si };
              res.squads.push(sc);
              si++;
            }
            pi++;
          }
          ci++;
        }
        bi++;
      }
      ri++;
    }
    return res;
  };

  // 计算某个班的士兵位置（世界坐标）
  U.soldierPositions = function (squadCenter, squad) {
    const out = [];
    const n = squad.soldiers.length;
    if (squad.type !== 'infantry') {
      // 坦克、火炮、防空兵按纵队排列，避免车体重叠
      for (let i = 0; i < n; i++) {
        out.push({ x: squadCenter.x, y: squadCenter.y + (i - (n - 1) / 2) * 7.2, soldier: squad.soldiers[i] });
      }
    } else if (n <= 3) {
      for (let i = 0; i < n; i++) {
        out.push({ x: squadCenter.x + (i - (n - 1) / 2) * 4.8, y: squadCenter.y, soldier: squad.soldiers[i] });
      }
    } else {
      const cols = 3;
      const rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        out.push({
          x: squadCenter.x + (col - (cols - 1) / 2) * 4.8,
          y: squadCenter.y + (row - (rows - 1) / 2) * 5.4,
          soldier: squad.soldiers[i]
        });
      }
    }
    return out;
  };

  U.countByLevel = function (div) {
    const res = { division: 1, regiment: 0, battalion: 0, company: 0, platoon: 0, squad: 0, soldier: 0 };
    for (const r of div.regiments) {
      res.regiment++;
      for (const b of r.battalions) {
        res.battalion++;
        for (const c of b.companies) {
          res.company++;
          for (const pl of c.platoons) {
            res.platoon++;
            for (const s of pl.squads) { res.squad++; res.soldier += s.soldiers.length; }
          }
        }
      }
    }
    return res;
  };

  U.normalizeTemplate = function (squads) {
    // 保证总数为 32；多退少补到步兵
    const out = {};
    let sum = 0;
    for (const t of SW.UNIT_LIST) { out[t] = Math.max(0, Math.round(squads[t] || 0)); sum += out[t]; }
    while (sum > SW.DIVISION_SQUAD_SLOTS) {
      for (const t of ['infantry', 'tank', 'artillery', 'aa']) {
        if (sum <= SW.DIVISION_SQUAD_SLOTS) break;
        if (out[t] > 0) { out[t]--; sum--; }
      }
    }
    if (sum < SW.DIVISION_SQUAD_SLOTS) out.infantry += SW.DIVISION_SQUAD_SLOTS - sum;
    return out;
  };

  SW.Units = U;
})(window.SW);
