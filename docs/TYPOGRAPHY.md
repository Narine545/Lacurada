# Two voices, selectable fonts and a filter-free room

## Live comparison

**Текст**, beside **Меню**, opens a nonmodal typography workbench. Native
welcome/between-match dialogs have their own button in the active modal layer.
The same editor is reparented, not duplicated. Escape closes only the editor and
restores focus; **К разговору** returns to the unchanged exchange. Neither action
answers, takes a turn or replaces a pending gift. On a phone the tools use a
bottom drawer. Only the tools may scroll; the **conversation never does**.

The editor provides:

- Independent aunt/reply font selectors, two live sentence samples and a
  clickable nine-font comparison. The same controls are in menu/game settings.
- Six palettes: the five user-supplied pairs plus the provisional role-separated
  cream/orange default. Aunt, answer and contour colours can be edited separately.
- Size 22–48px, leading 1.05–1.6, desktop width 65–96%, outline 0–2px,
  shadow 0–100%, local backing 0–100% and local blur 0–16px.
- Calm / expressive / off letter motion and optional semantic word accents.
  OS reduced motion takes priority.
- Reset of text preferences only. There are **no room-filter/grain controls**.

Settings use `lacurada.dialogue-style.v2`. Migration drops the rejected exact
one-colour amber default; genuine custom colours survive, with different answer
ink when the old two voices were identical. The older
`lacurada.print-preferences.v2` key remains for quality, card speed and reduced
motion, but legacy `grain`/`roomGrade` fields are discarded. Neither settings
record changes the story trail, collection, combat or RNG.

## Fonts and role separation

Nine Cyrillic/Latin faces are bundled locally; no runtime font CDN is used:

| Face | Intended comparison |
| --- | --- |
| Neucha | Narrow handwritten speech; default aunt voice |
| Pangolin | Fuller handwritten answers; default player voice |
| Rubik Doodle Shadow | Requested outlined decorative face |
| Underdog | Drawn fairy-tale lettering |
| Marmelad | Clear rounded type |
| Marck Script | Connected handwriting |
| Comfortaa | Geometric lettering |
| Rubik Dirt | Distressed print |
| Commissioner | Neutral comparison |

The faces are not imposed globally. Small functional labels, card print and the
Gothic logo keep their own roles. OFL notices ship in `public/licenses/`.
Newly selected faces trigger a fit after the actual font loads.

Aunt speech enters in place with calm letter motion. Player answers use their
own colour/font, a lateral entrance, an understated round marker and native
buttons without underlines. Hover/focus strengthens the marker/glow and nudges the
answer; press has a distinct short response. The complete accessible sentence
and reply labels exist before the entrances finish. Forced-colour mode retains
native visible affordances; reduced motion removes the movement.

A feathered **local glass wash** sits beneath the narrative and contextual
remarks. It has no border or hard panel edge, does not cover the portrait's eyes,
and never grades the whole room. Its opacity and blur are independently editable,
including zero. Readability over textured wood still needs actual-table review.

## Palette roles

Colour is assigned a role rather than spread uniformly across every text
surface, following the distinction between foreground and accent roles, not
Material components. [1](https://m3.material.io/styles/color/roles)

The provisional default has cream aunt ink `#FBF0D6`, orange answer ink
`#F69550` and a dark contour `#132B32`. Cool blue functional accents and restrained
rose/warm/cool word accents supply additional roles, rather than another brown
monochrome interface. No user favourite was selected.

The supplied main-ink/contour pairs remain exact and selectable. Each preset also
assigns a separate player-answer colour:

| Pair | Aunt ink | Contour | Answer ink |
| --- | --- | --- | --- |
| Amber / wine | `#F7B538` | `#780116` | `#F4CDD2` |
| Light / cobalt | `#EDF1F5` | `#0145F2` | `#99B6FF` |
| Gold / forest | `#FEC700` | `#02462E` | `#B1DEC5` |
| Citron / charcoal | `#C3D809` | `#222022` | `#EFEDE6` |
| Paper / crimson | `#EFEDE6` | `#CD0000` | `#FF989D` |

A ratio between two solid colours is not certification of unusual type over
moving wood, paintings or shadows. WCAG's references are 4.5:1 for normal text
and 3:1 for large text; local surroundings and actual rendered states matter.
[2](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## Narrative space

`StoryConversation` is a **region**, not a modal or gameplay lock. While seated
it borrows a broad foreground composition, up to 1080px. Short lines sit lower;
long exchanges expand upwards. Selecting a card or looking at field, queue,
decks or candles hides the words. **Продолжить разговор** restores the exact
unanswered node; it is an attention switch, not a reading arrow.

Actual selected fonts, complete replies and day headings are measured. A short
or zoomed viewport fits size and, if needed, leading, with a **22px floor for
both voices**. The editor reports effective fitted values. Narrow phones recover
whitespace and composition width instead of scrolling, clipping, truncating,
auto-answering or making the type microscopic. Font readiness causes a refit.

## Room and title

The room print processor and its depth-mask render target are **removed**, not
merely set to zero. Physical lighting, independent entrance visibility and
source-colour material protection remain. Walnut-only, achromatic contact AO
under cards/candles is a material-local effect, not a screen filter; see
[ARTWORK.md](ARTWORK.md).

The menu title remains orange gradient ink, live Gothic letters with clipped
halftone dots, restrained depth and warm glow. It is not a replacement image.
Motion respects reduced motion. A possible 3D shop-entry menu is future work,
not part of this implementation.

## Verification scope

- Unit tests cover preference migration/bounds, exact supplied pairs, contrast
  calculation and foreground geometry.
- `tests/text-workbench.spec.mjs` checks controls, persistence, native-modal
  accessibility and every authored beat at desktop/phone/short-landscape sizes.
- `tests/dialogue-fonts.spec.mjs` checks independent live/menu font choices and
  all authored beats in all nine faces at 320×568, including extreme settings.
  These are real-DOM/director fixtures with stubbed 3D/audio.
- `tests/card-colour.spec.mjs` renders real WebGL materials, changes room
  exposure, verifies stable original-card material output and no post-filter.
- `tests/quiet-table.spec.mjs` exercises the actual table, differentiated text,
  eye-mode pointer deployment/sacrifice, local AO binding and physical resources.

These checks establish behaviour, not artistic approval of framing, craft,
colour preference or reading tempo. Those remain the user's visual judgement.


The extra «Твой ответ / нажмите…» caption is removed, not replaced with a new
instruction. Word spaces remain text whitespace between the animated words.
The default local backing is now 0.62 (6px blur, brightness 0.78); existing
explicit custom backing strengths are preserved. This is local glass only,
not a restored room filter.
