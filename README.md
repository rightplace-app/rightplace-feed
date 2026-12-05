# RightPlace Feed

Posts are Markdown files in `posts/`. A push to `main` publishes them to GitHub
Pages as post pages, an index and one RSS 2.0 `feed.xml`.

## Before the first publish

- `baseUrl` in `site.config.json` is a **placeholder**. Set the real public
  address, and set the same address (plus `/feed.xml`) in `DEV_FEED_URL` of
  `@rightplace/dev-feed`.
- In the GitHub repository, set Pages to deploy from GitHub Actions.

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
addresses. `version` is what this Channel lists, like `1.2.0`. A bad entry
fails the build. Listing an Applet only points at where it can be obtained; it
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
