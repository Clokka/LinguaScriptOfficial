// The three new joining flows, as Rowan approved them in "Joining flows 3" (28 Dec 2026).
//   goal   3B: pick a goal, then learn one line for it
//   try    3A: catch one word first, then pick a goal
//   swipe  3C: four cards that each do something
// Plain DOM on purpose: the chameleon's canvas moves from screen to screen without being redrawn.
import { makeCham, type Colour, type Move } from "./chameleon";
import { CHOICES, GOAL_TEXT, LANGS, type GoalId, type Lang, type Pair, type Word } from "./words";

export type FlowId = "goal" | "try" | "swipe";
export interface Answers { language: string; goal: GoalId; goalText: string; wordGoal: number }
export interface Hooks {
  onWord(w: Word, language: string, context: string): void;
  onStep(name: string, language: string | null): void;
  /** A language these flows have no words for yet: carry on in the usual onboarding. */
  onOther(language: string): void;
  onDone(a: Answers, next: "account" | "later"): void;
}
type Kid = Node | string | null | undefined;
type Attrs = Record<string, unknown>;

const el = <K extends keyof HTMLElementTagNameMap>(t: K, a: Attrs = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(a)) {
    if (k.startsWith("on") || ["className", "disabled", "hidden"].includes(k)) (e as unknown as Attrs)[k] = v;
    else e.setAttribute(k, String(v));
  }
  e.append(...kids.filter((x): x is Node | string => x != null));
  return e;
};
const press = (b: Element, on: boolean) => b.setAttribute("aria-pressed", String(on));
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

