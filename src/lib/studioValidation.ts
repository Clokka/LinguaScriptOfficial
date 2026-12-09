export interface StudioCaption {
  start: number;
  end: number;
  text: string;
  translation: string;
}

/** Studio colours reflect saved flashcards, not frequency-based guesses. */
export function studioWordColour<T extends string>(colours: ReadonlyMap<string, T> | undefined, key: string): T | "red" {
  return colours?.get(key) ?? "red";
}

/** Export only complete, timed dual lines; never silently make a single-language video. */
export function requireDualCaptions(lines: StudioCaption[]): StudioCaption[] {
  const spoken = lines.filter((line) => line.text.trim());
  if (!spoken.length) throw new Error("Add subtitles before making your video.");
  if (spoken.some((line) => !line.translation.trim())) {
    throw new Error("Some translations are missing. Fill them in or try making your video again.");
  }
  if (spoken.some((line) => !Number.isFinite(line.start) || !Number.isFinite(line.end) || line.start < 0 || line.end <= line.start)) {
    throw new Error("A subtitle has invalid timing. Make the subtitles again.");
  }
  return spoken;
}

export function parseVideoLink(value: string): URL {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a complete HTTPS video-file link."); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Enter a complete HTTPS video-file link without login details.");
  return url;
}

export function acceptsVideoFile(type: string, pathname: string): boolean {
  const mime = type.split(";")[0].trim().toLowerCase();
  return mime.startsWith("video/") || ((!mime || mime === "application/octet-stream") && /\.(mp4|webm|mov|m4v)$/i.test(pathname));
}