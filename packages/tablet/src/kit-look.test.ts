import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The reuse-0.2 arc's last step judges the meadow on freshly merged main against the arc's end state: docs/seen/kit-look
// holds the pictures seen-kit-look.ts made and a README with one row per end-state point, 1 to 5, each with a verdict.
// The side-by-side with storytree 0.2's pictures is kept beside the increment in the library, never here (they are
// renders of the bought kit and of 0.2's own art).
const dir = fileURLToPath(new URL("../../../docs/seen/kit-look", import.meta.url));
const VERDICT = /^(PASS|FAIL)\b/;

test("the kit-look judgement gives every end-state point, 1 to 5, a verdict and its evidence", () => {
  const readme = readFileSync(path.join(dir, "README.md"), "utf8");
  const rows = new Map<number, string[]>();
  for (const line of readme.split("\n")) {
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const point = Number(cells[0]);
    if (cells.length >= 4 && Number.isInteger(point) && point >= 1) rows.set(point, cells);
  }
  for (let point = 1; point <= 5; point += 1) {
    const cells = rows.get(point);
    assert.ok(cells !== undefined, `point ${point} has a row`);
    assert.match(cells[2]!.replaceAll("**", ""), VERDICT, `point ${point} has a verdict`);
    if (cells[2]!.replaceAll("**", "").startsWith("FAIL")) assert.match(cells.join(" "), /increment_[0-9a-f]{12}/, `point ${point}'s FAIL names the increment that takes it`);
    assert.ok(cells[3]!.length > 0, `point ${point} names its evidence`);
  }
});

test("every picture the kit-look judgement links to is in it, and none is one of 0.2's", () => {
  const readme = readFileSync(path.join(dir, "README.md"), "utf8");
  const links = [...readme.matchAll(/\]\(([^)#\s]+)\)/g)].map((match) => match[1]!).filter((link) => !/^[a-z]+:/.test(link));
  assert.ok(links.some((link) => link.endsWith(".png")), "the judgement links its pictures");
  for (const link of links) {
    assert.ok(existsSync(path.join(dir, link)), `${link} is in docs/seen/kit-look`);
    assert.doesNotMatch(link, /island-|target-|side-by-side/, `${link} is not one of 0.2's pictures`);
  }
});
