/**
 * 字轨 · 音频引擎
 * 纯 Web Audio 合成，无音频文件、无框架。取向为纸、木、石、丝弦：
 * 打击乐用噪声瞬态 + 低频闷响，旋律用 Karplus-Strong 弦模型，
 * 法术/咆哮用噪声扫频叠低频锯齿。导入本模块不产生任何副作用。
 */
const EPS = 0.0001;
const MAX_VOICES = 24; // 并发声部上限，超出静默丢弃，保护移动端。
const THROTTLE_MS = 25; // 同名高频音的最短重触发间隔。
const THROTTLED = new Set(['hit', 'enemyHit', 'shoot']);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (x, fallback) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const rand = (a, b) => a + Math.random() * (b - a);

let audioCtx = null, masterGain = null, compressor = null, dryBus = null, spaceIn = null;
let noiseBuffer = null, enabledFlag = true, volume = 0.8, voiceSerial = 0;
let ambienceStage = null, ambience = null;
const activeVoices = new Set(), lastPlayed = new Map(), pluckCache = new Map();

// D 小调五声音阶音位，供界面、奖励与过场旋律使用。
const D3 = 146.83, F3 = 174.61, G3 = 196.0, A3 = 220.0, C4 = 261.63, D4 = 293.66;
const F4 = 349.23, G4 = 392.0, A4 = 440.0, C5 = 523.25, D5 = 587.33, F5 = 698.46;
const A5 = 880.0, D6 = 1174.66;

// 长音多送一点混响，打击乐保持干、近；数值即每声部的送出量。
const WET = {
  uiConfirm: 0.12, cast: 0.16, ult: 0.4, seal: 0.16, stamp: 0.1, reward: 0.3,
  stageClear: 0.38, defeat: 0.34, levelUp: 0.26, roar: 0.32, heal: 0.23, explode: 0.26,
};

// ---------- 初始化与主链 ----------
const ctxCall = (method) => {
  try { if (audioCtx && typeof audioCtx[method] === 'function') audioCtx[method]().catch(() => {}); } catch (err) {}
};

const buildGraph = () => {
  // 主链严格为 master -> compressor -> destination，压住多声部叠加的峰值。
  compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = -18; compressor.knee.value = 22; compressor.ratio.value = 4;
  compressor.attack.value = 0.004; compressor.release.value = 0.24;
  masterGain = audioCtx.createGain(); masterGain.gain.value = volume;
  masterGain.connect(compressor); compressor.connect(audioCtx.destination);
  dryBus = audioCtx.createGain(); dryBus.gain.value = 1; dryBus.connect(masterGain);
};

// 1 秒白噪声缓存一次，所有噪声源共用，避免反复分配。
const buildNoise = () => {
  const length = Math.floor(audioCtx.sampleRate);
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
};

// 程序生成短混响脉冲：低通噪声乘指数衰减，得到偏暖的纸室空间。
const buildSpace = () => {
  if (typeof audioCtx.createConvolver !== 'function') return;
  const sr = audioCtx.sampleRate, length = Math.floor(sr * 1.35);
  const impulse = audioCtx.createBuffer(2, length, sr);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      lp = lp * 0.62 + (Math.random() * 2 - 1) * 0.38;
      data[i] = lp * Math.pow(1 - i / length, 2.9) * 0.62;
    }
  }
  const convolver = audioCtx.createConvolver();
  convolver.normalize = true; convolver.buffer = impulse;
  spaceIn = audioCtx.createGain(); spaceIn.gain.value = 0.62;
  spaceIn.connect(convolver); convolver.connect(masterGain);
};

const init = () => {
  // SSR/Node 环境直接返回，不触碰 window 或 AudioContext。
  if (typeof window === 'undefined') return false;
  if (audioCtx) { if (enabledFlag) ctxCall('resume'); return true; }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return false;
  try {
    audioCtx = new Ctor({ latencyHint: 'interactive' });
    buildGraph();
    noiseBuffer = buildNoise();
    buildSpace();
    if (enabledFlag) ctxCall('resume'); else ctxCall('suspend');
    return true;
  } catch (err) {
    // 失败时完全静默，并清空半成品引用。
    try { if (audioCtx && typeof audioCtx.close === 'function') audioCtx.close().catch(() => {}); } catch (ignored) {}
    audioCtx = masterGain = compressor = dryBus = spaceIn = noiseBuffer = null;
    return false;
  }
};

