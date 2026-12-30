# The kit-flattening step

ADR-0031, from Mick: "we can take their model, flatten it, but then build our own custom shape around it for lighting
and shadowing, if we need rotation at some point we can build more". The bought Stylized Pine Forest Nature Kit
(Cratial 3D, Superhive) stays on the Mint box and in the private bucket. This step renders its pieces to pictures, and
only the pictures and the factory's own proxy shapes reach the repository.

![The scene: the ground at the game's camera, the pieces stood on it, their proxies casting the shadows](../flattened/scene.webp)

## Run it

On the Mint box: `pnpm art flatten` (or `pnpm art flatten pine-02 fern-01` for some pieces). It needs Blender and the
kit at `~/assets/superhive/Stylized Pine Forest Nature Kit/`, or wherever `LF_KIT` names. Fetch the kit from the bucket
with `gcloud storage cp -r "gs://storytree-498613-forest-kits/superhive/Stylized Pine Forest Nature Kit"
~/assets/superhive/`, never into the repository. It takes about three minutes on the box's RTX 2060. The renders' raw
layers go to a scratch folder under the system's temp folder, which is removed after.

`flatten.json` says what is flattened and how:

- **The camera**: the game's (`meadow-stage.ts`: orthographic, 50 degrees down, 45 degrees round). A test holds the
  two equal. The angle is a parameter: more angles can be rendered later (ADR-0031 D3).
- **Pixels per cell**: 256 for the pieces, about twice what the game's 14-cells-across frame shows on a 1280-wide
  screen, so they hold up at a closer camera (ADR-0030 D4) and on a tablet's denser screen.
- **The pieces**: four pines (Pine_Leaves_01 to 04 on Pine_Trunk_01 to 04), five boulders (Rock_01, 02, 03, 08, 09),
  four stone heaps (Rock_04 to 07), two logs, three ferns and three leafy bushes. Each kind is scaled to its size in
  `kinds` (the fern measured across, since the kit's fern spreads low), with one scale per
  kind so its pieces keep the kit's own variety.

## What it writes, in `../flattened/`

`flattened.json` records it all: each piece's picture size, where its ground point falls in its pictures, its depth
range and its box in cells, and every file's hash. Do not edit it by hand.

- `<piece>-colour.webp`: its unlit colour (Cycles' diffuse colour pass), straight alpha. Lossy, its alpha exact.
- `<piece>-normal.webp`: which way its surface faces, in the game's y-up axes, stored as n * 0.5 + 0.5, same alpha.
  Lossy, its alpha exact.
- `<piece>-depth.webp`: grey and lossless, 8 bits (all a browser reads), how far behind the piece's ground point each pixel lies along the camera's view,
  from the record's `near` (0) to its `far` (1), in cells, so a picture can sort against live things.
- `proxies.glb`: one mesh per piece, named by its id, in cells, its ground point at the origin: a cone on a trunk for
  a pine, an ellipsoid for a boulder or stone heap, a cylinder for a log, a dome for a fern or bush. Each is made
  from the piece's box alone (nine numbers), never from the kit's mesh, and carries no UVs and no material. The game
  lights them and they cast and receive shadows (ADR-0031 D2).
- `ground-colour.webp` and `ground-normal.webp`: the ground's surface, 8 cells square at 192 pixels a cell, tiling
  seamlessly, top down (the picture's right is the game's +x, its down +z). The kit has no ground, so the factory
  makes it in `ground.py`. It aims at the natural, painterly ground of Mick's two targets: grass brushed in swirling
  strokes, its colour drifting from green to olive and a little sand. It rebuilds the method storytree 0.2's research
  found, never its code: slow drift, not cells; strokes; a fine grain for the zoom; warm greens.
- `contact-sheet.png`: every piece at half scale, in four rows: lit from the game's sun by its normal map with its
  proxy's outline over it, its colour, its normal map, its depth map.
- `scene.webp`: the ground at the game's camera and framing (14 cells across), the pieces stood on it, lit by their
  normal maps, with the proxies (unseen) casting the shadows.

![The contact sheet](../flattened/contact-sheet.png)

## The rules it keeps

- No kit file (.blend, .fbx, a kit .glb, its textures) and nothing a kit model can be rebuilt from (no mesh, point
  cloud or height field taken from a kit model) is written into the repository. `kit-guard.ts` names such files.
  `pnpm test` fails if git tracks or stages one.
- `pnpm test` (`flatten.test.ts`) checks what was flattened without Blender or the kit, so CI runs it: every listed
  piece has its three pictures, at the size, format and hash recorded; the ground has its two; the proxy shapes are
  one per piece with no UVs, textures or materials; nothing else is in `flattened/`.
- The game draws them in `src/flattened.ts` (ADR-0033 D4): each piece on a card facing the camera, lit by its normal
  map, its pixels' depth written from its depth map, its shadow cast by its proxy shape, unseen, from layer 1.
