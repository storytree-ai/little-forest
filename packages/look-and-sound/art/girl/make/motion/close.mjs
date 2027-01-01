import { Matrix4, Quaternion } from "three";
import { FPS, V } from "./fit.mjs";

const logOf = (q) => {
  const s = q.w < 0 ? -1 : 1;
  const v = V(q.x * s, q.y * s, q.z * s);
  const long = v.length();
  return long < 1e-9 ? V() : v.multiplyScalar((2 * Math.atan2(long, q.w * s)) / long);
};
const expOf = (v) => {
  const angle = v.length();
  return angle < 1e-9 ? new Quaternion() : new Quaternion().setFromAxisAngle(v.clone().divideScalar(angle), angle);
};
const between = (a, b) => logOf(a.clone().invert().multiply(b));

export function spread(at, start, end, hz) {
  const seconds = (end - start) / hz;
  const h = Math.max(1, Math.round(hz / 60));
  const [a, b] = [start, end].map((f) => ({ here: at(f), before: at(f - h), after: at(f + h) }));
  const slow = (2 * h) / hz;
  const gaps = Object.fromEntries(Object.keys(a.here.local).map((bone) => {
    const rate = (o) => between(o.before.local[bone], o.after.local[bone]).divideScalar(slow);
    return [bone, { gap: between(a.here.local[bone], b.here.local[bone]), rate: rate(b).sub(rate(a)) }];
  }));
  const drift = (o) => o.after.pelvis.clone().sub(o.before.pelvis).divideScalar(slow);
  const hip = { gap: b.here.pelvis.clone().sub(a.here.pelvis), rate: drift(b).sub(drift(a)) };
  const share = ({ gap, rate }, u) => {
    const [u2, u3] = [u * u, u * u * u];
    return gap.clone().multiplyScalar(0.5 * (1 - 6 * u2 + 4 * u3)).addScaledVector(rate, 0.5 * seconds * (u - 3 * u2 + 2 * u3));
  };
  return (f) => {
    const u = (f - start) / (end - start);
    const pose = at(f);
    for (const bone of Object.keys(pose.local)) pose.local[bone].multiply(expOf(share(gaps[bone], u)));
    pose.pelvis.add(share(hip, u));
    return pose;
  };
}

export function standAs(girl, pose) {
  const placed = [];
  for (const k of girl.order) {
    const name = girl.json.nodes[k].name;
    const up = placed[girl.parent[k]];
    const own = girl.local[k];
    const turn = pose.local[name] ?? own.turn;
    if (up === undefined) placed[k] = { at: own.at.clone(), turn: turn.clone() };
    else placed[k] = { at: name === "pelvis" ? pose.pelvis.clone() : own.at.clone().applyQuaternion(up.turn).add(up.at), turn: up.turn.clone().multiply(turn) };
  }
  return placed;
}

function legTo(girl, pose, side, move) {
  const placed = standAs(girl, pose);
  const p = (bone) => placed[girl.index[`${bone}_${side}`]];
  const [a, b, c] = [p("thigh").at, p("calf").at, p("foot").at];
  const [one, two] = [a.distanceTo(b), b.distanceTo(c)];
  const way = c.clone().add(move).sub(a);
  const far = Math.min(way.length(), (one + two) * 0.997);
  way.setLength(far);
  const dir = way.clone().normalize();
  const pole = b.clone().sub(a);
  pole.addScaledVector(dir, -pole.dot(dir));
  if (pole.length() < 1e-5) pole.set(0, 0, 1).addScaledVector(dir, -dir.z);
  pole.normalize();
  const along = (one * one - two * two + far * far) / (2 * far);
  const knee = dir.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, one * one - along * along)));
  const swing = (from, to) => new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  const thigh = swing(b.clone().sub(a), knee).multiply(p("thigh").turn);
  const calf = swing(c.clone().sub(b), way.clone().sub(knee)).multiply(p("calf").turn);
  const hips = placed[girl.parent[girl.index[`thigh_${side}`]]].turn;
  pose.local[`thigh_${side}`] = hips.clone().invert().multiply(thigh);
  pose.local[`calf_${side}`] = thigh.clone().invert().multiply(calf);
  pose.local[`foot_${side}`] = calf.clone().invert().multiply(p("foot").turn);
}

