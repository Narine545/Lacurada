import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { TableProjection } from "../scene/tableLayout";
import { Hud } from "../ui/Hud";
import { CombatEngine } from "./combatEngine";
import { OPENING_HAND, PELT_PRICES, STARTER_DECK, cardDef, costLabel, deckEntry, rollMarket, rollRewards } from "./cards";
import { DEPTHS, ENCOUNTERS } from "./enemies";
import type { ActionResult, DeckEntry, DrawPile, GameEvent, SeededRandom } from "./types";
import { mulberry32 } from "./types";
import { RUN_FORMAT, newRunSeed, readRun, writeRun, type RunSnapshot, type RunStage } from "./runStorage";

/** Eight-depth run director. The synchronous rules/save transaction precedes
 * every cancellable visual flow; a mid-flight reload resumes exactly once. */
export class LacuradaGame {
  private hud: Hud;
  private seed = newRunSeed();
  private rng: SeededRandom = mulberry32(this.seed);
  private engine: CombatEngine | null = null;
  private stage: RunStage = "interlude";
  private runDeck: DeckEntry[] = structuredClone(STARTER_DECK) as DeckEntry[];
  private depthIndex = 0;
  private rewardIds: string[] = [];
  private marketIds: string[] = [];
  private teeth = 0;
  private kills = 0;
  private turnsPlayed = 0;
  private selectedUid: number | null = null;
  private sacrifices: number[] = [];
  private busy = false;
  private placing = false;
  private session = 0;
  private disposed = false;
  private reveal: (() => Promise<void>) | undefined;
  private abort = new AbortController();

  constructor(private table: TableScene, private audio: DungeonSynth) {
    this.hud = new Hud({
      onHandChanged: cards => this.table.setHand(cards), onHandHover: (uid,x,y) => this.table.setHandHover(uid,x,y),
      onHandCardVisible: (uid,visible) => this.table.setHandCardVisible(uid,visible),
      onAudioMix:mix=>this.audio.setLevels(mix),
      onResourcesChanged:(bones,ash)=>this.table.setResources(bones,ash),
      onBoardChanged: (frame,selected,sacrifices,valid,bloodPrice) => this.table.setBoard(frame,selected,sacrifices,valid,bloodPrice), onBoardCardVisible: (uid,visible) => this.table.setBoardCardVisible(uid,visible), onTableView: view => { if(!this.busy)this.table.setView(view); },
      onCancelSelection: () => this.cancelSelection(), onCardClick: uid => this.onCardClicked(uid), onSacrifice: uid => this.onSacrifice(uid), onPlace: lane => this.onPlace(lane),
      onDraw: pile => void this.drawFlow(pile), onEndTurn: () => void this.endTurnFlow(), onMusicToggle: () => this.toggleMusic(),
      onHelp: () => this.hud.showHelp(), onDeck: () => this.hud.showDeck(this.runDeck),
      onGraveyard: () => { if (this.engine && !this.busy) this.hud.showDeck(this.engine.graveyard, "То, что вернулось в прах"); },
      onRestart: () => this.hud.confirmRestart(this.seed, seed => void this.restartRun(seed)),
    });
    window.addEventListener("keydown", event => this.onKey(event), { signal: this.abort.signal });
  }
  setTableProjection(projection: TableProjection): void { if (!this.disposed) this.hud.setTableProjection(projection); }

