import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import { Hud, intentLabel } from "../ui/Hud";
import { CombatEngine } from "./combatEngine";
import { STARTER_DECK, cardDef, rollRewards } from "./cards";
import { DEPTHS, ENCOUNTERS } from "./enemies";
import type { CardDef, CombatPhase, GameEvent } from "./types";
import { mulberry32 } from "./types";

/* ------------------------------------------------------------------ */
/*  LACURADA — run orchestration: chamber → 8 depths → rewards →         */
/*  interludes → victory/defeat. Bridges the pure engine, the 3D       */
/*  table and the DOM HUD, sequencing every animation in order.        */
/* ------------------------------------------------------------------ */

const START_HP = 78;
const HEAL_REWARD = 16;
const MAXHP_REWARD = 6;

const sleep = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));

export class LacuradaGame {
  private table: TableScene;
  private audio: DungeonSynth;
  private hud: Hud;

  private rng: () => number = mulberry32((Date.now() % 2147483647) || 1);
  private engine: CombatEngine | null = null;
  private runDeck: string[] = [...STARTER_DECK];
  private playerMaxHp = START_HP;
  private playerHp = START_HP;
  private depthIndex = 0;
  private selectedUid: number | null = null;
  private hoverUid: number | null = null;
  private enemyHover = false;
  private busy = false;
  private inCombat = false;
  private kills = 0;
  private turnsPlayed = 0;
  private lastIntentKey = "";
  private lastMouse = { x: 0, y: 0 };
  /** incremented on every restart/new depth; stale async flows abort */
  private session = 0;
  private abort = new AbortController();
  private disposed = false;

  constructor(table: TableScene, audio: DungeonSynth) {
    this.table = table;
    this.audio = audio;
    this.hud = new Hud({
      onCardClick: (uid) => this.onCardClicked(uid),
      onCardDblClick: (uid) => this.onCardDblClicked(uid),
      onCardHover: (uid) => this.setHover(uid, this.lastMouse.x, this.lastMouse.y),
      onEndTurn: () => void this.endTurnFlow(),
      onEnemyClick: () => this.onEnemyClicked(),
      onEnemyHover: (hover) => this.on3DEnemyHover(hover),
      onMusicToggle: () => this.toggleMusic(),
      onHelp: () => this.hud.showHelp(() => {}),
      onDeck: () => this.hud.showDeck(this.runDeck, () => {}),
      onPile: (pile) => {
        if (!this.engine || this.busy) return;
        const cards = pile === "draw" ? this.engine.drawPile : pile === "discard" ? this.engine.discardPile : this.engine.exhaustPile;
        const title = pile === "draw" ? "Колода добора" : pile === "discard" ? "То, что вернулось в прах" : "Истлевшие страницы";
        this.hud.showDeck(cards.map(card => card.defId), () => {}, title);
      },
      onRestart: () => this.hud.confirmRestart(() => void this.restartRun()),
    });
    window.addEventListener("mousemove", (e) => {
      this.lastMouse = { x: e.clientX, y: e.clientY };
      if (this.hoverUid !== null && this.engine) {
        const inst = this.engine.hand.find((c) => c.uid === this.hoverUid);
        if (inst) this.hud.showTooltip(cardDef(inst.defId), e.clientX, e.clientY);
      }
    }, { signal: this.abort.signal });
    window.addEventListener("keydown", (e) => this.onKey(e), { signal: this.abort.signal });
  }

  /* ---------------- run lifecycle ---------------- */

  /** Open directly onto the playable spread. Audio is opt-in, never autoplayed. */
  async start(): Promise<void> {
    this.audio.setMuted(true);
    this.hud.setMusicMuted(true);
    this.resetRunState();
    this.hud.clearLog();
    await this.startDepth(0, false);
  }

  private async restartRun(): Promise<void> {
    document.body.classList.remove("pre-run");
    this.hud.hideOverlays();
    this.hud.hideTooltip();
    if (!this.audio.muted) this.audio.start();
    this.resetRunState();
    this.hud.clearLog();
    this.table.clearHandInstant();
    await this.startDepth(0, false);
  }

