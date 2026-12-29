import { ALL_CARDS, cardDef } from "./cards";
import { attackValue, maxHealth } from "./sigils";
import { emptyLanes, shuffle } from "./types";
import type { ActionResult, BoardFrame, BoardUnit, CardInstance, CombatPhase, DeckEntry, DrawPile, EnemyDef, GameEvent, GameEventType, Lanes, PlayPlan, Side, SigilId } from "./types";

export interface CombatSetup {
  deck: readonly DeckEntry[];
  enemy: EnemyDef;
  openingHand?: readonly string[];
}
export interface CombatSnapshot extends BoardFrame {
  enemyId: string;
  hand: CardInstance[];
  drawPile: CardInstance[];
  graveyard: CardInstance[];
  enemyDeck: string[];
  sideRemaining: number;
  phase: CombatPhase;
  turn: number;
  started: boolean;
  drawPending: boolean;
  famine: number;
  nextUid: number;
  overkillTeeth: number;
}
const instanceOf = ({ uid, defId, origin, deckIndex, attackBonus, healthBonus }: CardInstance): CardInstance => ({ uid, defId, origin, deckIndex, attackBonus, healthBonus });
const opposite = (side: Side): Side => side === "player" ? "enemy" : "player";
export const unitSigils = (unit: CardInstance): readonly SigilId[] => unit.defId === "starvation" && unit.attackBonus >= 4 ? ["repulsive", "airborne"] : cardDef(unit.defId).sigils;
export const unitHas = (unit: CardInstance, sigil: SigilId): boolean => unitSigils(unit).includes(sigil);

/** A deterministic Act I-style rules engine. Every public action is synchronous,
 * validates before mutation, and returns ordered, data-only presentation frames.
 * A reload never has to replay an animation to recover a completed rules action. */
export class CombatEngine implements CombatSnapshot {
  enemyId: string;
  enemyDef: EnemyDef;
  playerBoard: Lanes = emptyLanes();
  enemyBoard: Lanes = emptyLanes();
  queue: Lanes = emptyLanes();
  hand: CardInstance[] = [];
  drawPile: CardInstance[] = [];
  graveyard: CardInstance[] = [];
  enemyDeck: string[];
  bones = 0;
  scale = 0;
  sideRemaining = 10;
  phase: CombatPhase = "player";
  turn = 1;
  started = false;
  drawPending = false;
  famine = 0;
  nextUid = 1;
  overkillTeeth = 0;
  private rng: () => number;

  constructor(setup: CombatSetup, rng: () => number) {
    this.rng = rng; this.enemyDef = setup.enemy; this.enemyId = setup.enemy.id;
    this.drawPile = shuffle(setup.deck.map((entry, deckIndex) => ({ ...entry, uid: this.nextUid++, origin: "main" as const, deckIndex })), rng);
    if (setup.openingHand) {
      const opening: CardInstance[] = [];
      for (const id of setup.openingHand) {
        const index = this.drawPile.findIndex(card => card.defId === id);
        if (index >= 0) opening.push(this.drawPile.splice(index, 1)[0]);
      }
      this.drawPile.push(...opening.reverse());
    }
    // Fair Hand: at least one free / one-blood main card, if the deck has one.
    // Swap within the already shuffled deck: no invented card or extra RNG.
    const playable = (card: CardInstance) => { const def = cardDef(card.defId); return def.costType === "free" || def.costType === "blood" && def.cost === 1; };
    if (!this.drawPile.slice(-3).some(playable)) {
      const index = this.drawPile.findIndex(playable), last = this.drawPile.length - 1;
      if (index >= 0) [this.drawPile[index], this.drawPile[last]] = [this.drawPile[last], this.drawPile[index]];
    }
    this.enemyDeck = shuffle(setup.enemy.deck, rng);
    for (const { lane, defId } of setup.enemy.opening) {
      const index = this.enemyDeck.indexOf(defId);
      if (index >= 0) this.enemyDeck.splice(index, 1);
      this.queue[lane] = this.asUnit(this.create(defId, "enemy"));
    }
  }

