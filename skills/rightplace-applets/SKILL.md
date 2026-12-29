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

A **Global widget** is the same thing with `"kind": "widget"`: it sits in the right panel on every tab. An Applet that has its own page can bring a widget of its own too, with one entry in `applet.json`: read [Global widget](references/global-widget.md).

## Start

1. In RightPlace: **Settings → Applets → Add → Create Applet** (or **Settings → Global widgets → Add → Create Global Widget**). Pick a parent folder and a name. RightPlace makes the folder and opens the Applet in its Workshop.
2. Work in that folder with your agent. Each save builds the Applet and updates the open page. A failed build keeps the last working one and reports file, line and a hint.
3. From a terminal, `rprp app status`, `rprp app logs` and `rprp app doctor` show health, recent build lines and why something would not build. `rprp app add <package>` adds an npm package to the page.

Already have the folder in git? `rprp app link --dir <folder>` makes it the source of the installed Applet.

## Change an installed Applet

A person presses **Edit this Applet** in RightPlace, says what should change, and you get an rpid. RightPlace has put the Applet's code in a folder, the person has allowed it, and Dev mode runs from it.

1. `rprp context <rpid>` gives the wish, the folder and the commands for it. Read `applet.json` and `page/index.tsx` there before you change anything.
2. Save your change: it builds by itself and the person's open tab shows it. `rprp app status --dir <folder>` says whether it runs, `rprp app logs --dir <folder>` why not. While it does not build, the person keeps the version before.
3. Data stays shared with the released version, and the person can go back to that one at any time. Keep what is stored readable for both: add a field, do not rename or remove one.
4. Ask for no permission in `applet.json` that the change does not need; a new one is asked of the person.
5. When it runs, say in a sentence or two what is different and where to look. The person may not program.
6. Commit, push, fork or release only when the person asks for it. In somebody else's repository the folder is on a branch of its own (`my-changes`).

Read [build-in-app](references/build-in-app.md) for the folder layout, the save-build loop, page rules, backend methods and diagnostics.

## The rules that break builds most

- `page/index.tsx` exports `mount(container, ctx)`. Use `ctx.sdk.*` from the page; read `.rightplace/sdk/` for the types before guessing an API.
- Use components from `@rightplace/ui`. No native `<select>`, no hard-coded text sizes, no hover transitions, no monospace font, text opacity at least 0.7.
- Dialog and form buttons (required): Cancel on the left and never filled, the action last on the right and the only filled button (`destructive` when it deletes). Ask with `useConfirm`, never `window.confirm`. See [Dialogs and their buttons](references/style-guide.md#dialogs-and-their-buttons).
- Every `<input>` and `<textarea>` gets `autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}`.
- **A left sidebar goes into RightPlace's own left sidebar.** If the Applet needs a left sidebar (channels, folders, a list, a search over them), the first thing to do is send it with `ctx.sdk.workspaces.setSidebar` (`useSidebarHost`). Do not build a left column inside the page; keep one only as the fallback where RightPlace cannot show it. Read [Left sidebar](references/left-sidebar.md) before you lay out the page.
- Tag each list row or card with `data-rp-id`, `data-rp-type` and `data-rp-label`.
- A person is shown with their RightPlace profile picture, wherever the page shows one: yours for you, theirs for somebody you invited. Keep the account id with every record that names a person. See [People and their pictures](references/people-and-avatars.md).
- A picture shows as a small one that travels in the row, on every computer at once; the original is read or fetched only when somebody enlarges it. See [Pictures: small first](references/pictures-small-first.md).
- An agent is shown with the nickname and picture its person gave it, else the title of its conversation, never only as "Claude Code". Keep its connection id with every record it writes. See [Agents: their names and pictures](references/agents-and-avatars.md).
- Beside an agent stands the computer it runs on, when that is not this one: a cloud and its name for the person's own, their picture and "Helen's computer" for somebody else's. See [On which computer it runs](references/agents-and-avatars.md#on-which-computer-it-runs).
- Never edit `.rightplace/sdk/` or `dist/`, never reach outside the folder, never approve a folder or enter a password for the user.

## Pick the right reference

| You need | Read |
| --- | --- |
| A screen that looks like the rest of RightPlace | [Style guide](references/style-guide.md) |
| Permissions the Applet asks for: required or optional | [Permissions: required and optional](references/permissions.md) |
| Anything with an author, a sender, an assignee or members | [People and their pictures](references/people-and-avatars.md) |
| Anything an agent writes, sends or is assigned to | [Agents: their names and pictures](references/agents-and-avatars.md) |
| Pictures or image files, anywhere on the page | [Pictures: small first](references/pictures-small-first.md), before you store or show one |
| A password, token or API key | [Storing secrets](references/secrets.md), before writing code |
| Items a person drags to another Applet, or a data type of your own | [Data types](references/data-types.md) |
| Scroll, tab, filter or selection that survives reopening | [Applet State](references/applet-state.md) |
| A list that updates after an agent or method writes data | [Refreshed queries](references/applet-queries.md) |
| A left sidebar: a list, a tree or a search beside the content | [Left sidebar](references/left-sidebar.md), before laying out the page |
| A widget in the right panel, alone or as a part of your Applet | [Global widget](references/global-widget.md), before writing it |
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
