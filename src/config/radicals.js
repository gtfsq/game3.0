/* ============================================================
 * 六部首 + 四格 + 24 对共鸣
 * ------------------------------------------------------------
 * 部首 = 局内长出来的词条，最多装 3–4 个（看职业）。
 * 装在哪一格决定「什么时候生效」，装哪一个决定「生效什么」。
 * 每一格都配了一句人话，玩家不用记「介质 / 余韵」这种黑话。
 * ============================================================ */

export const RADICALS = {
  huo: {
    key: 'huo', name: '火', tag: '炎', hex: '#b0472f',
    desc: '留火。踩上去持续灼烧。',
    power: 1.0,
    burn: { dps: 9, dur: 3.0 },
    note: '持续伤害'
  },
  shui: {
    key: 'shui', name: '氵', tag: '流', hex: '#3d6f86',
    desc: '留水洼。区域里的坏字变慢，水洼还会朝他们爬。',
    power: 1.0,
    slow: { mul: 0.42, r: 52, life: 2.6, crawl: 0.35 },
    note: '减速控场'
  },
  jin: {
    key: 'jin', name: '金', tag: '锋', hex: '#6f6a61',
    desc: '笔锋更利：伤害 +15%，多穿 1 个。',
    power: 1.0,
    dmg: 0.15, pierce: 1,
    note: '直接增伤'
  },
  mu: {
    key: 'mu', name: '木', tag: '生', hex: '#5c7048',
    desc: '木主生：命中回墨翻倍，墨上限 +18。',
    power: 1.0,
    inkMul: 2.0, maxInk: 18,
    note: '资源循环'
  },
  shi: {
    key: 'shi', name: '石', tag: '重', hex: '#4a463f',
    desc: '砸得重：命中把人顶开，并僵直一下。',
    power: 1.0,
    knock: 64, stun: 0.26,
    note: '打断与击退'
  },
  san: {
    key: 'san', name: '彡', tag: '影', hex: '#8c877c',
    desc: '多一道残影：出手时额外补一条镜像轨迹。',
    power: 1.0,
    mirror: 0.55, delay: 0.08,
    note: '多一段伤害'
  }
};

export const RAD_ORDER = ['huo', 'shui', 'jin', 'mu', 'shi', 'san'];

/* 槽位：位置决定时机 */
export const SLOTS = ['top', 'left', 'right', 'bottom'];
export const SLOT_NAME = { top: '上', left: '左', right: '右', bottom: '下' };
export const SLOT_HINT = {
  top: '起手 · 出手先炸',
  left: '沿路 · 一路留印',
  right: '收尾 · 到头补爆',
  bottom: '余韵 · 落点留墨'
};
export const SLOT_DESC = {
  top: '出手那一瞬间，以自己为中心炸开一圈。装石把贴脸的顶开；装氵套一层护体；装火在脚下点火；装木直接回一口墨。',
  left: '字沿着轨迹走的时候，一路撒下部首印：火印烧、水印拖、木印回墨、金印加穿透、石印顶开、彡印多一道残影。',
  right: '一笔走到头，在终点再补一下：石击退并晕、木回墨、彡再横扫一道、火把终点点着、氵留一摊。',
  bottom: '这一笔收了之后，落点留一团墨地：踩进去持续掉血；火更久、氵更慢、木回墨。'
};

/* 每关偏好的部首：器重金木、鬼重水火、兽重石金火 */
export const STAGE_RAD = [
  ['jin', 'mu', 'san'], ['jin', 'mu', 'san'],
  ['huo', 'shui', 'san'], ['huo', 'shui', 'jin'],
  ['shi', 'jin', 'huo'], ['shi', 'jin', 'huo'],
  ['jin', 'huo', 'shi'], ['huo', 'shi', 'san']
];

/* 字 × 部首 适配：合 1.14 / 平 1.00 / 滞 0.84。不是强弱表，是「讲不讲得通」 */
export const FIT_NAME = { he: '相合', ok: '相平', no: '相滞' };

/* ============================================================
 * 共鸣：色 × 部首 = 一条新规则（4 × 6 = 24 对）
 * fx 由 sim/combat.js 统一执行：
 *   burn 点燃 / slow 拖慢 / ink 回墨 / heal 回血 / mirror 补刀
 *   knock 击退+晕 / stun 钉住 / trail 留渍 / firetrail 留火
 * ============================================================ */
