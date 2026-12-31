import { test } from "node:test";

import { lasts } from "./home-lasts.ts";

test("2.4 her home is never lost: a long drought leaves it where she grew it (forest 2)", () => lasts(2, "clear"));
