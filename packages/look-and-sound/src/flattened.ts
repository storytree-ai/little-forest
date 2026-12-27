/// <reference types="vite/client" />
// The bought pine kit's pieces, flattened to pictures by the art factory (ADR-0031 D1), drawn in the game's own light
// (D2). Each piece stands on a card facing the fixed camera, its picture's ground point on its spot. The card's shader
// lights the picture by its normal map, the game's sun and sky, sets each pixel's depth from its depth map so live
// things (a rabbit, a bee, the spirit) pass in front of and behind it as they would the piece itself, and finds the
// sun's shadow at each pixel's own place in the world. The piece's shadow is cast by its own shape, the factory's proxy
// (a cone, an ellipsoid, a cylinder, a dome), on layer 1, which the sun's shadow sees and the camera never draws. No kit
// model reaches the browser: only the pictures and the proxies.
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  Quaternion,
  RGBAFormat,
  ShaderChunk,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { FlatPiece, Flattened } from "../art/flatten/checks.ts";
import { towardCamera, towardSun } from "./meadow-stage.ts";

export type { FlatPiece, Flattened };

export interface FlatPictures {
  readonly colour: Texture;
  readonly normal: Texture;
  readonly depth: Texture;
}

export interface FlatSources {
  readonly record: Flattened;
  readonly pictures: ReadonlyMap<string, FlatPictures>;
  // Each piece's own shape, in cells, its ground point at the origin.
  readonly proxies: ReadonlyMap<string, BufferGeometry>;
}

// Where a piece stands, in world cells (the meadow's middle at 0), and its size against its picture's.
export interface FlatPlacement {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly scale: number;
}

export interface FlatPieces {
  readonly group: Group;
  // By piece id: its cards, and its shapes casting their shadows.
  readonly cards: ReadonlyMap<string, InstancedMesh>;
  readonly shapes: ReadonlyMap<string, InstancedMesh>;
  // Sets the pieces out afresh, these instead of the last (what is in sight of her now: ADR-0040 D5); stand them after.
  place(placements: readonly FlatPlacement[]): void;
  // Stands every piece on the land as it now lies: at the height `ground` gives at its (x, z).
  stand(ground: (x: number, z: number) => number): void;
  // Dries every piece as far as `dryness` gives at its (x, z), 0 (green) to 1: its leaves go to straw.
  dry(dryness: (x: number, z: number) => number): void;
  // Drowns the pieces named (`gives`) as far as `drowned` gives at their (x, z), 0 (well) to 1: soaked, a watery blue, they
  // slump lower and lower, and at 1 are gone.
  drown(drowned: (x: number, z: number) => number, gives: (id: string) => boolean): void;
}

// The colour a dry piece's leaves go to, straw, for a leaf as bright as the kit's pines (linear); a brighter leaf is paler.
const STRAW = [0.38, 0.215, 0.075] as const;
const LEAF_LIGHT = 0.21;
// The colour a drowning piece's leaves go to, a pale watery blue, as a drowning plant's (plant-moves.ts); how low and how
// broad it slumps by its end.
const WATERY = [0.17, 0.3, 0.36] as const;
const SLUMPED = { tall: 0.62, broad: 1.12 };
// Dryness is drawn in this many steps, too fine to see, so most of the ticks a desert is coming send nothing.
const DRY_STEPS = 32;

// How far a pixel's place is nudged toward the sun before the sun's shadow is looked up there, in cells: the proxy is
// only near the piece's true surface, so without it the piece would fall in its own shape's shadow. Its far side is
// still dark by its facing.
const SHADOW_LIFT = 0.5;
// The layer the shapes are on: the sun's shadow camera sees it, the game's camera does not.
export const SHAPE_LAYER = 1;

// The camera's view as the pictures were taken: the screen's right and up, and the way the camera looks, in world axes.
export function flatView(): { right: Vector3; up: Vector3; view: Vector3 } {
  const toward = towardCamera();
  const right = new Vector3(0, 1, 0).cross(toward).normalize();
  const up = toward.clone().cross(right).normalize();
  return { right, up, view: toward.negate() };
}

// A piece's card: its picture's rectangle in the camera's plane, in cells, its ground point at the origin.
export function flatQuad(piece: FlatPiece, pixelsPerCell: number): BufferGeometry {
  const { right, up } = flatView();
  const [width, height] = piece.pixels;
  const [gx, gy] = piece.ground;
  const corner = (px: number, py: number) => right.clone().multiplyScalar((px - gx) / pixelsPerCell).addScaledVector(up, (gy - py) / pixelsPerCell);
  const corners = [corner(0, 0), corner(width, 0), corner(0, height), corner(width, height)];
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(corners.flatMap((c) => [c.x, c.y, c.z])), 3));
  const toward = towardCamera();
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(corners.flatMap(() => [toward.x, toward.y, toward.z])), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  return geometry;
}

