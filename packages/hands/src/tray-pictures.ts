import type { Choice } from "./tray.ts";

// The weather controls' pictures, in the meadow's flat banded colours: a cloud with raindrops, a sun with rays.
// Pictures only: nothing on them is ever read.
const PICTURES: Record<Choice, string> = {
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

export function trayPicture(weather: Choice): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">${PICTURES[weather]}</svg>`;
}
