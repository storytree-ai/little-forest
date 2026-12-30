import { DataTexture, LinearFilter, RedFormat, RepeatWrapping } from "three";

// The green at her feet as she walks (ADR-0055 D3; Mick, voice.note_f9318af447db: "greening to happen at her feet as she
// walks but I would have it fade quickly - this shows that she naturally greens her space to the user"). It is only
// drawn, by the ground's shader over whatever the ground is there (meadow-stage.ts): the meadow knows nothing of it, so it
// grows nothing, plants nothing and brings no rabbit. What it is for: contract_701cfea50f6b (2.22).

// To tune by watching: how long it takes to fade once she has passed, how far from her feet it reaches, in cells, and how
// long it takes to come up under her, all in seconds of real time.
export const FOOT_GREEN_SECONDS = 1.4;
const REACH = 0.7;
const COMES_UP = 0.15;
// Texels a cell, so the patch glides with her rather than stepping from cell to cell.
const PER_CELL = 3;

export interface FootGreen {
  // How green each spot is, 0 to 1, over the cells drawn, wrapped round as the ground's field is.
  readonly texture: DataTexture;
  // Whether there is any, for the shader: with none, as she stands, the ground costs nothing more to draw.
  readonly shown: { value: boolean };
  // Moves on, each frame: she is walking at (x, z), in world cells, or she is not walking.
  step(seconds: number, walking: { readonly x: number; readonly z: number } | undefined): void;
}

// Over ground drawn this many cells a side.
export function createFootGreen(cells: number): FootGreen {
  const side = cells * PER_CELL;
  const bytes = new Uint8Array(side * side);
  const strength = new Float32Array(side * side);
  const texture = new DataTexture(bytes, side, side, RedFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  const slot = (at: number): number => ((at % side) + side) % side;
  const shown = { value: false };

  return {
    texture,
    shown,
    step(seconds, walking) {
      if (walking === undefined && !shown.value) return;
      const fades = seconds / FOOT_GREEN_SECONDS;
      if (walking !== undefined) {
        const [u, v] = [(walking.x + cells / 2) * PER_CELL, (walking.z + cells / 2) * PER_CELL];
        const reach = REACH * PER_CELL;
        const rises = seconds / COMES_UP + fades;
        for (let j = Math.floor(v - reach); j <= v + reach; j += 1) {
          for (let i = Math.floor(u - reach); i <= u + reach; i += 1) {
            const away = Math.hypot(i + 0.5 - u, j + 0.5 - v) / reach;
            if (away >= 1) continue;
            const k = slot(j) * side + slot(i);
            // Full at her feet, soft toward its edge.
            const most = Math.min(1, 1.6 * (1 - away));
            if (strength[k]! < most) strength[k] = Math.min(most, strength[k]! + rises);
          }
        }
      }
      let any = false;
      for (let k = 0; k < bytes.length; k += 1) {
        const was = strength[k]!;
        if (was === 0) continue;
        const now = Math.max(0, was - fades);
        strength[k] = now;
        bytes[k] = Math.round(now * 255);
        any ||= now > 0;
      }
      shown.value = any;
      texture.needsUpdate = true;
    },
  };
}