// The proxies' GLB (flattened/proxies.glb): one mesh a piece, named by its id.
export async function loadProxies(glb: ArrayBuffer): Promise<Map<string, BufferGeometry>> {
  const gltf = await new GLTFLoader().parseAsync(glb, "");
  gltf.scene.updateMatrixWorld(true);
  const shapes = new Map<string, BufferGeometry>();
  gltf.scene.traverse((node) => {
    if (node instanceof Mesh) shapes.set(node.name, (node.geometry as BufferGeometry).clone().applyMatrix4(node.matrixWorld));
  });
  return shapes;
}

// The pictures, the record and the shapes, fetched by Vite from the art factory's flattened folder. Only the pieces'
// pictures are fetched, never the contact sheet or the scene.
export async function gameFlatSources(): Promise<FlatSources> {
  const records = import.meta.glob<Flattened>("../art/flattened/flattened.json", { eager: true, import: "default" });
  const urls = import.meta.glob<string>("../art/flattened/*-{colour,normal,depth}.png", { eager: true, query: "?url", import: "default" });
  const glbs = import.meta.glob<string>("../art/flattened/proxies.glb", { eager: true, query: "?url", import: "default" });
  const record = Object.values(records)[0]!;
  const loader = new TextureLoader();
  const load = (file: string) => loader.loadAsync(urls[`../art/flattened/${file}`]!);
  const [pictures, proxies] = await Promise.all([
    Promise.all(
      record.pieces.map(async (piece) => {
        const [colour, normal, depth] = await Promise.all([loadBled(urls[`../art/flattened/${piece.files.colour.file}`]!), loadBled(urls[`../art/flattened/${piece.files.normal.file}`]!), load(piece.files.depth.file)]);
        return [piece.id, { colour: colour!, normal: normal!, depth: depth! }] as const;
      }),
    ),
    fetch(Object.values(glbs)[0]!).then(async (response) => loadProxies(await response.arrayBuffer())),
  ]);
  return { record, pictures: new Map(pictures), proxies };
}

// How many pixels out a picture's colours are bled into the clear round it: enough for every mipmap the game samples.
const BLEED_PIXELS = 8;

// A colour or facing picture, its colours bled out into the clear pixels round the piece (bleed), as a texture.
async function loadBled(url: string): Promise<Texture> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bleed(data, bitmap.width, bitmap.height, BLEED_PIXELS);
  // Rows bottom first, as the cards' uvs read them.
  const rows = new Uint8Array(data.length);
  const stride = bitmap.width * 4;
  for (let row = 0; row < bitmap.height; row += 1) rows.set(data.subarray(row * stride, (row + 1) * stride), (bitmap.height - 1 - row) * stride);
  const texture = new DataTexture(rows, bitmap.width, bitmap.height, RGBAFormat);
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  return texture;
}

// Spreads a picture's colours from what the piece covers, fully or partly, out over the clear pixels round it, this
// many pixels out, each taking the mean of its coloured neighbours; alpha is left as it is. The pictures hold nothing
// (black) where the piece is not, so without it every blend at the piece's edge, in filtering or a smaller mipmap,
// would darken it into a rim.
export function bleed(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, passes: number): void {
  const filled = new Uint8Array(width * height);
  for (let k = 0; k < width * height; k += 1) filled[k] = rgba[k * 4 + 3]! > 0 ? 1 : 0;
  // Each pass takes only the clear pixels touching what is already coloured.
  const touching = (k: number): boolean => {
    const x = k % width;
    return (x > 0 && filled[k - 1] === 1) || (x < width - 1 && filled[k + 1] === 1) || (k >= width && filled[k - width] === 1) || (k < width * (height - 1) && filled[k + width] === 1);
  };
  let edge: number[] = [];
  for (let k = 0; k < width * height; k += 1) if (filled[k] === 0 && touching(k)) edge.push(k);
  for (let pass = 0; pass < passes && edge.length > 0; pass += 1) {
    for (const k of edge) {
      const x = k % width;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (const at of [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width]) {
        if (at < 0 || at >= width * height || filled[at] !== 1) continue;
        r += rgba[at * 4]!;
        g += rgba[at * 4 + 1]!;
        b += rgba[at * 4 + 2]!;
        n += 1;
      }
      rgba[k * 4] = Math.round(r / n);
      rgba[k * 4 + 1] = Math.round(g / n);
      rgba[k * 4 + 2] = Math.round(b / n);
    }
    for (const k of edge) filled[k] = 1;
    const next = new Set<number>();
    for (const k of edge) {
      const x = k % width;
      for (const at of [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width]) if (at >= 0 && at < width * height && filled[at] === 0) next.add(at);
    }
    edge = [...next];
  }
}

