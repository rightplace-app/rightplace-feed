import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { build } from "./build.mjs";
import { readThemes } from "./themes.mjs";

const theme = { theme: "rightplace", version: 1, name: "Dusk", mode: "dark", colors: { "--card": "oklch(0.2 0.01 285 / 50%)" } };

function channel(files) {
  const root = mkdtempSync(join(tmpdir(), "themes-"));
  mkdirSync(join(root, "themes"));
  for (const [name, value] of Object.entries(files)) writeFileSync(join(root, "themes", name), JSON.stringify(value));
  return root;
}

test("puts each theme file whole into channel.json", () => {
  const root = channel({ "dusk.json": theme });
  mkdirSync(join(root, "posts"));
  writeFileSync(join(root, "applets.json"), "[]");
  writeFileSync(join(root, "site.config.json"), JSON.stringify({ title: "T", description: "", baseUrl: "https://acme.test", channel: { name: "T" } }));
  build({ root });
  const { sections } = JSON.parse(readFileSync(join(root, "_site/channel.json"), "utf8"));
  assert.deepEqual(sections.find((s) => s.type === "themes"), { type: "themes", items: [{ ...theme, id: "dusk" }] });
});

test("refuses what RightPlace would drop", () => {
  assert.throws(() => readThemes(channel({ "My Theme.json": theme })), /file name/);
  assert.throws(() => readThemes(channel({ "a.json": { ...theme, theme: "terminal" } })), /"theme": "rightplace"/);
  assert.throws(() => readThemes(channel({ "a.json": { ...theme, mode: "blue" } })), /mode/);
  assert.throws(() => readThemes(channel({ "a.json": { ...theme, colors: { "--card": "url(x)" } } })), /--card/);
  assert.deepEqual(readThemes(mkdtempSync(join(tmpdir(), "themes-"))), []);
});
