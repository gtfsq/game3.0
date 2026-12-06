/* ============================================================
 * 敌人的脑子
 * ------------------------------------------------------------
 * 四种基本行为：追、突、射、奶；碑是三段机制的 Boss。
 * 所有攻击都「先起手、再判定」：起手时把方向和范围记在 e 上，
 * 渲染照着画预告，判定照着同一组数算——预告画多大就打多大。
 * ============================================================ */
import { ENEMIES, BOSS_PATTERNS, SEPARATION } from '../config/enemies.js';
import { COMBAT, ENEMY } from '../config/balance.js';
import { pushEvent, damageEnemy, hurtPlayer, applyBurn, applyHex } from './combat.js';
import { clamp } from './shapes.js';

let nextId = 1;

export function makeEnemy(w, typeKey, x, y, opts = {}) {
  const def = ENEMIES[typeKey];
  const sc = w.waveScale || { hp: 1, dmg: 1, spd: 1 };
  const hp = opts.hp !== undefined ? opts.hp : def.hp * sc.hp;
  const e = {
    id: nextId++,
    type: typeKey,
    name: def.name,
    glyph: def.glyph,
    hex: def.hex,
    boss: !!def.boss,
    ai: def.ai,
    x, y,
    r: def.r,
    hp, maxHp: hp,
    spd: def.spd * sc.spd,
    dmg: def.dmg * sc.dmg,
    knock: def.knock,
    atk: def.atk,
    atkCd: opts.atkCd === undefined ? 0.6 + Math.random() * 0.9 : opts.atkCd,
    windup: 0, windupT: 0, recoverT: 0,
    aimAng: 0, aimX: x, aimY: y,
    kx: 0, ky: 0,
    stunT: 0, slowT: 0, slowMul: 1, burn: 0, burnT: 0,
    hexDps: 0, hexT: 0, hexed: false,
    marks: 0, markT: 0, markMax: 3,
    stagger: 0, staggerT: 0,
    flash: 0,
    spawnT: ENEMY.spawnWarn,
    dead: false,
    bob: Math.random() * Math.PI * 2,
    bossPattern: 0, bossT: 1.2, phase: 1
  };
  return e;
}

export function addEnemy(w, e) {
  w.enemies.push(e);
  pushEvent(w, { type: 'spawn', x: e.x, y: e.y, r: e.r, glyph: e.glyph, boss: e.boss });
  return e;
}

/* 敌人的一波数值：关卡台阶 × 关内波次 */
export function computeWaveScale(stage, waveIdx, endless) {
  if (endless) {
    const d = endless.depth || 1;
    return {
      hp: (2.4 + d * 0.42),
      dmg: 1.0 + d * 0.06,
      spd: 1.0 + Math.min(0.5, d * 0.02)
    };
  }
  const hp = (stage ? stage.hpMul : 1) * Math.pow(ENEMY.waveHp, waveIdx || 0);
  const dmg = (stage ? stage.dmgMul : 1) * Math.pow(ENEMY.waveDmg, waveIdx || 0);
  const spd = (stage ? stage.spdMul : 1);
  return { hp, dmg, spd };
}