// The pieces set out at first; with room for `most` of each piece, if they are to be set out afresh as she walks, else for
// just these.
export function buildFlatPieces(placements: readonly FlatPlacement[], sources: FlatSources, most = 0): FlatPieces {
  const group = new Group();
  const cards = new Map<string, InstancedMesh>();
  const shapes = new Map<string, InstancedMesh>();
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const matrix = new Matrix4();
  const still = new Quaternion();
  const at = new Vector3();
  const size = new Vector3();
  let standing = new Map<string, FlatPlacement[]>();
  const byPiece = (set: readonly FlatPlacement[]): Map<string, FlatPlacement[]> => {
    const found = new Map<string, FlatPlacement[]>();
    for (const placement of set) found.set(placement.id, [...(found.get(placement.id) ?? []), placement]);
    return found;
  };
  const first = byPiece(placements);
  for (const piece of sources.record.pieces) {
    const room = Math.max(most, first.get(piece.id)?.length ?? 0);
    if (room === 0) continue;
    const card = new InstancedMesh(flatQuad(piece, sources.record.pixelsPerCell), cardMaterial(piece, sources.pictures.get(piece.id)!), room);
    card.geometry.setAttribute("dryness", new InstancedBufferAttribute(new Float32Array(room), 1));
    card.geometry.setAttribute("soaked", new InstancedBufferAttribute(new Float32Array(room), 1));
    card.receiveShadow = true;
    card.name = piece.id;
    const shape = new InstancedMesh(sources.proxies.get(piece.id)!, unseen, room);
    shape.castShadow = true;
    shape.layers.set(SHAPE_LAYER);
    shape.name = `${piece.id}-shape`;
    card.frustumCulled = shape.frustumCulled = false;
    cards.set(piece.id, card);
    shapes.set(piece.id, shape);
    group.add(card, shape);
  }
  function place(set: readonly FlatPlacement[]): void {
    standing = byPiece(set);
    for (const [id, card] of cards) {
      const count = Math.min(standing.get(id)?.length ?? 0, card.instanceMatrix.count);
      card.count = shapes.get(id)!.count = count;
      card.visible = shapes.get(id)!.visible = count > 0;
    }
  }
  let land = (_x: number, _z: number): number => 0;
  function stand(ground: (x: number, z: number) => number): void {
    land = ground;
    for (const [id, card] of cards) {
      const shape = shapes.get(id)!;
      const mine = standing.get(id) ?? [];
      for (let k = 0; k < card.count; k += 1) {
        const { x, z, scale } = mine[k]!;
        const gone = (card.geometry.getAttribute("soaked") as InstancedBufferAttribute).getX(k);
        matrix.compose(at.set(x, ground(x, z), z), still, size.setScalar(gone === 1 ? 0 : scale));
        card.setMatrixAt(k, matrix);
        // Its shadow slumps with it.
        matrix.compose(at, still, size.setY(size.y * (1 - (1 - SLUMPED.tall) * gone)));
        shape.setMatrixAt(k, matrix);
      }
      card.instanceMatrix.needsUpdate = shape.instanceMatrix.needsUpdate = true;
    }
  }
  function dry(dryness: (x: number, z: number) => number): void {
    for (const [id, card] of cards) {
      const drawn = card.geometry.getAttribute("dryness") as InstancedBufferAttribute;
      const mine = standing.get(id) ?? [];
      for (let k = 0; k < card.count; k += 1) {
        const now = Math.round(dryness(mine[k]!.x, mine[k]!.z) * DRY_STEPS) / DRY_STEPS;
        if (drawn.getX(k) === now) continue;
        drawn.setX(k, now);
        drawn.needsUpdate = true;
      }
    }
  }
  function drown(drowned: (x: number, z: number) => number, gives: (id: string) => boolean): void {
    let changed = false;
    for (const [id, card] of cards) {
      if (!gives(id)) continue;
      const drawn = card.geometry.getAttribute("soaked") as InstancedBufferAttribute;
      const mine = standing.get(id) ?? [];
      for (let k = 0; k < card.count; k += 1) {
        // Gone only at the very end.
        const now = Math.floor(drowned(mine[k]!.x, mine[k]!.z) * DRY_STEPS) / DRY_STEPS;
        if (drawn.getX(k) === now) continue;
        drawn.setX(k, now);
        drawn.needsUpdate = changed = true;
      }
    }
    if (changed) stand(land);
  }
  place(placements);
  stand(() => 0);
  return { group, cards, shapes, place, stand, dry, drown };
}

