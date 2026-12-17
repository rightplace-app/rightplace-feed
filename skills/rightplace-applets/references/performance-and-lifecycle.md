# Applet performance and lifecycle

Use this guide for "this Applet reloads when switching", cache integration,
editor recreation, or preparing an Applet before opening it. Inspect the target
SDK/host version first. API facts below were reviewed in RightPlace workspace
source on 2026-10-02; workspace support remains separate from a delivered build
and actual app acceptance. For the precise
optional export/context contract, compatibility and the bounded Code, Docs and
Spreadsheet design, read Common engine warmup.

## Assign each object an owner

| Object | Owner and expected lifetime |
| --- | --- |
| Selected tab, scroll, selection, filters | Small persistent Applet State; see [Applet State](applet-state.md). Restore after destruction/reopen. |
| Parsed records or a working model | Resource session or declared Applet Data Cache. May outlive several view mounts. |
| Unsaved edits and undo history | Explicit document/session owner. A component ref or optional RAM cache alone is not a durable recovery contract. |
| Grid/editor instance and DOM | Mounted view; the host decides whether navigation retains it. |
| Shared parser/editor setup, assets, workers | Applet engine owner with explicit lifetime. Resource data and account-specific context do not belong in a generic engine pool. |

Correctness must survive a genuine remount. A host retention optimization is
not a promise that a view will stay mounted forever. Avoid reloads merely
because a resource becomes visible; refresh according to actual data changes
and the model's freshness contract.

## Existing working-model cache

The reviewed SDK exposes `defineApplet({ dataCache: { mode, load, onEvict } })`,
`useAppletData<T>()`, `useAppletDataMaybe<T>()`, and
`useAppletDataInvalidate()`. Confirm exact types in the installed SDK.

- `mode: "resource"` scopes an entry to applet/resource; `"instance"` uses the
  applet/tab. These are host-derived identities, not an author-managed global map.
- `load` receives `appletCtx` and identity fields. Load or parse working data
  there; render consumers reuse that value. Declare cache use only for data
  whose ownership and disposal you understand.
- Use the SDK provider wiring from `defineApplet`. A custom mount is not
  automatically wired: check its context/provider and cache slot registration.
- `useAppletData` suspends while loading and throws load errors. Provide loading
  and error/Retry surfaces; a cached error must not become a blank center.
- `useAppletDataMaybe` yields `undefined` for both loading and failure. Do not
  interpret it as a verified empty dataset or rely on it alone for error reporting.
- Invalidate for an established data/version change or retry, not every focus
  event. Confirm dirty-model behavior before invalidating editable data.
- The cache owner disposes its model at eviction. View cleanup only releases
  view-owned subscriptions and objects; it must not destroy a shared model
  still used by another view. Asynchronous disposal needs an explicit owner.

**Version-specific host defect:** the reviewed `useAppletData` implementation
acquires during every render but releases in one cleanup, so repeated renders
or suspended attempts can leave unmatched references. The host singleton also
lacks wired lifecycle invalidation and a reliable model-memory budget. Recheck
the installed version before relying on bounded expiry. Do not compensate by
adding arbitrary `release` calls in applet code or duplicating the host cache.
Report the exact SDK/host boundary for repair.

## View and engine behavior

Keep module import free of resource reads, writes, focus changes, global
listeners and recurring work. Initialize these under their real lifetime
owner and clean them up on actual disposal. This makes future preparation more
predictable without assuming the host currently provides it.

For Monaco-like editors, keep model ownership separate from view ownership.
Saving scroll/selection is not equivalent to preserving dirty text or undo.
Sharing a model requires leases and an identity that cannot collide across
resources/accounts. Never dispose another pane's model during view cleanup.

When restoring a grid, hydrate persisted UI state before it consumes initial
selection/scroll. Do not remove the hydration boundary to hide a loading flash.
First check whether navigation unnecessarily destroys the view.

CSS hiding does not stop timers or window listeners. A hidden React Activity
cleans up effects; if an effect's cleanup calls `unmount` on a separate bundle
root, that root is destroyed. A stable React key also cannot preserve a portal
whose destination node changes. Host code must own the correction.

## Tab hide/reveal: the default is a full remount

Reviewed in RightPlace workspace source on 2026-12-04. This is the usual cause
of "the Applet reloads every time I come back to its tab", and every new Applet
has it unless it opts out.

