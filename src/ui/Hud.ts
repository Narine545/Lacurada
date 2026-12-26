import type { CardDef, EnemyDef, EnemyMove } from "../game/types";
import type { CombatEngine } from "../game/combatEngine";
import { CARDS, cardDef } from "../game/cards";
import { cardArtURL, getEnemyImageURL } from "../scene/textures";
import { ENCOUNTERS, type DepthInfo } from "../game/enemies";
import { icon, seal } from "./icons";
import { readPreferences, savePreferences } from "../preferences";
import { HandMotion, type ScreenPoint } from "./HandMotion";
import { newRunSeed } from "../game/runStorage";

export interface HudCallbacks {
  onCardClick: (uid: number) => void;
  onCardDblClick: (uid: number) => void;
  onCardHover: (uid: number | null) => void;
  onEndTurn: () => void;
  onEnemyClick: () => void;
  onEnemyHover: (hover: boolean) => void;
  onMusicToggle: () => void;
  onHelp: () => void;
  onDeck: () => void;
  onPile: (pile: "draw" | "discard" | "exhaust") => void;
  onRestart: () => void;
}

const TYPE_RU: Record<string, string> = { attack: "АТАКА", skill: "РИТУАЛ", power: "СИЛА" };
const RARITY_RU: Record<string, string> = { common: "Обычная", uncommon: "Необычная", rare: "Редкая", curse: "Проклятая" };
const pad = (value: number): string => String(value).padStart(2, "0");
const el = (id: string): HTMLElement => document.getElementById(id)!;

export function intentLabel(move: EnemyMove, strength: number): string {
  const parts: string[] = [];
  if (move.damage) parts.push(`${move.damage + strength}${(move.hits ?? 1) > 1 ? " × " + move.hits : ""} урона`);
  if (move.block) parts.push(`блок ${move.block}`);
  if (move.strength) parts.push(`сила +${move.strength}`);
  if (move.weak) parts.push(`слабость ${move.weak}`);
  if (move.vulnerable) parts.push(`уязвимость ${move.vulnerable}`);
  if (move.rot) parts.push(`гниение ${move.rot}`);
  if (move.heal) parts.push(`лечение ${move.heal}`);
  return parts.join(" · ") || move.name;
}

function statusChips(status: { vulnerable: number; weak: number; rot: number; strength: number }): string {
  return [
    status.vulnerable > 0 ? `<span class="chip bad" title="Получает на 50% больше урона">УЯЗВ. ${status.vulnerable}</span>` : "",
    status.weak > 0 ? `<span class="chip bad" title="Наносит на 25% меньше урона">СЛАБ. ${status.weak}</span>` : "",
    status.rot > 0 ? `<span class="chip rot" title="Урон в начале хода; затем гниение уменьшается на 1">ГНИЕНИЕ ${status.rot}</span>` : "",
    status.strength > 0 ? `<span class="chip buff" title="Дополнительный урон каждого удара">СИЛА +${status.strength}</span>` : "",
  ].join("");
}

export function cardHTML(def: CardDef, opts?: { uid?: number; selected?: boolean; playable?: boolean; big?: boolean; index?: number }): string {
  const interactive = opts?.uid !== undefined;
  const tag = interactive ? "button" : "article";
  const index = opts?.index ?? 0;
  const typeIcon = def.type === "attack" ? "sword" : def.type === "power" ? "eye" : "moon";
  return `<${tag} ${interactive ? `type="button" data-uid="${opts.uid}" aria-pressed="${!!opts?.selected}" aria-label="${def.name}. Цена ${def.cost}. ${def.text}"` : ""}
    class="hcard card-${def.type} rarity-${def.rarity} ${def.text.length > 49 ? "card-long" : ""} ${opts?.big ? "big" : ""} ${opts?.selected ? "selected" : ""} ${opts?.playable === false ? "unplayable" : ""}"
    style="--card-angle:${(index - 2) * 1.6}deg;--accent:${def.type === "attack" ? "#ae7770" : def.type === "power" ? "#b7e64a" : "#819f96"}">
    <span class="card-leaf">
      <span class="hart-wrap"><img class="hart" src="${cardArtURL(def)}" alt="" draggable="false" loading="${interactive ? "eager" : "lazy"}"/></span>
      <span class="card-heading"><span class="cost">${def.cost}<span class="sr-only"> угля</span></span></span>
      <span class="card-copy"><span class="cname">${def.name}</span><span class="ctext">${def.text.replace(/(\d+)/g, '<b>$1</b>')}</span></span>
      <span class="card-bottom"><span class="ctype">${icon(typeIcon)}${TYPE_RU[def.type]}</span><span class="card-rarity" title="${RARITY_RU[def.rarity]}">${def.rarity === "rare" ? "✦" : def.rarity === "uncommon" ? "◇" : "·"}</span>${interactive ? `<kbd>${index + 1}</kbd>` : `<span class="reward-rarity">${RARITY_RU[def.rarity]}</span>`}</span>
    </span>
  </${tag}>`;
}

/** A printed page around a living diorama. Native dialogs provide focus containment,
 * inert background, keyboard dismissal and focus restoration without a UI dependency.
 */
export class Hud {
  private root: HTMLElement;
  private dialog: HTMLDialogElement;
  private handSignature = "";
  private muted = true;
  private motion: HandMotion;
  private handFrozen = false;
  private pileSource: () => ScreenPoint = () => ({ x: innerWidth / 3, y: innerHeight / 2 });
  private runSeed = 0;
  private runSaved = false;
  private currentEnemy = ENCOUNTERS[0];
  private logCount = 0;
  private canCloseDialog = true;
  private onDialogClose: (() => void) | null = null;
  private bannerTimer: number | undefined;
  private abort = new AbortController();

