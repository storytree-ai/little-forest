# What a rabbit wants, seen in what it does, 2026-12-30

For increment_cd16360781ec (ADR-0052 D7). No cloud is over any rabbit; only the hungry fox cubs keep their bowl.

- **Hungry**: thin and dulled, it goes from one patch to the next, casting its nose from side to side over the ground.
- **Thirsty**, with water to get to (the river is there from the start): it hops straight there and leans out over the edge to drink.
- **Thirsty**, with none: dulled but not thin, it sits up with its nose to the sky, looking for rain, then tries another low place, its head still up.

`node packages/tablet/seen-wants.ts docs/seen/wants` lets the rabbits live by themselves on seed 7 and shoots them.

| | 1280x800 | tablet |
| --- | --- | --- |
| content | [game](wants-content.jpg) | [game](wants-content-tablet.jpg) |
| going to the water | [game](wants-to-water.jpg) | [game](wants-to-water-tablet.jpg) |
| no water anywhere | [game](wants-no-water.jpg) | [game](wants-no-water-tablet.jpg) |
| eaten bare | [game](wants-bare.jpg) | [game](wants-bare-tablet.jpg) |
| moment by moment | [strips](wants-strips.jpg) | [strips](wants-strips-tablet.jpg) |

In the strips A and F are thirsty with no water, B and E go and drink, C and H are content, D and G are hungry.

## Fresh readers

Each saw one sheet of strips and was not told which row was which.

- **First two, on an earlier version**, where the thirsty rabbit was as thin as the hungry one and looked about level. Asked whether each was
  content, hungry or thirsty, one took a thirsty rabbit for a hungry one, and the other called the two drinking rabbits content. So the
  thirsty rabbit was given its own body, its nose to the sky, and the question was made plainer: what does it want, a rabbit that
  is drinking wanting water.
- **Two new ones, on these pictures**, one for each size: all eight rows right, both times.
- Both were sure at once which rabbits were in need. Hungry and thirsty they told apart by the pose (nose down and roaming, or sat up with
  its head raised) and by the ground (bare, or good grass left alone), and said that the ground did much of the work. A drinking rabbit looks well: only
  the water tells what it is doing.

## The frame budget

Not measured in frames: the box's graphics driver did not match its library, so Chrome drew in software (llvmpipe, some 3 fps), which says
nothing of her tablet. increment_c5f65e3b5948 measures it once the box has been restarted. What this change touches was measured beside main, in
Node, three turns each, with 25 rabbits, all thirsty with no water:

| | main | without the clouds |
| --- | --- | --- |
| triangles of the rabbits' drawing | 57,175 | 34,850 |
| drawing them, a frame | 318 to 329 µs | 314 to 328 µs |
| their tick, ten a second | 44 to 60 µs | 61 to 73 µs |

Two meshes fewer are drawn, and none is added.
