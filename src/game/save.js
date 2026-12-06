/* ============================================================
 * 存档与进度
 * ------------------------------------------------------------
 * 只存「局外」的东西：墨玉、过了哪几关、评级、解锁、成就。
 * 局内的一切（部首、血量）都不落盘。
 * ============================================================ */
import { SAVE_KEY, JOB_UNLOCK, ZI_UNLOCK, ACHIEVEMENTS, BLANK_SAVE } from '../config/meta.js';
import { STAGES } from '../config/stages.js';
import { JOBS } from '../config/jobs.js';
import { WEAPONS } from '../config/weapons.js';
import { RANK } from '../config/balance.js';

let cache = null;

export function loadSave() {
  if (cache) return cache;
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* 无痕模式 */ }
  let s = BLANK_SAVE();
  if (raw) {
    try {
      const o = JSON.parse(raw);
      s = Object.assign(s, o);
      s.weapons = Array.isArray(o.weapons) ? o.weapons.slice() : ['sword'];
      s.jobs = Array.isArray(o.jobs) ? o.jobs.slice() : ['ren'];
      s.cleared = Array.isArray(o.cleared) ? o.cleared.slice() : [];
      s.best = Array.isArray(o.best) ? o.best.slice() : [];
      s.rank = Array.isArray(o.rank) ? o.rank.slice() : [];
      s.ach = o.ach && typeof o.ach === 'object' ? o.ach : {};
    } catch (e) { s = BLANK_SAVE(); }
  }
  /* 进度自动补：破关开角色 */
  if (s.cleared[1] && !s.jobs.includes('gui')) s.jobs.push('gui');
  if (s.cleared[3] && !s.jobs.includes('shou')) s.jobs.push('shou');
  if (!s.weapons.includes('sword')) s.weapons.push('sword');
  if (!s.jobs.includes('ren')) s.jobs.push('ren');
  cache = s;
  return s;
}

export function writeSave(s) {
  cache = s;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* 满了就算了 */ }
}

export function resetSave() {
  cache = BLANK_SAVE();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  return cache;
}

/* ---------- 开没开 ---------- */
export function stageOpen(save, idx) {
  if (idx <= 0) return true;
  if (idx === -2) return save.cleared.length > 0;   // 无尽：先破一关
  return !!save.cleared[idx - 1];
}

export function jobOpen(save, key) {
  const u = JOB_UNLOCK[key];
  if (!u || u.open) return true;
  return !!save.cleared[u.stage];
}

export function jobReqText(key) {
  const u = JOB_UNLOCK[key];
  if (!u || u.open) return '';
  return u.txt;
}

/* 字：条件 + 墨玉。返回「还差什么」 */
export function weaponReq(save, key) {
  const u = ZI_UNLOCK[key];
  if (!u) return { ok: true, txt: '' };
  if (u.job && !jobOpen(save, u.job)) {
    return { ok: false, txt: '要先开「' + JOBS[u.job].name + '」' };
  }
  if (u.stage !== undefined && !save.cleared[u.stage]) return { ok: false, txt: u.txt };
  if (u.kills && save.kills < u.kills) return { ok: false, txt: u.txt + '（' + save.kills + '/' + u.kills + '）' };
  return { ok: true, txt: '' };
}

export function weaponOpen(save, key) {
  return save.weapons.includes(key);
}

export function buyWeapon(key) {
  const s = loadSave();
  const u = ZI_UNLOCK[key] || { cost: 0 };
  if (s.weapons.includes(key)) return { ok: false, reason: '已经有了' };
  const r = weaponReq(s, key);
  if (!r.ok) return { ok: false, reason: r.txt };
  if (s.jade < u.cost) return { ok: false, reason: '墨玉不够，还差 ' + (u.cost - s.jade) };
  s.jade -= u.cost;
  s.weapons.push(key);
  writeSave(s);
  return { ok: true, reason: '' };
}

