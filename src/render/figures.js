/* ============================================================
 * 场上的人与字
 * ------------------------------------------------------------
 * 玩家：三种书体，三副骨架，全部用笔锋堆出来，不用贴图。
 * 敌人：直接把「坏字」写在纸上——它就是一个会走路的字。
 * ============================================================ */

/* 一笔：两端粗细不同的锥形笔画 */
export function taper(ctx, x1, y1, x2, y2, w1, w2, color, alpha = 1) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  ctx.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2);
  ctx.arc(x2, y2, w2 / 2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
  ctx.arc(x1, y1, w1 / 2, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function shadow(ctx, x, y, rx, ry, a = 0.16) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(40,32,20,${a})`);
  g.addColorStop(1, 'rgba(40,32,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832);
  ctx.fill();
  ctx.restore();
}

/* ============================================================
 * 玩家
 * ============================================================ */
export function drawPlayer(ctx, w, t) {
  const p = w.player;
  const job = w.jobKey;
  const face = p.face;
  const flip = face.x < 0 ? -1 : 1;
  const bob = Math.sin(t * 2.2) * 1.2 + (p.moving > 0.2 ? Math.sin(p.stepPhase * 2) * 1.6 : 0);
  const x = p.x;
  const y = p.y + bob;

  shadow(ctx, p.x, p.y + 24, 30, 10, 0.22);

  /* 蓄力：脚下聚一圈墨 */
  if (p.charging) {
    const k = Math.min(1, p.charge / 0.7);
    ctx.save();
    ctx.strokeStyle = `rgba(173,58,44,${0.25 + k * 0.5})`;
    ctx.lineWidth = 2 + k * 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 18, 24 - k * 8, 0, 6.2832);
    ctx.stroke();
    ctx.restore();
  }

  /* 狂兽：身后一圈翻腾的兽气 */
  if (p.rampage > 0) {
    ctx.save();
    /* 脚下的红圈：越接近结束越急 */
    const left = Math.max(0, p.rampage) / 10.5;
    ctx.globalAlpha = 0.35 + Math.sin(t * 10) * 0.1;
    ctx.strokeStyle = '#8c2b22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 22, 30 + Math.sin(t * 6) * 3, 9, 0, 0, 6.2832);
    ctx.stroke();
    /* 火星 */
    for (let i = 0; i < 7; i++) {
      const ph = (t * 1.8 + i * 0.73) % 1;
      const ex = p.x + Math.sin(i * 2.1 + t) * 26;
      const ey = p.y + 18 - ph * 52;
      ctx.globalAlpha = (1 - ph) * 0.75;
      ctx.fillStyle = i % 2 ? '#c0602f' : '#ad3a2c';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.4 + (1 - ph) * 1.2, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const a = 0.34 + Math.sin(t * 9) * 0.1;
    const g = ctx.createRadialGradient(x, y + 2, 6, x, y + 2, 52);
    g.addColorStop(0, `rgba(140,40,28,${a * 0.5})`);
    g.addColorStop(0.55, `rgba(120,32,22,${a * 0.18})`);
    g.addColorStop(1, 'rgba(120,32,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y + 2, 52, 0, 6.2832);
    ctx.fill();
    /* 三缕红黑气 */
    for (let i = 0; i < 3; i++) {
      const ang = t * 3 + i * 2.1;
      const rr = 26 + Math.sin(t * 5 + i) * 8;
      ctx.strokeStyle = `rgba(150,44,30,${0.22 + i * 0.05})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * 6, y + Math.sin(ang) * 4, rr, ang, ang + 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 受击闪白 */
  const hitFlash = p.invuln > 0.4 && p.hurtFlash > 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(face.y * 0.05);
  const ps = job === 'shou' ? 1.4 : 1.26;
  ctx.scale(flip * ps, ps);
  if (hitFlash) ctx.globalAlpha = 0.85;

  if (job === 'ren') drawRen(ctx, t, p);
  else if (job === 'gui') drawGui(ctx, t, p);
  else drawShou(ctx, t, p);

  ctx.restore();

  /* 脚下的印：一圈很淡的圆，指示判定中心 */
  ctx.save();
  ctx.strokeStyle = 'rgba(25,23,19,.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 24, 26, 8.5, 0, 0, 6.2832);
  ctx.stroke();
  ctx.restore();

  /* 猎印：兽盯上的那只，头顶标一下（画在这里省一次遍历） */
  if (w.job.fury && p.preyId) {
    const prey = w.enemies.find((e) => e.id === p.preyId && !e.dead);
    if (prey) {
      ctx.save();
      ctx.translate(prey.x, prey.y - prey.r - 16);
      ctx.rotate(Math.sin(t * 4) * 0.14);
      ctx.fillStyle = 'rgba(173,58,44,.9)';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(-6, -4);
      ctx.lineTo(6, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/* —— 人：正襟，袖子宽，手里一支长笔 —— */
function drawRen(ctx, t, p) {
  const sw = p.swing > 0 ? Math.sin((1 - p.swing / 0.16) * Math.PI) : 0;
  const lean = p.moving * 0.1;
  ctx.save();
  ctx.rotate(-lean);

  /* 后袖 */
  taper(ctx, -6, -16, -18 - sw * 6, -4 + sw * 4, 9, 5, '#2c2721', 0.9);
  /* 袍：由肩到摆，边缘故意不齐 */
  ctx.save();
  ctx.fillStyle = '#231f19';
  ctx.beginPath();
  ctx.moveTo(-9, -30);
  ctx.quadraticCurveTo(-3, -34, 9, -30);
  ctx.lineTo(13, -6);
  ctx.quadraticCurveTo(15, 8, 17, 17);
  ctx.lineTo(4, 15);
  ctx.lineTo(2, 18);
  ctx.lineTo(-5, 15);
  ctx.lineTo(-16, 18);
  ctx.quadraticCurveTo(-14, 4, -13, -8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  /* 衣纹：两道淡墨 */
  taper(ctx, -7, -20, -10, 8, 2.2, 1.2, '#4a453d', 0.55);
  taper(ctx, 5, -18, 9, 10, 2.0, 1.0, '#4a453d', 0.45);

  /* 腰带：一点朱 */
  ctx.fillStyle = '#ad3a2c';
  ctx.globalAlpha = 0.9;
  ctx.fillRect(-12, -6, 25, 2.6);
  ctx.globalAlpha = 1;

  /* 头 */
  ctx.fillStyle = '#231f19';
  ctx.beginPath();
  ctx.arc(1, -37, 7.4, 0, 6.2832);
  ctx.fill();
  /* 发髻 */
  taper(ctx, 0, -44, 3, -50, 5, 3, '#231f19', 0.95);

  /* 前袖 + 笔：出手时笔锋前刺 */
  const bx = 14 + sw * 16;
  const by = -16 - sw * 4;
  taper(ctx, 4, -24, bx, by, 9, 5, '#2c2721', 0.95);
  /* 笔杆 */
  taper(ctx, bx - 4, by + 2, bx + 16 + sw * 10, by - 6 - sw * 2, 3.2, 2.2, '#3a342b', 0.95);
  /* 笔头：蘸墨的尖 */
  ctx.fillStyle = '#191713';
  ctx.beginPath();
  ctx.moveTo(bx + 15 + sw * 10, by - 6 - sw * 2);
  ctx.lineTo(bx + 30 + sw * 12, by - 3 - sw * 3);
  ctx.lineTo(bx + 16 + sw * 10, by + 1 - sw * 2);
  ctx.closePath();
  ctx.fill();

  /* 出手：一道白痕表示挥笔 */
  if (sw > 0.01) {
    ctx.save();
    ctx.globalAlpha = sw * 0.5;
    ctx.strokeStyle = '#f7f1e2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx + 20, by - 4, 20, -1.1, 0.5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* —— 鬼：没有脚，下摆散成三缕烟 —— */
function drawGui(ctx, t, p) {
  ctx.save();
  /* 三缕飘带 */
  for (let i = 0; i < 3; i++) {
    const ph = t * 2.4 + i * 1.9;
    const sx = -6 + i * 6;
    ctx.strokeStyle = `rgba(35,31,25,${0.55 - i * 0.12})`;
    ctx.lineWidth = 4 - i * 0.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, -10);
    ctx.bezierCurveTo(sx - 6 + Math.sin(ph) * 5, 4, sx + 8 + Math.cos(ph) * 7, 12, sx + Math.sin(ph * 1.3) * 10, 22);
    ctx.stroke();
  }

  /* 虚的下摆 */
  const g = ctx.createLinearGradient(0, -18, 0, 14);
  g.addColorStop(0, 'rgba(35,31,25,.92)');
  g.addColorStop(0.7, 'rgba(35,31,25,.5)');
  g.addColorStop(1, 'rgba(35,31,25,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-11, -22);
  ctx.quadraticCurveTo(-14, -4, -8, 12);
  ctx.quadraticCurveTo(0, 18, 8, 12);
  ctx.quadraticCurveTo(14, -4, 11, -22);
  ctx.closePath();
  ctx.fill();

  /* 空心的头：一圈墨，里面是纸 */
  ctx.strokeStyle = '#231f19';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(1, -36, 9.6, 0.5, 6.2832 - 0.5);
  ctx.stroke();
  /* 两只眼 */
  ctx.fillStyle = '#ad3a2c';
  ctx.beginPath(); ctx.arc(-2.4, -37, 1.5, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(4.2, -37, 1.5, 0, 6.2832); ctx.fill();

  /* 一点篆书的钩 */
  taper(ctx, 10, -44, 17, -50, 3, 1.4, '#231f19', 0.8);
  taper(ctx, -9, -46, -15, -53, 2.6, 1.2, '#231f19', 0.7);

  /* 手：一只从袖里伸出的枯手 */
  taper(ctx, 8, -22, 18, -14, 4, 2.4, '#231f19', 0.9);
  ctx.restore();
}

/* —— 兽：伏着，肩高，前爪长 —— */
function drawShou(ctx, t, p) {
  ctx.save();
  const anger = p.rampage > 0 ? 1 : 0;
  const breathe = Math.sin(t * 3.4) * 1.1;
  const sw = p.swing > 0 ? Math.sin((1 - p.swing / 0.16) * Math.PI) : 0;

  /* 尾：一笔扫出去，末端分叉 */
  ctx.strokeStyle = 'rgba(32,28,22,.92)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(-15, -7);
  ctx.quadraticCurveTo(-30, -12 + Math.sin(t * 3) * 4, -42, -24 + Math.sin(t * 2.3) * 5);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-37, -20 + Math.sin(t * 2.3) * 5);
  ctx.lineTo(-47, -27 + Math.sin(t * 2.3) * 5);
  ctx.moveTo(-35, -16 + Math.sin(t * 2.3) * 5);
  ctx.lineTo(-46, -18 + Math.sin(t * 2.3) * 5);
  ctx.stroke();

  /* 后腿 */
  taper(ctx, -10, 0, -17, 13, 11, 6, '#231f19', 0.95);
  taper(ctx, -3, 1, -7, 14, 9, 5, '#231f19', 0.9);

  /* 躯干：一团压低的墨，肩高臀低 */
  const g = ctx.createLinearGradient(-20, -24, 10, 12);
  g.addColorStop(0, '#3a3328');
  g.addColorStop(0.55, '#26211a');
  g.addColorStop(1, '#15120e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(-5, -11 + breathe * 0.3, 21, 10.5, -0.1, 0, 6.2832);
  ctx.fill();
  /* 胸口 */
  ctx.beginPath();
  ctx.ellipse(8, -7 + breathe * 0.3, 10, 9, 0.1, 0, 6.2832);
  ctx.fill();

  /* 背脊的硬毛：向后倒，不朝天竖 */
  ctx.strokeStyle = '#15120e';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 5; i++) {
    const bx = -12 + i * 6;
    const by = -20 + i * 1.2 + breathe * 0.3;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 7, by - 5 - i * 0.6);
    ctx.stroke();
  }

  /* 前腿：落地，出手时向前刨 */
  taper(ctx, 8, -2, 12 + sw * 7, 12, 9, 6, '#231f19', 0.95);
  taper(ctx, 12, 1, 19 + sw * 9, 13, 7.5, 5, '#231f19', 0.9);
  /* 脚掌 */
  ctx.fillStyle = '#231f19';
  ctx.beginPath();
  ctx.ellipse(12 + sw * 7, 14, 6.5, 3, 0, 0, 6.2832);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(20 + sw * 9, 14.5, 5.5, 2.8, 0, 0, 6.2832);
  ctx.fill();

  /* 头：低伏朝前，外圈留一线纸色把头从身子里分出来 */
  ctx.fillStyle = '#231f19';
  ctx.beginPath();
  ctx.ellipse(16, -16, 9.4, 7.6, -0.22, 0, 6.2832);
  ctx.fill();
  /* 头顶一道极淡的反光，像湿墨未干 */
  ctx.strokeStyle = 'rgba(249,244,231,.30)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(16, -16, 8.6, -2.5, -1.1);
  ctx.stroke();
  /* 吻 */
  taper(ctx, 21, -13, 30, -8, 9, 4.6, '#231f19', 0.96);
  /* 上下颚：张口的一线红 */
  ctx.strokeStyle = 'rgba(173,58,44,.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(25, -9.5);
  ctx.lineTo(31, -7.5);
  ctx.stroke();
  /* 耳 / 角：向后挑 */
  taper(ctx, 11, -22, 6, -30, 5, 1.6, '#2c2721', 0.95);
  taper(ctx, 17, -23, 15, -31, 4.6, 1.5, '#2c2721', 0.9);
  /* 眼：一点朱，狂兽时更亮 */
  ctx.fillStyle = anger ? '#d4573f' : '#ad3a2c';
  ctx.beginPath();
  ctx.arc(18, -18, 2.1 + anger * 0.7, 0, 6.2832);
  ctx.fill();
  if (anger) {
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(18, -18, 5 + Math.sin(t * 12) * 1.5, 0, 6.2832);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* 狂兽：身上浮出三道旧伤 */
  if (anger) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#8c2b22';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-12 + i * 5, -14);
      ctx.lineTo(-6 + i * 5, -6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* 爪尖：三道朱 */
  ctx.strokeStyle = 'rgba(173,58,44,.9)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(24 + sw * 9, 13 + i * 1.6);
    ctx.lineTo(31 + sw * 9, 12 + i * 1.8);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================
 * 敌人：会走路的坏字
 * ============================================================ */
const GLYPH_FONT = '"Noto Serif SC", "Songti SC", "SimSun", serif';

export function drawEnemy(ctx, e, t) {
  const bob = Math.sin(t * 2 + e.bob) * (e.ai === 'dummy' ? 0.5 : 1.6);
  const spawn = e.spawnT > 0 ? 1 - e.spawnT / 0.55 : 1;
  const alpha = spawn < 0.35 ? spawn / 0.35 : 1;
  const x = e.x;
  const y = e.y + bob;

  shadow(ctx, e.x, e.y + e.r * 0.92, e.r * 1.25, e.r * 0.4, 0.2);

  /* 脚下的一摊墨：字的「身体」 */
  if (e.spawnT <= 0) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = '#231f19';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.r * 0.68, e.r * 0.82, e.r * 0.34, 0, 0, 6.2832);
    ctx.fill();
    ctx.globalAlpha = alpha * 0.10;
    for (let i = 0; i < 3; i++) {
      const dx = (i - 1) * e.r * 0.45;
      const h = e.r * (0.22 + i * 0.1);
      ctx.beginPath();
      ctx.ellipse(e.x + dx, e.y + e.r * 0.72 + h * 0.3, e.r * 0.14, h, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 出生：一圈收缩的红印 */
  if (e.spawnT > 0) {
    ctx.save();
    ctx.globalAlpha = 0.5 * (e.spawnT / 0.55) + 0.2;
    ctx.strokeStyle = '#ad3a2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, e.r * (1 + e.spawnT * 1.8), 0, 6.2832);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  /* 受击：整体一缩 */
  if (e.flash > 0) {
    const k = 1 + e.flash * 0.9;
    ctx.scale(k, 1 / k);
  }

  /* 硬直 / 眩晕：左右摇 */
  if (e.stunT > 0) ctx.rotate(Math.sin(t * 16) * 0.06);

  if (e.type === 'ying') {
    for (let i = 2; i >= 1; i--) {
      ctx.globalAlpha = alpha * 0.16 * i;
      drawGlyph(ctx, e, -i * 7, -i * 2, t);
    }
    ctx.globalAlpha = alpha;
  }
  if (e.type === 'jia') {
    ctx.globalAlpha = alpha * 0.28;
    drawGlyph(ctx, e, 5, -2, t);
    ctx.globalAlpha = alpha;
  }
  if (e.type === 'shi' || e.boss) drawStoneBack(ctx, e);
  else drawInkBody(ctx, e, t);

  drawGlyph(ctx, e, 0, 0, t);

  /* 受击白闪 */
  if (e.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, e.flash * 4) * alpha;
    ctx.fillStyle = '#fff6e6';
    ctx.font = `600 ${Math.round(e.r * 2.4)}px ${GLYPH_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.glyph, 0, 1);
    ctx.globalAlpha = alpha;
  }

  ctx.restore();

  /* 头顶状态 */
  drawStatus(ctx, e, t);
}

/* 字下面那副「身体」：几笔浓墨，只露轮廓，不抢字的形 */
function drawInkBody(ctx, e, t) {
  const r = e.r;
  const breathe = Math.sin(t * 2.4 + e.bob) * 0.06;
  const wide = e.type === 'jia' ? 1.5 : e.type === 'que' ? 0.72 : e.type === 'ying' ? 0.9 : 1.1;
  ctx.save();
  ctx.globalAlpha = e.type === 'ying' ? 0.10 : 0.17;
  ctx.fillStyle = '#231f19';
  /* 躯干：一笔竖锋，上窄下宽 */
  ctx.beginPath();
  ctx.moveTo(-r * 0.42 * wide, -r * 1.05);
  ctx.quadraticCurveTo(-r * 0.95 * wide, -r * 0.1, -r * 0.78 * wide, r * 1.02 + breathe * r);
  ctx.quadraticCurveTo(0, r * 1.35 + breathe * r, r * 0.78 * wide, r * 1.02 + breathe * r);
  ctx.quadraticCurveTo(r * 0.95 * wide, -r * 0.1, r * 0.42 * wide, -r * 1.05);
  ctx.closePath();
  ctx.fill();
  /* 两条垂下的手臂 / 须 */
  ctx.strokeStyle = '#231f19';
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.moveTo(-r * 0.75 * wide, r * 0.1);
  ctx.quadraticCurveTo(-r * 1.05 * wide, r * 0.7, -r * 0.9 * wide, r * 1.15);
  ctx.moveTo(r * 0.75 * wide, r * 0.1);
  ctx.quadraticCurveTo(r * 1.05 * wide, r * 0.7, r * 0.9 * wide, r * 1.15);
  ctx.stroke();
  /* 三滴墨：往外洇 */
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * r * 0.5 * wide;
    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.ellipse(x, r * 1.15 + i * r * 0.12, r * 0.06, r * (0.2 + i * 0.06), 0, 0, 6.2832);
    ctx.fill();
  }
  ctx.restore();
}

function drawStoneBack(ctx, e) {
  const w = e.r * 1.9;
  const h = e.r * 2.35;
  ctx.save();
  ctx.fillStyle = 'rgba(60,54,44,.16)';
  ctx.strokeStyle = 'rgba(60,54,44,.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2 + 6);
  ctx.lineTo(-w / 2 + 5, -h / 2);
  ctx.lineTo(w / 2 - 3, -h / 2 + 3);
  ctx.lineTo(w / 2, h / 2 - 4);
  ctx.lineTo(w / 2 - 6, h / 2);
  ctx.lineTo(-w / 2 + 2, h / 2 - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawGlyph(ctx, e, ox, oy, t) {
  const size = Math.round(e.r * 2.4);
  const jitter = e.type === 'que' ? Math.sin(t * 22 + e.bob) * 1.1 : 0;
  ctx.save();
  ctx.translate(ox + jitter, oy);
  ctx.rotate((e.boss ? 0 : 0.03) + Math.sin(t * 1.7 + e.bob) * 0.02);

  /* 字身：浓墨 + 一圈极淡的洇 */
  ctx.font = `600 ${size}px ${GLYPH_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (e.type === 'yao') {
    ctx.globalAlpha *= 0.85;
  }
  ctx.fillStyle = e.boss ? '#191713' : '#231f19';
  ctx.fillText(e.glyph, 0, 1);

  /* 洇墨：稍微偏一点点的淡影 */
  ctx.globalAlpha *= 0.18;
  ctx.fillStyle = '#231f19';
  ctx.fillText(e.glyph, 1.4, 2.4);

  /* 一道裂纹（破音） */
  if (e.type === 'gu') {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#f9f4e7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, -size * 0.3);
    ctx.lineTo(-size * 0.06, 0);
    ctx.lineTo(-size * 0.18, size * 0.28);
    ctx.stroke();
  }
  ctx.restore();

  /* 石 / 碑：刻痕 */
  if (e.type === 'shi' || e.boss) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = e.hex;
    ctx.lineWidth = 1;
    ctx.strokeRect(-e.r * 0.9, -e.r * 1.05, e.r * 1.8, e.r * 2.1);
    ctx.restore();
  }

  /* 一只红眼：所有坏字都盯着你 */
  ctx.save();
  ctx.fillStyle = e.boss ? '#8c2b22' : '#ad3a2c';
  ctx.globalAlpha = 0.9;
  const ex = e.r * 0.62, ey = -e.r * 0.72;
  ctx.beginPath();
  ctx.arc(ex, ey, e.boss ? 3.4 : 1.8, 0, 6.2832);
  ctx.fill();
  ctx.restore();
}

function drawStatus(ctx, e, t) {
  const x = e.x, y = e.y;
  const top = y - e.r * 1.55;

  /* 血条：只在掉过血时出现 */
  if (e.hp < e.maxHp * 0.999 && !e.boss) {
    const w = Math.max(24, e.r * 1.5);
    const k = Math.max(0, e.hp / e.maxHp);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = 'rgba(25,23,19,.16)';
    ctx.fillRect(x - w / 2, top - 8, w, 2.4);
    ctx.fillStyle = '#8c3329';
    ctx.fillRect(x - w / 2, top - 8, w * k, 2.4);
    ctx.restore();
  }

  /* 咒：紫色的环 */
  if (e.hexT > 0) {
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(t * 4) * 0.15;
    ctx.strokeStyle = '#7a4b8c';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(x, y, e.r * 1.25, t * 0.8, t * 0.8 + 5.2);
    ctx.stroke();
    ctx.restore();
  }

  /* 火：脚边几点火星 */
  if (e.burnT > 0) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const ph = t * 5 + i * 2.4 + e.bob;
      const fx = x + Math.sin(ph) * e.r * 0.8;
      const fy = y + e.r * 0.4 - (ph % 1.4) * 10;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = i % 2 ? '#c0602f' : '#ad3a2c';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 慢：脚下一圈青 */
  if (e.slowT > 0) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#35655f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y + e.r * 0.8, e.r * 0.9, e.r * 0.3, 0, 0, 6.2832);
    ctx.stroke();
    ctx.restore();
  }

  /* 眩晕：头顶转圈的小点 */
  if (e.stunT > 0) {
    ctx.save();
    ctx.fillStyle = '#ad3a2c';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * 6.2832) / 3;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 12, top - 6 + Math.sin(a) * 4, 1.6, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 爪痕：叠了几道就画几道 */
  if (e.marks > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(173,58,44,.8)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < e.marks; i++) {
      const ox = -e.r * 0.5 + i * e.r * 0.5;
      ctx.beginPath();
      ctx.moveTo(x + ox - 5, y - e.r * 0.6);
      ctx.lineTo(x + ox + 3, y + e.r * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* 碑的刻痕预告：一道正在「刻」出来的线 */
export function drawCarveFace(ctx, e, t) {
  if (!e.boss) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.save();
  ctx.globalAlpha = 0.25 + pulse * 0.2;
  ctx.strokeStyle = '#8c2b22';
  ctx.lineWidth = 2;
  ctx.strokeRect(e.x - e.r * 1.25, e.y - e.r * 1.35, e.r * 2.5, e.r * 2.7);
  ctx.restore();
}
