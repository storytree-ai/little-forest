// A uniform grid over the meadow, one bucket per cell, filled by a counting sort: "which things are near here"
// without looking at every thing. Rebuilt when the things move or are added.
export interface SpatialGrid {
  rebuild(count: number, xs: Float32Array, ys: Float32Array): void;
  query(x: number, y: number, radius: number, found: (index: number) => void): void;
}

export function createSpatialGrid(size: number, capacity: number): SpatialGrid {
  const cells = size * size;
  const start = new Int32Array(cells + 1);
  const items = new Int32Array(capacity);
  const cellOf = new Int32Array(capacity);
  let xs: Float32Array = new Float32Array(0);
  let ys: Float32Array = new Float32Array(0);

  const clampCell = (value: number): number => Math.min(size - 1, Math.max(0, Math.floor(value)));

  return {
    rebuild(count, x, y) {
      xs = x;
      ys = y;
      start.fill(0);
      for (let i = 0; i < count; i += 1) {
        const cell = clampCell(y[i]!) * size + clampCell(x[i]!);
        cellOf[i] = cell;
        start[cell + 1]! += 1;
      }
      for (let cell = 0; cell < cells; cell += 1) start[cell + 1]! += start[cell]!;
      const fill = start.slice(0, cells);
      for (let i = 0; i < count; i += 1) items[fill[cellOf[i]!]!++] = i;
    },
    query(x, y, radius, found) {
      const reach = radius * radius;
      for (let row = clampCell(y - radius); row <= clampCell(y + radius); row += 1) {
        for (let column = clampCell(x - radius); column <= clampCell(x + radius); column += 1) {
          const cell = row * size + column;
          for (let k = start[cell]!; k < start[cell + 1]!; k += 1) {
            const i = items[k]!;
            if ((xs[i]! - x) ** 2 + (ys[i]! - y) ** 2 <= reach) found(i);
          }
        }
      }
    },
  };
}
