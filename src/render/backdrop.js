/* ============================================================
 * 背景：一张会呼吸的纸
 * ------------------------------------------------------------
 * 静态部分（纸纹、远山、界栏、暗角）预渲染成一张 2× 的位图，
 * 每关只生成一次；动态部分（雾、飞尘、月色）每帧很便宜地叠上去。
 * ============================================================ */

const VW = 1280;
const VH = 720;
const SS = 1.5;          // 背景超采样倍率

const cache = new Map();

function rnd(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/* 一条山脊：多组正弦 + 一点锯齿，避免太顺 */
function ridgePath(g, w, h, baseY, amp, phase, color, alpha, blur) {
  const r = rnd((phase * 977) | 0);
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-10, h + 10);
  const step = 18;
  for (let x = -10; x <= w + 10; x += step) {
    const y = baseY
      - Math.abs(Math.sin(x * 0.0016 + phase)) * amp
      - Math.sin(x * 0.0041 + phase * 2.1) * amp * 0.34
      - Math.sin(x * 0.0009 + phase * 0.7) * amp * 0.55
      - (r() - 0.5) * amp * 0.06;
    g.lineTo(x, y);
  }
  g.lineTo(w + 10, h + 10);
  g.closePath();
  g.fill();
  g.restore();
}

/* 山石的「皴」：脊线下方几道短横笔 */
function ridgeTexture(g, w, h, baseY, amp, phase, color, alpha) {
  const r = rnd((phase * 331) | 0);
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (let i = 0; i < 150; i++) {
    const x = r() * w;
    const y = baseY + r() * amp * 1.4;
    const len = 8 + r() * 34;
    g.globalAlpha = alpha * (0.25 + r() * 0.75);
    g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len, y + (r() - 0.5) * 4);
    g.stroke();
  }
  g.restore();
}

