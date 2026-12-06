/* ============================================================
 * 敌人 = 写坏的字
 * ------------------------------------------------------------
 * 名字是「病名」，glyph 是要画在身上的那个残字。
 * 每种的攻击表同时给「预告图形」和「判定」用，同一份数据，
 * 所以预告画的圈和真正打到的圈永远一致（不许骗人）。
 *
 * 基础值按第 1 关计；关卡与波次的缩放见 stages.js。
 * ============================================================ */

export const ENEMIES = {
  zu: {
    key: 'zu', name: '缺笔', glyph: '卒', tag: '少一画', hex: '#3b3833',
    hp: 84, spd: 78, r: 20, dmg: 8, knock: 1.0, xp: 1,
    atk: { kind: 'swing', range: 78, arc: 1.1, windup: 0.52, cd: 1.55, recover: 0.36 },
    ai: 'chaser',
    desc: '最普通的坏字。走上来挥一撇，慢，但一群围上来也疼。'
  },
  jia: {
    key: 'jia', name: '叠笔', glyph: '甲', tag: '堆成一团', hex: '#35332f',
    hp: 172, spd: 50, r: 27, dmg: 12, knock: 0.35, xp: 2,
    atk: { kind: 'swing', range: 90, arc: 1.25, windup: 0.78, cd: 2.15, recover: 0.5 },
    ai: 'chaser',
    desc: '笔画叠在一起，又厚又慢。推不动，绕开比硬凿划算。'
  },
  que: {
    key: 'que', name: '飞白', glyph: '雀', tag: '丝丝断笔', hex: '#6b665f',
    hp: 52, spd: 138, r: 16, dmg: 7, knock: 1.5, xp: 1,
    atk: { kind: 'thrust', range: 210, arc: 0.2, windup: 0.44, cd: 2.0, recover: 0.4 },
    ai: 'dasher',
    desc: '轻得只剩丝丝断笔，一闪就到跟前，但一碰就散。'
  },
  gu: {
    key: 'gu', name: '破音', glyph: '鼓', tag: '裂成两半', hex: '#5a5044',
    hp: 74, spd: 64, r: 21, dmg: 8, knock: 1.0, xp: 2,
    atk: { kind: 'shoot', range: 420, arc: 0, windup: 0.82, cd: 2.35, recover: 0.45, speed: 330, r: 11 },
    ai: 'shooter',
    desc: '裂成两半的字，隔远朝你丢裂片。别站它正面。'
  },
  yao: {
    key: 'yao', name: '补笔', glyph: '药', tag: '给同伴补画', hex: '#5c7048',
    hp: 48, spd: 72, r: 18, dmg: 0, knock: 1.3, xp: 2,
    atk: { kind: 'heal', range: 190, arc: 0, windup: 1.0, cd: 3.0, recover: 0.5, healPct: 0.14 },
    ai: 'healer',
    desc: '不伤人，只会给旁边的坏字补笔画。先解决它，不然白打。'
  },
  shi: {
    key: 'shi', name: '碑砚', glyph: '石', tag: '刻进石头', hex: '#4a463f',
    hp: 286, spd: 38, r: 31, dmg: 15, knock: 0.08, xp: 3,
    atk: { kind: 'swing', range: 100, arc: 1.35, windup: 0.95, cd: 2.75, recover: 0.55 },
    ai: 'chaser',
    desc: '刻进石头的字，极厚极慢，推都推不动。用破甲或绕后。'
  },
  ying: {
    key: 'ying', name: '重影', glyph: '影', tag: '拖着虚影', hex: '#4b4f45',
    hp: 38, spd: 172, r: 15, dmg: 9, knock: 1.7, xp: 2,
    atk: { kind: 'thrust', range: 235, arc: 0.16, windup: 0.36, cd: 1.7, recover: 0.34 },
    ai: 'dasher',
    desc: '最薄最快，一碰就散。别被它拖住节奏。'
  },

  /* 教学用的木桩：不会动、不会打，也打不死。只用来试笔 */
  zhuang: {
    key: 'zhuang', name: '桩', glyph: '桩', tag: '木桩', hex: '#6d6759',
    hp: 100000, spd: 0, r: 24, dmg: 0, knock: 0.1, xp: 0,
    atk: { kind: 'none', range: 0, arc: 0, windup: 1, cd: 9, recover: 1 },
    ai: 'dummy',
    desc: '教学用的木桩。打不还手。'
  },

  /* 关底 · 碑：会刻字的碑。不是血包，是三段机制 */
  bei: {
    key: 'bei', name: '碑', glyph: '碑', tag: '刻字成伤', hex: '#2b2926',
    hp: 1600, spd: 34, r: 44, dmg: 16, knock: 0, xp: 10, boss: true,
    atk: { kind: 'boss', range: 0, arc: 0, windup: 1.0, cd: 1.2, recover: 0.7 },
    ai: 'boss',
    desc: '一座会刻字的碑。碾、刻、召三式轮着来，血越少刻得越快。'
  }
};

export const ENEMY_ORDER = ['zu', 'jia', 'que', 'gu', 'yao', 'shi', 'ying'];

/* 碑的三套招式。预告与判定共用同一组参数。 */
export const BOSS_PATTERNS = {
  slam: { kind: 'slam', windup: 0.95, count: 3, radius: 74, gap: 0.26, dmgMul: 1.0, name: '碾' },
  carve: { kind: 'carve', windup: 1.15, lines: 3, length: 940, width: 64, dmgMul: 1.15, name: '刻' },
  summon: { kind: 'summon', windup: 1.30, n: 3, types: ['zu', 'que'], dmgMul: 0, name: '召' }
};

/* 敌人之间不会完全重叠：给一点分离推力 */
export const SEPARATION = { force: 26, max: 0.6 };