/* ================= 每帧更新 ================= */
export function updateEnemies(w, dt) {
  const p = w.player;

  for (const e of w.enemies) {
    if (e.dead) continue;

    /* 出生保护：先不动，给玩家反应时间 */
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }

    /* 状态计时 */
    if (e.flash > 0) e.flash -= dt;
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowMul = 1; }
    if (e.stunT > 0) e.stunT -= dt;
    if (e.markT > 0) { e.markT -= dt; if (e.markT <= 0) e.marks = 0; }
    if (e.staggerT > 0) { e.staggerT -= dt; if (e.staggerT <= 0) e.stagger = 0; }

    /* 火 / 咒 两个持续伤害，0.5 秒结算一次 */
    e.dotT = (e.dotT || 0) - dt;
    if (e.dotT <= 0) {
      e.dotT = 0.5;
      let dot = 0;
      if (e.burnT > 0) { e.burnT -= 0.5; dot += e.burn; }
      if (e.hexT > 0) { e.hexT -= 0.5; dot += e.hexDps; }
      if (dot > 0) damageEnemy(w, e, dot * 0.5, { dot: true, kind: 'dot' });
      if (e.dead) continue;
    }

    /* 击退衰减 */
    if (e.kx || e.ky) {
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      const f = Math.exp(-ENEMY.knockFriction * dt);
      e.kx *= f; e.ky *= f;
      if (Math.abs(e.kx) < 2) e.kx = 0;
      if (Math.abs(e.ky) < 2) e.ky = 0;
    }

    const stunned = e.stunT > 0;
    if (e.ai === 'boss') { updateBoss(w, e, dt, stunned); clampEnemy(w, e); continue; }
    if (e.ai === 'dummy') { clampEnemy(w, e); continue; }

    if (e.atkCd > 0) e.atkCd -= dt;

    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const aimAng = Math.atan2(dy, dx);

    if (e.windup > 0) {
      /* 起手中：不移动，方向在起手瞬间就锁死（可被躲） */
      e.windup -= dt;
      if (e.windup <= 0) {
        fireEnemyAttack(w, e);
        e.windup = 0;
        e.recoverT = e.atk.recover || 0.3;
        e.atkCd = e.atk.cd * (0.85 + Math.random() * 0.3);
      }
      clampEnemy(w, e);
      continue;
    }
    if (e.recoverT > 0) { e.recoverT -= dt; clampEnemy(w, e); continue; }

    if (!stunned) {
      if (e.ai === 'chaser') {
        if (dist > e.atk.range * 0.78) {
          moveToward(w, e, p.x, p.y, e.spd * (e.slowT > 0 ? e.slowMul : 1), dt);
        } else if (e.atkCd <= 0) {
          beginWindup(w, e, aimAng, p.x, p.y);
        }
      } else if (e.ai === 'dasher') {
        /* 突进型：保持中距离，够近了才起手 */
        if (dist > 300) moveToward(w, e, p.x, p.y, e.spd, dt);
        else if (dist < 150) moveToward(w, e, e.x - dx, e.y - dy, e.spd * 0.55, dt);
        else if (e.atkCd <= 0) beginWindup(w, e, aimAng, p.x, p.y);
      } else if (e.ai === 'shooter') {
        if (dist < 260) moveToward(w, e, e.x - dx, e.y - dy, e.spd, dt);
        else if (dist > 420) moveToward(w, e, p.x, p.y, e.spd * 0.8, dt);
        else if (e.atkCd <= 0) beginWindup(w, e, aimAng, p.x, p.y);
      } else if (e.ai === 'healer') {
        const ally = nearestWounded(w, e);
        if (ally) {
          if (Math.hypot(ally.x - e.x, ally.y - e.y) > 120) moveToward(w, e, ally.x, ally.y, e.spd, dt);
          else if (e.atkCd <= 0) beginWindup(w, e, aimAng, ally.x, ally.y);
        } else if (dist > 240) {
          moveToward(w, e, p.x, p.y, e.spd * 0.8, dt);
        } else if (dist < 190) {
          moveToward(w, e, e.x - dx, e.y - dy, e.spd, dt);
        }
      }
    }
    clampEnemy(w, e);
  }

  separate(w, dt);
  cull(w);
}

function clampEnemy(w, e) {
  e.x = clamp(e.x, 30, 1250);
  /* 上边留出 HUD 的一条：怪不许跑到血条后面 */
  e.y = clamp(e.y, 118, 690);
}

function moveToward(w, e, tx, ty, spd, dt) {
  const dx = tx - e.x, dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  e.x += (dx / d) * spd * dt;
  e.y += (dy / d) * spd * dt;
  e.aimAng = Math.atan2(dy, dx);
}

