# Debugging missing Applet State

Use this procedure when an Applet loses scroll, selection, tabs, or another interface value, or when the host DebugPanel shows no matching Applet State row. Start with the affected control and its real mount path; a working sibling Applet is a comparison, not evidence that this Applet uses the same storage.

## Trace one value end to end

1. **Name the state and scope.** Record the Applet ID, Resource ID, UI mode/tab, the exact value the user changes, and whether it should survive a table remount, Applet reopen, or Desktop restart. Keep business data and secrets out of Applet State.
2. **Find the actual control and event.** Locate the rendered component from the Applet entry and mount. For `SmartTable`, distinguish three selections: semantic current entry (`onActiveCellChange`), checkbox/multi-row selection (`onSelectionChange` with `initialSelectedKeys` or controlled `selectedKeys`), and active cell range (`onCellRangeChange` with `initialActiveRange`). Also inspect `onScrollChange`, `initialScrollTop`, and `initialScrollLeft` at the *actual* call site. A `rowClassName` highlight is presentation; it does not prove a persisted checkbox or cell selection. For a UI primitive, inspect whether it supports `stateId` and whether its bridge is mounted.
3. **Follow the writer.** Trace each callback to an atom, hook, or SDK call and identify the backing store. `defineAppletState`/`ctx.sdk.appletState` write `appcache.db::applet_state`; host `useViewState`, bundle-local `useAppletViewState`, and `ctx.sdk.viewState` use legacy View State namespaces. `useTableViewPersistence` stores table view definitions, not viewport or cell selection. A value in one of those stores will not appear in DebugPanel's **Applet State** section.
4. **Check the mount and scope.** `defineApplet().mount` creates a per-mount Jotai store and installs the UI `stateId` bridge; a custom `mount.tsx` does neither automatically. If using `defineAppletState` in a custom mount, create a scoped store and use its provider for hooks or its store directly. The DB key is `(applet_id, place_id, pane_id, tab_id, scope_key)`. Put Resource ID and the relevant UI dimension in `scopeKey` when isolation is required. `resourceId`/`projectId` are cleanup metadata, not key dimensions. `createCtxStorage` sends empty strings for omitted dimensions, overriding mount fallbacks; pass metadata deliberately.
5. **Follow the reader and first render.** Confirm the saved value is hydrated before a component consumes one-shot initial props. Keep a loading gate for a `SmartTable` or control that snapshots scroll/selection on mount. Check that data exists before applying a saved row index, that a filter or sort has not changed its meaning, and that a retained hidden view does not report a synthetic `0` scroll. SmartTable can emit `onActiveCellChange` while restoring `initialActiveRange`; distinguish that first synthetic event from a user selection so an old row index cannot replace a stable saved entry ID. Check parent effects that auto-select a default item: if they run before or alongside a child's saved selection restore, the default can overwrite the saved value. Give one owner responsibility for first-use fallback after hydration. In React effect cleanup use `flush()`, not `dispose()`, for a `defineAppletState` slot. Do not save a default before async hydration finishes.
6. **Observe the storage boundary.** Change one value, wait for its debounce or flush, then refresh DebugPanel → **Applet State**. Inspect Applet ID, full `scopeKey`, metadata, and JSON. If the UI changed but no row appeared, check whether the callback fired, the SDK API exists, permission/host routing, console errors, and `createCtxStorage` logs. Inspect the installed adapter: older versions swallowed failures; current source rejects failed writes and retains the pending revision in persistence status. A scheduled write without an acknowledgement is not proof of persistence.
7. **Verify restoration.** Reopen the same Applet and Resource; then switch to a different Resource or tab to detect key collisions. Restart Desktop if process survival is required. Confirm both the saved row and the visible scroll/selection. A row that exists but does not restore points to scope mismatch, late hydration, wrong provider/store, a stale `key`, or a one-shot control mounted too early.

## First open works, retained return loses state

Distinguish a cold mount from a retained return. A shared prepared engine has no
Resource scroll, selection, or tab state. A retained React root can keep its
store while the browser resets a zero-size parked scroll container to `(0, 0)`.
An Applet State row can therefore remain correct while its viewport is wrong.

