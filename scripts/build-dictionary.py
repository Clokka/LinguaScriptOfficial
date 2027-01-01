"""Open dictionaries -> what the lists, taps and database use. Meanings come from Wiktionary, not from us.
  python3 scripts/build-dictionary.py <folder with the unpacked dictionaries> <FrequencyWords/content/2018> <word list sheet.xlsx> <Wiktionary-Dictionaries> <folder for the database files>
Writes src/data/lists/*.json ([[base word, meaning]]), and public/dict/<from>-<to>.v2.json for the database and
for taps: {v, from, to, source, lemmas: {base: [meaning, type]}, forms: {form: base}}.
Sources (CC BY-SA 4.0): Wiktionary via kaikki.org, as packed by github.com/stkhat/langle (npm @langle/*); frequency:
github.com/hermitdave/FrequencyWords. Base forms: simplemma (MIT). Hand fixes: FIX below, only for tiny grammar words."""
import collections, glob, json, os, re, sys
import openpyxl, simplemma
DICT, FREQ, SHEET = sys.argv[1:4]
VZ, DB = sys.argv[4:6]  # Vuizur/Wiktionary-Dictionaries (every form of each word); where the database files go
DKEY = lambda w: re.sub(r"[.,!?;:\"'`«»()…“”‘’¿¡\[\]]", "", w.lower()).strip()
NAMES = {"fr": "Français", "en": "English", "es": "Español", "it": "Italiano"}
PAIRS = [("fr", "en"), ("es", "en"), ("it", "en"), ("en", "fr"), ("en", "es"), ("en", "it")]
RUDES = {"en": "fuck fucking shit bullshit bitch dick asshole ass whore bastard sex sexy damn crap nigger nigga cock pussy motherfucker fucker", "es": "puta puto mierda joder coño cabrón cabron polla follar gilipollas maricón cojones pendejo verga chingar", "it": "cazzo merda puttana stronzo troia figa vaffanculo culo scopare coglione cazzata incazzare puttanata", "fr": "putain merde connard connasse salope pute enculer foutre bordel con cul bite couille chier nègre négro gouine pédé"}
CORE = {"fr": "être avoir aller faire pouvoir vouloir devoir savoir", "es": "ser estar haber ir hacer poder querer tener decir dar", "it": "essere avere andare fare potere volere dovere stare dire dare", "en": "be have do go"}
TYPE = {"noun": {"noun", "name"}, "nom": {"noun"}, "verb": {"verb", "auxiliary", "reflexive"}, "adjective": {"adjective", "participle"}, "adverb": {"adverb"}, "preposition": {"preposition", "contraction"}, "PRO": {"pronoun", "determiner"}, "pronoun": {"pronoun"}, "determiner": {"determiner", "article"}}
FIX = json.load(open(os.path.join(os.path.dirname(__file__), "dictionary-fixes.json")))
KEY = lambda w: re.sub(r"^[^\w]+|[^\w]+$", "", re.sub(r"[.,!?;:\"'`«»()\[\]…“”‘’¿¡]", "", w.lower())).strip()

def load(pair):
    d = {}
    for f in sorted(glob.glob(f"{DICT}/{pair}/package/dict-*.json")):
        for w, e in json.load(open(f)).items():
            e = e[0] if e and isinstance(e[0], list) and e[0] and isinstance(e[0][0], list) else e
            e = [x for x in e if isinstance(x, list) and len(x) > 1 and x[0] not in ("character", "symbol")]
            if e and (w not in d): d[w] = e
    return d

def short(s):
    s = re.sub(r"\s*\((?:[^()]|\([^()]*\))*\)", "", s).strip(" .;:,…") or s.strip("() .")
    s = re.split(r";|\. |, usually|, often", s)[0].strip(" .,")
    parts = [p.strip() for p in s.split(",") if p.strip()]
    out = ""
    for p in parts:
        if out and (len(out) + len(p) > 24 or out.count(",") >= 1): break
        out = f"{out}, {p}" if out else p
    return out if len(out) <= 60 else ""

