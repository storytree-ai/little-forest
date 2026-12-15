// Three renderers over the same simulation, each drawing every animal, plant and tree every frame:
// Canvas 2D and PixiJS draw isometric sprites from the atlas; three.js draws low-poly instanced
// meshes under a perspective camera. Each returns draw(sim, alpha, timeSeconds).

import { WORLD } from './sim.js';

const TILE_W = 64;
const TILE_H = 32;

function isoFit(width, height) {
  const worldW = WORLD * TILE_W;
  const worldH = WORLD * TILE_H + 64;
  const scale = Math.min(width / worldW, height / worldH);
  return {
    scale,
    ox: width / 2,
    oy: (height - worldH * scale) / 2 + 48 * scale,
  };
}

function trees(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    out.push([WORLD / 2 + Math.cos(t) * WORLD * 0.47, WORLD / 2 + Math.sin(t) * WORLD * 0.47]);
  }
  return out;
}

export function canvasRenderer(canvas, atlas, dpr) {
  const g = canvas.getContext('2d', { alpha: false });
  const fit = isoFit(canvas.width, canvas.height);
  const S = atlas.size;
  const ground = document.createElement('canvas');
  ground.width = canvas.width;
  ground.height = canvas.height;
  const order = [];
  const forest = trees(40);
  return (sim, alpha, time) => {
    const gg = g;
    gg.setTransform(1, 0, 0, 1, 0, 0);
    gg.fillStyle = '#8fbf6a';
    gg.fillRect(0, 0, canvas.width, canvas.height);
    // Ground: one diamond per grass cell, shaded by biomass.
    for (let cy = 0; cy < WORLD; cy++) {
      for (let cx = 0; cx < WORLD; cx++) {
        const v = sim.grass[cy * WORLD + cx];
        const sx = fit.ox + (cx - cy) * (TILE_W / 2) * fit.scale;
        const sy = fit.oy + (cx + cy) * (TILE_H / 2) * fit.scale;
        gg.fillStyle = `rgb(${110 + (1 - v) * 80 | 0},${150 + v * 50 | 0},80)`;
        gg.beginPath();
        gg.moveTo(sx, sy);
        gg.lineTo(sx + (TILE_W / 2) * fit.scale, sy + (TILE_H / 2) * fit.scale);
        gg.lineTo(sx, sy + TILE_H * fit.scale);
        gg.lineTo(sx - (TILE_W / 2) * fit.scale, sy + (TILE_H / 2) * fit.scale);
        gg.fill();
      }
    }
    // Everything standing, sorted back to front by depth (x + y).
    order.length = 0;
    for (let p = 0; p < sim.plants; p++) order.push(sim.pX[p] + sim.pY[p], 1, p);
    for (let i = 0; i < sim.n; i++) {
      const x = sim.prevX[i] + (sim.x[i] - sim.prevX[i]) * alpha;
      const y = sim.prevY[i] + (sim.y[i] - sim.prevY[i]) * alpha;
      order.push(x + y + (sim.kind[i] === 1 ? 0.5 : 0), 0, i);
    }
    for (let t = 0; t < forest.length; t++) order.push(forest[t][0] + forest[t][1], 2, t);
    const idx = [];
    for (let k = 0; k < order.length; k += 3) idx.push(k);
    idx.sort((a, b) => order[a] - order[b]);
    const sz = S * fit.scale * 0.9;
    for (const k of idx) {
      const type = order[k + 1];
      const id = order[k + 2];
      let wx;
      let wy;
      let fr;
      let lift = 0;
      let size = sz;
      if (type === 0) {
        wx = sim.prevX[id] + (sim.x[id] - sim.prevX[id]) * alpha;
        wy = sim.prevY[id] + (sim.y[id] - sim.prevY[id]) * alpha;
        if (sim.kind[id] === 0) {
          fr = atlas.frames.rabbit[((time * 8 + sim.phase[id]) | 0) % 4];
        } else {
          fr = atlas.frames.bee[((time * 20 + sim.phase[id]) | 0) % 2];
          lift = 18 * fit.scale + Math.sin(time * 3 + sim.phase[id]) * 4 * fit.scale;
          size = sz * 0.6;
        }
      } else if (type === 1) {
        wx = sim.pX[id];
        wy = sim.pY[id];
        const f = ((Math.sin(time * 1.5 + id) + 1) * 1.5) | 0;
        fr = (sim.pKind[id] === 0 ? atlas.frames.flower : atlas.frames.tuft)[Math.min(2, f)];
        size = sz * 0.7;
      } else {
        wx = forest[id][0];
        wy = forest[id][1];
        fr = atlas.frames.tree[0];
        size = sz * 2;
      }
      const sx = fit.ox + (wx - wy) * (TILE_W / 2) * fit.scale;
      const sy = fit.oy + (wx + wy) * (TILE_H / 2) * fit.scale;
      gg.drawImage(atlas.image || atlas.canvas, fr.x, fr.y, fr.w, fr.h, sx - size / 2, sy - size - lift, size, size);
    }
  };
}

