/// <reference types="vite/client" />
// The seam between the art factory and the game: a kind (rabbit, bee, flower) maps to a geometry. A kind whose asset
// has been accepted (packages/look-and-sound/art/assets/<id>/) is drawn with its GLB's geometry; a kind without one
// falls back to its code-drawn placeholder, so the game never waits on art and art never waits on the game.
//
// Each kind and state is drawn as one InstancedMesh in the game's MeshToonMaterial with the ground's light ramp, or, if
// its asset.json names the "smooth" light, in the smooth Lambert light the ground and the flattened kit pieces take:
// animals move by their instance transforms, and plants sway in the vertex shader by each vertex's _SWAY weight.
// A named moving part (asset.json's "parts", a bee's wings) is its GLB's own mesh, "<state>-<part>": drawn as its own
// InstancedMesh, a child of the body's that takes its instances (their matrices, colours and count) from the body, so
// it goes wherever the body goes and can be moved on its own by its transform. posePart turns one creature's part about
// its joint (asset.json's "joints"), each creature in its own time: from its first pose the part keeps instances of its own.
import {
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshToonMaterial,
  type Quaternion,
  type Texture,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { type LoadFile, loadOnce, readModel } from "./files.ts";

/** The tools every asset is made in (art/check/checks.ts holds both versions to the same checks). */
export type ArtTool = "blender" | "sculta";

/** An asset's asset.json, as the art factory's checks hold it. */
export interface ArtRecord {
  id: string;
  kind: string;
  category: string;
  states: string[];
  size: { cells: number; along: string; state?: string };
  /** The version the game draws. */
  drawn: ArtTool;
  versions: Record<ArtTool, { glb: { file: string; sha256: string }; triangles: Record<string, number> }>;
  status: "draft" | "accepted";
  /** Named moving parts, each its own mesh "<state>-<part>" in the body's frame. */
  parts?: string[];
  /** Where a moving part turns, by its mesh's name, "<state>-<part>". */
  joints?: Record<string, Joint>;
  /** The light it is drawn in: the banded toon ramp (the default) or the scenery's smooth Lambert light. */
  light?: ArtLight;
}

/** A part's joint: the point it turns about, in cells in the body's frame, and the part it hangs on, if not the body. */
export interface Joint {
  at: number[];
  on?: string;
}

/** The game's banded toon light, or the smooth Lambert light of the ground and the flattened kit pieces. */
export type ArtLight = "toon" | "smooth";

export interface ArtKinds {
  /** Whether a kind is drawn from an accepted asset (in any state, or in the state named). */
  has(kind: string, state?: string): boolean;
  /** The kind's geometry in a state (its body, without its moving parts): its asset's, or the placeholder's. */
  geometry(kind: string, state: string, placeholder: () => BufferGeometry): BufferGeometry;
  /** One InstancedMesh of count things of a kind and state, in the toon material with the given light ramp (or the
   * smooth Lambert light, if the kind's asset or the caller names it, the ramp then unused). Each of
   * the state's moving parts rides on it as a child InstancedMesh following its instances, in userData.parts by name,
   * until posePart turns one. */
  draw(kind: string, state: string, count: number, placeholder: () => BufferGeometry, ramp: Texture, light?: ArtLight): InstancedMesh;
  /** Move the sway on, in seconds of the game's clock. */
  tick(seconds: number): void;
}

/** The game's accepted assets, each its drawn version, found by Vite's glob over the asset folders and fetched as GLBs. */
export async function gameArtKinds(load: LoadFile = loadOnce): Promise<ArtKinds> {
  return loadArtKinds(await fetchSources(acceptedSources(globRecords(), globGlbs()), load));
}

/** Every asset, accepted or draft, in one tool's version (each its drawn one if none is named): for the art factory's
 * own renderer. */
export async function allArtKinds(tool?: ArtTool): Promise<{ kinds: ArtKinds; records: ArtRecord[] }> {
  const sources = pairSources(globRecords(), globGlbs(), tool);
  return { kinds: await loadArtKinds(await fetchSources(sources)), records: sources.map((source) => source.record) };
}

function globRecords(): Record<string, ArtRecord> {
  return import.meta.glob<ArtRecord>("../art/assets/*/asset.json", { eager: true, import: "default" });
}

function globGlbs(): Record<string, string> {
  return import.meta.glob<string>("../art/assets/*/*.glb", { eager: true, query: "?url", import: "default" });
}

async function fetchSources(sources: { record: ArtRecord; url: string }[], load = loadOnce): Promise<{ record: ArtRecord; glb: ArrayBuffer }[]> {
  return Promise.all(sources.map(async ({ record, url }) => ({ record, glb: await load(url, readModel) })));
}

/** Pairs each accepted asset.json with its own drawn version's GLB URL, by its folder. */
export function acceptedSources(records: Record<string, ArtRecord>, glbs: Record<string, string>): { record: ArtRecord; url: string }[] {
  return pairSources(records, glbs).filter((source) => source.record.status === "accepted");
}

function pairSources(records: Record<string, ArtRecord>, glbs: Record<string, string>, tool?: ArtTool): { record: ArtRecord; url: string }[] {
  return Object.entries(records)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([file, record]) => {
      const url = glbs[`${file.slice(0, file.lastIndexOf("/") + 1)}${record.versions[tool ?? record.drawn].glb.file}`];
      return url === undefined ? [] : [{ record, url }];
    });
}

