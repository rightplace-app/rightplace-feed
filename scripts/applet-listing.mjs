// The Channel's Applet list is generated from each Applet's repository (design:
// rightplace-project docs/proposals/2026-12-12-channel-listing-single-source.md).
// Version, name and icon come from the repository; summary, description and
// screenshots are the Channel's own copy in applets.sources.json.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SOURCES = "applets.sources.json";
export const LOCK = "applets.lock.json";
export const LISTING = "applets.json";

/** `CodeXml` -> `code-xml`, the Lucide file name. */
export function lucideFile(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase();
}

const COLOR = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;

/** The icon as the app draws it (`AppletIconView`): the Lucide glyph, stroked in the Applet's colour. */
export function iconSvg(root, icon, color) {
  const file = join(root, "scripts", "lucide", `${lucideFile(icon)}.svg`);
  if (!existsSync(file)) throw new Error(`no vendored Lucide glyph for "${icon}": add scripts/lucide/${lucideFile(icon)}.svg`);
  if (color !== null && !COLOR.test(color)) throw new Error(`colour "${color}" is not a hex colour`);
  const glyph = readFileSync(file, "utf8").match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1]?.trim();
  if (!glyph || /<script|href=|on[a-z]+=/i.test(glyph)) throw new Error(`unusable Lucide glyph ${file}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color ?? "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyph.replace(/\s*\n\s*/g, "")}</svg>\n`;
}

export const sha256 = (text) => createHash("sha256").update(text).digest("hex");
export const slugOf = (id) => id.split("/")[1];

/** One listing entry from its source copy and its locked repository facts. */
export function entry(source, locked) {
  const item = {
    id: locked.id,
    name: locked.name,
    version: locked.version,
    summary: source.summary,
    description: source.description,
    icon: `icons/${slugOf(locked.id)}.svg`,
  };
  if (source.images?.length) item.images = source.images;
  item.repository = source.repository;
  return Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined));
}

/**
 * Offline check for `npm run build`: applets.json is exactly what the sources and the
 * lock produce, and each icon file is the one the lock recorded. Returns the problems.
 */
export function checkListing(root) {
  const read = (name) => JSON.parse(readFileSync(join(root, name), "utf8"));
  if (!existsSync(join(root, SOURCES))) return [];
  const sources = read(SOURCES);
  const lock = read(LOCK);
  const listing = read(LISTING);
  const problems = [];
  const expected = sources.map((source) => {
    const locked = lock.applets.find((row) => row.repository === source.repository);
    if (!locked) {
      problems.push(`${source.repository}: not in ${LOCK}; run npm run sync`);
      return null;
    }
    const iconPath = join(root, "icons", `${slugOf(locked.id)}.svg`);
    if (!existsSync(iconPath) || sha256(readFileSync(iconPath, "utf8")) !== locked.iconSha256) {
      problems.push(`${locked.id}: icons/${slugOf(locked.id)}.svg differs from the repository's icon; run npm run sync`);
    }
    return entry(source, locked);
  }).filter(Boolean);
  if (JSON.stringify(listing) !== JSON.stringify(expected)) {
    problems.push(`${LISTING} differs from what ${SOURCES} and ${LOCK} produce (a hand edit?); run npm run sync`);
  }
  return problems;
}
