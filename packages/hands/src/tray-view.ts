import { trayPicture } from "./tray-pictures.ts";
import { isAction, type Action, type Choice, type Control, type TrayButton } from "./tray.ts";

// The controls on the page: a picture button for each weather and each of her actions, laid where the tray's layout
// puts it, the weather in the top-left corner and her actions down the right-hand edge. The weather now falling sits out
// from the corner on a bright, round-cornered card, the other dimmed (both dimmed under a clear sky); the action she has
// chosen sits out from the edge the same way, the others dimmed. It never takes a touch itself (the canvas's tap reader
// reads every touch, and the tray's hit test decides), so the forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  // The forest's weather now: its button lit, or none under a clear sky; and the action she has chosen, lit.
  show(sky: Choice | "clear", action: Action): void;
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
  let lastAction: Action = "walk";

  return {
    place(layout) {
      for (const { control, x, y, width, height } of layout) {
        let button = buttons.get(control);
        if (button === undefined) {
          button = document.createElement("div");
          if (isAction(control)) button.dataset.action = control;
          else button.dataset.weather = control;
          button.innerHTML = trayPicture(control);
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
        const chosen = isAction(kind) ? kind === action : kind === sky;
        button.dataset.chosen = String(chosen);
        button.style.background = chosen ? "rgba(255, 250, 225, 0.92)" : "rgba(255, 255, 255, 0.35)";
        button.style.opacity = chosen ? "1" : "0.72";
        button.style.transform = chosen ? "scale(1)" : "scale(0.86)";
        button.style.boxShadow = chosen ? "0 0 0 4px #ffd23f inset" : "none";
      }
    },
  };
}
