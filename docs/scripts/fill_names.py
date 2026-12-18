#!/usr/bin/env python3
"""
Fill in marker names the first extraction missed.

Most labels in the source are a single `$.t("key")`, which the original pass
handled. Some are an expression:

    label: $.t("sidequest.races") + $.t(": ") + $.t("sidequests.label.rc_derby") + '*'

Those were skipped entirely, which is why 61 side quests on the map said only
"Side quest" and nothing else. This resolves the whole expression: every
`$.t("...")` through the locale files, string literals as themselves, and a
missing key as its own text (what i18next does), then joins the pieces.

Run with `python3 -I docs/scripts/fill_names.py` from the project root. It only
ever *adds* a name to a marker that has none — it never renames one, and never
touches ids, so progress is safe. Idempotent.
"""

import json
import pathlib
import re
import sys
import urllib.request

RAW = "https://raw.githubusercontent.com/root-BB/witcher3map/master/files"

# map path -> the region name used in markers.json
REGIONS = {
    "hos_velen": "Velen & Novigrad",
    "white_orchard": "White Orchard",
    "skellige": "Skellige",
    "toussaint": "Toussaint",
    "kaer_morhen": "Kaer Morhen",
    "fables": "Land of a Thousand Fables",
    "gaunter": "Gaunter's realm",
    "isle_mists": "Isle of Mists",
}
LOCALES = ("general", "v", "s", "t", "w", "k", "f", "g", "i")

CATEGORY_KEY = re.compile(r"^\s*([a-z0-9_]+)\s*:\s*\[", re.M)
ENTRY = re.compile(r"\{(.*?)\}(?=\s*(?:,\s*\{|\s*\]))", re.S)
COORD = re.compile(r"\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]")
LABEL = re.compile(r"label:\s*(.+?)(?:,\s*\n|\n\s*\})", re.S)
# the pieces of a label expression: $.t("key") or a quoted literal
PIECE = re.compile(r"""\$\.t\(\s*(["'])(.*?)\1\s*\)|(["'])(.*?)\3""", re.S)


def fetch(path):
    with urllib.request.urlopen(f"{RAW}/{path}", timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def dig(tree, dotted):
    node = tree
    for part in dotted.split("."):
        if not isinstance(node, dict) or part not in node:
            return None
        node = node[part]
    return node if isinstance(node, str) else None


def resolve(expr, locales):
    """Turn a label expression into the text the site would render."""
    out = []
    for m in PIECE.finditer(expr):
        key = m.group(2)
        if key is None:                      # a bare string literal
            out.append(m.group(4))
            continue
        ns, _, rest = key.partition(":")
        if rest and ns in locales:           # "v:monsters.golem"
            val = dig(locales[ns], rest)
        else:
            val = dig(locales["general"], key)
        # i18next renders a missing key as the key itself, which is how the
        # source gets its separators: $.t(": ") is literally ": "
        out.append(val if val is not None else key)
    text = "".join(out).strip()
    # a trailing asterisk marks the entry on the site's own legend, not a name
    text = text.rstrip("*").strip()
    # the source builds some labels as $.t("Diagram") + $.t(" : ") + ...
    text = re.sub(r"\s+([:,])", r"\1", text)
    return re.sub(r"\s{2,}", " ", text)


def same_as_category(name, category):
    """
    Some labels resolve to the category's own word — "Bandit Camp" on a bandit
    camp. That is not a name, and showing it gives a pin that reads
    "Bandit Camp · Bandit camp". Treat it as no name at all.
    """
    squash = lambda s: re.sub(r"[^a-z]", "", s.lower())
    a, b = squash(name), squash(category)
    # "Armorer's Table" vs "Armourer's table" — the source mixes spellings
    return a == b or a.replace("armorer", "armourer") == b.replace("armorer", "armourer")


def main():
    root = pathlib.Path(__file__).resolve().parents[2]
    target = root / "src" / "data" / "markers.json"
    data = json.loads(target.read_text(encoding="utf-8"))

    locales = {}
    for ns in LOCALES:
        try:
            locales[ns] = json.loads(fetch(f"locales/en/{ns}.json"))
        except Exception as exc:                       # a locale we don't need
            print(f"  ! {ns}.json: {exc}", file=sys.stderr)
            locales[ns] = {}

    # (region, lat, lng) -> resolved name, from the source
    found = {}
    for path, region in REGIONS.items():
        js = fetch(f"scripts/mapdata-{path}.js")
        body = js[js.index("= {") + 2:]
        keys = [(m.start(), m.group(1)) for m in CATEGORY_KEY.finditer(body)
                if m.group(1) != "coords"]
        for i, (pos, _key) in enumerate(keys):
            end = keys[i + 1][0] if i + 1 < len(keys) else len(body)
            for entry in ENTRY.finditer(body[pos:end]):
                chunk = entry.group(1)
                lm = LABEL.search(chunk)
                if not lm:
                    continue
                name = resolve(lm.group(1), locales)
                # "sidebar.treasure" and friends resolve to the category word
                if not name or lm.group(1).strip().startswith('$.t("sidebar.'):
                    continue
                for lat, lng in COORD.findall(chunk):
                    found[(region, round(float(lat), 3), round(float(lng), 3))] = name

    filled, already, missing = 0, 0, 0
    by_cat = {}
    for m in data["markers"]:
        if m.get("name"):
            already += 1
            continue
        key = (m["region"], round(m["lat"], 3), round(m["lng"], 3))
        name = found.get(key)
        if name and same_as_category(name, m["category"]):
            name = None
        if name:
            m["name"] = name
            filled += 1
            by_cat[m["category"]] = by_cat.get(m["category"], 0) + 1
        else:
            missing += 1

    target.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n",
                      encoding="utf-8")
    print(f"already named {already} · newly named {filled} · still unnamed {missing}")
    for k, v in sorted(by_cat.items(), key=lambda x: -x[1]):
        print(f"  +{v:4d}  {k}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
