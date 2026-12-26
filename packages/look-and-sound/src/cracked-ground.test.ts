import assert from "node:assert/strict";
import { test } from "node:test";

import { crackAt, crackNet, NET_CELLS, NET_TEXELS } from "./cracked-ground.ts";

const net = crackNet();
const PER_CELL = NET_TEXELS / NET_CELLS;
const mid = 0.5;
// How cracked each texel is drawn, opened this far.
const drawn = (opened: number): Float32Array => Float32Array.from({ length: NET_TEXELS ** 2 }, (_, at) => crackAt(opened, net[at * 4]! / 255, net[at * 4 + 2]! / 255, mid));
const share = (opened: number): number => drawn(opened).filter((dark) => dark > 0.5).length / NET_TEXELS ** 2;

test("the cracks are one net: they run on from cell to cell, and no cell wears another's", () => {
  const open = drawn(1);
  const at = (x: number, y: number): number => open[(((y % NET_TEXELS) + NET_TEXELS) % NET_TEXELS) * NET_TEXELS + (((x % NET_TEXELS) + NET_TEXELS) % NET_TEXELS)]!;
  // Nearly all of the dark is joined up, across every cell's edges and round the net's own.
  const seen = new Uint8Array(open.length);
  let [most, dark] = [0, 0];
  for (let start = 0; start < open.length; start += 1) {
    if (open[start]! <= 0.5 || seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    for (let k = 0; k < queue.length; k += 1) {
      const [x, y] = [queue[k]! % NET_TEXELS, Math.floor(queue[k]! / NET_TEXELS)];
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const next = ((y + dy + NET_TEXELS) % NET_TEXELS) * NET_TEXELS + ((x + dx + NET_TEXELS) % NET_TEXELS);
          if (open[next]! <= 0.5 || seen[next]) continue;
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    dark += queue.length;
    most = Math.max(most, queue.length);
  }
  assert.ok(most / dark > 0.9, `${((100 * most) / dark).toFixed(0)}% of the cracks are one net`);
  // Any two cells' cracks lie differently: laid over each other, few of them meet.
  let worst = 0;
  const cell = (i: number, j: number): number[] => Array.from({ length: 900 }, (_, k) => (at(Math.floor((i + (k % 30) / 30) * PER_CELL), Math.floor((j + Math.floor(k / 30) / 30) * PER_CELL)) > 0.5 ? 1 : 0));
  const cells = Array.from({ length: NET_CELLS ** 2 }, (_, k) => cell(k % NET_CELLS, Math.floor(k / NET_CELLS)));
  for (let a = 0; a < cells.length; a += 1) {
    for (let b = a + 1; b < cells.length; b += 1) {
      let [both, either] = [0, 0];
      for (let k = 0; k < 900; k += 1) [both, either] = [both + (cells[a]![k]! & cells[b]![k]!), either + (cells[a]![k]! | cells[b]![k]!)];
      worst = Math.max(worst, either === 0 ? 0 : both / either);
    }
  }
  assert.ok(worst < 0.6, `the likest two cells share ${(100 * worst).toFixed(0)}%`);
});

test("the net repeats without a seam", () => {
  let [seam, inside] = [0, 0];
  for (let y = 0; y < NET_TEXELS; y += 1) {
    const step = (a: number, b: number): number => Math.abs(net[(y * NET_TEXELS + a) * 4]! - net[(y * NET_TEXELS + b) * 4]!);
    seam = Math.max(seam, step(NET_TEXELS - 1, 0));
    inside = Math.max(inside, step(200, 201), step(300, 301), step(77, 78));
  }
  assert.ok(seam <= inside * 1.5, `${seam} across it, ${inside} within`);
});

test("the cracks open bit by bit: none on moist ground, a few fine ones first, and plain once it is dry", () => {
  const shares = [0, 0.25, 0.5, 0.75, 1].map(share);
  assert.equal(shares[0], 0);
  for (let k = 1; k < shares.length; k += 1) assert.ok(shares[k]! > shares[k - 1]!, shares.map((s) => s.toFixed(3)).join(", "));
  assert.ok(shares[1]! < 0.35 * shares[4]!, "few at first");
  assert.ok(shares[4]! > 0.06 && shares[4]! < 0.2, `plain, but more plates than cracks (${shares[4]!.toFixed(3)})`);
});