export async function pixiRenderer(canvas, atlas, PIXI) {
  const app = new PIXI.Application();
  await app.init({
    canvas,
    width: canvas.width,
    height: canvas.height,
    background: '#8fbf6a',
    antialias: false,
    autoStart: false,
    sharedTicker: false,
    preference: 'webgl',
  });
  const fit = isoFit(canvas.width, canvas.height);
  const base = PIXI.Texture.from(atlas.canvas);
  const tex = {};
  for (const [name, list] of Object.entries(atlas.frames)) {
    tex[name] = list.map((f) => new PIXI.Texture({ source: base.source, frame: new PIXI.Rectangle(f.x, f.y, f.w, f.h) }));
  }
  const groundG = new PIXI.Graphics();
  app.stage.addChild(groundG);
  const layer = new PIXI.Container();
  app.stage.addChild(layer);
  const S = atlas.size;
  const sz = S * fit.scale * 0.9;
  const animals = [];
  const plants = [];
  const forest = trees(40);
  return (sim, alpha, time) => {
    if (animals.length === 0) {
      for (let i = 0; i < sim.n; i++) {
        const s = new PIXI.Sprite(sim.kind[i] === 0 ? tex.rabbit[0] : tex.bee[0]);
        s.anchor.set(0.5, 1);
        s.width = s.height = sim.kind[i] === 0 ? sz : sz * 0.6;
        layer.addChild(s);
        animals.push(s);
      }
      for (let p = 0; p < sim.plants; p++) {
        const s = new PIXI.Sprite(sim.pKind[p] === 0 ? tex.flower[0] : tex.tuft[0]);
        s.anchor.set(0.5, 1);
        s.width = s.height = sz * 0.7;
        s.x = fit.ox + (sim.pX[p] - sim.pY[p]) * (TILE_W / 2) * fit.scale;
        s.y = fit.oy + (sim.pX[p] + sim.pY[p]) * (TILE_H / 2) * fit.scale;
        s.zIndex = sim.pX[p] + sim.pY[p];
        layer.addChild(s);
        plants.push(s);
      }
      for (const [wx, wy] of forest) {
        const s = new PIXI.Sprite(tex.tree[0]);
        s.anchor.set(0.5, 1);
        s.width = s.height = sz * 2;
        s.x = fit.ox + (wx - wy) * (TILE_W / 2) * fit.scale;
        s.y = fit.oy + (wx + wy) * (TILE_H / 2) * fit.scale;
        s.zIndex = wx + wy;
        layer.addChild(s);
      }
      layer.sortableChildren = true;
    }
    groundG.clear();
    for (let cy = 0; cy < WORLD; cy++) {
      for (let cx = 0; cx < WORLD; cx++) {
        const v = sim.grass[cy * WORLD + cx];
        const sx = fit.ox + (cx - cy) * (TILE_W / 2) * fit.scale;
        const sy = fit.oy + (cx + cy) * (TILE_H / 2) * fit.scale;
        groundG
          .poly([sx, sy, sx + (TILE_W / 2) * fit.scale, sy + (TILE_H / 2) * fit.scale, sx, sy + TILE_H * fit.scale, sx - (TILE_W / 2) * fit.scale, sy + (TILE_H / 2) * fit.scale])
          .fill({ color: ((110 + (1 - v) * 80) << 16) | ((150 + v * 50) << 8) | 80 });
      }
    }
    for (let i = 0; i < sim.n; i++) {
      const x = sim.prevX[i] + (sim.x[i] - sim.prevX[i]) * alpha;
      const y = sim.prevY[i] + (sim.y[i] - sim.prevY[i]) * alpha;
      const s = animals[i];
      let lift = 0;
      if (sim.kind[i] === 0) s.texture = tex.rabbit[((time * 8 + sim.phase[i]) | 0) % 4];
      else {
        s.texture = tex.bee[((time * 20 + sim.phase[i]) | 0) % 2];
        lift = 18 * fit.scale + Math.sin(time * 3 + sim.phase[i]) * 4 * fit.scale;
      }
      s.x = fit.ox + (x - y) * (TILE_W / 2) * fit.scale;
      s.y = fit.oy + (x + y) * (TILE_H / 2) * fit.scale - lift;
      s.zIndex = x + y + (sim.kind[i] === 1 ? 0.5 : 0);
    }
    for (let p = 0; p < sim.plants; p++) {
      const f = Math.min(2, ((Math.sin(time * 1.5 + p) + 1) * 1.5) | 0);
      plants[p].texture = (sim.pKind[p] === 0 ? tex.flower : tex.tuft)[f];
    }
    app.render();
  };
}

