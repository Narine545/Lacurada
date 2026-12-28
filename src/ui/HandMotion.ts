import { CARD_BACK_URL } from "../scene/textures";
import { readPreferences } from "../preferences";

export interface ScreenPoint { x: number; y: number; width?: number }
const EASE = "cubic-bezier(.2,.72,.22,1)";

/** One hand, not a second row of tiny 3D cards. Temporary, unpickable printed
 * leaves bridge the visible left draw stacks and the projected lane hit areas. */
export class HandMotion {
  private layer = document.createElement("div");
  private animations = new Set<Animation>();
  private pending = new Set<Promise<void>>();
  private hidden = new Set<HTMLElement>();
  private abort = new AbortController();
  private generation = 0;

  constructor() {
    this.layer.id = "cardFlights";
    this.layer.setAttribute("aria-hidden", "true");
    this.layer.inert = true;
    document.body.appendChild(this.layer);
    const signal = this.abort.signal;
    window.addEventListener("resize", () => this.clear(), { signal });
    window.addEventListener("lacurada:preferences", () => { if (this.reduced) this.clear(); }, { signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.clear(); }, { signal });
  }

  private get reduced(): boolean { return readPreferences().reducedMotion; }

  private animate(node: HTMLElement, frames: Keyframe[], duration: number, delay = 0, easing = EASE): Promise<void> {
    if (this.reduced || !node.isConnected || typeof node.animate !== "function") return Promise.resolve();
    const animation = node.animate(frames, { duration, delay, easing, fill: "both" });
    this.animations.add(animation);
    const promise = animation.finished.catch(() => {}).then(() => {
      this.animations.delete(animation); this.pending.delete(promise); animation.cancel();
    });
    this.pending.add(promise);
    return promise;
  }

  private ghost(card: HTMLElement, kind: string): HTMLElement {
    const rect = card.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = `${card.className} card-flight flight-${kind}`;
    ghost.style.cssText = card.style.cssText;
    Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    ghost.dataset.motion = kind;
    ghost.innerHTML = `${card.innerHTML}<span class="card-flight-back"></span>`;
    ghost.querySelector<HTMLElement>(".card-flight-back")!.style.backgroundImage = `url("${CARD_BACK_URL}")`;
    this.layer.appendChild(ghost);
    return ghost;
  }

  /** Keyed reconciliation calls this only for genuinely new UIDs. Repeat stat
   * syncs never restart a deal or swap a node under a hovering pointer. */
  deal(card: HTMLElement, source: ScreenPoint, index: number): void {
    const rect = card.getBoundingClientRect();
    if (this.reduced || rect.right <= 0 || rect.left >= innerWidth || !rect.width) return;
    const ghost = this.ghost(card, "deal");
    const dx = source.x - rect.left - rect.width / 2, dy = source.y - rect.top - rect.height / 2;
    const scale = Math.max(0.12, Math.min(0.55, (source.width ?? 30) / rect.width));
    const angle = parseFloat(card.style.getPropertyValue("--card-angle")) || 0;
    ghost.dataset.originX = String(source.x); ghost.dataset.originY = String(source.y);
    card.style.visibility = "hidden"; this.hidden.add(card);
    const done = this.animate(ghost, [
      { transform: `translate(${dx}px,${dy}px) scale(${scale}) rotateZ(-14deg) rotateY(180deg)`, opacity: 0.7 },
      { transform: `translate(${dx * .44}px,${dy * .56 - 38}px) scale(.7) rotateZ(7deg) rotateY(74deg)`, opacity: 1, offset: .45 },
      { transform: `translate(0,0) scale(1) rotateZ(${angle}deg) rotateY(0)`, opacity: 1 },
    ], 470, index * 64);
    void done.then(() => { card.style.removeProperty("visibility"); this.hidden.delete(card); ghost.remove(); });
  }

  reflow(before: Map<HTMLElement, DOMRect>): void {
    if (this.reduced) return;
    for (const [card, old] of before) {
      if (!card.isConnected || this.hidden.has(card)) continue;
      const rect = card.getBoundingClientRect(), dx = old.left - rect.left;
      if (Math.abs(dx) > 1) void this.animate(card, [{ transform: `translateX(${dx}px)` }, { transform: "translateX(0)" }], 270);
    }
  }