export const RESONANCE = [
  /* 朱 · 锐：钉、燃、滞、回墨 */
  { se: 'zhu', rad: 'jin', name: '锋', fx: 'stun', txt: '朱 × 金　刃口咬住，钉在原地' },
  { se: 'zhu', rad: 'huo', name: '灼锋', fx: 'burn', txt: '朱 × 火　锋上带火，命中即燃' },
  { se: 'zhu', rad: 'shui', name: '墨锋', fx: 'slow', txt: '朱 × 氵　锋沾了墨，命中拖慢' },
  { se: 'zhu', rad: 'mu', name: '生锋', fx: 'ink', txt: '朱 × 木　锋走回头，命中补墨' },
  { se: 'zhu', rad: 'shi', name: '碎锋', fx: 'knock', txt: '朱 × 石　锋砸进地，把人顶开' },
  { se: 'zhu', rad: 'san', name: '影锋', fx: 'mirror', txt: '朱 × 彡　锋化残影，多补一刀' },
  /* 青 · 滞：陷、蒸、沉、生 */
  { se: 'qing', rad: 'shui', name: '沼', fx: 'trail', txt: '青 × 氵　墨渍更宽，把人陷住' },
  { se: 'qing', rad: 'huo', name: '蒸沼', fx: 'burn', txt: '青 × 火　火入墨沼，蒸出一片热雾' },
  { se: 'qing', rad: 'jin', name: '沉锋', fx: 'slow', txt: '青 × 金　锋沉如水，命中拖慢' },
  { se: 'qing', rad: 'mu', name: '浮萍', fx: 'heal', txt: '青 × 木　水生木，打中缓缓回血' },
  { se: 'qing', rad: 'shi', name: '砚', fx: 'knock', txt: '青 × 石　砚台压顶，击退砸晕' },
  { se: 'qing', rad: 'san', name: '涟', fx: 'mirror', txt: '青 × 彡　水纹散开，余劲波及旁人' },
  /* 黄 · 爆：燃、炸、沸、崩 */
  { se: 'huang', rad: 'huo', name: '燎', fx: 'firetrail', txt: '黄 × 火　每个爆点都留一团火' },
  { se: 'huang', rad: 'jin', name: '爆锋', fx: 'burn', txt: '黄 × 金　锋尖炸开，命中点燃' },
  { se: 'huang', rad: 'shui', name: '沸', fx: 'slow', txt: '黄 × 氵　沸水四溅，命中拖慢' },
  { se: 'huang', rad: 'mu', name: '燃薪', fx: 'ink', txt: '黄 × 木　爆后生薪，回墨更快' },
  { se: 'huang', rad: 'shi', name: '崩', fx: 'knock', txt: '黄 × 石　爆带碎石，击退更远' },
  { se: 'huang', rad: 'san', name: '星火', fx: 'mirror', txt: '黄 × 彡　火星四散，余劲波及旁人' },
  /* 墨 · 重：砸、焦、洇、刻 */
  { se: 'mo', rad: 'shi', name: '坠', fx: 'stun', txt: '墨 × 石　砸倒在地，晕得更久' },
  { se: 'mo', rad: 'huo', name: '焦墨', fx: 'burn', txt: '墨 × 火　焦墨入纸，命中点燃' },
  { se: 'mo', rad: 'shui', name: '洇', fx: 'slow', txt: '墨 × 氵　墨洇开去，命中拖慢' },
  { se: 'mo', rad: 'jin', name: '刻', fx: 'stun', txt: '墨 × 金　金石刻字，钉在原地' },
  { se: 'mo', rad: 'mu', name: '墨泉', fx: 'ink', txt: '墨 × 木　木涌墨泉，回墨更快' },
  { se: 'mo', rad: 'san', name: '残墨', fx: 'mirror', txt: '墨 × 彡　残墨留形，多补一刀' }
];

/* 共鸣命中时的强度（乘在部首强度上） */
export const RESO_FX = {
  burn: { dps: 12, dur: 2.6 },
  slow: { mul: 0.45, dur: 2.2 },
  ink: 5,
  heal: 1.6,
  mirror: { mul: 0.45, gap: 0.45 },
  knock: { dist: 46, stun: 0.3 },
  stun: { dur: 0.55 },
  trail: { r: 56, life: 2.6, slow: 0.5 },
  firetrail: { r: 44, life: 2.2, dps: 8 }
};

/* 成套构筑的名字：色 × 字。只是身份标识，不改数值 */
export const BUILD_NAME = {
  zhu: {
    sword: '朱·一笔封喉', bow: '朱·穿针', array: '朱·朱印阵', cannon: '朱·轰心',
    thunder: '朱·雷针', wind: '朱·裂风', hex: '朱·咒钉',
    claw: '朱·裂帛爪', fang: '朱·噬痕', horn: '朱·贯角'
  },
  qing: {
    sword: '青·沉锋', bow: '青·湿箭', array: '青·泥沼阵', cannon: '青·墨炮',
    thunder: '青·雷沼', wind: '青·滞风', hex: '青·瘟疫沼',
    claw: '青·缠爪', fang: '青·噬沼', horn: '青·钝角'
  },
  huang: {
    sword: '黄·爆锋', bow: '黄·燃箭', array: '黄·火阵', cannon: '黄·燎原',
    thunder: '黄·怒雷', wind: '黄·爆风', hex: '黄·焚咒',
    claw: '黄·爆爪', fang: '黄·撕咬爆燃', horn: '黄·撞火'
  },
  mo: {
    sword: '墨·坠锋', bow: '墨·沉箭', array: '墨·碑阵', cannon: '墨·陨炮',
    thunder: '墨·闷雷', wind: '墨·压风', hex: '墨·墨咒',
    claw: '墨·砸爪', fang: '墨·坠咬', horn: '墨·崩山'
  }
};