- Follow the actual visibility signal to the rendered control. In the current
  Spreadsheet source, `SpreadsheetGrid` reads `useAppletVisibility()`, passes
  `isActive` to the prepared or ordinary `SmartTable`, and includes it in its
  memo dependencies. Inspect both branches; updating a parent without updating
  a memoized table does not deliver the signal. Missing host activity falls back
  to visible for compatibility.
- Inspect host placement order: publish hidden before detaching/parking the
  stable container, attach it to the destination before publishing visible.
  An event writer may still have an older React closure. Check the current
  `ctx.viewActivity.getSnapshot()` at that boundary as well.
- Separate mount initial props from the latest live viewport. Spreadsheet
  snapshots initial props once per sheet to avoid remounts on every scroll.
  SmartTable's viewport owner captures both offsets synchronously before the
  Applet's debounce and restores that snapshot after active data/layout returns.
  Restoring old initial props alone loses later user changes.
- Reject disconnected, hidden, zero-size and intermediate restoration scroll
  events before they update the live snapshot or call the persistence writer.
  Wait for usable layout, cancel queued restoration when hiding/unmounting, and
  preserve a real user scroll to zero. Never reject every zero indiscriminately.
- Keep selection/tab state in its existing scoped store or retained control;
  do not force a root replacement, rehydrate a live store, or add another cache
  to repair viewport geometry. Inspect unexpected default-selection effects
  separately if those values still change.

Reproduce with A and B having different sheet, selection and two-axis offsets.
Scroll A and immediately switch before its debounce; return repeatedly, then
deliberately scroll to zero and repeat. Include delayed data/layout, an initially
hidden mount, interrupted restoration, all-frozen rows and a true cold reopen.
Inspect the saved row and visible control separately. Internal simulated layout
is source regression coverage; only the real application interaction establishes
the observed fix.

Preserve existing valid rows and still-live snapshots. A row already overwritten
with zero contains no previous offset to recover; do not invent one or reset the
profile. Report that limitation separately from preventing new overwrites.

## Asset Repo Plugins: worked trace

The current source path is `applets/wp-asset-repo/src/mount.tsx` → `components/WpAssetRepoPage.tsx` → `components/AssetRepoCatalogTable.tsx` → `SmartTable` inside the agency Applet bundle. Spreadsheet's `state/use-spreadsheet-applet-state.ts` and `components/SpreadsheetGrid.tsx` are the comparison.

Before the repair, Asset Repo's selected entry/version and expanded rows were written by host `useViewState("asset-repo", ...)` to legacy View State. `useTableViewPersistence` stored only view definitions. `AssetRepoCatalogTable` forwarded `onActiveCellChange` to the legacy selection callback, but did not supply SmartTable scroll or range persistence props. These are the first missing boundaries; changing Core's SQL table would not capture an event that the Applet never sends.

The catalog repair belongs at `AssetRepoCatalogTable`: create a Resource-and-kind-scoped `defineAppletState` slot, hydrate it before SmartTable mounts, feed saved scroll, row keys and cell range to their initial props, and save all three callbacks. Restore the semantic entry by stable ID and ignore the initial active-cell notification from range restoration. `WpAssetRepoPage` supplies the Resource context and waits for the existing View State to become ready before using its semantic entry selection as a migration fallback. For catalog modes, the table owns first-entry selection after hydration so the page's default-selection effect cannot race the restore. Keep table view definitions in their current owner. The exact case and verification status live in `docs/debug/active/asset-repo-applet-state/` in the RightPlace repository; a copied skill folder does not depend on that path.

Expected new row: Applet `@wiredwp.com/wp-asset-repo`, `scopeKey` shaped like `asset-repo:catalog:<resourceId>:plugin`, with JSON keys `scrollTop`, `scrollLeft`, `activeRange`, `selectedRowKeys`, `selectedId`, and `selectedVersion`. Confirm the row after interacting with the **Plugins** table, then reopen it to check the restored viewport and each kind of selection. A source-level fix is not an actual Desktop verification.
