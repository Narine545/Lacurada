import { cardDef } from "./cards";
import type {
  CardInstance, CombatPhase, EnemyDef, EnemyMove, EnemyState,
  GameEvent, PlayerState, StatusState,
} from "./types";
import { shuffle } from "./types";

/* ------------------------------------------------------------------ */
/*  LACURADA — pure combat engine. No DOM, no Babylon: fully testable */
/*  and deterministic for a given seed. Mutates state, returns events */
/*  which the presentation layer animates in order.                   */
/* ------------------------------------------------------------------ */

const newStatus = (): StatusState => ({ vulnerable: 0, weak: 0, rot: 0, strength: 0 });

export interface CombatSetup {
  playerMaxHp: number;
  /** starting HP when carrying damage between depths (defaults to max) */
  playerHp?: number;
  deckDefIds: string[];
  enemy: EnemyDef;
  /** Optional authored tutorial draw, taken from this deck without creating cards. */
  openingHand?: readonly string[];
  openingMoveId?: string;
}

/** A data-only, versioned by the run envelope, stable boundary snapshot. */
export interface CombatSnapshot {
  player: PlayerState;
  enemy: Omit<EnemyState, "intent"> & { intentId: string };
  hand: CardInstance[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  phase: CombatPhase;
  turn: number;
}

export class CombatEngine {
  player: PlayerState;
  enemy: EnemyState;
  enemyDef: EnemyDef;
  hand: CardInstance[] = [];
  drawPile: CardInstance[] = [];
  discardPile: CardInstance[] = [];
  exhaustPile: CardInstance[] = [];
  phase: CombatPhase = "player";
  turn = 1;
  private rng: () => number;

  constructor(setup: CombatSetup, rng: () => number) {
    this.rng = rng;
    this.enemyDef = setup.enemy;
    this.player = {
      hp: setup.playerHp ?? setup.playerMaxHp, maxHp: setup.playerMaxHp,
      block: 0, energy: 3, maxEnergy: 3,
      status: newStatus(), flameGuard: 0, drawBonus: 0, emberBonus: 0,
    };
    this.enemy = {
      defId: setup.enemy.id,
      hp: setup.enemy.hp, maxHp: setup.enemy.hp,
      block: 0, status: newStatus(),
      intent: setup.enemy.moves[0],
      lastMoveId: null, phase: 1,
    };
    // UIDs are encounter-local. The same seed/deck gives the same whole snapshot.
    this.drawPile = shuffle(setup.deckDefIds.map((defId, index) => ({ uid: index + 1, defId })), rng);
    if (setup.openingHand) {
      const opening: CardInstance[] = [];
      for (const id of setup.openingHand) {
        const index = this.drawPile.findIndex((card) => card.defId === id);
        if (index >= 0) opening.push(this.drawPile.splice(index, 1)[0]);
      }
      this.drawPile.push(...opening.reverse());
    }
    const rolledMove = this.rollMove();
    this.enemy.intent = setup.enemy.moves.find((move) => move.id === setup.openingMoveId) ?? rolledMove;
  }

  snapshot(): CombatSnapshot {
    const { intent, ...enemy } = this.enemy;
    return structuredClone({ player: this.player, enemy: { ...enemy, intentId: intent.id },
      hand: this.hand, drawPile: this.drawPile, discardPile: this.discardPile, exhaustPile: this.exhaustPile,
      phase: this.phase, turn: this.turn });
  }

  /** The validated snapshot already contains the shuffled deck and current
   * intent. Do NOT run the constructor or consume random numbers on restore. */
  static restore(snapshot: CombatSnapshot, enemyDef: EnemyDef, rng: () => number): CombatEngine {
    const state = structuredClone(snapshot);
    const engine = Object.create(CombatEngine.prototype) as CombatEngine;
    engine.rng = rng; engine.enemyDef = enemyDef; engine.player = state.player;
    const { intentId, ...enemy } = state.enemy;
    const intent = enemyDef.moves.find(move => move.id === intentId);
    if (!intent) throw new Error("The saved intent is not in this bestiary entry.");
    engine.enemy = { ...enemy, intent };
    engine.hand = state.hand; engine.drawPile = state.drawPile;
    engine.discardPile = state.discardPile; engine.exhaustPile = state.exhaustPile;
    engine.phase = state.phase; engine.turn = state.turn;
    return engine;
  }

