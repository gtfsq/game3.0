/* ============================================================
 * 战斗结算：伤害、状态、共鸣、四色的特殊规则
 * ------------------------------------------------------------
 * 所有伤害都从 damageEnemy 走一遍，好处是：
 *   颜色规则、部首加成、共鸣、猎印、伤害数字、连击，
 *   全都只在一个地方算，不会出现「某个招忘了加属性」。
 * ============================================================ */
import { INK, FURY, RAD, COMBAT } from '../config/balance.js';
import { RADICALS, RESONANCE, RESO_FX } from '../config/radicals.js';
import { WEAPONS } from '../config/weapons.js';
import { clamp, distToPath } from './shapes.js';

export function pushEvent(w, ev) {
  if (w.events.length < 260) w.events.push(ev);
}

/* ---------- 属性加成汇总 ---------- */
export function equippedRads(w) {
  const out = [];
  for (const k of ['top', 'left', 'right', 'bottom']) {
    const r = w.slots[k];
    if (r) out.push(r);
  }
  return out;
}

export function hasRad(w, key) { return equippedRads(w).includes(key); }

export function radPowerOf(w, key) {
  const base = w.radPower[key] === undefined ? 1 : w.radPower[key];
  const fit = (WEAPONS[w.weaponKey].fit || {})[key] || 'ok';
  const fitMul = RAD.fit[fit] || 1;
  const jobMul = w.job.radMul || 1;
  return clamp(base * fitMul * jobMul, RAD.min, RAD.max);
}

export function resonanceOf(w) {
  const rads = equippedRads(w);
  for (const r of RESONANCE) {
    if (r.se === w.colorKey && rads.includes(r.rad)) return r;
  }
  return null;
}

export function jinBonus(w) {
  let b = 0;
  for (const k of equippedRads(w)) {
    if (k === 'jin') b += (RADICALS.jin.dmg || 0) * radPowerOf(w, k);
  }
  return b;
}

/* ---------- 墨 ---------- */
export function addInk(w, amount) {
  const p = w.player;
  p.ink = clamp(p.ink + amount, 0, p.maxInk);
  if (p.ink > p.maxInk * 0.5) p.inkLowT = 0;
}

export function spendInk(w, cost) {
  const p = w.player;
  if (cost <= 0) return true;
  if (p.ink < cost) return false;
  p.ink -= cost;
  return true;
}

export function healPlayer(w, amount) {
  const p = w.player;
  if (p.hp <= 0) return;
  p.hp = Math.min(p.maxHp, p.hp + amount);
}

/* ---------- 敌人状态 ---------- */
export function applyBurn(w, e, dps, dur) {
  e.burn = Math.max(e.burn || 0, dps);
  e.burnT = Math.max(e.burnT || 0, dur);
}
export function applySlow(e, mul, dur) {
  const now = { mul, dur };
  if (!e.slowT || e.slowMul > mul) e.slowMul = mul;
  e.slowT = Math.max(e.slowT || 0, dur);
}
export function applyStun(w, e, dur) {
  if (dur <= 0) return;
  e.stunT = Math.max(e.stunT || 0, dur);
  e.windup = -1;
  e.windupT = 0;
}
export function applyHex(w, e, dps, dur) {
  e.hexDps = Math.max(e.hexDps || 0, dps);
  e.hexT = Math.max(e.hexT || 0, dur);
  e.hexed = true;
}

export function knockEnemy(w, e, dx, dy, force) {
  const k = (e.knock === undefined ? 1 : e.knock) * force;
  if (k <= 0) return;
  const m = Math.hypot(dx, dy) || 1;
  e.kx += (dx / m) * k;
  e.ky += (dy / m) * k;
}

/* ---------- 命中检测 ---------- */
/* 沿路径扫一遍：每个敌人只回调一次 */
export function hitPath(w, pts, width, cb, filter) {
  const half = width / 2;
  let n = 0;
  for (const e of w.enemies) {
    if (e.dead) continue;
    if (filter && !filter(e)) continue;
    if (distToPath(e.x, e.y, pts) <= half + e.r) {
      cb(e);
      n++;
    }
  }
  return n;
}

