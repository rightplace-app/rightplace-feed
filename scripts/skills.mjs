// Skills a Channel carries (RightPlace docs/proposals/2026-12-17-channel-skills.md).
//
// - `skills/<folder>/` holds an included skill: a SKILL.md folder agents read. The build
//   copies it to `_site/skills/<folder>/` and lists every file with its SHA-256.
// - `skills.json` (optional array) adds skills kept in a GitHub repository
//   (`repository`, optional `path` and `ref`) and gives an included skill a `title`,
//   `summary`, `description` or `version` by `name`.
// - An included skill needs `signature.json`, its author's signature over its name and its other
//   files (`rprp skill sign skills/<folder>`); RightPlace installs no skill without one.
// The rules are the ones RightPlace reads the `skills` section by; a break fails the build.
import { createHash, createPublicKey, verify } from "node:crypto";
import { cpSync, existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";

export const MAX_SKILLS = 50;
export const MAX_FILES = 200;
export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_SKILL_BYTES = 8 * 1024 * 1024;
const SIGNATURE = "signature.json";
const MAX_TEXT = 200;
const MAX_DESCRIPTION = 2000;
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const REPOSITORY = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(?:\.git)?\/?$/;
const SEGMENT = /^[A-Za-z0-9._-]+$/;

const clip = (value, max) => (typeof value === "string" && value.trim() ? [...value.trim()].slice(0, max).join("") : undefined);

/** Every file under `dir`, as `/`-separated paths. Links and hidden names fail. */
function filesOf(dir, fail, prefix = "") {
  const out = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.name.startsWith(".")) fail(`hidden file ${path}`);
    if (!SEGMENT.test(entry.name)) fail(`file name RightPlace does not copy: ${path}`);
    const stat = lstatSync(join(dir, path));
    if (stat.isSymbolicLink()) fail(`link at ${path}`);
    if (stat.isDirectory()) out.push(...filesOf(dir, fail, path));
    else if (stat.isFile()) out.push(path);
    else fail(`not a regular file: ${path}`);
  }
  return out;
}

const field = (text) => {
  const bytes = Buffer.from(text);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  return Buffer.concat([Buffer.from([1]), length, bytes]);
};

/** The bytes `rprp skill sign` signs (RightPlace `rp-applet-trust/src/skill.rs`). */
export function signingMessage(name, files) {
  const hash = createHash("sha256");
  for (const file of files.filter((f) => f.path !== SIGNATURE).sort((a, b) => (a.path < b.path ? -1 : 1))) {
    hash.update(`${file.path}\0${file.sha256}\n`);
  }
  return Buffer.concat([Buffer.from("rightplace-skill-v1\0"), field(name), field(`sha256:${hash.digest("hex")}`)]);
}

function checkSignature(dir, name, files, fail) {
  const again = `run: rprp skill sign skills/${name}`;
  if (!files.some((f) => f.path === SIGNATURE)) fail(`not signed; ${again}`);
  let valid = false;
  try {
    const { schema, publicKey, signature } = JSON.parse(readFileSync(join(dir, SIGNATURE), "utf8"));
    const key = createPublicKey({
      key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(publicKey, "base64")]),
      format: "der",
      type: "spki",
    });
    valid = schema === 1 && verify(null, signingMessage(name, files), key, Buffer.from(signature, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) fail(`the signature does not match its files; ${again}`);
}

function included(root, folder) {
  const dir = join(root, "skills", folder);
  const fail = (message) => {
    throw new Error(`skills/${folder}: ${message}`);
  };
  if (!NAME.test(folder)) fail("folder name must be lower-case letters, digits and hyphens");
  if (!existsSync(join(dir, "SKILL.md"))) fail("no SKILL.md");
  const { data } = matter(readFileSync(join(dir, "SKILL.md"), "utf8"));
  if (data.name !== folder) fail(`SKILL.md name must be "${folder}"`);
  const paths = filesOf(dir, fail).sort();
  if (paths.length > MAX_FILES) fail(`more than ${MAX_FILES} files`);
  let total = 0;
  const files = paths.map((path) => {
    const bytes = readFileSync(join(dir, path));
    if (bytes.length > MAX_FILE_BYTES) fail(`${path} is larger than ${MAX_FILE_BYTES} bytes`);
    total += bytes.length;
    return { path, sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length };
  });
  if (total > MAX_SKILL_BYTES) fail(`larger than ${MAX_SKILL_BYTES} bytes`);
  checkSignature(dir, folder, files, fail);
  return {
    name: folder,
    summary: clip(data.description, MAX_TEXT),
    path: `skills/${folder}`,
    files,
  };
}

function pointer(item, index) {
  const fail = (message) => {
    throw new Error(`skills.json: item ${index + 1}${item?.name ? ` (${item.name})` : ""}: ${message}`);
  };
  if (!REPOSITORY.test(item.repository)) fail("repository must be https://github.com/<owner>/<repo>");
  if (item.path !== undefined && (typeof item.path !== "string" || item.path.split("/").some((s) => !SEGMENT.test(s) || s === "." || s === ".."))) {
    fail("path must be a folder of the repository");
  }
  if (item.ref !== undefined && (typeof item.ref !== "string" || !item.ref.trim() || item.ref.includes("..") || item.ref.startsWith("."))) {
    fail("ref must be a branch or tag");
  }
  return { name: item.name, repository: item.repository.replace(/\/+$/, ""), path: item.path, ref: item.ref };
}

/** The `skills` items, and the included folders to copy. */
export function readSkills(root) {
  const folders = existsSync(join(root, "skills"))
    ? readdirSync(join(root, "skills"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : [];
  const items = folders.map((folder) => included(root, folder));
  const listPath = join(root, "skills.json");
  const extra = existsSync(listPath) ? JSON.parse(readFileSync(listPath, "utf8")) : [];
  if (!Array.isArray(extra)) throw new Error("skills.json: expected an array");
  extra.forEach((item, index) => {
    const fail = (message) => {
      throw new Error(`skills.json: item ${index + 1}${item?.name ? ` (${item.name})` : ""}: ${message}`);
    };
    if (!NAME.test(item?.name ?? "")) fail("name must be lower-case letters, digits and hyphens");
    if (item.version !== undefined && !VERSION.test(item.version)) fail("version must be like 1.2.0");
    const existing = items.find((i) => i.name === item.name);
    let target = existing;
    if (item.repository !== undefined) {
      if (existing) fail("an included skill of that name exists");
      target = pointer(item, index);
      items.push(target);
    } else if (!existing) {
      fail("no skills/<name>/ folder and no repository");
    }
    for (const [key, max] of [["title", MAX_TEXT], ["summary", MAX_TEXT], ["description", MAX_DESCRIPTION]]) {
      if (item[key] !== undefined) target[key] = clip(item[key], max);
    }
    if (item.version) target.version = item.version;
  });
  if (items.length > MAX_SKILLS) throw new Error(`at most ${MAX_SKILLS} skills`);
  // Field order as RightPlace documents it.
  const ordered = items.map(({ name, title, summary, description, version, repository, path, ref, files }) =>
    Object.fromEntries(Object.entries({ name, title, summary, description, version, repository, path, ref, files }).filter(([, v]) => v !== undefined)),
  );
  return { items: ordered, folders };
}

/** Copy the included skill folders into the site. */
export function copySkills(root, outDir, folders) {
  for (const folder of folders) cpSync(join(root, "skills", folder), join(outDir, "skills", folder), { recursive: true });
}
