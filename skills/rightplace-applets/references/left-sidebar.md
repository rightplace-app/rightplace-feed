# A left sidebar goes into RightPlace's left sidebar

If your Applet needs a left sidebar (a list of channels, folders, feeds, records, or a
search over them), **the first thing to do is put it into RightPlace's own left sidebar**
with `ctx.sdk.workspaces.setSidebar`. Do not start by building a left column inside your
page. While your tab is focused, RightPlace shows your menu where the project list is, and
draws it with its own rows, search and menus, so it looks and behaves like the rest of
the app.

Your page keeps the content: the conversation, the editor, the table, the details.

## What you send

A data model, never React elements or a frame. Build it from the state your page already
has and send it again whenever that state changes.

```ts
// page/lib/notes-host-sidebar.ts: a pure builder, one per Applet
import type { SidebarModel } from "@rightplace/applet-sdk/v2";

export function buildNotesSidebarModel(input: { title: string; folders: Folder[]; openId: string | null }): SidebarModel {
  return {
    title: input.title,
    toolbar: { items: [{ type: "button", id: "newFolder", icon: "Plus", label: "New folder" }] },
    body: [
      { type: "section", id: "folders", label: "Folders", collapsible: true, collapsed: false,
        content: { type: "list", id: "folder-list", multiSelect: false,
          selected: input.openId ? [input.openId] : [],
          items: input.folders.map((f) => ({ id: f.id, label: f.name, icon: "Folder",
            ...(f.unread > 0 ? { trailing: String(f.unread) } : {}) })) } },
    ],
  };
}
```

```tsx
// in the component that owns that state
import { useSidebarHost } from "@rightplace/applet-sdk/v2";

const model = useMemo(() => (data ? buildNotesSidebarModel({ title, folders, openId }) : null), [data, title, folders, openId]);
const { hostSidebar } = useSidebarHost({
  ctx,
  model,
  onAction: (action, host) => {
    if (action.type === "select") openFolder(action.id);
    else if (action.type === "toolbar" && action.id === "newFolder") showNewFolder();
    else if (action.type === "contextMenu" && action.id)
      host.presentMenu(action.token, [{ label: "Rename", onAction: () => rename(action.id!) }]);
  },
});

return (
  <div className="comp-notes">
    {!hostSidebar && <FolderRail … />}   {/* only where RightPlace cannot show it */}
    <Content … />
  </div>
);
```

- `useSidebarHost` sends the model (debounced), removes it when the page goes away, and
  passes on what the person did. `hostSidebar` is `true` once RightPlace shows your menu.
- **Search:** a search button stands above your menu and opens the field; do not add one of your
  own. With no `toolbar.search`, RightPlace searches the rows you sent by itself. Give
  your own `toolbar.search` (`query`, `results`) only when there is more to find than the
  rows show, such as the text of messages or records; you then get a `search` action.
- **A number on a row** (unread, count) is `trailing`. Keep a row to one line: no
  `description` on a row people scan by name.
- **Actions** use the handlers your page already has. Do not write a second version of
  "open", "rename" or "delete" for the sidebar.
- **Coming back to a tab:** put what the menu needs in `carry` and read it with
  `ctx.sdk.workspaces.takeSeed()`, so the menu is whole at once.

## While it loads

Until the first read has ended, send skeleton rows, not rows without their numbers: a "0" that becomes 1,073 a second later
looks like a mistake.

- **A section:** `loading: true` with empty `content.items` draws four skeleton rows under its heading (`sidebarFeatures`
  `"sectionLoading"`).
- **A list without a heading:** `{ type: "list", id: "views", items: [], loadingRows: 8 }` draws that many, at most 20
  (`"listLoading"`, from Core UI 0.110.0). Send as many as there will be rows, so nothing below moves.

```ts
const features = ctx.sdk.workspaces?.capabilities?.sidebarFeatures;
const skeleton = !loaded && features?.includes("listLoading") === true;   // an older RightPlace gets the rows at once
const views = skeleton ? { type: "list", id: "views", items: [], loadingRows: rows.length } : { type: "list", id: "views", items: rows };
```

A read that failed ends the wait too, and so should a few seconds: the rows are also the way around your Applet.

## The in-page column is only a fallback

`setSidebar` is not shown in a modal, an embedded mount, a page opened in a web browser or
an older RightPlace (`hostSidebar` stays `false`). Keep a plain in-page column for those,
rendered only when `hostSidebar` is `false`. Never show both.

RightPlace answers a moment after the first model is sent, and `hostSidebar` is `false` until then. Wait about a
second before you show the fallback, or the column flashes each time the page opens. Show it at once when
`ctx.sdk.workspaces?.setSidebar` is absent.

## Check

Open the Applet in RightPlace: the left sidebar shows your menu under your Applet's name,
the page has no left column of its own, a click on a row opens it, and the search
finds what you expect. Then change the data through one of your methods and see the rows
follow.

The full model (trees, sections, fields, menus, drag and drop, limits) is in the SDK
reference under `sdk.workspaces.setSidebar`; the types are in `.rightplace/sdk/`.
