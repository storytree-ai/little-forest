// For seen-girl-goes.ts (and seen-girl-idles.ts, by girl-idles-round.ts) alone, and never in the game: the locked girl drawn by herself in her own small scene, side on as she goes, with marks
// on the ground to see her feet against, and from all round at every pace, counting how much of what is seen is the tops of her legs.
import { createSpirit, GIRL_TRIPS } from "@little-forest/hands/spirit";
import { buildLockedGirl, gameGirl, type LockedGirl } from "@little-forest/look-and-sound/locked-girl";
import { BufferAttribute, DoubleSide, NoBlending, type Object3D, OrthographicCamera, ShaderMaterial, type SkinnedMesh, Vector3, WebGLRenderer, WebGLRenderTarget } from "three";

const FPS = 60;
const PACES = [1.3, 1.9, 2.2, 2.5, 3.4, 4.6];

// Shaded flat; or the tops of its legs red, its hips and the very tops blue as well, and all of her green, whatever covers them covering them.
export const paint = (shade: string): ShaderMaterial => new ShaderMaterial({
  side: DoubleSide,
  blending: NoBlending,
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
attribute float top;
varying float bare;
void main() {
  bare = top;
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
}`,
  fragmentShader: `varying float bare; void main() { gl_FragColor = vec4( ${shade}, 1.0 ); }`,
});

// Marks the corners of her limbs that her dress is to cover: her hips and the top third of her thighs, 1; and the rest down to her hem, 0.6.
export function mark({ skins, bones }: LockedGirl): void {
  const point = new Vector3();
  for (const skin of skins) {
    const { position, skinIndex, skinWeight } = skin.geometry.attributes as Record<string, BufferAttribute>;
    const top = new Float32Array(position!.count);
    const limbs = Math.abs(skin.material instanceof ShaderMaterial ? skin.material.uniforms.shade!.value ** 2 - 0.22 : 1) < 0.01;
    for (let k = 0; limbs && k < top.length; k += 1) {
      let most = 0;
      for (let j = 1; j < 4; j += 1) if (skinWeight!.getComponent(k, j) > skinWeight!.getComponent(k, most)) most = j;
      const joint = skinIndex!.getComponent(k, most);
      const { name } = skin.skeleton.bones[joint]!;
      if (/^(pelvis|spine_01)$/.test(name)) top[k] = 1;
      if (/^thigh_/.test(name)) top[k] = point.fromBufferAttribute(position!, k).applyMatrix4(skin.skeleton.boneInverses[joint]!).length() / bones[name.replace("thigh", "calf")]!.position.length();
      if (/^thigh_/.test(name)) top[k] = top[k]! < 0.33 ? 1 : top[k]! < 0.45 ? 0.6 : 0;
    }
    skin.geometry.setAttribute("top", new BufferAttribute(top, 1));
  }
}

export const sceneOf = (part: Object3D): Object3D => (part.parent === null ? part : sceneOf(part.parent));

export async function round(): Promise<{ strips: Record<string, string[]>; bare: { pace: number; private: number; low: number; high: number; said: string }[] }> {
  const canvas = document.querySelector("canvas")!;
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(300, 320, false);
  const files = (): ReturnType<typeof gameGirl> => gameGirl(async (url, read) => read(await (await fetch(url)).arrayBuffer()));
  const eye = new OrthographicCamera(-0.6, 0.6, 1.1, -0.18, 0.1, 40);

  // She goes along the screen of these, to its right, seen from her side.
  const strips: Record<string, string[]> = {};
  const goes = { across: 7, near: 2, chasing: 0, opening: 0 };
  for (const [name, far] of Object.entries(goes)) {
    const her = buildLockedGirl(await files(), 48);
    const shades = her.skins.map((skin: SkinnedMesh) => (skin.material as ShaderMaterial).uniforms.shade!.value ** 2);
    mark(her);
    her.skins.forEach((skin, k) => (skin.material = paint(`mix( vec3( 0.15, 0.13, 0.24 ), vec3( 0.72, 0.61, 0.88 ), ${(shades[k]! * 3).toFixed(3)} )`)));
    const spirit = createSpirit(10, 20, GIRL_TRIPS);
    her.place(10, 20, 1, false);
    if (far > 0) spirit.goTo(10 + far, 20, () => {});
    strips[name] = [];
    const every = far === 7 || name === "chasing" ? 4 : 6;
    for (let frame = 1; frame <= 32 * every; frame += 1) {
      const seconds = frame / FPS;
      if (name === "chasing") spirit.chase(99, 20, Math.min(2.5, (2.5 * seconds) / 0.7));
      if (name === "opening") spirit.chase(14, 20, 0.45 + (1.9 - 0.45) * Math.min(1, (14 - spirit.x) / 1.4));
      spirit.step(1 / FPS);
      her.place(spirit.x, 20, 1 + seconds, spirit.travelling, undefined, undefined, undefined, { chasing: name === "chasing" });
      if (frame % every !== 0) continue;
      // Her own scene goes with her, so the marks on the ground go by: one every half a cell.
      eye.position.set(0, 0, 10);
      eye.lookAt(0, 0, 0);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0xd9c9a3, 1);
      renderer.clear();
      renderer.render(sceneOf(her.skins[0]!), eye);
      const shot = new OffscreenCanvas(150, 160);
      const draw = shot.getContext("2d")!;
      draw.drawImage(canvas, 0, 0, 150, 160);
      draw.fillStyle = "#5b4a2c";
      draw.fillRect(0, 138, 150, 1);
      for (let at = Math.ceil((spirit.x - 1) * 2) / 2; at < spirit.x + 1; at += 0.5) draw.fillRect(75 + ((at - spirit.x) / her.size) * 125, 138, 2, 8);
      strips[name]!.push(btoa(String.fromCharCode(...new Uint8Array(await (await shot.convertToBlob()).arrayBuffer()))));
    }
  }

  const target = new WebGLRenderTarget(160, 160);
  const pixels = new Uint8Array(160 * 160 * 4);
  const bare = [];
  for (const pace of PACES) {
    const her = buildLockedGirl(await files(), 48);
    mark(her);
    for (const skin of her.skins) skin.material = paint("bare > 0.3 ? 1.0 : 0.0, 1.0, bare > 0.8 ? 1.0 : 0.0");
    let [x, speed, seen, shown] = [10, 0, 0, 0];
    const worst = { private: 0, low: 0, high: 0 };
    her.place(x, 20, 1, false);
    for (let frame = 1; frame <= 4.2 * FPS; frame += 1) {
      speed = Math.min(speed + 4 / FPS, Math.max(speed - 5 / FPS, frame > 2.6 * FPS ? 0 : pace));
      x += speed / FPS;
      her.place(x, 20, 1 + frame / FPS, speed > 0);
      if (frame % 3 !== 0) continue;
      for (const up of [10, 28, 50]) for (let turn = 0; turn < 8; turn += 1) {
        const [high, way] = [(up * Math.PI) / 180, (turn * Math.PI) / 4];
        eye.position.set(Math.sin(way) * Math.cos(high), Math.sin(high), Math.cos(way) * Math.cos(high)).multiplyScalar(10);
        eye.position.y += 0.45;
        eye.lookAt(0, 0.45, 0);
        Object.assign(eye, { left: -0.65, right: 0.65, top: 0.65, bottom: -0.65 });
        eye.updateProjectionMatrix();
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(sceneOf(her.skins[0]!), eye);
        renderer.readRenderTargetPixels(target, 0, 0, 160, 160, pixels);
        let [all, red, blue] = [0, 0, 0];
        for (let k = 0; k < pixels.length; k += 4) {
          if (pixels[k + 1]! > 100) all += 1;
          if (pixels[k]! > 100) red += 1;
          if (pixels[k + 2]! > 100) blue += 1;
        }
        seen += 1;
        if (red > 0) shown += 1;
        const from = up < 20 ? "low" : "high";
        worst[from] = Math.max(worst[from], red / all);
        worst.private = Math.max(worst.private, blue / all);
      }
    }
    const share = (of: number): string => `${(of * 100).toFixed(2)}%`;
    bare.push({ pace, ...worst, said: `her hips and the tops of her thighs are at most ${share(worst.private)} of what is seen of her; her legs just over her hem show in ${shown} of ${seen} views, at most ${share(worst.high)} of her from the height she is drawn from or higher, and ${share(worst.low)} from near the ground` });
  }
  return { strips, bare };
}
