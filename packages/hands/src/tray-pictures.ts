import type { Control } from "./tray.ts";

// The controls' pictures, in the meadow's flat banded colours: a cloud with raindrops, a sun with rays; and her actions,
// two little footprints walking (in the spirit's dusky violet), a tuft of new grass on a mound of brown soil, a little
// spade dug into brown soil beside a small dark hole, a round green hill rising under a little arrow pointing up, and a
// daisy standing in the grass. Pictures only: nothing on them is ever read.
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
  flowers: [
    `<path d="M14 82 C22 70 78 70 86 82 C78 88 22 88 14 82 Z" fill="#7fb35a"/>`,
    `<path d="M50 80 C50 66 50 54 50 42" fill="none" stroke="#5f9a3a" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M50 68 C40 68 32 62 30 54 C40 54 48 58 50 68 Z" fill="#7fb35a"/>`,
    ...Array.from({ length: 6 }, (_, k) => {
      const turn = (k * Math.PI * 2) / 6;
      return `<ellipse cx="${(50 + Math.sin(turn) * 13).toFixed(1)}" cy="${(32 - Math.cos(turn) * 13).toFixed(1)}" rx="10" ry="10" fill="#fbf5ea"/>`;
    }),
    `<circle cx="50" cy="32" r="9" fill="#f2b33d"/>`,
  ].join(""),
  dig: [
    `<ellipse cx="50" cy="76" rx="40" ry="15" fill="#8a5a36"/>`,
    `<ellipse cx="38" cy="78" rx="15" ry="6.5" fill="#4a2f1c"/>`,
    `<path d="M60 70 C64 64 76 64 80 70 C76 74 64 74 60 70 Z" fill="#a8744a"/>`,
    `<path d="M73 14 L67 50" stroke="#b07a45" stroke-width="7" stroke-linecap="round"/>`,
    `<path d="M64 12 L82 15" stroke="#b07a45" stroke-width="7" stroke-linecap="round"/>`,
    `<path d="M58 48 L78 52 L74 70 C72 76 62 76 58 72 Z" fill="#9aa3ad" stroke="#6f7882" stroke-width="2.5" stroke-linejoin="round"/>`,
  ].join(""),
  raise: [
    `<path d="M6 86 C20 86 28 40 50 38 C72 40 80 86 94 86 Z" fill="#8a5a36"/>`,
    `<path d="M20 66 C28 48 38 40 50 40 C62 40 72 48 80 66 C68 60 32 60 20 66 Z" fill="#7fb35a"/>`,
    ...[
      [36, 54, -8],
      [50, 50, 0],
      [64, 54, 8],
    ].map(([x, y, lean]) => `<path d="M${x! - 3} ${y} C${x! - 1} ${y! - 8} ${x! + lean!} ${y! - 14} ${x! + lean!} ${y! - 18} C${x! + 2} ${y! - 10} ${x! + 3} ${y! - 6} ${x! + 3} ${y} Z" fill="#5f9a3a"/>`),
    `<path d="M50 4 L66 20 L57 20 L57 30 L43 30 L43 20 L34 20 Z" fill="#fbf5ea" stroke="#8a5a36" stroke-width="3" stroke-linejoin="round"/>`,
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
