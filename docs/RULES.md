# Four lanes: the aunt visit and shared combat rules

The shared combat rules are unchanged; the default visit envelope is
**`aunt-table-1`**, and the retained campaign envelope is **`four-lanes-1`**.
The executable combat authority is
`src/game/combatEngine.ts`; `sigils.ts`, `cardTemplates.ts`, `heroCatalogue.ts`
and `cards.ts` supply inspectable content. The rules layer has no renderer,
clock, DOM or audio dependency.

This is an **Inscryption Act I-style adaptation for LACURADA**, not the complete
commercial game. Its 200 imported illustrations are mapped by explicit authored
tuples to **31 reusable stat-line baselines**. They are not 200 independently
balanced designs. The archive/inspector finish experiment follows an explicit visual allowlist
(135 of the 147 heroic illustrations), not a stat bonus or rarity rule. This presentation policy is not
verified upstream edition metadata; see [ARTWORK.md](ARTWORK.md).
Gameplay cards are currently matte while the coating is reconsidered. This
changes no rules, RNG or save format.
The separately retained **Киноварный обет** brings the playable catalogue to 201.
Уголёк and Голод are two additional tokens which reuse existing project art.

## Default mode: a visit to the aunt

`VisitSession` / `VisitGame` now provide the production entry. The player arrives,
can talk about the cards and life candles, and chooses to sit down. Contextual
remarks occur occasionally during matches. The aunt remains the visible opponent;
the old eight enemies are not a visible campaign in this mode. Their definitions
and old director remain intact. The aunt cycles authored reserve patterns indexed
`0, 1, 0, 2, 1, 3, 0, 4`, without boss/elite presentation or an eight-round ending.

### Ownership, deck and gifts

- Eight different starter cards are owned initially. There are **201** collectible
  definitions; Уголёк and Голод are tokens, not collection rewards.
- A victory fixes up to **three distinct unowned cards**, sampled without
  replacement with the visit RNG. This is a uniform unowned-card offer, not the
  archived campaign's rarity-weighted market. Near completion the offer shrinks
  to two, then one. An empty unowned pool means the collection is complete.
- Choose one gift per win. Claiming it adds the same ID to both **owned album**
  and **active deck**, clears all offers and changes stage in one transaction.
  Reloading cannot reroll the offer or grant a second card.
- The selected deck contains **8–201 unique owned cards**. Every gift is included
  automatically, including cards 17, 128 and 201. The player may remove cards
  between matches, but never loses ownership. Deck edits are locked mid-match.
- Losses, a fresh seed and new matches preserve album/deck. There is no campfire,
  pelt shop, tooth wallet, permanent stat upgrade or duplicate reward in the aunt
  loop. At all 201 cards the completion conversation appears; play may continue.

### Two life candles, one direct-damage advantage

The underlying signed value still runs from −5 to +5: direct damage on opposite
turns cancels. There are **not two independent HP pools**. The player candle has
`5 + min(0, value)` life and the aunt candle `5 − max(0, value)`. At +5 the aunt's
flame goes out; at −5 the player's does. Wax height follows remaining life.
There is no visible balance beam, scale graph or redundant damage HUD.
The word “scale” below names the shared rules field, not a rendered prop.

### Visit persistence

The key is `lacurada.aunt-visit.v1` (version 1, `aunt-table-1`), independent of
`lacurada.descent.v1`. Stages are `welcome`, `playing`, `gift`, `between` and
`complete`. A checkpoint stores exact RNG position, round/wins/losses, owned
IDs, selected deck, current battle deck, fixed gift offers and the whole combat.
All committed actions save **before** camera/flight awaits. Strict hydration
checks conservation, ownership, unique IDs, gift validity, phase and progression;
it bypasses the shuffling constructor. Damaged input is backed up once under
`lacurada.aunt-visit.recovery.v1`. Blocked/full storage is explicitly marked
**БЕЗ ЗАПИСИ**. The album exports JSON, with no in-app import/cloud synchronization.

The combat sections below apply to both modes unless labelled archived campaign.

## Opening, hand and drawing

- Four player lanes, four opposing lanes, and four inspectable opposing queue slots (look up from the close field).
  Lanes are numbered left-to-right **as seen by the player** on both sides.
- Each combat shuffles the actual run deck, draws **three main-deck cards**, and
  deals one free **0/1 Уголёк**, the functional side-deck Squirrel counterpart.
  The side stack starts with ten embers, so nine remain after that first deal.
- The first encounter reorders actual starter leaves to introduce Охотница,
  Могильщица and Падший паладин. It does not create extra starter cards.
