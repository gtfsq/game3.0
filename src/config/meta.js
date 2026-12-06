/* ============================================================
 * 局外：解锁、墨玉、存档结构
 * ------------------------------------------------------------
 * 角色跟着通关走（不用花钱），字要花墨玉买。
 * 这样「打关 → 攒玉 → 买字 → 回头把旧关打得更漂亮」是个闭环。
 * ============================================================ */

export const SAVE_KEY = 'zigui.remake.save.v1';

export const JOB_UNLOCK = {
  ren: { open: true, txt: '初始' },
  gui: { stage: 1, txt: '破 第 2 关' },
  shou: { stage: 3, txt: '破 第 4 关' }
};

export const ZI_UNLOCK = {
  sword: { cost: 0, txt: '初始' },
  bow: { cost: 40, stage: 0, txt: '破 第 1 关' },
  array: { cost: 60, kills: 40, txt: '累计破敌 40' },
  cannon: { cost: 110, stage: 3, txt: '破 第 4 关' },
  thunder: { cost: 70, stage: 1, job: 'gui', txt: '破 第 2 关' },
  wind: { cost: 70, stage: 2, job: 'gui', txt: '破 第 3 关' },
  hex: { cost: 100, stage: 3, job: 'gui', txt: '破 第 4 关' },
  claw: { cost: 90, stage: 3, job: 'shou', txt: '破 第 4 关' },
  fang: { cost: 100, kills: 150, job: 'shou', txt: '累计破敌 150' },
  horn: { cost: 130, stage: 5, job: 'shou', txt: '破 第 6 关' }
};

/* 成就：不堆数量，每一条都指向一种「打法」 */
export const ACHIEVEMENTS = [
  { key: 'first', name: '落笔', txt: '通过序章' },
  { key: 'clear1', name: '立楷', txt: '破第 1 关' },
  { key: 'clear8', name: '墨尽', txt: '破第 8 关' },
  { key: 'sRank', name: '入神', txt: '任意一关拿到 S' },
  { key: 'fury', name: '狂兽', txt: '用兽进一次狂兽' },
  { key: 'noHit', name: '不染', txt: '一关不挨打' },
  { key: 'resonance', name: '共鸣', txt: '凑齐一次色 × 部首共鸣' },
  { key: 'kill500', name: '墨海', txt: '累计破敌 500' }
];

export const BLANK_SAVE = () => ({
  tutDone: false,
  jade: 0,
  cleared: [],
  best: [],
  rank: [],
  kills: 0,
  runs: 0,
  weapons: ['sword'],
  jobs: ['ren'],
  ach: {},
  bestDepth: 0,
  sfx: true
});