def meaning(w, es, want, pair):
    if w in FIX.get(pair, {}): return FIX[pair][w], es[0][0] if es else ""
    want = TYPE.get(want or "", None)
    es = [e for e in es if want and e[0] in want] + [e for e in es if not (want and e[0] in want)]
    got, kind = [], ""
    for e in es:
        if kind and {kind, e[0]} - {"verb", "auxiliary", "reflexive"} and e[0] != kind: break
        m = short(e[1])
        if not m or re.match(r"((alternative|obsolete|abbreviation|plural|feminine|masculine|female|misspelling|synonym|pluriel|féminin|variante|forme)\b.* (of|de|du)\b|used |forms |indicates |the name of)", m, re.I): continue
        words = lambda x: set(re.sub(r"\b(to|an?|the)\b", "", x.lower()).split(", ")) | {x.lower()}
        if any(words(m) & words(g) for g in got): continue
        if got and len(", ".join(got)) + len(m) > 26: break
        got.append(m); kind = kind or e[0]
        if len(got) == 2: break
    return ", ".join(got), kind

book = openpyxl.load_workbook(SHEET, read_only=True, data_only=True)
sizes = {}
for lang, to in PAIRS:
    pair = f"{lang}-{to}"; D = load(pair); low = {}
    for w in D: low.setdefault(w.lower(), w)
    sheet = [(str(r[0]).strip(), r[1], r[2]) for r in book[f"{NAMES[lang]} CEFR"].iter_rows(min_row=2, values_only=True) if r[0]]
    own = {re.split(r"\s*[/,]\s*", w)[0].lower() for w, _, _ in sheet}
    freq = [l.split() for l in open(f"{FREQ}/{lang}/{lang}_50k.txt", encoding="utf-8")]
    core = set(CORE[lang].split())
    def base(w):
        k = w.lower()
        if k in FIX.get("base-" + lang, {}): return FIX["base-" + lang][k]
        b = simplemma.lemmatize(k, lang)
        if lang in ("es", "it"):  # "niñas" is "niña", a word of its own, not "niño"
            one = k[:-1] if lang == "es" and k.endswith("s") else k
            if one.endswith("a") and b.lower() != one and one in D and D[one][0][0] == "noun" and b in D and D[b][0][0] == "noun": return one
        b = b if b.lower() in low else simplemma.lemmatize(b, lang)
        if b in core: return b
        if lang == "en" and b.lower() in low and b != k and k not in own: return low[b.lower()]
        if k in low and (k in own or b.lower() not in low): return low[k]
        return low.get(b.lower())
    lemmas, forms, seen = {}, {}, collections.Counter()
    RUDE = set(RUDES[lang].split())
    def put(b, want=None):
        if b in lemmas: return bool(lemmas[b][0])
        m, kind = meaning(b, D.get(b, []), want, pair); lemmas[b] = [m, kind]
        return bool(m)
    lists, used, dropped = {}, set(), []
    for w, want, lv in sheet:
        w = re.split(r"\s*[/,]\s*", w)[0]
        if lang == "fr": w = re.sub("oe(?=[^éèluxy]|u)", "œ", w) if w.lower() not in low else w
        fixed = FIX["base-" + lang].get(w.lower())
        b = fixed or (w if w in D else low.get(w.lower())) or (None if " " in w else base(w))
        if b and w[0].islower() and b[0].isupper() and b.lower() in D: b = b.lower()
        if not b and lang == "en" and re.match(r"^[A-Za-z][\w .'-]*$", w): b = w
        if not b or b.lower() in RUDE or (len(b) == 1 and b.lower() not in "aàyeèioóúi") : dropped.append(w); continue
        if b.lower() in used: continue
        if not put(b, want) and lang != "en": dropped.append(w); continue
        used.add(b.lower()); lists.setdefault(lv.lower(), []).append([b, lemmas[b][0]])
    for w, n in freq:
        k = KEY(w)
        if not k or k != w or not re.match(r"^[^\W\d_]+(-[^\W\d_]+)*$", k): continue
        b = base(k)
        if not b or not put(b): continue
        if len(forms) < 30000 and k != KEY(b): forms[k] = b
        if b.lower() not in RUDE and not (len(b) == 1 and b.lower() not in "aàyeèioóúi") and not (b[0].isupper() and lang != "en") and lemmas[b][1] != "name": seen[b] += int(n)
    # Everything else the dictionary knows, for the database only: rarer words, and every form of the main words.
    rest, top = {}, {b for b, _ in seen.most_common(8000 if lang == "fr" else 3000)}
    for w in D:
        if re.match(r"^[^\W\d_]+(['’-][^\W\d_]+)*$", w) and (w not in lemmas or not lemmas[w][0]) and (w[0].islower() or lang == "en"):
            m, kind = meaning(w, D[w], None, pair)
            if m: rest[w] = [m, kind]
    more, tsv = {}, f"{VZ}/{dict(fr='French', es='Spanish', it='Italian').get(lang, '-')}-English Wiktionary dictionary.tsv"
    if os.path.exists(tsv):
        for line in open(tsv, encoding="utf-8"):
            fs = line.split("\t")[0].split("|")
            if fs[0] in top:
                for f in fs[1:]:
                    f = f.lower()
                    if re.match(r"^[^\W\d_]{2,}$", f) and f not in forms and f.lower() not in low: more.setdefault(f, fs[0])
    lemmas = {w: x for w, x in lemmas.items() if x[0]}
    forms = {f: b for f, b in forms.items() if b in lemmas}
    json.dump({"v": 2, "from": lang, "to": to, "source": "Wiktionary contributors (CC BY-SA 4.0), via kaikki.org and Langle. Order: FrequencyWords (CC BY-SA 4.0).", "lemmas": lemmas, "forms": forms}, open(f"public/dict/{pair}.v2.json", "w"), ensure_ascii=False, separators=(",", ":"))
    rows = {}
    for w, x in {**rest, **lemmas}.items(): rows[DKEY(w)] = [w, x[0], x[1]]
    for f, b in {**more, **forms}.items():
        if b in lemmas: rows[DKEY(f)] = [b, lemmas[b][0], lemmas[b][1]]
    rank = {b: i for i, (b, _) in enumerate(seen.most_common(3000), 1)}  # 1 = most used; only on the base word
    rows = [[k, *v, rank.get(v[0]) if k == DKEY(v[0]) else None] for k, v in rows.items() if k]
    os.makedirs(DB, exist_ok=True)
    for i in range(0, len(rows), 15000): json.dump(rows[i:i + 15000], open(f"{DB}/{pair}-{i // 15000}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(pair, "database rows", len(rows), "files", -(-len(rows) // 15000))
    print(pair, "base words", len(lemmas), "forms", len(forms), "dropped from levels", len(dropped), dropped[:30])
    if (lang, to) in (("fr", "en"), ("es", "en"), ("it", "en"), ("en", "fr")):
        if lang != "fr": lists["common"] = [[b, lemmas[b][0]] for b, _ in seen.most_common(3000)]
        else:
            c = []
            for r in book["Français common words"].iter_rows(min_row=2, values_only=True):
                b = base(str(r[1])); b = FIX["base-fr"].get(str(r[1]).lower()) or low.get(str(r[1]).lower()) or b
                if b and b.lower() not in RUDE and (len(b) > 1 or b in "aày") and put(b) and [b, lemmas[b][0]] not in c: c.append([b, lemmas[b][0]])
                if len(c) == 3000: break
            lists["common"] = c
        # English learners don't all share a language, so the English lists carry no meaning: it's shown in theirs.
        for lv, x in lists.items(): json.dump([[w, "" if lang == "en" else m] for w, m in x], open(f"src/data/lists/{lang}-{lv}.json", "w"), ensure_ascii=False, separators=(",", ":"))
        sizes[lang] = [len(lists.get(l, [])) for l in ("a1", "a2", "b1", "b2", "c1", "c2")]
        if os.environ.get("SHOW"): print(" | ".join(f"{w}={m}" for w, m in lists["common"][:170])); print("  A1:", " | ".join(f"{w}={m}" for w, m in lists["a1"][:20]))
print(json.dumps(sizes))
