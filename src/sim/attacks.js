/* ============================================================
 * 出招：把「字」变成场上的墨
 * ------------------------------------------------------------
 * 流程：瞄准 → 算路径 → 按 mode 生成伤害/弹体 → 四格部首补效果。
 * 路径是唯一的判定源，渲染读同一份 pts，所以看得见就打得着。
 * ============================================================ */
import { CHARGE, INK, FURY, RAD as RAD_CFG } from '../config/balance.js';
import { STYLE_INFO, buildPath, pathLength, atDistance, cumulative, sampleAlong, norm } from './shapes.js';
import {
  pushEvent, damageEnemy, hitPath, hitCircle, explode, addField, spendInk,
  addInk, healPlayer, applyBurn, applySlow, applyStun, applyHex, knockEnemy,
  gainFury, radPowerOf
} from './combat.js';
import { RADICALS } from '../config/radicals.js';

/* ---------- 取瞄准方向 ---------- */
export function aimDir(w) {
  const p = w.player;
  const a = p.aim;
  if (a && (a.x || a.y)) return norm(a.x, a.y);
  if (p.face.x || p.face.y) return norm(p.face.x, p.face.y);
  return { x: 1, y: 0 };
}

/* ---------- 一次出招的路径 ---------- */
export function attackPath(w, tier) {
  const s = STYLE_INFO[w.style] || STYLE_INFO.line;
  const p = w.player;
  const dir = aimDir(w);
  const mul = tier === 2 ? CHARGE.range2 : tier === 1 ? CHARGE.range1 : 1;
  const reach = w.weapon.reach * s.reach * mul;
  const width = w.weapon.width * s.width * (tier ? 1.12 : 1);
  const pts = buildPath(w.style, p.x, p.y, dir, reach);
  return { pts, width, reach, dir, style: w.style, tier };
}

/* ---------- 主入口 ---------- */
export function fireWeapon(w, tier = 0) {
  const p = w.player;
  const wp = w.weapon;
  if (p.atkCd > 0 || p.hp <= 0) return false;
  if (w.state !== 'playing') return false;

  const free = w.job.freeBasic && wp.ink === 0;
  let cost = wp.ink;
  if (tier === 1) cost *= CHARGE.ink1;
  if (tier === 2) cost *= CHARGE.ink2;
  if (free) cost = 0;

  if (!spendInk(w, cost)) {
    if (w.t - (w.lastNoInk || -9) > 0.6) {
      w.lastNoInk = w.t;
      pushEvent(w, { type: 'noInk' });
    }
    p.attackLock = 0.2;
    return false;
  }

  const haste = p.rampage > 0 ? FURY.rampageHaste : 1;
  p.atkCd = wp.cd * (tier ? 1.14 : 1) / haste;
  p.attackLock = 0.09;
  p.swing = 0.16;
  p.swingTier = tier;
  w.stats.casts++;

  const atk = attackPath(w, tier);
  const dmgBase = wp.dmg * (tier === 2 ? CHARGE.mul2 : tier === 1 ? CHARGE.mul1 : 1);

  pushEvent(w, {
    type: 'cast', weaponKey: wp.key, mode: wp.mode, pts: atk.pts,
    width: atk.width, tier, style: w.style, hex: w.color.hex, dir: atk.dir
  });

  executeMode(w, wp, atk, dmgBase, tier);

  /* 四格部首：出手瞬间的补效果 */
  applySlots(w, atk, tier);

  /* 后坐 / 动作感：不同字给一点位移反馈 */
  if (wp.key === 'sword') { /* 剑不位移 */ }
  if (wp.key === 'cannon' && tier > 0) {
    p.x -= atk.dir.x * 14; p.y -= atk.dir.y * 14;
  }
  return true;
}

