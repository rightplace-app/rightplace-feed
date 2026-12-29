# A widget in RightPlace's right panel

A **global widget** stands in the right panel beside every tab, whatever the person has open. There are two ways to make one:

| You have | Make |
| --- | --- |
| Only the widget (a clock, a scratch pad) | A widget package: `"kind": "widget"`, made with **Settings → Global widgets → Add → Create Global Widget** |
| An Applet with its own page, and a small view of the same data | A `widgetPanels` entry in that Applet's `applet.json`, as below |

The second one needs no change to RightPlace and no second package: the widget is your page, mounted again for the panel. It can
use your Applet's own components, methods and permissions. RightPlace's Task Applet does this
([github.com/rightplace-app/taskrp](https://github.com/rightplace-app/taskrp), `page/widget/`): messages, groups and decisions
of a board in a column.

**Before you build it**, show the person a mockup of the narrow view and what it holds. A widget is on their screen all day.

## 1. Declare it

```json
"widgetPanels": [
  { "id": "notes-widget", "label": "Notes", "iconName": "NotebookText", "global": true, "order": 45 }
]
```

- `iconName` is a Lucide icon name, or `"WindowPin"` (RightPlace's own: a browser window with a map pin, for something pinned to
  a web page; an older RightPlace draws a box); `order` places it among the widgets (default 50).
- It is on, and pinned in the right panel, from the first time the Applet brings it (an older RightPlace leaves it off). The person
  turns it off in **Settings → Global widgets**, and it stays off with later versions.
- Without `global`, a panel shows beside your own Resources only: `"matchType": "acme.notes.board"` (one of your own types).
  Then it gets their `resourceId`, and sections 3 and 4 do not concern you.

## 2. Draw it

RightPlace calls your `mount(container, ctx)` once more, with `ctx.tabPath === "panel/<id>"`.

```tsx
const WIDGET_PATH = "panel/notes-widget";
const PICTURE_PATH = "picture";

function View({ ctx }: { ctx: AppletCtx }) {
  const path = (ctx as { tabPath?: string }).tabPath?.split("?")[0];
  if (path === WIDGET_PATH) return <NotesWidget ctx={ctx} />;
  if (path === PICTURE_PATH) return <PictureWindow ctx={ctx} />;   // section 6
  return <Page ctx={ctx} />;
}
```

**Use the components your page has.** The list, the detail and the editor of the page keep their activity, editing, menus and
reactions; a second set made for the widget lacks half of it and falls behind. When one does not fit the column, give it a
narrow layout (`@container`) rather than a copy.

The panel is **180 to 450 px** wide and the person drags it. What works there: a list, and a press that opens the detail *over*
it with a way back, as on a phone. Tabs with `SegmentedToggle`, headers `var(--toolbar-height)` high, long names cut with an
ellipsis.

## 3. It has no Resource: let the person pick one

A global widget belongs to no Resource, so `ctx.resourceId` and `ctx.projectId` are empty. List your Resources (scope
`resources:read`), keep the choice in Applet State, and give your components a `ctx` that is bound to it. They then work
unchanged:

```ts
/** The page's ctx as the page of that Resource would have it. */
export function boundCtx(ctx: AppletCtx, resourceId: string, projectId?: string): AppletCtx {
  const own = (value: unknown): PropertyDescriptor => ({ value, enumerable: true });
  const source = ctx.methods as unknown as Record<string, ((params: unknown) => Promise<unknown>) | undefined>;
  const known = new Map<string, (params: unknown) => Promise<unknown>>();
  const methods = new Proxy({}, {
    get(_target, name) {
      const method = typeof name === "string" ? source[name] : undefined;
      if (typeof name !== "string" || typeof method !== "function") return undefined;
      if (!known.has(name)) known.set(name, (params) => method({ resourceId, ...(params as object | undefined) }));
      return known.get(name);
    },
  });
  return Object.create(ctx, { resourceId: own(resourceId), projectId: own(projectId), methods: own(methods) }) as AppletCtx;
}
```

```tsx
const [boards, setBoards] = useState<{ id: string; name: string; projectId?: string }[] | null>(null);
useEffect(() => { void ctx.sdk.resources!.listByType("acme.notes.board").then(setBoards, setError); }, [ctx]);
const bound = useMemo(() => (chosen ? boundCtx(ctx, chosen.id, chosen.projectId) : null), [ctx, chosen?.id]);
return bound && <NotesBoard key={chosen.id} ctx={bound} />;   // the key: nothing of the last board stays
```

- Read the stored choice and the list together, or the picker flashes before the chosen one.
- With one Resource take it without asking. With many, group them by project (`ctx.sdk.projects.list()`, scope `projects:read`).
- To follow what the person has open instead, read `ctx.sdk.focus` (scope `focus:read`).
- What RightPlace offers only to the page of a Resource is refused here, and a click then does nothing: try every button and link of a
  reused component in the widget. `ctx.sdk.people` is one of these. The window about somebody works when you say where the name is from:
  `ctx.sdk.participants?.open({ connectionId, resourceId })` (from Core UI 0.112.0).
- The same for files, or attaching and showing them fails: `ctx.sdk.localFiles.copyInto(paths, folder, { resourceId })` and
  `ctx.sdk.fileUrls.base({ resourceId })` (from Core UI 0.112.0). Put both into the bound `ctx`, and reused components need no change:

```ts
const files = ctx.sdk.localFiles, urls = ctx.sdk.fileUrls;
const sdk = Object.create(ctx.sdk, {
  ...(files && { localFiles: own({ ...files, copyInto: (paths: string[], folder: string) => files.copyInto(paths, folder, { resourceId }) }) }),
  ...(urls && { fileUrls: own({ base: () => urls.base({ resourceId }) }) }),
});
// … and `sdk: own(sdk)` beside `methods` in boundCtx
```

## 4. Keep it current

`ctx.sdk.dataChanges` and `useAppletQuery` follow the Resource RightPlace mounted the page for. A global widget has none, so
**they do not tell it about writes to a Resource it picked.** Do this instead:

1. Your write methods emit an event of your own, for example `@acme/notes.updated` with `{ resourceId }` (scope `events:emit`,
   listed in `events.publishes`). Subscribe in the widget with `ctx.events.on("@acme/notes.updated", …)` and read again when the
   id is yours. It is heard in every window.
2. What sync brings from another computer arrives within about a second (RightPlace's relay tells this computer at once), but
   RightPlace tells it to the page of that Resource only: `ctx.sdk.resourceSync.onChanged` **says nothing in a widget that picked
   its Resource**. Where your page of the same Resource is open beside the widget, let the page pass it on, and the widget is as
   quick as the page:

   ```ts
   // in the page: await its unsubscribe on unmount
   ctx.sdk.resourceSync?.onChanged?.(() => ctx.views?.post("arrived", { resourceId: ctx.resourceId }));
   // in the widget
   ctx.views?.on("arrived", (told) => { if ((told as { resourceId?: string }).resourceId === chosen.id) readAgain(); });
   ```

   `ctx.views` reaches the views of your Applet in the same window. For the time when no page is open, also read again when the
   window gets the focus and about once a minute while `document.visibilityState` is `visible`. That alone is a defect people see:
   a note from a colleague stood there up to a minute late **(seen)**.
3. One read at a time, changes close together as one, and keep showing the last answer while a new read runs or fails.

A widget stays mounted after it was first shown, also behind another widget, and there is one in **every window**. So read the
large part only while it is on the screen, and stop timers on unmount. What all windows should agree on goes into
`useSharedSetting`; what belongs to this view (tab, scroll) into Applet State.

## 5. While it loads

Skeleton rows in the shape of the list, never an empty list or a "0" that fills in later. Tell three states apart: not read yet,
read and empty ("No notes yet"), failed. After a failure try again by yourself, with growing pauses, and say so only when it
lasts: right after RightPlace starts, every window asks at once and a call can take many seconds.

The same holds for your left sidebar: see [Left sidebar](left-sidebar.md#while-it-loads).

## 6. Windows and links

**Write in the widget itself**: a new note is a page over the list, with a way back that keeps the text. A window over the app takes the
person out of what they were doing, and the Task widget went back from one.

**What needs room**, such as a picture shown large, opens one of your own pages in a window over the app. Data for it goes along as
`seed` (JSON, at most 64 KiB; the page reads it once with `ctx.sdk.workspaces.takeSeed()`). It closes itself like this:

```ts
await ctx.sdk.ui?.openAppletModal({ appletId: "@acme/notes", resourceId, tabPath: "picture", title: picture.name, maxWidth: 1200, seed: picture });
```

```ts
// in that page: closing it ends the page, and Applet State is stored a moment after a change
const close = async () => {
  await Promise.race([flushAppletUiState(ctx).catch(() => {}), new Promise((done) => setTimeout(done, 5000))]);
  await ctx.sdk.ui?.closeAppletModal();
};
```

Without `flushAppletUiState` the last change is lost: a message that was just sent stood in such a window again the next time,
because the emptied draft was never stored.

**Open in the Applet:** give the widget a button that opens the item in its own tab, with a link to it:
`ctx.sdk.openExternal?.("https://rightplace.app/open#/resource/<resourceId>?item=note:<id>")`. RightPlace opens its tab, not a
browser, and only after a click. How your page answers `?item=`: Links to Resources.

## 7. Menus in a narrow column

Use `ContextMenu` from `@rightplace/ui` with the same items as on the page. An item with `children` opens a list beside it, and a
menu longer than the window scrolls. RightPlace keeps both inside the panel **from Core UI 0.109.0**. For older apps, or when
the list beside covers what the person wants to see, open the list in place of the menu:

```ts
function drill(menu: ContextMenuState, show: (menu: ContextMenuState) => void): ContextMenuState {
  const go = (items: ContextMenuItem[]) => setTimeout(() => show({ ...menu, items }), 0);   // after the menu closed for the press
  const items: ContextMenuItem[] = menu.items.map(({ children, ...item }) => (!children?.length ? item : {
    ...item, label: `${item.label}…`,
    onAction: () => void go([{ label: item.label, icon: ChevronLeft, onAction: () => void go(items) }, ...children]),
  }));
  return { ...menu, items };
}
```

A menu in RightPlace's left sidebar is not this one: answer `contextMenu` with `host.presentMenu`
([Left sidebar](left-sidebar.md)).

## 8. Try it

1. `rprp app link --dir <folder> --applet <id>`, then `rprp app build --dir <folder>`. When RightPlace restarts, Dev mode ends and
   the widget is gone until you link and build again.
2. Turn it on in **Settings → Global widgets** and open it. Drag the panel to 180 px and to 450 px.
3. Change a record in the page and with `rprp execute`: the widget follows without a reload.
4. Open two windows with the widget. Change something in one; look at the other. Then change something on another computer (or as
   another person of a shared Resource): the widget shows it within two seconds.
5. Press Tab and Escape through it: the detail goes back to the list, a field first loses the focus.
6. Close and open RightPlace: the same Resource is chosen, and the first seconds show the skeleton.
