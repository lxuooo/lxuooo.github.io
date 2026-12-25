/* 《沙盘战争》程序合成音效（WebAudio，无外部音频文件） */
window.SW = window.SW || {};
(function (SW) {
  'use strict';
  const A = { ctx: null, master: null, enabled: true };
  try { A.enabled = localStorage.getItem('sw_sound') !== '0'; } catch (e) { /* ignore */ }

  function ensure() {
    if (!A.enabled) return null;
    try {
      if (!A.ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        A.ctx = new C();
        A.master = A.ctx.createGain();
        A.master.gain.value = 0.5;
        A.master.connect(A.ctx.destination);
      }
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return A.ctx;
    } catch (e) { return null; }
  }

  function tone(ctx, freq, dur, type, gain, when, slideTo) {
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(A.master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(ctx, dur, gain, when, filterFreq, filterType) {
    const t0 = ctx.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = filterType || 'lowpass';
    f.frequency.value = filterFreq || 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(A.master);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  A.play = function (name) {
    if (!A.enabled) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      switch (name) {
        case 'click':
          tone(ctx, 620, 0.035, 'square', 0.022);
          break;
        case 'select':
          tone(ctx, 520, 0.06, 'triangle', 0.045);
          tone(ctx, 700, 0.05, 'triangle', 0.024, 0.035);
          break;
        case 'order':
          tone(ctx, 330, 0.07, 'square', 0.038);
          tone(ctx, 440, 0.09, 'square', 0.038, 0.07);
          break;
        case 'coin':
          tone(ctx, 880, 0.06, 'triangle', 0.04);
          tone(ctx, 1320, 0.09, 'triangle', 0.03, 0.055);
          break;
        case 'boom':
          noise(ctx, 0.28, 0.15, 0, 520, 'lowpass');
          tone(ctx, 130, 0.24, 'sine', 0.11, 0, 42);
          noise(ctx, 0.12, 0.05, 0.05, 1800, 'highpass');
          break;
        case 'turn':
          noise(ctx, 0.18, 0.09, 0, 300, 'lowpass');
          tone(ctx, 130, 0.22, 'sine', 0.09, 0, 60);
          tone(ctx, 523, 0.12, 'triangle', 0.038, 0.16);
          tone(ctx, 659, 0.16, 'triangle', 0.038, 0.26);
          break;
        case 'victory':
          [523, 659, 784, 1047].forEach((f, i) => tone(ctx, f, 0.18, 'triangle', 0.05, i * 0.11));
          break;
        case 'war':
          tone(ctx, 110, 0.35, 'sawtooth', 0.045, 0, 82);
          tone(ctx, 165, 0.35, 'square', 0.028, 0.02, 120);
          break;
        case 'error':
          tone(ctx, 180, 0.09, 'square', 0.03);
          tone(ctx, 140, 0.12, 'square', 0.03, 0.08);
          break;
      }
    } catch (e) { /* ignore */ }
  };

  A.toggle = function () {
    A.enabled = !A.enabled;
    try { localStorage.setItem('sw_sound', A.enabled ? '1' : '0'); } catch (e) { /* ignore */ }
    if (A.enabled) A.play('select');
    return A.enabled;
  };
  A.isEnabled = function () { return A.enabled; };
  SW.Audio = A;
})(window.SW);
