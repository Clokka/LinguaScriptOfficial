// Save a text file. In a browser it downloads. The phone app is a window onto this site and ignores downloads,
// so there the app is asked to open Android's share box instead (mobile/app/index.tsx, "save-file").
import type { SiteToAppMessage } from "@linguascript/core/bridge";

/** "app-too-old": this version of the app can't save files yet, so nothing was saved. Say so, never "Exported". */
export function saveFile(name: string, text: string, mime: string): Promise<"saved" | "app-too-old"> {
  const app = (window as Window & { ReactNativeWebView?: { postMessage(s: string): void } }).ReactNativeWebView;
  if (!app) {
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return Promise.resolve("saved");
  }
  return new Promise((resolve, reject) => {
    const done = (e: Event) => {
      window.removeEventListener("ls:file", done); clearTimeout(t);
      if ((e as CustomEvent).detail?.ok) resolve("saved"); else reject(new Error("The app couldn't write the file"));
    };
    const t = window.setTimeout(() => { window.removeEventListener("ls:file", done); resolve("app-too-old"); }, 2500);
    window.addEventListener("ls:file", done);
    app.postMessage(JSON.stringify({ type: "save-file", name, text, mime } satisfies SiteToAppMessage));
  });
}
