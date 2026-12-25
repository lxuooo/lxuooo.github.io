/* 《沙盘战争》像素战斗演出：行军轨迹、爆炸粒子、伤亡飘字、推演横幅 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';
  const R = SW.Renderer;
  const F = {
    active: false,
    items: [],
    particles: [],
    floats: [],
    rings: [],
    flashes: [],
    banner: null,
    shakeUntil: 0,
    shakeAmp: 0,
    last: 0,
    end: 0,
    done: null
  };
  SW.Fx = F;

  function fmt(n) {
    if (SW.formatTroops) return SW.formatTroops(n);
    return Math.round(n).toLocaleString('en-US');
  }

  function provAt(st, id) {
    return st && st.world ? st.world.byId.get(id) : null;
  }

  F.startResolveFx = function (list, done) {
    const st = R.state;
    const now = performance.now();
    F.items = []; F.particles = []; F.floats = []; F.rings = []; F.flashes = [];
    F.active = true; F.done = done || null; F.last = now;
    const valid = (list || []).filter(x => st && provAt(st, x.provId));
    const gap = valid.length > 5 ? 170 : (valid.length > 2 ? 240 : 320);
    valid.forEach((it, i) => {
      F.items.push({ data: it, t0: now + 220 + i * gap, boomAt: now + 220 + i * gap + 420, boom: false });
    });
    const battles = valid.filter(x => x.kind === 'battle').length;
    const caps = valid.filter(x => x.outcome === 'captured' || x.kind === 'capture').length;
    const turnNo = st ? st.turn - 1 : 0;
    F.banner = {
      title: `第 ${turnNo} 回合 · 战线推演`,
      sub: valid.length ? `交战 ${battles} 场 · 占领 ${caps} 处` : '各国行动结算中',
      start: now,
      end: now + 220 + Math.max(0, valid.length - 1) * gap + 420 + 1250
    };
    F.end = now + 220 + Math.max(0, valid.length - 1) * gap + 420 + 1400;
    R.dirty = true;
  };

  function spawnBoom(prov, data, now) {
    const st = R.state;
    const s = R.worldToScreen(prov.city.x, prov.city.y);
    const isBattle = data.kind === 'battle';
    const captured = data.outcome === 'captured' || data.kind === 'capture';
    F.flashes.push({ x: s.x, y: s.y, life: 0, max: 0.34, color: captured ? '#ffe6a0' : '#ffd27a' });
    F.rings.push({ x: s.x, y: s.y, life: 0, max: captured ? 0.68 : 0.56, r0: 8, r1: captured ? 68 : 52, color: captured ? '#ffe08a' : '#ff8a5a' });
    if (!isBattle) {
      // 兵不血刃进驻：金色火花
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, sp = 25 + Math.random() * 70;
        F.particles.push({
          x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 18,
          life: 0, max: 0.5 + Math.random() * 0.45, size: 2 + (Math.random() * 2 | 0), grav: 30,
          color: ['#ffe9a8', '#f4c869', '#fff3d0'][i % 3]
        });
      }
      F.floats.push({ x: s.x, y: s.y - 30, text: `进驻 ${prov.name}`, color: '#ffe08a', size: 13, life: 0, max: 1.25 });
      if (SW.Audio) SW.Audio.play('order');
      return;
    }
    // 爆炸：火球 + 浓烟 + 碎屑
    const fire = ['#fff8dc', '#ffe08a', '#ffd166', '#ff9a3d', '#ff6a2e', '#d63a22'];
    const smoke = ['#8a8478', '#5c574f', '#3d3a35'];
    const n = 38;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 185;
      const isSmoke = i >= 24;
      const isDebris = !isSmoke && i >= 19;
      F.particles.push({
        x: s.x + (Math.random() - 0.5) * 10, y: s.y + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 32,
        life: 0, max: (isSmoke ? 0.8 : 0.42) + Math.random() * (isSmoke ? 0.45 : 0.38),
        size: isSmoke ? 5 + (Math.random() * 4 | 0) : (isDebris ? 2 + (Math.random() * 2 | 0) : 3 + (Math.random() * 3 | 0)),
        grav: isSmoke ? -14 : 150,
        color: isDebris ? '#2c2620' : (isSmoke ? smoke[i % 3] : fire[i % fire.length])
      });
    }
    F.shakeUntil = now + 170;
    F.shakeAmp = captured ? 4 : 3;
    const at = Math.max(0, Math.round(data.atkLoss || 0));
    const dt = Math.max(0, Math.round(data.defLoss || 0));
    if (at > 0) F.floats.push({ x: s.x - 20, y: s.y - 34, text: `-${fmt(at)}`, color: '#ff9f8f', size: 12, life: 0, max: 1.15, vx: -8 });
    if (dt > 0) F.floats.push({ x: s.x + 22, y: s.y - 34, text: `-${fmt(dt)}`, color: '#ffd98a', size: 12, life: 0, max: 1.15, vx: 8 });
    let label = '僵持', color = '#d8d2c0';
    if (data.outcome === 'captured') { label = `占领 ${prov.name}`; color = '#ffe08a'; }
    else if (data.outcome === 'repelled') { label = `击退 · 守住 ${prov.name}`; color = '#9fe6ff'; }
    else if (data.outcome === 'wiped') { label = '两败俱伤'; color = '#ffb38a'; }
    else { label = `激战 · ${prov.name}`; color = '#e8e0c8'; }
    F.floats.push({ x: s.x, y: s.y - 56, text: label, color, size: 14, life: 0, max: 1.45 });
    if (SW.Audio) SW.Audio.play('boom');
  }

  F.tick = function (now) {
    if (!F.active) return false;
    const dt = Math.min(0.05, Math.max(0, (now - F.last) / 1000));
    F.last = now;
    for (const it of F.items) {
      if (it.boom || now < it.boomAt) continue;
      const prov = provAt(R.state, it.data.provId);
      if (!prov) { it.boom = true; continue; }
      it.boom = true;
      spawnBoom(prov, it.data, now);
    }
    for (let i = F.particles.length - 1; i >= 0; i--) {
      const p = F.particles[i];
      p.life += dt;
      if (p.life >= p.max) { F.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt;
      p.vx *= (1 - 1.6 * dt);
    }
    for (let i = F.floats.length - 1; i >= 0; i--) {
      const f = F.floats[i];
      f.life += dt;
      if (f.life >= f.max) { F.floats.splice(i, 1); continue; }
      f.y -= 22 * dt;
      if (f.vx) f.x += f.vx * dt;
    }
    for (let i = F.rings.length - 1; i >= 0; i--) {
      F.rings[i].life += dt;
      if (F.rings[i].life >= F.rings[i].max) F.rings.splice(i, 1);
    }
    for (let i = F.flashes.length - 1; i >= 0; i--) {
      F.flashes[i].life += dt;
      if (F.flashes[i].life >= F.flashes[i].max) F.flashes.splice(i, 1);
    }
    if (now >= F.end) {
      F.active = false;
      F.items = [];
      const cb = F.done;
      F.done = null;
      if (cb) cb(now);
    }
    return true;
  };

  F.shakeOffset = function (now) {
    if (now >= F.shakeUntil) return null;
    const amp = F.shakeAmp * Math.max(0, (F.shakeUntil - now) / 170);
    return { x: Math.round((Math.random() * 2 - 1) * amp), y: Math.round((Math.random() * 2 - 1) * amp) };
  };

  function pixelText(ctx, text, x, y, color, size, outline) {
    ctx.save();
    ctx.font = `bold ${size}px "Microsoft YaHei UI","PingFang SC",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.3);
    ctx.strokeStyle = outline || 'rgba(4,7,9,0.94)';
    ctx.strokeText(text, Math.round(x), Math.round(y));
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(x), Math.round(y));
    ctx.restore();
  }

  F.draw = function (ctx) {
    const st = R.state;
    const now = performance.now();

    // 待执行命令的流动像素（调动金 / 进攻红）
    if (st && st.orders && st.phase === 'planning') {
      for (const o of st.orders) {
        if (!o.countryId || st.humanCountries.indexOf(o.countryId) === -1) continue;
        if (o.type !== 'move' && o.type !== 'attack' && o.type !== 'tileMove' && o.type !== 'tileAttack') continue;
        let ax, ay, bx, by;
        if (o.type === 'tileMove' || o.type === 'tileAttack') {
          const ft = st.world.tileById.get(o.fromTileId), tt = st.world.tileById.get(o.toTileId);
          if (!ft || !tt) continue;
          ax = ft.x; ay = ft.y; bx = tt.x; by = tt.y;
        } else {
          const fp = provAt(st, o.fromProvinceId), tp = provAt(st, o.targetProvinceId);
          if (!fp || !tp) continue;
          ax = fp.city.x; ay = fp.city.y; bx = tp.city.x; by = tp.city.y;
        }
        const a = R.worldToScreen(ax, ay);
        const b = R.worldToScreen(bx, by);
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len < 12) continue;
        const ux = dx / len, uy = dy / len;
        const col = (o.type === 'attack' || o.type === 'tileAttack') ? '#ff8a6a' : '#ffe08a';
        for (let k = 0; k < 3; k++) {
          const t = ((now / 950) + k / 3) % 1;
          const px = a.x + dx * t, py = a.y + dy * t;
          ctx.fillStyle = 'rgba(8,6,5,0.85)';
          ctx.fillRect(Math.round(px) - 3, Math.round(py) - 3, 6, 6);
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
        }
      }
    }

    if (!F.active) return;

    // 行军炮弹与目标标记
    for (const it of F.items) {
      const d = it.data;
      const prov = provAt(st, d.provId);
      if (!prov) continue;
      const to = R.worldToScreen(prov.city.x, prov.city.y);
      if (now >= it.t0 && now < it.boomAt) {
        const fp = provAt(st, d.fromId);
        const from = fp ? R.worldToScreen(fp.city.x, fp.city.y) : { x: to.x - 30, y: to.y - 30 };
        const t = Math.max(0, Math.min(1, (now - it.t0) / (it.boomAt - it.t0)));
        const dx = to.x - from.x, dy = to.y - from.y;
        const col = d.kind === 'capture' ? '#ffe9a8' : '#ff8a4e';
        const trailCol = d.kind === 'capture' ? '#c9a34f' : '#d9482c';
        for (let k = 1; k <= 7; k++) {
          const tt = Math.max(0, t - k * 0.035);
          const px = from.x + dx * tt, py = from.y + dy * tt;
          const sz = Math.max(2, 5 - k);
          ctx.globalAlpha = Math.max(0.15, 0.85 - k * 0.1);
          ctx.fillStyle = trailCol;
          ctx.fillRect(Math.round(px) - (sz >> 1), Math.round(py) - (sz >> 1), sz, sz);
        }
        ctx.globalAlpha = 1;
        const hx = from.x + dx * t, hy = from.y + dy * t;
        ctx.fillStyle = 'rgba(10,7,5,0.92)';
        ctx.fillRect(Math.round(hx) - 5, Math.round(hy) - 5, 10, 10);
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(hx) - 3, Math.round(hy) - 3, 6, 6);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2);
      }
      // 目标像素括角（抵达前闪烁）
      if (now >= it.t0 - 150 && now < it.boomAt) {
        const r = 15 + Math.round(Math.sin(now / 70) * 2);
        ctx.strokeStyle = 'rgba(255,150,90,0.9)';
        ctx.lineWidth = 2;
        const x = Math.round(to.x), y = Math.round(to.y);
        ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      }
    }

    // 爆炸闪光（十字星芒）
    for (const fl of F.flashes) {
      const p = fl.life / fl.max;
      const r = 10 + p * 42;
      const a = (1 - p * p) * 0.95;
      ctx.globalAlpha = a;
      ctx.fillStyle = fl.color;
      ctx.fillRect(Math.round(fl.x - r), Math.round(fl.y - r * 0.62), Math.round(r * 2), Math.round(r * 1.24));
      ctx.fillRect(Math.round(fl.x - r * 0.62), Math.round(fl.y - r), Math.round(r * 1.24), Math.round(r * 2));
      ctx.fillStyle = '#fffbe8';
      ctx.fillRect(Math.round(fl.x - r * 0.5), Math.round(fl.y - r * 0.34), Math.round(r), Math.round(r * 0.68));
      ctx.fillRect(Math.round(fl.x - r * 0.34), Math.round(fl.y - r * 0.5), Math.round(r * 0.68), Math.round(r));
      ctx.globalAlpha = 1;
    }
    // 冲击环（像素方框）
    for (const rg of F.rings) {
      const p = rg.life / rg.max;
      const r = rg.r0 + (rg.r1 - rg.r0) * p;
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = Math.max(2, 5 * (1 - p));
      const x = Math.round(rg.x), y = Math.round(rg.y);
      ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    // 像素粒子
    for (const p of F.particles) {
      const a = Math.max(0, 1 - Math.pow(p.life / p.max, 2.2));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size * (1 - (p.life / p.max) * 0.45)));
      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;
    // 飘字
    for (const f of F.floats) {
      const p = f.life / f.max;
      ctx.globalAlpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
      pixelText(ctx, f.text, f.x, f.y, f.color, f.size);
    }
    ctx.globalAlpha = 1;

    // 顶部推演横幅
    if (F.banner && now <= F.banner.end) {
      const b = F.banner;
      const bw = 236, bh = 46;
      const bx = Math.round(R.anchorX - bw / 2);
      const by = Math.round(R.safe.top + 16);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(bx + 3, by + 3, bw, bh);
      ctx.fillStyle = '#0d151d';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#c9a34f';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      ctx.strokeStyle = 'rgba(240,212,137,0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 4.5, by + 4.5, bw - 9, bh - 9);
      ctx.fillStyle = '#c9a34f';
      ctx.fillRect(bx, by, 6, bh);
      ctx.fillRect(bx + bw - 6, by, 6, bh);
      // 两侧脉动像素
      const blink = Math.floor(now / 180) % 2;
      ctx.fillStyle = blink ? '#ffe08a' : '#7a5a22';
      ctx.fillRect(bx + 14, by + bh / 2 - 2, 4, 4);
      ctx.fillRect(bx + bw - 18, by + bh / 2 - 2, 4, 4);
      pixelText(ctx, b.title, bx + bw / 2, by + 16, '#ffe6a8', 15);
      pixelText(ctx, b.sub, bx + bw / 2, by + 33, '#b9c6c9', 11, 'rgba(4,7,9,0.7)');
      ctx.restore();
    }
  };
})(window.SW);
