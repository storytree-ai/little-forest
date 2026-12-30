import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

// The list of everything drawn over or beside the forest (docs/screen-language.md, ADR-0058), held to the code.
const root = new URL("../../../", import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, root), "utf8");
const list = existsSync(new URL("docs/screen-language.md", root)) ? read("docs/screen-language.md") : "";
const rows = list
  .split("\n")
  .filter((line) => line.startsWith("|"))
  .slice(2)
  .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
const filesOf = (cell: string): string[] => [...cell.matchAll(/`([^`]+)`/g)].map((found) => found[1]!);
const contractsOf = (text: string): string[] => [...new Set(text.match(/contract_[0-9a-f]{12}/g) ?? [])];

test("1.12 every element on the list says where it is, what it is for and what a tap does, and names its record", () => {
  assert.ok(rows.length > 0, "the list has rows");
  for (const row of rows) {
    const [element, files, purpose, tap, record] = row;
    assert.equal(row.length, 5, `${element}: five cells`);
    for (const cell of [element, purpose, tap]) assert.ok(cell !== undefined && cell !== "", `${element}: no cell is empty`);
    assert.ok(filesOf(files!).length > 0, `${element} names its files`);
    assert.ok(contractsOf(record!).length > 0, `${element} names its record`);
  }
});

test("1.12 each file on the list names its record, and no file names one the list has not got for it", () => {
  const listed = new Map<string, Set<string>>();
  for (const [, files, , , record] of rows) for (const file of filesOf(files!)) listed.set(file, new Set([...(listed.get(file) ?? []), ...contractsOf(record!)]));
  assert.ok(listed.size > 0);
  for (const [file, contracts] of listed) assert.deepEqual(contractsOf(read(file)).sort(), [...contracts].sort(), file);
});

test("1.12 every file that puts something on the page is on the list", () => {
  const listed = new Set(rows.flatMap(([, files]) => filesOf(files!)));
  const sources = readdirSync(new URL("packages/", root)).flatMap((name) => {
    const folder = `packages/${name}/src/`;
    if (!existsSync(new URL(folder, root))) return [];
    return readdirSync(new URL(folder, root), { recursive: true }).map((file) => folder + String(file));
  });
  // The canvas is the forest itself.
  const adds = (source: string): boolean => /createElement(NS)?\(|innerHTML|insertAdjacent|document\.body\.append/.test(source.replace("document.body.append(renderer.domElement)", ""));
  const adding = sources.filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".test.ts") && adds(read(file)));
  assert.ok(adding.length >= 5, "the elements' files are found");
  for (const file of adding) assert.ok(listed.has(file), `${file} puts something on the page: give it a row in docs/screen-language.md and a record (ADR-0058)`);
  // And the page itself holds the title, and nothing else to see.
  const body = /<body>([\s\S]*)<\/body>/.exec(read("packages/tablet/index.html"))![1]!;
  assert.deepEqual([...body.matchAll(/^ {4}<(\w+)([^>]*)>/gm)].map(([, tag, rest]) => tag! + (/ id="\w+"/.exec(rest!)?.[0] ?? "")), ['div id="title"', "script"]);
});
