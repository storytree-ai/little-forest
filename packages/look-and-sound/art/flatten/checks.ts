// The flattened kit pieces' checks, in plain Node with no Blender and no kit (so CI runs them): every piece the
// flattening record lists has its three pictures, each the size and kind the record says and the hash it records;
// the ground has its two; the proxy shapes are one mesh per piece with no UVs, textures or materials; and nothing
// else is in the folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import path from "node:path";

import { sha256 } from "../check/checks.ts";
import { parseGlb } from "../check/glb.ts";

export interface FlattenConfig {
  kit: { name: string; blend: string; box: string; bucket: string };
  camera: { elevation: number; azimuth: number };
  pixelsPerCell: number;
  kinds: Record<string, { cells: number; along: string; proxy: string }>;
  pieces: { id: string; kind: string; objects: string[] }[];
  ground: { id: string; cells: number; pixelsPerCell: number };
}

export interface Picture {
  file: string;
  sha256: string;
}

export interface FlatPiece {
  id: string;
  kind: string;
  objects: string[];
  cellsPerKitUnit: number;
  /** The pictures' width and height in pixels. */
  pixels: [number, number];
  /** Where the piece's ground point falls, in pixels from the pictures' top left. */
  ground: [number, number];
  /** The depth picture's 0 and 1, in cells behind the ground point along the camera's view. */
  depth: { near: number; far: number };
  /** Its box in cells, along the game's x, y (up) and z. */
  cells: [number, number, number];
  files: { colour: Picture; normal: Picture; depth: Picture };
}

export interface Flattened {
  about: string;
  camera: FlattenConfig["camera"];
  pixelsPerCell: number;
  pieces: FlatPiece[];
  proxies: Picture & { meshes: string[] };
  ground: { cells: number; pixelsPerCell: number; pixels: [number, number]; files: { colour: Picture; normal: Picture } };
  sheets: { contact: Picture; scene: Picture };
}

export function loadFlatten(art: string): { config: FlattenConfig; folder: string; record: string } {
  return {
    config: JSON.parse(readFileSync(path.join(art, "flatten", "flatten.json"), "utf8")) as FlattenConfig,
    folder: path.join(art, "flattened"),
    record: path.join(art, "flattened", "flattened.json"),
  };
}

interface Header {
  width: number;
  height: number;
  /** PNG only: its colour type (0 grey, 2 RGB, 6 RGBA) and bits a channel. */
  colourType?: number;
  bits?: number;
}

/** A PNG's or a WebP's size (and a PNG's colour type and depth), from its header alone. */
export function pictureHeader(bytes: Uint8Array): Header {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
  if (bytes[0] === 0x89 && text(1, 3) === "PNG") {
    return { width: view.getUint32(16), height: view.getUint32(20), bits: bytes[24], colourType: bytes[25] };
  }
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const chunk = text(12, 4);
    if (chunk === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L") {
      const b = view.getUint32(21, true);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      const u24 = (at: number) => bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
      return { width: u24(24) + 1, height: u24(27) + 1 };
    }
  }
  throw new Error("neither a PNG nor a WebP");
}

/** An 8-bit RGBA PNG's pixels, top row first, four bytes a pixel, as stored (straight alpha). */
export function readRgbaPng(bytes: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  const { width, height, colourType, bits } = pictureHeader(bytes);
  if (colourType !== 6 || bits !== 8 || bytes[28] !== 0) throw new Error("not an 8-bit RGBA PNG without interlacing");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = view.getUint32(at);
    if (String.fromCharCode(...bytes.subarray(at + 4, at + 8)) === "IDAT") chunks.push(bytes.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const rgba = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? rgba[y * stride + x - 4]! : 0;
      const up = y > 0 ? rgba[(y - 1) * stride + x]! : 0;
      const corner = x >= 4 && y > 0 ? rgba[(y - 1) * stride + x - 4]! : 0;
      const guess = left + up - corner;
      const nearest = Math.abs(guess - left) <= Math.abs(guess - up) && Math.abs(guess - left) <= Math.abs(guess - corner) ? left : Math.abs(guess - up) <= Math.abs(guess - corner) ? up : corner;
      const add = [0, left, up, (left + up) >> 1, nearest][filter]!;
      rgba[y * stride + x] = (line[x]! + add) & 0xff;
    }
  }
  return { width, height, rgba };
}

