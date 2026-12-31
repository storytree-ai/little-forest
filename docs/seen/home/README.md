# She grows her home, 2026-12-31

For increment_7ee37a01e562 (ADR-0051 D12, contract_48a67b77a921). Captured on its branch, the built game played on the box (Chrome headless) by
`node packages/tablet/seen-home.ts docs/seen/home`, at 1280x800 on a desktop (the mouse) and at her tablet's size (1920x1200 pixels, 1.5 device
pixel ratio, touch). Every check it makes passed in both ([checks](checks.txt)). Each picture has its `-tablet` twin.

| what is seen | first day: her bed | second day, in the rain: its roof | third day: her house |
|---|---|---|---|
| she dances beside it and it comes up | [1](home-bed-grows-1.jpg), [2](home-bed-grows-2.jpg), [3](home-bed-grows-3.jpg), [grown](home-bed-grows-4-grown.jpg) | [1](home-roof-grows-1.jpg), [2](home-roof-grows-2.jpg), [3](home-roof-grows-3.jpg), [grown](home-roof-grows-4-grown.jpg) | [1](home-house-grows-1.jpg), [2](home-house-grows-2.jpg), [3](home-house-grows-3.jpg), [grown](home-house-grows-4-grown.jpg) |
| a tap on it by day: she comes, goes in, comes out | [comes](home-bed-tap-1-comes.jpg), [in](home-bed-tap-2-in.jpg), [out](home-bed-tap-3-comes-out.jpg) | [comes](home-roof-tap-1-comes.jpg), [in](home-roof-tap-2-in.jpg), [out](home-roof-tap-3-comes-out.jpg) | [comes](home-house-tap-1-comes.jpg), [in](home-house-tap-2-in.jpg), [out](home-house-tap-3-comes-out.jpg) |
| dusk: she goes home and to bed | [goes home](home-bed-night-1-goes-home.jpg), [goes in](home-bed-night-2-goes-in.jpg) | [goes home](home-roof-night-1-goes-home.jpg), [goes in](home-roof-night-2-goes-in.jpg) | [goes home](home-house-night-1-goes-home.jpg), [goes in](home-house-night-2-goes-in.jpg) |
| night: the bellflowers light one by one, and her own light drifts up | [asleep](home-bed-night-3-asleep.jpg), [later](home-bed-night-4-asleep.jpg) | [asleep](home-roof-night-3-asleep.jpg), [later](home-roof-night-4-asleep.jpg) | [asleep](home-house-night-3-asleep.jpg), [later](home-house-night-4-asleep.jpg) |
| dawn: she stretches, flowers open round it, and her walking is hers | [stretches](home-bed-night-5-stretches.jpg), [morning](home-bed-night-6-morning.jpg) | [stretches](home-roof-night-5-stretches.jpg), [morning](home-roof-night-6-morning.jpg) | [stretches](home-house-night-5-stretches.jpg), [morning](home-house-night-6-morning.jpg) |

The second dusk, from 30 cells off and its roof not yet grown: [the screen dims](home-far-1-dims.jpg) and shows it [as she is almost home](home-far-2-almost-home.jpg);
she grows the roof first, then sleeps under it.

Changed on looking: her shadow in the window was washed out by its glow, which is now behind it; she lay beside her pillow, not on it; the
blanket's patches were so small they looked like a broken picture. The whole house is 14 draw calls and about 7800 triangles, counted from its
geometry; its frame time on a graphics card was not measured here.

## The leaf over her bed, 2026-12-31

For increment_a28e2cc9ce78 (ADR-0051 D13, contract_e8ce1410f3a1), by `node packages/tablet/seen-home.ts docs/seen/home --play leaf`, the rain switched on
by the check. Once in a forest, on a rainy night before her roof; the next rainy night, under her roof, it does not come. Each has its `-tablet` twin.

1. [she lies down in the rain](home-leaf-1-lies-in-the-rain.jpg)
2. [it comes up by her pillow](home-leaf-2-comes-up.jpg)
3. [it stands over her](home-leaf-3-stands.jpg)
4. [it bends](home-leaf-4-bends.jpg)
5. [it is over the whole of her](home-leaf-5-over-her.jpg), drops falling from its tip
6. [asleep under it](home-leaf-6-asleep-under-it.jpg)
7. [it lifts as she gets up](home-leaf-7-lifts.jpg)
8. [morning, and it has gone](home-leaf-8-morning.jpg)

The night was made much shorter on 2027-01-01 (increment_6b381b13399d, [old and new](../day/README.md)) and all of these taken again: she now sleeps on under the leaf into the dawn.

Changed on looking: it was too dark to stand out at night, and made bigger it hid her face, so it now stands further back.
