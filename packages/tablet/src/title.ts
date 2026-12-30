// What it is for on the screen: contract_26aec3808d5c, contract_5619bb9ece07, contract_4dfb921814d9 and contract_cbba8f051f15 (docs/screen-language.md, ADR-0058).
// The title screen (ADR-0051 D5): one picture button, drawn by the page itself (index.html) before the game's script or any of
// its art has arrived, so it is there at once. A wreath of leaves round the button grows as the files come in, and once the
// game is ready its last leaf comes and the button opens into a flower. While a file is being tried again the leaves
// dry and a cloud comes by, looking for a signal; when one keeps failing, its signal is struck out. Nothing but the button does
// anything, and it does nothing before the game is ready.
import { createTapReader, listenForTaps, TAP_SLOP_PX } from "@little-forest/hands/taps";

import type { Loading, Standing } from "./loading.ts";

export type TitleState = "loading" | "again" | "failing" | "ready";

/** How much of the wreath has grown, 0 to 1, of `total` bytes to come (or by files, where the page does not say), and how it goes. */
export function titleLook({ files, arrived, bytes, again, failing }: Standing, total: number | undefined): { share: number; state: TitleState } {
  return { share: Math.min(1, total === undefined ? arrived / files : bytes / total), state: failing > 0 ? "failing" : again > 0 ? "again" : "loading" };
}

/** Whether the game opens on its title: as she plays it, but not a held meadow or a crowd, which are for checks. */
export const opensOnTitle = (query: URLSearchParams): boolean => !query.has("ticks") && !query.has("crowd");

export interface Title {
  /** The game is ready: the button opens, and `play` is called on the release of a tap on it, once. */
  ready(play: () => void): void;
}

const LEAVES = 24;
// How far the open flower reaches from the button's middle, as a share of the wreath's width.
const FLOWER = 0.31;
const FADES_FOR = 700;

/** Brings the page's title to life, or takes it away and gives nothing where the game opens without it. */
export function openTitle(loading: Loading): Title | undefined {
  const title = document.getElementById("title");
  if (title === null || !opensOnTitle(new URLSearchParams(location.search))) {
    title?.remove();
    return undefined;
  }
  const wreath = title.querySelector<SVGElement>(".wreath")!;
  const bytes = document.querySelector<HTMLElement>("script[data-bytes]")?.dataset.bytes;
  const leaves = Array.from({ length: LEAVES }, (_, k) => {
    const leaf = document.createElementNS("http://www.w3.org/2000/svg", "path");
    leaf.setAttribute("d", "M0 0 C6 -7 7 -17 0 -25 C-7 -17 -6 -7 0 0 Z");
    leaf.setAttribute("class", k % 2 === 0 ? "leaf" : "leaf light");
    wreath.querySelector(".leaves")!.append(leaf);
    return leaf;
  });
  // It only ever grows; the last leaf is kept for the game being ready.
  let grown = -1;
  const grow = (share: number): void => {
    if (share <= grown) return;
    grown = share;
    title.dataset.share = String(share);
    for (const [k, leaf] of leaves.entries()) {
      const size = Math.min(1, Math.max(0, share * LEAVES - k));
      leaf.setAttribute("transform", `rotate(${(k * 360) / LEAVES} 100 100) translate(100 14) rotate(${k % 2 === 0 ? 62 : 118}) scale(${size})`);
    }
  };
  const leave = loading.watch((standing) => {
    const { share, state } = titleLook(standing, bytes === undefined ? undefined : Number(bytes));
    title.dataset.state = state;
    grow((share * (LEAVES - 1)) / LEAVES);
  });

  let play: (() => void) | undefined;
  let readyAt = Infinity;
  const reader = createTapReader((x, y, time) => {
    // A press from before it was ready was not meant for it.
    if (play === undefined || time < readyAt) return;
    const { left, top, width, height } = wreath.getBoundingClientRect();
    if (Math.hypot(x - left - width / 2, y - top - height / 2) > width * FLOWER + TAP_SLOP_PX / 2) return;
    const starts = play;
    play = undefined;
    window.removeEventListener("resize", resize);
    title.classList.add("gone");
    setTimeout(() => title.remove(), FADES_FOR);
    starts();
  }, window.innerHeight);
  const resize = (): void => reader.resize(window.innerHeight);
  window.addEventListener("resize", resize);
  listenForTaps(title, reader);

  return {
    ready(plays) {
      leave();
      grow(1);
      title.dataset.state = "ready";
      readyAt = performance.now();
      play = plays;
    },
  };
}

declare global {
  interface Window {
    /** The title, opened by the page itself before the game's script has arrived (start.ts). */
    littleForestTitle?: Title | undefined;
  }
}