// A piece's material: the game's Lambert light, its colour, facing and depth read from its pictures.
function cardMaterial(piece: FlatPiece, pictures: FlatPictures): MeshLambertMaterial {
  pictures.colour.colorSpace = SRGBColorSpace;
  for (const texture of [pictures.colour, pictures.normal]) {
    texture.minFilter = LinearMipmapLinearFilter;
    texture.needsUpdate = true;
  }
  // Depth is read where it is, never blended with the clear "far" round the piece.
  pictures.depth.minFilter = pictures.depth.magFilter = NearestFilter;
  pictures.depth.generateMipmaps = false;
  pictures.depth.needsUpdate = true;
  const material = new MeshLambertMaterial({ map: pictures.colour });
  const { view, up } = flatView();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      flatNormal: { value: pictures.normal },
      flatDepth: { value: pictures.depth },
      flatRange: { value: [piece.depth.near, piece.depth.far] },
      flatView: { value: view },
      flatUp: { value: up },
      flatSun: { value: towardSun() },
      flatDepthScale: { value: 0 },
    });
    // The camera's depth range is read at each draw, so the depth written matches it whatever the stage sets.
    material.userData.depthScale = shader.uniforms.flatDepthScale;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vFlatScale;\nattribute float dryness;\nvarying float vDryness;\nattribute float soaked;\nvarying float vSoaked;\nuniform vec3 flatUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDryness = dryness;\nvSoaked = soaked;\n{\nfloat flatTall = dot(transformed, flatUp);\nvec3 flatSide = transformed - flatUp * flatTall;\ntransformed = flatSide * mix(1.0, " + SLUMPED.broad.toFixed(2) + ", soaked) + flatUp * flatTall * mix(1.0, " + SLUMPED.tall.toFixed(2) + ", soaked);\n}\n#ifdef USE_INSTANCING\nvFlatScale = length(instanceMatrix[0].xyz);\n#else\nvFlatScale = 1.0;\n#endif");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying float vFlatScale;",
          "varying float vDryness;",
          "varying float vSoaked;",
          "uniform sampler2D flatNormal;",
          "uniform sampler2D flatDepth;",
          "uniform vec2 flatRange;",
          "uniform vec3 flatView;",
          "uniform vec3 flatSun;",
          "uniform float flatDepthScale;",
          "#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0",
          "uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];",
          "#endif",
        ].join("\n"),
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        vec4 flatPaint = texture2D(map, vMapUv);
        if (flatPaint.a < 0.5) discard;
        // Only what is green dries: leaves, needles and fronds are greener than they are red, and no trunk or stone is.
        float flatLeaf = smoothstep(0.02, 0.08, flatPaint.g - flatPaint.r);
        vec3 flatStraw = vec3(${STRAW.join(", ")}) * dot(flatPaint.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${LEAF_LIGHT.toFixed(2)};
        diffuseColor.rgb *= mix(flatPaint.rgb, flatStraw, flatLeaf * vDryness);
        vec3 flatWatery = vec3(${WATERY.join(", ")}) * dot(flatPaint.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${LEAF_LIGHT.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, flatWatery, flatLeaf * 0.65 * vSoaked);
        vec3 flatN = normalize(texture2D(flatNormal, vMapUv).rgb * 2.0 - 1.0);
        // How far behind the ground point's plane this pixel of the piece lies, in cells.
        float flatT = mix(flatRange.x, flatRange.y, texture2D(flatDepth, vMapUv).r) * vFlatScale;
        vec3 flatShift = flatView * flatT + flatSun * ${SHADOW_LIFT.toFixed(3)};
        `,
      )
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(flatN, 0.0)).xyz);")
      .replace(
        "#include <lights_fragment_begin>",
        ShaderChunk.lights_fragment_begin.replaceAll("vDirectionalShadowCoord[ i ]", "( vDirectionalShadowCoord[ i ] + directionalShadowMatrix[ i ] * vec4( flatShift, 0.0 ) )"),
      )
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragDepth = gl_FragCoord.z + flatT * flatDepthScale;");
  };
  material.onBeforeRender = (_renderer, _scene, camera) => {
    const scale = material.userData.depthScale as { value: number } | undefined;
    if (scale !== undefined && "far" in camera && "near" in camera) scale.value = 1 / ((camera.far as number) - (camera.near as number));
  };
  material.customProgramCacheKey = () => "little-forest-flat-card";
  return material;
}
