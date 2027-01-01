# UX / UI review — 26 Dec 2026

Walked the app at 375 x 812 after the map and data fixes of the same day.
The October audit (`ux-audit.md`) is superseded on the points it got wrong:
quests and markers *are* linked now (205 of 458), search exists, the map
follows the active quest, and the card counts it quotes are the pre-fix ones.

Ranked by what it costs while actually playing.

---

## 1. Home wastes its first screen — *done 26 Dec*

At 375 x 812 the top ~240px carries a settings dot, `LAST VISIT`, a region
name and then nothing, while the tile grid runs off the bottom and the
`Start tracking` pill covers the last row. The one screen you see every time
you open the app shows four of its seven numbers.

**Do:** pull the stack up. The region line and the session chip can sit on one
row. Expect two more tiles above the fold.

## 2. The core four and the map three look identical — *done 26 Dec*

`Quests / Gear / Trophies / Gwent` decide the percentage. `Bandits / Nests /
Treasures` do not — they are map tallies. They are the same tile, same type,
same colour, in one grid, so the 919 treasures read as the biggest thing left
to do when they count for nothing.

**Do:** separate them. A rule and a quiet `ON THE MAP` label is enough.

## 3. `03%` — *done 26 Dec*

The percentage is zero-padded. `3%` is the number.

## 4. The progress bar reads as a slider — *done 26 Dec*

At 3% the fill is a lime circle the height of the bar sitting at the left end
of a dark track. That is a slider handle. At low values it should read as a
sliver of a bar, not a knob.

## 5. `0 done last session` — *done 26 Dec*

Shown even when nothing was done, which is most openings. A zero chip is
noise; hide it, or when there is genuinely nothing, say what to do next
instead.

## 6. 458 quests in one unbroken scroll — *done 26 Dec*

No zone dividers, no progress in the header, and done quests stay in place in
play order rather than collapsing. You scroll through everything you have
finished to reach what you have not. The map has a `hide found` control; this
list has no equivalent.

**Done:** a sticky zone head per stretch, and `22 of 458 done` in the title.
The zone chip came off the cards, since the head says it, and `order matters`
took its place in the three-chip budget.

**Done:** the filter button in the list header drops finished quests. It is
kept in the progress file, so it survives a reload, the subtitle reads
"· hidden" while it is on, and toggling re-anchors the scroll on the active
quest — rows vanishing from above it would otherwise slide the view
somewhere arbitrary.

## 7. Two primary buttons on the quest sheet — *done 26 Dec*

`Mark done` and `Set location` are both full lime. `Mark done` is the thing
you came for; `Set location` is a rare repair for one of the 253 quests the
matcher could not link. Demote it to the quiet style `Open Velen & Novigrad`
already uses.

## 8. The `LOCATION` paragraph is documentation, not content — *done 26 Dec*

> No exact spot yet. Quests whose name matches a map marker are linked for
> you; the rest you point at a spot yourself.

Three lines explaining the system, repeated on every one of the 253 unlinked
quests. Say it once — in `What the pins mean` — and leave the buttons here.

## 9. Notes still carry the sheet's leading hyphen — *done 26 Dec*

Seven of seven on the quest checked. `-During 'The Nilfgaardian Connection'…`
Strip a leading `-` and whitespace at import.

## 10. Note checkboxes are nearly invisible — *done 26 Dec*

Dark grey squares on a dark grey card. They are the only interactive element
in a long block of text and they read as decoration.

---

## Smaller

- The quest sheet closes only by the grab handle or back; no visible close.
- Two scavenger "gear" rows carry a whole sentence as their name
  (`s129`, `s134`) instead of the item.
- Alchemy chips print the full ingredient list, which wraps hard on long
  recipes.

## Known, not re-raised

- Six Velen markers sit above lat 256, outside `maxBounds`: they draw but the
  map will not pan to them.
- Back drifts by one press after `Show on map`, which closes two layers
  without unwinding history.
- 1,301 pins on Velen with no category filter on the map itself.
- `src/sidebar.ts` is orphaned.

## Not a problem

- 45% quest-to-marker coverage. The remaining 92 are scavenger and treasure
  hunts whose pins are named for the diagram or generically; see
  `witcher3-tracker-build.md`. Do not re-investigate.

---

## Where this stands

All ten are done as of 26 Dec 2026. What is left on this screen is under
"Smaller" and "Known, not re-raised" above; none of it has been acted on.

---

## Audit, 1 Jan 2027

A pass back over everything changed between 26 Dec and 1 Jan. Five defects,
four of them introduced by those changes, all fixed in `f6d14aa`.

| # | What | Whose |
|---|---|---|
| 1 | Zone heading `aria-hidden` while the zone chip was removed in the same change — the zone stopped existing for screen readers | this week's |
| 2 | The count sat inside the `h1`, so its accessible name read "Quests22 of 458 done" | this week's |
| 3 | `min-width: 0` let tab labels clip to "Troph" below ~350px, with no scrollbar to explain it | this week's |
| 4 | 10px margin under the last card in every list | this week's |
| 5 | The swipe-reveal panel behind a card announced "Done" on every row, done or not | older |

Two improvements, both finishing work started this week: the hide-done filter
now works on "Everything else" too, and each of its tabs carries its own count.

### Checked and found fine
Alchemy's ingredient chips do **not** wrap (61px + 148px against 295px
available) — strike that from "Smaller" above. The sticky offset of 156px is
still correct with the subtitle in place (header measures 72px). Row height
on the collection tabs is 140px, which is roomy but deliberate: merging the
chips and toggles onto one line would wrap on most rows, since the widest
pair measures 471px against 295px of space.

