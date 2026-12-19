import type { Control } from "./tray.ts";

// The controls' pictures, in the meadow's flat banded colours: a cloud with raindrops, a sun with rays; and her actions,
// two little footprints walking (in the spirit's dusky violet), a sprout in a mound of dug soil, and a little pond in
// its grass with a drop splashing into it. Pictures only: nothing on them is ever read.
const PICTURES: Record<Control, string> = {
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
  sun: [
    ...Array.from({ length: 10 }, (_, k) => {
      const turn = (k * Math.PI * 2) / 10;
      const point = (r: number, off: number) => `${(50 + Math.sin(turn + off) * r).toFixed(1)} ${(50 - Math.cos(turn + off) * r).toFixed(1)}`;
      return `<path d="M${point(26, -0.2)} L${point(42, 0)} L${point(26, 0.2)} Z" fill="#ffb02e"/>`;
    }),
    `<circle cx="50" cy="50" r="22" fill="#ffd23f"/>`,
  ].join(""),
  walk: [
    footprint(36, 66, -12),
    footprint(64, 36, 8),
  ].join(""),
  plant: [
    `<ellipse cx="50" cy="78" rx="38" ry="14" fill="#8a5a36"/>`,
    `<path d="M14 78 C22 60 78 60 86 78 Z" fill="#a8703f"/>`,
    `<path d="M50 70 C50 58 50 50 51 40" fill="none" stroke="#5f9a3a" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M51 46 C40 46 28 40 26 28 C38 26 50 32 51 46 Z" fill="#7fb35a"/>`,
    `<path d="M51 42 C56 30 68 22 80 24 C78 36 66 44 51 42 Z" fill="#8cc463"/>`,
  ].join(""),
  water: [
    `<ellipse cx="50" cy="70" rx="42" ry="22" fill="#7fb35a"/>`,
    `<ellipse cx="50" cy="71" rx="34" ry="16" fill="#3f86c4"/>`,
    `<path d="M30 70 C36 66 42 66 48 70 M52 76 C58 72 64 72 70 76" fill="none" stroke="#a9d4f2" stroke-width="3" stroke-linecap="round"/>`,
    `<path d="M50 14 C40 30 38 38 38 42 C38 49 43 54 50 54 C57 54 62 49 62 42 C62 38 60 30 50 14 Z" fill="#5fa3d9"/>`,
    `<path d="M45 40 C45 36 47 33 49 31" fill="none" stroke="#d8ecfa" stroke-width="3" stroke-linecap="round"/>`,
  ].join(""),
};

export function trayPicture(control: Control): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${PICTURES[control]}</svg>`;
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
