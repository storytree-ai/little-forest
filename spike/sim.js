// A data-oriented ecosystem simulation sized like the game's: grass cells that grow, flowers,
// bees that visit flowers and rabbits that graze, on a square world of cells. Fixed-step:
// step() advances one tick; the renderers interpolate between the last two ticks.

export const WORLD = 24; // cells per side
export const TICK_HZ = 20;
const DT = 1 / TICK_HZ;

const RABBIT = 0;
const BEE = 1;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim({ animals, plants, seed = 7 }) {
  const rand = rng(seed);
  const cells = WORLD * WORLD;
  const grass = new Float32Array(cells).fill(0.6);

  // Plants (flowers and grass tufts): static positions, a bloom value, a sway phase.
  const pX = new Float32Array(plants);
  const pY = new Float32Array(plants);
  const pBloom = new Float32Array(plants);
  const pKind = new Uint8Array(plants); // 0 flower, 1 tuft
  for (let i = 0; i < plants; i++) {
    pX[i] = rand() * WORLD;
    pY[i] = rand() * WORLD;
    pBloom[i] = rand();
    pKind[i] = i % 3 === 0 ? 1 : 0;
  }
  // Flowers bucketed by cell once (they do not move): head index per cell, next per flower.
  const flowerHead = new Int32Array(cells).fill(-1);
  const flowerNext = new Int32Array(plants).fill(-1);
  for (let i = 0; i < plants; i++) {
    if (pKind[i] !== 0) continue;
    const c = (pY[i] | 0) * WORLD + (pX[i] | 0);
    flowerNext[i] = flowerHead[c];
    flowerHead[c] = i;
  }

  // Animals: structure of arrays.
  const n = animals;
  const kind = new Uint8Array(n);
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const prevX = new Float32Array(n);
  const prevY = new Float32Array(n);
  const tx = new Float32Array(n);
  const ty = new Float32Array(n);
  const target = new Int32Array(n).fill(-1);
  const hunger = new Float32Array(n);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    kind[i] = i % 3 === 0 ? RABBIT : BEE;
    x[i] = prevX[i] = rand() * WORLD;
    y[i] = prevY[i] = rand() * WORLD;
    tx[i] = x[i];
    ty[i] = y[i];
    hunger[i] = rand();
    phase[i] = rand() * Math.PI * 2;
  }
  // Spatial grid of animals, rebuilt every tick by a counting sort.
  const cellStart = new Int32Array(cells + 1);
  const cellItems = new Int32Array(n);
  const cellOf = new Int32Array(n);

  function rebuildGrid() {
    cellStart.fill(0);
    for (let i = 0; i < n; i++) {
      const cx = Math.min(WORLD - 1, Math.max(0, x[i] | 0));
      const cy = Math.min(WORLD - 1, Math.max(0, y[i] | 0));
      const c = cy * WORLD + cx;
      cellOf[i] = c;
      cellStart[c + 1]++;
    }
    for (let c = 0; c < cells; c++) cellStart[c + 1] += cellStart[c];
    const fill = cellStart.slice(0, cells);
    for (let i = 0; i < n; i++) cellItems[fill[cellOf[i]]++] = i;
  }

  function chooseRabbitTarget(i) {
    const cx = x[i] | 0;
    const cy = y[i] | 0;
    let best = -1;
    let bestScore = -1;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= WORLD || gy >= WORLD) continue;
        const c = gy * WORLD + gx;
        const score = grass[c] - 0.05 * (Math.abs(dx) + Math.abs(dy)) + rand() * 0.05;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    target[i] = best;
    tx[i] = (best % WORLD) + 0.2 + rand() * 0.6;
    ty[i] = ((best / WORLD) | 0) + 0.2 + rand() * 0.6;
  }

  function chooseBeeTarget(i) {
    const cx = x[i] | 0;
    const cy = y[i] | 0;
    let best = -1;
    let bestD = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++) {
      for (let gy = cy - r; gy <= cy + r; gy++) {
        for (let gx = cx - r; gx <= cx + r; gx++) {
          if (gx < 0 || gy < 0 || gx >= WORLD || gy >= WORLD) continue;
          for (let f = flowerHead[gy * WORLD + gx]; f >= 0; f = flowerNext[f]) {
            if (pBloom[f] < 0.3) continue;
            const d = (pX[f] - x[i]) ** 2 + (pY[f] - y[i]) ** 2 + rand() * 4;
            if (d < bestD) {
              bestD = d;
              best = f;
            }
          }
        }
      }
    }
    target[i] = best;
    if (best >= 0) {
      tx[i] = pX[best];
      ty[i] = pY[best];
    } else {
      tx[i] = rand() * WORLD;
      ty[i] = rand() * WORLD;
    }
  }

  function step() {
    // Grass: logistic regrowth toward a carrying capacity of 1.
    for (let c = 0; c < cells; c++) grass[c] += 0.08 * DT * grass[c] * (1 - grass[c]) + 0.002 * DT;
    for (let p = 0; p < plants; p++) pBloom[p] = Math.min(1, pBloom[p] + 0.02 * DT);
    rebuildGrid();
    for (let i = 0; i < n; i++) {
      prevX[i] = x[i];
      prevY[i] = y[i];
      hunger[i] = Math.min(1, hunger[i] + 0.03 * DT);
      const speed = kind[i] === BEE ? 1.6 : 0.9;
      let dx = tx[i] - x[i];
      let dy = ty[i] - y[i];
      const d = Math.hypot(dx, dy);
      if (d < 0.1) {
        // Arrived: eat, then pick the next place.
        if (kind[i] === RABBIT && target[i] >= 0) {
          const bite = Math.min(grass[target[i]], 0.05);
          grass[target[i]] -= bite;
          hunger[i] = Math.max(0, hunger[i] - bite * 4);
        } else if (kind[i] === BEE && target[i] >= 0) {
          pBloom[target[i]] = Math.max(0, pBloom[target[i]] - 0.1);
          hunger[i] = Math.max(0, hunger[i] - 0.2);
        }
        if (kind[i] === RABBIT) chooseRabbitTarget(i);
        else chooseBeeTarget(i);
        continue;
      }
      let vx = (dx / d) * speed;
      let vy = (dy / d) * speed;
      // Separation from neighbours in the 3x3 cells around (rabbits only: bees fly over).
      if (kind[i] === RABBIT) {
        const c = cellOf[i];
        const cx = c % WORLD;
        const cy = (c / WORLD) | 0;
        for (let gy = Math.max(0, cy - 1); gy <= Math.min(WORLD - 1, cy + 1); gy++) {
          for (let gx = Math.max(0, cx - 1); gx <= Math.min(WORLD - 1, cx + 1); gx++) {
            const g = gy * WORLD + gx;
            for (let k = cellStart[g]; k < cellStart[g + 1]; k++) {
              const j = cellItems[k];
              if (j === i || kind[j] !== RABBIT) continue;
              const ox = x[i] - x[j];
              const oy = y[i] - y[j];
              const o2 = ox * ox + oy * oy;
              if (o2 > 0 && o2 < 0.25) {
                vx += (ox / o2) * 0.05;
                vy += (oy / o2) * 0.05;
              }
            }
          }
        }
      }
      x[i] = Math.min(WORLD - 0.01, Math.max(0, x[i] + vx * DT));
      y[i] = Math.min(WORLD - 0.01, Math.max(0, y[i] + vy * DT));
    }
  }

  return {
    n,
    plants,
    kind,
    x,
    y,
    prevX,
    prevY,
    phase,
    pX,
    pY,
    pKind,
    pBloom,
    grass,
    step,
  };
}

// Fixed-timestep driver ("Fix Your Timestep"): accumulate real time, step at TICK_HZ, report the
// interpolation fraction for rendering. Caps catch-up so a long stall never spirals.
export function createLoop(sim) {
  let acc = 0;
  return (dtSeconds) => {
    acc += Math.min(dtSeconds, 0.25);
    while (acc >= DT) {
      sim.step();
      acc -= DT;
    }
    return acc / DT;
  };
}
