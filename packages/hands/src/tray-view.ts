import type { Weather } from "@little-forest/meadow/meadow";

import { trayPicture } from "./tray-pictures.ts";
import type { TrayButton } from "./tray.ts";

// Her control on the page: the weather's switch, laid in the top-left corner where the tray's layout puts it, out from the
// corner on a bright, round-cornered card, showing the weather it is, a sun on a warm card or a rain cloud on a deep blue
// one. It never takes a touch itself (the canvas's tap reader reads every touch, and the tray's hit test decides), so the
// forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The forest's weather now, on its switch.
  show(sky: Weather): void;
  // Shows or hides the tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

// The switch's card, by the weather.
const SWITCH_CARD: Record<Weather, string> = { clear: "rgba(255, 246, 200, 0.95)", rain: "rgba(72, 98, 130, 0.92)" };

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const button = document.createElement("div");
  tray.append(button);
  let sky: Weather | undefined;

  return {
    place([weather]) {
      if (weather === undefined) return;
      const { x, y, width, height } = weather;
      const pad = Math.round(width * 0.12);
      // Rounded on the corners away from the edge it is flush against.
      Object.assign(button.style, {
        position: "absolute",
        left: `${x}px`,
        top: `${y}px`,
        width: `${width - 2 * pad}px`,
        height: `${height - 2 * pad}px`,
        padding: `${pad}px`,
        boxSizing: "content-box",
        borderRadius: `0 0 ${pad * 2}px ${pad * 2}px`,
        boxShadow: "0 0 0 4px #ffd23f inset",
        transition: "background 0.2s",
      });
      this.show(sky ?? "clear");
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(now) {
      if (now === sky) return;
      sky = now;
      button.dataset.weather = sky;
      button.innerHTML = trayPicture(sky);
      button.style.background = SWITCH_CARD[sky];
    },
  };
}
