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
- **Files shipped**: zero audio. Illustration plates for enemies and the
  chamber ship as JPGs under `src/assets/` (AI-generated for this game);
  card plates prefer their own file in `src/assets/cards/<cardId>.jpg`
  and fall back to tinted bestiary crops, then to procedural motifs.

## Vermis sources & inspiration

- Hollow Press — *Vermis I: Lost Dungeons and Forbidden Woods* (Plastiboo):
  <https://hollow-press.net/products/vermis-i>
- Dicebreaker, "Vermis, a guidebook to a Dark Souls-like video game that
  doesn't exist" (2023): <https://www.dicebreaker.com/categories/roleplaying-game/news/vermis-book-dnd-inspiration-dark-souls-horror-fantasy>
- Visual references used during development (lime halftone praying figure,
  *Lost City Books* / King of Bile poster art, red sun-face, `bstrqst`
  pixel dungeon, skeleton knight vs. serpent) informed the palette — ink
  black, arterial red, acid lime, tomb teal — but no reference artwork is
  redistributed in this repository.

*«avoid looking up»*
