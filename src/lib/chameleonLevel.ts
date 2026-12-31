/** The learner's chameleon shows their level: red A1–A2, orange B1–B2, green only at C1–C2. */
export type LevelColour = "red" | "orange" | "green";
export const LEVELS6 = ["a1", "a2", "b1", "b2", "c1", "c2"] as const;
export const LEVEL_HEX: Record<LevelColour, string> = { red: "#FF3B30", orange: "#FF8A00", green: "#34C759" };

export const cleanLevel = (l?: string | null) => LEVELS6.find((x) => (l || "").toLowerCase().startsWith(x)) ?? "a1";
export const levelColour = (l?: string | null): LevelColour => { const c = cleanLevel(l)[0]; return c === "c" ? "green" : c === "b" ? "orange" : "red"; };

/** The name of a language, the way its own speakers write it. */
export const ownName = (code: string) => {
  try { const n = new Intl.DisplayNames([code], { type: "language" }).of(code) || code; return n[0].toLocaleUpperCase(code) + n.slice(1); } catch { return code.toUpperCase(); }
};
