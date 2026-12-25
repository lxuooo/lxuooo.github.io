/* 《沙盘战争》启动入口 */
(function () {
  'use strict';

  function boot() {
    const canvas = document.getElementById('map-canvas');
    const state = SW.State.create({ seed: 20261224, daysPerTurn: 1, p1: 'canglan', hotseat: false });
    SW.state = state;
    SW.Renderer.init(canvas, state);
    SW.UI.init();
    const q = new URLSearchParams(location.search);
    if (q.get('fx') === '0') window.SW_FX_DISABLED = true;
    if (q.get('auto')) {
      if (q.get('p1')) SW.ui.setupDraft.p1 = q.get('p1');
      if (q.get('days')) SW.ui.setupDraft.days = Number(q.get('days')) || 1;
      if (q.get('hotseat')) SW.ui.setupDraft.hotseat = q.get('hotseat') === '1';
      SW.UI.renderAll();
      SW.Renderer.fit();
      SW.UI.startGame();
    } else {
      SW.UI.openModal('setup', {});
      SW.UI.renderAll();
      SW.Renderer.fit();
    }
    SW.Input.init(canvas);

    let lastAnim = 0;
    function tick(now) {
      const st = SW.state;
      const ui = SW.ui;
      const flying = SW.Renderer.fly && SW.Renderer.stepFly(now || performance.now());
      const fxOn = SW.Fx && SW.Fx.active && SW.Fx.tick(now || performance.now());
      if (st && SW.Renderer.dirty) {
        SW.Renderer.render(ui);
        SW.Renderer.dirty = false;
        const mm = document.getElementById('minimap');
        if (mm && !ui.minimapCollapsed && window.innerWidth > 1120) {
          SW.Renderer.drawMiniMap(mm, st, {
            view: SW.Renderer.viewWorldRect(),
            troops: st.mode === 'block',
            highlight: ui.selectedProvinceId ? [ui.selectedProvinceId] : [],
            pad: 6
          });
        }
      }
      const planning = st && st.phase === 'planning' && !ui.modal;
      const hasOrders = planning && st.orders.some(o => o.countryId && st.humanCountries.indexOf(o.countryId) !== -1 && (o.type === 'move' || o.type === 'attack' || o.type === 'tileMove' || o.type === 'tileAttack'));
      const hasReach = planning && ui && ((ui.reachable && Object.keys(ui.reachable).length > 0) || (ui.tileReach && Object.keys(ui.tileReach).length > 0));
      const hasBattleSmoke = st && st.phase !== 'report' && !ui.modal && st.world.provinces.some(p => p.battle > 0);
      if (fxOn || flying || hasOrders || hasReach || hasBattleSmoke) {
        const t = now || performance.now();
        if (t - lastAnim >= 40) { lastAnim = t; SW.Renderer.dirty = true; }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
