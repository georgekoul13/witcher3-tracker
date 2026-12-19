#!/usr/bin/env python3
"""
Derive quest -> marker links by matching marker names against quest names.

Rewritten 19 Dec 2026. The first version read an intermediate file produced
while resolving the fork's locale keys; that file is long gone, and markers.json
now carries the resolved names itself, so this works straight off the shipped
data. Re-run it whenever marker names change:

    python3 -I docs/scripts/build_links.py

What it will not do is guess. A link puts a pin on the map and tells you a
quest happens there, so a wrong one is worse than none:

  * Place categories are excluded. A signpost called "Crow's Perch" is not the
    quest "Crow's Perch", and signposts, POIs, entrances, harbours and every
    shopkeeper type are named after places that often share a quest's title.
  * The marker's region must agree with the quest's zone.
  * Only the first quest of a duplicated name is taken, and only the first
    marker for a quest — several pins can carry one quest's name.

Coverage tops out around 45% of quests, and the rest is the dataset rather
than the matcher. Scavenger hunts are named for the diagram they hold
("Diagram: Feline - Enhanced") while the quests are named for the school
("Griffin School Part 1"), and treasure-hunt pins are generic ("Underwater
Treasure"). Bridging either would mean inventing a mapping, which is exactly
how false links get made.
"""

import collections
import json
import pathlib
import re
import unicodedata

ZONE_REGION = {
    "WHITE ORCHARD": "White Orchard", "VELEN": "Velen & Novigrad",
    "NOVIGRAD/OXENFURT": "Velen & Novigrad", "HEARTS OF STONE": "Velen & Novigrad",
    "SKELLIGE": "Skellige", "KAER MORHEN": "Kaer Morhen",
    "BLOOD AND WINE": "Toussaint", "VIZIMA": None,
}

# Categories whose names are places, not quests. Excluded on purpose.
PLACES = {
    "Signpost", "Point of interest", "Entrance", "Boat", "Harbor", "Merchant",
    "Blacksmith", "Armourer", "Innkeep", "Herbalist", "Barber",
    "Alchemy supplies", "Notice board", "Grindstone", "Armourer's table",
}


def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("&", "and").replace("\u2019", "'").replace("\u00b4", "'")
    s = re.sub(r"^(the|a|an)\s+", "", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def unprefix(s):
    """Drop a leading "Races: " / "Gwent: " label the source prepends."""
    return re.sub(r"^[^:]{1,24}:\s*", "", s)


def main():
    root = pathlib.Path(__file__).resolve().parents[2]
    data = root / "src" / "data"
    quests = json.loads((data / "quests.json").read_text(encoding="utf-8"))
    markers = json.loads((data / "markers.json").read_text(encoding="utf-8"))["markers"]
    out_path = data / "quest-links.json"
    before = {l["questId"] for l in
              json.loads(out_path.read_text(encoding="utf-8"))["links"]}

    by_name = collections.defaultdict(list)
    for q in quests:
        by_name[norm(q["name"])].append(q)

    links, taken = [], set()
    for m in markers:
        if not m.get("name") or m["category"] in PLACES:
            continue
        # exact first; the stripped form only as a fallback, because plenty of
        # real titles contain a colon and stripping them loses the match
        for key in (norm(m["name"]), norm(unprefix(m["name"]))):
            cands = [q for q in by_name.get(key, [])
                     if ZONE_REGION.get(q["zone"]) == m["region"]]
            if not cands:
                continue
            q = cands[0]
            if q["id"] in taken:
                break
            taken.add(q["id"])
            links.append({
                "questId": q["id"], "markerId": m["id"], "name": q["name"],
                "category": m["category"], "region": m["region"],
            })
            break

    out_path.write_text(json.dumps({
        "note": ("Quest-to-marker links derived by matching marker names in "
                 "markers.json against quest names. Place categories "
                 "(signpost, POI, entrance, harbours, shopkeepers) are "
                 "excluded because their names can coincide with quest "
                 "titles. The marker's region must agree with the quest's "
                 "zone. See docs/scripts/build_links.py."),
        "generated": "2026-12-19",
        "links": links,
    }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    now = {l["questId"] for l in links}
    by_type = collections.Counter(
        q["type"] for q in quests if q["id"] in now)
    total_type = collections.Counter(q["type"] for q in quests)
    critical = [q for q in quests if not q.get("anytime")]

    print(f"links {len(links)} · quests {len(now)}/{len(quests)} "
          f"({100 * len(now) / len(quests):.0f}%)")
    print(f"  net new {len(now - before)} · lost {len(before - now)}")
    print(f"  order-critical {sum(1 for q in critical if q['id'] in now)}/{len(critical)}")
    for t in sorted(total_type):
        print(f"  {t:18s} {by_type[t]:4d}/{total_type[t]:4d}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