export function makeBackdrop(palette, seed = 1) {
  const key = (palette.accent || '') + '|' + (palette.sky && palette.sky[0]) + '|' + seed;
  if (cache.has(key)) return cache.get(key);

  const cw = Math.round(VW * SS);
  const ch = Math.round(VH * SS);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const g = cv.getContext('2d');
  g.scale(SS, SS);

  const r = rnd(seed * 7919 + 13);
  const sky = palette.sky || ['#f1e9d7', '#e4d8bf'];

  /* 天：上浓下透 */
  const sg = g.createLinearGradient(0, 0, 0, VH);
  sg.addColorStop(0, sky[0]);
  sg.addColorStop(0.55, sky[1]);
  sg.addColorStop(0.78, blend(sky[1], palette.mist || '#f7f2e5', 0.55));
  sg.addColorStop(1, palette.mist || '#f7f2e5');
  g.fillStyle = sg;
  g.fillRect(0, 0, VW, VH);

  /* 月 / 日：一枚淡圆 + 两圈光晕 */
  if (palette.moon) {
    const mx = VW * 0.79, my = VH * 0.19, mr = 62;
    const halo = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.4);
    halo.addColorStop(0, 'rgba(255,251,238,.55)');
    halo.addColorStop(0.4, 'rgba(255,251,238,.16)');
    halo.addColorStop(1, 'rgba(255,251,238,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(mx, my, mr * 3.4, 0, 6.2832); g.fill();
    const mg = g.createRadialGradient(mx - mr * 0.2, my - mr * 0.2, mr * 0.1, mx, my, mr);
    mg.addColorStop(0, 'rgba(255,253,244,.78)');
    mg.addColorStop(0.75, 'rgba(250,245,230,.55)');
    mg.addColorStop(1, 'rgba(246,240,222,.18)');
    g.fillStyle = mg;
    g.beginPath(); g.arc(mx, my, mr, 0, 6.2832); g.fill();
    /* 月面一点斑 */
    g.fillStyle = 'rgba(210,198,172,.28)';
    g.beginPath(); g.arc(mx - 18, my + 12, 13, 0, 6.2832); g.fill();
    g.beginPath(); g.arc(mx + 20, my - 16, 8, 0, 6.2832); g.fill();
  } else {
    /* 早上：一侧的暖光 */
    const sx = VW * 0.18, sy = VH * 0.12;
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, VW * 0.5);
    sun.addColorStop(0, 'rgba(255,246,220,.75)');
    sun.addColorStop(0.25, 'rgba(255,240,205,.22)');
    sun.addColorStop(1, 'rgba(255,240,205,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, VW, VH);
  }

  /* 远山四层：越远越淡、越虚 */
  const far = palette.far || '#d3c8b2';
  const mid = palette.mid || '#a89e87';
  const near = palette.near || '#6d6759';
  ridgePath(g, VW, VH, VH * 0.50, VH * 0.16, 0.6, far, 0.34);
  ridgeTexture(g, VW, VH, VH * 0.50, VH * 0.16, 0.6, far, 0.20);
  ridgePath(g, VW, VH, VH * 0.58, VH * 0.14, 2.2, mixHex(far, mid, 0.5), 0.30);
  ridgePath(g, VW, VH, VH * 0.66, VH * 0.12, 4.1, mid, 0.26);
  ridgeTexture(g, VW, VH, VH * 0.66, VH * 0.12, 4.1, mid, 0.18);
  ridgePath(g, VW, VH, VH * 0.74, VH * 0.10, 1.4, near, 0.20);
  ridgeTexture(g, VW, VH, VH * 0.74, VH * 0.10, 1.4, near, 0.14);

  /* 山脚的雾：横向柔光，把山和地接起来 */
  const mist = g.createLinearGradient(0, VH * 0.44, 0, VH * 0.82);
  mist.addColorStop(0, 'rgba(250,246,236,0)');
  mist.addColorStop(0.45, 'rgba(250,246,236,.34)');
  mist.addColorStop(0.72, 'rgba(250,246,236,.16)');
  mist.addColorStop(1, 'rgba(250,246,236,0)');
  g.fillStyle = mist;
  g.fillRect(0, VH * 0.44, VW, VH * 0.38);

  /* 地：一条比纸略暖的暗带，给脚底一个落脚处 */
  const gl = g.createLinearGradient(0, VH * 0.66, 0, VH);
  gl.addColorStop(0, rgba(palette.accent || '#8c877c', 0));
  gl.addColorStop(1, rgba(palette.accent || '#8c877c', 0.055));
  g.fillStyle = gl;
  g.fillRect(0, VH * 0.66, VW, VH * 0.34);

  /* 山腰的墨云：几团很软的暗块，把远山压下去一点 */
  for (let i = 0; i < 4; i++) {
    const cx = VW * (0.1 + r() * 0.8);
    const cy = VH * (0.34 + r() * 0.2);
    const rr = 140 + r() * 220;
    const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
    cg.addColorStop(0, 'rgba(70,60,46,.055)');
    cg.addColorStop(0.6, 'rgba(70,60,46,.02)');
    cg.addColorStop(1, 'rgba(70,60,46,0)');
    g.fillStyle = cg;
    g.beginPath();
    g.ellipse(cx, cy, rr, rr * 0.32, 0, 0, 6.2832);
    g.fill();
  }

  /* 天上几只「人」字，给空处一点动静 */
  g.strokeStyle = near;
  g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = VW * (0.12 + r() * 0.7);
    const by = VH * (0.09 + r() * 0.16);
    const bs = 5 + r() * 5;
    g.globalAlpha = 0.10 + r() * 0.08;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(bx - bs, by);
    g.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.6, bx, by - bs * 0.15);
    g.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.6, bx + bs, by);
    g.stroke();
  }
  g.globalAlpha = 1;

  /* 纸纤维：短细线，一半暗一半亮 */
  g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = r() * VW, y = r() * VH;
    const a = r() * Math.PI;
    const len = 3 + r() * 12;
    g.globalAlpha = 0.014 + r() * 0.026;
    g.strokeStyle = r() < 0.7 ? '#8c877c' : '#fffaf0';
    g.lineWidth = 0.5 + r() * 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  g.globalAlpha = 1;

  /* 很淡的米字格：只在画面中段露一点，提醒「这是纸」 */
  g.strokeStyle = 'rgba(25,23,19,.045)';
  g.lineWidth = 1;
  const cell = 148;
  for (let x = cell; x < VW - 20; x += cell) {
    g.beginPath(); g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, VH); g.stroke();
  }
  for (let y = cell; y < VH - 20; y += cell) {
    g.beginPath(); g.moveTo(0, Math.round(y) + 0.5); g.lineTo(VW, Math.round(y) + 0.5); g.stroke();
  }

  /* 洒金：极少几粒暖色 */
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.06 + r() * 0.12;
    g.fillStyle = r() < 0.18 ? '#ad3a2c' : '#a9873d';
    g.beginPath();
    g.arc(r() * VW, r() * VH, 0.5 + r() * 1.2, 0, 6.2832);
    g.fill();
  }
  g.globalAlpha = 1;

  /* 四角的飞白断笔：让纸边不空 */
  g.strokeStyle = near;
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const edge = i % 4;
    let x, y, a;
    if (edge === 0) { x = r() * VW; y = 16 + r() * 30; a = 0.1 + r() * 0.25; }
    else if (edge === 1) { x = r() * VW; y = VH - 16 - r() * 30; a = Math.PI - 0.2 + r() * 0.4; }
    else if (edge === 2) { x = 16 + r() * 26; y = r() * VH; a = Math.PI / 2 + (r() - 0.5) * 0.5; }
    else { x = VW - 16 - r() * 26; y = r() * VH; a = -Math.PI / 2 + (r() - 0.5) * 0.5; }
    const len = 16 + r() * 60;
    g.globalAlpha = 0.03 + r() * 0.05;
    g.lineWidth = 0.8 + r() * 2.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  g.globalAlpha = 1;

  /* 暗角 + 内框 */
  const vg = g.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.3, VW / 2, VH / 2, Math.max(VW, VH) * 0.76);
  vg.addColorStop(0, 'rgba(30,24,16,0)');
  vg.addColorStop(0.66, 'rgba(30,24,16,.035)');
  vg.addColorStop(1, 'rgba(30,24,16,.14)');
  g.fillStyle = vg;
  g.fillRect(0, 0, VW, VH);

  g.strokeStyle = 'rgba(25,23,19,.20)';
  g.lineWidth = 1;
  g.strokeRect(13.5, 13.5, VW - 27, VH - 27);
  g.strokeStyle = 'rgba(25,23,19,.07)';
  g.strokeRect(19.5, 19.5, VW - 39, VH - 39);

  /* 左下角落款的位置留一枚极淡的印 */
  g.save();
  g.globalAlpha = 0.10;
  g.translate(64, VH - 64);
  g.rotate(-0.06);
  g.strokeStyle = '#ad3a2c';
  g.lineWidth = 3;
  g.strokeRect(-19, -19, 38, 38);
  g.fillStyle = '#ad3a2c';
  g.font = '26px "Ma Shan Zheng", KaiTi, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('轨', 0, 1);
  g.restore();

  const bg = { canvas: cv, palette, w: VW, h: VH };
  cache.set(key, bg);
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  return bg;
}

