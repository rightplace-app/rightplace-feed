// Markdown posts -> static site (_site/) with post pages, an index and feed.xml.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { Marked } from "marked";

export const KINDS = ["update", "tip", "release", "dev-log", "security"];
export const RP_NS = "https://rightplace.app/ns/feed/1";
const SUMMARY_LENGTH = 300;

// XML 1.0 forbids most control characters even when escaped.
const stripControl = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "");
const escapeXml = (s) =>
  stripControl(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cdata = (s) => `<![CDATA[${stripControl(s).replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;

/** Absolute URL for a value that may be relative to the site root. */
function absoluteUrl(value, baseUrl) {
  return new URL(value, `${baseUrl}/`).href;
}

function plainText(html) {
  return html
    // marked already puts newlines between blocks, so inline tags add no space.
    .replace(/<br\s*\/?>|<\/t[dh]>/g, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function renderBody(markdown, baseUrl) {
  const marked = new Marked({
    walkTokens(token) {
      // Post pages live in posts/<slug>/ and feed readers have no base URL,
      // so relative targets are made absolute. In-page anchors are kept.
      if ((token.type === "link" || token.type === "image") && !token.href.startsWith("#")) {
        token.href = absoluteUrl(token.href, baseUrl);
      }
    },
  });
  return marked.parse(markdown);
}

function readPost(postsDir, file, baseUrl) {
  const fail = (message) => {
    throw new Error(`posts/${file}: ${message}`);
  };
  let parsed;
  try {
    // The options object disables gray-matter's content cache.
    parsed = matter(readFileSync(join(postsDir, file), "utf8"), {});
  } catch (error) {
    fail(`invalid frontmatter: ${error.message}`);
  }
  const { data, content } = parsed;
  if (data.draft === true) return null;

  if (typeof data.title !== "string" || !data.title.trim()) fail("missing title");
  if (!data.date) fail("missing date");
  const date = new Date(data.date);
  if (Number.isNaN(date.getTime())) fail(`invalid date "${data.date}"`);
  const kind = data.kind ?? "dev-log";
  if (!KINDS.includes(kind)) fail(`unknown kind "${kind}" (expected ${KINDS.join(", ")})`);

  const images = (data.images ?? []).map((image) => {
    const path = resolve(postsDir, String(image));
    if (!path.startsWith(resolve(postsDir, "assets") + sep) || !existsSync(path) || !statSync(path).isFile()) {
      fail(`image not found under posts/assets: ${image}`);
    }
    return absoluteUrl(String(image).split("/").map(encodeURIComponent).join("/"), baseUrl);
  });

  const links = (data.links ?? []).map((link) => {
    if (!link?.url) fail("every link needs a url");
    return {
      url: absoluteUrl(String(link.url), baseUrl),
      title: link.title ? String(link.title) : undefined,
      description: link.description ? String(link.description) : undefined,
      image: link.image ? absoluteUrl(String(link.image), baseUrl) : undefined,
    };
  });

  const slug = file.slice(0, -".md".length);
  const markdown = content.trim();
  const html = renderBody(markdown, baseUrl);
  const text = plainText(html);
  const summary = data.summary
    ? String(data.summary)
    : text.length > SUMMARY_LENGTH
      ? `${text.slice(0, SUMMARY_LENGTH).trimEnd()}…`
      : text;

  return {
    slug,
    url: `${baseUrl}/posts/${encodeURIComponent(slug)}/`,
    title: data.title.trim(),
    date,
    author: data.author ? String(data.author) : "",
    kind,
    summary,
    markdown,
    html,
    images,
    links,
    applet: data.applet ? String(data.applet) : undefined,
    version: data.version ? String(data.version) : undefined,
  };
}

function feedItem(post) {
  const attr = (name, value) => (value ? ` ${name}="${escapeXml(value)}"` : "");
  return [
    "    <item>",
    `      <title>${escapeXml(post.title)}</title>`,
    `      <link>${escapeXml(post.url)}</link>`,
    `      <guid isPermaLink="true">${escapeXml(post.url)}</guid>`,
    `      <pubDate>${post.date.toUTCString()}</pubDate>`,
    post.author && `      <dc:creator>${escapeXml(post.author)}</dc:creator>`,
    `      <category>${post.kind}</category>`,
    `      <description>${escapeXml(post.summary)}</description>`,
    `      <content:encoded>${cdata(post.html)}</content:encoded>`,
    `      <rp:kind>${post.kind}</rp:kind>`,
    `      <rp:markdown>${cdata(post.markdown)}</rp:markdown>`,
    ...post.images.map((url) => `      <rp:image url="${escapeXml(url)}"/>`),
    ...post.links.map(
      (link) =>
        `      <rp:link${attr("url", link.url)}${attr("title", link.title)}${attr("description", link.description)}${attr("image", link.image)}/>`,
    ),
    post.applet && `      <rp:applet id="${escapeXml(post.applet)}"/>`,
    post.version && `      <rp:version>${escapeXml(post.version)}</rp:version>`,
    "    </item>",
  ]
    .filter(Boolean)
    .join("\n");
}

function feedXml(config, posts, now) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:rp="${RP_NS}">
  <channel>
    <title>${escapeXml(config.title)}</title>
    <link>${escapeXml(config.baseUrl)}/</link>
    <description>${escapeXml(config.description)}</description>
    <lastBuildDate>${now.toUTCString()}</lastBuildDate>
${posts.map(feedItem).join("\n")}
  </channel>
</rss>
`;
}