// ---------- 声部管理与节点回收 ----------
const finishVoice = (voice) => {
  if (!voice || voice.done) return;
  voice.done = true;
  if (voice.timer) clearTimeout(voice.timer);
  for (const source of voice.sources) { try { source.onended = null; source.stop(); source.disconnect(); } catch (ignored) {} }
  for (const node of voice.nodes) { try { node.disconnect(); } catch (ignored) {} }
  voice.sources.clear(); voice.nodes.clear(); activeVoices.delete(voice);
};

const pruneVoices = () => {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  for (const voice of activeVoices) {
    if (voice.done) activeVoices.delete(voice);
    // onended 在部分移动浏览器可能延迟，超时兜底，防止声部池泄漏。
    else if (voice.endsAt && now > voice.endsAt + 2) finishVoice(voice);
  }
};

const armFallback = (voice) => {
  if (voice.timer) clearTimeout(voice.timer);
  voice.timer = setTimeout(() => finishVoice(voice), Math.max(1200, (voice.endsAt - audioCtx.currentTime + 1.5) * 1000));
};

const startSource = (voice, source, startAt, stopAt, offset) => {
  if (!voice || voice.done || !source) return false;
  const end = Math.max(startAt + 0.02, stopAt);
  voice.sources.add(source);
  source.onended = () => {
    source.onended = null; voice.sources.delete(source);
    if (voice.sources.size === 0 && !voice.done) finishVoice(voice);
  };
  try {
    if (typeof offset === 'number') source.start(startAt, offset);
    else source.start(startAt);
    source.stop(end);
  } catch (err) {
    source.onended = null;
    voice.sources.delete(source);
    try { source.disconnect(); } catch (ignored) {}
    return false;
  }
  voice.endsAt = Math.max(voice.endsAt, end);
  armFallback(voice);
  return true;
};

const makeVoice = (opts = {}) => {
  if (!audioCtx || !enabledFlag) return null;
  pruneVoices();
  if (activeVoices.size >= MAX_VOICES) return null;
  const out = audioCtx.createGain();
  out.gain.value = 1;
  const nodes = new Set([out]);
  let tail = out;
  if (typeof audioCtx.createStereoPanner === 'function') {
    const panner = audioCtx.createStereoPanner();
    panner.pan.value = clamp(num(opts.pan, 0), -1, 1);
    out.connect(panner); nodes.add(panner); tail = panner;
  }
  tail.connect(dryBus);
  const sendAmount = clamp(num(opts.wet, 0), 0, 1);
  if (sendAmount > 0.001 && spaceIn) {
    const send = audioCtx.createGain();
    send.gain.value = sendAmount;
    tail.connect(send); send.connect(spaceIn); nodes.add(send);
  }
  const voice = {
    id: (voiceSerial += 1), name: opts.name || 'sfx',
    gain: clamp(num(opts.gain, 1), 0, 2), pitch: clamp(num(opts.pitch, 1), 0.5, 2),
    out, nodes, sources: new Set(), endsAt: audioCtx.currentTime, timer: 0, done: false,
  };
  activeVoices.add(voice);
  return voice;
};

// ---------- 合成基元 ----------
const envelope = (param, start, peak, attack, hold, total) => {
  const atk = Math.max(0.001, attack), span = Math.max(atk + 0.015, total);
  const sustain = clamp(hold, 0, Math.max(0, span - atk - 0.01)), level = Math.max(EPS, peak);
  param.setValueAtTime(EPS, start);
  param.exponentialRampToValueAtTime(level, start + atk);
  if (sustain > 0.001) param.setValueAtTime(level, start + atk + sustain);
  param.exponentialRampToValueAtTime(EPS, start + span);
};

// 振荡器加可选低通，模拟木腔共鸣和粗糙的墨边。
const tone = (voice, opts = {}) => {
  if (!voice || voice.done) return;
  const sr = audioCtx.sampleRate, total = Math.max(0.03, num(opts.dur, 0.2));
  const attack = Math.min(num(opts.attack, 0.003), total * 0.45);
  const start = audioCtx.currentTime + Math.max(0, num(opts.when, 0)) + 0.001;
  const baseFreq = num(opts.freq, 220);
  const f0 = clamp(baseFreq * voice.pitch, 18, sr * 0.45);
  const f1 = clamp(num(opts.endFreq, baseFreq) * voice.pitch, 18, sr * 0.45);
  const osc = audioCtx.createOscillator();
  osc.type = opts.type || 'sine'; osc.frequency.setValueAtTime(f0, start);
  if (Math.abs(f1 - f0) > 0.1) osc.frequency.exponentialRampToValueAtTime(f1, start + total * 0.82);
  osc.detune.value = num(opts.detune, 0);
  voice.nodes.add(osc);
  let head = osc;
  if (opts.lowpass) {
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass'; filter.Q.value = 0.7;
    filter.frequency.value = clamp(num(opts.lowpass, 1200) * voice.pitch, 80, sr * 0.45);
    head.connect(filter); head = filter; voice.nodes.add(filter);
  }
  const gain = audioCtx.createGain();
  head.connect(gain); gain.connect(voice.out); voice.nodes.add(gain);
  envelope(gain.gain, start, num(opts.gain, 0.1) * voice.gain, attack, num(opts.hold, 0), total);
  startSource(voice, osc, start, start + total + 0.03);
};