  async start(onReveal?: () => Promise<void>): Promise<void> {
    this.reveal = onReveal; this.audio.setMuted(true); this.hud.setMusicMuted(true); this.hud.clearLog();
    const saved = readRun();
    if (saved.run) { await this.restoreRun(saved.run); return; }
    this.reset(this.seed);
    if (saved.issue === "legacy") this.hud.log("Правила изменились. Прежний спуск сохранён отдельно; открыт новый стол четырёх линий.", "sys");
    else if (saved.issue === "invalid") this.hud.log("Повреждённая или устаревшая запись отложена. Открыт новый спуск.", "sys");
    else if (saved.issue === "unavailable") this.hud.log("Браузер не разрешает запись. Этот спуск живёт только в этой вкладке.", "sys");
    await this.startDepth(0, false);
  }
  private async revealOnce(): Promise<void> { const callback = this.reveal; this.reveal = undefined; await callback?.(); }
  private reset(seed: number): void {
    this.session++; this.seed = seed >>> 0; this.rng = mulberry32(this.seed); this.stage = "interlude";
    this.runDeck = structuredClone(STARTER_DECK) as DeckEntry[]; this.depthIndex = 0; this.rewardIds = []; this.marketIds = [];
    this.teeth = 0; this.kills = 0; this.turnsPlayed = 0; this.selectedUid = null; this.sacrifices = []; this.busy = false;
  }
  private async restartRun(seed = newRunSeed(this.seed)): Promise<void> {
    this.hud.hideOverlays(); this.hud.clearHandInstant(); this.hud.hideTooltip(); this.hud.clearLog();
    this.reset(seed); await this.startDepth(0, false);
  }
  private checkpoint(): void {
    if (!this.engine || this.disposed) return;
    if (this.stage === "combat") {
      if (this.engine.phase === "won") {
        this.kills++; this.teeth += this.engine.overkillTeeth;
        this.stage = this.engine.enemyDef.boss ? "won" : "reward";
        this.rewardIds = this.stage === "reward" ? rollRewards(this.rng).map(c => c.id) : [];
        this.marketIds = this.stage === "reward" ? rollMarket(this.rng) : [];
      } else if (this.engine.phase === "lost") this.stage = "lost";
    }
    const run: RunSnapshot = { ...RUN_FORMAT, seed: this.seed, rngState: this.rng.state, stage: this.stage, depthIndex: this.depthIndex,
      runDeck: structuredClone(this.runDeck), teeth: this.teeth, kills: this.kills, turnsPlayed: this.turnsPlayed,
      rewardIds: [...this.rewardIds], marketIds: [...this.marketIds], combat: this.engine.snapshot() };
    this.hud.setRunInfo(this.seed, writeRun(run));
  }
  private async restoreRun(run: RunSnapshot): Promise<void> {
    const session = ++this.session;
    this.seed = run.seed; this.rng = mulberry32(run.rngState); this.stage = run.stage; this.depthIndex = run.depthIndex;
    this.runDeck = structuredClone(run.runDeck); this.teeth = run.teeth; this.kills = run.kills; this.turnsPlayed = run.turnsPlayed;
    this.rewardIds = [...run.rewardIds]; this.marketIds = [...run.marketIds]; this.busy = true; this.selectedUid = null; this.sacrifices = [];
    this.engine = CombatEngine.restore(run.combat, ENCOUNTERS[this.depthIndex], this.rng); this.hud.clearHandInstant();
    const depth = DEPTHS[this.depthIndex]; this.table.setDepth(depth.placeEn, depth.depth, !!this.engine.enemyDef.boss); this.sync(true);
    await this.table.spawnEnemy(this.engine.enemyDef); if (session !== this.session) return;
    if (this.stage === "reward" || this.stage === "won") this.table.hideDefeatedEnemy();
    await this.revealOnce(); if (session !== this.session) return;
    this.busy = false; this.sync(true); this.checkpoint();
    this.hud.log(`Камень помнит. Глубина ${depth.depth}, ход ${this.engine.turn}. Seed ${this.seed}.`, "sys");
    if (this.stage === "interlude") this.hud.showInterlude(depth, this.engine.enemyDef, () => void this.beginCombat());
    else if (this.stage === "reward") this.presentReward();
    else if (this.stage === "won" || this.stage === "lost") this.presentOutcome(this.stage === "won");
    else this.refreshHint();
  }
  private async startDepth(index: number, interlude: boolean): Promise<void> {
    const session = ++this.session; this.depthIndex = index; this.stage = "interlude"; this.busy = true; this.selectedUid = null; this.sacrifices = [];
    this.rewardIds = []; this.marketIds = []; this.hud.clearHandInstant(); this.hud.hideTooltip();
    this.engine = new CombatEngine({ deck: this.runDeck, enemy: ENCOUNTERS[index], openingHand: index === 0 ? OPENING_HAND : undefined }, this.rng);
    const depth = DEPTHS[index]; this.table.setDepth(depth.placeEn, depth.depth, !!this.engine.enemyDef.boss);
    this.checkpoint(); this.sync(); // Reward choice/new seed is already durable before spawn awaits.
    await this.table.spawnEnemy(this.engine.enemyDef); if (session !== this.session) return;
    await this.revealOnce(); if (session !== this.session) return;
    this.hud.log(`— Глубина ${depth.depth}: ${depth.place} —`, "sys");
    if (interlude) { this.busy = false; this.sync(); this.hud.showInterlude(depth, this.engine.enemyDef, () => void this.beginCombat()); }
    else await this.beginCombat();
  }
  private async beginCombat(): Promise<void> {
    if (!this.engine || this.stage !== "interlude" || this.engine.started || this.disposed) return;
    const session = this.session; this.busy = true; this.stage = "combat"; this.turnsPlayed++;
    const events = this.engine.startCombat(); this.checkpoint(); this.audio.draw(); for (const event of events) this.hud.log(event.message, "sys");
    this.sync(); await this.hud.whenHandSettled(); if (session !== this.session) return;
    this.busy = false; this.sync(); this.refreshHint();
  }
  private sync(instantHand = false): void {
    if (!this.engine || this.disposed) return;
    if (!this.busy || this.stage !== "combat") this.placing = this.stage === "combat" && this.selectedUid !== null;
    this.table.setInteraction(this.busy || this.stage !== "combat", this.engine.drawPending);
    this.table.setPlacementMode(this.placing); this.table.setPiles(this.engine.drawPile.length, this.engine.sideRemaining); this.table.setScale(this.engine.scale);
    this.hud.sync(this.engine, { placing: this.placing, depth: DEPTHS[this.depthIndex], selectedUid: this.selectedUid, sacrifices: this.sacrifices,
      busy: this.busy || this.stage !== "combat", deckTotal: this.runDeck.length, teeth: this.teeth, instantHand });
    this.table.setTargeting(false); // Creatures target lanes, never the seated opponent.
    this.audio.intensity = this.stage !== "combat" ? .3 : this.engine.enemyDef.boss ? .92 : this.engine.scale < -2 ? .78 : .52;
  }
  private refreshHint(): void {
    if (!this.engine || this.disposed) return;
    if (this.busy) { this.hud.setHint("Камень считает жизни…"); return; }
    if (this.stage !== "combat") { this.hud.setHint(""); return; }
    if (this.engine.drawPending) { this.hud.setHint("Возьмите карту из стопок на столе справа: колода или бесплатный уголёк. Q / R"); return; }
    const selected = this.engine.hand.find(c => c.uid === this.selectedUid);
    if (selected) {
      const def = cardDef(selected.defId);
      this.hud.setHint(def.costType === "blood" ? `${def.name} · жертвы: ${this.engine.bloodValue(this.sacrifices)} / ${def.cost} крови. Отметьте своих, затем ПРИЗВАТЬ. Esc — отмена.`
        : `${def.name} · ${costLabel(def)}. Выберите светящуюся линию. Esc — отмена.`); return;
    }
    this.hud.setHint(this.engine.turn === 1 && this.depthIndex === 0 ? "Выставьте уголёк в пустую линию. Затем отдайте его жизнь за Охотницу." : "Выберите карту и линию. Когда расстановка закончена — колокол.");
  }
  private canAct(): boolean { return !!this.engine && !this.busy && !this.hud.hasOverlay && this.stage === "combat" && this.engine.phase === "player" && !this.disposed; }
  private reject(message: string): void { this.audio.error(); this.hud.setHint(message); this.hud.log(message, "bad"); }
  onCardClicked(uid: number): void {
    if (!this.canAct() || !this.engine) return;
    if (this.engine.drawPending) { this.reject("Сначала возьмите одну карту из стопок на столе справа."); return; }
    if (!this.engine.hand.some(c => c.uid === uid)) return;
    this.selectedUid = this.selectedUid === uid ? null : uid; this.sacrifices = []; this.audio.select(); this.hud.hideTooltip(); this.sync(); this.refreshHint();
  }
  onSacrifice(uid: number): void {
    if (!this.canAct() || !this.engine || this.selectedUid === null) return;
    const card = this.engine.hand.find(c => c.uid === this.selectedUid), unit = this.engine.playerBoard.find(u => u?.uid === uid);
    if (!card || !unit) return;
    if (cardDef(card.defId).costType !== "blood") { this.reject("Костям и бесплатным картам не нужны жертвы. Выберите пустую линию."); return; }
    if (!cardDef(unit.defId).sacrificable) { this.reject("Это существо нельзя принести в жертву."); return; }
    this.sacrifices = this.sacrifices.includes(uid) ? this.sacrifices.filter(id => id !== uid) : [...this.sacrifices, uid];
    this.audio.select(); this.sync(); this.refreshHint();
  }
  onPlace(lane: number): void {
    if (!this.canAct() || !this.engine || this.selectedUid === null) return;
    const uid = this.selectedUid, sacrifices = [...this.sacrifices], check = this.engine.canPlay(uid, lane, sacrifices);
    if (!check.ok) { this.reject(check.reason ?? "Призыв невозможен."); return; }
    void this.actionFlow(() => this.engine!.playCard(uid, lane, sacrifices));
  }
  private async drawFlow(pile: DrawPile): Promise<void> {
    if (!this.canAct() || !this.engine) return;
    this.table.pulsePile(pile); await this.actionFlow(() => this.engine!.draw(pile));
  }
  private async endTurnFlow(): Promise<void> {
    if (!this.canAct() || !this.engine) return;
    if (this.engine.drawPending) { this.reject("Перед колоколом возьмите одну карту из колоды или уголёк."); return; }
    this.table.ringBell(); await this.actionFlow(() => {
      const before = this.engine!.turn, events = this.engine!.endPlayerTurn(); this.turnsPlayed += this.engine!.turn - before;
      return { ok: true, events };
    });
  }
  private async actionFlow(action: () => ActionResult): Promise<void> {
    if (!this.engine || this.busy) return;
    const session = this.session; this.busy = true; this.selectedUid = null; this.sacrifices = []; this.hud.hideTooltip(); this.sync(); this.refreshHint();
    const result = action();
    if (!result.ok) { this.busy = false; this.sync(); this.reject(result.reason ?? "Действие невозможно."); return; }
    this.hud.freezeHand(true); this.checkpoint(); // Exactly one durable rules transaction, BEFORE any await.
    await this.table.whenViewSettled(); if (session !== this.session) return;
    await this.processEvents(result.events, session); if (session !== this.session) return;
    this.hud.freezeHand(false); this.sync(); await this.hud.whenHandSettled(); if (session !== this.session) return;
    this.busy = false; this.sync();
    if (this.stage === "reward" || this.stage === "won") { await this.onVictory(); return; }
    if (this.stage === "lost") { this.audio.playerDie(); this.presentOutcome(false); return; }
    this.refreshHint();
  }
  private async processEvents(events: GameEvent[], session: number): Promise<void> {
    for (const event of events) {
      if (session !== this.session) return;
      if (event.type === "summon") this.audio.playCard();
      else if (event.type === "sacrifice" || event.type === "death") this.audio.rotSfx();
      else if (event.type === "strike") event.amount ? this.audio.hit() : this.audio.blockedHit();
      else if (event.type === "draw" || event.type === "return") this.audio.draw();
      else if (event.type === "bones") this.audio.reward();
      await this.hud.animateEvent(event); if (session !== this.session) return;
      if (event.type === "summon") this.table.cardLanded();
      this.hud.log(event.message, event.type === "scale" && event.side === "enemy" ? "bad" : event.type === "won" ? "good" : "");
      if (event.type === "scale") {
        const point = this.hud.projectLane(event.side === "player" ? "enemy" : "player", event.lane ?? 0);
        this.hud.floatText(point.x, point.y, `${event.side === "player" ? "+" : "−"}${event.amount}`, event.side === "player" ? "info" : "dmg");
        if (event.side === "enemy") { this.audio.playerHurt(); this.hud.hurtFlash(); this.table.playerHitAnim(); }
        else await this.table.enemyHitAnim(false);
      }
    }
  }
  private async onVictory(): Promise<void> {
    if (!this.engine) return;
    const session = this.session; this.busy = true; this.hud.setHint(""); this.sync(); this.audio.enemyDie();
    await this.table.enemyDeathAnim(); if (session !== this.session) return;
    this.audio.victory(); this.busy = false;
    if (this.stage === "won") this.presentOutcome(true); else this.presentReward();
  }
  private presentReward(): void {
    this.hud.showReward({ choices: this.rewardIds.map(cardDef), market: this.marketIds.map(cardDef), deck: this.runDeck, teeth: this.teeth }, {
      card: def => { if (this.stage !== "reward" || this.busy || !this.rewardIds.includes(def.id)) return; this.runDeck.push(deckEntry(def.id)); this.audio.reward(); void this.startDepth(this.depthIndex + 1, true); },
      upgrade: (index, stat) => {
        if (this.stage !== "reward" || this.busy || !Number.isInteger(index) || !this.runDeck[index] || !["attack", "health"].includes(stat)) return;
        const entry = this.runDeck[index]; if (stat === "attack") entry.attackBonus++; else entry.healthBonus += 2;
        this.audio.reward(); void this.startDepth(this.depthIndex + 1, true);
      },
      trade: index => {
        if (this.stage !== "reward" || this.busy || !Number.isInteger(index) || index < 0 || index > 2 || this.teeth < PELT_PRICES[index]) return;
        this.teeth -= PELT_PRICES[index]; this.runDeck.push(deckEntry(this.marketIds[index])); this.audio.reward(); void this.startDepth(this.depthIndex + 1, true);
      },
    });
  }
  private presentOutcome(won: boolean): void {
    if (!this.engine) return;
    this.hud.showGameOver(won, won ? "Книга дочитала короля. Впервые за восемь глубин по ту сторону стола никого нет." : `На глубине ${DEPTHS[this.depthIndex].depth} весы склонились не в вашу сторону. ${this.engine.enemyDef.name} переворачивает следующую страницу.`, [
      `Глубин пройдено: ${this.kills} из 8`, `Достигнутая глубина: ${this.depthIndex + 1} (${this.engine.enemyDef.name})`,
      `Ходов сыграно: ${this.turnsPlayed}`, `Карт в колоде: ${this.runDeck.length} · Зубов: ${this.teeth}`, `Seed: ${this.seed}`,
    ], seed => void this.restartRun(seed));
  }
  private onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || this.hud.hasOverlay) return;
    if ((event.target as HTMLElement | null)?.matches("input, select, textarea, [contenteditable=true]")) return;
    const key = event.key.toLowerCase();
    if (key === "h" || key === "р") { if (!this.busy) this.hud.showHelp(); return; }
    if (key === "m" || key === "ь") { this.toggleMusic(); return; }
    if (!this.canAct() || !this.engine) return;
    if (key >= "1" && key <= "9") { const card = this.engine.hand[Number(key) - 1]; if (card) { event.preventDefault(); this.onCardClicked(card.uid); } }
    else if (key === "e" || key === "у") { event.preventDefault(); void this.endTurnFlow(); }
    else if (key === "q" || key === "й") { event.preventDefault(); void this.drawFlow("main"); }
    else if (key === "r" || key === "к") { event.preventDefault(); void this.drawFlow("side"); }
    else if (key === "escape" || key === "backspace") {event.preventDefault();this.cancelSelection();}
    else {
      const lane = ["a", "s", "d", "f"].includes(key) ? ["a", "s", "d", "f"].indexOf(key) : ["ф", "ы", "в", "а"].indexOf(key);
      if (lane < 0 || this.selectedUid === null) return;
      event.preventDefault(); const unit = this.engine.playerBoard[lane];
      if (unit && !this.sacrifices.includes(unit.uid)) this.onSacrifice(unit.uid); else this.onPlace(lane);
    }
  }
  cancelSelection(): void {
    if (!this.canAct()) return;
    this.selectedUid = null; this.sacrifices = []; this.table.setHandHover(null); this.hud.hideTooltip(); this.sync(); this.table.setView(this.engine?.drawPending ? "decks" : "seated"); this.refreshHint();
  }
  toggleMusic(): void { this.audio.start(); const muted = !this.audio.muted; this.audio.setMuted(muted); this.hud.setMusicMuted(muted); }
  onEnemyClicked(): void { if (!this.busy && !this.hud.hasOverlay) this.hud.showBestiary(); }
  on3DEnemyHover(hover: boolean): void { this.table.setEnemyHover(hover); const canvas = this.table.engine.getRenderingCanvas(); if (canvas) canvas.style.cursor = hover ? "pointer" : "default"; }
  dispose(): void { this.disposed = true; this.session++; this.abort.abort(); this.hud.dispose(); }
}
