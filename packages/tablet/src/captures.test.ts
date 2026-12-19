import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The arc's end state is judged by a capture of the game on freshly merged main, under docs/captures/<date>/: its
// README holds one row per end-state point, 1 to the last its arc names (its first "points 1 to N"; the first arc's 11
// when it names none), with a verdict in each browser it was judged in.
const captures = fileURLToPath(new URL("../../../docs/captures", import.meta.url));
const VERDICT = /^(PASS|FAIL|NOT RUN)\b/;

const latest = (): string => {
  const dates = readdirSync(captures).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort();
  assert.ok(dates.length > 0, "there is a dated capture");
  return path.join(captures, dates.at(-1)!);
};

// The judgement table's rows: | point | what | desktop | tablet, emulated | her tablet | evidence |
function rows(readme: string): Map<number, string[]> {
  const found = new Map<number, string[]>();
  for (const line of readme.split("\n")) {
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const point = Number(cells[0]);
    if (cells.length >= 6 && Number.isInteger(point) && point >= 1) found.set(point, cells);
  }
  return found;
}

test("the latest capture judges every end-state point of its arc in each browser", () => {
  const readme = readFileSync(path.join(latest(), "README.md"), "utf8");
  const table = rows(readme);
  const last = Number(/points 1 to (\d+)/.exec(readme)?.[1] ?? 11);
  for (let point = 1; point <= last; point += 1) {
    const cells = table.get(point);
    assert.ok(cells !== undefined, `point ${point} has a row`);
    for (const [k, browser] of ["desktop", "tablet, emulated", "her tablet"].entries()) {
      assert.match(cells[2 + k]!.replaceAll("**", ""), VERDICT, `point ${point} has a verdict on ${browser}`);
    }
    if (cells.slice(2, 5).some((cell) => cell.replaceAll("**", "").startsWith("FAIL"))) {
      assert.match(cells.join(" "), /increment_[0-9a-f]{12}/, `point ${point}'s FAIL names the increment that takes it`);
    }
    assert.ok(cells[5]!.length > 0, `point ${point} names its evidence`);
  }
});

test("every picture, clip and reading the capture links to is in it", () => {
  const dir = latest();
  const readme = readFileSync(path.join(dir, "README.md"), "utf8");
  const links = [...readme.matchAll(/\]\(([^)#\s]+)\)/g)].map((match) => match[1]!).filter((link) => !/^[a-z]+:/.test(link));
  assert.ok(links.length > 9, "the capture links its evidence");
  for (const link of links) assert.ok(existsSync(path.join(dir, link)), `${link} is in the capture`);
});
