# Dataset audit — 26 Dec 2026

Every tracked dataset checked row-for-row against the source workbook,
`~/Cluade Ai/Personal/Witcher 3 my guide .xlsx`.

| Dataset | Sheet | Sheet rows | App | Verdict |
|---|---|---|---|---|
| Quests | Order For MainSide Quests | 458 | 458 | exact, row-for-row |
| Trophies | Trophy List | 79 | 79 | exact |
| Alchemy | Alchemy | 166 | 166 | exact |
| Gear + purchases | Scavenger Hunt Maps | 7 hunts | 153 + 17 | all 7 hunts present |
| Gwent | Gwent Cards | 259 | 259 | **was wrong, now fixed** |
| Markers | witcher3map fork | — | 2,883 / 8 maps | checked 14 Nov 2026 |

The second quest listing on the `All Quests` sheet was diffed against the
first: every name it carries is in the tracker, three of them under a split
or branch title (`Lilac and Gooseberries Part 1/2`, the Pomp / Burlap
either-or).

## The Gwent bug, so it isn't reintroduced

The sheet lays the cards out as a **3 x 2 grid of faction blocks**, not three
columns:

```
row 1    NORTHERN REALMS      NILFGAARD      SCOIA'TAEL     <- block headers
row 2    Card | Location      Card | ...     Card | ...     <- column headers
rows 3-46   ...cards...
row 48   MONSTERS             SKELLIGE       NEUTRALS       <- block headers
row 49   Card | Location      Card | ...     Card | ...     <- column headers
rows 50-95  ...cards...
```

The original import read only the row-1 headers, so:

- **131 cards below the break carried the faction of the block above them** —
  Draug and Leshen were filed as Northern Realms, Cerys as Nilfgaard, Geralt
  and Decoy as Scoia'tael.
- **Six header cells became cards**: the three at row 48 and the three
  `Card` / `Location, Player` pairs at row 49. They inflated the collectible
  total, which the app reported as 187 distinct cards instead of 181.

Fixed in place by row number, so every card keeps its id and any progress
already stored against it. The six fake ids (`g045`, `g046`, `g137`, `g138`,
`g223`, `g224`) are gone; a stored tick against one of them is ignored.

Correct totals: **259 copies, 181 distinct cards** — Northern Realms 44,
Monsters 47, Nilfgaard 43, Skellige 40, Scoia'tael 44, Neutral 41.

## Alchemy had no screen

All 166 recipes were being imported, stored in the progress file and counted
in `progress.ts`, with no way to see or tick them. They now have their own tab
in **Everything else**. They stay outside the 100% total (`core: false`),
because the game's completion does not ask for them.