export function threeRenderer(canvas, THREE, antialias = true) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.width, canvas.height, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfe3f2');
  const camera = new THREE.PerspectiveCamera(35, canvas.width / canvas.height, 0.5, 200);
  camera.position.set(WORLD / 2, 26, WORLD / 2 + 24);
  camera.lookAt(WORLD / 2, 0, WORLD / 2);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6a8a4a', 1.6));
  const sun = new THREE.DirectionalLight('#fff4d8', 1.8);
  sun.position.set(10, 20, 6);
  scene.add(sun);

  // Ground: one plane, vertex-coloured by grass biomass per cell.
  const groundGeo = new THREE.PlaneGeometry(WORLD, WORLD, WORLD, WORLD);
  groundGeo.rotateX(-Math.PI / 2);
  groundGeo.translate(WORLD / 2, 0, WORLD / 2);
  const gColors = new Float32Array(groundGeo.attributes.position.count * 3);
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  scene.add(ground);

  const flat = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const merge = (parts) => {
    // Small merge: positions and normals of non-indexed parts concatenated.
    const geos = parts.map((p) => p.toNonIndexed());
    const count = geos.reduce((n, g) => n + g.attributes.position.count, 0);
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    let o = 0;
    for (const g of geos) {
      pos.set(g.attributes.position.array, o);
      nor.set(g.attributes.normal.array, o);
      o += g.attributes.position.array.length;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  };
  const rabbitGeo = merge([
    new THREE.IcosahedronGeometry(0.22, 0).scale(1.2, 0.9, 1).translate(0, 0.2, 0),
    new THREE.IcosahedronGeometry(0.14, 0).translate(0.22, 0.38, 0),
    new THREE.BoxGeometry(0.05, 0.22, 0.06).translate(0.2, 0.58, 0.05),
    new THREE.BoxGeometry(0.05, 0.22, 0.06).translate(0.24, 0.58, -0.05),
  ]);
  const beeGeo = merge([new THREE.IcosahedronGeometry(0.09, 0).scale(1.4, 1, 1), new THREE.BoxGeometry(0.02, 0.1, 0.16).translate(0, 0.08, 0)]);
  const flowerGeo = merge([new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4).translate(0, 0.2, 0), new THREE.IcosahedronGeometry(0.1, 0).scale(1, 0.5, 1).translate(0, 0.42, 0)]);
  const tuftGeo = new THREE.ConeGeometry(0.12, 0.35, 4).translate(0, 0.17, 0);
  const treeGeo = merge([new THREE.CylinderGeometry(0.1, 0.14, 0.8, 5).translate(0, 0.4, 0), new THREE.ConeGeometry(0.7, 1.6, 6).translate(0, 1.5, 0)]);

  let rabbits;
  let bees;
  let flowers;
  let tufts;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const forest = trees(40);
  const treeMesh = new THREE.InstancedMesh(treeGeo, flat('#3f7d4a'), forest.length);
  forest.forEach(([x, z], i) => {
    m.makeTranslation(x, 0, z);
    treeMesh.setMatrixAt(i, m);
  });
  scene.add(treeMesh);

  return (sim, alpha, time) => {
    if (!rabbits) {
      let nr = 0;
      for (let i = 0; i < sim.n; i++) if (sim.kind[i] === 0) nr++;
      let nf = 0;
      for (let p = 0; p < sim.plants; p++) if (sim.pKind[p] === 0) nf++;
      rabbits = new THREE.InstancedMesh(rabbitGeo, flat('#c9b8a6'), nr);
      bees = new THREE.InstancedMesh(beeGeo, flat('#f2c230'), sim.n - nr);
      flowers = new THREE.InstancedMesh(flowerGeo, flat('#e86fa0'), nf);
      tufts = new THREE.InstancedMesh(tuftGeo, flat('#6aa84f'), sim.plants - nf);
      scene.add(rabbits, bees, flowers, tufts);
    }
    const pos = groundGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const cx = Math.min(WORLD - 1, pos.getX(k) | 0);
      const cz = Math.min(WORLD - 1, pos.getZ(k) | 0);
      const g = sim.grass[cz * WORLD + cx];
      gColors[k * 3] = (110 + (1 - g) * 80) / 255;
      gColors[k * 3 + 1] = (150 + g * 50) / 255;
      gColors[k * 3 + 2] = 80 / 255;
    }
    groundGeo.attributes.color.needsUpdate = true;
    let r = 0;
    let b = 0;
    for (let i = 0; i < sim.n; i++) {
      const x = sim.prevX[i] + (sim.x[i] - sim.prevX[i]) * alpha;
      const z = sim.prevY[i] + (sim.y[i] - sim.prevY[i]) * alpha;
      const heading = Math.atan2(-(sim.y[i] - sim.prevY[i]), sim.x[i] - sim.prevX[i]);
      e.set(0, heading, 0);
      q.setFromEuler(e);
      if (sim.kind[i] === 0) {
        v.set(x, Math.abs(Math.sin(time * 8 + sim.phase[i])) * 0.15, z);
        rabbits.setMatrixAt(r++, m.compose(v, q, one));
      } else {
        v.set(x, 0.8 + Math.sin(time * 3 + sim.phase[i]) * 0.1, z);
        bees.setMatrixAt(b++, m.compose(v, q, one));
      }
    }
    let f = 0;
    let t = 0;
    for (let p = 0; p < sim.plants; p++) {
      e.set(Math.sin(time * 1.5 + p) * 0.12, 0, 0);
      q.setFromEuler(e);
      v.set(sim.pX[p], 0, sim.pY[p]);
      m.compose(v, q, one);
      if (sim.pKind[p] === 0) flowers.setMatrixAt(f++, m);
      else tufts.setMatrixAt(t++, m);
    }
    rabbits.instanceMatrix.needsUpdate = true;
    bees.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    tufts.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  };
}
