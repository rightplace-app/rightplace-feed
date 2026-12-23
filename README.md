# RightPlace Feed

Posts are Markdown files in `posts/`. A push to `main` publishes them to GitHub
Pages as post pages, an index and one RSS 2.0 `feed.xml`.

## Addresses

The Channel's address is `https://rightplace-app.github.io/rightplace-feed/channel.json`,
published from `github.com/rightplace-app/rightplace-feed` (since 2026-12-04).
`baseUrl` in `site.config.json` is that address, and RightPlace Core embeds it
(`RIGHTPLACE_CHANNEL_URL` in `packages/channel`, `BUILTIN_CHANNEL_URL` in
`channel_cache.rs`).

The former address, `https://wiredwp.github.io/rightplace-feed/channel.json`
(`github.com/wiredwp/rightplace-feed`), is still read by earlier RightPlace
builds. GitHub Pages does not redirect, so that repository is kept, never
transferred, renamed, archived or deleted, and serves the same files:

- Both repositories run `.github/workflows/pages.yml`, and both build the
  `main` branch of `rightplace-app/rightplace-feed`. Both sites therefore carry
  the new `baseUrl`, and each writes `source-commit.txt` with the commit it
  built.
- A local clone pushes to both repositories at once:

  ```sh
  git remote set-url origin https://github.com/rightplace-app/rightplace-feed.git
  git remote set-url --add --push origin https://github.com/rightplace-app/rightplace-feed.git
  git remote set-url --add --push origin https://github.com/wiredwp/rightplace-feed.git
  ```

- The former repository also rebuilds hourly and deploys only when
  `source-commit.txt` differs, so a change pushed only to `rightplace-app`
  (for example from the GitHub website) reaches it within an hour.
- GitHub turns off scheduled workflows in a public repository after 60 days
  without a commit. Pushing to both keeps it active. To check that both sites
  agree, compare `source-commit.txt` at the two addresses.

In the GitHub repository settings, Pages deploys from GitHub Actions.

## Channel

The build writes `channel.json`, the one address RightPlace reads: the name and
publisher from `channel` in `site.config.json`, the posts feed, and the Applets
listed in `applets.json` (an array, may be empty).

`channel.thumbnail` (optional) is a file under `icons/` or an http(s) address.
`channel.repository` (optional) is `https://github.com/<owner>/<repo>`; its
GitHub stars are shown as the Channel's followers.

An `applets.json` entry:

```json
[{
  "id": "@author/slug",           "name": "Name",
  "version": "1.2.0",             "summary": "One line, up to 200 characters",
  "description": "Plain text, up to 2000 characters",
  "icon": "icons/slug.png",       "images": ["images/slug-1.png"],
  "repository": "https://github.com/author/slug",
  "package": "packages/slug-1.2.0.zip",
  "homepage": "https://..."
}]
```

`id` and `name` are required, and at least one place to get the Applet from:
`repository` (a git address, https) or `package` (a package file: a file under
`packages/` published with this site, or an https address). `icon` is a file
under `icons/`, `images` (up to 8) are files under `images/`, or http(s)
addresses. `version` is what this Channel lists, like `1.2.0`. `kind: "widget"`
(optional) marks a widget package (`applet.json` `kind: "widget"`): RightPlace
offers it in Settings → Global widgets and never in Add Applet; leave it out for
an Applet. A bad entry fails the build. Listing an Applet only points at where it can be obtained; it
installs, checks and certifies nothing.

## Writing a post

`posts/<slug>.md`; the file name is the slug.

```yaml
---
title: "Required"
date: 2026-12-02            # required; date or full ISO time
author: "Name"
draft: true                 # not built and not in the feed
kind: dev-log               # update | tip | release | dev-log | security (default dev-log)
category: "Changelog"       # optional, 1 to 40 characters
tags: ["sync", "docs"]      # up to 10, 1 to 30 characters each
summary: "..."              # default: first 300 characters of the text
link: "https://..."         # what opens when a reader clicks the post; default: its page here
images: ["assets/<slug>/a.png"]   # files under posts/assets/
links:
  - url: "https://youtu.be/..."
    title: "..."
    description: "..."
    image: "..."
applet: "@rightplace/docs"
version: "0.15.0"
---
```

The build fails, naming the file, on a missing `title` or `date`, an unknown
`kind`, or an image that does not exist.

## Commands

```sh
npm ci
node --test
node scripts/build.mjs   # writes _site/
```

RightPlace-only fields use the namespace `https://rightplace.app/ns/feed/1`
(`rp:`). The feed carries data only; other RSS readers ignore these elements.

## Updating the Applet list

`applets.json`, `applets.lock.json` and `icons/<slug>.svg` are generated: never edit them by hand.
Edit `applets.sources.json` (which repositories, in order, and the Channel's own summary, description
and screenshots), then run `npm run sync` (needs `gh` signed in). It reads each repository's
`applet.json` and `release/index.json` and takes the version, name and icon from there. `npm run build`
refuses a listing that differs from what the sources and the lock produce.

## Credits

The Applet icons under `icons/` (generated by `npm run sync`) are drawn from vendored [Lucide](https://lucide.dev) icons (ISC License, Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT); all other copyright (c) for Lucide are held by Lucide Contributors 2022).

## Skills

`skills/<name>/` folders are skills the Channel carries (`SKILL.md` folders AI agents
read); `skills.json` adds titles and summaries, or skills kept in a GitHub repository. The
build copies each folder to `_site/skills/<name>/` and lists its files with their SHA-256
in the `skills` section of `channel.json`. RightPlace installs them from Settings →
Applets & Channels → Skills.

`skills/rightplace-applets/` is generated: run
`node scripts/copy-applet-skill.mjs ../rightplace-project` after changing
`apps/applet-skill/` there, then sign it, build and commit. Do not edit the copy by hand.

Every folder here needs `signature.json`, its author's signature: `rprp skill sign
skills/<name>` writes it with this computer's developer key, again after every change. The
build stops at a skill that is not signed or was changed afterwards, because RightPlace does
not install one.

## Themes

`themes/<id>.json` is a RightPlace theme as the app exports it (Settings → Theme → Export →
Save as file). The build puts each one whole into the `themes` section of `channel.json`, and
RightPlace shows them in Settings → Theme under this Channel's name. The file name is the id
(lower-case letters, digits, hyphens): keep it when the theme changes. Up to 100 themes.