function nearestWounded(w, e) {
  let best = null, bd = 260;
  for (const o of w.enemies) {
    if (o.dead || o === e) continue;
    if (o.hp >= o.maxHp * 0.98) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function beginWindup(w, e, ang, tx, ty) {
  e.windup = e.atk.windup;
  e.aimAng = ang;
  e.aimX = tx;
  e.aimY = ty;
  e.telegraph = e.atk.kind;
}

function fireEnemyAttack(w, e) {
  const p = w.player;
  const A = e.atk;
  const dmg = e.dmg;
  if (A.kind === 'swing') {
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d <= A.range + p.r + 6) {
      let da = Math.atan2(dy, dx) - e.aimAng;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) <= A.arc / 2 + 0.12) {
        hurtPlayer(w, dmg, e.x, e.y, { knock: 22 });
      }
    }
    pushEvent(w, { type: 'enemySwing', x: e.x, y: e.y, ang: e.aimAng, range: A.range, arc: A.arc });
  } else if (A.kind === 'thrust') {
    /* 突：以起手方向为轴的一条线 */
    const cos = Math.cos(e.aimAng), sin = Math.sin(e.aimAng);
    const relx = p.x - e.x, rely = p.y - e.y;
    const along = relx * cos + rely * sin;
    const side = Math.abs(-relx * sin + rely * cos);
    if (along > 0 && along <= A.range && side <= A.lane + p.r) {
      hurtPlayer(w, dmg, e.x, e.y, { knock: 40 });
    }
    e.kx += cos * 260;
    e.ky += sin * 260;
    pushEvent(w, { type: 'enemyThrust', x: e.x, y: e.y, ang: e.aimAng, range: A.range });
  } else if (A.kind === 'shoot') {
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    w.eprojectiles.push({
      x: e.x, y: e.y, vx: Math.cos(ang) * A.speed, vy: Math.sin(ang) * A.speed,
      r: A.r, dmg, life: 2.4, hex: e.hex
    });
    pushEvent(w, { type: 'enemyShoot', x: e.x, y: e.y, ang });
  } else if (A.kind === 'heal') {
    for (const o of w.enemies) {
      if (o.dead || o.hp >= o.maxHp) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) > A.range) continue;
      o.hp = Math.min(o.maxHp, o.hp + o.maxHp * A.healPct);
      pushEvent(w, { type: 'healed', x: o.x, y: o.y });
    }
    pushEvent(w, { type: 'healCast', x: e.x, y: e.y, r: A.range });
  }
}

