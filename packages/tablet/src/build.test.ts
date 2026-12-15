import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

test("3.1 the build is a static page that runs from a sub-path", async () => {
  const out = mkdtempSync(path.join(tmpdir(), "little-forest-build-"));
  try {
    await build({ root, logLevel: "silent", build: { outDir: out, emptyOutDir: true } });
    const page = readFileSync(path.join(out, "index.html"), "utf8");
    const references = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]!);
    assert.ok(references.some((reference) => /\.js$/.test(reference)), "the page loads its script");
    for (const reference of references) assert.ok(reference.startsWith("./"), `${reference} is relative, so the page runs under /little-forest/`);
    assert.ok(readdirSync(path.join(out, "assets")).some((file) => file.endsWith(".js")), "the script is built");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
