// How the pictures and models are asked for. The game passes in its own way, which tries a file again until it arrives (the
// tablet's loading.ts); the art factory's renderer, on this computer, asks once.
import { type Texture, TextureLoader } from "three";

/** Fetches a file and gives what `read` makes of it. A file `read` throws at has not arrived. */
export type LoadFile = <T>(url: string, read: (file: ArrayBuffer) => T | Promise<T>) => Promise<T>;

export const loadOnce: LoadFile = async (url, read) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return read(await response.arrayBuffer());
};

/** A picture as a texture, as three.js loads one. */
export async function readTexture(file: ArrayBuffer): Promise<Texture> {
  const url = URL.createObjectURL(new Blob([file]));
  try {
    return await new TextureLoader().loadAsync(url);
  } catch {
    throw new Error("not a picture");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A model as it came, if it is a whole GLB: its header says what it is and how long. */
export function readModel(glb: ArrayBuffer): ArrayBuffer {
  const header = new DataView(glb);
  if (glb.byteLength < 12 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(8, true) !== glb.byteLength) throw new Error("not a whole model");
  return glb;
}
