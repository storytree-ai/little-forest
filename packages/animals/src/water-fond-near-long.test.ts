import { test } from "node:test";

import { longByHer } from "./pond-life.ts";

// Half an hour with her idling by the pond, its animals at their fondest (contract 5.1): what herons eat, and how often, does not change.

const FOND = 2;

test("5.1 in half an hour with her by their water, at their fondest, neither frogs nor fish are wiped out, and herons catch as many as they ever do", () => longByHer(FOND));
