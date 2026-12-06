/* ============================================================
 * 世界：把输入、时间、实体串起来
 * ------------------------------------------------------------
 * step(world, dt, intent) 是唯一入口。intent 里只有「想做什么」，
 * 能不能做（冷却、墨、状态）全在这里判。
 * 这个文件不碰 DOM，所以 Node 里也能跑（平衡脚本就靠它）。
 * ============================================================ */
import { VIEW, PLAYER, INK, CHARGE, COMBAT, FURY } from '../config/balance.js';
import { JOBS } from '../config/jobs.js';
import { WEAPONS } from '../config/weapons.js';
import { COLORS } from '../config/colors.js';
import { STAGES, TUTORIAL } from '../config/stages.js';
import { makeRng } from './rng.js';
import { clamp } from './shapes.js';
import { fireWeapon } from './attacks.js';
import { castSkill, castUlt } from './skills.js';
import { updateEnemies, updateHazards, makeEnemy, addEnemy } from './enemies.js';
import { setupRun, updateWaves, pickReward, startWave } from './waves.js';
import { pushEvent, addInk, spendInk, endRampage, gainFury, damageEnemy, explode, hurtPlayer } from './combat.js';
import { STYLES } from './shapes.js';

let worldSeq = 1;

export function createWorld(cfg) {
  const job = JOBS[cfg.jobKey] || JOBS.ren;
  const weapon = WEAPONS[cfg.weaponKey] || WEAPONS.sword;
  const color = COLORS[cfg.colorKey] || COLORS.zhu;
  const stageIndex = cfg.endless ? 999 : (cfg.stageIndex === undefined ? 0 : cfg.stageIndex);
  const endless = !!cfg.endless;

  const w = {
    id: worldSeq++,
    seed: cfg.seed || 20261206,
    rng: makeRng(cfg.seed || 20261206),
    job, jobKey: job.key,
    weapon, weaponKey: weapon.key,
    color, colorKey: color.key,
    owned: cfg.owned && cfg.owned.length ? cfg.owned.slice() : [weapon.key],
    style: cfg.style || 'line',
    stageIndex,
    endless,
    stage: null,
    tutorial: null,
    waveIndex: -1,
    waveTotal: 0,
    waveScale: { hp: 1, dmg: 1, spd: 1 },
    state: 'playing',
    t: 0,
    stats: {
      dmg: 0, kills: 0, hits: 0, taken: 0, time: 0,
      casts: 0, skills: 0, ults: 0, waves: 0, rampages: 0
    },
    slots: { top: null, left: null, right: null, bottom: null },
    radPower: {},
    bonusPower: 0,
    runJade: 0,
    reward: null,
    rank: null, rankTitle: null, rewardJade: 0,
    clearT: 0,
    events: [],
    projectiles: [],
    eprojectiles: [],
    fields: [],
    hazards: [],
    timers: [],
    enemies: [],
    slowT: 0,
    ultShow: null,
    shake: 0,
    flash: 0,
    hitstop: 0,
    hint: '',
    hintT: 0,
    bossAlive: false,
    player: {
      x: VIEW.w * 0.34, y: VIEW.h * 0.58, r: PLAYER.r,
      hp: job.hp, maxHp: job.hp,
      ink: INK.start, maxInk: INK.max,
      face: { x: 1, y: 0 }, aim: { x: 1, y: 0 },
      atkCd: 0, charge: 0, charging: false, attackLock: 0,
      cd1: 0, cd2: 0, ultCd: 0,
      invuln: 0, guardT: 0, hurtFlash: 0,
      fury: 0, rampage: 0, rampT: 0, rampFade: 0,
      preyId: null, preyT: 0,
      combo: 0, comboT: 0, bestCombo: 0,
      skillFlash: 0, skillFlashT: 0,
      moving: 0, stepPhase: 0,
      swing: 0, swingTier: 0,
      dashTrail: null
    },
    prev: { attack: false, style: false, weapon: false, s1: false, s2: false, ult: false }
  };

  if (stageIndex === -1) {
    w.tutorial = { step: 0, dist: 0, attacks: 0, charges: 0, styles: 0, ults: 0, done: false };
    w.hint = '按住左侧拖动 —— 走';
    w.hintT = 999;
  }

  setupRun(w);
  return w;
}

/* ---------- 输入边沿 ---------- */
function edge(w, key, value) {
  const was = w.prev[key];
  w.prev[key] = !!value;
  return !!value && !was;
}

