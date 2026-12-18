import { trayPicture } from "./tray-pictures.ts";
import type { Choice, TrayButton } from "./tray.ts";

// The weather controls on the page: a picture button for each weather, laid where the tray's layout puts it in the
// top-left corner, the weather now falling sitting out from the corner on a bright, round-cornered card, the other
// dimmed (both dimmed under a clear sky). It never takes a touch itself (the canvas's tap reader reads every touch, and
// the tray's hit test decides), so the forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The forest's weather now: its button lit, or none under a clear sky.
  show(sky: Choice | "clear"): void;
  // Shows or hides the whole tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const buttons = new Map<Choice, HTMLElement>();
  let shown: Choice | "clear" | undefined;

  return {
    place(layout) {
      for (const { weather, x, y, width, height } of layout) {
        let button = buttons.get(weather);
        if (button === undefined) {
          button = document.createElement("div");
          button.dataset.weather = weather;
          button.innerHTML = trayPicture(weather);
          tray.append(button);
          buttons.set(weather, button);
        }
        const pad = Math.round(width * 0.12);
        button.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width - 2 * pad}px;height:${height - 2 * pad}px;padding:${pad}px;box-sizing:content-box;border-radius:0 0 ${pad * 2}px ${pad * 2}px;transform-origin:top center;transition:background 0.2s,opacity 0.2s,transform 0.2s;`;
      }
      const was = shown;
      shown = undefined;
      if (was !== undefined) this.show(was);
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(sky) {
      if (sky === shown) return;
      shown = sky;
      for (const [kind, button] of buttons) {
        const chosen = kind === sky;
        button.dataset.chosen = String(chosen);
        button.style.background = chosen ? "rgba(255, 250, 225, 0.92)" : "rgba(255, 255, 255, 0.35)";
        button.style.opacity = chosen ? "1" : "0.72";
        button.style.transform = chosen ? "scale(1)" : "scale(0.86)";
        button.style.boxShadow = chosen ? "0 0 0 4px #ffd23f inset" : "none";
      }
    },
  };
}
