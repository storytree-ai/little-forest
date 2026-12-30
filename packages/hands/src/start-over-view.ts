// What it is for on the screen: contract_1f5b2249d222 (docs/screen-language.md, ADR-0058).
import { startOverPicture, type StartOverButton } from "./start-over.ts";

// The start-over picture on the page: laid where startOverButton puts it, fading in once dusk has fallen and breathing
// gently (a slow swell and settle) so her eye finds it. It never takes a touch itself (the canvas's tap reader reads
// every touch, and startOverFirst decides).
export interface StartOverView {
  place(button: StartOverButton): void;
  show(shown: boolean): void;
}

export function mountStartOver(parent: HTMLElement): StartOverView {
  const style = document.createElement("style");
  style.textContent = "@keyframes little-forest-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}";
  parent.append(style);
  const picture = document.createElement("div");
  picture.dataset.startOver = "";
  picture.innerHTML = startOverPicture();
  picture.style.cssText =
    "position:fixed;pointer-events:none;opacity:0;visibility:hidden;transition:opacity 1.2s,visibility 1.2s;animation:little-forest-breathe 2.6s ease-in-out infinite;filter:drop-shadow(0 0 18px rgba(255,226,140,0.8));";
  parent.append(picture);
  let shown = false;
  return {
    place({ x, y, size }) {
      Object.assign(picture.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
    },
    show(on) {
      if (on === shown) return;
      shown = on;
      picture.dataset.shown = String(on);
      picture.style.opacity = on ? "1" : "0";
      picture.style.visibility = on ? "visible" : "hidden";
    },
  };
}