**What happens by default.** When a Workspace tab is hidden (another tab in
its pane is selected, or its pane or Workspace is hidden), Core releases the
Applet view's viewport claim. If the resource type
has no retention allowance, `AppletHost` renders the view inside
`<Activity mode="hidden">`. React then runs every effect cleanup, Core's mount
owner disposes its runtime shell and calls the bundle's `unmount()`. On reveal
Core calls `mount(container, ctx)` again on a fresh root. All component state
(selected screen, environment toggle, sign-in result, fetched rows, scroll) is
gone and every load effect runs again. Nothing in the Applet is broken; it is
simply mounted from scratch.

**Opt into retention.** A trusted Applet whose view should survive tab
switches declares it in `applet.json`:

```json
{
  "features": ["keep-alive"]
}
```

Core reads `features` from the installed manifest and gives the resource type
a retention allowance of 2: up to two hidden views of that type stay at
`<Activity mode="visible">` in hidden parking, with effects and React state
alive, and a reveal reattaches the same root instead of mounting again.
Reference: `rss-feed`.

Limits that still produce a remount, so correctness must not depend on it:

- Only `loaderMode: "trusted"` mounts honour it. An iframe-tier Applet (an
  uncertified install, or a Workshop/in-app local build in the lowest class)
  is always torn down when hidden.
- A third hidden view of the same type is retired, oldest first.
- A view hidden for 30 minutes is retired (`APPLET_HIDDEN_TTL_MS`).
- Desktop restart, Applet update/reinstall and explicit reload remount.
- Hidden retained views keep running timers, polling and subscriptions. Today
  Core sends `ctx.viewActivity` visibility only to Code, Docs and Spreadsheet,
  so other Applets cannot pause on hide; keep background work light, or bound
  it by your own data freshness rules rather than by visibility.

**Make the remount cheap as well.** Retention removes the common case; the
remaining remounts should still land where the user left:

- Put the current screen/route, selected tab, environment or mode, filters and
  scroll in [Applet State](applet-state.md) (`ctx.sdk.appletState`), not only
  in `useState`.
- Load records through [automatically refreshed queries](applet-queries.md) or
  the declared Applet Data Cache so a fresh root reuses data instead of
  showing a loading screen and refetching.
- Keep module-level promises (sign-in, session checks) idempotent so a second
  mount joins the first instead of repeating it.

Do not ask for a Core change that adds your Applet ID to a hardcoded Core
table (`BUNDLE_KEEP_ALIVE`, `WARMABLE_APPLETS`, `VIEW_ACTIVITY_APPLETS`). Those
are legacy entries for Applets released before the manifest feature existed;
Core UI must not know individual Applets. Use the manifest declaration.

**Check it.** Open the Applet, change something visible (screen, filter,
scroll), switch to another tab and back, then move the tab to another pane and
back. With `keep-alive` the view returns without a loading state. Then retire
it (open three tabs of the type, or reinstall) and confirm the remount restores
the screen and filters from Applet State.

## Debug a slow switch before optimizing

1. Record exact Core UI, bundle and SDK versions; distinguish cold first open,
   A → B → A return, intentional reload and reopening after actual eviction.
2. Trace viewport claim → portal/container identity → mount adapter → bundle
   root → model cache → Applet State hydration → usable paint. Count mount and
   disposal separately from ordinary rerender. A cache hit does not prove view
   reuse, and a remount does not prove another bundle download.
3. Compare view/editor identity, model identity, load calls and cache leases.
   Attribute the first lost lifetime to its owner before editing the applet.
   For iframe applets, also check browsing-context reload during DOM movement.
4. Check the real editor caller, not a similarly named unused component.
   Component-local buffer maps disappear on remount. State persistence failures
   follow [Debugging Applet State](debug-applet-state.md).
5. Follow the actual bundle aliases. A host may have a cached `useResource`
   while a bundle uses a compatibility hook that starts empty and fetches again.
   Trace resource resolution → Applet State hydration → tree roots → selected
   file read → editor/model creation → restored usable content. Record which
   stage displays a placeholder. An engine cache hit does not settle these costs.
6. For Monaco, inspect configuration writes as well as initialization flags.
   In reviewed Monaco 0.55.1, compiler/diagnostic setters emit defaults changes
   even for equal values, and WorkerManager stops its worker on those events.
   A project setup that disables diagnostics, writes options, then re-enables
   diagnostics can undo warmup on every remount. Compare intended options with
   current public getters; preserve real tsconfig changes and first-load policy.
   Count actual worker construction and successful public worker requests, not
   calls to a factory-installation helper. Recheck this behavior for other versions.
