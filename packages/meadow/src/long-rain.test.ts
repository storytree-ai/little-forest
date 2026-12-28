import { test } from "node:test";

import { longRain, showers } from "./long-rain.ts";

test("ADR-0051 D9, D10 forest 7: twenty minutes of rain clears plainly more than showers do, all through it and after a warning, leaves most of the land, and is green again after", () => longRain(7, showers(7)));