/* ================= 碑 ================= */
function updateBoss(w, e, dt, stunned) {
  const p = w.player;
  if (e.flash > 0) e.flash -= dt;

  /* 二阶段：血过半之后刻得更快 */
  if (e.phase === 1 && e.hp < e.maxHp * 0.55) {
    e.phase = 2;
    pushEvent(w, { type: 'bossPhase', x: e.x, y: e.y });
    w.shake = Math.max(w.shake, 12);
  }

  if (stunned) return;

  /* 缓慢朝玩家挪，但不贴脸 */
  const dx = p.x - e.x, dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > 300) moveToward(w, e, p.x, p.y, e.spd, dt);

  if (e.bossT > 0) { e.bossT -= dt; return; }

  const key = ['slam', 'carve', 'summon'][e.bossPattern % 3];
  const pat = BOSS_PATTERNS[key];
  e.bossPattern++;
  const phase2 = e.phase === 2;
  const speedUp = phase2 ? 0.78 : 1;

  if (key === 'slam') {
    const n = pat.count + (phase2 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      w.timers.push({
        t: i * pat.gap,
        fn: () => {
          const px = p.x + (w.rng.next() - 0.5) * 60;
          const py = p.y + (w.rng.next() - 0.5) * 60;
          addHazard(w, {
            kind: 'circle', x: px, y: py, r: pat.radius,
            warn: pat.windup * speedUp, dmg: e.dmg * pat.dmgMul, hex: '#8c3329'
          });
        }
      });
    }
    pushEvent(w, { type: 'bossSlamStart', x: e.x, y: e.y });
  } else if (key === 'carve') {
    const n = pat.lines + (phase2 ? 1 : 0);
    const ang = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 150;
      const cx = p.x + Math.cos(ang + Math.PI / 2) * off;
      const cy = p.y + Math.sin(ang + Math.PI / 2) * off;
      addHazard(w, {
        kind: 'line', x: cx, y: cy, ang: ang + Math.PI / 2,
        len: pat.length, width: pat.width,
        warn: pat.windup * speedUp, dmg: e.dmg * pat.dmgMul, hex: '#8c3329'
      });
    }
    pushEvent(w, { type: 'bossCarveStart', x: e.x, y: e.y, ang });
  } else if (key === 'summon') {
    pushEvent(w, { type: 'bossSummonStart', x: e.x, y: e.y });
    const n = pat.n + (phase2 ? 1 : 0);
    w.timers.push({
      t: 0.55,
      fn: () => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + w.rng.next();
          const sx = clamp(e.x + Math.cos(a) * 120, 60, 1220);
          const sy = clamp(e.y + Math.sin(a) * 120, 70, 670);
          const add = makeEnemy(w, pat.types[i % pat.types.length], sx, sy, {});
          addEnemy(w, add);
        }
      }
    });
  }
  e.bossT = (phase2 ? 1.25 : 1.7) * (0.9 + w.rng.next() * 0.2);
}

/* 碑的招式场：同时是预告和判定 */
export function addHazard(w, h) {
  w.hazards.push({ t: 0, done: false, ...h });
}

export function updateHazards(w, dt) {
  const p = w.player;
  for (const h of w.hazards) {
    h.t += dt;
    if (h.done) continue;
    if (h.t >= h.warn) {
      h.done = true;
      h.t2 = 0;
      pushEvent(w, { type: 'hazardBoom', kind: h.kind, x: h.x, y: h.y, r: h.r, ang: h.ang, len: h.len, width: h.width, hex: h.hex });
      w.shake = Math.max(w.shake, 9);
      if (h.kind === 'circle') {
        if (Math.hypot(p.x - h.x, p.y - h.y) <= h.r + p.r) hurtPlayer(w, h.dmg, h.x, h.y, { knock: 40 });
      } else {
        /* 线：点到线段距离 */
        const dx = Math.cos(h.ang), dy = Math.sin(h.ang);
        const rx = p.x - h.x, ry = p.y - h.y;
        const along = rx * dx + ry * dy;
        const side = Math.abs(-rx * dy + ry * dx);
        if (Math.abs(along) <= h.len / 2 && side <= h.width / 2 + p.r) {
          hurtPlayer(w, h.dmg, h.x, h.y, { knock: 30 });
        }
      }
      addHazardMark(w, h);
    }
  }
  w.hazards = w.hazards.filter((h) => !h.done || (h.t2 += dt) < 0.45);
}

function addHazardMark(w, h) {
  if (h.kind === 'circle') {
    w.fields.push({
      kind: 'crack', x: h.x, y: h.y, r: h.r, life: 1.4, t: 0, dps: 0, tick: 1, hex: h.hex
    });
  } else {
    w.fields.push({
      kind: 'carve', x: h.x, y: h.y, ang: h.ang, len: h.len, width: h.width,
      r: h.width / 2, life: 1.6, t: 0, dps: 0, tick: 1, hex: h.hex
    });
  }
}

/* 敌人互相推开，别叠成一团 */
function separate(w, dt) {
  const list = w.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.dead) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + b.r;
      if (d > 0 && d < min) {
        const push = ((min - d) / d) * SEPARATION.force * dt;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

function cull(w) {
  if (w.enemies.some((e) => e.dead)) {
    w.enemies = w.enemies.filter((e) => !e.dead);
  }
}
