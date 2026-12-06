/* ============================================================
 * 技能与大招
 * ------------------------------------------------------------
 * 每个字两招：技能键短按＝招一，长按＝招二（由输入层决定）。
 * 大招是职业专属，三套完全不同的骨架：
 *   人 万剑归宗 / 鬼 百鬼夜行 / 兽 兽王扑。
 * ============================================================ */
import { FURY } from '../config/balance.js';
import { applySlots } from './attacks.js';
import {
  pushEvent, damageEnemy, hitPath, hitCircle, explode, addField, spendInk,
  healPlayer, applyBurn, applySlow, applyStun, applyHex, knockEnemy,
  enterRampage
} from './combat.js';
import { aimDir, attackPath } from './attacks.js';
import { buildPath, cumulative, sampleAlong, norm } from './shapes.js';
import { JOBS } from '../config/jobs.js';

/* ---------- 通用小工具 ---------- */
function ring(w, radius, width, dmg, opts = {}) {
  const p = w.player;
  const pts = buildPath('ring', p.x, p.y, { x: 1, y: 0 }, radius);
  hitPath(w, pts, width, (e) => {
    damageEnemy(w, e, dmg, { kind: 'skill', ...opts.ctx });
    if (opts.knock) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, opts.knock);
    }
    if (opts.stun) applyStun(w, e, opts.stun);
  });
  pushEvent(w, { type: 'slash', pts, width, hex: w.color.hex, echo: !!opts.echo });
}

function coneStrike(w, dir, dist, width, dmg, opts = {}) {
  const p = w.player;
  const pts = buildPath('line', p.x, p.y, dir, dist);
  hitPath(w, pts, width, (e) => {
    damageEnemy(w, e, dmg, { kind: 'skill' });
    if (opts.knock) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, opts.knock);
    }
    if (opts.stun) applyStun(w, e, opts.stun);
    if (opts.burn) applyBurn(w, e, opts.burn.dps, opts.burn.dur);
    if (opts.slow) applySlow(e, opts.slow.mul, opts.slow.dur);
  });
  pushEvent(w, { type: 'slash', pts, width, hex: w.color.hex });
  return pts;
}

function spawnArrow(w, x, y, dir, len, dmg, speed) {
  const pts = buildPath('line', x, y, dir, len);
  const cum = cumulative(pts);
  w.projectiles.push({
    kind: 'arrow', pts, cum, len: cum[cum.length - 1], s: 0, speed,
    dmg, width: 24, pierce: 2, hits: new Set(), hex: w.color.hex,
    owner: 'player', trailDef: w.weapon.trail
  });
}

function pullToward(w, cx, cy, radius, tx, ty, k) {
  let n = 0;
  for (const e of w.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - cx, e.y - cy) > radius + e.r) continue;
    e.x += (tx - e.x) * k;
    e.y += (ty - e.y) * k;
    n++;
  }
  return n;
}

