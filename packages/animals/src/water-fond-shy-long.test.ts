import { test } from "node:test";

import { longByHer } from "./pond-life.ts";

// Half an hour with her idling by the pond, its animals new to her (contract 5.1): what herons eat, and how often, does not change.

const SHY = 0;

test("5.1 in half an hour with her by their water, new to her, neither frogs nor fish are wiped out, and herons catch as many as they ever do", () => longByHer(SHY));
