# All the art, side by side (28 December 2026)

The last look of the 5.6 art pass (increment_93c394ebb05e, ADR-0045 D6), on main at `bcc068a`: the line-up rendered again
([line-up](../../../packages/look-and-sound/art/reference/lineup.png), [closer](../../../packages/look-and-sound/art/reference/lineup-close.png),
[mixed in a forest](../../../packages/look-and-sound/art/reference/scene.png)), and the game shot by its own picture scripts at 1280x800 and at her
tablet's size, emulated. Each thing is judged against her character and the painted scenery (ADR-0045 D1). This is a session's
judgement from pictures; Mick's own look comes after (increment_6cef5e160ebc).

**One style is found, with five shortfalls, each queued.** The forest reads as one family: smooth outlines, quiet colours in the
painted scenery's light, small lit eyes, and only she wears violet and a halo. Nothing was mended here: the one small mend found
is in a file another session held.

| green | drying | desert |
|---|---|---|
| ![](green.jpg) | ![](drying.jpg) | ![](desert.jpg) |

| rain | sun | night |
|---|---|---|
| ![](rain.jpg) | ![](sun.jpg) | ![](night-tablet.jpg) |

At her tablet's size: [green](green-tablet.jpg), [drying](drying-tablet.jpg), [desert](desert-tablet.jpg), [rain](rain-tablet.jpg),
[sun](sun-tablet.jpg), [river](river-tablet.jpg), [foxes](foxes-tablet.jpg).

## Each asset and animation

| what | verdict | why |
|---|---|---|
| Her character, walk, run and dances | fits | Sets the style; found at a glance in every light ([her](her.jpg)) |
| Rabbit: hop, nibble, lap, dig, hungry, thirsty | fits | One soft shape, moved by its joints, ears trailing ([moves](rabbit-moves.jpg)) |
| Rabbit's nap | falls short | A good loaf, but its eyes stay open: increment_06c6ee8f15a5 |
| Baby and half-grown rabbits | fit | The rabbit, small, and read so |
| Burrow, and a rabbit going in | fits | Round hole in the forest's own dirt; it goes in at the mouth ([trip](bee-and-burrow.jpg)). Grass grows through it: increment_e3db521e08ef |
| Bee | fits | Clear bands, beating wings; tiny at game size, as Mick asked |
| Butterfly | fits | Beats on its wings; as tiny |
| Flower, seedling to bloom, and drooping | fits | Clear head, bows at the neck ([plants](plants.jpg)) |
| Flowering shrub | fits | A leafy cushion, a deeper green than the painted bushes, so told apart |
| Growing tree | fits | Soft clouds of leaves; its top a little brighter than the pines |
| Long grass | fits | Full, dark clump a rabbit hides in |
| Short grass | falls short | Good shape on green ground; stays bright green on straw, cracked earth and a desert's last island: increment_e3db521e08ef |
| Emblem tree, well | fits | Broad, clear, the growing tree's elder |
| Emblem tree, wobbling | falls short | Leaves become a few flat discs, coins on sticks: increment_f68784346cb2 |
| Thought bubbles | fit | Grass, drop and bowl each read at once |
| Rain clouds and rain | fit | Soft clouds, fine drops, rings where they land |
| Sun and its light | fits | Small and soft; the forest shows through its shafts |
| Moon and stars | fall short | Flat code shapes, a hard grey disc over the forest; never on the pass's list: increment_375f1828cf1d |
| Cracked ground, desert sand | fit | One net of cracks, painted ripples |
| Plants growing, tapped, dry, drowned | fit | Open, spring, pale to straw, slump blue; none reads as burnt |
| Fox and cubs, den | fit | Quiet russet, round, friendly in the hunt too |
| Frog, lily | fit | The greenest things in the forest, but small and on dark water |
| Fish | fits | Reads by its gold |
| Heron | fits | The clearest outline after hers |
| Painted scenery and ground | fits | The other half of the style; pines, bushes and ferns brown in desert |
| River and pools | fall short at the edge only | Colour and streaks fit; the shore is cut straight or saw-toothed, and flowers and grass stand in it: increment_e4752cd508be, already queued |
| Badge and control pictures | fit | Clear and flat, as pictures on buttons should be; the badge follows the emblem tree |

![The shortfalls, close up](shortfalls.jpg)

Above, by row: grass through a burrow's mouth, the emblem tree well and wobbling; the stars and the moon's disc, night, green tufts on a
desert's last island; a pool's straight shore, grass on dry banks, a drying forest. More close up: [water life, thoughts, cracks and sun](water-life-and-close.jpg).

The line-up still draws the sun, clouds and thought bubbles at other sizes than the game: increment_19acbf191aef,
increment_83d750e1bed9 and increment_956bc76d3d97.

## The checks and the frame budget

28 of the 31 picture scripts run passed. `seen-tree`, `seen-plant-moves` and `seen-water` each fail a check that looks older than
the river and floods, not a fault in the art (increment_cfd09b49f6af). `seen-burrow-trip` draws in software and ran out of time; it passed on the graphics card.

With everything in (foxes, a full swamp), the frame budget is **not shown to hold**: standing passes in some runs, walking misses in most, on a busy
box. Readings are in [docs/perf](../../perf/README.md); measuring it quietly, and mending it if it is over, is increment_b44528c07310.
