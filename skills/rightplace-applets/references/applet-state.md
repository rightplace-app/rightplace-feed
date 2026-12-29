# Applet State for RightPlace Applet authors

Use this reference whenever an Applet needs to remember interface state. It describes the current `@rightplace/applet-sdk/v2` and Desktop Core contract. Check the target host and SDK source when applying it to another version.

## Choose the right owner

| Value | Use | Why |
| --- | --- | --- |
| Selected view or tab, scroll offset, expanded groups, selection, small UI preferences | Applet State | Local JSON snapshot restored when the Applet remounts or reopens |
| A small value that several pages or windows show at once: a setting, everything a global widget saves | `useSharedSetting` (API.md 6.1.y) | Each `set` shows in every open page of the Applet, in every window |
| A short-lived spinner, hover state, temporary modal, or an unsaved interaction that should reset | React state or a non-persisted atom | No durable recovery is needed |
| User-created records, document content, or large data | The Applet's declared data storage (`projectDb` or filesystem as appropriate) | Applet State is a bounded UI snapshot, not the data source of truth |
| Parsed data reused only during the current process | Applet Data Cache | This cache is RAM-only and has a different lifecycle |
| Secrets and tokens | The host credential API | Applet State is readable JSON, never a secret store |

`ctx.sdk.viewState` and bundle-local `useAppletViewState` are the older `resource_view_state` path. They do **not** write the `applet_state` table and their rows do not appear in DebugPanel's **Applet State** section. Use Applet State for new persistent UI state.

## What is actually stored

`ctx.sdk.appletState.get/set` read and write JSON **strings** in Desktop Core's `appcache.db::applet_state`. The database primary key is:

```text
(applet_id, place_id, pane_id, tab_id, scope_key)
```

`applet_id` is injected by the host. Empty strings are the default for unspecified place, pane, and tab dimensions. For **direct** `ctx.sdk.appletState` calls, the host fills an omitted `resourceId`/`projectId` from the mount and an omitted `tabId` from an embedded mount when available. `createCtxStorage` instead sends empty strings for dimensions omitted from its `scope` argument, overriding those host fallbacks. Pass `resourceId`, `projectId`, or `tabId` to `createCtxStorage` explicitly when their metadata or isolation is needed. **`resource_id` and `project_id` are metadata, not primary-key columns.** They support deletion and DebugPanel filtering, but do not isolate two resources that use the same `scopeKey`. Host comments suggesting otherwise are inaccurate against the current SQL schema. Include the resource ID in `scopeKey` when state is per resource, for example `notes:doc:${resourceId}`. Likewise include a project, view, or instance identifier in the key when that distinction matters. Supply explicit `placeId`, `paneId`, or `tabId` only when the state should be isolated along that dimension; the default project view and pane tabs may otherwise share the same Applet key.

`valueJson` must be serialized by the caller when using the low-level API. The host stores it as given and caps one row at **10 MiB**. Keep snapshots much smaller. The host's boot sweep currently removes rows untouched for **120 days**, plus rows with missing resource or project metadata. Resource, project, tab, and place deletion paths also remove matching state rows. Treat Applet State as recoverable local UI state, not permanent user data or a synced record.

## Pick one authoring API per state slot

1. **`defineAppletState` for related or restore-sensitive state.** Pair it with `createCtxStorage(ctx, { resourceId, projectId })`, the mount's `ctx.appletStore` (or `createAppletStore()` fallback), JSON-serializable Jotai atoms, and `<state.Provider>`. `defineApplet` creates a fresh store per mount, but does not install that Jotai provider for you. The default write debounce is 5 seconds; set `debounceMs` when a shorter window is justified. Hydrate before children that consume a saved value only on their first render. A failed storage read rejects `hydrate()`; keep the UI gated and show a retryable error instead of treating the failure as an empty saved slot. Call `flush()` in React effect cleanup. Reserve `dispose()` for a true final teardown: it permanently stops the persister, so effect cleanup in StrictMode or an Activity replay must not call it.
2. **`stateId` on a supported UI primitive for a self-contained control.** `<Scroll stateId="…">` stores `scrollTop`/`scrollLeft`; `<SegmentedToggle stateId="…">` stores selection. `defineApplet` mounts the bridge that lets these controls read/write Applet State. The bridge adds `ui:` to the key; pass `stateId="notes:doc:123:scroll"`, **not** `stateId="ui:notes:doc:123:scroll"`. For asynchronously loaded scroll content, pass `loading` until content is ready. The Scroll implementation retries restoration as content grows and ignores hidden zero-height scroll events. Check each primitive's props before assuming it supports `stateId`: the current `<Tabs>` wrapper does not.
3. **`useAppletUiState(ctx, key, defaultValue)` for a small controlled value.** For example, use its result as `<Tabs value={activeTab} onValueChange={setActiveTab}>`. It adds the same `ui:` prefix, reads asynchronously, returns the default until hydration, and writes 300 ms after changes. It does not persist an untouched default or allow a late hydration response to overwrite an explicit user edit. Read `getAppletUiPersistenceStatus(ctx)` when persistence readiness matters. `getAppletUiState`/`setAppletUiState` are async non-React helpers; check the current implementation for old-host behavior.

The bridge and hook share `ui:<key>`. Do not have a `stateId` control and `useAppletUiState` write the same logical slot. `defineAppletState` uses the key you give it directly, so keep its keys outside the `ui:` convention unless sharing is deliberate.

