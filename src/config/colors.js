/* ============================================================
 * 四色 = 四种「写字的力道」
 * ------------------------------------------------------------
 * 色不只是加数值：每味色在命中时有一条自己的规则，
 * 再和部首凑成 24 对「共鸣」（见 radicals.js）。
 * ============================================================ */

export const COLORS = {
  zhu: {
    key: 'zhu', name: '朱', tag: '锐', hex: '#b0342a', soft: '#e2b6ae',
    dmgMul: 1.18, widthMul: 0.62, speedMul: 1.35,
    pierce: 2,
    desc: '朱砂开路：笔锋更细更快，穿 2 个、伤害 +18%。',
    special: 'seal',
    specialDesc: '对同一个目标每第 3 次命中盖一枚朱印：×1.6 伤害并炸一小圈。',
    tip: '适合点杀最硬的那只'
  },
  qing: {
    key: 'qing', name: '青', tag: '滞', hex: '#35655f', soft: '#a9c9c3',
    dmgMul: 0.94, widthMul: 1.18, speedMul: 0.98,
    desc: '青痕满地：笔锋更宽，命中处留一摊渍，踩上去慢 55%。',
    special: 'puddle',
    specialDesc: '每次命中在脚下留一摊墨渍（半径 46，2.4 秒）。',
    tip: '适合控场、拉长战线'
  },
  huang: {
    key: 'huang', name: '黄', tag: '爆', hex: '#a87c33', soft: '#dcc497',
    dmgMul: 1.06, widthMul: 1.42, speedMul: 0.92,
    desc: '黄泥点火：笔锋最宽，每第 4 次命中在落点炸开一圈。',
    special: 'burst',
    specialDesc: '每 4 次命中 → 半径 62 的爆点（不耗墨）。',
    tip: '适合人多、堆在一起打'
  },
  mo: {
    key: 'mo', name: '墨', tag: '重', hex: '#2b2926', soft: '#8c877c',
    dmgMul: 1.14, widthMul: 1.62, speedMul: 0.80,
    desc: '浓墨压顶：笔锋最厚最慢，伤害 +14%，每下都往后退。',
    special: 'stagger',
    specialDesc: '命中叠一层「僵」；叠满 4 层把人钉住 0.7 秒。',
    tip: '适合硬碰硬、打断起手'
  }
};

export const COLOR_ORDER = ['zhu', 'qing', 'huang', 'mo'];
