/* ============================================================
 * 渲染总装
 * ------------------------------------------------------------
 * 顺序：纸 → 地上的墨（场、预告）→ 人与字（按 y 排）→ 飞出去的东西
 *      → 特效 → 压边的暗角与红光。
 * 世界坐标固定 1280×720，画布多大都只是整体缩放。
 * ============================================================ */
import { drawBackdrop, makeBackdrop, rgba } from './backdrop.js';
import { drawPlayer, drawEnemy, drawCarveFace } from './figures.js';
import { Fx } from './fx.js';

const VW = 1280;
const VH = 720;
const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scale = 1;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.bg = null;
    this.stageKey = null;
    this.w = VW;
    this.h = VH;
    this.t = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  resize(cssW, cssH) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(cssW * this.dpr));
    const ph = Math.max(1, Math.round(cssH * this.dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.scale = (cssW / VW) * this.dpr;
    this.w = cssW;
    this.h = cssH;
  }

  setBackdrop(palette, seed) {
    const key = (palette && palette.accent) + '|' + seed;
    if (key === this.stageKey) return;
    this.stageKey = key;
    this.bg = makeBackdrop(palette, seed || 1);
  }

  render(w, fx, dt) {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    /* 屏幕抖动 */
    const shake = w.shake;
    this.shakeX = (Math.random() - 0.5) * shake;
    this.shakeY = (Math.random() - 0.5) * shake;
    ctx.save();
    ctx.translate(this.shakeX, this.shakeY);

    /* 大招时轻轻推近 */
    const zoom = fx.zoom;
    if (zoom !== 1) {
      ctx.translate(VW / 2, VH / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-VW / 2, -VH / 2);
    }

    drawBackdrop(ctx, this.bg, this.t, this.shakeX);
    fx.drawAmbient(ctx);

    drawFields(ctx, w, this.t);
    drawHazards(ctx, w, this.t);
    drawTelegraphs(ctx, w, this.t);

    /* 人与字按脚底 y 排，前面的挡住后面的 */
    const list = [];
    for (const e of w.enemies) if (!e.dead) list.push({ y: e.y + e.r, kind: 'e', e });
    list.push({ y: w.player.y + 20, kind: 'p' });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.kind === 'e') drawEnemy(ctx, it.e, this.t);
      else drawPlayer(ctx, w, this.t);
    }
    drawCarveFaceIf(ctx, w, this.t);

    drawProjectiles(ctx, w, this.t);
    drawEnemyProjectiles(ctx, w, this.t);
    drawAimGuide(ctx, w, this.t);

    fx.draw(ctx, this.t);

    ctx.restore();

    drawOverlays(ctx, w, this.t, fx);
  }
}