// 噪声滤波扫频负责笔触、风与纸面摩擦；循环读取缓存噪声。
const noise = (voice, opts = {}) => {
  if (!voice || voice.done || !noiseBuffer) return;
  const sr = audioCtx.sampleRate, total = Math.max(0.03, num(opts.dur, 0.18));
  const attack = Math.min(num(opts.attack, 0.002), total * 0.5);
  const start = audioCtx.currentTime + Math.max(0, num(opts.when, 0)) + 0.001;
  const source = audioCtx.createBufferSource();
  source.buffer = noiseBuffer; source.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = opts.type || 'bandpass'; filter.Q.value = clamp(num(opts.q, 1), 0.2, 18);
  const base = num(opts.freq, 1200), f0 = clamp(base * voice.pitch, 30, sr * 0.45);
  const f1 = clamp(num(opts.endFreq, base) * voice.pitch, 30, sr * 0.45);
  filter.frequency.setValueAtTime(f0, start);
  if (Math.abs(f1 - f0) > 0.5) filter.frequency.exponentialRampToValueAtTime(f1, start + total * 0.9);
  const gain = audioCtx.createGain();
  source.connect(filter); filter.connect(gain); gain.connect(voice.out);
  voice.nodes.add(filter); voice.nodes.add(gain);
  envelope(gain.gain, start, num(opts.gain, 0.1) * voice.gain, attack, 0, total);
  startSource(voice, source, start, start + total + 0.03, Math.random() * Math.max(0.01, noiseBuffer.duration - 0.02));
};

// 闷响：正弦下坠加短三角泛音，像木槌敲纸或木头。
const thud = (voice, opts = {}) => {
  const total = Math.max(0.05, num(opts.dur, 0.18)), gain = num(opts.gain, 0.16);
  const freq = num(opts.freq, 150), endFreq = num(opts.endFreq, 52), when = num(opts.when, 0);
  tone(voice, { type: 'sine', freq, endFreq, dur: total, gain, attack: 0.002, when });
  tone(voice, { type: 'triangle', freq: freq * 1.4, endFreq: endFreq * 1.25, dur: total * 0.54, gain: gain * 0.24, attack: 0.002, when });
};

// 磬片：略失谐的泛音簇，高频衰减更快，避免合成器味。
const bell = (voice, opts = {}) => {
  const freq = num(opts.freq, 880), total = Math.max(0.2, num(opts.dur, 0.9));
  const gain = num(opts.gain, 0.05), when = num(opts.when, 0);
  const parts = [[1, 1], [2.01, 0.38], [3.03, 0.18], [4.13, 0.09]];
  for (let i = 0; i < parts.length; i += 1) {
    tone(voice, {
      type: 'sine', freq: freq * parts[i][0], dur: total * (1 - i * 0.12),
      gain: gain * parts[i][1], attack: 0.003, hold: 0.008, when: when + i * 0.002,
    });
  }
};

// Karplus-Strong 短弦：按 MIDI 音高缓存弦缓冲，重复拨奏不再生成。
const getPluckBuffer = (midi) => {
  if (pluckCache.has(midi)) return pluckCache.get(midi);
  if (pluckCache.size > 24) pluckCache.clear();
  const sr = audioCtx.sampleRate, target = 440 * Math.pow(2, (midi - 69) / 12);
  const period = Math.max(2, Math.round(sr / target - 0.5));
  // 统一生成 2 秒弦缓冲：长音包络可完整收尾；缓存上限 24 个音位控制内存。
  const length = Math.floor(sr * 2);
  const buffer = audioCtx.createBuffer(1, length, sr), data = buffer.getChannelData(0);
  const delay = new Float32Array(period), pick = Math.max(1, Math.round(period * 0.22));
  // 激励噪声做拨弦位置梳状滤波，起音柔亮，接近丝弦。
  let lp = 0, mean = 0;
  for (let i = 0; i < period; i += 1) {
    lp = lp * 0.58 + (Math.random() * 2 - 1) * 0.42;
    delay[i] = i < pick ? lp : -lp * 0.52;
    mean += delay[i];
  }
  mean /= period;
  for (let i = 0; i < period; i += 1) delay[i] -= mean;
  const damp = 0.9974 - clamp(target / 420000, 0, 0.002);
  let idx = 0, peak = 0;
  // 延迟线内做一阶低通反馈，高频先衰减，留下温润的基音。
  for (let n = 0; n < length; n += 1) {
    const current = delay[idx], next = delay[(idx + 1) % period];
    data[n] = current;
    if (Math.abs(current) > peak) peak = Math.abs(current);
    delay[idx] = (current * 0.52 + next * 0.48) * damp;
    idx = (idx + 1) % period;
  }
  if (peak > 0) {
    const scale = 0.78 / peak;
    for (let n = 0; n < length; n += 1) data[n] *= scale;
  }
  pluckCache.set(midi, buffer);
  return buffer;
};

