/* 《沙盘战争》像素美术：所有单位、建筑、地形、图标、国旗全部由代码手绘像素画 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  const OUT = '#14140f';
  const DEFS = {};
  const CACHE = {};
  const URL_CACHE = {};

  function def(name, rows, palette, meta) {
    DEFS[name] = { rows, palette, meta: meta || {} };
  }

  function resolveColor(val, variant) {
    if (typeof val === 'string' && val.charAt(0) === '@') {
      const meta = SW.countryMeta(variant);
      const field = val.slice(1);
      return meta[field] || '#888888';
    }
    return val;
  }

  function build(name, variant) {
    const d = DEFS[name];
    if (!d) {
      // 缺失精灵：画一个品红占位方块，方便发现问题
      const c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const x = c.getContext('2d'); x.fillStyle = '#ff00ff'; x.fillRect(0, 0, 8, 8);
      return c;
    }
    let w = 0;
    for (const row of d.rows) w = Math.max(w, row.length);
    const h = d.rows.length;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = d.rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row.charAt(x);
        if (ch === '.' || ch === ' ') continue;
        let col = d.palette[ch];
        if (col === undefined && ch === 'o') col = OUT;
        if (col === undefined) continue;
        col = resolveColor(col, variant);
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return canvas;
  }

  const Sprites = {
    get(name, variant) {
      const key = name + '|' + (variant || '');
      if (!CACHE[key]) CACHE[key] = build(name, variant);
      return CACHE[key];
    },
    dataURL(name, variant, scale) {
      scale = scale || 2;
      const key = name + '|' + (variant || '') + '|' + scale;
      if (!URL_CACHE[key]) {
        const src = this.get(name, variant);
        const c = document.createElement('canvas');
        c.width = src.width * scale; c.height = src.height * scale;
        const x = c.getContext('2d');
        x.imageSmoothingEnabled = false;
        x.drawImage(src, 0, 0, c.width, c.height);
        URL_CACHE[key] = c.toDataURL('image/png');
      }
      return URL_CACHE[key];
    },
    // 以逻辑像素尺寸绘制：x,y 为中心点，px 为每个逻辑像素的屏幕像素
    draw(ctx, name, cx, cy, px, variant, alpha) {
      const s = this.get(name, variant);
      const w = s.width * px, h = s.height * px;
      const oldSmooth = ctx.imageSmoothingEnabled;
      const oldAlpha = ctx.globalAlpha;
      ctx.imageSmoothingEnabled = false;
      if (alpha !== undefined) ctx.globalAlpha = oldAlpha * alpha;
      ctx.drawImage(s, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
      ctx.globalAlpha = oldAlpha;
      ctx.imageSmoothingEnabled = oldSmooth;
    },
    size(name) {
      const d = DEFS[name];
      if (!d) return { w: 8, h: 8 };
      let w = 0; for (const row of d.rows) w = Math.max(w, row.length);
      return { w, h: d.rows.length };
    },
    has(name) { return !!DEFS[name]; }
  };
  SW.Sprites = Sprites;

  /* ============================ 单位 ============================ */

  def('soldier', [
    '...oooooo...',
    '..ohhhhhho..',
    '..ohHHhhho..',
    '..ohssssho..',
    '..ohsessho..',
    '..ohssssho..',
    '...osssso...',
    '..oobbbboo..',
    '.oBbbbbbbBo.',
    '.oBbgggbbBo.',
    '.oBbgggbBbo.',
    '..obbbbbbo..',
    '..oppppppo..',
    '..oppooppo..',
    '..okko.okko.',
    '..okko.okko.'
  ], {
    h: '#5d6b3c', H: '#8a9a5c', s: '#d8a87e', S: '#b4855e', e: '#1e1a14',
    b: '@color', B: '@dark', p: '#4b4a3c', k: '#2a2419', g: '#6f6f66'
  }, { kind: 'unit' });

  // 持枪侧影（另一姿态，增加单兵层次）
  def('soldier2', [
    '...oooooo...',
    '..ohhhhhho..',
    '..ohHHhhho..',
    '..ohssssho..',
    '..ohsessho..',
    '..ohssssho..',
    '...osssso...',
    '..oobbbboo..',
    '.oBbbbbbbBo.',
    '.oBbbbbbbBgo',
    '.oBbbbbbbBgo',
    '..obbbbbbo..',
    '..oppppppo..',
    '..oppooppo..',
    '..okko.okko.',
    '..okko.okko.'
  ], {
    h: '#5d6b3c', H: '#8a9a5c', s: '#d8a87e', S: '#b4855e', e: '#1e1a14',
    b: '@color', B: '@dark', p: '#4b4a3c', k: '#2a2419', g: '#8a7a52'
  }, { kind: 'unit' });

  def('tank', [
    '........................',
    '.......ooooooooo........',
    '......ogggggggggo.......',
    '.....ogGGGGGGGGGgo......',
    '.....ogggggggggggooo....',
    '....ooYYYYYYYYYYYggggoo.',
    '...oyYYYYYYYYYYYYYooo...',
    '..oyYYYYYYYYYYYYYYyo....',
    '..oYYYYYYYYYYYYYYYYo....',
    '.ootttoooottttooooottoo.',
    '.otTTTttootTTTttooTTTto.',
    '.oooooo..oooooo..ooooo..'
  ], {
    g: '#7c8a5a', G: '#a9b684', Y: '#5f6e45', y: '#3e4a2d', t: '#2f2f28', T: '#55554a'
  }, { kind: 'vehicle' });

  def('artillery', [
    '....................',
    '..............oooo..',
    '.............oggggo.',
    '............oggggo..',
    '...........oggggo...',
    '....oo....oggggo....',
    '...oggo..oggggo.....',
    '..oyyyyggggggo......',
    '.oyYYYYYYggo........',
    '.oyYYYYYYYo.........',
    '..oyyyyyyo..ooo.....',
    '...oyyyyo..owwwo....',
    '...oooooo..owwwo....',
    '............ooo.....'
  ], {
    g: '#78865a', G: '#a7b584', o: '#14140f', y: '#4e5a3a', Y: '#6d7c50', w: '#8a6a45'
  }, { kind: 'unit' });

  def('aa', [
    '................',
    '.......ooooo....',
    '......ogggggo...',
    '.....oggggggo...',
    '....oggggggo....',
    '....ogggggo.....',
    '...oogggggo.....',
    '..oyYyggggo.....',
    '.oyYYYyyoo......',
    '.oyYYYyo........',
    '..oyyyyo..oo....',
    '..oyyyyo.owwo...',
    '...oooo..owwo...',
    '..........oo....'
  ], {
    g: '#7d8c60', G: '#aebd8e', y: '#566140', Y: '#7b8a5a', w: '#6e5638'
  }, { kind: 'unit' });

  def('bomber', [
    '..........................',
    '...........oooo...........',
    '...........oggo...........',
    '..........ooggoo..........',
    '.........oggggggo.........',
    'oo......ogggggggg......oo.',
    'oyooooooggggggggggoooooyo.',
    '.oyYYYYYYYYYYYYYYYYYYYYyo.',
    '..ooyyyyggggggggggyyyyoo..',
    '........oggggggggo........',
    '.........ooggggoo.........',
    '...........oooo...........'
  ], {
    g: '#87937a', G: '#c1c9b4', y: '#5e6b55', Y: '#9aa68a'
  }, { kind: 'air' });

  /* ============================ 建筑 ============================ */

  def('capital', [
    '............oo..............',
    '...........offo.............',
    '...........offo.............',
    '............oo..............',
    '...........osso.............',
    '..........oswwso............',
    '.........oswwwwso...........',
    '........oswwwwwwso..........',
    '.......oswwwwwwwwso.........',
    '......oSSSSSSSSSSSSo........',
    '.....orrrrrrrrrrrrrro.......',
    '....orRRRRRRRRRRRRRRro......',
    '...oSSSSSSSSSSSSSSSSSSo.....',
    '..oWwSwWwSwWwSwWwSwWwo......',
    '..oWwSwWwSwWwSwWwSwWwo......',
    '..oWwSwWwSwWwSwWwSgggo......',
    '..oWwSwWwSwWwSwWwSwWwo......',
    '..oSSSSSSSSSSSSSSSSSSo......',
    '.ossssssssssssssssssssso....',
    '.ooooooooooooooooooooooo....'
  ], {
    o: '#14140f', f: '#b23b32', s: '#c2b9a0', S: '#8d8570', w: '#d8cfb4', r: '#9a5238', R: '#6d3524', W: '#e0d7bd', g: '#f0cf6e'
  }, { kind: 'building' });

  def('government', [
    '.......oo.......',
    '......offo......',
    '......offo......',
    '.......oo.......',
    '......osso......',
    '.....oswwso.....',
    '....oswwwwso....',
    '...oSSSSSSSSo...',
    '..orrrrrrrrrro..',
    '.orRRRRRRRRRRro.',
    '.oSSSSSSSSSSSSo.',
    '.owWwWwWwWwWwwo.',
    '.owWwWwWwWwWwwo.',
    '.oSSSSSSSSSSSSo.',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', f: '#b23b32', s: '#b9b099', S: '#8a8270', w: '#d2c8ac', r: '#9a5a3e', R: '#6d3a27', W: '#e2d9bf'
  }, { kind: 'building' });

  def('city', [
    '.....oo...........',
    '....orroo...oo....',
    '...orrRroo.orro...',
    '...orrRrro.orrro..',
    '..oowwwwoo.owwwwo.',
    '..owgwwgow.owgwwo.',
    '..owwwwwow.owwwwwo',
    '..owgwwgow.owgwwgo',
    '..owwwwwwo.owwwwwwo',
    '..owgwwgwo.ossssso',
    '..owwwwwwo.ossssso',
    '..oooooooo.ooooooo'
  ], {
    o: '#14140f', r: '#9a5a3e', R: '#6b3a27', w: '#cbbf9f', g: '#efcf72', s: '#9a927c'
  }, { kind: 'building' });

  def('village', [
    '....oooo....',
    '...orrrro...',
    '..orrrrrro..',
    '.orrrrrrrro.',
    '.owwwwwwwwo.',
    '.owgwwwwgwo.',
    '.owwwddwwwo.',
    '.owwwddwwwo.',
    '.oooooooooo.'
  ], {
    o: '#14140f', r: '#9a5a3e', w: '#c9bc9c', g: '#e8c76a', d: '#4a3626'
  }, { kind: 'building' });

  def('paddy', [
    'PPPPPPPPPPPPPP',
    'PppPppPppPppPp',
    'PppPppPppPppPp',
    'PPPPPPPPPPPPPP',
    'ppPppPppPppPpp',
    'ppPppPppPppPpp',
    'PPPPPPPPPPPPPP',
    'PppPppPppPppPp',
    'PPPPPPPPPPPPPP'
  ], {
    P: '#a8b95e', p: '#7f9344'
  }, { kind: 'terrain' });

  def('tree', [
    '...oo...',
    '..oGGo..',
    '.oGGGGo.',
    'oGGgGGGo',
    'oGgGGGGo',
    '.oGGGGo.',
    '..oGGo..',
    '...oo...',
    '...ww...',
    '...ww...'
  ], {
    o: '#17210f', G: '#5f7d43', g: '#8fa55f', w: '#5d462c'
  }, { kind: 'terrain' });

  def('mountain', [
    '........oo........',
    '.......oDDo.......',
    '......oDDsDo......',
    '.....oDDssDDo.....',
    '....oDDssssDDo....',
    '...oDDssWsssDDo...',
    '..oDDsssWWssssDo..',
    '.oDDssssWWsssssDo.',
    'oDDDssssWWssssssDo',
    'oDDDsssssWssssssDo',
    'oooooooooooooooooo'
  ], {
    o: '#14140f', D: '#6a675e', s: '#8f8c80', W: '#d9d6c9'
  }, { kind: 'terrain' });

  /* --- 军事建筑 --- */
  def('fort', [
    '.....oooooo.....',
    '...oowwwwwwoo...',
    '..owwsssssswoo..',
    '.owsssssssssswo.',
    '.osssssssssssso.',
    'owwwwwwwwwwwwwwo',
    'osssgssssssgssso',
    'osssssddssssssso',
    'owwwwwddwwwwwwwo',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', w: '#b8ae95', s: '#8f8875', d: '#3a3024', g: '#e8c76a'
  }, { kind: 'building' });

  def('line', [
    '.oo..oo..oo..oo.',
    'ossoossoossoosso',
    'osssssssssssssso',
    'oSSSSSSSSSSSSSSo',
    '.oooooooooooooo.',
    '..oo...oo...oo..',
    '.oSSs.oSSs.oSSs.',
    '.oooo.oooo.oooo.'
  ], {
    o: '#14140f', s: '#b2a68a', S: '#7e735e'
  }, { kind: 'building' });

  def('barracks', [
    '.....oo.....',
    '....orro....',
    '...orrro....',
    '..orrrrro...',
    '.orrrrrrro..',
    '.owwwwwwwwoo',
    '.owgwwwgwwoo',
    '.owwddwwwwwo',
    '.ooooooooooo'
  ], {
    o: '#14140f', r: '#7c6a4a', w: '#b9ad8f', g: '#e8c76a', d: '#3a3024'
  }, { kind: 'building' });

  def('camp', [
    '....oo....oo....',
    '...orro..orro...',
    '..orRro..orRro..',
    '.orRRro..orRRro.',
    '.owwwwo..owwwwo.',
    '.owwwwo..owwwwo.',
    '.owddwo..owddwo.',
    '.oooooo..oooooo.',
    '..oSSSo..oSSSo..'
  ], {
    o: '#14140f', r: '#6f7d4a', R: '#4b5730', w: '#c2b795', d: '#3a3024', S: '#8c8168'
  }, { kind: 'building' });

  def('artillery_tower', [
    '......oooo......',
    '.....oggggo.....',
    '....oggggggo....',
    '...oggggggo.....',
    '...ogggggo......',
    '..oogggggo......',
    '.ossyggggo......',
    '.osssyyoo.......',
    'ossSsssso.......',
    'osssssssoooo....',
    'oSsssssssssso...',
    '.oooooooooooo...'
  ], {
    o: '#14140f', g: '#7d8c60', s: '#a9a18b', S: '#736d5c', y: '#566140'
  }, { kind: 'building' });

  def('aa_tower', [
    '.....oooo.....',
    '....oggggo....',
    '...oggggggo...',
    '..ooggggggo...',
    '..osygggggo...',
    '..ossyggo.....',
    '..ossSssso....',
    '..ossssssso...',
    '.oSSSSSSSSso..',
    '.osssssssssoo.',
    '.ossssssssso..',
    '.ooooooooooo..'
  ], {
    o: '#14140f', g: '#7d8c60', s: '#aaa28c', S: '#6e6858', y: '#566140'
  }, { kind: 'building' });

  def('workshop', [
    '....oo........',
    '....oc..oo....',
    '....oc.orro...',
    '.oooocorrro...',
    'owwwwwwwwwwo..',
    'owggwwwwggwoo.',
    'owwwwwwwwwwwo.',
    'owwsgswwsgswo.',
    'owwwwwwwwwwwo.',
    'ossssssssssso.',
    '.ooooooooooo..'
  ], {
    o: '#14140f', c: '#8c8370', r: '#7a4a36', w: '#b8ae96', g: '#efcf72', s: '#7d8690'
  }, { kind: 'building' });

  /* --- 经济建筑 --- */
  def('farm', [
    '..oo....oo....',
    '.orro..orrro..',
    'owwwwo.owwwwo.',
    'owddwo.owddwo.',
    '.oooo..ooooo..',
    'PPPPPPPPPPPPPP',
    'PppPppPppPppPp',
    'PPPPPPPPPPPPPP',
    'ppPppPppPppPpp'
  ], {
    o: '#14140f', r: '#9a5a3e', w: '#c9bc9c', d: '#4a3626', P: '#a8b95e', p: '#7f9344'
  }, { kind: 'building' });

  def('canal', [
    '..oo........oo..',
    '.owwo......owwo.',
    '.owwo.oooo.owwo.',
    '.owwoobbboooowwo',
    '..ooooobbboooo..',
    '....obbbbbbo....',
    '...obbbbbbbbo...',
    '..obbbbbbbbbbo..',
    '..oooooooooooo..'
  ], {
    o: '#14140f', w: '#9a907a', b: '#4d7fa3'
  }, { kind: 'building' });

  def('textile', [
    '....oo........',
    '...orro.......',
    '..orrrooo.....',
    '..owwwwwwooo..',
    '..owgwwgwwwo..',
    '..owwwwwwwwwo.',
    '..owgwwgwwgwo.',
    '..owwwwwwwwwo.',
    '..ossssssssso.',
    '...oooooooooo.'
  ], {
    o: '#14140f', r: '#8a5238', w: '#cfc3a4', g: '#efcf72', s: '#8f8875'
  }, { kind: 'building' });

  def('steel', [
    '.....oo....oo...',
    '.....oc....oc...',
    '..oo.oc....oc...',
    '.orrooc...roco..',
    'owwwwwwwwwwwwwwo',
    'owggwwwwwwwwwgwo',
    'owwwwwwwwwwwwwwo',
    'owsssswwwwsssswo',
    'owsssswwwwsssswo',
    'ossssssssssssso.',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', c: '#6f6f66', r: '#7a3f2c', w: '#a8a28f', g: '#efcf72', s: '#6b7278'
  }, { kind: 'building' });

  def('machine', [
    '....oo..........',
    '....oc...oooo...',
    '..oooc..osssso..',
    '.osssssoosggsso.',
    'owwwwwwwwwwwwwwo',
    'owggwwwwwwwwggwo',
    'owwwwwwwwwwwwwwo',
    'owssgwwwggwwsswo',
    'owwwwwwwwwwwwwwo',
    'osssssssssssssso',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', c: '#6f6f66', s: '#8b9298', g: '#efcf72', w: '#b2ab95'
  }, { kind: 'building' });

  def('power', [
    '.....oo...oo....',
    '....oc...oc.....',
    '....oc...oc.....',
    '...ooc..ooc.....',
    '..oowwooowwo....',
    '.owwwwwwwwwwwo..',
    'owwgwwwwwwwwgwo.',
    'owwwwwwwwwwwwo..',
    'owssswwwwssswo..',
    'ossssssssssssso.',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', c: '#8e8e82', w: '#b0a992', g: '#f0d36e', s: '#77705f'
  }, { kind: 'building' });

  def('mine', [
    '....oo..........',
    '...oDDo.........',
    '..oDDsDo..oo....',
    '.oDDssDDoowwo...',
    'oDDsssDDoowwo...',
    'oDDssssDDoowwwo.',
    'oDDsssDDDDowwwo.',
    'oDDDsssDDDooo...',
    'osssssssssssso..',
    '.ooooooooooooo..'
  ], {
    o: '#14140f', D: '#6a675e', s: '#9a9688', w: '#6e5638'
  }, { kind: 'building' });

  def('port', [
    '......oo........',
    '.....orro.......',
    '....orrrro......',
    '...owwwwwwo.....',
    '...owgwwgwo..oo.',
    '...owwwwwwo.oow.',
    '.ooooooooooooww.',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', r: '#8a5238', w: '#c8bc9c', g: '#efcf72', b: '#3f6f96'
  }, { kind: 'building' });

  def('bank', [
    '.....oooooo.....',
    '....osssssso....',
    '...oswwwwwwso...',
    '..osssssssssso..',
    '.oswswwswwswwso.',
    '.owsssssssssswo.',
    '.owsgssssssgswo.',
    '.owsssssssssswo.',
    '.osssssssssssso.',
    '.oooooooooooooo.'
  ], {
    o: '#14140f', s: '#b1a88f', w: '#d9cfb2', g: '#e8c76a'
  }, { kind: 'building' });

  def('school', [
    '....oo..........',
    '...orro.........',
    '..orrrro..oo....',
    '..owwwwo.orro...',
    '..owgwwgowwwwo..',
    '..owwwwwwwwwwo..',
    '..owgwwgwwwwwo..',
    '..owwwwwwwwwwo..',
    '..osssssssssso..',
    '...ooooooooo....'
  ], {
    o: '#14140f', r: '#8a5238', w: '#d2c7a8', g: '#efcf72', s: '#8b846f'
  }, { kind: 'building' });

  def('hospital', [
    '.....oooooo.....',
    '....owwwwwwo....',
    '...owwwrrwwwo...',
    '..owwwrrrrwwwo..',
    '..owwwrrrrwwwo..',
    '..owwwwwwwwwwo..',
    '..owwwrrwwwwwo..',
    '..owwwrrwwwwwo..',
    '..osssssssssso..',
    '...oooooooooo...'
  ], {
    o: '#14140f', w: '#d6d0be', r: '#b23b32', s: '#8c8674'
  }, { kind: 'building' });

  /* ============================ UI 像素图标 ============================ */

  def('ico_coin', [
    '....oooooo....',
    '...oyyyyyyo...',
    '..oyyYYYYyyo..',
    '.oyyYYooYYyyo.',
    '.oyyYo..oYyyo.',
    '.oyyYYooYYyyo.',
    '.oyyyYYYYyyyo.',
    '.oyyyYYYYyyyo.',
    '..oyyyyyyyyo..',
    '...oyyyyyyo...',
    '....oooooo....'
  ], { o: '#14140f', y: '#b8892f', Y: '#f0d37a' });

  def('ico_ap', [
    '....oooooo....',
    '...oaaaaaao...',
    '..oaAAaaAAao..',
    '..oAaaaaaaAo..',
    '..oAaoaaaAAo..',
    '...oAAaaaao...',
    '....oAAaao....',
    '....oAaaao....',
    '...oAAaaaao...',
    '..oAaaaaaaAo..',
    '..oAaaaaaaAo..',
    '..oAAAAAAAAo..',
    '...oooooooo...'
  ], { o: '#14140f', a: '#3f5f7a', A: '#a6d0ec' });

  def('ico_man', [
    '....oooooo....',
    '...oGGGGGGo...',
    '..oGGGGGGGGo..',
    '.oGGGGGGGGGGo.',
    '.oooooooooooo.',
    '..oSSSSSSSSo..',
    '..osssssssso..',
    '...osssssso...',
    '....oooooo....',
    '..oobbbbbboo..',
    '.oBbbbbbbbbBo.',
    '.oBbbbbbbbbBo.',
    '..obbbbbbbbo..'
  ], { o: '#14140f', G: '#6e7f52', S: '#d8a87e', s: '#b4855e', b: '#5a6a4a', B: '#3c4830' });

  def('ico_support', [
    '....oooooo....',
    '...oyyyyyyo...',
    '..oyYYYYYYyo..',
    '..oyYYooYYyo..',
    '.oyyYYooYYyyo.',
    '.oyyYYYYYYyyo.',
    '..oyyYYYYyyo..',
    '...oyyYYyyo...',
    '....oyYYyo....',
    '.....oYYo.....',
    '......oo......'
  ], { o: '#14140f', y: '#b8892f', Y: '#f4dd8a' });

  def('ico_tax', [
    '......oo......',
    '.....oSSSo....',
    '....oSSSSSo...',
    '.ooooooSsoooo.',
    'oSssssssssssSo',
    'oSsSSSSSSSSsSo',
    '.oSssssssssSo.',
    '..oSSSSSSSSo..',
    '...oXSSSSXo...',
    '...oXXooXXo...',
    '...ooo..ooo...'
  ], { o: '#14140f', S: '#9a927c', s: '#d6ccb2', X: '#2a2720' });

  def('ico_comm', [
    '......oo......',
    '.....oSSSo....',
    '....oSooSo....',
    '....oSooSo....',
    '...ooSSoSSo...',
    '..o.oSSSSSo.o.',
    '.o..oSSSSSo..o',
    'o...oSSSSSo...o',
    '.....oSSSo.....',
    '.....oSSSo.....',
    '....ooSSSoo....',
    '...oSSSSSSSo...',
    '...ooooooooo...'
  ], { o: '#14140f', S: '#a9a18b' });

  def('ico_arm', [
    '......oo......',
    '.....oSSSo....',
    '....oSTTSo....',
    '...oSToTTSo...',
    '..oSTooTTTSo..',
    '..oSooTTTTo...',
    '...ooTTTTo....',
    '...oTTTTo.....',
    '..oTTTo.......',
    '..oTTo........',
    '..ooo.........'
  ], { o: '#14140f', S: '#d0d6d8', T: '#8b969c' });

  def('ico_sword', [
    '........oooo..',
    '.......oSSSo..',
    '......oSSSo...',
    '.....oSSSo....',
    '....oSSSo.....',
    '...oSSSo......',
    '..oSSSo.......',
    '.oXoSo........',
    '..oXXo........',
    '.oXoXo........',
    '..o.oXo.......',
    '.....oo.......'
  ], { o: '#14140f', S: '#d0d6d8', X: '#b8892f' });

  def('ico_shield', [
    '..oooooooooo..',
    '.oSSSSSSSSSSo.',
    '.oSSsSSSSsSSo.',
    '.oSSSsSSsSSSo.',
    '.oSSSSssSSSSo.',
    '..oSSSSSSSSo..',
    '..oSSSSSSSSo..',
    '...oSSSSSSo...',
    '....oSSSSo....',
    '.....oSSSo....',
    '......oSo.....',
    '.......o......'
  ], { o: '#14140f', S: '#7d8790', s: '#c7d0d6' });

  def('ico_move', [
    '........oo....',
    '.......oYYo...',
    '......oYYYYo..',
    '.....oYYYYYYo.',
    '....oYYYYYYYYo',
    '...oYYYYYYYoo.',
    '..oYYYYYYYo...',
    '.oYYYoooYYo...',
    '.oYoo...oYo...',
    '.oo......oo...'
  ], { o: '#14140f', Y: '#d9c06c' });

  def('ico_bomb', [
    '.....oo.......',
    '....oXXo......',
    '...oXbbo......',
    '..oXbbbbo.....',
    '..obbbbbbo....',
    '.obbbbbbbbo...',
    '.obbbbbbbbo...',
    '.obbbbbbbbo...',
    '..obbbbbbo....',
    '...obbbbo.....',
    '....oooo......'
  ], { o: '#14140f', X: '#b8892f', b: '#3b3d3a' });

  def('ico_map', [
    '..oooooooooo..',
    '.oGGGGwwWWWGo.',
    '.oGGGGwwWWWGo.',
    '.oGgGGwwWWWGo.',
    '.oGGGGwwWWWGo.',
    '.oGGGGwwWWWGo.',
    '.oGgGGwwWWWGo.',
    '.oGGGGwwWWWGo.',
    '.oGGGGwwWWWGo.',
    '..oooooooooo..'
  ], { o: '#14140f', G: '#7a8b58', w: '#c2b895', W: '#8b8062', g: '#5f6e45' });

  def('ico_gear', [
    '.....oo.oo....',
    '....oSSSoSSo..',
    '...oSSSSSSSo..',
    '..ooSSSSSSSoo.',
    '.oSSSSSSSSSSSo',
    '.oSSSSooSSSSo.',
    '.oSSSo..oSSSo.',
    '.oSSSSSSSSSSSo',
    '..ooSSSSSSSoo.',
    '...oSSSSSo....',
    '..oSooSooSo...',
    '..oo..oo.oo...'
  ], { o: '#14140f', S: '#a9a18b' });

  def('ico_layers', [
    '.oooooooooooo.',
    '.oGGGGGGGGGGo.',
    '.oGGGGGGGGGGo.',
    '..oooooooooo..',
    '.oYYYYYYYYYYo.',
    '.oYYYYYYYYYYo.',
    '..oooooooooo..',
    '.oSSSSSSSSSSo.',
    '.oSSSSSSSSSSo.',
    '.oooooooooooo.'
  ], { o: '#14140f', G: '#7a8b58', Y: '#b8892f', S: '#8b969c' });

  def('ico_clock', [
    '....oooooo....',
    '...oSSSSSSo...',
    '..oSSSSSSSSo..',
    '.oSSSSSSSSSSo.',
    '.oSSSSSoSSSSo.',
    '.oSSSSSoSSSSo.',
    '.oSSSSSoooSSo.',
    '.oSSSSSSSSSSo.',
    '.oSSSSSSSSSSo.',
    '..oSSSSSSSSo..',
    '...oSSSSSSo...',
    '....oooooo....'
  ], { o: '#14140f', S: '#c9c0a5' });

  def('ico_war', [
    '.oo.......oo.',
    'oRRo.....oRRo',
    'oRoRo...oRoRo',
    '.oRoRo.oRoRo.',
    '..oRoRoRoRo..',
    '...oRRRRRo...',
    '...oRRRRRo...',
    '..oRoRoRoRo..',
    '.oRoRo.oRoRo.',
    'oRoRo...oRRo.',
    'oRRo.....oRRo',
    '.oo.......oo.'
  ], { o: '#14140f', R: '#b23b32' });

  def('ico_peace', [
    '.....oooo.....',
    '...ooWWWWoo...',
    '..oWWWWWWWWo..',
    '..oWWwWWWwWo..',
    '.ooWWWwwWWWoo.',
    'oWWWWWwwWWWWWo',
    'oWWWWWwwWWWWWo',
    '.ooWWWwwWWWoo.',
    '..oWWWwwWWWo..',
    '..oWWWWWWWWo..',
    '...ooWWWWoo...',
    '.....oooo.....'
  ], { o: '#14140f', W: '#dfe6e8', w: '#7d8a90' });

  def('ico_flag', [
    '..oo..........',
    '..oRoooooooo..',
    '..oRRRRRRRRo..',
    '..oRYYYYYYRo..',
    '..oRRRRRRRRo..',
    '..oRYYYYYYRo..',
    '..oRRRRRRRRo..',
    '..ooo.........'
  ], { o: '#14140f', R: '#a83c33', Y: '#e8d48e' });


  def('star', [
    '.....oo.....',
    '....oYYo....',
    '....oYYo....',
    'ooooYYYYoooo',
    'oYYYYYYYYYYo',
    '.oYYYYYYYYo.',
    '..oYYYYYYo..',
    '..oYYooYYo..',
    '.oYo....oYo.',
    '.oo......oo.'
  ], { o: '#14140f', Y: '#f4d67a' });

  /* ============================ 国旗 ============================ */

  const FLAG_CACHE = {};
  SW.makeFlag = function (countryId, w, h) {
    w = w || 28; h = h || 18;
    const key = countryId + '|' + w + '|' + h;
    if (FLAG_CACHE[key]) return FLAG_CACHE[key];
    const meta = SW.countryMeta(countryId);
    const f = meta.flag || { field: meta.color, stripe: '#d9c58f', emblem: '#f0e6c8', style: 'stripe-h' };
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = f.field || meta.color; x.fillRect(0, 0, w, h);
    const st = f.stripe || '#d9c58f';
    const em = f.emblem || '#f0e6c8';
    x.fillStyle = st;
    if (f.style === 'stripe-v') {
      x.fillRect(Math.round(w * 0.42), 0, Math.max(2, Math.round(w * 0.16)), h);
    } else if (f.style === 'stripe-h') {
      x.fillRect(0, Math.round(h * 0.42), w, Math.max(2, Math.round(h * 0.16)));
    } else if (f.style === 'triangle') {
      x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.round(w * 0.55), Math.round(h / 2)); x.lineTo(0, h); x.closePath(); x.fill();
    }
    // 像素徽记：四角星 / 菱形
    x.fillStyle = em;
    const cx = Math.round(w * 0.5), cy = Math.round(h * 0.5);
    const r = Math.max(2, Math.round(Math.min(w, h) * 0.16));
    for (let dy = -r; dy <= r; dy++) {
      const span = Math.abs(r - Math.abs(dy));
      x.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
    }
    x.fillStyle = '#14140f';
    x.fillRect(0, 0, w, 1); x.fillRect(0, h - 1, w, 1); x.fillRect(0, 0, 1, h); x.fillRect(w - 1, 0, 1, h);
    const url = c.toDataURL('image/png');
    FLAG_CACHE[key] = { url, canvas: c };
    return FLAG_CACHE[key];
  };

  SW.countryFlagURL = function (countryId, w, h) {
    return SW.makeFlag(countryId, w, h).url;
  };

  /* 图标 URL 快捷方法（返回像素图标 dataURL） */
  SW.iconURL = function (name, variant, scale) {
    return Sprites.dataURL(name, variant, scale || 2);
  };
})(window.SW);