- **Fair Hand:** if the shuffled deck contains a free or one-blood card, one of
  the three main opening draws is guaranteed to be such a card. A swap within
  the already shuffled deck enforces this without consuming another RNG value.
  An all-expensive deck is not given an invented cheap card.
- The opening turn has no additional draw. After each subsequent bell/exchange,
  choose **exactly one** card from the main or side stack before summoning or
  ringing again. An empty stack cannot be chosen while the other still has cards.
- Unplayed cards **remain in hand**. Dead/sacrificed cards enter the graveyard;
  there is **no reshuffle**, automatic hand discard, energy refill or hand cap.

## Payment is an atomic plan

Prices and sigils are printed on the cards. The book button holds the complete
rules; hovering does not open an explanation panel. At the first visit the aunt
introduces the free ember, blood payment, bell and next-turn draw through short,
action-driven lines. These cues are remembered separately from the game save.

When a blood-priced card is selected, the **played player cards themselves**
show a drop and their blood value. A check plus **ЖЕРТВА** means marked;
a crossed drop means it cannot be sacrificed. **∞ ОСТАНЕТСЯ** means Many Lives:
it gives blood without dying or freeing its lane. Bone/free selection does not
show sacrifice marks. Cancellation clears the marks without spending anything.
Right-click / double-click opens the complete accessible card rules.

1. Select a hand card. For blood costs, mark your own on-board sacrifices.
2. Choose a genuinely free lane, or the lane that a mortal sacrifice will vacate.
3. The engine validates the entire plan before changing any card or resource.
   Escape/deselection cancels the plan without paying anything.

A normal sacrifice supplies **1 blood**; Worthy Sacrifice supplies **3**. Blood
exists only for this summon: excess blood is not banked. A UID cannot be offered
twice for one summon. Cards in hand, enemy cards and unsacrificable stone are
not valid offerings. Overpaying a valid blood cost is allowed.

**Many Lives** supplies blood without dying: no bone, grave entry or newly free
lane. A bone-cost or free card never accepts sacrifices as payment.

Each own creature death, including a sacrifice, yields **1 bone**; Bone King
replaces that with **4**, not five. Bones persist within the current combat and
are spent at the printed price. Opposing deaths yield no bones unless a living
player Scavenger is on the board: **one bone per living bearer per opposing
death**, including a queued creature killed by overflow. Enemy bone production
is not a second, simulated player wallet.

## One bell, in order

1. Player creatures attack left-to-right; each creature completes its ordered
   strikes unless it dies or the scale has already ended the combat.
2. Surviving player end-of-turn sigils resolve: Bone Digger, then movement for
   that unit. Each original Sprinter is considered once, not once per new lane.
3. Opposing queued creatures advance **only into empty lanes**. A blocked queue
   remains in place. Guardian can react to these actual summons.
4. Opposing creatures attack left-to-right, then resolve their movement.
5. New opposing arrivals enter empty queue slots, chosen with the seeded stream.
   Normally one is queued; the last two encounters queue two on even turns.
6. The next player turn starts and requires its single chosen draw.

The seated person is the opponent/presenter, **not a directly targetable HP
pool**. Clicking the aunt opens conversation; the archived apparition opens
the bestiary. Creatures attack lanes, not that sprite.
The opponent does not pay card costs; its authored deck and visible queue are
its constraints. Late encounters have stronger reserves, not hidden stat boosts.

### Damage and the scale

An ordinary strike damages the creature directly opposite. An empty lane deals
the attack to the shared scale: positive for the player, negative for the
opponent. Direct damage on opposite turns cancels numerically.

At **+5** the player wins; at **−5** the player loses the match (and the
archived campaign ends). This engine resolves the
threshold immediately, so subsequent strikes/the opposing attack are cancelled.
In the **archived campaign only**, the excess of the winning strike becomes
persistent teeth (the aunt loop has no spendable tooth currency):

```text
teeth gained = max(0, final scale − 5)
```

Creature-kill overflow is different: only a **player** strike's positive excess
can hit the **queued creature in that same lane**. It never spills into the
scale, an adjacent lane or a second queued card. Touch of Death requires
positive damage and does not turn a one-point hit into the victim's full health
worth of overflow.

## Implemented sigils

Full localized definitions are available by double-clicking/right-clicking a
hand card or clicking a board creature. Tiny hand stock keeps the glyphs and
stats; redundant sigil captions are omitted in short windows.

