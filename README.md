# LACURADA

A playable dark-fantasy card battler on **Babylon.js 9** (TypeScript, Vite),
built as a love letter to *Vermis* — Plastiboo's fictional Souls-like
dungeon crawler that exists only as a series of "official strategy guide"
art books (*Vermis I–III*, Hollow Press) — and to the lo-fi world of
**dungeon synth**.

You are the **Reader**. Descend through eight depths of Vermis — Greengrave,
the Silver Swamp, the Pestilient Mines, the Green Sun Ruins — and read the
**King of Bile** to his end: *"…for from her pages poured a thing most grand
and hungry."*

![stack](https://img.shields.io/badge/Babylon.js-9.40-black?style=flat-square)
![lang](https://img.shields.io/badge/TypeScript-5.9-black?style=flat-square)
![tests](https://img.shields.io/badge/tests-3%20passing-brightgreen?style=flat-square)

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build into dist/
npm test           # deterministic auto-play balance tests (vitest)
```

Sound (the generative dungeon synth) starts when you press **СПУСТИТЬСЯ ↓** —
browser autoplay rules require the gesture.

## How to play

A full roguelite run, start to victory/defeat without reloading:

- **8 encounters**: Dubious Friend → False Witch → Goblin Knight → Stench
  Champion → Ghost Mother → Lost Paladin (elite) → Hemlet's Beast (elite) →
  **The King of Bile** (3-phase boss).
- Each turn: draw 5, spend **◆ Ember** (3/turn) on cards, then end turn.
  Enemy intent is telegraphed on the HUD and on a floating sigil over the
  3D horror.
- Statuses: **Block ⛉**, **Vulnerable** (+50% damage taken), **Weak**
  (−25% dealt), **Rot** (damage-over-time, −1 each own turn), **Strength**
  (+damage per hit), plus permanent Powers (Flame Watch, Deep Reader).
- Between depths choose **one**: a card from 3 (24-card library: attacks,
  skills, powers; common/uncommon/rare), heal 16 HP, or +6 max HP.
- Controls: click a card (skills play instantly, attacks ask for a target —
  click the enemy, or double-click the card), keys **1–5**, **E** end turn,
  **M** music, drag to orbit the camera, hover for tooltips.

## Architecture

```
src/
  main.ts                  entry: Babylon engine + table + audio + game wiring
  game/
    types.ts               domain types, seeded RNG (mulberry32), shuffle
    cards.ts               24 card definitions + starter deck + reward rolls
    enemies.ts             bestiary + the 8 depths with Vermis lore text
    combatEngine.ts        PURE combat state machine (no DOM/Babylon):
                           events out, deterministic for a seed — unit tested
    LacuradaGame.ts        run orchestration (title → depths → rewards →
                           victory/defeat), bridges engine ↔ 3D ↔ HUD,
                           sequences every animation, session-guarded restarts
    combatEngine.test.ts   auto-play bot proves the run is winnable
  scene/
    TableScene.ts          the Babylon 9 ritual chamber: teal stone walls,
                           twin flickering torches, rune table, card meshes
                           (deck→hand→play→discard flights), particles,
                           picking, drag-orbit + parallax camera rig,
                           boss auto-framing, portrait-aspect compensation
    (assets/)              generated illustration plates: 8 bestiary
                           horrors (the King's eight red arms clutching
                           crowns, the Witch's hair and tongue, the
                           Hemlet's stone gaze…) black-keyed into cutout
                           sprites, animated by a single procedural
                           state machine (idle/attack/hit/death)
    textures.ts            procedural canvas art (halftone lime figure,
                           tomb stone, banners, rune table) PLUS the
                           preloaded illustration plates: card faces,
                           chamber backdrop, enemy cutouts
    tween.ts               promise-based micro tween engine
  audio/
    DungeonSynth.ts        generative dungeon synth via WebAudio (zero files):
                           Phrygian Dm–C–B♭–A descent, FM bell arpeggio,
                           detuned saw pads, sub pulse, tape hiss, generated
                           cave-impulse reverb; boss intensity raises tempo
                           and adds kick/hats. Plus full synth SFX.
  ui/
    Hud.ts                 DOM HUD in Vermis-guide typography: bars, ember
                           pips, intent, chronicle log, mirrored card hand,
                           reward/interlude/help/deck/game-over overlays
  style.css                blackletter + Cinzel + VT323, thorn frames, grain
                           vignette, hurt flash
```

Design notes worth knowing:

- **Hybrid hand**: cards exist as 3D meshes on the table *and* as DOM cards;
  they mirror each other (hover/select/play in one highlights the other).
  Attacks accept a click on the 3D sculpture, the HUD enemy panel, a
  double-click, or keys 1–5.
- **Event-sourced presentation**: the engine mutates state and returns an
  ordered `GameEvent[]`; the director animates them hit-by-hit (floating
  numbers, lunge, shake, rot ticks) before unlocking input.
- **Babylon 9 specifics**: physical light units (spot ≈110, points ≈16),
  `range` instead of `distance`, `Texture(url, scene)` argument order,
  shadows via `shadowGenerator.addShadowCaster` (no per-mesh `castShadow`),
  `receiveShadows` (plural), `Light.range`, `HemisphericLight.diffuse`.
- **Files shipped**: zero audio. 34 illustration plates ship as JPGs under
  `src/assets/` (AI-generated for this game): 8 enemies, the chamber
  backdrop, the card back, and all 24 cards. `textures.ts` still keeps a
  tinted-crop fallback as a safety net, but every card now loads its own
  plate from `src/assets/cards/<cardId>.jpg`.

## Theme & inspiration — Vermis

LACURADA is built as a love letter to **Vermis** — Hollow Press's faux
strategy guides (by Plastiboo) to a first-person dungeon crawler that
does not exist: *"the official guide to a game that doesn't exist."*
The whole run is framed that way — a guidebook page you are playing
inside. The opening narration is borrowed in spirit from the books:

> «Двое факелов мерцают на дальней стороне комнаты, в которой ты
> сидишь. Ноги затекли, но остальное медленно понимает тупую боль
> и сырой воздух каменной палаты.»

### The descent — eight depths

Each depth is named after a Vermis place, with an ambient "whisper"
foreshadowing its guardian:

| Depth | Place | Guardian |
|---|---|---|
| I | Greengrave — Могильник Гринграйв | Сомнительный друг (Dubious Friend) |
| II | Silver Swamp — Серебряное болото | Ложная ведьма (False Witch) |
| III | Pestilent Mines — Чумные рудники | Гоблин-рыцарь (Goblin Knight) |
| IV | Forbidden Woods — Забытые леса | Чемпион вони (Stench Champion) |
| V | Green Sun Ruins — Развалины Зелёного Солнца | Мать-призрак (Ghost Mother) |
| VI | The Bridge Knight — Мост павшего паладина | Потерянный паладин (elite) |
| VII | The Hemlet's Pit — Яма Гемлета | Зверь Гемлета (elite) |
| VIII | Lost City Books — Лост-Сити, трон Желчи | **Король Желчи (King of Bile, boss)** |

The boss keeps the poster line from the *Lost City Books* art:
*«И король Желчи, тот мерзкий тиран, боялся Читателя, ибо из её
страниц вылилось нечто огромное и голодное»* — the King fights in
three HP phases as the book-throne's hunger grows.

### Bestiary — taken from Vermis lore

- **Dubious Friend** — the dancing man-shape whose hug is a threat.
- **False Witch** — a severed head living on its own hair; the books'
  tip becomes a card (*«Отрежь язык ведьмы»*): *«Встретив голову
  ведьмы, помни: отрежь ей язык»*.
- **Goblin Knight** — remove the goblin-visage helm after victory and
  a human shows inside; goblins were once a civilization.
- **Stench Champion** — a corpse amalgam still trying to imitate the
  warrior it used to be.
- **Ghost Mother (With Newborn)**, **Lost Paladin** waiting forever
  on his bridge, **Hemlet's Beast** whose gaze petrifies skin —
  hence the whisper *«Не смотри ему в глаза»*.

### Mechanics as lore

- **Уголь (ember)** is the energy currency — you spend burning coal,
  not mana. **Rot** is Vermis rot: poison that ticks at dawn.
- **Flame Guard** (*«чтобы сохранить свет, надо охранять пламя»*)
  and **Deep Reader**: *«Книга дочитала читателя»* — the book finishes
  reading you, and you draw deeper because of it.
- Status names follow the guidebook voice: Уязвимость, Слабость,
  Сила; the chronicle narrates every blow like a lore entry.

### Art, palette, sound

- 34 plates in one style: grainy halftone photocopy, PS1-era
  guidebook illustration — ink black, arterial red, acid lime
  `#b7e64a`, bone white, tomb teal. The card back quotes the
  reference poster directly: praying figure in lime halftone, hands
  forming a triangle around a divine eye.
- Enemies are full-body plates on pure black, cut out with a
  luminance key + opacity mask and mounted on billboard sprites sheer
  of the arch; the chamber is a single painted backdrop plate.
- Sound is 100% generative WebAudio dungeon synth (Phrygian
  Dm–C–B♭–A, FM bells, cave reverb, tape hiss) — no audio files ship.

### Sources

- Hollow Press — *Vermis I: Lost Dungeons and Forbidden Woods* (Plastiboo):
  <https://hollow-press.net/products/vermis-i>
- Dicebreaker, "Vermis, a guidebook to a Dark Souls-like video game that
  doesn't exist" (2023): <https://www.dicebreaker.com/categories/roleplaying-game/news/vermis-book-dnd-inspiration-dark-souls-horror-fantasy>
- Visual references used during development (lime halftone praying figure,
  *Lost City Books* / King of Bile poster art, red sun-face, `bstrqst`
  pixel dungeon, skeleton knight vs. serpent) informed the palette and
  compositions, but no reference artwork is redistributed in this
  repository — every plate here was generated for this game.

*«avoid looking up»*
