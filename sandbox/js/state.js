/* 《沙盘战争》对局状态：国家、初始军队、经济与模式转换 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const S = {};

  S.provinceEconomy = function (p) {
    let base = 0;
    for (const t of (p.tiles || [])) {
      const terrain = SW.TERRAIN[t.terrain] || SW.TERRAIN.plain;
      base += (t.econ || 0) * terrain.eco;
    }
    if (!p.tiles || !p.tiles.length) {
      const terrain = SW.TERRAIN[p.terrain] || SW.TERRAIN.plain;
      if (p.city) base += p.city.econ;
      for (const v of p.villages) base += v.econ;
      base *= terrain.eco;
    }
    const b = p.buildings || {};
    let add = 0;
    if (b.farm) add += 12 * b.farm;
    const hasPaddy = (p.tiles || []).some(t => t.terrain === 'paddy');
    if (b.canal) add += (hasPaddy ? 18 : 6) * b.canal;
    if (b.textile) add += 20 * b.textile;
    if (b.steel) add += 30 * b.steel;
    if (b.machine) add += 26 * b.machine;
    if (b.power) add += 34 * b.power;
    if (b.mine) add += (24 + ((p.terrain === 'mountain' || p.terrain === 'hill') ? 10 : 0)) * b.mine;
    if (b.port) add += 18 * b.port;
    if (b.bank) add += 14 * b.bank;
    return Math.round(base + add);
  };

  S.provinceYields = function (p) {
    // 被占领且未同化的土地拿不到经济
    if (p.owner === 'neutral' || p.owner === 'rebel') return false;
    if (p.coreOwner !== p.owner && p.assimilation < 60) return false;
    return true;
  };

  S.calcArmament = function (state, countryId) {
    const country = state.countries[countryId];
    if (!country) return 50;
    const meta = SW.countryById(countryId) || SW.NEUTRAL;
    let arm = 52 + ((meta.mods && meta.mods.armament) || 0);
    for (const p of state.world.provinces) {
      if (p.owner !== countryId) continue;
      const b = p.buildings || {};
      if (b.workshop) arm += 7 * b.workshop;
      if (b.steel) arm += 2 * b.steel;
      if (b.machine) arm += 2 * b.machine;
    }
    // 通讯与科技略增
    arm += (country.commLevel - 1) * 1.5;
    return Math.max(10, Math.min(100, Math.round(arm)));
  };

  S.recalcCountry = function (state, countryId) {
    const c = state.countries[countryId];
    if (!c) return;
    c.armament = S.calcArmament(state, countryId);
    // 军队数
    const divs = state.divisions.filter(d => d.countryId === countryId);
    const divMen = divs.reduce((s, d) => s + (d.men || 0), 0);
    let troops = 0;
    for (const p of state.world.provinces) if (p.owner === countryId) troops += p.troops || 0;
    c.totalMen = divMen;
    c.totalTroops = troops;
    c.divisionCount = divs.length;
  };

  S.provinceCount = function (state, countryId) {
    return state.world.provinces.filter(p => p.owner === countryId).length;
  };

  S.initCountry = function (state, meta, idx) {
    const c = {
      id: meta.id,
      name: meta.name,
      treasury: 5200 + (meta.id === 'donglan' ? 900 : meta.id === 'canglan' ? 500 : 0),
      support: meta.id === 'donglan' ? 72 : meta.id === 'beiyuan' ? 70 : meta.id === 'canglan' ? 67 : 64,
      taxRate: 22,
      commLevel: 1,
      maxAP: 100,
      ap: 100,
      retreatSetting: 35,
      roeRealFight: false,
      atWar: {},
      relations: {},
      warDeaths: [0, 0, 0],
      totalCasualties: 0,
      totalKills: 0,
      armament: 52,
      nextDivisionNo: 1,
      confirmed: false,
      lastIncome: 0,
      lastUpkeep: 0,
      lastReport: null
    };
    for (const other of SW.COUNTRIES) if (other.id !== meta.id) c.relations[other.id] = 0;
    state.countries[meta.id] = c;
    return c;
  };

  S.create = function (opts) {
    opts = opts || {};
    const seed = opts.seed || 20261224;
    const world = SW.generateWorld(seed);
    const state = {
      seed,
      mode: 'block', // 本作只开放地块兵力模式（《文明时代2》式）
      turn: 1,
      dayIndex: 1,
      daysPerTurn: opts.daysPerTurn || 1,
      phase: 'planning',
      nextId: 1000,
      rng: SW.makeRng(seed + 424242),
      world,
      countries: {},
      divisions: [],
      orders: [],
      players: [],
      humanCountries: [],
      activePlayer: 'p1',
      report: null,
      log: [],
      winner: null,
      pendingEvents: [],
      highlights: [],
      chats: {},
      chatUnread: {},
      layerConfig: JSON.parse(JSON.stringify(SW.DEFAULT_LAYER_CONFIG)),
      stats: { battles: 0, bombs: 0, uprisings: 0, occupations: 0 }
    };
    SW.COUNTRIES.forEach((m, i) => S.initCountry(state, m, i));

    // 玩家
    const p1Country = opts.p1 || 'canglan';
    const hotseat = !!opts.hotseat;
    state.players = [{ id: 'p1', countryId: p1Country, type: 'human', confirmed: false }];
    if (hotseat) {
      const p2Country = opts.p2 || SW.COUNTRIES.map(c => c.id).find(id => id !== p1Country);
      state.players.push({ id: 'p2', countryId: p2Country, type: 'human', confirmed: false });
      state.humanCountries = [p1Country, p2Country];
    } else {
      state.humanCountries = [p1Country];
    }
    state.activePlayer = 'p1';

    // 初始化经济/装配率
    for (const c of SW.COUNTRIES) S.recalcCountry(state, c.id);

    // 初始建筑
    const rngB = SW.makeRng(seed + 991);
    for (const p of world.provinces) {
      p.buildings = {};
      if (p.capital) {
        p.buildings = { fort: 1, barracks: 1, workshop: 1, school: 1, bank: 1 };
      } else if (p.owner !== 'neutral') {
        if (rngB.chance(0.55)) p.buildings.farm = 1;
        const hasPaddy = (p.tiles || []).some(t => t.terrain === 'paddy');
        if (hasPaddy && rngB.chance(0.6)) p.buildings.canal = 1;
        if ((p.terrain === 'mountain' || p.terrain === 'hill') && rngB.chance(0.55)) p.buildings.mine = 1;
        if (rngB.chance(0.3)) p.buildings.textile = 1;
        if (rngB.chance(0.22)) p.buildings.fort = 1;
        if (rngB.chance(0.25)) p.buildings.school = 1;
        if (rngB.chance(0.2)) p.buildings.hospital = 1;
      }
    }
    // 初始军队：地块兵力（各省汇总数字）
    for (const p of world.provinces) {
      const h = SW.hash2(Math.round(p.cx), Math.round(p.cy));
      if (p.owner === 'neutral') p.troops = 450 + Math.floor(h * 650);
      else if (p.capital) p.troops = 7000 + Math.floor(h * 2000);
      else p.troops = 1800 + Math.floor(h * 2000);
      p.equipRate = 0;
    }
    // 地块模式不需要师级编制
    state.divisions = [];
    for (const c of SW.COUNTRIES) S.recalcCountry(state, c.id);
    S.log(state, 0, '开局', `景和元年正月，神州大地群雄并起，${SW.countryMeta(p1Country).name} 整军经武，天下暗流涌动。`);
    return state;
  };

  S.spawnDivision = function (state, countryId, provinceId, squads, opts) {
    opts = opts || {};
    const c = state.countries[countryId];
    const no = c ? (c.nextDivisionNo = (c.nextDivisionNo || 1)) : 1;
    if (c) c.nextDivisionNo = no + 1;
    const div = SW.Units.createDivision(state, countryId, provinceId, squads, Object.assign({
      name: `第${no}师`,
      slot: SW.Units.divisionsInProvince(state, provinceId, countryId).length
    }, opts));
    SW.Units.refreshDivision(div);
    return div;
  };

  S.log = function (state, countryId, type, text) {
    state.log.push({ turn: state.turn, countryId, type, text });
    if (state.log.length > 400) state.log.shift();
  };

  S.atWar = function (state, a, b) {
    const ca = state.countries[a];
    return !!(ca && ca.atWar && ca.atWar[b]);
  };

  S.setWar = function (state, a, b) {
    if (a === b) return;
    const ca = state.countries[a], cb = state.countries[b];
    if (!ca || !cb) return;
    if (a === 'neutral' || b === 'neutral' || a === 'rebel' || b === 'rebel') return;
    ca.atWar[b] = true; cb.atWar[a] = true;
  };

  S.setPeace = function (state, a, b) {
    const ca = state.countries[a], cb = state.countries[b];
    if (!ca || !cb) return;
    if (ca.atWar) delete ca.atWar[b];
    if (cb.atWar) delete cb.atWar[a];
    ca.relations[b] = Math.min(30, (ca.relations[b] || 0) + 20);
    cb.relations[a] = Math.min(30, (cb.relations[a] || 0) + 20);
  };

  S.dateParts = function (state) {
    const total = state.dayIndex - 1;
    const year = 1 + Math.floor(total / 360);
    const rem = total % 360;
    const month = 1 + Math.floor(rem / 30);
    const day = 1 + (rem % 30);
    const yearNames = ['元', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return { year, month, day, text: `${SW.DATE_ERA}${yearNames[year - 1] || year}年 ${month}月${day}日` };
  };

  S.currentPlayer = function (state) {
    return state.players.find(p => p.id === state.activePlayer) || state.players[0];
  };

  S.countryArmamentText = function (state, countryId) {
    return Math.round(state.countries[countryId].armament || 0) + '%';
  };

  // 模式切换时的兵力换算
  S.convertMode = function (state, toMode) {
    if (state.mode === toMode) return;
    const block = toMode === 'block';
    if (block) {
      // 实体 → 地块：每个师按 人数 × 10 折算为兵力，驻留在所在省份（若在外国则移回最近本国省）
      for (const p of state.world.provinces) p.troops = 0;
      for (const div of state.divisions) {
        let p = state.world.byId.get(div.provinceId);
        const c = state.countries[div.countryId];
        if (!p || p.owner !== div.countryId) {
          // 找最近本国省份
          const own = state.world.provinces.filter(q => q.owner === div.countryId);
          if (own.length) {
            p = own.reduce((best, q) => {
              const d = Math.hypot(q.cx - div.x, q.cy - div.y);
              const bd = Math.hypot(best.cx - div.x, best.cy - div.y);
              return d < bd ? q : best;
            }, own[0]);
          }
        }
        if (p) {
          const armArm = div.armament || 0.5;
          p.troops = (p.troops || 0) + Math.round((div.men || 0) * 10);
          p.equipRate = Math.round(((p.equipRate || 0) * (p.troops - (div.men || 0) * 10) + armArm * 100 * (div.men || 0) * 10) / Math.max(1, p.troops));
        }
      }
      // 各国首都至少留一点兵
      for (const meta of SW.COUNTRIES) {
        const own = state.world.provinces.filter(p => p.owner === meta.id);
        const cap = own.find(p => p.capital) || own[0];
        if (cap && !cap.troops) cap.troops = 1200;
      }
      state.divisions = [];
    } else {
      // 地块 → 实体：按 1600 兵力折成一个步兵师
      for (const p of state.world.provinces) {
        if (!p.troops || p.owner === 'neutral' || p.owner === 'rebel') { p.troops = 0; continue; }
        const n = Math.max(1, Math.min(4, Math.round(p.troops / 1600)));
        p.troops = 0;
        const inf = SW.TEMPLATES[0];
        for (let i = 0; i < n; i++) {
          S.spawnDivision(state, p.owner, p.id, inf.squads, { templateId: inf.id, templateName: inf.name });
        }
      }
      // 清理外国的残余兵力：并入最近本国省
      for (const p of state.world.provinces) p.troops = 0;
      for (const d of state.divisions) SW.Units.refreshDivision(d);
    }
    state.mode = toMode;
    state.orders = [];
    state.players.forEach(pl => { pl.confirmed = false; });
    for (const c of SW.COUNTRIES) {
      const cs = state.countries[c.id];
      if (cs) { cs.ap = cs.maxAP; S.recalcCountry(state, c.id); }
    }
    S.log(state, 0, 'system', `已切换为「${block ? '地块兵力模式' : '实体沙盘模式'}」，兵力已自动换算。`);
  };

  S.ownerLabel = function (ownerId) {
    return SW.countryMeta(ownerId).name;
  };

  SW.State = S;
})(window.SW);
