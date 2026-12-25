/* 《沙盘战争》随机数与噪声工具（经典脚本，全局命名空间 SW） */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  SW.makeRng = function (seed) {
    let a = (seed >>> 0) || 1;
    function next() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next,
      int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },
      range(min, max) { return next() * (max - min) + min; },
      pick(arr) { return arr[Math.floor(next() * arr.length)]; },
      chance(p) { return next() < p; },
      shuffle(arr) {
        const out = arr.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
      },
      weighted(items) {
        let total = 0;
        for (const it of items) total += it.w;
        let r = next() * total;
        for (const it of items) { r -= it.w; if (r <= 0) return it; }
        return items[items.length - 1];
      }
    };
  };

  SW.makeNoise = function (seed) {
    const rng = SW.makeRng(seed);
    const perm = [];
    for (let i = 0; i < 256; i++) perm.push(rng.int(0, 255));
    function hash(ix, iy) {
      let h = (ix * 374761393 + iy * 668265263 + perm[(ix + iy) & 255] * 1442695041) | 0;
      h = (h ^ (h >>> 13)) * 1274126177;
      h = h ^ (h >>> 16);
      return ((h >>> 0) % 10000) / 10000;
    }
    function smooth(t) { return t * t * (3 - 2 * t); }
    return function noise(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = smooth(x - ix), fy = smooth(y - iy);
      const a = hash(ix, iy), b = hash(ix + 1, iy);
      const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
  };

  // 简单线性同余哈希，用于稳定布局（不消耗游戏随机数）
  SW.hash2 = function (x, y) {
    let h = (x * 73856093) ^ (y * 19349663);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
})(window.SW);