  private resetRunState(): void {
    this.session++;
    this.runDeck = [...STARTER_DECK];
    this.playerMaxHp = START_HP;
    this.playerHp = START_HP;
    this.depthIndex = 0;
    this.selectedUid = null;
    this.hoverUid = null;
    this.busy = false;
    this.inCombat = false;
    this.kills = 0;
    this.turnsPlayed = 0;
    this.lastIntentKey = "";
  }

  private createEngineForDepth(idx: number): void {
    this.engine = new CombatEngine(
      {
        playerMaxHp: this.playerMaxHp,
        playerHp: this.playerHp,
        deckDefIds: this.runDeck,
        enemy: ENCOUNTERS[idx],
        // The first page teaches attack, defence, draw and exhaust with five distinct plates.
        openingHand: idx === 0 ? ["rusted_blade", "ashen_shield", "grave_prayer", "pilgrim_mace", "candle_crypt"] : undefined,
        openingMoveId: idx === 0 ? "hug" : undefined,
      },
      this.rng,
    );
  }

  private async startDepth(idx: number, interlude: boolean): Promise<void> {
    const session = ++this.session;
    this.depthIndex = idx;
    this.inCombat = false;
    this.selectedUid = null;
    this.busy = true;
    this.table.clearHandInstant();
    this.table.setSelected(null);
    const depth = DEPTHS[idx];
    const def = ENCOUNTERS[idx];
    this.createEngineForDepth(idx);
    this.table.setDepth(depth.placeEn, depth.depth, !!def.boss);
    await this.table.spawnEnemy(def);
    if (session !== this.session) return;
    this.lastIntentKey = "";
    this.pushIntent(true);
    this.sync();
    this.hud.log(`— Глубина ${depth.depth}: ${depth.place} —`, "sys");
    this.busy = false;
    if (interlude) {
      this.hud.showInterlude(depth, def, () => void this.beginCombat());
    } else {
      await this.beginCombat();
    }
  }

  private async beginCombat(): Promise<void> {
    if (!this.engine || this.inCombat) return;
    this.inCombat = true;
    this.turnsPlayed++;
    const def = this.engine.enemyDef;
    const events = this.engine.startCombat();
    this.audio.draw();
    this.table.syncHand(this.engine.hand, { fromDeck: true });
    for (const ev of events) if (ev.message) this.hud.log(ev.message, "sys");
    if (this.depthIndex > 0) this.hud.banner(def.name, DEPTHS[this.depthIndex].place, def.boss ? "boss" : "enemy");
    this.sync();
    if (this.depthIndex === 0 && this.engine.turn === 1) {
      this.hud.setHint("Выберите карту. Пусть камень запомнит.");
      this.hud.log("Подсказка: клик по карте выбирает её. Атаки требуют клика по врагу сверху.", "sys");
    } else {
      this.refreshHint();
    }
    await sleep(450);
    this.sync();
  }

  private currentPhase(): CombatPhase {
    return this.engine ? this.engine.phase : "player";
  }

  /* ---------------- synchronisation ---------------- */

  private sync(): void {
    if (!this.engine || this.disposed) return;
    const e = this.engine;
    this.pushIntent();
    this.hud.sync(e, {
      depth: DEPTHS[this.depthIndex],
      selectedUid: this.selectedUid,
      busy: this.busy,
      drawCount: e.drawPile.length,
      discardCount: e.discardPile.length,
      exhaustCount: e.exhaustPile.length,
      deckTotal: this.runDeck.length,
      targeting: this.selectedUid !== null && e.phase === "player",
    });
    this.table.setPiles(e.drawPile.length, e.discardPile.length);
    this.table.setTargeting(this.selectedUid !== null && !this.busy && e.phase === "player" && this.inCombat);
    // dungeon synth follows the danger
    this.audio.intensity = e.enemyDef.boss
      ? (e.enemy.phase >= 3 ? 1 : 0.92)
      : e.enemyDef.elite ? 0.72 : this.inCombat ? 0.58 : 0.4;
    const canvas = this.table.engine.getRenderingCanvas() as HTMLCanvasElement;
    canvas.style.cursor = this.selectedUid !== null ? "crosshair" : this.enemyHover ? "pointer" : "default";
  }

