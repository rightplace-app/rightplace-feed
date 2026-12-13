import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkListing, iconSvg, lucideFile } from "./applet-listing.mjs";

const root = resolve(fileURLToPath(import.meta.url), "..", "..");

function copy() {
  const dir = mkdtempSync(join(tmpdir(), "listing-"));
  for (const name of ["applets.json", "applets.sources.json", "applets.lock.json", "icons", "scripts"]) {
    cpSync(join(root, name), join(dir, name), { recursive: true });
  }
  return dir;
}

test("the committed listing is what the sources and the lock produce", () => {
  assert.deepEqual(checkListing(root), []);
});

test("a hand-edited version is refused", () => {
  const dir = copy();
  const listing = JSON.parse(readFileSync(join(dir, "applets.json"), "utf8"));
  listing[0].version = "0.0.1";
  writeFileSync(join(dir, "applets.json"), JSON.stringify(listing));
  assert.match(checkListing(dir).join("\n"), /differs from what/);
});

test("a replaced icon file is refused", () => {
  const dir = copy();
  const listing = JSON.parse(readFileSync(join(dir, "applets.json"), "utf8"));
  writeFileSync(join(dir, listing[0].icon), "<svg/>");
  assert.match(checkListing(dir).join("\n"), /differs from the repository's icon/);
});

test("the icon is the Lucide glyph in the Applet's colour", () => {
  assert.equal(lucideFile("GalleryVerticalEnd"), "gallery-vertical-end");
  assert.equal(lucideFile("CodeXml"), "code-xml");
  const svg = iconSvg(root, "CodeXml", "#3b82f6");
  assert.match(svg, /stroke="#3b82f6"/);
  assert.match(svg, /<path d="m18 16 4-4-4-4"/);
  assert.throws(() => iconSvg(root, "NoSuchIcon", null), /no vendored Lucide glyph/);
  assert.throws(() => iconSvg(root, "CodeXml", "red;x"), /not a hex colour/);
});
