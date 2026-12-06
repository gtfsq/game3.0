/* ============================================================
 * 大厅：选关、选书体、选字、选色
 * ------------------------------------------------------------
 * 一屏里把「打什么 / 用谁 / 用什么字 / 哪一味色」都摆出来，
 * 少翻页，多看见。所有解释都在右边那块「当前构筑」里。
 * ============================================================ */
import { STAGES, TUTORIAL } from '../config/stages.js';
import { JOBS, JOB_ORDER } from '../config/jobs.js';
import { WEAPONS, WEAPON_ORDER } from '../config/weapons.js';
import { COLORS, COLOR_ORDER } from '../config/colors.js';
import { RADICALS, RAD_ORDER, RESONANCE, SLOTS, SLOT_HINT, SLOT_NAME, FIT_NAME } from '../config/radicals.js';
import { ZI_UNLOCK, JOB_UNLOCK } from '../config/meta.js';
import {
  loadSave, stageOpen, jobOpen, weaponOpen, weaponReq, buyWeapon,
  buildName, achList, progressLine
} from '../game/save.js';

const LS_KEY = 'zigui.lobby.v1';

export class Lobby {
  constructor(opts) {
    this.onStart = opts.onStart;
    this.onHelp = opts.onHelp || (() => {});
    this.audio = opts.audio || { play() {} };
    this.root = document.getElementById('lobby');
    this.el = {
      stageList: document.getElementById('stageList'),
      jobList: document.getElementById('jobList'),
      weaponList: document.getElementById('weaponList'),
      colorList: document.getElementById('colorList'),
      buildInfo: document.getElementById('buildInfo'),
      start: document.getElementById('btnStart'),
      jade: document.getElementById('jadeCount'),
      stageHint: document.getElementById('stageHint'),
      foot: document.getElementById('footHint'),
      sfx: document.getElementById('btnSfx')
    };
    this.sel = this.loadSel();
    this.pending = null;
    this.recordsEl = null;
    this.bindStatic();
  }

  loadSel() {
    const s = loadSave();
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { /* ignore */ }
    const stage = Number.isInteger(saved.stage) ? saved.stage : 0;
    const jobKey = JOBS[saved.job] ? saved.job : 'ren';
    const weaponKey = WEAPONS[saved.weapon] ? saved.weapon : 'sword';
    const colorKey = COLORS[saved.color] ? saved.color : 'zhu';
    return {
      stage: stageOpen(s, stage) ? stage : 0,
      job: jobOpen(s, jobKey) ? jobKey : 'ren',
      weapon: weaponOpen(s, weaponKey) ? weaponKey : 'sword',
      color: colorKey,
      endless: !!saved.endless
    };
  }

