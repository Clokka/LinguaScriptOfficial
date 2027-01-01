/** Petals and stars falling, for a gift. Never red, orange, green or gold: those colours are for words. */
export async function petals() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const confetti = (await import("canvas-confetti")).default;
    const drop = (x: number) => confetti({ particleCount: 26, angle: 270, spread: 70, startVelocity: 14, gravity: 0.55, ticks: 320, drift: x < 0.5 ? 0.3 : -0.3, scalar: 1.25, origin: { x, y: -0.08 }, shapes: ["circle", "star"], colors: ["#FF9CC4", "#FFD0E2", "#FFFFFF", "#E77CAE"] });
    drop(0.2); drop(0.8);
    window.setTimeout(() => drop(0.5), 350);
  } catch { /* only for show */ }
}
