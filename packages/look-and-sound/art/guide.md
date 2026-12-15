# The art factory guide: what an asset session does

You are making **one asset** for the little forest, in its own folder, in one pull request. Everything here runs on
this machine for free: headless Blender (`blender` on the PATH, or `BLENDER=<path>`) and headless Chrome.

## The rules

- **One asset, never two.** Your increment names it. Do not start another, even a small one.
- **Write only your own folder**, `art/assets/<id>/`. Never edit another asset's folder or the shared factory
  (`lf_art.py`, `palette.json`, `style.json`, the style sheet, the renderer, the checks, this guide, the seam). If you
  need a change there (a new colour, a library function), finish what you can and record it as a new increment on the
  arc: a shared change is its own increment.
- **No paid or generative tools, and no bought kits.** Shapes come from named parts in code. Nothing that costs money,
  no image or 3D generators, and never storytree 0.2's purchased forest kit or anything made from it.
- **Keep the child's name out of everything**, file names and colours included.

## The steps

1. **Read** your increment's brief, `style-sheet.md`, and the line-up in `reference/lineup.png` (every accepted asset
   so far, at true relative scale). The rabbit (`assets/rabbit/`) is the worked example: read its `make.py`.
2. **Make** `assets/<id>/make.py` on the shared library, from named parts. Never place vertices by hand.
   - `lf.Model(<id>, **lf.STYLE["sizes"][<kind>])`, then `part(...)` for each soft part, `fuse()`, `fur(...)`,
     `decimate()`, `detail(...)` for eyes, shines and noses, `paint(...)`, and `lf.export(...)` of `finish(...)`.
   - Growth states: one `Model` per state, exported together: `lf.export(path, {"seedling": a.finish(), ...})`.
   - Colours by palette name only. Sizes from the style sheet's table only.
   - Write `assets/<id>/asset.json` like the rabbit's (`id`, `kind`, `category`, `states`, `size`, `licence`,
     `maker` naming your increment, `status`), then `pnpm art make <id>`, which writes `<id>.glb` and fills in its
     hash and triangle counts. Never edit those two by hand.
3. **Check**: `pnpm art check <id>`. Budget, palette, grounded, middle, size, facing, friendly eyes, one material, no
   textures, states, hash and triangles. **The checks are the gate**: nothing lands red, and `pnpm test` runs them all.
4. **Look**: `pnpm art render <id>` writes `assets/<id>/renders/`: close-up, game scale, silhouette, beside the
   line-up, and a herd drawn through the game's seam. Open the pictures and look.
   - Compare each pass with the last and with the line-up. **Keep a change only if it reads better**; otherwise put
     it back.
   - **At most 3 look passes.** Then stop, even if you would like one more.
   - Ask: does it read at game scale? Is the silhouette clear? Does it sit with the line-up (size, facets, colours,
     eyes)? Is it friendly?
5. **Land** one non-draft pull request with your folder only, the renders shown in its body. Set `"status":
   "accepted"` in your `asset.json`: the game draws accepted assets, and Mick's merge is the acceptance. Leave
   `reference/` alone; the consistency pass renders the line-up again (`pnpm art lineup`).

## How the game uses it

`src/art-kinds.ts` finds every `assets/*/asset.json` by Vite's glob, so adding your folder is all it takes. A kind
with an accepted asset is drawn from its GLB, one InstancedMesh per kind and state, in the game's toon material; a
kind without one keeps its code-drawn placeholder. You never edit the game to land an asset.