/** The seam over the given assets' GLBs: one merged geometry per kind and state. */
export async function loadArtKinds(assets: { record: ArtRecord; glb: ArrayBuffer }[]): Promise<ArtKinds> {
  const geometries = new Map<string, BufferGeometry>();
  const moving = new Map<string, Record<string, MovingPart>>();
  const lights = new Map<string, ArtLight>();
  const loader = new GLTFLoader();
  for (const { record, glb } of assets) {
    const gltf = await loader.parseAsync(glb, "");
    gltf.scene.updateMatrixWorld(true);
    lights.set(record.kind, record.light ?? "toon");
    for (const state of record.states) {
      const node = gltf.scene.getObjectByName(state);
      if (node === undefined) throw new Error(`${record.id}.glb has no state "${state}"`);
      const parts: BufferGeometry[] = [];
      node.traverse((child) => {
        if (child instanceof Mesh) parts.push(gameGeometry(child.geometry as BufferGeometry, child));
      });
      geometries.set(key(record.kind, state), parts.length === 1 ? parts[0]! : mergeGeometries(parts)!);
      const own: Record<string, MovingPart> = {};
      for (const part of record.parts ?? []) {
        const mesh = gltf.scene.getObjectByName(`${state}-${part}`);
        if (mesh instanceof Mesh) own[part] = { geometry: gameGeometry(mesh.geometry as BufferGeometry, mesh), joint: record.joints?.[`${state}-${part}`] };
      }
      moving.set(key(record.kind, state), own);
    }
  }

  const materials = new Map<Texture, MeshToonMaterial>();
  const time = { value: 0 };
  let smooth: MeshLambertMaterial | undefined;
  return {
    has: (kind, state) => (state === undefined ? [...geometries.keys()].some((name) => name.startsWith(`${kind}/`)) : geometries.has(key(kind, state))),
    geometry: (kind, state, placeholder) => geometries.get(key(kind, state)) ?? placeholder(),
    draw(kind, state, count, placeholder, ramp, light = "toon") {
      const fromAsset = geometries.get(key(kind, state));
      let material: MeshToonMaterial | MeshLambertMaterial;
      if (light === "smooth" || lights.get(kind) === "smooth") material = smooth ??= swaying(new MeshLambertMaterial({ vertexColors: true }), time);
      else {
        if (!materials.has(ramp)) materials.set(ramp, swaying(new MeshToonMaterial({ vertexColors: true, gradientMap: ramp }), time));
        material = materials.get(ramp)!;
      }
      const mesh = new InstancedMesh(fromAsset ?? placeholder(), material, count);
      mesh.userData.fromAsset = fromAsset !== undefined;
      addParts(mesh, moving.get(key(kind, state)) ?? {});
      return mesh;
    },
    tick(seconds) {
      time.value = seconds;
    },
  };
}

/** A moving part to draw: its geometry in the body's frame, and its joint (the body's origin if it names none). */
export interface MovingPart {
  geometry: BufferGeometry;
  joint?: Joint;
}

