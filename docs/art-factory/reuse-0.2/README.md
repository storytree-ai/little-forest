# Reusing storytree 0.2's nature art: the way per piece

The research behind this is in storytree's library: `research_9f587d24a9db` (2026-12-17), with the decision ADR-0029
(`decision_9ef637306902`) under ADR-0027. The full record has the licence quoted in full, an inventory of every piece,
how each piece fits the meadow, and the pictures. This page is the short version. **No kit file is in this repository, and none may be.**
ADR-0031 (Mick's hybrid, 2026-12-17) since allows kit renders: the art factory's flattening step
(`packages/look-and-sound/art/flatten/`) renders the kit's pieces at the game's camera to pictures, each drawn on the
factory's own proxy shape, and only those pictures and shapes are committed.

## The licence, in short

The Stylized Pine Forest Nature Kit (Cratial 3D, Superhive, 42 pieces) is sold under Superhive's one "Royalty Free"
licence. It grants use "for personal, educational, and or commercial purposes", with two exceptions: "You may not
resell, redistribute, or repackage the purchased product without explicit permission from the original creator", and
the product may not be used in a logo. It says nothing about games, the web or rendered images.

- **(a) Sprites rendered from the kit**: allowed.
- **(b) Kit models served to the browser from outside the repository**: not plain. A browser game hands the model to
  every visitor, so treat this as needing the creator's permission.
- **(c) A rebuild in the same look, made in this factory**: needs no licence.

## The choice: rebuild (c), six assets

**Dropped since (ADR-0045 D4).** The six were made and landed, then the painted pieces (ADR-0031) took their place in the
game, so on 2026-12-25 they went from the factory. What follows is how they were chosen.

Sprites (a) would break the game's own rules: real-time meshes in its toon light, instanced per kind, swaying, with
palette colours and no textures. The other ways rule themselves out: (b) is not plain under the licence and would
need paid storage.

| Kit pieces | Asset (one session each) |
|---|---|
| Rock_01, 02, 03, 08, 09 | `boulder` |
| Rock_04, 05, 06, 07 | `stone-heap` |
| Pine_Leaves_01 to 04 on Pine_Trunk_01 to 04 (and 0.2's conifer) | `pine` |
| Log_01, 02 | `log` |
| Fern_01, 02, 03 | `fern` |
| Leafy_Bush_01, 02, 03 | `bush` |

Not taken:
- **Rock_Cliff**: the meadow is flat.
- **The bare dead trunks**: too grim for her.
- **The grasses and the red and white flowers**: the game's own grass tuft and flower stand.
- **The yellow flower spikes**: a second flower species is a game design choice.
- **The leafy plants**: at game scale they read as a fern or a flower.

storytree 0.2's own art is PolyForm Shield. It is a reference for the look only, never copied: warm sage greens, the
conifer's tiers, warm stones, silhouette over detail.

## How an asset session uses the kit

An asset session may look at the kit's contact sheet for silhouette and proportion. The sheet is kept beside the
research record (`storytree media get research_9f587d24a9db pine-kit-contact-sheet.png --out <outside the repo>`).
The session builds the shape from named parts in code. It never opens, converts, traces or samples the kit's files.
