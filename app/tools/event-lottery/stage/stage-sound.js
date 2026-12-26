/**
 * ToolVerse Event Lottery — Procedural Web Audio Sound Engine (v2 Cinema & Foley Edition)
 * Zero external audio files, zero CDN dependencies, PA-safe master compressor.
 *
 * Studio Routing:
 *   - dryBus  : crisp transients, 8-bit chiptune, tight sub-bass
 *   - roomBus : procedural 0.72s metallic/studio room ConvolverNode (mecha, vault, drums, balls)
 *   - hallBus : procedural 2.75s stereo deep-space / concert hall ConvolverNode (cosmic, kinetic, choir)
 *   - driveBus: soft-clip tanh WaveShaperNode for warm cinema brass, mecha steel & racing grit
 *   - master -> DynamicsCompressorNode (-12dB / 6:1) -> AnalyserNode -> destination
 *
 * Covers all 12 themes with distinct musical keys, foley primitives, acoustic spaces & reveal fanfares:
 *   classic, A, B, C, D, E, F, G, H (魔動召喚機甲), I (像素極速賽車), J (萬象凝聚), M (紅包漫天)
 */

const LYDIAN_FS = [369.99, 415.30, 466.16, 523.25, 554.37, 622.25, 698.46, 739.99]; // F# G# A# C C# D# F F#
const KINETIC_EB = [311.13, 392.00, 466.16, 587.33, 622.25, 698.46, 880.00, 932.33]; // EbMaj9#11

export const SOUND_THEMES = {
  classic: {
    label: '1 · 經典舞台',
    key: 'G 大調・廣播電鋼琴',
    style: '木質馬林巴滾輪漸慢 ＋ 溫潤電鋼琴廣播和弦',
    cues: ['木質滾輪', '高速旋轉', '減速鎖定', '溫潤揭曉'],
  },
  A: {
    label: '2 · 星際姓名矩陣',
    key: 'F# Lydian・3D 全像聲納',
    style: '立體聲全像聲納 ＋ 晶體數據流 ＋ 三連鎖定音 ＋ 玻璃和聲',
    cues: ['全像啟動', '3D 聲納掃描', '數據鎖定', '星芒全像'],
  },
  B: {
    label: '3 · 黑金典藏卡牌',
    key: 'BbMaj9・爵士貴賓廳',
    style: '真實紙牌交錯洗牌 ＋ 絲絨滑動 ＋ 雙重低音心跳 ＋ 爵士金豎琴',
    cues: ['真實洗牌', '金箔展扇', '低音心跳', '翻牌爵士'],
  },
  C: {
    label: '4 · 透明樂透機',
    key: 'G 大調・綜藝實境',
    style: '壓克力氣室風聲 ＋ 立體聲空心彩球彈跳 ＋ 氣壓吸管 ＋ 綜藝馬林巴',
    cues: ['氣室鼓風', '空心球碰撞', '吸管抽球', '啵聲開獎'],
  },
  D: {
    label: '5 · 像素扭蛋機',
    key: 'C 大調・純乾 8-bit NES',
    style: '零殘響純正 8-bit 轉鈕齒輪 ＋ 復古掉蛋滑音 ＋ 雙聲部紅白機凱旋曲',
    cues: ['8-bit 轉鈕', '掉蛋滑音', '轉蛋彈開', '紅白機凱旋'],
  },
  E: {
    label: '6 · 宇宙星際穿梭',
    key: 'D 小→D 大調・IMAX 交響太空',
    style: '深空 36Hz 黑洞低鳴 ＋ 3D 都卜勒星流 ＋ 110ms 真空靜止 ＋ 漢斯季默 BRAAAM',
    cues: ['深空引力吸氣', '曲速星流轟鳴', '真空奇點靜止', '超新星 BRAAAM'],
  },
  F: {
    label: '7 · 金庫解鎖',
    key: 'C 小→C 大調・重型鋼鐵金庫',
    style: '黃銅轉盤細齒 ＋ 三段重鎖卡榫 ＋ 四支鋼栓重擊 ＋ 高壓蒸氣洩壓 ＋ 管弦低銅管',
    cues: ['黃銅三段密碼', '四重鋼栓收回', '高壓蒸氣洩壓', '重門低銅管'],
  },
  G: {
    label: '8 · 萬人光牆',
    key: 'A 小→A 大調・電音體育場',
    style: '電子脈衝跑馬燈 ＋ 立體聲雷射橫掃 ＋ 演唱會小鼓滾奏 ＋ EDM 場館 Drop',
    cues: ['脈衝光點', '雷射掃射', '小鼓滾奏', 'EDM 場館 Drop'],
  },
  H: {
    label: '9 · 魔動召喚機甲',
    key: 'E 多利亞→E 大調・超級機器人',
    style: '遠古魔動陣人聲共鳴 ＋ 重鋼裝甲咬合 ＋ 液壓伺服馬達 ＋ 巨機落地 ＋ 爐心光束銅管',
    cues: ['01 魔動聖陣', '02 巨臉裝甲鎖定', '03 液壓變形落地', '04 爐心光束凱旋'],
  },
  I: {
    label: '10 · 像素極速賽車',
    key: 'F 大調・16-bit 街機競速',
    style: 'F1 三紅一綠起跑燈 ＋ 四檔真實換檔引擎 ＋ 超車風切與甩尾 ＋ 方格旗號角',
    cues: ['三紅一綠燈', '四檔換檔衝刺', '甩尾終點快門', '方格旗號角'],
  },
  J: {
    label: '11 · 萬象凝聚',
    key: 'EbMaj9#11・機場動態雕塑',
    style: '立體聲懸浮金屬球風鈴波浪 ＋ 鋼片琴獎品顯影 ＋ 晶塵散射 ＋ 精品大廳和聲',
    cues: ['金屬球風鈴波', '獎品鋼片琴', '金塵晶爆', '精品大廳和弦'],
  },
  M: {
    label: '12 · 紅包漫天',
    key: 'D 五聲音階・台灣尾牙喜慶',
    style: '熱鬧堂鼓與拍板節奏 ＋ 壓軸大鼓重擊 ＋ 紙封撕開 ＋ 立體金幣叮噹 ＋ 大鑼五聲',
    cues: ['堂鼓紅包飛舞', '壓軸大鼓', '撕封拆紅包', '大鑼金幣雨'],
  },
};

