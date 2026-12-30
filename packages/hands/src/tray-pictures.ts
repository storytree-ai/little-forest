// What it is for on the screen: contract_a8cbe313e925 (docs/screen-language.md, ADR-0058).
import type { Weather, WeatherSetting } from "@little-forest/meadow/meadow";

// The weather switch's pictures, in the meadow's flat banded colours: held sun, held rain, or sun and a rain cloud with
// two circling arrows for the weather's own ways. Pictures only: nothing on them is ever read.
const PICTURES: Record<Weather, string> = {
  clear: [
    ...Array.from({ length: 10 }, (_, k) => `<path d="M43 20 L50 4 L57 20 Z" fill="#ffb02e" transform="rotate(${k * 36} 50 50)"/>`),
    `<circle cx="50" cy="50" r="25" fill="#ffd23f" stroke="#ffb02e" stroke-width="3"/>`,
  ].join(""),
  rain: [
    `<path d="M24 52 C12 52 12 34 26 34 C28 20 48 16 54 28 C60 20 78 24 76 38 C88 38 88 52 76 52 Z" fill="#f4f7fb" stroke="#c9d6e3" stroke-width="3"/>`,
    ...[
      [32, 62],
      [50, 66],
      [68, 62],
      [41, 80],
      [59, 82],
    ].map(([x, y]) => `<path d="M${x} ${y! - 7} C${x! - 5} ${y! + 1} ${x! - 5} ${y! + 6} ${x} ${y! + 6} C${x! + 5} ${y! + 6} ${x! + 5} ${y! + 1} ${x} ${y! - 7} Z" fill="#5fa3d9"/>`),
  ].join(""),
};

// A little sun and rain cloud, each going round to the other: tap here to let the sky choose.
const AUTO = [
  `<g transform="translate(1 1) scale(0.56)">${PICTURES.clear}</g>`,
  `<g transform="translate(39 38) scale(0.56)">${PICTURES.rain}</g>`,
  `<path d="M17 74 C3 54 11 25 36 13 M36 13 L24 14 M36 13 L31 24" fill="none" stroke="#47785f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
  `<path d="M83 26 C97 46 89 75 64 87 M64 87 L76 86 M64 87 L69 76" fill="none" stroke="#47785f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
].join("");

export function trayPicture(picture: WeatherSetting): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${picture === "auto" ? AUTO : PICTURES[picture]}</svg>`;
}