  private pushIntent(force = false): void {
    if (!this.engine) return;
    const e = this.engine;
    if (e.phase === "won" || e.phase === "lost") return;
    const key = e.enemy.intent.id + ":" + e.enemy.status.strength + ":" + e.enemy.phase;
    if (!force && key === this.lastIntentKey) return;
    this.lastIntentKey = key;
    this.table.setIntent(intentLabel(e.enemy.intent, e.enemy.status.strength), e.enemyDef.accent);
  }

  private refreshHint(): void {
    if (!this.engine) return;
    if (this.busy) { this.hud.setHint("Тьма думает…"); return; }
    if (this.selectedUid !== null) {
      this.hud.setHint("Коснитесь существа — или выберите эту карту ещё раз.");
      return;
    }
    if (this.engine.phase === "player") {
      this.hud.setHint(this.engine.turn <= 1 && this.depthIndex === 0
        ? "Выберите карту. Пусть камень запомнит."
        : "");
    } else {
      this.hud.setHint("");
    }
  }

  /* ---------------- input ---------------- */

  private onKey(e: KeyboardEvent): void {
    if (e.repeat || this.hud.hasOverlay || document.body.classList.contains("inspecting")) return;
    const target = e.target as HTMLElement | null;
    if (target?.matches("input, select, textarea, [contenteditable=true]")) return;
    if (e.key.toLowerCase() === "h" || e.key.toLowerCase() === "р") { this.hud.showHelp(() => {}); return; }
    if (!this.engine || !this.inCombat) {
      if (e.key.toLowerCase() === "m") this.toggleMusic();
      return;
    }
    if (e.key >= "1" && e.key <= "9") {
      const idx = Number(e.key) - 1;
      const card = this.engine.hand[idx];
      if (card) this.onCardClicked(card.uid);
    } else if (e.key.toLowerCase() === "e" || e.key.toLowerCase() === "у") {
      void this.endTurnFlow();
    } else if (e.key.toLowerCase() === "m" || e.key.toLowerCase() === "ь") {
      this.toggleMusic();
    } else if (e.key === "Escape") {
      this.selectedUid = null;
      this.table.setSelected(null);
      this.hud.hideTooltip();
      this.sync();
      this.refreshHint();
    }
  }

  toggleMusic(): void {
    this.audio.start();
    const m = !this.audio.muted;
    this.audio.setMuted(m);
    this.hud.setMusicMuted(m);
    this.hud.log(m ? "Тишина. Даже dungeon synth замолчал." : "Dungeon synth возвращается из-под камня.", "sys");
  }

  setHover(uid: number | null, x: number, y: number): void {
    if (this.hoverUid !== uid) {
      this.hoverUid = uid;
      this.table.setHover(uid);
    }
    if (uid !== null && this.engine) {
      const inst = this.engine.hand.find((c) => c.uid === uid);
      if (inst) this.hud.showTooltip(cardDef(inst.defId), x, y);
    } else {
      this.hud.hideTooltip();
    }
  }

  on3DCardHover(uid: number | null, x: number, y: number): void {
    this.lastMouse = { x, y };
    this.setHover(uid, x, y);
  }

  on3DEnemyHover(hover: boolean): void {
    this.enemyHover = hover;
    this.table.setEnemyHover(hover);
    this.syncCursorOnly();
  }

  private syncCursorOnly(): void {
    if (this.disposed) return;
    const canvas = this.table.engine.getRenderingCanvas() as HTMLCanvasElement;
    canvas.style.cursor = this.selectedUid !== null ? "crosshair" : this.enemyHover ? "pointer" : "default";
  }

  onCardClicked(uid: number): void {
    if (!this.engine || this.busy || this.hud.hasOverlay || !this.inCombat || this.engine.phase !== "player") return;
    if (!this.audio.muted) this.audio.start();
    const inst = this.engine.hand.find((c) => c.uid === uid);
    if (!inst) return;
    const def = cardDef(inst.defId);
    const check = this.engine.canPlay(uid);
    if (!check.ok) {
      this.audio.error();
      this.hud.setHint(check.reason ?? "Нельзя сыграть.");
      this.hud.log(check.reason ?? "Нельзя сыграть.", "bad");
      return;
    }
    if (def.target === "enemy") {
      if (this.selectedUid === uid) {
        void this.playCardFlow(uid);
        return;
      }
      this.selectedUid = uid;
      this.audio.select();
      this.table.setSelected(uid);
      this.sync();
      this.refreshHint();
      return;
    }
    void this.playCardFlow(uid);
  }

