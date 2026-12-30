/* Local WebAudio: a low, warm room score and restrained material gestures.
 * Paper, felt/wood contact and damped tones replace UI beeps and harsh buzzes.
 * Every transient has a real attack/release envelope; dialogue stays silent. */
import { normalizeSoundMix, readSoundMix, type SoundMix } from "./soundMix";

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

  private timer: number | null = null;
  private step = 0;
  private nextStepTime = 0;
  private leadDegree = 4;

  /** 0 = title drone, ~0.6 = combat, 1 = boss */
  intensity = 0.35;
  muted = false;
  private started = false;
  private levels=readSoundMix();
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
    comp.threshold.value = -22; comp.ratio.value = 3; comp.knee.value = 22;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;
    this.master.connect(comp);

    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.levels.music*.42;
    const musicShade=ctx.createBiquadFilter();musicShade.type="lowpass";musicShade.frequency.value=1900;musicShade.Q.value=.45;
    this.musicBus.connect(musicShade);musicShade.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.levels.effects*.72;
    const paperShade=ctx.createBiquadFilter();paperShade.type="lowpass";paperShade.frequency.value=3100;paperShade.Q.value=.45;
    this.sfxBus.connect(paperShade);paperShade.connect(this.master);

    // cave reverb from a generated impulse
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(1.6, 3.8);
    this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.16;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);

    this.nextStepTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 80);
    this.started = true;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.65, this.ctx.currentTime, 0.05);
    }
  }

  setLevels(mix:SoundMix):void {
    this.levels=normalizeSoundMix(mix);if(!this.ctx)return;
    this.musicBus?.gain.setTargetAtTime(this.levels.music*.42,this.ctx.currentTime,.08);
    this.sfxBus?.gain.setTargetAtTime(this.levels.effects*.72,this.ctx.currentTime,.08);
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

  /* ---------------- music scheduler ---------------- */

  private bpm(): number { return 62 + this.intensity * 12; }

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
      this.bell(midi(note-12), t, 0.11, 0.9, 0.16);
    }

    // sparse wandering lead bell (every other bar)
    const barCount = Math.floor(globalStep / 16);
    if (barCount % 2 === 0 && (stepInBar === 0 || stepInBar === 8) && Math.random() < 0.75) {
      this.leadDegree += Math.floor(Math.random() * 5) - 2;
      this.leadDegree = Math.max(0, Math.min(PHRYGIAN.length - 1, this.leadDegree));
      this.bell(midi(55 + PHRYGIAN[this.leadDegree]), t, 0.13, 1.7, 0.25);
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
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.13,t+.025);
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
    modGain.gain.setValueAtTime(freq * .22, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + decay * 0.6);
    mod.connect(modGain); modGain.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol*.18,t+.018);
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
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.55;
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001,t);
    g.gain.linearRampToValueAtTime(vol,t+Math.min(.018,dur*.24));
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001,t);
    g.gain.linearRampToValueAtTime(vol,t+Math.min(.018,dur*.24));
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  click(): void { this.noiseBurst(.055,1100,.045); }
  select(): void { this.noiseBurst(.075,720,.055);this.tone(246,.12,.025,"sine",220); }
  draw(): void { this.noiseBurst(.19,1250,.105);this.tone(190,.12,.016,"sine",165); }
  shuffleSfx(): void { this.noiseBurst(.26,980,.12); }
  playCard(): void { this.noiseBurst(.11,610,.12);this.tone(156,.16,.075,"sine",132); }
  hit(): void { this.noiseBurst(.15,430,.15);this.tone(118,.22,.12,"sine",83); }
  blockedHit(): void { this.tone(356,.20,.045);this.tone(533,.13,.023);this.noiseBurst(.075,1450,.055); }
  playerHurt(): void { this.tone(147,.34,.10,"sine",98);this.noiseBurst(.19,370,.105); }
  blockUp(): void { this.tone(294,.20,.04);this.tone(440,.24,.024); }
  heal(): void { if(!this.ctx)return;const t=this.now();[294,440].forEach((f,i)=>this.bell(f,t+i*.19,.13,1.1,.24)); }
  rotSfx(): void { this.noiseBurst(.27,290,.10,"lowpass");this.tone(98,.32,.045,"sine",73); }
  enemyDie(): void { this.tone(146,.9,.09,"sine",55);this.noiseBurst(.25,230,.085,"lowpass"); }
  playerDie(): void { this.tone(110,1.25,.10,"sine",49);this.noiseBurst(.28,180,.07,"lowpass"); }
  victory(): void { if(!this.ctx)return;const t=this.now();[294,349,440].forEach((f,i)=>this.bell(f,t+i*.25,.15,1.65,.3)); }
  reward(): void { if(!this.ctx)return;const t=this.now();[330,440].forEach((f,i)=>this.bell(f,t+i*.20,.12,1.25,.25)); }
  error(): void { this.tone(174,.15,.045,"sine",155); }

  dispose(): void {
    this.abort.abort();
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.master?.disconnect();
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = null; this.started = false;
  }
}