// Our own drawings. Nothing here comes from the learner.
const CAFE = `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="#F7C99B"/><rect x="26" y="18" width="112" height="86" rx="12" fill="#BDE6F5"/><path d="M26 84q28-24 56-8t56-12v28a12 12 0 0 1-12 12H38a12 12 0 0 1-12-12Z" fill="#8CCB8A"/><path d="M82 18v86M26 60h112" stroke="#fff" stroke-width="6"/><path d="M214 0v30" stroke="#7A4B2B" stroke-width="4"/><path d="M186 52q28-44 56 0Z" fill="#E2574C"/><rect y="138" width="320" height="62" fill="#A9683C"/><ellipse cx="214" cy="132" rx="48" ry="9" fill="#fff"/><path d="M180 88h66v16q0 26-33 26t-33-26Z" fill="#fff"/><path d="M246 94q22-2 19 13t-24 11" fill="none" stroke="#fff" stroke-width="7"/><ellipse cx="213" cy="89" rx="33" ry="6" fill="#6B3E22"/><path d="M200 76q-7-10 0-18t0-16M220 76q-7-10 0-18t0-16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/></svg>`;
const ROOM = `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="#CFE3F7"/><rect y="138" width="320" height="62" fill="#C08A55"/><rect x="28" y="26" width="98" height="72" rx="10" fill="#2F6B4F"/><path d="M42 48h50M42 64h66M42 80h36" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="258" cy="48" r="24" fill="#fff"/><path d="M258 34v15l10 7" stroke="#12261A" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M146 130q34-20 62-4q28-16 62 4v-46q-34-18-62-2q-28-16-62 2Z" fill="#fff"/><path d="M208 82v44" stroke="#C9D6CD" stroke-width="4"/><path d="M160 96h34M160 108h28M222 96h34M222 108h26" stroke="#9FB3A6" stroke-width="4" stroke-linecap="round"/></svg>`;
const ICON: Record<string, string> = {
  coffee: `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M10 22h32v12q0 14-16 14T10 34Z" fill="#E2574C"/><path d="M42 26q12-1 10 7t-13 6" fill="none" stroke="#E2574C" stroke-width="4"/><path d="M20 16q-4-5 0-10M31 16q-4-5 0-10" stroke="#9FB3A6" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  water: `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M16 10h28l-4 42H20Z" fill="#CFEAF7"/><path d="M18 24h24l-3 28H21Z" fill="#5CB6E8"/></svg>`,
  bread: `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 38q-4-18 22-20t24 18q-2 12-22 12T8 38Z" fill="#E3A857"/><path d="M20 26l5 9M31 23l4 9M42 25l2 8" stroke="#A9683C" stroke-width="4" stroke-linecap="round"/></svg>`,
};
const BACK = `<svg width="20" height="20" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4L7 11L14 18" stroke="#12261A" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const bare = (w: string) => w.replace(/[.,。、]/g, "");
/** "café" and "un café" are one word to the learner. */
const core = (w: string) => bare(w).toLowerCase().replace(/^(un|une|una|le|la|el) |^l’/, "").replace(/(を|が|は)$/, "");

export function mountJoining(root: HTMLElement, flow: FlowId, hooks: Hooks, signedIn: boolean) {
  const S = el("section", { className: "s", "aria-live": "polite" });
  root.append(S);
  const cv = el("canvas", { className: "cham", role: "img", "aria-label": "The chameleon" });
  const ch = makeCham(cv);
  void ch.ready.then(() => ch.preload(["Eat", "Jump", "Bounce", "Walk"])).catch(() => { /* he just doesn't show */ });

  let i = 0, code = "fr", goal: GoalId = "travel", ownGoal = "", perDay = 5, run = 0;
  let saved = new Map<string, Word>(), bubble: HTMLElement | null = null;
  const L = (): Lang => LANGS[code];
  const G = () => L().goals[goal === "own" ? "speak" : goal];
  const T = () => GOAL_TEXT[goal];

  const later = (f: () => void, ms: number) => { const r = run; window.setTimeout(() => { if (r === run) f(); }, ms); };
  const fl = (t: string, cls = "") => el("span", { lang: code, translate: "no", className: cls }, t);
  const say = (a: Pair | null) => bubble?.replaceChildren(...(a ? [fl(a[0]), el("small", {}, a[1])] : []));
  const act = (mv: Move | Move[], col?: Colour | null, words?: Pair | null, times = 1) => { if (words !== undefined) say(words); void ch.play(mv, col, times).catch(() => {}); };
  const pet = (cls = "", top = 0) => { bubble = el("div", { className: "say" }); return el("div", { className: `pet ${cls}`, style: top ? `margin-top:${top}px` : "" }, bubble, cv); };
  const btn = (t: string, f: () => void, off = false) => el("button", { className: "go", type: "button", onclick: f, disabled: off }, t);
  const end = (...k: Kid[]) => el("div", { className: "end" }, ...k);
  const h = (t: string) => el("h1", {}, t), p = (t: string) => el("p", { className: "t" }, t);
  const head = (t: string, s = "") => { const a = h(t), b = p(s); return { a, b, set: (x: string, y = "") => { a.textContent = x; b.textContent = y; } }; };
  const film = (svg: string, ...sub: Kid[]) => { const d = el("div", { className: "film" }); d.innerHTML = svg; d.append(el("div", { className: "sub", lang: code, translate: "no" }, ...sub)); return d; };
  const next = () => { hooks.onStep(steps[i][0], i >= langAt ? code : null); i++; draw(); };
  const keep = (w: Word, context: string) => { const k = core(w[0]); if (saved.has(k)) return; saved.set(k, w); hooks.onWord([bare(w[0]), w[1], w[2]], code, context); };

  /** The word flies to his mouth, then he eats it. */
  const feed = (from: HTMLElement, word: string, done: () => void) => {
    const a = from.getBoundingClientRect(), b = cv.getBoundingClientRect(), f = el("b", { className: "k red fly", lang: code, style: `left:${a.left}px;top:${a.top}px` }, bare(word));
    root.append(f);
    const r = run, fin = () => { f.remove(); if (r === run) done(); };
    if (calm() || !f.animate) return fin();
    const x = b.left + b.width * .78 - a.left - f.offsetWidth / 2, y = b.top + b.height * .62 - a.top;
    f.animate([{ transform: "none" }, { transform: `translate(${x * .5}px,${y * .5 - 46}px) scale(1.12)`, offset: .5 }, { transform: `translate(${x}px,${y}px) scale(.25)` }], { duration: 460, easing: "ease-in" }).onfinish = fin;
  };

  /* ---------- screens every flow uses ---------- */
  const language = () => {
    later(() => act([], "green", ["laquelle ?", "which one?"]), 0);
    const z = pet("", 34);
    return [h("Which language are you learning?"), el("div", { className: "langs" }, ...CHOICES.map(([c, n]) => el("button", { type: "button", lang: c, translate: "no", onclick: () => { if (!LANGS[c]) { hooks.onStep("language", c); return hooks.onOther(c); } code = c; saved = new Map(); next(); } }, n))), z];
  };
  const pickGoal = () => {
    const b = btn("Next", () => { ownGoal = own.value.trim(); next(); }, true);
    const own = el("input", { className: "own", placeholder: "I want to…", maxlength: 80, "aria-label": "Your own goal", hidden: true });
    const list = (Object.keys(GOAL_TEXT) as GoalId[]).map((k) => {
      const g = GOAL_TEXT[k], c = el("button", { className: "w", type: "button", "aria-pressed": "false", onclick: () => {
        goal = k; list.forEach((x) => press(x, x === c)); own.hidden = k !== "own"; if (k === "own") own.focus({ preventScroll: true });
        b.disabled = false; act("Bounce", null, k === "own" ? L().tell : G().say);
      } }, el("b", {}, g.t), el("span", {}, g.d.replace("EXAM", L().exam)));
      return c;
    });
    bubble = p("You can change this later.");
    later(() => act([], "green"), 0);
    return [el("div", { className: "pet gh" }, el("div", {}, h(`Why are you learning ${L().en}?`), bubble), cv), el("div", { className: "st" }, ...list, own), end(b)];
  };
  const first5 = () => {
    let n = 0; const H = head(`Your first 5 words to ${T().do}`, "Tap each one to save it."), P = pet(), b = btn("Keep my words", next, true);
    void ch.preload(["Spin", "Clicked"]);
    const rows = G().five.map((w) => {
      const k = el("b", { className: "k", lang: code, translate: "no" }, w[0]), r = el("button", { className: "w row", type: "button", onclick: () => {
        if (r.dataset.on) return; r.dataset.on = "1"; n++; k.classList.add("red"); keep(w, w[0]); const last = n === 5;
        feed(k, w[0], () => { act(last ? ["Eat", "Bounce", "Spin", "Clicked"] : "Eat", "red", last ? L().bubble.go : L().bubble.yum); });
        if (last) { H.set("He ate all 5", T().use); b.disabled = false; }
      } }, k, el("span", {}, w[1], w[2] ? el("small", { className: "read" }, w[2]) : null));
      return r;
    });
    later(() => act([], "green"), 0);
    return [H.a, H.b, el("div", { className: "st", style: "gap:7px;margin-top:12px" }, ...rows), P, end(b)];
  };
  const answers = (): Answers => ({ language: code, goal, goalText: goal === "own" ? ownGoal : GOAL_TEXT[goal].t, wordGoal: perDay });
  const account = () => {
    const n = saved.size; later(() => act("Walk", null, L().bubble.keep), 60);
    if (signedIn) return [h(n ? `Your ${n} words are saved` : "You’re ready"), p("They’ll be in your flashcards."), pet("in", 40), end(btn("Find something to watch", () => hooks.onDone(answers(), "later")))];
    return [h(n ? `Keep your ${n} words` : "Make your account"), p("They’ll be here when you come back tomorrow. An account is free."), pet("in", 40),
      end(btn(n ? "Keep my words" : "Make my account", () => hooks.onDone(answers(), "account")), el("button", { className: "lite", type: "button", onclick: () => hooks.onDone(answers(), "later") }, "Maybe later"))];
  };

  /* ---------- 3A. Try first ---------- */
  const tryFlow = (): [string, () => Kid[]][] => [
    ["hello", () => { later(() => act("Walk", "green", ["salut !", "hi!"]), 60); return [pet("big in", 34), h("Learn a language from what you watch"), p("Try it with one line from a film. You don’t need to know any of the language."), end(btn("Show me", next))]; }],
    ["language", language],
    ["tap", () => {
      const t = L().try, H = head("Tap the glowing word"), P = pet("", 10), E = end(); let m: HTMLElement | null = null;
      const w = el("button", { className: "x tap", type: "button", onclick: () => {
        if (m) return; w.classList.remove("tap"); H.set("You can save it", "The meaning shows straight away.");
        const s = btn("Save", () => { s.disabled = true; w.classList.add("red"); keep(t.word, t.before + t.word[0] + t.after); feed(w, t.word[0], () => { act("Eat", "red", L().bubble.yum); H.set("A new word is red", "He keeps it safe for you."); m?.remove(); E.append(btn("Next", next)); }); });
        m = el("div", { className: "mean" }, el("div", {}, el("b", { lang: code, translate: "no" }, t.word[0]), el("span", {}, t.word[1] + (t.word[2] ? ` · ${t.word[2]}` : ""))), s); f.after(m);
      } }, t.word[0]);
      const f = film(CAFE, t.before, w, t.after); later(() => act([], "green"), 0); return [H.a, H.b, f, P, E];
    }],
    ["remember", () => {
      const t = L().try, H = head("What does it mean?"), E = end(), P = pet(), k = el("b", { className: "k red", lang: code, translate: "no", style: "font-size:34px;padding:8px 24px 12px;border-radius:20px" }, t.word[0]);
      const o = el("div", { className: "opts" }, ...[t.wrong[0], t.word[1], t.wrong[1]].map((x) => { const b = el("button", { type: "button", onclick: () => { if (x !== t.word[1]) { b.classList.add("no"); return; } o.remove(); k.className = "k orange"; act([], "orange", L().bubble.right); H.set("You remembered, so it’s orange", "Orange words are the ones you’re learning."); E.append(btn("Next", next)); } }, x); return b; }));
      later(() => act([], "red"), 0); return [H.a, H.b, el("div", { style: "text-align:center;margin-top:20px" }, k), P, o, E];
    }],
    ["again", () => {
      const t = L().try, H = head("Here it is again", "What is she asking for?"), P = pet(), E = end(), w = el("span", { className: "x orange" }, t.again[1]);
      const o = el("div", { className: "opts two" }, ...["water", "coffee", "bread"].map((x) => { const b = el("button", { type: "button", "aria-label": x, onclick: () => { if (x !== "coffee") { b.classList.add("no"); return; } o.remove(); w.className = "x green"; act("Jump", "green", L().bubble.there); H.set("Now it’s green", "For real, a word needs a few more days of practice."); E.append(btn("Next", next)); } }); b.innerHTML = ICON[x]; return b; }));
      later(() => act([], "orange"), 0); return [H.a, H.b, film(CAFE, t.again[0], w, t.again[2]), P, o, E];
    }],
    ["how", () => {
      const w = L().try.word[0], R = (c: Colour, t: string, d: string) => el("button", { className: "w row", type: "button", onclick: () => act(c === "red" ? "Eat" : c === "orange" ? [] : "Jump", c) }, el("b", { className: `k ${c}`, lang: code, translate: "no" }, w), el("div", {}, el("b", {}, t), el("span", { style: "font-size:15px" }, d)));
      later(() => act("Bounce", "green", L().bubble.all), 60);
      return [h("That’s how LinguaScript works"), p("Tap a colour to see him change."), el("div", { className: "st" }, R("red", "New", "You just saved it"), R("orange", "Learning", "You’re getting there"), R("green", "Known", "You’ll spot it in films")), pet("", 14), p("On a laptop it works on Netflix and YouTube too."), end(btn("Choose my goal", next))];
    }],
    ["goal", pickGoal], ["first5", first5], ["account", account],
  ];

  /* ---------- 3B. Goal first ---------- */
  const goalFlow = (): [string, () => Kid[]][] => [
    ["language", language], ["goal", pickGoal],
    ["watch", () => {
      let n = 0; const H = head(`This is how we help you ${T().do}`, "You watch something. Tap the words you don’t know."), P = pet(), E = end(), mb = el("b", { lang: code, translate: "no" }, "…"), ms = el("span", {}, "…"), m = el("div", { className: "mean", style: "visibility:hidden" }, el("div", {}, mb, ms));
      const ws = G().line.map((w) => { const b = el("button", { className: "x tap", type: "button", onclick: () => {
        if (b.dataset.on) return; b.dataset.on = "1"; b.classList.remove("tap"); b.classList.add("red"); n++; keep(w, G().line.map((x) => x[0]).join(code === "ja" ? "" : " "));
        m.style.visibility = "visible"; mb.textContent = bare(w[0]); ms.textContent = w[1] + (w[2] ? ` · ${w[2]}` : ""); const last = n === 3;
        feed(b, w[0], () => act("Eat", "red", L().bubble.yum));
        if (last) { H.set("Red means new", "He’s keeping your words for you."); E.append(btn("Practise them", next)); }
      } }, w[0]); return b; });
      later(() => act([], "green"), 0); return [H.a, H.b, film(goal === "travel" ? CAFE : ROOM, ...ws), m, P, E];
    }],
    ["build", () => {
      let at = 0; void ch.preload(["Fly"]); const l = G().line, H = head("Now build the line", G().en), P = pet("", 20), E = end(), box = el("div", { className: "line", lang: code, translate: "no" });
      const chips = el("div", { className: "chips", lang: code, translate: "no" }, ...[2, 0, 1].map((j) => { const b = el("button", { className: "k red", type: "button", onclick: () => {
        if (j !== at) { b.classList.add("no"); return say(L().bubble.notYet); }
        chips.querySelectorAll(".no").forEach((x) => x.classList.remove("no")); b.style.visibility = "hidden"; b.disabled = true; box.append(el("b", { className: "k orange" }, l[j][0])); at++;
        if (at === 1) act([], "orange", null);
        if (at === 3) { act("Fly", "orange", L().bubble.nice, 2); H.set("You made a LinguaScript", "It’s a line you can really use. Orange means you’re learning it."); chips.remove(); E.append(btn("See it in the film", next)); }
      } }, l[j][0]); return b; }));
      later(() => act([], "red"), 0); return [H.a, H.b, box, chips, P, E];
    }],
    ["green", () => {
      const H = head("Here’s your line again", "Tap play."), P = pet("", 14), E = end(), ws = G().line.map(([w]) => el("span", { className: "x orange", style: "visibility:hidden" }, w));
      const b = btn("Play", () => { b.remove(); ws.forEach((w, j) => later(() => { w.style.visibility = ""; later(() => { w.className = "x green"; if (j === 0) act([], "green", null); if (j === 2) { act("Jump", "green", L().bubble.there); H.set("The whole line is green", "Green means you know it. For real, that takes a few more days."); E.append(btn("Next", next)); } }, 420); }, 350 + j * 700)); });
      E.append(b); later(() => act([], "orange"), 0); return [H.a, H.b, film(goal === "travel" ? CAFE : ROOM, ...ws), P, E];
    }],
    ["words_a_day", () => {
      const ns = el("div", { className: "nums" }, ...[3, 5, 10, 15].map((n) => { const b = el("button", { type: "button", "aria-pressed": String(n === perDay), onclick: () => { perDay = n; ns.querySelectorAll("button").forEach((x) => press(x, x === b)); act(n < 6 ? "Bounce" : "Spin", null, n < 6 ? L().bubble.suits : L().bubble.many); } }, String(n)); return b; }));
      later(() => act([], "green", L().bubble.howMany), 0); return [h("How many words a day?"), p("5 is a good place to start. You can change it later."), ns, pet("", 50), end(btn("See my first 5 words", next))];
    }],
    ["first5", first5], ["account", account],
  ];

  /* ---------- 3C. Swipe and play ---------- */
  const swipeFlow = (): [string, () => Kid[]][] => [
    ["hello", () => { later(() => act("Walk", "green", ["salut !", "hi!"]), 60); return [pet("big in", 34), h("Learn a language from what you already watch"), p("This is your chameleon. Tap him."), end(btn("Next", next))]; }],
    ["language", language],
    ["colours", () => {
      const CO: Colour[] = ["red", "orange", "green"], MV: (Move | Move[])[] = ["Eat", [], "Jump"], NM = ["New", "Learning", "Known"], ws = L().slider.map((w) => el("span", { className: "x red" }, w)), P = pet(); let was = 0;
      const r = el("input", { type: "range", min: 0, max: 2, step: 1, value: 0, "aria-label": "How well you know the words", "aria-valuetext": "New", oninput: () => { const v = Number(r.value); r.setAttribute("aria-valuetext", NM[v]); if (v === was) return; was = v; ws.forEach((w, j) => later(() => { w.className = `x ${CO[v]}`; }, j * 90)); act(MV[v], CO[v], [L().bubble.yum, L().bubble.right, L().bubble.there][v]); } });
      later(() => act([], "red"), 0); return [h("The colours show what you know"), p("Slide it, and watch the words and the chameleon."), film(CAFE, ...ws), r, el("div", { className: "ends" }, ...NM.map((t) => el("span", {}, t))), P, end(btn("Next", next))];
    }],
    ["save", () => {
      const H = head("Save words from anywhere you watch or read", "Tap the glowing word."), holder = el("div"), P = pet(), pics = [`<img src="/gift-demo/night.svg" alt="">`, CAFE, ROOM];
      const show = (k: number) => { const [a, w, z] = L().places[k], b = el("button", { className: "x tap", type: "button", onclick: () => { if (b.dataset.on) return; b.dataset.on = "1"; b.classList.remove("tap"); b.classList.add("red"); keep(w, a + w[0] + z); feed(b, w[0], () => act("Eat", "red", L().bubble.yum)); H.set(`You saved “${w[0]}”`, `It means “${w[1]}”.`); } }, w[0]); holder.replaceChildren(film(pics[k], a, b, z)); seg.querySelectorAll("button").forEach((x, j) => press(x, j === k)); };
      const seg = el("div", { className: "seg" }, ...["Netflix", "YouTube", "Websites"].map((t, k) => el("button", { type: "button", onclick: () => show(k) }, t))); show(0);
      later(() => act([], "green"), 0); return [H.a, H.b, seg, holder, P, el("p", { className: "t", style: "font-size:15px" }, "Netflix, YouTube and websites work on a laptop, with our free Chrome extension."), end(btn("Next", next))];
    }],
    ["back", () => {
      const H = head("He brings your words back", "It only takes a minute."), P = pet("in"), E = end(), w = el("b", { className: "k orange" }, L().house[0]), [x, y] = L().forgot;
      const o = el("div", { className: "opts", style: "grid-template-columns:1fr 1fr" }, ...["moon", "house"].map((t) => { const b = el("button", { type: "button", onclick: () => { if (t !== "house") { b.classList.add("no"); return; } o.remove(); w.className = "k green"; act("Jump", "green", L().bubble.ahYes); H.set("That one is green now", "He’ll ask you again later, so you don’t forget."); E.append(btn("Choose my goal", next)); } }, t); return b; }));
      later(() => act("Walk", "orange", L().bubble.back), 60);
      return [H.a, H.b, el("div", { className: "lock" }, el("div", { className: "h" }, "8:15"), el("div", { className: "n" }, el("small", {}, "Your chameleon"), el("span", { lang: code, translate: "no" }, x, w, y), el("small", {}, "I forgot this one. What is it?"))), P, o, E];
    }],
    ["goal", pickGoal], ["first5", first5], ["account", account],
  ];

  const steps = flow === "goal" ? goalFlow() : flow === "try" ? tryFlow() : swipeFlow();
  const langAt = steps.findIndex(([n]) => n === "language");
  function draw() {
    run++; const screen = steps[i][1], b = el("i", { style: `width:${(i + 1) / steps.length * 100}%` });
    const back = el("button", { type: "button", "aria-label": "Back", onclick: () => { i = Math.max(0, i - 1); draw(); }, style: i ? "" : "visibility:hidden" }); back.innerHTML = BACK;
    // Skipping still needs a language, so it is only there once one is picked.
    const skip = i > langAt && i < steps.length - 1 ? el("button", { type: "button", className: "skip", onclick: () => { i = steps.length - 1; draw(); } }, "Skip") : null;
    S.replaceChildren(el("div", { className: "top" }, back, el("div", { className: "bar" }, b), skip), ...(screen().filter(Boolean) as Node[]));
    window.scrollTo(0, 0);
  }
  S.addEventListener("click", (e) => { const t = e.target as Element; if (t.closest(".pet") && !t.closest("button")) act("Bounce", null, i > langAt ? L().bubble.yes : ["oui ?", "yes?"]); });
  draw();
  return () => { run++; ch.stop(); root.replaceChildren(); };
}
