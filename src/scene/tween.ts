/* Promise-based micro tween engine, driven by the render loop. */

export type EaseFn = (t: number) => number;
export const easeOutCubic: EaseFn = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic: EaseFn = (t) => t * t * t;
export const easeInOut: EaseFn = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutBack: EaseFn = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const easeOutQuad: EaseFn = (t) => 1 - (1 - t) * (1 - t);
/** smooth acceleration then a soft elastic settle — card flights */
export const easeInOutQuint: EaseFn = (t) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2);
export const easeOutExpo: EaseFn = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInBack: EaseFn = (t) => { const c = 1.70158; return (c + 1) * t * t * t - c * t * t; };
/** quadratic bezier point helper for arc paths */
export function bezier2(p0: number[], p1: number[], p2: number[], k: number): number[] {
  const u = 1 - k;
  return [
    u * u * p0[0] + 2 * u * k * p1[0] + k * k * p2[0],
    u * u * p0[1] + 2 * u * k * p1[1] + k * k * p2[1],
    u * u * p0[2] + 2 * u * k * p1[2] + k * k * p2[2],
  ];
}

interface ActiveTween {
  tag?: string;
  elapsed: number;
  duration: number;
  delay: number;
  ease: EaseFn;
  update: (k: number) => void;
  resolve: () => void;
}

export class TweenManager {
  private tweens: ActiveTween[] = [];

  add(durationMs: number, update: (k: number) => void, opts?: { ease?: EaseFn; delay?: number; tag?: string }): Promise<void> {
    // A new tween with the same tag cancels the old one — this is what
    // stops layout/flight tweens fighting over the same card transform.
    if (opts?.tag) this.cancelTag(opts.tag);
    return new Promise((resolve) => {
      this.tweens.push({
        tag: opts?.tag,
        elapsed: 0, duration: Math.max(1, durationMs), delay: opts?.delay ?? 0,
        ease: opts?.ease ?? easeInOut, update, resolve,
      });
    });
  }

  cancelTag(tag: string): void {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      if (this.tweens[i].tag === tag) {
        const [tw] = this.tweens.splice(i, 1);
        tw.resolve();
      }
    }
  }

  delay(ms: number): Promise<void> {
    return this.add(ms, () => {});
  }

  update(dtMs: number): void {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      if (tw.delay > 0) { tw.delay -= dtMs; continue; }
      tw.elapsed += dtMs;
      const k = Math.min(1, tw.elapsed / tw.duration);
      tw.update(tw.ease(k));
      if (k >= 1) {
        this.tweens.splice(i, 1);
        tw.resolve();
      }
    }
  }

  clear(): void {
    for (const tw of this.tweens) tw.resolve();
    this.tweens = [];
  }
}

/** tween a numeric value through a callback */
export function tweenValue(
  tm: TweenManager, from: number, to: number, durationMs: number,
  fn: (v: number) => void, ease: EaseFn = easeInOut, delay = 0,
): Promise<void> {
  return tm.add(durationMs, (k) => fn(from + (to - from) * k), { ease, delay });
}