/* ---------- 按 mode 落地 ---------- */
function executeMode(w, wp, atk, dmg, tier) {
  const p = w.player;
  const hex = w.color.hex;
  const mult = (v) => v * (tier === 2 ? 1.25 : 1);

  switch (wp.mode) {
    case 'boomerang': {
      const cum = cumulative(atk.pts);
      w.projectiles.push({
        kind: 'sword', pts: atk.pts, cum, len: cum[cum.length - 1], s: 0,
        speed: wp.speed, phase: 'out', dmg, width: atk.width,
        pierce: wp.pierce + (w.color.pierce || 0), pierceMax: wp.pierce + (w.color.pierce || 0),
        hits: new Set(), backMul: wp.backMul, hex, owner: 'player', trail: []
      });
      break;
    }
    case 'arrow': {
      const cum = cumulative(atk.pts);
      const n = w.style === 'ring' ? 4 : (w.style === 'wave' ? 1 : 1);
      for (let i = 0; i < n; i++) {
        let pts = atk.pts;
        if (n > 1) {
          const a = (i / n) * Math.PI * 2;
          const d = { x: Math.cos(a), y: Math.sin(a) };
          pts = buildPath('line', p.x, p.y, d, wp.reach * 0.86);
        }
        const c = cumulative(pts);
        w.projectiles.push({
          kind: 'arrow', pts, cum: c, len: c[c.length - 1], s: 0,
          speed: wp.speed, dmg: dmg * (n > 1 ? 0.62 : 1), width: atk.width,
          pierce: wp.pierce + (w.color.pierce || 0), hits: new Set(),
          hex, owner: 'player', trailDef: wp.trail, lastX: p.x, lastY: p.y
        });
      }
      break;
    }
    case 'field': {
      spawnArrayField(w, wp, atk, dmg, tier);
      break;
    }
    case 'shell': {
      const n = w.style === 'ring' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        let pts = atk.pts;
        if (n > 1) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          pts = buildPath('line', p.x, p.y, { x: Math.cos(a), y: Math.sin(a) }, wp.reach);
        }
        const cum = cumulative(pts);
        w.projectiles.push({
          kind: 'shell', pts, cum, len: cum[cum.length - 1], s: 0,
          speed: Math.max(60, cum[cum.length - 1] / wp.shell.flight),
          dmg: dmg * (n > 1 ? 0.7 : 1), width: wp.width, hits: new Set(),
          radius: wp.shell.r * mult(1), hex, owner: 'player'
        });
      }
      break;
    }
    case 'bolt': {
      const points = boltPoints(w, wp, atk, tier);
      points.forEach((q, i) => {
        w.timers.push({
          t: i * wp.bolt.delay, fn: () => {
            hitCircle(w, q.x, q.y, wp.bolt.r * mult(1), (e) => {
              damageEnemy(w, e, dmg, { kind: 'bolt' });
              if (tier) applyStun(w, e, 0.12);
            });
            pushEvent(w, { type: 'bolt', x: q.x, y: q.y, r: wp.bolt.r * mult(1), hex });
            w.shake = Math.max(w.shake, 3.5);
          }
        });
      });
      break;
    }
    case 'gust': {
      hitPath(w, atk.pts, atk.width, (e) => {
        damageEnemy(w, e, dmg, { kind: 'gust' });
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, wp.gust.knock * (w.color.key === 'mo' ? 1.25 : 1));
        applySlow(e, wp.gust.slow, 2.2);
        /* 风能打断起手：这是它真正的用处 */
        if (e.windup > 0) { e.windup = -1; e.windupT = 0; applyStun(w, e, 0.22); }
      });
      pushEvent(w, { type: 'gust', pts: atk.pts, width: atk.width, hex });
      break;
    }
    case 'hex': {
      const H = wp.hexFx;
      hitPath(w, atk.pts, atk.width, (e) => {
        damageEnemy(w, e, dmg, { kind: 'hex' });
        applyHex(w, e, H.dps * (tier ? 1.25 : 1), H.dur);
        pushEvent(w, { type: 'hex', x: e.x, y: e.y, hex: w.color.hex });
      });
      break;
    }
    case 'claw': {
      clawStrike(w, wp, atk, dmg, tier);
      break;
    }
    case 'bite': {
      let healed = 0;
      hitPath(w, atk.pts, atk.width, (e) => {
        damageEnemy(w, e, dmg, { kind: 'bite' });
        healed += dmg;
      });
      if (healed > 0) {
        const low = 1 + (wp.bite.lowHpBonus - 1) * (1 - p.hp / p.maxHp);
        const heal = healed * wp.bite.lifesteal * low * (w.job.fury && p.rampage > 0 ? 1.5 : 1);
        healPlayer(w, heal);
        pushEvent(w, { type: 'heal', x: p.x, y: p.y - 30, amount: heal });
      }
      pushEvent(w, { type: 'bite', pts: atk.pts, width: atk.width, hex });
      break;
    }
    case 'ram': {
      hitPath(w, atk.pts, atk.width, (e) => {
        damageEnemy(w, e, dmg, { kind: 'ram' });
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, wp.ram.knock * (tier ? 1.4 : 1));
        applyStun(w, e, wp.ram.stun * (tier ? 1.5 : 1));
      });
      pushEvent(w, { type: 'ram', pts: atk.pts, width: atk.width, hex });
      w.shake = Math.max(w.shake, 5);
      break;
    }
    default:
      break;
  }

  /* 波式：额外两段回响，给「多段」一个真实的来源 */
  if (w.style === 'wave' && ['claw', 'bite', 'ram', 'gust', 'hex'].includes(wp.mode)) {
    for (let i = 1; i <= 2; i++) {
      w.timers.push({
        t: 0.07 * i,
        fn: () => {
          hitPath(w, atk.pts, atk.width * 0.8, (e) => {
            damageEnemy(w, e, dmg * 0.42, { kind: wp.mode, dot: false });
          });
          pushEvent(w, { type: 'echo', pts: atk.pts, width: atk.width * 0.8, hex });
        }
      });
    }
  }
}

