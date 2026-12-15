# The art head-to-head: one fluffy rabbit in Blender and in Sculta

The art factory investigation (storytree increment_6f64174993cf, under ADR-0025) made the same soft, low-poly rabbit
in both tools from one blueprint (same parts, sizes and palette, 1,320 triangles each), and drew both on the game's
own meadow stage under its fixed camera, toon bands and lights, so Mick can judge which does a fluffy animal better.

![The two rabbits side by side](rabbit-head-to-head.png)

- `blender/rabbit.py`: headless Blender. Metaballs fuse the parts into one soft skin, a little noise roughs the fur,
  then it is decimated and each face painted from the part it lies on.
  `blender -b --factory-startup --python rabbit.py -- rabbit.glb` (Blender 5.2.1 LTS, about 1.4 s).
- `sculta/rabbit.sculta`: Sculta 0.4.7 (GPL-3.0, used only as an outside tool). It has no metaballs, so spheres are
  joined, voxel-remeshed and decimated, one part per colour.
  `npx -y sculta-3d@0.4.7 eval --strict --scene --out rabbit.glb < rabbit.sculta` (about 0.75 s).
  `rabbit-sculta-preview.png` is Sculta's own preview.
- `render/`: draws a rabbit's GLB on `packages/look-and-sound/src/meadow-stage.ts` as the game would (one merged
  geometry, one MeshToonMaterial, the ground's ramp), close up and at game scale (14 cells across at 1280x800).
  `node render/shoot.mjs <path to playwright's index.mjs> <out dir>` serves it with the tablet package's Vite and
  screenshots both tools.

Both tools rebuild their GLB byte for byte, and the renders reproduce. These are research files, not game code:
nothing here is built into the game or typechecked. The findings are in the storytree research record for the
investigation.
