import type { CardDef, EnemyDef, EnemyMove } from "../game/types";
import type { CombatEngine } from "../game/combatEngine";
import { cardDef } from "../game/cards";
import { cardArtURL } from "../scene/textures";
import type { DepthInfo } from "../game/enemies";

/* ------------------------------------------------------------------ */
/*  LACURADA — DOM HUD in the Vermis guidebook typography: bone ink,   */
/*  acid lime, arterial red, blackletter display face, thorn frames.   */
/*  The DOM hand mirrors the 3D hand mesh-for-mesh.                    */
/* ------------------------------------------------------------------ */

export interface HudCallbacks {
  onCardClick: (uid: number) => void;
  onCardDblClick: (uid: number) => void;
  onCardHover: (uid: number | null) => void;
  onEndTurn: () => void;
  onEnemyClick: () => void;
  onMusicToggle: () => void;
  onHelp: () => void;
  onDeck: () => void;
  onRestart: () => void;
}

const TYPE_RU: Record<string, string> = { attack: "АТАКА", skill: "НАВЫК", power: "СИЛА" };
const RARITY_RU: Record<string, string> = { common: "обычная", uncommon: "необычная", rare: "редкая", curse: "проклятая" };

export function intentLabel(move: EnemyMove, strength: number): string {
  const parts: string[] = [];
  if (move.damage) parts.push(`${move.damage + strength}${(move.hits ?? 1) > 1 ? "×" + move.hits : ""} ур.`);
  if (move.block) parts.push(`блок ${move.block}`);
  if (move.strength) parts.push(`сила +${move.strength}`);
  if (move.weak) parts.push(`слабость ${move.weak}`);
  if (move.vulnerable) parts.push(`уязвимость ${move.vulnerable}`);
  if (move.rot) parts.push(`гниение ${move.rot}`);
  if (move.heal) parts.push(`лечит ${move.heal}`);
  return parts.join(" · ") || move.name;
}

function statusChips(s: { vulnerable: number; weak: number; rot: number; strength: number }): string {
  const chips: string[] = [];
  if (s.vulnerable > 0) chips.push(`<span class="chip bad" title="Уязвимость: +50% входящего урона">УЯЗВ ${s.vulnerable}</span>`);
  if (s.weak > 0) chips.push(`<span class="chip bad" title="Слабость: −25% наносимого урона">СЛАБ ${s.weak}</span>`);
  if (s.rot > 0) chips.push(`<span class="chip rot" title="Гниение: урон в начале своего хода, затем −1">ГНИТ ${s.rot}</span>`);
  if (s.strength > 0) chips.push(`<span class="chip buff" title="Сила: +урона к каждому удару">СИЛА +${s.strength}</span>`);
  return chips.join("");
}

export function cardHTML(def: CardDef, opts?: { uid?: number; selected?: boolean; playable?: boolean; big?: boolean }): string {
  const cls = [
    "hcard", "rarity-" + def.rarity, opts?.big ? "big" : "",
    opts?.selected ? "selected" : "", opts?.playable === false ? "unplayable" : "",
  ].join(" ");
  const uidAttr = opts?.uid !== undefined ? ` data-uid="${opts.uid}"` : "";
  return `
  <div class="${cls}"${uidAttr} style="--accent:${def.accent}" title="${def.name}">
    <div class="cost">${def.cost}</div>
    <img class="hart" src="${cardArtURL(def)}" alt="" draggable="false" />
    <div class="ctype">${TYPE_RU[def.type]} · ${RARITY_RU[def.rarity]}${def.exhaust ? " · исчерпывается" : ""}</div>
    <div class="cname">${def.name}</div>
    <div class="ctext">${def.text}</div>
    ${def.flavor ? `<div class="cflavor">«${def.flavor}»</div>` : ""}
  </div>`;
}