  onCardDblClicked(uid: number): void {
    if (!this.engine || this.busy || this.hud.hasOverlay || !this.inCombat) return;
    const inst = this.engine.hand.find((c) => c.uid === uid);
    if (!inst) return;
    this.selectedUid = uid;
    void this.playCardFlow(uid);
  }

  onEnemyClicked(): void {
    if (this.hud.hasOverlay || this.busy || !this.inCombat) return;
    if (this.selectedUid !== null) void this.playCardFlow(this.selectedUid);
    else this.hud.setHint("Сначала выберите карту атаки. Затем укажите на существо.");
  }

  on3DCardPicked(uid: number): void {
    this.lastMouse = { x: this.lastMouse.x, y: this.lastMouse.y };
    this.onCardClicked(uid);
  }

  /* ---------------- flows ---------------- */

  private async playCardFlow(uid: number): Promise<void> {
    if (!this.engine || this.busy) return;
    const session = this.session;
    const inst = this.engine.hand.find((c) => c.uid === uid);
    if (!inst) return;
    const def: CardDef = cardDef(inst.defId);
    this.busy = true;
    this.selectedUid = null;
    this.table.setSelected(null);
    this.hud.hideTooltip();
    this.sync();
    this.refreshHint();

    const result = this.engine.playCard(uid);
    if (!result.ok) {
      this.busy = false;
      this.audio.error();
      this.hud.setHint(result.reason ?? "Нельзя сыграть.");
      this.sync();
      return;
    }
    this.audio.playCard();
    await this.table.playCardAnim(uid, def.exhaust || def.type === "power");
    if (session !== this.session) return;
    await this.processEvents(result.events, session);
    if (session !== this.session) return;
    this.busy = false;
    this.sync();
    const phase = this.currentPhase();
    if (phase === "won") { await this.onVictory(); return; }
    if (phase === "lost") { await this.onDefeat(); return; }
    this.refreshHint();
  }

  private async endTurnFlow(): Promise<void> {
    if (!this.engine || this.busy || this.hud.hasOverlay || !this.inCombat || this.engine.phase !== "player") return;
    if (!this.audio.muted) this.audio.start();
    const session = this.session;
    this.busy = true;
    this.selectedUid = null;
    this.table.setSelected(null);
    this.hud.hideTooltip();
    this.sync();
    this.refreshHint();
    const oldHand = this.engine.hand.map((c) => c.uid);
    const previousTurn = this.engine.turn;
    const events = this.engine.endPlayerTurn();
    this.turnsPlayed += this.engine.turn - previousTurn;
    this.audio.shuffleSfx();
    this.hud.banner("ХОД ВРАГА", this.engine.enemyDef.name, this.engine.enemyDef.boss ? "boss" : "enemy");
    await this.table.discardHandAnim(oldHand);
    if (session !== this.session) return;
    await this.processEvents(events, session);
    if (session !== this.session) return;
    this.busy = false;
    this.sync();
    const phase = this.currentPhase();
    if (phase === "won") { await this.onVictory(); return; }
    if (phase === "lost") { await this.onDefeat(); return; }
    this.refreshHint();
  }