  boardFrame(): BoardFrame {
    return structuredClone({ playerBoard: this.playerBoard, enemyBoard: this.enemyBoard, queue: this.queue, bones: this.bones, scale: this.scale });
  }
  snapshot(): CombatSnapshot {
    return structuredClone({ ...this.boardFrame(), enemyId: this.enemyId, hand: this.hand, drawPile: this.drawPile,
      graveyard: this.graveyard, enemyDeck: this.enemyDeck, sideRemaining: this.sideRemaining, phase: this.phase,
      turn: this.turn, started: this.started, drawPending: this.drawPending, famine: this.famine, nextUid: this.nextUid, overkillTeeth: this.overkillTeeth });
  }
  /** The caller validates the versioned save. Constructor-free: no shuffle, no draw, no RNG use. */
  static restore(snapshot: CombatSnapshot, enemy: EnemyDef, rng: () => number): CombatEngine {
    if (snapshot.enemyId !== enemy.id) throw new Error("Encounter and snapshot differ.");
    const engine = Object.create(CombatEngine.prototype) as CombatEngine;
    Object.assign(engine, structuredClone(snapshot), { enemyDef: enemy, rng });
    return engine;
  }
  private create(defId: string, origin: CardInstance["origin"], bonus?: DeckEntry): CardInstance {
    cardDef(defId);
    return { uid: this.nextUid++, defId, origin, deckIndex: null, attackBonus: bonus?.attackBonus ?? 0, healthBonus: bonus?.healthBonus ?? 0 };
  }
  private asUnit(card: CardInstance): BoardUnit { return { ...card, health: maxHealth(card, ALL_CARDS), direction: 1 }; }
  private isEnded(): boolean { return this.phase === "won" || this.phase === "lost"; }
  private board(side: Side): Lanes { return side === "player" ? this.playerBoard : this.enemyBoard; }
  private emit(events: GameEvent[], type: GameEventType, message: string, data: Omit<Partial<GameEvent>, "type" | "frame" | "message"> = {}): void {
    events.push({ type, message, ...data, frame: this.boardFrame() });
  }
  attackAt(side: Side, lane: number): number {
    const unit = this.board(side)[lane];
    return unit ? attackValue(unit, side, lane, this, ALL_CARDS) : 0;
  }

  startCombat(): GameEvent[] {
    if (this.started) return [];
    const events: GameEvent[] = [];
    this.started = true;
    for (let i = 0; i < 3; i++) { const card = this.drawPile.pop(); if (card) this.hand.push(card); }
    this.hand.push(this.create("ember", "side")); this.sideRemaining--;
    this.emit(events, "draw", "Три страницы из колоды. Один уголёк для жертвы.", { amount: this.hand.length });
    return events;
  }

  draw(pile: DrawPile): ActionResult {
    if (!this.started || this.phase !== "player" || !this.drawPending) return { ok: false, reason: "В этом ходу карта уже взята.", events: [] };
    if (pile !== "main" && pile !== "side") return { ok: false, reason: "Неизвестная стопка.", events: [] };
    if (pile === "main" ? !this.drawPile.length : !this.sideRemaining) return { ok: false, reason: "Эта стопка пуста. Выберите другую.", events: [] };
    const card = pile === "main" ? this.drawPile.pop()! : this.create("ember", "side");
    if (pile === "side") this.sideRemaining--;
    this.hand.push(card); this.drawPending = false;
    const events: GameEvent[] = [];
    this.emit(events, "draw", `В руку: «${cardDef(card.defId).name}».`, { uid: card.uid, defId: card.defId, amount: 1 });
    return { ok: true, events };
  }