  constructor(private cb: HudCallbacks) {
    this.root = el("hud");
    this.root.innerHTML = `
      <header class="masthead">
        <button class="brand" id="btnBrand" aria-label="Lacurada — ритуальная камера"><span class="brand-word">Lacurada</span><span class="brand-sub">A GUIDE TO WHAT REMAINS</span></button>
        <span class="masthead-rule"></span>
        <nav class="main-nav" aria-label="Архив">
          <button class="nav-link active" id="btnRitual" aria-current="page"><span class="live-dot"></span>РИТУАЛ</button>
          <button class="nav-link" id="btnBestiary">БЕСТИАРИЙ</button>
          <button class="nav-link" id="btnDeck">КОЛОДА <span id="deckCount" class="nav-count">10</span></button>
        </nav>
        <div class="system-nav">
          <button id="btnHelp" class="guide-button" aria-label="Руководство по ритуалу (H)" title="Руководство (H)">${icon("book")}<span>РУКОВОДСТВО</span></button>
          <span class="nav-divider"></span>
          <button id="btnMusic" class="icon-button" aria-label="Включить звук (M)" aria-pressed="false" title="Включить звук (M)">${icon("muted")}</button>
          <button id="btnSettings" class="icon-button" aria-label="Настройки печати и графики" title="Настройки">${icon("settings")}</button>
        </div>
      </header>

      <div class="left-margin">
      <aside class="chapter-panel" aria-label="Текущая глава">
        <div class="folio-label"><span class="tiny-cross">✛</span> ЗАПРЕТНЫЙ АРХИВ <span class="folio-index">/ 001</span></div>
        <div class="chapter-overline" id="depthLine">ГЛУБИНА I · GREENGRAVE</div>
        <h1>Ритуальная<br><em>камера</em><span class="title-period">.</span></h1>
        <div class="chapter-english">THE RITUAL CHAMBER</div>
        <p class="chapter-lore">Камень помнит тех,<br>кто не вернулся.<br>Не позволяй ему<br>запомнить тебя.</p>
        <section class="wayfinder" aria-label="Пройденные глубины">
          <div class="micro-label">ПУТЬ ЧИТАТЕЛЯ <span id="depthCount">01 / 08</span></div>
          <ol id="depthRoute">${ENCOUNTERS.map((_, i) => `<li class="${i === 0 ? "current" : ""}" title="Глубина ${i + 1}"><span>${i + 1}</span></li>`).join("")}</ol>
        </section>
        <div class="marginalia"><div class="micro-label"><span>†</span> ЗАМЕТКА НА ПОЛЯХ</div><p id="marginQuote">Не каждый, кто протягивает руку, желает помочь.</p><button id="btnFootnote" class="text-button">О ПРАВИЛАХ РИТУАЛА ${icon("arrow")}</button></div>
        <details class="chronicle" id="logPanel"><summary>ХРОНИКА <span id="eventCount">00</span><span>+</span></summary><div id="log" role="log" aria-label="Хроника боя" aria-live="off"></div></details>
      </aside>

      <section id="playerPanel" class="player-panel" aria-label="Читатель">
        <div class="reader-identity">${seal}<div><div class="micro-label">ЧИТАТЕЛЬ</div><span>THE READER</span></div><span class="reader-level">I</span></div>
        <div class="player-health-line"><span>ЖИЗНЬ</span><span id="phpText">78 <small>/ 78</small></span></div>
        <div class="health-track" role="progressbar" aria-label="Жизнь читателя" id="playerHealth"><div id="phpBar"></div></div>
        <div class="resource-row"><div class="ember-symbol">${icon("ember")}</div><div class="ember-resource"><span class="micro-label">УГОЛЬ</span><div id="embers" class="ember-pips"></div></div><div class="energy-number" id="energyNumber">3<small>/3</small></div><div id="pBlock" class="player-block" title="Блок поглощает урон в этом ходу">${icon("shield")}<b>00</b></div></div>
        <div id="pStatus" class="status-row"></div><div id="pPowers" class="powers"></div>
      </section>
      </div>

      <div class="scene-frame" aria-hidden="false">
        <div class="scene-top"><span class="plate-number">ТАБЛ. <b id="plateNumber">I</b> <span>—</span> СВЯТИЛИЩЕ ПЕПЛА</span><button id="btnInspect" class="text-button inspect-button" aria-pressed="false">${icon("eye")}<span>ОСМОТРЕТЬ</span></button></div>
        <i class="registration reg-tl" aria-hidden="true"></i><i class="registration reg-tr" aria-hidden="true"></i><i class="registration reg-bl" aria-hidden="true"></i><i class="registration reg-br" aria-hidden="true"></i>
        <span class="plate-vertical">FIG. 001 — MEMENTO CINERIS</span>
        <div id="targetPrompt" class="target-prompt hidden">НАЖМИТЕ НА СУЩЕСТВО<span>ESC — ОТМЕНА</span></div>
        <div class="scene-bottom"><span class="fine-line"></span><span id="phaseLabel"><i class="live-dot"></i> ВАШ ХОД <b>01</b></span><span class="fine-line"></span></div>
      </div>

      <div class="right-margin">
      <aside class="bestiary-panel" aria-label="Противник">
        <div class="folio-label"><span class="bestiary-cross">✛</span> БЕСТИАРИЙ <span id="encounterNumber">/ 001</span></div>
        <div class="enemy-ornament" aria-hidden="true"><span></span>${icon("skull")}<span></span></div>
        <section id="enemyPanel">
          <button id="enemyTarget" class="enemy-name-button" title="Атаковать выбранной картой"><h2 id="enemyName">Сомнительный<br>друг</h2><span id="enemyTitle" class="enemy-english">THE DUBIOUS FRIEND</span></button>
          <div class="enemy-health-line"><span>ЖИЗНЬ</span><span id="ehpText">30 <small>/ 30</small></span></div>
          <div class="health-track enemy-health" role="progressbar" aria-label="Жизнь противника" id="enemyHealth"><div id="ehpBar"></div></div>
          <div id="eStatus" class="status-row"></div><span id="eBlock" class="block-badge hidden"></span>
        </section>
        <section class="intent-section"><div class="micro-label">НАМЕРЕНИЕ ПРОТИВНИКА</div><div class="intent-row"><span class="intent-icon" id="intentIcon">${icon("sword")}</span><div><div class="intent-name" id="intentName">Душное объятие</div><div class="intent-detail" id="intent">Нанесёт 6 урона</div></div><strong id="intentValue">6</strong></div></section>
        <p class="enemy-whisper" id="enemyWhisper">Он рад тебе.<br>Наверное.</p>
        <button class="text-button enemy-read" id="btnReadEnemy">ЗАПИСЬ О СУЩЕСТВЕ <span>↗</span></button>
        <div class="danger-note"><i></i><span>НЕ ВСЁ МЁРТВОЕ НЕПОДВИЖНО</span></div>
      </aside>

      <section class="turn-panel"><div class="turn-number"><span class="micro-label">РИТУАЛ ПРОДОЛЖАЕТСЯ</span><span>ХОД <b id="turnNumber">01</b></span></div><button id="endTurn" class="end-turn"><span>ЗАВЕРШИТЬ ХОД</span>${icon("arrow")}</button><div class="turn-key">ИЛИ НАЖМИТЕ <kbd>E</kbd></div><button class="restart-button" id="btnRestart">${icon("restart")} НОВЫЙ СПУСК</button></section>
      </div>

      <section id="handWrap" aria-label="Карты в руке"><div id="hint" class="hand-hint" role="status" aria-live="polite">Выберите карту. Пусть камень запомнит.</div><div id="hand" class="hand"></div><div class="hand-colophon"><button id="btnDrawPile" class="pile-label">ДОБОР <b id="drawCount">05</b></button><span id="handCaption">КОСТИ, ПЕПЕЛ И НЕСКОЛЬКО ОБЕЩАНИЙ</span><button id="btnExhaustPile" class="pile-label hidden">ИСТЛЕЛО <b id="exhaustCount">00</b></button><button id="btnDiscardPile" class="pile-label">СБРОС <b id="discardCount">00</b></button></div></section>
      <footer class="colophon"><span class="archive-imprint">LACURADA <i>©</i> ЗАПРЕТНЫЙ АРХИВ</span><button id="btnRunInfo" class="run-imprint" title="Seed и память спуска">SEED <b id="runSeed">—</b><i class="save-dot"></i><span id="saveState">ПАМЯТЬ КАМНЯ</span></button><span class="key-legend"><kbd>1—5</kbd> КАРТА <span>·</span><kbd>КЛИК</kbd> ЦЕЛЬ <span>·</span><kbd>E</kbd> КОНЕЦ ХОДА</span><span>ТОМ I <i>✦</i> СТР. <b id="pageNumber">001</b> / 008</span></footer>
      <div id="banner" class="battle-banner" aria-live="polite"><span id="bannerMain"></span><em id="bannerSub"></em></div>
    `;
    this.motion = new HandMotion();
    this.dialog = document.createElement("dialog");
    this.dialog.id = "codexDialog";
    this.dialog.setAttribute("aria-labelledby", "dialogTitle");
    document.body.appendChild(this.dialog);
    this.bind();
    this.setMusicMuted(true);
  }