  /** Animate/load an engine event batch, in order. */
  private async processEvents(events: GameEvent[], session = this.session): Promise<void> {
    for (const ev of events) {
      if (session !== this.session) return;
      const ep = this.table.projectEnemy();
      const pp = this.table.projectPlayer();
      const jitter = () => (Math.random() - 0.5) * 70;
      switch (ev.type) {
        case "cardPlayed":
          if (ev.message) this.hud.log(ev.message, "");
          break;
        case "damageEnemy": {
          const blockedOnly = (ev.amount ?? 0) === 0;
          if (blockedOnly) this.audio.blockedHit(); else this.audio.hit();
          await this.table.enemyHitAnim(blockedOnly);
          this.hud.floatText(ep.x + jitter(), ep.y - 20, blockedOnly ? `⛉ ${ev.blocked}` : `-${ev.amount}`, blockedOnly ? "blocked" : "dmg");
          if (ev.message) this.hud.log(ev.message, "");
          this.sync();
          break;
        }
        case "damagePlayer": {
          if ((ev.amount ?? 0) > 0) { this.audio.playerHurt(); this.hud.hurtFlash(); this.table.playerHitAnim(); }
          else this.audio.blockedHit();
          this.hud.floatText(pp.x + jitter(), pp.y, (ev.amount ?? 0) > 0 ? `-${ev.amount}` : `⛉ ${ev.blocked}`, (ev.amount ?? 0) > 0 ? "dmg" : "blocked");
          if (ev.message) this.hud.log(ev.message, "bad");
          this.sync();
          await sleep(160);
          break;
        }
        case "selfDamage":
          this.audio.playerHurt(); this.hud.hurtFlash();
          this.hud.floatText(pp.x, pp.y, `-${ev.amount} HP`, "dmg");
          if (ev.message) this.hud.log(ev.message, "bad");
          this.sync();
          break;
        case "blockPlayer":
          this.audio.blockUp();
          this.hud.floatText(pp.x + jitter(), pp.y - 24, `⛉ +${ev.amount}`, "block");
          if (ev.message) this.hud.log(ev.message, "good");
          this.sync();
          break;
        case "blockEnemy":
          this.hud.floatText(ep.x + jitter(), ep.y - 30, `⛉ +${ev.amount}`, "blocked");
          if (ev.message) this.hud.log(ev.message, "bad");
          await this.table.enemyBlockAnim();
          this.sync();
          break;
        case "healPlayer":
          this.audio.heal();
          this.hud.floatText(pp.x, pp.y - 10, `+${ev.amount} HP`, "heal");
          if (ev.message) this.hud.log(ev.message, "good");
          this.sync();
          await sleep(140);
          break;
        case "healEnemy":
          this.hud.floatText(ep.x, ep.y - 24, `+${ev.amount} HP`, "rot");
          if (ev.message) this.hud.log(ev.message, "bad");
          this.sync();
          break;
        case "rotTickEnemy":
          this.audio.rotSfx();
          this.hud.floatText(ep.x + jitter(), ep.y, `ГНИТ -${ev.amount}`, "rot");
          if (ev.message) this.hud.log(ev.message, "rot");
          await this.table.enemyHitAnim(false);
          this.sync();
          await sleep(200);
          break;
        case "rotTickPlayer":
          this.audio.rotSfx(); this.hud.hurtFlash();
          this.hud.floatText(pp.x, pp.y, `ГНИТ -${ev.amount}`, "rot");
          if (ev.message) this.hud.log(ev.message, "rot");
          this.sync();
          await sleep(200);
          break;
        case "statusEnemy":
          if (ev.message) {
            this.hud.log(ev.message, "good");
            const label = { vulnerable: "УЯЗВ", weak: "СЛАБ", rot: "ГНИТ", strength: "СИЛА" }[ev.status ?? "vulnerable"];
            this.hud.floatText(ep.x + jitter(), ep.y + 16, `${label} ${ev.amount}`, "info");
          }
          this.sync();
          break;
        case "statusPlayer":
          if (ev.message) {
            this.hud.log(ev.message, "bad");
            const label = { vulnerable: "УЯЗВ", weak: "СЛАБ", rot: "ГНИТ", strength: "СИЛА" }[ev.status ?? "vulnerable"];
            this.hud.floatText(pp.x + jitter(), pp.y + 14, `${label} ${ev.amount}`, "rot");
          }
          this.sync();
          break;
        case "powerGained":
          this.audio.reward();
          if (ev.message) this.hud.log(ev.message, "good");
          this.sync();
          await sleep(160);
          break;
        case "enemyMove": {
          if (ev.message) this.hud.log(ev.message, "bad");
          const move = this.engine?.enemyDef.moves.find((m) => m.id === ev.defId);
          if (move?.damage) await this.table.enemyAttackAnim();
          else if (move?.block) await this.table.enemyBlockAnim();
          await sleep(120);
          break;
        }
        case "draw": {
          this.audio.draw();
          if (this.engine) this.table.syncHand(this.engine.hand, { fromDeck: true });
          if (ev.message) this.hud.log(ev.message, "sys");
          this.sync();
          await sleep(420);
          break;
        }
        case "discardHand":
          if (ev.message) this.hud.log(ev.message, "sys");
          break;
        case "reshuffle":
          this.audio.shuffleSfx();
          if (ev.message) this.hud.log(ev.message, "sys");
          break;
        case "turnStart":
          if ((ev.amount ?? 0) > 1) this.hud.banner(`ХОД ${ev.amount}`, "Читатель поднимает карты из праха");
          if (ev.message) this.hud.log(ev.message, "sys");
          this.sync();
          break;
        case "enemyDied":
          this.audio.enemyDie();
          if (ev.message) this.hud.log(ev.message, "good");
          break;
        case "playerDied":
          this.audio.playerDie();
          if (ev.message) this.hud.log(ev.message, "bad");
          break;
      }
    }
  }