  saveSel() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(this.sel)); } catch (e) { /* ignore */ }
  }

  bindStatic() {
    this.el.start.addEventListener('click', () => {
      if (this.pending) return;
      this.audio.play('uiConfirm');
      this.onStart(this.runConfig());
    });
    const sfxBtn = this.el.sfx;
    if (sfxBtn) {
      sfxBtn.addEventListener('click', () => {
        const s = loadSave();
        s.sfx = !s.sfx;
        try { localStorage.setItem('zigui.remake.save.v1', JSON.stringify(s)); } catch (e) { /* ignore */ }
        if (this.onSfxToggle) this.onSfxToggle(s.sfx);
        this.paintSfx(s.sfx);
      });
    }
    const helpBtn = document.getElementById('btnHelp');
    if (helpBtn) helpBtn.addEventListener('click', () => { this.audio.play('uiTap'); this.onHelp(); });
    const recBtn = document.getElementById('btnRecords');
    if (recBtn) recBtn.addEventListener('click', () => { this.audio.play('uiTap'); this.showRecords(); });
  }

  paintSfx(on) {
    if (!this.el.sfx) return;
    this.el.sfx.textContent = on ? '音 效 · 开' : '音 效 · 关';
    this.el.sfx.classList.toggle('off', !on);
  }

  show() {
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() { this.root.classList.add('hidden'); }

  runConfig() {
    const s = this.sel;
    return {
      stageIndex: s.stage,
      endless: s.stage === -2,
      jobKey: s.job,
      weaponKey: s.weapon,
      colorKey: s.color
    };
  }

  /* ============================================================
   * 渲染
   * ============================================================ */
  render() {
    const save = loadSave();
    this.el.jade.textContent = save.jade;
    this.paintSfx(save.sfx !== false);
    this.renderStages(save);
    this.renderJobs(save);
    this.renderWeapons(save);
    this.renderSkills();
    this.renderRadicals();
    this.renderColors();
    this.renderBuild(save);
    this.el.start.disabled = false;
    this.el.start.innerHTML = this.sel.stage === -2
      ? '入 局 · 无 尽<small>ENDLESS</small>'
      : (this.sel.stage === -1 ? '入 局 · 教 学<small>TUTORIAL</small>' : '入 局<small>ENTER</small>');
  }

  renderStages(save) {
    const list = this.el.stageList;
    list.innerHTML = '';
    const mk = (opts) => {
      const b = document.createElement('button');
      b.className = 'stage-item' + (opts.on ? ' on' : '') + (opts.locked ? ' locked' : '');
      b.innerHTML = `
        <span class="no">${opts.no}<small>${opts.small || ''}</small></span>
        <span>
          <span class="tt">${opts.title}</span>
          <span class="mt">${opts.meta}</span>
        </span>
        <span class="rk ${opts.rank ? '' : 'none'}">${opts.rank || '未破'}</span>`;
      b.addEventListener('click', opts.onClick);
      list.appendChild(b);
    };

    mk({
      no: '序', small: '教学', title: '执 笔',
      meta: '两波 · 学会走打蓄式大',
      rank: save.tutDone ? '过' : null,
      on: this.sel.stage === -1 && !this.sel.endless,
      onClick: () => {
        this.audio.play('uiTap');
        this.sel.stage = -1; this.sel.endless = false; this.saveSel(); this.render();
      }
    });

    STAGES.forEach((st, i) => {
      const open = stageOpen(save, i);
      const rank = save.cleared[i] ? (save.rank[i] || 'C') : null;
      mk({
        no: String(st.no).padStart(2, '0'),
        small: st.type,
        title: st.title,
        meta: `${st.type} · ${st.waves.length} 波 · ${JOBS[st.job].name}${JOBS[st.job].script}`,
        rank,
        on: this.sel.stage === i && !this.sel.endless,
        locked: !open,
        onClick: () => {
          if (!open) {
            this.audio.play('noInk');
            this.el.stageHint.textContent = `第 ${st.no} 关要先破第 ${st.no - 1} 关。`;
            return;
          }
          this.audio.play('uiTap');
          this.sel.stage = i; this.sel.endless = false; this.saveSel(); this.render();
        }
      });
    });

    const p = progressLine();
    mk({
      no: '无', small: '无尽', title: '无 尽',
      meta: p.done ? `最深 ${save.bestDepth || 0} 层 · 一直打到死` : '先破一关再来',
      rank: save.bestDepth ? save.bestDepth + '层' : null,
      on: this.sel.stage === -2,
      locked: p.done === 0,
      onClick: () => {
        if (!p.done) { this.audio.play('noInk'); return; }
        this.audio.play('uiTap');
        this.sel.stage = -2; this.sel.endless = true; this.saveSel(); this.render();
      }
    });

    const st = this.sel.stage === -1 ? TUTORIAL : (STAGES[this.sel.stage] || null);
    this.el.stageHint.textContent = this.sel.stage === -2
      ? '无尽没有底：每清一层挑一笔，越深怪越硬。'
      : (st ? st.tip : '一关一段路。破了前一关，才开下一关。');
  }

  renderJobs(save) {
    const list = this.el.jobList;
    list.innerHTML = '';
    for (const key of JOB_ORDER) {
      const j = JOBS[key];
      const open = jobOpen(save, key);
      const b = document.createElement('button');
      b.className = 'job-card' + (this.sel.job === key ? ' on' : '') + (open ? '' : ' locked');
      b.innerHTML = `
        <div class="glyph">${j.glyph}</div>
        <div class="nm">${j.name}<i>${j.script}</i></div>
        <div class="tag">${open ? j.tag : JOB_UNLOCK[key].txt}</div>`;
      b.title = j.desc;
      b.addEventListener('click', () => {
        if (!open) {
          this.audio.play('noInk');
          this.flash(`「${j.name}」要${JOB_UNLOCK[key].txt}`);
          return;
        }
        this.audio.play('uiTap');
        this.sel.job = key;
        const pool = WEAPON_ORDER[key].filter((k) => weaponOpen(save, k));
        if (!pool.includes(this.sel.weapon)) this.sel.weapon = pool[0] || WEAPON_ORDER[key][0];
        this.pending = null;
        this.saveSel();
        this.render();
      });
      list.appendChild(b);
    }
  }

  renderWeapons(save) {
    const list = this.el.weaponList;
    list.innerHTML = '';
    const keys = WEAPON_ORDER[this.sel.job];
    for (const key of keys) {
      const wp = WEAPONS[key];
      const owned = weaponOpen(save, key);
      const req = weaponReq(save, key);
      const cost = (ZI_UNLOCK[key] || {}).cost || 0;
      const b = document.createElement('button');
      b.className = 'weapon-card' + (owned && this.sel.weapon === key ? ' on' : '') + (owned ? '' : ' locked');
      b.style.setProperty('--wc', wp.hex);
      let foot;
      if (owned) foot = this.sel.weapon === key ? '<b>本 局 在 用</b><span>点到即换</span>' : '<span>已 解</span><span>点一下选</span>';
      else if (!req.ok) foot = `<span>${req.txt}</span><span>${cost} 玉</span>`;
      else if (save.jade >= cost) foot = `<b>可 解 锁</b><span>${cost} 玉</span>`;
      else foot = `<span>玉不够</span><span>${cost} 玉</span>`;
      b.innerHTML = `
        <div class="wg">${wp.name}<i>${wp.radical}</i></div>
        <div class="wt">${wp.tag}</div>
        <div class="wfoot">${foot}</div>`;
      b.title = wp.desc;
      b.addEventListener('click', () => {
        if (owned) {
          this.audio.play('uiTap');
          this.sel.weapon = key;
          this.pending = null;
          this.saveSel();
          this.render();
          return;
        }
        if (!req.ok) { this.audio.play('noInk'); this.flash(`「${wp.name}」还差：${req.txt}`); return; }
        if (save.jade < cost) { this.audio.play('noInk'); this.flash(`墨玉不够，还差 ${cost - save.jade}`); return; }
        this.audio.play('uiTap');
        this.pending = key;
        this.renderBuild(save);
      });
      list.appendChild(b);
    }
  }

  /* 当前这把字：两招各干什么，被动是什么 */
  renderSkills() {
    const el = document.getElementById('skillRow');
    if (!el) return;
    const wp = WEAPONS[this.sel.weapon];
    const j = JOBS[this.sel.job];
    el.innerHTML = `
      <div class="skill-card"><div class="sn">${wp.s1.name}<i>技一 · ${wp.s1.cost} 墨</i></div><div class="sd">${wp.s1.note}</div></div>
      <div class="skill-card"><div class="sn">${wp.s2.name}<i>技二 · ${wp.s2.cost} 墨</i></div><div class="sd">${wp.s2.note}</div></div>
      <div class="skill-card"><div class="sn">${j.passive}<i>本能 · 自动</i></div><div class="sd">${j.passiveDesc}</div></div>`;
  }

  /* 六个部首：当前色能凑出共鸣的那几个标红 */
  renderRadicals() {
    const el = document.getElementById('radRow');
    if (!el) return;
    const resoMap = new Map(RESONANCE.filter((r) => r.se === this.sel.color).map((r) => [r.rad, r.name]));
    el.innerHTML = RAD_ORDER.map((k) => {
      const R = RADICALS[k];
      const on = resoMap.get(k);
      return `<div class="rad-chip${on ? ' reso' : ''}" style="--rc:${R.hex}" title="${R.desc}">
        <span class="rg">${R.name}</span><span class="rt">${on ? '→ ' + on : R.note}</span></div>`;
    }).join('');
  }

  renderColors() {
    const list = this.el.colorList;
    list.innerHTML = '';
    for (const key of COLOR_ORDER) {
      const c = COLORS[key];
      const b = document.createElement('button');
      b.className = 'color-card' + (this.sel.color === key ? ' on' : '');
      b.style.setProperty('--cc', c.hex);
      b.innerHTML = `<span class="sw"></span><span class="cn">${c.name}</span><span class="ct">${c.tag}</span>`;
      b.title = c.desc;
      b.addEventListener('click', () => {
        this.audio.play('uiTap');
        this.sel.color = key;
        this.saveSel();
        this.render();
      });
      list.appendChild(b);
    }
  }

  renderBuild(save) {
    const el = this.el.buildInfo;
    const j = JOBS[this.sel.job];
    const wp = WEAPONS[this.sel.weapon];
    const c = COLORS[this.sel.color];
    const cost = (ZI_UNLOCK[this.sel.weapon] || {}).cost || 0;
    const name = buildName(this.sel.color, this.sel.weapon);

    const reso = RESONANCE.filter((r) => r.se === this.sel.color);
    const resoLine = reso.map((r) => `${RADICALS[r.rad].name}→<b class="reso">${r.name}</b>`).join('　');

    let buy = '';
    if (this.pending) {
      const pw = WEAPONS[this.pending];
      const pcost = (ZI_UNLOCK[this.pending] || {}).cost || 0;
      buy = `<div style="margin-top:8px;border-top:1px solid var(--line-soft);padding-top:8px">
        <b>解锁「${pw.name}」</b> 需 <b class="reso">${pcost} 墨玉</b>（剩 ${save.jade - pcost}）
        <div style="display:flex;gap:6px;margin-top:6px">
          <button class="btn" style="padding:5px 12px;font-size:11px" data-buy="yes">确 认</button>
          <button class="btn ghost" style="padding:5px 12px;font-size:11px" data-buy="no">再 想 想</button>
        </div></div>`;
    }

    el.innerHTML = `
      ${name ? `<div class="build-name">${name}</div>` : ''}
      <div><span class="k">书体</span> <b>${j.name} · ${j.script}</b>　${j.tag}</div>
      <div class="k">${j.rule}</div>
      <div style="margin-top:5px"><span class="k">字</span> <b>${wp.name}</b>　${wp.radical}　${wp.tag}</div>
      <div><span class="k">伤</span> ${wp.dmg}　<span class="k">每下</span> ${wp.cd}s　<span class="k">墨</span> ${wp.ink || '免'}</div>
      <div><span class="k">技一</span> ${wp.s1.name}　<span class="k">技二</span> ${wp.s2.name}</div>
      <div style="margin-top:6px"><span class="k">色</span> <b style="color:${c.hex}">${c.name} · ${c.tag}</b></div>
      <div>${c.desc}</div>
      <div class="k" style="margin-top:5px">共鸣　${resoLine}</div>
      <div class="k">四格　${SLOTS.map((s) => SLOT_NAME[s] + '=' + SLOT_HINT[s].split('·')[0]).join('　')}</div>
      ${buy}`;
    if (this.pending) {
      el.querySelector('[data-buy="yes"]').addEventListener('click', () => {
        const key = this.pending;
        const r = buyWeapon(key);
        if (!r.ok) { this.audio.play('noInk'); this.flash('解不了：' + r.reason); this.pending = null; this.render(); return; }
        this.audio.play('reward');
        this.pending = null;
        this.sel.weapon = key;
        this.saveSel();
        this.render();
        this.flash(`已解锁「${WEAPONS[key].name}」`);
      });
      el.querySelector('[data-buy="no"]').addEventListener('click', () => {
        this.audio.play('uiBack');
        this.pending = null;
        this.renderBuild(save);
      });
    }
    void cost;
  }

  flash(text) {
    this.el.foot.innerHTML = `<b style="color:var(--seal)">${text}</b>`;
    clearTimeout(this._flashT);
    this._flashT = setTimeout(() => this.renderFoot(), 2600);
  }

  renderFoot() {
    this.el.foot.innerHTML = '点卡片选关、选人、选字。<span class="keys">WASD 走 · 鼠标瞄准 · 左键攻击 · K/L 技能 · U 必杀 · Esc 暂停</span>';
  }

  /* ---------------- 战绩 ---------------- */
  showRecords() {
    if (this.recordsEl) this.recordsEl.remove();
    const save = loadSave();
    const rankOf = (i) => save.rank[i] || '—';
    const rows = STAGES.map((st, i) => `
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--line-soft);padding:5px 0;font-size:11.5px">
        <span>第 ${st.no} 关 · ${st.title}</span>
        <span>${save.cleared[i] ? `<b>${rankOf(i)}</b> · 残血 ${save.best[i] ?? '—'}%` : '<span class="k">未破</span>'}</span>
      </div>`).join('');
    const achs = achList().map((a) => `
      <span style="display:inline-block;margin:3px 8px 3px 0;font-size:10.5px;color:${a.got ? 'var(--ink)' : 'var(--ink-4)'}">
        ${a.got ? '◆' : '◇'} ${a.name}<span class="k"> ${a.txt}</span></span>`).join('');

    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.style.zIndex = 45;
    ov.innerHTML = `
      <div class="sheet" style="width:min(680px,100%)">
        <h2>战 绩</h2>
        <div class="sub">墨玉 ${save.jade}　破关 ${save.cleared.filter(Boolean).length}/${STAGES.length}　累计破敌 ${save.kills}</div>
        <div style="margin-top:14px">${rows}</div>
        <div class="sub" style="margin-top:14px;text-align:left">成 就</div>
        <div style="margin-top:6px;line-height:1.7">${achs}</div>
        <div class="result-actions"><button class="btn solid" data-close="1">合 上</button></div>
      </div>`;
    document.body.appendChild(ov);
    this.recordsEl = ov;
    const close = () => { ov.remove(); this.recordsEl = null; };
    ov.querySelector('[data-close]').addEventListener('click', () => { this.audio.play('uiTap'); close(); });
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  }
}
