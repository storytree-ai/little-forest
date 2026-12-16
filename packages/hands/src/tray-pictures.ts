import type { Tool } from "./tray.ts";

// The tray's pictures, one per tool, in the meadow's flat banded colours: a seed sprouting from a mound of soil, a
// cloud with raindrops, a sun with rays. Pictures only: nothing on the tray is ever read.
const PICTURES: Record<Tool, string> = {
  seed: [
    `<ellipse cx="50" cy="74" rx="30" ry="12" fill="#9a6a3d"/>`,
    `<ellipse cx="50" cy="71" rx="22" ry="7" fill="#b07a48"/>`,
    `<path d="M50 70 C50 58 50 50 50 42" stroke="#4f8f2f" stroke-width="6" stroke-linecap="round" fill="none"/>`,
    `<path d="M50 50 C36 50 28 40 28 30 C40 30 50 38 50 50 Z" fill="#7cbc45"/>`,
    `<path d="M50 44 C62 44 72 34 72 22 C60 22 50 32 50 44 Z" fill="#8fc653"/>`,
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
  sun: [
    ...Array.from({ length: 10 }, (_, k) => {
      const turn = (k * Math.PI * 2) / 10;
      const point = (r: number, off: number) => `${(50 + Math.sin(turn + off) * r).toFixed(1)} ${(50 - Math.cos(turn + off) * r).toFixed(1)}`;
      return `<path d="M${point(26, -0.2)} L${point(42, 0)} L${point(26, 0.2)} Z" fill="#ffb02e"/>`;
    }),
    `<circle cx="50" cy="50" r="22" fill="#ffd23f"/>`,
  ].join(""),
};

export function trayPicture(tool: Tool): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${PICTURES[tool]}</svg>`;
}
