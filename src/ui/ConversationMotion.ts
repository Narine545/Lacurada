import { readPreferences } from "../preferences";

/** Short, interruptible kinetic typography. The complete sentence is present
 * for assistive technology from the start; answers are never timer-locked. */
export class ConversationMotion {
  private animations: Animation[] = [];
  private abort = new AbortController();
  private disposed = false;
  constructor(private root: HTMLElement) {
    root.dataset.reveal = "complete";
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (readPreferences().reducedMotion || media.matches || typeof root.animate !== "function") return;
    root.dataset.reveal = "playing";
    const reduce = () => { if (readPreferences().reducedMotion || media.matches) this.finish(); };
    window.addEventListener("lacurada:preferences", reduce, { signal: this.abort.signal });
    media.addEventListener("change", reduce, { signal: this.abort.signal });
    root.querySelectorAll<HTMLElement>("[data-motion-text]").forEach((node, block) => {
      const text = node.textContent ?? "", spoken = document.createElement("span"), flow = document.createElement("span");
      spoken.className = "sr-only"; spoken.textContent = text;
      flow.className = "type-flow"; flow.setAttribute("aria-hidden", "true");
      const words = text.match(/\S+\s*/gu) ?? [];
      words.forEach((word, i) => {
        const mask = document.createElement("span"), ink = document.createElement("span");
        mask.className = "type-mask"; ink.className = "type-word"; ink.textContent = word.trimEnd();
        mask.appendChild(ink); flow.appendChild(mask); if (/\s$/u.test(word)) flow.appendChild(document.createTextNode(" "));
        if (block === 0 && i === words.length - 1) ink.classList.add("type-accent");
        this.animations.push(ink.animate([
          { transform: "translateY(108%) rotate(2deg)", opacity: 0 },
          { transform: "translateY(0) rotate(0)", opacity: 1 },
        ], { duration: block === 0 ? 620 : 460, delay: block * 160 + i * (block === 0 ? 65 : 22), easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
      });
      node.replaceChildren(spoken, flow);
    });
    root.querySelectorAll<HTMLElement>(".conversation-response, .conversation-meta, .conversation-ornament").forEach((node, i) => {
      this.animations.push(node.animate([
        { opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" },
      ], { duration: 620, delay: 320 + i * 65, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
    });
    const skip = root.querySelector<HTMLButtonElement>("[data-finish-reveal]");
    skip?.addEventListener("click", () => this.finish(), { signal: this.abort.signal });
    root.querySelector(".conversation-copy")?.addEventListener("click", () => this.finish(), { signal: this.abort.signal });
    root.addEventListener("keydown", event => {
      if ((event.key === " " || event.key === "Enter") && !(event.target as HTMLElement).closest("button,input,select,a")) { event.preventDefault(); this.finish(); }
    }, { signal: this.abort.signal });
    void Promise.all(this.animations.map(a => a.finished.catch(() => {}))).then(() => {
      if (!this.disposed) root.dataset.reveal = "complete";
    });
  }
  finish(): void { for (const animation of this.animations) animation.finish(); this.root.dataset.reveal = "complete"; }
  dispose(): void { this.disposed = true; this.abort.abort(); for (const animation of this.animations) animation.cancel(); this.animations = []; }
}

export const conversationOrnament = `<svg class="conversation-ornament" viewBox="0 0 112 72" fill="none" aria-hidden="true"><path d="M5 37c20 0 24-20 43-20M107 37c-20 0-24-20-43-20M5 40c20 0 24 14 43 14M107 40c-20 0-24 14-43 14" stroke="currentColor" stroke-width=".65"/><path d="M56 3c-18 8-20 34 0 44-11-14-7-31 0-44Z" fill="currentColor"/><path d="m67 24 2.4 6.7 6.6 2.3-6.6 2.3L67 42l-2.4-6.7-6.6-2.3 6.6-2.3L67 24ZM56 57l2 4-2 4-2-4 2-4Z" fill="currentColor"/><path d="M24 36h8m48 0h8" stroke="currentColor" stroke-width=".7"/></svg>`;

export function conversationBody(speech: string, choices: string, meta: string, chapter: string): string {
  return `<div class="conversation-layout"><div class="conversation-copy"><div class="conversation-kicker">${conversationOrnament}<span>${chapter}</span></div><blockquote class="visit-speech" data-motion-text>${speech}</blockquote><button class="reveal-skip" data-finish-reveal>ПОКАЗАТЬ СРАЗУ <span>↵</span></button></div><div class="conversation-choices"><span class="conversation-your-reply">ТВОЙ ОТВЕТ</span><div class="visit-responses">${choices}</div><div class="conversation-meta">${meta}</div></div></div>`;
}

export function conversationResponse(id: string, label: string, index: number, primary = false, extra = ""): string {
  return `<button ${id ? `id="${id}"` : ""} ${extra} ${primary ? "autofocus" : ""} class="conversation-response ${primary ? "response-primary" : ""}"><span class="response-number">${String(index).padStart(2,"0")}</span><span class="response-label">${label}</span><span class="response-arrow" aria-hidden="true">↗</span></button>`;
}
