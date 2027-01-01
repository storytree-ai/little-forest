import fs from "node:fs";
import path from "node:path";
import { Matrix4, Quaternion, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

await MeshoptDecoder.ready;

export const FPS = 30;
const Q = () => new Quaternion();
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const UP = V(0, 1, 0);

export function readBvh(file) {
  const words = fs.readFileSync(file, "utf8").split(/\s+/).filter(Boolean);
  const joints = [];
  const stack = [];
  let current = 0;
  let i = 0;
  while (words[i] !== "MOTION") {
    const w = words[i];
    if (w === "ROOT" || w === "JOINT" || w === "End") {
      const parent = stack.at(-1) ?? -1;
      joints.push({ name: w === "End" ? `${joints[parent].name}_tip` : words[i + 1].split(":").at(-1), parent, channels: [], offset: null });
      current = joints.length - 1;
      i += 2;
    } else if (w === "{") {
      stack.push(current);
      i += 1;
    } else if (w === "}") {
      stack.pop();
      i += 1;
    } else if (w === "OFFSET") {
      joints[stack.at(-1)].offset = V(+words[i + 1], +words[i + 2], +words[i + 3]);
      i += 4;
    } else if (w === "CHANNELS") {
      const n = +words[i + 1];
      joints[stack.at(-1)].channels = words.slice(i + 2, i + 2 + n);
      i += 2 + n;
    } else i += 1;
  }
  const frames = +words[i + 2];
  const step = +words[i + 5];
  const data = Float64Array.from(words.slice(i + 6), Number);
  const wide = data.length / frames;
  const rest = [];
  joints.forEach((j, k) => {
    const at = j.offset.clone();
    if (j.parent >= 0) at.add(rest[j.parent].at);
    rest[k] = { at, turn: Q() };
  });
  const axes = { X: V(1, 0, 0), Y: V(0, 1, 0), Z: V(0, 0, 1) };
  const one = Q();
  const pose = (frame) => {
    const world = [];
    let c = frame * wide;
    joints.forEach((j, k) => {
      const offset = j.offset.clone();
      const turn = Q();
      for (const channel of j.channels) {
        const value = data[c++];
        if (channel.endsWith("position")) offset[channel[0].toLowerCase()] = value;
        else turn.multiply(one.setFromAxisAngle(axes[channel[0]], (value * Math.PI) / 180));
      }
      if (j.parent < 0) world[k] = { at: offset, turn };
      else {
        const up = world[j.parent];
        world[k] = { at: offset.applyQuaternion(up.turn).add(up.at), turn: up.turn.clone().multiply(turn) };
      }
    });
    return world;
  };
  const index = Object.fromEntries(joints.map((j, k) => [j.name, k]));
  for (const name of Object.keys(index)) if (/Hand(Middle|Thumb)$/.test(name)) index[`${name}1`] ??= index[name];
  return { index, rest, frames, step, pose };
}

export function readGlb(file) {
  const bytes = fs.readFileSync(file);
  const long = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + long).toString());
  const packed = bytes.subarray(20 + long + 8);
  const views = json.bufferViews.map((v) => {
    const small = v.extensions?.EXT_meshopt_compression;
    if (small === undefined) return packed.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const out = new Uint8Array(small.count * small.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, small.count, small.byteStride, packed.subarray(small.byteOffset ?? 0, (small.byteOffset ?? 0) + small.byteLength), small.mode, small.filter);
    return Buffer.from(out.buffer);
  });
  const numbers = (k) => {
    const a = json.accessors[k];
    const v = json.bufferViews[a.bufferView];
    const bin = views[a.bufferView];
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const from = a.byteOffset ?? 0;
    const [wide, read, most] = { 5120: [1, (o) => bin.readInt8(o), 127], 5121: [1, (o) => bin.readUInt8(o), 255], 5122: [2, (o) => bin.readInt16LE(o), 32767], 5123: [2, (o) => bin.readUInt16LE(o), 65535], 5126: [4, (o) => bin.readFloatLE(o), 1] }[a.componentType];
    const stride = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? wide * size;
    return Float32Array.from({ length: a.count * size }, (_, q) => {
      const n = read(from + Math.floor(q / size) * stride + (q % size) * wide);
      return a.normalized ? Math.max(-1, n / most) : n;
    });
  };
  const parent = json.nodes.map(() => -1);
  json.nodes.forEach((n, k) => (n.children ?? []).forEach((c) => (parent[c] = k)));
  const order = [];
  const visit = (k) => {
    order.push(k);
    (json.nodes[k].children ?? []).forEach(visit);
  };
  json.nodes.forEach((_, k) => parent[k] < 0 && visit(k));
  const local = json.nodes.map((n) => ({ at: V(...(n.translation ?? [0, 0, 0])), turn: Q().set(...(n.rotation ?? [0, 0, 0, 1])), size: n.scale?.[0] ?? 1 }));
  const place = (locals) => {
    const world = [];
    for (const k of order) {
      const l = locals[k];
      const up = world[parent[k]];
      if (up === undefined) world[k] = { at: l.at.clone(), turn: l.turn.clone(), size: l.size };
      else world[k] = { at: l.at.clone().multiplyScalar(up.size).applyQuaternion(up.turn).add(up.at), turn: up.turn.clone().multiply(l.turn), size: up.size * l.size };
    }
    return world;
  };
  return { json, numbers, parent, order, local, place, rest: place(local), index: Object.fromEntries(json.nodes.map((n, k) => [n.name, k])) };
}

