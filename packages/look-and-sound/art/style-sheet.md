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
  three-step ramp, so the banding is the game's, unless its `asset.json` names `"light": "smooth"`: then it takes the
  smooth Lambert light of the ground and the flattened kit pieces, its sway kept. Either way, never bake shading or
  gradients into the colours. Name the smooth light only where it reads better beside the flattened pieces at 1280x800
  and still reads at a glance.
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
| `scenery` | boulders, bushes, logs, stone heaps | 900 |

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

| Kind | Cells | Measured along | Category |
|---|---|---|---|
| rabbit | 0.75 | length (x) | `animal` |
| bee | 0.18 | length (x) | `animal` |
| spirit (the forest spirit) | 0.7 | height (y) | `animal` |
| flower (in bloom) | 0.4 | height (y) | `plant` |
| grass tuft | 0.3 | height (y) | `plant` |
| tree (grown) | 2.5 | height (y) | `tree` |
| boulder | 0.5 | length (x) | `scenery` |
| stone heap | 0.8 | length (x) | `scenery` |
| pine (grown) | 2.6 | height (y) | `tree` |
| log (fallen) | 1 | length (x) | `scenery` |
| fern | 0.45 | height (y) | `plant` |
| bush (leafy) | 0.7 | height (y) | `scenery` |
| shrub (grown, one she plants) | 0.8 | height (y) | `tree` |

The rabbit, bee, flower and tree come from the investigation; the spirit and the grass tuft are this factory's first
guesses, for their sessions to try against the line-up. The bee was 0.25 until Mick found it too large beside the
flowers and the rabbit (2026-12-16); at 0.18 it is about a bloom's head, and the game draws it at that size.

A kind's category (`categories` in `style.json`) sets its ceiling, and the record check holds an asset.json to it.

The last six are storytree 0.2's nature look rebuilt in this factory (storytree `research_9f587d24a9db`, ADR-0029),
starting guesses for each asset session to try against the line-up. The pine stands a little taller and narrower than
the round tree, with the same three growth states (`sapling`, `young`, `grown`; sized by `grown`). The boulder is well
under two rabbits long, the stone heap a few stones together, a little bigger. The fern is a low rosette that sways.
The bush is scenery, not a plant: a leafy mound 0.7 cells tall has far more surface than 400 faces of the family's size,
so under the plant ceiling its faces would come out too big to sit with the round tree's crown.
The shrub is one she plants (ADR-0032 D3), so it grows: `sprout`, `young` and `grown`, sized by `grown`, a
flowering shrub a little taller than the bush, under the tree ceiling for the same reason.

## Motion and growth

- **No skeletons.** Skinned meshes do not instance well in three.js. Animals move as whole bodies by their instance
  transforms: hop, squash and stretch, turn.
- **Sway.** What bends (stems, grass, leaves, ears) carries a per-vertex `_SWAY` weight, 0 (still) to 1 (sways most),
  set by the make script through the library. The game's material bends each vertex by it.
- **Growth states are named meshes in one GLB** (for a flower: `seedling`, `bud`, `bloom`, `wilt`), each drawn as its
  own InstancedMesh. A one-state asset's mesh is `default`.

## The palette

`palette.json` names every colour an asset may use. Its `meadow` list names the meadow stage's own ground colours
(`src/meadow-stage.ts`; a test keeps them equal): grazed straw, worn dirt, the island's sand, a puddle's water and
baked, cracked earth. The ground's grass is the art factory's flattened, painterly ground, so it has no single green;
the four `meadow-*` greens are its earlier banded greens, kept for the grass tuft that uses them.

Its `kit` list names the colours of Mick's two pictures of storytree 0.2's pine-kit forest (ADR-0030 D1), the family
every live asset (the rabbit, the bee, the spirit, the flowers, the emblem tree) is retuned toward, one session per
asset: the kit's soft grass and its deeper shade, olive, sand and dirt, the pines' blue-green and their lit side, red-
brown bark, grey stone and its shade, and the cool green of a shadow on the grass. Softer and a little less saturated
than the earlier greens: a thing drawn in them sits in the flattened kit pieces' light rather than in front of it.

The rest were chosen for the
planned assets, warm and a little soft: the rabbit's fawn and cream, the bee's gold, petals, leaves, bark, earth and
stone. The bee keeps a softer gold of its own, `bee-gold`, beside the kit family, which has no gold, and paints its
bands in the kit's `kit-shadow`. A rock takes three warm stones, `stone-light`, `stone` and `stone-dark`, for its lit and shadowed
faces (0.2's warm stones; never a cool grey); the pine its own `pine`, deeper and a little bluer than `leaf-deep`; a
fallen log's cut end `cut-wood`; the forest spirit its own `spirit-shadow`, a dusky violet darker than every green
and ground colour, so it reads as a shadow and still stands out from the greens (ADR-0035). Adding a colour is a change to the shared factory and its own increment, never part of an asset's.
