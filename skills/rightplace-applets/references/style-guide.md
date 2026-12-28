# RightPlace Applet style guide

Use the current Core shell as the visual reference for an Applet. For Core Table, compare the Seed resource with People's list rail and record inspector and Posts' SmartTable toolbar, selection bar and saved views. For other archetypes, keep the appropriate primary surface and reuse the controls, theme and interaction rules below.

## Controls and theme

| Decision | RightPlace convention | Check in the mounted Applet |
| --- | --- | --- |
| Controls | Import the host's Button, Input, Textarea, Select family, Modal, ContextMenu and ResizeHandle from `@rightplace/ui` as needed. Use the same affordance for the same operation. | Keyboard focus is visible, the escape path works, and an icon-only action has an accessible name. A select menu and confirmation dialog render above the inspector. |
| Surfaces | Use the host background for the page, card for an inspector, foreground for primary text and semantic secondary text and hairline borders from the active theme. Use the primary action color sparingly. | Switch between Onyx and Ivory with the inspector and a popup open. Text, selection, focus and boundaries remain distinguishable. |
| Typography and spacing | Inherit the host's content type size and family. Use the host section-heading treatment for navigation groups, the toolbar-height token for Applet-owned action bars, and spacing from neighboring Core controls. | Body text follows the host, row labels align, and the page contains a single table action bar. |
| Selection and feedback | Use the shared control's hover, focus and active states. Keep status legible through text or icon shape as well as color. Name errors in terms of the attempted action and offer the applicable recovery. | A selected row, a focused cell and an unsaved edit can each be identified. Failed saves retain the draft. |
| CSS ownership | Use a distinct class prefix for the Applet and stable element classes for its rail, table wrapper and inspector. Use shared component props for built-in behavior. Keep generated SmartTable JS/CSS as build output. | A theme change affects the Applet and its portaled content. Opening an Applet leaves surrounding Core controls styled by their owner. |

Core's iframe receives public `--rp-*` theme variables. Map them to the shared components' semantic variables at the **isolated frame root**, since dialogs, select menus and resize handles can be portaled outside the Applet subtree. Seed's `prepare-table.mjs` generates base and utility CSS for that document. In a trusted mount sharing Core's document, use Core's existing base and utilities and load only scoped Applet rules. A global reset, generated utility sheet or root theme override in a shared document can alter neighboring Applets.

## Dialogs and their buttons

Required in every Applet. Every dialog, approval, notice, form and inline edit row uses one layout, the same as RightPlace itself:

```text
[ Side action ]                    [ Cancel ]  [ Second way ]  [[ Action ]]
  ghost, optional                   outline     outline, opt.    filled, last
```

| Place | Button | Look |
| --- | --- | --- |
| Far left (optional) | A side action: Details, Choose file, Reset | `variant="ghost"` |
| Left | The way out: Cancel, Back, Not now, Deny | `variant="outline"` or `"ghost"`, never filled |
| Middle (optional) | A second way to go on: Always allow | `variant="outline"` |
| Right, always last | The action: Save, Delete, Allow | The only filled button: no `variant`, or `variant="destructive"` when it deletes or cannot be undone |

```tsx
<Modal.Footer>
  <Button variant="outline" size="lg" className="flex-1" onClick={onClose}>Cancel</Button>
  <Button size="lg" className="flex-1" onClick={save}>Save</Button>
</Modal.Footer>
```

- `<Button>` without a `variant` is filled, so Cancel always needs one.
- A form with a single button (Add, Save) has it on the right as well: `<div className="flex justify-end">`.
- Name the action with its verb ("Delete record"), not "OK" or "Yes".
- An approval (something asks for permission) keeps the places. Build it with `Modal` and put `autoFocus` on the way out, so Enter refuses. Among several allowing buttons, the filled one gives the least:

```tsx
<Modal.Footer>
  <Button variant="outline" autoFocus onClick={deny}>Deny</Button>
  <Button variant="outline" onClick={allowAlways}>Always allow</Button>
  <Button onClick={allowOnce}>Allow once</Button>
</Modal.Footer>
```