7. When verification is requested, compare switching latency, hidden CPU and
   retained objects for the same workload. Include dirty edits/undo, scroll,
   two panes, rapid changes, true eviction, bundle update and account teardown.
   Protect document content and credentials in diagnostic logs.

Report engine reuse and visible reload separately. If returning still resolves
the resource, hydrates state, reloads the tree/file or reconstructs editor DOM,
keep the user's reload issue open and identify the remaining stage. Do not hide
loading indicators or skip data freshness checks to make a warmup test pass.

## First optional capability: explicit engine prepare-and-keep

Priority updated 2026-09-30: qualify common-engine warmup first; recent full-view
retention and other advanced participation follow a completed warmup flow.
Keep the first contract small instead of implementing several cache policies.

The lifecycle contract is:

- The Applet declares which resource-independent engine can be prepared and
  provides its preparation/cleanup implementation.
- Core deduplicates preparation, retains the returned engine for the admitted
  generation/realm and provides a lease to each mounted view.
- View unmount removes its DOM and view-owned listeners and releases its lease.
  It does not dispose the declared shared engine, even when it was the last view.
- Core retires the engine through the Applet's cleanup when the generation or
  session ends. A view must never abort preparation still shared by another view.

**Current workspace source status, 2026-10-02:** the SDK source exports
`AppletWarmupV1`, `PreparedAppletEngine` and `PreparedEngineContext`, and
`AppletCtx` has the optional `preparedEngine` field. Core connects its
generation-keyed registry to trusted Code mounts and exposes explicit
preparation/status controls in the Debug panel. The Code bundle exports the
optional declaration and checks worker readiness after project configuration.
The single admitted Code declaration activates after authenticated Applet boot,
and an ordinary Code mount can initialize the same generation if necessary.
Debug preparation is optional. This is source integration, not a released-host
or Desktop performance claim; actual worker reuse still requires its flow check.

The completed workspace integration admits exactly `@rightplace/docs` /
`docs-ui-core` and `@rightplace/spreadsheet` / `spreadsheet-ui-core` through the
same central owner. Both declare warmup and consume prepared Markdown/renderer
or SmartTable/editor services in the live component path. They keep data,
editor/grid instances, callbacks and hydrated Applet State outside
preparation. Shared packages already perform some setup at import, so a
prepared handle alone
does not establish a speed gain. General third-party engine admission remains
outside this release; the separate later view/cache proposal is linked below.

The intended module contract is an optional `warmup` export with `version: 1`,
a supported `kind`, and `prepare({ signal, diagnostics })`, returning an owned
`{ value, dispose }` handle. Core shares the module and one preparation per
runtime/bundle/Applet/entry/epoch key, passes the handle only to trusted
in-process mounts, and gives each view an idempotent release. A missing or
unsupported declaration keeps the cold mount path. Preparation has no resource
or account context. The API types are additive; no manifest field or iframe
handoff is part of this contract. `sdk.lifecycle.onResourceResume` concerns
resource delivery, not engine warmup or view visibility.

Before extracting an engine, identify an expensive operation that a later mount
will really reuse. Imports and module-local one-time setup may already survive
unmount within the same realm. DEV cache-busting, fresh Blob URLs and destroyed
iframe realms can invalidate that assumption. Preparing an unused worker or
repeating a cheap setup flag is not performance evidence.

Keep project files, document models, dirty edits, selection and mount context
out of a common engine. Preparation receives no resource authority. Its failure
must clean partial resources before normal cold mounting; late results cannot
publish into a retired generation. Dispose only resources the engine owns.

For a Monaco public-worker pilot, an empty synthetic language model can activate
the language; await the public worker factory and an actual diagnostic response,
then dispose that temporary model. This is a proposed implementation technique,
not an existing RightPlace SDK method. Monaco retains ownership of its global
services/workers; disposing the preparation handle must not terminate a sibling
editor's worker or model. Project configuration may legitimately replace an
initial worker, so measure the first project bind and later same-config returns
separately. Headless preparation does not preserve document DOM or undo state.

A prepared engine does not preserve a final document layout when its DOM/data
are released. The first warmup proof deliberately destroys the view and checks
that the same useful engine is consumed by the next mount. Measure preparation,
open-to-usable-paint, residual document/DOM work and retained memory separately.
The existing Data Cache and Applet State retain their original responsibilities.

### Current Core pilot: trusted Code Applet