const pluck = (voice, opts = {}) => {
  if (!voice || voice.done) return;
  const target = num(opts.freq, D4) * voice.pitch;
  if (target < 18 || target > 12000) return;
  const midi = clamp(Math.round(69 + 12 * Math.log2(target / 440)), 12, 108);
  const baseFreq = 440 * Math.pow(2, (midi - 69) / 12), buffer = getPluckBuffer(midi);
  if (!buffer) return;
  const total = Math.max(0.08, num(opts.dur, 0.5));
  const start = audioCtx.currentTime + Math.max(0, num(opts.when, 0)) + 0.001;
  const source = audioCtx.createBufferSource();
  source.buffer = buffer; source.playbackRate.value = clamp(target / baseFreq, 0.5, 2);
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass'; filter.Q.value = 0.55;
  filter.frequency.value = clamp(num(opts.bright, 3200) * voice.pitch, 300, 12000);
  const gain = audioCtx.createGain();
  source.connect(filter); filter.connect(gain); gain.connect(voice.out);
  voice.nodes.add(filter); voice.nodes.add(gain);
  envelope(gain.gain, start, num(opts.gain, 0.09) * voice.gain, 0.003, 0, total);
  startSource(voice, source, start, start + total + 0.03, 0);
};

// 五声乐句：统一控制起音间隔、逐音衰减与亮度，保证过场旋律同源。
const phrase = (voice, notes, times, dur, gain, bright = 3400) => {
  notes.forEach((freq, i) => pluck(voice, {
    freq, when: times[i], dur: Math.max(0.2, dur - i * 0.05),
    gain: Math.max(0.015, gain - i * 0.004), bright: bright - i * 100,
  }));
};