  bloodValue(uids: readonly number[]): number {
    return this.playerBoard.reduce((sum, unit) => sum + (unit && uids.includes(unit.uid) ? unitHas(unit, "worthySacrifice") ? 3 : 1 : 0), 0);
  }
  /** Without a lane this asks whether ANY legal arrangement exists; it never
   * pays a speculative sacrifice or stores blood between summons. */
  canPlay(uid: number, lane?: number, sacrifices: readonly number[] = []): { ok: boolean; reason?: string } {
    if (!this.started || this.phase !== "player") return { ok: false, reason: "Сейчас не ваш ход." };
    if (this.drawPending) return { ok: false, reason: "Сначала возьмите одну карту из любой стопки справа." };
    const card = this.hand.find(card => card.uid === uid);
    if (!card) return { ok: false, reason: "Карты нет в руке." };
    if (lane === undefined) {
      if (this.legalPlays(uid).length) return { ok: true };
      const def = cardDef(card.defId);
      return { ok: false, reason: def.costType === "bones" && this.bones < def.cost ? `Нужно костей: ${def.cost}. У вас ${this.bones}.`
        : def.costType === "blood" && this.bloodValue(this.playerBoard.flatMap(unit => unit && cardDef(unit.defId).sacrificable ? [unit.uid] : [])) < def.cost ? `Нужно ${def.cost} крови. Сначала выставьте бесплатный уголёк.` : "Нет свободной линии для этого призыва." };
    }
    if (!Number.isInteger(lane) || lane < 0 || lane > 3) return { ok: false, reason: "За краем стола нет линии." };
    const def = cardDef(card.defId);
    if (new Set(sacrifices).size !== sacrifices.length) return { ok: false, reason: "Одно существо нельзя принести в жертву дважды за призыв." };
    const offerings = sacrifices.map(id => this.playerBoard.find(unit => unit?.uid === id));
    if (offerings.some(unit => !unit || !cardDef(unit.defId).sacrificable)) return { ok: false, reason: "Это не ваша доступная жертва." };
    if (def.costType !== "blood" && sacrifices.length) return { ok: false, reason: "Эта карта не требует жертв." };
    if (def.costType === "blood" && this.bloodValue(sacrifices) < def.cost) return { ok: false, reason: `Отметьте жертвы на ${def.cost} крови.` };
    if (def.costType === "bones" && this.bones < def.cost) return { ok: false, reason: `Нужно костей: ${def.cost}. У вас ${this.bones}.` };
    const current = this.playerBoard[lane];
    if (current && !(sacrifices.includes(current.uid) && !unitHas(current, "manyLives"))) return { ok: false, reason: "Эта линия занята. Неумирающая жертва не освобождает место." };
    return { ok: true };
  }
  legalPlays(uid: number): PlayPlan[] {
    if (!this.started || this.phase !== "player" || this.drawPending) return [];
    const card = this.hand.find(card => card.uid === uid);
    if (!card) return [];
    const def = cardDef(card.defId), candidates = this.playerBoard.filter((unit): unit is BoardUnit => !!unit && cardDef(unit.defId).sacrificable);
    const plans: PlayPlan[] = [];
    for (let mask = 0; mask < (def.costType === "blood" ? 1 << candidates.length : 1); mask++) {
      const sacrifices = candidates.filter((_, i) => mask & (1 << i)).map(unit => unit.uid);
      for (let lane = 0; lane < 4; lane++) if (this.canPlay(uid, lane, sacrifices).ok) plans.push({ lane, sacrifices });
    }
    return plans.sort((a, b) => a.sacrifices.length - b.sacrifices.length || a.lane - b.lane);
  }

  playCard(uid: number, lane: number, sacrifices: readonly number[] = []): ActionResult {
    const check = this.canPlay(uid, lane, sacrifices);
    if (!check.ok) return { ...check, events: [] };
    const events: GameEvent[] = [], card = this.hand.find(card => card.uid === uid)!, def = cardDef(card.defId);
    // The complete plan has passed validation. The payment and summon are atomic.
    for (const offering of sacrifices) {
      const source = this.playerBoard.findIndex(unit => unit?.uid === offering), unit = this.playerBoard[source]!;
      if (unitHas(unit, "manyLives")) this.emit(events, "sacrifice", `«${cardDef(unit.defId).name}» даёт кровь и остаётся на столе.`, { side: "player", lane: source, uid: unit.uid });
      else this.die("player", source, events, true);
    }
    if (def.costType === "bones") this.bones -= def.cost;
    this.hand.splice(this.hand.findIndex(card => card.uid === uid), 1);
    this.playerBoard[lane] = this.asUnit(card);
    this.emit(events, "summon", `Линия ${lane + 1}: «${def.name}».`, { side: "player", lane, uid, defId: def.id });
    this.guardian("player", lane, events);
    return { ok: true, events };
  }

  private die(side: Side, lane: number, events: GameEvent[], sacrifice = false): void {
    const board = this.board(side), unit = board[lane];
    if (!unit) return;
    board[lane] = null;
    this.graveyard.push(instanceOf(unit));
    if (side === "player") this.bones += unitHas(unit, "boneKing") ? 4 : 1;
    else this.bones += this.playerBoard.filter(unit => unit && unitHas(unit, "scavenger")).length;
    this.emit(events, sacrifice ? "sacrifice" : "death", `«${cardDef(unit.defId).name}» ${sacrifice ? "отдаёт жизнь за кровь" : "уходит в прах"}.${side === "player" ? ` +${unitHas(unit, "boneKing") ? 4 : 1} кость.` : ""}`, { side, lane, uid: unit.uid, defId: unit.defId });
    if (unitHas(unit, "unkillable")) {
      if (side === "player") this.hand.push(this.create(unit.defId, "generated", unit));
      else this.enemyDeck.unshift(unit.defId);
      this.emit(events, "return", `«${cardDef(unit.defId).name}» возвращается ${side === "player" ? "в руку" : "в резерв противника"}.`, { side, defId: unit.defId });
    }
  }
  private guardian(playedSide: Side, lane: number, events: GameEvent[]): void {
    const side = opposite(playedSide), board = this.board(side);
    if (board[lane]) return;
    const from = board.findIndex(unit => unit && unitHas(unit, "guardian"));
    if (from < 0) return;
    const unit = board[from]!; board[from] = null; board[lane] = unit;
    this.emit(events, "move", `Страж занимает линию ${lane + 1}.`, { side, lane: from, targetLane: lane, uid: unit.uid });
  }
  private directDamage(side: Side, amount: number, lane: number, events: GameEvent[]): void {
    this.scale += side === "player" ? amount : -amount;
    this.emit(events, "scale", `${side === "player" ? "Ваш удар" : "Удар противника"}: ${amount} на весы.`, { side, lane, amount, direct: true });
    if (this.scale >= 5) {
      this.phase = "won"; this.overkillTeeth = Math.max(0, this.scale - 5);
      this.emit(events, "won", `Весы склоняются к вам.${this.overkillTeeth ? ` Лишний урон: ${this.overkillTeeth} зубов.` : ""}`, { amount: this.overkillTeeth });
    } else if (this.scale <= -5) { this.phase = "lost"; this.emit(events, "lost", "Пять гирь перевесили вашу жизнь."); }
  }