/* 找最近的敌人 */
export function nearestEnemy(w, maxDist = 1e9) {
  let best = null, bd = maxDist;
  for (const e of w.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = Math.hypot(e.x - w.player.x, e.y - w.player.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function updateAim(w, intent) {
  const p = w.player;
  if (intent.aimActive && (intent.aimX !== undefined)) {
    const dx = intent.aimX - p.x, dy = intent.aimY - p.y;
    if (dx * dx + dy * dy > 36) { p.aim = { x: dx, y: dy }; }
  } else {
    const e = nearestEnemy(w, 560);
    if (e) p.aim = { x: e.x - p.x, y: e.y - p.y };
    else if (intent.mx || intent.my) p.aim = { x: intent.mx, y: intent.my };
  }
  const m = Math.hypot(p.aim.x, p.aim.y) || 1;
  p.face.x = p.aim.x / m;
  p.face.y = p.aim.y / m;
}

/* ============================================================
 * 一步
 * ============================================================ */
export function step(w, dt, intent = {}) {
  if (w.state === 'won' || w.state === 'lost') return w;
  w.t += dt;

  /* 定帧：不是完全停，是压到很慢，手感更利落又不丢输入 */
  let scale = 1;
  if (w.hitstop > 0) { w.hitstop -= dt; scale *= 0.12; }
  if (w.slowT > 0) { w.slowT -= dt; scale *= 0.42; }
  const sdt = Math.min(0.05, dt) * scale;

  if (w.state === 'reward') {
    /* 奖励界面里世界静止，但计时/冷却不白给 */
    if (intent.rewardPick !== undefined && intent.rewardPick >= 0) pickReward(w, intent.rewardPick);
    return w;
  }

  const p = w.player;
  w.stats.time += dt;

  updateAim(w, intent);
  movePlayer(w, sdt, intent);

  /* ---------- 冷却与资源 ---------- */
  p.atkCd = Math.max(0, p.atkCd - sdt);
  p.attackLock = Math.max(0, p.attackLock - sdt);
  p.cd1 = Math.max(0, p.cd1 - sdt);
  p.cd2 = Math.max(0, p.cd2 - sdt);
  p.ultCd = Math.max(0, p.ultCd - sdt);
  p.invuln = Math.max(0, p.invuln - sdt);
  p.guardT = Math.max(0, p.guardT - sdt);
  p.hurtFlash = Math.max(0, p.hurtFlash - sdt * 2);
  p.swing = Math.max(0, p.swing - sdt);
  p.skillFlashT = Math.max(0, p.skillFlashT - sdt);
  if (p.dashTrail) { p.dashTrail.t -= sdt; if (p.dashTrail.t <= 0) p.dashTrail = null; }

  /* 墨：自然回复 + 低墨加速 */
  const inkRate = (p.ink < INK.low ? INK.regenLow : INK.regen) * (w.job.inkMul || 1);
  addInk(w, inkRate * sdt);

  /* 鬼：一直掉血，但不会掉死 */
  if (w.job.drain && p.hp > 1) {
    p.hp = Math.max(1, p.hp - w.job.drain * sdt);
  }

  /* 脱战回血：挨打 4 秒后慢慢养回来，长关不至于一路见底 */
  if (w.t - (p.lastHurt || 0) > PLAYER.regenDelay && p.hp < p.maxHp && p.hp > 0) {
    p.hp = Math.min(p.maxHp, p.hp + PLAYER.regen * sdt);
  }

  /* 连击窗口 */
  if (p.comboT > 0) {
    p.comboT -= sdt;
    if (p.comboT <= 0) { p.bestCombo = Math.max(p.bestCombo, p.combo); p.combo = 0; }
  }

  /* ---------- 兽性 ---------- */
  if (w.job.fury) updateFury(w, sdt);
  if (p.preyT > 0) { p.preyT -= sdt; if (p.preyT <= 0) p.preyId = null; }

  /* ---------- 出手 ---------- */
  const pressed = edge(w, 'attack', intent.attackHeld);
  const released = edge(w, 'released', !intent.attackHeld) && p.charging;

  if (w.job.freeBasic) {
    /* 兽：按住就连抓，没有蓄力（它的爆发在技能与狂兽上） */
    if (intent.attackHeld && p.atkCd <= 0) {
      if (fireWeapon(w, 0) && w.tutorial) w.tutorial.attacks++;
    }
  } else {
    if (pressed) { p.charging = true; p.charge = 0; }
    if (p.charging) {
      p.charge += sdt;
      if (p.charge >= CHARGE.t2) {
        if (fireWeapon(w, 2) && w.tutorial) { w.tutorial.attacks++; w.tutorial.charges++; }
        p.charging = false;
        p.charge = 0;
      }
    }
    if (released && p.charging) {
      const tier = p.charge >= CHARGE.t1 ? 1 : 0;
      if (fireWeapon(w, tier) && w.tutorial) {
        w.tutorial.attacks++;
        if (tier >= 1) w.tutorial.charges++;
      }
      p.charging = false;
      p.charge = 0;
    }
  }

  /* 蓄力时移速打折（在 movePlayer 里读 charging） */

  if (edge(w, 's1', intent.skill1)) castSkill(w, 1);
  if (edge(w, 's2', intent.skill2)) castSkill(w, 2);
  if (edge(w, 'ult', intent.ult)) {
    if (castUlt(w)) {
      w.slowT = Math.max(w.slowT, 0.55);
      w.ultShow = { t: 0, dur: 1.4, key: w.job.ult.key };
      if (w.tutorial) w.tutorial.ults++;
    }
  }

  if (edge(w, 'style', intent.style)) cycleStyle(w);
  if (edge(w, 'weapon', intent.weapon)) cycleWeapon(w);

  /* ---------- 世界 ---------- */
  updateEnemies(w, sdt);
  updateHazards(w, sdt);
  updateProjectiles(w, sdt);
  updateEnemyProjectiles(w, sdt);
  updateFields(w, sdt);
  updateTimers(w, sdt);
  updateWaves(w, sdt);

  if (w.ultShow) {
    w.ultShow.t += dt;
    if (w.ultShow.t > w.ultShow.dur) w.ultShow = null;
  }

  /* 屏幕抖动衰减 */
  w.shake = Math.max(0, w.shake - sdt * 26);
  w.flash = Math.max(0, w.flash - sdt * 3.2);

  if (w.hintT > 0 && w.hintT < 900) w.hintT -= sdt;

  if (w.tutorial) updateTutorial(w, intent, sdt);
  if (p.hp <= 0 && w.state === 'playing') w.state = 'lost';
  return w;
}

/* ---------- 移动 ---------- */
function movePlayer(w, dt, intent) {
  const p = w.player;
  let mx = intent.mx || 0, my = intent.my || 0;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  p.moving = Math.min(1, m);
  let spd = PLAYER.speed * (w.job.speedMul || 1);
  if (p.charging) spd *= CHARGE.slow;
  if (p.rampage > 0) spd *= 1.12;
  p.x = clamp(p.x + mx * spd * dt, VIEW.padX, VIEW.w - VIEW.padX);
  p.y = clamp(p.y + my * spd * dt, VIEW.padY, VIEW.h - VIEW.padY);
  if (m > 0.1) p.stepPhase += dt * 9;
  if (w.tutorial) w.tutorial.dist += Math.hypot(mx, my) * spd * dt;
}

/* ---------- 兽性 ---------- */
function updateFury(w, dt) {
  const p = w.player;
  if (p.rampage > 0) {
    p.rampage -= dt;
    p.rampT += dt;
    if (p.rampage <= 0) endRampage(w);
    return;
  }
  /* 附近的敌人持续供兽性；离远了就散 */
  const near = nearestEnemy(w, FURY.farRadius);
  if (near) {
    const d = Math.hypot(near.x - p.x, near.y - p.y);
    if (d < FURY.nearRadius) gainFury(w, FURY.nearGain * dt);
    else gainFury(w, -FURY.decayNear * dt);
  } else if (p.fury > 0) {
    p.fury = Math.max(0, p.fury - FURY.decayFar * dt);
  }
}

/* ---------- 换式 / 换字 ---------- */
export function cycleStyle(w) {
  if (w.state !== 'playing') return;
  const i = STYLES.indexOf(w.style);
  w.style = STYLES[(i + 1) % STYLES.length];
  pushEvent(w, { type: 'style', style: w.style });
  if (w.tutorial) w.tutorial.styles++;
}

export function cycleWeapon(w) {
  if (w.state !== 'playing' || w.owned.length < 2) {
    pushEvent(w, { type: 'hint', txt: '这一局只有一把字' });
    return;
  }
  const p = w.player;
  if (p.charging) { p.charging = false; p.charge = 0; }
  const i = w.owned.indexOf(w.weaponKey);
  const next = w.owned[(i + 1) % w.owned.length];
  if (next === w.weaponKey) return;
  if (!spendInk(w, INK.switchCost)) {
    pushEvent(w, { type: 'noInk' });
    return;
  }
  const ratio = clamp(p.hp / p.maxHp, 0, 1);
  w.weaponKey = next;
  w.weapon = WEAPONS[next];
  p.maxHp = w.job.hp;
  p.hp = clamp(p.maxHp * ratio, 1, p.maxHp);
  p.atkCd = Math.max(p.atkCd, 0.12);
  pushEvent(w, { type: 'switchWeapon', key: next });
}

/* ---------- 投射物 ---------- */
function updateProjectiles(w, dt) {
  for (const pr of w.projectiles) {
    if (pr.kind === 'soul') { updateSoul(w, pr, dt); continue; }
    if (pr.done) continue;

    const speed = pr.speed || 800;
    const before = pr.s;
    const back = pr.kind === 'sword' && pr.phase === 'back';
    pr.s += (back ? -1 : 1) * speed * dt;

    /* 取这一帧走过的一小段做判定，避免高速穿透漏判 */
    const lo = Math.max(0, Math.min(before, pr.s));
    const hi = Math.min(pr.len, Math.max(before, pr.s));
    const seg = slicePath(pr.pts, pr.cum, lo, hi);
    const hitR = (pr.width || 40) / 2;
    for (const e of w.enemies) {
      if (e.dead || e.spawnT > 0 || pr.hits.has(e.id)) continue;
      if (distToSeg(e.x, e.y, seg) > hitR + e.r) continue;
      pr.hits.add(e.id);
      const mul = back ? (pr.backMul || 1) : 1;
      damageEnemy(w, e, pr.dmg * mul, { kind: pr.kind });
      pr.pierce--;
      pushEvent(w, { type: 'projHit', x: e.x, y: e.y, hex: pr.hex });
      if (pr.pierce <= 0) break;
    }

    /* 到头 / 回到手 */
    if (!back && pr.s >= pr.len) {
      pr.s = pr.len;
      if (pr.kind === 'shell') {
        explode(w, pr.pts[pr.pts.length - 1].x, pr.pts[pr.pts.length - 1].y, pr.radius, pr.dmg, {
          hex: pr.hex, knock: 70
        });
        pr.done = true;
      } else if (pr.kind === 'arrow') {
        dropArrowMark(w, pr);
        pr.done = true;
      } else if (pr.kind === 'sword') {
        /* 剑：掉头，回程更疼 */
        pr.phase = 'back';
        pr.hits.clear();
        pr.pierce = pr.pierceMax || 3;
      } else {
        pr.done = true;
      }
    } else if (back && pr.s <= 0) {
      pr.s = 0;
      pr.done = true;
    }
    if (pr.s < 0) pr.s = 0;
  }
  w.projectiles = w.projectiles.filter((pr) => !pr.done);
}

function slicePath(pts, cum, a, b) {
  const out = [];
  const total = cum[cum.length - 1];
  const lo = Math.max(0, Math.min(a, total));
  const hi = Math.max(0, Math.min(b, total));
  out.push(pointAt(pts, cum, lo));
  out.push(pointAt(pts, cum, hi));
  return out;
}

function pointAt(pts, cum, d) {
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

function distToSeg(px, py, seg) {
  const [a, b] = seg;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - a.x) * dx + (py - a.y) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}

function dropArrowMark(w, pr) {
  const end = pr.pts[pr.pts.length - 1];
  if (!pr.trailDef) return;
  const td = pr.trailDef;
  w.fields.push({
    kind: 'arrowmark', x: end.x, y: end.y, r: td.r, life: td.life,
    tick: td.tick, dps: td.dmg, t: 0, hex: pr.hex
  });
}

function updateSoul(w, s, dt) {
  if (s.done) return;
  s.t += dt;
  if (!s.target || s.target.dead) {
    let best = null, bd = 1e9;
    for (const e of w.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - s.x, e.y - s.y);
      if (d < bd) { bd = d; best = e; }
    }
    s.target = best;
  }
  if (s.target) {
    const dx = s.target.x - s.x, dy = s.target.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = 520;
    s.vx += ((dx / d) * sp - s.vx) * Math.min(1, dt * 6);
    s.vy += ((dy / d) * sp - s.vy) * Math.min(1, dt * 6);
    if (d < 26) {
      explode(w, s.x, s.y, s.radius, s.dmg, { hex: s.hex });
      w.fields.push({ kind: 'inkwell', x: s.x, y: s.y, r: 50, life: 3, t: 0, dps: 0, tick: 1, ink: 0.6, hex: s.hex });
      s.done = true;
      return;
    }
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  if (s.t > s.life) {
    explode(w, s.x, s.y, s.radius * 0.8, s.dmg * 0.7, { hex: s.hex });
    s.done = true;
  }
}

function updateEnemyProjectiles(w, dt) {
  const p = w.player;
  for (const e of w.eprojectiles) {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.life -= dt;
    if (Math.hypot(e.x - p.x, e.y - p.y) <= e.r + p.r) {
      hurtPlayer(w, e.dmg, e.x - e.vx * 0.1, e.y - e.vy * 0.1);
      e.life = -1;
    }
    if (e.x < 20 || e.x > 1260 || e.y < 30 || e.y > 700) e.life = -1;
  }
  w.eprojectiles = w.eprojectiles.filter((e) => e.life > 0);
}

/* ---------- 地面场 ---------- */
function updateFields(w, dt) {
  const p = w.player;
  for (const f of w.fields) {
    f.t += dt;
    if (f.t > f.life) continue;
    if (f.slow) {
      for (const e of w.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - f.x, e.y - f.y) <= (f.r || 40) + e.r) {
          e.slowT = Math.max(e.slowT, 0.22);
          e.slowMul = Math.min(e.slowMul || 1, f.slow);
        }
      }
      if (f.kind === 'puddle' && f.crawl) {
        /* 水洼自己朝最近的敌人爬一点 */
        const near = nearestEnemy(w, 220);
        if (near) {
          const dx = near.x - f.x, dy = near.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          f.x += (dx / d) * 22 * dt;
          f.y += (dy / d) * 22 * dt;
        }
      }
    }
    if (f.pull) {
      for (const e of w.enemies) {
        if (e.dead) continue;
        const dx = f.x - e.x, dy = f.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > (f.r || 40) + e.r || d < 4) continue;
        const force = f.pull * dt;
        e.x += (dx / d) * force;
        e.y += (dy / d) * force;
      }
    }
    if (f.ink) addInk(w, f.ink * dt);
    if (f.dps) {
      f.tickT = (f.tickT || 0) + dt;
      if (f.tickT >= (f.tick || 0.4)) {
        f.tickT = 0;
        for (const e of w.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - f.x, e.y - f.y) <= (f.r || 40) + e.r) {
            damageEnemy(w, e, f.dps * (f.tick || 0.4), { dot: true, kind: f.kind });
          }
        }
      }
    }
  }
  w.fields = w.fields.filter((f) => f.t <= f.life);
}

