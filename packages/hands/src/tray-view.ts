// What it is for on the screen: contract_a8cbe313e925 (docs/screen-language.md, ADR-0058).
import type { Weather, WeatherSetting } from "@little-forest/meadow/meadow";

import { trayPicture } from "./tray-pictures.ts";
import type { TrayButton } from "./tray.ts";

// Her control on the page: the weather's switch, laid in the top-left corner where the tray's layout puts it, out from the
// corner on a bright, round-cornered card, showing held sun or rain, or the circling sun and cloud of natural weather.
// It never takes a touch itself (the canvas's tap reader reads every touch, and the tray's hit test decides), so the
// forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The weather now and whether the switch is holding it, on its switch.
  show(sky: Weather, held: boolean): void;
  // Shows or hides the tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

// The switch's card, by its setting.
const SWITCH_CARD: Record<WeatherSetting, string> = { clear: "rgba(255, 246, 200, 0.95)", rain: "rgba(72, 98, 130, 0.92)", auto: "rgba(218, 239, 199, 0.95)" };

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const button = document.createElement("div");
  tray.append(button);
  let sky: WeatherSetting | undefined;
  let actual: Weather = "clear";
  let held = false;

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
      this.show(actual, held);
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(now, keep) {
      actual = now;
      held = keep;
      const setting = keep ? now : "auto";
      if (setting === sky) return;
      sky = setting;
      button.dataset.weather = sky;
      button.innerHTML = trayPicture(sky);
      button.style.background = SWITCH_CARD[sky];
    },
  };
}
