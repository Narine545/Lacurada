import type { BoardFrame, BoardUnit, CardDef, DeckEntry, DrawPile, EnemyDef, GameEvent } from "../game/types";
import type { CombatEngine } from "../game/combatEngine";
import { unitHas } from "../game/combatEngine";
import { ALL_CARDS, CARDS, PELT_NAMES, PELT_PRICES, cardDef, costLabel } from "../game/cards";
import { SIGILS, attackValue, cardPower } from "../game/sigils";
import { getEnemyImageURL, CARD_BACK_URL } from "../scene/textures";
import { ENCOUNTERS, type DepthInfo } from "../game/enemies";
import { icon, seal } from "./icons";
import { readPreferences, savePreferences } from "../preferences";
import { HandMotion, type ScreenPoint } from "./HandMotion";
import { cardHTML, powerExplanation, RARITY_RU } from "./CardMarkup";
import { BOARD_SIZE, type TableView, type TableProjection } from "../scene/tableLayout";
import { projectiveMatrix, transformPoint, type Quad } from "./projective";
import { FoilRenderer } from "./FoilRenderer";
import { CardInspector } from "./CardInspector";
import { hasFoil, foilPrint } from "./cardAppearance";
import type { HandCardState } from "../scene/TableHand";
import { newRunSeed } from "../game/runStorage";
export { cardHTML } from "./CardMarkup";

export interface HudCallbacks {
  onCardClick(uid: number): void;
  onHandChanged(cards: readonly HandCardState[]): void;
  onHandHover(uid: number | null, x?: number, y?: number): void;
  onHandCardVisible(uid: number, visible: boolean): void;
  onTableView(view: TableView): void;
  onCancelSelection(): void;
  onSacrifice(uid: number): void;
  onPlace(lane: number): void;
  onDraw(pile: DrawPile): void;
  onEndTurn(): void;
  onMusicToggle(): void;
  onHelp(): void;
  onDeck(): void;
  onGraveyard(): void;
  onRestart(): void;
}
export interface HudInfo {
  depth: DepthInfo; selectedUid: number | null; sacrifices: readonly number[];
  busy: boolean; placing: boolean; deckTotal: number; teeth: number; instantHand?: boolean;
}
export interface RewardOffer { choices: CardDef[]; market: CardDef[]; deck: readonly DeckEntry[]; teeth: number }
export interface RewardActions { card(def: CardDef): void; upgrade(index: number, stat: "attack" | "health"): void; trade(index: number): void }
const el = (id: string): HTMLElement => document.getElementById(id)!;
const pad = (n: number) => String(n).padStart(2, "0");
const center = (node: Element): ScreenPoint => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width, height: r.height }; };
const emptyFrame = (): BoardFrame => ({ playerBoard: [null, null, null, null], enemyBoard: [null, null, null, null], queue: [null, null, null, null], bones: 0, scale: 0 });
const roman = ["I", "II", "III", "IV"];

/** Compact printed margins around one physical table. Native dialogs retain
 * keyboard focus; the transformed DOM lanes remain real, accessible buttons. */
export class Hud {
  private root: HTMLElement;
  private dialog: HTMLDialogElement;
  private motion: HandMotion;
  private foil = new FoilRenderer();
  private handSignature = "";
  private pileQuads: Record<DrawPile, Quad> | null = null;
  private boardMatrix: number[] | null = null;
  private handFrozen = false;
  private presentation = 0;
  private muted = true;
  private runSeed = 0;
  private runSaved = false;
  private currentEnemy = ENCOUNTERS[0];
  private frame = emptyFrame();
  private currentEngine: CombatEngine | null = null;
  private info: HudInfo | null = null;
  private canCloseDialog = true;
  private onDialogClose: (() => void) | null = null;
  private bannerTimer: number | undefined;
  private logCount = 0;
  private archiveState = { query: "", family: "all", cost: "all", sigil: "all", sort: "name", limit: 24, scroll: 0 };
  private abort = new AbortController();

