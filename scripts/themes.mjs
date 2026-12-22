// RightPlace themes a Channel carries (RightPlace docs/proposals/2026-12-02-dev-feed.md section 13).
//
// `themes/<id>.json` is a theme as RightPlace exports it (Settings → Theme → Export →
// Save as file). The build puts each one whole into the `themes` section of channel.json.
// The rules are the ones RightPlace reads the section by; a break fails the build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const MAX_THEMES = 100;
const MAX_NAME = 64;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const COLOR = /^oklch\(\s*[\d.]+%?\s+[\d.]+%?\s+[\d.]+(?:\s*\/\s*[\d.]+%?)?\s*\)$|^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const METRIC = /^\d{1,4}(\.\d{1,3})?(px|ms)$/;

function readTheme(dir, file) {
  const fail = (message) => {
    throw new Error(`themes/${file}: ${message}`);
  };
  const id = file.slice(0, -".json".length);
  if (!ID.test(id)) fail("file name must be lower-case letters, digits and hyphens");
  let theme;
  try {
    theme = JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (error) {
    fail(`invalid JSON: ${error.message}`);
  }
  if (theme?.theme !== "rightplace" || theme.version !== 1) fail('needs "theme": "rightplace" and "version": 1');
  const name = typeof theme.name === "string" ? theme.name.trim() : "";
  if (!name || [...name].length > MAX_NAME) fail(`name must be 1 to ${MAX_NAME} characters`);
  if (theme.mode !== "light" && theme.mode !== "dark") fail('mode must be "light" or "dark"');
  const colors = Object.entries(theme.colors ?? {});
  if (!colors.length) fail("no colors");
  for (const [key, value] of colors) {
    if (!/^--[a-z0-9-]+$/.test(key)) fail(`not a color name: ${key}`);
    if (typeof value !== "string" || !(COLOR.test(value.trim()) || METRIC.test(value.trim()))) {
      fail(`${key} must be oklch(L C H), oklch(L C H / A) or a hex color`);
    }
  }
  return { theme: "rightplace", version: 1, id, name, mode: theme.mode, colors: theme.colors };
}

/** The `themes` items, by file name. */
export function readThemes(root) {
  const dir = join(root, "themes");
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir).filter((file) => file.endsWith(".json")).sort();
  if (files.length > MAX_THEMES) throw new Error(`themes/: at most ${MAX_THEMES} themes`);
  return files.map((file) => readTheme(dir, file));
}