Core currently admits one optional declaration from the installed trusted
`@rightplace/code` bundle. After authenticated Applet boot it prepares Monaco
without a resource or editor DOM. Ordinary Code mounts join or initialize that
same registry entry; authors do not require users to press a Debug button.
The Debug panel's **Prepare Code engine** action and status remain diagnostic
controls. Iframe mounts and live DEV bundle
URLs remain unsupported and keep their ordinary behavior.

For the Code author, export `warmup` from the bundle entry using
`AppletWarmupV1<PreparedMonacoEngine>`. Read the optional
`prepareMonacoEngine` API from the external editor namespace at runtime; do not
make a new named runtime export mandatory, because older hosts may have an
editor shim without it. Return the engine in `{ value, dispose }`. Core loads
the module once per generation, provides a lease through trusted `AppletCtx`,
and releases it after the view's `unmount` finishes. The Code panel calls
`ensureWorkersReady()` after project defaults settle, so the test observes the
actual effective compiler configuration. Engine disposal only retires the
preparation handle and its probe resources; it does not terminate Monaco's
shared workers or dispose real editor models.

Preparation failure leaves the loaded module mountable without a prepared
engine. A failed module import remains a normal visible Applet load error.
Retry and bundle installation advance the generation; authentication loss
retires entries after active mount leases release. Diagnostics remain
opt-in, use fixed error codes and opaque worker identities, and must not contain
project paths, resource names or file contents.

This integration has focused component tests, but the Desktop cold baseline,
prepared-worker reuse and visible loading duration are not yet qualified. Do
not describe the pilot as faster until the same Code → Docs → Code workload is
recorded against a cold baseline and the admitted preparation flow. Warmup also does not preserve
the Applet DOM, editor model, unsaved buffers or undo stack; normal State and
document recovery contracts still apply.

The [View lifetime and cache cooperation](view-lifetime-and-cache.md)
reference specifies the separate optional visibility, acknowledged state
writes, mount-owned model leases and guarded dormancy contracts now present in
workspace source. It chooses fresh view recreation rather than a reusable
DOM/input pool. Do not add them as prerequisites to proving
resource-independent engine warmup. A host registry alone cannot preserve
iframe-local objects after their browsing context is destroyed; unsupported
loaders retain their ordinary path until separately designed and qualified.

## Design references

- [VS Code editor panes](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/browser/parts/editor/editorPanes.ts): reusable editor kind/group with explicit input binding.
- [VS Code Webview persistence](https://code.visualstudio.com/api/extension-guides/webview#persistence): saved state and optional retained extension views have different costs.
- [JupyterLab documents](https://jupyterlab.readthedocs.io/en/stable/extension/documents.html): document models and widgets have separate owners.

These are references for future host/SDK design, not APIs provided to a
RightPlace Applet. This guide remains usable when copied with the skill folder.

## Confirmed return-loading repair and diagnostic order

In the current Core source (2026-10-01), each retained AppletHost slot has one
stable portal container. Core moves that container between the visible viewport
and hidden parking instead of changing React's portal destination. The existing
Code, Docs and Spreadsheet keepAlive policy, per-type count and idle TTL remain
host-owned. Authors must not assume every Applet is retained or that this policy
is a new public manifest/SDK option. Genuine eviction or non-poolable effect
cleanup still requires normal state restoration and a fresh runtime shell.

A real ten-return Spreadsheet and Code flow preserved grid/editor and nested
bundle-root DOM with no repeated return loading. Initial opens can still load.
When diagnosing recurrence, check in order: current runtime and installed loader
path; actual viewport claim and container identity; adapter disposal/new mount;
Applet State hydration; working-data readiness; engine admission/configuration.
A stable registry record is insufficient if React's portal destination changes.
A stale viewport release must not hide or overwrite a newer viewport's claim.
Never remove the Spreadsheet hydration guard just to remove `Loading view`.

Current development diagnostics record opaque resource, portal, nested-root and
editor/grid tokens, loading presence and viewport geometry through the existing
host log plugin. They are local, DEV-only and bounded; they do not inspect file
or cell contents. The user-facing Debug report is separately opt-in. Compare
actual identities rather than only marker presence or factory counters. Check
trace completeness and session freshness before making timing claims.

Keep the engine verdict separate: the current observed Dev runtime refused
Code engine admission because its authentication flag was false. Retained Code
DOM does not prove prepared workers. Inspect the auth-to-runtime handoff and
observe actual successful admission, preparation and worker requests before
claiming shared engine reuse. Do not invent auth defaults or force admission.
