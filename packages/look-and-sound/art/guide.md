# The art factory guide: what an asset session does

You are making **one asset** for the little forest, in its own folder, in one pull request, **in both tools**: headless
Blender and Sculta (ADR-0026: keep both tools for now and make every asset in each, so we learn where each shines,
above all how well what each makes animates). Everything here runs on this machine for free: Blender (`blender` on
the PATH, or `BLENDER=<path>`), Sculta 0.4.7 (fetched by `npx`, or `SCULTA=<command>`; GPL-3.0, used only as an
outside tool, nothing of it ships) and headless Chrome.

## The rules

- **One asset, never two.** Your increment names it. Do not start another, even a small one.
- **Write only your own folder**, `art/assets/<id>/`. Never edit another asset's folder or the shared factory
  (`blender/lf_art.py`, `sculta/lf_art.sculta` and `sculta/lf_art.ts`, `palette.json`, `style.json`, the style
  sheet, the renderer, the checks, this guide, the seam). If you
  need a change there (a new colour, a library function), finish what you can and record it as a new increment on the
  arc: a shared change is its own increment.
- **No paid or generative tools, and no bought kits' files.** Shapes come from named parts in code. Nothing that costs
  money and no image or 3D generators. A bought kit's files (its .blend, .fbx, models, textures, or a render or tracing
  of them) are never opened, converted, used or committed (ADR-0027), save by the kit-flattening step below. The
  checks refuse a texture, a UV or an image in any GLB.
- **A remake is free to reimagine** (ADR-0040 D10): the old asset's shape, parts, colours and way of moving bind nothing,
  and its scripts are yours to rewrite. Keep the style sheet, the kind, the states the game asks for and the table's size.
- **Keep the child's name out of everything**, file names and colours included.
- **The locked girl is not an asset, and no example to follow** (ADR-0061). She alone has a skeleton and is made in Blender
  only; an asset session never touches `girl/`, and its own asset still has no skeleton and both tools' versions.

## The steps

