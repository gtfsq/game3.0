/* ============================================================
 * 主程序
 * ------------------------------------------------------------
 * 把「大厅 / 战斗 / 奖励 / 结算」四条线接起来。
 * 世界只认 intent，画面只读 world，两边不互相伸手。
 * ============================================================ */
import { createWorld, step } from './sim/world.js';
import { enterRampage } from './sim/combat.js';
import { pickReward, openReward, finishStage, startWave } from './sim/waves.js';
import { STAGES, TUTORIAL } from './config/stages.js';
import { JOBS } from './config/jobs.js';
import { WEAPONS } from './config/weapons.js';
import { COLORS } from './config/colors.js';
import { RADICALS, SLOT_NAME, SLOT_HINT } from './config/radicals.js';
import { Renderer } from './render/renderer.js';
import { Fx } from './render/fx.js';
import { Hud } from './ui/hud.js';
import { Lobby } from './ui/lobby.js';
import { Input } from './io/input.js';
import { Sfx } from './io/audio.js';
import { loadSave, recordWin, recordLoss } from './game/save.js';

const $ = (id) => document.getElementById(id);
const VW = 1280;
const VH = 720;

/* ---------------- 纸纹：一层很淡的噪点，铺在 body 上 ---------------- */
function makePaperTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 320;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 320, 320);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 320, y = Math.random() * 320;
    const a = Math.random() * Math.PI;
    const len = 2 + Math.random() * 10;
    g.globalAlpha = 0.05 + Math.random() * 0.10;
    g.strokeStyle = Math.random() < 0.65 ? '#6b5f47' : '#fffaf0';
    g.lineWidth = 0.5 + Math.random() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  document.documentElement.style.setProperty('--paper-tex', `url(${c.toDataURL()})`);
}

/* ---------------- 布局：16:9 塞进屏幕 ---------------- */
const wrap = $('stageWrap');
const canvas = $('stage');

function layoutStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let w = vw;
  let h = (vw * 9) / 16;
  if (h > vh) { h = vh; w = (vh * 16) / 9; }
  wrap.style.width = Math.round(w) + 'px';
  wrap.style.height = Math.round(h) + 'px';
  const r = wrap.getBoundingClientRect();
  renderer.resize(r.width, r.height);
  /* HUD 按 1280×720 设计，整体缩到画布大小 */
  document.documentElement.style.setProperty('--hs', (r.width / 1280).toFixed(4));
  /* 竖屏：底部劝一句，不挡操作 */
  rotateHint.classList.toggle('on', vw < vh * 1.02 && isTouch);
}

function toWorld(clientX, clientY) {
  const r = wrap.getBoundingClientRect();
  return {
    x: ((clientX - r.left) / r.width) * VW,
    y: ((clientY - r.top) / r.height) * VH
  };
}

const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

/* ---------------- 物件 ---------------- */
const renderer = new Renderer(canvas);
const fx = new Fx();
const hud = new Hud();
let world = null;
let battle = { active: false, paused: false };
let lastHint = '';
let audioReady = false;
let currentConfig = null;
let rewardOpen = false;
let resultOpen = false;

const rotateHint = $('rotateHint');
rotateHint.addEventListener('click', () => rotateHint.classList.remove('on'));

/* ---------------- 声音 ---------------- */
const audio = {
  play(name, opts) {
    try { Sfx.play(name, opts); } catch (e) { /* 声音坏了不能影响玩 */ }
  },
  ambience(no) { try { Sfx.startAmbience(no); } catch (e) { /* ignore */ } },
  stop() { try { Sfx.stopAmbience(); } catch (e) { /* ignore */ } }
};

function initAudio() {
  if (audioReady) return;
  audioReady = true;
  const s = loadSave();
  try {
    Sfx.init();
    Sfx.setEnabled(s.sfx !== false);
    Sfx.setVolume(0.85);
  } catch (e) { /* ignore */ }
}