// ---------- 各音名的手工配方 ----------
const SOUNDS = {
  // 界面：木叩、离弦、五度确认，短而近。
  uiTap: (v) => {
    noise(v, { dur: 0.035, freq: 2400, endFreq: 1100, q: 1.8, gain: 0.05 }); thud(v, { freq: 185, endFreq: 112, dur: 0.06, gain: 0.06 }); pluck(v, { freq: D5, dur: 0.22, gain: 0.045, bright: 4200 });
  },
  uiBack: (v) => {
    noise(v, { dur: 0.1, freq: 900, endFreq: 380, q: 0.9, gain: 0.025 }); pluck(v, { freq: A4, dur: 0.28, gain: 0.07, bright: 2800 }); pluck(v, { freq: F4, dur: 0.36, gain: 0.064, when: 0.075, bright: 2400 });
  },
  uiConfirm: (v) => {
    pluck(v, { freq: D4, dur: 0.6, gain: 0.09, bright: 3000 }); pluck(v, { freq: A4, dur: 0.7, gain: 0.052, when: 0.045, bright: 3400 });
    noise(v, { dur: 0.05, freq: 3200, endFreq: 1400, q: 1.4, gain: 0.02 }); bell(v, { freq: D6, dur: 0.42, gain: 0.015, when: 0.02 });
  },
  // 墨尽：干笔擦纸与空木膛，不用刺耳警报。
  noInk: (v) => {
    noise(v, { dur: 0.2, freq: 1100, endFreq: 360, q: 1.3, gain: 0.07 }); noise(v, { dur: 0.11, freq: 2800, endFreq: 900, q: 2.2, gain: 0.026, when: 0.085 }); thud(v, { freq: 118, endFreq: 64, dur: 0.18, gain: 0.075 });
  },
  // 战斗打击：短噪声瞬态 + 木质闷响，轻重与暴击靠低频和磬片分层。
  hit: (v) => {
    noise(v, { dur: 0.07, freq: 2300, endFreq: 720, q: 1.1, gain: 0.11 }); thud(v, { freq: 165, endFreq: 74, dur: 0.12, gain: 0.13 }); pluck(v, { freq: D4, dur: 0.1, gain: 0.03, bright: 2200 });
  },
  hitHeavy: (v) => {
    noise(v, { dur: 0.17, type: 'lowpass', freq: 1500, endFreq: 210, q: 0.8, gain: 0.14 }); noise(v, { dur: 0.09, freq: 3100, endFreq: 950, q: 1.2, gain: 0.075 });
    thud(v, { freq: 112, endFreq: 40, dur: 0.32, gain: 0.2 }); tone(v, { type: 'triangle', freq: 78, endFreq: 48, dur: 0.26, gain: 0.045, lowpass: 420 });
  },
  crit: (v) => {
    noise(v, { dur: 0.11, freq: 3800, endFreq: 1400, q: 1.6, gain: 0.1 }); thud(v, { freq: 130, endFreq: 52, dur: 0.26, gain: 0.16 }); bell(v, { freq: D6, dur: 0.5, gain: 0.042 }); bell(v, { freq: A5, dur: 0.36, gain: 0.022, when: 0.025 });
  },
  kill: (v) => {
    noise(v, { dur: 0.18, type: 'lowpass', freq: 1200, endFreq: 160, q: 0.9, gain: 0.12 }); thud(v, { freq: 98, endFreq: 36, dur: 0.4, gain: 0.22 });
    tone(v, { type: 'sawtooth', freq: 205, endFreq: 74, dur: 0.3, gain: 0.045, lowpass: 520 }); pluck(v, { freq: D3, dur: 0.5, gain: 0.05, bright: 1600 });
  },
  enemyHit: (v) => {
    noise(v, { dur: 0.055, freq: 1500, endFreq: 600, q: 1.4, gain: 0.07 }); thud(v, { freq: 142, endFreq: 78, dur: 0.09, gain: 0.08 });
  },
  // 受伤不加明亮泛音，只留顿痛和闷噪声。
  hurt: (v) => {
    thud(v, { freq: 88, endFreq: 44, dur: 0.3, gain: 0.22 }); noise(v, { dur: 0.13, type: 'lowpass', freq: 620, endFreq: 180, q: 0.8, gain: 0.09 }); tone(v, { type: 'triangle', freq: 70, endFreq: 58, dur: 0.24, gain: 0.04, lowpass: 260 });
  },
  // 法术：上行笔锋扫纸，低频托底，末尾落小磬音。
  cast: (v) => {
    noise(v, { dur: 0.5, freq: 420, endFreq: 2300, q: 0.8, gain: 0.075, attack: 0.05 }); noise(v, { dur: 0.34, freq: 1900, endFreq: 560, q: 1.6, gain: 0.03, when: 0.06 }); tone(v, { type: 'triangle', freq: G3, endFreq: D4, dur: 0.5, gain: 0.042, attack: 0.06, lowpass: 1200 }); bell(v, { freq: D6, dur: 0.36, gain: 0.016, when: 0.28 });
  },
  charge1: (v) => {
    noise(v, { dur: 0.32, freq: 320, endFreq: 1250, q: 1.5, gain: 0.052, attack: 0.04 }); tone(v, { type: 'triangle', freq: D3, endFreq: A3, dur: 0.34, gain: 0.036, attack: 0.04, lowpass: 900 }); pluck(v, { freq: A4, dur: 0.28, gain: 0.02, when: 0.18, bright: 2600 });
  },
  charge2: (v) => {
    noise(v, { dur: 0.5, freq: 360, endFreq: 2700, q: 1.1, gain: 0.072, attack: 0.08 }); tone(v, { type: 'sawtooth', freq: G3, endFreq: D4, dur: 0.46, gain: 0.03, attack: 0.08, lowpass: 1300 }); bell(v, { freq: D6, dur: 0.3, gain: 0.02, when: 0.3 });
  },
  // 大招：锯齿双弦、下潜正弦、双向噪声扫频与钟磬长尾，慢起长收。
  ult: (v) => {
    tone(v, { type: 'sawtooth', freq: 55, endFreq: 48, dur: 2.4, gain: 0.14, attack: 0.22, hold: 0.8, lowpass: 320 }); tone(v, { type: 'sawtooth', freq: 55.6, endFreq: 48.5, dur: 2.3, gain: 0.075, attack: 0.28, hold: 0.7, lowpass: 400, detune: -5 });
    tone(v, { type: 'sine', freq: 36.7, endFreq: 30, dur: 2.1, gain: 0.14, attack: 0.2 }); noise(v, { dur: 0.8, freq: 320, endFreq: 3400, q: 0.7, gain: 0.075, attack: 0.18 }); noise(v, { dur: 1.1, freq: 2800, endFreq: 500, q: 1.2, gain: 0.04, when: 0.55 });
    bell(v, { freq: D6, dur: 1.35, gain: 0.038, when: 0.48 }); bell(v, { freq: A5, dur: 1.1, gain: 0.02, when: 0.62 });
  },
  dash: (v) => {
    noise(v, { dur: 0.24, freq: 2600, endFreq: 420, q: 1.2, gain: 0.085 }); noise(v, { dur: 0.12, freq: 900, endFreq: 300, q: 1.8, gain: 0.03, when: 0.04 }); thud(v, { freq: 155, endFreq: 72, dur: 0.17, gain: 0.1 }); tone(v, { type: 'triangle', freq: 175, endFreq: 68, dur: 0.16, gain: 0.028, lowpass: 700 });
  },
  // 印章：seal 更低更厚，stamp 更高更短。
  seal: (v) => {
    thud(v, { freq: 104, endFreq: 47, dur: 0.36, gain: 0.18 }); noise(v, { dur: 0.24, type: 'lowpass', freq: 1300, endFreq: 180, q: 0.8, gain: 0.09 }); noise(v, { dur: 0.055, freq: 2300, endFreq: 700, q: 1.6, gain: 0.045 }); tone(v, { type: 'triangle', freq: 210, endFreq: 150, dur: 0.14, gain: 0.03, lowpass: 800 });
  },
  stamp: (v) => {
    thud(v, { freq: 152, endFreq: 68, dur: 0.22, gain: 0.14 }); noise(v, { dur: 0.055, freq: 2700, endFreq: 800, q: 1.5, gain: 0.08 }); noise(v, { dur: 0.14, type: 'lowpass', freq: 1400, endFreq: 300, q: 0.7, gain: 0.05 });
  },
  // 叙事旋律：五声琶音、低音弦和缓慢气声，全部来自同一弦模型。
  reward: (v) => {
    phrase(v, [D4, F4, A4, C5, D5], [0, 0.085, 0.17, 0.255, 0.34], 0.85, 0.075, 3800); pluck(v, { freq: A4, dur: 1.0, gain: 0.032, when: 0.34, bright: 3000 });
    bell(v, { freq: D6, dur: 1.1, gain: 0.024, when: 0.3 }); noise(v, { dur: 0.7, freq: 900, endFreq: 2600, q: 0.6, gain: 0.014, attack: 0.15 });
  },
  stageClear: (v) => {
    phrase(v, [D4, A4, C5, D5, F5, A5], [0, 0.11, 0.22, 0.34, 0.5, 0.72], 1.15, 0.075, 4000); pluck(v, { freq: D3, dur: 1.8, gain: 0.04, when: 0.04, bright: 1500 });
    tone(v, { type: 'triangle', freq: D3, dur: 2.4, gain: 0.034, attack: 0.2, hold: 0.7, lowpass: 600 }); noise(v, { dur: 0.9, freq: 300, endFreq: 2600, q: 0.6, gain: 0.025, attack: 0.35 }); bell(v, { freq: D6, dur: 1.5, gain: 0.026, when: 0.3 });
  },
  defeat: (v) => {
    phrase(v, [A4, F4, D4, A3, D3], [0, 0.07, 0.16, 0.26, 0.36], 0.42, 0.07, 2100); tone(v, { type: 'triangle', freq: 73.42, dur: 0.6, gain: 0.06, attack: 0.08, hold: 0.12, lowpass: 280 });
    noise(v, { dur: 0.55, type: 'lowpass', freq: 500, endFreq: 130, q: 0.6, gain: 0.035, attack: 0.1 });
  },
  levelUp: (v) => {
    phrase(v, [D4, F4, A4, C5, D5, A5], [0, 0.05, 0.1, 0.15, 0.2, 0.26], 0.45, 0.065, 4400); bell(v, { freq: D6, dur: 0.38, gain: 0.028, when: 0.18 });
    noise(v, { dur: 0.3, freq: 700, endFreq: 3200, q: 0.8, gain: 0.022, attack: 0.1 }); pluck(v, { freq: D3, dur: 0.45, gain: 0.028, when: 0.02, bright: 1400 });
  },
  // 墨尽与标记：空木、干纸，保持信息清楚但不抢战斗音。
  inkLow: (v) => {
    pluck(v, { freq: A3, dur: 0.4, gain: 0.06, bright: 1500 }); noise(v, { dur: 0.18, freq: 700, endFreq: 260, q: 2.1, gain: 0.04 }); pluck(v, { freq: D3, dur: 0.48, gain: 0.042, when: 0.12, bright: 1200 }); noise(v, { dur: 0.13, freq: 420, endFreq: 180, q: 1.4, gain: 0.022, when: 0.14 });
  },
  mark: (v) => {
    noise(v, { dur: 0.12, freq: 1900, endFreq: 620, q: 1.3, gain: 0.05 }); pluck(v, { freq: D4, dur: 0.2, gain: 0.032, bright: 2600 });
  },
  // 咆哮：低锯齿、失谐副弦、上升噪声与低磬层叠；干声 0.6 秒，长尾交给混响。
  roar: (v) => {
    tone(v, { type: 'sawtooth', freq: 48, endFreq: 38, dur: 0.6, gain: 0.16, attack: 0.08, hold: 0.12, lowpass: 260 }); tone(v, { type: 'sawtooth', freq: 49.1, endFreq: 39, dur: 0.55, gain: 0.08, attack: 0.1, hold: 0.1, lowpass: 360, detune: 7 });
    tone(v, { type: 'sine', freq: 34, endFreq: 26, dur: 0.5, gain: 0.1, attack: 0.08 }); noise(v, { dur: 0.5, freq: 220, endFreq: 1700, q: 0.7, gain: 0.08, attack: 0.1 }); noise(v, { dur: 0.35, freq: 1600, endFreq: 400, q: 1.1, gain: 0.045, when: 0.18 });
    bell(v, { freq: 146.83, dur: 0.5, gain: 0.055, when: 0.06 }); bell(v, { freq: 220, dur: 0.4, gain: 0.025, when: 0.2 });
  },
  heal: (v) => {
    pluck(v, { freq: D4, dur: 0.5, gain: 0.06, bright: 2200 }); pluck(v, { freq: A4, dur: 0.55, gain: 0.04, when: 0.1, bright: 2400 }); tone(v, { type: 'sine', freq: D4, endFreq: A4, dur: 0.55, gain: 0.028, attack: 0.1 });
    noise(v, { dur: 0.45, freq: 600, endFreq: 1800, q: 0.7, gain: 0.02, attack: 0.1 }); bell(v, { freq: D6, dur: 0.38, gain: 0.017, when: 0.15 });
  },
  shoot: (v) => {
    noise(v, { dur: 0.09, freq: 4200, endFreq: 1300, q: 1.5, gain: 0.062 }); noise(v, { dur: 0.055, freq: 7000, endFreq: 2800, q: 0.9, gain: 0.02 }); tone(v, { type: 'triangle', freq: 620, endFreq: 220, dur: 0.06, gain: 0.018 }); thud(v, { freq: 170, endFreq: 95, dur: 0.06, gain: 0.035 });
  },
  // 爆炸：低通噪声团、下潜正弦与短锯齿轰鸣，尾巴交给混响。
  explode: (v) => {
    noise(v, { dur: 0.55, type: 'lowpass', freq: 1900, endFreq: 90, q: 0.7, gain: 0.24, attack: 0.002 }); noise(v, { dur: 0.18, freq: 3200, endFreq: 500, q: 1.2, gain: 0.1 });
    thud(v, { freq: 88, endFreq: 28, dur: 0.55, gain: 0.22 }); tone(v, { type: 'sawtooth', freq: 54, endFreq: 28, dur: 0.4, gain: 0.06, lowpass: 300 });
  },
};