/* 每帧：雾、浮尘、光 */
export function drawBackdrop(ctx, bg, t, camX = 0, camY = 0) {
  ctx.drawImage(bg.canvas, 0, 0, VW, VH);

  /* 三层雾：很慢地横移，给静态画面一点呼吸 */
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 3; i++) {
    const y = VH * (0.42 + i * 0.13);
    const x = ((t * (7 + i * 4) + i * 460) % (VW + 700)) - 350 - camX * 6;
    const rw = 420 + i * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rw);
    g.addColorStop(0, 'rgba(252,248,238,.20)');
    g.addColorStop(0.55, 'rgba(252,248,238,.09)');
    g.addColorStop(1, 'rgba(252,248,238,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rw * 0.28, 0, 0, 6.2832);
    ctx.fill();
  }
  ctx.restore();

  /* 光斑：极淡的一道斜光，随时间缓慢呼吸 */
  const lg = ctx.createLinearGradient(0, 0, VW * 0.7, VH);
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.22);
  lg.addColorStop(0, `rgba(255,250,235,${0.05 + pulse * 0.04})`);
  lg.addColorStop(0.45, 'rgba(255,250,235,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, VW, VH);
}

/* ---------------- 颜色小工具 ---------------- */
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const m = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function blend(hex, other, t) { return mixHex(hex, other, t); }

export { rgba };