export function createStageSound(initial = {}) {
  let ctx = null;
  let master = null;
  let dryBus = null;
  let roomBus = null;
  let hallBus = null;
  let driveBus = null;
  let compressor = null;
  let analyser = null;
  let noiseBuf = null;
  let roomIR = null;
  let hallIR = null;
  let roomConv = null;
  let hallConv = null;
  let hallHP = null;

  let enabled = initial.enabled !== false;
  let volume = clampNum(initial.volume ?? 0.75, 0, 1);
  const activeNodes = new Set();
  const stateListeners = new Set();

  let dirty = false;
  let round = null;
  let lastPingAt = 0;

  function clampNum(v, lo, hi) {
    return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
  }

  function emitState() {
    const info = getStatus();
    for (const fn of stateListeners) {
      try { fn(info); } catch {}
    }
  }

  // Deterministic PRNG for noise & lush stereo impulse responses
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return ((s >>> 0) / 4294967296) * 2 - 1;
    };
  }

  function buildImpulse(c, seconds, decay, lpMix, seed) {
    const sr = c.sampleRate;
    const len = Math.max(256, Math.floor(sr * seconds));
    const buf = c.createBuffer(2, len, sr);
    const rngL = makeRng(seed);
    const rngR = makeRng(seed ^ 0x9e3779b9);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      const rng = ch === 0 ? rngL : rngR;
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Early reflection burst + smooth exponential tail
        const env = Math.pow(1 - t, decay) * (i < sr * 0.025 ? 0.55 + 0.45 * (i / (sr * 0.025)) : 1);
        const white = rng();
        // Progressive high-frequency air absorption damping
        const damp = Math.min(0.94, lpMix + t * 0.35);
        prev = prev * damp + white * (1 - damp);
        data[i] = prev * env;
      }
    }
    return buf;
  }

  function mountReverbs() {
    if (!ctx || !master || typeof ctx.createConvolver !== 'function') return;
    try {
      // Sources fade for 25 ms. Detach their sends before mounting the next
      // convolvers, or their last samples will seed another long tail.
      if (roomConv) {
        roomBus.disconnect(); roomConv.disconnect();
        roomBus = ctx.createGain();
        roomBus.gain.value = 0.42;
      }
      if (hallConv) {
        hallBus.disconnect(); hallHP.disconnect(); hallConv.disconnect();
        hallBus = ctx.createGain();
        hallBus.gain.value = 0.55;
        hallBus.connect(hallHP);
      }
    } catch {}
    if (roomIR && roomBus) {
      roomConv = ctx.createConvolver();
      roomConv.buffer = roomIR;
      roomBus.connect(roomConv);
      roomConv.connect(master);
    }
    if (hallIR && hallBus && hallHP) {
      hallConv = ctx.createConvolver();
      hallConv.buffer = hallIR;
      hallHP.connect(hallConv);
      hallConv.connect(master);
    }
  }

  function makeDriveCurve(amount = 2.6) {
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
    }
    return curve;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();

      // Master PA-safe dynamics processor
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      master = ctx.createGain();
      master.gain.setValueAtTime(enabled ? volume * 0.62 : 0, ctx.currentTime);

      dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(1.0, ctx.currentTime);
      dryBus.connect(master);

      // Build reusable noise buffer (2.0s)
      const nLen = Math.floor(ctx.sampleRate * 2.0);
      noiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nCh = noiseBuf.getChannelData(0);
      const rng = makeRng(2463534242);
      for (let i = 0; i < nLen; i++) nCh[i] = rng();

      // Studio Room Bus (0.72s tight body for mecha clanks, vault bolts, drums)
      roomBus = ctx.createGain();
      roomBus.gain.setValueAtTime(0.42, ctx.currentTime);

      // Deep Space / Concert Hall Bus (2.75s lush stereo shimmer for Cosmic, Kinetic, Arcane)
      hallBus = ctx.createGain();
      hallBus.gain.setValueAtTime(0.55, ctx.currentTime);

      if (typeof ctx.createConvolver === 'function') {
        roomIR = buildImpulse(ctx, 0.72, 2.8, 0.35, 13371);
        hallIR = buildImpulse(ctx, 2.75, 2.35, 0.52, 88421);
        hallHP = ctx.createBiquadFilter();
        hallHP.type = 'highpass';
        hallHP.frequency.setValueAtTime(140, ctx.currentTime);
        hallBus.connect(hallHP);
        mountReverbs();
      } else {
        roomBus.connect(master);
        hallBus.connect(master);
      }

      // Analog Warm Saturation Bus (WaveShaper -> gentle LP -> master + slight room)
      driveBus = ctx.createGain();
      driveBus.gain.setValueAtTime(0.85, ctx.currentTime);
      if (typeof ctx.createWaveShaper === 'function') {
        const shaper = ctx.createWaveShaper();
        shaper.curve = makeDriveCurve(2.8);
        shaper.oversample = '2x';
        const driveLP = ctx.createBiquadFilter();
        driveLP.type = 'lowpass';
        driveLP.frequency.setValueAtTime(5200, ctx.currentTime);
        driveBus.connect(shaper);
        shaper.connect(driveLP);
        driveLP.connect(master);
      } else {
        driveBus.connect(master);
      }

      if (typeof ctx.createAnalyser === 'function') {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        master.connect(compressor);
        compressor.connect(analyser);
        analyser.connect(ctx.destination);
      } else {
        master.connect(compressor);
        compressor.connect(ctx.destination);
      }

      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', emitState);
      }
      emitState();
      return ctx;
    } catch {
      // Never reuse a partially initialized audio graph.
      if (ctx) ctx.close().catch(() => {});
      ctx = master = roomConv = hallConv = hallHP = analyser = null;
      return null;
    }
  }

  function canPlay() {
    if (!enabled) return false;
    const c = ensureContext();
    if (!c) return false;
    return c.state === 'running';
  }

  function track(node, endSec) {
    dirty = true;
    activeNodes.add(node);
    const cleanup = () => activeNodes.delete(node);
    if ('onended' in node) node.onended = cleanup;
    if (endSec && typeof node.stop === 'function') {
      try { node.stop(endSec + 0.03); } catch {}
    }
    return node;
  }

  // Stereo routing helper with independent dry / room / hall / drive sends
  function connectOut(srcNode, { pan = 0, panTo = null, delay = 0, dur = 0.2, dry = 1, room = 0, hall = 0, drive = 0 } = {}) {
    const c = ctx;
    let out = srcNode;
    if (typeof c.createStereoPanner === 'function' && (pan !== 0 || panTo !== null)) {
      const p = c.createStereoPanner();
      const t0 = c.currentTime + delay;
      p.pan.setValueAtTime(clampNum(pan, -1, 1), t0);
      if (panTo !== null) {
        p.pan.linearRampToValueAtTime(clampNum(panTo, -1, 1), t0 + Math.max(0.02, dur));
      }
      srcNode.connect(p);
      out = p;
    }
    if (dry > 0) {
      if (dry === 1) out.connect(dryBus);
      else {
        const g = c.createGain();
        g.gain.setValueAtTime(dry, c.currentTime + delay);
        out.connect(g); g.connect(dryBus);
      }
    }
    if (room > 0 && roomBus) {
      const g = c.createGain();
      g.gain.setValueAtTime(room, c.currentTime + delay);
      out.connect(g); g.connect(roomBus);
    }
    if (hall > 0 && hallBus) {
      const g = c.createGain();
      g.gain.setValueAtTime(hall, c.currentTime + delay);
      out.connect(g); g.connect(hallBus);
    }
    if (drive > 0 && driveBus) {
      const g = c.createGain();
      g.gain.setValueAtTime(drive, c.currentTime + delay);
      out.connect(g); g.connect(driveBus);
    }
  }

  // =========================================================================
  // Core & Foley Synthesis Primitives
  // =========================================================================

  function tone({
    type = 'sine',
    freq = 440,
    freqTo = null,
    delay = 0,
    dur = 0.16,
    gain = 0.25,
    attack = 0.008,
    hold = 0,
    filterType = 'lowpass',
    filterHz = null,
    filterTo = null,
    q = 1,
    detune = 0,
    pan = 0,
    panTo = null,
    dry = 1,
    room = 0,
    hall = 0,
    drive = 0,
  }) {
    if (!canPlay()) return;
    const c = ctx;
    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.015, dur);
    const t1 = t0 + safeDur;

    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (freqTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t1);
    }
    if (detune) osc.detune.setValueAtTime(detune, t0);

    const env = c.createGain();
    const atkEnd = t0 + Math.min(attack, safeDur * 0.88);
    const holdEnd = Math.min(t1 - 0.006, atkEnd + Math.max(0, hold));
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), atkEnd);
    if (hold > 0 && holdEnd > atkEnd) {
      env.gain.setValueAtTime(Math.max(0.0002, gain), holdEnd);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    if (filterHz) {
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(Math.max(30, filterHz), t0);
      if (filterTo !== null) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(30, filterTo), t1);
      }
      flt.Q.setValueAtTime(q, t0);
      osc.connect(flt);
      flt.connect(env);
    } else {
      osc.connect(env);
    }

    connectOut(env, { pan, panTo, delay, dur: safeDur, dry, room, hall, drive });
    osc.start(t0);
    track(osc, t1);
  }

  function noise({
    delay = 0,
    dur = 0.14,
    gain = 0.2,
    attack = 0.006,
    hold = 0,
    filterType = 'bandpass',
    freq = 1400,
    freqTo = null,
    q = 2,
    pan = 0,
    panTo = null,
    dry = 1,
    room = 0,
    hall = 0,
    drive = 0,
  }) {
    if (!canPlay() || !noiseBuf) return;
    const c = ctx;
    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.012, dur);
    const t1 = t0 + safeDur;

    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(Math.max(35, freq), t0);
    if (freqTo !== null) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(35, freqTo), t1);
    }
    flt.Q.setValueAtTime(q, t0);

    const env = c.createGain();
    const atkEnd = t0 + Math.min(attack, safeDur * 0.88);
    const holdEnd = Math.min(t1 - 0.005, atkEnd + Math.max(0, hold));
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), atkEnd);
    if (hold > 0 && holdEnd > atkEnd) {
      env.gain.setValueAtTime(Math.max(0.0002, gain), holdEnd);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(flt);
    flt.connect(env);
    connectOut(env, { pan, panTo, delay, dur: safeDur, dry, room, hall, drive });
    src.start(t0, Math.random() * 0.8);
    track(src, t1);
  }

  function fmBell({
    carrier = 880,
    carrierTo = null,
    modRatio = 2.756,
    modIndex = 180,
    delay = 0,
    dur = 0.65,
    gain = 0.2,
    pan = 0,
    dry = 0.85,
    room = 0.15,
    hall = 0.35,
    drive = 0,
  }) {
    if (!canPlay()) return;
    const c = ctx;
    const t0 = c.currentTime + delay;
    const safeDur = Math.max(0.03, dur);
    const t1 = t0 + safeDur;

    const car = c.createOscillator();
    const mod = c.createOscillator();
    const modGain = c.createGain();
    const env = c.createGain();

    car.type = 'sine';
    mod.type = 'sine';
    car.frequency.setValueAtTime(Math.max(25, carrier), t0);
    if (carrierTo !== null) car.frequency.exponentialRampToValueAtTime(Math.max(25, carrierTo), t1);
    mod.frequency.setValueAtTime(Math.max(10, carrier * modRatio), t0);
    modGain.gain.setValueAtTime(Math.max(1, modIndex), t0);
    modGain.gain.exponentialRampToValueAtTime(1, t1);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    mod.connect(modGain);
    modGain.connect(car.frequency);
    car.connect(env);
    connectOut(env, { pan, delay, dur: safeDur, dry, room, hall, drive });

    car.start(t0);
    mod.start(t0);
    track(car, t1);
    track(mod, t1);
  }

  function subImpact({ delay = 0, freq = 132, endFreq = 34, dur = 0.52, gain = 0.5, room = 0.25, hall = 0.2, drive = 0.35 } = {}) {
    tone({ type: 'sine', freq, freqTo: endFreq, delay, dur, gain, attack: 0.003, dry: 1, room: room * 0.4, drive });
    tone({ type: 'triangle', freq: freq * 1.4, freqTo: endFreq * 1.1, delay, dur: dur * 0.5, gain: gain * 0.45, attack: 0.002, filterHz: 420, dry: 0.6, drive: drive * 1.2 });
    noise({ delay, dur: 0.14, gain: gain * 0.42, filterType: 'lowpass', freq: 680, freqTo: 110, q: 0.9, dry: 0.8, room, hall });
  }

  // ---- Signature Procedural Foley Instruments ----

  /** Forged steel armor / iron vault impact using inharmonic modal synthesis */
  function metalClang({ baseHz = 290, dur = 0.48, gain = 0.3, delay = 0, pan = 0, heavy = 1, hall = 0.15 } = {}) {
    if (!canPlay()) return;
    // Steel plate inharmonic modal ratios (higher modes damp faster)
    const ratios = [1.0, 1.414, 1.732, 2.27, 2.91, 3.84];
    ratios.forEach((r, idx) => {
      const mDur = dur / (1 + idx * 0.45);
      const mGain = (gain * 0.32) / (1 + idx * 0.35);
      tone({
        type: idx % 2 === 0 ? 'square' : 'triangle',
        freq: baseHz * r,
        freqTo: baseHz * r * (0.985 - idx * 0.003),
        delay,
        dur: Math.max(0.05, mDur),
        gain: mGain,
        attack: 0.002,
        filterType: 'bandpass',
        filterHz: baseHz * r,
        q: 6 + idx * 2,
        pan,
        dry: 0.75,
        room: 0.7,
        hall,
        drive: 0.45 * heavy,
      });
    });
    // Hard metal-on-metal transient strike crack
    noise({
      delay,
      dur: 0.028,
      gain: gain * 0.85,
      attack: 0.001,
      filterType: 'bandpass',
      freq: 3100,
      freqTo: 1650,
      q: 2.2,
      pan,
      dry: 0.8,
      room: 0.65,
      drive: 0.5,
    });
    // Heavy chassis low-mid punch
    tone({
      type: 'sine',
      freq: Math.max(70, baseHz * 0.48),
      freqTo: Math.max(36, baseHz * 0.19),
      delay,
      dur: Math.min(0.24, dur * 0.65),
      gain: gain * 0.9 * heavy,
      attack: 0.002,
      pan,
      dry: 0.9,
      room: 0.35,
      drive: 0.4,
    });
  }

  /** Hydraulic / Electric Mecha Servo Motor (FM gear teeth + resonant hydraulic whine) */
  function servoMotor({ startHz = 180, endHz = 560, dur = 0.42, gain = 0.24, delay = 0, pan = 0, panTo = null, gearHz = 44 } = {}) {
    if (!canPlay()) return;
    const c = ctx;
    const t0 = c.currentTime + delay;
    const t1 = t0 + Math.max(0.06, dur);

    // Layer 1: FM motorized gear whine (carrier sweeps while low-freq mod creates audible teeth rattle)
    const car = c.createOscillator();
    const mod = c.createOscillator();
    const modGain = c.createGain();
    const bp = c.createBiquadFilter();
    const env = c.createGain();

    car.type = 'sawtooth';
    mod.type = 'square';
    car.frequency.setValueAtTime(Math.max(40, startHz), t0);
    car.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), t1);
    mod.frequency.setValueAtTime(gearHz, t0);
    mod.frequency.exponentialRampToValueAtTime(Math.max(18, gearHz * (endHz / startHz) * 0.8), t1);
    modGain.gain.setValueAtTime(startHz * 0.32, t0);
    modGain.gain.exponentialRampToValueAtTime(Math.max(12, endHz * 0.22), t1);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.max(120, startHz * 2.4), t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, endHz * 2.6), t1);
    bp.Q.setValueAtTime(3.2, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.04, dur * 0.2));
    env.gain.setValueAtTime(gain * 0.85, t1 - Math.min(0.05, dur * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    mod.connect(modGain);
    modGain.connect(car.frequency);
    car.connect(bp);
    bp.connect(env);
    connectOut(env, { pan, panTo, delay, dur, dry: 0.7, room: 0.55, drive: 0.65 });

    car.start(t0);
    mod.start(t0);
    track(car, t1);
    track(mod, t1);

    // Layer 2: Narrow resonant fluid/air whine following the motor
    noise({
      delay,
      dur,
      gain: gain * 0.55,
      attack: 0.03,
      filterType: 'bandpass',
      freq: startHz * 4.5,
      freqTo: endHz * 4.2,
      q: 6.5,
      pan,
      panTo,
      dry: 0.6,
      room: 0.5,
    });
  }

  /** Rapid mechanical ratchet teeth + final bolt lock */
  function ratchetGear({ count = 6, step = 0.042, baseHz = 1800, endHz = 3200, gain = 0.22, delay = 0, pan = 0, lock = true } = {}) {
    if (!canPlay()) return;
    for (let i = 0; i < count; i++) {
      const f = baseHz + ((endHz - baseHz) * i) / Math.max(1, count - 1);
      const d = delay + i * step;
      noise({ delay: d, dur: 0.016, gain: gain * 0.85, attack: 0.001, filterType: 'bandpass', freq: f, q: 5.5, pan, dry: 0.85, room: 0.45 });
      tone({ type: 'square', freq: f * 0.35, freqTo: f * 0.22, delay: d, dur: 0.02, gain: gain * 0.32, attack: 0.001, filterHz: f, pan, dry: 0.7, drive: 0.4 });
    }
    if (lock) {
      metalClang({ baseHz: 340, dur: 0.22, gain: gain * 1.1, delay: delay + count * step + 0.01, pan, heavy: 0.85 });
    }
  }

  /** Pressurized pneumatic piston / steam valve exhaust */
  function hydraulicHiss({ dur = 0.48, gain = 0.24, startHz = 4600, endHz = 950, delay = 0, pan = 0 } = {}) {
    if (!canPlay()) return;
    // Metallic valve pop transient
    noise({ delay, dur: 0.018, gain: gain * 1.1, attack: 0.001, filterType: 'bandpass', freq: 2400, q: 4, pan, dry: 0.9, room: 0.5 });
    // High-pressure dual-band steam hiss
    noise({ delay: delay + 0.01, dur, gain, attack: 0.012, filterType: 'bandpass', freq: startHz, freqTo: endHz, q: 1.8, pan, dry: 0.75, room: 0.6, hall: 0.15 });
    noise({ delay: delay + 0.015, dur: dur * 0.85, gain: gain * 0.55, attack: 0.02, filterType: 'highpass', freq: 3400, freqTo: 1800, q: 1, pan: -pan * 0.4, dry: 0.6, room: 0.5 });
  }

  /** Colossal IMAX Hans Zimmer BRAAAM / Heroic Cinema Brass Wall */
  function cinemaBraaam({
    rootHz = 73.42, // D2 default
    chordRatios = [1, 1.5, 2, 2.5, 3, 4], // power/major heroic voicing
    dur = 2.1,
    attack = 0.065,
    gain = 0.24,
    delay = 0,
    brightness = 2400,
    hall = 0.8,
    drive = 0.85,
  } = {}) {
    if (!canPlay()) return;
    // Sub-octave cinema rumble foundation
    tone({
      type: 'sine',
      freq: Math.max(28, rootHz * 0.5),
      freqTo: Math.max(26, rootHz * 0.49),
      delay,
      dur: dur * 1.05,
      gain: gain * 1.65,
      attack: attack * 0.6,
      hold: dur * 0.35,
      dry: 1,
      drive: 0.35,
    });
    // Wide stereo detuned brass choir
    const detunes = [-20, -9, 0, 9, 20];
    const pans = [-0.82, -0.4, 0, 0.4, 0.82];
    chordRatios.forEach((ratio, rIdx) => {
      const voiceGain = (gain * 0.28) / (1 + rIdx * 0.25);
      // 2 stereo voices per chord tone for massive width without CPU overload
      const pair = rIdx === 0 ? [0, 2, 4] : [rIdx % 2 === 0 ? 1 : 0, rIdx % 2 === 0 ? 3 : 4];
      pair.forEach(vi => {
        tone({
          type: 'sawtooth',
          freq: rootHz * ratio,
          delay: delay + rIdx * 0.008,
          dur,
          gain: voiceGain,
          attack,
          hold: dur * 0.32,
          detune: detunes[vi],
          filterType: 'lowpass',
          filterHz: Math.min(brightness, 260 + rIdx * 90),
          filterTo: Math.min(4600, brightness * (1 + rIdx * 0.12)),
          q: 1.3,
          pan: pans[vi],
          dry: 0.45,
          room: 0.25,
          hall,
          drive,
        });
      });
    });
  }

  /** Lush shimmering stereo space/celestial pad */
  function cosmicPad({ freqs = [146.83, 220, 293.66], dur = 2.0, attack = 0.35, gain = 0.14, delay = 0, filterFrom = 380, filterTo = 2200, hall = 0.9 } = {}) {
    if (!canPlay()) return;
    freqs.forEach((f, i) => {
      [-9, 9].forEach((dt, side) => {
        tone({
          type: 'sawtooth',
          freq: f,
          delay: delay + i * 0.025,
          dur,
          gain: gain / freqs.length,
          attack,
          hold: dur * 0.25,
          detune: dt,
          filterType: 'lowpass',
          filterHz: filterFrom,
          filterTo,
          q: 1.2,
          pan: side === 0 ? -0.65 : 0.65,
          dry: 0.28,
          hall,
        });
      });
    });
  }

  /** Mystical Arcane Vowel Formant Choir (for H Act 01 Magic Circle) */
  function formantChoir({ freqs = [164.81, 246.94, 329.63], dur = 1.4, gain = 0.18, delay = 0 } = {}) {
    if (!canPlay()) return;
    const formants = [660, 1220]; // "Aah / Ooh" sacred resonant peaks
    freqs.forEach((f, idx) => {
      formants.forEach((fm, fi) => {
        tone({
          type: 'sawtooth',
          freq: f,
          delay: delay + idx * 0.03,
          dur,
          gain: (gain * (fi === 0 ? 0.65 : 0.4)) / freqs.length,
          attack: 0.22,
          hold: dur * 0.3,
          detune: fi === 0 ? -6 : 6,
          filterType: 'bandpass',
          filterHz: fm,
          filterTo: fm * 1.18,
          q: 4.5,
          pan: idx % 2 === 0 ? -0.5 : 0.5,
          dry: 0.35,
          hall: 0.85,
        });
      });
    });
  }

  /** 3D Stereo Doppler Flyby (for E Star-Streaks & I Racing Overtake) */
  function dopplerWhoosh({ dur = 0.36, gain = 0.2, panFrom = -0.9, panTo = 0.9, freqPeak = 2400, delay = 0, hall = 0.45 } = {}) {
    if (!canPlay()) return;
    const c = ctx;
    const t0 = c.currentTime + delay;
    const mid = t0 + dur * 0.45;
    const t1 = t0 + dur;

    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(Math.max(180, freqPeak * 0.25), t0);
    flt.frequency.exponentialRampToValueAtTime(freqPeak, mid);
    flt.frequency.exponentialRampToValueAtTime(Math.max(140, freqPeak * 0.18), t1);
    flt.Q.setValueAtTime(2.6, t0);

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, mid);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(flt);
    flt.connect(env);
    connectOut(env, { pan: panFrom, panTo, delay, dur, dry: 0.75, hall });
    src.start(t0, Math.random() * 0.9);
    track(src, t1);
  }

  /** Playing Card Crisp Riffle Snap (for B Black-Gold Cards) */
  function cardSnap({ delay = 0, pan = 0, gain = 0.18, pitch = 3000 } = {}) {
    noise({ delay, dur: 0.022, gain, attack: 0.001, filterType: 'bandpass', freq: pitch, freqTo: pitch * 0.65, q: 2.5, pan, dry: 0.9, room: 0.3 });
    tone({ type: 'triangle', freq: 240, freqTo: 110, delay, dur: 0.024, gain: gain * 0.45, attack: 0.001, pan, dry: 0.8 });
  }

  /** Hollow Acrylic / Ping-Pong Lottery Ball Pop (for C Lottery Machine) */
  function plasticBallPop({ freq = 720, delay = 0, pan = 0, gain = 0.14 } = {}) {
    // Classic hollow ping-pong cavity upward chirp + micro click
    tone({ type: 'sine', freq: freq * 0.72, freqTo: freq * 1.18, delay, dur: 0.036, gain, attack: 0.002, pan, dry: 0.85, room: 0.4 });
    noise({ delay, dur: 0.01, gain: gain * 0.4, attack: 0.001, filterType: 'highpass', freq: 3200, pan, dry: 0.8 });
  }

  /** Electronic Concert Arena Laser Zap (for G Light Wall) */
  function laserZap({ startHz = 2800, endHz = 260, dur = 0.18, gain = 0.15, delay = 0, pan = 0, panTo = null } = {}) {
    tone({ type: 'sawtooth', freq: startHz, freqTo: endHz, delay, dur, gain, attack: 0.003, filterHz: 3800, q: 2.5, pan, panTo, dry: 0.75, hall: 0.45 });
  }

  /** Chinese Banquet Tanggu Drum (堂鼓, for M Fortune Rain) */
  function tangguDrum({ freq = 175, dur = 0.28, gain = 0.36, delay = 0, pan = 0 } = {}) {
    tone({ type: 'sine', freq, freqTo: freq * 0.52, delay, dur, gain, attack: 0.003, pan, dry: 0.9, room: 0.55, drive: 0.25 });
    tone({ type: 'triangle', freq: freq * 1.55, freqTo: freq * 0.88, delay, dur: dur * 0.45, gain: gain * 0.4, attack: 0.002, pan, dry: 0.7, room: 0.5 });
    noise({ delay, dur: 0.035, gain: gain * 0.42, attack: 0.001, filterType: 'bandpass', freq: 1150, q: 1.8, pan, dry: 0.8, room: 0.45 });
  }

  /** Authentic Chinese Opera / Banquet Brass Gong (大鑼, for M Reveal) */
  function chineseGong({ baseHz = 185, dur = 2.1, gain = 0.26, delay = 0 } = {}) {
    const partials = [1.0, 1.31, 1.68, 2.09, 2.63, 3.31, 4.18];
    partials.forEach((r, idx) => {
      // Classic Chinese gong slight pitch rise/bloom right after strike
      tone({
        type: idx < 2 ? 'triangle' : 'sine',
        freq: baseHz * r * 0.96,
        freqTo: baseHz * r * (idx < 3 ? 1.03 : 0.99),
        delay: delay + idx * 0.006,
        dur: dur * (1 - idx * 0.08),
        gain: (gain * 0.34) / (1 + idx * 0.28),
        attack: 0.025 + idx * 0.008,
        pan: idx % 2 === 0 ? -0.35 : 0.35,
        dry: 0.5,
        room: 0.45,
        hall: 0.75,
        drive: 0.45,
      });
    });
    // Shimmering metallic wash bloom
    noise({ delay: delay + 0.01, dur: dur * 0.75, gain: gain * 0.42, attack: 0.04, filterType: 'bandpass', freq: 1800, freqTo: 3600, q: 1.1, dry: 0.45, hall: 0.85, drive: 0.3 });
  }

  /** Metallic Gold Coin Clink (for M Fortune Rain) */
  function coinClink({ freq = 3400, delay = 0, pan = 0, gain = 0.14 } = {}) {
    fmBell({ carrier: freq, modRatio: 1.47, modIndex: 420, delay, dur: 0.24, gain, pan, dry: 0.8, room: 0.45, hall: 0.2 });
    tone({ type: 'sine', freq: freq * 1.5, delay: delay + 0.012, dur: 0.16, gain: gain * 0.45, attack: 0.002, pan, dry: 0.7, room: 0.4 });
  }

  /** Pure 100% Dry 8-bit/16-bit Chip Note (for D & I) */
  function chip({ type = 'square', freq = 440, freqTo = null, delay = 0, dur = 0.12, gain = 0.15, filterHz = 3600, pan = 0 } = {}) {
    tone({ type, freq, freqTo, delay, dur, gain, attack: 0.002, hold: dur * 0.55, filterHz, pan, dry: 1, room: 0, hall: 0, drive: 0 });
  }

  function chord(notes, { type = 'triangle', dur = 0.85, gain = 0.14, stagger = 0.045, filterHz = 3600, room = 0.2, hall = 0.35, drive = 0 } = {}) {
    notes.forEach((f, idx) => {
      const pan = notes.length > 1 ? -0.55 + (1.1 * idx) / (notes.length - 1) : 0;
      tone({ type, freq: f, delay: idx * stagger, dur, gain, attack: 0.012, filterHz, pan, dry: 0.75, room, hall, drive });
    });
  }

  // =========================================================================
  // Per-Theme Cue Engines (12 Distinct Sonic Worlds)
  // =========================================================================

  function fireOnce(key, fn) {
    if (!round || round.fired.has(key)) return;
    round.fired.add(key);
    if (!round.seeking) fn();
  }

  function tickEvery(key, minGapMs, fn) {
    if (!round || round.seeking) return;
    const now = performance.now();
    const prev = round.timers[key] || 0;
    if (now - prev >= minGapMs) {
      round.timers[key] = now;
      fn();
    }
  }

  function playCueByTheme(theme, p, waiting) {
    if (waiting) {
      // Theme-specific subtle suspense pulse during semi-auto hold
      const gap = theme === 'H' ? 760 : theme === 'E' ? 1150 : theme === 'B' ? 840 : theme === 'M' ? 720 : 960;
      tickEvery('holdPulse', gap, () => {
        if (theme === 'H') {
          // Mecha reactor idling heartbeat + slight servo hum
          tone({ type: 'sine', freq: 82.4, freqTo: 123.5, dur: 0.34, gain: 0.14, attack: 0.06, dry: 0.8, room: 0.35, drive: 0.3 });
          tone({ type: 'triangle', freq: 329.63, dur: 0.16, gain: 0.05, delay: 0.08, hall: 0.5 });
        } else if (theme === 'E') {
          // Deep-space pulsing gravity sub-breath
          tone({ type: 'sine', freq: 55, freqTo: 73.42, dur: 0.85, gain: 0.16, attack: 0.25, dry: 0.8, hall: 0.65 });
        } else if (theme === 'B') {
          // VIP tense double heartbeat (lub-dub)
          tone({ type: 'sine', freq: 72, freqTo: 42, dur: 0.16, gain: 0.22, attack: 0.008, dry: 0.9, room: 0.3 });
          tone({ type: 'sine', freq: 64, freqTo: 38, delay: 0.19, dur: 0.14, gain: 0.15, attack: 0.008, dry: 0.9, room: 0.3 });
        } else if (theme === 'D' || theme === 'I') {
          chip({ type: 'square', freq: 330, dur: 0.055, gain: 0.075, filterHz: 1800 });
        } else if (theme === 'M') {
          tangguDrum({ freq: 145, dur: 0.18, gain: 0.14 });
        } else if (theme === 'F') {
          // Vault ticking tension
          noise({ dur: 0.018, gain: 0.12, filterType: 'bandpass', freq: 2600, q: 5, room: 0.45 });
        } else {
          tone({ type: 'sine', freq: 196, freqTo: 220, dur: 0.32, gain: 0.08, attack: 0.08, hall: 0.45 });
        }
      });
      return;
    }

    switch (theme) {
      // -----------------------------------------------------------------------
      // A · 星際姓名矩陣 (F# Lydian — 3D Holographic Sonar & Crystalline Telemetry)
      // -----------------------------------------------------------------------
      case 'A': {
        fireOnce('A_start', () => {
          cosmicPad({ freqs: [185.0, 277.18, 369.99], dur: 1.5, attack: 0.25, gain: 0.13, filterFrom: 420, filterTo: 2600, hall: 0.75 });
          dopplerWhoosh({ dur: 0.65, gain: 0.14, panFrom: -0.85, panTo: 0.85, freqPeak: 3200, hall: 0.55 });
        });
        if (p > 0.08 && p < 0.66) {
          tickEvery('A_sonar', 135, () => {
            const idx = Math.floor(p * 16) % LYDIAN_FS.length;
            const pan = Math.sin(p * Math.PI * 5.2) * 0.8;
            // Crisp holographic sonar ping + harmonic shimmer
            fmBell({ carrier: LYDIAN_FS[idx] * 2, modRatio: 1.5, modIndex: 95, dur: 0.26, gain: 0.085, pan, dry: 0.65, hall: 0.65 });
          });
        }
        if (p >= 0.64) {
          fireOnce('A_lock', () => {
            // Triple sci-fi telemetry target-lock chirps
            [739.99, 1108.73, 1479.98].forEach((f, i) => {
              tone({ type: 'sine', freq: f, delay: i * 0.075, dur: 0.14, gain: 0.14, attack: 0.004, pan: (i - 1) * 0.45, dry: 0.8, hall: 0.6 });
            });
            fmBell({ carrier: 1479.98, modRatio: 2.0, modIndex: 130, delay: 0.2, dur: 0.7, gain: 0.15, hall: 0.8 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // B · 黑金典藏卡牌 (BbMaj9 — Authentic Card Riffle, Velvet Slide, Heartbeat)
      // -----------------------------------------------------------------------
      case 'B': {
        if (p >= 0.04) {
          fireOnce('B_riffle1', () => {
            // Realistic 14-card bridge riffle cascade (accelerating micro paper snaps!)
            for (let i = 0; i < 14; i++) {
              const t = i * (0.042 - i * 0.0014);
              cardSnap({ delay: t, pan: -0.55 + (1.1 * i) / 13, gain: 0.15 + (i / 14) * 0.08, pitch: 2500 + (i % 4) * 420 });
            }
            // Crisp deck bridge square-up thud
            tone({ type: 'sine', freq: 140, freqTo: 65, delay: 0.56, dur: 0.09, gain: 0.22, attack: 0.003, room: 0.4 });
          });
        }
        if (p >= 0.28) {
          fireOnce('B_riffle2', () => {
            // Second tight cross-cut riffle + velvet table slide
            for (let i = 0; i < 12; i++) {
              cardSnap({ delay: i * 0.028, pan: 0.55 - (1.1 * i) / 11, gain: 0.17, pitch: 2800 + (i % 3) * 480 });
            }
            noise({ delay: 0.36, dur: 0.28, gain: 0.12, filterType: 'bandpass', freq: 1400, freqTo: 680, q: 1.5, pan: -0.4, panTo: 0.4, room: 0.4 });
          });
        }
        if (p >= 0.52) {
          fireOnce('B_fan', () => {
            // Sleek golden fan spread: BbMaj9 sparkling harp glissando + foil shimmer
            [466.16, 587.33, 698.46, 880.0, 1046.5, 1174.66].forEach((f, i) => {
              fmBell({ carrier: f, modRatio: 2.0, modIndex: 65, delay: i * 0.05, dur: 0.58, gain: 0.1, pan: -0.6 + i * 0.24, dry: 0.65, hall: 0.65 });
            });
          });
        }
        if (p >= 0.72) {
          fireOnce('B_heartbeat', () => {
            // Dramatic VIP casino double heartbeat before flip
            tone({ type: 'sine', freq: 82, freqTo: 40, dur: 0.18, gain: 0.32, attack: 0.005, dry: 1, room: 0.35 });
            tone({ type: 'sine', freq: 74, freqTo: 36, delay: 0.22, dur: 0.16, gain: 0.22, attack: 0.005, dry: 1, room: 0.35 });
            cardSnap({ delay: 0.42, pan: 0, gain: 0.24, pitch: 3600 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // C · 透明樂透機 (G Major — Swirling Acrylic Chamber & Hollow Ping-Pong Pops)
      // -----------------------------------------------------------------------
      case 'C': {
        fireOnce('C_blower', () => {
          // Continuous swirling acrylic-drum air current
          noise({ dur: 2.7, gain: 0.11, attack: 0.22, hold: 1.9, filterType: 'bandpass', freq: 340, freqTo: 680, q: 1.8, dry: 0.75, room: 0.45 });
        });
        if (p > 0.03 && p < 0.66) {
          tickEvery('C_balls', 68, () => {
            // Realistic hollow plastic ping-pong balls popping left & right in the chamber
            const pan = (Math.random() * 2 - 1) * 0.78;
            const freq = 520 + Math.random() * 640;
            plasticBallPop({ freq, pan, gain: 0.11 + Math.random() * 0.05 });
          });
        }
        if (p >= 0.65) {
          fireOnce('C_suction', () => {
            // Pneumatic vacuum tube THWOOOOP! sucking the winning ball upward
            tone({ type: 'sine', freq: 220, freqTo: 980, dur: 0.34, gain: 0.24, attack: 0.015, dry: 0.85, room: 0.45 });
            noise({ dur: 0.34, gain: 0.18, filterType: 'bandpass', freq: 650, freqTo: 3400, q: 3.8, dry: 0.8, room: 0.45 });
          });
        }
        if (p >= 0.84) {
          fireOnce('C_pop', () => {
            // Authentic hollow cork/tube eject POP! + quick bounce
            tone({ type: 'sine', freq: 320, freqTo: 1320, dur: 0.09, gain: 0.3, attack: 0.002, dry: 0.9, room: 0.45 });
            noise({ delay: 0.01, dur: 0.035, gain: 0.22, filterType: 'bandpass', freq: 1800, q: 2, dry: 0.9, room: 0.4 });
            plasticBallPop({ freq: 880, delay: 0.12, gain: 0.16 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // D · 像素扭蛋機 (100% Pure Dry 8-Bit NES Chiptune)
      // -----------------------------------------------------------------------
      case 'D': {
        if (p >= 0.04 && p < 0.48) {
          tickEvery('D_crank', 115, () => {
            // Tactile 8-bit mechanical knob ratchet (stepped square + 8-bit click)
            const f = 220 + Math.floor(p * 12) * 32;
            chip({ type: 'square', freq: f, freqTo: f * 0.68, dur: 0.048, gain: 0.13, filterHz: 2400 });
            chip({ type: 'triangle', freq: 110, freqTo: 75, delay: 0.02, dur: 0.035, gain: 0.14 });
          });
        }
        if (p >= 0.50) {
          fireOnce('D_drop', () => {
            // Classic NES falling whistle + bouncy pixel landing!
            chip({ type: 'square', freq: 784, freqTo: 164.8, dur: 0.24, gain: 0.17, filterHz: 3200 });
            chip({ type: 'triangle', freq: 196, freqTo: 65.4, delay: 0.22, dur: 0.12, gain: 0.26 });
            chip({ type: 'square', freq: 330, freqTo: 440, delay: 0.34, dur: 0.07, gain: 0.12 });
          });
        }
        if (p >= 0.815) {
          fireOnce('D_open', () => {
            // NES power-up capsule crack arpeggio (C-E-G-C-E-G)
            [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
              chip({ type: 'square', freq: f, delay: i * 0.042, dur: 0.085, gain: 0.14, filterHz: 3400 });
            });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // E · 宇宙星際穿梭 (IMAX Hans Zimmer D Minor -> D Major Epic Cosmic Grandeur!)
      // -----------------------------------------------------------------------
      case 'E': {
        // 0.00: Colossal Deep-Space Black-Hole Gravity Well + Reverse Suction Swell
        fireOnce('E_gravity', () => {
          // Subterranean D1 (36.7Hz) & A1 (55Hz) deep space rumble
          tone({ type: 'sine', freq: 36.71, freqTo: 41.2, dur: 2.2, gain: 0.38, attack: 0.25, hold: 1.2, dry: 1, drive: 0.3 });
          // Wide dark cosmic choir pad in 2.75s stereo cathedral space
          cosmicPad({ freqs: [73.42, 110.0, 146.83, 220.0], dur: 1.4, attack: 0.35, gain: 0.19, filterFrom: 220, filterTo: 1100, hall: 0.95 });
          // Reverse-cymbal gravity vacuum inhale (swells up into warp launch!)
          noise({ dur: 0.82, gain: 0.2, attack: 0.68, filterType: 'bandpass', freq: 240, freqTo: 1900, q: 2.6, dry: 0.55, hall: 0.85 });
        });

        // 0.17: Hyper-Space Warp Drive Engage (Massive Rising SuperSaw Turbine + Sub Throb)
        if (p >= 0.17) {
          fireOnce('E_warp', () => {
            subImpact({ freq: 110, endFreq: 36.7, dur: 0.55, gain: 0.44, hall: 0.55, drive: 0.45 });
            // Multi-voice stereo warp-engine choir ascending a full octave!
            [-18, -7, 7, 18].forEach((dt, i) => {
              tone({
                type: 'sawtooth',
                freq: 73.42 * (i < 2 ? 1 : 2),
                freqTo: 146.83 * (i < 2 ? 1 : 2),
                dur: 2.45,
                gain: 0.095,
                attack: 0.25,
                hold: 1.3,
                detune: dt,
                filterType: 'lowpass',
                filterHz: 320,
                filterTo: 3200,
                q: 1.8,
                pan: i % 2 === 0 ? -0.7 : 0.7,
                dry: 0.45,
                hall: 0.9,
                drive: 0.6,
              });
            });
            // Shimmering high interstellar harmonic fifth (A4 -> A5)
            tone({ type: 'sine', freq: 440, freqTo: 880, dur: 2.35, gain: 0.08, attack: 0.4, pan: -0.45, dry: 0.25, hall: 0.95 });
            tone({ type: 'sine', freq: 587.33, freqTo: 1174.66, dur: 2.35, gain: 0.075, attack: 0.45, pan: 0.45, dry: 0.25, hall: 0.95 });
          });
        }

        // 0.20–0.68: 3D Stereo Doppler Star-Streaks Whipping Past Your Ears!
        if (p >= 0.20 && p < 0.69) {
          tickEvery('E_starflyby', 290, () => {
            const dir = Math.random() > 0.5 ? 1 : -1;
            dopplerWhoosh({ dur: 0.34, gain: 0.16, panFrom: -0.92 * dir, panTo: 0.92 * dir, freqPeak: 1800 + p * 2200, hall: 0.65 });
          });
        }

        // 0.72: Singularity Collapse -> Cuts into Dramatic Vacuum Silence before 0.85!
        if (p >= 0.72) {
          fireOnce('E_singularity', () => {
            // Intense compressing inward whine that cuts dead at +0.46s (leaving crisp vacuum breath!)
            tone({ type: 'sine', freq: 1174.66, freqTo: 146.83, dur: 0.44, gain: 0.22, attack: 0.02, dry: 0.7, hall: 0.75 });
            noise({ dur: 0.42, gain: 0.18, attack: 0.3, filterType: 'bandpass', freq: 2800, freqTo: 180, q: 3.2, dry: 0.6, hall: 0.6 });
          });
        }

        // 0.85: SUPERNOVA BIG BANG + COLOSSAL HANS ZIMMER BRAAAM!
        if (p >= 0.85) {
          fireOnce('E_supernova', () => {
            subImpact({ freq: 135, endFreq: 32, dur: 0.85, gain: 0.56, room: 0.35, hall: 0.75, drive: 0.55 });
            // Colossal D-Major IMAX Cinema BRAAAM
            cinemaBraaam({ rootHz: 73.42, chordRatios: [1, 1.5, 2, 2.5, 3, 4], dur: 1.9, attack: 0.045, gain: 0.26, brightness: 3000, hall: 0.92, drive: 0.9 });
            // Wide sparkling cosmic stardust blast
            noise({ delay: 0.02, dur: 0.95, gain: 0.19, attack: 0.015, filterType: 'highpass', freq: 1800, freqTo: 5200, dry: 0.45, hall: 0.95 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // F · 金庫解鎖 (C Minor -> Grand C Major — Heavy Brass Tumbler, Iron Bolts & Steam)
      // -----------------------------------------------------------------------
      case 'F': {
        if (p < 0.35) {
          // Fine machined brass dial teeth ticking smoothly
          tickEvery('F_dial', 78, () => {
            noise({ dur: 0.014, gain: 0.11, attack: 0.001, filterType: 'bandpass', freq: 3100, q: 6.5, dry: 0.85, room: 0.45 });
            tone({ type: 'sine', freq: 1650, dur: 0.018, gain: 0.045, attack: 0.001, dry: 0.8, room: 0.35 });
          });
        }
        // Synced directly to vault dial stops [0.09, 0.22, 0.35] — unmistakable steel tumbler KACHINK!
        [0.09, 0.22, 0.35].forEach((stopM, idx) => {
          if (p >= stopM) {
            fireOnce('F_stop_' + idx, () => {
              metalClang({ baseHz: 420 + idx * 85, dur: 0.22, gain: 0.26, pan: (idx - 1) * 0.35, heavy: 0.8 });
              tone({ type: 'triangle', freq: 523.25 * (1 + idx * 0.25), delay: 0.02, dur: 0.15, gain: 0.1, dry: 0.7, room: 0.4 });
            });
          }
        });
        // 0.38: 4 massive iron locking deadbolts sliding & slamming open!
        if (p >= 0.38) {
          fireOnce('F_bolts', () => {
            for (let i = 0; i < 4; i++) {
              const d = i * 0.125;
              const pan = i % 2 === 0 ? -0.5 : 0.5;
              servoMotor({ startHz: 140, endHz: 210, dur: 0.09, gain: 0.14, delay: d, pan, gearHz: 32 });
              metalClang({ baseHz: 215 - i * 14, dur: 0.28, gain: 0.32, delay: d + 0.05, pan, heavy: 1.15 });
            }
          });
        }
        // 0.52: Heavy seal crack + loud pressurized pneumatic steam release!
        if (p >= 0.52) {
          fireOnce('F_steam', () => {
            subImpact({ freq: 125, endFreq: 38, dur: 0.38, gain: 0.44, room: 0.55, drive: 0.45 });
            hydraulicHiss({ dur: 0.82, gain: 0.28, startHz: 4200, endHz: 780, delay: 0.02, pan: 0 });
          });
        }
        // 0.64: Colossal steel door groaning open + warm golden vault light brass swell
        if (p >= 0.64) {
          fireOnce('F_open', () => {
            servoMotor({ startHz: 68, endHz: 108, dur: 1.25, gain: 0.2, gearHz: 22 });
            cinemaBraaam({ rootHz: 65.41, chordRatios: [1, 1.5, 2, 2.5, 3], dur: 1.65, attack: 0.28, gain: 0.2, brightness: 1800, hall: 0.75, drive: 0.65 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // G · 萬人光牆 (A Minor -> A Major — EDM Concert Arena Laser & Snare Riser)
      // -----------------------------------------------------------------------
      case 'G': {
        if (p < 0.78) {
          // Pumping electronic stadium synth ticks decelerating smoothly with stereo spread
          const gap = 54 + p * p * 145;
          tickEvery('G_pulse', gap, () => {
            const notes = [440, 523.25, 659.25, 783.99, 880, 1046.5];
            const f = notes[Math.floor(Math.random() * notes.length)];
            const pan = (Math.random() * 2 - 1) * 0.85;
            tone({ type: 'sawtooth', freq: f, dur: 0.065, gain: 0.1, attack: 0.002, filterHz: 2600, q: 2.2, pan, dry: 0.8, hall: 0.45 });
          });
        }
        if (p >= 0.30) {
          fireOnce('G_lasers', () => {
            laserZap({ startHz: 2600, endHz: 320, dur: 0.22, gain: 0.14, pan: -0.85, panTo: 0.85 });
            laserZap({ startHz: 3100, endHz: 380, dur: 0.22, gain: 0.14, delay: 0.24, pan: 0.85, panTo: -0.85 });
          });
        }
        // 0.56: Live concert EDM snare-roll + pitch riser buildup!
        if (p >= 0.56) {
          fireOnce('G_riser', () => {
            for (let i = 0; i < 10; i++) {
              const d = i * (0.088 - i * 0.0045);
              noise({ delay: d, dur: 0.045, gain: 0.09 + i * 0.012, filterType: 'highpass', freq: 1400 + i * 220, dry: 0.85, room: 0.4 });
            }
            tone({ type: 'sawtooth', freq: 220, freqTo: 880, dur: 0.9, gain: 0.11, attack: 0.15, filterHz: 900, filterTo: 4200, hall: 0.6 });
          });
        }
        if (p >= 0.815) {
          fireOnce('G_lock', () => {
            laserZap({ startHz: 3400, endHz: 440, dur: 0.25, gain: 0.18, pan: -0.7, panTo: 0.7 });
            tone({ type: 'square', freq: 880, dur: 0.1, gain: 0.16, filterHz: 3200, dry: 0.85, hall: 0.5 });
            tone({ type: 'square', freq: 1318.5, delay: 0.08, dur: 0.28, gain: 0.18, filterHz: 3800, dry: 0.85, hall: 0.65 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // H · 魔動召喚機甲 (E Dorian -> Heroic E Major — TRUE Heavy Steel Mecha + Arcane!)
      // -----------------------------------------------------------------------
      case 'H': {
        // ACT 01 (0.00): 魔動召喚陣展開 — Sacred Arcane Choir + Subterranean Earth Quake + Golden Runes
        fireOnce('H_act1_circle', () => {
          // Deep ground-summoning earth rumble (E1 = 41.2Hz)
          tone({ type: 'sine', freq: 41.2, freqTo: 55.0, dur: 1.3, gain: 0.34, attack: 0.15, dry: 1, drive: 0.35 });
          // Mystical ancient summoning choir (E Dorian resonant vowel formants)
          formantChoir({ freqs: [164.81, 246.94, 329.63, 369.99], dur: 1.25, gain: 0.22 });
          // Rotating golden rune chimes circling L -> R
          [659.25, 739.99, 987.77, 1318.51].forEach((f, i) => {
            fmBell({ carrier: f, modRatio: 2.0, modIndex: 110, delay: i * 0.14, dur: 0.62, gain: 0.095, pan: -0.7 + i * 0.46, hall: 0.75 });
          });
        });

        // ACT 02 (0.21): 巨臉浮現 & 重型裝甲鎖定 — Heavy Hydraulic Rise + Triple Steel Armor CLANK!
        if (p >= 0.21) {
          fireOnce('H_act2_face', () => {
            // Massive steel monolith rising on heavy hydraulic pistons
            servoMotor({ startHz: 92, endHz: 310, dur: 0.52, gain: 0.28, pan: -0.25, panTo: 0.25, gearHz: 36 });
            // Left & right cheek/visor heavy armor plates slamming shut!
            metalClang({ baseHz: 255, dur: 0.36, gain: 0.34, delay: 0.14, pan: -0.65, heavy: 1.15 });
            metalClang({ baseHz: 278, dur: 0.38, gain: 0.36, delay: 0.34, pan: 0.65, heavy: 1.2 });
            // Central crown crest locking in with crisp pneumatic steam vent!
            metalClang({ baseHz: 350, dur: 0.44, gain: 0.38, delay: 0.56, pan: 0, heavy: 1.1 });
            hydraulicHiss({ dur: 0.32, gain: 0.2, startHz: 4400, endHz: 1100, delay: 0.58, pan: 0 });
          });
        }

        // 0.38: 雙眼青光起動 — Iconic Gundam / Super-Robot Optic Ignition SHING!!
        if (p >= 0.38) {
          fireOnce('H_act2_eyes', () => {
            // Signature sharp metallic anime optic "SHING-BWEEEM!"
            fmBell({ carrier: 1318.51, carrierTo: 2637.02, modRatio: 1.5, modIndex: 320, dur: 0.42, gain: 0.2, dry: 0.7, hall: 0.85, drive: 0.3 });
            tone({ type: 'sine', freq: 1975.5, freqTo: 2637.02, dur: 0.36, gain: 0.14, attack: 0.004, dry: 0.7, hall: 0.85 });
            noise({ dur: 0.16, gain: 0.14, filterType: 'highpass', freq: 3800, dry: 0.7, hall: 0.65 });
          });
        }

        // ACT 03 (0.50): 魔動變形序列 — Chest Ratchet + Twin Arm/Leg Servos + Joint Locks + Steam!
        if (p >= 0.50) {
          fireOnce('H_act3_transform', () => {
            // 1. Chest armor ratchet gear unlocking (tik-tik-tik-tik-KACHUNK!)
            ratchetGear({ count: 6, step: 0.032, baseHz: 1650, endHz: 3400, gain: 0.24, delay: 0, pan: 0, lock: true });
            // 2. Left & right hydraulic arms unfolding in stereo!
            servoMotor({ startHz: 210, endHz: 640, dur: 0.30, gain: 0.26, delay: 0.18, pan: -0.78, panTo: -0.2, gearHz: 52 });
            servoMotor({ startHz: 245, endHz: 710, dur: 0.30, gain: 0.26, delay: 0.32, pan: 0.78, panTo: 0.2, gearHz: 56 });
            // 3. Heavy twin shoulder & knee steel plates locking into battle stance!
            metalClang({ baseHz: 230, dur: 0.28, gain: 0.34, delay: 0.46, pan: -0.55, heavy: 1.2 });
            metalClang({ baseHz: 295, dur: 0.28, gain: 0.36, delay: 0.58, pan: 0.55, heavy: 1.2 });
            // 4. Deep leg hydraulic brace + steam exhaust burst (tightened for 4.4s timeline)!
            servoMotor({ startHz: 290, endHz: 115, dur: 0.22, gain: 0.24, delay: 0.65, pan: 0, gearHz: 30 });
            hydraulicHiss({ dur: 0.24, gain: 0.24, startHz: 4800, endHz: 1050, delay: 0.68, pan: 0 });
          });
        }

        // 0.71: 巨型機甲重裝落地 — Colossal Ground-Slam Shockwave + Steel Chassis Rattle!
        if (p >= 0.71) {
          fireOnce('H_act3_land', () => {
            subImpact({ freq: 138, endFreq: 30, dur: 0.62, gain: 0.56, room: 0.55, hall: 0.45, drive: 0.6 });
            metalClang({ baseHz: 155, dur: 0.55, gain: 0.42, delay: 0.015, pan: 0, heavy: 1.4, hall: 0.35 });
            // Secondary armor shock-rattle after impact
            metalClang({ baseHz: 390, dur: 0.24, gain: 0.2, delay: 0.09, pan: -0.4, heavy: 0.8 });
            metalClang({ baseHz: 440, dur: 0.24, gain: 0.2, delay: 0.13, pan: 0.4, heavy: 0.8 });
          });
        }

        // ACT 04 (0.74): 胸口魔動爐心超載蓄能 — Rising Plasma Turbine + High-Voltage Charge!
        if (p >= 0.74) {
          fireOnce('H_act4_charge', () => {
            servoMotor({ startHz: 260, endHz: 1280, dur: 0.54, gain: 0.22, gearHz: 68 });
            tone({ type: 'sawtooth', freq: 164.81, freqTo: 659.25, dur: 0.52, gain: 0.14, attack: 0.06, filterHz: 600, filterTo: 3800, hall: 0.65, drive: 0.5 });
          });
        }

        // 0.885: 爐心召喚光束砲發射 — Plasma Cannon Roar + Recoil Lock + Power Chord!
        if (p >= 0.885) {
          fireOnce('H_act4_beam', () => {
            subImpact({ freq: 165, endFreq: 34, dur: 0.62, gain: 0.52, room: 0.45, hall: 0.65, drive: 0.65 });
            metalClang({ baseHz: 280, dur: 0.35, gain: 0.3, delay: 0.02, heavy: 1.1, hall: 0.4 });
            // Wide plasma energy cannon blast roar
            noise({ dur: 0.68, gain: 0.26, attack: 0.012, filterType: 'bandpass', freq: 950, freqTo: 4200, q: 1.3, dry: 0.65, hall: 0.85, drive: 0.65 });
            // E Major power-fifth heroic brass blast!
            cinemaBraaam({ rootHz: 82.41, chordRatios: [1, 1.5, 2, 3, 4], dur: 1.15, attack: 0.03, gain: 0.24, brightness: 3400, hall: 0.8, drive: 0.9 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // I · 像素極速賽車 (16-Bit F Major — F1 Lights, Multi-Gear Engine Shifts, Drift!)
      // -----------------------------------------------------------------------
      case 'I': {
        // 3 crisp F1 red lights -> high green GO!
        [0.03, 0.064, 0.098].forEach((mMark, idx) => {
          if (p >= mMark) {
            fireOnce('I_red_' + idx, () => {
              chip({ type: 'square', freq: 440, dur: 0.12, gain: 0.18, filterHz: 2600 });
            });
          }
        });
        if (p >= 0.13) {
          fireOnce('I_green', () => {
            chip({ type: 'square', freq: 880, dur: 0.32, gain: 0.22, filterHz: 3600 });
            // Burnout tire screech at launch!
            noise({ delay: 0.05, dur: 0.32, gain: 0.14, filterType: 'bandpass', freq: 2400, freqTo: 3200, q: 7, dry: 0.9, room: 0.25 });
            // 4-Gear realistic accelerating racing engine sequence!
            const gears = [
              { d: 0.06, f0: 95, f1: 235, dur: 0.72 },
              { d: 0.82, f0: 145, f1: 295, dur: 0.85 },
              { d: 1.72, f0: 185, f1: 360, dur: 0.95 },
              { d: 2.72, f0: 230, f1: 440, dur: 1.15 },
            ];
            gears.forEach(g => {
              tone({ type: 'sawtooth', freq: g.f0, freqTo: g.f1, delay: g.d, dur: g.dur, gain: 0.13, attack: 0.03, hold: g.dur * 0.4, filterHz: 1150, filterTo: 2200, dry: 0.85, drive: 0.75 });
              // Turbo blow-off chirp between gear shifts
              noise({ delay: g.d + g.dur - 0.03, dur: 0.055, gain: 0.1, filterType: 'bandpass', freq: 3400, freqTo: 1800, q: 4, dry: 0.85 });
            });
          });
        }
        // Stereo Doppler car-pass whooshes during tight overtaking!
        if (p >= 0.32 && p < 0.82) {
          tickEvery('I_overtake', 620, () => {
            const dir = Math.random() > 0.5 ? 1 : -1;
            dopplerWhoosh({ dur: 0.28, gain: 0.15, panFrom: -0.9 * dir, panTo: 0.9 * dir, freqPeak: 2200, hall: 0.15 });
          });
        }
        // 0.76: Final corner tire drift screech!
        if (p >= 0.76) {
          fireOnce('I_drift', () => {
            noise({ dur: 0.36, gain: 0.13, filterType: 'bandpass', freq: 2900, freqTo: 2100, q: 8.5, pan: -0.4, panTo: 0.4, dry: 0.85, room: 0.25 });
          });
        }
        // 0.904: Photo-finish high-speed camera shutter click + checkered-flag chime!
        if (p >= 0.904) {
          fireOnce('I_finish', () => {
            noise({ dur: 0.032, gain: 0.26, attack: 0.001, filterType: 'highpass', freq: 2600, dry: 0.95 });
            noise({ delay: 0.065, dur: 0.028, gain: 0.2, attack: 0.001, filterType: 'highpass', freq: 3200, dry: 0.95 });
            chip({ type: 'square', freq: 1046.5, delay: 0.03, dur: 0.14, gain: 0.18, filterHz: 3600 });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // J · 萬象凝聚 (EbMaj9#11 — Changi Kinetic Metal Spheres & Gallery Celesta)
      // -----------------------------------------------------------------------
      case 'J': {
        // Stereo sweeping waves of delicate hanging steel-sphere chimes
        if (p < 0.50) {
          tickEvery('J_spheres', 135, () => {
            const idx = Math.floor(p * 19) % KINETIC_EB.length;
            const pan = Math.sin(p * Math.PI * 4.5) * 0.82;
            fmBell({ carrier: KINETIC_EB[idx] * 2, modRatio: 2.756, modIndex: 135, dur: 0.65, gain: 0.08, pan, dry: 0.5, hall: 0.85 });
          });
        }
        // 0.54: Prize Silhouette Materializes — Warm Gallery Glass-Harp / Celesta Swell
        if (p >= 0.54) {
          fireOnce('J_prize', () => {
            cosmicPad({ freqs: [311.13, 392.0, 466.16, 587.33], dur: 1.4, attack: 0.22, gain: 0.15, filterFrom: 650, filterTo: 3200, hall: 0.9 });
            [622.25, 783.99, 932.33, 1174.66].forEach((f, i) => {
              fmBell({ carrier: f, modRatio: 2.0, modIndex: 70, delay: i * 0.075, dur: 0.95, gain: 0.095, pan: -0.55 + i * 0.36, hall: 0.9 });
            });
          });
        }
        // 0.76: Golden Stardust Dispersion -> Sparkling Crystal Burst
        if (p >= 0.76) {
          fireOnce('J_burst', () => {
            subImpact({ freq: 112, endFreq: 42, dur: 0.42, gain: 0.32, hall: 0.65, drive: 0.2 });
            for (let i = 0; i < 8; i++) {
              fmBell({
                carrier: KINETIC_EB[i % KINETIC_EB.length] * 2.5,
                modRatio: 2.4,
                modIndex: 95,
                delay: i * 0.036,
                dur: 0.58,
                gain: 0.08,
                pan: -0.8 + (1.6 * i) / 7,
                hall: 0.9,
              });
            }
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // M · 紅包漫天 (D Chinese Pentatonic — Tanggu Drums, Paper Unseal, Coins & Gong!)
      // -----------------------------------------------------------------------
      case 'M': {
        // Festive Taiwanese banquet Tanggu drum + wooden clapper (拍板) cadence!
        if (p < 0.52) {
          tickEvery('M_tanggu', 165, () => {
            const step = (round.mStep = (round.mStep || 0) + 1);
            const pan = (step % 2 === 0 ? -0.35 : 0.35);
            if (step % 3 === 0) {
              // Crisp wooden clapper (拍板) accent!
              noise({ dur: 0.022, gain: 0.2, attack: 0.001, filterType: 'bandpass', freq: 1950, q: 4.5, pan: -pan, dry: 0.85, room: 0.5 });
            }
            tangguDrum({ freq: step % 4 === 0 ? 195 : 158, dur: 0.2, gain: step % 4 === 0 ? 0.26 : 0.16, pan });
          });
        }
        // 0.58: Auspicious Golden Hero Envelope Arrives — Big Banquet Drum Hit!
        if (p >= 0.58) {
          fireOnce('M_arrive', () => {
            tangguDrum({ freq: 150, dur: 0.42, gain: 0.45 });
            tangguDrum({ freq: 185, delay: 0.12, dur: 0.32, gain: 0.32 });
          });
        }
        // 0.65: Crisp Gold-Wax Seal Pop & Red Envelope Paper Tear Open!
        if (p >= 0.65) {
          fireOnce('M_unseal', () => {
            // Crisp paper rip / envelope flap opening
            noise({ dur: 0.16, gain: 0.24, attack: 0.005, filterType: 'bandpass', freq: 3200, freqTo: 1400, q: 1.8, dry: 0.85, room: 0.45 });
            tone({ type: 'triangle', freq: 587.33, freqTo: 1174.66, delay: 0.04, dur: 0.18, gain: 0.18, dry: 0.8, room: 0.4 });
          });
        }
        // 0.80: Authentic Metallic Gold Coin Clink Shower!
        if (p >= 0.80) {
          fireOnce('M_coins', () => {
            [2936, 3520, 3951, 4434, 4978, 5587].forEach((f, i) => {
              coinClink({ freq: f, delay: i * 0.045, pan: -0.75 + i * 0.3, gain: 0.14 });
            });
          });
        }
        break;
      }

      // -----------------------------------------------------------------------
      // classic · 經典舞台 (G Major — Warm Wooden Marimba Wheel)
      // -----------------------------------------------------------------------
      default: {
        const gap = 85 + p * p * 120;
        tickEvery('classic_tick', gap, () => {
          const notes = [392.0, 440.0, 493.88, 587.33, 659.25];
          const f = notes[Math.floor(p * 24) % notes.length];
          tone({ type: 'sine', freq: f, dur: 0.085, gain: 0.13, attack: 0.003, room: 0.35 });
          tone({ type: 'triangle', freq: f * 2, dur: 0.03, gain: 0.05, attack: 0.002, room: 0.25 });
        });
      }
    }
  }

  // =========================================================================
  // 12 Completely Distinct Reveal Fanfares (Zero Shared Generic Default!)
  // =========================================================================

  function playRevealFanfare(theme, reduced) {
    if (reduced) {
      // Tasteful 600ms theme-tinted quick confirmation
      if (theme === 'H') {
        metalClang({ baseHz: 320, dur: 0.25, gain: 0.24 });
        chord([329.63, 493.88, 659.25], { type: 'sawtooth', dur: 0.45, gain: 0.1, stagger: 0.03, filterHz: 2400, drive: 0.4 });
      } else if (theme === 'E') {
        cinemaBraaam({ rootHz: 73.42, chordRatios: [1, 1.5, 2, 3], dur: 0.65, attack: 0.03, gain: 0.18, brightness: 2200, hall: 0.75 });
      } else if (theme === 'D' || theme === 'I') {
        [523.25, 659.25, 1046.5].forEach((f, i) => chip({ type: 'square', freq: f, delay: i * 0.05, dur: 0.15, gain: 0.14 }));
      } else if (theme === 'M') {
        chineseGong({ baseHz: 220, dur: 0.65, gain: 0.18 });
        coinClink({ freq: 3520, delay: 0.06, gain: 0.14 });
      } else {
        chord([523.25, 659.25, 783.99], { type: 'sine', dur: 0.48, gain: 0.14, stagger: 0.03, hall: 0.45 });
      }
      return;
    }

    switch (theme) {
      case 'A':
        // Sci-fi Hologram Bloom (F# Lydian crystalline chord + stereo sonar echo)
        dopplerWhoosh({ dur: 0.42, gain: 0.15, panFrom: -0.9, panTo: 0.9, freqPeak: 3800, hall: 0.7 });
        [369.99, 554.37, 739.99, 932.33, 1108.73, 1479.98].forEach((f, i) => {
          fmBell({ carrier: f, modRatio: 1.5, modIndex: 90, delay: i * 0.042, dur: 1.05, gain: 0.11, pan: -0.65 + i * 0.26, hall: 0.85 });
        });
        break;

      case 'B':
        // Black-Gold VIP Card Flip Snap + Lush Jazz Gala BbMaj9 Glissando
        cardSnap({ delay: 0, pan: 0, gain: 0.26, pitch: 3800 });
        tone({ type: 'sine', freq: 58.27, dur: 1.1, gain: 0.24, attack: 0.02, dry: 0.9, room: 0.35 }); // warm Bb1 upright bass
        [233.08, 349.23, 440.0, 523.25, 587.33, 698.46, 880.0, 1046.5].forEach((f, i) => {
          fmBell({ carrier: f, modRatio: 2.0, modIndex: 55, delay: 0.03 + i * 0.04, dur: 1.1, gain: 0.095, pan: -0.7 + i * 0.2, hall: 0.75 });
        });
        break;

      case 'C':
        // Cheerful TV Game-Show Marimba Cascade + Punchy Brass Stab + Confetti Pop!
        noise({ dur: 0.08, gain: 0.22, filterType: 'bandpass', freq: 2400, q: 1.5, room: 0.45 });
        [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
          tone({ type: 'sine', freq: f, delay: i * 0.045, dur: 0.35, gain: 0.16, attack: 0.004, pan: -0.5 + i * 0.2, room: 0.45 });
          tone({ type: 'triangle', freq: f * 2, delay: i * 0.045, dur: 0.14, gain: 0.07, attack: 0.002, room: 0.35 });
        });
        cinemaBraaam({ rootHz: 196.0, chordRatios: [1, 1.25, 1.5, 2], delay: 0.26, dur: 0.72, attack: 0.02, gain: 0.16, brightness: 2800, hall: 0.4, drive: 0.45 });
        break;

      case 'D':
        // Pure 100% Dry 8-Bit NES Victory Fanfare (Lead Square + Harmony + Triangle Bass!)
        [
          [523.25, 0.00, 0.10], [659.25, 0.10, 0.10], [783.99, 0.20, 0.10],
          [1046.5, 0.30, 0.18], [783.99, 0.49, 0.10], [1046.5, 0.60, 0.55],
        ].forEach(([f, d, len]) => {
          chip({ type: 'square', freq: f, delay: d, dur: len, gain: 0.16, filterHz: 3600 });
          chip({ type: 'square', freq: f * 0.5, delay: d, dur: len, gain: 0.07, filterHz: 2200 });
        });
        [[130.81, 0.00, 0.28], [196.0, 0.30, 0.28], [261.63, 0.60, 0.55]].forEach(([f, d, len]) => {
          chip({ type: 'triangle', freq: f, delay: d, dur: len, gain: 0.22 });
        });
        break;

      case 'E':
        // Epic IMAX Space-Opera Grand Resolution (Colossal D Major BRAAAM + Soaring Celestial Strings!)
        subImpact({ freq: 118, endFreq: 32, dur: 0.85, gain: 0.52, hall: 0.75, drive: 0.5 });
        cinemaBraaam({ rootHz: 73.42, chordRatios: [1, 1.5, 2, 2.5, 3, 4], dur: 2.4, attack: 0.06, gain: 0.26, brightness: 3400, hall: 0.95, drive: 0.85 });
        cosmicPad({ freqs: [587.33, 739.99, 880.0, 1174.66], delay: 0.12, dur: 2.3, attack: 0.3, gain: 0.16, filterFrom: 1200, filterTo: 4200, hall: 1.0 });
        break;

      case 'F':
        // Grand Bank-Vault Ceremony (Iron Ring + Symphonic Timpani + Low Majestic C Brass)
        metalClang({ baseHz: 260, dur: 0.5, gain: 0.28, heavy: 1.0, hall: 0.45 });
        subImpact({ delay: 0.04, freq: 110, endFreq: 36, dur: 0.65, gain: 0.48, room: 0.5, hall: 0.5 });
        cinemaBraaam({ rootHz: 65.41, chordRatios: [1, 1.5, 2, 2.5, 3, 4], delay: 0.08, dur: 2.0, attack: 0.08, gain: 0.25, brightness: 2400, hall: 0.78, drive: 0.75 });
        break;

      case 'G':
        // Live EDM Concert Arena DROP! (Kick + Stadium Clap + Wide Bright A-Major SuperSaw!)
        subImpact({ freq: 150, endFreq: 42, dur: 0.35, gain: 0.48, dry: 1, drive: 0.5 });
        noise({ dur: 0.22, gain: 0.22, filterType: 'bandpass', freq: 1850, q: 1.1, dry: 0.75, hall: 0.7 }); // crowd clap
        cinemaBraaam({ rootHz: 110.0, chordRatios: [1, 1.5, 2, 2.5, 3, 4], dur: 1.55, attack: 0.02, gain: 0.24, brightness: 4200, hall: 0.75, drive: 0.75 });
        laserZap({ startHz: 1200, endHz: 3600, dur: 0.35, gain: 0.14, delay: 0.05, pan: -0.8, panTo: 0.8 });
        break;

      case 'H':
        // SUPER-ROBOT ANIME HEROIC FANFARE (E Major Brass Power Stabs + Steel Lock + Optic Shimmer!)
        metalClang({ baseHz: 330, dur: 0.42, gain: 0.32, heavy: 1.1, hall: 0.35 });
        subImpact({ freq: 155, endFreq: 36, dur: 0.55, gain: 0.48, room: 0.45, hall: 0.5, drive: 0.6 });
        // Iconic 3-hit heroic mecha fanfare rhythm: TA-DA-DAAAA!! (B -> E -> E-G#-B-E!)
        cinemaBraaam({ rootHz: 123.47, chordRatios: [1, 1.5, 2], delay: 0.00, dur: 0.22, attack: 0.015, gain: 0.2, brightness: 3200, hall: 0.55, drive: 0.85 });
        cinemaBraaam({ rootHz: 146.83, chordRatios: [1, 1.5, 2], delay: 0.16, dur: 0.22, attack: 0.015, gain: 0.21, brightness: 3400, hall: 0.55, drive: 0.85 });
        cinemaBraaam({ rootHz: 82.41, chordRatios: [1, 1.5, 2, 2.5, 3, 4], delay: 0.32, dur: 1.85, attack: 0.025, gain: 0.28, brightness: 3800, hall: 0.85, drive: 0.92 });
        // Cyan core shimmer halo on top
        fmBell({ carrier: 1318.51, modRatio: 1.5, modIndex: 140, delay: 0.34, dur: 1.1, gain: 0.15, hall: 0.9 });
        break;

      case 'I':
        // 16-Bit SNES Checkered-Flag Racing Fanfare (F Major Bright FM Brass + Engine Rev!)
        [
          [349.23, 0.00, 0.10], [440.0, 0.09, 0.10], [523.25, 0.18, 0.10],
          [698.46, 0.27, 0.22], [587.33, 0.50, 0.11], [698.46, 0.62, 0.65],
        ].forEach(([f, d, len]) => {
          tone({ type: 'sawtooth', freq: f, delay: d, dur: len, gain: 0.14, attack: 0.006, filterHz: 3200, dry: 0.9, room: 0.25, drive: 0.55 });
          chip({ type: 'square', freq: f * 0.5, delay: d, dur: len, gain: 0.08, filterHz: 2200 });
        });
        // Celebratory victory engine rev!
        tone({ type: 'sawtooth', freq: 160, freqTo: 380, delay: 0.62, dur: 0.42, gain: 0.11, filterHz: 1600, dry: 0.8, drive: 0.7 });
        break;

      case 'J':
        // Minimalist Luxury Gallery Resolution (EbMaj9#11 Celesta + Harp in 2.75s Cathedral Hall)
        [311.13, 466.16, 587.33, 698.46, 880.0, 1244.51].forEach((f, i) => {
          fmBell({ carrier: f, modRatio: 2.0, modIndex: 68, delay: i * 0.055, dur: 1.55, gain: 0.11, pan: -0.75 + i * 0.3, dry: 0.45, hall: 0.95 });
        });
        cosmicPad({ freqs: [311.13, 466.16, 622.25], delay: 0.1, dur: 1.8, attack: 0.25, gain: 0.13, filterFrom: 700, filterTo: 2600, hall: 0.95 });
        break;

      case 'M':
        // Joyful Taiwanese Banquet Gong (大鑼) + Festive D-Pentatonic Flourish + Coin Shower!
        tangguDrum({ freq: 145, dur: 0.45, gain: 0.46 });
        chineseGong({ baseHz: 185, dur: 2.0, gain: 0.28, delay: 0.03 });
        [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66].forEach((f, i) => {
          fmBell({ carrier: f, modRatio: 2.5, modIndex: 115, delay: 0.06 + i * 0.052, dur: 0.68, gain: 0.115, pan: -0.6 + i * 0.24, room: 0.45, hall: 0.45 });
        });
        for (let i = 0; i < 6; i++) {
          coinClink({ freq: 3100 + i * 420, delay: 0.18 + i * 0.055, pan: -0.7 + i * 0.28, gain: 0.12 });
        }
        break;

      default:
        // classic: Warm Studio Broadcast Electric Piano (G Major 9)
        [392.0, 493.88, 587.33, 739.99, 880.0].forEach((f, i) => {
          fmBell({ carrier: f, modRatio: 1.0, modIndex: 45, delay: i * 0.055, dur: 0.95, gain: 0.13, pan: -0.45 + i * 0.22, dry: 0.8, hall: 0.45 });
        });
    }
  }

  /** Audition a theme's single signature foley sound directly (used by Sound Studio) */
  function previewSignature(theme) {
    if (!enabled) return;
    unlock();
    switch (theme) {
      case 'H':
        // Mecha transformation + steel lock combo
        ratchetGear({ count: 5, step: 0.036, baseHz: 1650, endHz: 3300, gain: 0.25, lock: true });
        servoMotor({ startHz: 170, endHz: 620, dur: 0.45, gain: 0.28, delay: 0.2, pan: -0.6, panTo: 0.6, gearHz: 48 });
        metalClang({ baseHz: 240, dur: 0.48, gain: 0.38, delay: 0.62, heavy: 1.25 });
        hydraulicHiss({ dur: 0.38, gain: 0.24, delay: 0.66 });
        break;
      case 'E':
        // IMAX Supernova BRAAAM + Doppler Star-Streak
        dopplerWhoosh({ dur: 0.36, gain: 0.18, panFrom: -0.95, panTo: 0.95, freqPeak: 2800, hall: 0.7 });
        subImpact({ delay: 0.28, freq: 130, endFreq: 32, dur: 0.8, gain: 0.54, hall: 0.75, drive: 0.5 });
        cinemaBraaam({ rootHz: 73.42, chordRatios: [1, 1.5, 2, 2.5, 3, 4], delay: 0.3, dur: 2.0, attack: 0.05, gain: 0.28, brightness: 3300, hall: 0.95, drive: 0.9 });
        break;
      case 'F':
        // Vault iron bolts + pressurized steam hiss
        for (let i = 0; i < 3; i++) metalClang({ baseHz: 225 - i * 18, dur: 0.26, gain: 0.32, delay: i * 0.12, pan: (i - 1) * 0.45, heavy: 1.15 });
        hydraulicHiss({ dur: 0.72, gain: 0.28, delay: 0.38 });
        break;
      case 'B':
        // Authentic 14-card bridge riffle
        for (let i = 0; i < 14; i++) cardSnap({ delay: i * (0.038 - i * 0.0012), pan: -0.6 + (1.2 * i) / 13, gain: 0.2, pitch: 2600 + (i % 4) * 440 });
        break;
      case 'C':
        // Ping-pong balls + pneumatic suction pop
        for (let i = 0; i < 6; i++) plasticBallPop({ freq: 560 + i * 110, delay: i * 0.065, pan: (i % 2 ? 0.6 : -0.6), gain: 0.16 });
        tone({ type: 'sine', freq: 260, freqTo: 1220, delay: 0.42, dur: 0.14, gain: 0.28, dry: 0.9, room: 0.45 });
        break;
      case 'D':
        // Pure 8-bit drop + capsule open
        chip({ type: 'square', freq: 784, freqTo: 164.8, dur: 0.24, gain: 0.18 });
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chip({ type: 'square', freq: f, delay: 0.28 + i * 0.045, dur: 0.09, gain: 0.15 }));
        break;
      case 'G':
        // Stereo arena lasers + EDM clap
        laserZap({ startHz: 3000, endHz: 320, dur: 0.24, gain: 0.18, pan: -0.85, panTo: 0.85 });
        laserZap({ startHz: 3400, endHz: 380, dur: 0.24, gain: 0.18, delay: 0.22, pan: 0.85, panTo: -0.85 });
        break;
      case 'A':
        // 3D holographic sonar + target lock
        [739.99, 1108.73, 1479.98].forEach((f, i) => fmBell({ carrier: f, modRatio: 1.5, modIndex: 110, delay: i * 0.09, dur: 0.45, gain: 0.14, pan: (i - 1) * 0.6, hall: 0.8 }));
        break;
      case 'I':
        // Multi-gear racing engine rev + drift screech
        tone({ type: 'sawtooth', freq: 120, freqTo: 310, dur: 0.55, gain: 0.15, filterHz: 1400, filterTo: 2400, drive: 0.75 });
        tone({ type: 'sawtooth', freq: 195, freqTo: 420, delay: 0.58, dur: 0.6, gain: 0.16, filterHz: 1600, filterTo: 2800, drive: 0.75 });
        noise({ delay: 0.9, dur: 0.3, gain: 0.14, filterType: 'bandpass', freq: 2900, freqTo: 2100, q: 8 });
        break;
      case 'J':
        // Stereo hanging steel-ball wind-chime wave
        KINETIC_EB.forEach((f, i) => fmBell({ carrier: f * 2, modRatio: 2.756, modIndex: 130, delay: i * 0.075, dur: 0.85, gain: 0.095, pan: -0.8 + (1.6 * i) / 7, hall: 0.95 }));
        break;
      case 'M':
        // Tanggu drum + Chinese Gong + Coin Cascade
        tangguDrum({ freq: 155, dur: 0.35, gain: 0.42 });
        chineseGong({ baseHz: 185, dur: 1.8, gain: 0.28, delay: 0.12 });
        for (let i = 0; i < 5; i++) coinClink({ freq: 3200 + i * 440, delay: 0.24 + i * 0.055, pan: -0.7 + i * 0.35, gain: 0.14 });
        break;
      default:
        [392.0, 493.88, 587.33, 783.99].forEach((f, i) => tone({ type: 'sine', freq: f, delay: i * 0.07, dur: 0.25, gain: 0.15, room: 0.4 }));
    }
  }

  // =========================================================================
  // Public API (100% Backward Compatible)
  // =========================================================================

  function unlock() {
    const c = ensureContext();
    if (!c) return Promise.resolve(false);
    if (c.state === 'suspended' || c.state === 'interrupted') {
      return c.resume().then(() => { emitState(); return c.state === 'running'; }).catch(() => false);
    }
    emitState();
    return Promise.resolve(c.state === 'running');
  }

  function stop() {
    round = null;
    lastPingAt = -Infinity;
    if (!ctx || !master || !dirty) return;
    dirty = false;
    const now = ctx.currentTime;
    for (const node of activeNodes) {
      try { node.stop(now + 0.025); } catch {}
    }
    activeNodes.clear();
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.0001, now + 0.025);
      // Swap fresh convolvers referencing existing IR buffers to flush ringing reverb tails cleanly
      mountReverbs();
      master.gain.setValueAtTime(enabled ? volume * 0.62 : 0, now + 0.042);
    } catch {}
  }

  function startRound(theme, { semi = false, reduced = false } = {}) {
    stop();
    round = { theme, semi, reduced, fired: new Set(), timers: {} };
    if (reduced) {
      tone({ type: 'sine', freq: 523.25, freqTo: 659.25, dur: 0.12, gain: 0.14, hall: 0.3 });
    }
  }

  function syncFrame(theme, progress, { waiting = false, reduced = false, seek = false } = {}) {
    if (!enabled || reduced) return;
    if (!round || round.theme !== theme) {
      round = { theme, semi: false, reduced, fired: new Set(), timers: {} };
    }
    // Late unlock / background recovery: consume missed one-shots without a burst.
    round.seeking = seek;
    playCueByTheme(theme, clampNum(progress, 0, 1), waiting);
  }

  function triggerReveal(theme, { winnerCount = 1, reduced = false } = {}) {
    if (!enabled) return;
    playRevealFanfare(theme, reduced);
    if (winnerCount > 1 && !reduced && theme === 'M') {
      for (let i = 0; i < Math.min(8, winnerCount); i++) {
        coinClink({ freq: 3100 + (i % 5) * 460, delay: 0.22 + i * 0.06, pan: -0.75 + (1.5 * i) / 7, gain: 0.1 });
      }
    }
  }

  function triggerWinnerPing(theme, index = 0, total = 1) {
    if (!enabled) return;
    const now = performance.now();
    const minGap = total > 20 ? 180 : total > 8 ? 110 : 65;
    if (now - lastPingAt < minGap && index < total - 1) return;
    lastPingAt = now;

    const pan = total > 1 ? -0.55 + (1.1 * (index % 7)) / 6 : 0;
    if (theme === 'D' || theme === 'I') {
      const s = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      chip({ type: 'square', freq: s[index % s.length], dur: 0.09, gain: 0.11, filterHz: 2800, pan });
    } else if (theme === 'H') {
      const s = [659.25, 739.99, 830.61, 987.77, 1318.51];
      metalClang({ baseHz: s[index % s.length] * 0.5, dur: 0.16, gain: 0.14, pan, heavy: 0.45 });
      fmBell({ carrier: s[index % s.length], modRatio: 1.5, modIndex: 90, dur: 0.28, gain: 0.1, pan, hall: 0.55 });
    } else if (theme === 'M') {
      coinClink({ freq: 3000 + (index % 6) * 380, pan, gain: 0.12 });
    } else if (theme === 'E') {
      const s = [587.33, 739.99, 880, 1174.66, 1479.98];
      fmBell({ carrier: s[index % s.length], modRatio: 2.0, modIndex: 70, dur: 0.42, gain: 0.1, pan, hall: 0.85 });
    } else if (theme === 'B') {
      cardSnap({ pan, gain: 0.14, pitch: 3000 + (index % 4) * 320 });
      fmBell({ carrier: [466.16, 587.33, 698.46, 880][index % 4], modRatio: 2.0, modIndex: 55, dur: 0.35, gain: 0.08, pan, hall: 0.5 });
    } else if (theme === 'J') {
      fmBell({ carrier: KINETIC_EB[index % KINETIC_EB.length] * 2, modRatio: 2.756, modIndex: 110, dur: 0.45, gain: 0.095, pan, hall: 0.85 });
    } else if (theme === 'A') {
      fmBell({ carrier: LYDIAN_FS[index % LYDIAN_FS.length] * 2, modRatio: 1.5, modIndex: 85, dur: 0.32, gain: 0.095, pan, hall: 0.65 });
    } else {
      const s = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      fmBell({ carrier: s[index % s.length], modRatio: 2.0, modIndex: 70, dur: 0.3, gain: 0.1, pan, hall: 0.45 });
    }
  }

  function setEnabled(flag) {
    enabled = !!flag;
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(enabled ? volume * 0.62 : 0, ctx.currentTime, 0.02);
    }
    if (!enabled) stop();
    emitState();
  }

  function setVolume(v) {
    volume = clampNum(v, 0, 1);
    if (ctx && master && enabled) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(volume * 0.62, ctx.currentTime, 0.02);
    }
    emitState();
  }

  function getStatus() {
    return {
      enabled,
      volume,
      state: ctx ? ctx.state : 'uninitialized',
      suspended: !ctx || ctx.state === 'suspended',
      unlocked: !!ctx && ctx.state === 'running',
    };
  }

  function getAnalyser() {
    ensureContext();
    return analyser;
  }

  function onStateChange(fn) {
    stateListeners.add(fn);
    return () => stateListeners.delete(fn);
  }

  function dispose() {
    stop();
    stateListeners.clear();
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
    ctx = null; master = null; dryBus = null; roomBus = null; hallBus = null; driveBus = null;
    roomConv = null; hallConv = null; hallHP = null; compressor = null; analyser = null;
  }

  return {
    unlock,
    startRound,
    syncFrame,
    triggerReveal,
    triggerWinnerPing,
    previewSignature,
    stop,
    setEnabled,
    setVolume,
    getStatus,
    getAnalyser,
    onStateChange,
    dispose,
  };
}
