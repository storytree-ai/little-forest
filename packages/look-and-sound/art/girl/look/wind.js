import { Object3D } from "three";

export const CALM = 0.85;

export function calmDress(girl, share = CALM) {
  const { state, vrm } = girl;
  const still = new Object3D();
  const follow = () => {
    const k = share / girl.size();
    still.position.set(state.x * k, 0, state.y * k);
    still.updateMatrixWorld(true);
  };
  follow();
  for (const joint of vrm.springBoneManager.joints) if (/^skirt_/.test(joint.bone.name)) joint.center = still;
  vrm.springBoneManager.reset();
  return follow;
}
