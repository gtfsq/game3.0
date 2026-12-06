/* ============================================================
 * 十段路（教学 + 八关 + 无尽）
 * ------------------------------------------------------------
 * hpMul / dmgMul / spdMul 是这一关的台阶：只乘在「基础值」上，
 * 关内再按波次小幅递增（ENEMY.waveHp）。
 * par 是 S 评级的时间线（秒）：跑进 par 且血 >70% 才是 S。
 * palette 给 backdrop 用：同一套画面，八种天色。
 *
 * 每关 4–6 波，每波 5–10 只。前两关教「一字一用」，
 * 中间两关把群怪和碑压上来，五六关换兽，七八关混编收束。
 * ============================================================ */

export const STAGES = [
  {
    no: 1, key: 'kai', title: '立 楷', type: '试笔', job: 'ren',
    hpMul: 1.00, dmgMul: 1.00, spdMul: 1.00, par: 62,
    tip: '一条直线，一道剑气。先把线画到人身上。',
    palette: { sky: ['#f1e9d7', '#e4d8bf'], far: '#d3c8b2', mid: '#a89e87', near: '#6d6759', accent: '#b0342a', mist: '#f7f2e5', moon: false },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'zu'],
      ['zu', 'zu', 'zu', 'zu', 'que', 'que'],
      ['zu', 'zu', 'que', 'que', 'que', 'jia'],
      ['zu', 'zu', 'zu', 'que', 'que', 'jia', 'jia'],
      ['zu', 'zu', 'zu', 'que', 'que', 'jia', 'jia', 'gu']
    ]
  },
  {
    no: 2, key: 'kai2', title: '立 楷 · 疾', type: '征伐', job: 'ren',
    hpMul: 1.16, dmgMul: 1.06, spdMul: 1.02, par: 75,
    tip: '箭过留痕。多射几箭，地上就是一张网。',
    palette: { sky: ['#ece7da', '#dcd4c2'], far: '#c6c4b6', mid: '#9aa08f', near: '#5f6659', accent: '#35655f', mist: '#f4f2e7', moon: false },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'zu', 'que', 'que'],
      ['zu', 'zu', 'zu', 'zu', 'que', 'que', 'que', 'gu'],
      ['zu', 'zu', 'zu', 'jia', 'jia', 'que', 'que', 'que'],
      ['zu', 'zu', 'jia', 'jia', 'gu', 'gu', 'que', 'que', 'que'],
      ['zu', 'zu', 'jia', 'jia', 'jia', 'gu', 'gu', 'que', 'que', 'que']
    ]
  },
  {
    no: 3, key: 'zhuan', title: '走 篆', type: '试笔', job: 'gui',
    hpMul: 1.34, dmgMul: 1.12, spdMul: 1.05, par: 90,
    tip: '不飞也不动。在线上放下几个点，每一点各炸一圈。',
    palette: { sky: ['#eee4cf', '#deceb1'], far: '#d2bf9f', mid: '#a68e6c', near: '#6b5743', accent: '#a87c33', mist: '#f6eedc', moon: true },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'zu', 'que', 'que', 'que'],
      ['zu', 'zu', 'zu', 'zu', 'gu', 'gu', 'que', 'que'],
      ['jia', 'jia', 'gu', 'gu', 'gu', 'que', 'que'],
      ['zu', 'zu', 'zu', 'jia', 'jia', 'gu', 'gu', 'yao'],
      ['jia', 'jia', 'jia', 'gu', 'gu', 'gu', 'yao', 'que', 'que']
    ]
  },
  {
    no: 4, key: 'zhuan2', title: '走 篆 · 蚀', type: '守碑', job: 'gui',
    hpMul: 1.54, dmgMul: 1.18, spdMul: 1.08, par: 85,
    bossHp: 850, bossAt: 3,
    tip: '碑不会动，但它刻下的笔画会伤人。别站在墨线上。',
    palette: { sky: ['#e6e5db', '#d2d4c6'], far: '#b8bcaa', mid: '#88907c', near: '#4f574b', accent: '#6a5a86', mist: '#eef0e4', moon: true },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'zu', 'gu', 'gu'],
      ['jia', 'jia', 'jia', 'que', 'que', 'que'],
      ['gu', 'gu', 'gu', 'yao', 'yao', 'zu', 'zu'],
      ['bei', 'zu', 'zu', 'zu', 'que', 'que']
    ]
  },
  {
    no: 5, key: 'jiagu', title: '刻 骨 · 裂', type: '试笔', job: 'shou',
    hpMul: 1.74, dmgMul: 1.24, spdMul: 1.10, par: 80,
    tip: '兽不是飞出去的，是撞进去的。贴上去，近身才攒兽性。',
    palette: { sky: ['#f0e8d5', '#e2d3b7'], far: '#d8c4a2', mid: '#a98f6b', near: '#6a543d', accent: '#8a5a2b', mist: '#f8f0dd', moon: false },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'zu', 'jia', 'jia'],
      ['jia', 'jia', 'jia', 'que', 'que', 'shi'],
      ['jia', 'jia', 'jia', 'shi', 'shi', 'gu'],
      ['jia', 'jia', 'shi', 'shi', 'que', 'que', 'que'],
      ['jia', 'jia', 'jia', 'shi', 'shi', 'gu', 'gu', 'yao']
    ]
  },
  {
    no: 6, key: 'jiagu2', title: '刻 骨 · 崩', type: '守碑', job: 'shou',
    hpMul: 1.94, dmgMul: 1.30, spdMul: 1.12, par: 75,
    bossHp: 1300, bossAt: 4,
    tip: '石推不动，影追不上。先挑一个解决，别被两边夹住。',
    palette: { sky: ['#ece1cc', '#d9c4a5'], far: '#c9ab86', mid: '#9a7a58', near: '#5b4430', accent: '#b0472f', mist: '#f5e9d3', moon: false },
    waves: [
      ['ying', 'ying', 'ying', 'ying', 'ying', 'que', 'que'],
      ['jia', 'jia', 'jia', 'shi', 'shi', 'ying', 'ying'],
      ['ying', 'ying', 'ying', 'ying', 'gu', 'gu', 'jia', 'jia'],
      ['jia', 'jia', 'shi', 'shi', 'ying', 'ying', 'ying', 'que'],
      ['bei', 'ying', 'ying', 'que', 'que']
    ]
  },
  {
    no: 7, key: 'heliu', title: '合 流', type: '混战', job: 'ren',
    hpMul: 1.95, dmgMul: 1.38, spdMul: 1.15, par: 110,
    tip: '什么都有。哪一把字先上，你自己定。',
    palette: { sky: ['#e9e9e1', '#d5d8c9'], far: '#bcc1af', mid: '#8b9482', near: '#4e564c', accent: '#4e8b84', mist: '#f0f1e6', moon: true },
    waves: [
      ['zu', 'zu', 'zu', 'zu', 'que', 'que', 'que', 'gu', 'gu'],
      ['jia', 'jia', 'jia', 'shi', 'shi', 'yao'],
      ['ying', 'ying', 'ying', 'ying', 'que', 'que', 'que', 'shi'],
      ['jia', 'jia', 'jia', 'gu', 'gu', 'gu', 'shi', 'shi', 'yao'],
      ['ying', 'ying', 'ying', 'ying', 'jia', 'jia', 'gu', 'gu']
    ]
  },
  {
    no: 8, key: 'mojin', title: '墨 尽', type: '终局', job: 'shou',
    hpMul: 2.34, dmgMul: 1.52, spdMul: 1.18, par: 125,
    bossHp: 2000, bossAt: 4,
    tip: '两座碑，一前一后。它们刻字的时候，你只有一次机会。',
    palette: { sky: ['#e8e2d4', '#cfc2ab'], far: '#b3a58d', mid: '#7b6f5c', near: '#3b352c', accent: '#8c3329', mist: '#f2ead8', moon: true },
    waves: [
      ['jia', 'jia', 'jia', 'shi', 'shi', 'gu', 'gu'],
      ['ying', 'ying', 'ying', 'ying', 'ying', 'que', 'que', 'que'],
      ['shi', 'shi', 'shi', 'yao', 'yao', 'jia', 'jia', 'gu', 'gu'],
      ['ying', 'ying', 'ying', 'ying', 'jia', 'jia', 'jia', 'gu', 'gu'],
      ['bei', 'jia', 'jia', 'shi'],
      ['bei', 'ying', 'ying', 'ying', 'que', 'que']
    ]
  }
];

/* 教学关：不占关卡序号，独立一座「序」。 */
export const TUTORIAL = {
  no: 0, key: 'tut', title: '序 · 执 笔', type: '教学', job: 'ren',
  hpMul: 1.0, dmgMul: 0.6, spdMul: 1.0, par: 999,
  tip: '走、打、蓄、式、大——五件事学会，后面就都能打了。',
  palette: { sky: ['#f3ecdb', '#e7dcc5'], far: '#d6cbb5', mid: '#aca18a', near: '#6f6858', accent: '#b0342a', mist: '#f9f4e7', moon: false },
  waves: [
    ['zhuang'],
    ['zu', 'zu', 'que']
  ]
};

export const STAGE_COUNT = STAGES.length;

/* 无尽：一层一层往上叠，每 3 层一座碑 */
export const ENDLESS = {
  hpBase: 2.4, hpStep: 0.42, dmgStep: 0.06, spdStep: 0.02,
  bossEvery: 3,
  par: 999
};

/* 通关奖励 / 第一名评价用的称号 */
export const RANK_TITLE = {
  S: '入 神', A: '精 妙', B: '通 顺', C: '能 看'
};