/* ================= 地面：场 ================= */
function drawFields(ctx, w, t) {
  for (const f of w.fields) {
    const k = f.t / f.life;
    const fade = k > 0.75 ? (1 - k) / 0.25 : 1;
    const hex = f.hex || '#5a5148';
    ctx.save();
    ctx.globalAlpha = fade;

    if (f.kind === 'puddle') {
      ctx.globalAlpha = fade * 0.20;
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = fade * 0.4;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r * (0.9 + Math.sin(t * 2 + f.x) * 0.03), f.r * 0.58, 0, 0, TAU);
      ctx.stroke();
    } else if (f.kind === 'fire') {
      ctx.globalAlpha = fade * 0.5;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, 'rgba(173,58,44,.5)');
      g.addColorStop(0.6, 'rgba(173,58,44,.18)');
      g.addColorStop(1, 'rgba(173,58,44,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * 0.7, 0, 0, TAU);
      ctx.fill();
      /* 三束火舌 */
      for (let i = 0; i < 3; i++) {
        const ph = t * 7 + i * 2.1;
        const fx0 = f.x + Math.sin(ph) * f.r * 0.45;
        const hh = 12 + Math.sin(ph * 1.7) * 6;
        ctx.globalAlpha = fade * 0.5;
        ctx.strokeStyle = i % 2 ? '#c0602f' : '#ad3a2c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(fx0, f.y + 4);
        ctx.quadraticCurveTo(fx0 + 4, f.y - hh * 0.5, fx0 - 2, f.y - hh);
        ctx.stroke();
      }
    } else if (f.kind === 'array') {
      ctx.globalAlpha = fade * 0.5;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = fade * 0.28;
      ctx.setLineDash([3, 9]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 0.74, t * 0.5, t * 0.5 + 5.4);
      ctx.stroke();
      ctx.setLineDash([]);
      /* 中心一枚「阵」字 */
      ctx.globalAlpha = fade * 0.30;
      ctx.fillStyle = hex;
      ctx.font = '28px "Ma Shan Zheng", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('阵', f.x, f.y + 1);
    } else if (f.kind === 'arrowmark') {
      ctx.globalAlpha = fade * 0.5;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(f.x + i * 8 - 4, f.y - 10);
        ctx.lineTo(f.x + i * 8 + 6, f.y + 10);
        ctx.stroke();
      }
    } else if (f.kind === 'inkwell') {
      ctx.globalAlpha = fade * 0.26;
      ctx.fillStyle = '#120f0b';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = fade * 0.5;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 0.6 + Math.sin(t * 2.4) * 3, 0, TAU);
      ctx.stroke();
    } else if (f.kind === 'stone') {
      ctx.globalAlpha = fade * 0.3;
      ctx.fillStyle = '#4a463f';
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + f.x;
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(a) * f.r * 0.4, f.y + Math.sin(a) * f.r * 0.3, 4 + (i % 3) * 2, 0, TAU);
        ctx.fill();
      }
    } else if (f.kind === 'echo') {
      ctx.globalAlpha = fade * 0.22;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r * (1 + (1 - fade) * 0.2), f.r * 0.6, 0, 0, TAU);
      ctx.stroke();
    } else if (f.kind === 'vortex') {
      ctx.globalAlpha = fade * 0.4;
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.35 + i * 0.22), t * 2 + i * 1.2, t * 2 + i * 1.2 + 3.4);
        ctx.stroke();
      }
    } else if (f.kind === 'crack') {
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + f.x * 0.01;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(a) * f.r * 0.9, f.y + Math.sin(a) * f.r * 0.7);
        ctx.stroke();
      }
    } else if (f.kind === 'carve') {
      ctx.globalAlpha = fade * 0.4;
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = Math.max(4, f.width * 0.18);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.x - Math.cos(f.ang) * f.len / 2, f.y - Math.sin(f.ang) * f.len / 2);
      ctx.lineTo(f.x + Math.cos(f.ang) * f.len / 2, f.y + Math.sin(f.ang) * f.len / 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ================= 地面：碑的招式预告 ================= */
function drawHazards(ctx, w, t) {
  for (const h of w.hazards) {
    if (h.done) continue;
    const k = Math.min(1, h.t / h.warn);
    ctx.save();
    if (h.kind === 'circle') {
      ctx.globalAlpha = 0.10 + k * 0.16;
      ctx.fillStyle = '#8c3329';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#8c3329';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      /* 中间的收缩圈：涨满就落 */
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * (1 - k * 0.65), 0, TAU);
      ctx.stroke();
    } else {
      const dx = Math.cos(h.ang), dy = Math.sin(h.ang);
      ctx.translate(h.x, h.y);
      ctx.rotate(h.ang);
      ctx.globalAlpha = 0.10 + k * 0.14;
      ctx.fillStyle = '#8c3329';
      ctx.fillRect(-h.len / 2, -h.width / 2, h.len, h.width);
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#8c3329';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.strokeRect(-h.len / 2, -h.width / 2, h.len, h.width);
      ctx.setLineDash([]);
      /* 刻痕：一道正在划出来的口子 */
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-h.len / 2, 0);
      ctx.lineTo(-h.len / 2 + h.len * k, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ================= 敌人的起手预告 ================= */
function drawTelegraphs(ctx, w, t) {
  for (const e of w.enemies) {
    if (e.dead || e.windup <= 0 || e.spawnT > 0) continue;
    const A = e.atk;
    const total = A.windup || 0.5;
    const k = 1 - Math.max(0, e.windup) / total;
    ctx.save();
    ctx.globalAlpha = 0.10 + k * 0.20;
    ctx.fillStyle = '#8c3329';
    ctx.strokeStyle = '#8c3329';
    ctx.lineWidth = 1.4;

    if (A.kind === 'swing') {
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.arc(e.x, e.y, A.range + 8, e.aimAng - A.arc / 2, e.aimAng + A.arc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.35 + k * 0.3;
      ctx.stroke();
    } else if (A.kind === 'thrust') {
      ctx.translate(e.x, e.y);
      ctx.rotate(e.aimAng);
      ctx.fillRect(0, -A.lane - 6, A.range, (A.lane + 6) * 2);
      ctx.globalAlpha = 0.4;
      ctx.strokeRect(0, -A.lane - 6, A.range, (A.lane + 6) * 2);
    } else if (A.kind === 'shoot') {
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(e.aimAng) * A.range, e.y + Math.sin(e.aimAng) * A.range);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawCarveFaceIf(ctx, w, t) {
  for (const e of w.enemies) if (e.boss && !e.dead) drawCarveFace(ctx, e, t);
}

/* ================= 飞出去的东西 ================= */
function drawProjectiles(ctx, w, t) {
  for (const pr of w.projectiles) {
    if (pr.kind === 'soul') {
      drawSoul(ctx, pr, t);
      continue;
    }
    const pos = atDist(pr.pts, pr.cum, pr.s);
    const p2 = atDist(pr.pts, pr.cum, pr.kind === 'sword' && pr.phase === 'back' ? pr.s + 26 : pr.s - 26);
    const ang = Math.atan2(pos.y - p2.y, pos.x - p2.x);

    ctx.save();
    if (pr.kind === 'sword' || pr.kind === 'ultsword') {
      const len = pr.kind === 'ultsword' ? 64 : 46;
      /* 拖尾 */
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = pr.hex;
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      /* 剑身：一枚两头尖的墨片 */
      ctx.globalAlpha = 0.95;
      ctx.translate(pos.x, pos.y);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
      g.addColorStop(0, 'rgba(35,31,25,.55)');
      g.addColorStop(0.6, '#231f19');
      g.addColorStop(1, pr.hex);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, 0);
      ctx.quadraticCurveTo(0, -7.5, -len * 0.48, 0);
      ctx.quadraticCurveTo(0, 7.5, len * 0.52, 0);
      ctx.fill();
      /* 一点高光 */
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#f9f4e7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-len * 0.3, -1.4);
      ctx.lineTo(len * 0.35, -1.4);
      ctx.stroke();
    } else if (pr.kind === 'arrow') {
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#231f19';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pos.x - Math.cos(ang) * 12, pos.y - Math.sin(ang) * 12);
      ctx.stroke();
      /* 箭头一点朱 */
      ctx.fillStyle = '#ad3a2c';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 2.2, 0, TAU);
      ctx.fill();
    } else if (pr.kind === 'shell') {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#231f19';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 9, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = pr.hex;
      ctx.beginPath();
      ctx.arc(pos.x + 2, pos.y - 2, 4, 0, TAU);
      ctx.fill();
      /* 落点圈 */
      const end = pr.pts[pr.pts.length - 1];
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 12);
      ctx.strokeStyle = pr.hex;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(end.x, end.y, pr.radius * 0.85, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSoul(ctx, s, t) {
  ctx.save();
  const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 18);
  g.addColorStop(0, 'rgba(52,72,66,.85)');
  g.addColorStop(0.5, 'rgba(52,72,66,.35)');
  g.addColorStop(1, 'rgba(52,72,66,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 18, 0, TAU);
  ctx.fill();
  /* 一缕尾巴 */
  ctx.strokeStyle = 'rgba(35,40,36,.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.quadraticCurveTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04, s.x - s.vx * 0.09, s.y - s.vy * 0.09);
  ctx.stroke();
  ctx.restore();
}

function drawEnemyProjectiles(ctx, w, t) {
  for (const e of w.eprojectiles) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#4a4238';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ad3a2c';
    ctx.beginPath();
    ctx.arc(e.x + 1.5, e.y - 1.5, e.r * 0.45, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/* ================= 瞄准辅助 ================= */
function drawAimGuide(ctx, w, t) {
  const p = w.player;
  if (p.hp <= 0) return;
  const a = Math.atan2(p.face.y, p.face.x);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = '#231f19';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 9]);
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34);
  ctx.lineTo(p.x + Math.cos(a) * 62, p.y + Math.sin(a) * 62);
  ctx.stroke();
  ctx.restore();
}

/* ================= 压边 ================= */
function drawOverlays(ctx, w, t, fx) {
  const p = w.player;
  const lowHp = p.hp / p.maxHp;

  /* 狂兽的红边 */
  if (p.rampage > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.34, VW / 2, VH / 2, VH * 0.78);
    g.addColorStop(0, 'rgba(120,26,18,0)');
    g.addColorStop(1, `rgba(120,26,18,${0.22 + pulse * 0.10})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
  }

  /* 残血：呼吸的红 */
  if (lowHp < 0.3) {
    const k = (0.3 - lowHp) / 0.3;
    const pulse = 0.45 + 0.55 * Math.sin(t * 4.2);
    const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.30, VW / 2, VH / 2, VH * 0.8);
    g.addColorStop(0, 'rgba(120,20,14,0)');
    g.addColorStop(1, `rgba(120,20,14,${0.12 + k * 0.22 * pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
  }

  /* 受击闪 */
  if (w.flash > 0) {
    ctx.fillStyle = `rgba(150,40,28,${Math.min(0.22, w.flash * 0.16)})`;
    ctx.fillRect(0, 0, VW, VH);
  }

  /* 底边压重：给 HUD 一条安静的底 */
  const bg = ctx.createLinearGradient(0, VH * 0.78, 0, VH);
  bg.addColorStop(0, 'rgba(25,20,14,0)');
  bg.addColorStop(1, 'rgba(25,20,14,.10)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, VH * 0.78, VW, VH * 0.22);
}

/* 路径上取点 */
function atDist(pts, cum, d) {
  if (!pts || !pts.length) return { x: 0, y: 0 };
  if (d <= 0) return { x: pts[0].x, y: pts[0].y };
  const total = cum[cum.length - 1];
  if (d >= total) return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
  let i = 1;
  while (i < cum.length && cum[i] < d) i++;
  const k = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return {
    x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k,
    y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k
  };
}