/* 雷的落点：沿路径等距；环式就绕一圈 */
function boltPoints(w, wp, atk, tier) {
  if (w.style === 'ring') {
    const n = wp.bolt.count + (tier ? 2 : 0);
    const r = wp.reach * 0.6;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ x: w.player.x + Math.cos(a) * r, y: w.player.y + Math.sin(a) * r });
    }
    return pts;
  }
  const n = wp.bolt.count + (tier ? 1 : 0);
  return sampleAlong(atk.pts, atk.reach / Math.max(1, n - 1)).slice(0, n);
}

/* 阵：式决定阵形，四个式是四种完全不同的场 */
function spawnArrayField(w, wp, atk, dmg, tier) {
  const p = w.player;
  const F = wp.field;
  const hex = w.color.hex;
  const big = tier === 2 ? 1.35 : tier === 1 ? 1.12 : 1;
  let x = atk.pts[atk.pts.length - 1].x;
  let y = atk.pts[atk.pts.length - 1].y;
  let r = F.r * (w.style === 'arc' ? 1.18 : w.style === 'wave' ? 0.86 : 1) * big;

  if (w.style === 'ring') {
    x = p.x; y = p.y; r = F.r * 0.95 * big;
  }

  const mk = (fx, fy, fr, mul, life) => {
    addField(w, {
      kind: 'array', x: fx, y: fy, r: fr, life: (life || F.life) * (tier ? 1.15 : 1),
      tick: F.tick, dps: F.dmg * mul, pull: F.pull, slow: F.slow, hex,
      dmg: dmg, hitOnce: true
    });
    hitCircle(w, fx, fy, fr, (e) => {
      damageEnemy(w, e, dmg * mul, { kind: 'array' });
      const d = Math.hypot(fx - e.x, fy - e.y) || 1;
      knockEnemy(w, e, (e.x - fx) / d, (e.y - fy) / d, 40);
    });
    pushEvent(w, { type: 'array', x: fx, y: fy, r: fr, hex });
  };

  if (w.style === 'wave' && tier) {
    /* 三才：三座阵叠成一线 */
    for (let i = -1; i <= 1; i++) {
      mk(x + atk.dir.x * i * r * 1.15, y + atk.dir.y * i * r * 1.15, r * 0.72, 0.7);
    }
  } else {
    mk(x, y, r, 1);
  }
}

