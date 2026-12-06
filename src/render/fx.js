/* ============================================================
 * 特效：墨点、飞白、印、数字
 * ------------------------------------------------------------
 * 只做「看得出发生了什么」的那几层，不堆粒子。
 * 所有特效都由 sim 的 events 驱动，画面不会先于判定。
 * ============================================================ */
import { rgba } from './backdrop.js';

const TAU = Math.PI * 2;
const FONT_NUM = '"Ma Shan Zheng", "Noto Serif SC", serif';
const FONT_UI = '"Noto Serif SC", serif';

function blob(ctx, x, y, r, color, alpha, spikes = 7) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i <= spikes; i++) {
    const a = (i / spikes) * TAU;
    const rr = r * (0.62 + Math.random() * 0.55);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.86;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class Fx {
  constructor() {
    this.items = [];
    this.motes = [];
    for (let i = 0; i < 46; i++) {
      this.motes.push({
        x: Math.random() * 1280,
        y: Math.random() * 720,
        r: 0.6 + Math.random() * 1.6,
        sp: 4 + Math.random() * 12,
        a: 0.03 + Math.random() * 0.07,
        ph: Math.random() * TAU
      });
    }
    this.ultT = 0;
    this.ultKey = null;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.slowmo = 0;
  }

  /* ---------------- 事件 → 特效 ---------------- */
  handle(ev) {
    switch (ev.type) {
      case 'hit': {
        this.splat(ev.x, ev.y, ev.hex, ev.big ? 12 : 7);
        this.text(ev.x + (Math.random() - 0.5) * 30, ev.y - 10 - Math.random() * 6, String(ev.dmg),
          ev.crit ? 26 : ev.big ? 24 : 18, ev.crit ? '#ad3a2c' : '#231f19', ev.crit);
        if (ev.crit) this.ring(ev.x, ev.y, 10, 40, '#ad3a2c', 0.35, 0.28);
        break;
      }
      case 'kill': {
        this.shards(ev.x, ev.y, ev.glyph, ev.hex, ev.r, ev.boss);
        this.ring(ev.x, ev.y, ev.r * 0.6, ev.boss ? 220 : 62, '#8c3329', 0.5, 0.5);
        if (ev.boss) this.text(ev.x, ev.y - ev.r, '破', 46, '#ad3a2c', true);
        break;
      }
      case 'boom': {
        this.ring(ev.x, ev.y, ev.r * 0.3, ev.r, ev.hex, 0.5, 0.4);
        this.splat(ev.x, ev.y, ev.hex, 18);
        break;
      }
      case 'seal': {
        this.text(ev.x, ev.y - 16, '印', 28, '#ad3a2c', true);
        this.ring(ev.x, ev.y, 8, 46, '#ad3a2c', 0.5, 0.3);
        break;
      }
      case 'stagger': {
        this.text(ev.x, ev.y - 18, '僵', 22, '#3a342b', false);
        break;
      }
      case 'reso': {
        this.text(ev.x, ev.y - 24, ev.txt, 20, '#ad3a2c', true);
        break;
      }
      case 'cast': {
        /* 飞行类（剑/箭/炮）的轨迹由弹体自己画，这里只给一点出手的顿 */
        if (ev.mode === 'field' || ev.mode === 'arrow' || ev.mode === 'shell' || ev.mode === 'boomerang') {
          this.ring(ev.pts[0].x, ev.pts[0].y, 5, 22, ev.hex, 0.28, 0.16);
          break;
        }
        const w = Math.min(ev.width, 74);
        this.ribbon(ev.pts, w, ev.hex, ev.tier ? 0.88 : 0.78, ev.tier ? 1.2 : 1);
        break;
      }
      case 'slash': case 'claw': case 'bite': case 'ram': case 'echo': {
        this.ribbon(ev.pts, ev.width, ev.hex, ev.echo ? 0.5 : 0.8, 1);
        break;
      }
      case 'gust': {
        this.ribbon(ev.pts, Math.max(60, ev.width * 0.6), ev.hex, 0.34, 1.5);
        break;
      }
      case 'bolt': {
        this.bolt(ev.x, ev.y, ev.r, ev.hex);
        break;
      }
      case 'array': {
        this.arrayRing(ev.x, ev.y, ev.r, ev.hex);
        break;
      }
      case 'hexRing': {
        this.ring(ev.x, ev.y, 20, ev.r, ev.hex, 0.4, 0.7);
        break;
      }
      case 'hurt': {
        this.splat(ev.x, ev.y, '#8c3329', 10);
        this.text(ev.x + 8, ev.y - 20, '-' + ev.dmg, 22, '#8c3329', true);
        break;
      }
      case 'heal': {
        this.rise(ev.x, ev.y, '#3e6b60', ev.amount ? '+' + Math.round(ev.amount) : '');
        break;
      }
      case 'inkpop': {
        this.rise(ev.x, ev.y, '#231f19', '+' + Math.round(ev.amount) + ' 墨');
        break;
      }
      case 'rampage': {
        this.ring(ev.x, ev.y, 10, 220, '#ad3a2c', 0.6, 0.8);
        this.text(ev.x, ev.y - 46, '狂 兽', 40, '#ad3a2c', true);
        break;
      }
      case 'rampEnd': {
        this.ring(ev.x, ev.y, 60, 10, '#8c877c', 0.3, 0.3);
        break;
      }
      case 'prey': {
        this.text(ev.x, ev.y - 20, '猎', 24, '#ad3a2c', true);
        break;
      }
      case 'rend': {
        this.text(ev.x, ev.y - 24, ev.txt || '裂帛', 28, '#ad3a2c', true);
        this.splat(ev.x, ev.y, '#ad3a2c', 14);
        break;
      }
      case 'ult': {
        this.ultKey = ev.key;
        this.ultT = 0;
        this.zoomTarget = 1.07;
        this.ring(ev.x, ev.y, 20, 240, ev.hex, 0.55, 0.7);
        break;
      }
      case 'ultBurst': {
        this.ring(ev.x, ev.y, 40, 300, ev.hex, 0.7, 0.6);
        break;
      }
      case 'radGet': {
        this.text(ev.x, ev.y, '得 一 笔', 26, ev.hex, true);
        break;
      }
      case 'style': {
        break;
      }
      case 'switchWeapon': {
        break;
      }
      case 'dash': {
        this.dash(ev.x0, ev.y0, ev.x1, ev.y1, ev.hex);
        break;
      }
      case 'projHit': {
        this.splat(ev.x, ev.y, ev.hex, 4);
        break;
      }
      case 'hazardBoom': {
        if (ev.kind === 'circle') {
          this.ring(ev.x, ev.y, ev.r * 0.4, ev.r * 1.1, '#8c3329', 0.55, 0.4);
        } else {
          this.ring(ev.x, ev.y, 20, 90, '#8c3329', 0.4, 0.4);
        }
        break;
      }
      case 'hookLine': {
        this.line(ev.x, ev.y, ev.x + ev.dx * ev.len, ev.y + ev.dy * ev.len, ev.hex, 0.5);
        break;
      }
      case 'gather': {
        this.ring(ev.x, ev.y, ev.r, 20, ev.hex, 0.4, 0.5);
        break;
      }
      case 'skill': {
        this.text(ev.x, ev.y, ev.name, 22, '#231f19', false);
        break;
      }
      case 'noInk': {
        break;
      }
      default:
        break;
    }
  }

  /* ---------------- 生成器 ---------------- */
  splat(x, y, hex, n) {
    for (let i = 0; i < n; i++) {
      if (this.items.length > 520) break;
      const a = Math.random() * TAU;
      const sp = 30 + Math.random() * 190;
      const r = 1 + Math.random() * (n > 10 ? 4.2 : 2.6);
      this.items.push({
        k: 'drop', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        r, hex, life: 0.32 + Math.random() * 0.4, t: 0, g: 210
      });
    }
  }

  ring(x, y, r0, r1, hex, alpha, life) {
    this.items.push({ k: 'ring', x, y, r0, r1, hex, alpha, life, t: 0 });
  }

  text(x, y, txt, size, hex, crit) {
    this.items.push({
      k: 'text', x, y, txt, size, hex, t: 0,
      life: crit ? 0.95 : 0.72, vy: crit ? -52 : -42, vx: (Math.random() - 0.5) * 22
    });
  }

  ribbon(pts, width, hex, alpha, grow) {
    if (!pts || pts.length < 2) return;
    this.items.push({
      k: 'ribbon', pts: pts.map((p) => ({ x: p.x, y: p.y })),
      width, hex, alpha, t: 0, life: 0.36, grow: grow || 1
    });
  }

  bolt(x, y, r, hex) {
    const pts = [{ x, y: y - 140 }];
    let cx = x, cy = y - 140;
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      cx = x + (Math.random() - 0.5) * r * 0.7;
      cy = y - 140 + (140 + 10) * (i / steps);
      pts.push({ x: cx, y: cy });
    }
    this.items.push({ k: 'bolt', pts, hex, t: 0, life: 0.2 });
    this.ring(x, y, 6, r, hex, 0.4, 0.26);
  }

  arrayRing(x, y, r, hex) {
    this.items.push({ k: 'arrayRing', x, y, r, hex, t: 0, life: 0.6 });
    this.ring(x, y, r * 0.2, r, hex, 0.3, 0.5);
  }

  rise(x, y, hex, txt) {
    for (let i = 0; i < 5; i++) {
      this.items.push({
        k: 'mote', x: x + (Math.random() - 0.5) * 22, y: y + (Math.random() - 0.5) * 12,
        vy: -30 - Math.random() * 40, r: 1 + Math.random() * 2, hex,
        t: 0, life: 0.6 + Math.random() * 0.4
      });
    }
    if (txt) this.text(x, y - 26, txt, 17, hex, false);
  }

  dash(x0, y0, x1, y1, hex) {
    this.items.push({ k: 'dash', x0, y0, x1, y1, hex, t: 0, life: 0.26 });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      this.items.push({
        k: 'drop', x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k,
        vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30,
        r: 1 + Math.random() * 2.6, hex, life: 0.4, t: 0, g: 60
      });
    }
  }

  shards(x, y, glyph, hex, r, boss) {
    const n = boss ? 26 : 11;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = 60 + Math.random() * (boss ? 320 : 190);
      this.items.push({
        k: 'shard', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9,
        w: 2 + Math.random() * (boss ? 8 : 4), h: 8 + Math.random() * (boss ? 26 : 14),
        hex, t: 0, life: 0.6 + Math.random() * 0.5, g: 420
      });
    }
    /* 字本身化成一片淡墨 */
    this.items.push({ k: 'fade', x, y, glyph, r, hex, t: 0, life: 0.45 });
  }

  line(x1, y1, x2, y2, hex, alpha) {
    this.items.push({ k: 'line', x1, y1, x2, y2, hex, alpha, t: 0, life: 0.24 });
  }

  /* ---------------- 更新 ---------------- */
  update(dt) {
    for (const p of this.items) {
      p.t += dt;
      if (p.k === 'drop' || p.k === 'shard') {
        p.vy += (p.g || 200) * dt;
        p.vx *= Math.exp(-2.4 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.k === 'shard') p.rot += p.vr * dt;
      } else if (p.k === 'text') {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        p.vy *= Math.exp(-2.2 * dt);
      } else if (p.k === 'mote') {
        p.y += p.vy * dt;
      }
    }
    this.items = this.items.filter((p) => p.t < p.life);

    /* 环境飞尘 */
    for (const m of this.motes) {
      m.y -= m.sp * dt;
      m.x += Math.sin(m.ph + m.y * 0.01) * 4 * dt;
      if (m.y < -6) { m.y = 726; m.x = Math.random() * 1280; }
    }

    if (this.ultT >= 0) {
      this.ultT += dt;
      if (this.ultT > 1.6) { this.ultT = -1; this.zoomTarget = 1; }
    }
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 5);
  }

  /* ---------------- 绘制 ---------------- */
  drawAmbient(ctx) {
    ctx.save();
    ctx.fillStyle = '#231f19';
    for (const m of this.motes) {
      ctx.globalAlpha = m.a;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  draw(ctx, t) {
    /* 分两层：底层是地上的环/连线，上层是墨点与数字 */
    for (const p of this.items) {
      const k = p.t / p.life;
      if (p.k === 'ring') drawRing(ctx, p, k);
      else if (p.k === 'arrayRing') drawArrayRing(ctx, p, k, t);
      else if (p.k === 'line') drawLine(ctx, p, k);
      else if (p.k === 'dash') drawDash(ctx, p, k);
    }
    for (const p of this.items) {
      const k = p.t / p.life;
      if (p.k === 'ribbon') drawRibbonFx(ctx, p, k);
      else if (p.k === 'bolt') drawBolt(ctx, p, k);
      else if (p.k === 'drop') drawDrop(ctx, p, k);
      else if (p.k === 'shard') drawShard(ctx, p, k);
      else if (p.k === 'text') drawText(ctx, p, k);
      else if (p.k === 'mote') drawMote(ctx, p, k);
      else if (p.k === 'fade') drawFade(ctx, p, k);
    }
  }
}

/* ---------------- 各颗粒 ---------------- */
function drawRing(ctx, p, k) {
  const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 2));
  ctx.save();
  ctx.globalAlpha = p.alpha * (1 - k);
  ctx.strokeStyle = p.hex;
  ctx.lineWidth = Math.max(0.6, 3.2 * (1 - k));
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawArrayRing(ctx, p, k, t) {
  ctx.save();
  ctx.globalAlpha = 0.5 * (1 - k);
  ctx.strokeStyle = p.hex;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * (0.8 + k * 0.2), t * 0.6, t * 0.6 + 4.6);
  ctx.stroke();
  ctx.setLineDash([]);
  /* 四角的小印 */
  for (let i = 0; i < 4; i++) {
    const a = t * 0.4 + (i * TAU) / 4;
    const x = p.x + Math.cos(a) * p.r * 0.82;
    const y = p.y + Math.sin(a) * p.r * 0.82;
    ctx.globalAlpha = 0.4 * (1 - k);
    ctx.fillStyle = p.hex;
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  ctx.restore();
}

