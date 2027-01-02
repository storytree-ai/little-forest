# What is drawn over the forest, and why

Everything drawn over or beside the forest, its purpose and its record in the storytree library (project `little-forest`). The rules for
where things sit, how they look and what a tap does are the screen language, ADR-0058 (`storytree adr pull 58`). Read a
record with `storytree library read <contract>`. A new element comes with its row here, its contract, and the contract's name in
its file; `packages/tablet/src/screen-language.test.ts` holds the page's elements to that. It cannot spot a new sign drawn in the 3D scene, so
that row is yours to remember.

| Element | Files | What it is for | What a tap on it does | Record |
| --- | --- | --- | --- | --- |
| Title screen, with its wreath of leaves | `packages/tablet/index.html`, `packages/tablet/src/title.ts` | Something to see at once, and how much of the game has arrived: the wreath grows leaf by leaf. A held meadow or a crowd, for checks, opens without it | Nothing | contract_26aec3808d5c (1.8), contract_cbba8f051f15 (1.11) |
| Title's play button, a flower that opens when the game is ready | `packages/tablet/index.html`, `packages/tablet/src/title.ts` | Starts the forest and its sound | Starts the game once the flower is open; nothing before | contract_4dfb921814d9 (1.10) |
| Title's cloud, looking for a signal | `packages/tablet/index.html`, `packages/tablet/src/title.ts` | Tells a grown-up a file is being tried again, or keeps failing | Nothing | contract_5619bb9ece07 (1.9) |
| Weather picture (the weather's switch, or tray), top left | `packages/hands/src/tray.ts`, `packages/hands/src/tray-view.ts`, `packages/hands/src/tray-pictures.ts` | Her one control: holds rain, holds sun, or lets the weather be its own, and shows which | Turns to the next of the three | contract_a8cbe313e925 (3.2) |
| Start-over picture, a seed in an open hand, in the middle | `packages/hands/src/start-over.ts`, `packages/hands/src/start-over-view.ts` | The way on once a forest has ended | Starts a new forest; a tap elsewhere does nothing | contract_1f5b2249d222 (3.3) |
| Event bars, top and bottom, and the veil that dims the screen | `packages/hands/src/events.ts`, `packages/hands/src/events-view.ts` | The cue that this is a moment to watch, and that her walking is hers again; the veil hides the cut on a long way home | Nothing, unless the event asks for one | contract_ecb19d137ec8 (2.6) |
| Thought bubble with an empty bowl, over the fox cubs | `packages/look-and-sound/src/thoughts.ts`, `packages/look-and-sound/src/foxes.ts` | Says the cubs are hungry, in the first fox scene | Gives the cubs the rabbit, while the ring is there | contract_a92343ccd5e0 (2.5) |
| Tap ring, breathing round the rabbit | `packages/look-and-sound/src/foxes.ts` | Says where to tap, in the one event that asks for a tap | Gives the cubs the rabbit | contract_a92343ccd5e0 (2.5) |
| Rain clouds along the top, the rain and its rings | `packages/look-and-sound/src/weather.ts` | Shows it is raining | Goes to the forest beneath | contract_57f81f517e4f (1.6) |
| Sun and its shafts of light, for a few seconds as rain stops | `packages/look-and-sound/src/weather.ts` | Shows the rain is over | Goes to the forest beneath | contract_57f81f517e4f (1.6) |
| Moon and stars | `packages/look-and-sound/src/night-sky.ts` | Shows it is night; the stars, that the forest is well | Goes to the forest beneath | contract_57d65aa4c8f6 (1.5) |
| Performance panel (`?perf`), a parent's readout, top right | `packages/tablet/src/perf-overlay.ts` | Lets a grown-up read the frame rate on the tablet; she never sees it | Goes to the forest beneath | contract_28e15a7a25ce (4.1) |

Not here, because they stand in the forest and are part of it: the emblem tree, the soft
shadows under the animals and under her, and the passing green at her feet as she walks (`packages/look-and-sound/src/foot-green.ts`,
contract_701cfea50f6b, 2.22). So is the light that comes up round her as she notices a tap (`packages/look-and-sound/src/spirit-puppet.ts`,
contract_13fe90c1bdd2, 2.2): it is her own glow, not a mark at her finger. So are the few leaves and twigs that drift on the
water where a flood cleared plants (`packages/look-and-sound/src/flood-leaves.ts`, contract_a945751a436b, 2.34): they stand for what it washed away. The picture of the emblem tree that used to come up in the top-right corner is gone (ADR-0051 D14).

A parent who opens the page with `?girl` sees the girl Mick locked where the flat one stands (`packages/look-and-sound/src/locked-girl.ts`,
`packages/tablet/src/girl-switch.ts`, contract_81a71551c091, 2.24): the same spirit, for the same purpose. She notices a tap with a hop toward it and her arms up (`packages/look-and-sound/src/girl-legs.ts` and
the same file, 2.29), with no light round her. What she does left alone on her feet is in `packages/look-and-sound/src/girl-idles.ts`
(2.31 to 2.33); nothing is drawn for it but her. Nor is anything for her skip at the opening or for the rain, which stand in for dances not yet made (2.26).

Nor is her home (`packages/look-and-sound/src/home.ts`, `packages/tablet/src/home-event.ts`, contract_48a67b77a921, 2.4): the bed, roof and house she
grows, its lit window and bellflowers, and the light that drifts up from it as she sleeps. It is the one thing standing in the forest that
answers a tap of its own: she comes over, goes in for a moment and comes out.

Nor is the big leaf that bends over her bed (the same two files, contract_e8ce1410f3a1, 2.8), once in a forest, on a rainy night before she has
a roof: the forest looking after her while she cannot yet look after herself. It grows by her pillow and goes again as she gets up; a tap does nothing, for she is asleep.