The current SDK bridge queues control and editor changes in the context's UI
state controller as soon as they occur; that owner debounces the actual write.
Consequently `flushAppletUiState(ctx)` can wait for, report failure of, and retry
those queued bridge writes. Older bridges without the optional queue capability
retain their existing timer-based behavior; do not assume an old bridge provides
the same close acknowledgement. Existing keys and serialized values are retained.

## A resource-scoped, restore-safe pattern

This is the shape used by the Spreadsheet Applet. Keep the outer shell keyed by resource ID if a mounted React component can switch resources.

```tsx
import { atom, useAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import {
  createAppletStore,
  createCtxStorage,
  defineAppletState,
  type AppletCtx,
  type AppletStateApi,
} from "@rightplace/applet-sdk/v2";

const selectedTabAtom = atom("overview");

function ResourceView({ ctx, resourceId }: { ctx: AppletCtx; resourceId: string }) {
  const stateRef = useRef<AppletStateApi | null>(null);
  if (stateRef.current == null) {
    stateRef.current = defineAppletState({
      store: ctx.appletStore ?? createAppletStore(),
      storage: createCtxStorage(ctx, { resourceId, projectId: ctx.projectId ?? "" }),
      key: `example:doc:${resourceId}`,
      atoms: { selectedTab: selectedTabAtom },
      debounceMs: 300,
    });
  }
  const state = stateRef.current;
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    void state.hydrate().then(() => { if (active) setHydrated(true); });
    return () => {
      active = false;
      void state.flush();
    };
  }, [state]);

  return (
    <state.Provider>
      {hydrated ? <ViewContents /> : <div>Loading view…</div>}
    </state.Provider>
  );
}

function ViewContents() {
  const [selectedTab, setSelectedTab] = useAtom(selectedTabAtom);
  return (
    <button type="button" onClick={() => setSelectedTab(selectedTab === "overview" ? "details" : "overview")}>
      Current tab: {selectedTab}
    </button>
  );
}
```

Register only small JSON-serializable atom values. `hydrate()` parses the saved snapshot and writes matching atom names into the store; unknown names are ignored. A malformed JSON snapshot is ignored. Keep atom names stable or explicitly migrate the shape when changing them. The example's `ViewContents` is a binding point, not a ready-made UI.

## Verify persistence in an actual Applet

1. Decide the intended scope: global per Applet, per resource, per project, per place/pane/tab, or a combination. Inspect the resulting `scopeKey` before writing.
2. Open the Applet, change the selected tab or scroll position, and allow its debounce to finish (or call `flush()` for `defineAppletState`).
3. In the host DebugPanel, open **Applet State** and refresh. Confirm the expected Applet ID, `scopeKey`, resource/project metadata, and JSON value. This panel uses the host-only `cmd_applet_state_list`; it does not show legacy View State rows.
4. Leave and reopen the Applet, then restart the Desktop if the feature must survive process restart. Confirm that the saved value is visibly restored, including when content loads asynchronously.
5. After `flush()`, check `state.getPersistenceStatus()`: `pending` must be false, `writing` false, and `acknowledgedRevision` at least the requested `revision`. A write error rejects and remains retryable; call `flush()` again after the underlying issue is resolved. If no row appears, check `ctx.sdk.appletState`, Applet permissions, the browser console and the scope key. `createCtxStorage.get()` returns `null` only for a real cache miss; a read failure rejects with a fixed error code so the Applet can show a retry instead of hydrating defaults.

## Source landmarks in the RightPlace repository

These paths are provenance for this reference, not dependencies of a copied skill folder:

- SDK contract and helpers: `apps/rightplace-applet-sdk/src/v2/ctx.ts`, `applet-state.ts`, `applet-state-storage-tauri.ts`, `applet-ui-state.ts`, `applet-state-bridge.tsx`, `defineApplet.ts`.
- Core bridge and storage: `apps/rightplace-core/src/lib/buildAppletCtx.ts`, `apps/rightplace-core/src-tauri/src/applets/state_commands.rs`, `state_db.rs`, and `src/components/widgets/DebugPanel.tsx`.
- Real patterns: `apps/rightplace-bundles/rightplace-core-applets/applets/spreadsheet/src/state/use-spreadsheet-applet-state.ts` and `src/pages/SpreadsheetPage.tsx`; Stage's `StagesPage.tsx`; RSS Feed's `ArticlesPage.tsx`.
- UI primitive props: `packages/ui/src/components/scroll.tsx`, `segmented-toggle.tsx`, and `tabs.tsx`.

The repository also contains `.claude/skills/edit-applet/SKILL.md` with some Applet State guidance. It is a project-local editing skill, while this folder is the portable Applet authoring skill. Reconcile either guide with the current source when an API changes.


## Retained Markdown editor visibility

`MarkdownEditor` keeps using its Applet State bridge and document `stateId`.
For an Applet that parks and reattaches a retained editor, publish
`data-applet-visibility={useAppletVisibility()}` on the stable containing element.
Docs already does this on its editor root. The nearest such owner is the shared
editor's visibility boundary: `hidden` suppresses synthetic geometry captures;
`visible` restores its latest live scroll after connected, positive geometry.
This avoids an SDK dependency or a second state store inside the editor package.

Do not rely only on ResizeObserver: a `content-visibility: hidden` parking
ancestor can hide and reveal the same-sized viewport without a resize delivery.
The resize fallback remains for ordinary callers without an Applet visibility
marker. Keep the marker outside the scroll element and stable across reattachment.
Verify both a positive offset and a deliberate user move to zero, immediate
hide before the write debounce, and sibling viewport isolation. This retained
view contract does not change durable key scope or promise independent cold
restoration for two mounts that intentionally share a stored key.