  /* ---------------- helpers ---------------- */

  private debuffCount(s: StatusState): number {
    return (s.vulnerable > 0 ? 1 : 0) + (s.weak > 0 ? 1 : 0) + (s.rot > 0 ? 1 : 0);
  }

  /** damage a hit deals after weakness/vulnerability, before block */
  private scaledDamage(base: number, attackerWeak: number, defenderVuln: number): number {
    let d = Math.max(0, Math.floor(base));
    if (attackerWeak > 0) d = Math.max(1, Math.floor(d * 0.75));
    if (defenderVuln > 0) d = Math.floor(d * 1.5);
    return d;
  }

  private rollMove(): EnemyMove {
    const phase = this.enemyPhase();
    let pool = this.enemyDef.moves.filter((m) => !m.phase || m.phase === phase);
    if (pool.length === 0) pool = this.enemyDef.moves;
    const fresh = pool.filter((m) => m.id !== this.enemy.lastMoveId);
    if (fresh.length > 0) pool = fresh;
    const total = pool.reduce((s, m) => s + m.weight, 0);
    let r = this.rng() * total;
    for (const m of pool) {
      r -= m.weight;
      if (r <= 0) return m;
    }
    return pool[pool.length - 1];
  }

  enemyPhase(): number {
    if (!this.enemyDef.boss) return 1;
    const frac = this.enemy.hp / this.enemy.maxHp;
    if (frac <= 0.34) return 3;
    if (frac <= 0.67) return 2;
    return 1;
  }

