import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readSkills, signingMessage } from "./skills.mjs";

/** `signature.json` of a skill with these files (path to text). */
function signature(name, files) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const listed = Object.entries(files).map(([path, text]) => ({ path, sha256: createHash("sha256").update(text).digest("hex") }));
  return JSON.stringify({
    schema: 1,
    publicKey: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64"),
    signature: sign(null, signingMessage(name, listed), privateKey).toString("base64"),
  });
}

function channel(files, list) {
  const root = mkdtempSync(join(tmpdir(), "skills-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  if (list) writeFileSync(join(root, "skills.json"), JSON.stringify(list));
  return root;
}

test("lists an included skill with file hashes and a git pointer", () => {
  const body = "---\nname: acme-notes\ndescription: Notes.\n---\nBody";
  const root = channel(
    { "skills/acme-notes/SKILL.md": body, "skills/acme-notes/refs/a.md": "A",
      "skills/acme-notes/signature.json": signature("acme-notes", { "SKILL.md": body, "refs/a.md": "A" }) },
    [{ name: "acme-notes", title: "Notes" }, { name: "acme-review", repository: "https://github.com/acme/skills", path: "review", ref: "main" }],
  );
  const { items, folders } = readSkills(root);
  assert.deepEqual(folders, ["acme-notes"]);
  assert.equal(items[0].title, "Notes");
  assert.equal(items[0].summary, "Notes.");
  assert.deepEqual(items[0].files.map((f) => f.path), ["SKILL.md", "refs/a.md", "signature.json"]);
  assert.match(items[0].files[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(items[1], { name: "acme-review", repository: "https://github.com/acme/skills", path: "review", ref: "main" });
});

test("refuses what RightPlace would drop", () => {
  assert.throws(() => readSkills(channel({ "skills/acme/README.md": "x" })), /no SKILL.md/);
  assert.throws(() => readSkills(channel({ "skills/acme/SKILL.md": "---\nname: other\n---\n" })), /name must be "acme"/);
  assert.throws(() => readSkills(channel({ "skills/acme/SKILL.md": "---\nname: acme\n---\n", "skills/acme/.env": "x" })), /hidden file/);
  assert.throws(() => readSkills(channel({}, [{ name: "x", repository: "http://github.com/a/b" }])), /repository/);
  assert.throws(() => readSkills(channel({}, [{ name: "missing" }])), /no skills\/<name>/);
  assert.deepEqual(readSkills(channel({})).items, []);
});

test("refuses an included skill that is not signed or changed after signing", () => {
  const body = "---\nname: acme\n---\nBody";
  const files = { "skills/acme/SKILL.md": body };
  assert.throws(() => readSkills(channel(files)), /not signed/);
  const signed = { ...files, "skills/acme/signature.json": signature("acme", { "SKILL.md": body }) };
  assert.equal(readSkills(channel(signed)).items.length, 1);
  assert.throws(() => readSkills(channel({ ...signed, "skills/acme/SKILL.md": `${body}!` })), /does not match/);
  assert.throws(() => readSkills(channel({ ...signed, "skills/acme/new.md": "x" })), /does not match/);
});
