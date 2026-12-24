import type { Weather } from "@little-forest/meadow/meadow";

import type { Action } from "./tray.ts";

// The controls' pictures, in the meadow's flat banded colours: the weather's switch, showing the weather it is, a round
// sun with its rays or a cloud with raindrops; and her actions,
// two little footprints walking (in the spirit's dusky violet) and a tuft of new grass on a mound of brown soil.
// Pictures only: nothing on them is ever read.
export type Picture = Weather | Action;
const PICTURES: Record<Picture, string> = {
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
  walk: [
    footprint(36, 66, -12),
    footprint(64, 36, 8),
  ].join(""),
  green: [
    `<ellipse cx="50" cy="78" rx="38" ry="14" fill="#8a5a36"/>`,
    `<path d="M14 78 C22 66 78 66 86 78 C78 84 22 84 14 78 Z" fill="#7fb35a"/>`,
    ...[
      [24, 76, -14],
      [34, 74, -6],
      [44, 73, 2],
      [54, 73, -3],
      [64, 74, 6],
      [74, 76, 14],
    ].map(([x, y, lean]) => `<path d="M${x! - 4} ${y} C${x! - 2} ${y! - 18} ${x! + lean!} ${y! - 30} ${x! + lean!} ${y! - 38} C${x! + 2} ${y! - 24} ${x! + 4} ${y! - 14} ${x! + 4} ${y} Z" fill="${x! % 20 === 4 ? "#5f9a3a" : "#8cc463"}"/>`),
  ].join(""),
};

export function trayPicture(picture: Picture): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${PICTURES[picture]}</svg>`;
}

// A little bare footprint at (x, y), turned by degrees: its sole and five toes.
function footprint(x: number, y: number, degrees: number): string {
  const toes = [
    [-8, -19, 4.2],
    [-1.5, -21, 3.6],
    [4.5, -20, 3.2],
    [9.5, -17, 2.8],
    [13, -12.5, 2.4],
  ].map(([dx, dy, r]) => `<circle cx="${dx}" cy="${dy}" r="${r}"/>`);
  return `<g transform="translate(${x} ${y}) rotate(${degrees})" fill="#4b4378"><path d="M-9 -8 C-12 4 -8 18 0 19 C8 19 10 8 9 -2 C8 -12 -6 -16 -9 -8 Z"/>${toes.join("")}</g>`;
}
