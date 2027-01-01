# The little forest's style sheet

Every asset is made to this sheet, so a rabbit, a bee and a tree made in separate sessions look like one family. Its
numbers live in `style.json` and its colours in `palette.json`; both tools' libraries (`blender/lf_art.py` and
`sculta/lf_art.ts`) build to them and `check/` holds every committed GLB, each tool's version, to them in `pnpm test`.
It comes from the art factory investigation (storytree `research_a3a974a8fc2b`, section 3; ADR-0025), and since the 5.6
art pass its look is the one her character sets (ADR-0045 D1); every asset is made in both tools (ADR-0026), save the girl
(below).

## The look

Her character, the forest spirit, sets the style. What everything else takes from her:

- **One clear, smooth outline.** The whole thing reads as one drawn shape at game size. In Blender, parts fuse into one
  soft skin (metaballs); in Sculta, each colour's parts are joined and remeshed into one soft shape. Never faceted balls
  stacked up, never hard pieces stuck together.
- **Smooth faces.** A new or remade asset names `"surface": "smooth"` in its `asset.json`: both libraries then round its
  faces into one another, keeping an edge only where two meet more sharply than `crease` in `style.json` (60 degrees).
  Without it every face is flat, the low-poly look the assets from before the 5.6 pass still have until each is remade.
  The checks hold every GLB to the one its `asset.json` names.
- **Jointed parts.** What moves is made of parts that meet at joints (a leg at the hip, a wing at the shoulder), each a
  named moving part (`guide.md`), so it can pass smoothly from one pose to the next with something trailing behind: ears,
  a tail, a hanging head. Never one stiff shape tilted or shrunk whole.
- **A few quiet colours, in the painted scenery's soft light.** The painted ground, pines, rocks and bushes set the light
  and colour everything else sits in. Never neon, never under hard bands.
- **A simple face:** animals other than the spirit have two small lit eyes, and little else. Her own face has no eyes,
  lights or mouth; the shape of her head and her whole body's movement carry her attention and mood (ADR-0054).

**Hers alone:** her flat, unlit violet (`spirit-shadow`) and the halo round her. They are how she is found at a glance
(ADR-0028, ADR-0042), so nothing else wears either.

**A remake is free to reimagine** (ADR-0040 D10). It need not keep the old asset's shape, parts, colours or way of moving;
start from what the thing is and does in the game, not from the old model. What it keeps is this sheet, its kind, the
states the game asks for by name, and its size in the table.

And for every asset:

- **Colours on the corners, from the palette only.** Every face takes one named colour from `palette.json`, a few per
  asset. A colour not in the palette is an error in the library and a failure in the checks. There are no textures,
  no UVs and no images.
- **Light comes from the game, not the asset.** Name `"light": "smooth"`: the soft Lambert light of the ground and the
  painted scenery, sway kept. A smooth surface must name it. An asset that names no light is drawn in the older
  three-step toon ramp, as those not yet remade are. Either way, never bake shading or gradients into the colours.
- **Restraint.** Few faces, few colours. The owner once rejected busy baked stones as "messy and noisy rather than
  cosy": when in doubt, take away.

## Facets, not triangle counts

