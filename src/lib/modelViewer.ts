import type * as React from "react";

/**
 * Loads Google's <model-viewer> (3D pets) only when a page actually shows
 * one. It used to sit in index.html — twice — so every visitor downloaded
 * ~1 MB of 3D code before seeing anything.
 */
const SRC = "https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js";

let loading = false;

export function ensureModelViewer() {
  if (loading || typeof document === "undefined" || customElements.get("model-viewer")) return;
  loading = true;
  const s = document.createElement("script");
  s.type = "module";
  s.src = SRC;
  document.head.appendChild(s);
}

// Declare model-viewer as a valid JSX element
declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          alt?: string;
          "auto-rotate"?: boolean | string;
          "camera-controls"?: boolean | string;
          "animation-name"?: string;
          autoplay?: boolean | string;
          "shadow-intensity"?: string;
          "environment-image"?: string;
          exposure?: string;
          "rotation-per-second"?: string;
          "field-of-view"?: string;
          "min-camera-orbit"?: string;
          "max-camera-orbit"?: string;
        },
        HTMLElement
      >;
    }
  }
}