- Two equal choices (Keep mine / Use theirs) are both `outline`. A dialog that only informs has one Close, last on the right. Buttons stacked at full width put the action on top and the way out at the bottom.
- Ask a plain question with `useConfirm` (`variant: "danger"` to delete). It already has this layout. It puts the focus on the action, so Enter confirms: do not use it for approvals. For a third answer ("Close without saving") use `useConfirmChoice` with `alternateLabel`.

```tsx
const confirm = useConfirm();
if (await confirm({ title: "Delete record?", description: "This cannot be undone.", confirmLabel: "Delete", variant: "danger" })) remove();
```

- A dialog follows the theme only when it is built from `useConfirm` or `Modal` and theme colours (`primary`, `destructive`, `card`, `popover`, `border` and their `-foreground` pairs). Do not use `window.confirm`, `alert` or `prompt`, a hand-made overlay, a fixed colour such as `bg-blue-500` or `#fff`, or a forced `dark` class. Check it in a dark and a light theme.

Before a page counts as done, look at every dialog and form in it:

| Wrong | Right |
| --- | --- |
| `<Button onClick={onClose}>Cancel</Button>` (filled) | `<Button variant="outline" onClick={onClose}>Cancel</Button>` |
| Save, then Cancel | Cancel, then Save |
| Cancel and Save both filled | Only Save filled |
| Add on the left under a form | Add on the right |
| Delete in the normal colour | `variant="destructive"`, or `variant: "danger"` in `useConfirm` |
| `window.confirm("Delete?")` | `await confirm({ title: "Delete record?", confirmLabel: "Delete", variant: "danger", … })` |
| `className="bg-red-500 text-white"` | `variant="destructive"` |

## The Core Table surface

| Region | What belongs here | Reference |
| --- | --- | --- |
| Left rail | A stable list identity, its label, optional count, and current-list state. Create groups through a modal with a name and an icon picker. Store user-created groups and row assignments as domain data. An Applet may hide group-list icons. | People's `PeopleNavRail`; Seed's record status lists and Groups. |
| Table toolbar | Search, filters and the primary collection action. Put secondary actions in an existing menu. Use `toolbarRight` to add domain commands and `selectionBar` for commands acting on selected rows. | People Add and Posts New, Import / Export. |
| Table body | Real SmartTable columns with stable IDs and a durable row key. Keep the required data column visible. Offer a Details column and an Open action on hover and keyboard focus in the required cell. Row-click opening is opt-in. Schema edits require a domain-owned write path. | `SeedTable<T>` with `RecordTable` as a small consumer. |
| View bar | Use the built-in footer tabs for named presentations of the current list. A view can hold search, filters, sort and column layout. A view change leaves domain records intact. | SmartTable's create, rename, reorder, switch and delete actions. |
| Right inspector | Identify the selected record, group its fields, put save/discard near the edit flow, and offer a visible close action. Selecting another row while dirty must follow the Applet's draft policy. | People's detail panel; Seed edits the title in its header. |
| Panel edges | Place the shared `ResizeHandle` on the rail's right edge and the inspector's left edge. The panel owns the visible boundary. The common component provides a centered 12 px grab area, resize cursor and hover highlight. | Core's ResizablePanel and People's two panel edges. |
| Narrow layout | Give the table the remaining width. At a width where the inspector becomes an overlay, keep its own close button, fields and resize grip reachable. Suppress any covered portaled grip that would intercept input. | At a narrow width use hit testing or real clicks on the select and both exposed edges. |

A WordPress post type changes the list. A view named “Needs review” can filter and reorder the same list. Trash has different allowed operations and remains a domain mode. Keeping those identities separate prevents a saved view from changing what a bulk action is allowed to do.

## State and implementation review

Persist stable list and record IDs, panel sizes, ordered views, active view ID and list-specific scroll in the SDK's resource-scoped state. Let the actual table serialize its view snapshots. Hydrate before mounting controlled views, save the ordered set and active ID together, and read older shapes when upgrading. Keep hover, open menus and drag-in-progress local. Each Applet decides how to preserve an unfinished business draft.

Before accepting the surface, compare the same interaction in the reference and in the target Applet: open a row, use a domain action, change views, resize, and remount. Look for a duplicated toolbar, a hidden focus target, a stale menu or resize grip after close, or a width/search that leaked across lists. Check the mounted light and dark themes. Record separate evidence for the native host and for an isolated renderer.