Each library decimates each soft shape to one target facet area, `facetArea` in `style.json` (0.001 square cells, a
face about 0.045 cells across: the rabbit's), so faces are about one size across the family, smooth or flat. Each category has a
ceiling per state, which the checks enforce:

| Category | What | Ceiling (triangles per state) |
|---|---|---|
| `animal` | the rabbit, the bee, the butterfly, the forest spirit | 1,500 |
| `plant` | flowers, grass tufts, long grass | 400 |
| `tree` | trees and shrubs, each growth state; the emblem tree | 900 |
| `scenery` | the burrow, the thought bubble, the rain cloud, the sun | 900 |

Where the facet size and the ceiling disagree, the ceiling wins: a tree 2.5 cells tall has far more surface than 900
faces of the rabbit's size, so it is decimated to its ceiling and its faces come out larger. Both libraries do this
themselves, leaving room under the ceiling for the details joined on after. Keep big things simple in shape so their
outline still reads smooth. A ceiling is the most a state may have, not a target: many of a kind are drawn at once.

## Friendly

- Animals other than the spirit have **big heads and a simple face: two small eyes, each lit by a white shine** (`eye-dark`
  and `shine`; the checks look for both on every other animal). Her head and face keep their natural, featureless shape.
- **No teeth, no claws, no sharp spikes.** Nothing that could frighten a three-year-old.
- **Silhouettes that read at game scale.** The rabbit is about 44 CSS px long on a 1280x800 screen; look at the
  silhouette render and the game-scale render, not only the close-up.

## Units, placement and size

- **One unit is one meadow cell.**
- **Faces +X.** An animal's eyes sit at its +X end, either side of its middle (the facing check).
- **Stands on the ground**: its lowest point at y = 0 in every state (the grounded check), and **its origin under its
  middle** in x and z (the middle check). The library fits and places every model, so a make script never moves it. What
  floats or flies (a bee, a butterfly, a thought bubble, the cloud, the sun) is made standing too: the game lifts it.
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
| shrub (grown) | 0.8 | height (y) | `tree` |
| butterfly (wingtip to wingtip) | 0.33 | width (z) | `animal` |
| long grass (full grown) | 0.85 | height (y) | `plant` |
| burrow | 0.87 | length (x) | `scenery` |
| emblem tree | 3 | height (y) | `tree` |
| thought (the thought bubble) | 0.56 | width (z) | `scenery` |
| rain cloud | 2 | length (x) | `scenery` |
| sun (with its rays) | 1.37 | height (y) | `scenery` |
| fox (nose to the tip of its tail) | 1.6 | length (x) | `animal` |
| den | 2.4 | length (x) | `scenery` |
| frog (sitting) | 0.5 | length (x) | `animal` |
| lily (its leaf, from side to side) | 0.66 | width (z) | `plant` |
| fish | 0.44 | length (x) | `animal` |
| heron (standing, to the top of its head) | 1.4 | height (y) | `animal` |

The rabbit, bee, flower and tree come from the investigation; the spirit and the grass tuft are this factory's first
guesses, for their sessions to try against the line-up. The bee was 0.25 until Mick found it too large beside the
flowers and the rabbit (2026-12-16); at 0.18 it is about a bloom's head, and the game draws it at that size.

A kind's category (`categories` in `style.json`) sets its ceiling, and the record check holds an asset.json to it.

The shrub grows as the tree does: `sprout`, `young` and `grown`, sized by `grown`, under the tree ceiling, for a leafy
mound has far more surface than 400 faces of the family's size.

The seven from the butterfly to the sun were first drawn in code (ADR-0045 D2), and came into this table at those sizes: where each
one's remake starts, not where it must end. The sun's is now the size it was remade to be drawn at. A size that proves wrong is a change to this table, its own increment.
- Long grass has the states `short`, `tall` and `long`, sized by `long`.
- The burrow's mouth faces +X, and the rabbits go in at it (`src/burrow-trip.ts`); its foot and spread soil go a little
  below the ground in the game, so that it sits into a slope.
- The thought bubble faces the fixed camera. It is one cloud with its two puffs, in one state, `bowl`, named for
  the picture in it: the hungry fox cubs' (ADR-0052 D7: what a rabbit wants is seen in what it does). It leans back to the camera's height by itself, so that turned
  to the camera it is square to it, and it is only a front.
- A fox's cub is the fox, drawn small, with a baby's big head and short legs, as a baby rabbit is. The den's mouth faces +X, and the
  foxes go in at it (`src/foxes.ts`).
- The frog is made sitting, its hind legs folded, and about as long as three quarters of a lily's leaf, which it sits on. The lily's
  leaf lies on the water; its flower is a moving part, which the game leaves out of a lily that has none (`src/lilies.ts`).
- The heron has two states: `stand`, which it is sized by, tall on its two long legs with its wings folded, and `fly`, its wings spread
  and its legs trailing (`src/herons.ts`). The fish swims with its back at the top of the water (`src/fish.ts`).
- The rain cloud faces the fixed camera too, its front to +Z. As the thought bubble does, it leans back to the camera's height by
  itself, so that turned to the camera it is square to it, and it is only a front. The game draws its six clouds at 1 to 1.3 times
  this size (`CLOUDS` in `src/weather.ts`) and thins their outlines to nothing; the line-up shows one, at the middle of those sizes,
  its outline whole.
- The sun faces the fixed camera as the cloud does, its front to +Z: it leans back to the camera's height by itself and is only a
  front. Leaning so, it measures about two cells over its rays, for its 1.37 of height. Its rays are a moving part, `rays`, standing
  clear of its face, which the game turns slowly about it. In the game it glows by itself, whatever the light on the ground, paler
  toward its middle and soft at its rim (`src/weather.ts`); the line-up shows it at the same size, but in the meadow's light and
  with its rim whole.

The game draws some assets bigger or smaller than they are made (`drawnScale` in `src/meadow-plants.ts`: a flower twice its
size, a grown tree a little over half; the spirit one and a half times; a thought bubble 1.3 times; the heron 1.25 times;
the rain cloud 1.15). The line-up shows them as the game does.

The pines, boulders, stone heaps, logs, ferns and bushes are not assets: they are the painted scenery, pictures the
kit-flattening step makes, sized in `flatten/flatten.json`.

## Motion and growth

- **No skeletons.** Skinned meshes do not instance well in three.js. A thing moves by its instance transform (where it is,
  which way it faces, a hop) and by its named moving parts, each its own mesh turned at its joint.
  **The girl Mick locked is the one exception** (ADR-0061 D4): the rule is there for many copies on screen, and there is one
  of her. Her model, `girl/girl.vrm`, has a skeleton, and is made in Blender only. `check/girl.ts` refuses a skeleton in any
  other model, and any change to her: a change is a new version, which Mick locks. `girl/README.md` says the rest.
- **Sway.** What bends (stems, grass, leaves, ears) carries a per-vertex `_SWAY` weight, 0 (still) to 1 (sways most),
  set by the make script through the library: the trailing that needs no part of its own. The game's material bends each vertex by it.
- **Growth states are named meshes in one GLB** (for a flower: `seedling`, `bud`, `bloom`), each drawn as its
  own InstancedMesh. A one-state asset's mesh is `default`.

## The palette

`palette.json` names every colour an asset may use. Its `meadow` list names the meadow stage's own ground colours
(`src/meadow-stage.ts`; a test keeps them equal): grazed straw, worn dirt, the island's sand, a puddle's water and
baked, cracked earth. The ground's grass is the art factory's flattened, painterly ground, so it has no single green
here.

Its `kit` list names the colours of Mick's two pictures of storytree 0.2's pine-kit forest (ADR-0030 D1), the family
every live asset (the rabbit, the bee, the spirit, the flowers, the emblem tree) is retuned toward, one session per
asset: the kit's soft grass and its deeper shade, olive, sand and dirt, the pines' blue-green and their lit side, red-
brown bark, grey stone and its shade, and the cool green of a shadow on the grass. Softer and a little less saturated
than the earlier greens: a thing drawn in them sits in the flattened kit pieces' light rather than in front of it.

The rest were chosen for the planned assets, warm and a little soft: the rabbit's fawn and cream, the fox's `fox-red`, a
quiet russet, petals, leaves, bark, earth and stone. The bee is `petal-yellow` with a `cream` ruff and pale `wing` wings,
its bands and feelers in the kit's `kit-shadow`. The heron's bill is `bill-gold`, a soft gold of its own beside the kit
family, which has no gold. Stones are warm, `stone-light`, `stone` and `stone-dark` for their lit and shadowed
faces (never a cool grey); `pine` is a green deeper and a little bluer than `leaf-deep`; fresh-cut wood is `cut-wood`; the
rain cloud's shaded underside is `cloud-shade`, a soft blue-grey under `wing` or `shine`, the one colour the things still
drawn in code needed that was not here; the forest spirit has her own `spirit-shadow`, a dusky violet darker than every green
and ground colour, so it reads as a shadow and still stands out from the greens (ADR-0035). Adding a colour is a change to the shared factory and its own increment, never part of an asset's.
