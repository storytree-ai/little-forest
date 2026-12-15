import { WebGLRenderer } from "three";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";

import { guardPage } from "./toddler-page.ts";

guardPage(window);

const stage = buildMeadowStage();
// On a weak tablet GPU the pixels drawn cost more than the things in the scene, so draw at pixel ratio 1 without MSAA.
const renderer = new WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
document.body.append(renderer.domElement);

function fit(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.resize(window.innerWidth, window.innerHeight);
  renderer.render(stage.scene, stage.camera);
}

window.addEventListener("resize", fit);
fit();