/* ---------------- 输入 ---------------- */
const input = new Input({
  canvas,
  toWorld,
  joyPad: $('joyPad'),
  joyKnob: $('joyKnob'),
  buttons: {
    attack: $('btnAttack'),
    skill1: $('btnSkill1'),
    skill2: $('btnSkill2'),
    ult: $('btnUlt'),
    style: $('btnStyle')
  },
  onPause: () => {
    if (!battle.active) return;
    if (battle.paused) resume();
    else pause();
  },
  onReward: (i) => {
    if (!world || world.state !== 'reward') return;
    chooseReward(i);
  }
});

/* ---------------- 大厅 ---------------- */
const lobby = new Lobby({
  onStart: (cfg) => startRun(cfg),
  onHelp: () => openHelp(true),
  audio
});
lobby.onSfxToggle = (on) => {
  try { Sfx.setEnabled(on); } catch (e) { /* ignore */ }
  if (on) audio.play('uiTap');
};

/* ---------------- 遮罩 ----------------
   一共四块：奖励、结算、暂停、帮助。统一在这里开关。 */
const elReward = $('reward');
const elResult = $('result');
const elPause = $('pause');
const elHelp = $('help');
const elCurtain = $('curtain');

let helpFromPause = false;
function openHelp(fromPause) {
  helpFromPause = !!fromPause;
  elHelp.classList.remove('hidden');
  if (battle.active && !battle.paused) {
    battle.paused = true;
  }
}
function closeHelp() {
  elHelp.classList.add('hidden');
  if (helpFromPause && battle.active) {
    battle.paused = false;
    elPause.classList.add('hidden');
  }
  helpFromPause = false;
}

$('btnHelpClose').addEventListener('click', () => { audio.play('uiTap'); closeHelp(); });
$('btnHelp').addEventListener('click', () => { audio.play('uiTap'); openHelp(false); });

function pause() {
  if (!battle.active || battle.paused) return;
  battle.paused = true;
  input.clear();
  elPause.classList.remove('hidden');
  audio.play('uiBack');
}
function resume() {
  battle.paused = false;
  elPause.classList.add('hidden');
  input.clear();
  audio.play('uiTap');
}
$('btnResume').addEventListener('click', resume);
$('btnPauseHelp').addEventListener('click', () => openHelp(true));
$('btnQuit').addEventListener('click', () => { elPause.classList.add('hidden'); battle.paused = false; backToLobby(); });

$('btnPause').addEventListener('click', () => { if (battle.active) pause(); });

