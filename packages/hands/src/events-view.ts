// The cue of an event on the page (events.ts): two soft bars, the dusk's violet, that close in from the top and bottom as it
// opens and draw back as it ends. They never take a touch themselves (the canvas's tap reader reads every touch).
export interface EventsView {
  show(shown: boolean): void;
}

export function mountEvents(parent: HTMLElement): EventsView {
  const bars = ["top", "bottom"].map((edge) => {
    const bar = document.createElement("div");
    bar.dataset.eventBar = edge;
    bar.style.cssText = `position:fixed;left:0;right:0;${edge}:0;height:9vh;background:#2a2440;pointer-events:none;transform:translateY(${edge === "top" ? "-105%" : "105%"});transition:transform 0.9s ease-in-out;`;
    parent.append(bar);
    return bar;
  });
  let shown = false;
  return {
    show(on) {
      if (on === shown) return;
      shown = on;
      bars.forEach((bar, k) => (bar.style.transform = on ? "translateY(0)" : `translateY(${k === 0 ? "-105%" : "105%"})`));
    },
  };
}
