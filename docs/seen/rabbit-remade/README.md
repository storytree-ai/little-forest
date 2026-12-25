# The rabbit remade, moving by its joints, 2026-12-25

For increment_8d7bf2a35748 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at f43be74.

`node packages/tablet/seen-rabbit-moves.ts <out dir>` stands one rabbit for each thing a rabbit does, on grass and on bare
dirt, at 1280x800 and at the tablet's 1.5 device pixel ratio, and lays each out close up, moment by moment, in a strip.
The babies are `seen-babies.ts`'s, the burrow trips `seen-burrow-trip.ts`'s.

| | before | after |
| --- | --- | --- |
| close up, Blender's left and Sculta's right | [close](before/rabbit-close.png) | [close](after/rabbit-close.png) |
| each thing it does, moment by moment | [moves](before/rabbit-moves.jpg) | [moves](after/rabbit-moves.jpg) |
| in the game, 1280x800 | [game](before/rabbit-game.jpg) | [game](after/rabbit-game.jpg) |
| in the game, the tablet | [tablet](before/rabbit-game-tablet.jpg) | [tablet](after/rabbit-game-tablet.jpg) |
| newborns by their burrow | [born](before/babies-1-born-close.jpg), [tablet](before/babies-1-born-close-tablet.jpg) | [born](after/babies-1-born-close.jpg), [tablet](after/babies-1-born-close-tablet.jpg) |
| a forest of eight | [eight](before/babies-3-eight.jpg), [tablet](before/babies-3-eight-tablet.jpg) | [eight](after/babies-3-eight.jpg), [tablet](after/babies-3-eight-tablet.jpg) |
| into its burrow and out | [before and after of increment_f6f65fa3f386](../burrow-trip/README.md) | [in](after/trip-mouth-in.png), [out](after/trip-mouth-out.png), tablet [in](after/trip-mouth-in-tablet.png), [out](after/trip-mouth-out-tablet.png) |

- **Its coat** is pale in front and warm brown behind, so it stands out from the grass and from the dirt.
- **It moves by its joints** (`packages/look-and-sound/src/rabbit-moves.ts`): head, two ears, four legs and a tail.
- **Hungry or thirsty**, it goes thin and dull as before, and now hangs its head and droops its ears too.
- **A baby** did not read as one: at game size it was a small smudge of the grown rabbit. It now has a big head, short ears
  and short legs, and grows out of them little by little; it is born half a grown rabbit's size (0.45 before).
