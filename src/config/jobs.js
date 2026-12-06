/* ============================================================
 * 三书体 = 三个职业
 * ------------------------------------------------------------
 * 人（楷）＝ 器：靠「器」把字写出去，射程与精度最好，最稳。
 * 鬼（篆）＝ 象：不亲自出手，沿轨迹「布点」，4 格部首、效果强两成。
 * 兽（甲骨）＝ 体：不用墨、不用远，贴上去用身体撕；兽性是它的第二条命。
 * ============================================================ */

export const JOBS = {
  ren: {
    key: 'ren',
    name: '人',
    script: '楷',
    glyph: '人',
    hex: '#b0342a',
    /* 身体与资源 */
    hp: 118,
    slots: 3,
    /* 人最稳：挨打少掉一成二 */
    damageTaken: 0.88,
    radMul: 1.0,
    speedMul: 1.0,
    inkMul: 1.0,
    /* 兽性系统只为「兽」开放 */
    fury: false,
    tag: '最稳 · 好上手',
    desc: '字写得最正的人。血厚、皮实、射程最远，三个字槽随时能换。',
    rule: '血 118 · 挨打 −12% · 3 格部首',
    passive: '盖印',
    passiveDesc: '部首附在身侧，每 2.8 秒朝最近的坏字盖一枚方印，落点炸开一圈。不必你出手也会自己打。',
    instinct: { gap: 2.8, dmg: 18, radius: 54, kind: 'seal' },
    ult: {
      key: 'wanjian', name: '万剑归宗', cost: 58, cd: 17,
      desc: '万剑先收成一线，再向四周齐射。全屏清场，对近身目标额外一次斩击。',
      dmg: 46, count: 14
    }
  },

  gui: {
    key: 'gui',
    name: '鬼',
    script: '篆',
    glyph: '鬼',
    hex: '#35655f',
    hp: 100,
    slots: 4,
    radMul: 1.15,
    speedMul: 1.04,
    inkMul: 1.12,
    fury: false,
    /* 一直掉血：拿更多格子换的 */
    drain: 0.3,
    killHeal: 0.03,
    tag: '脆 · 但很强',
    desc: '写得最险的鬼。血最少、还一直掉，换来 4 格部首、效果强一成半，杀一个回一点血。',
    rule: '血 100 · 4 格部首 · 杀敌回 3% 血',
    passive: '游魂',
    passiveDesc: '部首化成两缕游魂，每 2.4 秒分头飘向两只坏字，各自落一点。',
    instinct: { gap: 2.4, dmg: 13, radius: 50, kind: 'soul' },
    ult: {
      key: 'baiyue', name: '百鬼夜行', cost: 58, cd: 16,
      desc: '放出一群游魂，各自追着最近的坏字炸开；炸过的位置留下一口墨井。',
      dmg: 40, count: 10, radius: 72
    }
  },

  shou: {
    key: 'shou',
    name: '兽',
    script: '甲骨',
    glyph: '兽',
    hex: '#8a5a2b',
    hp: 118,
    slots: 3,
    radMul: 1.30,
    speedMul: 1.06,
    inkMul: 1.0,
    /* 兽 · 兽性：重做的核心，见 config/balance.js 的 FURY */
    fury: true,
    /* 部首钉死在身上：这一局拿了就换不掉，逼你认下这一套 */
    radLock: true,
    /* 甲骨是刻出来的，普攻不耗墨 */
    freeBasic: true,
    tag: '越打越勇 · 贴身缠斗',
    desc: '写得最野的兽。血最多、普攻不耗墨，但没有一寸远程。近身会攒「兽性」，攒满变狂兽。',
    rule: '血 118 · 普攻免墨 · 近身攒兽性 · 3 格部首强三成',
    passive: '骨刺',
    passiveDesc: '部首像骨刺钉在身上，身边 120 内有坏字就自动扑咬一口；狂兽时咬得更快。',
    instinct: { gap: 1.7, dmg: 15, radius: 120, kind: 'bone' },
    ult: {
      key: 'shouwang', name: '兽王扑', cost: 58, cd: 16,
      desc: '一声兽吼扑出去：沿途撕开、落点震开一圈，并直接进入狂兽。',
      dmg: 78, radius: 168, dash: 210
    }
  }
};

export const JOB_ORDER = ['ren', 'gui', 'shou'];