// ---------- 氛围声 ----------
const AMBIENT_ROOTS = [73.42, 87.31, 98.0, 110.0, 130.81, 146.83];

const cleanupAmbient = (layer) => {
  if (!layer) return;
  for (const source of layer.sources) {
    try { source.onended = null; source.stop(); source.disconnect(); } catch (ignored) {}
  }
  for (const node of layer.nodes) {
    try { node.disconnect(); } catch (ignored) {}
  }
  layer.sources.length = 0;
  layer.nodes.length = 0;
};

const stopAmbientNodes = (fade = 0.7) => {
  const layer = ambience;
  if (!layer) return;
  ambience = null;
  if (!audioCtx) { cleanupAmbient(layer); return; }
  const seconds = Math.max(0.04, fade);
  try {
    const now = audioCtx.currentTime, gain = layer.bus.gain;
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
    else gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(EPS, gain.value), now);
    gain.exponentialRampToValueAtTime(EPS, now + seconds);
    for (const source of layer.sources) {
      try { source.stop(now + seconds + 0.08); } catch (ignored) {}
    }
    setTimeout(() => cleanupAmbient(layer), (seconds + 0.8) * 1000);
  } catch (err) {
    cleanupAmbient(layer);
  }
};

// 每关换根音与滤波厚度；两层失谐弦、一层风声、一个慢 LFO 形成“气”。
const buildAmbient = (stageNo) => {
  if (!audioCtx || !dryBus) return;
  const index = (Math.max(1, Math.floor(stageNo)) - 1) % AMBIENT_ROOTS.length;
  const root = AMBIENT_ROOTS[index], now = audioCtx.currentTime + 0.02;
  const sources = [], nodes = [];
  const bus = audioCtx.createGain();
  bus.gain.setValueAtTime(EPS, now); bus.gain.exponentialRampToValueAtTime(0.06, now + 2.2);
  bus.connect(dryBus); nodes.push(bus);
  const bodyFilter = audioCtx.createBiquadFilter();
  bodyFilter.type = 'lowpass'; bodyFilter.frequency.value = 390 + index * 75; bodyFilter.Q.value = 0.7;
  bodyFilter.connect(bus); nodes.push(bodyFilter);
  for (const drone of [{ freq: root, gain: 0.14, detune: -4 }, { freq: root * 1.5, gain: 0.07, detune: 5 }]) {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'triangle'; osc.frequency.value = drone.freq; osc.detune.value = drone.detune;
    gain.gain.value = drone.gain;
    osc.connect(gain); gain.connect(bodyFilter); osc.start(now);
    sources.push(osc); nodes.push(gain);
  }
  const wind = audioCtx.createBufferSource(), windFilter = audioCtx.createBiquadFilter(), windGain = audioCtx.createGain();
  wind.buffer = noiseBuffer; wind.loop = true;
  windFilter.type = 'bandpass'; windFilter.frequency.value = 760 + index * 110; windFilter.Q.value = 0.55;
  windGain.gain.value = 0.055;
  wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(bus);
  wind.start(now, Math.random() * 0.9);
  sources.push(wind); nodes.push(windFilter, windGain);
  // 慢速 LFO 推动低通滤波器，形成潮汐般明暗变化，不改变总音量。
  const lfo = audioCtx.createOscillator(), sweepDepth = audioCtx.createGain();
  lfo.type = 'sine'; lfo.frequency.value = 0.052 + index * 0.007; sweepDepth.gain.value = 120 + index * 22;
  lfo.connect(sweepDepth); sweepDepth.connect(bodyFilter.frequency); lfo.start(now);
  sources.push(lfo); nodes.push(sweepDepth);
  ambience = { bus, sources, nodes };
};

