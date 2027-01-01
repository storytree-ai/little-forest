import { about, headingOf, V } from "./fit.mjs";

const RATE = 60;
export const NEEDS = { reach: 0.07, planted: 0.08, steady: 0.6, seconds: 0.35 };

export function strideJudge(girl, source, fit) {
  const hz = 1 / source.step;
  const hipAt = fit.find("pelvis");
  const g = (bone) => girl.rest[girl.index[bone]].at;
  const kept = new Map();
  const world = (f) => {
    const k = Math.max(0, Math.min(source.frames - 1, Math.round(f)));
    if (!kept.has(k)) kept.set(k, source.pose(k));
    return kept.get(k);
  };
  const feet = (f, turn) => {
    const { placed } = fit.fit(world(f), turn);
    const at = (bone) => placed[girl.index[bone]].at;
    const hip = at("pelvis");
    const side = (s) => ({
      ahead: at(`foot_${s}`).z - hip.z,
      sole: Math.min(at(`foot_${s}`).y - g(`foot_${s}`).y, at(`ball_${s}`).y - g(`ball_${s}`).y),
      toe: at(`ball_${s}`).clone(),
    });
    return { hip: hip.clone(), l: side("l"), r: side("r") };
  };
  let ground;
  const floor = () => {
    if (ground !== undefined) return ground;
    const lows = [];
    for (let f = 0; f < source.frames; f += hz / 8) {
      const o = feet(f);
      lows.push(Math.min(o.l.sole, o.r.sole));
    }
    return (ground = lows.sort((a, b) => a - b)[Math.floor(lows.length * 0.08)]);
  };
  return (start, end) => {
    const hips = (f) => world(f)[hipAt].at;
    const turn = about(-headingOf(hips(start), hips(end)));
    const n = Math.max(2, Math.round(((end - start) / hz) * RATE));
    const rows = Array.from({ length: n + 1 }, (_, k) => feet(start + ((end - start) * k) / n, turn));
    const per = n / ((end - start) / hz);
    const pace = (a, b) => ((rows[b].hip.z - rows[a].hip.z) / (b - a)) * per;
    const speed = pace(0, n);
    const edge = Math.max(1, Math.round(0.1 * per));
    const low = (o, s) => o[s].sole < floor() + 0.02;
    const still = (k, s) => Math.abs(rows[k + 1][s].toe.z - rows[k][s].toe.z) * per < Math.max(0.35, speed * 0.4);
    const down = (k, s) => low(rows[k], s) && low(rows[k + 1], s) && still(k, s);
    const part = (test) => Array.from({ length: n }, (_, k) => k).filter(test).length / n;
    const side = (s) => ({ ahead: Math.max(...rows.map((o) => o[s].ahead)), behind: Math.min(...rows.map((o) => o[s].ahead)), planted: part((k) => down(k, s)) });
    const [l, r] = [side("l"), side("r")];
    const hipHigh = rows.map((o) => o.hip.y - floor());
    const why = [];
    for (const [name, o] of [["left", l], ["right", r]]) {
      if (o.ahead < NEEDS.reach) why.push(`${name} foot never comes forward (${o.ahead.toFixed(2)} m)`);
      if (o.planted < NEEDS.planted) why.push(`${name} foot never lands (${(o.planted * 100).toFixed(0)}% of the stride)`);
    }
    const paces = [pace(0, edge), pace(n - edge, n)];
    if (Math.abs(paces[1] - paces[0]) > speed * NEEDS.steady) why.push(`she is ${paces[1] > paces[0] ? "still setting off" : "already stopping"} (${paces[0].toFixed(1)} to ${paces[1].toFixed(1)} m/s)`);
    return {
      l, r, speed, why, good: why.length === 0,
      air: part((k) => !low(rows[k], "l") && !low(rows[k], "r")),
      paces,
      hip: [Math.min(...hipHigh), Math.max(...hipHigh)],
    };
  };
}

export function mismatch(one, two) {
  const bones = Object.keys(one);
  return bones.reduce((sum, k) => sum + one[k].angleTo(two[k]), 0) / bones.length;
}

export function stridePeaks(source, fit, first, last, heading, near = 12, least = 8) {
  const [left, right] = [fit.find("foot_l"), fit.find("foot_r")];
  const ahead = V(Math.sin(heading), 0, Math.cos(heading));
  const swing = [];
  for (let f = first; f <= last; f += 1) {
    const w = source.pose(f);
    swing.push(w[left].at.clone().sub(w[right].at).dot(ahead));
  }
  const peaks = [];
  for (let k = near; k < swing.length - near; k += 1) if (swing[k] > least && swing[k] === Math.max(...swing.slice(k - near, k + near + 1))) peaks.push(first + k);
  return peaks;
}