/* ---------------- 开一局 ---------------- */
async function startRun(cfg) {
  initAudio();
  lobby.hide();
  currentConfig = cfg;
  const stage = cfg.endless ? null : (cfg.stageIndex === -1 ? TUTORIAL : STAGES[cfg.stageIndex]);

  /* 黑场题字 */
  $('curtainTitle').textContent = cfg.endless ? '无 尽' : (stage ? stage.title : '字 轨');
  $('curtainSub').textContent = cfg.endless ? '一 层 又 一 层' : (stage ? (stage.no ? '第 ' + stage.no + ' 关 · ' + stage.type : '序 · 教 学') : '');
  elCurtain.classList.add('on');
  await wait(60);

  world = createWorld({
    jobKey: cfg.jobKey,
    weaponKey: cfg.weaponKey,
    colorKey: cfg.colorKey,
    stageIndex: cfg.stageIndex,
    endless: cfg.endless,
    seed: (Date.now() % 100000) + 7,
    owned: (WEAPONS[cfg.weaponKey] ? [cfg.weaponKey] : ['sword'])
  });

  /* 这一局能换的字：同角色里已解锁的 */
  const save = loadSave();
  const keys = Object.keys(WEAPONS).filter((k) => WEAPONS[k].job === cfg.jobKey && save.weapons.includes(k));
  world.owned = keys.length ? keys : [cfg.weaponKey];

  renderer.setBackdrop(stage ? stage.palette : STAGES[0].palette, (stage ? stage.no : 99) + 1);
  hud.setWorld(world);
  hud.show();
  hud.reset();
  wrap.classList.remove('hidden');
  layoutStage();

  fx.items.length = 0;
  fx.zoom = 1; fx.zoomTarget = 1;
  battle.active = true;
  battle.paused = false;
  rewardOpen = false;
  resultOpen = false;
  elReward.classList.add('hidden');
  elResult.classList.add('hidden');
  input.clear();
  lastHint = '';

  audio.ambience(stage ? stage.no : 99);
  audio.play('stageClear');

  await wait(520);
  elCurtain.classList.remove('on');
  const tip = cfg.endless
    ? '按 Esc / ‖ 暂停。死了就结束，墨玉按破敌数算。'
    : (stage ? stage.tip : '');
  if (tip) hud.hint(tip, 4.2);
  if (world.tutorial) hud.hint(world.hint, 12);
  lastHint = world.hint || '';
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/* ---------------- 回大厅 ---------------- */
function backToLobby() {
  battle.active = false;
  battle.paused = false;
  world = null;
  audio.stop();
  hud.hide();
  wrap.classList.add('hidden');
  elReward.classList.add('hidden');
  elResult.classList.add('hidden');
  elPause.classList.add('hidden');
  elHelp.classList.add('hidden');
  input.clear();
  lobby.show();
  layoutStage();
}

/* ---------------- 奖励 ---------------- */
function showRewardOverlay() {
  if (rewardOpen || !world || !world.reward) return;
  rewardOpen = true;
  const row = $('rewardRow');
  row.innerHTML = '';
  const opts = world.reward.options;
  opts.forEach((opt, i) => {
    const b = document.createElement('button');
    b.className = 'reward-card';
    b.dataset.key = String(i + 1);
    let glyph, name, sub, desc, color;
    if (opt.kind === 'radical') {
      const R = RADICALS[opt.rad];
      glyph = R.name;
      name = R.name;
      sub = SLOT_NAME[opt.slot] + ' · ' + SLOT_HINT[opt.slot].split('·')[1];
      desc = R.desc;
      color = R.hex;
    } else if (opt.kind === 'heal') {
      glyph = '血'; name = '回 血'; sub = '回复 ' + Math.round(opt.amount * 100) + '%'; desc = opt.desc; color = '#8c3329';
    } else if (opt.kind === 'ink') {
      glyph = '墨'; name = '增 墨'; sub = '墨上限 +' + opt.max; desc = opt.desc; color = '#231f19';
    } else if (opt.kind === 'jade') {
      glyph = '玉'; name = '墨 玉'; sub = '本局 +' + opt.n; desc = opt.desc; color = '#3e6b60';
    } else {
      glyph = '力'; name = '笔 力'; sub = '伤害 +' + Math.round(opt.pct * 100) + '%'; desc = opt.desc; color = '#a9873d';
    }
    b.style.setProperty('--rc', color);
    b.innerHTML = `<div class="rg">${glyph}</div><div class="rn">${name}</div><div class="rs">${sub}</div><div class="rd">${desc}</div>`;
    b.addEventListener('click', () => chooseReward(i));
    row.appendChild(b);
  });
  $('rewardSub').textContent = '第 ' + (world.waveIndex + 1) + ' 波清完 · 选一样带进下一波';
  elReward.classList.remove('hidden');
  audio.play('rewardOpen');
}

function chooseReward(i) {
  if (!world || world.state !== 'reward') return;
  const opt = world.reward.options[i];
  audio.play(opt && opt.kind === 'radical' ? 'stamp' : 'uiConfirm');
  pickReward(world, i);
  elReward.classList.add('hidden');
  rewardOpen = false;
  hud.setWorld(world);
  if (world.state === 'playing') {
    hud.hint('第 ' + (world.waveIndex + 1) + ' 波', 2.4);
  }
}

/* ---------------- 结算 ---------------- */
function showResult() {
  if (resultOpen || !world) return;
  resultOpen = true;
  const w = world;
  const won = w.state === 'won';
  let jade = 0;
  if (won) {
    const r = recordWin(w);
    jade = r.jade;
  } else {
    jade = recordLoss(w);
  }
  const save = loadSave();

  $('resultTitle').textContent = won ? '战 罢' : '笔 断';
  $('resultSub').textContent = won
    ? '第 ' + (w.stage && w.stage.no ? w.stage.no + ' 关 · ' + w.stage.title : '一 局') + ' · 清 完'
    : '没 走 完 · 再 来 一 次';

  const seal = $('resultSeal');
  seal.classList.remove('show', 's', 'a', 'b', 'c');
  if (won) {
    seal.textContent = ({ S: '神', A: '妙', B: '通', C: '看' })[w.rank] || '看';
    void seal.offsetWidth;
    seal.classList.add('show', String(w.rank || 'C').toLowerCase());
    soundPlay('stageClear');
  } else {
    seal.textContent = '败';
    void seal.offsetWidth;
    seal.classList.add('show', 'c');
    soundPlay('defeat');
  }

  $('resultRank').textContent = won ? (w.rankTitle || '') : '墨 尽';
  $('resultLine').textContent = won
    ? '用时 ' + fmtTime(w.stats.time) + ' · 破敌 ' + w.stats.kills + ' · 兽性爆发 ' + (w.stats.rampages || 0) + ' 次'
    : '撑到第 ' + (w.waveIndex + 1) + ' 波 · 破敌 ' + w.stats.kills;

  const stats = [
    ['用 时', fmtTime(w.stats.time), ''],
    ['破 敌', String(w.stats.kills), ''],
    ['承 伤', String(w.stats.taken), '次'],
    ['墨 玉', '+' + jade, '']
  ];
  $('resultStats').innerHTML = stats.map((s) => `
    <div class="stat"><div class="k">${s[0]}</div><div class="v">${s[1]}<small>${s[2]}</small></div></div>`).join('');

  const nextBtn = $('btnNext');
  const hasNext = won && !w.endless && w.stageIndex >= 0 && w.stageIndex + 1 < STAGES.length;
  nextBtn.classList.toggle('hidden', !hasNext);
  nextBtn.textContent = '下 一 关';
  $('btnRetry').classList.remove('hidden');

  elResult.classList.remove('hidden');
  audio.stop();
  void save;
}

function soundPlay(n) { try { Sfx.play(n); } catch (e) { /* ignore */ } }

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return m > 0 ? m + ':' + String(s).padStart(2, '0') : s + 's';
}