  async play(card: HTMLElement, destination: ScreenPoint): Promise<void> {
    if (this.reduced) return;
    const rect = card.getBoundingClientRect(), ghost = this.ghost(card, "summon");
    const dx = destination.x - rect.left - rect.width / 2, dy = destination.y - rect.top - rect.height / 2;
    const scale = Math.max(.25, Math.min(.9, (destination.width ?? rect.width * .65) / rect.width));
    await this.animate(ghost, [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * .6}px,${dy * .6 - 35}px) scale(.9) rotateZ(-5deg)`, opacity: 1, offset: .6 },
      { transform: `translate(${dx}px,${dy}px) scale(${scale}) rotateX(22deg)`, opacity: 0 },
    ], 340);
    ghost.remove();
  }

  async sacrifice(card: HTMLElement): Promise<void> {
    if (this.reduced) return;
    const rect = card.getBoundingClientRect(), ghost = this.ghost(card, "sacrifice");
    ghost.classList.add("burning");
    ghost.style.setProperty("--cinder", "#df9e69");
    this.cinders({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, true);
    await this.animate(ghost, [
      { opacity: 1, filter: "brightness(1.2)", clipPath: "inset(0 0 0 0)" },
      { opacity: .85, filter: "sepia(.8) brightness(.6)", clipPath: "inset(0 0 50% 0)", offset: .5 },
      { opacity: 0, filter: "brightness(.2)", clipPath: "inset(0 0 100% 0)" },
    ], 330, 0, "linear");
    ghost.remove();
  }

  /** Many Lives gives blood without burning or hiding a surviving creature. */
  async offer(card: HTMLElement): Promise<void> {
    const leaf = card.querySelector<HTMLElement>(".card-leaf") ?? card;
    await this.animate(leaf, [
      { filter: "brightness(1)", boxShadow: "inset 0 0 0 transparent" },
      { filter: "brightness(1.35) sepia(.25)", boxShadow: "inset 0 0 28px #a62e34b0", offset: .45 },
      { filter: "brightness(1)", boxShadow: "inset 0 0 0 transparent" },
    ], 280);
  }

  async strike(card: HTMLElement, target: ScreenPoint): Promise<void> {
    if (this.reduced) return;
    const rect = card.getBoundingClientRect();
    // The stationary board button remains the hit area, only the printed leaf lifts.
    const leaf = card.querySelector<HTMLElement>(".card-leaf") ?? card;
    const dx = (target.x - rect.left - rect.width / 2) * .12;
    const dy = (target.y - rect.top - rect.height / 2) * .16;
    await this.animate(leaf, [{ transform: "translate(0,0)" }, { transform: `translate(${dx}px,${dy}px) scale(1.06)`, offset: .48 }, { transform: "translate(0,0)" }], 230);
  }

  async move(card: HTMLElement, destination: ScreenPoint): Promise<void> {
    if (this.reduced) return;
    const rect = card.getBoundingClientRect(), ghost = this.ghost(card, "move");
    await this.animate(ghost, [{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${destination.x - rect.left - rect.width / 2}px,${destination.y - rect.top - rect.height / 2}px)`, opacity: .6 }], 210);
    ghost.remove();
  }

  private cinders(point: ScreenPoint, hot: boolean): void {
    if (this.reduced) return;
    for (let i = 0; i < 14; i++) {
      const speck = document.createElement("i"); speck.className = `card-cinder ${hot ? "hot" : "cold"}`;
      speck.style.left = `${point.x + (i % 5 - 2) * 16}px`; speck.style.top = `${point.y + 46}px`;
      this.layer.appendChild(speck);
      void this.animate(speck, [
        { transform: "translate(0,0) rotate(0)", opacity: 0 },
        { opacity: .85, offset: .12 },
        { transform: `translate(${Math.sin(i * 7) * 40}px,${-68 - i % 4 * 25}px) rotate(${i * 31}deg)`, opacity: 0 },
      ], 460 + (i % 3) * 80, i * 12).then(() => speck.remove());
    }
  }

  async settled(): Promise<void> { await Promise.all([...this.pending]); }

  clear(): void {
    this.generation++;
    for (const animation of this.animations) animation.cancel();
    this.animations.clear();
    for (const card of this.hidden) card.style.removeProperty("visibility");
    this.hidden.clear(); this.layer.replaceChildren();
  }
  dispose(): void { this.clear(); this.abort.abort(); this.layer.remove(); }
}