1. **Read** your increment's brief, `style-sheet.md`, and the line-up in `reference/`: `lineup.png` (every accepted
   asset in each of its states, each its drawn version, with a painted piece of each kind of the game's scenery, all as
   big as the game draws them), `lineup-close.png` (its animals and plants, nearer, by the low scenery) and `scene.png`
   (them mixed in a fresh forest at the research pass's counts). The style is **her character's and the painted
   scenery's**: an asset there that is still faceted or neon is one waiting for its remake, not one to match. The rabbit
   (`assets/rabbit/`) is the worked example of the two scripts: read its `make.py` and `make.sculta`.
2. **Make it in Blender**, `assets/<id>/make.py`, on the shared library `blender/lf_art.py`, from named parts. Never
   place vertices by hand.
   - `lf.Model(<id>, **lf.STYLE["sizes"][<kind>])` (its category, for its ceiling, is read from the `asset.json`
     beside the `make.py`; pass `category=` to name another), then `part(...)` for each soft part,
     `fuse()`, `fur(...)`, `decimate()`, `detail(...)` for eyes, shines and noses, `paint(...)`, and `lf.export(...)`
     of `finish(...)`.
   - `decimate()` keeps the skin under the category's ceiling, leaving room for a face's details (two eyes, their
     shines, a nose); `finish()` refuses a state over the ceiling. More details than that: `decimate(room=...)`.
   - `"surface": "smooth"` in the `asset.json`, with `"light": "smooth"`, makes both libraries round the faces into one
     another (style sheet). Leave `fur(...)` out of a smooth asset: its noise is for flat faces and roughens the outline.
     `paint()` colours whole faces, so on a smooth skin the line between two colours zigzags: where that line shows, make
     the second colour its own `detail(...)`, or keep the join out of sight.
   - Growth states: one `Model` per state, exported together: `lf.export(path, {"seedling": a.finish(), ...})`.
3. **Make it in Sculta**, `assets/<id>/make.sculta`, on the shared library (`sculta/lf_art.sculta`, and
   `sculta/lf_art.ts`, whose header says what it adds), from the same parts, sizes and colours. Never place vertices
   by hand.
   - Each named part (`fur = ...`) is joined from `blob(...)`s (`union([...])`, `remesh(voxel_size=...)`), then
     `facets()` for a soft shape or `decimate(faces=...)` for a small detail, `flat()`, and `paint("<palette name>")`.
     `flat()` stays in a smooth asset too: the library sets every corner's facing itself, rounding each named part on its
     own.
   - What bends: a `#| sway <parts> <axis> <from> <to>` line. Growth states: `group("<state>")` on each part.
   - Sculta has no metaballs: each colour is its own shape, overlapping the next. The library fits, grounds and
     centres it and writes the GLB, as Blender's does.
   - **Moving parts.** Something the game will move on its own, as a bee's wings, is a named moving part: list it in
     `asset.json` as `"parts": ["wingl", "wingr", "tail"]` (lowercase names), give each one's Blender details its name
     (`detail(..., part="wingl")`), and make it one named part `wingl = ...` in Sculta. Each library writes it as its
     own mesh, `<state>-<part>` (`default-wingl`), where it sits on the body: fitted, grounded and centred together
     with its state, never on its own. The checks hold a state with its parts (one ceiling, one size, one ground) and
     fail a mesh that is neither. The bee (`assets/bee/`) is the worked example.
     A part in more than one state is listed once, by its plain name (`"neck"`). In Blender each state's `Model` gives its
     own details `part="neck"`. Sculta gives no two things one name, so there it is named after its state, hyphens as
     underscores: `bloom_pink_neck = ... | group("bloom-pink")` is written as `bloom-pink-neck`. The flower
     (`assets/flower/`) is the worked example. A `#| sway` line still says the whole `bloom_pink_neck`.
   - **Joints.** A part the game turns one creature at a time (a head, an ear, a leg, a wing) names the point it turns
     about in `asset.json`, by its mesh's name, so each state has its own:
     `"joints": {"default-head": {"at": [0.12, 0.3, 0]}, "default-ears": {"at": [0.14, 0.42, 0], "on": "head"}}`.
     `at` is in cells on the **finished** model, as its GLB holds it: +X its front, y up from the ground, the origin
     under its middle. `on` names the part it hangs on, so ears go with the head; without it, the part hangs on the body.
     One joint serves both tools' versions. The checks fail a joint away from its part, and say where the part is, so
     guess first and read its box there. A part that turns alone is a part alone: `earl` and `earr`, not `ears`, if each
     ear moves by itself. Run each part a little way into what it hangs on, so no gap opens as it turns.
   - **How many parts.** Each part is one more thing to draw, and one more in the shadows, for every state in use,
     however many creatures there are. Keep an animal to the count `docs/perf/README.md` gives a rabbit
     ("A jointed crowd"); join what never moves by itself.
4. **In both**: colours by palette name only, sizes from the style sheet's table only. Write
   `assets/<id>/asset.json` like the rabbit's (`id`, `kind`, `category`, `states`, `size`, `surface`, `light`, `drawn`,
   `versions`, `licence`, `maker` naming your increment, `status`), then `pnpm art make <id>`, which makes both versions,
   writes `<id>-blender.glb` and `<id>-sculta.glb`, and fills in each one's hash and triangle counts. Never edit
   those by hand. `pnpm art make <id> sculta` (or `blender`) remakes one.
5. **Check**: `pnpm art check <id>`, on both versions: budget, palette, grounded, middle, size, facing, friendly eyes,
   surface (rounded or flat, as `asset.json` names), one material, no textures, states, hash, triangles and the notes. **The checks are the gate**: nothing lands red,
   and `pnpm test` runs them all.