$('btnNext').addEventListener('click', () => {
  if (!world || !currentConfig) return;
  const next = currentConfig.stageIndex + 1;
  elResult.classList.add('hidden');
  audio.play('uiTap');
  startRun({ ...currentConfig, stageIndex: next, endless: false });
});
$('btnRetry').addEventListener('click', () => {
  if (!currentConfig) return;
  elResult.classList.add('hidden');
  audio.play('uiTap');
  startRun(currentConfig);
});
$('btnBack').addEventListener('click', () => { audio.play('uiBack'); backToLobby(); });

/* ---------------- 事件 → 声音 / 提示 ---------------- */
function soundForEvent(ev) {
  switch (ev.type) {
    case 'hit': audio.play(ev.crit ? 'crit' : (ev.big ? 'hitHeavy' : 'hit'), { gain: ev.crit ? 0.9 : 0.7 }); break;
    case 'kill': audio.play(ev.boss ? 'explode' : 'kill', { gain: ev.boss ? 1 : 0.7 }); break;
    case 'boom': audio.play('explode', { gain: 0.8 }); break;
    case 'bolt': audio.play('cast', { gain: 0.6 }); break;
    case 'cast': audio.play('cast', { gain: 0.55 }); break;
    case 'hurt': audio.play('hurt'); break;
    case 'rampage': audio.play('roar'); break;
    case 'rend': audio.play('hitHeavy'); break;
    case 'seal': audio.play('mark', { gain: 0.8 }); break;
    case 'projHit': audio.play('enemyHit', { gain: 0.5 }); break;
    case 'noInk': audio.play('noInk'); break;
    case 'rewardOpen': audio.play('reward'); break;
    case 'stageClear': audio.play('stageClear'); break;
    case 'radGet': audio.play('stamp'); break;
    case 'ult': audio.play('ult'); break;
    case 'skill': audio.play('cast', { gain: 0.7 }); break;
    case 'heal': audio.play('heal', { gain: 0.6 }); break;
    case 'inkpop': audio.play('inkLow', { gain: 0.3 }); break;
    case 'prey': audio.play('mark', { gain: 0.6 }); break;
    case 'dash': audio.play('dash'); break;
    case 'switchWeapon': audio.play('uiConfirm'); break;
    case 'style': audio.play('uiTap', { gain: 0.6 }); break;
    default: break;
  }
}