| Sigil | Resolution here | Assessment power |
|---|---|---:|
| Airborne | Bypasses the opposing creature unless Mighty Leap catches it | 0 |
| Mighty Leap | Blocks flight in its lane | 1 |
| Touch of Death | Positive creature damage is lethal, except against Made of Stone | 4 |
| Sharp Quills | One return damage even if the defender died; death touch also applies | 2 |
| Bone King | Own death yields four bones instead of one | 2 |
| Worthy Sacrifice | Three blood from one offering | 2 |
| Many Lives | Supplies blood without dying or freeing its slot | 4 |
| Unkillable | Returns a full-health copy with a new UID and permanent bonuses; enemy copies return to reserve | 2 |
| Bifurcated Strike | Left adjacent target, then right; omits the lane opposite | 4 |
| Trifurcated Strike | Left, opposite, right; out-of-bounds targets are omitted | 5 |
| Leader | Live +1 attack to adjacent allies; disappears when the leader leaves | 3 |
| Stinky | Opposing attack −1, minimum zero; stone is immune | 2 |
| Waterborne | Incoming attacks pass to the scale during the opponent's attack | 1 |
| Bone Digger | One bone after its side's attacks if the player's bearer survived | 2 |
| Sprinter | Moves to an empty neighbor after attacking; reverses at an edge/blocker | 1 |
| Brittle | Dies after an actual attack series, not after a zero-power/cancelled attack | −2 |
| Burrower | Moves into an empty attacked lane; needs Mighty Leap to intercept flight | 1 |
| Guardian | Moves opposite a newly summoned enemy when that lane is empty | 1 |
| Repulsive | Cancels a strike at that creature; does not stop a valid bypass | 4 |
| Scavenger | One player bone per living bearer for each opposing death | 2 |
| Made of Stone | Ignores Touch of Death and Stinky, not ordinary damage | 2 |

No inert decorative sigils are printed. The catalogue validator checks that
every registered sigil is used and every printed sigil has an implementation.

## Baseline table

`B` means blood; `O` means bones; `free` means no payment. Each card's detail page
shows its named baseline. The assignment is explicit, not randomized by seed,
art name hash or an automatic cost formula.

| Template | Attack / health | Cost | Sigils / qualification |
|---|---:|---:|---|
| Stoat | 1 / 3 | 1 B | Act I line, not the Kaycee 1/2 line |
| Bullfrog | 1 / 2 | 1 B | Mighty Leap |
| Wolf | 3 / 2 | 2 B | — |
| Raven | 2 / 3 | 2 B | Airborne |
| Bat | 2 / 1 | 4 O | Airborne |
| Grizzly | 4 / 6 | 3 B | — |
| Adder | 1 / 1 | 2 B | Touch of Death |
| Cat | 0 / 1 | 1 B | Many Lives; no ninth-sacrifice transformation |
| Cockroach | 1 / 1 | 4 O | Unkillable |
| Porcupine | 1 / 2 | 1 B | Sharp Quills |
| Black Goat | 0 / 1 | 1 B | Worthy Sacrifice |
| Rat King | 2 / 1 | 2 B | Bone King |
| Alpha | 1 / 2 | 4 O | Leader; Act I price, not Kaycee's higher price |
| Skunk | 0 / 3 | 1 B | Stinky |
| River Otter | 1 / 1 | 1 B | Waterborne |
| Gravedigger adaptation | 0 / 3 | **2 O** | Bone Digger; Act II source costs 1 bone, this route deliberately uses 2 |
| Elk | 2 / 4 | 2 B | Sprinter |
| Skeleton | 1 / 1 | free | Brittle; Act II-style line |
| Mole | 0 / 4 | 1 B | Burrower |
| Bloodhound | 2 / 3 | 2 B | Guardian |
| Mantis | 1 / 1 | 1 B | Bifurcated Strike |
| Mantis God | 1 / 1 | 1 B | Trifurcated Strike; also the retained Cinnabar Vow's new rules |
| Raccoon | 1 / 1 | 1 O | Scavenger; Kaycee baseline |
| Great White | 4 / 2 | 3 B | Waterborne |
| Moose adaptation | 3 / 7 | 3 B | **Sprinter instead of Hefty**; no push mechanic is implied |
| Urayuli | 7 / 7 | 4 B | — |
| Geck | 1 / 1 | free | — |
| Turkey Vulture | 3 / 3 | 8 O | Airborne |
| Kingfisher | 1 / 1 | 1 B | Airborne, Waterborne |
| Mole Man | 0 / 6 | 1 B | Burrower, Mighty Leap |
| Paid stone adaptation | 0 / 5 | **2 O** | Made of Stone, unsacrificable; not a canonical paid Boulder |

