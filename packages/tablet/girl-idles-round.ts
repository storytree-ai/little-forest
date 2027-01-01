// For seen-girl-idles.ts alone, and never in the game: the locked girl at each thing she does on her feet, left alone, drawn by herself in
// her own small scene, large, as the game sees her, with a dot where the thing is; and from all round, counting how much of what is seen is
// what her dress is to cover.
import { buildLockedGirl, gameGirl } from "@little-forest/look-and-sound/locked-girl";
import { AZIMUTH_DEGREES, towardCamera } from "@little-forest/look-and-sound/meadow-stage";
import { OrthographicCamera, type ShaderMaterial, type SkinnedMesh, Vector3, WebGLRenderer, WebGLRenderTarget } from "three";

import { mark, paint, sceneOf } from "./girl-round.ts";

const FPS = 60;
const ROUND = (AZIMUTH_DEGREES * Math.PI) / 180;
const from = (across: number, nearer: number, high: number) => ({ x: 20 + across * Math.cos(ROUND) + nearer * Math.sin(ROUND), y: 20 - across * Math.sin(ROUND) + nearer * Math.cos(ROUND), high });
type Spot = ReturnType<typeof from>;
const still = (at: Spot, high?: number) => () => ({ at, high });
interface Case {
  readonly doing: "about" | "offers" | "smells" | "trails" | "plays" | "watches" | "sits";
  readonly side: 1 | -1;
  readonly lasts: number;
  readonly thing?: (seconds: number) => { at: Spot; high: number | undefined };
}
export const CASES: Readonly<Record<string, Case>> = {
  about: { doing: "about", side: 1, lasts: 6 },
  "offers-right": { doing: "offers", side: 1, lasts: 6, thing: still(from(0.37, 0.1, 0.3)) },
  "offers-left": { doing: "offers", side: -1, lasts: 6, thing: still(from(-0.35, -0.2, 0.3)) },
  "offers-far": { doing: "offers", side: 1, lasts: 6, thing: still(from(1.6, 0.3, 0.3)) },
  "smells-right": { doing: "smells", side: 1, lasts: 6, thing: still(from(0.6, 0.1, 0.46)) },
  "smells-left": { doing: "smells", side: -1, lasts: 6, thing: still(from(-0.85, 0.4, 0.46)) },
  "smells-behind": { doing: "smells", side: 1, lasts: 6, thing: still(from(0.4, -0.5, 0.46)) },
  trails: { doing: "trails", side: 1, lasts: 6, thing: still(from(0.7, 0, -0.05)) },
  "trails-left": { doing: "trails", side: -1, lasts: 6, thing: still(from(-0.45, 0, -0.05)) },
  plays: { doing: "plays", side: 1, lasts: 6 },
  "watches-rabbit": { doing: "watches", side: -1, lasts: 8, thing: (t) => ({ at: from(-1.6 + 0.1 * t, 0.8, 0.3), high: -0.6 }) },
  "watches-by": { doing: "watches", side: -1, lasts: 8, thing: (t) => ({ at: from(-2.4 + 0.65 * t, 1, 0.3), high: -0.5 }) },
  "watches-butterfly": { doing: "watches", side: 1, lasts: 8, thing: (t) => ({ at: from(1.2 + 0.4 * Math.sin(t), 0.3, 1.3), high: 0.5 }) },
  "watches-heron": { doing: "watches", side: 1, lasts: 8, thing: (t) => ({ at: from(3 - 0.8 * t, -0.5, 3.4), high: 1 }) },
  butterfly: { doing: "sits", side: 1, lasts: 24 },
};

