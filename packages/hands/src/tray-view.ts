import { trayPicture } from "./tray-pictures.ts";
import type { Choice, Control, TrayButton } from "./tray.ts";

// The controls on the page: a picture button for each weather and for water, laid where the tray's layout puts it in
// the top-left corner, the weather now falling sitting out from the corner on a bright, round-cornered card, the other
// dimmed (both dimmed under a clear sky); water sits out the same way while it waits for her tap. It never takes a touch itself (the canvas's tap reader reads every touch, and
// the tray's hit test decides), so the forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The forest's weather now: its button lit, or none under a clear sky; and water's lit while it waits for her tap.
  show(sky: Choice | "clear", water?: boolean): void;
  // Shows or hides the whole tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const buttons = new Map<Control, HTMLElement>();
  let shown: string | undefined;
  let lastSky: Choice | "clear" = "clear";
  let lastWater = false;

  return {
    place(layout) {
      for (const { control, x, y, width, height } of layout) {
        let button = buttons.get(control);
        if (button === undefined) {
          button = document.createElement("div");
          if (control === "water") button.dataset.water = "";
          else button.dataset.weather = control;
          button.innerHTML = trayPicture(control);
          tray.append(button);
          buttons.set(control, button);
        }
        const pad = Math.round(width * 0.12);
        button.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width - 2 * pad}px;height:${height - 2 * pad}px;padding:${pad}px;box-sizing:content-box;border-radius:0 0 ${pad * 2}px ${pad * 2}px;transform-origin:top center;transition:background 0.2s,opacity 0.2s,transform 0.2s;`;
      }
      shown = undefined;
      this.show(lastSky, lastWater);
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(sky, water = false) {
      [lastSky, lastWater] = [sky, water];
      if (`${sky} ${water}` === shown) return;
      shown = `${sky} ${water}`;
      for (const [kind, button] of buttons) {
        const chosen = kind === "water" ? water : kind === sky;
        button.dataset.chosen = String(chosen);
        button.style.background = chosen ? "rgba(255, 250, 225, 0.92)" : "rgba(255, 255, 255, 0.35)";
        button.style.opacity = chosen ? "1" : "0.72";
        button.style.transform = chosen ? "scale(1)" : "scale(0.86)";
        button.style.boxShadow = chosen ? "0 0 0 4px #ffd23f inset" : "none";
      }
    },
  };
}