  get hasOverlay(): boolean { return this.dialog.open; }

  private bind(): void {
    const signal = this.abort.signal;
    const click = (id: string, fn: () => void) => el(id).addEventListener("click", fn, { signal });
    const hand = el("hand");
    hand.addEventListener("click", (event) => {
      const card = (event.target as Element).closest<HTMLElement>("[data-uid]");
      if (card) this.cb.onCardClick(Number(card.dataset.uid));
    }, { signal });
    hand.addEventListener("dblclick", (event) => {
      const card = (event.target as Element).closest<HTMLElement>("[data-uid]");
      if (card) this.cb.onCardDblClick(Number(card.dataset.uid));
    }, { signal });
    hand.addEventListener("pointerover", (event) => {
      const card = (event.target as Element).closest<HTMLElement>("[data-uid]");
      if (card && !card.contains(event.relatedTarget as Node | null)) this.cb.onCardHover(Number(card.dataset.uid));
    }, { signal });
    hand.addEventListener("pointerleave", () => this.cb.onCardHover(null), { signal });
    hand.addEventListener("focusin", (event) => {
      const card = (event.target as Element).closest<HTMLElement>("[data-uid]");
      if (card) this.cb.onCardHover(Number(card.dataset.uid));
    }, { signal });
    hand.addEventListener("focusout", (event) => { if (!hand.contains(event.relatedTarget as Node | null)) this.cb.onCardHover(null); }, { signal });
    click("endTurn", this.cb.onEndTurn); click("enemyTarget", this.cb.onEnemyClick);
    for (const event of ["pointerenter", "focus"] as const) el("enemyTarget").addEventListener(event, () => this.cb.onEnemyHover(true), { signal });
    for (const event of ["pointerleave", "blur"] as const) el("enemyTarget").addEventListener(event, () => this.cb.onEnemyHover(false), { signal });
    click("btnMusic", this.cb.onMusicToggle); click("btnHelp", this.cb.onHelp); click("btnFootnote", this.cb.onHelp);
    click("btnDeck", this.cb.onDeck); click("btnRestart", this.cb.onRestart);
    click("btnBestiary", () => this.showBestiary()); click("btnReadEnemy", () => this.showBestiary());
    click("btnSettings", () => this.showSettings()); click("btnRunInfo", () => this.showSettings());
    click("btnDrawPile", () => this.cb.onPile("draw")); click("btnDiscardPile", () => this.cb.onPile("discard")); click("btnExhaustPile", () => this.cb.onPile("exhaust"));
    click("btnInspect", () => this.toggleInspect());
    const ritual = () => { if (document.body.classList.contains("inspecting")) this.toggleInspect(); this.hideTooltip(); };
    click("btnRitual", ritual); click("btnBrand", ritual);
    window.addEventListener("keydown", (event) => {
      if (!this.dialog.open && event.key === "Escape" && document.body.classList.contains("inspecting")) this.toggleInspect();
    }, { signal });
    this.dialog.addEventListener("cancel", (event) => { if (!this.canCloseDialog) event.preventDefault(); }, { signal });
    this.dialog.addEventListener("close", () => { if (this.dialog.open) return; document.body.classList.remove("modal-open"); this.onDialogClose?.(); this.onDialogClose = null; }, { signal });
    this.dialog.addEventListener("click", (event) => {
      if ((event.target as Element).closest("[data-close-dialog]")) this.hideOverlays();
      // A click on the backdrop closes optional codex pages, never rewards or outcomes.
      if (event.target === this.dialog && this.canCloseDialog) {
        const rect = this.dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) this.hideOverlays();
      }
    }, { signal });
  }

  private toggleInspect(): void {
    const inspecting = document.body.classList.toggle("inspecting");
    el("btnInspect").setAttribute("aria-pressed", String(inspecting));
    el("btnInspect").innerHTML = `${icon("eye")}<span>${inspecting ? "ВЕРНУТЬ ИНТЕРФЕЙС" : "ОСМОТРЕТЬ"}</span>`;
    this.hideTooltip();
  }

  setMusicMuted(muted: boolean): void {
    this.muted = muted;
    const label = muted ? "Включить звук (M)" : "Выключить звук (M)";
    el("btnMusic").innerHTML = icon(muted ? "muted" : "sound");
    el("btnMusic").setAttribute("aria-pressed", String(!muted));
    el("btnMusic").setAttribute("aria-label", label);
    el("btnMusic").title = label;
    const setting = document.getElementById("settingSound");
    if (setting) { setting.textContent = muted ? "ВКЛЮЧИТЬ ЗВУК" : "ВЫКЛЮЧИТЬ ЗВУК"; setting.setAttribute("aria-pressed", String(!muted)); }
  }
  isMuted(): boolean { return this.muted; }

  sync(engine: CombatEngine, info: { depth: DepthInfo; selectedUid: number | null; busy: boolean; drawCount: number; discardCount: number; exhaustCount: number; deckTotal: number; targeting: boolean; instantHand?: boolean }): void {
    const p = engine.player, e = engine.enemy, def = engine.enemyDef;
    const depthIndex = ENCOUNTERS.findIndex((entry) => entry.id === def.id);
    this.currentEnemy = def;
    el("depthLine").textContent = `ГЛУБИНА ${info.depth.depth} · ${info.depth.placeEn}`;
    el("depthCount").textContent = `${pad(depthIndex + 1)} / 08`;
    el("plateNumber").textContent = info.depth.depth;
    el("encounterNumber").textContent = `/ ${String(depthIndex + 1).padStart(3, "0")}`;
    el("pageNumber").textContent = String(depthIndex + 1).padStart(3, "0");
    el("depthRoute").querySelectorAll("li").forEach((node, i) => { node.classList.toggle("current", i === depthIndex); node.classList.toggle("passed", i < depthIndex); if (i === depthIndex) node.setAttribute("aria-current", "step"); else node.removeAttribute("aria-current"); });
    el("enemyName").textContent = def.name;
    el("enemyTitle").textContent = def.title;
    el("enemyTarget").setAttribute("aria-label", info.targeting ? `Атаковать: ${def.name}` : `Противник: ${def.name}. Сначала выберите карту атаки.`);
    el("enemyTarget").classList.toggle("targeting", info.targeting && !info.busy);
    el("marginQuote").textContent = depthIndex === 0 ? "Не каждый, кто протягивает руку, желает помочь." : info.depth.whisper;
    el("enemyWhisper").textContent = depthIndex === 0 ? "Он рад тебе.\nНаверное." : def.intro;
    const updateHealth = (prefix: "p" | "e", value: number, max: number, id: string) => {
      el(`${prefix}hpBar`).style.width = `${Math.max(0, value / max * 100)}%`;
      el(`${prefix}hpText`).innerHTML = `${Math.max(0, value)} <small>/ ${max}</small>`;
      el(id).setAttribute("aria-valuenow", String(Math.max(0, value))); el(id).setAttribute("aria-valuemin", "0"); el(id).setAttribute("aria-valuemax", String(max));
    };
    updateHealth("p", p.hp, p.maxHp, "playerHealth"); updateHealth("e", e.hp, e.maxHp, "enemyHealth");
    el("pBlock").innerHTML = `${icon("shield")}<b>${pad(p.block)}</b>`;
    el("pBlock").classList.toggle("has-block", p.block > 0);
    el("pBlock").setAttribute("aria-label", `Блок: ${p.block}`);
    el("eBlock").classList.toggle("hidden", e.block <= 0); el("eBlock").innerHTML = `${icon("shield")} БЛОК ${e.block}`;
    el("embers").innerHTML = Array.from({ length: p.maxEnergy }, (_, i) => `<i class="ember-pip ${i < p.energy ? "lit" : ""}"></i>`).join("");
    el("energyNumber").innerHTML = `${p.energy}<small>/${p.maxEnergy}</small>`;
    el("energyNumber").setAttribute("aria-label", `Уголь: ${p.energy} из ${p.maxEnergy}`);
    el("pStatus").innerHTML = statusChips(p.status); el("eStatus").innerHTML = statusChips(e.status);
    el("pPowers").innerHTML = [p.flameGuard > 0 ? `<span class="chip buff">СТРАЖА ${p.flameGuard}</span>` : "", p.drawBonus > 0 ? `<span class="chip buff">+${p.drawBonus} КАРТА</span>` : "", p.emberBonus > 0 ? `<span class="chip buff">+${p.emberBonus} УГОЛЬ</span>` : ""].join("");
    const move = e.intent, ended = engine.phase === "won" || engine.phase === "lost";
    el("intentName").textContent = ended ? engine.phase === "won" ? "Повержен" : "Ритуал окончен" : move.name;
    el("intent").textContent = ended ? "Камень запомнил." : intentLabel(move, e.status.strength);
    el("intentValue").textContent = ended ? "—" : String(move.damage ? move.damage + e.status.strength : move.block || move.strength || move.rot || move.weak || move.vulnerable || "†");
    el("intentIcon").innerHTML = icon(move.damage ? "sword" : move.block ? "shield" : "eye");
    el("deckCount").textContent = String(info.deckTotal); el("drawCount").textContent = pad(info.drawCount); el("discardCount").textContent = pad(info.discardCount);
    el("exhaustCount").textContent = pad(info.exhaustCount);
    el("btnExhaustPile").classList.toggle("hidden", info.exhaustCount === 0);
    el("handCaption").classList.toggle("hidden", info.exhaustCount > 0);
    el("turnNumber").textContent = pad(engine.turn || 1);
    const playerTurn = engine.phase === "player";
    el("phaseLabel").innerHTML = `<i class="live-dot ${info.busy ? "waiting" : ""}"></i> ${ended ? "РИТУАЛ ОКОНЧЕН" : info.busy ? "КАМЕНЬ ШЕПЧЕТ" : playerTurn ? "ВАШ ХОД" : "ХОД ПРОТИВНИКА"} <b>${pad(engine.turn || 1)}</b>`;
    (el("endTurn") as HTMLButtonElement).disabled = info.busy || !playerTurn;
    el("targetPrompt").classList.toggle("hidden", !info.targeting || info.busy);
    document.body.classList.toggle("is-targeting", info.targeting && !info.busy);
    const signature = engine.hand.map((card) => `${card.uid}:${card.defId}`).join("|");
    const hand = el("hand");
    if (!this.handFrozen && signature !== this.handSignature) {
      const before = this.handBounds();
      const keep = new Set(engine.hand.map(card => String(card.uid)));
      for (const node of [...hand.children] as HTMLElement[]) if (!keep.has(node.dataset.uid!)) node.remove();
      this.handSignature = signature;
      const added: HTMLElement[] = [];
      engine.hand.forEach((card, index) => {
        let node = hand.querySelector<HTMLButtonElement>(`[data-uid="${card.uid}"]`);
        if (!node) {
          const template = document.createElement("template");
          template.innerHTML = cardHTML(cardDef(card.defId), { uid: card.uid, index });
          node = template.content.firstElementChild as HTMLButtonElement;
          added.push(node);
        }
        node.style.setProperty("--card-angle", `${(index - 2) * 1.6}deg`);
        node.querySelector("kbd")!.textContent = String(index + 1);
        hand.appendChild(node);
      });
      hand.style.setProperty("--hand-count", String(engine.hand.length));
      if (!info.instantHand) {
        this.motion.reflow(before);
        const source = this.pileSource();
        added.forEach((card, index) => this.motion.deal(card, source, index));
      }
    }
    for (const instance of engine.hand) {
      const card = hand.querySelector<HTMLButtonElement>(`[data-uid="${instance.uid}"]`);
      if (!card) continue;
      const playable = cardDef(instance.defId).cost <= p.energy && playerTurn;
      card.classList.toggle("unplayable", !playable); card.classList.toggle("selected", instance.uid === info.selectedUid);
      card.setAttribute("aria-pressed", String(instance.uid === info.selectedUid)); card.setAttribute("aria-disabled", String(!playable || info.busy));
      card.disabled = info.busy;
    }
    hand.classList.toggle("busy", info.busy);
    hand.setAttribute("aria-busy", String(info.busy));
    for (const id of ["btnHelp", "btnDeck", "btnBestiary", "btnSettings", "btnReadEnemy", "btnRestart", "btnDrawPile", "btnDiscardPile", "btnExhaustPile", "btnRunInfo"]) {
      (el(id) as HTMLButtonElement).disabled = info.busy;
    }
    const largeHand = engine.hand.length > 6;
    hand.classList.toggle("large-hand", largeHand);
    hand.setAttribute("aria-label", `Карты в руке: ${engine.hand.length}.${largeHand ? " Листайте по горизонтали." : ""}`);
    el("handCaption").textContent = largeHand ? `КАРТ В РУКЕ: ${engine.hand.length} · ЛИСТАЙТЕ →` : "КОСТИ, ПЕПЕЛ И НЕСКОЛЬКО ОБЕЩАНИЙ";
  }

  setPileSource(project: () => ScreenPoint): void { this.pileSource = project; }
  freezeHand(frozen: boolean): void { this.handFrozen = frozen; }
  whenHandSettled(): Promise<void> { return this.motion.settled(); }
  clearHandInstant(): void {
    this.motion.clear(); el("hand").replaceChildren(); this.handSignature = ""; this.handFrozen = false;
  }
  private handBounds(): Map<HTMLElement, DOMRect> {
    return new Map([...el("hand").children].map(node => [node as HTMLElement, node.getBoundingClientRect()]));
  }
  playCardAnim(uid: number, def: CardDef, altar: ScreenPoint, enemy: ScreenPoint, discard: ScreenPoint): Promise<void> {
    const card = el("hand").querySelector<HTMLElement>(`[data-uid="${uid}"]`);
    if (!card) return Promise.resolve();
    const before = this.handBounds(); before.delete(card);
    const animation = this.motion.play(card, def, altar, enemy, discard);
    card.remove(); this.motion.reflow(before); this.handSignature = "";
    return animation;
  }
  discardHandAnim(pile: ScreenPoint): Promise<void> {
    const animation = this.motion.discard([...el("hand").children] as HTMLElement[], pile);
    el("hand").replaceChildren(); this.handSignature = "";
    return animation;
  }
  setRunInfo(seed: number, saved: boolean): void {
    this.runSeed = seed; this.runSaved = saved;
    el("runSeed").textContent = String(seed);
    el("saveState").textContent = saved ? "СОХРАНЕНО" : "БЕЗ ЗАПИСИ";
    el("btnRunInfo").classList.toggle("unsaved", !saved);
    el("btnRunInfo").setAttribute("aria-label", `Seed ${seed}. ${saved ? "Спуск сохранён в этом браузере." : "Браузер не разрешает сохранять спуск."} Открыть свойства спуска.`);
  }

  setHint(text: string): void { el("hint").textContent = text || "Выберите карту. Пусть камень запомнит."; }
  log(message: string, kind: "bad" | "good" | "rot" | "sys" | "" = ""): void {
    const line = document.createElement("div"); line.className = `log-line ${kind}`; line.textContent = message;
    const log = el("log"); log.appendChild(line); while (log.children.length > 60) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight; el("eventCount").textContent = pad(++this.logCount);
  }
  clearLog(): void { el("log").innerHTML = ""; this.logCount = 0; el("eventCount").textContent = "00"; this.handSignature = ""; }
  banner(main: string, sub = "", kind: "" | "enemy" | "boss" = ""): void {
    window.clearTimeout(this.bannerTimer);
    el("bannerMain").textContent = main; el("bannerSub").textContent = sub;
    el("banner").className = `battle-banner ${kind}`; void el("banner").offsetWidth; el("banner").classList.add("show");
    this.bannerTimer = window.setTimeout(() => el("banner").classList.remove("show"), 2100);
  }
  floatText(x: number, y: number, text: string, kind: "dmg" | "blocked" | "heal" | "rot" | "info" | "block" = "dmg"): void {
    const floater = document.createElement("span"); floater.className = `floater ${kind}`; floater.textContent = text;
    floater.style.left = `${x}px`; floater.style.top = `${y}px`; el("floaters").appendChild(floater);
    window.setTimeout(() => floater.remove(), 1400);
  }
  hurtFlash(): void { document.body.classList.remove("hurt"); void document.body.offsetWidth; document.body.classList.add("hurt"); }
  showTooltip(def: CardDef, x: number, y: number): void {
    // The hand already contains full rules. The margin note only adds flavour, above it.
    const tooltip = el("tooltip");
    tooltip.innerHTML = `<span>${RARITY_RU[def.rarity]} · ${TYPE_RU[def.type]}</span><strong>${def.name}</strong><p>${def.text}</p>${def.flavor ? `<em>«${def.flavor}»</em>` : ""}`;
    const handTop = el("hand").getBoundingClientRect().top;
    const inHand = y >= handTop - 30;
    tooltip.style.left = `${Math.max(12, Math.min(window.innerWidth - 254, x - 120))}px`;
    tooltip.style.top = `${Math.max(100, Math.min(window.innerHeight - 180, inHand ? handTop - 180 : y - 145))}px`;
    if (!window.matchMedia("(hover: none)").matches && !this.hasOverlay && x > 0) tooltip.classList.remove("hidden");
  }
  hideTooltip(): void { el("tooltip").classList.add("hidden"); }

  private openDialog(title: string, body: string, options?: { closable?: boolean; className?: string; eyebrow?: string }): void {
    this.hideTooltip();
    const wasOpen = this.dialog.open;
    if (wasOpen) { this.onDialogClose?.(); this.onDialogClose = null; }
    this.canCloseDialog = options?.closable !== false;
    this.dialog.className = `codex-dialog ${options?.className ?? ""}`;
    this.dialog.innerHTML = `<div class="dialog-topline"><span>ЗАПРЕТНЫЙ АРХИВ <i>✦</i> ${options?.eyebrow ?? "ЛИСТЫ ЧИТАТЕЛЯ"}</span>${this.canCloseDialog ? `<button class="icon-button" data-close-dialog aria-label="Закрыть">${icon("cross")}</button>` : ""}</div><h2 id="dialogTitle">${title}</h2>${body}<div class="dialog-footer">LACURADA <span>НЕ ОСТАВЛЯЙТЕ СТРАНИЦЫ ОТКРЫТЫМИ</span> VOL. I</div>`;
    document.body.classList.add("modal-open");
    if (!wasOpen) this.dialog.showModal();
    else this.dialog.querySelector<HTMLElement>("button, input, select")?.focus();
  }
  hideOverlays(): void { if (this.dialog.open) this.dialog.close(); el("overlays").innerHTML = ""; }

  showInterlude(depth: DepthInfo, enemy: EnemyDef, onContinue: () => void): void {
    this.openDialog(depth.place, `<div class="interlude-layout"><img src="${getEnemyImageURL(enemy.archetype)}" alt="${enemy.name}"/><div><div class="micro-label">ГЛУБИНА ${depth.depth} · ${depth.placeEn}</div><p class="dialog-lore">${depth.whisper}</p><h3>${enemy.name}</h3><p>${enemy.intro}</p><button class="primary-button" id="btnContinue">ВОЙТИ В ТЕМНОТУ ${icon("arrow")}</button></div></div>`, { closable: false, eyebrow: "СЛЕДУЮЩАЯ ГЛАВА" });
    el("btnContinue").addEventListener("click", () => { this.hideOverlays(); onContinue(); }, { once: true });
  }

  showReward(choices: CardDef[], healAmount: number, maxHpBonus: number, onCard: (def: CardDef) => void, onHeal: () => void, onMaxHp: () => void): void {
    this.openDialog("То, что осталось в пепле", `<p class="dialog-intro">Выберите один дар. Остальное принадлежит темноте.</p><div class="reward-cards">${choices.map((card, i) => `<button class="reward-pick" data-choice="${i}" aria-label="Взять: ${card.name}">${cardHTML(card, { big: true, index: i })}</button>`).join("")}</div><div class="reward-alternatives"><button class="secondary-button" id="rwHeal">${icon("ember")} Перевязать раны <b>+${healAmount} HP</b></button><button class="secondary-button" id="rwMaxHp">${icon("shield")} Расширить сердце <b>+${maxHpBonus} макс. HP</b></button></div>`, { closable: false, className: "reward-dialog", eyebrow: "ВРАГ ПОВЕРЖЕН" });
    this.dialog.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach((button) => button.addEventListener("click", () => { this.hideOverlays(); onCard(choices[Number(button.dataset.choice)]); }, { once: true }));
    el("rwHeal").addEventListener("click", () => { this.hideOverlays(); onHeal(); }, { once: true });
    el("rwMaxHp").addEventListener("click", () => { this.hideOverlays(); onMaxHp(); }, { once: true });
  }

  showGameOver(won: boolean, sub: string, stats: string[], onRestart: (seed?: number) => void): void {
    this.openDialog(won ? "Страница дочитана" : "Книга захлопнулась", `<div class="outcome-seal ${won ? "won" : "lost"}">${won ? seal : icon("skull")}</div><p class="dialog-lore">${sub}</p><dl class="outcome-stats">${stats.map((stat) => `<div>${stat}</div>`).join("")}</dl><div class="outcome-actions"><button class="primary-button" id="btnAgain">ЕЩЁ ОДИН СПУСК ${icon("restart")}</button><button class="text-button" id="btnReplaySeed">ПОВТОРИТЬ SEED ${this.runSeed}</button></div>`, { closable: false, className: "outcome-dialog", eyebrow: won ? "КОНЕЦ ПЕРВОГО ТОМА" : "ПАМЯТЬ КАМНЯ" });
    el("btnAgain").addEventListener("click", () => { this.hideOverlays(); onRestart(); }, { once: true });
    el("btnReplaySeed").addEventListener("click", () => { this.hideOverlays(); onRestart(this.runSeed); }, { once: true });
  }

  showHelp(onClose: () => void): void {
    this.openDialog("Искусство остаться в живых", `<p class="dialog-intro">Официальное руководство к игре, которой не должно было существовать.</p><div class="help-grid"><section><span class="help-index">01</span><h3>Цена ритуала</h3><p>В начале хода вы получаете <b>3 угля</b> и пять карт. Число в углу карты — её цена. Неистраченный уголь не переносится.</p></section><section><span class="help-index">02</span><h3>Читай противника</h3><p>Его <b>намерение</b> справа — следующий ход. Нажмите карту атаки, затем существо. Повторный клик по выбранной карте тоже наносит удар.</p></section><section><span class="help-index">03</span><h3>Пепел защищает</h3><p><b>Блок</b> поглощает урон и исчезает в начале вашего следующего хода. Ритуалы защиты действуют сразу, без выбора цели.</p></section><section><span class="help-index">04</span><h3>Восемь страниц</h3><p>После победы возьмите карту, восстановите жизнь или расширьте сердце. За восьмой дверью ждёт <b>Король Желчи</b>.</p></section></div><div class="status-glossary"><span><b>Уязвимость</b> +50% входящего урона</span><span><b>Слабость</b> −25% наносимого урона</span><span><b>Гниение</b> урон в начале хода, затем −1</span><span><b>Сила</b> +урон к каждому удару</span></div><div class="help-controls"><kbd>1—5</kbd> выбрать карту <kbd>E / У</kbd> конец хода <kbd>M / Ь</kbd> звук <kbd>ESC</kbd> отменить выбор<br><span>Потяните сцену мышью или пальцем, чтобы осмотреть камеру.</span></div><button class="primary-button" data-close-dialog>Я ЗАПОМНЮ ${icon("arrow")}</button>`, { className: "help-dialog", eyebrow: "РУКОВОДСТВО · I" });
    this.onDialogClose = onClose;
  }

  showDeck(ids: string[], onClose: () => void, title = "Колода Читателя"): void {
    const counts = new Map<string, number>(); ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
    this.openDialog(title, `<p class="dialog-intro">${ids.length} карт. Столько способов не вернуться.</p>${title === "Колода Читателя" ? `<button id="btnCardArchive" class="text-button archive-link">КАРТОТЕКА · ВСЕ ${Object.keys(CARDS).length} ГРАВЮР ${icon("arrow")}</button>` : ""}<div class="deck-list">${[...counts].map(([id, count]) => { const card = cardDef(id); return `<div class="deck-row"><img src="${cardArtURL(card)}" alt="" loading="lazy"/><span class="deck-cost">${card.cost}</span><div><h3>${card.name}</h3><span class="micro-label">${TYPE_RU[card.type]} · ${RARITY_RU[card.rarity]}</span><p>${card.text}</p></div><span class="deck-quantity">×${count}</span></div>`; }).join("") || '<p class="empty-pile">Пока здесь только пепел.</p>'}</div>`, { className: "deck-dialog", eyebrow: "ИНВЕНТАРЬ" });
    this.onDialogClose = onClose;
    document.getElementById("btnCardArchive")?.addEventListener("click", () => this.showCardArchive());
  }

  showCardArchive(): void {
    const cards = [CARDS.cinnabar_vow, ...Object.values(CARDS).filter(card => card.id !== "cinnabar_vow")];
    this.openDialog("Листы, найденные под камнем", `<p class="dialog-intro">${cards.length} гравюр. Это каталог, а не содержимое вашей колоды.</p><div class="card-archive">${cards.map(card => cardHTML(card, { big: true })).join("")}</div>`, { className: "archive-dialog", eyebrow: "КАРТОТЕКА" });
  }

  showBestiary(): void {
    this.openDialog("О тех, кто ждёт", `<div class="bestiary-tabs" role="tablist" aria-label="Существа">${ENCOUNTERS.map((enemy, i) => `<button id="bestiaryTab${i}" role="tab" aria-controls="bestiaryContent" aria-selected="${enemy.id === this.currentEnemy.id}" tabindex="${enemy.id === this.currentEnemy.id ? 0 : -1}" data-bestiary="${i}">${pad(i + 1)}</button>`).join("")}</div><div id="bestiaryContent" role="tabpanel"></div>`, { className: "bestiary-dialog", eyebrow: "ПОЛЕВОЙ БЕСТИАРИЙ" });
    const choose = (index: number) => {
      const enemy = ENCOUNTERS[index];
      this.dialog.querySelectorAll<HTMLButtonElement>("[data-bestiary]").forEach((button, i) => { button.setAttribute("aria-selected", String(i === index)); button.tabIndex = i === index ? 0 : -1; });
      el("bestiaryContent").setAttribute("aria-labelledby", `bestiaryTab${index}`);
      el("bestiaryContent").innerHTML = `<div class="bestiary-entry"><div class="bestiary-illustration"><span class="bestiary-halo"></span><img src="${getEnemyImageURL(enemy.archetype)}" alt="${enemy.name}"/><span class="micro-label">ТАБЛ. ${pad(index + 1)} · ${enemy.boss ? "ТИРАН" : enemy.elite ? "СТРАЖ" : "СУЩЕСТВО"}</span></div><div><div class="micro-label">${enemy.title}</div><h3>${enemy.name}</h3><p>${enemy.intro}</p><blockquote>${enemy.flavor}</blockquote><div class="bestiary-hp">${icon("skull")} ЖИЗНЬ <b>${enemy.hp}</b></div><div class="micro-label">ИЗВЕСТНЫЕ НАМЕРЕНИЯ</div><ul class="bestiary-moves">${enemy.moves.map((move) => `<li><span>${move.name}</span><b>${intentLabel(move, 0)}</b></li>`).join("")}</ul></div></div>`;
    };
    choose(Math.max(0, ENCOUNTERS.findIndex((enemy) => enemy.id === this.currentEnemy.id)));
    this.dialog.querySelectorAll<HTMLButtonElement>("[data-bestiary]").forEach((button) => {
      button.addEventListener("click", () => choose(Number(button.dataset.bestiary)));
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const current = Number(button.dataset.bestiary);
        const next = event.key === "Home" ? 0 : event.key === "End" ? 7 : (current + (event.key === "ArrowRight" ? 1 : 7)) % 8;
        choose(next); el(`bestiaryTab${next}`).focus();
      });
    });
  }

  showSettings(): void {
    const prefs = readPreferences();
    this.openDialog("Свойства оттиска", `<p class="dialog-intro">Настройте то, как темнота смотрит на вас.</p><div class="settings-form"><div class="setting-row run-setting"><label for="seedValue"><strong>Память спуска</strong><span>${this.runSaved ? "Сохранено в этом браузере. Можно закрыть страницу." : "Хранилище недоступно: спуск живёт только в этой вкладке."}</span></label><input id="seedValue" aria-label="Seed текущего спуска" value="${this.runSeed}" readonly/><p>Одинаковый seed и одинаковые решения дают один и тот же путь. Свой seed можно ввести перед новым спуском.</p></div><div class="setting-row"><label for="settingGrain"><strong>Зерно бумаги</strong><span>Печатный полутон и плёночная зернистость</span></label><output id="grainValue" for="settingGrain">${Math.round(prefs.grain * 100)}%</output><input id="settingGrain" type="range" min="0" max="100" value="${Math.round(prefs.grain * 100)}"/></div><div class="setting-row"><label for="settingQuality"><strong>Детализация камеры</strong><span>Разрешение рендера и мягкость теней</span></label><select id="settingQuality"><option value="high" ${prefs.quality === "high" ? "selected" : ""}>Высокая</option><option value="balanced" ${prefs.quality === "balanced" ? "selected" : ""}>Сбалансированная</option></select></div><div class="setting-row"><label for="settingMotion"><strong>Спокойная темнота</strong><span>Убрать параллакс, тряску и мерцание</span></label><input id="settingMotion" type="checkbox" ${prefs.reducedMotion ? "checked" : ""}/></div><div class="setting-row"><div><strong>Голоса под камнем</strong><span>Процедурный dungeon synth и звуки ритуала</span></div><button class="secondary-button" id="settingSound" aria-pressed="${!this.muted}">${this.muted ? "ВКЛЮЧИТЬ ЗВУК" : "ВЫКЛЮЧИТЬ ЗВУК"}</button></div></div><p class="settings-note">Изменения сохраняются автоматически. Bayer-дизеринг остаётся включённым для мягких переходов в тенях.</p><button class="primary-button" data-close-dialog>СОХРАНИТЬ ТИШИНУ ${icon("arrow")}</button>`, { className: "settings-dialog", eyebrow: "НАСТРОЙКИ" });
    el("settingGrain").addEventListener("input", () => { prefs.grain = Number((el("settingGrain") as HTMLInputElement).value) / 100; el("grainValue").textContent = `${Math.round(prefs.grain * 100)}%`; savePreferences(prefs); });
    el("settingQuality").addEventListener("change", () => { prefs.quality = (el("settingQuality") as HTMLSelectElement).value === "balanced" ? "balanced" : "high"; savePreferences(prefs); });
    el("settingMotion").addEventListener("change", () => { prefs.reducedMotion = (el("settingMotion") as HTMLInputElement).checked; savePreferences(prefs); });
    el("settingSound").addEventListener("click", this.cb.onMusicToggle);
  }

  confirmRestart(seed: number, onRestart: (seed: number) => void): void {
    this.openDialog("Переписать эту страницу?", `<p class="dialog-lore">Текущий спуск будет забыт. Все собранные карты останутся под камнем.</p><div class="seed-form"><label for="restartSeed" class="micro-label">SEED СЛЕДУЮЩЕГО СПУСКА</label><div><input id="restartSeed" type="text" inputmode="numeric" maxlength="10" value="${seed}" autocomplete="off" spellcheck="false"/><button class="secondary-button" id="randomizeSeed">ДРУГОЙ SEED</button></div><p>Оставьте прежний номер, чтобы повторить путь. Допустимы целые числа от 0 до 4294967295.</p></div><div class="confirm-actions"><button class="secondary-button" data-close-dialog>ОСТАТЬСЯ</button><button class="primary-button" id="confirmRestart">НАЧАТЬ ЗАНОВО ${icon("restart")}</button></div>`, { className: "confirm-dialog", eyebrow: "НОВЫЙ СПУСК" });
    const input = el("restartSeed") as HTMLInputElement;
    el("randomizeSeed").addEventListener("click", () => { input.value = String(newRunSeed(Number(input.value))); input.setCustomValidity(""); });
    input.addEventListener("input", () => input.setCustomValidity(""));
    el("confirmRestart").addEventListener("click", () => {
      const value = input.value.trim(); const next = Number(value);
      if (!/^\d{1,10}$/.test(value) || !Number.isSafeInteger(next) || next < 0 || next > 0xffffffff) {
        input.setCustomValidity("Введите целый seed от 0 до 4294967295."); input.reportValidity(); return;
      }
      this.hideOverlays(); onRestart(next);
    });
  }

  dispose(): void { this.motion.dispose(); this.abort.abort(); window.clearTimeout(this.bannerTimer); this.dialog.remove(); }
}
