/* ============================================================
 * 波次 · 奖励 · 关卡推进
 * ------------------------------------------------------------
 * 一关 3–5 波。清完一波给三选一（部首 / 回血 / 回墨 / 墨玉），
 * 清完最后一波结算。部首进哪一格由奖励卡直接给，少一步点击。
 * ============================================================ */
import { STAGES, TUTORIAL, ENDLESS, RANK_TITLE } from '../config/stages.js';
import { RADICALS, RAD_ORDER, STAGE_RAD, SLOT_NAME } from '../config/radicals.js';
import { ENEMIES } from '../config/enemies.js';
import { INK, RANK, META, RAD as RAD_CFG } from '../config/balance.js';
import { makeEnemy, addEnemy, computeWaveScale } from './enemies.js';
import { pushEvent } from './combat.js';

export function stageOf(w) {
  if (w.stageIndex === -1) return TUTORIAL;
  return STAGES[w.stageIndex] || null;
}

/* 开局：把这一关的波次表装进 world */
export function setupRun(w) {
  w.stage = stageOf(w);
  w.waveIndex = -1;
  w.clearT = 0;
  w.reward = null;
  w.waveTotal = w.endless ? 999 : (w.stage ? w.stage.waves.length : 1);
  startWave(w, 0);
}

export function startWave(w, idx) {
  w.waveIndex = idx;
  w.clearT = 0;
  const stage = w.stage;
  let types;
  if (w.endless) {
    types = endlessTypes(w, idx + 1);
  } else if (idx === 0 && w.tutorial) {
    types = w.stage.waves[0];
  } else {
    types = stage.waves[idx] || [];
  }

  /* 关底：boss 出现在 waves 里，用关卡自己的血量；否则按台阶缩放 */
  const bossType = types.includes('bei') ? 'bei' : null;

  w.waveScale = w.endless
    ? { hp: ENDLESS.hpBase + idx * ENDLESS.hpStep, dmg: 1 + idx * ENDLESS.dmgStep, spd: 1 + Math.min(0.6, idx * ENDLESS.spdStep) }
    : computeWaveScale(stage, idx, false);

  const p = w.player;
  const spawned = [];
  for (const t of types) {
    let pos = spawnPoint(w, p, spawned);
    /* 碑从场心现身，别在屏幕边上露半个身子 */
    if (t === 'bei') pos = { x: 640 + (w.rng.next() - 0.5) * 120, y: 300 };
    const opts = {};
    if (t === 'bei' && stage && stage.bossHp) opts.hp = stage.bossHp * (w.endless ? 1 + idx * 0.2 : 1);
    const e = makeEnemy(w, t, pos.x, pos.y, opts);
    addEnemy(w, e);
    spawned.push(e);
  }

  w.stats.waves = Math.max(w.stats.waves, idx + 1);
  pushEvent(w, { type: 'waveStart', index: idx, total: w.endless ? 0 : w.waveTotal });
}

/* 无尽：越深越杂，层数整除 3 出碑 */
function endlessTypes(w, depth) {
  const pool = ['zu', 'que', 'jia', 'gu'];
  if (depth >= 3) pool.push('ying');
  if (depth >= 4) pool.push('shi');
  if (depth >= 5) pool.push('yao');
  const n = Math.min(9, 3 + Math.floor(depth * 0.7));
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool[Math.floor(w.rng.next() * pool.length)]);
  if (depth % ENDLESS.bossEvery === 0) out.push('bei');
  return out;
}

/* 出生点：贴着边缘，且离玩家至少 280 */
function spawnPoint(w, p, others) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const side = Math.floor(w.rng.next() * 4);
    let x, y;
    if (side === 0) { x = 40 + w.rng.next() * 1200; y = 70; }
    else if (side === 1) { x = 40 + w.rng.next() * 1200; y = 660; }
    else if (side === 2) { x = 50; y = 90 + w.rng.next() * 560; }
    else { x = 1230; y = 90 + w.rng.next() * 560; }
    if (Math.hypot(x - p.x, y - p.y) < 280) continue;
    let ok = true;
    for (const o of others) {
      if (Math.hypot(o.x - x, o.y - y) < 70) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  return { x: 60, y: 70 };
}

/* ---------- 推进 ---------- */
export function updateWaves(w, dt) {
  if (w.state !== 'playing') return;
  if (w.enemies.length === 0) {
    w.clearT += dt;
    if (w.clearT >= 0.75) onWaveCleared(w);
  } else {
    w.clearT = 0;
  }
}

function onWaveCleared(w) {
  w.clearT = -999;
  const isLast = !w.endless && w.waveIndex >= w.waveTotal - 1;
  pushEvent(w, { type: 'waveClear', index: w.waveIndex });

  if (w.tutorial && w.waveIndex === 0) {
    /* 教学：第一波（木桩）清完，接着上第二波 */
    startWave(w, 1);
    w.clearT = 0;
    return;
  }
  if (isLast) {
    finishStage(w, true);
    return;
  }
  openReward(w);
}

/* ---------- 奖励 ---------- */
export function openReward(w) {
  w.state = 'reward';
  w.reward = { options: rollRewards(w), picked: null };
  pushEvent(w, { type: 'rewardOpen' });
}