/** Puts moving parts on a body, each a child InstancedMesh in its userData.parts. */
export function addParts(body: InstancedMesh, moving: Record<string, MovingPart>): void {
  const parts: Record<string, InstancedMesh> = (body.userData.parts = {});
  // How to pose what hangs on each part, by its name, and on the body, by "".
  const hanging = new Map<string, ((instance: number, turn?: Quaternion, size?: number) => void)[]>();
  for (const [name, { geometry, joint }] of Object.entries(moving)) {
    const part = new InstancedMesh(geometry, body.material as Material, 0);
    const base = (): InstancedMesh => (joint?.on === undefined ? body : parts[joint.on]!);
    // What the part hangs on has the part's instances too, so it follows whatever the game sets there, until one is posed.
    let own: InstancedBufferAttribute | undefined;
    Object.defineProperty(part, "count", { get: () => body.count });
    Object.defineProperty(part, "instanceMatrix", { get: () => own ?? base().instanceMatrix });
    Object.defineProperty(part, "instanceColor", { get: () => body.instanceColor });
    part.frustumCulled = false;
    part.name = name;
    const at = new Vector3().fromArray(joint?.at ?? [0, 0, 0]);
    const set = (instance: number, turn?: Quaternion, size = 1): void => {
      if (own === undefined) {
        if (turn === undefined) return;
        own = new InstancedBufferAttribute(base().instanceMatrix.array.slice(), 16);
      }
      base().getMatrixAt(instance, posed);
      if (turn !== undefined) posed.multiply(about.compose(hinge.copy(at).multiplyScalar(size).applyQuaternion(turn).negate().add(at), turn, sized.setScalar(size)));
      part.setMatrixAt(instance, posed);
      own.needsUpdate = true;
    };
    // The parts hanging on this one go with it, at rest until they are posed again.
    const pose = (instance: number, turn?: Quaternion, size?: number): void => {
      set(instance, turn, size);
      for (const rest of hanging.get(name) ?? []) rest(instance);
    };
    part.userData.pose = pose;
    const on = joint?.on ?? "";
    hanging.set(on, [...(hanging.get(on) ?? []), pose]);
    body.add(part);
    parts[name] = part;
  }
  const rests = hanging.get("") ?? [];
  if (rests.length === 0) return;
  // A creature placed anew has every part at rest: the game packs its creatures afresh each frame, so the one now at an
  // instance may not be the one posed there last.
  body.setMatrixAt = (instance, matrix) => {
    InstancedMesh.prototype.setMatrixAt.call(body, instance, matrix);
    for (const rest of rests) rest(instance);
    return body;
  };
}

const posed = new Matrix4();
const about = new Matrix4();
const hinge = new Vector3();
const sized = new Vector3();

/** Turns one creature's part about its joint, from rest, in the body's frame, and draws it this much of its size there; the parts hanging on it go with it. Set the
 * body's matrix first (that lays every part at rest), then pose from the body outward, each frame. A kind without the part is left as it is. */
export function posePart(body: InstancedMesh, part: string, instance: number, turn: Quaternion, size?: number): void {
  const parts = body.userData.parts as Record<string, InstancedMesh> | undefined;
  (parts?.[part]?.userData.pose as ((instance: number, turn: Quaternion, size?: number) => void) | undefined)?.(instance, turn, size);
}

function key(kind: string, state: string): string {
  return `${kind}/${state}`;
}

// What the game draws from: unindexed flat triangles with position, normal, rgb colour and sway, in the node's frame.
function gameGeometry(source: BufferGeometry, node: Mesh): BufferGeometry {
  const flat = (source.index ? source.toNonIndexed() : source.clone()).applyMatrix4(node.matrixWorld);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", flat.getAttribute("position"));
  if (flat.getAttribute("normal")) geometry.setAttribute("normal", flat.getAttribute("normal"));
  else geometry.computeVertexNormals();
  const colour = flat.getAttribute("color");
  const rgb = new Float32Array(colour.count * 3);
  for (let i = 0; i < colour.count; i += 1) {
    rgb[i * 3] = colour.getX(i);
    rgb[i * 3 + 1] = colour.getY(i);
    rgb[i * 3 + 2] = colour.getZ(i);
  }
  geometry.setAttribute("color", new BufferAttribute(rgb, 3));
  const sway = flat.getAttribute("_sway");
  geometry.setAttribute("sway", sway ? new BufferAttribute(Float32Array.from({ length: sway.count }, (_, i) => sway.getX(i)), 1) : new BufferAttribute(new Float32Array(colour.count), 1));
  return geometry;
}

// A live thing's material (the banded toon or the smooth Lambert), bending each vertex a little by its sway weight, out
// of step from thing to thing.
function swaying<M extends MeshToonMaterial | MeshLambertMaterial>(material: M, time: { value: number }): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swayTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float sway;\nuniform float swayTime;")
      .replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "float swayPhase = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;",
          "#else",
          "float swayPhase = 0.0;",
          "#endif",
          "transformed.x += sway * 0.04 * sin(swayTime * 1.8 + swayPhase);",
          "transformed.z += sway * 0.03 * sin(swayTime * 1.3 + swayPhase * 1.7);",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => `little-forest-sway-${material.type}`;
  return material;
}