/* 爪：叠痕。同一只叠满三道就裂帛 */
function clawStrike(w, wp, atk, dmg, tier) {
  const C = wp.claw;
  const max = (w.job.fury && w.player.rampage > 0) ? C.stacks + 2 : C.stacks;
  let burst = 0;
  hitPath(w, atk.pts, atk.width, (e) => {
    damageEnemy(w, e, dmg, { kind: 'claw' });
    e.marks = (e.marks || 0) + 1;
    e.markT = 4.0;
    e.markMax = max;
    if (e.marks >= max) {
      e.marks = 0;
      const extra = C.burst * (w.player.rampage > 0 ? 1.4 : 1);
      damageEnemy(w, e, extra, { kind: 'rend', crit: true });
      applyBurn(w, e, C.bleed, C.bleedT);
      pushEvent(w, { type: 'rend', x: e.x, y: e.y, hex: w.color.hex, txt: '裂帛' });
      w.shake = Math.max(w.shake, 8);
      w.hitstop = Math.max(w.hitstop, 0.06);
      burst++;
    }
  });
  pushEvent(w, { type: 'claw', pts: atk.pts, width: atk.width, hex: w.color.hex, tier });
  if (burst) w.stats.rends = (w.stats.rends || 0) + burst;
}

/* ============================================================
 * 四格部首：位置决定「什么时候」，部首决定「什么」
 * ============================================================ */
const SLOT_DMG = 9;

export function applySlots(w, atk, tier) {
  const p = w.player;
  const pts = atk.pts;
  const end = pts[pts.length - 1];
  const mult = tier ? 1.2 : 1;

  for (const slot of ['top', 'left', 'right', 'bottom']) {
    const rad = w.slots[slot];
    if (!rad) continue;
    const pow = radPowerOf(w, rad);
    const hex = RADICALS[rad].hex;
    if (slot === 'top') slotTop(w, rad, pow, hex, mult);
    else if (slot === 'left') slotLeft(w, rad, pow, hex, pts, mult);
    else if (slot === 'right') slotRight(w, rad, pow, hex, end, mult);
    else slotBottom(w, rad, pow, hex, end, mult);
  }
}

function slotTop(w, rad, pow, hex, mult) {
  const p = w.player;
  const R = 76;
  const dmg = SLOT_DMG * pow * mult;
  switch (rad) {
    case 'huo':
      hitCircle(w, p.x, p.y, R, (e) => { damageEnemy(w, e, dmg, { kind: 'slot' }); applyBurn(w, e, 7 * pow, 2); });
      addField(w, { kind: 'fire', x: p.x, y: p.y, r: R * 0.8, life: 1.8, dps: 7 * pow, hex });
      break;
    case 'shui':
      /* 上身护体：2.4 秒内挨打少掉四成 */
      w.player.guardT = Math.max(w.player.guardT || 0, 2.4);
      addField(w, { kind: 'puddle', x: p.x, y: p.y, r: R, life: 2.4, slow: 0.45, hex });
      pushEvent(w, { type: 'guard', x: p.x, y: p.y, hex });
      break;
    case 'jin':
      hitCircle(w, p.x, p.y, R, (e) => { damageEnemy(w, e, dmg * 1.2, { kind: 'slot' }); });
      break;
    case 'mu':
      addInk(w, 9 * pow);
      pushEvent(w, { type: 'inkpop', x: p.x, y: p.y, amount: 9 * pow });
      break;
    case 'shi':
      hitCircle(w, p.x, p.y, R, (e) => {
        damageEnemy(w, e, dmg, { kind: 'slot' });
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, 70 * pow);
        applyStun(w, e, 0.3);
      });
      break;
    case 'san':
      hitCircle(w, p.x, p.y, R, (e) => { damageEnemy(w, e, dmg * 0.8, { kind: 'slot', noColor: true }); });
      addField(w, { kind: 'echo', x: p.x, y: p.y, r: R, life: 0.4, dps: 0, hex });
      break;
    default: break;
  }
  pushEvent(w, { type: 'slotBurst', x: p.x, y: p.y, r: R, hex, kind: rad });
}