/* ---------- 技能 ---------- */
export function castSkill(w, which) {
  const p = w.player;
  const wp = w.weapon;
  const s = which === 1 ? wp.s1 : wp.s2;
  if (!s || p.hp <= 0 || w.state !== 'playing') return false;
  const cdKey = which === 1 ? 'cd1' : 'cd2';
  if (p[cdKey] > 0) {
    pushEvent(w, { type: 'cooling', which });
    return false;
  }
  if (!spendInk(w, s.cost)) {
    pushEvent(w, { type: 'noInk' });
    return false;
  }
  p[cdKey] = s.cd;
  p.skillFlash = which;
  p.skillFlashT = 0.35;
  w.stats.skills++;
  const dir = aimDir(w);
  pushEvent(w, { type: 'skill', name: s.name, which, x: p.x, y: p.y - 44, hex: w.color.hex });

  switch (s.act) {
    case 'waveSlash': {
      const pts = buildPath('arc', p.x, p.y, dir, 320);
      hitPath(w, pts, 96, (e) => { damageEnemy(w, e, s.dmg, { kind: 'skill' }); });
      pushEvent(w, { type: 'slash', pts, width: 96, hex: w.color.hex, big: true });
      break;
    }
    case 'ringSlash': {
      ring(w, 150, 62, s.dmg, { knock: 60 });
      w.timers.push({ t: 0.14, fn: () => ring(w, 210, 54, s.dmg * 0.8, { echo: true }) });
      w.shake = Math.max(w.shake, 6);
      break;
    }
    case 'volley': {
      const base = Math.atan2(dir.y, dir.x);
      for (let i = -1; i <= 1; i++) {
        const a = base + i * 0.16;
        spawnArrow(w, p.x, p.y, { x: Math.cos(a), y: Math.sin(a) }, 620, s.dmg, 1300);
      }
      break;
    }
    case 'arrowRain': {
      const target = { x: p.x + dir.x * 300, y: p.y + dir.y * 300 };
      for (let i = 0; i < s.count; i++) {
        const ox = (i - (s.count - 1) / 2) * 46;
        const sx = target.x + ox + (w.rng.next() - 0.5) * 40;
        const sy = target.y - 260 - w.rng.next() * 80;
        spawnArrow(w, sx, sy, { x: 0, y: 1 }, 520, s.dmg, 900);
        addField(w, { kind: 'arrowmark', x: sx, y: target.y + 40, r: 26, life: 2.4, dps: 6, tick: 0.5, hex: w.color.hex });
      }
      break;
    }
    case 'zone': {
      const x = p.x + dir.x * 300, y = p.y + dir.y * 300;
      addField(w, { kind: 'array', x, y, r: 120, life: 3.6, tick: 0.34, dps: s.dmg, pull: 55, slow: 0.7, hex: w.color.hex, dmg: s.dmg * 2 });
      hitCircle(w, x, y, 120, (e) => damageEnemy(w, e, s.dmg * 2, { kind: 'skill' }));
      pushEvent(w, { type: 'array', x, y, r: 120, hex: w.color.hex });
      break;
    }
    case 'zoneBig': {
      const x = p.x + dir.x * 280, y = p.y + dir.y * 280;
      for (let i = -1; i <= 1; i++) {
        const fx = x - dir.y * i * 130, fy = y + dir.x * i * 130;
        addField(w, { kind: 'array', x: fx, y: fy, r: 100, life: 3.8, tick: 0.34, dps: s.dmg, pull: 70, slow: 0.65, hex: w.color.hex, dmg: s.dmg * 1.6 });
        hitCircle(w, fx, fy, 100, (e) => damageEnemy(w, e, s.dmg * 1.6, { kind: 'skill' }));
        pushEvent(w, { type: 'array', x: fx, y: fy, r: 100, hex: w.color.hex });
      }
      break;
    }
    case 'shellFast': {
      const pts = buildPath('line', p.x, p.y, dir, w.weapon.reach * 1.1);
      const cum = cumulative(pts);
      w.projectiles.push({
        kind: 'shell', pts, cum, len: cum[cum.length - 1], s: 0, speed: 1000,
        dmg: s.dmg, width: 30, hits: new Set(), radius: 96, hex: w.color.hex, owner: 'player'
      });
      break;
    }
    case 'shellTriple': {
      const base = Math.atan2(dir.y, dir.x);
      for (let i = -1; i <= 1; i++) {
        const a = base + i * 0.22;
        const d = { x: Math.cos(a), y: Math.sin(a) };
        const pts = buildPath('line', p.x, p.y, d, 380 + Math.abs(i) * 40);
        const cum = cumulative(pts);
        w.projectiles.push({
          kind: 'shell', pts, cum, len: cum[cum.length - 1], s: 0, speed: 700,
          dmg: s.dmg, width: 30, hits: new Set(), radius: 96, hex: w.color.hex, owner: 'player'
        });
      }
      break;
    }
    case 'strikeLine': {
      const pts = buildPath('line', p.x, p.y, dir, 460);
      const points = sampleAlong(pts, 105).slice(0, s.count);
      points.forEach((q, i) => {
        w.timers.push({
          t: i * 0.06,
          fn: () => {
            hitCircle(w, q.x, q.y, 70, (e) => { damageEnemy(w, e, s.dmg, { kind: 'skill' }); applyStun(w, e, 0.1); });
            pushEvent(w, { type: 'bolt', x: q.x, y: q.y, r: 70, hex: w.color.hex });
          }
        });
      });
      break;
    }
    case 'thunderRing': {
      for (let i = 0; i < s.count; i++) {
        const a = (i / s.count) * Math.PI * 2;
        const x = p.x + Math.cos(a) * 150, y = p.y + Math.sin(a) * 150;
        w.timers.push({
          t: i * 0.045,
          fn: () => {
            hitCircle(w, x, y, 74, (e) => damageEnemy(w, e, s.dmg, { kind: 'skill' }));
            pushEvent(w, { type: 'bolt', x, y, r: 74, hex: w.color.hex });
          }
        });
      }
      break;
    }
    case 'gustWide': {
      coneStrike(w, dir, 360, 220, s.dmg, { knock: 260, slow: { mul: 0.75, dur: 2 } });
      pushEvent(w, { type: 'gust', pts: buildPath('line', p.x, p.y, dir, 360), width: 220, hex: w.color.hex });
      break;
    }
    case 'vortex': {
      const x = p.x + dir.x * 220, y = p.y + dir.y * 220;
      addField(w, { kind: 'vortex', x, y, r: 150, life: 2.6, tick: 0.3, dps: s.dmg, pull: -90, hex: w.color.hex });
      pushEvent(w, { type: 'vortex', x, y, r: 150, hex: w.color.hex });
      break;
    }
    case 'hexLine': {
      coneStrike(w, dir, 300, 150, s.dmg, {});
      for (const e of w.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 310) applyHex(w, e, 10, 5);
      }
      break;
    }
    case 'hexField': {
      hitCircle(w, p.x, p.y, 250, (e) => {
        damageEnemy(w, e, s.dmg, { kind: 'skill' });
        applyHex(w, e, 11, 6);
      });
      pushEvent(w, { type: 'hexRing', x: p.x, y: p.y, r: 250, hex: w.color.hex });
      break;
    }
    case 'pounce': {
      const x0 = p.x, y0 = p.y;
      const dist = 180;
      const pts = buildPath('line', x0, y0, dir, dist);
      hitPath(w, pts, 96, (e) => damageEnemy(w, e, s.dmg, { kind: 'skill' }));
      p.x = x0 + dir.x * dist;
      p.y = y0 + dir.y * dist;
      p.dashTrail = { x0, y0, x1: p.x, y1: p.y, t: 0.28 };
      p.invuln = Math.max(p.invuln, 0.18);
      pushEvent(w, { type: 'dash', x0, y0, x1: p.x, y1: p.y, hex: w.color.hex });
      pushEvent(w, { type: 'slash', pts, width: 96, hex: w.color.hex, big: true });
      w.shake = Math.max(w.shake, 5);
      break;
    }
    case 'rend': {
      for (let i = 0; i < s.count; i++) {
        const a = Math.atan2(dir.y, dir.x) + (i % 2 ? 0.5 : -0.5);
        const d = { x: Math.cos(a), y: Math.sin(a) };
        w.timers.push({
          t: i * 0.07,
          fn: () => {
            const pts = buildPath('arc', p.x, p.y, d, 168);
            hitPath(w, pts, 92, (e) => {
              damageEnemy(w, e, s.dmg, { kind: 'skill' });
              e.marks = (e.marks || 0) + 1;
              e.markT = 4;
              e.markMax = p.rampage > 0 ? 5 : 3;
            });
            pushEvent(w, { type: 'slash', pts, width: 92, hex: w.color.hex });
            w.shake = Math.max(w.shake, 3);
          }
        });
      }
      break;
    }
    case 'biteBig': {
      const pts = coneStrike(w, dir, 190, 150, s.dmg, {});
      healPlayer(w, p.maxHp * s.heal);
      pushEvent(w, { type: 'bite', pts, width: 150, hex: w.color.hex });
      pushEvent(w, { type: 'heal', x: p.x, y: p.y - 30, amount: p.maxHp * s.heal });
      break;
    }
    case 'hook': {
      const ang = Math.atan2(dir.y, dir.x);
      let pulled = 0;
      const reach = 330;
      for (const e of w.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > reach + e.r) continue;
        let da = Math.atan2(dy, dx) - ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > 0.85) continue;
        const tx = p.x + dir.x * 74, ty = p.y + dir.y * 74;
        e.x = tx + (w.rng.next() - 0.5) * 26;
        e.y = ty + (w.rng.next() - 0.5) * 26;
        damageEnemy(w, e, s.dmg, { kind: 'skill' });
        applyStun(w, e, 0.4);
        pulled++;
        pushEvent(w, { type: 'hook', x: e.x, y: e.y, sx: e.x, sy: e.y, hex: w.color.hex });
      }
      pushEvent(w, { type: 'hookLine', x: p.x, y: p.y, dx: dir.x, dy: dir.y, len: reach, hex: w.color.hex });
      w.shake = Math.max(w.shake, pulled ? 6 : 3);
      break;
    }
    case 'shock': {
      coneStrike(w, dir, 210, 150, s.dmg, { knock: 180, stun: 0.45 });
      w.shake = Math.max(w.shake, 7);
      break;
    }
    case 'gather': {
      const R = 260;
      const tx = p.x + dir.x * 90, ty = p.y + dir.y * 90;
      let n = 0;
      for (const e of w.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) > R + e.r) continue;
        e.x += (tx - e.x) * 0.8;
        e.y += (ty - e.y) * 0.8;
        damageEnemy(w, e, s.dmg, { kind: 'skill' });
        applyStun(w, e, 0.8);
        n++;
      }
      pushEvent(w, { type: 'gather', x: tx, y: ty, r: R, hex: w.color.hex, n });
      w.shake = Math.max(w.shake, 9);
      break;
    }
    default:
      return false;
  }

  /* 技能也吃四格部首（按招式的路径补一次） */
  applySlots(w, attackPath(w, which === 2 ? 1 : 0), which === 2 ? 1 : 0);
  return true;
}