/* ---------- 通关记录 ---------- */
export function recordWin(w) {
  const s = loadSave();
  const idx = w.stageIndex;
  const st = STAGES[idx];
  const first = !s.cleared[idx];
  let jade = w.rewardJade || 0;
  if (first && st) jade += 30;

  s.jade += jade;
  s.runs = (s.runs || 0) + 1;
  s.kills = (s.kills || 0) + w.stats.kills;

  /* 教学关不占 0–7 的序号，单独记一笔（数组的 -1 键存不进 JSON） */
  if (idx === -1) s.tutDone = true;
  if (st) {
    s.cleared[idx] = true;
    const hpPct = Math.round((w.player.hp / w.player.maxHp) * 100);
    if (s.best[idx] === undefined || hpPct > (s.best[idx] || 0)) s.best[idx] = hpPct;
    const oldRank = s.rank[idx] || 'C';
    const order = { S: 4, A: 3, B: 2, C: 1 };
    if ((order[w.rank] || 0) > (order[oldRank] || 0)) s.rank[idx] = w.rank;
  }

  if (w.endless) {
    s.bestDepth = Math.max(s.bestDepth || 0, w.waveIndex + 1);
  }

  if (w.rank === 'S') unlockAch(s, 'sRank');
  if (idx === -1) unlockAch(s, 'first');
  if (idx === 0) unlockAch(s, 'clear1');
  if (idx === 7) unlockAch(s, 'clear8');
  if (w.stats.rampages > 0) unlockAch(s, 'fury');
  if (w.stats.taken === 0) unlockAch(s, 'noHit');
  if (Object.values(w.slots).some(Boolean)) unlockAch(s, 'resonance');
  if (s.kills >= 500) unlockAch(s, 'kill500');

  /* 角色随进度开 */
  if (s.cleared[1] && !s.jobs.includes('gui')) s.jobs.push('gui');
  if (s.cleared[3] && !s.jobs.includes('shou')) s.jobs.push('shou');

  writeSave(s);
  return { jade, first };
}

export function unlockAch(s, key) {
  if (!s.ach[key]) s.ach[key] = Date.now();
}

export function achList() {
  const s = loadSave();
  return ACHIEVEMENTS.map((a) => ({ ...a, got: !!s.ach[a.key] }));
}

/* 没走完：给一点辛苦墨玉，按破敌数算，不至于白打 */
export function recordLoss(w) {
  const s = loadSave();
  const jade = Math.floor(w.stats.kills * 0.7) + Math.floor((w.waveIndex + 1) * 1.5);
  s.jade += jade;
  s.runs = (s.runs || 0) + 1;
  s.kills = (s.kills || 0) + w.stats.kills;
  if (w.endless) s.bestDepth = Math.max(s.bestDepth || 0, w.waveIndex + 1);
  unlockAch(s, 'first');
  writeSave(s);
  return jade;
}

/* ---------- 大厅一句话 ---------- */
export function progressLine() {
  const s = loadSave();
  const done = s.cleared.filter(Boolean).length;
  const next = STAGES.findIndex((q, i) => !s.cleared[i]);
  return {
    done,
    total: STAGES.length,
    next: next >= 0 ? STAGES[next] : null,
    jade: s.jade,
    bestRank: s.rank.filter(Boolean).sort((a, b) => (RANK_ORDER[a] || 0) - (RANK_ORDER[b] || 0)).pop()
  };
}
const RANK_ORDER = { C: 1, B: 2, A: 3, S: 4 };

/* 当前这套牌组叫什么 */
export function buildName(colorKey, weaponKey) {
  return (BUILD_NAME_MAP[colorKey] || {})[weaponKey] || '';
}
const BUILD_NAME_MAP = {
  zhu: { sword: '朱·一笔封喉', bow: '朱·穿针', array: '朱·朱印阵', cannon: '朱·轰心', thunder: '朱·雷针', wind: '朱·裂风', hex: '朱·咒钉', claw: '朱·裂帛爪', fang: '朱·噬痕', horn: '朱·贯角' },
  qing: { sword: '青·沉锋', bow: '青·湿箭', array: '青·泥沼阵', cannon: '青·墨炮', thunder: '青·雷沼', wind: '青·滞风', hex: '青·瘟疫沼', claw: '青·缠爪', fang: '青·噬沼', horn: '青·钝角' },
  huang: { sword: '黄·爆锋', bow: '黄·燃箭', array: '黄·火阵', cannon: '黄·燎原', thunder: '黄·怒雷', wind: '黄·爆风', hex: '黄·焚咒', claw: '黄·爆爪', fang: '黄·撕咬爆燃', horn: '黄·撞火' },
  mo: { sword: '墨·坠锋', bow: '墨·沉箭', array: '墨·碑阵', cannon: '墨·陨炮', thunder: '墨·闷雷', wind: '墨·压风', hex: '墨·墨咒', claw: '墨·砸爪', fang: '墨·坠咬', horn: '墨·崩山' }
};

export { WEAPONS };