export async function idlesRound(name: string): Promise<{ strip: string[]; hips: number; low: number; high: number; where: string; least: string }> {
  const renderer = new WebGLRenderer({ canvas: new OffscreenCanvas(10, 10), antialias: true, preserveDrawingBuffer: true });
  const { doing, side, lasts, thing } = CASES[name]!;
  const files = await gameGirl(async (url, read) => read(await (await fetch(url)).arrayBuffer()));
  const her = buildLockedGirl(files, 48);
  const shades = her.skins.map((skin: SkinnedMesh) => (skin.material as ShaderMaterial).uniforms.shade!.value ** 2);
  mark(her);
  const shown = shades.map((shade) => paint(`mix( vec3( 0.15, 0.13, 0.24 ), vec3( 0.72, 0.61, 0.88 ), ${(shade * 3).toFixed(3)} )`));
  const counted = paint("bare > 0.3 ? 1.0 : 0.0, 1.0, bare > 0.8 ? 1.0 : 0.0");
  const scene = sceneOf(her.skins[0]!);
  const around = new OrthographicCamera(-0.7, 0.7, 0.7, -0.7, 0.1, 40);
  const target = new WebGLRenderTarget(160, 160);
  const pixels = new Uint8Array(160 * 160 * 4);
  const strip: string[] = [];
  const worst = { hips: 0, low: 0, high: 0, where: "" };
  // Where the most of her legs over her hem shows, and she as seen from there.
  let [most, least] = [0, ""];
  her.place(20, 20, 1, false);
  const [W, H] = [240, 250];
  renderer.setSize(W, H, false);
  const view = her.eye.clone();
  const wide = 1.8 / her.size;
  Object.assign(view, { left: -wide / 2, right: wide / 2, bottom: -0.36 / her.size, top: -0.36 / her.size + (wide * H) / W });
  view.updateProjectionMatrix();
  const length = Math.min(lasts, 8);
  const every = Math.round((length * FPS) / 24);
  for (let frame = 1; frame <= length * FPS; frame += 1) {
    const seconds = frame / FPS;
    const now = thing?.(seconds);
    her.place(20, 20, 1 + seconds, false, undefined, undefined, { doing, seconds, left: lasts - seconds, side: now === undefined ? side : doing === "watches" ? ((now.at.x - 20) * Math.cos(ROUND) - (now.at.y - 20) * Math.sin(ROUND) < 0 ? -1 : 1) : side, held: doing === "sits" ? Math.min(1, seconds / 1.5) : 0, ...now });
    if (frame % every === 0) {
      her.skins.forEach((skin, k) => (skin.material = shown[k]!));
      renderer.setRenderTarget(null);
      renderer.setClearColor(0xd9c9a3, 1);
      renderer.clear();
      renderer.render(scene, view);
      const shot = new OffscreenCanvas(W, H);
      const draw = shot.getContext("2d")!;
      draw.drawImage(renderer.domElement, 0, 0);
      const dot = (at: Vector3, colour: string): void => {
        const away = at.sub(new Vector3(-4, 0, -4));
        const up = new Vector3().crossVectors(towardCamera(), new Vector3(Math.cos(ROUND), 0, -Math.sin(ROUND)));
        const [u, v] = [(away.x * Math.cos(ROUND) - away.z * Math.sin(ROUND)) / her.size, away.dot(up) / her.size];
        draw.fillStyle = colour;
        draw.beginPath();
        draw.arc(W / 2 + (u / wide) * W, H - ((v + 0.36 / her.size) / wide) * W, 4, 0, 7);
        draw.fill();
      };
      if (now !== undefined) dot(new Vector3(now.at.x - 24, now.at.high, now.at.y - 24), "#d33");
      if (doing === "sits") dot(her.hand(new Vector3()), "#36c");
      strip.push(btoa(String.fromCharCode(...new Uint8Array(await (await shot.convertToBlob()).arrayBuffer()))));
    }
    if (frame % 6 !== 0) continue;
    for (const skin of her.skins) skin.material = counted;
    for (const up of [10, 28, 50]) for (let turn = 0; turn < 8; turn += 1) {
      const [high, way] = [(up * Math.PI) / 180, (turn * Math.PI) / 4 + ROUND];
      around.position.set(Math.sin(way) * Math.cos(high), Math.sin(high), Math.cos(way) * Math.cos(high)).multiplyScalar(10);
      around.position.y += 0.45;
      around.lookAt(0, 0.45, 0);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, around);
      renderer.readRenderTargetPixels(target, 0, 0, 160, 160, pixels);
      let [all, red, blue] = [0, 0, 0];
      for (let k = 0; k < pixels.length; k += 4) {
        if (pixels[k + 1]! > 100) all += 1;
        if (pixels[k]! > 100) red += 1;
        if (pixels[k + 2]! > 100) blue += 1;
      }
      if (red / all > most) {
        most = red / all;
        worst.where = `${seconds.toFixed(1)} s, ${turn * 45} degrees round, ${up} up`;
        her.skins.forEach((skin, k) => (skin.material = shown[k]!));
        renderer.setRenderTarget(null);
        renderer.setClearColor(0xd9c9a3, 1);
        renderer.clear();
        renderer.render(scene, around);
        least = btoa(String.fromCharCode(...new Uint8Array(await (await (renderer.domElement as unknown as OffscreenCanvas).convertToBlob()).arrayBuffer())));
        for (const skin of her.skins) skin.material = counted;
      }
      const from = up < 20 ? "low" : "high";
      worst[from] = Math.max(worst[from], red / all);
      worst.hips = Math.max(worst.hips, blue / all);
    }
  }
  renderer.dispose();
  return { strip, least, ...worst };
}