function solesOf(girl) {
  const soles = { l: [], r: [] };
  for (const node of girl.json.nodes) {
    if (node.mesh === undefined || node.skin === undefined) continue;
    const { joints, inverseBindMatrices } = girl.json.skins[node.skin];
    const bound = girl.numbers(inverseBindMatrices);
    for (const { attributes } of girl.json.meshes[node.mesh].primitives) {
      if (attributes.JOINTS_0 === undefined) continue;
      const [at, which, much] = ["POSITION", "JOINTS_0", "WEIGHTS_0"].map((k) => girl.numbers(attributes[k]));
      for (let v = 0; v * 3 < at.length; v += 1) {
        let best = 0;
        for (let j = 1; j < 4; j += 1) if (much[v * 4 + j] > much[v * 4 + best]) best = j;
        const joint = which[v * 4 + best];
        const bone = joints[joint];
        const name = girl.json.nodes[bone].name;
        if (!/^(foot|ball)_[lr]$/.test(name) || at[v * 3 + 1] > 0.03) continue;
        soles[name.at(-1)].push({ bone, off: V(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]).applyMatrix4(new Matrix4().fromArray(bound, joint * 16)) });
      }
    }
  }
  if (soles.l.length < 10 || soles.r.length < 10) throw new Error("her soles were not found");
  return soles;
}

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

export function plant(girl, poses, path) {
  const n = poses.length;
  const soles = solesOf(girl);
  const toes = () => poses.map((pose) => {
    const placed = standAs(girl, pose);
    const at = (bone) => placed[girl.index[bone]].at;
    return Object.fromEntries(["l", "r"].map((s) => [s, { toe: at(`ball_${s}`).clone(), ball: at(`ball_${s}`).y, high: Math.min(...soles[s].map(({ bone, off }) => off.clone().applyQuaternion(placed[bone].turn).add(placed[bone].at).y)) }]));
  });
  let rows = toes();
  const rate = (k, s) => ((rows[(k + 1) % n][s].toe.z - rows[(k + n - 1) % n][s].toe.z) * FPS) / 2;
  const stances = {};
  for (const s of ["l", "r"]) {
    const low = Math.min(...rows.map((o) => o[s].ball));
    const on = rows.map((o, k) => o[s].ball < low + 0.018 && rate(k, s) < -path * 0.65 && rate(k, s) > -path * 1.5);
    let best = [];
    for (let k = 0; k < n; k += 1) if (on[k] && !on[(k + n - 1) % n]) {
      const run = [];
      for (let j = k; on[j % n] && run.length < n; j += 1) run.push(j);
      if (run.length > best.length) best = run;
    }
    if (best.length < 3) throw new Error(`the ${s === "l" ? "left" : "right"} foot is never planted`);
    stances[s] = best;
  }
  const speed = -middle(["l", "r"].flatMap((s) => stances[s].slice(0, -1).map((k) => (rows[(k + 1) % n][s].toe.z - rows[k % n][s].toe.z) * FPS)));
  const floor = middle(["l", "r"].flatMap((s) => stances[s].map((k) => rows[k % n][s].high)));
  for (const pose of poses) pose.pelvis.y -= floor;
  rows = toes();
  const slips = [];
  for (const s of ["l", "r"]) {
    const run = stances[s];
    const inner = run.slice(1, -1);
    const spot = middle(inner.map((k) => rows[k % n][s].toe.z + (speed * k) / FPS));
    const side = middle(inner.map((k) => rows[k % n][s].toe.x));
    const ease = 4;
    for (let k = run[0] - ease; k <= run.at(-1) + ease; k += 1) {
      const out = Math.max(run[0] - k, k - run.at(-1), 0) / (ease + 1);
      const share = out === 0 ? 1 : 1 - out * out * (3 - 2 * out);
      const now = rows[((k % n) + n) % n][s];
      const move = V(side - now.toe.x, -now.high, spot - (speed * k) / FPS - now.toe.z);
      if (out > 0) move.y = Math.max(-now.high * share, -now.high) / share;
      if (out === 0) slips.push(move.length());
      legTo(girl, poses[((k % n) + n) % n], s, move.multiplyScalar(share));
    }
  }
  rows = toes();
  if (process.env.SOLES) for (const s of ["l", "r"]) console.log(s, stances[s].map((k) => k % n).join(","), "|", rows.map((o) => (o[s].high * 1000).toFixed(0)).join(" "));
  return { speed, stances: Object.fromEntries(Object.entries(stances).map(([s, run]) => [s, run.length / n])), moved: Math.max(...slips), floor };
}