/* ============================================================
 * 大招
 * ============================================================ */
export function castUlt(w) {
  const p = w.player;
  if (p.ultCd > 0 || p.hp <= 0 || w.state !== 'playing') return false;
  if (!spendInk(w, w.job.ult.cost)) {
    pushEvent(w, { type: 'noInk' });
    return false;
  }
  p.ultCd = w.job.ult.cd;
  p.ultShow = 0;
  w.stats.ults++;
  const dir = aimDir(w);
  const U = w.job.ult;
  pushEvent(w, { type: 'ult', key: U.key, x: p.x, y: p.y, hex: w.color.hex });
  w.shake = Math.max(w.shake, 10);

  const base = w.weapon.dmg;

  if (U.key === 'wanjian') {
    /* 万剑归宗：先收，再齐射 */
    w.timers.push({
      t: 0.45, fn: () => {
        for (let i = 0; i < U.count; i++) {
          const a = (i / U.count) * Math.PI * 2 + 0.2;
          const d = { x: Math.cos(a), y: Math.sin(a) };
          const pts = buildPath('line', p.x, p.y, d, 900);
          const cum = cumulative(pts);
          w.projectiles.push({
            kind: 'ultsword', pts, cum, len: cum[cum.length - 1], s: 0, speed: 1500,
            dmg: base * 1.7, width: 46, pierce: 6, hits: new Set(), hex: w.color.hex, owner: 'player'
          });
        }
        explode(w, p.x, p.y, 190, base * 1.4, { hex: w.color.hex, knock: 120 });
        pushEvent(w, { type: 'ultBurst', x: p.x, y: p.y, hex: w.color.hex });
      }
    });
  } else if (U.key === 'baiyue') {
    /* 百鬼夜行：游魂各自追人 */
    for (let i = 0; i < U.count; i++) {
      w.timers.push({
        t: i * 0.05, fn: () => {
          w.projectiles.push({
            kind: 'soul', x: p.x + (w.rng.next() - 0.5) * 40, y: p.y + (w.rng.next() - 0.5) * 40,
            vx: (w.rng.next() - 0.5) * 160, vy: -160,
            dmg: base * 1.9, radius: U.radius, life: 3.0, t: 0,
            hex: w.color.hex, owner: 'player', target: null
          });
        }
      });
    }
  } else if (U.key === 'shouwang') {
    /* 兽王扑：扑出去、震一圈、直接进狂兽 */
    const dist = U.dash;
    const pts = buildPath('line', p.x, p.y, dir, dist);
    hitPath(w, pts, 170, (e) => {
      damageEnemy(w, e, U.dmg, { kind: 'ult', crit: true });
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      knockEnemy(w, e, (e.x - p.x) / d, (e.y - p.y) / d, 130);
      applyStun(w, e, 0.5);
    });
    const x0 = p.x, y0 = p.y;
    p.x = Math.min(1240, Math.max(40, x0 + dir.x * dist));
    p.y = Math.min(680, Math.max(60, y0 + dir.y * dist));
    w.timers.push({
      t: 0.1, fn: () => {
        explode(w, p.x, p.y, U.radius, U.dmg * 0.7, { hex: w.color.hex, knock: 160, stun: 0.6 });
        w.shake = Math.max(w.shake, 14);
      }
    });
    pushEvent(w, { type: 'dash', x0, y0, x1: p.x, y1: p.y, hex: w.color.hex });
    pushEvent(w, { type: 'slash', pts, width: 170, hex: w.color.hex, big: true });
    p.fury = FURY.max;
    enterRampage(w);
  }
  return true;
}
