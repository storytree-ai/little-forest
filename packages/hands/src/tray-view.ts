import type { Weather } from "@little-forest/meadow/meadow";

import { trayPicture } from "./tray-pictures.ts";
import { isAction, type Action, type Control, type TrayButton } from "./tray.ts";

// The controls on the page: a picture button for the weather's switch and each of her actions, laid where the tray's layout
// puts it, the switch in the top-left corner and her actions down the right-hand edge. The switch sits out from the corner
// on a bright, round-cornered card and shows the weather it is, a sun on a warm card or a rain cloud on a deep blue one; the
// action she has chosen sits out from the edge on a bright card, the others dimmed. It never takes a touch itself (the canvas's tap reader
// reads every touch, and the tray's hit test decides), so the forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The forest's weather now, on its switch; and the action she has chosen, lit.
  show(sky: Weather, action: Action): void;
  // Shows or hides the whole tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

// The switch's card, by the weather.
const SWITCH_CARD: Record<Weather, string> = { clear: "rgba(255, 246, 200, 0.95)", rain: "rgba(72, 98, 130, 0.92)" };

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const buttons = new Map<Control, HTMLElement>();
  let shown: string | undefined;
  let lastSky: Weather = "clear";
  let lastAction: Action = "walk";

  return {
    place(layout) {
      for (const { control, x, y, width, height } of layout) {
        let button = buttons.get(control);
        if (button === undefined) {
          button = document.createElement("div");
          if (isAction(control)) button.dataset.action = control;
          else button.dataset.weather = lastSky;
          button.innerHTML = trayPicture(isAction(control) ? control : lastSky);
          tray.append(button);
          buttons.set(control, button);
        }
        const pad = Math.round(width * 0.12);
        // Rounded on the corners away from the edge it is flush against.
        const corners = isAction(control) ? `${pad * 2}px 0 0 ${pad * 2}px` : `0 0 ${pad * 2}px ${pad * 2}px`;
        const origin = isAction(control) ? "center right" : "top center";
        button.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width - 2 * pad}px;height:${height - 2 * pad}px;padding:${pad}px;box-sizing:content-box;border-radius:${corners};transform-origin:${origin};transition:background 0.2s,opacity 0.2s,transform 0.2s;`;
      }
      shown = undefined;
      this.show(lastSky, lastAction);
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(sky, action) {
      [lastSky, lastAction] = [sky, action];
      if (`${sky} ${action}` === shown) return;
      shown = `${sky} ${action}`;
      for (const [kind, button] of buttons) {
        if (!isAction(kind) && button.dataset.weather !== sky) {
          button.dataset.weather = sky;
          button.innerHTML = trayPicture(sky);
        }
        const chosen = !isAction(kind) || kind === action;
        button.dataset.chosen = String(chosen);
        button.style.background = !isAction(kind) ? SWITCH_CARD[sky] : chosen ? "rgba(255, 250, 225, 0.92)" : "rgba(255, 255, 255, 0.35)";
        button.style.opacity = chosen ? "1" : "0.72";
        button.style.transform = chosen ? "scale(1)" : "scale(0.86)";
        button.style.boxShadow = chosen ? "0 0 0 4px #ffd23f inset" : "none";
      }
    },
  };
}