## Audit of Home and the map, 1 Jan 2027

Shipped in `6bb13b7`.

| What | Kind |
|---|---|
| The Active Quest card gave no sign the quest was on another map, though tapping it has always gone there | map, defect |
| Home's seven tiles were dead ends — the four counted ones now open their list | home, improvement |
| Home said Gwent 181, the list said 259, with nothing explaining it | both, defect |
| A tile read as two fragments, "Quests" and "/458"; one name now | home, a11y |
| The progress bar duplicated the figure beside it, unlabelled | home, a11y |
| The "waiting for the map" notice was drawn but never spoken | map, a11y |
| Tooltip text went into Leaflet unescaped | map, hardening |

### Checked and found fine
Every `<strong>` on Home looked absent from the accessibility tree. It is
not — `read_page` does not surface those nodes in that subtree. The same tool
also shows `aria-hidden` content and a `hidden` file input. Verify a11y
findings against the DOM, not that tree.

The new-pin form has no Save button, only Cancel and the Enter key. It is
behind `editable={DEV}` and never reaches the phone, so it is left alone.

### Still open, deliberately
The map is unreachable by keyboard or screen reader — 1,302 markers, none
focusable. That is Leaflet's model, and this is a phone-first personal app.
A category filter for those 1,302 pins was the largest real gap; it shipped
on 1 Jan 2027 in `0989bdf`.

## Map pin filter, 1 Jan 2027

`0989bdf`. The last item on the open list.

`MapView` had taken `hiddenCategories` and `hideFound` since it was written,
both wired to constants, so the filter existed and did nothing. The switches
went on the legend rather than a new sheet — that list already carries every
icon, name and count — and the screen is now "Pins", reached by a filter
glyph in the map toolbar that lights while anything is hidden.

- Hiding is **by category, across every region**. Set once, not per map.
- "Ones you have found" is the other half, and the more useful one late on.
- The header counts what is really drawn ("871 of 1,301 showing") by calling
  `pinVisible`, exported from MapView, so the count cannot drift from the map.
- Both settings live in the progress file, so they survive a reload and go
  into the backup. Categories are an array, since a Set does not survive JSON.

Verified: Velen 1,301 − 318 Treasure − 112 Signpost = 871, and Leaflet drew
872 (the 871 plus the active-quest pin). Hiding 112 found pins gave 1,189 and
1,190 drawn. Treasure stayed hidden crossing to Skellige, and everything
survived a reload.

## The remaining bugs, 1 Jan 2027

**Focusing a marker did nothing unless the map changed region.** The worst of
the four, and it had been silently breaking *Find a place* and *Show on map*
since both were built. Opening a panel unmounts the map, so picking a place
remounts it — and the mount runs `fitView` in a `requestAnimationFrame`, which
lands *after* every effect and re-centres on the active quest. Focus was
applied and then immediately thrown away. It only ever looked like it worked
when the place you picked *was* the active quest. `fitView` now honours a
pending focus before falling back to the quest.

**Velen's map was cropped.** Its config declared the region 256 × 240 units,
but the tile pyramid is 72 × 64 tiles at zoom 6, which at the constant 4 units
per tile is 288 × 256. Eight tile rows off the top and four columns off the
east were never rendered, and `maxBounds` — built from the same numbers —
fenced them off. The six markers above lat 256 sat in exactly that strip. The
scale is unchanged either way, so nothing moved: the same marker centres on the
same image tile, to the pixel, before and after. The other three flat regions
(Toussaint, Kaer Morhen, Gaunter's realm) were already right.

**Back drifted after *Show on map*.** Navigation keeps one history entry per
level you pushed. Jumping to the map closes a panel and a detail at once but
left their entries behind, so the next back press was spent on nothing. The
jump now pops the entries it makes redundant, swallowing those pops so they
don't also unwind a level.

**Four VIPER rows had the item name buried in a sentence** while their
siblings read "Armor", "Boots". The item is the title now and the directions
are a note under it, which search also matches.

### Left open
- `src/sidebar.ts` is orphaned — 64 lines from the old resizable desktop
  layout, no references in source and none in the bundle.
  *Deleted, 1 Jan 2027. The bundle hash did not change, which is the proof it
  was never shipped.*

## The gear list, grouped by hunt — 1 Jan 2027

The 17 `kind: "purchase"` rows were in the data and rendered nowhere, because
the tab filtered on `kind === "gear"` and a map has no "Made" state. They are
not collectibles: fourteen are the maps and notes you buy, and three are
quest-gated (Forgotten Wolf's come from *In the Eternal Fire's Shadow*,
Manticore's from Lafargue, Viper's from Countess Mignole). Buying one is what
marks that hunt's diagrams on your map, so without them the list asked you to
find 31 Bear diagrams without mentioning the map that shows all of them.

The data already knew where they go: the seven hunts are contiguous blocks and
every purchase sits at the head of its own. So the tab is grouped by hunt now,
using the same sticky headings as the quest list, and they fall into place at
the top of each. The hunt chip came off the cards, the way the zone chip did
when zones became headings.

They do not count toward 100%, so the figure stays gear-only and the rest is
said beside it: `0 of 153 made · 17 to get`. Each gets one "Got it" rather
than Found and Made — beside rows showing two buttons, a row with none reads
as untickable.

All 17 were also split into a title and a note, like the four VIPER rows
above: row titles are one line by design, and the whole sentence was being cut
off at the ellipsis. Nothing was invented — the split is at "from", so
"Buy Adalbert Kermith's map (1) from the merchant of Blackbough" is now that
map, with the shop under it. Searching still matches the note, so "Hieronymus"
finds all six Wolf rows.