function drawLine(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = p.alpha * (1 - k);
  ctx.strokeStyle = p.hex;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(p.x1, p.y1);
  ctx.lineTo(p.x2, p.y2);
  ctx.stroke();
  ctx.restore();
}

function drawDash(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = 0.35 * (1 - k);
  ctx.strokeStyle = p.hex;
  ctx.lineWidth = 12 * (1 - k);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x0, p.y0);
  ctx.lineTo(p.x1, p.y1);
  ctx.stroke();
  ctx.restore();
}

function drawRibbonFx(ctx, p, k) {
  const pts = p.pts;
  const n = pts.length;
  if (n < 2) return;
  const alpha = p.alpha * (1 - k * 0.8);
  const maxW = p.width * p.grow;
  if (maxW < 2) return;

  /* 一笔：中段粗、两头细，像真的按下去的笔锋 */
  const L = [], R = [], N = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m; dy /= m;
    const swell = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.92)), 0.62);
    const w = maxW * (0.10 + 0.90 * swell) * 0.5;
    L.push({ x: pts[i].x - dy * w, y: pts[i].y + dx * w });
    R.push({ x: pts[i].x + dy * w, y: pts[i].y - dx * w });
    N.push({ x: -dy, y: dx, w });
  }

  ctx.save();
  /* 墨色：起笔浓、收笔枯 */
  const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
  g.addColorStop(0, rgba(p.hex, Math.min(0.95, alpha * 1.15)));
  g.addColorStop(0.55, rgba(p.hex, alpha * 0.62));
  g.addColorStop(1, rgba(p.hex, alpha * 0.14));

  ctx.beginPath();
  ctx.moveTo(L[0].x, L[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i].x, L[i].y);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i].x, R[i].y);
  ctx.closePath();
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fill();

  /* 飞白：几道留白的干笔，让色块透气 */
  ctx.strokeStyle = 'rgba(249,244,231,.30)';
  ctx.lineCap = 'round';
  const hairs = [0.25, 0.5, 0.72];
  for (let h = 0; h < hairs.length; h++) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const off = (hairs[h] - 0.5) * 2 * N[i].w * 0.72;
      const x = pts[i].x + N[i].x * off;
      const y = pts[i].y + N[i].y * off;
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.lineWidth = Math.max(0.6, maxW * 0.035);
    ctx.globalAlpha = 0.5 * (1 - k);
    ctx.stroke();
  }

  /* 笔心一点浓墨 */
  ctx.globalAlpha = alpha * 0.22;
  ctx.strokeStyle = '#231f19';
  ctx.lineWidth = Math.max(1, maxW * 0.09);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  /* 起笔的顿 */
  ctx.globalAlpha = Math.min(0.9, alpha);
  ctx.fillStyle = p.hex;
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y, Math.max(1.5, maxW * 0.09), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBolt(ctx, p, k) {
  const a = 1 - k;
  ctx.save();
  ctx.globalAlpha = a * 0.28;
  ctx.strokeStyle = p.hex;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p.pts[0].x, p.pts[0].y);
  for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i].x, p.pts[i].y);
  ctx.stroke();

  ctx.globalAlpha = a;
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p.pts[0].x, p.pts[0].y);
  for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i].x, p.pts[i].y);
  ctx.stroke();
  ctx.restore();
}

function drawDrop(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.9;
  ctx.fillStyle = p.hex;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * (1 - k * 0.4), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawShard(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.85;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = '#231f19';
  ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
  ctx.restore();
}

function drawText(ctx, p, k) {
  const pop = k < 0.18 ? 0.7 + (k / 0.18) * 0.4 : 1.05 - Math.min(0.05, (k - 0.18) * 0.1);
  ctx.save();
  ctx.globalAlpha = k < 0.75 ? 1 : (1 - k) / 0.25;
  ctx.translate(p.x, p.y);
  ctx.scale(pop, pop);
  ctx.font = `${p.size}px ${p.size > 22 ? FONT_NUM : FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(249,244,231,.85)';
  ctx.strokeText(p.txt, 0, 0);
  ctx.fillStyle = p.hex;
  ctx.fillText(p.txt, 0, 0);
  ctx.restore();
}

function drawMote(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.85;
  ctx.fillStyle = p.hex;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFade(ctx, p, k) {
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.5;
  ctx.translate(p.x, p.y);
  ctx.font = `600 ${Math.round(p.r * 2.1)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#231f19';
  ctx.fillText(p.glyph, 0, 0);
  ctx.restore();
}