/* ---------- 定时器 ---------- */
function updateTimers(w, dt) {
  if (!w.timers.length) return;
  const fire = [];
  for (const t of w.timers) {
    t.t -= dt;
    if (t.t <= 0) fire.push(t);
  }
  if (fire.length) {
    w.timers = w.timers.filter((t) => t.t > 0);
    for (const t of fire) t.fn();
  }
}

/* ---------- 教学 ---------- */
const TUT_STEPS = [
  { key: 'move', txt: '按住左侧拖动 —— 走', need: 160, get: (w) => w.tutorial.dist },
  { key: 'atk', txt: '点右下「普攻」—— 打木桩', need: 3, get: (w) => w.tutorial.attacks },
  { key: 'charge', txt: '按住普攻蓄力，松手 —— 破式', need: 1, get: (w) => w.tutorial.charges },
  { key: 'style', txt: '点「换」换式 —— 弧 / 波 / 环', need: 1, get: (w) => w.tutorial.styles },
  { key: 'ult', txt: '点「大」—— 必杀', need: 1, get: (w) => w.tutorial.ults }
];

function updateTutorial(w, intent, dt) {
  const T = w.tutorial;
  if (T.done) return;
  const step = TUT_STEPS[T.step];
  if (!step) { T.done = true; return; }
  if (step.get(w) >= step.need) {
    T.step++;
    if (T.step >= TUT_STEPS.length) {
      T.done = true;
      w.hint = '学完了。清掉这三只。';
      w.hintT = 3.5;
      /* 撤掉木桩，换真正的坏字 */
      w.enemies = [];
      w.waveIndex = 0;
      w.clearT = 0;
      startWave(w, 1);
    } else {
      w.hint = TUT_STEPS[T.step].txt;
      w.hintT = 999;
    }
  }
}
