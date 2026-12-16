import { trayPicture } from "./tray-pictures.ts";
import type { Tool, TrayButton } from "./tray.ts";

// The tray on the page: a picture button for each tool, laid where the tray's layout puts it, the chosen one sitting
// out from the edge on a bright, round-cornered card, the others dimmed. It never takes a touch itself (the canvas's
// tap reader reads every touch, and the tray's hit test decides), so the forgiving reading of her taps holds here too.
export interface TrayView {
  place(buttons: TrayButton[]): void;
  show(tool: Tool): void;
  // Shows or hides the whole tray (a picture of the ground alone leaves it out).
  visible(shown: boolean): void;
}

export function mountTray(parent: HTMLElement): TrayView {
  const tray = document.createElement("div");
  tray.style.cssText = "position:fixed;inset:0;pointer-events:none;";
  parent.append(tray);
  const buttons = new Map<Tool, HTMLElement>();
  let shown: Tool | undefined;

  return {
    place(layout) {
      for (const { tool, x, y, width, height } of layout) {
        let button = buttons.get(tool);
        if (button === undefined) {
          button = document.createElement("div");
          button.dataset.tool = tool;
          button.innerHTML = trayPicture(tool);
          tray.append(button);
          buttons.set(tool, button);
        }
        const pad = Math.round(width * 0.12);
        button.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width - 2 * pad}px;height:${height - 2 * pad}px;padding:${pad}px;box-sizing:content-box;border-radius:${pad * 2}px 0 0 ${pad * 2}px;transition:background 0.2s,opacity 0.2s,transform 0.2s;`;
      }
      const was = shown;
      shown = undefined;
      if (was !== undefined) this.show(was);
    },
    visible(on) {
      tray.style.display = on ? "" : "none";
    },
    show(tool) {
      if (tool === shown) return;
      shown = tool;
      for (const [kind, button] of buttons) {
        const chosen = kind === tool;
        button.dataset.chosen = String(chosen);
        button.style.background = chosen ? "rgba(255, 250, 225, 0.92)" : "rgba(255, 255, 255, 0.35)";
        button.style.opacity = chosen ? "1" : "0.72";
        button.style.transform = chosen ? "scale(1)" : "scale(0.86)";
        button.style.boxShadow = chosen ? "0 0 0 4px #ffd23f inset" : "none";
      }
    },
  };
}
