/* ============================================================
 * 形状：一条「轨」怎么长
 * ------------------------------------------------------------
 * 所有招式都先算出一条折线路径，再沿路径判定。
 * 这样画出来的墨迹和真正打到的范围永远是同一条线——
 * 玩家看到的就是打到的，不做两套。
 * ============================================================ */

export const STYLES = ['line', 'arc', 'wave', 'ring'];

export const STYLE_INFO = {
  line: { key: 'line', name: '直', reach: 1.0, width: 1.0, note: '一条直冲，最远' },
  arc: { key: 'arc', name: '弧', reach: 0.86, width: 1.34, note: '一道回勾，最宽' },
  wave: { key: 'wave', name: '波', reach: 1.06, width: 0.9, note: '一条蛇形，三段' },
  ring: { key: 'ring', name: '环', reach: 0.62, width: 1.08, note: '绕自己一圈' }
};

const TAU = Math.PI * 2;

export function norm(x, y) {
  const m = Math.hypot(x, y) || 1;
  return { x: x / m, y: y / m };
}

/* 生成路径。dir 必须是单位向量；style 决定弯、折、绕。 */
export function buildPath(style, ox, oy, dir, reach, opt = {}) {
  const bulge = opt.bulge === undefined ? 1 : opt.bulge;
  const pts = [];
  if (style === 'ring') {
    const r = reach;
    const n = 30;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      pts.push({ x: ox + Math.cos(a) * r, y: oy + Math.sin(a) * r });
    }
    return pts;
  }
  if (style === 'wave') {
    const n = 26;
    const px = -dir.y, py = dir.x;          // 垂直方向
    const amp = reach * 0.17;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const d = reach * t;
      const off = Math.sin(t * Math.PI * 4) * amp;
      pts.push({ x: ox + dir.x * d + px * off, y: oy + dir.y * d + py * off });
    }
    return pts;
  }
  if (style === 'arc') {
    const n = 20;
    const px = -dir.y * bulge, py = dir.x * bulge;
    const bend = reach * 0.30;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const d = reach * t;
      // 起点不弯、末端弯满：像一道回勾
      const k = Math.sin(t * Math.PI * 0.5) * Math.sin(t * Math.PI);
      pts.push({ x: ox + dir.x * d + px * bend * k, y: oy + dir.y * d + py * bend * k });
    }
    return pts;
  }
  /* line */
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ x: ox + dir.x * reach * t, y: oy + dir.y * reach * t });
  }
  return pts;
}

export function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}

export function cumulative(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return cum;
}

/* 路径上一段弧长处的点 */
export function atDistance(pts, cum, d) {
  if (d <= 0) return { x: pts[0].x, y: pts[0].y };
  const total = cum[cum.length - 1];
  if (d >= total) return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
  let i = 1;
  while (i < cum.length && cum[i] < d) i++;
  const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return {
    x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
    y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t
  };
}

/* 点到折线的最短距离：判定用 */
export function distToPath(px, py, pts) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1].x, ay = pts[i - 1].y;
    const bx = pts[i].x, by = pts[i].y;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t, qy = ay + dy * t;
    const d = Math.hypot(px - qx, py - qy);
    if (d < best) best = d;
  }
  return best;
}

/* 沿路径每隔 step 取一个点（撒部首印、取样都用它） */
export function sampleAlong(pts, step) {
  const cum = cumulative(pts);
  const total = cum[cum.length - 1];
  const out = [];
  for (let d = 0; d <= total + 0.001; d += step) out.push(atDistance(pts, cum, d));
  return out;
}

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