  constructor(private cb: HudCallbacks) {
    this.motion = new HandMotion((card, visible) => { if (card.dataset.uid) this.cb.onHandCardVisible(Number(card.dataset.uid), visible); });
    this.root = el("hud");
    this.root.innerHTML = `
      <header class="masthead">
        <button class="brand" id="btnBrand" aria-label="Lacurada — вернуться к столу"><span class="brand-word">Lacurada</span><span class="brand-sub">A GUIDE TO WHAT REMAINS</span></button>
        <nav class="main-nav" aria-label="Архив">
          <button class="nav-link active" id="btnRitual" aria-current="page"><i class="live-dot"></i>СТОЛ</button>
          <button class="nav-link" id="btnBestiary">БЕСТИАРИЙ</button>
          <button class="nav-link" id="btnDeck">КОЛОДА <span id="deckCount" class="nav-count">08</span></button>
          <button class="nav-link" id="btnArchive">КАРТОТЕКА <span class="nav-count">201</span></button>
        </nav>
        <div class="system-nav"><button id="btnHelp" class="icon-button" aria-label="Руководство (H)" title="Руководство (H)">${icon("book")}</button><button id="btnMusic" class="icon-button" aria-label="Включить звук (M)" aria-pressed="false">${icon("muted")}</button><button id="btnSettings" class="icon-button" aria-label="Настройки печати и графики">${icon("settings")}</button></div>
      </header>

      <div class="chapter-strip"><div class="rail-heading"><span id="depthLine">I · GREENGRAVE</span><span id="depthCount">01 / 08</span></div></div>

      <section class="table-ui" id="tableUi" aria-label="Четыре линии ритуала">
        <div class="table-heading"><div class="opponent-heading"><span class="micro-label">ПО ТУ СТОРОНУ СТОЛА</span><button id="enemyTarget" class="enemy-name-button"><h1 id="enemyName">Сомнительный друг</h1></button><span id="enemyTitle" class="enemy-english">THE DUBIOUS FRIEND</span></div><div class="table-resources"><span class="bone-counter" title="Кости от ваших погибших существ">${icon("bone")}<b id="boneCount">0</b><small>КОСТИ</small></span><span class="teeth-counter" title="Лишний урон после победы превращается в зубы"><span class="tooth-mark">♧</span><b id="teethCount">0</b><small>ЗУБЫ</small></span><button id="btnInspect" class="icon-button" aria-label="Осмотреть стол" aria-pressed="false" title="Осмотреть стол">${icon("eye")}</button></div></div>
        <span id="phaseLabel"><i class="live-dot"></i> ВАШ ХОД <b id="turnNumber">01</b></span>
        <div id="board" class="lane-board" aria-label="Очередь, противник и ваши четыре линии">
          <div class="board-row-label queue-label">СЛЕДУЮЩИЕ <span>↓</span></div><div class="lane-row queue-row" id="queueRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot queue-slot" id="queueLane${i}" data-row="queue" data-lane="${i}"></div>`).join("")}</div>
          <div class="board-row-label enemy-label">ПРОТИВНИК</div><div class="lane-row enemy-row" id="enemyRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot" id="enemyLane${i}" data-row="enemy" data-lane="${i}"></div>`).join("")}</div>
          <div class="board-divider"><span></span><i>✛</i><span></span></div>
          <div class="board-row-label player-label">ЧИТАТЕЛЬ</div><div class="lane-row player-row" id="playerRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot" id="playerLane${i}" data-row="player" data-lane="${i}"></div>`).join("")}</div>
        </div>
        <div class="draw-piles" id="drawPiles" aria-label="Две стопки добора">
          <button class="draw-pile" id="btnDrawMain" data-draw="main" aria-label="Взять карту из основной колоды"><span class="pile-stack" style="--back:url('${CARD_BACK_URL}')"><i></i><i></i><i></i><b id="drawCount">05</b></span><span class="pile-copy">КОЛОДА<small>ЗНАКОМОЕ НЕИЗВЕСТНОЕ</small></span></button>
          <button class="draw-pile side-pile" id="btnDrawSide" data-draw="side" aria-label="Взять бесплатный уголёк"><span class="pile-stack" style="--back:url('${CARD_BACK_URL}')"><i></i><i></i><i></i><span class="pile-ember">${icon("ember")}</span><b id="sideCount">09</b></span><span class="pile-copy">УГОЛЬКИ<small>0 / 1 · БЕСПЛАТНАЯ ЖЕРТВА</small></span></button>
        </div>
        <nav class="table-look" aria-label="Куда посмотреть"><button id="lookBalance" data-view="balance" aria-label="Посмотреть на весы и колокол слева">← ВЕСЫ</button><button id="lookSeated" data-view="seated" aria-label="Посмотреть на противника">ПРОТИВНИК</button><button id="lookField" data-view="field" aria-label="Приблизить игровое поле">ПОЛЕ ↓</button><button id="lookQueue" data-view="queue" aria-label="Посмотреть верхний ряд противника">ОЧЕРЕДЬ ↑</button><button id="lookDecks" data-view="decks" aria-label="Посмотреть на две колоды справа">КОЛОДЫ →</button></nav>
        <button id="btnCancelPlacement" class="placement-cancel" hidden>← ОТЛОЖИТЬ КАРТУ <kbd>Esc</kbd></button>
        <div class="table-controls"><div class="scale-panel"><div class="scale-caption"><span>ПОРАЖЕНИЕ</span>${icon("scales")}<span>ПОБЕДА</span></div><div id="damageScale" class="damage-scale" role="meter" aria-label="Весы урона" aria-valuemin="-5" aria-valuemax="5" aria-valuenow="0"><span class="scale-track">${Array.from({ length: 11 }, (_, i) => `<i class="scale-tick ${i === 5 ? "neutral" : ""}"></i>`).join("")}</span><span id="scaleNeedle" class="scale-needle"></span></div><div class="scale-values"><span>−5</span><strong id="scaleValue">0</strong><span>+5</span></div></div><div class="bell-panel"><button id="endTurn" class="end-turn">${icon("bell")}<span>УДАРИТЬ В КОЛОКОЛ<small>АТАКА СЛЕВА НАПРАВО</small></span><kbd>E</kbd></button></div></div>
        <div id="hint" class="table-hint" role="status" aria-live="polite">Выставьте уголёк. Любая жизнь начинается с жертвы.</div>
      </section>
      <section class="hand-panel" aria-label="Ваша рука — перед вами"><section id="handWrap" aria-label="Карты в руке"><div class="hand-topline"><span>ВАША РУКА</span><b id="handCount">04</b><span class="hand-scroll-note">↔</span></div><div id="hand" class="hand"></div></section></section>
      <footer class="colophon"><div class="rail-tools"><button id="btnGraveyard" class="text-button">${icon("bone")} ПРАХ <b id="graveCount">00</b></button><button id="btnRestart" class="text-button" aria-label="Новый спуск">${icon("restart")} НОВЫЙ СПУСК</button></div><button id="btnRunInfo" class="run-imprint" title="Seed и память спуска">SEED <b id="runSeed">—</b><i class="save-dot"></i><span id="saveState">ПАМЯТЬ КАМНЯ</span></button><details class="chronicle" id="logPanel"><summary>ХРОНИКА <b id="eventCount">00</b> +</summary><div id="log" role="log" aria-label="Хроника боя" aria-live="off"></div></details><span class="key-legend"><kbd>1—9</kbd> КАРТА <span>·</span><kbd>A S D F</kbd> ЛИНИЯ <span>·</span><kbd>H</kbd> ПРАВИЛА</span><span class="volume-imprint">ТОМ I <i>✦</i> <span id="pageNumber">001</span> / 008</span></footer>
      <div id="banner" class="battle-banner" aria-live="polite"><span id="bannerMain"></span><em id="bannerSub"></em></div>`;
    // Camera/cancel controls must sit above the held cards, not inside the
    // board's lower stacking context (especially important for touch screens).
    this.root.appendChild(this.root.querySelector(".table-look")!);
    this.root.appendChild(el("btnCancelPlacement"));
    this.dialog = document.createElement("dialog"); this.dialog.id = "codexDialog"; this.dialog.setAttribute("aria-labelledby", "dialogTitle"); document.body.appendChild(this.dialog);
    this.bind(); this.setMusicMuted(true);
  }
  get hasOverlay(): boolean { return this.dialog.open; }

  private bind(): void {
    const signal = this.abort.signal, click = (id: string, fn: () => void) => el(id).addEventListener("click", fn, { signal });
    const hand = el("hand");
    hand.addEventListener("click", event => { const card = (event.target as Element).closest<HTMLElement>("[data-uid]"); if (card) this.cb.onCardClick(Number(card.dataset.uid)); }, { signal });
    hand.addEventListener("dblclick", event => { const node = (event.target as Element).closest<HTMLElement>("[data-card-id]"); if (node) this.showCard(cardDef(node.dataset.cardId!)); }, { signal });
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const card = (event.target as Element).closest<HTMLElement>("[data-uid]");
      if (!card) return;
      const r = card.getBoundingClientRect();
      this.cb.onHandHover(Number(card.dataset.uid), (event.clientX-r.left)/r.width*2-1, (event.clientY-r.top)/r.height*2-1);
    };
    hand.addEventListener("pointerover", hover, { signal });
    hand.addEventListener("pointermove", hover, { signal, passive: true });
    hand.addEventListener("pointerleave", () => { this.hideTooltip(); this.cb.onHandHover(null); }, { signal });
    hand.addEventListener("focusin", event => { const card = (event.target as Element).closest<HTMLElement>("[data-card-id]"); if (card) { this.cb.onHandHover(Number(card.dataset.uid)); this.showTooltip(cardDef(card.dataset.cardId!), card); } }, { signal });
    hand.addEventListener("focusout", () => { this.hideTooltip(); this.cb.onHandHover(null); }, { signal });
    this.root.addEventListener("contextmenu", event => { const card = (event.target as Element).closest<HTMLElement>("[data-card-id]"); if (!card) return; event.preventDefault(); this.showCard(cardDef(card.dataset.cardId!)); }, { signal });
    el("board").addEventListener("click", event => {
      const target = event.target as Element, place = target.closest<HTMLElement>("[data-place]"), unit = target.closest<HTMLElement>("[data-unit-uid]");
      if (place) { this.cb.onPlace(Number(place.dataset.place)); return; }
      if (!unit) return;
      const uid = Number(unit.dataset.unitUid), side = unit.dataset.side;
      if (side === "player" && this.info?.selectedUid !== null && this.info?.selectedUid !== undefined) { this.cb.onSacrifice(uid); return; }
      const instance = [...this.frame.playerBoard, ...this.frame.enemyBoard, ...this.frame.queue].find(u => u?.uid === uid);
      if (instance) this.showCard(cardDef(instance.defId), instance);
    }, { signal });
    for (const view of ["seated", "field", "queue", "decks", "balance"] as const) click(`look${view[0].toUpperCase()}${view.slice(1)}`, () => { this.hideTooltip(); this.cb.onTableView(view); });
    click("btnCancelPlacement", this.cb.onCancelSelection); click("endTurn", this.cb.onEndTurn); click("btnDrawMain", () => this.cb.onDraw("main")); click("btnDrawSide", () => this.cb.onDraw("side"));
    click("btnMusic", this.cb.onMusicToggle); click("btnHelp", this.cb.onHelp); click("btnDeck", this.cb.onDeck); click("btnGraveyard", this.cb.onGraveyard); click("btnRestart", this.cb.onRestart);
    click("btnBestiary", () => this.showBestiary()); click("enemyTarget", () => this.showBestiary()); click("btnArchive", () => this.showCardArchive());
    click("btnSettings", () => this.showSettings()); click("btnRunInfo", () => this.showSettings()); click("btnInspect", () => this.toggleInspect());
    const ritual = () => { if (document.body.classList.contains("inspecting")) this.toggleInspect(); this.hideTooltip(); };
    click("btnRitual", ritual); click("btnBrand", ritual);
    window.addEventListener("keydown", event => { if (!this.dialog.open && event.key === "Escape" && document.body.classList.contains("inspecting")) this.toggleInspect(); }, { signal });
    this.dialog.addEventListener("cancel", event => { if (!this.canCloseDialog) event.preventDefault(); }, { signal });
    this.dialog.addEventListener("close", () => { if (this.dialog.open) return; document.body.classList.remove("modal-open"); this.onDialogClose?.(); this.onDialogClose = null; }, { signal });
    this.dialog.addEventListener("click", event => {
      if ((event.target as Element).closest("[data-close-dialog]")) this.hideOverlays();
      if (event.target === this.dialog && this.canCloseDialog) { const r = this.dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) this.hideOverlays(); }
    }, { signal });
  }
  private toggleInspect(): void {
    const active = document.body.classList.toggle("inspecting"); el("btnInspect").setAttribute("aria-pressed", String(active)); el("btnInspect").setAttribute("aria-label", active ? "Вернуть интерфейс" : "Осмотреть стол"); this.hideTooltip();
  }
  setMusicMuted(muted: boolean): void {
    this.muted = muted; el("btnMusic").innerHTML = icon(muted ? "muted" : "sound"); el("btnMusic").setAttribute("aria-pressed", String(!muted)); el("btnMusic").setAttribute("aria-label", muted ? "Включить звук (M)" : "Выключить звук (M)");
    const setting = document.getElementById("settingSound"); if (setting) { setting.textContent = muted ? "ВКЛЮЧИТЬ ЗВУК" : "ВЫКЛЮЧИТЬ ЗВУК"; setting.setAttribute("aria-pressed", String(!muted)); }
  }
  setTableProjection(projection: TableProjection): void {
    this.pileQuads = projection.piles; this.boardMatrix = projectiveMatrix(BOARD_SIZE.width, BOARD_SIZE.height, projection.board);
    const r = el("tableUi").getBoundingClientRect();
    const put = (node: HTMLElement, width: number, height: number, quad: Quad) => {
      const local = quad.map(p => ({ x: p.x - r.left, y: p.y - r.top })) as Quad;
      node.style.transform = `matrix3d(${projectiveMatrix(width, height, local).join(",")})`;
      node.classList.add("projected");
    };
    put(el("board"), BOARD_SIZE.width, BOARD_SIZE.height, projection.board);
    put(el("btnDrawMain"), 140, 210, projection.piles.main);
    put(el("btnDrawSide"), 140, 210, projection.piles.side);
    put(this.root.querySelector<HTMLElement>(".scale-panel")!, 220, 110, projection.scale);
    put(this.root.querySelector<HTMLElement>(".bell-panel")!, 200, 210, projection.bell);
    const handRect=el("hand").getBoundingClientRect();
    for(const card of projection.hand){
      const node=el("hand").querySelector<HTMLElement>(`[data-uid="${card.uid}"]`);if(!node)continue;
      const local=(q:Quad)=>q.map(p=>({x:p.x-handRect.left,y:p.y-handRect.top})) as Quad;
      const base=projectiveMatrix(160,240,local(card.hit)),face=projectiveMatrix(160,240,local(card.face));
      node.style.transform=`matrix3d(${base.join(",")})`;node.style.zIndex=String(card.order);
      node.dataset.textureReady=String(card.textureReady);node.classList.add("hand-projected");
      const leaf=node.querySelector<HTMLElement>(".card-leaf")!;
      leaf.style.transform=new DOMMatrix(base).inverse().multiply(new DOMMatrix(face)).toString();
      node.classList.toggle("raised",card.raised);
    }
    for(const button of this.root.querySelectorAll<HTMLElement>("[data-view]"))button.setAttribute("aria-pressed",String(button.dataset.view===projection.view));
  }
  sync(engine: CombatEngine, info: HudInfo): void {
    this.currentEngine = engine; this.info = info; this.currentEnemy = engine.enemyDef;
    document.body.classList.toggle("placing", info.placing);
    el("btnCancelPlacement").hidden = !info.placing || info.busy;
    const index = ENCOUNTERS.findIndex(e => e.id === engine.enemyId), ended = engine.phase === "won" || engine.phase === "lost";
    el("depthLine").textContent = `${info.depth.depth} · ${info.depth.placeEn}`; el("depthCount").textContent = `${pad(index + 1)} / 08`; el("pageNumber").textContent = String(index + 1).padStart(3, "0");
    el("enemyName").textContent = engine.enemyDef.name; el("enemyTitle").textContent = engine.enemyDef.title;
    el("deckCount").textContent = pad(info.deckTotal); el("drawCount").textContent = pad(engine.drawPile.length); el("sideCount").textContent = pad(engine.sideRemaining); el("graveCount").textContent = pad(engine.graveyard.length);
    el("handCount").textContent = pad(engine.hand.length); el("teethCount").textContent = String(info.teeth);
    el("phaseLabel").innerHTML = `<i class="live-dot ${info.busy ? "waiting" : ""}"></i>${ended ? "РИТУАЛ ОКОНЧЕН" : info.busy ? "КАМЕНЬ ШЕПЧЕТ" : engine.drawPending ? "ВЫБЕРИТЕ ДОБОР" : "ВАШ ХОД"} <b id="turnNumber">${pad(engine.turn)}</b>`;
    (el("endTurn") as HTMLButtonElement).disabled = info.busy || ended || engine.drawPending;
    for (const [id, count] of [["btnDrawMain", engine.drawPile.length], ["btnDrawSide", engine.sideRemaining]] as const) {
      const button = el(id) as HTMLButtonElement; button.disabled = info.busy || !engine.drawPending || !count || ended;
      button.classList.toggle("awaiting-draw", engine.drawPending && !info.busy && count > 0 && !ended);
    }
    for (const id of ["btnHelp", "btnDeck", "btnBestiary", "btnArchive", "btnSettings", "enemyTarget", "btnRestart", "btnGraveyard", "btnRunInfo"]) (el(id) as HTMLButtonElement).disabled = info.busy;
    this.renderBoard(engine.boardFrame()); this.syncHand(engine, info);
  }
  private syncPhysicalHand(): void {
    this.cb.onHandChanged([...el("hand").children].map((node,index)=>{
      const n=node as HTMLButtonElement;
      return {uid:Number(n.dataset.uid),defId:n.dataset.cardId!,selected:n.classList.contains("selected"),disabled:n.disabled,attack:Number(n.querySelector(".attack-stat b")?.textContent),health:Number(n.querySelector(".health-stat b")?.textContent),index};
    }));
  }
  private syncHand(engine: CombatEngine, info: HudInfo): void {
    const hand = el("hand"), signature = engine.hand.map(c => `${c.uid}:${c.defId}:${c.attackBonus}:${c.healthBonus}`).join("|");
    const added: { node: HTMLElement; origin: DrawPile }[] = [];
    if (!this.handFrozen && signature !== this.handSignature) {
      const keep = new Set(engine.hand.map(c => String(c.uid))); for (const node of [...hand.children] as HTMLElement[]) if (!keep.has(node.dataset.uid!)) node.remove();
      engine.hand.forEach((card, index) => {
        let node = hand.querySelector<HTMLButtonElement>(`[data-uid="${card.uid}"]`);
        if (!node) { const t = document.createElement("template"); t.innerHTML = cardHTML(cardDef(card.defId), { uid: card.uid, index, bonus: card }); node = t.content.firstElementChild as HTMLButtonElement; added.push({ node, origin: card.origin === "side" ? "side" : "main" }); }
        node.querySelector("kbd")!.textContent = index < 9 ? String(index + 1) : ""; hand.appendChild(node);
      });
      this.handSignature = signature;
    }
    for (const card of engine.hand) {
      const node = hand.querySelector<HTMLButtonElement>(`[data-uid="${card.uid}"]`); if (!node) continue;
      const affordable = engine.canPlay(card.uid).ok;
      node.classList.toggle("unplayable", !affordable); node.classList.toggle("selected", info.selectedUid === card.uid || info.busy && info.placing && node.classList.contains("selected"));
      node.dataset.affordable = String(affordable); node.setAttribute("aria-pressed", String(info.selectedUid === card.uid)); node.setAttribute("aria-disabled", String(info.busy || engine.phase !== "player")); node.disabled = info.busy || engine.phase !== "player";
    }
    this.syncPhysicalHand();
    if (!info.instantHand) added.forEach(({ node, origin }, index) => this.motion.deal(node, this.projectPile(origin), index));
    hand.setAttribute("aria-busy", String(info.busy));
  }
  renderBoard(frame: BoardFrame): void {
    this.frame = frame;
    const e = this.currentEngine, info = this.info;
    for (const side of ["queue", "enemy", "player"] as const) {
      const row = side === "queue" ? frame.queue : side === "enemy" ? frame.enemyBoard : frame.playerBoard;
      row.forEach((unit, lane) => {
        const slot = el(`${side}Lane${lane}`), marked = !!unit && !!info?.sacrifices.includes(unit.uid);
        const canPlace = side === "player" && !!e && info?.selectedUid !== null && info?.selectedUid !== undefined && !info.busy && e.canPlay(info.selectedUid, lane, info.sacrifices).ok;
        const attack = unit ? side === "queue" ? cardDef(unit.defId).attack + unit.attackBonus : attackValue(unit, side, lane, frame, ALL_CARDS) : 0;
        const html = `${unit ? `<button class="lane-unit ${marked ? "marked-sacrifice" : ""}" data-unit-uid="${unit.uid}" data-side="${side}" ${info?.busy ? "disabled" : ""} aria-label="${side === "queue" ? "В очереди" : side === "enemy" ? "Противник" : "Ваше существо"}, линия ${lane + 1}: ${cardDef(unit.defId).name}. Атака ${attack}, здоровье ${unit.health}.${side === "player" && info?.selectedUid !== null ? " Нажмите, чтобы отметить или снять жертву." : " Нажмите, чтобы прочесть карту."}">${cardHTML(cardDef(unit.defId), { compact: true, unit, attack })}${marked ? `<span class="sacrifice-tag">${unitHas(unit, "manyLives") ? "КРОВЬ БЕЗ СМЕРТИ" : "ЖЕРТВА"}</span>` : ""}</button>` : `<span class="empty-lane" aria-hidden="true"><i>✛</i><b>${roman[lane]}</b></span>`}${side === "player" && (!unit || marked) ? `<button class="lane-place ${canPlace ? "can-place" : ""}" data-place="${lane}" ${canPlace ? "" : "disabled"} aria-label="Линия ${lane + 1}: призвать выбранную карту"><span>${canPlace ? "ПРИЗВАТЬ" : roman[lane]}</span>${canPlace ? icon("arrow") : ""}</button>` : ""}`;
        if (slot.dataset.render !== html) { slot.innerHTML = html; slot.dataset.render = html; }
        slot.classList.toggle("has-unit", !!unit); slot.classList.toggle("valid-placement", !!canPlace);
      });
    }
    el("boneCount").textContent = String(frame.bones); el("scaleValue").textContent = frame.scale > 0 ? `+${frame.scale}` : String(frame.scale);
    el("scaleNeedle").style.left = `${(Math.max(-5, Math.min(5, frame.scale)) + 5) * 10}%`;
    el("damageScale").setAttribute("aria-valuenow", String(Math.max(-5, Math.min(5, frame.scale)))); el("damageScale").setAttribute("aria-valuetext", `${frame.scale}. Победа при +5, поражение при −5.`);
    el("damageScale").classList.toggle("favourable", frame.scale > 0); el("damageScale").classList.toggle("danger", frame.scale < 0);
  }
  projectPile(pile: DrawPile): ScreenPoint { return { ...center(el(pile === "main" ? "btnDrawMain" : "btnDrawSide").querySelector(".pile-stack")!), quad: this.pileQuads?.[pile] }; }
  projectLane(side: "player" | "enemy" | "queue", lane: number): ScreenPoint {
    const slot = el(`${side}Lane${lane}`), point = center(slot);
    if (!this.boardMatrix) return point;
    const x = slot.offsetLeft + slot.clientLeft, y = slot.offsetTop + slot.clientTop;
    const w = slot.clientWidth, h = slot.clientHeight;
    return { ...point, quad: [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}].map(p => transformPoint(this.boardMatrix!, p)) as Quad };
  }
  freezeHand(value: boolean): void { this.handFrozen = value; }
  whenHandSettled(): Promise<void> { return this.motion.settled(); }
  clearHandInstant(): void { this.presentation++; this.motion.clear(); el("hand").replaceChildren(); this.handSignature = ""; this.handFrozen = false; this.syncPhysicalHand(); }
  async animateEvent(event: GameEvent): Promise<void> {
    const generation = this.presentation;
    const { type, side, lane = 0, targetLane = lane, uid } = event;
    if (type === "summon" && side === "player") {
      const card = el("hand").querySelector<HTMLElement>(`[data-uid="${uid}"]`);
      if (card) { await this.motion.play(card, this.projectLane("player", lane)); if (generation !== this.presentation) return; card.remove(); this.handSignature = ""; this.syncPhysicalHand(); }
    } else if (type === "sacrifice" || type === "death") {
      const card = el("board").querySelector<HTMLElement>(`[data-unit-uid="${uid}"] .hcard`);
      if (card) {
        const retained = type === "sacrifice" && event.frame.playerBoard.some(unit => unit?.uid === uid);
        if (retained) await this.motion.offer(card); else await this.motion.sacrifice(card);
      }
    } else if (type === "strike" && side) {
      const card = el("board").querySelector<HTMLElement>(`[data-unit-uid="${uid}"]`);
      if (card) await this.motion.strike(card, this.projectLane(side === "player" ? "enemy" : "player", targetLane));
    } else if (type === "move" && side) {
      const card = el("board").querySelector<HTMLElement>(`[data-unit-uid="${uid}"] .hcard`);
      if (card) await this.motion.move(card, this.projectLane(side, targetLane));
    }
    if (generation === this.presentation) this.renderBoard(event.frame);
  }
  setRunInfo(seed: number, saved: boolean): void {
    this.runSeed = seed; this.runSaved = saved; el("runSeed").textContent = String(seed); el("saveState").textContent = saved ? "СОХРАНЕНО" : "БЕЗ ЗАПИСИ";
    el("btnRunInfo").classList.toggle("unsaved", !saved); el("btnRunInfo").setAttribute("aria-label", `Seed ${seed}. ${saved ? "Спуск сохранён в этом браузере." : "Хранилище недоступно."} Свойства спуска.`);
  }
  setHint(text: string): void { el("hint").textContent = text; }
  log(message: string, kind: "bad" | "good" | "rot" | "sys" | "" = ""): void {
    const line = document.createElement("div"); line.className = `log-line ${kind}`; line.textContent = message; const log = el("log"); log.appendChild(line); while (log.children.length > 60) log.firstElementChild?.remove(); log.scrollTop = log.scrollHeight; el("eventCount").textContent = pad(++this.logCount);
  }
  clearLog(): void { el("log").replaceChildren(); this.logCount = 0; el("eventCount").textContent = "00"; }
  banner(main: string, sub = ""): void {
    window.clearTimeout(this.bannerTimer); el("bannerMain").textContent = main; el("bannerSub").textContent = sub; el("banner").classList.remove("show"); void el("banner").offsetWidth; el("banner").classList.add("show"); this.bannerTimer = window.setTimeout(() => el("banner").classList.remove("show"), 2100);
  }
  floatText(x: number, y: number, text: string, kind = "dmg"): void {
    const f = document.createElement("span"); f.className = `floater ${kind}`; f.textContent = text; f.style.left = `${x}px`; f.style.top = `${y}px`; el("floaters").appendChild(f); window.setTimeout(() => f.remove(), 1200);
  }
  hurtFlash(): void { document.body.classList.remove("hurt"); void document.body.offsetWidth; document.body.classList.add("hurt"); }
  showTooltip(def: CardDef, node: HTMLElement): void {
    if (window.matchMedia("(hover: none)").matches || this.hasOverlay || this.info?.busy) return;
    const tip = el("tooltip"), r = node.getBoundingClientRect();
    tip.innerHTML = `<span>${RARITY_RU[def.rarity]} · ${costLabel(def)}</span><strong>${def.name}</strong><p>${def.sigils.map(id => `<b>${SIGILS[id].name}.</b> ${SIGILS[id].text}`).join("<br>") || "Атакует существо напротив. Если линия пуста — бьёт по весам."}</p><em>${def.flavor}</em><small>ДВОЙНОЙ КЛИК / ПРАВАЯ КНОПКА — КАРТА ЦЕЛИКОМ</small>`;
    tip.style.left = `${Math.max(10, Math.min(innerWidth - 270, r.right + 14))}px`; tip.style.top = `${Math.max(80, Math.min(innerHeight - 260, r.top))}px`; tip.classList.remove("hidden");
  }
  hideTooltip(): void { el("tooltip").classList.add("hidden"); }

  private openDialog(title: string, body: string, options: { closable?: boolean; className?: string; eyebrow?: string } = {}): void {
    this.hideTooltip(); const wasOpen = this.dialog.open;
    this.onDialogClose?.(); this.onDialogClose = null;
    this.canCloseDialog = options.closable !== false; this.dialog.className = `codex-dialog ${options.className ?? ""}`;
    this.dialog.innerHTML = `<div class="dialog-topline"><span>ЗАПРЕТНЫЙ АРХИВ <i>✦</i> ${options.eyebrow ?? "ЛИСТЫ ЧИТАТЕЛЯ"}</span>${this.canCloseDialog ? `<button class="icon-button" data-close-dialog aria-label="Закрыть">${icon("cross")}</button>` : ""}</div><h2 id="dialogTitle">${title}</h2>${body}<div class="dialog-footer">LACURADA <span>НЕ ОСТАВЛЯЙТЕ СТРАНИЦЫ ОТКРЫТЫМИ</span> VOL. I</div>`;
    document.body.classList.add("modal-open"); if (!wasOpen) this.dialog.showModal(); else this.dialog.querySelector<HTMLElement>("button, input, select")?.focus();
    this.dialog.scrollTop = 0;
  }
  hideOverlays(): void { this.onDialogClose?.(); this.onDialogClose = null; if (this.dialog.open) this.dialog.close(); el("overlays").replaceChildren(); }
  showCard(def: CardDef, unit?: BoardUnit, back?: () => void): void {
    const finish = hasFoil(def) ? `ГЛИТТЕР · ${foilPrint(def.id).name}` : "МАТОВЫЙ ОТПЕЧАТОК";
    this.openDialog(def.name, `<div class="card-inspector" id="cardInspector"><div class="inspector-preview"><div class="card-turntable" tabindex="0" role="group" aria-roledescription="Поворотная карта" aria-label="${def.name}. Перетаскивайте, чтобы повернуть карту. Стрелки — поворот, плюс и минус — масштаб, Home — сброс."><div class="card-object"><div class="card-obverse">${cardHTML(def, { big: true, bonus: unit, unit, eager: true })}</div><div class="card-reverse"><span>Lacurada</span></div><div class="card-stock-edge"></div></div></div><div class="inspector-tools" aria-label="Положение карты"><button data-card-view="front">ЛИЦО</button><button data-card-view="back">ОБОРОТ</button><button data-card-view="out" aria-label="Уменьшить">−</button><output class="card-zoom-value">100%</output><button data-card-view="in" aria-label="Увеличить">+</button><button data-card-view="reset" aria-label="Сбросить поворот и масштаб">↺</button><button data-card-view="art" aria-label="Показать исходную иллюстрацию без подписей и фольги" aria-pressed="false">ГРАВЮРА</button></div><p class="inspector-instruction">Потяните карту, чтобы повернуть её к свету.<br>Стрелки · поворот / + − · масштаб</p></div><div class="inspector-notes"><p class="micro-label inspector-finish">${finish}</p><p class="detail-cost">${costLabel(def)} · ${def.attack + (unit?.attackBonus ?? 0)} АТАКИ / ${unit?.health ?? def.health + (unit?.healthBonus ?? 0)} ЗДОРОВЬЯ</p><dl class="sigil-definitions">${def.sigils.map(id => `<div><dt><span>${SIGILS[id].mark}</span>${SIGILS[id].name}<small>${SIGILS[id].english}</small></dt><dd>${SIGILS[id].text}</dd></div>`).join("") || "<p>Без печатей. Бьёт прямо напротив; по пустой линии — в весы.</p>"}</dl>${!def.sacrificable ? "<p>Нельзя принести в жертву.</p>" : ""}<blockquote>${def.flavor}</blockquote><details class="power-note"><summary>ОЦЕНКА СИЛЫ · ${cardPower(def, unit)}</summary><p>${powerExplanation(def, unit)}</p><p>Базовая линия: ${def.reference}.</p></details></div></div>${back ? '<button class="text-button" id="backToArchive">← К КАРТОТЕКЕ</button>' : ""}`, { className: "card-detail-dialog", eyebrow: "КАРТА В РУКАХ" });
    const inspector = new CardInspector(el("cardInspector"));
    this.onDialogClose = () => inspector.dispose();
    if (back) el("backToArchive").addEventListener("click", back);
  }

  showHelp(): void {
    this.openDialog("Цена одной жизни", `<p class="dialog-intro">Четыре линии. Две стопки. Ничего лишнего — кроме тех, кто сел напротив.</p><div class="help-grid"><section><span class="help-index">01</span><h3>Возьми одну</h3><p>В начале боя — <b>3 карты колоды и 1 уголёк</b>. В следующие ходы сначала выберите ровно одну карту: из колоды или из стопки угольков. Рука <b>не сбрасывается</b>, погибшие карты не перемешиваются обратно.</p></section><section><span class="help-index">02</span><h3>Заплати кровью</h3><p>Уголёк бесплатен: выберите его, затем пустую линию. Для карты с каплей отметьте своих существ в жертву и нажмите <b>ПРИЗВАТЬ</b> в свободной или освобождаемой линии. Кровь действует только на этот призыв; <b>Esc</b> отменяет план без потерь.</p></section><section><span class="help-index">03</span><h3>Сохрани кости</h3><p>Каждое <b>ваше</b> погибшее существо даёт 1 кость, включая жертвы. Кости накапливаются до конца боя. Чужая смерть не даёт костей без Падальщика. Цены с костью оплачиваются без жертв.</p></section><section><span class="help-index">04</span><h3>Позвони</h3><p>Колокол завершает расстановку. Ваши существа атакуют <b>слева направо</b>. Затем свободные линии противника принимают карты из верхней очереди, и его существа атакуют. Следующую волну можно заранее рассмотреть: подведите курсор к верхнему краю поля или нажмите «ОЧЕРЕДЬ».</p></section><section><span class="help-index">05</span><h3>Склони весы</h3><p>Пустая линия пропускает урон в весы. Нужно <b>+5 чистого урона</b> для победы; −5 означает конец. Избыток при убийстве достаёт только карту в очереди той же линии, не весы. Лишний урон при победе становится <b>зубами</b>.</p></section><section><span class="help-index">06</span><h3>Читай печати</h3><p>Полёт, жертвы, могильщики и другие печати следуют справочнику Inscryption. Двойной клик по карте или клик по существу открывает полные правила. После победы — карта, костёр или обмен шкур у торговца. Впереди <b>восемь глубин</b>.</p></section></div><div class="help-controls"><kbd>1—9</kbd> карта <kbd>A S D F</kbd> линия / жертва <kbd>E / У</kbd> колокол <kbd>M / Ь</kbd> звук <kbd>Esc</kbd> отмена<br><span>Когда обе стопки пусты, каждый новый ход приводит усиливающийся Голод. Взгляд к краю экрана открывает колоды справа и весы слева. На телефоне используйте кнопки взгляда. Seed повторяет решения, а не гарантирует победу.</span></div><button class="primary-button" data-close-dialog>Я ЗАПОМНЮ ${icon("arrow")}</button>`, { className: "help-dialog", eyebrow: "ПРАВИЛА ЧЕТЫРЁХ ЛИНИЙ" });
  }
  showDeck(entries: readonly DeckEntry[], title = "Колода Читателя"): void {
    const counts = new Map<string, { entry: DeckEntry; count: number }>();
    for (const entry of entries) { const key = `${entry.defId}:${entry.attackBonus}:${entry.healthBonus}`, old = counts.get(key); counts.set(key, { entry, count: (old?.count ?? 0) + 1 }); }
    this.openDialog(title, `<p class="dialog-intro">${entries.length} страниц. Колода добора скрывает порядок, но не состав.</p>${title === "Колода Читателя" ? '<button class="text-button archive-link" id="btnCardArchive">КАРТОТЕКА · ВСЕ 201 ГРАВЮРА →</button>' : ""}<div class="deck-list">${[...counts.values()].map(({ entry, count }) => { const def = cardDef(entry.defId); return `<button class="deck-row" data-deck-card="${def.id}"><span class="deck-thumb">${cardHTML(def, { compact: true, bonus: entry })}</span><span><h3>${def.name}</h3><span class="micro-label">${costLabel(def)} · ${def.attack + entry.attackBonus} / ${def.health + entry.healthBonus}</span><p>${def.text}</p></span><span class="deck-quantity">×${count}</span></button>`; }).join("") || '<p class="empty-pile">Пока здесь только пепел.</p>'}</div>`, { className: "deck-dialog", eyebrow: "ИНВЕНТАРЬ" });
    document.getElementById("btnCardArchive")?.addEventListener("click", () => this.showCardArchive());
    this.dialog.querySelectorAll<HTMLElement>("[data-deck-card]").forEach(button => button.addEventListener("click", () => this.showCard(cardDef(button.dataset.deckCard!))));
  }
  showCardArchive(): void {
    const all = Object.values(CARDS);
    this.openDialog("Листы, найденные под камнем", `<p class="dialog-intro">200 привезённых гравюр и Киноварный обет. Не содержимое вашей колоды.</p><div class="archive-toolbar"><input id="archiveSearch" type="search" placeholder="Имя карты…" aria-label="Поиск карт по имени"/><select id="archiveFamily" aria-label="Вид гравюры"><option value="all">Все гравюры</option><option value="hero">Героические · 147</option><option value="other">Иные страницы · 54</option></select><select id="archiveCost" aria-label="Цена карт"><option value="all">Любая цена</option><option value="blood">Кровь</option><option value="bones">Кости</option><option value="free">Бесплатно</option></select><select id="archiveSigil" aria-label="Печать карты"><option value="all">Любая печать</option>${Object.entries(SIGILS).map(([id, s]) => `<option value="${id}">${s.name}</option>`).join("")}</select><select id="archiveSort" aria-label="Сортировка карт"><option value="name">По имени</option><option value="power">По оценке силы</option><option value="cost">По цене</option></select></div><p id="archiveCount" class="micro-label" role="status"></p><div id="cardArchive" class="card-archive"></div><button id="archiveMore" class="secondary-button">ЕЩЁ 24 СТРАНИЦЫ</button>`, { className: "archive-dialog", eyebrow: "КАРТОТЕКА · 201" });
    const state = this.archiveState;
    for (const [id, value] of [["archiveSearch", state.query], ["archiveFamily", state.family], ["archiveCost", state.cost], ["archiveSigil", state.sigil], ["archiveSort", state.sort]]) (el(id) as HTMLInputElement).value = value;
    let limit = state.limit;
    const render = () => {
      const query = (el("archiveSearch") as HTMLInputElement).value.trim().toLocaleLowerCase("ru"), family = (el("archiveFamily") as HTMLSelectElement).value, cost = (el("archiveCost") as HTMLSelectElement).value, sigil = (el("archiveSigil") as HTMLSelectElement).value, sort = (el("archiveSort") as HTMLSelectElement).value;
      Object.assign(state, { query, family, cost, sigil, sort, limit });
      const matches = all.filter(c => (!query || c.name.toLocaleLowerCase("ru").includes(query) || c.id.includes(query)) && (family === "all" || c.heroic === (family === "hero")) && (cost === "all" || c.costType === cost) && (sigil === "all" || c.sigils.includes(sigil as keyof typeof SIGILS))).sort((a, b) => sort === "power" ? cardPower(b) - cardPower(a) || a.name.localeCompare(b.name, "ru") : sort === "cost" ? a.cost - b.cost || a.name.localeCompare(b.name, "ru") : a.name.localeCompare(b.name, "ru"));
      el("archiveCount").textContent = `НАЙДЕНО ${matches.length} / 201 · ПОКАЗАНО ${Math.min(limit, matches.length)}`;
      el("cardArchive").innerHTML = matches.slice(0, limit).map(c => `<button class="archive-card" data-archive-card="${c.id}" aria-label="Прочесть: ${c.name}">${cardHTML(c, { big: true })}<span class="archive-power">ОЦЕНКА ${cardPower(c)} · ${costLabel(c)}</span></button>`).join("") || '<p class="empty-pile">Такая страница ещё не написана.</p>';
      el("archiveMore").classList.toggle("hidden", limit >= matches.length);
    };
    for (const id of ["archiveSearch", "archiveFamily", "archiveCost", "archiveSigil", "archiveSort"]) el(id).addEventListener(id === "archiveSearch" ? "input" : "change", () => { limit = 24; render(); });
    el("archiveMore").addEventListener("click", () => { limit += 24; render(); });
    el("cardArchive").addEventListener("click", event => {
      const card = (event.target as Element).closest<HTMLElement>("[data-archive-card]");
      if (!card) return;
      state.scroll = this.dialog.scrollTop; const id = card.dataset.archiveCard!;
      this.showCard(cardDef(id), undefined, () => {
        this.showCardArchive(); this.dialog.scrollTop = state.scroll;
        this.dialog.querySelector<HTMLElement>(`[data-archive-card="${id}"]`)?.focus({ preventScroll: true });
      });
    });
    render(); this.dialog.scrollTop = state.scroll;
  }
  showInterlude(depth: DepthInfo, enemy: EnemyDef, onContinue: () => void): void {
    this.openDialog(depth.place, `<div class="interlude-layout"><img src="${getEnemyImageURL(enemy.archetype)}" alt="${enemy.name}"/><div><div class="micro-label">ГЛУБИНА ${depth.depth} · ${depth.placeEn}</div><p class="dialog-lore">${depth.whisper}</p><h3>${enemy.name}</h3><p>${enemy.intro}</p><button class="primary-button" id="btnContinue">СЕСТЬ ЗА СТОЛ ${icon("arrow")}</button></div></div>`, { closable: false, eyebrow: "СЛЕДУЮЩАЯ ГЛАВА" });
    el("btnContinue").addEventListener("click", () => { this.hideOverlays(); onContinue(); }, { once: true });
  }
  showReward(offer: RewardOffer, actions: RewardActions): void {
    this.openDialog("То, что осталось в пепле", `<p class="dialog-intro">Один привал перед следующей глубиной. Возьмите карту — или выберите другой путь.</p><div class="reward-cards">${offer.choices.map((card, i) => `<button class="reward-pick" data-choice="${i}" aria-label="Взять: ${card.name}">${cardHTML(card, { big: true, eager: true })}</button>`).join("")}</div><div class="reward-alternatives"><button class="secondary-button" id="rwCampfire">${icon("ember")} У костра <b>+1 АТАКИ / +2 ЗДОРОВЬЯ</b></button><button class="secondary-button" id="rwTrader">${icon("bone")} Торговец и меняла <b>${offer.teeth} ЗУБОВ</b></button></div>`, { closable: false, className: "reward-dialog", eyebrow: "ВЕСЫ СКЛОНИЛИСЬ" });
    this.dialog.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach(b => b.addEventListener("click", () => { this.hideOverlays(); actions.card(offer.choices[Number(b.dataset.choice)]); }, { once: true }));
    el("rwCampfire").addEventListener("click", () => this.showCampfire(offer, actions)); el("rwTrader").addEventListener("click", () => this.showTrader(offer, actions));
  }
  private showCampfire(offer: RewardOffer, actions: RewardActions): void {
    this.openDialog("Костёр ещё не погас", `<p class="dialog-intro">Укрепите одну страницу вместо новой карты. Изменение остаётся до конца спуска.</p><div class="campfire-list">${offer.deck.map((entry, i) => { const c = cardDef(entry.defId); return `<div class="campfire-row"><span><strong>${c.name}</strong><small>${c.attack + entry.attackBonus} АТАКИ / ${c.health + entry.healthBonus} ЗДОРОВЬЯ · ${costLabel(c)}</small></span><button class="secondary-button" data-upgrade="${i}" data-stat="attack">+1 АТАКИ</button><button class="secondary-button" data-upgrade="${i}" data-stat="health">+2 ЗДОРОВЬЯ</button></div>`; }).join("")}</div><button class="text-button" id="backToReward">← К ДРУГИМ ПУТЯМ</button>`, { closable: false, eyebrow: "КОСТЁР" });
    this.dialog.querySelectorAll<HTMLElement>("[data-upgrade]").forEach(b => b.addEventListener("click", () => { this.hideOverlays(); actions.upgrade(Number(b.dataset.upgrade), b.dataset.stat as "attack" | "health"); }, { once: true })); el("backToReward").addEventListener("click", () => this.showReward(offer, actions));
  }
  private showTrader(offer: RewardOffer, actions: RewardActions): void {
    this.openDialog("Шкура за страницу", `<p class="dialog-intro">Зубов: ${offer.teeth}. Здесь торговец и меняла делят один костёр: купленная шкура обменивается сразу.</p><div class="reward-cards">${offer.market.map((c, i) => `<button class="reward-pick market-pick" data-trade="${i}" ${offer.teeth < PELT_PRICES[i] ? "disabled" : ""} aria-label="${PELT_NAMES[i]}, ${PELT_PRICES[i]} зубов: ${c.name}">${cardHTML(c, { big: true })}<span class="market-price">${PELT_NAMES[i]}<b>${PELT_PRICES[i]} ЗУБОВ</b></span></button>`).join("")}</div><p class="settings-note">Это заменит обычную награду. Цены шкур: 2 / 4 / 7; зубы — только за избыточный урон при победе. Предложения уже записаны в seed.</p><button class="text-button" id="backToReward">← К ДРУГИМ ПУТЯМ</button>`, { closable: false, className: "reward-dialog", eyebrow: "ТОРГОВЕЦ" });
    this.dialog.querySelectorAll<HTMLButtonElement>("[data-trade]").forEach(b => b.addEventListener("click", () => { this.hideOverlays(); actions.trade(Number(b.dataset.trade)); }, { once: true })); el("backToReward").addEventListener("click", () => this.showReward(offer, actions));
  }
  showGameOver(won: boolean, sub: string, stats: string[], restart: (seed?: number) => void): void {
    this.openDialog(won ? "Страница дочитана" : "Книга захлопнулась", `<div class="outcome-seal ${won ? "won" : "lost"}">${won ? seal : icon("skull")}</div><p class="dialog-lore">${sub}</p><dl class="outcome-stats">${stats.map(s => `<div>${s}</div>`).join("")}</dl><div class="outcome-actions"><button class="primary-button" id="btnAgain">ЕЩЁ ОДИН СПУСК ${icon("restart")}</button><button class="text-button" id="btnReplaySeed">ПОВТОРИТЬ SEED ${this.runSeed}</button></div>`, { closable: false, className: "outcome-dialog", eyebrow: won ? "КОНЕЦ ПЕРВОГО ТОМА" : "ПАМЯТЬ КАМНЯ" });
    el("btnAgain").addEventListener("click", () => { this.hideOverlays(); restart(); }, { once: true }); el("btnReplaySeed").addEventListener("click", () => { this.hideOverlays(); restart(this.runSeed); }, { once: true });
  }
  showBestiary(): void {
    this.openDialog("О тех, кто ждёт", `<div class="bestiary-tabs" role="tablist" aria-label="Существа">${ENCOUNTERS.map((e, i) => `<button id="bestiaryTab${i}" role="tab" aria-controls="bestiaryContent" aria-selected="${e.id === this.currentEnemy.id}" tabindex="${e.id === this.currentEnemy.id ? 0 : -1}" data-bestiary="${i}">${pad(i + 1)}</button>`).join("")}</div><div id="bestiaryContent" role="tabpanel"></div>`, { className: "bestiary-dialog", eyebrow: "ПОЛЕВОЙ БЕСТИАРИЙ" });
    const choose = (i: number) => { const e = ENCOUNTERS[i]; this.dialog.querySelectorAll<HTMLButtonElement>("[data-bestiary]").forEach((b, j) => { b.setAttribute("aria-selected", String(j === i)); b.tabIndex = j === i ? 0 : -1; }); el("bestiaryContent").setAttribute("aria-labelledby", `bestiaryTab${i}`); const names = [...new Set(e.deck)].map(id => cardDef(id).name); el("bestiaryContent").innerHTML = `<div class="bestiary-entry"><div class="bestiary-illustration"><span class="bestiary-halo"></span><img src="${getEnemyImageURL(e.archetype)}" alt="${e.name}"/><span class="micro-label">ГЛУБИНА ${DEPTH_LABELS[i]} · ${e.boss ? "ТИРАН" : e.elite ? "СТРАЖ" : "СОБЕСЕДНИК"}</span></div><div><div class="micro-label">${e.title}</div><h3>${e.name}</h3><p>${e.intro}</p><blockquote>${e.flavor}</blockquote><p class="micro-label">${e.doubleQueue ? "ДВЕ КАРТЫ В ОЧЕРЕДЬ НА ЧЁТНЫХ ХОДАХ" : "ОДНА КАРТА В ОЧЕРЕДЬ ЗА ХОД"} · ${e.deck.length} СТРАНИЦ РЕЗЕРВА</p><ul class="bestiary-moves">${names.map(name => `<li>${name}</li>`).join("")}</ul></div></div>`; };
    choose(Math.max(0, ENCOUNTERS.findIndex(e => e.id === this.currentEnemy.id)));
    this.dialog.querySelectorAll<HTMLButtonElement>("[data-bestiary]").forEach(b => { b.addEventListener("click", () => choose(Number(b.dataset.bestiary))); b.addEventListener("keydown", event => { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return; event.preventDefault(); const current = Number(b.dataset.bestiary), next = event.key === "Home" ? 0 : event.key === "End" ? 7 : (current + (event.key === "ArrowRight" ? 1 : 7)) % 8; choose(next); el(`bestiaryTab${next}`).focus(); }); });
  }
  showSettings(): void {
    const prefs = readPreferences();
    this.openDialog("Свойства оттиска", `<p class="dialog-intro">Настройте то, как темнота смотрит на вас.</p><div class="settings-form"><div class="setting-row run-setting"><label for="seedValue"><strong>Память спуска</strong><span>${this.runSaved ? "Сохранено в этом браузере. Можно закрыть страницу." : "Хранилище недоступно: спуск живёт только в этой вкладке."}</span></label><input id="seedValue" aria-label="Seed текущего спуска" value="${this.runSeed}" readonly/><p>Одинаковый seed и одинаковые решения дают один и тот же путь в этой версии правил. Прежние записи с углём и HP не совместимы с четырьмя линиями.</p></div><div class="setting-row"><label for="settingGrain"><strong>Зерно бумаги</strong><span>Печатный полутон и плёночная зернистость</span></label><output id="grainValue">${Math.round(prefs.grain * 100)}%</output><input id="settingGrain" type="range" min="0" max="100" value="${Math.round(prefs.grain * 100)}"/></div><div class="setting-row"><label for="settingQuality"><strong>Детализация камеры</strong><span>Разрешение рендера и мягкость теней</span></label><select id="settingQuality"><option value="high" ${prefs.quality === "high" ? "selected" : ""}>Высокая</option><option value="balanced" ${prefs.quality === "balanced" ? "selected" : ""}>Сбалансированная</option></select></div><div class="setting-row"><label for="settingMotion"><strong>Спокойная темнота</strong><span>Убрать параллакс, тряску и движение фольги</span></label><input id="settingMotion" type="checkbox" ${prefs.reducedMotion ? "checked" : ""}/></div><div class="setting-row"><div><strong>Голоса под камнем</strong><span>Процедурный dungeon synth и звуки ритуала</span></div><button class="secondary-button" id="settingSound" aria-pressed="${!this.muted}">${this.muted ? "ВКЛЮЧИТЬ ЗВУК" : "ВЫКЛЮЧИТЬ ЗВУК"}</button></div></div><p class="settings-note">Всё оформление, карты, музыка и шрифты локальны. Иллюстрации не уменьшаются настройкой рендера.</p><button class="primary-button" data-close-dialog>СОХРАНИТЬ ТИШИНУ ${icon("arrow")}</button>`, { className: "settings-dialog", eyebrow: "НАСТРОЙКИ" });
    el("settingGrain").addEventListener("input", () => { prefs.grain = Number((el("settingGrain") as HTMLInputElement).value) / 100; el("grainValue").textContent = `${Math.round(prefs.grain * 100)}%`; savePreferences(prefs); });
    el("settingQuality").addEventListener("change", () => { prefs.quality = (el("settingQuality") as HTMLSelectElement).value === "balanced" ? "balanced" : "high"; savePreferences(prefs); });
    el("settingMotion").addEventListener("change", () => { prefs.reducedMotion = (el("settingMotion") as HTMLInputElement).checked; savePreferences(prefs); }); el("settingSound").addEventListener("click", this.cb.onMusicToggle);
  }
  confirmRestart(seed: number, restart: (seed: number) => void): void {
    this.openDialog("Переписать эту страницу?", `<p class="dialog-lore">Текущий спуск будет забыт. Все собранные карты останутся под камнем.</p><div class="seed-form"><label for="restartSeed" class="micro-label">SEED СЛЕДУЮЩЕГО СПУСКА</label><div><input id="restartSeed" type="text" inputmode="numeric" maxlength="10" value="${seed}" autocomplete="off" spellcheck="false"/><button class="secondary-button" id="randomizeSeed">ДРУГОЙ SEED</button></div><p>От 0 до 4294967295. Оставьте прежний номер, чтобы повторить путь.</p></div><div class="confirm-actions"><button class="secondary-button" data-close-dialog>ОСТАТЬСЯ</button><button class="primary-button" id="confirmRestart">НАЧАТЬ ЗАНОВО ${icon("restart")}</button></div>`, { className: "confirm-dialog", eyebrow: "НОВЫЙ СПУСК" });
    const input = el("restartSeed") as HTMLInputElement;
    el("randomizeSeed").addEventListener("click", () => { input.value = String(newRunSeed(Number(input.value))); input.setCustomValidity(""); }); input.addEventListener("input", () => input.setCustomValidity(""));
    el("confirmRestart").addEventListener("click", () => { const text = input.value.trim(), n = Number(text); if (!/^\d{1,10}$/.test(text) || !Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) { input.setCustomValidity("Введите целый seed от 0 до 4294967295."); input.reportValidity(); return; } this.hideOverlays(); restart(n); });
  }
  dispose(): void { this.presentation++; this.onDialogClose?.(); this.foil.dispose(); this.motion.dispose(); this.abort.abort(); window.clearTimeout(this.bannerTimer); this.dialog.remove(); document.body.classList.remove("placing", "modal-open", "inspecting"); }
}
const DEPTH_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