function slotLeft(w, rad, pow, hex, pts, mult) {
  const step = 52;
  const samples = sampleAlong(pts, step).slice(1, 6);
  samples.forEach((q, i) => {
    if (rad === 'mu') {
      addInk(w, 1.2 * pow);
      return;
    }
    if (rad === 'jin') {
      if (i % 2 === 0) {
        hitCircle(w, q.x, q.y, 26, (e) => damageEnemy(w, e, 4 * pow * mult, { kind: 'slot' }));
      }
      return;
    }
    if (rad === 'san') {
      w.timers.push({
        t: 0.06,
        fn: () => {
          hitCircle(w, q.x, q.y, 30, (e) => damageEnemy(w, e, 4.5 * pow, { kind: 'slot', noColor: true }));
          pushEvent(w, { type: 'echoDot', x: q.x, y: q.y, hex });
        }
      });
      return;
    }
    if (rad === 'huo') {
      addField(w, { kind: 'fire', x: q.x, y: q.y, r: 30, life: 1.4, dps: 6 * pow, hex });
      return;
    }
    if (rad === 'shui') {
      addField(w, { kind: 'puddle', x: q.x, y: q.y, r: 34, life: 2.0, slow: 0.5, hex });
      return;
    }
    if (rad === 'shi') {
      hitCircle(w, q.x, q.y, 30, (e) => {
        damageEnemy(w, e, 3 * pow, { kind: 'slot' });
        knockEnemy(w, e, e.x - q.x, e.y - q.y, 40 * pow);
      });
    }
  });
}

function slotRight(w, rad, pow, hex, end, mult) {
  const dmg = 12 * pow * mult;
  pushEvent(w, { type: 'slotEnd', x: end.x, y: end.y, hex, kind: rad });
  switch (rad) {
    case 'huo':
      hitCircle(w, end.x, end.y, 62, (e) => { damageEnemy(w, e, dmg, { kind: 'slot' }); applyBurn(w, e, 8 * pow, 2.2); });
      addField(w, { kind: 'fire', x: end.x, y: end.y, r: 56, life: 2.0, dps: 8 * pow, hex });
      break;
    case 'shui':
      hitCircle(w, end.x, end.y, 66, (e) => { damageEnemy(w, e, dmg * 0.8, { kind: 'slot' }); applySlow(e, 0.45, 2.4); });
      addField(w, { kind: 'puddle', x: end.x, y: end.y, r: 62, life: 2.6, slow: 0.45, hex });
      break;
    case 'jin':
      hitCircle(w, end.x, end.y, 58, (e) => damageEnemy(w, e, dmg * 1.5, { kind: 'slot', crit: true }));
      break;
    case 'mu':
      addInk(w, 8 * pow);
      pushEvent(w, { type: 'inkpop', x: end.x, y: end.y, amount: 8 * pow });
      break;
    case 'shi':
      hitCircle(w, end.x, end.y, 64, (e) => {
        damageEnemy(w, e, dmg, { kind: 'slot' });
        const d = Math.hypot(e.x - end.x, e.y - end.y) || 1;
        knockEnemy(w, e, (e.x - end.x) / d, (e.y - end.y) / d, 80 * pow);
        applyStun(w, e, 0.42);
      });
      break;
    case 'san':
      w.timers.push({
        t: 0.1,
        fn: () => {
          pushEvent(w, { type: 'slash', pts: [{ x: end.x - 60, y: end.y }, { x: end.x + 60, y: end.y }], width: 60, hex, echo: true });
          hitCircle(w, end.x, end.y, 70, (e) => damageEnemy(w, e, dmg * 0.9, { kind: 'slot', noColor: true }));
        }
      });
      break;
    default: break;
  }
}

function slotBottom(w, rad, pow, hex, end, mult) {
  const dmg = 5 * pow * mult;
  switch (rad) {
    case 'huo':
      addField(w, { kind: 'fire', x: end.x, y: end.y, r: 58, life: 3.2, dps: 7 * pow, hex });
      break;
    case 'shui':
      addField(w, { kind: 'puddle', x: end.x, y: end.y, r: 62, life: 3.2, slow: 0.4, hex });
      break;
    case 'jin':
      hitCircle(w, end.x, end.y, 56, (e) => damageEnemy(w, e, dmg, { kind: 'slot' }));
      break;
    case 'mu':
      addField(w, { kind: 'inkwell', x: end.x, y: end.y, r: 54, life: 3.0, dps: 0, ink: 1.6 * pow, hex });
      break;
    case 'shi':
      addField(w, { kind: 'stone', x: end.x, y: end.y, r: 56, life: 2.6, dps: 4 * pow, slow: 0.55, hex });
      break;
    case 'san':
      addField(w, { kind: 'echo', x: end.x, y: end.y, r: 60, life: 2.2, dps: 4 * pow, hex });
      break;
    default: break;
  }
}