export function hitCircle(w, x, y, r, cb, filter) {
  let n = 0;
  for (const e of w.enemies) {
    if (e.dead) continue;
    if (filter && !filter(e)) continue;
    if (Math.hypot(e.x - x, e.y - y) <= r + e.r) { cb(e); n++; }
  }
  return n;
}

/* ============================================================
 * 伤害入口
 * ctx: { kind, basic, charge, dot, chain, noColor, dir }
 * ============================================================ */
export function damageEnemy(w, e, amount, ctx = {}) {
  if (e.dead || amount <= 0) return 0;
  const p = w.player;
  const color = w.color;
  let dmg = amount;

  if (!ctx.dot) {
    dmg *= color.dmgMul;
    dmg *= 1 + jinBonus(w);
    /* 猎印：兽盯上的那只，打它更疼 */
    if (w.job.fury && e.id === p.preyId) dmg *= FURY.preyDmg;
    /* 狂兽：越打越勇 */
    if (p.rampage > 0) {
      dmg *= FURY.rampageDmg * (1 + Math.min(0.4, p.rampT * 0.08));
      /* 命中把狂兽续上，最长 10.5 秒 */
      p.rampage = Math.min(FURY.rampageMax, p.rampage + FURY.rampageExtend);
    }
  }

  /* 四色的特殊规则（只在主动命中时触发，DoT 不算，避免刷屏） */
  if (!ctx.dot && !ctx.noColor) dmg = applyColorRule(w, e, dmg, ctx);

  /* 暴击视觉 */
  const crit = !!ctx.crit;

  e.hp -= dmg;
  const dealt = Math.min(dmg, e.hp + dmg);
  e.flash = Math.max(e.flash || 0, 0.14);
  w.stats.dmg += dealt;
  w.stats.hits++;

  /* 连击 */
  p.combo++;
  p.comboT = COMBAT.comboWindow;

  /* 回墨：命中就给，木部首翻倍 */
  let inkGain = INK.hit;
  for (const k of equippedRads(w)) {
    if (k === 'mu') inkGain *= RADICALS.mu.inkMul * radPowerOf(w, k);
  }
  addInk(w, inkGain);

  pushEvent(w, {
    type: 'hit', x: e.x, y: e.y - e.r * 0.5, dmg: Math.round(dealt),
    crit, hex: color.hex, big: dealt > 40, basic: !!ctx.basic
  });

  if (!ctx.dot) {
    applyResonance(w, e, dmg, ctx);
    /* 兽：近身命中攒兽性，并把目标记成「猎」 */
    if (w.job.fury) {
      gainFury(w, FURY.onHit);
      p.preyId = e.id;
      p.preyT = 5;
    }
  }

  if (e.hp <= 0) killEnemy(w, e, ctx);
  return dmg;
}

/* 四色规则 */
function applyColorRule(w, e, dmg, ctx) {
  const p = w.player;
  const colorKey = w.colorKey;
  if (colorKey === 'zhu') {
    if (w.t - (e.sealT || -9) > 0.35) { e.sealN = 0; e.sealT = w.t; }
    e.sealN = (e.sealN || 0) + 1;
    if (e.sealN >= 3) {
      e.sealN = 0;
      dmg *= 1.6;
      pushEvent(w, { type: 'seal', x: e.x, y: e.y - e.r, hex: w.color.hex, txt: '印' });
      w.shake = Math.max(w.shake, COMBAT.shakeCrit);
    }
  } else if (colorKey === 'huang') {
    if (w.t - (e.burstT || -9) > 0.3) { e.burstN = 0; }
    e.burstN = (e.burstN || 0) + 1;
    e.burstT = w.t;
    if (e.burstN >= 4) {
      e.burstN = 0;
      explode(w, e.x, e.y, 62, dmg * 0.42, { chain: true, noColor: true });
    }
  } else if (colorKey === 'mo') {
    e.stagger = (e.stagger || 0) + 1;
    e.staggerT = 2.2;
    knockEnemy(w, e, e.x - p.x, e.y - p.y, 10);
    if (e.stagger >= 4) {
      e.stagger = 0;
      applyStun(w, e, 0.7);
      pushEvent(w, { type: 'stagger', x: e.x, y: e.y, hex: w.color.hex });
      w.shake = Math.max(w.shake, COMBAT.shakeCrit);
    }
  } else if (colorKey === 'qing') {
    /* 青：命中处留渍，全球闸 0.2 秒一次，免得铺满屏 */
    if (w.t - (w.puddleT || -9) > 0.2) {
      w.puddleT = w.t;
      addField(w, {
        kind: 'puddle', x: e.x, y: e.y, r: 46, life: 2.4,
        slow: 0.45, dps: 0, hex: w.color.hex, owner: 'color'
      });
    }
  }
  return dmg;
}