/* ---------------- 主循环 ---------------- */
let last = performance.now();
let acc = 0;
const FIXED = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.08, (now - last) / 1000);
  last = now;
  renderer.t += dt;

  if (!battle.active || !world) return;

  if (!battle.paused && !rewardOpen && !resultOpen) {
    acc += dt;
    let steps = 0;
    while (acc >= FIXED && steps < 4) {
      const intent = input.intent();
      step(world, FIXED, intent);
      acc -= FIXED;
      steps++;
    }
    if (steps === 0) {
      /* 帧率高于 60：也要把意图里的按下事件传进去，不然快速点击会丢 */
      step(world, 0, input.intent());
    }

    for (const ev of world.events) {
      fx.handle(ev);
      soundForEvent(ev);
      if (ev.type === 'style' || ev.type === 'switchWeapon') hud.setStyleLabel(world);
      if (ev.type === 'hint') hud.hint(ev.txt, 2.6);
    }
    world.events.length = 0;

    if (world.hint && world.hint !== lastHint) {
      lastHint = world.hint;
      hud.hint(world.hint, world.hintT > 100 ? 12 : 3.6);
    }

    /* 连击播报 */
    if (world.player.combo > 0 && world.player.combo % 20 === 0) {
      const key = 'c' + world.player.combo;
      if (hud.last[key] === undefined) {
        hud.last[key] = 1;
        audio.play('mark', { gain: 0.5 });
      }
    }
  }

  fx.update(dt);
  renderer.render(world, fx, dt);
  hud.update(world);

  /* 状态机 */
  if (world.state === 'reward') showRewardOverlay();
  else if (world.state === 'won' || world.state === 'lost') showResult();
}

/* ---------------- 启动 ---------------- */
function boot() {
  makePaperTexture();
  layoutStage();
  renderer.t = 0;
  lobby.render();
  lobby.paintSfx(loadSave().sfx !== false);

  window.addEventListener('resize', layoutStage);
  window.addEventListener('orientationchange', () => setTimeout(layoutStage, 220));
  window.visualViewport && window.visualViewport.addEventListener('resize', layoutStage);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && battle.active && !battle.paused) pause();
  });

  /* 第一次交互后再开声音：浏览器要求 */
  const unlock = () => {
    initAudio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  requestAnimationFrame(frame);
}

/* 调试口：方便截图与验收，正式玩不会碰到 */
window.__ZG = {
  input: () => input,
  get world() { return world; },
  get config() { return currentConfig; },
  startRun,
  backToLobby,
  forceReward() {
    if (!world || world.state !== 'playing') return;
    openReward(world);
  },
  jumpToWave(n) {
    if (!world) return;
    world.enemies.length = 0;
    world.state = 'playing';
    world.reward = null;
    startWave(world, Math.max(0, Math.min(world.waveTotal - 1, n | 0)));
  },
  forceWin() {
    if (!world) return;
    finishStage(world, true);
  },
  rampage() {
    if (!world || !world.job.fury) return;
    world.player.fury = 100;
    enterRampage(world);
  },
  forceLose() {
    if (!world) return;
    world.player.hp = 0;
    world.state = 'lost';
  }
};

boot();