  private drawCards(count: number, events: GameEvent[]): void {
    const drawn: number[] = [];
    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = shuffle(this.discardPile, this.rng);
        this.discardPile = [];
        events.push({ type: "reshuffle", message: "Стопка перетасована. Прошлое возвращается." });
      }
      const card = this.drawPile.pop()!;
      this.hand.push(card);
      drawn.push(card.uid);
    }
    if (drawn.length) events.push({ type: "draw", amount: drawn.length, message: `Взято карт: ${drawn.length}` });
  }

  /* ---------------- lifecycle ---------------- */

  startCombat(): GameEvent[] {
    const events: GameEvent[] = [];
    this.beginPlayerTurn(events, true);
    return events;
  }

  private beginPlayerTurn(events: GameEvent[], first = false): void {
    if (!first) {
      // debuffs on the enemy tick down at the player's dawn
      this.enemy.status.vulnerable = Math.max(0, this.enemy.status.vulnerable - 1);
      this.enemy.status.weak = Math.max(0, this.enemy.status.weak - 1);
      this.player.block = 0;
      // rot ticks on the player
      if (this.player.status.rot > 0) {
        const amt = this.player.status.rot;
        this.player.hp -= amt;
        this.player.status.rot = Math.max(0, this.player.status.rot - 1);
        events.push({ type: "rotTickPlayer", amount: amt, message: `Гниение сжигает вас на ${amt} HP.` });
        if (this.player.hp <= 0) { this.phase = "lost"; events.push({ type: "playerDied", message: "Читатель закрывает глаза. Навсегда." }); return; }
      }
    }
    this.player.maxEnergy = 3 + this.player.emberBonus;
    this.player.energy = this.player.maxEnergy;
    if (this.player.flameGuard > 0) {
      this.player.block += this.player.flameGuard;
      events.push({ type: "blockPlayer", amount: this.player.flameGuard, message: `Стража пламени: +${this.player.flameGuard} блока.` });
    }
    events.push({ type: "turnStart", amount: this.turn, message: first ? undefined : `— Ход ${this.turn} —` });
    this.drawCards(5 + this.player.drawBonus, events);
  }

  /** Player ends turn: discard hand, enemy acts, new player turn begins. */
  endPlayerTurn(): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.phase !== "player") return events;
    this.phase = "enemy";
    const discarded = this.hand.splice(0);
    this.discardPile.push(...discarded);
    events.push({ type: "discardHand", amount: discarded.length, message: "Рука опускается в прах." });

    // enemy dawn: its block drops, its rot ticks
    this.enemy.block = 0;
    this.player.status.vulnerable = Math.max(0, this.player.status.vulnerable - 1);
    this.player.status.weak = Math.max(0, this.player.status.weak - 1);
    if (this.enemy.status.rot > 0) {
      const amt = this.enemy.status.rot;
      this.enemy.hp -= amt;
      this.enemy.status.rot = Math.max(0, this.enemy.status.rot - 1);
      events.push({ type: "rotTickEnemy", amount: amt, message: `${this.enemyDef.name} гниёт изнутри на ${amt} HP.` });
      if (this.enemy.hp <= 0) {
        this.phase = "won";
        events.push({ type: "enemyDied", message: `${this.enemyDef.name} рассыпается в прах.` });
        return events;
      }
    }

    const move = this.enemy.intent;
    this.enemy.lastMoveId = move.id;
    events.push({ type: "enemyMove", defId: move.id, message: move.line ?? `${this.enemyDef.name}: ${move.name}.` });
    this.applyEnemyMove(move, events);
    if (this.player.hp <= 0) {
      this.phase = "lost";
      events.push({ type: "playerDied", message: "Читатель закрывает глаза. Навсегда." });
      return events;
    }
    if (this.enemy.hp <= 0) {
      this.phase = "won";
      events.push({ type: "enemyDied", message: `${this.enemyDef.name} рассыпается в прах.` });
      return events;
    }

    this.enemy.phase = this.enemyPhase();
    this.enemy.intent = this.rollMove();
    this.turn++;
    this.phase = "player";
    this.beginPlayerTurn(events);
    return events;
  }

  private applyEnemyMove(move: EnemyMove, events: GameEvent[]): void {
    if (move.block) {
      this.enemy.block += move.block;
      events.push({ type: "blockEnemy", amount: move.block, message: `${this.enemyDef.name} получает блок ${move.block}.` });
    }
    if (move.strength) {
      this.enemy.status.strength += move.strength;
      events.push({ type: "statusEnemy", status: "strength", amount: move.strength, message: `${this.enemyDef.name}: сила +${move.strength}.` });
    }
    if (move.heal) {
      const healed = Math.min(this.enemy.maxHp - this.enemy.hp, move.heal);
      this.enemy.hp += healed;
      events.push({ type: "healEnemy", amount: healed, message: `${this.enemyDef.name} восстанавливает ${healed} HP.` });
    }
    if (move.damage) {
      const hits = move.hits ?? 1;
      for (let i = 0; i < hits; i++) {
        const base = move.damage + this.enemy.status.strength;
        const dmg = this.scaledDamage(base, this.enemy.status.weak, this.player.status.vulnerable);
        const blocked = Math.min(this.player.block, dmg);
        this.player.block -= blocked;
        const actual = dmg - blocked;
        this.player.hp -= actual;
        events.push({
          type: "damagePlayer", amount: actual, blocked,
          message: `«${move.name}»: ${actual} HP${blocked ? ` (блок поглотил ${blocked})` : ""}.`,
        });
        if (this.player.hp <= 0) break;
      }
    }
    const applyToPlayer = (key: "weak" | "vulnerable" | "rot", val?: number, label?: string) => {
      if (!val) return;
      this.player.status[key] += val;
      events.push({ type: "statusPlayer", status: key, amount: val, message: `${label ?? key} ${val} на вас.` });
    };
    applyToPlayer("weak", move.weak, "Слабость");
    applyToPlayer("vulnerable", move.vulnerable, "Уязвимость");
    applyToPlayer("rot", move.rot, "Гниение");
  }

  /* ---------------- playing cards ---------------- */

  canPlay(uid: number): { ok: boolean; reason?: string } {
    if (this.phase !== "player") return { ok: false, reason: "Сейчас не ваш ход." };
    const card = this.hand.find((c) => c.uid === uid);
    if (!card) return { ok: false, reason: "Карты нет в руке." };
    const def = cardDef(card.defId);
    if (def.cost > this.player.energy) return { ok: false, reason: "Не хватает угля." };
    return { ok: true };
  }

  playCard(uid: number): { ok: boolean; reason?: string; events: GameEvent[] } {
    const events: GameEvent[] = [];
    const check = this.canPlay(uid);
    if (!check.ok) return { ok: false, reason: check.reason, events };
    const idx = this.hand.findIndex((c) => c.uid === uid);
    const card = this.hand.splice(idx, 1)[0];
    const def = cardDef(card.defId);
    this.player.energy -= def.cost;
    events.push({ type: "cardPlayed", uid, defId: def.id, message: `Карта: «${def.name}».` });

    // --- damage ---
    if (def.damage) {
      let base = def.damage + this.player.status.strength;
      if (def.bonusIfRot && this.enemy.status.rot > 0) base += def.bonusIfRot;
      if (def.perDebuffDamage) base += def.perDebuffDamage * this.debuffCount(this.enemy.status);
      const hits = def.hits ?? 1;
      for (let i = 0; i < hits; i++) {
        const dmg = this.scaledDamage(base, this.player.status.weak, this.enemy.status.vulnerable);
        const blocked = Math.min(this.enemy.block, dmg);
        this.enemy.block -= blocked;
        const actual = dmg - blocked;
        this.enemy.hp -= actual;
        events.push({
          type: "damageEnemy", amount: actual, blocked, uid: card.uid,
          message: `«${def.name}»: ${actual} урона${blocked ? ` (блок ${blocked})` : ""}.`,
        });
        if (def.healOnHit && actual > 0) {
          const healed = Math.min(this.player.maxHp - this.player.hp, def.healOnHit);
          this.player.hp += healed;
          events.push({ type: "healPlayer", amount: healed, message: `Страница поглощена: +${healed} HP.` });
        }
        if (this.enemy.hp <= 0) break;
      }
    }

    // --- debuffs on enemy ---
    const applyToEnemy = (key: "weak" | "vulnerable" | "rot", val?: number, label?: string) => {
      if (!val || this.enemy.hp <= 0) return;
      this.enemy.status[key] += val;
      events.push({ type: "statusEnemy", status: key, amount: val, message: `${this.enemyDef.name}: ${label} ${val}.` });
    };
    applyToEnemy("vulnerable", def.vulnerable, "Уязвимость");
    applyToEnemy("weak", def.weak, "Слабость");
    applyToEnemy("rot", def.rot, "Гниение");

    // --- self effects ---
    if (def.block) {
      this.player.block += def.block;
      events.push({ type: "blockPlayer", amount: def.block, message: `Блок +${def.block}.` });
    }
    if (def.heal) {
      const healed = Math.min(this.player.maxHp - this.player.hp, def.heal);
      this.player.hp += healed;
      events.push({ type: "healPlayer", amount: healed, message: `+${healed} HP.` });
    }
    if (def.selfDamage) {
      this.player.hp -= def.selfDamage;
      events.push({ type: "selfDamage", amount: def.selfDamage, message: `«${def.name}» забирает ${def.selfDamage} HP.` });
    }
    if (def.energy) {
      this.player.energy += def.energy;
      events.push({ type: "cardPlayed", amount: def.energy, message: `+${def.energy} угля.` });
    }
    if (def.strength) {
      this.player.status.strength += def.strength;
      events.push({ type: "powerGained", amount: def.strength, message: `Сила +${def.strength}.` });
    }
    if (def.flameGuard) {
      this.player.flameGuard += def.flameGuard;
      events.push({ type: "powerGained", amount: def.flameGuard, message: `Стража пламени ${this.player.flameGuard}.` });
    }
    if (def.drawBonus) {
      this.player.drawBonus += def.drawBonus;
      events.push({ type: "powerGained", message: "Читатель Глубин: +1 карта в руку." });
    }
    if (def.emberBonus) {
      this.player.emberBonus += def.emberBonus;
      events.push({ type: "powerGained", message: "+1 уголь каждый ход." });
    }

    if (def.draw && this.player.hp > 0) this.drawCards(def.draw, events);

    const killed = this.enemy.hp <= 0;
    if (def.killDraw && killed && this.phase !== "won") this.drawCards(1, events);

    // --- destination ---
    if (def.exhaust || def.type === "power") this.exhaustPile.push(card);
    else this.discardPile.push(card);

    if (killed) {
      this.phase = "won";
      events.push({ type: "enemyDied", message: `${this.enemyDef.name} рассыпается в прах.` });
    } else if (this.player.hp <= 0) {
      this.phase = "lost";
      events.push({ type: "playerDied", message: "Читатель закрывает глаза. Навсегда." });
    }
    return { ok: true, events };
  }
}