/* 共鸣：色 × 部首，命中时的那条轻量规则 */
function applyResonance(w, e, dmg, ctx) {
  const R = resonanceOf(w);
  if (!R) return;
  if (w.t - (e.resoT || -9) < 0.35) return;
  e.resoT = w.t;
  const rad = R.rad;
  const pow = radPowerOf(w, rad);
  const fx = RESO_FX[R.fx] || {};
  switch (R.fx) {
    case 'burn':
      applyBurn(w, e, (fx.dps || 10) * pow, fx.dur || 2.4);
      break;
    case 'slow':
      applySlow(e, lerpSafe(1, fx.mul || 0.5, pow), fx.dur || 2);
      break;
    case 'ink':
      addInk(w, (fx.ink || 5) * pow);
      break;
    case 'heal':
      healPlayer(w, (RESO_FX.heal || 2) * pow);
      break;
    case 'mirror':
      damageEnemy(w, e, dmg * (fx.mul || 0.45) * pow, { chain: true, noColor: true });
      break;
    case 'knock':
      knockEnemy(w, e, e.x - w.player.x, e.y - w.player.y, (fx.dist || 40) * pow);
      applyStun(w, e, (fx.stun || 0.3) * pow);
      break;
    case 'stun':
      applyStun(w, e, (fx.dur || 0.55) * pow);
      break;
    case 'trail':
      addField(w, {
        kind: 'puddle', x: e.x, y: e.y, r: (fx.r || 52) * 0.9,
        life: fx.life || 2.4, slow: fx.slow || 0.5, dps: 0, hex: w.color.hex
      });
      break;
    case 'firetrail':
      addField(w, {
        kind: 'fire', x: e.x, y: e.y, r: fx.r || 44,
        life: fx.life || 2, dps: fx.dps || 8, hex: w.color.hex
      });
      break;
    default:
      break;
  }
  /* 共鸣名偶尔飘一下，别每次都飘 */
  if (w.t - (w.resoPopT || -9) > 1.2) {
    w.resoPopT = w.t;
    pushEvent(w, { type: 'reso', x: e.x, y: e.y - 26, txt: R.name, hex: w.color.hex });
  }
}

function lerpSafe(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }

/* 范围爆炸：塔防式连锁用 chain 防止递归套娃 */
export function explode(w, x, y, r, dmg, ctx = {}) {
  pushEvent(w, { type: 'boom', x, y, r, hex: (ctx.hex || w.color.hex) });
  hitCircle(w, x, y, r, (e) => {
    damageEnemy(w, e, dmg, { chain: true, noColor: ctx.noColor, dot: false, ...ctx });
    if (ctx.knock) knockEnemy(w, e, e.x - x, e.y - y, ctx.knock);
    if (ctx.stun) applyStun(w, e, ctx.stun);
    if (ctx.burn) applyBurn(w, e, ctx.burn.dps, ctx.burn.dur);
    if (ctx.slow) applySlow(e, ctx.slow.mul, ctx.slow.dur);
  });
}

/* 地面场：箭痕、墨渍、火、阵、风眼都用这一个结构 */
export function addField(w, f) {
  w.fields.push({
    x: 0, y: 0, r: 40, life: 2, tick: 0.4, t: 0, dps: 0, slow: 0, pull: 0,
    kind: 'ink', hex: w.color.hex, ...f
  });
}

