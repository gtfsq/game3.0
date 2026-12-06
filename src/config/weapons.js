/* ============================================================
 * 十把字 = 十种打法
 * ------------------------------------------------------------
 * mode 决定「怎么打」，由 sim/attacks.js 解释：
 *   boomerang 一去一回   arrow 射出去留痕   field 布场   shell 抛砸
 *   bolt 沿轨迹落雷      gust 推开           hex 挂咒     claw 叠痕
 *   bite 噬咬回血        ram 顶飞
 * 数值基线：dmg 是「一下」的伤害，cd 是两下之间的间隔，ink 是每下耗墨。
 * 兽的三把字 普攻 ink = 0（甲骨是刻的，不蘸墨）；技能仍然耗墨。
 * ============================================================ */

export const WEAPONS = {
  /* ---------------- 人 · 器 ---------------- */
  sword: {
    key: 'sword', name: '剑', job: 'ren', radical: '刂', hex: '#b0342a',
    mode: 'boomerang',
    tag: '一去一回，回程更疼',
    desc: '甩一道剑气出去，再顺原路削回来。回程伤害 ×1.6，穿 3 个。贴身来回拉最赚。',
    dmg: 20, cd: 0.40, ink: 7, reach: 300, width: 56,
    speed: 940, backSpeed: 1120, backMul: 1.6, pierce: 3,
    body: '中',
    fit: { jin: 'he', san: 'he', shi: 'ok', huo: 'ok', mu: 'no', shui: 'no' },
    s1: { name: '剑式', act: 'waveSlash', cost: 12, cd: 3.0, dmg: 30, note: '一道宽剑气，推着走' },
    s2: { name: '回锋', act: 'ringSlash', cost: 24, cd: 7.0, dmg: 36, note: '两圈回旋剑，近身清场' }
  },
  bow: {
    key: 'bow', name: '弓', job: 'ren', radical: '弓', hex: '#35655f',
    mode: 'arrow',
    tag: '射得远，箭痕割人',
    desc: '箭快、射得远，落点留一道箭痕，踩上去持续掉血。多射几箭，地上就织成一张网。',
    dmg: 22, cd: 0.34, ink: 6, reach: 640, width: 20,
    speed: 1180, pierce: 2,
    /* 箭痕：落地后持续 2.4 秒，每 0.5 秒割一次 */
    trail: { life: 2.4, tick: 0.5, dmg: 9, r: 36, len: 74 },
    body: '轻',
    fit: { jin: 'he', mu: 'he', huo: 'ok', san: 'ok', shi: 'no', shui: 'no' },
    s1: { name: '连珠', act: 'volley', cost: 13, cd: 3.4, dmg: 14, count: 3, note: '一次三箭，扇形铺开' },
    s2: { name: '织网', act: 'arrowRain', cost: 26, cd: 8.0, dmg: 12, count: 7, note: '一片箭雨，落点全是痕' }
  },
  array: {
    key: 'array', name: '阵', job: 'ren', radical: '阝', hex: '#6a5a86',
    mode: 'field',
    tag: '画个圈，圈内受制',
    desc: '在准星处布一座阵，圈里的坏字被往中间拽、持续掉血。四种式就是四种阵形。',
    dmg: 24, cd: 0.95, ink: 15, reach: 340, width: 100,
    field: { r: 106, life: 3.6, tick: 0.35, dmg: 14, pull: 60, slow: 0.72 },
    body: '薄',
    fit: { shi: 'he', shui: 'he', mu: 'ok', san: 'ok', huo: 'no', jin: 'no' },
    s1: { name: '立界', act: 'zone', cost: 15, cd: 3.8, dmg: 12, note: '落点立一座持续伤阵' },
    s2: { name: '三才', act: 'zoneBig', cost: 28, cd: 9.0, dmg: 16, note: '三座阵叠成一片' }
  },
  cannon: {
    key: 'cannon', name: '炮', job: 'ren', radical: '火', hex: '#a87c33',
    mode: 'shell',
    tag: '砸落点，炸一大片',
    desc: '往落点砸一颗炮弹，炸开一大圈。慢、费墨，但范围最大，人越多越赚。',
    dmg: 68, cd: 1.35, ink: 17, reach: 420, width: 30,
    shell: { r: 112, flight: 0.72, arc: 150 },
    body: '中',
    fit: { huo: 'he', shi: 'he', jin: 'ok', san: 'no', mu: 'no', shui: 'no' },
    s1: { name: '直射', act: 'shellFast', cost: 15, cd: 3.6, dmg: 40, note: '一条直线弹道，快' },
    s2: { name: '连环炮', act: 'shellTriple', cost: 30, cd: 8.5, dmg: 30, count: 3, note: '三连落点，弹幕覆盖' }
  },

  /* ---------------- 鬼 · 象 ---------------- */
  thunder: {
    key: 'thunder', name: '雷', job: 'gui', radical: '雨', hex: '#b8902f',
    mode: 'bolt',
    tag: '沿轨迹逐点落雷',
    desc: '自己不飞出去。你指的方向上逐点落雷，把一条线炸成一片。',
    dmg: 24, cd: 0.95, ink: 14, reach: 380, width: 58,
    bolt: { count: 3, gap: 50, r: 64, delay: 0.07 },
    body: '薄',
    fit: { shui: 'he', jin: 'he', shi: 'ok', san: 'ok', huo: 'no', mu: 'no' },
    s1: { name: '落雷', act: 'strikeLine', cost: 13, cd: 3.4, dmg: 24, count: 5, note: '一条长线逐点落雷' },
    s2: { name: '雷狱', act: 'thunderRing', cost: 28, cd: 8.5, dmg: 26, count: 8, note: '一圈雷钉，护体清场' }
  },
  wind: {
    key: 'wind', name: '风', job: 'gui', radical: '风', hex: '#4e8b84',
    mode: 'gust',
    tag: '伤不重，主要是推',
    desc: '沿轨迹刮出一道风廊，把路上的坏字推开、打断起手。给自己腾地方用。',
    dmg: 20, cd: 0.52, ink: 8, reach: 310, width: 130,
    gust: { knock: 210, slow: 0.85, stun: 0.08 },
    body: '轻',
    fit: { san: 'he', mu: 'he', shui: 'ok', huo: 'no', jin: 'no', shi: 'no' },
    s1: { name: '推风', act: 'gustWide', cost: 11, cd: 3.2, dmg: 14, note: '一道更宽的风廊' },
    s2: { name: '风眼', act: 'vortex', cost: 24, cd: 8.0, dmg: 10, note: '风眼卷住四周，持续拉拽' }
  },
  hex: {
    key: 'hex', name: '咒', job: 'gui', radical: '口', hex: '#7a4b8c',
    mode: 'hex',
    tag: '挂上就传染',
    desc: '不靠打，靠挂。中咒的坏字一直掉血，死时炸开、把咒传给旁边的人。越多越赚。',
    dmg: 16, cd: 0.65, ink: 10, reach: 250, width: 120,
    hexFx: { dps: 12, dur: 5.0, spread: 120, burst: 22 },
    body: '薄',
    fit: { san: 'he', huo: 'ok', shui: 'ok', mu: 'ok', jin: 'no', shi: 'no' },
    s1: { name: '咒缚', act: 'hexLine', cost: 13, cd: 3.4, dmg: 8, note: '一条咒线，挂一排' },
    s2: { name: '百鬼', act: 'hexField', cost: 26, cd: 8.0, dmg: 10, note: '一片咒印，全场感染' }
  },

  /* ---------------- 兽 · 体 ---------------- */
  claw: {
    key: 'claw', name: '爪', job: 'shou', radical: '爪', hex: '#8a4a3a',
    mode: 'claw',
    tag: '划痕叠印，满三道裂帛',
    desc: '原地挥爪，在身前留三道爪痕。同一只坏字叠满三道痕就「裂帛」——爆开并额外掉血。想打爆发，就贴着它反复抓。',
    dmg: 13, cd: 0.30, ink: 0, reach: 150, width: 96,
    claw: { arc: 1.15, stacks: 3, burst: 32, bleed: 6, bleedT: 3.0 },
    body: '厚',
    fit: { jin: 'he', san: 'he', shi: 'ok', huo: 'ok', mu: 'no', shui: 'no' },
    s1: { name: '扑爪', act: 'pounce', cost: 10, cd: 3.2, dmg: 30, note: '向前扑一段，是兽唯一的位移' },
    s2: { name: '裂帛', act: 'rend', cost: 24, cd: 8.0, dmg: 26, count: 4, note: '原地四连爪，纯输出' }
  },
  fang: {
    key: 'fang', name: '牙', job: 'shou', radical: '牙', hex: '#6d7b46',
    mode: 'bite',
    tag: '咬一口，回一口血',
    desc: '扑上去咬穿身前，命中就回血；血越少回得越多。是兽撑住不死的看家本领。',
    dmg: 29, cd: 0.55, ink: 0, reach: 158, width: 84,
    bite: { arc: 0.8, lifesteal: 0.04, lowHpBonus: 1.8 },
    body: '中',
    fit: { shi: 'he', huo: 'he', jin: 'ok', san: 'no', mu: 'no', shui: 'no' },
    s1: { name: '噬咬', act: 'biteBig', cost: 10, cd: 3.0, dmg: 44, heal: 0.16, note: '狠咬一口，回一大口血' },
    s2: { name: '钩魂', act: 'hook', cost: 26, cd: 8.0, dmg: 30, note: '把前方坏字拽到面前，再咬' }
  },
  horn: {
    key: 'horn', name: '角', job: 'shou', radical: '角', hex: '#4a5a6b',
    mode: 'ram',
    tag: '顶过去，撞飞撞晕一片',
    desc: '低头一顶，把身前的坏字整片撞飞、撞晕。落点稳，开团和突围都好用。',
    dmg: 36, cd: 0.85, ink: 5, reach: 168, width: 110,
    ram: { arc: 0.9, knock: 160, stun: 0.38 },
    body: '厚',
    fit: { shi: 'he', jin: 'ok', mu: 'ok', huo: 'ok', shui: 'no', san: 'no' },
    s1: { name: '顶撞', act: 'shock', cost: 12, cd: 3.4, dmg: 42, note: '一记闷顶，击退更远' },
    s2: { name: '崩山', act: 'gather', cost: 26, cd: 9.0, dmg: 22, note: '把四周坏字吸到身前并眩晕' }
  }
};

export const WEAPON_ORDER = {
  ren: ['sword', 'bow', 'array', 'cannon'],
  gui: ['thunder', 'wind', 'hex'],
  shou: ['claw', 'fang', 'horn']
};
