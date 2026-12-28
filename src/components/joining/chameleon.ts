// The chameleon as strips of small pictures (public/chameleon). No live 3D, so nothing runs while he is still.
// Rowan chose these moves and timings (28 Dec 2026): keep them as they are.
// Each strip: top row = the picture with white skin, bottom row = where the skin is.
const W = 200, H = 226, HEX = { green: "#3BDE68", red: "#FF4A3F", orange: "#FF9512", gold: "#FFDC50" };
export type Colour = "green" | "red" | "orange" | "gold";
export type Move = "Eat" | "Jump" | "Spin" | "Fly" | "Bounce" | "Clicked" | "Walk";

export function makeCham(canvas: HTMLCanvasElement, base = "/chameleon/") {
  const DPR = 1.5, ctx = canvas.getContext("2d")!, paint = document.createElement("canvas"), p = paint.getContext("2d")!;
  canvas.width = paint.width = W * DPR; canvas.height = paint.height = H * DPR;
  const strips: Record<string, Promise<HTMLImageElement>> = {}, load = (n: string) => strips[n] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + n + ".webp"; });
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  let from: Colour = "green", to: Colour = "green", job = 0;
  function draw(img: HTMLImageElement, f: number, wash: number) {
    const w = canvas.width, h = canvas.height;
    // The new colour washes over him from nose to tail.
    const g = p.createLinearGradient(w, 0, 0, 0), a = Math.max(0, Math.min(1, wash * 1.3 - .3)), b = Math.max(a, Math.min(1, wash * 1.3));
    g.addColorStop(a, HEX[to]); g.addColorStop(b, wash >= 1 ? HEX[to] : HEX[from]);
    p.globalCompositeOperation = "source-over"; p.clearRect(0, 0, w, h); p.fillStyle = g; p.fillRect(0, 0, w, h);
    p.globalCompositeOperation = "destination-in"; p.drawImage(img, f * W, H, W, H, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, w, h); ctx.drawImage(img, f * W, 0, W, H, 0, 0, w, h);
    ctx.globalCompositeOperation = "multiply"; ctx.drawImage(paint, 0, 0); ctx.globalCompositeOperation = "source-over";
  }
  /** play(["Jump","Spin"], "green"): each move once or `times`, then he is still. */
  async function play(moves: Move | Move[], col?: Colour | null, times = 1) {
    const me = ++job, names = ([] as Move[]).concat(moves); from = to; if (col) to = col;
    const rest = await load("Idle"), clips = calm ? [] : await Promise.all(names.map(load)); if (me !== job) return;
    const list = clips.flatMap((c) => Array(times).fill(c)), MOVE = 640, WASH = calm || from === to ? 0 : 520, end = Math.max(list.length * MOVE, WASH);
    if (end) await new Promise<void>((done) => { let t0 = 0, seen = -1;
      const tick = (t: number) => { if (me !== job) return done(); t0 ||= t; const e = t - t0; if (e >= end) return done();
        const k = Math.floor(e / MOVE), s = list[k], f = s ? Math.floor((e % MOVE) / MOVE * 16) : 0, key = Math.floor(e / 40);
        if (key !== seen) { seen = key; draw(s || rest, f, WASH ? Math.min(1, e / WASH) : 1); }
        requestAnimationFrame(tick); };
      requestAnimationFrame(tick); });
    if (me === job) { from = to; draw(rest, 0, 1); }
  }
  const ready = play([], "green");
  return { play, ready, preload: (l: Move[]) => l.forEach((n) => void load(n)), stop: () => { job++; } };
}
