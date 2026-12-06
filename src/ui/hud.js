/* ============================================================
 * HUD：血、墨、四格、波次、兽性、连击、按钮冷却
 * ------------------------------------------------------------
 * 只写 DOM，不碰画布。每帧更新，但只有值变了才动节点，
 * 免得手机上每秒几百次重排。
 * ============================================================ */
import { RADICALS, SLOT_NAME, SLOTS } from '../config/radicals.js';
import { STYLE_INFO, STYLES } from '../sim/shapes.js';
import { CHARGE, FURY, INK } from '../config/balance.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = {
      root: $('hud'),
      hpFill: $('hpFill'),
      hpNum: $('hpNum'),
      inkNum: $('inkNum'),
      inkFill: $('inkFill'),
      inkBar: $('inkFill').parentElement,
      slots: $('slotRow'),
      stage: $('stageLabel'),
      dots: $('waveDots'),
      bossBar: $('bossBar'),
      bossName: $('bossName'),
      bossFill: $('bossFill'),
      furyWrap: $('furyWrap'),
      furyFill: $('furyFill'),
      furyLabel: $('furyLabel'),
      combo: $('comboBox'),
      comboNum: $('comboNum'),
      hint: $('hint'),
      cd1: $('cd1'),
      cd2: $('cd2'),
      cdUlt: $('cdUlt'),
      cdAtk: $('cdAtk'),
      ring: $('chargeRing'),
      btnAttack: $('btnAttack'),
      btnStyle: $('btnStyle'),
      joyKnob: $('joyKnob')
    };
    this.last = {};
    this.slotSig = '';
    this.hintT = 0;
    this.dotsBuilt = 0;
  }

  show() { this.el.root.classList.remove('hidden'); }
  hide() { this.el.root.classList.add('hidden'); }

  setWorld(w) {
    this.w = w;
    this.el.stage.textContent = w.endless
      ? '无 尽 · 第 ' + (w.waveIndex + 1) + ' 层'
      : (w.stage && w.stage.no ? '第 ' + w.stage.no + ' 关 · ' + w.stage.title.replace(/\s/g, '') : '序 · 执 笔');
    this.buildDots(w);
    this.slotSig = '';
    this.el.dots.classList.toggle('hidden', false);
    this.el.furyWrap.classList.toggle('hidden', !w.job.fury);
    this.el.btnStyle.querySelector('small').textContent = STYLE_INFO[w.style] ? STYLE_INFO[w.style].name : '式';
    this.last = {};
  }

  buildDots(w) {
    const el = this.el.dots;
    el.innerHTML = '';
    const total = w.endless ? 6 : w.waveTotal;
    for (let i = 0; i < total; i++) el.appendChild(document.createElement('i'));
    this.dotsBuilt = total;
  }

  setStyleLabel(w) {
    const small = this.el.btnStyle.querySelector('small');
    if (small) small.textContent = STYLE_INFO[w.style] ? STYLE_INFO[w.style].name : '式';
  }

  update(w) {
    const p = w.player;
    this.set('hp', p.hp);
    this.el.hpFill.style.transform = `scaleX(${Math.max(0, Math.min(1, p.hp / p.maxHp))})`;
    this.el.hpNum.textContent = Math.ceil(Math.max(0, p.hp));

    this.el.inkFill.style.transform = `scaleX(${Math.max(0, Math.min(1, p.ink / p.maxInk))})`;
    this.el.inkNum.textContent = Math.round(p.ink);
    const low = p.ink < INK.low;
    if (this.last.low !== low) { this.el.inkBar.classList.toggle('low', low); this.last.low = low; }

    /* 四格 */
    const sig = SLOTS.map((s) => w.slots[s] || '-').join(',');
    if (sig !== this.slotSig) {
      this.slotSig = sig;
      this.el.slots.innerHTML = '';
      for (const s of SLOTS) {
        const rad = w.slots[s];
        const d = document.createElement('div');
        d.className = 'slot' + (rad ? ' filled' : '');
        if (rad) {
          d.style.setProperty('--sc', RADICALS[rad].hex);
          d.innerHTML = `<span class="sg">${RADICALS[rad].name}</span><span class="sp">${SLOT_NAME[s]}</span>`;
          d.title = RADICALS[rad].desc;
        } else {
          d.innerHTML = `<span class="sg">·</span><span class="sp">${SLOT_NAME[s]}</span>`;
          d.title = '这一格还空着';
        }
        this.el.slots.appendChild(d);
      }
      const lastFilled = this.el.slots.querySelectorAll('.slot.filled');
      if (lastFilled.length) lastFilled[lastFilled.length - 1].classList.add('pop');
    }

    /* 波次 */
    if (this.dotsBuilt) {
      const cur = w.waveIndex;
      const total = this.dotsBuilt;
      for (let i = 0; i < total; i++) {
        const d = this.el.dots.children[i];
        if (!d) continue;
        const on = w.endless ? i <= Math.min(cur, total - 1) : i <= cur;
        const isCur = w.endless ? i === total - 1 : i === cur;
        if (d.classList.contains('cur') !== isCur) d.classList.toggle('cur', isCur);
        if (d.classList.contains('on') !== on) d.classList.toggle('on', on);
      }
    }

    /* 关底血条 */
    const boss = w.enemies.find((e) => e.boss && !e.dead);
    if (boss) {
      this.el.bossBar.classList.remove('hidden');
      this.el.bossName.textContent = boss.name;
      this.el.bossFill.style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`;
    } else {
      this.el.bossBar.classList.add('hidden');
    }

    /* 兽性 */
    if (w.job.fury) {
      const fill = p.rampage > 0 ? p.rampage / FURY.rampageMax : p.fury / FURY.max;
      this.el.furyFill.style.transform = `scaleX(${Math.max(0, Math.min(1, fill))})`;
      const ramp = p.rampage > 0;
      if (this.last.ramp !== ramp) {
        this.el.furyWrap.classList.toggle('on', ramp);
        this.el.furyLabel.textContent = ramp ? '狂兽' : '兽性';
        this.last.ramp = ramp;
      }
    }

    /* 连击 */
    const showCombo = p.combo >= 3;
    if (this.last.combo !== showCombo) {
      this.el.combo.classList.toggle('on', showCombo);
      this.last.combo = showCombo;
    }
    if (showCombo) this.el.comboNum.textContent = p.combo;

    /* 冷却 */
    this.cd(this.el.cd1, p.cd1, w.weapon.s1.cd);
    this.cd(this.el.cd2, p.cd2, w.weapon.s2.cd);
    this.cd(this.el.cdUlt, p.ultCd, w.job.ult.cd);
    this.cd(this.el.cdAtk, p.atkCd, w.weapon.cd);

    /* 蓄力圈 */
    if (p.charging) {
      const k = Math.min(1, p.charge / CHARGE.t2);
      this.el.ring.style.opacity = 1;
      this.el.ring.style.background =
        `conic-gradient(rgba(173,58,44,.92) ${k * 360}deg, rgba(25,23,19,.10) 0)`;
      this.el.btnAttack.classList.toggle('charging', k >= CHARGE.t1 / CHARGE.t2);
    } else {
      this.el.ring.style.opacity = 0;
      this.el.btnAttack.classList.remove('charging');
    }

    /* 提示淡出 */
    if (this.hintT > 0) {
      this.hintT -= 1 / 60;
      if (this.hintT <= 0) this.el.hint.classList.remove('on');
    }
  }

  cd(el, remain, total) {
    if (!el || !total) return;
    const k = Math.max(0, Math.min(1, remain / total));
    if (Math.abs((this.last[el.id] || 0) - k) < 0.02) return;
    this.last[el.id] = k;
    el.style.setProperty('--p', (k * 360).toFixed(0) + 'deg');
  }

  set(key, value) {
    if (this.last[key] === value) return;
    this.last[key] = value;
  }

  hint(text, secs = 2.6) {
    this.el.hint.textContent = text;
    this.el.hint.classList.add('on');
    this.hintT = secs;
  }

  reset() {
    this.el.hint.classList.remove('on');
    this.el.combo.classList.remove('on');
    this.el.ring.style.opacity = 0;
    this.hintT = 0;
  }
}
