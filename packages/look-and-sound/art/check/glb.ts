// A small reader for the art factory's GLBs, so the checks run in plain Node with no Blender and no three.js loader.
// It reads the JSON chunk and gives each accessor as numbers, which is all the checks need.

export interface Gltf {
  asset?: { generator?: string; version?: string };
  scene?: number;
  scenes?: { nodes: number[] }[];
  buffers?: { byteLength: number }[];
  nodes?: { name?: string; mesh?: number; children?: number[]; skin?: number; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[];
  meshes?: { name?: string; primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[];
  materials?: unknown[];
  textures?: unknown[];
  images?: unknown[];
  samplers?: unknown[];
  animations?: unknown[];
  skins?: unknown[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
}

export interface Glb {
  readonly json: Gltf;
  /** The binary chunk, a view into the bytes given (so writing into an accessor's view writes into those bytes). */
  readonly bin: Uint8Array;
}

const MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

export function parseGlb(bytes: Uint8Array): Glb {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC) throw new Error("not a GLB file");
  if (view.getUint32(4, true) !== 2) throw new Error("not glTF 2.0");
  let offset = 12;
  let json: Gltf | undefined;
  let bin: Uint8Array = new Uint8Array(0);
  while (offset < bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === JSON_CHUNK) json = JSON.parse(new TextDecoder().decode(chunk)) as Gltf;
    else if (type === BIN_CHUNK) bin = chunk;
    offset += 8 + length;
  }
  if (json === undefined) throw new Error("the GLB has no JSON chunk");
  return { json, bin };
}

const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ARRAYS: Record<number, Float32ArrayConstructor | Uint32ArrayConstructor | Uint16ArrayConstructor | Uint8ArrayConstructor | Int16ArrayConstructor | Int8ArrayConstructor> = {
  5126: Float32Array,
  5125: Uint32Array,
  5123: Uint16Array,
  5121: Uint8Array,
  5122: Int16Array,
  5120: Int8Array,
};
const NORMALS: Record<number, number> = { 5123: 65535, 5121: 255, 5122: 32767, 5120: 127 };

export interface Accessor {
  /** The raw values, aliasing the GLB's bytes (copy the bytes first to change them). */
  readonly raw: Float32Array | Uint32Array | Uint16Array | Uint8Array | Int16Array | Int8Array;
  readonly itemSize: number;
  readonly count: number;
  /** Item i, component c, as a number (normalized integers read as 0..1). */
  get(i: number, c: number): number;
}

export function accessor(glb: Glb, index: number): Accessor {
  const info = glb.json.accessors?.[index];
  if (info === undefined || info.bufferView === undefined) throw new Error(`accessor ${index} is missing or sparse`);
  const bufferView = glb.json.bufferViews![info.bufferView]!;
  const Array_ = ARRAYS[info.componentType];
  if (Array_ === undefined) throw new Error(`accessor ${index} has component type ${info.componentType}`);
  const itemSize = SIZES[info.type]!;
  if (bufferView.byteStride !== undefined && bufferView.byteStride !== itemSize * Array_.BYTES_PER_ELEMENT) throw new Error(`accessor ${index} is interleaved`);
  const start = glb.bin.byteOffset + (bufferView.byteOffset ?? 0) + (info.byteOffset ?? 0);
  const raw = new Array_(glb.bin.buffer as ArrayBuffer, start, info.count * itemSize);
  const scale = info.normalized ? NORMALS[info.componentType]! : 1;
  return { raw, itemSize, count: info.count, get: (i, c) => raw[i * itemSize + c]! / scale };
}

export interface StateMesh {
  readonly name: string;
  readonly positions: Accessor[];
  readonly colours: (Accessor | undefined)[];
  readonly normals: (Accessor | undefined)[];
  /** Each primitive's triangles as vertex indices, three per triangle. */
  readonly triangles: number[][];
}

/** The GLB's named meshes (one per growth state), by node name. */
export function stateMeshes(glb: Glb): StateMesh[] {
  return (glb.json.nodes ?? [])
    .filter((node) => node.mesh !== undefined)
    .map((node) => {
      const mesh = glb.json.meshes![node.mesh!]!;
      const positions: Accessor[] = [];
      const colours: (Accessor | undefined)[] = [];
      const normals: (Accessor | undefined)[] = [];
      const triangles: number[][] = [];
      for (const primitive of mesh.primitives) {
        const position = accessor(glb, primitive.attributes.POSITION!);
        positions.push(position);
        colours.push(primitive.attributes.COLOR_0 === undefined ? undefined : accessor(glb, primitive.attributes.COLOR_0));
        normals.push(primitive.attributes.NORMAL === undefined ? undefined : accessor(glb, primitive.attributes.NORMAL));
        const indices = primitive.indices === undefined ? undefined : accessor(glb, primitive.indices);
        triangles.push(indices ? Array.from(indices.raw) : Array.from({ length: position.count }, (_, i) => i));
      }
      return { name: node.name ?? "", positions, colours, normals, triangles };
    });
}

/** A GLB from its JSON and binary chunk, each padded to four bytes as the format asks. */
export function writeGlb(json: Gltf, bin: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = Math.ceil(text.byteLength / 4) * 4;
  const binLength = Math.ceil(bin.byteLength / 4) * 4;
  const bytes = new Uint8Array(12 + 8 + jsonLength + (bin.byteLength > 0 ? 8 + binLength : 0));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.byteLength, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(text, 20);
  if (bin.byteLength > 0) {
    const at = 20 + jsonLength;
    view.setUint32(at, binLength, true);
    view.setUint32(at + 4, BIN_CHUNK, true);
    bytes.set(bin, at + 8);
  }
  return bytes;
}
