# Page rules (DRAFT)

Source: design.md sections 5.4, 5.5, 8, 11; repository UI rules 5 to 15 and 32.

## Imports

| Import | Where it comes from |
| --- | --- |
| `react`, `react-dom`, `@rightplace/ui` | The host, always. Rewritten to `@rp/external/*` at build time. The page never carries a second React. |
| Any other host package (`jotai`, `@rightplace/smart-table`, ...) | Not available to an in-app page: `page_host_package_unavailable` |
| A build-time macro (`with { type: "macro" }`) | Refused: `page_macro_forbidden`. Nothing in your sources runs during the build |
| A relative file under `page/` | Your source |
| Any other bare package | Must be installed with `rprp app add <name>[@version]` (page only). Else `page_unknown_import`. |
| A package from a git URL, tarball or file path | Refused: `dep_source_not_allowed` |

The build has no network. Install is a separate step that runs only on `rprp app add|remove` or when `page/package.json` and `page/bun.lock` changed. Install scripts never run; a package that needs one is not supported. Limits (proposed, PENDING P0): installed size 300 MiB, page bundle 8 MiB, install time 120 s.

## Styling

An in-app page's frame gets the app's theme and component styles. It follows the user's light or dark theme and text size.

You can rely on:

- **`@rightplace/ui` components.** They look as they do in RightPlace.
- **Theme variables:** `--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`, `--muted-foreground`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--radius`, `--toolbar-height`. Do not hardcode colors, and do not paint a fixed white or black background (the scaffold page does: replace it with `var(--background)` and `var(--foreground)`).
- **Your own CSS.** `import "./page.css"` works: the build puts it in the bundle. Your rules win over the host's.

Do **not** rely on utility classes (`flex`, `gap-2`, `p-4`, ...). No Tailwind compiler runs on your page. Some happen to work because a host component uses them; any of them may not. Lay out with your own classes. A `url()` that points to a file in the app folder does not load; use a `data:` URL.

```tsx
import "./page.css";
```

```css
.app-budget { color: var(--foreground); padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.app-budget__row { border-bottom: 1px solid var(--border); padding: 4px 8px; }
```

## SDK

- `ctx.sdk.*` is the whole host surface. Read `.rightplace/sdk/` for the types.
- `ctx.sdk.compute`: `const t = await ctx.sdk.compute.open("rp.table")` fetches and instantiates once; calls are synchronous. Modules: `rp.table` (`sort`, `sortIndices`, `group`, `aggregate`), `rp.numeric` (`stats`, `sort`, `quantiles`, `histogram`), `rp.text` (`sort`, `compare`, `formatNumber`, `normalize`). A thrown error has `.code`: `not_declared`, `invalid_module`, `compute_trap`, `invalid_input`. Calls run on the main thread; **PENDING** the measured row-count guidance (P2).
- **Changes made outside the page must show without a reload (required).** An agent or script
  that calls one of the Applet's write methods (`rprp execute`, MCP, automation, another window)
  changes data the open page is showing. Core signals every successful `:write` or `:delete`
  method of this Applet on this Resource through `ctx.sdk.dataChanges`. Every view that shows
  Applet data re-reads on it: lists and details through `useAppletQuery` (it subscribes for you,
  see [Refreshed queries](../applet-queries.md)); state the page keeps itself (a file tree, an open
  editor) with `ctx.sdk.dataChanges?.subscribe(cb)`. The signal also follows the page's own saves
  and names no item, so compare what you read with what is shown and keep unsaved edits. Check it
  with the page open: write through `rprp execute` and see the page change without a reload.
- Do not call Tauri `invoke` and do not log activity from the page.
- No `fetch` to the web, `window.open`, `alert`, `confirm`, `prompt` or `localStorage`: the page's frame has none of them. Use
  `ctx.sdk.http`, `ctx.openExternal`, `Modal` or `useConfirm`, and Applet State. See [Open in browser](../open-in-browser.md).

## Context anchors (rule 32)

Every element that renders a discrete entity (row, card, message, record) carries:

```tsx
<li data-rp-id={row.id} data-rp-type="<slug>.row" data-rp-label={row.title}> ... </li>
```

`data-rp-id`, `data-rp-type` (lowercase, dot-namespaced) and `data-rp-label` are required. Put them on the element with the meaningful bounding box, not on inner cells. Skip toolbars, headers and empty states.

## UI rules

- Use `@rightplace/ui`: `Modal` + `Modal.Header`, `Button`, `Input`, `Textarea`, `Select*`, `Switch`, `Badge`.
- Dialog buttons: Cancel left and never filled (`variant="outline"`), the action last on the right and the only filled one. See the style guide's
  [Dialogs and their buttons](../style-guide.md#dialogs-and-their-buttons).
- No native `<select>` / `<option>`.
- No `text-xs`, `text-sm`, `text-[11px]` on body text; let the default size apply.
- No opacity below `0.7` on text or interactive elements.
- No `transition-*` on hover or background changes.
- No monospace fonts.
- Headers and toolbars use `style={{ height: "var(--toolbar-height)" }}`.
- Give every element a meaningful BEM class (`app-budget-list__row`).
- Every raw `<input>` / `<textarea>` has `autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}`.
- UI state (scroll, selected tab, filters) that should survive reopening goes through the SDK's applet state, never `localStorage`.

## Worked examples

**PENDING.** Five to ten examples that the P0 measurement proved build on the first try will be added here.
