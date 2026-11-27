/**
 * COUNT WAR · 音频
 * 优先播放 assets/audio/ 下的音效（由 local/audio 素材库筛选、归一化后复用）；
 * 缺文件或 file:// 加载失败时用 WebAudio 实时合成兜底，保证离线可玩。
 * 三个总线：music / sfx / ui，各自独立增益，master 统一控制。
 */
import { GAME_CONFIG as CFG } from "../../config/game.config.js";

const FILES = {
  bgm: "assets/audio/bgm_loop.wav",
  count: "assets/audio/count.wav",
  gate_good: "assets/audio/gate_good.wav",
  gate_bad: "assets/audio/gate_bad.wav",
  hit: "assets/audio/hit.wav",
  die: "assets/audio/unit_die.wav",
  victory: "assets/audio/victory.wav",
  defeat: "assets/audio/defeat.wav",
  levelup: "assets/audio/levelup.wav",
  pickup: "assets/audio/pickup.wav",
  click: "assets/audio/ui_click.wav",
  whoosh: "assets/audio/whoosh.wav"
};

const LOOP_KEYS = new Set(["bgm"]);

class AudioSys {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.enabled = true;
    this.buses = {};
    this._nodes = {};
    this._lastHit = 0;
    this._started = false;
  }

  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      this.ctx = null;
      return;
    }
    const c = this.ctx;
    this.buses.master = c.createGain();
    this.buses.master.gain.value = CFG.audio.master;
    this.buses.master.connect(c.destination);
    for (const k of ["music", "sfx", "ui"]) {
      this.buses[k] = c.createGain();
      this.buses[k].gain.value = k === "music" ? CFG.audio.music : k === "ui" ? CFG.audio.ui : CFG.audio.sfx;
      this.buses[k].connect(this.buses.master);
    }
    // file:// 下 fetch 必然被 CORS 拦掉（浏览器会刷一屏红字），直接走合成兜底
    if (location.protocol === "file:") return;
    for (const [name, url] of Object.entries(FILES)) {
      fetch(url).then(r => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then(ab => c.decodeAudioData(ab))
        .then(buf => { this.buffers[name] = buf; })
        .catch(() => { /* 走合成兜底 */ });
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.buses.master) this.buses.master.gain.value = on ? CFG.audio.master : 0;
  }

  /** 播放一个音效；没有解码好的文件时用合成音代替 */
  play(name, { vol = 1, rate = 1, bus = "sfx" } = {}) {
    if (!this.ctx || !this.enabled) return;
    this.resume();
    const buf = this.buffers[name];
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g).connect(this.buses[bus] || this.buses.sfx);
      src.start();
      if (LOOP_KEYS.has(name)) { src.loop = true; this._nodes[name] = src; }
      return src;
    }
    this._synth(name, vol, bus);
  }

  startMusic() {
    if (!this.ctx || this._musicOn) return;
    this._musicOn = true;
    if (this.buffers.bgm) this.play("bgm", { vol: 0.55, bus: "music" });
    else this._musicLoop();
  }

  stopMusic() {
    this._musicOn = false;
    const n = this._nodes.bgm;
    if (n) { try { n.stop(); } catch (e) {} delete this._nodes.bgm; }
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
  }

  /** 交战期的密集命中音：按 cfg.battle.hitSoundPerSecond 限流 */
  clashTick() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    const min = 1 / Math.max(1, CFG.battle.hitSoundPerSecond);
    if (now - this._lastHit < min) return;
    this._lastHit = now;
    this.play("hit", { vol: 0.35, rate: 1.4 + Math.random() * 0.5 });
  }

  /* ------------------------------------------------------------ 合成兜底 */
  _tone(freq, dur, { type = "sine", vol = 0.3, bus = "sfx", slide = 0, delay = 0 } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.buses[bus] || this.buses.sfx);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  _noise(dur, { vol = 0.3, bus = "sfx", hp = 400 } = {}) {
    const c = this.ctx;
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = "highpass"; f.frequency.value = hp;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.buses[bus] || this.buses.sfx);
    src.start();
  }

  _synth(name, vol, bus) {
    const v = (vol == null ? 1 : vol);
    switch (name) {
      case "gate_good": this._tone(520, 0.16, { type: "triangle", vol: 0.30 * v, slide: 520 }); this._tone(780, 0.2, { type: "sine", vol: 0.2 * v, slide: 420, delay: 0.05 }); break;
      case "gate_bad": this._tone(300, 0.22, { type: "sawtooth", vol: 0.26 * v, slide: -170 }); this._noise(0.16, { vol: 0.16 * v, hp: 900 }); break;
      case "hit": this._noise(0.1, { vol: 0.3 * v, hp: 1200 }); this._tone(180, 0.08, { type: "square", vol: 0.16 * v, slide: -80 }); break;
      case "die": this._tone(240, 0.2, { type: "sawtooth", vol: 0.14 * v, slide: -150 }); break;
      case "count": this._tone(880, 0.05, { type: "sine", vol: 0.12 * v, bus: "ui" }); break;
      case "click": this._tone(660, 0.05, { type: "square", vol: 0.10 * v, bus: "ui" }); break;
      case "pickup": this._tone(660, 0.1, { type: "triangle", vol: 0.22 * v, slide: 300 }); break;
      case "whoosh": this._noise(0.24, { vol: 0.14 * v, hp: 300 }); break;
      case "levelup": [523, 659, 784].forEach((f, i) => this._tone(f, 0.16, { type: "triangle", vol: 0.2 * v, delay: i * 0.08 })); break;
      case "victory": [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.3, { type: "triangle", vol: 0.22 * v, delay: i * 0.12 })); break;
      case "defeat": [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.34, { type: "sawtooth", vol: 0.18 * v, delay: i * 0.14 })); break;
      case "elite": this._tone(90, 0.5, { type: "sawtooth", vol: 0.28 * v, slide: -40 }); this._noise(0.4, { vol: 0.16 * v, hp: 120 }); break;
      case "clash": this._noise(0.5, { vol: 0.24 * v, hp: 200 }); this._tone(120, 0.4, { type: "square", vol: 0.2 * v, slide: -60 }); break;
      default: this._tone(440, 0.08, { vol: 0.12 * v });
    }
  }

  /** 无音频文件时的循环氛围：每 2.2 秒一个低音琶音 */
  _musicLoop() {
    if (this._musicTimer) return;
    const notes = [196, 262, 294, 330];
    let i = 0;
    this._musicTimer = setInterval(() => {
      if (!this.ctx || !this.enabled || !this._musicOn) return;
      this._tone(notes[i % notes.length], 0.5, { type: "sine", vol: 0.10, bus: "music" });
      this._tone(notes[i % notes.length] * 2, 0.35, { type: "triangle", vol: 0.05, bus: "music", delay: 0.12 });
      i++;
    }, 620);
  }
}

export const audio = new AudioSys();
export default audio;
