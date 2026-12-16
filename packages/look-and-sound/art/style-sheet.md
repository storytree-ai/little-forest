# The little forest's style sheet

Every asset is made to this sheet, so a rabbit, a bee and a tree made in separate sessions look like one family. Its
numbers live in `style.json` and its colours in `palette.json`; both tools' libraries (`blender/lf_art.py` and
`sculta/lf_art.ts`) build to them and `check/` holds every committed GLB, each tool's version, to them in `pnpm test`.
It comes from the art factory investigation (storytree `research_a3a974a8fc2b`, section 3; ADR-0025); every asset is
made in both tools (ADR-0026).

## The look

- **Soft, round, picture-book shapes.** In Blender, parts fuse into one soft skin (metaballs); in Sculta, each
  colour's parts are joined and remeshed into one soft shape. Never hard pieces stuck together.
- **Flat faces.** One normal per face: the low-poly look, with a little fur noise to break the outline into tufts.
- **Colours on the corners, from the palette only.** Every face takes one named colour from `palette.json`, a few per
  asset. A colour not in the palette is an error in the library and a failure in the checks. There are no textures,
  no UVs and no images.
- **Light comes from the game, not the asset.** The game draws every asset in its `MeshToonMaterial` with the ground's
  three-step ramp, so the banding is the game's. Never bake shading or gradients into the colours.
- **Restraint.** Few faces, few colours. The owner once rejected busy baked stones as "messy and noisy rather than
  cosy": when in doubt, take away.

## Facets, not triangle counts

Each library decimates each soft shape to one target facet area, `facetArea` in `style.json` (0.001 square cells, a
face about 0.045 cells across: the rabbit's), so faces are about one size across the family. Each category has a
ceiling per state, which the checks enforce:

| Category | What | Ceiling (triangles per state) |
|---|---|---|
| `animal` | the rabbit, the bee, the forest spirit | 1,500 |
| `plant` | flowers, grass tufts | 400 |
| `tree` | trees, each growth state | 900 |
| `scenery` | the forest edge and its gap | 900 |

Where the facet size and the ceiling disagree, the ceiling wins: a tree 2.5 cells tall has far more surface than 900
faces of the rabbit's size, so it is decimated to its ceiling and its faces come out larger. Both libraries do this
themselves, leaving room under the ceiling for the details joined on after. Keep big things simple in shape so their
larger faces still read as the same family; the consistency pass judges it.

## Friendly

- Animals (and the spirit) have **big heads and big eyes, each eye with a white shine** (`eye-dark` and `shine`; the
  checks look for both on every animal).
- **No teeth, no claws, no sharp spikes.** Nothing that could frighten a three-year-old.
- **Silhouettes that read at game scale.** The rabbit is about 68 CSS px long on a 1280x800 screen; look at the
  silhouette render and the game-scale render, not only the close-up.

## Units, placement and size

- **One unit is one meadow cell.**
- **Faces +X.** An animal's eyes sit at its +X end, either side of its middle (the facing check).
- **Stands on the ground**: its lowest point at y = 0 in every state (the grounded check), and **its origin under its
  middle** in x and z (the middle check). The library fits and places every model, so a make script never moves it.
- **Size from the table**, in `style.json`, so relative scale is set before anyone models. The size state (the first,
  unless `asset.json` names another) measures this, within 5%:

| Kind | Cells | Measured along |
|---|---|---|
| rabbit | 0.75 | length (x) |
| bee | 0.18 | length (x) |
| spirit (the forest spirit) | 0.7 | height (y) |
| flower (in bloom) | 0.4 | height (y) |
| grass tuft | 0.3 | height (y) |
| tree (grown) | 2.5 | height (y) |

The rabbit, bee, flower and tree come from the investigation; the spirit and the grass tuft are this factory's first
guesses, for their sessions to try against the line-up. The bee was 0.25 until Mick found it too large beside the
flowers and the rabbit (2026-12-16); at 0.18 it is about a bloom's head, and the game draws it at that size.

## Motion and growth

- **No skeletons.** Skinned meshes do not instance well in three.js. Animals move as whole bodies by their instance
  transforms: hop, squash and stretch, turn.
- **Sway.** What bends (stems, grass, leaves, ears) carries a per-vertex `_SWAY` weight, 0 (still) to 1 (sways most),
  set by the make script through the library. The game's material bends each vertex by it.
- **Growth states are named meshes in one GLB** (for a flower: `seedling`, `bud`, `bloom`, `wilt`), each drawn as its
  own InstancedMesh. A one-state asset's mesh is `default`.

## The palette

`palette.json` names every colour an asset may use. The four `meadow-*` greens are the meadow stage's own ground
greens (`src/meadow-stage.ts`; a test keeps them equal), so plants can sit in the grass. The rest were chosen for the
planned assets, warm and a little soft: the rabbit's fawn and cream, the bee's gold and stripe, petals, leaves, bark,
earth and stone. Adding a colour is a change to the shared factory and its own increment, never part of an asset's.
