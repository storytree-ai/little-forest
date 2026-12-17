// The guard that keeps a bought kit's files out of this public repository (ADR-0027, ADR-0031 D1): its .blend and
// .fbx, any model file the factory does not make itself, and the kit's textures by name. Only the flattened pictures
// and the factory's own proxy shapes may be committed. `pnpm test` runs it on what git tracks and what is staged.

// A model or scene format the factory never writes: only a kit (or a conversion of one) would bring it.
const KIT_EXTENSIONS = /\.(blend\d*|fbx|obj|gltf|dae|3ds|max|ma|mb|c4d|tga|zip)$/i;

// The pine kit's own file names and its textures' names (Pine_Rocks_01_BaseColor.tga, Logs_Normal.tga, ...), in any
// format, and the GLBs storytree 0.2 converted from it (pine-01.glb, dressing-kit.glb).
const KIT_NAMES = /(Pine_Forest|Pine_Branches|Pine_Rocks|Pine_Trunks|Pine_Foliage|Pine_Cliff|Logs_(AO|BaseColor|Normal|Roughness)|dressing-kit|(^|\/)pine-\d+\.glb$)/;

// The only GLBs the factory makes: an asset's two versions, the flattened pieces' proxy shapes, and the head-to-head
// study's rabbits.
const OUR_GLBS = [
  /^packages\/look-and-sound\/art\/assets\/([a-z0-9-]+)\/\1-(blender|sculta)\.glb$/,
  /^packages\/look-and-sound\/art\/flattened\/proxies\.glb$/,
  /^docs\/art-factory\/head-to-head\/(blender|sculta)\/rabbit\.glb$/,
];

/** The paths among these (repository-relative) that are, or may be, a bought kit's file. */
export function kitFiles(paths: readonly string[]): string[] {
  return paths.filter((file) => {
    if (KIT_EXTENSIONS.test(file) || KIT_NAMES.test(file)) return true;
    return /\.glb$/i.test(file) && !OUR_GLBS.some((ours) => ours.test(file));
  });
}