export function clipOfGlb(file) {
  const glb = readGlb(file);
  const animation = glb.json.animations[0];
  const channels = animation.channels.map((c) => {
    const s = animation.samplers[c.sampler];
    return { node: c.target.node, path: c.target.path, times: glb.numbers(s.input), values: glb.numbers(s.output) };
  });
  const seconds = Math.max(...channels.map((c) => c.times.at(-1)));
  const step = 1 / 60;
  const frames = Math.floor(seconds / step) + 1;
  const pose = (frame) => {
    const t = frame * step;
    const locals = glb.local.map((l) => ({ at: l.at.clone(), turn: l.turn.clone(), size: l.size }));
    for (const c of channels) {
      let k = 0;
      while (k + 1 < c.times.length - 1 && c.times[k + 1] <= t) k += 1;
      const next = Math.min(k + 1, c.times.length - 1);
      const f = next === k ? 0 : Math.min(1, Math.max(0, (t - c.times[k]) / (c.times[next] - c.times[k])));
      if (c.path === "rotation") {
        const a = Q().fromArray(c.values, k * 4);
        locals[c.node].turn.copy(a.slerp(Q().fromArray(c.values, next * 4), f));
      } else if (c.path === "translation") locals[c.node].at.copy(V().fromArray(c.values, k * 3).lerp(V().fromArray(c.values, next * 3), f));
    }
    return glb.place(locals);
  };
  let rest = glb.rest;
  if (glb.json.skins?.[0]?.inverseBindMatrices !== undefined) {
    const inverse = glb.numbers(glb.json.skins[0].inverseBindMatrices);
    rest = rest.map((r) => ({ ...r }));
    glb.json.skins[0].joints.forEach((node, k) => {
      const at = V();
      const turn = Q();
      new Matrix4().fromArray(inverse, k * 16).invert().decompose(at, turn, V());
      rest[node] = { at, turn, size: 1 };
    });
  }
  return { index: glb.index, rest, frames, step, pose };
}

const SIDES = [["l", "Left"], ["r", "Right"]];
export const VICON = { pelvis: ["Hips"], spine_01: ["Spine1", "Spine"], spine_02: ["Spine2"], spine_03: ["Spine3"], neck_01: ["Neck"], head: ["Head"] };
const NEXT = {};
const VICON_NEXT = {};
for (const [s, side] of SIDES) {
  Object.assign(VICON, { [`clavicle_${s}`]: [`${side}Shoulder`], [`upperarm_${s}`]: [`${side}Arm`], [`lowerarm_${s}`]: [`${side}ForeArm`], [`hand_${s}`]: [`${side}Hand`], [`thigh_${s}`]: [`${side}UpLeg`], [`calf_${s}`]: [`${side}Leg`], [`foot_${s}`]: [`${side}Foot`], [`ball_${s}`]: [`${side}ToeBase`] });
  Object.assign(NEXT, { [`clavicle_${s}`]: `upperarm_${s}`, [`upperarm_${s}`]: `lowerarm_${s}`, [`lowerarm_${s}`]: `hand_${s}`, [`thigh_${s}`]: `calf_${s}`, [`calf_${s}`]: `foot_${s}`, [`foot_${s}`]: `ball_${s}`, [`hand_${s}`]: `middle_01_${s}` });
  Object.assign(VICON_NEXT, { [`hand_${s}`]: `${side}HandMiddle1`, [`thumb_${s}`]: `${side}HandThumb1` });
}

