import { BufferAttribute, Color, type BufferGeometry } from "three";

// One flat colour over a part of a code-drawn figure, as the game's toon material reads it (rgb corner colours and a
// sway weight, none by default: the figure moves whole).
export function coloured(geometry: BufferGeometry, hex: string, sway = 0): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  flat.computeVertexNormals();
  const { r, g, b } = new Color(hex);
  const count = flat.getAttribute("position").count;
  flat.setAttribute("color", new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]!), 3));
  flat.setAttribute("sway", new BufferAttribute(new Float32Array(count).fill(sway), 1));
  return flat;
}
