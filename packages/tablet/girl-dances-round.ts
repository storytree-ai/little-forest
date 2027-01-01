// For seen-girl-dances.ts alone, and never in the game: the locked girl skipping at the opening and for the rain, drawn by herself in her own
// small scene from the front, the back and both sides; and from all round, counting how much of what is seen is what her dress is to cover.
import { RAIN_DANCE_SECONDS } from "@little-forest/hands/spirit";
import { wakesAlong } from "@little-forest/look-and-sound/forest-spirit";
import { buildLockedGirl, gameGirl } from "@little-forest/look-and-sound/locked-girl";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { OrthographicCamera, type ShaderMaterial, type SkinnedMesh, WebGLRenderer, WebGLRenderTarget } from "three";

import { mark, paint, sceneOf } from "./girl-round.ts";
import { DANCES_FOR } from "./src/opening.ts";

const FPS = 60;
const ROUND = (AZIMUTH_DEGREES * Math.PI) / 180;
const LASTS = { wakes: DANCES_FOR, rain: RAIN_DANCE_SECONDS } as const;
const SIZE = [150, 190] as const;

/** Four rows of pictures, from her front, back, left and right; and the most that shows of her hips, and of her legs just over her hem. */
export async function dancesRound(dance: keyof typeof LASTS): Promise<{ strip: string[]; hips: number; low: number; high: number }> {
  const renderer = new WebGLRenderer({ canvas: new OffscreenCanvas(10, 10), antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(...SIZE, false);
  const her = buildLockedGirl(await gameGirl(async (url, read) => read(await (await fetch(url)).arrayBuffer())), 48);
  const shades = her.skins.map((skin: SkinnedMesh) => (skin.material as ShaderMaterial).uniforms.shade!.value ** 2);
  mark(her);
  const shown = shades.map((shade) => paint(`mix( vec3( 0.15, 0.13, 0.24 ), vec3( 0.72, 0.61, 0.88 ), ${(shade * 3).toFixed(3)} )`));
  const counted = paint("bare > 0.3 ? 1.0 : 0.0, 1.0, bare > 0.8 ? 1.0 : 0.0");
  const scene = sceneOf(her.skins[0]!);
  const eye = new OrthographicCamera(-0.55, 0.55, 0.75, -0.643, 0.1, 40);
  const from = (up: number, way: number): void => {
    eye.position.set(Math.sin(way) * Math.cos(up), Math.sin(up), Math.cos(way) * Math.cos(up)).multiplyScalar(10);
    eye.position.y += 0.55;
    eye.lookAt(0, 0.55, 0);
  };
  const target = new WebGLRenderTarget(150, 190);
  const pixels = new Uint8Array(150 * 190 * 4);
  const rows: string[][] = [[], [], [], []];
  const worst = { hips: 0, low: 0, high: 0 };
  her.place(20, 20, 1, false);
  const lasts = LASTS[dance];
  const frames = Math.round((lasts + 0.6) * FPS);
  // A picture each twentieth of a second through the rain, and so of a stretch of the opening's skip.
  const first = dance === "wakes" ? 2 * FPS : 0;
  for (let frame = 1; frame <= frames; frame += 1) {
    const through = frame / FPS / lasts;
    const { over, nearer } = dance === "wakes" ? wakesAlong(through) : { over: 0, nearer: 0 };
    her.place(20 + over * Math.cos(ROUND) + nearer * Math.sin(ROUND), 20 - over * Math.sin(ROUND) + nearer * Math.cos(ROUND), 1 + frame / FPS, false, through < 1 ? dance : undefined, through);
    if (frame > first && (frame - first) % 5 === 0 && rows[0]!.length < 20) {
      her.skins.forEach((skin, k) => (skin.material = shown[k]!));
      for (const [k, way] of [0, Math.PI, Math.PI / 2, -Math.PI / 2].entries()) {
        from(0.17, her.heading + way);
        renderer.setRenderTarget(null);
        renderer.setClearColor(0xd9c9a3, 1);
        renderer.clear();
        renderer.render(scene, eye);
        rows[k]!.push(btoa(String.fromCharCode(...new Uint8Array(await (await (renderer.domElement as unknown as OffscreenCanvas).convertToBlob()).arrayBuffer()))));
      }
    }
    if (frame % 3 !== 0) continue;
    for (const skin of her.skins) skin.material = counted;
    for (const up of [10, 28, 50]) for (let turn = 0; turn < 8; turn += 1) {
      from((up * Math.PI) / 180, (turn * Math.PI) / 4);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.readRenderTargetPixels(target, 0, 0, 150, 190, pixels);
      let [all, red, blue] = [0, 0, 0];
      for (let k = 0; k < pixels.length; k += 4) {
        if (pixels[k + 1]! > 100) all += 1;
        if (pixels[k]! > 100) red += 1;
        if (pixels[k + 2]! > 100) blue += 1;
      }
      const height = up < 20 ? "low" : "high";
      worst[height] = Math.max(worst[height], red / all);
      worst.hips = Math.max(worst.hips, blue / all);
    }
  }
  renderer.dispose();
  return { strip: rows.flat(), ...worst };
}
