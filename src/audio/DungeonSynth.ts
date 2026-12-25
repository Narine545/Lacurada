/* ------------------------------------------------------------------ */
/*  LACURADA — generative dungeon synth (WebAudio, zero audio files)  */
/*                                                                     */
/*  Phrygian Andalusian descent Dm–C–B♭–A, FM bell arpeggio, detuned */
/*  saw pads through a low-pass, a sub pulse, tape hiss and a         */
/*  procedurally generated cave impulse reverb. Boss intensity adds   */
/*  a synth kick / noise hats and raises the tempo.                   */
/* ------------------------------------------------------------------ */

const midi = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

interface Chord { root: number; tones: number[] }
const PROGRESSION: Chord[] = [
  { root: 38, tones: [50, 53, 57, 62] }, // Dm  (D2)
  { root: 36, tones: [48, 52, 55, 60] }, // C   (C2)
  { root: 34, tones: [46, 50, 53, 58] }, // Bb  (Bb1)
  { root: 33, tones: [45, 49, 52, 57] }, // A   (A1)
];
const ARP_PATTERN = [0, 1, 2, 3, 2, 1, 2, 0, 1, 2, 3, 2, 1, 0, 2, 1];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10, 12, 13, 15, 17, 19, 22, 24];

export class DungeonSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private hissGain: GainNode | null = null;

  private timer: number | null = null;
  private step = 0;
  private nextStepTime = 0;
  private leadDegree = 4;

  /** 0 = title drone, ~0.6 = combat, 1 = boss */
  intensity = 0.35;
  muted = false;
  private started = false;
  private abort = new AbortController();

  constructor() {
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => {});
      else { this.nextStepTime = this.ctx.currentTime + 0.1; void this.ctx.resume().catch(() => {}); }
    }, { signal: this.abort.signal });
  }

  /* ---------------- lifecycle ---------------- */

  start(): void {
    if (this.started) { this.ctx?.resume().catch(() => {}); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6; comp.knee.value = 12;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(comp);

    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.5;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.85;
    this.sfxBus.connect(this.master);

    // cave reverb from a generated impulse
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2, 2.8);
    this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.5;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);

    this.startHiss();
    this.nextStepTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 80);
    this.started = true;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    }
  }

  private makeImpulse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buffer = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buffer;
  }

  private noiseBuffer(seconds = 2): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private startHiss(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(3); src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 5200;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0.012;
    src.connect(hp); hp.connect(this.hissGain); this.hissGain.connect(this.master!);
    src.start();
  }

  /* ---------------- music scheduler ---------------- */

  private bpm(): number { return 74 + this.intensity * 22; }

  private schedule(): void {
    if (!this.ctx) return;
    const stepDur = 60 / this.bpm() / 4;
    while (this.nextStepTime < this.ctx.currentTime + 0.28) {
      this.playStep(this.step, this.nextStepTime);
      this.nextStepTime += stepDur;
      this.step++;
    }
  }

  private playStep(globalStep: number, t: number): void {
    const stepInBar = globalStep % 16;
    const bar = Math.floor(globalStep / 16) % PROGRESSION.length;
    const chord = PROGRESSION[bar];
    const boss = this.intensity > 0.85;

    if (stepInBar === 0) this.pad(chord, t, 60 / this.bpm() * 4);
    if (stepInBar === 0 || stepInBar === 8) this.bass(chord.root, t);

    // arpeggio — sparser on the title screen
    const arpDensity = this.intensity < 0.4 ? 2 : 1;
    if (stepInBar % arpDensity === 0) {
      const toneIdx = ARP_PATTERN[stepInBar];
      let note = chord.tones[toneIdx % chord.tones.length];
      if (stepInBar === 6 || stepInBar === 14) note += 12;
      if (boss && (stepInBar === 3 || stepInBar === 11)) note += 12;
      this.bell(midi(note), t, 0.16, 0.5, 0.22);
    }

    // sparse wandering lead bell (every other bar)
    const barCount = Math.floor(globalStep / 16);
    if (barCount % 2 === 0 && (stepInBar === 0 || stepInBar === 8) && Math.random() < 0.75) {
      this.leadDegree += Math.floor(Math.random() * 5) - 2;
      this.leadDegree = Math.max(0, Math.min(PHRYGIAN.length - 1, this.leadDegree));
      this.bell(midi(74 + PHRYGIAN[this.leadDegree]), t, 0.32, 1.6, 0.55);
    }

    if (boss) {
      if (stepInBar % 4 === 0) this.kick(t);
      if (stepInBar % 2 === 1) this.hat(t, 0.12);
    }
  }

  private pad(chord: Chord, t: number, dur: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 620; lp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.25);
    g.gain.setValueAtTime(0.05, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.4);
    lp.connect(g); g.connect(this.musicBus!); g.connect(this.reverb!);
    for (const m of [chord.root + 12, chord.tones[1], chord.tones[2]]) {
      for (const det of [-7, 5]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth"; osc.frequency.value = midi(m); osc.detune.value = det;
        osc.connect(lp);
        osc.start(t); osc.stop(t + dur + 0.5);
      }
    }
  }

  private bass(rootMidi: number, t: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator(); osc.type = "sine";
    osc.frequency.value = midi(rootMidi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(g); g.connect(this.musicBus!);
    osc.start(t); osc.stop(t + 1);
  }

  /** FM bell: sine carrier modulated by a brighter sine. */
  private bell(freq: number, t: number, vol: number, decay: number, verb: number): void {
    if (!this.ctx || !this.reverb || !this.musicBus) return;
    const ctx = this.ctx;
    const car = ctx.createOscillator(); car.type = "sine"; car.frequency.value = freq;
    const mod = ctx.createOscillator(); mod.type = "sine"; mod.frequency.value = freq * 2.76;
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 1.4, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + decay * 0.6);
    mod.connect(modGain); modGain.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    car.connect(g);
    g.connect(this.musicBus!);
    const send = ctx.createGain(); send.gain.value = verb;
    g.connect(send); send.connect(this.reverb!);
    car.start(t); mod.start(t);
    car.stop(t + decay + 0.05); mod.stop(t + decay + 0.05);
  }

  private kick(t: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator(); osc.type = "sine";
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g); g.connect(this.musicBus!);
    osc.start(t); osc.stop(t + 0.25);
  }

  private hat(t: number, vol: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer(0.2);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(hp); hp.connect(g); g.connect(this.musicBus!);
    src.start(t); src.stop(t + 0.08);
  }

  /* ---------------- SFX ---------------- */

  private now(): number { return this.ctx ? this.ctx.currentTime : 0; }

  private noiseBurst(dur: number, freq: number, vol: number, type: BiquadFilterType = "bandpass"): void {
    if (!this.ctx || !this.sfxBus) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer(Math.max(0.3, dur));
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  click(): void { this.noiseBurst(0.06, 2400, 0.12, "highpass"); }
  select(): void { this.tone(620, 0.09, 0.1, "triangle", 880); }
  draw(): void { this.noiseBurst(0.16, 900, 0.16); this.tone(340, 0.1, 0.05, "triangle", 520); }
  shuffleSfx(): void { this.noiseBurst(0.35, 700, 0.2); }
  playCard(): void { this.noiseBurst(0.12, 500, 0.3); this.bell(392, this.now(), 0.25, 0.5, 0.4); }
  hit(): void { this.noiseBurst(0.14, 300, 0.45); this.tone(110, 0.2, 0.4, "sine", 45); }
  blockedHit(): void { this.tone(523, 0.18, 0.2, "sine"); this.tone(1244, 0.12, 0.12, "sine"); this.noiseBurst(0.08, 3000, 0.18, "highpass"); }
  playerHurt(): void { this.tone(180, 0.3, 0.4, "sawtooth", 60); this.noiseBurst(0.2, 400, 0.3); }
  blockUp(): void { this.tone(440, 0.14, 0.14, "triangle"); this.tone(660, 0.2, 0.1, "triangle"); }
  heal(): void { if (!this.ctx) return; const t = this.now(); [523, 659, 784].forEach((f, i) => this.bell(f, t + i * 0.09, 0.2, 0.7, 0.6)); }
  rotSfx(): void { this.noiseBurst(0.3, 250, 0.25, "lowpass"); this.tone(98, 0.4, 0.2, "sine", 52); }
  enemyDie(): void {
    if (!this.ctx) return;
    this.tone(220, 1.4, 0.35, "sawtooth", 30);
    this.noiseBurst(0.7, 180, 0.35, "lowpass");
    const t = this.now();
    [392, 370, 349, 330].forEach((f, i) => this.bell(f, t + 0.15 + i * 0.16, 0.3, 1.1, 0.8));
  }
  playerDie(): void { this.tone(146, 2.2, 0.4, "triangle", 36); this.noiseBurst(1.2, 140, 0.25, "lowpass"); }
  victory(): void {
    if (!this.ctx) return;
    const t = this.now();
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.bell(f, t + i * 0.17, 0.32, 1.8, 0.9));
  }
  reward(): void { if (!this.ctx) return; const t = this.now(); [659, 880].forEach((f, i) => this.bell(f, t + i * 0.12, 0.25, 1.0, 0.7)); }
  error(): void { this.tone(140, 0.16, 0.2, "square", 90); }

  dispose(): void {
    this.abort.abort();
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.master?.disconnect();
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = null; this.started = false;
  }
}