### Assessment is not price

The archive's optional assessment uses the referenced card-power convention:

```text
assessment = 2 × (base attack + permanent attack bonus)
           + base maximum health + permanent health bonus
           + sum(sigil assessment powers)
```

For example, the 1/3, one-blood Ржавый клинок assesses to **5**; a 1/1
Trifurcated card assesses to **8**. Current wounds do not reduce assessment.
Negative sigils can reduce it. **Airborne is 0**, Bone Digger and Scavenger are
**2 each** in the selected reference table. These numbers are not an inverse
pricing algorithm, a universal balance proof, or a claim that all equal-score
cards are equally strong in this campaign.

## Exhaustion and archived-campaign route adaptations

When both draw stacks are empty at the next turn start, drawing is skipped and
**Starvation** enters the first empty opposing lane (replacing lane zero if all
are full). Successive arrivals are 1/1, 2/2, etc., with Repulsive. From the fifth
arrival they also have Airborne. From the ninth, each arrival also puts one
direct weight against the player. There is still no reshuffle or refill.

**The following encounter/reward economy is retained only in the archived
campaign (`/?legacy` in development), not the aunt visit.**

There are eight fixed encounters. The last two open with one threat in lane two
and then accelerate with double waves: this shortened route does not demand a
long campaign's resources on its opening turn. The final encounter is one lane
battle, **not the former HP game's three-phase boss**.

After each of the first seven victories, choose exactly **one** alternative:

- One of three distinct cards, rolled once. Per-card rarity weights are common
  **6**, uncommon **3**, rare **1**, sampled without replacement.
- One permanent campfire upgrade to an existing run-deck entry: **+1 attack**
  or **+2 maximum health**. No second warming, eating risk or healing event.
- One immediate pelt/Trader exchange: **2 / 4 / 7 teeth** for the fixed common /
  uncommon / rare market offer. These are authored fixed prices, not the
  original game's area-dependent Trapper prices. Pelts are not blank cards
  inserted into the deck; purchase and exchange are one transaction.

Bonuses are attached to that exact deck entry, survive encounters and return on
Unkillable copies. Every new combat rebuilds the upgraded run deck, resets
bones/scale/side stack, and shuffles with the continued RNG stream. The chosen
reward, payment and next encounter's unstarted deck are saved together before
the next apparition's animation. Duplicate clicks cannot grant another reward.

There is no energy/Mox, map choice, item belt, totem, sigil-transfer altar,
Ouroboros permanent-growth mechanic, or complete Inscryption story implementation.
Names such as Уроборос are project illustrations using the displayed baseline;
they do not silently grant an unprinted canonical ability.

## Shared determinism and archived-campaign saves

A seeded Mulberry32 stream drives shuffles and offers. Identical seed **and
choices** reproduce a run under this rules version. All legal rules actions are
synchronous and checkpointed **before** animation. Saves include the exact RNG
state, every UID/zone/order, queue, wounds, permanent upgrades, bones, scale,
side-stack remainder, reward offers and campaign stage.

The archived campaign storage key remains `lacurada.descent.v1`; its envelope is **version 2**,
`four-lanes-1`. Old version-1 HP/energy runs are archived once under
`lacurada.descent.legacy.v1` instead of being reinterpreted. Restore bypasses the
combat constructor and consumes no RNG. Validation checks whole-deck/side-token
conservation, stable phases, ranges and unique UIDs. This is corruption handling,
not tamper-proof or server-authoritative anti-cheat. Blocked/full storage leaves
play available and explicitly displays **БЕЗ ЗАПИСИ**.

## Reference trail

Mechanic descriptions and assessment values were checked against these public
references; the named differences above are deliberate LACURADA decisions:

- [Sigils and Card Power](https://inscryption.fandom.com/wiki/Sigils#Card_Power)
- [Fair Hand](https://inscryption.fandom.com/wiki/Fair_Hand_Mechanic)
- [Scavenger](https://inscryption.fandom.com/wiki/Scavenger)
- [Starvation](https://inscryption.fandom.com/wiki/Starvation)
- [Campfire](https://inscryption.fandom.com/wiki/Campfire)
- [The Trapper and variable pelt prices](https://inscryption.fandom.com/wiki/The_Trapper)
- [Gravedigger (Act II)](https://inscryption.fandom.com/wiki/Gravedigger)

No Inscryption art, audio, card frame, Unity code or proprietary implementation
is shipped. Project artwork provenance and the non-destructive import are in
[ARTWORK.md](ARTWORK.md).