function frameOf(ahead, aside) {
  const x = ahead.clone().normalize();
  const z = V().crossVectors(x, aside).normalize();
  const y = V().crossVectors(z, x);
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

export function fitter(girl, source, own = false) {
  const find = (bone) => {
    if (own) return source.index[bone];
    for (const name of VICON[bone] ?? [VICON_NEXT[bone]]) if (source.index[name] !== undefined) return source.index[name];
    return undefined;
  };
  const mapped = Object.keys(VICON).filter((bone) => find(bone) !== undefined && girl.index[bone] !== undefined);
  const g = (bone) => girl.rest[girl.index[bone]];
  const s = (bone) => source.rest[find(bone)];
  const across = s("thigh_l").at.clone().sub(s("thigh_r").at);
  const faces = own ? Q() : Q().setFromAxisAngle(UP, Math.atan2(-across.z, across.x));
  const align = {};
  for (const bone of mapped) {
    const next = NEXT[bone];
    if (next === undefined || find(next) === undefined && VICON_NEXT[bone] === undefined) {
      align[bone] = faces.clone();
      continue;
    }
    const mine = g(next).at.clone().sub(g(bone).at);
    const theirs = (own || VICON_NEXT[bone] === undefined ? s(next) : source.rest[source.index[VICON_NEXT[bone]]]).at.clone().sub(s(bone).at);
    if (bone.startsWith("hand")) {
      const side = bone.at(-1);
      const thumb = own ? s(`thumb_01_${side}`) : source.rest[source.index[VICON_NEXT[`thumb_${side}`]]];
      align[bone] = frameOf(theirs, thumb.at.clone().sub(s(bone).at)).multiply(frameOf(mine, g(`thumb_01_${side}`).at.clone().sub(g(bone).at)).invert());
    } else align[bone] = Q().setFromUnitVectors(mine.normalize().applyQuaternion(faces), theirs.normalize()).multiply(faces);
  }
  const leg = (rest) => ["l", "r"].reduce((sum, k) => sum + rest(`thigh_${k}`).at.distanceTo(rest(`calf_${k}`).at) + rest(`calf_${k}`).at.distanceTo(rest(`foot_${k}`).at), 0) / 2;
  const scale = leg(g) / leg(s);
  const undo = Object.fromEntries(mapped.map((bone) => [bone, s(bone).turn.clone().invert()]));
  const fit = (world, turn = Q(), wide = 1) => {
    const out = {};
    const placed = [];
    for (const k of girl.order) {
      const name = girl.json.nodes[k].name;
      const up = placed[girl.parent[k]];
      const local = girl.local[k];
      let at = up === undefined ? local.at.clone() : local.at.clone().applyQuaternion(up.turn).add(up.at);
      let turned = up === undefined ? local.turn.clone() : up.turn.clone().multiply(local.turn);
      if (align[name] !== undefined) {
        const from = world[find(name)];
        turned = turn.clone().multiply(from.turn).multiply(undo[name]).multiply(align[name]).multiply(girl.rest[k].turn);
        if (name === "pelvis") at = from.at.clone().multiplyScalar(scale).applyQuaternion(turn);
        out[name] = (up === undefined ? Q() : up.turn.clone().invert()).multiply(turned);
      }
      placed[k] = { at, turn: turned };
    }
    return { local: out, placed };
  };
  return { mapped, scale, fit, find, faces };
}

export function tracksFrom(poses, girl) {
  const names = Object.keys(poses[0].local);
  const tracks = {};
  for (const name of names) {
    const values = [];
    let before;
    for (const pose of poses) {
      const q = pose.local[name].clone();
      if (before !== undefined && before.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      before = q;
      values.push(...q.toArray().map((n) => +n.toFixed(5)));
    }
    tracks[name] = values;
  }
  const parent = girl.rest[girl.parent[girl.index.pelvis]];
  const back = parent.turn.clone().invert();
  const pelvis = poses.flatMap((pose) => pose.pelvis.clone().sub(parent.at).applyQuaternion(back).toArray().map((n) => +n.toFixed(5)));
  return { tracks, pelvis };
}

export const headingOf = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
export const about = (angle) => Q().setFromAxisAngle(UP, angle);
export { path, Q, V };
