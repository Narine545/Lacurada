import type { BoardFrame, BoardUnit, CardDef, DeckEntry, DrawPile, EnemyDef, GameEvent } from "../game/types";
import type { CombatEngine } from "../game/combatEngine";
import { unitHas } from "../game/combatEngine";
import { ALL_CARDS, CARDS, PELT_NAMES, PELT_PRICES, cardDef, costLabel } from "../game/cards";
import { SIGILS, attackValue, cardPower } from "../game/sigils";
import { getEnemyImageURL, CARD_BACK_URL, warmCardThumbnails } from "../scene/textures";
import { ENCOUNTERS, type DepthInfo } from "../game/enemies";
import { icon, seal } from "./icons";
import { readPreferences } from "../preferences";
import { HandMotion, type ScreenPoint } from "./HandMotion";
import { cardHTML, powerExplanation, RARITY_RU } from "./CardMarkup";
import { BOARD_SIZE, type TableView, type TableProjection } from "../scene/tableLayout";
import { projectiveMatrix, transformPoint, type Quad } from "./projective";
import { handHitRegion } from "./handHitRegion";
import { FoilRenderer } from "./FoilRenderer";
import { CardInspector } from "./CardInspector";
import { hasFoil, foilPrint } from "./cardAppearance";
import type { HandCardState } from "../scene/TableHand";
import { newRunSeed } from "../game/runStorage";
import { COLLECTION_SIZE, MIN_DECK, type VisitSnapshot } from "../game/visitSession";
import type { AuntExpression } from "../scene/AuntPortrait";
import { readSoundMix, type SoundMix } from "../audio/soundMix";
import { ConversationMotion, conversationBody, conversationResponse } from "./ConversationMotion";
import { placeAuntAside, type AsideRect } from "./auntAsideLayout";
import { preferenceControls, bindPreferenceControls } from "./PreferenceControls";
import { StoryConversation } from "./StoryConversation";
import { TextWorkbench } from "./TextWorkbench";
import { fitConversation } from "./ConversationFit";
import { conversationTop, storyConversationLayout } from "./storyConversationLayout";
import { readTextStyle, TEXT_STYLE_EVENT } from "./textStyle";
import { visitCalendar, type StoryBeat } from "../game/visitStory";
export { cardHTML } from "./CardMarkup";

export interface HudCallbacks {
  onMainMenu?():void;
  canOpenMainMenu?():boolean;
  onAuntTalk?():void;
  onStoryReply?(at:string,reply:string):boolean;
  onAudioMix?(mix:SoundMix):void;
  onAuntExpression?(expression:AuntExpression):void;
  onPhysicalDeal?(uid:number,pile:DrawPile,index:number):Promise<void>;
  onPhysicalPlay?(uid:number,lane:number):Promise<void>;
  onPhysicalClear?():void;
  onPhysicalBoardEvent?(event:GameEvent):Promise<void>;
  onCollection?():void;
  onOverlayClosed?():void;
  onOverlayOpened?():void;
  onCardClick(uid: number): void;
  onBoardChanged?(frame:BoardFrame,selected:number|null,sacrifices:readonly number[],valid:readonly number[],bloodPrice?:number):void;
  onBoardCardVisible?(uid:number,visible:boolean):void;
  onResourcesChanged?(bones:number,ash:number):void;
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
  private auntTimer: number | undefined;
  private logCount = 0;
  private conversation: ConversationMotion | null = null;
  private story: StoryConversation;
  private textWorkbench: TextWorkbench;
  private asideSpeech: ConversationMotion | null = null;
  private asidePlacement:AsideRect|undefined;
  private asidePlacedAt=0;
  private archiveState = { query: "", family: "all", cost: "all", sigil: "all", sort: "name", limit: 24, scroll: 0 };
  private abort = new AbortController();