const flip = (q) => new Quaternion(q.x, -q.y, -q.z, q.w);
const other = (bone) => bone.replace(/_(l|r)$/, (_, s) => (s === "l" ? "_r" : "_l"));

export function even(girl, poses, share) {
  const n = poses.length;
  const from = poses.map((pose) => {
    const placed = standAs(girl, pose);
    const turns = {};
    for (const bone of Object.keys(pose.local)) {
      const k = girl.index[bone];
      turns[bone] = placed[k].turn.clone().multiply(girl.rest[k].turn.clone().invert());
    }
    return { turns, pelvis: pose.pelvis.clone() };
  });
  const middleX = from.reduce((sum, o) => sum + o.pelvis.x, 0) / n;
  poses.forEach((pose, k) => {
    const far = (k + n / 2) % n;
    const [a, b] = [from[Math.floor(far) % n], from[Math.ceil(far) % n]];
    const half = far - Math.floor(far);
    const turned = {};
    for (const bone of Object.keys(pose.local)) {
      const mirrored = flip(a.turns[other(bone)].clone().slerp(b.turns[other(bone)], half));
      turned[bone] = from[k].turns[bone].clone().slerp(mirrored, share).multiply(girl.rest[girl.index[bone]].turn);
    }
    const placed = [];
    for (const j of girl.order) {
      const name = girl.json.nodes[j].name;
      const up = placed[girl.parent[j]];
      placed[j] = turned[name] ?? (up === undefined ? girl.local[j].turn.clone() : up.clone().multiply(girl.local[j].turn));
      if (turned[name] !== undefined) pose.local[name] = (up === undefined ? new Quaternion() : up.clone().invert()).multiply(placed[j]);
    }
    const hip = a.pelvis.clone().lerp(b.pelvis, half);
    hip.x = 2 * middleX - hip.x;
    pose.pelvis.lerp(hip, share);
  });
}

export function headUp(girl, poses, { gaze, chest = 0 }) {
  const turnBy = (pose, bone, turn) => {
    const placed = standAs(girl, pose);
    const k = girl.index[bone];
    pose.local[bone] = placed[girl.parent[k]].turn.clone().invert().multiply(turn).multiply(placed[k].turn);
  };
  const about = (axis, degrees) => new Quaternion().setFromAxisAngle(axis, (degrees * Math.PI) / 180);
  const [across, up] = [V(1, 0, 0), V(0, 1, 0)];
  for (const pose of poses) for (const bone of ["spine_02", "spine_03"]) turnBy(pose, bone, about(across, -chest / 2));
  const faces = poses.map((pose) => V(0, 0, 1).applyQuaternion(standAs(girl, pose)[girl.index.head].turn.clone().multiply(girl.rest[girl.index.head].turn.clone().invert())));
  const mean = (of) => faces.reduce((sum, f) => sum + of(f), 0) / faces.length;
  const high = gaze - (mean((f) => Math.asin(f.y)) * 180) / Math.PI;
  const aside = (mean((f) => Math.atan2(f.x, f.z)) * 180) / Math.PI;
  poses.forEach((pose, k) => {
    const axis = V(-faces[k].z, 0, faces[k].x).normalize();
    const whole = about(up, -aside).multiply(about(axis, high));
    const some = new Quaternion().slerp(whole, 0.4);
    turnBy(pose, "neck_01", some);
    turnBy(pose, "head", whole.multiply(some.invert()));
  });
}