  private async onVictory(): Promise<void> {
    if (!this.engine) return;
    const session = this.session;
    const def = this.engine.enemyDef;
    this.busy = true;
    this.inCombat = false;
    this.playerHp = Math.max(1, this.engine.player.hp);
    this.kills++;
    this.hud.setHint("");
    this.sync();
    await this.table.enemyDeathAnim();
    if (session !== this.session) return;
    await sleep(650);
    if (session !== this.session) return;
    this.hud.banner(def.boss ? "ТИРАН ПОВЕРЖЕН" : "ВРАГ ПОВЕРЖЕН", def.flavor);
    this.audio.victory();
    await sleep(900);
    if (session !== this.session) return;
    if (def.boss) {
      this.audio.intensity = 0.35;
      this.hud.showGameOver(
        true,
        "«…ибо из её страниц вылилось нечто огромное и голодное». Ты дочитал Короля Желчи до конца — и он закрылся сам.",
        [
          `Глубин пройдено: ${this.depthIndex + 1} из ${ENCOUNTERS.length}`,
          `Убито тварей Вермиса: ${this.kills}`,
          `Ходов сыграно: ${this.turnsPlayed}`,
          `Осталось HP: ${this.engine.player.hp} · Карт в колоде: ${this.runDeck.length}`,
        ],
        () => void this.restartRun(),
      );
      this.busy = false;
      return;
    }
    this.busy = false;
    const choices = rollRewards(this.rng, 3);
    this.hud.showReward(
      choices, HEAL_REWARD, MAXHP_REWARD,
      (chosen) => {
        this.runDeck.push(chosen.id);
        this.audio.reward();
        this.hud.log(`В колоду входит: «${chosen.name}».`, "good");
        void this.advanceDepth();
      },
      () => {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + HEAL_REWARD);
        this.audio.heal();
        this.hud.log(`Раны перевязаны: +${HEAL_REWARD} HP.`, "good");
        void this.advanceDepth();
      },
      () => {
        this.playerMaxHp += MAXHP_REWARD;
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + MAXHP_REWARD);
        this.audio.heal();
        this.hud.log(`Сердце расширено: макс. HP ${this.playerMaxHp}.`, "good");
        void this.advanceDepth();
      },
    );
  }

  private async advanceDepth(): Promise<void> {
    const session = this.session;
    await sleep(250);
    if (session !== this.session) return;
    await this.startDepth(this.depthIndex + 1, true);
  }

  private async onDefeat(): Promise<void> {
    if (!this.engine) return;
    const session = this.session;
    const def = this.engine.enemyDef;
    this.busy = true;
    this.inCombat = false;
    this.audio.intensity = 0.22;
    this.hud.setHint("");
    this.sync();
    await sleep(1100);
    if (session !== this.session) return;
    this.hud.showGameOver(
      false,
      `Читатель закрывает глаза на глубине ${DEPTHS[this.depthIndex].depth} — ${DEPTHS[this.depthIndex].place}. ${def.name} остался сторожить страницы.`,
      [
        `Достигнутая глубина: ${this.depthIndex + 1} из ${ENCOUNTERS.length} (${def.name})`,
        `Убито тварей: ${this.kills}`,
        `Ходов сыграно: ${this.turnsPlayed}`,
        `Карт в колоде было: ${this.runDeck.length}`,
      ],
      () => void this.restartRun(),
    );
    this.busy = false;
  }

  dispose(): void {
    this.disposed = true;
    this.session++;
    this.abort.abort();
    this.hud.dispose();
  }
}
