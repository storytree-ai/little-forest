// Draws a rabbit .glb on the game's own meadow stage, under its fixed orthographic camera, toon bands and lights, so
// the head-to-head shows each tool's rabbit as the game would draw it. ?tool=blender|sculta&cells=<cells across>
import { Box3, Group, Mesh, MeshToonMaterial, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WebGLRenderer, DataTexture, NearestFilter, RedFormat, BufferGeometry } from "three";
import { buildMeadowStage, RABBIT_CELLS } from "../../../../packages/look-and-sound/src/meadow-stage.ts";

const params = new URLSearchParams(location.search);
const tool = params.get("tool") ?? "blender";
const cellsAcross = Number(params.get("cells") ?? 14);

const stage = buildMeadowStage(1);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
stage.resize(innerWidth, innerHeight);
const zoom = 14 / cellsAcross;
stage.camera.zoom = zoom;
stage.camera.updateProjectionMatrix();

// The same three-step ramp as the ground's.
const ramp = new DataTexture(new Uint8Array([150, 210, 255]), 3, 1, RedFormat);
ramp.minFilter = NearestFilter;
ramp.magFilter = NearestFilter;
ramp.needsUpdate = true;

const gltf = await new GLTFLoader().loadAsync(`../${tool}/rabbit.glb`);
// One geometry, one material: how the game would draw it, instanced per kind.
const parts: BufferGeometry[] = [];
gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse((node) => {
  if (node instanceof Mesh) {
    const geometry = (node.geometry as BufferGeometry).clone().applyMatrix4(node.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) if (!["position", "normal", "color"].includes(name)) geometry.deleteAttribute(name);
    if (geometry.index) parts.push(geometry.toNonIndexed());
    else parts.push(geometry);
  }
});
const geometry = mergeGeometries(parts.map((p) => {
  if (!p.getAttribute("color")) throw new Error("a part has no vertex colours");
  const c = p.getAttribute("color");
  if (c.itemSize === 4) {
    const rgb = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i += 1) { rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i); }
    p.setAttribute("color", new (c.constructor as any)(rgb, 3));
  }
  return p;
}))!;
geometry.computeVertexNormals();
const size = new Box3().setFromBufferAttribute(geometry.getAttribute("position") as any).getSize(new Vector3());
const scale = RABBIT_CELLS / Math.max(size.x, size.z);
const material = new MeshToonMaterial({ vertexColors: true, gradientMap: ramp });

const triangles = geometry.getAttribute("position").count / 3;
const spots: [number, number, number][] = cellsAcross >= 10 ? [[0, 0, 0.3], [-2.2, 1.4, 2.2], [2.1, -1.2, -0.8], [1.2, 2.3, 1.2]] : [[0, 0, 0.5]];
const herd = new Group();
for (const [x, z, turn] of spots) {
  const rabbit = new Mesh(geometry, material);
  rabbit.scale.setScalar(scale);
  rabbit.position.set(x, 0, z);
  rabbit.rotation.y = turn;
  herd.add(rabbit);
}
stage.scene.add(herd);
// Close up, aim the same camera (same direction, same projection) at the rabbit's middle rather than the meadow's.
if (cellsAcross < 10) {
  const middle = new Vector3(0, (size.y * scale) / 2, 0);
  stage.camera.position.add(middle);
  stage.camera.lookAt(middle);
}
let frames = 0;
renderer.setAnimationLoop(() => {
  renderer.render(stage.scene, stage.camera);
  frames += 1;
  if (frames === 10) document.title = `ready ${tool} ${triangles}`;
});
