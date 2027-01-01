# Morana — days and the authored first conversation

## Authored scope

The user's **[Сюжет1.txt](source/Сюжет1.txt)** (preserved verbatim) supplies the plot for the first **three matches**, after
Morana's action-driven explanation of the rules. One day is **three matches**,
win or lose. There is no fixed final day: the collection size is derived from the
actual card catalogue (currently 201). No placeholder cards, fixed 250-card
threshold, potion reward system or later-day plot is invented.

`src/game/visitStory.ts` contains the text and explicit branches:

| Match within the first day | Conversation |
| --- | --- |
| 1 | The special potion, two excuses, Morana's shared “врунишка” response. |
| 2 | Her persistence; punishment/house rules; the player's adulthood; his mother and aunt being twins. Both branches at every question are retained. |
| 3 | The old move, family longevity, age guesses, the three-hundred-year reveal, the player's actual age of eighteen, ordinary mages, and **not** being a chosen one. The final three single-response moments remain explicit player replies. |

Spelling, punctuation and paragraph boundaries are lightly corrected. The two
continuation questions after inline aunt answers in the draft are interpreted
as the ends of the corresponding player replies: “Этого недостаточно?” and
“Всё же к этому ведёт?”. The characterization, facts and branch outcomes are not
rewritten. `AuntExpression` choices follow each line's tone, not random lip-sync.

## Reading while playing

`StoryConversation` is a **nonmodal region**, not a native dialog. It does not
make the table inert, set the rules busy flag, trap focus, take a turn or pause
card animation. Aunt lines and player replies have independently selectable
local Cyrillic fonts, differentiated colours and entrances. Replies are
underlined native buttons with hover/focus/press feedback. A feathered, editable
local glass wash supports reading; there are no opaque reply plaques, borders,
separator strips or number chips.
The complete accessible text exists before the animation finishes. Reduced
motion displays the same complete text immediately.

A line advances only on **Дальше** or an explicit reply. Clicking the spoken text
or ellipsis finishes the letter reveal, not the plot. There is no auto-next
reading timeout. Ambient remarks cannot overwrite an active story. In the first
match, the opening plot line waits until the final first-draw rules instruction
is read/dismissed; an already-ended match never waits for an impossible tutorial
action before showing its unread plot.

The story borrows a **broad table-foreground composition** while seated, rather
than a spare corner around projected cards. There is **no dialogue scrolling or
reading arrow**. Long exchanges expand upwards and actual complete text/replies
are fitted to the viewport, with a 22px floor. Card selection or a close-up glance
hides the narrative; **Продолжить разговор** restores the same unanswered node.
Book/album/settings/title temporarily hide it as well. No modal gameplay lock
or implicit reply is introduced. **Текст** opens the persistent live debugger
for the five supplied palettes, distinct voice colours, nine fonts and local
glass/blur; the room filter is removed, not offered as a comparison;
see [TYPOGRAPHY.md](TYPOGRAPHY.md) for roles, fitting and research notes.

If a match ends before its plot part is read, its actual outcome and exact gift
offer are saved immediately. The unread conversation finishes over the ended
table **before** the gift/between-match UI. A reset cannot jump past it. The
completed part then waits for the next match; it never reveals the next part in
the same live match. After match three, claim an earned gift first, then the
unframed **День N завершён** conversation offers **Вернуться завтра**. Deck and
collection remain intact. Day two does not repeat day one's script.

## Durable progress and older saves

The existing `lacurada.aunt-visit.v1`, version 1 / `aunt-table-1`, retains its
rules envelope and gains one backward-compatible member:

```ts
story: {
  version: 1;
  firstRound: number;
  trail: { at: string; reply: string }[];
}
```

- `firstRound` anchors the new day calendar and first authored part.
- `trail` is a validated prefix through the actual dialogue graph. The current
  sentence is derived by replaying the selected path, not by a loose index or
  elapsed time. There is no implicit first-answer fallback.
- Replies checkpoint **synchronously**, before the next letter animation, even
  while a previously committed card action is still presenting. Expected node
  IDs reject double/stale clicks. Reading never draws combat RNG or changes
  the deck, seed, hand, turn, candles, selection or offers.
- Opening the menu, cancelling New Game, resuming or reloading retains the exact
  story path and day. A **confirmed New Game** intentionally resets the story
  origin and trail to day one and clears first-visit rules guidance. Lifetime
  wins/losses, owned cards, gifts already claimed and the selected deck survive.
  The round remains the lifetime result count plus one; a fresh story anchor,
  not erased results, restarts the three-match calendar.
- A pending gift or an ended match's unread plot refuses a New Game before any
  selection, tutorial or save is cleared. Finish the conversation and claim the
  earned card first; the offer never rerolls or silently disappears.
- A pre-story save adopts day one at its **current live match**. A previously
  earned win/loss/gift is left alone; its first story match is the next deal.
  Old rounds are not treated as already-read dialogue. Cards and counters are
  never erased to replay the introduction.
- An invalid story path resets **only the narrative/calendar anchor**, not the
  album or a valid battle. Invalid album/battle data still uses the existing
  recovery-copy behavior. Blocked storage retains the current in-memory visit
  and the visible “БЕЗ ЗАПИСИ” warning.

## Checks and limits

- Unit tests traverse all **128 complete first-day branch paths**, verify graph
  reachability/termination, the three-match gate, stale inputs, hydration,
  migration and no-RNG/no-combat mutation. Director tests cover the last rules
  instruction, overlapping card/choice commits, early outcomes, menus and gifts.
- `storyConversationLayout.test.ts` checks the generous foreground budget,
  space for the desktop debugger and upward expansion of long exchanges.
  `tests/text-workbench.spec.mjs` measures every authored beat and complete
  reply at desktop, phone and short-landscape sizes, including extreme settings,
  and verifies no match mutation from live typography controls.
- `tests/visit-story.spec.mjs` uses the **real DOM, director, rules and storage**,
  with **stubbed 3D/audio**. It checks live native card input during dialogue,
  animation/reduced motion, a selected branch across reload, menu/result gates,
  the complete first-day order, day two, and the longest narrow-screen reply.
  Its photograph is a legibility backdrop and its field uses the shared camera
  math; it is **not a full-table rendered acceptance scene**.
- Older physical-card fixtures explicitly read their prepared narrative path;
  this is test-only preparation, never an application auto-answer shortcut.

Full-scene framing, artistic colour preference and reading tempo remain visual
acceptance questions in the actual table preview. These fixtures do not claim
that every world-space pose and screen size has been artistically approved.
