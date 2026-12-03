/* =========================================================
   scene.js — 光点圣诞树
   Canvas 2D · 透视投影 · 加色混合
   ========================================================= */
(function () {
  'use strict';

  // ------------------------------------------------------- utils
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function rgba(hex, a) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // ------------------------------------------------------- config
  const TREE_H = 1000;
  const TREE_R = 196;
  const CAM_D = 1900;
  const CAM_F = 1520;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STILL = /(^|[?&])still=1/.test(window.location.search);
  const STILL_SCATTER = STILL && /(^|[?&])scatter=1/.test(window.location.search);

  const PALETTE = [
    { c: '#fff2d8', w: 20 },
    { c: '#ffdfa6', w: 27 },
    { c: '#f3c073', w: 22 },
    { c: '#e09a4e', w: 12 },
    { c: '#cfe3c0', w: 7 },
    { c: '#9cbb7e', w: 6 },
    { c: '#ffd0bf', w: 3 },
    { c: '#bcd8ff', w: 2 }
  ];

  const BAUBLE_COLORS = [
    ['#b3122c', '#ff9a86', '#4a0310'],
    ['#0f6b4e', '#86e2b2', '#03301f'],
    ['#6b2ea8', '#cbaaf6', '#280a45'],
    ['#c9a24a', '#ffeab4', '#5c4310'],
    ['#cfd6d8', '#ffffff', '#5c6467'],
    ['#1d7d86', '#95e9ee', '#043a40']
  ];

  // ------------------------------------------------------- canvas
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d', { alpha: false });

  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, fit = 1, wide = 1;
  let bgGrad = null;

  const state = {
    t: 0,
    rot: 0,
    spin: 0,
    auto: !reduced && !STILL,
    dragging: false,
    scatter: 0,
    scatterTarget: 0,
    scatterVel: 0,
    zoom: 1,
    zoomTarget: 1,
    intro: reduced || STILL ? 1 : 0,
    gVel: 0,
    gTarget: 0,
    hover: null,
    pulse: 0
  };

  // ------------------------------------------------------- data
  let specks = [];
  let flares = [];
  let garland = [];
  let dust = [];
  let floorDust = [];
  let bokeh = [];
  let stars = [];
  let snow = [];
  let baubles = [];
  let photos = [];

  // ------------------------------------------------------- sprites
  const SPR = { glow: {}, flare: {}, bauble: {}, soft: null };

  function glowSprite(color) {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0.0, 'rgba(255,255,255,0.98)');
    grd.addColorStop(0.1, rgba(color, 0.98));
    grd.addColorStop(0.26, rgba(color, 0.5));
    grd.addColorStop(0.5, rgba(color, 0.15));
    grd.addColorStop(0.78, rgba(color, 0.035));
    grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    return c;
  }

  function flareSprite(color) {
    const S = 128, C = S / 2;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');

    let grd = g.createRadialGradient(C, C, 0, C, C, C * 0.62);
    grd.addColorStop(0, rgba('#fff8e8', 0.5));
    grd.addColorStop(0.35, rgba(color, 0.2));
    grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);

    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const len = i < 2 ? C * 0.96 : C * 0.46;
      const wid = i < 2 ? 1.7 : 1.2;
      g.save();
      g.translate(C, C);
      g.rotate((i * Math.PI) / 2 + (i < 2 ? 0 : Math.PI / 4));
      const lg = g.createLinearGradient(-len, 0, len, 0);
      lg.addColorStop(0, rgba(color, 0));
      lg.addColorStop(0.5, rgba(color, 0.95));
      lg.addColorStop(1, rgba(color, 0));
      g.fillStyle = lg;
      g.fillRect(-len, -wid / 2, len * 2, wid);
      g.restore();
    }

    grd = g.createRadialGradient(C, C, 0, C, C, C * 0.17);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.45, 'rgba(255,246,224,0.8)');
    grd.addColorStop(1, 'rgba(255,246,224,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    return c;
  }

  function baubleSprite(base, light, dark) {
    const S = 160, C = S / 2, R = 44;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');

    let grd = g.createRadialGradient(C, C, R * 0.6, C, C, R * 1.9);
    grd.addColorStop(0, rgba(base, 0.32));
    grd.addColorStop(0.45, rgba(base, 0.11));
    grd.addColorStop(1, rgba(base, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);

    grd = g.createRadialGradient(C - R * 0.36, C - R * 0.42, R * 0.05, C, C, R * 1.05);
    grd.addColorStop(0, light);
    grd.addColorStop(0.38, base);
    grd.addColorStop(1, dark);
    g.beginPath();
    g.arc(C, C, R, 0, TAU);
    g.fillStyle = grd;
    g.fill();

    g.save();
    g.beginPath();
    g.arc(C, C, R, 0, TAU);
    g.clip();

    grd = g.createRadialGradient(C + R * 0.34, C + R * 0.46, 0, C + R * 0.34, C + R * 0.46, R * 0.95);
    grd.addColorStop(0, 'rgba(0,0,0,0.4)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(C - R, C - R, R * 2, R * 2);

    grd = g.createRadialGradient(C - R * 0.4, C - R * 0.44, 0, C - R * 0.4, C - R * 0.44, R * 0.62);
    grd.addColorStop(0, 'rgba(255,255,255,0.8)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.2)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(C - R, C - R, R * 2, R * 2);

    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(255,238,204,0.34)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(C, C, R - 1.2, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
    g.restore();

    g.fillStyle = '#c9a464';
    g.fillRect(C - 5, C - R - 5, 10, 7);
    g.fillStyle = 'rgba(255,240,205,0.6)';
    g.fillRect(C - 5, C - R - 5, 10, 1.6);

    return c;
  }

  function buildSprites() {
    SPR.glow = {};
    PALETTE.forEach((p) => { SPR.glow[p.c] = glowSprite(p.c); });
    // 额外色阶：花环、浮尘、地面金屑使用
    ['#ffe0a8', '#ffd9a0', '#fff0c8', '#ffcf8a'].forEach((c) => {
      SPR.glow[c] = glowSprite(c);
    });
    SPR.flare = {
      gold: flareSprite('#ffd89a'),
      white: flareSprite('#fff6e6'),
      warm: flareSprite('#ffb877')
    };
    SPR.bauble = BAUBLE_COLORS.map((c) => baubleSprite(c[0], c[1], c[2]));
    SPR.soft = glowSprite('#ffd9a0');
  }

      // ------------------------------------------------------- 颜色权重池
  const COLOR_POOL = (function () {
    const pool = [];
    PALETTE.forEach((p) => {
      const n = Math.round(p.w);
      for (let i = 0; i < n; i++) pool.push(p.c);
    });
    return pool;
  })();

  const pickColor = () => COLOR_POOL[(Math.random() * COLOR_POOL.length) | 0];

    // ------------------------------------------------------- 程序化照片
  function softDot(g, x, y, r, color, alpha) {
    const grd = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
    grd.addColorStop(0, rgba(color, alpha));
    grd.addColorStop(0.5, rgba(color, alpha * 0.4));
    grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, Math.max(1, r), 0, TAU);
    g.fill();
  }

  function photoCanvas(draw) {
    const w = 420, h = 504;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.76);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    return c;
  }

  function sceneBokeh(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1a1008');
    bg.addColorStop(0.5, '#26180c');
    bg.addColorStop(1, '#080504');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const cols = ['#ffcf7a', '#ff9d5c', '#ffe0b0', '#c9e0c2', '#f0b4a2', '#e8c07a'];
    for (let i = 0; i < 44; i++) {
      softDot(g, rand(0, w), rand(-10, h * 0.96), rand(8, w * 0.26), cols[(Math.random() * cols.length) | 0], rand(0.12, 0.46));
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      g.strokeStyle = rgba('#ffd9a0', rand(0.05, 0.13));
      g.lineWidth = rand(1, 2.2);
      g.beginPath();
      g.arc(rand(0, w), rand(0, h), rand(18, 64), 0, TAU);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  function sceneGift(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1d0c08');
    bg.addColorStop(0.55, '#2a0f0a');
    bg.addColorStop(1, '#070404');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    softDot(g, w * 0.5, h * 0.5, w * 0.8, '#ff9e4a', 0.16);
    for (let i = 0; i < 18; i++) softDot(g, rand(0, w), rand(0, h * 0.62), rand(10, 46), '#ffd08a', rand(0.07, 0.2));

    g.save();
    g.translate(w * 0.5, h * 0.6);
    g.rotate(-0.045);
    const bw = w * 0.5, bh = h * 0.32;

    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.ellipse(0, bh / 2 + 12, bw * 0.58, 16, 0, 0, TAU);
    g.fill();

    let grd = g.createLinearGradient(-bw / 2, 0, bw / 2, bh);
    grd.addColorStop(0, '#7e1024');
    grd.addColorStop(0.45, '#c4243c');
    grd.addColorStop(1, '#540a18');
    g.fillStyle = grd;
    g.fillRect(-bw / 2, -bh / 2, bw, bh);

    grd = g.createLinearGradient(-bw / 2, -bh / 2, bw / 2, -bh / 2 + 22);
    grd.addColorStop(0, '#a01a2e');
    grd.addColorStop(1, '#6a0c1c');
    g.fillStyle = grd;
    g.fillRect(-bw / 2 - 5, -bh / 2 - 16, bw + 10, 20);

    g.fillStyle = '#e8c27c';
    g.fillRect(-bw * 0.045, -bh / 2 - 16, bw * 0.09, bh + 16);
    g.fillRect(-bw / 2 - 5, -bh * 0.06, bw + 10, bh * 0.13);

    const sh = g.createLinearGradient(-bw / 2, -bh / 2, bw * 0.1, bh / 2);
    sh.addColorStop(0, 'rgba(255,190,170,0.26)');
    sh.addColorStop(0.6, 'rgba(255,190,170,0)');
    g.fillStyle = sh;
    g.fillRect(-bw / 2, -bh / 2, bw, bh);

    g.fillStyle = '#f2d193';
    g.beginPath();
    g.ellipse(-bw * 0.1, -bh / 2 - 20, bw * 0.1, bh * 0.075, -0.45, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(bw * 0.1, -bh / 2 - 20, bw * 0.1, bh * 0.075, 0.45, 0, TAU);
    g.fill();
    g.fillStyle = '#d9b26a';
    g.beginPath();
    g.arc(0, -bh / 2 - 18, bw * 0.035, 0, TAU);
    g.fill();
    g.restore();

    for (let i = 0; i < 14; i++) softDot(g, rand(0, w), rand(h * 0.55, h + 20), rand(10, 42), '#ffcf8a', rand(0.08, 0.26));
  }

  function sceneTree(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#07100d');
    bg.addColorStop(0.55, '#0b1511');
    bg.addColorStop(1, '#050403');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const mx = w / 2, top = h * 0.14, base = h * 0.86, half = w * 0.32;

    for (let i = 0; i < 190; i++) {
      const t = Math.pow(Math.random(), 0.72);
      const y = lerp(top, base, t);
      const spread = half * t;
      softDot(g, mx + rand(-spread, spread), y, rand(6, 15), Math.random() < 0.2 ? '#4d7a52' : '#25493a', rand(0.25, 0.6));
    }

    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const t = Math.pow(Math.random(), 0.78);
      const y = lerp(top, base, t);
      const spread = half * t;
      softDot(g, mx + rand(-spread, spread), y, rand(2.4, 7), Math.random() < 0.28 ? '#ff9a6a' : '#ffd98f', rand(0.5, 0.95));
    }
    softDot(g, mx, top - 8, 26, '#fff0c8', 0.8);
    softDot(g, mx, top - 8, 74, '#ffcf8a', 0.22);
    g.globalCompositeOperation = 'source-over';
  }

  function sceneBauble(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b0d12');
    bg.addColorStop(0.6, '#141018');
    bg.addColorStop(1, '#050407');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    for (let i = 0; i < 16; i++) softDot(g, rand(0, w), rand(0, h), rand(14, 56), '#ffc98a', rand(0.06, 0.18));

    const mx = w * 0.5, my = h * 0.5, r = w * 0.29;
    softDot(g, mx, my, r * 2.1, '#ff9c6a', 0.18);

    const grd = g.createRadialGradient(mx - r * 0.4, my - r * 0.45, r * 0.05, mx, my, r * 1.02);
    grd.addColorStop(0, '#ffe0bc');
    grd.addColorStop(0.32, '#c42a3c');
    grd.addColorStop(1, '#42060e');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(mx, my, r, 0, TAU);
    g.fill();

    g.save();
    g.beginPath();
    g.arc(mx, my, r, 0, TAU);
    g.clip();
    const sp = g.createRadialGradient(mx - r * 0.42, my - r * 0.46, 0, mx - r * 0.42, my - r * 0.46, r * 0.62);
    sp.addColorStop(0, 'rgba(255,255,255,0.72)');
    sp.addColorStop(0.5, 'rgba(255,240,220,0.12)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp;
    g.fillRect(mx - r, my - r, r * 2, r * 2);
    g.restore();

    g.fillStyle = '#c9a464';
    g.fillRect(mx - 9, my - r - 16, 18, 18);
    g.fillStyle = 'rgba(255,244,215,0.65)';
    g.fillRect(mx - 9, my - r - 16, 18, 3);

    for (let i = 0; i < 12; i++) softDot(g, rand(0, w), rand(h * 0.6, h), rand(8, 34), '#ffcf8a', rand(0.08, 0.24));
  }

  function sceneWreath(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a100c');
    bg.addColorStop(0.55, '#101a13');
    bg.addColorStop(1, '#050605');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const mx = w / 2, my = h * 0.48, R = w * 0.27;
    softDot(g, mx, my, R * 2, '#ffbf7a', 0.1);

    for (let i = 0; i < 240; i++) {
      const a = Math.random() * TAU;
      const rr = R + rand(-20, 20);
      softDot(g, mx + Math.cos(a) * rr, my + Math.sin(a) * rr, rand(5, 12), Math.random() < 0.3 ? '#52855a' : '#20402b', rand(0.3, 0.72));
    }
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * TAU;
      const rr = R + rand(-16, 16);
      const x = mx + Math.cos(a) * rr, y = my + Math.sin(a) * rr;
      softDot(g, x, y, rand(3.5, 7), '#b3122c', 0.9);
      softDot(g, x - 1, y - 1, 1.8, '#ffffff', 0.55);
    }
    g.save();
    g.strokeStyle = '#d9b26a';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(mx, my + R * 0.5, R * 0.9, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
    g.restore();
    for (let i = 0; i < 10; i++) softDot(g, rand(0, w), rand(0, h), rand(10, 40), '#ffd9a0', rand(0.04, 0.12));
  }

  function sceneWindow(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1424');
    bg.addColorStop(0.6, '#0a1018');
    bg.addColorStop(1, '#05070c');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const wx = w * 0.17, wy = h * 0.17, ww = w * 0.66, wh = h * 0.56;
    softDot(g, wx + ww / 2, wy + wh / 2, ww * 1.15, '#ffb45c', 0.4);
    const wg = g.createLinearGradient(0, wy, 0, wy + wh);
    wg.addColorStop(0, 'rgba(255,206,150,0.42)');
    wg.addColorStop(1, 'rgba(255,150,80,0.22)');
    g.fillStyle = wg;
    g.fillRect(wx, wy, ww, wh);

    g.fillStyle = '#080b10';
    g.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    g.fillRect(wx, wy + wh / 2 - 3, ww, 6);
    g.lineWidth = 12;
    g.strokeStyle = '#080b10';
    g.strokeRect(wx, wy, ww, wh);

    for (let i = 0; i < 150; i++) {
      softDot(g, rand(0, w), rand(0, h), rand(1.2, 3.4), '#e8f2ff', rand(0.2, 0.8));
    }
    for (let i = 0; i < 18; i++) softDot(g, rand(0, w), rand(0, h), rand(6, 20), '#ffcf8a', rand(0.04, 0.14));
  }

  function sceneCandle(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#180d06');
    bg.addColorStop(0.55, '#22120a');
    bg.addColorStop(1, '#070403');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const mx = w * 0.5, baseY = h * 0.86;
    softDot(g, mx, h * 0.55, w * 0.6, '#ff9d4a', 0.22);

    g.fillStyle = '#e9d9ba';
    roundRect(g, mx - w * 0.09, baseY - h * 0.3, w * 0.18, h * 0.3, 4);
    g.fill();
    const cg = g.createLinearGradient(mx - w * 0.09, 0, mx + w * 0.09, 0);
    cg.addColorStop(0, 'rgba(255,255,255,0.24)');
    cg.addColorStop(0.5, 'rgba(0,0,0,0)');
    cg.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = cg;
    g.fillRect(mx - w * 0.09, baseY - h * 0.3, w * 0.18, h * 0.3);

    const fy = baseY - h * 0.3 - 6;
    g.globalCompositeOperation = 'lighter';
    softDot(g, mx, fy - 26, 80, '#ff9a3c', 0.55);
    softDot(g, mx, fy - 22, 34, '#ffce7a', 0.85);
    softDot(g, mx, fy - 30, 13, '#fff6dc', 1);
    g.globalCompositeOperation = 'source-over';

    for (let i = 0; i < 16; i++) softDot(g, rand(0, w), rand(h * 0.3, h), rand(8, 38), '#ffbe78', rand(0.06, 0.2));
  }

  function sceneStars(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070c18');
    bg.addColorStop(0.55, '#0d1422');
    bg.addColorStop(1, '#05060a');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    softDot(g, w * 0.62, h * 0.32, w * 0.5, '#8fa8d8', 0.1);
    for (let i = 0; i < 220; i++) {
      softDot(g, rand(0, w), rand(0, h * 0.92), rand(0.8, 2.6), Math.random() < 0.2 ? '#ffd9a0' : '#dce8ff', rand(0.2, 0.9));
    }
    const sx = w * 0.38, sy = h * 0.3;
    g.globalCompositeOperation = 'lighter';
    softDot(g, sx, sy, 90, '#ffe0a8', 0.3);
    softDot(g, sx, sy, 26, '#fff8e8', 0.95);
    g.strokeStyle = 'rgba(255,236,200,0.5)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(sx - 80, sy);
    g.lineTo(sx + 80, sy);
    g.moveTo(sx, sy - 80);
    g.lineTo(sx, sy + 80);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  }

  function sceneSnow(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#101a26');
    bg.addColorStop(0.6, '#1a2530');
    bg.addColorStop(1, '#0a0f14');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    softDot(g, w * 0.5, h * 0.75, w * 0.9, '#ffd9a0', 0.12);
    for (let i = 0; i < 260; i++) {
      const y = rand(0, h);
      softDot(g, rand(0, w), y, rand(1, 4.5), '#eaf4ff', rand(0.15, 0.8));
    }
    for (let i = 0; i < 9; i++) {
      const x = rand(0, w), y = rand(h * 0.55, h);
      softDot(g, x, y, rand(24, 70), '#fff2d8', rand(0.05, 0.14));
    }
    for (let i = 0; i < 6; i++) softDot(g, rand(0, w), rand(0, h * 0.4), rand(16, 50), '#9fc6ff', rand(0.05, 0.12));
  }

    // ------------------------------------------------------- 宝丽来
  function drawCover(g, img, x, y, w, h) {
    const iw = img.width || img.videoWidth || 1;
    const ih = img.height || img.videoHeight || 1;
    const s = Math.max(w / iw, h / ih);
    const sw = w / s, sh = h / s;
    g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  }

  const PHOTO_W = 240;
  const PHOTO_H = 286;
  const PHOTO_PAD = 22;

  function buildPolaroid(photo) {
    const W2 = PHOTO_W, H2 = PHOTO_H;
    const c = document.createElement('canvas');
    c.width = W2 + PHOTO_PAD * 2;
    c.height = H2 + PHOTO_PAD * 2;
    const g = c.getContext('2d');
    g.translate(PHOTO_PAD, PHOTO_PAD);

    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 15;
    g.shadowOffsetY = 7;
    g.fillStyle = '#efe6d4';
    roundRect(g, 0, 0, W2, H2, 1.5);
    g.fill();
    g.restore();

    const pg = g.createLinearGradient(0, 0, W2, H2);
    pg.addColorStop(0, '#f3ebda');
    pg.addColorStop(0.45, '#e7dbc5');
    pg.addColorStop(1, '#d2c1a3');
    g.fillStyle = pg;
    roundRect(g, 0, 0, W2, H2, 1.5);
    g.fill();

    const m = 10;
    const iw = W2 - m * 2;
    const ih = H2 - m - 36;

    g.save();
    roundRect(g, m, m, iw, ih, 1);
    g.clip();
    drawCover(g, photo.source, m, m, iw, ih);
    g.fillStyle = 'rgba(78,40,12,0.12)';
    g.fillRect(m, m, iw, ih);
    const lg = g.createLinearGradient(0, m, 0, m + ih);
    lg.addColorStop(0, 'rgba(255,242,214,0.12)');
    lg.addColorStop(0.48, 'rgba(0,0,0,0)');
    lg.addColorStop(1, 'rgba(0,0,0,0.2)');
    g.fillStyle = lg;
    g.fillRect(m, m, iw, ih);
    g.restore();

    g.strokeStyle = 'rgba(56,38,20,0.35)';
    g.lineWidth = 1;
    g.strokeRect(m + 0.5, m + 0.5, iw - 1, ih - 1);

    g.fillStyle = '#6d5a42';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '500 12.5px "Songti SC","STSong","SimSun",serif';
    g.fillText(photo.caption || '圣诞', W2 / 2, m + ih + 18, iw - 10);

    const rim = g.createLinearGradient(0, 0, W2, 0);
    rim.addColorStop(0, 'rgba(255,236,200,0)');
    rim.addColorStop(0.5, 'rgba(255,236,200,0.34)');
    rim.addColorStop(1, 'rgba(255,236,200,0)');
    g.fillStyle = rim;
    g.fillRect(0, 0, W2, 1);

    photo.sprite = c;
    photo.spriteW = W2;
    photo.spriteH = H2;
  }

  // ------------------------------------------------------- 构建场景
  function coneR(t) {
    return TREE_R * Math.pow(1 - t, 0.62);
  }

  function buildTree() {
    specks = [];
    flares = [];
    garland = [];

    const N = reduced ? 1000 : 3000;
    for (let i = 0; i < N; i++) {
      const t = 1 - Math.pow(Math.random(), 0.7);
      const edge = Math.pow(Math.random(), 0.55);
      const color = pickColor();
      specks.push({
        t: t,
        th: Math.random() * TAU,
        rr: coneR(t) * (0.06 + 0.98 * edge),
        y: -TREE_H / 2 + t * TREE_H + rand(-8, 8),
        size: rand(0.75, 2.0) * (Math.random() < 0.1 ? 1.8 : 1),
        a: rand(0.45, 1),
        tw: rand(0.6, 2.5),
        ph: rand(0, TAU),
        exp: rand(0.35, 1.15),
        burst: Math.pow(Math.random(), 1.6) * 230 - 14,
        dy: rand(-1, 1),
        swirl: rand(-0.55, 0.55),
        spread: rand(140, 560),
        up: rand(-110, 280),
        delay: Math.random() * 0.7,
        spr: SPR.glow[color]
      });
    }

        // 枝条分层：环状亮点让轮廓出现杉树的层次
    const tiers = 14;
    for (let s = 1; s < tiers; s++) {
      const t = (s / tiers) * 0.93;
      const n = 16 + Math.round(coneR(t) / 9);
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU + rand(-0.06, 0.06);
        const color = pickColor();
        specks.push({
          t: t,
          th: th,
          rr: coneR(t) * rand(0.94, 1.07),
          y: -TREE_H / 2 + t * TREE_H + rand(-5, 5),
          size: rand(0.9, 2.0),
          a: rand(0.35, 0.85),
          tw: rand(0.8, 2.2),
          ph: rand(0, TAU),
          exp: rand(0.55, 1.4),
          burst: Math.pow(Math.random(), 1.6) * 200 - 10,
          dy: rand(-0.7, 0.7),
          swirl: rand(-0.45, 0.45),
          spread: rand(180, 540),
          up: rand(-70, 230),
          delay: Math.random() * 0.7,
          spr: SPR.glow[color]
        });
      }
    }

    // 金色花环螺旋
    for (let s = 0; s < 4; s++) {
      const off = s * (TAU / 4) + rand(-0.4, 0.4);
      for (let i = 0; i < 62; i++) {
        const t = 0.04 + (i / 62) * 0.9;
        const th = off + t * 2.4 * TAU;
        garland.push({
          th: th,
          rr: coneR(t) * 1.02,
          y: -TREE_H / 2 + t * TREE_H,
          size: rand(1.1, 2.4),
          a: rand(0.35, 0.8),
          tw: rand(0.5, 1.6),
          ph: rand(0, TAU),
          exp: rand(0.5, 1.4),
          burst: Math.pow(Math.random(), 1.5) * 190 - 8,
          dy: rand(-0.6, 0.6),
          delay: Math.random() * 0.7,
          spread: rand(160, 480)
        });
      }
    }

    // 大颗闪光
    for (let i = 0; i < (reduced ? 50 : 132); i++) {
      const t = Math.pow(Math.random(), 0.85);
      const th = Math.random() * TAU;
      const keys = ['gold', 'white', 'warm'];
      flares.push({
        th: th,
        rr: coneR(t) * rand(0.6, 1.04),
        y: -TREE_H / 2 + t * TREE_H,
        size: rand(2.6, 5.6),
        a: rand(0.45, 0.95),
        tw: rand(0.5, 1.5),
        ph: rand(0, TAU),
        rot: rand(0, TAU),
        spin: rand(-0.35, 0.35),
        exp: rand(0.4, 1.5),
        burst: Math.pow(Math.random(), 1.4) * 240 - 12,
        dy: rand(-1, 1),
        delay: Math.random() * 0.7,
        spread: rand(160, 520),
        spr: SPR.flare[keys[(Math.random() * keys.length) | 0]]
      });
    }

    // 空间浮尘
    dust = [];
    for (let i = 0; i < (reduced ? 100 : 230); i++) {
      dust.push({
        x: rand(-TREE_R * 2.8, TREE_R * 2.8),
        y: rand(-TREE_H / 2 - 90, TREE_H / 2 + 90),
        z: rand(-520, 460),
        size: rand(0.5, 1.7),
        a: rand(0.06, 0.34),
        tw: rand(0.3, 1.4),
        ph: rand(0, TAU),
        drift: rand(0.4, 1.6),
        color: Math.random() < 0.45 ? '#ffe0a8' : '#f3c073'
      });
    }

    // 地面金屑
    floorDust = [];
    for (let i = 0; i < (reduced ? 140 : 380); i++) {
      const a = Math.random() * TAU;
      const rr = Math.pow(Math.random(), 0.55) * TREE_R * 1.95;
      floorDust.push({
        x: Math.cos(a) * rr,
        y: -TREE_H / 2 + rand(-34, 22),
        z: Math.sin(a) * rr * 0.8 + rand(-30, 30),
        size: rand(0.7, 2.3),
        a: rand(0.2, 0.9),
        tw: rand(0.7, 2.4),
        ph: rand(0, TAU)
      });
    }

    // 挂饰
    baubles = [];
    for (let i = 0; i < 12; i++) {
      const t = rand(0.08, 0.84);
      const idx = i % BAUBLE_COLORS.length;
      baubles.push({
        kind: 'bauble',
        t: t,
        th: rand(0, TAU),
        rr: coneR(t) * rand(0.66, 0.98),
        y: -TREE_H / 2 + t * TREE_H,
        r: rand(8, 14),
        spr: SPR.bauble[idx],
        pa: 1
      });
    }
  }

  // ------------------------------------------------------- 照片位
  // 默认九张照片的构图：角度决定屏幕横向位置，高度 t 决定纵位
  const PHOTO_SLOTS = [
    { t: 0.82, a: 70, rr: 152, w: 58 },
    { t: 0.62, a: 14, rr: 174, w: 74 },
    { t: 0.6, a: 166, rr: 178, w: 60 },
    { t: 0.56, a: 90, rr: 158, w: 66 },
    { t: 0.47, a: 0, rr: 206, w: 60 },
    { t: 0.44, a: 139, rr: 150, w: 66 },
    { t: 0.34, a: 54, rr: 142, w: 72 },
    { t: 0.18, a: 149, rr: 182, w: 62 },
    { t: 0.1, a: 107, rr: 170, w: 78 }
  ];

  // 在已有照片之间找一个空位（按三维空间里的平面距离）
  function freePlacement() {
    let best = null;
    let bestGap = -1;
    for (let k = 0; k < 14; k++) {
      const t = rand(0.12, 0.86);
      const th = rand(0, TAU);
      const rr = TREE_R * rand(0.7, 1.0) + 8;
      const x = Math.cos(th) * rr;
      const y = -TREE_H / 2 + t * TREE_H;
      let gap = 9999;
      for (let i = 0; i < photos.length; i++) {
        const q = photos[i];
        const qx = Math.cos(q.th) * q.rr;
        const qy = q.y;
        gap = Math.min(gap, Math.hypot(x - qx, y - qy));
      }
      if (gap > bestGap) {
        bestGap = gap;
        best = { t: t, th: th, rr: rr };
      }
    }
    return best;
  }

  function placePhoto(p, index, isNew) {
    const slot = PHOTO_SLOTS[index];
    let t, th, rr, w;
    if (slot) {
      t = slot.t;
      th = (slot.a * Math.PI) / 180;
      rr = slot.rr;
      w = slot.w;
    } else {
      const free = freePlacement();
      t = free.t;
      th = free.th;
      rr = free.rr;
      w = rand(58, 82);
    }
    p.t = t;
    p.y = -TREE_H / 2 + t * TREE_H;
    p.th = th;
    p.rr = rr;
    p.w = w;
    p.roll = rand(-0.19, 0.19);
    p.ph = rand(0, TAU);
    p.bob = rand(4, 9);
    p.swirlA = rand(-0.7, 0.7);
    p.rollScatter = rand(-0.55, 0.55);
    p.dyP = rand(-40, 45);
    p.birth = STILL ? -99 : isNew ? state.t : 0.7 + index * 0.11;
    p.enter = 0;
    p.pz = 0;
    p.pa = 0;
  }

  function addPhoto(source, caption, url) {
    if (photos.length >= 14) photos.shift();
    const photo = {
      kind: 'photo',
      source: source,
      caption: caption || '我的照片',
      url: url || ''
    };
    placePhoto(photo, photos.length + (photos.length ? 1 : 0), true);
    buildPolaroid(photo);
    photos.push(photo);
    return photo;
  }

  function buildDefaultPhotos() {
    const defs = [
      ['灯火', sceneBokeh],
      ['大雪', sceneSnow],
      ['礼物', sceneGift],
      ['冬夜', sceneTree],
      ['颂歌', sceneBauble],
      ['平安夜', sceneCandle],
      ['初雪', sceneWindow],
      ['花环', sceneWreath],
      ['星河', sceneStars]
    ];
    photos = [];
    defs.forEach((d, i) => {
      const img = photoCanvas(d[1]);
      const photo = {
        kind: 'photo',
        source: img,
        caption: d[0],
        url: img.toDataURL('image/jpeg', 0.9)
      };
      placePhoto(photo, i, false);
      buildPolaroid(photo);
      photos.push(photo);
    });
  }

  // ------------------------------------------------------- 屏幕元素
  function buildStars() {
    stars = [];
    const n = Math.round(clamp((W * H) / 9000, 90, 240));
    for (let i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H * 0.98,
        r: rand(0.5, 1.6),
        a: rand(0.12, 0.6),
        ph: rand(0, TAU),
        sp: rand(0.3, 1.5),
        warm: Math.random() < 0.32
      });
    }
  }

  function buildSnow() {
    snow = [];
    const n = Math.round(clamp((W * H) / 26000, 22, 60));
    for (let i = 0; i < n; i++) {
      snow.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: rand(0.8, 2.6),
        vy: rand(5, 17),
        sway: rand(5, 24),
        ph: rand(0, TAU),
        a: rand(0.05, 0.22)
      });
    }
  }

  function buildBokeh() {
    bokeh = [];
    const base = cy + (TREE_H / 2) * (CAM_F / CAM_D) * fit;
    for (let i = 0; i < 22; i++) {
      bokeh.push({
        x: cx + rand(-W * 0.5, W * 0.5),
        y: base + rand(-H * 0.2, H * 0.13),
        r: rand(34, 150),
        a: rand(0.03, 0.1),
        ph: rand(0, TAU),
        sp: rand(0.2, 0.7)
      });
    }
  }

  // ------------------------------------------------------- 布局
  function layout() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const portrait = H > W * 1.08;
    const targetH = Math.min(H * (portrait ? 0.65 : 0.8), W * 1.9, 1180);
    fit = targetH / (TREE_H * (CAM_F / CAM_D));
    wide = portrait ? 1 : 1.3;

    cx = W * 0.5;
    cy = H * (portrait ? 0.487 : 0.515);

    bgGrad = ctx.createRadialGradient(cx, cy * 0.94, 0, cx, cy, Math.max(W, H) * 0.88);
    bgGrad.addColorStop(0, '#1a130b');
    bgGrad.addColorStop(0.45, '#0e0a07');
    bgGrad.addColorStop(1, '#040406');

    buildStars();
    buildSnow();
    buildBokeh();
  }

  // ------------------------------------------------------- 更新
  function update(dt) {
    state.t += dt;
    if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / 2.4);
    if (state.pulse > 0) state.pulse = Math.max(0, state.pulse - dt / 1.3);

    if (!state.dragging) {
      state.rot += state.spin * dt;
      state.spin *= Math.pow(0.12, dt);
      if (state.auto) state.rot += 0.132 * dt;
    }

    state.gVel += (state.gTarget * 2.8 - state.gVel) * Math.min(1, dt * 5);
    state.rot += state.gVel * dt;

    const target = state.scatterTarget;
    state.scatterVel += (target - state.scatter) * 34 * dt;
    state.scatterVel -= state.scatterVel * Math.min(1, 7.5 * dt);
    state.scatter += state.scatterVel * dt;
    if (Math.abs(target - state.scatter) < 0.0015 && Math.abs(state.scatterVel) < 0.002) {
      state.scatter = target;
      state.scatterVel = 0;
    }

    state.zoom += (state.zoomTarget - state.zoom) * Math.min(1, dt * 6);

    for (let i = 0; i < snow.length; i++) {
      const s = snow[i];
      s.y += s.vy * dt;
      s.x += Math.sin(state.t * 0.4 + s.ph) * s.sway * dt;
      if (s.y > H + 6) {
        s.y = -6;
        s.x = Math.random() * W;
      }
    }

    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      const e = easeOut(clamp((state.t - p.birth) / 0.9, 0, 1));
      p.enter = e;
    }
  }

  // ------------------------------------------------------- 投影
  const proj = { x: 0, y: 0, k: 0 };

  function project(x, y, z) {
    const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
    proj.x = cx + x * k;
    proj.y = cy - y * k;
    proj.k = k;
    return proj;
  }

  function computeTreeParticles() {
    const sc = state.scatter;
    const rot = state.rot;

    for (let i = 0; i < specks.length; i++) {
      const p = specks[i];
      const e = easeOut(clamp(state.intro * 1.5 - p.delay * 0.55, 0, 1));
      const a = p.th + rot + p.swirl * sc;
      const rr = p.rr + sc * p.burst + (1 - e) * p.spread;
      const z = Math.sin(a) * rr;
      const x = Math.cos(a) * rr;
      const y = p.y + sc * p.dy * 65 + (1 - e) * p.up;
      const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
      p.px = cx + x * k * wide;
      p.py = cy - y * k;
      p.pk = k;
      p.pz = z;
      p.pe = e;
    }

    for (let i = 0; i < garland.length; i++) {
      const p = garland[i];
      const e = easeOut(clamp(state.intro * 1.5 - p.delay * 0.55, 0, 1));
      const a = p.th + rot + sc * 0.35;
      const rr = p.rr + sc * p.burst + (1 - e) * p.spread;
      const z = Math.sin(a) * rr;
      const x = Math.cos(a) * rr;
      const y = p.y + sc * p.dy * 70 + (1 - e) * 180;
      const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
      p.px = cx + x * k * wide;
      p.py = cy - y * k;
      p.pk = k;
      p.pz = z;
      p.pe = e;
    }

    for (let i = 0; i < flares.length; i++) {
      const p = flares[i];
      const e = easeOut(clamp(state.intro * 1.5 - p.delay * 0.55, 0, 1));
      const a = p.th + rot + p.rot * 0.3;
      const rr = p.rr + sc * p.burst + (1 - e) * p.spread;
      const z = Math.sin(a) * rr;
      const x = Math.cos(a) * rr;
      const y = p.y + sc * p.dy * 100 + (1 - e) * p.spread * 0.6;
      const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
      p.px = cx + x * k * wide;
      p.py = cy - y * k;
      p.pk = k;
      p.pz = z;
      p.pe = e;
    }
  }

  function computeObjects() {
    const sc = state.scatter;
    const rot = state.rot;

    for (let i = 0; i < baubles.length; i++) {
      const b = baubles[i];
      const a = b.th + rot;
      const rr = b.rr * (1 + sc * 0.85);
      const z = Math.sin(a) * rr;
      const x = Math.cos(a) * rr;
      const y = b.y + sc * Math.sin(a * 2) * 40;
      const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
      b.px = cx + x * k * wide;
      b.py = cy - y * k;
      b.pz = z;
      b.pa = 0.5 + 0.5 * clamp((z + TREE_R) / (TREE_R * 2), 0, 1);
      b.ps = b.r * 2 * k * (160 / 88);
    }

    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      const a = p.th + rot + sc * p.swirlA;
      const rr = p.rr + sc * 46;
      const z = Math.sin(a) * rr;
      const x = Math.cos(a) * rr;
      const bob = Math.sin(state.t * 0.7 + p.ph) * p.bob * (1 + sc * 1.1);
      const y = p.y + bob + sc * p.dyP;
      const k = (CAM_F / (CAM_D - z)) * fit * state.zoom;
      const enterScale = 0.6 + 0.4 * p.enter + 0.08 * Math.sin(p.enter * Math.PI);
      p.px = cx + x * k * wide;
      p.py = cy - y * k;
      p.pz = z;
      p.pw = p.w * k * enterScale;
      p.proll = p.roll + sc * p.rollScatter + Math.sin(state.t * 0.5 + p.ph) * 0.018;
      const depth = 0.5 + 0.5 * clamp((z + TREE_R * 1.15) / (TREE_R * 2.3), 0, 1);
      p.pa = depth * p.enter;
      p.scaleK = p.pw / p.spriteW;
      p.drawW = p.sprite.width * p.scaleK;
      p.drawH = p.sprite.height * p.scaleK;
      p.hw = p.pw / 2;
      p.hh = (p.spriteH * p.scaleK) / 2;
    }
  }

  // ------------------------------------------------------- 绘制
  function drawStarsBg() {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.65 + 0.35 * Math.sin(state.t * s.sp + s.ph);
      ctx.fillStyle = s.warm
        ? 'rgba(255,232,196,' + (s.a * tw).toFixed(3) + ')'
        : 'rgba(226,236,255,' + (s.a * tw).toFixed(3) + ')';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
  }

  function drawAmbient() {
    const zoomK = (CAM_F / CAM_D) * fit * state.zoom;
    const baseY = cy + (TREE_H / 2) * zoomK;

    const g = ctx.createRadialGradient(cx, baseY, 0, cx, baseY, Math.max(W, H) * 0.6);
    g.addColorStop(0, 'rgba(206,132,48,0.20)');
    g.addColorStop(0.35, 'rgba(146,88,30,0.09)');
    g.addColorStop(1, 'rgba(90,50,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 锥体体积光：让光点之间产生暖雾，树体更像实体
    const fade = 1 - state.scatter * 0.72;
    ctx.globalCompositeOperation = 'lighter';
    const layers = 13;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const yy = cy - (-TREE_H / 2 + t * TREE_H) * zoomK;
      const w = Math.max(16, coneR(t) * 2 * zoomK);
      const h = Math.max(8, w * 0.22);
      const rg = ctx.createRadialGradient(cx, yy, 0, cx, yy, w * 0.62);
      rg.addColorStop(0, 'rgba(255,190,100,' + (0.042 * fade).toFixed(3) + ')');
      rg.addColorStop(0.5, 'rgba(238,148,58,' + (0.014 * fade).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(238,148,58,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(cx, yy, w * 0.62, h, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawBokehBg() {
    for (let i = 0; i < bokeh.length; i++) {
      const b = bokeh[i];
      const pulse = 0.75 + 0.25 * Math.sin(state.t * b.sp + b.ph);
      ctx.globalAlpha = b.a * pulse;
      const s = b.r * 2;
      ctx.drawImage(SPR.soft, b.x - b.r, b.y - b.r, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawDust() {
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const y = d.y + Math.sin(state.t * 0.3 + d.ph) * 14 * d.drift + state.scatter * 60;
      const k = (CAM_F / (CAM_D - d.z)) * fit * state.zoom;
      const x = cx + d.x * k * wide;
      const py = cy - y * k;
      const tw = 0.6 + 0.4 * Math.sin(state.t * d.tw + d.ph);
      const s = d.size * k * 5;
      ctx.globalAlpha = d.a * tw;
      ctx.drawImage(SPR.glow[d.color], x - s / 2, py - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawSpecks(front) {
    for (let i = 0; i < specks.length; i++) {
      const p = specks[i];
      if (p.pz >= 0 !== front) continue;
      const tw = 0.62 + 0.38 * Math.sin(state.t * p.tw + p.ph);
      const depth = clamp((p.pz + TREE_R * 2) / (TREE_R * 4), 0, 1);
      const alpha = p.a * p.pe * (0.55 + 0.45 * tw) * (0.58 + 0.42 * depth) * 1.14;
      if (alpha < 0.015) continue;
      const s = p.size * p.pk * (0.8 + 0.45 * tw) * 4.9;
      if (s < 0.7) continue;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(p.spr, p.px - s / 2, p.py - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawGarland(front) {
    for (let i = 0; i < garland.length; i++) {
      const p = garland[i];
      if (p.pz >= 0 !== front) continue;
      const tw = 0.55 + 0.45 * Math.sin(state.t * p.tw + p.ph);
      const alpha = p.a * p.pe * (0.5 + 0.5 * tw) * 1.15;
      const s = p.size * p.pk * 5.8;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(SPR.glow['#ffe0a8'], p.px - s / 2, p.py - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawFlares(front) {
    for (let i = 0; i < flares.length; i++) {
      const p = flares[i];
      if (p.pz >= 0 !== front) continue;
      const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(state.t * p.tw + p.ph), 1.6);
      const alpha = p.a * p.pe * tw * 1.1;
      if (alpha < 0.02) continue;
      const s = p.size * p.pk * 12 * (0.75 + 0.35 * tw);
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.translate(p.px, p.py);
      ctx.rotate(p.rot + state.t * p.spin * 0.4);
      ctx.drawImage(p.spr, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloor() {
    const baseY = cy + (TREE_H / 2) * (CAM_F / CAM_D) * fit * state.zoom;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, baseY, 0, cx, baseY, W * 0.55);
    g.addColorStop(0, 'rgba(255,196,104,0.17)');
    g.addColorStop(0.4, 'rgba(214,140,50,0.075)');
    g.addColorStop(1, 'rgba(160,90,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < floorDust.length; i++) {
      const d = floorDust[i];
      const k = (CAM_F / (CAM_D - d.z)) * fit * state.zoom;
      const x = cx + d.x * k * wide;
      const y = cy - d.y * k;
      const tw = 0.55 + 0.45 * Math.sin(state.t * d.tw + d.ph);
      const s = d.size * k * 6;
      ctx.globalAlpha = d.a * tw * 0.9;
      ctx.drawImage(SPR.soft, x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawOpaque() {
    const list = [];
    for (let i = 0; i < baubles.length; i++) list.push(baubles[i]);
    for (let i = 0; i < photos.length; i++) list.push(photos[i]);
    list.sort((a, b) => a.pz - b.pz);

    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.kind === 'bauble') {
        ctx.globalAlpha = o.pa;
        ctx.drawImage(o.spr, o.px - o.ps / 2, o.py - o.ps / 2, o.ps, o.ps);
      } else {
        if (o.pa <= 0.01) continue;
        if (state.hover === o) {
          ctx.save();
          ctx.translate(o.px, o.py);
          ctx.rotate(o.proll);
          const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, o.drawW * 0.8);
          hg.addColorStop(0, 'rgba(255,214,150,0.3)');
          hg.addColorStop(0.55, 'rgba(255,196,120,0.1)');
          hg.addColorStop(1, 'rgba(255,180,100,0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(0, 0, o.drawW * 0.8, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        ctx.globalAlpha = o.pa;
        ctx.translate(o.px, o.py);
        ctx.rotate(o.proll);
        ctx.drawImage(o.sprite, -o.drawW / 2, -o.drawH / 2, o.drawW, o.drawH);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStar() {
    const reveal = easeOut(clamp((state.intro - 0.5) / 0.5, 0, 1));
    if (reveal <= 0.001) return;

    const yWorld = TREE_H / 2 + 14;
    const k = (CAM_F / CAM_D) * fit * state.zoom;
    const px = cx;
    const py = cy - yWorld * k;
    const pulse = 0.92 + 0.08 * Math.sin(state.t * 1.7);
    const R = 28 * fit * reveal * pulse;

    ctx.save();
    ctx.translate(px, py);
    ctx.globalCompositeOperation = 'lighter';

    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 3.2);
    g.addColorStop(0, 'rgba(255,226,160,0.34)');
    g.addColorStop(0.22, 'rgba(255,196,110,0.13)');
    g.addColorStop(1, 'rgba(255,184,92,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 3.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.rotate(state.t * 0.05);
    for (let i = 0; i < 8; i++) {
      const len = R * (i % 2 === 0 ? 4.6 : 2.7) * pulse;
      const lg = ctx.createLinearGradient(0, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,230,172,0.22)');
      lg.addColorStop(1, 'rgba(255,206,124,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.1);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, R * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(TAU / 8);
    }
    ctx.restore();

    const sg = ctx.createLinearGradient(0, -R, 0, R * 0.75);
    sg.addColorStop(0, '#fff4d0');
    sg.addColorStop(0.4, '#f4c877');
    sg.addColorStop(1, '#c78c3a');
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? R * 0.43 : R;
      const xx = Math.cos(ang) * rad;
      const yy = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = sg;
    ctx.shadowColor = 'rgba(255,210,140,0.9)';
    ctx.shadowBlur = 26 * fit;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = (i % 2 ? R * 0.43 : R) * 0.52;
      const xx = Math.cos(ang) * rad;
      const yy = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,246,0.28)';
    ctx.fill();

    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSnow() {
    for (let i = 0; i < snow.length; i++) {
      const s = snow[i];
      const tw = 0.6 + 0.4 * Math.sin(state.t * 0.6 + s.ph);
      ctx.globalAlpha = s.a * tw;
      const size = s.r * 4;
      ctx.drawImage(SPR.soft, s.x - size / 2, s.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPulse() {
    if (state.pulse <= 0.001) return;
    const p = state.pulse;
    const r = (1 - p) * Math.max(W, H) * 0.6 + 40;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,214,150,' + (p * p * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    drawAmbient();
    drawStarsBg();

    ctx.globalCompositeOperation = 'lighter';
    drawBokehBg();
    drawDust();
    drawSpecks(false);
    drawGarland(false);
    drawFlares(false);
    drawFloor();

    ctx.globalCompositeOperation = 'source-over';
    drawOpaque();

    ctx.globalCompositeOperation = 'lighter';
    drawSpecks(true);
    drawGarland(true);
    drawFlares(true);
    drawStar();
    drawSnow();
    drawPulse();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

    // ------------------------------------------------------- 主循环
  let last = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    // 视口变化（移动端地址栏、窗口缩放）时立即重排，不必等待 resize 事件
    if (window.innerWidth !== W || window.innerHeight !== H) layout();

    update(dt);
    computeTreeParticles();
    computeObjects();
    render();
  }

  // ------------------------------------------------------- 交互
  let drag = null;

  function pickPhoto(mx, my) {
    let best = null;
    let bestZ = -Infinity;
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      if (p.pa < 0.18) continue;
      const dx = mx - p.px;
      const dy = my - p.py;
      const c = Math.cos(-p.proll);
      const s = Math.sin(-p.proll);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= p.hw && Math.abs(ly) <= p.hh && p.pz > bestZ) {
        best = p;
        bestZ = p.pz;
      }
    }
    return best;
  }

  function setHover(p) {
    if (state.hover === p) return;
    state.hover = p;
    canvas.classList.toggle('is-over-photo', !!p);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      lastX: e.clientX,
      moved: 0,
      start: performance.now(),
      lastT: performance.now()
    };
    state.dragging = true;
    state.spin = 0;
    canvas.classList.add('is-dragging');
    setHover(null);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drag || drag.id !== e.pointerId) {
      if (e.pointerType === 'mouse') setHover(pickPhoto(e.clientX, e.clientY));
      return;
    }
    const now = performance.now();
    const dx = e.clientX - drag.lastX;
    const dtt = Math.max(8, now - drag.lastT);
    drag.lastX = e.clientX;
    drag.lastT = now;
    drag.moved += Math.abs(dx);

    state.rot += dx * 0.0072;
    state.spin = clamp((dx * 0.0072) / (dtt / 1000) * 0.55, -7, 7);
  });

  function endDrag(e) {
    if (!drag) return;
    const wasClick = drag.moved < 7 && performance.now() - drag.start < 480;
    const x = e.clientX;
    const y = e.clientY;
    drag = null;
    state.dragging = false;
    canvas.classList.remove('is-dragging');

    if (wasClick) {
      const hit = pickPhoto(x, y);
      if (hit && typeof api.onPhotoSelect === 'function') api.onPhotoSelect(hit);
    }
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function () {
    drag = null;
    state.dragging = false;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('pointerleave', function () {
    if (!drag) setHover(null);
  });

  canvas.addEventListener(
    'wheel',
    function (e) {
      e.preventDefault();
      state.zoomTarget = clamp(state.zoomTarget * (1 - e.deltaY * 0.0011), 0.68, 1.42);
    },
    { passive: false }
  );

  window.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (document.querySelector('.modal:not([hidden])')) return;
    if (e.key === 'ArrowLeft') state.rot -= 0.14;
    if (e.key === 'ArrowRight') state.rot += 0.14;
    if (e.key === '+' || e.key === '=') state.zoomTarget = clamp(state.zoomTarget * 1.08, 0.68, 1.42);
    if (e.key === '-' || e.key === '_') state.zoomTarget = clamp(state.zoomTarget / 1.08, 0.68, 1.42);
  });

  let resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 120);
  });

  document.addEventListener('visibilitychange', function () {
    last = 0;
  });

  // ------------------------------------------------------- API
  const api = {
    onPhotoSelect: null,
    onScatterChange: null,

    setScatter: function (on) {
      const next = on ? 1 : 0;
      if (state.scatterTarget === next) return;
      state.scatterTarget = next;
      state.pulse = 1;
      if (typeof api.onScatterChange === 'function') api.onScatterChange(!!on);
    },

    getScattered: function () {
      return state.scatterTarget > 0.5;
    },

    setAutoRotate: function (on) {
      state.auto = !!on;
    },

    getAutoRotate: function () {
      return state.auto;
    },

    addPhoto: function (source, caption, url) {
      const p = addPhoto(source, caption, url);
      state.pulse = 0.8;
      return p;
    },

    photoCount: function () {
      return photos.length;
    },

    gesture: function (dx, intensity) {
      state.gTarget = clamp(dx * intensity, -1, 1);
    },

    gestureEnd: function () {
      state.gTarget = 0;
    },

    burst: function () {
      state.pulse = 1;
    },

    focus: function () {
      canvas.focus();
    }
  };

  window.TreeStage = api;

  // ------------------------------------------------------- 启动
  if (STILL) {
    document.body.classList.add('still');
    document.body.classList.add('is-ready');
    if (STILL_SCATTER) {
      state.scatter = 1;
      state.scatterTarget = 1;
      state.scatterVel = 0;
    }
  }
  buildSprites();
  buildTree();
  buildDefaultPhotos();
  layout();
  requestAnimationFrame(frame);

  if (!STILL) {
    window.setTimeout(function () {
      document.body.classList.add('is-ready');
    }, 260);
  }
})();