function emptySlots(w) {
  const out = [];
  for (const s of ['top', 'left', 'right', 'bottom']) {
    if (w.job.slots <= Object.values(w.slots).filter(Boolean).length) break;
    if (!w.slots[s]) out.push(s);
  }
  return out;
}

export function rollRewards(w) {
  const options = [];
  const used = new Set();
  let slots = emptySlots(w);
  const stageIdx = Math.max(0, Math.min(STAGES.length - 1, w.stageIndex));
  const favored = w.endless ? RAD_ORDER : (STAGE_RAD[stageIdx] || RAD_ORDER);
  const pool = [];
  for (const r of favored) pool.push(r, r);
  for (const r of RAD_ORDER) if (!favored.includes(r)) pool.push(r);

  /* 2 张部首 + 1 张资源/强化，随机顺序 */
  const radCards = [];
  for (let i = 0; i < 2 && slots.length; i++) {
    let rad = null, slot = null;
    for (let k = 0; k < 30; k++) {
      const cand = pool[Math.floor(w.rng.next() * pool.length)];
      const s = slots[Math.floor(w.rng.next() * slots.length)];
      if (!used.has(cand + s)) { rad = cand; slot = s; break; }
    }
    if (!rad) continue;
    used.add(rad + slot);
    radCards.push({
      kind: 'radical', rad, slot,
      title: RADICALS[rad].name,
      sub: SLOT_NAME[slot] + ' · ' + RADICALS[rad].tag,
      desc: RADICALS[rad].desc
    });
  }

  const extras = [
    { kind: 'heal', amount: 0.32, title: '回 血', sub: '回复 32% 血', desc: '把这一路撕开的口子先缝上。' },
    { kind: 'ink', max: 14, title: '增 墨', sub: '墨上限 +14，立刻回满', desc: '墨多，能连着放技能。' },
    { kind: 'jade', n: 10, title: '墨 玉', sub: '本局 +10 墨玉', desc: '带出去，到局外买字。' },
    { kind: 'power', pct: 0.07, title: '笔 力', sub: '全部伤害 +7%', desc: '这一笔更沉一点。' }
  ];
  /* 没空格就只给资源 */
  const extraPool = slots.length ? extras : extras.concat([extras[0]]);
  const ex = extraPool[Math.floor(w.rng.next() * extraPool.length)];
  options.push(radCards[0] || ex);
  options.push(radCards[1] || extras[Math.floor(w.rng.next() * extras.length)]);
  options.push(ex);

  /* 打乱顺序，别让「第一张永远是部首」 */
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(w.rng.next() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

export function pickReward(w, index) {
  if (w.state !== 'reward' || !w.reward) return false;
  const opt = w.reward.options[index];
  if (!opt) return false;

  if (opt.kind === 'radical') {
    w.slots[opt.slot] = opt.rad;
    w.radPower[opt.rad] = 1 + Math.max(0, w.stageIndex) * 0.05;
    /* 木：立刻抬墨上限 */
    if (opt.rad === 'mu') {
      w.player.maxInk += RADICALS.mu.maxInk;
      w.player.ink = Math.min(w.player.maxInk, w.player.ink + RADICALS.mu.maxInk);
    }
    pushEvent(w, { type: 'radGet', rad: opt.rad, slot: opt.slot, hex: RADICALS[opt.rad].hex });
  } else if (opt.kind === 'heal') {
    w.player.hp = Math.min(w.player.maxHp, w.player.hp + w.player.maxHp * opt.amount);
    pushEvent(w, { type: 'heal', x: w.player.x, y: w.player.y - 30, amount: w.player.maxHp * opt.amount });
  } else if (opt.kind === 'ink') {
    w.player.maxInk += opt.max;
    w.player.ink = w.player.maxInk;
  } else if (opt.kind === 'jade') {
    w.runJade += opt.n;
  } else if (opt.kind === 'power') {
    w.bonusPower += opt.pct;
  }

  w.reward = null;
  w.state = 'playing';
  w.clearT = 0;
  startWave(w, w.waveIndex + 1);
  return true;
}

/* ---------- 结算 ---------- */
export function finishStage(w, won) {
  w.state = won ? 'won' : 'lost';
  if (!won) return;
  const p = w.player;
  const hpPct = p.hp / p.maxHp;
  const par = w.stage ? w.stage.par : 999;
  const inPar = w.stats.time <= par;
  let rank = 'C';
  if (hpPct >= RANK.sHp && inPar) rank = 'S';
  else if (hpPct >= RANK.aHp) rank = 'A';
  else if (hpPct >= RANK.bHp) rank = 'B';
  w.rank = rank;
  w.rankTitle = RANK_TITLE[rank];

  let jade = RANK.jade[rank] + META.base + w.runJade;
  if (w.endless) jade = w.runJade + Math.floor(w.stats.kills * 0.6) + w.stats.waves * 2;
  w.rewardJade = jade;

  pushEvent(w, { type: 'stageClear', rank });
  pushEvent(w, { type: 'win' });
}