6. **Look**: `pnpm art render <id>` writes `assets/<id>/renders/`, on the game's own painted ground, in its light and
   shadows: each version close up, at game scale, as a
   silhouette, in a herd drawn through the game's seam (a plant at meadow density, one in every cell as the meadow
   plants its grass; an animal scattered), and at five moments of a hop with its sway at full swing (a plant: its
   sway at full swing one way, at rest and the other way); both versions side by side, close up and at game scale;
   for an asset with growth states, every state in a row at true relative size, Blender's row above Sculta's, close
   up and at game scale (`<id>-states-close.png`, `<id>-states-game.png`), and each version's states in a row beside
   the rabbit (`<id>-<tool>-growth.png`); for modular scenery, each version framing a meadow at game scale and in a
   straight run closer (`<id>-<tool>-frame.png`, `<id>-<tool>-run.png`, below); and the drawn one beside the line-up.
   Open the pictures and look. Chrome draws them through Vulkan and refuses OpenGL, which on the Mint box left things
   out of pictures now and then; the same asset gives the same picture, byte for byte.
   - **Modular scenery** (pieces that tile, as the forest edge's gap did before it went) declares its `layout` in
     `asset.json`, so the renderer can lay the pieces out: each state runs along its z with its meadow side to +X and takes its `pitch` in cells
     along that z; `run` is the piece that repeats, `corner` closes a corner, `opening` is the way through. That
     edge's was: `{"pitch": {"gap": 3, "edge": 2, "edge-corner": 1}, "run": "edge", "corner": "edge-corner",
     "opening": "gap"}`. Judge seams and where the eye goes at the edge by the frame and the run, not by one piece.
   - **A flat asset** (a paper-thin drawing, as the spirit is) declares in `asset.json` which way each flat state faces,
     `"faces": {"stand": "+X", "side": "+Z"}`, and every view then stands that state square to the camera, the game-scale
     and herd views too, where anything else is turned at random. Without it a flat state renders nearly edge on.
   - Compare each pass with the last and with the line-up. **Keep a change only if it reads better**; otherwise put
     it back.
   - **At most 3 look passes per tool.** Then stop, even if you would like one more.
   - Ask: does it read at game scale? Is the silhouette clear? Does it sit with her character and the painted
     scenery (size, outline, quiet colours, eyes)? Is it friendly?
7. **Choose and note.** Set `"drawn"` to the version the game draws: your call, by the style sheet and the line-up,
   until the consistency pass. Then write each version's `note`, a sentence or three each: `well` (what the tool did
   well on this asset), `badly` (what it did badly), and `animates` (how well it moves: the hop, squash and
   stretch, the sway, and what later motion its shape would make easy or hard). Say what you saw, not what you
   expect; the notes are how Mick learns where each tool shines.
8. **Land** one non-draft pull request with your folder only, the side-by-side renders shown in its body. Set `"status":
   "accepted"` in your `asset.json`: the game draws accepted assets, and Mick's merge is the acceptance. Leave
   `reference/` alone; the consistency pass renders the line-up again (`pnpm art lineup`).

## The kit-flattening step (shared machinery, not an asset session)

ADR-0031 lets one part of the factory open the bought pine kit: `pnpm art flatten`, on the Mint box, renders each kit
piece the meadow uses at the game's camera to pictures (colour, normal, depth) and builds each its own proxy shape for
light and shadow, into `flattened/`. `flatten/README.md` says how. An asset session never runs it and never touches
`flatten/` or `flattened/`. Only those pictures and the factory's own shapes are committed; `pnpm test` fails if any
kit file is tracked or staged.

## How the game uses it

`src/art-kinds.ts` finds every `assets/*/asset.json` by Vite's glob, so adding your folder is all it takes. A kind
with an accepted asset is drawn from its `drawn` version's GLB, one InstancedMesh per kind and state, in the game's
toon material (or the scenery's smooth Lambert light, if its `asset.json` names `"light": "smooth"`); a kind without one keeps its code-drawn placeholder. You never edit the game to land an asset. Each
moving part is drawn as its own InstancedMesh riding on its body's (`userData.parts.<part>`), taking the body's
instances, so it goes wherever the body goes. The game turns one creature's part with
`posePart(body, "<part>", instance, turn)`, about its joint and from rest, each frame after it sets that instance's
matrix on the body, and from the body outward (the head, then the ears on it). A part it does not pose rides on what it
hangs on. A mesh made from the body's `geometry` alone has none of its parts, so where the game draws a creature a second
way it takes them too: `src/rabbits.ts` draws a hungry rabbit as the same asset again, with every part posed, and
`src/burrow-trip.ts` merges every part into the one mesh of a rabbit going into its burrow or coming out. A part the
rabbit gains is drawn in both, but at rest: to move it, give it its joint and pose in `src/rabbit-moves.ts`, and its
turn at the burrow's mouth in `src/burrow-trip.ts`.