const STYLE =
  "body{font-family:system-ui,sans-serif;line-height:1.6;max-width:42rem;margin:0 auto;padding:2rem 1rem;color-scheme:light dark}img{max-width:100%;height:auto}pre{overflow:auto}";

const day = (date) => date.toISOString().slice(0, 10);

function page(config, title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(title)}</title>
<link rel="alternate" type="application/rss+xml" title="${escapeXml(config.title)}" href="${escapeXml(config.baseUrl)}/feed.xml">
<style>${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

function postPage(config, post) {
  const images = post.images.map((url) => `<p><img src="${escapeXml(url)}" alt=""></p>`).join("\n");
  const links = post.links.length
    ? `<ul>\n${post.links.map((l) => `<li><a href="${escapeXml(l.url)}">${escapeXml(l.title ?? l.url)}</a></li>`).join("\n")}\n</ul>`
    : "";
  const byline = [day(post.date), post.author].filter(Boolean).map(escapeXml).join(" · ");
  return page(
    config,
    post.title,
    `<p><a href="${escapeXml(config.baseUrl)}/">${escapeXml(config.title)}</a></p>
<article>
<h1>${escapeXml(post.title)}</h1>
<p>${byline}</p>
${post.html}${images}
${links}
</article>`,
  );
}

function indexPage(config, posts) {
  const items = posts
    .map((p) => `<li>${day(p.date)} <a href="${escapeXml(p.url)}">${escapeXml(p.title)}</a></li>`)
    .join("\n");
  return page(config, config.title, `<h1>${escapeXml(config.title)}</h1>\n<ul>\n${items}\n</ul>`);
}

/** Build the site under `root` into `outDir` and return the published posts, newest first. */
export function build({ root, outDir = join(root, "_site"), now = new Date() }) {
  const config = JSON.parse(readFileSync(join(root, "site.config.json"), "utf8"));
  config.baseUrl = config.baseUrl.replace(/\/+$/, "");
  const postsDir = join(root, "posts");
  const posts = readdirSync(postsDir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => readPost(postsDir, file, config.baseUrl))
    .filter(Boolean)
    .sort((a, b) => b.date - a.date || (a.slug < b.slug ? -1 : 1));

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  if (existsSync(join(postsDir, "assets"))) {
    cpSync(join(postsDir, "assets"), join(outDir, "assets"), { recursive: true });
  }
  for (const post of posts) {
    const dir = join(outDir, "posts", post.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), postPage(config, post));
  }
  writeFileSync(join(outDir, "index.html"), indexPage(config, posts));
  writeFileSync(join(outDir, "feed.xml"), feedXml(config, posts.slice(0, config.feedLimit ?? 50), now));
  return posts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const posts = build({ root: fileURLToPath(new URL("..", import.meta.url)) });
    console.log(`Built ${posts.length} post(s) into _site/`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
