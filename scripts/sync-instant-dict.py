"""The database files (public/dict/db, from scripts/build-dictionary.py) -> the phone app's own dictionary.
Run after build-dictionary.py:  python3 scripts/sync-instant-dict.py   Read by InstantDict in ProcessTextActivity.kt."""
import glob, json, re
key = lambda w: re.sub(r"[.,!?;:\"'`«»()…“”‘’¿¡\[\]]", "", w.lower()).strip()
for pair in ("fr-en", "es-en", "it-en", "en-fr", "en-es", "en-it"):
    rows = [r for f in sorted(glob.glob(f"public/dict/db/{pair}-*.json")) for r in json.load(open(f))]
    base, forms = {k: (l, m) for k, l, m, *_ in rows if key(l) == k}, {}
    for k, l, m, *_ in rows:
        if k in base: continue
        if key(l) in base and base[key(l)][1] == m: forms[k] = key(l)
        else: base[k] = (l, m)
    with open(f"mobile/plugins/process-text/dict/{pair}.tsv", "w") as out:
        out.writelines(f"{k}\t{m}" + (f"\t{l}" if l.lower() != k else "") + "\n" for k, (l, m) in base.items())
        out.writelines(f"{k}\t={b}\n" for k, b in forms.items())
    print(pair, len(base), "base words,", len(forms), "forms")