  constructor(private cb: HudCallbacks) {
    this.motion = new HandMotion((card, visible) => { if (card.dataset.uid) this.cb.onHandCardVisible(Number(card.dataset.uid), visible); else {const unit=card.closest<HTMLElement>("[data-unit-uid]");if(unit)this.cb.onBoardCardVisible?.(Number(unit.dataset.unitUid),visible);} },cb.onPhysicalDeal && cb.onPhysicalPlay?{deal:cb.onPhysicalDeal,play:cb.onPhysicalPlay,clear:()=>cb.onPhysicalClear?.()}:undefined);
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
        <div class="system-nav">${this.mainMenuButton("btnMainMenu")}${this.textLabButton("btnTextLab")}<button id="btnHelp" class="icon-button" aria-label="Руководство (H)" title="Руководство (H)">${icon("book")}</button><button id="btnMusic" class="icon-button" aria-label="Включить звук (M)" aria-pressed="false">${icon("muted")}</button><button id="btnSettings" class="icon-button" aria-label="Настройки текста и графики">${icon("settings")}</button></div>
      </header>

      <div class="chapter-strip"><div class="rail-heading"><span id="depthLine">I · GREENGRAVE</span><span id="depthCount">01 / 08</span></div></div>

      <section class="table-ui" id="tableUi" aria-label="Четыре линии ритуала">
        <div class="table-heading"><div class="opponent-heading"><span class="micro-label">ПО ТУ СТОРОНУ СТОЛА</span><button id="enemyTarget" class="enemy-name-button"><h1 id="enemyName">Сомнительный друг</h1></button><span id="enemyTitle" class="enemy-english">THE DUBIOUS FRIEND</span></div><div class="table-resources"><span class="teeth-counter" title="Лишний урон после победы превращается в зубы"><span class="tooth-mark">♧</span><b id="teethCount">0</b><small>ЗУБЫ</small></span><button id="btnInspect" class="icon-button" aria-label="Скрыть интерфейс — карты останутся доступны" aria-pressed="false" title="Скрыть интерфейс. Карты, колоды и колокол остаются доступны.">${icon("eye")}</button></div></div>
        <span id="phaseLabel"><i class="live-dot"></i> ВАШ ХОД <b id="turnNumber">01</b></span>
        <div id="board" class="lane-board" aria-label="Очередь, противник и ваши четыре линии">
          <div class="board-row-label queue-label">СЛЕДУЮЩИЕ <span>↓</span></div><div class="lane-row queue-row" id="queueRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot queue-slot" id="queueLane${i}" data-row="queue" data-lane="${i}"></div>`).join("")}</div>
          <div class="board-row-label enemy-label">ПРОТИВНИК</div><div class="lane-row enemy-row" id="enemyRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot" id="enemyLane${i}" data-row="enemy" data-lane="${i}"></div>`).join("")}</div>
          <div class="board-divider"><span></span><i>✛</i><span></span></div>
          <div class="board-row-label player-label">ЧИТАТЕЛЬ</div><div class="lane-row player-row" id="playerRow">${[0, 1, 2, 3].map(i => `<div class="lane-slot" id="playerLane${i}" data-row="player" data-lane="${i}"></div>`).join("")}</div>
        </div>
        <div class="physical-resource-targets">
          <button id="btnBones" class="table-resource-target" aria-label="Кости: 0. Ресурс для призыва существ." title="Кости от твоих погибших существ"><span>Кости <b id="boneCount">0</b></span></button>
          <button id="btnGraveyard" class="table-resource-target" aria-label="Прах: 0. Посмотреть сыгранные карты." title="Посмотреть карты, ушедшие в прах"><span>Прах <b id="graveCount">00</b></span></button>
        </div>
        <div class="draw-piles" id="drawPiles" aria-label="Две стопки добора">
          <button class="draw-pile" id="btnDrawMain" data-draw="main" aria-label="Взять карту из основной колоды"><span class="pile-stack" style="--back:url('${CARD_BACK_URL}')"><i></i><i></i><i></i><b id="drawCount">05</b></span><span class="pile-copy">КОЛОДА<small>ЗНАКОМОЕ НЕИЗВЕСТНОЕ</small></span></button>
          <button class="draw-pile side-pile" id="btnDrawSide" data-draw="side" aria-label="Взять бесплатный уголёк"><span class="pile-stack" style="--back:url('${CARD_BACK_URL}')"><i></i><i></i><i></i><span class="pile-ember">${icon("ember")}</span><b id="sideCount">09</b></span><span class="pile-copy">УГОЛЬКИ<small>0 / 1 · БЕСПЛАТНАЯ ЖЕРТВА</small></span></button>
        </div>
        <nav class="table-look" aria-label="Куда посмотреть"><button id="lookBalance" data-view="balance" aria-label="Посмотреть на свечи и подвесной колокол">СВЕЧИ И КОЛОКОЛ</button><button id="lookSeated" data-view="seated" aria-label="Посмотреть на противника">ПРОТИВНИК</button><button id="lookField" data-view="field" aria-label="Приблизить игровое поле">ПОЛЕ ↓</button><button id="lookQueue" data-view="queue" aria-label="Посмотреть верхний ряд противника">ОЧЕРЕДЬ ↑</button><button id="lookDecks" data-view="decks" aria-label="Посмотреть на две колоды справа">КОЛОДЫ →</button></nav>
        <button id="btnCancelPlacement" class="placement-cancel" hidden>← ОТЛОЖИТЬ КАРТУ <kbd>Esc</kbd></button>
        <div class="table-controls"><div class="life-readouts sr-only"><span id="playerLife" role="meter" aria-label="Ваша свеча" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5">5</span><span id="auntLife" role="meter" aria-label="Свеча тёти" aria-valuemin="0" aria-valuemax="5" aria-valuenow="5">5</span><span id="damageScale"><span id="scaleNeedle"></span><output id="scaleValue">0</output></span></div><div class="bell-panel"><button id="endTurn" class="end-turn">${icon("bell")}<span>УДАРИТЬ В КОЛОКОЛ<small>АТАКА СЛЕВА НАПРАВО</small></span><kbd>E</kbd></button></div></div>
        <div id="hint" class="table-hint" role="status" aria-live="polite">Выставьте уголёк. Любая жизнь начинается с жертвы.</div>
      </section>
      <section class="hand-panel" aria-label="Ваша рука — перед вами"><section id="handWrap" aria-label="Карты в руке"><div class="hand-topline"><span>ВАША РУКА</span><b id="handCount">04</b><span class="hand-scroll-note">↔</span></div><div id="hand" class="hand"></div></section></section>
      <footer class="colophon"><div class="rail-tools"><button id="btnRestart" class="text-button" aria-label="Новый спуск">${icon("restart")} НОВЫЙ СПУСК</button></div><button id="btnRunInfo" class="run-imprint" title="Seed и память спуска">SEED <b id="runSeed">—</b><i class="save-dot"></i><span id="saveState">ПАМЯТЬ КАМНЯ</span></button><details class="chronicle" id="logPanel"><summary>ХРОНИКА <b id="eventCount">00</b> +</summary><div id="log" role="log" aria-label="Хроника боя" aria-live="off"></div></details><span class="key-legend"><kbd>1—9</kbd> КАРТА <span>·</span><kbd>A S D F</kbd> ЛИНИЯ <span>·</span><kbd>H</kbd> ПРАВИЛА</span><span class="volume-imprint">ТОМ I <i>✦</i> <span id="pageNumber">001</span> / 008</span></footer>
      <div id="banner" class="battle-banner" aria-live="polite"><span id="bannerMain"></span><em id="bannerSub"></em></div>`;
    // Camera/cancel controls must sit above the held cards, not inside the
    // board's lower stacking context (especially important for touch screens).
    this.root.appendChild(this.root.querySelector(".table-look")!);
    this.root.appendChild(el("btnCancelPlacement"));
    this.story=new StoryConversation(this.root,(at,reply)=>this.cb.onStoryReply?.(at,reply)??false);
    this.dialog = document.createElement("dialog"); this.dialog.id = "codexDialog"; this.dialog.setAttribute("aria-labelledby", "dialogTitle"); document.body.appendChild(this.dialog);
    this.textWorkbench=new TextWorkbench(()=>{
      this.textWorkbench.close();
      if(this.dialog.open && this.dialog.classList.contains("conversation-dialog")){this.conversation?.finish();this.dialog.querySelector<HTMLElement>(".conversation-response")?.focus({preventScroll:true});}
      else {if(this.dialog.open)this.hideOverlays();this.cb.onTableView("seated");this.story.focus();}
    });
    this.bind(); this.setMusicMuted(true);
    void document.fonts.ready.then(()=>{if(!this.abort.signal.aborted)this.fitConversationDialog();});
  }
  get hasOverlay(): boolean { return this.dialog.open; }

  private mainMenuButton(id?:string):string {
    return this.cb.onMainMenu?`<button ${id?`id="${id}"`:""} class="menu-link" data-main-menu aria-label="Главное меню — партия сохранится" title="Главное меню. Вернуться к этой партии можно в любой момент." ${this.cb.canOpenMainMenu?.()===false?"disabled":""}>Меню</button>`:"";
  }
  private textLabButton(id?:string):string {
    return `<button ${id?`id="${id}"`:""} class="text-lab-toggle" data-open-text-lab aria-controls="textWorkbench" aria-expanded="${this.textWorkbench?.isOpen??false}" title="Шрифты, цвета реплик и ответов, размер и мягкая подложка">Текст</button>`;
  }
  private openMainMenu():void {if(this.cb.canOpenMainMenu?.()!==false){this.textWorkbench.close();this.cb.onMainMenu?.();}}
  private bind(): void {
    const signal = this.abort.signal, click = (id: string, fn: () => void) => el(id).addEventListener("click", fn, { signal });
    const hand = el("handWrap");
    this.root.querySelector("[data-open-text-lab]")!.addEventListener("click",()=>this.textWorkbench.toggle(document.body),{signal});
    for(const name of ["resize",TEXT_STYLE_EVENT,"lacurada:text-lab-layout","lacurada:text-metrics"])window.addEventListener(name,()=>this.fitConversationDialog(),{signal});
    const handTarget = (target:EventTarget|null) => target instanceof Element ? target.closest<HTMLElement>("[data-uid]") : null;
    const handUid = (node:HTMLElement) => Number(node.dataset.uid);
    // Layout itself emits pointer boundary events as the physical fan moves.
    // A stationary cursor must not hand focus to the neighbour passing under
    // it, or extraction becomes a rise/return loop in a dense, narrow fan.
    let pointer: {x:number;y:number} | null = null;
    const moved = (event:PointerEvent) => {
      const changed=!pointer || pointer.x!==event.clientX || pointer.y!==event.clientY;
      pointer={x:event.clientX,y:event.clientY};return changed;
    };
    hand.addEventListener("click", event => { const card = handTarget(event.target); if (card) this.cb.onCardClick(handUid(card)); }, { signal });
    hand.addEventListener("dblclick", event => { const node = (event.target as Element).closest<HTMLElement>("[data-card-id]"); if (node) this.showCard(cardDef(node.dataset.cardId!)); }, { signal });
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const card = handTarget(event.target);
      if (!card || !moved(event)) return;
      const r = card.getBoundingClientRect();
      this.cb.onHandHover(handUid(card), (event.clientX-r.left)/r.width*2-1, (event.clientY-r.top)/r.height*2-1);

    };
    hand.addEventListener("pointerover", hover, { signal });
    hand.addEventListener("pointermove", hover, { signal, passive: true });
    hand.addEventListener("pointerleave", event => { if(event.pointerType==="touch" || handTarget(event.relatedTarget) || !moved(event))return; this.cb.onHandHover(null); }, { signal });
    window.addEventListener("pointermove",event=>{if(event.pointerType!=="touch" && !handTarget(event.target) && moved(event)){this.cb.onHandHover(null);}},{signal,passive:true});
    hand.addEventListener("focusin", event => { const card = (event.target as Element).closest<HTMLElement>("[data-card-id]"); if (card) { this.cb.onHandHover(Number(card.dataset.uid)); } }, { signal });
    hand.addEventListener("focusout", () => { this.cb.onHandHover(null); }, { signal });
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
    this.root.querySelector("[data-main-menu]")?.addEventListener("click",()=>this.openMainMenu(),{signal});
    click("btnBones",()=>this.setHint(`${this.frame.bones} костей. Кости остаются после гибели твоих существ и оплачивают карты с костью.`));
    click("btnMusic", this.cb.onMusicToggle); click("btnHelp", this.cb.onHelp); click("btnDeck", this.cb.onDeck); click("btnGraveyard", this.cb.onGraveyard); click("btnRestart", this.cb.onRestart);
    click("btnBestiary", () => this.cb.onAuntTalk?this.cb.onAuntTalk():this.showBestiary()); click("enemyTarget", () => this.cb.onAuntTalk?this.cb.onAuntTalk():this.showBestiary()); click("btnArchive", () => this.cb.onCollection?this.cb.onCollection():this.showCardArchive());
    click("btnSettings", () => this.showSettings()); click("btnRunInfo", () => this.showSettings()); click("btnInspect", () => this.toggleInspect());
    const ritual = () => { if (document.body.classList.contains("inspecting")) this.toggleInspect(); this.hideTooltip(); };
    click("btnRitual", ritual); click("btnBrand", ritual);
    window.addEventListener("keydown", event => { if (!event.defaultPrevented && !this.dialog.open && event.key === "Escape" && document.body.classList.contains("inspecting") && !document.body.classList.contains("placing")) {event.preventDefault();this.toggleInspect();} }, { signal });
    this.dialog.addEventListener("cancel", event => { if (!this.canCloseDialog) event.preventDefault(); }, { signal });
    this.dialog.addEventListener("close", () => { if (this.dialog.open) return; this.textWorkbench.attach(document.body); document.body.classList.remove("modal-open","conversing");this.conversation?.dispose();this.conversation=null; this.onDialogClose?.(); this.onDialogClose = null; this.cb.onAuntExpression?.("crossed");this.cb.onOverlayClosed?.(); }, { signal });
    this.dialog.addEventListener("click", event => {
      if ((event.target as Element).closest("[data-open-text-lab]")) {this.textWorkbench.toggle(this.dialog);return;}
      if ((event.target as Element).closest("[data-main-menu]")) {this.openMainMenu();return;}
      if ((event.target as Element).closest("[data-close-dialog]")) this.hideOverlays();
      if (event.target === this.dialog && this.canCloseDialog) { const r = this.dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) this.hideOverlays(); }
    }, { signal });
  }
  private toggleInspect(): void {
    const active = document.body.classList.toggle("inspecting"); el("btnInspect").setAttribute("aria-pressed", String(active)); el("btnInspect").setAttribute("aria-label", active ? "Вернуть интерфейс" : "Скрыть интерфейс — карты останутся доступны"); el("btnInspect").setAttribute("title",active?"Вернуть интерфейс (Esc)":"Скрыть интерфейс. Карты, колоды и колокол остаются доступны."); this.hideTooltip();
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
    if(projection.resources){put(el("btnBones"),180,130,projection.resources.bones);put(el("btnGraveyard"),160,160,projection.resources.ash);}
    document.body.classList.toggle("board-3d-ready",!!projection.boardReady);
    put(this.root.querySelector<HTMLElement>(".bell-panel")!, 200, 210, projection.bell);
    // The same native board button follows the entire airborne/tilted face;
    // do not leave a tiny clickable footprint underneath a floating card.
    if(projection.cards?.length){
      const inverse=Array.from(new DOMMatrix(this.boardMatrix).inverse().toFloat64Array());
      for(const card of projection.cards){
        const node=el("board").querySelector<HTMLElement>(`[data-unit-uid="${card.uid}"]`);if(!node)continue;
        const slot=node.parentElement!,x=slot.offsetLeft+slot.clientLeft,y=slot.offsetTop+slot.clientTop;
        const local=card.face.map(p=>{const q=transformPoint(inverse,p);return{x:q.x-x,y:q.y-y};}) as Quad;
        node.style.width="159px";node.style.height="239px";node.style.transformOrigin="0 0";
        node.style.transform=`matrix3d(${projectiveMatrix(159,239,local).join(",")})`;node.classList.add("world-face");node.dataset.airborne=String(card.airborne);
      }
    }
    const handRect=el("hand").getBoundingClientRect();
    for(const card of projection.hand){
      const node=el("hand").querySelector<HTMLElement>(`[data-uid="${card.uid}"]`);if(!node)continue;
      const local=(q:Quad)=>q.map(p=>({x:p.x-handRect.left,y:p.y-handRect.top})) as Quad;
      const region=handHitRegion(local(card.hit),local(card.face));
      const base=projectiveMatrix(160,240,region.bounds),face=projectiveMatrix(160,240,local(card.face));
      node.style.transform=`matrix3d(${base.join(",")})`;node.style.clipPath=region.clip;node.style.zIndex=String(card.raised?10000+card.order:card.order);
      node.dataset.textureReady=String(card.textureReady);node.classList.add("hand-projected");
      const leaf=node.querySelector<HTMLElement>(".card-leaf")!;
      leaf.style.transform=new DOMMatrix(base).inverse().multiply(new DOMMatrix(face)).toString();
      node.classList.toggle("raised",card.raised);node.dataset.handState=card.selected?"selected":card.raised?"browsing":"rest";
    }
    for(const button of this.root.querySelectorAll<HTMLElement>("[data-view]"))button.setAttribute("aria-pressed",String(button.dataset.view===projection.view));
    this.placeAside(projection);this.story.place(projection);
  }
  sync(engine: CombatEngine, info: HudInfo): void {
    for(const menu of [...this.root.querySelectorAll<HTMLButtonElement>("[data-main-menu]"),...this.dialog.querySelectorAll<HTMLButtonElement>("[data-main-menu]")])menu.disabled=this.cb.canOpenMainMenu?.()===false;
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
    this.renderBoard(engine.boardFrame()); this.syncHand(engine, info);this.story.place();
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
    if (!info.instantHand) added.forEach(({ node, origin }, index) => this.motion.deal(node, this.projectPile(origin), index, origin));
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
    const valid=[0,1,2,3].filter(lane=>e && info?.selectedUid!=null && !info.busy && e.canPlay(info.selectedUid,lane,info.sacrifices).ok);
    const chosen=e?.hand.find(c=>c.uid===info?.selectedUid),bloodPrice=chosen && cardDef(chosen.defId).costType==="blood"?cardDef(chosen.defId).cost:0;
    this.cb.onBoardChanged?.(frame,info?.selectedUid??null,info?.sacrifices??[],valid,bloodPrice);
    for(const[id,n]of[["playerLife",5+Math.min(0,frame.scale)],["auntLife",5-Math.max(0,frame.scale)]] as const){el(id).textContent=String(Math.max(0,n));el(id).setAttribute("aria-valuenow",String(Math.max(0,n)));}
    el("boneCount").textContent = String(frame.bones);
    el("btnBones").setAttribute("aria-label",`Кости: ${frame.bones}. Ресурс для призыва существ.`);
    el("btnGraveyard").setAttribute("aria-label",`Прах: ${this.currentEngine?.graveyard.length??0}. Посмотреть сыгранные карты.`);
    this.cb.onResourcesChanged?.(frame.bones,this.currentEngine?.graveyard.length??0); el("scaleValue").textContent = frame.scale > 0 ? `+${frame.scale}` : String(frame.scale);
    el("scaleNeedle").style.left = `${(Math.max(-5, Math.min(5, frame.scale)) + 5) * 10}%`;
    el("damageScale").setAttribute("aria-valuenow", String(Math.max(-5, Math.min(5, frame.scale)))); el("damageScale").setAttribute("aria-valuetext", `${frame.scale}. Победа при +5, поражение при −5.`);
    el("damageScale").classList.toggle("favourable", frame.scale > 0); el("damageScale").classList.toggle("danger", frame.scale < 0);
  }
  projectPile(pile: DrawPile): ScreenPoint { return { ...center(el(pile === "main" ? "btnDrawMain" : "btnDrawSide").querySelector(".pile-stack")!), quad: this.pileQuads?.[pile] }; }
  projectLane(side: "player" | "enemy" | "queue", lane: number): ScreenPoint {
    const slot = el(`${side}Lane${lane}`), point = center(slot);
    if (!this.boardMatrix) return {...point,lane};
    const x = slot.offsetLeft + slot.clientLeft, y = slot.offsetTop + slot.clientTop;
    const w = slot.clientWidth, h = slot.clientHeight;
    return { ...point, lane, quad: [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}].map(p => transformPoint(this.boardMatrix!, p)) as Quad };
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
    } else if (this.cb.onPhysicalBoardEvent) {
      await this.cb.onPhysicalBoardEvent(event);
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
    el("btnRunInfo").classList.toggle("unsaved", !saved); el("btnRunInfo").setAttribute("aria-label", `Seed ${seed}. ${saved ? this.cb.onAuntTalk?"Коллекция и партия сохранены в этом браузере.":"Спуск сохранён в этом браузере." : "Хранилище недоступно."} Настройки.`);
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
  hideTooltip(): void { el("tooltip").classList.add("hidden"); }

  private openDialog(title: string, body: string, options: { closable?: boolean; className?: string; eyebrow?: string } = {}): void {
    this.textWorkbench.attach(document.body);this.dialog.removeAttribute("style");
    this.hideTooltip();this.hideAuntLine();this.story.hide();this.conversation?.dispose();this.conversation=null; const wasOpen = this.dialog.open;
    this.onDialogClose?.(); this.onDialogClose = null;this.cb.onOverlayOpened?.();
    this.canCloseDialog = options.closable !== false; this.dialog.className = `codex-dialog ${options.className ?? ""}`;
    this.dialog.innerHTML = `<div class="dialog-topline"><span>LACURADA <i>✦</i> ${options.eyebrow ?? "ЛИСТЫ ЧИТАТЕЛЯ"}</span><div class="dialog-tools">${this.mainMenuButton()}${this.textLabButton()}${this.canCloseDialog ? `<button class="icon-button" data-close-dialog aria-label="Закрыть">${icon("cross")}</button>` : ""}</div></div><h2 id="dialogTitle">${title}</h2>${body}<div class="dialog-footer">LACURADA <span>НЕ ОСТАВЛЯЙТЕ СТРАНИЦЫ ОТКРЫТЫМИ</span> VOL. I</div>`;
    document.body.classList.add("modal-open"); if (!wasOpen) this.dialog.showModal(); else this.dialog.querySelector<HTMLElement>("button, input, select")?.focus();
    this.dialog.scrollTop = 0;
    const conversation=this.dialog.classList.contains("conversation-dialog");document.body.classList.toggle("conversing",conversation);
    if(this.textWorkbench.isOpen)this.textWorkbench.attach(this.dialog);
    if(conversation){this.conversation=new ConversationMotion(this.dialog);this.fitConversationDialog();}
  }
  private fitConversationDialog():void {
    if(!this.dialog.open || !this.dialog.classList.contains("conversation-dialog"))return;
    const region=storyConversationLayout(innerWidth,innerHeight,readTextStyle(),this.textWorkbench.isOpen);
    Object.assign(this.dialog.style,{left:`${region.x}px`,width:`${region.width}px`});
    const measured=fitConversation(this.dialog,region.height);
    this.dialog.style.top=`${conversationTop(region,innerHeight,measured)}px`;
  }
  hideOverlays(): void {this.textWorkbench.attach(document.body); this.conversation?.dispose();this.conversation=null;document.body.classList.remove("conversing");this.onDialogClose?.(); this.onDialogClose = null; if (this.dialog.open) this.dialog.close(); el("overlays").replaceChildren(); }
  showCard(def: CardDef, unit?: BoardUnit, back?: () => void): void {
    const finish = hasFoil(def) ? `ГЛИТТЕР · ${foilPrint(def.id).name}` : "МАТОВЫЙ ОТПЕЧАТОК";
    this.openDialog(def.name, `<div class="card-inspector" id="cardInspector"><div class="inspector-preview"><div class="card-turntable" tabindex="0" role="group" aria-roledescription="Поворотная карта" aria-label="${def.name}. Перетаскивайте, чтобы повернуть карту. Стрелки — поворот, плюс и минус — масштаб, Home — сброс."><div class="card-object"><div class="card-obverse">${cardHTML(def, { big: true, bonus: unit, unit, eager: true })}</div><div class="card-reverse"><span>Lacurada</span></div><div class="card-stock-edge"></div></div></div><div class="inspector-tools" aria-label="Положение карты"><button data-card-view="front">ЛИЦО</button><button data-card-view="back">ОБОРОТ</button><button data-card-view="out" aria-label="Уменьшить">−</button><output class="card-zoom-value">100%</output><button data-card-view="in" aria-label="Увеличить">+</button><button data-card-view="reset" aria-label="Сбросить поворот и масштаб">↺</button><button data-card-view="art" aria-label="Показать исходную иллюстрацию без подписей и фольги" aria-pressed="false">ГРАВЮРА</button></div><p class="inspector-instruction">Потяните карту, чтобы повернуть её к свету.<br>Стрелки · поворот / + − · масштаб</p></div><div class="inspector-notes"><p class="micro-label inspector-finish">${finish}</p><p class="detail-cost">${costLabel(def)} · ${def.attack + (unit?.attackBonus ?? 0)} АТАКИ / ${unit?.health ?? def.health + (unit?.healthBonus ?? 0)} ЗДОРОВЬЯ</p><dl class="sigil-definitions">${def.sigils.map(id => `<div><dt><span>${SIGILS[id].mark}</span>${SIGILS[id].name}<small>${SIGILS[id].english}</small></dt><dd>${SIGILS[id].text}</dd></div>`).join("") || "<p>Без печатей. Бьёт прямо напротив; пустая линия пропускает прямой урон.</p>"}</dl>${!def.sacrificable ? "<p>Нельзя принести в жертву.</p>" : ""}<blockquote>${def.flavor}</blockquote><details class="power-note"><summary>ОЦЕНКА СИЛЫ · ${cardPower(def, unit)}</summary><p>${powerExplanation(def, unit)}</p><p>Базовая линия: ${def.reference}.</p></details></div></div>${back ? '<button class="text-button" id="backToArchive">← К КАРТОТЕКЕ</button>' : ""}`, { className: "card-detail-dialog", eyebrow: "КАРТА В РУКАХ" });
    const inspector = new CardInspector(el("cardInspector"));
    this.onDialogClose = () => inspector.dispose();
    if (back) el("backToArchive").addEventListener("click", back);
  }

  showHelp(): void {
    if(document.body.classList.contains("visiting")){
      this.openDialog("Как мы играем",`<div class="visit-rules"><section><h3>Одна карта в начале хода</h3><p>Основная колода и бесплатные угольки лежат вместе справа. В начале партии: три карты и уголёк. Потом — один добор на ход. Рука сохраняется.</p></section><section><h3>Кровь и кости</h3><p>При выборе карты с кровью прямо на твоих существах видны капля и ценность жертвы. Галочка и слово «ЖЕРТВА» означают выбор. Перечёркнутая капля — жертвовать нельзя; ∞ — существо останется жить. Выбери карту, затем пустую линию. Для цены в крови сначала отметь своих существ в жертву. Уголёк бесплатен. Каждое твоё погибшее существо оставляет кость. Кости и чаша с прахом лежат слева. Наведение показывает точное число; нажатие на прах открывает сыгранные карты.</p></section><section><h3>Две свечи</h3><p>Светлая — твоя, медовая — тётина. Прямой урон меняет перевес: пять чистого урона гасят свечу проигравшего. Атаки идут слева направо, затем ходит тётя. Колокол на цепочке завершает твой ход.</p></section><section><h3>Карты остаются у тебя</h3><p>За победу выбираешь одну из ещё не собранных карт. Поражение не забирает коллекцию. Каждый подарок сразу добавляется и в альбом, и в колоду. Между партиями можно отложить ненужные карты, оставив не меньше восьми. Цель — собрать все ${COLLECTION_SIZE} карт. Один день — три партии, независимо от побед и поражений. Сюжетные ответы сохраняются; разговор не мешает играть.</p></section><section><h3>Положить карту обратно</h3><p>Esc, Backspace, кнопка «Отложить» или повторный щелчок по поднятой карте. Отмена не расходует жертвы. Правая кнопка или двойной щелчок — рассмотреть карту.</p></section><section><h3>Спокойный взгляд</h3><p>Глаз скрывает только интерфейс: карты, стопки добора и колокол работают как обычно. Esc возвращает интерфейс. Кнопки сверху открывают поле, очередь, колоды и свечи. По краям экрана взгляд меняется после короткой задержки. Сам стол неподвижен. На телефоне используй кнопки.</p></section></div><p class="help-controls"><kbd>1–9</kbd> карта · <kbd>A S D F</kbd> линия · <kbd>E</kbd> колокол · <kbd>Q / R</kbd> добор · <kbd>M</kbd> звук</p><button class="primary-button" data-close-dialog>Вернуться к партии</button>`,{className:"visit-dialog visit-help-dialog",eyebrow:"ПРАВИЛА ДОМАШНЕГО СТОЛА"});return;
    }
    this.openDialog("Цена одной жизни", `<p class="dialog-intro">Четыре линии. Две стопки. Ничего лишнего — кроме тех, кто сел напротив.</p><div class="help-grid"><section><span class="help-index">01</span><h3>Возьми одну</h3><p>В начале боя — <b>3 карты колоды и 1 уголёк</b>. В следующие ходы сначала выберите ровно одну карту: из колоды или из стопки угольков. Рука <b>не сбрасывается</b>, погибшие карты не перемешиваются обратно.</p></section><section><span class="help-index">02</span><h3>Заплати кровью</h3><p>Уголёк бесплатен: выберите его, затем пустую линию. Для карты с каплей отметьте своих существ в жертву и нажмите <b>ПРИЗВАТЬ</b> в свободной или освобождаемой линии. Кровь действует только на этот призыв; <b>Esc</b> отменяет план без потерь.</p></section><section><span class="help-index">03</span><h3>Сохрани кости</h3><p>Каждое <b>ваше</b> погибшее существо даёт 1 кость, включая жертвы. Кости накапливаются до конца боя. Кости и прах лежат слева на столе; наведи на них, чтобы увидеть точное количество, или нажми на прах, чтобы открыть сыгранные карты. Чужая смерть не даёт костей без Падальщика. Цены с костью оплачиваются без жертв.</p></section><section><span class="help-index">04</span><h3>Позвони</h3><p>Колокол завершает расстановку. Ваши существа атакуют <b>слева направо</b>. Затем свободные линии противника принимают карты из верхней очереди, и его существа атакуют. Следующую волну можно заранее рассмотреть: подведите курсор к верхнему краю поля или нажмите «ОЧЕРЕДЬ».</p></section><section><span class="help-index">05</span><h3>Склони весы</h3><p>Пустая линия пропускает урон в весы. Нужно <b>+5 чистого урона</b> для победы; −5 означает конец. Избыток при убийстве достаёт только карту в очереди той же линии, не весы. Лишний урон при победе становится <b>зубами</b>.</p></section><section><span class="help-index">06</span><h3>Читай печати</h3><p>Полёт, жертвы, могильщики и другие печати следуют справочнику Inscryption. Двойной клик по карте или клик по существу открывает полные правила. После победы — карта, костёр или обмен шкур у торговца. Впереди <b>восемь глубин</b>.</p></section></div><div class="help-controls"><kbd>1—9</kbd> карта <kbd>A S D F</kbd> линия / жертва <kbd>E / У</kbd> колокол <kbd>M / Ь</kbd> звук <kbd>Esc</kbd> отмена<br><span>Когда обе стопки пусты, каждый новый ход приводит усиливающийся Голод. Взгляд к краю экрана открывает колоды справа и весы слева. На телефоне используйте кнопки взгляда. Seed повторяет решения, а не гарантирует победу.</span></div><button class="primary-button" data-close-dialog>Я ЗАПОМНЮ ${icon("arrow")}</button>`, { className: "help-dialog", eyebrow: "ПРАВИЛА ЧЕТЫРЁХ ЛИНИЙ" });
  }
  showDeck(entries: readonly DeckEntry[], title = "Колода Читателя"): void {
    const counts = new Map<string, { entry: DeckEntry; count: number }>();
    for (const entry of entries) { const key = `${entry.defId}:${entry.attackBonus}:${entry.healthBonus}`, old = counts.get(key); counts.set(key, { entry, count: (old?.count ?? 0) + 1 }); }
    this.openDialog(title, `<p class="dialog-intro">${entries.length} страниц. Колода добора скрывает порядок, но не состав.</p>${title === "Колода Читателя" ? '<button class="text-button archive-link" id="btnCardArchive">КАРТОТЕКА · ВСЕ 201 ГРАВЮРА →</button>' : ""}<div class="deck-list">${[...counts.values()].map(({ entry, count }) => { const def = cardDef(entry.defId); return `<button class="deck-row" data-deck-card="${def.id}"><span class="deck-thumb">${cardHTML(def, { compact: true, bonus: entry, thumbnail:true })}</span><span><h3>${def.name}</h3><span class="micro-label">${costLabel(def)} · ${def.attack + entry.attackBonus} / ${def.health + entry.healthBonus}</span><p>${def.text}</p></span><span class="deck-quantity">×${count}</span></button>`; }).join("") || '<p class="empty-pile">Пока здесь только пепел.</p>'}</div>`, { className: "deck-dialog", eyebrow: "ИНВЕНТАРЬ" });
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
      el("cardArchive").innerHTML = matches.slice(0, limit).map(c => `<button class="archive-card" data-archive-card="${c.id}" aria-label="Прочесть: ${c.name}">${cardHTML(c, { big: true, thumbnail:true, eager:true })}<span class="archive-power">ОЦЕНКА ${cardPower(c)} · ${costLabel(c)}</span></button>`).join("") || '<p class="empty-pile">Такая страница ещё не написана.</p>';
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
  setVisitInfo(visit: VisitSnapshot): void {
    void warmCardThumbnails(visit.owned.map(cardDef).sort((a,b)=>a.name.localeCompare(b.name,"ru")));
    document.body.classList.add("visiting");
    const calendar=visitCalendar(visit.round,visit.story.firstRound);
    el("depthLine").textContent=`ДЕНЬ ${calendar.day}`;el("depthCount").textContent=`ПАРТИЯ ${calendar.match} / 3`;
    el("depthCount").title=`Всего партий: ${visit.round}`;
    el("enemyName").textContent="Тётя";el("enemyTitle").textContent="Пока не остыл чай";
    el("btnBestiary").textContent="ПОГОВОРИТЬ";
    el("btnArchive").innerHTML=`КОЛЛЕКЦИЯ <span class="nav-count" id="collectionProgress">${visit.owned.length}<small> / ${COLLECTION_SIZE}</small></span>`;
    el("btnRestart").setAttribute("aria-label","Новая игра — коллекция сохранится");
    el("btnRestart").innerHTML=`${icon("restart")} НОВАЯ ИГРА`;
    el("lookSeated").textContent="К ТЁТЕ";
    const phase=visit.stage!=="playing"?visit.stage==="welcome"?"ЧАЙ НА СТОЛЕ":"ПАРТИЯ ОКОНЧЕНА":this.info?.busy?"КАРТЫ В ДВИЖЕНИИ":visit.combat.drawPending?"ВЫБЕРИ ДОБОР":"ТВОЙ ХОД";
    el("phaseLabel").innerHTML=`<i class="live-dot ${this.info?.busy?"waiting":""}"></i>${phase} <b id="turnNumber">${pad(visit.combat.turn)}</b>`;
    this.root.querySelector<HTMLElement>(".teeth-counter")!.hidden=true;
    el("btnCancelPlacement").innerHTML=`ОТЛОЖИТЬ КАРТУ <kbd>Esc / ⌫</kbd>`;this.story.place();
  }
  showVisitStory(beat:StoryBeat):void {this.hideAuntLine();this.story.show(beat);this.cb.onAuntExpression?.(beat.expression);}
  hideVisitStory():void {this.story.hide();}
  focusVisitStory():void {this.story.focus();}
  hideAuntLine():void {window.clearTimeout(this.auntTimer);this.asideSpeech?.dispose();this.asideSpeech=null;const line=this.root.querySelector<HTMLElement>(".aunt-line");if(line)line.hidden=true;}
  auntSays(text: string,expression:AuntExpression="crossedTalk",done?:()=>void): void {
    if(this.story.active || this.hasOverlay)return;
    window.clearTimeout(this.auntTimer);this.asideSpeech?.dispose();
    let line=this.root.querySelector<HTMLElement>(".aunt-line");
    if(!line){
      line=document.createElement("aside");line.className="aunt-line";line.setAttribute("aria-live","polite");line.innerHTML='<p data-motion-text></p><button aria-label="Убрать реплику">×</button>';
      this.root.appendChild(line);
    }
    line.querySelector("p")!.textContent=text;line.hidden=false;this.asidePlacement=undefined;this.asidePlacedAt=0;this.placeAside();this.asideSpeech=new ConversationMotion(line);this.cb.onAuntExpression?.(expression);
    const finish=()=>{this.hideAuntLine();if(!this.hasOverlay)this.cb.onAuntExpression?.("crossed");done?.();};
    line.querySelector<HTMLButtonElement>("button")!.onclick=finish;
    this.auntTimer=window.setTimeout(finish,Math.max(8500,Math.min(15000,text.length*75)));
  }
  private placeAside(projection?:TableProjection):void {
    const line=this.root.querySelector<HTMLElement>(".aunt-line");if(!line || line.hidden || this.hasOverlay)return;
    const now=performance.now();if(projection && now-this.asidePlacedAt<220)return;this.asidePlacedAt=now;
    const w=innerWidth,h=innerHeight;line.style.width=`${Math.min(w<700?330:340,w<700?w-36:w*.28)}px`;
    const hard:AsideRect[]=[],soft:AsideRect[]=[];
    const rect=(n:Element):AsideRect|null=>{const style=getComputedStyle(n),r=n.getBoundingClientRect();return style.visibility!=="hidden" && style.display!=="none" && r.width>0 && r.height>0?{x:r.x,y:r.y,width:r.width,height:r.height}:null;};
    for(const node of this.root.querySelectorAll(".masthead,.table-look,.chapter-strip,#phaseLabel,.table-resources,#btnCancelPlacement:not([hidden]),.table-hint:not(:empty),.colophon,.draw-pile:not(:disabled)")){const r=rect(node);if(r)hard.push(r);}
    const bounds=(points:readonly {x:number;y:number}[]):AsideRect=>{const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));return{x,y,width:Math.max(...points.map(p=>p.x))-x,height:Math.max(...points.map(p=>p.y))-y};};
    if(projection){
      hard.push(...projection.hand.map(c=>bounds(c.face)));
      if(projection.view==="seated")soft.push({x:projection.opponent.x-160,y:projection.opponent.y-180,width:320,height:280});
      for(const card of projection.cards??[])soft.push(bounds(card.face));
    }
    for(const node of this.root.querySelectorAll(".lane-place.can-place")){const r=rect(node);if(r)soft.push(r);}
    const size={width:line.offsetWidth,height:line.offsetHeight+28};
    const spot=placeAuntAside(w,h,size,hard,soft,this.asidePlacement);
    line.dataset.placement=spot?"clear":"waiting";
    if(spot){line.style.left=`${spot.x}px`;line.style.top=`${spot.y+22}px`;line.style.right="auto";this.asidePlacement=spot;}
  }
  private answer(button:HTMLElement,action:()=>void):void {
    if(this.conversation)this.conversation.respond(button,action);else action();
  }
  showAuntConversation(visit: VisitSnapshot, begin: () => void, album: () => void, welcome = false, topic = "hello"): void {
    const speech=topic==="rules"?"Уголёк бесплатный. Карта с каплей просит жертву прямо на столе. Карте с костью нужны кости. Остальное покажу по ходу — или посмотри в книжке."
      :topic==="cards"?"Годами собирала. Теперь твоя очередь: обыграешь меня — выберешь одну новую. Повторов не будет. Посмотрим, у кого колода окажется интереснее."
      :topic==="candles"?"Светлая свеча — твоя, медовая — моя. Пять чистых ударов, и одно пламя погаснет. Только не думай, что я стану тебе поддаваться."
      :visit.round===1?"Заходи. Я уже заварила чай. Сыграем? Если обыграешь меня — одну карту заберёшь с собой. А как играть, я напомню."
      :"Ещё одну? Я пока перетасую. Не торопись — чай подождёт.";
    const choices=conversationResponse("visitBegin",welcome?"Давай сыграем":"Вернуться к партии",1,true)
      +conversationResponse("","Напомни мне правила",2,false,'data-aunt-topic="rules"')
      +conversationResponse("","Откуда столько карт?",3,false,'data-aunt-topic="cards"')
      +conversationResponse("","А зачем две свечи?",4,false,'data-aunt-topic="candles"')
      +conversationResponse("visitAlbum","Покажи мой альбом",5);
    const meta=`Твой альбом: ${visit.owned.length} из ${COLLECTION_SIZE}. Побед: ${visit.wins}.`;
    this.openDialog(welcome?"В гостях у тёти":"Разговор с тётей",conversationBody(speech,choices,meta,topic),{closable:!welcome,className:"visit-dialog conversation-dialog",eyebrow:"В ГОСТЯХ У ТЁТИ"});
    this.cb.onAuntExpression?.(topic==="rules"?"explain":topic==="cards"?"dreamy":topic==="candles"?"relaxed":welcome?"talk":"crossedTalk");
    el("visitBegin").addEventListener("click",event=>this.answer(event.currentTarget as HTMLElement,()=>{this.hideOverlays();begin();}),{once:true});
    el("visitAlbum").addEventListener("click",event=>this.answer(event.currentTarget as HTMLElement,album));
    this.dialog.querySelectorAll<HTMLElement>("[data-aunt-topic]").forEach(button=>button.addEventListener("click",()=>this.answer(button,()=>this.showAuntConversation(visit,begin,album,welcome,button.dataset.auntTopic))));
  }
  showVisitGift(visit:VisitSnapshot,claim:(id:string)=>void):void {
    this.cb.onAuntExpression?.("laugh");
    this.openDialog("Выбери. Эта — теперь твоя.",`<p class="visit-speaker">ТЁТЯ</p><blockquote class="visit-speech">«Хорошая партия. Договор есть договор — бери любую. Я специально нашла те, которых у тебя ещё нет.»</blockquote><div class="visit-gifts">${visit.offered.map(id=>`<button class="visit-gift" data-gift="${id}" aria-label="Забрать новую карту: ${cardDef(id).name}">${cardHTML(cardDef(id),{big:true,eager:true})}<span>НОВАЯ В КОЛЛЕКЦИИ</span></button>`).join("")}</div><p class="visit-progress">Собрано <b>${visit.owned.length} / ${COLLECTION_SIZE}</b>. Один подарок за победу. Предложения уже сохранены.</p>`,{closable:false,className:"visit-dialog visit-gift-dialog",eyebrow:"ПОДАРОК ЗА ПОБЕДУ"});
    this.dialog.querySelectorAll<HTMLElement>("[data-gift]").forEach(b=>b.addEventListener("click",()=>claim(b.dataset.gift!),{once:true}));
  }
  showVisitBetween(visit:VisitSnapshot,next:()=>void,album:()=>void):void {
    const complete=visit.stage==="complete",lost=visit.combat.phase==="lost",calendar=visitCalendar(visit.round,visit.story.firstRound);
    const dayEnded=calendar.lastMatch && !complete;
    const speech=dayEnded?`На сегодня три партии — хватит. ${lost?"Последняя осталась за мной. Альбом, конечно, твой.":"Твою новую карту уже положила в колоду."} Завтра продолжим. Посмотри пока, с чем хочешь прийти в следующий раз.`:complete?"Вот и последняя. Ну что, теперь у тебя своя история в каждой карте. А играть мы всё равно будем — не ради одних же подарков.":lost?"Сегодня моя взяла. Ничего из твоего альбома я не забираю. Посмотри колоду, поменяй что-нибудь, если захочешь. Я никуда не спешу.":"Новую карту положила в твою колоду. Между партиями можешь пересобрать колоду — выбирай те, с которыми тебе хочется играть.";
    const choices=conversationResponse("visitNext",dayEnded?`Вернуться завтра · день ${calendar.day+1}`:"Ещё партию",1,true)+conversationResponse("visitBuildDeck","Альбом и моя колода",2);
    const meta=`<span>ТВОЙ АЛЬБОМ <b>${visit.owned.length} <i>/ ${COLLECTION_SIZE}</i></b></span><span>ПОБЕД <b>${visit.wins}</b></span>`;
    this.openDialog(complete?"Коллекция собрана.":dayEnded?`День ${calendar.day} завершён`:lost?"Ещё отыграешься.":"Поставлю ещё чай.",`${dayEnded?`<p class="visit-day-end">День <b>${calendar.day}</b> завершён</p>`:""}${conversationBody(speech,choices,meta,complete?"КОЛЛЕКЦИЯ СОБРАНА":dayEnded?"ДО СЛЕДУЮЩЕГО ДНЯ":"ПЕРЕРЫВ МЕЖДУ ПАРТИЯМИ")}`,{closable:false,className:"visit-dialog conversation-dialog",eyebrow:"В ГОСТЯХ У ТЁТИ"});
    this.cb.onAuntExpression?.(complete?"calm":lost?"amused":"crossedReply");
    el("visitNext").addEventListener("click",event=>this.answer(event.currentTarget as HTMLElement,()=>{this.hideOverlays();next();}),{once:true});el("visitBuildDeck").addEventListener("click",event=>this.answer(event.currentTarget as HTMLElement,album));
  }
  showCollection(visit:VisitSnapshot,change:(ids:string[])=>boolean,back?:()=>void):void {
    let deck=[...visit.deck],limit=24;
    const owned=new Set(visit.owned),editable=visit.stage!=="playing";
    this.openDialog("Твой альбом",`<p class="dialog-intro">${visit.owned.length} из ${COLLECTION_SIZE} карт. Каждый подарок тёти остаётся здесь — и после поражения, и в следующий визит.</p><div class="collection-toolbar"><input id="collectionSearch" type="search" placeholder="Найти карту…" aria-label="Найти карту в альбоме"/><label><input type="checkbox" id="collectionOwned" checked/> Только собранные</label><span id="collectionDeckCount">${deck.length} карт в колоде</span></div><p class="collection-note" id="collectionNote" role="status">${editable?`Подарки сразу попадают в колоду. Можно отложить любые карты, оставив не меньше ${MIN_DECK}.`:"Сейчас идёт партия. Менять колоду можно между партиями."}</p><div class="collection-grid" id="collectionGrid"></div><button class="secondary-button" id="collectionMore">Показать ещё</button><div class="collection-actions"><button class="primary-button" id="collectionBack">${back?"Вернуться к тёте":"Вернуться за стол"}</button><button class="text-button" id="collectionBackup">Скачать резервную копию</button><button class="text-button" id="collectionCodex">Справочник всех карт</button></div>`,{closable:!back,className:"visit-dialog collection-dialog",eyebrow:"КОЛЛЕКЦИЯ · НЕ СБРАСЫВАЕТСЯ"});
    const render=()=>{
      const query=(el("collectionSearch") as HTMLInputElement).value.toLocaleLowerCase("ru"),only=(el("collectionOwned") as HTMLInputElement).checked;
      const matches=Object.values(CARDS).filter(c=>(!only || owned.has(c.id)) && (!query || c.name.toLocaleLowerCase("ru").includes(query) || c.id.includes(query))).sort((a,b)=>Number(owned.has(b.id))-Number(owned.has(a.id)) || a.name.localeCompare(b.name,"ru"));
      el("collectionGrid").innerHTML=matches.slice(0,limit).map(c=>owned.has(c.id)?`<article class="collection-card" data-collected="${c.id}"><button class="collection-inspect" data-collection-card="${c.id}" aria-label="Рассмотреть: ${c.name}">${cardHTML(c,{big:true,eager:true,thumbnail:true})}</button><label><input type="checkbox" data-deck-card="${c.id}" ${deck.includes(c.id)?"checked":""} ${editable?"":"disabled"}/> В колоде</label></article>`:`<article class="collection-card collection-locked" aria-label="Ещё не собрано: ${c.name}"><div class="collection-back" style="background-image:url('${CARD_BACK_URL}')"></div><span>${c.name}</span><small>ЕЩЁ У ТЁТИ</small></article>`).join("") || '<p class="empty-pile">Таких карт пока нет.</p>';
      el("collectionMore").hidden=limit>=matches.length;el("collectionDeckCount").textContent=`${deck.length} карт в колоде`;
    };
    el("collectionSearch").addEventListener("input",()=>{limit=24;render();});el("collectionOwned").addEventListener("change",()=>{limit=24;render();});
    el("collectionMore").addEventListener("click",()=>{limit+=24;render();});
    el("collectionGrid").addEventListener("change",event=>{
      const input=(event.target as HTMLElement).closest<HTMLInputElement>("[data-deck-card]");if(!input)return;
      const next=input.checked?[...deck,input.dataset.deckCard!]:deck.filter(id=>id!==input.dataset.deckCard);
      if(change(next)){deck=next;visit={...visit,deck:[...deck]};el("collectionNote").textContent="Колода сохранена. С ней начнётся следующая партия.";}
      else{input.checked=!input.checked;el("collectionNote").textContent=`Оставь в колоде не меньше ${MIN_DECK} разных карт.`;}
      el("collectionDeckCount").textContent=`${deck.length} карт в колоде`;
    });
    el("collectionGrid").addEventListener("click",event=>{const b=(event.target as HTMLElement).closest<HTMLElement>("[data-collection-card]");if(b)this.showCard(cardDef(b.dataset.collectionCard!),undefined,()=>this.showCollection(visit,change,back));});
    el("collectionBack").addEventListener("click",()=>{this.hideOverlays();back?.();});
    el("collectionBackup").addEventListener("click",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(visit,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="lacurada-aunt-collection.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);});
    el("collectionCodex").addEventListener("click",()=>this.showCardArchive());render();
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
    const prefs = readPreferences(), mix=readSoundMix(), visit = !!this.cb.onAuntTalk;
    this.openDialog(visit?"Текст, движение и звук":"Настройки стола", `<p class="dialog-intro">${visit?"Всё останется на своих местах. Настрой шрифты, движение и звук под себя.":"Настройте то, как темнота смотрит на вас."}</p><div class="settings-form"><div class="setting-row run-setting"><label for="seedValue"><strong>${visit?"Альбом и партия":"Память спуска"}</strong><span>${this.runSaved ? "Сохранено в этом браузере. Можно закрыть страницу." : visit?"Хранилище недоступно: коллекция живёт только в этой вкладке.":"Хранилище недоступно: спуск живёт только в этой вкладке."}</span></label><input id="seedValue" aria-label="Seed текущей партии" value="${this.runSeed}" readonly/><p>${visit?"Коллекция хранится отдельно от прежнего спуска. Новая партия или поражение не удаляют подарки. В альбоме можно скачать резервную копию.":"Одинаковый seed и одинаковые решения дают один и тот же путь в этой версии правил. Прежние записи с углём и HP не совместимы с четырьмя линиями."}</p></div>${preferenceControls(prefs,mix)}<div class="setting-row"><div><strong>${visit?"Звук за столом":"Голоса под камнем"}</strong><span>Тихая музыка, шелест карт и колокол</span></div><button class="secondary-button" id="settingSound" aria-pressed="${!this.muted}">${this.muted ? "ВКЛЮЧИТЬ ЗВУК" : "ВЫКЛЮЧИТЬ ЗВУК"}</button></div></div><p class="settings-note">Всё оформление, карты, музыка и шрифты локальны. Иллюстрации не уменьшаются настройкой рендера.</p><div class="settings-actions"><button class="primary-button" data-close-dialog>ВЕРНУТЬСЯ ЗА СТОЛ ${icon("arrow")}</button>${this.cb.onMainMenu?`<button class="text-button" id="settingMainMenu" data-main-menu ${this.cb.canOpenMainMenu?.()===false?"disabled":""}>Главное меню · партия останется на месте</button>`:""}</div>`, { className: `settings-dialog${visit?" visit-dialog":""}`, eyebrow: "НАСТРОЙКИ" });
    bindPreferenceControls(this.dialog,mix=>this.cb.onAudioMix?.(mix));
    el("settingSound").addEventListener("click", this.cb.onMusicToggle);
  }
  confirmRestart(seed: number, restart: (seed: number) => void): void {
    const visit=!!this.cb.onAuntTalk;
    this.openDialog(visit?"Начать новую игру?":"Переписать эту страницу?", `<p class="dialog-lore">${visit?"Текущая расстановка закончится. Все подарки, альбом и состав твоей колоды сохранятся.":"Текущий спуск будет забыт. Все собранные карты останутся под камнем."}</p><div class="seed-form"><label for="restartSeed" class="micro-label">${visit?"SEED СЛЕДУЮЩЕЙ ПАРТИИ":"SEED СЛЕДУЮЩЕГО СПУСКА"}</label><div><input id="restartSeed" type="text" inputmode="numeric" maxlength="10" value="${seed}" autocomplete="off" spellcheck="false"/><button class="secondary-button" id="randomizeSeed">ДРУГОЙ SEED</button></div><p>От 0 до 4294967295. Оставьте прежний номер, чтобы повторить путь.</p></div><div class="confirm-actions"><button class="secondary-button" data-close-dialog>ОСТАТЬСЯ</button><button class="primary-button" id="confirmRestart">НАЧАТЬ ЗАНОВО ${icon("restart")}</button></div>`, { className: `confirm-dialog${visit?" visit-dialog":""}`, eyebrow: visit?"НОВАЯ ИГРА":"НОВЫЙ СПУСК" });
    const input = el("restartSeed") as HTMLInputElement;
    el("randomizeSeed").addEventListener("click", () => { input.value = String(newRunSeed(Number(input.value))); input.setCustomValidity(""); }); input.addEventListener("input", () => input.setCustomValidity(""));
    el("confirmRestart").addEventListener("click", () => { const text = input.value.trim(), n = Number(text); if (!/^\d{1,10}$/.test(text) || !Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) { input.setCustomValidity("Введите целый seed от 0 до 4294967295."); input.reportValidity(); return; } this.hideOverlays(); restart(n); });
  }
  dispose(): void { this.textWorkbench.dispose();this.story.dispose();this.asideSpeech?.dispose();this.conversation?.dispose();this.conversation=null;this.hideTooltip();document.body.classList.remove("conversing");this.presentation++; this.onDialogClose?.(); this.foil.dispose(); this.motion.dispose(); this.abort.abort(); window.clearTimeout(this.bannerTimer); window.clearTimeout(this.auntTimer); this.dialog.remove(); document.body.classList.remove("placing", "modal-open", "inspecting"); }
}
const DEPTH_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
