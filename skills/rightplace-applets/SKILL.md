---
name: rightplace-applets
description: "Build your own tools on RightPlace: Applets (a React page plus optional Rust methods) and Global widgets. Use when someone asks to make, change, fix or share a RightPlace Applet or widget, or works in a folder with an applet.json and a page/ folder."
---

# Build tools on RightPlace

RightPlace runs small apps called **Applets**. An Applet is a folder:

```text
my-tool/
  applet.json        name, id (@you/my-tool), methods, permissions
  page/index.tsx     the screen: exports mount(container, ctx)
  backend/           optional Rust methods for agents, schedules and other Applets
```

A **Global widget** is the same thing with `"kind": "widget"`: it sits in the right panel on every tab.

## Start

1. In RightPlace: **Settings → Applets → Add → Create Applet** (or **Settings → Global widgets → Add → Create Global Widget**). Pick a parent folder and a name. RightPlace makes the folder and opens the Applet in its Workshop.
2. Work in that folder with your agent. Each save builds the Applet and updates the open page. A failed build keeps the last working one and reports file, line and a hint.
3. From a terminal, `rprp app status`, `rprp app logs` and `rprp app doctor` show health, recent build lines and why something would not build. `rprp app add <package>` adds an npm package to the page.

Already have the folder in git? `rprp app link --dir <folder>` makes it the source of the installed Applet.

Read [build-in-app](references/build-in-app.md) for the folder layout, the save-build loop, page rules, backend methods and diagnostics.

## The rules that break builds most

- `page/index.tsx` exports `mount(container, ctx)`. Use `ctx.sdk.*` from the page; read `.rightplace/sdk/` for the types before guessing an API.
- Use components from `@rightplace/ui`. No native `<select>`, no hard-coded text sizes, no hover transitions, no monospace font, text opacity at least 0.7.
- Dialog and form buttons (required): Cancel on the left and never filled, the action last on the right and the only filled button (`destructive` when it deletes). Ask with `useConfirm`, never `window.confirm`. See [Dialogs and their buttons](references/style-guide.md#dialogs-and-their-buttons).
- Every `<input>` and `<textarea>` gets `autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}`.
- Tag each list row or card with `data-rp-id`, `data-rp-type` and `data-rp-label`.
- Never edit `.rightplace/sdk/` or `dist/`, never reach outside the folder, never approve a folder or enter a password for the user.

## Pick the right reference

| You need | Read |
| --- | --- |
| A screen that looks like the rest of RightPlace | [Style guide](references/style-guide.md) |
| A password, token or API key | [Storing secrets](references/secrets.md), before writing code |
| Scroll, tab, filter or selection that survives reopening | [Applet State](references/applet-state.md) |
| A list that updates after an agent or method writes data | [Refreshed queries](references/applet-queries.md) |
| A page in the Applet Settings sidebar | [Applet Settings sections](references/applet-settings-sections.md) |
| An Applet that opens as a tool, for a Resource, or both | [Tools and Resources](references/tools-and-resources.md) |
| The same Applet in an ordinary web browser | [Open in browser](references/open-in-browser.md), [Browser optimization](references/browser-optimization.md) |
| Slow switching, reloads, caches | [Performance and lifecycle](references/performance-and-lifecycle.md), [View lifetime and cache](references/view-lifetime-and-cache.md) |
| State that seems saved but does not come back | [Debugging Applet State](references/debug-applet-state.md) |

## Methods for agents

A method in `backend/methods/<verb>.rs` with a matching entry in `applet.json` `methods[]` is callable as `@you/my-tool.<verb>`. List it in `tools[]` to offer it to AI agents, and give its `methods[]` entry a one-sentence `description` (up to 256 characters) of what someone can do with it.

## Share it

- Push the folder to a git repository. Others add it with **Add → From Git…**.
- A **Channel** is a small website (`channel.json` plus a feed) that lists your Applets and skills; people add it under **Settings → Channels** and see your updates. RightPlace shows other people's Applets with the line "Not made or checked by RightPlace"; do not describe your own work as checked, verified or approved by RightPlace.

Keep this skill current from **Settings → Applets & Channels → Skills**.
