import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DungeonSynth } from "./DungeonSynth";

class Param {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn();
}
class Node {
  connect = vi.fn(); disconnect = vi.fn();
  gain = new Param(); frequency = new Param(); detune = new Param(); Q = new Param();
  threshold = new Param(); ratio = new Param(); knee = new Param();
  type = "";
}
class Source extends Node {
  loop = false; buffer: unknown;
  start = vi.fn((_when?: number) => {}); stop = vi.fn((_when?: number) => {});
}
class Context {
  static current: Context;
  currentTime = 0; sampleRate = 8000; destination = new Node();
  sources: Source[] = []; oscillators: Source[] = [];
  resume = vi.fn(async () => {}); suspend = vi.fn(async () => {}); close = vi.fn(async () => {});
  constructor() { Context.current = this; }
  createGain = () => new Node();
  createDynamicsCompressor = () => new Node();
  createConvolver = () => new Source();
  createBiquadFilter = () => new Node();
  createBufferSource = () => { const node = new Source(); this.sources.push(node); return node; };
  createOscillator = () => { const node = new Source(); this.oscillators.push(node); return node; };
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
}

let audio: DungeonSynth;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { hidden: false, addEventListener: vi.fn() });
  vi.stubGlobal("window", { AudioContext: Context, setInterval, clearInterval });
  audio = new DungeonSynth();
});
afterEach(() => { audio.dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("clean dungeon synth", () => {
  it("creates no looping noise bed, while the music still schedules", () => {
    audio.start();
    const ctx = Context.current;
    expect(ctx.sources).toHaveLength(0);
    vi.advanceTimersByTime(80);
    expect(ctx.oscillators.length).toBeGreaterThan(6); // pad, bass and FM bells
    expect(ctx.oscillators.every(node => node.stop.mock.calls.length > 0)).toBe(true);
    expect(ctx.sources.some(node => node.loop)).toBe(false);
  });

  it("retains bounded paper/impact effects and boss percussion, not static", () => {
    audio.intensity = 1;
    audio.start(); audio.draw(); audio.hit();
    const ctx = Context.current;
    expect(ctx.sources).toHaveLength(2);
    ctx.currentTime = 1;
    vi.advanceTimersByTime(80);
    expect(ctx.sources.length).toBeGreaterThan(2); // transient noise hats
    for (const node of ctx.sources) {
      expect(node.loop).toBe(false);
      expect(node.start).toHaveBeenCalledOnce();
      expect(node.stop).toHaveBeenCalledOnce();
      const start = Number(node.start.mock.calls[0][0] ?? 0);
      expect(Number(node.stop.mock.calls[0][0]) - start).toBeLessThanOrEqual(0.3);
    }
  });

  it("gives selection and errors a soft attack, with no square/saw UI buzz",()=>{
    audio.start();const ctx=Context.current,gains:Node[]=[];
    vi.spyOn(ctx,"createGain").mockImplementation(()=>{const n=new Node();gains.push(n);return n;});
    audio.select();audio.error();
    expect(ctx.oscillators.every(n=>n.type==="sine")).toBe(true);
    for(const node of gains){expect(node.gain.setValueAtTime).toHaveBeenCalledWith(.0001,0);expect(node.gain.linearRampToValueAtTime).toHaveBeenCalled();expect(node.gain.exponentialRampToValueAtTime).toHaveBeenCalled();}
  });

  it("starts once, ramps mute and tears down the scheduler/context", () => {
    audio.setMuted(true); audio.start();
    const ctx = Context.current;
    audio.start();
    expect(Context.current).toBe(ctx);
    expect(ctx.resume).toHaveBeenCalledOnce();
    audio.setMuted(false);
    audio.dispose();
    expect(ctx.close).toHaveBeenCalledOnce();
    const count = ctx.oscillators.length;
    vi.advanceTimersByTime(2000);
    expect(ctx.oscillators).toHaveLength(count);
  });
});