/* ---------- 击杀 ---------- */
export function killEnemy(w, e, ctx = {}) {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  w.stats.kills++;
  const p = w.player;

  addInk(w, INK.kill);

  if (w.job.killHeal) healPlayer(w, w.player.maxHp * w.job.killHeal);
  if (w.weapon.mode === 'hex' && e.hexed) {
    /* 咒死：炸开，并把咒传给旁边的人 */
    const hexDef = w.weapon.hexFx;
    explode(w, e.x, e.y, hexDef.spread, hexDef.burst, { chain: true, noColor: true, hex: w.color.hex });
    hitCircle(w, e.x, e.y, hexDef.spread, (o) => {
      applyHex(w, o, hexDef.dps, hexDef.dur);
    });
  }

  /* 兽：杀死「猎」回血回兽性 */
  if (w.job.fury && e.id === p.preyId) {
    healPlayer(w, p.maxHp * FURY.preyHealPct);
    gainFury(w, FURY.preyKill);
    pushEvent(w, { type: 'prey', x: e.x, y: e.y, hex: w.color.hex });
    p.preyId = null;
  }

  pushEvent(w, {
    type: 'kill', x: e.x, y: e.y, glyph: e.glyph, name: e.name,
    hex: e.hex, r: e.r, boss: !!e.boss
  });

  w.shake = Math.max(w.shake, e.boss ? 14 : COMBAT.shakeKill);
  w.hitstop = Math.max(w.hitstop, e.boss ? 0.22 : 0.05);

  if (e.boss) {
    w.stats.bossKills = (w.stats.bossKills || 0) + 1;
  }
}

/* ---------- 玩家受伤 ---------- */
export function hurtPlayer(w, dmg, srcX, srcY, opts = {}) {
  const p = w.player;
  if (p.hp <= 0) return;
  if (p.invuln > 0 && !opts.ignoreInvuln) return;
  let d = dmg;
  if (w.job.damageTaken) d *= w.job.damageTaken;
  if (p.rampage > 0) d *= FURY.rampageVuln;
  /* 氵装上格：护体期间挨打少掉四成半 */
  if (p.guardT > 0) d *= 0.55;
  d = Math.max(1, Math.round(d));
  p.hp -= d;
  w.stats.taken++;
  p.invuln = COMBAT.hurtInvuln;
  p.lastHurt = w.t;
  w.shake = Math.max(w.shake, COMBAT.shakeHit + Math.min(8, d * 0.2));
  w.hitstop = Math.max(w.hitstop, 0.045);
  w.flash = 1;

  if (srcX !== undefined) {
    const dx = p.x - srcX, dy = p.y - srcY;
    const m = Math.hypot(dx, dy) || 1;
    p.x += (dx / m) * (opts.knock || 0);
    p.y += (dy / m) * (opts.knock || 0);
  }

  pushEvent(w, { type: 'hurt', x: p.x, y: p.y, dmg: d, hp: p.hp / p.maxHp });

  if (w.job.fury) gainFury(w, FURY.onHurt);

  if (p.hp <= 0) {
    p.hp = 0;
    pushEvent(w, { type: 'death', x: p.x, y: p.y });
    w.state = 'lost';
  }
}

/* ---------- 兽性 ---------- */
export function gainFury(w, amount) {
  const p = w.player;
  if (!w.job.fury || p.hp <= 0) return;
  if (p.rampage > 0) return;
  p.fury = clamp(p.fury + amount, 0, FURY.max);
  if (p.fury >= FURY.max) enterRampage(w);
}

export function enterRampage(w) {
  const p = w.player;
  p.fury = FURY.max;
  p.rampage = FURY.rampageDur;
  p.rampT = 0;
  p.rampFade = 0;
  w.stats.rampages = (w.stats.rampages || 0) + 1;
  pushEvent(w, { type: 'rampage', x: p.x, y: p.y });
  w.shake = Math.max(w.shake, 12);
  w.flash = 0.7;
}

export function endRampage(w) {
  const p = w.player;
  p.rampage = 0;
  p.rampT = 0;
  p.fury = 0;
  p.rampFade = 0.6;
  pushEvent(w, { type: 'rampEnd', x: p.x, y: p.y });
}