export function checkFlattened(art: string): string[] {
  const { config, folder, record } = loadFlatten(art);
  if (!existsSync(record)) return [`no flattened/flattened.json: run pnpm art flatten on the Mint box`];
  const flat = JSON.parse(readFileSync(record, "utf8")) as Flattened;
  const problems: string[] = [];
  const listed = new Set(["flattened.json"]);

  function picture(owner: string, entry: Picture | undefined, want: Partial<Header>): void {
    if (entry === undefined) return void problems.push(`${owner}: no picture recorded`);
    listed.add(entry.file);
    const file = path.join(folder, entry.file);
    if (!existsSync(file)) return void problems.push(`${owner}: no ${entry.file}`);
    const bytes = new Uint8Array(readFileSync(file));
    if (sha256(bytes) !== entry.sha256) problems.push(`${owner}: ${entry.file}'s hash is not the one recorded`);
    let header: Header;
    try {
      header = pictureHeader(bytes);
    } catch (error) {
      return void problems.push(`${owner}: ${entry.file} is ${(error as Error).message}`);
    }
    for (const [key, value] of Object.entries(want)) {
      if (header[key as keyof Header] !== value) problems.push(`${owner}: ${entry.file}'s ${key} is ${header[key as keyof Header]}, not ${value}`);
    }
  }

  if (JSON.stringify(flat.camera) !== JSON.stringify(config.camera)) problems.push(`the pictures were flattened at ${JSON.stringify(flat.camera)}, flatten.json says ${JSON.stringify(config.camera)}`);
  if (flat.pixelsPerCell !== config.pixelsPerCell) problems.push(`the pictures are at ${flat.pixelsPerCell} pixels a cell, flatten.json says ${config.pixelsPerCell}`);

  const made = new Map(flat.pieces.map((piece) => [piece.id, piece]));
  for (const want of config.pieces) {
    const piece = made.get(want.id);
    if (piece === undefined) {
      problems.push(`${want.id}: not flattened`);
      continue;
    }
    if (piece.kind !== want.kind || JSON.stringify(piece.objects) !== JSON.stringify(want.objects)) problems.push(`${want.id}: flattened from ${piece.objects.join(", ")} as ${piece.kind}, flatten.json says ${want.objects.join(", ")} as ${want.kind}`);
    const [width, height] = piece.pixels;
    picture(want.id, piece.files.colour, { width, height, colourType: 6, bits: 8 });
    picture(want.id, piece.files.normal, { width, height, colourType: 6, bits: 8 });
    picture(want.id, piece.files.depth, { width, height, colourType: 0, bits: 16 });
    if (!(piece.depth.near <= piece.depth.far)) problems.push(`${want.id}: its depth runs from ${piece.depth.near} to ${piece.depth.far}`);
  }
  for (const id of made.keys()) if (!config.pieces.some((piece) => piece.id === id)) problems.push(`${id}: flattened but not in flatten.json`);

  const side = config.ground.cells * config.ground.pixelsPerCell;
  if (flat.ground === undefined) problems.push("the ground is not made");
  else {
    if (flat.ground.cells !== config.ground.cells || flat.ground.pixelsPerCell !== config.ground.pixelsPerCell) problems.push(`the ground was made at ${flat.ground.cells} cells and ${flat.ground.pixelsPerCell} pixels a cell, flatten.json says ${config.ground.cells} and ${config.ground.pixelsPerCell}`);
    picture("ground", flat.ground.files.colour, { width: side, height: side });
    picture("ground", flat.ground.files.normal, { width: side, height: side });
  }

  if (flat.proxies === undefined) problems.push("no proxy shapes recorded");
  else {
    listed.add(flat.proxies.file);
    const file = path.join(folder, flat.proxies.file);
    if (!existsSync(file)) problems.push(`no ${flat.proxies.file}`);
    else {
      const bytes = new Uint8Array(readFileSync(file));
      if (sha256(bytes) !== flat.proxies.sha256) problems.push(`${flat.proxies.file}'s hash is not the one recorded`);
      const { json } = parseGlb(bytes);
      const meshes = (json.meshes ?? []).map((mesh) => mesh.name ?? "").sort();
      const wanted = config.pieces.map((piece) => piece.id).sort();
      if (JSON.stringify(meshes) !== JSON.stringify(wanted)) problems.push(`the proxy shapes are ${meshes.join(", ")}, not one for each piece`);
      for (const key of ["images", "textures", "samplers", "materials"] as const) if ((json[key] ?? []).length > 0) problems.push(`the proxy shapes carry ${key}`);
      for (const mesh of json.meshes ?? []) {
        for (const primitive of mesh.primitives) {
          if (Object.keys(primitive.attributes).some((name) => name.startsWith("TEXCOORD"))) problems.push(`${mesh.name}'s proxy shape has UVs`);
        }
      }
    }
  }

  picture("the contact sheet", flat.sheets?.contact, {});
  picture("the scene", flat.sheets?.scene, {});

  for (const file of readdirSync(folder)) if (!listed.has(file)) problems.push(`flattened/${file} is not in flattened.json`);
  return problems;
}