export class Hud {
  private root: HTMLElement;
  private overlays: HTMLElement;
  private tooltip: HTMLElement;
  private floaters: HTMLElement;
  private cb: HudCallbacks;
  private handSignature = "";
  private logEl: HTMLElement;
  private muted = false;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    this.root = document.getElementById("hud")!;
    this.overlays = document.getElementById("overlays")!;
    this.tooltip = document.getElementById("tooltip")!;
    this.floaters = document.getElementById("floaters")!;
    this.root.innerHTML = `
      <div id="topbar">
        <section id="playerPanel" class="panel">
          <div class="pname">✦ ЧИТАТЕЛЬ <span class="psub">THE READER</span></div>
          <div class="barWrap"><div id="phpBar" class="barFill hp"></div><span id="phpText" class="barText"></span></div>
          <div class="panelRow">
            <span id="pBlock" class="blockBadge hidden">⛉ 0</span>
            <span id="embers" class="embers"></span>
            <span id="pStatus"></span>
          </div>
          <div id="pPowers" class="powers"></div>
        </section>
        <section id="enemyPanel" class="panel enemy">
          <div id="depthLine" class="depthLine"></div>
          <div id="enemyName" class="ename"></div>
          <div class="barWrap"><div id="ehpBar" class="barFill ehp"></div><span id="ehpText" class="barText"></span></div>
          <div class="panelRow">
            <span id="eBlock" class="blockBadge hidden">⛉ 0</span>
            <span id="intent" class="intent"></span>
          </div>
          <div id="eStatus"></div>
        </section>
        <nav id="sysButtons">
          <button id="btnDeck" class="sysBtn wideBtn" title="Колода (просмотр)">КОЛОДА · <span id="deckCount">0</span></button>
          <button id="btnMusic" class="sysBtn" title="Dungeon synth вкл/выкл (M)">♪</button>
          <button id="btnHelp" class="sysBtn" title="Справка">?</button>
          <button id="btnRestart" class="sysBtn danger" title="Начать спуск заново">↺</button>
        </nav>
      </div>
      <div id="banner" class="hidden"><div id="bannerMain"></div><div id="bannerSub"></div></div>
      <aside id="logPanel">
        <div class="logTitle">✦ ХРОНИКА СПУСКА</div>
        <div id="log"></div>
      </aside>
      <div id="handWrap">
        <div id="hint"></div>
        <div id="hand"></div>
      </div>
      <button id="endTurn">КОНЕЦ ХОДА<span>или клавиша E</span></button>
      <div id="pilesInfo"></div>
    `;
    this.logEl = document.getElementById("log")!;
    this.bind();
  }

  private bind(): void {
    const hand = document.getElementById("hand")!;
    hand.addEventListener("click", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-uid]");
      if (el) this.cb.onCardClick(Number(el.dataset.uid));
    });
    hand.addEventListener("dblclick", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-uid]");
      if (el) this.cb.onCardDblClick(Number(el.dataset.uid));
    });
    hand.addEventListener("mouseover", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-uid]");
      this.cb.onCardHover(el ? Number(el.dataset.uid) : null);
    });
    hand.addEventListener("mouseleave", () => this.cb.onCardHover(null));
    document.getElementById("endTurn")!.addEventListener("click", () => this.cb.onEndTurn());
    document.getElementById("enemyPanel")!.addEventListener("click", () => this.cb.onEnemyClick());
    document.getElementById("btnMusic")!.addEventListener("click", () => this.cb.onMusicToggle());
    document.getElementById("btnHelp")!.addEventListener("click", () => this.cb.onHelp());
    document.getElementById("btnDeck")!.addEventListener("click", () => this.cb.onDeck());
    document.getElementById("btnRestart")!.addEventListener("click", () => this.cb.onRestart());
  }

  setMusicMuted(m: boolean): void {
    this.muted = m;
    const btn = document.getElementById("btnMusic")!;
    btn.textContent = m ? "✕♪" : "♪";
    btn.classList.toggle("off", m);
  }

  isMuted(): boolean { return this.muted; }

  /* ---------------- sync from engine ---------------- */

  sync(engine: CombatEngine, info: {
    depth: DepthInfo;
    selectedUid: number | null;
    busy: boolean;
    drawCount: number;
    discardCount: number;
    exhaustCount: number;
    deckTotal: number;
    targeting: boolean;
  }): void {
    const p = engine.player;
    const e = engine.enemy;
    const eDef = engine.enemyDef;

    document.getElementById("depthLine")!.textContent =
      `ГЛУБИНА ${info.depth.depth} · ${info.depth.placeEn}`;
    document.getElementById("enemyName")!.innerHTML =
      `${eDef.name} <span class="esub">${eDef.title}${eDef.boss ? " · ☠ БОСС" : eDef.elite ? " · ✦ ЭЛИТА" : ""}</span>`;

    const phpPct = Math.max(0, (p.hp / p.maxHp) * 100);
    const ehpPct = Math.max(0, (e.hp / e.maxHp) * 100);
    const phpBar = document.getElementById("phpBar")!;
    phpBar.style.width = phpPct + "%";
    document.getElementById("phpText")!.textContent = `${Math.max(0, p.hp)} / ${p.maxHp} HP`;
    const ehpBar = document.getElementById("ehpBar")!;
    ehpBar.style.width = ehpPct + "%";
    document.getElementById("ehpText")!.textContent = `${Math.max(0, e.hp)} / ${e.maxHp} HP`;

    const pBlock = document.getElementById("pBlock")!;
    pBlock.classList.toggle("hidden", p.block <= 0);
    pBlock.textContent = `⛉ ${p.block}`;
    const eBlock = document.getElementById("eBlock")!;
    eBlock.classList.toggle("hidden", e.block <= 0);
    eBlock.textContent = `⛉ ${e.block}`;

    // ember pips
    const spent = p.maxEnergy - p.energy;
    let embers = "";
    for (let i = 0; i < p.maxEnergy; i++) embers += `<span class="ember ${i < spent ? "spent" : ""}">◆</span>`;
    document.getElementById("embers")!.innerHTML = embers;

    const powers: string[] = [];
    if (p.flameGuard > 0) powers.push(`<span class="chip power" title="Стража пламени">СТРАЖА ${p.flameGuard}</span>`);
    if (p.drawBonus > 0) powers.push(`<span class="chip power" title="Читатель Глубин">+${p.drawBonus} КАРТЫ/ХОД</span>`);
    if (p.emberBonus > 0) powers.push(`<span class="chip power" title="Читатель Глубин">+${p.emberBonus} УГЛЯ/ХОД</span>`);
    document.getElementById("pPowers")!.innerHTML = powers.join("");
    document.getElementById("pStatus")!.innerHTML = statusChips(p.status);
    document.getElementById("eStatus")!.innerHTML = statusChips(e.status);

    const intentEl = document.getElementById("intent")!;
    if (engine.phase === "won" || engine.phase === "lost") {
      intentEl.textContent = engine.phase === "won" ? "— повержен —" : "—";
    } else {
      intentEl.innerHTML = `<span class="intentTag">НАМЕРЕНИЕ</span> ${eDef.moves.find((m) => m.id === e.intent.id)?.name ?? e.intent.name}: <b>${intentLabel(e.intent, e.status.strength)}</b>`;
    }
    document.getElementById("enemyPanel")!.classList.toggle("targeting", info.targeting && !info.busy);

    document.getElementById("deckCount")!.textContent = String(info.deckTotal);
    document.getElementById("pilesInfo")!.textContent =
      `колода ${info.drawCount} · сброс ${info.discardCount} · исчерпано ${info.exhaustCount}`;
    const endBtn = document.getElementById("endTurn") as HTMLButtonElement;
    endBtn.disabled = info.busy || engine.phase !== "player";
    endBtn.classList.toggle("enemyTurn", engine.phase === "enemy");

    // hand (rebuilt only when its signature changes)
    const handCards = engine.hand.map((c) => {
      const def = cardDef(c.defId);
      return { uid: c.uid, def, playable: def.cost <= p.energy && engine.phase === "player", selected: c.uid === info.selectedUid };
    });
    const sig = handCards.map((c) => `${c.uid}:${c.playable ? 1 : 0}:${c.selected ? 1 : 0}`).join("|");
    if (sig !== this.handSignature) {
      this.handSignature = sig;
      const hand = document.getElementById("hand")!;
      hand.innerHTML = handCards.map((c) => cardHTML(c.def, { uid: c.uid, playable: c.playable, selected: c.selected })).join("");
    }
    document.getElementById("hand")?.classList.toggle("busy", info.busy);
  }

  setHint(text: string): void {
    document.getElementById("hint")!.textContent = text;
  }

  /* ---------------- log / banner / floaters / tooltip ---------------- */

  log(message: string, kind: "bad" | "good" | "rot" | "sys" | "" = ""): void {
    const div = document.createElement("div");
    div.className = "logLine " + kind;
    div.textContent = message;
    this.logEl.appendChild(div);
    while (this.logEl.children.length > 80) this.logEl.firstChild?.remove();
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  clearLog(): void {
    this.logEl.innerHTML = "";
    this.handSignature = "__never__";
  }

  banner(main: string, sub = "", kind: "" | "enemy" | "boss" = ""): void {
    const b = document.getElementById("banner")!;
    document.getElementById("bannerMain")!.textContent = main;
    document.getElementById("bannerSub")!.textContent = sub;
    b.className = "show " + kind;
    void b.offsetWidth; // restart CSS animation
    window.setTimeout(() => { if (b.className.startsWith("show")) b.className = "hidden"; }, 1900);
  }

  floatText(x: number, y: number, text: string, kind: "dmg" | "blocked" | "heal" | "rot" | "info" | "block" = "dmg"): void {
    const div = document.createElement("div");
    div.className = "floater " + kind;
    div.textContent = text;
    div.style.left = x + "px";
    div.style.top = y + "px";
    this.floaters.appendChild(div);
    window.setTimeout(() => div.remove(), 1450);
  }

  hurtFlash(): void {
    document.body.classList.remove("hurt");
    void document.body.offsetWidth;
    document.body.classList.add("hurt");
  }

  showTooltip(def: CardDef, x: number, y: number): void {
    this.tooltip.innerHTML = `
      <div class="ttName" style="color:${def.accent}">${def.name}</div>
      <div class="ttMeta">${TYPE_RU[def.type]} · ${RARITY_RU[def.rarity]} · цена ${def.cost} ◆</div>
      <div class="ttText">${def.text}</div>
      ${def.flavor ? `<div class="ttFlavor">«${def.flavor}»</div>` : ""}`;
    this.tooltip.classList.remove("hidden");
    const w = 260;
    this.tooltip.style.left = Math.min(window.innerWidth - w - 12, Math.max(8, x + 18)) + "px";
    this.tooltip.style.top = Math.max(8, Math.min(window.innerHeight - 190, y - 30)) + "px";
  }

  hideTooltip(): void { this.tooltip.classList.add("hidden"); }

  /* ---------------- overlays ---------------- */

  hideOverlays(): void { this.overlays.innerHTML = ""; }

  showTitle(onDescend: () => void): void {
    this.overlays.innerHTML = `
    <div class="overlay titleScreen">
      <div class="titleInner">
        <div class="titleQuote">«avoid looking up» — Vermis I, Lost Dungeons and Forbidden Woods</div>
        <h1 class="gameTitle">LACURADA</h1>
        <div class="titleSub">✦ ОФИЦИАЛЬНОЕ РУКОВОДСТВО ПО НЕСУЩЕСТВУЮЩЕЙ ИГРЕ ✦</div>
        <p class="titleLore">
          Глубина за глубиной спускается Читатель к трону <b>Короля Желчи</b> —
          тому самому, что страшился её, «ибо из её страниц вылилось нечто огромное и голодное».
          Восемь глубин Вермиса. Одна колода костей и пепла. Dungeon synth звучит из самого камня.
        </p>
        <div class="titleHints">
          <span><b>1–5</b> выбрать карту</span>
          <span><b>клик по врагу</b> — ударить</span>
          <span><b>двойной клик</b> по карте — сразу в врага</span>
          <span><b>E</b> — конец хода</span>
          <span><b>M</b> — музыка</span>
          <span>тяни мышь — осмотреться</span>
        </div>
        <button id="btnDescend" class="bigBtn">СПУСТИТЬСЯ ↓</button>
        <div class="titleFoot">Babylon.js 9 · процедурная графика и dungeon synth без единого файла · звук включится при спуске</div>
      </div>
    </div>`;
    document.getElementById("btnDescend")!.addEventListener("click", () => {
      this.hideOverlays();
      onDescend();
    });
  }

  showInterlude(depth: DepthInfo, enemy: EnemyDef, onContinue: () => void): void {
    this.overlays.innerHTML = `
    <div class="overlay interlude">
      <div class="panelCard loreCard">
        <div class="loreDepth">ГЛУБИНА ${depth.depth} · ${depth.placeEn}</div>
        <h2>${depth.place}</h2>
        <p class="loreWhisper">${depth.whisper}</p>
        <div class="loreEnemy">
          <div class="loreEnemyName">${enemy.name} <span>${enemy.title}</span></div>
          <p>${enemy.intro}</p>
          <p class="loreFlavor">«${enemy.flavor}»</p>
        </div>
        <button id="btnContinue" class="bigBtn">${enemy.boss ? "ВСТУПИТЬ В ПОСЛЕДНЮЮ БИТВУ ☠" : enemy.elite ? "ПРИНЯТЬ ВЫЗОВ ✦" : "ИДТИ ДАЛЬШЕ ↓"}</button>
      </div>
    </div>`;
    document.getElementById("btnContinue")!.addEventListener("click", () => {
      this.hideOverlays();
      onContinue();
    });
  }

  showReward(choices: CardDef[], healAmount: number, maxHpBonus: number,
    onCard: (def: CardDef) => void, onHeal: () => void, onMaxHp: () => void): void {
    this.overlays.innerHTML = `
    <div class="overlay reward">
      <div class="rewardInner">
        <div class="rewardTitle">✦ ВРАГ ПОВЕРЖЕН. ТЬМА ОТДАЁТ ДОБЫЧУ ✦</div>
        <div class="rewardSub">Выберите ОДНО. Остальное рассыплется в прах.</div>
        <div class="rewardCards">
          ${choices.map((c, i) => `<div class="rewardPick" data-i="${i}">${cardHTML(c, { big: true })}</div>`).join("")}
        </div>
        <div class="rewardAlts">
          <button id="rwHeal" class="altBtn">🕯 Перевязать раны <b>+${healAmount} HP</b></button>
          <button id="rwMaxHp" class="altBtn">✚ Расширить сердце <b>+${maxHpBonus} макс. HP</b></button>
        </div>
      </div>
    </div>`;
    this.overlays.querySelectorAll<HTMLElement>(".rewardPick").forEach((el) => {
      el.addEventListener("click", () => { this.hideOverlays(); onCard(choices[Number(el.dataset.i)]); });
    });
    document.getElementById("rwHeal")!.addEventListener("click", () => { this.hideOverlays(); onHeal(); });
    document.getElementById("rwMaxHp")!.addEventListener("click", () => { this.hideOverlays(); onMaxHp(); });
  }

  showGameOver(won: boolean, sub: string, stats: string[], onRestart: () => void): void {
    this.overlays.innerHTML = `
    <div class="overlay gameover ${won ? "won" : "lost"}">
      <div class="overInner">
        <div class="overGlyph">${won ? "✦" : "☠"}</div>
        <h2>${won ? "СТРАНИЦА ДОЧИТАНА" : "КНИГА ЗАХЛОПНУЛАСЬ"}</h2>
        <p class="overSub">${sub}</p>
        <div class="overStats">${stats.map((s) => `<div>${s}</div>`).join("")}</div>
        <button id="btnAgain" class="bigBtn">${won ? "СПУСТИТЬСЯ СНОВА ↺" : "ЕЩЁ РАЗ. ТЕМНОТА ПОДОЖДЁТ ↺"}</button>
      </div>
    </div>`;
    document.getElementById("btnAgain")!.addEventListener("click", () => {
      this.hideOverlays();
      onRestart();
    });
  }

  showHelp(onClose: () => void): void {
    this.overlays.innerHTML = `
    <div class="overlay help">
      <div class="panelCard helpCard">
        <h2>Как устроен спуск</h2>
        <div class="helpGrid">
          <div><b>◆ Уголь.</b> Каждый ход: 3 угля на карты. Атаки и навыки врага видны в его «намерении» сверху.</div>
          <div><b>⛉ Блок.</b> Поглощает урон в текущем ходу и сгорает на рассвете следующего.</div>
          <div><b>УЯЗВ.</b> Враг (или вы) получает +50% урона.</div>
          <div><b>СЛАБ.</b> −25% к наносимому урону.</div>
          <div><b>ГНИТ.</b> Урон в начале своего хода, затем −1. Лучший друг смолы и серпов.</div>
          <div><b>СИЛА.</b> +урона к каждому удару. Бьёт врагов больно, вас — ещё больнее.</div>
          <div><b>Стража пламени / Читатель.</b> Силы-стражи дают блок и карты каждый ход.</div>
          <div><b>Путь.</b> 8 глубин: от Сомнительного друга до самого Короля Желчи. После битвы — карта, лечение или +макс. HP.</div>
        </div>
        <div class="helpKeys"><b>1–5</b> выбрать карту · клик по врагу ударить · двойной клик по карте — сразу · <b>E</b> конец хода · <b>M</b> музыка · тяни мышь, чтобы осмотреть склеп</div>
        <button id="btnCloseHelp" class="bigBtn">ВЕРНУТЬСЯ ВО ТЬМУ</button>
      </div>
    </div>`;
    document.getElementById("btnCloseHelp")!.addEventListener("click", () => {
      this.hideOverlays();
      onClose();
    });
  }

  showDeck(defIds: string[], onClose: () => void): void {
    const counts = new Map<string, number>();
    for (const id of defIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    const rows = [...counts.entries()]
      .map(([id, n]) => {
        const def = cardDef(id);
        return `<div class="deckRow" style="--accent:${def.accent}"><span class="deckCost">${def.cost}</span><span class="deckName">${def.name}</span><span class="deckText">${def.text}</span><span class="deckN">×${n}</span></div>`;
      })
      .join("");
    this.overlays.innerHTML = `
    <div class="overlay help">
      <div class="panelCard helpCard">
        <h2>Колода Читателя · ${defIds.length} карт</h2>
        <div class="deckList">${rows}</div>
        <button id="btnCloseDeck" class="bigBtn">ЗАКРЫТЬ</button>
      </div>
    </div>`;
    document.getElementById("btnCloseDeck")!.addEventListener("click", () => {
      this.hideOverlays();
      onClose();
    });
  }
}