  private strike(side: Side, lane: number, targetLane: number, events: GameEvent[]): boolean {
    const attacker = this.board(side)[lane];
    if (!attacker) return false;
    const damage = this.attackAt(side, lane);
    if (!damage) return false;
    const defendingSide = opposite(side), board = this.board(defendingSide);
    if (!board[targetLane]) {
      const from = board.findIndex(unit => unit && unitHas(unit, "burrower") && !unitHas(unit, "waterborne") && (!unitHas(attacker, "airborne") || unitHas(unit, "mightyLeap")));
      if (from >= 0) {
        board[targetLane] = board[from]; board[from] = null;
        this.emit(events, "move", `Землекоп перехватывает линию ${targetLane + 1}.`, { side: defendingSide, lane: from, targetLane, uid: board[targetLane]!.uid });
      }
    }
    const defender = board[targetLane];
    const bypass = !defender || unitHas(defender, "waterborne") || unitHas(attacker, "airborne") && !unitHas(defender, "mightyLeap");
    if (!bypass && unitHas(defender!, "repulsive")) {
      this.emit(events, "strike", "Отторжение останавливает удар.", { side, lane, targetLane, uid: attacker.uid, amount: 0 });
      return false;
    }
    this.emit(events, "strike", `«${cardDef(attacker.defId).name}»: ${damage} ${bypass ? "по весам" : `в линию ${targetLane + 1}`}.`, { side, lane, targetLane, uid: attacker.uid, amount: damage, direct: bypass });
    if (bypass) { this.directDamage(side, damage, targetLane, events); return true; }
    const victim = defender!, previousHealth = victim.health;
    victim.health -= damage;
    if (unitHas(attacker, "touchOfDeath") && !unitHas(victim, "madeOfStone")) victim.health = 0;
    const quills = unitHas(victim, "sharpQuills");
    // Capture the return hit before a death clears the defender's slot.
    if (victim.health <= 0) this.die(defendingSide, targetLane, events);
    if (side === "player" && damage > previousHealth && this.queue[targetLane]) {
      const queued = this.queue[targetLane]!, overkill = damage - previousHealth;
      queued.health -= overkill;
      if (unitHas(attacker, "touchOfDeath") && !unitHas(queued, "madeOfStone")) queued.health = 0;
      this.emit(events, "strike", `Избыточный урон ${overkill} достаёт очередь в той же линии.`, { side, lane, targetLane, amount: overkill, uid: attacker.uid });
      if (queued.health <= 0) {
        this.queue[targetLane] = null; this.graveyard.push(instanceOf(queued));
        this.bones += this.playerBoard.filter(unit => unit && unitHas(unit, "scavenger")).length;
        if (unitHas(queued, "unkillable")) this.enemyDeck.unshift(queued.defId);
        this.emit(events, "death", "Карта в очереди рассыпалась. Урон не переносится на весы.", { side: "enemy", lane: targetLane, uid: queued.uid });
      }
    }
    if (quills && this.board(side)[lane]?.uid === attacker.uid) {
      attacker.health--;
      if (unitHas(victim, "touchOfDeath") && !unitHas(attacker, "madeOfStone")) attacker.health = 0;
      this.emit(events, "strike", "Острые иглы: 1 ответный урон.", { side: defendingSide, lane: targetLane, targetLane: lane, uid: victim.uid, amount: 1 });
      if (attacker.health <= 0) this.die(side, lane, events);
    }
    return true;
  }
  private attackSide(side: Side, events: GameEvent[]): void {
    for (let lane = 0; lane < 4; lane++) {
      const unit = this.board(side)[lane];
      if (!unit) continue;
      const targets = unitHas(unit, "trifurcated") ? [lane - 1, lane, lane + 1] : unitHas(unit, "bifurcated") ? [lane - 1, lane + 1] : [lane];
      let attacked = false;
      for (const target of targets) {
        if (target < 0 || target > 3 || this.board(side)[lane]?.uid !== unit.uid) continue;
        attacked = this.strike(side, lane, target, events) || attacked;
        if (this.phase === "won" || this.phase === "lost") return;
      }
      if (attacked && unitHas(unit, "brittle") && this.board(side)[lane]?.uid === unit.uid) this.die(side, lane, events);
    }
  }
  private endPassives(side: Side, events: GameEvent[]): void {
    const board = this.board(side);
    const original = board.filter((unit): unit is BoardUnit => !!unit);
    for (const unit of original) {
      const lane = board.findIndex(entry => entry?.uid === unit.uid);
      if (lane < 0) continue;
      if (side === "player" && unitHas(unit, "boneDigger")) { this.bones++; this.emit(events, "bones", "Могильщик приносит 1 кость.", { side, lane, amount: 1 }); }
      if (!unitHas(unit, "sprinter")) continue;
      let target = lane + unit.direction;
      if (target < 0 || target > 3 || board[target]) { unit.direction = unit.direction === 1 ? -1 : 1; target = lane + unit.direction; }
      if (target < 0 || target > 3 || board[target]) continue;
      board[target] = unit; board[lane] = null;
      this.emit(events, "move", `Бегун переходит в линию ${target + 1}.`, { side, lane, targetLane: target, uid: unit.uid });
    }
  }
  private enqueue(events: GameEvent[]): void {
    const empty = shuffle([0, 1, 2, 3].filter(lane => !this.queue[lane]), this.rng);
    const count = this.enemyDef.doubleQueue && this.turn % 2 === 0 ? 2 : 1;
    for (const lane of empty.slice(0, count)) {
      const id = this.enemyDeck.shift(); if (!id) break;
      const unit = this.asUnit(this.create(id, "enemy")); this.queue[lane] = unit;
      this.emit(events, "queue", `В очереди: «${cardDef(id).name}», линия ${lane + 1}.`, { side: "enemy", lane, uid: unit.uid, defId: id });
    }
  }
  private starve(events: GameEvent[]): void {
    this.famine++;
    let lane = this.enemyBoard.findIndex(unit => !unit);
    if (lane < 0) lane = 0;
    if (this.enemyBoard[lane]) this.die("enemy", lane, events);
    const card = this.create("starvation", "enemy", { defId: "starvation", attackBonus: this.famine - 1, healthBonus: this.famine - 1 });
    this.enemyBoard[lane] = this.asUnit(card);
    this.emit(events, "starvation", `Стопки пусты. Голод ${this.famine} занимает линию ${lane + 1}.`, { side: "enemy", lane, uid: card.uid, defId: "starvation", amount: this.famine });
    if (this.famine >= 9) this.directDamage("enemy", 1, lane, events);
  }