const startAmbience = (stageNo) => {
  try {
    const parsed = Math.floor(Number(stageNo));
    ambienceStage = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    if (!enabledFlag || !init()) return;
    stopAmbientNodes(0.18);
    buildAmbient(ambienceStage);
  } catch (err) {
    stopAmbientNodes(0.05);
  }
};

const stopAmbience = () => {
  ambienceStage = null;
  try { stopAmbientNodes(0.7); } catch (err) {}
};

const setEnabled = (next) => {
  enabledFlag = Boolean(next);
  try {
    if (!audioCtx) return enabledFlag;
    if (!enabledFlag) {
      // 关闭时收掉氛围与在鸣声部，再挂起上下文，确保彻底静音。
      stopAmbientNodes(0.08);
      for (const voice of [...activeVoices]) finishVoice(voice);
      ctxCall('suspend');
    } else {
      ctxCall('resume');
      if (ambienceStage !== null) startAmbience(ambienceStage);
    }
  } catch (err) {}
  return enabledFlag;
};

const setVolume = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return volume;
  volume = clamp(value, 0, 1);
  if (audioCtx && masterGain) {
    try {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(volume, now, 0.025);
    } catch (err) {}
  }
  return volume;
};

const play = (name, opts) => {
  if (!enabledFlag || typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(SOUNDS, name)) return;
  try {
    const options = opts && typeof opts === 'object' ? opts : {};
    if (!init()) return;
    if (!enabledFlag || !audioCtx) return;
    const hasPitch = typeof options.pitch === 'number' && Number.isFinite(options.pitch);
    const pitch = hasPitch ? clamp(options.pitch, 0.5, 2) : rand(0.94, 1.06);
    const gain = clamp(num(options.gain, 1), 0, 2);
    const pan = clamp(num(options.pan, 0), -1, 1);
    if (gain <= 0) return;
    const nowMs = Date.now();
    if (THROTTLED.has(name) && nowMs - (lastPlayed.get(name) || 0) < THROTTLE_MS) return;
    const voice = makeVoice({ name, pitch, gain, pan, wet: WET[name] || 0 });
    if (!voice) return;
    lastPlayed.set(name, nowMs);
    SOUNDS[name](voice, { pitch, gain, pan });
  } catch (err) {
    // 音频绝不影响游戏主循环：任何异常都吞掉。
  }
};

export const Sfx = {
  init,
  setEnabled,
  get enabled() {
    return enabledFlag;
  },
  setVolume,
  play,
  startAmbience,
  stopAmbience,
};
export default Sfx;
