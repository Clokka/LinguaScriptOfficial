"""Rowan's word-list sheet -> src/data/lists/<lang>-<level>.json and fr-common.json: [[word, English meaning or ""], ...]
Usage: python3 scripts/build-word-lists.py "LinguaScript word lists 3.xlsx". Sources and licences: src/lib/wordLists.ts.
Words and levels are never invented: they come from the sheet. Only the order, duplicates and rude words change."""
import json, os, re, sys
import openpyxl
OUT = "src/data/lists"
RUDE = set("putain merde connard connasse salope pute enculer foutre bordel con cul bite couille chier fuck fucking fucked shit bullshit bitch dick asshole ass whore bastard sex sexy damn crap nigger cock pussy puta puto mierda joder coño cabrón cabron polla follar gilipollas maricón hostia cazzo merda puttana stronzo troia figa vaffanculo culo scopare coglione nègre négro".split())
os.makedirs(OUT, exist_ok=True)
book = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
fr = {k.lower(): v for k, v in json.load(open("public/dict/fr-en.v1.json"))["words"].items()}
for name, code in (("Français", "fr"), ("English", "en"), ("Español", "es"), ("Italiano", "it")):
    say = {x["w"].lower(): x.get("m") or "" for x in json.load(open(f"src/data/wordlists/{code}.json"))["words"]}
    if code == "fr": say["ne"] = "not (used with pas)"
    meaning = lambda w: say.get(w.lower()) or (fr.get(w.lower(), "") if code == "fr" else "")
    def rows(words):
        seen = set()
        for w in words:
            w = re.split(r"\s*[/,]\s*", str(w or "").strip())[0]
            k = w.lower()
            if not w or k in seen or k in RUDE or (code == "en" and len(k) == 1 and k not in "ai"): continue
            seen.add(k); m = meaning(w)
            yield [w, "" if m.lower() == k else m]
    levels = {}
    for r in book[f"{name} CEFR"].iter_rows(min_row=2, values_only=True):
        if r[0]: levels.setdefault(r[2], []).append(r[0])
    used = set()
    for lv in sorted(levels):
        out = [x for x in rows(levels[lv]) if x[0].lower() not in used]
        used |= {x[0].lower() for x in out}
        json.dump(out, open(f"{OUT}/{code}-{lv.lower()}.json", "w"), ensure_ascii=False, separators=(",", ":"))
        print(code, lv, len(out), "with a meaning:", sum(1 for x in out if x[1]))
    if code == "fr":
        out = list(rows(r[1] for r in book[f"{name} common words"].iter_rows(min_row=2, values_only=True)))[:3000]
        json.dump(out, open(f"{OUT}/fr-common.json", "w"), ensure_ascii=False, separators=(",", ":"))
        print("fr common", len(out), sum(1 for x in out if x[1]))