  /** Bell: own lanes attack left-to-right; enemy queue advances, enemy lanes
   * attack, a new queue becomes visible, then exactly one draw is required.
   * Hands persist. Graves NEVER shuffle back into either draw pile. */
  endPlayerTurn(): GameEvent[] {
    if (!this.started || this.phase !== "player" || this.drawPending) return [];
    const events: GameEvent[] = [];
    this.phase = "enemy";
    this.attackSide("player", events);
    if (this.isEnded()) return events;
    this.endPassives("player", events);
    for (let lane = 0; lane < 4; lane++) if (!this.enemyBoard[lane] && this.queue[lane]) {
      const unit = this.queue[lane]!; this.queue[lane] = null; this.enemyBoard[lane] = unit;
      this.emit(events, "summon", `Из очереди выходит «${cardDef(unit.defId).name}».`, { side: "enemy", lane, uid: unit.uid, defId: unit.defId });
      this.guardian("enemy", lane, events);
    }
    this.attackSide("enemy", events);
    if (this.isEnded()) return events;
    this.endPassives("enemy", events);
    this.enqueue(events);
    this.turn++; this.phase = "player"; this.drawPending = true;
    if (!this.drawPile.length && !this.sideRemaining) { this.drawPending = false; this.starve(events); }
    this.emit(events, "turnStart", `Ход ${this.turn}.${this.drawPending ? " Возьмите одну карту из колоды или уголёк." : ""}`, { amount: this.turn });
    return events;
  }
}
