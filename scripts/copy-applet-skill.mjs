// Copy the public part of RightPlace's Applet authoring skill into skills/rightplace-applets/.
// Source of truth: apps/applet-skill/ in the rightplace-project repository
// (RightPlace docs/proposals/2026-12-17-channel-skills.md, section 6).
//
//   node scripts/copy-applet-skill.mjs [path/to/rightplace-project]
//
// The entry is apps/applet-skill/channel/SKILL.md. Internal-only references (Dev UI testing,
// engine warmup, the WordPress Posts migration map) are left out; a link to a file that is
// not copied becomes plain text, so no link in the skill points nowhere.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(process.argv[2] ?? join(here, "../../rightplace-project"));
const source = join(project, "apps/applet-skill");
const target = join(here, "../skills/rightplace-applets");

const REFERENCES = [
  "agents-and-avatars.md",
  "applet-queries.md",
  "applet-settings-sections.md",
  "applet-state.md",
  "browser-optimization.md",
  "data-types.md",
  "debug-applet-state.md",
  "global-widget.md",
  "hand-context-to-agents.md",
  "left-sidebar.md",
  "open-in-browser.md",
  "people-and-avatars.md",
  "performance-and-lifecycle.md",
  "permissions.md",
  "pictures-small-first.md",
  "secrets.md",
  "tools-and-resources.md",
  "view-lifetime-and-cache.md",
];

/** [from (relative to source), to (relative to target), link rewrites] */
const FILES = [
  ["channel/SKILL.md", "SKILL.md"],
  ...REFERENCES.map((file) => [`references/${file}`, `references/${file}`]),
  ["skills/author-seed-spreadsheet/references/style-guide.md", "references/style-guide.md"],
  ["skills/build-in-app/SKILL.md", "references/build-in-app.md", [["references/", "build-in-app/"], ["../../references/", ""]], true],
  ...readdirSync(join(source, "skills/build-in-app/references")).map((file) => [
    `skills/build-in-app/references/${file}`,
    `references/build-in-app/${file}`,
    [["../../../references/", "../"], ["../../author-seed-spreadsheet/references/", "../"]],
  ]),
];

const stripFrontmatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n+/, "");

if (!existsSync(join(source, "channel/SKILL.md"))) {
  console.error(`No Applet skill at ${source}`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
const written = new Map();
for (const [from, to, rewrites = [], dropFrontmatter = false] of FILES) {
  let text = readFileSync(join(source, from), "utf8");
  if (dropFrontmatter) text = stripFrontmatter(text);
  for (const [before, after] of rewrites) {
    text = text.replace(/\]\(([^)]+)\)/g, (match, link) => (link.startsWith(before) ? `](${after}${link.slice(before.length)})` : match));
  }
  written.set(to, text);
}
// A relative .md link to a file that is not copied becomes its text.
for (const [to, text] of written) {
  const fixed = text.replace(/\[([^\]]+)\]\(([^)#]+\.md)(#[^)]*)?\)/g, (match, label, link) => {
    if (/^[a-z]+:/i.test(link)) return match;
    const resolved = posix.normalize(posix.join(posix.dirname(to), link));
    return written.has(resolved) ? match : label;
  });
  const path = join(target, to);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, fixed);
}
console.log(`Copied ${written.size} files into skills/rightplace-applets/`);
